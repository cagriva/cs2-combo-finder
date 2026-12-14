import type { InStatement } from '@libsql/client';
import {
  STANDARD_WEARS,
  executeBatchInChunks,
  getDb,
  logSyncEvent,
  setMetadata,
  type SlotType,
} from './db';

export const BYMYKEL_SKINS_URL =
  'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins.json';
export const CSFLOAT_PRICES_URL =
  'https://csfloat.com/api/v1/listings/price-list';
export const FX_PRIMARY_URL = 'https://open.er-api.com/v6/latest/USD';
export const FX_FALLBACK_URL =
  'https://api.frankfurter.app/latest?from=USD&to=TRY';

const REALISTIC_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const WEAPON_ID_TO_SLOT: Record<string, SlotType> = {
  weapon_ak47: 'ak47',
  weapon_m4a1: 'm4a4',
  weapon_m4a1_silencer: 'm4a1s',
  weapon_usp_silencer: 'usps',
  weapon_glock: 'glock',
  weapon_deagle: 'deagle',
  weapon_awp: 'awp',
};

const WEAR_ORDER_MAP = new Map<string, number>(
  STANDARD_WEARS.map((wear, index) => [wear, index])
);

interface RawByMykelSkin {
  id: string;
  name: string;
  weapon?: {
    id?: string;
    weapon_id?: number;
    name?: string;
  };
  category?: {
    id?: string;
    name?: string;
  };
  min_float?: number | null;
  max_float?: number | null;
  rarity?: {
    id?: string;
    name?: string;
    color?: string;
  };
  paint_index?: string | number | null;
  wears?: Array<{ id?: string; name?: string }>;
  collections?: Array<unknown>;
  crates?: Array<unknown>;
  phase?: string | null;
  image?: string;
}

interface RawCsfloatPriceItem {
  market_hash_name?: string;
  quantity?: number;
  min_price?: number;
}

interface RawExchangeRateResponse {
  result?: string;
  rates?: {
    TRY?: number;
  };
}

export interface SyncStepResult {
  ok: boolean;
  error?: string;
  details?: Record<string, unknown>;
}

export interface FullSyncResult {
  ok: boolean;
  catalog?: SyncStepResult;
  prices: SyncStepResult;
  exchangeRate: SyncStepResult;
  durationMs: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, 30_000);
  }
  return null;
}

/**
 * Fetches JSON with realistic desktop browser headers, a 30s request timeout,
 * and exponential backoff on HTTP 429, 5xx, or transient network errors.
 */
async function fetchJsonWithBackoff<T>(
  url: string,
  retries = 4,
  baseDelayMs = 2000
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': REALISTIC_USER_AGENT,
          Accept: 'application/json, text/plain, */*',
          'Accept-Language': 'en-US,en;q=0.9',
          'Cache-Control': 'no-cache',
        },
        signal: AbortSignal.timeout(30_000),
      });

      if (response.ok) {
        return (await response.json()) as T;
      }

      const isRetryableStatus =
        response.status === 429 || response.status >= 500;
      const bodyPreview = await response.text().catch(() => '');
      lastError = new Error(
        `HTTP ${response.status} from ${url}${bodyPreview ? `: ${bodyPreview.slice(0, 180)}` : ''}`
      );

      if (!isRetryableStatus || attempt === retries) {
        throw lastError;
      }

      const retryAfterMs = parseRetryAfterMs(
        response.headers.get('retry-after')
      );
      const jitter = Math.floor(Math.random() * 500);
      const delayMs =
        retryAfterMs ?? baseDelayMs * Math.pow(2, attempt) + jitter;
      await sleep(delayMs);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === retries) {
        throw lastError;
      }
      const jitter = Math.floor(Math.random() * 500);
      await sleep(baseDelayMs * Math.pow(2, attempt) + jitter);
    }
  }

  throw lastError ?? new Error(`Failed to fetch ${url}`);
}

/** Maps a raw ByMykel skin entry to one of the 9 supported inventory slots. */
export function mapSkinToSlot(rawSkin: RawByMykelSkin): SlotType | null {
  if (rawSkin.category?.id === 'sfui_invpanel_filter_melee') {
    return 'knife';
  }
  if (rawSkin.category?.id === 'sfui_invpanel_filter_gloves') {
    return 'gloves';
  }
  const weaponId = rawSkin.weapon?.id;
  if (!weaponId) return null;
  return WEAPON_ID_TO_SLOT[weaponId] ?? null;
}

/**
 * Deduplicates non-phase duplicate knife paint kits (paint_index 1478-1483 vs
 * original crate-backed entries) while preserving all distinct Doppler/Gamma Doppler phases.
 */
function deduplicateCatalogSkins(skins: RawByMykelSkin[]): RawByMykelSkin[] {
  const byName = new Map<string, RawByMykelSkin[]>();

  for (const skin of skins) {
    const existing = byName.get(skin.name);
    if (existing) {
      existing.push(skin);
    } else {
      byName.set(skin.name, [skin]);
    }
  }

  const result: RawByMykelSkin[] = [];
  for (const group of byName.values()) {
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }

    if (group.some((item) => Boolean(item.phase))) {
      result.push(...group);
      continue;
    }

    const withSource = group.filter(
      (item) =>
        (item.crates?.length ?? 0) > 0 || (item.collections?.length ?? 0) > 0
    );

    if (withSource.length > 0) {
      result.push(withSource[0]);
      continue;
    }

    const sortedByPaint = [...group].sort((a, b) => {
      const pa = Number(a.paint_index ?? Number.MAX_SAFE_INTEGER);
      const pb = Number(b.paint_index ?? Number.MAX_SAFE_INTEGER);
      return pa - pb;
    });
    result.push(sortedByPaint[0]);
  }

  return result;
}

function normalizeAvailableWears(rawSkin: RawByMykelSkin): string[] {
  if (!rawSkin.wears || rawSkin.wears.length === 0) {
    return [];
  }
  const unique = new Set<string>();
  for (const wear of rawSkin.wears) {
    if (wear.name && WEAR_ORDER_MAP.has(wear.name)) {
      unique.add(wear.name);
    }
  }
  return Array.from(unique).sort(
    (a, b) => (WEAR_ORDER_MAP.get(a) ?? 99) - (WEAR_ORDER_MAP.get(b) ?? 99)
  );
}

function ensureStarPrefix(name: string, slot: SlotType): string {
  if (slot === 'knife' || slot === 'gloves') {
    return name.startsWith('★ ') ? name : `★ ${name}`;
  }
  return name;
}

/**
 * Fetches ByMykel skins.json, filters to the 9 target slots, deduplicates
 * duplicate knife paint kits, and batch-upserts all skins into Turso/libSQL.
 */
export async function syncCatalog(trigger = 'manual'): Promise<SyncStepResult> {
  try {
    const rawSkins = await fetchJsonWithBackoff<RawByMykelSkin[]>(
      BYMYKEL_SKINS_URL
    );

    if (!Array.isArray(rawSkins) || rawSkins.length === 0) {
      throw new Error('ByMykel skins.json returned an empty or invalid payload');
    }

    const slotFiltered = rawSkins.filter((skin) => mapSkinToSlot(skin) !== null);
    const dedupedSkins = deduplicateCatalogSkins(slotFiltered);

    const db = await getDb();
    const now = new Date().toISOString();
    const activeIds = new Set<string>();
    const statements: InStatement[] = [];

    const upsertSql = `
      INSERT INTO skins (
        id, name, weapon_id, weapon_name, slot, paint_index, phase,
        rarity_name, rarity_color, min_float, max_float, image_url,
        available_wears, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        weapon_id = excluded.weapon_id,
        weapon_name = excluded.weapon_name,
        slot = excluded.slot,
        paint_index = excluded.paint_index,
        phase = excluded.phase,
        rarity_name = excluded.rarity_name,
        rarity_color = excluded.rarity_color,
        min_float = excluded.min_float,
        max_float = excluded.max_float,
        image_url = excluded.image_url,
        available_wears = excluded.available_wears,
        updated_at = excluded.updated_at
    `;

    for (const item of dedupedSkins) {
      const slot = mapSkinToSlot(item);
      if (!slot || !item.id || !item.name || !item.image) continue;

      activeIds.add(item.id);
      const wears = normalizeAvailableWears(item);

      statements.push({
        sql: upsertSql,
        args: [
          item.id,
          item.name,
          item.weapon?.weapon_id ?? 0,
          item.weapon?.name ?? 'Unknown',
          slot,
          item.paint_index !== undefined && item.paint_index !== null
            ? String(item.paint_index)
            : null,
          item.phase ?? null,
          item.rarity?.name ?? 'Unknown',
          item.rarity?.color ?? '#b0c3d9',
          typeof item.min_float === 'number' ? item.min_float : null,
          typeof item.max_float === 'number' ? item.max_float : null,
          item.image,
          JSON.stringify(wears),
          now,
        ],
      });
    }

    const existingRes = await db.execute('SELECT id FROM skins');
    let removedCount = 0;
    for (const row of existingRes.rows) {
      const id = String(row.id);
      if (!activeIds.has(id)) {
        statements.push({
          sql: 'DELETE FROM skins WHERE id = ?',
          args: [id],
        });
        removedCount++;
      }
    }

    await executeBatchInChunks(statements, 250);
    await setMetadata('catalog_last_sync_at', now, now);

    const details = {
      trigger,
      totalFetched: rawSkins.length,
      slotMatchedBeforeDedup: slotFiltered.length,
      upsertedCount: activeIds.size,
      removedCount,
    };
    await logSyncEvent(
      'catalog',
      'success',
      `Catalog synced (${activeIds.size} skins)`,
      details
    );

    return { ok: true, details };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await logSyncEvent('catalog', 'error', message, { trigger });
    return { ok: false, error: message };
  }
}

/**
 * Fetches USD/TRY exchange rate from open.er-api.com with frankfurter.app fallback.
 * Preserves the previous rate if both providers fail.
 */
export async function syncExchangeRate(
  trigger = 'manual'
): Promise<SyncStepResult> {
  const providers = [
    { name: 'open.er-api.com', url: FX_PRIMARY_URL },
    { name: 'frankfurter.app', url: FX_FALLBACK_URL },
  ];

  const errors: string[] = [];

  for (const provider of providers) {
    try {
      const payload = await fetchJsonWithBackoff<RawExchangeRateResponse>(
        provider.url,
        2,
        1000
      );
      const tryRate = payload?.rates?.TRY;
      if (typeof tryRate !== 'number' || !Number.isFinite(tryRate) || tryRate <= 0) {
        throw new Error(`Invalid TRY rate from ${provider.name}`);
      }

      const now = new Date().toISOString();
      const db = await getDb();
      await db.batch(
        [
          {
            sql: `INSERT INTO metadata (key, value, updated_at) VALUES (?, ?, ?)
                  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
            args: ['usd_try_rate', String(tryRate), now],
          },
          {
            sql: `INSERT INTO metadata (key, value, updated_at) VALUES (?, ?, ?)
                  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
            args: ['usd_try_source', provider.name, now],
          },
          {
            sql: `INSERT INTO metadata (key, value, updated_at) VALUES (?, ?, ?)
                  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
            args: ['usd_try_updated_at', now, now],
          },
        ],
        'write'
      );

      const details = { trigger, source: provider.name, rate: tryRate };
      await logSyncEvent(
        'exchange_rate',
        'success',
        `USD/TRY rate updated to ${tryRate} (${provider.name})`,
        details
      );

      return { ok: true, details };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${provider.name}: ${message}`);
    }
  }

  const combinedError = errors.join(' | ');
  await logSyncEvent('exchange_rate', 'error', combinedError, { trigger });
  return { ok: false, error: combinedError };
}

/**
 * Fetches CSFloat price-list and matches non-StatTrak, non-Souvenir entries
 * against catalog skins by wear, batch-writing in 250-statement chunks.
 * Never deletes existing prices on failure.
 */
export async function syncPrices(trigger = 'manual'): Promise<SyncStepResult> {
  const db = await getDb();

  try {
    const rawPrices = await fetchJsonWithBackoff<RawCsfloatPriceItem[]>(
      CSFLOAT_PRICES_URL,
      4,
      2000
    );

    if (!Array.isArray(rawPrices) || rawPrices.length === 0) {
      throw new Error('CSFloat price-list returned an empty or invalid array');
    }

    const priceMap = new Map<string, { minPriceCents: number; qty: number }>();

    for (const entry of rawPrices) {
      const mhn = entry.market_hash_name;
      if (!mhn || mhn.includes('StatTrak') || mhn.includes('Souvenir')) {
        continue;
      }
      if (
        typeof entry.min_price !== 'number' ||
        !Number.isFinite(entry.min_price) ||
        entry.min_price <= 0
      ) {
        continue;
      }
      const qty =
        typeof entry.quantity === 'number' && Number.isFinite(entry.quantity)
          ? Math.max(0, Math.round(entry.quantity))
          : 0;

      priceMap.set(mhn, {
        minPriceCents: Math.round(entry.min_price),
        qty,
      });
    }

    const catalogRes = await db.execute(
      'SELECT id, name, slot, available_wears FROM skins'
    );

    const now = new Date().toISOString();
    const upsertPriceSql = `
      INSERT INTO skin_prices (
        skin_id, wear, market_hash_name, price_usd, min_price_cents, qty, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(skin_id, wear) DO UPDATE SET
        market_hash_name = excluded.market_hash_name,
        price_usd = excluded.price_usd,
        min_price_cents = excluded.min_price_cents,
        qty = excluded.qty,
        updated_at = excluded.updated_at
    `;

    const statements: InStatement[] = [];
    let matchedVariants = 0;
    let matchedSkins = 0;

    for (const row of catalogRes.rows) {
      const skinId = String(row.id);
      const name = String(row.name);
      const slot = String(row.slot) as SlotType;
      const availableWearsRaw = String(row.available_wears);

      let wears: string[] = [];
      try {
        const parsed = JSON.parse(availableWearsRaw);
        if (Array.isArray(parsed)) {
          wears = parsed.filter((w): w is string => typeof w === 'string');
        }
      } catch {
        wears = [];
      }

      const baseName = ensureStarPrefix(name, slot);
      const targetWears = wears.length > 0 ? wears : ['Vanilla'];
      let skinMatchedAny = false;

      for (const wear of targetWears) {
        const marketHashName =
          wear === 'Vanilla' ? baseName : `${baseName} (${wear})`;
        const match = priceMap.get(marketHashName);
        if (!match) continue;

        const priceUsd = Number((match.minPriceCents / 100).toFixed(2));
        statements.push({
          sql: upsertPriceSql,
          args: [
            skinId,
            wear,
            marketHashName,
            priceUsd,
            match.minPriceCents,
            match.qty,
            now,
          ],
        });

        matchedVariants++;
        skinMatchedAny = true;
      }

      if (skinMatchedAny) {
        matchedSkins++;
      }
    }

    await executeBatchInChunks(statements, 250);

    await db.batch(
      [
        {
          sql: `INSERT INTO metadata (key, value, updated_at) VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          args: ['prices_last_sync_at', now, now],
        },
        {
          sql: `INSERT INTO metadata (key, value, updated_at) VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          args: ['prices_last_error', '', now],
        },
      ],
      'write'
    );

    const details = {
      trigger,
      csfloatEntriesFetched: rawPrices.length,
      csfloatStandardEntries: priceMap.size,
      totalCatalogSkins: catalogRes.rows.length,
      matchedSkins,
      matchedVariants,
    };

    await logSyncEvent(
      'prices',
      'success',
      `CSFloat prices synced (${matchedVariants} variants across ${matchedSkins} skins)`,
      details
    );

    return { ok: true, details };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await setMetadata('prices_last_error', message, new Date().toISOString());
    await logSyncEvent(
      'prices',
      'error',
      `CSFloat price sync failed (cached prices preserved): ${message}`,
      { trigger }
    );
    return { ok: false, error: message };
  }
}

/**
 * Syncs CSFloat prices and USD/TRY rate (initializing catalog first if empty).
 */
export async function syncPricesAndRate(
  trigger = 'manual'
): Promise<FullSyncResult> {
  const startedAt = Date.now();
  const db = await getDb();
  const countRes = await db.execute('SELECT COUNT(*) AS count FROM skins');
  const skinCount = Number(countRes.rows[0]?.count ?? 0);

  let catalog: SyncStepResult | undefined;
  if (skinCount === 0) {
    catalog = await syncCatalog(trigger);
  }

  const [prices, exchangeRate] = await Promise.all([
    syncPrices(trigger),
    syncExchangeRate(trigger),
  ]);

  return {
    ok: (catalog ? catalog.ok : true) && prices.ok && exchangeRate.ok,
    catalog,
    prices,
    exchangeRate,
    durationMs: Date.now() - startedAt,
  };
}

/**
 * Runs a full synchronization: catalog first, followed by CSFloat prices and FX rate.
 */
export async function syncAll(trigger = 'manual'): Promise<FullSyncResult> {
  const startedAt = Date.now();
  const catalog = await syncCatalog(trigger);
  const [prices, exchangeRate] = await Promise.all([
    syncPrices(trigger),
    syncExchangeRate(trigger),
  ]);

  return {
    ok: catalog.ok && prices.ok && exchangeRate.ok,
    catalog,
    prices,
    exchangeRate,
    durationMs: Date.now() - startedAt,
  };
}

import { createClient, type Client, type InStatement } from '@libsql/client';

export const SLOTS = [
  'knife',
  'gloves',
  'ak47',
  'm4a4',
  'm4a1s',
  'usps',
  'glock',
  'deagle',
  'awp',
] as const;

export type SlotType = (typeof SLOTS)[number];

export const STANDARD_WEARS = [
  'Factory New',
  'Minimal Wear',
  'Field-Tested',
  'Well-Worn',
  'Battle-Scarred',
] as const;

export type StandardWear = (typeof STANDARD_WEARS)[number];
export type WearType = StandardWear | 'Vanilla';

export interface SkinRecord {
  id: string;
  name: string;
  weapon_id: number;
  weapon_name: string;
  slot: SlotType;
  paint_index: string | null;
  phase: string | null;
  rarity_name: string;
  rarity_color: string;
  min_float: number | null;
  max_float: number | null;
  image_url: string;
  available_wears: string;
  updated_at: string;
}

export interface SkinPriceRecord {
  skin_id: string;
  wear: string;
  market_hash_name: string;
  price_usd: number;
  min_price_cents: number;
  qty: number;
  updated_at: string;
}

export interface SkinColorRecord {
  skin_id: string;
  is_achromatic: number;
  achromatic_ratio: number;
  primary_hex: string;
  primary_rgb: string;
  primary_hsl: string;
  primary_lab: string;
  primary_cell_id: string;
  sector_id: number | null;
  ring_id: number | null;
  match_delta_e: number;
  dominant_colors: string;
  secondary_tags: string;
  image_cache_path: string;
  analyzed_at: string;
}

export interface MetadataRow {
  key: string;
  value: string;
  updated_at: string;
}

export interface SlotSummary {
  slot: SlotType;
  skinCount: number;
  pricedSkinCount: number;
  priceVariantCount: number;
}

export interface SystemStatusStats {
  totalSkins: number;
  pricedSkins: number;
  pricedVariants: number;
  analyzedColorCount: number;
  usdTryRate: number | null;
  usdTrySource: string | null;
  usdTryUpdatedAt: string | null;
  catalogLastSyncAt: string | null;
  pricesLastSyncAt: string | null;
  pricesLastError: string | null;
  slots: SlotSummary[];
}

interface LibsqlState {
  url: string;
  client: Client;
  schemaPromise: Promise<void> | null;
}

declare global {
  var __cs2ComboLibsql: LibsqlState | undefined;
}

/**
 * Resolves database target: Turso Cloud (`TURSO_DATABASE_URL`) when set,
 * otherwise local libSQL file (`file:local.db`) for local development.
 */
export function getDatabaseTargetInfo(): {
  url: string;
  isCloud: boolean;
} {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (tursoUrl) {
    return { url: tursoUrl, isCloud: true };
  }
  const localUrl = process.env.LIBSQL_LOCAL_URL?.trim() || 'file:local.db';
  return { url: localUrl, isCloud: false };
}

function getSchemaStatements(): string[] {
  const slotCheck = SLOTS.map((s) => `'${s}'`).join(', ');
  return [
    `CREATE TABLE IF NOT EXISTS skins (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      weapon_id INTEGER NOT NULL,
      weapon_name TEXT NOT NULL,
      slot TEXT NOT NULL CHECK(slot IN (${slotCheck})),
      paint_index TEXT,
      phase TEXT,
      rarity_name TEXT NOT NULL,
      rarity_color TEXT NOT NULL,
      min_float REAL,
      max_float REAL,
      image_url TEXT NOT NULL,
      available_wears TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_skins_slot ON skins(slot)',
    'CREATE INDEX IF NOT EXISTS idx_skins_name ON skins(name)',
    'CREATE INDEX IF NOT EXISTS idx_skins_weapon_id ON skins(weapon_id)',
    `CREATE TABLE IF NOT EXISTS skin_prices (
      skin_id TEXT NOT NULL,
      wear TEXT NOT NULL,
      market_hash_name TEXT NOT NULL,
      price_usd REAL NOT NULL,
      min_price_cents INTEGER NOT NULL,
      qty INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (skin_id, wear),
      FOREIGN KEY (skin_id) REFERENCES skins(id) ON DELETE CASCADE
    )`,
    'CREATE INDEX IF NOT EXISTS idx_skin_prices_mhn ON skin_prices(market_hash_name)',
    'CREATE INDEX IF NOT EXISTS idx_skin_prices_usd ON skin_prices(price_usd)',
    `CREATE TABLE IF NOT EXISTS metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sync_type TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_sync_logs_created_at ON sync_logs(created_at DESC)',
    `CREATE TABLE IF NOT EXISTS skin_colors (
      skin_id TEXT PRIMARY KEY,
      is_achromatic INTEGER NOT NULL DEFAULT 0,
      achromatic_ratio REAL NOT NULL,
      primary_hex TEXT NOT NULL,
      primary_rgb TEXT NOT NULL,
      primary_hsl TEXT NOT NULL,
      primary_lab TEXT NOT NULL,
      primary_cell_id TEXT NOT NULL,
      sector_id INTEGER,
      ring_id INTEGER,
      match_delta_e REAL NOT NULL,
      dominant_colors TEXT NOT NULL,
      secondary_tags TEXT NOT NULL,
      image_cache_path TEXT NOT NULL,
      analyzed_at TEXT NOT NULL,
      FOREIGN KEY (skin_id) REFERENCES skins(id) ON DELETE CASCADE
    )`,
    'CREATE INDEX IF NOT EXISTS idx_skin_colors_cell ON skin_colors(primary_cell_id)',
    'CREATE INDEX IF NOT EXISTS idx_skin_colors_sector_ring ON skin_colors(sector_id, ring_id)',
    'CREATE INDEX IF NOT EXISTS idx_skin_colors_achromatic ON skin_colors(is_achromatic)',
  ];
}

function createLibsqlClient(): LibsqlState {
  const { url, isCloud } = getDatabaseTargetInfo();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (isCloud && !authToken && !url.startsWith('http://127.0.0.1')) {
    console.warn(
      '[db] TURSO_DATABASE_URL is set without TURSO_AUTH_TOKEN; remote writes may fail.'
    );
  }

  const client = createClient({
    url,
    ...(authToken ? { authToken } : {}),
    ...(isCloud ? {} : { timeout: 5000 }),
  });

  const state: LibsqlState = { url, client, schemaPromise: null };
  globalThis.__cs2ComboLibsql = state;
  return state;
}

/**
 * Returns the initialized async libSQL client (Turso cloud when configured,
 * otherwise `file:local.db`). Ensures schema tables and indexes exist once.
 */
export async function getDb(): Promise<Client> {
  const { url, isCloud } = getDatabaseTargetInfo();
  let state = globalThis.__cs2ComboLibsql;

  if (!state || state.url !== url) {
    state = createLibsqlClient();
  }

  if (!state.schemaPromise) {
    state.schemaPromise = (async () => {
      if (!isCloud) {
        await state.client.execute('PRAGMA journal_mode = WAL');
      }
      await state.client.execute('PRAGMA foreign_keys = ON');
      await state.client.batch(getSchemaStatements(), 'write');
    })().catch((err) => {
      state!.schemaPromise = null;
      throw err;
    });
  }

  await state.schemaPromise;
  return state.client;
}

/**
 * Executes write statements against libSQL / Turso in deterministic
 * chunks (default 250 statements per `db.batch(..., "write")` transaction).
 */
export async function executeBatchInChunks(
  statements: InStatement[],
  chunkSize = 250
): Promise<void> {
  if (statements.length === 0) return;
  const db = await getDb();
  const size = Math.max(1, chunkSize);

  for (let i = 0; i < statements.length; i += size) {
    const chunk = statements.slice(i, i + size);
    await db.batch(chunk, 'write');
  }
}

/** Reads a single metadata value by key, or returns null if absent. */
export async function getMetadata(key: string): Promise<string | null> {
  const row = await getMetadataRow(key);
  return row ? row.value : null;
}

/** Reads a full metadata row (value + updated_at) by key. */
export async function getMetadataRow(key: string): Promise<MetadataRow | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: 'SELECT key, value, updated_at FROM metadata WHERE key = ?',
    args: [key],
  });
  const row = res.rows[0];
  if (!row) return null;
  return {
    key: String(row.key),
    value: String(row.value),
    updated_at: String(row.updated_at),
  };
}

/** Inserts or updates a metadata key with an ISO timestamp. */
export async function setMetadata(
  key: string,
  value: string,
  updatedAt: string = new Date().toISOString()
): Promise<void> {
  const db = await getDb();
  await db.execute({
    sql: `INSERT INTO metadata (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at`,
    args: [key, value, updatedAt],
  });
}

/** Appends an audit entry into the sync_logs table. */
export async function logSyncEvent(
  syncType: string,
  status: 'success' | 'error' | 'skipped',
  message: string,
  details?: Record<string, unknown>
): Promise<void> {
  const db = await getDb();
  await db.execute({
    sql: `INSERT INTO sync_logs (sync_type, status, message, details, created_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [
      syncType,
      status,
      message,
      details ? JSON.stringify(details) : null,
      new Date().toISOString(),
    ],
  });
}

/** Returns per-slot skin and CSFloat price match counts in fixed SLOTS order. */
export async function getSlotSummary(): Promise<SlotSummary[]> {
  const db = await getDb();
  const res = await db.execute(
    `SELECT
       s.slot AS slot,
       COUNT(DISTINCT s.id) AS skinCount,
       COUNT(DISTINCT CASE WHEN sp.skin_id IS NOT NULL THEN s.id END) AS pricedSkinCount,
       COUNT(sp.wear) AS priceVariantCount
     FROM skins s
     LEFT JOIN skin_prices sp ON sp.skin_id = s.id
     GROUP BY s.slot`
  );

  const bySlot = new Map<SlotType, SlotSummary>();
  for (const row of res.rows) {
    const slot = String(row.slot) as SlotType;
    bySlot.set(slot, {
      slot,
      skinCount: Number(row.skinCount ?? 0),
      pricedSkinCount: Number(row.pricedSkinCount ?? 0),
      priceVariantCount: Number(row.priceVariantCount ?? 0),
    });
  }

  return SLOTS.map((slot) => {
    const found = bySlot.get(slot);
    return (
      found ?? {
        slot,
        skinCount: 0,
        pricedSkinCount: 0,
        priceVariantCount: 0,
      }
    );
  });
}

/** Aggregates overall database counts, FX rate, sync timestamps, and slot breakdowns. */
export async function getStatusStats(): Promise<SystemStatusStats> {
  const db = await getDb();
  const [countsRes, rateRow, usdTrySource, usdTryUpdatedAt, catalogLastSyncAt, pricesLastSyncAt, pricesLastError, slots] =
    await Promise.all([
      db.execute(
        `SELECT
           (SELECT COUNT(*) FROM skins) AS totalSkins,
           (SELECT COUNT(DISTINCT skin_id) FROM skin_prices) AS pricedSkins,
           (SELECT COUNT(*) FROM skin_prices) AS pricedVariants,
           (SELECT COUNT(*) FROM skin_colors) AS analyzedColorCount`
      ),
      getMetadataRow('usd_try_rate'),
      getMetadata('usd_try_source'),
      getMetadata('usd_try_updated_at'),
      getMetadata('catalog_last_sync_at'),
      getMetadata('prices_last_sync_at'),
      getMetadata('prices_last_error'),
      getSlotSummary(),
    ]);

  const countsRow = countsRes.rows[0];
  const parsedRate = rateRow ? Number.parseFloat(rateRow.value) : Number.NaN;
  const usdTryRate =
    Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : null;

  return {
    totalSkins: Number(countsRow?.totalSkins ?? 0),
    pricedSkins: Number(countsRow?.pricedSkins ?? 0),
    pricedVariants: Number(countsRow?.pricedVariants ?? 0),
    analyzedColorCount: Number(countsRow?.analyzedColorCount ?? 0),
    usdTryRate,
    usdTrySource,
    usdTryUpdatedAt: usdTryUpdatedAt ?? rateRow?.updated_at ?? null,
    catalogLastSyncAt,
    pricesLastSyncAt,
    pricesLastError,
    slots,
  };
}

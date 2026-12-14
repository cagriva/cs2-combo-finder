import fs from 'node:fs';
import path from 'node:path';
import type { InStatement } from '@libsql/client';
import sharp from 'sharp';
import {
  findNearestNeutralCell,
  findNearestWheelCell,
  labToRgb,
  rgbToHex,
  rgbToHsl,
  rgbToLab,
  type DominantColor,
  type LAB,
} from './colorWheel';
import {
  executeBatchInChunks,
  getDb,
  logSyncEvent,
  setMetadata,
  type SkinRecord,
  type SlotType,
} from './db';

export type { DominantColor };

const IMAGE_CACHE_DIR = path.join(process.cwd(), 'cache', 'images');
const REALISTIC_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface ExtractedSkinColor {
  skinId: string;
  isAchromatic: boolean;
  achromaticRatio: number;
  primaryColor: DominantColor;
  primaryCellId: string;
  sectorId: number | null;
  ringId: number | null;
  matchDeltaE: number;
  dominantColors: DominantColor[];
  secondaryTags: string[];
  imageCachePath: string;
}

export interface BatchAnalyzeResult {
  totalSkins: number;
  processedCount: number;
  cacheHits: number;
  downloadedCount: number;
  failedCount: number;
  failures: Array<{ skinId: string; name: string; error: string }>;
  durationMs: number;
}

interface WeightedPixel {
  L: number;
  a: number;
  b: number;
  chroma: number;
  weight: number;
}

function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchImageBufferWithBackoff(
  url: string,
  retries = 3,
  baseDelayMs = 800
): Promise<Buffer> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': REALISTIC_USER_AGENT,
          Accept: 'image/avif,image/webp,image/png,image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(20_000),
      });

      if (response.ok) {
        const arrayBuf = await response.arrayBuffer();
        return Buffer.from(arrayBuf);
      }

      const retryable = response.status === 429 || response.status >= 500;
      lastError = new Error(`HTTP ${response.status} fetching image ${url}`);
      if (!retryable || attempt === retries) {
        throw lastError;
      }

      const jitter = Math.floor(Math.random() * 250);
      await sleep(baseDelayMs * Math.pow(2, attempt) + jitter);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt === retries) {
        throw lastError;
      }
      const jitter = Math.floor(Math.random() * 250);
      await sleep(baseDelayMs * Math.pow(2, attempt) + jitter);
    }
  }

  throw lastError ?? new Error(`Failed to fetch image ${url}`);
}

/**
 * Ensures the skin's 128x128 PNG image is cached locally under `cache/images/`,
 * skipping network download when already present on disk.
 */
export async function ensureCachedSkinImage(
  skinId: string,
  imageUrl: string
): Promise<{ cachePath: string; relativePath: string; fromCache: boolean }> {
  fs.mkdirSync(IMAGE_CACHE_DIR, { recursive: true });
  const safeName = `${skinId.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
  const cachePath = path.join(IMAGE_CACHE_DIR, safeName);
  const relativePath = path.posix.join('cache', 'images', safeName);

  try {
    const stat = fs.statSync(cachePath);
    if (stat.isFile() && stat.size > 0) {
      return { cachePath, relativePath, fromCache: true };
    }
  } catch {
    // Cache miss; proceed to download.
  }

  const rawBuffer = await fetchImageBufferWithBackoff(imageUrl);
  const tmpPath = `${cachePath}.${process.pid}.${Date.now()}.tmp`;

  try {
    await sharp(rawBuffer)
      .resize(128, 128, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toFile(tmpPath);

    fs.renameSync(tmpPath, cachePath);
  } catch (err) {
    if (fs.existsSync(tmpPath)) {
      fs.unlinkSync(tmpPath);
    }
    throw err;
  }

  return { cachePath, relativePath, fromCache: false };
}

/**
 * Extracts secondary semantic color/pattern metadata tags from CS2 skin names,
 * Doppler/Gamma Doppler phases, and Vanilla wear state.
 */
export function extractSecondaryPatternTags(
  name: string,
  phase: string | null,
  availableWearsJson: string
): string[] {
  const tags = new Set<string>();
  const lower = name.toLowerCase();

  let hasWears = true;
  try {
    const parsed = JSON.parse(availableWearsJson);
    if (Array.isArray(parsed) && parsed.length === 0) {
      hasWears = false;
    }
  } catch {
    hasWears = true;
  }
  if (!hasWears) {
    tags.add('Vanilla');
  }

  if (phase) {
    tags.add(phase);
    if (phase === 'Ruby') tags.add('Kırmızı');
    if (phase === 'Sapphire') tags.add('Mavi');
    if (phase === 'Emerald') tags.add('Zümrüt Yeşili');
    if (phase === 'Black Pearl') tags.add('Koyu Mor/Siyah');
    if (phase === 'Phase 1') tags.add('Mor/Pembe');
    if (phase === 'Phase 2') tags.add('Pembe/Magenta');
    if (phase === 'Phase 3') tags.add('Camgöbeği/Mavi');
    if (phase === 'Phase 4') tags.add('Mavi/Lacivert');
  }

  if (lower.includes('gamma doppler')) {
    tags.add('Gamma Doppler');
    if (!phase) tags.add('Yeşil/Turkuaz');
  } else if (lower.includes('doppler')) {
    tags.add('Doppler');
  }

  if (lower.includes('marble fade')) {
    tags.add('Marble Fade');
    tags.add('Kırmızı');
    tags.add('Sarı');
    tags.add('Mavi');
  } else if (lower.includes('amber fade')) {
    tags.add('Amber Fade');
    tags.add('Altın/Kehribar');
  } else if (lower.includes('acid fade')) {
    tags.add('Acid Fade');
    tags.add('Yeşil/Sarı');
  } else if (lower.includes('fade')) {
    tags.add('Fade');
    tags.add('Pembe/Mor');
    tags.add('Altın/Sarı');
    tags.add('Turuncu');
  }

  if (lower.includes('case hardened')) {
    tags.add('Case Hardened');
    tags.add('Mavi');
    tags.add('Altın');
  }
  if (lower.includes('printstream')) {
    tags.add('Printstream');
    tags.add('Sedef Beyaz/Siyah');
  }
  if (lower.includes('damascus steel')) {
    tags.add('Damascus Steel');
    tags.add('Gümüş/Çelik');
  }
  if (lower.includes('lore')) {
    tags.add('Lore');
    tags.add('Altın');
  }
  if (lower.includes('tiger tooth')) {
    tags.add('Tiger Tooth');
    tags.add('Altın/Sarı');
  }
  if (lower.includes('crimson web')) {
    tags.add('Crimson Web');
    tags.add('Kırmızı');
  }
  if (lower.includes('slaughter')) {
    tags.add('Slaughter');
    tags.add('Kırmızı');
  }
  if (lower.includes('autotronic')) {
    tags.add('Autotronic');
    tags.add('Kırmızı/Çelik');
  }
  if (lower.includes('ultraviolet')) {
    tags.add('Ultraviolet');
    tags.add('Mor');
  }
  if (lower.includes('gold arabesque') || lower.includes('golden koi')) {
    tags.add('Altın');
  }

  return Array.from(tags);
}

/**
 * Runs deterministic Saturation-Weighted K-Means++ (k=5) in CIELAB space.
 */
function runWeightedKMeans(
  pixels: WeightedPixel[],
  k = 5,
  maxIterations = 25
): Array<{
  L: number;
  a: number;
  b: number;
  totalWeight: number;
  pixelCount: number;
}> {
  const n = pixels.length;
  const actualK = Math.min(k, n);
  if (actualK === 0) return [];

  // Deterministic K-Means++ initialization
  const centroids: Array<{ L: number; a: number; b: number }> = [];
  let firstIdx = 0;
  let maxWeight = -1;
  for (let i = 0; i < n; i++) {
    if (pixels[i].weight > maxWeight) {
      maxWeight = pixels[i].weight;
      firstIdx = i;
    }
  }
  centroids.push({
    L: pixels[firstIdx].L,
    a: pixels[firstIdx].a,
    b: pixels[firstIdx].b,
  });

  const minSqDists = new Float64Array(n).fill(Number.POSITIVE_INFINITY);

  for (let c = 1; c < actualK; c++) {
    const last = centroids[c - 1];
    let bestIdx = 0;
    let bestScore = -1;

    for (let i = 0; i < n; i++) {
      const p = pixels[i];
      const dL = p.L - last.L;
      const da = p.a - last.a;
      const db = p.b - last.b;
      const sqDist = dL * dL + da * da + db * db;
      if (sqDist < minSqDists[i]) {
        minSqDists[i] = sqDist;
      }
      const score = p.weight * minSqDists[i];
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    centroids.push({
      L: pixels[bestIdx].L,
      a: pixels[bestIdx].a,
      b: pixels[bestIdx].b,
    });
  }

  const assignments = new Int32Array(n);

  for (let iter = 0; iter < maxIterations; iter++) {
    const sumL = new Float64Array(actualK);
    const sumA = new Float64Array(actualK);
    const sumB = new Float64Array(actualK);
    const sumW = new Float64Array(actualK);

    for (let i = 0; i < n; i++) {
      const p = pixels[i];
      let bestCluster = 0;
      let bestDist = Number.POSITIVE_INFINITY;

      for (let c = 0; c < actualK; c++) {
        const cent = centroids[c];
        const dL = p.L - cent.L;
        const da = p.a - cent.a;
        const db = p.b - cent.b;
        const sqDist = dL * dL + da * da + db * db;
        if (sqDist < bestDist) {
          bestDist = sqDist;
          bestCluster = c;
        }
      }

      assignments[i] = bestCluster;
      sumL[bestCluster] += p.weight * p.L;
      sumA[bestCluster] += p.weight * p.a;
      sumB[bestCluster] += p.weight * p.b;
      sumW[bestCluster] += p.weight;
    }

    let maxShiftSq = 0;
    for (let c = 0; c < actualK; c++) {
      if (sumW[c] <= 0) continue;
      const nextL = sumL[c] / sumW[c];
      const nextA = sumA[c] / sumW[c];
      const nextB = sumB[c] / sumW[c];
      const dL = nextL - centroids[c].L;
      const da = nextA - centroids[c].a;
      const db = nextB - centroids[c].b;
      const shiftSq = dL * dL + da * da + db * db;
      if (shiftSq > maxShiftSq) {
        maxShiftSq = shiftSq;
      }
      centroids[c] = { L: nextL, a: nextA, b: nextB };
    }

    if (maxShiftSq < 0.0625) {
      break;
    }
  }

  // Final cluster aggregation
  const finalL = new Float64Array(actualK);
  const finalA = new Float64Array(actualK);
  const finalB = new Float64Array(actualK);
  const finalW = new Float64Array(actualK);
  const finalCount = new Int32Array(actualK);

  for (let i = 0; i < n; i++) {
    const p = pixels[i];
    const c = assignments[i];
    finalL[c] += p.weight * p.L;
    finalA[c] += p.weight * p.a;
    finalB[c] += p.weight * p.b;
    finalW[c] += p.weight;
    finalCount[c]++;
  }

  const clusters: Array<{
    L: number;
    a: number;
    b: number;
    totalWeight: number;
    pixelCount: number;
  }> = [];

  for (let c = 0; c < actualK; c++) {
    if (finalCount[c] === 0 || finalW[c] <= 0) continue;
    clusters.push({
      L: finalL[c] / finalW[c],
      a: finalA[c] / finalW[c],
      b: finalB[c] / finalW[c],
      totalWeight: finalW[c],
      pixelCount: finalCount[c],
    });
  }

  clusters.sort((a, b) => b.totalWeight - a.totalWeight);
  return clusters;
}

/**
 * Analyzes a cached 128x128 PNG skin image using CIELAB saturation-weighted
 * K-Means clustering and maps it to the 16x7 color wheel or auxiliary neutrals.
 */
export async function extractColorsFromImageFile(
  skin: Pick<SkinRecord, 'id' | 'name' | 'phase' | 'available_wears'>,
  cachePath: string,
  relativePath: string
): Promise<ExtractedSkinColor> {
  const { data } = await sharp(cachePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const opaqueRaw: Array<{ L: number; a: number; b: number; chroma: number }> =
    [];
  let lowChromaCount = 0;
  let vividChromaCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha < 128) continue;

    const lab = rgbToLab({
      r: data[i],
      g: data[i + 1],
      b: data[i + 2],
    });
    const chroma = Math.hypot(lab.a, lab.b);
    opaqueRaw.push({ L: lab.L, a: lab.a, b: lab.b, chroma });

    if (chroma < 14) {
      lowChromaCount++;
    }
    if (chroma >= 22) {
      vividChromaCount++;
    }
  }

  const secondaryTags = extractSecondaryPatternTags(
    skin.name,
    skin.phase,
    skin.available_wears
  );

  if (opaqueRaw.length === 0) {
    const fallbackRgb = { r: 142, g: 148, b: 158 };
    const fallbackLab = rgbToLab(fallbackRgb);
    const fallbackColor: DominantColor = {
      hex: rgbToHex(fallbackRgb),
      rgb: fallbackRgb,
      hsl: rgbToHsl(fallbackRgb),
      lab: fallbackLab,
      weight: 100,
      pixelShare: 100,
    };
    const match = findNearestNeutralCell(fallbackLab, false);
    return {
      skinId: skin.id,
      isAchromatic: true,
      achromaticRatio: 1,
      primaryColor: fallbackColor,
      primaryCellId: match.cell.id,
      sectorId: null,
      ringId: null,
      matchDeltaE: match.deltaE,
      dominantColors: [fallbackColor],
      secondaryTags,
      imageCachePath: relativePath,
    };
  }

  const opaqueCount = opaqueRaw.length;
  const achromaticRatio = roundTo(lowChromaCount / opaqueCount, 4);
  const vividRatio = vividChromaCount / opaqueCount;
  const isAchromatic = achromaticRatio >= 0.85 && vividRatio < 0.015;

  const weightedPixels: WeightedPixel[] = opaqueRaw.map((p) => {
    let weight = 1;
    if (!isAchromatic) {
      if (p.L < 20 && p.chroma < 20) {
        weight = 0.01;
      } else if (p.chroma < 12) {
        weight = 0.02;
      } else {
        weight = Math.min(120, Math.pow(p.chroma / 15, 2.5));
      }
    }
    return {
      L: p.L,
      a: p.a,
      b: p.b,
      chroma: p.chroma,
      weight,
    };
  });

  const clusters = runWeightedKMeans(weightedPixels, 5, 25);
  const topClusters = clusters.slice(0, 4);
  const totalTopWeight = topClusters.reduce(
    (acc, cluster) => acc + cluster.totalWeight,
    0
  );

  let dominantColors: DominantColor[] = topClusters.map((cluster) => {
    const lab: LAB = {
      L: roundTo(cluster.L, 4),
      a: roundTo(cluster.a, 4),
      b: roundTo(cluster.b, 4),
    };
    const rgb = labToRgb(lab);
    return {
      hex: rgbToHex(rgb),
      rgb,
      hsl: rgbToHsl(rgb),
      lab,
      weight:
        totalTopWeight > 0
          ? roundTo((cluster.totalWeight / totalTopWeight) * 100, 2)
          : 0,
      pixelShare: roundTo((cluster.pixelCount / opaqueCount) * 100, 2),
    };
  });

  // Normalize weights so top 4 sum cleanly to 100.0
  if (dominantColors.length > 0) {
    const weightSum = dominantColors.reduce((acc, c) => acc + c.weight, 0);
    if (weightSum > 0) {
      dominantColors[0] = {
        ...dominantColors[0],
        weight: roundTo(dominantColors[0].weight + (100 - weightSum), 2),
      };
    }
  }

  let primaryColor = dominantColors[0];

  if (isAchromatic) {
    const match = findNearestNeutralCell(primaryColor.lab, false);
    return {
      skinId: skin.id,
      isAchromatic: true,
      achromaticRatio,
      primaryColor,
      primaryCellId: match.cell.id,
      sectorId: null,
      ringId: null,
      matchDeltaE: match.deltaE,
      dominantColors,
      secondaryTags,
      imageCachePath: relativePath,
    };
  }

  // For chromatic skins, prefer a bright chromatic cluster (L >= 22, C >= 18)
  // over dark shaded trim before falling back to any C >= 12 cluster.
  let chromaticIndex = dominantColors.findIndex(
    (c) => c.lab.L >= 22 && Math.hypot(c.lab.a, c.lab.b) >= 18
  );
  if (chromaticIndex === -1) {
    chromaticIndex = dominantColors.findIndex(
      (c) => Math.hypot(c.lab.a, c.lab.b) >= 12
    );
  }
  if (chromaticIndex > 0) {
    primaryColor = dominantColors[chromaticIndex];
    dominantColors = [
      primaryColor,
      ...dominantColors.filter((_, idx) => idx !== chromaticIndex),
    ];
  }

  const match = findNearestWheelCell(primaryColor.lab);
  return {
    skinId: skin.id,
    isAchromatic: false,
    achromaticRatio,
    primaryColor,
    primaryCellId: match.cell.id,
    sectorId: match.cell.sectorId,
    ringId: match.cell.ringId,
    matchDeltaE: match.deltaE,
    dominantColors,
    secondaryTags,
    imageCachePath: relativePath,
  };
}

const UPSERT_SKIN_COLOR_SQL = `
  INSERT INTO skin_colors (
    skin_id, is_achromatic, achromatic_ratio,
    primary_hex, primary_rgb, primary_hsl, primary_lab,
    primary_cell_id, sector_id, ring_id, match_delta_e,
    dominant_colors, secondary_tags, image_cache_path, analyzed_at
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(skin_id) DO UPDATE SET
    is_achromatic = excluded.is_achromatic,
    achromatic_ratio = excluded.achromatic_ratio,
    primary_hex = excluded.primary_hex,
    primary_rgb = excluded.primary_rgb,
    primary_hsl = excluded.primary_hsl,
    primary_lab = excluded.primary_lab,
    primary_cell_id = excluded.primary_cell_id,
    sector_id = excluded.sector_id,
    ring_id = excluded.ring_id,
    match_delta_e = excluded.match_delta_e,
    dominant_colors = excluded.dominant_colors,
    secondary_tags = excluded.secondary_tags,
    image_cache_path = excluded.image_cache_path,
    analyzed_at = excluded.analyzed_at
`;

function buildColorUpsertStatement(
  extracted: ExtractedSkinColor,
  analyzedAt: string
): InStatement {
  return {
    sql: UPSERT_SKIN_COLOR_SQL,
    args: [
      extracted.skinId,
      extracted.isAchromatic ? 1 : 0,
      extracted.achromaticRatio,
      extracted.primaryColor.hex,
      JSON.stringify(extracted.primaryColor.rgb),
      JSON.stringify(extracted.primaryColor.hsl),
      JSON.stringify(extracted.primaryColor.lab),
      extracted.primaryCellId,
      extracted.sectorId,
      extracted.ringId,
      extracted.matchDeltaE,
      JSON.stringify(extracted.dominantColors),
      JSON.stringify(extracted.secondaryTags),
      extracted.imageCachePath,
      analyzedAt,
    ],
  };
}

/** Downloads/caches a skin image, extracts its color profile, and upserts to Turso/libSQL. */
export async function analyzeAndSaveSkinColor(
  skin: SkinRecord
): Promise<{ extracted: ExtractedSkinColor; fromCache: boolean }> {
  const { cachePath, relativePath, fromCache } = await ensureCachedSkinImage(
    skin.id,
    skin.image_url
  );
  const extracted = await extractColorsFromImageFile(
    skin,
    cachePath,
    relativePath
  );

  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(buildColorUpsertStatement(extracted, now));

  return { extracted, fromCache };
}

/**
 * Processes all skins in the database with a bounded parallel worker pool
 * and batch-writes color profiles in 250-row chunks.
 */
export async function analyzeAllSkins(options?: {
  concurrency?: number;
  onProgress?: (done: number, total: number, skinName: string) => void;
}): Promise<BatchAnalyzeResult> {
  const startedAt = Date.now();
  const concurrency = Math.max(1, Math.min(20, options?.concurrency ?? 10));
  const db = await getDb();

  const skinsRes = await db.execute(
    'SELECT * FROM skins ORDER BY slot, name, id'
  );
  const skins: SkinRecord[] = skinsRes.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    weapon_id: Number(r.weapon_id),
    weapon_name: String(r.weapon_name),
    slot: String(r.slot) as SlotType,
    paint_index:
      r.paint_index !== null && r.paint_index !== undefined
        ? String(r.paint_index)
        : null,
    phase:
      r.phase !== null && r.phase !== undefined ? String(r.phase) : null,
    rarity_name: String(r.rarity_name),
    rarity_color: String(r.rarity_color),
    min_float:
      r.min_float !== null && r.min_float !== undefined
        ? Number(r.min_float)
        : null,
    max_float:
      r.max_float !== null && r.max_float !== undefined
        ? Number(r.max_float)
        : null,
    image_url: String(r.image_url),
    available_wears: String(r.available_wears),
    updated_at: String(r.updated_at),
  }));

  const totalSkins = skins.length;
  let nextIndex = 0;
  let processedCount = 0;
  let cacheHits = 0;
  let downloadedCount = 0;
  const failures: Array<{ skinId: string; name: string; error: string }> = [];
  const extractedList: ExtractedSkinColor[] = [];

  async function worker(): Promise<void> {
    while (true) {
      const idx = nextIndex++;
      if (idx >= totalSkins) return;

      const skin = skins[idx];
      try {
        const { cachePath, relativePath, fromCache } =
          await ensureCachedSkinImage(skin.id, skin.image_url);
        const extracted = await extractColorsFromImageFile(
          skin,
          cachePath,
          relativePath
        );
        extractedList.push(extracted);
        if (fromCache) {
          cacheHits++;
        } else {
          downloadedCount++;
        }
      } catch (error) {
        failures.push({
          skinId: skin.id,
          name: skin.name,
          error: error instanceof Error ? error.message : String(error),
        });
      } finally {
        processedCount++;
        options?.onProgress?.(processedCount, totalSkins, skin.name);
      }
    }
  }

  const workerCount = Math.min(concurrency, totalSkins);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const now = new Date().toISOString();
  const statements = extractedList.map((extracted) =>
    buildColorUpsertStatement(extracted, now)
  );
  await executeBatchInChunks(statements, 250);

  const durationMs = Date.now() - startedAt;
  await setMetadata('colors_last_analyzed_at', now, now);

  const summaryDetails = {
    totalSkins,
    processedCount,
    cacheHits,
    downloadedCount,
    failedCount: failures.length,
    durationMs,
    concurrency,
  };

  await logSyncEvent(
    'color_analysis',
    failures.length === 0 ? 'success' : 'error',
    `Analyzed ${processedCount - failures.length}/${totalSkins} skin colors (${failures.length} failed)`,
    summaryDetails
  );

  return {
    totalSkins,
    processedCount,
    cacheHits,
    downloadedCount,
    failedCount: failures.length,
    failures,
    durationMs,
  };
}

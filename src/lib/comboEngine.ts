import {
  WHEEL_CELLS,
  deltaE2000,
  getCellById,
  getSectorById,
  hexToRgb,
  rgbToLab,
  type DominantColor,
  type LAB,
  type PaletteCell,
} from './colorWheel';
import {
  SLOTS,
  getDb,
  getStatusStats,
  type SlotType,
} from './db';
import { isValidKnifeType, type KnifeTypeName } from './knifeTypes';

export type HarmonyMode =
  | 'monochromatic'
  | 'analogous'
  | 'complementary'
  | 'split_complementary'
  | 'triadic'
  | 'custom';

export type BudgetStrategy =
  | 'balanced'
  | 'knife_glove_heavy'
  | 'weapons_heavy';

export type MinWearPreference = 'any' | 'ft_or_better' | 'mw_or_better';

export type SelectedColorInput =
  | string
  | {
      id?: string;
      hex?: string;
      lab?: LAB;
      sectorId?: number | null;
      ringId?: number | null;
    };

export type LockedSkinInput = Partial<
  Record<SlotType, string | { skinId: string; wear?: string }>
>;

export interface RecommendRequest {
  selectedColors: SelectedColorInput[];
  harmonyMode?: HarmonyMode;
  budgetTRY: number;
  allowBudgetFlexibility?: boolean;
  budgetStrategy?: BudgetStrategy;
  allowNeutralAccents?: boolean;
  minWearPreference?: MinWearPreference;
  preferredKnifeType?: string | null;
  lockedSkins?: LockedSkinInput;
}

export interface NormalizedRecommendRequest {
  selectedColors: TargetPaletteEntry[];
  harmonyMode: HarmonyMode;
  budgetTRY: number;
  effectiveBudgetTRY: number;
  allowBudgetFlexibility: boolean;
  budgetStrategy: BudgetStrategy;
  allowNeutralAccents: boolean;
  minWearPreference: MinWearPreference;
  preferredKnifeType: KnifeTypeName | null;
  lockedSkins: Partial<Record<SlotType, { skinId: string; wear?: string }>>;
}

interface TargetPaletteEntry {
  id: string;
  name: string;
  hex: string;
  lab: LAB;
  sectorId: number | null;
  ringId: number | null;
  weight: number;
  isNeutral: boolean;
}

interface DbCandidateRow {
  skinId: string;
  name: string;
  weaponId: number;
  weaponName: string;
  slot: SlotType;
  phase: string | null;
  rarityName: string;
  rarityColor: string;
  imageUrl: string;
  wear: string;
  marketHashName: string;
  priceUsd: number;
  minPriceCents: number;
  qty: number;
  isAchromatic: boolean;
  primaryHex: string;
  primaryLab: LAB;
  primaryCellId: string;
  sectorId: number | null;
  ringId: number | null;
  dominantColors: DominantColor[];
  secondaryTags: string[];
}

interface ScoredCandidate extends DbCandidateRow {
  paletteScore: number;
  wearPenalty: number;
  wearCleanliness: number;
  wearRank: number;
}

export interface WearOption {
  wear: string;
  marketHashName: string;
  priceUSD: number;
  priceTRY: number;
  qty: number;
  csfloatSearchUrl: string;
  wearCleanliness: number;
}

export interface RecommendedSlotItem {
  slot: SlotType;
  skinId: string;
  name: string;
  weaponName: string;
  phase: string | null;
  rarityName: string;
  rarityColor: string;
  imageUrl: string;
  wear: string;
  marketHashName: string;
  priceUSD: number;
  priceTRY: number;
  qty: number;
  csfloatSearchUrl: string;
  primaryHex: string;
  primaryCellId: string;
  dominantHexes: string[];
  isAchromatic: boolean;
  isLocked: boolean;
  paletteScore: number;
  gloveSynergyScore: number;
  wearCleanliness: number;
  matchScore: number;
  reason: string;
  wearOptions: WearOption[];
  alternatives: AlternativeSlotSkin[];
}

export interface AlternativeSlotSkin
  extends Omit<RecommendedSlotItem, 'isLocked' | 'alternatives'> {
  priceDeltaTRY: number;
}

export interface ComboPackage {
  id: 'max_color_harmony' | 'balanced_clean' | 'alternative_character';
  title: string;
  subtitle: string;
  budgetStatus: 'full_9_slot' | 'weapons_only_fallback' | 'below_minimum';
  totalPriceUSD: number;
  totalPriceTRY: number;
  budgetUtilizationPct: number;
  overallHarmonyScore: number;
  gloveWeaponSynergyScore: number;
  averageWearCleanliness: number;
  extractedPaletteHex: string[];
  slots: Record<SlotType, RecommendedSlotItem | null>;
}

export interface MinimumFullComboSuggestion {
  knife: RecommendedSlotItem;
  gloves: RecommendedSlotItem;
  minimumFull9SlotUSD: number;
  minimumFull9SlotTRY: number;
  additionalNeededTRY: number;
  message: string;
}

export interface RecommendResponse {
  ok: true;
  currency: {
    usdTryRate: number;
    source: string | null;
    updatedAt: string | null;
  };
  input: {
    budgetTRY: number;
    effectiveBudgetTRY: number;
    budgetUSD: number;
    harmonyMode: HarmonyMode;
    budgetStrategy: BudgetStrategy;
    allowNeutralAccents: boolean;
    minWearPreference: MinWearPreference;
    preferredKnifeType: KnifeTypeName | null;
    selectedPalette: Array<{
      id: string;
      name: string;
      hex: string;
      sectorId: number | null;
      ringId: number | null;
    }>;
    expandedHarmonyHexes: string[];
  };
  budgetWarning: string | null;
  minimumThresholds: {
    full9SlotTRY: number;
    knifeGlovesTRY: number;
    weapons7TRY: number;
  };
  minimumFullComboSuggestion: MinimumFullComboSuggestion | null;
  packages: ComboPackage[];
  computedInMs: number;
}

interface PackageProfile {
  id: ComboPackage['id'];
  title: string;
  subtitle: string;
  paletteWeight: number;
  synergyWeight: number;
  wearPenaltyWeight: number;
}

const WEAPON_SLOTS: readonly SlotType[] = [
  'ak47',
  'awp',
  'm4a1s',
  'm4a4',
  'deagle',
  'usps',
  'glock',
];

const UPGRADE_PRIORITY: readonly SlotType[] = [
  'knife',
  'gloves',
  'ak47',
  'awp',
  'm4a1s',
  'm4a4',
  'deagle',
  'usps',
  'glock',
];

const STRATEGY_WEIGHTS: Record<BudgetStrategy, Record<SlotType, number>> = {
  balanced: {
    knife: 0.32,
    gloves: 0.24,
    ak47: 0.11,
    awp: 0.1,
    m4a1s: 0.06,
    m4a4: 0.06,
    deagle: 0.04,
    usps: 0.04,
    glock: 0.03,
  },
  knife_glove_heavy: {
    knife: 0.5,
    gloves: 0.3,
    ak47: 0.05,
    awp: 0.046,
    m4a1s: 0.027,
    m4a4: 0.027,
    deagle: 0.018,
    usps: 0.018,
    glock: 0.014,
  },
  weapons_heavy: {
    knife: 0.22,
    gloves: 0.18,
    ak47: 0.15,
    awp: 0.136,
    m4a1s: 0.082,
    m4a4: 0.082,
    deagle: 0.055,
    usps: 0.055,
    glock: 0.04,
  },
};

const WEAR_METRICS: Record<
  string,
  { penalty: number; cleanliness: number; rank: number }
> = {
  'Factory New': { penalty: 0, cleanliness: 100, rank: 5 },
  Vanilla: { penalty: 0, cleanliness: 100, rank: 5 },
  'Minimal Wear': { penalty: 2, cleanliness: 92, rank: 4 },
  'Field-Tested': { penalty: 5, cleanliness: 80, rank: 3 },
  'Well-Worn': { penalty: 11, cleanliness: 58, rank: 2 },
  'Battle-Scarred': { penalty: 16, cleanliness: 38, rank: 1 },
};

const PACKAGE_PROFILES: readonly PackageProfile[] = [
  {
    id: 'max_color_harmony',
    title: 'Maksimum Renk Uyumu',
    subtitle:
      'Seçilen spektrum renkleri ve eldiven-silah senkronizasyonu en yüksek kombo',
    paletteWeight: 0.5,
    synergyWeight: 0.5,
    wearPenaltyWeight: 0.18,
  },
  {
    id: 'balanced_clean',
    title: 'Dengeli & Temiz Görünüm',
    subtitle:
      'Renk uyumunu korurken daha temiz aşınma (FT/MW/FN) önceliği sunan kombo',
    paletteWeight: 0.42,
    synergyWeight: 0.38,
    wearPenaltyWeight: 0.72,
  },
  {
    id: 'alternative_character',
    title: 'Alternatif Karakter',
    subtitle:
      'Farklı bıçak ve eldiven ikilisiyle yaratıcı karakter sunan alternatif kombo',
    paletteWeight: 0.48,
    synergyWeight: 0.44,
    wearPenaltyWeight: 0.28,
  },
];

const VALID_HARMONY_MODES = new Set<HarmonyMode>([
  'monochromatic',
  'analogous',
  'complementary',
  'split_complementary',
  'triadic',
  'custom',
]);

const VALID_BUDGET_STRATEGIES = new Set<BudgetStrategy>([
  'balanced',
  'knife_glove_heavy',
  'weapons_heavy',
]);

const VALID_WEAR_PREFS = new Set<MinWearPreference>([
  'any',
  'ft_or_better',
  'mw_or_better',
]);

const WHEEL_CELL_BY_SECTOR_RING = new Map<string, PaletteCell>(
  WHEEL_CELLS.map((cell) => [`${cell.sectorId}-${cell.ringId}`, cell])
);

const HARMONY_PAIR_CACHE = new Map<string, number>();

function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function wrapSector(sectorId: number): number {
  return ((sectorId % 16) + 16) % 16;
}

function clampRing(ringId: number): number {
  return clamp(Math.round(ringId), 1, 7);
}

function resolveWheelCell(sectorId: number, ringId: number): PaletteCell | null {
  return (
    WHEEL_CELL_BY_SECTOR_RING.get(
      `${wrapSector(sectorId)}-${clampRing(ringId)}`
    ) ?? null
  );
}

function deltaEToScore(de: number): number {
  return 100 * Math.exp(-Math.pow(de / 28, 1.65));
}

function parseColorInput(input: SelectedColorInput): TargetPaletteEntry {
  if (typeof input === 'string') {
    const cell = getCellById(input.trim());
    if (!cell) {
      throw new Error(`Geçersiz renk hücresi ID'si: "${input}"`);
    }
    return {
      id: cell.id,
      name: cell.name,
      hex: cell.hex,
      lab: cell.lab,
      sectorId: cell.sectorId,
      ringId: cell.ringId,
      weight: 1,
      isNeutral: cell.kind !== 'wheel',
    };
  }

  if (!input || typeof input !== 'object') {
    throw new Error('selectedColors elemanları metin ID veya renk nesnesi olmalıdır.');
  }

  if (input.id) {
    const cell = getCellById(input.id);
    if (cell) {
      return {
        id: cell.id,
        name: cell.name,
        hex: cell.hex,
        lab: cell.lab,
        sectorId: cell.sectorId,
        ringId: cell.ringId,
        weight: 1,
        isNeutral: cell.kind !== 'wheel',
      };
    }
  }

  if (
    typeof input.sectorId === 'number' &&
    typeof input.ringId === 'number'
  ) {
    const cell = resolveWheelCell(input.sectorId, input.ringId);
    if (cell) {
      return {
        id: cell.id,
        name: cell.name,
        hex: cell.hex,
        lab: cell.lab,
        sectorId: cell.sectorId,
        ringId: cell.ringId,
        weight: 1,
        isNeutral: false,
      };
    }
  }

  if (input.hex) {
    const rgb = hexToRgb(input.hex);
    const lab = input.lab ?? rgbToLab(rgb);
    const chroma = Math.hypot(lab.a, lab.b);
    return {
      id: input.id ?? `custom-${input.hex.toUpperCase()}`,
      name: input.hex.toUpperCase(),
      hex: input.hex.toUpperCase(),
      lab,
      sectorId: input.sectorId ?? null,
      ringId: input.ringId ?? null,
      weight: 1,
      isNeutral: chroma < 14,
    };
  }

  if (input.lab) {
    return {
      id: input.id ?? 'custom-lab',
      name: 'Özel Renk',
      hex: '#FFFFFF',
      lab: input.lab,
      sectorId: input.sectorId ?? null,
      ringId: input.ringId ?? null,
      weight: 1,
      isNeutral: Math.hypot(input.lab.a, input.lab.b) < 14,
    };
  }

  throw new Error('Renk seçiminde geçerli bir id, sectorId/ringId veya hex bulunamadı.');
}

/** Validates and normalizes the incoming POST /api/recommend payload. */
export function validateRecommendInput(
  rawBody: unknown
): NormalizedRecommendRequest {
  if (!rawBody || typeof rawBody !== 'object') {
    throw new Error('İstek gövdesi geçerli bir JSON nesnesi olmalıdır.');
  }

  const body = rawBody as Record<string, unknown>;

  if (!Array.isArray(body.selectedColors)) {
    throw new Error('selectedColors alanı bir dizi olmalıdır.');
  }
  if (body.selectedColors.length < 1 || body.selectedColors.length > 4) {
    throw new Error('selectedColors en az 1, en fazla 4 renk içermelidir.');
  }

  const selectedColors = body.selectedColors.map((item) =>
    parseColorInput(item as SelectedColorInput)
  );

  const harmonyMode = (body.harmonyMode ?? 'analogous') as HarmonyMode;
  if (!VALID_HARMONY_MODES.has(harmonyMode)) {
    throw new Error(`Desteklenmeyen harmonyMode: ${String(body.harmonyMode)}`);
  }

  const budgetTRY = Number(body.budgetTRY);
  if (!Number.isFinite(budgetTRY) || budgetTRY <= 0) {
    throw new Error('budgetTRY pozitif bir sayı olmalıdır.');
  }

  const allowBudgetFlexibility = Boolean(body.allowBudgetFlexibility ?? false);
  const effectiveBudgetTRY = allowBudgetFlexibility
    ? roundTo(budgetTRY * 1.05, 2)
    : roundTo(budgetTRY, 2);

  const budgetStrategy = (body.budgetStrategy ?? 'balanced') as BudgetStrategy;
  if (!VALID_BUDGET_STRATEGIES.has(budgetStrategy)) {
    throw new Error(
      `Desteklenmeyen budgetStrategy: ${String(body.budgetStrategy)}`
    );
  }

  const allowNeutralAccents =
    body.allowNeutralAccents === undefined
      ? true
      : Boolean(body.allowNeutralAccents);

  const minWearPreference = (body.minWearPreference ??
    'any') as MinWearPreference;
  if (!VALID_WEAR_PREFS.has(minWearPreference)) {
    throw new Error(
      `Desteklenmeyen minWearPreference: ${String(body.minWearPreference)}`
    );
  }

  let preferredKnifeType: KnifeTypeName | null = null;
  if (
    body.preferredKnifeType !== undefined &&
    body.preferredKnifeType !== null &&
    body.preferredKnifeType !== '' &&
    body.preferredKnifeType !== 'all'
  ) {
    if (typeof body.preferredKnifeType !== 'string') {
      throw new Error('preferredKnifeType metin olmalıdır.');
    }
    const trimmedKnife = body.preferredKnifeType.trim();
    if (!isValidKnifeType(trimmedKnife)) {
      throw new Error(`Geçersiz bıçak modeli: "${trimmedKnife}"`);
    }
    preferredKnifeType = trimmedKnife;
  }

  const lockedSkins: Partial<
    Record<SlotType, { skinId: string; wear?: string }>
  > = {};

  if (body.lockedSkins !== undefined && body.lockedSkins !== null) {
    if (typeof body.lockedSkins !== 'object') {
      throw new Error('lockedSkins bir nesne olmalıdır.');
    }
    const slotSet = new Set<string>(SLOTS);
    for (const [slotKey, val] of Object.entries(
      body.lockedSkins as Record<string, unknown>
    )) {
      if (!slotSet.has(slotKey)) {
        throw new Error(`lockedSkins içinde geçersiz slot: ${slotKey}`);
      }
      if (!val) continue;
      const slot = slotKey as SlotType;
      if (typeof val === 'string') {
        lockedSkins[slot] = { skinId: val };
      } else if (
        typeof val === 'object' &&
        typeof (val as { skinId?: unknown }).skinId === 'string'
      ) {
        const entry = val as { skinId: string; wear?: unknown };
        lockedSkins[slot] = {
          skinId: entry.skinId,
          wear: typeof entry.wear === 'string' ? entry.wear : undefined,
        };
      } else {
        throw new Error(
          `lockedSkins.${slot} için skinId metni veya { skinId, wear } nesnesi gereklidir.`
        );
      }
    }
  }

  return {
    selectedColors,
    harmonyMode,
    budgetTRY: roundTo(budgetTRY, 2),
    effectiveBudgetTRY,
    allowBudgetFlexibility,
    budgetStrategy,
    allowNeutralAccents,
    minWearPreference,
    preferredKnifeType,
    lockedSkins,
  };
}

/** Expands user-selected colors according to the chosen color harmony rule. */
function buildTargetPalette(
  selected: TargetPaletteEntry[],
  harmonyMode: HarmonyMode
): {
  entries: TargetPaletteEntry[];
  targetSectors: Set<number>;
  hasExplicitNeutral: boolean;
} {
  const byId = new Map<string, TargetPaletteEntry>();
  const targetSectors = new Set<number>();
  let hasExplicitNeutral = false;

  const pushEntry = (entry: TargetPaletteEntry) => {
    const existing = byId.get(entry.id);
    if (!existing || entry.weight > existing.weight) {
      byId.set(entry.id, entry);
    }
    if (entry.sectorId !== null) {
      targetSectors.add(entry.sectorId);
    }
  };

  for (const base of selected) {
    if (base.isNeutral) {
      hasExplicitNeutral = true;
    }
    pushEntry({ ...base, weight: 1 });

    if (base.sectorId === null || base.ringId === null || harmonyMode === 'custom') {
      continue;
    }

    const s = base.sectorId;
    const r = base.ringId;

    const addWheel = (sectorId: number, ringId: number, weight: number) => {
      const cell = resolveWheelCell(sectorId, ringId);
      if (!cell) return;
      pushEntry({
        id: cell.id,
        name: cell.name,
        hex: cell.hex,
        lab: cell.lab,
        sectorId: cell.sectorId,
        ringId: cell.ringId,
        weight,
        isNeutral: false,
      });
    };

    if (harmonyMode === 'monochromatic') {
      addWheel(s, r - 1, 0.92);
      addWheel(s, r + 1, 0.92);
      addWheel(s, r - 2, 0.84);
      addWheel(s, r + 2, 0.84);
    } else if (harmonyMode === 'analogous') {
      addWheel(s - 1, r, 0.94);
      addWheel(s + 1, r, 0.94);
      addWheel(s - 1, r - 1, 0.85);
      addWheel(s + 1, r + 1, 0.85);
    } else if (harmonyMode === 'complementary') {
      addWheel(s + 8, r, 0.96);
      addWheel(s + 8, r - 1, 0.88);
      addWheel(s + 8, r + 1, 0.88);
    } else if (harmonyMode === 'split_complementary') {
      addWheel(s + 7, r, 0.94);
      addWheel(s + 9, r, 0.94);
      addWheel(s + 7, r - 1, 0.85);
      addWheel(s + 9, r + 1, 0.85);
    } else if (harmonyMode === 'triadic') {
      addWheel(s + 5, r, 0.94);
      addWheel(s + 11, r, 0.94);
      addWheel(s + 5, r - 1, 0.85);
      addWheel(s + 11, r + 1, 0.85);
    }
  }

  return {
    entries: Array.from(byId.values()),
    targetSectors,
    hasExplicitNeutral,
  };
}

function getHarmoniousSectorSet(
  sectorId: number,
  harmonyMode: HarmonyMode
): number[] {
  if (harmonyMode === 'monochromatic' || harmonyMode === 'custom') {
    return [wrapSector(sectorId)];
  }
  if (harmonyMode === 'analogous') {
    return [wrapSector(sectorId - 1), wrapSector(sectorId), wrapSector(sectorId + 1)];
  }
  if (harmonyMode === 'complementary') {
    return [wrapSector(sectorId), wrapSector(sectorId + 8)];
  }
  if (harmonyMode === 'split_complementary') {
    return [wrapSector(sectorId), wrapSector(sectorId + 7), wrapSector(sectorId + 9)];
  }
  return [wrapSector(sectorId), wrapSector(sectorId + 5), wrapSector(sectorId + 11)];
}

/** Evaluates weighted CIEDE2000 closeness of a skin's top 3 colors to target palette. */
function computePaletteScore(
  skin: DbCandidateRow,
  targetPalette: TargetPaletteEntry[],
  targetSectors: Set<number>,
  allowNeutralAccents: boolean,
  hasExplicitNeutral: boolean
): number {
  const doms = skin.dominantColors.slice(0, 3);
  const posWeights = [0.6, 0.27, 0.13];

  let scoreSum = 0;
  let weightSum = 0;

  for (let i = 0; i < doms.length; i++) {
    const domLab = doms[i].lab;
    const w = posWeights[i] ?? 0.1;
    let bestTargetScore = 0;

    for (const target of targetPalette) {
      const de = deltaE2000(domLab, target.lab);
      const sim = deltaEToScore(de) * target.weight;
      if (sim > bestTargetScore) {
        bestTargetScore = sim;
      }
    }

    scoreSum += w * bestTargetScore;
    weightSum += w;
  }

  let baseScore = weightSum > 0 ? scoreSum / weightSum : 0;

  if (!skin.isAchromatic && skin.sectorId !== null) {
    if (targetSectors.has(skin.sectorId)) {
      baseScore = Math.min(100, baseScore + 6);
    } else {
      for (const tSec of targetSectors) {
        const diff = Math.abs(skin.sectorId - tSec);
        const circ = Math.min(diff, 16 - diff);
        if (circ === 1) {
          baseScore = Math.min(100, baseScore + 2.5);
          break;
        }
      }
    }
  }

  if (skin.isAchromatic && !hasExplicitNeutral) {
    if (allowNeutralAccents) {
      // Neutral skins (Printstream, Slate, Nocts, Vanilla) act as clean balancers
      // without beating strong chromatic matches (82-99).
      baseScore = clamp(Math.max(baseScore, 71), 65, 78);
    } else {
      baseScore = baseScore * 0.55;
    }
  }

  return roundTo(clamp(baseScore, 0, 100), 2);
}

/** Computes direct and harmonic CIEDE2000 synergy between an item and the equipped glove. */
function computeGloveSynergyScore(
  item: DbCandidateRow,
  glove: DbCandidateRow,
  harmonyMode: HarmonyMode,
  allowNeutralAccents: boolean
): number {
  const cacheKey = `${item.skinId}|${glove.skinId}|${harmonyMode}|${allowNeutralAccents ? 1 : 0}`;
  const cached = HARMONY_PAIR_CACHE.get(cacheKey);
  if (cached !== undefined) {
    return cached;
  }

  const itemCols = item.dominantColors.slice(0, 3);
  const gloveCols = glove.dominantColors.slice(0, 3);
  const posWeights = [0.62, 0.25, 0.13];

  let directSum = 0;
  let weightSum = 0;

  for (let i = 0; i < itemCols.length; i++) {
    const w = posWeights[i] ?? 0.1;
    let best = 0;
    for (let j = 0; j < gloveCols.length; j++) {
      const gloveWeight = j === 0 ? 1 : j === 1 ? 0.94 : 0.88;
      const sim = deltaEToScore(deltaE2000(itemCols[i].lab, gloveCols[j].lab)) * gloveWeight;
      if (sim > best) best = sim;
    }
    directSum += w * best;
    weightSum += w;
  }

  let score = weightSum > 0 ? directSum / weightSum : 0;

  // Support contrast harmony modes (e.g. turquoise gloves + orange/red weapons)
  if (
    !item.isAchromatic &&
    !glove.isAchromatic &&
    glove.sectorId !== null &&
    glove.ringId !== null &&
    (harmonyMode === 'complementary' ||
      harmonyMode === 'split_complementary' ||
      harmonyMode === 'triadic' ||
      harmonyMode === 'analogous')
  ) {
    const partnerSectors = getHarmoniousSectorSet(glove.sectorId, harmonyMode);
    let bestPartner = 0;
    for (const sec of partnerSectors) {
      const partnerCell = resolveWheelCell(sec, glove.ringId);
      if (!partnerCell) continue;
      const sim = deltaEToScore(deltaE2000(itemCols[0].lab, partnerCell.lab));
      if (sim > bestPartner) bestPartner = sim;
    }
    score = Math.max(score, bestPartner * 0.96);
  }

  if (glove.isAchromatic) {
    // Neutral gloves (Nocts, Black Tie, Smoke Out) pair cleanly with almost any weapon
    score = Math.max(score, item.isAchromatic ? 86 : 78);
  } else if (item.isAchromatic && allowNeutralAccents) {
    score = Math.max(score, 74);
  }

  const finalScore = roundTo(clamp(score, 0, 100), 2);
  HARMONY_PAIR_CACHE.set(cacheKey, finalScore);
  return finalScore;
}

function getWearMetric(wear: string) {
  return WEAR_METRICS[wear] ?? { penalty: 6, cleanliness: 75, rank: 3 };
}

function isWearAllowed(wear: string, pref: MinWearPreference): boolean {
  if (pref === 'any') return true;
  if (wear === 'Vanilla') return true;
  if (pref === 'ft_or_better') {
    return (
      wear === 'Factory New' ||
      wear === 'Minimal Wear' ||
      wear === 'Field-Tested'
    );
  }
  return wear === 'Factory New' || wear === 'Minimal Wear';
}

async function loadAllCandidatesFromDb(): Promise<DbCandidateRow[]> {
  const db = await getDb();
  const res = await db.execute(
    `SELECT
       s.id AS skinId,
       s.name AS name,
       s.weapon_id AS weaponId,
       s.weapon_name AS weaponName,
       s.slot AS slot,
       s.phase AS phase,
       s.rarity_name AS rarityName,
       s.rarity_color AS rarityColor,
       s.image_url AS imageUrl,
       sp.wear AS wear,
       sp.market_hash_name AS marketHashName,
       sp.price_usd AS priceUsd,
       sp.min_price_cents AS minPriceCents,
       sp.qty AS qty,
       sc.is_achromatic AS isAchromatic,
       sc.primary_hex AS primaryHex,
       sc.primary_lab AS primaryLabJson,
       sc.primary_cell_id AS primaryCellId,
       sc.sector_id AS sectorId,
       sc.ring_id AS ringId,
       sc.dominant_colors AS dominantColorsJson,
       sc.secondary_tags AS secondaryTagsJson
     FROM skins s
     INNER JOIN skin_prices sp ON sp.skin_id = s.id
     INNER JOIN skin_colors sc ON sc.skin_id = s.id
     WHERE sp.min_price_cents > 0`
  );

  return res.rows.map((r) => ({
    skinId: String(r.skinId),
    name: String(r.name),
    weaponId: Number(r.weaponId),
    weaponName: String(r.weaponName),
    slot: String(r.slot) as SlotType,
    phase: r.phase !== null && r.phase !== undefined ? String(r.phase) : null,
    rarityName: String(r.rarityName),
    rarityColor: String(r.rarityColor),
    imageUrl: String(r.imageUrl),
    wear: String(r.wear),
    marketHashName: String(r.marketHashName),
    priceUsd: Number(r.priceUsd),
    minPriceCents: Number(r.minPriceCents),
    qty: Number(r.qty),
    isAchromatic: Number(r.isAchromatic) === 1,
    primaryHex: String(r.primaryHex),
    primaryLab: JSON.parse(String(r.primaryLabJson)) as LAB,
    primaryCellId: String(r.primaryCellId),
    sectorId:
      r.sectorId !== null && r.sectorId !== undefined
        ? Number(r.sectorId)
        : null,
    ringId:
      r.ringId !== null && r.ringId !== undefined ? Number(r.ringId) : null,
    dominantColors: JSON.parse(
      String(r.dominantColorsJson)
    ) as DominantColor[],
    secondaryTags: JSON.parse(String(r.secondaryTagsJson)) as string[],
  }));
}

/** Selects up to 40 diverse, high-harmony, budget-reachable candidates for a slot. */
function selectTopCandidatesForSlot(
  allSlotCandidates: ScoredCandidate[],
  targetSlotBudgetCents: number,
  maxTotalCents: number,
  bounds?: { minCents?: number; maxCents?: number }
): ScoredCandidate[] {
  const affordable = allSlotCandidates.filter(
    (c) => c.minPriceCents <= maxTotalCents
  );
  const basePool = affordable.length > 0 ? affordable : allSlotCandidates;
  const boundedPool = bounds
    ? basePool.filter(
        (c) =>
          (bounds.minCents === undefined || c.minPriceCents >= bounds.minCents) &&
          (bounds.maxCents === undefined || c.minPriceCents <= bounds.maxCents)
      )
    : [];
  const pool = boundedPool.length > 0 ? boundedPool : basePool;

  const byId = new Map<string, ScoredCandidate>();
  const keyOf = (c: ScoredCandidate) => `${c.skinId}|${c.wear}`;

  // 1. Top 24 overall harmony+cleanliness within reachable budget
  const byHarmony = [...pool].sort((a, b) => {
    const sa = a.paletteScore - a.wearPenalty * 0.45;
    const sb = b.paletteScore - b.wearPenalty * 0.45;
    if (sb !== sa) return sb - sa;
    return a.minPriceCents - b.minPriceCents;
  });
  for (const c of byHarmony.slice(0, 24)) {
    byId.set(keyOf(c), c);
  }

  // 2. Top 12 within ~1.25x target slot budget so tight budgets get strong matches
  const withinTarget = pool
    .filter((c) => c.minPriceCents <= Math.max(targetSlotBudgetCents * 1.25, 100))
    .sort((a, b) => {
      const sa = a.paletteScore - a.wearPenalty * 0.4;
      const sb = b.paletteScore - b.wearPenalty * 0.4;
      if (sb !== sa) return sb - sa;
      return a.minPriceCents - b.minPriceCents;
    });
  for (const c of withinTarget) {
    if (byId.size >= 38) break;
    byId.set(keyOf(c), c);
  }

  // 3. Always include the 2 cheapest variants to guarantee knapsack feasibility
  const byPrice = [...pool].sort((a, b) => a.minPriceCents - b.minPriceCents);
  for (const c of byPrice.slice(0, 2)) {
    if (byId.size >= 40) break;
    byId.set(keyOf(c), c);
  }

  return Array.from(byId.values()).slice(0, 40);
}

function buildCsfloatSearchUrl(marketHashName: string): string {
  return `https://csfloat.com/search?market_hash_name=${encodeURIComponent(
    marketHashName
  )}`;
}

function buildItemReason(
  item: ScoredCandidate,
  gloveSynergyScore: number,
  isLocked: boolean,
  hasGlove: boolean
): string {
  if (isLocked) {
    return `Kullanıcı tarafından kilitlendi (${item.wear}); kalan slotlar bu skinle uyumlu olacak şekilde optimize edildi.`;
  }
  const sec =
    item.sectorId !== null ? getSectorById(item.sectorId)?.name : null;
  const colorLabel = item.isAchromatic
    ? 'nötr tamamlayıcı ton'
    : sec
      ? `${sec} spektrum tonu`
      : 'hedef palet tonu';

  if (item.slot === 'gloves') {
    return `Seçilen paletle %${Math.round(item.paletteScore)} uyumlu ${colorLabel} (${item.wear}); tüm envantere temel renk çekirdeği sağlar.`;
  }
  if (hasGlove) {
    return `Hedef paletle %${Math.round(item.paletteScore)}, eldivenle %${Math.round(gloveSynergyScore)} uyumlu ${colorLabel} (${item.wear}).`;
  }
  return `Hedef paletle %${Math.round(item.paletteScore)} uyumlu ${colorLabel} (${item.wear}).`;
}

function toRecommendedSlotItem(
  item: ScoredCandidate,
  usdTryRate: number,
  gloveSynergyScore: number,
  isLocked: boolean,
  hasGlove: boolean,
  wearOptions: WearOption[] = [],
  alternatives: AlternativeSlotSkin[] = []
): RecommendedSlotItem {
  const matchScore = hasGlove
    ? roundTo(0.5 * item.paletteScore + 0.5 * gloveSynergyScore, 2)
    : item.paletteScore;

  return {
    slot: item.slot,
    skinId: item.skinId,
    name: item.name,
    weaponName: item.weaponName,
    phase: item.phase,
    rarityName: item.rarityName,
    rarityColor: item.rarityColor,
    imageUrl: item.imageUrl,
    wear: item.wear,
    marketHashName: item.marketHashName,
    priceUSD: roundTo(item.minPriceCents / 100, 2),
    priceTRY: roundTo((item.minPriceCents / 100) * usdTryRate, 2),
    qty: item.qty,
    csfloatSearchUrl: buildCsfloatSearchUrl(item.marketHashName),
    primaryHex: item.primaryHex,
    primaryCellId: item.primaryCellId,
    dominantHexes: item.dominantColors.slice(0, 4).map((c) => c.hex),
    isAchromatic: item.isAchromatic,
    isLocked,
    paletteScore: item.paletteScore,
    gloveSynergyScore: roundTo(gloveSynergyScore, 2),
    wearCleanliness: item.wearCleanliness,
    matchScore,
    reason: buildItemReason(item, gloveSynergyScore, isLocked, hasGlove),
    wearOptions,
    alternatives,
  };
}

/**
 * Optimizes 7 weapon slots under a strict remaining cents cap using
 * Pareto pruning + 240-bucket dynamic programming knapsack.
 */
function optimizeWeaponsDP(
  slotCandidates: Record<SlotType, ScoredCandidate[]>,
  remainingCents: number,
  glove: ScoredCandidate | null,
  harmonyMode: HarmonyMode,
  allowNeutralAccents: boolean,
  profile: PackageProfile,
  slotWeights: Record<SlotType, number>,
  discouragedWeaponSkinIds?: Set<string>
): Record<SlotType, ScoredCandidate> {
  const scoredBySlot = new Map<
    SlotType,
    Array<{ item: ScoredCandidate; objective: number }>
  >();

  let minSumCents = 0;
  for (const slot of WEAPON_SLOTS) {
    const list = slotCandidates[slot];
    const minC = Math.min(...list.map((c) => c.minPriceCents));
    minSumCents += minC;

    const scored = list.map((item) => {
      const synergy = glove
        ? computeGloveSynergyScore(item, glove, harmonyMode, allowNeutralAccents)
        : item.paletteScore;
      const diversityBonus =
        discouragedWeaponSkinIds && !discouragedWeaponSkinIds.has(item.skinId)
          ? 4
          : 0;
      const objective =
        profile.paletteWeight * item.paletteScore +
        profile.synergyWeight * synergy -
        profile.wearPenaltyWeight * item.wearPenalty +
        diversityBonus;
      return { item, objective };
    });

    // Keep Pareto frontier + top objective affordable options
    scored.sort(
      (a, b) =>
        a.item.minPriceCents - b.item.minPriceCents ||
        b.objective - a.objective
    );
    const pruned: Array<{ item: ScoredCandidate; objective: number }> = [];
    let bestObjSoFar = Number.NEGATIVE_INFINITY;
    for (const entry of scored) {
      if (entry.objective > bestObjSoFar + 0.05) {
        pruned.push(entry);
        bestObjSoFar = entry.objective;
      }
    }
    scoredBySlot.set(slot, pruned);
  }

  const surplusCents = Math.max(0, remainingCents - minSumCents);
  const BUCKETS = 240;
  const step = surplusCents > 0 ? Math.max(1, Math.ceil(surplusCents / BUCKETS)) : 1;
  const numBuckets = surplusCents > 0 ? Math.min(BUCKETS, Math.floor(surplusCents / step)) : 0;

  interface DpCell {
    score: number;
    actualExtraCents: number;
    picks: ScoredCandidate[];
  }

  let dp: Array<DpCell | null> = Array.from({ length: numBuckets + 1 }, () => null);
  dp[0] = { score: 0, actualExtraCents: 0, picks: [] };

  for (const slot of WEAPON_SLOTS) {
    const entries = scoredBySlot.get(slot)!;
    const minC = entries[0].item.minPriceCents;
    const w = slotWeights[slot];
    const nextDp: Array<DpCell | null> = Array.from(
      { length: numBuckets + 1 },
      () => null
    );

    for (let b = 0; b <= numBuckets; b++) {
      const prev = dp[b];
      if (!prev) continue;

      for (const cand of entries) {
        const extra = cand.item.minPriceCents - minC;
        const newExtraCents = prev.actualExtraCents + extra;
        if (newExtraCents > surplusCents) continue;

        const targetBucket =
          surplusCents === 0 ? 0 : Math.min(numBuckets, Math.ceil(newExtraCents / step));
        const newScore = prev.score + w * cand.objective;

        const existing = nextDp[targetBucket];
        if (!existing || newScore > existing.score) {
          nextDp[targetBucket] = {
            score: newScore,
            actualExtraCents: newExtraCents,
            picks: [...prev.picks, cand.item],
          };
        }
      }
    }

    dp = nextDp;
  }

  let bestCell: DpCell | null = null;
  for (const cell of dp) {
    if (cell && (!bestCell || cell.score > bestCell.score)) {
      bestCell = cell;
    }
  }

  const result = {} as Record<SlotType, ScoredCandidate>;
  if (bestCell && bestCell.picks.length === WEAPON_SLOTS.length) {
    WEAPON_SLOTS.forEach((slot, idx) => {
      result[slot] = bestCell!.picks[idx];
    });
    return result;
  }

  // Fallback to cheapest valid pick per weapon slot
  for (const slot of WEAPON_SLOTS) {
    result[slot] = scoredBySlot.get(slot)![0].item;
  }
  return result;
}

/**
 * Iteratively invests leftover budget into cleaner wears or higher-harmony
 * upgrades without ever exceeding maxTotalCents.
 */
function upgradeWithLeftoverBudget(
  selected: Record<SlotType, ScoredCandidate | null>,
  allPoolBySlot: Record<SlotType, ScoredCandidate[]>,
  maxTotalCents: number,
  lockedSlots: Set<SlotType>,
  harmonyMode: HarmonyMode,
  allowNeutralAccents: boolean,
  profile: PackageProfile,
  slotMaxCents?: Partial<Record<SlotType, number>>
): void {
  const computeTotalCents = () =>
    SLOTS.reduce((sum, slot) => sum + (selected[slot]?.minPriceCents ?? 0), 0);

  const objectiveOf = (item: ScoredCandidate, glove: ScoredCandidate | null) => {
    const syn =
      glove && item.slot !== 'gloves'
        ? computeGloveSynergyScore(item, glove, harmonyMode, allowNeutralAccents)
        : item.paletteScore;
    return (
      profile.paletteWeight * item.paletteScore +
      profile.synergyWeight * syn -
      profile.wearPenaltyWeight * item.wearPenalty
    );
  };

  for (let sweep = 0; sweep < 3; sweep++) {
    let upgradedAny = false;

    for (const slot of UPGRADE_PRIORITY) {
      if (lockedSlots.has(slot)) continue;
      const current = selected[slot];
      if (!current) continue;

      const leftover = maxTotalCents - computeTotalCents();
      if (leftover <= 0) break;

      const glove = selected.gloves;
      const currentObj = objectiveOf(current, glove);
      const isPoorWear =
        current.wear === 'Battle-Scarred' || current.wear === 'Well-Worn';

      let bestCandidate: ScoredCandidate | null = null;
      let bestGain = 0;

      for (const cand of allPoolBySlot[slot]) {
        const deltaCents = cand.minPriceCents - current.minPriceCents;
        if (deltaCents <= 0 || deltaCents > leftover) continue;
        const cap = slotMaxCents?.[slot];
        if (cap !== undefined && cand.minPriceCents > cap) continue;

        // Same skin cleaner wear upgrade is always preferred when poor wear
        const sameSkinCleaner =
          cand.skinId === current.skinId && cand.wearRank > current.wearRank;

        // Avoid upgrading into a visibly worse color match
        if (!sameSkinCleaner && cand.paletteScore < current.paletteScore - 2) {
          continue;
        }
        if (isPoorWear && cand.wearRank < current.wearRank) {
          continue;
        }

        const candObj = objectiveOf(cand, glove);
        const gain = sameSkinCleaner
          ? candObj - currentObj + (isPoorWear ? 8 : 3)
          : candObj - currentObj;

        if (gain > bestGain + 0.35) {
          bestGain = gain;
          bestCandidate = cand;
        }
      }

      if (bestCandidate) {
        selected[slot] = bestCandidate;
        upgradedAny = true;
      }
    }

    if (!upgradedAny) break;
  }
}

function computeSlotAlternatives(
  current: ScoredCandidate,
  slotPool: ScoredCandidate[],
  glove: ScoredCandidate | null,
  leftoverCents: number,
  usdTryRate: number,
  harmonyMode: HarmonyMode,
  allowNeutralAccents: boolean,
  wearOptionsBySkinId: Map<string, WearOption[]>
): AlternativeSlotSkin[] {
  const hasGlove = glove !== null;
  const maxAltCents = Math.max(
    Math.round(current.minPriceCents * 1.45),
    current.minPriceCents + Math.max(leftoverCents, 250)
  );

  const preferredPool = slotPool.filter(
    (c) => c.skinId !== current.skinId && c.minPriceCents <= maxAltCents
  );
  const searchPool =
    preferredPool.length >= 5
      ? preferredPool
      : slotPool.filter((c) => c.skinId !== current.skinId);

  const bestPerSkin = new Map<
    string,
    { cand: ScoredCandidate; synergy: number; composite: number }
  >();

  for (const cand of searchPool) {
    const synergy =
      glove && cand.slot !== 'gloves'
        ? computeGloveSynergyScore(cand, glove, harmonyMode, allowNeutralAccents)
        : cand.paletteScore;
    const composite =
      0.5 * cand.paletteScore + 0.5 * synergy - 0.3 * cand.wearPenalty;

    const existing = bestPerSkin.get(cand.skinId);
    if (!existing || composite > existing.composite) {
      bestPerSkin.set(cand.skinId, { cand, synergy, composite });
    }
  }

  const currentPriceTRY = roundTo((current.minPriceCents / 100) * usdTryRate, 2);

  return Array.from(bestPerSkin.values())
    .sort((a, b) => b.composite - a.composite)
    .slice(0, 5)
    .map(({ cand, synergy }) => {
      const altPriceTRY = roundTo((cand.minPriceCents / 100) * usdTryRate, 2);
      const item = toRecommendedSlotItem(
        cand,
        usdTryRate,
        synergy,
        false,
        hasGlove,
        wearOptionsBySkinId.get(cand.skinId) ?? []
      );
      return {
        slot: item.slot,
        skinId: item.skinId,
        name: item.name,
        weaponName: item.weaponName,
        phase: item.phase,
        rarityName: item.rarityName,
        rarityColor: item.rarityColor,
        imageUrl: item.imageUrl,
        wear: item.wear,
        marketHashName: item.marketHashName,
        priceUSD: item.priceUSD,
        priceTRY: altPriceTRY,
        qty: item.qty,
        csfloatSearchUrl: item.csfloatSearchUrl,
        primaryHex: item.primaryHex,
        primaryCellId: item.primaryCellId,
        dominantHexes: item.dominantHexes,
        isAchromatic: item.isAchromatic,
        paletteScore: item.paletteScore,
        gloveSynergyScore: item.gloveSynergyScore,
        wearCleanliness: item.wearCleanliness,
        matchScore: item.matchScore,
        reason: item.reason,
        wearOptions: item.wearOptions,
        priceDeltaTRY: roundTo(altPriceTRY - currentPriceTRY, 2),
      };
    });
}

function finalizePackage(
  profile: PackageProfile,
  budgetStatus: ComboPackage['budgetStatus'],
  selected: Record<SlotType, ScoredCandidate | null>,
  filteredPoolBySlot: Record<SlotType, ScoredCandidate[]>,
  wearOptionsBySkinId: Map<string, WearOption[]>,
  maxTotalCents: number,
  usdTryRate: number,
  effectiveBudgetTRY: number,
  lockedSlots: Set<SlotType>,
  harmonyMode: HarmonyMode,
  allowNeutralAccents: boolean
): ComboPackage {
  const glove = selected.gloves;
  const hasGlove = glove !== null;
  const slotsOut = {} as Record<SlotType, RecommendedSlotItem | null>;

  const totalSelectedCents = SLOTS.reduce(
    (sum, s) => sum + (selected[s]?.minPriceCents ?? 0),
    0
  );
  const leftoverCents = Math.max(0, maxTotalCents - totalSelectedCents);

  let totalCents = 0;
  let paletteSum = 0;
  let synergySum = 0;
  let synergyCount = 0;
  let wearSum = 0;
  let itemCount = 0;
  const paletteHexFreq = new Map<string, number>();

  for (const slot of SLOTS) {
    const cand = selected[slot];
    if (!cand) {
      slotsOut[slot] = null;
      continue;
    }

    const synergy =
      glove && slot !== 'gloves'
        ? computeGloveSynergyScore(cand, glove, harmonyMode, allowNeutralAccents)
        : cand.paletteScore;

    const alternatives = computeSlotAlternatives(
      cand,
      filteredPoolBySlot[slot],
      glove,
      leftoverCents,
      usdTryRate,
      harmonyMode,
      allowNeutralAccents,
      wearOptionsBySkinId
    );

    const itemOut = toRecommendedSlotItem(
      cand,
      usdTryRate,
      synergy,
      lockedSlots.has(slot),
      hasGlove,
      wearOptionsBySkinId.get(cand.skinId) ?? [],
      alternatives
    );

    slotsOut[slot] = itemOut;
    totalCents += cand.minPriceCents;
    paletteSum += cand.paletteScore;
    wearSum += cand.wearCleanliness;
    itemCount++;

    if (hasGlove && slot !== 'gloves') {
      synergySum += synergy;
      synergyCount++;
    }

    for (let i = 0; i < Math.min(2, cand.dominantColors.length); i++) {
      const hex = cand.dominantColors[i].hex;
      paletteHexFreq.set(
        hex,
        (paletteHexFreq.get(hex) ?? 0) + (i === 0 ? 2 : 1)
      );
    }
  }

  const totalPriceUSD = roundTo(totalCents / 100, 2);
  const totalPriceTRY = roundTo(totalPriceUSD * usdTryRate, 2);
  const budgetUtilizationPct = roundTo(
    (totalPriceTRY / effectiveBudgetTRY) * 100,
    1
  );
  const avgPalette = itemCount > 0 ? paletteSum / itemCount : 0;
  const avgSynergy =
    synergyCount > 0 ? synergySum / synergyCount : avgPalette;
  const overallHarmonyScore = roundTo(
    0.52 * avgPalette + 0.48 * avgSynergy,
    1
  );

  const extractedPaletteHex = Array.from(paletteHexFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([hex]) => hex);

  return {
    id: profile.id,
    title: profile.title,
    subtitle: profile.subtitle,
    budgetStatus,
    totalPriceUSD,
    totalPriceTRY,
    budgetUtilizationPct,
    overallHarmonyScore,
    gloveWeaponSynergyScore: roundTo(avgSynergy, 1),
    averageWearCleanliness: roundTo(
      itemCount > 0 ? wearSum / itemCount : 0,
      1
    ),
    extractedPaletteHex,
    slots: slotsOut,
  };
}

/**
 * Generates 3 tailored CS2 inventory combo packages across all 9 slots
 * (with graceful 7-weapon fallback when budget is below the knife+gloves floor).
 */
export async function generateRecommendations(
  rawInput: RecommendRequest | NormalizedRecommendRequest
): Promise<RecommendResponse> {
  const startedAt = Date.now();
  const input =
    'effectiveBudgetTRY' in rawInput
      ? rawInput
      : validateRecommendInput(rawInput);

  const [statusStats, allRaw] = await Promise.all([
    getStatusStats(),
    loadAllCandidatesFromDb(),
  ]);
  const usdTryRate = statusStats.usdTryRate;
  if (!usdTryRate || usdTryRate <= 0) {
    throw new Error('USD/TRY döviz kuru henüz senkronize edilmemiş.');
  }

  if (allRaw.length === 0) {
    throw new Error(
      'Veritabanında fiyatlı ve renk analizli skin bulunamadı.'
    );
  }

  const isTightBudget = input.budgetTRY < 20_000;
  const { entries: targetPalette, targetSectors, hasExplicitNeutral } =
    buildTargetPalette(input.selectedColors, input.harmonyMode);

  // Score all candidates and group by slot
  const bySlotAll = {} as Record<SlotType, ScoredCandidate[]>;
  for (const slot of SLOTS) {
    bySlotAll[slot] = [];
  }

  for (const raw of allRaw) {
    const wm = getWearMetric(raw.wear);
    const wearPenalty =
      isTightBudget && (raw.slot === 'knife' || raw.slot === 'gloves')
        ? wm.penalty * 0.6
        : wm.penalty;

    const paletteScore = computePaletteScore(
      raw,
      targetPalette,
      targetSectors,
      input.allowNeutralAccents,
      hasExplicitNeutral
    );

    bySlotAll[raw.slot].push({
      ...raw,
      paletteScore,
      wearPenalty,
      wearCleanliness: wm.cleanliness,
      wearRank: wm.rank,
    });
  }

  // Build sorted wear options (cleanest -> most worn) for every skin
  const wearOptionsBySkinId = new Map<string, WearOption[]>();
  const rawWearBuckets = new Map<string, Array<{ rank: number; opt: WearOption }>>();
  for (const slot of SLOTS) {
    for (const c of bySlotAll[slot]) {
      const opt: WearOption = {
        wear: c.wear,
        marketHashName: c.marketHashName,
        priceUSD: roundTo(c.minPriceCents / 100, 2),
        priceTRY: roundTo((c.minPriceCents / 100) * usdTryRate, 2),
        qty: c.qty,
        csfloatSearchUrl: buildCsfloatSearchUrl(c.marketHashName),
        wearCleanliness: c.wearCleanliness,
      };
      const existing = rawWearBuckets.get(c.skinId);
      if (existing) {
        existing.push({ rank: c.wearRank, opt });
      } else {
        rawWearBuckets.set(c.skinId, [{ rank: c.wearRank, opt }]);
      }
    }
  }
  for (const [skinId, list] of rawWearBuckets.entries()) {
    list.sort((a, b) => b.rank - a.rank);
    wearOptionsBySkinId.set(
      skinId,
      list.map((entry) => entry.opt)
    );
  }

  // Apply preferredKnifeType filter when knife is not locked
  if (input.preferredKnifeType && !input.lockedSkins.knife) {
    const filteredKnives = bySlotAll.knife.filter(
      (c) => c.weaponName === input.preferredKnifeType
    );
    if (filteredKnives.length === 0) {
      throw new Error(
        `Seçilen bıçak modeli (${input.preferredKnifeType}) için fiyatlı skin bulunamadı.`
      );
    }
    bySlotAll.knife = filteredKnives;
  }

  // Apply minWearPreference and lockedSkins constraints
  const lockedSlots = new Set<SlotType>();
  const lockedCandidateBySlot = {} as Partial<Record<SlotType, ScoredCandidate>>;
  const filteredPoolBySlot = {} as Record<SlotType, ScoredCandidate[]>;
  const alternativesPoolBySlot = {} as Record<SlotType, ScoredCandidate[]>;

  for (const slot of SLOTS) {
    const wearFiltered = bySlotAll[slot].filter((c) =>
      isWearAllowed(c.wear, input.minWearPreference)
    );
    const slotWearPool =
      wearFiltered.length > 0 ? wearFiltered : bySlotAll[slot];
    alternativesPoolBySlot[slot] = slotWearPool;

    const lock = input.lockedSkins[slot];
    if (lock) {
      lockedSlots.add(slot);
      const matchingSkin = bySlotAll[slot].filter(
        (c) => c.skinId === lock.skinId
      );
      if (matchingSkin.length === 0) {
        throw new Error(
          `Kilitlenen skin (${lock.skinId}) "${slot}" slotunda veya fiyatlı katalogda bulunamadı.`
        );
      }

      let pickPool = lock.wear
        ? matchingSkin.filter((c) => c.wear === lock.wear)
        : matchingSkin.filter((c) =>
            isWearAllowed(c.wear, input.minWearPreference)
          );

      if (pickPool.length === 0) {
        pickPool = matchingSkin;
      }

      const minLockedCents = Math.min(
        ...pickPool.map((c) => c.minPriceCents)
      );
      const targetLockedCents = Math.round(
        (input.effectiveBudgetTRY / usdTryRate) *
          100 *
          STRATEGY_WEIGHTS[input.budgetStrategy][slot]
      );
      const affordableLocked = pickPool.filter(
        (c) =>
          c.minPriceCents <=
          Math.max(targetLockedCents * 2.2, minLockedCents)
      );
      const candidatePool =
        affordableLocked.length > 0 ? affordableLocked : pickPool;
      candidatePool.sort(
        (a, b) =>
          b.wearRank - a.wearRank || a.minPriceCents - b.minPriceCents
      );
      const chosen = candidatePool[0];
      lockedCandidateBySlot[slot] = chosen;
      filteredPoolBySlot[slot] = [chosen];
      continue;
    }

    filteredPoolBySlot[slot] = slotWearPool;
  }

  const maxTotalCents = Math.max(
    0,
    Math.floor((input.effectiveBudgetTRY / usdTryRate) * 100 - 1e-6)
  );
  const budgetUSD = roundTo(input.effectiveBudgetTRY / usdTryRate, 2);

  const minCentsBySlot = {} as Record<SlotType, number>;
  let minAll9Cents = 0;
  let min7WeaponsCents = 0;

  for (const slot of SLOTS) {
    const minC = Math.min(
      ...filteredPoolBySlot[slot].map((c) => c.minPriceCents)
    );
    minCentsBySlot[slot] = minC;
    minAll9Cents += minC;
    if (slot !== 'knife' && slot !== 'gloves') {
      min7WeaponsCents += minC;
    }
  }
  const minKnifeGlovesCents = minCentsBySlot.knife + minCentsBySlot.gloves;

  const minimumThresholds = {
    full9SlotTRY: roundTo((minAll9Cents / 100) * usdTryRate, 2),
    knifeGlovesTRY: roundTo((minKnifeGlovesCents / 100) * usdTryRate, 2),
    weapons7TRY: roundTo((min7WeaponsCents / 100) * usdTryRate, 2),
  };

  const isKnifeGloveHeavy = input.budgetStrategy === 'knife_glove_heavy';
  const knifeMinCents = isKnifeGloveHeavy
    ? Math.floor(maxTotalCents * 0.5)
    : undefined;
  const gloveMaxCents = isKnifeGloveHeavy
    ? Math.floor(maxTotalCents * 0.3)
    : undefined;
  const upgradeSlotMaxCents: Partial<Record<SlotType, number>> | undefined =
    isKnifeGloveHeavy &&
    gloveMaxCents !== undefined &&
    !lockedSlots.has('gloves')
      ? { gloves: gloveMaxCents }
      : undefined;

  const slotWeights = STRATEGY_WEIGHTS[input.budgetStrategy];
  const top40BySlot = {} as Record<SlotType, ScoredCandidate[]>;
  for (const slot of SLOTS) {
    if (lockedCandidateBySlot[slot]) {
      top40BySlot[slot] = [lockedCandidateBySlot[slot]!];
    } else {
      const targetSlotCents = Math.round(maxTotalCents * slotWeights[slot]);
      let bounds: { minCents?: number; maxCents?: number } | undefined;
      if (isKnifeGloveHeavy && slot === 'knife' && knifeMinCents !== undefined) {
        bounds = {
          minCents: knifeMinCents,
          maxCents: Math.max(
            knifeMinCents,
            maxTotalCents - minCentsBySlot.gloves - min7WeaponsCents
          ),
        };
      } else if (
        isKnifeGloveHeavy &&
        slot === 'gloves' &&
        gloveMaxCents !== undefined
      ) {
        bounds = {
          maxCents: Math.max(gloveMaxCents, minCentsBySlot.gloves),
        };
      }
      top40BySlot[slot] = selectTopCandidatesForSlot(
        filteredPoolBySlot[slot],
        targetSlotCents,
        maxTotalCents,
        bounds
      );
    }
  }

  const expandedHarmonyHexes = targetPalette.map((t) => t.hex);

  // Graceful low-budget fallback when full 9 slots (knife + gloves + 7 weapons) don't fit
  if (maxTotalCents < minAll9Cents) {
    const cheapestKnife = [...filteredPoolBySlot.knife].sort(
      (a, b) => a.minPriceCents - b.minPriceCents
    )[0];
    const cheapestGlove = [...filteredPoolBySlot.gloves].sort(
      (a, b) => a.minPriceCents - b.minPriceCents
    )[0];

    const minPairCents =
      cheapestKnife.minPriceCents +
      cheapestGlove.minPriceCents +
      min7WeaponsCents;
    const minPairTRY = roundTo((minPairCents / 100) * usdTryRate, 2);
    const additionalNeededTRY = roundTo(
      Math.max(0, minPairTRY - input.effectiveBudgetTRY),
      2
    );

    const minPairSynergy = computeGloveSynergyScore(
      cheapestKnife,
      cheapestGlove,
      input.harmonyMode,
      input.allowNeutralAccents
    );

    const minimumFullComboSuggestion: MinimumFullComboSuggestion = {
      knife: toRecommendedSlotItem(
        cheapestKnife,
        usdTryRate,
        minPairSynergy,
        lockedSlots.has('knife'),
        true,
        wearOptionsBySkinId.get(cheapestKnife.skinId) ?? []
      ),
      gloves: toRecommendedSlotItem(
        cheapestGlove,
        usdTryRate,
        100,
        lockedSlots.has('gloves'),
        true,
        wearOptionsBySkinId.get(cheapestGlove.skinId) ?? []
      ),
      minimumFull9SlotUSD: roundTo(minPairCents / 100, 2),
      minimumFull9SlotTRY: minPairTRY,
      additionalNeededTRY,
      message: input.preferredKnifeType
        ? `Seçilen ${input.preferredKnifeType} modeli + eldiven + 7 silah için minimum ${minPairTRY.toLocaleString('tr-TR')} TL gereklidir (+${additionalNeededTRY.toLocaleString('tr-TR')} TL ek bütçe).`
        : `9 slotun tamamı (en ucuz bıçak + eldiven dahil) için minimum ${minPairTRY.toLocaleString('tr-TR')} TL gereklidir (+${additionalNeededTRY.toLocaleString('tr-TR')} TL ek bütçe).`,
    };

    const canBuild7Weapons = maxTotalCents >= min7WeaponsCents;
    const fallbackStatus: ComboPackage['budgetStatus'] = canBuild7Weapons
      ? 'weapons_only_fallback'
      : 'below_minimum';

    const budgetWarning = canBuild7Weapons
      ? input.preferredKnifeType
        ? `Girilen ${input.budgetTRY.toLocaleString('tr-TR')} TL bütçe seçilen ${input.preferredKnifeType} + eldiven + 7 silah (minimum ${minimumThresholds.full9SlotTRY.toLocaleString('tr-TR')} TL) için yeterli değil. Bütçenize sığan en uyumlu 7 Silah Kombosu oluşturuldu.`
        : `Girilen ${input.budgetTRY.toLocaleString('tr-TR')} TL bütçe bıçak + eldiven + 7 silah (minimum ${minimumThresholds.full9SlotTRY.toLocaleString('tr-TR')} TL) için yeterli değil. Bütçenize sığan en uyumlu 7 Silah Kombosu oluşturuldu.`
      : `Girilen ${input.budgetTRY.toLocaleString('tr-TR')} TL bütçe en ucuz 7 silah kombosu (${minimumThresholds.weapons7TRY.toLocaleString('tr-TR')} TL) için bile yetersiz. En düşük bütçeli 7 silah önerisi gösteriliyor.`;

    const packages: ComboPackage[] = [];
    const usedWeaponIds = new Set<string>();

    for (let idx = 0; idx < PACKAGE_PROFILES.length; idx++) {
      const profile = PACKAGE_PROFILES[idx];
      const weaponsCap = canBuild7Weapons ? maxTotalCents : min7WeaponsCents;
      const weaponPicks = optimizeWeaponsDP(
        top40BySlot,
        weaponsCap,
        null,
        input.harmonyMode,
        input.allowNeutralAccents,
        profile,
        slotWeights,
        idx === 2 ? usedWeaponIds : undefined
      );

      const selected: Record<SlotType, ScoredCandidate | null> = {
        knife: null,
        gloves: null,
        ak47: weaponPicks.ak47,
        m4a4: weaponPicks.m4a4,
        m4a1s: weaponPicks.m4a1s,
        usps: weaponPicks.usps,
        glock: weaponPicks.glock,
        deagle: weaponPicks.deagle,
        awp: weaponPicks.awp,
      };

      if (canBuild7Weapons) {
        upgradeWithLeftoverBudget(
          selected,
          filteredPoolBySlot,
          maxTotalCents,
          lockedSlots,
          input.harmonyMode,
          input.allowNeutralAccents,
          profile
        );
      }

      for (const ws of WEAPON_SLOTS) {
        if (selected[ws]) usedWeaponIds.add(selected[ws]!.skinId);
      }

      packages.push(
        finalizePackage(
          profile,
          fallbackStatus,
          selected,
          alternativesPoolBySlot,
          wearOptionsBySkinId,
          maxTotalCents,
          usdTryRate,
          input.effectiveBudgetTRY,
          lockedSlots,
          input.harmonyMode,
          input.allowNeutralAccents
        )
      );
    }

    return {
      ok: true,
      currency: {
        usdTryRate,
        source: statusStats.usdTrySource,
        updatedAt: statusStats.usdTryUpdatedAt,
      },
      input: {
        budgetTRY: input.budgetTRY,
        effectiveBudgetTRY: input.effectiveBudgetTRY,
        budgetUSD,
        harmonyMode: input.harmonyMode,
        budgetStrategy: input.budgetStrategy,
        allowNeutralAccents: input.allowNeutralAccents,
        minWearPreference: input.minWearPreference,
        preferredKnifeType: input.preferredKnifeType,
        selectedPalette: input.selectedColors.map((c) => ({
          id: c.id,
          name: c.name,
          hex: c.hex,
          sectorId: c.sectorId,
          ringId: c.ringId,
        })),
        expandedHarmonyHexes,
      },
      budgetWarning,
      minimumThresholds,
      minimumFullComboSuggestion,
      packages,
      computedInMs: Date.now() - startedAt,
    };
  }

  // Normal 9-slot Anchor + 7-Weapon DP Optimization
  const maxAnchorCents = maxTotalCents - min7WeaponsCents;
  const targetAnchorCents = Math.round(
    maxTotalCents * (slotWeights.knife + slotWeights.gloves)
  );

  interface AnchorPair {
    glove: ScoredCandidate;
    knife: ScoredCandidate;
    synergy: number;
    totalCents: number;
    avgPalette: number;
    avgWearPenalty: number;
    withinStrategyCeiling: boolean;
    meetsStrategyBounds: boolean;
  }

  const allAnchors: AnchorPair[] = [];
  for (const glove of top40BySlot.gloves) {
    for (const knife of top40BySlot.knife) {
      const anchorCents = glove.minPriceCents + knife.minPriceCents;
      if (anchorCents > maxAnchorCents) continue;

      const synergy = computeGloveSynergyScore(
        knife,
        glove,
        input.harmonyMode,
        input.allowNeutralAccents
      );
      const meetsStrategyBounds = isKnifeGloveHeavy
        ? (lockedSlots.has('knife') ||
            knifeMinCents === undefined ||
            knife.minPriceCents >= knifeMinCents) &&
          (lockedSlots.has('gloves') ||
            gloveMaxCents === undefined ||
            glove.minPriceCents <= gloveMaxCents)
        : true;

      allAnchors.push({
        glove,
        knife,
        synergy,
        totalCents: anchorCents,
        avgPalette: (glove.paletteScore + knife.paletteScore) / 2,
        avgWearPenalty: (glove.wearPenalty + knife.wearPenalty) / 2,
        withinStrategyCeiling: anchorCents <= targetAnchorCents * 1.38,
        meetsStrategyBounds,
      });
    }
  }

  const boundedCeilingAnchors = allAnchors.filter(
    (a) => a.meetsStrategyBounds && a.withinStrategyCeiling
  );
  const boundedAnchors = allAnchors.filter((a) => a.meetsStrategyBounds);
  const preferredAnchors = allAnchors.filter((a) => a.withinStrategyCeiling);
  const anchorPool =
    boundedCeilingAnchors.length > 0
      ? boundedCeilingAnchors
      : boundedAnchors.length > 0
        ? boundedAnchors
        : preferredAnchors.length > 0
          ? preferredAnchors
          : allAnchors;

  const pickBestPackageForProfile = (
    profile: PackageProfile,
    usedPairNames: Set<string>,
    usedKnifeNames: Set<string>,
    usedGloveNames: Set<string>,
    requireDistinctModel: boolean
  ): { anchor: AnchorPair; selected: Record<SlotType, ScoredCandidate | null> } => {
    const scoreAnchor = (a: AnchorPair) =>
      profile.paletteWeight * a.avgPalette +
      profile.synergyWeight * a.synergy -
      profile.wearPenaltyWeight * a.avgWearPenalty;

    const sorted = [...anchorPool].sort(
      (a, b) => scoreAnchor(b) - scoreAnchor(a)
    );

    let candidates = sorted;
    if (requireDistinctModel) {
      const bothNew = sorted.filter(
        (a) =>
          !usedKnifeNames.has(a.knife.name) &&
          !usedGloveNames.has(a.glove.name)
      );
      if (bothNew.length > 0) {
        candidates = bothNew;
      } else {
        const oneNew = sorted.filter(
          (a) =>
            !usedKnifeNames.has(a.knife.name) ||
            !usedGloveNames.has(a.glove.name)
        );
        if (oneNew.length > 0) candidates = oneNew;
      }
    } else {
      const unusedPairs = sorted.filter(
        (a) => !usedPairNames.has(`${a.knife.name}|${a.glove.name}`)
      );
      if (unusedPairs.length > 0) candidates = unusedPairs;
    }

    // Deduplicate candidate anchors by (knife.name, glove.name) keeping top 12
    const seenAnchorSkins = new Set<string>();
    const shortlisted: AnchorPair[] = [];
    for (const cand of candidates) {
      const key = `${cand.knife.name}|${cand.glove.name}`;
      if (seenAnchorSkins.has(key)) continue;
      seenAnchorSkins.add(key);
      shortlisted.push(cand);
      if (shortlisted.length >= 12) break;
    }

    let bestOutcome: {
      anchor: AnchorPair;
      selected: Record<SlotType, ScoredCandidate | null>;
      fullScore: number;
    } | null = null;

    for (const anchor of shortlisted) {
      const remainingCents = maxTotalCents - anchor.totalCents;
      const weaponPicks = optimizeWeaponsDP(
        top40BySlot,
        remainingCents,
        anchor.glove,
        input.harmonyMode,
        input.allowNeutralAccents,
        profile,
        slotWeights,
        requireDistinctModel ? usedWeaponSkins : undefined
      );

      const selected: Record<SlotType, ScoredCandidate | null> = {
        knife: anchor.knife,
        gloves: anchor.glove,
        ak47: weaponPicks.ak47,
        m4a4: weaponPicks.m4a4,
        m4a1s: weaponPicks.m4a1s,
        usps: weaponPicks.usps,
        glock: weaponPicks.glock,
        deagle: weaponPicks.deagle,
        awp: weaponPicks.awp,
      };

      // Keep anchor identities distinct when upgrading leftover budget
      const upgradeLockedSlots = new Set<SlotType>(lockedSlots);
      if (usedPairNames.size > 0) {
        upgradeLockedSlots.add('knife');
        upgradeLockedSlots.add('gloves');
      }

      upgradeWithLeftoverBudget(
        selected,
        filteredPoolBySlot,
        maxTotalCents,
        upgradeLockedSlots,
        input.harmonyMode,
        input.allowNeutralAccents,
        profile,
        upgradeSlotMaxCents
      );

      let pSum = 0;
      let sSum = 0;
      let wPenSum = 0;
      const g = selected.gloves!;
      for (const slot of SLOTS) {
        const item = selected[slot]!;
        pSum += item.paletteScore;
        wPenSum += item.wearPenalty;
        if (slot !== 'gloves') {
          sSum += computeGloveSynergyScore(
            item,
            g,
            input.harmonyMode,
            input.allowNeutralAccents
          );
        }
      }
      const avgP = pSum / 9;
      const avgS = sSum / 8;
      const avgW = wPenSum / 9;
      const fullScore =
        profile.paletteWeight * avgP +
        profile.synergyWeight * avgS -
        profile.wearPenaltyWeight * avgW;

      if (!bestOutcome || fullScore > bestOutcome.fullScore) {
        bestOutcome = { anchor, selected, fullScore };
      }
    }

    return {
      anchor: bestOutcome!.anchor,
      selected: bestOutcome!.selected,
    };
  };

  const usedPairNames = new Set<string>();
  const usedKnifeNames = new Set<string>();
  const usedGloveNames = new Set<string>();
  const usedWeaponSkins = new Set<string>();
  const packages: ComboPackage[] = [];

  for (let idx = 0; idx < PACKAGE_PROFILES.length; idx++) {
    const profile = PACKAGE_PROFILES[idx];
    const { selected } = pickBestPackageForProfile(
      profile,
      usedPairNames,
      usedKnifeNames,
      usedGloveNames,
      idx === 2
    );

    if (selected.knife && selected.gloves) {
      usedPairNames.add(`${selected.knife.name}|${selected.gloves.name}`);
      usedKnifeNames.add(selected.knife.name);
      usedGloveNames.add(selected.gloves.name);
    }

    for (const ws of WEAPON_SLOTS) {
      if (selected[ws]) usedWeaponSkins.add(selected[ws]!.skinId);
    }

    packages.push(
      finalizePackage(
        profile,
        'full_9_slot',
        selected,
        alternativesPoolBySlot,
        wearOptionsBySkinId,
        maxTotalCents,
        usdTryRate,
        input.effectiveBudgetTRY,
        lockedSlots,
        input.harmonyMode,
        input.allowNeutralAccents
      )
    );
  }

  return {
    ok: true,
    currency: {
      usdTryRate,
      source: statusStats.usdTrySource,
      updatedAt: statusStats.usdTryUpdatedAt,
    },
    input: {
      budgetTRY: input.budgetTRY,
      effectiveBudgetTRY: input.effectiveBudgetTRY,
      budgetUSD,
      harmonyMode: input.harmonyMode,
      budgetStrategy: input.budgetStrategy,
      allowNeutralAccents: input.allowNeutralAccents,
      minWearPreference: input.minWearPreference,
      preferredKnifeType: input.preferredKnifeType,
      selectedPalette: input.selectedColors.map((c) => ({
        id: c.id,
        name: c.name,
        hex: c.hex,
        sectorId: c.sectorId,
        ringId: c.ringId,
      })),
      expandedHarmonyHexes,
    },
    budgetWarning: null,
    minimumThresholds,
    minimumFullComboSuggestion: null,
    packages,
    computedInMs: Date.now() - startedAt,
  };
}

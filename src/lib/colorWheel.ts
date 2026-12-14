export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export interface LAB {
  L: number;
  a: number;
  b: number;
}

export interface DominantColor {
  hex: string;
  rgb: RGB;
  hsl: HSL;
  lab: LAB;
  weight: number;
  pixelShare: number;
}

export interface WheelSector {
  id: number;
  name: string;
  hue: number;
  startAngleDeg: number;
  endAngleDeg: number;
  centerAngleDeg: number;
}

export interface WheelRing {
  id: number;
  name: string;
  lightness: number;
  saturation: number;
}

export interface PaletteCell {
  id: string;
  kind: 'wheel' | 'center' | 'neutral';
  name: string;
  sectorId: number | null;
  ringId: number | null;
  hex: string;
  rgb: RGB;
  hsl: HSL;
  lab: LAB;
}

export interface PaletteMatch {
  cell: PaletteCell;
  deltaE: number;
}

export interface HarmonySectors {
  monochromatic: number[];
  analogous: number[];
  complementary: number[];
  splitComplementary: number[];
  triadic: number[];
}

const SECTOR_SPECS: ReadonlyArray<{ id: number; name: string; hue: number }> = [
  { id: 0, name: 'Sarı', hue: 55 },
  { id: 1, name: 'Altın Sarısı', hue: 40 },
  { id: 2, name: 'Turuncu', hue: 25 },
  { id: 3, name: 'Kızıl-Turuncu', hue: 12 },
  { id: 4, name: 'Kırmızı', hue: 0 },
  { id: 5, name: 'Kızıl-Pembe', hue: 342 },
  { id: 6, name: 'Magenta', hue: 320 },
  { id: 7, name: 'Mor-Pembe', hue: 295 },
  { id: 8, name: 'Mor/Menekşe', hue: 270 },
  { id: 9, name: 'İndigo', hue: 245 },
  { id: 10, name: 'Koyu Mavi', hue: 220 },
  { id: 11, name: 'Turkuaz/Camgöbeği', hue: 195 },
  { id: 12, name: 'Zümrüt/Deniz Yeşili', hue: 165 },
  { id: 13, name: 'Canlı Yeşil', hue: 135 },
  { id: 14, name: 'Fıstık Yeşili', hue: 105 },
  { id: 15, name: 'Sarı-Yeşil/Lime', hue: 78 },
];

export const WHEEL_SECTORS: readonly WheelSector[] = SECTOR_SPECS.map((spec) => {
  const startAngleDeg = spec.id * 22.5;
  return {
    id: spec.id,
    name: spec.name,
    hue: spec.hue,
    startAngleDeg,
    endAngleDeg: startAngleDeg + 22.5,
    centerAngleDeg: startAngleDeg + 11.25,
  };
});

export const WHEEL_RINGS: readonly WheelRing[] = [
  { id: 1, name: 'Çok Açık Pastel', lightness: 88, saturation: 45 },
  { id: 2, name: 'Açık Pastel', lightness: 78, saturation: 58 },
  { id: 3, name: 'Orta-Açık', lightness: 68, saturation: 70 },
  { id: 4, name: 'Dengeli Orta', lightness: 58, saturation: 80 },
  { id: 5, name: 'Canlı', lightness: 50, saturation: 88 },
  { id: 6, name: 'Derin Canlı', lightness: 43, saturation: 93 },
  { id: 7, name: 'En Doygun/Koyu', lightness: 36, saturation: 95 },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Converts HSL (h: 0-360, s: 0-100, l: 0-100) to sRGB (0-255 integers). */
export function hslToRgb(hsl: HSL): RGB {
  const h = ((hsl.h % 360) + 360) % 360;
  const s = clamp(hsl.s, 0, 100) / 100;
  const l = clamp(hsl.l, 0, 100) / 100;

  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (h < 60) {
    rp = c;
    gp = x;
  } else if (h < 120) {
    rp = x;
    gp = c;
  } else if (h < 180) {
    gp = c;
    bp = x;
  } else if (h < 240) {
    gp = x;
    bp = c;
  } else if (h < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: clamp(Math.round((rp + m) * 255), 0, 255),
    g: clamp(Math.round((gp + m) * 255), 0, 255),
    b: clamp(Math.round((bp + m) * 255), 0, 255),
  };
}

/** Converts sRGB (0-255) to HSL (h: 0-360, s: 0-100, l: 0-100). */
export function rgbToHsl(rgb: RGB): HSL {
  const r = clamp(rgb.r, 0, 255) / 255;
  const g = clamp(rgb.g, 0, 255) / 255;
  const b = clamp(rgb.b, 0, 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }

  return {
    h: roundTo(h, 2),
    s: roundTo(s * 100, 2),
    l: roundTo(l * 100, 2),
  };
}

/** Formats an RGB color as an uppercase 6-digit hex string (#RRGGBB). */
export function rgbToHex(rgb: RGB): string {
  const toHex = (n: number) =>
    clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

/** Parses a #RRGGBB hex string into RGB (0-255). */
export function hexToRgb(hex: string): RGB {
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  return {
    r: Number.parseInt(cleaned.slice(0, 2), 16),
    g: Number.parseInt(cleaned.slice(2, 4), 16),
    b: Number.parseInt(cleaned.slice(4, 6), 16),
  };
}

// D65 reference white point (CIE 1931 2-degree observer)
const D65_XN = 0.95047;
const D65_YN = 1.0;
const D65_ZN = 1.08883;
const LAB_EPSILON = 216 / 24389; // (6/29)^3
const LAB_KAPPA = 24389 / 27;

/** Converts sRGB (0-255) to CIELAB under D65 illuminant. */
export function rgbToLab(rgb: RGB): LAB {
  const toLinear = (channel: number): number => {
    const c = clamp(channel, 0, 255) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };

  const r = toLinear(rgb.r);
  const g = toLinear(rgb.g);
  const b = toLinear(rgb.b);

  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / D65_XN;
  const y = (r * 0.2126729 + g * 0.7151522 + b * 0.072175) / D65_YN;
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / D65_ZN;

  const f = (t: number): number =>
    t > LAB_EPSILON ? Math.cbrt(t) : (LAB_KAPPA * t + 16) / 116;

  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    L: roundTo(116 * fy - 16, 4),
    a: roundTo(500 * (fx - fy), 4),
    b: roundTo(200 * (fy - fz), 4),
  };
}

/** Converts CIELAB (D65) back to clamped sRGB (0-255 integers). */
export function labToRgb(lab: LAB): RGB {
  const fy = (lab.L + 16) / 116;
  const fx = lab.a / 500 + fy;
  const fz = fy - lab.b / 200;

  const fx3 = fx * fx * fx;
  const fz3 = fz * fz * fz;

  const xr = fx3 > LAB_EPSILON ? fx3 : (116 * fx - 16) / LAB_KAPPA;
  const yr =
    lab.L > LAB_KAPPA * LAB_EPSILON
      ? Math.pow((lab.L + 16) / 116, 3)
      : lab.L / LAB_KAPPA;
  const zr = fz3 > LAB_EPSILON ? fz3 : (116 * fz - 16) / LAB_KAPPA;

  const x = xr * D65_XN;
  const y = yr * D65_YN;
  const z = zr * D65_ZN;

  const rLin = x * 3.2404542 + y * -1.5371385 + z * -0.4985314;
  const gLin = x * -0.969266 + y * 1.8760108 + z * 0.041556;
  const bLin = x * 0.0556434 + y * -0.2040259 + z * 1.0572252;

  const toSrgb = (c: number): number => {
    const clamped = Math.max(0, c);
    const gamma =
      clamped <= 0.0031308
        ? 12.92 * clamped
        : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
    return clamp(Math.round(gamma * 255), 0, 255);
  };

  return {
    r: toSrgb(rLin),
    g: toSrgb(gLin),
    b: toSrgb(bLin),
  };
}

/** Computes Euclidean CIE76 Delta E distance between two CIELAB colors. */
export function deltaE76(lab1: LAB, lab2: LAB): number {
  const dL = lab1.L - lab2.L;
  const da = lab1.a - lab2.a;
  const db = lab1.b - lab2.b;
  return Math.sqrt(dL * dL + da * da + db * db);
}

/**
 * Computes perceptual CIEDE2000 color difference (Sharma, Wu, Dalal 2005).
 */
export function deltaE2000(lab1: LAB, lab2: LAB): number {
  const radToDeg = 180 / Math.PI;
  const degToRad = Math.PI / 180;

  const C1 = Math.hypot(lab1.a, lab1.b);
  const C2 = Math.hypot(lab2.a, lab2.b);
  const Cbar = (C1 + C2) / 2;

  const Cbar7 = Math.pow(Cbar, 7);
  const pow25_7 = 6103515625; // 25^7
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + pow25_7)));

  const a1Prime = (1 + G) * lab1.a;
  const a2Prime = (1 + G) * lab2.a;
  const C1Prime = Math.hypot(a1Prime, lab1.b);
  const C2Prime = Math.hypot(a2Prime, lab2.b);

  const computeHuePrime = (bVal: number, aPrime: number): number => {
    if (bVal === 0 && aPrime === 0) return 0;
    const angle = Math.atan2(bVal, aPrime) * radToDeg;
    return angle >= 0 ? angle : angle + 360;
  };

  const h1Prime = computeHuePrime(lab1.b, a1Prime);
  const h2Prime = computeHuePrime(lab2.b, a2Prime);

  const dLPrime = lab2.L - lab1.L;
  const dCPrime = C2Prime - C1Prime;

  let dhPrime = 0;
  if (C1Prime * C2Prime !== 0) {
    const diff = h2Prime - h1Prime;
    if (Math.abs(diff) <= 180) {
      dhPrime = diff;
    } else if (diff > 180) {
      dhPrime = diff - 360;
    } else {
      dhPrime = diff + 360;
    }
  }

  const dHPrime =
    2 * Math.sqrt(C1Prime * C2Prime) * Math.sin((dhPrime / 2) * degToRad);

  const LbarPrime = (lab1.L + lab2.L) / 2;
  const CbarPrime = (C1Prime + C2Prime) / 2;

  let hbarPrime = h1Prime + h2Prime;
  if (C1Prime * C2Prime !== 0) {
    if (Math.abs(h1Prime - h2Prime) <= 180) {
      hbarPrime = (h1Prime + h2Prime) / 2;
    } else if (h1Prime + h2Prime < 360) {
      hbarPrime = (h1Prime + h2Prime + 360) / 2;
    } else {
      hbarPrime = (h1Prime + h2Prime - 360) / 2;
    }
  }

  const T =
    1 -
    0.17 * Math.cos((hbarPrime - 30) * degToRad) +
    0.24 * Math.cos(2 * hbarPrime * degToRad) +
    0.32 * Math.cos((3 * hbarPrime + 6) * degToRad) -
    0.2 * Math.cos((4 * hbarPrime - 63) * degToRad);

  const dTheta = 30 * Math.exp(-Math.pow((hbarPrime - 275) / 25, 2));
  const CbarPrime7 = Math.pow(CbarPrime, 7);
  const RC = 2 * Math.sqrt(CbarPrime7 / (CbarPrime7 + pow25_7));

  const LbarMinus50Sq = Math.pow(LbarPrime - 50, 2);
  const SL = 1 + (0.015 * LbarMinus50Sq) / Math.sqrt(20 + LbarMinus50Sq);
  const SC = 1 + 0.045 * CbarPrime;
  const SH = 1 + 0.015 * CbarPrime * T;
  const RT = -Math.sin(2 * dTheta * degToRad) * RC;

  const termL = dLPrime / SL;
  const termC = dCPrime / SC;
  const termH = dHPrime / SH;

  return Math.sqrt(
    termL * termL + termC * termC + termH * termH + RT * termC * termH
  );
}

function buildPaletteCellFromHex(
  id: string,
  kind: 'center' | 'neutral',
  name: string,
  hex: string
): PaletteCell {
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb);
  const lab = rgbToLab(rgb);
  return {
    id,
    kind,
    name,
    sectorId: null,
    ringId: null,
    hex: rgbToHex(rgb),
    rgb,
    hsl,
    lab,
  };
}

export const WHEEL_CELLS: readonly PaletteCell[] = WHEEL_SECTORS.flatMap(
  (sector) =>
    WHEEL_RINGS.map((ring) => {
      const hsl: HSL = {
        h: sector.hue,
        s: ring.saturation,
        l: ring.lightness,
      };
      const rgb = hslToRgb(hsl);
      const hex = rgbToHex(rgb);
      const lab = rgbToLab(rgb);
      return {
        id: `sector-${sector.id}-ring-${ring.id}`,
        kind: 'wheel' as const,
        name: `${sector.name} (${ring.name})`,
        sectorId: sector.id,
        ringId: ring.id,
        hex,
        rgb,
        hsl: rgbToHsl(rgb),
        lab,
      };
    })
);

export const CENTER_CELL: PaletteCell = buildPaletteCellFromHex(
  'neutral-white',
  'center',
  'Saf Beyaz',
  '#FFFFFF'
);

export const NEUTRAL_CELLS: readonly PaletteCell[] = [
  buildPaletteCellFromHex('neutral-black', 'neutral', 'Siyah', '#121212'),
  buildPaletteCellFromHex(
    'neutral-charcoal',
    'neutral',
    'Kömür/Antrasit',
    '#2E3035'
  ),
  buildPaletteCellFromHex('neutral-silver', 'neutral', 'Gümüş/Gri', '#8E949E'),
  buildPaletteCellFromHex(
    'neutral-gold',
    'neutral',
    'Altın/Metalik',
    '#D4AF37'
  ),
];

export const ALL_PALETTE_CELLS: readonly PaletteCell[] = [
  CENTER_CELL,
  ...WHEEL_CELLS,
  ...NEUTRAL_CELLS,
];

const CELL_BY_ID = new Map<string, PaletteCell>(
  ALL_PALETTE_CELLS.map((cell) => [cell.id, cell])
);

/** Looks up any wheel, center, or auxiliary neutral cell by its unique ID. */
export function getCellById(id: string): PaletteCell | null {
  return CELL_BY_ID.get(id) ?? null;
}

/** Looks up a sector definition (0-15). */
export function getSectorById(sectorId: number): WheelSector | null {
  return WHEEL_SECTORS.find((s) => s.id === sectorId) ?? null;
}

/** Looks up a ring definition (1-7). */
export function getRingById(ringId: number): WheelRing | null {
  return WHEEL_RINGS.find((r) => r.id === ringId) ?? null;
}

function findNearestInCells(
  lab: LAB,
  candidates: readonly PaletteCell[]
): PaletteMatch {
  let bestCell = candidates[0];
  let bestDeltaE = Number.POSITIVE_INFINITY;

  for (const cell of candidates) {
    const de = deltaE2000(lab, cell.lab);
    if (de < bestDeltaE) {
      bestDeltaE = de;
      bestCell = cell;
    }
  }

  return {
    cell: bestCell,
    deltaE: roundTo(bestDeltaE, 4),
  };
}

/** Finds the closest chromatic cell among the 16x7 spectrum wheel cells. */
export function findNearestWheelCell(lab: LAB): PaletteMatch {
  return findNearestInCells(lab, WHEEL_CELLS);
}

/**
 * Finds the closest neutral cell (Saf Beyaz, Siyah, Kömür/Antrasit, Gümüş/Gri,
 * and optionally Altın/Metalik).
 */
export function findNearestNeutralCell(
  lab: LAB,
  includeGold = false
): PaletteMatch {
  const pool = includeGold
    ? [CENTER_CELL, ...NEUTRAL_CELLS]
    : [
        CENTER_CELL,
        ...NEUTRAL_CELLS.filter((cell) => cell.id !== 'neutral-gold'),
      ];
  return findNearestInCells(lab, pool);
}

/** Finds the closest cell across the entire 117-cell palette (center + wheel + neutrals). */
export function findNearestPaletteCell(lab: LAB): PaletteMatch {
  return findNearestInCells(lab, ALL_PALETTE_CELLS);
}

/** Computes harmonic sector IDs around the 16-sector circle for combo scoring. */
export function getHarmonySectors(sectorId: number): HarmonySectors {
  const wrap = (idx: number) => ((idx % 16) + 16) % 16;
  const base = wrap(sectorId);

  return {
    monochromatic: [base],
    analogous: [wrap(base - 1), base, wrap(base + 1)],
    complementary: [wrap(base + 8)],
    splitComplementary: [wrap(base + 7), wrap(base + 9)],
    triadic: [wrap(base + 5), wrap(base + 11)],
  };
}

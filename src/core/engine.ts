import Color from 'colorjs.io';
import type {
  ContrastResult,
  GamutSpace,
  HarmonyMode,
  OklchColor,
  Swatch,
  TargetGamut,
} from './types';

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function wrapHue(h: number): number {
  return ((h % 360) + 360) % 360;
}

export function hexToOklch(hex: string): OklchColor {
  try {
    const c = new Color(hex).to('oklch');
    const [l, ch, h] = c.coords;
    return {
      l: clamp(Number.isFinite(l) ? l : 0.5, 0, 1),
      c: clamp(Number.isFinite(ch) ? ch : 0, 0, 0.4),
      h: wrapHue(Number.isFinite(h) ? h : 0),
    };
  } catch {
    return { l: 0.5, c: 0.12, h: 200 };
  }
}

export function oklchToHex(oklch: OklchColor): string {
  try {
    const c = new Color('oklch', [
      clamp(oklch.l, 0, 1),
      clamp(oklch.c, 0, 0.4),
      wrapHue(oklch.h),
    ]);
    return c.toGamut({ space: 'srgb' }).to('srgb').toString({ format: 'hex' }).toUpperCase();
  } catch {
    return '#22E4D9';
  }
}

export function formatOklch(oklch: OklchColor): string {
  return `oklch(${(oklch.l * 100).toFixed(1)}% ${oklch.c.toFixed(3)} ${Math.round(oklch.h)})`;
}

/**
 * Checks whether an OKLCH coordinate fits in sRGB, extends into Display P3,
 * or exceeds Display P3 (inspired by vovaddk/palette-lab).
 */
export function getGamutStatus(oklch: OklchColor): GamutSpace {
  try {
    const c = new Color('oklch', [
      clamp(oklch.l, 0, 1),
      clamp(oklch.c, 0, 0.4),
      wrapHue(oklch.h),
    ]);
    if (c.inGamut('srgb')) return 'srgb';
    if (c.inGamut('p3')) return 'p3';
    return 'out';
  } catch {
    return 'srgb';
  }
}

/**
 * Binary-searches the maximum in-gamut chroma at (l, h) for sRGB or Display P3
 * so generated palettes use gamut-relative saturation by construction
 * (inspired by meodai/cusphanger).
 */
export function findMaxChroma(l: number, h: number, target: TargetGamut = 'p3'): number {
  const space = target === 'p3' ? 'p3' : 'srgb';
  let low = 0;
  let high = target === 'p3' ? 0.37 : 0.33;
  const clampedL = clamp(l, 0.01, 0.99);
  const wrappedH = wrapHue(h);

  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    const c = new Color('oklch', [clampedL, mid, wrappedH]);
    if (c.inGamut(space)) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return low;
}

/**
 * Returns a live CSS color string (OKLCH for P3-capable browsers, falling back to hex).
 */
export function swatchToCss(swatch: Swatch): string {
  return formatOklch(swatch.oklch);
}

export function getContrast(fgHex: string, bgHex: string): ContrastResult {
  try {
    const fg = new Color(fgHex);
    const bg = new Color(bgHex);
    const ratio = fg.contrast(bg, 'WCAG21');
    return {
      ratio,
      aa: ratio >= 4.5,
      aaLarge: ratio >= 3,
      aaa: ratio >= 7,
    };
  } catch {
    return { ratio: 1, aa: false, aaLarge: false, aaa: false };
  }
}

export function getBestTextColor(bgHex: string): string {
  const light = getContrast('#F8FAFC', bgHex).ratio;
  const dark = getContrast('#070B18', bgHex).ratio;
  return light >= dark ? '#F8FAFC' : '#070B18';
}

interface HarmonyRecipe {
  hueOffsets: number[];
  /** Relative lightness curve endpoints [minL, maxL] */
  lightnessRange: [number, number];
  /** Relative saturation multiplier (0..1 of gamut max chroma) */
  satProfile: number[];
}

/**
 * Perceptually tuned OKLCH harmony recipes (inspired by meodai/pro-color-harmonies).
 */
const HARMONY_RECIPES: Record<HarmonyMode, HarmonyRecipe> = {
  biolum: {
    hueOffsets: [-42, -16, 0, 28, 76, 128],
    lightnessRange: [0.15, 0.94],
    satProfile: [0.55, 0.72, 0.95, 1.0, 0.92, 0.38],
  },
  analogous: {
    hueOffsets: [-44, -26, -8, 10, 28, 46],
    lightnessRange: [0.16, 0.93],
    satProfile: [0.5, 0.74, 0.9, 0.94, 0.82, 0.42],
  },
  complementary: {
    hueOffsets: [-10, 0, 12, 170, 182, 194],
    lightnessRange: [0.16, 0.92],
    satProfile: [0.58, 0.85, 0.96, 0.96, 0.86, 0.45],
  },
  triadic: {
    hueOffsets: [-8, 6, 118, 132, 238, 252],
    lightnessRange: [0.17, 0.92],
    satProfile: [0.55, 0.84, 0.95, 0.95, 0.85, 0.45],
  },
  split: {
    hueOffsets: [-12, 0, 148, 160, 202, 216],
    lightnessRange: [0.16, 0.93],
    satProfile: [0.55, 0.86, 0.96, 0.94, 0.84, 0.42],
  },
  monochrome: {
    hueOffsets: [0, 0, 0, 0, 0, 0],
    lightnessRange: [0.14, 0.95],
    satProfile: [0.45, 0.62, 0.78, 0.82, 0.65, 0.3],
  },
};

const LUMINOUS_NAMES = [
  'Abyss',
  'Tide',
  'Pulse',
  'Lume',
  'Halo',
  'Pearl',
  'Bloom',
  'Drift',
];

/**
 * Generates a gamut-safe luminous palette using OKLCH harmonies and
 * gamut-relative chroma targeting either sRGB or Display P3.
 */
export function generatePalette(
  count: number,
  mode: HarmonyMode,
  baseHue: number,
  glowBoost = 1,
  existing?: Swatch[],
  targetGamut: TargetGamut = 'p3'
): Swatch[] {
  const recipe = HARMONY_RECIPES[mode];
  const [minL, maxL] = recipe.lightnessRange;
  const swatches: Swatch[] = [];

  for (let i = 0; i < count; i++) {
    const locked = existing?.[i]?.locked ? existing[i] : undefined;
    if (locked) {
      swatches.push(locked);
      continue;
    }

    const t = count === 1 ? 0.5 : i / (count - 1);
    const offset = recipe.hueOffsets[i % recipe.hueOffsets.length] ?? i * 25;
    const h = wrapHue(baseHue + offset);

    // Smooth perceptual lightness ramp
    const l = clamp(minL + Math.pow(t, 0.9) * (maxL - minL), 0.08, 0.97);

    // Gamut-relative chroma: scale exact gamut cusp at (l, h) by recipe saturation & glowBoost
    const maxC = findMaxChroma(l, h, targetGamut);
    const satWeight = recipe.satProfile[i % recipe.satProfile.length] ?? 0.8;
    const relativeSat = clamp(satWeight * (glowBoost / 1.1), 0.12, 0.98);
    const c = clamp(maxC * relativeSat, 0.01, 0.36);

    const oklch: OklchColor = { l, c, h };
    swatches.push({
      id: `sw-${Date.now()}-${i}`,
      name: existing?.[i]?.name ?? LUMINOUS_NAMES[i % LUMINOUS_NAMES.length],
      hex: oklchToHex(oklch),
      oklch,
      locked: false,
    });
  }

  return swatches;
}

/**
 * Generates a 9-step accessible tonal ramp (100..900) with gamut-relative chroma
 * and P3 status metadata for each step.
 */
export function generateTonalRamp(
  oklchInput: OklchColor,
  steps = 9,
  targetGamut: TargetGamut = 'p3'
): Array<{ step: number; hex: string; oklch: OklchColor; gamut: GamutSpace }> {
  const out: Array<{ step: number; hex: string; oklch: OklchColor; gamut: GamutSpace }> = [];
  const baseMaxC = Math.max(0.001, findMaxChroma(oklchInput.l, oklchInput.h, targetGamut));
  const relSat = clamp(oklchInput.c / baseMaxC, 0.15, 0.98);

  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const l = clamp(0.96 - t * 0.82, 0.1, 0.97);
    const stepMaxC = findMaxChroma(l, oklchInput.h, targetGamut);
    const bell = 0.45 + 0.55 * Math.sin(t * Math.PI);
    const c = clamp(stepMaxC * relSat * bell, 0.008, 0.36);
    const oklch: OklchColor = { l, c, h: oklchInput.h };
    out.push({
      step: (i + 1) * 100,
      hex: oklchToHex(oklch),
      oklch,
      gamut: getGamutStatus(oklch),
    });
  }
  return out;
}

// --- Fast analytical sRGB (0..255) <-> OKLab for image clustering (inspired by Okolors) ---

function srgbChannelToLinear(v255: number): number {
  const v = v255 / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function rgb255ToOklab(r255: number, g255: number, b255: number): [number, number, number] {
  const r = srgbChannelToLinear(r255);
  const g = srgbChannelToLinear(g255);
  const b = srgbChannelToLinear(b255);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToOklch(L: number, a: number, b: number): OklchColor {
  const c = Math.sqrt(a * a + b * b);
  const h = wrapHue((Math.atan2(b, a) * 180) / Math.PI);
  return {
    l: clamp(L, 0, 1),
    c: clamp(c, 0, 0.4),
    h,
  };
}

/**
 * Perceptual OKLab k-means++ dominant color extractor for image uploads
 * (inspired by IanManske/Okolors).
 */
export async function extractPaletteFromImage(file: File, count = 6): Promise<Swatch[]> {
  const bitmap = await createImageBitmap(file);
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not read image canvas context');
  ctx.drawImage(bitmap, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const pixels: Array<[number, number, number]> = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    pixels.push(rgb255ToOklab(data[i], data[i + 1], data[i + 2]));
  }
  if (pixels.length === 0) return [];

  // Deterministic k-means++ seeding in OKLab space for well-separated accents
  const centroids: Array<[number, number, number]> = [[...pixels[0]]];
  while (centroids.length < count && centroids.length < pixels.length) {
    let farthestIdx = 0;
    let farthestDist = -1;
    for (let i = 0; i < pixels.length; i++) {
      const [pL, pa, pb] = pixels[i];
      let minDist = Infinity;
      for (const [cL, ca, cb] of centroids) {
        const dL = pL - cL;
        const da = pa - ca;
        const db = pb - cb;
        const d = dL * dL + da * da + db * db;
        if (d < minDist) minDist = d;
      }
      if (minDist > farthestDist) {
        farthestDist = minDist;
        farthestIdx = i;
      }
    }
    centroids.push([...pixels[farthestIdx]]);
  }

  // Run Lloyd iterations in OKLab
  for (let iter = 0; iter < 8; iter++) {
    const sums = centroids.map(() => [0, 0, 0, 0]);
    for (const [pL, pa, pb] of pixels) {
      let best = 0;
      let bestDist = Infinity;
      for (let k = 0; k < centroids.length; k++) {
        const dL = pL - centroids[k][0];
        const da = pa - centroids[k][1];
        const db = pb - centroids[k][2];
        const dist = dL * dL + da * da + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          best = k;
        }
      }
      sums[best][0] += pL;
      sums[best][1] += pa;
      sums[best][2] += pb;
      sums[best][3] += 1;
    }
    for (let k = 0; k < centroids.length; k++) {
      if (sums[k][3] > 0) {
        centroids[k] = [
          sums[k][0] / sums[k][3],
          sums[k][1] / sums[k][3],
          sums[k][2] / sums[k][3],
        ];
      }
    }
  }

  const swatches = centroids.map(([L, a, b], i) => {
    const oklch = oklabToOklch(L, a, b);
    return {
      id: `ext-${Date.now()}-${i}`,
      name: `Sample ${i + 1}`,
      hex: oklchToHex(oklch),
      oklch,
      locked: false,
    };
  });

  // Sort dark -> bright for harmonious display
  return swatches.sort((a, b) => a.oklch.l - b.oklch.l);
}

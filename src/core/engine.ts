import Color from 'colorjs.io';
import type { ContrastResult, HarmonyMode, OklchColor, Swatch } from './types';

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

const HARMONY_OFFSETS: Record<HarmonyMode, number[]> = {
  biolum: [-45, -18, 0, 32, 85, 130],
  analogous: [-48, -28, -10, 10, 28, 48],
  complementary: [0, 12, 165, 180, 195, 210],
  triadic: [0, 15, 120, 135, 240, 255],
  split: [0, 14, 150, 162, 200, 215],
  monochrome: [0, 0, 0, 0, 0, 0],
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
 * Generates a luminous palette anchored around a base hue using
 * perceptual OKLCH lightness/chroma curves (inspired by Poline).
 */
export function generatePalette(
  count: number,
  mode: HarmonyMode,
  baseHue: number,
  glowBoost = 1,
  existing?: Swatch[]
): Swatch[] {
  const offsets = HARMONY_OFFSETS[mode];
  const swatches: Swatch[] = [];

  for (let i = 0; i < count; i++) {
    const locked = existing?.[i]?.locked ? existing[i] : undefined;
    if (locked) {
      swatches.push(locked);
      continue;
    }

    const t = count === 1 ? 0.5 : i / (count - 1);
    const offset = offsets[i % offsets.length] ?? i * 25;
    const h = wrapHue(baseHue + offset);

    // Smooth luminous S-curve for lightness from deep abyss to glowing pearl
    const l =
      mode === 'monochrome'
        ? clamp(0.14 + t * 0.8, 0.08, 0.96)
        : clamp(0.16 + Math.pow(t, 0.88) * 0.78, 0.1, 0.96);

    // Bell-curve chroma so midtones glow intensely without clipping highlights/shadows
    const chromaBell = Math.sin(t * Math.PI);
    const baseC = mode === 'monochrome' ? 0.07 : 0.06 + chromaBell * 0.2;
    const c = clamp(baseC * glowBoost, 0.02, 0.34);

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
 * Generates a 9-step accessible tonal ramp (100..900) for a single color.
 */
export function generateTonalRamp(hex: string, steps = 9): Array<{ step: number; hex: string }> {
  const base = hexToOklch(hex);
  const out: Array<{ step: number; hex: string }> = [];
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const l = clamp(0.96 - t * 0.82, 0.1, 0.97);
    const chromaScale = Math.sin((1 - t * 0.7) * Math.PI * 0.85);
    const c = clamp(base.c * Math.max(0.25, chromaScale), 0.01, 0.34);
    out.push({
      step: (i + 1) * 100,
      hex: oklchToHex({ l, c, h: base.h }),
    });
  }
  return out;
}

/**
 * Simple canvas-based k-means dominant color extractor for image drops.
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
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (pixels.length === 0) return [];

  // Initialize centroids evenly across sampled pixels
  const centroids: Array<[number, number, number]> = [];
  const step = Math.max(1, Math.floor(pixels.length / count));
  for (let i = 0; i < count; i++) {
    centroids.push([...pixels[(i * step) % pixels.length]]);
  }

  for (let iter = 0; iter < 6; iter++) {
    const sums = centroids.map(() => [0, 0, 0, 0]);
    for (const [r, g, b] of pixels) {
      let best = 0;
      let bestDist = Infinity;
      for (let k = 0; k < centroids.length; k++) {
        const dr = r - centroids[k][0];
        const dg = g - centroids[k][1];
        const db = b - centroids[k][2];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          best = k;
        }
      }
      sums[best][0] += r;
      sums[best][1] += g;
      sums[best][2] += b;
      sums[best][3] += 1;
    }
    for (let k = 0; k < centroids.length; k++) {
      if (sums[k][3] > 0) {
        centroids[k] = [
          Math.round(sums[k][0] / sums[k][3]),
          Math.round(sums[k][1] / sums[k][3]),
          Math.round(sums[k][2] / sums[k][3]),
        ];
      }
    }
  }

  const swatches = centroids.map(([r, g, b], i) => {
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
    return {
      id: `ext-${Date.now()}-${i}`,
      name: `Sample ${i + 1}`,
      hex,
      oklch: hexToOklch(hex),
      locked: false,
    };
  });

  // Sort dark -> bright for harmonious display
  return swatches.sort((a, b) => a.oklch.l - b.oklch.l);
}

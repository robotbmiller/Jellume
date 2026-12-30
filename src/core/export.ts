import type { ExportFormat, Swatch } from './types';
import { formatOklch, getGamutStatus } from './engine';

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'color';
}

export function exportPalette(name: string, swatches: Swatch[], format: ExportFormat): string {
  const paletteSlug = slug(name);

  if (format === 'css') {
    const lines = swatches.map((s, i) => {
      const gamut = getGamutStatus(s.oklch);
      const tag = gamut === 'srgb' ? '' : ` [${gamut.toUpperCase()}]`;
      return `  --${paletteSlug}-${slug(s.name || `${i + 1}`)}: ${formatOklch(s.oklch)}; /* ${s.hex}${tag} */`;
    });
    return `:root {\n${lines.join('\n')}\n}`;
  }

  if (format === 'tailwind') {
    const lines = swatches.map(
      (s, i) => `  --color-${paletteSlug}-${slug(s.name || `${i + 1}`)}: ${formatOklch(s.oklch)};`
    );
    return `@theme {\n${lines.join('\n')}\n}`;
  }

  if (format === 'json') {
    return JSON.stringify(
      {
        name,
        swatches: swatches.map((s) => ({
          name: s.name,
          hex: s.hex,
          oklch: formatOklch(s.oklch),
          gamut: getGamutStatus(s.oklch),
        })),
      },
      null,
      2
    );
  }

  if (format === 'gpl') {
    const header = `GIMP Palette\nName: ${name}\nColumns: ${Math.min(6, swatches.length)}\n#`;
    const rows = swatches.map((s) => {
      const n = parseInt(s.hex.slice(1), 16);
      const r = (n >> 16) & 255;
      const g = (n >> 8) & 255;
      const b = n & 255;
      return `${String(r).padStart(3)} ${String(g).padStart(3)} ${String(b).padStart(3)}\t${s.name}`;
    });
    return `${header}\n${rows.join('\n')}`;
  }

  return swatches.map((s) => s.hex).join('\n');
}

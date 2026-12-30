import type { Palette } from './types';
import { hexToOklch } from './engine';

function makePreset(
  id: string,
  name: string,
  description: string,
  colors: Array<[string, string]>
): Palette {
  return {
    id,
    name,
    description,
    source: 'preset',
    swatches: colors.map(([label, hex], i) => ({
      id: `${id}-${i}`,
      name: label,
      hex: hex.toUpperCase(),
      oklch: hexToOklch(hex),
      locked: false,
    })),
  };
}

export const PRESET_PALETTES: Palette[] = [
  makePreset(
    'abyssal-jelly',
    'Abyssal Jelly',
    'Deep midnight ocean with electric cyan and violet bioluminescence',
    [
      ['Abyss', '#070B18'],
      ['Pelagic', '#121E3D'],
      ['Aurelia', '#3B82F6'],
      ['Lume Cyan', '#22E4D9'],
      ['Medusa Violet', '#B76CFD'],
      ['Glow Pearl', '#E6F7FF'],
    ]
  ),
  makePreset(
    'comb-jelly',
    'Comb Jelly',
    'Iridescent ctenophore ribbons across magenta, coral, and cyan',
    [
      ['Void', '#0B0814'],
      ['Prism', '#2E1848'],
      ['Pulse Pink', '#FF4D94'],
      ['Flare Coral', '#FF8F5C'],
      ['Drift Mint', '#46F5C4'],
      ['Starlight', '#F4ECFF'],
    ]
  ),
  makePreset(
    'catppuccin-mocha',
    'Catppuccin Mocha',
    'Soft pastel dark theme inspired by community-favorite Mocha tones',
    [
      ['Base', '#1E1E2E'],
      ['Mantle', '#313244'],
      ['Mauve', '#CBA6F7'],
      ['Sapphire', '#74C7EC'],
      ['Teal', '#94E2D5'],
      ['Peach', '#FAB387'],
    ]
  ),
  makePreset(
    'nord-aurora',
    'Nord Aurora',
    'Arctic blue-grey slate paired with muted northern lights accents',
    [
      ['Polar', '#2E3440'],
      ['Storm', '#3B4252'],
      ['Frost', '#88C0D0'],
      ['Glacier', '#5E81AC'],
      ['Aurora', '#A3BE8C'],
      ['Ember', '#BF616A'],
    ]
  ),
  makePreset(
    'radix-ocean',
    'Radix Ocean',
    'Accessible high-contrast UI steps engineered for crisp interfaces',
    [
      ['Ink', '#0A1622'],
      ['Slate', '#162C42'],
      ['Tide', '#0D74CE'],
      ['Surf', '#2EBDE5'],
      ['Foam', '#7CE2FE'],
      ['Mist', '#EBF9FF'],
    ]
  ),
];

export interface OklchColor {
  l: number; // 0..1
  c: number; // 0..0.4
  h: number; // 0..360
}

export type GamutSpace = 'srgb' | 'p3' | 'out';

export type TargetGamut = 'srgb' | 'p3';

export interface Swatch {
  id: string;
  name: string;
  hex: string;
  oklch: OklchColor;
  locked?: boolean;
}

export type HarmonyMode =
  | 'biolum'
  | 'analogous'
  | 'complementary'
  | 'triadic'
  | 'split'
  | 'monochrome';

export type ExportFormat = 'css' | 'tailwind' | 'json' | 'gpl' | 'hex';

export type GradientStyle = 'linear' | 'radial' | 'conic' | 'mesh';

export interface Palette {
  id: string;
  name: string;
  description?: string;
  swatches: Swatch[];
  source: 'preset' | 'generated' | 'extracted' | 'custom';
}

export interface ContrastResult {
  ratio: number;
  aa: boolean;
  aaLarge: boolean;
  aaa: boolean;
}

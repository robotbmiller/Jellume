# Jellume

**Jellyfish + lume.** Glowing color, gradients, and luminous palettes built in perceptual OKLCH space.

## Features
- **Live Gradient Stage** — preview `mesh`, `linear`, `radial`, and `conic` luminous gradients and copy CSS in one click.
- **Perceptual OKLCH Engine** (`src/core/engine.ts`) — powered by `colorjs.io`, with bioluminescent, analogous, complementary, triadic, split, and monochrome harmony modes plus 9-step tonal ramps.
- **Image-to-Palette Extraction** — drop any image to extract dominant swatches with in-browser k-means quantization.
- **WCAG Contrast Matrix** — instant AA/AAA checks against dark and light surfaces.
- **Multi-Format Exports** — CSS OKLCH variables, Tailwind v4 `@theme`, JSON, `.gpl` (GIMP / dithering tools like `ditherkrab`), and `.hex` lists.
- **Integration-Ready Architecture** — `src/core/` is framework-free and `src/components/PalettePanel.tsx` is isolated as a drop-in panel.

## Development
```bash
npm install
npm run dev
npm run build
```

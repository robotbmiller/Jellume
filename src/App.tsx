import { useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Plus,
  ImagePlus,
  Copy,
  Download,
  Shuffle,
  Check,
  Wand2,
} from 'lucide-react';
import { PalettePanel } from './components/PalettePanel';
import { PRESET_PALETTES } from './core/presets';
import {
  extractPaletteFromImage,
  findMaxChroma,
  formatOklch,
  generatePalette,
  generateTonalRamp,
  getBestTextColor,
  getContrast,
  getGamutStatus,
  hexToOklch,
  oklchToHex,
  swatchToCss,
} from './core/engine';
import { exportPalette } from './core/export';
import type {
  ExportFormat,
  GradientStyle,
  HarmonyMode,
  Swatch,
  TargetGamut,
} from './core/types';

const HARMONIES: Array<{ id: HarmonyMode; label: string }> = [
  { id: 'biolum', label: 'Biolume' },
  { id: 'analogous', label: 'Analogous' },
  { id: 'complementary', label: 'Complementary' },
  { id: 'triadic', label: 'Triadic' },
  { id: 'split', label: 'Split' },
  { id: 'monochrome', label: 'Mono' },
];

const EXPORT_FORMATS: Array<{ id: ExportFormat; label: string; ext: string }> = [
  { id: 'css', label: 'CSS OKLCH', ext: 'css' },
  { id: 'tailwind', label: 'Tailwind v4', ext: 'css' },
  { id: 'json', label: 'JSON', ext: 'json' },
  { id: 'gpl', label: 'GPL (Dither/GIMP)', ext: 'gpl' },
  { id: 'hex', label: 'HEX List', ext: 'hex' },
];

const GRADIENT_STYLES: Array<{ id: GradientStyle; label: string }> = [
  { id: 'mesh', label: 'Mesh Glow' },
  { id: 'linear', label: 'Linear' },
  { id: 'radial', label: 'Radial' },
  { id: 'conic', label: 'Conic' },
];

function buildGradientCss(swatches: Swatch[], style: GradientStyle): string {
  const colors = swatches.map((s) => swatchToCss(s));
  if (colors.length === 0) return '#070B18';
  if (style === 'linear') {
    return `linear-gradient(125deg in oklch, ${colors.join(', ')})`;
  }
  if (style === 'radial') {
    return `radial-gradient(circle at 35% 35% in oklch, ${colors.slice().reverse().join(', ')})`;
  }
  if (style === 'conic') {
    return `conic-gradient(from 180deg at 50% 50% in oklch, ${colors.join(', ')}, ${colors[0]})`;
  }
  // Mesh glow layering in OKLCH
  const base = colors[0];
  const orbs = colors.slice(1).map((c, idx) => {
    const positions = ['18% 24%', '82% 22%', '52% 82%', '24% 78%', '76% 74%'];
    const pos = positions[idx % positions.length];
    return `radial-gradient(58% 68% at ${pos}, color-mix(in oklch, ${c} 82%, transparent) 0%, transparent 72%)`;
  });
  return `${orbs.join(', ')}, ${base}`;
}

export default function App() {
  const [paletteName, setPaletteName] = useState(PRESET_PALETTES[0].name);
  const [activePresetId, setActivePresetId] = useState<string | null>(PRESET_PALETTES[0].id);
  const [swatches, setSwatches] = useState<Swatch[]>(PRESET_PALETTES[0].swatches);
  const [selectedId, setSelectedId] = useState<string>(PRESET_PALETTES[0].swatches[3].id);

  const [harmony, setHarmony] = useState<HarmonyMode>('biolum');
  const [targetGamut, setTargetGamut] = useState<TargetGamut>('p3');
  const [baseHue, setBaseHue] = useState(188);
  const [glowBoost, setGlowBoost] = useState(1.1);
  const [gradientStyle, setGradientStyle] = useState<GradientStyle>('mesh');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('css');
  const [toast, setToast] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedSwatch = useMemo(
    () => swatches.find((s) => s.id === selectedId) ?? swatches[0],
    [swatches, selectedId]
  );

  const gradientCss = useMemo(
    () => buildGradientCss(swatches, gradientStyle),
    [swatches, gradientStyle]
  );

  const tonalRamp = useMemo(
    () => (selectedSwatch ? generateTonalRamp(selectedSwatch.oklch, 9, targetGamut) : []),
    [selectedSwatch, targetGamut]
  );

  const selectedGamut = useMemo(
    () => (selectedSwatch ? getGamutStatus(selectedSwatch.oklch) : 'srgb'),
    [selectedSwatch]
  );

  const p3Count = useMemo(
    () => swatches.filter((s) => getGamutStatus(s.oklch) !== 'srgb').length,
    [swatches]
  );

  const exportOutput = useMemo(
    () => exportPalette(paletteName, swatches, exportFormat),
    [paletteName, swatches, exportFormat]
  );

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 1800);
  }

  async function copyText(text: string, label: string, key?: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${label}`);
      if (key) {
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1400);
      }
    } catch {
      showToast('Clipboard blocked — copy manually');
    }
  }

  function applyPreset(id: string) {
    const preset = PRESET_PALETTES.find((p) => p.id === id);
    if (!preset) return;
    setActivePresetId(preset.id);
    setPaletteName(preset.name);
    setSwatches(preset.swatches.map((s) => ({ ...s })));
    setSelectedId(preset.swatches[Math.min(3, preset.swatches.length - 1)].id);
  }

  function handleGenerate(
    nextHue = baseHue,
    nextHarmony = harmony,
    nextGlow = glowBoost,
    nextGamut = targetGamut
  ) {
    const generated = generatePalette(
      swatches.length,
      nextHarmony,
      nextHue,
      nextGlow,
      swatches,
      nextGamut
    );
    setActivePresetId(null);
    setPaletteName(`Jellume ${nextHarmony[0].toUpperCase()}${nextHarmony.slice(1)}`);
    setSwatches(generated);
    if (!generated.some((s) => s.id === selectedId) && generated[0]) {
      setSelectedId(generated[0].id);
    }
  }

  function handleRandomize() {
    const randHue = Math.floor(Math.random() * 360);
    setBaseHue(randHue);
    handleGenerate(randHue, harmony, glowBoost, targetGamut);
  }

  function handleToggleLock(id: string) {
    setSwatches((prev) =>
      prev.map((s) => (s.id === id ? { ...s, locked: !s.locked } : s))
    );
  }

  function handleRemoveSwatch(id: string) {
    setSwatches((prev) => {
      if (prev.length <= 2) return prev;
      const next = prev.filter((s) => s.id !== id);
      if (selectedId === id && next[0]) setSelectedId(next[0].id);
      return next;
    });
  }

  function handleAddSwatch() {
    if (swatches.length >= 12) {
      showToast('Max 12 swatches');
      return;
    }
    const h = (baseHue + swatches.length * 42) % 360;
    const l = 0.68;
    const maxC = findMaxChroma(l, h, targetGamut);
    const oklch = { l, c: Math.min(maxC * 0.9, 0.34), h };
    const next: Swatch = {
      id: `sw-${Date.now()}`,
      name: `Glow ${swatches.length + 1}`,
      hex: oklchToHex(oklch),
      oklch,
      locked: false,
    };
    setSwatches((prev) => [...prev, next]);
    setSelectedId(next.id);
    setActivePresetId(null);
  }

  function updateSelectedHex(hex: string) {
    if (!selectedSwatch) return;
    const upper = hex.toUpperCase();
    const oklch = hexToOklch(upper);
    setSwatches((prev) =>
      prev.map((s) => (s.id === selectedSwatch.id ? { ...s, hex: upper, oklch } : s))
    );
    setActivePresetId(null);
  }

  function updateSelectedOklch(patch: Partial<{ l: number; c: number; h: number }>) {
    if (!selectedSwatch) return;
    const oklch = { ...selectedSwatch.oklch, ...patch };
    const hex = oklchToHex(oklch);
    setSwatches((prev) =>
      prev.map((s) => (s.id === selectedSwatch.id ? { ...s, oklch, hex } : s))
    );
    setActivePresetId(null);
  }

  function updateSelectedName(name: string) {
    if (!selectedSwatch) return;
    setSwatches((prev) =>
      prev.map((s) => (s.id === selectedSwatch.id ? { ...s, name } : s))
    );
  }

  async function handleImagePick(file: File | undefined) {
    if (!file) return;
    try {
      const extracted = await extractPaletteFromImage(file, 6);
      if (extracted.length > 0) {
        setSwatches(extracted);
        setSelectedId(extracted[Math.min(3, extracted.length - 1)].id);
        setPaletteName(file.name.replace(/\.[^.]+$/, '') || 'Extracted Palette');
        setActivePresetId(null);
        showToast(`Extracted ${extracted.length} colors`);
      }
    } catch {
      showToast('Could not extract colors from image');
    }
  }

  function handleDownload() {
    const meta = EXPORT_FORMATS.find((f) => f.id === exportFormat);
    const blob = new Blob([exportOutput], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${paletteName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'jellume'}.${meta?.ext ?? 'txt'}`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Downloaded .${meta?.ext ?? 'txt'}`);
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Sparkles size={18} color="#7cf9f1" />
          </div>
          <div>
            <h1>Jellume</h1>
            <span>Luminous OKLCH palette & gradient console</span>
          </div>
        </div>

        <div className="toolbar">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void handleImagePick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus size={15} />
            Extract Image
          </button>
          <button type="button" className="btn" onClick={handleAddSwatch}>
            <Plus size={15} />
            Add Swatch
          </button>
          <button type="button" className="btn btn-primary" onClick={handleRandomize}>
            <Shuffle size={15} />
            Pulse New
          </button>
        </div>
      </header>

      {/* Luminous Gradient Stage */}
      <section className="panel" style={{ padding: 14 }}>
        <div className="panel-header" style={{ marginBottom: 10 }}>
          <h2 className="panel-title">Gradient Stage</h2>
          <div className="toolbar">
            {GRADIENT_STYLES.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`btn btn-sm${gradientStyle === g.id ? ' btn-active' : ''}`}
                onClick={() => setGradientStyle(g.id)}
              >
                {g.label}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void copyText(`background: ${gradientCss};`, 'gradient CSS', 'grad')}
            >
              {copiedKey === 'grad' ? <Check size={13} /> : <Copy size={13} />}
              Copy CSS
            </button>
          </div>
        </div>

        <div className="stage" style={{ background: gradientCss }}>
          <div className="stage-badge">
            <strong>{paletteName}</strong>
            <code>
              {swatches.length} stops • OKLCH •{' '}
              {p3Count > 0 ? `${p3Count} Display P3` : 'sRGB safe'}
            </code>
          </div>
        </div>

        <div className="preset-row">
          {PRESET_PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`preset-chip${activePresetId === p.id ? ' active' : ''}`}
              onClick={() => applyPreset(p.id)}
            >
              <span className="preset-dots">
                {p.swatches.slice(0, 4).map((s) => (
                  <i key={s.id} style={{ background: s.hex }} />
                ))}
              </span>
              {p.name}
            </button>
          ))}
        </div>
      </section>

      {/* Embed-ready Swatch Deck */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Palette Deck (Embeddable Core Panel)</h2>
          <span className="embed-note">Click to inspect • Lock swatches to keep them while pulsing</span>
        </div>
        <PalettePanel
          swatches={swatches}
          selectedId={selectedSwatch?.id}
          onSelect={setSelectedId}
          onToggleLock={handleToggleLock}
          onRemove={handleRemoveSwatch}
          onCopyHex={(hex) => void copyText(hex, hex)}
        />
      </section>

      <div className="grid-2">
        {/* OKLCH Inspector & Tonal Ramp */}
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">OKLCH Inspector</h2>
            {selectedSwatch && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span
                  className={`gamut-tag ${
                    selectedGamut === 'srgb'
                      ? 'gamut-srgb'
                      : selectedGamut === 'p3'
                        ? 'gamut-p3'
                        : 'gamut-out'
                  }`}
                >
                  {selectedGamut === 'srgb'
                    ? 'sRGB'
                    : selectedGamut === 'p3'
                      ? 'Display P3'
                      : 'Out of P3'}
                </span>
                <code style={{ fontFamily: 'var(--mono)', fontSize: '0.76rem', color: '#9deff2' }}>
                  {formatOklch(selectedSwatch.oklch)}
                </code>
              </div>
            )}
          </div>

          {selectedSwatch && (
            <>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}>
                <input
                  type="color"
                  value={selectedSwatch.hex}
                  onChange={(e) => updateSelectedHex(e.target.value)}
                  aria-label="Pick swatch color"
                />
                <input
                  type="text"
                  value={selectedSwatch.name}
                  onChange={(e) => updateSelectedName(e.target.value)}
                  placeholder="Swatch name"
                  style={{ flex: 1 }}
                />
                <input
                  type="text"
                  value={selectedSwatch.hex}
                  onChange={(e) => {
                    if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) {
                      updateSelectedHex(e.target.value);
                    }
                  }}
                  style={{ width: 96, fontFamily: 'var(--mono)' }}
                />
              </div>

              <div className="field">
                <div className="field-row">
                  <span>Lightness (L)</span>
                  <code>{(selectedSwatch.oklch.l * 100).toFixed(1)}%</code>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.98}
                  step={0.005}
                  value={selectedSwatch.oklch.l}
                  onChange={(e) => updateSelectedOklch({ l: Number(e.target.value) })}
                />
              </div>

              <div className="field">
                <div className="field-row">
                  <span>Chroma / Glow (C)</span>
                  <code>{selectedSwatch.oklch.c.toFixed(3)}</code>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.34}
                  step={0.002}
                  value={selectedSwatch.oklch.c}
                  onChange={(e) => updateSelectedOklch({ c: Number(e.target.value) })}
                />
              </div>

              <div className="field">
                <div className="field-row">
                  <span>Hue (H)</span>
                  <code>{Math.round(selectedSwatch.oklch.h)}°</code>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={1}
                  value={selectedSwatch.oklch.h}
                  onChange={(e) => updateSelectedOklch({ h: Number(e.target.value) })}
                />
              </div>

              <div className="field-row" style={{ marginTop: 14 }}>
                <span>Tonal Ramp (100–900)</span>
                <span style={{ fontSize: '0.72rem' }}>Click any step to copy</span>
              </div>
              <div className="ramp">
                {tonalRamp.map((r) => (
                  <button
                    key={r.step}
                    type="button"
                    className="ramp-step"
                    style={{
                      background: r.hex,
                      backgroundColor: formatOklch(r.oklch),
                      color: getBestTextColor(r.hex),
                      border: 'none',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      paddingTop: 4,
                    }}
                    title={`${r.step}: ${r.hex} (${r.gamut.toUpperCase()})`}
                    onClick={() => void copyText(r.hex, `${r.step} (${r.hex})`)}
                  >
                    <span style={{ fontSize: '0.52rem', opacity: 0.85 }}>
                      {r.gamut === 'p3' ? 'P3' : r.gamut === 'out' ? 'P3+' : ''}
                    </span>
                    <span>{r.step}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        {/* Generator & Contrast */}
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Harmony & Lume Generator</h2>
            <div className="toolbar">
              <button
                type="button"
                className={`btn btn-sm${targetGamut === 'p3' ? ' btn-active' : ''}`}
                onClick={() => {
                  setTargetGamut('p3');
                  handleGenerate(baseHue, harmony, glowBoost, 'p3');
                }}
                title="Target Display P3 wide-gamut boundary"
              >
                P3
              </button>
              <button
                type="button"
                className={`btn btn-sm${targetGamut === 'srgb' ? ' btn-active' : ''}`}
                onClick={() => {
                  setTargetGamut('srgb');
                  handleGenerate(baseHue, harmony, glowBoost, 'srgb');
                }}
                title="Constrain generated chroma strictly to sRGB"
              >
                sRGB
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => handleGenerate()}
              >
                <Wand2 size={13} />
                Apply
              </button>
            </div>
          </div>

          <div className="harmony-pills">
            {HARMONIES.map((h) => (
              <button
                key={h.id}
                type="button"
                className={`btn btn-sm${harmony === h.id ? ' btn-active' : ''}`}
                onClick={() => {
                  setHarmony(h.id);
                  handleGenerate(baseHue, h.id, glowBoost);
                }}
              >
                {h.label}
              </button>
            ))}
          </div>

          <div className="field">
            <div className="field-row">
              <span>Base Hue</span>
              <code>{baseHue}°</code>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={baseHue}
              onChange={(e) => {
                const v = Number(e.target.value);
                setBaseHue(v);
                handleGenerate(v, harmony, glowBoost);
              }}
            />
          </div>

          <div className="field">
            <div className="field-row">
              <span>Glow Boost (Chroma)</span>
              <code>{glowBoost.toFixed(2)}×</code>
            </div>
            <input
              type="range"
              min={0.4}
              max={1.6}
              step={0.05}
              value={glowBoost}
              onChange={(e) => {
                const v = Number(e.target.value);
                setGlowBoost(v);
                handleGenerate(baseHue, harmony, v);
              }}
            />
          </div>

          <div className="panel-header" style={{ marginTop: 18, marginBottom: 8 }}>
            <h2 className="panel-title">WCAG Contrast vs #050811 / #F8FAFC</h2>
          </div>
          <div className="contrast-list">
            {swatches.map((s) => {
              const onDark = getContrast(s.hex, '#050811');
              const onLight = getContrast(s.hex, '#F8FAFC');
              const best = onDark.ratio >= onLight.ratio ? onDark : onLight;
              const bestLabel = onDark.ratio >= onLight.ratio ? 'Dark' : 'Light';
              const badgeClass = best.aaa
                ? 'badge-pass'
                : best.aa
                  ? 'badge-pass'
                  : best.aaLarge
                    ? 'badge-warn'
                    : 'badge-fail';
              const grade = best.aaa ? 'AAA' : best.aa ? 'AA' : best.aaLarge ? 'AA Lg' : 'Fail';
              return (
                <div key={s.id} className="contrast-row">
                  <div className="contrast-sample">
                    <span className="contrast-dot" style={{ background: s.hex }} />
                    <span>{s.name}</span>
                  </div>
                  <code style={{ fontFamily: 'var(--mono)', fontSize: '0.74rem', color: '#9db4d2' }}>
                    {bestLabel} {best.ratio.toFixed(2)}:1
                  </code>
                  <span className={`badge ${badgeClass}`}>{grade}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Export Console */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Export Tokens</h2>
          <div className="toolbar">
            {EXPORT_FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`btn btn-sm${exportFormat === f.id ? ' btn-active' : ''}`}
                onClick={() => setExportFormat(f.id)}
              >
                {f.label}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void copyText(exportOutput, `${exportFormat.toUpperCase()} export`, 'exp')}
            >
              {copiedKey === 'exp' ? <Check size={13} /> : <Copy size={13} />}
              Copy
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={handleDownload}>
              <Download size={13} />
              Download
            </button>
          </div>
        </div>
        <textarea className="export-code" readOnly value={exportOutput} />
        <p className="embed-note" style={{ marginTop: 8, marginBottom: 0 }}>
          Built for integration: <code>src/core/</code> is framework-free and{' '}
          <code>src/components/PalettePanel.tsx</code> is isolated for embedding in apps like{' '}
          <strong>ditherkrab</strong> (with native <code>.gpl</code> and <code>.hex</code> exports).
        </p>
      </section>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

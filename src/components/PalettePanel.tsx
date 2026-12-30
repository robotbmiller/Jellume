import { Lock, Unlock, Copy, Trash2 } from 'lucide-react';
import type { Swatch } from '../core/types';
import { getBestTextColor, getGamutStatus, swatchToCss } from '../core/engine';

export interface PalettePanelProps {
  swatches: Swatch[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  onToggleLock?: (id: string) => void;
  onRemove?: (id: string) => void;
  onCopyHex?: (hex: string) => void;
  compact?: boolean;
}

/**
 * Reusable, integration-ready palette swatch panel.
 * Designed so host apps (e.g. ditherkrab) can drop it in with minimal props.
 */
export function PalettePanel({
  swatches,
  selectedId,
  onSelect,
  onToggleLock,
  onRemove,
  onCopyHex,
  compact = false,
}: PalettePanelProps) {
  return (
    <div
      className="swatch-grid"
      style={
        compact
          ? { gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8 }
          : undefined
      }
    >
      {swatches.map((swatch) => {
        const isSelected = swatch.id === selectedId;
        const ink = getBestTextColor(swatch.hex);
        const gamut = getGamutStatus(swatch.oklch);
        const cssBg = swatchToCss(swatch);

        return (
          <div
            key={swatch.id}
            className={`swatch-card${isSelected ? ' selected' : ''}`}
            onClick={() => onSelect?.(swatch.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect?.(swatch.id);
              }
            }}
          >
            <div
              className="swatch-color"
              style={{
                background: swatch.hex,
                backgroundColor: cssBg,
                color: ink,
                height: compact ? 62 : 88,
                boxShadow: `inset 0 -18px 28px rgba(0,0,0,0.14)`,
              }}
            >
              <button
                type="button"
                className="swatch-pill"
                aria-label={swatch.locked ? 'Unlock swatch' : 'Lock swatch'}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLock?.(swatch.id);
                }}
                style={{ color: ink, background: 'rgba(128,128,128,0.22)' }}
              >
                {swatch.locked ? <Lock size={13} /> : <Unlock size={13} />}
              </button>

              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="swatch-pill"
                  aria-label="Copy hex"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCopyHex?.(swatch.hex);
                  }}
                  style={{ color: ink, background: 'rgba(128,128,128,0.22)' }}
                >
                  <Copy size={13} />
                </button>
                {onRemove && swatches.length > 2 && (
                  <button
                    type="button"
                    className="swatch-pill"
                    aria-label="Remove swatch"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemove(swatch.id);
                    }}
                    style={{ color: ink, background: 'rgba(128,128,128,0.22)' }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>
            <div className="swatch-meta">
              <div className="swatch-meta-row">
                <div className="swatch-name">{swatch.name}</div>
                {gamut !== 'srgb' && (
                  <span
                    className={`gamut-tag ${gamut === 'p3' ? 'gamut-p3' : 'gamut-out'}`}
                    title={
                      gamut === 'p3'
                        ? 'Exceeds sRGB — Display P3 wide gamut'
                        : 'Exceeds Display P3 gamut'
                    }
                  >
                    {gamut === 'p3' ? 'P3' : 'P3+'}
                  </span>
                )}
              </div>
              <div className="swatch-hex">{swatch.hex}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

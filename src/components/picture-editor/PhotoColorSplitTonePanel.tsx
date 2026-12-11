import { Maximize2, Palette } from 'lucide-react';
import type { PhotoDevelopSettings } from '../../utils/photoEditorEngine';
import {
  PHOTO_DELIVERY_SIZE_PRESETS,
  PHOTO_SPLIT_TONE_PRESETS,
} from '../../utils/studioEverySectionPro';

export interface PhotoColorSplitTonePanelProps {
  settings: PhotoDevelopSettings;
  onApplyPatch: (patch: Partial<PhotoDevelopSettings>, label: string) => void;
}

export function PhotoColorSplitTonePanel({
  settings,
  onApplyPatch,
}: PhotoColorSplitTonePanelProps) {
  return (
    <div
      data-testid="photo-split-tone-panel"
      className="pt-3 border-t border-[var(--studio-border)] space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
            Color Harmony &amp; Split-Tone Recipes
          </h3>
        </div>
        <span className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
          {PHOTO_SPLIT_TONE_PRESETS.length} looks
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {PHOTO_SPLIT_TONE_PRESETS.map((preset) => {
          const isActive =
            preset.id !== 'neutral-color-reset' &&
            settings.shadowTintHex.toLowerCase() === preset.shadowSwatch.toLowerCase() &&
            settings.highlightTintHex.toLowerCase() === preset.highlightSwatch.toLowerCase() &&
            settings.shadowTintAmount > 0;

          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`photo-split-tone-${preset.id}`}
              onClick={() => onApplyPatch(preset.patch, `Color Harmony: ${preset.name}`)}
              className={`p-2 rounded-[4px] border text-left transition-colors ${
                isActive
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:border-[var(--studio-border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-semibold truncate">{preset.name}</span>
                <span
                  aria-hidden="true"
                  className="inline-flex items-center shrink-0 rounded-[2px] overflow-hidden border border-black/30"
                >
                  <span
                    className="w-2.5 h-2.5 block"
                    style={{ backgroundColor: preset.shadowSwatch }}
                  />
                  <span
                    className="w-2.5 h-2.5 block"
                    style={{ backgroundColor: preset.highlightSwatch }}
                  />
                </span>
              </div>
              <div className="text-[10px] text-[var(--studio-ink-muted)] truncate mt-0.5">
                {preset.subtitle}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface PhotoDeliverySizesPanelProps {
  currentWidth: number;
  currentHeight: number;
  onApplyTargetSize: (width: number, height: number, label: string) => void;
}

export function PhotoDeliverySizesPanel({
  currentWidth,
  currentHeight,
  onApplyTargetSize,
}: PhotoDeliverySizesPanelProps) {
  return (
    <div
      data-testid="photo-delivery-sizes-panel"
      className="pt-3 border-t border-[var(--studio-border)] space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5">
          <Maximize2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
            1-Click Delivery Dimensions
          </h3>
        </div>
        <span className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
          Now {currentWidth}×{currentHeight}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-1.5">
        {PHOTO_DELIVERY_SIZE_PRESETS.map((preset) => {
          const isCurrent =
            currentWidth === preset.width && currentHeight === preset.height;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`photo-delivery-size-${preset.id}`}
              onClick={() =>
                onApplyTargetSize(preset.width, preset.height, preset.label)
              }
              className={`px-2.5 py-1.5 rounded-[4px] border flex items-center justify-between gap-2 text-left transition-colors ${
                isCurrent
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold truncate">{preset.label}</div>
                <div className="text-[10px] text-[var(--studio-ink-muted)] truncate">
                  {preset.category} · {preset.note}
                </div>
              </div>
              <span className="text-[10.5px] font-mono tabular-nums text-[var(--studio-ink)] whitespace-nowrap shrink-0">
                {preset.width}×{preset.height}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

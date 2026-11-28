import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Minus,
  Pencil,
  Plus,
  Trash2,
  Type,
} from 'lucide-react';
import {
  PHOTOSHOP_FONT_FAMILIES,
  type CanvasAnchor9,
  type PhotoTextLayer,
} from '../utils/photoEditorEngine';
import {
  resolveTextPositionAnchor,
  TEXT_ANCHOR_POSITIONS,
  TEXT_OVERLAY_COLOR_SWATCHES,
  TEXT_OVERLAY_STYLE_PRESETS,
  type TextStylePresetId,
} from '../utils/pictureTextOverlay';

interface PictureTextOptionsBarProps {
  activeTextLayer: PhotoTextLayer | null;
  onAddNewText: () => void;
  onUpdateTextLayer: (id: string, patch: Partial<PhotoTextLayer>, commit?: boolean) => void;
  onApplyStylePreset: (id: string, presetId: TextStylePresetId) => void;
  onStartInlineEdit: (id: string) => void;
  onDeleteTextLayer: (id: string) => void;
}

export const PictureTextOptionsBar: React.FC<PictureTextOptionsBarProps> = ({
  activeTextLayer,
  onAddNewText,
  onUpdateTextLayer,
  onApplyStylePreset,
  onStartInlineEdit,
  onDeleteTextLayer,
}) => {
  if (!activeTextLayer) {
    return (
      <div
        data-testid="picture-text-options-bar"
        className="px-3 py-1.5 border-b border-[var(--studio-border)] bg-[var(--studio-bg)]/75 flex items-center justify-between gap-2 text-[11px] shrink-0"
      >
        <div className="flex items-center gap-2 text-[var(--studio-ink-secondary)]">
          <Type className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
          <span>Click anywhere on the image canvas to place text, or add centered text now.</span>
        </div>
        <button
          type="button"
          data-testid="picture-text-bar-add-btn"
          onClick={onAddNewText}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] bg-[var(--studio-accent)] text-white text-[11px] font-medium hover:brightness-110 transition-all shrink-0"
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
          <span>New Text Overlay</span>
        </button>
      </div>
    );
  }

  const isBold = activeTextLayer.fontWeight >= 700;

  return (
    <div
      data-testid="picture-text-options-bar"
      className="px-3 py-1.5 border-b border-[var(--studio-border)] bg-[var(--studio-bg)]/85 flex items-center gap-2 flex-wrap text-[11px] shrink-0"
    >
      {/* Edit on Canvas + Add New */}
      <div className="flex items-center gap-1 pr-2 border-r border-[var(--studio-border)]">
        <button
          type="button"
          data-testid="text-bar-edit-inline-btn"
          onClick={() => onStartInlineEdit(activeTextLayer.id)}
          title="Edit text directly on canvas (or double-click text)"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[var(--studio-accent)]/18 border border-[var(--studio-accent)]/50 text-[var(--studio-ink)] font-medium hover:bg-[var(--studio-accent)]/28 transition-colors"
        >
          <Pencil className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>Edit Text</span>
        </button>
        <button
          type="button"
          data-testid="text-bar-add-another-btn"
          onClick={onAddNewText}
          title="Add another text overlay"
          aria-label="Add another text overlay"
          className="p-1 rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Font Family */}
      <select
        aria-label="Text overlay font family"
        data-testid="text-bar-font-select"
        value={activeTextLayer.fontFamily}
        onChange={(e) =>
          onUpdateTextLayer(activeTextLayer.id, { fontFamily: e.target.value }, true)
        }
        className="px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)] max-w-[148px]"
      >
        {PHOTOSHOP_FONT_FAMILIES.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label}
          </option>
        ))}
      </select>

      {/* Font Size Stepper */}
      <div className="inline-flex items-center rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-elevated)] overflow-hidden">
        <button
          type="button"
          aria-label="Decrease font size"
          data-testid="text-bar-size-dec"
          onClick={() =>
            onUpdateTextLayer(
              activeTextLayer.id,
              { fontSizePx: Math.max(14, activeTextLayer.fontSizePx - 6) },
              true
            )
          }
          className="px-1.5 py-1 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
        >
          <Minus className="w-3 h-3" aria-hidden="true" />
        </button>
        <span
          data-testid="text-bar-size-value"
          className="px-1.5 font-mono text-[10.5px] tabular-nums text-[var(--studio-ink)] min-w-[36px] text-center"
        >
          {activeTextLayer.fontSizePx}px
        </span>
        <button
          type="button"
          aria-label="Increase font size"
          data-testid="text-bar-size-inc"
          onClick={() =>
            onUpdateTextLayer(
              activeTextLayer.id,
              { fontSizePx: Math.min(240, activeTextLayer.fontSizePx + 6) },
              true
            )
          }
          className="px-1.5 py-1 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>

      {/* Bold / Italic */}
      <div className="inline-flex items-center rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-elevated)] overflow-hidden">
        <button
          type="button"
          aria-label="Toggle bold text"
          aria-pressed={isBold}
          data-testid="text-bar-bold-btn"
          onClick={() =>
            onUpdateTextLayer(
              activeTextLayer.id,
              { fontWeight: isBold ? 400 : 800 },
              true
            )
          }
          className={`p-1 transition-colors ${
            isBold
              ? 'bg-[var(--studio-accent)] text-white'
              : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
          }`}
        >
          <Bold className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Toggle italic text"
          aria-pressed={activeTextLayer.italic}
          data-testid="text-bar-italic-btn"
          onClick={() =>
            onUpdateTextLayer(
              activeTextLayer.id,
              { italic: !activeTextLayer.italic },
              true
            )
          }
          className={`p-1 border-l border-[var(--studio-border)] transition-colors ${
            activeTextLayer.italic
              ? 'bg-[var(--studio-accent)] text-white'
              : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
          }`}
        >
          <Italic className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Color Swatches + Custom Color Picker */}
      <div className="inline-flex items-center gap-1 pl-2 border-l border-[var(--studio-border)]">
        {TEXT_OVERLAY_COLOR_SWATCHES.map((swatch) => {
          const selected = activeTextLayer.color.toLowerCase() === swatch.hex.toLowerCase();
          return (
            <button
              key={swatch.id}
              type="button"
              aria-label={`Text color ${swatch.label}`}
              title={swatch.label}
              data-testid={`text-bar-swatch-${swatch.id}`}
              onClick={() => onUpdateTextLayer(activeTextLayer.id, { color: swatch.hex }, true)}
              className={`w-4 h-4 rounded-full border transition-transform ${
                selected
                  ? 'scale-115 border-[var(--studio-accent)] ring-1 ring-[var(--studio-accent)]'
                  : 'border-white/25 hover:scale-110'
              }`}
              style={{ backgroundColor: swatch.hex }}
            />
          );
        })}
        <label
          title="Custom text color"
          className="ml-0.5 inline-flex items-center justify-center w-5 h-5 rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-elevated)] cursor-pointer overflow-hidden"
        >
          <input
            type="color"
            aria-label="Custom text overlay color"
            data-testid="text-bar-color-picker"
            value={activeTextLayer.color}
            onChange={(e) => onUpdateTextLayer(activeTextLayer.id, { color: e.target.value })}
            className="w-6 h-6 -m-1 bg-transparent cursor-pointer"
          />
        </label>
      </div>

      {/* Alignment */}
      <div className="inline-flex items-center rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-elevated)] overflow-hidden">
        {(
          [
            { id: 'left', icon: AlignLeft, label: 'Align text left' },
            { id: 'center', icon: AlignCenter, label: 'Align text center' },
            { id: 'right', icon: AlignRight, label: 'Align text right' },
          ] as const
        ).map((item, idx) => {
          const Icon = item.icon;
          const active = activeTextLayer.align === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-pressed={active}
              data-testid={`text-bar-align-${item.id}`}
              onClick={() => onUpdateTextLayer(activeTextLayer.id, { align: item.id }, true)}
              className={`p-1 ${idx > 0 ? 'border-l border-[var(--studio-border)]' : ''} ${
                active
                  ? 'bg-[var(--studio-accent)] text-white'
                  : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          );
        })}
      </div>

      {/* 9-Point Position Grid */}
      <div
        role="group"
        aria-label="Quick text position on canvas"
        className="inline-flex items-center gap-1.5 pl-2 border-l border-[var(--studio-border)]"
      >
        <span className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)] hidden xl:inline">
          Pos
        </span>
        <div className="grid grid-cols-3 gap-[2px] p-[2px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)]">
          {TEXT_ANCHOR_POSITIONS.map((anchor) => {
            const isNear =
              Math.abs(activeTextLayer.xNorm - anchor.xNorm) < 0.06 &&
              Math.abs(activeTextLayer.yNorm - anchor.yNorm) < 0.06;
            return (
              <button
                key={anchor.id}
                type="button"
                title={`Position: ${anchor.label}`}
                aria-label={`Position text ${anchor.label}`}
                data-testid={`text-bar-anchor-${anchor.id}`}
                onClick={() => {
                  const pos = resolveTextPositionAnchor(anchor.id as CanvasAnchor9);
                  onUpdateTextLayer(activeTextLayer.id, pos, true);
                }}
                className={`w-2.5 h-2.5 rounded-[1px] transition-colors ${
                  isNear
                    ? 'bg-[var(--studio-accent)]'
                    : 'bg-[var(--studio-ink-muted)]/35 hover:bg-[var(--studio-ink)]/75'
                }`}
              />
            );
          })}
        </div>
        <span className="font-mono text-[10px] tabular-nums text-[var(--studio-ink-muted)] hidden 2xl:inline">
          {Math.round(activeTextLayer.xNorm * 100)}%,{Math.round(activeTextLayer.yNorm * 100)}%
        </span>
      </div>

      {/* Quick Style Preset Selector */}
      <select
        aria-label="Apply text style preset"
        data-testid="text-bar-style-preset"
        value=""
        onChange={(e) => {
          const val = e.target.value as TextStylePresetId;
          if (val) onApplyStylePreset(activeTextLayer.id, val);
        }}
        className="px-2 py-1 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)]"
      >
        <option value="">Style Presets…</option>
        {TEXT_OVERLAY_STYLE_PRESETS.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.label}
          </option>
        ))}
      </select>

      {/* Delete Selected Text */}
      <button
        type="button"
        aria-label="Delete selected text overlay"
        data-testid="text-bar-delete-btn"
        title="Delete selected text layer"
        onClick={() => onDeleteTextLayer(activeTextLayer.id)}
        className="ml-auto p-1 rounded-[3px] text-[var(--studio-ink-muted)] hover:text-red-400 hover:bg-red-500/10 transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};

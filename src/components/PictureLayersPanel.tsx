import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Lock,
  Plus,
  Shapes,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import {
  PHOTOSHOP_BLEND_MODES,
  PHOTOSHOP_FONT_FAMILIES,
  type PhotoBlendMode,
  type PhotoHistoryStack,
  type PhotoShapeKind,
  type PhotoShapeLayer,
  type PhotoTextLayer,
} from '../utils/photoEditorEngine';

export interface PictureLayersPanelProps {
  photoName: string;
  width: number;
  height: number;
  textLayers: PhotoTextLayer[];
  shapeLayers: PhotoShapeLayer[];
  selectedLayerRef: { kind: 'text' | 'shape'; id: string } | null;
  history: PhotoHistoryStack<unknown>;
  onSelectLayer: (ref: { kind: 'text' | 'shape'; id: string } | null) => void;
  onAddTextLayer: () => void;
  onAddShapeLayer: (shape: PhotoShapeKind) => void;
  onUpdateTextLayer: (id: string, patch: Partial<PhotoTextLayer>, commitHistory?: boolean) => void;
  onUpdateShapeLayer: (id: string, patch: Partial<PhotoShapeLayer>, commitHistory?: boolean) => void;
  onDuplicateLayer: (kind: 'text' | 'shape', id: string) => void;
  onDeleteLayer: (kind: 'text' | 'shape', id: string) => void;
  onMoveLayer: (kind: 'text' | 'shape', id: string, dir: -1 | 1) => void;
  onJumpToHistoryIndex: (index: number) => void;
}

export function PictureLayersPanel({
  photoName,
  width,
  height,
  textLayers,
  shapeLayers,
  selectedLayerRef,
  history,
  onSelectLayer,
  onAddTextLayer,
  onAddShapeLayer,
  onUpdateTextLayer,
  onUpdateShapeLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayer,
  onJumpToHistoryIndex,
}: PictureLayersPanelProps) {
  const activeText =
    selectedLayerRef?.kind === 'text'
      ? textLayers.find((l) => l.id === selectedLayerRef.id) ?? null
      : null;
  const activeShape =
    selectedLayerRef?.kind === 'shape'
      ? shapeLayers.find((l) => l.id === selectedLayerRef.id) ?? null
      : null;

  return (
    <div className="space-y-4">
      {/* Add Layer Action Strip */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
            Layers ({textLayers.length + shapeLayers.length + 1})
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="layers-add-text-btn"
              onClick={onAddTextLayer}
              className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap"
            >
              <Type className="w-3 h-3" />
              <span>+ Text</span>
            </button>
            <button
              type="button"
              data-testid="layers-add-shape-btn"
              onClick={() => onAddShapeLayer('rect')}
              className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              <Shapes className="w-3 h-3 text-[var(--studio-accent-strong)]" />
              <span>+ Shape</span>
            </button>
          </div>
        </div>

        {/* Quick Shape Kind Pills */}
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'rect', label: 'Box' },
              { id: 'ellipse', label: 'Circle' },
              { id: 'line', label: 'Line' },
              { id: 'arrow', label: 'Arrow' },
            ] as Array<{ id: PhotoShapeKind; label: string }>
          ).map((sp) => (
            <button
              key={sp.id}
              type="button"
              onClick={() => onAddShapeLayer(sp.id)}
              className="py-1 text-[10px] rounded-[3px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] inline-flex items-center justify-center gap-0.5 transition-colors"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>{sp.label}</span>
            </button>
          ))}
        </div>

        {/* Layer Stack List (Top -> Bottom render order) */}
        <div
          data-testid="picture-layers-list"
          className="space-y-1 max-h-48 overflow-y-auto studio-scroll pr-0.5"
        >
          {/* Text Layers (rendered topmost) */}
          {[...textLayers].reverse().map((layer) => {
            const selected =
              selectedLayerRef?.kind === 'text' && selectedLayerRef.id === layer.id;
            return (
              <div
                key={layer.id}
                className={`px-2 py-1.5 rounded-[3px] border flex items-center gap-1.5 transition-colors ${
                  selected
                    ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)]'
                    : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                }`}
              >
                <button
                  type="button"
                  aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                  onClick={() => onUpdateTextLayer(layer.id, { visible: !layer.visible }, true)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                >
                  {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectLayer({ kind: 'text', id: layer.id })}
                  className="flex-1 min-w-0 text-left flex items-center gap-1.5"
                >
                  <Type className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" />
                  <span className="text-[11px] font-medium text-[var(--studio-ink)] truncate">
                    {layer.text.trim() || layer.name}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                  onClick={() => onUpdateTextLayer(layer.id, { locked: !layer.locked }, true)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                >
                  {layer.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 opacity-50" />}
                </button>
                <button
                  type="button"
                  aria-label={`Move ${layer.name} up`}
                  onClick={() => onMoveLayer('text', layer.id, 1)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${layer.name} down`}
                  onClick={() => onMoveLayer('text', layer.id, -1)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Duplicate ${layer.name}`}
                  onClick={() => onDuplicateLayer('text', layer.id)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${layer.name}`}
                  onClick={() => onDeleteLayer('text', layer.id)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-red-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {/* Shape Layers */}
          {[...shapeLayers].reverse().map((layer) => {
            const selected =
              selectedLayerRef?.kind === 'shape' && selectedLayerRef.id === layer.id;
            return (
              <div
                key={layer.id}
                className={`px-2 py-1.5 rounded-[3px] border flex items-center gap-1.5 transition-colors ${
                  selected
                    ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)]'
                    : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                }`}
              >
                <button
                  type="button"
                  aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                  onClick={() => onUpdateShapeLayer(layer.id, { visible: !layer.visible }, true)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                >
                  {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectLayer({ kind: 'shape', id: layer.id })}
                  className="flex-1 min-w-0 text-left flex items-center gap-1.5"
                >
                  <Shapes className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-[11px] font-medium text-[var(--studio-ink)] truncate">
                    {layer.name}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                  onClick={() => onUpdateShapeLayer(layer.id, { locked: !layer.locked }, true)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                >
                  {layer.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 opacity-50" />}
                </button>
                <button
                  type="button"
                  aria-label={`Duplicate ${layer.name}`}
                  onClick={() => onDuplicateLayer('shape', layer.id)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${layer.name}`}
                  onClick={() => onDeleteLayer('shape', layer.id)}
                  className="p-0.5 text-[var(--studio-ink-muted)] hover:text-red-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          {/* Base Background Image Layer */}
          <div
            className={`px-2 py-1.5 rounded-[3px] border flex items-center gap-2 ${
              selectedLayerRef === null
                ? 'bg-[var(--studio-bg)] border-[var(--studio-border-strong)]'
                : 'bg-[var(--studio-bg)]/50 border-[var(--studio-border)]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" />
            <button
              type="button"
              onClick={() => onSelectLayer(null)}
              className="flex-1 min-w-0 text-left"
            >
              <div className="text-[11px] font-medium text-[var(--studio-ink)] truncate">
                Background · {photoName}
              </div>
              <div className="text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                {width} × {height} px
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Selected Text Layer Inspector */}
      {activeText && (
        <div
          data-testid="active-text-layer-inspector"
          className="p-3 rounded-[4px] bg-[var(--studio-bg)]/75 border border-[var(--studio-accent)]/40 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
              Text Properties
            </h4>
            <span className="text-[10px] text-[var(--studio-ink-muted)]">
              Drag on canvas to move
            </span>
          </div>

          <textarea
            aria-label="Text layer content"
            data-testid="active-text-layer-input"
            rows={2}
            value={activeText.text}
            onChange={(e) => onUpdateTextLayer(activeText.id, { text: e.target.value })}
            className="w-full px-2.5 py-1.5 text-[12px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)] resize-none"
          />

          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1 text-[10px]">
              <span className="text-[var(--studio-ink-muted)]">Font Family</span>
              <select
                aria-label="Text font family"
                value={activeText.fontFamily}
                onChange={(e) => onUpdateTextLayer(activeText.id, { fontFamily: e.target.value }, true)}
                className="w-full px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              >
                {PHOTOSHOP_FONT_FAMILIES.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-[10px]">
              <span className="text-[var(--studio-ink-muted)]">Blend Mode</span>
              <select
                aria-label="Text blend mode"
                value={activeText.blendMode}
                onChange={(e) =>
                  onUpdateTextLayer(activeText.id, { blendMode: e.target.value as PhotoBlendMode }, true)
                }
                className="w-full px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              >
                {PHOTOSHOP_BLEND_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <label className="space-y-1 text-[10px]">
              <span className="text-[var(--studio-ink-muted)]">Weight</span>
              <select
                aria-label="Text font weight"
                value={activeText.fontWeight}
                onChange={(e) =>
                  onUpdateTextLayer(
                    activeText.id,
                    { fontWeight: Number(e.target.value) as PhotoTextLayer['fontWeight'] },
                    true
                  )
                }
                className="w-full px-1.5 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              >
                <option value={400}>Regular</option>
                <option value={600}>SemiBold</option>
                <option value={700}>Bold</option>
                <option value={800}>ExtraBold</option>
                <option value={900}>Black</option>
              </select>
            </label>

            <label className="space-y-1 text-[10px]">
              <span className="text-[var(--studio-ink-muted)]">Align</span>
              <select
                aria-label="Text alignment"
                value={activeText.align}
                onChange={(e) =>
                  onUpdateTextLayer(
                    activeText.id,
                    { align: e.target.value as PhotoTextLayer['align'] },
                    true
                  )
                }
                className="w-full px-1.5 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </label>

            <div className="flex flex-col justify-end">
              <button
                type="button"
                onClick={() => onUpdateTextLayer(activeText.id, { italic: !activeText.italic }, true)}
                className={`py-1 text-[11px] italic font-serif rounded-[3px] border transition-colors ${
                  activeText.italic
                    ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                    : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                }`}
              >
                Italic
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[10.5px]">
            <label className="flex items-center justify-between gap-1 bg-[var(--studio-elevated)] px-2 py-1 rounded-[3px] border border-[var(--studio-border)]">
              <span className="text-[var(--studio-ink-muted)]">Fill</span>
              <input
                type="color"
                aria-label="Text fill color"
                value={activeText.color}
                onChange={(e) => onUpdateTextLayer(activeText.id, { color: e.target.value })}
                className="w-5 h-4 bg-transparent cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-1 bg-[var(--studio-elevated)] px-2 py-1 rounded-[3px] border border-[var(--studio-border)]">
              <span className="text-[var(--studio-ink-muted)]">Stroke</span>
              <input
                type="color"
                aria-label="Text stroke color"
                value={activeText.strokeColor}
                onChange={(e) => onUpdateTextLayer(activeText.id, { strokeColor: e.target.value })}
                className="w-5 h-4 bg-transparent cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-1 bg-[var(--studio-elevated)] px-2 py-1 rounded-[3px] border border-[var(--studio-border)]">
              <span className="text-[var(--studio-ink-muted)]">Box</span>
              <input
                type="checkbox"
                aria-label="Enable text background box"
                checked={activeText.bgEnabled}
                onChange={(e) => onUpdateTextLayer(activeText.id, { bgEnabled: e.target.checked }, true)}
              />
            </label>
          </div>

          {/* Sliders */}
          <div className="space-y-2 text-[10.5px]">
            <div>
              <div className="flex justify-between">
                <span className="text-[var(--studio-ink-secondary)]">Font Size</span>
                <span className="font-mono tabular-nums">{Math.round(activeText.fontSizePx)} px</span>
              </div>
              <input
                type="range"
                aria-label="Text font size"
                min={18}
                max={260}
                value={activeText.fontSizePx}
                onChange={(e) => onUpdateTextLayer(activeText.id, { fontSizePx: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div>
              <div className="flex justify-between">
                <span className="text-[var(--studio-ink-secondary)]">Stroke Outline</span>
                <span className="font-mono tabular-nums">{activeText.strokeWidth} px</span>
              </div>
              <input
                type="range"
                aria-label="Text stroke width"
                min={0}
                max={16}
                value={activeText.strokeWidth}
                onChange={(e) => onUpdateTextLayer(activeText.id, { strokeWidth: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div>
              <div className="flex justify-between">
                <span className="text-[var(--studio-ink-secondary)]">Drop Shadow</span>
                <span className="font-mono tabular-nums">{activeText.shadowBlur} px</span>
              </div>
              <input
                type="range"
                aria-label="Text shadow blur"
                min={0}
                max={40}
                value={activeText.shadowBlur}
                onChange={(e) => onUpdateTextLayer(activeText.id, { shadowBlur: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div>
              <div className="flex justify-between">
                <span className="text-[var(--studio-ink-secondary)]">Tracking / Spacing</span>
                <span className="font-mono tabular-nums">{activeText.letterSpacing} px</span>
              </div>
              <input
                type="range"
                aria-label="Text letter spacing"
                min={-4}
                max={24}
                value={activeText.letterSpacing}
                onChange={(e) => onUpdateTextLayer(activeText.id, { letterSpacing: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between">
                  <span className="text-[var(--studio-ink-secondary)]">Rotation</span>
                  <span className="font-mono tabular-nums">{activeText.rotationDeg}°</span>
                </div>
                <input
                  type="range"
                  aria-label="Text rotation degrees"
                  min={-180}
                  max={180}
                  value={activeText.rotationDeg}
                  onChange={(e) => onUpdateTextLayer(activeText.id, { rotationDeg: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between">
                  <span className="text-[var(--studio-ink-secondary)]">Opacity</span>
                  <span className="font-mono tabular-nums">{Math.round(activeText.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Text opacity"
                  min={10}
                  max={100}
                  value={Math.round(activeText.opacity * 100)}
                  onChange={(e) =>
                    onUpdateTextLayer(activeText.id, { opacity: Number(e.target.value) / 100 })
                  }
                  className="w-full"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Selected Shape Layer Inspector */}
      {activeShape && (
        <div
          data-testid="active-shape-layer-inspector"
          className="p-3 rounded-[4px] bg-[var(--studio-bg)]/75 border border-emerald-500/40 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
              Shape Properties
            </h4>
            <span className="text-[10px] text-[var(--studio-ink-muted)]">
              Drag on canvas to move
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1 text-[10px]">
              <span className="text-[var(--studio-ink-muted)]">Shape Type</span>
              <select
                aria-label="Shape kind"
                value={activeShape.shape}
                onChange={(e) =>
                  onUpdateShapeLayer(activeShape.id, { shape: e.target.value as PhotoShapeKind }, true)
                }
                className="w-full px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              >
                <option value="rect">Rectangle</option>
                <option value="ellipse">Ellipse / Circle</option>
                <option value="line">Line</option>
                <option value="arrow">Arrow Callout</option>
              </select>
            </label>
            <label className="space-y-1 text-[10px]">
              <span className="text-[var(--studio-ink-muted)]">Blend Mode</span>
              <select
                aria-label="Shape blend mode"
                value={activeShape.blendMode}
                onChange={(e) =>
                  onUpdateShapeLayer(activeShape.id, { blendMode: e.target.value as PhotoBlendMode }, true)
                }
                className="w-full px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              >
                {PHOTOSHOP_BLEND_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10.5px]">
            <label className="flex items-center justify-between bg-[var(--studio-elevated)] px-2 py-1 rounded-[3px] border border-[var(--studio-border)]">
              <span className="text-[var(--studio-ink-muted)]">Fill</span>
              <input
                type="color"
                aria-label="Shape fill color"
                value={activeShape.fillColor}
                onChange={(e) => onUpdateShapeLayer(activeShape.id, { fillColor: e.target.value })}
                className="w-5 h-4 bg-transparent cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between bg-[var(--studio-elevated)] px-2 py-1 rounded-[3px] border border-[var(--studio-border)]">
              <span className="text-[var(--studio-ink-muted)]">Stroke</span>
              <input
                type="color"
                aria-label="Shape stroke color"
                value={activeShape.strokeColor}
                onChange={(e) => onUpdateShapeLayer(activeShape.id, { strokeColor: e.target.value })}
                className="w-5 h-4 bg-transparent cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-2 text-[10.5px]">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between">
                  <span className="text-[var(--studio-ink-secondary)]">Width</span>
                  <span className="font-mono tabular-nums">{Math.round(activeShape.widthNorm * 100)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Shape width"
                  min={4}
                  max={95}
                  value={Math.round(activeShape.widthNorm * 100)}
                  onChange={(e) =>
                    onUpdateShapeLayer(activeShape.id, { widthNorm: Number(e.target.value) / 100 })
                  }
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between">
                  <span className="text-[var(--studio-ink-secondary)]">Height</span>
                  <span className="font-mono tabular-nums">{Math.round(activeShape.heightNorm * 100)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Shape height"
                  min={4}
                  max={95}
                  value={Math.round(activeShape.heightNorm * 100)}
                  onChange={(e) =>
                    onUpdateShapeLayer(activeShape.id, { heightNorm: Number(e.target.value) / 100 })
                  }
                  className="w-full"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between">
                  <span className="text-[var(--studio-ink-secondary)]">Fill Opacity</span>
                  <span className="font-mono tabular-nums">{Math.round(activeShape.fillOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Shape fill opacity"
                  min={0}
                  max={100}
                  value={Math.round(activeShape.fillOpacity * 100)}
                  onChange={(e) =>
                    onUpdateShapeLayer(activeShape.id, { fillOpacity: Number(e.target.value) / 100 })
                  }
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between">
                  <span className="text-[var(--studio-ink-secondary)]">Stroke px</span>
                  <span className="font-mono tabular-nums">{activeShape.strokeWidth}</span>
                </div>
                <input
                  type="range"
                  aria-label="Shape stroke width"
                  min={0}
                  max={24}
                  value={activeShape.strokeWidth}
                  onChange={(e) =>
                    onUpdateShapeLayer(activeShape.id, { strokeWidth: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Photoshop History Panel */}
      <div className="pt-3 border-t border-[var(--studio-border)] space-y-1.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold text-[var(--studio-ink)] inline-flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
            <span>History ({history.entries.length})</span>
          </h3>
          <span className="text-[9.5px] font-mono text-[var(--studio-ink-muted)]">
            Ctrl+Z / Ctrl+Shift+Z
          </span>
        </div>
        <div className="space-y-0.5 max-h-32 overflow-y-auto studio-scroll pr-0.5">
          {history.entries.map((entry, idx) => {
            const isCurrent = idx === history.index;
            const isFuture = idx > history.index;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onJumpToHistoryIndex(idx)}
                className={`w-full px-2 py-1 text-left text-[10.5px] rounded-[2px] flex items-center justify-between transition-colors ${
                  isCurrent
                    ? 'bg-[var(--studio-accent)]/25 text-[var(--studio-ink)] font-semibold'
                    : isFuture
                      ? 'text-[var(--studio-ink-muted)]/55 hover:bg-[var(--studio-hover)]'
                      : 'text-[var(--studio-ink-secondary)] hover:bg-[var(--studio-hover)]'
                }`}
              >
                <span className="truncate">{entry.label}</span>
                <span className="font-mono text-[9.5px] opacity-65">#{idx + 1}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

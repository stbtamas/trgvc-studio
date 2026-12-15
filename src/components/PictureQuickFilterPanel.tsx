import React, { useState } from 'react';
import { GripVertical, RotateCcw, Sparkles } from 'lucide-react';
import {
  filterQuickPresetsByCategory,
  QUICK_FILTER_CATEGORIES,
  QUICK_FILTER_DRAG_MIME,
  serializeQuickFilterDragPayload,
  type QuickFilterCategoryId,
  type QuickFilterPreset,
} from '../utils/quickFilterPresets';

export interface PictureQuickFilterPanelProps {
  thumbnailUrl: string;
  activePresetId: string | null;
  presetStrength: number;
  hasActiveFilter: boolean;
  onApplyFilter: (presetId: string) => void;
  onChangeStrength: (strengthPct: number) => void;
  onResetFilter: () => void;
  onDragFilterStart: (preset: QuickFilterPreset) => void;
  onDragFilterEnd: () => void;
  heightPx?: number;
}

export function PictureQuickFilterPanel({
  thumbnailUrl,
  activePresetId,
  presetStrength,
  hasActiveFilter,
  onApplyFilter,
  onChangeStrength,
  onResetFilter,
  onDragFilterStart,
  onDragFilterEnd,
  heightPx,
}: PictureQuickFilterPanelProps) {
  const [activeCategory, setActiveCategory] = useState<QuickFilterCategoryId>('all');
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const visiblePresets = filterQuickPresetsByCategory(activeCategory);

  const handleDragStart = (
    e: React.DragEvent<HTMLButtonElement>,
    preset: QuickFilterPreset
  ) => {
    const payload = serializeQuickFilterDragPayload(preset.id);
    e.dataTransfer.setData(QUICK_FILTER_DRAG_MIME, payload);
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'copy';
    setDraggingId(preset.id);
    onDragFilterStart(preset);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    onDragFilterEnd();
  };

  return (
    <section
      aria-label="Quick Filter Preset Dock"
      data-testid="picture-quick-filter-panel"
      style={heightPx ? { height: `${heightPx}px` } : undefined}
      className="bg-[var(--studio-panel)] shrink-0 select-none flex flex-col overflow-hidden"
    >
      {/* Compact Header Strip */}
      <div className="px-3 py-1.5 border-b border-[var(--studio-border)]/70 bg-[var(--studio-panel-header)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-semibold text-[var(--studio-ink)] whitespace-nowrap">
            Quick Filters
          </span>
          <span className="hidden lg:inline text-[10px] text-[var(--studio-ink-muted)] truncate">
            Drag onto canvas or click to grade
          </span>
        </div>

        {/* Category Filter Bar */}
        <div
          role="group"
          aria-label="Quick Filter Categories"
          className="flex items-center gap-0.5 bg-[var(--studio-bg)] p-0.5 rounded-md border border-[var(--studio-border)]"
        >
          {QUICK_FILTER_CATEGORIES.map((cat) => {
            const selected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`quick-filter-cat-${cat.id}`}
                aria-pressed={selected}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2 py-0.5 text-[10px] font-medium rounded transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-[var(--studio-accent)] text-white'
                    : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Active Strength & Reset Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {activePresetId && (
            <label className="inline-flex items-center gap-1.5 text-[10px] text-[var(--studio-ink-secondary)]">
              <span className="whitespace-nowrap">Strength</span>
              <input
                type="range"
                aria-label="Quick filter strength"
                data-testid="quick-filter-intensity-slider"
                min={0}
                max={150}
                step={5}
                value={presetStrength}
                onChange={(e) => onChangeStrength(Number(e.target.value))}
                className="w-16"
              />
              <span className="font-mono tabular-nums text-[var(--studio-ink)] w-8 text-right">
                {Math.round(presetStrength)}%
              </span>
            </label>
          )}
          <button
            type="button"
            data-testid="quick-filter-reset-btn"
            disabled={!hasActiveFilter}
            onClick={onResetFilter}
            title="Reset filter grading back to original tone"
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Horizontal Draggable Thumbnail Strip */}
      <div className="flex-1 min-h-0 px-3 py-2 flex items-center gap-2 overflow-x-auto studio-scroll">
        {visiblePresets.map((preset) => {
          const isActive = activePresetId === preset.id;
          const isDragging = draggingId === preset.id;
          const cardHeight = heightPx ? Math.max(52, Math.min(180, heightPx - 50)) : 68;
          const cardWidth = Math.round(cardHeight * 1.6);
          return (
            <button
              key={preset.id}
              type="button"
              draggable
              data-testid={`quick-filter-card-${preset.id}`}
              data-active={isActive ? 'true' : 'false'}
              aria-pressed={isActive}
              aria-label={`Apply or drag ${preset.name} quick filter`}
              title={`${preset.name} — ${preset.subtitle} (Drag onto canvas or click)`}
              onDragStart={(e) => handleDragStart(e, preset)}
              onDragEnd={handleDragEnd}
              onClick={() => onApplyFilter(preset.id)}
              style={{ width: `${cardWidth}px`, height: `${cardHeight}px` }}
              className={`group relative shrink-0 rounded-md overflow-hidden border text-left transition-all cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2F8BFF] ${
                isActive
                  ? 'border-[var(--studio-accent)] ring-1 ring-[#2F8BFF]/60 shadow-[0_0_0_1px_rgba(47,139,255,0.3)]'
                  : 'border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
              } ${isDragging ? 'opacity-50 scale-[0.97]' : 'opacity-100'}`}
            >
              {/* Live Photo Thumbnail Preview with Filter Styling */}
              <img
                src={thumbnailUrl}
                alt=""
                draggable={false}
                className="w-full h-full object-cover pointer-events-none transition-transform duration-200 group-hover:scale-[1.04]"
                style={{ filter: preset.cssPreviewFilter }}
              />
              {preset.tintOverlayCss && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none mix-blend-soft-light"
                  style={{ background: preset.tintOverlayCss }}
                />
              )}

              {/* Subtle Drag Grip Indicator */}
              <span
                aria-hidden="true"
                className="absolute top-1 left-1 p-0.5 rounded bg-black/55 text-white/75 group-hover:text-white transition-colors pointer-events-none"
              >
                <GripVertical className="w-2.5 h-2.5" />
              </span>

              {/* Active Dot Indicator */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--studio-accent)] shadow-[0_0_6px_#2F8BFF] pointer-events-none"
                />
              )}

              {/* Bottom Scrim & Preset Title */}
              <div className="absolute inset-x-0 bottom-0 px-1.5 py-1 bg-gradient-to-t from-black/90 via-black/65 to-transparent pointer-events-none">
                <span className="block text-[10px] font-semibold text-white leading-tight truncate">
                  {preset.name}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

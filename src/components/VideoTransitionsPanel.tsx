import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  GripVertical,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Waves,
} from 'lucide-react';
import type { TimelineClipSlot } from '../utils/videoEditorPro200';
import {
  clampTransitionDurationSec,
  formatTransitionDurationWithFrames,
  TRANSITION_DURATION_MAX_SEC,
  TRANSITION_DURATION_MIN_SEC,
  TRANSITION_DURATION_PRESETS_SEC,
  TRANSITION_DURATION_STEP_SEC,
} from '../utils/videoEditorTimelineActions';
import {
  findStudioTransition,
  serializeTransitionDragPayload,
  STUDIO_VIDEO_TRANSITIONS,
  VIDEO_TRANSITION_CATEGORIES,
  VIDEO_TRANSITION_DRAG_MIME,
  type StudioVideoTransition,
  type VideoTransitionCategory,
} from '../utils/videoTransitionsEngine';

export interface VideoTransitionsPanelProps {
  timelineSlots: TimelineClipSlot[];
  selectedClipId: string;
  fps?: number;
  onSelectCutClip: (clipId: string) => void;
  onApplyTransitionToClip: (clipId: string, transitionId: string, durationSec?: number) => void;
  onUpdateTransitionDuration: (clipId: string, durationSec: number) => void;
  onApplyTransitionToAllCuts: (transitionId: string, durationSec: number) => void;
  onPreviewCutTransition: (clipId: string) => void;
  onLoadMultiClipPack: () => void;
}

function TransitionGlyph({ transitionId }: { transitionId: string }) {
  if (transitionId === 'tr-wave') {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
        <rect x="1" y="2" width="38" height="20" rx="3" fill="#0d1726" stroke="#31a8ff" strokeOpacity="0.45" />
        <path
          d="M19 2 C25 7, 13 11, 21 15 C26 18, 16 20, 20 22 L39 22 L39 2 Z"
          fill="#31a8ff"
          fillOpacity="0.32"
        />
        <path
          d="M19 2 C25 7, 13 11, 21 15 C26 18, 16 20, 20 22"
          fill="none"
          stroke="#7dd3fc"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (transitionId === 'tr-wave-vertical') {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
        <rect x="1" y="2" width="38" height="20" rx="3" fill="#0d1726" stroke="#38bdf8" strokeOpacity="0.45" />
        <path
          d="M1 12 C8 7, 14 17, 21 12 C28 7, 33 16, 39 12 L39 22 L1 22 Z"
          fill="#38bdf8"
          fillOpacity="0.3"
        />
        <path
          d="M1 12 C8 7, 14 17, 21 12 C28 7, 33 16, 39 12"
          fill="none"
          stroke="#7dd3fc"
          strokeWidth="1.6"
        />
      </svg>
    );
  }
  if (transitionId === 'tr-wave-ripple') {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
        <rect x="1" y="2" width="38" height="20" rx="3" fill="#0d1726" stroke="#38bdf8" strokeOpacity="0.45" />
        <circle cx="20" cy="12" r="3" fill="none" stroke="#7dd3fc" strokeWidth="1.4" />
        <circle cx="20" cy="12" r="6.5" fill="none" stroke="#38bdf8" strokeWidth="1.2" strokeOpacity="0.7" />
        <circle cx="20" cy="12" r="10" fill="none" stroke="#38bdf8" strokeWidth="1" strokeOpacity="0.4" />
      </svg>
    );
  }
  if (transitionId === 'tr-dip-black') {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
        <rect x="1" y="2" width="38" height="20" rx="3" fill="#040507" stroke="#64748b" strokeOpacity="0.6" />
        <path d="M2 5 L19 20 L21 20 L38 5" fill="none" stroke="#f59e0b" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="20" cy="20" r="2" fill="#f59e0b" />
      </svg>
    );
  }
  if (transitionId === 'tr-dip-white') {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
        <rect x="1" y="2" width="38" height="20" rx="3" fill="#182234" stroke="#e2e8f0" strokeOpacity="0.5" />
        <path d="M2 19 L20 4 L38 19" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }
  if (transitionId.startsWith('tr-wipe')) {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
        <rect x="1" y="2" width="38" height="20" rx="3" fill="#0d1726" stroke="#31a8ff" strokeOpacity="0.4" />
        <rect x="20" y="2" width="19" height="20" fill="#31a8ff" fillOpacity="0.3" />
        <line x1="20" y1="2" x2="20" y2="22" stroke="#93c5fd" strokeWidth="1.6" />
      </svg>
    );
  }
  if (transitionId.startsWith('tr-slide') || transitionId === 'tr-zoom-in') {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
        <rect x="1" y="2" width="38" height="20" rx="3" fill="#0d1726" stroke="#31a8ff" strokeOpacity="0.4" />
        <path d="M10 12 L30 12 M24 7 L30 12 L24 17" fill="none" stroke="#7dd3fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
      <rect x="1" y="2" width="38" height="20" rx="3" fill="#0d1726" stroke="#31a8ff" strokeOpacity="0.35" />
      <path d="M2 20 L38 4" stroke="#7dd3fc" strokeWidth="1.5" strokeOpacity="0.85" />
      <path d="M2 4 L38 20" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.45" />
    </svg>
  );
}

export function VideoTransitionsPanel({
  timelineSlots,
  selectedClipId,
  fps = 30,
  onSelectCutClip,
  onApplyTransitionToClip,
  onUpdateTransitionDuration,
  onApplyTransitionToAllCuts,
  onPreviewCutTransition,
  onLoadMultiClipPack,
}: VideoTransitionsPanelProps) {
  const [category, setCategory] = useState<'all' | VideoTransitionCategory>('all');
  const [search, setSearch] = useState('');
  const [preferredDurationSec, setPreferredDurationSec] = useState<number>(0.85);

  // Cuts exist on clips index 1..N-1 (every clip after the first)
  const cutSlots = useMemo(() => timelineSlots.slice(1), [timelineSlots]);

  // Resolve active cut clip: if user selected Clip 2+, edit its incoming cut; otherwise default to Cut 1 (Clip 2)
  const activeCutSlot = useMemo(() => {
    if (cutSlots.length === 0) return null;
    const match = cutSlots.find((s) => s.clip.id === selectedClipId);
    return match ?? cutSlots[0];
  }, [cutSlots, selectedClipId]);

  const outgoingSlot = useMemo(() => {
    if (!activeCutSlot) return null;
    return timelineSlots[activeCutSlot.index - 1] ?? null;
  }, [activeCutSlot, timelineSlots]);

  const activeTransition = activeCutSlot
    ? findStudioTransition(activeCutSlot.clip.transitionInId)
    : null;
  const activeDurationSec = activeCutSlot && activeTransition
    ? clampTransitionDurationSec(
        activeCutSlot.clip.transitionDurationSec || activeTransition.defaultDurationSec
      )
    : preferredDurationSec;

  // Sync slider memory when user selects a different cut that already has an active transition
  useEffect(() => {
    if (activeCutSlot && activeTransition && activeCutSlot.clip.transitionDurationSec > 0) {
      setPreferredDurationSec(
        clampTransitionDurationSec(activeCutSlot.clip.transitionDurationSec)
      );
    }
  }, [activeCutSlot?.clip.id, activeTransition?.id]);

  const handleDurationSliderChange = (rawSec: number) => {
    const nextSec = clampTransitionDurationSec(rawSec);
    setPreferredDurationSec(nextSec);
    if (activeCutSlot) {
      if (activeTransition) {
        onUpdateTransitionDuration(activeCutSlot.clip.id, nextSec);
      } else {
        // If cut was Hard Cut, auto-apply Wave at the chosen duration so sliding immediately previews!
        onApplyTransitionToClip(activeCutSlot.clip.id, 'tr-wave', nextSec);
      }
    }
  };

  const featuredTransitions = useMemo(
    () => STUDIO_VIDEO_TRANSITIONS.filter((t) => t.featured),
    []
  );

  const filteredTransitions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return STUDIO_VIDEO_TRANSITIONS.filter((t) => {
      if (category !== 'all' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const handleDragStart = (e: React.DragEvent<HTMLButtonElement>, tr: StudioVideoTransition) => {
    const payload = serializeTransitionDragPayload(tr.id);
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData(VIDEO_TRANSITION_DRAG_MIME, payload);
    e.dataTransfer.setData('text/plain', payload);
  };

  return (
    <div data-testid="video-transitions-panel" className="space-y-3">
      {/* Active Cut Context & Empty Multi-Clip Guidance */}
      {cutSlots.length === 0 ? (
        <section className="p-3 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
          <div className="flex items-center gap-2 text-[11.5px] font-semibold text-[var(--studio-ink)]">
            <Waves className="w-3.5 h-3.5 text-[#31a8ff] shrink-0" />
            <span>Add 2 or More Clips to Apply Transitions</span>
          </div>
          <p className="text-[11px] text-[var(--studio-ink-muted)] leading-snug">
            Import a second video from the Media Bin, split your clip with the Razor tool, or load the 3-clip multi-video pack to drop Wave, Dip to Black, and other effects between cuts.
          </p>
          <button
            type="button"
            data-testid="transitions-load-multiclip-btn"
            onClick={onLoadMultiClipPack}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[11px] font-semibold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Load 3-Clip Multi-Video Pack</span>
          </button>
        </section>
      ) : (
        <section
          data-testid="transitions-active-cut-card"
          className="p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-mono text-[var(--studio-ink-muted)]">
                Active Cut Junction ({cutSlots.length} {cutSlots.length === 1 ? 'cut' : 'cuts'} on V1)
              </div>
              <div className="text-[11.5px] font-semibold text-[var(--studio-ink)] truncate">
                {outgoingSlot?.clip.name ?? 'Clip A'} → {activeCutSlot?.clip.name ?? 'Clip B'}
              </div>
            </div>
            {activeCutSlot && (
              <button
                type="button"
                data-testid="transitions-preview-cut-btn"
                onClick={() => onPreviewCutTransition(activeCutSlot.clip.id)}
                title="Jump playhead just before this cut and play live transition preview"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[10.5px] font-semibold shrink-0 whitespace-nowrap"
              >
                <Play className="w-3 h-3" />
                <span>Preview Cut</span>
              </button>
            )}
          </div>

          {/* Cut Selector Pills when 2+ cuts exist */}
          {cutSlots.length > 1 && (
            <div className="flex items-center gap-1 flex-wrap">
              {cutSlots.map((slot, idx) => {
                const isSel = slot.clip.id === activeCutSlot?.clip.id;
                const tr = findStudioTransition(slot.clip.transitionInId);
                return (
                  <button
                    key={slot.clip.id}
                    type="button"
                    data-testid={`transitions-select-cut-${idx + 1}`}
                    onClick={() => onSelectCutClip(slot.clip.id)}
                    className={`px-2 py-0.5 rounded-[3px] text-[10px] font-mono border transition-colors whitespace-nowrap ${
                      isSel
                        ? 'bg-[#17304d] border-[#31a8ff] text-white'
                        : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Cut {idx + 1}: {tr ? `${tr.shortLabel} ${(slot.clip.transitionDurationSec || tr.defaultDurationSec).toFixed(1)}s` : 'Hard Cut'}
                  </button>
                );
              })}
            </div>
          )}

          {/* Quick Cut Actions */}
          {activeCutSlot && (
            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--studio-border)]/70">
              <button
                type="button"
                data-testid="transitions-apply-all-btn"
                disabled={!activeTransition}
                onClick={() => {
                  if (!activeTransition) return;
                  onApplyTransitionToAllCuts(activeTransition.id, activeDurationSec);
                }}
                className="py-1 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink)] disabled:opacity-35 whitespace-nowrap"
              >
                Apply to All Cuts ({cutSlots.length})
              </button>
              <button
                type="button"
                data-testid="transitions-reset-cut-btn"
                disabled={!activeTransition}
                onClick={() => onApplyTransitionToClip(activeCutSlot.clip.id, 'tr-cut', 0)}
                className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-red-500/15 border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink-muted)] hover:text-red-300 disabled:opacity-35 whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" />
                <span>Hard Cut</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Always-Visible Transition Duration Slider (Controls Wave, Dip to Black & All Effects) */}
      <section
        data-testid="transitions-duration-control-card"
        className="p-2.5 rounded-[4px] bg-[#161a22] border border-[#2d8ceb]/40 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-[#e4e4e4] whitespace-nowrap">
              Transition Duration
            </span>
            <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#1d2d42] text-[#7dd3fc] truncate">
              {activeTransition ? activeTransition.name : 'Default'}
            </span>
          </div>
          <span
            data-testid="transitions-duration-readout"
            className="text-[10.5px] font-mono tabular-nums font-semibold text-[#31a8ff] shrink-0"
          >
            {formatTransitionDurationWithFrames(activeDurationSec, fps)}
          </span>
        </div>

        <input
          type="range"
          min={TRANSITION_DURATION_MIN_SEC}
          max={TRANSITION_DURATION_MAX_SEC}
          step={TRANSITION_DURATION_STEP_SEC}
          aria-label="Transition Duration"
          data-testid="transitions-duration-slider"
          value={activeDurationSec}
          onChange={(e) => handleDurationSliderChange(Number(e.target.value))}
          className="w-full accent-[#2d8ceb] h-1.5 cursor-pointer"
        />

        <div className="grid grid-cols-6 gap-1">
          {TRANSITION_DURATION_PRESETS_SEC.map((sec) => {
            const isPresetActive = Math.abs(activeDurationSec - sec) < 0.03;
            return (
              <button
                key={sec}
                type="button"
                data-testid={`transition-duration-preset-${sec}`}
                onClick={() => handleDurationSliderChange(sec)}
                className={`py-0.5 rounded-[2px] text-[9.5px] font-mono tabular-nums border transition-colors ${
                  isPresetActive
                    ? 'bg-[#2d8ceb] border-[#2d8ceb] text-white font-semibold'
                    : 'bg-[#232323] border-[#333333] text-[#a3a3a3] hover:text-white hover:border-[#2d8ceb]/60'
                }`}
              >
                {sec}s
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured Favorites Spotlight: Wave & Dip to Black */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between text-[10.5px]">
          <span className="font-semibold text-[var(--studio-ink-secondary)] inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-400" />
            <span>Featured Favorites</span>
          </span>
          <span className="text-[10px] text-[var(--studio-ink-muted)]">Click or drag onto a cut</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {featuredTransitions.map((tr) => {
            const isSelected = activeTransition?.id === tr.id;
            return (
              <button
                key={tr.id}
                type="button"
                draggable
                data-testid={`transition-featured-${tr.id}`}
                onDragStart={(e) => handleDragStart(e, tr)}
                onClick={() => {
                  if (activeCutSlot) {
                    onApplyTransitionToClip(activeCutSlot.clip.id, tr.id, preferredDurationSec);
                  } else {
                    onLoadMultiClipPack();
                  }
                }}
                className={`p-2 rounded-[4px] border text-left transition-colors flex flex-col gap-1.5 ${
                  isSelected
                    ? 'bg-[#142a44] border-[#31a8ff] text-white'
                    : 'bg-[var(--studio-bg)] border-[var(--studio-border-strong)] hover:border-[#31a8ff]/70 text-[var(--studio-ink)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <TransitionGlyph transitionId={tr.id} />
                  {isSelected ? (
                    <Check className="w-3.5 h-3.5 text-[#31a8ff] shrink-0" />
                  ) : (
                    <GripVertical className="w-3 h-3 text-[var(--studio-ink-muted)] shrink-0" />
                  )}
                </div>
                <div>
                  <div className="text-[11.5px] font-semibold leading-tight">{tr.name}</div>
                  <div className="text-[9.5px] font-mono text-[var(--studio-ink-muted)] mt-0.5">
                    {tr.defaultDurationSec.toFixed(2)}s default
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Full Video Transitions Library */}
      <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold text-[var(--studio-ink-secondary)]">
            All Video Transitions ({STUDIO_VIDEO_TRANSITIONS.length})
          </h3>
        </div>

        {/* Search + Category Filter Tabs */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Wave, Dip to Black, Wipe..."
            aria-label="Search video transitions"
            className="w-full pl-7 pr-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)] placeholder:text-[var(--studio-ink-muted)] focus:outline-none focus:border-[#31a8ff]"
          />
        </div>

        <div
          role="tablist"
          aria-label="Transition categories"
          className="flex items-center gap-1 flex-wrap"
        >
          {VIDEO_TRANSITION_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`transition-cat-${cat.id}`}
                onClick={() => setCategory(cat.id)}
                className={`px-2 py-0.5 rounded-[3px] text-[10px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--studio-accent)] text-white'
                    : 'bg-[var(--studio-elevated)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Draggable Transition Cards */}
        <div className="space-y-1 max-h-[260px] overflow-y-auto pr-0.5">
          {filteredTransitions.map((tr) => {
            const isSelected = activeTransition?.id === tr.id;
            return (
              <button
                key={tr.id}
                type="button"
                draggable
                data-testid={`transition-card-${tr.id}`}
                onDragStart={(e) => handleDragStart(e, tr)}
                onClick={() => {
                  if (activeCutSlot) {
                    onApplyTransitionToClip(activeCutSlot.clip.id, tr.id, preferredDurationSec);
                  } else {
                    onLoadMultiClipPack();
                  }
                }}
                title={`${tr.name} — Click to apply or drag onto any cut between clips`}
                className={`w-full p-1.5 rounded-[4px] border text-left flex items-center gap-2 transition-colors ${
                  isSelected
                    ? 'bg-[#162d47] border-[#31a8ff] text-white'
                    : 'bg-[var(--studio-elevated)]/70 border-[var(--studio-border)] hover:border-[#31a8ff]/55 text-[var(--studio-ink)]'
                }`}
              >
                <TransitionGlyph transitionId={tr.id} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold truncate">{tr.name}</span>
                    <span className="text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)] shrink-0">
                      {tr.defaultDurationSec.toFixed(1)}s
                    </span>
                  </div>
                  <div className="text-[9.5px] text-[var(--studio-ink-muted)] truncate">
                    {tr.description}
                  </div>
                </div>
                {isSelected && <Check className="w-3.5 h-3.5 text-[#31a8ff] shrink-0" />}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

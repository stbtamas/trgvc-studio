import React, { useEffect, useMemo, useState } from 'react';
import {
  AudioWaveform,
  Check,
  GripVertical,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Waves,
} from 'lucide-react';
import type { AudioCrossfadeType, TimelineClipSlot } from '../utils/videoEditorPro200';
import { AUDIO_CROSSFADE_PRESETS } from '../utils/videoTransitionAudio';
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
  type TransitionEdgeKind,
  type VideoTransitionCategory,
} from '../utils/videoTransitionsEngine';

export interface TransitionTargetRef {
  clipId: string;
  edge: TransitionEdgeKind;
}

export interface VideoTransitionsPanelProps {
  timelineSlots: TimelineClipSlot[];
  selectedClipId: string;
  activeTarget?: TransitionTargetRef | null;
  fps?: number;
  onSelectTransitionTarget: (target: TransitionTargetRef) => void;
  onApplyTransitionToTarget: (
    target: TransitionTargetRef,
    transitionId: string,
    durationSec?: number
  ) => void;
  onUpdateTargetDuration: (target: TransitionTargetRef, durationSec: number) => void;
  onApplyTransitionToAllCuts: (transitionId: string, durationSec: number) => void;
  onPreviewTransitionTarget: (target: TransitionTargetRef) => void;
  onLoadMultiClipPack: () => void;
  onUpdateClipAudioCrossfade?: (
    clipId: string,
    curve: AudioCrossfadeType,
    durationSec: number
  ) => void;
  onApplyAudioCrossfadeAll?: (curve: AudioCrossfadeType, durationSec: number) => void;
}

function TransitionGlyph({ transitionId }: { transitionId: string }) {
  if (transitionId === 'tr-wave') {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
        <defs>
          <linearGradient id="wave-soft-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#31a8ff" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#7dd3fc" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#0d1726" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect x="1" y="2" width="38" height="20" rx="3" fill="#0d1726" stroke="#31a8ff" strokeOpacity="0.45" />
        <path
          d="M1 2 L18 2 C25 8, 14 15, 22 22 L1 22 Z"
          fill="url(#wave-soft-grad)"
        />
        <path
          d="M18 2 C25 8, 14 15, 22 22"
          fill="none"
          stroke="#bae6fd"
          strokeWidth="1.7"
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
          d="M1 12 C11 7, 24 17, 39 11 L39 22 L1 22 Z"
          fill="#38bdf8"
          fillOpacity="0.28"
        />
        <path
          d="M1 12 C11 7, 24 17, 39 11"
          fill="none"
          stroke="#bae6fd"
          strokeWidth="1.6"
        />
      </svg>
    );
  }
  if (transitionId === 'tr-wave-ripple') {
    return (
      <svg viewBox="0 0 40 24" className="w-8 h-5 shrink-0" aria-hidden="true">
        <rect x="1" y="2" width="38" height="20" rx="3" fill="#0d1726" stroke="#38bdf8" strokeOpacity="0.45" />
        <circle cx="20" cy="12" r="3" fill="none" stroke="#bae6fd" strokeWidth="1.4" />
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

interface ResolvedPointItem {
  key: string;
  target: TransitionTargetRef;
  shortLabel: string;
  title: string;
  transition: StudioVideoTransition | null;
  durationSec: number;
  testId: string;
}

export function VideoTransitionsPanel({
  timelineSlots,
  selectedClipId,
  activeTarget,
  fps = 30,
  onSelectTransitionTarget,
  onApplyTransitionToTarget,
  onUpdateTargetDuration,
  onApplyTransitionToAllCuts,
  onPreviewTransitionTarget,
  onLoadMultiClipPack,
  onUpdateClipAudioCrossfade,
  onApplyAudioCrossfadeAll,
}: VideoTransitionsPanelProps) {
  const [category, setCategory] = useState<'all' | VideoTransitionCategory>('all');
  const [search, setSearch] = useState('');
  const [preferredDurationSec, setPreferredDurationSec] = useState<number>(0.9);

  // Build every independent transition slot on the timeline:
  // 1) Intro Start (Opening of Clip 1)
  // 2) Every Cut between Clip A -> Clip B
  // 3) Video End / Outro (Closing of Last Clip — e.g. Dip to Black at end of video!)
  const transitionPoints = useMemo<ResolvedPointItem[]>(() => {
    if (timelineSlots.length === 0) return [];
    const items: ResolvedPointItem[] = [];

    const firstSlot = timelineSlots[0];
    const introTr = findStudioTransition(firstSlot.clip.transitionInId);
    items.push({
      key: `intro:${firstSlot.clip.id}`,
      target: { clipId: firstSlot.clip.id, edge: 'intro' },
      shortLabel: 'Start',
      title: `Video Start · Black → ${firstSlot.clip.name}`,
      transition: introTr,
      durationSec: introTr
        ? clampTransitionDurationSec(firstSlot.clip.transitionDurationSec || introTr.defaultDurationSec)
        : 0,
      testId: 'transitions-select-intro',
    });

    for (let i = 1; i < timelineSlots.length; i += 1) {
      const prev = timelineSlots[i - 1];
      const curr = timelineSlots[i];
      const tr = findStudioTransition(curr.clip.transitionInId);
      items.push({
        key: `cut:${curr.clip.id}`,
        target: { clipId: curr.clip.id, edge: 'cut' },
        shortLabel: `Cut ${i}`,
        title: `Cut ${i} · ${prev.clip.name} → ${curr.clip.name}`,
        transition: tr,
        durationSec: tr
          ? clampTransitionDurationSec(curr.clip.transitionDurationSec || tr.defaultDurationSec)
          : 0,
        testId: `transitions-select-cut-${i}`,
      });
    }

    const lastSlot = timelineSlots[timelineSlots.length - 1];
    const outroTr = findStudioTransition(lastSlot.clip.transitionOutId);
    items.push({
      key: `outro:${lastSlot.clip.id}`,
      target: { clipId: lastSlot.clip.id, edge: 'outro' },
      shortLabel: 'End',
      title: `Video End · ${lastSlot.clip.name} → Black`,
      transition: outroTr,
      durationSec: outroTr
        ? clampTransitionDurationSec(
            lastSlot.clip.transitionOutDurationSec || outroTr.defaultDurationSec
          )
        : 0,
      testId: 'transitions-select-outro',
    });

    return items;
  }, [timelineSlots]);

  const cutPoints = useMemo(
    () => transitionPoints.filter((p) => p.target.edge === 'cut'),
    [transitionPoints]
  );

  // Resolve the active transition point:
  // Respect explicit activeTarget if still valid; otherwise prefer Cut for selected clip, then Cut 1, then End
  const activePoint = useMemo<ResolvedPointItem | null>(() => {
    if (transitionPoints.length === 0) return null;
    if (activeTarget) {
      const exact = transitionPoints.find(
        (p) => p.target.clipId === activeTarget.clipId && p.target.edge === activeTarget.edge
      );
      if (exact) return exact;
    }
    const matchingCut = cutPoints.find((p) => p.target.clipId === selectedClipId);
    if (matchingCut) return matchingCut;
    if (cutPoints.length > 0) return cutPoints[0];
    return transitionPoints.find((p) => p.target.edge === 'outro') ?? transitionPoints[0];
  }, [transitionPoints, activeTarget, cutPoints, selectedClipId]);

  const activeTransition = activePoint?.transition ?? null;
  const activeDurationSec =
    activePoint && activeTransition && activePoint.durationSec > 0
      ? activePoint.durationSec
      : preferredDurationSec;

  const activeConfiguredCount = useMemo(
    () => transitionPoints.filter((p) => p.transition !== null).length,
    [transitionPoints]
  );

  useEffect(() => {
    if (activePoint && activeTransition && activePoint.durationSec > 0) {
      setPreferredDurationSec(clampTransitionDurationSec(activePoint.durationSec));
    }
  }, [activePoint?.key, activeTransition?.id]);

  const handleDurationSliderChange = (rawSec: number) => {
    const nextSec = clampTransitionDurationSec(rawSec);
    setPreferredDurationSec(nextSec);
    if (!activePoint) return;
    if (activeTransition) {
      onUpdateTargetDuration(activePoint.target, nextSec);
    } else {
      const autoId = activePoint.target.edge === 'cut' ? 'tr-wave' : 'tr-dip-black';
      onApplyTransitionToTarget(activePoint.target, autoId, nextSec);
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
      {/* Multi-Point Transition Placement Selector (Start, Cuts between Clips, Video End) */}
      {timelineSlots.length === 0 ? (
        <section className="p-3 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
          <div className="flex items-center gap-2 text-[11.5px] font-semibold text-[var(--studio-ink)]">
            <Waves className="w-3.5 h-3.5 text-[#31a8ff] shrink-0" />
            <span>Load Clips to Add Video Transitions</span>
          </div>
          <p className="text-[11px] text-[var(--studio-ink-muted)] leading-snug">
            Import videos from the Media Bin or load the 3-clip multi-video pack to stack Wave between cuts and Dip to Black at the end.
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
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-[var(--studio-ink-muted)]">
                <span>Transition Placement</span>
                <span className="text-[#31a8ff]">
                  · {activeConfiguredCount} active
                </span>
              </div>
              <div className="text-[11.5px] font-semibold text-[var(--studio-ink)] truncate">
                {activePoint?.title ?? 'Select a point'}
              </div>
            </div>
            {activePoint && (
              <button
                type="button"
                data-testid="transitions-preview-cut-btn"
                onClick={() => onPreviewTransitionTarget(activePoint.target)}
                title="Jump playhead just before this transition and play live preview"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[10.5px] font-semibold shrink-0 whitespace-nowrap"
              >
                <Play className="w-3 h-3" />
                <span>Preview</span>
              </button>
            )}
          </div>

          {/* Independent Transition Point Selector: Start | Cut 1..N | End */}
          <div className="space-y-1">
            <div className="text-[9.5px] text-[var(--studio-ink-muted)]">
              Pick where to apply (stack Start, Cuts &amp; End independently):
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {transitionPoints.map((pt) => {
                const isSel = pt.key === activePoint?.key;
                const isOutroDip = pt.target.edge === 'outro' && pt.transition?.id === 'tr-dip-black';
                return (
                  <button
                    key={pt.key}
                    type="button"
                    data-testid={pt.testId}
                    onClick={() => onSelectTransitionTarget(pt.target)}
                    className={`px-2 py-1 rounded-[3px] text-[10px] font-mono border transition-colors whitespace-nowrap ${
                      isSel
                        ? isOutroDip
                          ? 'bg-[#2b2108] border-amber-400 text-amber-100 font-semibold'
                          : 'bg-[#17304d] border-[#31a8ff] text-white font-semibold'
                        : pt.transition
                          ? 'bg-[var(--studio-elevated)] border-[#31a8ff]/45 text-[var(--studio-ink)] hover:border-[#31a8ff]'
                          : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    {pt.shortLabel}:{' '}
                    {pt.transition
                      ? `${pt.transition.shortLabel} ${pt.durationSec.toFixed(1)}s`
                      : 'None'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Guidance when only 1 clip exists so user can still add End Dip-to-Black or load 2+ clips */}
          {cutPoints.length === 0 && (
            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--studio-border)]/70">
              <span className="text-[10px] text-[var(--studio-ink-muted)] leading-snug">
                Import a 2nd clip or split to unlock Cut transitions between videos.
              </span>
              <button
                type="button"
                data-testid="transitions-load-multiclip-btn"
                onClick={onLoadMultiClipPack}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-semibold text-[var(--studio-ink)] whitespace-nowrap shrink-0"
              >
                <Plus className="w-3 h-3" />
                <span>3-Clip Demo</span>
              </button>
            </div>
          )}

          {/* Quick Actions for Active Transition Point */}
          {activePoint && (
            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--studio-border)]/70">
              <button
                type="button"
                data-testid="transitions-apply-all-btn"
                disabled={!activeTransition || cutPoints.length === 0}
                onClick={() => {
                  if (!activeTransition) return;
                  onApplyTransitionToAllCuts(activeTransition.id, activeDurationSec);
                }}
                className="py-1 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink)] disabled:opacity-35 whitespace-nowrap"
              >
                Apply to All Cuts ({cutPoints.length})
              </button>
              <button
                type="button"
                data-testid="transitions-reset-cut-btn"
                disabled={!activeTransition}
                onClick={() => onApplyTransitionToTarget(activePoint.target, 'tr-cut', 0)}
                className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-red-500/15 border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink-muted)] hover:text-red-300 disabled:opacity-35 whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear {activePoint.shortLabel}</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Always-Visible Transition Duration Slider (Controls Start, Cut, or End independently) */}
      <section
        data-testid="transitions-duration-control-card"
        className="p-2.5 rounded-[4px] bg-[#161a22] border border-[#2d8ceb]/40 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-semibold text-[#e4e4e4] whitespace-nowrap">
              {activePoint ? `${activePoint.shortLabel} Duration` : 'Transition Duration'}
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
          <span className="text-[10px] text-[var(--studio-ink-muted)]">
            Click for {activePoint?.shortLabel ?? 'Slot'} or drag to timeline
          </span>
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
                  if (activePoint) {
                    onApplyTransitionToTarget(
                      activePoint.target,
                      tr.id,
                      preferredDurationSec || tr.defaultDurationSec
                    );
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
                  if (activePoint) {
                    onApplyTransitionToTarget(
                      activePoint.target,
                      tr.id,
                      preferredDurationSec || tr.defaultDurationSec
                    );
                  } else {
                    onLoadMultiClipPack();
                  }
                }}
                title={`${tr.name} — Click to apply to ${activePoint?.shortLabel ?? 'slot'} or drag onto timeline Start / Cut / End`}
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

      {/* Dedicated Audio Crossfade Between Clips Section */}
      {timelineSlots.length >= 2 && (onUpdateClipAudioCrossfade || onApplyAudioCrossfadeAll) && (() => {
        const activeCutSlot =
          (activePoint && activePoint.target.edge === 'cut'
            ? timelineSlots.find((s) => s.clip.id === activePoint.target.clipId)
            : null) ?? timelineSlots[1];
        const currentCurve: AudioCrossfadeType = activeCutSlot.clip.audioCrossfadeId ?? 'none';
        const currentDur =
          activeCutSlot.clip.audioCrossfadeDurationSec &&
          activeCutSlot.clip.audioCrossfadeDurationSec >= 0.1
            ? activeCutSlot.clip.audioCrossfadeDurationSec
            : 0.6;
        return (
          <section
            data-testid="transitions-panel-audio-crossfade"
            className="space-y-2 p-2.5 rounded-[4px] bg-[#0c1b18] border border-emerald-500/40"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <AudioWaveform className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <h3 className="text-[11px] font-semibold text-emerald-100 truncate">
                  Audio Crossfade (Cut → {activeCutSlot.clip.name})
                </h3>
              </div>
              <span className="text-[9.5px] font-mono tabular-nums text-emerald-300 shrink-0">
                {currentCurve === 'none' ? 'Off' : `${currentDur.toFixed(2)}s`}
              </span>
            </div>
            <p className="text-[9.5px] text-emerald-200/75 leading-snug">
              Blend audio seamlessly between 2 video clips — works on hard cuts and video transitions with zero A/V sync drift.
            </p>
            <div className="grid grid-cols-2 gap-1">
              {AUDIO_CROSSFADE_PRESETS.map((preset) => {
                const selected = currentCurve === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`panel-audio-xfade-${preset.id}`}
                    onClick={() =>
                      onUpdateClipAudioCrossfade?.(
                        activeCutSlot.clip.id,
                        preset.id,
                        preset.id === 'none' ? 0 : currentDur || preset.defaultDurationSec
                      )
                    }
                    className={`px-2 py-1 rounded-[3px] border text-[10px] font-medium text-left transition-colors ${
                      selected
                        ? 'bg-emerald-500/30 border-emerald-300 text-white font-semibold'
                        : 'bg-[#081210] border-emerald-500/25 text-emerald-200/80 hover:border-emerald-400/60 hover:text-white'
                    }`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[9.5px] text-emerald-300/80 shrink-0">Duration</span>
              <input
                type="range"
                min={0.15}
                max={3.0}
                step={0.05}
                disabled={currentCurve === 'none'}
                value={currentDur}
                onChange={(e) =>
                  onUpdateClipAudioCrossfade?.(
                    activeCutSlot.clip.id,
                    currentCurve === 'none' ? 'constant-power' : currentCurve,
                    Number(e.target.value)
                  )
                }
                className="flex-1 accent-emerald-400 h-1 cursor-pointer"
              />
              {onApplyAudioCrossfadeAll && (
                <button
                  type="button"
                  data-testid="panel-audio-xfade-apply-all"
                  onClick={() =>
                    onApplyAudioCrossfadeAll(
                      currentCurve === 'none' ? 'constant-power' : currentCurve,
                      currentDur
                    )
                  }
                  className="px-2 py-0.5 rounded-[3px] bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[9.5px] whitespace-nowrap shrink-0"
                >
                  Apply All
                </button>
              )}
            </div>
          </section>
        );
      })()}
    </div>
  );
}

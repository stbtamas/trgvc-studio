import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Eye,
  EyeOff,
  Film,
  Flag,
  Layers,
  Lock,
  Magnet,
  MousePointer2,
  MoveLeft,
  MoveRight,
  Music2,
  Plus,
  Redo2,
  Scissors,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  TimelineClipSlot,
  VideoClipItem,
  VideoTitleOverlaySettings,
} from '../utils/videoEditorPro200';
import {
  buildDeterministicWaveformBars,
  collectTimelineSnapTargets,
  computeTimelineRulerTicks,
  snapTimeToTargets,
  type BrollOverlayClip,
  type TimelineInOutRange,
  type TimelineMarker,
  type TimelineToolMode,
  type TimelineTrackId,
  type TimelineTrackState,
} from '../utils/videoTimelinePro';

export interface VideoTimelineProProps {
  clips: VideoClipItem[];
  timelineSlots: TimelineClipSlot[];
  totalDurationSec: number;
  playheadSec: number;
  selectedClipId: string;
  selectedClipIds: string[];
  brollClips: BrollOverlayClip[];
  markers: TimelineMarker[];
  inOut: TimelineInOutRange;
  zoomPct: number;
  snapEnabled: boolean;
  toolMode: TimelineToolMode;
  tracks: TimelineTrackState[];
  titleOverlay: VideoTitleOverlaySettings;
  canUndo: boolean;
  canRedo: boolean;
  replaceWithStudioAudio: boolean;
  studioTrackTitle: string;
  hasStudioAudio: boolean;
  onSeek: (sec: number) => void;
  onSelectClip: (clipId: string, shiftKey: boolean) => void;
  onSplitAtTime: (sec: number) => void;
  onTrimClipEdge: (clipId: string, edge: 'in' | 'out', deltaSec: number) => void;
  onReorderClips: (sourceId: string, targetId: string) => void;
  onDuplicateClip: () => void;
  onDeleteSelectedClip: () => void;
  onMoveSelectedClip: (dir: 'left' | 'right') => void;
  onSetToolMode: (mode: TimelineToolMode) => void;
  onToggleSnap: () => void;
  onZoomChange: (nextZoom: number) => void;
  onAddMarkerAtPlayhead: () => void;
  onRemoveMarker: (markerId: string) => void;
  onSetInPoint: () => void;
  onSetOutPoint: () => void;
  onClearInOut: () => void;
  onToggleTrack: (trackId: TimelineTrackId, prop: 'visible' | 'muted' | 'locked' | 'solo') => void;
  onAddQuickBroll: () => void;
  onCycleBrollLayout: (brollId: string) => void;
  onRemoveBroll: (brollId: string) => void;
  onOpenTitlesTab: () => void;
  onToggleStudioAudio: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onBatchTransitionSelected: (trId: string) => void;
  onBatchMuteSelected: () => void;
  onClearMultiSelection: () => void;
}

const LAYOUT_SHORT: Record<BrollOverlayClip['layout'], string> = {
  'pip-br': 'PiP BR',
  'pip-tr': 'PiP TR',
  'pip-bl': 'PiP BL',
  'pip-tl': 'PiP TL',
  'split-left': 'Split L',
  'split-right': 'Split R',
  'full-blend': 'Blend',
};

export function VideoTimelinePro({
  clips,
  timelineSlots,
  totalDurationSec,
  playheadSec,
  selectedClipId,
  selectedClipIds,
  brollClips,
  markers,
  inOut,
  zoomPct,
  snapEnabled,
  toolMode,
  tracks,
  titleOverlay,
  canUndo,
  canRedo,
  replaceWithStudioAudio,
  studioTrackTitle,
  hasStudioAudio,
  onSeek,
  onSelectClip,
  onSplitAtTime,
  onTrimClipEdge,
  onReorderClips,
  onDuplicateClip,
  onDeleteSelectedClip,
  onMoveSelectedClip,
  onSetToolMode,
  onToggleSnap,
  onZoomChange,
  onAddMarkerAtPlayhead,
  onRemoveMarker,
  onSetInPoint,
  onSetOutPoint,
  onClearInOut,
  onToggleTrack,
  onAddQuickBroll,
  onCycleBrollLayout,
  onRemoveBroll,
  onOpenTitlesTab,
  onToggleStudioAudio,
  onUndo,
  onRedo,
  onBatchTransitionSelected,
  onBatchMuteSelected,
  onClearMultiSelection,
}: VideoTimelineProProps) {
  const lanesRef = useRef<HTMLDivElement | null>(null);
  const [draggingClipId, setDraggingClipId] = useState<string | null>(null);
  const [dropTargetClipId, setDropTargetClipId] = useState<string | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const safeTotal = Math.max(0.5, totalDurationSec);
  const ticks = useMemo(
    () => computeTimelineRulerTicks(safeTotal, zoomPct),
    [safeTotal, zoomPct]
  );
  const snapTargets = useMemo(
    () => collectTimelineSnapTargets(clips, markers, inOut),
    [clips, markers, inOut]
  );

  const waveformBars = useMemo(() => {
    const seed = replaceWithStudioAudio
      ? `studio-${studioTrackTitle}`
      : clips.map((c) => `${c.id}-${c.trimStartSec}-${c.trimEndSec}`).join('|');
    return buildDeterministicWaveformBars(seed || 'vexora-audio', 120);
  }, [clips, replaceWithStudioAudio, studioTrackTitle]);

  const trackById = useMemo(() => {
    const map = new Map<TimelineTrackId, TimelineTrackState>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const v1Locked = Boolean(trackById.get('v1')?.locked);
  const v2Track = trackById.get('v2');
  const v1Track = trackById.get('v1');
  const t1Track = trackById.get('t1');
  const a1Track = trackById.get('a1');

  const clientXToTimeSec = (clientX: number, applySnap = true): number => {
    const el = lanesRef.current;
    if (!el) return playheadSec;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const raw = ratio * safeTotal;
    return applySnap
      ? snapTimeToTargets(raw, snapTargets, snapEnabled, Math.max(0.12, safeTotal * 0.015))
      : Number(raw.toFixed(3));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbing(true);
    onSeek(clientXToTimeSec(e.clientX, true));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    onSeek(clientXToTimeSec(e.clientX, true));
  };

  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsScrubbing(false);
  };

  const startEdgeTrimDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    clipId: string,
    edge: 'in' | 'out'
  ) => {
    e.stopPropagation();
    if (v1Locked) return;
    const laneWidth = lanesRef.current?.getBoundingClientRect().width ?? 600;
    const secPerPx = safeTotal / Math.max(200, laneWidth);
    let lastX = e.clientX;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - lastX;
      if (Math.abs(dx) < 3) return;
      lastX = ev.clientX;
      onTrimClipEdge(clipId, edge, dx * secPerPx);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const playheadPct = Math.max(0, Math.min(100, (playheadSec / safeTotal) * 100));
  const inPct = inOut.inSec !== null ? Math.max(0, Math.min(100, (inOut.inSec / safeTotal) * 100)) : null;
  const outPct =
    inOut.outSec !== null ? Math.max(0, Math.min(100, (inOut.outSec / safeTotal) * 100)) : null;

  return (
    <div
      data-testid="video-editor-timeline"
      className="h-[258px] shrink-0 bg-[var(--studio-panel)] border-t border-[var(--studio-border)] flex flex-col select-none"
    >
      {/* Pro Timeline Action & Zoom Bar */}
      <div className="h-9 px-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {/* Select vs Razor Tool Toggle */}
          <div
            role="group"
            aria-label="Timeline editing tool"
            className="inline-flex items-center rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5 mr-1"
          >
            <button
              type="button"
              data-testid="timeline-tool-select"
              aria-pressed={toolMode === 'select'}
              onClick={() => onSetToolMode('select')}
              title="Select & Trim Tool (V)"
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-medium rounded-[3px] transition-colors whitespace-nowrap ${
                toolMode === 'select'
                  ? 'bg-[var(--studio-accent)] text-white'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <MousePointer2 className="w-3 h-3" />
              <span>Select</span>
            </button>
            <button
              type="button"
              data-testid="timeline-tool-razor"
              aria-pressed={toolMode === 'razor'}
              onClick={() => onSetToolMode('razor')}
              title="Razor Split Tool (C) — click any clip to cut"
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-medium rounded-[3px] transition-colors whitespace-nowrap ${
                toolMode === 'razor'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Scissors className="w-3 h-3" />
              <span>Razor</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="video-editor-split-btn"
            disabled={v1Locked}
            onClick={() => onSplitAtTime(playheadSec)}
            title="Split clip at current playhead"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink)] disabled:opacity-35 whitespace-nowrap"
          >
            <Scissors className="w-3 h-3 text-[var(--studio-accent-strong)]" />
            <span>Split</span>
          </button>

          <button
            type="button"
            data-testid="video-editor-duplicate-btn"
            disabled={v1Locked}
            onClick={onDuplicateClip}
            title="Duplicate selected clip"
            aria-label="Duplicate selected clip"
            className="p-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-35"
          >
            <Copy className="w-3 h-3" />
          </button>

          <button
            type="button"
            disabled={v1Locked}
            onClick={() => onMoveSelectedClip('left')}
            title="Move clip earlier"
            aria-label="Move clip earlier"
            className="p-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-35"
          >
            <MoveLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={v1Locked}
            onClick={() => onMoveSelectedClip('right')}
            title="Move clip later"
            aria-label="Move clip later"
            className="p-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-35"
          >
            <MoveRight className="w-3 h-3" />
          </button>

          <span className="w-px h-4 bg-[var(--studio-border)] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            data-testid="video-timeline-add-marker-btn"
            onClick={onAddMarkerAtPlayhead}
            title="Add timeline marker at playhead (M)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] whitespace-nowrap"
          >
            <Flag className="w-3 h-3 text-amber-400" />
            <span>Marker</span>
          </button>

          <button
            type="button"
            onClick={onSetInPoint}
            title="Mark In Point (I)"
            className="px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-mono text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] whitespace-nowrap"
          >
            In
          </button>
          <button
            type="button"
            onClick={onSetOutPoint}
            title="Mark Out Point (O)"
            className="px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-mono text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] whitespace-nowrap"
          >
            Out
          </button>
          {(inOut.inSec !== null || inOut.outSec !== null) && (
            <button
              type="button"
              onClick={onClearInOut}
              title="Clear In/Out loop range"
              className="px-1.5 py-1 rounded-[3px] text-[10px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] whitespace-nowrap"
            >
              Clear I/O
            </button>
          )}

          <span className="w-px h-4 bg-[var(--studio-border)] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo timeline edit (Ctrl+Z)"
            aria-label="Undo timeline edit"
            className="p-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-30"
          >
            <Undo2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo timeline edit (Ctrl+Shift+Z)"
            aria-label="Redo timeline edit"
            className="p-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-30"
          >
            <Redo2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            disabled={clips.length <= 1 || v1Locked}
            onClick={onDeleteSelectedClip}
            title="Delete selected clip"
            aria-label="Delete selected clip"
            className="p-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-red-500/20 border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-red-300 disabled:opacity-30"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>

        {/* Right: Snap + Zoom Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="timeline-snap-btn"
            aria-pressed={snapEnabled}
            onClick={onToggleSnap}
            title="Toggle magnetic snapping to cuts and markers"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] border text-[10.5px] font-medium transition-colors whitespace-nowrap ${
              snapEnabled
                ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
            }`}
          >
            <Magnet className="w-3 h-3" />
            <span>Snap</span>
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Zoom out timeline"
              onClick={() => onZoomChange(Math.max(50, zoomPct - 25))}
              className="p-1 rounded hover:bg-[var(--studio-hover)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={50}
              max={400}
              step={25}
              value={zoomPct}
              aria-label="Timeline horizontal zoom"
              data-testid="timeline-zoom-slider"
              onChange={(e) => onZoomChange(Number(e.target.value))}
              className="w-12 accent-[#31a8ff] h-1 cursor-pointer"
            />
            <button
              type="button"
              aria-label="Zoom in timeline"
              onClick={() => onZoomChange(Math.min(400, zoomPct + 25))}
              className="p-1 rounded hover:bg-[var(--studio-hover)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onZoomChange(100)}
              title="Reset zoom to fit timeline"
              className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] px-1 whitespace-nowrap"
            >
              {zoomPct}%
            </button>
          </div>
        </div>
      </div>

      {/* Contextual Multi-Clip Batch Strip (only visible when 2+ clips are Shift-selected) */}
      {selectedClipIds.length > 1 && (
        <div
          data-testid="timeline-multiclip-bar"
          className="h-7 px-3 border-b border-[var(--studio-accent)]/35 bg-[#122236] flex items-center justify-between gap-2 text-[10.5px] shrink-0"
        >
          <span className="font-medium text-[#b9deff]">
            {selectedClipIds.length} clips selected (Shift+Click to add/remove)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onBatchTransitionSelected('tr-cross-dissolve')}
              className="px-2 py-0.5 rounded bg-[var(--studio-accent)]/25 hover:bg-[var(--studio-accent)]/40 text-white font-medium"
            >
              Add Cross Dissolve
            </button>
            <button
              type="button"
              onClick={onBatchMuteSelected}
              className="px-2 py-0.5 rounded bg-[var(--studio-bg)]/70 hover:bg-[var(--studio-bg)] text-[var(--studio-ink)]"
            >
              Toggle Mute
            </button>
            <button
              type="button"
              onClick={onClearMultiSelection}
              className="px-1.5 py-0.5 text-[var(--studio-ink-muted)] hover:text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Multi-Track Body: Fixed Left Track Headers + Synchronized Scrollable Lanes */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Track Headers Column */}
        <div className="w-[116px] shrink-0 border-r border-[var(--studio-border)] bg-[var(--studio-bg)] flex flex-col">
          {/* Ruler Header Corner */}
          <div className="h-7 px-2 border-b border-[var(--studio-border)] flex items-center justify-between text-[10px] font-mono text-[var(--studio-ink-muted)]">
            <span>Tracks</span>
            <span className="tabular-nums text-[var(--studio-accent-strong)]">
              {markers.length > 0 ? `${markers.length} mk` : 'SMPTE'}
            </span>
          </div>

          {/* V2 Header */}
          <div className="h-9 px-2 border-b border-[var(--studio-border)]/70 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Layers className="w-3 h-3 text-purple-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10.5px] font-semibold text-[var(--studio-ink)] leading-none">
                  V2
                </div>
                <div className="text-[9px] text-[var(--studio-ink-muted)] truncate">Overlay</div>
              </div>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Toggle V2 overlay track visibility"
                onClick={() => onToggleTrack('v2', 'visible')}
                className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                  v2Track?.visible ? 'text-[var(--studio-ink-secondary)]' : 'text-[var(--studio-ink-muted)] opacity-45'
                }`}
              >
                {v2Track?.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
              <button
                type="button"
                aria-label="Toggle V2 overlay track lock"
                onClick={() => onToggleTrack('v2', 'locked')}
                className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                  v2Track?.locked ? 'text-amber-400' : 'text-[var(--studio-ink-muted)]'
                }`}
              >
                {v2Track?.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* V1 Header */}
          <div className="flex-1 min-h-[58px] px-2 border-b border-[var(--studio-border)]/70 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Film className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" />
              <div className="min-w-0">
                <div className="text-[10.5px] font-semibold text-[var(--studio-ink)] leading-none">
                  V1
                </div>
                <div className="text-[9px] text-[var(--studio-ink-muted)] truncate">Video</div>
              </div>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Toggle V1 main video visibility"
                onClick={() => onToggleTrack('v1', 'visible')}
                className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                  v1Track?.visible ? 'text-[var(--studio-ink-secondary)]' : 'text-[var(--studio-ink-muted)] opacity-45'
                }`}
              >
                {v1Track?.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
              <button
                type="button"
                aria-label="Toggle V1 main video lock"
                onClick={() => onToggleTrack('v1', 'locked')}
                className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                  v1Track?.locked ? 'text-amber-400' : 'text-[var(--studio-ink-muted)]'
                }`}
              >
                {v1Track?.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* T1 Header */}
          <div className="h-7 px-2 border-b border-[var(--studio-border)]/70 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Type className="w-3 h-3 text-sky-400 shrink-0" />
              <span className="text-[10px] font-semibold text-[var(--studio-ink-secondary)] truncate">
                T1 Titles
              </span>
            </div>
            <button
              type="button"
              aria-label="Toggle T1 titles visibility"
              onClick={() => onToggleTrack('t1', 'visible')}
              className={`p-0.5 rounded hover:bg-[var(--studio-hover)] ${
                t1Track?.visible ? 'text-[var(--studio-ink-secondary)]' : 'text-[var(--studio-ink-muted)] opacity-45'
              }`}
            >
              {t1Track?.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            </button>
          </div>

          {/* A1 Header */}
          <div className="h-10 px-2 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Music2 className="w-3 h-3 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10.5px] font-semibold text-[var(--studio-ink)] leading-none">
                  A1
                </div>
                <div className="text-[9px] text-[var(--studio-ink-muted)] truncate">Audio</div>
              </div>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Mute A1 audio track"
                onClick={() => onToggleTrack('a1', 'muted')}
                className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                  a1Track?.muted ? 'text-amber-400' : 'text-[var(--studio-ink-secondary)]'
                }`}
              >
                {a1Track?.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
              </button>
              <button
                type="button"
                aria-label="Solo A1 audio track"
                onClick={() => onToggleTrack('a1', 'solo')}
                className={`px-1 py-0.5 rounded text-[9px] font-mono font-bold ${
                  a1Track?.solo
                    ? 'bg-emerald-500/25 text-emerald-300'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                S
              </button>
            </div>
          </div>
        </div>

        {/* Synchronized Horizontal Scrollable Track Lanes */}
        <div className="flex-1 overflow-x-auto overflow-y-hidden bg-[#0a0d14] relative">
          <div
            ref={lanesRef}
            style={{ width: `${Math.max(100, zoomPct)}%`, minWidth: '100%' }}
            className="h-full flex flex-col relative"
          >
            {/* 1. Interactive SMPTE Timecode Ruler */}
            <div
              data-testid="timeline-ruler"
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              className="h-7 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] relative cursor-ew-resize shrink-0"
            >
              {/* In/Out Highlight Band */}
              {inPct !== null && outPct !== null && outPct > inPct && (
                <div
                  style={{ left: `${inPct}%`, width: `${outPct - inPct}%` }}
                  className="absolute inset-y-0 bg-[#31a8ff]/20 border-x border-[#31a8ff]/70 pointer-events-none"
                />
              )}

              {/* Ruler Ticks */}
              {ticks.map((tick) => {
                const leftPct = (tick.timeSec / safeTotal) * 100;
                if (leftPct > 99.6) return null;
                return (
                  <div
                    key={tick.timeSec}
                    style={{ left: `${leftPct}%` }}
                    className="absolute bottom-0 flex flex-col items-start pointer-events-none"
                  >
                    {tick.isMajor && tick.label && (
                      <span className="text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)] pl-1 leading-none mb-0.5">
                        {tick.label}
                      </span>
                    )}
                    <span
                      className={`w-px ${
                        tick.isMajor ? 'h-2.5 bg-[var(--studio-border-strong)]' : 'h-1.5 bg-[var(--studio-border)]'
                      }`}
                    />
                  </div>
                );
              })}

              {/* Timeline Markers */}
              {markers.map((mk) => {
                const leftPct = Math.max(0, Math.min(98, (mk.timeSec / safeTotal) * 100));
                const alignClass =
                  leftPct < 5 ? 'translate-x-0' : leftPct > 94 ? '-translate-x-full' : '-translate-x-1/2';
                return (
                  <button
                    key={mk.id}
                    type="button"
                    data-testid={`timeline-marker-${mk.id}`}
                    style={{ left: `${leftPct < 1 ? 1 : leftPct}%`, borderColor: mk.color }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSeek(mk.timeSec);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onRemoveMarker(mk.id);
                    }}
                    title={`${mk.label} (${mk.timeSec.toFixed(1)}s) — Click to jump, double-click to remove`}
                    className={`absolute top-0.5 ${alignClass} z-20 px-1 py-0.5 rounded-[2px] bg-[#111827]/95 border text-[8.5px] font-medium text-white leading-none whitespace-nowrap hover:brightness-125`}
                  >
                    {mk.label}
                  </button>
                );
              })}
            </div>

            {/* 2. Track V2 Lane: B-Roll & Picture-in-Picture Overlays */}
            <div
              data-testid="timeline-track-v2"
              className={`h-9 border-b border-[var(--studio-border)]/70 relative flex items-center px-1 ${
                v2Track?.visible ? '' : 'opacity-40'
              }`}
            >
              {brollClips.length === 0 ? (
                <button
                  type="button"
                  data-testid="timeline-add-broll-btn"
                  onClick={onAddQuickBroll}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] text-[var(--studio-ink-muted)] hover:text-purple-300 hover:bg-purple-500/10 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add B-Roll / Picture-in-Picture overlay (Track V2)</span>
                </button>
              ) : (
                brollClips.map((ov) => {
                  const leftPct = Math.max(0, Math.min(96, (ov.startSec / safeTotal) * 100));
                  const widthPct = Math.max(8, Math.min(100 - leftPct, (ov.durationSec / safeTotal) * 100));
                  return (
                    <div
                      key={ov.id}
                      data-testid={`timeline-broll-${ov.id}`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className="absolute top-1 bottom-1 rounded-[3px] bg-purple-950/75 border border-purple-400/55 px-2 flex items-center justify-between gap-1 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => onCycleBrollLayout(ov.id)}
                        title="Click to cycle layout (PiP corners, Split-Screen, Full Blend)"
                        className="min-w-0 text-left flex items-center gap-1.5 text-[10px] text-purple-100 hover:text-white truncate"
                      >
                        <span className="font-semibold truncate">{ov.name}</span>
                        <span className="font-mono text-[9px] text-purple-300 shrink-0">
                          {LAYOUT_SHORT[ov.layout]} · {ov.opacityPct}%
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${ov.name}`}
                        onClick={() => onRemoveBroll(ov.id)}
                        className="text-purple-300/75 hover:text-red-300 text-[10px] font-bold px-0.5 shrink-0"
                      >
                        ×
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* 3. Track V1 Lane: Main Multi-Clip Sequence with Edge Trim Handles & Drag Reorder */}
            <div
              data-testid="timeline-track-v1"
              className={`flex-1 min-h-[58px] border-b border-[var(--studio-border)]/70 relative flex items-stretch p-1 gap-0.5 ${
                v1Track?.visible ? '' : 'opacity-40'
              } ${toolMode === 'razor' ? 'cursor-crosshair' : ''}`}
            >
              {timelineSlots.map((slot, slotIdx) => {
                const isPrimary = slot.clip.id === selectedClipId;
                const isMultiSelected = selectedClipIds.includes(slot.clip.id);
                const widthPct = Math.max(
                  4,
                  (slot.effectiveDurationSec / safeTotal) * 100
                );
                const isDropTarget = dropTargetClipId === slot.clip.id && draggingClipId !== slot.clip.id;

                return (
                  <div
                    key={slot.clip.id}
                    data-testid={`video-clip-${slot.clip.id}`}
                    draggable={toolMode === 'select' && !v1Locked}
                    onDragStart={(e) => {
                      if (toolMode !== 'select' || v1Locked) return;
                      setDraggingClipId(slot.clip.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', slot.clip.id);
                    }}
                    onDragOver={(e) => {
                      if (!draggingClipId || draggingClipId === slot.clip.id) return;
                      e.preventDefault();
                      setDropTargetClipId(slot.clip.id);
                    }}
                    onDragLeave={() => {
                      if (dropTargetClipId === slot.clip.id) setDropTargetClipId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const src = draggingClipId || e.dataTransfer.getData('text/plain');
                      if (src && src !== slot.clip.id) {
                        onReorderClips(src, slot.clip.id);
                      }
                      setDraggingClipId(null);
                      setDropTargetClipId(null);
                    }}
                    onDragEnd={() => {
                      setDraggingClipId(null);
                      setDropTargetClipId(null);
                    }}
                    onClick={(e) => {
                      if (toolMode === 'razor' && !v1Locked) {
                        const clickSec = clientXToTimeSec(e.clientX, false);
                        onSeek(clickSec);
                        onSplitAtTime(clickSec);
                        return;
                      }
                      onSelectClip(slot.clip.id, e.shiftKey);
                      onSeek(slot.timelineStartSec);
                    }}
                    style={{
                      width: `${widthPct}%`,
                      borderTopColor: slot.clip.colorTag,
                    }}
                    className={`relative h-full min-w-[68px] rounded-[4px] border border-t-[3px] flex flex-col justify-between px-2.5 py-1 transition-colors overflow-hidden group ${
                      isPrimary
                        ? 'bg-[#162d47] border-[#31a8ff] text-white'
                        : isMultiSelected
                          ? 'bg-[#1a2840] border-sky-400/75 text-white'
                          : 'bg-[#141a26] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:border-[var(--studio-border-strong)]'
                    } ${isDropTarget ? 'ring-2 ring-amber-400' : ''}`}
                  >
                    {/* Left Trim Handle (Drag horizontally to trim In) */}
                    {toolMode === 'select' && !v1Locked && (
                      <div
                        data-testid={`clip-trim-in-${slot.clip.id}`}
                        onPointerDown={(e) => startEdgeTrimDrag(e, slot.clip.id, 'in')}
                        title="Drag to trim clip start (In)"
                        className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#31a8ff]/60 transition-colors z-10"
                      />
                    )}

                    {/* Right Trim Handle (Drag horizontally to trim Out) */}
                    {toolMode === 'select' && !v1Locked && (
                      <div
                        data-testid={`clip-trim-out-${slot.clip.id}`}
                        onPointerDown={(e) => startEdgeTrimDrag(e, slot.clip.id, 'out')}
                        title="Drag to trim clip end (Out)"
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#31a8ff]/60 transition-colors z-10"
                      />
                    )}

                    {/* Top row: Clip Name + Duration */}
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <span className="text-[11px] font-semibold truncate">
                        {slotIdx + 1}. {slot.clip.name}
                      </span>
                      <span className="text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)] shrink-0">
                        {slot.effectiveDurationSec.toFixed(1)}s
                      </span>
                    </div>

                    {/* Subtle Filmstrip Guide Marks */}
                    <div
                      aria-hidden="true"
                      className="flex items-center gap-1 opacity-25 pointer-events-none my-0.5"
                    >
                      {Array.from({ length: 8 }).map((_, i) => (
                        <span
                          key={i}
                          className="flex-1 h-1.5 rounded-[1px] bg-white/30"
                        />
                      ))}
                    </div>

                    {/* Bottom metadata: clean unboxed inline text */}
                    <div className="flex items-center gap-1.5 text-[9.5px] font-mono text-[var(--studio-ink-muted)] truncate">
                      <span>{slot.clip.speed}×</span>
                      {slot.clip.transitionInId !== 'tr-cut' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-300">
                            {slot.clip.transitionInId.replace('tr-', '')}
                          </span>
                        </>
                      )}
                      {slot.clip.vfxId !== 'vfx-none' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-sky-300">VFX</span>
                        </>
                      )}
                      {slot.clip.reversed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300">Reverse</span>
                        </>
                      )}
                      {slot.clip.muted && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-300">Muted</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 4. Track T1 Lane: Titles & Graphics */}
            <div
              data-testid="timeline-track-t1"
              className={`h-7 border-b border-[var(--studio-border)]/70 relative flex items-center px-1 ${
                t1Track?.visible ? '' : 'opacity-40'
              }`}
            >
              <button
                type="button"
                onClick={onOpenTitlesTab}
                className={`h-5 px-2.5 rounded-[3px] border text-[10px] flex items-center gap-2 transition-colors max-w-full truncate ${
                  titleOverlay.enabled
                    ? 'w-full bg-sky-950/65 border-sky-400/45 text-sky-100 hover:border-sky-300'
                    : 'bg-transparent border-transparent text-[var(--studio-ink-muted)] hover:text-sky-300 hover:bg-sky-500/10'
                }`}
              >
                <span className="font-medium truncate">
                  {titleOverlay.enabled
                    ? `${titleOverlay.headline || 'Untitled Title'} · ${titleOverlay.position}`
                    : '+ Add title or lower-third graphic (Track T1)'}
                </span>
              </button>
            </div>

            {/* 5. Track A1 Lane: Audio Waveform Envelope Track */}
            <div
              data-testid="timeline-track-a1"
              className={`h-10 relative flex items-center px-1.5 overflow-hidden ${
                a1Track?.muted ? 'opacity-45' : ''
              }`}
            >
              {/* Waveform SVG Background */}
              <div className="absolute inset-1 rounded-[3px] bg-[#0d1917] border border-emerald-500/25 overflow-hidden flex items-center px-1 gap-[2px] pointer-events-none">
                {waveformBars.map((amp, i) => (
                  <span
                    key={i}
                    style={{ height: `${a1Track?.muted ? 8 : Math.round(amp * 82)}%` }}
                    className={`flex-1 rounded-[1px] ${
                      replaceWithStudioAudio ? 'bg-emerald-400/55' : 'bg-teal-400/40'
                    }`}
                  />
                ))}
              </div>

              <div className="relative z-10 w-full flex items-center justify-between gap-2 px-2">
                <span className="text-[10px] font-mono text-emerald-100/90 truncate drop-shadow">
                  {a1Track?.muted
                    ? 'A1 Audio Track Muted'
                    : replaceWithStudioAudio
                      ? `VEXORA Studio Track · ${studioTrackTitle}`
                      : `Sequence Source Audio · ${clips.length} ${clips.length === 1 ? 'clip' : 'clips'}`}
                </span>
                <button
                  type="button"
                  disabled={!hasStudioAudio}
                  onClick={onToggleStudioAudio}
                  className={`px-2 py-0.5 rounded-[3px] text-[10px] font-medium border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                    replaceWithStudioAudio
                      ? 'bg-emerald-500/30 border-emerald-400/70 text-emerald-100'
                      : 'bg-[#0b121c]/90 border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)] hover:text-white'
                  }`}
                >
                  {replaceWithStudioAudio
                    ? 'Using Studio Track'
                    : hasStudioAudio
                      ? 'Use Studio Track'
                      : 'No Studio Audio'}
                </button>
              </div>
            </div>

            {/* Full-Height Playhead Needle Spanning All Tracks */}
            <div
              data-testid="timeline-playhead-needle"
              style={{ left: `${playheadPct}%` }}
              className="absolute top-0 bottom-0 w-0 pointer-events-none z-30"
            >
              <div className="w-2.5 h-3 -ml-[5px] bg-[#31a8ff] rounded-b-[2px] shadow" />
              <div className="w-[1.5px] -ml-[0.75px] h-full bg-[#31a8ff] shadow-[0_0_6px_rgba(49,168,255,0.85)]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

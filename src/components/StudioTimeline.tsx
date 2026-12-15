import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Crop,
  Grid3x3,
  Maximize2,
  Minimize2,
  Magnet,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  SkipBack,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AudioTrimRange, LyricCue, TimelineMarker } from '../types';
import {
  DEFAULT_AUDIO_TRIM,
  resolveAudioTrimRange,
  updateAudioTrimEnd,
  updateAudioTrimStart,
} from '../utils/audioTrim';
import { formatPhaseOffsetMs } from '../utils/beatAlignment';
import { formatTimecode } from '../utils/lyrics';
import {
  addLyricCueWithBeatGrid,
  formatBeatGridSnapLabel,
  moveLyricCueWithBeatGrid,
  resizeLyricCueWithBeatGrid,
  resolveCombinedBeatPhaseMs,
  splitLyricCueWithBeatGrid,
  type LyricGridDivision,
} from '../utils/lyricBeatGrid';
import {
  TIMELINE_PLAYBACK_RATES,
  addTimelineMarker,
  buildTimelineBeatGrid,
  findCueAtTime,
  generateTimelineRulerTicks,
  getWindowPercentForTime,
  snapTimeToTimelineTargets,
  stepBeatTime,
  stepFrameTime,
  type SnapTargetCandidate,
  type TimelinePlaybackRate,
} from '../utils/timelineEditor';
import {
  WAVEFORM_ZOOM_LEVELS,
  getPlayheadPctInWindow,
  getWaveformWindow,
  scrubRatioToTime,
  slicePeaksForWindow,
} from '../utils/waveformZoom';
import {
  EMPTY_AB_LOOP,
  isABLoopActive,
  setABLoopPoint,
  type ABLoopRegion,
} from '../utils/studioWorkflow';
import { KeyboardShortcutsPopover } from './KeyboardShortcutsPopover';
import { PanelResizeHandle } from './PanelResizeHandle';
import {
  applyPaneDelta,
  applySplitRatioDelta,
  DEFAULT_STUDIO_PANEL_LAYOUT,
  PANEL_LAYOUT_RESET_EVENT,
} from '../utils/panelLayout';

interface StudioTimelineProps {
  currentTime: number;
  duration: number;
  waveformPeaks: number[];
  audioTrim: AudioTrimRange;
  onChangeAudioTrim: (next: AudioTrimRange) => void;
  cues: LyricCue[];
  onUpdateCues: (nextCues: LyricCue[]) => void;
  markers: TimelineMarker[];
  onUpdateMarkers: (nextMarkers: TimelineMarker[]) => void;
  bpm: number;
  beatOriginSec?: number;
  beatPhaseOffsetMs: number;
  snapToGrid?: boolean;
  onToggleSnapToGrid?: () => void;
  gridDivision?: LyricGridDivision;
  exportFps: number;
  isPlaying: boolean;
  isMuted: boolean;
  isLooping: boolean;
  playbackRate: TimelinePlaybackRate;
  onChangePlaybackRate: (rate: TimelinePlaybackRate) => void;
  onTogglePlay: () => void;
  onSeek: (rawTimeSec: number) => void;
  onToggleMute: () => void;
  onToggleLoop?: () => void;
  isShortcutsOpen: boolean;
  onToggleShortcuts: () => void;
  onCloseShortcuts: () => void;
  abLoop?: ABLoopRegion;
  onChangeABLoop?: (next: ABLoopRegion) => void;
  detectedBeatPeaks?: ReadonlyArray<{ timeSec: number; strength: number; isDownbeat: boolean }>;
  fillContainer?: boolean;
  isHeightExpanded?: boolean;
  onToggleHeightExpand?: () => void;
}

type DragSession =
  | { kind: 'scrub' }
  | { kind: 'trim-start' }
  | { kind: 'trim-end' }
  | { kind: 'cue-move'; cueId: string; grabOffsetSec: number; cueSpanSec: number }
  | { kind: 'cue-start'; cueId: string }
  | { kind: 'cue-end'; cueId: string };

export function StudioTimeline({
  currentTime,
  duration,
  waveformPeaks,
  audioTrim,
  onChangeAudioTrim,
  cues,
  onUpdateCues,
  markers,
  onUpdateMarkers,
  bpm,
  beatOriginSec = 0,
  beatPhaseOffsetMs,
  snapToGrid: controlledSnapToGrid,
  onToggleSnapToGrid,
  gridDivision = 'beat',
  exportFps,
  isPlaying,
  isMuted,
  isLooping,
  playbackRate,
  onChangePlaybackRate,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onToggleLoop,
  isShortcutsOpen,
  onToggleShortcuts,
  onCloseShortcuts,
  abLoop = EMPTY_AB_LOOP,
  onChangeABLoop,
  detectedBeatPeaks = [],
  fillContainer = false,
  isHeightExpanded,
  onToggleHeightExpand,
}: StudioTimelineProps) {
  const lanesRef = useRef<HTMLDivElement>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const dragStartXRef = useRef<number>(0);
  const dragMovedRef = useRef<boolean>(false);

  const [zoomIdx, setZoomIdx] = useState<number>(0);
  const [localSnapEnabled, setLocalSnapEnabled] = useState<boolean>(true);
  const [showBeatGrid, setShowBeatGrid] = useState<boolean>(true);
  const [localExpanded, setLocalExpanded] = useState<boolean>(false);
  const isExpanded = isHeightExpanded ?? localExpanded;
  const toggleExpanded = onToggleHeightExpand ?? (() => setLocalExpanded((v) => !v));
  const [selectedCueId, setSelectedCueId] = useState<string | null>(null);
  const [snapBadge, setSnapBadge] = useState<string | null>(null);
  const [trackHeaderPx, setTrackHeaderPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTrackHeaderPx
  );
  const [audioTrackPct, setAudioTrackPct] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.visualizerAudioTrackPct
  );
  const trackHeaderDragStartRef = useRef<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTrackHeaderPx
  );
  const trackRatioDragStartRef = useRef<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.visualizerAudioTrackPct
  );
  const trackStackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleReset = () => {
      setTrackHeaderPx(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTrackHeaderPx);
      setAudioTrackPct(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerAudioTrackPct);
    };
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
  }, []);

  const snapEnabled = controlledSnapToGrid ?? localSnapEnabled;
  const toggleSnapEnabled = onToggleSnapToGrid ?? (() => setLocalSnapEnabled((v) => !v));

  const zoomLevel = WAVEFORM_ZOOM_LEVELS[zoomIdx] ?? 1;
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const combinedBeatPhaseMs = useMemo(
    () => resolveCombinedBeatPhaseMs(bpm, beatOriginSec, beatPhaseOffsetMs),
    [bpm, beatOriginSec, beatPhaseOffsetMs]
  );
  const beatGridConfig = useMemo(
    () => ({
      bpm,
      beatOriginSec,
      beatPhaseOffsetMs,
      division: gridDivision,
      duration: safeDuration,
    }),
    [bpm, beatOriginSec, beatPhaseOffsetMs, gridDivision, safeDuration]
  );

  const resolvedTrim = useMemo(
    () => resolveAudioTrimRange(audioTrim, safeDuration),
    [audioTrim, safeDuration]
  );

  const waveformWindow = useMemo(
    () => getWaveformWindow(safeDuration, currentTime, zoomLevel),
    [safeDuration, currentTime, zoomLevel]
  );

  const visiblePeaks = useMemo(
    () => slicePeaksForWindow(waveformPeaks, waveformWindow.startRatio, waveformWindow.endRatio, 140),
    [waveformPeaks, waveformWindow.startRatio, waveformWindow.endRatio]
  );

  const rulerTicks = useMemo(() => generateTimelineRulerTicks(waveformWindow), [waveformWindow]);
  const beatGrid = useMemo(
    () =>
      showBeatGrid
        ? buildTimelineBeatGrid(waveformWindow, bpm, combinedBeatPhaseMs, 160, gridDivision)
        : null,
    [showBeatGrid, waveformWindow, bpm, combinedBeatPhaseMs, gridDivision]
  );
  const beatMarkers = beatGrid?.markers ?? [];
  const beatStrideLabel = beatGrid
    ? beatGrid.strideBeats === 0.5
      ? '1/2 Beat'
      : beatGrid.strideBeats === 1
        ? '1 Beat'
        : beatGrid.strideBeats === 4
          ? '1 Bar'
          : `${beatGrid.strideBeats / 4} Bars`
    : null;

  const progressPct = getPlayheadPctInWindow(currentTime, waveformWindow);
  const trimStartPct = getWindowPercentForTime(resolvedTrim.startSec, waveformWindow);
  const trimEndPct = getWindowPercentForTime(resolvedTrim.endSec, waveformWindow);
  const clampedTrimStartPct = Math.max(0, Math.min(100, trimStartPct));
  const clampedTrimEndPct = Math.max(clampedTrimStartPct, Math.min(100, trimEndPct));
  const abLoopActive = isABLoopActive(abLoop);
  const abStartPct =
    abLoop.startSec !== null ? getWindowPercentForTime(abLoop.startSec, waveformWindow) : null;
  const abEndPct =
    abLoop.endSec !== null ? getWindowPercentForTime(abLoop.endSec, waveformWindow) : null;

  const activeCueUnderPlayhead = useMemo(
    () => findCueAtTime(cues, currentTime),
    [cues, currentTime]
  );
  const selectedCue = useMemo(
    () => cues.find((c) => c.id === selectedCueId) ?? null,
    [cues, selectedCueId]
  );

  const canSplitAtPlayhead = useMemo(
    () =>
      cues.some(
        (c) => currentTime > c.startTime + 0.15 && currentTime < c.endTime - 0.15
      ),
    [cues, currentTime]
  );

  const buildSnapTargets = (excludeCueId?: string): SnapTargetCandidate[] => {
    const targets: SnapTargetCandidate[] = [
      { timeSec: resolvedTrim.startSec, kind: 'trim' },
      { timeSec: resolvedTrim.endSec, kind: 'trim' },
    ];
    for (const marker of markers) {
      targets.push({ timeSec: marker.timeSec, kind: 'marker' });
    }
    for (const cue of cues) {
      if (cue.id === excludeCueId) continue;
      targets.push({ timeSec: cue.startTime, kind: 'cue' });
      targets.push({ timeSec: cue.endTime, kind: 'cue' });
    }
    return targets;
  };

  const clientXToTimelineTime = (
    clientX: number,
    options?: { allowSnap?: boolean; excludeCueId?: string }
  ): number => {
    const el = lanesRef.current;
    if (!el || safeDuration <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const rawTime = scrubRatioToTime(ratio, waveformWindow);
    if (!options?.allowSnap) return rawTime;

    const snapped = snapTimeToTimelineTargets({
      rawTime,
      duration: safeDuration,
      windowDuration: waveformWindow.windowDuration,
      bpm,
      phaseOffsetMs: combinedBeatPhaseMs,
      snapEnabled,
      extraTargets: buildSnapTargets(options.excludeCueId),
      trackWidthPx: rect.width,
      thresholdPx: 9,
    });
    setSnapBadge(snapped.snapped ? `Snapped (${snapped.snappedKind})` : null);
    return snapped.timeSec;
  };

  const startDrag = (session: DragSession, e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || safeDuration <= 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragSessionRef.current = session;
    dragStartXRef.current = e.clientX;
    dragMovedRef.current = false;

    if (session.kind === 'scrub') {
      onSeek(clientXToTimelineTime(e.clientX, { allowSnap: false }));
    }
  };

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const session = dragSessionRef.current;
    if (!session || safeDuration <= 0) return;
    if (Math.abs(e.clientX - dragStartXRef.current) > 3) {
      dragMovedRef.current = true;
    }

    if (session.kind === 'scrub') {
      onSeek(clientXToTimelineTime(e.clientX, { allowSnap: false }));
      return;
    }

    if (session.kind === 'trim-start') {
      const targetTime = clientXToTimelineTime(e.clientX, { allowSnap: true });
      onChangeAudioTrim(updateAudioTrimStart(audioTrim, targetTime, safeDuration));
      return;
    }

    if (session.kind === 'trim-end') {
      const targetTime = clientXToTimelineTime(e.clientX, { allowSnap: true });
      onChangeAudioTrim(updateAudioTrimEnd(audioTrim, targetTime, safeDuration));
      return;
    }

    if (session.kind === 'cue-move') {
      const rawPointerTime = clientXToTimelineTime(e.clientX, { allowSnap: false });
      const proposedStart = rawPointerTime - session.grabOffsetSec;
      const moved = moveLyricCueWithBeatGrid({
        cues,
        cueId: session.cueId,
        proposedStartSec: proposedStart,
        grid: beatGridConfig,
        snapEnabled,
      });
      setSnapBadge(moved.snap ? formatBeatGridSnapLabel(moved.snap, gridDivision) : null);
      onUpdateCues(moved.cues);
      return;
    }

    if (session.kind === 'cue-start') {
      const rawTime = clientXToTimelineTime(e.clientX, { allowSnap: false });
      const resized = resizeLyricCueWithBeatGrid({
        cues,
        cueId: session.cueId,
        edge: 'start',
        proposedTimeSec: rawTime,
        grid: beatGridConfig,
        snapEnabled,
      });
      setSnapBadge(resized.snap ? formatBeatGridSnapLabel(resized.snap, gridDivision) : null);
      onUpdateCues(resized.cues);
      return;
    }

    if (session.kind === 'cue-end') {
      const rawTime = clientXToTimelineTime(e.clientX, { allowSnap: false });
      const resized = resizeLyricCueWithBeatGrid({
        cues,
        cueId: session.cueId,
        edge: 'end',
        proposedTimeSec: rawTime,
        grid: beatGridConfig,
        snapEnabled,
      });
      setSnapBadge(resized.snap ? formatBeatGridSnapLabel(resized.snap, gridDivision) : null);
      onUpdateCues(resized.cues);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragSessionRef.current) return;
    dragSessionRef.current = null;
    setSnapBadge(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleSetInAtPlayhead = () => {
    if (safeDuration <= 0) return;
    onChangeAudioTrim(updateAudioTrimStart(audioTrim, currentTime, safeDuration));
  };

  const handleSetOutAtPlayhead = () => {
    if (safeDuration <= 0) return;
    onChangeAudioTrim(updateAudioTrimEnd(audioTrim, currentTime, safeDuration));
  };

  const handleTrimToCue = (cue: LyricCue) => {
    if (safeDuration <= 0) return;
    const withStart = updateAudioTrimStart(audioTrim, cue.startTime, safeDuration);
    onChangeAudioTrim(updateAudioTrimEnd(withStart, cue.endTime, safeDuration));
    onSeek(cue.startTime);
  };

  const handleSplitCue = () => {
    const res = splitLyricCueWithBeatGrid({
      cues,
      rawTimeSec: currentTime,
      grid: beatGridConfig,
      snapEnabled,
    });
    if (res.splitCueId) {
      onUpdateCues(res.cues);
      setSelectedCueId(res.splitCueId);
    }
  };

  const handleAddCue = () => {
    const res = addLyricCueWithBeatGrid({
      cues,
      rawTimeSec: currentTime,
      grid: beatGridConfig,
      snapEnabled,
    });
    onUpdateCues(res.cues);
    if (res.createdId) {
      setSelectedCueId(res.createdId);
    }
  };

  const handleAddMarker = () => {
    onUpdateMarkers(addTimelineMarker(markers, currentTime, safeDuration));
  };

  const handleDeleteSelectedCue = () => {
    if (!selectedCue) return;
    onUpdateCues(cues.filter((c) => c.id !== selectedCue.id));
    setSelectedCueId(null);
  };

  const handleZoomIn = () => {
    setZoomIdx((prev) => Math.min(WAVEFORM_ZOOM_LEVELS.length - 1, prev + 1));
  };

  const handleZoomOut = () => {
    setZoomIdx((prev) => Math.max(0, prev - 1));
  };

  const trimCueTarget = selectedCue ?? activeCueUnderPlayhead;

  return (
    <div
      data-testid="studio-timeline"
      className={`${
        fillContainer ? 'h-full flex flex-col overflow-hidden' : 'border-t-[2px] border-[var(--studio-frame)]'
      } bg-[var(--studio-panel)] select-none`}
    >
      {/* Adobe Premiere Pro Timeline Docked Panel Tab Strip */}
      <div className="h-[30px] shrink-0 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between pr-3 gap-2 text-[11px] text-[var(--studio-ink-muted)]">
        <div className="flex items-center h-full min-w-0 gap-2.5">
          <div className="adobe-panel-tab shrink-0">
            <span>Timeline</span>
          </div>
          {showBeatGrid && beatGrid && (
            <span
              data-testid="timeline-beat-grid-readout"
              className="hidden md:inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-[var(--studio-ink-muted)] shrink-0"
            >
              <span className="text-[var(--studio-ink-secondary)]">{Math.round(beatGrid.effectiveBpm)} BPM</span>
              {beatPhaseOffsetMs !== 0 && (
                <span className="text-[var(--studio-accent-strong)]">{formatPhaseOffsetMs(beatPhaseOffsetMs)}</span>
              )}
              {beatStrideLabel && beatGrid.strideBeats !== 1 && (
                <span>· {beatStrideLabel}</span>
              )}
            </span>
          )}
          {resolvedTrim.isTrimmed && (
            <span
              data-testid="stage-trim-readout"
              className="font-mono text-[10.5px] tabular-nums text-[var(--studio-accent-strong)] truncate"
            >
              Trim {formatTimecode(resolvedTrim.startSec)}–{formatTimecode(resolvedTrim.endSec)} (
              {resolvedTrim.trimmedDuration.toFixed(1)}s)
            </span>
          )}
          {zoomLevel > 1 && (
            <span
              data-testid="waveform-window-range"
              className="font-mono text-[10px] tabular-nums text-[var(--studio-ink-muted)] hidden sm:inline shrink-0"
            >
              · {formatTimecode(waveformWindow.startTime)}–{formatTimecode(waveformWindow.endTime)}
            </span>
          )}
          {snapBadge && (
            <span className="font-mono text-[10px] text-[var(--studio-accent-strong)] shrink-0">{snapBadge}</span>
          )}
        </div>

        {/* Right Timeline View Controls: Snap, Beat Grid, Zoom, Expand */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
              type="button"
              data-testid="timeline-snap-btn"
              aria-pressed={snapEnabled}
              onClick={toggleSnapEnabled}
              title="Snap to Grid: align lyric cues and trim handles to detected audio beats"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                snapEnabled
                  ? 'bg-[var(--studio-accent)]/12 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/40'
                  : 'bg-[var(--studio-bg)] text-[#a0a5b4] border-[rgba(234,241,255,0.11)] hover:text-[#f5f5f8]'
              }`}
            >
              <Magnet className="w-3 h-3" aria-hidden="true" />
              <span className="hidden sm:inline">Snap to Grid</span>
              <span className="sm:hidden">Snap</span>
            </button>

            <button
              type="button"
              data-testid="timeline-beat-grid-btn"
              aria-pressed={showBeatGrid}
              onClick={() => setShowBeatGrid((v) => !v)}
              title={`Toggle vertical beat grid overlay (${Math.round(bpm)} BPM · ${formatPhaseOffsetMs(beatPhaseOffsetMs)})`}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                showBeatGrid
                  ? 'bg-[var(--studio-accent)]/14 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/45'
                  : 'bg-[var(--studio-bg)] text-[var(--studio-ink-muted)] border-[var(--studio-border)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Grid3x3 className="w-3 h-3" aria-hidden="true" />
              <span className="hidden sm:inline">Beat Grid</span>
              <span className="sm:hidden">Grid</span>
            </button>

            <div className="flex items-center gap-0.5 pl-1 border-l border-[rgba(234,241,255,0.1)]">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomIdx === 0}
                aria-label="Zoom out waveform"
                data-testid="waveform-zoom-out"
                className="p-1 rounded text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <span
                data-testid="waveform-zoom-level"
                className="w-8 text-center font-mono tabular-nums text-[#f5f5f8]"
              >
                {zoomLevel}x
              </span>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomIdx === WAVEFORM_ZOOM_LEVELS.length - 1}
                aria-label="Zoom in waveform"
                data-testid="waveform-zoom-in"
                className="p-1 rounded text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              {zoomIdx > 0 && (
                <button
                  type="button"
                  data-testid="timeline-zoom-fit-btn"
                  onClick={() => setZoomIdx(0)}
                  title="Reset timeline zoom to full track (1x)"
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono text-[var(--studio-accent-strong)] hover:bg-[var(--studio-accent)]/12 transition-colors"
                >
                  Fit
                </button>
              )}
            </div>

            <button
              type="button"
              data-testid="timeline-expand-btn"
              aria-pressed={isExpanded}
              aria-label={isExpanded ? 'Compact timeline tracks' : 'Expand timeline tracks'}
              title={isExpanded ? 'Compact timeline height' : 'Expand timeline tracks for fine editing'}
              onClick={toggleExpanded}
              className="p-1 rounded text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 transition-colors"
            >
              {isExpanded ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

      {/* Timeline Body: NLE Edit Tools + Multi-Track Workspace + Transport */}
      <div className={`px-3 py-2 ${fillContainer ? 'flex-1 min-h-0 flex flex-col gap-2 overflow-hidden' : 'space-y-2'}`}>
        <div className="shrink-0 text-[11px] text-[var(--studio-ink-muted)]">
          {/* Row 2: Direct NLE Edit Tools + Quick Marker Jumps */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              data-testid="timeline-set-in-btn"
              onClick={handleSetInAtPlayhead}
              title="Set Trim In point to playhead (I)"
              className="px-2 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] hover:text-[var(--studio-accent-strong)] border border-[rgba(234,241,255,0.12)] transition-colors whitespace-nowrap"
            >
              Set In <kbd className="font-mono text-[9px] text-[#7b8394] ml-0.5">I</kbd>
            </button>
            <button
              type="button"
              data-testid="timeline-set-out-btn"
              onClick={handleSetOutAtPlayhead}
              title="Set Trim Out point to playhead (O)"
              className="px-2 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] hover:text-[var(--studio-accent-strong)] border border-[rgba(234,241,255,0.12)] transition-colors whitespace-nowrap"
            >
              Set Out <kbd className="font-mono text-[9px] text-[#7b8394] ml-0.5">O</kbd>
            </button>
            {resolvedTrim.isTrimmed && (
              <button
                type="button"
                data-testid="timeline-trim-reset-btn"
                onClick={() => onChangeAudioTrim(DEFAULT_AUDIO_TRIM)}
                title="Reset audio trim to full song"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/35 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Reset Trim</span>
              </button>
            )}

            {onChangeABLoop && (
              <>
                <span className="h-3.5 w-px bg-[rgba(234,241,255,0.1)] mx-0.5" aria-hidden="true" />
                <button
                  type="button"
                  data-testid="timeline-set-loop-a-btn"
                  onClick={() =>
                    onChangeABLoop(setABLoopPoint(abLoop, 'A', currentTime, safeDuration))
                  }
                  title="Set A-B Loop start point at playhead"
                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] transition-colors whitespace-nowrap ${
                    abLoop.startSec !== null
                      ? 'bg-emerald-500/14 text-emerald-300 border-emerald-400/45'
                      : 'bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] border-[rgba(234,241,255,0.12)]'
                  }`}
                >
                  A
                </button>
                <button
                  type="button"
                  data-testid="timeline-set-loop-b-btn"
                  onClick={() =>
                    onChangeABLoop(setABLoopPoint(abLoop, 'B', currentTime, safeDuration))
                  }
                  title="Set A-B Loop end point at playhead"
                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] transition-colors whitespace-nowrap ${
                    abLoopActive
                      ? 'bg-emerald-500/14 text-emerald-300 border-emerald-400/45'
                      : 'bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] border-[rgba(234,241,255,0.12)]'
                  }`}
                >
                  B
                </button>
                {(abLoop.startSec !== null || abLoop.endSec !== null) && (
                  <button
                    type="button"
                    data-testid="timeline-clear-ab-btn"
                    onClick={() => onChangeABLoop(EMPTY_AB_LOOP)}
                    title="Clear A-B loop region"
                    className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-emerald-300 border border-emerald-400/35 font-mono text-[10px] whitespace-nowrap"
                  >
                    Clear A-B
                  </button>
                )}
              </>
            )}

            <span className="h-3.5 w-px bg-[rgba(234,241,255,0.1)] mx-0.5" aria-hidden="true" />

            <button
              type="button"
              data-testid="timeline-split-cue-btn"
              disabled={!canSplitAtPlayhead}
              onClick={handleSplitCue}
              title="Split lyric cue at playhead (S)"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.12)] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
            >
              <Scissors className="w-3 h-3 text-[#e273ee]" aria-hidden="true" />
              <span>Split Cue</span>
            </button>
            <button
              type="button"
              data-testid="timeline-add-cue-btn"
              onClick={handleAddCue}
              title="Insert new lyric cue block at playhead"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.12)] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Cue</span>
            </button>
            <button
              type="button"
              data-testid="timeline-add-marker-btn"
              onClick={handleAddMarker}
              title="Drop timeline bookmark marker at playhead (B)"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.12)] transition-colors whitespace-nowrap"
            >
              <BookmarkPlus className="w-3 h-3 text-[#facc15]" aria-hidden="true" />
              <span>Marker</span>
            </button>
            {trimCueTarget && (
              <button
                type="button"
                data-testid="timeline-trim-to-cue-btn"
                onClick={() => handleTrimToCue(trimCueTarget)}
                title="Trim audio clip to selected/active lyric cue range"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] hover:text-[var(--studio-accent-strong)] border border-[rgba(234,241,255,0.12)] transition-colors whitespace-nowrap"
              >
                <Crop className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Trim to Cue</span>
              </button>
            )}
            {selectedCue && (
              <button
                type="button"
                data-testid="timeline-delete-cue-btn"
                onClick={handleDeleteSelectedCue}
                aria-label="Delete selected lyric cue"
                title="Delete selected cue"
                className="inline-flex items-center justify-center p-1 rounded bg-[var(--studio-bg)] hover:bg-rose-500/15 text-[#a0a5b4] hover:text-rose-300 border border-[rgba(234,241,255,0.12)] transition-colors"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>

          {markers.length > 0 && (
            <div className="flex items-center gap-1 font-mono text-[10px] shrink-0">
              {markers.slice(0, 4).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSeek(m.timeSec)}
                  title={`Jump to ${m.label} (${formatTimecode(m.timeSec)})`}
                  className="px-1.5 py-0.5 rounded bg-[#facc15]/12 text-[#facc15] border border-[#facc15]/30 hover:bg-[#facc15]/22 transition-colors whitespace-nowrap"
                >
                  {m.label} · {formatTimecode(m.timeSec)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Multi-Track NLE Workspace */}
      <div className={`rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] overflow-hidden ${fillContainer ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
        <div ref={trackStackRef} className={`flex ${fillContainer ? 'flex-1 min-h-0' : ''}`}>
          {/* Left Track Headers (Independently Resizable Width) */}
          <div
            data-testid="visualizer-track-headers-pane"
            style={{ width: `${trackHeaderPx}px` }}
            className="shrink-0 bg-[var(--studio-panel-header)] flex flex-col text-[10px] font-mono text-[var(--studio-ink-muted)]"
          >
            <div className="h-5 shrink-0 px-1.5 flex items-center border-b border-[var(--studio-border)]">
              Time
            </div>
            <div
              style={
                fillContainer
                  ? { flexGrow: audioTrackPct, flexBasis: 0 }
                  : undefined
              }
              className={`${
                fillContainer ? 'min-h-[34px]' : isExpanded ? 'h-16' : 'h-11'
              } px-1.5 flex items-center gap-1 border-b border-[var(--studio-border)] text-[var(--studio-accent-strong)]`}
            >
              <span className="px-1 py-0.5 rounded bg-[var(--studio-accent)]/20 text-[9px] font-bold leading-none">
                A1
              </span>
              <span className="truncate text-[9.5px] text-[var(--studio-ink-secondary)]">Audio</span>
            </div>
            {fillContainer && <div className="h-[7px] shrink-0 bg-[var(--studio-frame)]" aria-hidden="true" />}
            <div
              style={
                fillContainer
                  ? { flexGrow: Math.max(20, 100 - audioTrackPct), flexBasis: 0 }
                  : undefined
              }
              className={`${
                fillContainer ? 'min-h-[26px]' : isExpanded ? 'h-10' : 'h-7'
              } px-1.5 flex items-center gap-1 text-[#a992ff]`}
            >
              <span className="px-1 py-0.5 rounded bg-[#a992ff]/20 text-[9px] font-bold leading-none">
                T1
              </span>
              <span className="truncate text-[9.5px] text-[var(--studio-ink-secondary)]">Lyrics</span>
            </div>
          </div>

          <PanelResizeHandle
            orientation="vertical"
            ariaLabel="Resize visualizer timeline track headers width"
            testId="visualizer-resize-track-headers"
            valueNow={trackHeaderPx}
            valueMin={56}
            valueMax={180}
            onDragStart={() => {
              trackHeaderDragStartRef.current = trackHeaderPx;
            }}
            onDragDelta={(deltaPx) => {
              setTrackHeaderPx(applyPaneDelta(trackHeaderDragStartRef.current, deltaPx, 1, 56, 180));
            }}
            onReset={() => setTrackHeaderPx(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTrackHeaderPx)}
            onKeyboardStep={(stepPx) =>
              setTrackHeaderPx((prev) => applyPaneDelta(prev, stepPx, 1, 56, 180))
            }
          />

          {/* Right Scroll/Scrub Track Canvas */}
          <div
            ref={lanesRef}
            onWheel={(e) => {
              if (e.deltaY < 0) handleZoomIn();
              else if (e.deltaY > 0) handleZoomOut();
            }}
            className={`relative flex-1 min-w-0 overflow-hidden ${fillContainer ? 'flex flex-col' : ''}`}
          >
            {/* Track 0: Time Ruler + Markers */}
            <div
              data-testid="timeline-ruler"
              onPointerDown={(e) => startDrag({ kind: 'scrub' }, e)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className="relative h-5 shrink-0 border-b border-[rgba(234,241,255,0.08)] bg-[var(--studio-panel)] cursor-ew-resize"
            >
              {rulerTicks.map((tick, idx) => (
                <div
                  key={`${tick.timeSec}-${idx}`}
                  className="absolute bottom-0 pointer-events-none"
                  style={{ left: `${tick.pct}%` }}
                >
                  <div
                    className={`w-px ${
                      tick.major ? 'h-2.5 bg-[rgba(234,241,255,0.32)]' : 'h-1.5 bg-[rgba(234,241,255,0.12)]'
                    }`}
                  />
                  {tick.major && tick.pct < 94 && (
                    <span
                      className={`absolute bottom-2 ${
                        tick.pct < 2 ? 'left-2' : 'left-1'
                      } font-mono text-[9px] tabular-nums text-[#8d96aa] whitespace-nowrap`}
                    >
                      {tick.label}
                    </span>
                  )}
                </div>
              ))}

              {/* Dropped Timeline Bookmark Markers */}
              {markers.map((marker) => {
                const pct = getWindowPercentForTime(marker.timeSec, waveformWindow);
                if (pct < 0 || pct > 100) return null;
                return (
                  <div
                    key={marker.id}
                    data-testid={`timeline-marker-${marker.id}`}
                    className="group absolute top-0 bottom-0 z-20 hover:z-30 focus-within:z-30 -translate-x-1/2 flex items-center"
                    style={{ left: `${pct}%` }}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center rounded-md bg-[#facc15] text-[#07090e] font-mono text-[9px] font-bold leading-tight shadow overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onSeek(marker.timeSec)}
                        title={`Jump to ${marker.label} (${formatTimecode(marker.timeSec)})`}
                        className="px-1 py-0.5 hover:bg-[#fde047] transition-colors"
                      >
                        {marker.label}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove marker ${marker.label}`}
                        title={`Remove ${marker.label}`}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onUpdateMarkers(markers.filter((m) => m.id !== marker.id));
                        }}
                        className="px-0.5 py-0.5 opacity-75 hover:opacity-100 hover:bg-[#eab308] transition-colors"
                      >
                        <X className="w-2.5 h-2.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Track 1: Audio Waveform + Draggable In/Out Trim Brackets */}
            <div
              role="slider"
              tabIndex={0}
              aria-label="Audio playback timeline"
              aria-valuemin={0}
              aria-valuemax={Math.round(safeDuration)}
              aria-valuenow={Math.round(currentTime)}
              data-testid="timeline-audio-lane"
              onPointerDown={(e) => startDrag({ kind: 'scrub' }, e)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={(e) => {
                const stepSec = Math.max(0.25, 2 / zoomLevel);
                if (e.key === 'ArrowRight') onSeek(Math.min(safeDuration, currentTime + stepSec));
                if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - stepSec));
              }}
              style={
                fillContainer
                  ? { flexGrow: audioTrackPct, flexBasis: 0 }
                  : undefined
              }
              className={`relative ${
                fillContainer ? 'min-h-[34px]' : isExpanded ? 'h-16' : 'h-11'
              } flex items-center gap-[2px] px-0.5 border-b border-[rgba(234,241,255,0.08)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]`}
            >
              {/* Waveform Bars */}
              {visiblePeaks.map((peak, idx) => {
                const barPct = (idx / Math.max(1, visiblePeaks.length - 1)) * 100;
                const insideTrim = barPct >= trimStartPct && barPct <= trimEndPct;
                const passed = barPct <= progressPct;
                return (
                  <div
                    key={idx}
                    className="flex-1 rounded-full pointer-events-none"
                    style={{
                      height: `${Math.round(peak * 82)}%`,
                      backgroundColor: !insideTrim
                        ? 'var(--studio-wave-bar-dim)'
                        : passed
                          ? 'var(--studio-wave-bar-active)'
                          : 'var(--studio-wave-bar)',
                    }}
                  />
                );
              })}

              {/* Detected Waveform Beat Peak Markers */}
              {detectedBeatPeaks.length > 0 && (
                <div
                  aria-hidden="true"
                  data-testid="timeline-beat-peaks-layer"
                  className="absolute inset-0 pointer-events-none"
                >
                  {detectedBeatPeaks.map((peak, idx) => {
                    if (
                      peak.timeSec < waveformWindow.startTime ||
                      peak.timeSec > waveformWindow.endTime
                    ) {
                      return null;
                    }
                    const pct = getWindowPercentForTime(peak.timeSec, waveformWindow);
                    return (
                      <span
                        key={idx}
                        className="absolute top-0 bottom-0"
                        style={{ left: `${pct}%` }}
                      >
                        <span
                          className="block rounded-full -translate-x-1/2"
                          style={{
                            width: peak.isDownbeat ? '4px' : '3px',
                            height: peak.isDownbeat ? '4px' : '3px',
                            marginTop: '2px',
                            backgroundColor: peak.isDownbeat
                              ? 'var(--studio-accent-strong)'
                              : 'var(--studio-ok)',
                            opacity: Math.max(0.45, Math.min(0.95, peak.strength)),
                          }}
                        />
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Dimmed Trimmed-Out Regions */}
              {clampedTrimStartPct > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-0 bg-[#05070b]/65 pointer-events-none"
                  style={{ width: `${clampedTrimStartPct}%` }}
                />
              )}
              {clampedTrimEndPct < 100 && (
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 right-0 bg-[#05070b]/65 pointer-events-none"
                  style={{ left: `${clampedTrimEndPct}%` }}
                />
              )}

              {/* Active Trim Selection Range Highlight */}
              <div
                aria-hidden="true"
                className="absolute top-0 bottom-0 border-y border-[var(--studio-accent)]/45 pointer-events-none"
                style={{
                  left: `${clampedTrimStartPct}%`,
                  width: `${Math.max(0, clampedTrimEndPct - clampedTrimStartPct)}%`,
                }}
              />

              {/* Active A-B Loop Region Highlight */}
              {abLoopActive && abStartPct !== null && abEndPct !== null && (
                <div
                  aria-hidden="true"
                  data-testid="timeline-ab-loop-highlight"
                  className="absolute top-0 bottom-0 bg-emerald-400/15 border-x-2 border-emerald-400/80 pointer-events-none z-10"
                  style={{
                    left: `${Math.max(0, Math.min(100, abStartPct))}%`,
                    width: `${Math.max(
                      0.5,
                      Math.min(100, abEndPct) - Math.max(0, Math.min(100, abStartPct))
                    )}%`,
                  }}
                />
              )}

              {/* Draggable Trim In Handle */}
              {trimStartPct >= -2 && trimStartPct <= 102 && (
                <button
                  type="button"
                  data-testid="timeline-trim-start-handle"
                  aria-label="Drag trim start handle"
                  title={`Trim Start: ${formatTimecode(resolvedTrim.startSec)}`}
                  onPointerDown={(e) => startDrag({ kind: 'trim-start' }, e)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-0 bottom-0 z-20 -translate-x-1/2 w-2.5 flex items-center justify-center cursor-ew-resize group"
                  style={{ left: `${Math.max(0, Math.min(100, trimStartPct))}%` }}
                >
                  <span className="w-1 h-full bg-[var(--studio-accent)] group-hover:w-1.5 transition-all rounded-r-sm shadow-[0_0_6px_rgba(0,216,255,0.7)]" />
                </button>
              )}

              {/* Draggable Trim Out Handle */}
              {trimEndPct >= -2 && trimEndPct <= 102 && (
                <button
                  type="button"
                  data-testid="timeline-trim-end-handle"
                  aria-label="Drag trim end handle"
                  title={`Trim End: ${formatTimecode(resolvedTrim.endSec)}`}
                  onPointerDown={(e) => startDrag({ kind: 'trim-end' }, e)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-0 bottom-0 z-20 -translate-x-1/2 w-2.5 flex items-center justify-center cursor-ew-resize group"
                  style={{ left: `${Math.max(0, Math.min(100, trimEndPct))}%` }}
                >
                  <span className="w-1 h-full bg-[var(--studio-accent)] group-hover:w-1.5 transition-all rounded-l-sm shadow-[0_0_6px_rgba(0,216,255,0.7)]" />
                </button>
              )}
            </div>

            {/* Independent Audio A1 <-> Lyrics T1 Track Height Splitter */}
            {fillContainer && (
              <PanelResizeHandle
                orientation="horizontal"
                ariaLabel="Resize Audio Waveform and Lyrics track heights"
                testId="visualizer-resize-tracks"
                valueNow={Math.round(audioTrackPct)}
                valueMin={25}
                valueMax={80}
                onDragStart={() => {
                  trackRatioDragStartRef.current = audioTrackPct;
                }}
                onDragDelta={(deltaPx) => {
                  const stackH = Math.max(
                    80,
                    (trackStackRef.current?.clientHeight ?? 140) - 27
                  );
                  setAudioTrackPct(
                    applySplitRatioDelta(trackRatioDragStartRef.current, deltaPx, stackH, 25, 80)
                  );
                }}
                onReset={() => setAudioTrackPct(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerAudioTrackPct)}
                onKeyboardStep={(stepPx) => {
                  const stackH = Math.max(
                    80,
                    (trackStackRef.current?.clientHeight ?? 140) - 27
                  );
                  setAudioTrackPct((prev) => applySplitRatioDelta(prev, stepPx, stackH, 25, 80));
                }}
              />
            )}

            {/* Track 2: Synced Lyric Cue Clips (Draggable & Edge-Resizable) */}
            <div
              data-testid="timeline-lyrics-lane"
              style={
                fillContainer
                  ? { flexGrow: Math.max(20, 100 - audioTrackPct), flexBasis: 0 }
                  : undefined
              }
              onPointerDown={(e) => {
                setSelectedCueId(null);
                startDrag({ kind: 'scrub' }, e);
              }}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className={`relative ${
                fillContainer ? 'min-h-[26px]' : isExpanded ? 'h-10' : 'h-7'
              } bg-[#06080d] overflow-hidden`}
            >
              {cues.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[10px] text-[#7b8394]">
                  No lyric cues — click + Cue to add at playhead
                </div>
              ) : (
                cues.map((cue) => {
                  const leftPct = getWindowPercentForTime(cue.startTime, waveformWindow);
                  const rightPct = getWindowPercentForTime(cue.endTime, waveformWindow);
                  if (rightPct < 0 || leftPct > 100) return null;

                  const clampedLeft = Math.max(0, leftPct);
                  const clampedRight = Math.min(100, rightPct);
                  const widthPct = Math.max(1.2, clampedRight - clampedLeft);
                  const isActive =
                    currentTime >= cue.startTime && currentTime <= cue.endTime;
                  const isSelected = selectedCueId === cue.id;

                  return (
                    <div
                      key={cue.id}
                      data-testid={`timeline-cue-block-${cue.id}`}
                      onPointerDown={(e) => {
                        setSelectedCueId(cue.id);
                        const grabTime = clientXToTimelineTime(e.clientX, { allowSnap: false });
                        startDrag(
                          {
                            kind: 'cue-move',
                            cueId: cue.id,
                            grabOffsetSec: grabTime - cue.startTime,
                            cueSpanSec: Math.max(0.3, cue.endTime - cue.startTime),
                          },
                          e
                        );
                      }}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCueId(cue.id);
                        if (!dragMovedRef.current) {
                          onSeek(cue.startTime);
                        }
                      }}
                      title={`${cue.text} (${formatTimecode(cue.startTime)} → ${formatTimecode(
                        cue.endTime
                      )})`}
                      className={`group absolute top-1 bottom-1 rounded-md border px-1.5 flex items-center overflow-hidden cursor-grab active:cursor-grabbing transition-colors ${
                        isSelected
                          ? 'bg-[#e273ee]/25 border-[#e273ee] text-[#f5f5f8] z-10'
                          : isActive
                            ? 'bg-[var(--studio-accent)]/22 border-[var(--studio-accent)]/70 text-[#f5f5f8]'
                            : 'bg-[#141925] hover:bg-[#1a2030] border-[rgba(234,241,255,0.18)] text-[#cbd3e3]'
                      }`}
                      style={{
                        left: `${clampedLeft}%`,
                        width: `${widthPct}%`,
                      }}
                    >
                      {/* Left Edge Resize Handle */}
                      <span
                        data-testid={`timeline-cue-resize-start-${cue.id}`}
                        onPointerDown={(e) => {
                          setSelectedCueId(cue.id);
                          startDrag({ kind: 'cue-start', cueId: cue.id }, e);
                        }}
                        onPointerMove={moveDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[var(--studio-accent)]/60"
                      />

                      <span className="truncate text-[10px] font-medium px-0.5 pointer-events-none">
                        {cue.text || 'Empty cue'}
                      </span>

                      {/* Right Edge Resize Handle */}
                      <span
                        data-testid={`timeline-cue-resize-end-${cue.id}`}
                        onPointerDown={(e) => {
                          setSelectedCueId(cue.id);
                          startDrag({ kind: 'cue-end', cueId: cue.id }, e);
                        }}
                        onPointerMove={moveDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-[var(--studio-accent)]/60"
                      />
                    </div>
                  );
                })
              )}
            </div>

            {/* Unified Full-Height Faint Vertical Beat Grid Overlay (Ruler + Audio + Lyrics) */}
            {showBeatGrid && beatGrid && beatMarkers.length > 0 && (
              <div
                aria-hidden="true"
                data-testid="timeline-beat-grid-overlay"
                data-bpm={Math.round(beatGrid.effectiveBpm)}
                data-phase-offset-ms={beatGrid.phaseOffsetMs}
                data-stride-beats={beatGrid.strideBeats}
                data-division={gridDivision}
                data-marker-count={beatMarkers.length}
                className="pointer-events-none absolute inset-0 z-[15] overflow-hidden"
              >
                {beatMarkers.map((beat, idx) => (
                  <div
                    key={`grid-${beat.timeSec}-${idx}`}
                    data-beat-kind={
                      beat.isDownbeat ? 'downbeat' : beat.isSubBeat ? 'subbeat' : 'beat'
                    }
                    data-beat-time={beat.timeSec}
                    className={`absolute top-0 bottom-0 w-px ${
                      beat.isDownbeat
                        ? 'bg-[#e273ee]/[0.20]'
                        : beat.isSubBeat
                          ? 'bg-[rgba(234,241,255,0.055)]'
                          : 'bg-[#00d8ff]/[0.10]'
                    }`}
                    style={{ left: `${beat.pct}%` }}
                  >
                    {beat.isDownbeat && (
                      <span className="block w-[2px] h-1.5 -ml-[0.5px] bg-[#e273ee]/55 rounded-b-[1px]" />
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Unified Multi-Track Playhead Needle */}
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-0.5 bg-[#e273ee] shadow-[0_0_8px_rgba(226,115,238,0.85)] pointer-events-none z-30"
              style={{ left: `${progressPct}%` }}
            >
              <div className="w-2.5 h-2 -translate-x-1 bg-[#e273ee] rounded-b-[2px]" />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Transport, Frame/Beat Step, Speed & Timecode Row */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSeek(resolvedTrim.isTrimmed ? resolvedTrim.startSec : 0)}
            aria-label="Jump to start"
            title={resolvedTrim.isTrimmed ? 'Jump to Trim Start' : 'Jump to track start'}
            className="p-1.5 rounded-lg text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
          >
            <SkipBack className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="timeline-step-beat-back"
            onClick={() =>
              onSeek(stepBeatTime(currentTime, -1, bpm, combinedBeatPhaseMs, safeDuration))
            }
            aria-label="Previous beat"
            title="Jump backward 1 beat"
            className="hidden sm:inline-flex p-1.5 rounded-lg text-[#a0a5b4] hover:text-[var(--studio-accent-strong)] hover:bg-white/8 transition-colors"
          >
            <ChevronsLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="timeline-step-frame-back"
            onClick={() => onSeek(stepFrameTime(currentTime, -1, exportFps, safeDuration))}
            aria-label="Previous frame"
            title="Step -1 frame (,)"
            className="hidden md:inline-flex p-1.5 rounded-lg text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
            data-testid="play-toggle-btn"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11.5px] font-semibold border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
              isPlaying
                ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)]'
                : 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border-[var(--studio-border-strong)] hover:bg-[var(--studio-hover)] hover:border-[var(--studio-accent)]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="timeline-step-frame-fwd"
            onClick={() => onSeek(stepFrameTime(currentTime, 1, exportFps, safeDuration))}
            aria-label="Next frame"
            title="Step +1 frame (.)"
            className="hidden md:inline-flex p-1.5 rounded-lg text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="timeline-step-beat-fwd"
            onClick={() =>
              onSeek(stepBeatTime(currentTime, 1, bpm, combinedBeatPhaseMs, safeDuration))
            }
            aria-label="Next beat"
            title="Jump forward 1 beat"
            className="hidden sm:inline-flex p-1.5 rounded-lg text-[#a0a5b4] hover:text-[var(--studio-accent-strong)] hover:bg-white/8 transition-colors"
          >
            <ChevronsRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            data-testid="mute-toggle-btn"
            title="Mute / Unmute audio (M)"
            className={`p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
              isMuted
                ? 'text-[#e273ee] bg-[#e273ee]/12 hover:bg-[#e273ee]/20'
                : 'text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8'
            }`}
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {onToggleLoop && (
            <button
              type="button"
              onClick={onToggleLoop}
              aria-label={isLooping ? 'Disable clip loop' : 'Loop trimmed clip'}
              aria-pressed={isLooping}
              data-testid="loop-toggle-btn"
              title="Loop trimmed clip playback (L)"
              className={`p-1.5 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                isLooping
                  ? 'text-[var(--studio-accent-strong)] bg-[var(--studio-accent)]/12 hover:bg-[var(--studio-accent)]/20'
                  : 'text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8'
              }`}
            >
              <Repeat className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {/* Playback Speed Control */}
          <label className="hidden lg:inline-flex items-center gap-1 text-[11px] text-[#a0a5b4]">
            <span>Speed</span>
            <select
              data-testid="playback-rate-select"
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(e) => onChangePlaybackRate(Number(e.target.value) as TimelinePlaybackRate)}
              className="px-1.5 py-1 rounded-lg bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] font-mono text-[11px] text-[#f5f5f8] focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
            >
              {TIMELINE_PLAYBACK_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}x
                </option>
              ))}
            </select>
          </label>

          <KeyboardShortcutsPopover
            isOpen={isShortcutsOpen}
            onToggle={onToggleShortcuts}
            onClose={onCloseShortcuts}
          />

          <div
            data-testid="timeline-timecode"
            className="font-mono text-xs tabular-nums text-[var(--studio-ink-muted)]"
          >
            <span className="text-[var(--studio-accent-strong)] font-medium">{formatTimecode(currentTime)}</span>
            <span className="opacity-50 mx-1">/</span>
            <span>{formatTimecode(safeDuration)}</span>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

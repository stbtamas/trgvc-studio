import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  Camera,
  Crosshair,
  Frame,
  Magnet,
  Maximize2,
  Minimize2,
  Move,
  Music2,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Shuffle,
  Upload,
} from 'lucide-react';
import { ASPECT_RATIOS } from '../constants/presets';
import type {
  AspectRatioId,
  AudioMetrics,
  AudioTrimRange,
  ExportResolutionId,
  LyricCue,
  LyricPositionId,
  SafeAreaGuideMode,
  StageGridOverlayMode,
  TimelineMarker,
  VisualizerOffset,
  VisualizerTemplateId,
} from '../types';
import {
  BEAT_ALIGNMENT_LIMITS,
  clampBeatPhaseOffsetMs,
  formatPhaseOffsetMs,
} from '../utils/beatAlignment';
import {
  formatDetectedKeyIndicator,
  type DetectedMusicalKey,
} from '../utils/bpmAnalyzer';
import { getResolutionDimensions } from '../utils/exportResolution';
import {
  applyLyricDragDelta,
  clampLyricOffsetAxis,
  DEFAULT_LYRIC_OFFSET,
  formatLyricOffsetPct,
  isDefaultLyricPlacement,
  normalizeLyricOffset,
  resolveLyricAnchorNorm,
} from '../utils/lyricPosition';
import {
  computeBeatGuideMetrics,
  getVisualizerCenterNorm,
  snapOffsetToBeatGrid,
} from '../utils/snapBeatGuide';
import type { LyricGridDivision } from '../utils/lyricBeatGrid';
import type { TimelinePlaybackRate } from '../utils/timelineEditor';
import {
  applyCanvasDragDelta,
  clampVisualizerOffsetAxis,
  DEFAULT_VISUALIZER_OFFSET,
  formatVisualizerOffsetPct,
  isDefaultVisualizerOffset,
  normalizeVisualizerOffset,
} from '../utils/visualizerPosition';
import {
  clampVisualizerScale,
  stepVisualizerScale,
} from '../utils/visualizerChanges';
import type { ABLoopRegion, ABSlotId } from '../utils/studioWorkflow';
import { formatBarsBeatsTimecode } from '../utils/studioProSuite';
import {
  applyPaneDelta,
  DEFAULT_STUDIO_PANEL_LAYOUT,
  PANEL_LAYOUT_RESET_EVENT,
} from '../utils/panelLayout';
import { LiveAudioMeterStrip } from './LiveAudioMeterStrip';
import { PanelResizeHandle } from './PanelResizeHandle';
import { SnapBeatGuideOverlay, type StageDragTarget } from './SnapBeatGuideOverlay';
import { StageSafeAreaOverlay } from './StageSafeAreaOverlay';
import { StudioTimeline } from './StudioTimeline';

interface StagePreviewProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  aspectRatio: AspectRatioId;
  exportResolution: ExportResolutionId;
  exportFps: number;
  isPlaying: boolean;
  currentTime: number;
  rawCurrentTime?: number;
  duration: number;
  totalDuration: number;
  estimatedBpm: number;
  detectedKey?: DetectedMusicalKey | null;
  beatOriginSec?: number;
  isManualBpm?: boolean;
  beatPhaseOffsetMs?: number;
  onChangeBeatPhaseOffset?: (nextMs: number) => void;
  lyricSnapToGrid?: boolean;
  onToggleLyricSnapToGrid?: () => void;
  lyricGridDivision?: LyricGridDivision;
  subscribeBeatMetrics?: (listener: (metrics: AudioMetrics) => void) => () => void;
  isMuted: boolean;
  isLooping?: boolean;
  playbackRate: TimelinePlaybackRate;
  onChangePlaybackRate: (rate: TimelinePlaybackRate) => void;
  onToggleLoop?: () => void;
  showBeatGuide?: boolean;
  onToggleBeatGuide?: () => void;
  hasAudio?: boolean;
  onTriggerUploadAudio?: () => void;
  onDropAudioFile?: (file: File) => void;
  onDropBackgroundImage?: (file: File) => void;
  waveformPeaks: number[];
  audioTrim: AudioTrimRange;
  onChangeAudioTrim: (next: AudioTrimRange) => void;
  cues: LyricCue[];
  onUpdateCues: (nextCues: LyricCue[]) => void;
  timelineMarkers: TimelineMarker[];
  onUpdateTimelineMarkers: (nextMarkers: TimelineMarker[]) => void;
  templateName: string;
  activeTemplateId?: VisualizerTemplateId;
  visualizerOffset?: VisualizerOffset;
  onChangeVisualizerOffset?: (next: VisualizerOffset) => void;
  visualizerScale?: number;
  onChangeVisualizerScale?: (nextScale: number) => void;
  showLyrics?: boolean;
  lyricPosition?: LyricPositionId;
  lyricOffset?: VisualizerOffset;
  onChangeLyricLocation?: (next: { lyricPosition: LyricPositionId; lyricOffset: VisualizerOffset }) => void;
  showInspector?: boolean;
  showLyricsPanel?: boolean;
  isShortcutsOpen: boolean;
  onToggleShortcuts: () => void;
  onCloseShortcuts: () => void;
  onToggleInspector?: () => void;
  onToggleLyricsPanel?: () => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleMute: () => void;
  abActiveSlot?: ABSlotId;
  onSwitchABSlot?: (slot: ABSlotId) => void;
  onRemixLook?: () => void;
  onCaptureSnapshot?: () => void;
  isCinemaMode?: boolean;
  onToggleCinemaMode?: () => void;
  safeAreaMode?: SafeAreaGuideMode;
  onCycleSafeAreaMode?: () => void;
  stageGridMode?: StageGridOverlayMode;
  stageZoomPct?: number;
  stageMirrorX?: boolean;
  abLoop?: ABLoopRegion;
  onChangeABLoop?: (next: ABLoopRegion) => void;
  detectedBeatPeaks?: ReadonlyArray<{ timeSec: number; strength: number; isDownbeat: boolean }>;
}

export function StagePreview({
  canvasRef,
  aspectRatio,
  exportResolution,
  exportFps,
  isPlaying,
  currentTime,
  rawCurrentTime,
  totalDuration,
  estimatedBpm,
  detectedKey = null,
  beatOriginSec = 0,
  isManualBpm = false,
  beatPhaseOffsetMs = 0,
  onChangeBeatPhaseOffset,
  lyricSnapToGrid,
  onToggleLyricSnapToGrid,
  lyricGridDivision = 'beat',
  subscribeBeatMetrics,
  isMuted,
  isLooping = false,
  playbackRate,
  onChangePlaybackRate,
  onToggleLoop,
  showBeatGuide: controlledShowBeatGuide,
  onToggleBeatGuide,
  hasAudio = true,
  onTriggerUploadAudio,
  onDropAudioFile,
  onDropBackgroundImage,
  waveformPeaks,
  audioTrim,
  onChangeAudioTrim,
  cues,
  onUpdateCues,
  timelineMarkers,
  onUpdateTimelineMarkers,
  templateName,
  activeTemplateId = 'radial-pulse',
  visualizerOffset = DEFAULT_VISUALIZER_OFFSET,
  onChangeVisualizerOffset,
  visualizerScale = 1,
  onChangeVisualizerScale,
  showLyrics = true,
  lyricPosition = 'bottom',
  lyricOffset = DEFAULT_LYRIC_OFFSET,
  onChangeLyricLocation,
  showInspector = true,
  showLyricsPanel = true,
  isShortcutsOpen,
  onToggleShortcuts,
  onCloseShortcuts,
  onToggleInspector,
  onToggleLyricsPanel,
  onTogglePlay,
  onSeek,
  onToggleMute,
  abActiveSlot = 'A',
  onSwitchABSlot,
  onRemixLook,
  onCaptureSnapshot,
  isCinemaMode = false,
  onToggleCinemaMode,
  safeAreaMode = 'off',
  onCycleSafeAreaMode,
  stageGridMode = 'off',
  stageZoomPct = 100,
  stageMirrorX = false,
  abLoop,
  onChangeABLoop,
  detectedBeatPeaks,
}: StagePreviewProps) {
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const dragOriginRef = useRef<{
    target: StageDragTarget;
    clientX: number;
    clientY: number;
    startOffset: VisualizerOffset;
  } | null>(null);

  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const [activeDragTarget, setActiveDragTarget] = useState<StageDragTarget>('visualizer');
  const [dragTargetMode, setDragTargetMode] = useState<StageDragTarget>('visualizer');
  const [localShowBeatGuide, setLocalShowBeatGuide] = useState<boolean>(true);
  const showBeatGuide = controlledShowBeatGuide ?? localShowBeatGuide;
  const toggleBeatGuide = onToggleBeatGuide ?? (() => setLocalShowBeatGuide((v) => !v));
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [snapState, setSnapState] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [timelineHeightPx, setTimelineHeightPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTimelinePx
  );
  const timelineDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTimelinePx);

  useEffect(() => {
    const handleReset = () =>
      setTimelineHeightPx(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTimelinePx);
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
  }, []);

  const normalizedOffset = normalizeVisualizerOffset(visualizerOffset);
  const offsetIsCentered = isDefaultVisualizerOffset(normalizedOffset);
  const normalizedScale = clampVisualizerScale(visualizerScale);
  const scaleIsDefault = Math.abs(normalizedScale - 1) < 0.01;

  const normalizedLyricOffset = normalizeLyricOffset(lyricOffset);
  const lyricAtDefault = isDefaultLyricPlacement({
    lyricPosition,
    lyricOffset: normalizedLyricOffset,
  });
  const lyricAnchorNorm = resolveLyricAnchorNorm(
    { lyricPosition, lyricOffset: normalizedLyricOffset },
    activeTemplateId
  );
  const visualizerCenterNorm = getVisualizerCenterNorm({
    lyricPosition,
    visualizerOffset: normalizedOffset,
  });

  const beatClockMs = (rawCurrentTime ?? currentTime) * 1000;
  const beatGuideMetrics = computeBeatGuideMetrics(beatClockMs, estimatedBpm, beatPhaseOffsetMs);

  const ratioMeta = ASPECT_RATIOS.find((r) => r.id === aspectRatio) ?? ASPECT_RATIOS[0];
  const dimensions = getResolutionDimensions(aspectRatio, exportResolution);
  const keyIndicator = formatDetectedKeyIndicator(detectedKey);

  const beginDrag = (
    target: StageDragTarget,
    e: React.PointerEvent<HTMLElement>
  ) => {
    if (e.button !== 0) return;
    if (target === 'visualizer' && !onChangeVisualizerOffset) return;
    if (target === 'lyrics' && !onChangeLyricLocation) return;

    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    const startOffset =
      target === 'lyrics'
        ? {
            x: Number((lyricAnchorNorm.xNorm - 0.5).toFixed(2)),
            y: Number((lyricAnchorNorm.yNorm - 0.5).toFixed(2)),
          }
        : normalizedOffset;

    dragOriginRef.current = {
      target,
      clientX: e.clientX,
      clientY: e.clientY,
      startOffset,
    };
    setActiveDragTarget(target);
    setIsDraggingCanvas(true);
    setSnapState({ x: null, y: null });
  };

  const updateDrag = (e: React.PointerEvent<HTMLElement>) => {
    const origin = dragOriginRef.current;
    const box = stageBoxRef.current;
    if (!origin || !box) return;
    const rect = box.getBoundingClientRect();
    const dx = e.clientX - origin.clientX;
    const dy = e.clientY - origin.clientY;

    if (origin.target === 'lyrics') {
      if (!onChangeLyricLocation) return;
      const raw = applyLyricDragDelta(origin.startOffset, dx, dy, rect.width, rect.height);
      const snapped = snapOffsetToBeatGrid(raw, snapEnabled, undefined, clampLyricOffsetAxis);
      setSnapState({ x: snapped.snappedX, y: snapped.snappedY });
      onChangeLyricLocation({
        lyricPosition: 'custom',
        lyricOffset: snapped.offset,
      });
    } else {
      if (!onChangeVisualizerOffset) return;
      const raw = applyCanvasDragDelta(origin.startOffset, dx, dy, rect.width, rect.height);
      const snapped = snapOffsetToBeatGrid(raw, snapEnabled, undefined, clampVisualizerOffsetAxis);
      setSnapState({ x: snapped.snappedX, y: snapped.snappedY });
      onChangeVisualizerOffset(snapped.offset);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragOriginRef.current) return;
    dragOriginRef.current = null;
    setIsDraggingCanvas(false);
    setSnapState({ x: null, y: null });
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const resetLyricPlacement = () => {
    onChangeLyricLocation?.({
      lyricPosition: 'bottom',
      lyricOffset: { ...DEFAULT_LYRIC_OFFSET },
    });
  };

  return (
    <section
      aria-label="Visualizer stage preview"
      className="@container flex-1 flex flex-col min-w-0 bg-[var(--studio-panel)]"
    >
      {/* Adobe Program Monitor Docked Panel Tab Bar */}
      <div className="h-[30px] shrink-0 overflow-hidden border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between pr-2.5 gap-2 text-[11px] text-[var(--studio-ink-muted)]">
        <div className="flex items-center h-full min-w-0 flex-1 gap-2 overflow-hidden">
          <div className="adobe-panel-tab min-w-0 max-w-[230px]">
            {onToggleInspector && (
              <button
                type="button"
                data-testid="toggle-inspector-btn"
                onClick={onToggleInspector}
                aria-label={showInspector ? 'Hide studio inspector' : 'Show studio inspector'}
                aria-pressed={showInspector}
                title={showInspector ? 'Hide Effect Controls' : 'Show Effect Controls'}
                className={`hidden md:inline-flex items-center justify-center p-0.5 rounded-md transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                  showInspector
                    ? 'text-[var(--studio-accent-strong)] hover:bg-[var(--studio-hover)]'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
                }`}
              >
                <PanelLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            <span className="truncate font-semibold text-[var(--studio-ink)]">
              {templateName}
            </span>
          </div>

          <span
            className="hidden @[520px]:inline font-mono text-[10.5px] tabular-nums shrink-0 text-[var(--studio-ink-muted)]"
            data-testid="stage-resolution"
          >
            {dimensions.width}×{dimensions.height} · {ratioMeta.label}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10.5px] tabular-nums shrink-0" data-testid="stage-bpm-readout">
          {!scaleIsDefault && (
            <button
              type="button"
              data-testid="stage-scale-readout"
              onClick={() => onChangeVisualizerScale?.(1)}
              title="Click to reset visualizer scale to 100% (0)"
              className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--studio-accent)]/15 border border-[var(--studio-accent)]/40 text-[10.5px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              <span>Scale {Math.round(normalizedScale * 100)}%</span>
              <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
            </button>
          )}
          {!offsetIsCentered && (
            <div className="hidden lg:inline-flex items-center gap-1.5 text-[10.5px] text-[var(--studio-accent-strong)]">
              <Move className="w-3 h-3" aria-hidden="true" />
              <span data-testid="stage-offset-readout">
                X {formatVisualizerOffsetPct(normalizedOffset.x)} · Y {formatVisualizerOffsetPct(normalizedOffset.y)}
              </span>
              {onChangeVisualizerOffset && (
                <button
                  type="button"
                  data-testid="stage-offset-reset"
                  onClick={() => onChangeVisualizerOffset(DEFAULT_VISUALIZER_OFFSET)}
                  aria-label="Center visualizer position"
                  title="Reset visualizer to center"
                  className="text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          <span
            data-testid="stage-key-indicator"
            data-key-detected={keyIndicator.detected ? 'true' : 'false'}
            data-camelot={keyIndicator.camelot ?? ''}
            data-confidence={keyIndicator.confidencePct !== null ? String(keyIndicator.confidencePct) : ''}
            title={
              keyIndicator.detected
                ? `Detected musical key: ${keyIndicator.label}${keyIndicator.camelot ? ` (Camelot ${keyIndicator.camelot})` : ''} · ${keyIndicator.confidencePct}% harmonic confidence`
                : 'Musical key not yet determined'
            }
            className="hidden @[640px]:inline-flex items-center gap-1 text-[10.5px] whitespace-nowrap text-[var(--studio-ink-secondary)]"
          >
            <Music2
              className={`w-3 h-3 shrink-0 ${
                keyIndicator.detected ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'
              }`}
              aria-hidden="true"
            />
            <span data-testid="stage-key-label" className="font-sans font-medium">
              {keyIndicator.detected ? keyIndicator.label : 'Key —'}
            </span>
            {keyIndicator.camelot && (
              <span
                data-testid="stage-key-camelot"
                className="text-[10px] font-mono font-semibold text-[var(--studio-accent-strong)]"
              >
                {keyIndicator.camelot}
              </span>
            )}
          </span>
          <span className="hidden @[640px]:inline opacity-40" aria-hidden="true">|</span>
          <span className="text-[var(--studio-ink-secondary)] whitespace-nowrap">
            {estimatedBpm} BPM{isManualBpm ? ' · Manual' : ''}
          </span>
          <span className="hidden @[480px]:inline opacity-40" aria-hidden="true">|</span>
          <span
            data-testid="stage-bars-beats-readout"
            className="hidden @[480px]:inline text-[var(--studio-accent-strong)] tabular-nums whitespace-nowrap"
            title="Musical Bar.Beat position synced to tempo"
          >
            {formatBarsBeatsTimecode(currentTime, estimatedBpm)}
          </span>
          <span className="hidden @[620px]:inline-flex items-center">
            <LiveAudioMeterStrip subscribeBeatMetrics={subscribeBeatMetrics} isPlaying={isPlaying} />
          </span>
          {onToggleLyricsPanel && (
            <button
              type="button"
              data-testid="toggle-lyrics-btn"
              onClick={onToggleLyricsPanel}
              aria-label={showLyricsPanel ? 'Hide lyrics panel' : 'Show lyrics panel'}
              aria-pressed={showLyricsPanel}
              title={showLyricsPanel ? 'Hide Essential Lyrics' : 'Show Essential Lyrics'}
              className={`hidden md:inline-flex items-center justify-center p-0.5 rounded-md transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                showLyricsPanel
                  ? 'text-[var(--studio-accent-strong)] hover:bg-[var(--studio-hover)]'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
              }`}
            >
              <PanelRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Stage Alignment & Monitor Control Strip */}
      <div className="px-2.5 py-1 border-b border-[var(--studio-border)] bg-[var(--studio-panel)] flex items-center justify-between gap-1.5 text-[11px] overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden 2xl:inline text-[var(--studio-ink-muted)] whitespace-nowrap">Target:</span>
          <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)]">
            <button
              type="button"
              data-testid="drag-target-visualizer"
              aria-pressed={dragTargetMode === 'visualizer'}
              onClick={() => setDragTargetMode('visualizer')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                dragTargetMode === 'visualizer'
                  ? 'bg-[var(--studio-elevated)] text-[var(--studio-accent)] border border-[var(--studio-border-strong)]'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border border-transparent'
              }`}
            >
              Visualizer
            </button>
            <button
              type="button"
              data-testid="drag-target-lyrics"
              aria-pressed={dragTargetMode === 'lyrics'}
              onClick={() => setDragTargetMode('lyrics')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                dragTargetMode === 'lyrics'
                  ? 'bg-[var(--studio-elevated)] text-[var(--studio-accent)] border border-[var(--studio-border-strong)]'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border border-transparent'
              }`}
            >
              Lyrics
            </button>
          </div>

          {!lyricAtDefault && onChangeLyricLocation && (
            <button
              type="button"
              data-testid="stage-lyric-reset"
              onClick={resetLyricPlacement}
              title="Reset lyrics back to bottom margin"
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[#e273ee] hover:text-[#f5f5f8] transition-colors whitespace-nowrap"
            >
              <span>
                Lyrics {formatLyricOffsetPct(normalizedLyricOffset.x)}/{formatLyricOffsetPct(normalizedLyricOffset.y)}
              </span>
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 font-mono tabular-nums shrink-0">
          {/* 4-Beat BPM Measure Meter + Quick Phase Align */}
          <div className="hidden 2xl:flex items-center gap-1.5 pr-1.5 border-r border-[var(--studio-border)]">
            <div className="flex items-center gap-1" aria-label="Detected 4-beat bar phase">
              {[1, 2, 3, 4].map((step) => {
                const active = beatGuideMetrics.beatInMeasure === step;
                return (
                  <span
                    key={step}
                    data-testid={`stage-beat-step-${step}`}
                    data-active={active ? 'true' : 'false'}
                    className={`w-4 h-4 rounded-md inline-flex items-center justify-center text-[10px] font-semibold transition-colors ${
                      active
                        ? step === 1
                          ? 'bg-[var(--studio-accent-strong)] text-white'
                          : 'bg-[var(--studio-accent)] text-white'
                        : 'bg-[var(--studio-elevated)] text-[var(--studio-ink-muted)]'
                    }`}
                  >
                    {step}
                  </span>
                );
              })}
            </div>
            {onChangeBeatPhaseOffset && (
              <div className="inline-flex items-center gap-1 text-[10px]">
                <button
                  type="button"
                  data-testid="stage-phase-nudge-back"
                  aria-label="Shift beat guide -10ms"
                  onClick={() =>
                    onChangeBeatPhaseOffset(
                      clampBeatPhaseOffsetMs(beatPhaseOffsetMs - BEAT_ALIGNMENT_LIMITS.nudgeMs)
                    )
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border border-[var(--studio-border)] transition-colors"
                >
                  -10ms
                </button>
                {beatPhaseOffsetMs !== 0 ? (
                  <button
                    type="button"
                    data-testid="stage-phase-readout"
                    onClick={() => onChangeBeatPhaseOffset(0)}
                    title="Click to reset beat phase offset to 0 ms"
                    className="min-w-[46px] text-center text-[var(--studio-accent-strong)] hover:text-[var(--studio-ink)] underline decoration-dotted underline-offset-2 transition-colors"
                  >
                    {formatPhaseOffsetMs(beatPhaseOffsetMs)}
                  </button>
                ) : (
                  <span data-testid="stage-phase-readout" className="min-w-[46px] text-center text-[var(--studio-accent-strong)]">
                    {formatPhaseOffsetMs(beatPhaseOffsetMs)}
                  </span>
                )}
                <button
                  type="button"
                  data-testid="stage-phase-nudge-fwd"
                  aria-label="Shift beat guide +10ms"
                  onClick={() =>
                    onChangeBeatPhaseOffset(
                      clampBeatPhaseOffsetMs(beatPhaseOffsetMs + BEAT_ALIGNMENT_LIMITS.nudgeMs)
                    )
                  }
                  className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border border-[var(--studio-border)] transition-colors"
                >
                  +10ms
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="toggle-snap-btn"
            aria-pressed={snapEnabled}
            onClick={() => setSnapEnabled((v) => !v)}
            title="Magnetically snap visualizer and lyrics to center and beat-grid lines"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-sans font-medium border transition-colors whitespace-nowrap shrink-0 ${
              snapEnabled
                ? 'bg-[var(--studio-accent)]/12 text-[var(--studio-accent)] border-[var(--studio-accent)]/40'
                : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] border-[var(--studio-border)] hover:text-[var(--studio-ink)]'
            }`}
          >
            <Magnet className="w-3 h-3" aria-hidden="true" />
            <span>Snap</span>
          </button>

          <button
            type="button"
            data-testid="toggle-beat-guide-btn"
            aria-pressed={showBeatGuide}
            onClick={toggleBeatGuide}
            title="Show or hide the visual snap-to-beat guide reticle and grid on stage (G)"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-sans font-medium border transition-colors whitespace-nowrap shrink-0 ${
              showBeatGuide
                ? 'bg-[var(--studio-accent)]/12 text-[var(--studio-accent)] border-[var(--studio-accent)]/40'
                : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] border-[var(--studio-border)] hover:text-[var(--studio-ink)]'
            }`}
          >
            <Crosshair className="w-3 h-3" aria-hidden="true" />
            <span>Beat Guide</span>
          </button>

          {onSwitchABSlot && (
            <div
              data-testid="stage-ab-compare"
              className="hidden sm:inline-flex items-center p-0.5 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)]"
              title="A/B Compare two visual looks instantly"
            >
              {(['A', 'B'] as const).map((slot) => (
                <button
                  key={slot}
                  type="button"
                  data-testid={`stage-ab-slot-${slot}`}
                  aria-pressed={abActiveSlot === slot}
                  onClick={() => onSwitchABSlot(slot)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors ${
                    abActiveSlot === slot
                      ? 'bg-[var(--studio-elevated)] text-[var(--studio-accent)] border border-[var(--studio-border-strong)]'
                      : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border border-transparent'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          )}

          {onRemixLook && (
            <button
              type="button"
              data-testid="stage-remix-btn"
              onClick={onRemixLook}
              title="Remix Look — randomize template, palette & cinema FX (R · undoable with Ctrl+Z)"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-sans font-medium bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/50 transition-colors whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3 h-3 text-[var(--studio-accent)]" aria-hidden="true" />
              <span className="hidden sm:inline">Remix</span>
            </button>
          )}

          {onCycleSafeAreaMode && (
            <button
              type="button"
              data-testid="stage-safe-area-btn"
              aria-pressed={safeAreaMode !== 'off'}
              onClick={onCycleSafeAreaMode}
              title="Cycle Safe-Area Guides (Off → Broadcast 16:9 → Reels/TikTok 9:16)"
              className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-sans font-medium border transition-colors whitespace-nowrap shrink-0 ${
                safeAreaMode !== 'off'
                  ? 'bg-amber-400/12 text-amber-200 border-amber-300/45'
                  : 'bg-[var(--studio-bg)] text-[var(--studio-ink-muted)] border-[var(--studio-border)] hover:text-[var(--studio-ink)] hover:border-[var(--studio-border-strong)]'
              }`}
            >
              <Frame className="w-3 h-3" aria-hidden="true" />
              <span>
                {safeAreaMode === 'off'
                  ? 'Safe'
                  : safeAreaMode === 'broadcast-16-9'
                    ? '16:9'
                    : '9:16'}
              </span>
            </button>
          )}

          {onCaptureSnapshot && (
            <button
              type="button"
              data-testid="stage-snapshot-btn"
              onClick={onCaptureSnapshot}
              aria-label="Save high-res PNG frame snapshot"
              title="Capture high-res PNG stage snapshot (P)"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-sans font-medium bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          {onToggleCinemaMode && (
            <button
              type="button"
              data-testid="stage-cinema-mode-btn"
              aria-pressed={isCinemaMode}
              aria-label={isCinemaMode ? 'Exit cinema full-stage mode' : 'Enter cinema full-stage mode'}
              title={isCinemaMode ? 'Exit Cinema Mode (F)' : 'Distraction-Free Cinema Mode (F)'}
              onClick={onToggleCinemaMode}
              className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-sans font-medium border transition-colors whitespace-nowrap shrink-0 ${
                isCinemaMode
                  ? 'bg-[var(--studio-accent)]/16 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/50'
                  : 'bg-[var(--studio-bg)] text-[var(--studio-ink-muted)] border-[var(--studio-border)] hover:text-[var(--studio-ink)] hover:border-[var(--studio-border-strong)]'
              }`}
            >
              {isCinemaMode ? (
                <Minimize2 className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3 h-3" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Centered Aspect-Ratio-Locked Canvas Viewport */}
      <div
        onDragOver={(e) => {
          if (e.dataTransfer?.types?.includes('Files')) {
            e.preventDefault();
            if (!isFileDragOver) setIsFileDragOver(true);
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsFileDragOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsFileDragOver(false);
          const file = e.dataTransfer?.files?.[0];
          if (!file) return;
          const lower = file.name.toLowerCase();
          if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lower)) {
            onDropBackgroundImage?.(file);
          } else if (
            file.type.startsWith('audio/') ||
            /\.(mp3|wav|flac|m4a|ogg|aac|webm)$/i.test(lower)
          ) {
            onDropAudioFile?.(file);
          }
        }}
        className="relative flex-1 min-h-[150px] p-4 md:p-6 flex items-center justify-center overflow-hidden trgvc-stage-backdrop"
      >
        <div
          className="relative flex items-center justify-center w-full h-full"
          style={{ containerType: 'size' }}
        >
          <div
            ref={stageBoxRef}
            className="relative flex items-center justify-center"
            style={{
              aspectRatio: `${dimensions.width} / ${dimensions.height}`,
              width: `min(100cqw, calc(100cqh * (${dimensions.width} / ${dimensions.height})))`,
              height: 'auto',
              maxWidth: '100%',
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="visualizer-canvas"
              data-is-beat="false"
              data-beat-pulse="0.000"
              data-pulse-intensity="1.00"
              data-offset-x={normalizedOffset.x.toFixed(2)}
              data-offset-y={normalizedOffset.y.toFixed(2)}
              data-scale={normalizedScale.toFixed(2)}
              data-lyric-offset-x={normalizedLyricOffset.x.toFixed(2)}
              data-lyric-offset-y={normalizedLyricOffset.y.toFixed(2)}
              data-lyric-position={lyricPosition}
              data-export-width={dimensions.width}
              data-export-height={dimensions.height}
              title={
                dragTargetMode === 'lyrics'
                  ? 'Drag anywhere on stage to move lyrics freely'
                  : 'Drag to move visualizer · Scroll mouse wheel to scale (50%–300%)'
              }
              onPointerDown={(e) => beginDrag(dragTargetMode, e)}
              onPointerMove={updateDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onWheel={(e) => {
                if (!onChangeVisualizerScale || e.deltaY === 0) return;
                const delta = e.deltaY < 0 ? 0.1 : -0.1;
                onChangeVisualizerScale(stepVisualizerScale(normalizedScale, delta));
              }}
              className={`w-full h-full rounded-xl border border-[var(--studio-border-strong)] shadow-2xl bg-[var(--studio-bg)] touch-none select-none transition-transform duration-150 ${
                isDraggingCanvas ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{
                transform: `${stageMirrorX ? 'scaleX(-1) ' : ''}${stageZoomPct !== 100 ? `scale(${stageZoomPct / 100})` : ''}`.trim() || undefined,
              }}
            />

            {!hasAudio && (
              <div
                data-testid="audio-stage-empty-state"
                className="absolute inset-0 z-10 flex items-center justify-center bg-[#07090e]/72 backdrop-blur-[2px] rounded-xl pointer-events-auto"
              >
                <div className="flex flex-col items-center text-center px-6 py-5 max-w-sm rounded-lg bg-[#0d111a]/92 border border-[rgba(234,241,255,0.12)] shadow-2xl space-y-3">
                  <div className="w-10 h-10 rounded-md bg-[var(--studio-accent)]/12 border border-[var(--studio-accent)]/30 flex items-center justify-center">
                    <Music2 className="w-5 h-5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[13px] font-semibold text-[#f5f7fb]">
                      No audio track loaded
                    </p>
                    <p className="text-[11px] text-[#9aa3b5] leading-relaxed">
                      Drop an MP3, WAV, FLAC, or M4A file onto the stage or import from your computer to begin.
                    </p>
                  </div>
                  {onTriggerUploadAudio && (
                    <button
                      type="button"
                      data-testid="audio-stage-import-btn"
                      onClick={onTriggerUploadAudio}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-xs font-semibold transition-colors shadow-sm"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Import Audio</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {stageGridMode !== 'off' && (
              <div
                aria-hidden="true"
                data-testid="stage-grid-overlay"
                className="pointer-events-none absolute inset-0 rounded-xl overflow-hidden z-10"
              >
                {stageGridMode === 'thirds' ? (
                  <>
                    <div className="absolute inset-y-0 left-1/3 w-px bg-white/20" />
                    <div className="absolute inset-y-0 left-2/3 w-px bg-white/20" />
                    <div className="absolute inset-x-0 top-1/3 h-px bg-white/20" />
                    <div className="absolute inset-x-0 top-2/3 h-px bg-white/20" />
                  </>
                ) : (
                  <>
                    <div className="absolute inset-y-0 left-1/2 w-px bg-sky-400/35" />
                    <div className="absolute inset-x-0 top-1/2 h-px bg-sky-400/35" />
                  </>
                )}
              </div>
            )}

            <SnapBeatGuideOverlay
              visible={showBeatGuide}
              isDragging={isDraggingCanvas}
              dragTarget={activeDragTarget}
              snapEnabled={snapEnabled}
              snappedX={snapState.x}
              snappedY={snapState.y}
              visualizerCenterNorm={visualizerCenterNorm}
              visualizerOffset={normalizedOffset}
              showLyrics={showLyrics}
              lyricAnchorNorm={lyricAnchorNorm}
              lyricOffset={normalizedLyricOffset}
              currentTime={rawCurrentTime ?? currentTime}
              bpm={estimatedBpm}
              beatPhaseOffsetMs={beatPhaseOffsetMs}
              isPlaying={isPlaying}
              subscribeBeatMetrics={subscribeBeatMetrics}
              onStartLyricDrag={(e) => {
                setDragTargetMode('lyrics');
                beginDrag('lyrics', e);
              }}
              onMoveLyricDrag={updateDrag}
              onEndLyricDrag={endDrag}
              onResetLyricPosition={resetLyricPlacement}
            />

            <StageSafeAreaOverlay mode={safeAreaMode} />

            {isFileDragOver && (
              <div className="pointer-events-none absolute inset-0 rounded-lg border-2 border-dashed border-[var(--studio-accent)] bg-[#07090e]/80 backdrop-blur-sm flex items-center justify-center z-20">
                <span className="text-xs font-medium text-[#f5f5f8]">
                  Drop audio track or cover art image to load
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <PanelResizeHandle
        orientation="horizontal"
        ariaLabel="Resize stage preview and timeline height"
        testId="visualizer-resize-timeline"
        valueNow={timelineHeightPx}
        valueMin={180}
        valueMax={520}
        onDragStart={() => {
          timelineDragStartRef.current = timelineHeightPx;
        }}
        onDragDelta={(deltaPx) => {
          setTimelineHeightPx(
            applyPaneDelta(timelineDragStartRef.current, deltaPx, -1, 180, 520)
          );
        }}
        onReset={() => setTimelineHeightPx(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTimelinePx)}
        onKeyboardStep={(stepPx) =>
          setTimelineHeightPx((prev) => applyPaneDelta(prev, stepPx, -1, 180, 520))
        }
      />

      <div
        data-testid="visualizer-timeline-pane"
        className="shrink-0 min-h-0 overflow-hidden"
        style={{ height: `${timelineHeightPx}px` }}
      >
        <StudioTimeline
          fillContainer
          isHeightExpanded={timelineHeightPx >= 330}
          onToggleHeightExpand={() =>
            setTimelineHeightPx((prev) =>
              prev >= 330 ? DEFAULT_STUDIO_PANEL_LAYOUT.visualizerTimelinePx : 368
            )
          }
          currentTime={rawCurrentTime ?? currentTime}
          duration={totalDuration}
          waveformPeaks={waveformPeaks}
          audioTrim={audioTrim}
          onChangeAudioTrim={onChangeAudioTrim}
          cues={cues}
          onUpdateCues={onUpdateCues}
          markers={timelineMarkers}
          onUpdateMarkers={onUpdateTimelineMarkers}
          bpm={estimatedBpm}
          beatOriginSec={beatOriginSec}
          beatPhaseOffsetMs={beatPhaseOffsetMs}
          snapToGrid={lyricSnapToGrid}
          onToggleSnapToGrid={onToggleLyricSnapToGrid}
          gridDivision={lyricGridDivision}
          exportFps={exportFps}
          isPlaying={isPlaying}
          isMuted={isMuted}
          isLooping={isLooping}
          playbackRate={playbackRate}
          onChangePlaybackRate={onChangePlaybackRate}
          onTogglePlay={onTogglePlay}
          onSeek={onSeek}
          onToggleMute={onToggleMute}
          onToggleLoop={onToggleLoop}
          isShortcutsOpen={isShortcutsOpen}
          onToggleShortcuts={onToggleShortcuts}
          onCloseShortcuts={onCloseShortcuts}
          abLoop={abLoop}
          onChangeABLoop={onChangeABLoop}
          detectedBeatPeaks={detectedBeatPeaks}
        />
      </div>
    </section>
  );
}

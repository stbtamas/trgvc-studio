import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  applyPaneDelta,
  DEFAULT_STUDIO_PANEL_LAYOUT,
  PANEL_LAYOUT_RESET_EVENT,
} from '../utils/panelLayout';
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  AudioWaveform,
  Check,
  CheckSquare,
  Copy,
  Droplets,
  Eye,
  EyeOff,
  Film,
  Flag,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  Magnet,
  MousePointer2,
  MoveLeft,
  MoveRight,
  Music2,
  PauseCircle,
  Plus,
  Redo2,
  Rows3,
  Scissors,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AudioCrossfadeType,
  TimelineClipSlot,
  VideoClipItem,
  VideoTitleOverlaySettings,
} from '../utils/videoEditorPro200';
import {
  buildDeterministicWaveformBars,
  collectTimelineSnapTargets,
  computeCursorAnchoredZoom,
  computeTimelineRulerTicks,
  formatRulerTime,
  getDefaultTrackRowHeightPx,
  inferTrackKind,
  magneticSnapPositionedStart,
  snapTimeToTargets,
  TIMELINE_CLIP_COLOR_PALETTE,
  TIMELINE_MAX_ZOOM_PCT,
  TIMELINE_MIN_ZOOM_PCT,
  type AudioTrackClip,
  type BrollOverlayClip,
  type GaussianBlurClip,
  type TimelineInOutRange,
  type TimelineMarker,
  type TimelineToolMode,
  type TimelineTrackDensity,
  type TimelineTrackId,
  type TimelineTrackState,
  type TitleTrackClip,
} from '../utils/videoTimelinePro';
import {
  AUDIO_CROSSFADE_PRESETS,
  findAudioCrossfadePreset,
} from '../utils/videoTransitionAudio';
import {
  findStudioTransition,
  parseTransitionDragPayload,
  VIDEO_TRANSITION_DRAG_MIME,
  type TransitionEdgeKind,
} from '../utils/videoTransitionsEngine';
import {
  computeMarqueeRect,
  findItemsIntersectingMarquee,
  MEDIA_BIN_DRAG_MIME,
  parseMediaBinDragPayload,
  type MarqueeRect,
  type MediaBinDragPayload,
  type MultiTrackSelectionIds,
  type SelectableItemBox,
} from '../utils/videoEditorTimelineActions';
import { sliceClipWaveformPeaks } from '../utils/videoAudioWaveform';

export interface VideoTimelineProProps {
  clips: VideoClipItem[];
  timelineSlots: TimelineClipSlot[];
  totalDurationSec: number;
  playheadSec: number;
  selectedClipId: string;
  selectedClipIds: string[];
  selectedOverlayIds?: string[];
  selectedAudioIds?: string[];
  selectedTitleIds?: string[];
  multiSelectMode?: boolean;
  brollClips: BrollOverlayClip[];
  audioClips?: AudioTrackClip[];
  titleClips?: TitleTrackClip[];
  markers: TimelineMarker[];
  inOut: TimelineInOutRange;
  zoomPct: number;
  snapEnabled: boolean;
  magneticRippleEnabled?: boolean;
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
  onSplitAtTime: (sec: number, forceV1?: boolean) => void;
  onRippleTrimAtPlayhead?: (
    side: 'left' | 'right',
    atTimeSec?: number,
    target?: { kind: 'v1' | 'overlay' | 'audio' | 'title'; id: string }
  ) => void;
  onExtractInOutRange?: () => void;
  onFreezeFrameAtPlayhead?: () => void;
  onMagneticCloseGaps?: () => void;
  onToggleMagneticRipple?: () => void;
  onUpdateClipAudioCrossfade?: (
    clipId: string,
    curve: AudioCrossfadeType,
    durationSec: number
  ) => void;
  onApplyAudioCrossfadeAll?: (curve: AudioCrossfadeType, durationSec: number) => void;
  onUpdateClipColorTag?: (clipId: string, colorTag: string) => void;
  onTrimClipEdge: (clipId: string, edge: 'in' | 'out', deltaSec: number) => void;
  onReorderClips: (sourceId: string, targetId: string) => void;
  onDuplicateClip: () => void;
  onDeleteSelectedClip: () => void;
  onDeleteClipById?: (clipId: string) => void;
  onBatchDeleteSelected?: () => void;
  onClearTimeline?: () => void;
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
  onTrackVolumeChange?: (trackId: TimelineTrackId, volumePct: number) => void;
  onAddTrack?: (kind: 'video' | 'picture' | 'audio') => void;
  onRemoveTrack?: (trackId: TimelineTrackId) => void;
  onSelectTransitionCut?: (clipId: string, edge?: TransitionEdgeKind) => void;
  onDropTransitionOnCut?: (clipId: string, transitionId: string, edge?: TransitionEdgeKind) => void;
  onAddQuickBroll: (targetTrackId?: TimelineTrackId) => void;
  onAddPictureToTrack?: (targetTrackId: TimelineTrackId) => void;
  onMoveOverlayClip?: (
    overlayId: string,
    nextStartSec: number,
    targetTrackId?: TimelineTrackId
  ) => void;
  onTrimOverlayClip?: (overlayId: string, edge: 'in' | 'out', deltaSec: number) => void;
  onCycleBrollLayout: (brollId: string) => void;
  onRemoveBroll: (brollId: string) => void;
  onAddAudioToTrack?: (targetTrackId: TimelineTrackId) => void;
  onMoveAudioClip?: (
    audioId: string,
    nextStartSec: number,
    targetTrackId?: TimelineTrackId
  ) => void;
  onTrimAudioClip?: (audioId: string, edge: 'in' | 'out', deltaSec: number) => void;
  onRemoveAudioClip?: (audioId: string) => void;
  onSplitAudioClipAtTime?: (audioId: string, timeSec: number) => void;
  onSplitOverlayClipAtTime?: (overlayId: string, timeSec: number) => void;
  onUpdateAudioClipGain?: (audioId: string, volumePct: number) => void;
  onToggleAudioClipMute?: (audioId: string) => void;
  onUpdateAudioClipFade?: (audioId: string, edge: 'in' | 'out', sec: number) => void;
  onAddTitleClip?: (atSec?: number) => void;
  onMoveTitleClip?: (titleId: string, nextStartSec: number) => void;
  onTrimTitleClip?: (titleId: string, edge: 'in' | 'out', deltaSec: number) => void;
  onSplitTitleClipAtTime?: (titleId: string, timeSec: number) => void;
  onRemoveTitleClip?: (titleId: string) => void;
  onToggleTitleSelection?: (titleId: string, additive: boolean) => void;
  gaussianBlurs?: GaussianBlurClip[];
  selectedGaussianBlurId?: string | null;
  onAddGaussianBlur?: (scope?: 'portion' | 'full', atSec?: number) => void;
  onSelectGaussianBlur?: (blurId: string | null) => void;
  onMoveGaussianBlur?: (blurId: string, nextStartSec: number) => void;
  onTrimGaussianBlur?: (blurId: string, edge: 'in' | 'out', deltaSec: number) => void;
  onSplitGaussianBlurAtTime?: (blurId: string, timeSec: number) => void;
  onRemoveGaussianBlur?: (blurId: string) => void;
  onToggleGaussianBlurScope?: (blurId: string) => void;
  onDuplicateClipByTarget?: (kind: 'v1' | 'overlay' | 'audio' | 'title', id: string) => void;
  onDropMediaBinOnTrack?: (
    trackId: TimelineTrackId,
    payload: MediaBinDragPayload,
    dropTimeSec: number
  ) => void;
  onDropFilesOnTrack?: (
    trackId: TimelineTrackId,
    files: FileList,
    dropTimeSec: number
  ) => void;
  onReorderTracks?: (sourceTrackId: TimelineTrackId, targetTrackId: TimelineTrackId) => void;
  onOpenTitlesTab: () => void;
  onToggleStudioAudio: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onBatchTransitionSelected: (trId: string) => void;
  onBatchMuteSelected: () => void;
  onClearMultiSelection: () => void;
  onToggleMultiSelectMode?: () => void;
  onToggleOverlaySelection?: (overlayId: string, additive: boolean) => void;
  onToggleAudioSelection?: (audioId: string, additive: boolean) => void;
  onApplyMarqueeSelection?: (selection: MultiTrackSelectionIds) => void;
  onSelectAllClips?: () => void;
  clipWaveforms?: Record<number, number[]>;
  onUpdateClipFade?: (clipId: string, edge: 'in' | 'out', sec: number) => void;
  onUpdateClipGain?: (clipId: string, volumePct: number) => void;
  onToggleClipMute?: (clipId: string) => void;
}

const LAYOUT_SHORT: Record<BrollOverlayClip['layout'], string> = {
  'pip-br': 'PiP BR',
  'pip-tr': 'PiP TR',
  'pip-bl': 'PiP BL',
  'pip-tl': 'PiP TL',
  'split-left': 'Split L',
  'split-right': 'Split R',
  'full-fit': 'Full',
  'full-blend': 'Blend',
  free: 'Free',
};

const DEFAULT_TRACK_HEADER_W = DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorTrackHeaderPx;

export function VideoTimelinePro({
  clips,
  timelineSlots,
  totalDurationSec,
  playheadSec,
  selectedClipId,
  selectedClipIds,
  selectedOverlayIds = [],
  selectedAudioIds = [],
  selectedTitleIds = [],
  multiSelectMode = false,
  brollClips,
  audioClips = [],
  titleClips = [],
  markers,
  inOut,
  zoomPct,
  snapEnabled,
  magneticRippleEnabled = true,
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
  onRippleTrimAtPlayhead,
  onExtractInOutRange,
  onFreezeFrameAtPlayhead,
  onMagneticCloseGaps,
  onToggleMagneticRipple,
  onUpdateClipAudioCrossfade,
  onApplyAudioCrossfadeAll,
  onUpdateClipColorTag,
  onTrimClipEdge,
  onReorderClips,
  onDuplicateClip,
  onDeleteSelectedClip,
  onDeleteClipById,
  onBatchDeleteSelected,
  onClearTimeline,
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
  onTrackVolumeChange,
  onAddTrack,
  onRemoveTrack,
  onSelectTransitionCut,
  onDropTransitionOnCut,
  onAddQuickBroll,
  onAddPictureToTrack,
  onMoveOverlayClip,
  onTrimOverlayClip,
  onCycleBrollLayout,
  onRemoveBroll,
  onAddAudioToTrack,
  onMoveAudioClip,
  onTrimAudioClip,
  onRemoveAudioClip,
  onSplitAudioClipAtTime,
  onSplitOverlayClipAtTime,
  onUpdateAudioClipGain,
  onToggleAudioClipMute,
  onUpdateAudioClipFade,
  onAddTitleClip,
  onMoveTitleClip,
  onTrimTitleClip,
  onSplitTitleClipAtTime,
  onRemoveTitleClip,
  onToggleTitleSelection,
  gaussianBlurs = [],
  selectedGaussianBlurId = null,
  onAddGaussianBlur,
  onSelectGaussianBlur,
  onMoveGaussianBlur,
  onTrimGaussianBlur,
  onSplitGaussianBlurAtTime,
  onRemoveGaussianBlur,
  onToggleGaussianBlurScope,
  onDuplicateClipByTarget,
  onDropMediaBinOnTrack,
  onDropFilesOnTrack,
  onReorderTracks,
  onOpenTitlesTab,
  onToggleStudioAudio,
  onUndo,
  onRedo,
  onBatchTransitionSelected,
  onBatchMuteSelected,
  onClearMultiSelection,
  onToggleMultiSelectMode,
  onToggleOverlaySelection,
  onToggleAudioSelection,
  onApplyMarqueeSelection,
  onSelectAllClips,
  clipWaveforms = {},
  onUpdateClipFade,
  onUpdateClipGain,
  onToggleClipMute,
}: VideoTimelineProProps) {
  const rulerLaneRef = useRef<HTMLDivElement | null>(null);
  const trackGridRef = useRef<HTMLDivElement | null>(null);
  const marqueeJustFinishedRef = useRef(false);
  const draggingTrackIdRef = useRef<TimelineTrackId | null>(null);
  const pendingScrollLeftRef = useRef<number | null>(null);
  const headerDragStartRef = useRef<number>(DEFAULT_TRACK_HEADER_W);

  const [draggingClipId, setDraggingClipId] = useState<string | null>(null);
  const [dropTargetClipId, setDropTargetClipId] = useState<string | null>(null);
  const [dropTransitionClipId, setDropTransitionClipId] = useState<string | null>(null);
  const [dropTrackHighlight, setDropTrackHighlight] = useState<{
    trackId: TimelineTrackId;
    timeSec: number;
    label: string;
  } | null>(null);
  const [draggingTrackId, setDraggingTrackId] = useState<TimelineTrackId | null>(null);
  const [dropReorderTrackId, setDropReorderTrackId] = useState<TimelineTrackId | null>(null);
  const [pointerHoverTrackId, setPointerHoverTrackId] = useState<TimelineTrackId | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [trackDensity, setTrackDensity] = useState<TimelineTrackDensity>('normal');
  const [marqueeBox, setMarqueeBox] = useState<MarqueeRect | null>(null);
  const [trackHeaderPx, setTrackHeaderPx] = useState<number>(DEFAULT_TRACK_HEADER_W);
  const [trackRowHeights, setTrackRowHeights] = useState<Record<string, number>>({});
  const [hoverTimeSec, setHoverTimeSec] = useState<number | null>(null);
  const [activeSnapGuideSec, setActiveSnapGuideSec] = useState<number | null>(null);
  const [scrollState, setScrollState] = useState({ leftRatio: 0, widthRatio: 1 });

  // Dedicated Audio Crossfade Editor Popover
  const [audioXfadePopover, setAudioXfadePopover] = useState<{
    clipId: string;
    clipIndex: number;
  } | null>(null);
  const [audioXfadeDraftCurve, setAudioXfadeDraftCurve] =
    useState<AudioCrossfadeType>('constant-power');
  const [audioXfadeDraftDur, setAudioXfadeDraftDur] = useState<number>(0.6);

  // Clip color picker state
  const [colorPickerClipId, setColorPickerClipId] = useState<string | null>(null);

  // Universal right-click context menu for any timeline layer clip (V1, V2/V3/P1, T1, A1, A2/A3+)
  const [clipContextMenu, setClipContextMenu] = useState<{
    x: number;
    y: number;
    kind: 'v1' | 'overlay' | 'audio' | 'title';
    id: string;
    name: string;
    clickTimeSec: number;
    muted?: boolean;
    locked?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!clipContextMenu) return;
    const closeMenu = () => setClipContextMenu(null);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') closeMenu();
    };
    window.addEventListener('pointerdown', closeMenu);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', closeMenu);
      window.removeEventListener('keydown', onKey);
    };
  }, [clipContextMenu]);

  useEffect(() => {
    const handleReset = () => {
      setTrackHeaderPx(DEFAULT_TRACK_HEADER_W);
      setTrackRowHeights({});
      setTrackDensity('normal');
    };
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
  }, []);

  // Apply cursor-anchored scrollLeft immediately after zoomPct re-renders
  useEffect(() => {
    if (pendingScrollLeftRef.current !== null && trackGridRef.current) {
      trackGridRef.current.scrollLeft = pendingScrollLeftRef.current;
      pendingScrollLeftRef.current = null;
    }
    const el = trackGridRef.current;
    if (el) {
      const contentW = Math.max(1, el.scrollWidth - trackHeaderPx);
      const viewW = Math.max(1, el.clientWidth - trackHeaderPx);
      setScrollState({
        leftRatio: Math.max(0, Math.min(1, el.scrollLeft / contentW)),
        widthRatio: Math.max(0.08, Math.min(1, viewW / contentW)),
      });
    }
  }, [zoomPct, trackHeaderPx]);

  const syncScrollMetrics = () => {
    const el = trackGridRef.current;
    if (!el) return;
    const contentW = Math.max(1, el.scrollWidth - trackHeaderPx);
    const viewW = Math.max(1, el.clientWidth - trackHeaderPx);
    setScrollState({
      leftRatio: Math.max(0, Math.min(1, el.scrollLeft / contentW)),
      widthRatio: Math.max(0.08, Math.min(1, viewW / contentW)),
    });
  };

  // Native non-passive wheel listener for cursor-anchored zoom (plain Wheel over ruler OR Ctrl/Cmd/Alt+Wheel anywhere; Shift+Wheel pans)
  const wheelDepsRef = useRef({ zoomPct, trackHeaderPx, onZoomChange });
  wheelDepsRef.current = { zoomPct, trackHeaderPx, onZoomChange };

  useEffect(() => {
    const gridEl = trackGridRef.current;
    if (!gridEl) return;

    const onNativeWheel = (e: WheelEvent) => {
      const { zoomPct: curZoom, trackHeaderPx: hdrPx, onZoomChange: setZoom } =
        wheelDepsRef.current;
      const targetNode = e.target as Node | null;
      const overRuler = Boolean(rulerLaneRef.current && targetNode && rulerLaneRef.current.contains(targetNode));
      const wantsZoom = overRuler || e.ctrlKey || e.metaKey || e.altKey;

      if (!wantsZoom) {
        if (e.shiftKey && Math.abs(e.deltaY) > 0 && gridEl.scrollWidth > gridEl.clientWidth) {
          e.preventDefault();
          gridEl.scrollLeft += e.deltaY;
          const contentW = Math.max(1, gridEl.scrollWidth - hdrPx);
          const viewW = Math.max(1, gridEl.clientWidth - hdrPx);
          setScrollState({
            leftRatio: Math.max(0, Math.min(1, gridEl.scrollLeft / contentW)),
            widthRatio: Math.max(0.08, Math.min(1, viewW / contentW)),
          });
        }
        return;
      }

      e.preventDefault();
      const gridRect = gridEl.getBoundingClientRect();
      const laneViewportWidthPx = Math.max(160, gridRect.width - hdrPx);
      const cursorXInLanePx = Math.max(
        0,
        Math.min(laneViewportWidthPx, e.clientX - gridRect.left - hdrPx)
      );

      const res = computeCursorAnchoredZoom({
        currentZoomPct: curZoom,
        wheelDeltaY: e.deltaY,
        cursorXInLanePx,
        scrollLeftPx: gridEl.scrollLeft,
        laneViewportWidthPx,
        minZoomPct: TIMELINE_MIN_ZOOM_PCT,
        maxZoomPct: TIMELINE_MAX_ZOOM_PCT,
      });

      if (res.changed) {
        pendingScrollLeftRef.current = res.nextScrollLeftPx;
        setZoom(res.nextZoomPct);
      }
    };

    gridEl.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      gridEl.removeEventListener('wheel', onNativeWheel);
    };
  }, []);

  const openAudioCrossfadeEditor = (clipId: string) => {
    const idx = clips.findIndex((c) => c.id === clipId);
    const targetClip = idx > 0 ? clips[idx] : clips.length > 1 ? clips[1] : null;
    if (!targetClip) return;
    const actualIdx = clips.findIndex((c) => c.id === targetClip.id);
    const currentCurve: AudioCrossfadeType = targetClip.audioCrossfadeId ?? 'constant-power';
    const preset = findAudioCrossfadePreset(currentCurve);
    setAudioXfadeDraftCurve(currentCurve === 'none' ? 'constant-power' : currentCurve);
    setAudioXfadeDraftDur(
      targetClip.audioCrossfadeDurationSec && targetClip.audioCrossfadeDurationSec >= 0.1
        ? targetClip.audioCrossfadeDurationSec
        : preset.defaultDurationSec || 0.6
    );
    setAudioXfadePopover({ clipId: targetClip.id, clipIndex: actualIdx });
  };

  const startHeaderWidthResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    headerDragStartRef.current = trackHeaderPx;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    const onMove = (ev: PointerEvent) => {
      setTrackHeaderPx(applyPaneDelta(headerDragStartRef.current, ev.clientX - startX, 1, 118, 280));
    };
    const onUp = () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startTrackRowHeightResize = (
    trackId: string,
    defaultHeightPx: number,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startH = trackRowHeights[trackId] ?? defaultHeightPx;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'row-resize';
    const onMove = (ev: PointerEvent) => {
      const nextH = applyPaneDelta(startH, ev.clientY - startY, 1, 28, 160);
      setTrackRowHeights((prev) => ({ ...prev, [trackId]: nextH }));
    };
    const onUp = () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const totalSelectedCount =
    selectedClipIds.length +
    selectedOverlayIds.length +
    selectedAudioIds.length +
    selectedTitleIds.length;
  const totalTimelineItemCount =
    clips.length + brollClips.length + audioClips.length + titleClips.length;

  const safeTotal = Math.max(0.5, totalDurationSec);
  const ticks = useMemo(
    () => computeTimelineRulerTicks(safeTotal, zoomPct),
    [safeTotal, zoomPct]
  );
  const snapTargets = useMemo(
    () => collectTimelineSnapTargets(clips, markers, inOut, brollClips, audioClips, titleClips),
    [clips, markers, inOut, brollClips, audioClips, titleClips]
  );

  const activeAudioCrossfadeCount = useMemo(
    () =>
      clips
        .slice(1)
        .filter((c) => c.audioCrossfadeId && c.audioCrossfadeId !== 'none').length,
    [clips]
  );

  const hasValidInOutRange =
    inOut.inSec !== null && inOut.outSec !== null && Math.abs(inOut.outSec - inOut.inSec) >= 0.2;

  const waveformBars = useMemo(() => {
    const seed = replaceWithStudioAudio
      ? `studio-${studioTrackTitle}`
      : clips.map((c) => `${c.id}-${c.trimStartSec}-${c.trimEndSec}`).join('|');
    return buildDeterministicWaveformBars(seed || 'trgvc-audio', 140);
  }, [clips, replaceWithStudioAudio, studioTrackTitle]);

  const startClipFadeDrag = (
    clip: VideoClipItem,
    effectiveDurationSec: number,
    edge: 'in' | 'out',
    clipEl: HTMLElement | null,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (!onUpdateClipFade || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const initialSec = edge === 'in' ? clip.fadeInSec : clip.fadeOutSec;
    const clipWidthPx = Math.max(40, clipEl?.getBoundingClientRect().width ?? 160);
    const maxFadeSec = Math.max(0, Math.min(8, effectiveDurationSec * 0.5));
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'ew-resize';

    const onMove = (ev: PointerEvent) => {
      const dxPx = ev.clientX - startX;
      const deltaSec = (dxPx / clipWidthPx) * effectiveDurationSec;
      const rawNext = edge === 'in' ? initialSec + deltaSec : initialSec - deltaSec;
      const nextSec = Math.round(Math.max(0, Math.min(maxFadeSec, rawNext)) * 20) / 20;
      onUpdateClipFade(clip.id, edge, nextSec);
    };

    const onUp = () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const startAudioClipFadeDrag = (
    ac: AudioTrackClip,
    edge: 'in' | 'out',
    clipEl: HTMLElement | null,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (!onUpdateAudioClipFade || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const initialSec = edge === 'in' ? (ac.fadeInSec ?? 0) : (ac.fadeOutSec ?? 0);
    const clipWidthPx = Math.max(40, clipEl?.getBoundingClientRect().width ?? 160);
    const maxFadeSec = Math.max(0, Math.min(8, ac.durationSec * 0.45));
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'ew-resize';

    const onMove = (ev: PointerEvent) => {
      const dxPx = ev.clientX - startX;
      const deltaSec = (dxPx / clipWidthPx) * ac.durationSec;
      const rawNext = edge === 'in' ? initialSec + deltaSec : initialSec - deltaSec;
      const nextSec = Math.round(Math.max(0, Math.min(maxFadeSec, rawNext)) * 20) / 20;
      onUpdateAudioClipFade(ac.id, edge, nextSec);
    };

    const onUp = () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const v1Locked = Boolean(tracks.find((t) => t.id === 'v1')?.locked);

  const clientXToTimeSec = (clientX: number, applySnap = true): number => {
    const el = rulerLaneRef.current;
    if (!el) return playheadSec;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const raw = ratio * safeTotal;
    if (!applySnap || !snapEnabled) {
      return Number(raw.toFixed(3));
    }
    const threshold = Math.max(0.1, safeTotal * (0.014 / Math.max(1, zoomPct / 100)));
    const snapped = snapTimeToTargets(raw, snapTargets, true, threshold);
    if (Math.abs(snapped - raw) > 0.001) {
      setActiveSnapGuideSec(snapped);
    } else {
      setActiveSnapGuideSec(null);
    }
    return snapped;
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsScrubbing(true);
    onSeek(clientXToTimeSec(e.clientX, true));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rawSec = clientXToTimeSec(e.clientX, false);
    setHoverTimeSec(rawSec);
    if (!isScrubbing) return;
    onSeek(clientXToTimeSec(e.clientX, true));
  };

  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsScrubbing(false);
    setActiveSnapGuideSec(null);
  };

  // Shift + Drag Marquee Box Selection (or Drag Marquee while in Multi-Select Mode)
  const handleTrackGridPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !onApplyMarqueeSelection) return;
    const gridEl = trackGridRef.current;
    if (!gridEl) return;

    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('[data-testid="timeline-ruler"]')) return;
    if (target.closest('button, input, select')) return;

    const gridRect = gridEl.getBoundingClientRect();
    const clickOffsetX = e.clientX - gridRect.left;
    if (clickOffsetX < trackHeaderPx) return;

    const shouldStartMarquee = e.shiftKey || multiSelectMode;
    if (!shouldStartMarquee) return;

    if (e.shiftKey) {
      e.preventDefault();
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startRelX = e.clientX - gridRect.left + gridEl.scrollLeft;
    const startRelY = e.clientY - gridRect.top + gridEl.scrollTop;
    let didDrag = false;

    const collectAndApplyHits = (curClientX: number, curClientY: number) => {
      const liveRect = gridEl.getBoundingClientRect();
      const curRelX = curClientX - liveRect.left + gridEl.scrollLeft;
      const curRelY = curClientY - liveRect.top + gridEl.scrollTop;
      const box = computeMarqueeRect(startRelX, startRelY, curRelX, curRelY);
      setMarqueeBox(box);

      const viewportMarquee = computeMarqueeRect(
        startClientX,
        startClientY,
        curClientX,
        curClientY
      );
      const itemNodes = gridEl.querySelectorAll<HTMLElement>('[data-selectable-clip-id]');
      const boxes: SelectableItemBox[] = [];
      itemNodes.forEach((node) => {
        const id = node.dataset.selectableClipId;
        const kind = node.dataset.selectableClipKind as 'v1' | 'overlay' | 'audio' | undefined;
        if (!id || !kind) return;
        const r = node.getBoundingClientRect();
        boxes.push({ id, kind, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      });
      const hits = findItemsIntersectingMarquee(viewportMarquee, boxes);
      onApplyMarqueeSelection(hits);
    };

    const onMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY);
      if (!didDrag && dist < 5) return;
      didDrag = true;
      collectAndApplyHits(ev.clientX, ev.clientY);
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (didDrag) {
        collectAndApplyHits(ev.clientX, ev.clientY);
        marqueeJustFinishedRef.current = true;
        window.setTimeout(() => {
          marqueeJustFinishedRef.current = false;
        }, 80);
      }
      setMarqueeBox(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startEdgeTrimDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    clipId: string,
    edge: 'in' | 'out'
  ) => {
    e.stopPropagation();
    if (v1Locked) return;
    const laneWidth = rulerLaneRef.current?.getBoundingClientRect().width ?? 600;
    const secPerPx = safeTotal / Math.max(200, laneWidth);
    let lastX = e.clientX;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - lastX;
      if (Math.abs(dx) < 2) return;
      lastX = ev.clientX;
      onTrimClipEdge(clipId, edge, dx * secPerPx);
    };
    const onUp = () => {
      setActiveSnapGuideSec(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startPositionedItemDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    itemId: string,
    initialStartSec: number,
    itemDurationSec: number,
    initialTrackId: TimelineTrackId,
    locked: boolean,
    compatibleGroup: 'visual' | 'audio',
    onUpdateStart: (nextStartSec: number, targetTrackId?: TimelineTrackId) => void
  ) => {
    if (locked || e.button !== 0) return;
    const targetTag = (e.target as HTMLElement | null)?.tagName;
    if (targetTag === 'BUTTON') return;
    e.stopPropagation();
    const laneWidth = rulerLaneRef.current?.getBoundingClientRect().width ?? 600;
    const secPerPx = safeTotal / Math.max(200, laneWidth);
    const originX = e.clientX;
    const originY = e.clientY;
    const thresholdSec = Math.max(0.14, safeTotal * (0.018 / Math.max(1, zoomPct / 100)));

    const resolveCompatibleTrackAtPoint = (
      clientX: number,
      clientY: number
    ): TimelineTrackId | undefined => {
      if (typeof document.elementsFromPoint !== 'function') return undefined;
      const els = document.elementsFromPoint(clientX, clientY);
      for (const el of els) {
        const lane = (el as HTMLElement).closest?.('[data-track-lane-id]') as HTMLElement | null;
        if (!lane) continue;
        if (lane.dataset.trackLocked === 'true') return undefined;
        const laneId = lane.dataset.trackLaneId as TimelineTrackId | undefined;
        const laneKind = lane.dataset.trackLaneKind;
        if (!laneId || !laneKind) continue;
        if (compatibleGroup === 'visual' && (laneKind === 'overlay-video' || laneKind === 'picture')) {
          return laneId;
        }
        if (compatibleGroup === 'audio' && laneKind === 'audio') {
          return laneId;
        }
      }
      return undefined;
    };

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - originX;
      const dy = ev.clientY - originY;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 4) return;
      const rawNext = Math.max(0, initialStartSec + dx * secPerPx);
      const hoveredTrack = resolveCompatibleTrackAtPoint(ev.clientX, ev.clientY);
      const effectiveTrackId = hoveredTrack ?? initialTrackId;
      const peerItems: ReadonlyArray<{
        id: string;
        trackId?: string;
        startSec: number;
        durationSec: number;
      }> = compatibleGroup === 'visual' ? brollClips : audioClips;
      const snappedRes = magneticSnapPositionedStart(
        peerItems,
        itemId,
        rawNext,
        itemDurationSec,
        effectiveTrackId,
        snapTargets,
        snapEnabled || magneticRippleEnabled,
        thresholdSec
      );
      setActiveSnapGuideSec(snappedRes.snapGuideSec);
      setPointerHoverTrackId(hoveredTrack ?? null);
      onUpdateStart(snappedRes.snappedSec, hoveredTrack);
    };
    const onUp = () => {
      setPointerHoverTrackId(null);
      setActiveSnapGuideSec(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startPositionedTrimDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    edge: 'in' | 'out',
    locked: boolean,
    onTrim: (edge: 'in' | 'out', deltaSec: number) => void
  ) => {
    e.stopPropagation();
    if (locked) return;
    const laneWidth = rulerLaneRef.current?.getBoundingClientRect().width ?? 600;
    const secPerPx = safeTotal / Math.max(200, laneWidth);
    let lastX = e.clientX;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - lastX;
      if (Math.abs(dx) < 2) return;
      lastX = ev.clientX;
      onTrim(edge, dx * secPerPx);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const extractDroppedTransitionId = (e: React.DragEvent): string | null => {
    const customPayload = e.dataTransfer.getData(VIDEO_TRANSITION_DRAG_MIME);
    const plainPayload = e.dataTransfer.getData('text/plain');
    return (
      parseTransitionDragPayload(customPayload) ??
      parseTransitionDragPayload(plainPayload)
    );
  };

  const extractMediaBinPayload = (e: React.DragEvent): MediaBinDragPayload | null => {
    const customPayload = e.dataTransfer.getData(MEDIA_BIN_DRAG_MIME);
    const plainPayload = e.dataTransfer.getData('text/plain');
    return (
      parseMediaBinDragPayload(customPayload) ??
      parseMediaBinDragPayload(plainPayload)
    );
  };

  const isTransitionDragEvent = (e: React.DragEvent): boolean => {
    const types = Array.from(e.dataTransfer.types || []);
    return types.includes(VIDEO_TRANSITION_DRAG_MIME);
  };

  const isMediaBinOrFileDragEvent = (e: React.DragEvent): boolean => {
    if (draggingClipId || draggingTrackId) return false;
    const types = Array.from(e.dataTransfer.types || []);
    if (types.includes(VIDEO_TRANSITION_DRAG_MIME)) return false;
    return (
      types.includes(MEDIA_BIN_DRAG_MIME) ||
      types.includes('Files') ||
      types.includes('text/plain')
    );
  };

  const handleTrackLaneDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    track: TimelineTrackState,
    shortCode: string
  ) => {
    if (track.locked || !isMediaBinOrFileDragEvent(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const dropSec = clientXToTimeSec(e.clientX, true);
    setDropTrackHighlight({ trackId: track.id, timeSec: dropSec, label: shortCode });
  };

  const handleTrackLaneDragLeave = (
    e: React.DragEvent<HTMLDivElement>,
    trackId: TimelineTrackId
  ) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setDropTrackHighlight((prev) => (prev?.trackId === trackId ? null : prev));
  };

  const handleTrackLaneDrop = (
    e: React.DragEvent<HTMLDivElement>,
    track: TimelineTrackState
  ) => {
    setDropTrackHighlight(null);
    setActiveSnapGuideSec(null);
    if (track.locked || draggingClipId || draggingTrackId) return;
    const dropSec = clientXToTimeSec(e.clientX, true);
    const binPayload = extractMediaBinPayload(e);
    if (binPayload && onDropMediaBinOnTrack) {
      e.preventDefault();
      e.stopPropagation();
      onDropMediaBinOnTrack(track.id, binPayload, dropSec);
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0 && onDropFilesOnTrack) {
      e.preventDefault();
      e.stopPropagation();
      onDropFilesOnTrack(track.id, e.dataTransfer.files, dropSec);
    }
  };

  const handleMinimapPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const gridEl = trackGridRef.current;
    if (!gridEl) return;
    const barRect = e.currentTarget.getBoundingClientRect();
    const panToClientX = (clientX: number) => {
      const ratio = Math.max(0, Math.min(1, (clientX - barRect.left) / Math.max(1, barRect.width)));
      const contentW = Math.max(1, gridEl.scrollWidth - trackHeaderPx);
      const viewW = Math.max(1, gridEl.clientWidth - trackHeaderPx);
      const maxScroll = Math.max(0, contentW - viewW);
      const desiredLeft = ratio * contentW - viewW * 0.5;
      gridEl.scrollLeft = Math.max(0, Math.min(maxScroll, desiredLeft));
      syncScrollMetrics();
    };
    panToClientX(e.clientX);
    const onMove = (ev: PointerEvent) => panToClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const cycleDensity = () => {
    setTrackRowHeights({});
    setTrackDensity((prev) => (prev === 'compact' ? 'normal' : prev === 'normal' ? 'tall' : 'compact'));
  };

  const playheadPct = Math.max(0, Math.min(100, (playheadSec / safeTotal) * 100));
  const hoverPct =
    hoverTimeSec !== null ? Math.max(0, Math.min(100, (hoverTimeSec / safeTotal) * 100)) : null;
  const snapGuidePct =
    activeSnapGuideSec !== null
      ? Math.max(0, Math.min(100, (activeSnapGuideSec / safeTotal) * 100))
      : null;
  const inPct =
    inOut.inSec !== null ? Math.max(0, Math.min(100, (inOut.inSec / safeTotal) * 100)) : null;
  const outPct =
    inOut.outSec !== null ? Math.max(0, Math.min(100, (inOut.outSec / safeTotal) * 100)) : null;

  const popoverTargetClip = audioXfadePopover
    ? clips.find((c) => c.id === audioXfadePopover.clipId) ?? null
    : null;
  const popoverPrevClip =
    audioXfadePopover && audioXfadePopover.clipIndex > 0
      ? clips[audioXfadePopover.clipIndex - 1] ?? null
      : null;

  return (
    <div
      data-testid="video-editor-timeline"
      data-track-count={tracks.length}
      data-magnetic-ripple={magneticRippleEnabled ? 'true' : 'false'}
      data-zoom-pct={zoomPct}
      className="flex-1 min-w-0 h-full bg-[#11151d] flex flex-col select-none overflow-hidden relative"
    >
      {/* Pro Multi-Track Sequence Action, Easy-Cut Magnetic & Zoom Bar */}
      <div className="h-9 px-2 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-1.5 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {/* Select / Multi-Select / Razor Tool Group */}
          <div
            role="group"
            aria-label="Timeline editing tool"
            className="inline-flex items-center rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5"
          >
            <button
              type="button"
              data-testid="timeline-tool-select"
              aria-pressed={toolMode === 'select' && !multiSelectMode}
              onClick={() => {
                onSetToolMode('select');
                if (multiSelectMode && onToggleMultiSelectMode) onToggleMultiSelectMode();
              }}
              title="Select & Trim Tool (V)"
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap ${
                toolMode === 'select' && !multiSelectMode
                  ? 'bg-[var(--studio-accent)] text-white shadow-sm'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <MousePointer2 className="w-3 h-3" />
              <span>Select</span>
            </button>
            {onToggleMultiSelectMode && (
              <button
                type="button"
                data-testid="timeline-tool-multiselect"
                aria-pressed={multiSelectMode}
                onClick={() => {
                  if (toolMode === 'razor') onSetToolMode('select');
                  onToggleMultiSelectMode();
                }}
                title="Multi-Select Mode — click multiple clips or Shift+drag marquee box"
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap ${
                  multiSelectMode
                    ? 'bg-[var(--studio-accent)] text-white font-semibold'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <CheckSquare className="w-3 h-3" />
                <span>Multi</span>
              </button>
            )}
            <button
              type="button"
              data-testid="timeline-tool-razor"
              aria-pressed={toolMode === 'razor'}
              onClick={() => {
                if (multiSelectMode && onToggleMultiSelectMode) onToggleMultiSelectMode();
                onSetToolMode('razor');
              }}
              title="Razor Easy-Cut Tool (C) — click any clip to split cleanly"
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap ${
                toolMode === 'razor'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Scissors className="w-3 h-3" />
              <span>Razor</span>
            </button>
          </div>

          {/* Easy Cut & Magnetic Ripple Trim Group (Split, Cut Left Q, Cut Right W, Freeze Hold) */}
          <button
            type="button"
            data-testid="video-editor-split-btn"
            disabled={totalTimelineItemCount === 0}
            onClick={() => onSplitAtTime(playheadSec)}
            title="Split selected layer clip (V1, V2/P1, or A2/A3+) at current playhead (Ctrl+K)"
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[10.5px] font-medium text-[var(--studio-ink)] disabled:opacity-35 whitespace-nowrap transition-colors"
          >
            <Scissors className="w-3 h-3 text-[var(--studio-accent-strong)]" />
            <span>Split</span>
          </button>

          {onRippleTrimAtPlayhead && (
            <div
              role="group"
              aria-label="Magnetic Ripple Easy Cut"
              className="inline-flex items-center rounded-md overflow-hidden border border-[#313c50]"
            >
              <button
                type="button"
                data-testid="timeline-ripple-trim-left-btn"
                disabled={totalTimelineItemCount === 0}
                onClick={() => onRippleTrimAtPlayhead('left')}
                title="Easy Cut Left (Q) — trim start of selected clip (Video, Overlay, or Audio) to playhead"
                className="inline-flex items-center gap-1 px-1.5 py-1 bg-[#212836] hover:bg-emerald-900/50 text-[10px] font-medium text-[#dbe7f7] hover:text-emerald-200 disabled:opacity-35 whitespace-nowrap border-r border-[#313c50]"
              >
                <ArrowLeftToLine className="w-3 h-3 text-emerald-400" />
                <span>Cut L</span>
                <kbd className="text-[8.5px] font-mono text-[#7c8ba6]">Q</kbd>
              </button>
              <button
                type="button"
                data-testid="timeline-ripple-trim-right-btn"
                disabled={totalTimelineItemCount === 0}
                onClick={() => onRippleTrimAtPlayhead('right')}
                title="Easy Cut Right (W) — trim end of selected clip (Video, Overlay, or Audio) to playhead"
                className="inline-flex items-center gap-1 px-1.5 py-1 bg-[#212836] hover:bg-emerald-900/50 text-[10px] font-medium text-[#dbe7f7] hover:text-emerald-200 disabled:opacity-35 whitespace-nowrap"
              >
                <ArrowRightToLine className="w-3 h-3 text-emerald-400" />
                <span>Cut R</span>
                <kbd className="text-[8.5px] font-mono text-[#7c8ba6]">W</kbd>
              </button>
            </div>
          )}

          {onExtractInOutRange && hasValidInOutRange && (
            <button
              type="button"
              data-testid="timeline-extract-range-btn"
              disabled={v1Locked}
              onClick={onExtractInOutRange}
              title="Extract marked In/Out range and magnetically join surrounding clips"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/55 text-[10px] font-semibold text-amber-200 whitespace-nowrap"
            >
              <Scissors className="w-3 h-3" />
              <span>Extract I/O</span>
            </button>
          )}

          {onFreezeFrameAtPlayhead && (
            <button
              type="button"
              data-testid="timeline-freeze-frame-btn"
              disabled={v1Locked || clips.length === 0}
              onClick={onFreezeFrameAtPlayhead}
              title="Insert 2.0s Hold / Freeze Frame at playhead"
              className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[10px] font-medium text-[#c8d5e8] hover:text-amber-200 disabled:opacity-35 whitespace-nowrap"
            >
              <PauseCircle className="w-3 h-3 text-amber-400" />
              <span>Hold</span>
            </button>
          )}

          {onAddGaussianBlur && (
            <button
              type="button"
              data-testid="timeline-add-gauss-btn"
              onClick={() => onAddGaussianBlur('portion', playheadSec)}
              title="Add Premiere-style Gaussian Blur FX clip (Portion or Full Length, V1/V2/All, Frame or Mask)"
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap ${
                gaussianBlurs.length > 0
                  ? 'bg-indigo-500/20 border-indigo-400/70 text-indigo-200 hover:bg-indigo-500/30'
                  : 'bg-[#212836] hover:bg-indigo-950/60 border-[#313c50] hover:border-indigo-400/60 text-[#c8d5e8] hover:text-indigo-200'
              }`}
            >
              <Droplets className="w-3 h-3 text-indigo-400" />
              <span>Gauss{gaussianBlurs.length > 0 ? ` (${gaussianBlurs.length})` : ''}</span>
            </button>
          )}

          {/* Dedicated Audio Crossfade Quick-Apply Trigger */}
          {(onUpdateClipAudioCrossfade || onApplyAudioCrossfadeAll) && (
            <button
              type="button"
              data-testid="timeline-audio-crossfade-btn"
              disabled={clips.length < 2 || v1Locked}
              onClick={() => {
                if (audioXfadePopover) {
                  setAudioXfadePopover(null);
                  return;
                }
                const targetId =
                  clips.findIndex((c) => c.id === selectedClipId) > 0
                    ? selectedClipId
                    : clips[1]?.id ?? '';
                if (targetId) openAudioCrossfadeEditor(targetId);
              }}
              title="Add or edit Audio Crossfade (Constant Power / Constant Gain / Exponential) between video clips"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors disabled:opacity-35 whitespace-nowrap ${
                audioXfadePopover || activeAudioCrossfadeCount > 0
                  ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-[#212836] border-[#313c50] text-[#c8d5e8] hover:border-emerald-400/60 hover:text-emerald-200'
              }`}
            >
              <AudioWaveform className="w-3 h-3 text-emerald-400" />
              <span>
                Audio X-Fade{activeAudioCrossfadeCount > 0 ? ` (${activeAudioCrossfadeCount})` : ''}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="video-editor-duplicate-btn"
            disabled={totalTimelineItemCount === 0}
            onClick={onDuplicateClip}
            title="Duplicate selected clip on any layer (Ctrl+D)"
            aria-label="Duplicate selected clip"
            className="p-1.5 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[#a9b8cf] hover:text-white disabled:opacity-35"
          >
            <Copy className="w-3 h-3" />
          </button>

          <button
            type="button"
            disabled={v1Locked || clips.length < 2}
            onClick={() => onMoveSelectedClip('left')}
            title="Move clip earlier"
            aria-label="Move clip earlier"
            className="p-1.5 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[#a9b8cf] hover:text-white disabled:opacity-35"
          >
            <MoveLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={v1Locked || clips.length < 2}
            onClick={() => onMoveSelectedClip('right')}
            title="Move clip later"
            aria-label="Move clip later"
            className="p-1.5 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[#a9b8cf] hover:text-white disabled:opacity-35"
          >
            <MoveRight className="w-3 h-3" />
          </button>

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo timeline edit (Ctrl+Z)"
            aria-label="Undo timeline edit"
            className="p-1 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[#a9b8cf] hover:text-white disabled:opacity-30"
          >
            <Undo2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo timeline edit (Ctrl+Shift+Z)"
            aria-label="Redo timeline edit"
            className="p-1 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[#a9b8cf] hover:text-white disabled:opacity-30"
          >
            <Redo2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            data-testid="timeline-delete-selected-btn"
            disabled={totalSelectedCount === 0 && totalTimelineItemCount === 0}
            onClick={onDeleteSelectedClip}
            title={
              totalSelectedCount > 1
                ? `Ripple Delete ${totalSelectedCount} selected items (Delete / Backspace)`
                : magneticRippleEnabled
                  ? 'Magnetic Ripple Delete — removes selected clip on any layer (Delete)'
                  : 'Delete selected clip from timeline (Delete)'
            }
            aria-label={
              totalSelectedCount > 1
                ? `Delete ${totalSelectedCount} selected clips`
                : 'Delete selected clip from timeline'
            }
            className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-[10px] font-medium transition-colors disabled:opacity-30 whitespace-nowrap ${
              totalSelectedCount > 1
                ? 'bg-red-500/25 border-red-400/65 text-red-100 hover:bg-red-500/40 font-semibold'
                : 'bg-[#212836] hover:bg-red-500/20 border-[#313c50] hover:border-red-400/55 text-[#b5c2d8] hover:text-red-200'
            }`}
          >
            <Trash2 className="w-3 h-3" />
            <span>{totalSelectedCount > 1 ? `Del (${totalSelectedCount})` : 'Del'}</span>
          </button>

          {onClearTimeline && totalTimelineItemCount > 0 && (
            <button
              type="button"
              data-testid="timeline-clear-all-btn"
              disabled={v1Locked}
              onClick={onClearTimeline}
              title="Remove all clips from the timeline (Undoable with Ctrl+Z)"
              aria-label="Clear timeline"
              className="px-1.5 py-1 rounded-md bg-[#212836] hover:bg-red-500/20 border border-[#313c50] hover:border-red-400/55 text-[10px] font-medium text-[#8d9cb5] hover:text-red-200 disabled:opacity-30 whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </div>

        {/* Right: Magnetic Ripple Auto-Attach + Close Gaps + Snap + Markers + In/Out */}
        <div className="flex items-center gap-1 shrink-0">
          {onToggleMagneticRipple && (
            <button
              type="button"
              data-testid="timeline-magnetic-ripple-btn"
              aria-pressed={magneticRippleEnabled}
              onClick={onToggleMagneticRipple}
              title="Magnetic Auto-Attach — cutting, trimming, or deleting automatically snaps clips flush to the previous clip with zero gaps"
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap ${
                magneticRippleEnabled
                  ? 'bg-emerald-500/18 border-emerald-400/65 text-emerald-200'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border-strong)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Link2 className="w-3 h-3" />
              <span>Magnetic</span>
            </button>
          )}

          {onMagneticCloseGaps && (brollClips.length > 1 || audioClips.length > 1) && (
            <button
              type="button"
              data-testid="timeline-close-gaps-btn"
              onClick={onMagneticCloseGaps}
              title="Magnetically close empty gaps on overlay & extra audio tracks"
              className="px-1.5 py-1 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[10px] font-medium text-[#b5c2d8] hover:text-emerald-200 whitespace-nowrap"
            >
              Close Gaps
            </button>
          )}

          <button
            type="button"
            data-testid="timeline-snap-btn"
            aria-pressed={snapEnabled}
            onClick={onToggleSnap}
            title="Toggle magnetic snapping to cuts, clips, and markers (S)"
            className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-md border text-[10px] font-medium transition-colors whitespace-nowrap ${
              snapEnabled
                ? 'bg-[#2d8ceb]/25 border-[#31a8ff] text-[#8fd0ff]'
                : 'bg-[#212836] border-[#313c50] text-[#8d9cb5]'
            }`}
          >
            <Magnet className="w-3 h-3" />
            <span>Snap</span>
          </button>

          <span className="w-px h-4 bg-[#2e3647] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            data-testid="video-timeline-add-marker-btn"
            onClick={onAddMarkerAtPlayhead}
            title="Add timeline marker at playhead (M)"
            aria-label="Add timeline marker at playhead"
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[10px] font-medium text-[#b5c2d8] hover:text-white whitespace-nowrap"
          >
            <Flag className="w-3 h-3 text-amber-400" />
            <span className="hidden xl:inline">Mark</span>
          </button>

          <button
            type="button"
            onClick={onSetInPoint}
            title="Mark In Point (I)"
            className="px-1.5 py-1 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[10px] font-mono text-[#b5c2d8] hover:text-white whitespace-nowrap"
          >
            In
          </button>
          <button
            type="button"
            onClick={onSetOutPoint}
            title="Mark Out Point (O)"
            className="px-1.5 py-1 rounded-md bg-[#212836] hover:bg-[#2a3447] border border-[#313c50] text-[10px] font-mono text-[#b5c2d8] hover:text-white whitespace-nowrap"
          >
            Out
          </button>
          {(inOut.inSec !== null || inOut.outSec !== null) && (
            <button
              type="button"
              onClick={onClearInOut}
              title="Clear In/Out range"
              className="px-1 py-1 rounded-md text-[10px] text-[#8d9cb5] hover:text-white whitespace-nowrap"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Dedicated Audio Crossfade Configuration Bar (Anchored cleanly below toolbar when active) */}
      {audioXfadePopover && popoverTargetClip && (
        <div
          data-testid="timeline-audio-crossfade-popover"
          className="px-3 py-2 border-b border-emerald-500/45 bg-[#0c1d1a] flex flex-wrap items-center justify-between gap-2.5 text-[10.5px] shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AudioWaveform className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold text-emerald-100 truncate">
                Audio Crossfade ·{' '}
                <span className="text-emerald-300 font-mono">
                  {popoverPrevClip ? `${popoverPrevClip.name}` : 'Prev'} → {popoverTargetClip.name}
                </span>
              </div>
              <div className="text-[9.5px] text-emerald-200/75">
                Blends audio seamlessly between clips — works on hard video cuts AND video transitions
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {AUDIO_CROSSFADE_PRESETS.map((preset) => {
              const isSelected = audioXfadeDraftCurve === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`audio-xfade-curve-${preset.id}`}
                  onClick={() => {
                    setAudioXfadeDraftCurve(preset.id);
                    if (preset.id === 'none') {
                      onUpdateClipAudioCrossfade?.(popoverTargetClip.id, 'none', 0);
                    } else {
                      const dur =
                        audioXfadeDraftDur >= 0.1 ? audioXfadeDraftDur : preset.defaultDurationSec;
                      setAudioXfadeDraftDur(dur);
                      onUpdateClipAudioCrossfade?.(popoverTargetClip.id, preset.id, dur);
                    }
                  }}
                  title={preset.description}
                  className={`px-2 py-1 rounded-md border text-[10px] font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-emerald-500/30 border-emerald-300 text-white font-semibold'
                      : 'bg-[#091412] border-emerald-500/30 text-emerald-200/80 hover:border-emerald-400/70 hover:text-white'
                  }`}
                >
                  {preset.shortLabel}
                </button>
              );
            })}

            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#091412] border border-emerald-500/30">
              <span className="text-[9.5px] text-emerald-300/80">Duration</span>
              <input
                type="range"
                data-testid="audio-xfade-duration-slider"
                min={0.15}
                max={3.0}
                step={0.05}
                disabled={audioXfadeDraftCurve === 'none'}
                value={audioXfadeDraftDur}
                onChange={(e) => {
                  const nextDur = Number(e.target.value);
                  setAudioXfadeDraftDur(nextDur);
                  if (audioXfadeDraftCurve !== 'none') {
                    onUpdateClipAudioCrossfade?.(popoverTargetClip.id, audioXfadeDraftCurve, nextDur);
                  }
                }}
                className="w-20 accent-emerald-400 h-1 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-[10px] text-emerald-100 w-9 text-right">
                {audioXfadeDraftDur.toFixed(2)}s
              </span>
            </div>

            {onApplyAudioCrossfadeAll && clips.length > 2 && (
              <button
                type="button"
                data-testid="audio-xfade-apply-all-btn"
                onClick={() => {
                  onApplyAudioCrossfadeAll(
                    audioXfadeDraftCurve,
                    audioXfadeDraftCurve === 'none' ? 0 : audioXfadeDraftDur
                  );
                }}
                className="px-2 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[10px] whitespace-nowrap"
              >
                Apply to All {clips.length - 1} Cuts
              </button>
            )}

            <button
              type="button"
              data-testid="audio-xfade-close-btn"
              onClick={() => setAudioXfadePopover(null)}
              aria-label="Close audio crossfade editor"
              className="p-1 rounded text-emerald-300/80 hover:text-white hover:bg-emerald-500/20"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Contextual Multi-Select Action Strip */}
      {(multiSelectMode || totalSelectedCount > 1) && (
        <div
          data-testid="timeline-multiclip-bar"
          className="h-7 px-3 border-b border-[#2d8ceb]/45 bg-[#122236] flex items-center justify-between gap-2 text-[10.5px] shrink-0 overflow-x-auto"
        >
          <span
            data-testid="timeline-multiselect-count"
            className="font-medium text-[#b9deff] whitespace-nowrap"
          >
            {totalSelectedCount > 0
              ? `${totalSelectedCount} ${totalSelectedCount === 1 ? 'item' : 'items'} selected`
              : 'Multi-Select Mode'}
            <span className="hidden sm:inline text-[#7fb2e6] font-normal">
              {' '}· Click clips or Shift+drag marquee box
            </span>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {onSelectAllClips && totalTimelineItemCount > 0 && (
              <button
                type="button"
                data-testid="timeline-select-all-btn"
                onClick={onSelectAllClips}
                className="px-2 py-0.5 rounded bg-[#1d2d44] hover:bg-[#243957] border border-[#2d8ceb]/40 text-[#d7ebff] font-medium whitespace-nowrap"
              >
                Select All ({totalTimelineItemCount})
              </button>
            )}
            {selectedClipIds.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => onBatchTransitionSelected('tr-wave')}
                  className="px-2 py-0.5 rounded bg-[#2d8ceb]/30 hover:bg-[#2d8ceb]/45 text-white font-medium whitespace-nowrap"
                >
                  Add Wave
                </button>
                <button
                  type="button"
                  onClick={() => onBatchTransitionSelected('tr-dip-black')}
                  className="px-2 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/40 text-amber-100 font-medium whitespace-nowrap"
                >
                  Dip to Black
                </button>
                <button
                  type="button"
                  onClick={onBatchMuteSelected}
                  className="px-2 py-0.5 rounded bg-[#0e1420]/70 hover:bg-[#0e1420] text-[#dce7f7] whitespace-nowrap"
                >
                  Toggle Mute
                </button>
              </>
            )}
            {onBatchDeleteSelected && totalSelectedCount > 0 && (
              <button
                type="button"
                data-testid="timeline-batch-delete-btn"
                onClick={onBatchDeleteSelected}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/30 hover:bg-red-500/50 border border-red-400/55 text-red-50 font-semibold whitespace-nowrap"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete Selected ({totalSelectedCount})</span>
              </button>
            )}
            <button
              type="button"
              data-testid="timeline-multiselect-done-btn"
              onClick={onClearMultiSelection}
              className="px-1.5 py-0.5 text-[#9eb2cf] hover:text-white whitespace-nowrap"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* High-Visibility Multi-Track Grid (Cursor-Anchored Wheel Zoom + Sticky Left Headers + Sticky Ruler) */}
      <div
        ref={trackGridRef}
        data-testid="timeline-track-grid"
        onPointerDown={handleTrackGridPointerDown}
        onScroll={syncScrollMetrics}
        onPointerLeave={() => setHoverTimeSec(null)}
        className={`flex-1 overflow-auto bg-[#0e1219] relative ${
          multiSelectMode ? 'cursor-crosshair' : ''
        }`}
      >
        {marqueeBox && (
          <div
            data-testid="timeline-marquee-box"
            style={{
              left: marqueeBox.left,
              top: marqueeBox.top,
              width: marqueeBox.width,
              height: marqueeBox.height,
            }}
            className="absolute pointer-events-none z-50 border border-[#2d8ceb] bg-[#2d8ceb]/20 shadow-[0_0_0_1px_rgba(45,140,235,0.35)]"
          />
        )}

        <div
          style={{
            width: zoomPct <= 100 ? '100%' : `${zoomPct}%`,
            minWidth: '100%',
          }}
          className="flex flex-col min-h-full relative"
        >
          {/* Sticky Top SMPTE Timecode Ruler (Plain Mouse Wheel Zooms Directly at Cursor!) */}
          <div className="sticky top-0 z-30 flex h-8 shrink-0">
            {/* Top-Left Corner with Sequence Timecode & Header Width Resizer */}
            <div
              data-testid="video-timeline-track-header-corner"
              style={{ width: trackHeaderPx }}
              className="relative shrink-0 sticky left-0 z-40 px-2 border-r border-b border-[#273041] bg-[#151a24] flex items-center justify-between text-[10px] font-mono text-[#94a3bd]"
            >
              <span className="truncate font-semibold text-[#dbe6f6] tabular-nums">
                {formatRulerTime(playheadSec)}
              </span>
              <span className="tabular-nums text-[#6d84a6] shrink-0 text-[9.5px]">
                / {formatRulerTime(safeTotal)}
              </span>
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize timeline track headers width"
                data-testid="video-resize-track-headers"
                title="Drag to resize track headers width — double-click to reset"
                onPointerDown={startHeaderWidthResize}
                onDoubleClick={(ev) => {
                  ev.stopPropagation();
                  setTrackHeaderPx(DEFAULT_TRACK_HEADER_W);
                }}
                className="absolute top-0 bottom-0 -right-[3px] w-[6px] cursor-col-resize z-50 hover:bg-[#31a8ff]/60 transition-colors"
              />
            </div>

            {/* Interactive Timecode Ruler */}
            <div
              ref={rulerLaneRef}
              data-testid="timeline-ruler"
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              title="Click/drag to scrub · Scroll wheel here to zoom at cursor"
              className="flex-1 border-b border-[#273041] bg-[#171d28] relative cursor-ew-resize overflow-hidden"
            >
              {/* In/Out Highlight Band */}
              {inPct !== null && outPct !== null && outPct > inPct && (
                <div
                  style={{ left: `${inPct}%`, width: `${outPct - inPct}%` }}
                  className="absolute inset-y-0 bg-[#31a8ff]/22 border-x border-[#31a8ff]/80 pointer-events-none"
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
                      <span className="text-[9.5px] font-mono tabular-nums text-[#a6b5cc] pl-1 leading-none mb-1">
                        {tick.label}
                      </span>
                    )}
                    <span
                      className={`w-px ${
                        tick.isMajor ? 'h-3 bg-[#4c5b75]' : 'h-1.5 bg-[#2d3748]'
                      }`}
                    />
                  </div>
                );
              })}

              {/* Hover Ghost Timecode Pill on Ruler */}
              {hoverPct !== null && hoverTimeSec !== null && !isScrubbing && (
                <div
                  style={{ left: `${hoverPct}%` }}
                  className="absolute top-0 bottom-0 w-px bg-white/30 pointer-events-none z-20"
                >
                  <span className="absolute top-0.5 left-1 px-1 rounded bg-[#0b1018]/90 text-[8.5px] font-mono tabular-nums text-[#cde3ff] whitespace-nowrap">
                    {formatRulerTime(hoverTimeSec)}
                  </span>
                </div>
              )}

              {/* Timeline Markers */}
              {markers.map((mk) => {
                const leftPct = Math.max(0, Math.min(98, (mk.timeSec / safeTotal) * 100));
                const alignClass =
                  leftPct < 5
                    ? 'translate-x-0'
                    : leftPct > 94
                      ? '-translate-x-full'
                      : '-translate-x-1/2';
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
                    className={`absolute top-0.5 ${alignClass} z-20 px-1 py-0.5 rounded bg-[#111827]/95 border text-[8.5px] font-medium text-white leading-none whitespace-nowrap hover:brightness-125`}
                  >
                    {mk.label}
                  </button>
                );
              })}

              {/* Playhead Cap on Ruler */}
              <div
                style={{ left: `${playheadPct}%` }}
                className="absolute top-0 bottom-0 w-0 pointer-events-none z-30"
              >
                <div className="w-3 h-3.5 -ml-[6px] bg-[#31a8ff] rounded-b-[3px] shadow-[0_1px_6px_rgba(49,168,255,0.85)]" />
              </div>
            </div>
          </div>

          {/* Dynamic Track Rows Container */}
          <div className="relative flex-1 flex flex-col">
            {/* Premiere Pro–Style FX Gaussian Blur Adjustment / Portion Track */}
            {gaussianBlurs.length > 0 && (
              <div
                data-testid="timeline-row-fx-gauss"
                style={{ height: '32px' }}
                className="flex shrink-0 border-b border-[#263042]"
              >
                <div
                  style={{ width: trackHeaderPx, minWidth: trackHeaderPx }}
                  className="sticky left-0 z-20 px-2 bg-[#141729] border-r border-[#2a3245] flex items-center justify-between gap-1 shrink-0"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-1 h-4 rounded-full bg-indigo-400 shrink-0" />
                    <Droplets className="w-3 h-3 text-indigo-300 shrink-0" />
                    <span className="text-[10px] font-mono font-bold text-indigo-200 truncate">
                      FX · Gauss
                    </span>
                  </div>
                  {onAddGaussianBlur && (
                    <button
                      type="button"
                      data-testid="timeline-fx-gauss-plus-btn"
                      onClick={() => onAddGaussianBlur('portion', playheadSec)}
                      title="Add another Gaussian Blur portion at playhead"
                      className="px-1 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/50 text-[9px] font-mono text-indigo-200"
                    >
                      +
                    </button>
                  )}
                </div>
                <div
                  data-testid="timeline-track-fx-gauss"
                  className="flex-1 bg-[#0e1020] relative overflow-hidden"
                >
                  {gaussianBlurs.map((gb) => {
                    const effStart = gb.timeScope === 'full' ? 0 : gb.startSec;
                    const effDur = gb.timeScope === 'full' ? safeTotal : gb.durationSec;
                    const leftPct = Math.max(0, Math.min(96, (effStart / safeTotal) * 100));
                    const widthPct = Math.max(
                      5,
                      Math.min(100 - leftPct, (effDur / safeTotal) * 100)
                    );
                    const isBlurSel = selectedGaussianBlurId === gb.id;
                    const targetBadge =
                      gb.targetLayer === 'v1'
                        ? 'V1'
                        : gb.targetLayer === 'v2'
                          ? 'V2'
                          : gb.targetLayer === 'v3'
                            ? 'V3'
                            : 'ALL';
                    return (
                      <div
                        key={gb.id}
                        data-testid={`timeline-gauss-${gb.id}`}
                        onPointerDown={(e) => {
                          if (toolMode === 'razor') return;
                          onSelectGaussianBlur?.(gb.id);
                          startPositionedItemDrag(
                            e,
                            gb.id,
                            effStart,
                            effDur,
                            'fx-gauss',
                            false,
                            'visual',
                            (nextStart) => onMoveGaussianBlur?.(gb.id, nextStart)
                          );
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (toolMode === 'razor' && onSplitGaussianBlurAtTime) {
                            onSplitGaussianBlurAtTime(gb.id, clientXToTimeSec(e.clientX, true));
                            return;
                          }
                          onSelectGaussianBlur?.(gb.id);
                        }}
                        style={{
                          left: `calc(${leftPct}% + 1px)`,
                          width: `calc(${widthPct}% - 2px)`,
                        }}
                        title={`${gb.name} · ${gb.blurriness}px (${targetBadge} · ${
                          gb.timeScope === 'full' ? 'Full Length' : `${effStart.toFixed(1)}s–${(effStart + effDur).toFixed(1)}s`
                        }) — Drag to move, pull edges to trim portion, or click to edit`}
                        className={`group absolute top-1 bottom-1 rounded-md border px-2 flex items-center justify-between gap-1 select-none overflow-hidden transition-colors ${
                          toolMode === 'razor' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
                        } ${
                          isBlurSel
                            ? 'bg-indigo-600/40 border-indigo-300 text-white shadow-[0_0_0_1px_rgba(165,180,252,0.55)]'
                            : 'bg-indigo-950/80 border-indigo-400/55 text-indigo-100 hover:border-indigo-300'
                        } ${gb.enabled ? '' : 'opacity-45'}`}
                      >
                        {/* Left Edge Trim Handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            startPositionedTrimDrag(e, 'in', false, (edge, deltaSec) =>
                              onTrimGaussianBlur?.(gb.id, edge, deltaSec)
                            );
                          }}
                          title="Drag left edge to trim Gaussian Blur start"
                          className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize bg-indigo-300/0 group-hover:bg-indigo-300/65 transition-colors z-10"
                        />
                        {/* Right Edge Trim Handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            startPositionedTrimDrag(e, 'out', false, (edge, deltaSec) =>
                              onTrimGaussianBlur?.(gb.id, edge, deltaSec)
                            );
                          }}
                          title="Drag right edge to trim Gaussian Blur end"
                          className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize bg-indigo-300/0 group-hover:bg-indigo-300/65 transition-colors z-10"
                        />

                        <div className="flex items-center gap-1 min-w-0">
                          <Droplets className="w-3 h-3 text-indigo-300 shrink-0" />
                          <span className="text-[10px] font-semibold truncate">
                            Gauss {Math.round(gb.blurriness)}px
                          </span>
                          <span className="px-1 py-0.2 rounded bg-black/40 border border-indigo-400/40 text-[8.5px] font-mono text-indigo-200 shrink-0">
                            {targetBadge}
                          </span>
                          <span className="text-[9px] font-mono text-indigo-300/90 shrink-0">
                            {gb.timeScope === 'full' ? 'Full' : `${effDur.toFixed(1)}s`}
                          </span>
                          {gb.maskShape !== 'full-frame' && (
                            <span className="px-1 rounded bg-amber-500/20 border border-amber-400/40 text-[8px] font-mono text-amber-200 shrink-0">
                              Mask
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onToggleGaussianBlurScope && (
                            <button
                              type="button"
                              data-testid={`timeline-gauss-scope-${gb.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleGaussianBlurScope(gb.id);
                              }}
                              title="Toggle between Full Length and Portion"
                              className="px-1 py-0.5 rounded bg-black/35 hover:bg-indigo-500/40 text-[8.5px] font-mono text-indigo-200"
                            >
                              {gb.timeScope === 'full' ? 'Portion' : 'Full'}
                            </button>
                          )}
                          {onRemoveGaussianBlur && (
                            <button
                              type="button"
                              data-testid={`timeline-gauss-delete-${gb.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveGaussianBlur(gb.id);
                              }}
                              title="Remove Gaussian Blur"
                              className="p-0.5 rounded hover:bg-rose-500/35 text-indigo-200 hover:text-rose-200"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tracks.map((track) => {
              const kind = track.kind ?? inferTrackKind(track);
              const shortCode = track.shortLabel || track.id.toUpperCase();
              const isV1 = track.id === 'v1';
              const isA1 = track.id === 'a1';
              const isT1 = kind === 'title';
              const isAudio = kind === 'audio';
              const isPicture = kind === 'picture';
              const isOverlayVideo = kind === 'video' && !isV1;

              const defaultRowPx = getDefaultTrackRowHeightPx(track, trackDensity);
              const resolvedRowPx = trackRowHeights[track.id] ?? defaultRowPx;

              const trackOverlays =
                isOverlayVideo || isPicture
                  ? brollClips.filter((ov) => (ov.trackId ?? 'v2') === track.id)
                  : [];
              const trackAudioClips =
                isAudio && !isA1
                  ? audioClips.filter((ac) => ac.trackId === track.id)
                  : [];

              const isLaneDropActive = dropTrackHighlight?.trackId === track.id;
              const isPointerCrossTrackTarget = pointerHoverTrackId === track.id;
              const isTrackReorderTarget =
                dropReorderTrackId === track.id && draggingTrackId !== track.id;
              const canReorderHeader = Boolean(onReorderTracks) && !isT1;

              const trackAccentBar = isV1
                ? 'bg-[#31a8ff]'
                : isPicture
                  ? 'bg-violet-400'
                  : isOverlayVideo
                    ? 'bg-purple-400'
                    : isT1
                      ? 'bg-sky-400'
                      : 'bg-emerald-400';

              return (
                <div
                  key={track.id}
                  data-testid={`timeline-row-${track.id}`}
                  style={{ height: `${resolvedRowPx}px` }}
                  className={`flex shrink-0 ${
                    isTrackReorderTarget ? 'border-t-2 border-t-[#2d8ceb]' : ''
                  } ${isA1 ? 'border-t border-t-[#2b3648]' : ''}`}
                >
                  {/* Sticky Left Track Header */}
                  <div
                    data-testid={`timeline-track-header-${track.id}`}
                    draggable={canReorderHeader}
                    onDragStart={(e) => {
                      if (!canReorderHeader) return;
                      draggingTrackIdRef.current = track.id;
                      setDraggingTrackId(track.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('application/x-trgvc-track-reorder', track.id);
                    }}
                    onDragOver={(e) => {
                      const activeSrc =
                        draggingTrackIdRef.current ||
                        draggingTrackId ||
                        (e.dataTransfer.types.includes('application/x-trgvc-track-reorder')
                          ? (e.dataTransfer.getData('application/x-trgvc-track-reorder') as TimelineTrackId)
                          : null);
                      if (!activeSrc || activeSrc === track.id || isT1) return;
                      const srcObj = tracks.find((t) => t.id === activeSrc);
                      if (!srcObj) return;
                      const srcIsAudio = srcObj.kind === 'audio' || srcObj.id.startsWith('a');
                      if (srcIsAudio !== isAudio) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setDropReorderTrackId(track.id);
                    }}
                    onDragLeave={() => {
                      if (dropReorderTrackId === track.id) setDropReorderTrackId(null);
                    }}
                    onDrop={(e) => {
                      const activeSrc =
                        draggingTrackIdRef.current ||
                        draggingTrackId ||
                        (e.dataTransfer.getData('application/x-trgvc-track-reorder') as TimelineTrackId);
                      if (!activeSrc || activeSrc === track.id || isT1 || !onReorderTracks) return;
                      const srcObj = tracks.find((t) => t.id === activeSrc);
                      if (!srcObj) return;
                      const srcIsAudio = srcObj.kind === 'audio' || srcObj.id.startsWith('a');
                      if (srcIsAudio !== isAudio) return;
                      e.preventDefault();
                      onReorderTracks(activeSrc, track.id);
                      draggingTrackIdRef.current = null;
                      setDraggingTrackId(null);
                      setDropReorderTrackId(null);
                    }}
                    onDragEnd={() => {
                      draggingTrackIdRef.current = null;
                      setDraggingTrackId(null);
                      setDropReorderTrackId(null);
                    }}
                    style={{ width: trackHeaderPx }}
                    title={
                      canReorderHeader
                        ? `Drag ${shortCode} header vertically to reorder track stacking`
                        : undefined
                    }
                    className={`relative shrink-0 sticky left-0 z-20 pl-2 pr-1.5 border-r border-b border-[#252d3c] bg-[#151a24] flex items-center justify-between gap-1 ${
                      canReorderHeader ? 'cursor-grab active:cursor-grabbing' : ''
                    } ${draggingTrackId === track.id ? 'opacity-50' : ''}`}
                  >
                    {/* Colored Track Kind Left Indicator Strip */}
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 top-0 bottom-0 w-[3px] ${trackAccentBar}`}
                    />

                    {/* Independent Track Row Height Resizer */}
                    <div
                      role="separator"
                      aria-orientation="horizontal"
                      aria-label={`Resize ${shortCode} track height`}
                      data-testid={`video-resize-track-row-${track.id}`}
                      title={`Drag to resize ${shortCode} track height — double-click to reset`}
                      onPointerDown={(ev) => startTrackRowHeightResize(track.id, defaultRowPx, ev)}
                      onDoubleClick={(ev) => {
                        ev.stopPropagation();
                        setTrackRowHeights((prev) => {
                          const next = { ...prev };
                          delete next[track.id];
                          return next;
                        });
                      }}
                      className="absolute left-0 right-0 -bottom-[2px] h-[5px] cursor-row-resize z-30 hover:bg-[#31a8ff]/60 transition-colors"
                    />

                    <div className="flex items-center gap-1.5 min-w-0">
                      {canReorderHeader && (
                        <GripVertical
                          aria-hidden="true"
                          className="w-2.5 h-2.5 text-[#526078] shrink-0"
                        />
                      )}
                      {isV1 ? (
                        <Film className="w-3.5 h-3.5 text-[#4db5ff] shrink-0" />
                      ) : isPicture ? (
                        <ImageIcon className="w-3 h-3 text-violet-400 shrink-0" />
                      ) : isOverlayVideo ? (
                        <Layers className="w-3 h-3 text-purple-400 shrink-0" />
                      ) : isT1 ? (
                        <Type className="w-3 h-3 text-sky-400 shrink-0" />
                      ) : (
                        <Music2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold text-[#e6edf8] leading-none flex items-center gap-1">
                          <span className="font-mono">{shortCode}</span>
                        </div>
                        <div className="text-[9px] text-[#7f8fa8] truncate mt-0.5 flex items-center gap-1">
                          <span className="truncate">{track.label}</span>
                          {isAudio && (
                            <button
                              type="button"
                              title="Click to cycle track gain (100% / 75% / 50% / 125%)"
                              onClick={() => {
                                if (!onTrackVolumeChange) return;
                                const cur = track.volumePct ?? 100;
                                const next = cur === 100 ? 75 : cur === 75 ? 50 : cur === 50 ? 125 : 100;
                                onTrackVolumeChange(track.id, next);
                              }}
                              className="text-[8.5px] font-mono tabular-nums text-emerald-300/80 hover:text-emerald-200 shrink-0"
                            >
                              {track.volumePct ?? 100}%
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {!isAudio && (
                        <button
                          type="button"
                          aria-label={`Toggle ${shortCode} track visibility`}
                          onClick={() => onToggleTrack(track.id, 'visible')}
                          className={`p-1 rounded hover:bg-[#232c3d] ${
                            track.visible ? 'text-[#b5c2d8]' : 'text-[#637087] opacity-50'
                          }`}
                        >
                          {track.visible ? (
                            <Eye className="w-3 h-3" />
                          ) : (
                            <EyeOff className="w-3 h-3" />
                          )}
                        </button>
                      )}

                      {isAudio && (
                        <>
                          <button
                            type="button"
                            aria-label={`Mute ${shortCode} audio track`}
                            onClick={() => onToggleTrack(track.id, 'muted')}
                            className={`p-1 rounded hover:bg-[#232c3d] ${
                              track.muted ? 'text-amber-400' : 'text-[#b5c2d8]'
                            }`}
                          >
                            {track.muted ? (
                              <VolumeX className="w-3 h-3" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label={`Solo ${shortCode} audio track`}
                            onClick={() => onToggleTrack(track.id, 'solo')}
                            className={`px-1 py-0.5 rounded text-[9px] font-mono font-bold ${
                              track.solo
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : 'text-[#7f8fa8] hover:text-white'
                            }`}
                          >
                            S
                          </button>
                        </>
                      )}

                      {!isT1 && (
                        <button
                          type="button"
                          aria-label={`Toggle ${shortCode} track lock`}
                          onClick={() => onToggleTrack(track.id, 'locked')}
                          className={`p-0.5 rounded hover:bg-[#232c3d] ${
                            track.locked ? 'text-amber-400' : 'text-[#7f8fa8]'
                          }`}
                        >
                          {track.locked ? (
                            <Lock className="w-2.5 h-2.5" />
                          ) : (
                            <Unlock className="w-2.5 h-2.5" />
                          )}
                        </button>
                      )}

                      {track.removable && onRemoveTrack && (
                        <button
                          type="button"
                          data-testid={`timeline-remove-track-${track.id}`}
                          aria-label={`Remove track ${shortCode}`}
                          title={`Remove track ${shortCode}`}
                          onClick={() => onRemoveTrack(track.id)}
                          className="p-0.5 rounded text-[#7f8fa8] hover:text-red-300 hover:bg-red-500/15"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* A) V1 MAIN VIDEO LANE (High-Visibility Clips + Razor Preview + Magnetic Seams + Transitions) */}
                  {isV1 && (
                    <div
                      data-testid="timeline-track-v1"
                      data-track-lane-id="v1"
                      data-track-lane-kind="v1"
                      data-track-locked={track.locked ? 'true' : 'false'}
                      onDragOver={(e) => handleTrackLaneDragOver(e, track, shortCode)}
                      onDragLeave={(e) => handleTrackLaneDragLeave(e, track.id)}
                      onDrop={(e) => handleTrackLaneDrop(e, track)}
                      onPointerMove={(e) => {
                        if (toolMode === 'razor') {
                          setHoverTimeSec(clientXToTimeSec(e.clientX, false));
                        }
                      }}
                      className={`flex-1 border-b border-[#252d3c] bg-[#111620] relative overflow-visible transition-colors ${
                        track.visible ? '' : 'opacity-40'
                      } ${toolMode === 'razor' ? 'cursor-crosshair' : ''} ${
                        isLaneDropActive ? 'bg-[#17304f]/70 ring-1 ring-inset ring-[#2d8ceb]' : ''
                      }`}
                    >
                      {isLaneDropActive && dropTrackHighlight && (
                        <div
                          style={{
                            left: `${Math.max(0, Math.min(98, (dropTrackHighlight.timeSec / safeTotal) * 100))}%`,
                          }}
                          className="absolute top-0 bottom-0 w-0.5 bg-[#2d8ceb] pointer-events-none z-30"
                        >
                          <span className="absolute top-1 left-1.5 px-1.5 py-0.5 rounded bg-[#2d8ceb] text-white text-[9px] font-mono font-semibold whitespace-nowrap shadow">
                            Drop on {shortCode} · {dropTrackHighlight.timeSec.toFixed(1)}s
                          </span>
                        </div>
                      )}

                      {timelineSlots.length === 0 ? (
                        <div
                          data-testid="timeline-v1-empty"
                          className="h-full w-full flex items-center justify-center px-3 text-[11px] text-[#7c8ca6] italic"
                        >
                          V1 Timeline is empty — drag video from Project Bin or drop files here
                        </div>
                      ) : (
                        timelineSlots.map((slot, slotIdx) => {
                          const isPrimary = slot.clip.id === selectedClipId;
                          const isMultiSelected = selectedClipIds.includes(slot.clip.id);
                          const leftPct = (slot.timelineStartSec / safeTotal) * 100;
                          const widthPct = Math.max(
                            3,
                            (slot.effectiveDurationSec / safeTotal) * 100
                          );
                          const isDropTarget =
                            dropTargetClipId === slot.clip.id &&
                            draggingClipId !== slot.clip.id;
                          const isLastSlot = slotIdx === timelineSlots.length - 1;
                          const isTrDropTarget =
                            dropTransitionClipId === `cut:${slot.clip.id}` ||
                            dropTransitionClipId === slot.clip.id;
                          const isIntroDropTarget = dropTransitionClipId === `intro:${slot.clip.id}`;
                          const isOutroDropTarget = dropTransitionClipId === `outro:${slot.clip.id}`;
                          const activeTr =
                            slotIdx > 0
                              ? findStudioTransition(slot.clip.transitionInId)
                              : null;
                          const activeIntroTr =
                            slotIdx === 0
                              ? findStudioTransition(slot.clip.transitionInId)
                              : null;
                          const activeOutroTr = isLastSlot
                            ? findStudioTransition(slot.clip.transitionOutId)
                            : null;
                          const clipVfxCount =
                            Array.isArray(slot.clip.vfxIds) && slot.clip.vfxIds.length > 0
                              ? slot.clip.vfxIds.length
                              : slot.clip.vfxId !== 'vfx-none'
                                ? 1
                                : 0;

                          const resolveDropEdgeForClipBody = (
                            e: React.DragEvent<HTMLDivElement>
                          ): TransitionEdgeKind => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
                            if (isLastSlot && relX >= 0.62) return 'outro';
                            if (slotIdx > 0) return 'cut';
                            return isLastSlot && relX >= 0.5 ? 'outro' : 'intro';
                          };

                          return (
                            <React.Fragment key={slot.clip.id}>
                              <div
                                data-testid={`video-clip-${slot.clip.id}`}
                                data-selectable-clip-kind="v1"
                                data-selectable-clip-id={slot.clip.id}
                                data-selected={isMultiSelected ? 'true' : 'false'}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onSelectClip(slot.clip.id, false);
                                  setClipContextMenu({
                                    x: e.clientX,
                                    y: e.clientY,
                                    kind: 'v1',
                                    id: slot.clip.id,
                                    name: slot.clip.name,
                                    clickTimeSec: clientXToTimeSec(e.clientX, true),
                                    muted: slot.clip.muted,
                                    locked: v1Locked,
                                  });
                                }}
                                draggable={toolMode === 'select' && !multiSelectMode && !v1Locked}
                                onDragStart={(e) => {
                                  if (toolMode !== 'select' || multiSelectMode || e.shiftKey || v1Locked) {
                                    e.preventDefault();
                                    return;
                                  }
                                  setDraggingClipId(slot.clip.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', slot.clip.id);
                                }}
                                onDragOver={(e) => {
                                  if (draggingClipId && draggingClipId !== slot.clip.id) {
                                    e.preventDefault();
                                    setDropTargetClipId(slot.clip.id);
                                  } else if (isTransitionDragEvent(e)) {
                                    e.preventDefault();
                                    const edge = resolveDropEdgeForClipBody(e);
                                    setDropTransitionClipId(`${edge}:${slot.clip.id}`);
                                  }
                                }}
                                onDragLeave={() => {
                                  if (dropTargetClipId === slot.clip.id) setDropTargetClipId(null);
                                  if (
                                    dropTransitionClipId &&
                                    dropTransitionClipId.endsWith(`:${slot.clip.id}`)
                                  ) {
                                    setDropTransitionClipId(null);
                                  }
                                }}
                                onDrop={(e) => {
                                  const droppedTrId = extractDroppedTransitionId(e);
                                  if (droppedTrId && onDropTransitionOnCut) {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const edge = resolveDropEdgeForClipBody(e);
                                    onDropTransitionOnCut(slot.clip.id, droppedTrId, edge);
                                  } else if (draggingClipId && draggingClipId !== slot.clip.id) {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    onReorderClips(draggingClipId, slot.clip.id);
                                  } else {
                                    const binPayload = extractMediaBinPayload(e);
                                    if (binPayload && onDropMediaBinOnTrack) {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      onDropMediaBinOnTrack(
                                        track.id,
                                        binPayload,
                                        clientXToTimeSec(e.clientX, true)
                                      );
                                    }
                                  }
                                  setDraggingClipId(null);
                                  setDropTargetClipId(null);
                                  setDropTransitionClipId(null);
                                  setDropTrackHighlight(null);
                                }}
                                onDragEnd={() => {
                                  setDraggingClipId(null);
                                  setDropTargetClipId(null);
                                  setDropTransitionClipId(null);
                                }}
                                onClick={(e) => {
                                  if (marqueeJustFinishedRef.current) return;
                                  if (toolMode === 'razor' && !v1Locked) {
                                    const clickSec = clientXToTimeSec(e.clientX, false);
                                    onSeek(clickSec);
                                    onSplitAtTime(clickSec, true);
                                    return;
                                  }
                                  const additive = multiSelectMode || e.shiftKey || e.ctrlKey || e.metaKey;
                                  onSelectClip(slot.clip.id, additive);
                                  if (!additive) {
                                    onSeek(slot.timelineStartSec);
                                  }
                                }}
                                style={{
                                  left: `calc(${leftPct}% + 1px)`,
                                  width: `calc(${widthPct}% - 2px)`,
                                  borderTopColor: slot.clip.colorTag,
                                }}
                                className={`group absolute top-1 bottom-1 rounded-md border border-t-[3px] flex flex-col justify-between px-2.5 py-1 transition-colors overflow-hidden ${
                                  isMultiSelected && (multiSelectMode || totalSelectedCount > 1)
                                    ? 'bg-[#1a375c] border-[#3da0ff] ring-1 ring-[#3da0ff]/75 text-white'
                                    : isPrimary
                                      ? 'bg-[#1a3352] border-[#42a9ff] text-white shadow-[inset_0_0_0_1px_rgba(66,169,255,0.28)]'
                                      : 'bg-[#172030] border-[#2e3b52] text-[#d5e0f0] hover:border-[#4c6184]'
                                } ${
                                  isDropTarget || isTrDropTarget ? 'ring-2 ring-amber-400' : ''
                                }`}
                              >
                                {/* Left Trim Handle */}
                                {toolMode === 'select' && !multiSelectMode && !v1Locked && (
                                  <div
                                    data-testid={`clip-trim-in-${slot.clip.id}`}
                                    onPointerDown={(e) => startEdgeTrimDrag(e, slot.clip.id, 'in')}
                                    title="Drag to trim clip start (In) — magnetically attaches"
                                    className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#31a8ff]/75 transition-colors z-10"
                                  />
                                )}

                                {/* Right Trim Handle */}
                                {toolMode === 'select' && !multiSelectMode && !v1Locked && (
                                  <div
                                    data-testid={`clip-trim-out-${slot.clip.id}`}
                                    onPointerDown={(e) => startEdgeTrimDrag(e, slot.clip.id, 'out')}
                                    title="Drag to trim clip end (Out) — magnetically ripples following clips"
                                    className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#31a8ff]/75 transition-colors z-10"
                                  />
                                )}

                                {/* Top row: Color dot + Clip Name + Duration + Quick Delete */}
                                <div className="flex items-center justify-between gap-1.5 min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {(multiSelectMode || totalSelectedCount > 1) && (
                                      <span
                                        aria-hidden="true"
                                        className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                                          isMultiSelected
                                            ? 'bg-[#2d8ceb] border-[#2d8ceb] text-white'
                                            : 'bg-[#0e1420] border-[#4b5b76] text-transparent'
                                        }`}
                                      >
                                        <Check className="w-2.5 h-2.5" />
                                      </span>
                                    )}
                                    {onUpdateClipColorTag && !v1Locked && (
                                      <button
                                        type="button"
                                        title="Click to cycle clip color label"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const idx = TIMELINE_CLIP_COLOR_PALETTE.findIndex(
                                            (c) => c.hex.toLowerCase() === slot.clip.colorTag.toLowerCase()
                                          );
                                          const nextColor =
                                            TIMELINE_CLIP_COLOR_PALETTE[
                                              (idx + 1) % TIMELINE_CLIP_COLOR_PALETTE.length
                                            ].hex;
                                          onUpdateClipColorTag(slot.clip.id, nextColor);
                                          setColorPickerClipId(
                                            colorPickerClipId === slot.clip.id ? null : slot.clip.id
                                          );
                                        }}
                                        style={{ backgroundColor: slot.clip.colorTag }}
                                        className="w-2.5 h-2.5 rounded shrink-0 border border-white/30 hover:scale-125 transition-transform"
                                      />
                                    )}
                                    <span className="text-[11.5px] font-semibold truncate tracking-tight">
                                      {slotIdx + 1}. {slot.clip.name}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <span className="text-[10px] font-mono tabular-nums text-[#a6bad6] font-medium">
                                      {slot.effectiveDurationSec.toFixed(1)}s
                                    </span>
                                    {!v1Locked && (
                                      <button
                                        type="button"
                                        data-testid={`timeline-delete-clip-${slot.clip.id}`}
                                        aria-label={`Delete ${slot.clip.name} from timeline`}
                                        title={`Ripple delete "${slot.clip.name}"`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (onDeleteClipById) {
                                            onDeleteClipById(slot.clip.id);
                                          } else {
                                            onSelectClip(slot.clip.id, false);
                                            onDeleteSelectedClip();
                                          }
                                        }}
                                        className="relative z-20 w-4 h-4 rounded flex items-center justify-center text-[11px] font-bold leading-none text-[#a3b3cc] hover:text-white hover:bg-red-500/85 transition-colors"
                                      >
                                        ×
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Crisp Filmstrip Frame Rhythm Guide */}
                                <div
                                  aria-hidden="true"
                                  className="flex items-center gap-1 opacity-30 pointer-events-none my-0.5"
                                >
                                  {Array.from({ length: 10 }).map((_, i) => (
                                    <span
                                      key={i}
                                      className="flex-1 h-1.5 rounded-[1px] bg-white/35"
                                    />
                                  ))}
                                </div>

                                {/* Bottom Clip Specs */}
                                <div className="flex items-center gap-1.5 text-[9.5px] font-mono tabular-nums text-[#9eb2ce] truncate">
                                  <span>{slot.clip.speed}×</span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {slot.clip.trimStartSec.toFixed(1)}s–{slot.clip.trimEndSec.toFixed(1)}s
                                  </span>
                                  {clipVfxCount > 0 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-sky-300 font-semibold">
                                        {clipVfxCount > 1 ? `${clipVfxCount} FX` : 'VFX'}
                                      </span>
                                    </>
                                  )}
                                  {slot.clip.reversed && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-amber-300 font-semibold">REV</span>
                                    </>
                                  )}
                                  {slot.clip.muted && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-rose-300 font-semibold">MUTE</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Opening Intro Transition Slot at Start of Clip 1 */}
                              {slotIdx === 0 && (
                                <button
                                  type="button"
                                  data-testid={`timeline-transition-intro-${slot.clip.id}`}
                                  aria-label={`Intro start transition: ${
                                    activeIntroTr ? activeIntroTr.name : 'None'
                                  }`}
                                  title={
                                    activeIntroTr
                                      ? `Intro Start: ${activeIntroTr.name} (${(
                                          slot.clip.transitionDurationSec ||
                                          activeIntroTr.defaultDurationSec
                                        ).toFixed(2)}s) — Click to edit or drop a transition here`
                                      : 'Video Start — Click or drop a transition for opening fade-in'
                                  }
                                  style={{ left: `${leftPct}%` }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectTransitionCut?.(slot.clip.id, 'intro');
                                  }}
                                  onDragOver={(e) => {
                                    if (!isTransitionDragEvent(e)) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setDropTransitionClipId(`intro:${slot.clip.id}`);
                                  }}
                                  onDragLeave={(e) => {
                                    e.stopPropagation();
                                    if (dropTransitionClipId === `intro:${slot.clip.id}`) {
                                      setDropTransitionClipId(null);
                                    }
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const trId = extractDroppedTransitionId(e);
                                    if (trId && onDropTransitionOnCut) {
                                      onDropTransitionOnCut(slot.clip.id, trId, 'intro');
                                    }
                                    setDropTransitionClipId(null);
                                  }}
                                  className={`absolute bottom-1 translate-x-1 z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9px] font-mono font-semibold shadow-md transition-all whitespace-nowrap ${
                                    isIntroDropTarget
                                      ? 'bg-[#17395f] border-[#31a8ff] text-white scale-105 ring-2 ring-[#31a8ff]/70'
                                      : activeIntroTr
                                        ? 'bg-[#0e243d]/95 border-[#31a8ff]/85 text-[#9ad4ff] hover:brightness-125'
                                        : 'bg-[#0b1019]/85 border-[#354157] text-[#8d9cb5] hover:border-[#31a8ff] hover:text-white'
                                  }`}
                                >
                                  <Waves className="w-2.5 h-2.5 shrink-0" />
                                  <span>
                                    {activeIntroTr
                                      ? `In: ${activeIntroTr.shortLabel} ${(
                                          slot.clip.transitionDurationSec ||
                                          activeIntroTr.defaultDurationSec
                                        ).toFixed(1)}s`
                                      : '+ In'}
                                  </span>
                                </button>
                              )}

                              {/* Clickable & Drag-and-Drop Video Transition Junction between Clip A and Clip B */}
                              {slotIdx > 0 && (
                                <button
                                  type="button"
                                  data-testid={`timeline-transition-junction-${slot.clip.id}`}
                                  aria-label={`Transition cut before ${slot.clip.name}: ${
                                    activeTr ? activeTr.name : 'Hard Cut'
                                  }`}
                                  title={
                                    activeTr
                                      ? `${activeTr.name} (${(
                                          slot.clip.transitionDurationSec ||
                                          activeTr.defaultDurationSec
                                        ).toFixed(2)}s) — Click to edit or drop a transition here`
                                      : 'Hard Cut — Click to open Transitions or drop Wave / Dip to Black here'
                                  }
                                  style={{ left: `${leftPct}%` }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectTransitionCut?.(slot.clip.id, 'cut');
                                  }}
                                  onDragOver={(e) => {
                                    if (!isTransitionDragEvent(e)) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setDropTransitionClipId(`cut:${slot.clip.id}`);
                                  }}
                                  onDragLeave={(e) => {
                                    e.stopPropagation();
                                    if (dropTransitionClipId === `cut:${slot.clip.id}`) {
                                      setDropTransitionClipId(null);
                                    }
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const trId = extractDroppedTransitionId(e);
                                    if (trId && onDropTransitionOnCut) {
                                      onDropTransitionOnCut(slot.clip.id, trId, 'cut');
                                    }
                                    setDropTransitionClipId(null);
                                  }}
                                  className={`absolute bottom-1 -translate-x-1/2 z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9px] font-mono font-semibold shadow-md transition-all whitespace-nowrap ${
                                    isTrDropTarget
                                      ? 'bg-[#17395f] border-[#31a8ff] text-white scale-105 ring-2 ring-[#31a8ff]/70'
                                      : activeTr
                                        ? activeTr.id === 'tr-dip-black'
                                          ? 'bg-[#1c1608]/95 border-amber-400/80 text-amber-200 hover:brightness-125'
                                          : 'bg-[#0e243d]/95 border-[#31a8ff]/85 text-[#9ad4ff] hover:brightness-125'
                                        : 'bg-[#0b1019]/90 border-[#354157] text-[#8d9cb5] hover:border-[#31a8ff] hover:text-white'
                                  }`}
                                >
                                  <Waves className="w-2.5 h-2.5 shrink-0" />
                                  <span>
                                    {activeTr
                                      ? `${activeTr.shortLabel} ${(
                                          slot.clip.transitionDurationSec ||
                                          activeTr.defaultDurationSec
                                        ).toFixed(1)}s`
                                      : '+ Fx'}
                                  </span>
                                </button>
                              )}

                              {/* Closing Outro Transition Slot */}
                              {isLastSlot && (
                                <button
                                  type="button"
                                  data-testid={`timeline-transition-outro-${slot.clip.id}`}
                                  aria-label={`Video end transition after ${slot.clip.name}: ${
                                    activeOutroTr ? activeOutroTr.name : 'None'
                                  }`}
                                  title={
                                    activeOutroTr
                                      ? `Video End: ${activeOutroTr.name} (${(
                                          slot.clip.transitionOutDurationSec ||
                                          activeOutroTr.defaultDurationSec
                                        ).toFixed(2)}s) — Click to edit or drop a transition here`
                                      : 'Video End — Click or drop Dip to Black / Wave here for ending outro transition'
                                  }
                                  style={{ left: `${Math.min(100, leftPct + widthPct)}%` }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectTransitionCut?.(slot.clip.id, 'outro');
                                  }}
                                  onDragOver={(e) => {
                                    if (!isTransitionDragEvent(e)) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setDropTransitionClipId(`outro:${slot.clip.id}`);
                                  }}
                                  onDragLeave={(e) => {
                                    e.stopPropagation();
                                    if (dropTransitionClipId === `outro:${slot.clip.id}`) {
                                      setDropTransitionClipId(null);
                                    }
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const trId = extractDroppedTransitionId(e);
                                    if (trId && onDropTransitionOnCut) {
                                      onDropTransitionOnCut(slot.clip.id, trId, 'outro');
                                    }
                                    setDropTransitionClipId(null);
                                  }}
                                  className={`absolute bottom-1 -translate-x-[calc(100%+4px)] z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9px] font-mono font-semibold shadow-md transition-all whitespace-nowrap ${
                                    isOutroDropTarget
                                      ? 'bg-[#2b2108] border-amber-400 text-amber-100 scale-105 ring-2 ring-amber-400/70'
                                      : activeOutroTr
                                        ? activeOutroTr.id === 'tr-dip-black'
                                          ? 'bg-[#1c1608]/95 border-amber-400/85 text-amber-200 hover:brightness-125'
                                          : 'bg-[#0e243d]/95 border-[#31a8ff]/85 text-[#9ad4ff] hover:brightness-125'
                                        : 'bg-[#0b1019]/90 border-[#354157] text-[#8d9cb5] hover:border-amber-400 hover:text-amber-100'
                                  }`}
                                >
                                  <Waves className="w-2.5 h-2.5 shrink-0" />
                                  <span>
                                    {activeOutroTr
                                      ? `End: ${activeOutroTr.shortLabel} ${(
                                          slot.clip.transitionOutDurationSec ||
                                          activeOutroTr.defaultDurationSec
                                        ).toFixed(1)}s`
                                      : '+ End'}
                                  </span>
                                </button>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* B) OVERLAY VIDEO (V2, V3...) & PICTURE TRACKS (P1, P2...) */}
                  {(isOverlayVideo || isPicture) && (
                    <div
                      data-testid={`timeline-track-${track.id}`}
                      data-track-lane-id={track.id}
                      data-track-lane-kind={isPicture ? 'picture' : 'overlay-video'}
                      data-track-locked={track.locked ? 'true' : 'false'}
                      onDragOver={(e) => handleTrackLaneDragOver(e, track, shortCode)}
                      onDragLeave={(e) => handleTrackLaneDragLeave(e, track.id)}
                      onDrop={(e) => handleTrackLaneDrop(e, track)}
                      className={`flex-1 border-b border-[#252d3c] bg-[#0f141d] relative flex items-center px-1 transition-colors ${
                        track.visible ? '' : 'opacity-40'
                      } ${
                        isLaneDropActive || isPointerCrossTrackTarget
                          ? 'bg-[#17304f]/70 ring-1 ring-inset ring-[#2d8ceb]'
                          : ''
                      }`}
                    >
                      {isLaneDropActive && dropTrackHighlight && (
                        <div
                          style={{
                            left: `${Math.max(0, Math.min(98, (dropTrackHighlight.timeSec / safeTotal) * 100))}%`,
                          }}
                          className="absolute top-0 bottom-0 w-0.5 bg-[#2d8ceb] pointer-events-none z-30"
                        >
                          <span className="absolute top-0.5 left-1.5 px-1.5 py-0.5 rounded bg-[#2d8ceb] text-white text-[9px] font-mono font-semibold whitespace-nowrap shadow">
                            Drop on {shortCode} · {dropTrackHighlight.timeSec.toFixed(1)}s
                          </span>
                        </div>
                      )}
                      {trackOverlays.length === 0 ? (
                        <button
                          type="button"
                          data-testid={
                            track.id === 'v2'
                              ? 'timeline-add-broll-btn'
                              : `timeline-add-item-${track.id}`
                          }
                          disabled={track.locked}
                          onClick={() =>
                            isPicture && onAddPictureToTrack
                              ? onAddPictureToTrack(track.id)
                              : onAddQuickBroll(track.id)
                          }
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] text-[#7c8ca6] transition-colors disabled:opacity-35 ${
                            isPicture
                              ? 'hover:text-violet-300 hover:bg-violet-500/10'
                              : 'hover:text-purple-300 hover:bg-purple-500/10'
                          }`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>
                            {isPicture
                              ? `Drop Picture here or click to add (${shortCode})`
                              : `Drop Video/B-Roll here or click to add (${shortCode})`}
                          </span>
                        </button>
                      ) : (
                        trackOverlays.map((ov) => {
                          const leftPct = Math.max(0, Math.min(96, (ov.startSec / safeTotal) * 100));
                          const widthPct = Math.max(
                            6,
                            Math.min(100 - leftPct, (ov.durationSec / safeTotal) * 100)
                          );
                          const isPicItem = ov.mediaKind === 'picture' || isPicture;
                          const isOvSelected = selectedOverlayIds.includes(ov.id);
                          return (
                            <div
                              key={ov.id}
                              data-testid={`timeline-broll-${ov.id}`}
                              data-selectable-clip-kind="overlay"
                              data-selectable-clip-id={ov.id}
                              data-selected={isOvSelected ? 'true' : 'false'}
                              onPointerMove={(e) => {
                                if (toolMode === 'razor') {
                                  setHoverTimeSec(clientXToTimeSec(e.clientX, false));
                                }
                              }}
                              onPointerLeave={() => {
                                if (toolMode === 'razor') setHoverTimeSec(null);
                              }}
                              onPointerDown={(e) => {
                                if (toolMode === 'razor' || multiSelectMode || e.shiftKey || !onMoveOverlayClip) return;
                                startPositionedItemDrag(
                                  e,
                                  ov.id,
                                  ov.startSec,
                                  ov.durationSec,
                                  ov.trackId ?? track.id,
                                  track.locked,
                                  'visual',
                                  (nextSec, targetTrackId) =>
                                    onMoveOverlayClip(ov.id, nextSec, targetTrackId)
                                );
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onToggleOverlaySelection?.(ov.id, false);
                                setClipContextMenu({
                                  x: e.clientX,
                                  y: e.clientY,
                                  kind: 'overlay',
                                  id: ov.id,
                                  name: ov.name,
                                  clickTimeSec: clientXToTimeSec(e.clientX, true),
                                  locked: track.locked,
                                });
                              }}
                              onClick={(e) => {
                                if (marqueeJustFinishedRef.current) return;
                                e.stopPropagation();
                                if (toolMode === 'razor') {
                                  if (!track.locked && onSplitOverlayClipAtTime) {
                                    const cutTime = clientXToTimeSec(e.clientX, true);
                                    onSplitOverlayClipAtTime(ov.id, cutTime);
                                  }
                                  return;
                                }
                                if (onToggleOverlaySelection) {
                                  const additive = multiSelectMode || e.shiftKey || e.ctrlKey || e.metaKey;
                                  onToggleOverlaySelection(ov.id, additive);
                                }
                              }}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              className={`group/ov absolute top-1 bottom-1 rounded-md border px-2 flex items-center justify-between gap-1 overflow-hidden ${
                                track.locked
                                  ? 'cursor-not-allowed'
                                  : toolMode === 'razor'
                                    ? 'cursor-crosshair'
                                    : multiSelectMode
                                      ? 'cursor-pointer'
                                      : 'cursor-grab active:cursor-grabbing'
                              } ${
                                isOvSelected
                                  ? 'bg-[#1a3354] border-[#2d8ceb] ring-1 ring-[#2d8ceb]/75'
                                  : isPicItem
                                    ? 'bg-violet-950/85 border-violet-400/65 hover:border-violet-300'
                                    : 'bg-purple-950/80 border-purple-400/60 hover:border-purple-300'
                              }`}
                            >
                              {!track.locked && onTrimOverlayClip && (
                                <>
                                  <div
                                    onPointerDown={(e) =>
                                      startPositionedTrimDrag(
                                        e,
                                        'in',
                                        track.locked,
                                        (edge, delta) => onTrimOverlayClip(ov.id, edge, delta)
                                      )
                                    }
                                    title="Drag to trim overlay start"
                                    className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/45 z-10"
                                  />
                                  <div
                                    onPointerDown={(e) =>
                                      startPositionedTrimDrag(
                                        e,
                                        'out',
                                        track.locked,
                                        (edge, delta) => onTrimOverlayClip(ov.id, edge, delta)
                                      )
                                    }
                                    title="Drag to trim overlay end"
                                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/45 z-10"
                                  />
                                </>
                              )}
                              <div className="min-w-0 flex items-center gap-1.5 text-[10px] text-purple-100 truncate">
                                {(multiSelectMode || totalSelectedCount > 1) && (
                                  <span
                                    aria-hidden="true"
                                    className={`w-3 h-3 rounded border flex items-center justify-center shrink-0 ${
                                      isOvSelected
                                        ? 'bg-[#2d8ceb] border-[#2d8ceb] text-white'
                                        : 'bg-[#0e1420] border-[#4b5b76] text-transparent'
                                    }`}
                                  >
                                    <Check className="w-2 h-2" />
                                  </span>
                                )}
                                <span className="font-semibold truncate">{ov.name}</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onCycleBrollLayout(ov.id);
                                  }}
                                  title="Click to cycle PiP / Split / Full / Blend layout"
                                  className="px-1 py-0.5 rounded bg-purple-900/70 hover:bg-purple-700/80 border border-purple-400/40 font-mono tabular-nums text-[8.5px] text-purple-200 shrink-0"
                                >
                                  {LAYOUT_SHORT[ov.layout]}
                                </button>
                                <span className="font-mono tabular-nums text-[9px] text-purple-300/90 shrink-0">
                                  {ov.durationSec.toFixed(1)}s
                                </span>
                              </div>
                              <div className="relative z-10 flex items-center gap-0.5 shrink-0">
                                {!track.locked && onSplitOverlayClipAtTime && (
                                  <button
                                    type="button"
                                    data-testid={`timeline-broll-split-${ov.id}`}
                                    aria-label={`Split ${ov.name}`}
                                    title="Split overlay at playhead (or midpoint)"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const inside =
                                        playheadSec > ov.startSec + 0.25 &&
                                        playheadSec < ov.startSec + ov.durationSec - 0.25;
                                      const cutAt = inside
                                        ? playheadSec
                                        : ov.startSec + ov.durationSec / 2;
                                      onSplitOverlayClipAtTime(ov.id, cutAt);
                                    }}
                                    className={`p-0.5 rounded text-purple-200 hover:text-amber-300 hover:bg-black/35 transition-opacity ${
                                      isOvSelected ? 'opacity-100' : 'opacity-0 group-hover/ov:opacity-100'
                                    }`}
                                  >
                                    <Scissors className="w-2.5 h-2.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Remove ${ov.name}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onRemoveBroll(ov.id);
                                  }}
                                  className="text-purple-300/75 hover:text-red-300 text-[10px] font-bold px-0.5 shrink-0"
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* C) TITLES & LOWER-THIRDS TRACK (T1) — MOVABLE, TRIMMABLE, SPLITTABLE TITLE CLIPS */}
                  {isT1 && (
                    <div
                      data-testid="timeline-track-t1"
                      data-track-lane-id="t1"
                      data-track-lane-kind="title"
                      data-track-locked={track.locked ? 'true' : 'false'}
                      className={`flex-1 border-b border-[#252d3c] bg-[#0e131c] relative flex items-center px-1 overflow-hidden ${
                        track.visible ? '' : 'opacity-40'
                      }`}
                    >
                      {titleClips.length === 0 ? (
                        <div className="flex items-center gap-1.5 w-full">
                          <button
                            type="button"
                            data-testid="timeline-add-title-btn"
                            disabled={track.locked}
                            onClick={() => {
                              if (onAddTitleClip) {
                                onAddTitleClip(playheadSec);
                              } else {
                                onOpenTitlesTab();
                              }
                            }}
                            className={`h-5 px-2.5 rounded-md border text-[10px] flex items-center gap-1.5 transition-colors max-w-full truncate disabled:opacity-40 ${
                              titleOverlay.enabled
                                ? 'bg-sky-950/75 border-sky-400/50 text-sky-100 hover:border-sky-300'
                                : 'bg-transparent border-transparent text-[#7c8ca6] hover:text-sky-300 hover:bg-sky-500/10'
                            }`}
                          >
                            <Plus className="w-3 h-3 shrink-0" />
                            <span className="font-medium truncate">
                              {titleOverlay.enabled
                                ? `${titleOverlay.headline || 'Untitled Title'} · ${titleOverlay.position} (Click to add movable T1 clip)`
                                : 'Add movable Title / Lower-Third clip on Track T1'}
                            </span>
                          </button>
                        </div>
                      ) : (
                        <>
                          {titleClips.map((tc) => {
                            const leftPct = Math.max(0, Math.min(96, (tc.startSec / safeTotal) * 100));
                            const widthPct = Math.max(
                              5,
                              Math.min(100 - leftPct, (tc.durationSec / safeTotal) * 100)
                            );
                            const isTitleSelected = selectedTitleIds.includes(tc.id);
                            return (
                              <div
                                key={tc.id}
                                data-testid={`timeline-title-${tc.id}`}
                                data-selectable-clip-kind="title"
                                data-selectable-clip-id={tc.id}
                                data-selected={isTitleSelected ? 'true' : 'false'}
                                onPointerMove={(e) => {
                                  if (toolMode === 'razor') {
                                    setHoverTimeSec(clientXToTimeSec(e.clientX, false));
                                  }
                                }}
                                onPointerLeave={() => {
                                  if (toolMode === 'razor') setHoverTimeSec(null);
                                }}
                                onPointerDown={(e) => {
                                  if (toolMode === 'razor' || multiSelectMode || e.shiftKey || !onMoveTitleClip) return;
                                  startPositionedItemDrag(
                                    e,
                                    tc.id,
                                    tc.startSec,
                                    tc.durationSec,
                                    tc.trackId,
                                    track.locked,
                                    'visual',
                                    (nextSec) => onMoveTitleClip(tc.id, nextSec)
                                  );
                                }}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onToggleTitleSelection?.(tc.id, false);
                                  setClipContextMenu({
                                    x: e.clientX,
                                    y: e.clientY,
                                    kind: 'title',
                                    id: tc.id,
                                    name: tc.headline || 'Title',
                                    clickTimeSec: clientXToTimeSec(e.clientX, true),
                                    locked: track.locked,
                                  });
                                }}
                                onClick={(e) => {
                                  if (marqueeJustFinishedRef.current) return;
                                  e.stopPropagation();
                                  if (toolMode === 'razor') {
                                    if (!track.locked && onSplitTitleClipAtTime) {
                                      const cutTime = clientXToTimeSec(e.clientX, true);
                                      onSplitTitleClipAtTime(tc.id, cutTime);
                                    }
                                    return;
                                  }
                                  if (onToggleTitleSelection) {
                                    const additive = multiSelectMode || e.shiftKey || e.ctrlKey || e.metaKey;
                                    onToggleTitleSelection(tc.id, additive);
                                  }
                                }}
                                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                className={`group/title absolute top-0.5 bottom-0.5 rounded-md border px-2 flex items-center justify-between gap-1 overflow-hidden ${
                                  track.locked
                                    ? 'cursor-not-allowed'
                                    : toolMode === 'razor'
                                      ? 'cursor-crosshair'
                                      : 'cursor-grab active:cursor-grabbing'
                                } ${
                                  tc.hidden
                                    ? 'bg-[#171d26] border-[#334054] opacity-55'
                                    : isTitleSelected
                                      ? 'bg-sky-900/90 border-sky-300 ring-1 ring-sky-400/80 text-white'
                                      : 'bg-sky-950/85 border-sky-500/55 hover:border-sky-300 text-sky-100'
                                }`}
                              >
                                {!track.locked && onTrimTitleClip && (
                                  <>
                                    <div
                                      onPointerDown={(e) =>
                                        startPositionedTrimDrag(
                                          e,
                                          'in',
                                          track.locked,
                                          (edge, delta) => onTrimTitleClip(tc.id, edge, delta)
                                        )
                                      }
                                      title="Drag left edge to trim title start"
                                      className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-sky-300/75 z-10"
                                    />
                                    <div
                                      onPointerDown={(e) =>
                                        startPositionedTrimDrag(
                                          e,
                                          'out',
                                          track.locked,
                                          (edge, delta) => onTrimTitleClip(tc.id, edge, delta)
                                        )
                                      }
                                      title="Drag right edge to trim title end"
                                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-sky-300/75 z-10"
                                    />
                                  </>
                                )}
                                <span className="relative z-10 flex items-center gap-1.5 text-[10px] font-medium truncate min-w-0">
                                  <Type className="w-2.5 h-2.5 text-sky-300 shrink-0" />
                                  <span className="truncate font-semibold">{tc.headline || 'Title'}</span>
                                  <span className="font-mono tabular-nums text-[9px] text-sky-300 shrink-0">
                                    {tc.durationSec.toFixed(1)}s
                                  </span>
                                </span>
                                <div className="relative z-10 flex items-center gap-0.5 shrink-0">
                                  {!track.locked && onSplitTitleClipAtTime && (
                                    <button
                                      type="button"
                                      data-testid={`timeline-title-split-${tc.id}`}
                                      aria-label={`Split title ${tc.headline}`}
                                      title="Split title clip"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const inside =
                                          playheadSec > tc.startSec + 0.25 &&
                                          playheadSec < tc.startSec + tc.durationSec - 0.25;
                                        onSplitTitleClipAtTime(
                                          tc.id,
                                          inside ? playheadSec : tc.startSec + tc.durationSec / 2
                                        );
                                      }}
                                      className={`p-0.5 rounded text-sky-200 hover:text-amber-300 hover:bg-black/40 transition-opacity ${
                                        isTitleSelected ? 'opacity-100' : 'opacity-0 group-hover/title:opacity-100'
                                      }`}
                                    >
                                      <Scissors className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                  {!track.locked && onRemoveTitleClip && (
                                    <button
                                      type="button"
                                      aria-label={`Remove title ${tc.headline}`}
                                      title="Remove title clip"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onRemoveTitleClip(tc.id);
                                      }}
                                      className="p-0.5 rounded text-sky-300/80 hover:text-rose-300"
                                    >
                                      <X className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          {!track.locked && onAddTitleClip && (
                            <button
                              type="button"
                              data-testid="timeline-add-title-btn"
                              onClick={() => onAddTitleClip(playheadSec)}
                              title="Add another title clip at playhead"
                              className="absolute right-1 top-1/2 -translate-y-1/2 z-20 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#0b121c]/90 border border-sky-500/45 text-[9px] text-sky-200 hover:border-sky-300 hover:text-white"
                            >
                              <Plus className="w-2.5 h-2.5" />
                              <span>Title</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* D) A1 SEQUENCE AUDIO TRACK + INTERACTIVE PER-CUT AUDIO CROSSFADE WEDGES */}
                  {isA1 && (
                    <div
                      data-testid="timeline-track-a1"
                      className={`flex-1 border-b border-[#252d3c] bg-[#0d1517] relative flex items-center px-0 overflow-visible ${
                        track.muted ? 'opacity-45' : ''
                      }`}
                    >
                      {replaceWithStudioAudio ? (
                        <>
                          <div className="absolute inset-1 rounded-md bg-[#0d1e1b] border border-emerald-500/40 overflow-hidden flex items-center px-1 gap-[2px] pointer-events-none">
                            {waveformBars.map((amp, i) => (
                              <span
                                key={i}
                                style={{
                                  height: `${track.muted ? 8 : Math.round(amp * 82)}%`,
                                }}
                                className="flex-1 rounded-[1px] bg-emerald-400/60"
                              />
                            ))}
                          </div>
                          <div className="relative z-10 w-full flex items-center justify-between gap-2 px-2">
                            <span className="text-[10px] font-mono truncate text-emerald-100/95 drop-shadow">
                              {track.muted
                                ? 'A1 Audio Track Muted'
                                : `TRGVC Studio Track · ${studioTrackTitle}`}
                            </span>
                            {hasStudioAudio && (
                              <button
                                type="button"
                                onClick={onToggleStudioAudio}
                                className="px-2 py-0.5 rounded-md text-[10px] font-medium border transition-colors whitespace-nowrap shrink-0 bg-emerald-500/30 border-emerald-400/70 text-emerald-100"
                              >
                                Using Studio Track
                              </button>
                            )}
                          </div>
                        </>
                      ) : timelineSlots.length > 0 ? (
                        <div className="relative w-full h-full">
                          {timelineSlots.map((slot, slotIdx) => {
                            const clip = slot.clip;
                            const leftPct = (slot.timelineStartSec / safeTotal) * 100;
                            const widthPct = Math.max(2, (slot.effectiveDurationSec / safeTotal) * 100);
                            const isClipSelected =
                              clip.id === selectedClipId || selectedClipIds.includes(clip.id);
                            const rawPeaks =
                              clip.sourceKind === 'upload'
                                ? clipWaveforms[clip.fileIndex] ?? null
                                : null;
                            const hasDecodedPeaks = Boolean(rawPeaks && rawPeaks.length > 0);
                            const barCount = Math.max(18, Math.min(84, Math.round(widthPct * 1.1)));
                            const peaks = hasDecodedPeaks
                              ? sliceClipWaveformPeaks(
                                  rawPeaks!,
                                  clip.trimStartSec,
                                  clip.trimEndSec,
                                  clip.sourceDurationSec,
                                  barCount
                                )
                              : buildDeterministicWaveformBars(
                                  `${clip.id}-${clip.trimStartSec}-${clip.trimEndSec}`,
                                  barCount
                                );
                            const fadeInPct = Math.max(
                              0,
                              Math.min(50, (clip.fadeInSec / Math.max(0.2, slot.effectiveDurationSec)) * 100)
                            );
                            const fadeOutPct = Math.max(
                              0,
                              Math.min(50, (clip.fadeOutSec / Math.max(0.2, slot.effectiveDurationSec)) * 100)
                            );
                            const gainScale = clip.muted
                              ? 0.08
                              : Math.max(0.15, Math.min(1.4, (clip.volumePct ?? 100) / 100));
                            const dbApprox =
                              clip.muted || clip.volumePct <= 0
                                ? 'MUTE'
                                : `${clip.volumePct === 100 ? '0' : (20 * Math.log10(clip.volumePct / 100)).toFixed(0)}dB`;

                            const activeAudioXfade =
                              slotIdx > 0 &&
                              clip.audioCrossfadeId &&
                              clip.audioCrossfadeId !== 'none'
                                ? findAudioCrossfadePreset(clip.audioCrossfadeId)
                                : null;
                            const xfadeDurSec =
                              activeAudioXfade
                                ? clip.audioCrossfadeDurationSec || activeAudioXfade.defaultDurationSec
                                : 0;
                            const xfadeWidthPct = activeAudioXfade
                              ? Math.max(2.2, Math.min(18, (xfadeDurSec / safeTotal) * 100))
                              : 0;

                            return (
                              <React.Fragment key={`a1-${clip.id}`}>
                                <div
                                  data-testid={`timeline-a1-clip-${clip.id}`}
                                  data-has-decoded-waveform={hasDecodedPeaks ? 'true' : 'false'}
                                  onPointerMove={(e) => {
                                    if (toolMode === 'razor') {
                                      setHoverTimeSec(clientXToTimeSec(e.clientX, false));
                                    }
                                  }}
                                  onPointerLeave={() => {
                                    if (toolMode === 'razor') setHoverTimeSec(null);
                                  }}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    onSelectClip(clip.id, false);
                                    setClipContextMenu({
                                      x: e.clientX,
                                      y: e.clientY,
                                      kind: 'v1',
                                      id: clip.id,
                                      name: clip.name,
                                      clickTimeSec: clientXToTimeSec(e.clientX, true),
                                      muted: clip.muted,
                                      locked: track.locked || v1Locked,
                                    });
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (toolMode === 'razor') {
                                      if (!track.locked && !v1Locked) {
                                        onSplitAtTime(clientXToTimeSec(e.clientX, true), true);
                                      }
                                      return;
                                    }
                                    onSelectClip(
                                      clip.id,
                                      e.shiftKey || e.ctrlKey || e.metaKey || multiSelectMode
                                    );
                                  }}
                                  style={{
                                    left: `calc(${leftPct}% + 1px)`,
                                    width: `calc(${widthPct}% - 2px)`,
                                  }}
                                  className={`absolute top-1 bottom-1 rounded-md border overflow-hidden select-none transition-colors ${
                                    toolMode === 'razor' ? 'cursor-crosshair' : 'cursor-pointer'
                                  } ${
                                    isClipSelected
                                      ? 'bg-[#0e2a24] border-emerald-400/85'
                                      : 'bg-[#0c1d1b] border-emerald-500/35 hover:border-emerald-400/60'
                                  } ${clip.muted ? 'opacity-50' : ''}`}
                                >
                                  {/* Real Decoded Audio Waveform Peaks */}
                                  <div className="absolute inset-0 flex items-center px-1 gap-[1.5px] pointer-events-none">
                                    {peaks.map((amp, i) => (
                                      <span
                                        key={i}
                                        style={{
                                          height: `${Math.max(
                                            8,
                                            Math.min(92, Math.round(amp * 86 * gainScale))
                                          )}%`,
                                        }}
                                        className={`flex-1 rounded-[1px] ${
                                          hasDecodedPeaks ? 'bg-emerald-400/75' : 'bg-teal-400/50'
                                        }`}
                                      />
                                    ))}
                                  </div>

                                  {/* Diagonal Fade-In / Fade-Out Envelope Overlay */}
                                  {(fadeInPct > 0.3 || fadeOutPct > 0.3) && (
                                    <svg
                                      viewBox="0 0 100 100"
                                      preserveAspectRatio="none"
                                      className="absolute inset-0 w-full h-full pointer-events-none"
                                    >
                                      {fadeInPct > 0.3 && (
                                        <>
                                          <polygon
                                            points={`0,0 ${fadeInPct},0 0,100`}
                                            fill="rgba(4, 10, 12, 0.65)"
                                          />
                                          <line
                                            x1="0"
                                            y1="100"
                                            x2={fadeInPct}
                                            y2="0"
                                            stroke="#fbbf24"
                                            strokeWidth="1.8"
                                            vectorEffect="non-scaling-stroke"
                                          />
                                        </>
                                      )}
                                      {fadeOutPct > 0.3 && (
                                        <>
                                          <polygon
                                            points={`${100 - fadeOutPct},0 100,0 100,100`}
                                            fill="rgba(4, 10, 12, 0.65)"
                                          />
                                          <line
                                            x1={100 - fadeOutPct}
                                            y1="0"
                                            x2="100"
                                            y2="100"
                                            stroke="#fbbf24"
                                            strokeWidth="1.8"
                                            vectorEffect="non-scaling-stroke"
                                          />
                                        </>
                                      )}
                                    </svg>
                                  )}

                                  {/* Draggable Fade-In Handle */}
                                  {onUpdateClipFade && !track.locked && (
                                    <button
                                      type="button"
                                      data-testid={`a1-fade-in-handle-${clip.id}`}
                                      aria-label={`Drag audio fade-in for ${clip.name} (${clip.fadeInSec.toFixed(2)}s)`}
                                      title={`Drag to adjust Fade In (${clip.fadeInSec.toFixed(2)}s)`}
                                      style={{ left: `calc(${fadeInPct}% - 4px)` }}
                                      onPointerDown={(e) =>
                                        startClipFadeDrag(
                                          clip,
                                          slot.effectiveDurationSec,
                                          'in',
                                          e.currentTarget.parentElement,
                                          e
                                        )
                                      }
                                      onClick={(e) => e.stopPropagation()}
                                      className="absolute top-0 z-20 w-2.5 h-2.5 rounded-br-[3px] bg-amber-400 border border-[#0b1314] cursor-ew-resize hover:scale-125 transition-transform"
                                    />
                                  )}

                                  {/* Draggable Fade-Out Handle */}
                                  {onUpdateClipFade && !track.locked && (
                                    <button
                                      type="button"
                                      data-testid={`a1-fade-out-handle-${clip.id}`}
                                      aria-label={`Drag audio fade-out for ${clip.name} (${clip.fadeOutSec.toFixed(2)}s)`}
                                      title={`Drag to adjust Fade Out (${clip.fadeOutSec.toFixed(2)}s)`}
                                      style={{ right: `calc(${fadeOutPct}% - 4px)` }}
                                      onPointerDown={(e) =>
                                        startClipFadeDrag(
                                          clip,
                                          slot.effectiveDurationSec,
                                          'out',
                                          e.currentTarget.parentElement,
                                          e
                                        )
                                      }
                                      onClick={(e) => e.stopPropagation()}
                                      className="absolute top-0 z-20 w-2.5 h-2.5 rounded-bl-[3px] bg-amber-400 border border-[#0b1314] cursor-ew-resize hover:scale-125 transition-transform"
                                    />
                                  )}

                                  {/* Compact Clip Audio Label + Gain/Mute Controls */}
                                  <div className="relative z-10 h-full px-2 flex items-center justify-between gap-1 pointer-events-none">
                                    <span className="text-[9.5px] font-mono text-emerald-100/95 truncate drop-shadow">
                                      {clip.name}
                                      {clip.fadeInSec > 0 || clip.fadeOutSec > 0
                                        ? ` · F ${clip.fadeInSec.toFixed(1)}s/${clip.fadeOutSec.toFixed(1)}s`
                                        : ''}
                                    </span>
                                    <div className="flex items-center gap-1 pointer-events-auto shrink-0">
                                      {onUpdateClipGain && !track.locked && (
                                        <button
                                          type="button"
                                          data-testid={`a1-gain-btn-${clip.id}`}
                                          title="Click to cycle clip gain (100% → 125% → 75% → 50%)"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            const steps = [100, 125, 75, 50];
                                            const nextIdx =
                                              (steps.findIndex((v) => Math.abs(v - clip.volumePct) < 6) + 1) %
                                              steps.length;
                                            onUpdateClipGain(clip.id, steps[nextIdx]);
                                          }}
                                          className="px-1 py-0.5 rounded bg-[#071112]/85 border border-emerald-400/35 text-[8.5px] font-mono tabular-nums text-emerald-200 hover:border-emerald-300"
                                        >
                                          {dbApprox}
                                        </button>
                                      )}
                                      {onToggleClipMute && !track.locked && (
                                        <button
                                          type="button"
                                          data-testid={`a1-mute-btn-${clip.id}`}
                                          title={clip.muted ? 'Unmute clip audio' : 'Mute clip audio'}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onToggleClipMute(clip.id);
                                          }}
                                          className={`p-0.5 rounded border transition-colors ${
                                            clip.muted
                                              ? 'bg-rose-500/30 border-rose-400/60 text-rose-200'
                                              : 'bg-[#071112]/80 border-emerald-400/25 text-emerald-200/80 hover:text-white'
                                          }`}
                                        >
                                          {clip.muted ? (
                                            <VolumeX className="w-2.5 h-2.5" />
                                          ) : (
                                            <Volume2 className="w-2.5 h-2.5" />
                                          )}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Visual Audio Crossfade X-Curve Wedge & Clickable Seam Button on Track A1 */}
                                {slotIdx > 0 && (
                                  <>
                                    {activeAudioXfade && (
                                      <div
                                        aria-hidden="true"
                                        style={{
                                          left: `calc(${leftPct}% - ${xfadeWidthPct / 2}%)`,
                                          width: `${xfadeWidthPct}%`,
                                        }}
                                        className="absolute top-1 bottom-1 z-15 pointer-events-none rounded bg-emerald-400/18 border border-emerald-400/65 overflow-hidden"
                                      >
                                        <svg
                                          viewBox="0 0 100 100"
                                          preserveAspectRatio="none"
                                          className="w-full h-full"
                                        >
                                          <path
                                            d={
                                              activeAudioXfade.id === 'constant-power'
                                                ? 'M0,10 Q55,15 100,95'
                                                : activeAudioXfade.id === 'exponential'
                                                  ? 'M0,10 Q25,80 100,95'
                                                  : 'M0,10 L100,95'
                                            }
                                            fill="none"
                                            stroke="#34d399"
                                            strokeWidth="2"
                                            vectorEffect="non-scaling-stroke"
                                          />
                                          <path
                                            d={
                                              activeAudioXfade.id === 'constant-power'
                                                ? 'M0,95 Q45,15 100,10'
                                                : activeAudioXfade.id === 'exponential'
                                                  ? 'M0,95 Q75,80 100,10'
                                                  : 'M0,95 L100,10'
                                            }
                                            fill="none"
                                            stroke="#fbbf24"
                                            strokeWidth="2"
                                            vectorEffect="non-scaling-stroke"
                                          />
                                        </svg>
                                      </div>
                                    )}
                                    <button
                                      type="button"
                                      data-testid={`timeline-audio-xfade-junction-${clip.id}`}
                                      aria-label={`Audio crossfade before ${clip.name}: ${
                                        activeAudioXfade ? activeAudioXfade.name : 'None'
                                      }`}
                                      title={
                                        activeAudioXfade
                                          ? `Audio Crossfade: ${activeAudioXfade.name} (${xfadeDurSec.toFixed(2)}s) — Click to customize curve or duration`
                                          : 'Click to add seamless Audio Crossfade (Constant Power / Constant Gain / Exponential) between these 2 videos'
                                      }
                                      style={{ left: `${leftPct}%` }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openAudioCrossfadeEditor(clip.id);
                                      }}
                                      className={`absolute bottom-1 -translate-x-1/2 z-25 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[8.5px] font-mono font-semibold shadow-md transition-all whitespace-nowrap ${
                                        activeAudioXfade
                                          ? 'bg-[#092921]/95 border-emerald-400 text-emerald-200 hover:brightness-125'
                                          : 'bg-[#0b1315]/90 border-[#2f4544] text-[#84a6a2] hover:border-emerald-400 hover:text-emerald-200'
                                      }`}
                                    >
                                      <AudioWaveform className="w-2.5 h-2.5 shrink-0" />
                                      <span>
                                        {activeAudioXfade
                                          ? `${activeAudioXfade.shortLabel} ${xfadeDurSec.toFixed(1)}s`
                                          : '+ X-Fade'}
                                      </span>
                                    </button>
                                  </>
                                )}
                              </React.Fragment>
                            );
                          })}
                          {hasStudioAudio && (
                            <button
                              type="button"
                              onClick={onToggleStudioAudio}
                              className="absolute right-1.5 bottom-1 z-20 px-1.5 py-0.5 rounded-md text-[9px] font-medium border transition-colors whitespace-nowrap bg-[#0b121c]/90 border-[#38465d] text-[#b5c2d8] hover:text-white"
                            >
                              Use Studio Track
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="relative z-10 w-full flex items-center justify-between gap-2 px-2">
                          <span className="text-[10px] font-mono truncate text-[#7c8ca6]">
                            {track.muted
                              ? 'A1 Audio Track Muted'
                              : 'No master audio — import video with audio or drop audio files'}
                          </span>
                          {hasStudioAudio && (
                            <button
                              type="button"
                              onClick={onToggleStudioAudio}
                              className="px-2 py-0.5 rounded-md text-[10px] font-medium border transition-colors whitespace-nowrap shrink-0 bg-[#0b121c]/90 border-[#38465d] text-[#b5c2d8] hover:text-white"
                            >
                              Use Studio Track
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* E) EXTRA AUDIO TRACKS (A2, A3...) */}
                  {isAudio && !isA1 && (
                    <div
                      data-testid={`timeline-track-${track.id}`}
                      data-track-lane-id={track.id}
                      data-track-lane-kind="audio"
                      data-track-locked={track.locked ? 'true' : 'false'}
                      onDragOver={(e) => handleTrackLaneDragOver(e, track, shortCode)}
                      onDragLeave={(e) => handleTrackLaneDragLeave(e, track.id)}
                      onDrop={(e) => handleTrackLaneDrop(e, track)}
                      className={`flex-1 border-b border-[#252d3c] bg-[#0c1416] relative flex items-center px-1 transition-colors ${
                        track.muted ? 'opacity-45' : ''
                      } ${
                        isLaneDropActive || isPointerCrossTrackTarget
                          ? 'bg-emerald-950/65 ring-1 ring-inset ring-[#2d8ceb]'
                          : ''
                      }`}
                    >
                      {isLaneDropActive && dropTrackHighlight && (
                        <div
                          style={{
                            left: `${Math.max(0, Math.min(98, (dropTrackHighlight.timeSec / safeTotal) * 100))}%`,
                          }}
                          className="absolute top-0 bottom-0 w-0.5 bg-[#2d8ceb] pointer-events-none z-30"
                        >
                          <span className="absolute top-0.5 left-1.5 px-1.5 py-0.5 rounded bg-[#2d8ceb] text-white text-[9px] font-mono font-semibold whitespace-nowrap shadow">
                            Drop on {shortCode} · {dropTrackHighlight.timeSec.toFixed(1)}s
                          </span>
                        </div>
                      )}
                      {trackAudioClips.length === 0 ? (
                        <button
                          type="button"
                          data-testid={`timeline-add-audio-${track.id}`}
                          disabled={track.locked}
                          onClick={() => onAddAudioToTrack?.(track.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] text-[#7c8ca6] hover:text-emerald-300 hover:bg-emerald-500/10 transition-colors disabled:opacity-35"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Drop Audio / Music / SFX here or click to add ({shortCode})</span>
                        </button>
                      ) : (
                        trackAudioClips.map((ac) => {
                          const leftPct = Math.max(0, Math.min(96, (ac.startSec / safeTotal) * 100));
                          const widthPct = Math.max(
                            6,
                            Math.min(100 - leftPct, (ac.durationSec / safeTotal) * 100)
                          );
                          const srcOffset = Math.max(0, ac.sourceOffsetSec ?? 0);
                          const srcTotal = Math.max(
                            srcOffset + ac.durationSec,
                            ac.sourceDurationSec ?? srcOffset + ac.durationSec
                          );
                          const bars =
                            ac.waveformPeaks && ac.waveformPeaks.length > 0
                              ? sliceClipWaveformPeaks(
                                  ac.waveformPeaks,
                                  srcOffset,
                                  srcOffset + ac.durationSec,
                                  srcTotal,
                                  40
                                )
                              : buildDeterministicWaveformBars(ac.id, 36);
                          const isAudSelected = selectedAudioIds.includes(ac.id);
                          const fadeInPct = Math.min(45, ((ac.fadeInSec ?? 0) / Math.max(0.25, ac.durationSec)) * 100);
                          const fadeOutPct = Math.min(45, ((ac.fadeOutSec ?? 0) / Math.max(0.25, ac.durationSec)) * 100);
                          const isTrimmedRange = srcOffset > 0.05 || (ac.sourceDurationSec ? ac.durationSec < ac.sourceDurationSec - 0.1 : false);
                          return (
                            <div
                              key={ac.id}
                              data-testid={`timeline-audio-${ac.id}`}
                              data-selectable-clip-kind="audio"
                              data-selectable-clip-id={ac.id}
                              data-selected={isAudSelected ? 'true' : 'false'}
                              onPointerMove={(e) => {
                                if (toolMode === 'razor') {
                                  setHoverTimeSec(clientXToTimeSec(e.clientX, false));
                                }
                              }}
                              onPointerLeave={() => {
                                if (toolMode === 'razor') setHoverTimeSec(null);
                              }}
                              onPointerDown={(e) => {
                                if (toolMode === 'razor' || multiSelectMode || e.shiftKey || !onMoveAudioClip) return;
                                startPositionedItemDrag(
                                  e,
                                  ac.id,
                                  ac.startSec,
                                  ac.durationSec,
                                  ac.trackId,
                                  track.locked,
                                  'audio',
                                  (nextSec, targetTrackId) =>
                                    onMoveAudioClip(ac.id, nextSec, targetTrackId)
                                );
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onToggleAudioSelection?.(ac.id, false);
                                setClipContextMenu({
                                  x: e.clientX,
                                  y: e.clientY,
                                  kind: 'audio',
                                  id: ac.id,
                                  name: ac.name,
                                  clickTimeSec: clientXToTimeSec(e.clientX, true),
                                  muted: ac.muted,
                                  locked: track.locked,
                                });
                              }}
                              onClick={(e) => {
                                if (marqueeJustFinishedRef.current) return;
                                e.stopPropagation();
                                if (toolMode === 'razor') {
                                  if (!track.locked && onSplitAudioClipAtTime) {
                                    const cutTime = clientXToTimeSec(e.clientX, true);
                                    onSplitAudioClipAtTime(ac.id, cutTime);
                                  }
                                  return;
                                }
                                if (onToggleAudioSelection) {
                                  const additive = multiSelectMode || e.shiftKey || e.ctrlKey || e.metaKey;
                                  onToggleAudioSelection(ac.id, additive);
                                }
                              }}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              className={`group/aud absolute top-1 bottom-1 rounded-md border px-2 flex items-center justify-between gap-1 overflow-hidden ${
                                track.locked
                                  ? 'cursor-not-allowed'
                                  : toolMode === 'razor'
                                    ? 'cursor-crosshair'
                                    : multiSelectMode
                                      ? 'cursor-pointer'
                                      : 'cursor-grab active:cursor-grabbing'
                              } ${
                                ac.muted
                                  ? 'bg-[#171d26] border-[#334054] opacity-60'
                                  : isAudSelected
                                    ? 'bg-[#123730] border-[#34d399] ring-1 ring-[#34d399]/80'
                                    : 'bg-emerald-950/85 border-emerald-500/55 hover:border-emerald-400'
                              }`}
                            >
                              <div
                                aria-hidden="true"
                                className="absolute inset-0 flex items-center px-1 gap-[2px] opacity-45 pointer-events-none"
                              >
                                {bars.map((amp, i) => (
                                  <span
                                    key={i}
                                    style={{ height: `${Math.round(Math.max(0.1, amp) * 78)}%` }}
                                    className={`flex-1 rounded-[1px] ${
                                      ac.muted ? 'bg-slate-500' : 'bg-emerald-400'
                                    }`}
                                  />
                                ))}
                              </div>

                              {/* Diagonal Fade-In / Fade-Out Envelope Overlay */}
                              {(fadeInPct > 0.3 || fadeOutPct > 0.3) && (
                                <svg
                                  viewBox="0 0 100 100"
                                  preserveAspectRatio="none"
                                  className="absolute inset-0 w-full h-full pointer-events-none"
                                >
                                  {fadeInPct > 0.3 && (
                                    <>
                                      <polygon
                                        points={`0,0 ${fadeInPct},0 0,100`}
                                        fill="rgba(4, 10, 12, 0.65)"
                                      />
                                      <line
                                        x1="0"
                                        y1="100"
                                        x2={fadeInPct}
                                        y2="0"
                                        stroke="#fbbf24"
                                        strokeWidth="1.8"
                                        vectorEffect="non-scaling-stroke"
                                      />
                                    </>
                                  )}
                                  {fadeOutPct > 0.3 && (
                                    <>
                                      <polygon
                                        points={`${100 - fadeOutPct},0 100,0 100,100`}
                                        fill="rgba(4, 10, 12, 0.65)"
                                      />
                                      <line
                                        x1={100 - fadeOutPct}
                                        y1="0"
                                        x2="100"
                                        y2="100"
                                        stroke="#fbbf24"
                                        strokeWidth="1.8"
                                        vectorEffect="non-scaling-stroke"
                                      />
                                    </>
                                  )}
                                </svg>
                              )}

                              {/* Draggable Amber Fade-In / Fade-Out Handles */}
                              {onUpdateAudioClipFade && !track.locked && (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`audio-fade-in-handle-${ac.id}`}
                                    aria-label={`Drag fade-in for ${ac.name}`}
                                    title={`Drag to adjust Fade In (${(ac.fadeInSec ?? 0).toFixed(2)}s)`}
                                    style={{ left: `calc(${fadeInPct}% - 4px)` }}
                                    onPointerDown={(e) =>
                                      startAudioClipFadeDrag(ac, 'in', e.currentTarget.parentElement, e)
                                    }
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute top-0 z-20 w-2.5 h-2.5 rounded-br-[3px] bg-amber-400 border border-[#0b1314] cursor-ew-resize hover:scale-125 transition-transform"
                                  />
                                  <button
                                    type="button"
                                    data-testid={`audio-fade-out-handle-${ac.id}`}
                                    aria-label={`Drag fade-out for ${ac.name}`}
                                    title={`Drag to adjust Fade Out (${(ac.fadeOutSec ?? 0).toFixed(2)}s)`}
                                    style={{ right: `calc(${fadeOutPct}% - 4px)` }}
                                    onPointerDown={(e) =>
                                      startAudioClipFadeDrag(ac, 'out', e.currentTarget.parentElement, e)
                                    }
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute top-0 z-20 w-2.5 h-2.5 rounded-bl-[3px] bg-amber-400 border border-[#0b1314] cursor-ew-resize hover:scale-125 transition-transform"
                                  />
                                </>
                              )}

                              {!track.locked && onTrimAudioClip && (
                                <>
                                  <div
                                    onPointerDown={(e) =>
                                      startPositionedTrimDrag(
                                        e,
                                        'in',
                                        track.locked,
                                        (edge, delta) => onTrimAudioClip(ac.id, edge, delta)
                                      )
                                    }
                                    title="Drag left edge to trim audio start (advances source In-point)"
                                    className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-emerald-300/75 z-10"
                                  />
                                  <div
                                    onPointerDown={(e) =>
                                      startPositionedTrimDrag(
                                        e,
                                        'out',
                                        track.locked,
                                        (edge, delta) => onTrimAudioClip(ac.id, edge, delta)
                                      )
                                    }
                                    title="Drag right edge to trim audio end"
                                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-emerald-300/75 z-10"
                                  />
                                </>
                              )}

                              <span className="relative z-10 flex items-center gap-1.5 text-[10px] font-medium text-emerald-100 truncate min-w-0">
                                {(multiSelectMode || totalSelectedCount > 1) && (
                                  <span
                                    aria-hidden="true"
                                    className={`w-3 h-3 rounded border flex items-center justify-center shrink-0 ${
                                      isAudSelected
                                        ? 'bg-[#2d8ceb] border-[#2d8ceb] text-white'
                                        : 'bg-[#0e1420] border-[#4b5b76] text-transparent'
                                    }`}
                                  >
                                    <Check className="w-2 h-2" />
                                  </span>
                                )}
                                <span className="truncate font-semibold">{ac.name}</span>
                                <span className="font-mono tabular-nums text-[9px] text-emerald-300 shrink-0">
                                  {isTrimmedRange
                                    ? `${srcOffset.toFixed(1)}–${(srcOffset + ac.durationSec).toFixed(1)}s`
                                    : `${ac.durationSec.toFixed(1)}s`}
                                </span>
                              </span>

                              <div className="relative z-10 flex items-center gap-0.5 shrink-0">
                                {!track.locked && onSplitAudioClipAtTime && (
                                  <button
                                    type="button"
                                    data-testid={`timeline-audio-split-${ac.id}`}
                                    aria-label={`Cut or split ${ac.name}`}
                                    title="Split audio clip at playhead (or midpoint if playhead is outside)"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const inside =
                                        playheadSec > ac.startSec + 0.25 &&
                                        playheadSec < ac.startSec + ac.durationSec - 0.25;
                                      const cutAt = inside
                                        ? playheadSec
                                        : ac.startSec + ac.durationSec / 2;
                                      onSplitAudioClipAtTime(ac.id, cutAt);
                                    }}
                                    className={`p-0.5 rounded text-emerald-200 hover:text-amber-300 hover:bg-black/40 transition-opacity ${
                                      isAudSelected ? 'opacity-100' : 'opacity-0 group-hover/aud:opacity-100'
                                    }`}
                                  >
                                    <Scissors className="w-2.5 h-2.5" />
                                  </button>
                                )}
                                {onUpdateAudioClipGain && (
                                  <button
                                    type="button"
                                    aria-label={`Cycle volume for ${ac.name}`}
                                    title={`Clip volume: ${ac.volumePct}% (click to cycle)`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const nextVol =
                                        ac.volumePct === 100
                                          ? 70
                                          : ac.volumePct === 70
                                            ? 40
                                            : ac.volumePct === 40
                                              ? 125
                                              : 100;
                                      onUpdateAudioClipGain(ac.id, nextVol);
                                    }}
                                    className="px-1 py-0.5 rounded bg-black/35 hover:bg-black/55 font-mono tabular-nums text-[8.5px] text-emerald-200 shrink-0"
                                  >
                                    {ac.volumePct}%
                                  </button>
                                )}
                                {onToggleAudioClipMute && (
                                  <button
                                    type="button"
                                    aria-label={ac.muted ? `Unmute ${ac.name}` : `Mute ${ac.name}`}
                                    title={ac.muted ? 'Unmute audio clip' : 'Mute audio clip'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onToggleAudioClipMute(ac.id);
                                    }}
                                    className={`p-0.5 rounded hover:bg-black/40 shrink-0 ${
                                      ac.muted ? 'text-red-300' : 'text-emerald-200/85 hover:text-white'
                                    }`}
                                  >
                                    {ac.muted ? (
                                      <VolumeX className="w-2.5 h-2.5" />
                                    ) : (
                                      <Volume2 className="w-2.5 h-2.5" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Remove ${ac.name}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onRemoveAudioClip?.(ac.id);
                                  }}
                                  className="text-emerald-300/80 hover:text-red-300 text-[10px] font-bold px-0.5 shrink-0"
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Full-Height Overlays: Magnetic Snap Guide + Razor Cut Preview + Playhead Needle */}
            <div
              style={{ left: trackHeaderPx }}
              className="absolute top-0 bottom-0 right-0 pointer-events-none z-20"
            >
              {/* Active Magnetic Snap Guide Line */}
              {snapGuidePct !== null && (
                <div
                  data-testid="timeline-snap-guide"
                  style={{ left: `${snapGuidePct}%` }}
                  className="absolute top-0 bottom-0 w-px bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                />
              )}

              {/* Razor Easy-Cut Hover Preview Line */}
              {toolMode === 'razor' && hoverPct !== null && hoverTimeSec !== null && (
                <div
                  data-testid="timeline-razor-guide"
                  style={{ left: `${hoverPct}%` }}
                  className="absolute top-0 bottom-0 w-0 border-l border-dashed border-amber-400"
                >
                  <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-amber-500 text-slate-950 text-[8.5px] font-mono font-bold tabular-nums whitespace-nowrap shadow">
                    Cut {formatRulerTime(hoverTimeSec)}
                  </span>
                </div>
              )}

              {/* Full-Height Playhead Needle */}
              <div
                data-testid="timeline-playhead-needle"
                style={{ left: `${playheadPct}%` }}
                className="absolute top-0 bottom-0 w-0"
              >
                <div className="w-[1.5px] -ml-[0.75px] h-full bg-[#31a8ff] shadow-[0_0_6px_rgba(49,168,255,0.85)]" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Sequence Overview Minimap, Add Tracks, Density & Cursor-Zoom Bar */}
      <div className="h-7 px-2 border-t border-[#262d3b] bg-[#141922] flex items-center gap-2 shrink-0 text-[9.5px] font-mono text-[#7c8ca6]">
        {/* Add Track Buttons (+V, +Pic, +A) */}
        {onAddTrack && (
          <div
            role="group"
            aria-label="Add timeline tracks"
            className="inline-flex items-center gap-0.5 shrink-0"
          >
            <button
              type="button"
              data-testid="timeline-add-video-track-btn"
              onClick={() => onAddTrack('video')}
              title="Add another Video / B-Roll track (V3, V4...)"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#1c2330] hover:bg-[#1a2f4d] border border-[#2d3749] hover:border-sky-400/60 text-[9.5px] font-mono font-semibold text-sky-300 whitespace-nowrap"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>V</span>
            </button>
            <button
              type="button"
              data-testid="timeline-add-picture-track-btn"
              onClick={() => onAddTrack('picture')}
              title="Add a Picture / Image overlay track (P1, P2...)"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#1c2330] hover:bg-violet-950/70 border border-[#2d3749] hover:border-violet-400/60 text-[9.5px] font-mono font-semibold text-violet-300 whitespace-nowrap"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Pic</span>
            </button>
            <button
              type="button"
              data-testid="timeline-add-audio-track-btn"
              onClick={() => onAddTrack('audio')}
              title="Add another Audio track (A3, A4...)"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#1c2330] hover:bg-emerald-950/70 border border-[#2d3749] hover:border-emerald-400/60 text-[9.5px] font-mono font-semibold text-emerald-300 whitespace-nowrap"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>A</span>
            </button>
            {onAddGaussianBlur && (
              <button
                type="button"
                data-testid="timeline-add-gauss-track-btn"
                onClick={() => onAddGaussianBlur('portion', playheadSec)}
                title="Add Gaussian Blur FX clip (Portion or Full Length)"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#1c2330] hover:bg-indigo-950/70 border border-[#2d3749] hover:border-indigo-400/60 text-[9.5px] font-mono font-semibold text-indigo-300 whitespace-nowrap"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>Gauss</span>
              </button>
            )}
          </div>
        )}

        <span className="shrink-0 whitespace-nowrap text-[#96a6c0]">
          {clips.length} {clips.length === 1 ? 'clip' : 'clips'} · {formatRulerTime(safeTotal)}
        </span>

        {/* Interactive Sequence Overview Minimap */}
        <div
          data-testid="timeline-minimap"
          onPointerDown={handleMinimapPointerDown}
          title="Sequence overview — click or drag to pan timeline"
          className="flex-1 min-w-[90px] h-3 rounded bg-[#0b0f16] border border-[#252e3f] relative overflow-hidden cursor-ew-resize"
        >
          {timelineSlots.map((slot) => (
            <span
              key={`mini-${slot.clip.id}`}
              style={{
                left: `${(slot.timelineStartSec / safeTotal) * 100}%`,
                width: `${Math.max(1.2, (slot.effectiveDurationSec / safeTotal) * 100)}%`,
                backgroundColor: slot.clip.colorTag,
              }}
              className="absolute top-0.5 bottom-0.5 opacity-65 rounded-[1px] pointer-events-none"
            />
          ))}
          <span
            style={{ left: `${playheadPct}%` }}
            className="absolute top-0 bottom-0 w-0.5 bg-[#31a8ff] pointer-events-none"
          />
          <div
            style={{
              left: `${scrollState.leftRatio * 100}%`,
              width: `${Math.min(100, scrollState.widthRatio * 100)}%`,
            }}
            className="absolute inset-y-0 border border-white/55 bg-white/10 rounded pointer-events-none"
          />
        </div>

        {/* Track Density + Scroll Zoom Slider (50%–800%) + Fit */}
        <button
          type="button"
          data-testid="timeline-expand-height-btn"
          aria-pressed={trackDensity === 'tall'}
          onClick={cycleDensity}
          title={`Track height density: ${trackDensity} — click to cycle Compact / Normal / Tall`}
          aria-label={`Cycle timeline track density (current: ${trackDensity})`}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#1c2330] hover:bg-[#263042] border border-[#2d3749] text-[9.5px] font-sans font-medium text-[#b5c2d8] hover:text-white whitespace-nowrap shrink-0"
        >
          <Rows3 className="w-3 h-3 text-[#7fb6ea]" />
          <span className="capitalize">{trackDensity}</span>
        </button>

        <div
          className="flex items-center gap-0.5 pl-1.5 border-l border-[#262f40] shrink-0"
          title="Scroll wheel on ruler or Ctrl+Wheel anywhere on timeline to zoom at cursor"
        >
          <button
            type="button"
            aria-label="Zoom out timeline"
            onClick={() => onZoomChange(Math.max(TIMELINE_MIN_ZOOM_PCT, zoomPct - 25))}
            className="p-0.5 rounded hover:bg-[#263042] text-[#9aa7bd] hover:text-white"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={TIMELINE_MIN_ZOOM_PCT}
            max={TIMELINE_MAX_ZOOM_PCT}
            step={10}
            value={zoomPct}
            aria-label="Timeline horizontal zoom"
            data-testid="timeline-zoom-slider"
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="w-20 accent-[#31a8ff] h-1 cursor-pointer"
          />
          <button
            type="button"
            aria-label="Zoom in timeline"
            onClick={() => onZoomChange(Math.min(TIMELINE_MAX_ZOOM_PCT, zoomPct + 25))}
            className="p-0.5 rounded hover:bg-[#263042] text-[#9aa7bd] hover:text-white"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="timeline-zoom-fit-btn"
            onClick={() => onZoomChange(100)}
            title="Zoom to Fit sequence (\)"
            className="text-[9.5px] font-mono tabular-nums text-[#c5d2e6] hover:text-white px-1.5 py-0.5 rounded bg-[#0c1017] border border-[#2a3345] whitespace-nowrap"
          >
            {zoomPct}%
          </button>
        </div>
      </div>

      {/* Universal Right-Click Context Menu for ANY Layer Clip (V1, V2/V3/P1, T1, A1, A2/A3+) */}
      {clipContextMenu && (
        <div
          data-testid="timeline-clip-context-menu"
          role="menu"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(window.innerWidth - 208, Math.max(8, clipContextMenu.x)),
            top: Math.min(window.innerHeight - 252, Math.max(8, clipContextMenu.y)),
          }}
          className="fixed z-[120] w-48 rounded-lg bg-[#141a24] border border-[#313d52] shadow-2xl py-1 text-[11px] text-[#dce5f5]"
        >
          <div className="px-2.5 py-1 border-b border-[#252f42] text-[10px] font-mono text-[#8fa0bc] truncate">
            {clipContextMenu.name}
          </div>
          <button
            type="button"
            role="menuitem"
            data-testid="ctx-menu-split"
            disabled={clipContextMenu.locked}
            onClick={() => {
              const m = clipContextMenu;
              setClipContextMenu(null);
              if (m.kind === 'v1') onSplitAtTime(m.clickTimeSec, true);
              else if (m.kind === 'overlay') onSplitOverlayClipAtTime?.(m.id, m.clickTimeSec);
              else if (m.kind === 'audio') onSplitAudioClipAtTime?.(m.id, m.clickTimeSec);
              else if (m.kind === 'title') onSplitTitleClipAtTime?.(m.id, m.clickTimeSec);
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[#243147] flex items-center justify-between gap-2 disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-1.5">
              <Scissors className="w-3 h-3 text-amber-300" />
              <span>Split Here</span>
            </span>
            <span className="text-[9.5px] font-mono text-[#7c8ca6]">Ctrl+K</span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="ctx-menu-cut-left"
            disabled={clipContextMenu.locked || !onRippleTrimAtPlayhead}
            onClick={() => {
              const m = clipContextMenu;
              setClipContextMenu(null);
              onSeek(m.clickTimeSec);
              onRippleTrimAtPlayhead?.('left', m.clickTimeSec, { kind: m.kind, id: m.id });
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[#243147] flex items-center justify-between gap-2 disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-1.5">
              <ArrowLeftToLine className="w-3 h-3 text-sky-300" />
              <span>Cut Left to Playhead</span>
            </span>
            <span className="text-[9.5px] font-mono text-[#7c8ca6]">Q</span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="ctx-menu-cut-right"
            disabled={clipContextMenu.locked || !onRippleTrimAtPlayhead}
            onClick={() => {
              const m = clipContextMenu;
              setClipContextMenu(null);
              onSeek(m.clickTimeSec);
              onRippleTrimAtPlayhead?.('right', m.clickTimeSec, { kind: m.kind, id: m.id });
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[#243147] flex items-center justify-between gap-2 disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-1.5">
              <ArrowRightToLine className="w-3 h-3 text-sky-300" />
              <span>Cut Right to Playhead</span>
            </span>
            <span className="text-[9.5px] font-mono text-[#7c8ca6]">W</span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-testid="ctx-menu-duplicate"
            disabled={clipContextMenu.locked}
            onClick={() => {
              const m = clipContextMenu;
              setClipContextMenu(null);
              if (onDuplicateClipByTarget) {
                onDuplicateClipByTarget(m.kind, m.id);
              } else {
                onDuplicateClip();
              }
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-[#243147] flex items-center justify-between gap-2 disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-1.5">
              <Copy className="w-3 h-3 text-emerald-300" />
              <span>Duplicate Clip</span>
            </span>
            <span className="text-[9.5px] font-mono text-[#7c8ca6]">Ctrl+D</span>
          </button>
          {(clipContextMenu.kind === 'audio' || clipContextMenu.kind === 'v1') && (
            <button
              type="button"
              role="menuitem"
              data-testid="ctx-menu-mute"
              disabled={clipContextMenu.locked}
              onClick={() => {
                const m = clipContextMenu;
                setClipContextMenu(null);
                if (m.kind === 'audio') onToggleAudioClipMute?.(m.id);
                else onToggleClipMute?.(m.id);
              }}
              className="w-full px-2.5 py-1.5 text-left hover:bg-[#243147] flex items-center gap-1.5 disabled:opacity-40"
            >
              {clipContextMenu.muted ? (
                <Volume2 className="w-3 h-3 text-emerald-300" />
              ) : (
                <VolumeX className="w-3 h-3 text-rose-300" />
              )}
              <span>{clipContextMenu.muted ? 'Unmute Audio' : 'Mute Audio'}</span>
            </button>
          )}
          <div className="my-1 border-t border-[#252f42]" />
          <button
            type="button"
            role="menuitem"
            data-testid="ctx-menu-delete"
            disabled={clipContextMenu.locked}
            onClick={() => {
              const m = clipContextMenu;
              setClipContextMenu(null);
              if (m.kind === 'v1') {
                if (onDeleteClipById) onDeleteClipById(m.id);
                else onDeleteSelectedClip();
              } else if (m.kind === 'overlay') {
                onRemoveBroll(m.id);
              } else if (m.kind === 'audio') {
                onRemoveAudioClip?.(m.id);
              } else if (m.kind === 'title') {
                onRemoveTitleClip?.(m.id);
              }
            }}
            className="w-full px-2.5 py-1.5 text-left hover:bg-rose-950/70 text-rose-300 flex items-center justify-between gap-2 disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-1.5">
              <Trash2 className="w-3 h-3" />
              <span>Delete Clip</span>
            </span>
            <span className="text-[9.5px] font-mono text-rose-400/80">Del</span>
          </button>
        </div>
      )}
    </div>
  );
}

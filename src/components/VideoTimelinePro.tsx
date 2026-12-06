import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  applyPaneDelta,
  DEFAULT_STUDIO_PANEL_LAYOUT,
  PANEL_LAYOUT_RESET_EVENT,
} from '../utils/panelLayout';
import {
  Check,
  CheckSquare,
  Copy,
  Eye,
  EyeOff,
  Film,
  Flag,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Minimize2,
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
  Waves,
  X,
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
  inferTrackKind,
  snapTimeToTargets,
  type AudioTrackClip,
  type BrollOverlayClip,
  type TimelineInOutRange,
  type TimelineMarker,
  type TimelineToolMode,
  type TimelineTrackId,
  type TimelineTrackState,
} from '../utils/videoTimelinePro';
import {
  findStudioTransition,
  getTransitionShortLabel,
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
  multiSelectMode?: boolean;
  brollClips: BrollOverlayClip[];
  audioClips?: AudioTrackClip[];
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
  multiSelectMode = false,
  brollClips,
  audioClips = [],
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
  const [isExpandedHeight, setIsExpandedHeight] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<MarqueeRect | null>(null);
  const [trackHeaderPx, setTrackHeaderPx] = useState<number>(DEFAULT_TRACK_HEADER_W);
  const [trackRowHeights, setTrackRowHeights] = useState<Record<string, number>>({});
  const headerDragStartRef = useRef<number>(DEFAULT_TRACK_HEADER_W);

  useEffect(() => {
    const handleReset = () => {
      setTrackHeaderPx(DEFAULT_TRACK_HEADER_W);
      setTrackRowHeights({});
    };
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
  }, []);

  const startHeaderWidthResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    headerDragStartRef.current = trackHeaderPx;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    const onMove = (ev: PointerEvent) => {
      setTrackHeaderPx(applyPaneDelta(headerDragStartRef.current, ev.clientX - startX, 1, 108, 280));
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
    selectedClipIds.length + selectedOverlayIds.length + selectedAudioIds.length;
  const totalTimelineItemCount = clips.length + brollClips.length + audioClips.length;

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
    return buildDeterministicWaveformBars(seed || 'trgvc-audio', 120);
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

  const v1Locked = Boolean(tracks.find((t) => t.id === 'v1')?.locked);

  const clientXToTimeSec = (clientX: number, applySnap = true): number => {
    const el = rulerLaneRef.current;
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
    // Ignore pointer downs inside the sticky left track header column
    if (clickOffsetX < trackHeaderPx) return;

    const shouldStartMarquee = e.shiftKey || multiSelectMode;
    if (!shouldStartMarquee) return;

    // Prevent HTML5 drag or text selection from hijacking Shift+drag marquee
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

  const startPositionedItemDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    initialStartSec: number,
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
    let activeTargetTrackId: TimelineTrackId | undefined;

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
      const snapped = snapEnabled
        ? snapTimeToTargets(rawNext, snapTargets, true, Math.max(0.12, safeTotal * 0.015))
        : Number(rawNext.toFixed(2));
      const hoveredTrack = resolveCompatibleTrackAtPoint(ev.clientX, ev.clientY);
      activeTargetTrackId = hoveredTrack;
      setPointerHoverTrackId(hoveredTrack ?? null);
      onUpdateStart(snapped, hoveredTrack);
    };
    const onUp = () => {
      setPointerHoverTrackId(null);
      if (activeTargetTrackId) {
        activeTargetTrackId = undefined;
      }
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
      if (Math.abs(dx) < 3) return;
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

  const playheadPct = Math.max(0, Math.min(100, (playheadSec / safeTotal) * 100));
  const inPct =
    inOut.inSec !== null ? Math.max(0, Math.min(100, (inOut.inSec / safeTotal) * 100)) : null;
  const outPct =
    inOut.outSec !== null ? Math.max(0, Math.min(100, (inOut.outSec / safeTotal) * 100)) : null;

  return (
    <div
      data-testid="video-editor-timeline"
      data-track-count={tracks.length}
      className="flex-1 min-w-0 h-full bg-[#1d1d1d] flex flex-col select-none overflow-hidden"
    >
      {/* Premiere Pro CC Sequence Timeline Action, Multi-Track & Zoom Bar */}
      <div className="h-8 px-2.5 border-b border-[#2f2f2f] bg-[#232323] flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {/* Select / Multi-Select / Razor Tool Toggle */}
          <div
            role="group"
            aria-label="Timeline editing tool"
            className="inline-flex items-center rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5 mr-1"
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
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-medium rounded-[3px] transition-colors whitespace-nowrap ${
                toolMode === 'select' && !multiSelectMode
                  ? 'bg-[var(--studio-accent)] text-white'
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
                title="Multi-Select Mode — click multiple clips or Shift+drag marquee box to select & delete together"
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-medium rounded-[3px] transition-colors whitespace-nowrap ${
                  multiSelectMode
                    ? 'bg-[#2d8ceb] text-white font-semibold'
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

          {/* Premiere-style Add Track Buttons (+V, +Pic, +A) */}
          {onAddTrack && (
            <div
              role="group"
              aria-label="Add timeline tracks"
              className="inline-flex items-center gap-0.5 mr-0.5"
            >
              <button
                type="button"
                data-testid="timeline-add-video-track-btn"
                onClick={() => onAddTrack('video')}
                title="Add another Video / B-Roll track (V3, V4...)"
                className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[#1a2c44] border border-[var(--studio-border)] hover:border-sky-400/60 text-[10px] font-mono font-semibold text-sky-300 whitespace-nowrap"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>V</span>
              </button>
              <button
                type="button"
                data-testid="timeline-add-picture-track-btn"
                onClick={() => onAddTrack('picture')}
                title="Add a Picture / Image overlay track (P1, P2...)"
                className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-violet-950/70 border border-[var(--studio-border)] hover:border-violet-400/60 text-[10px] font-mono font-semibold text-violet-300 whitespace-nowrap"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>Pic</span>
              </button>
              <button
                type="button"
                data-testid="timeline-add-audio-track-btn"
                onClick={() => onAddTrack('audio')}
                title="Add another Audio track (A3, A4...)"
                className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-emerald-950/70 border border-[var(--studio-border)] hover:border-emerald-400/60 text-[10px] font-mono font-semibold text-emerald-300 whitespace-nowrap"
              >
                <Plus className="w-2.5 h-2.5" />
                <span>A</span>
              </button>
            </div>
          )}

          <span className="w-px h-4 bg-[var(--studio-border)] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            data-testid="video-timeline-add-marker-btn"
            onClick={onAddMarkerAtPlayhead}
            title="Add timeline marker at playhead (M)"
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] whitespace-nowrap"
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
            data-testid="timeline-delete-selected-btn"
            disabled={(totalSelectedCount === 0 && clips.length === 0) || v1Locked}
            onClick={onDeleteSelectedClip}
            title={
              totalSelectedCount > 1
                ? `Delete all ${totalSelectedCount} selected items simultaneously (Delete / Backspace)`
                : 'Delete selected clip from timeline (Delete / Backspace)'
            }
            aria-label={
              totalSelectedCount > 1
                ? `Delete ${totalSelectedCount} selected clips`
                : 'Delete selected clip from timeline'
            }
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] border text-[10.5px] font-medium transition-colors disabled:opacity-30 whitespace-nowrap ${
              totalSelectedCount > 1
                ? 'bg-red-500/20 border-red-400/60 text-red-100 hover:bg-red-500/35 font-semibold'
                : 'bg-[var(--studio-elevated)] hover:bg-red-500/20 border-[var(--studio-border)] hover:border-red-400/50 text-[var(--studio-ink-secondary)] hover:text-red-200'
            }`}
          >
            <Trash2 className="w-3 h-3" />
            <span>{totalSelectedCount > 1 ? `Delete (${totalSelectedCount})` : 'Delete'}</span>
          </button>

          {onClearTimeline && totalTimelineItemCount > 0 && (
            <button
              type="button"
              data-testid="timeline-clear-all-btn"
              disabled={v1Locked}
              onClick={onClearTimeline}
              title="Remove all clips from the timeline (Undoable with Ctrl+Z)"
              aria-label="Clear timeline"
              className="px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-red-500/20 border border-[var(--studio-border)] hover:border-red-400/50 text-[10px] font-medium text-[var(--studio-ink-muted)] hover:text-red-200 disabled:opacity-30 whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </div>

        {/* Right: Snap + Height Toggle + Zoom Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="timeline-snap-btn"
            aria-pressed={snapEnabled}
            onClick={onToggleSnap}
            title="Toggle magnetic snapping to cuts and markers"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] border text-[10px] font-medium transition-colors whitespace-nowrap ${
              snapEnabled
                ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
            }`}
          >
            <Magnet className="w-3 h-3" />
            <span>Snap</span>
          </button>

          <button
            type="button"
            data-testid="timeline-expand-height-btn"
            aria-pressed={isExpandedHeight}
            onClick={() => setIsExpandedHeight((v) => !v)}
            title={isExpandedHeight ? 'Compact timeline height' : 'Expand multi-track timeline height'}
            aria-label={isExpandedHeight ? 'Compact timeline height' : 'Expand multi-track timeline height'}
            className="p-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
          >
            {isExpandedHeight ? (
              <Minimize2 className="w-3 h-3" />
            ) : (
              <Maximize2 className="w-3 h-3" />
            )}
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

      {/* Contextual Multi-Select Action Strip (visible in Multi-Select Mode OR whenever 2+ items are selected) */}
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
                  className="px-2 py-0.5 rounded bg-[var(--studio-accent)]/30 hover:bg-[var(--studio-accent)]/45 text-white font-medium whitespace-nowrap"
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
                  className="px-2 py-0.5 rounded bg-[var(--studio-bg)]/70 hover:bg-[var(--studio-bg)] text-[var(--studio-ink)] whitespace-nowrap"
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
              className="px-1.5 py-0.5 text-[var(--studio-ink-muted)] hover:text-white whitespace-nowrap"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Unified Premiere-Style Multi-Track Grid (Sticky Left Track Headers + Sticky Top Ruler + Shift Marquee Selection) */}
      <div
        ref={trackGridRef}
        data-testid="timeline-track-grid"
        onPointerDown={handleTrackGridPointerDown}
        className={`flex-1 overflow-auto bg-[#0a0d14] relative ${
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
          {/* Sticky Top SMPTE Ruler Row */}
          <div className="sticky top-0 z-30 flex h-7 shrink-0">
            {/* Top-Left Corner with Draggable Track Header Width Resizer */}
            <div
              data-testid="video-timeline-track-header-corner"
              style={{ width: trackHeaderPx }}
              className="relative shrink-0 sticky left-0 z-40 px-2 border-r border-b border-[var(--studio-border)] bg-[var(--studio-bg)] flex items-center justify-between text-[10px] font-mono text-[var(--studio-ink-muted)]"
            >
              <span className="truncate">Tracks ({tracks.length})</span>
              <span className="tabular-nums text-[var(--studio-accent-strong)] shrink-0">
                {markers.length > 0 ? `${markers.length} mk` : 'SMPTE'}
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
                className="absolute top-0 bottom-0 -right-[3px] w-[6px] cursor-col-resize z-50 hover:bg-[var(--studio-accent)]/50 transition-colors"
              />
            </div>

            {/* Interactive Timecode Ruler */}
            <div
              ref={rulerLaneRef}
              data-testid="timeline-ruler"
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              className="flex-1 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] relative cursor-ew-resize overflow-hidden"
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
                        tick.isMajor
                          ? 'h-2.5 bg-[var(--studio-border-strong)]'
                          : 'h-1.5 bg-[var(--studio-border)]'
                      }`}
                    />
                  </div>
                );
              })}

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
                    className={`absolute top-0.5 ${alignClass} z-20 px-1 py-0.5 rounded-[2px] bg-[#111827]/95 border text-[8.5px] font-medium text-white leading-none whitespace-nowrap hover:brightness-125`}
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
                <div className="w-2.5 h-3 -ml-[5px] bg-[#31a8ff] rounded-b-[2px] shadow" />
              </div>
            </div>
          </div>

          {/* Dynamic Track Rows Container */}
          <div className="relative flex-1 flex flex-col">
            {tracks.map((track) => {
              const kind = track.kind ?? inferTrackKind(track);
              const shortCode = track.shortLabel || track.id.toUpperCase();
              const isV1 = track.id === 'v1';
              const isA1 = track.id === 'a1';
              const isT1 = kind === 'title';
              const isAudio = kind === 'audio';
              const isPicture = kind === 'picture';
              const isOverlayVideo = kind === 'video' && !isV1;

              const defaultRowPx = isV1 ? 62 : isT1 ? 32 : isAudio ? 40 : 36;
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

              return (
                <div
                  key={track.id}
                  data-testid={`timeline-row-${track.id}`}
                  style={{ height: `${resolvedRowPx}px` }}
                  className={`flex shrink-0 ${
                    isTrackReorderTarget ? 'border-t-2 border-t-[#2d8ceb]' : ''
                  }`}
                >
                  {/* Sticky Left Track Header (Draggable within Visual / Audio groups to reorder tracks) */}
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
                    className={`relative shrink-0 sticky left-0 z-20 px-1.5 border-r border-b border-[var(--studio-border)]/70 bg-[var(--studio-bg)] flex items-center justify-between gap-1 ${
                      canReorderHeader ? 'cursor-grab active:cursor-grabbing' : ''
                    } ${draggingTrackId === track.id ? 'opacity-50' : ''}`}
                  >
                    {/* Independent Track Row Height Resizer (Bottom Edge of Track Header) */}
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
                      className="absolute left-0 right-0 -bottom-[2px] h-[5px] cursor-row-resize z-30 hover:bg-[var(--studio-accent)]/60 transition-colors"
                    />
                    <div className="flex items-center gap-1 min-w-0">
                      {canReorderHeader && (
                        <GripVertical
                          aria-hidden="true"
                          className="w-2.5 h-2.5 text-[#5c5c5c] shrink-0"
                        />
                      )}
                      {isV1 ? (
                        <Film className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" />
                      ) : isPicture ? (
                        <ImageIcon className="w-3 h-3 text-violet-400 shrink-0" />
                      ) : isOverlayVideo ? (
                        <Layers className="w-3 h-3 text-purple-400 shrink-0" />
                      ) : isT1 ? (
                        <Type className="w-3 h-3 text-sky-400 shrink-0" />
                      ) : (
                        <Music2 className="w-3 h-3 text-emerald-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[10.5px] font-semibold text-[var(--studio-ink)] leading-none flex items-center gap-1">
                          <span>{shortCode}</span>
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
                              className="text-[8.5px] font-mono tabular-nums text-[var(--studio-ink-muted)] hover:text-emerald-300"
                            >
                              {track.volumePct ?? 100}%
                            </button>
                          )}
                        </div>
                        <div className="text-[9px] text-[var(--studio-ink-muted)] truncate">
                          {track.label}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {!isAudio && (
                        <button
                          type="button"
                          aria-label={`Toggle ${shortCode} track visibility`}
                          onClick={() => onToggleTrack(track.id, 'visible')}
                          className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                            track.visible
                              ? 'text-[var(--studio-ink-secondary)]'
                              : 'text-[var(--studio-ink-muted)] opacity-45'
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
                            className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                              track.muted
                                ? 'text-amber-400'
                                : 'text-[var(--studio-ink-secondary)]'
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
                                : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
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
                          className={`p-0.5 rounded hover:bg-[var(--studio-hover)] ${
                            track.locked
                              ? 'text-amber-400'
                              : 'text-[var(--studio-ink-muted)]'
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
                          className="p-0.5 rounded text-[var(--studio-ink-muted)] hover:text-red-300 hover:bg-red-500/15"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Track Lane Content */}
                  {/* A) V1 MAIN VIDEO LANE WITH CLICKABLE & DROPPABLE TRANSITION JUNCTIONS + MEDIA BIN DROP */}
                  {isV1 && (
                    <div
                      data-testid="timeline-track-v1"
                      data-track-lane-id="v1"
                      data-track-lane-kind="v1"
                      data-track-locked={track.locked ? 'true' : 'false'}
                      onDragOver={(e) => handleTrackLaneDragOver(e, track, shortCode)}
                      onDragLeave={(e) => handleTrackLaneDragLeave(e, track.id)}
                      onDrop={(e) => handleTrackLaneDrop(e, track)}
                      className={`flex-1 border-b border-[var(--studio-border)]/70 relative overflow-visible transition-colors ${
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
                          <span className="absolute top-1 left-1.5 px-1.5 py-0.5 rounded-[2px] bg-[#2d8ceb] text-white text-[9px] font-mono font-semibold whitespace-nowrap shadow">
                            Drop on {shortCode} · {dropTrackHighlight.timeSec.toFixed(1)}s
                          </span>
                        </div>
                      )}
                      {timelineSlots.length === 0 ? (
                        <div
                          data-testid="timeline-v1-empty"
                          className="h-full w-full flex items-center justify-center px-3 text-[10.5px] text-[var(--studio-ink-muted)] italic"
                        >
                          V1 Timeline is empty — drag video from Project Bin or drop files here
                        </div>
                      ) : timelineSlots.map((slot, slotIdx) => {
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
                                if (dropTargetClipId === slot.clip.id)
                                  setDropTargetClipId(null);
                                if (
                                  dropTransitionClipId &&
                                  dropTransitionClipId.endsWith(`:${slot.clip.id}`)
                                )
                                  setDropTransitionClipId(null);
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
                                  // Allow Media Bin or file drop to bubble to V1 track lane handler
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
                                  onSplitAtTime(clickSec);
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
                              className={`absolute top-1 bottom-1 rounded-[4px] border border-t-[3px] flex flex-col justify-between px-2.5 py-1 transition-colors overflow-hidden ${
                                isMultiSelected && (multiSelectMode || totalSelectedCount > 1)
                                  ? 'bg-[#1a3354] border-[#2d8ceb] ring-1 ring-[#2d8ceb]/70 text-white'
                                  : isPrimary
                                    ? 'bg-[#162d47] border-[#31a8ff] text-white'
                                    : 'bg-[#141a26] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:border-[var(--studio-border-strong)]'
                              } ${
                                isDropTarget || isTrDropTarget
                                  ? 'ring-2 ring-amber-400'
                                  : ''
                              }`}
                            >
                              {/* Left Trim Handle */}
                              {toolMode === 'select' && !multiSelectMode && !v1Locked && (
                                <div
                                  data-testid={`clip-trim-in-${slot.clip.id}`}
                                  onPointerDown={(e) =>
                                    startEdgeTrimDrag(e, slot.clip.id, 'in')
                                  }
                                  title="Drag to trim clip start (In)"
                                  className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#31a8ff]/60 transition-colors z-10"
                                />
                              )}

                              {/* Right Trim Handle */}
                              {toolMode === 'select' && !multiSelectMode && !v1Locked && (
                                <div
                                  data-testid={`clip-trim-out-${slot.clip.id}`}
                                  onPointerDown={(e) =>
                                    startEdgeTrimDrag(e, slot.clip.id, 'out')
                                  }
                                  title="Drag to trim clip end (Out)"
                                  className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[#31a8ff]/60 transition-colors z-10"
                                />
                              )}

                              {/* Top row: Optional Multi-Select Check + Clip Name + Duration + 1-Click Delete */}
                              <div className="flex items-center justify-between gap-1 min-w-0">
                                <div className="flex items-center gap-1 min-w-0">
                                  {(multiSelectMode || totalSelectedCount > 1) && (
                                    <span
                                      aria-hidden="true"
                                      className={`w-3.5 h-3.5 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                        isMultiSelected
                                          ? 'bg-[#2d8ceb] border-[#2d8ceb] text-white'
                                          : 'bg-[#0e1420] border-[#4b5b76] text-transparent'
                                      }`}
                                    >
                                      <Check className="w-2.5 h-2.5" />
                                    </span>
                                  )}
                                  <span className="text-[11px] font-semibold truncate">
                                    {slotIdx + 1}. {slot.clip.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                                    {slot.effectiveDurationSec.toFixed(1)}s
                                  </span>
                                  {!v1Locked && (
                                    <button
                                      type="button"
                                      data-testid={`timeline-delete-clip-${slot.clip.id}`}
                                      aria-label={`Delete ${slot.clip.name} from timeline`}
                                      title={`Delete "${slot.clip.name}" from timeline`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (onDeleteClipById) {
                                          onDeleteClipById(slot.clip.id);
                                        } else {
                                          onSelectClip(slot.clip.id, false);
                                          onDeleteSelectedClip();
                                        }
                                      }}
                                      className="relative z-20 w-4 h-4 rounded-[2px] flex items-center justify-center text-[11px] font-bold leading-none text-[#a3b3cc] hover:text-white hover:bg-red-500/80 transition-colors"
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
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

                              {/* Bottom metadata */}
                              <div className="flex items-center gap-1.5 text-[9.5px] font-mono text-[var(--studio-ink-muted)] truncate">
                                <span>{slot.clip.speed}×</span>
                                {clipVfxCount > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-sky-300">
                                      {clipVfxCount > 1 ? `${clipVfxCount} FX` : 'VFX'}
                                    </span>
                                  </>
                                )}
                                {slot.clip.reversed && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-300">Rev</span>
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
                                    : 'Video Start — Click or drop a transition (e.g. Dip to Black / Wave) for opening fade-in'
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
                                className={`absolute bottom-1 translate-x-1 z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border text-[9px] font-mono font-semibold shadow-md transition-all whitespace-nowrap ${
                                  isIntroDropTarget
                                    ? 'bg-[#17395f] border-[#31a8ff] text-white scale-105 ring-2 ring-[#31a8ff]/70'
                                    : activeIntroTr
                                      ? 'bg-[#0e243d]/95 border-[#31a8ff]/85 text-[#9ad4ff] hover:brightness-125'
                                      : 'bg-[#0b1019]/85 border-[var(--studio-border-strong)] text-[var(--studio-ink-muted)] hover:border-[#31a8ff] hover:text-white'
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

                            {/* Clickable & Drag-and-Drop Transition Junction between Clip A and Clip B */}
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
                                className={`absolute bottom-1 -translate-x-1/2 z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border text-[9px] font-mono font-semibold shadow-md transition-all whitespace-nowrap ${
                                  isTrDropTarget
                                    ? 'bg-[#17395f] border-[#31a8ff] text-white scale-105 ring-2 ring-[#31a8ff]/70'
                                    : activeTr
                                      ? activeTr.id === 'tr-dip-black'
                                        ? 'bg-[#1c1608]/95 border-amber-400/80 text-amber-200 hover:brightness-125'
                                        : 'bg-[#0e243d]/95 border-[#31a8ff]/85 text-[#9ad4ff] hover:brightness-125'
                                      : 'bg-[#0b1019]/90 border-[var(--studio-border-strong)] text-[var(--studio-ink-muted)] hover:border-[#31a8ff] hover:text-white'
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

                            {/* Closing Outro Transition Slot at the End of the Final Video Clip */}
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
                                className={`absolute bottom-1 -translate-x-[calc(100%+4px)] z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border text-[9px] font-mono font-semibold shadow-md transition-all whitespace-nowrap ${
                                  isOutroDropTarget
                                    ? 'bg-[#2b2108] border-amber-400 text-amber-100 scale-105 ring-2 ring-amber-400/70'
                                    : activeOutroTr
                                      ? activeOutroTr.id === 'tr-dip-black'
                                        ? 'bg-[#1c1608]/95 border-amber-400/85 text-amber-200 hover:brightness-125'
                                        : 'bg-[#0e243d]/95 border-[#31a8ff]/85 text-[#9ad4ff] hover:brightness-125'
                                      : 'bg-[#0b1019]/90 border-[var(--studio-border-strong)] text-[var(--studio-ink-muted)] hover:border-amber-400 hover:text-amber-100'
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
                      })}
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
                      className={`flex-1 border-b border-[var(--studio-border)]/70 relative flex items-center px-1 transition-colors ${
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
                          <span className="absolute top-0.5 left-1.5 px-1.5 py-0.5 rounded-[2px] bg-[#2d8ceb] text-white text-[9px] font-mono font-semibold whitespace-nowrap shadow">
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
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] text-[var(--studio-ink-muted)] transition-colors disabled:opacity-35 ${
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
                          const leftPct = Math.max(
                            0,
                            Math.min(96, (ov.startSec / safeTotal) * 100)
                          );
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
                              onPointerDown={(e) => {
                                if (multiSelectMode || e.shiftKey || !onMoveOverlayClip) return;
                                startPositionedItemDrag(
                                  e,
                                  ov.startSec,
                                  track.locked,
                                  'visual',
                                  (nextSec, targetTrackId) =>
                                    onMoveOverlayClip(ov.id, nextSec, targetTrackId)
                                );
                              }}
                              onClick={(e) => {
                                if (marqueeJustFinishedRef.current) return;
                                if (
                                  onToggleOverlaySelection &&
                                  (multiSelectMode || e.shiftKey || e.ctrlKey || e.metaKey)
                                ) {
                                  e.stopPropagation();
                                  onToggleOverlaySelection(ov.id, true);
                                }
                              }}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              className={`absolute top-1 bottom-1 rounded-[3px] border px-2 flex items-center justify-between gap-1 overflow-hidden ${
                                track.locked
                                  ? 'cursor-not-allowed'
                                  : multiSelectMode
                                    ? 'cursor-pointer'
                                    : 'cursor-grab active:cursor-grabbing'
                              } ${
                                isOvSelected
                                  ? 'bg-[#1a3354] border-[#2d8ceb] ring-1 ring-[#2d8ceb]/75'
                                  : isPicItem
                                    ? 'bg-violet-950/80 border-violet-400/60'
                                    : 'bg-purple-950/75 border-purple-400/55'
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
                                    className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/40 z-10"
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
                                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-white/40 z-10"
                                  />
                                </>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  if (multiSelectMode || e.shiftKey || e.ctrlKey || e.metaKey) {
                                    return;
                                  }
                                  e.stopPropagation();
                                  onCycleBrollLayout(ov.id);
                                }}
                                title="Drag horizontally or across V2/V3/P1 tracks · Click to cycle PiP / Split / Blend layout"
                                className="min-w-0 text-left flex items-center gap-1.5 text-[10px] text-purple-100 hover:text-white truncate"
                              >
                                {(multiSelectMode || totalSelectedCount > 1) && (
                                  <span
                                    aria-hidden="true"
                                    className={`w-3 h-3 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                      isOvSelected
                                        ? 'bg-[#2d8ceb] border-[#2d8ceb] text-white'
                                        : 'bg-[#0e1420] border-[#4b5b76] text-transparent'
                                    }`}
                                  >
                                    <Check className="w-2 h-2" />
                                  </span>
                                )}
                                <span className="font-semibold truncate">{ov.name}</span>
                                <span className="font-mono text-[9px] text-purple-300 shrink-0">
                                  {LAYOUT_SHORT[ov.layout]} · {ov.durationSec.toFixed(1)}s
                                </span>
                              </button>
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
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* C) TITLES TRACK (T1) */}
                  {isT1 && (
                    <div
                      data-testid="timeline-track-t1"
                      className={`flex-1 border-b border-[var(--studio-border)]/70 relative flex items-center px-1 ${
                        track.visible ? '' : 'opacity-40'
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
                  )}

                  {/* D) A1 SEQUENCE / STUDIO MASTER AUDIO TRACK */}
                  {isA1 && (
                    <div
                      data-testid="timeline-track-a1"
                      className={`flex-1 border-b border-[var(--studio-border)]/70 relative flex items-center px-1 overflow-hidden ${
                        track.muted ? 'opacity-45' : ''
                      }`}
                    >
                      {replaceWithStudioAudio ? (
                        <>
                          <div className="absolute inset-1 rounded-[3px] bg-[#0d1917] border border-emerald-500/35 overflow-hidden flex items-center px-1 gap-[2px] pointer-events-none">
                            {waveformBars.map((amp, i) => (
                              <span
                                key={i}
                                style={{
                                  height: `${track.muted ? 8 : Math.round(amp * 82)}%`,
                                }}
                                className="flex-1 rounded-[1px] bg-emerald-400/55"
                              />
                            ))}
                          </div>
                          <div className="relative z-10 w-full flex items-center justify-between gap-2 px-2">
                            <span className="text-[10px] font-mono truncate text-emerald-100/90 drop-shadow">
                              {track.muted
                                ? 'A1 Audio Track Muted'
                                : `TRGVC Studio Track · ${studioTrackTitle}`}
                            </span>
                            {hasStudioAudio && (
                              <button
                                type="button"
                                onClick={onToggleStudioAudio}
                                className="px-2 py-0.5 rounded-[3px] text-[10px] font-medium border transition-colors whitespace-nowrap shrink-0 bg-emerald-500/30 border-emerald-400/70 text-emerald-100"
                              >
                                Using Studio Track
                              </button>
                            )}
                          </div>
                        </>
                      ) : timelineSlots.length > 0 ? (
                        <div className="relative w-full h-full">
                          {timelineSlots.map((slot) => {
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
                            const barCount = Math.max(16, Math.min(72, Math.round(widthPct * 0.9)));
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

                            return (
                              <div
                                key={`a1-${clip.id}`}
                                data-testid={`timeline-a1-clip-${clip.id}`}
                                data-has-decoded-waveform={hasDecodedPeaks ? 'true' : 'false'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectClip(clip.id, e.shiftKey || e.ctrlKey || e.metaKey || multiSelectMode);
                                }}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                }}
                                className={`absolute top-1 bottom-1 rounded-[3px] border overflow-hidden select-none cursor-pointer transition-colors ${
                                  isClipSelected
                                    ? 'bg-[#0c231f] border-emerald-400/80'
                                    : 'bg-[#0b1917] border-emerald-500/35 hover:border-emerald-400/55'
                                } ${clip.muted ? 'opacity-50' : ''}`}
                              >
                                {/* Real Decoded Audio Waveform Peaks */}
                                <div className="absolute inset-0 flex items-center px-1 gap-[1.5px] pointer-events-none">
                                  {peaks.map((amp, i) => (
                                    <span
                                      key={i}
                                      style={{
                                        height: `${Math.max(
                                          6,
                                          Math.min(92, Math.round(amp * 82 * gainScale))
                                        )}%`,
                                      }}
                                      className={`flex-1 rounded-[1px] ${
                                        hasDecodedPeaks ? 'bg-emerald-400/65' : 'bg-teal-400/40'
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

                                {/* Compact Clip Label + Per-Clip Gain/Mute Badge */}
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
                                        className="px-1 py-0.5 rounded-[2px] bg-[#071112]/85 border border-emerald-400/35 text-[8.5px] font-mono text-emerald-200 hover:border-emerald-300"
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
                                        className={`p-0.5 rounded-[2px] border transition-colors ${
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
                            );
                          })}
                          {hasStudioAudio && (
                            <button
                              type="button"
                              onClick={onToggleStudioAudio}
                              className="absolute right-1.5 bottom-1 z-20 px-1.5 py-0.5 rounded-[3px] text-[9px] font-medium border transition-colors whitespace-nowrap bg-[#0b121c]/90 border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)] hover:text-white"
                            >
                              Use Studio Track
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="relative z-10 w-full flex items-center justify-between gap-2 px-2">
                          <span className="text-[10px] font-mono truncate text-[var(--studio-ink-muted)]">
                            {track.muted
                              ? 'A1 Audio Track Muted'
                              : 'No master audio — import video with audio or drop audio files'}
                          </span>
                          {hasStudioAudio && (
                            <button
                              type="button"
                              onClick={onToggleStudioAudio}
                              className="px-2 py-0.5 rounded-[3px] text-[10px] font-medium border transition-colors whitespace-nowrap shrink-0 bg-[#0b121c]/90 border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)] hover:text-white"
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
                      className={`flex-1 border-b border-[var(--studio-border)]/70 relative flex items-center px-1 transition-colors ${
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
                          <span className="absolute top-0.5 left-1.5 px-1.5 py-0.5 rounded-[2px] bg-[#2d8ceb] text-white text-[9px] font-mono font-semibold whitespace-nowrap shadow">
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
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] text-[var(--studio-ink-muted)] hover:text-emerald-300 hover:bg-emerald-500/10 transition-colors disabled:opacity-35"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Drop Audio / Music / SFX here or click to add ({shortCode})</span>
                        </button>
                      ) : (
                        trackAudioClips.map((ac) => {
                          const leftPct = Math.max(
                            0,
                            Math.min(96, (ac.startSec / safeTotal) * 100)
                          );
                          const widthPct = Math.max(
                            6,
                            Math.min(100 - leftPct, (ac.durationSec / safeTotal) * 100)
                          );
                          const bars = buildDeterministicWaveformBars(ac.id, 32);
                          const isAudSelected = selectedAudioIds.includes(ac.id);
                          return (
                            <div
                              key={ac.id}
                              data-testid={`timeline-audio-${ac.id}`}
                              data-selectable-clip-kind="audio"
                              data-selectable-clip-id={ac.id}
                              data-selected={isAudSelected ? 'true' : 'false'}
                              onPointerDown={(e) => {
                                if (multiSelectMode || e.shiftKey || !onMoveAudioClip) return;
                                startPositionedItemDrag(
                                  e,
                                  ac.startSec,
                                  track.locked,
                                  'audio',
                                  (nextSec, targetTrackId) =>
                                    onMoveAudioClip(ac.id, nextSec, targetTrackId)
                                );
                              }}
                              onClick={(e) => {
                                if (marqueeJustFinishedRef.current) return;
                                if (
                                  onToggleAudioSelection &&
                                  (multiSelectMode || e.shiftKey || e.ctrlKey || e.metaKey)
                                ) {
                                  e.stopPropagation();
                                  onToggleAudioSelection(ac.id, true);
                                }
                              }}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              className={`absolute top-1 bottom-1 rounded-[3px] border px-2 flex items-center justify-between gap-1 overflow-hidden ${
                                track.locked
                                  ? 'cursor-not-allowed'
                                  : multiSelectMode
                                    ? 'cursor-pointer'
                                    : 'cursor-grab active:cursor-grabbing'
                              } ${
                                isAudSelected
                                  ? 'bg-[#1a3354] border-[#2d8ceb] ring-1 ring-[#2d8ceb]/75'
                                  : 'bg-emerald-950/80 border-emerald-500/50'
                              }`}
                            >
                              {/* Mini Waveform Background */}
                              <div
                                aria-hidden="true"
                                className="absolute inset-0 flex items-center px-1 gap-[2px] opacity-35 pointer-events-none"
                              >
                                {bars.map((amp, i) => (
                                  <span
                                    key={i}
                                    style={{ height: `${Math.round(amp * 75)}%` }}
                                    className="flex-1 rounded-[1px] bg-emerald-400"
                                  />
                                ))}
                              </div>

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
                                    title="Drag to trim audio start"
                                    className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-emerald-300/60 z-10"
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
                                    title="Drag to trim audio end"
                                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-emerald-300/60 z-10"
                                  />
                                </>
                              )}

                              <span className="relative z-10 flex items-center gap-1.5 text-[10px] font-medium text-emerald-100 truncate">
                                {(multiSelectMode || totalSelectedCount > 1) && (
                                  <span
                                    aria-hidden="true"
                                    className={`w-3 h-3 rounded-[2px] border flex items-center justify-center shrink-0 ${
                                      isAudSelected
                                        ? 'bg-[#2d8ceb] border-[#2d8ceb] text-white'
                                        : 'bg-[#0e1420] border-[#4b5b76] text-transparent'
                                    }`}
                                  >
                                    <Check className="w-2 h-2" />
                                  </span>
                                )}
                                <span className="truncate">
                                  {ac.name} ·{' '}
                                  <span className="font-mono text-emerald-300">
                                    {ac.durationSec.toFixed(1)}s
                                  </span>
                                </span>
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove ${ac.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveAudioClip?.(ac.id);
                                }}
                                className="relative z-10 text-emerald-300/80 hover:text-red-300 text-[10px] font-bold px-0.5 shrink-0"
                              >
                                ×
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Full-Height Playhead Needle Spanning All Dynamic Track Lanes */}
            <div
              style={{ left: trackHeaderPx }}
              className="absolute top-0 bottom-0 right-0 pointer-events-none z-10"
            >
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
    </div>
  );
}

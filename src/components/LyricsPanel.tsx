import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion, useAnimation, useReducedMotion } from 'motion/react';
import {
  Wand2,
  Plus,
  Trash2,
  Clock,
  Copy,
  Download,
  FileText,
  Loader2,
  AlertCircle,
  RotateCcw,
  AudioLines,
  CheckCircle2,
  Sparkles,
  Undo2,
  X,
  Magnet,
  Layers,
  GripVertical,
  Link2,
  Check,
  ArrowDownToLine,
  Search,
  GitMerge,
} from 'lucide-react';
import type { AudioMetrics, LyricCue } from '../types';
import type { LyricAutoSyncAnalysis } from '../utils/lyricAutoSync';
import { computeActiveCueBeatHighlight } from '../utils/activeCueHighlight';
import {
  LYRIC_GRID_DIVISIONS,
  addLyricCueWithBeatGrid,
  applyLyricTimestampEdit,
  formatBeatGridSnapLabel,
  formatCueTimecode,
  getDivisionMeta,
  resolveEffectiveBeatGrid,
  stampLyricCueToPlayhead,
  stepAllLyricCuesByGrid,
  type LyricGridDivision,
} from '../utils/lyricBeatGrid';
import {
  duplicateLyricCue,
  formatSrt,
  formatTimecode,
  getActiveLyricState,
  parseLyricsText,
  parseTimecode,
  shiftLyricCues,
} from '../utils/lyrics';
import {
  computeCardDragDeltaSec,
  computeFlowGroupBounds,
  computeFlowGroupGaps,
  formatFlowDeltaSec,
  selectFlowCuesFrom,
  shiftSelectedCuesPreservingGaps,
  toggleFlowCueSelection,
} from '../utils/lyricFlowMode';
import {
  filterLyricCues,
  formatLrc,
  transformLyricCuesCase,
  type LyricCaseMode,
} from '../utils/studioWorkflow';
import {
  auditLyricReadability,
  autoWrapLyricCues,
  computeLyricStats,
  enforceMinimumCueDuration,
  fixOverlappingLyricCues,
  formatPlainTranscript,
  formatWebVtt,
  smartCleanLyricCues,
  splitLongLyricCues,
  stripBracketedAnnotations,
} from '../utils/studioToolkit2026';
import {
  analyzeAdjacentLyricGaps,
  DEFAULT_SMART_MERGE_GAP_SEC,
  mergeSingleAdjacentPair,
  smartMergeAdjacentCues,
} from '../utils/lyricSmartMerge';
import { createSectionEntryVariants, STUDIO_EASE } from '../utils/motionPresets';
import type {
  LyricRhythmCorrectionPlan,
  RhythmCorrectionOptions,
} from '../utils/lyricRhythmCorrection';
import { LyricFlowTrack } from './LyricFlowTrack';
import { LyricRhythmCorrectionCard } from './LyricRhythmCorrectionCard';

interface LyricsPanelProps {
  cues: LyricCue[];
  currentTime: number;
  duration: number;
  isPlaying?: boolean;
  palettePrimary?: string;
  paletteSecondary?: string;
  pulseIntensity?: number;
  subscribeBeatMetrics?: (listener: (metrics: AudioMetrics) => void) => () => void;
  isTranscribing: boolean;
  transcriptionError: string | null;
  onDismissTranscriptionError?: () => void;
  transcriptionMeta: string | null;
  hasAudio: boolean;
  isDemoTrack?: boolean;
  canResetLyrics?: boolean;
  trimmedWindowLabel?: string | null;
  revealTick?: number;
  autoSyncAnalysis?: LyricAutoSyncAnalysis | null;
  isAutoSyncSuggestionDismissed?: boolean;
  autoShiftOnDiverge?: boolean;
  autoSyncBanner?: { prevCues: LyricCue[] | null; message: string } | null;
  onToggleAutoShiftOnDiverge?: () => void;
  onApplyBestFitAutoSync?: () => void;
  onDismissAutoSyncSuggestion?: () => void;
  onUndoAutoSync?: () => void;
  onDismissAutoSyncBanner?: () => void;
  snapToGrid?: boolean;
  gridDivision?: LyricGridDivision;
  beatBpm?: number;
  beatOriginSec?: number;
  beatPhaseOffsetMs?: number;
  onToggleSnapToGrid?: () => void;
  onChangeGridDivision?: (division: LyricGridDivision) => void;
  onSnapAllToGrid?: () => void;
  onAutoGenerateLyrics: () => void;
  onUpdateCues: (cues: LyricCue[]) => void;
  onResetLyrics?: () => void;
  onSeek: (time: number) => void;
  rhythmCorrectionPlan?: LyricRhythmCorrectionPlan | null;
  rhythmCorrectionOptions?: RhythmCorrectionOptions;
  autoRhythmCorrect?: boolean;
  canUndoRhythmCorrection?: boolean;
  rhythmCorrectionAppliedSummary?: string | null;
  onChangeRhythmCorrectionOptions?: (patch: Partial<RhythmCorrectionOptions>) => void;
  onToggleAutoRhythmCorrect?: () => void;
  onApplyRhythmCorrection?: () => void;
  onUndoRhythmCorrection?: () => void;
}

export function LyricsPanel({
  cues,
  currentTime,
  duration,
  isPlaying = false,
  palettePrimary = '#00D8FF',
  paletteSecondary = '#E273EE',
  pulseIntensity = 1,
  subscribeBeatMetrics,
  isTranscribing,
  transcriptionError,
  onDismissTranscriptionError,
  transcriptionMeta,
  hasAudio,
  isDemoTrack = false,
  canResetLyrics = false,
  trimmedWindowLabel = null,
  revealTick = 0,
  autoSyncAnalysis = null,
  isAutoSyncSuggestionDismissed = false,
  autoShiftOnDiverge = false,
  autoSyncBanner = null,
  onToggleAutoShiftOnDiverge,
  onApplyBestFitAutoSync,
  onDismissAutoSyncSuggestion,
  onUndoAutoSync,
  onDismissAutoSyncBanner,
  snapToGrid: controlledSnapToGrid,
  gridDivision: controlledGridDivision,
  beatBpm = 120,
  beatOriginSec = 0,
  beatPhaseOffsetMs = 0,
  onToggleSnapToGrid,
  onChangeGridDivision,
  onSnapAllToGrid,
  onAutoGenerateLyrics,
  onUpdateCues,
  onResetLyrics,
  onSeek,
  rhythmCorrectionPlan = null,
  rhythmCorrectionOptions,
  autoRhythmCorrect = false,
  canUndoRhythmCorrection = false,
  rhythmCorrectionAppliedSummary = null,
  onChangeRhythmCorrectionOptions,
  onToggleAutoRhythmCorrect,
  onApplyRhythmCorrection,
  onUndoRhythmCorrection,
}: LyricsPanelProps) {
  const [showImportBox, setShowImportBox] = useState(false);
  const [showProTools, setShowProTools] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [localSnapToGrid, setLocalSnapToGrid] = useState(true);
  const [localGridDivision, setLocalGridDivision] = useState<LyricGridDivision>('beat');
  const [gridSnapFeedback, setGridSnapFeedback] = useState<string | null>(null);
  const [flowMode, setFlowMode] = useState(false);
  const [autoSmoothMerge, setAutoSmoothMerge] = useState(false);
  const [mergeUndoSnapshot, setMergeUndoSnapshot] = useState<LyricCue[] | null>(null);

  const readabilityAudit = useMemo(() => auditLyricReadability(cues), [cues]);
  const lyricStats = useMemo(() => computeLyricStats(cues), [cues]);
  const smartMergeAnalysis = useMemo(
    () => analyzeAdjacentLyricGaps(cues, { maxGapSec: DEFAULT_SMART_MERGE_GAP_SEC }),
    [cues]
  );
  const tightGapCandidateByPrevId = useMemo(() => {
    const map = new Map<string, (typeof smartMergeAnalysis.candidates)[number]>();
    for (const candidate of smartMergeAnalysis.candidates) {
      map.set(candidate.prevId, candidate);
    }
    return map;
  }, [smartMergeAnalysis]);
  const [flowSelectedIds, setFlowSelectedIds] = useState<string[]>([]);
  const [flowAnchorId, setFlowAnchorId] = useState<string | null>(null);
  const [flowUndoSnapshot, setFlowUndoSnapshot] = useState<LyricCue[] | null>(null);
  const [flowDragState, setFlowDragState] = useState<{
    active: boolean;
    source: 'track' | 'card';
    anchorCueId: string;
    rawDeltaSec: number;
    visualOffsetPx: number;
    dragIds: string[];
    baseCues: LyricCue[];
  } | null>(null);
  const flowDragRef = useRef<{
    active: boolean;
    source: 'track' | 'card';
    anchorCueId: string;
    rawDeltaSec: number;
    visualOffsetPx: number;
    dragIds: string[];
    baseCues: LyricCue[];
  } | null>(null);
  const snapFeedbackTimerRef = useRef<number | null>(null);
  const flowDragCleanupRef = useRef<(() => void) | null>(null);

  const snapToGrid = controlledSnapToGrid ?? localSnapToGrid;
  const gridDivision = controlledGridDivision ?? localGridDivision;
  const toggleSnapToGrid = onToggleSnapToGrid ?? (() => setLocalSnapToGrid((v) => !v));
  const changeGridDivision = onChangeGridDivision ?? setLocalGridDivision;

  const beatGridConfig = useMemo(
    () => ({
      bpm: beatBpm,
      beatOriginSec,
      beatPhaseOffsetMs,
      division: gridDivision,
      duration,
    }),
    [beatBpm, beatOriginSec, beatPhaseOffsetMs, gridDivision, duration]
  );
  const resolvedBeatGrid = useMemo(
    () => resolveEffectiveBeatGrid(beatGridConfig),
    [beatGridConfig]
  );
  const divisionMeta = getDivisionMeta(gridDivision);

  const flashSnapFeedback = (message: string) => {
    if (snapFeedbackTimerRef.current !== null) {
      window.clearTimeout(snapFeedbackTimerRef.current);
    }
    setGridSnapFeedback(message);
    snapFeedbackTimerRef.current = window.setTimeout(() => {
      setGridSnapFeedback(null);
      snapFeedbackTimerRef.current = null;
    }, 3600);
  };

  useEffect(() => {
    if (!autoSmoothMerge || smartMergeAnalysis.mergeablePairCount === 0) return;
    const result = smartMergeAdjacentCues(cues, { maxGapSec: DEFAULT_SMART_MERGE_GAP_SEC });
    if (result.mergedPairCount > 0) {
      setMergeUndoSnapshot(cues);
      onDismissAutoSyncBanner?.();
      onUpdateCues(result.cues);
      flashSnapFeedback(
        `Auto-merged ${result.mergedPairCount} tight ${
          result.mergedPairCount === 1 ? 'gap' : 'gaps'
        } (<0.5s) → ${result.cues.length} smooth lines`
      );
    }
  }, [autoSmoothMerge, cues, onDismissAutoSyncBanner, onUpdateCues, smartMergeAnalysis.mergeablePairCount]);

  useEffect(() => {
    return () => {
      if (snapFeedbackTimerRef.current !== null) {
        window.clearTimeout(snapFeedbackTimerRef.current);
      }
      flowDragCleanupRef.current?.();
      flowDragCleanupRef.current = null;
    };
  }, []);

  const orderedCueIds = useMemo(() => cues.map((c) => c.id), [cues]);
  const validFlowSelectedIds = useMemo(() => {
    const idSet = new Set(orderedCueIds);
    return flowSelectedIds.filter((id) => idSet.has(id));
  }, [flowSelectedIds, orderedCueIds]);
  const flowSelectedSet = useMemo(() => new Set(validFlowSelectedIds), [validFlowSelectedIds]);

  const flowGroupBounds = useMemo(
    () => computeFlowGroupBounds(cues, validFlowSelectedIds, duration),
    [cues, validFlowSelectedIds, duration]
  );

  const flowPreviewResult = useMemo(() => {
    if (!flowDragState?.active) return null;
    return shiftSelectedCuesPreservingGaps({
      cues: flowDragState.baseCues,
      selectedIds: flowDragState.dragIds,
      rawDeltaSec: flowDragState.rawDeltaSec,
      anchorCueId: flowDragState.anchorCueId,
      duration,
      grid: beatGridConfig,
      snapEnabled: snapToGrid,
    });
  }, [flowDragState, duration, beatGridConfig, snapToGrid]);

  const previewCueById = useMemo(() => {
    const map = new Map<string, LyricCue>();
    if (flowPreviewResult) {
      for (const cue of flowPreviewResult.cues) {
        map.set(cue.id, cue);
      }
    }
    return map;
  }, [flowPreviewResult]);

  const flowGapMap = useMemo(() => {
    const sourceCues = flowPreviewResult ? flowPreviewResult.cues : cues;
    const sourceIds = flowDragState?.active ? flowDragState.dragIds : validFlowSelectedIds;
    const gaps = computeFlowGroupGaps(sourceCues, sourceIds);
    const map = new Map<string, { toId: string; gapSec: number }>();
    for (const g of gaps) {
      map.set(g.fromId, { toId: g.toId, gapSec: g.gapSec });
    }
    return map;
  }, [flowPreviewResult, cues, flowDragState, validFlowSelectedIds]);

  const handleToggleFlowMode = () => {
    setFlowMode((prev) => {
      const next = !prev;
      if (next) {
        if (validFlowSelectedIds.length === 0 && cues.length > 0) {
          const initialIds = cues.slice(0, Math.min(2, cues.length)).map((c) => c.id);
          setFlowSelectedIds(initialIds);
          setFlowAnchorId(initialIds[0] ?? null);
        }
      } else {
        flowDragRef.current = null;
        setFlowDragState(null);
      }
      return next;
    });
  };

  const handleToggleFlowSelectCue = (cueId: string, shiftKey = false) => {
    const next = toggleFlowCueSelection(validFlowSelectedIds, cueId, orderedCueIds, {
      shiftKey,
      anchorId: flowAnchorId,
    });
    setFlowSelectedIds(next);
    setFlowAnchorId(cueId);
  };

  const handleSelectFlowFromCue = (cueId: string) => {
    const next = selectFlowCuesFrom(cues, cueId);
    setFlowSelectedIds(next);
    setFlowAnchorId(cueId);
  };

  const commitFlowDrag = (commit: boolean) => {
    const activeDrag = flowDragRef.current;
    flowDragRef.current = null;
    setFlowDragState(null);
    if (!commit || !activeDrag) return;

    const finalResult = shiftSelectedCuesPreservingGaps({
      cues: activeDrag.baseCues,
      selectedIds: activeDrag.dragIds,
      rawDeltaSec: activeDrag.rawDeltaSec,
      anchorCueId: activeDrag.anchorCueId,
      duration,
      grid: beatGridConfig,
      snapEnabled: snapToGrid,
    });

    if (Math.abs(finalResult.appliedDeltaSec) >= 0.005) {
      setFlowUndoSnapshot(activeDrag.baseCues);
      onDismissAutoSyncBanner?.();
      onUpdateCues(finalResult.cues);
      flashSnapFeedback(
        `Flow shifted ${finalResult.shiftedCount} ${finalResult.shiftedCount === 1 ? 'cue' : 'cues'} ${formatFlowDeltaSec(finalResult.appliedDeltaSec)} · gaps locked`
      );
    }
  };

  const handleNudgeFlowGroup = (direction: -1 | 1) => {
    if (validFlowSelectedIds.length === 0) return;
    const stepSec = snapToGrid ? resolvedBeatGrid.stepSec : 0.25;
    const result = shiftSelectedCuesPreservingGaps({
      cues,
      selectedIds: validFlowSelectedIds,
      rawDeltaSec: direction * stepSec,
      anchorCueId: validFlowSelectedIds[0],
      duration,
      grid: beatGridConfig,
      snapEnabled: snapToGrid,
    });
    if (Math.abs(result.appliedDeltaSec) >= 0.005) {
      setFlowUndoSnapshot(cues);
      onDismissAutoSyncBanner?.();
      onUpdateCues(result.cues);
      flashSnapFeedback(
        `Flow shifted ${result.shiftedCount} ${result.shiftedCount === 1 ? 'cue' : 'cues'} ${formatFlowDeltaSec(result.appliedDeltaSec)} · gaps locked`
      );
    }
  };

  const handleUndoFlowShift = () => {
    if (!flowUndoSnapshot) return;
    onUpdateCues(flowUndoSnapshot);
    setFlowUndoSnapshot(null);
    flashSnapFeedback('Reverted last flow timing shift');
  };

  const handleStartCardFlowDrag = (
    e: ReactPointerEvent<HTMLElement>,
    cueId: string
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const dragIds = flowSelectedSet.has(cueId) ? [...validFlowSelectedIds] : [cueId];
    if (!flowSelectedSet.has(cueId)) {
      setFlowSelectedIds(dragIds);
      setFlowAnchorId(cueId);
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const initialDrag = {
      active: true,
      source: 'card' as const,
      anchorCueId: cueId,
      rawDeltaSec: 0,
      visualOffsetPx: 0,
      dragIds,
      baseCues: cues,
    };
    flowDragRef.current = initialDrag;
    setFlowDragState(initialDrag);

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const rawDeltaSec = computeCardDragDeltaSec(dx, dy, 32);
      const dominantPx = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
      const clampedPx = Math.max(-18, Math.min(18, dominantPx * 0.25));
      if (!flowDragRef.current) return;
      const next = {
        ...flowDragRef.current,
        rawDeltaSec,
        visualOffsetPx: clampedPx,
      };
      flowDragRef.current = next;
      setFlowDragState(next);
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        cleanup();
        commitFlowDrag(false);
      }
    };

    const handleUp = () => {
      cleanup();
      commitFlowDrag(true);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      window.removeEventListener('keydown', handleKeyDown);
      if (flowDragCleanupRef.current === cleanup) {
        flowDragCleanupRef.current = null;
      }
    };

    flowDragCleanupRef.current?.();
    flowDragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    window.addEventListener('keydown', handleKeyDown);
  };

  const prefersReducedMotion = Boolean(useReducedMotion());
  const sectionVariants = createSectionEntryVariants(prefersReducedMotion);
  const controls = useAnimation();

  const activeBannerBoxRef = useRef<HTMLDivElement | null>(null);
  const activeBannerLineRef = useRef<HTMLParagraphElement | null>(null);
  const cueRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const cueInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const cueBadgeRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const activeLyricState = useMemo(
    () => getActiveLyricState(cues, currentTime),
    [cues, currentTime]
  );

  const activeCueIds = useMemo(
    () =>
      cues
        .filter((cue) => currentTime >= cue.startTime && currentTime <= cue.endTime)
        .map((cue) => cue.id),
    [cues, currentTime]
  );
  const activeCueIdKey = activeCueIds.join('|');
  const activeCueIdsRef = useRef<string[]>(activeCueIds);
  activeCueIdsRef.current = activeCueIds;

  useEffect(() => {
    controls.set('hidden');
    void controls.start('visible');
  }, [revealTick, controls]);

  // Reset inline beat styles whenever playback stops or active cue selection changes
  useEffect(() => {
    const clearBeatStyles = () => {
      if (activeBannerLineRef.current) {
        const el = activeBannerLineRef.current;
        el.style.transform = '';
        el.style.color = '';
        el.style.textShadow = '';
        el.dataset.beatActive = 'false';
        el.dataset.beatScale = '1';
        el.dataset.beatIntensity = '0';
      }
      if (activeBannerBoxRef.current) {
        activeBannerBoxRef.current.style.backgroundColor = '';
        activeBannerBoxRef.current.style.borderBottomColor = '';
      }
      cueRowRefs.current.forEach((rowEl) => {
        rowEl.style.transform = '';
        rowEl.style.backgroundColor = '';
        rowEl.style.boxShadow = '';
        rowEl.dataset.beatActive = 'false';
        rowEl.dataset.beatScale = '1';
        rowEl.dataset.beatIntensity = '0';
      });
      cueInputRefs.current.forEach((inputEl) => {
        inputEl.style.color = '';
        inputEl.style.borderColor = '';
        inputEl.style.textShadow = '';
        inputEl.dataset.beatActive = 'false';
        inputEl.dataset.beatScale = '1';
      });
      cueBadgeRefs.current.forEach((badgeEl) => {
        badgeEl.style.backgroundColor = '';
      });
    };

    clearBeatStyles();
  }, [isPlaying, activeCueIdKey]);

  // Real-time 60Hz beat-reactive scale + color-shift on active cue via direct DOM mutations
  useEffect(() => {
    if (!subscribeBeatMetrics || !isPlaying || activeCueIdKey.length === 0) {
      return;
    }

    return subscribeBeatMetrics((metrics) => {
      const highlight = computeActiveCueBeatHighlight({
        metrics,
        primaryHex: palettePrimary,
        secondaryHex: paletteSecondary,
        pulseIntensity,
        isPlaying: true,
        reducedMotion: prefersReducedMotion,
      });

      const bannerLine = activeBannerLineRef.current;
      if (bannerLine) {
        bannerLine.style.transform = highlight.active ? `scale(${highlight.bannerScale})` : '';
        bannerLine.style.color = highlight.active ? highlight.textColor : '';
        bannerLine.style.textShadow = highlight.active ? highlight.textShadow : '';
        bannerLine.dataset.beatActive = highlight.active ? 'true' : 'false';
        bannerLine.dataset.beatScale = String(highlight.bannerScale);
        bannerLine.dataset.beatIntensity = String(highlight.intensity);
      }

      const bannerBox = activeBannerBoxRef.current;
      if (bannerBox) {
        bannerBox.style.backgroundColor = highlight.active ? highlight.cardBgColor : '';
        bannerBox.style.borderBottomColor = highlight.active ? highlight.borderColor : '';
      }

      for (const cueId of activeCueIdsRef.current) {
        const rowEl = cueRowRefs.current.get(cueId);
        if (rowEl) {
          rowEl.style.transform = highlight.active ? `scale(${highlight.rowScale})` : '';
          rowEl.style.backgroundColor = highlight.active ? highlight.cardBgColor : '';
          rowEl.style.boxShadow = highlight.active ? highlight.boxShadow : '';
          rowEl.dataset.beatActive = highlight.active ? 'true' : 'false';
          rowEl.dataset.beatScale = String(highlight.rowScale);
          rowEl.dataset.beatIntensity = String(highlight.intensity);
        }

        const inputEl = cueInputRefs.current.get(cueId);
        if (inputEl) {
          inputEl.style.color = highlight.active ? highlight.textColor : '';
          inputEl.style.borderColor = highlight.active ? highlight.borderColor : '';
          inputEl.style.textShadow = highlight.active ? highlight.textShadow : '';
          inputEl.dataset.beatActive = highlight.active ? 'true' : 'false';
          inputEl.dataset.beatScale = String(highlight.rowScale);
        }

        const badgeEl = cueBadgeRefs.current.get(cueId);
        if (badgeEl) {
          badgeEl.style.backgroundColor = highlight.active ? highlight.accentColor : '';
        }
      }
    });
  }, [
    subscribeBeatMetrics,
    isPlaying,
    activeCueIdKey,
    palettePrimary,
    paletteSecondary,
    pulseIntensity,
    prefersReducedMotion,
  ]);

  const handleAddCue = () => {
    const result = addLyricCueWithBeatGrid({
      cues,
      rawTimeSec: Number(currentTime.toFixed(2)),
      grid: beatGridConfig,
      snapEnabled: snapToGrid,
      id: `cue-${Date.now()}`,
    });
    onUpdateCues(result.cues);
    if (result.snap) {
      flashSnapFeedback(formatBeatGridSnapLabel(result.snap, gridDivision));
    }
  };

  const handleUpdateCueField = (
    id: string,
    field: 'startTime' | 'endTime' | 'text',
    value: string
  ) => {
    if (field === 'text') {
      onUpdateCues(cues.map((cue) => (cue.id === id ? { ...cue, text: value } : cue)));
      return;
    }
    const parsed = parseTimecode(value);
    if (parsed === null) return;
    const result = applyLyricTimestampEdit({
      cues,
      cueId: id,
      field,
      rawTimeSec: parsed,
      grid: beatGridConfig,
      snapEnabled: snapToGrid,
    });
    onUpdateCues(result.cues);
    if (result.snap) {
      flashSnapFeedback(formatBeatGridSnapLabel(result.snap, gridDivision));
    }
  };

  const handleStampCurrentTime = (id: string) => {
    const result = stampLyricCueToPlayhead({
      cues,
      cueId: id,
      playheadSec: Number(currentTime.toFixed(2)),
      grid: beatGridConfig,
      snapEnabled: snapToGrid,
    });
    onUpdateCues(result.cues);
    if (result.snap) {
      flashSnapFeedback(formatBeatGridSnapLabel(result.snap, gridDivision));
    }
  };

  const handleDeleteCue = (id: string) => {
    onUpdateCues(cues.filter((c) => c.id !== id));
  };

  const handleDuplicateCue = (id: string) => {
    onUpdateCues(duplicateLyricCue(cues, id, duration));
  };

  const handleShiftAllCues = (direction: -1 | 1) => {
    if (cues.length === 0) return;
    onDismissAutoSyncBanner?.();
    if (snapToGrid) {
      const stepped = stepAllLyricCuesByGrid(cues, direction, beatGridConfig);
      onUpdateCues(stepped.cues);
      const sign = direction > 0 ? '+1' : '-1';
      flashSnapFeedback(`Shifted ${stepped.adjustedCount} cues ${sign} ${divisionMeta.label} on grid`);
      return;
    }
    onUpdateCues(shiftLyricCues(cues, direction * 0.2, duration));
  };

  const handleImportSubmit = () => {
    const parsed = parseLyricsText(importDraft, Math.max(10, duration));
    if (parsed.length > 0) {
      onUpdateCues(parsed);
      setImportDraft('');
      setShowImportBox(false);
    }
  };

  const downloadTextFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportVtt = () => {
    if (cues.length === 0) return;
    downloadTextFile(formatWebVtt(cues), 'trgvc-lyrics.vtt', 'text/vtt;charset=utf-8');
    flashSnapFeedback('Exported WebVTT (.vtt)');
  };

  const handleExportTxt = () => {
    if (cues.length === 0) return;
    downloadTextFile(formatPlainTranscript(cues), 'trgvc-transcript.txt', 'text/plain;charset=utf-8');
    flashSnapFeedback('Exported plain transcript (.txt)');
  };

  const runLyricBatchTool = (label: string, transform: (list: LyricCue[]) => LyricCue[]) => {
    if (cues.length === 0) return;
    const next = transform(cues);
    onUpdateCues(next);
    flashSnapFeedback(`${label} (${next.length} cues)`);
  };

  const handleSmartMergeAdjacent = () => {
    if (cues.length <= 1) return;
    const result = smartMergeAdjacentCues(cues, { maxGapSec: DEFAULT_SMART_MERGE_GAP_SEC });
    if (result.mergedPairCount === 0) {
      flashSnapFeedback('No mergeable gaps <0.5s found (readability limits preserved)');
      return;
    }
    setMergeUndoSnapshot(cues);
    onDismissAutoSyncBanner?.();
    onUpdateCues(result.cues);
    flashSnapFeedback(
      `Merged ${result.mergedPairCount} adjacent ${
        result.mergedPairCount === 1 ? 'gap' : 'gaps'
      } (<0.5s) → ${result.cues.length} smooth lines`
    );
  };

  const handleMergeSinglePair = (firstCueId: string) => {
    const res = mergeSingleAdjacentPair(cues, firstCueId);
    if (!res.merged) return;
    setMergeUndoSnapshot(cues);
    onDismissAutoSyncBanner?.();
    onUpdateCues(res.cues);
    flashSnapFeedback(`Merged adjacent cue pair → ${res.cues.length} lines`);
  };

  const handleUndoSmartMerge = () => {
    if (!mergeUndoSnapshot) return;
    setAutoSmoothMerge(false);
    onUpdateCues(mergeUndoSnapshot);
    setMergeUndoSnapshot(null);
    flashSnapFeedback('Restored pre-merge lyric cues');
  };

  const handleExportSrt = () => {
    if (cues.length === 0) return;
    const srtContent = formatSrt(cues);
    const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lyrics.srt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportLrc = () => {
    if (cues.length === 0) return;
    const lrcContent = formatLrc(cues);
    const blob = new Blob([lrcContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lyrics.lrc';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFineShiftAll = (deltaSec: number) => {
    if (cues.length === 0) return;
    onDismissAutoSyncBanner?.();
    onUpdateCues(shiftLyricCues(cues, deltaSec, duration));
    flashSnapFeedback(`Shifted all cues ${deltaSec > 0 ? `+${deltaSec}s` : `${deltaSec}s`}`);
  };

  const handleTransformCase = (mode: LyricCaseMode) => {
    if (cues.length === 0) return;
    onUpdateCues(transformLyricCuesCase(cues, mode));
    flashSnapFeedback(
      `Formatted ${cues.length} lines to ${
        mode === 'upper' ? 'UPPERCASE' : mode === 'title' ? 'Title Case' : 'Sentence case'
      }`
    );
  };

  const visibleCues = useMemo(
    () => filterLyricCues(cues, searchQuery),
    [cues, searchQuery]
  );

  const activeBannerCue = activeLyricState.current;

  return (
    <aside
      id="section-lyrics"
      aria-label="Synced lyrics editor"
      data-testid="lyrics-panel"
      className="w-full h-full bg-[var(--studio-panel)] flex flex-col shrink-0 min-h-0"
    >
      <motion.div
        initial="hidden"
        animate={controls}
        className="flex-1 flex flex-col min-h-0"
      >
        {/* Adobe Docked Panel Tab Bar */}
        <div className="h-[30px] shrink-0 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between pr-2">
          <div className="adobe-panel-tab">
            <h2 className="text-[11.5px] font-semibold text-[var(--studio-ink)] tracking-normal">
              Essential Lyrics
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onResetLyrics && (
              <button
                type="button"
                data-testid="reset-lyrics-btn"
                disabled={!canResetLyrics}
                onClick={onResetLyrics}
                aria-label="Reset lyrics"
                title={isDemoTrack ? 'Restore original demo lyrics' : 'Clear all lyric lines'}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] disabled:opacity-30 disabled:pointer-events-none rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleAddCue}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-medium text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Add Line</span>
            </button>
          </div>
        </div>

        {/* Subheader Meta & Auto-Generate Action */}
        <motion.section
          custom={0}
          variants={sectionVariants}
          className="px-3 py-2.5 border-b border-[var(--studio-border)] space-y-2"
        >
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--studio-ink-muted)] font-mono tabular-nums">
            <span>
              {lyricStats.cueCount} {lyricStats.cueCount === 1 ? 'line' : 'lines'} · {lyricStats.wordCount} words
            </span>
            {transcriptionMeta && (
              <span className="truncate text-[var(--studio-accent-strong)]">{transcriptionMeta}</span>
            )}
          </div>

          <button
            type="button"
            onClick={onAutoGenerateLyrics}
            disabled={!hasAudio || isTranscribing}
            data-testid="auto-lyrics-btn"
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-[11.5px] font-semibold text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] hover:border-[var(--studio-accent)] disabled:opacity-45 disabled:pointer-events-none rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
          >
            {isTranscribing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>
                  {trimmedWindowLabel
                    ? 'Transcribing Trimmed Section...'
                    : 'Transcribing Full Song Lyrics...'}
                </span>
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>
                  {trimmedWindowLabel
                    ? 'Auto-Generate Lyrics (Trimmed Clip)'
                    : 'Auto-Generate Lyrics from Audio'}
                </span>
              </>
            )}
          </button>

          {transcriptionError && (
            <div
              role="alert"
              data-testid="lyrics-transcription-error"
              className="p-2.5 rounded-lg bg-red-500/12 border border-red-500/35 text-xs text-red-200 flex items-start justify-between gap-2"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-relaxed break-words">{transcriptionError}</span>
              </div>
              {onDismissTranscriptionError && (
                <button
                  type="button"
                  onClick={onDismissTranscriptionError}
                  aria-label="Dismiss transcription error"
                  className="p-0.5 text-red-300/80 hover:text-red-100 rounded transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {trimmedWindowLabel && (
            <p
              data-testid="lyrics-trim-scope-hint"
              className="text-[11px] text-[var(--studio-accent-strong)] font-mono tabular-nums"
            >
              Trim active · Generates lyrics only for {trimmedWindowLabel}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
            <button
              type="button"
              onClick={() => setShowImportBox((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showImportBox ? 'Cancel Import' : 'Paste .LRC / Text'}</span>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {cues.length > 0 && (
                <div className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums">
                  <button
                    type="button"
                    data-testid="shift-lyrics-back-btn"
                    onClick={() => handleShiftAllCues(-1)}
                    title={
                      snapToGrid
                        ? `Shift all lyric cues -1 ${divisionMeta.label} on beat grid`
                        : 'Shift all lyric timestamps 0.2s earlier'
                    }
                    className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#a0a5b4] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.1)] transition-colors whitespace-nowrap"
                  >
                    {snapToGrid ? `-${divisionMeta.shortLabel}` : '-0.2s'}
                  </button>
                  <button
                    type="button"
                    data-testid="shift-lyrics-fwd-btn"
                    onClick={() => handleShiftAllCues(1)}
                    title={
                      snapToGrid
                        ? `Shift all lyric cues +1 ${divisionMeta.label} on beat grid`
                        : 'Shift all lyric timestamps 0.2s later'
                    }
                    className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#a0a5b4] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.1)] transition-colors whitespace-nowrap"
                  >
                    {snapToGrid ? `+${divisionMeta.shortLabel}` : '+0.2s'}
                  </button>
                </div>
              )}
              <button
                type="button"
                data-testid="export-srt-btn"
                onClick={handleExportSrt}
                disabled={cues.length === 0}
                className="inline-flex items-center gap-1 text-[#a0a5b4] hover:text-[#f5f5f8] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>.SRT</span>
              </button>
              <button
                type="button"
                data-testid="export-lrc-btn"
                onClick={handleExportLrc}
                disabled={cues.length === 0}
                title="Download timed lyrics in .LRC format"
                className="inline-flex items-center gap-1 text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>.LRC</span>
              </button>
            </div>
          </div>

          {/* Search, Fine Timing Shift & Batch Case Utilities */}
          {cues.length > 0 && (
            <div className="space-y-1.5" data-testid="lyrics-pro-utilities">
              <div className="relative flex items-center">
                <Search className="w-3 h-3 text-[#7b8394] absolute left-2.5 pointer-events-none" aria-hidden="true" />
                <input
                  type="text"
                  data-testid="lyrics-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search lyric lines..."
                  aria-label="Search lyric lines"
                  className="w-full pl-7 pr-7 py-1 text-[11px] bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] placeholder-[#687185] focus:outline-none focus:border-[var(--studio-accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear lyric search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 text-[#8d96aa] hover:text-[#f5f5f8]"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-1.5 flex-wrap text-[10px]">
                <div className="inline-flex items-center gap-1 font-mono tabular-nums">
                  {([-0.5, -0.1, 0.1, 0.5] as const).map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      data-testid={`lyrics-fine-shift-${delta}`}
                      onClick={() => handleFineShiftAll(delta)}
                      title={`Shift all lyric cues by ${delta > 0 ? `+${delta}` : delta}s`}
                      className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#a0a5b4] hover:text-[var(--studio-accent-strong)] border border-[rgba(234,241,255,0.1)] transition-colors"
                    >
                      {delta > 0 ? `+${delta}s` : `${delta}s`}
                    </button>
                  ))}
                </div>
                <div className="inline-flex items-center gap-1">
                  {(
                    [
                      { mode: 'upper', label: 'UPPER' },
                      { mode: 'title', label: 'Title' },
                      { mode: 'sentence', label: 'Sent.' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.mode}
                      type="button"
                      data-testid={`lyrics-case-${item.mode}`}
                      onClick={() => handleTransformCase(item.mode)}
                      title={`Transform all lyric cues to ${item.label} case`}
                      className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#a0a5b4] hover:text-[#38bdf8] border border-[rgba(234,241,255,0.1)] transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    data-testid="lyrics-pro-tools-toggle"
                    aria-expanded={showProTools}
                    onClick={() => setShowProTools((v) => !v)}
                    className={`px-2 py-0.5 rounded border transition-colors ${
                      showProTools
                        ? 'bg-[#141821] text-[#38bdf8] border-[#38bdf8]/40'
                        : 'bg-[var(--studio-bg)] text-[#a0a5b4] hover:text-[#f5f5f8] border-[rgba(234,241,255,0.1)]'
                    }`}
                  >
                    Pro Tools
                  </button>
                </div>
              </div>

              {showProTools && (
                <div
                  data-testid="lyrics-pro-tools-drawer"
                  className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] space-y-2"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                    <span className="text-[#8d96aa]">
                      Avg {readabilityAudit.avgCharsPerSec} CPS · {readabilityAudit.overlapCount} overlaps
                    </span>
                    <span
                      className={
                        readabilityAudit.healthLabel === 'Broadcast Ready'
                          ? 'text-emerald-400'
                          : 'text-amber-300'
                      }
                    >
                      {readabilityAudit.healthLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    <button
                      type="button"
                      data-testid="lyric-tool-smart-clean"
                      onClick={() => runLyricBatchTool('Smart Clean', (l) => smartCleanLyricCues(l, duration))}
                      className="px-2 py-1 rounded bg-[#141821] hover:bg-[#1b2232] text-[#38bdf8] border border-[#38bdf8]/30 font-medium truncate"
                    >
                      Smart Clean
                    </button>
                    <button
                      type="button"
                      data-testid="lyric-tool-wrap"
                      onClick={() => runLyricBatchTool('Auto-Wrap 36ch', (l) => autoWrapLyricCues(l, 36))}
                      className="px-2 py-1 rounded bg-[#10131b] hover:bg-[#181e2c] text-[#cbd3e3] border border-[rgba(234,241,255,0.09)] truncate"
                    >
                      Auto-Wrap
                    </button>
                    <button
                      type="button"
                      data-testid="lyric-tool-split-long"
                      onClick={() => runLyricBatchTool('Split Long', (l) => splitLongLyricCues(l))}
                      className="px-2 py-1 rounded bg-[#10131b] hover:bg-[#181e2c] text-[#cbd3e3] border border-[rgba(234,241,255,0.09)] truncate"
                    >
                      Split Long
                    </button>
                    <button
                      type="button"
                      data-testid="lyric-tool-merge-short"
                      onClick={handleSmartMergeAdjacent}
                      className="px-2 py-1 rounded bg-[#10131b] hover:bg-[#181e2c] text-[#cbd3e3] border border-[rgba(234,241,255,0.09)] truncate"
                    >
                      Merge &lt;0.5s
                    </button>
                    <button
                      type="button"
                      data-testid="lyric-tool-fix-overlaps"
                      onClick={() => runLyricBatchTool('Fixed Overlaps', (l) => fixOverlappingLyricCues(l))}
                      className="px-2 py-1 rounded bg-[#10131b] hover:bg-[#181e2c] text-[#cbd3e3] border border-[rgba(234,241,255,0.09)] truncate"
                    >
                      Fix Overlaps
                    </button>
                    <button
                      type="button"
                      data-testid="lyric-tool-min-dur"
                      onClick={() => runLyricBatchTool('Min 1.2s', (l) => enforceMinimumCueDuration(l, 1.2, duration))}
                      className="px-2 py-1 rounded bg-[#10131b] hover:bg-[#181e2c] text-[#cbd3e3] border border-[rgba(234,241,255,0.09)] truncate"
                    >
                      Min 1.2s
                    </button>
                    <button
                      type="button"
                      data-testid="lyric-tool-strip-tags"
                      onClick={() => runLyricBatchTool('Stripped Tags', (l) => stripBracketedAnnotations(l))}
                      className="px-2 py-1 rounded bg-[#10131b] hover:bg-[#181e2c] text-[#cbd3e3] border border-[rgba(234,241,255,0.09)] truncate"
                    >
                      Strip [Tags]
                    </button>
                    <button
                      type="button"
                      data-testid="lyric-tool-export-vtt"
                      onClick={handleExportVtt}
                      className="px-2 py-1 rounded bg-[#10131b] hover:bg-[#181e2c] text-[#cbd3e3] border border-[rgba(234,241,255,0.09)] truncate"
                    >
                      Export .VTT
                    </button>
                    <button
                      type="button"
                      data-testid="lyric-tool-export-txt"
                      onClick={handleExportTxt}
                      className="px-2 py-1 rounded bg-[#10131b] hover:bg-[#181e2c] text-[#cbd3e3] border border-[rgba(234,241,255,0.09)] truncate"
                    >
                      Export .TXT
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {hasAudio &&
            rhythmCorrectionOptions &&
            onChangeRhythmCorrectionOptions &&
            onToggleAutoRhythmCorrect &&
            onApplyRhythmCorrection &&
            onUndoRhythmCorrection && (
              <LyricRhythmCorrectionCard
                plan={rhythmCorrectionPlan}
                options={rhythmCorrectionOptions}
                autoCorrectEnabled={autoRhythmCorrect}
                duration={duration}
                currentTime={currentTime}
                canUndo={canUndoRhythmCorrection}
                lastAppliedSummary={rhythmCorrectionAppliedSummary}
                onChangeOptions={onChangeRhythmCorrectionOptions}
                onToggleAutoCorrect={onToggleAutoRhythmCorrect}
                onApplyCorrection={onApplyRhythmCorrection}
                onUndoCorrection={onUndoRhythmCorrection}
                onSeek={onSeek}
              />
            )}

          {hasAudio && cues.length > 0 && (
            <div
              data-testid="auto-sync-toolbar"
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  data-testid="auto-sync-lyrics-btn"
                  onClick={onApplyBestFitAutoSync}
                  disabled={!autoSyncAnalysis || autoSyncAnalysis.status === 'unavailable'}
                  title="Analyze audio rhythm & snap diverged cues to best-fit beat timing"
                  className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold rounded bg-[#141821] hover:bg-[#1b2130] text-[#f5f5f8] border border-[rgba(234,241,255,0.14)] hover:border-[var(--studio-accent)]/50 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
                >
                  <AudioLines className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <span>Auto-Sync</span>
                </button>
                <span
                  data-testid="auto-sync-status"
                  className={`text-[11px] font-mono tabular-nums truncate ${
                    autoSyncAnalysis?.divergesSignificantly
                      ? 'text-[#fbbf24]'
                      : autoSyncAnalysis?.status === 'in-sync'
                        ? 'text-[#34d399]'
                        : 'text-[#8d96aa]'
                  }`}
                >
                  {autoSyncAnalysis?.divergesSignificantly
                    ? `~${autoSyncAnalysis.currentAvgDivergenceMs}ms off rhythm`
                    : autoSyncAnalysis?.status === 'in-sync'
                      ? `In sync · ±${autoSyncAnalysis.currentAvgDivergenceMs}ms`
                      : 'Analyzing rhythm...'}
                </span>
              </div>

              {onToggleAutoShiftOnDiverge && (
                <button
                  type="button"
                  data-testid="auto-sync-auto-toggle"
                  aria-pressed={autoShiftOnDiverge}
                  onClick={onToggleAutoShiftOnDiverge}
                  title="Automatically shift lyric timestamps when detected audio rhythm diverges"
                  className={`px-2 py-0.5 text-[10px] font-semibold rounded border transition-colors whitespace-nowrap shrink-0 ${
                    autoShiftOnDiverge
                      ? 'bg-[var(--studio-accent)]/18 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/55'
                      : 'bg-[#10131b] text-[#8d96aa] hover:text-[#f5f5f8] border-[rgba(234,241,255,0.12)]'
                  }`}
                >
                  Auto {autoShiftOnDiverge ? 'On' : 'Off'}
                </button>
              )}
            </div>
          )}

          {/* Snap to Beat Grid Controls for Lyric Cue Timestamps */}
          <div
            data-testid="lyric-snap-grid-bar"
            className="px-2.5 py-2 rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] space-y-1.5"
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  data-testid="lyric-snap-grid-toggle"
                  aria-pressed={snapToGrid}
                  onClick={toggleSnapToGrid}
                  title="Automatically align adjusted lyric timestamps to the nearest estimated audio beat"
                  className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap shrink-0 ${
                    snapToGrid
                      ? 'bg-[var(--studio-accent)]/16 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/50'
                      : 'bg-[#10131b] text-[#8d96aa] hover:text-[#f5f5f8] border-[rgba(234,241,255,0.12)]'
                  }`}
                >
                  <Magnet className="w-3 h-3" aria-hidden="true" />
                  <span>Snap to Grid</span>
                </button>

                {cues.length > 0 && onSnapAllToGrid && (
                  <button
                    type="button"
                    data-testid="lyric-snap-all-btn"
                    onClick={onSnapAllToGrid}
                    title={`Quantize all ${cues.length} lyric cues to the nearest ${resolvedBeatGrid.bpm} BPM ${divisionMeta.label.toLowerCase()}`}
                    className="px-2 py-1 text-[10px] font-semibold rounded bg-[#141821] hover:bg-[#1b2130] text-[#cbd3e3] hover:text-[var(--studio-accent-strong)] border border-[rgba(234,241,255,0.12)] transition-colors whitespace-nowrap shrink-0"
                  >
                    Snap All
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Beat grid subdivision"
                className={`inline-flex items-center p-0.5 rounded bg-[#0c1018] border border-[rgba(234,241,255,0.1)] transition-opacity ${
                  snapToGrid ? 'opacity-100' : 'opacity-50'
                }`}
              >
                {LYRIC_GRID_DIVISIONS.map((div) => {
                  const selected = gridDivision === div.id;
                  return (
                    <button
                      key={div.id}
                      type="button"
                      data-testid={`lyric-grid-div-${div.id}`}
                      aria-pressed={selected}
                      onClick={() => changeGridDivision(div.id)}
                      title={`Snap lyric cues to nearest ${div.label}`}
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-[var(--studio-accent)]/20 text-[var(--studio-accent-strong)] font-semibold'
                          : 'text-[#8d96aa] hover:text-[#f5f5f8]'
                      }`}
                    >
                      {div.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
              {gridSnapFeedback ? (
                <span
                  data-testid="lyric-grid-snap-feedback"
                  className="text-[var(--studio-accent-strong)] truncate"
                >
                  {gridSnapFeedback}
                </span>
              ) : (
                <span
                  data-testid="lyric-grid-status"
                  className="text-[#8d96aa] truncate"
                >
                  {snapToGrid
                    ? `${resolvedBeatGrid.bpm} BPM · ${resolvedBeatGrid.stepSec.toFixed(2)}s ${divisionMeta.label.toLowerCase()} grid`
                    : 'Free timing · manual cue timestamps'}
                </span>
              )}
              {snapToGrid && (
                <span className="text-[#34d399] shrink-0">Active</span>
              )}
            </div>
          </div>

          {/* Flow Mode: Simultaneous Multi-Cue Drag & Drop with Locked Relative Gaps */}
          {cues.length > 0 && (
            <div
              data-testid="lyric-flow-mode-bar"
              className={`px-2.5 py-2 rounded-md border space-y-2 transition-colors ${
                flowMode
                  ? 'bg-[#09101a] border-[var(--studio-accent)]/45'
                  : 'bg-[var(--studio-bg)] border-[rgba(234,241,255,0.1)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    data-testid="lyric-flow-mode-toggle"
                    aria-pressed={flowMode}
                    onClick={handleToggleFlowMode}
                    title="Enable Flow Mode to drag and drop multiple lyric cues simultaneously while preserving the relative gap between them"
                    className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap shrink-0 ${
                      flowMode
                        ? 'bg-[var(--studio-accent)]/18 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/55'
                        : 'bg-[#10131b] text-[#8d96aa] hover:text-[#f5f5f8] border-[rgba(234,241,255,0.12)]'
                    }`}
                  >
                    <Layers className="w-3 h-3" aria-hidden="true" />
                    <span>Flow Mode</span>
                  </button>

                  {flowMode ? (
                    <span
                      data-testid="flow-selection-count"
                      className="text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)] truncate"
                    >
                      {validFlowSelectedIds.length} {validFlowSelectedIds.length === 1 ? 'cue' : 'cues'} · Gaps Locked
                    </span>
                  ) : (
                    <span className="text-[10px] text-[#8d96aa] truncate">
                      Multi-cue drag · keep gaps locked
                    </span>
                  )}
                </div>

                {flowMode && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-testid="flow-select-all-btn"
                      onClick={() => {
                        setFlowSelectedIds(orderedCueIds);
                        setFlowAnchorId(orderedCueIds[0] ?? null);
                      }}
                      className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#141821] hover:bg-[#1b2130] text-[#cbd3e3] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.12)] transition-colors"
                    >
                      All
                    </button>
                    <button
                      type="button"
                      data-testid="flow-select-none-btn"
                      onClick={() => {
                        setFlowSelectedIds([]);
                        setFlowAnchorId(null);
                      }}
                      className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#141821] hover:bg-[#1b2130] text-[#8d96aa] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.12)] transition-colors"
                    >
                      None
                    </button>
                    {flowUndoSnapshot && (
                      <button
                        type="button"
                        data-testid="flow-undo-btn"
                        onClick={handleUndoFlowShift}
                        title="Undo last Flow Mode timing shift"
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#141821] hover:bg-[#1b2130] text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/40 transition-colors"
                      >
                        <Undo2 className="w-2.5 h-2.5" aria-hidden="true" />
                        <span>Undo</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {flowMode && (
                <>
                  <LyricFlowTrack
                    cues={cues}
                    previewCues={flowPreviewResult?.cues ?? cues}
                    selectedIds={flowDragState?.active ? flowDragState.dragIds : validFlowSelectedIds}
                    duration={duration}
                    beatStepSec={resolvedBeatGrid.stepSec}
                    beatOriginSec={resolvedBeatGrid.originSec}
                    snapToGrid={snapToGrid}
                    isDragging={Boolean(flowDragState?.active)}
                    activeDeltaSec={flowPreviewResult?.appliedDeltaSec ?? 0}
                    groupBounds={flowGroupBounds}
                    onStartTrackDrag={(_startX, _widthPx, anchorId) => {
                      const next = {
                        active: true,
                        source: 'track' as const,
                        anchorCueId: anchorId,
                        rawDeltaSec: 0,
                        visualOffsetPx: 0,
                        dragIds: [...validFlowSelectedIds],
                        baseCues: cues,
                      };
                      flowDragRef.current = next;
                      setFlowDragState(next);
                    }}
                    onMoveTrackDrag={(rawDeltaSec) => {
                      if (!flowDragRef.current) return;
                      const next = {
                        ...flowDragRef.current,
                        rawDeltaSec,
                      };
                      flowDragRef.current = next;
                      setFlowDragState(next);
                    }}
                    onEndTrackDrag={(commit) => commitFlowDrag(commit)}
                  />

                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    {flowDragState?.active ? (
                      <span
                        data-testid="flow-drag-delta-badge"
                        className="font-mono tabular-nums text-[var(--studio-accent-strong)] font-semibold truncate"
                      >
                        {flowDragState.dragIds.length}{' '}
                        {flowDragState.dragIds.length === 1 ? 'cue' : 'cues'} ·{' '}
                        {formatFlowDeltaSec(flowPreviewResult?.appliedDeltaSec ?? 0)}
                        {flowPreviewResult?.wasClamped ? ' (edge)' : ''} · drop
                      </span>
                    ) : (
                      <span className="text-[#8d96aa] truncate">
                        Drag cues or bar · Shift+Click
                      </span>
                    )}

                    <div className="inline-flex items-center gap-1 shrink-0 font-mono tabular-nums">
                      <button
                        type="button"
                        data-testid="flow-nudge-back-btn"
                        disabled={validFlowSelectedIds.length === 0}
                        onClick={() => handleNudgeFlowGroup(-1)}
                        title={
                          snapToGrid
                            ? `Shift selected cues -1 ${divisionMeta.label} keeping relative gaps locked`
                            : 'Shift selected cues -0.25s keeping relative gaps locked'
                        }
                        className="px-1.5 py-0.5 rounded bg-[#141821] hover:bg-[#1b2130] text-[#cbd3e3] hover:text-[var(--studio-accent-strong)] border border-[rgba(234,241,255,0.12)] disabled:opacity-35 disabled:pointer-events-none transition-colors"
                      >
                        {snapToGrid ? `-${divisionMeta.shortLabel}` : '-0.25s'}
                      </button>
                      <button
                        type="button"
                        data-testid="flow-nudge-fwd-btn"
                        disabled={validFlowSelectedIds.length === 0}
                        onClick={() => handleNudgeFlowGroup(1)}
                        title={
                          snapToGrid
                            ? `Shift selected cues +1 ${divisionMeta.label} keeping relative gaps locked`
                            : 'Shift selected cues +0.25s keeping relative gaps locked'
                        }
                        className="px-1.5 py-0.5 rounded bg-[#141821] hover:bg-[#1b2130] text-[#cbd3e3] hover:text-[var(--studio-accent-strong)] border border-[rgba(234,241,255,0.12)] disabled:opacity-35 disabled:pointer-events-none transition-colors"
                      >
                        {snapToGrid ? `+${divisionMeta.shortLabel}` : '+0.25s'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Smooth Viewing: Intelligent Adjacent Cue Merge (<0.5s gap) */}
          {(cues.length > 1 || mergeUndoSnapshot) && (
            <div
              data-testid="lyric-smart-merge-bar"
              className={`px-2.5 py-2 rounded-md border space-y-1.5 transition-colors ${
                smartMergeAnalysis.mergeablePairCount > 0 || autoSmoothMerge
                  ? 'bg-[#09111b] border-[var(--studio-accent)]/35'
                  : 'bg-[var(--studio-bg)] border-[rgba(234,241,255,0.1)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  data-testid="lyric-smart-merge-btn"
                  disabled={smartMergeAnalysis.mergeablePairCount === 0}
                  onClick={handleSmartMergeAdjacent}
                  title="Intelligently merge adjacent lyric cues separated by less than 0.5s while keeping lines readable"
                  className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:pointer-events-none ${
                    smartMergeAnalysis.mergeablePairCount > 0
                      ? 'bg-[var(--studio-accent)]/16 hover:bg-[var(--studio-accent)]/26 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/50'
                      : 'bg-[#10131b] text-[#8d96aa] border-[rgba(234,241,255,0.12)]'
                  }`}
                >
                  <GitMerge className="w-3 h-3" aria-hidden="true" />
                  <span>
                    Merge &lt;0.5s
                    {smartMergeAnalysis.mergeablePairCount > 0
                      ? ` (${smartMergeAnalysis.mergeablePairCount})`
                      : ''}
                  </span>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {mergeUndoSnapshot && (
                    <button
                      type="button"
                      data-testid="lyric-smart-merge-undo-btn"
                      onClick={handleUndoSmartMerge}
                      title="Undo last adjacent lyric merge"
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#141821] hover:bg-[#1b2130] text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/40 transition-colors whitespace-nowrap"
                    >
                      <Undo2 className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>Undo</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="lyric-auto-merge-toggle"
                    aria-pressed={autoSmoothMerge}
                    onClick={() => setAutoSmoothMerge((prev) => !prev)}
                    title="Automatically merge adjacent cues whenever their gap is under 0.5 seconds"
                    className={`px-2 py-0.5 text-[10px] font-semibold rounded border transition-colors whitespace-nowrap ${
                      autoSmoothMerge
                        ? 'bg-[var(--studio-accent)]/18 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/55'
                        : 'bg-[#10131b] text-[#8d96aa] hover:text-[#f5f5f8] border-[rgba(234,241,255,0.12)]'
                    }`}
                  >
                    Auto {autoSmoothMerge ? 'On' : 'Off'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
                <span
                  data-testid="lyric-smart-merge-status"
                  className={
                    smartMergeAnalysis.mergeablePairCount > 0
                      ? 'text-[var(--studio-accent-strong)] truncate'
                      : 'text-[#8d96aa] truncate'
                  }
                >
                  {smartMergeAnalysis.mergeablePairCount > 0
                    ? `${smartMergeAnalysis.mergeablePairCount} ${
                        smartMergeAnalysis.mergeablePairCount === 1 ? 'gap' : 'gaps'
                      } <0.5s · → ${smartMergeAnalysis.projectedCueCount} smooth lines`
                    : smartMergeAnalysis.totalTightGaps > 0
                      ? 'Tight gaps preserved for line readability'
                      : 'All gaps ≥0.5s · smooth playback'}
                </span>
                {smartMergeAnalysis.mergeablePairCount === 0 && (
                  <span className="text-[#34d399] shrink-0">Smooth</span>
                )}
              </div>
            </div>
          )}

          <AnimatePresence initial={false}>
            {autoSyncAnalysis?.divergesSignificantly && !isAutoSyncSuggestionDismissed && (
              <motion.div
                key="auto-sync-suggestion-card"
                data-testid="auto-sync-suggestion"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: STUDIO_EASE }}
                className="p-2.5 rounded-lg bg-[#00d8ff]/[0.08] border border-[var(--studio-accent)]/35 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <Sparkles
                      className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11px] font-semibold text-[#f5f5f8]">
                        Best-Fit Rhythm Adjustment
                      </p>
                      <p className="text-[11px] text-[#cbd3e3] leading-snug">
                        {autoSyncAnalysis.summary}
                      </p>
                      <p className="text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)]">
                        Est. error: ±{autoSyncAnalysis.currentAvgDivergenceMs}ms → ±
                        {autoSyncAnalysis.projectedAvgDivergenceMs}ms ·{' '}
                        {Math.round(autoSyncAnalysis.confidence * 100)}% fit
                      </p>
                    </div>
                  </div>
                  {onDismissAutoSyncSuggestion && (
                    <button
                      type="button"
                      data-testid="dismiss-auto-sync-btn"
                      onClick={onDismissAutoSyncSuggestion}
                      aria-label="Dismiss rhythm sync suggestion"
                      className="p-0.5 text-[#8d96aa] hover:text-[#f5f5f8] rounded transition-colors shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="apply-auto-sync-btn"
                  onClick={onApplyBestFitAutoSync}
                  className="w-full py-1.5 px-2.5 text-[11px] font-bold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  Apply Best-Fit (
                  {autoSyncAnalysis.suggestedShiftSec >= 0
                    ? `+${autoSyncAnalysis.suggestedShiftSec.toFixed(2)}s`
                    : `${autoSyncAnalysis.suggestedShiftSec.toFixed(2)}s`}
                  )
                </button>
              </motion.div>
            )}

            {autoSyncBanner && (
              <motion.div
                key="auto-sync-applied-banner"
                data-testid="auto-sync-undo-banner"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: STUDIO_EASE }}
                className="px-2.5 py-2 rounded-md bg-emerald-500/10 border border-emerald-400/35 flex items-center justify-between gap-2 text-[11px] text-emerald-100"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">{autoSyncBanner.message}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {autoSyncBanner.prevCues && onUndoAutoSync && (
                    <button
                      type="button"
                      data-testid="undo-auto-sync-btn"
                      onClick={onUndoAutoSync}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[10px] font-semibold text-[#f5f5f8] border border-[rgba(234,241,255,0.16)] transition-colors whitespace-nowrap"
                    >
                      <Undo2 className="w-2.5 h-2.5" aria-hidden="true" />
                      <span>Undo</span>
                    </button>
                  )}
                  {onDismissAutoSyncBanner && (
                    <button
                      type="button"
                      data-testid="dismiss-auto-sync-banner-btn"
                      onClick={onDismissAutoSyncBanner}
                      aria-label="Close sync notification"
                      className="p-0.5 text-emerald-200/75 hover:text-emerald-50 rounded transition-colors"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence initial={false}>
            {showImportBox && (
              <motion.div
                key="lrc-import-box"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: STUDIO_EASE }}
                className="space-y-2 pt-1"
              >
                <textarea
                  value={importDraft}
                  onChange={(e) => setImportDraft(e.target.value)}
                  rows={4}
                  placeholder="Paste [00:12.40] LRC lines or plain lyric lines..."
                  className="w-full p-2.5 text-xs bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.14)] rounded-md text-[#f5f5f8] placeholder:text-[#7b8394] focus:outline-none focus:border-[var(--studio-accent)]"
                />
                <button
                  type="button"
                  onClick={handleImportSubmit}
                  disabled={!importDraft.trim()}
                  className="w-full py-1.5 text-xs font-bold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 text-white rounded-lg transition-colors"
                >
                  Apply Lyrics to Timeline
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        {/* Active Lyric Strip (scales & color-shifts with beat metrics during playback) */}
        {cues.length > 0 && activeBannerCue && (
          <div
            ref={activeBannerBoxRef}
            aria-live="off"
            className="px-4 py-2.5 border-b border-[rgba(234,241,255,0.11)] bg-[#0b0d13] overflow-hidden transition-colors duration-75"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#a0a5b4] mb-1">
              <span>Live Lyric</span>
              <span className="font-mono tabular-nums text-[#7b8394]">
                {formatTimecode(activeBannerCue.startTime)}
              </span>
            </div>
            <p
              ref={activeBannerLineRef}
              data-testid="lyrics-active-line"
              data-active="true"
              data-beat-active="false"
              data-beat-scale="1"
              data-beat-intensity="0"
              style={{ transformOrigin: 'left center' }}
              className="font-display text-sm leading-snug tracking-tight truncate font-semibold text-[#f5f5f8] will-change-transform pr-2"
            >
              {activeBannerCue.text}
            </p>
          </div>
        )}

        {/* Cue Rows */}
        <motion.section
          custom={1}
          variants={sectionVariants}
          className="flex-1 overflow-y-auto overflow-x-hidden studio-scroll divide-y divide-[rgba(234,241,255,0.07)]"
        >
          {cues.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-300">No lyrics on the timeline yet</p>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Click Auto-Generate Lyrics above to transcribe vocals automatically, paste LRC text,
                or add timed lines manually.
              </p>
            </div>
          ) : visibleCues.length === 0 ? (
            <div className="p-6 text-center space-y-1.5">
              <p className="text-xs font-medium text-neutral-300">No matching lyric lines</p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)]"
              >
                Clear search filter
              </button>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {visibleCues.map((cue, index) => {
                const isActive = currentTime >= cue.startTime && currentTime <= cue.endTime;
                const isFlowSelected = flowMode && flowSelectedSet.has(cue.id);
                const isBeingFlowDragged = Boolean(
                  flowMode &&
                    flowDragState?.active &&
                    flowDragState.dragIds.includes(cue.id)
                );
                const previewCue = isBeingFlowDragged ? previewCueById.get(cue.id) : null;
                const nextGap = flowMode && isFlowSelected ? flowGapMap.get(cue.id) : null;
                const nextCue = index + 1 < visibleCues.length ? visibleCues[index + 1] : null;
                const showGapConnector = Boolean(
                  nextGap && nextCue && nextGap.toId === nextCue.id && flowSelectedSet.has(nextCue.id)
                );
                const tightGapCandidate =
                  !flowMode && !searchQuery.trim() && nextCue
                    ? tightGapCandidateByPrevId.get(cue.id)
                    : undefined;
                const showTightGapMergeConnector = Boolean(
                  tightGapCandidate &&
                    tightGapCandidate.nextId === nextCue?.id &&
                    tightGapCandidate.canMerge
                );

                return (
                  <motion.div
                    key={cue.id}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{
                      duration: 0.16,
                      delay: Math.min(index, 6) * 0.018,
                      ease: STUDIO_EASE,
                    }}
                  >
                    <div
                      ref={(el) => {
                        if (el) cueRowRefs.current.set(cue.id, el);
                        else cueRowRefs.current.delete(cue.id);
                      }}
                      data-testid={`lyric-cue-row-${index}`}
                      data-active={isActive ? 'true' : 'false'}
                      data-flow-selected={isFlowSelected ? 'true' : 'false'}
                      data-flow-dragging={isBeingFlowDragged ? 'true' : 'false'}
                      data-beat-active="false"
                      data-beat-scale="1"
                      data-beat-intensity="0"
                      style={{
                        transformOrigin: 'center center',
                        ...(isBeingFlowDragged && flowDragState?.source === 'card'
                          ? { transform: `translateY(${flowDragState.visualOffsetPx}px)` }
                          : {}),
                      }}
                      className={`p-3 space-y-2 transition-colors will-change-transform ${
                        isBeingFlowDragged
                          ? 'bg-[#00d8ff]/[0.16] border-l-2 border-l-[#00d8ff] shadow-[inset_0_0_0_1px_rgba(0,216,255,0.35)]'
                          : isFlowSelected
                            ? 'bg-[#00d8ff]/[0.09] border-l-2 border-l-[#00d8ff]/80'
                            : isActive
                              ? 'bg-[#00d8ff]/[0.08]'
                              : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 text-[11px] font-mono tabular-nums min-w-0">
                          {flowMode && (
                            <>
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={isFlowSelected}
                                aria-label={`Select line ${index + 1} for flow mode`}
                                data-testid={`flow-select-cue-${index}`}
                                onClick={(e) => handleToggleFlowSelectCue(cue.id, e.shiftKey)}
                                title="Click to toggle · Shift+Click to select range"
                                className={`w-3.5 h-3.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                  isFlowSelected
                                    ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                                    : 'bg-[var(--studio-bg)] border-[rgba(234,241,255,0.22)] hover:border-[var(--studio-accent)]/60 text-transparent'
                                }`}
                              >
                                <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                data-testid={`flow-drag-handle-${index}`}
                                aria-label={`Drag line ${index + 1} and selected flow group to shift timing`}
                                title="Drag left/right or up/down and drop to shift all selected cues together"
                                onPointerDown={(e) => handleStartCardFlowDrag(e, cue.id)}
                                style={{ touchAction: 'none' }}
                                className={`p-0.5 rounded transition-colors shrink-0 ${
                                  isBeingFlowDragged
                                    ? 'text-[var(--studio-accent-strong)] bg-[var(--studio-accent)]/20 cursor-grabbing'
                                    : isFlowSelected
                                      ? 'text-[var(--studio-accent-strong)] hover:bg-[var(--studio-accent)]/15 cursor-grab'
                                      : 'text-[#7b8394] hover:text-[#cbd3e3] cursor-grab'
                                }`}
                              >
                                <GripVertical className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                          <button
                            ref={(el) => {
                              if (el) cueBadgeRefs.current.set(cue.id, el);
                              else cueBadgeRefs.current.delete(cue.id);
                            }}
                            type="button"
                            onClick={(e) => {
                              if (flowMode) {
                                handleToggleFlowSelectCue(cue.id, e.shiftKey);
                              } else {
                                onSeek(cue.startTime);
                              }
                            }}
                            title={
                              flowMode
                                ? 'Toggle cue in Flow Mode selection (Shift+Click for range)'
                                : 'Jump playback to this line'
                            }
                            className={`px-1 py-0.5 rounded text-[10.5px] transition-colors shrink-0 ${
                              isActive
                                ? 'bg-[var(--studio-accent)] text-white font-bold'
                                : 'bg-[#141821] text-[#a0a5b4] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.08)]'
                            }`}
                          >
                            #{index + 1}
                          </button>
                          <input
                            type="text"
                            data-testid={`lyric-start-input-${index}`}
                            aria-label={`Line ${index + 1} start time`}
                            title={
                              snapToGrid
                                ? `Start time (MM:SS.xx) · Auto-snaps to nearest ${divisionMeta.label.toLowerCase()}`
                                : 'Start time (MM:SS.xx)'
                            }
                            defaultValue={formatCueTimecode(cue.startTime)}
                            key={`${cue.id}-start-${cue.startTime}`}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                            onBlur={(e) => handleUpdateCueField(cue.id, 'startTime', e.target.value)}
                            className={`${flowMode ? 'w-[4.15rem] px-1 text-[10.5px]' : 'w-[4.4rem] px-1.5'} py-0.5 bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded text-[#f5f5f8] text-center focus:outline-none focus:border-[var(--studio-accent)]`}
                          />
                          <span className="text-[#7b8394] text-[10px]">→</span>
                          <input
                            type="text"
                            data-testid={`lyric-end-input-${index}`}
                            aria-label={`Line ${index + 1} end time`}
                            title={
                              snapToGrid
                                ? `End time (MM:SS.xx) · Auto-snaps to nearest ${divisionMeta.label.toLowerCase()}`
                                : 'End time (MM:SS.xx)'
                            }
                            defaultValue={formatCueTimecode(cue.endTime)}
                            key={`${cue.id}-end-${cue.endTime}`}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                            onBlur={(e) => handleUpdateCueField(cue.id, 'endTime', e.target.value)}
                            className={`${flowMode ? 'w-[4.15rem] px-1 text-[10.5px]' : 'w-[4.4rem] px-1.5'} py-0.5 bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded text-[#f5f5f8] text-center focus:outline-none focus:border-[var(--studio-accent)]`}
                          />
                        </div>

                        <div className="flex items-center gap-0 shrink-0">
                          {flowMode && (
                            <button
                              type="button"
                              data-testid={`flow-select-from-${index}`}
                              onClick={() => handleSelectFlowFromCue(cue.id)}
                              aria-label={`Select line ${index + 1} and all following lines`}
                              title="Select this cue and all following cues (ripple)"
                              className="p-0.5 text-[var(--studio-accent-strong)]/80 hover:text-[var(--studio-accent-strong)] rounded hover:bg-[var(--studio-accent)]/12 transition-colors"
                            >
                              <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStampCurrentTime(cue.id)}
                            aria-label={`Set line ${index + 1} start to current time`}
                            title="Sync start to current playhead"
                            className={`${flowMode ? 'p-0.5' : 'p-1'} text-[#a0a5b4] hover:text-[#f5f5f8] rounded hover:bg-white/8 transition-colors`}
                          >
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            data-testid={`duplicate-cue-${index}`}
                            onClick={() => handleDuplicateCue(cue.id)}
                            aria-label={`Duplicate lyric line ${index + 1}`}
                            title="Duplicate line after current end time"
                            className={`${flowMode ? 'p-0.5' : 'p-1'} text-[#a0a5b4] hover:text-[var(--studio-accent-strong)] rounded hover:bg-white/8 transition-colors`}
                          >
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCue(cue.id)}
                            aria-label={`Delete lyric line ${index + 1}`}
                            title="Delete line"
                            className={`${flowMode ? 'p-0.5' : 'p-1'} text-[#a0a5b4] hover:text-red-400 rounded hover:bg-white/8 transition-colors`}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {previewCue && (
                        <div
                          data-testid={`flow-preview-time-${index}`}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#07141d] border border-[var(--studio-accent)]/45 text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)]"
                        >
                          <span>
                            Drop target: {formatCueTimecode(previewCue.startTime)} →{' '}
                            {formatCueTimecode(previewCue.endTime)}
                          </span>
                          <span className="font-bold text-[var(--studio-accent-strong)]">
                            {formatFlowDeltaSec(flowPreviewResult?.appliedDeltaSec ?? 0)}
                          </span>
                        </div>
                      )}

                      <input
                        ref={(el) => {
                          if (el) cueInputRefs.current.set(cue.id, el);
                          else cueInputRefs.current.delete(cue.id);
                        }}
                        type="text"
                        aria-label={`Lyric text for line ${index + 1}`}
                        data-testid={`lyric-cue-input-${index}`}
                        data-active={isActive ? 'true' : 'false'}
                        data-beat-active="false"
                        data-beat-scale="1"
                        value={cue.text}
                        onChange={(e) => handleUpdateCueField(cue.id, 'text', e.target.value)}
                        className={`w-full px-2.5 py-1.5 text-xs bg-[var(--studio-bg)] border rounded-md text-[#f5f5f8] focus:outline-none focus:border-[var(--studio-accent)] transition-colors duration-75 ${
                          isActive ? 'border-[var(--studio-accent)]/65 font-medium' : 'border-[rgba(234,241,255,0.1)]'
                        }`}
                      />
                    </div>

                    {showGapConnector && nextGap && (
                      <div
                        data-testid={`flow-gap-connector-${index}`}
                        className="px-3 py-0.5 bg-[#08121c] border-l-2 border-l-[#00d8ff]/70 flex items-center justify-between text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)]/85"
                      >
                        <span className="inline-flex items-center gap-1">
                          <Link2 className="w-2.5 h-2.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                          <span>
                            {nextGap.gapSec >= 0
                              ? `Gap ${nextGap.gapSec.toFixed(2)}s · locked`
                              : `Overlap ${Math.abs(nextGap.gapSec).toFixed(2)}s · locked`}
                          </span>
                        </span>
                        <span className="text-[#5ea8c4]">linked</span>
                      </div>
                    )}

                    {showTightGapMergeConnector && tightGapCandidate && (
                      <div
                        data-testid={`lyric-tight-gap-connector-${index}`}
                        className="px-3 py-1 bg-[#08101a] border-l-2 border-l-[#00d8ff]/55 flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums"
                      >
                        <span className="inline-flex items-center gap-1 text-[var(--studio-accent-strong)]/90 truncate">
                          <GitMerge className="w-2.5 h-2.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                          <span>
                            {tightGapCandidate.gapSec >= 0
                              ? `${tightGapCandidate.gapSec.toFixed(2)}s gap (<0.5s)`
                              : `Overlap ${Math.abs(tightGapCandidate.gapSec).toFixed(2)}s (<0.5s)`}
                          </span>
                        </span>
                        <button
                          type="button"
                          data-testid={`lyric-merge-pair-btn-${index}`}
                          onClick={() => handleMergeSinglePair(cue.id)}
                          title="Merge these two adjacent lines for smoother viewing"
                          className="px-1.5 py-0.5 rounded bg-[var(--studio-accent)]/15 hover:bg-[var(--studio-accent)]/28 text-[var(--studio-accent-strong)] hover:text-white border border-[var(--studio-accent)]/40 font-sans font-semibold transition-colors whitespace-nowrap shrink-0"
                        >
                          Merge pair
                        </button>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
        </motion.section>
      </motion.div>
    </aside>
  );
}

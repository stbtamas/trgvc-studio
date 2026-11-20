import { useEffect, useMemo, useRef, useState } from 'react';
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
import { createSectionEntryVariants, STUDIO_EASE } from '../utils/motionPresets';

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
}: LyricsPanelProps) {
  const [showImportBox, setShowImportBox] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const [localSnapToGrid, setLocalSnapToGrid] = useState(true);
  const [localGridDivision, setLocalGridDivision] = useState<LyricGridDivision>('beat');
  const [gridSnapFeedback, setGridSnapFeedback] = useState<string | null>(null);
  const snapFeedbackTimerRef = useRef<number | null>(null);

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
    return () => {
      if (snapFeedbackTimerRef.current !== null) {
        window.clearTimeout(snapFeedbackTimerRef.current);
      }
    };
  }, []);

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

  const activeBannerCue = activeLyricState.current;

  return (
    <aside
      id="section-lyrics"
      aria-label="Synced lyrics editor"
      data-testid="lyrics-panel"
      className="w-full md:w-[340px] lg:w-[380px] h-full border-l border-[rgba(234,241,255,0.11)] trgvc-panel-surface flex flex-col shrink-0 min-h-0"
    >
      <motion.div
        initial="hidden"
        animate={controls}
        className="flex-1 flex flex-col min-h-0"
      >
        {/* Header & Auto-Generate Action */}
        <motion.section
          custom={0}
          variants={sectionVariants}
          className="p-4 border-b border-[rgba(234,241,255,0.11)] space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#f5f5f8]">Synced Lyrics</h2>
              <p className="text-xs text-[#a0a5b4] tabular-nums">
                {cues.length} {cues.length === 1 ? 'line' : 'lines'}
                {transcriptionMeta ? ` · ${transcriptionMeta}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onResetLyrics && (
                <button
                  type="button"
                  data-testid="reset-lyrics-btn"
                  disabled={!canResetLyrics}
                  onClick={onResetLyrics}
                  aria-label="Reset lyrics"
                  title={isDemoTrack ? 'Restore original demo lyrics' : 'Clear all lyric lines'}
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-[#a0a5b4] hover:text-[#f5f5f8] bg-[#07090e] border border-[rgba(234,241,255,0.12)] hover:border-[#00d8ff]/45 disabled:opacity-35 disabled:pointer-events-none rounded-[5px] transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleAddCue}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2130] border border-[rgba(234,241,255,0.12)] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                <span>Add Line</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onAutoGenerateLyrics}
            disabled={!hasAudio || isTranscribing}
            data-testid="auto-lyrics-btn"
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2130] border border-[rgba(234,241,255,0.14)] disabled:opacity-50 disabled:pointer-events-none rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
          >
            {isTranscribing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00d8ff]" aria-hidden="true" />
                <span>
                  {trimmedWindowLabel
                    ? 'Transcribing Trimmed Section...'
                    : 'Transcribing Song Lyrics...'}
                </span>
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5 text-[#e273ee]" aria-hidden="true" />
                <span>
                  {trimmedWindowLabel
                    ? 'Auto-Generate Lyrics (Trimmed Clip)'
                    : 'Auto-Generate Lyrics from Audio'}
                </span>
              </>
            )}
          </button>

          {trimmedWindowLabel && (
            <p
              data-testid="lyrics-trim-scope-hint"
              className="text-[11px] text-[#00d8ff] font-mono tabular-nums"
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
                    className="px-1.5 py-0.5 rounded bg-[#07090e] hover:bg-[#141821] text-[#a0a5b4] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.1)] transition-colors whitespace-nowrap"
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
                    className="px-1.5 py-0.5 rounded bg-[#07090e] hover:bg-[#141821] text-[#a0a5b4] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.1)] transition-colors whitespace-nowrap"
                  >
                    {snapToGrid ? `+${divisionMeta.shortLabel}` : '+0.2s'}
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={handleExportSrt}
                disabled={cues.length === 0}
                className="inline-flex items-center gap-1.5 text-[#a0a5b4] hover:text-[#f5f5f8] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export .SRT</span>
              </button>
            </div>
          </div>

          {hasAudio && cues.length > 0 && (
            <div
              data-testid="auto-sync-toolbar"
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#07090e] border border-[rgba(234,241,255,0.1)]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  data-testid="auto-sync-lyrics-btn"
                  onClick={onApplyBestFitAutoSync}
                  disabled={!autoSyncAnalysis || autoSyncAnalysis.status === 'unavailable'}
                  title="Analyze audio rhythm & snap diverged cues to best-fit beat timing"
                  className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold rounded bg-[#141821] hover:bg-[#1b2130] text-[#f5f5f8] border border-[rgba(234,241,255,0.14)] hover:border-[#00d8ff]/50 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
                >
                  <AudioLines className="w-3 h-3 text-[#00d8ff]" aria-hidden="true" />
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
                      ? 'bg-[#00d8ff]/18 text-[#82e5ff] border-[#00d8ff]/55'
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
            className="px-2.5 py-2 rounded-md bg-[#07090e] border border-[rgba(234,241,255,0.1)] space-y-1.5"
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
                      ? 'bg-[#00d8ff]/16 text-[#82e5ff] border-[#00d8ff]/50'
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
                    className="px-2 py-1 text-[10px] font-semibold rounded bg-[#141821] hover:bg-[#1b2130] text-[#cbd3e3] hover:text-[#00d8ff] border border-[rgba(234,241,255,0.12)] transition-colors whitespace-nowrap shrink-0"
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
                          ? 'bg-[#00d8ff]/20 text-[#82e5ff] font-semibold'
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
                  className="text-[#00d8ff] truncate"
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

          <AnimatePresence initial={false}>
            {autoSyncAnalysis?.divergesSignificantly && !isAutoSyncSuggestionDismissed && (
              <motion.div
                key="auto-sync-suggestion-card"
                data-testid="auto-sync-suggestion"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: STUDIO_EASE }}
                className="p-2.5 rounded-lg bg-[#00d8ff]/[0.08] border border-[#00d8ff]/35 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <Sparkles
                      className="w-3.5 h-3.5 text-[#00d8ff] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11px] font-semibold text-[#f5f5f8]">
                        Best-Fit Rhythm Adjustment
                      </p>
                      <p className="text-[11px] text-[#cbd3e3] leading-snug">
                        {autoSyncAnalysis.summary}
                      </p>
                      <p className="text-[10px] font-mono tabular-nums text-[#82e5ff]">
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
                  className="w-full py-1.5 px-2.5 text-[11px] font-bold bg-[#00d8ff] hover:bg-[#82e5ff] text-[#07141d] rounded-[5px] transition-colors whitespace-nowrap"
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
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#07090e] hover:bg-[#141821] text-[10px] font-semibold text-[#f5f5f8] border border-[rgba(234,241,255,0.16)] transition-colors whitespace-nowrap"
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

          {transcriptionError && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{transcriptionError}</span>
            </div>
          )}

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
                  className="w-full p-2.5 text-xs bg-[#07090e] border border-[rgba(234,241,255,0.14)] rounded-md text-[#f5f5f8] placeholder:text-[#7b8394] focus:outline-none focus:border-[#00d8ff]"
                />
                <button
                  type="button"
                  onClick={handleImportSubmit}
                  disabled={!importDraft.trim()}
                  className="w-full py-1.5 text-xs font-bold bg-[#00d8ff] hover:bg-[#82e5ff] disabled:opacity-40 text-[#07141d] rounded-[5px] transition-colors"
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
          ) : (
            <AnimatePresence initial={false}>
              {cues.map((cue, index) => {
                const isActive = currentTime >= cue.startTime && currentTime <= cue.endTime;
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
                      data-beat-active="false"
                      data-beat-scale="1"
                      data-beat-intensity="0"
                      style={{ transformOrigin: 'center center' }}
                      className={`p-3 space-y-2 transition-colors will-change-transform ${
                        isActive ? 'bg-[#00d8ff]/[0.08]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
                          <button
                            ref={(el) => {
                              if (el) cueBadgeRefs.current.set(cue.id, el);
                              else cueBadgeRefs.current.delete(cue.id);
                            }}
                            type="button"
                            onClick={() => onSeek(cue.startTime)}
                            title="Jump playback to this line"
                            className={`px-1.5 py-0.5 rounded text-[11px] transition-colors ${
                              isActive
                                ? 'bg-[#00d8ff] text-[#07141d] font-bold'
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
                            className="w-[4.4rem] px-1.5 py-0.5 bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
                          />
                          <span className="text-[#7b8394]">→</span>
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
                            className="w-[4.4rem] px-1.5 py-0.5 bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
                          />
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStampCurrentTime(cue.id)}
                            aria-label={`Set line ${index + 1} start to current time`}
                            title="Sync start to current playhead"
                            className="p-1 text-[#a0a5b4] hover:text-[#f5f5f8] rounded hover:bg-white/8 transition-colors"
                          >
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            data-testid={`duplicate-cue-${index}`}
                            onClick={() => handleDuplicateCue(cue.id)}
                            aria-label={`Duplicate lyric line ${index + 1}`}
                            title="Duplicate line after current end time"
                            className="p-1 text-[#a0a5b4] hover:text-[#00d8ff] rounded hover:bg-white/8 transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCue(cue.id)}
                            aria-label={`Delete lyric line ${index + 1}`}
                            title="Delete line"
                            className="p-1 text-[#a0a5b4] hover:text-red-400 rounded hover:bg-white/8 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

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
                        className={`w-full px-2.5 py-1.5 text-xs bg-[#07090e] border rounded-md text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff] transition-colors duration-75 ${
                          isActive ? 'border-[#00d8ff]/65 font-medium' : 'border-[rgba(234,241,255,0.1)]'
                        }`}
                      />
                    </div>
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

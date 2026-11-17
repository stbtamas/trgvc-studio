import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimation, useReducedMotion } from 'motion/react';
import {
  Wand2,
  Plus,
  Trash2,
  Clock,
  Download,
  FileText,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type { AudioMetrics, LyricCue } from '../types';
import { computeLyricBeatVibration } from '../utils/lyricBeatVibration';
import {
  formatSrt,
  formatTimecode,
  getActiveLyricState,
  parseLyricsText,
  parseTimecode,
} from '../utils/lyrics';
import { createSectionEntryVariants, STUDIO_EASE } from '../utils/motionPresets';

interface LyricsPanelProps {
  cues: LyricCue[];
  currentTime: number;
  duration: number;
  isPlaying?: boolean;
  beatPulse?: number;
  isTranscribing: boolean;
  transcriptionError: string | null;
  transcriptionMeta: string | null;
  hasAudio: boolean;
  revealTick?: number;
  palettePrimary?: string;
  paletteSecondary?: string;
  subscribeBeatMetrics?: (listener: (metrics: AudioMetrics) => void) => () => void;
  onAutoGenerateLyrics: () => void;
  onUpdateCues: (cues: LyricCue[]) => void;
  onSeek: (time: number) => void;
}

export function LyricsPanel({
  cues,
  currentTime,
  duration,
  isPlaying = false,
  beatPulse = 0,
  isTranscribing,
  transcriptionError,
  transcriptionMeta,
  hasAudio,
  revealTick = 0,
  palettePrimary = '#00D8FF',
  paletteSecondary = '#E273EE',
  subscribeBeatMetrics,
  onAutoGenerateLyrics,
  onUpdateCues,
  onSeek,
}: LyricsPanelProps) {
  const [showImportBox, setShowImportBox] = useState(false);
  const [importDraft, setImportDraft] = useState('');
  const prefersReducedMotion = Boolean(useReducedMotion());
  const sectionVariants = createSectionEntryVariants(prefersReducedMotion);
  const controls = useAnimation();

  const panelRef = useRef<HTMLElement | null>(null);
  const activeLineRef = useRef<HTMLParagraphElement | null>(null);
  const cueInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const lastMetricsRef = useRef<AudioMetrics | null>(null);

  const activeLyricState = useMemo(
    () => getActiveLyricState(cues, currentTime),
    [cues, currentTime]
  );
  const activeCueId = activeLyricState.current?.id ?? null;

  // Fallback render-time vibration style for non-subscribed / prop-driven renders
  const fallbackLiveStyle = useMemo(
    () =>
      computeLyricBeatVibration({
        beatPulse: isPlaying && activeCueId ? beatPulse : 0,
        primaryHex: palettePrimary,
        secondaryHex: paletteSecondary,
        reducedMotion: prefersReducedMotion,
      }),
    [isPlaying, activeCueId, beatPulse, palettePrimary, paletteSecondary, prefersReducedMotion]
  );

  const fallbackInputStyle = useMemo(
    () =>
      computeLyricBeatVibration({
        beatPulse: isPlaying && activeCueId ? beatPulse : 0,
        primaryHex: palettePrimary,
        secondaryHex: paletteSecondary,
        reducedMotion: prefersReducedMotion,
        strength: 0.72,
      }),
    [isPlaying, activeCueId, beatPulse, palettePrimary, paletteSecondary, prefersReducedMotion]
  );

  const applyBeatStylesToDom = useCallback(
    (metrics: AudioMetrics | null) => {
      const hasActiveCue = Boolean(activeCueId);
      const effectivePulse =
        isPlaying && metrics ? (hasActiveCue ? metrics.beatPulse : metrics.beatPulse * 0.3) : 0;
      const effectiveIsBeat = Boolean(isPlaying && hasActiveCue && metrics?.isBeat);

      const lineVibration = computeLyricBeatVibration({
        beatPulse: effectivePulse,
        isBeat: effectiveIsBeat,
        beatPhase: metrics?.beatPhase ?? 0,
        primaryHex: palettePrimary,
        secondaryHex: paletteSecondary,
        timeMs: performance.now(),
        reducedMotion: prefersReducedMotion,
        strength: hasActiveCue ? 1 : 0.45,
      });

      const inputVibration = computeLyricBeatVibration({
        beatPulse: isPlaying && hasActiveCue && metrics ? metrics.beatPulse : 0,
        isBeat: effectiveIsBeat,
        beatPhase: metrics?.beatPhase ?? 0,
        primaryHex: palettePrimary,
        secondaryHex: paletteSecondary,
        timeMs: performance.now(),
        reducedMotion: prefersReducedMotion,
        strength: 0.72,
      });

      if (panelRef.current) {
        panelRef.current.dataset.beatPulse = lineVibration.intensity.toFixed(3);
        panelRef.current.dataset.lyricShadow = lineVibration.textShadow;
      }

      if (activeLineRef.current) {
        activeLineRef.current.style.textShadow = lineVibration.textShadow;
        activeLineRef.current.style.transform = hasActiveCue
          ? lineVibration.transform
          : 'translate3d(0px, 0px, 0)';
      }

      cueInputRefs.current.forEach((inputEl, cueId) => {
        if (cueId === activeCueId && isPlaying && inputVibration.active) {
          inputEl.style.textShadow = inputVibration.textShadow;
          inputEl.style.transform =
            document.activeElement === inputEl
              ? 'translate3d(0px, 0px, 0)'
              : inputVibration.transform;
        } else {
          inputEl.style.textShadow = '';
          inputEl.style.transform = '';
        }
      });
    },
    [activeCueId, isPlaying, palettePrimary, paletteSecondary, prefersReducedMotion]
  );

  useEffect(() => {
    controls.set('hidden');
    void controls.start('visible');
  }, [revealTick, controls]);

  // Reset or sync lyric text-shadows when playback stops or active cue changes
  useEffect(() => {
    if (!isPlaying) {
      lastMetricsRef.current = null;
      applyBeatStylesToDom(null);
      return;
    }
    if (lastMetricsRef.current) {
      applyBeatStylesToDom(lastMetricsRef.current);
    }
    if (!subscribeBeatMetrics) return;
    const unsubscribe = subscribeBeatMetrics((metrics) => {
      lastMetricsRef.current = metrics;
      applyBeatStylesToDom(metrics);
    });
    return unsubscribe;
  }, [isPlaying, subscribeBeatMetrics, applyBeatStylesToDom]);

  const handleAddCue = () => {
    const start = Number(currentTime.toFixed(2));
    const end = Number(Math.min(Math.max(duration, start + 3), start + 3).toFixed(2));
    const newCue: LyricCue = {
      id: `cue-${Date.now()}`,
      startTime: start,
      endTime: end,
      text: 'New lyric line',
    };
    onUpdateCues([...cues, newCue].sort((a, b) => a.startTime - b.startTime));
  };

  const handleUpdateCueField = (
    id: string,
    field: 'startTime' | 'endTime' | 'text',
    value: string
  ) => {
    const next = cues.map((cue) => {
      if (cue.id !== id) return cue;
      if (field === 'text') {
        return { ...cue, text: value };
      }
      const parsed = parseTimecode(value);
      if (parsed === null) return cue;
      if (field === 'startTime') {
        return { ...cue, startTime: parsed, endTime: Math.max(parsed + 0.3, cue.endTime) };
      }
      return { ...cue, endTime: Math.max(cue.startTime + 0.3, parsed) };
    });
    onUpdateCues(next);
  };

  const handleStampCurrentTime = (id: string) => {
    const t = Number(currentTime.toFixed(2));
    const next = cues
      .map((cue) => {
        if (cue.id !== id) return cue;
        const dur = Math.max(1.2, cue.endTime - cue.startTime);
        return { ...cue, startTime: t, endTime: Number((t + dur).toFixed(2)) };
      })
      .sort((a, b) => a.startTime - b.startTime);
    onUpdateCues(next);
  };

  const handleDeleteCue = (id: string) => {
    onUpdateCues(cues.filter((c) => c.id !== id));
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

  const liveBannerText = activeLyricState.current?.text ?? activeLyricState.next?.text ?? '';

  return (
    <aside
      ref={panelRef}
      id="section-lyrics"
      aria-label="Synced lyrics editor"
      data-testid="lyrics-panel"
      data-beat-pulse="0.000"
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
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#f5f5f8]">Synced Lyrics</h2>
            <p className="text-xs text-[#a0a5b4] tabular-nums">
              {cues.length} {cues.length === 1 ? 'line' : 'lines'}
              {transcriptionMeta ? ` · ${transcriptionMeta}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddCue}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2130] border border-[rgba(234,241,255,0.12)] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
            <span>Add Line</span>
          </button>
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
              <span>Transcribing Song Lyrics...</span>
            </>
          ) : (
            <>
              <Wand2 className="w-3.5 h-3.5 text-[#e273ee]" aria-hidden="true" />
              <span>Auto-Generate Lyrics from Audio</span>
            </>
          )}
        </button>

        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowImportBox((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showImportBox ? 'Cancel Import' : 'Paste .LRC / Text'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportSrt}
            disabled={cues.length === 0}
            className="inline-flex items-center gap-1.5 text-[#a0a5b4] hover:text-[#f5f5f8] disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export .SRT</span>
          </button>
        </div>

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

        {/* Live Beat-Reactive Active Lyric Strip */}
        {cues.length > 0 && liveBannerText && (
          <div
            aria-live="off"
            className="px-4 py-2.5 border-b border-[rgba(234,241,255,0.11)] bg-[#0b0d13] overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#a0a5b4] mb-1">
              <span>{activeLyricState.current ? 'Live Lyric' : 'Up Next'}</span>
              {activeLyricState.current && (
                <span className="font-mono tabular-nums text-[#7b8394]">
                  {formatTimecode(activeLyricState.current.startTime)}
                </span>
              )}
            </div>
            <p
              ref={activeLineRef}
              data-testid="lyrics-active-line"
              data-active={activeLyricState.current ? 'true' : 'false'}
              className={`font-display text-sm leading-snug tracking-tight truncate ${
                activeLyricState.current ? 'font-semibold text-[#f5f5f8]' : 'font-normal text-[#a0a5b4]'
              }`}
              style={
                !subscribeBeatMetrics || beatPulse > 0
                  ? {
                      textShadow: fallbackLiveStyle.textShadow,
                      transform: fallbackLiveStyle.transform,
                      willChange: isPlaying && activeCueId ? 'transform' : 'auto',
                    }
                  : {
                      willChange: isPlaying && activeCueId ? 'transform' : 'auto',
                    }
              }
            >
              {liveBannerText}
            </p>
          </div>
        )}

        {/* Cue Rows */}
        <motion.section
          custom={1}
          variants={sectionVariants}
          className="flex-1 overflow-y-auto studio-scroll divide-y divide-[rgba(234,241,255,0.07)]"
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
                    className={`p-3 space-y-2 transition-colors ${
                      isActive ? 'bg-[#00d8ff]/[0.08]' : 'hover:bg-white/[0.025]'
                    }`}
                  >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
                    <button
                      type="button"
                      onClick={() => onSeek(cue.startTime)}
                      title="Seek to line start"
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
                      aria-label={`Line ${index + 1} start time`}
                      defaultValue={formatTimecode(cue.startTime)}
                      key={`${cue.id}-start-${cue.startTime}`}
                      onBlur={(e) => handleUpdateCueField(cue.id, 'startTime', e.target.value)}
                      className="w-16 px-1.5 py-0.5 bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
                    />
                    <span className="text-[#7b8394]">→</span>
                    <input
                      type="text"
                      aria-label={`Line ${index + 1} end time`}
                      defaultValue={formatTimecode(cue.endTime)}
                      key={`${cue.id}-end-${cue.endTime}`}
                      onBlur={(e) => handleUpdateCueField(cue.id, 'endTime', e.target.value)}
                      className="w-16 px-1.5 py-0.5 bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff]"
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
                  value={cue.text}
                  onChange={(e) => handleUpdateCueField(cue.id, 'text', e.target.value)}
                  style={
                    isActive && (!subscribeBeatMetrics || beatPulse > 0)
                      ? {
                          textShadow: fallbackInputStyle.textShadow,
                          transform: fallbackInputStyle.transform,
                        }
                      : undefined
                  }
                  className={`w-full px-2.5 py-1.5 text-xs bg-[#07090e] border rounded-md text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff] ${
                    isActive ? 'border-[#00d8ff]/50 font-medium' : 'border-[rgba(234,241,255,0.1)]'
                  }`}
                />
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


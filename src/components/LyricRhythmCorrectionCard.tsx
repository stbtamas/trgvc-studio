import { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Undo2,
  Zap,
} from 'lucide-react';
import {
  formatPreciseTimecode,
  formatSignedDeltaMs,
  type LyricRhythmCorrectionPlan,
  type RhythmCorrectionMode,
  type RhythmCorrectionOptions,
} from '../utils/lyricRhythmCorrection';

interface LyricRhythmCorrectionCardProps {
  plan: LyricRhythmCorrectionPlan | null;
  options: RhythmCorrectionOptions;
  autoCorrectEnabled: boolean;
  duration: number;
  currentTime: number;
  canUndo: boolean;
  lastAppliedSummary: string | null;
  onChangeOptions: (patch: Partial<RhythmCorrectionOptions>) => void;
  onToggleAutoCorrect: () => void;
  onApplyCorrection: () => void;
  onUndoCorrection: () => void;
  onSeek: (timeSec: number) => void;
}

const MODE_CHOICES: ReadonlyArray<{
  id: RhythmCorrectionMode;
  label: string;
  title: string;
}> = [
  {
    id: 'per-cue-peak',
    label: 'Peak Lock',
    title: 'Align each individual lyric cue to its strongest nearby waveform beat peak',
  },
  {
    id: 'global-plus-peak',
    label: 'Global + Peak',
    title: 'Remove constant track intro offset first, then lock each cue to local beat peaks',
  },
  {
    id: 'downbeat-peak',
    label: 'Downbeats',
    title: 'Prioritize strong bar downbeat peaks (beat 1 of each measure)',
  },
];

const WINDOW_CHOICES = [200, 350, 600] as const;
const STRENGTH_CHOICES = [50, 75, 100] as const;

export function LyricRhythmCorrectionCard({
  plan,
  options,
  autoCorrectEnabled,
  duration,
  currentTime,
  canUndo,
  lastAppliedSummary,
  onChangeOptions,
  onToggleAutoCorrect,
  onApplyCorrection,
  onUndoCorrection,
  onSeek,
}: LyricRhythmCorrectionCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const safeDuration = Math.max(0.5, duration);
  const isAvailable = Boolean(plan && plan.status !== 'unavailable' && plan.beatPeaks.length > 0);
  const needsCorrection = plan?.status === 'needs-correction';
  const hasShiftableCues = Boolean(plan && plan.shiftedCueCount > 0);

  return (
    <div
      data-testid="lyric-rhythm-correction-card"
      className={`rounded-md border transition-colors ${
        needsCorrection
          ? 'bg-[var(--studio-bg)] border-[var(--studio-accent)]/45'
          : 'bg-[var(--studio-bg)] border-[var(--studio-border)]'
      }`}
    >
      {/* Compact Header Row */}
      <div className="px-2.5 py-2 flex items-center justify-between gap-1.5">
        <button
          type="button"
          data-testid="rhythm-correction-toggle"
          aria-expanded={isExpanded}
          aria-controls="rhythm-correction-workbench"
          onClick={() => setIsExpanded((v) => !v)}
          className="flex items-center gap-1.5 min-w-0 text-left group focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] rounded"
        >
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" aria-hidden="true" />
          )}
          <Activity
            className={`w-3.5 h-3.5 shrink-0 ${
              needsCorrection
                ? 'text-[var(--studio-warn)]'
                : isAvailable
                  ? 'text-[var(--studio-accent-strong)]'
                  : 'text-[var(--studio-ink-muted)]'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[var(--studio-ink)] leading-tight truncate group-hover:text-[var(--studio-accent-strong)] transition-colors">
              Rhythm Correction
            </div>
            <div
              data-testid="rhythm-correction-status"
              className={`text-[10px] font-mono tabular-nums truncate ${
                needsCorrection
                  ? 'text-[var(--studio-warn)]'
                  : isAvailable
                    ? 'text-[var(--studio-ok)]'
                    : 'text-[var(--studio-ink-muted)]'
              }`}
            >
              {!isAvailable || !plan
                ? 'No beat peaks detected'
                : needsCorrection
                  ? `${plan.shiftedCueCount}/${plan.totalCueCount} off peaks · ±${plan.beforeAvgErrorMs}ms`
                  : `Synced · ±${plan.beforeAvgErrorMs}ms (${plan.syncScoreBefore}%)`}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="rhythm-correction-apply-quick-btn"
            disabled={!isAvailable || !hasShiftableCues}
            onClick={onApplyCorrection}
            title={
              plan && hasShiftableCues
                ? `Shift ${plan.shiftedCueCount} lyric cues onto detected waveform beat peaks`
                : 'All lyric cues are already aligned to detected beat peaks'
            }
            className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold rounded-[4px] border transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none ${
              needsCorrection
                ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] border-[var(--studio-accent-strong)] hover:bg-[var(--studio-accent-strong)]'
                : 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border-[var(--studio-border-strong)] hover:bg-[var(--studio-hover)]'
            }`}
          >
            <Crosshair className="w-3 h-3" aria-hidden="true" />
            <span>Align Peaks</span>
          </button>

          <button
            type="button"
            data-testid="rhythm-correction-auto-toggle"
            aria-pressed={autoCorrectEnabled}
            onClick={onToggleAutoCorrect}
            title="Automatically align lyric cues to detected waveform beat peaks whenever cues drift"
            className={`px-1.5 py-1 text-[10px] font-semibold rounded-[4px] border transition-colors whitespace-nowrap ${
              autoCorrectEnabled
                ? 'bg-[var(--studio-accent)]/20 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/60'
                : 'bg-[var(--studio-elevated)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border-[var(--studio-border)]'
            }`}
          >
            Auto
          </button>
        </div>
      </div>

      {/* Applied Banner + One-Click Undo */}
      {lastAppliedSummary && (
        <div
          data-testid="rhythm-correction-applied-banner"
          className="mx-2.5 mb-2 px-2 py-1.5 rounded-[4px] bg-[var(--studio-ok)]/10 border border-[var(--studio-ok)]/30 flex items-center justify-between gap-2 text-[10px]"
        >
          <div className="flex items-center gap-1.5 min-w-0 text-[var(--studio-ok)] font-mono tabular-nums">
            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{lastAppliedSummary}</span>
          </div>
          {canUndo && (
            <button
              type="button"
              data-testid="rhythm-correction-undo-btn"
              onClick={onUndoCorrection}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink)] border border-[var(--studio-border-strong)] font-semibold shrink-0 transition-colors"
            >
              <Undo2 className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Undo</span>
            </button>
          )}
        </div>
      )}

      {/* Expandable Waveform Beat-Peak Visualizer & Precision Controls */}
      {isExpanded && (
        <div
          id="rhythm-correction-workbench"
          data-testid="rhythm-correction-drawer"
          className="px-2.5 pb-2.5 pt-2 border-t border-[var(--studio-border)] space-y-2.5"
        >
          {!isAvailable || !plan ? (
            <p className="text-[11px] text-[var(--studio-ink-muted)] leading-relaxed">
              Load an audio track with lyric cues to analyze the waveform and align cues onto detected beat peaks.
            </p>
          ) : (
            <>
              {/* Metrics Summary Strip */}
              <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums">
                <div className="px-2 py-1.5 rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)]">
                  <div className="text-[9px] uppercase tracking-wider text-[var(--studio-ink-muted)] truncate">
                    Peaks ({plan.detectedBpm} BPM)
                  </div>
                  <div data-testid="rhythm-peaks-count" className="text-[11px] font-semibold text-[var(--studio-ink)] mt-0.5 whitespace-nowrap">
                    {plan.beatPeaks.length} beats
                  </div>
                </div>
                <div className="px-2 py-1.5 rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)]">
                  <div className="text-[9px] uppercase tracking-wider text-[var(--studio-ink-muted)] truncate">
                    Avg Offset
                  </div>
                  <div data-testid="rhythm-error-delta" className="text-[11px] font-semibold text-[var(--studio-accent-strong)] mt-0.5 whitespace-nowrap">
                    ±{plan.beforeAvgErrorMs}→{plan.afterAvgErrorMs}ms
                  </div>
                </div>
                <div className="px-2 py-1.5 rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)]">
                  <div className="text-[9px] uppercase tracking-wider text-[var(--studio-ink-muted)] truncate">
                    Sync Score
                  </div>
                  <div data-testid="rhythm-sync-score" className="text-[11px] font-semibold text-[var(--studio-ok)] mt-0.5 whitespace-nowrap">
                    {plan.syncScoreBefore}%→{plan.syncScoreAfter}%
                  </div>
                </div>
              </div>

              {/* Interactive Waveform + Detected Beat Peaks + Cue Shift Map */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[9.5px] font-mono text-[var(--studio-ink-muted)]">
                  <span className="truncate">Waveform &amp; Beat Peaks</span>
                  <span className="inline-flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--studio-warn)]" />
                      Cue
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--studio-ok)]" />
                      Peak
                    </span>
                  </span>
                </div>

                <div
                  data-testid="rhythm-waveform-viz"
                  className="relative h-14 w-full rounded-[4px] bg-[var(--studio-stage-well)] border border-[var(--studio-border)] overflow-hidden"
                >
                  <svg
                    viewBox="0 0 320 56"
                    preserveAspectRatio="none"
                    className="w-full h-full block cursor-pointer"
                    role="img"
                    aria-label={`Audio waveform showing ${plan.beatPeaks.length} detected beat peaks and ${plan.items.length} lyric cue alignments`}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      if (rect.width <= 0) return;
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      onSeek(Number((ratio * safeDuration).toFixed(2)));
                    }}
                  >
                    {/* Waveform amplitude bars */}
                    {plan.waveformEnvelope.map((amp, idx) => {
                      const barCount = Math.max(1, plan.waveformEnvelope.length);
                      const barW = 320 / barCount;
                      const h = Math.max(3, amp * 34);
                      const y = 28 - h / 2;
                      return (
                        <rect
                          key={idx}
                          x={idx * barW + 0.4}
                          y={y}
                          width={Math.max(1, barW - 0.8)}
                          height={h}
                          rx={0.6}
                          fill="var(--studio-wave-bar)"
                        />
                      );
                    })}

                    {/* Detected Beat Peak Ticks */}
                    {plan.beatPeaks.map((peak, idx) => {
                      const x = Math.max(1, Math.min(319, (peak.timeSec / safeDuration) * 320));
                      return (
                        <line
                          key={`pk-${idx}`}
                          x1={x}
                          y1={peak.isDownbeat ? 2 : 8}
                          x2={x}
                          y2={peak.isDownbeat ? 54 : 48}
                          stroke={peak.isDownbeat ? 'var(--studio-accent-strong)' : 'var(--studio-accent)'}
                          strokeOpacity={peak.isDownbeat ? 0.55 : 0.25}
                          strokeWidth={peak.isDownbeat ? 1.2 : 0.75}
                        />
                      );
                    })}

                    {/* Cue Original -> Target Beat Peak Shift Vectors */}
                    {plan.items.map((item) => {
                      const xOrig = Math.max(2, Math.min(318, (item.originalStartSec / safeDuration) * 320));
                      const xCorr = Math.max(2, Math.min(318, (item.correctedStartSec / safeDuration) * 320));
                      return (
                        <g key={item.cueId}>
                          {item.shifted && (
                            <line
                              x1={xOrig}
                              y1={12}
                              x2={xCorr}
                              y2={44}
                              stroke="var(--studio-warn)"
                              strokeOpacity={0.85}
                              strokeWidth={1.25}
                            />
                          )}
                          <circle
                            cx={xOrig}
                            cy={12}
                            r={item.shifted ? 2.6 : 2.1}
                            fill={item.shifted ? 'var(--studio-warn)' : 'var(--studio-ok)'}
                          />
                          <circle
                            cx={xCorr}
                            cy={44}
                            r={2.6}
                            fill="var(--studio-ok)"
                          />
                        </g>
                      );
                    })}

                    {/* Live Playhead */}
                    {safeDuration > 0 && (
                      <line
                        x1={(currentTime / safeDuration) * 320}
                        y1={0}
                        x2={(currentTime / safeDuration) * 320}
                        y2={56}
                        stroke="var(--studio-ink)"
                        strokeOpacity={0.8}
                        strokeWidth={1}
                      />
                    )}
                  </svg>
                </div>
              </div>

              {/* Alignment Mode Selector */}
              <div className="space-y-1">
                <div className="text-[10px] font-medium text-[var(--studio-ink-muted)]">
                  Alignment Mode
                </div>
                <div
                  role="group"
                  aria-label="Rhythm correction mode"
                  className="grid grid-cols-3 gap-1"
                >
                  {MODE_CHOICES.map((m) => {
                    const active = options.mode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        data-testid={`rhythm-mode-${m.id}`}
                        aria-pressed={active}
                        title={m.title}
                        onClick={() => onChangeOptions({ mode: m.id })}
                        className={`px-1.5 py-1 text-[10px] font-medium rounded-[4px] border transition-colors truncate ${
                          active
                            ? 'bg-[var(--studio-accent)]/20 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/60 font-semibold'
                            : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border-[var(--studio-border)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Window + Pull Strength Row */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="text-[10px] text-[var(--studio-ink-muted)]">Max Shift Window</div>
                  <div className="grid grid-cols-3 gap-1" role="group" aria-label="Max shift window">
                    {WINDOW_CHOICES.map((ms) => {
                      const active = options.maxSnapWindowMs === ms;
                      return (
                        <button
                          key={ms}
                          type="button"
                          data-testid={`rhythm-window-${ms}`}
                          aria-pressed={active}
                          onClick={() => onChangeOptions({ maxSnapWindowMs: ms })}
                          className={`py-0.5 text-[9.5px] font-mono tabular-nums rounded-[3px] border transition-colors ${
                            active
                              ? 'bg-[var(--studio-accent)]/20 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/60 font-semibold'
                              : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border-[var(--studio-border)]'
                          }`}
                        >
                          {ms}ms
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] text-[var(--studio-ink-muted)]">Lock Strength</div>
                  <div className="grid grid-cols-3 gap-1" role="group" aria-label="Peak lock strength">
                    {STRENGTH_CHOICES.map((pct) => {
                      const active = options.strengthPct === pct;
                      return (
                        <button
                          key={pct}
                          type="button"
                          data-testid={`rhythm-strength-${pct}`}
                          aria-pressed={active}
                          onClick={() => onChangeOptions({ strengthPct: pct })}
                          className={`py-0.5 text-[9.5px] font-mono tabular-nums rounded-[3px] border transition-colors ${
                            active
                              ? 'bg-[var(--studio-accent)]/20 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/60 font-semibold'
                              : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border-[var(--studio-border)]'
                          }`}
                        >
                          {pct}%
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Peak Sensitivity + Overlap Protection */}
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <label className="flex items-center gap-2 flex-1 min-w-0 text-[var(--studio-ink-muted)]">
                  <span className="shrink-0">Peak Sens.</span>
                  <input
                    type="range"
                    min={0.12}
                    max={0.65}
                    step={0.05}
                    aria-label="Beat peak detection threshold"
                    value={Number((0.77 - options.minPeakStrength).toFixed(2))}
                    onChange={(e) => {
                      const inverted = Number((0.77 - Number(e.target.value)).toFixed(2));
                      onChangeOptions({ minPeakStrength: Math.max(0.12, Math.min(0.65, inverted)) });
                    }}
                    className="w-full accent-[var(--studio-accent)] cursor-pointer"
                  />
                </label>

                <label className="inline-flex items-center gap-1.5 text-[var(--studio-ink-secondary)] shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.preventOverlaps}
                    onChange={(e) => onChangeOptions({ preventOverlaps: e.target.checked })}
                    className="rounded accent-[var(--studio-accent)]"
                  />
                  <span>No Overlaps</span>
                </label>
              </div>

              {/* Per-Cue Peak Alignment Preview Table */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[9.5px] font-mono text-[var(--studio-ink-muted)]">
                  <span>Per-Cue Peak Alignment Preview</span>
                  <span>{plan.shiftedCueCount} to shift</span>
                </div>
                <div
                  data-testid="rhythm-cue-preview-list"
                  className="max-h-32 overflow-y-auto studio-scroll divide-y divide-[var(--studio-border)] rounded-[4px] border border-[var(--studio-border)] bg-[var(--studio-panel)]"
                >
                  {plan.items.map((item, idx) => (
                    <button
                      key={item.cueId}
                      type="button"
                      onClick={() => onSeek(item.correctedStartSec)}
                      title={`Seek to corrected timestamp ${formatPreciseTimecode(item.correctedStartSec)}`}
                      className="w-full px-2 py-1 flex items-center justify-between gap-1.5 text-left hover:bg-[var(--studio-hover)] transition-colors"
                    >
                      <div className="min-w-0 flex items-center gap-1.5">
                        <span className="text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)] shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="text-[10.5px] text-[var(--studio-ink)] truncate">
                          {item.text || '(empty line)'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums text-[9.5px]">
                        <span className="text-[var(--studio-ink-muted)]">
                          {formatPreciseTimecode(item.originalStartSec)}→{formatPreciseTimecode(item.correctedStartSec)}
                        </span>
                        <span
                          className={`px-1 py-0.2 rounded ${
                            item.shifted
                              ? 'bg-[var(--studio-warn)]/15 text-[var(--studio-warn)] font-semibold'
                              : 'bg-[var(--studio-ok)]/15 text-[var(--studio-ok)]'
                          }`}
                        >
                          {item.shifted ? formatSignedDeltaMs(item.deltaMs) : 'Lock'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Apply CTA */}
              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  data-testid="rhythm-correction-apply-btn"
                  disabled={!hasShiftableCues}
                  onClick={onApplyCorrection}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-[var(--studio-accent-ink)] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <Zap className="w-3 h-3" aria-hidden="true" />
                  <span>
                    {hasShiftableCues
                      ? `Apply Peak Alignment (${plan.shiftedCueCount} ${plan.shiftedCueCount === 1 ? 'cue' : 'cues'})`
                      : 'All Cues Locked to Beat Peaks'}
                  </span>
                </button>
                {canUndo && !lastAppliedSummary && (
                  <button
                    type="button"
                    onClick={onUndoCorrection}
                    className="inline-flex items-center gap-1 px-2 py-1.5 text-[10.5px] font-medium rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink)] border border-[var(--studio-border-strong)] transition-colors"
                  >
                    <Undo2 className="w-3 h-3" aria-hidden="true" />
                    <span>Undo</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

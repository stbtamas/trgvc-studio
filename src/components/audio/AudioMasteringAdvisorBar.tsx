import { CheckCircle2, ShieldAlert, SlidersHorizontal, Wrench } from 'lucide-react';
import type { AudioMasterConfig } from '../../types';
import {
  computeMasteringDiagnostics,
  type MasteringDiagnosticSeverity,
} from '../../utils/studioEverySectionPro';

export interface AudioMasteringAdvisorBarProps {
  audioMaster: AudioMasterConfig;
  durationSec: number;
  onApplySafeMasteringFix?: (patch: Partial<AudioMasterConfig>) => void;
}

function severityTextClass(severity: MasteringDiagnosticSeverity): string {
  if (severity === 'attention') return 'text-red-400';
  if (severity === 'caution') return 'text-amber-300';
  return 'text-emerald-400';
}

export function AudioMasteringAdvisorBar({
  audioMaster,
  durationSec,
  onApplySafeMasteringFix,
}: AudioMasteringAdvisorBarProps) {
  const diag = computeMasteringDiagnostics(audioMaster, durationSec);
  const needsSafetyFix =
    audioMaster.compressor === 'off' || !audioMaster.normalizePeak;

  return (
    <section
      data-testid="audio-mastering-advisor"
      aria-label="Mastering headroom and loudness diagnostics"
      className="rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border)] p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {diag.overallStatus === 'optimal' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <ShieldAlert
              className={`w-3.5 h-3.5 shrink-0 ${severityTextClass(diag.overallStatus)}`}
              aria-hidden="true"
            />
          )}
          <span className="text-xs font-semibold text-[var(--studio-ink)]">
            Mastering Advisor
          </span>
          <span className="text-[11px] text-[var(--studio-ink-muted)]" aria-hidden="true">
            ·
          </span>
          <span
            data-testid="audio-advisor-status"
            className={`text-[11px] font-semibold ${severityTextClass(diag.overallStatus)}`}
          >
            {diag.overallLabel}
          </span>
          <span className="hidden sm:inline text-[11px] text-[var(--studio-ink-muted)]" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] truncate">
            {diag.targetProfileLabel}
          </span>
        </div>

        {needsSafetyFix && onApplySafeMasteringFix && (
          <button
            type="button"
            data-testid="audio-advisor-autofix-btn"
            onClick={() =>
              onApplySafeMasteringFix({
                compressor: audioMaster.compressor === 'off' ? 'broadcast' : audioMaster.compressor,
                normalizePeak: true,
                truePeakCeilingDb: -1.0,
                loudnessTargetLufs: audioMaster.loudnessTargetLufs ?? -14,
              })
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            <Wrench className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <span>Enable Safe Limiter &amp; -14 LUFS</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-[var(--studio-border)]">
        {diag.items.map((item) => (
          <div key={item.id} className="min-w-0 space-y-0.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[var(--studio-ink-muted)] truncate">{item.label}</span>
              <span
                className={`font-mono tabular-nums font-medium whitespace-nowrap ${severityTextClass(
                  item.severity
                )}`}
              >
                {item.value}
              </span>
            </div>
            <p className="text-[10.5px] text-[var(--studio-ink-muted)] leading-snug line-clamp-2">
              {item.detail}
            </p>
          </div>
        ))}
      </div>

      {!needsSafetyFix && (
        <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--studio-ink-muted)] font-mono tabular-nums">
          <SlidersHorizontal className="w-3 h-3 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
          <span>
            Estimated internal headroom {diag.estimatedHeadroomDb.toFixed(1)} dB · True-Peak safety ceiling active
          </span>
        </div>
      )}
    </section>
  );
}

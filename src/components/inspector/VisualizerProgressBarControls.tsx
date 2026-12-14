import type { ProgressBarPositionId, ProgressBarStyleId, VisualizerProgressBarConfig } from '../../types';
import { normalizeProgressBarConfig } from '../../utils/visualizerStagePolish';

export interface VisualizerProgressBarControlsProps {
  progressBar: VisualizerProgressBarConfig | undefined;
  onChange: (next: VisualizerProgressBarConfig) => void;
}

const PROGRESS_STYLES: ReadonlyArray<{ id: ProgressBarStyleId; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'minimal-line', label: 'Minimal Line' },
  { id: 'pill-glow', label: 'Glow Pill' },
  { id: 'timecode-bar', label: 'Timecode' },
];

const PROGRESS_POSITIONS: ReadonlyArray<{ id: ProgressBarPositionId; label: string }> = [
  { id: 'bottom', label: 'Bottom Edge' },
  { id: 'top', label: 'Top Edge' },
];

export function VisualizerProgressBarControls({
  progressBar,
  onChange,
}: VisualizerProgressBarControlsProps) {
  const cfg = normalizeProgressBarConfig(progressBar);

  return (
    <div
      data-testid="progress-bar-controls"
      className="pt-2.5 border-t border-[var(--studio-border)] space-y-2"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[var(--studio-ink)]">Music Progress Bar</span>
        <span
          data-testid="progress-bar-readout"
          className="font-mono text-[10.5px] text-[var(--studio-accent-strong)]"
        >
          {PROGRESS_STYLES.find((s) => s.id === cfg.style)?.label ?? 'Off'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1" role="group" aria-label="Music progress bar style">
        {PROGRESS_STYLES.map((styleOpt) => {
          const active = cfg.style === styleOpt.id;
          return (
            <button
              key={styleOpt.id}
              type="button"
              data-testid={`progress-bar-style-${styleOpt.id}`}
              aria-pressed={active}
              onClick={() => onChange({ ...cfg, style: styleOpt.id })}
              className={`py-1.5 px-2 rounded-[4px] border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                active
                  ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                  : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:border-[var(--studio-border-strong)]'
              }`}
            >
              {styleOpt.label}
            </button>
          );
        })}
      </div>

      {cfg.style !== 'off' && (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-1" role="group" aria-label="Progress bar position">
            {PROGRESS_POSITIONS.map((pos) => {
              const active = cfg.position === pos.id;
              return (
                <button
                  key={pos.id}
                  type="button"
                  data-testid={`progress-bar-pos-${pos.id}`}
                  aria-pressed={active}
                  onClick={() => onChange({ ...cfg, position: pos.id })}
                  className={`py-1 px-2 rounded-[4px] border text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)]/60 text-[var(--studio-ink)]'
                      : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {pos.label}
                </button>
              );
            })}
          </div>

          {cfg.style === 'timecode-bar' && (
            <label className="flex items-center justify-between text-[11.5px] text-[var(--studio-ink-secondary)] cursor-pointer">
              <span>Show Elapsed / Total Timecodes</span>
              <input
                type="checkbox"
                checked={cfg.showTimecodes}
                onChange={(e) => onChange({ ...cfg, showTimecodes: e.target.checked })}
                className="accent-[var(--studio-accent)] w-3.5 h-3.5 rounded"
              />
            </label>
          )}
        </div>
      )}
    </div>
  );
}

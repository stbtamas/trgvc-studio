import { useState } from 'react';
import { Bookmark, Clapperboard, Copy, Scissors, Sparkles, Wand2 } from 'lucide-react';
import {
  AUTO_MONTAGE_STYLES,
  type AutoMontageStyleId,
  type SmartCutMode,
} from '../../utils/videoNleStudioPlus';

export interface VideoSmartCutPanelProps {
  clipCount: number;
  totalDurationSec: number;
  markerCount?: number;
  onRunSmartCut: (mode: SmartCutMode, value: number, beatsPerCut?: number) => void;
  onApplyAutoMontage: (styleId: AutoMontageStyleId) => void;
  onQuickAction: (action: 'normalize-audio' | 'fade-all' | 'crossfade-all' | 'reverse-clip') => void;
  onGenerateAutoChapters?: (intervalSec: number) => void;
  onCopyChapterTimestamps?: () => void;
}

export function VideoSmartCutPanel({
  clipCount,
  totalDurationSec,
  markerCount = 0,
  onRunSmartCut,
  onApplyAutoMontage,
  onQuickAction,
  onGenerateAutoChapters,
  onCopyChapterTimestamps,
}: VideoSmartCutPanelProps) {
  const [cutMode, setCutMode] = useState<SmartCutMode>('bpm');
  const [bpm, setBpm] = useState<number>(120);
  const [intervalSec, setIntervalSec] = useState<number>(3);

  const hasMedia = clipCount > 0 && totalDurationSec > 0;

  return (
    <div data-testid="video-smart-cut-panel" className="space-y-3">
      {/* Beat & Highlight Auto-Splitter */}
      <section className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5">
            <Scissors className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
            <h4 className="text-[11px] font-semibold text-[var(--studio-ink-secondary)]">
              Smart Cut Assistant
            </h4>
          </div>
          <span className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
            {clipCount} clip{clipCount === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#121214] border border-[#2a2c32]">
          <button
            type="button"
            onClick={() => setCutMode('bpm')}
            className={`py-1 rounded-md text-[10.5px] font-medium ${
              cutMode === 'bpm'
                ? 'bg-[var(--studio-elevated)] text-white font-semibold'
                : 'text-[var(--studio-ink-muted)] hover:text-white'
            }`}
          >
            Beat-Sync (BPM)
          </button>
          <button
            type="button"
            onClick={() => setCutMode('interval')}
            className={`py-1 rounded-md text-[10.5px] font-medium ${
              cutMode === 'interval'
                ? 'bg-[var(--studio-elevated)] text-white font-semibold'
                : 'text-[var(--studio-ink-muted)] hover:text-white'
            }`}
          >
            Interval Cuts
          </button>
        </div>

        {cutMode === 'bpm' ? (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[10.5px]">
              <span className="text-[var(--studio-ink-muted)]">Tempo Grid (4-Beat Bars)</span>
              <span className="font-mono tabular-nums text-[#4da6ff]">{bpm} BPM</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[90, 120, 128, 140].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setBpm(v)}
                  className={`py-1 rounded-md border text-[10px] font-mono tabular-nums ${
                    bpm === v
                      ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                      : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[10.5px]">
              <span className="text-[var(--studio-ink-muted)]">Highlight Segment Length</span>
              <span className="font-mono tabular-nums text-[#4da6ff]">Every {intervalSec}s</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[2, 3, 4, 6].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setIntervalSec(v)}
                  className={`py-1 rounded-md border text-[10px] font-mono tabular-nums ${
                    intervalSec === v
                      ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                      : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                  }`}
                >
                  {v}s
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          data-testid="smart-cut-apply-btn"
          disabled={!hasMedia}
          onClick={() => onRunSmartCut(cutMode, cutMode === 'bpm' ? bpm : intervalSec, 4)}
          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[var(--studio-accent)] hover:bg-[#3b91f5] text-white text-[11px] font-semibold disabled:opacity-35"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {cutMode === 'bpm'
              ? `Auto-Split on ${bpm} BPM Beats`
              : `Auto-Split Every ${intervalSec}s`}
          </span>
        </button>
      </section>

      {/* 1-Click Auto-Montage Pacing Styles */}
      <section className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
        <div className="inline-flex items-center gap-1.5">
          <Clapperboard className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
          <h4 className="text-[11px] font-semibold text-[var(--studio-ink-secondary)]">
            1-Click Auto-Montage Styles
          </h4>
        </div>

        <div className="space-y-1.5">
          {AUTO_MONTAGE_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              data-testid={`auto-montage-${style.id}`}
              disabled={!hasMedia}
              onClick={() => onApplyAutoMontage(style.id)}
              className="w-full p-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-left transition-colors disabled:opacity-35"
            >
              <div className="text-[11px] font-semibold text-[var(--studio-ink)]">
                {style.label}
              </div>
              <div className="text-[9.5px] text-[var(--studio-ink-muted)] mt-0.5 leading-snug">
                {style.subtitle}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Clean Quick Sequence Polish */}
      <section className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
        <div className="inline-flex items-center gap-1.5">
          <Wand2 className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
          <h4 className="text-[11px] font-semibold text-[var(--studio-ink-secondary)]">
            Quick Sequence Polish
          </h4>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={!hasMedia}
            onClick={() => onQuickAction('normalize-audio')}
            className="py-1.5 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink)] disabled:opacity-35"
          >
            Normalize All Audio
          </button>
          <button
            type="button"
            disabled={!hasMedia}
            onClick={() => onQuickAction('crossfade-all')}
            className="py-1.5 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink)] disabled:opacity-35"
          >
            Crossfade All Cuts
          </button>
          <button
            type="button"
            disabled={!hasMedia}
            onClick={() => onQuickAction('fade-all')}
            className="py-1.5 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink)] disabled:opacity-35"
          >
            Fade Intro &amp; Outro
          </button>
          <button
            type="button"
            disabled={!hasMedia}
            onClick={() => onQuickAction('reverse-clip')}
            className="py-1.5 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink)] disabled:opacity-35"
          >
            Reverse Clip
          </button>
        </div>
      </section>

      {/* Auto-Chapter Markers & Timestamp List */}
      {onGenerateAutoChapters && (
        <section
          data-testid="video-auto-chapters-section"
          className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
              <h4 className="text-[11px] font-semibold text-[var(--studio-ink-secondary)]">
                Auto-Chapter Markers
              </h4>
            </div>
            <span className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
              {markerCount} marker{markerCount === 1 ? '' : 's'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="video-auto-chapters-15s"
              disabled={!hasMedia}
              onClick={() => onGenerateAutoChapters(15)}
              className="py-1.5 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink)] disabled:opacity-35"
            >
              Mark Every 15s
            </button>
            <button
              type="button"
              data-testid="video-auto-chapters-30s"
              disabled={!hasMedia}
              onClick={() => onGenerateAutoChapters(30)}
              className="py-1.5 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink)] disabled:opacity-35"
            >
              Mark Every 30s
            </button>
          </div>
          {onCopyChapterTimestamps && (
            <button
              type="button"
              data-testid="video-copy-chapters-btn"
              disabled={markerCount === 0}
              onClick={onCopyChapterTimestamps}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-35"
            >
              <Copy className="w-3 h-3" aria-hidden="true" />
              <span>Copy Chapter Timestamps</span>
            </button>
          )}
        </section>
      )}
    </div>
  );
}


import { useState } from 'react';
import { Scissors } from 'lucide-react';
import type { VisualizerConfig } from '../../types';
import {
  DEFAULT_AUDIO_TRIM,
  MIN_AUDIO_TRIM_SECONDS,
  updateAudioTrimEnd,
  updateAudioTrimStart,
} from '../../utils/audioTrim';
import { formatTimecode } from '../../utils/lyrics';
import { FrequencyBarGraph } from '../FrequencyBarGraph';

export interface ResolvedAudioTrimView {
  startSec: number;
  endSec: number;
  trimmedDuration: number;
  isTrimmed: boolean;
}

export interface AudioTrimSectionProps {
  audioTrim: VisualizerConfig['audioTrim'];
  resolvedTrim: ResolvedAudioTrimView;
  trimStartPct: number;
  trimEndPct: number;
  duration: number;
  fullTrackPeaks: number[];
  isPlaying: boolean;
  palettePrimary: string;
  paletteSecondary: string;
  subscribeFrequencyData: (
    listener: (frequencyData: Uint8Array, sampleRate: number, isPlaying: boolean) => void
  ) => () => void;
  onUpdateConfig: (patch: Partial<VisualizerConfig>) => void;
}

export function AudioTrimSection({
  audioTrim,
  resolvedTrim,
  trimStartPct,
  trimEndPct,
  duration,
  fullTrackPeaks,
  isPlaying,
  palettePrimary,
  paletteSecondary,
  subscribeFrequencyData,
  onUpdateConfig,
}: AudioTrimSectionProps) {
  const [trimStartDraft, setTrimStartDraft] = useState<string | null>(null);
  const [trimEndDraft, setTrimEndDraft] = useState<string | null>(null);

  return (
    <div
      data-testid="audio-trim-panel"
      className="pt-2.5 border-t border-[rgba(234,241,255,0.08)] space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-neutral-200 whitespace-nowrap">
          <Scissors className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>Audio Trim</span>
        </span>
        <div className="flex items-center gap-2 min-w-0">
          <span
            data-testid="trim-range-readout"
            className="font-mono tabular-nums text-[11px] text-[#a0a5b4] truncate"
          >
            {formatTimecode(resolvedTrim.startSec)} – {formatTimecode(resolvedTrim.endSec)} (
            {resolvedTrim.trimmedDuration.toFixed(1)}s)
          </span>
          {resolvedTrim.isTrimmed && (
            <button
              type="button"
              data-testid="trim-reset-btn"
              onClick={() => onUpdateConfig({ audioTrim: DEFAULT_AUDIO_TRIM })}
              className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] transition-colors whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Full-track waveform trim preview */}
      <div
        aria-hidden="true"
        className="relative h-8 flex items-center gap-[1.5px] px-1 rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] overflow-hidden"
      >
        {fullTrackPeaks.map((peak, idx) => {
          const pct = (idx / Math.max(1, fullTrackPeaks.length)) * 100;
          const inside = pct >= trimStartPct && pct <= trimEndPct;
          return (
            <div
              key={idx}
              className="flex-1 rounded-full transition-colors"
              style={{
                height: `${Math.round(peak * 80)}%`,
                backgroundColor: inside ? '#00D8FF' : 'rgba(234,241,255,0.14)',
              }}
            />
          );
        })}
        <div
          className="absolute top-0 bottom-0 bg-[var(--studio-accent)]/10 border-x border-[var(--studio-accent)]/50 pointer-events-none"
          style={{
            left: `${trimStartPct}%`,
            width: `${Math.max(0, trimEndPct - trimStartPct)}%`,
          }}
        />
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[var(--studio-accent)] pointer-events-none"
          style={{ left: `${trimStartPct}%` }}
        />
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#e273ee] pointer-events-none"
          style={{ left: `${Math.min(99.5, trimEndPct)}%` }}
        />
      </div>

      {/* Real-time audio input frequency bar graph (RTA) */}
      <FrequencyBarGraph
        isPlaying={isPlaying}
        primaryColor={palettePrimary}
        secondaryColor={paletteSecondary}
        subscribeFrequencyData={subscribeFrequencyData}
      />

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <label
            htmlFor="trim-start-input"
            className="w-10 text-[11px] text-[#a0a5b4] shrink-0"
          >
            Start
          </label>
          <input
            id="trim-start-slider"
            data-testid="trim-start-slider"
            type="range"
            aria-label="Trim start time in seconds"
            min={0}
            max={Math.max(0, Number((resolvedTrim.endSec - MIN_AUDIO_TRIM_SECONDS).toFixed(1)))}
            step={0.1}
            disabled={duration <= MIN_AUDIO_TRIM_SECONDS}
            value={resolvedTrim.startSec}
            onChange={(e) =>
              onUpdateConfig({
                audioTrim: updateAudioTrimStart(audioTrim, Number(e.target.value), duration),
              })
            }
            className="flex-1 min-w-0 studio-slider"
          />
          <input
            id="trim-start-input"
            data-testid="trim-start-input"
            type="number"
            aria-label="Trim start seconds"
            min={0}
            max={Math.max(0, Number((resolvedTrim.endSec - MIN_AUDIO_TRIM_SECONDS).toFixed(1)))}
            step={0.1}
            disabled={duration <= MIN_AUDIO_TRIM_SECONDS}
            value={trimStartDraft ?? resolvedTrim.startSec.toFixed(1)}
            onFocus={() => setTrimStartDraft(resolvedTrim.startSec.toFixed(1))}
            onChange={(e) => {
              const raw = e.target.value;
              setTrimStartDraft(raw);
              const parsed = Number(raw);
              if (Number.isFinite(parsed) && raw.trim() !== '') {
                onUpdateConfig({
                  audioTrim: updateAudioTrimStart(audioTrim, parsed, duration),
                });
              }
            }}
            onBlur={() => {
              if (trimStartDraft !== null) {
                const parsed = Number(trimStartDraft);
                if (Number.isFinite(parsed) && trimStartDraft.trim() !== '') {
                  onUpdateConfig({
                    audioTrim: updateAudioTrimStart(audioTrim, parsed, duration),
                  });
                }
                setTrimStartDraft(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            className="w-14 px-1.5 py-1 text-[11px] font-mono tabular-nums text-center bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[var(--studio-accent)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="trim-end-input"
            className="w-10 text-[11px] text-[#a0a5b4] shrink-0"
          >
            End
          </label>
          <input
            id="trim-end-slider"
            data-testid="trim-end-slider"
            type="range"
            aria-label="Trim end time in seconds"
            min={Math.min(
              duration,
              Number((resolvedTrim.startSec + MIN_AUDIO_TRIM_SECONDS).toFixed(1))
            )}
            max={Math.max(MIN_AUDIO_TRIM_SECONDS, Number(duration.toFixed(1)))}
            step={0.1}
            disabled={duration <= MIN_AUDIO_TRIM_SECONDS}
            value={resolvedTrim.endSec}
            onChange={(e) =>
              onUpdateConfig({
                audioTrim: updateAudioTrimEnd(audioTrim, Number(e.target.value), duration),
              })
            }
            className="flex-1 min-w-0 studio-slider"
          />
          <input
            id="trim-end-input"
            data-testid="trim-end-input"
            type="number"
            aria-label="Trim end seconds"
            min={Math.min(
              duration,
              Number((resolvedTrim.startSec + MIN_AUDIO_TRIM_SECONDS).toFixed(1))
            )}
            max={Math.max(MIN_AUDIO_TRIM_SECONDS, Number(duration.toFixed(1)))}
            step={0.1}
            disabled={duration <= MIN_AUDIO_TRIM_SECONDS}
            value={trimEndDraft ?? resolvedTrim.endSec.toFixed(1)}
            onFocus={() => setTrimEndDraft(resolvedTrim.endSec.toFixed(1))}
            onChange={(e) => {
              const raw = e.target.value;
              setTrimEndDraft(raw);
              const parsed = Number(raw);
              if (Number.isFinite(parsed) && raw.trim() !== '') {
                onUpdateConfig({
                  audioTrim: updateAudioTrimEnd(audioTrim, parsed, duration),
                });
              }
            }}
            onBlur={() => {
              if (trimEndDraft !== null) {
                const parsed = Number(trimEndDraft);
                if (Number.isFinite(parsed) && trimEndDraft.trim() !== '') {
                  onUpdateConfig({
                    audioTrim: updateAudioTrimEnd(audioTrim, parsed, duration),
                  });
                }
                setTrimEndDraft(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            className="w-14 px-1.5 py-1 text-[11px] font-mono tabular-nums text-center bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[var(--studio-accent)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
        </div>
      </div>
    </div>
  );
}

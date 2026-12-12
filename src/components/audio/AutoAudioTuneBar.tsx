import { useState } from 'react';
import { CheckCircle2, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import type { AudioMasterConfig } from '../../types';
import type { DecodedAudioData } from '../../utils/bpmAnalyzer';
import {
  AUTO_TUNE_DISTRIBUTION_PROFILES,
  analyzeAudioPcmForAutoTune,
  computeAutoTuneForTrack,
  getAutoTuneProfile,
  type AutoTuneProfileId,
  type AutoTuneTrackResult,
} from '../../utils/autoAudioTune';
import { DEFAULT_AUDIO_MASTER } from '../../utils/audioMaster';

export interface AutoAudioTuneBarProps {
  hasAudio: boolean;
  decodedAudio?: DecodedAudioData | null;
  onApplyAutoTune: (patch: Partial<AudioMasterConfig>, result: AutoTuneTrackResult) => void;
  onResetMaster?: () => void;
}

export function AutoAudioTuneBar({
  hasAudio,
  decodedAudio,
  onApplyAutoTune,
  onResetMaster,
}: AutoAudioTuneBarProps) {
  const [profileId, setProfileId] = useState<AutoTuneProfileId>('distrokid-universal');
  const [lastResult, setLastResult] = useState<AutoTuneTrackResult | null>(null);

  const selectedProfile = getAutoTuneProfile(profileId);

  const handleRunAutoTune = () => {
    const samples =
      decodedAudio && decodedAudio.channelData.length > 0
        ? decodedAudio.channelData
        : new Float32Array(0);
    const sampleRate = decodedAudio?.sampleRate ?? 44100;
    const analysis = analyzeAudioPcmForAutoTune(samples, sampleRate);
    const result = computeAutoTuneForTrack(analysis, profileId);
    setLastResult(result);
    onApplyAutoTune(result.audioMasterPatch, result);
  };

  return (
    <section
      data-testid="audio-single-autotune-bar"
      aria-label="1-Click Auto Audio Tune for streaming distribution"
      className="rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-accent)]/35 p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <Wand2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-[var(--studio-ink)]">
              Auto Audio Tune — Release Optimizer
            </span>
            <span className="hidden md:inline text-[10.5px] text-[var(--studio-ink-muted)] font-mono tabular-nums">
              {selectedProfile.targetLufs.toFixed(1)} LUFS · {selectedProfile.truePeakDbtp.toFixed(1)} dBTP · {selectedProfile.sampleRateHz / 1000} kHz / {selectedProfile.bitDepth}-bit
            </span>
          </div>
          <p className="text-[11px] text-[var(--studio-ink-muted)]">
            Analyzes this track&apos;s loudness, peaks, rumble, and tonal balance for {selectedProfile.platformsLabel}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label htmlFor="single-autotune-profile" className="sr-only">
            Distribution release target
          </label>
          <select
            id="single-autotune-profile"
            data-testid="audio-single-autotune-profile"
            value={profileId}
            onChange={(e) => setProfileId(e.target.value as AutoTuneProfileId)}
            className="px-2.5 py-1.5 rounded-[4px] text-[11px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
          >
            {AUTO_TUNE_DISTRIBUTION_PROFILES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.targetLufs} LUFS)
              </option>
            ))}
          </select>

          <button
            type="button"
            data-testid="audio-single-autotune-btn"
            onClick={handleRunAutoTune}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-[11px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{hasAudio ? '1-Click Auto-Tune Song' : 'Load DistroKid Target Chain'}</span>
          </button>

          {lastResult && onResetMaster && (
            <button
              type="button"
              data-testid="audio-single-autotune-reset"
              onClick={() => {
                setLastResult(null);
                onResetMaster();
              }}
              aria-label="Reset mastering sliders to flat default"
              title="Reset to flat default"
              className="p-1.5 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {lastResult && (
        <div
          data-testid="audio-single-autotune-result"
          className="pt-2 border-t border-[var(--studio-border)] flex flex-wrap items-center justify-between gap-2 text-[11px]"
        >
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[var(--studio-ink-secondary)]">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Release Score {lastResult.scoreBefore} → {lastResult.scoreAfter}/100
              </span>
            </span>
            <span className="text-[var(--studio-ink-muted)]" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[var(--studio-ink)]">
              EQ {lastResult.trackAudioEdit.bassDb >= 0 ? '+' : ''}
              {lastResult.trackAudioEdit.bassDb} / {lastResult.trackAudioEdit.midDb >= 0 ? '+' : ''}
              {lastResult.trackAudioEdit.midDb} / {lastResult.trackAudioEdit.trebleDb >= 0 ? '+' : ''}
              {lastResult.trackAudioEdit.trebleDb} dB
            </span>
            <span className="text-[var(--studio-ink-muted)]" aria-hidden="true">·</span>
            <span className="text-[var(--studio-ink-muted)]">
              {lastResult.adjustmentsSummary.slice(0, 3).join(' · ')}
            </span>
          </div>
          <span className="font-mono tabular-nums text-[10.5px] text-emerald-400 whitespace-nowrap">
            Ready for DistroKid · Apple · Spotify · YouTube
          </span>
        </div>
      )}
    </section>
  );
}

export { DEFAULT_AUDIO_MASTER };

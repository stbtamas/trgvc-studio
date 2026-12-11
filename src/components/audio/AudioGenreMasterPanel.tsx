import React from 'react';
import { Disc3, Radio, RotateCcw, CheckCircle2, AlertTriangle, TrendingUp } from 'lucide-react';
import type { AudioMasterConfig } from '../../types';
import {
  AUDIO_GENRE_MASTER_PRESETS,
  computeStreamingLoudnessTargets,
  type AudioGenrePresetId,
} from '../../utils/studioCrossSuitePro';

interface AudioGenreMasterPanelProps {
  audioMaster: AudioMasterConfig;
  activeGenreId: AudioGenrePresetId | null;
  onApplyGenre: (presetId: AudioGenrePresetId) => void;
  onResetTransparent: () => void;
}

export const AudioGenreMasterPanel: React.FC<AudioGenreMasterPanelProps> = ({
  audioMaster,
  activeGenreId,
  onApplyGenre,
  onResetTransparent,
}) => {
  const { estimatedLufs, platforms } = computeStreamingLoudnessTargets(audioMaster);

  return (
    <div data-testid="audio-genre-master-panel" className="space-y-4">
      {/* 1. Studio Genre Mastering Chains */}
      <section className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[var(--studio-ink)]">
              Studio Genre Mastering Chains
            </h2>
            <span className="text-[10.5px] text-[var(--studio-ink-muted)]">
              8 One-Click Mastering Profiles
            </span>
          </div>
          <button
            type="button"
            data-testid="audio-genre-reset-btn"
            onClick={onResetTransparent}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Neutral Master</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
          {AUDIO_GENRE_MASTER_PRESETS.map((preset) => {
            const active = activeGenreId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`audio-genre-preset-${preset.id}`}
                onClick={() => onApplyGenre(preset.id)}
                className={`text-left p-3 rounded-[5px] border transition-colors flex flex-col justify-between gap-2 ${
                  active
                    ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                    : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[var(--studio-ink)] truncate">
                      {preset.label}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--studio-accent-strong)] shrink-0">
                      {preset.targetLufsLabel}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-[var(--studio-ink-muted)] leading-snug">
                    {preset.tagline}
                  </p>
                </div>

                <div className="flex items-center justify-between text-[9.5px] font-mono text-[var(--studio-ink-muted)] pt-1.5 border-t border-[var(--studio-border)]/70">
                  <span>
                    EQ {preset.patch.bassDb && preset.patch.bassDb > 0 ? `+${preset.patch.bassDb}` : preset.patch.bassDb ?? 0} /{' '}
                    {preset.patch.midDb && preset.patch.midDb > 0 ? `+${preset.patch.midDb}` : preset.patch.midDb ?? 0} /{' '}
                    {preset.patch.trebleDb && preset.patch.trebleDb > 0 ? `+${preset.patch.trebleDb}` : preset.patch.trebleDb ?? 0}
                  </span>
                  <span>W {preset.patch.stereoWidthPct ?? 100}%</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Streaming Loudness Normalization Preview */}
      <section className="rounded-[6px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[var(--studio-ink)]">
              Streaming Loudness Normalization Preview
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 text-[11px] font-mono">
            <span className="text-[var(--studio-ink-muted)]">Est. Master:</span>
            <span
              data-testid="audio-estimated-lufs"
              className="px-2 py-0.5 rounded-[4px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] font-semibold"
            >
              {estimatedLufs} LUFS
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
          {platforms.map((p) => {
            const Icon =
              p.status === 'optimal'
                ? CheckCircle2
                : p.status === 'turned-down'
                  ? AlertTriangle
                  : TrendingUp;
            const toneClass =
              p.status === 'optimal'
                ? 'text-emerald-400'
                : p.status === 'turned-down'
                  ? 'text-amber-400'
                  : 'text-sky-400';

            return (
              <div
                key={p.id}
                data-testid={`audio-platform-check-${p.id}`}
                className="rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border)] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    {p.platform}
                  </span>
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">
                    {p.targetLufs} LUFS
                  </span>
                </div>
                <div className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${toneClass}`}>
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{p.summary}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

import { ShieldCheck, Sparkles } from 'lucide-react';
import type { VisualizerConfig } from '../../types';
import {
  clampGlowBloomIntensity,
  clampMotionBlur,
  clampOuterGlowIntensity,
  formatChromaticAberrationStatus,
  formatGlowBloomPct,
  formatMotionBlurPct,
  formatOuterGlowPct,
  GLOW_BLOOM_LIMITS,
  MOTION_BLUR_LIMITS,
  OUTER_GLOW_LIMITS,
} from '../../utils/visualizerEffects';
import {
  clampIntroFadeSec,
  clampOutroFadeSec,
  CLEAN_STUDIO_LOOK_PATCH,
  INTRO_FADE_LIMITS,
  OUTRO_FADE_LIMITS,
} from '../../utils/visualizerStagePolish';

export interface VisualEffectsSectionProps {
  config: VisualizerConfig;
  onUpdateConfig: (patch: Partial<VisualizerConfig>) => void;
}

export function VisualEffectsSection({
  config,
  onUpdateConfig,
}: VisualEffectsSectionProps) {
  const cleanOpeningGuard = config.cleanOpeningGuard !== false;
  const introFadeSec = clampIntroFadeSec(config.introFadeSec, 0);
  const outroFadeSec = clampOutroFadeSec(config.outroFadeSec, 0);

  return (
    <div className="divide-y divide-[var(--studio-border)]">
      {/* 1. Opening Guard, Smooth Video Fades & 1-Click Clean Studio Look */}
      <div className="pb-3 space-y-2.5" data-testid="opening-guard-panel">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--studio-ink)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
            <span>No Opening Flash Guard</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={cleanOpeningGuard}
            aria-label="Toggle No Opening Flash Guard"
            data-testid="clean-opening-guard-toggle"
            onClick={() => onUpdateConfig({ cleanOpeningGuard: !cleanOpeningGuard })}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)] ${
              cleanOpeningGuard
                ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]/70'
                : 'bg-[var(--studio-elevated)] border-[var(--studio-border-strong)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                cleanOpeningGuard
                  ? 'translate-x-[18px] bg-[var(--studio-accent)]'
                  : 'translate-x-[2px] bg-[var(--studio-ink-muted)]'
              }`}
            />
          </button>
        </div>
        <p className="text-[11px] text-[var(--studio-ink-muted)] leading-snug">
          Prevents sudden beat flashes and bright bloom spikes at the start of playback and exported videos.
        </p>

        {/* Video Intro Fade-In & Outro Fade-Out */}
        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="intro-fade-slider" className="text-[var(--studio-ink-secondary)]">
                Intro Fade-In
              </label>
              <span
                data-testid="intro-fade-readout"
                className="font-mono tabular-nums text-[10.5px] text-[var(--studio-accent-strong)]"
              >
                {introFadeSec > 0 ? `${introFadeSec.toFixed(1)}s` : 'Off'}
              </span>
            </div>
            <input
              id="intro-fade-slider"
              data-testid="intro-fade-slider"
              type="range"
              aria-label="Video intro fade-in duration in seconds"
              min={INTRO_FADE_LIMITS.min}
              max={INTRO_FADE_LIMITS.max}
              step={INTRO_FADE_LIMITS.step}
              value={introFadeSec}
              onChange={(e) => onUpdateConfig({ introFadeSec: clampIntroFadeSec(Number(e.target.value)) })}
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="outro-fade-slider" className="text-[var(--studio-ink-secondary)]">
                Outro Fade-Out
              </label>
              <span
                data-testid="outro-fade-readout"
                className="font-mono tabular-nums text-[10.5px] text-[var(--studio-accent-strong)]"
              >
                {outroFadeSec > 0 ? `${outroFadeSec.toFixed(1)}s` : 'Off'}
              </span>
            </div>
            <input
              id="outro-fade-slider"
              data-testid="outro-fade-slider"
              type="range"
              aria-label="Video outro fade-out duration in seconds"
              min={OUTRO_FADE_LIMITS.min}
              max={OUTRO_FADE_LIMITS.max}
              step={OUTRO_FADE_LIMITS.step}
              value={outroFadeSec}
              onChange={(e) => onUpdateConfig({ outroFadeSec: clampOutroFadeSec(Number(e.target.value)) })}
              className="w-full studio-slider"
            />
          </div>
        </div>

        {/* 1-Click Clean Studio Look (Zero Flash/Glow) */}
        <button
          type="button"
          data-testid="clean-studio-look-btn"
          onClick={() => onUpdateConfig(CLEAN_STUDIO_LOOK_PATCH)}
          className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[4px] border border-[var(--studio-accent)]/45 bg-[var(--studio-accent)]/10 hover:bg-[var(--studio-accent)]/18 text-[11px] font-medium text-[var(--studio-ink)] transition-colors whitespace-nowrap"
        >
          <Sparkles className="w-3 h-3 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
          <span>Apply Clean Look (No Flash / No Bloom)</span>
        </button>
      </div>

      {/* 2. Dynamic Outer Glow Intensity */}
      <div className="py-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <label htmlFor="outer-glow-slider" className="font-medium text-[var(--studio-ink)]">
            Dynamic Outer Glow
          </label>
          <span
            data-testid="outer-glow-readout"
            className="font-mono tabular-nums text-[11px] text-[var(--studio-accent-strong)]"
          >
            {formatOuterGlowPct(config.outerGlowIntensity)}
          </span>
        </div>
        <input
          id="outer-glow-slider"
          data-testid="outer-glow-slider"
          type="range"
          aria-label="Dynamic outer glow intensity"
          min={OUTER_GLOW_LIMITS.min}
          max={OUTER_GLOW_LIMITS.max}
          step={OUTER_GLOW_LIMITS.step}
          value={clampOuterGlowIntensity(config.outerGlowIntensity)}
          onChange={(e) =>
            onUpdateConfig({
              outerGlowIntensity: clampOuterGlowIntensity(Number(e.target.value)),
            })
          }
          className="w-full studio-slider"
        />
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { label: 'Off', value: 0 },
              { label: 'Subtle', value: 0.6 },
              { label: 'Studio', value: 1.0 },
              { label: 'Bloom', value: 1.7 },
            ] as const
          ).map((preset) => {
            const active =
              Math.abs(clampOuterGlowIntensity(config.outerGlowIntensity) - preset.value) < 0.04;
            return (
              <button
                key={preset.label}
                type="button"
                data-testid={`outer-glow-preset-${preset.label.toLowerCase()}`}
                onClick={() => onUpdateConfig({ outerGlowIntensity: preset.value })}
                className={`py-1 px-1.5 rounded-[4px] text-[10px] font-medium border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--studio-accent)]/14 border-[var(--studio-accent)]/60 text-[var(--studio-accent-strong)]'
                    : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Motion Blur Toggle & Trail Intensity */}
      <div className="py-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <label htmlFor="motion-blur-slider" className="font-medium text-[var(--studio-ink)]">
            Motion Blur Trails
          </label>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="motion-blur-readout"
              className={`font-mono tabular-nums text-[11px] ${
                config.motionBlurEnabled && config.motionBlur > 0.001
                  ? 'text-[var(--studio-accent-strong)]'
                  : 'text-[var(--studio-ink-muted)]'
              }`}
            >
              {formatMotionBlurPct(config.motionBlur, config.motionBlurEnabled)}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={config.motionBlurEnabled}
              aria-label="Toggle Motion Blur"
              data-testid="motion-blur-toggle"
              onClick={() => {
                const nextEnabled = !config.motionBlurEnabled;
                onUpdateConfig({
                  motionBlurEnabled: nextEnabled,
                  ...(nextEnabled && config.motionBlur <= 0.001
                    ? { motionBlur: MOTION_BLUR_LIMITS.default }
                    : {}),
                });
              }}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)] ${
                config.motionBlurEnabled
                  ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]/70'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border-strong)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                  config.motionBlurEnabled
                    ? 'translate-x-[18px] bg-[var(--studio-accent)]'
                    : 'translate-x-[2px] bg-[var(--studio-ink-muted)]'
                }`}
              />
            </button>
          </div>
        </div>
        <div
          className={`space-y-2 transition-opacity ${
            config.motionBlurEnabled ? 'opacity-100' : 'opacity-45'
          }`}
        >
          <input
            id="motion-blur-slider"
            data-testid="motion-blur-slider"
            type="range"
            aria-label="Motion Blur intensity"
            min={MOTION_BLUR_LIMITS.min}
            max={MOTION_BLUR_LIMITS.max}
            step={MOTION_BLUR_LIMITS.step}
            value={clampMotionBlur(config.motionBlur)}
            onChange={(e) => {
              const nextVal = clampMotionBlur(Number(e.target.value));
              onUpdateConfig({
                motionBlur: nextVal,
                motionBlurEnabled: nextVal > 0.001,
              });
            }}
            className="w-full studio-slider"
          />
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { label: 'Subtle', value: 0.2 },
                { label: 'Silky', value: 0.4 },
                { label: 'Trails', value: 0.6 },
                { label: 'Dreamy', value: 0.8 },
              ] as const
            ).map((preset) => {
              const active =
                config.motionBlurEnabled &&
                Math.abs(clampMotionBlur(config.motionBlur) - preset.value) < 0.03;
              return (
                <button
                  key={preset.label}
                  type="button"
                  data-testid={`motion-blur-preset-${preset.label.toLowerCase()}`}
                  onClick={() =>
                    onUpdateConfig({
                      motionBlurEnabled: true,
                      motionBlur: preset.value,
                    })
                  }
                  className={`py-1 px-1.5 rounded-[4px] text-[10px] font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--studio-accent)]/14 border-[var(--studio-accent)]/60 text-[var(--studio-accent-strong)]'
                      : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. Glow Bloom Post-Processing Highlight Pass */}
      <div data-testid="glow-bloom-card" className="py-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <label htmlFor="glow-bloom-slider" className="font-medium text-[var(--studio-ink)]">
            Highlight Glow Bloom
          </label>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="glow-bloom-readout"
              className={`font-mono tabular-nums text-[11px] ${
                config.glowBloomEnabled && config.glowBloomIntensity > 0.001
                  ? 'text-[var(--studio-accent-strong)]'
                  : 'text-[var(--studio-ink-muted)]'
              }`}
            >
              {formatGlowBloomPct(config.glowBloomIntensity, config.glowBloomEnabled)}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={config.glowBloomEnabled}
              aria-label="Toggle Glow Bloom"
              data-testid="glow-bloom-toggle"
              onClick={() => {
                const nextEnabled = !config.glowBloomEnabled;
                onUpdateConfig({
                  glowBloomEnabled: nextEnabled,
                  ...(nextEnabled && config.glowBloomIntensity <= 0.001
                    ? { glowBloomIntensity: GLOW_BLOOM_LIMITS.default }
                    : {}),
                });
              }}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)] ${
                config.glowBloomEnabled
                  ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]/70'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border-strong)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                  config.glowBloomEnabled
                    ? 'translate-x-[18px] bg-[var(--studio-accent)]'
                    : 'translate-x-[2px] bg-[var(--studio-ink-muted)]'
                }`}
              />
            </button>
          </div>
        </div>
        <div
          className={`space-y-2 transition-opacity ${
            config.glowBloomEnabled ? 'opacity-100' : 'opacity-45'
          }`}
        >
          <input
            id="glow-bloom-slider"
            data-testid="glow-bloom-slider"
            type="range"
            aria-label="Glow Bloom intensity"
            min={GLOW_BLOOM_LIMITS.min}
            max={GLOW_BLOOM_LIMITS.max}
            step={GLOW_BLOOM_LIMITS.step}
            value={clampGlowBloomIntensity(config.glowBloomIntensity)}
            onChange={(e) => {
              const nextVal = clampGlowBloomIntensity(Number(e.target.value));
              onUpdateConfig({
                glowBloomIntensity: nextVal,
                glowBloomEnabled: nextVal > 0.001,
              });
            }}
            className="w-full studio-slider"
          />
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { label: 'Subtle', value: 0.35 },
                { label: 'Ethereal', value: 0.6 },
                { label: 'Cinema', value: 0.95 },
                { label: 'Radiant', value: 1.35 },
              ] as const
            ).map((preset) => {
              const active =
                config.glowBloomEnabled &&
                Math.abs(clampGlowBloomIntensity(config.glowBloomIntensity) - preset.value) < 0.03;
              return (
                <button
                  key={preset.label}
                  type="button"
                  data-testid={`glow-bloom-preset-${preset.label.toLowerCase()}`}
                  onClick={() =>
                    onUpdateConfig({
                      glowBloomEnabled: true,
                      glowBloomIntensity: preset.value,
                    })
                  }
                  className={`py-1 px-1.5 rounded-[4px] text-[10px] font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--studio-accent)]/14 border-[var(--studio-accent)]/60 text-[var(--studio-accent-strong)]'
                      : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5. Chromatic Aberration Film Lens Toggle */}
      <div data-testid="chromatic-aberration-card" className="pt-3 space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[var(--studio-ink)]">Chromatic Aberration</span>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="chromatic-aberration-readout"
              className={`font-mono tabular-nums text-[11px] ${
                config.chromaticAberrationEnabled
                  ? 'text-[var(--studio-accent-strong)]'
                  : 'text-[var(--studio-ink-muted)]'
              }`}
            >
              {formatChromaticAberrationStatus(config.chromaticAberrationEnabled)}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={config.chromaticAberrationEnabled}
              aria-label="Toggle Chromatic Aberration"
              data-testid="chromatic-aberration-toggle"
              onClick={() =>
                onUpdateConfig({
                  chromaticAberrationEnabled: !config.chromaticAberrationEnabled,
                })
              }
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)] ${
                config.chromaticAberrationEnabled
                  ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]/70'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border-strong)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                  config.chromaticAberrationEnabled
                    ? 'translate-x-[18px] bg-[var(--studio-accent)]'
                    : 'translate-x-[2px] bg-[var(--studio-ink-muted)]'
                }`}
              />
            </button>
          </div>
        </div>
        <p className="text-[11px] text-[var(--studio-ink-muted)] leading-snug">
          Subtle crimson/cyan optical color fringe for a cinema lens finish.
        </p>
      </div>
    </div>
  );
}

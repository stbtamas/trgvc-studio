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

export interface VisualEffectsSectionProps {
  config: VisualizerConfig;
  onUpdateConfig: (patch: Partial<VisualizerConfig>) => void;
}

export function VisualEffectsSection({
  config,
  onUpdateConfig,
}: VisualEffectsSectionProps) {
  return (
    <div className="space-y-3">
      {/* Dynamic Outer Glow Intensity */}
      <div className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <label htmlFor="outer-glow-slider" className="font-medium text-[#f5f5f8]">
            Dynamic Outer Glow
          </label>
          <span
            data-testid="outer-glow-readout"
            className="font-mono tabular-nums text-[11px] text-[#82e5ff]"
          >
            {formatOuterGlowPct(config.outerGlowIntensity)}
          </span>
        </div>
        <p className="text-[11px] text-[#848ea3] leading-snug">
          Breathing light aura that scales dynamically with beat detection strength.
        </p>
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
        <div className="grid grid-cols-4 gap-1 pt-0.5">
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
                className={`py-1 px-1.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#00d8ff]/12 border-[#00d8ff]/60 text-[#00d8ff]'
                    : 'bg-[#0c1018] border-[rgba(234,241,255,0.09)] text-[#98a1b5] hover:text-[#f5f5f8]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Motion Blur Toggle & Trail Intensity Slider */}
      <div className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <label htmlFor="motion-blur-slider" className="font-medium text-[#f5f5f8]">
            Motion Blur
          </label>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="motion-blur-readout"
              className={`font-mono tabular-nums text-[11px] ${
                config.motionBlurEnabled && config.motionBlur > 0.001
                  ? 'text-[#82e5ff]'
                  : 'text-[#7b8394]'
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
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] ${
                config.motionBlurEnabled
                  ? 'bg-[#00d8ff]/25 border-[#00d8ff]/70'
                  : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                  config.motionBlurEnabled
                    ? 'translate-x-[18px] bg-[#00d8ff]'
                    : 'translate-x-[2px] bg-[#7b8394]'
                }`}
              />
            </button>
          </div>
        </div>
        <p className="text-[11px] text-[#848ea3] leading-snug">
          Draws semi-transparent previous visualizer frames for silky trails while background art and lyrics stay crisp.
        </p>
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
          <div className="grid grid-cols-4 gap-1 pt-0.5">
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
                  className={`py-1 px-1.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#00d8ff]/12 border-[#00d8ff]/60 text-[#00d8ff]'
                      : 'bg-[#0c1018] border-[rgba(234,241,255,0.09)] text-[#98a1b5] hover:text-[#f5f5f8]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Glow Bloom Post-Processing Highlight Pass */}
      <div
        data-testid="glow-bloom-card"
        className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-2"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <label htmlFor="glow-bloom-slider" className="font-medium text-[#f5f5f8]">
            Glow Bloom
          </label>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="glow-bloom-readout"
              className={`font-mono tabular-nums text-[11px] ${
                config.glowBloomEnabled && config.glowBloomIntensity > 0.001
                  ? 'text-[#82e5ff]'
                  : 'text-[#7b8394]'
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
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] ${
                config.glowBloomEnabled
                  ? 'bg-[#00d8ff]/25 border-[#00d8ff]/70'
                  : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                  config.glowBloomEnabled
                    ? 'translate-x-[18px] bg-[#00d8ff]'
                    : 'translate-x-[2px] bg-[#7b8394]'
                }`}
              />
            </button>
          </div>
        </div>
        <p className="text-[11px] text-[#848ea3] leading-snug">
          Applies a soft, high-intensity additive blur to the brightest highlights for an ethereal, polished finish.
        </p>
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
          <div className="grid grid-cols-4 gap-1 pt-0.5">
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
                  className={`py-1 px-1.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#00d8ff]/12 border-[#00d8ff]/60 text-[#00d8ff]'
                      : 'bg-[#0c1018] border-[rgba(234,241,255,0.09)] text-[#98a1b5] hover:text-[#f5f5f8]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Chromatic Aberration Film Lens Toggle */}
      <div
        data-testid="chromatic-aberration-card"
        className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[#f5f5f8]">Chromatic Aberration</span>
          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="chromatic-aberration-readout"
              className={`font-mono tabular-nums text-[11px] ${
                config.chromaticAberrationEnabled ? 'text-[#82e5ff]' : 'text-[#7b8394]'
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
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] ${
                config.chromaticAberrationEnabled
                  ? 'bg-[#00d8ff]/25 border-[#00d8ff]/70'
                  : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                  config.chromaticAberrationEnabled
                    ? 'translate-x-[18px] bg-[#00d8ff]'
                    : 'translate-x-[2px] bg-[#7b8394]'
                }`}
              />
            </button>
          </div>
        </div>
        <p className="text-[11px] text-[#848ea3] leading-snug">
          Applies a subtle crimson/cyan optical color fringe to visualizer frames for a cinema film lens look.
        </p>
      </div>
    </div>
  );
}

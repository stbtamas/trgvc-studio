import type {
  CinemaFxConfig,
  CinemaLetterboxMode,
  CinemaMirrorMode,
  WatermarkPositionId,
} from '../types';
import { normalizeCinemaFx, sanitizeWatermarkText } from '../utils/studioCinemaFx';

interface CinemaFxInspectorSectionProps {
  cinemaFx?: CinemaFxConfig;
  onChange: (next: CinemaFxConfig) => void;
}

const MIRROR_OPTIONS: ReadonlyArray<{ id: CinemaMirrorMode; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'mirror-x', label: 'Mirror X' },
  { id: 'mirror-y', label: 'Mirror Y' },
  { id: 'quad', label: 'Quad' },
];

const LETTERBOX_OPTIONS: ReadonlyArray<{ id: CinemaLetterboxMode; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: '1.85:1', label: '1.85:1' },
  { id: '2.35:1', label: '2.35:1' },
];

const WATERMARK_POSITIONS: ReadonlyArray<{ id: WatermarkPositionId; label: string }> = [
  { id: 'top-left', label: 'Top L' },
  { id: 'top-right', label: 'Top R' },
  { id: 'bottom-left', label: 'Bot L' },
  { id: 'bottom-right', label: 'Bot R' },
];

export function CinemaFxInspectorSection({
  cinemaFx,
  onChange,
}: CinemaFxInspectorSectionProps) {
  const fx = normalizeCinemaFx(cinemaFx);

  const patch = (partial: Partial<CinemaFxConfig>) => {
    onChange(normalizeCinemaFx({ ...fx, ...partial }, fx));
  };

  return (
    <div className="space-y-3.5" data-testid="cinema-fx-controls">
      {/* Optics & Film Texture */}
      <div className="space-y-2.5">
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor="cinema-vignette-slider" className="text-[#cbd3e3]">
              Cinema Vignette
            </label>
            <span className="font-mono tabular-nums text-[var(--studio-accent-strong)]">
              {Math.round(fx.vignette * 100)}%
            </span>
          </div>
          <input
            id="cinema-vignette-slider"
            data-testid="cinema-vignette-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={fx.vignette}
            onChange={(e) => patch({ vignette: Number(e.target.value) })}
            className="w-full accent-[var(--studio-accent)]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor="cinema-particles-slider" className="text-[#cbd3e3]">
              Ambient Starfield &amp; Dust
            </label>
            <span className="font-mono tabular-nums text-[var(--studio-accent-strong)]">
              {Math.round(fx.ambientParticles * 100)}%
            </span>
          </div>
          <input
            id="cinema-particles-slider"
            data-testid="cinema-particles-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={fx.ambientParticles}
            onChange={(e) => patch({ ambientParticles: Number(e.target.value) })}
            className="w-full accent-[var(--studio-accent)]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <label htmlFor="cinema-grain-slider" className="text-[#cbd3e3]">
                35mm Grain
              </label>
              <span className="font-mono tabular-nums text-[#98a1b5]">
                {Math.round((fx.filmGrain / 0.6) * 100)}%
              </span>
            </div>
            <input
              id="cinema-grain-slider"
              data-testid="cinema-grain-slider"
              type="range"
              min={0}
              max={0.6}
              step={0.03}
              value={fx.filmGrain}
              onChange={(e) => patch({ filmGrain: Number(e.target.value) })}
              className="w-full accent-[var(--studio-accent)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <label htmlFor="cinema-scanlines-slider" className="text-[#cbd3e3]">
                Scanlines
              </label>
              <span className="font-mono tabular-nums text-[#98a1b5]">
                {Math.round((fx.scanlines / 0.65) * 100)}%
              </span>
            </div>
            <input
              id="cinema-scanlines-slider"
              data-testid="cinema-scanlines-slider"
              type="range"
              min={0}
              max={0.65}
              step={0.05}
              value={fx.scanlines}
              onChange={(e) => patch({ scanlines: Number(e.target.value) })}
              className="w-full accent-[var(--studio-accent)]"
            />
          </div>
        </div>
      </div>

      {/* Beat Camera Motion */}
      <div className="pt-2.5 border-t border-[rgba(234,241,255,0.08)] grid grid-cols-2 gap-2.5">
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor="cinema-zoom-slider" className="text-[#cbd3e3]">
              Beat Zoom
            </label>
            <span className="font-mono tabular-nums text-[var(--studio-accent-strong)]">
              {Math.round(fx.beatCameraZoom * 100)}%
            </span>
          </div>
          <input
            id="cinema-zoom-slider"
            data-testid="cinema-zoom-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={fx.beatCameraZoom}
            onChange={(e) => patch({ beatCameraZoom: Number(e.target.value) })}
            className="w-full accent-[var(--studio-accent)]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor="cinema-shake-slider" className="text-[#cbd3e3]">
              Beat Shake
            </label>
            <span className="font-mono tabular-nums text-[#e273ee]">
              {Math.round(fx.beatCameraShake * 100)}%
            </span>
          </div>
          <input
            id="cinema-shake-slider"
            data-testid="cinema-shake-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={fx.beatCameraShake}
            onChange={(e) => patch({ beatCameraShake: Number(e.target.value) })}
            className="w-full accent-[#e273ee]"
          />
        </div>
      </div>

      {/* Kaleidoscope / Mirror Symmetry */}
      <div className="pt-2.5 border-t border-[rgba(234,241,255,0.08)] space-y-1.5">
        <span className="block text-[11px] text-[#cbd3e3]">Kaleidoscope &amp; Mirror</span>
        <div className="grid grid-cols-4 gap-1">
          {MIRROR_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`cinema-mirror-${opt.id}`}
              aria-pressed={fx.mirrorMode === opt.id}
              onClick={() => patch({ mirrorMode: opt.id })}
              className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                fx.mirrorMode === opt.id
                  ? 'bg-[var(--studio-accent)]/14 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/45'
                  : 'bg-[var(--studio-bg)] text-[#a0a5b4] border-[rgba(234,241,255,0.1)] hover:text-[#f5f5f8]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Real-Time Color Grading */}
      <div className="pt-2.5 border-t border-[rgba(234,241,255,0.08)] grid grid-cols-2 gap-2.5">
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor="cinema-hue-slider" className="text-[#cbd3e3]">
              Hue Shift
            </label>
            <span className="font-mono tabular-nums text-[#98a1b5]">
              {fx.hueShiftDeg > 0 ? `+${fx.hueShiftDeg}°` : `${fx.hueShiftDeg}°`}
            </span>
          </div>
          <input
            id="cinema-hue-slider"
            data-testid="cinema-hue-slider"
            type="range"
            min={-180}
            max={180}
            step={5}
            value={fx.hueShiftDeg}
            onChange={(e) => patch({ hueShiftDeg: Number(e.target.value) })}
            className="w-full accent-[var(--studio-accent)]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor="cinema-sat-slider" className="text-[#cbd3e3]">
              Saturation
            </label>
            <span className="font-mono tabular-nums text-[#98a1b5]">{fx.saturationPct}%</span>
          </div>
          <input
            id="cinema-sat-slider"
            data-testid="cinema-sat-slider"
            type="range"
            min={40}
            max={180}
            step={5}
            value={fx.saturationPct}
            onChange={(e) => patch({ saturationPct: Number(e.target.value) })}
            className="w-full accent-[var(--studio-accent)]"
          />
        </div>
      </div>

      {/* Cinema Letterbox Framing */}
      <div className="pt-2.5 border-t border-[rgba(234,241,255,0.08)] space-y-1.5">
        <span className="block text-[11px] text-[#cbd3e3]">Cinema Letterbox Bars</span>
        <div className="grid grid-cols-3 gap-1">
          {LETTERBOX_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`cinema-letterbox-${opt.id}`}
              aria-pressed={fx.letterbox === opt.id}
              onClick={() => patch({ letterbox: opt.id })}
              className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
                fx.letterbox === opt.id
                  ? 'bg-[var(--studio-accent)]/14 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/45'
                  : 'bg-[var(--studio-bg)] text-[#a0a5b4] border-[rgba(234,241,255,0.1)] hover:text-[#f5f5f8]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stage Watermark / Channel Tag */}
      <div className="pt-2.5 border-t border-[rgba(234,241,255,0.08)] space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor="cinema-watermark-input" className="text-[#cbd3e3]">
            Stage Watermark / Channel Tag
          </label>
          <span className="font-mono tabular-nums text-[#8d96aa]">
            {Math.round(fx.watermarkOpacity * 100)}%
          </span>
        </div>
        <input
          id="cinema-watermark-input"
          data-testid="cinema-watermark-input"
          type="text"
          maxLength={42}
          value={fx.watermarkText}
          onChange={(e) => patch({ watermarkText: sanitizeWatermarkText(e.target.value) })}
          placeholder="e.g. @TRGVC · STUDIO"
          className="w-full px-2.5 py-1.5 rounded bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] text-xs text-[#f5f5f8] placeholder-[#687185] focus:outline-none focus:border-[var(--studio-accent)]"
        />
        {fx.watermarkText.length > 0 && (
          <div className="space-y-2">
            <input
              aria-label="Watermark opacity"
              type="range"
              min={0.1}
              max={0.85}
              step={0.05}
              value={fx.watermarkOpacity}
              onChange={(e) => patch({ watermarkOpacity: Number(e.target.value) })}
              className="w-full accent-[var(--studio-accent)]"
            />
            <div className="grid grid-cols-4 gap-1">
              {WATERMARK_POSITIONS.map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  aria-pressed={fx.watermarkPosition === pos.id}
                  onClick={() => patch({ watermarkPosition: pos.id })}
                  className={`px-1.5 py-1 rounded text-[10px] font-mono border transition-colors ${
                    fx.watermarkPosition === pos.id
                      ? 'bg-[var(--studio-accent)]/14 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/45'
                      : 'bg-[var(--studio-bg)] text-[#a0a5b4] border-[rgba(234,241,255,0.1)] hover:text-[#f5f5f8]'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

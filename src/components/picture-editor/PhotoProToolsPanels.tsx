import { useState } from 'react';
import {
  Aperture,
  Droplet,
  Focus,
  Frame,
  Palette,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import type {
  PhotoDevelopSettings,
  PhotoFrameStyleId,
  TrgvcWatermarkPosition,
} from '../../utils/photoEditorEngine';
import {
  buildCurve5Lut,
  createDefaultPhotoCustomCurves,
  createDefaultPhotoHslMixer,
  DEFAULT_CURVE_5_POINTS,
  PHOTO_HSL_BANDS,
  type PhotoColorSplashSettings,
  type PhotoCurve5Points,
  type PhotoCurveChannelId,
  type PhotoCustomCurvesState,
  type PhotoHslBandId,
  type PhotoHslMixerState,
  type PhotoLensGeometrySettings,
  type PhotoTiltShiftSettings,
} from '../../utils/photoProTools';

interface PhotoHslMixerPanelProps {
  hsl: PhotoHslMixerState;
  onChangeHsl: (next: PhotoHslMixerState, label?: string) => void;
}

export function PhotoHslMixerPanel({ hsl, onChangeHsl }: PhotoHslMixerPanelProps) {
  const [activeBand, setActiveBand] = useState<PhotoHslBandId>('red');
  const bandMeta = PHOTO_HSL_BANDS.find((b) => b.id === activeBand) ?? PHOTO_HSL_BANDS[0];
  const current = hsl[activeBand] ?? { hue: 0, sat: 0, lum: 0 };

  const updateBand = (patch: Partial<{ hue: number; sat: number; lum: number }>) => {
    onChangeHsl(
      {
        ...hsl,
        [activeBand]: { ...current, ...patch },
      },
      `HSL ${bandMeta.label}`
    );
  };

  return (
    <div
      data-testid="photo-pro-hsl-panel"
      className="pt-3 border-t border-[var(--studio-border)] space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
            8-Band HSL Color Mixer
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onChangeHsl(createDefaultPhotoHslMixer(), 'Reset HSL Mixer')}
          className="inline-flex items-center gap-1 text-[10px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {/* 8 Color Band Swatches */}
      <div className="grid grid-cols-8 gap-1">
        {PHOTO_HSL_BANDS.map((band) => {
          const adj = hsl[band.id];
          const modified = adj && (adj.hue !== 0 || adj.sat !== 0 || adj.lum !== 0);
          const selected = activeBand === band.id;
          return (
            <button
              key={band.id}
              type="button"
              data-testid={`photo-hsl-band-${band.id}`}
              onClick={() => setActiveBand(band.id)}
              title={band.label}
              aria-label={`Select ${band.label} HSL band`}
              aria-pressed={selected}
              className={`relative h-7 rounded-[4px] border flex items-center justify-center transition-colors ${
                selected
                  ? 'border-white bg-[var(--studio-elevated)]'
                  : 'border-[var(--studio-border)] bg-[var(--studio-bg)] hover:border-[var(--studio-border-strong)]'
              }`}
            >
              <span
                className="w-3.5 h-3.5 rounded-full"
                style={{ backgroundColor: band.swatchHex }}
              />
              {modified && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0.5 right-0.5 w-1 h-1 rounded-full bg-white"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2 text-[10.5px]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--studio-ink)]">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: bandMeta.swatchHex }}
            />
            <span>{bandMeta.label} Band</span>
          </span>
          <button
            type="button"
            onClick={() => updateBand({ hue: 0, sat: 0, lum: 0 })}
            className="text-[10px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
          >
            Zero {bandMeta.label}
          </button>
        </div>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[var(--studio-ink-muted)]">
            <span>Hue Shift</span>
            <span className="font-mono text-[var(--studio-ink)]">
              {current.hue > 0 ? `+${current.hue}°` : `${current.hue}°`}
            </span>
          </div>
          <input
            type="range"
            min={-60}
            max={60}
            step={1}
            value={current.hue}
            onChange={(e) => updateBand({ hue: Number(e.target.value) })}
            className="w-full accent-[var(--studio-accent)]"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[var(--studio-ink-muted)]">
            <span>Saturation</span>
            <span className="font-mono text-[var(--studio-ink)]">
              {current.sat > 0 ? `+${current.sat}` : current.sat}
            </span>
          </div>
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={current.sat}
            onChange={(e) => updateBand({ sat: Number(e.target.value) })}
            className="w-full accent-[var(--studio-accent)]"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[var(--studio-ink-muted)]">
            <span>Luminance</span>
            <span className="font-mono text-[var(--studio-ink)]">
              {current.lum > 0 ? `+${current.lum}` : current.lum}
            </span>
          </div>
          <input
            type="range"
            min={-100}
            max={100}
            step={1}
            value={current.lum}
            onChange={(e) => updateBand({ lum: Number(e.target.value) })}
            className="w-full accent-[var(--studio-accent)]"
          />
        </label>
      </div>
    </div>
  );
}

interface PhotoToneCurveEditorProps {
  curves: PhotoCustomCurvesState;
  onChangeCurves: (next: PhotoCustomCurvesState, label?: string) => void;
}

const CURVE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  rgb: PhotoCurve5Points;
}> = [
  { id: 'linear', label: 'Linear', rgb: [0, 64, 128, 192, 255] },
  { id: 'matte', label: 'Matte Lift', rgb: [24, 70, 128, 190, 244] },
  { id: 's-curve', label: 'Punch S', rgb: [0, 48, 128, 210, 255] },
  { id: 'film-fade', label: 'Film Fade', rgb: [18, 62, 134, 200, 240] },
];

export function PhotoToneCurveEditor({ curves, onChangeCurves }: PhotoToneCurveEditorProps) {
  const [channel, setChannel] = useState<PhotoCurveChannelId>('rgb');
  const activePts = curves[channel];
  const lut = buildCurve5Lut(activePts);

  const strokeColor =
    channel === 'red'
      ? '#ef4444'
      : channel === 'green'
        ? '#22c55e'
        : channel === 'blue'
          ? '#3b82f6'
          : '#f8fafc';

  const polylinePts = Array.from({ length: 64 }, (_, i) => {
    const xVal = Math.round((i / 63) * 255);
    const yVal = lut[xVal];
    const svgX = (xVal / 255) * 200;
    const svgY = 120 - (yVal / 255) * 120;
    return `${svgX.toFixed(1)},${svgY.toFixed(1)}`;
  }).join(' ');

  const pointLabels = ['Blacks', 'Shadows', 'Midtones', 'Highlights', 'Whites'] as const;

  const updatePoint = (index: number, nextVal: number) => {
    const copy = [...activePts] as PhotoCurve5Points;
    copy[index] = Math.max(0, Math.min(255, Math.round(nextVal)));
    onChangeCurves({ ...curves, [channel]: copy }, `Tone Curve (${channel.toUpperCase()})`);
  };

  return (
    <div
      data-testid="photo-pro-curves-panel"
      className="pt-3 border-t border-[var(--studio-border)] space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
            5-Point RGB Tone Curve
          </h3>
        </div>
        <button
          type="button"
          onClick={() => onChangeCurves(createDefaultPhotoCustomCurves(), 'Reset Tone Curves')}
          className="inline-flex items-center gap-1 text-[10px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {/* Channel Switcher */}
      <div className="grid grid-cols-4 gap-1">
        {(
          [
            { id: 'rgb', label: 'RGB' },
            { id: 'red', label: 'Red' },
            { id: 'green', label: 'Green' },
            { id: 'blue', label: 'Blue' },
          ] as const
        ).map((ch) => (
          <button
            key={ch.id}
            type="button"
            data-testid={`photo-curve-channel-${ch.id}`}
            onClick={() => setChannel(ch.id)}
            className={`py-1 text-[10.5px] font-semibold rounded-[3px] border transition-colors ${
              channel === ch.id
                ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
            }`}
          >
            {ch.label}
          </button>
        ))}
      </div>

      {/* Live SVG Spline Preview */}
      <div className="rounded-[4px] bg-[#090b10] border border-[var(--studio-border)] p-1.5">
        <svg viewBox="0 0 200 120" className="w-full h-24" aria-label="Tone curve preview">
          <line x1="0" y1="120" x2="200" y2="0" stroke="rgba(255,255,255,0.14)" strokeDasharray="3 3" />
          <line x1="50" y1="0" x2="50" y2="120" stroke="rgba(255,255,255,0.06)" />
          <line x1="100" y1="0" x2="100" y2="120" stroke="rgba(255,255,255,0.08)" />
          <line x1="150" y1="0" x2="150" y2="120" stroke="rgba(255,255,255,0.06)" />
          <line x1="0" y1="30" x2="200" y2="30" stroke="rgba(255,255,255,0.06)" />
          <line x1="0" y1="60" x2="200" y2="60" stroke="rgba(255,255,255,0.08)" />
          <line x1="0" y1="90" x2="200" y2="90" stroke="rgba(255,255,255,0.06)" />
          <polyline fill="none" stroke={strokeColor} strokeWidth="2" points={polylinePts} />
          {[0, 64, 128, 192, 255].map((xVal, idx) => (
            <circle
              key={xVal}
              cx={(xVal / 255) * 200}
              cy={120 - (activePts[idx] / 255) * 120}
              r="3.2"
              fill={strokeColor}
              stroke="#090b10"
              strokeWidth="1.2"
            />
          ))}
        </svg>
      </div>

      {/* Curve Presets */}
      <div className="grid grid-cols-4 gap-1">
        {CURVE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() =>
              onChangeCurves(
                { ...curves, [channel]: [...preset.rgb] as PhotoCurve5Points },
                `Curve: ${preset.label}`
              )
            }
            className="px-1.5 py-1 text-[10px] rounded-[3px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] truncate"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* 5 Control Point Sliders */}
      <div className="space-y-1.5 text-[10.5px]">
        {pointLabels.map((lbl, idx) => (
          <label key={lbl} className="block space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>{lbl}</span>
              <span className="font-mono text-[var(--studio-ink)]">
                {activePts[idx]} (def {DEFAULT_CURVE_5_POINTS[idx]})
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={255}
              step={1}
              value={activePts[idx]}
              onChange={(e) => updatePoint(idx, Number(e.target.value))}
              className="w-full accent-[var(--studio-accent)]"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

interface PhotoCreativeGeometryPanelProps {
  colorSplash: PhotoColorSplashSettings;
  onChangeColorSplash: (next: PhotoColorSplashSettings, label?: string) => void;
  tiltShift: PhotoTiltShiftSettings;
  onChangeTiltShift: (next: PhotoTiltShiftSettings, label?: string) => void;
  lens: PhotoLensGeometrySettings;
  onChangeLens: (next: PhotoLensGeometrySettings, label?: string) => void;
  dehaze?: number;
  clarity?: number;
  onChangeAtmosphere?: (patch: { dehaze?: number; clarity?: number }, label?: string) => void;
  settings: PhotoDevelopSettings;
  onUpdateSettings: (patch: Partial<PhotoDevelopSettings>, label?: string) => void;
}

export function PhotoCreativeGeometryPanel({
  colorSplash,
  onChangeColorSplash,
  tiltShift,
  onChangeTiltShift,
  lens,
  onChangeLens,
  dehaze = 0,
  clarity = 0,
  onChangeAtmosphere,
  settings,
  onUpdateSettings,
}: PhotoCreativeGeometryPanelProps) {
  const frameStyles: ReadonlyArray<{ id: PhotoFrameStyleId; label: string }> = [
    { id: 'none', label: 'None' },
    { id: 'gallery-white', label: 'Gallery' },
    { id: 'cinema-letterbox', label: 'Cinema' },
    { id: 'vinyl-sleeve', label: 'Vinyl' },
    { id: 'keyline', label: 'Keyline' },
  ];

  return (
    <div data-testid="photo-pro-creative-geometry-panel" className="space-y-3">
      {/* 0. ATMOSPHERIC DEHAZE & MIDTONE CLARITY */}
      {onChangeAtmosphere && (
        <div
          data-testid="photo-dehaze-clarity-section"
          className="pt-3 border-t border-[var(--studio-border)] space-y-2 text-[10.5px]"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
              Dehaze &amp; Midtone Clarity
            </h3>
            {(dehaze !== 0 || clarity !== 0) && (
              <button
                type="button"
                onClick={() => onChangeAtmosphere({ dehaze: 0, clarity: 0 }, 'Reset Dehaze & Clarity')}
                className="text-[10px] text-[var(--studio-accent-strong)] hover:underline"
              >
                Reset
              </button>
            )}
          </div>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Atmospheric Dehaze</span>
              <span className="font-mono tabular-nums text-[var(--studio-ink)]">{dehaze}</span>
            </div>
            <input
              type="range"
              data-testid="photo-dehaze-slider"
              min={-50}
              max={100}
              step={2}
              value={dehaze}
              onChange={(e) => onChangeAtmosphere({ dehaze: Number(e.target.value) }, 'Dehaze')}
              className="w-full accent-[var(--studio-accent)]"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Midtone Clarity</span>
              <span className="font-mono tabular-nums text-[var(--studio-ink)]">{clarity}</span>
            </div>
            <input
              type="range"
              data-testid="photo-clarity-slider"
              min={-50}
              max={100}
              step={2}
              value={clarity}
              onChange={(e) => onChangeAtmosphere({ clarity: Number(e.target.value) }, 'Clarity')}
              className="w-full accent-[var(--studio-accent)]"
            />
          </label>
        </div>
      )}

      {/* 1. COLOR SPLASH (SELECTIVE HUE ISOLATION) */}
      <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Droplet className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
              Color Splash (Selective Hue)
            </h3>
          </div>
          <button
            type="button"
            role="switch"
            data-testid="photo-color-splash-toggle"
            aria-checked={colorSplash.enabled}
            onClick={() =>
              onChangeColorSplash({ ...colorSplash, enabled: !colorSplash.enabled }, 'Toggle Color Splash')
            }
            className={`px-2 py-0.5 text-[10px] font-semibold rounded-[3px] border ${
              colorSplash.enabled
                ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
            }`}
          >
            {colorSplash.enabled ? 'On' : 'Off'}
          </button>
        </div>

        {colorSplash.enabled && (
          <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2 text-[10.5px]">
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[var(--studio-ink-muted)]">
                <span>Keep Hue</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[var(--studio-ink)]">
                  <span
                    className="w-3 h-3 rounded-full border border-white/30"
                    style={{ backgroundColor: `hsl(${colorSplash.targetHueDeg} 88% 55%)` }}
                  />
                  <span>{colorSplash.targetHueDeg}°</span>
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={359}
                value={colorSplash.targetHueDeg}
                onChange={(e) =>
                  onChangeColorSplash({ ...colorSplash, targetHueDeg: Number(e.target.value) })
                }
                className="w-full accent-[var(--studio-accent)]"
              />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Hue Range</span>
                <span className="font-mono text-[var(--studio-ink)]">±{colorSplash.toleranceDeg}°</span>
              </div>
              <input
                type="range"
                min={8}
                max={85}
                value={colorSplash.toleranceDeg}
                onChange={(e) =>
                  onChangeColorSplash({ ...colorSplash, toleranceDeg: Number(e.target.value) })
                }
                className="w-full accent-[var(--studio-accent)]"
              />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Desaturate Rest</span>
                <span className="font-mono text-[var(--studio-ink)]">{colorSplash.desaturateRestPct}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={colorSplash.desaturateRestPct}
                onChange={(e) =>
                  onChangeColorSplash({
                    ...colorSplash,
                    desaturateRestPct: Number(e.target.value),
                  })
                }
                className="w-full accent-[var(--studio-accent)]"
              />
            </label>
          </div>
        )}
      </div>

      {/* 2. RADIAL TILT-SHIFT / BOKEH DEPTH OF FIELD */}
      <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Focus className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
              Tilt-Shift / Radial Bokeh
            </h3>
          </div>
          <button
            type="button"
            role="switch"
            data-testid="photo-tilt-shift-toggle"
            aria-checked={tiltShift.enabled}
            onClick={() =>
              onChangeTiltShift({ ...tiltShift, enabled: !tiltShift.enabled }, 'Toggle Tilt-Shift')
            }
            className={`px-2 py-0.5 text-[10px] font-semibold rounded-[3px] border ${
              tiltShift.enabled
                ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
            }`}
          >
            {tiltShift.enabled ? 'On' : 'Off'}
          </button>
        </div>

        {tiltShift.enabled && (
          <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2 text-[10.5px]">
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Blur Strength</span>
                <span className="font-mono text-[var(--studio-ink)]">{tiltShift.blurPx} px</span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                step={0.5}
                value={tiltShift.blurPx}
                onChange={(e) =>
                  onChangeTiltShift({ ...tiltShift, blurPx: Number(e.target.value) })
                }
                className="w-full accent-[var(--studio-accent)]"
              />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[var(--studio-ink-muted)]">
                <span>Sharp Focus Radius</span>
                <span className="font-mono text-[var(--studio-ink)]">
                  {Math.round(tiltShift.radiusNorm * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.65}
                step={0.02}
                value={tiltShift.radiusNorm}
                onChange={(e) =>
                  onChangeTiltShift({ ...tiltShift, radiusNorm: Number(e.target.value) })
                }
                className="w-full accent-[var(--studio-accent)]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <div className="flex justify-between text-[var(--studio-ink-muted)]">
                  <span>Focus X</span>
                  <span className="font-mono text-[var(--studio-ink)]">
                    {Math.round(tiltShift.centerXNorm * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.02}
                  value={tiltShift.centerXNorm}
                  onChange={(e) =>
                    onChangeTiltShift({ ...tiltShift, centerXNorm: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--studio-accent)]"
                />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between text-[var(--studio-ink-muted)]">
                  <span>Focus Y</span>
                  <span className="font-mono text-[var(--studio-ink)]">
                    {Math.round(tiltShift.centerYNorm * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.02}
                  value={tiltShift.centerYNorm}
                  onChange={(e) =>
                    onChangeTiltShift({ ...tiltShift, centerYNorm: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--studio-accent)]"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* 3. LENS CORRECTION & PERSPECTIVE GEOMETRY */}
      <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5 text-[10.5px]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Aperture className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
              Lens &amp; Perspective Correction
            </h3>
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeLens({ distortion: 0, perspectiveH: 0, perspectiveV: 0 }, 'Reset Lens Geometry')
            }
            className="text-[10px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
          >
            Reset
          </button>
        </div>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[var(--studio-ink-muted)]">
            <span>Barrel / Pincushion Distortion</span>
            <span className="font-mono text-[var(--studio-ink)]">{lens.distortion}</span>
          </div>
          <input
            type="range"
            min={-50}
            max={50}
            step={1}
            value={lens.distortion}
            onChange={(e) => onChangeLens({ ...lens, distortion: Number(e.target.value) }, 'Lens Distortion')}
            className="w-full accent-[var(--studio-accent)]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Horizontal Tilt</span>
              <span className="font-mono text-[var(--studio-ink)]">{lens.perspectiveH}</span>
            </div>
            <input
              type="range"
              min={-30}
              max={30}
              step={1}
              value={lens.perspectiveH}
              onChange={(e) =>
                onChangeLens({ ...lens, perspectiveH: Number(e.target.value) }, 'Perspective H')
              }
              className="w-full accent-[var(--studio-accent)]"
            />
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between text-[var(--studio-ink-muted)]">
              <span>Vertical Tilt</span>
              <span className="font-mono text-[var(--studio-ink)]">{lens.perspectiveV}</span>
            </div>
            <input
              type="range"
              min={-30}
              max={30}
              step={1}
              value={lens.perspectiveV}
              onChange={(e) =>
                onChangeLens({ ...lens, perspectiveV: Number(e.target.value) }, 'Perspective V')
              }
              className="w-full accent-[var(--studio-accent)]"
            />
          </label>
        </div>
      </div>

      {/* 4. STUDIO FRAMES, BORDERS & WATERMARK */}
      <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5 text-[10.5px]">
        <div className="flex items-center gap-1.5">
          <Frame className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
            Studio Frames &amp; Watermark
          </h3>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {frameStyles.map((f) => (
            <button
              key={f.id}
              type="button"
              data-testid={`photo-frame-style-${f.id}`}
              onClick={() => onUpdateSettings({ frameStyle: f.id }, `Frame: ${f.label}`)}
              className={`px-1 py-1 text-[10px] font-medium rounded-[3px] border transition-colors ${
                settings.frameStyle === f.id
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                  : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.trgvcWatermark)}
              onChange={(e) =>
                onUpdateSettings({ trgvcWatermark: e.target.checked }, 'Toggle Watermark')
              }
            />
            <span>TRGVC Studio Watermark</span>
          </label>
          {settings.trgvcWatermark && (
            <select
              aria-label="Watermark corner position"
              value={settings.trgvcWatermarkPosition}
              onChange={(e) =>
                onUpdateSettings({
                  trgvcWatermarkPosition: e.target.value as TrgvcWatermarkPosition,
                })
              }
              className="px-1.5 py-0.5 text-[10px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
              <option value="top-right">Top Right</option>
              <option value="center-crest">Center Crest</option>
            </select>
          )}
        </div>
      </div>
    </div>
  );
}

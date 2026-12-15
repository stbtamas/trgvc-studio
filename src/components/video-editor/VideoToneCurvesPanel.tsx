import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  buildToneCurveSvgPath,
  DEFAULT_VIDEO_TONE_CURVES,
  TONE_CURVE_PRESETS,
  type ToneCurveChannelId,
  type ToneCurvePoints,
  type VideoToneCurvesState,
} from '../../utils/videoNleStudioPlus';

export interface VideoToneCurvesPanelProps {
  curves: VideoToneCurvesState;
  onChangeCurves: (next: VideoToneCurvesState) => void;
  onNotify?: (msg: string) => void;
}

const CHANNELS: ReadonlyArray<{
  id: ToneCurveChannelId;
  label: string;
  stroke: string;
  dot: string;
}> = [
  { id: 'rgb', label: 'Master RGB', stroke: '#e2e8f0', dot: 'bg-[#e2e8f0]' },
  { id: 'red', label: 'Red', stroke: '#f87171', dot: 'bg-[#f87171]' },
  { id: 'green', label: 'Green', stroke: '#4ade80', dot: 'bg-[#4ade80]' },
  { id: 'blue', label: 'Blue', stroke: '#60a5fa', dot: 'bg-[#60a5fa]' },
];

export function VideoToneCurvesPanel({
  curves,
  onChangeCurves,
  onNotify,
}: VideoToneCurvesPanelProps) {
  const [channel, setChannel] = useState<ToneCurveChannelId>('rgb');
  const activeChannelSpec = CHANNELS.find((c) => c.id === channel) ?? CHANNELS[0];
  const activePts: ToneCurvePoints = curves[channel];

  const updatePoint = (key: keyof ToneCurvePoints, val: number) => {
    onChangeCurves({
      ...curves,
      [channel]: {
        ...activePts,
        [key]: val,
      },
    });
  };

  return (
    <div data-testid="video-tone-curves-panel" className="space-y-3">
      {/* Quick 1-Click Curve Looks */}
      <section className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            RGB Tone Curves
          </h4>
          <button
            type="button"
            data-testid="curves-reset-btn"
            onClick={() => {
              onChangeCurves({
                ...DEFAULT_VIDEO_TONE_CURVES,
                rgb: { ...DEFAULT_VIDEO_TONE_CURVES.rgb },
                red: { ...DEFAULT_VIDEO_TONE_CURVES.red },
                green: { ...DEFAULT_VIDEO_TONE_CURVES.green },
                blue: { ...DEFAULT_VIDEO_TONE_CURVES.blue },
              });
              onNotify?.('Reset RGB Tone Curves to linear');
            }}
            className="inline-flex items-center gap-1 text-[10.5px] text-[var(--studio-ink-muted)] hover:text-white"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        {/* Channel Tabs */}
        <div className="grid grid-cols-4 gap-1">
          {CHANNELS.map((ch) => {
            const active = ch.id === channel;
            return (
              <button
                key={ch.id}
                type="button"
                data-testid={`curve-channel-${ch.id}`}
                aria-pressed={active}
                onClick={() => setChannel(ch.id)}
                className={`inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-md border text-[10px] font-medium transition-colors ${
                  active
                    ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-white font-semibold'
                    : 'bg-[#121214] border-[#2d2d32] text-[#8e929b] hover:text-white'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${ch.dot}`} />
                <span>{ch.id === 'rgb' ? 'RGB' : ch.label}</span>
              </button>
            );
          })}
        </div>

        {/* Clean Live Curve Graph */}
        <div className="rounded-md bg-[#0e0f12] border border-[#2a2c32] p-2">
          <svg
            viewBox="0 0 100 100"
            className="w-full h-28 block overflow-visible"
            aria-label={`${activeChannelSpec.label} tone curve preview`}
          >
            {/* 4x4 Broadcast Graticule */}
            <line x1="25" y1="0" x2="25" y2="100" stroke="#252830" strokeWidth="0.6" />
            <line x1="50" y1="0" x2="50" y2="100" stroke="#252830" strokeWidth="0.6" />
            <line x1="75" y1="0" x2="75" y2="100" stroke="#252830" strokeWidth="0.6" />
            <line x1="0" y1="25" x2="100" y2="25" stroke="#252830" strokeWidth="0.6" />
            <line x1="0" y1="50" x2="100" y2="50" stroke="#252830" strokeWidth="0.6" />
            <line x1="0" y1="75" x2="100" y2="75" stroke="#252830" strokeWidth="0.6" />
            {/* Linear reference diagonal */}
            <line
              x1="0"
              y1="100"
              x2="100"
              y2="0"
              stroke="#3b3f4a"
              strokeWidth="0.8"
              strokeDasharray="2 2"
            />
            {/* Secondary channel faint ghost curves */}
            {CHANNELS.filter((c) => c.id !== channel).map((ch) => (
              <path
                key={ch.id}
                d={buildToneCurveSvgPath(curves[ch.id])}
                fill="none"
                stroke={ch.stroke}
                strokeOpacity="0.24"
                strokeWidth="1.2"
              />
            ))}
            {/* Active channel smooth curve */}
            <path
              d={buildToneCurveSvgPath(activePts)}
              fill="none"
              stroke={activeChannelSpec.stroke}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Clean 3-Slider Curve Controls */}
        <div className="space-y-2 pt-0.5">
          {(
            [
              { key: 'blacks', label: 'Blacks / Lift' },
              { key: 'mids', label: 'Midtones / Gamma' },
              { key: 'whites', label: 'Whites / Gain' },
            ] as const
          ).map((ctrl) => (
            <label key={ctrl.key} className="block space-y-0.5">
              <div className="flex justify-between text-[10.5px]">
                <span className="text-[var(--studio-ink-muted)]">{ctrl.label}</span>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {activePts[ctrl.key] > 0 ? `+${activePts[ctrl.key]}` : activePts[ctrl.key]}
                </span>
              </div>
              <input
                type="range"
                min={-50}
                max={50}
                step={1}
                value={activePts[ctrl.key]}
                onChange={(e) => updatePoint(ctrl.key, Number(e.target.value))}
                className="w-full accent-[var(--studio-accent)] h-1.5"
              />
            </label>
          ))}
        </div>

        {/* 1-Click Curve Presets */}
        <div className="pt-2 border-t border-[var(--studio-border)] space-y-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--studio-ink-muted)]">
            Curve Presets
          </span>
          <div className="grid grid-cols-2 gap-1">
            {TONE_CURVE_PRESETS.filter((p) => p.id !== 'linear').map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`curve-preset-${preset.id}`}
                onClick={() => {
                  onChangeCurves({
                    ...preset.state,
                    rgb: { ...preset.state.rgb },
                    red: { ...preset.state.red },
                    green: { ...preset.state.green },
                    blue: { ...preset.state.blue },
                  });
                  onNotify?.(`Applied ${preset.label} tone curve`);
                }}
                title={preset.description}
                className="px-2 py-1.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-left"
              >
                <div className="text-[10.5px] font-medium text-[var(--studio-ink)] truncate">
                  {preset.label}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Secondary Skin & Finishing Finisher */}
      <section className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
          Secondary Color Finish
        </h4>
        {(
          [
            { key: 'skinWarmth', label: 'Skin Warmth' },
            { key: 'shadowTint', label: 'Shadow Cool / Tint' },
            { key: 'clarity', label: 'Clarity / Punch' },
          ] as const
        ).map((ctrl) => (
          <label key={ctrl.key} className="block space-y-0.5">
            <div className="flex justify-between text-[10.5px]">
              <span className="text-[var(--studio-ink-muted)]">{ctrl.label}</span>
              <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                {curves[ctrl.key] > 0 ? `+${curves[ctrl.key]}` : curves[ctrl.key]}
              </span>
            </div>
            <input
              type="range"
              min={-50}
              max={50}
              step={1}
              value={curves[ctrl.key]}
              onChange={(e) =>
                onChangeCurves({
                  ...curves,
                  [ctrl.key]: Number(e.target.value),
                })
              }
              className="w-full accent-[var(--studio-accent)] h-1.5"
            />
          </label>
        ))}
      </section>
    </div>
  );
}

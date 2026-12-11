import React from 'react';
import { Gauge, RotateCcw, Rewind, Music2 } from 'lucide-react';
import type { VideoClipItem } from '../../utils/videoEditorPro200';
import {
  SPEED_RAMP_PRESETS,
  buildSpeedCurveSvgPath,
  computeClipEffectiveDurationSec,
  type OpticalFrameMode,
  type SpeedRampPresetId,
  type SpeedRampUiState,
} from '../../utils/videoNleWave3';

interface VideoSpeedRampPanelProps {
  selectedClip: VideoClipItem | null;
  rampUi: SpeedRampUiState;
  onChangeRampUi: (next: SpeedRampUiState) => void;
  onApplyPreset: (presetId: SpeedRampPresetId) => void;
  onUpdateClipSpeed: (speed: number) => void;
  onToggleReverse: () => void;
}

const FRAME_MODES: ReadonlyArray<{ id: OpticalFrameMode; label: string }> = [
  { id: 'frame-sampling', label: 'Sampling' },
  { id: 'frame-blending', label: 'Blending' },
  { id: 'optical-flow', label: 'Optical Flow' },
];

export const VideoSpeedRampPanel: React.FC<VideoSpeedRampPanelProps> = ({
  selectedClip,
  rampUi,
  onChangeRampUi,
  onApplyPreset,
  onUpdateClipSpeed,
  onToggleReverse,
}) => {
  const activePreset =
    SPEED_RAMP_PRESETS.find((p) => p.id === rampUi.presetId) ?? SPEED_RAMP_PRESETS[0];

  // Scale visual curve subtly when custom speed slider deviates from preset
  const speedRatio = selectedClip
    ? selectedClip.speed / Math.max(0.25, activePreset.effectiveSpeed)
    : 1;
  const visualPoints = activePreset.curvePoints.map((pt) =>
    Math.max(0.25, Math.min(4, pt * speedRatio))
  );
  const { linePath, areaPath } = buildSpeedCurveSvgPath(visualPoints, 240, 84);

  const rawDuration = selectedClip
    ? Number(Math.max(0.1, selectedClip.trimEndSec - selectedClip.trimStartSec).toFixed(2))
    : 0;
  const effectiveDuration = selectedClip ? computeClipEffectiveDurationSec(selectedClip) : 0;

  return (
    <div data-testid="video-speed-ramp-panel" className="space-y-3">
      {/* Live Speed Curve Envelope */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#d5dce6]">
            <Gauge className="w-3.5 h-3.5 text-[#31a8ff]" />
            Speed Ramp Curve
          </span>
          <button
            type="button"
            data-testid="speed-ramp-reset-btn"
            onClick={() => onApplyPreset('normal')}
            className="inline-flex items-center gap-1 text-[10px] text-[#9aa4b5] hover:text-white transition-colors"
            title="Reset speed ramp to 1.0x"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>

        {/* SVG Velocity Graph */}
        <div className="rounded-[4px] bg-[#101319] border border-[#232833] px-2 py-1.5">
          <svg
            viewBox="0 0 240 84"
            className="w-full h-[80px] block"
            aria-label="Speed ramp velocity envelope"
          >
            <defs>
              <linearGradient id="trgvcSpeedFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#31a8ff" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#31a8ff" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {/* 1.0x reference dashed line */}
            <line
              x1="8"
              y1="61"
              x2="232"
              y2="61"
              stroke="#2d3444"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <line x1="8" y1="35" x2="232" y2="35" stroke="#1e2430" strokeWidth="1" />
            <path d={areaPath} fill="url(#trgvcSpeedFill)" />
            <path
              d={linePath}
              fill="none"
              stroke="#31a8ff"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
          <div className="flex items-center justify-between text-[9.5px] font-mono text-[#7c8594] mt-0.5">
            <span>0.25x Slow</span>
            <span className="text-[#d6deeb]">
              {selectedClip
                ? `${rawDuration}s -> ${effectiveDuration}s (${selectedClip.speed.toFixed(2)}x)`
                : 'Select a clip to ramp'}
            </span>
            <span>4.0x Fast</span>
          </div>
        </div>

        {/* Fine Playback Speed Slider */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px]">
            <label htmlFor="speed-ramp-slider" className="text-[#9aa4b5]">
              Clip Velocity
            </label>
            <span className="font-mono text-[#31a8ff]">
              {selectedClip ? `${selectedClip.speed.toFixed(2)}x` : '1.00x'}
            </span>
          </div>
          <input
            id="speed-ramp-slider"
            data-testid="speed-ramp-slider"
            type="range"
            min={0.25}
            max={4}
            step={0.05}
            disabled={!selectedClip}
            value={selectedClip ? Math.min(4, Math.max(0.25, selectedClip.speed)) : 1}
            onChange={(e) => onUpdateClipSpeed(Number(e.target.value))}
            className="w-full accent-[#31a8ff] h-1.5 cursor-pointer disabled:opacity-40"
          />
        </div>
      </div>

      {/* 1-Click Speed Ramp Presets */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#c7d0df]">
            1-Click Speed Presets
          </span>
          <span className="text-[9.5px] text-[#7c8594]">6 Curves</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {SPEED_RAMP_PRESETS.map((preset) => {
            const active = rampUi.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={!selectedClip}
                data-testid={`speed-preset-${preset.id}`}
                onClick={() => onApplyPreset(preset.id)}
                className={`text-left px-2.5 py-2 rounded-[4px] border transition-colors disabled:opacity-40 ${
                  active
                    ? 'bg-[#19283b] border-[#31a8ff] text-white'
                    : 'bg-[#1d212a] border-[#2c3240] text-[#c7d0df] hover:bg-[#242a36]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium truncate">{preset.label}</span>
                  <span className="text-[9.5px] font-mono text-[#7bc4ff] shrink-0">
                    {preset.badge}
                  </span>
                </div>
                <div className="text-[9.5px] text-[#838d9f] leading-snug mt-0.5 line-clamp-1">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Optical Interpolation & Direction */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2.5">
        <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#c7d0df]">
          Time Interpolation & Direction
        </div>
        <div className="grid grid-cols-3 gap-1">
          {FRAME_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              data-testid={`speed-mode-${m.id}`}
              onClick={() => onChangeRampUi({ ...rampUi, frameMode: m.id })}
              className={`py-1.5 rounded-[4px] text-[10px] font-medium border transition-colors ${
                rampUi.frameMode === m.id
                  ? 'bg-[#31a8ff] border-[#31a8ff] text-white'
                  : 'bg-[#1d212a] border-[#2c3240] text-[#a9b3c4] hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            disabled={!selectedClip}
            data-testid="speed-reverse-toggle"
            onClick={onToggleReverse}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-[4px] text-[10.5px] font-medium border transition-colors disabled:opacity-40 ${
              selectedClip?.reversed
                ? 'bg-[#19283b] border-[#31a8ff] text-[#7bc4ff]'
                : 'bg-[#1d212a] border-[#2c3240] text-[#b4bece] hover:bg-[#242a36]'
            }`}
          >
            <Rewind className="w-3.5 h-3.5" />
            {selectedClip?.reversed ? 'Reversed' : 'Reverse Clip'}
          </button>

          <button
            type="button"
            data-testid="speed-pitch-lock-toggle"
            onClick={() =>
              onChangeRampUi({ ...rampUi, pitchLockAudio: !rampUi.pitchLockAudio })
            }
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-[4px] text-[10.5px] font-medium border transition-colors ${
              rampUi.pitchLockAudio
                ? 'bg-[#19283b] border-[#31a8ff] text-[#7bc4ff]'
                : 'bg-[#1d212a] border-[#2c3240] text-[#b4bece] hover:bg-[#242a36]'
            }`}
          >
            <Music2 className="w-3.5 h-3.5" />
            Pitch Lock {rampUi.pitchLockAudio ? 'On' : 'Off'}
          </button>
        </div>
      </div>
    </div>
  );
};

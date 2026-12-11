import React from 'react';
import { Compass, Maximize2, Camera, RotateCcw } from 'lucide-react';
import type { VideoTransformSettings } from '../../utils/videoEditorPro200';
import {
  AUTO_REFRAME_PRESETS,
  DEFAULT_STABILIZE_LENS,
  computeStabilizeMonitorTransform,
  isStabilizeLensModified,
  type LensProfileId,
  type StabilizeLensSettings,
} from '../../utils/videoNleWave3';

interface VideoStabilizeReframePanelProps {
  settings: StabilizeLensSettings;
  transform: VideoTransformSettings;
  onChangeSettings: (next: StabilizeLensSettings) => void;
  onApplyAutoReframe: (aspect: VideoTransformSettings['targetAspect'], zoomPct: number, fitMode: VideoTransformSettings['fitMode']) => void;
}

const LENS_PROFILES: ReadonlyArray<{ id: LensProfileId; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'action-16mm', label: 'Action 16mm' },
  { id: 'drone-24mm', label: 'Drone 24mm' },
  { id: 'cinema-anamorphic', label: 'Anamorphic' },
];

export const VideoStabilizeReframePanel: React.FC<VideoStabilizeReframePanelProps> = ({
  settings,
  transform,
  onChangeSettings,
  onApplyAutoReframe,
}) => {
  const modified = isStabilizeLensModified(settings);
  const { scale } = computeStabilizeMonitorTransform(settings);

  return (
    <div data-testid="video-stabilize-reframe-panel" className="space-y-3">
      {/* Warp Stabilizer & Horizon Level */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#d5dce6]">
            <Compass className="w-3.5 h-3.5 text-[#31a8ff]" />
            Warp Stabilizer & Horizon
          </span>
          {modified && (
            <button
              type="button"
              data-testid="stabilize-reset-btn"
              onClick={() => onChangeSettings(DEFAULT_STABILIZE_LENS)}
              className="inline-flex items-center gap-1 text-[10px] text-[#9aa4b5] hover:text-white transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1">
          {(['smooth-motion', 'no-motion'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              data-testid={`stabilize-mode-${mode}`}
              onClick={() => onChangeSettings({ ...settings, stabilizeMode: mode })}
              className={`py-1.5 rounded-[4px] text-[10.5px] font-medium border transition-colors ${
                settings.stabilizeMode === mode
                  ? 'bg-[#19283b] border-[#31a8ff] text-[#7bc4ff]'
                  : 'bg-[#1d212a] border-[#2c3240] text-[#9aa4b5] hover:text-white'
              }`}
            >
              {mode === 'smooth-motion' ? 'Smooth Motion' : 'Lock Tripod'}
            </button>
          ))}
        </div>

        {/* Smoothness Strength */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px]">
            <label htmlFor="stabilize-strength-slider" className="text-[#9aa4b5]">
              Stabilize Smoothness
            </label>
            <span className="font-mono text-[#c7d0df]">{settings.stabilizeStrengthPct}%</span>
          </div>
          <input
            id="stabilize-strength-slider"
            data-testid="stabilize-strength-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.stabilizeStrengthPct}
            onChange={(e) =>
              onChangeSettings({ ...settings, stabilizeStrengthPct: Number(e.target.value) })
            }
            className="w-full accent-[#31a8ff] h-1.5 cursor-pointer"
          />
        </div>

        {/* Horizon Tilt Leveler */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px]">
            <label htmlFor="horizon-tilt-slider" className="text-[#9aa4b5]">
              Horizon Level Tilt
            </label>
            <span className="font-mono text-[#c7d0df]">
              {settings.horizonTiltDeg > 0 ? `+${settings.horizonTiltDeg.toFixed(1)}°` : `${settings.horizonTiltDeg.toFixed(1)}°`}
            </span>
          </div>
          <input
            id="horizon-tilt-slider"
            data-testid="horizon-tilt-slider"
            type="range"
            min={-15}
            max={15}
            step={0.5}
            value={settings.horizonTiltDeg}
            onChange={(e) =>
              onChangeSettings({ ...settings, horizonTiltDeg: Number(e.target.value) })
            }
            className="w-full accent-[#31a8ff] h-1.5 cursor-pointer"
          />
        </div>

        {scale > 1 && (
          <div className="flex items-center justify-between px-2 py-1 rounded-[4px] bg-[#11141a] border border-[#232833] text-[10px] text-[#8d98ab]">
            <span>Auto Edge-Fill Compensation</span>
            <span className="font-mono text-[#7bc4ff]">{Math.round(scale * 100)}%</span>
          </div>
        )}
      </div>

      {/* Lens Distortion Correction */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#d5dce6]">
          <Camera className="w-3.5 h-3.5 text-[#31a8ff]" />
          Lens De-Fish & Optics
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {LENS_PROFILES.map((lp) => (
            <button
              key={lp.id}
              type="button"
              data-testid={`lens-profile-${lp.id}`}
              onClick={() => onChangeSettings({ ...settings, lensProfile: lp.id })}
              className={`py-1.5 px-2 rounded-[4px] text-[10.5px] font-medium border transition-colors ${
                settings.lensProfile === lp.id
                  ? 'bg-[#19283b] border-[#31a8ff] text-white'
                  : 'bg-[#1d212a] border-[#2c3240] text-[#b4bece] hover:bg-[#242a36]'
              }`}
            >
              {lp.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1-Click Auto-Reframe for Social & Cinema */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#d5dce6]">
            <Maximize2 className="w-3.5 h-3.5 text-[#31a8ff]" />
            1-Click Auto-Reframe
          </span>
          <span className="text-[9.5px] font-mono text-[#7bc4ff]">{transform.targetAspect}</span>
        </div>

        <div className="space-y-1.5">
          {AUTO_REFRAME_PRESETS.map((preset) => {
            const active = transform.targetAspect === preset.aspect;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`auto-reframe-${preset.id}`}
                onClick={() =>
                  onApplyAutoReframe(preset.aspect, preset.zoomPct, preset.fitMode)
                }
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[4px] border text-left transition-colors ${
                  active
                    ? 'bg-[#19283b] border-[#31a8ff] text-white'
                    : 'bg-[#1d212a] border-[#2c3240] text-[#c7d0df] hover:bg-[#242a36]'
                }`}
              >
                <span className="text-[11px] font-medium">{preset.label}</span>
                <span className="text-[9.5px] text-[#838d9f]">{preset.platform}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

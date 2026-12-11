import React from 'react';
import { Film, Grid3x3, Stamp, RotateCcw } from 'lucide-react';
import {
  CINEMA_MATTE_OPTIONS,
  COMPOSITION_GUIDE_OPTIONS,
  DEFAULT_CINEMA_FRAME_OVERLAY,
  type CinemaFrameOverlaySettings,
  type WatermarkCornerId,
} from '../../utils/videoNleWave3';

interface VideoCinemaFramePanelProps {
  settings: CinemaFrameOverlaySettings;
  onChange: (next: CinemaFrameOverlaySettings) => void;
}

const CORNERS: ReadonlyArray<{ id: WatermarkCornerId; label: string }> = [
  { id: 'top-left', label: 'Top L' },
  { id: 'top-right', label: 'Top R' },
  { id: 'bottom-left', label: 'Bot L' },
  { id: 'bottom-right', label: 'Bot R' },
];

export const VideoCinemaFramePanel: React.FC<VideoCinemaFramePanelProps> = ({
  settings,
  onChange,
}) => {
  const isModified =
    settings.matteRatio !== 'none' ||
    settings.guide !== 'none' ||
    settings.watermarkEnabled;

  return (
    <div data-testid="video-cinema-frame-panel" className="space-y-3">
      {/* Cinema Letterbox Matte */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#d5dce6]">
            <Film className="w-3.5 h-3.5 text-[#31a8ff]" />
            Cinema Letterbox Matte
          </span>
          {isModified && (
            <button
              type="button"
              data-testid="cinema-frame-reset-btn"
              onClick={() => onChange(DEFAULT_CINEMA_FRAME_OVERLAY)}
              className="inline-flex items-center gap-1 text-[10px] text-[#9aa4b5] hover:text-white transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Clear All
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {CINEMA_MATTE_OPTIONS.map((opt) => {
            const active = settings.matteRatio === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`cinema-matte-${opt.id.replace(/[^a-z0-9]/gi, '-')}`}
                onClick={() => onChange({ ...settings, matteRatio: opt.id })}
                className={`px-2 py-1.5 rounded-[4px] border text-left transition-colors ${
                  active
                    ? 'bg-[#19283b] border-[#31a8ff] text-white'
                    : 'bg-[#1d212a] border-[#2c3240] text-[#b9c3d4] hover:bg-[#242a36]'
                }`}
              >
                <div className="text-[11px] font-semibold font-mono">{opt.label}</div>
                <div className="text-[9.5px] text-[#7f899b] truncate">{opt.detail}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Composition & Social Framing Guides */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#d5dce6]">
            <Grid3x3 className="w-3.5 h-3.5 text-[#31a8ff]" />
            Composition & Safe Guides
          </span>
          <span className="text-[9.5px] text-[#7c8594]">Monitor Overlay</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {COMPOSITION_GUIDE_OPTIONS.map((opt) => {
            const active = settings.guide === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`cinema-guide-${opt.id}`}
                onClick={() => onChange({ ...settings, guide: opt.id })}
                className={`px-2.5 py-1.5 rounded-[4px] border text-left transition-colors ${
                  active
                    ? 'bg-[#19283b] border-[#31a8ff] text-white'
                    : 'bg-[#1d212a] border-[#2c3240] text-[#b9c3d4] hover:bg-[#242a36]'
                }`}
              >
                <div className="text-[11px] font-medium">{opt.label}</div>
                <div className="text-[9.5px] text-[#7f899b]">{opt.detail}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Broadcast Channel Bug / Watermark */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#d5dce6]">
            <Stamp className="w-3.5 h-3.5 text-[#31a8ff]" />
            Channel Bug Watermark
          </span>
          <button
            type="button"
            data-testid="cinema-watermark-toggle"
            onClick={() =>
              onChange({ ...settings, watermarkEnabled: !settings.watermarkEnabled })
            }
            className={`px-2.5 py-0.5 rounded-[4px] text-[10px] font-semibold border transition-colors ${
              settings.watermarkEnabled
                ? 'bg-[#31a8ff] border-[#31a8ff] text-white'
                : 'bg-[#1d212a] border-[#2c3240] text-[#9aa4b5] hover:text-white'
            }`}
          >
            {settings.watermarkEnabled ? 'Enabled' : 'Off'}
          </button>
        </div>

        <div className="space-y-2">
          <div>
            <label
              htmlFor="cinema-watermark-text"
              className="block text-[10px] text-[#8f99ab] mb-1"
            >
              Watermark Label
            </label>
            <input
              id="cinema-watermark-text"
              data-testid="cinema-watermark-input"
              type="text"
              maxLength={28}
              value={settings.watermarkText}
              onChange={(e) => onChange({ ...settings, watermarkText: e.target.value })}
              placeholder="TRGVC STUDIO"
              className="w-full px-2.5 py-1.5 rounded-[4px] bg-[#11141a] border border-[#2c3240] text-[11.5px] text-[#e5ebf5] focus:outline-none focus:border-[#31a8ff]"
            />
          </div>

          <div className="grid grid-cols-4 gap-1">
            {CORNERS.map((c) => (
              <button
                key={c.id}
                type="button"
                data-testid={`watermark-corner-${c.id}`}
                onClick={() => onChange({ ...settings, watermarkCorner: c.id })}
                className={`py-1 rounded-[4px] text-[10px] font-medium border transition-colors ${
                  settings.watermarkCorner === c.id
                    ? 'bg-[#19283b] border-[#31a8ff] text-[#7bc4ff]'
                    : 'bg-[#1d212a] border-[#2c3240] text-[#9aa4b5] hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <label htmlFor="cinema-watermark-opacity" className="text-[#8f99ab]">
                Opacity
              </label>
              <span className="font-mono text-[#c7d0df]">{settings.watermarkOpacityPct}%</span>
            </div>
            <input
              id="cinema-watermark-opacity"
              type="range"
              min={15}
              max={100}
              step={5}
              value={settings.watermarkOpacityPct}
              onChange={(e) =>
                onChange({ ...settings, watermarkOpacityPct: Number(e.target.value) })
              }
              className="w-full accent-[#31a8ff] h-1.5 cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

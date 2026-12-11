import React from 'react';
import { Mic2, Activity, RotateCcw } from 'lucide-react';
import type { VideoAudioMixerSettings } from '../../utils/videoProTools';
import {
  DEFAULT_VOICE_CLEANUP,
  computeBroadcastLoudnessReadout,
  type HighPassCutHz,
  type VoiceCleanupSettings,
} from '../../utils/videoNleWave3';

interface VideoVoiceEnhancePanelProps {
  voice: VoiceCleanupSettings;
  mixer: VideoAudioMixerSettings;
  onChangeVoice: (next: VoiceCleanupSettings) => void;
  onResetVoice: () => void;
}

const HPF_OPTIONS: ReadonlyArray<{ id: HighPassCutHz; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: '80', label: '80 Hz' },
  { id: '120', label: '120 Hz' },
];

export const VideoVoiceEnhancePanel: React.FC<VideoVoiceEnhancePanelProps> = ({
  voice,
  mixer,
  onChangeVoice,
  onResetVoice,
}) => {
  const loudness = computeBroadcastLoudnessReadout(mixer);
  const isModified =
    voice.denoisePct > 0 ||
    voice.deEsserPct > 0 ||
    voice.clarityPct > 0 ||
    voice.highPassHz !== 'off';

  const statusTone =
    loudness.complianceLabel === 'Hot / Limiting'
      ? 'text-[#f59e0b]'
      : loudness.complianceLabel === 'Broadcast Safe' || loudness.complianceLabel === 'Streaming Ready'
        ? 'text-[#34d399]'
        : 'text-[#7bc4ff]';

  return (
    <div data-testid="video-voice-enhance-panel" className="space-y-3">
      {/* Studio Voice Cleanup Chain */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#d5dce6]">
            <Mic2 className="w-3.5 h-3.5 text-[#31a8ff]" />
            Studio Voice Cleanup
          </span>
          {isModified && (
            <button
              type="button"
              data-testid="voice-cleanup-reset-btn"
              onClick={onResetVoice}
              className="inline-flex items-center gap-1 text-[10px] text-[#9aa4b5] hover:text-white transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>

        {/* High-Pass Rumble Filter */}
        <div className="space-y-1">
          <div className="text-[10px] text-[#8f99ab]">High-Pass Rumble Filter</div>
          <div className="grid grid-cols-3 gap-1">
            {HPF_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`voice-hpf-${opt.id}`}
                onClick={() => onChangeVoice({ ...voice, highPassHz: opt.id })}
                className={`py-1.5 rounded-[4px] text-[10.5px] font-medium border transition-colors ${
                  voice.highPassHz === opt.id
                    ? 'bg-[#31a8ff] border-[#31a8ff] text-white'
                    : 'bg-[#1d212a] border-[#2c3240] text-[#a9b3c4] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* De-Noise / Room Hum Cut */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px]">
            <label htmlFor="voice-denoise-slider" className="text-[#9aa4b5]">
              De-Noise & Room Hum
            </label>
            <span className="font-mono text-[#c7d0df]">{voice.denoisePct}%</span>
          </div>
          <input
            id="voice-denoise-slider"
            data-testid="voice-denoise-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={voice.denoisePct}
            onChange={(e) => onChangeVoice({ ...voice, denoisePct: Number(e.target.value) })}
            className="w-full accent-[#31a8ff] h-1.5 cursor-pointer"
          />
        </div>

        {/* De-Esser */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px]">
            <label htmlFor="voice-deesser-slider" className="text-[#9aa4b5]">
              De-Esser (Sibilance Cut)
            </label>
            <span className="font-mono text-[#c7d0df]">{voice.deEsserPct}%</span>
          </div>
          <input
            id="voice-deesser-slider"
            data-testid="voice-deesser-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={voice.deEsserPct}
            onChange={(e) => onChangeVoice({ ...voice, deEsserPct: Number(e.target.value) })}
            className="w-full accent-[#31a8ff] h-1.5 cursor-pointer"
          />
        </div>

        {/* Vocal Clarity Exciter */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10.5px]">
            <label htmlFor="voice-clarity-slider" className="text-[#9aa4b5]">
              Vocal Clarity Exciter
            </label>
            <span className="font-mono text-[#c7d0df]">{voice.clarityPct}%</span>
          </div>
          <input
            id="voice-clarity-slider"
            data-testid="voice-clarity-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={voice.clarityPct}
            onChange={(e) => onChangeVoice({ ...voice, clarityPct: Number(e.target.value) })}
            className="w-full accent-[#31a8ff] h-1.5 cursor-pointer"
          />
        </div>

        {/* 1-Click Broadcast Podcast Preset */}
        <button
          type="button"
          data-testid="voice-quick-studio-btn"
          onClick={() =>
            onChangeVoice({
              denoisePct: 45,
              deEsserPct: 35,
              clarityPct: 60,
              highPassHz: '80',
            })
          }
          className="w-full py-1.5 rounded-[4px] bg-[#19283b] hover:bg-[#1f344d] border border-[#31a8ff]/70 text-[#d8eeff] text-[11px] font-medium transition-colors"
        >
          1-Click Broadcast Vocal Polish
        </button>
      </div>

      {/* Broadcast Loudness Meter Readout */}
      <div className="rounded-[5px] bg-[#161920] border border-[#262b36] p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#d5dce6]">
            <Activity className="w-3.5 h-3.5 text-[#31a8ff]" />
            Broadcast Loudness Radar
          </span>
          <span className={`text-[10px] font-semibold ${statusTone}`}>
            {loudness.complianceLabel}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-[4px] bg-[#11141a] border border-[#232833] py-2 px-1">
            <div className="text-[9px] uppercase tracking-wider text-[#7c8594]">Integrated</div>
            <div className="text-[12px] font-mono font-semibold text-[#e6edf8] mt-0.5">
              {loudness.integratedLufs}
            </div>
            <div className="text-[8.5px] text-[#6d7686]">LUFS</div>
          </div>
          <div className="rounded-[4px] bg-[#11141a] border border-[#232833] py-2 px-1">
            <div className="text-[9px] uppercase tracking-wider text-[#7c8594]">True Peak</div>
            <div className="text-[12px] font-mono font-semibold text-[#e6edf8] mt-0.5">
              {loudness.truePeakDbtp}
            </div>
            <div className="text-[8.5px] text-[#6d7686]">dBTP</div>
          </div>
          <div className="rounded-[4px] bg-[#11141a] border border-[#232833] py-2 px-1">
            <div className="text-[9px] uppercase tracking-wider text-[#7c8594]">Range</div>
            <div className="text-[12px] font-mono font-semibold text-[#e6edf8] mt-0.5">
              {loudness.dynamicRangeLu}
            </div>
            <div className="text-[8.5px] text-[#6d7686]">LU</div>
          </div>
        </div>

        {/* Visual Loudness Bar */}
        <div className="space-y-1">
          <div className="h-2 rounded-[3px] bg-[#101319] border border-[#232833] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#22c55e] via-[#31a8ff] to-[#f59e0b] transition-all duration-150"
              style={{ width: `${loudness.meterFillPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[9px] font-mono text-[#717b8c]">
            <span>-36</span>
            <span>-23 TV</span>
            <span>-14 Web</span>
            <span>-5 dB</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export { DEFAULT_VOICE_CLEANUP };

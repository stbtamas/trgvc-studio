import type { VisualizerConfig } from '../../types';
import {
  AUDIO_COMPRESSOR_PRESETS,
  AUDIO_MASTER_LIMITS,
  AUDIO_MASTER_PRESETS,
  formatDbValue,
  formatPanValue,
  normalizeAudioMaster,
} from '../../utils/audioMaster';

export interface AudioMasteringSectionProps {
  audioMaster: VisualizerConfig['audioMaster'];
  onUpdateConfig: (patch: Partial<VisualizerConfig>) => void;
}

export function AudioMasteringSection({
  audioMaster,
  onUpdateConfig,
}: AudioMasteringSectionProps) {
  const master = normalizeAudioMaster(audioMaster);
  const updateMaster = (patch: Partial<typeof master>) =>
    onUpdateConfig({
      audioMaster: normalizeAudioMaster(master, patch),
    });

  return (
    <div data-testid="pro-audio-editor" className="space-y-3">
      {/* Master Bypass & Loudness Normalize Row */}
      <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.1)]">
        <div className="min-w-0">
          <span className="block text-xs font-medium text-[#f5f5f8]">
            Mastering Engine
          </span>
          <span className="block text-[10px] text-[#8d96aa]">
            Applied live &amp; baked into exported audio
          </span>
        </div>
        <button
          type="button"
          data-testid="audio-master-bypass-toggle"
          aria-pressed={!master.bypass}
          onClick={() => updateMaster({ bypass: !master.bypass })}
          className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
            master.bypass
              ? 'bg-[#1a1f2d] text-[#a0a5b4] border border-[rgba(234,241,255,0.14)]'
              : 'bg-[#00d8ff]/18 text-[#00d8ff] border border-[#00d8ff]/50'
          }`}
        >
          {master.bypass ? 'Bypassed' : 'Active'}
        </button>
      </div>

      {/* 1-Click Mastering Presets */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-[#a0a5b4]">
          Quick Mastering Presets
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {AUDIO_MASTER_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`audio-master-preset-${preset.id}`}
              title={preset.description}
              onClick={() =>
                onUpdateConfig({
                  audioMaster: normalizeAudioMaster(master, {
                    ...preset.config,
                    bypass: false,
                  }),
                })
              }
              className="px-2.5 py-1.5 text-left rounded-md bg-[#07090e] hover:bg-[#141a28] border border-[rgba(234,241,255,0.11)] hover:border-[#00d8ff]/45 transition-colors"
            >
              <span className="block text-[11px] font-semibold text-[#f5f5f8] truncate">
                {preset.name}
              </span>
              <span className="block text-[10px] text-[#8d96aa] truncate">
                {preset.description}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Master Output Gain & Loudness Normalize */}
      <div className="space-y-2 pt-2 border-t border-[rgba(234,241,255,0.08)]">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label htmlFor="master-gain-slider" className="text-neutral-200 font-medium">
              Master Output Gain
            </label>
            <span
              data-testid="master-gain-readout"
              className="font-mono tabular-nums text-[11px] text-[#00d8ff]"
            >
              {formatDbValue(master.volumeDb)}
            </span>
          </div>
          <input
            id="master-gain-slider"
            data-testid="master-gain-slider"
            type="range"
            min={AUDIO_MASTER_LIMITS.minVolumeDb}
            max={AUDIO_MASTER_LIMITS.maxVolumeDb}
            step={0.5}
            value={master.volumeDb}
            onChange={(e) => updateMaster({ volumeDb: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>

        <label className="flex items-center justify-between text-xs text-neutral-200 cursor-pointer pt-0.5">
          <span className="min-w-0">
            <span className="block">Loudness Normalize (-14 LUFS)</span>
            <span className="block text-[10px] text-[#8d96aa]">
              Balances export volume to streaming loudness standard
            </span>
          </span>
          <input
            type="checkbox"
            data-testid="master-normalize-checkbox"
            checked={master.normalizePeak}
            onChange={(e) => updateMaster({ normalizePeak: e.target.checked })}
            className="accent-[#00d8ff] w-4 h-4 rounded shrink-0 ml-2"
          />
        </label>
      </div>

      {/* 3-Band Mastering EQ */}
      <div className="space-y-2 pt-2 border-t border-[rgba(234,241,255,0.08)]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-neutral-200">
            3-Band Mastering EQ
          </span>
          {(master.bassDb !== 0 || master.midDb !== 0 || master.trebleDb !== 0) && (
            <button
              type="button"
              onClick={() => updateMaster({ bassDb: 0, midDb: 0, trebleDb: 0 })}
              className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff]"
            >
              Flat EQ
            </button>
          )}
        </div>

        {(
          [
            { key: 'bassDb', label: 'Bass (120 Hz)', value: master.bassDb },
            { key: 'midDb', label: 'Midrange (1.2 kHz)', value: master.midDb },
            { key: 'trebleDb', label: 'Treble (6.5 kHz)', value: master.trebleDb },
          ] as const
        ).map((band) => (
          <div key={band.key}>
            <div className="flex items-center justify-between text-[11px] mb-0.5">
              <label htmlFor={`master-eq-${band.key}`} className="text-neutral-300">
                {band.label}
              </label>
              <span
                data-testid={`master-eq-${band.key}-readout`}
                className="font-mono tabular-nums text-neutral-300"
              >
                {formatDbValue(band.value)}
              </span>
            </div>
            <input
              id={`master-eq-${band.key}`}
              data-testid={`master-eq-${band.key}-slider`}
              type="range"
              min={AUDIO_MASTER_LIMITS.minEqDb}
              max={AUDIO_MASTER_LIMITS.maxEqDb}
              step={0.5}
              value={band.value}
              onChange={(e) => updateMaster({ [band.key]: Number(e.target.value) })}
              className="w-full studio-slider"
            />
          </div>
        ))}
      </div>

      {/* Stereo Balance / Pan */}
      <div className="space-y-1 pt-2 border-t border-[rgba(234,241,255,0.08)]">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="master-pan-slider" className="text-neutral-200 font-medium">
            Stereo Balance (Pan)
          </label>
          <div className="flex items-center gap-2">
            {Math.abs(master.pan) >= 0.01 && (
              <button
                type="button"
                onClick={() => updateMaster({ pan: 0 })}
                className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff]"
              >
                Center
              </button>
            )}
            <span
              data-testid="master-pan-readout"
              className="font-mono tabular-nums text-[11px] text-neutral-300"
            >
              {formatPanValue(master.pan)}
            </span>
          </div>
        </div>
        <input
          id="master-pan-slider"
          data-testid="master-pan-slider"
          type="range"
          min={AUDIO_MASTER_LIMITS.minPan}
          max={AUDIO_MASTER_LIMITS.maxPan}
          step={0.05}
          value={master.pan}
          onChange={(e) => updateMaster({ pan: Number(e.target.value) })}
          className="w-full studio-slider"
        />
      </div>

      {/* Dynamics Compressor */}
      <div className="space-y-1.5 pt-2 border-t border-[rgba(234,241,255,0.08)]">
        <span className="block text-xs font-medium text-neutral-200">
          Dynamics Compressor
        </span>
        <div className="grid grid-cols-2 gap-1 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
          {Object.values(AUDIO_COMPRESSOR_PRESETS).map((comp) => {
            const active = master.compressor === comp.id;
            const compTip =
              comp.id === 'off'
                ? 'No dynamic range compression'
                : `${comp.ratio}:1 ratio at ${comp.thresholdDb} dB threshold (+${comp.makeupDb} dB makeup)`;
            return (
              <button
                key={comp.id}
                type="button"
                data-testid={`master-comp-${comp.id}`}
                aria-pressed={active}
                title={compTip}
                onClick={() => updateMaster({ compressor: comp.id })}
                className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/45'
                    : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                }`}
              >
                {comp.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clip Fade In & Fade Out */}
      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[rgba(234,241,255,0.08)]">
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor="master-fade-in" className="text-neutral-300">
              Fade In
            </label>
            <span
              data-testid="master-fade-in-readout"
              className="font-mono tabular-nums text-neutral-300"
            >
              {master.fadeInSec.toFixed(1)}s
            </span>
          </div>
          <input
            id="master-fade-in"
            data-testid="master-fade-in-slider"
            type="range"
            min={0}
            max={AUDIO_MASTER_LIMITS.maxFadeSec}
            step={0.2}
            value={master.fadeInSec}
            onChange={(e) => updateMaster({ fadeInSec: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor="master-fade-out" className="text-neutral-300">
              Fade Out
            </label>
            <span
              data-testid="master-fade-out-readout"
              className="font-mono tabular-nums text-neutral-300"
            >
              {master.fadeOutSec.toFixed(1)}s
            </span>
          </div>
          <input
            id="master-fade-out"
            data-testid="master-fade-out-slider"
            type="range"
            min={0}
            max={AUDIO_MASTER_LIMITS.maxFadeSec}
            step={0.2}
            value={master.fadeOutSec}
            onChange={(e) => updateMaster({ fadeOutSec: Number(e.target.value) })}
            className="w-full studio-slider"
          />
        </div>
      </div>
    </div>
  );
}

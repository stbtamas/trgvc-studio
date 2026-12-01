import type { AudioChannelModeId, AudioFadeCurveId, VisualizerConfig } from '../../types';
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
  showExtendedDsp?: boolean;
}

const STREAMING_LOUDNESS_TARGETS: ReadonlyArray<{
  id: string;
  label: string;
  lufs: number;
  ceiling: number;
}> = [
  { id: 'spotify', label: 'Spotify -14', lufs: -14, ceiling: -1.0 },
  { id: 'apple', label: 'Apple -16', lufs: -16, ceiling: -1.0 },
  { id: 'club', label: 'Club -9', lufs: -9, ceiling: -0.3 },
  { id: 'broadcast', label: 'TV -23', lufs: -23, ceiling: -1.5 },
];

const CHANNEL_MODES: ReadonlyArray<{ id: AudioChannelModeId; label: string }> = [
  { id: 'stereo', label: 'Stereo' },
  { id: 'mono', label: 'Mono Check' },
  { id: 'mid-only', label: 'Mid' },
  { id: 'side-only', label: 'Side' },
  { id: 'swap', label: 'Swap L/R' },
];

const FADE_CURVES: ReadonlyArray<{ id: AudioFadeCurveId; label: string }> = [
  { id: 'tri', label: 'Linear' },
  { id: 'qsin', label: 'S-Curve' },
  { id: 'exp', label: 'Exp' },
  { id: 'log', label: 'Log' },
];

export function AudioMasteringSection({
  audioMaster,
  onUpdateConfig,
  showExtendedDsp = true,
}: AudioMasteringSectionProps) {
  const master = normalizeAudioMaster(audioMaster);
  const updateMaster = (patch: Partial<typeof master>) =>
    onUpdateConfig({
      audioMaster: normalizeAudioMaster(master, patch),
    });

  const stereoWidth = master.stereoWidthPct ?? 100;
  const deEsser = master.deEsserAmount ?? 0;
  const tapeDrive = master.tapeDrive ?? 0;
  const loudnessTarget = master.loudnessTargetLufs ?? -14;
  const monoSubHz = master.monoSubHz ?? 0;
  const noiseGateDb = master.noiseGateDb ?? 0;
  const channelMode = master.channelMode ?? 'stereo';
  const fadeCurve = master.fadeCurve ?? 'tri';

  return (
    <div data-testid="pro-audio-editor" className="space-y-3.5">
      {/* Master Bypass Row */}
      <div className="flex items-center justify-between gap-2 p-2.5 rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border)]">
        <div className="min-w-0">
          <span className="block text-xs font-semibold text-[var(--studio-ink)]">
            Mastering Chain
          </span>
          <span className="block text-[10.5px] text-[var(--studio-ink-muted)]">
            Applied live &amp; baked into exported audio
          </span>
        </div>
        <button
          type="button"
          data-testid="audio-master-bypass-toggle"
          aria-pressed={!master.bypass}
          onClick={() => updateMaster({ bypass: !master.bypass })}
          className={`px-2.5 py-1 rounded-[4px] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 border ${
            master.bypass
              ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink-muted)] border-[var(--studio-border)]'
              : 'bg-[var(--studio-accent)]/15 text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/50'
          }`}
        >
          {master.bypass ? 'Bypassed (A)' : 'Active (B)'}
        </button>
      </div>

      {/* 1-Click Mastering Presets */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-[var(--studio-ink-secondary)]">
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
              className="px-2.5 py-2 text-left rounded-[5px] bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/50 transition-colors"
            >
              <span className="block text-[11px] font-semibold text-[var(--studio-ink)] truncate">
                {preset.name}
              </span>
              <span className="block text-[10px] text-[var(--studio-ink-muted)] truncate">
                {preset.description}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Master Output Gain & Streaming Loudness Target */}
      <div className="space-y-2.5 pt-2.5 border-t border-[var(--studio-border)]">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label htmlFor="master-gain-slider" className="text-[var(--studio-ink)] font-medium">
              Master Output Gain
            </label>
            <span
              data-testid="master-gain-readout"
              className="font-mono tabular-nums text-[11px] text-[var(--studio-accent-strong)]"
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

        <label className="flex items-center justify-between text-xs text-[var(--studio-ink)] cursor-pointer pt-0.5">
          <span className="min-w-0">
            <span className="block font-medium">
              Loudness Normalize ({loudnessTarget} LUFS)
            </span>
            <span className="block text-[10.5px] text-[var(--studio-ink-muted)]">
              Balances export volume to streaming &amp; broadcast standard
            </span>
          </span>
          <input
            type="checkbox"
            data-testid="master-normalize-checkbox"
            checked={master.normalizePeak}
            onChange={(e) => updateMaster({ normalizePeak: e.target.checked })}
            className="accent-[var(--studio-accent)] w-4 h-4 rounded shrink-0 ml-2"
          />
        </label>

        {showExtendedDsp && (
          <div className="grid grid-cols-4 gap-1">
            {STREAMING_LOUDNESS_TARGETS.map((target) => {
              const active = master.normalizePeak && loudnessTarget === target.lufs;
              return (
                <button
                  key={target.id}
                  type="button"
                  data-testid={`master-lufs-target-${target.id}`}
                  onClick={() =>
                    updateMaster({
                      normalizePeak: true,
                      loudnessTargetLufs: target.lufs,
                      truePeakCeilingDb: target.ceiling,
                    })
                  }
                  className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--studio-accent)]/18 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                      : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {target.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3-Band Mastering EQ */}
      <div className="space-y-2 pt-2.5 border-t border-[var(--studio-border)]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--studio-ink)]">
            3-Band Mastering EQ
          </span>
          {(master.bassDb !== 0 || master.midDb !== 0 || master.trebleDb !== 0) && (
            <button
              type="button"
              onClick={() => updateMaster({ bassDb: 0, midDb: 0, trebleDb: 0 })}
              className="text-[11px] text-[var(--studio-accent-strong)] hover:underline"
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
              <label htmlFor={`master-eq-${band.key}`} className="text-[var(--studio-ink-secondary)]">
                {band.label}
              </label>
              <span
                data-testid={`master-eq-${band.key}-readout`}
                className="font-mono tabular-nums text-[var(--studio-ink)]"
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

      {/* Dynamics Compressor */}
      <div className="space-y-1.5 pt-2.5 border-t border-[var(--studio-border)]">
        <span className="block text-xs font-medium text-[var(--studio-ink)]">
          Dynamics Compressor
        </span>
        <div className="grid grid-cols-2 gap-1 bg-[var(--studio-panel)] p-1 rounded-[5px] border border-[var(--studio-border)]">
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
                className={`py-1.5 px-2 rounded-[4px] text-[11px] font-medium transition-colors whitespace-nowrap border ${
                  active
                    ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border-[var(--studio-accent)]/60'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border-transparent'
                }`}
              >
                {comp.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Extended Pro Mastering DSP (Stereo Imaging, De-Esser, Tape Warmth, Mono Sub, Monitor) */}
      {showExtendedDsp && (
        <div
          data-testid="audio-extended-dsp-section"
          className="space-y-2.5 pt-2.5 border-t border-[var(--studio-border)]"
        >
          <span className="block text-xs font-medium text-[var(--studio-ink)]">
            Stereo Imaging &amp; Vocal Polish
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <label htmlFor="master-stereo-width" className="text-[var(--studio-ink-secondary)]">
                  Stereo Width
                </label>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {stereoWidth}%
                </span>
              </div>
              <input
                id="master-stereo-width"
                data-testid="master-stereo-width-slider"
                type="range"
                min={0}
                max={200}
                step={5}
                value={stereoWidth}
                onChange={(e) => updateMaster({ stereoWidthPct: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <label htmlFor="master-deesser" className="text-[var(--studio-ink-secondary)]">
                  Vocal De-Esser
                </label>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {Math.round(deEsser * 100)}%
                </span>
              </div>
              <input
                id="master-deesser"
                data-testid="master-deesser-slider"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={deEsser}
                onChange={(e) => updateMaster({ deEsserAmount: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <label htmlFor="master-tape-drive" className="text-[var(--studio-ink-secondary)]">
                  Analog Tape Warmth
                </label>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {Math.round(tapeDrive * 100)}%
                </span>
              </div>
              <input
                id="master-tape-drive"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={tapeDrive}
                onChange={(e) => updateMaster({ tapeDrive: Number(e.target.value) })}
                className="w-full studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <label htmlFor="master-mono-sub" className="text-[var(--studio-ink-secondary)]">
                  Mono Sub Crossover
                </label>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {monoSubHz > 0 ? `${monoSubHz} Hz` : 'Off'}
                </span>
              </div>
              <input
                id="master-mono-sub"
                type="range"
                min={0}
                max={200}
                step={20}
                value={monoSubHz}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  updateMaster({ monoSubHz: v > 0 && v < 60 ? 60 : v });
                }}
                className="w-full studio-slider"
              />
            </div>
          </div>

          {/* Noise Gate & Stereo Balance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <label htmlFor="master-pan-slider" className="text-[var(--studio-ink-secondary)]">
                  Stereo Balance (Pan)
                </label>
                <div className="flex items-center gap-1.5">
                  {Math.abs(master.pan) >= 0.01 && (
                    <button
                      type="button"
                      onClick={() => updateMaster({ pan: 0 })}
                      className="text-[10.5px] text-[var(--studio-accent-strong)] hover:underline"
                    >
                      Center
                    </button>
                  )}
                  <span
                    data-testid="master-pan-readout"
                    className="font-mono tabular-nums text-[var(--studio-ink)]"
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

            <div>
              <div className="flex items-center justify-between text-[11px] mb-0.5">
                <label htmlFor="master-noise-gate" className="text-[var(--studio-ink-secondary)]">
                  Noise Gate Threshold
                </label>
                <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                  {noiseGateDb < 0 ? `${noiseGateDb} dB` : 'Off'}
                </span>
              </div>
              <input
                id="master-noise-gate"
                type="range"
                min={-80}
                max={0}
                step={5}
                value={noiseGateDb}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  updateMaster({ noiseGateDb: v > -20 ? 0 : v });
                }}
                className="w-full studio-slider"
              />
            </div>
          </div>

          {/* Channel Monitoring Mode & Phase Flip */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--studio-ink-secondary)]">
                Channel Monitor
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(master.phaseInvert)}
                  onChange={(e) => updateMaster({ phaseInvert: e.target.checked })}
                  className="accent-[var(--studio-accent)]"
                />
                <span>Phase Invert (180°)</span>
              </label>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {CHANNEL_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`master-channel-mode-${m.id}`}
                  onClick={() => updateMaster({ channelMode: m.id })}
                  className={`py-1 px-1 rounded-[4px] text-[10px] font-medium border transition-colors whitespace-nowrap ${
                    channelMode === m.id
                      ? 'bg-[var(--studio-accent)]/18 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                      : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Clip Fade In, Fade Out & Curve Shape */}
      <div className="space-y-2 pt-2.5 border-t border-[var(--studio-border)]">
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <label htmlFor="master-fade-in" className="text-[var(--studio-ink-secondary)]">
                Fade In
              </label>
              <span
                data-testid="master-fade-in-readout"
                className="font-mono tabular-nums text-[var(--studio-ink)]"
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
              <label htmlFor="master-fade-out" className="text-[var(--studio-ink-secondary)]">
                Fade Out
              </label>
              <span
                data-testid="master-fade-out-readout"
                className="font-mono tabular-nums text-[var(--studio-ink)]"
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

        {showExtendedDsp && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--studio-ink-muted)]">Fade Curve</span>
            <div className="inline-flex items-center gap-1">
              {FADE_CURVES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => updateMaster({ fadeCurve: c.id })}
                  className={`px-2 py-0.5 rounded-[3px] text-[10px] font-medium border transition-colors whitespace-nowrap ${
                    fadeCurve === c.id
                      ? 'bg-[var(--studio-accent)]/18 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                      : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

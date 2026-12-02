import { useEffect, useRef, useState } from 'react';
import { Activity, Check, Hand, Play, Square, Volume2, Waves, X } from 'lucide-react';
import {
  clampMetronomeBpm,
  computeTapTempoBpm,
  dbToSafeLinearGain,
  getBeatsPerBar,
  getMetronomeIntervalMs,
  REFERENCE_TONE_PRESETS,
  type ReferenceTonePresetId,
  type TimeSignatureId,
} from '../utils/studioAudioTools';

interface StudioToolsModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectBpm: number;
  onApplyBpmToProject: (bpm: number) => void;
}

export function StudioToolsModal({
  isOpen,
  onClose,
  projectBpm,
  onApplyBpmToProject,
}: StudioToolsModalProps) {
  const [bpm, setBpm] = useState(() => clampMetronomeBpm(projectBpm || 120));
  const [timeSignature, setTimeSignature] = useState<TimeSignatureId>('4/4');
  const [metroRunning, setMetroRunning] = useState(false);
  const [activeBeat, setActiveBeat] = useState<number>(0);
  const [metroVolumeDb, setMetroVolumeDb] = useState(-16);
  const [tapTimestamps, setTapTimestamps] = useState<number[]>([]);
  const [bpmAppliedNotice, setBpmAppliedNotice] = useState(false);

  const [activeTone, setActiveTone] = useState<ReferenceTonePresetId | null>(null);
  const [toneDb, setToneDb] = useState(-18);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const metroTimerRef = useRef<number | null>(null);
  const beatIndexRef = useRef<number>(0);
  const toneSourceRef = useRef<AudioNode | null>(null);
  const toneGainRef = useRef<GainNode | null>(null);

  const ensureAudioContext = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioCtxRef.current = new Ctor();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => undefined);
    }
    return audioCtxRef.current;
  };

  const stopMetronome = () => {
    if (metroTimerRef.current !== null) {
      window.clearInterval(metroTimerRef.current);
      metroTimerRef.current = null;
    }
    setMetroRunning(false);
    setActiveBeat(0);
    beatIndexRef.current = 0;
  };

  const stopReferenceTone = () => {
    if (toneSourceRef.current) {
      try {
        if ('stop' in toneSourceRef.current && typeof (toneSourceRef.current as OscillatorNode).stop === 'function') {
          (toneSourceRef.current as OscillatorNode).stop();
        }
        toneSourceRef.current.disconnect();
      } catch {
        // Ignore already stopped source
      }
      toneSourceRef.current = null;
    }
    if (toneGainRef.current) {
      try {
        toneGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      toneGainRef.current = null;
    }
    setActiveTone(null);
  };

  // Stop all generated audio cleanly when closing modal or unmounting
  useEffect(() => {
    if (!isOpen) {
      stopMetronome();
      stopReferenceTone();
      return;
    }
    setBpm(clampMetronomeBpm(projectBpm || 120));
    setBpmAppliedNotice(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, projectBpm, onClose]);

  useEffect(() => {
    return () => {
      stopMetronome();
      stopReferenceTone();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, []);

  // Restart metronome interval when BPM or time signature changes while running
  useEffect(() => {
    if (!metroRunning || !isOpen) return;
    const beatsPerBar = getBeatsPerBar(timeSignature);
    const playClick = (beatNumber: number) => {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const isAccent = beatNumber === 1;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isAccent ? 1320 : 880, now);
      const peakGain = dbToSafeLinearGain(metroVolumeDb) * (isAccent ? 1.0 : 0.65);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    };

    const tick = () => {
      const nextBeat = (beatIndexRef.current % beatsPerBar) + 1;
      beatIndexRef.current = nextBeat;
      setActiveBeat(nextBeat);
      playClick(nextBeat);
    };

    tick();
    const intervalMs = getMetronomeIntervalMs(bpm);
    metroTimerRef.current = window.setInterval(tick, intervalMs);
    return () => {
      if (metroTimerRef.current !== null) {
        window.clearInterval(metroTimerRef.current);
        metroTimerRef.current = null;
      }
    };
  }, [metroRunning, bpm, timeSignature, metroVolumeDb, isOpen]);

  // Adjust live tone gain dynamically
  useEffect(() => {
    if (toneGainRef.current && audioCtxRef.current) {
      toneGainRef.current.gain.setTargetAtTime(
        dbToSafeLinearGain(toneDb),
        audioCtxRef.current.currentTime,
        0.02
      );
    }
  }, [toneDb]);

  if (!isOpen) return null;

  const handleTapTempo = () => {
    const now = performance.now();
    const next = [...tapTimestamps.filter((t) => now - t < 2500), now];
    setTapTimestamps(next);
    const detected = computeTapTempoBpm(next);
    if (detected !== null) {
      setBpm(detected);
      setBpmAppliedNotice(false);
    }
  };

  const handleToggleTone = (presetId: ReferenceTonePresetId) => {
    if (activeTone === presetId) {
      stopReferenceTone();
      return;
    }
    stopReferenceTone();
    const preset = REFERENCE_TONE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;

    const gain = ctx.createGain();
    gain.gain.value = dbToSafeLinearGain(toneDb);
    gain.connect(ctx.destination);
    toneGainRef.current = gain;

    if (preset.frequencyHz !== null) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = preset.frequencyHz;
      osc.connect(gain);
      osc.start();
      toneSourceRef.current = osc;
    } else {
      // Paul Kellet pink noise filter buffer (2 seconds looped)
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      noise.connect(gain);
      noise.start();
      toneSourceRef.current = noise;
    }
    setActiveTone(presetId);
  };

  const beatsPerBar = getBeatsPerBar(timeSignature);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-audio-tools-title"
      data-testid="studio-audio-tools-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden text-[var(--studio-ink)]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Activity className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="studio-audio-tools-title" className="text-sm font-semibold truncate">
                Studio Metronome &amp; Reference Calibration Utility
              </h2>
              <p className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                Tap-tempo BPM sync, click track, A440 tuning, and -18 dBFS calibration signals
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close studio audio tools"
            className="p-1.5 rounded-md text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 max-h-[80vh] overflow-y-auto studio-scroll">
          {/* Section 1: Precision Metronome & Tap Tempo */}
          <section className="p-4 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold">Precision Metronome</h3>
              <span className="font-mono text-lg font-semibold tabular-nums text-[var(--studio-accent-strong)]">
                {bpm} BPM
              </span>
            </div>

            {/* Beat Step Visualizers */}
            <div className="flex items-center gap-2" aria-label="Metronome beat indicator">
              {Array.from({ length: beatsPerBar }, (_, i) => {
                const beatNum = i + 1;
                const isLit = metroRunning && activeBeat === beatNum;
                return (
                  <div
                    key={beatNum}
                    className={`flex-1 h-2.5 rounded-sm transition-colors ${
                      isLit
                        ? beatNum === 1
                          ? 'bg-[var(--studio-accent-strong)]'
                          : 'bg-emerald-400'
                        : 'bg-[var(--studio-elevated)]'
                    }`}
                  />
                );
              })}
            </div>

            <div className="space-y-2">
              <input
                type="range"
                min={40}
                max={240}
                step={1}
                value={bpm}
                onChange={(e) => {
                  setBpm(clampMetronomeBpm(Number(e.target.value)));
                  setBpmAppliedNotice(false);
                }}
                aria-label="Metronome BPM"
                className="w-full"
              />
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="inline-flex items-center gap-1">
                  {(['4/4', '3/4', '6/8', '2/4'] as TimeSignatureId[]).map((sig) => (
                    <button
                      key={sig}
                      type="button"
                      onClick={() => setTimeSignature(sig)}
                      className={`px-2 py-1 rounded text-[11px] font-mono transition-colors ${
                        timeSignature === sig
                          ? 'bg-[var(--studio-accent)] text-white font-semibold'
                          : 'bg-[var(--studio-elevated)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      {sig}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[var(--studio-ink-muted)]">
                  {metroVolumeDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-36}
                max={-12}
                step={1}
                value={metroVolumeDb}
                onChange={(e) => setMetroVolumeDb(Number(e.target.value))}
                aria-label="Metronome level in decibels"
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="metronome-toggle-btn"
                onClick={() => (metroRunning ? stopMetronome() : setMetroRunning(true))}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors ${
                  metroRunning
                    ? 'bg-red-500/20 border border-red-400/45 text-red-200 hover:bg-red-500/30'
                    : 'bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white'
                }`}
              >
                {metroRunning ? (
                  <>
                    <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Stop Click</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Start Click</span>
                  </>
                )}
              </button>
              <button
                type="button"
                data-testid="metronome-tap-btn"
                onClick={handleTapTempo}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-xs font-medium transition-colors"
              >
                <Hand className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Tap Tempo</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="metronome-apply-bpm-btn"
              onClick={() => {
                onApplyBpmToProject(bpm);
                setBpmAppliedNotice(true);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
            >
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>
                {bpmAppliedNotice ? `Applied ${bpm} BPM to Beat Grid` : `Apply ${bpm} BPM to Project`}
              </span>
            </button>
          </section>

          {/* Section 2: Reference Calibration & Tuning Tones */}
          <section className="p-4 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Waves className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <h3 className="text-xs font-semibold">Reference Signals</h3>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--studio-ink-muted)]">
                <Volume2 className="w-3 h-3" aria-hidden="true" />
                <span>{toneDb} dBFS</span>
              </span>
            </div>

            <input
              type="range"
              min={-42}
              max={-12}
              step={1}
              value={toneDb}
              onChange={(e) => setToneDb(Number(e.target.value))}
              aria-label="Reference tone output level"
              className="w-full"
            />

            <div className="space-y-2">
              {REFERENCE_TONE_PRESETS.map((preset) => {
                const isOn = activeTone === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`ref-tone-${preset.id}`}
                    onClick={() => handleToggleTone(preset.id)}
                    className={`w-full text-left p-2.5 rounded-md border transition-colors ${
                      isOn
                        ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                        : 'bg-[var(--studio-panel)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--studio-ink)]">
                        {preset.label}
                      </span>
                      <span
                        className={`text-[10.5px] font-mono ${
                          isOn ? 'text-[var(--studio-accent-strong)] font-semibold' : 'text-[var(--studio-ink-muted)]'
                        }`}
                      >
                        {isOn ? 'Active · Click to Stop' : 'Play'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--studio-ink-muted)] mt-0.5 leading-snug">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <p className="text-[10.5px] text-[var(--studio-ink-muted)] leading-relaxed">
              Output is hard-capped at -12 dBFS for speaker and hearing safety. Audio stops automatically when this window closes.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { TimelineMarker, VisualizerConfig } from '../types';
import {
  AUDIO_COMPRESSOR_PRESETS,
  dbToLinearGain,
  normalizeAudioMaster,
} from '../utils/audioMaster';
import type { ResolvedAudioTrim } from '../utils/audioTrim';
import type { DecodedAudioData, DetectedMusicalKey } from '../utils/bpmAnalyzer';
import { DEMO_TRACK_META } from '../utils/demoAudio';
import { EMPTY_AB_LOOP, type ABLoopRegion } from '../utils/studioWorkflow';
import type { TimelinePlaybackRate } from '../utils/timelineEditor';

export interface UseAudioPlaybackParams {
  config: VisualizerConfig;
  configRef: MutableRefObject<VisualizerConfig>;
  resolvedTrimRef: MutableRefObject<ResolvedAudioTrim>;
}

export function useAudioPlayback({
  config,
  configRef,
  resolvedTrimRef,
}: UseAudioPlaybackParams) {
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('trgvc-nocturne-demo.wav');
  const [isDemoTrack, setIsDemoTrack] = useState<boolean>(true);
  const [duration, setDuration] = useState<number>(DEMO_TRACK_META.duration);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [suggestedBpm, setSuggestedBpm] = useState<number>(120);
  const [estimatedBpm, setEstimatedBpm] = useState<number>(120);
  const [detectedKey, setDetectedKey] = useState<DetectedMusicalKey | null>(null);
  const [decodedAudio, setDecodedAudio] = useState<DecodedAudioData | null>(null);
  const [fullTrackPeaks, setFullTrackPeaks] = useState<number[]>(() =>
    Array.from({ length: 72 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.28)))
  );
  const [timelinePeaks, setTimelinePeaks] = useState<number[]>(() =>
    Array.from({ length: 360 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.12)))
  );
  const [timelineMarkers, setTimelineMarkers] = useState<TimelineMarker[]>([]);
  const [playbackRate, setPlaybackRate] = useState<TimelinePlaybackRate>(1);
  const [abLoop, setAbLoop] = useState<ABLoopRegion>(EMPTY_AB_LOOP);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Web Audio graph refs (created once per audio element)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const mediaDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const highPassNodeRef = useRef<BiquadFilterNode | null>(null);
  const lowPassNodeRef = useRef<BiquadFilterNode | null>(null);
  const analysisGainNodeRef = useRef<GainNode | null>(null);

  // Pro Audio Editor audible mastering chain refs
  const masterLowShelfRef = useRef<BiquadFilterNode | null>(null);
  const masterMidPeakRef = useRef<BiquadFilterNode | null>(null);
  const masterHighShelfRef = useRef<BiquadFilterNode | null>(null);
  const masterCompressorRef = useRef<DynamicsCompressorNode | null>(null);
  const masterPannerRef = useRef<StereoPannerNode | null>(null);
  const masterGainNodeRef = useRef<GainNode | null>(null);
  const masterFadeGainRef = useRef<GainNode | null>(null);
  const beatFadeGainNodeRef = useRef<GainNode | null>(null);

  // Latest playback refs for 60fps canvas animation loop without tearing down RAF
  const isPlayingRef = useRef(isPlaying);
  const isLoopingRef = useRef(isLooping);
  const durationRef = useRef(duration);
  const abLoopRef = useRef<ABLoopRegion>(abLoop);
  isPlayingRef.current = isPlaying;
  isLoopingRef.current = isLooping;
  durationRef.current = duration;
  abLoopRef.current = abLoop;

  const ensureAudioGraph = useCallback(async (): Promise<AnalyserNode | null> => {
    const audioEl = audioRef.current;
    if (!audioEl) return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtxRef.current) {
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.82;

      const source = ctx.createMediaElementSource(audioEl);
      const mediaDest = ctx.createMediaStreamDestination();

      // Audible Pro Audio Editor mastering chain: EQ -> Compressor -> Pan -> Master Gain -> Fade Envelope
      const masterLowShelf = ctx.createBiquadFilter();
      masterLowShelf.type = 'lowshelf';
      masterLowShelf.frequency.value = 120;

      const masterMidPeak = ctx.createBiquadFilter();
      masterMidPeak.type = 'peaking';
      masterMidPeak.frequency.value = 1200;
      masterMidPeak.Q.value = 1.0;

      const masterHighShelf = ctx.createBiquadFilter();
      masterHighShelf.type = 'highshelf';
      masterHighShelf.frequency.value = 6500;

      const masterCompressor = ctx.createDynamicsCompressor();
      const masterPanner =
        typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      const masterGain = ctx.createGain();
      const masterFadeGain = ctx.createGain();
      const beatFadeGain = ctx.createGain();

      source.connect(masterLowShelf);
      masterLowShelf.connect(masterMidPeak);
      masterMidPeak.connect(masterHighShelf);
      masterHighShelf.connect(masterCompressor);
      if (masterPanner) {
        masterCompressor.connect(masterPanner);
        masterPanner.connect(masterGain);
      } else {
        masterCompressor.connect(masterGain);
      }
      masterGain.connect(masterFadeGain);
      masterFadeGain.connect(beatFadeGain);
      beatFadeGain.connect(ctx.destination);
      beatFadeGain.connect(mediaDest);

      // Dedicated Visualizer Frequency Filter chain feeding the AnalyserNode
      const highPass = ctx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = configRef.current.audioEffects.highPassHz;

      const lowPass = ctx.createBiquadFilter();
      lowPass.type = 'lowpass';
      lowPass.frequency.value = configRef.current.audioEffects.lowPassHz;

      const analysisGain = ctx.createGain();
      analysisGain.gain.value = configRef.current.audioEffects.gain;

      source.connect(highPass);
      highPass.connect(lowPass);
      lowPass.connect(analysisGain);
      analysisGain.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceNodeRef.current = source;
      mediaDestRef.current = mediaDest;
      highPassNodeRef.current = highPass;
      lowPassNodeRef.current = lowPass;
      analysisGainNodeRef.current = analysisGain;
      masterLowShelfRef.current = masterLowShelf;
      masterMidPeakRef.current = masterMidPeak;
      masterHighShelfRef.current = masterHighShelf;
      masterCompressorRef.current = masterCompressor;
      masterPannerRef.current = masterPanner;
      masterGainNodeRef.current = masterGain;
      masterFadeGainRef.current = masterFadeGain;
      beatFadeGainNodeRef.current = beatFadeGain;

      // Apply initial mastering settings immediately
      const m = normalizeAudioMaster(configRef.current.audioMaster);
      const bypassed = m.bypass;
      masterLowShelf.gain.value = bypassed ? 0 : m.bassDb;
      masterMidPeak.gain.value = bypassed ? 0 : m.midDb;
      masterHighShelf.gain.value = bypassed ? 0 : m.trebleDb;
      if (masterPanner) masterPanner.pan.value = bypassed ? 0 : m.pan;
      masterGain.gain.value = bypassed ? 1 : dbToLinearGain(m.volumeDb);
      const compSpec = AUDIO_COMPRESSOR_PRESETS[m.compressor] ?? AUDIO_COMPRESSOR_PRESETS.off;
      masterCompressor.threshold.value =
        bypassed || m.compressor === 'off' ? 0 : compSpec.thresholdDb;
      masterCompressor.ratio.value = bypassed || m.compressor === 'off' ? 1 : compSpec.ratio;
      masterCompressor.attack.value = compSpec.attackSec;
      masterCompressor.release.value = compSpec.releaseSec;
      masterCompressor.knee.value = compSpec.kneeDb;
    }

    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => undefined);
    }

    return analyserRef.current;
  }, [configRef]);

  // Sync live Visualizer Frequency Filter nodes
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    const { highPassHz, lowPassHz, gain } = config.audioEffects;

    if (highPassNodeRef.current) {
      highPassNodeRef.current.frequency.setTargetAtTime(highPassHz, now, 0.015);
    }
    if (lowPassNodeRef.current) {
      lowPassNodeRef.current.frequency.setTargetAtTime(lowPassHz, now, 0.015);
    }
    if (analysisGainNodeRef.current) {
      analysisGainNodeRef.current.gain.setTargetAtTime(gain, now, 0.015);
    }
  }, [config.audioEffects]);

  // Sync live Pro Audio Editor Mastering nodes
  useEffect(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    const m = normalizeAudioMaster(config.audioMaster);
    const bypassed = m.bypass;

    if (masterLowShelfRef.current) {
      masterLowShelfRef.current.gain.setTargetAtTime(bypassed ? 0 : m.bassDb, now, 0.02);
    }
    if (masterMidPeakRef.current) {
      masterMidPeakRef.current.gain.setTargetAtTime(bypassed ? 0 : m.midDb, now, 0.02);
    }
    if (masterHighShelfRef.current) {
      masterHighShelfRef.current.gain.setTargetAtTime(bypassed ? 0 : m.trebleDb, now, 0.02);
    }
    if (masterPannerRef.current) {
      masterPannerRef.current.pan.setTargetAtTime(bypassed ? 0 : m.pan, now, 0.02);
    }
    if (masterGainNodeRef.current) {
      masterGainNodeRef.current.gain.setTargetAtTime(
        bypassed ? 1 : dbToLinearGain(m.volumeDb),
        now,
        0.02
      );
    }
    if (masterCompressorRef.current) {
      const compSpec = AUDIO_COMPRESSOR_PRESETS[m.compressor] ?? AUDIO_COMPRESSOR_PRESETS.off;
      const activeComp = !bypassed && m.compressor !== 'off';
      masterCompressorRef.current.threshold.setTargetAtTime(
        activeComp ? compSpec.thresholdDb : 0,
        now,
        0.02
      );
      masterCompressorRef.current.ratio.setTargetAtTime(activeComp ? compSpec.ratio : 1, now, 0.02);
      masterCompressorRef.current.attack.setTargetAtTime(compSpec.attackSec, now, 0.02);
      masterCompressorRef.current.release.setTargetAtTime(compSpec.releaseSec, now, 0.02);
      masterCompressorRef.current.knee.setTargetAtTime(compSpec.kneeDb, now, 0.02);
    }
  }, [config.audioMaster]);

  const ensureAudioDestinationStream = useCallback(async (): Promise<MediaStream | null> => {
    await ensureAudioGraph();
    return mediaDestRef.current?.stream ?? null;
  }, [ensureAudioGraph]);

  const handleTogglePlay = useCallback(async () => {
    const audioEl = audioRef.current;
    if (!audioEl || !audioUrl) return;

    if (audioEl.paused) {
      await ensureAudioGraph();
      const activeTrim = resolvedTrimRef.current;
      if (
        audioEl.currentTime < activeTrim.startSec - 0.05 ||
        audioEl.currentTime >= activeTrim.endSec - 0.05
      ) {
        audioEl.currentTime = activeTrim.startSec;
        setCurrentTime(activeTrim.startSec);
      }
      await audioEl.play().catch(() => undefined);
      setIsPlaying(true);
    } else {
      audioEl.pause();
      setIsPlaying(false);
    }
  }, [audioUrl, ensureAudioGraph, resolvedTrimRef]);

  const handleSeek = useCallback((timeSec: number) => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    const max = Math.max(0, durationRef.current);
    const clamped = Math.max(0, Math.min(max, Number.isFinite(timeSec) ? timeSec : 0));
    audioEl.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const handleSeekAndPlay = useCallback(
    async (startSec: number) => {
      const audioEl = audioRef.current;
      if (!audioEl) return;
      await ensureAudioGraph();
      audioEl.currentTime = startSec;
      setCurrentTime(startSec);
      await audioEl.play();
      setIsPlaying(true);
    },
    [ensureAudioGraph]
  );

  const handlePause = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  }, []);

  const handleToggleMute = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    audioEl.muted = !audioEl.muted;
    setIsMuted(audioEl.muted);
  }, []);

  const handleToggleLoop = useCallback(() => {
    setIsLooping((prev) => !prev);
  }, []);

  return {
    audioBlob,
    setAudioBlob,
    audioUrl,
    setAudioUrl,
    fileName,
    setFileName,
    isDemoTrack,
    setIsDemoTrack,
    duration,
    setDuration,
    currentTime,
    setCurrentTime,
    isPlaying,
    setIsPlaying,
    isMuted,
    setIsMuted,
    isLooping,
    setIsLooping,
    suggestedBpm,
    setSuggestedBpm,
    estimatedBpm,
    setEstimatedBpm,
    detectedKey,
    setDetectedKey,
    decodedAudio,
    setDecodedAudio,
    fullTrackPeaks,
    setFullTrackPeaks,
    timelinePeaks,
    setTimelinePeaks,
    timelineMarkers,
    setTimelineMarkers,
    playbackRate,
    setPlaybackRate,
    abLoop,
    setAbLoop,
    abLoopRef,
    audioRef,
    audioCtxRef,
    analyserRef,
    sourceNodeRef,
    mediaDestRef,
    masterFadeGainRef,
    beatFadeGainNodeRef,
    isPlayingRef,
    isLoopingRef,
    durationRef,
    ensureAudioGraph,
    ensureAudioDestinationStream,
    handleTogglePlay,
    handleSeek,
    handleSeekAndPlay,
    handlePause,
    handleToggleMute,
    handleToggleLoop,
  };
}

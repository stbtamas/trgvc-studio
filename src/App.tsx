import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { ExportModal } from './components/ExportModal';
import { InspectorSidebar } from './components/InspectorSidebar';
import { LyricsPanel } from './components/LyricsPanel';
import { StagePreview } from './components/StagePreview';
import { TopHeader, type MobilePaneId } from './components/TopHeader';
import { WindowsInstallerModal } from './components/WindowsInstallerModal';
import { VISUALIZER_TEMPLATES } from './constants/presets';
import type { AudioMetrics, LyricCue, VisualizerConfig } from './types';
import { extractPaletteFromImage, resolveActivePalette } from './utils/albumArtPalette';
import { DEFAULT_AUDIO_EFFECTS } from './utils/audioEffects';
import { prepareAudioForTranscription } from './utils/audioTranscribePrep';
import {
  clampAudioTimeToTrim,
  DEFAULT_AUDIO_TRIM,
  resolveAudioTrimRange,
  slicePcmForTrimRange,
} from './utils/audioTrim';
import {
  DEFAULT_BACKGROUND_IMAGE_SETTINGS,
  validateBackgroundImageFile,
} from './utils/backgroundImage';
import { createBeatDetectorState, stepBeatDetector } from './utils/beatDetector';
import { computeBeatFrameHighlight, PULSE_INTENSITY_LIMITS } from './utils/beatPulseEffect';
import {
  decodeAudioForStudio,
  estimateBpmFromPcm,
  estimateKeyFromPcm,
  extractWaveformPeaksFromPcm,
  type DecodedAudioData,
  type DetectedMusicalKey,
} from './utils/bpmAnalyzer';
import { createDemoWavBlob, DEMO_LYRICS, DEMO_TRACK_META } from './utils/demoAudio';
import { DEFAULT_EXPORT_RESOLUTION } from './utils/exportResolution';
import { DEFAULT_EXPORT_AUDIO_QUALITY, DEFAULT_EXPORT_FPS } from './utils/hevcExport';
import { clampSeekTime, resolvePlaybackShortcut } from './utils/keyboard';
import { createPanelContainerVariants } from './utils/motionPresets';
import { saveProjectBackup, loadProjectBackup } from './utils/projectBackup';
import {
  DEFAULT_VISUALIZER_CHANGES,
  resolveActiveVisualizerTemplate,
} from './utils/visualizerChanges';
import { DEFAULT_VISUALIZER_OFFSET } from './utils/visualizerPosition';
import { renderLyricsOverlay, renderVisualizerFrame } from './utils/visualizerRenderer';

const INITIAL_CONFIG: VisualizerConfig = {
  template: 'radial-pulse',
  aspectRatio: '16:9',
  exportResolution: DEFAULT_EXPORT_RESOLUTION,
  exportFps: DEFAULT_EXPORT_FPS,
  exportAudioQuality: DEFAULT_EXPORT_AUDIO_QUALITY,
  exportGpuAcceleration: true,
  paletteId: 'trgvc-nocturne',
  syncWithAlbumArt: false,
  customPalette: null,
  lyricStyle: 'karaoke-glow',
  lyricPosition: 'bottom',
  showLyrics: true,
  showTrackMeta: true,
  beatSensitivity: 1.1,
  motionSmoothing: 0.6,
  pulseIntensity: PULSE_INTENSITY_LIMITS.default,
  bpmOverride: null,
  beatPhaseOffsetMs: 0,
  audioEffects: DEFAULT_AUDIO_EFFECTS,
  audioTrim: DEFAULT_AUDIO_TRIM,
  backgroundImage: DEFAULT_BACKGROUND_IMAGE_SETTINGS,
  visualizerOffset: DEFAULT_VISUALIZER_OFFSET,
  visualizerChanges: DEFAULT_VISUALIZER_CHANGES,
  trackTitle: DEMO_TRACK_META.title,
  artistName: DEMO_TRACK_META.artist,
};

export default function App() {
  const [config, setConfig] = useState<VisualizerConfig>(() => loadProjectBackup(INITIAL_CONFIG));
  const [cues, setCues] = useState<LyricCue[]>(DEMO_LYRICS);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('trgvc-nocturne-demo.wav');
  const [isDemoTrack, setIsDemoTrack] = useState<boolean>(true);
  const [duration, setDuration] = useState<number>(DEMO_TRACK_META.duration);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [suggestedBpm, setSuggestedBpm] = useState<number>(120);
  const [estimatedBpm, setEstimatedBpm] = useState<number>(120);
  const [detectedKey, setDetectedKey] = useState<DetectedMusicalKey | null>(null);
  const [decodedAudio, setDecodedAudio] = useState<DecodedAudioData | null>(null);
  const [fullTrackPeaks, setFullTrackPeaks] = useState<number[]>(() =>
    Array.from({ length: 72 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.28)))
  );
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>(() =>
    Array.from({ length: 360 }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.12)))
  );

  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [transcriptionError, setTranscriptionError] = useState<string | null>(null);
  const [transcriptionMeta, setTranscriptionMeta] = useState<string | null>('Demo Sync');

  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isWindowsInstallerOpen, setIsWindowsInstallerOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [mobilePane, setMobilePane] = useState<MobilePaneId>('stage');
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [showInspector, setShowInspector] = useState<boolean>(true);
  const [showLyricsPanel, setShowLyricsPanel] = useState<boolean>(true);
  const [inspectorRevealTick, setInspectorRevealTick] = useState<number>(0);
  const [lyricsRevealTick, setLyricsRevealTick] = useState<number>(0);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null);
  const [bgImageName, setBgImageName] = useState<string | null>(null);
  const [bgImageDimensions, setBgImageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [bgImageError, setBgImageError] = useState<string | null>(null);
  const [bgImageEl, setBgImageEl] = useState<HTMLImageElement | null>(null);
  const [isSyncingAlbumArt, setIsSyncingAlbumArt] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    setIsDesktop(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Web Audio graph refs (created once per audio element)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const mediaDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const highPassNodeRef = useRef<BiquadFilterNode | null>(null);
  const lowPassNodeRef = useRef<BiquadFilterNode | null>(null);
  const analysisGainNodeRef = useRef<GainNode | null>(null);

  const resolvedTrim = resolveAudioTrimRange(config.audioTrim, duration);

  // Latest state refs for 60fps canvas animation loop without tearing down RAF
  const configRef = useRef(config);
  const cuesRef = useRef(cues);
  const isPlayingRef = useRef(isPlaying);
  const durationRef = useRef(duration);
  const resolvedTrimRef = useRef(resolvedTrim);
  const bgImageElRef = useRef(bgImageEl);
  configRef.current = config;
  cuesRef.current = cues;
  isPlayingRef.current = isPlaying;
  durationRef.current = duration;
  resolvedTrimRef.current = resolvedTrim;
  bgImageElRef.current = bgImageEl;

  const beatStateRef = useRef(createBeatDetectorState());
  const peakCapsRef = useRef(new Float32Array(64));
  const metricsListenersRef = useRef<Set<(metrics: AudioMetrics) => void>>(new Set());
  const frequencyListenersRef = useRef<
    Set<(frequencyData: Uint8Array, sampleRate: number, isPlaying: boolean) => void>
  >(new Set());

  const subscribeBeatMetrics = useCallback((listener: (metrics: AudioMetrics) => void) => {
    metricsListenersRef.current.add(listener);
    return () => {
      metricsListenersRef.current.delete(listener);
    };
  }, []);

  const subscribeFrequencyData = useCallback(
    (listener: (frequencyData: Uint8Array, sampleRate: number, isPlaying: boolean) => void) => {
      frequencyListenersRef.current.add(listener);
      return () => {
        frequencyListenersRef.current.delete(listener);
      };
    },
    []
  );

  // Persist project configuration backup in localStorage whenever settings change
  useEffect(() => {
    saveProjectBackup(config);
  }, [config]);

  const loadBlobIntoStudio = useCallback(
    async (
      blob: Blob,
      name: string,
      meta: { title: string; artist: string; demo: boolean },
      options?: { preserveSavedFields?: boolean }
    ) => {
      const preserveSavedFields = Boolean(options?.preserveSavedFields);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      setCurrentTime(0);

      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
      setAudioBlob(blob);
      setFileName(name);
      setIsDemoTrack(meta.demo);
      setTranscriptionError(null);

      if (!preserveSavedFields) {
        setConfig((prev) => ({
          ...prev,
          bpmOverride: null,
          audioTrim: DEFAULT_AUDIO_TRIM,
          trackTitle: meta.title,
          artistName: meta.artist,
        }));
      }

      if (meta.demo) {
        setCues(DEMO_LYRICS);
        setDuration(DEMO_TRACK_META.duration);
        setTranscriptionMeta('Demo Sync');
      } else {
        setCues([]);
        setTranscriptionMeta(null);
      }

      const decoded = await decodeAudioForStudio(blob);
      setDecodedAudio(decoded);
      if (decoded) {
        if (!meta.demo && decoded.duration > 0) {
          setDuration(decoded.duration);
        }
        setFullTrackPeaks(extractWaveformPeaksFromPcm(decoded.channelData, 72));
        const activeDuration = meta.demo
          ? DEMO_TRACK_META.duration
          : decoded.duration > 0
            ? decoded.duration
            : durationRef.current;
        const activeTrim = resolveAudioTrimRange(
          preserveSavedFields ? configRef.current.audioTrim : DEFAULT_AUDIO_TRIM,
          activeDuration
        );
        const slicedPcm = slicePcmForTrimRange(decoded.channelData, decoded.sampleRate, activeTrim);
        setWaveformPeaks(extractWaveformPeaksFromPcm(slicedPcm, 360));
        const nextSuggested = estimateBpmFromPcm(slicedPcm, decoded.sampleRate);
        setSuggestedBpm(nextSuggested);
        setDetectedKey(estimateKeyFromPcm(slicedPcm, decoded.sampleRate));
        const effectiveInitialBpm =
          preserveSavedFields && configRef.current.bpmOverride !== null
            ? configRef.current.bpmOverride
            : nextSuggested;
        setEstimatedBpm(effectiveInitialBpm);
        beatStateRef.current = {
          ...createBeatDetectorState(),
          estimatedBpm: effectiveInitialBpm,
        };
        if (audioRef.current) {
          audioRef.current.currentTime = activeTrim.startSec;
          setCurrentTime(activeTrim.startSec);
        }
      } else {
        setDetectedKey(null);
      }
    },
    []
  );

  // Load deterministic demo track on mount & clean up object URLs on unmount
  useEffect(() => {
    const demoBlob = createDemoWavBlob(DEMO_TRACK_META.duration);
    void loadBlobIntoStudio(
      demoBlob,
      'trgvc-nocturne-demo.wav',
      {
        title: DEMO_TRACK_META.title,
        artist: DEMO_TRACK_META.artist,
        demo: true,
      },
      { preserveSavedFields: true }
    );
    return () => {
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
      setBgImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [loadBlobIntoStudio]);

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
      analyser.smoothingTimeConstant = 0.72;

      const source = ctx.createMediaElementSource(audioEl);
      const mediaDest = ctx.createMediaStreamDestination();

      // Keep audible playback and clip export audio clean & uncolored
      source.connect(ctx.destination);
      source.connect(mediaDest);

      // Dedicated Audio Effects chain feeding the visualizer AnalyserNode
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
    }

    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => undefined);
    }

    return analyserRef.current;
  }, []);

  // Sync live Audio Effects nodes whenever user adjusts High-Pass, Low-Pass, or Gain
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

  const ensureAudioDestinationStream = useCallback(async (): Promise<MediaStream | null> => {
    await ensureAudioGraph();
    return mediaDestRef.current?.stream ?? null;
  }, [ensureAudioGraph]);

  const drawSingleFrame = useCallback((nowMs: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const freqBuffer = new Uint8Array(512);
    const timeBuffer = new Uint8Array(512);
    const analyser = analyserRef.current;

    if (analyser && isPlayingRef.current) {
      analyser.getByteFrequencyData(freqBuffer);
      analyser.getByteTimeDomainData(timeBuffer);
    } else {
      freqBuffer.fill(0);
      timeBuffer.fill(128);
    }

    const activeConfig = configRef.current;
    const palette = resolveActivePalette(activeConfig);

    const playhead = audioRef.current ? audioRef.current.currentTime : 0;

    const metrics = stepBeatDetector(
      beatStateRef.current,
      freqBuffer,
      nowMs,
      activeConfig.beatSensitivity,
      activeConfig.motionSmoothing,
      activeConfig.bpmOverride,
      activeConfig.beatPhaseOffsetMs,
      playhead * 1000
    );

    const frameHighlight = computeBeatFrameHighlight(
      metrics,
      palette.primary,
      activeConfig.pulseIntensity
    );
    canvas.dataset.isBeat = frameHighlight.isBeatAttr;
    canvas.dataset.beatPulse = frameHighlight.beatPulseAttr;
    canvas.dataset.beatPhase = frameHighlight.beatPhaseAttr;
    canvas.dataset.pulseIntensity = frameHighlight.pulseIntensityAttr;
    canvas.dataset.beatBpm = String(metrics.estimatedBpm);
    canvas.style.borderColor = frameHighlight.borderColor;
    canvas.style.boxShadow = frameHighlight.boxShadow;

    const sampleRate = audioCtxRef.current?.sampleRate ?? 48000;

    if (metricsListenersRef.current.size > 0) {
      metricsListenersRef.current.forEach((listener) => listener(metrics));
    }
    if (frequencyListenersRef.current.size > 0) {
      frequencyListenersRef.current.forEach((listener) =>
        listener(freqBuffer, sampleRate, isPlayingRef.current)
      );
    }

    renderVisualizerFrame({
      ctx,
      width: canvas.width,
      height: canvas.height,
      currentTime: playhead,
      duration: durationRef.current,
      isPlaying: isPlayingRef.current,
      frequencyData: freqBuffer,
      timeDomainData: timeBuffer,
      metrics,
      config: activeConfig,
      palette,
      peakCaps: peakCapsRef.current,
      sampleRate,
      backgroundImage: bgImageElRef.current,
    });

    renderLyricsOverlay(
      ctx,
      canvas.width,
      canvas.height,
      playhead,
      cuesRef.current,
      metrics,
      activeConfig,
      palette
    );

    return metrics.estimatedBpm;
  }, []);

  // Draw immediately whenever configuration, cues, seek time, play state, or background image changes
  useEffect(() => {
    drawSingleFrame(performance.now());
  }, [config, cues, currentTime, isPlaying, duration, bgImageEl, drawSingleFrame]);

  // Re-analyze ONLY the trimmed PCM segment when trim start/end changes
  useEffect(() => {
    if (!decodedAudio) return;
    const slicedPcm = slicePcmForTrimRange(
      decodedAudio.channelData,
      decodedAudio.sampleRate,
      resolvedTrim
    );
    setWaveformPeaks(extractWaveformPeaksFromPcm(slicedPcm, 360));
    const nextSuggested = estimateBpmFromPcm(slicedPcm, decodedAudio.sampleRate);
    setSuggestedBpm(nextSuggested);
    setDetectedKey(estimateKeyFromPcm(slicedPcm, decodedAudio.sampleRate));
    if (configRef.current.bpmOverride === null) {
      setEstimatedBpm(nextSuggested);
      beatStateRef.current.estimatedBpm = nextSuggested;
    }

    const audioEl = audioRef.current;
    if (audioEl) {
      const clamped = clampAudioTimeToTrim(audioEl.currentTime, resolvedTrim);
      if (Math.abs(clamped - audioEl.currentTime) > 0.05) {
        audioEl.currentTime = clamped;
        setCurrentTime(clamped);
      }
    }
  }, [decodedAudio, resolvedTrim.startSec, resolvedTrim.endSec]);

  // Run 60fps Canvas Render Loop only while audio is actively playing
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastBpmUpdateMs = 0;

    const renderLoop = (nowMs: number) => {
      const audioEl = audioRef.current;
      const activeTrim = resolvedTrimRef.current;
      if (audioEl && activeTrim.endSec > 0 && audioEl.currentTime >= activeTrim.endSec) {
        audioEl.pause();
        audioEl.currentTime = activeTrim.endSec;
        setCurrentTime(activeTrim.endSec);
        setIsPlaying(false);
        return;
      }

      const bpm = drawSingleFrame(nowMs);
      if (bpm !== undefined && nowMs - lastBpmUpdateMs > 600) {
        lastBpmUpdateMs = nowMs;
        setEstimatedBpm((prev) => (prev === bpm ? prev : bpm));
      }
      if (isPlayingRef.current) {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, drawSingleFrame]);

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
  }, [audioUrl, ensureAudioGraph]);

  const handleSeek = useCallback((timeSec: number) => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    const clamped = clampAudioTimeToTrim(timeSec, resolvedTrimRef.current);
    audioEl.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const handleSeekFromStage = useCallback((relativeTimeSec: number) => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    const activeTrim = resolvedTrimRef.current;
    const clamped = clampAudioTimeToTrim(activeTrim.startSec + relativeTimeSec, activeTrim);
    audioEl.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  // Global keyboard shortcuts: Space (Play/Pause), ArrowLeft/ArrowRight (Seek), and '?' (Shortcuts)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (isExportOpen) return;

      if (e.key === 'Escape' && isShortcutsOpen) {
        e.preventDefault();
        setIsShortcutsOpen(false);
        return;
      }

      const rawTarget = e.target instanceof HTMLElement ? e.target : null;
      const action = resolvePlaybackShortcut({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        target: rawTarget
          ? {
              tagName: rawTarget.tagName,
              inputType: rawTarget instanceof HTMLInputElement ? rawTarget.type : undefined,
              isContentEditable: rawTarget.isContentEditable,
              role: rawTarget.getAttribute('role'),
              insideDialog: Boolean(rawTarget.closest('[role="dialog"], dialog')),
            }
          : null,
      });

      if (!action) return;

      if (action.type === 'toggle-shortcuts') {
        e.preventDefault();
        setIsShortcutsOpen((open) => !open);
      } else if (action.type === 'toggle-play') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (action.type === 'seek') {
        e.preventDefault();
        const current = audioRef.current ? audioRef.current.currentTime : resolvedTrimRef.current.startSec;
        const nextTime = clampSeekTime(
          current - resolvedTrimRef.current.startSec,
          action.deltaSeconds,
          resolvedTrimRef.current.trimmedDuration
        );
        handleSeekFromStage(nextTime);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isExportOpen, isShortcutsOpen, handleTogglePlay, handleSeekFromStage]);

  const handleSeekAndPlay = async (startSec: number) => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    await ensureAudioGraph();
    audioEl.currentTime = startSec;
    setCurrentTime(startSec);
    await audioEl.play();
    setIsPlaying(true);
  };

  const handlePause = () => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  };

  const handleToggleMute = () => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    audioEl.muted = !audioEl.muted;
    setIsMuted(audioEl.muted);
  };

  const handleUploadFile = async (file: File) => {
    const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
    await loadBlobIntoStudio(file, file.name, {
      title: cleanTitle || 'Uploaded Song',
      artist: 'Custom Audio',
      demo: false,
    });
  };

  const handleLoadDemo = () => {
    const demoBlob = createDemoWavBlob(DEMO_TRACK_META.duration);
    void loadBlobIntoStudio(demoBlob, 'trgvc-nocturne-demo.wav', {
      title: DEMO_TRACK_META.title,
      artist: DEMO_TRACK_META.artist,
      demo: true,
    });
  };

  const handleUploadBackgroundImage = useCallback((file: File) => {
    const check = validateBackgroundImageFile(file);
    if (!check.valid) {
      setBgImageError(check.reason);
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (!img.width && img.naturalWidth > 0) img.width = img.naturalWidth;
      if (!img.height && img.naturalHeight > 0) img.height = img.naturalHeight;
      setBgImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setBgImageName(file.name);
      setBgImageDimensions({ width: img.naturalWidth, height: img.naturalHeight });
      setBgImageError(null);
      setBgImageEl(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      setBgImageError('Could not decode this image file. Try another PNG, JPG, or WebP.');
    };
    img.src = nextUrl;
  }, []);

  const handleRemoveBackgroundImage = useCallback(() => {
    setBgImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setBgImageName(null);
    setBgImageDimensions(null);
    setBgImageError(null);
    setBgImageEl(null);
    setConfig((prev) => ({ ...prev, customPalette: null }));
  }, []);

  // Extract album art palette via node-vibrant whenever Sync with Album Art is enabled or image changes
  useEffect(() => {
    if (!config.syncWithAlbumArt || !bgImageEl) {
      setIsSyncingAlbumArt(false);
      return;
    }

    let cancelled = false;
    setIsSyncingAlbumArt(true);

    void extractPaletteFromImage(bgImageEl).then((extracted) => {
      if (cancelled) return;
      setConfig((prev) => {
        if (!prev.syncWithAlbumArt) return prev;
        return { ...prev, customPalette: extracted };
      });
      setIsSyncingAlbumArt(false);
    });

    return () => {
      cancelled = true;
    };
  }, [config.syncWithAlbumArt, bgImageEl]);

  const handleAutoGenerateLyrics = async () => {
    if (!audioBlob || isTranscribing) return;
    setIsTranscribing(true);
    setTranscriptionError(null);

    try {
      const prepared = prepareAudioForTranscription(audioBlob, fileName, decodedAudio);
      const formData = new FormData();
      formData.append('audio', prepared.blob, prepared.fileName);
      formData.append('duration', String(duration));

      const response = await fetch('/api/lyrics/transcribe', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json()) as {
        lyrics?: LyricCue[];
        detectedLanguage?: string;
        isInstrumental?: boolean;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || `Transcription failed (${response.status})`);
      }

      if (payload.isInstrumental && (!payload.lyrics || payload.lyrics.length === 0)) {
        setCues([]);
        setTranscriptionMeta('Instrumental Track');
      } else {
        setCues(payload.lyrics ?? []);
        setTranscriptionMeta(
          payload.detectedLanguage ? `Auto · ${payload.detectedLanguage}` : 'Auto-Transcribed'
        );
      }
    } catch (err) {
      setTranscriptionError(
        err instanceof Error ? err.message : 'Failed to transcribe lyrics from audio.'
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleSelectMobilePane = useCallback((pane: MobilePaneId) => {
    setMobilePane(pane);
    if (pane === 'customize') {
      setInspectorRevealTick((t) => t + 1);
    } else if (pane === 'lyrics') {
      setLyricsRevealTick((t) => t + 1);
    }
  }, []);

  const handleJumpToSection = (sectionId: string, pane: MobilePaneId) => {
    handleSelectMobilePane(pane);
    if (isDesktop) {
      if (pane === 'customize' && !showInspector) {
        setShowInspector(true);
      } else if (pane === 'lyrics' && !showLyricsPanel) {
        setShowLyricsPanel(true);
      }
    }
    window.setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const activeTemplateId = resolveActiveVisualizerTemplate(
    config.template,
    config.visualizerChanges.autoChangeMode,
    currentTime,
    config.bpmOverride ?? estimatedBpm,
    config.beatPhaseOffsetMs
  );
  const activeTemplate =
    VISUALIZER_TEMPLATES.find((t) => t.id === activeTemplateId) ?? VISUALIZER_TEMPLATES[0];
  const stageTemplateLabel =
    config.visualizerChanges.autoChangeMode === 'off'
      ? activeTemplate.name
      : `${activeTemplate.name} · Auto`;
  const activePalette = resolveActivePalette(config);

  const isInspectorVisible = isDesktop ? showInspector : mobilePane === 'customize';
  const isLyricsVisible = isDesktop ? showLyricsPanel : mobilePane === 'lyrics';
  const leftPanelVariants = createPanelContainerVariants('left', prefersReducedMotion);
  const rightPanelVariants = createPanelContainerVariants('right', prefersReducedMotion);

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="top"
        data-playing={isPlaying ? 'true' : 'false'}
        data-template={config.template}
        className="h-screen flex flex-col bg-[#07090e] text-[#f5f5f8] overflow-hidden"
      >
        {/* Hidden audio element driving Web Audio AnalyserNode */}
        <audio
          ref={audioRef}
          src={audioUrl || undefined}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => {
            const activeTrim = resolvedTrimRef.current;
            const t = e.currentTarget.currentTime;
            if (isPlayingRef.current && activeTrim.endSec > 0 && t >= activeTrim.endSec) {
              e.currentTarget.pause();
              e.currentTarget.currentTime = activeTrim.endSec;
              setCurrentTime(activeTrim.endSec);
              setIsPlaying(false);
              return;
            }
            setCurrentTime(t);
          }}
          onEnded={() => setIsPlaying(false)}
        />

        <TopHeader
          activeMobilePane={mobilePane}
          onSelectMobilePane={handleSelectMobilePane}
          onJumpToSection={handleJumpToSection}
          onOpenExport={() => {
            setIsShortcutsOpen(false);
            setIsWindowsInstallerOpen(false);
            setIsExportOpen(true);
          }}
          onOpenWindowsInstaller={() => {
            setIsShortcutsOpen(false);
            setIsExportOpen(false);
            setIsWindowsInstallerOpen(true);
          }}
          hasAudio={Boolean(audioUrl)}
        />

        <main className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Left Studio Inspector */}
          <AnimatePresence initial={false}>
            {isInspectorVisible && (
              <motion.div
                key="inspector-pane"
                initial="hidden"
                animate="visible"
                exit="exit"
                variants={leftPanelVariants}
                className="flex min-h-0 w-full md:w-auto shrink-0"
              >
                <InspectorSidebar
                  config={config}
                  duration={duration}
                  fullTrackPeaks={fullTrackPeaks}
                  suggestedBpm={suggestedBpm}
                  effectiveBpm={config.bpmOverride ?? estimatedBpm}
                  detectedKey={detectedKey}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  palettePrimary={activePalette.primary}
                  paletteSecondary={activePalette.secondary}
                  subscribeFrequencyData={subscribeFrequencyData}
                  revealTick={inspectorRevealTick}
                  onUpdateConfig={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
                  onUploadFile={handleUploadFile}
                  onLoadDemo={handleLoadDemo}
                  fileName={fileName}
                  isDemoTrack={isDemoTrack}
                  backgroundImageUrl={bgImageUrl}
                  backgroundImageName={bgImageName}
                  backgroundImageDimensions={bgImageDimensions}
                  backgroundImageError={bgImageError}
                  isSyncingAlbumArt={isSyncingAlbumArt}
                  onUploadBackgroundImage={handleUploadBackgroundImage}
                  onRemoveBackgroundImage={handleRemoveBackgroundImage}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Center Canvas Visualizer Stage (stays mounted so canvas/playback refs never drop) */}
          <div className={`${mobilePane === 'stage' ? 'flex' : 'hidden'} md:flex flex-1 min-w-0 min-h-0`}>
            <StagePreview
              canvasRef={canvasRef}
              aspectRatio={config.aspectRatio}
              exportResolution={config.exportResolution}
              isPlaying={isPlaying}
              currentTime={Math.max(0, currentTime - resolvedTrim.startSec)}
              duration={resolvedTrim.trimmedDuration}
              trimWindow={
                resolvedTrim.isTrimmed
                  ? { startSec: resolvedTrim.startSec, endSec: resolvedTrim.endSec }
                  : null
              }
              estimatedBpm={config.bpmOverride ?? estimatedBpm}
              isManualBpm={config.bpmOverride !== null}
              isMuted={isMuted}
              waveformPeaks={waveformPeaks}
              templateName={stageTemplateLabel}
              visualizerOffset={config.visualizerOffset}
              onChangeVisualizerOffset={(visualizerOffset) =>
                setConfig((prev) => ({ ...prev, visualizerOffset }))
              }
              showInspector={showInspector}
              showLyricsPanel={showLyricsPanel}
              isShortcutsOpen={isShortcutsOpen}
              onToggleShortcuts={() => setIsShortcutsOpen((v) => !v)}
              onCloseShortcuts={() => setIsShortcutsOpen(false)}
              onToggleInspector={() => setShowInspector((v) => !v)}
              onToggleLyricsPanel={() => setShowLyricsPanel((v) => !v)}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeekFromStage}
              onToggleMute={handleToggleMute}
            />
          </div>

          {/* Right Synced Lyrics Panel */}
          <AnimatePresence initial={false}>
            {isLyricsVisible && (
              <motion.div
                key="lyrics-pane"
                initial="hidden"
                animate="visible"
                exit="exit"
                variants={rightPanelVariants}
                className="flex min-h-0 w-full md:w-auto shrink-0"
              >
                <LyricsPanel
                  cues={cues}
                  currentTime={currentTime}
                  duration={duration}
                  isPlaying={isPlaying}
                  isTranscribing={isTranscribing}
                  transcriptionError={transcriptionError}
                  transcriptionMeta={transcriptionMeta}
                  hasAudio={Boolean(audioBlob)}
                  revealTick={lyricsRevealTick}
                  palettePrimary={activePalette.primary}
                  paletteSecondary={activePalette.secondary}
                  subscribeBeatMetrics={subscribeBeatMetrics}
                  onAutoGenerateLyrics={handleAutoGenerateLyrics}
                  onUpdateCues={setCues}
                  onSeek={handleSeek}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <ExportModal
          isOpen={isExportOpen}
          onClose={() => setIsExportOpen(false)}
          duration={duration}
          config={config}
          cues={cues}
          audioBlob={audioBlob}
          audioFileName={fileName}
          backgroundImage={bgImageEl}
          onChangeResolution={(exportResolution) =>
            setConfig((prev) => ({ ...prev, exportResolution }))
          }
          onChangeFps={(exportFps) =>
            setConfig((prev) => ({ ...prev, exportFps }))
          }
          onChangeAudioQuality={(exportAudioQuality) =>
            setConfig((prev) => ({ ...prev, exportAudioQuality }))
          }
          onChangeGpuAcceleration={(exportGpuAcceleration) =>
            setConfig((prev) => ({ ...prev, exportGpuAcceleration }))
          }
          onPausePlayback={handlePause}
        />

        <WindowsInstallerModal
          isOpen={isWindowsInstallerOpen}
          onClose={() => setIsWindowsInstallerOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}

import type { AudioReleaseMetadata } from './utils/audioReleaseMetadata';

export type VisualizerTemplateId =
  | 'radial-pulse'
  | 'spectrum-bars'
  | 'waveform-horizon'
  | 'kinetic-vinyl'
  | 'neon-wave'
  | 'orbit-particles'
  | 'mirror-matrix'
  | 'tunnel-rings'
  | 'filter-floor'
  | 'silk-aurora'
  | 'halo-eclipse'
  | 'harmonic-bars'
  | 'prism-crest'
  | 'starfield-ring'
  | 'cyber-grid'
  | 'dna-helix'
  | 'liquid-orb'
  | 'poly-mandala'
  | 'mirror-horizon'
  | 'liquid-halo'
  | 'studio-vu-bars';

export type VisualizerTemplateCategoryId = 'all' | 'circular' | 'spectrum' | 'waves' | 'abstract';

export type ProgressBarStyleId = 'off' | 'minimal-line' | 'pill-glow' | 'timecode-bar';

export type ProgressBarPositionId = 'bottom' | 'top';

export interface VisualizerProgressBarConfig {
  style: ProgressBarStyleId;
  position: ProgressBarPositionId;
  showTimecodes: boolean;
}

export type CinemaMirrorMode = 'off' | 'mirror-x' | 'mirror-y' | 'quad';

export type CinemaLetterboxMode = 'off' | '2.35:1' | '1.85:1';

export type WatermarkPositionId = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export type SafeAreaGuideMode = 'off' | 'broadcast-16-9' | 'reels-9-16';

export type StageGridOverlayMode = 'off' | 'thirds' | 'crosshair';

export type SafeModeResolutionCap = '720p' | '1080p';

export type GpuPerformanceProfile = 'performance' | 'balanced' | 'eco';

export type StudioThemeMode = 'dark' | 'light';

export type WorkspaceLayoutPreset = 'balanced' | 'stage-focus' | 'lyrics-focus' | 'inspector-focus';

export interface CinemaFxConfig {
  vignette: number; // 0..1
  filmGrain: number; // 0..0.6
  scanlines: number; // 0..0.65
  ambientParticles: number; // 0..1
  beatCameraShake: number; // 0..1
  beatCameraZoom: number; // 0..1
  mirrorMode: CinemaMirrorMode;
  hueShiftDeg: number; // -180..180
  saturationPct: number; // 40..180
  letterbox: CinemaLetterboxMode;
  watermarkText: string;
  watermarkOpacity: number; // 0.1..0.85
  watermarkPosition: WatermarkPositionId;
}

export type WaveformStyleId = 'auto' | 'line' | 'bars' | 'circular' | 'particles';

export type AspectRatioId = '16:9' | '9:16' | '1:1';

export type ExportResolutionId = 'hd' | 'fhd' | '2k' | '4k';

export type ExportFps = 30 | 60;

export type ExportAudioQuality = 'original' | 'aac-320';

export type ExportStreamMode = 'both' | 'video-only' | 'audio-only';

export type ExportVideoFormatId =
  | 'mp4-hevc'
  | 'mp4-h264'
  | 'webm-vp9'
  | 'mov-studio'
  | 'mov-prores'
  | 'mkv-hevc'
  | 'ts-mpeg'
  | 'gif-hq';

export type ExportAudioFormatId = 'wav' | 'flac' | 'mp3-320' | 'm4a-aac' | 'ogg';

export type VisualizerAutoChangeMode =
  | 'off'
  | 'every-15s'
  | 'every-30s'
  | 'every-16-beats'
  | 'every-32-beats';

export type TemplateTransitionType = 'none' | 'fade' | 'zoom' | 'slide';

export interface TemplateTransitionConfig {
  type: TemplateTransitionType;
  durationSec: number; // 0.15 to 2.5 seconds
}

export interface VisualizerChangesConfig {
  autoChangeMode: VisualizerAutoChangeMode;
  scale: number; // 0.5 to 3.0
  rotationDeg: number; // -180 to 180
  opacity: number; // 0.25 to 1.0
}

export type BackgroundFitMode = 'cover' | 'contain';

export interface BackgroundImageSettings {
  opacity: number; // 0.1 to 1.0
  blurPx: number; // 0 to 24
  fit: BackgroundFitMode;
}

export type LyricStyleId =
  | 'karaoke-glow'
  | 'editorial-fade'
  | 'bold-impact'
  | 'typewriter-mono'
  | 'box-highlight'
  | 'neon-outline';

export type LyricPositionId = 'bottom' | 'center' | 'top' | 'custom';

export type LyricFontWeight = 400 | 500 | 600 | 700 | 800 | 900;

export interface LyricTextAppearanceConfig {
  fontWeight: LyricFontWeight; // 400 to 900 (default 700)
  letterSpacingPx: number; // -2 to 12 px at 720p reference (default 0)
  shadowIntensity: number; // 0 to 2.0 (default 1.0)
}

export interface LyricCue {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
}

export interface PalettePreset {
  id: string;
  name: string;
  background: string;
  surface: string;
  primary: string;
  secondary: string;
  text: string;
}

export interface AudioEffectsConfig {
  highPassHz: number; // 20 to 4000 Hz
  lowPassHz: number; // 500 to 20000 Hz
  gain: number; // 0.2 to 3.0x
}

export type AudioCompressorPreset = 'off' | 'gentle' | 'broadcast' | 'club';

export type AudioFadeCurveId = 'tri' | 'qsin' | 'exp' | 'log';

export type AudioChannelModeId = 'stereo' | 'mono' | 'swap' | 'mid-only' | 'side-only';

export interface AudioMasterConfig {
  volumeDb: number; // -24 to +12 dB
  bassDb: number; // -12 to +12 dB (120 Hz low shelf)
  midDb: number; // -12 to +12 dB (1.2 kHz peaking)
  trebleDb: number; // -12 to +12 dB (6.5 kHz high shelf)
  pan: number; // -1.0 (Left) to +1.0 (Right)
  compressor: AudioCompressorPreset;
  normalizePeak: boolean;
  fadeInSec: number; // 0 to 10s
  fadeOutSec: number; // 0 to 10s
  bypass: boolean;
  // Extended Pro Audio DSP fields (all optional & backward-compatible)
  stereoWidthPct?: number; // 0 (mono) to 200 (wide), default 100
  deEsserAmount?: number; // 0 to 1, default 0
  tapeDrive?: number; // 0 to 1 analog saturation / soft-clip, default 0
  loudnessTargetLufs?: number; // -24 to -6 LUFS when normalizePeak is active, default -14
  truePeakCeilingDb?: number; // -3.0 to -0.1 dBTP, default -1.0
  monoSubHz?: number; // 0 (off) or 60..200 Hz sub-bass mono crossover
  noiseGateDb?: number; // 0 (off) or -80..-20 dBFS gate threshold
  fadeCurve?: AudioFadeCurveId; // FFmpeg afade curve shape, default 'tri'
  channelMode?: AudioChannelModeId; // stereo, mono, swap, mid-only, side-only
  phaseInvert?: boolean; // 180-degree polarity flip
}

export type BeatFadeMode = 'volume-duck' | 'visual-opacity' | 'both';

export type BeatFadeScope = 'lyric-transitions' | 'every-kick';

export interface BeatFadeConfig {
  enabled: boolean;
  mode: BeatFadeMode;
  scope: BeatFadeScope;
  depth: number; // 0.10 to 0.85 max ducking / opacity reduction
  releaseMs: number; // 80 to 600 ms smooth recovery release time
}

export interface AudioTrimRange {
  startSec: number;
  endSec: number | null; // null means full audio duration
}

export interface VisualizerOffset {
  x: number; // Normalized horizontal offset (-0.5 to +0.5 of frame width)
  y: number; // Normalized vertical offset (-0.5 to +0.5 of frame height)
}

export interface VisualizerConfig {
  template: VisualizerTemplateId;
  templateTransition: TemplateTransitionConfig;
  waveformStyle: WaveformStyleId;
  aspectRatio: AspectRatioId;
  exportResolution: ExportResolutionId;
  exportFps: ExportFps;
  exportAudioQuality: ExportAudioQuality;
  exportGpuAcceleration: boolean;
  exportSafeMode?: boolean;
  exportSafeModeMaxRes?: SafeModeResolutionCap;
  gpuPerformanceProfile?: GpuPerformanceProfile;
  paletteId: string;
  syncWithAlbumArt: boolean;
  customPalette: PalettePreset | null;
  lyricStyle: LyricStyleId;
  lyricPosition: LyricPositionId;
  lyricOffset: VisualizerOffset;
  textAppearance: LyricTextAppearanceConfig;
  showLyrics: boolean;
  showTrackMeta: boolean;
  beatSensitivity: number; // 0.5 to 2.0
  motionSmoothing: number; // 0.1 to 0.9
  outerGlowIntensity: number; // 0 to 2.0 beat-reactive breathing outer glow intensity
  motionBlurEnabled: boolean; // Toggle trailing semi-transparent previous frames on canvas
  motionBlur: number; // 0 to 0.85 visualizer motion blur trail intensity
  glowBloomEnabled: boolean; // Post-processing additive highlight bloom pass
  glowBloomIntensity: number; // 0 to 1.5 glow bloom highlight intensity
  chromaticAberrationEnabled: boolean; // Subtle RGB color-fringe lens optics on visualizer frames
  pulseIntensity: number; // 0 to 2.0 magnitude of StagePreview beat-reactive flashes
  strobeEnabled: boolean; // Optional full-opacity strobe flash on beat pulses
  strobeIntensity: number; // 0.1 to 1.0 peak strobe flash opacity
  beatPulseOverlayEnabled: boolean; // Screen-wide chromatic aberration pulse on every detected kick drum beat
  beatFade: BeatFadeConfig; // Kick-synchronized volume ducking & visual opacity transitions
  bpmOverride: number | null; // Manual BPM override (50..210) or null for Auto
  beatPhaseOffsetMs: number; // Beat-matching phase alignment offset (-250..+250 ms)
  audioEffects: AudioEffectsConfig;
  audioMaster: AudioMasterConfig;
  audioTrim: AudioTrimRange;
  backgroundImage: BackgroundImageSettings;
  visualizerOffset: VisualizerOffset;
  visualizerChanges: VisualizerChangesConfig;
  cinemaFx?: CinemaFxConfig;
  cleanOpeningGuard?: boolean; // Smoothly suppresses frame-0 beat flash/glow pop (default true)
  introFadeSec?: number; // 0..4s smooth black fade-in at video start
  outroFadeSec?: number; // 0..5s smooth black fade-out at video end
  progressBar?: VisualizerProgressBarConfig; // Built-in music progress bar overlay
  trackTitle: string;
  artistName: string;
  releaseMetadata?: AudioReleaseMetadata;
}

export interface AudioMetrics {
  bass: number; // 0..1
  mid: number; // 0..1
  treble: number; // 0..1
  overall: number; // 0..1
  isBeat: boolean;
  beatPulse: number; // 0..1 decaying envelope
  isKick?: boolean; // Dedicated low-end kick drum onset detection
  kickPulse?: number; // 0..1 decaying kick drum envelope
  estimatedBpm: number;
  beatPhase?: number; // 0..1 current phase relative to audio clock + offset
}

export interface ClipRange {
  start: number;
  end: number;
}

export interface TimelineMarker {
  id: string;
  timeSec: number;
  label: string;
}

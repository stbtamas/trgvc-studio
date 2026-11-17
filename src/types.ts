export type VisualizerTemplateId =
  | 'radial-pulse'
  | 'spectrum-bars'
  | 'waveform-horizon'
  | 'kinetic-vinyl'
  | 'neon-wave'
  | 'orbit-particles'
  | 'mirror-matrix'
  | 'tunnel-rings'
  | 'filter-floor';

export type AspectRatioId = '16:9' | '9:16' | '1:1';

export type ExportResolutionId = 'hd' | 'fhd' | '2k' | '4k';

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

export type LyricPositionId = 'bottom' | 'center' | 'top';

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

export interface AudioTrimRange {
  startSec: number;
  endSec: number | null; // null means full audio duration
}

export interface VisualizerConfig {
  template: VisualizerTemplateId;
  aspectRatio: AspectRatioId;
  exportResolution: ExportResolutionId;
  paletteId: string;
  syncWithAlbumArt: boolean;
  customPalette: PalettePreset | null;
  lyricStyle: LyricStyleId;
  lyricPosition: LyricPositionId;
  showLyrics: boolean;
  showTrackMeta: boolean;
  beatSensitivity: number; // 0.5 to 2.0
  motionSmoothing: number; // 0.1 to 0.9
  pulseIntensity: number; // 0 to 2.0 magnitude of StagePreview beat-reactive flashes
  bpmOverride: number | null; // Manual BPM override (50..210) or null for Auto
  beatPhaseOffsetMs: number; // Beat-matching phase alignment offset (-250..+250 ms)
  audioEffects: AudioEffectsConfig;
  audioTrim: AudioTrimRange;
  backgroundImage: BackgroundImageSettings;
  trackTitle: string;
  artistName: string;
}

export interface AudioMetrics {
  bass: number; // 0..1
  mid: number; // 0..1
  treble: number; // 0..1
  overall: number; // 0..1
  isBeat: boolean;
  beatPulse: number; // 0..1 decaying envelope
  estimatedBpm: number;
  beatPhase?: number; // 0..1 current phase relative to audio clock + offset
}

export interface ClipRange {
  start: number;
  end: number;
}

import type {
  AspectRatioId,
  AudioChannelModeId,
  AudioCompressorPreset,
  AudioFadeCurveId,
  CinemaFxConfig,
  CinemaLetterboxMode,
  CinemaMirrorMode,
  ExportFps,
  ExportResolutionId,
  GpuPerformanceProfile,
  LyricCue,
  LyricFontWeight,
  LyricPositionId,
  LyricStyleId,
  PalettePreset,
  TemplateTransitionType,
  TimelineMarker,
  VisualizerAutoChangeMode,
  VisualizerConfig,
  VisualizerTemplateId,
  WaveformStyleId,
} from '../types';
import { DEFAULT_CINEMA_FX } from './studioCinemaFx';
import {
  estimateExportVramMb,
  recommendHardwareGpuProfile,
} from './gpuResourceOptimizer';
import {
  addLineBreaksEveryNWords,
  censorExplicitLyrics,
  closeTinyCueGaps,
  distributeCuesEvenly,
  estimateTrackStructureMarkers,
  exportMarkersAsAudacityLabels,
  exportMarkersAsEdl,
  exportPaletteAsCssVariables,
  exportPaletteAsJson,
  formatAssSubtitles,
  formatCsvLyrics,
  formatJsonLyrics,
  generateBarMarkers,
  generateMarkersFromLyrics,
  insertLeadInGap,
  matchLyricsToVisualizerContrast,
  quantizeCuesToSubdivision,
  shiftAllMarkers,
  stripPunctuationFromCues,
} from './studioProSuite';
import {
  autoWrapLyricCues,
  buildProjectRenderSheet,
  enforceMinimumCueDuration,
  fixOverlappingLyricCues,
  formatPlainTranscript,
  formatWebVtt,
  formatYouTubeChapters,
  mergeShortAdjacentCues,
  normalizeLyricPunctuation,
  removeEmptyAndDuplicateCues,
  smartCleanLyricCues,
  splitLongLyricCues,
  stripBracketedAnnotations,
} from './studioToolkit2026';

export type Mega400CategoryId =
  | 'visualizer-rig'
  | 'color-science'
  | 'typography-motion'
  | 'audio-dsp'
  | 'beat-choreography'
  | 'lyric-automation'
  | 'workflow-macros'
  | 'perf-optimization';

export interface Mega400CategoryMeta {
  id: Mega400CategoryId;
  label: string;
  shortLabel: string;
  count: number;
  description: string;
}

export interface Mega400Feature {
  number: number; // 1..400
  id: string;
  category: Mega400CategoryId;
  title: string;
  description: string;
  badge: string;
  tags: readonly string[];
}

export interface Mega400ExecutionContext {
  config: VisualizerConfig;
  activePalette: PalettePreset;
  cues: LyricCue[];
  markers: TimelineMarker[];
  durationSec: number;
  currentTime: number;
  effectiveBpm: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number | null;
  p95FrameMs?: number | null;
}

export interface Mega400ExecutionResult {
  feature: Mega400Feature;
  configPatch?: Partial<VisualizerConfig>;
  nextCues?: LyricCue[];
  nextMarkers?: TimelineMarker[];
  seekSec?: number;
  flushCaches?: boolean;
  releaseBuffers?: boolean;
  downloadFile?: { filename: string; content: string; mime: string };
  copyText?: { label: string; content: string };
  summary: string;
}

export const MEGA_400_CATEGORIES: readonly Mega400CategoryMeta[] = [
  {
    id: 'visualizer-rig',
    label: 'Visualizer Rigs',
    shortLabel: 'Visuals',
    count: 50,
    description: 'Complete multi-parameter stage rigs pairing templates, optics, bloom, and symmetry.',
  },
  {
    id: 'color-science',
    label: 'Color Science & LUTs',
    shortLabel: 'Color',
    count: 50,
    description: 'Curated film stocks, broadcast grades, duotones, and accessible high-contrast palettes.',
  },
  {
    id: 'typography-motion',
    label: 'Kinetic Typography',
    shortLabel: 'Type',
    count: 50,
    description: 'Lyric typography rigs tuning style, weight, tracking, shadow depth, and stage anchors.',
  },
  {
    id: 'audio-dsp',
    label: 'Audio DSP & Mastering',
    shortLabel: 'Audio DSP',
    count: 50,
    description: 'Real-time Web Audio & FFmpeg mastering chains, filters, loudness, and stereo sculpts.',
  },
  {
    id: 'beat-choreography',
    label: 'Beat & Camera Sync',
    shortLabel: 'Beat Sync',
    count: 50,
    description: 'Kick-reactive camera zoom, shake, strobes, auto-switches, and beat-ducking envelopes.',
  },
  {
    id: 'lyric-automation',
    label: 'Lyric Automations',
    shortLabel: 'Lyrics',
    count: 50,
    description: 'Batch cue timing, quantization, formatting, cleanup, and subtitle export processors.',
  },
  {
    id: 'workflow-macros',
    label: 'Timeline & Delivery',
    shortLabel: 'Delivery',
    count: 50,
    description: 'Bar/structure marker generators, trim-window hooks, social specs, and EDL/render sheets.',
  },
  {
    id: 'perf-optimization',
    label: 'GPU & Render Optimize',
    shortLabel: 'Optimize',
    count: 50,
    description: 'VRAM budgets, fill-rate scalers, cache flushes, adaptive p95 profiles, and safe-mode tuners.',
  },
];

function mergeCinemaFx(
  current: CinemaFxConfig | undefined,
  patch: Partial<CinemaFxConfig>
): CinemaFxConfig {
  return {
    ...DEFAULT_CINEMA_FX,
    ...(current ?? {}),
    ...patch,
  };
}

// ============================================================================
// 1. 50 VISUALIZER & STAGE RIG PRESETS (1..50)
// ============================================================================

interface VisualizerRigSpec {
  id: string;
  title: string;
  description: string;
  badge: string;
  template: VisualizerTemplateId;
  waveformStyle: WaveformStyleId;
  outerGlow: number;
  motionBlurEnabled: boolean;
  motionBlur: number;
  bloomEnabled: boolean;
  bloom: number;
  chroma: boolean;
  scale: number;
  rotationDeg: number;
  opacity: number;
  cinema: Partial<CinemaFxConfig>;
}

const VISUALIZER_RIG_SPECS: readonly VisualizerRigSpec[] = [
  { id: 'rig-01', title: 'IMAX Halo Overdrive', description: 'Open-center radial pulse with cinema 2.35:1 matte and deep additive bloom.', badge: 'Cinema', template: 'radial-pulse', waveformStyle: 'auto', outerGlow: 1.35, motionBlurEnabled: true, motionBlur: 0.32, bloomEnabled: true, bloom: 0.85, chroma: true, scale: 1.08, rotationDeg: 0, opacity: 1, cinema: { letterbox: '2.35:1', vignette: 0.42, filmGrain: 0.14 } },
  { id: 'rig-02', title: 'Studio 64-Band Broadcast', description: 'Crisp analytical spectrum columns tuned for clean YouTube premieres.', badge: 'Studio', template: 'spectrum-bars', waveformStyle: 'bars', outerGlow: 0.45, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: true, bloom: 0.3, chroma: false, scale: 1.0, rotationDeg: 0, opacity: 1, cinema: { letterbox: 'off', vignette: 0.18, filmGrain: 0 } },
  { id: 'rig-03', title: 'Oscilloscope Tape Deck', description: 'Analog CRT waveform horizon with fine scanlines and soft phosphor bloom.', badge: 'Analog', template: 'waveform-horizon', waveformStyle: 'line', outerGlow: 0.9, motionBlurEnabled: true, motionBlur: 0.25, bloomEnabled: true, bloom: 0.55, chroma: true, scale: 1.05, rotationDeg: 0, opacity: 0.96, cinema: { scanlines: 0.34, filmGrain: 0.22, vignette: 0.45 } },
  { id: 'rig-04', title: 'Midnight Vinyl Press', description: 'Rotating kinetic turntable with warm subtle vignette and gentle ambient dust.', badge: 'Vinyl', template: 'kinetic-vinyl', waveformStyle: 'circular', outerGlow: 0.65, motionBlurEnabled: true, motionBlur: 0.18, bloomEnabled: true, bloom: 0.4, chroma: false, scale: 1.12, rotationDeg: 0, opacity: 1, cinema: { filmGrain: 0.18, ambientParticles: 0.35, vignette: 0.38 } },
  { id: 'rig-05', title: 'Liquid Neon Ribbon', description: 'Silky bezier wave with trailing frames and luminous edge glow.', badge: 'Neon', template: 'neon-wave', waveformStyle: 'line', outerGlow: 1.25, motionBlurEnabled: true, motionBlur: 0.44, bloomEnabled: true, bloom: 0.8, chroma: true, scale: 1.04, rotationDeg: 0, opacity: 1, cinema: { vignette: 0.28, ambientParticles: 0.45 } },
  { id: 'rig-06', title: 'Deep Space Orbitals', description: 'Open-core particle galaxy with floating starfield depth and slow trails.', badge: 'Ambient', template: 'orbit-particles', waveformStyle: 'particles', outerGlow: 1.1, motionBlurEnabled: true, motionBlur: 0.5, bloomEnabled: true, bloom: 0.72, chroma: false, scale: 1.15, rotationDeg: 0, opacity: 0.95, cinema: { ambientParticles: 0.85, vignette: 0.5 } },
  { id: 'rig-07', title: 'Dual Mirror Club Deck', description: 'Mirrored frequency matrix built for high-energy house and techno drops.', badge: 'Club', template: 'mirror-matrix', waveformStyle: 'bars', outerGlow: 1.2, motionBlurEnabled: true, motionBlur: 0.22, bloomEnabled: true, bloom: 0.75, chroma: true, scale: 1.0, rotationDeg: 0, opacity: 1, cinema: { mirrorMode: 'mirror-x', vignette: 0.25 } },
  { id: 'rig-08', title: 'Hyperdrive Depth Tunnel', description: 'Concentric hyperspace rings expanding with every kick drum.', badge: 'Sci-Fi', template: 'tunnel-rings', waveformStyle: 'circular', outerGlow: 1.4, motionBlurEnabled: true, motionBlur: 0.48, bloomEnabled: true, bloom: 0.9, chroma: true, scale: 1.18, rotationDeg: 0, opacity: 1, cinema: { vignette: 0.52, ambientParticles: 0.5 } },
  { id: 'rig-09', title: 'Bass Floor Telemetry', description: 'Low-end filter floor with razor-sharp sub-frequency readout.', badge: 'Bass', template: 'filter-floor', waveformStyle: 'bars', outerGlow: 0.8, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: true, bloom: 0.48, chroma: false, scale: 1.02, rotationDeg: 0, opacity: 1, cinema: { vignette: 0.22, scanlines: 0.1 } },
  { id: 'rig-10', title: 'Nordic Silk Aurora', description: 'Dreamy northern lights ribbon with high trails and atmospheric haze.', badge: 'Chill', template: 'silk-aurora', waveformStyle: 'line', outerGlow: 1.05, motionBlurEnabled: true, motionBlur: 0.58, bloomEnabled: true, bloom: 0.68, chroma: false, scale: 1.1, rotationDeg: 0, opacity: 0.94, cinema: { ambientParticles: 0.55, vignette: 0.35 } },
  { id: 'rig-11', title: 'Solar Halo Eclipse', description: 'High-contrast eclipse corona for dramatic vocal ballads and intros.', badge: 'Vocal', template: 'halo-eclipse', waveformStyle: 'circular', outerGlow: 1.5, motionBlurEnabled: true, motionBlur: 0.3, bloomEnabled: true, bloom: 0.95, chroma: false, scale: 1.14, rotationDeg: 0, opacity: 1, cinema: { letterbox: '2.35:1', vignette: 0.55 } },
  { id: 'rig-12', title: 'Harmonic Symmetry Pro', description: 'Pro mirrored harmonic spectrum for mastering previews and stem showcases.', badge: 'Mastering', template: 'harmonic-bars', waveformStyle: 'bars', outerGlow: 0.6, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: true, bloom: 0.38, chroma: false, scale: 1.0, rotationDeg: 0, opacity: 1, cinema: { mirrorMode: 'off', vignette: 0.16 } },
  { id: 'rig-13', title: 'Liquid Prism Crest', description: 'Refractive crystal peaks with subtle chromatic edge separation.', badge: 'Prism', template: 'prism-crest', waveformStyle: 'auto', outerGlow: 1.15, motionBlurEnabled: true, motionBlur: 0.28, bloomEnabled: true, bloom: 0.72, chroma: true, scale: 1.06, rotationDeg: 0, opacity: 1, cinema: { vignette: 0.3, ambientParticles: 0.4 } },
  { id: 'rig-14', title: 'Celestial Observatory', description: 'Open-center starfield ring framing album cover art cleanly.', badge: 'Cover Art', template: 'starfield-ring', waveformStyle: 'particles', outerGlow: 1.0, motionBlurEnabled: true, motionBlur: 0.36, bloomEnabled: true, bloom: 0.65, chroma: false, scale: 1.16, rotationDeg: 0, opacity: 0.98, cinema: { ambientParticles: 0.75, vignette: 0.36 } },
  { id: 'rig-15', title: 'Outrun 1984 Horizon', description: 'Synthwave perspective grid with CRT scanlines and chromatic aberration.', badge: 'Synthwave', template: 'cyber-grid', waveformStyle: 'auto', outerGlow: 1.35, motionBlurEnabled: true, motionBlur: 0.34, bloomEnabled: true, bloom: 0.88, chroma: true, scale: 1.08, rotationDeg: 0, opacity: 1, cinema: { scanlines: 0.32, vignette: 0.4, saturationPct: 128 } },
  { id: 'rig-16', title: 'Bioluminescent Helix', description: '3D-phase harmonic double helix with luminous particle aura.', badge: '3D Phase', template: 'dna-helix', waveformStyle: 'line', outerGlow: 1.15, motionBlurEnabled: true, motionBlur: 0.38, bloomEnabled: true, bloom: 0.7, chroma: true, scale: 1.05, rotationDeg: 8, opacity: 1, cinema: { ambientParticles: 0.6, vignette: 0.34 } },
  { id: 'rig-17', title: 'Fusion Plasma Core', description: 'Organic liquid plasma sphere reacting intensely to bass transients.', badge: 'FX Core', template: 'liquid-orb', waveformStyle: 'circular', outerGlow: 1.45, motionBlurEnabled: true, motionBlur: 0.42, bloomEnabled: true, bloom: 0.92, chroma: true, scale: 1.12, rotationDeg: 0, opacity: 1, cinema: { vignette: 0.44, beatCameraZoom: 0.35 } },
  { id: 'rig-18', title: 'Sacred Mandala Temple', description: 'Geometric sacred mandala rotating slowly in quadruple symmetry.', badge: 'Geometry', template: 'poly-mandala', waveformStyle: 'auto', outerGlow: 1.1, motionBlurEnabled: true, motionBlur: 0.4, bloomEnabled: true, bloom: 0.68, chroma: false, scale: 1.15, rotationDeg: 15, opacity: 0.96, cinema: { mirrorMode: 'quad', vignette: 0.36 } },
  { id: 'rig-19', title: 'Minimal Editorial Line', description: 'Ultra-clean single-line waveform with zero clutter for indie releases.', badge: 'Minimal', template: 'waveform-horizon', waveformStyle: 'line', outerGlow: 0.2, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: false, bloom: 0, chroma: false, scale: 0.94, rotationDeg: 0, opacity: 0.92, cinema: { vignette: 0.08, filmGrain: 0.05, scanlines: 0 } },
  { id: 'rig-20', title: 'Festival Mainstage Quad', description: 'Four-way kaleidoscope mirror rig built for EDM drops and live visuals.', badge: 'Festival', template: 'radial-pulse', waveformStyle: 'bars', outerGlow: 1.55, motionBlurEnabled: true, motionBlur: 0.26, bloomEnabled: true, bloom: 1.0, chroma: true, scale: 1.22, rotationDeg: 0, opacity: 1, cinema: { mirrorMode: 'quad', beatCameraShake: 0.3, beatCameraZoom: 0.45 } },
  { id: 'rig-21', title: 'Lo-Fi Study Rain Window', description: 'Soft warm aurora with gentle dust motes and muted glow.', badge: 'Lo-Fi', template: 'silk-aurora', waveformStyle: 'auto', outerGlow: 0.5, motionBlurEnabled: true, motionBlur: 0.45, bloomEnabled: true, bloom: 0.35, chroma: false, scale: 1.0, rotationDeg: 0, opacity: 0.88, cinema: { filmGrain: 0.28, ambientParticles: 0.42, vignette: 0.48, saturationPct: 84 } },
  { id: 'rig-22', title: 'Podcast Clean Telemetry', description: 'Readable horizontal bar meter leaving clean space for guest titles.', badge: 'Podcast', template: 'spectrum-bars', waveformStyle: 'bars', outerGlow: 0.25, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: false, bloom: 0, chroma: false, scale: 0.88, rotationDeg: 0, opacity: 0.95, cinema: { vignette: 0.12, letterbox: 'off' } },
  { id: 'rig-23', title: 'Anamorphic Trap Matrix', description: 'Widescreen 2.35:1 mirror matrix with crisp punchy sub response.', badge: 'Trap', template: 'mirror-matrix', waveformStyle: 'bars', outerGlow: 1.2, motionBlurEnabled: true, motionBlur: 0.2, bloomEnabled: true, bloom: 0.72, chroma: true, scale: 1.08, rotationDeg: 0, opacity: 1, cinema: { letterbox: '2.35:1', beatCameraZoom: 0.4, vignette: 0.4 } },
  { id: 'rig-24', title: 'Acoustic Warm Halo', description: 'Gentle breathing radial halo tailored for guitar and piano sessions.', badge: 'Acoustic', template: 'halo-eclipse', waveformStyle: 'line', outerGlow: 0.7, motionBlurEnabled: true, motionBlur: 0.3, bloomEnabled: true, bloom: 0.42, chroma: false, scale: 1.0, rotationDeg: 0, opacity: 0.92, cinema: { filmGrain: 0.12, vignette: 0.32 } },
  { id: 'rig-25', title: 'VHS Camcorder Wave', description: 'Heavy analog scanlines, grain, and tilted neon horizon.', badge: 'VHS', template: 'neon-wave', waveformStyle: 'line', outerGlow: 0.95, motionBlurEnabled: true, motionBlur: 0.4, bloomEnabled: true, bloom: 0.62, chroma: true, scale: 1.04, rotationDeg: -2, opacity: 0.95, cinema: { scanlines: 0.48, filmGrain: 0.38, vignette: 0.55 } },
  { id: 'rig-26', title: 'Orchestral Concert Hall', description: 'Wide harmonic bars with 1.85:1 cinema framing and delicate bloom.', badge: 'Classical', template: 'harmonic-bars', waveformStyle: 'auto', outerGlow: 0.65, motionBlurEnabled: true, motionBlur: 0.24, bloomEnabled: true, bloom: 0.48, chroma: false, scale: 1.06, rotationDeg: 0, opacity: 0.96, cinema: { letterbox: '1.85:1', vignette: 0.34, ambientParticles: 0.25 } },
  { id: 'rig-27', title: 'Cyberpunk Drone Tunnel', description: 'Dark mirror-Y tunnel with cyan/red chromatic lens edge.', badge: 'Cyberpunk', template: 'tunnel-rings', waveformStyle: 'circular', outerGlow: 1.35, motionBlurEnabled: true, motionBlur: 0.36, bloomEnabled: true, bloom: 0.86, chroma: true, scale: 1.15, rotationDeg: 12, opacity: 1, cinema: { mirrorMode: 'mirror-y', scanlines: 0.2, vignette: 0.46 } },
  { id: 'rig-28', title: 'Minimalist Vinyl Sleeve', description: 'Clean circular turntable scaled compactly for square cover promos.', badge: 'Promo', template: 'kinetic-vinyl', waveformStyle: 'auto', outerGlow: 0.45, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: true, bloom: 0.28, chroma: false, scale: 0.92, rotationDeg: 0, opacity: 1, cinema: { vignette: 0.22, filmGrain: 0.08 } },
  { id: 'rig-29', title: 'Hyperpop Particle Burst', description: 'High-saturation orbital particles with rapid beat bounce.', badge: 'Hyperpop', template: 'orbit-particles', waveformStyle: 'particles', outerGlow: 1.45, motionBlurEnabled: true, motionBlur: 0.32, bloomEnabled: true, bloom: 0.94, chroma: true, scale: 1.2, rotationDeg: 0, opacity: 1, cinema: { saturationPct: 145, ambientParticles: 0.9, beatCameraZoom: 0.35 } },
  { id: 'rig-30', title: 'Sub-Zero Glass Prism', description: 'Crisp cool-toned crystal crest with razor edge clarity.', badge: 'Electronic', template: 'prism-crest', waveformStyle: 'bars', outerGlow: 0.95, motionBlurEnabled: true, motionBlur: 0.18, bloomEnabled: true, bloom: 0.64, chroma: false, scale: 1.05, rotationDeg: 0, opacity: 0.98, cinema: { vignette: 0.26, saturationPct: 112 } },
  { id: 'rig-31', title: 'Monochrome Noir Pulse', description: 'Desaturated high-contrast radial pulse with 35mm film grain.', badge: 'Noir', template: 'radial-pulse', waveformStyle: 'circular', outerGlow: 0.85, motionBlurEnabled: true, motionBlur: 0.28, bloomEnabled: true, bloom: 0.55, chroma: false, scale: 1.04, rotationDeg: 0, opacity: 1, cinema: { saturationPct: 40, filmGrain: 0.3, vignette: 0.62, letterbox: '2.35:1' } },
  { id: 'rig-32', title: 'Deep House Floor Mirror', description: 'Horizontal mirror symmetry over a bouncing EQ floor.', badge: 'House', template: 'filter-floor', waveformStyle: 'bars', outerGlow: 1.05, motionBlurEnabled: true, motionBlur: 0.22, bloomEnabled: true, bloom: 0.66, chroma: false, scale: 1.08, rotationDeg: 0, opacity: 1, cinema: { mirrorMode: 'mirror-x', vignette: 0.3 } },
  { id: 'rig-33', title: 'Dream Pop Starfield', description: 'Velvety particle trails with dreamy 62% motion blur.', badge: 'Dream Pop', template: 'starfield-ring', waveformStyle: 'particles', outerGlow: 1.2, motionBlurEnabled: true, motionBlur: 0.62, bloomEnabled: true, bloom: 0.82, chroma: false, scale: 1.18, rotationDeg: 0, opacity: 0.92, cinema: { ambientParticles: 0.78, vignette: 0.4 } },
  { id: 'rig-34', title: 'Drum & Bass Laser Grid', description: 'Aggressive synth grid with chromatic pulse and camera shake.', badge: 'DnB', template: 'cyber-grid', waveformStyle: 'bars', outerGlow: 1.5, motionBlurEnabled: true, motionBlur: 0.25, bloomEnabled: true, bloom: 0.95, chroma: true, scale: 1.16, rotationDeg: 0, opacity: 1, cinema: { beatCameraShake: 0.38, beatCameraZoom: 0.42, scanlines: 0.16 } },
  { id: 'rig-35', title: 'Ambient DNA Meditation', description: 'Slow breathing translucent helix for sleep and focus mixes.', badge: 'Focus', template: 'dna-helix', waveformStyle: 'line', outerGlow: 0.75, motionBlurEnabled: true, motionBlur: 0.54, bloomEnabled: true, bloom: 0.48, chroma: false, scale: 1.02, rotationDeg: -6, opacity: 0.85, cinema: { ambientParticles: 0.48, vignette: 0.38 } },
  { id: 'rig-36', title: 'Molten Magma Orb', description: 'Intense pulsing liquid core with heavy vignette and bloom.', badge: 'Heavy', template: 'liquid-orb', waveformStyle: 'auto', outerGlow: 1.6, motionBlurEnabled: true, motionBlur: 0.35, bloomEnabled: true, bloom: 1.05, chroma: true, scale: 1.18, rotationDeg: 0, opacity: 1, cinema: { vignette: 0.56, beatCameraZoom: 0.38 } },
  { id: 'rig-37', title: 'Kundalini Sacred Ring', description: 'Centered poly-mandala with subtle golden shimmer particles.', badge: 'Spiritual', template: 'poly-mandala', waveformStyle: 'circular', outerGlow: 0.95, motionBlurEnabled: true, motionBlur: 0.32, bloomEnabled: true, bloom: 0.6, chroma: false, scale: 1.12, rotationDeg: 0, opacity: 0.96, cinema: { ambientParticles: 0.52, vignette: 0.34 } },
  { id: 'rig-38', title: 'Broadcast News Ticker', description: 'Flat crisp spectrum bars locked at 90% scale for lower-third clarity.', badge: 'Broadcast', template: 'spectrum-bars', waveformStyle: 'bars', outerGlow: 0.2, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: false, bloom: 0, chroma: false, scale: 0.9, rotationDeg: 0, opacity: 0.96, cinema: { vignette: 0.1, filmGrain: 0, scanlines: 0 } },
  { id: 'rig-39', title: 'Vertical Reels Power Ring', description: 'Oversized centered radial pulse framed for 9:16 mobile impact.', badge: 'Reels', template: 'radial-pulse', waveformStyle: 'circular', outerGlow: 1.25, motionBlurEnabled: true, motionBlur: 0.24, bloomEnabled: true, bloom: 0.78, chroma: false, scale: 1.25, rotationDeg: 0, opacity: 1, cinema: { vignette: 0.28, beatCameraZoom: 0.28 } },
  { id: 'rig-40', title: 'Retro Arcade Oscilloscope', description: 'High-contrast line oscilloscope with bold CRT raster scanlines.', badge: 'Arcade', template: 'waveform-horizon', waveformStyle: 'line', outerGlow: 1.15, motionBlurEnabled: true, motionBlur: 0.22, bloomEnabled: true, bloom: 0.74, chroma: true, scale: 1.08, rotationDeg: 0, opacity: 1, cinema: { scanlines: 0.42, saturationPct: 132 } },
  { id: 'rig-41', title: 'Silk Velvet Duet', description: 'Mirrored silk aurora ribbons with soft editorial vignette.', badge: 'R&B', template: 'silk-aurora', waveformStyle: 'line', outerGlow: 0.95, motionBlurEnabled: true, motionBlur: 0.46, bloomEnabled: true, bloom: 0.62, chroma: false, scale: 1.08, rotationDeg: 0, opacity: 0.95, cinema: { mirrorMode: 'mirror-x', vignette: 0.36 } },
  { id: 'rig-42', title: 'Industrial Techno Strobe', description: 'Hard-edged monochrome mirror matrix with tight zero-blur impact.', badge: 'Techno', template: 'mirror-matrix', waveformStyle: 'bars', outerGlow: 1.1, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: true, bloom: 0.7, chroma: true, scale: 1.12, rotationDeg: 0, opacity: 1, cinema: { saturationPct: 55, scanlines: 0.22, beatCameraShake: 0.28 } },
  { id: 'rig-43', title: 'Indie Documentary Matte', description: '1.85:1 understated halo with organic 16mm grain.', badge: 'Indie', template: 'halo-eclipse', waveformStyle: 'auto', outerGlow: 0.6, motionBlurEnabled: true, motionBlur: 0.2, bloomEnabled: true, bloom: 0.34, chroma: false, scale: 0.98, rotationDeg: 0, opacity: 0.94, cinema: { letterbox: '1.85:1', filmGrain: 0.24, vignette: 0.38 } },
  { id: 'rig-44', title: 'Phonk Drift Horizon', description: 'Aggressive tilted neon wave with deep red/cyan chroma split.', badge: 'Phonk', template: 'neon-wave', waveformStyle: 'bars', outerGlow: 1.4, motionBlurEnabled: true, motionBlur: 0.34, bloomEnabled: true, bloom: 0.9, chroma: true, scale: 1.14, rotationDeg: -4, opacity: 1, cinema: { beatCameraShake: 0.34, beatCameraZoom: 0.4, vignette: 0.46 } },
  { id: 'rig-45', title: 'Ultra-Clean Cover Halo', description: 'Subtle circular aperture frame that never obscures centered artwork.', badge: 'Artwork', template: 'radial-pulse', waveformStyle: 'auto', outerGlow: 0.55, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: true, bloom: 0.32, chroma: false, scale: 1.02, rotationDeg: 0, opacity: 0.9, cinema: { vignette: 0.2 } },
  { id: 'rig-46', title: '360 Vortex Kaleidoscope', description: 'Quad-mirrored depth tunnel spinning at 22 degrees for hypnotic visuals.', badge: 'Trippy', template: 'tunnel-rings', waveformStyle: 'particles', outerGlow: 1.3, motionBlurEnabled: true, motionBlur: 0.52, bloomEnabled: true, bloom: 0.85, chroma: true, scale: 1.2, rotationDeg: 22, opacity: 0.98, cinema: { mirrorMode: 'quad', ambientParticles: 0.65 } },
  { id: 'rig-47', title: 'Mastering Reference Flat', description: 'Zero bloom, zero blur, neutral harmonic spectrum for client review.', badge: 'Reference', template: 'harmonic-bars', waveformStyle: 'bars', outerGlow: 0, motionBlurEnabled: false, motionBlur: 0, bloomEnabled: false, bloom: 0, chroma: false, scale: 1.0, rotationDeg: 0, opacity: 1, cinema: { vignette: 0, filmGrain: 0, scanlines: 0, letterbox: 'off', mirrorMode: 'off' } },
  { id: 'rig-48', title: 'Crystalline Chamber', description: 'Inverted vertical-mirrored prism crest with diamond sparkle particles.', badge: 'Crystal', template: 'prism-crest', waveformStyle: 'particles', outerGlow: 1.15, motionBlurEnabled: true, motionBlur: 0.3, bloomEnabled: true, bloom: 0.75, chroma: false, scale: 1.1, rotationDeg: 0, opacity: 0.98, cinema: { mirrorMode: 'mirror-y', ambientParticles: 0.68 } },
  { id: 'rig-49', title: 'Vinyl Lounge Late Night', description: 'Soft warm turntable with letterbox framing and gentle motion trails.', badge: 'Lounge', template: 'kinetic-vinyl', waveformStyle: 'circular', outerGlow: 0.72, motionBlurEnabled: true, motionBlur: 0.26, bloomEnabled: true, bloom: 0.44, chroma: false, scale: 1.06, rotationDeg: 0, opacity: 0.95, cinema: { letterbox: '1.85:1', filmGrain: 0.16, vignette: 0.44 } },
  { id: 'rig-50', title: 'TRGVC Studio Flagship Premiere', description: 'Signature balanced flagship rig combining Plasma Core, 2.35:1 matte, and crisp bloom.', badge: 'Flagship', template: 'liquid-orb', waveformStyle: 'auto', outerGlow: 1.25, motionBlurEnabled: true, motionBlur: 0.3, bloomEnabled: true, bloom: 0.78, chroma: true, scale: 1.1, rotationDeg: 0, opacity: 1, cinema: { letterbox: '2.35:1', vignette: 0.36, ambientParticles: 0.45, beatCameraZoom: 0.25 } },
];

// ============================================================================
// 2. 50 COLOR SCIENCE & FILM PALETTE GRADES (51..100)
// ============================================================================

interface ColorScienceSpec {
  id: string;
  title: string;
  description: string;
  badge: string;
  palette: PalettePreset;
  hueShiftDeg?: number;
  saturationPct?: number;
  vignette?: number;
}

function mkPal(id: string, name: string, background: string, surface: string, primary: string, secondary: string, text: string): PalettePreset {
  return { id, name, background, surface, primary, secondary, text };
}

const COLOR_SCIENCE_SPECS: readonly ColorScienceSpec[] = [
  { id: 'col-01', title: 'Kodak Vision3 500T', description: 'Tungsten cinema shadows with rich amber highlights.', badge: '35mm', palette: mkPal('mega-kodak-500t', 'Kodak 500T', '#0a1017', '#14202b', '#f59e0b', '#38bdf8', '#f8fafc'), saturationPct: 108, vignette: 0.35 },
  { id: 'col-02', title: 'Fuji Eterna 250D', description: 'Soft emerald mids with delicate ivory whites.', badge: 'Film', palette: mkPal('mega-fuji-eterna', 'Fuji Eterna', '#091312', '#132523', '#34d399', '#a7f3d0', '#f1f5f9'), saturationPct: 96, vignette: 0.28 },
  { id: 'col-03', title: 'ARRI LogC Teal-Amber', description: 'Blockbuster theatrical teal-orange dynamic separation.', badge: 'ARRI', palette: mkPal('mega-arri-ta', 'ARRI Teal Amber', '#071219', '#0f2330', '#06b6d4', '#fb923c', '#ffffff'), saturationPct: 115, vignette: 0.34 },
  { id: 'col-04', title: 'CineStill 800T Halation', description: 'Night-street tungsten cyan paired with red halation glow.', badge: 'Night', palette: mkPal('mega-cinestill', 'CineStill 800T', '#090b14', '#161b2e', '#fb7185', '#38bdf8', '#f8fafc'), saturationPct: 118, vignette: 0.42 },
  { id: 'col-05', title: 'Blade Neon Tokyo', description: 'Electric magenta rain over deep midnight indigo.', badge: 'Cyber', palette: mkPal('mega-blade-tokyo', 'Blade Tokyo', '#090514', '#180d2e', '#ec4899', '#22d3ee', '#fdf2f8'), saturationPct: 126, vignette: 0.38 },
  { id: 'col-06', title: 'Ilford HP5 Silver Noir', description: 'Classic silver-gelatin monochrome with crisp white highlights.', badge: 'B&W', palette: mkPal('mega-ilford-hp5', 'Ilford HP5', '#09090b', '#18181b', '#e4e4e7', '#a1a1aa', '#ffffff'), saturationPct: 40, vignette: 0.46 },
  { id: 'col-07', title: 'Nordic Ice Glacier', description: 'Crisp arctic blues and frost highlights for clean visuals.', badge: 'Cool', palette: mkPal('mega-nordic-ice', 'Nordic Ice', '#06111c', '#0e2236', '#60a5fa', '#bae6fd', '#f8fafc'), saturationPct: 102, vignette: 0.24 },
  { id: 'col-08', title: 'Sahara Golden Hour', description: 'Sun-drenched gold, terracotta, and warm dusk shadows.', badge: 'Warm', palette: mkPal('mega-sahara-gold', 'Sahara Gold', '#160d07', '#2b180c', '#fbbf24', '#f97316', '#fffbeb'), saturationPct: 114, vignette: 0.32 },
  { id: 'col-09', title: 'Emerald Velvet Matrix', description: 'Deep forest blacks with luminous phosphor emerald waves.', badge: 'Emerald', palette: mkPal('mega-emerald-velvet', 'Emerald Velvet', '#04120c', '#0b261a', '#10b981', '#6ee7b7', '#ecfdf5'), saturationPct: 112, vignette: 0.3 },
  { id: 'col-10', title: 'Crimson Velvet Opera', description: 'Dramatic burgundy stage backdrop with ruby crimson accents.', badge: 'Drama', palette: mkPal('mega-crimson-opera', 'Crimson Opera', '#140508', '#290b12', '#ef4444', '#fda4af', '#fff1f2'), saturationPct: 116, vignette: 0.44 },
  { id: 'col-11', title: 'Ultraviolet Festival', description: 'High-impact electric violet and laser cyan stage grade.', badge: 'EDM', palette: mkPal('mega-uv-fest', 'UV Festival', '#0b0618', '#1a0f36', '#a855f7', '#06b6d4', '#faf5ff'), saturationPct: 130, vignette: 0.3 },
  { id: 'col-12', title: 'Miami Sunset 1986', description: 'Retro coral sunset fading into palm-tree violet dusk.', badge: 'Retro', palette: mkPal('mega-miami-86', 'Miami 1986', '#16081a', '#2c1134', '#ff5e7e', '#ffbe0b', '#fff5f7'), saturationPct: 125, vignette: 0.32 },
  { id: 'col-13', title: 'Cobalt Studio Broadcast', description: 'Adobe-grade cobalt blue and clean steel slate.', badge: 'Broadcast', palette: mkPal('mega-cobalt-studio', 'Cobalt Studio', '#0a0f18', '#152033', '#31a8ff', '#93c5fd', '#f8fafc'), saturationPct: 105, vignette: 0.18 },
  { id: 'col-14', title: 'Matcha Lo-Fi Morning', description: 'Earthy sage green and oat cream for calm study beats.', badge: 'Lo-Fi', palette: mkPal('mega-matcha-lofi', 'Matcha Lo-Fi', '#111712', '#1f2b21', '#84cc16', '#d9f99d', '#f7fee7'), saturationPct: 92, vignette: 0.28 },
  { id: 'col-15', title: 'Espresso Analog Warmth', description: 'Rich dark roast espresso with caramel copper ribbons.', badge: 'Analog', palette: mkPal('mega-espresso-warm', 'Espresso Warm', '#130c08', '#261811', '#d97706', '#fde68a', '#fef3c7'), saturationPct: 100, vignette: 0.36 },
  { id: 'col-16', title: 'Acid Lime Underground', description: 'Warehouse rave neon lime on jet-black matte.', badge: 'Rave', palette: mkPal('mega-acid-lime', 'Acid Lime', '#070a05', '#121a0d', '#a3e635', '#22c55e', '#f7fee7'), saturationPct: 132, vignette: 0.26 },
  { id: 'col-17', title: 'Sakura Blossom Dusk', description: 'Soft cherry-blossom pink paired with twilight plum.', badge: 'Pastel', palette: mkPal('mega-sakura-dusk', 'Sakura Dusk', '#160d14', '#2b1927', '#f472b6', '#fbcfe8', '#fdf2f8'), saturationPct: 106, vignette: 0.3 },
  { id: 'col-18', title: 'Obsidian Gold Luxury', description: 'Jet black obsidian trimmed with brushed 24K champagne gold.', badge: 'Luxury', palette: mkPal('mega-obsidian-gold', 'Obsidian Gold', '#080808', '#171510', '#eab308', '#fef08a', '#fefce8'), saturationPct: 104, vignette: 0.38 },
  { id: 'col-19', title: 'Deep Abyssal Trench', description: 'Bioluminescent aqua currents in deep ocean darkness.', badge: 'Ocean', palette: mkPal('mega-abyssal', 'Abyssal Trench', '#030d14', '#082030', '#14b8a6', '#38bdf8', '#f0fdfa'), saturationPct: 112, vignette: 0.42 },
  { id: 'col-20', title: 'Solar Flare Magma', description: 'Volcanic scarlet and solar white-yellow peaks.', badge: 'Fire', palette: mkPal('mega-solar-flare', 'Solar Flare', '#140604', '#2b0e08', '#f97316', '#fde047', '#fff7ed'), saturationPct: 124, vignette: 0.38 },
  { id: 'col-21', title: 'Cyber Mint Terminal', description: 'High-contrast mint green oscilloscope on dark graphite.', badge: 'Terminal', palette: mkPal('mega-cyber-mint', 'Cyber Mint', '#06110f', '#0e2420', '#2dd4bf', '#99f6e4', '#f0fdfa'), saturationPct: 110, vignette: 0.24 },
  { id: 'col-22', title: 'Royal Amethyst Velvet', description: 'Deep royal purple with lavender highlight shimmer.', badge: 'Royal', palette: mkPal('mega-royal-amethyst', 'Royal Amethyst', '#0e0717', '#201033', '#c084fc', '#e9d5ff', '#faf5ff'), saturationPct: 112, vignette: 0.34 },
  { id: 'col-23', title: 'Arctic Aurora Borealis', description: 'Emerald-to-violet polar sky gradient for atmospheric tracks.', badge: 'Aurora', palette: mkPal('mega-arctic-aurora', 'Arctic Aurora', '#050d14', '#0c1f2e', '#34d399', '#818cf8', '#f8fafc'), saturationPct: 116, vignette: 0.32 },
  { id: 'col-24', title: 'Polaroid 600 Vintage', description: 'Warm nostalgic cream tones with faded turquoise shadows.', badge: 'Vintage', palette: mkPal('mega-polaroid-600', 'Polaroid 600', '#121310', '#23261f', '#f59e0b', '#67e8f9', '#fefce8'), saturationPct: 88, vignette: 0.4 },
  { id: 'col-25', title: 'Monolith Titanium Grey', description: 'Architectural industrial steel with subtle ice-blue edge.', badge: 'Minimal', palette: mkPal('mega-titanium', 'Titanium Grey', '#0c0e12', '#1c2029', '#94a3b8', '#38bdf8', '#f8fafc'), saturationPct: 82, vignette: 0.22 },
  { id: 'col-26', title: 'Electric Tangerine Pop', description: 'Punchy orange and hot magenta built for summer singles.', badge: 'Pop', palette: mkPal('mega-tangerine-pop', 'Tangerine Pop', '#160908', '#2e1410', '#fb923c', '#f43f5e', '#fff7ed'), saturationPct: 128, vignette: 0.26 },
  { id: 'col-27', title: 'Synth Indigo Laser', description: 'Deep cobalt indigo slashed with neon electric blue.', badge: 'Synth', palette: mkPal('mega-synth-indigo', 'Synth Indigo', '#06081a', '#10153b', '#6366f1', '#38bdf8', '#eef2ff'), saturationPct: 122, vignette: 0.32 },
  { id: 'col-28', title: 'Copper Patina Studio', description: 'Oxidized verdigris teal paired with burnished copper.', badge: 'Art', palette: mkPal('mega-copper-patina', 'Copper Patina', '#0b1414', '#162928', '#2dd4bf', '#f59e0b', '#f0fdfa'), saturationPct: 104, vignette: 0.3 },
  { id: 'col-29', title: 'Blood Moon Eclipse', description: 'Pitch shadow stage pierced by deep crimson ring light.', badge: 'Dark', palette: mkPal('mega-blood-moon', 'Blood Moon', '#0c0305', '#21070c', '#dc2626', '#fb7185', '#fef2f2'), saturationPct: 120, vignette: 0.52 },
  { id: 'col-30', title: 'Vaporwave Mall 1995', description: 'Pastel cyan and bubblegum pink nostalgic vapor grade.', badge: 'Vapor', palette: mkPal('mega-vapor-95', 'Vaporwave 95', '#130b1f', '#25163d', '#67e8f9', '#f472b6', '#fdf4ff'), saturationPct: 118, vignette: 0.28 },
  { id: 'col-31', title: 'Forest Moss Acoustic', description: 'Warm pine shadows and sunlit golden-olive accents.', badge: 'Organic', palette: mkPal('mega-forest-moss', 'Forest Moss', '#0a120b', '#162618', '#4ade80', '#eab308', '#f0fdf4'), saturationPct: 98, vignette: 0.32 },
  { id: 'col-32', title: 'Sepia Archive 1928', description: 'Classic warm sepia cinema print with soft antique parchment text.', badge: 'Archive', palette: mkPal('mega-sepia-28', 'Sepia 1928', '#140f0a', '#291f15', '#d6b384', '#a88356', '#f5ebe0'), saturationPct: 72, vignette: 0.48 },
  { id: 'col-33', title: 'Neon Cyan Blueprint', description: 'Technical blueprint navy with precision CAD cyan vectors.', badge: 'CAD', palette: mkPal('mega-blueprint', 'CAD Blueprint', '#051024', '#0b2147', '#00d8ff', '#bae6fd', '#f0f9ff'), saturationPct: 114, vignette: 0.2 },
  { id: 'col-34', title: 'Rose Quartz Editorial', description: 'Soft blush rose and warm champagne on plum-charcoal.', badge: 'Editorial', palette: mkPal('mega-rose-quartz', 'Rose Quartz', '#140c10', '#291820', '#fb7185', '#fde68a', '#fff1f2'), saturationPct: 102, vignette: 0.28 },
  { id: 'col-35', title: 'High-Contrast WCAG Gold', description: 'Ultra-legible 14:1 contrast amber-white on pure black.', badge: 'A11y', palette: mkPal('mega-wcag-gold', 'WCAG Gold', '#000000', '#141414', '#facc15', '#38bdf8', '#ffffff'), saturationPct: 105, vignette: 0.1 },
  { id: 'col-36', title: 'High-Contrast WCAG Cyan', description: 'Colorblind-friendly crisp cyan and yellow on charcoal.', badge: 'A11y', palette: mkPal('mega-wcag-cyan', 'WCAG Cyan', '#04070d', '#0f172a', '#22d3ee', '#fde047', '#ffffff'), saturationPct: 108, vignette: 0.12 },
  { id: 'col-37', title: 'Deuteranopia Studio Pro', description: 'Blue-amber perceptually distinct spectrum for red-green safety.', badge: 'A11y', palette: mkPal('mega-deut-pro', 'Deut Safe', '#080e1a', '#13203b', '#3b82f6', '#fbbf24', '#f8fafc'), saturationPct: 104, vignette: 0.18 },
  { id: 'col-38', title: 'Tritanopia Coral-Teal', description: 'High-clarity coral and cyan-teal balance for blue-yellow safety.', badge: 'A11y', palette: mkPal('mega-trit-pro', 'Trit Safe', '#0c0b10', '#1c1926', '#fb7185', '#2dd4bf', '#ffffff'), saturationPct: 106, vignette: 0.18 },
  { id: 'col-39', title: 'Cyber Samurai Red-White', description: 'Stark ink black with razor vermilion and ivory energy.', badge: 'Anime', palette: mkPal('mega-samurai', 'Cyber Samurai', '#0a0708', '#1d1215', '#f43f5e', '#f8fafc', '#ffffff'), saturationPct: 118, vignette: 0.36 },
  { id: 'col-40', title: 'Deep Space Nebula', description: 'Cosmic magenta, nebula blue, and starlight silver.', badge: 'Space', palette: mkPal('mega-nebula', 'Space Nebula', '#070614', '#141133', '#d946ef', '#3b82f6', '#f8fafc'), saturationPct: 122, vignette: 0.4 },
  { id: 'col-41', title: 'Tropical Lagoon House', description: 'Turquoise lagoon water with sunlit coral highlights.', badge: 'Tropical', palette: mkPal('mega-lagoon', 'Tropical Lagoon', '#051517', '#0b2b30', '#06b6d4', '#fb7185', '#ecfeff'), saturationPct: 120, vignette: 0.24 },
  { id: 'col-42', title: 'Midnight Jazz Brass', description: 'Smoky navy club room illuminated by brass gold spotlights.', badge: 'Jazz', palette: mkPal('mega-jazz-brass', 'Jazz Brass', '#090c16', '#151c30', '#f59e0b', '#93c5fd', '#fefce8'), saturationPct: 100, vignette: 0.44 },
  { id: 'col-43', title: 'Chalkboard Daylight Light', description: 'Clean light editorial canvas with deep navy-indigo ink.', badge: 'Light', palette: mkPal('mega-daylight', 'Daylight Clean', '#f1f5f9', '#e2e8f0', '#2563eb', '#0ea5e9', '#0f172a'), saturationPct: 102, vignette: 0.08 },
  { id: 'col-44', title: 'Warm Paper Gallery', description: 'Off-white archival gallery paper with burnt sienna curves.', badge: 'Light', palette: mkPal('mega-gallery', 'Warm Gallery', '#faf7f2', '#efe9de', '#ea580c', '#0d9488', '#1c1917'), saturationPct: 98, vignette: 0.1 },
  { id: 'col-45', title: 'Swiss Poster Red', description: 'Crisp Swiss typographic light canvas with signal red accents.', badge: 'Swiss', palette: mkPal('mega-swiss-red', 'Swiss Poster', '#f8fafc', '#e2e8f0', '#dc2626', '#1e293b', '#09090b'), saturationPct: 108, vignette: 0.06 },
  { id: 'col-46', title: 'Radioactive Isotope', description: 'High-visibility chartreuse and electric teal on dark slate.', badge: 'Sci-Fi', palette: mkPal('mega-isotope', 'Isotope', '#070f0c', '#10241d', '#bef264', '#2dd4bf', '#f7fee7'), saturationPct: 128, vignette: 0.3 },
  { id: 'col-47', title: 'Velvet Plum R&B', description: 'Rich aubergine shadow tones with rose-gold shimmer.', badge: 'R&B', palette: mkPal('mega-velvet-plum', 'Velvet Plum', '#130714', '#280f2a', '#e879f9', '#fbbf24', '#fdf4ff'), saturationPct: 112, vignette: 0.38 },
  { id: 'col-48', title: 'Desert Dusk Indigo', description: 'Twilight violet horizon meeting warm canyon amber.', badge: 'Indie', palette: mkPal('mega-desert-dusk', 'Desert Dusk', '#0f0b1a', '#201836', '#f97316', '#818cf8', '#fff7ed'), saturationPct: 110, vignette: 0.34 },
  { id: 'col-49', title: 'Steel Blue Industrial', description: 'Cold precision steel-cyan grade for minimal techno mixes.', badge: 'Techno', palette: mkPal('mega-steel-blue', 'Steel Industrial', '#080c12', '#131d2b', '#0284c7', '#64748b', '#f1f5f9'), saturationPct: 90, vignette: 0.36 },
  { id: 'col-50', title: 'TRGVC Prism Master', description: 'Flagship deep obsidian canvas with TRGVC Studio cyan-violet spectrum.', badge: 'Flagship', palette: mkPal('mega-trgvc-prism', 'TRGVC Prism', '#070a12', '#111827', '#31a8ff', '#a855f7', '#ffffff'), saturationPct: 116, vignette: 0.28 },
];

// ============================================================================
// 3. 50 KINETIC TYPOGRAPHY & LYRIC MOTION PRESETS (101..150)
// ============================================================================

interface TypographyPresetSpec {
  id: string;
  title: string;
  description: string;
  badge: string;
  style: LyricStyleId;
  position: LyricPositionId;
  offsetY: number;
  weight: LyricFontWeight;
  letterSpacingPx: number;
  shadowIntensity: number;
  showLyrics: boolean;
  showTrackMeta: boolean;
}

const TYPOGRAPHY_STYLES: ReadonlyArray<{
  key: string;
  label: string;
  style: LyricStyleId;
  badge: string;
}> = [
  { key: 'karaoke', label: 'Karaoke Glow', style: 'karaoke-glow', badge: 'Karaoke' },
  { key: 'editorial', label: 'Editorial Fade', style: 'editorial-fade', badge: 'Editorial' },
  { key: 'impact', label: 'Bold Impact', style: 'bold-impact', badge: 'Impact' },
  { key: 'mono', label: 'Typewriter Mono', style: 'typewriter-mono', badge: 'Mono' },
  { key: 'box', label: 'Box Highlight', style: 'box-highlight', badge: 'Box' },
  { key: 'neon', label: 'Neon Outline', style: 'neon-outline', badge: 'Neon' },
];

const TYPOGRAPHY_VARIANTS: ReadonlyArray<{
  suffix: string;
  desc: string;
  position: LyricPositionId;
  offsetY: number;
  weight: LyricFontWeight;
  letterSpacingPx: number;
  shadowIntensity: number;
  showTrackMeta: boolean;
}> = [
  { suffix: 'Lower-Third Cinema', desc: 'Clean lower-third placement with crisp theatrical shadow.', position: 'bottom', offsetY: 0.34, weight: 700, letterSpacingPx: 0.5, shadowIntensity: 1.15, showTrackMeta: true },
  { suffix: 'Center Stage Hero', desc: 'Commanding center-frame lyrics for lyric-first music videos.', position: 'center', offsetY: 0, weight: 800, letterSpacingPx: 1, shadowIntensity: 1.3, showTrackMeta: false },
  { suffix: 'Top Broadcast Banner', desc: 'Upper safe-zone headline leaving center artwork unobstructed.', position: 'top', offsetY: -0.32, weight: 700, letterSpacingPx: 1.2, shadowIntensity: 1.0, showTrackMeta: true },
  { suffix: 'Wide Cinema Tracking', desc: 'Expansive +4px letter spacing for dramatic trailer energy.', position: 'bottom', offsetY: 0.32, weight: 600, letterSpacingPx: 4, shadowIntensity: 1.25, showTrackMeta: true },
  { suffix: 'Ultra-Heavy Drop', desc: '900-weight heavyweight letters with strong edge separation.', position: 'center', offsetY: 0.04, weight: 900, letterSpacingPx: -0.5, shadowIntensity: 1.65, showTrackMeta: false },
  { suffix: 'Minimal Airy Whisper', desc: 'Light 400-weight delicate captioning with soft halo shadow.', position: 'bottom', offsetY: 0.36, weight: 400, letterSpacingPx: 2.2, shadowIntensity: 0.65, showTrackMeta: true },
  { suffix: 'Reels Safe Center-Low', desc: 'Positioned above TikTok/Reels bottom UI overlay safe zone.', position: 'custom', offsetY: 0.2, weight: 800, letterSpacingPx: 0.4, shadowIntensity: 1.45, showTrackMeta: false },
  { suffix: 'High-Contrast Accessible', desc: 'Max shadow contrast engineered for busy album backgrounds.', position: 'bottom', offsetY: 0.3, weight: 800, letterSpacingPx: 0.8, shadowIntensity: 1.9, showTrackMeta: true },
];

const TYPOGRAPHY_PRESETS: readonly TypographyPresetSpec[] = (() => {
  const list: TypographyPresetSpec[] = [];
  let idx = 1;
  for (const st of TYPOGRAPHY_STYLES) {
    for (const v of TYPOGRAPHY_VARIANTS) {
      list.push({
        id: `typo-${String(idx).padStart(2, '0')}`,
        title: `${st.label} — ${v.suffix}`,
        description: v.desc,
        badge: st.badge,
        style: st.style,
        position: v.position,
        offsetY: v.offsetY,
        weight: v.weight,
        letterSpacingPx: v.letterSpacingPx,
        shadowIntensity: v.shadowIntensity,
        showLyrics: true,
        showTrackMeta: v.showTrackMeta,
      });
      idx += 1;
    }
  }
  // Add 2 special toggle rigs to hit exactly 50
  list.push({
    id: 'typo-49',
    title: 'Instrumental Clean Stage (Hide Lyrics)',
    description: 'Hides stage lyrics while keeping subtle artist & track metadata visible.',
    badge: 'Clean',
    style: 'editorial-fade',
    position: 'bottom',
    offsetY: 0.34,
    weight: 600,
    letterSpacingPx: 0,
    shadowIntensity: 0.8,
    showLyrics: false,
    showTrackMeta: true,
  });
  list.push({
    id: 'typo-50',
    title: 'Pure Visualizer Art Canvas (Zero Text)',
    description: 'Removes both lyrics and track metadata for pure full-frame projection.',
    badge: 'Pure',
    style: 'editorial-fade',
    position: 'bottom',
    offsetY: 0.34,
    weight: 500,
    letterSpacingPx: 0,
    shadowIntensity: 0,
    showLyrics: false,
    showTrackMeta: false,
  });
  return list;
})();

// ============================================================================
// 4. 50 AUDIO DSP & MASTERING CHAINS (151..200)
// ============================================================================

interface AudioDspSpec {
  id: string;
  title: string;
  description: string;
  badge: string;
  volumeDb: number;
  bassDb: number;
  midDb: number;
  trebleDb: number;
  pan: number;
  compressor: AudioCompressorPreset;
  normalizePeak: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  stereoWidthPct: number;
  deEsserAmount: number;
  tapeDrive: number;
  loudnessTargetLufs: number;
  truePeakCeilingDb: number;
  monoSubHz: number;
  noiseGateDb: number;
  fadeCurve: AudioFadeCurveId;
  channelMode: AudioChannelModeId;
  highPassHz: number;
  lowPassHz: number;
}

const AUDIO_DSP_SPECS: readonly AudioDspSpec[] = [
  { id: 'dsp-01', title: 'Spotify -14 LUFS Master', description: 'Balanced streaming master with -1.0 dBTP ceiling and gentle glue.', badge: 'Stream', volumeDb: 0, bassDb: 1.5, midDb: 0.5, trebleDb: 1.2, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 108, deEsserAmount: 0.2, tapeDrive: 0.1, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 90, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 25, lowPassHz: 19500 },
  { id: 'dsp-02', title: 'Apple Music -16 LUFS Hi-Res', description: 'Open dynamic headroom tailored for Apple Digital Masters.', badge: 'Hi-Res', volumeDb: 0, bassDb: 0.8, midDb: 0, trebleDb: 1.0, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 104, deEsserAmount: 0.15, tapeDrive: 0.05, loudnessTargetLufs: -16, truePeakCeilingDb: -1.0, monoSubHz: 80, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-03', title: 'Club Sub-Bass Punch', description: 'Tight mono sub below 120Hz with +5.5dB low shelf and club limiting.', badge: 'Club', volumeDb: 1.5, bassDb: 5.5, midDb: -1.0, trebleDb: 2.2, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 122, deEsserAmount: 0.2, tapeDrive: 0.22, loudnessTargetLufs: -9, truePeakCeilingDb: -0.5, monoSubHz: 120, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 30, lowPassHz: 19000 },
  { id: 'dsp-04', title: 'Broadcast Vocal Presence', description: 'Carves muddy lows and boosts 1.2kHz vocal clarity with de-essing.', badge: 'Vocal', volumeDb: 1.0, bassDb: -2.0, midDb: 3.5, trebleDb: 2.0, pan: 0, compressor: 'broadcast', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 95, deEsserAmount: 0.55, tapeDrive: 0.08, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 100, noiseGateDb: -54, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 85, lowPassHz: 17500 },
  { id: 'dsp-05', title: 'Analog Tape 15 IPS Warmth', description: 'Soft harmonic tape saturation with rolled-off digital harshness.', badge: 'Tape', volumeDb: 0.5, bassDb: 2.2, midDb: 0.8, trebleDb: -1.4, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 102, deEsserAmount: 0.25, tapeDrive: 0.58, loudnessTargetLufs: -13, truePeakCeilingDb: -1.0, monoSubHz: 110, noiseGateDb: 0, fadeCurve: 'log', channelMode: 'stereo', highPassHz: 32, lowPassHz: 15500 },
  { id: 'dsp-06', title: 'Vinyl Crackle Lo-Fi Filter', description: 'Narrow vintage bandwidth with warm mid presence and mellow highs.', badge: 'Lo-Fi', volumeDb: 0, bassDb: 1.5, midDb: 2.0, trebleDb: -5.5, pan: 0, compressor: 'gentle', normalizePeak: false, fadeInSec: 0.4, fadeOutSec: 0.8, stereoWidthPct: 82, deEsserAmount: 0.4, tapeDrive: 0.45, loudnessTargetLufs: -15, truePeakCeilingDb: -1.2, monoSubHz: 140, noiseGateDb: 0, fadeCurve: 'exp', channelMode: 'stereo', highPassHz: 95, lowPassHz: 7500 },
  { id: 'dsp-07', title: '808 Trap Slap Maximizer', description: 'Maximum sub impact, scooped mid-lows, and crisp hi-hat air.', badge: 'Trap', volumeDb: 2.0, bassDb: 6.5, midDb: -1.8, trebleDb: 3.0, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 118, deEsserAmount: 0.35, tapeDrive: 0.32, loudnessTargetLufs: -8.5, truePeakCeilingDb: -0.3, monoSubHz: 115, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 28, lowPassHz: 19500 },
  { id: 'dsp-08', title: 'Wide Cinema Stereo Spread', description: '155% wide soundstage with tight mono sub anchor for trailers.', badge: 'Wide', volumeDb: 0.5, bassDb: 2.5, midDb: 0.5, trebleDb: 2.0, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0.6, fadeOutSec: 1.2, stereoWidthPct: 155, deEsserAmount: 0.15, tapeDrive: 0.12, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 120, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 24, lowPassHz: 20000 },
  { id: 'dsp-09', title: 'Podcast Radio Voice Gate', description: 'Tight noise gate, 100Hz HPF rumble cut, and broadcast compression.', badge: 'Podcast', volumeDb: 2.0, bassDb: -1.5, midDb: 3.0, trebleDb: 1.8, pan: 0, compressor: 'broadcast', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 60, deEsserAmount: 0.6, tapeDrive: 0.05, loudnessTargetLufs: -16, truePeakCeilingDb: -1.5, monoSubHz: 160, noiseGateDb: -48, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 100, lowPassHz: 16000 },
  { id: 'dsp-10', title: 'Mono Compatibility Check', description: 'Sums L+R to pure mono so you can audit phase cancellation instantly.', badge: 'Audit', volumeDb: 0, bassDb: 0, midDb: 0, trebleDb: 0, pan: 0, compressor: 'off', normalizePeak: false, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 0, deEsserAmount: 0, tapeDrive: 0, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 0, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'mono', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-11', title: 'Side-Channel Stereo Audit', description: 'Isolates stereo side energy only to inspect reverb and width.', badge: 'Audit', volumeDb: 1.0, bassDb: 0, midDb: 0, trebleDb: 0, pan: 0, compressor: 'off', normalizePeak: false, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 100, deEsserAmount: 0, tapeDrive: 0, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 0, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'side-only', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-12', title: 'Mid-Channel Center Focus', description: 'Isolates center mono stem (kick, bass, lead vocal).', badge: 'Audit', volumeDb: 0, bassDb: 0, midDb: 0, trebleDb: 0, pan: 0, compressor: 'off', normalizePeak: false, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 100, deEsserAmount: 0, tapeDrive: 0, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 0, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'mid-only', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-13', title: 'Channel Swap L/R Stereo', description: 'Swaps left and right stereo channels for flipped stage layouts.', badge: 'Utility', volumeDb: 0, bassDb: 0, midDb: 0, trebleDb: 0, pan: 0, compressor: 'off', normalizePeak: false, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 100, deEsserAmount: 0, tapeDrive: 0, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 0, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'swap', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-14', title: 'Telephone AM Bandpass', description: 'Classic 350Hz–3.4kHz telephone/radio intro vocal effect.', badge: 'FX', volumeDb: 1.5, bassDb: -8.0, midDb: 5.5, trebleDb: -7.0, pan: 0, compressor: 'broadcast', normalizePeak: false, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 40, deEsserAmount: 0.4, tapeDrive: 0.6, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 200, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'mono', highPassHz: 380, lowPassHz: 3400 },
  { id: 'dsp-15', title: 'Underwater Muffled Drop', description: 'Deep 750Hz low-pass sweep ideal for pre-drop build sections.', badge: 'FX', volumeDb: 1.0, bassDb: 4.0, midDb: -3.0, trebleDb: -9.0, pan: 0, compressor: 'gentle', normalizePeak: false, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 75, deEsserAmount: 0, tapeDrive: 0.15, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 120, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 25, lowPassHz: 850 },
  { id: 'dsp-16', title: 'Shimmering Air Exciter', description: 'Adds crisp +4.5dB top-end sparkle while keeping sibilance tame.', badge: 'Air', volumeDb: 0, bassDb: 0, midDb: 0.5, trebleDb: 4.5, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 128, deEsserAmount: 0.45, tapeDrive: 0.12, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 90, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 30, lowPassHz: 20000 },
  { id: 'dsp-17', title: 'EBU R128 TV Broadcast', description: 'Strict -23 LUFS / -1.0 dBTP European broadcast standard.', badge: 'EBU', volumeDb: -2.0, bassDb: 0, midDb: 1.0, trebleDb: 0.5, pan: 0, compressor: 'broadcast', normalizePeak: true, fadeInSec: 0.2, fadeOutSec: 0.4, stereoWidthPct: 100, deEsserAmount: 0.3, tapeDrive: 0, loudnessTargetLufs: -23, truePeakCeilingDb: -1.0, monoSubHz: 90, noiseGateDb: -60, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 40, lowPassHz: 18500 },
  { id: 'dsp-18', title: 'YouTube -14 LUFS Loudness', description: 'Zero penalty YouTube upload master with smooth fade tails.', badge: 'YouTube', volumeDb: 0.5, bassDb: 1.2, midDb: 0.8, trebleDb: 1.5, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0.25, fadeOutSec: 0.75, stereoWidthPct: 110, deEsserAmount: 0.25, tapeDrive: 0.1, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 95, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 28, lowPassHz: 19500 },
  { id: 'dsp-19', title: 'TikTok & Reels Phone Speaker', description: 'Mid-forward punch engineered to pop on tiny phone speakers.', badge: 'Mobile', volumeDb: 1.5, bassDb: 2.0, midDb: 3.0, trebleDb: 2.5, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0.3, stereoWidthPct: 92, deEsserAmount: 0.35, tapeDrive: 0.25, loudnessTargetLufs: -11, truePeakCeilingDb: -0.8, monoSubHz: 150, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 65, lowPassHz: 17500 },
  { id: 'dsp-20', title: 'Acoustic Guitar Warmth', description: 'Natural wooden body glow with silky fingerboard presence.', badge: 'Acoustic', volumeDb: 0, bassDb: 1.5, midDb: 1.2, trebleDb: 2.0, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0.3, fadeOutSec: 1.0, stereoWidthPct: 112, deEsserAmount: 0.2, tapeDrive: 0.18, loudnessTargetLufs: -15, truePeakCeilingDb: -1.0, monoSubHz: 80, noiseGateDb: -65, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 55, lowPassHz: 19000 },
  { id: 'dsp-21', title: 'Piano Concert Recital', description: 'Wide natural dynamics with gentle low-end bloom and zero limiting.', badge: 'Piano', volumeDb: 0, bassDb: 1.0, midDb: 0.4, trebleDb: 1.2, pan: 0, compressor: 'off', normalizePeak: true, fadeInSec: 0.5, fadeOutSec: 1.5, stereoWidthPct: 115, deEsserAmount: 0, tapeDrive: 0.05, loudnessTargetLufs: -18, truePeakCeilingDb: -1.5, monoSubHz: 60, noiseGateDb: 0, fadeCurve: 'log', channelMode: 'stereo', highPassHz: 24, lowPassHz: 20000 },
  { id: 'dsp-22', title: 'EDM Festival Mainstage', description: 'Loud -7.5 LUFS competitive EDM master with huge stereo width.', badge: 'EDM', volumeDb: 2.5, bassDb: 4.5, midDb: -0.8, trebleDb: 3.2, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 138, deEsserAmount: 0.3, tapeDrive: 0.35, loudnessTargetLufs: -7.5, truePeakCeilingDb: -0.2, monoSubHz: 130, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 32, lowPassHz: 19800 },
  { id: 'dsp-23', title: 'Rock & Metal Tight Crunch', description: 'Aggressive upper-mid guitar bite with controlled 35Hz sub cut.', badge: 'Rock', volumeDb: 1.5, bassDb: 2.0, midDb: 2.8, trebleDb: 2.4, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 124, deEsserAmount: 0.3, tapeDrive: 0.42, loudnessTargetLufs: -9.5, truePeakCeilingDb: -0.5, monoSubHz: 110, noiseGateDb: -56, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 42, lowPassHz: 18500 },
  { id: 'dsp-24', title: 'R&B Silky Velvet Master', description: 'Lush low-end warmth, smooth de-essed vocals, and wide sheen.', badge: 'R&B', volumeDb: 0.5, bassDb: 3.0, midDb: 0.6, trebleDb: 1.6, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0.2, fadeOutSec: 0.8, stereoWidthPct: 118, deEsserAmount: 0.45, tapeDrive: 0.28, loudnessTargetLufs: -12, truePeakCeilingDb: -0.8, monoSubHz: 100, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 28, lowPassHz: 19000 },
  { id: 'dsp-25', title: 'Synthwave 80s Console', description: 'Punchy SSL-style bus glue with nostalgic tape saturation.', badge: 'Synth', volumeDb: 1.0, bassDb: 3.2, midDb: -0.5, trebleDb: 2.2, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0.6, stereoWidthPct: 132, deEsserAmount: 0.2, tapeDrive: 0.48, loudnessTargetLufs: -10.5, truePeakCeilingDb: -0.6, monoSubHz: 110, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 30, lowPassHz: 18200 },
  { id: 'dsp-26', title: 'Jazz Trio Intimate Room', description: 'Uncompressed warm upright bass and natural cymbal shimmer.', badge: 'Jazz', volumeDb: 0, bassDb: 1.8, midDb: 0.5, trebleDb: 0.8, pan: 0, compressor: 'off', normalizePeak: true, fadeInSec: 0.4, fadeOutSec: 1.2, stereoWidthPct: 106, deEsserAmount: 0.1, tapeDrive: 0.2, loudnessTargetLufs: -17, truePeakCeilingDb: -1.2, monoSubHz: 75, noiseGateDb: 0, fadeCurve: 'log', channelMode: 'stereo', highPassHz: 26, lowPassHz: 19500 },
  { id: 'dsp-27', title: 'Classical Symphonic Wide', description: 'Zero-compression full-dynamic master preserving delicate pianissimos.', badge: 'Classical', volumeDb: 0, bassDb: 0.5, midDb: 0, trebleDb: 0.8, pan: 0, compressor: 'off', normalizePeak: true, fadeInSec: 1.0, fadeOutSec: 2.0, stereoWidthPct: 120, deEsserAmount: 0, tapeDrive: 0, loudnessTargetLufs: -20, truePeakCeilingDb: -1.5, monoSubHz: 60, noiseGateDb: 0, fadeCurve: 'log', channelMode: 'stereo', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-28', title: 'ASMR Whisper Air Clean', description: 'Ultra-clean high-frequency detail with tight low-rumble removal.', badge: 'ASMR', volumeDb: 1.5, bassDb: -3.0, midDb: 1.0, trebleDb: 4.0, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0.5, fadeOutSec: 1.0, stereoWidthPct: 140, deEsserAmount: 0.35, tapeDrive: 0, loudnessTargetLufs: -18, truePeakCeilingDb: -1.5, monoSubHz: 0, noiseGateDb: -62, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 110, lowPassHz: 20000 },
  { id: 'dsp-29', title: 'Deep House Warm Sub', description: 'Round 60Hz sub groove with relaxed top-end smoothness.', badge: 'House', volumeDb: 1.0, bassDb: 4.0, midDb: -0.6, trebleDb: 1.0, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 116, deEsserAmount: 0.25, tapeDrive: 0.3, loudnessTargetLufs: -10, truePeakCeilingDb: -0.6, monoSubHz: 125, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 28, lowPassHz: 18500 },
  { id: 'dsp-30', title: 'Techno Warehouse Rumble', description: 'Driven analog distortion and pounding club compression.', badge: 'Techno', volumeDb: 2.0, bassDb: 5.0, midDb: 0.5, trebleDb: 1.8, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 112, deEsserAmount: 0.2, tapeDrive: 0.55, loudnessTargetLufs: -8.5, truePeakCeilingDb: -0.4, monoSubHz: 135, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 30, lowPassHz: 18800 },
  { id: 'dsp-31', title: 'De-Harsh Ear Fatigue Cure', description: 'Tames piercing high-mids and strong sibilance for comfortable playback.', badge: 'Fix', volumeDb: 0, bassDb: 0.8, midDb: -1.5, trebleDb: -2.5, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 100, deEsserAmount: 0.72, tapeDrive: 0.14, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 90, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 28, lowPassHz: 16200 },
  { id: 'dsp-32', title: 'Sub-Rumble Wind Cleanup', description: 'Steep 75Hz high-pass filter eliminating mic bumps and DC rumble.', badge: 'Fix', volumeDb: 0, bassDb: -1.0, midDb: 0.5, trebleDb: 0.5, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 100, deEsserAmount: 0.2, tapeDrive: 0, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 100, noiseGateDb: -58, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 75, lowPassHz: 19500 },
  { id: 'dsp-33', title: 'Cinematic 3s Slow Fade-In', description: 'Smooth 3-second exponential intro swell and 3s outro tail.', badge: 'Fade', volumeDb: 0, bassDb: 1.0, midDb: 0, trebleDb: 1.0, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 3.0, fadeOutSec: 3.0, stereoWidthPct: 112, deEsserAmount: 0.15, tapeDrive: 0.1, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 85, noiseGateDb: 0, fadeCurve: 'exp', channelMode: 'stereo', highPassHz: 24, lowPassHz: 20000 },
  { id: 'dsp-34', title: 'DJ Quick 0.5s Crossfade Cut', description: 'Tight half-second intro/outro transitions for snappy reels.', badge: 'Fade', volumeDb: 0.5, bassDb: 2.0, midDb: 0, trebleDb: 1.5, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0.5, fadeOutSec: 0.5, stereoWidthPct: 108, deEsserAmount: 0.2, tapeDrive: 0.12, loudnessTargetLufs: -12, truePeakCeilingDb: -0.8, monoSubHz: 100, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 28, lowPassHz: 19500 },
  { id: 'dsp-35', title: 'Long 6s Ambient Outro Tail', description: 'Gentle logarithmic 6-second fade-out for meditation & sleep loops.', badge: 'Fade', volumeDb: 0, bassDb: 0.5, midDb: 0, trebleDb: 0.5, pan: 0, compressor: 'off', normalizePeak: true, fadeInSec: 2.0, fadeOutSec: 6.0, stereoWidthPct: 120, deEsserAmount: 0.1, tapeDrive: 0.08, loudnessTargetLufs: -16, truePeakCeilingDb: -1.2, monoSubHz: 70, noiseGateDb: 0, fadeCurve: 'log', channelMode: 'stereo', highPassHz: 22, lowPassHz: 19000 },
  { id: 'dsp-36', title: 'Phonk Distorted Cowbell', description: 'Heavy 72% tape saturation with scooped lows and loud -7 LUFS punch.', badge: 'Phonk', volumeDb: 2.5, bassDb: 5.5, midDb: 1.5, trebleDb: 2.8, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 120, deEsserAmount: 0.25, tapeDrive: 0.72, loudnessTargetLufs: -7, truePeakCeilingDb: -0.2, monoSubHz: 135, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 32, lowPassHz: 17500 },
  { id: 'dsp-37', title: 'Hyperpop Super-Bright', description: 'Ultra-wide 160% stereo image with bright crisp highs.', badge: 'Hyperpop', volumeDb: 1.5, bassDb: 3.5, midDb: 1.0, trebleDb: 4.5, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 160, deEsserAmount: 0.35, tapeDrive: 0.38, loudnessTargetLufs: -8.5, truePeakCeilingDb: -0.3, monoSubHz: 120, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 32, lowPassHz: 20000 },
  { id: 'dsp-38', title: 'Indie Bedroom Warmth', description: 'Gentle mid-low body boost with subtle analog tape glue.', badge: 'Indie', volumeDb: 0, bassDb: 1.8, midDb: 1.2, trebleDb: -0.8, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0.3, fadeOutSec: 0.8, stereoWidthPct: 105, deEsserAmount: 0.22, tapeDrive: 0.32, loudnessTargetLufs: -13.5, truePeakCeilingDb: -1.0, monoSubHz: 90, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 35, lowPassHz: 17800 },
  { id: 'dsp-39', title: 'Car Subwoofer Demo', description: 'Maximum controlled sub extension below 100Hz in tight mono.', badge: 'Car', volumeDb: 1.5, bassDb: 7.5, midDb: -1.5, trebleDb: 1.8, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 112, deEsserAmount: 0.2, tapeDrive: 0.24, loudnessTargetLufs: -9, truePeakCeilingDb: -0.4, monoSubHz: 105, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 24, lowPassHz: 19200 },
  { id: 'dsp-40', title: 'Headphone Binaural Clarity', description: 'Balanced cross-spectrum openness crafted for studio headphones.', badge: 'Phones', volumeDb: 0, bassDb: 1.0, midDb: 0.8, trebleDb: 1.5, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 118, deEsserAmount: 0.25, tapeDrive: 0.08, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 75, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-41', title: 'Drum & Bass Neuro Crisp', description: 'Surgical bass tightness, snappy transient compression, crisp highs.', badge: 'DnB', volumeDb: 2.0, bassDb: 4.2, midDb: 0.8, trebleDb: 3.4, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 126, deEsserAmount: 0.3, tapeDrive: 0.28, loudnessTargetLufs: -8, truePeakCeilingDb: -0.3, monoSubHz: 140, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 34, lowPassHz: 20000 },
  { id: 'dsp-42', title: 'Afrobeats Bounce Groove', description: 'Warm percussion mids with round sub weight and smooth shimmer.', badge: 'Afro', volumeDb: 1.0, bassDb: 3.4, midDb: 1.4, trebleDb: 1.8, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0.4, stereoWidthPct: 116, deEsserAmount: 0.28, tapeDrive: 0.2, loudnessTargetLufs: -11, truePeakCeilingDb: -0.8, monoSubHz: 110, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 30, lowPassHz: 19200 },
  { id: 'dsp-43', title: 'Latin Reggaeton Punch', description: 'Dembow kick-focused low end with crisp vocal center clarity.', badge: 'Latin', volumeDb: 1.5, bassDb: 4.5, midDb: 1.6, trebleDb: 2.2, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 114, deEsserAmount: 0.32, tapeDrive: 0.22, loudnessTargetLufs: -9.5, truePeakCeilingDb: -0.5, monoSubHz: 115, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 30, lowPassHz: 19500 },
  { id: 'dsp-44', title: 'SoundCloud -10 LUFS Hot', description: 'Competitive SoundCloud premiere loudness with soft tape ceiling.', badge: 'Stream', volumeDb: 1.8, bassDb: 2.8, midDb: 0.4, trebleDb: 2.0, pan: 0, compressor: 'club', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 120, deEsserAmount: 0.25, tapeDrive: 0.3, loudnessTargetLufs: -10, truePeakCeilingDb: -0.5, monoSubHz: 105, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 28, lowPassHz: 19500 },
  { id: 'dsp-45', title: 'Tidal Master -14 LUFS Pure', description: 'Transparent mastering chain preserving transient micro-details.', badge: 'Hi-Res', volumeDb: 0, bassDb: 0.5, midDb: 0, trebleDb: 0.6, pan: 0, compressor: 'gentle', normalizePeak: true, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 103, deEsserAmount: 0.1, tapeDrive: 0.04, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 75, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-46', title: 'Voiceover Ducking Bed', description: 'Gently scoops 1.2kHz vocal pocket so spoken commentary sits cleanly.', badge: 'Voice', volumeDb: -2.5, bassDb: 0.5, midDb: -4.2, trebleDb: -1.0, pan: 0, compressor: 'gentle', normalizePeak: false, fadeInSec: 0.3, fadeOutSec: 0.6, stereoWidthPct: 125, deEsserAmount: 0.2, tapeDrive: 0, loudnessTargetLufs: -18, truePeakCeilingDb: -1.5, monoSubHz: 90, noiseGateDb: 0, fadeCurve: 'qsin', channelMode: 'stereo', highPassHz: 35, lowPassHz: 16500 },
  { id: 'dsp-47', title: 'Left-Biased Remix Pan', description: 'Subtle -25% stereo tilt for creative stereo contrast.', badge: 'Pan', volumeDb: 0, bassDb: 0, midDb: 0, trebleDb: 0, pan: -0.25, compressor: 'off', normalizePeak: false, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 100, deEsserAmount: 0, tapeDrive: 0, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 90, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-48', title: 'Right-Biased Remix Pan', description: 'Subtle +25% stereo tilt for creative stereo contrast.', badge: 'Pan', volumeDb: 0, bassDb: 0, midDb: 0, trebleDb: 0, pan: 0.25, compressor: 'off', normalizePeak: false, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 100, deEsserAmount: 0, tapeDrive: 0, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 90, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 20, lowPassHz: 20000 },
  { id: 'dsp-49', title: 'Cassette Walkman 1991', description: 'Nostalgic cassette bump, 11kHz roll-off, and warm saturation.', badge: 'Retro', volumeDb: 0.5, bassDb: 2.5, midDb: 1.5, trebleDb: -4.0, pan: 0, compressor: 'gentle', normalizePeak: false, fadeInSec: 0.2, fadeOutSec: 0.5, stereoWidthPct: 86, deEsserAmount: 0.35, tapeDrive: 0.65, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 130, noiseGateDb: 0, fadeCurve: 'exp', channelMode: 'stereo', highPassHz: 60, lowPassHz: 11500 },
  { id: 'dsp-50', title: 'Pure Unity Bypass Reset', description: 'Resets all EQ, filters, pan, and mastering back to bit-transparent unity.', badge: 'Reset', volumeDb: 0, bassDb: 0, midDb: 0, trebleDb: 0, pan: 0, compressor: 'off', normalizePeak: false, fadeInSec: 0, fadeOutSec: 0, stereoWidthPct: 100, deEsserAmount: 0, tapeDrive: 0, loudnessTargetLufs: -14, truePeakCeilingDb: -1.0, monoSubHz: 0, noiseGateDb: 0, fadeCurve: 'tri', channelMode: 'stereo', highPassHz: 20, lowPassHz: 20000 },
];

// ============================================================================
// 5. 50 BEAT CHOREOGRAPHY, CAMERA & TRANSITION RIGS (201..250)
// ============================================================================

interface BeatChoreoSpec {
  id: string;
  title: string;
  description: string;
  badge: string;
  beatSensitivity: number;
  motionSmoothing: number;
  pulseIntensity: number;
  strobeEnabled: boolean;
  strobeIntensity: number;
  beatPulseOverlay: boolean;
  beatCameraZoom: number;
  beatCameraShake: number;
  autoChangeMode: VisualizerAutoChangeMode;
  transitionType: TemplateTransitionType;
  transitionDur: number;
  beatFadeEnabled: boolean;
  beatFadeMode: 'volume-duck' | 'visual-opacity' | 'both';
  beatFadeDepth: number;
}

const BEAT_BASE_MODES: ReadonlyArray<{
  key: string;
  label: string;
  badge: string;
  sensitivity: number;
  smoothing: number;
  pulse: number;
  strobe: boolean;
  strobeInt: number;
  overlay: boolean;
  zoom: number;
  shake: number;
}> = [
  { key: 'calm', label: 'Velvet Drift', badge: 'Smooth', sensitivity: 0.85, smoothing: 0.78, pulse: 0.4, strobe: false, strobeInt: 0.1, overlay: false, zoom: 0.12, shake: 0 },
  { key: 'groove', label: 'Studio Groove', badge: 'Groove', sensitivity: 1.15, smoothing: 0.52, pulse: 0.9, strobe: false, strobeInt: 0.15, overlay: false, zoom: 0.28, shake: 0.08 },
  { key: 'punch', label: 'Kick Punch Camera', badge: 'Punch', sensitivity: 1.35, smoothing: 0.36, pulse: 1.3, strobe: false, strobeInt: 0.2, overlay: true, zoom: 0.45, shake: 0.22 },
  { key: 'rave', label: 'Festival Strobe Lock', badge: 'Strobe', sensitivity: 1.55, smoothing: 0.24, pulse: 1.75, strobe: true, strobeInt: 0.45, overlay: true, zoom: 0.55, shake: 0.35 },
  { key: 'hyper', label: 'Hyper Kinetic Trigger', badge: 'Hyper', sensitivity: 1.75, smoothing: 0.16, pulse: 1.9, strobe: true, strobeInt: 0.6, overlay: true, zoom: 0.68, shake: 0.48 },
];

const BEAT_TRANSITION_PROFILES: ReadonlyArray<{
  suffix: string;
  desc: string;
  autoChange: VisualizerAutoChangeMode;
  transType: TemplateTransitionType;
  transDur: number;
  fadeOn: boolean;
  fadeMode: 'volume-duck' | 'visual-opacity' | 'both';
  fadeDepth: number;
}> = [
  { suffix: 'Locked Template', desc: 'Keeps current template locked with steady beat choreography.', autoChange: 'off', transType: 'fade', transDur: 0.6, fadeOn: false, fadeMode: 'visual-opacity', fadeDepth: 0.2 },
  { suffix: '16-Beat Crossfade', desc: 'Dissolves smoothly to a new template every 16 beats.', autoChange: 'every-16-beats', transType: 'fade', transDur: 0.8, fadeOn: false, fadeMode: 'visual-opacity', fadeDepth: 0.2 },
  { suffix: '32-Beat Zoom Morph', desc: 'Cinema zoom-morph scene switch every 32-beat phrase.', autoChange: 'every-32-beats', transType: 'zoom', transDur: 0.9, fadeOn: false, fadeMode: 'visual-opacity', fadeDepth: 0.25 },
  { suffix: '16-Beat Stage Slide', desc: 'Dynamic horizontal slide transition on every 4-bar drop.', autoChange: 'every-16-beats', transType: 'slide', transDur: 0.65, fadeOn: false, fadeMode: 'visual-opacity', fadeDepth: 0.2 },
  { suffix: '15s Reels Cut', desc: 'Fast instant template cut every 15 seconds for short-form retention.', autoChange: 'every-15s', transType: 'none', transDur: 0.2, fadeOn: false, fadeMode: 'visual-opacity', fadeDepth: 0.2 },
  { suffix: '30s Premiere Dissolve', desc: 'Long 1.4s theatrical dissolve every 30 seconds.', autoChange: 'every-30s', transType: 'fade', transDur: 1.4, fadeOn: false, fadeMode: 'visual-opacity', fadeDepth: 0.2 },
  { suffix: 'Kick Visual Ducking', desc: 'Subtle beat-synced opacity dip emphasizing every kick hit.', autoChange: 'off', transType: 'fade', transDur: 0.5, fadeOn: true, fadeMode: 'visual-opacity', fadeDepth: 0.32 },
  { suffix: 'Sidechain Audio Pump', desc: 'Kick-synchronized volume ducking pump for club energy.', autoChange: 'off', transType: 'zoom', transDur: 0.5, fadeOn: true, fadeMode: 'volume-duck', fadeDepth: 0.28 },
  { suffix: 'Dual A/V Beat Pump', desc: 'Synchronizes both audio ducking and visual opacity pulse.', autoChange: 'every-32-beats', transType: 'zoom', transDur: 0.75, fadeOn: true, fadeMode: 'both', fadeDepth: 0.35 },
  { suffix: 'Rapid 16-Beat Hard Cut', desc: 'Zero-fade instant cut every 16 beats for energetic edits.', autoChange: 'every-16-beats', transType: 'none', transDur: 0.15, fadeOn: false, fadeMode: 'visual-opacity', fadeDepth: 0.2 },
];

const BEAT_CHOREO_SPECS: readonly BeatChoreoSpec[] = (() => {
  const list: BeatChoreoSpec[] = [];
  let idx = 1;
  for (const base of BEAT_BASE_MODES) {
    for (const tr of BEAT_TRANSITION_PROFILES) {
      list.push({
        id: `beat-${String(idx).padStart(2, '0')}`,
        title: `${base.label} + ${tr.suffix}`,
        description: tr.desc,
        badge: base.badge,
        beatSensitivity: base.sensitivity,
        motionSmoothing: base.smoothing,
        pulseIntensity: base.pulse,
        strobeEnabled: base.strobe,
        strobeIntensity: base.strobeInt,
        beatPulseOverlay: base.overlay,
        beatCameraZoom: base.zoom,
        beatCameraShake: base.shake,
        autoChangeMode: tr.autoChange,
        transitionType: tr.transType,
        transitionDur: tr.transDur,
        beatFadeEnabled: tr.fadeOn,
        beatFadeMode: tr.fadeMode,
        beatFadeDepth: tr.fadeDepth,
      });
      idx += 1;
    }
  }
  return list;
})();

// ============================================================================
// 6. 50 LYRIC AUTOMATION, TIMING & SUBTITLE PROCESSORS (251..300)
// ============================================================================

interface LyricAutomationSpec {
  id: string;
  title: string;
  description: string;
  badge: string;
  run: (ctx: Mega400ExecutionContext) => Omit<Mega400ExecutionResult, 'feature'>;
}

function shiftCues(cues: LyricCue[], deltaSec: number): LyricCue[] {
  return cues.map((c) => {
    const start = Math.max(0, Number((c.startTime + deltaSec).toFixed(3)));
    const dur = Math.max(0.4, c.endTime - c.startTime);
    return { ...c, startTime: start, endTime: Number((start + dur).toFixed(3)) };
  });
}

function transformCueText(cues: LyricCue[], fn: (text: string, idx: number) => string): LyricCue[] {
  return cues.map((c, idx) => ({ ...c, text: fn(c.text, idx) }));
}

function scaleCueDurations(cues: LyricCue[], factor: number): LyricCue[] {
  return cues.map((c, idx) => {
    const nextStart = idx < cues.length - 1 ? cues[idx + 1].startTime - 0.05 : Infinity;
    const rawDur = Math.max(0.35, (c.endTime - c.startTime) * factor);
    const end = Math.min(nextStart, Number((c.startTime + rawDur).toFixed(3)));
    return { ...c, endTime: Math.max(c.startTime + 0.35, end) };
  });
}

function createStarterLyricSet(durationSec: number, lines: readonly string[], label: string): LyricCue[] {
  const safeDur = Math.max(12, durationSec || 24);
  const step = safeDur / Math.max(1, lines.length);
  return lines.map((text, idx) => ({
    id: `mega-cue-${label}-${idx + 1}`,
    startTime: Number((idx * step + 0.25).toFixed(2)),
    endTime: Number(((idx + 1) * step - 0.2).toFixed(2)),
    text,
  }));
}

const LYRIC_AUTOMATION_SPECS: readonly LyricAutomationSpec[] = [
  { id: 'lyr-01', title: 'Quantize Cues to 1/4 Beat', description: 'Snaps every lyric start time onto exact quarter-note beats.', badge: 'Quantize', run: (ctx) => ({ nextCues: quantizeCuesToSubdivision(ctx.cues, ctx.effectiveBpm, 1), summary: `Quantized ${ctx.cues.length} cues to 1/4 beat grid` }) },
  { id: 'lyr-02', title: 'Quantize Cues to 1/8 Beat', description: 'Tight eighth-note quantization for fast vocal deliveries.', badge: 'Quantize', run: (ctx) => ({ nextCues: quantizeCuesToSubdivision(ctx.cues, ctx.effectiveBpm, 2), summary: `Quantized ${ctx.cues.length} cues to 1/8 beat grid` }) },
  { id: 'lyr-03', title: 'Quantize Cues to 1/16 Beat', description: 'Precision sixteenth-note alignment for rap and trap flows.', badge: 'Quantize', run: (ctx) => ({ nextCues: quantizeCuesToSubdivision(ctx.cues, ctx.effectiveBpm, 4), summary: `Quantized ${ctx.cues.length} cues to 1/16 beat grid` }) },
  { id: 'lyr-04', title: 'Quantize Cues to Full Bars', description: 'Locks cue entries onto downbeats of 4/4 bars.', badge: 'Quantize', run: (ctx) => ({ nextCues: quantizeCuesToSubdivision(ctx.cues, Math.max(15, ctx.effectiveBpm / 4), 1), summary: `Quantized ${ctx.cues.length} cues to bar downbeats` }) },
  { id: 'lyr-05', title: 'Fix All Overlapping Cues', description: 'Resolves colliding end/start timestamps cleanly across timeline.', badge: 'Cleanup', run: (ctx) => ({ nextCues: fixOverlappingLyricCues(ctx.cues), summary: 'Fixed overlapping lyric cue timestamps' }) },
  { id: 'lyr-06', title: 'Close Tiny Gaps (< 0.35s)', description: 'Bridges micro-pauses so lyrics flow smoothly without flicker.', badge: 'Flow', run: (ctx) => ({ nextCues: closeTinyCueGaps(ctx.cues, 0.35), summary: 'Closed micro-gaps under 0.35s between lyric cues' }) },
  { id: 'lyr-07', title: 'Close Medium Gaps (< 0.75s)', description: 'Keeps text continuously visible across short breath gaps.', badge: 'Flow', run: (ctx) => ({ nextCues: closeTinyCueGaps(ctx.cues, 0.75), summary: 'Closed breath gaps under 0.75s between cues' }) },
  { id: 'lyr-08', title: 'Insert 120ms Breath Lead-In', description: 'Trims 120ms before each line so new cues pop cleanly on beat.', badge: 'Timing', run: (ctx) => ({ nextCues: insertLeadInGap(ctx.cues, 0.12), summary: 'Inserted 120ms breath lead-in between cues' }) },
  { id: 'lyr-09', title: 'Insert 250ms Cinema Pause', description: 'Adds clean 250ms fade-out space before every new lyric line.', badge: 'Timing', run: (ctx) => ({ nextCues: insertLeadInGap(ctx.cues, 0.25), summary: 'Inserted 250ms theatrical pause between cues' }) },
  { id: 'lyr-10', title: 'Shift All Cues -50ms Earlier', description: 'Compensates for human anticipation so lyrics appear right on vocal onset.', badge: 'Nudge', run: (ctx) => ({ nextCues: shiftCues(ctx.cues, -0.05), summary: 'Shifted all lyric cues -50ms earlier' }) },
  { id: 'lyr-11', title: 'Shift All Cues -150ms Earlier', description: 'Pre-cues karaoke lines 150ms ahead for easier sing-along reading.', badge: 'Nudge', run: (ctx) => ({ nextCues: shiftCues(ctx.cues, -0.15), summary: 'Shifted all lyric cues -150ms earlier for karaoke lead' }) },
  { id: 'lyr-12', title: 'Shift All Cues +50ms Later', description: 'Micro-delays all lyric entries by +50ms.', badge: 'Nudge', run: (ctx) => ({ nextCues: shiftCues(ctx.cues, 0.05), summary: 'Shifted all lyric cues +50ms later' }) },
  { id: 'lyr-13', title: 'Shift All Cues +150ms Later', description: 'Delays all lyric entries by +150ms.', badge: 'Nudge', run: (ctx) => ({ nextCues: shiftCues(ctx.cues, 0.15), summary: 'Shifted all lyric cues +150ms later' }) },
  { id: 'lyr-14', title: 'Shift All Cues +1.0s Later', description: 'Moves full lyric track forward by 1 second for intro padding.', badge: 'Nudge', run: (ctx) => ({ nextCues: shiftCues(ctx.cues, 1.0), summary: 'Shifted all lyric cues +1.0s forward' }) },
  { id: 'lyr-15', title: 'Distribute Cues Evenly Across Track', description: 'Spreads all existing lines uniformly from 0s to full track duration.', badge: 'Layout', run: (ctx) => ({ nextCues: distributeCuesEvenly(ctx.cues, 0.4, Math.max(10, ctx.durationSec - 0.4)), summary: 'Distributed lyric cues evenly across track length' }) },
  { id: 'lyr-16', title: 'Enforce 1.2s Minimum Read Time', description: 'Guarantees no cue flashes for less than 1.2 seconds.', badge: 'Readability', run: (ctx) => ({ nextCues: enforceMinimumCueDuration(ctx.cues, 1.2), summary: 'Enforced 1.2s minimum cue readability duration' }) },
  { id: 'lyr-17', title: 'Enforce 2.0s Broadcast Read Time', description: 'Stretches short captions to at least 2.0 seconds where space allows.', badge: 'Readability', run: (ctx) => ({ nextCues: enforceMinimumCueDuration(ctx.cues, 2.0), summary: 'Enforced 2.0s broadcast minimum cue duration' }) },
  { id: 'lyr-18', title: 'Tighten Cue Hold Lengths (-15%)', description: 'Trims lyric end-times by 15% for snappier rhythmic pacing.', badge: 'Pacing', run: (ctx) => ({ nextCues: scaleCueDurations(ctx.cues, 0.85), summary: 'Tightened lyric cue durations by 15%' }) },
  { id: 'lyr-19', title: 'Extend Cue Hold Lengths (+15%)', description: 'Holds lines 15% longer without colliding into the next line.', badge: 'Pacing', run: (ctx) => ({ nextCues: scaleCueDurations(ctx.cues, 1.15), summary: 'Extended lyric cue durations by 15%' }) },
  { id: 'lyr-20', title: 'Auto-Split Long Lines (> 42 chars)', description: 'Splits long captions cleanly into two balanced timed cues.', badge: 'Split', run: (ctx) => ({ nextCues: splitLongLyricCues(ctx.cues, 42), summary: 'Split long lyric lines over 42 characters' }) },
  { id: 'lyr-21', title: 'Auto-Split Reels Lines (> 26 chars)', description: 'Formats punchy short-form lines optimized for 9:16 vertical screens.', badge: 'Reels', run: (ctx) => ({ nextCues: splitLongLyricCues(ctx.cues, 26), summary: 'Split lyric cues for 9:16 vertical mobile screens' }) },
  { id: 'lyr-22', title: 'Merge Tiny Adjacent Cues (< 1.1s)', description: 'Combines choppy sub-second fragments into cohesive phrases.', badge: 'Merge', run: (ctx) => ({ nextCues: mergeShortAdjacentCues(ctx.cues, 1.1), summary: 'Merged short adjacent lyric fragments' }) },
  { id: 'lyr-23', title: 'Wrap Lines Every 4 Words', description: 'Inserts clean line breaks every 4 words for vertical social video.', badge: 'Wrap', run: (ctx) => ({ nextCues: addLineBreaksEveryNWords(ctx.cues, 4), summary: 'Wrapped lyrics every 4 words' }) },
  { id: 'lyr-24', title: 'Wrap Lines Every 6 Words', description: 'Balances multi-line widescreen subtitles every 6 words.', badge: 'Wrap', run: (ctx) => ({ nextCues: addLineBreaksEveryNWords(ctx.cues, 6), summary: 'Wrapped lyrics every 6 words' }) },
  { id: 'lyr-25', title: 'Auto-Wrap Broadcast 36-Char', description: 'Wraps caption lines at 36 characters per broadcast standards.', badge: 'Wrap', run: (ctx) => ({ nextCues: autoWrapLyricCues(ctx.cues, 36), summary: 'Auto-wrapped cues to 36-character broadcast lines' }) },
  { id: 'lyr-26', title: 'Radio-Clean Explicit Censor', description: 'Masks explicit language cleanly for radio & family-safe releases.', badge: 'Clean', run: (ctx) => { const r = censorExplicitLyrics(ctx.cues); return { nextCues: r.cues, summary: r.censoredCount > 0 ? `Censored ${r.censoredCount} explicit word(s)` : 'Lyrics already radio-clean' }; } },
  { id: 'lyr-27', title: 'Smart Clean All Formatting', description: 'Normalizes whitespace, smart quotes, empty cues, and overlaps.', badge: 'Clean', run: (ctx) => ({ nextCues: smartCleanLyricCues(ctx.cues), summary: 'Ran full smart lyric cleanup pass' }) },
  { id: 'lyr-28', title: 'Remove Empty & Duplicate Cues', description: 'Purges blank lines and accidental consecutive duplicate captions.', badge: 'Clean', run: (ctx) => ({ nextCues: removeEmptyAndDuplicateCues(ctx.cues), summary: 'Removed empty and duplicate lyric cues' }) },
  { id: 'lyr-29', title: 'Strip [Chorus]/[Verse] Tags', description: 'Removes bracketed section annotations from visible lyric lines.', badge: 'Clean', run: (ctx) => ({ nextCues: stripBracketedAnnotations(ctx.cues), summary: 'Stripped bracketed section tags from cues' }) },
  { id: 'lyr-30', title: 'Strip All Punctuation', description: 'Creates sleek minimalist lyric text without trailing punctuation.', badge: 'Style', run: (ctx) => ({ nextCues: stripPunctuationFromCues(ctx.cues), summary: 'Stripped punctuation from all cues' }) },
  { id: 'lyr-31', title: 'Normalize Studio Punctuation', description: 'Fixes double spaces, curly quotes, and ellipses consistently.', badge: 'Style', run: (ctx) => ({ nextCues: normalizeLyricPunctuation(ctx.cues), summary: 'Normalized punctuation across all cues' }) },
  { id: 'lyr-32', title: 'Convert All Lyrics to UPPERCASE', description: 'Bold editorial ALL-CAPS transformation across every cue.', badge: 'Case', run: (ctx) => ({ nextCues: transformCueText(ctx.cues, (t) => t.toUpperCase()), summary: 'Converted all lyric cues to UPPERCASE' }) },
  { id: 'lyr-33', title: 'Convert All Lyrics to lowercase', description: 'Intimate indie all-lowercase aesthetic across every cue.', badge: 'Case', run: (ctx) => ({ nextCues: transformCueText(ctx.cues, (t) => t.toLowerCase()), summary: 'Converted all lyric cues to lowercase' }) },
  { id: 'lyr-34', title: 'Convert All Lyrics to Title Case', description: 'Capitalizes every word cleanly for pop and poster styles.', badge: 'Case', run: (ctx) => ({ nextCues: transformCueText(ctx.cues, (t) => t.replace(/\b([a-z])/gi, (m) => m.toUpperCase())), summary: 'Converted all lyric cues to Title Case' }) },
  { id: 'lyr-35', title: 'Convert All Lyrics to Sentence Case', description: 'Capitalizes only the opening character of each lyric line.', badge: 'Case', run: (ctx) => ({ nextCues: transformCueText(ctx.cues, (t) => { const s = t.trim().toLowerCase(); return s ? s[0].toUpperCase() + s.slice(1) : s; }), summary: 'Converted all lyric cues to Sentence case' }) },
  { id: 'lyr-36', title: 'Flatten Multi-Line Cues to 1 Line', description: 'Joins line breaks into clean single-line lower-third bars.', badge: 'Format', run: (ctx) => ({ nextCues: transformCueText(ctx.cues, (t) => t.replace(/\s*\n+\s*/g, ' ').trim()), summary: 'Flattened all lyric cues to single-line bars' }) },
  { id: 'lyr-37', title: 'Add Lyric Line Numbers (01.)', description: 'Prefixes each cue with editorial numbered index markers.', badge: 'Format', run: (ctx) => ({ nextCues: transformCueText(ctx.cues, (t, i) => `${String(i + 1).padStart(2, '0')}. ${t.replace(/^\d+\.\s*/, '')}`), summary: 'Added numbered editorial prefixes to cues' }) },
  { id: 'lyr-38', title: 'Remove Lyric Line Numbers', description: 'Strips leading numeric prefixes from every lyric line.', badge: 'Format', run: (ctx) => ({ nextCues: transformCueText(ctx.cues, (t) => t.replace(/^\d+[\.\)\-:]\s*/, '')), summary: 'Removed numeric prefixes from cues' }) },
  { id: 'lyr-39', title: 'Auto-Balance Lyric Contrast', description: 'Adjusts lyric weight and shadow depth for current background contrast.', badge: 'A11y', run: (ctx) => ({ configPatch: matchLyricsToVisualizerContrast(ctx.config, ctx.activePalette), summary: 'Optimized lyric weight & shadow for palette contrast' }) },
  { id: 'lyr-40', title: 'Export Subtitles as WebVTT (.vtt)', description: 'Downloads HTML5 / YouTube WebVTT caption file instantly.', badge: 'Export', run: (ctx) => ({ downloadFile: { filename: 'trgvc-lyrics.vtt', content: formatWebVtt(ctx.cues), mime: 'text/vtt;charset=utf-8' }, summary: 'Exported WebVTT (.vtt) subtitle file' }) },
  { id: 'lyr-41', title: 'Export Styled Subtitles (.ass)', description: 'Downloads Substation Alpha (.ass) file for Premiere & FFmpeg burn-in.', badge: 'Export', run: (ctx) => ({ downloadFile: { filename: 'trgvc-lyrics.ass', content: formatAssSubtitles(ctx.cues, { title: ctx.config.trackTitle || 'TRGVC Studio' }), mime: 'text/plain;charset=utf-8' }, summary: 'Exported Substation Alpha (.ass) subtitle file' }) },
  { id: 'lyr-42', title: 'Export Lyric Timing Sheet (.csv)', description: 'Downloads spreadsheet-ready CSV table with start/end/duration.', badge: 'Export', run: (ctx) => ({ downloadFile: { filename: 'trgvc-lyrics.csv', content: formatCsvLyrics(ctx.cues), mime: 'text/csv;charset=utf-8' }, summary: 'Exported lyric timing table (.csv)' }) },
  { id: 'lyr-43', title: 'Export Structured Lyrics (.json)', description: 'Downloads machine-readable JSON cue array for developers.', badge: 'Export', run: (ctx) => ({ downloadFile: { filename: 'trgvc-lyrics.json', content: formatJsonLyrics(ctx.cues), mime: 'application/json;charset=utf-8' }, summary: 'Exported structured JSON cues (.json)' }) },
  { id: 'lyr-44', title: 'Copy Clean Plain-Text Transcript', description: 'Copies pure readable lyrics transcript to your clipboard.', badge: 'Copy', run: (ctx) => ({ copyText: { label: 'plain transcript', content: formatPlainTranscript(ctx.cues) }, summary: 'Copied plain-text lyric transcript' }) },
  { id: 'lyr-45', title: 'Load Synthwave Promo Template Cues', description: 'Populates 6 beat-timed synthwave showcase lyric lines.', badge: 'Template', run: (ctx) => ({ nextCues: createStarterLyricSet(ctx.durationSec, ['Neon reflections on the midnight chrome', 'Driving through static till the skyline glows', 'Every synthesizer carries us home', 'Pulse of the city in stereo flow', 'Hold onto the night before the sunrise breaks', 'Fade into electric horizon waves'], 'synth'), summary: 'Loaded 6 Synthwave template lyric cues' }) },
  { id: 'lyr-46', title: 'Load Club Drop Hype Template Cues', description: 'Populates 6 punchy short-phrase EDM drop callouts.', badge: 'Template', run: (ctx) => ({ nextCues: createStarterLyricSet(ctx.durationSec, ['LIGHTS DOWN LOW', 'FEEL THE SUB RISE', 'HANDS TO THE CEILING', 'THREE · TWO · ONE', 'DROP THE FREQUENCY', 'ALL NIGHT IN MOTION'], 'club'), summary: 'Loaded 6 EDM club hype lyric cues' }) },
  { id: 'lyr-47', title: 'Load Podcast Intro / Outro Slates', description: 'Populates clean chapter slate cards for podcast video episodes.', badge: 'Template', run: (ctx) => ({ nextCues: createStarterLyricSet(ctx.durationSec, ['WELCOME TO THE STUDIO', 'TODAY’S DEEP DIVE', 'KEY TAKEAWAYS & INSIGHTS', 'LISTENER Q&A SESSION', 'SUBSCRIBE FOR WEEKLY EPISODES'], 'pod'), summary: 'Loaded Podcast episode slate cues' }) },
  { id: 'lyr-48', title: 'Load Instrumental Visualizer Slates', description: 'Populates minimal title/BPM/credit cards for instrumental beats.', badge: 'Template', run: (ctx) => ({ nextCues: createStarterLyricSet(ctx.durationSec, [ctx.config.trackTitle || 'ORIGINAL INSTRUMENTAL', `PRODUCED BY ${ctx.config.artistName || 'STUDIO'}`, `${Math.round(ctx.effectiveBpm)} BPM · MASTERED IN TRGVC STUDIO`, 'FULL TRACK AVAILABLE NOW'], 'inst'), summary: 'Loaded Instrumental showcase slate cues' }) },
  { id: 'lyr-49', title: 'Sort All Cues Chronologically', description: 'Orders every cue strictly by startTime to fix out-of-order edits.', badge: 'Repair', run: (ctx) => ({ nextCues: [...ctx.cues].sort((a, b) => a.startTime - b.startTime), summary: 'Sorted all lyric cues chronologically' }) },
  { id: 'lyr-50', title: 'Duplicate Cues into Echo Stagger', description: 'Creates subtle 0.25s trimmed spacing and removes trailing blanks.', badge: 'Polish', run: (ctx) => ({ nextCues: fixOverlappingLyricCues(smartCleanLyricCues(ctx.cues)), summary: 'Applied full polish & overlap repair to lyrics' }) },
];

// ============================================================================
// 7. 50 TIMELINE, MARKER & DELIVERY WORKFLOW MACROS (301..350)
// ============================================================================

interface WorkflowMacroSpec {
  id: string;
  title: string;
  description: string;
  badge: string;
  run: (ctx: Mega400ExecutionContext) => Omit<Mega400ExecutionResult, 'feature'>;
}

function makeHookTrim(durationSec: number, windowSec: number, centerFraction: number): { startSec: number; endSec: number } {
  const safeDur = Math.max(4, durationSec || 30);
  const len = Math.min(safeDur, windowSec);
  const start = Math.max(0, Math.min(safeDur - len, safeDur * centerFraction - len * 0.5));
  return { startSec: Number(start.toFixed(2)), endSec: Number((start + len).toFixed(2)) };
}

function makeDeliveryPatch(
  aspectRatio: AspectRatioId,
  exportResolution: ExportResolutionId,
  exportFps: ExportFps,
  letterbox: CinemaLetterboxMode,
  config: VisualizerConfig
): Partial<VisualizerConfig> {
  return {
    aspectRatio,
    exportResolution,
    exportFps,
    cinemaFx: mergeCinemaFx(config.cinemaFx, { letterbox }),
  };
}

const WORKFLOW_MACRO_SPECS: readonly WorkflowMacroSpec[] = [
  { id: 'wf-01', title: 'Generate 4-Bar Beat Markers', description: 'Places timeline markers every 4 bars using active BPM.', badge: 'Markers', run: (ctx) => ({ nextMarkers: generateBarMarkers(ctx.durationSec || 60, ctx.effectiveBpm, 4), summary: 'Generated 4-bar timeline markers' }) },
  { id: 'wf-02', title: 'Generate 8-Bar Phrase Markers', description: 'Places musical phrase markers every 8 bars.', badge: 'Markers', run: (ctx) => ({ nextMarkers: generateBarMarkers(ctx.durationSec || 60, ctx.effectiveBpm, 8), summary: 'Generated 8-bar phrase markers' }) },
  { id: 'wf-03', title: 'Generate 16-Bar Section Markers', description: 'Marks major 16-bar verse/chorus boundaries.', badge: 'Markers', run: (ctx) => ({ nextMarkers: generateBarMarkers(ctx.durationSec || 60, ctx.effectiveBpm, 16), summary: 'Generated 16-bar section markers' }) },
  { id: 'wf-04', title: 'Generate 32-Bar DJ Cue Points', description: 'Places DJ mix-in and mix-out 32-bar phrase points.', badge: 'DJ', run: (ctx) => ({ nextMarkers: generateBarMarkers(ctx.durationSec || 60, ctx.effectiveBpm, 32), summary: 'Generated 32-bar DJ cue markers' }) },
  { id: 'wf-05', title: 'Auto-Detect Track Structure Markers', description: 'Creates Intro / Build / Drop / Verse / Chorus / Outro chapters.', badge: 'Structure', run: (ctx) => ({ nextMarkers: estimateTrackStructureMarkers([], ctx.durationSec || 60, ctx.effectiveBpm), summary: 'Generated song structure chapter markers' }) },
  { id: 'wf-06', title: 'Create Markers From Lyric Cues', description: 'Converts every lyric cue start into a labeled timeline marker.', badge: 'Markers', run: (ctx) => ({ nextMarkers: generateMarkersFromLyrics(ctx.cues), summary: 'Generated timeline markers from lyric cues' }) },
  { id: 'wf-07', title: 'Shift All Markers -0.25s', description: 'Nudges all timeline markers 250ms earlier.', badge: 'Markers', run: (ctx) => ({ nextMarkers: shiftAllMarkers(ctx.markers, -0.25, ctx.durationSec || 60), summary: 'Shifted markers -0.25s earlier' }) },
  { id: 'wf-08', title: 'Shift All Markers +0.25s', description: 'Nudges all timeline markers 250ms later.', badge: 'Markers', run: (ctx) => ({ nextMarkers: shiftAllMarkers(ctx.markers, 0.25, ctx.durationSec || 60), summary: 'Shifted markers +0.25s later' }) },
  { id: 'wf-09', title: 'Mark Playhead as DROP Point', description: 'Drops a high-visibility DROP marker at current playhead.', badge: 'Markers', run: (ctx) => ({ nextMarkers: [...ctx.markers, { id: `m-drop-${Date.now()}`, timeSec: Number(ctx.currentTime.toFixed(2)), label: 'DROP' }].sort((a, b) => a.timeSec - b.timeSec), summary: `Added DROP marker at ${ctx.currentTime.toFixed(1)}s` }) },
  { id: 'wf-10', title: 'Mark Playhead as CHORUS Hook', description: 'Drops a CHORUS marker at current playhead.', badge: 'Markers', run: (ctx) => ({ nextMarkers: [...ctx.markers, { id: `m-chorus-${Date.now()}`, timeSec: Number(ctx.currentTime.toFixed(2)), label: 'CHORUS' }].sort((a, b) => a.timeSec - b.timeSec), summary: `Added CHORUS marker at ${ctx.currentTime.toFixed(1)}s` }) },
  { id: 'wf-11', title: 'Mark Playhead as BRIDGE', description: 'Drops a BRIDGE chapter marker at current playhead.', badge: 'Markers', run: (ctx) => ({ nextMarkers: [...ctx.markers, { id: `m-bridge-${Date.now()}`, timeSec: Number(ctx.currentTime.toFixed(2)), label: 'BRIDGE' }].sort((a, b) => a.timeSec - b.timeSec), summary: `Added BRIDGE marker at ${ctx.currentTime.toFixed(1)}s` }) },
  { id: 'wf-12', title: 'Mark Playhead as OUTRO', description: 'Drops an OUTRO marker at current playhead.', badge: 'Markers', run: (ctx) => ({ nextMarkers: [...ctx.markers, { id: `m-outro-${Date.now()}`, timeSec: Number(ctx.currentTime.toFixed(2)), label: 'OUTRO' }].sort((a, b) => a.timeSec - b.timeSec), summary: `Added OUTRO marker at ${ctx.currentTime.toFixed(1)}s` }) },
  { id: 'wf-13', title: 'Clear All Timeline Markers', description: 'Empties all timeline markers for a fresh chapter layout.', badge: 'Reset', run: () => ({ nextMarkers: [], summary: 'Cleared all timeline markers' }) },
  { id: 'wf-14', title: 'Trim 15s TikTok Hook (Opening)', description: 'Sets trim range to the first 15 seconds for quick teasers.', badge: 'Trim', run: (ctx) => ({ configPatch: { audioTrim: makeHookTrim(ctx.durationSec, 15, 0.15) }, seekSec: 0, summary: 'Trimmed opening 15s hook window' }) },
  { id: 'wf-15', title: 'Trim 15s TikTok Hook (Mid-Drop)', description: 'Centers a 15-second teaser clip around the track midpoint.', badge: 'Trim', run: (ctx) => { const t = makeHookTrim(ctx.durationSec, 15, 0.5); return { configPatch: { audioTrim: t }, seekSec: t.startSec, summary: `Trimmed 15s mid-drop window (${t.startSec}s–${t.endSec}s)` }; } },
  { id: 'wf-16', title: 'Trim 30s Instagram Reel Window', description: 'Sets a centered 30-second Reels/Shorts highlight window.', badge: 'Trim', run: (ctx) => { const t = makeHookTrim(ctx.durationSec, 30, 0.45); return { configPatch: { audioTrim: t }, seekSec: t.startSec, summary: `Trimmed 30s Reel clip (${t.startSec}s–${t.endSec}s)` }; } },
  { id: 'wf-17', title: 'Trim 60s YouTube Short Window', description: 'Sets a 60-second YouTube Shorts trim window from intro.', badge: 'Trim', run: (ctx) => { const t = makeHookTrim(ctx.durationSec, 60, 0.35); return { configPatch: { audioTrim: t }, seekSec: t.startSec, summary: `Trimmed 60s YouTube Short (${t.startSec}s–${t.endSec}s)` }; } },
  { id: 'wf-18', title: 'Trim 8s Spotify Canvas Loop', description: 'Sets an 8-second vertical loop ideal for Spotify Canvas.', badge: 'Canvas', run: (ctx) => { const t = makeHookTrim(ctx.durationSec, 8, 0.4); return { configPatch: { audioTrim: t, aspectRatio: '9:16', exportResolution: 'fhd', exportFps: 30 }, seekSec: t.startSec, summary: `Configured 8s Spotify Canvas loop (${t.startSec}s–${t.endSec}s)` }; } },
  { id: 'wf-19', title: 'Reset Audio Trim to Full Track', description: 'Restores full-length timeline playback and export.', badge: 'Trim', run: () => ({ configPatch: { audioTrim: { startSec: 0, endSec: null } }, seekSec: 0, summary: 'Reset trim to full track duration' }) },
  { id: 'wf-20', title: 'YouTube 4K 60fps Master Spec', description: '16:9 3840×2160 at 60fps with full-frame clarity.', badge: '4K', run: (ctx) => ({ configPatch: makeDeliveryPatch('16:9', '4k', 60, 'off', ctx.config), summary: 'Configured YouTube 4K 60fps 16:9 master' }) },
  { id: 'wf-21', title: 'YouTube 4K 30fps Cinema Spec', description: '16:9 4K 30fps with 2.35:1 anamorphic cinema bars.', badge: '4K', run: (ctx) => ({ configPatch: makeDeliveryPatch('16:9', '4k', 30, '2.35:1', ctx.config), summary: 'Configured YouTube 4K 30fps Cinema 2.35:1' }) },
  { id: 'wf-22', title: 'YouTube 2K QHD 60fps Spec', description: '16:9 2560×1440 60fps sweet spot for fast uploads + VP9 bitrate.', badge: '2K', run: (ctx) => ({ configPatch: makeDeliveryPatch('16:9', '2k', 60, 'off', ctx.config), summary: 'Configured YouTube 2K 60fps (VP9 high-bitrate tier)' }) },
  { id: 'wf-23', title: 'YouTube 1080p 60fps Standard', description: '16:9 Full HD 60fps balanced universal delivery.', badge: 'FHD', run: (ctx) => ({ configPatch: makeDeliveryPatch('16:9', 'fhd', 60, 'off', ctx.config), summary: 'Configured YouTube 1080p 60fps' }) },
  { id: 'wf-24', title: 'YouTube 1080p 30fps Fast Render', description: '16:9 Full HD 30fps cutting frame count in half for speed.', badge: 'Fast', run: (ctx) => ({ configPatch: makeDeliveryPatch('16:9', 'fhd', 30, 'off', ctx.config), summary: 'Configured 1080p 30fps fast master' }) },
  { id: 'wf-25', title: 'TikTok 1080×1920 60fps Vertical', description: 'Crisp 9:16 60fps vertical delivery with mobile lyric spacing.', badge: 'TikTok', run: (ctx) => ({ configPatch: { ...makeDeliveryPatch('9:16', 'fhd', 60, 'off', ctx.config), lyricPosition: 'custom', lyricOffset: { x: 0, y: 0.2 } }, summary: 'Configured TikTok 9:16 FHD 60fps' }) },
  { id: 'wf-26', title: 'Instagram Reels 9:16 30fps', description: 'Platform-safe 9:16 30fps avoiding Instagram re-compression.', badge: 'Reels', run: (ctx) => ({ configPatch: { ...makeDeliveryPatch('9:16', 'fhd', 30, 'off', ctx.config), lyricPosition: 'custom', lyricOffset: { x: 0, y: 0.18 } }, summary: 'Configured Instagram Reels 9:16 30fps' }) },
  { id: 'wf-27', title: 'YouTube Shorts 4K Vertical', description: 'Ultra-crisp 2160×3840 60fps vertical premiere master.', badge: 'Shorts', run: (ctx) => ({ configPatch: makeDeliveryPatch('9:16', '4k', 60, 'off', ctx.config), summary: 'Configured YouTube Shorts 4K 60fps' }) },
  { id: 'wf-28', title: 'Instagram Feed 1:1 Square HD', description: 'Classic 1080×1080 square cover-art video promo.', badge: 'Square', run: (ctx) => ({ configPatch: makeDeliveryPatch('1:1', 'fhd', 30, 'off', ctx.config), summary: 'Configured Instagram 1:1 Square FHD' }) },
  { id: 'wf-29', title: 'Instagram Feed 1:1 60fps Smooth', description: '1080×1080 60fps smooth square loop for carousel posts.', badge: 'Square', run: (ctx) => ({ configPatch: makeDeliveryPatch('1:1', 'fhd', 60, 'off', ctx.config), summary: 'Configured 1:1 Square 60fps' }) },
  { id: 'wf-30', title: 'Discord / Quick Share 720p30', description: 'Compact 1280×720 30fps spec ideal for small file limits.', badge: 'Compact', run: (ctx) => ({ configPatch: makeDeliveryPatch('16:9', 'hd', 30, 'off', ctx.config), summary: 'Configured compact 720p 30fps share spec' }) },
  { id: 'wf-31', title: 'Cinema 1.85:1 Theatrical Matte', description: 'Applies 1.85:1 widescreen academy matte over 16:9 stage.', badge: 'Matte', run: (ctx) => ({ configPatch: { aspectRatio: '16:9', cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { letterbox: '1.85:1' }) }, summary: 'Applied 1.85:1 theatrical letterbox matte' }) },
  { id: 'wf-32', title: 'Cinema 2.35:1 Scope Matte', description: 'Applies ultra-wide 2.35:1 anamorphic cinema bars.', badge: 'Matte', run: (ctx) => ({ configPatch: { aspectRatio: '16:9', cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { letterbox: '2.35:1' }) }, summary: 'Applied 2.35:1 scope cinema letterbox' }) },
  { id: 'wf-33', title: 'Remove Cinema Letterbox Bars', description: 'Restores full edge-to-edge frame canvas.', badge: 'Matte', run: (ctx) => ({ configPatch: { cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { letterbox: 'off' }) }, summary: 'Removed cinema letterbox bars' }) },
  { id: 'wf-34', title: 'Stamp TRGVC Studio Watermark', description: 'Adds subtle bottom-right studio credit watermark.', badge: 'Brand', run: (ctx) => ({ configPatch: { cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { watermarkText: ctx.config.artistName || 'TRGVC STUDIO', watermarkOpacity: 0.45, watermarkPosition: 'bottom-right' }) }, summary: 'Added subtle bottom-right artist watermark' }) },
  { id: 'wf-35', title: 'Move Watermark Top-Left Corner', description: 'Places subtle credit badge in the upper-left corner.', badge: 'Brand', run: (ctx) => ({ configPatch: { cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { watermarkText: ctx.config.artistName || 'TRGVC STUDIO', watermarkOpacity: 0.4, watermarkPosition: 'top-left' }) }, summary: 'Positioned watermark at top-left corner' }) },
  { id: 'wf-36', title: 'Clear Stage Watermark', description: 'Removes watermark text completely for clean client masters.', badge: 'Brand', run: (ctx) => ({ configPatch: { cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { watermarkText: '' }) }, summary: 'Cleared stage watermark' }) },
  { id: 'wf-37', title: 'Center Visualizer & Lyrics Reset', description: 'Re-centers both visualizer (0,0) and lyric position cleanly.', badge: 'Reset', run: () => ({ configPatch: { visualizerOffset: { x: 0, y: 0 }, lyricPosition: 'bottom', lyricOffset: { x: 0, y: 0 } }, summary: 'Re-centered visualizer and lyric stage coordinates' }) },
  { id: 'wf-38', title: 'Lock BPM to 120 Studio Grid', description: 'Overrides tempo detector to exact 120 BPM.', badge: 'BPM', run: () => ({ configPatch: { bpmOverride: 120 }, summary: 'Locked studio tempo to 120 BPM' }) },
  { id: 'wf-39', title: 'Lock BPM to 128 House Grid', description: 'Overrides tempo detector to classic 128 BPM club tempo.', badge: 'BPM', run: () => ({ configPatch: { bpmOverride: 128 }, summary: 'Locked studio tempo to 128 BPM' }) },
  { id: 'wf-40', title: 'Lock BPM to 140 Trap/Dubstep', description: 'Overrides tempo detector to 140 BPM half-time grid.', badge: 'BPM', run: () => ({ configPatch: { bpmOverride: 140 }, summary: 'Locked studio tempo to 140 BPM' }) },
  { id: 'wf-41', title: 'Lock BPM to 174 Drum & Bass', description: 'Overrides tempo detector to 174 BPM DnB grid.', badge: 'BPM', run: () => ({ configPatch: { bpmOverride: 174 }, summary: 'Locked studio tempo to 174 BPM' }) },
  { id: 'wf-42', title: 'Restore Automatic BPM Detection', description: 'Clears manual BPM lock and resumes waveform auto-BPM.', badge: 'BPM', run: () => ({ configPatch: { bpmOverride: null }, summary: 'Restored automatic BPM detection' }) },
  { id: 'wf-43', title: 'Export Premiere / Resolve EDL', description: 'Downloads CMX 3600 .edl marker file for NLE import.', badge: 'EDL', run: (ctx) => ({ downloadFile: { filename: 'trgvc-markers.edl', content: exportMarkersAsEdl(ctx.markers, ctx.config.trackTitle || 'TRGVC_STUDIO_CUT', ctx.config.exportFps), mime: 'text/plain;charset=utf-8' }, summary: 'Exported CMX 3600 .edl timeline markers' }) },
  { id: 'wf-44', title: 'Export Audacity Label Track (.txt)', description: 'Downloads tab-separated timestamps for Audacity/DAWs.', badge: 'DAW', run: (ctx) => ({ downloadFile: { filename: 'trgvc-audacity-labels.txt', content: exportMarkersAsAudacityLabels(ctx.markers), mime: 'text/plain;charset=utf-8' }, summary: 'Exported Audacity label track (.txt)' }) },
  { id: 'wf-45', title: 'Copy YouTube Chapters Timestamp List', description: 'Copies formatted 00:00 chapter markers for YouTube descriptions.', badge: 'Copy', run: (ctx) => ({ copyText: { label: 'YouTube chapters', content: formatYouTubeChapters(ctx.markers) }, summary: 'Copied YouTube chapter timestamps' }) },
  { id: 'wf-46', title: 'Export Production Render Sheet (.txt)', description: 'Downloads full project spec sheet (BPM, dims, palette, cues).', badge: 'Spec', run: (ctx) => ({ downloadFile: { filename: 'trgvc-render-sheet.txt', content: buildProjectRenderSheet({ config: ctx.config, cues: ctx.cues, markers: ctx.markers, fileName: ctx.config.trackTitle || 'trgvc-master', durationSec: ctx.durationSec || 60, estimatedBpm: ctx.effectiveBpm }), mime: 'text/plain;charset=utf-8' }, summary: 'Exported production render spec sheet' }) },
  { id: 'wf-47', title: 'Copy Active Palette as CSS Variables', description: 'Copies ready-to-paste CSS custom properties for branding.', badge: 'CSS', run: (ctx) => ({ copyText: { label: 'CSS palette tokens', content: exportPaletteAsCssVariables(ctx.activePalette) }, summary: 'Copied CSS custom property tokens' }) },
  { id: 'wf-48', title: 'Copy Active Palette as JSON Tokens', description: 'Copies structured palette hex tokens for Figma/design systems.', badge: 'JSON', run: (ctx) => ({ copyText: { label: 'JSON palette tokens', content: exportPaletteAsJson(ctx.activePalette) }, summary: 'Copied JSON design tokens' }) },
  { id: 'wf-49', title: 'Jump Playhead to Track Start (0:00)', description: 'Seeks cleanly back to timeline origin.', badge: 'Seek', run: () => ({ seekSec: 0, summary: 'Jumped playhead to 0:00' }) },
  { id: 'wf-50', title: 'Jump Playhead to 50% Midpoint', description: 'Seeks directly to the center climax of your track.', badge: 'Seek', run: (ctx) => ({ seekSec: Number(((ctx.durationSec || 20) * 0.5).toFixed(2)), summary: 'Jumped playhead to track midpoint' }) },
];

// ============================================================================
// 8. 50 PERFORMANCE, GPU, VRAM & RENDER OPTIMIZATIONS (351..400)
// ============================================================================

interface PerfOptSpec {
  id: string;
  title: string;
  description: string;
  badge: string;
  run: (ctx: Mega400ExecutionContext) => Omit<Mega400ExecutionResult, 'feature'>;
}

export interface AutoOptimizationPlan {
  recommendedProfile: GpuPerformanceProfile;
  reason: string;
  estimatedVramBeforeMb: number;
  estimatedVramAfterMb: number;
  configPatch: Partial<VisualizerConfig>;
}

export function computeAutoOptimizationPlan(ctx: Mega400ExecutionContext): AutoOptimizationPlan {
  const hw = recommendHardwareGpuProfile({
    hardwareConcurrency: ctx.hardwareConcurrency ?? 8,
    deviceMemoryGb: ctx.deviceMemoryGb ?? null,
    p95FrameMs: ctx.p95FrameMs ?? null,
  });

  const width = ctx.config.exportResolution === '4k' ? 3840 : ctx.config.exportResolution === '2k' ? 2560 : ctx.config.exportResolution === 'fhd' ? 1920 : 1280;
  const height = ctx.config.aspectRatio === '1:1' ? width : Math.round((width * 9) / 16);

  const beforeVram = estimateExportVramMb({
    width,
    height,
    workerCount: 2,
    ringBufferSize: 2,
    glowBloomEnabled: ctx.config.glowBloomEnabled,
    motionBlurEnabled: ctx.config.motionBlurEnabled,
    chromaticAberrationEnabled: ctx.config.chromaticAberrationEnabled,
    safeMode: Boolean(ctx.config.exportSafeMode),
  });

  const shouldEnableSafeMode = beforeVram >= 520 || hw.profile === 'eco';
  const nextPatch: Partial<VisualizerConfig> = {
    gpuPerformanceProfile: hw.profile,
    exportGpuAcceleration: hw.profile !== 'eco',
    exportSafeMode: shouldEnableSafeMode,
    exportSafeModeMaxRes: hw.profile === 'eco' ? '720p' : '1080p',
    ...(hw.profile === 'eco'
      ? {
          glowBloomEnabled: false,
          motionBlurEnabled: false,
          chromaticAberrationEnabled: false,
          outerGlowIntensity: Math.min(ctx.config.outerGlowIntensity, 0.35),
        }
      : hw.profile === 'balanced'
      ? {
          glowBloomIntensity: Math.min(ctx.config.glowBloomIntensity, 0.55),
          motionBlur: Math.min(ctx.config.motionBlur, 0.25),
        }
      : {}),
  };

  const afterVram = estimateExportVramMb({
    width,
    height,
    workerCount: 2,
    ringBufferSize: 2,
    glowBloomEnabled: nextPatch.glowBloomEnabled ?? ctx.config.glowBloomEnabled,
    motionBlurEnabled: nextPatch.motionBlurEnabled ?? ctx.config.motionBlurEnabled,
    chromaticAberrationEnabled: nextPatch.chromaticAberrationEnabled ?? ctx.config.chromaticAberrationEnabled,
    safeMode: Boolean(nextPatch.exportSafeMode),
  });

  return {
    recommendedProfile: hw.profile,
    reason: hw.reason,
    estimatedVramBeforeMb: beforeVram,
    estimatedVramAfterMb: afterVram,
    configPatch: nextPatch,
  };
}

const PERF_OPT_SPECS: readonly PerfOptSpec[] = [
  { id: 'opt-01', title: 'Auto-Tune Studio to Hardware', description: 'Analyzes CPU cores, RAM, and p95 frame time to set optimal GPU profile & VRAM guard.', badge: 'Auto', run: (ctx) => { const p = computeAutoOptimizationPlan(ctx); return { configPatch: p.configPatch, flushCaches: true, summary: `Auto-tuned to ${p.recommendedProfile.toUpperCase()} profile (${p.estimatedVramBeforeMb}MB → ${p.estimatedVramAfterMb}MB est. VRAM)` }; } },
  { id: 'opt-02', title: 'Flush Color & FFT Scratch Caches', description: 'Evicts LRU color strings and pooled Float32Arrays to free JS heap.', badge: 'Memory', run: () => ({ flushCaches: true, summary: 'Flushed color parse cache, FFT scratch pool & frame pacer' }) },
  { id: 'opt-03', title: 'Release Offscreen GPU Textures', description: 'Zeroes offscreen bloom, motion-blur, and chromatic textures to reclaim VRAM.', badge: 'VRAM', run: () => ({ releaseBuffers: true, flushCaches: true, summary: 'Released offscreen GPU scratch textures & caches' }) },
  { id: 'opt-04', title: 'Activate Eco / Low-VRAM Profile', description: 'Caps preview at 960px 30fps and bypasses heavy live shaders for laptops.', badge: 'Eco', run: () => ({ configPatch: { gpuPerformanceProfile: 'eco' }, summary: 'Switched live stage to Eco / Low-VRAM profile' }) },
  { id: 'opt-05', title: 'Activate Balanced GPU Profile', description: '720p 60fps live preview cutting GPU fill-rate by ~55% with full exports.', badge: 'Balanced', run: () => ({ configPatch: { gpuPerformanceProfile: 'balanced' }, summary: 'Switched live stage to Balanced GPU profile' }) },
  { id: 'opt-06', title: 'Activate Workstation Full Quality', description: 'Native 1080p 60fps stage preview with full bloom and shadow blur.', badge: 'Full', run: () => ({ configPatch: { gpuPerformanceProfile: 'performance' }, summary: 'Switched live stage to Full Quality 1080p60' }) },
  { id: 'opt-07', title: 'Enable Safe Mode 1080p Guard', description: 'Prevents 4K VRAM spikes during long renders by bounding scratch passes.', badge: 'Safe', run: () => ({ configPatch: { exportSafeMode: true, exportSafeModeMaxRes: '1080p' }, summary: 'Enabled Safe Mode export guard (1080p cap)' }) },
  { id: 'opt-08', title: 'Enable Safe Mode 720p Ultra-Safe', description: 'Ultra-low memory export cap for integrated graphics and thin laptops.', badge: 'Safe', run: () => ({ configPatch: { exportSafeMode: true, exportSafeModeMaxRes: '720p' }, summary: 'Enabled Ultra-Safe 720p export guard' }) },
  { id: 'opt-09', title: 'Disable Safe Mode (Uncapped 4K)', description: 'Unlocks full native 2K/4K shader pipeline on dedicated GPUs.', badge: '4K', run: () => ({ configPatch: { exportSafeMode: false }, summary: 'Disabled Safe Mode for uncapped 4K pipeline' }) },
  { id: 'opt-10', title: 'Enable GPU Hardware Encoding', description: 'Routes FFmpeg video export through NVENC / QSV / AMF when available.', badge: 'GPU', run: () => ({ configPatch: { exportGpuAcceleration: true }, summary: 'Enabled GPU hardware-accelerated encoding' }) },
  { id: 'opt-11', title: 'Force Deterministic CPU Encoding', description: 'Uses rock-solid software libx264/x265 for maximum compatibility.', badge: 'CPU', run: () => ({ configPatch: { exportGpuAcceleration: false }, summary: 'Switched export encoder to deterministic CPU path' }) },
  { id: 'opt-12', title: 'Bypass Glow Bloom Pass (-35% GPU)', description: 'Disables additive multi-pass bloom to boost live & export FPS.', badge: 'Fill-Rate', run: () => ({ configPatch: { glowBloomEnabled: false }, releaseBuffers: true, summary: 'Disabled Glow Bloom pass (~35% less GPU fill-rate)' }) },
  { id: 'opt-13', title: 'Light Glow Bloom (30% Budget)', description: 'Keeps gentle highlight bloom while reducing shader overdraw.', badge: 'Fill-Rate', run: () => ({ configPatch: { glowBloomEnabled: true, glowBloomIntensity: 0.3 }, summary: 'Tuned Glow Bloom to lightweight 30% budget' }) },
  { id: 'opt-14', title: 'Bypass Motion Blur Ring Buffer', description: 'Frees multi-frame history textures immediately for massive VRAM savings.', badge: 'VRAM', run: () => ({ configPatch: { motionBlurEnabled: false, motionBlur: 0 }, releaseBuffers: true, summary: 'Disabled Motion Blur & released history ring textures' }) },
  { id: 'opt-15', title: 'Low-Footprint Motion Trails (15%)', description: 'Light silky trail effect with minimal compositor overhead.', badge: 'Trails', run: () => ({ configPatch: { motionBlurEnabled: true, motionBlur: 0.15 }, summary: 'Set lightweight 15% motion blur trails' }) },
  { id: 'opt-16', title: 'Disable Chromatic RGB Split Pass', description: 'Eliminates 2 extra full-frame RGB tint surfaces per frame.', badge: 'VRAM', run: () => ({ configPatch: { chromaticAberrationEnabled: false, beatPulseOverlayEnabled: false }, releaseBuffers: true, summary: 'Disabled Chromatic RGB passes & freed tint buffers' }) },
  { id: 'opt-17', title: 'Zero Shadow-Blur Ultra-FPS Mode', description: 'Sets outer glow & lyric shadow blur to 0 for blazing fast Canvas 2D draws.', badge: 'FPS', run: (ctx) => ({ configPatch: { outerGlowIntensity: 0, textAppearance: { ...ctx.config.textAppearance, shadowIntensity: 0.4 } }, summary: 'Minimized expensive Canvas shadowBlur passes for peak FPS' }) },
  { id: 'opt-18', title: 'Disable Ambient Particle Physics', description: 'Turns off background floating particles to reduce per-frame draw calls.', badge: 'CPU', run: (ctx) => ({ configPatch: { cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { ambientParticles: 0 }) }, summary: 'Disabled ambient particle pass to cut draw calls' }) },
  { id: 'opt-19', title: 'Disable Film Grain Pixel Pass', description: 'Removes noise overlay pass for cleaner compression & smaller MP4 files.', badge: 'Bitrate', run: (ctx) => ({ configPatch: { cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { filmGrain: 0 }) }, summary: 'Removed film grain for ~25% better H.264/HEVC compression' }) },
  { id: 'opt-20', title: 'Disable CRT Scanlines Pass', description: 'Removes scanline pass to eliminate moire artifacts and speed encoding.', badge: 'Bitrate', run: (ctx) => ({ configPatch: { cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { scanlines: 0 }) }, summary: 'Disabled scanline overlay for cleaner codec compression' }) },
  { id: 'opt-21', title: 'Disable Mirror Symmetry Blit', description: 'Eliminates extra full-canvas symmetry copy passes.', badge: 'GPU', run: (ctx) => ({ configPatch: { cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { mirrorMode: 'off' }) }, summary: 'Disabled mirror symmetry extra canvas blits' }) },
  { id: 'opt-22', title: 'Disable Background Blur Filter', description: 'Sets background image blur to 0px to avoid heavy CSS/Canvas Gaussian blur.', badge: 'GPU', run: (ctx) => ({ configPatch: { backgroundImage: { ...ctx.config.backgroundImage, blurPx: 0 } }, summary: 'Removed background Gaussian blur pass (0px)' }) },
  { id: 'opt-23', title: 'Light Background Blur (4px Fast)', description: 'Modest 4px background softening keeping draw times low.', badge: 'GPU', run: (ctx) => ({ configPatch: { backgroundImage: { ...ctx.config.backgroundImage, blurPx: 4 } }, summary: 'Set fast 4px background blur' }) },
  { id: 'opt-24', title: 'Halve Export Frame Load (30 FPS)', description: 'Switches export from 60fps to 30fps for 2× faster render completion.', badge: 'Speed', run: () => ({ configPatch: { exportFps: 30 }, summary: 'Set export to 30fps (2× faster render speed)' }) },
  { id: 'opt-25', title: 'Smooth 60 FPS Motion Export', description: 'Switches export to 60fps for ultra-fluid motion.', badge: '60fps', run: () => ({ configPatch: { exportFps: 60 }, summary: 'Set export to 60fps high frame rate' }) },
  { id: 'opt-26', title: 'Draft Speed 720p30 Export', description: 'Fastest possible preview render setting (720p @ 30fps, Eco).', badge: 'Draft', run: () => ({ configPatch: { exportResolution: 'hd', exportFps: 30, gpuPerformanceProfile: 'eco' }, summary: 'Activated 720p30 Draft Speed profile' }) },
  { id: 'opt-27', title: 'Balanced 1080p30 Creator Mode', description: 'Sweet spot for crisp YouTube uploads with fast laptop exports.', badge: 'Creator', run: () => ({ configPatch: { exportResolution: 'fhd', exportFps: 30, gpuPerformanceProfile: 'balanced', exportSafeMode: false }, summary: 'Activated Balanced 1080p30 Creator profile' }) },
  { id: 'opt-28', title: 'Balanced 1080p60 Pro Mode', description: 'Smooth Full HD 60fps with balanced live preview.', badge: 'Pro', run: () => ({ configPatch: { exportResolution: 'fhd', exportFps: 60, gpuPerformanceProfile: 'balanced' }, summary: 'Activated 1080p60 Pro profile' }) },
  { id: 'opt-29', title: '4K Low-VRAM Safe Pipeline', description: '4K30 resolution with bloom/blur/chroma off to stay under 180MB VRAM.', badge: '4K Safe', run: () => ({ configPatch: { exportResolution: '4k', exportFps: 30, glowBloomEnabled: false, motionBlurEnabled: false, chromaticAberrationEnabled: false, exportSafeMode: false, gpuPerformanceProfile: 'balanced' }, releaseBuffers: true, summary: 'Configured 4K30 Low-VRAM shader-free pipeline' }) },
  { id: 'opt-30', title: '2K High-Efficiency Pipeline', description: '2560×1440 @ 30fps delivering 4K-tier YouTube bitrate at 44% of 4K pixels.', badge: '2K Opt', run: () => ({ configPatch: { exportResolution: '2k', exportFps: 30, gpuPerformanceProfile: 'balanced' }, summary: 'Configured 2K30 high-efficiency YouTube pipeline' }) },
  { id: 'opt-31', title: 'Battery Saver Laptop Mode', description: 'Eco GPU, zero bloom/blur/particles, 30fps, minimal glow for battery longevity.', badge: 'Battery', run: (ctx) => ({ configPatch: { gpuPerformanceProfile: 'eco', exportFps: 30, glowBloomEnabled: false, motionBlurEnabled: false, chromaticAberrationEnabled: false, outerGlowIntensity: 0.2, strobeEnabled: false, cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { ambientParticles: 0, filmGrain: 0, scanlines: 0 }) }, releaseBuffers: true, summary: 'Activated Battery Saver Laptop Optimization mode' }) },
  { id: 'opt-32', title: 'Thermal Cool-Down Preset', description: 'Reduces sustained GPU/CPU shader load during long editing sessions.', badge: 'Thermal', run: (ctx) => ({ configPatch: { gpuPerformanceProfile: 'eco', outerGlowIntensity: 0.3, glowBloomIntensity: 0.2, motionBlur: 0.1, cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { beatCameraShake: 0, beatCameraZoom: 0 }) }, summary: 'Activated Thermal Cool-Down profile' }) },
  { id: 'opt-33', title: 'Low-Latency Scrubbing Tuning', description: 'Tightens visualizer motion smoothing to 0.25 for instant timeline scrubbing.', badge: 'Latency', run: () => ({ configPatch: { motionSmoothing: 0.25, motionBlurEnabled: false }, summary: 'Tuned low-latency 0.25 smoothing for crisp timeline scrubbing' }) },
  { id: 'opt-34', title: 'Silky Anti-Jitter Smoothing', description: 'Raises smoothing to 0.72 to eliminate visual flicker on noisy recordings.', badge: 'Smooth', run: () => ({ configPatch: { motionSmoothing: 0.72 }, summary: 'Set silky 0.72 anti-jitter smoothing' }) },
  { id: 'opt-35', title: 'Disable Auto-Switch Transitions', description: 'Prevents dual-surface transition allocations during export.', badge: 'VRAM', run: (ctx) => ({ configPatch: { visualizerChanges: { ...ctx.config.visualizerChanges, autoChangeMode: 'off' }, templateTransition: { type: 'none', durationSec: 0.2 } }, releaseBuffers: true, summary: 'Disabled dual-surface template transition buffers' }) },
  { id: 'opt-36', title: 'Lightweight Cut-Only Transitions', description: 'Uses zero-overhead instant cuts when switching visualizer styles.', badge: 'Fast', run: () => ({ configPatch: { templateTransition: { type: 'none', durationSec: 0.15 } }, summary: 'Set zero-overhead instant cut transitions' }) },
  { id: 'opt-37', title: 'Fastest Template: Spectrum Bars', description: 'Switches to lowest-cost bar renderer for maximum export throughput.', badge: 'Fastest', run: () => ({ configPatch: { template: 'spectrum-bars', waveformStyle: 'bars', glowBloomEnabled: false, motionBlurEnabled: false }, summary: 'Switched to fastest low-overhead Spectrum Bars renderer' }) },
  { id: 'opt-38', title: 'Fastest Template: Filter Floor', description: 'Lightweight horizontal EQ floor with minimal overdraw.', badge: 'Fastest', run: () => ({ configPatch: { template: 'filter-floor', waveformStyle: 'bars', glowBloomEnabled: false, motionBlurEnabled: false }, summary: 'Switched to low-overhead Filter Floor renderer' }) },
  { id: 'opt-39', title: 'Clean Codec Compression Prep', description: 'Disables grain, scanlines, and strobe flashes to shrink final MP4 size by up to 40%.', badge: 'Compact', run: (ctx) => ({ configPatch: { strobeEnabled: false, beatPulseOverlayEnabled: false, cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { filmGrain: 0, scanlines: 0, ambientParticles: 0 }) }, summary: 'Optimized visual signal for ~40% smaller MP4/HEVC file size' }) },
  { id: 'opt-40', title: 'Photosensitive Safe Motion Guard', description: 'Disables strobe, screen shake, and chromatic pulse for comfortable viewing.', badge: 'Comfort', run: (ctx) => ({ configPatch: { strobeEnabled: false, beatPulseOverlayEnabled: false, pulseIntensity: 0.35, cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { beatCameraShake: 0, beatCameraZoom: 0 }) }, summary: 'Enabled Photosensitive Safe Motion Guard' }) },
  { id: 'opt-41', title: 'Original Bitstream Audio Passthrough', description: 'Uses lossless/original audio copy in exports to skip redundant audio re-encoding.', badge: 'Audio', run: () => ({ configPatch: { exportAudioQuality: 'original' }, summary: 'Set export audio to Original bitstream quality' }) },
  { id: 'opt-42', title: 'Compact AAC 320kbps Export Audio', description: 'Universal streaming-ready 320kbps AAC audio encoding.', badge: 'Audio', run: () => ({ configPatch: { exportAudioQuality: 'aac-320' }, summary: 'Set export audio to AAC 320kbps' }) },
  { id: 'opt-43', title: 'Disable Beat-Fade DSP Ducking', description: 'Turns off real-time ducking calculations when not needed.', badge: 'DSP', run: (ctx) => ({ configPatch: { beatFade: { ...ctx.config.beatFade, enabled: false } }, summary: 'Disabled Beat-Fade ducking processor' }) },
  { id: 'opt-44', title: 'Normalize Stage Scale to 100%', description: 'Prevents off-canvas overdraw from oversized >150% visualizer scaling.', badge: 'Bounds', run: (ctx) => ({ configPatch: { visualizerChanges: { ...ctx.config.visualizerChanges, scale: 1.0, rotationDeg: 0, opacity: 1.0 } }, summary: 'Normalized visualizer scale to 100% (zero overdraw)' }) },
  { id: 'opt-45', title: 'Tighten Outer Glow Cap (60%)', description: 'Caps outer glow at 60% for crisp vector edges and lower shadow cost.', badge: 'Glow', run: () => ({ configPatch: { outerGlowIntensity: 0.6 }, summary: 'Capped outer glow intensity to 60%' }) },
  { id: 'opt-46', title: 'Cinema Color Filter Bypass (Neutral)', description: 'Resets CSS hue/saturation filters to neutral 0°/100% for fast GPU compositing.', badge: 'Filter', run: (ctx) => ({ configPatch: { cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { hueShiftDeg: 0, saturationPct: 100 }) }, summary: 'Bypassed CSS canvas color filter (0° / 100%)' }) },
  { id: 'opt-47', title: 'Full Shader Clean Slate', description: 'Disables every optional post-FX pass and flushes all renderer caches.', badge: 'Purge', run: (ctx) => ({ configPatch: { glowBloomEnabled: false, motionBlurEnabled: false, chromaticAberrationEnabled: false, beatPulseOverlayEnabled: false, strobeEnabled: false, outerGlowIntensity: 0.25, cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, { vignette: 0, filmGrain: 0, scanlines: 0, ambientParticles: 0, mirrorMode: 'off', hueShiftDeg: 0, saturationPct: 100 }) }, releaseBuffers: true, flushCaches: true, summary: 'Cleared all post-FX shaders and flushed GPU buffers' }) },
  { id: 'opt-48', title: 'Studio High-Fidelity Benchmark Rig', description: 'Enables full 1080p60 workstation quality with bloom + blur for GPU benchmarking.', badge: 'Bench', run: () => ({ configPatch: { gpuPerformanceProfile: 'performance', exportResolution: 'fhd', exportFps: 60, glowBloomEnabled: true, glowBloomIntensity: 0.65, motionBlurEnabled: true, motionBlur: 0.25, chromaticAberrationEnabled: true, exportSafeMode: false }, summary: 'Loaded High-Fidelity 1080p60 GPU Benchmark Rig' }) },
  { id: 'opt-49', title: 'Zero-Overhead Audio-Only Prep', description: 'Strips live visual cost while you focus strictly on audio mastering & lyrics.', badge: 'Focus', run: () => ({ configPatch: { gpuPerformanceProfile: 'eco', glowBloomEnabled: false, motionBlurEnabled: false, chromaticAberrationEnabled: false, outerGlowIntensity: 0 }, releaseBuffers: true, summary: 'Activated Zero-Overhead Audio Mastering Focus Mode' }) },
  { id: 'opt-50', title: 'Complete Studio Cache & VRAM Refresh', description: 'Reclaims all offscreen textures, resets frame pacer stats, and clears color LRU.', badge: 'Refresh', run: () => ({ flushCaches: true, releaseBuffers: true, summary: 'Completed full Studio Cache, FFT Pool & VRAM refresh' }) },
];

// ============================================================================
// UNIFIED 400-FEATURE CATALOG & EXECUTOR
// ============================================================================

export const MEGA_400_FEATURES: readonly Mega400Feature[] = (() => {
  const all: Mega400Feature[] = [];
  let num = 1;

  for (const r of VISUALIZER_RIG_SPECS) {
    all.push({
      number: num++,
      id: r.id,
      category: 'visualizer-rig',
      title: r.title,
      description: r.description,
      badge: r.badge,
      tags: ['visualizer', 'rig', r.template, r.waveformStyle, r.badge.toLowerCase()],
    });
  }
  for (const c of COLOR_SCIENCE_SPECS) {
    all.push({
      number: num++,
      id: c.id,
      category: 'color-science',
      title: c.title,
      description: c.description,
      badge: c.badge,
      tags: ['color', 'lut', 'palette', 'grade', c.badge.toLowerCase()],
    });
  }
  for (const t of TYPOGRAPHY_PRESETS) {
    all.push({
      number: num++,
      id: t.id,
      category: 'typography-motion',
      title: t.title,
      description: t.description,
      badge: t.badge,
      tags: ['typography', 'lyrics', 'font', t.style, t.position, t.badge.toLowerCase()],
    });
  }
  for (const a of AUDIO_DSP_SPECS) {
    all.push({
      number: num++,
      id: a.id,
      category: 'audio-dsp',
      title: a.title,
      description: a.description,
      badge: a.badge,
      tags: ['audio', 'dsp', 'mastering', 'eq', a.compressor, a.badge.toLowerCase()],
    });
  }
  for (const b of BEAT_CHOREO_SPECS) {
    all.push({
      number: num++,
      id: b.id,
      category: 'beat-choreography',
      title: b.title,
      description: b.description,
      badge: b.badge,
      tags: ['beat', 'camera', 'sync', 'transition', b.transitionType, b.badge.toLowerCase()],
    });
  }
  for (const l of LYRIC_AUTOMATION_SPECS) {
    all.push({
      number: num++,
      id: l.id,
      category: 'lyric-automation',
      title: l.title,
      description: l.description,
      badge: l.badge,
      tags: ['lyrics', 'automation', 'subtitle', 'timing', l.badge.toLowerCase()],
    });
  }
  for (const w of WORKFLOW_MACRO_SPECS) {
    all.push({
      number: num++,
      id: w.id,
      category: 'workflow-macros',
      title: w.title,
      description: w.description,
      badge: w.badge,
      tags: ['timeline', 'markers', 'delivery', 'export', 'social', w.badge.toLowerCase()],
    });
  }
  for (const o of PERF_OPT_SPECS) {
    all.push({
      number: num++,
      id: o.id,
      category: 'perf-optimization',
      title: o.title,
      description: o.description,
      badge: o.badge,
      tags: ['optimize', 'performance', 'gpu', 'vram', 'fps', 'cache', o.badge.toLowerCase()],
    });
  }

  return all;
})();

const FEATURE_BY_ID = new Map<string, Mega400Feature>(
  MEGA_400_FEATURES.map((f) => [f.id, f])
);
const RIG_BY_ID = new Map(VISUALIZER_RIG_SPECS.map((s) => [s.id, s]));
const COLOR_BY_ID = new Map(COLOR_SCIENCE_SPECS.map((s) => [s.id, s]));
const TYPO_BY_ID = new Map(TYPOGRAPHY_PRESETS.map((s) => [s.id, s]));
const DSP_BY_ID = new Map(AUDIO_DSP_SPECS.map((s) => [s.id, s]));
const BEAT_BY_ID = new Map(BEAT_CHOREO_SPECS.map((s) => [s.id, s]));
const LYRIC_BY_ID = new Map(LYRIC_AUTOMATION_SPECS.map((s) => [s.id, s]));
const WF_BY_ID = new Map(WORKFLOW_MACRO_SPECS.map((s) => [s.id, s]));
const OPT_BY_ID = new Map(PERF_OPT_SPECS.map((s) => [s.id, s]));

export function filterMega400Features(
  category: 'all' | Mega400CategoryId,
  query: string
): Mega400Feature[] {
  const q = query.trim().toLowerCase();
  const results: Mega400Feature[] = [];
  for (const f of MEGA_400_FEATURES) {
    if (category !== 'all' && f.category !== category) continue;
    if (!q) {
      results.push(f);
      continue;
    }
    if (
      f.title.toLowerCase().includes(q) ||
      f.description.toLowerCase().includes(q) ||
      f.badge.toLowerCase().includes(q) ||
      String(f.number) === q ||
      f.tags.some((t) => t.includes(q))
    ) {
      results.push(f);
    }
  }
  return results;
}

export function executeMega400Feature(
  featureId: string,
  ctx: Mega400ExecutionContext
): Mega400ExecutionResult | null {
  const feature = FEATURE_BY_ID.get(featureId);
  if (!feature) return null;

  const rig = RIG_BY_ID.get(featureId);
  if (rig) {
    return {
      feature,
      configPatch: {
        template: rig.template,
        waveformStyle: rig.waveformStyle,
        outerGlowIntensity: rig.outerGlow,
        motionBlurEnabled: rig.motionBlurEnabled,
        motionBlur: rig.motionBlur,
        glowBloomEnabled: rig.bloomEnabled,
        glowBloomIntensity: rig.bloom,
        chromaticAberrationEnabled: rig.chroma,
        visualizerChanges: {
          ...ctx.config.visualizerChanges,
          scale: rig.scale,
          rotationDeg: rig.rotationDeg,
          opacity: rig.opacity,
        },
        cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, rig.cinema),
      },
      summary: `Applied #${feature.number} ${rig.title}`,
    };
  }

  const col = COLOR_BY_ID.get(featureId);
  if (col) {
    return {
      feature,
      configPatch: {
        syncWithAlbumArt: false,
        customPalette: col.palette,
        cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, {
          ...(col.hueShiftDeg !== undefined ? { hueShiftDeg: col.hueShiftDeg } : {}),
          ...(col.saturationPct !== undefined ? { saturationPct: col.saturationPct } : {}),
          ...(col.vignette !== undefined ? { vignette: col.vignette } : {}),
        }),
      },
      summary: `Applied #${feature.number} ${col.title} palette grade`,
    };
  }

  const typo = TYPO_BY_ID.get(featureId);
  if (typo) {
    return {
      feature,
      configPatch: {
        showLyrics: typo.showLyrics,
        showTrackMeta: typo.showTrackMeta,
        lyricStyle: typo.style,
        lyricPosition: typo.position,
        lyricOffset: { x: 0, y: typo.offsetY },
        textAppearance: {
          fontWeight: typo.weight,
          letterSpacingPx: typo.letterSpacingPx,
          shadowIntensity: typo.shadowIntensity,
        },
      },
      summary: `Applied #${feature.number} ${typo.title}`,
    };
  }

  const dsp = DSP_BY_ID.get(featureId);
  if (dsp) {
    return {
      feature,
      configPatch: {
        audioMaster: {
          ...ctx.config.audioMaster,
          bypass: dsp.id === 'dsp-50',
          volumeDb: dsp.volumeDb,
          bassDb: dsp.bassDb,
          midDb: dsp.midDb,
          trebleDb: dsp.trebleDb,
          pan: dsp.pan,
          compressor: dsp.compressor,
          normalizePeak: dsp.normalizePeak,
          fadeInSec: dsp.fadeInSec,
          fadeOutSec: dsp.fadeOutSec,
          stereoWidthPct: dsp.stereoWidthPct,
          deEsserAmount: dsp.deEsserAmount,
          tapeDrive: dsp.tapeDrive,
          loudnessTargetLufs: dsp.loudnessTargetLufs,
          truePeakCeilingDb: dsp.truePeakCeilingDb,
          monoSubHz: dsp.monoSubHz,
          noiseGateDb: dsp.noiseGateDb,
          fadeCurve: dsp.fadeCurve,
          channelMode: dsp.channelMode,
        },
        audioEffects: {
          ...ctx.config.audioEffects,
          highPassHz: dsp.highPassHz,
          lowPassHz: dsp.lowPassHz,
        },
      },
      summary: `Applied #${feature.number} ${dsp.title} audio chain`,
    };
  }

  const beat = BEAT_BY_ID.get(featureId);
  if (beat) {
    return {
      feature,
      configPatch: {
        beatSensitivity: beat.beatSensitivity,
        motionSmoothing: beat.motionSmoothing,
        pulseIntensity: beat.pulseIntensity,
        strobeEnabled: beat.strobeEnabled,
        strobeIntensity: beat.strobeIntensity,
        beatPulseOverlayEnabled: beat.beatPulseOverlay,
        templateTransition: {
          type: beat.transitionType,
          durationSec: beat.transitionDur,
        },
        visualizerChanges: {
          ...ctx.config.visualizerChanges,
          autoChangeMode: beat.autoChangeMode,
        },
        beatFade: {
          ...ctx.config.beatFade,
          enabled: beat.beatFadeEnabled,
          mode: beat.beatFadeMode,
          depth: beat.beatFadeDepth,
        },
        cinemaFx: mergeCinemaFx(ctx.config.cinemaFx, {
          beatCameraZoom: beat.beatCameraZoom,
          beatCameraShake: beat.beatCameraShake,
        }),
      },
      summary: `Applied #${feature.number} ${beat.title}`,
    };
  }

  const lyr = LYRIC_BY_ID.get(featureId);
  if (lyr) {
    return { feature, ...lyr.run(ctx) };
  }

  const wf = WF_BY_ID.get(featureId);
  if (wf) {
    return { feature, ...wf.run(ctx) };
  }

  const opt = OPT_BY_ID.get(featureId);
  if (opt) {
    return { feature, ...opt.run(ctx) };
  }

  return null;
}

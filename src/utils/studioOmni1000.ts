import type {
  AspectRatioId,
  AudioChannelModeId,
  AudioCompressorPreset,
  AudioFadeCurveId,
  CinemaFxConfig,
  CinemaLetterboxMode,
  CinemaMirrorMode,
  ExportAudioQuality,
  ExportFps,
  ExportResolutionId,
  GpuPerformanceProfile,
  LyricCue,
  LyricFontWeight,
  LyricPositionId,
  LyricStyleId,
  PalettePreset,
  StudioThemeMode,
  TemplateTransitionType,
  TimelineMarker,
  VisualizerAutoChangeMode,
  VisualizerConfig,
  VisualizerTemplateId,
  WaveformStyleId,
  WorkspaceLayoutPreset,
} from '../types';
import type { PhotoDevelopSettings, PhotoFrameStyleId, PhotoToneCurveId } from './photoEditorEngine';
import { DEFAULT_CINEMA_FX } from './studioCinemaFx';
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

export type Omni1000CategoryId =
  | 'visualizer-rig'
  | 'audio-mastering'
  | 'video-nle'
  | 'photo-darkroom'
  | 'ai-creative'
  | 'cinema-lyrics'
  | 'export-delivery'
  | 'workspace-themes';

export type StudioSurfaceThemeId =
  | 'graphite-pro'
  | 'midnight-slate'
  | 'obsidian-oled'
  | 'nordic-carbon'
  | 'warm-broadcast'
  | 'cobalt-studio'
  | 'emerald-master'
  | 'alabaster-daylight';

export interface StudioSurfaceThemeDef {
  id: StudioSurfaceThemeId;
  name: string;
  tagline: string;
  baseMode: StudioThemeMode;
  previewSwatches: readonly [string, string, string];
  cssClass: string;
}

export const STUDIO_SURFACE_THEMES: readonly StudioSurfaceThemeDef[] = [
  {
    id: 'graphite-pro',
    name: 'Graphite Pro',
    tagline: 'Neutral neutral-dark mastering charcoal with precision cobalt blue focus',
    baseMode: 'dark',
    previewSwatches: ['#121419', '#1b1f27', '#2d8cff'],
    cssClass: 'surface-graphite-pro',
  },
  {
    id: 'midnight-slate',
    name: 'Midnight Slate',
    tagline: 'Deep editorial slate workstation tuned for long color-grading sessions',
    baseMode: 'dark',
    previewSwatches: ['#0c1220', '#162033', '#38bdf8'],
    cssClass: 'surface-midnight-slate',
  },
  {
    id: 'obsidian-oled',
    name: 'Obsidian OLED',
    tagline: 'True low-glare obsidian framing for maximum canvas & histogram contrast',
    baseMode: 'dark',
    previewSwatches: ['#060709', '#111318', '#60a5fa'],
    cssClass: 'surface-obsidian-oled',
  },
  {
    id: 'nordic-carbon',
    name: 'Nordic Carbon',
    tagline: 'Crisp matte titanium dark surfaces with understated glacier ice accent',
    baseMode: 'dark',
    previewSwatches: ['#16191d', '#21262d', '#58a6ff'],
    cssClass: 'surface-nordic-carbon',
  },
  {
    id: 'warm-broadcast',
    name: 'Warm Broadcast',
    tagline: 'Reference grading room umber neutral with amber tungsten highlight',
    baseMode: 'dark',
    previewSwatches: ['#171513', '#23201d', '#f59e0b'],
    cssClass: 'surface-warm-broadcast',
  },
  {
    id: 'cobalt-studio',
    name: 'Cobalt Studio',
    tagline: 'Modern audio-console navy charcoal paired with indigo-cyan metering',
    baseMode: 'dark',
    previewSwatches: ['#0f1322', '#192038', '#6366f1'],
    cssClass: 'surface-cobalt-studio',
  },
  {
    id: 'emerald-master',
    name: 'Emerald Mastering',
    tagline: 'Acoustic dark studio shell with precision emerald loudness accent',
    baseMode: 'dark',
    previewSwatches: ['#0e1513', '#17221f', '#10b981'],
    cssClass: 'surface-emerald-master',
  },
  {
    id: 'alabaster-daylight',
    name: 'Alabaster Daylight',
    tagline: 'Clean high-contrast daylight workstation for sunlit studios and review',
    baseMode: 'light',
    previewSwatches: ['#f4f5f7', '#ffffff', '#1473e6'],
    cssClass: 'surface-alabaster-daylight',
  },
];

export const SURFACE_THEME_STORAGE_KEY = 'trgvc.studio.surfaceTheme.v1';
export const OMNI_PHOTO_PRESET_EVENT = 'trgvc:omni-photo-preset';
export const OMNI_AI_PRESET_EVENT = 'trgvc:omni-ai-preset';
export const OMNI_VIDEO_PRESET_EVENT = 'trgvc:omni-video-preset';

export function resolveSurfaceTheme(id: string | null | undefined): StudioSurfaceThemeDef {
  return STUDIO_SURFACE_THEMES.find((t) => t.id === id) ?? STUDIO_SURFACE_THEMES[0];
}

export interface Omni1000CategoryMeta {
  id: Omni1000CategoryId;
  label: string;
  shortLabel: string;
  targetStudio: 'audio' | 'video' | 'visualizer' | 'picture' | 'ai' | 'global';
  count: number;
  description: string;
}

export interface OmniVideoGradeDispatch {
  label: string;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  hueDeg?: number;
  vignette?: number;
  aspectRatio?: AspectRatioId;
  fps?: ExportFps;
}

export interface OmniAiPromptDispatch {
  tab: 'music' | 'image' | 'video' | 'transcribe';
  prompt: string;
  title: string;
  upscaleResolution?: '2k' | '4k' | '8k';
  aspectRatio?: '16:9' | '9:16' | '1:1' | '4:5';
}

export interface OmniPhotoPresetDispatch {
  label: string;
  patch: Partial<PhotoDevelopSettings>;
}

export interface Omni1000Feature {
  number: number; // 1..1040
  id: string;
  category: Omni1000CategoryId;
  subCategory: string;
  title: string;
  description: string;
  swatches?: readonly [string, string];
  targetStudio: 'audio' | 'video' | 'visualizer' | 'picture' | 'ai' | 'global';
  tags: readonly string[];
}

export interface Omni1000ExecutionContext {
  config: VisualizerConfig;
  activePalette: PalettePreset;
  cues: LyricCue[];
  markers: TimelineMarker[];
  durationSec: number;
  currentTime: number;
  effectiveBpm: number;
  fileName?: string | null;
}

export interface Omni1000ExecutionResult {
  feature: Omni1000Feature;
  configPatch?: Partial<VisualizerConfig>;
  nextCues?: LyricCue[];
  nextMarkers?: TimelineMarker[];
  surfaceThemeId?: StudioSurfaceThemeId;
  workspaceLayout?: WorkspaceLayoutPreset;
  resetPanelLayouts?: boolean;
  toggleBeatGuide?: boolean;
  switchStudio?:
    | { section: 'audio' }
    | { section: 'video'; videoSubMode: 'editor' | 'visualizer' }
    | { section: 'picture' }
    | { section: 'ai'; aiTab?: 'music' | 'image' | 'video' | 'transcribe' };
  openModal?: 'export' | 'projects' | 'batch' | 'checklist' | 'tools' | 'hardware' | 'shortcuts';
  photoDispatch?: OmniPhotoPresetDispatch;
  videoDispatch?: OmniVideoGradeDispatch;
  aiDispatch?: OmniAiPromptDispatch;
  downloadFile?: { filename: string; content: string; mime: string };
  copyText?: { label: string; content: string };
  summary: string;
}

type FeatureExecutor = (ctx: Omni1000ExecutionContext, feat: Omni1000Feature) => Omni1000ExecutionResult;

interface InternalOmniFeature extends Omni1000Feature {
  execute: FeatureExecutor;
}

function mergeAudioMaster(
  ctx: Omni1000ExecutionContext,
  patch: Partial<VisualizerConfig['audioMaster']>
): VisualizerConfig['audioMaster'] {
  return {
    ...ctx.config.audioMaster,
    bypass: false,
    ...patch,
  };
}

function mergeCinemaFx(
  ctx: Omni1000ExecutionContext,
  patch: Partial<CinemaFxConfig>
): CinemaFxConfig {
  return {
    ...DEFAULT_CINEMA_FX,
    ...(ctx.config.cinemaFx ?? {}),
    ...patch,
  };
}

function buildOmni1000Registry(): {
  features: readonly InternalOmniFeature[];
  categories: readonly Omni1000CategoryMeta[];
} {
  const list: InternalOmniFeature[] = [];
  let seq = 1;

  const pushFeature = (
    category: Omni1000CategoryId,
    subCategory: string,
    id: string,
    title: string,
    description: string,
    targetStudio: Omni1000Feature['targetStudio'],
    tags: readonly string[],
    execute: FeatureExecutor,
    swatches?: readonly [string, string]
  ) => {
    list.push({
      number: seq++,
      id,
      category,
      subCategory,
      title,
      description,
      targetStudio,
      tags,
      swatches,
      execute,
    });
  };

  // ===========================================================================
  // 1. AUDIO VISUALIZER & STAGE RIGS (130 Features)
  // ===========================================================================
  const vizTemplates: Array<{
    id: VisualizerTemplateId;
    name: string;
    wave: WaveformStyleId;
  }> = [
    { id: 'radial-pulse', name: 'Radial Pulse', wave: 'circular' },
    { id: 'spectrum-bars', name: 'Spectrum Columns', wave: 'bars' },
    { id: 'waveform-horizon', name: 'Waveform Horizon', wave: 'line' },
    { id: 'kinetic-vinyl', name: 'Kinetic Turntable', wave: 'circular' },
    { id: 'neon-wave', name: 'Neon Wave', wave: 'line' },
    { id: 'orbit-particles', name: 'Orbit Particles', wave: 'particles' },
    { id: 'mirror-matrix', name: 'Mirror Matrix', wave: 'bars' },
    { id: 'tunnel-rings', name: 'Depth Tunnel', wave: 'circular' },
    { id: 'filter-floor', name: 'Filter Floor', wave: 'bars' },
    { id: 'silk-aurora', name: 'Silk Aurora', wave: 'line' },
    { id: 'halo-eclipse', name: 'Halo Eclipse', wave: 'circular' },
    { id: 'harmonic-bars', name: 'Harmonic Spectrum', wave: 'bars' },
    { id: 'prism-crest', name: 'Prism Crest', wave: 'line' },
    { id: 'starfield-ring', name: 'Celestial Ring', wave: 'particles' },
    { id: 'cyber-grid', name: 'Retro Horizon Grid', wave: 'line' },
    { id: 'dna-helix', name: 'Harmonic Helix', wave: 'line' },
    { id: 'liquid-orb', name: 'Plasma Core', wave: 'circular' },
    { id: 'poly-mandala', name: 'Sacred Geometry', wave: 'circular' },
  ];

  const vizMoods: Array<{
    slug: string;
    name: string;
    sub: string;
    primary: string;
    secondary: string;
    bg: string;
    surface: string;
    sensitivity: number;
    smoothing: number;
    glow: number;
    bloom: number;
    blur: number;
    chroma: boolean;
    scale: number;
  }> = [
    {
      slug: 'studio-cobalt',
      name: 'Cobalt Reference',
      sub: 'Broadcast Rigs',
      primary: '#2d8cff',
      secondary: '#7cc4ff',
      bg: '#090d16',
      surface: '#131a29',
      sensitivity: 1.15,
      smoothing: 0.48,
      glow: 0.9,
      bloom: 0.45,
      blur: 0.2,
      chroma: false,
      scale: 1.02,
    },
    {
      slug: 'solar-amber',
      name: 'Solar Amber',
      sub: 'Warm Stage',
      primary: '#f59e0b',
      secondary: '#fde68a',
      bg: '#110c07',
      surface: '#1d150d',
      sensitivity: 1.25,
      smoothing: 0.42,
      glow: 1.15,
      bloom: 0.65,
      blur: 0.28,
      chroma: false,
      scale: 1.06,
    },
    {
      slug: 'emerald-pulse',
      name: 'Emerald Acoustic',
      sub: 'Precision Rigs',
      primary: '#10b981',
      secondary: '#6ee7b7',
      bg: '#07110e',
      surface: '#10201b',
      sensitivity: 1.05,
      smoothing: 0.56,
      glow: 0.85,
      bloom: 0.4,
      blur: 0.16,
      chroma: false,
      scale: 1.0,
    },
    {
      slug: 'crimson-club',
      name: 'Crimson Club',
      sub: 'High Energy',
      primary: '#f43f5e',
      secondary: '#fb923c',
      bg: '#13070b',
      surface: '#210d14',
      sensitivity: 1.55,
      smoothing: 0.28,
      glow: 1.45,
      bloom: 0.85,
      blur: 0.42,
      chroma: true,
      scale: 1.14,
    },
    {
      slug: 'silver-monolith',
      name: 'Silver Monolith',
      sub: 'Minimal Editorial',
      primary: '#e5e7eb',
      secondary: '#94a3b8',
      bg: '#0a0b0e',
      surface: '#16181f',
      sensitivity: 0.95,
      smoothing: 0.64,
      glow: 0.55,
      bloom: 0.25,
      blur: 0.12,
      chroma: false,
      scale: 0.96,
    },
    {
      slug: 'violet-velvet',
      name: 'Violet Velvet',
      sub: 'Ambient & Lo-Fi',
      primary: '#a78bfa',
      secondary: '#38bdf8',
      bg: '#0c0916',
      surface: '#171229',
      sensitivity: 1.1,
      smoothing: 0.68,
      glow: 1.2,
      bloom: 0.72,
      blur: 0.35,
      chroma: false,
      scale: 1.04,
    },
    {
      slug: 'cyan-telemetry',
      name: 'Arctic Telemetry',
      sub: 'EDM & Bass',
      primary: '#06b6d4',
      secondary: '#a5f3fc',
      bg: '#061016',
      surface: '#0e1d26',
      sensitivity: 1.45,
      smoothing: 0.32,
      glow: 1.35,
      bloom: 0.78,
      blur: 0.38,
      chroma: true,
      scale: 1.1,
    },
  ];

  // 18 templates x 7 moods = 126 visualizer rigs
  for (const tpl of vizTemplates) {
    for (const mood of vizMoods) {
      pushFeature(
        'visualizer-rig',
        mood.sub,
        `omni-viz-${tpl.id}-${mood.slug}`,
        `${tpl.name} · ${mood.name}`,
        `Configures ${tpl.name} with ${mood.name} optics (${Math.round(mood.sensitivity * 100)}% beat response, ${Math.round(mood.glow * 100)}% glow, ${tpl.wave} waveform).`,
        'visualizer',
        ['visualizer', tpl.id, tpl.name.toLowerCase(), mood.slug, mood.sub.toLowerCase(), tpl.wave],
        (ctx, feat) => ({
          feature: feat,
          configPatch: {
            template: tpl.id,
            waveformStyle: tpl.wave,
            syncWithAlbumArt: false,
            customPalette: {
              id: `omni-pal-${tpl.id}-${mood.slug}`,
              name: `${tpl.name} ${mood.name}`,
              background: mood.bg,
              surface: mood.surface,
              primary: mood.primary,
              secondary: mood.secondary,
              text: '#f5f7fa',
            },
            beatSensitivity: mood.sensitivity,
            motionSmoothing: mood.smoothing,
            outerGlowIntensity: mood.glow,
            glowBloomEnabled: mood.bloom > 0.3,
            glowBloomIntensity: mood.bloom,
            motionBlurEnabled: mood.blur > 0.2,
            motionBlur: mood.blur,
            chromaticAberrationEnabled: mood.chroma,
            visualizerChanges: {
              ...ctx.config.visualizerChanges,
              scale: mood.scale,
            },
          },
          summary: `Applied ${feat.title} visualizer rig`,
        }),
        [mood.primary, mood.secondary]
      );
    }
  }

  // +4 specialized Auto-Choreography / Stage Dynamics rigs = 130
  const autoChoreoRigs: Array<{
    id: string;
    title: string;
    desc: string;
    autoChange: VisualizerAutoChangeMode;
    transition: TemplateTransitionType;
    durationSec: number;
    pulse: number;
    strobe: boolean;
  }> = [
    {
      id: 'omni-viz-choreo-16beat-zoom',
      title: '16-Beat Auto-Morph Zoom Rig',
      desc: 'Automatically transitions visualizer templates every 16 beats with smooth 0.8s zoom choreography.',
      autoChange: 'every-16-beats',
      transition: 'zoom',
      durationSec: 0.8,
      pulse: 1.25,
      strobe: false,
    },
    {
      id: 'omni-viz-choreo-32beat-fade',
      title: '32-Beat Seamless Crossfade Tour',
      desc: 'Cycles visualizer templates every 32 beats using an editorial 1.4s crossfade for full-length albums.',
      autoChange: 'every-32-beats',
      transition: 'fade',
      durationSec: 1.4,
      pulse: 0.9,
      strobe: false,
    },
    {
      id: 'omni-viz-choreo-15s-slide',
      title: '15s Dynamic Slide Showcase',
      desc: 'Swaps visualizer scenes every 15 seconds with kinetic slide transitions tuned for short-form clips.',
      autoChange: 'every-15s',
      transition: 'slide',
      durationSec: 0.65,
      pulse: 1.35,
      strobe: false,
    },
    {
      id: 'omni-viz-choreo-festival-strobe',
      title: 'Festival Peak Strobe & Kick Rig',
      desc: 'Enables controlled kick-triggered strobe pulses, high beat sensitivity, and 16-beat morphing.',
      autoChange: 'every-16-beats',
      transition: 'zoom',
      durationSec: 0.5,
      pulse: 1.75,
      strobe: true,
    },
  ];
  for (const rig of autoChoreoRigs) {
    pushFeature(
      'visualizer-rig',
      'Auto Choreography',
      rig.id,
      rig.title,
      rig.desc,
      'visualizer',
      ['visualizer', 'choreography', 'auto-change', rig.transition, rig.autoChange],
      (ctx, feat) => ({
        feature: feat,
        configPatch: {
          templateTransition: { type: rig.transition, durationSec: rig.durationSec },
          pulseIntensity: rig.pulse,
          strobeEnabled: rig.strobe,
          strobeIntensity: rig.strobe ? 0.35 : 0.15,
          visualizerChanges: {
            ...ctx.config.visualizerChanges,
            autoChangeMode: rig.autoChange,
          },
        },
        summary: `Activated ${rig.title}`,
      })
    );
  }

  // ===========================================================================
  // 2. AUDIO MASTERING & DSP CHAINS (130 Features)
  // ===========================================================================
  const audioGenres: Array<{
    slug: string;
    name: string;
    sub: string;
    bass: number;
    mid: number;
    treble: number;
    comp: AudioCompressorPreset;
    width: number;
    drive: number;
    deEsser: number;
    monoSub: number;
    hpHz: number;
    lpHz: number;
  }> = [
    { slug: 'pop-modern', name: 'Modern Pop', sub: 'Streaming Masters', bass: 2.0, mid: 0.5, treble: 2.5, comp: 'broadcast', width: 118, drive: 0.18, deEsser: 0.28, monoSub: 100, hpHz: 28, lpHz: 19500 },
    { slug: 'hiphop-808', name: 'Hip-Hop & 808 Punch', sub: 'Club & Urban', bass: 4.5, mid: -0.5, treble: 1.8, comp: 'club', width: 110, drive: 0.25, deEsser: 0.22, monoSub: 120, hpHz: 24, lpHz: 18800 },
    { slug: 'edm-festival', name: 'EDM Festival Limiter', sub: 'Club & Urban', bass: 4.0, mid: 0.8, treble: 3.0, comp: 'club', width: 132, drive: 0.3, deEsser: 0.25, monoSub: 130, hpHz: 30, lpHz: 19800 },
    { slug: 'acoustic-folk', name: 'Acoustic Warmth', sub: 'Organic & Live', bass: 0.8, mid: 1.4, treble: 1.2, comp: 'gentle', width: 108, drive: 0.14, deEsser: 0.18, monoSub: 80, hpHz: 35, lpHz: 19000 },
    { slug: 'rock-anthem', name: 'Arena Rock Drive', sub: 'Organic & Live', bass: 2.2, mid: 2.0, treble: 1.8, comp: 'broadcast', width: 122, drive: 0.35, deEsser: 0.2, monoSub: 110, hpHz: 32, lpHz: 18500 },
    { slug: 'jazz-vinyl', name: 'Blue Note Vinyl', sub: 'Analog & Warmth', bass: 1.2, mid: 0.9, treble: -0.8, comp: 'gentle', width: 102, drive: 0.28, deEsser: 0.12, monoSub: 90, hpHz: 36, lpHz: 16200 },
    { slug: 'lofi-tape', name: 'Lo-Fi Cassette Satin', sub: 'Analog & Warmth', bass: 2.4, mid: 1.0, treble: -3.2, comp: 'gentle', width: 94, drive: 0.48, deEsser: 0.1, monoSub: 100, hpHz: 55, lpHz: 12800 },
    { slug: 'classical-hall', name: 'Symphonic Dynamic', sub: 'Organic & Live', bass: 0.4, mid: 0.2, treble: 0.8, comp: 'off', width: 116, drive: 0.0, deEsser: 0.0, monoSub: 0, hpHz: 22, lpHz: 20000 },
    { slug: 'podcast-voice', name: 'Broadcast Podcast Voice', sub: 'Voice & Dialogue', bass: -1.5, mid: 2.8, treble: 1.6, comp: 'broadcast', width: 85, drive: 0.1, deEsser: 0.48, monoSub: 140, hpHz: 85, lpHz: 16500 },
    { slug: 'vocal-air', name: 'Lead Vocal Presence', sub: 'Voice & Dialogue', bass: -0.8, mid: 2.2, treble: 3.4, comp: 'gentle', width: 105, drive: 0.12, deEsser: 0.42, monoSub: 110, hpHz: 75, lpHz: 19500 },
    { slug: 'techno-warehouse', name: 'Warehouse Techno Sub', sub: 'Club & Urban', bass: 5.0, mid: -1.0, treble: 2.2, comp: 'club', width: 126, drive: 0.34, deEsser: 0.15, monoSub: 145, hpHz: 26, lpHz: 19200 },
    { slug: 'cinema-trailer', name: 'Cinema IMAX Score', sub: 'Streaming Masters', bass: 3.6, mid: 1.2, treble: 2.4, comp: 'broadcast', width: 140, drive: 0.2, deEsser: 0.15, monoSub: 95, hpHz: 20, lpHz: 20000 },
    { slug: 'rnb-velvet', name: 'R&B Velvet Low-End', sub: 'Streaming Masters', bass: 3.0, mid: 0.4, treble: 1.5, comp: 'gentle', width: 120, drive: 0.22, deEsser: 0.32, monoSub: 115, hpHz: 28, lpHz: 18600 },
    { slug: 'synthwave-chrome', name: 'Synthwave Analog Air', sub: 'Analog & Warmth', bass: 2.6, mid: -0.4, treble: 2.8, comp: 'broadcast', width: 136, drive: 0.32, deEsser: 0.2, monoSub: 105, hpHz: 30, lpHz: 19000 },
    { slug: 'house-groove', name: 'Deep House Punch', sub: 'Club & Urban', bass: 3.4, mid: 0.2, treble: 2.0, comp: 'club', width: 124, drive: 0.24, deEsser: 0.18, monoSub: 125, hpHz: 28, lpHz: 19200 },
  ];

  const loudnessTargets: Array<{
    slug: string;
    label: string;
    lufs: number;
    ceiling: number;
    vol: number;
  }> = [
    { slug: 'spotify-14', label: 'Spotify -14 LUFS', lufs: -14, ceiling: -1.0, vol: 0.5 },
    { slug: 'apple-16', label: 'Apple Music -16 LUFS', lufs: -16, ceiling: -1.0, vol: 0.0 },
    { slug: 'club-8', label: 'Club Master -8 LUFS', lufs: -8, ceiling: -0.3, vol: 2.0 },
    { slug: 'youtube-14', label: 'YouTube -14 LUFS', lufs: -14, ceiling: -1.0, vol: 0.4 },
    { slug: 'broadcast-23', label: 'EBU R128 -23 LUFS', lufs: -23, ceiling: -1.5, vol: -1.0 },
    { slug: 'soundcloud-11', label: 'SoundCloud -11 LUFS', lufs: -11, ceiling: -0.5, vol: 1.2 },
    { slug: 'vinyl-15', label: 'Vinyl Cut -15 LUFS', lufs: -15, ceiling: -1.2, vol: 0.0 },
    { slug: 'podcast-16', label: 'Podcast -16 LUFS', lufs: -16, ceiling: -1.0, vol: 0.8 },
  ];

  // 15 genres x 8 loudness targets = 120 complete mastering DSP chains
  for (const genre of audioGenres) {
    for (const target of loudnessTargets) {
      pushFeature(
        'audio-mastering',
        genre.sub,
        `omni-dsp-${genre.slug}-${target.slug}`,
        `${genre.name} · ${target.label}`,
        `Full DSP chain: ${genre.bass >= 0 ? '+' : ''}${genre.bass}dB bass, ${genre.mid >= 0 ? '+' : ''}${genre.mid}dB mid, ${genre.treble >= 0 ? '+' : ''}${genre.treble}dB treble, ${genre.width}% width, ${target.lufs} LUFS.`,
        'audio',
        ['audio', 'mastering', 'dsp', genre.slug, target.slug, genre.comp, 'lufs', 'eq'],
        (ctx, feat) => ({
          feature: feat,
          configPatch: {
            audioMaster: mergeAudioMaster(ctx, {
              volumeDb: target.vol,
              bassDb: genre.bass,
              midDb: genre.mid,
              trebleDb: genre.treble,
              compressor: genre.comp,
              normalizePeak: true,
              stereoWidthPct: genre.width,
              tapeDrive: genre.drive,
              deEsserAmount: genre.deEsser,
              loudnessTargetLufs: target.lufs,
              truePeakCeilingDb: target.ceiling,
              monoSubHz: genre.monoSub,
              channelMode: 'stereo',
            }),
            audioEffects: {
              ...ctx.config.audioEffects,
              highPassHz: genre.hpHz,
              lowPassHz: genre.lpHz,
            },
          },
          summary: `Loaded ${feat.title} mastering chain`,
        })
      );
    }
  }

  // +10 Precision Diagnostic & Stereo/Fade Utilities = 130
  const audioUtilityPresets: Array<{
    id: string;
    title: string;
    desc: string;
    patch: Partial<VisualizerConfig['audioMaster']>;
  }> = [
    { id: 'omni-dsp-util-mono-check', title: 'Mono Compatibility Audit', desc: 'Sums stereo channels to mono to expose phase cancellation immediately.', patch: { channelMode: 'mono' as AudioChannelModeId, stereoWidthPct: 0 } },
    { id: 'omni-dsp-util-mid-only', title: 'Mid-Channel Solo Monitor', desc: 'Isolates center vocals, kick, and snare via Mid-Side decoding.', patch: { channelMode: 'mid-only' as AudioChannelModeId } },
    { id: 'omni-dsp-util-side-only', title: 'Side-Channel Spatial Monitor', desc: 'Isolates stereo reverbs, pads, and wide guitars to audit width.', patch: { channelMode: 'side-only' as AudioChannelModeId } },
    { id: 'omni-dsp-util-lr-swap', title: 'Stereo L/R Channel Swap', desc: 'Swaps left and right channels for perspective monitoring.', patch: { channelMode: 'swap' as AudioChannelModeId } },
    { id: 'omni-dsp-util-phase-flip', title: '180° Polarity Phase Invert', desc: 'Toggles polarity inversion to test low-end speaker alignment.', patch: { phaseInvert: true } },
    { id: 'omni-dsp-util-clean-gate', title: 'Studio Vocal Noise Gate (-48 dB)', desc: 'Attenuates room hiss between phrases cleanly.', patch: { noiseGateDb: -48, deEsserAmount: 0.35 } },
    { id: 'omni-dsp-util-exp-fades', title: 'Exponential Cinema Fades (2s / 3s)', desc: 'Applies smooth exponential fade-in and fade-out curves.', patch: { fadeInSec: 2.0, fadeOutSec: 3.0, fadeCurve: 'exp' as AudioFadeCurveId } },
    { id: 'omni-dsp-util-log-fades', title: 'Logarithmic Radio Fades (0.8s / 2.5s)', desc: 'Applies crisp logarithmic radio intro/outro envelopes.', patch: { fadeInSec: 0.8, fadeOutSec: 2.5, fadeCurve: 'log' as AudioFadeCurveId } },
    { id: 'omni-dsp-util-ultra-wide', title: 'Ultra-Wide Stereo Expander (155%)', desc: 'Opens stereo width to 155% while keeping sub-bass mono below 110Hz.', patch: { stereoWidthPct: 155, monoSubHz: 110, channelMode: 'stereo' as AudioChannelModeId } },
    { id: 'omni-dsp-util-flat-bypass', title: 'Reference Flat Unity Reset', desc: 'Resets EQ, drive, pan, and dynamics to transparent unity gain.', patch: { volumeDb: 0, bassDb: 0, midDb: 0, trebleDb: 0, pan: 0, compressor: 'off', tapeDrive: 0, deEsserAmount: 0, stereoWidthPct: 100, channelMode: 'stereo' as AudioChannelModeId, phaseInvert: false } },
  ];
  for (const util of audioUtilityPresets) {
    pushFeature(
      'audio-mastering',
      'Monitoring & Utility',
      util.id,
      util.title,
      util.desc,
      'audio',
      ['audio', 'utility', 'monitor', 'stereo', 'fade', 'phase'],
      (ctx, feat) => ({
        feature: feat,
        configPatch: { audioMaster: mergeAudioMaster(ctx, util.patch) },
        summary: `Applied ${util.title}`,
      })
    );
  }

  // ===========================================================================
  // 3. VIDEO EDITOR & NLE PRO (130 Features)
  // ===========================================================================
  const videoLooks: Array<{
    slug: string;
    name: string;
    sub: string;
    hue: number;
    sat: number;
    vignette: number;
    grain: number;
    brightness: number;
    contrast: number;
    swatches: readonly [string, string];
  }> = [
    { slug: 'arri-logc', name: 'ARRI Alexa Rec.709', sub: 'Cinema LUTs', hue: -2, sat: 108, vignette: 0.24, grain: 0.08, brightness: 1.02, contrast: 1.08, swatches: ['#3b82f6', '#f59e0b'] },
    { slug: 'teal-orange', name: 'Blockbuster Teal & Orange', sub: 'Cinema LUTs', hue: -8, sat: 122, vignette: 0.36, grain: 0.1, brightness: 0.99, contrast: 1.16, swatches: ['#0d9488', '#ea580c'] },
    { slug: 'kodak-2383', name: 'Kodak 2383 Print Film', sub: 'Film Emulation', hue: 4, sat: 114, vignette: 0.32, grain: 0.16, brightness: 1.0, contrast: 1.14, swatches: ['#d97706', '#1e3a8a'] },
    { slug: 'bleach-bypass', name: 'Silver Bleach Bypass', sub: 'Film Emulation', hue: 0, sat: 64, vignette: 0.44, grain: 0.22, brightness: 0.96, contrast: 1.28, swatches: ['#64748b', '#cbd5e1'] },
    { slug: 'nordic-noir', name: 'Nordic Cold Thriller', sub: 'Drama & Noir', hue: -18, sat: 78, vignette: 0.42, grain: 0.14, brightness: 0.94, contrast: 1.18, swatches: ['#1d4ed8', '#94a3b8'] },
    { slug: 'tokyo-neon', name: 'Tokyo Night Neon', sub: 'Music Video', hue: 14, sat: 138, vignette: 0.34, grain: 0.12, brightness: 0.98, contrast: 1.2, swatches: ['#ec4899', '#06b6d4'] },
    { slug: 'golden-hour', name: 'California Golden Hour', sub: 'Commercial', hue: 10, sat: 118, vignette: 0.22, grain: 0.08, brightness: 1.05, contrast: 1.06, swatches: ['#fbbf24', '#fb7185'] },
    { slug: 'documentary-clean', name: 'BBC Documentary Neutral', sub: 'Broadcast', hue: 0, sat: 100, vignette: 0.12, grain: 0.04, brightness: 1.01, contrast: 1.04, swatches: ['#475569', '#e2e8f0'] },
    { slug: 'vhs-90s', name: '90s Analog Broadcast', sub: 'Retro & VHS', hue: 6, sat: 92, vignette: 0.48, grain: 0.32, brightness: 0.97, contrast: 1.12, swatches: ['#a855f7', '#eab308'] },
    { slug: 'emerald-matrix', name: 'Sci-Fi Emerald Grade', sub: 'Sci-Fi & FX', hue: -26, sat: 112, vignette: 0.38, grain: 0.12, brightness: 0.96, contrast: 1.22, swatches: ['#059669', '#34d399'] },
    { slug: 'monochrome-imax', name: 'B&W IMAX High Contrast', sub: 'Drama & Noir', hue: 0, sat: 40, vignette: 0.45, grain: 0.2, brightness: 0.98, contrast: 1.32, swatches: ['#111827', '#f3f4f6'] },
    { slug: 'pastel-editorial', name: 'Fashion Pastel Soft', sub: 'Commercial', hue: 5, sat: 88, vignette: 0.16, grain: 0.06, brightness: 1.06, contrast: 0.96, swatches: ['#f9a8d4', '#93c5fd'] },
    { slug: 'desert-ochre', name: 'Dune Amber Ochre', sub: 'Cinema LUTs', hue: 16, sat: 116, vignette: 0.3, grain: 0.15, brightness: 1.0, contrast: 1.15, swatches: ['#b45309', '#fcd34d'] },
    { slug: 'cyber-cobalt', name: 'Cyber Cobalt Chrome', sub: 'Sci-Fi & FX', hue: -14, sat: 128, vignette: 0.35, grain: 0.1, brightness: 0.99, contrast: 1.2, swatches: ['#2563eb', '#38bdf8'] },
    { slug: 'warm-studio', name: 'Warm Studio Interview', sub: 'Broadcast', hue: 6, sat: 106, vignette: 0.18, grain: 0.05, brightness: 1.03, contrast: 1.05, swatches: ['#d97706', '#e5e7eb'] },
    { slug: 'midnight-violet', name: 'Midnight Club Violet', sub: 'Music Video', hue: 22, sat: 132, vignette: 0.4, grain: 0.14, brightness: 0.95, contrast: 1.22, swatches: ['#7c3aed', '#f472b6'] },
  ];

  const videoFramings: Array<{
    slug: string;
    label: string;
    aspect: AspectRatioId;
    letterbox: CinemaLetterboxMode;
    fps: ExportFps;
    blur: number;
  }> = [
    { slug: '16-9-235', label: 'Anamorphic 2.35:1', aspect: '16:9', letterbox: '2.35:1', fps: 30, blur: 0.24 },
    { slug: '16-9-60', label: '16:9 UHD 60fps', aspect: '16:9', letterbox: 'off', fps: 60, blur: 0.18 },
    { slug: '16-9-185', label: 'Cinema Flat 1.85:1', aspect: '16:9', letterbox: '1.85:1', fps: 30, blur: 0.22 },
    { slug: '9-16-60', label: 'Vertical 9:16 60fps', aspect: '9:16', letterbox: 'off', fps: 60, blur: 0.2 },
    { slug: '1-1-60', label: 'Square 1:1 60fps', aspect: '1:1', letterbox: 'off', fps: 60, blur: 0.16 },
    { slug: '9-16-30', label: 'Vertical Cinema 30fps', aspect: '9:16', letterbox: 'off', fps: 30, blur: 0.28 },
    { slug: '16-9-30', label: 'Film 16:9 30fps', aspect: '16:9', letterbox: 'off', fps: 30, blur: 0.25 },
    { slug: '1-1-30', label: 'Editorial 1:1 30fps', aspect: '1:1', letterbox: 'off', fps: 30, blur: 0.2 },
  ];

  // 16 looks x 8 framings = 128 NLE color & framing presets
  for (const look of videoLooks) {
    for (const frame of videoFramings) {
      pushFeature(
        'video-nle',
        look.sub,
        `omni-vid-${look.slug}-${frame.slug}`,
        `${look.name} · ${frame.label}`,
        `Video NLE grade & framing: ${look.sat}% saturation, ${Math.round(look.vignette * 100)}% vignette, ${frame.aspect} @ ${frame.fps}fps${frame.letterbox !== 'off' ? ` (${frame.letterbox} matte)` : ''}.`,
        'video',
        ['video', 'nle', 'lut', 'grade', look.slug, frame.slug, frame.aspect, `${frame.fps}fps`],
        (ctx, feat) => ({
          feature: feat,
          configPatch: {
            aspectRatio: frame.aspect,
            exportFps: frame.fps,
            motionBlurEnabled: frame.blur > 0.18,
            motionBlur: frame.blur,
            cinemaFx: mergeCinemaFx(ctx, {
              hueShiftDeg: look.hue,
              saturationPct: look.sat,
              vignette: look.vignette,
              filmGrain: look.grain,
              letterbox: frame.letterbox,
            }),
          },
          videoDispatch: {
            label: feat.title,
            brightness: look.brightness,
            contrast: look.contrast,
            saturation: look.sat / 100,
            hueDeg: look.hue,
            vignette: look.vignette,
            aspectRatio: frame.aspect,
            fps: frame.fps,
          },
          summary: `Applied ${feat.title} video grade & framing`,
        }),
        look.swatches
      );
    }
  }

  // +2 NLE Timeline/EDL Export Macros = 130
  pushFeature(
    'video-nle',
    'Timeline & EDL',
    'omni-vid-edl-export',
    'Export CMX 3600 Timeline EDL',
    'Downloads a broadcast-compatible CMX 3600 EDL file of all timeline markers for Premiere Pro & DaVinci Resolve.',
    'video',
    ['video', 'edl', 'premiere', 'resolve', 'markers', 'export'],
    (ctx, feat) => ({
      feature: feat,
      downloadFile: {
        filename: `${(ctx.config.trackTitle || 'trgvc-sequence').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.edl`,
        content: exportMarkersAsEdl(ctx.markers, ctx.config.trackTitle || 'TRGVC Sequence', ctx.config.exportFps),
        mime: 'text/plain;charset=utf-8',
      },
      summary: `Exported CMX 3600 EDL (${ctx.markers.length} markers)`,
    })
  );
  pushFeature(
    'video-nle',
    'Timeline & EDL',
    'omni-vid-auto-structure-markers',
    'Generate Verse/Chorus Edit Markers',
    'Automatically places musical structure edit cues (Intro, Verse, Drop, Chorus, Outro) across your timeline.',
    'video',
    ['video', 'markers', 'structure', 'timeline', 'beats'],
    (ctx, feat) => {
      const nextMarkers = estimateTrackStructureMarkers(
        [],
        Math.max(30, ctx.durationSec),
        ctx.effectiveBpm || 120
      );
      return {
        feature: feat,
        nextMarkers,
        summary: `Placed ${nextMarkers.length} musical edit markers on timeline`,
      };
    }
  );

  // ===========================================================================
  // 4. PHOTO DARKROOM & RETOUCH STUDIO (130 Features)
  // ===========================================================================
  const photoStocks: Array<{
    slug: string;
    name: string;
    sub: string;
    exposureEv: number;
    contrast: number;
    highlights: number;
    shadows: number;
    temperature: number;
    tint: number;
    vibrance: number;
    saturation: number;
    clarity: number;
    toneCurve: PhotoToneCurveId;
    grain: number;
    vignette: number;
    bwMode: boolean;
    swatches: readonly [string, string];
  }> = [
    { slug: 'portra-400', name: 'Kodak Portra 400', sub: 'Analog Film Stocks', exposureEv: 0.15, contrast: 8, highlights: -16, shadows: 18, temperature: 10, tint: 4, vibrance: 12, saturation: -4, clarity: 6, toneCurve: 'matte-film', grain: 18, vignette: 12, bwMode: false, swatches: ['#e2a878', '#6b8e9b'] },
    { slug: 'ektar-100', name: 'Kodak Ektar 100 Vivid', sub: 'Analog Film Stocks', exposureEv: 0.05, contrast: 22, highlights: -10, shadows: 8, temperature: 8, tint: 2, vibrance: 28, saturation: 14, clarity: 18, toneCurve: 's-curve', grain: 10, vignette: 14, bwMode: false, swatches: ['#dc2626', '#2563eb'] },
    { slug: 'cinestill-800t', name: 'CineStill 800T Tungsten', sub: 'Night & Neon', exposureEv: 0.0, contrast: 18, highlights: -20, shadows: 14, temperature: -24, tint: 6, vibrance: 20, saturation: 8, clarity: 14, toneCurve: 'cinema-rolloff', grain: 24, vignette: 24, bwMode: false, swatches: ['#0ea5e9', '#ef4444'] },
    { slug: 'fuji-velvia', name: 'Fujichrome Velvia 50', sub: 'Landscape & Nature', exposureEv: 0.0, contrast: 26, highlights: -12, shadows: 6, temperature: 4, tint: 8, vibrance: 34, saturation: 18, clarity: 22, toneCurve: 's-curve', grain: 8, vignette: 16, bwMode: false, swatches: ['#16a34a', '#a855f7'] },
    { slug: 'fuji-pro400h', name: 'Fuji Pro 400H Airy', sub: 'Portrait & Fashion', exposureEv: 0.25, contrast: -4, highlights: -18, shadows: 24, temperature: -6, tint: -8, vibrance: 10, saturation: -8, clarity: 4, toneCurve: 'high-key', grain: 14, vignette: 8, bwMode: false, swatches: ['#93c5fd', '#bbf7d0'] },
    { slug: 'ilford-hp5', name: 'Ilford HP5 Plus 400 B&W', sub: 'Monochrome Darkroom', exposureEv: 0.05, contrast: 28, highlights: -10, shadows: 14, temperature: 0, tint: 0, vibrance: 0, saturation: -100, clarity: 24, toneCurve: 'matte-film', grain: 32, vignette: 26, bwMode: true, swatches: ['#18181b', '#d4d4d8'] },
    { slug: 'leica-mono', name: 'Leica Monochrom Crisp', sub: 'Monochrome Darkroom', exposureEv: 0.0, contrast: 38, highlights: -14, shadows: 10, temperature: 0, tint: 0, vibrance: 0, saturation: -100, clarity: 34, toneCurve: 's-curve', grain: 12, vignette: 20, bwMode: true, swatches: ['#09090b', '#f4f4f5'] },
    { slug: 'editorial-clean', name: 'Magazine Editorial Neutral', sub: 'Portrait & Fashion', exposureEv: 0.12, contrast: 12, highlights: -12, shadows: 14, temperature: 2, tint: 0, vibrance: 14, saturation: 2, clarity: 16, toneCurve: 'linear', grain: 4, vignette: 8, bwMode: false, swatches: ['#e5e7eb', '#374151'] },
    { slug: 'studio-moody', name: 'Low-Key Studio Chiaroscuro', sub: 'Portrait & Fashion', exposureEv: -0.25, contrast: 30, highlights: -18, shadows: -12, temperature: 6, tint: 2, vibrance: 8, saturation: -10, clarity: 24, toneCurve: 'low-key', grain: 14, vignette: 38, bwMode: false, swatches: ['#27272a', '#b45309'] },
    { slug: 'nordic-arch', name: 'Nordic Architecture Cool', sub: 'Architecture & Urban', exposureEv: 0.05, contrast: 16, highlights: -14, shadows: 16, temperature: -16, tint: -2, vibrance: 10, saturation: -12, clarity: 28, toneCurve: 'linear', grain: 6, vignette: 14, bwMode: false, swatches: ['#334155', '#bae6fd'] },
    { slug: 'golden-coastal', name: 'Mediterranean Sun Warm', sub: 'Landscape & Nature', exposureEv: 0.18, contrast: 14, highlights: -16, shadows: 20, temperature: 22, tint: 6, vibrance: 22, saturation: 6, clarity: 12, toneCurve: 's-curve', grain: 10, vignette: 12, bwMode: false, swatches: ['#f59e0b', '#38bdf8'] },
    { slug: 'album-cover-punch', name: 'Album Cover Gloss HDR', sub: 'Cover Art & Social', exposureEv: 0.1, contrast: 28, highlights: -8, shadows: 16, temperature: 4, tint: 2, vibrance: 30, saturation: 12, clarity: 32, toneCurve: 's-curve', grain: 6, vignette: 18, bwMode: false, swatches: ['#2563eb', '#ec4899'] },
    { slug: 'cyber-night', name: 'Cyberpunk Wet Asphalt', sub: 'Night & Neon', exposureEv: -0.1, contrast: 26, highlights: -12, shadows: 12, temperature: -18, tint: 18, vibrance: 32, saturation: 14, clarity: 26, toneCurve: 'cinema-rolloff', grain: 16, vignette: 30, bwMode: false, swatches: ['#06b6d4', '#c026d3'] },
    { slug: 'matte-forest', name: 'Deep Pacific Pine', sub: 'Landscape & Nature', exposureEv: -0.05, contrast: 18, highlights: -14, shadows: 10, temperature: -8, tint: -10, vibrance: 14, saturation: -6, clarity: 20, toneCurve: 'matte-film', grain: 14, vignette: 24, bwMode: false, swatches: ['#065f46', '#6ee7b7'] },
    { slug: 'retro-polaroid', name: 'Instant Polaroid Fade', sub: 'Analog Film Stocks', exposureEv: 0.18, contrast: -6, highlights: -20, shadows: 26, temperature: 14, tint: -6, vibrance: 6, saturation: -14, clarity: 2, toneCurve: 'matte-film', grain: 26, vignette: 22, bwMode: false, swatches: ['#fcd34d', '#94a3b8'] },
    { slug: 'copper-bronze', name: 'Bronze Editorial Split', sub: 'Cover Art & Social', exposureEv: 0.0, contrast: 22, highlights: -12, shadows: 10, temperature: 18, tint: 8, vibrance: 12, saturation: -8, clarity: 20, toneCurve: 'cinema-rolloff', grain: 12, vignette: 22, bwMode: false, swatches: ['#92400e', '#fcd34d'] },
  ];

  const photoFinishes: Array<{
    slug: string;
    label: string;
    cropAspect: PhotoDevelopSettings['cropAspect'];
    frameStyle: PhotoFrameStyleId;
    sharpen: number;
    halation: number;
    dehaze: number;
  }> = [
    { slug: 'clean-raw', label: 'Clean Full Frame', cropAspect: 'free', frameStyle: 'none', sharpen: 18, halation: 0, dehaze: 6 },
    { slug: 'vinyl-1-1', label: '1:1 Vinyl Sleeve', cropAspect: '1:1', frameStyle: 'vinyl-sleeve', sharpen: 22, halation: 8, dehaze: 8 },
    { slug: 'gallery-4-5', label: '4:5 Gallery Border', cropAspect: '4:5', frameStyle: 'gallery-white', sharpen: 20, halation: 4, dehaze: 6 },
    { slug: 'cinema-16-9', label: '16:9 Cinema Frame', cropAspect: '16:9', frameStyle: 'cinema-letterbox', sharpen: 24, halation: 14, dehaze: 10 },
    { slug: 'story-9-16', label: '9:16 Vertical Poster', cropAspect: '9:16', frameStyle: 'keyline', sharpen: 26, halation: 6, dehaze: 12 },
    { slug: 'ultrawide-21-9', label: '21:9 Anamorphic Plate', cropAspect: '21:9', frameStyle: 'none', sharpen: 24, halation: 18, dehaze: 10 },
    { slug: 'print-4-3', label: '4:3 Print Master', cropAspect: '4:3', frameStyle: 'keyline', sharpen: 28, halation: 0, dehaze: 8 },
    { slug: 'soft-bloom', label: 'Halation Mist Finish', cropAspect: 'free', frameStyle: 'none', sharpen: 12, halation: 36, dehaze: -6 },
  ];

  // 16 photo stocks x 8 finishes = 128 Photo Darkroom presets
  for (const stock of photoStocks) {
    for (const finish of photoFinishes) {
      pushFeature(
        'photo-darkroom',
        stock.sub,
        `omni-photo-${stock.slug}-${finish.slug}`,
        `${stock.name} · ${finish.label}`,
        `Photo Darkroom recipe: ${stock.toneCurve} tone curve, ${stock.clarity}% clarity, ${stock.grain}% grain, ${finish.cropAspect} crop${finish.frameStyle !== 'none' ? ` + ${finish.frameStyle}` : ''}.`,
        'picture',
        ['photo', 'darkroom', 'retouch', 'film', stock.slug, finish.slug, stock.sub.toLowerCase()],
        (_ctx, feat) => ({
          feature: feat,
          switchStudio: { section: 'picture' },
          photoDispatch: {
            label: feat.title,
            patch: {
              exposureEv: stock.exposureEv,
              contrast: stock.contrast,
              highlights: stock.highlights,
              shadows: stock.shadows,
              temperature: stock.temperature,
              tint: stock.tint,
              vibrance: stock.vibrance,
              saturation: stock.saturation,
              clarity: stock.clarity,
              dehaze: finish.dehaze,
              toneCurve: stock.toneCurve,
              grain: stock.grain,
              vignette: stock.vignette,
              bwMode: stock.bwMode,
              sharpen: finish.sharpen,
              halation: finish.halation,
              cropAspect: finish.cropAspect,
              frameStyle: finish.frameStyle,
              duotoneEnabled: false,
            },
          },
          summary: `Applied ${feat.title} in Photo Studio`,
        }),
        stock.swatches
      );
    }
  }

  // +2 Duotone Editorial Specials = 130
  pushFeature(
    'photo-darkroom',
    'Editorial Duotone',
    'omni-photo-duotone-cobalt-ivory',
    'Cobalt & Ivory Duotone Poster',
    'Applies crisp two-tone editorial cobalt shadows and ivory highlights ideal for single artwork.',
    'picture',
    ['photo', 'duotone', 'poster', 'cobalt', 'cover'],
    (_ctx, feat) => ({
      feature: feat,
      switchStudio: { section: 'picture' },
      photoDispatch: {
        label: feat.title,
        patch: {
          duotoneEnabled: true,
          duotoneDarkHex: '#0f172a',
          duotoneLightHex: '#93c5fd',
          contrast: 24,
          clarity: 22,
          grain: 12,
        },
      },
      summary: `Applied ${feat.title} in Photo Studio`,
    }),
    ['#0f172a', '#93c5fd']
  );
  pushFeature(
    'photo-darkroom',
    'Editorial Duotone',
    'omni-photo-duotone-obsidian-gold',
    'Obsidian & Champagne Gold Duotone',
    'Applies luxury obsidian-to-champagne split mapping for collector edition album sleeves.',
    'picture',
    ['photo', 'duotone', 'gold', 'luxury', 'album'],
    (_ctx, feat) => ({
      feature: feat,
      switchStudio: { section: 'picture' },
      photoDispatch: {
        label: feat.title,
        patch: {
          duotoneEnabled: true,
          duotoneDarkHex: '#111111',
          duotoneLightHex: '#fbbf24',
          contrast: 26,
          clarity: 20,
          grain: 14,
        },
      },
      summary: `Applied ${feat.title} in Photo Studio`,
    }),
    ['#111111', '#fbbf24']
  );

  // ===========================================================================
  // 5. AI CREATIVE LAB & 4K UPSCALE BLUEPRINTS (130 Features)
  // ===========================================================================
  const aiMusicStyles = [
    { slug: 'cinematic-synth', name: 'Cinematic Analog Synthwave', prompt: 'Wide cinematic analog synthwave score at 118 BPM, warm Juno-106 pads, punchy gated snare, driving arpeggiated bassline, polished studio master.' },
    { slug: 'lofi-jazzhop', name: 'Midnight Lo-Fi Jazzhop', prompt: 'Chill midnight lo-fi jazzhop beat at 84 BPM, dusty Rhodes chords, upright acoustic bass, soft vinyl crackle, brushed snare, cozy late-night atmosphere.' },
    { slug: 'orchestral-trailer', name: 'Epic Orchestral Trailer', prompt: 'High-impact hybrid orchestral film trailer cue at 110 BPM, deep brass swells, staccato strings, sub-bass braams, thunderous taiko percussion.' },
    { slug: 'melodic-house', name: 'Sunset Melodic Deep House', prompt: 'Euphoric sunset melodic deep house at 123 BPM, warm analog pluck chords, rolling sub bass, crisp shakers, airy atmospheric vocal chops.' },
    { slug: 'ambient-piano', name: 'Nordic Felt Piano Ambient', prompt: 'Intimate Nordic felt piano composition at 72 BPM with subtle tape reverb, warm cello harmonics, spacious minimalist phrasing.' },
    { slug: 'trap-dark', name: 'Modern Dark Trap Instrumental', prompt: 'Hard-hitting dark atmospheric trap instrumental at 142 BPM, gliding 808 sub bass, crisp hi-hat rolls, eerie bell melody, clean club mix.' },
    { slug: 'indie-dream', name: 'Dream Pop Shimmer Guitar', prompt: 'Lush indie dream pop backing track at 106 BPM, chorus-drenched electric guitars, warm analog bass, tight acoustic drums, nostalgic summer mood.' },
    { slug: 'afrobeats-sun', name: 'Golden Afrobeats Groove', prompt: 'Infectious modern Afrobeats instrumental at 104 BPM, log drum groove, bright muted electric guitar riff, warm marimba chords, rhythmic percussion.' },
    { slug: 'dnb-liquid', name: 'Liquid Drum & Bass', prompt: 'Smooth liquid drum and bass at 174 BPM, crisp breakbeat, rolling sub bass, lush atmospheric pads, soulful electric piano stabs.' },
    { slug: 'acoustic-folk-pop', name: 'Warm Acoustic Indie Folk', prompt: 'Organic acoustic guitar folk-pop track at 98 BPM, fingerpicked steel strings, warm kick drum, tambourine, intimate studio room acoustics.' },
  ];

  const aiMusicMoods = [
    { slug: 'radio-clean', label: 'Radio Clean Mix', suffix: 'Clean radio-ready dynamic balance, crisp transients, zero mud.' },
    { slug: 'club-heavy', label: 'Sub-Heavy Club Cut', suffix: 'Emphasize tight sub-bass impact and wide stereo club energy.' },
    { slug: 'minimal-space', label: 'Vocal-Ready Minimal Space', suffix: 'Leave clean midrange headroom in the arrangement for lead vocals.' },
    { slug: 'live-analog', label: 'Live Tape Session', suffix: 'Recorded with warm analog tape saturation and natural studio room depth.' },
  ];

  // 10 x 4 = 40 AI Music Composer blueprints
  for (const style of aiMusicStyles) {
    for (const mood of aiMusicMoods) {
      pushFeature(
        'ai-creative',
        'AI Music Composer',
        `omni-ai-music-${style.slug}-${mood.slug}`,
        `${style.name} · ${mood.label}`,
        `Loads a curated Lyria 3 music production prompt directly into AI Lab (${mood.label}).`,
        'ai',
        ['ai', 'music', 'lyria', 'composer', style.slug, mood.slug],
        (_ctx, feat) => ({
          feature: feat,
          switchStudio: { section: 'ai', aiTab: 'music' },
          aiDispatch: {
            tab: 'music',
            title: feat.title,
            prompt: `${style.prompt} ${mood.suffix}`,
          },
          summary: `Loaded "${feat.title}" into AI Music Composer`,
        })
      );
    }
  }

  const aiVisualSubjects = [
    { slug: 'vinyl-cover', name: 'Minimalist Vinyl Album Cover', prompt: 'Ultra-clean minimalist album cover art, sculptural architectural concrete and diffused cobalt studio light, medium-format Hasselblad photography, crisp negative space.' },
    { slug: 'neon-stage', name: 'Concert Stage Atmosphere', prompt: 'Wide 4K concert stage backdrop, volumetric tungsten and cyan light beams cutting through subtle haze, dramatic symmetry, anamorphic cinema photography.' },
    { slug: 'liquid-glass', name: 'Refractive Liquid Glass', prompt: 'Macro studio photography of iridescent refractive liquid glass ripples over deep obsidian slate, razor-sharp specular highlights, editorial 8K detail.' },
    { slug: 'nordic-horizon', name: 'Nordic Mist Landscape', prompt: 'Atmospheric Nordic fjord at blue hour, glassy dark water reflection, minimalist editorial landscape photography, subtle silver mist, 4K clarity.' },
    { slug: 'analog-synth', name: 'Vintage Studio Synthesizer', prompt: 'Close-up macro product photography of a brushed aluminum vintage analog synthesizer with warm amber LED indicators, shallow depth of field, studio key light.' },
    { slug: 'cyber-city', name: 'Rain-Slicked Tokyo Alley', prompt: 'Cinematic night photography of a rain-slicked futuristic Tokyo avenue reflecting soft teal and magenta signage, 35mm anamorphic lens, rich shadows.' },
    { slug: 'abstract-silk', name: 'Flowing Metallic Silk Waves', prompt: 'High-fashion 3D sculptural metallic silk waves suspended in dark studio space, subtle champagne gold rim lighting, ultra-smooth luxury aesthetic.' },
    { slug: 'botanical-shadow', name: 'Editorial Botanical Shadow', prompt: 'Architectural warm sunlight casting crisp palm leaf shadows across textured travertine plaster wall, serene editorial design photography.' },
    { slug: 'cosmic-nebula', name: 'Deep Space Acoustic Nebula', prompt: 'High-resolution astronomical photography of a luminous deep-cobalt and violet cosmic dust nebula, crisp pinpoint starfield, balanced contrast.' },
    { slug: 'portrait-rim', name: 'Chiaroscuro Artist Portrait', prompt: 'Dramatic studio musician silhouette lit by a single crisp cool-blue rim light against matte charcoal backdrop, timeless editorial photography.' },
  ];

  const aiImageFormats: Array<{ slug: string; label: string; aspect: '16:9' | '9:16' | '1:1' | '4:5'; suffix: string }> = [
    { slug: '4k-16-9', label: '4K Widescreen 16:9', aspect: '16:9', suffix: 'Framed for 16:9 widescreen 4K YouTube stage backdrop.' },
    { slug: 'cover-1-1', label: 'Album Square 1:1', aspect: '1:1', suffix: 'Composed symmetrically for 1:1 streaming album cover artwork.' },
    { slug: 'reel-9-16', label: 'Vertical 9:16 Backdrop', aspect: '9:16', suffix: 'Framed vertically for 9:16 Reels, Shorts, and Spotify Canvas.' },
    { slug: 'poster-4-5', label: 'Editorial Poster 4:5', aspect: '4:5', suffix: 'Balanced 4:5 editorial composition with clean title breathing room.' },
    { slug: 'upscale-detail', label: 'Ultra-Crisp 4K Plate', aspect: '16:9', suffix: 'Render with tack-sharp micro-texture, natural film grain, and zero artifacts.' },
  ];

  // 10 x 5 = 50 AI 4K Image & Art Direction blueprints
  for (const subj of aiVisualSubjects) {
    for (const fmt of aiImageFormats) {
      pushFeature(
        'ai-creative',
        '4K Image & Art Direction',
        `omni-ai-img-${subj.slug}-${fmt.slug}`,
        `${subj.name} · ${fmt.label}`,
        `Loads a production-ready 4K image generation prompt into AI Image Lab (${fmt.aspect}).`,
        'ai',
        ['ai', 'image', '4k', 'cover', 'art', subj.slug, fmt.slug],
        (_ctx, feat) => ({
          feature: feat,
          switchStudio: { section: 'ai', aiTab: 'image' },
          aiDispatch: {
            tab: 'image',
            title: feat.title,
            aspectRatio: fmt.aspect,
            upscaleResolution: '4k',
            prompt: `${subj.prompt} ${fmt.suffix}`,
          },
          summary: `Loaded "${feat.title}" into AI 4K Image Lab`,
        })
      );
    }
  }

  const aiVideoMotions = [
    { slug: 'slow-dolly-ocean', name: 'Slow Aerial Ocean Drift', prompt: 'Slow stabilized cinematic aerial push-in over dark glassy ocean waves at twilight, gentle moonlight shimmer, 24fps film grain.' },
    { slug: 'studio-light-sweep', name: 'Volumetric Stage Light Sweep', prompt: 'Smooth slow-motion sweep of warm tungsten and cobalt stage beams through atmospheric haze in a dark concert hall.' },
    { slug: 'neon-rain-window', name: 'City Lights Through Rainy Glass', prompt: 'Macro close-up of raindrops gliding down glass with soft out-of-focus neon city bokeh glowing in the background, hypnotic loop.' },
    { slug: 'ink-water-macro', name: 'Ink Cloud Macro Bloom', prompt: 'Ultra-slow-motion macro shot of sapphire and pearl ink blooming weightlessly in clear dark water, crisp studio rim lighting.' },
    { slug: 'desert-dunes-dusk', name: 'Wind-Swept Dunes at Dusk', prompt: 'Wide anamorphic tracking shot across golden desert dunes as fine sand drifts across ridge lines in sunset light.' },
    { slug: 'starfield-warp', name: 'Deep Starfield Parallax Glide', prompt: 'Smooth hypnotic camera glide through a crisp high-contrast cosmic starfield with subtle cobalt nebula clouds.' },
    { slug: 'vinyl-needle-drop', name: 'Turntable Tonearm Macro', prompt: 'Cinematic macro shot of a vinyl record spinning steadily under warm studio tungsten light with soft dust motes floating.' },
    { slug: 'mountain-clouds', name: 'Alpine Cloud Sea Time-Lapse', prompt: 'Silky smooth cloud sea flowing over jagged alpine peaks at sunrise, crisp cinema dynamic range, zero flicker.' },
  ];

  const aiVideoStyles = [
    { slug: 'seamless-loop', label: 'Seamless Visualizer Loop', suffix: 'Smooth continuous motion designed as a seamless music video backdrop.' },
    { slug: 'slowmo-60', label: 'Ultra-Smooth Slow Motion', suffix: 'Shot at high frame rate for fluid slow-motion playback.' },
    { slug: 'anamorphic-235', label: 'Anamorphic Cinema Lens', suffix: 'Subtle anamorphic lens flare and shallow depth of field.' },
    { slug: 'minimal-dark', label: 'Low-Key Lyric Backdrop', suffix: 'Keep central frame uncluttered and dark for crisp lyric legibility.' },
    { slug: 'macro-detail', label: '4K Macro Optics', suffix: 'Tack-sharp macro lens micro-detail with natural highlight roll-off.' },
  ];

  // 8 x 5 = 40 AI Video Synthesis blueprints (40 + 50 + 40 = 130)
  for (const mot of aiVideoMotions) {
    for (const vstyle of aiVideoStyles) {
      pushFeature(
        'ai-creative',
        'AI Video Synthesis',
        `omni-ai-vid-${mot.slug}-${vstyle.slug}`,
        `${mot.name} · ${vstyle.label}`,
        `Loads a directed AI video generation scene prompt directly into AI Video Studio.`,
        'ai',
        ['ai', 'video', 'motion', 'loop', mot.slug, vstyle.slug],
        (_ctx, feat) => ({
          feature: feat,
          switchStudio: { section: 'ai', aiTab: 'video' },
          aiDispatch: {
            tab: 'video',
            title: feat.title,
            prompt: `${mot.prompt} ${vstyle.suffix}`,
          },
          summary: `Loaded "${feat.title}" into AI Video Studio`,
        })
      );
    }
  }

  // ===========================================================================
  // 6. CINEMA FX & SYNCED LYRICS (130 Features)
  // ===========================================================================
  const lyricStyles: Array<{ id: LyricStyleId; label: string }> = [
    { id: 'karaoke-glow', label: 'Karaoke Glow' },
    { id: 'editorial-fade', label: 'Editorial Fade' },
    { id: 'bold-impact', label: 'Bold Impact' },
    { id: 'typewriter-mono', label: 'Typewriter Mono' },
    { id: 'box-highlight', label: 'Caption Box' },
    { id: 'neon-outline', label: 'Neon Outline' },
  ];

  const lyricConfigs: Array<{
    slug: string;
    label: string;
    pos: LyricPositionId;
    weight: LyricFontWeight;
    spacing: number;
    shadow: number;
  }> = [
    { slug: 'cinema-bottom', label: 'Lower-Third Cinema', pos: 'bottom', weight: 600, spacing: 1.5, shadow: 1.1 },
    { slug: 'center-hero', label: 'Center Stage Hero', pos: 'center', weight: 800, spacing: 0.5, shadow: 1.4 },
    { slug: 'minimal-wide', label: 'Wide Editorial Tracking', pos: 'bottom', weight: 500, spacing: 4.5, shadow: 0.8 },
    { slug: 'punch-heavy', label: 'Heavy 900 Headline', pos: 'center', weight: 900, spacing: -0.5, shadow: 1.6 },
    { slug: 'top-broadcast', label: 'Upper Broadcast Caption', pos: 'top', weight: 700, spacing: 1.0, shadow: 1.0 },
    { slug: 'clean-crisp', label: 'Crisp Zero-Clutter', pos: 'bottom', weight: 700, spacing: 0.0, shadow: 0.6 },
    { slug: 'poster-spaced', label: 'Poster Spaced Center', pos: 'center', weight: 600, spacing: 6.0, shadow: 1.2 },
    { slug: 'reels-safe', label: 'Reels Safe Center-High', pos: 'center', weight: 800, spacing: 0.8, shadow: 1.5 },
  ];

  // 6 x 8 = 48 Lyric Typography Rigs
  for (const ls of lyricStyles) {
    for (const lc of lyricConfigs) {
      pushFeature(
        'cinema-lyrics',
        'Lyric Typography',
        `omni-lyr-type-${ls.id}-${lc.slug}`,
        `${ls.label} · ${lc.label}`,
        `Sets ${ls.label} typography (${lc.weight} weight, ${lc.spacing}px tracking, ${lc.pos} anchor).`,
        'visualizer',
        ['lyrics', 'typography', ls.id, lc.slug, lc.pos],
        (_ctx, feat) => ({
          feature: feat,
          configPatch: {
            showLyrics: true,
            lyricStyle: ls.id,
            lyricPosition: lc.pos,
            textAppearance: {
              fontWeight: lc.weight,
              letterSpacingPx: lc.spacing,
              shadowIntensity: lc.shadow,
            },
          },
          summary: `Applied ${feat.title} lyric typography`,
        })
      );
    }
  }

  // 10 Cinema Atmosphere x 6 Mirror/Camera Combos = 60 Cinema FX Rigs
  const cinemaAtmos: Array<{
    slug: string;
    name: string;
    vignette: number;
    grain: number;
    scanlines: number;
    particles: number;
    letterbox: CinemaLetterboxMode;
  }> = [
    { slug: 'clean-optics', name: 'Clean Studio Optics', vignette: 0.16, grain: 0.04, scanlines: 0, particles: 0.12, letterbox: 'off' },
    { slug: '35mm-cinema', name: '35mm Anamorphic Film', vignette: 0.36, grain: 0.22, scanlines: 0, particles: 0.2, letterbox: '2.35:1' },
    { slug: 'crt-retro', name: 'CRT Broadcast Scanline', vignette: 0.44, grain: 0.28, scanlines: 0.34, particles: 0.08, letterbox: 'off' },
    { slug: 'stardust-haze', name: 'Ambient Stardust Drift', vignette: 0.28, grain: 0.08, scanlines: 0, particles: 0.72, letterbox: 'off' },
    { slug: 'widescreen-185', name: 'Feature 1.85:1 Matte', vignette: 0.3, grain: 0.14, scanlines: 0, particles: 0.24, letterbox: '1.85:1' },
    { slug: 'velvet-vignette', name: 'Deep Velvet Vignette', vignette: 0.62, grain: 0.1, scanlines: 0, particles: 0.18, letterbox: 'off' },
    { slug: 'super8-grain', name: 'Super-8 Archival Grain', vignette: 0.5, grain: 0.44, scanlines: 0.12, particles: 0.1, letterbox: 'off' },
    { slug: 'concert-embers', name: 'Arena Floating Embers', vignette: 0.34, grain: 0.12, scanlines: 0, particles: 0.9, letterbox: '2.35:1' },
    { slug: 'cyber-scan', name: 'Holographic Scan Grid', vignette: 0.26, grain: 0.06, scanlines: 0.46, particles: 0.32, letterbox: 'off' },
    { slug: 'zero-fx', name: 'Pure Unfiltered Canvas', vignette: 0, grain: 0, scanlines: 0, particles: 0, letterbox: 'off' },
  ];

  const cameraModes: Array<{
    slug: string;
    label: string;
    mirror: CinemaMirrorMode;
    shake: number;
    zoom: number;
  }> = [
    { slug: 'static', label: 'Locked Tripod', mirror: 'off', shake: 0, zoom: 0 },
    { slug: 'kick-zoom', label: 'Beat Camera Zoom', mirror: 'off', shake: 0.08, zoom: 0.48 },
    { slug: 'club-shake', label: 'Sub-Bass Impact Shake', mirror: 'off', shake: 0.46, zoom: 0.36 },
    { slug: 'mirror-x', label: 'Horizontal Mirror', mirror: 'mirror-x', shake: 0.1, zoom: 0.25 },
    { slug: 'mirror-y', label: 'Vertical Reflection', mirror: 'mirror-y', shake: 0.08, zoom: 0.22 },
    { slug: 'quad-kaleido', label: 'Quad Kaleidoscope', mirror: 'quad', shake: 0.14, zoom: 0.32 },
  ];

  for (const atmo of cinemaAtmos) {
    for (const cam of cameraModes) {
      pushFeature(
        'cinema-lyrics',
        'Cinema FX & Camera',
        `omni-fx-${atmo.slug}-${cam.slug}`,
        `${atmo.name} · ${cam.label}`,
        `Cinema post-process: ${Math.round(atmo.grain * 100)}% grain, ${Math.round(atmo.vignette * 100)}% vignette, ${cam.mirror === 'off' ? 'standard' : cam.mirror} optics.`,
        'visualizer',
        ['cinema', 'fx', 'camera', atmo.slug, cam.slug, cam.mirror],
        (ctx, feat) => ({
          feature: feat,
          configPatch: {
            cinemaFx: mergeCinemaFx(ctx, {
              vignette: atmo.vignette,
              filmGrain: atmo.grain,
              scanlines: atmo.scanlines,
              ambientParticles: atmo.particles,
              letterbox: atmo.letterbox,
              mirrorMode: cam.mirror,
              beatCameraShake: cam.shake,
              beatCameraZoom: cam.zoom,
            }),
          },
          summary: `Applied ${feat.title} cinema optics`,
        })
      );
    }
  }

  // +22 Real Lyric Cue Automation & Subtitle Export Tools = 130
  const lyricAutomations: Array<{
    id: string;
    title: string;
    desc: string;
    run: FeatureExecutor;
  }> = [
    {
      id: 'omni-lyr-auto-smart-clean',
      title: 'Smart Clean All Lyric Cues',
      desc: 'Fixes overlaps, removes empty duplicates, and normalizes cue timing cleanly.',
      run: (ctx, feat) => {
        const cleaned = smartCleanLyricCues(ctx.cues, ctx.durationSec || undefined);
        return { feature: feat, nextCues: cleaned, summary: `Smart cleaned lyrics (${cleaned.length} cues)` };
      },
    },
    {
      id: 'omni-lyr-auto-merge-05',
      title: 'Merge Adjacent <0.5s Lyric Cues',
      desc: 'Smoothly merges rapid micro-cues under 0.5 seconds into readable lines.',
      run: (ctx, feat) => {
        const merged = mergeShortAdjacentCues(ctx.cues, 0.5);
        return {
          feature: feat,
          nextCues: merged,
          summary: `Merged rapid <0.5s lyric cues (${ctx.cues.length} → ${merged.length})`,
        };
      },
    },
    {
      id: 'omni-lyr-auto-merge-08',
      title: 'Merge Adjacent <0.8s Lyric Cues',
      desc: 'Combines quick vocal phrases under 0.8s for relaxed editorial pacing.',
      run: (ctx, feat) => {
        const merged = mergeShortAdjacentCues(ctx.cues, 0.8);
        return {
          feature: feat,
          nextCues: merged,
          summary: `Merged quick <0.8s lyric cues (${ctx.cues.length} → ${merged.length})`,
        };
      },
    },
    {
      id: 'omni-lyr-auto-fix-overlaps',
      title: 'Fix Overlapping Cue Timestamps',
      desc: 'Eliminates simultaneous cue collisions while preserving every lyric start time.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: fixOverlappingLyricCues(ctx.cues),
        summary: 'Resolved overlapping lyric timestamps',
      }),
    },
    {
      id: 'omni-lyr-auto-wrap-32',
      title: 'Auto-Wrap Lines for 9:16 Vertical (32ch)',
      desc: 'Wraps wide lyric lines to 32 characters so captions fit comfortably on mobile screens.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: autoWrapLyricCues(ctx.cues, 32),
        summary: 'Wrapped lyric cues to 32-char mobile width',
      }),
    },
    {
      id: 'omni-lyr-auto-wrap-48',
      title: 'Auto-Wrap Lines for 16:9 Broadcast (48ch)',
      desc: 'Wraps lyric lines to 48-character broadcast subtitle compliance.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: autoWrapLyricCues(ctx.cues, 48),
        summary: 'Wrapped lyric cues to 48-char broadcast width',
      }),
    },
    {
      id: 'omni-lyr-auto-split-long',
      title: 'Split Long Lyric Cues into Balanced Halves',
      desc: 'Splits overly dense captions (>48 chars) into synchronized two-part cues.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: splitLongLyricCues(ctx.cues, 48),
        summary: 'Split long lyric cues into balanced lines',
      }),
    },
    {
      id: 'omni-lyr-auto-quantize-quarter',
      title: 'Quantize Lyrics to Quarter-Note Beat Grid',
      desc: 'Snaps every lyric start time to the nearest 1/4 beat using active track BPM.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: quantizeCuesToSubdivision(ctx.cues, ctx.effectiveBpm || 120, 1),
        summary: `Quantized lyrics to 1/4 beat @ ${Math.round(ctx.effectiveBpm || 120)} BPM`,
      }),
    },
    {
      id: 'omni-lyr-auto-quantize-eighth',
      title: 'Quantize Lyrics to Eighth-Note Subdivision',
      desc: 'Tightly locks fast rap and vocal hooks to the 1/8 note rhythm grid.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: quantizeCuesToSubdivision(ctx.cues, ctx.effectiveBpm || 120, 2),
        summary: `Quantized lyrics to 1/8 note @ ${Math.round(ctx.effectiveBpm || 120)} BPM`,
      }),
    },
    {
      id: 'omni-lyr-auto-close-gaps',
      title: 'Close Tiny Silent Cue Gaps (<0.35s)',
      desc: 'Eliminates jarring blink-out gaps between back-to-back sung phrases.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: closeTinyCueGaps(ctx.cues, 0.35),
        summary: 'Closed tiny gaps between lyric cues',
      }),
    },
    {
      id: 'omni-lyr-auto-min-dur',
      title: 'Enforce 1.2s Minimum Readability Duration',
      desc: 'Extends ultra-short captions so viewers always have time to read each line.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: enforceMinimumCueDuration(ctx.cues, 1.2),
        summary: 'Enforced 1.2s minimum lyric readability duration',
      }),
    },
    {
      id: 'omni-lyr-auto-dedupe',
      title: 'Remove Empty & Duplicate Cues',
      desc: 'Strips blank cue rows and accidental duplicate consecutive lines.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: removeEmptyAndDuplicateCues(ctx.cues),
        summary: 'Cleaned empty and duplicate lyric cues',
      }),
    },
    {
      id: 'omni-lyr-auto-strip-brackets',
      title: 'Strip [Chorus] / (Ad-Lib) Annotations',
      desc: 'Removes bracketed section tags and non-sung stage notes cleanly.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: stripBracketedAnnotations(ctx.cues),
        summary: 'Removed bracketed lyric annotations',
      }),
    },
    {
      id: 'omni-lyr-auto-norm-punct',
      title: 'Normalize Lyric Punctuation & Spacing',
      desc: 'Cleans extra spaces, smart quotes, and inconsistent trailing punctuation.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: normalizeLyricPunctuation(ctx.cues),
        summary: 'Normalized lyric punctuation and spacing',
      }),
    },
    {
      id: 'omni-lyr-auto-strip-punct',
      title: 'Minimalist Strip All Punctuation',
      desc: 'Removes commas and periods for clean modern music-video lyric aesthetics.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: stripPunctuationFromCues(ctx.cues),
        summary: 'Stripped lyric punctuation for clean visual style',
      }),
    },
    {
      id: 'omni-lyr-auto-radio-clean',
      title: 'Radio-Safe Clean Edit Filter',
      desc: 'Masks explicit terms cleanly for broadcast and family-friendly deliveries.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: censorExplicitLyrics(ctx.cues).cues,
        summary: 'Applied radio-safe lyric filter',
      }),
    },
    {
      id: 'omni-lyr-auto-break-4w',
      title: 'Kinetic 4-Word Line Breaks',
      desc: 'Formats lyrics into punchy 4-word bursts ideal for short-form Reels/TikTok.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: addLineBreaksEveryNWords(ctx.cues, 4),
        summary: 'Formatted lyrics with 4-word kinetic breaks',
      }),
    },
    {
      id: 'omni-lyr-auto-leadin',
      title: 'Insert 0.15s Vocal Lead-In Anticipation',
      desc: 'Shifts cues 150ms earlier so viewers read the line right as the vocal hits.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: insertLeadInGap(ctx.cues, 0.15),
        summary: 'Applied 150ms lyric anticipation lead-in',
      }),
    },
    {
      id: 'omni-lyr-auto-distribute',
      title: 'Evenly Distribute Unsynced Cues Across Track',
      desc: 'Spreads lyrics uniformly across the full track duration as a quick starting grid.',
      run: (ctx, feat) => ({
        feature: feat,
        nextCues: distributeCuesEvenly(ctx.cues, 0, Math.max(10, ctx.durationSec)),
        summary: 'Distributed lyric cues evenly across track',
      }),
    },
    {
      id: 'omni-lyr-export-vtt',
      title: 'Download WebVTT Subtitles (.vtt)',
      desc: 'Exports W3C WebVTT captions ready for YouTube, Vimeo, and web players.',
      run: (ctx, feat) => ({
        feature: feat,
        downloadFile: {
          filename: `${(ctx.config.trackTitle || 'lyrics').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vtt`,
          content: formatWebVtt(ctx.cues),
          mime: 'text/vtt;charset=utf-8',
        },
        summary: `Exported WebVTT (${ctx.cues.length} cues)`,
      }),
    },
    {
      id: 'omni-lyr-export-ass',
      title: 'Download Styled ASS Subtitles (.ass)',
      desc: 'Exports Advanced SubStation Alpha subtitles with styling for FFmpeg burn-in.',
      run: (ctx, feat) => ({
        feature: feat,
        downloadFile: {
          filename: `${(ctx.config.trackTitle || 'lyrics').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ass`,
          content: formatAssSubtitles(ctx.cues, { title: ctx.config.trackTitle || 'TRGVC Track' }),
          mime: 'text/plain;charset=utf-8',
        },
        summary: `Exported styled ASS subtitle file`,
      }),
    },
    {
      id: 'omni-lyr-export-json-csv',
      title: 'Download Synced Lyrics Data (.json)',
      desc: 'Exports machine-readable timestamped lyric cues for downstream pipelines.',
      run: (ctx, feat) => ({
        feature: feat,
        downloadFile: {
          filename: `${(ctx.config.trackTitle || 'lyrics').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-cues.json`,
          content: formatJsonLyrics(ctx.cues),
          mime: 'application/json;charset=utf-8',
        },
        summary: `Exported synced lyric JSON (${ctx.cues.length} cues)`,
      }),
    },
  ];

  for (const auto of lyricAutomations) {
    pushFeature(
      'cinema-lyrics',
      'Lyric Automation',
      auto.id,
      auto.title,
      auto.desc,
      'visualizer',
      ['lyrics', 'automation', 'subtitles', 'sync', 'clean'],
      auto.run
    );
  }

  // ===========================================================================
  // 7. 4K GPU EXPORT & DELIVERY PROFILES (130 Features)
  // ===========================================================================
  const deliveryPlatforms: Array<{
    slug: string;
    name: string;
    sub: string;
    aspect: AspectRatioId;
    res: ExportResolutionId;
    fps: ExportFps;
    audio: ExportAudioQuality;
  }> = [
    { slug: 'youtube-4k60', name: 'YouTube 4K60 Master', sub: 'YouTube & Cinema', aspect: '16:9', res: '4k', fps: 60, audio: 'original' },
    { slug: 'youtube-4k30', name: 'YouTube 4K30 Cinema', sub: 'YouTube & Cinema', aspect: '16:9', res: '4k', fps: 30, audio: 'original' },
    { slug: 'youtube-2k60', name: 'YouTube 1440p60 High', sub: 'YouTube & Cinema', aspect: '16:9', res: '2k', fps: 60, audio: 'original' },
    { slug: 'youtube-1080-60', name: 'YouTube 1080p60 Fast', sub: 'YouTube & Cinema', aspect: '16:9', res: 'fhd', fps: 60, audio: 'aac-320' },
    { slug: 'tiktok-4k60', name: 'TikTok 4K60 Vertical', sub: 'Short-Form Vertical', aspect: '9:16', res: '4k', fps: 60, audio: 'original' },
    { slug: 'reels-1080-60', name: 'Instagram Reels 1080p60', sub: 'Short-Form Vertical', aspect: '9:16', res: 'fhd', fps: 60, audio: 'aac-320' },
    { slug: 'shorts-2k60', name: 'YouTube Shorts 2K60', sub: 'Short-Form Vertical', aspect: '9:16', res: '2k', fps: 60, audio: 'original' },
    { slug: 'spotify-canvas', name: 'Spotify Canvas 9:16', sub: 'Short-Form Vertical', aspect: '9:16', res: 'fhd', fps: 30, audio: 'aac-320' },
    { slug: 'insta-square-4k', name: 'Instagram 1:1 4K Feed', sub: 'Square & Social', aspect: '1:1', res: '4k', fps: 60, audio: 'original' },
    { slug: 'insta-square-1080', name: 'Instagram 1:1 1080p', sub: 'Square & Social', aspect: '1:1', res: 'fhd', fps: 30, audio: 'aac-320' },
    { slug: 'vimeo-4k-archival', name: 'Vimeo 4K Archival Master', sub: 'Broadcast & Archive', aspect: '16:9', res: '4k', fps: 60, audio: 'original' },
    { slug: 'broadcast-hd-60', name: 'Broadcast 1080p60', sub: 'Broadcast & Archive', aspect: '16:9', res: 'fhd', fps: 60, audio: 'original' },
    { slug: 'client-review-720', name: 'Client Draft 720p30', sub: 'Fast Drafts', aspect: '16:9', res: 'hd', fps: 30, audio: 'aac-320' },
    { slug: 'mobile-draft-720', name: 'Mobile Preview 9:16 720p', sub: 'Fast Drafts', aspect: '9:16', res: 'hd', fps: 30, audio: 'aac-320' },
    { slug: 'square-draft-720', name: 'Social Proof 1:1 720p', sub: 'Fast Drafts', aspect: '1:1', res: 'hd', fps: 30, audio: 'aac-320' },
    { slug: 'apple-music-motion', name: 'Apple Music Motion 1:1', sub: 'Square & Social', aspect: '1:1', res: '2k', fps: 60, audio: 'original' },
  ];

  const gpuModes: Array<{
    slug: string;
    label: string;
    gpuAccel: boolean;
    gpuProfile: GpuPerformanceProfile;
    safeMode: boolean;
    openExport: boolean;
  }> = [
    { slug: 'nvenc-max', label: 'Max GPU Turbo', gpuAccel: true, gpuProfile: 'performance', safeMode: false, openExport: false },
    { slug: 'gpu-balanced', label: 'Balanced GPU', gpuAccel: true, gpuProfile: 'balanced', safeMode: false, openExport: false },
    { slug: 'gpu-eco', label: 'Low-VRAM Eco GPU', gpuAccel: true, gpuProfile: 'eco', safeMode: false, openExport: false },
    { slug: 'safe-guard', label: 'Safe Memory Guard', gpuAccel: true, gpuProfile: 'balanced', safeMode: true, openExport: false },
    { slug: 'cpu-exact', label: 'CPU Deterministic', gpuAccel: false, gpuProfile: 'balanced', safeMode: false, openExport: false },
    { slug: 'turbo-launch', label: 'Apply & Open Export', gpuAccel: true, gpuProfile: 'performance', safeMode: false, openExport: true },
    { slug: 'balanced-launch', label: 'Balanced & Export', gpuAccel: true, gpuProfile: 'balanced', safeMode: false, openExport: true },
    { slug: 'eco-launch', label: 'Eco & Open Export', gpuAccel: true, gpuProfile: 'eco', safeMode: false, openExport: true },
  ];

  // 16 delivery platforms x 8 GPU modes = 128 export profiles
  for (const plat of deliveryPlatforms) {
    for (const gm of gpuModes) {
      pushFeature(
        'export-delivery',
        plat.sub,
        `omni-exp-${plat.slug}-${gm.slug}`,
        `${plat.name} · ${gm.label}`,
        `Configures ${plat.res.toUpperCase()} ${plat.aspect} @ ${plat.fps}fps (${plat.audio === 'original' ? 'lossless PCM/AAC' : '320kbps AAC'}) with ${gm.label}.`,
        'global',
        ['export', 'delivery', 'gpu', 'nvenc', plat.slug, gm.slug, plat.res, `${plat.fps}fps`, plat.aspect],
        (_ctx, feat) => ({
          feature: feat,
          configPatch: {
            aspectRatio: plat.aspect,
            exportResolution: plat.res,
            exportFps: plat.fps,
            exportAudioQuality: plat.audio,
            exportGpuAcceleration: gm.gpuAccel,
            gpuPerformanceProfile: gm.gpuProfile,
            exportSafeMode: gm.safeMode,
          },
          openModal: gm.openExport ? 'export' : undefined,
          summary: `Configured ${feat.title}`,
        })
      );
    }
  }

  // +2 Export Documentation & Batch Queue Launches = 130
  pushFeature(
    'export-delivery',
    'Delivery Kits',
    'omni-exp-render-sheet-md',
    'Download Full Production Render Sheet (.md)',
    'Exports a clean technical specification sheet containing BPM, key, resolution, LUTs, and chapter timestamps.',
    'global',
    ['export', 'render-sheet', 'markdown', 'documentation', 'delivery'],
    (ctx, feat) => ({
      feature: feat,
      downloadFile: {
        filename: `${(ctx.config.trackTitle || 'trgvc-studio').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-render-sheet.md`,
        content: buildProjectRenderSheet({
          config: ctx.config,
          cues: ctx.cues,
          markers: ctx.markers,
          fileName: ctx.fileName || 'Untitled Session',
          durationSec: ctx.durationSec,
          estimatedBpm: ctx.effectiveBpm,
          detectedKeyLabel: null,
        }),
        mime: 'text/markdown;charset=utf-8',
      },
      summary: 'Downloaded Studio Render Sheet (.md)',
    })
  );
  pushFeature(
    'export-delivery',
    'Delivery Kits',
    'omni-exp-open-album-batch',
    'Launch Album & Multi-Track Batch Exporter',
    'Opens the multi-file batch studio to queue and export entire EPs or albums cleanly.',
    'global',
    ['export', 'batch', 'album', 'multi-file', 'queue'],
    (_ctx, feat) => ({
      feature: feat,
      openModal: 'batch',
      summary: 'Opened Album & Multi-File Batch Studio',
    })
  );

  // ===========================================================================
  // 8. DESIGN THEMES, WORKSPACES & PRO MACROS (130 Features)
  // ===========================================================================
  // 8 Surface Themes x 4 Workspace Layouts = 32 Theme + Layout Combos
  const layoutModes: Array<{ id: WorkspaceLayoutPreset; label: string; desc: string }> = [
    { id: 'balanced', label: 'Balanced 3-Pane', desc: 'Shows Inspector, Stage, and Lyrics cleanly.' },
    { id: 'stage-focus', label: 'Zen Stage Focus', desc: 'Maximizes canvas monitoring with distraction-free framing.' },
    { id: 'lyrics-focus', label: 'Lyrics Studio', desc: 'Focuses Stage and Synced Lyrics side by side.' },
    { id: 'inspector-focus', label: 'Inspector Control Desk', desc: 'Expands Effect Controls beside the main stage.' },
  ];

  for (const theme of STUDIO_SURFACE_THEMES) {
    for (const lay of layoutModes) {
      pushFeature(
        'workspace-themes',
        'Studio Themes & Layouts',
        `omni-theme-${theme.id}-${lay.id}`,
        `${theme.name} Theme · ${lay.label}`,
        `${theme.tagline}. Activates ${lay.label} workspace arrangement.`,
        'global',
        ['theme', 'design', 'ui', 'workspace', 'layout', theme.id, lay.id, theme.baseMode],
        (_ctx, feat) => ({
          feature: feat,
          surfaceThemeId: theme.id,
          workspaceLayout: lay.id,
          summary: `Switched to ${theme.name} (${lay.label})`,
        }),
        [theme.previewSwatches[0], theme.previewSwatches[2]]
      );
    }
  }

  // 8 Surface Themes x 5 Direct Studio Workspace Launchers = 40
  const studioLaunchers: Array<{
    slug: string;
    label: string;
    target: Omni1000ExecutionResult['switchStudio'];
  }> = [
    { slug: 'audio-desk', label: 'Audio Mastering Desk', target: { section: 'audio' } },
    { slug: 'video-nle', label: 'Video NLE Suite', target: { section: 'video', videoSubMode: 'editor' } },
    { slug: 'viz-stage', label: 'Visualizer Stage', target: { section: 'video', videoSubMode: 'visualizer' } },
    { slug: 'photo-darkroom', label: 'Photo Darkroom', target: { section: 'picture' } },
    { slug: 'ai-lab', label: 'AI Creative Lab', target: { section: 'ai', aiTab: 'music' } },
  ];

  for (const theme of STUDIO_SURFACE_THEMES) {
    for (const st of studioLaunchers) {
      pushFeature(
        'workspace-themes',
        'Studio Launchers',
        `omni-ws-${theme.id}-${st.slug}`,
        `Open ${st.label} in ${theme.name}`,
        `Applies the ${theme.name} surface aesthetic and switches straight into ${st.label}.`,
        'global',
        ['workspace', 'theme', 'studio', 'launch', theme.id, st.slug],
        (_ctx, feat) => ({
          feature: feat,
          surfaceThemeId: theme.id,
          switchStudio: st.target,
          summary: `Opened ${st.label} (${theme.name})`,
        }),
        [theme.previewSwatches[1], theme.previewSwatches[2]]
      );
    }
  }

  // 18 Curated Palette Contrast & Accent Macros (Palette Export, Contrast Fix, Beat Grid, Marker Ops, Utilities) = 58 to reach exactly 130
  const studioBpmPresets = [70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120, 124, 128, 132, 136, 140, 145, 150, 160, 174];
  for (const bpm of studioBpmPresets) {
    pushFeature(
      'workspace-themes',
      'Tempo & Beat Grid',
      `omni-macro-bpm-${bpm}`,
      `Lock Project Tempo to ${bpm} BPM + Bar Markers`,
      `Locks project BPM override to ${bpm} BPM and generates clean 8-bar timeline markers automatically.`,
      'global',
      ['bpm', 'tempo', 'grid', 'markers', `${bpm}`],
      (ctx, feat) => ({
        feature: feat,
        configPatch: { bpmOverride: bpm },
        nextMarkers: generateBarMarkers(Math.max(30, ctx.durationSec), bpm, 8),
        summary: `Locked tempo to ${bpm} BPM with 8-bar markers`,
      })
    );
  }

  const macroPhaseOffsets = [-120, -80, -40, -20, 0, 20, 40, 80, 120];
  for (const offsetMs of macroPhaseOffsets) {
    pushFeature(
      'workspace-themes',
      'Beat Phase Alignment',
      `omni-macro-phase-${offsetMs}`,
      `Align Beat Grid Phase (${offsetMs >= 0 ? `+${offsetMs}` : offsetMs} ms)`,
      `Micro-aligns visual beat pulses by ${offsetMs}ms to match studio monitor or Bluetooth latency.`,
      'visualizer',
      ['phase', 'beat', 'sync', 'latency', `${offsetMs}ms`],
      (_ctx, feat) => ({
        feature: feat,
        configPatch: { beatPhaseOffsetMs: offsetMs },
        summary: `Set beat phase alignment to ${offsetMs}ms`,
      })
    );
  }

  const extraProMacros: Array<{
    id: string;
    sub: string;
    title: string;
    desc: string;
    tags: readonly string[];
    run: FeatureExecutor;
  }> = [
    {
      id: 'omni-macro-reset-panels',
      sub: 'Window & Panels',
      title: 'Reset All Resizable Panel Proportions',
      desc: 'Restores every Adobe-style split pane across Audio, Video, Photo, and AI to factory defaults.',
      tags: ['panels', 'resize', 'reset', 'layout'],
      run: (_ctx, feat) => ({ feature: feat, resetPanelLayouts: true, summary: 'Reset all workspace panel sizes' }),
    },
    {
      id: 'omni-macro-toggle-beat-guide',
      sub: 'Window & Panels',
      title: 'Toggle Visual Beat Guide Overlay',
      desc: 'Toggles the synchronized stage beat guide grid for timing accuracy.',
      tags: ['beat', 'guide', 'grid', 'overlay'],
      run: (_ctx, feat) => ({ feature: feat, toggleBeatGuide: true, summary: 'Toggled Beat Guide overlay' }),
    },
    {
      id: 'omni-macro-open-checklist',
      sub: 'Production Desk',
      title: 'Open Release Checklist & Session Notes',
      desc: 'Launches the release readiness checklist and private engineering scratchpad.',
      tags: ['checklist', 'notes', 'release', 'production'],
      run: (_ctx, feat) => ({ feature: feat, openModal: 'checklist', summary: 'Opened Release Checklist & Notes' }),
    },
    {
      id: 'omni-macro-open-metronome',
      sub: 'Production Desk',
      title: 'Open Metronome & A440 Calibration Deck',
      desc: 'Opens the studio click track, tap tempo, and 1 kHz / A440 reference tone generator.',
      tags: ['metronome', 'calibration', 'tone', 'bpm'],
      run: (_ctx, feat) => ({ feature: feat, openModal: 'tools', summary: 'Opened Metronome & Calibration Deck' }),
    },
    {
      id: 'omni-macro-open-hardware',
      sub: 'Production Desk',
      title: 'Open Hardware & GPU Telemetry Optimizer',
      desc: 'Inspects GPU acceleration, RAM guard ceilings, and NVENC/AMF/QSV tuning.',
      tags: ['hardware', 'gpu', 'nvenc', 'optimizer'],
      run: (_ctx, feat) => ({ feature: feat, openModal: 'hardware', summary: 'Opened Hardware & GPU Optimizer' }),
    },
    {
      id: 'omni-macro-open-projects',
      sub: 'Production Desk',
      title: 'Open Cloud & Local Project Manager',
      desc: 'Browse, load, duplicate, or sync projects across cloud and local snapshots.',
      tags: ['projects', 'cloud', 'save', 'load'],
      run: (_ctx, feat) => ({ feature: feat, openModal: 'projects', summary: 'Opened Project Manager' }),
    },
    {
      id: 'omni-macro-open-shortcuts',
      sub: 'Production Desk',
      title: 'Open Interactive Keyboard Shortcut Map',
      desc: 'Displays all studio hotkeys across transport, timeline, lyrics, and workspace panes.',
      tags: ['shortcuts', 'keyboard', 'hotkeys', 'help'],
      run: (_ctx, feat) => ({ feature: feat, openModal: 'shortcuts', summary: 'Opened Keyboard Shortcuts Directory' }),
    },
    {
      id: 'omni-macro-contrast-auto',
      sub: 'Accessibility & Color',
      title: 'Auto-Optimize Lyric WCAG Contrast',
      desc: 'Adjusts lyric shadow and foreground contrast against the active background palette.',
      tags: ['contrast', 'accessibility', 'wcag', 'lyrics'],
      run: (ctx, feat) => ({
        feature: feat,
        configPatch: matchLyricsToVisualizerContrast(ctx.config, ctx.activePalette),
        summary: 'Optimized lyric weight & shadow for WCAG contrast',
      }),
    },
    {
      id: 'omni-macro-export-palette-css',
      sub: 'Design Tokens',
      title: 'Export Active Palette as CSS Variables',
      desc: 'Downloads your active stage colors as clean CSS custom properties for web branding.',
      tags: ['palette', 'css', 'export', 'design', 'tokens'],
      run: (ctx, feat) => ({
        feature: feat,
        downloadFile: {
          filename: `${ctx.activePalette.id || 'trgvc-palette'}.css`,
          content: exportPaletteAsCssVariables(ctx.activePalette),
          mime: 'text/css;charset=utf-8',
        },
        summary: `Exported ${ctx.activePalette.name} as CSS tokens`,
      }),
    },
    {
      id: 'omni-macro-export-palette-json',
      sub: 'Design Tokens',
      title: 'Export Active Palette as Design JSON',
      desc: 'Downloads structured JSON palette swatches for Figma, OBS, or brand guidelines.',
      tags: ['palette', 'json', 'figma', 'brand'],
      run: (ctx, feat) => ({
        feature: feat,
        downloadFile: {
          filename: `${ctx.activePalette.id || 'trgvc-palette'}.json`,
          content: exportPaletteAsJson(ctx.activePalette),
          mime: 'application/json;charset=utf-8',
        },
        summary: `Exported ${ctx.activePalette.name} as JSON`,
      }),
    },
    {
      id: 'omni-macro-markers-from-lyrics',
      sub: 'Timeline Macros',
      title: 'Generate Timeline Markers From Lyrics',
      desc: 'Converts lyric section openings into navigable timeline cue markers automatically.',
      tags: ['markers', 'lyrics', 'timeline', 'chapters'],
      run: (ctx, feat) => ({
        feature: feat,
        nextMarkers: generateMarkersFromLyrics(ctx.cues),
        summary: 'Generated timeline markers from lyric cues',
      }),
    },
    {
      id: 'omni-macro-export-audacity',
      sub: 'Timeline Macros',
      title: 'Export Markers as Audacity Labels (.txt)',
      desc: 'Downloads tab-delimited marker timestamps compatible with Audacity and DAWs.',
      tags: ['markers', 'audacity', 'daw', 'export'],
      run: (ctx, feat) => ({
        feature: feat,
        downloadFile: {
          filename: 'trgvc-markers-audacity.txt',
          content: exportMarkersAsAudacityLabels(ctx.markers),
          mime: 'text/plain;charset=utf-8',
        },
        summary: `Exported ${ctx.markers.length} Audacity label markers`,
      }),
    },
    {
      id: 'omni-macro-export-yt-chapters',
      sub: 'Timeline Macros',
      title: 'Copy YouTube Chapter Timestamps',
      desc: 'Formats timeline markers into copy-ready YouTube description chapters.',
      tags: ['youtube', 'chapters', 'markers', 'copy'],
      run: (ctx, feat) => ({
        feature: feat,
        copyText: {
          label: 'YouTube Chapters',
          content: formatYouTubeChapters(ctx.markers),
        },
        summary: 'Copied YouTube chapter timestamps to clipboard',
      }),
    },
    {
      id: 'omni-macro-export-transcript',
      sub: 'Timeline Macros',
      title: 'Download Plain Lyric Transcript (.txt)',
      desc: 'Exports clean plain-text lyrics without timestamps for press kits and liner notes.',
      tags: ['lyrics', 'transcript', 'txt', 'press'],
      run: (ctx, feat) => ({
        feature: feat,
        downloadFile: {
          filename: `${(ctx.config.trackTitle || 'transcript').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`,
          content: formatPlainTranscript(ctx.cues),
          mime: 'text/plain;charset=utf-8',
        },
        summary: 'Downloaded plain lyric transcript (.txt)',
      }),
    },
    {
      id: 'omni-macro-export-csv-lyrics',
      sub: 'Timeline Macros',
      title: 'Download Lyric Cue Sheet (.csv)',
      desc: 'Exports spreadsheet-ready start/end timecodes and lyric copy for translation teams.',
      tags: ['lyrics', 'csv', 'spreadsheet', 'export'],
      run: (ctx, feat) => ({
        feature: feat,
        downloadFile: {
          filename: `${(ctx.config.trackTitle || 'cues').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
          content: formatCsvLyrics(ctx.cues),
          mime: 'text/csv;charset=utf-8',
        },
        summary: 'Downloaded lyric cue sheet (.csv)',
      }),
    },
    {
      id: 'omni-macro-shift-markers-fwd',
      sub: 'Timeline Macros',
      title: 'Shift All Markers Forward (+1.0s)',
      desc: 'Offsets every timeline marker forward by 1 second to account for added intro bars.',
      tags: ['markers', 'shift', 'offset', 'timeline'],
      run: (ctx, feat) => ({
        feature: feat,
        nextMarkers: shiftAllMarkers(ctx.markers, 1.0, Math.max(10, ctx.durationSec)),
        summary: 'Shifted all timeline markers +1.0s',
      }),
    },
    {
      id: 'omni-macro-shift-markers-back',
      sub: 'Timeline Macros',
      title: 'Shift All Markers Earlier (-1.0s)',
      desc: 'Pulls every timeline marker earlier by 1 second when trimming track intros.',
      tags: ['markers', 'shift', 'offset', 'timeline'],
      run: (ctx, feat) => ({
        feature: feat,
        nextMarkers: shiftAllMarkers(ctx.markers, -1.0, Math.max(10, ctx.durationSec)),
        summary: 'Shifted all timeline markers -1.0s',
      }),
    },
    {
      id: 'omni-macro-show-track-meta',
      sub: 'Stage Overlays',
      title: 'Show Track Title & Artist Lower-Third',
      desc: 'Enables clean broadcast artist & track metadata on the visualizer stage.',
      tags: ['metadata', 'title', 'overlay', 'stage'],
      run: (_ctx, feat) => ({
        feature: feat,
        configPatch: { showTrackMeta: true },
        summary: 'Enabled track metadata overlay on stage',
      }),
    },
    {
      id: 'omni-macro-hide-track-meta',
      sub: 'Stage Overlays',
      title: 'Clean Textless Stage (Hide Track Meta)',
      desc: 'Hides track title overlays for pure full-bleed artwork and ambient loops.',
      tags: ['metadata', 'clean', 'textless', 'stage'],
      run: (_ctx, feat) => ({
        feature: feat,
        configPatch: { showTrackMeta: false },
        summary: 'Hidden track metadata for clean stage view',
      }),
    },
    {
      id: 'omni-macro-bg-dim-cinema',
      sub: 'Stage Overlays',
      title: 'Cinema Backdrop Dim & Soft Blur (8px)',
      desc: 'Dims stage backdrop to 45% opacity with 8px Gaussian bokeh so foreground visuals pop.',
      tags: ['background', 'blur', 'opacity', 'bokeh'],
      run: (ctx, feat) => ({
        feature: feat,
        configPatch: {
          backgroundImage: { ...ctx.config.backgroundImage, opacity: 0.45, blurPx: 8, fit: 'cover' },
        },
        summary: 'Applied soft 8px bokeh backdrop framing',
      }),
    },
    {
      id: 'omni-macro-bg-crisp-full',
      sub: 'Stage Overlays',
      title: 'Full-Clarity Sharp Backdrop (0px Blur)',
      desc: 'Sets stage artwork to crisp 100% full clarity with zero blur.',
      tags: ['background', 'sharp', 'clarity', 'cover'],
      run: (ctx, feat) => ({
        feature: feat,
        configPatch: {
          backgroundImage: { ...ctx.config.backgroundImage, opacity: 0.92, blurPx: 0, fit: 'cover' },
        },
        summary: 'Restored sharp full-clarity stage backdrop',
      }),
    },
    {
      id: 'omni-macro-bg-contain',
      sub: 'Stage Overlays',
      title: 'Artwork Fit-Contain Framing',
      desc: 'Displays full uncropped square album artwork centered cleanly inside the frame.',
      tags: ['background', 'contain', 'album', 'framing'],
      run: (ctx, feat) => ({
        feature: feat,
        configPatch: {
          backgroundImage: { ...ctx.config.backgroundImage, fit: 'contain', opacity: 0.85 },
        },
        summary: 'Switched backdrop framing to Fit Contain',
      }),
    },
    {
      id: 'omni-macro-sync-album-art',
      sub: 'Stage Overlays',
      title: 'Auto-Sync Palette With Album Art',
      desc: 'Extracts and harmonizes visualizer primary/secondary colors from uploaded artwork.',
      tags: ['palette', 'sync', 'album', 'auto'],
      run: (_ctx, feat) => ({
        feature: feat,
        configPatch: { syncWithAlbumArt: true, customPalette: null },
        summary: 'Enabled live album-art color harmonization',
      }),
    },
    {
      id: 'omni-macro-beat-duck-gentle',
      sub: 'Beat Dynamics',
      title: 'Subtle Kick-Synced Visual Breath',
      desc: 'Activates gentle 18% kick-synchronized opacity breathing for organic stage motion.',
      tags: ['beat', 'fade', 'duck', 'kick'],
      run: (_ctx, feat) => ({
        feature: feat,
        configPatch: {
          beatFade: { enabled: true, mode: 'visual-opacity', scope: 'every-kick', depth: 0.18, releaseMs: 240 },
        },
        summary: 'Enabled gentle kick-synced visual breath',
      }),
    },
    {
      id: 'omni-macro-beat-duck-off',
      sub: 'Beat Dynamics',
      title: 'Disable Kick Ducking & Pulse Overlay',
      desc: 'Turns off kick-triggered volume/opacity ducking and chromatic pulse flashes.',
      tags: ['beat', 'reset', 'clean', 'off'],
      run: (_ctx, feat) => ({
        feature: feat,
        configPatch: {
          beatPulseOverlayEnabled: false,
          strobeEnabled: false,
          beatFade: { enabled: false, mode: 'visual-opacity', scope: 'every-kick', depth: 0.15, releaseMs: 220 },
        },
        summary: 'Disabled kick ducking and strobe overlays',
      }),
    },
    {
      id: 'omni-macro-center-viz-reset',
      sub: 'Stage Overlays',
      title: 'Recenter Visualizer & Lyrics to 0,0',
      desc: 'Snaps dragged visualizer and lyric offsets back to mathematical frame center.',
      tags: ['center', 'reset', 'offset', 'align'],
      run: (ctx, feat) => ({
        feature: feat,
        configPatch: {
          visualizerOffset: { x: 0, y: 0 },
          lyricOffset: { x: 0, y: 0 },
          visualizerChanges: { ...ctx.config.visualizerChanges, scale: 1.0, rotationDeg: 0, opacity: 1.0 },
        },
        summary: 'Recentered visualizer and lyric alignment to 0,0',
      }),
    },
    {
      id: 'omni-macro-watermark-subtle',
      sub: 'Stage Overlays',
      title: 'Enable Subtle Studio Watermark (TRGVC)',
      desc: 'Places an understated 30% corner branding signature in the lower-right safe zone.',
      tags: ['watermark', 'branding', 'corner'],
      run: (ctx, feat) => ({
        feature: feat,
        configPatch: {
          cinemaFx: mergeCinemaFx(ctx, {
            watermarkText: 'TRGVC STUDIO',
            watermarkOpacity: 0.3,
            watermarkPosition: 'bottom-right',
          }),
        },
        summary: 'Enabled subtle TRGVC corner watermark',
      }),
    },
    {
      id: 'omni-macro-watermark-clear',
      sub: 'Stage Overlays',
      title: 'Clear Stage Watermark Overlay',
      desc: 'Removes any corner watermark text for clean client master delivery.',
      tags: ['watermark', 'clear', 'clean'],
      run: (ctx, feat) => ({
        feature: feat,
        configPatch: {
          cinemaFx: mergeCinemaFx(ctx, { watermarkText: '' }),
        },
        summary: 'Cleared stage watermark overlay',
      }),
    },
    {
      id: 'omni-macro-auto-bpm',
      sub: 'Tempo & Beat Grid',
      title: 'Restore Automatic Live BPM Detection',
      desc: 'Clears manual BPM lock so TRGVC Studio automatically tracks each imported song.',
      tags: ['bpm', 'auto', 'detect', 'reset'],
      run: (_ctx, feat) => ({
        feature: feat,
        configPatch: { bpmOverride: null, beatPhaseOffsetMs: 0 },
        summary: 'Restored automatic BPM detection',
      }),
    },
  ];

  for (const m of extraProMacros) {
    pushFeature('workspace-themes', m.sub, m.id, m.title, m.desc, 'global', m.tags, m.run);
  }

  const countByCat = (catId: Omni1000CategoryId) =>
    list.filter((f) => f.category === catId).length;

  const categories: Omni1000CategoryMeta[] = [
    {
      id: 'visualizer-rig',
      label: 'Visualizer & Stage',
      shortLabel: 'Visualizer',
      targetStudio: 'visualizer',
      count: countByCat('visualizer-rig'),
      description: 'Beat-reactive templates, lighting optics, palettes, and auto-choreography rigs.',
    },
    {
      id: 'audio-mastering',
      label: 'Audio Mastering & DSP',
      shortLabel: 'Audio DSP',
      targetStudio: 'audio',
      count: countByCat('audio-mastering'),
      description: 'Genre EQ chains, streaming LUFS targets, stereo imaging, and monitoring utilities.',
    },
    {
      id: 'video-nle',
      label: 'Video Editor & NLE',
      shortLabel: 'Video NLE',
      targetStudio: 'video',
      count: countByCat('video-nle'),
      description: 'Cinema color LUTs, aspect-safe framing, motion shutter rigs, and EDL tools.',
    },
    {
      id: 'photo-darkroom',
      label: 'Photo Darkroom',
      shortLabel: 'Photo',
      targetStudio: 'picture',
      count: countByCat('photo-darkroom'),
      description: 'Analog film stocks, editorial grades, darkroom monochrome, and framing presets.',
    },
    {
      id: 'ai-creative',
      label: 'AI Lab & 4K Upscale',
      shortLabel: 'AI Lab',
      targetStudio: 'ai',
      count: countByCat('ai-creative'),
      description: 'Curated Lyria music prompts, 4K art direction blueprints, and AI video motion cues.',
    },
    {
      id: 'cinema-lyrics',
      label: 'Cinema FX & Lyrics',
      shortLabel: 'FX & Lyrics',
      targetStudio: 'visualizer',
      count: countByCat('cinema-lyrics'),
      description: 'Kinetic typography rigs, post-process optics, cue cleanup, and subtitle exports.',
    },
    {
      id: 'export-delivery',
      label: '4K GPU Export',
      shortLabel: 'Export',
      targetStudio: 'global',
      count: countByCat('export-delivery'),
      description: 'Platform delivery specs, NVENC/GPU tuning profiles, and batch render workflows.',
    },
    {
      id: 'workspace-themes',
      label: 'Themes & Workflows',
      shortLabel: 'Workspace',
      targetStudio: 'global',
      count: countByCat('workspace-themes'),
      description: '8 studio surface themes, panel layouts, beat grid locks, and productivity macros.',
    },
  ];

  return { features: list, categories };
}

const REGISTRY = buildOmni1000Registry();

export const OMNI_1000_CATEGORIES: readonly Omni1000CategoryMeta[] = REGISTRY.categories;
export const OMNI_1000_FEATURES: readonly Omni1000Feature[] = REGISTRY.features.map(
  ({ execute: _execute, ...pub }) => pub
);

const FEATURE_EXECUTOR_MAP = new Map<string, InternalOmniFeature>(
  REGISTRY.features.map((f) => [f.id, f])
);

export function getOmni1000SubCategories(category: 'all' | Omni1000CategoryId): string[] {
  const seen = new Set<string>();
  for (const feat of OMNI_1000_FEATURES) {
    if (category === 'all' || feat.category === category) {
      seen.add(feat.subCategory);
    }
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b));
}

export function filterOmni1000Features(
  category: 'all' | Omni1000CategoryId,
  query: string,
  subCategory = 'all'
): Omni1000Feature[] {
  const normalizedQuery = query.trim().toLowerCase();
  const tokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];

  return OMNI_1000_FEATURES.filter((feat) => {
    if (category !== 'all' && feat.category !== category) return false;
    if (subCategory !== 'all' && feat.subCategory !== subCategory) return false;
    if (tokens.length === 0) return true;

    const numToken = `#${String(feat.number).padStart(4, '0')}`;
    const haystack =
      `${numToken} #${feat.number} ${feat.title} ${feat.description} ${feat.subCategory} ${feat.category} ${feat.tags.join(' ')}`.toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export function executeOmni1000Feature(
  featureId: string,
  ctx: Omni1000ExecutionContext
): Omni1000ExecutionResult | null {
  const entry = FEATURE_EXECUTOR_MAP.get(featureId);
  if (!entry) return null;
  const { execute, ...pub } = entry;
  return execute(ctx, pub);
}

/**
 * Picks a curated, harmonious 3-part Smart Mix combo (Visualizer + Audio DSP + Cinema FX)
 * deterministically from a seed so tests and users get reproducible studio pairings.
 */
export function pickOmniSmartCombo(seed: number): readonly [Omni1000Feature, Omni1000Feature, Omni1000Feature] {
  const safeSeed = Math.abs(Math.floor(Number.isFinite(seed) ? seed : 1));
  const viz = OMNI_1000_FEATURES.filter((f) => f.category === 'visualizer-rig');
  const audio = OMNI_1000_FEATURES.filter((f) => f.category === 'audio-mastering');
  const fx = OMNI_1000_FEATURES.filter((f) => f.category === 'cinema-lyrics' && f.subCategory === 'Cinema FX & Camera');
  return [
    viz[safeSeed % viz.length],
    audio[(safeSeed * 7 + 3) % audio.length],
    fx[(safeSeed * 13 + 5) % fx.length],
  ];
}

export function dispatchOmniPhotoPreset(payload: OmniPhotoPresetDispatch): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<OmniPhotoPresetDispatch>(OMNI_PHOTO_PRESET_EVENT, { detail: payload }));
  }
}

export function dispatchOmniAiPreset(payload: OmniAiPromptDispatch): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<OmniAiPromptDispatch>(OMNI_AI_PRESET_EVENT, { detail: payload }));
  }
}

export function dispatchOmniVideoPreset(payload: OmniVideoGradeDispatch): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<OmniVideoGradeDispatch>(OMNI_VIDEO_PRESET_EVENT, { detail: payload }));
  }
}

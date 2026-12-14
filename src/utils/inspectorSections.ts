import { PALETTE_PRESETS } from '../constants/presets';
import type { VisualizerConfig } from '../types';
import { DEFAULT_AUDIO_EFFECTS, isDefaultAudioEffects } from './audioEffects';
import { DEFAULT_AUDIO_MASTER, isDefaultAudioMaster } from './audioMaster';
import { DEFAULT_AUDIO_TRIM, resolveAudioTrimRange } from './audioTrim';
import {
  DEFAULT_BACKGROUND_IMAGE_SETTINGS,
} from './backgroundImage';
import { DEFAULT_BEAT_FADE, isDefaultBeatFade } from './beatFade';
import { PULSE_INTENSITY_LIMITS, STROBE_EFFECT_LIMITS } from './beatPulseEffect';
import { BEAT_PULSE_OVERLAY_LIMITS } from './beatPulseOverlay';
import { DEMO_TRACK_META } from './demoAudio';
import { DEFAULT_EXPORT_RESOLUTION } from './exportResolution';
import { DEFAULT_EXPORT_AUDIO_QUALITY, DEFAULT_EXPORT_FPS } from './hevcExport';
import {
  DEFAULT_VISUALIZER_CHANGES,
  isDefaultVisualizerChanges,
  normalizeVisualizerChanges,
} from './visualizerChanges';
import {
  CHROMATIC_ABERRATION_LIMITS,
  GLOW_BLOOM_LIMITS,
  MOTION_BLUR_LIMITS,
  OUTER_GLOW_LIMITS,
} from './visualizerEffects';
import {
  DEFAULT_VISUALIZER_OFFSET,
  isDefaultVisualizerOffset,
  normalizeVisualizerOffset,
} from './visualizerPosition';
import { DEFAULT_LYRIC_OFFSET, isDefaultLyricPlacement } from './lyricPosition';
import {
  DEFAULT_LYRIC_TEXT_APPEARANCE,
  isDefaultLyricTextAppearance,
} from './lyricTextAppearance';
import {
  DEFAULT_TEMPLATE_TRANSITION,
  isDefaultTemplateTransition,
} from './templateTransition';
import { DEFAULT_CINEMA_FX, isDefaultCinemaFx } from './studioCinemaFx';
import {
  DEFAULT_PROGRESS_BAR_CONFIG,
  isDefaultProgressBarConfig,
} from './visualizerStagePolish';
import { DEFAULT_WAVEFORM_STYLE, normalizeWaveformStyle } from './waveformStyle';

export type InspectorGroupId = 'templates' | 'stage' | 'effects' | 'audio' | 'lyrics' | 'presets';

export interface InspectorGroupMeta {
  id: InspectorGroupId;
  label: string;
  shortLabel: string;
  description: string;
}

export const INSPECTOR_GROUPS: readonly InspectorGroupMeta[] = [
  {
    id: 'templates',
    label: 'Templates & Motion',
    shortLabel: 'Templates',
    description: 'Browse categorized visualizer styles, waveform overlays, and scene transitions.',
  },
  {
    id: 'stage',
    label: 'Stage & Layout',
    shortLabel: 'Stage',
    description: 'Aspect ratio, resolution, color palette, background artwork, and framing.',
  },
  {
    id: 'effects',
    label: 'Effects & Fades',
    shortLabel: 'Effects',
    description: 'Opening flash guard, video intro/outro fades, glow, motion blur, and cinema FX.',
  },
  {
    id: 'audio',
    label: 'Audio & Rhythm',
    shortLabel: 'Audio',
    description: 'Track upload, trim, beat & BPM sync, pro audio mastering, and reactive EQ filter.',
  },
  {
    id: 'lyrics',
    label: 'Lyrics & Overlay',
    shortLabel: 'Lyrics',
    description: 'Synced captions, screen position, typography, and built-in music progress bar.',
  },
  {
    id: 'presets',
    label: 'Studio Presets',
    shortLabel: 'Presets',
    description: 'Apply curated studio looks or save your own complete setups in one click.',
  },
] as const;

export type InspectorSectionId =
  | 'audio'
  | 'audio-editor'
  | 'audio-effects'
  | 'templates'
  | 'lighting-motion'
  | 'cinema-fx'
  | 'appearance'
  | 'background'
  | 'transform'
  | 'beat'
  | 'lyrics-style'
  | 'text-appearance'
  | 'presets';

export interface InspectorSectionMeta {
  id: InspectorSectionId;
  domId: string;
  title: string;
  description: string;
  group: InspectorGroupId;
}

export const INSPECTOR_SECTIONS: InspectorSectionMeta[] = [
  {
    id: 'templates',
    domId: 'section-templates',
    title: 'Templates',
    description: 'Browse categorized audio visualizers, waveform overlays, and scene transitions.',
    group: 'templates',
  },
  {
    id: 'appearance',
    domId: 'section-style',
    title: 'Frame, Size & Colors',
    description: 'Set video aspect ratio, export resolution, and color palette or album art sync.',
    group: 'stage',
  },
  {
    id: 'background',
    domId: 'section-background',
    title: 'Background Image',
    description: 'Add optional cover art behind the visualizer and control framing, opacity, and blur.',
    group: 'stage',
  },
  {
    id: 'transform',
    domId: 'section-transform',
    title: 'Position & Transform',
    description: 'Move the visualizer left/right/up/down, scale, rotate, fade opacity, or auto-switch.',
    group: 'stage',
  },
  {
    id: 'lighting-motion',
    domId: 'section-lighting-motion',
    title: 'Fades, Glow & Motion',
    description: 'Control opening flash guard, smooth intro/outro video fades, outer glow, and motion blur.',
    group: 'effects',
  },
  {
    id: 'cinema-fx',
    domId: 'section-cinema-fx',
    title: 'Cinema & Atmosphere',
    description: 'Vignette, 35mm grain, scanlines, ambient particles, beat camera motion, mirror symmetry, grading, letterbox, and watermark.',
    group: 'effects',
  },
  {
    id: 'audio',
    domId: 'section-audio',
    title: 'Audio Track & Trim',
    description: 'Upload your song, edit track title/artist, trim length, and monitor input spectrum.',
    group: 'audio',
  },
  {
    id: 'beat',
    domId: 'section-beat',
    title: 'Beat & Tempo Sync',
    description: 'Tune beat sensitivity, key & BPM sync, kick beat-fade ducking, and pulse overlay.',
    group: 'audio',
  },
  {
    id: 'audio-editor',
    domId: 'section-audio-editor',
    title: 'Pro Audio Editor',
    description: 'Master gain, 3-band EQ, stereo pan, compressor, loudness normalize, and fade in/out.',
    group: 'audio',
  },
  {
    id: 'audio-effects',
    domId: 'section-audio-effects',
    title: 'Visualizer Frequency Filter',
    description: 'Shape which bass or treble frequencies drive the visualizer without altering exported audio.',
    group: 'audio',
  },
  {
    id: 'lyrics-style',
    domId: 'section-lyric-overlay',
    title: 'Lyrics & Progress',
    description: 'Show or hide on-screen lyrics, choose caption style, screen location, title label, and progress bar.',
    group: 'lyrics',
  },
  {
    id: 'text-appearance',
    domId: 'section-text-appearance',
    title: 'Text Appearance',
    description: 'Customize lyric font weight, letter spacing, and text-shadow intensity.',
    group: 'lyrics',
  },
  {
    id: 'presets',
    domId: 'section-presets',
    title: 'Preset Gallery',
    description: 'Save full visualizer, lyrics, and audio effect setups and switch between them in one click.',
    group: 'presets',
  },
];

export const DEFAULT_STUDIO_CONFIG: VisualizerConfig = {
  template: 'radial-pulse',
  templateTransition: DEFAULT_TEMPLATE_TRANSITION,
  waveformStyle: DEFAULT_WAVEFORM_STYLE,
  aspectRatio: '16:9',
  exportResolution: DEFAULT_EXPORT_RESOLUTION,
  exportFps: DEFAULT_EXPORT_FPS,
  exportAudioQuality: DEFAULT_EXPORT_AUDIO_QUALITY,
  exportGpuAcceleration: true,
  exportSafeMode: false,
  exportSafeModeMaxRes: '1080p',
  gpuPerformanceProfile: 'balanced',
  paletteId: PALETTE_PRESETS[0]?.id ?? 'trgvc-nocturne',
  syncWithAlbumArt: false,
  customPalette: null,
  lyricStyle: 'karaoke-glow',
  lyricPosition: 'bottom',
  lyricOffset: DEFAULT_LYRIC_OFFSET,
  textAppearance: DEFAULT_LYRIC_TEXT_APPEARANCE,
  showLyrics: true,
  showTrackMeta: true,
  beatSensitivity: 1.1,
  motionSmoothing: 0.6,
  outerGlowIntensity: OUTER_GLOW_LIMITS.default,
  motionBlurEnabled: MOTION_BLUR_LIMITS.defaultEnabled,
  motionBlur: MOTION_BLUR_LIMITS.default,
  glowBloomEnabled: GLOW_BLOOM_LIMITS.defaultEnabled,
  glowBloomIntensity: GLOW_BLOOM_LIMITS.default,
  chromaticAberrationEnabled: CHROMATIC_ABERRATION_LIMITS.defaultEnabled,
  pulseIntensity: PULSE_INTENSITY_LIMITS.default,
  strobeEnabled: false,
  strobeIntensity: STROBE_EFFECT_LIMITS.default,
  beatPulseOverlayEnabled: BEAT_PULSE_OVERLAY_LIMITS.defaultEnabled,
  beatFade: DEFAULT_BEAT_FADE,
  bpmOverride: null,
  beatPhaseOffsetMs: 0,
  audioEffects: DEFAULT_AUDIO_EFFECTS,
  audioMaster: DEFAULT_AUDIO_MASTER,
  audioTrim: DEFAULT_AUDIO_TRIM,
  backgroundImage: DEFAULT_BACKGROUND_IMAGE_SETTINGS,
  visualizerOffset: DEFAULT_VISUALIZER_OFFSET,
  visualizerChanges: DEFAULT_VISUALIZER_CHANGES,
  cinemaFx: { ...DEFAULT_CINEMA_FX },
  cleanOpeningGuard: true,
  introFadeSec: 0,
  outroFadeSec: 0,
  progressBar: { ...DEFAULT_PROGRESS_BAR_CONFIG },
  trackTitle: DEMO_TRACK_META.title,
  artistName: DEMO_TRACK_META.artist,
};

export const DEFAULT_OPEN_INSPECTOR_SECTIONS: Record<InspectorSectionId, boolean> = {
  audio: true,
  'audio-editor': false,
  'audio-effects': false,
  templates: true,
  'lighting-motion': true,
  'cinema-fx': false,
  appearance: true,
  background: false,
  transform: false,
  beat: false,
  'lyrics-style': true,
  'text-appearance': false,
  presets: true,
};

export interface SectionStateContext {
  duration: number;
  isDemoTrack: boolean;
  hasBackgroundImage: boolean;
  hasPresetDraftOrSelection?: boolean;
}

export function isSectionModified(
  sectionId: InspectorSectionId,
  config: VisualizerConfig,
  context: SectionStateContext
): boolean {
  switch (sectionId) {
    case 'audio': {
      const resolvedTrim = resolveAudioTrimRange(config.audioTrim, context.duration);
      const metaChanged =
        context.isDemoTrack &&
        (config.trackTitle !== DEMO_TRACK_META.title ||
          config.artistName !== DEMO_TRACK_META.artist);
      return resolvedTrim.isTrimmed || metaChanged;
    }
    case 'audio-editor':
      return !isDefaultAudioMaster(config.audioMaster);
    case 'background': {
      const bg = config.backgroundImage;
      return (
        context.hasBackgroundImage ||
        bg.fit !== DEFAULT_BACKGROUND_IMAGE_SETTINGS.fit ||
        Math.abs(bg.opacity - DEFAULT_BACKGROUND_IMAGE_SETTINGS.opacity) > 0.001 ||
        Math.abs(bg.blurPx - DEFAULT_BACKGROUND_IMAGE_SETTINGS.blurPx) > 0.001
      );
    }
    case 'templates':
      return (
        config.template !== DEFAULT_STUDIO_CONFIG.template ||
        !isDefaultTemplateTransition(config.templateTransition) ||
        normalizeWaveformStyle(config.waveformStyle) !== DEFAULT_STUDIO_CONFIG.waveformStyle
      );
    case 'lighting-motion':
      return (
        (config.cleanOpeningGuard !== undefined && config.cleanOpeningGuard !== true) ||
        Math.abs((config.introFadeSec ?? 0) - 0) > 0.001 ||
        Math.abs((config.outroFadeSec ?? 0) - 0) > 0.001 ||
        Math.abs(config.outerGlowIntensity - DEFAULT_STUDIO_CONFIG.outerGlowIntensity) > 0.001 ||
        config.motionBlurEnabled !== DEFAULT_STUDIO_CONFIG.motionBlurEnabled ||
        Math.abs(config.motionBlur - DEFAULT_STUDIO_CONFIG.motionBlur) > 0.001 ||
        config.glowBloomEnabled !== DEFAULT_STUDIO_CONFIG.glowBloomEnabled ||
        Math.abs(config.glowBloomIntensity - DEFAULT_STUDIO_CONFIG.glowBloomIntensity) > 0.001 ||
        config.chromaticAberrationEnabled !== DEFAULT_STUDIO_CONFIG.chromaticAberrationEnabled
      );
    case 'cinema-fx':
      return !isDefaultCinemaFx(config.cinemaFx);
    case 'appearance':
      return (
        config.aspectRatio !== DEFAULT_STUDIO_CONFIG.aspectRatio ||
        config.exportResolution !== DEFAULT_STUDIO_CONFIG.exportResolution ||
        config.paletteId !== DEFAULT_STUDIO_CONFIG.paletteId ||
        config.syncWithAlbumArt !== DEFAULT_STUDIO_CONFIG.syncWithAlbumArt ||
        config.customPalette !== null
      );
    case 'transform':
      return (
        !isDefaultVisualizerOffset(normalizeVisualizerOffset(config.visualizerOffset)) ||
        !isDefaultVisualizerChanges(normalizeVisualizerChanges(config.visualizerChanges))
      );
    case 'beat':
      return (
        Math.abs(config.beatSensitivity - DEFAULT_STUDIO_CONFIG.beatSensitivity) > 0.001 ||
        Math.abs(config.motionSmoothing - DEFAULT_STUDIO_CONFIG.motionSmoothing) > 0.001 ||
        Math.abs(config.pulseIntensity - DEFAULT_STUDIO_CONFIG.pulseIntensity) > 0.001 ||
        config.strobeEnabled !== DEFAULT_STUDIO_CONFIG.strobeEnabled ||
        Math.abs(config.strobeIntensity - DEFAULT_STUDIO_CONFIG.strobeIntensity) > 0.001 ||
        Boolean(config.beatPulseOverlayEnabled) !== DEFAULT_STUDIO_CONFIG.beatPulseOverlayEnabled ||
        !isDefaultBeatFade(config.beatFade) ||
        config.bpmOverride !== DEFAULT_STUDIO_CONFIG.bpmOverride ||
        config.beatPhaseOffsetMs !== DEFAULT_STUDIO_CONFIG.beatPhaseOffsetMs
      );
    case 'audio-effects':
      return !isDefaultAudioEffects(config.audioEffects);
    case 'lyrics-style':
      return (
        config.showLyrics !== DEFAULT_STUDIO_CONFIG.showLyrics ||
        config.lyricStyle !== DEFAULT_STUDIO_CONFIG.lyricStyle ||
        !isDefaultLyricPlacement(config) ||
        config.showTrackMeta !== DEFAULT_STUDIO_CONFIG.showTrackMeta ||
        !isDefaultProgressBarConfig(config.progressBar)
      );
    case 'text-appearance':
      return !isDefaultLyricTextAppearance(config.textAppearance);
    case 'presets':
      return Boolean(context.hasPresetDraftOrSelection);
  }
}

export function getSectionResetPatch(
  sectionId: InspectorSectionId,
  options?: { isDemoTrack?: boolean; defaultTitle?: string; defaultArtist?: string }
): Partial<VisualizerConfig> {
  switch (sectionId) {
    case 'audio': {
      if (options?.isDemoTrack === false) {
        return {
          audioTrim: DEFAULT_AUDIO_TRIM,
          ...(options.defaultTitle !== undefined ? { trackTitle: options.defaultTitle } : {}),
          ...(options.defaultArtist !== undefined ? { artistName: options.defaultArtist } : {}),
        };
      }
      return {
        audioTrim: DEFAULT_AUDIO_TRIM,
        trackTitle: DEMO_TRACK_META.title,
        artistName: DEMO_TRACK_META.artist,
      };
    }
    case 'audio-editor':
      return {
        audioMaster: { ...DEFAULT_AUDIO_MASTER },
      };
    case 'background':
      return {
        backgroundImage: { ...DEFAULT_BACKGROUND_IMAGE_SETTINGS },
      };
    case 'templates':
      return {
        template: DEFAULT_STUDIO_CONFIG.template,
        templateTransition: { ...DEFAULT_TEMPLATE_TRANSITION },
        waveformStyle: DEFAULT_STUDIO_CONFIG.waveformStyle,
      };
    case 'lighting-motion':
      return {
        cleanOpeningGuard: true,
        introFadeSec: 0,
        outroFadeSec: 0,
        outerGlowIntensity: DEFAULT_STUDIO_CONFIG.outerGlowIntensity,
        motionBlurEnabled: DEFAULT_STUDIO_CONFIG.motionBlurEnabled,
        motionBlur: DEFAULT_STUDIO_CONFIG.motionBlur,
        glowBloomEnabled: DEFAULT_STUDIO_CONFIG.glowBloomEnabled,
        glowBloomIntensity: DEFAULT_STUDIO_CONFIG.glowBloomIntensity,
        chromaticAberrationEnabled: DEFAULT_STUDIO_CONFIG.chromaticAberrationEnabled,
      };
    case 'cinema-fx':
      return {
        cinemaFx: { ...DEFAULT_CINEMA_FX },
      };
    case 'appearance':
      return {
        aspectRatio: DEFAULT_STUDIO_CONFIG.aspectRatio,
        exportResolution: DEFAULT_STUDIO_CONFIG.exportResolution,
        paletteId: DEFAULT_STUDIO_CONFIG.paletteId,
        syncWithAlbumArt: DEFAULT_STUDIO_CONFIG.syncWithAlbumArt,
        customPalette: null,
      };
    case 'transform':
      return {
        visualizerOffset: { ...DEFAULT_VISUALIZER_OFFSET },
        visualizerChanges: { ...DEFAULT_VISUALIZER_CHANGES },
      };
    case 'beat':
      return {
        beatSensitivity: DEFAULT_STUDIO_CONFIG.beatSensitivity,
        motionSmoothing: DEFAULT_STUDIO_CONFIG.motionSmoothing,
        pulseIntensity: DEFAULT_STUDIO_CONFIG.pulseIntensity,
        strobeEnabled: DEFAULT_STUDIO_CONFIG.strobeEnabled,
        strobeIntensity: DEFAULT_STUDIO_CONFIG.strobeIntensity,
        beatPulseOverlayEnabled: DEFAULT_STUDIO_CONFIG.beatPulseOverlayEnabled,
        beatFade: { ...DEFAULT_BEAT_FADE },
        bpmOverride: DEFAULT_STUDIO_CONFIG.bpmOverride,
        beatPhaseOffsetMs: DEFAULT_STUDIO_CONFIG.beatPhaseOffsetMs,
      };
    case 'audio-effects':
      return {
        audioEffects: { ...DEFAULT_AUDIO_EFFECTS },
      };
    case 'lyrics-style':
      return {
        showLyrics: DEFAULT_STUDIO_CONFIG.showLyrics,
        lyricStyle: DEFAULT_STUDIO_CONFIG.lyricStyle,
        lyricPosition: DEFAULT_STUDIO_CONFIG.lyricPosition,
        lyricOffset: { ...DEFAULT_LYRIC_OFFSET },
        showTrackMeta: DEFAULT_STUDIO_CONFIG.showTrackMeta,
        progressBar: { ...DEFAULT_PROGRESS_BAR_CONFIG },
      };
    case 'text-appearance':
      return {
        textAppearance: { ...DEFAULT_LYRIC_TEXT_APPEARANCE },
      };
    case 'presets':
      return {};
  }
}

export function getFullStudioResetPatch(options?: {
  preserveAudioTrackMeta?: boolean;
}): Partial<VisualizerConfig> {
  const base: Partial<VisualizerConfig> = {
    template: DEFAULT_STUDIO_CONFIG.template,
    templateTransition: { ...DEFAULT_TEMPLATE_TRANSITION },
    waveformStyle: DEFAULT_STUDIO_CONFIG.waveformStyle,
    aspectRatio: DEFAULT_STUDIO_CONFIG.aspectRatio,
    exportResolution: DEFAULT_STUDIO_CONFIG.exportResolution,
    paletteId: DEFAULT_STUDIO_CONFIG.paletteId,
    syncWithAlbumArt: DEFAULT_STUDIO_CONFIG.syncWithAlbumArt,
    customPalette: null,
    lyricStyle: DEFAULT_STUDIO_CONFIG.lyricStyle,
    lyricPosition: DEFAULT_STUDIO_CONFIG.lyricPosition,
    lyricOffset: { ...DEFAULT_LYRIC_OFFSET },
    textAppearance: { ...DEFAULT_LYRIC_TEXT_APPEARANCE },
    showLyrics: DEFAULT_STUDIO_CONFIG.showLyrics,
    showTrackMeta: DEFAULT_STUDIO_CONFIG.showTrackMeta,
    beatSensitivity: DEFAULT_STUDIO_CONFIG.beatSensitivity,
    motionSmoothing: DEFAULT_STUDIO_CONFIG.motionSmoothing,
    outerGlowIntensity: DEFAULT_STUDIO_CONFIG.outerGlowIntensity,
    motionBlurEnabled: DEFAULT_STUDIO_CONFIG.motionBlurEnabled,
    motionBlur: DEFAULT_STUDIO_CONFIG.motionBlur,
    glowBloomEnabled: DEFAULT_STUDIO_CONFIG.glowBloomEnabled,
    glowBloomIntensity: DEFAULT_STUDIO_CONFIG.glowBloomIntensity,
    chromaticAberrationEnabled: DEFAULT_STUDIO_CONFIG.chromaticAberrationEnabled,
    pulseIntensity: DEFAULT_STUDIO_CONFIG.pulseIntensity,
    strobeEnabled: DEFAULT_STUDIO_CONFIG.strobeEnabled,
    strobeIntensity: DEFAULT_STUDIO_CONFIG.strobeIntensity,
    beatPulseOverlayEnabled: DEFAULT_STUDIO_CONFIG.beatPulseOverlayEnabled,
    beatFade: { ...DEFAULT_BEAT_FADE },
    bpmOverride: DEFAULT_STUDIO_CONFIG.bpmOverride,
    beatPhaseOffsetMs: DEFAULT_STUDIO_CONFIG.beatPhaseOffsetMs,
    audioEffects: { ...DEFAULT_AUDIO_EFFECTS },
    audioMaster: { ...DEFAULT_AUDIO_MASTER },
    audioTrim: DEFAULT_AUDIO_TRIM,
    backgroundImage: { ...DEFAULT_BACKGROUND_IMAGE_SETTINGS },
    visualizerOffset: { ...DEFAULT_VISUALIZER_OFFSET },
    visualizerChanges: { ...DEFAULT_VISUALIZER_CHANGES },
    cinemaFx: { ...DEFAULT_CINEMA_FX },
    cleanOpeningGuard: true,
    introFadeSec: 0,
    outroFadeSec: 0,
    progressBar: { ...DEFAULT_PROGRESS_BAR_CONFIG },
  };

  if (!options?.preserveAudioTrackMeta) {
    base.trackTitle = DEMO_TRACK_META.title;
    base.artistName = DEMO_TRACK_META.artist;
  }

  return base;
}

export function resolveSectionIdFromDomId(domId: string): InspectorSectionId | null {
  const direct = INSPECTOR_SECTIONS.find((s) => s.domId === domId || s.id === domId);
  return direct?.id ?? null;
}

export function resolveGroupIdForSection(sectionId: InspectorSectionId): InspectorGroupId {
  const found = INSPECTOR_SECTIONS.find((s) => s.id === sectionId);
  return found?.group ?? 'templates';
}

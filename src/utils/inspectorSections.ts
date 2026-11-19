import { PALETTE_PRESETS } from '../constants/presets';
import type { VisualizerConfig } from '../types';
import { DEFAULT_AUDIO_EFFECTS, isDefaultAudioEffects } from './audioEffects';
import { DEFAULT_AUDIO_MASTER, isDefaultAudioMaster } from './audioMaster';
import { DEFAULT_AUDIO_TRIM, resolveAudioTrimRange } from './audioTrim';
import {
  DEFAULT_BACKGROUND_IMAGE_SETTINGS,
} from './backgroundImage';
import { PULSE_INTENSITY_LIMITS, STROBE_EFFECT_LIMITS } from './beatPulseEffect';
import { DEMO_TRACK_META } from './demoAudio';
import { DEFAULT_EXPORT_RESOLUTION } from './exportResolution';
import { DEFAULT_EXPORT_AUDIO_QUALITY, DEFAULT_EXPORT_FPS } from './hevcExport';
import {
  DEFAULT_VISUALIZER_CHANGES,
  isDefaultVisualizerChanges,
  normalizeVisualizerChanges,
} from './visualizerChanges';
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

export type InspectorGroupId = 'audio' | 'visuals' | 'lyrics' | 'presets';

export interface InspectorGroupMeta {
  id: InspectorGroupId;
  label: string;
  shortLabel: string;
}

export const INSPECTOR_GROUPS: readonly InspectorGroupMeta[] = [
  { id: 'audio', label: 'Audio & Mastering', shortLabel: 'Audio' },
  { id: 'visuals', label: 'Stage & Visuals', shortLabel: 'Visuals' },
  { id: 'lyrics', label: 'Lyrics & Typography', shortLabel: 'Lyrics' },
  { id: 'presets', label: 'Studio Presets', shortLabel: 'Presets' },
] as const;

export type InspectorSectionId =
  | 'audio'
  | 'audio-editor'
  | 'audio-effects'
  | 'templates'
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
    id: 'audio',
    domId: 'section-audio',
    title: 'Audio Track & Trim',
    description: 'Upload your song, edit track title/artist, trim length, and monitor input spectrum.',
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
    id: 'templates',
    domId: 'section-templates',
    title: 'Visualizer Style',
    description: 'Pick the animated audio visualizer design displayed on the stage.',
    group: 'visuals',
  },
  {
    id: 'appearance',
    domId: 'section-style',
    title: 'Frame, Size & Colors',
    description: 'Set video aspect ratio, export resolution, and color palette or album art sync.',
    group: 'visuals',
  },
  {
    id: 'background',
    domId: 'section-background',
    title: 'Background Image',
    description: 'Add optional cover art behind the visualizer and control framing, opacity, and blur.',
    group: 'visuals',
  },
  {
    id: 'transform',
    domId: 'section-transform',
    title: 'Position & Transform',
    description: 'Move the visualizer left/right/up/down, scale, rotate, fade opacity, or auto-switch.',
    group: 'visuals',
  },
  {
    id: 'beat',
    domId: 'section-beat',
    title: 'Beat & Tempo Sync',
    description: 'Tune beat sensitivity, smoothing, stage flash intensity, BPM, and beat alignment.',
    group: 'visuals',
  },
  {
    id: 'lyrics-style',
    domId: 'section-lyric-overlay',
    title: 'Lyrics & Title Display',
    description: 'Show or hide on-screen lyrics, choose caption style, freely set screen location, and title label.',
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
  aspectRatio: '16:9',
  exportResolution: DEFAULT_EXPORT_RESOLUTION,
  exportFps: DEFAULT_EXPORT_FPS,
  exportAudioQuality: DEFAULT_EXPORT_AUDIO_QUALITY,
  exportGpuAcceleration: true,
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
  pulseIntensity: PULSE_INTENSITY_LIMITS.default,
  strobeEnabled: false,
  strobeIntensity: STROBE_EFFECT_LIMITS.default,
  bpmOverride: null,
  beatPhaseOffsetMs: 0,
  audioEffects: DEFAULT_AUDIO_EFFECTS,
  audioMaster: DEFAULT_AUDIO_MASTER,
  audioTrim: DEFAULT_AUDIO_TRIM,
  backgroundImage: DEFAULT_BACKGROUND_IMAGE_SETTINGS,
  visualizerOffset: DEFAULT_VISUALIZER_OFFSET,
  visualizerChanges: DEFAULT_VISUALIZER_CHANGES,
  trackTitle: DEMO_TRACK_META.title,
  artistName: DEMO_TRACK_META.artist,
};

export const DEFAULT_OPEN_INSPECTOR_SECTIONS: Record<InspectorSectionId, boolean> = {
  audio: true,
  'audio-editor': false,
  'audio-effects': false,
  templates: false,
  appearance: false,
  background: false,
  transform: false,
  beat: false,
  'lyrics-style': false,
  'text-appearance': false,
  presets: false,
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
      return config.template !== DEFAULT_STUDIO_CONFIG.template;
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
        config.showTrackMeta !== DEFAULT_STUDIO_CONFIG.showTrackMeta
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
    pulseIntensity: DEFAULT_STUDIO_CONFIG.pulseIntensity,
    strobeEnabled: DEFAULT_STUDIO_CONFIG.strobeEnabled,
    strobeIntensity: DEFAULT_STUDIO_CONFIG.strobeIntensity,
    bpmOverride: DEFAULT_STUDIO_CONFIG.bpmOverride,
    beatPhaseOffsetMs: DEFAULT_STUDIO_CONFIG.beatPhaseOffsetMs,
    audioEffects: { ...DEFAULT_AUDIO_EFFECTS },
    audioMaster: { ...DEFAULT_AUDIO_MASTER },
    audioTrim: DEFAULT_AUDIO_TRIM,
    backgroundImage: { ...DEFAULT_BACKGROUND_IMAGE_SETTINGS },
    visualizerOffset: { ...DEFAULT_VISUALIZER_OFFSET },
    visualizerChanges: { ...DEFAULT_VISUALIZER_CHANGES },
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

import { LYRIC_TEMPLATES, PALETTE_PRESETS, VISUALIZER_TEMPLATES } from '../constants/presets';
import type { VisualizerConfig } from '../types';
import { resolveActivePalette } from './albumArtPalette';
import { formatFrequencyHz, isDefaultAudioEffects } from './audioEffects';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { getLyricFontWeightLabel, normalizeLyricTextAppearance } from './lyricTextAppearance';
import { cloneVisualizerConfig, type SavedVisualizerPreset } from './presetStorage';
import { normalizeWaveformStyle } from './waveformStyle';

export type StudioPresetCategory = 'Cinematic' | 'Minimal' | 'High Energy';
export type PresetGalleryCategory = StudioPresetCategory | 'Custom';
export type PresetLookCategory = 'Cinema' | 'Modern' | 'Retro';

export const STUDIO_PRESET_CATEGORIES: readonly StudioPresetCategory[] = [
  'Cinematic',
  'Minimal',
  'High Energy',
] as const;

export const PRESET_LOOK_CATEGORIES: readonly PresetLookCategory[] = [
  'Cinema',
  'Modern',
  'Retro',
] as const;

export interface PresetGalleryEntry {
  id: string;
  name: string;
  description: string;
  category: PresetGalleryCategory;
  lookCategory?: PresetLookCategory;
  isBuiltIn: boolean;
  updatedAt: number;
  config: VisualizerConfig;
}

export interface BuiltInStudioPresetEntry extends PresetGalleryEntry {
  isBuiltIn: true;
  category: StudioPresetCategory;
  lookCategory: PresetLookCategory;
}

export interface PresetConfigSummary {
  templateName: string;
  lyricStyleLabel: string;
  fontWeightLabel: string;
  audioEffectsLabel: string;
  paletteName: string;
  palettePrimary: string;
  paletteSecondary: string;
  paletteBackground: string;
}

function makeStudioPresetConfig(overrides: Partial<VisualizerConfig>): VisualizerConfig {
  return cloneVisualizerConfig({
    ...DEFAULT_STUDIO_CONFIG,
    ...overrides,
  });
}

export const BUILTIN_STUDIO_PRESETS: readonly BuiltInStudioPresetEntry[] = [
  // ── Cinematic ──────────────────────────────────────────────────────────────
  {
    id: 'studio-anamorphic-cinema',
    name: 'Anamorphic Cinema',
    description: 'Plasma Core in velvet gold with 2.35:1 theatrical letterbox, optical vignette, and 35mm grain.',
    category: 'Cinematic',
    lookCategory: 'Cinema',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'liquid-orb',
      paletteId: 'velvet-gold',
      lyricStyle: 'editorial-fade',
      outerGlowIntensity: 1.15,
      glowBloomEnabled: true,
      glowBloomIntensity: 0.72,
      cinemaFx: {
        vignette: 0.52,
        filmGrain: 0.22,
        scanlines: 0,
        ambientParticles: 0.45,
        beatCameraShake: 0,
        beatCameraZoom: 0.28,
        mirrorMode: 'off',
        hueShiftDeg: 0,
        saturationPct: 108,
        letterbox: '2.35:1',
        watermarkText: '',
        watermarkOpacity: 0.45,
        watermarkPosition: 'bottom-right',
      },
    }),
  },
  {
    id: 'studio-synthwave-sunset',
    name: 'Synthwave Sunset',
    description: 'Retro Horizon Grid bathed in Solar Flare amber with broadcast scanlines and beat camera zoom.',
    category: 'Cinematic',
    lookCategory: 'Retro',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'cyber-grid',
      paletteId: 'solar-flare',
      lyricStyle: 'neon-outline',
      outerGlowIntensity: 1.35,
      chromaticAberrationEnabled: true,
      cinemaFx: {
        vignette: 0.4,
        filmGrain: 0.14,
        scanlines: 0.34,
        ambientParticles: 0.55,
        beatCameraShake: 0.15,
        beatCameraZoom: 0.38,
        mirrorMode: 'off',
        hueShiftDeg: 0,
        saturationPct: 118,
        letterbox: '1.85:1',
        watermarkText: '',
        watermarkOpacity: 0.45,
        watermarkPosition: 'bottom-right',
      },
    }),
  },
  {
    id: 'studio-aurora-score',
    name: 'Aurora Film Score',
    description: 'Flowing Silk Aurora ribbons in Aurora Jade with theatrical 1.85:1 matte and gentle drift zoom.',
    category: 'Cinematic',
    lookCategory: 'Cinema',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'silk-aurora',
      paletteId: 'aurora-jade-2026',
      lyricStyle: 'editorial-fade',
      outerGlowIntensity: 1.05,
      glowBloomEnabled: true,
      glowBloomIntensity: 0.65,
      cinemaFx: {
        vignette: 0.44,
        filmGrain: 0.12,
        scanlines: 0,
        ambientParticles: 0.55,
        beatCameraShake: 0,
        beatCameraZoom: 0.22,
        mirrorMode: 'off',
        hueShiftDeg: 0,
        saturationPct: 106,
        letterbox: '1.85:1',
        watermarkText: '',
        watermarkOpacity: 0.45,
        watermarkPosition: 'bottom-right',
      },
    }),
  },
  {
    id: 'studio-starlight-odyssey',
    name: 'Starlight Odyssey',
    description: 'Deep-space Starfield Ring in Copper Cinema with wide 2.35:1 framing and optical vignette.',
    category: 'Cinematic',
    lookCategory: 'Cinema',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'starfield-ring',
      paletteId: 'copper-cinema-2026',
      lyricStyle: 'editorial-fade',
      outerGlowIntensity: 1.2,
      glowBloomEnabled: true,
      glowBloomIntensity: 0.78,
      cinemaFx: {
        vignette: 0.54,
        filmGrain: 0.18,
        scanlines: 0,
        ambientParticles: 0.72,
        beatCameraShake: 0.05,
        beatCameraZoom: 0.34,
        mirrorMode: 'off',
        hueShiftDeg: 0,
        saturationPct: 108,
        letterbox: '2.35:1',
        watermarkText: '',
        watermarkOpacity: 0.45,
        watermarkPosition: 'bottom-right',
      },
    }),
  },

  // ── Minimal ────────────────────────────────────────────────────────────────
  {
    id: 'studio-nocturne-halo',
    name: 'Nocturne Halo',
    description: 'Balanced radial studio glow with crisp karaoke captions and full-range response.',
    category: 'Minimal',
    lookCategory: 'Modern',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'radial-pulse',
      paletteId: 'trgvc-nocturne',
      syncWithAlbumArt: false,
      customPalette: null,
      lyricStyle: 'karaoke-glow',
      lyricPosition: 'bottom',
      lyricOffset: { x: 0, y: 0.34 },
      textAppearance: { fontWeight: 700, letterSpacingPx: 0, shadowIntensity: 1.0 },
      beatSensitivity: 1.1,
      motionSmoothing: 0.6,
      outerGlowIntensity: 1.0,
      motionBlurEnabled: true,
      motionBlur: 0.25,
      glowBloomEnabled: true,
      glowBloomIntensity: 0.6,
      chromaticAberrationEnabled: false,
      pulseIntensity: 1.0,
      strobeEnabled: false,
      strobeIntensity: 0.45,
      audioEffects: { highPassHz: 20, lowPassHz: 20000, gain: 1.0 },
      visualizerOffset: { x: 0, y: 0 },
      visualizerChanges: { autoChangeMode: 'off', scale: 1.0, rotationDeg: 0, opacity: 1.0 },
    }),
  },
  {
    id: 'studio-editorial-vinyl',
    name: 'Editorial Vinyl',
    description: 'Monochrome turntable silhouette with vocal-focused EQ and airy editorial captions.',
    category: 'Minimal',
    lookCategory: 'Retro',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'kinetic-vinyl',
      paletteId: 'monochrome-slate',
      syncWithAlbumArt: false,
      customPalette: null,
      lyricStyle: 'editorial-fade',
      lyricPosition: 'bottom',
      lyricOffset: { x: 0, y: 0.34 },
      textAppearance: { fontWeight: 500, letterSpacingPx: 1.5, shadowIntensity: 0.6 },
      beatSensitivity: 0.95,
      motionSmoothing: 0.78,
      outerGlowIntensity: 0.7,
      motionBlurEnabled: true,
      motionBlur: 0.2,
      glowBloomEnabled: true,
      glowBloomIntensity: 0.35,
      chromaticAberrationEnabled: false,
      pulseIntensity: 0.65,
      strobeEnabled: false,
      strobeIntensity: 0.35,
      audioEffects: { highPassHz: 120, lowPassHz: 12000, gain: 1.1 },
      visualizerOffset: { x: 0, y: -0.04 },
      visualizerChanges: { autoChangeMode: 'off', scale: 0.96, rotationDeg: 0, opacity: 0.95 },
    }),
  },
  {
    id: 'studio-sacred-meditation',
    name: 'Sacred Meditation',
    description: 'Open-core Sacred Geometry in Emerald Matrix with gentle ambient starlight and smooth dissolve.',
    category: 'Minimal',
    lookCategory: 'Cinema',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'poly-mandala',
      paletteId: 'emerald-matrix',
      lyricStyle: 'karaoke-glow',
      motionSmoothing: 0.78,
      outerGlowIntensity: 0.95,
      cinemaFx: {
        vignette: 0.32,
        filmGrain: 0,
        scanlines: 0,
        ambientParticles: 0.75,
        beatCameraShake: 0,
        beatCameraZoom: 0.14,
        mirrorMode: 'off',
        hueShiftDeg: 0,
        saturationPct: 100,
        letterbox: 'off',
        watermarkText: '',
        watermarkOpacity: 0.45,
        watermarkPosition: 'bottom-right',
      },
    }),
  },
  {
    id: 'studio-horizon-minimal',
    name: 'Horizon Minimalist',
    description: 'Clean Waveform Horizon in Graphite Cyan with whisper-quiet motion smoothing and typewriter captions.',
    category: 'Minimal',
    lookCategory: 'Modern',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'waveform-horizon',
      paletteId: 'graphite-cyan-2026',
      lyricStyle: 'typewriter-mono',
      motionSmoothing: 0.8,
      outerGlowIntensity: 0.65,
      glowBloomEnabled: false,
      motionBlurEnabled: false,
      pulseIntensity: 0.55,
    }),
  },
  {
    id: 'studio-orbital-calm',
    name: 'Orbital Ambient',
    description: 'Delicate Orbit Particles in Rose Quartz for acoustic, ambient, and lo-fi lyric sessions.',
    category: 'Minimal',
    lookCategory: 'Modern',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'orbit-particles',
      paletteId: 'rose-quartz-2026',
      lyricStyle: 'editorial-fade',
      motionSmoothing: 0.76,
      outerGlowIntensity: 0.85,
      glowBloomEnabled: true,
      glowBloomIntensity: 0.45,
      pulseIntensity: 0.7,
    }),
  },

  // ── High Energy ────────────────────────────────────────────────────────────
  {
    id: 'studio-neon-bass-club',
    name: 'Neon Bass Club',
    description: 'High-impact spectrum columns, bass-boosted filter chain, strobe pulse, and bold lyrics.',
    category: 'High Energy',
    lookCategory: 'Modern',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'spectrum-bars',
      paletteId: 'orchid-pulse',
      syncWithAlbumArt: false,
      customPalette: null,
      lyricStyle: 'bold-impact',
      lyricPosition: 'center',
      lyricOffset: { x: 0, y: 0 },
      textAppearance: { fontWeight: 800, letterSpacingPx: 2.0, shadowIntensity: 1.6 },
      beatSensitivity: 1.45,
      motionSmoothing: 0.42,
      outerGlowIntensity: 1.45,
      motionBlurEnabled: true,
      motionBlur: 0.35,
      glowBloomEnabled: true,
      glowBloomIntensity: 0.9,
      chromaticAberrationEnabled: false,
      pulseIntensity: 1.6,
      strobeEnabled: true,
      strobeIntensity: 0.55,
      audioEffects: { highPassHz: 20, lowPassHz: 900, gain: 1.45 },
      visualizerOffset: { x: 0, y: 0 },
      visualizerChanges: { autoChangeMode: 'off', scale: 1.08, rotationDeg: 0, opacity: 1.0 },
    }),
  },
  {
    id: 'studio-cyber-tunnel',
    name: 'Cyber Depth Tunnel',
    description: 'Perspective tunnel rings driven by punchy mids with glowing neon-outline typography.',
    category: 'High Energy',
    lookCategory: 'Retro',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'tunnel-rings',
      paletteId: 'nordic-ice',
      syncWithAlbumArt: false,
      customPalette: null,
      lyricStyle: 'neon-outline',
      lyricPosition: 'bottom',
      lyricOffset: { x: 0, y: 0.34 },
      textAppearance: { fontWeight: 900, letterSpacingPx: 3.0, shadowIntensity: 1.8 },
      beatSensitivity: 1.3,
      motionSmoothing: 0.48,
      outerGlowIntensity: 1.35,
      motionBlurEnabled: true,
      motionBlur: 0.55,
      glowBloomEnabled: true,
      glowBloomIntensity: 1.0,
      chromaticAberrationEnabled: true,
      pulseIntensity: 1.35,
      strobeEnabled: false,
      strobeIntensity: 0.45,
      audioEffects: { highPassHz: 90, lowPassHz: 8000, gain: 1.25 },
      visualizerOffset: { x: 0, y: 0 },
      visualizerChanges: { autoChangeMode: 'every-32-beats', scale: 1.12, rotationDeg: 0, opacity: 1.0 },
    }),
  },
  {
    id: 'studio-tokyo-neon-rush',
    name: 'Tokyo Neon Rush',
    description: 'Harmonic Helix in Tokyo Crimson with Quad Mirror symmetry and kick-driven camera shake.',
    category: 'High Energy',
    lookCategory: 'Retro',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'dna-helix',
      paletteId: 'tokyo-crimson',
      lyricStyle: 'bold-impact',
      beatPulseOverlayEnabled: true,
      outerGlowIntensity: 1.45,
      cinemaFx: {
        vignette: 0.38,
        filmGrain: 0.1,
        scanlines: 0.18,
        ambientParticles: 0.6,
        beatCameraShake: 0.48,
        beatCameraZoom: 0.5,
        mirrorMode: 'quad',
        hueShiftDeg: 0,
        saturationPct: 120,
        letterbox: 'off',
        watermarkText: '',
        watermarkOpacity: 0.45,
        watermarkPosition: 'bottom-right',
      },
    }),
  },
  {
    id: 'studio-prism-festival',
    name: 'Prism Festival Stage',
    description: 'Sharp Prism Crest geometry in Deep Abyss with kick camera punch and electric neon outlines.',
    category: 'High Energy',
    lookCategory: 'Modern',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'prism-crest',
      paletteId: 'deep-abyss-2026',
      lyricStyle: 'neon-outline',
      beatSensitivity: 1.4,
      outerGlowIntensity: 1.5,
      glowBloomEnabled: true,
      glowBloomIntensity: 0.95,
      beatPulseOverlayEnabled: true,
      cinemaFx: {
        vignette: 0.35,
        filmGrain: 0.08,
        scanlines: 0,
        ambientParticles: 0.5,
        beatCameraShake: 0.38,
        beatCameraZoom: 0.55,
        mirrorMode: 'mirror-x',
        hueShiftDeg: 0,
        saturationPct: 122,
        letterbox: 'off',
        watermarkText: '',
        watermarkOpacity: 0.45,
        watermarkPosition: 'bottom-right',
      },
    }),
  },
  {
    id: 'studio-mirror-rave',
    name: 'Mirror Matrix Rave',
    description: 'Kinetic Mirror Matrix in Amber Oxide with high-gain club punch and chromatic aberration.',
    category: 'High Energy',
    lookCategory: 'Modern',
    isBuiltIn: true,
    updatedAt: 0,
    config: makeStudioPresetConfig({
      template: 'mirror-matrix',
      paletteId: 'amber-oxide-2026',
      lyricStyle: 'bold-impact',
      beatSensitivity: 1.5,
      outerGlowIntensity: 1.4,
      chromaticAberrationEnabled: true,
      motionBlurEnabled: true,
      motionBlur: 0.42,
      pulseIntensity: 1.5,
      cinemaFx: {
        vignette: 0.4,
        filmGrain: 0.1,
        scanlines: 0.12,
        ambientParticles: 0.4,
        beatCameraShake: 0.52,
        beatCameraZoom: 0.62,
        mirrorMode: 'quad',
        hueShiftDeg: 0,
        saturationPct: 118,
        letterbox: 'off',
        watermarkText: '',
        watermarkOpacity: 0.45,
        watermarkPosition: 'bottom-right',
      },
    }),
  },
];

export function filterStudioPresetsByCategory<T extends PresetGalleryEntry>(
  presets: readonly T[],
  category: 'all' | StudioPresetCategory
): T[] {
  if (category === 'all') return [...presets];
  return presets.filter((preset) => preset.category === category);
}

export function groupStudioPresetsByCategory(
  presets: readonly BuiltInStudioPresetEntry[] = BUILTIN_STUDIO_PRESETS
): Record<StudioPresetCategory, BuiltInStudioPresetEntry[]> {
  const grouped: Record<StudioPresetCategory, BuiltInStudioPresetEntry[]> = {
    Cinematic: [],
    Minimal: [],
    'High Energy': [],
  };
  for (const preset of presets) {
    grouped[preset.category].push(preset);
  }
  return grouped;
}

export function filterStudioPresetsByLookCategory<T extends PresetGalleryEntry>(
  presets: readonly T[],
  lookCategory: 'all' | PresetLookCategory
): T[] {
  if (lookCategory === 'all') return [...presets];
  return presets.filter((preset) => preset.lookCategory === lookCategory);
}

export function groupStudioPresetsByLookCategory(
  presets: readonly BuiltInStudioPresetEntry[] = BUILTIN_STUDIO_PRESETS
): Record<PresetLookCategory, BuiltInStudioPresetEntry[]> {
  const grouped: Record<PresetLookCategory, BuiltInStudioPresetEntry[]> = {
    Cinema: [],
    Modern: [],
    Retro: [],
  };
  for (const preset of presets) {
    grouped[preset.lookCategory].push(preset);
  }
  return grouped;
}

/**
 * Applies a preset's full visualizer, lyric, color, beat, background, and audio effect
 * configuration while preserving the active audio track's title, artist, and trim range.
 */
export function applyPresetToConfig(
  currentConfig: VisualizerConfig,
  presetConfig: VisualizerConfig
): VisualizerConfig {
  const clonedPreset = cloneVisualizerConfig(presetConfig);
  return cloneVisualizerConfig({
    ...clonedPreset,
    trackTitle: currentConfig.trackTitle,
    artistName: currentConfig.artistName,
    audioTrim: {
      startSec: currentConfig.audioTrim.startSec,
      endSec: currentConfig.audioTrim.endSec,
    },
  });
}

function approxEq(a: number, b: number, eps = 0.005): boolean {
  return Math.abs(a - b) <= eps;
}

export function doesConfigMatchPreset(
  currentConfig: VisualizerConfig,
  presetConfig: VisualizerConfig
): boolean {
  const curr = cloneVisualizerConfig(currentConfig);
  const target = cloneVisualizerConfig(presetConfig);

  return (
    curr.template === target.template &&
    curr.templateTransition.type === target.templateTransition.type &&
    approxEq(curr.templateTransition.durationSec, target.templateTransition.durationSec, 0.02) &&
    normalizeWaveformStyle(curr.waveformStyle) === normalizeWaveformStyle(target.waveformStyle) &&
    curr.paletteId === target.paletteId &&
    curr.syncWithAlbumArt === target.syncWithAlbumArt &&
    curr.lyricStyle === target.lyricStyle &&
    curr.lyricPosition === target.lyricPosition &&
    curr.showLyrics === target.showLyrics &&
    curr.showTrackMeta === target.showTrackMeta &&
    curr.strobeEnabled === target.strobeEnabled &&
    Boolean(curr.beatPulseOverlayEnabled) === Boolean(target.beatPulseOverlayEnabled) &&
    curr.beatFade.enabled === target.beatFade.enabled &&
    curr.beatFade.mode === target.beatFade.mode &&
    curr.beatFade.scope === target.beatFade.scope &&
    approxEq(curr.beatFade.depth, target.beatFade.depth, 0.02) &&
    curr.beatFade.releaseMs === target.beatFade.releaseMs &&
    curr.textAppearance.fontWeight === target.textAppearance.fontWeight &&
    approxEq(curr.textAppearance.letterSpacingPx, target.textAppearance.letterSpacingPx, 0.05) &&
    approxEq(curr.textAppearance.shadowIntensity, target.textAppearance.shadowIntensity, 0.02) &&
    approxEq(curr.beatSensitivity, target.beatSensitivity, 0.02) &&
    approxEq(curr.motionSmoothing, target.motionSmoothing, 0.02) &&
    approxEq(curr.outerGlowIntensity ?? 1.0, target.outerGlowIntensity ?? 1.0, 0.02) &&
    (curr.motionBlurEnabled ?? true) === (target.motionBlurEnabled ?? true) &&
    approxEq(curr.motionBlur ?? 0.25, target.motionBlur ?? 0.25, 0.02) &&
    (curr.glowBloomEnabled ?? true) === (target.glowBloomEnabled ?? true) &&
    approxEq(curr.glowBloomIntensity ?? 0.6, target.glowBloomIntensity ?? 0.6, 0.02) &&
    Boolean(curr.chromaticAberrationEnabled) === Boolean(target.chromaticAberrationEnabled) &&
    approxEq(curr.pulseIntensity, target.pulseIntensity, 0.02) &&
    approxEq(curr.audioEffects.highPassHz, target.audioEffects.highPassHz, 1) &&
    approxEq(curr.audioEffects.lowPassHz, target.audioEffects.lowPassHz, 1) &&
    approxEq(curr.audioEffects.gain, target.audioEffects.gain, 0.02) &&
    curr.visualizerChanges.autoChangeMode === target.visualizerChanges.autoChangeMode &&
    approxEq(curr.visualizerChanges.scale, target.visualizerChanges.scale, 0.02) &&
    curr.visualizerChanges.rotationDeg === target.visualizerChanges.rotationDeg &&
    approxEq(curr.visualizerChanges.opacity, target.visualizerChanges.opacity, 0.02) &&
    (curr.cinemaFx?.mirrorMode ?? 'off') === (target.cinemaFx?.mirrorMode ?? 'off') &&
    (curr.cinemaFx?.letterbox ?? 'off') === (target.cinemaFx?.letterbox ?? 'off')
  );
}

export function summarizePresetConfig(config: VisualizerConfig): PresetConfigSummary {
  const templateMeta =
    VISUALIZER_TEMPLATES.find((t) => t.id === config.template) ?? VISUALIZER_TEMPLATES[0];
  const lyricMeta =
    LYRIC_TEMPLATES.find((l) => l.id === config.lyricStyle) ?? LYRIC_TEMPLATES[0];
  const palette = resolveActivePalette(config);
  const presetPalette = PALETTE_PRESETS.find((p) => p.id === config.paletteId);
  const ta = normalizeLyricTextAppearance(config.textAppearance);
  const fx = config.audioEffects;

  const audioEffectsLabel = isDefaultAudioEffects(fx)
    ? 'Full range'
    : `${formatFrequencyHz(fx.highPassHz)}–${formatFrequencyHz(fx.lowPassHz)}${
        Math.abs(fx.gain - 1) >= 0.05 ? ` · ${fx.gain.toFixed(2).replace(/0$/, '')}×` : ''
      }`;

  return {
    templateName: templateMeta.name,
    lyricStyleLabel: config.showLyrics ? lyricMeta.label : 'Lyrics off',
    fontWeightLabel: getLyricFontWeightLabel(ta.fontWeight),
    audioEffectsLabel,
    paletteName: config.syncWithAlbumArt
      ? 'Album Sync'
      : presetPalette?.name ?? palette.name,
    palettePrimary: palette.primary,
    paletteSecondary: palette.secondary,
    paletteBackground: palette.background,
  };
}

export function buildPresetGalleryEntries(
  savedPresets: SavedVisualizerPreset[]
): PresetGalleryEntry[] {
  const customEntries: PresetGalleryEntry[] = savedPresets.map((preset) => ({
    id: preset.id,
    name: preset.name,
    description: 'Custom saved studio setup',
    category: 'Custom',
    isBuiltIn: false,
    updatedAt: preset.updatedAt,
    config: cloneVisualizerConfig(preset.config),
  }));

  return [...customEntries, ...BUILTIN_STUDIO_PRESETS];
}

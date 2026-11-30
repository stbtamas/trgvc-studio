import type { VisualizerConfig } from '../types';
import { isValidPalettePreset } from './albumArtPalette';
import { DEFAULT_AUDIO_EFFECTS, normalizeAudioEffects } from './audioEffects';
import { DEFAULT_AUDIO_MASTER, normalizeAudioMaster } from './audioMaster';
import { DEFAULT_AUDIO_TRIM, normalizeAudioTrimRange } from './audioTrim';
import {
  DEFAULT_BACKGROUND_IMAGE_SETTINGS,
  normalizeBackgroundImageSettings,
} from './backgroundImage';
import { clampBeatPhaseOffsetMs } from './beatAlignment';
import { DEFAULT_BEAT_FADE, normalizeBeatFadeConfig } from './beatFade';
import {
  clampPulseIntensity,
  clampStrobeIntensity,
  PULSE_INTENSITY_LIMITS,
  STROBE_EFFECT_LIMITS,
} from './beatPulseEffect';
import { clampBpm } from './bpmAnalyzer';
import { normalizeExportResolution } from './exportResolution';
import { normalizeExportAudioQuality, normalizeExportFps } from './hevcExport';
import {
  DEFAULT_VISUALIZER_CHANGES,
  normalizeVisualizerChanges,
} from './visualizerChanges';
import { normalizeVisualizerOffset } from './visualizerPosition';
import { getPresetLyricOffset, normalizeLyricOffset } from './lyricPosition';
import { normalizeLyricTextAppearance } from './lyricTextAppearance';
import {
  DEFAULT_TEMPLATE_TRANSITION,
  normalizeTemplateTransition,
} from './templateTransition';
import { DEFAULT_CINEMA_FX, normalizeCinemaFx } from './studioCinemaFx';
import { normalizeWaveformStyle } from './waveformStyle';

export const PRESET_STORAGE_KEY = 'trgvc-studio:visualizer-presets:v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SavedVisualizerPreset {
  id: string;
  name: string;
  updatedAt: number;
  config: VisualizerConfig;
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function cloneVisualizerConfig(config: VisualizerConfig): VisualizerConfig {
  return {
    ...config,
    templateTransition: normalizeTemplateTransition(
      config.templateTransition ?? DEFAULT_TEMPLATE_TRANSITION
    ),
    waveformStyle: normalizeWaveformStyle(config.waveformStyle),
    syncWithAlbumArt: Boolean(config.syncWithAlbumArt),
    customPalette: isValidPalettePreset(config.customPalette)
      ? { ...config.customPalette }
      : null,
    exportResolution: normalizeExportResolution(config.exportResolution),
    exportFps: normalizeExportFps(config.exportFps),
    exportAudioQuality: normalizeExportAudioQuality(config.exportAudioQuality),
    exportGpuAcceleration:
      typeof config.exportGpuAcceleration === 'boolean' ? config.exportGpuAcceleration : true,
    pulseIntensity:
      typeof config.pulseIntensity === 'number' && Number.isFinite(config.pulseIntensity)
        ? clampPulseIntensity(config.pulseIntensity)
        : PULSE_INTENSITY_LIMITS.default,
    strobeEnabled: Boolean(config.strobeEnabled),
    strobeIntensity:
      typeof config.strobeIntensity === 'number' && Number.isFinite(config.strobeIntensity)
        ? clampStrobeIntensity(config.strobeIntensity)
        : STROBE_EFFECT_LIMITS.default,
    beatPulseOverlayEnabled: Boolean(config.beatPulseOverlayEnabled),
    beatFade: normalizeBeatFadeConfig(DEFAULT_BEAT_FADE, config.beatFade ?? DEFAULT_BEAT_FADE),
    bpmOverride:
      typeof config.bpmOverride === 'number' && Number.isFinite(config.bpmOverride)
        ? clampBpm(config.bpmOverride)
        : null,
    beatPhaseOffsetMs:
      typeof config.beatPhaseOffsetMs === 'number' && Number.isFinite(config.beatPhaseOffsetMs)
        ? clampBeatPhaseOffsetMs(config.beatPhaseOffsetMs)
        : 0,
    audioEffects: normalizeAudioEffects(
      DEFAULT_AUDIO_EFFECTS,
      config.audioEffects ?? DEFAULT_AUDIO_EFFECTS
    ),
    audioMaster: normalizeAudioMaster(
      DEFAULT_AUDIO_MASTER,
      config.audioMaster ?? DEFAULT_AUDIO_MASTER
    ),
    audioTrim: normalizeAudioTrimRange(config.audioTrim, DEFAULT_AUDIO_TRIM),
    backgroundImage: normalizeBackgroundImageSettings(
      DEFAULT_BACKGROUND_IMAGE_SETTINGS,
      config.backgroundImage ?? DEFAULT_BACKGROUND_IMAGE_SETTINGS
    ),
    lyricOffset: normalizeLyricOffset(
      config.lyricOffset,
      getPresetLyricOffset(config.lyricPosition)
    ),
    textAppearance: normalizeLyricTextAppearance(config.textAppearance),
    visualizerOffset: normalizeVisualizerOffset(config.visualizerOffset),
    visualizerChanges: normalizeVisualizerChanges(
      config.visualizerChanges ?? DEFAULT_VISUALIZER_CHANGES
    ),
    ...(config.cinemaFx !== undefined
      ? { cinemaFx: normalizeCinemaFx(config.cinemaFx, DEFAULT_CINEMA_FX) }
      : {}),
  };
}

function isValidPresetRecord(item: unknown): item is SavedVisualizerPreset {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Partial<SavedVisualizerPreset>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    typeof candidate.updatedAt === 'number' &&
    Boolean(candidate.config && typeof candidate.config === 'object')
  );
}

export function readSavedPresets(storage?: StorageLike | null): SavedVisualizerPreset[] {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return [];

  try {
    const raw = store.getItem(PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidPresetRecord)
      .map((entry) => ({
        ...entry,
        config: cloneVisualizerConfig(entry.config),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

function writePresets(presets: SavedVisualizerPreset[], storage?: StorageLike | null): void {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return;
  try {
    store.setItem(PRESET_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota / restricted storage errors gracefully
  }
}

export function savePreset(
  name: string,
  config: VisualizerConfig,
  storage?: StorageLike | null,
  nowMs = Date.now()
): { presets: SavedVisualizerPreset[]; saved: SavedVisualizerPreset } | null {
  const trimmed = name.trim();
  if (!trimmed) return null;

  const existing = readSavedPresets(storage);
  const existingMatch = existing.find(
    (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase()
  );

  const saved: SavedVisualizerPreset = {
    id: existingMatch?.id ?? `preset-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    name: trimmed,
    updatedAt: nowMs,
    config: cloneVisualizerConfig(config),
  };

  const next = [saved, ...existing.filter((p) => p.id !== saved.id)].sort(
    (a, b) => b.updatedAt - a.updatedAt
  );

  writePresets(next, storage);
  return { presets: next, saved };
}

export function deletePreset(
  id: string,
  storage?: StorageLike | null
): SavedVisualizerPreset[] {
  const existing = readSavedPresets(storage);
  const next = existing.filter((p) => p.id !== id);
  writePresets(next, storage);
  return next;
}

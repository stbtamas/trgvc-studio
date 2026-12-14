import { LYRIC_TEMPLATES, PALETTE_PRESETS, VISUALIZER_TEMPLATES } from '../constants/presets';
import type { AspectRatioId, LyricPositionId, VisualizerConfig } from '../types';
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
import { clampPulseIntensity, clampStrobeIntensity } from './beatPulseEffect';
import { clampBpm } from './bpmAnalyzer';
import { normalizeExportResolution } from './exportResolution';
import { normalizeExportAudioQuality, normalizeExportFps } from './hevcExport';
import type { StorageLike } from './presetStorage';
import {
  DEFAULT_VISUALIZER_CHANGES,
  normalizeVisualizerChanges,
} from './visualizerChanges';
import {
  clampGlowBloomIntensity,
  clampMotionBlur,
  clampOuterGlowIntensity,
} from './visualizerEffects';
import { normalizeVisualizerOffset } from './visualizerPosition';
import { getPresetLyricOffset, normalizeLyricOffset } from './lyricPosition';
import {
  DEFAULT_LYRIC_TEXT_APPEARANCE,
  normalizeLyricTextAppearance,
} from './lyricTextAppearance';
import {
  DEFAULT_TEMPLATE_TRANSITION,
  normalizeTemplateTransition,
} from './templateTransition';
import { DEFAULT_CINEMA_FX, normalizeCinemaFx } from './studioCinemaFx';
import {
  clampIntroFadeSec,
  clampOutroFadeSec,
  DEFAULT_PROGRESS_BAR_CONFIG,
  normalizeProgressBarConfig,
} from './visualizerStagePolish';
import { normalizeWaveformStyle } from './waveformStyle';

export const PROJECT_BACKUP_STORAGE_KEY = 'trgvc:project-config-backup:v1';

interface StoredProjectBackup {
  version: 1;
  updatedAt: number;
  config: VisualizerConfig;
}

const VALID_TEMPLATES = new Set(VISUALIZER_TEMPLATES.map((t) => t.id));
const VALID_PALETTES = new Set(PALETTE_PRESETS.map((p) => p.id));
const VALID_LYRIC_STYLES = new Set(LYRIC_TEMPLATES.map((s) => s.id));
const VALID_ASPECT_RATIOS = new Set<AspectRatioId>(['16:9', '9:16', '1:1']);
const VALID_LYRIC_POSITIONS = new Set<LyricPositionId>(['bottom', 'center', 'top', 'custom']);

function getBrowserLocalStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function clampRange(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeProjectConfig(
  raw: unknown,
  fallback: VisualizerConfig
): VisualizerConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...fallback,
      customPalette: fallback.customPalette ? { ...fallback.customPalette } : null,
      audioEffects: { ...fallback.audioEffects },
      audioMaster: normalizeAudioMaster(DEFAULT_AUDIO_MASTER, fallback.audioMaster),
      beatFade: normalizeBeatFadeConfig(DEFAULT_BEAT_FADE, fallback.beatFade),
      beatPulseOverlayEnabled: Boolean(fallback.beatPulseOverlayEnabled),
      audioTrim: { ...fallback.audioTrim },
      backgroundImage: { ...fallback.backgroundImage },
      visualizerOffset: normalizeVisualizerOffset(fallback.visualizerOffset),
      visualizerChanges: normalizeVisualizerChanges(fallback.visualizerChanges),
      templateTransition: normalizeTemplateTransition(
        fallback.templateTransition,
        DEFAULT_TEMPLATE_TRANSITION
      ),
      textAppearance: normalizeLyricTextAppearance(
        fallback.textAppearance,
        DEFAULT_LYRIC_TEXT_APPEARANCE
      ),
      ...(fallback.cinemaFx !== undefined
        ? { cinemaFx: normalizeCinemaFx(fallback.cinemaFx, DEFAULT_CINEMA_FX) }
        : {}),
      ...(fallback.cleanOpeningGuard !== undefined
        ? { cleanOpeningGuard: fallback.cleanOpeningGuard !== false }
        : {}),
      ...(fallback.introFadeSec !== undefined
        ? { introFadeSec: clampIntroFadeSec(fallback.introFadeSec, 0) }
        : {}),
      ...(fallback.outroFadeSec !== undefined
        ? { outroFadeSec: clampOutroFadeSec(fallback.outroFadeSec, 0) }
        : {}),
      ...(fallback.progressBar !== undefined
        ? { progressBar: normalizeProgressBarConfig(fallback.progressBar, DEFAULT_PROGRESS_BAR_CONFIG) }
        : {}),
    };
  }

  const candidate = raw as Partial<VisualizerConfig>;

  return {
    template:
      typeof candidate.template === 'string' && VALID_TEMPLATES.has(candidate.template as VisualizerConfig['template'])
        ? (candidate.template as VisualizerConfig['template'])
        : fallback.template,
    templateTransition: normalizeTemplateTransition(
      candidate.templateTransition,
      normalizeTemplateTransition(fallback.templateTransition, DEFAULT_TEMPLATE_TRANSITION)
    ),
    waveformStyle: normalizeWaveformStyle(
      candidate.waveformStyle,
      normalizeWaveformStyle(fallback.waveformStyle)
    ),
    aspectRatio:
      typeof candidate.aspectRatio === 'string' &&
      VALID_ASPECT_RATIOS.has(candidate.aspectRatio as AspectRatioId)
        ? (candidate.aspectRatio as AspectRatioId)
        : fallback.aspectRatio,
    exportResolution: normalizeExportResolution(candidate.exportResolution ?? fallback.exportResolution),
    exportFps: normalizeExportFps(candidate.exportFps ?? fallback.exportFps),
    exportAudioQuality: normalizeExportAudioQuality(
      candidate.exportAudioQuality ?? fallback.exportAudioQuality
    ),
    exportGpuAcceleration:
      typeof candidate.exportGpuAcceleration === 'boolean'
        ? candidate.exportGpuAcceleration
        : fallback.exportGpuAcceleration,
    paletteId:
      typeof candidate.paletteId === 'string' && VALID_PALETTES.has(candidate.paletteId)
        ? candidate.paletteId
        : fallback.paletteId,
    syncWithAlbumArt:
      typeof candidate.syncWithAlbumArt === 'boolean'
        ? candidate.syncWithAlbumArt
        : fallback.syncWithAlbumArt,
    customPalette:
      candidate.customPalette === null
        ? null
        : isValidPalettePreset(candidate.customPalette)
          ? { ...candidate.customPalette }
          : fallback.customPalette
            ? { ...fallback.customPalette }
            : null,
    lyricStyle:
      typeof candidate.lyricStyle === 'string' &&
      VALID_LYRIC_STYLES.has(candidate.lyricStyle as VisualizerConfig['lyricStyle'])
        ? (candidate.lyricStyle as VisualizerConfig['lyricStyle'])
        : fallback.lyricStyle,
    lyricPosition:
      typeof candidate.lyricPosition === 'string' &&
      VALID_LYRIC_POSITIONS.has(candidate.lyricPosition as LyricPositionId)
        ? (candidate.lyricPosition as LyricPositionId)
        : fallback.lyricPosition,
    lyricOffset: normalizeLyricOffset(
      candidate.lyricOffset,
      fallback.lyricOffset ??
        getPresetLyricOffset(
          typeof candidate.lyricPosition === 'string' &&
            VALID_LYRIC_POSITIONS.has(candidate.lyricPosition as LyricPositionId)
            ? (candidate.lyricPosition as LyricPositionId)
            : fallback.lyricPosition
        )
    ),
    textAppearance: normalizeLyricTextAppearance(
      candidate.textAppearance,
      fallback.textAppearance ?? DEFAULT_LYRIC_TEXT_APPEARANCE
    ),
    showLyrics: typeof candidate.showLyrics === 'boolean' ? candidate.showLyrics : fallback.showLyrics,
    showTrackMeta:
      typeof candidate.showTrackMeta === 'boolean' ? candidate.showTrackMeta : fallback.showTrackMeta,
    beatSensitivity: Number(
      clampRange(candidate.beatSensitivity, 0.5, 2.0, fallback.beatSensitivity).toFixed(2)
    ),
    motionSmoothing: Number(
      clampRange(candidate.motionSmoothing, 0.1, 0.9, fallback.motionSmoothing).toFixed(2)
    ),
    outerGlowIntensity:
      typeof candidate.outerGlowIntensity === 'number' && Number.isFinite(candidate.outerGlowIntensity)
        ? clampOuterGlowIntensity(candidate.outerGlowIntensity)
        : clampOuterGlowIntensity(fallback.outerGlowIntensity),
    motionBlurEnabled:
      typeof candidate.motionBlurEnabled === 'boolean'
        ? candidate.motionBlurEnabled
        : typeof candidate.motionBlur === 'number' && Number.isFinite(candidate.motionBlur)
          ? candidate.motionBlur > 0.001
          : fallback.motionBlurEnabled,
    motionBlur:
      typeof candidate.motionBlur === 'number' && Number.isFinite(candidate.motionBlur)
        ? clampMotionBlur(candidate.motionBlur)
        : clampMotionBlur(fallback.motionBlur),
    glowBloomEnabled:
      typeof candidate.glowBloomEnabled === 'boolean'
        ? candidate.glowBloomEnabled
        : typeof candidate.glowBloomIntensity === 'number' && Number.isFinite(candidate.glowBloomIntensity)
          ? clampGlowBloomIntensity(candidate.glowBloomIntensity) > 0.001
          : fallback.glowBloomEnabled,
    glowBloomIntensity:
      typeof candidate.glowBloomIntensity === 'number' && Number.isFinite(candidate.glowBloomIntensity)
        ? clampGlowBloomIntensity(candidate.glowBloomIntensity)
        : clampGlowBloomIntensity(fallback.glowBloomIntensity),
    chromaticAberrationEnabled:
      typeof candidate.chromaticAberrationEnabled === 'boolean'
        ? candidate.chromaticAberrationEnabled
        : Boolean(fallback.chromaticAberrationEnabled),
    pulseIntensity:
      typeof candidate.pulseIntensity === 'number' && Number.isFinite(candidate.pulseIntensity)
        ? clampPulseIntensity(candidate.pulseIntensity)
        : fallback.pulseIntensity,
    strobeEnabled:
      typeof candidate.strobeEnabled === 'boolean'
        ? candidate.strobeEnabled
        : fallback.strobeEnabled,
    strobeIntensity:
      typeof candidate.strobeIntensity === 'number' && Number.isFinite(candidate.strobeIntensity)
        ? clampStrobeIntensity(candidate.strobeIntensity)
        : fallback.strobeIntensity,
    beatPulseOverlayEnabled:
      typeof candidate.beatPulseOverlayEnabled === 'boolean'
        ? candidate.beatPulseOverlayEnabled
        : Boolean(fallback.beatPulseOverlayEnabled),
    beatFade: normalizeBeatFadeConfig(
      DEFAULT_BEAT_FADE,
      candidate.beatFade ?? fallback.beatFade
    ),
    bpmOverride:
      candidate.bpmOverride === null
        ? null
        : typeof candidate.bpmOverride === 'number' && Number.isFinite(candidate.bpmOverride)
          ? clampBpm(candidate.bpmOverride)
          : fallback.bpmOverride,
    beatPhaseOffsetMs:
      typeof candidate.beatPhaseOffsetMs === 'number' && Number.isFinite(candidate.beatPhaseOffsetMs)
        ? clampBeatPhaseOffsetMs(candidate.beatPhaseOffsetMs)
        : fallback.beatPhaseOffsetMs,
    audioEffects: normalizeAudioEffects(
      DEFAULT_AUDIO_EFFECTS,
      candidate.audioEffects ?? fallback.audioEffects
    ),
    audioMaster: normalizeAudioMaster(
      DEFAULT_AUDIO_MASTER,
      candidate.audioMaster ?? fallback.audioMaster
    ),
    audioTrim: normalizeAudioTrimRange(
      candidate.audioTrim ?? fallback.audioTrim,
      fallback.audioTrim ?? DEFAULT_AUDIO_TRIM
    ),
    backgroundImage: normalizeBackgroundImageSettings(
      DEFAULT_BACKGROUND_IMAGE_SETTINGS,
      candidate.backgroundImage ?? fallback.backgroundImage
    ),
    visualizerOffset: normalizeVisualizerOffset(
      candidate.visualizerOffset,
      fallback.visualizerOffset
    ),
    visualizerChanges: normalizeVisualizerChanges(
      candidate.visualizerChanges ?? DEFAULT_VISUALIZER_CHANGES,
      fallback.visualizerChanges
    ),
    ...(candidate.cinemaFx !== undefined || fallback.cinemaFx !== undefined
      ? {
          cinemaFx: normalizeCinemaFx(
            candidate.cinemaFx,
            normalizeCinemaFx(fallback.cinemaFx, DEFAULT_CINEMA_FX)
          ),
        }
      : {}),
    ...(candidate.cleanOpeningGuard !== undefined || fallback.cleanOpeningGuard !== undefined
      ? {
          cleanOpeningGuard:
            typeof candidate.cleanOpeningGuard === 'boolean'
              ? candidate.cleanOpeningGuard
              : fallback.cleanOpeningGuard !== false,
        }
      : {}),
    ...(candidate.introFadeSec !== undefined || fallback.introFadeSec !== undefined
      ? {
          introFadeSec: clampIntroFadeSec(
            candidate.introFadeSec,
            clampIntroFadeSec(fallback.introFadeSec, 0)
          ),
        }
      : {}),
    ...(candidate.outroFadeSec !== undefined || fallback.outroFadeSec !== undefined
      ? {
          outroFadeSec: clampOutroFadeSec(
            candidate.outroFadeSec,
            clampOutroFadeSec(fallback.outroFadeSec, 0)
          ),
        }
      : {}),
    ...(candidate.progressBar !== undefined || fallback.progressBar !== undefined
      ? {
          progressBar: normalizeProgressBarConfig(
            candidate.progressBar,
            normalizeProgressBarConfig(fallback.progressBar, DEFAULT_PROGRESS_BAR_CONFIG)
          ),
        }
      : {}),
    trackTitle:
      typeof candidate.trackTitle === 'string' ? candidate.trackTitle : fallback.trackTitle,
    artistName:
      typeof candidate.artistName === 'string' ? candidate.artistName : fallback.artistName,
  };
}

export function loadProjectBackup(
  fallback: VisualizerConfig,
  storage?: StorageLike | null
): VisualizerConfig {
  const store = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!store) return sanitizeProjectConfig(null, fallback);

  try {
    const raw = store.getItem(PROJECT_BACKUP_STORAGE_KEY);
    if (!raw) return sanitizeProjectConfig(null, fallback);
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return sanitizeProjectConfig(null, fallback);
    }
    const maybeWrapped = parsed as Partial<StoredProjectBackup>;
    const payload =
      maybeWrapped.version === 1 && maybeWrapped.config && typeof maybeWrapped.config === 'object'
        ? maybeWrapped.config
        : parsed;
    return sanitizeProjectConfig(payload, fallback);
  } catch {
    return sanitizeProjectConfig(null, fallback);
  }
}

export function saveProjectBackup(
  config: VisualizerConfig,
  storage?: StorageLike | null,
  nowMs: number = Date.now()
): boolean {
  const store = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!store) return false;

  try {
    const payload: StoredProjectBackup = {
      version: 1,
      updatedAt: nowMs,
      config: sanitizeProjectConfig(config, config),
    };
    store.setItem(PROJECT_BACKUP_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearProjectBackup(storage?: StorageLike | null): void {
  const store = storage === undefined ? getBrowserLocalStorage() : storage;
  if (!store) return;

  try {
    if ('removeItem' in store && typeof (store as Storage).removeItem === 'function') {
      (store as Storage).removeItem(PROJECT_BACKUP_STORAGE_KEY);
    } else {
      store.setItem(PROJECT_BACKUP_STORAGE_KEY, '');
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

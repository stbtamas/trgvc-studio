import type { LyricCue, TimelineMarker, VisualizerConfig } from '../types';
import { APP_VERSION } from './appVersion';
import { cloneVisualizerConfig, type SavedVisualizerPreset } from './presetStorage';
import { sanitizeProjectConfig } from './projectBackup';
import { sanitizeTimelineMarkers } from './timelineEditor';

export const PROJECT_FILE_SCHEMA = 'trgvc-studio-project/v1' as const;

export interface SignalProjectCustomSettings {
  savedPresets: SavedVisualizerPreset[];
  uiPreferences: {
    showBeatGuide: boolean;
    isLooping: boolean;
  };
}

export interface SignalProjectFileV1 {
  schema: typeof PROJECT_FILE_SCHEMA;
  version: 1;
  appVersion: string;
  exportedAt: string;
  trackMeta: {
    fileName: string;
    durationSec: number;
    isDemoTrack: boolean;
  };
  config: VisualizerConfig;
  cues: LyricCue[];
  timelineMarkers?: TimelineMarker[];
  customSettings: SignalProjectCustomSettings;
}

export interface BuildProjectFileInput {
  config: VisualizerConfig;
  cues: LyricCue[];
  timelineMarkers?: TimelineMarker[];
  savedPresets?: SavedVisualizerPreset[];
  showBeatGuide?: boolean;
  isLooping?: boolean;
  fileName?: string;
  durationSec?: number;
  isDemoTrack?: boolean;
  nowIso?: string;
}

export interface ParsedProjectImport {
  config: VisualizerConfig;
  cues: LyricCue[] | null;
  timelineMarkers: TimelineMarker[];
  savedPresets: SavedVisualizerPreset[];
  uiPreferences: {
    showBeatGuide?: boolean;
    isLooping?: boolean;
  };
  trackMeta: {
    fileName?: string;
    durationSec?: number;
  };
}

function sanitizeLyricCues(rawCues: unknown): LyricCue[] {
  if (!Array.isArray(rawCues)) return [];
  const valid: LyricCue[] = [];
  for (let i = 0; i < rawCues.length; i++) {
    const item = rawCues[i];
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<LyricCue>;
    const text = typeof candidate.text === 'string' ? candidate.text : '';
    const startRaw = Number(candidate.startTime);
    const endRaw = Number(candidate.endTime);
    if (!Number.isFinite(startRaw) || !Number.isFinite(endRaw)) continue;
    const startTime = Math.max(0, Number(startRaw.toFixed(3)));
    const endTime = Math.max(startTime + 0.1, Number(endRaw.toFixed(3)));
    const id =
      typeof candidate.id === 'string' && candidate.id.trim().length > 0
        ? candidate.id
        : `imported-cue-${i + 1}`;
    valid.push({ id, startTime, endTime, text });
  }
  return valid.sort((a, b) => a.startTime - b.startTime);
}

export function buildProjectJsonFilename(trackTitle?: string): string {
  const raw = String(trackTitle || 'trgvc-project').trim().toLowerCase();
  const slug = raw
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'trgvc-project'}-project.json`;
}

export function buildProjectExportPayload(input: BuildProjectFileInput): SignalProjectFileV1 {
  const cleanConfig = sanitizeProjectConfig(input.config, input.config);
  const cleanCues = sanitizeLyricCues(input.cues);
  const cleanPresets = Array.isArray(input.savedPresets)
    ? input.savedPresets.map((preset) => ({
        ...preset,
        config: cloneVisualizerConfig(preset.config),
      }))
    : [];

  return {
    schema: PROJECT_FILE_SCHEMA,
    version: 1,
    appVersion: APP_VERSION,
    exportedAt: input.nowIso ?? new Date().toISOString(),
    trackMeta: {
      fileName: input.fileName || 'unknown-track',
      durationSec:
        typeof input.durationSec === 'number' && Number.isFinite(input.durationSec)
          ? Math.max(0, Number(input.durationSec.toFixed(3)))
          : 0,
      isDemoTrack: Boolean(input.isDemoTrack),
    },
    config: cleanConfig,
    cues: cleanCues,
    timelineMarkers: sanitizeTimelineMarkers(input.timelineMarkers),
    customSettings: {
      savedPresets: cleanPresets,
      uiPreferences: {
        showBeatGuide: input.showBeatGuide ?? true,
        isLooping: input.isLooping ?? false,
      },
    },
  };
}

export function serializeProjectJson(input: BuildProjectFileInput): string {
  return JSON.stringify(buildProjectExportPayload(input), null, 2);
}

export function parseProjectImportJson(
  rawText: string,
  fallbackConfig: VisualizerConfig
): ParsedProjectImport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Could not parse TRGVC Studio project data.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Selected file is not a valid TRGVC Studio project JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  const hasConfigObject = Boolean(obj.config && typeof obj.config === 'object');
  const rawConfig = hasConfigObject ? obj.config : obj;
  const config = sanitizeProjectConfig(rawConfig, fallbackConfig);

  const cues = Array.isArray(obj.cues) ? sanitizeLyricCues(obj.cues) : null;

  const customSettingsObj =
    obj.customSettings && typeof obj.customSettings === 'object'
      ? (obj.customSettings as Record<string, unknown>)
      : null;

  const rawPresets = Array.isArray(customSettingsObj?.savedPresets)
    ? customSettingsObj.savedPresets
    : [];
  const savedPresets: SavedVisualizerPreset[] = [];
  for (const entry of rawPresets) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<SavedVisualizerPreset>;
    if (
      typeof item.id === 'string' &&
      item.id.trim().length > 0 &&
      typeof item.name === 'string' &&
      item.name.trim().length > 0 &&
      item.config &&
      typeof item.config === 'object'
    ) {
      savedPresets.push({
        id: item.id,
        name: item.name.trim(),
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
        config: sanitizeProjectConfig(item.config, fallbackConfig),
      });
    }
  }

  const uiRaw =
    customSettingsObj?.uiPreferences && typeof customSettingsObj.uiPreferences === 'object'
      ? (customSettingsObj.uiPreferences as Record<string, unknown>)
      : null;

  const trackMetaRaw =
    obj.trackMeta && typeof obj.trackMeta === 'object'
      ? (obj.trackMeta as Record<string, unknown>)
      : null;

  return {
    config,
    cues,
    timelineMarkers: sanitizeTimelineMarkers(obj.timelineMarkers),
    savedPresets,
    uiPreferences: {
      showBeatGuide: typeof uiRaw?.showBeatGuide === 'boolean' ? uiRaw.showBeatGuide : undefined,
      isLooping: typeof uiRaw?.isLooping === 'boolean' ? uiRaw.isLooping : undefined,
    },
    trackMeta: {
      fileName: typeof trackMetaRaw?.fileName === 'string' ? trackMetaRaw.fileName : undefined,
      durationSec:
        typeof trackMetaRaw?.durationSec === 'number' && Number.isFinite(trackMetaRaw.durationSec)
          ? trackMetaRaw.durationSec
          : undefined,
    },
  };
}

import type { LyricCue, TimelineMarker, VisualizerConfig } from '../types';
import { cloneVisualizerConfig, type StorageLike } from './presetStorage';
import { sanitizeTimelineMarkers } from './timelineEditor';

export const PROJECT_LIBRARY_STORAGE_KEY = 'signal:saved-projects:v1';

export interface SavedStudioProject {
  id: string;
  name: string;
  updatedAt: number;
  trackFileName: string;
  durationSec: number;
  config: VisualizerConfig;
  cues: LyricCue[];
  timelineMarkers: TimelineMarker[];
  showBeatGuide: boolean;
  isLooping: boolean;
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

function isValidSavedProject(item: unknown): item is SavedStudioProject {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Partial<SavedStudioProject>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    typeof candidate.updatedAt === 'number' &&
    Boolean(candidate.config && typeof candidate.config === 'object')
  );
}

export function readSavedProjects(storage?: StorageLike | null): SavedStudioProject[] {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return [];

  try {
    const raw = store.getItem(PROJECT_LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidSavedProject)
      .map((entry) => ({
        ...entry,
        config: cloneVisualizerConfig(entry.config),
        cues: Array.isArray(entry.cues) ? entry.cues.map((c) => ({ ...c })) : [],
        timelineMarkers: sanitizeTimelineMarkers(entry.timelineMarkers),
        showBeatGuide: typeof entry.showBeatGuide === 'boolean' ? entry.showBeatGuide : true,
        isLooping: typeof entry.isLooping === 'boolean' ? entry.isLooping : false,
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

function writeSavedProjects(
  projects: SavedStudioProject[],
  storage?: StorageLike | null
): void {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return;
  try {
    store.setItem(PROJECT_LIBRARY_STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Gracefully ignore storage quota limits
  }
}

export interface SaveProjectSlotInput {
  name: string;
  config: VisualizerConfig;
  cues: LyricCue[];
  timelineMarkers: TimelineMarker[];
  trackFileName: string;
  durationSec: number;
  showBeatGuide: boolean;
  isLooping: boolean;
}

export function saveProjectSlot(
  input: SaveProjectSlotInput,
  storage?: StorageLike | null,
  nowMs = Date.now()
): { projects: SavedStudioProject[]; saved: SavedStudioProject } | null {
  const trimmed = input.name.trim();
  if (!trimmed) return null;

  const existing = readSavedProjects(storage);
  const existingMatch = existing.find(
    (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase()
  );

  const saved: SavedStudioProject = {
    id: existingMatch?.id ?? `project-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    name: trimmed,
    updatedAt: nowMs,
    trackFileName: input.trackFileName || 'demo-track.wav',
    durationSec: Number.isFinite(input.durationSec) ? Math.max(0, input.durationSec) : 0,
    config: cloneVisualizerConfig(input.config),
    cues: input.cues.map((c) => ({ ...c })),
    timelineMarkers: sanitizeTimelineMarkers(input.timelineMarkers),
    showBeatGuide: Boolean(input.showBeatGuide),
    isLooping: Boolean(input.isLooping),
  };

  const next = [saved, ...existing.filter((p) => p.id !== saved.id)].sort(
    (a, b) => b.updatedAt - a.updatedAt
  );

  writeSavedProjects(next, storage);
  return { projects: next, saved };
}

export function deleteProjectSlot(
  id: string,
  storage?: StorageLike | null
): SavedStudioProject[] {
  const existing = readSavedProjects(storage);
  const next = existing.filter((p) => p.id !== id);
  writeSavedProjects(next, storage);
  return next;
}

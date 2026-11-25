import { PALETTE_PRESETS, VISUALIZER_TEMPLATES } from '../constants/presets';
import type {
  CinemaLetterboxMode,
  CinemaMirrorMode,
  LyricCue,
  TemplateTransitionType,
  VisualizerConfig,
  WaveformStyleId,
} from '../types';
import { sortLyricCues } from './lyrics';
import { cloneVisualizerConfig } from './presetStorage';
import { DEFAULT_CINEMA_FX, normalizeCinemaFx } from './studioCinemaFx';

// ---------------------------------------------------------------------------
// 1. Undo / Redo History Stack (config + cues snapshots, capped at 40)
// ---------------------------------------------------------------------------

export interface StudioHistorySnapshot {
  config: VisualizerConfig;
  cues: LyricCue[];
}

export interface StudioHistoryState {
  past: StudioHistorySnapshot[];
  future: StudioHistorySnapshot[];
}

export const MAX_STUDIO_HISTORY = 40;

export function createStudioHistory(): StudioHistoryState {
  return { past: [], future: [] };
}

function cloneSnapshot(snapshot: StudioHistorySnapshot): StudioHistorySnapshot {
  return {
    config: cloneVisualizerConfig(snapshot.config),
    cues: snapshot.cues.map((c) => ({ ...c })),
  };
}

export function pushStudioHistory(
  history: StudioHistoryState,
  previousSnapshot: StudioHistorySnapshot,
  maxEntries: number = MAX_STUDIO_HISTORY
): StudioHistoryState {
  const cloned = cloneSnapshot(previousSnapshot);
  const nextPast = [...history.past, cloned];
  if (nextPast.length > maxEntries) {
    nextPast.splice(0, nextPast.length - maxEntries);
  }
  return {
    past: nextPast,
    future: [],
  };
}

export function undoStudioHistory(
  history: StudioHistoryState,
  currentSnapshot: StudioHistorySnapshot
): { history: StudioHistoryState; snapshot: StudioHistorySnapshot } | null {
  if (history.past.length === 0) return null;
  const previous = history.past[history.past.length - 1];
  const nextPast = history.past.slice(0, -1);
  const nextFuture = [cloneSnapshot(currentSnapshot), ...history.future].slice(0, MAX_STUDIO_HISTORY);
  return {
    history: { past: nextPast, future: nextFuture },
    snapshot: cloneSnapshot(previous),
  };
}

export function redoStudioHistory(
  history: StudioHistoryState,
  currentSnapshot: StudioHistorySnapshot
): { history: StudioHistoryState; snapshot: StudioHistorySnapshot } | null {
  if (history.future.length === 0) return null;
  const next = history.future[0];
  const nextFuture = history.future.slice(1);
  const nextPast = [...history.past, cloneSnapshot(currentSnapshot)].slice(-MAX_STUDIO_HISTORY);
  return {
    history: { past: nextPast, future: nextFuture },
    snapshot: cloneSnapshot(next),
  };
}

// ---------------------------------------------------------------------------
// 2. A/B Visual Snapshot Compare
// ---------------------------------------------------------------------------

export type ABSlotId = 'A' | 'B';

export interface ABCompareSlots {
  A: VisualizerConfig | null;
  B: VisualizerConfig | null;
  active: ABSlotId;
}

export function createInitialABSlots(): ABCompareSlots {
  return { A: null, B: null, active: 'A' };
}

export function captureABSlot(
  slots: ABCompareSlots,
  slot: ABSlotId,
  config: VisualizerConfig
): ABCompareSlots {
  return {
    ...slots,
    [slot]: cloneVisualizerConfig(config),
    active: slot,
  };
}

export function switchABSlot(
  slots: ABCompareSlots,
  targetSlot: ABSlotId,
  currentConfig: VisualizerConfig
): { slots: ABCompareSlots; nextConfig: VisualizerConfig } {
  const updatedCurrent: ABCompareSlots = {
    ...slots,
    [slots.active]: cloneVisualizerConfig(currentConfig),
    active: targetSlot,
  };
  const targetConfig = updatedCurrent[targetSlot];
  if (!targetConfig) {
    return {
      slots: {
        ...updatedCurrent,
        [targetSlot]: cloneVisualizerConfig(currentConfig),
      },
      nextConfig: cloneVisualizerConfig(currentConfig),
    };
  }
  return {
    slots: updatedCurrent,
    nextConfig: {
      ...cloneVisualizerConfig(targetConfig),
      trackTitle: currentConfig.trackTitle,
      artistName: currentConfig.artistName,
      audioTrim: { ...currentConfig.audioTrim },
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Smart Look Randomizer ("Remix Look")
// ---------------------------------------------------------------------------

const REMIX_WAVEFORMS: readonly WaveformStyleId[] = ['auto', 'auto', 'auto', 'line', 'circular', 'particles'];
const REMIX_TRANSITIONS: readonly TemplateTransitionType[] = ['fade', 'zoom', 'slide'];
const REMIX_MIRRORS: readonly CinemaMirrorMode[] = ['off', 'off', 'off', 'mirror-x', 'quad'];
const REMIX_LETTERBOXES: readonly CinemaLetterboxMode[] = ['off', 'off', '2.35:1', '1.85:1'];

export function generateRemixLookPatch(
  currentConfig: VisualizerConfig,
  rand: () => number = Math.random
): Partial<VisualizerConfig> {
  const pick = <T,>(arr: readonly T[]): T => {
    const idx = Math.min(arr.length - 1, Math.max(0, Math.floor(rand() * arr.length)));
    return arr[idx];
  };

  const otherTemplates = VISUALIZER_TEMPLATES.filter((t) => t.id !== currentConfig.template);
  const nextTemplate = pick(otherTemplates.length > 0 ? otherTemplates : VISUALIZER_TEMPLATES).id;
  const otherPalettes = PALETTE_PRESETS.filter((p) => p.id !== currentConfig.paletteId);
  const nextPalette = pick(otherPalettes.length > 0 ? otherPalettes : PALETTE_PRESETS).id;
  const baseCinema = normalizeCinemaFx(currentConfig.cinemaFx, DEFAULT_CINEMA_FX);

  return {
    template: nextTemplate,
    paletteId: nextPalette,
    syncWithAlbumArt: false,
    customPalette: null,
    waveformStyle: pick(REMIX_WAVEFORMS),
    templateTransition: {
      type: pick(REMIX_TRANSITIONS),
      durationSec: Number((0.45 + rand() * 0.55).toFixed(2)),
    },
    outerGlowIntensity: Number((0.75 + rand() * 0.75).toFixed(2)),
    glowBloomEnabled: true,
    glowBloomIntensity: Number((0.45 + rand() * 0.55).toFixed(2)),
    cinemaFx: {
      ...baseCinema,
      vignette: Number((0.2 + rand() * 0.35).toFixed(2)),
      ambientParticles: Number((0.2 + rand() * 0.55).toFixed(2)),
      beatCameraZoom: Number((0.15 + rand() * 0.45).toFixed(2)),
      beatCameraShake: rand() > 0.65 ? Number((0.15 + rand() * 0.3).toFixed(2)) : 0,
      mirrorMode: pick(REMIX_MIRRORS),
      letterbox: pick(REMIX_LETTERBOXES),
      scanlines: rand() > 0.72 ? Number((0.15 + rand() * 0.25).toFixed(2)) : 0,
      filmGrain: rand() > 0.68 ? Number((0.12 + rand() * 0.2).toFixed(2)) : 0,
    },
  };
}

// ---------------------------------------------------------------------------
// 4. Lyrics Productivity: Case Transform, Search Filter & .LRC Export
// ---------------------------------------------------------------------------

export type LyricCaseMode = 'upper' | 'title' | 'sentence';

export function transformTextCase(text: string, mode: LyricCaseMode): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  if (mode === 'upper') {
    return trimmed.toUpperCase();
  }
  if (mode === 'sentence') {
    const lower = trimmed.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  // Title case (respects apostrophes like "don't", "we're")
  return trimmed
    .toLowerCase()
    .replace(/(^|\s|["'([{-])([a-z])/g, (_m, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
}

export function transformLyricCuesCase(cues: LyricCue[], mode: LyricCaseMode): LyricCue[] {
  return cues.map((cue) => ({
    ...cue,
    text: transformTextCase(cue.text, mode),
  }));
}

export function filterLyricCues(cues: LyricCue[], query: string): LyricCue[] {
  const q = query.trim().toLowerCase();
  if (!q) return cues;
  return cues.filter((cue) => cue.text.toLowerCase().includes(q));
}

export function formatLrc(
  cues: LyricCue[],
  meta?: { title?: string; artist?: string }
): string {
  const sorted = sortLyricCues(cues);
  const lines: string[] = [];
  if (meta?.title?.trim()) lines.push(`[ti:${meta.title.trim()}]`);
  if (meta?.artist?.trim()) lines.push(`[ar:${meta.artist.trim()}]`);

  for (const cue of sorted) {
    const totalCs = Math.max(0, Math.round(cue.startTime * 100));
    const cs = totalCs % 100;
    const totalSec = Math.floor(totalCs / 100);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const ts = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    lines.push(`[${ts}] ${cue.text}`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// 5. Timeline A-B Loop Region Helper
// ---------------------------------------------------------------------------

export interface ABLoopRegion {
  startSec: number | null;
  endSec: number | null;
}

export const EMPTY_AB_LOOP: ABLoopRegion = { startSec: null, endSec: null };

export function setABLoopPoint(
  current: ABLoopRegion,
  point: 'A' | 'B',
  timeSec: number,
  duration: number
): ABLoopRegion {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const clamped = Number(Math.max(0, Math.min(safeDuration, timeSec)).toFixed(2));
  if (point === 'A') {
    const nextEnd =
      current.endSec !== null && current.endSec > clamped + 0.25 ? current.endSec : null;
    return { startSec: clamped, endSec: nextEnd };
  }
  if (current.startSec !== null && clamped <= current.startSec + 0.25) {
    return {
      startSec: Math.max(0, Number((clamped - 0.5).toFixed(2))),
      endSec: clamped,
    };
  }
  return {
    startSec: current.startSec ?? 0,
    endSec: clamped,
  };
}

export function isABLoopActive(loop: ABLoopRegion): boolean {
  return (
    loop.startSec !== null &&
    loop.endSec !== null &&
    Number.isFinite(loop.startSec) &&
    Number.isFinite(loop.endSec) &&
    loop.endSec > loop.startSec + 0.2
  );
}

// ---------------------------------------------------------------------------
// 6. Command Palette Registry Search
// ---------------------------------------------------------------------------

export interface StudioCommandItem {
  id: string;
  label: string;
  category:
    | 'AI Studio'
    | 'GPU & Safe'
    | 'Color & LUT'
    | 'Audio & Beat'
    | 'Social & Delivery'
    | 'Stage'
    | 'Lyrics'
    | 'Timeline'
    | 'Workspace'
    | 'Template'
    | 'Palette'
    | 'Preset'
    | 'Export'
    | 'Navigation';
  subCategory?: string;
  keywords?: string;
  shortcut?: string;
  isActive?: boolean;
  onSelect: () => void;
}

export interface StudioCommandFilterOptions {
  category?: 'all' | StudioCommandItem['category'];
  subCategory?: 'all' | string;
}

export function filterStudioCommands(
  items: readonly StudioCommandItem[],
  query: string,
  options?: StudioCommandFilterOptions
): StudioCommandItem[] {
  const categoryFilter = options?.category ?? 'all';
  const subCategoryFilter = options?.subCategory ?? 'all';

  let scoped =
    categoryFilter === 'all' ? [...items] : items.filter((item) => item.category === categoryFilter);

  if (subCategoryFilter !== 'all') {
    scoped = scoped.filter((item) => item.subCategory === subCategoryFilter);
  }

  const q = query.trim().toLowerCase();
  if (!q) return scoped;
  const tokens = q.split(/\s+/).filter(Boolean);
  return scoped.filter((item) => {
    const haystack =
      `${item.label} ${item.category} ${item.subCategory ?? ''} ${item.keywords ?? ''}`.toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}

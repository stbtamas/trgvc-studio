/**
 * TRGVC Studio — Resumable `.trgvc` Desktop/Web Project Serializer,
 * Missing-Media Relink Matcher, and Background GPU Proxy Auto-Threshold Logic.
 */

import type {
  VideoClipItem,
  VideoColorGradeSettings,
  VideoEditorExportOptions,
  VideoTitleOverlaySettings,
  VideoTransformSettings,
} from './videoEditorPro200';
import type {
  VideoAudioMixerSettings,
  VideoChromaKeySettings,
  VideoFrameMaskSettings,
  VideoMotionKeyframeState,
} from './videoProTools';
import type {
  AudioTrackClip,
  BrollOverlayClip,
  TimelineMarker,
  TimelineTrackState,
} from './videoTimelinePro';

export const TRGVC_PROJECT_SCHEMA_VERSION = 1 as const;
export const TRGVC_PROJECT_EXTENSION = '.trgvc' as const;

export interface TrgvcProjectMediaManifestItem {
  fileIndex: number;
  name: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  codecLabel: string;
  localFilePath: string | null;
}

export interface TrgvcProjectDocument {
  schemaVersion: typeof TRGVC_PROJECT_SCHEMA_VERSION;
  app: 'TRGVC Studio';
  savedAtIso: string;
  sequenceName: string;
  clips: VideoClipItem[];
  mediaManifest: TrgvcProjectMediaManifestItem[];
  tracks: TimelineTrackState[];
  brollClips: BrollOverlayClip[];
  audioClips: AudioTrackClip[];
  markers: TimelineMarker[];
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  titleOverlay: VideoTitleOverlaySettings;
  motionKeyframes: VideoMotionKeyframeState;
  chromaKey: VideoChromaKeySettings;
  frameMask: VideoFrameMaskSettings;
  audioMixer: VideoAudioMixerSettings;
  exportOptions: VideoEditorExportOptions;
}

export interface MissingProjectMediaEntry {
  fileIndex: number;
  name: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  localFilePath: string | null;
  referencedClipCount: number;
}

export interface RelinkCandidateFile {
  name: string;
  size: number;
}

export function serializeTrgvcProject(
  payload: Omit<TrgvcProjectDocument, 'schemaVersion' | 'app' | 'savedAtIso'>
): string {
  const doc: TrgvcProjectDocument = {
    schemaVersion: TRGVC_PROJECT_SCHEMA_VERSION,
    app: 'TRGVC Studio',
    savedAtIso: new Date().toISOString(),
    ...payload,
  };
  return JSON.stringify(doc, null, 2);
}

export function parseTrgvcProject(
  rawJson: string
): { ok: true; document: TrgvcProjectDocument } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson) as Partial<TrgvcProjectDocument> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Project file is empty or malformed JSON.' };
    }
    if (parsed.app !== 'TRGVC Studio' || typeof parsed.schemaVersion !== 'number') {
      return { ok: false, error: 'Not a recognized TRGVC Studio (.trgvc) project file.' };
    }
    if (!Array.isArray(parsed.clips) || !Array.isArray(parsed.mediaManifest)) {
      return { ok: false, error: 'Project file is missing timeline clips or media manifest.' };
    }
    return {
      ok: true,
      document: {
        schemaVersion: TRGVC_PROJECT_SCHEMA_VERSION,
        app: 'TRGVC Studio',
        savedAtIso: typeof parsed.savedAtIso === 'string' ? parsed.savedAtIso : new Date().toISOString(),
        sequenceName: typeof parsed.sequenceName === 'string' && parsed.sequenceName.trim()
          ? parsed.sequenceName.trim()
          : 'Sequence 01',
        clips: parsed.clips,
        mediaManifest: parsed.mediaManifest,
        tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
        brollClips: Array.isArray(parsed.brollClips) ? parsed.brollClips : [],
        audioClips: Array.isArray(parsed.audioClips) ? parsed.audioClips : [],
        markers: Array.isArray(parsed.markers) ? parsed.markers : [],
        grade: parsed.grade as VideoColorGradeSettings,
        transform: parsed.transform as VideoTransformSettings,
        titleOverlay: parsed.titleOverlay as VideoTitleOverlaySettings,
        motionKeyframes: parsed.motionKeyframes as VideoMotionKeyframeState,
        chromaKey: parsed.chromaKey as VideoChromaKeySettings,
        frameMask: parsed.frameMask as VideoFrameMaskSettings,
        audioMixer: parsed.audioMixer as VideoAudioMixerSettings,
        exportOptions: parsed.exportOptions as VideoEditorExportOptions,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Could not read .trgvc file: ${err.message}` : 'Invalid project file.',
    };
  }
}

/**
 * Identifies manifest entries referenced by uploaded clips that do not currently
 * have a live local media handle or blob URL loaded in memory.
 */
export function findMissingProjectMedia(
  doc: TrgvcProjectDocument,
  linkedFileIndices: ReadonlySet<number>
): MissingProjectMediaEntry[] {
  const countsByIndex = new Map<number, number>();
  for (const clip of doc.clips) {
    if (clip.sourceKind !== 'upload') continue;
    countsByIndex.set(clip.fileIndex, (countsByIndex.get(clip.fileIndex) ?? 0) + 1);
  }

  const missing: MissingProjectMediaEntry[] = [];
  for (const item of doc.mediaManifest) {
    if (linkedFileIndices.has(item.fileIndex)) continue;
    const refCount = countsByIndex.get(item.fileIndex) ?? 0;
    missing.push({
      fileIndex: item.fileIndex,
      name: item.name,
      sizeBytes: item.sizeBytes,
      durationSec: item.durationSec,
      width: item.width,
      height: item.height,
      localFilePath: item.localFilePath,
      referencedClipCount: refCount,
    });
  }
  return missing;
}

function normalizeFilenameBase(name: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * Matches user-selected local files against missing `.trgvc` media entries:
 * 1) Exact case-insensitive filename match
 * 2) Normalized basename match (handles re-exported extensions)
 * 3) Exact non-zero file byte-size fallback
 */
export function matchRelinkedFilesToMissingMedia<T extends RelinkCandidateFile>(
  missing: readonly MissingProjectMediaEntry[],
  candidates: readonly T[]
): Map<number, T> {
  const matched = new Map<number, T>();
  const usedIndices = new Set<number>();

  // Pass 1: exact lowercase filename
  for (const entry of missing) {
    const targetLower = entry.name.trim().toLowerCase();
    const idx = candidates.findIndex(
      (c, i) => !usedIndices.has(i) && c.name.trim().toLowerCase() === targetLower
    );
    if (idx >= 0) {
      matched.set(entry.fileIndex, candidates[idx]);
      usedIndices.add(idx);
    }
  }

  // Pass 2: normalized basename
  for (const entry of missing) {
    if (matched.has(entry.fileIndex)) continue;
    const targetBase = normalizeFilenameBase(entry.name);
    if (!targetBase) continue;
    const idx = candidates.findIndex(
      (c, i) => !usedIndices.has(i) && normalizeFilenameBase(c.name) === targetBase
    );
    if (idx >= 0) {
      matched.set(entry.fileIndex, candidates[idx]);
      usedIndices.add(idx);
    }
  }

  // Pass 3: exact byte size (> 0)
  for (const entry of missing) {
    if (matched.has(entry.fileIndex) || entry.sizeBytes <= 0) continue;
    const idx = candidates.findIndex(
      (c, i) => !usedIndices.has(i) && c.size > 0 && c.size === entry.sizeBytes
    );
    if (idx >= 0) {
      matched.set(entry.fileIndex, candidates[idx]);
      usedIndices.add(idx);
    }
  }

  return matched;
}

/**
 * Decides whether a newly imported video clip qualifies for automatic
 * background GPU 720p H.264 editing proxy generation when the user enables
 * Background Auto-Proxy in the Media Bin.
 */
export function shouldAutoBuildGpuProxy(
  meta: {
    sizeBytes: number;
    width: number;
    height: number;
    codecLabel: string;
  },
  autoProxyEnabled: boolean
): { shouldBuild: boolean; reason: string } {
  if (!autoProxyEnabled) {
    return { shouldBuild: false, reason: 'Background auto-proxy is disabled' };
  }
  const codec = (meta.codecLabel || '').toLowerCase();
  if (/hevc|h\.?265|prores|raw|braw|r3d|dnxh|av1|mkv|mxf/i.test(codec)) {
    return { shouldBuild: true, reason: `Heavy cinema codec (${meta.codecLabel})` };
  }
  if (Math.max(meta.width || 0, meta.height || 0) >= 2560) {
    return { shouldBuild: true, reason: `High-resolution ${meta.width}×${meta.height} footage` };
  }
  if ((meta.sizeBytes || 0) >= 120 * 1024 * 1024) {
    return { shouldBuild: true, reason: 'Large source file (≥ 120 MB)' };
  }
  return { shouldBuild: false, reason: 'Already lightweight for smooth direct playback' };
}

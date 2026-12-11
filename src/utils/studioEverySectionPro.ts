import type { AlbumTrackItem } from './albumBatchEngine';
import type { PhotoDevelopSettings } from './photoEditorEngine';
import type { TimelineMarker } from './videoTimelinePro';
import type {
  AspectRatioId,
  AudioMasterConfig,
  ExportAudioFormatId,
  ExportFps,
  ExportResolutionId,
  ExportStreamMode,
} from '../types';

// ---------------------------------------------------------------------------
// 1. AUDIO ALBUM CREATOR — BATCH METADATA TRANSFORM UTILITIES
// ---------------------------------------------------------------------------

const TITLE_CASE_MINOR_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'from',
  'in',
  'into',
  'nor',
  'of',
  'off',
  'on',
  'onto',
  'or',
  'out',
  'over',
  'per',
  'so',
  'the',
  'to',
  'up',
  'via',
  'with',
  'yet',
]);

const PRESERVED_ACRONYMS = new Set([
  'DJ',
  'EP',
  'LP',
  'VIP',
  'UK',
  'US',
  'USA',
  'NYC',
  'LA',
  'II',
  'III',
  'IV',
  'VI',
  'VII',
  'VIII',
  'IX',
  'XI',
  'BPM',
  'FM',
  'AM',
  'HD',
  '4K',
  'AI',
  'R&B',
  'EDM',
  'FX',
]);

/**
 * Formats a song title using music-publishing Title Case rules:
 * - Always capitalizes first and last words.
 * - Keeps minor conjunctions/prepositions lowercase in the middle.
 * - Preserves known acronyms (VIP, DJ, II, III, EP) and parenthetical "(feat. ...)".
 */
export function toSmartTitleCase(input: string): string {
  const trimmed = input.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';

  const tokens = trimmed.split(' ');
  return tokens
    .map((token, idx) => {
      const match = token.match(/^([("'[\u201c\u2018]*)(.*?)([)"'\].,!?;:\u201d\u2019]*)$/);
      if (!match) return token;
      const [, prefix, core, suffix] = match;
      if (!core) return token;

      const lower = core.toLowerCase();
      const upper = core.toUpperCase();

      if (lower === 'feat.' || lower === 'feat' || lower === 'ft.' || lower === 'ft') {
        return `${prefix}${lower}${suffix}`;
      }
      if (PRESERVED_ACRONYMS.has(upper)) {
        return `${prefix}${upper}${suffix}`;
      }

      const isEdge = idx === 0 || idx === tokens.length - 1;
      const startsParen = prefix.includes('(') || prefix.includes('[');

      if (!isEdge && !startsParen && TITLE_CASE_MINOR_WORDS.has(lower)) {
        return `${prefix}${lower}${suffix}`;
      }

      // Handle hyphenated words like "lo-fi" -> "Lo-Fi"
      const casedCore = core
        .split('-')
        .map((part) => {
          if (!part) return part;
          const partUpper = part.toUpperCase();
          if (PRESERVED_ACRONYMS.has(partUpper)) return partUpper;
          return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
        })
        .join('-');

      return `${prefix}${casedCore}${suffix}`;
    })
    .join(' ');
}

export function applyTitleCaseToAlbumTracks(tracks: AlbumTrackItem[]): {
  tracks: AlbumTrackItem[];
  updatedCount: number;
} {
  let updatedCount = 0;
  const next = tracks.map((track) => {
    const formatted = toSmartTitleCase(track.metadata.title);
    if (!formatted || formatted === track.metadata.title) return track;
    updatedCount += 1;
    return {
      ...track,
      metadata: {
        ...track.metadata,
        title: formatted,
      },
    };
  });
  return { tracks: next, updatedCount };
}

export function findAndReplaceInAlbumTitles(
  tracks: AlbumTrackItem[],
  findText: string,
  replaceText: string,
  caseSensitive = false
): { tracks: AlbumTrackItem[]; updatedCount: number } {
  const needle = findText.trim();
  if (!needle) return { tracks, updatedCount: 0 };

  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
  let updatedCount = 0;

  const next = tracks.map((track) => {
    const replaced = track.metadata.title
      .replace(regex, replaceText)
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (replaced === track.metadata.title || !replaced) return track;
    updatedCount += 1;
    return {
      ...track,
      metadata: {
        ...track.metadata,
        title: replaced,
      },
    };
  });

  return { tracks: next, updatedCount };
}

/**
 * Parses "Artist - Song Title" (or em/en-dash variants) in track titles into
 * separate `metadata.artist` and `metadata.title` fields.
 */
export function splitArtistAndTitleFromAlbumTracks(tracks: AlbumTrackItem[]): {
  tracks: AlbumTrackItem[];
  updatedCount: number;
} {
  let updatedCount = 0;
  const next = tracks.map((track) => {
    const match = track.metadata.title.match(/^\s*([^-\u2013\u2014]+?)\s+[-\u2013\u2014]\s+(.+?)\s*$/);
    if (!match) return track;
    const parsedArtist = match[1].trim();
    const parsedTitle = match[2].trim();
    if (!parsedArtist || !parsedTitle) return track;
    updatedCount += 1;
    return {
      ...track,
      metadata: {
        ...track.metadata,
        artist: parsedArtist,
        title: parsedTitle,
      },
    };
  });

  return { tracks: next, updatedCount };
}

// ---------------------------------------------------------------------------
// 2. AUDIO MASTERING — HEADROOM & LOUDNESS DIAGNOSTICS ENGINE
// ---------------------------------------------------------------------------

export type MasteringDiagnosticSeverity = 'optimal' | 'caution' | 'attention';

export interface MasteringDiagnosticItem {
  id: string;
  label: string;
  value: string;
  severity: MasteringDiagnosticSeverity;
  detail: string;
}

export interface MasteringDiagnosticSummary {
  overallStatus: MasteringDiagnosticSeverity;
  overallLabel: string;
  targetProfileLabel: string;
  estimatedHeadroomDb: number;
  items: MasteringDiagnosticItem[];
}

export function computeMasteringDiagnostics(
  audioMaster: AudioMasterConfig,
  durationSec: number
): MasteringDiagnosticSummary {
  const eqBoostSum =
    Math.max(0, audioMaster.bassDb) +
    Math.max(0, audioMaster.midDb) +
    Math.max(0, audioMaster.trebleDb);

  const lufs = audioMaster.loudnessTargetLufs ?? -14;
  const ceilingDb = audioMaster.truePeakCeilingDb ?? -1.0;
  const hasDynamicsCeiling =
    audioMaster.compressor !== 'off' || audioMaster.normalizePeak;

  const targetProfileLabel =
    lufs <= -15.5
      ? 'Broadcast / Spoken (-16 LUFS)'
      : lufs <= -13
        ? 'Streaming Standard (-14 LUFS)'
        : lufs <= -10.5
          ? 'Pop / Commercial (-11 LUFS)'
          : 'Club / High Energy (-9 LUFS)';

  const estimatedHeadroomDb = Number(
    Math.max(
      0.1,
      Math.min(
        6.0,
        (hasDynamicsCeiling ? Math.abs(ceilingDb) : 2.2) -
          Math.max(0, audioMaster.volumeDb) * 0.25 -
          eqBoostSum * 0.08
      )
    ).toFixed(1)
  );

  const eqSeverity: MasteringDiagnosticSeverity =
    eqBoostSum > 10 ? 'attention' : eqBoostSum > 6 ? 'caution' : 'optimal';
  const eqItem: MasteringDiagnosticItem = {
    id: 'eq-balance',
    label: 'EQ Headroom',
    value: eqBoostSum === 0 ? 'Flat 0.0 dB' : `+${eqBoostSum.toFixed(1)} dB boost`,
    severity: eqSeverity,
    detail:
      eqSeverity === 'attention'
        ? 'Heavy additive EQ boosts may trigger limiter pumping; prefer subtractive cuts.'
        : eqSeverity === 'caution'
          ? 'Moderate tonal boost applied; monitor peaks during loud chorus passages.'
          : 'Clean tonal curve with ample internal headroom.',
  };

  const ceilingSeverity: MasteringDiagnosticSeverity =
    !hasDynamicsCeiling && (audioMaster.volumeDb > 1.5 || eqBoostSum > 4)
      ? 'attention'
      : hasDynamicsCeiling && ceilingDb <= -0.8
        ? 'optimal'
        : 'caution';
  const ceilingItem: MasteringDiagnosticItem = {
    id: 'peak-ceiling',
    label: 'True-Peak Safety',
    value: hasDynamicsCeiling
      ? `Ceiling ${ceilingDb.toFixed(1)} dBTP`
      : `Unprotected (${estimatedHeadroomDb} dB)`,
    severity: ceilingSeverity,
    detail:
      ceilingSeverity === 'attention'
        ? 'Gain/EQ boosts without dynamics limiting risk digital clipping on export.'
        : hasDynamicsCeiling
          ? 'True-peak ceiling protects against inter-sample overs on lossy codecs.'
          : 'Enable Limiter or Peak Normalization before final streaming delivery.',
  };

  const widthPct = Math.round(audioMaster.stereoWidthPct ?? 100);
  const stereoSeverity: MasteringDiagnosticSeverity =
    widthPct > 145 ? 'caution' : 'optimal';
  const stereoItem: MasteringDiagnosticItem = {
    id: 'stereo-phase',
    label: 'Mono Compatibility',
    value: `${widthPct}% width`,
    severity: stereoSeverity,
    detail:
      stereoSeverity === 'caution'
        ? 'Wide stereo spread (>145%) can thin out bass on phone or club mono systems.'
        : 'Balanced stereo image translates cleanly to headphones and mono speakers.',
  };

  const loudnessSeverity: MasteringDiagnosticSeverity =
    audioMaster.normalizePeak ? 'optimal' : 'caution';
  const loudnessItem: MasteringDiagnosticItem = {
    id: 'loudness-target',
    label: 'Loudness Target',
    value: audioMaster.normalizePeak ? `${lufs} LUFS Auto` : 'Manual Gain',
    severity: loudnessSeverity,
    detail:
      durationSec > 0 && durationSec < 15
        ? 'Short clip (<15s): verify integrated loudness against full-length reference.'
        : audioMaster.normalizePeak
          ? `Export normalizes cleanly to ${targetProfileLabel}.`
          : 'Enable Loudness Normalization for consistent platform playback volume.',
  };

  const items = [eqItem, ceilingItem, stereoItem, loudnessItem];
  const hasAttention = items.some((i) => i.severity === 'attention');
  const hasCaution = items.some((i) => i.severity === 'caution');

  const overallStatus: MasteringDiagnosticSeverity = hasAttention
    ? 'attention'
    : hasCaution
      ? 'caution'
      : 'optimal';

  const overallLabel =
    overallStatus === 'optimal'
      ? 'Release Ready'
      : overallStatus === 'caution'
        ? 'Review Advisory'
        : 'Headroom Warning';

  return {
    overallStatus,
    overallLabel,
    targetProfileLabel,
    estimatedHeadroomDb,
    items,
  };
}

// ---------------------------------------------------------------------------
// 3. PHOTO DARKROOM — SPLIT-TONE COLOR HARMONIES & DELIVERY SIZES
// ---------------------------------------------------------------------------

export interface PhotoSplitTonePreset {
  id: string;
  name: string;
  subtitle: string;
  shadowSwatch: string;
  highlightSwatch: string;
  patch: Partial<PhotoDevelopSettings>;
}

export const PHOTO_SPLIT_TONE_PRESETS: readonly PhotoSplitTonePreset[] = [
  {
    id: 'teal-orange-cinema',
    name: 'Teal & Orange',
    subtitle: 'Classic cinema contrast',
    shadowSwatch: '#114b5f',
    highlightSwatch: '#e8985e',
    patch: {
      bwMode: false,
      shadowTintHex: '#114b5f',
      shadowTintAmount: 36,
      highlightTintHex: '#e8985e',
      highlightTintAmount: 30,
      contrast: 16,
      vibrance: 14,
      toneCurve: 's-curve',
    },
  },
  {
    id: 'amber-slate-warm',
    name: 'Amber & Slate',
    subtitle: 'Golden dusk highlights',
    shadowSwatch: '#273449',
    highlightSwatch: '#f2b866',
    patch: {
      bwMode: false,
      shadowTintHex: '#273449',
      shadowTintAmount: 32,
      highlightTintHex: '#f2b866',
      highlightTintAmount: 34,
      temperature: 14,
      contrast: 10,
      toneCurve: 'cinema-rolloff',
    },
  },
  {
    id: 'emerald-rose-editorial',
    name: 'Emerald & Rose',
    subtitle: 'Editorial studio grade',
    shadowSwatch: '#14453d',
    highlightSwatch: '#e396a4',
    patch: {
      bwMode: false,
      shadowTintHex: '#14453d',
      shadowTintAmount: 30,
      highlightTintHex: '#e396a4',
      highlightTintAmount: 24,
      tint: 6,
      vibrance: 10,
      toneCurve: 'matte-film',
    },
  },
  {
    id: 'nordic-ice-steel',
    name: 'Nordic Ice',
    subtitle: 'Crisp winter cool tone',
    shadowSwatch: '#182b45',
    highlightSwatch: '#a9d6e5',
    patch: {
      bwMode: false,
      shadowTintHex: '#182b45',
      shadowTintAmount: 34,
      highlightTintHex: '#a9d6e5',
      highlightTintAmount: 26,
      temperature: -18,
      saturation: -10,
      clarity: 14,
      toneCurve: 'cinema-rolloff',
    },
  },
  {
    id: 'desert-gold-indigo',
    name: 'Gold & Indigo',
    subtitle: 'Warm sand, deep dusk',
    shadowSwatch: '#262452',
    highlightSwatch: '#e8c06f',
    patch: {
      bwMode: false,
      shadowTintHex: '#262452',
      shadowTintAmount: 36,
      highlightTintHex: '#e8c06f',
      highlightTintAmount: 32,
      temperature: 12,
      contrast: 14,
      toneCurve: 's-curve',
    },
  },
  {
    id: 'midnight-violet-cyan',
    name: 'Violet & Cyan',
    subtitle: 'Nocturnal neon mood',
    shadowSwatch: '#311b52',
    highlightSwatch: '#62d2e8',
    patch: {
      bwMode: false,
      shadowTintHex: '#311b52',
      shadowTintAmount: 38,
      highlightTintHex: '#62d2e8',
      highlightTintAmount: 26,
      contrast: 18,
      vibrance: 18,
      toneCurve: 'low-key',
    },
  },
  {
    id: 'archival-sepia-print',
    name: 'Archival Sepia',
    subtitle: 'Warm darkroom silver print',
    shadowSwatch: '#3b2b20',
    highlightSwatch: '#e8d3b3',
    patch: {
      bwMode: false,
      shadowTintHex: '#3b2b20',
      shadowTintAmount: 42,
      highlightTintHex: '#e8d3b3',
      highlightTintAmount: 34,
      saturation: -58,
      contrast: 12,
      toneCurve: 'matte-film',
    },
  },
  {
    id: 'neutral-color-reset',
    name: 'Neutral Reset',
    subtitle: 'Clear split-tone tint',
    shadowSwatch: '#475569',
    highlightSwatch: '#cbd5e1',
    patch: {
      shadowTintHex: '#1e3a5f',
      shadowTintAmount: 0,
      highlightTintHex: '#f5c28b',
      highlightTintAmount: 0,
      temperature: 0,
      tint: 0,
      channelRed: 0,
      channelGreen: 0,
      channelBlue: 0,
      toneCurve: 'linear',
    },
  },
] as const;

export interface PhotoDeliverySizePreset {
  id: string;
  label: string;
  category: 'Music' | 'Web' | 'Social' | 'Print';
  width: number;
  height: number;
  note: string;
}

export const PHOTO_DELIVERY_SIZE_PRESETS: readonly PhotoDeliverySizePreset[] = [
  {
    id: 'album-cover-3000',
    label: 'Album Cover Master',
    category: 'Music',
    width: 3000,
    height: 3000,
    note: '1:1 Distributor Spec',
  },
  {
    id: 'uhd-4k-16x9',
    label: '4K Landscape Backdrop',
    category: 'Web',
    width: 3840,
    height: 2160,
    note: '16:9 Ultra HD',
  },
  {
    id: 'hd-thumbnail-16x9',
    label: 'HD Video Thumbnail',
    category: 'Web',
    width: 1920,
    height: 1080,
    note: '16:9 Full HD',
  },
  {
    id: 'social-portrait-4x5',
    label: 'Portrait Feed Post',
    category: 'Social',
    width: 1080,
    height: 1350,
    note: '4:5 Vertical',
  },
  {
    id: 'social-square-1x1',
    label: 'Square Promo Tile',
    category: 'Social',
    width: 1080,
    height: 1080,
    note: '1:1 Square',
  },
  {
    id: 'print-a4-300dpi',
    label: 'A4 Poster (300 DPI)',
    category: 'Print',
    width: 2480,
    height: 3508,
    note: '210 × 297 mm',
  },
] as const;

// ---------------------------------------------------------------------------
// 4. VIDEO STUDIO — AUTO-CHAPTER MARKERS & TIMESTAMP EXPORTER
// ---------------------------------------------------------------------------

const CHAPTER_MARKER_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

export function generateAutoChapterMarkers(
  totalDurationSec: number,
  intervalSec: number,
  existingMarkers: TimelineMarker[] = []
): TimelineMarker[] {
  const safeDuration = Math.max(0, totalDurationSec);
  const safeInterval = Math.max(5, Math.min(300, Math.round(intervalSec)));
  if (safeDuration < 1) return [...existingMarkers];

  const merged: TimelineMarker[] = [...existingMarkers];
  let chapterIndex = 1;

  for (let t = 0; t < safeDuration - 0.5; t += safeInterval) {
    const roundedTime = Number(t.toFixed(2));
    const alreadyNear = merged.some((m) => Math.abs(m.timeSec - roundedTime) < 1.0);
    if (!alreadyNear) {
      merged.push({
        id: `auto-ch-${chapterIndex}-${Math.round(roundedTime * 100)}`,
        timeSec: roundedTime,
        label: `Chapter ${String(chapterIndex).padStart(2, '0')}`,
        color: CHAPTER_MARKER_COLORS[(chapterIndex - 1) % CHAPTER_MARKER_COLORS.length],
      });
    }
    chapterIndex += 1;
    if (chapterIndex > 40) break;
  }

  return merged.sort((a, b) => a.timeSec - b.timeSec);
}

export function buildChapterTimestampList(markers: TimelineMarker[]): string {
  if (markers.length === 0) return '';
  const sorted = [...markers].sort((a, b) => a.timeSec - b.timeSec);
  return sorted
    .map((m) => {
      const totalSec = Math.max(0, Math.floor(m.timeSec));
      const hrs = Math.floor(totalSec / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      const tc =
        hrs > 0
          ? `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
          : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      return `${tc} ${m.label || 'Chapter'}`;
    })
    .join('\n');
}

// ---------------------------------------------------------------------------
// 5. UNIFIED EXPORT STUDIO — DELIVERY SPEC PROFILES & COMPLIANCE VALIDATOR
// ---------------------------------------------------------------------------

export type ExportDeliveryProfileId =
  | 'cinema-4k'
  | 'vertical-short'
  | 'web-hd-60'
  | 'square-promo'
  | 'lossless-audio';

export interface ExportDeliveryProfile {
  id: ExportDeliveryProfileId;
  label: string;
  specSummary: string;
  streamMode: ExportStreamMode;
  resolution?: ExportResolutionId;
  aspectRatio?: AspectRatioId;
  fps?: ExportFps;
  audioFormat?: ExportAudioFormatId;
}

export const EXPORT_DELIVERY_SPEC_PROFILES: readonly ExportDeliveryProfile[] = [
  {
    id: 'cinema-4k',
    label: '4K Widescreen Master',
    specSummary: '16:9 · 4K · 60 FPS',
    streamMode: 'both',
    resolution: '4k',
    aspectRatio: '16:9',
    fps: 60,
  },
  {
    id: 'vertical-short',
    label: 'Vertical Short-Form',
    specSummary: '9:16 · 1080p · 60 FPS',
    streamMode: 'both',
    resolution: 'fhd',
    aspectRatio: '9:16',
    fps: 60,
  },
  {
    id: 'web-hd-60',
    label: 'HD Web Standard',
    specSummary: '16:9 · 1080p · 60 FPS',
    streamMode: 'both',
    resolution: 'fhd',
    aspectRatio: '16:9',
    fps: 60,
  },
  {
    id: 'square-promo',
    label: 'Square Feed Release',
    specSummary: '1:1 · 1080p · 30 FPS',
    streamMode: 'both',
    resolution: 'fhd',
    aspectRatio: '1:1',
    fps: 30,
  },
  {
    id: 'lossless-audio',
    label: 'Lossless Studio Master',
    specSummary: 'Audio Only · WAV 24-bit',
    streamMode: 'audio-only',
    audioFormat: 'wav',
  },
] as const;

export interface ExportCurrentSpec {
  isAudioOnly: boolean;
  resolution: ExportResolutionId;
  aspectRatio: AspectRatioId;
  fps: ExportFps;
  audioFormat: string;
}

export interface ExportComplianceCheck {
  field: string;
  matches: boolean;
  currentValue: string;
  expectedValue: string;
}

export interface ExportComplianceResult {
  profile: ExportDeliveryProfile;
  isFullyCompliant: boolean;
  matchCount: number;
  totalChecks: number;
  checks: ExportComplianceCheck[];
}

export function evaluateExportCompliance(
  current: ExportCurrentSpec,
  profileId: ExportDeliveryProfileId
): ExportComplianceResult {
  const profile =
    EXPORT_DELIVERY_SPEC_PROFILES.find((p) => p.id === profileId) ??
    EXPORT_DELIVERY_SPEC_PROFILES[0];

  const checks: ExportComplianceCheck[] = [];

  const expectedAudioOnly = profile.streamMode === 'audio-only';
  checks.push({
    field: 'Mode',
    matches: current.isAudioOnly === expectedAudioOnly,
    currentValue: current.isAudioOnly ? 'Audio Master' : 'Video + Audio',
    expectedValue: expectedAudioOnly ? 'Audio Master' : 'Video + Audio',
  });

  if (expectedAudioOnly) {
    const targetFmt = (profile.audioFormat ?? 'wav').toUpperCase();
    const curFmt = current.audioFormat.toUpperCase();
    checks.push({
      field: 'Codec',
      matches: curFmt === targetFmt || curFmt === 'FLAC',
      currentValue: curFmt,
      expectedValue: `${targetFmt} / FLAC`,
    });
  } else {
    if (profile.aspectRatio) {
      checks.push({
        field: 'Aspect',
        matches: current.aspectRatio === profile.aspectRatio,
        currentValue: current.aspectRatio,
        expectedValue: profile.aspectRatio,
      });
    }
    if (profile.resolution) {
      checks.push({
        field: 'Resolution',
        matches: current.resolution === profile.resolution,
        currentValue: current.resolution.toUpperCase(),
        expectedValue: profile.resolution.toUpperCase(),
      });
    }
    if (profile.fps) {
      checks.push({
        field: 'Frame Rate',
        matches: current.fps === profile.fps,
        currentValue: `${current.fps} FPS`,
        expectedValue: `${profile.fps} FPS`,
      });
    }
  }

  const matchCount = checks.filter((c) => c.matches).length;
  return {
    profile,
    isFullyCompliant: matchCount === checks.length,
    matchCount,
    totalChecks: checks.length,
    checks,
  };
}

// ---------------------------------------------------------------------------
// 6. AI CREATIVE LAB — CURATED STYLE ENHANCER MODIFIERS
// ---------------------------------------------------------------------------

export type AiPromptCategory = 'music' | 'image' | 'video';

export interface AiStyleModifier {
  id: string;
  label: string;
  addition: string;
}

export const AI_STYLE_MODIFIERS: Record<AiPromptCategory, readonly AiStyleModifier[]> = {
  music: [
    {
      id: 'analog-warmth',
      label: 'Analog Tape Warmth',
      addition: 'warm analog tape saturation, vintage tube compression, rich low-mid harmonics',
    },
    {
      id: 'wide-cinematic',
      label: 'Wide Cinematic Mix',
      addition: 'wide stereo soundstage, lush orchestral swells, dramatic dynamic build',
    },
    {
      id: 'club-punch',
      label: 'Tight Club Punch',
      addition: 'tight sub-bass, crisp transient drums, sidechain groove, club-ready master clarity',
    },
    {
      id: 'intimate-acoustic',
      label: 'Intimate Studio Room',
      addition: 'close-miked acoustic timbre, natural wood room ambience, expressive dynamics',
    },
  ],
  image: [
    {
      id: 'editorial-35mm',
      label: '35mm Editorial Film',
      addition: 'shot on 35mm medium format film, natural directional studio lighting, subtle fine grain',
    },
    {
      id: 'minimal-cover',
      label: 'Minimal Album Art',
      addition: 'clean minimalist album cover composition, balanced negative space, gallery-grade typography-free framing',
    },
    {
      id: 'architectural-drama',
      label: 'Dramatic Rim Light',
      addition: 'sculpted rim lighting, crisp architectural geometry, deep tonal shadows, ultra-sharp detail',
    },
    {
      id: 'painterly-atmos',
      label: 'Atmospheric Depth',
      addition: 'volumetric atmospheric haze, cohesive muted color harmony, museum print quality',
    },
  ],
  video: [
    {
      id: 'slow-dolly',
      label: 'Smooth Dolly Push',
      addition: 'slow stabilized cinema dolly-in camera movement, shallow depth of field, 24fps motion cadence',
    },
    {
      id: 'golden-hour',
      label: 'Golden Hour Grade',
      addition: 'golden hour natural backlight, soft lens roll-off, rich warm-to-cool color contrast',
    },
    {
      id: 'drone-reveal',
      label: 'Aerial Crane Reveal',
      addition: 'steady sweeping aerial crane reveal, crisp foreground parallax, natural motion blur',
    },
    {
      id: 'macro-texture',
      label: 'Macro Detail Motion',
      addition: 'macro close-up framing, subtle organic subject motion, tactile lighting reflections',
    },
  ],
};

export function enhanceStudioPrompt(
  basePrompt: string,
  modifierId: string,
  category: AiPromptCategory
): string {
  const list = AI_STYLE_MODIFIERS[category] ?? [];
  const mod = list.find((item) => item.id === modifierId);
  if (!mod) return basePrompt;

  const trimmed = basePrompt.trim();
  if (!trimmed) {
    return mod.addition.charAt(0).toUpperCase() + mod.addition.slice(1);
  }
  if (trimmed.toLowerCase().includes(mod.addition.toLowerCase())) {
    return trimmed;
  }

  const separator = /[.,;!?]$/.test(trimmed) ? ' ' : ', ';
  return `${trimmed}${separator}${mod.addition}`;
}

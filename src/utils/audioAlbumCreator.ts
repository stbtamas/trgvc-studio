/**
 * TRGVC Studio — Audio Album Creator & Deep Metadata Scrubber Engine
 * Pure TypeScript module (zero DOM/React dependencies) for:
 * - Inspecting embedded metadata tags (RIFF LIST/INFO, ID3v2 frames, and server ffprobe tags)
 * - Classifying AI-generator history, software/encoder stamps, and hidden tags
 * - Building transparent Before -> After metadata scrub previews
 * - Cleaning filenames & track metadata, generating sequential ISO 3901 ISRCs, and multi-track CSV catalogs
 * - Generating realistic multi-track demo stereo WAV files with embedded dirty AI/software tags for instant testing
 */

import {
  formatIsrcCode,
  generateDraftIsrc,
  validateIsrc,
} from './audioReleaseMetadata';
import {
  sanitizeMetadataValue,
  type AlbumMetadata,
  type AlbumTrackItem,
  type TrackMetadata,
} from './albumBatchEngine';

export interface RawFileTagEntry {
  scope: 'format' | 'stream';
  key: string;
  value: string;
}

export type TagAuditClassification = 'ai-history' | 'software-encoder' | 'standard';

export interface AuditedTagEntry extends RawFileTagEntry {
  classification: TagAuditClassification;
  reason: string;
}

export interface TrackMetadataAuditSummary {
  totalDetected: number;
  aiHistoryCount: number;
  softwareCount: number;
  standardCount: number;
  entries: AuditedTagEntry[];
}

export interface MetadataDiffRow {
  field: string;
  beforeValue: string | null;
  afterValue: string | null;
  action: 'removed' | 'replaced' | 'added' | 'kept';
  classification?: TagAuditClassification;
}

export interface AlbumScrubOptions {
  stripAllSourceTags: boolean;
  stripEncoderAndChapters: boolean;
  stripCoverArtExif: boolean;
  stripFilenameAiSuffixes: boolean;
}

export const DEFAULT_ALBUM_SCRUB_OPTIONS: AlbumScrubOptions = {
  stripAllSourceTags: true,
  stripEncoderAndChapters: true,
  stripCoverArtExif: true,
  stripFilenameAiSuffixes: true,
};

export interface AlbumCreatorExtendedFields {
  featuredArtists: string;
  lyricist: string;
  producer: string;
  language: string;
  explicitAdvisory: 'not-explicit' | 'clean' | 'explicit';
  upc: string;
  catalogNumber: string;
  pLine: string;
}

export const DEFAULT_TRACK_EXTENDED_FIELDS: AlbumCreatorExtendedFields = {
  featuredArtists: '',
  lyricist: '',
  producer: '',
  language: 'English',
  explicitAdvisory: 'not-explicit',
  upc: '',
  catalogNumber: '',
  pLine: '',
};

const AI_HISTORY_KEY_PATTERNS = [
  /prompt/i,
  /model/i,
  /generator/i,
  /ai[_\-\s]?(gen|music|audio|model|engine|tag|id|seed|version|meta|tool|track)/i,
  /synth(esis|etic|id)?[_\-\s]?(id|engine|seed|audio)?/i,
  /watermark/i,
  /generation[_\-\s]?(id|time|date|params|info)/i,
  /seed/i,
  /uuid/i,
  /guid/i,
  /session[_\-\s]?id/i,
  /(clip|song|task|job|request|trace)[_\-\s]?id/i,
  /workflow/i,
  /comfy/i,
  /c2pa/i,
  /jumbf/i,
  /provenance/i,
  /history/i,
  /suno/i,
  /udio/i,
  /lyria/i,
  /riffusion/i,
  /musicgen/i,
  /audiocraft/i,
  /stable[\s_-]?audio/i,
  /mubert/i,
  /boomy/i,
  /aiva/i,
  /soundraw/i,
  /loudly/i,
  /beatoven/i,
  /elevenlabs/i,
  /deepmind/i,
  /openai/i,
  /jukebox/i,
  /^txxx/i,
  /^priv/i,
  /^ufid/i,
  /^geob/i,
];

const AI_HISTORY_VALUE_PATTERNS = [
  /\b(ai[\s-]?generated|generated\s+(by|with|using)\s+ai|made\s+with\s+ai|created\s+(by|with)\s+ai|ai[\s-]?music|ai[\s-]?audio|ai[\s-]?studio\s+generator|synthetic\s+(audio|vocal|music)|neural\s*audio|diffusion\s+model|watermark[\s-]?tag|generation\s+id|synthid)\b/i,
  /\b(prompt|seed|model|uuid|clip[_\s-]?id|song[_\s-]?id|generation[_\s-]?id)\s*[:=]/i,
  /\b(suno|udio|lyria|riffusion|musicgen|stable[\s-]?audio|mubert|boomy|aiva|soundraw|beatoven|elevenlabs|audiocraft|jukebox)\b/i,
  /\b(c2pa|content\s+credentials|jumbf)\b/i,
  /https?:\/\/(www\.)?(suno|udio|riffusion|mubert|soundraw|boomy|aiva)\./i,
];

const SOFTWARE_ENCODER_KEY_PATTERNS = [
  /^encoder$/i,
  /^encoded[_\-\s]?by$/i,
  /^encoding[_\-\s]?settings$/i,
  /^tsse$/i,
  /^tenc$/i,
  /^isft$/i,
  /^software$/i,
  /^tool$/i,
  /^writing[_\-\s]?application$/i,
  /^writing[_\-\s]?library$/i,
  /^handler[_\-\s]?name$/i,
  /^vendor[_\-\s]?id$/i,
  /^major[_\-\s]?brand$/i,
  /^minor[_\-\s]?version$/i,
  /^compatible[_\-\s]?brands$/i,
  /^creation[_\-\s]?time$/i,
  /^com\.apple\./i,
  /^itun(smpb|norm|pgap)/i,
  /^replaygain/i,
  /^purl$/i,
  /^woas$/i,
  /^wpub$/i,
  /^wxxx$/i,
];

const SOFTWARE_ENCODER_VALUE_PATTERNS = [
  /\b(lavf|lavc|ffmpeg|lame\s*\d|flac\s*\d|itunes|audacity|ableton|fl\s*studio|logic\s*pro|cubase|pro\s*tools|garageband|bandlab|reaper|studio\s*one)\b/i,
];

/**
 * Classifies an individual embedded metadata tag from an audio file so users can
 * immediately spot AI generation history, software/encoder stamps, and standard tags.
 */
export function classifyRawMetadataTag(entry: RawFileTagEntry): AuditedTagEntry {
  const key = entry.key.trim();
  const value = entry.value.trim();

  for (const rx of AI_HISTORY_KEY_PATTERNS) {
    if (rx.test(key)) {
      return {
        ...entry,
        classification: 'ai-history',
        reason: 'AI / provenance / hidden custom tag',
      };
    }
  }
  for (const rx of AI_HISTORY_VALUE_PATTERNS) {
    if (rx.test(value)) {
      return {
        ...entry,
        classification: 'ai-history',
        reason: 'Contains AI generator or prompt history',
      };
    }
  }
  for (const rx of SOFTWARE_ENCODER_KEY_PATTERNS) {
    if (rx.test(key)) {
      return {
        ...entry,
        classification: 'software-encoder',
        reason: 'Encoder / software / container history stamp',
      };
    }
  }
  for (const rx of SOFTWARE_ENCODER_VALUE_PATTERNS) {
    if (rx.test(value)) {
      return {
        ...entry,
        classification: 'software-encoder',
        reason: 'Identifies source encoder or DAW software',
      };
    }
  }

  return {
    ...entry,
    classification: 'standard',
    reason: 'Existing source tag',
  };
}

/**
 * Audits all detected raw tags for a track and summarizes counts by risk category.
 */
export function auditTrackMetadataTags(rawTags: RawFileTagEntry[]): TrackMetadataAuditSummary {
  const entries = rawTags
    .filter((t) => t.key.trim().length > 0 && t.value.trim().length > 0)
    .map(classifyRawMetadataTag)
    .sort((a, b) => {
      const rank = (c: TagAuditClassification) =>
        c === 'ai-history' ? 0 : c === 'software-encoder' ? 1 : 2;
      return rank(a.classification) - rank(b.classification) || a.key.localeCompare(b.key);
    });

  let aiHistoryCount = 0;
  let softwareCount = 0;
  let standardCount = 0;
  for (const item of entries) {
    if (item.classification === 'ai-history') aiHistoryCount += 1;
    else if (item.classification === 'software-encoder') softwareCount += 1;
    else standardCount += 1;
  }

  return {
    totalDetected: entries.length,
    aiHistoryCount,
    softwareCount,
    standardCount,
    entries,
  };
}

/**
 * Cleans noisy AI-exported filenames (leading track numbers, UUID hashes, version suffixes)
 * into clean human-readable song titles.
 */
export function cleanSongTitleFromFilename(
  filename: string,
  stripAiSuffixes = true
): string {
  const base = filename.replace(/^.*[\\/]/, '');
  const dotIdx = base.lastIndexOf('.');
  let stem = dotIdx > 0 ? base.slice(0, dotIdx) : base;

  // Strip leading track index like "01 - ", "02_", "3. "
  stem = stem.replace(/^\s*\d{1,3}\s*[-._)]\s*/, '');

  if (stripAiSuffixes) {
    // Strip trailing UUID / hex hashes like "_a1b2c3d4-e5f6-..." or "-9f8e7d6c"
    stem = stem.replace(
      /[_\-\s]+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{8,16})$/i,
      ''
    );
    // Strip common AI export tags like "(v4)", "[ai]", "[suno]", "_ext", "(extended_v3)", "(remastered_ai)"
    stem = stem.replace(
      /\s*[\[(]\s*(ai|suno|udio|lyria|v\d+(\.\d+)?|ext(ended)?|gen\d*|draft\d*|remaster(ed)?[_\s-]?ai)\s*[\])]\s*$/gi,
      ''
    );
    stem = stem.replace(/[_\-\s]+(ai[_\-]?gen|suno|udio|lyria|v\d+(\.\d+)?|ext\d*)$/i, '');
  }

  stem = stem.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return stem || 'Untitled Track';
}

/**
 * Pure TypeScript reader for embedded RIFF LIST/INFO metadata chunks inside WAV files.
 * Allows instant local inspection of existing tags in the browser even before server probing.
 */
export function extractRiffInfoTagsFromWavBytes(bytes: Uint8Array): RawFileTagEntry[] {
  if (bytes.byteLength < 12) return [];
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff !== 'RIFF' || wave !== 'WAVE') return [];

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const fourCcToName: Record<string, string> = {
    INAM: 'title',
    IART: 'artist',
    IPRD: 'album',
    ICRD: 'date',
    IGNR: 'genre',
    ICOP: 'copyright',
    ICMT: 'comment',
    ISFT: 'software',
    IENG: 'engineer',
    ISRC: 'isrc',
    ITRK: 'track',
    ITCH: 'technician',
    ISRC2: 'isrc',
    ISBJ: 'subject',
    IKEY: 'keywords',
    IMED: 'medium',
    ISRF: 'source_form',
  };

  const results: RawFileTagEntry[] = [];
  let offset = 12;

  while (offset + 8 <= bytes.byteLength) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkSize = dv.getUint32(offset + 4, true);
    const bodyStart = offset + 8;
    const bodyEnd = Math.min(bytes.byteLength, bodyStart + chunkSize);

    if (chunkId === 'LIST' && bodyStart + 4 <= bodyEnd) {
      const listType = String.fromCharCode(
        bytes[bodyStart],
        bytes[bodyStart + 1],
        bytes[bodyStart + 2],
        bytes[bodyStart + 3]
      );
      if (listType === 'INFO') {
        let subOffset = bodyStart + 4;
        while (subOffset + 8 <= bodyEnd) {
          const subId = String.fromCharCode(
            bytes[subOffset],
            bytes[subOffset + 1],
            bytes[subOffset + 2],
            bytes[subOffset + 3]
          );
          const subSize = dv.getUint32(subOffset + 4, true);
          const textStart = subOffset + 8;
          const textEnd = Math.min(bodyEnd, textStart + subSize);
          const rawVal = decoder
            .decode(bytes.subarray(textStart, textEnd))
            .replace(/\0+$/g, '')
            .trim();
          if (rawVal) {
            results.push({
              scope: 'format',
              key: fourCcToName[subId] ?? subId,
              value: rawVal,
            });
          }
          subOffset = textStart + subSize + (subSize % 2);
        }
      }
    } else if (
      chunkId === 'bext' ||
      chunkId === 'iXML' ||
      chunkId === 'axml' ||
      chunkId === 'c2pa' ||
      chunkId === 'jumb'
    ) {
      const snippet = decoder
        .decode(bytes.subarray(bodyStart, Math.min(bodyEnd, bodyStart + 240)))
        .replace(/[\x00-\x1f\x7f]+/g, ' ')
        .trim();
      results.push({
        scope: 'format',
        key: chunkId,
        value: snippet || `Embedded ${chunkId} provenance chunk (${chunkSize} bytes)`,
      });
    } else if (chunkId.toLowerCase() === 'id3 ') {
      const nested = extractId3v2TagsFromBytes(bytes.subarray(bodyStart, bodyEnd));
      results.push(...nested);
    }

    const step = 8 + chunkSize + (chunkSize % 2);
    if (step <= 8) break;
    offset += step;
  }

  return results;
}

/**
 * Pure TypeScript reader for common ID3v2.3 / ID3v2.4 text & comment frames in MP3 files.
 */
export function extractId3v2TagsFromBytes(bytes: Uint8Array): RawFileTagEntry[] {
  if (bytes.byteLength < 10) return [];
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return []; // "ID3"

  const versionMajor = bytes[3];
  if (versionMajor !== 3 && versionMajor !== 4) return [];

  // Synchsafe 28-bit size
  const tagSize =
    ((bytes[6] & 0x7f) << 21) |
    ((bytes[7] & 0x7f) << 14) |
    ((bytes[8] & 0x7f) << 7) |
    (bytes[9] & 0x7f);
  const limit = Math.min(bytes.byteLength, 10 + tagSize);
  const frameNameMap: Record<string, string> = {
    TIT2: 'title',
    TPE1: 'artist',
    TPE2: 'album_artist',
    TALB: 'album',
    TRCK: 'track',
    TPOS: 'disc',
    TYER: 'year',
    TDRC: 'date',
    TCON: 'genre',
    TCOM: 'composer',
    TPUB: 'publisher',
    TCOP: 'copyright',
    TSSE: 'encoder',
    TENC: 'encoded_by',
    TBPM: 'bpm',
    TKEY: 'musical_key',
    TSRC: 'isrc',
    COMM: 'comment',
    TXXX: 'TXXX',
    PRIV: 'PRIV',
    UFID: 'UFID',
  };

  const results: RawFileTagEntry[] = [];
  const utf8 = new TextDecoder('utf-8', { fatal: false });
  const latin1 = new TextDecoder('iso-8859-1', { fatal: false });
  let offset = 10;

  while (offset + 10 <= limit) {
    const id = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    if (!/^[A-Z0-9]{4}$/.test(id)) break;

    const frameSize =
      versionMajor === 4
        ? ((bytes[offset + 4] & 0x7f) << 21) |
          ((bytes[offset + 5] & 0x7f) << 14) |
          ((bytes[offset + 6] & 0x7f) << 7) |
          (bytes[offset + 7] & 0x7f)
        : (bytes[offset + 4] << 24) |
          (bytes[offset + 5] << 16) |
          (bytes[offset + 6] << 8) |
          bytes[offset + 7];

    if (frameSize <= 0 || offset + 10 + frameSize > limit) break;

    const payload = bytes.subarray(offset + 10, offset + 10 + frameSize);
    if (id.startsWith('T') && payload.byteLength > 1) {
      const encoding = payload[0];
      const textBytes = payload.subarray(1);
      const decoded = (encoding === 3 ? utf8 : latin1)
        .decode(textBytes)
        .replace(/\0+/g, ': ')
        .replace(/^:\s*|\s*:\s*$/g, '')
        .trim();
      if (decoded) {
        results.push({
          scope: 'format',
          key: frameNameMap[id] ?? id,
          value: decoded,
        });
      }
    } else if (id === 'COMM' && payload.byteLength > 4) {
      const encoding = payload[0];
      const textBytes = payload.subarray(4);
      const decoded = (encoding === 3 ? utf8 : latin1)
        .decode(textBytes)
        .replace(/\0+/g, ' ')
        .trim();
      if (decoded) {
        results.push({ scope: 'format', key: 'comment', value: decoded });
      }
    } else if ((id === 'PRIV' || id === 'UFID') && payload.byteLength > 0) {
      const decoded = latin1.decode(payload).replace(/\0+/g, ' ').trim().slice(0, 120);
      if (decoded) {
        results.push({ scope: 'format', key: id, value: decoded });
      }
    }

    offset += 10 + frameSize;
  }

  return results;
}

/**
 * Extracts embedded tags directly from local audio bytes (WAV RIFF INFO or MP3 ID3v2).
 */
export function extractEmbeddedTagsFromAudioBytes(bytes: Uint8Array): RawFileTagEntry[] {
  const wav = extractRiffInfoTagsFromWavBytes(bytes);
  if (wav.length > 0) return wav;
  return extractId3v2TagsFromBytes(bytes);
}

/**
 * Builds the transparent Before -> After metadata export diff for a single track,
 * showing every original tag that will be completely removed and every user tag that will be written.
 */
export function buildBeforeAfterMetadataDiff(
  rawTags: RawFileTagEntry[],
  cleanMeta: TrackMetadata,
  ext: Partial<AlbumCreatorExtendedFields>,
  deepScrubEnabled: boolean
): MetadataDiffRow[] {
  const audited = auditTrackMetadataTags(rawTags).entries;
  const rows: MetadataDiffRow[] = [];

  const desiredPairs: Array<[string, string]> = [
    ['title', sanitizeMetadataValue(cleanMeta.title)],
    ['artist', sanitizeMetadataValue(cleanMeta.artist)],
    ['album', sanitizeMetadataValue(cleanMeta.album)],
    ['album_artist', sanitizeMetadataValue(cleanMeta.albumArtist)],
    [
      'track',
      `${Math.max(1, Math.floor(cleanMeta.trackNumber || 1))}/${Math.max(1, Math.floor(cleanMeta.trackTotal || 1))}`,
    ],
    [
      'disc',
      `${Math.max(1, Math.floor(cleanMeta.discNumber || 1))}/${Math.max(1, Math.floor(cleanMeta.discTotal || 1))}`,
    ],
    ['date', sanitizeMetadataValue(cleanMeta.year, 16)],
    ['genre', sanitizeMetadataValue(cleanMeta.genre, 80)],
    ['composer', sanitizeMetadataValue(cleanMeta.composer, 120)],
    ['lyricist', sanitizeMetadataValue(ext.lyricist || cleanMeta.lyricist || '', 120)],
    ['producer', sanitizeMetadataValue(ext.producer || cleanMeta.producer || '', 120)],
    ['publisher', sanitizeMetadataValue(cleanMeta.publisher, 120)],
    ['copyright', sanitizeMetadataValue(cleanMeta.copyright, 160)],
    ['isrc', sanitizeMetadataValue(formatIsrcCode(cleanMeta.isrc), 24)],
    ['bpm', cleanMeta.bpm ? String(Math.round(cleanMeta.bpm)) : ''],
    ['key', sanitizeMetadataValue(cleanMeta.musicalKey, 24)],
    ['comment', sanitizeMetadataValue(cleanMeta.comment, 240)],
  ];

  const desiredMap = new Map<string, string>();
  for (const [k, v] of desiredPairs) {
    if (v) desiredMap.set(k.toLowerCase(), v);
  }

  const seenKeys = new Set<string>();
  for (const tag of audited) {
    const lk = tag.key.toLowerCase();
    seenKeys.add(lk);
    const nextVal = desiredMap.get(lk) ?? null;

    if (deepScrubEnabled) {
      if (nextVal) {
        rows.push({
          field: tag.key,
          beforeValue: tag.value,
          afterValue: nextVal,
          action: 'replaced',
          classification: tag.classification,
        });
      } else {
        rows.push({
          field: tag.key,
          beforeValue: tag.value,
          afterValue: null,
          action: 'removed',
          classification: tag.classification,
        });
      }
    } else {
      rows.push({
        field: tag.key,
        beforeValue: tag.value,
        afterValue: nextVal ?? tag.value,
        action: nextVal && nextVal !== tag.value ? 'replaced' : 'kept',
        classification: tag.classification,
      });
    }
  }

  for (const [k, v] of desiredPairs) {
    if (!v) continue;
    const lk = k.toLowerCase();
    if (!seenKeys.has(lk)) {
      rows.push({
        field: k,
        beforeValue: null,
        afterValue: v,
        action: 'added',
      });
    }
  }

  return rows;
}

/**
 * Assigns valid sequential ISO 3901 draft ISRCs to all album tracks.
 */
export function assignSequentialAlbumIsrcs(
  items: AlbumTrackItem[],
  countryCode = 'US',
  registrantCode = 'TRG',
  year?: number,
  startSerial = 1
): AlbumTrackItem[] {
  const safeYear = year ?? new Date().getFullYear();
  return items.map((item, idx) => ({
    ...item,
    metadata: {
      ...item.metadata,
      isrc: generateDraftIsrc(countryCode, registrantCode, safeYear, startSerial + idx),
    },
  }));
}

/**
 * Returns true if a metadata text value looks contaminated by an AI generator, prompt, or encoder signature.
 */
export function valueLooksAiOrEncoderContaminated(value: string | undefined | null): boolean {
  const text = (value ?? '').trim();
  if (!text) return false;
  const audited = classifyRawMetadataTag({ scope: 'format', key: 'comment', value: text });
  return audited.classification === 'ai-history' || audited.classification === 'software-encoder';
}

/**
 * Scrubs imported dirty comments, AI title suffixes, AI-contaminated credits, and legacy track tags
 * across all album tracks, replacing them strictly with the user's finalized album defaults
 * while preserving each song's clean title.
 */
export function scrubAndSyncAllAlbumTracks(
  items: AlbumTrackItem[],
  albumMeta: AlbumMetadata,
  stripFilenameAiSuffixes = true
): AlbumTrackItem[] {
  const total = items.length;
  const cleanAlbumComposer = valueLooksAiOrEncoderContaminated(albumMeta.composer)
    ? ''
    : (albumMeta.composer ?? '').trim();
  const cleanAlbumProducer = valueLooksAiOrEncoderContaminated(albumMeta.producer)
    ? ''
    : (albumMeta.producer ?? '').trim();
  const cleanAlbumLyricist = valueLooksAiOrEncoderContaminated(albumMeta.lyricist)
    ? ''
    : (albumMeta.lyricist ?? '').trim();
  const cleanAlbumComment = valueLooksAiOrEncoderContaminated(albumMeta.comment)
    ? ''
    : albumMeta.comment.trim();

  return items.map((item, idx) => {
    const cleanedTitle = cleanSongTitleFromFilename(
      item.metadata.title || item.filename,
      stripFilenameAiSuffixes
    );
    const safeComposer =
      cleanAlbumComposer ||
      (valueLooksAiOrEncoderContaminated(item.metadata.composer) ? '' : item.metadata.composer.trim());
    const safeProducer =
      cleanAlbumProducer ||
      (valueLooksAiOrEncoderContaminated(item.metadata.producer) ? '' : (item.metadata.producer ?? '').trim());
    const safeLyricist =
      cleanAlbumLyricist ||
      (valueLooksAiOrEncoderContaminated(item.metadata.lyricist) ? '' : (item.metadata.lyricist ?? '').trim());
    const safeFeatured = valueLooksAiOrEncoderContaminated(item.metadata.featuredArtists)
      ? ''
      : (item.metadata.featuredArtists ?? '').trim();

    return {
      ...item,
      metadata: {
        ...item.metadata,
        title: cleanedTitle,
        artist: albumMeta.albumArtist.trim(),
        album: albumMeta.albumTitle.trim(),
        albumArtist: albumMeta.albumArtist.trim(),
        composer: safeComposer,
        producer: safeProducer,
        lyricist: safeLyricist,
        featuredArtists: safeFeatured,
        trackNumber: idx + 1,
        trackTotal: total,
        discNumber: albumMeta.discNumber || 1,
        discTotal: albumMeta.discTotal || 1,
        year: albumMeta.year.trim(),
        genre: albumMeta.genre.trim(),
        publisher: albumMeta.publisher.trim(),
        copyright: albumMeta.copyright.trim(),
        comment: cleanAlbumComment,
      },
    };
  });
}

/**
 * Completely resets all album & per-song metadata fields so zero source, encoder, or AI history
 * strings remain anywhere in the album metadata (keeping only clean song titles and track order).
 */
export function resetAllAlbumMetadata(
  items: AlbumTrackItem[],
  stripFilenameAiSuffixes = true
): AlbumTrackItem[] {
  const total = items.length;
  return items.map((item, idx) => {
    const cleanedTitle = cleanSongTitleFromFilename(
      item.filename || item.metadata.title,
      stripFilenameAiSuffixes
    );
    return {
      ...item,
      metadata: {
        title: cleanedTitle,
        artist: '',
        album: '',
        albumArtist: '',
        trackNumber: idx + 1,
        trackTotal: total,
        discNumber: 1,
        discTotal: 1,
        year: '',
        genre: '',
        composer: '',
        producer: '',
        lyricist: '',
        featuredArtists: '',
        language: '',
        upc: '',
        catalogNumber: '',
        pLine: '',
        explicitAdvisory: 'not-explicit',
        publisher: '',
        isrc: '',
        bpm: null,
        musicalKey: '',
        copyright: '',
        comment: '',
      },
    };
  });
}

export type AlbumCreditField = 'artist' | 'composer' | 'producer' | 'lyricist';

export const ALL_ALBUM_CREDIT_FIELDS: readonly AlbumCreditField[] = [
  'artist',
  'composer',
  'producer',
  'lyricist',
];

/**
 * Copies Artist, Composer, Producer, and/or Lyricist from a source credit object to every song on the album.
 */
export function copyTrackCreditsToAll(
  items: AlbumTrackItem[],
  sourceCredits: Partial<Record<AlbumCreditField, string>>,
  fields: readonly AlbumCreditField[] = ALL_ALBUM_CREDIT_FIELDS
): AlbumTrackItem[] {
  const fieldSet = new Set<AlbumCreditField>(fields);
  return items.map((item) => ({
    ...item,
    metadata: {
      ...item.metadata,
      ...(fieldSet.has('artist') ? { artist: (sourceCredits.artist ?? '').trim() } : {}),
      ...(fieldSet.has('composer') ? { composer: (sourceCredits.composer ?? '').trim() } : {}),
      ...(fieldSet.has('producer') ? { producer: (sourceCredits.producer ?? '').trim() } : {}),
      ...(fieldSet.has('lyricist') ? { lyricist: (sourceCredits.lyricist ?? '').trim() } : {}),
    },
  }));
}

/**
 * Moves a track from `fromIndex` to `toIndex` and automatically renumbers tracks 1..N.
 */
export function reorderAlbumTrack(
  items: AlbumTrackItem[],
  fromIndex: number,
  toIndex: number
): AlbumTrackItem[] {
  if (
    items.length <= 1 ||
    fromIndex < 0 ||
    fromIndex >= items.length ||
    toIndex < 0 ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  const total = copy.length;
  return copy.map((item, idx) => ({
    ...item,
    metadata: {
      ...item.metadata,
      trackNumber: idx + 1,
      trackTotal: total,
    },
  }));
}

export type AlbumTrackSortMode =
  | 'title-asc'
  | 'title-desc'
  | 'duration-asc'
  | 'duration-desc'
  | 'filename-asc'
  | 'reverse';

/**
 * Sorts album tracks by the selected criterion and automatically renumbers tracks 1..N.
 */
export function sortAlbumTracks(
  items: AlbumTrackItem[],
  mode: AlbumTrackSortMode
): AlbumTrackItem[] {
  const copy = [...items];
  switch (mode) {
    case 'title-asc':
      copy.sort((a, b) =>
        (a.metadata.title || a.filename).localeCompare(b.metadata.title || b.filename, undefined, {
          numeric: true,
          sensitivity: 'base',
        })
      );
      break;
    case 'title-desc':
      copy.sort((a, b) =>
        (b.metadata.title || b.filename).localeCompare(a.metadata.title || a.filename, undefined, {
          numeric: true,
          sensitivity: 'base',
        })
      );
      break;
    case 'duration-asc':
      copy.sort((a, b) => a.durationSec - b.durationSec);
      break;
    case 'duration-desc':
      copy.sort((a, b) => b.durationSec - a.durationSec);
      break;
    case 'filename-asc':
      copy.sort((a, b) =>
        a.filename.localeCompare(b.filename, undefined, { numeric: true, sensitivity: 'base' })
      );
      break;
    case 'reverse':
      copy.reverse();
      break;
  }
  const total = copy.length;
  return copy.map((item, idx) => ({
    ...item,
    metadata: {
      ...item.metadata,
      trackNumber: idx + 1,
      trackTotal: total,
    },
  }));
}

/**
 * Splits uploaded tracks into size-bounded probe chunks so EVERY song on a large album
 * (e.g., 10-20 lossless WAV/FLAC tracks) gets probed instead of stopping after the first 2 files.
 */
export function chunkItemsForProbe<T extends { sizeBytes: number }>(
  items: readonly T[],
  maxBatchBytes = 60 * 1024 * 1024,
  maxItemsPerBatch = 8
): T[][] {
  const chunks: T[][] = [];
  let current: T[] = [];
  let currentBytes = 0;

  for (const item of items) {
    const size = Math.max(0, Number(item.sizeBytes) || 0);
    if (
      current.length > 0 &&
      (currentBytes + size > maxBatchBytes || current.length >= maxItemsPerBatch)
    ) {
      chunks.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(item);
    currentBytes += size;
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Generates a distributor-ready full-album CSV catalog manifest with every track row.
 */
export function buildFullAlbumCatalogCsv(
  albumMeta: AlbumMetadata,
  items: AlbumTrackItem[],
  extendedByTrackId?: Record<string, Partial<AlbumCreatorExtendedFields>>
): string {
  const headers = [
    'Track #',
    'Total Tracks',
    'Disc #',
    'Track Title',
    'Artist',
    'Featured Artists',
    'Album Title',
    'Album Artist',
    'Year',
    'Genre',
    'ISRC',
    'UPC / EAN',
    'Record Label / Publisher',
    'Copyright',
    'Composer',
    'Lyricist',
    'Producer',
    'BPM',
    'Key',
    'Duration (s)',
    'Explicit',
    'Metadata Scrubbed',
  ];

  const rows = items.map((item) => {
    const ext = extendedByTrackId?.[item.id] ?? {};
    const m = item.metadata;
    const isrcFormatted = validateIsrc(m.isrc).valid
      ? validateIsrc(m.isrc).normalized
      : formatIsrcCode(m.isrc);
    return [
      String(m.trackNumber),
      String(m.trackTotal),
      String(m.discNumber),
      m.title,
      m.artist || albumMeta.albumArtist,
      ext.featuredArtists || '',
      m.album || albumMeta.albumTitle,
      m.albumArtist || albumMeta.albumArtist,
      m.year || albumMeta.year,
      m.genre || albumMeta.genre,
      isrcFormatted,
      ext.upc || '',
      m.publisher || albumMeta.publisher,
      m.copyright || albumMeta.copyright,
      m.composer || albumMeta.composer || '',
      ext.lyricist || m.lyricist || albumMeta.lyricist || '',
      ext.producer || m.producer || albumMeta.producer || '',
      m.bpm ? String(Math.round(m.bpm)) : '',
      m.musicalKey,
      item.durationSec > 0 ? item.durationSec.toFixed(2) : '',
      ext.explicitAdvisory || 'not-explicit',
      'Yes (Clean Export)',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return `${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}\n`;
}

/**
 * Helper to append a raw RIFF LIST/INFO chunk directly into a PCM WAV buffer
 * (used by our deterministic demo album generator so demo tracks carry real inspectable AI/encoder tags).
 */
export function embedRawRiffInfoTagsInWav(
  wavBytes: Uint8Array,
  entries: ReadonlyArray<readonly [string, string]>
): Uint8Array {
  if (wavBytes.byteLength < 44 || entries.length === 0) return wavBytes;
  const encoder = new TextEncoder();
  const subChunks: Uint8Array[] = [];
  let infoBodyBytes = 4; // 'INFO'

  for (const [fourCc, text] of entries) {
    const cleanFourCc = fourCc.slice(0, 4).padEnd(4, ' ');
    const raw = encoder.encode(`${text}\0`);
    const paddedLen = raw.byteLength % 2 === 1 ? raw.byteLength + 1 : raw.byteLength;
    const chunk = new Uint8Array(8 + paddedLen);
    for (let i = 0; i < 4; i++) chunk[i] = cleanFourCc.charCodeAt(i);
    new DataView(chunk.buffer).setUint32(4, raw.byteLength, true);
    chunk.set(raw, 8);
    subChunks.push(chunk);
    infoBodyBytes += chunk.byteLength;
  }

  const padOriginal = wavBytes.byteLength % 2 === 1 ? 1 : 0;
  const out = new Uint8Array(wavBytes.byteLength + padOriginal + 8 + infoBodyBytes);
  out.set(wavBytes, 0);

  let offset = wavBytes.byteLength + padOriginal;
  out[offset] = 0x4c; // L
  out[offset + 1] = 0x49; // I
  out[offset + 2] = 0x53; // S
  out[offset + 3] = 0x54; // T
  const dv = new DataView(out.buffer);
  dv.setUint32(offset + 4, infoBodyBytes, true);
  out[offset + 8] = 0x49; // I
  out[offset + 9] = 0x4e; // N
  out[offset + 10] = 0x46; // F
  out[offset + 11] = 0x4f; // O
  offset += 12;

  for (const sub of subChunks) {
    out.set(sub, offset);
    offset += sub.byteLength;
  }

  dv.setUint32(4, out.byteLength - 8, true);
  return out;
}

export interface DemoAlbumTrackSpec {
  filename: string;
  cleanTitle: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  rootFreqHz: number;
  dirtyTags: ReadonlyArray<readonly [string, string]>;
}

export const DEMO_ALBUM_TRACK_SPECS: readonly DemoAlbumTrackSpec[] = [
  {
    filename: '01_Midnight_Overdrive_v4_a9c4e1b2.wav',
    cleanTitle: 'Midnight Overdrive',
    durationSec: 4,
    bpm: 118,
    musicalKey: 'A Minor',
    rootFreqHz: 220,
    dirtyTags: [
      ['INAM', 'Midnight Overdrive (v4)'],
      ['IART', 'AI Music Draft Bot'],
      ['ISFT', 'AI-Music-Generator v4.2 / Lavf59.27'],
      ['ICMT', 'Generated by AI Music Engine | Prompt: nocturnal synthwave bassline | Seed: 849201'],
      ['IENG', 'Auto-Pipeline-Session-9941'],
    ],
  },
  {
    filename: '02_Velvet_Horizon_ext_7f3d2a19.wav',
    cleanTitle: 'Velvet Horizon',
    durationSec: 4,
    bpm: 122,
    musicalKey: 'F Major',
    rootFreqHz: 174.61,
    dirtyTags: [
      ['INAM', 'Velvet Horizon [ext]'],
      ['IART', 'Synthetic Vocal Engine'],
      ['ISFT', 'NeuralAudio Synth v3.8'],
      ['ICMT', 'AI-Generated demo track | model: audio-diffusion-xl | uuid: 7f3d2a19'],
      ['IENG', 'Cloud-Render-Worker-12'],
    ],
  },
  {
    filename: '03_Glass_Echoes_v4_4b8e11c0.wav',
    cleanTitle: 'Glass Echoes',
    durationSec: 4,
    bpm: 110,
    musicalKey: 'D Minor',
    rootFreqHz: 146.83,
    dirtyTags: [
      ['INAM', 'Glass Echoes (v4)'],
      ['IART', 'AI Draft Session'],
      ['ISFT', 'FFmpeg Lavf60.3.100 / AI-Music'],
      ['ICMT', 'Prompt: ambient analog pads and warm Rhodes chords | Generation ID: 4b8e11c0'],
    ],
  },
  {
    filename: '04_Afterglow_Finale_v4_c2e9f011.wav',
    cleanTitle: 'Afterglow Finale',
    durationSec: 4,
    bpm: 126,
    musicalKey: 'C Major',
    rootFreqHz: 261.63,
    dirtyTags: [
      ['INAM', 'Afterglow Finale (v4)'],
      ['IART', 'AI Studio Generator'],
      ['ISFT', 'AI-Audio-Exporter v4.5'],
      ['ICMT', 'Generated with AI | Prompt: uplifting melodic outro | Watermark-Tag: session-c2e9'],
    ],
  },
];

/**
 * Generates a short musical stereo 16-bit PCM WAV buffer with embedded dirty RIFF INFO tags
 * so users can test real metadata inspection, AI history scrubbing, playback, and full-album export immediately.
 */
export function createDemoTrackWavWithDirtyTags(
  spec: DemoAlbumTrackSpec,
  sampleRate = 22050
): Uint8Array {
  const numChannels = 2;
  const bitsPerSample = 16;
  const totalSamples = Math.max(1, Math.floor(spec.durationSec * sampleRate));
  const dataBytes = totalSamples * numChannels * (bitsPerSample / 8);
  const buffer = new ArrayBuffer(44 + dataBytes);
  const dv = new DataView(buffer);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  dv.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, numChannels, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * numChannels * 2, true);
  dv.setUint16(32, numChannels * 2, true);
  dv.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  dv.setUint32(40, dataBytes, true);

  const f1 = spec.rootFreqHz;
  const f2 = f1 * 1.25; // major/minor triad harmony
  const f3 = f1 * 1.5;
  const beatDur = 60 / Math.max(60, spec.bpm);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const beatPhase = (t % beatDur) / beatDur;
    const env = Math.min(1, t * 5) * Math.min(1, (spec.durationSec - t) * 4);
    const kick = Math.sin(2 * Math.PI * (52 + 65 * Math.exp(-beatPhase * 18)) * t) * Math.exp(-beatPhase * 10) * 0.24;
    const padL =
      (Math.sin(2 * Math.PI * f1 * t) * 0.16 +
        Math.sin(2 * Math.PI * f2 * t) * 0.11 +
        Math.sin(2 * Math.PI * f3 * t) * 0.09) *
      env;
    const padR =
      (Math.sin(2 * Math.PI * f1 * t + 0.25) * 0.16 +
        Math.sin(2 * Math.PI * f2 * t + 0.45) * 0.11 +
        Math.sin(2 * Math.PI * f3 * t + 0.15) * 0.09) *
      env;
    const sampleL = Math.max(-0.95, Math.min(0.95, kick + padL));
    const sampleR = Math.max(-0.95, Math.min(0.95, kick + padR));
    dv.setInt16(offset, Math.round(sampleL * 32767), true);
    dv.setInt16(offset + 2, Math.round(sampleR * 32767), true);
    offset += 4;
  }

  return embedRawRiffInfoTagsInWav(new Uint8Array(buffer), spec.dirtyTags);
}

export type AlbumMediaKind = 'audio' | 'video' | 'image';

export type AlbumAudioFormatId = 'flac' | 'wav' | 'mp3-320' | 'm4a-aac' | 'ogg';
export type AlbumVideoFormatId =
  | 'mp4-h264'
  | 'mp4-hevc'
  | 'webm-vp9'
  | 'mov-prores'
  | 'mkv-hevc'
  | 'gif-hq';

export type AlbumExportMode = 'zip' | 'individual';
export type AlbumHwAccelMode = 'auto' | 'cpu' | 'nvenc' | 'qsv' | 'amf';
export type AlbumVideoColorPreset =
  | 'neutral'
  | 'cinema-teal'
  | 'vivid-hdr'
  | 'noir-mono'
  | 'warm-film'
  | 'neon-night';

export interface AlbumMetadata {
  albumTitle: string;
  albumArtist: string;
  year: string;
  genre: string;
  publisher: string;
  copyright: string;
  discNumber: number;
  discTotal: number;
  comment: string;
  composer?: string;
  producer?: string;
  lyricist?: string;
  coverArtName: string | null;
  coverArtUrl: string | null;
}

export interface TrackMetadata {
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  trackNumber: number;
  trackTotal: number;
  discNumber: number;
  discTotal: number;
  year: string;
  genre: string;
  composer: string;
  publisher: string;
  isrc: string;
  bpm: number | null;
  musicalKey: string;
  copyright: string;
  comment: string;
  featuredArtists?: string;
  lyricist?: string;
  producer?: string;
  language?: string;
  upc?: string;
  catalogNumber?: string;
  pLine?: string;
  explicitAdvisory?: 'not-explicit' | 'clean' | 'explicit';
}

export interface TrackAudioEditSettings {
  gainDb: number; // -24 .. +18
  bassDb: number; // -12 .. +12
  midDb: number; // -12 .. +12
  trebleDb: number; // -12 .. +12
  fadeInSec: number; // 0 .. 15
  fadeOutSec: number; // 0 .. 15
  compressor: boolean;
  compressorRatio: number; // 1.5 .. 12
  loudnessLufs: number; // -24 .. -6
  truePeakDbtp: number; // -3 .. -0.1
  stereoWidthPct: number; // 0 .. 200 (100 = normal)
  highPassHz: number; // 0 (off) .. 250
  lowPassHz: number; // 0 (off) or 4000 .. 20000
  deEsser: boolean;
  noiseReduction: boolean;
  normalize: boolean;
  speed: number; // 0.5 .. 2.0
  sampleRateHz: 44100 | 48000 | 96000;
  bitDepth: 16 | 24;
  dither: 'none' | 'triangular' | 'shibata';
}

export interface TrackVideoEditSettings {
  width: number; // 480 .. 3840
  height: number; // 480 .. 2160
  fps: number; // 15 .. 60
  brightness: number; // -0.5 .. 0.5
  contrast: number; // 0.5 .. 2.0
  saturation: number; // 0 .. 2.5
  gamma: number; // 0.5 .. 2.0
  sharpen: number; // 0 .. 2.0
  denoise: boolean;
  deinterlace: boolean;
  stabilize: boolean;
  colorPreset: AlbumVideoColorPreset;
  imageSlideDurationSec: number; // for picture items turned into video
  crf: number; // 14 .. 34
  gopSize: number; // 12 .. 240
}

export interface AlbumTrackItem {
  id: string;
  kind: AlbumMediaKind;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  selected: boolean;
  isDemo: boolean;
  objectUrl: string | null;
  file?: File;
  coverArtOverrideUrl: string | null;
  coverArtOverrideName: string | null;
  width?: number;
  height?: number;
  codec?: string;
  metadata: TrackMetadata;
  audioEdit: TrackAudioEditSettings;
  videoEdit: TrackVideoEditSettings;
  exportStatus: 'idle' | 'queued' | 'processing' | 'done' | 'error';
  exportNote?: string;
}

export interface AlbumBatchExportOptions {
  mode: AlbumExportMode;
  audioFormat: AlbumAudioFormatId;
  videoFormat: AlbumVideoFormatId;
  convertAudioWithCoverToVideo: boolean;
  convertPicturesToVideo: boolean;
  embedCoverArt: boolean;
  includeCueSheet: boolean;
  includeM3u8: boolean;
  includeManifestJson: boolean;
  filenamePattern: string;
  concurrency: 1 | 2 | 4;
  hwAccel: AlbumHwAccelMode;
  fastStartMoov: boolean;
  twoPassVideo: boolean;
  stripSourceJunkTags: boolean;
  stripEncoderAndChapters?: boolean;
  stripCoverArtExif?: boolean;
  includeCatalogCsv?: boolean;
}

export interface AlbumFormatSpec {
  id: AlbumAudioFormatId | AlbumVideoFormatId;
  label: string;
  ext: string;
  mime: string;
  kind: 'audio' | 'video';
  approxKbps: number;
  supportsAttachedCover: boolean;
}

export const ALBUM_AUDIO_FORMATS: AlbumFormatSpec[] = [
  {
    id: 'flac',
    label: 'FLAC Lossless (24-bit Studio)',
    ext: 'flac',
    mime: 'audio/flac',
    kind: 'audio',
    approxKbps: 1100,
    supportsAttachedCover: true,
  },
  {
    id: 'wav',
    label: 'WAV PCM Uncompressed (Master)',
    ext: 'wav',
    mime: 'audio/wav',
    kind: 'audio',
    approxKbps: 2116,
    supportsAttachedCover: false,
  },
  {
    id: 'mp3-320',
    label: 'MP3 320 kbps (CBR ID3v2.3)',
    ext: 'mp3',
    mime: 'audio/mpeg',
    kind: 'audio',
    approxKbps: 320,
    supportsAttachedCover: true,
  },
  {
    id: 'm4a-aac',
    label: 'M4A AAC 256 kbps (Apple / Streaming)',
    ext: 'm4a',
    mime: 'audio/mp4',
    kind: 'audio',
    approxKbps: 256,
    supportsAttachedCover: true,
  },
  {
    id: 'ogg',
    label: 'OGG Vorbis Q8 (Open Web)',
    ext: 'ogg',
    mime: 'audio/ogg',
    kind: 'audio',
    approxKbps: 256,
    supportsAttachedCover: false,
  },
];

export const ALBUM_VIDEO_FORMATS: AlbumFormatSpec[] = [
  {
    id: 'mp4-h264',
    label: 'MP4 H.264 (Universal 1080p/4K)',
    ext: 'mp4',
    mime: 'video/mp4',
    kind: 'video',
    approxKbps: 8500,
    supportsAttachedCover: true,
  },
  {
    id: 'mp4-hevc',
    label: 'MP4 H.265 HEVC (High Efficiency)',
    ext: 'mp4',
    mime: 'video/mp4',
    kind: 'video',
    approxKbps: 5500,
    supportsAttachedCover: true,
  },
  {
    id: 'webm-vp9',
    label: 'WebM VP9 + Opus (Web Cinema)',
    ext: 'webm',
    mime: 'video/webm',
    kind: 'video',
    approxKbps: 4800,
    supportsAttachedCover: false,
  },
  {
    id: 'mov-prores',
    label: 'MOV ProRes 422 (NLE Master)',
    ext: 'mov',
    mime: 'video/quicktime',
    kind: 'video',
    approxKbps: 24000,
    supportsAttachedCover: false,
  },
  {
    id: 'mkv-hevc',
    label: 'MKV Matroska HEVC + FLAC',
    ext: 'mkv',
    mime: 'video/x-matroska',
    kind: 'video',
    approxKbps: 7200,
    supportsAttachedCover: true,
  },
  {
    id: 'gif-hq',
    label: 'Animated GIF (High-Color Palette)',
    ext: 'gif',
    mime: 'image/gif',
    kind: 'video',
    approxKbps: 3200,
    supportsAttachedCover: false,
  },
];

export const DEFAULT_ALBUM_METADATA: AlbumMetadata = {
  albumTitle: 'NEON HORIZON (Deluxe Master)',
  albumArtist: 'TRGVC',
  year: '2026',
  genre: 'Electronic / Synthwave',
  publisher: 'TRGVC Records',
  copyright: '© 2026 TRGVC Studio',
  discNumber: 1,
  discTotal: 1,
  comment: 'Mastered in TRGVC Studio',
  coverArtName: null,
  coverArtUrl: null,
};

export const DEFAULT_TRACK_AUDIO_EDIT: TrackAudioEditSettings = {
  gainDb: 0,
  bassDb: 0,
  midDb: 0,
  trebleDb: 0,
  fadeInSec: 0,
  fadeOutSec: 0,
  compressor: false,
  compressorRatio: 3,
  loudnessLufs: -14,
  truePeakDbtp: -1.0,
  stereoWidthPct: 100,
  highPassHz: 0,
  lowPassHz: 0,
  deEsser: false,
  noiseReduction: false,
  normalize: true,
  speed: 1.0,
  sampleRateHz: 48000,
  bitDepth: 24,
  dither: 'triangular',
};

export const DEFAULT_TRACK_VIDEO_EDIT: TrackVideoEditSettings = {
  width: 1920,
  height: 1080,
  fps: 30,
  brightness: 0,
  contrast: 1,
  saturation: 1,
  gamma: 1,
  sharpen: 0,
  denoise: false,
  deinterlace: false,
  stabilize: false,
  colorPreset: 'neutral',
  imageSlideDurationSec: 8,
  crf: 20,
  gopSize: 60,
};

export const DEFAULT_ALBUM_EXPORT_OPTIONS: AlbumBatchExportOptions = {
  mode: 'zip',
  audioFormat: 'flac',
  videoFormat: 'mp4-h264',
  convertAudioWithCoverToVideo: false,
  convertPicturesToVideo: true,
  embedCoverArt: true,
  includeCueSheet: true,
  includeM3u8: true,
  includeManifestJson: true,
  filenamePattern: '{track} - {artist} - {title}',
  concurrency: 2,
  hwAccel: 'auto',
  fastStartMoov: true,
  twoPassVideo: false,
  stripSourceJunkTags: true,
  stripEncoderAndChapters: true,
  stripCoverArtExif: true,
  includeCatalogCsv: true,
};

export function clampNum(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function detectMediaKindFromFile(filename: string, mimeType = ''): AlbumMediaKind {
  const mime = mimeType.toLowerCase();
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  const ext = filename.toLowerCase().split('.').pop() || '';
  if (['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'wmv', 'flv', 'ts', 'mts', 'mxf', '3gp'].includes(ext)) {
    return 'video';
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'avif', 'tif', 'tiff'].includes(ext)) {
    return 'image';
  }
  return 'audio';
}

export function stripFileExtension(filename: string): string {
  const base = filename.replace(/^.*[\\/]/, '');
  const idx = base.lastIndexOf('.');
  return idx > 0 ? base.slice(0, idx) : base;
}

export function sanitizeMetadataValue(raw: unknown, maxLen = 240): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeFilenameSegment(raw: string, fallback = 'track'): string {
  const cleaned = raw
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/\.\.+/g, '_')
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 120);
  return cleaned || fallback;
}

export function formatTimeMMSS(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const wholeSec = Math.floor(rem);
  const tenths = Math.floor((rem - wholeSec) * 10);
  return `${String(mins).padStart(2, '0')}:${String(wholeSec).padStart(2, '0')}.${tenths}`;
}

export function computeTrimmedDurationSec(item: Pick<AlbumTrackItem, 'durationSec' | 'trimStartSec' | 'trimEndSec' | 'audioEdit'>): number {
  const total = Math.max(0.5, item.durationSec || 0.5);
  const start = clampNum(item.trimStartSec, 0, Math.max(0, total - 0.1), 0);
  const end = clampNum(item.trimEndSec, start + 0.1, total, total);
  const speed = clampNum(item.audioEdit?.speed ?? 1, 0.5, 2.0, 1);
  return Number(((end - start) / speed).toFixed(2));
}

export function buildSanitizedTrackFilename(
  item: AlbumTrackItem,
  pattern: string,
  ext: string
): string {
  const trackPad = String(Math.max(1, item.metadata.trackNumber || 1)).padStart(2, '0');
  const discPad = String(Math.max(1, item.metadata.discNumber || 1)).padStart(2, '0');
  const safeExt = sanitizeFilenameSegment(ext.replace(/^\.+/, ''), 'bin').toLowerCase();
  const rendered = (pattern || '{track} - {artist} - {title}')
    .replace(/\{track\}/gi, trackPad)
    .replace(/\{disc\}/gi, discPad)
    .replace(/\{artist\}/gi, item.metadata.artist || item.metadata.albumArtist || 'Artist')
    .replace(/\{album\}/gi, item.metadata.album || 'Album')
    .replace(/\{title\}/gi, item.metadata.title || stripFileExtension(item.filename))
    .replace(/\{year\}/gi, item.metadata.year || '2026')
    .replace(/\{genre\}/gi, item.metadata.genre || 'Studio')
    .replace(/\{bpm\}/gi, item.metadata.bpm ? `${item.metadata.bpm}BPM` : '0BPM')
    .replace(/\{key\}/gi, item.metadata.musicalKey || 'Am');
  const stem = sanitizeFilenameSegment(rendered, `${trackPad}_track`);
  return `${stem}.${safeExt}`;
}

export function createTrackItemFromFile(
  file: File,
  index: number,
  total: number,
  albumMeta: AlbumMetadata,
  objectUrl: string | null = null
): AlbumTrackItem {
  const kind = detectMediaKindFromFile(file.name, file.type);
  const baseTitle = stripFileExtension(file.name).replace(/[_-]+/g, ' ').trim() || `Track ${index + 1}`;
  const defaultDur = kind === 'image' ? 8 : 180;
  return {
    id: `album-item-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    kind,
    filename: file.name,
    mimeType: file.type || (kind === 'video' ? 'video/mp4' : kind === 'image' ? 'image/png' : 'audio/mpeg'),
    sizeBytes: file.size,
    durationSec: defaultDur,
    trimStartSec: 0,
    trimEndSec: defaultDur,
    selected: true,
    isDemo: false,
    objectUrl,
    file,
    coverArtOverrideUrl: null,
    coverArtOverrideName: null,
    metadata: {
      title: baseTitle,
      artist: albumMeta.albumArtist || 'TRGVC',
      album: albumMeta.albumTitle || 'Untitled Album',
      albumArtist: albumMeta.albumArtist || 'TRGVC',
      trackNumber: index + 1,
      trackTotal: total,
      discNumber: albumMeta.discNumber || 1,
      discTotal: albumMeta.discTotal || 1,
      year: albumMeta.year || '2026',
      genre: albumMeta.genre || 'Electronic',
      composer: albumMeta.albumArtist || 'TRGVC',
      publisher: albumMeta.publisher || 'TRGVC Records',
      isrc: '',
      bpm: 124,
      musicalKey: 'A Minor',
      copyright: albumMeta.copyright || '',
      comment: albumMeta.comment || '',
    },
    audioEdit: { ...DEFAULT_TRACK_AUDIO_EDIT },
    videoEdit: { ...DEFAULT_TRACK_VIDEO_EDIT },
    exportStatus: 'idle',
  };
}

export function createDemoAlbumItems(albumMeta: AlbumMetadata = DEFAULT_ALBUM_METADATA): AlbumTrackItem[] {
  const demos: Array<{
    title: string;
    kind: AlbumMediaKind;
    filename: string;
    durationSec: number;
    bpm: number;
    key: string;
    isrc: string;
    sizeBytes: number;
  }> = [
    {
      title: 'Midnight Telemetry (Intro Master)',
      kind: 'audio',
      filename: '01_Midnight_Telemetry.wav',
      durationSec: 194,
      bpm: 118,
      key: 'F Minor',
      isrc: 'USVXR2600001',
      sizeBytes: 34_200_000,
    },
    {
      title: 'Chrome Skyline Drive',
      kind: 'audio',
      filename: '02_Chrome_Skyline_Drive.flac',
      durationSec: 238,
      bpm: 124,
      key: 'A Minor',
      isrc: 'USVXR2600002',
      sizeBytes: 28_650_000,
    },
    {
      title: 'Afterglow Stage Visuals (4K Reel)',
      kind: 'video',
      filename: '03_Afterglow_Stage_4K.mp4',
      durationSec: 162,
      bpm: 128,
      key: 'D Minor',
      isrc: 'USVXR2600003',
      sizeBytes: 94_800_000,
    },
    {
      title: 'Neon Horizon Official Sleeve',
      kind: 'image',
      filename: '04_Neon_Horizon_Cover_4K.png',
      durationSec: 10,
      bpm: 120,
      key: 'C Minor',
      isrc: 'USVXR2600004',
      sizeBytes: 6_400_000,
    },
  ];

  return demos.map((d, idx) => ({
    id: `demo-album-${idx + 1}`,
    kind: d.kind,
    filename: d.filename,
    mimeType:
      d.kind === 'video' ? 'video/mp4' : d.kind === 'image' ? 'image/png' : 'audio/wav',
    sizeBytes: d.sizeBytes,
    durationSec: d.durationSec,
    trimStartSec: 0,
    trimEndSec: d.durationSec,
    selected: true,
    isDemo: true,
    objectUrl: null,
    coverArtOverrideUrl: null,
    coverArtOverrideName: null,
    width: d.kind === 'audio' ? undefined : 1920,
    height: d.kind === 'audio' ? undefined : 1080,
    codec: d.kind === 'video' ? 'h264' : d.kind === 'image' ? 'png' : 'pcm_s24le',
    metadata: {
      title: d.title,
      artist: albumMeta.albumArtist,
      album: albumMeta.albumTitle,
      albumArtist: albumMeta.albumArtist,
      trackNumber: idx + 1,
      trackTotal: demos.length,
      discNumber: albumMeta.discNumber,
      discTotal: albumMeta.discTotal,
      year: albumMeta.year,
      genre: albumMeta.genre,
      composer: albumMeta.albumArtist,
      publisher: albumMeta.publisher,
      isrc: d.isrc,
      bpm: d.bpm,
      musicalKey: d.key,
      copyright: albumMeta.copyright,
      comment: albumMeta.comment,
    },
    audioEdit: { ...DEFAULT_TRACK_AUDIO_EDIT },
    videoEdit: { ...DEFAULT_TRACK_VIDEO_EDIT },
    exportStatus: 'idle',
  }));
}

export function applyAlbumMetadataToAll(
  items: AlbumTrackItem[],
  albumMeta: AlbumMetadata,
  opts?: { autoNumber?: boolean; overwriteArtist?: boolean }
): AlbumTrackItem[] {
  const autoNumber = opts?.autoNumber ?? true;
  const overwriteArtist = opts?.overwriteArtist ?? true;
  const total = items.length;
  return items.map((item, idx) => ({
    ...item,
    metadata: {
      ...item.metadata,
      album: albumMeta.albumTitle,
      albumArtist: albumMeta.albumArtist,
      artist: overwriteArtist ? albumMeta.albumArtist : item.metadata.artist,
      year: albumMeta.year,
      genre: albumMeta.genre,
      publisher: albumMeta.publisher,
      copyright: albumMeta.copyright,
      discNumber: albumMeta.discNumber,
      discTotal: albumMeta.discTotal,
      comment: albumMeta.comment || item.metadata.comment,
      composer:
        albumMeta.composer !== undefined && albumMeta.composer.trim() !== ''
          ? albumMeta.composer
          : item.metadata.composer,
      producer:
        albumMeta.producer !== undefined && albumMeta.producer.trim() !== ''
          ? albumMeta.producer
          : item.metadata.producer,
      lyricist:
        albumMeta.lyricist !== undefined && albumMeta.lyricist.trim() !== ''
          ? albumMeta.lyricist
          : item.metadata.lyricist,
      trackNumber: autoNumber ? idx + 1 : item.metadata.trackNumber,
      trackTotal: total,
    },
  }));
}

export function applyMasteringToAll(
  items: AlbumTrackItem[],
  source: AlbumTrackItem,
  onlySelected = false
): AlbumTrackItem[] {
  return items.map((item) => {
    if (onlySelected && !item.selected) return item;
    return {
      ...item,
      audioEdit: { ...source.audioEdit },
      videoEdit: { ...source.videoEdit },
    };
  });
}

export function autoNumberAlbumTracks(items: AlbumTrackItem[]): AlbumTrackItem[] {
  const total = items.length;
  return items.map((item, idx) => ({
    ...item,
    metadata: {
      ...item.metadata,
      trackNumber: idx + 1,
      trackTotal: total,
    },
  }));
}

export function resolveTrackOutputFormat(
  item: AlbumTrackItem,
  options: AlbumBatchExportOptions
): AlbumFormatSpec {
  const audioSpec =
    ALBUM_AUDIO_FORMATS.find((f) => f.id === options.audioFormat) ?? ALBUM_AUDIO_FORMATS[0];
  const videoSpec =
    ALBUM_VIDEO_FORMATS.find((f) => f.id === options.videoFormat) ?? ALBUM_VIDEO_FORMATS[0];

  if (item.kind === 'video') return videoSpec;
  if (item.kind === 'image') {
    return options.convertPicturesToVideo
      ? videoSpec
      : {
          id: 'mp4-h264',
          label: 'PNG Image Pass-Through',
          ext: 'png',
          mime: 'image/png',
          kind: 'video',
          approxKbps: 2000,
          supportsAttachedCover: false,
        };
  }
  if (options.convertAudioWithCoverToVideo) return videoSpec;
  return audioSpec;
}

export function buildAlbumTrackFfmpegMetadataArgs(item: AlbumTrackItem): string[] {
  const m = item.metadata;
  const fullArtist =
    m.featuredArtists && m.featuredArtists.trim()
      ? `${sanitizeMetadataValue(m.artist)} feat. ${sanitizeMetadataValue(m.featuredArtists)}`
      : sanitizeMetadataValue(m.artist);
  const pairs: Array<[string, string]> = [
    ['title', sanitizeMetadataValue(m.title)],
    ['artist', fullArtist],
    ['album', sanitizeMetadataValue(m.album)],
    ['album_artist', sanitizeMetadataValue(m.albumArtist)],
    ['track', `${Math.max(1, Math.floor(m.trackNumber || 1))}/${Math.max(1, Math.floor(m.trackTotal || 1))}`],
    ['disc', `${Math.max(1, Math.floor(m.discNumber || 1))}/${Math.max(1, Math.floor(m.discTotal || 1))}`],
    ['date', sanitizeMetadataValue(m.year, 16)],
    ['genre', sanitizeMetadataValue(m.genre, 80)],
    ['composer', sanitizeMetadataValue(m.composer, 120)],
    ['lyricist', sanitizeMetadataValue(m.lyricist || '', 120)],
    ['producer', sanitizeMetadataValue(m.producer || '', 120)],
    ['publisher', sanitizeMetadataValue(m.publisher, 120)],
    ['copyright', sanitizeMetadataValue(m.copyright, 160)],
    ['comment', sanitizeMetadataValue(m.comment, 240)],
    ['language', sanitizeMetadataValue(m.language || '', 32)],
    ['UPC', sanitizeMetadataValue(m.upc || '', 24)],
    ['CATALOGNUMBER', sanitizeMetadataValue(m.catalogNumber || '', 48)],
    ['TBPM', m.bpm && Number.isFinite(m.bpm) ? String(Math.round(clampNum(m.bpm, 30, 300, 120))) : ''],
    ['TKEY', sanitizeMetadataValue(m.musicalKey, 24)],
    ['TSRC', sanitizeMetadataValue(m.isrc, 24)],
  ];

  const args: string[] = [];
  for (const [k, v] of pairs) {
    if (v) {
      args.push('-metadata', `${k}=${v}`);
    }
  }
  return args;
}

export interface ResolvedAlbumTrimWindow {
  hasCustomTrim: boolean;
  startSec: number;
  endSec: number;
  effectiveDurationSec: number;
  ffmpegTrimArgs: string[];
}

/**
 * Determines whether a track was intentionally trimmed by the user versus left at full length.
 * When untrimmed, returns NO `-ss`/`-t` FFmpeg arguments so full-length songs are NEVER truncated
 * to a fallback 180s (3:00) duration.
 */
export function resolveAlbumTrackTrimWindow(
  item: Pick<AlbumTrackItem, 'kind' | 'durationSec' | 'trimStartSec' | 'trimEndSec'>,
  probedActualDurationSec?: number | null
): ResolvedAlbumTrimWindow {
  if (item.kind === 'image') {
    return {
      hasCustomTrim: false,
      startSec: 0,
      endSec: item.durationSec,
      effectiveDurationSec: item.durationSec,
      ffmpegTrimArgs: [],
    };
  }

  const clientDuration = Number.isFinite(item.durationSec) && item.durationSec > 0 ? item.durationSec : 0;
  const actualDuration =
    typeof probedActualDurationSec === 'number' &&
    Number.isFinite(probedActualDurationSec) &&
    probedActualDurationSec > 0.2
      ? probedActualDurationSec
      : clientDuration > 0
        ? clientDuration
        : 0;

  const rawStart = Number.isFinite(item.trimStartSec) ? Math.max(0, item.trimStartSec) : 0;
  const rawEnd = Number.isFinite(item.trimEndSec) && item.trimEndSec > 0 ? item.trimEndSec : clientDuration;

  const hasCustomTrimStart = rawStart > 0.05;
  const hasCustomTrimEnd = clientDuration > 0.2 && rawEnd > 0.2 && rawEnd < clientDuration - 0.15;

  if (!hasCustomTrimStart && !hasCustomTrimEnd) {
    const fullDur = actualDuration > 0 ? Number(actualDuration.toFixed(3)) : Number(clientDuration.toFixed(3));
    return {
      hasCustomTrim: false,
      startSec: 0,
      endSec: fullDur,
      effectiveDurationSec: fullDur,
      ffmpegTrimArgs: [],
    };
  }

  const maxDur = actualDuration > 0 ? actualDuration : Math.max(clientDuration, rawEnd, 0.5);
  const clampedStart = Number(clampNum(rawStart, 0, Math.max(0, maxDur - 0.2), 0).toFixed(3));
  const clampedEnd = hasCustomTrimEnd
    ? Number(clampNum(rawEnd, clampedStart + 0.2, maxDur, maxDur).toFixed(3))
    : Number(maxDur.toFixed(3));
  const trimDur = Number(Math.max(0.2, clampedEnd - clampedStart).toFixed(3));

  const ffmpegTrimArgs: string[] = [];
  if (hasCustomTrimStart) {
    ffmpegTrimArgs.push('-ss', clampedStart.toFixed(3));
  }
  if (hasCustomTrimEnd) {
    ffmpegTrimArgs.push('-t', trimDur.toFixed(3));
  }

  return {
    hasCustomTrim: true,
    startSec: clampedStart,
    endSec: clampedEnd,
    effectiveDurationSec: trimDur,
    ffmpegTrimArgs,
  };
}

/**
 * Builds strict FFmpeg metadata-scrubbing arguments that strip all container tags,
 * stream-level tags, chapters, encoder/Lavf signatures, ID3v1 leftovers, and AI provenance headers.
 */
export function buildAlbumDeepScrubFfmpegArgs(
  options: Pick<AlbumBatchExportOptions, 'stripSourceJunkTags' | 'stripEncoderAndChapters'>,
  outputFormatId: string
): string[] {
  if (!options.stripSourceJunkTags) return [];
  const args: string[] = ['-map_metadata', '-1', '-map_metadata:s:a', '-1', '-map_chapters', '-1'];
  if (options.stripEncoderAndChapters !== false) {
    args.push('-fflags', '+bitexact', '-flags:a', '+bitexact');
    // Explicitly blank common encoder/software tags that muxers otherwise auto-populate
    args.push('-metadata', 'encoder=', '-metadata', 'encoded_by=', '-metadata', 'software=');
    if (outputFormatId === 'mp3-320') {
      args.push('-write_id3v1', '0', '-write_xing', '0');
    } else if (outputFormatId === 'wav') {
      args.push('-write_bext', '0');
    }
  }
  return args;
}

export function buildAlbumAudioFilterChain(item: AlbumTrackItem): string {
  const a = item.audioEdit;
  const filters: string[] = [];

  const hp = clampNum(a.highPassHz, 0, 250, 0);
  if (hp >= 15) filters.push(`highpass=f=${hp.toFixed(0)}`);

  const lp = clampNum(a.lowPassHz, 0, 20000, 0);
  if (lp >= 4000) filters.push(`lowpass=f=${lp.toFixed(0)}`);

  if (a.noiseReduction) {
    filters.push('afftdn=nf=-25');
  }

  const bass = clampNum(a.bassDb, -12, 12, 0);
  if (Math.abs(bass) >= 0.2) {
    filters.push(`equalizer=f=90:t=q:w=1.0:g=${bass.toFixed(1)}`);
  }
  const mid = clampNum(a.midDb, -12, 12, 0);
  if (Math.abs(mid) >= 0.2) {
    filters.push(`equalizer=f=1200:t=q:w=1.2:g=${mid.toFixed(1)}`);
  }
  const treble = clampNum(a.trebleDb, -12, 12, 0);
  if (Math.abs(treble) >= 0.2) {
    filters.push(`equalizer=f=8500:t=q:w=1.0:g=${treble.toFixed(1)}`);
  }

  if (a.deEsser) {
    filters.push('equalizer=f=6800:t=q:w=2.4:g=-3.5');
  }

  if (a.compressor) {
    const ratio = clampNum(a.compressorRatio, 1.5, 12, 3);
    filters.push(`acompressor=threshold=-16dB:ratio=${ratio.toFixed(1)}:attack=12:release=140`);
  }

  const width = clampNum(a.stereoWidthPct, 0, 200, 100);
  if (Math.abs(width - 100) >= 3) {
    filters.push(`extrastereo=m=${(width / 100).toFixed(2)}`);
  }

  const gain = clampNum(a.gainDb, -24, 18, 0);
  if (Math.abs(gain) >= 0.2) {
    filters.push(`volume=${gain.toFixed(1)}dB`);
  }

  const speed = clampNum(a.speed, 0.5, 2.0, 1);
  if (Math.abs(speed - 1) >= 0.01) {
    filters.push(`atempo=${speed.toFixed(3)}`);
  }

  const effDur = computeTrimmedDurationSec(item);
  const fadeIn = clampNum(a.fadeInSec, 0, Math.min(15, effDur * 0.45), 0);
  const fadeOut = clampNum(a.fadeOutSec, 0, Math.min(15, effDur * 0.45), 0);
  if (fadeIn > 0.05) {
    filters.push(`afade=t=in:st=0:d=${fadeIn.toFixed(2)}`);
  }
  if (fadeOut > 0.05) {
    const outStart = Math.max(0, effDur - fadeOut);
    filters.push(`afade=t=out:st=${outStart.toFixed(2)}:d=${fadeOut.toFixed(2)}`);
  }

  if (a.normalize) {
    const targetI = clampNum(a.loudnessLufs, -24, -6, -14);
    const tp = clampNum(a.truePeakDbtp, -3, -0.1, -1.0);
    filters.push(`loudnorm=I=${targetI.toFixed(1)}:TP=${tp.toFixed(1)}:LRA=11`);
  }

  return filters.join(',');
}

export function buildAlbumVideoFilterChain(item: AlbumTrackItem): string {
  const v = item.videoEdit;
  const filters: string[] = [];

  if (v.deinterlace) filters.push('yadif=mode=0:parity=-1:deint=0');
  if (v.denoise) filters.push('hqdn3d=3:2:4:3');

  const w = Math.max(320, Math.min(3840, Math.round(v.width / 2) * 2));
  const h = Math.max(240, Math.min(2160, Math.round(v.height / 2) * 2));
  filters.push(`scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black`);

  let brightness = clampNum(v.brightness, -0.5, 0.5, 0);
  let contrast = clampNum(v.contrast, 0.5, 2.0, 1);
  let saturation = clampNum(v.saturation, 0, 2.5, 1);
  let gamma = clampNum(v.gamma, 0.5, 2.0, 1);

  if (v.colorPreset === 'cinema-teal') {
    contrast = Math.min(2, contrast * 1.12);
    saturation = Math.min(2.5, saturation * 1.1);
  } else if (v.colorPreset === 'vivid-hdr') {
    contrast = Math.min(2, contrast * 1.16);
    saturation = Math.min(2.5, saturation * 1.28);
  } else if (v.colorPreset === 'noir-mono') {
    saturation = 0;
    contrast = Math.min(2, contrast * 1.22);
  } else if (v.colorPreset === 'warm-film') {
    gamma = Math.min(2, gamma * 1.06);
    saturation = Math.min(2.5, saturation * 1.08);
  } else if (v.colorPreset === 'neon-night') {
    brightness = Math.max(-0.5, brightness - 0.04);
    contrast = Math.min(2, contrast * 1.18);
    saturation = Math.min(2.5, saturation * 1.35);
  }

  if (
    Math.abs(brightness) >= 0.01 ||
    Math.abs(contrast - 1) >= 0.02 ||
    Math.abs(saturation - 1) >= 0.02 ||
    Math.abs(gamma - 1) >= 0.02
  ) {
    filters.push(
      `eq=brightness=${brightness.toFixed(2)}:contrast=${contrast.toFixed(2)}:saturation=${saturation.toFixed(2)}:gamma=${gamma.toFixed(2)}`
    );
  }

  const sharp = clampNum(v.sharpen, 0, 2, 0);
  if (sharp >= 0.1) {
    filters.push(`unsharp=5:5:${sharp.toFixed(2)}:5:5:0.0`);
  }

  const speed = clampNum(item.audioEdit.speed, 0.5, 2.0, 1);
  if (Math.abs(speed - 1) >= 0.01) {
    filters.push(`setpts=${(1 / speed).toFixed(4)}*PTS`);
  }

  const fps = clampNum(v.fps, 15, 60, 30);
  filters.push(`fps=${fps}`);

  return filters.join(',');
}

export function generateAlbumM3u8(
  albumMeta: AlbumMetadata,
  items: AlbumTrackItem[],
  options: AlbumBatchExportOptions
): string {
  const lines = [
    '#EXTM3U',
    `#PLAYLIST:${sanitizeMetadataValue(albumMeta.albumTitle || 'TRGVC Album')}`,
  ];
  for (const item of items) {
    if (!item.selected) continue;
    const spec = resolveTrackOutputFormat(item, options);
    const outName = buildSanitizedTrackFilename(item, options.filenamePattern, spec.ext);
    const dur = Math.max(1, Math.round(computeTrimmedDurationSec(item)));
    const artist = sanitizeMetadataValue(item.metadata.artist || albumMeta.albumArtist);
    const title = sanitizeMetadataValue(item.metadata.title || item.filename);
    lines.push(`#EXTINF:${dur},${artist} - ${title}`);
    lines.push(outName);
  }
  return `${lines.join('\n')}\n`;
}

export function generateAlbumCueSheet(
  albumMeta: AlbumMetadata,
  items: AlbumTrackItem[],
  options: AlbumBatchExportOptions
): string {
  const safeQuote = (v: string) => sanitizeMetadataValue(v, 140).replace(/"/g, "'");
  const lines: string[] = [
    `REM GENRE "${safeQuote(albumMeta.genre || 'Electronic')}"`,
    `REM DATE ${sanitizeMetadataValue(albumMeta.year || '2026', 8)}`,
    `REM COMMENT "${safeQuote(albumMeta.comment || 'TRGVC Studio Master')}"`,
    `PERFORMER "${safeQuote(albumMeta.albumArtist || 'TRGVC')}"`,
    `TITLE "${safeQuote(albumMeta.albumTitle || 'Album')}"`,
  ];

  let trackNum = 0;
  for (const item of items) {
    if (!item.selected) continue;
    trackNum += 1;
    const spec = resolveTrackOutputFormat(item, options);
    const outName = buildSanitizedTrackFilename(item, options.filenamePattern, spec.ext);
    const fileType = spec.ext === 'mp3' ? 'MP3' : 'WAVE';
    lines.push(`FILE "${safeQuote(outName)}" ${fileType}`);
    lines.push(`  TRACK ${String(trackNum).padStart(2, '0')} AUDIO`);
    lines.push(`    TITLE "${safeQuote(item.metadata.title || item.filename)}"`);
    lines.push(`    PERFORMER "${safeQuote(item.metadata.artist || albumMeta.albumArtist)}"`);
    if (item.metadata.isrc) {
      lines.push(`    ISRC ${sanitizeMetadataValue(item.metadata.isrc, 16)}`);
    }
    lines.push('    INDEX 01 00:00:00');
  }
  return `${lines.join('\n')}\n`;
}

export interface AlbumBatchExportEstimate {
  selectedCount: number;
  audioCount: number;
  videoCount: number;
  imageCount: number;
  totalDurationSec: number;
  estimatedTotalMb: number;
  estimatedWallTimeSec: number;
}

export function estimateAlbumBatchExportPlan(
  items: AlbumTrackItem[],
  options: AlbumBatchExportOptions
): AlbumBatchExportEstimate {
  const selected = items.filter((i) => i.selected);
  let audioCount = 0;
  let videoCount = 0;
  let imageCount = 0;
  let totalDurationSec = 0;
  let totalKb = 0;
  let totalWorkSec = 0;

  for (const item of selected) {
    if (item.kind === 'audio') audioCount += 1;
    else if (item.kind === 'video') videoCount += 1;
    else imageCount += 1;

    const dur = computeTrimmedDurationSec(item);
    totalDurationSec += dur;
    const spec = resolveTrackOutputFormat(item, options);
    totalKb += (spec.approxKbps * dur) / 8;
    const speedFactor = spec.kind === 'video' ? (options.hwAccel === 'cpu' ? 0.35 : 0.14) : 0.04;
    totalWorkSec += Math.max(1.2, dur * speedFactor);
  }

  const workers = Math.max(1, options.concurrency || 2);
  return {
    selectedCount: selected.length,
    audioCount,
    videoCount,
    imageCount,
    totalDurationSec: Number(totalDurationSec.toFixed(1)),
    estimatedTotalMb: Number((totalKb / 1024).toFixed(1)),
    estimatedWallTimeSec: Math.max(1, Math.round(totalWorkSec / workers)),
  };
}

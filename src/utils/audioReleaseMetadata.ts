/**
 * Official Audio Release Metadata Engine (DDEX / Spotify / Apple Music / DistroKid / ID3 / RIFF WAV).
 * Pure TypeScript module — zero React/DOM dependencies for fast deterministic unit testing.
 */

export type ReleaseTypeId = 'Single' | 'EP' | 'Album' | 'Compilation' | 'Soundtrack';

export type TrackVersionMixId =
  | 'Original Mix'
  | 'Radio Edit'
  | 'Extended Mix'
  | 'Acoustic'
  | 'Instrumental'
  | 'Live'
  | 'Remix'
  | 'Remastered'
  | 'VIP Mix'
  | 'A Cappella';

export type ExplicitAdvisoryId = 'not-explicit' | 'clean' | 'explicit';

export type ReleaseLicenseTypeId =
  | 'All Rights Reserved'
  | 'CC BY 4.0'
  | 'CC BY-NC 4.0'
  | 'Sync Ready / Commercial License';

export interface AudioReleaseMetadata {
  // Core Track & Release Identity
  trackTitle: string;
  versionMix: TrackVersionMixId;
  primaryArtist: string;
  featuredArtists: string;
  albumTitle: string;
  releaseType: ReleaseTypeId;
  trackNumber: number;
  totalTracks: number;
  discNumber: number;
  totalDiscs: number;
  releaseDate: string; // YYYY-MM-DD
  originalYear: string; // YYYY
  language: string;

  // Industry Codes, Rights & Distribution
  isrc: string; // CC-XXX-YY-NNNNN
  upcEan: string; // 12-digit UPC or 13-digit EAN
  catalogNumber: string;
  recordLabel: string;
  publisher: string;
  distributor: string;
  proAffiliation: string; // ASCAP, BMI, ARTISJUS, PRS, GEMA, etc.
  territory: string;
  pLine: string; // ℗ 2026 Label / Artist
  cLine: string; // © 2026 Publisher / Artist
  explicitAdvisory: ExplicitAdvisoryId;
  licenseType: ReleaseLicenseTypeId;

  // Musical Classification & Production Credits
  primaryGenre: string;
  subgenre: string;
  mood: string;
  bpm: number | null;
  musicalKey: string;
  composer: string;
  lyricist: string;
  producer: string;
  mixingEngineer: string;
  masteringEngineer: string;
  recordingStudio: string;
  notes: string;

  // Official Cover Art Specs (3000x3000 1:1 RGB recommended)
  coverArtDataUrl: string | null;
  coverArtName: string;
  coverArtWidth: number;
  coverArtHeight: number;
}

export const RELEASE_TYPE_OPTIONS: ReadonlyArray<ReleaseTypeId> = [
  'Single',
  'EP',
  'Album',
  'Compilation',
  'Soundtrack',
];

export const TRACK_VERSION_MIX_OPTIONS: ReadonlyArray<TrackVersionMixId> = [
  'Original Mix',
  'Radio Edit',
  'Extended Mix',
  'Acoustic',
  'Instrumental',
  'Live',
  'Remix',
  'Remastered',
  'VIP Mix',
  'A Cappella',
];

export const PRIMARY_GENRE_OPTIONS: ReadonlyArray<string> = [
  'Electronic',
  'Pop',
  'Hip-Hop / Rap',
  'R&B / Soul',
  'Rock',
  'Alternative / Indie',
  'House / Techno',
  'Synthwave / Retrowave',
  'Drum & Bass',
  'Ambient / Chillout',
  'Lo-Fi / Instrumental',
  'Classical / Orchestral',
  'Jazz',
  'Metal',
  'Folk / Acoustic',
  'Latin',
  'Afrobeats',
  'Soundtrack / Film Score',
];

export const PRO_AFFILIATION_OPTIONS: ReadonlyArray<string> = [
  'None / Independent',
  'ASCAP (US)',
  'BMI (US)',
  'SESAC (US)',
  'PRS for Music (UK)',
  'GEMA (DE)',
  'ARTISJUS (HU)',
  'SACEM (FR)',
  'SOCAN (CA)',
  'JASRAC (JP)',
  'APRA AMCOS (AU)',
];

export const RELEASE_LANGUAGE_OPTIONS: ReadonlyArray<string> = [
  'English',
  'Hungarian',
  'Spanish',
  'German',
  'French',
  'Italian',
  'Portuguese',
  'Japanese',
  'Korean',
  'Instrumental (No Lyrics)',
];

export function createDefaultReleaseMetadata(
  overrides?: Partial<AudioReleaseMetadata>
): AudioReleaseMetadata {
  const year = String(new Date().getFullYear());
  return {
    trackTitle: '',
    versionMix: 'Original Mix',
    primaryArtist: '',
    featuredArtists: '',
    albumTitle: '',
    releaseType: 'Single',
    trackNumber: 1,
    totalTracks: 1,
    discNumber: 1,
    totalDiscs: 1,
    releaseDate: '',
    originalYear: year,
    language: 'English',

    isrc: '',
    upcEan: '',
    catalogNumber: '',
    recordLabel: '',
    publisher: '',
    distributor: '',
    proAffiliation: 'None / Independent',
    territory: 'Worldwide',
    pLine: '',
    cLine: '',
    explicitAdvisory: 'not-explicit',
    licenseType: 'All Rights Reserved',

    primaryGenre: 'Electronic',
    subgenre: '',
    mood: '',
    bpm: null,
    musicalKey: '',
    composer: '',
    lyricist: '',
    producer: '',
    mixingEngineer: '',
    masteringEngineer: '',
    recordingStudio: '',
    notes: '',

    coverArtDataUrl: null,
    coverArtName: '',
    coverArtWidth: 0,
    coverArtHeight: 0,
    ...overrides,
  };
}

/**
 * Normalizes an ISRC string into standard hyphenated ISO 3901 format: CC-XXX-YY-NNNNN.
 */
export function formatIsrcCode(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  if (clean.length <= 2) return clean;
  if (clean.length <= 5) return `${clean.slice(0, 2)}-${clean.slice(2)}`;
  if (clean.length <= 7) return `${clean.slice(0, 2)}-${clean.slice(2, 5)}-${clean.slice(5)}`;
  return `${clean.slice(0, 2)}-${clean.slice(2, 5)}-${clean.slice(5, 7)}-${clean.slice(7)}`;
}

export interface CodeValidationResult {
  valid: boolean;
  empty: boolean;
  normalized: string;
  message: string;
}

/**
 * Validates ISO 3901 ISRC format: 2-letter country + 3-char registrant + 2-digit year + 5-digit designation.
 */
export function validateIsrc(raw: string): CodeValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, empty: true, normalized: '', message: 'ISRC not assigned yet' };
  }
  const compact = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const normalized = formatIsrcCode(compact);
  const pattern = /^[A-Z]{2}[A-Z0-9]{3}[0-9]{2}[0-9]{5}$/;
  if (!pattern.test(compact)) {
    return {
      valid: false,
      empty: false,
      normalized,
      message: 'Must follow CC-XXX-YY-NNNNN (12 chars, e.g. US-TRG-26-00001)',
    };
  }
  return {
    valid: true,
    empty: false,
    normalized,
    message: 'Valid ISO 3901 ISRC',
  };
}

/**
 * Generates a structurally valid draft ISRC for internal catalog prep (registrant prefix TRG).
 */
export function generateDraftIsrc(
  countryCode = 'US',
  registrantCode = 'TRG',
  year?: number,
  serial?: number
): string {
  const cc = countryCode.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2).padEnd(2, 'X');
  const reg = registrantCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3).padEnd(3, '0');
  const yy = String((year ?? new Date().getFullYear()) % 100).padStart(2, '0');
  const num =
    serial !== undefined
      ? Math.abs(Math.floor(serial)) % 100000
      : Math.floor(10000 + Math.random() * 89999);
  const nnnnn = String(num).padStart(5, '0');
  return `${cc}-${reg}-${yy}-${nnnnn}`;
}

/**
 * Validates a 12-digit UPC-A or 13-digit EAN-13 barcode using the GS1 Mod-10 check digit algorithm.
 */
export function validateUpcEan(raw: string): CodeValidationResult {
  const digits = raw.replace(/\D/g, '');
  if (!digits) {
    return { valid: false, empty: true, normalized: '', message: 'UPC / EAN optional for singles' };
  }
  if (digits.length !== 12 && digits.length !== 13) {
    return {
      valid: false,
      empty: false,
      normalized: digits,
      message: 'UPC must be 12 digits or EAN must be 13 digits',
    };
  }
  // GS1 check digit calculation from right to left (excluding last check digit)
  let sum = 0;
  const payloadLen = digits.length - 1;
  for (let i = 0; i < payloadLen; i++) {
    const d = Number(digits[payloadLen - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  const expectedCheck = (10 - (sum % 10)) % 10;
  const actualCheck = Number(digits[payloadLen]);
  if (expectedCheck !== actualCheck) {
    return {
      valid: false,
      empty: false,
      normalized: digits,
      message: `Invalid GS1 check digit (expected ${expectedCheck}, got ${actualCheck})`,
    };
  }
  return {
    valid: true,
    empty: false,
    normalized: digits,
    message: digits.length === 12 ? 'Valid 12-digit UPC-A' : 'Valid 13-digit EAN-13',
  };
}

export interface ReleaseChecklistItem {
  id: string;
  label: string;
  status: 'ready' | 'warning' | 'missing';
  detail: string;
}

export interface ReleaseReadinessReport {
  readyCount: number;
  totalCount: number;
  isDistributionReady: boolean;
  items: ReleaseChecklistItem[];
}

export function evaluateReleaseReadiness(
  meta: AudioReleaseMetadata,
  context: {
    hasAudio: boolean;
    loudnessNormalized: boolean;
    loudnessTargetLufs?: number;
    hasLyrics: boolean;
  }
): ReleaseReadinessReport {
  const items: ReleaseChecklistItem[] = [];

  // 1. Audio Master Loaded
  items.push({
    id: 'audio-master',
    label: 'Master Audio Loaded',
    status: context.hasAudio ? 'ready' : 'missing',
    detail: context.hasAudio
      ? 'Master audio file ready for export'
      : 'Import a WAV, FLAC, or MP3 track first',
  });

  // 2. Title & Primary Artist
  const hasCoreIdentity = Boolean(meta.trackTitle.trim() && meta.primaryArtist.trim());
  items.push({
    id: 'identity',
    label: 'Track Title & Primary Artist',
    status: hasCoreIdentity ? 'ready' : 'missing',
    detail: hasCoreIdentity
      ? `${meta.primaryArtist.trim()} — ${meta.trackTitle.trim()}`
      : 'Required by all streaming platforms',
  });

  // 3. ISRC Code
  const isrcCheck = validateIsrc(meta.isrc);
  items.push({
    id: 'isrc',
    label: 'ISRC Recording Code',
    status: isrcCheck.valid ? 'ready' : isrcCheck.empty ? 'warning' : 'missing',
    detail: isrcCheck.valid
      ? isrcCheck.normalized
      : isrcCheck.empty
        ? 'Assign your ISRC or let your distributor generate one'
        : isrcCheck.message,
  });

  // 4. UPC / EAN Barcode
  const upcCheck = validateUpcEan(meta.upcEan);
  items.push({
    id: 'upc',
    label: 'UPC / EAN Release Barcode',
    status: upcCheck.valid ? 'ready' : upcCheck.empty ? 'warning' : 'missing',
    detail: upcCheck.valid
      ? `${upcCheck.normalized} (${upcCheck.message})`
      : upcCheck.empty
        ? 'Recommended for official album/single releases'
        : upcCheck.message,
  });

  // 5. Copyright Lines (℗ and ©)
  const hasRights = Boolean(meta.pLine.trim() && meta.cLine.trim());
  items.push({
    id: 'copyright',
    label: 'Copyright Lines (℗ & ©)',
    status: hasRights ? 'ready' : meta.pLine.trim() || meta.cLine.trim() ? 'warning' : 'missing',
    detail: hasRights
      ? 'Both master (℗) and composition (©) lines set'
      : 'Set both ℗ Phonographic and © Composition copyright lines',
  });

  // 6. Credits (Composer / Producer)
  const hasCredits = Boolean(meta.composer.trim() || meta.producer.trim());
  items.push({
    id: 'credits',
    label: 'Songwriter & Producer Credits',
    status: hasCredits ? 'ready' : 'warning',
    detail: hasCredits
      ? [meta.composer && `Composer: ${meta.composer}`, meta.producer && `Producer: ${meta.producer}`]
          .filter(Boolean)
          .join(' · ')
      : 'Add Composer / Lyricist / Producer for Apple Music & Spotify credits',
  });

  // 7. Official Cover Art (3000x3000 1:1)
  const hasCover = Boolean(meta.coverArtDataUrl);
  const isSquare =
    hasCover &&
    meta.coverArtWidth > 0 &&
    Math.abs(meta.coverArtWidth - meta.coverArtHeight) <= 2;
  const isHiRes = isSquare && meta.coverArtWidth >= 3000;
  items.push({
    id: 'cover-art',
    label: 'Cover Artwork (3000×3000 1:1)',
    status: isHiRes ? 'ready' : hasCover ? 'warning' : 'missing',
    detail: isHiRes
      ? `${meta.coverArtWidth}×${meta.coverArtHeight} px · Meets Apple & Spotify spec`
      : hasCover
        ? `${meta.coverArtWidth}×${meta.coverArtHeight} px · Recommend 3000×3000 square (1:1)`
        : 'Upload square cover art (minimum 1400×1400, ideal 3000×3000)',
  });

  // 8. Streaming Loudness Compliance
  items.push({
    id: 'loudness',
    label: 'Streaming Loudness Target',
    status: context.loudnessNormalized ? 'ready' : 'warning',
    detail: context.loudnessNormalized
      ? `Normalized to ${context.loudnessTargetLufs ?? -14} LUFS`
      : 'Enable Loudness Normalize (-14 LUFS) in Mastering',
  });

  // 9. Lyrics / Instrumental Declaration
  const isInstrumental = meta.language.toLowerCase().includes('instrumental');
  items.push({
    id: 'lyrics',
    label: 'Synced Lyrics / Instrumental',
    status: context.hasLyrics || isInstrumental ? 'ready' : 'warning',
    detail: isInstrumental
      ? 'Marked as Instrumental'
      : context.hasLyrics
        ? 'Time-synced lyrics attached for Musixmatch / Apple Music'
        : 'Add synced lyrics or mark language as Instrumental',
  });

  const readyCount = items.filter((item) => item.status === 'ready').length;
  const missingCount = items.filter((item) => item.status === 'missing').length;

  return {
    readyCount,
    totalCount: items.length,
    isDistributionReady: missingCount === 0 && hasCoreIdentity && context.hasAudio,
    items,
  };
}

/**
 * Generates a structured DDEX-inspired JSON release manifest for distributors & archives.
 */
export function buildDdexReleaseJson(
  meta: AudioReleaseMetadata,
  durationSec = 0
): string {
  const payload = {
    schema: 'trgvc.audio.release.v1',
    generatedAt: new Date().toISOString(),
    release: {
      title: meta.albumTitle.trim() || meta.trackTitle.trim() || 'Untitled Release',
      releaseType: meta.releaseType,
      releaseDate: meta.releaseDate || null,
      originalYear: meta.originalYear || null,
      upcEan: validateUpcEan(meta.upcEan).normalized || null,
      catalogNumber: meta.catalogNumber.trim() || null,
      recordLabel: meta.recordLabel.trim() || null,
      publisher: meta.publisher.trim() || null,
      distributor: meta.distributor.trim() || null,
      territory: meta.territory.trim() || 'Worldwide',
      pLine: meta.pLine.trim() || null,
      cLine: meta.cLine.trim() || null,
      licenseType: meta.licenseType,
      coverArt: meta.coverArtName
        ? {
            fileName: meta.coverArtName,
            width: meta.coverArtWidth,
            height: meta.coverArtHeight,
          }
        : null,
    },
    track: {
      title: meta.trackTitle.trim() || 'Untitled Track',
      versionMix: meta.versionMix,
      primaryArtist: meta.primaryArtist.trim() || 'Unknown Artist',
      featuredArtists: meta.featuredArtists
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      isrc: validateIsrc(meta.isrc).normalized || null,
      trackNumber: meta.trackNumber,
      totalTracks: meta.totalTracks,
      discNumber: meta.discNumber,
      totalDiscs: meta.totalDiscs,
      durationSec: Number(durationSec.toFixed(2)),
      language: meta.language,
      explicitAdvisory: meta.explicitAdvisory,
      genre: {
        primary: meta.primaryGenre,
        subgenre: meta.subgenre.trim() || null,
        mood: meta.mood.trim() || null,
      },
      musicalAnalysis: {
        bpm: meta.bpm,
        musicalKey: meta.musicalKey.trim() || null,
      },
      credits: {
        composer: meta.composer.trim() || null,
        lyricist: meta.lyricist.trim() || null,
        producer: meta.producer.trim() || null,
        mixingEngineer: meta.mixingEngineer.trim() || null,
        masteringEngineer: meta.masteringEngineer.trim() || null,
        recordingStudio: meta.recordingStudio.trim() || null,
        proAffiliation: meta.proAffiliation,
      },
      notes: meta.notes.trim() || null,
    },
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Generates an official plain-text Release & PRO Cue Sheet for labels and distributors.
 */
export function buildReleaseCueSheetText(
  meta: AudioReleaseMetadata,
  durationSec = 0
): string {
  const mins = Math.floor(durationSec / 60);
  const secs = Math.floor(durationSec % 60);
  const durLabel = durationSec > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : 'N/A';

  const lines = [
    'TRGVC STUDIO — OFFICIAL AUDIO RELEASE METADATA SHEET',
    '====================================================',
    `Track Title:        ${meta.trackTitle || 'Untitled'} (${meta.versionMix})`,
    `Primary Artist:     ${meta.primaryArtist || '—'}`,
    `Featured Artist(s): ${meta.featuredArtists || '—'}`,
    `Album / Release:    ${meta.albumTitle || meta.trackTitle || '—'} [${meta.releaseType}]`,
    `Track / Disc:       Track ${meta.trackNumber} of ${meta.totalTracks} · Disc ${meta.discNumber} of ${meta.totalDiscs}`,
    `Duration:           ${durLabel}`,
    `Release Date:       ${meta.releaseDate || 'TBD'} (Original Year: ${meta.originalYear || '—'})`,
    `Language:           ${meta.language}`,
    `Parental Advisory:  ${meta.explicitAdvisory.toUpperCase()}`,
    '',
    'INDUSTRY CODES & RIGHTS',
    '-----------------------',
    `ISRC:               ${formatIsrcCode(meta.isrc) || '—'}`,
    `UPC / EAN:          ${meta.upcEan.replace(/\D/g, '') || '—'}`,
    `Catalog Number:     ${meta.catalogNumber || '—'}`,
    `Record Label:       ${meta.recordLabel || '—'}`,
    `Publisher:          ${meta.publisher || '—'}`,
    `Distributor:        ${meta.distributor || '—'}`,
    `PRO Affiliation:    ${meta.proAffiliation}`,
    `Territory:          ${meta.territory || 'Worldwide'}`,
    `℗ Master Rights:    ${meta.pLine || '—'}`,
    `© Composition:      ${meta.cLine || '—'}`,
    `License:            ${meta.licenseType}`,
    '',
    'GENRE & PRODUCTION CREDITS',
    '--------------------------',
    `Genre / Subgenre:   ${meta.primaryGenre}${meta.subgenre ? ` / ${meta.subgenre}` : ''}`,
    `Mood / Vibe:        ${meta.mood || '—'}`,
    `Tempo / Key:        ${meta.bpm ? `${Math.round(meta.bpm)} BPM` : '—'} · ${meta.musicalKey || '—'}`,
    `Composer(s):        ${meta.composer || '—'}`,
    `Lyricist(s):        ${meta.lyricist || '—'}`,
    `Producer(s):        ${meta.producer || '—'}`,
    `Mixing Engineer:    ${meta.mixingEngineer || '—'}`,
    `Mastering Engineer: ${meta.masteringEngineer || '—'}`,
    `Recording Studio:   ${meta.recordingStudio || '—'}`,
    `Cover Artwork:      ${meta.coverArtName ? `${meta.coverArtName} (${meta.coverArtWidth}x${meta.coverArtHeight})` : 'Not attached'}`,
  ];
  if (meta.notes.trim()) {
    lines.push('', 'RELEASE NOTES', '-------------', meta.notes.trim());
  }
  return lines.join('\n');
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Generates a 2-row CSV catalog manifest compatible with distributor bulk-upload spreadsheets.
 */
export function buildReleaseMetadataCsv(
  meta: AudioReleaseMetadata,
  durationSec = 0
): string {
  const headers = [
    'Track Title',
    'Version',
    'Primary Artist',
    'Featured Artists',
    'Album Title',
    'Release Type',
    'Track Number',
    'Total Tracks',
    'Release Date',
    'ISRC',
    'UPC/EAN',
    'Catalog Number',
    'Record Label',
    'Publisher',
    'P-Line',
    'C-Line',
    'Explicit',
    'Genre',
    'Subgenre',
    'Language',
    'BPM',
    'Key',
    'Duration (s)',
    'Composer',
    'Lyricist',
    'Producer',
    'Mixing Engineer',
    'Mastering Engineer',
    'PRO',
    'Territory',
  ];
  const values = [
    meta.trackTitle,
    meta.versionMix,
    meta.primaryArtist,
    meta.featuredArtists,
    meta.albumTitle || meta.trackTitle,
    meta.releaseType,
    String(meta.trackNumber),
    String(meta.totalTracks),
    meta.releaseDate,
    formatIsrcCode(meta.isrc),
    meta.upcEan.replace(/\D/g, ''),
    meta.catalogNumber,
    meta.recordLabel,
    meta.publisher,
    meta.pLine,
    meta.cLine,
    meta.explicitAdvisory,
    meta.primaryGenre,
    meta.subgenre,
    meta.language,
    meta.bpm ? String(Math.round(meta.bpm)) : '',
    meta.musicalKey,
    durationSec > 0 ? durationSec.toFixed(2) : '',
    meta.composer,
    meta.lyricist,
    meta.producer,
    meta.mixingEngineer,
    meta.masteringEngineer,
    meta.proAffiliation,
    meta.territory,
  ];
  return `${headers.map(escapeCsvCell).join(',')}\n${values.map(escapeCsvCell).join(',')}\n`;
}

/**
 * Appends a standard RIFF LIST/INFO metadata chunk to a PCM WAV Uint8Array and updates the RIFF header size.
 * Embeds Track Title (INAM), Artist (IART), Album (IPRD), Date (ICRD), Genre (IGNR),
 * Copyright (ICOP), ISRC (ISRC), Track # (ITRK), Engineer (IENG), and Software (ISFT).
 */
export function embedRiffInfoChunksInWav(
  wavBytes: Uint8Array,
  meta: AudioReleaseMetadata
): Uint8Array {
  if (wavBytes.byteLength < 44) return wavBytes;
  const headerStr = String.fromCharCode(wavBytes[0], wavBytes[1], wavBytes[2], wavBytes[3]);
  const waveStr = String.fromCharCode(wavBytes[8], wavBytes[9], wavBytes[10], wavBytes[11]);
  if (headerStr !== 'RIFF' || waveStr !== 'WAVE') return wavBytes;

  const encoder = new TextEncoder();
  const entries: Array<[string, string]> = [];
  const push = (id: string, val: string) => {
    const t = val.trim();
    if (t) entries.push([id, t]);
  };

  const fullTitle =
    meta.versionMix && meta.versionMix !== 'Original Mix' && meta.trackTitle.trim()
      ? `${meta.trackTitle.trim()} (${meta.versionMix})`
      : meta.trackTitle.trim();

  push('INAM', fullTitle);
  push('IART', meta.primaryArtist);
  push('IPRD', meta.albumTitle || meta.trackTitle);
  push('ICRD', meta.releaseDate || meta.originalYear);
  push('IGNR', meta.primaryGenre);
  push('ICOP', meta.pLine || meta.cLine);
  push('ISRC', validateIsrc(meta.isrc).normalized);
  push('ITRK', `${meta.trackNumber}/${meta.totalTracks}`);
  push('IENG', meta.masteringEngineer || meta.mixingEngineer);
  push('ISFT', 'TRGVC Studio');
  if (meta.notes.trim()) push('ICMT', meta.notes.trim());

  if (entries.length === 0) return wavBytes;

  // Build subchunks
  const subChunks: Uint8Array[] = [];
  let infoBodyBytes = 4; // 'INFO'
  for (const [fourCc, text] of entries) {
    const raw = encoder.encode(`${text}\0`);
    const paddedLen = raw.byteLength % 2 === 1 ? raw.byteLength + 1 : raw.byteLength;
    const chunk = new Uint8Array(8 + paddedLen);
    for (let i = 0; i < 4; i++) chunk[i] = fourCc.charCodeAt(i);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(4, raw.byteLength, true);
    chunk.set(raw, 8);
    subChunks.push(chunk);
    infoBodyBytes += chunk.byteLength;
  }

  // Ensure existing WAV payload is 2-byte aligned before appending LIST chunk
  const padOriginal = wavBytes.byteLength % 2 === 1 ? 1 : 0;
  const listTotalBytes = 8 + infoBodyBytes;
  const out = new Uint8Array(wavBytes.byteLength + padOriginal + listTotalBytes);
  out.set(wavBytes, 0);

  let offset = wavBytes.byteLength + padOriginal;
  out[offset] = 0x4c; // L
  out[offset + 1] = 0x49; // I
  out[offset + 2] = 0x53; // S
  out[offset + 3] = 0x54; // T
  const outDv = new DataView(out.buffer);
  outDv.setUint32(offset + 4, infoBodyBytes, true);
  out[offset + 8] = 0x49; // I
  out[offset + 9] = 0x4e; // N
  out[offset + 10] = 0x46; // F
  out[offset + 11] = 0x4f; // O
  offset += 12;

  for (const sub of subChunks) {
    out.set(sub, offset);
    offset += sub.byteLength;
  }

  // Update RIFF chunk size (total file length - 8)
  outDv.setUint32(4, out.byteLength - 8, true);
  return out;
}

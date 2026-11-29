/**
 * Production Large-File & Modern Codec Media Ingest Engine.
 *
 * Pure, dependency-free utilities for:
 * - Zero-RAM container & codec header inspection (MP4/MOV HEVC/H.265, 10-bit/HDR, ProRes,
 *   DNxHR, AV1, H.264, MKV, WebM, MXF, BRAW, R3D, CinemaDNG, AVI, MPEG-TS)
 * - Ingest strategy selection for 200 MB to 1 TB (70-80 GB+ raw camera masters)
 * - HTTP 206 Partial Content byte-range parsing
 * - Human-readable file size formatting (MB / GB / TB)
 */

export const PRODUCTION_MAX_FILE_SIZE_GB = 1024; // 1 TB per individual raw media file
export const PRODUCTION_MAX_FILE_SIZE_BYTES =
  PRODUCTION_MAX_FILE_SIZE_GB * 1024 * 1024 * 1024;
export const PRODUCTION_MAX_MULTI_FILES = 200;
export const CHUNKED_INGEST_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MB chunks (safe under 32 MB proxy caps)
export const SMALL_DIRECT_PROBE_MAX_BYTES = 24 * 1024 * 1024; // 24 MB single-shot threshold
export const HEADER_INSPECT_SLICE_BYTES = 2 * 1024 * 1024; // Read at most 2 MB head + 2 MB tail

export type DetectedVideoCodec =
  | 'hevc'
  | 'h264'
  | 'av1'
  | 'vp9'
  | 'vp8'
  | 'prores'
  | 'dnxhr'
  | 'braw'
  | 'r3d'
  | 'raw'
  | 'mpeg2'
  | 'unknown';

export interface VideoHeaderInspection {
  extension: string;
  container: string;
  detectedCodec: DetectedVideoCodec;
  codecDisplayLabel: string;
  likelyNeedsProxy: boolean;
  isRawOrCinemaFormat: boolean;
  isHevcFamily: boolean;
  reason: string;
}

export type MediaIngestStrategyKind =
  | 'desktop-zero-copy-direct'
  | 'desktop-zero-copy-proxy'
  | 'browser-direct'
  | 'chunked-proxy'
  | 'local-metadata-only';

export interface MediaIngestPlan {
  strategy: MediaIngestStrategyKind;
  requiresServerProxy: boolean;
  requiresChunkedUpload: boolean;
  chunkBytes: number;
  totalChunks: number;
  reason: string;
}

export interface ParsedByteRange {
  start: number;
  end: number;
  chunkLength: number;
}

const RAW_OR_CINEMA_EXTS = new Set([
  '.mxf',
  '.braw',
  '.r3d',
  '.dng',
  '.raw',
  '.ari',
  '.crm',
  '.y4m',
  '.prores',
  '.dnxhr',
  '.dnxhd',
  '.hevc',
  '.h265',
  '.h264',
  '.av1',
]);

const NON_BROWSER_CONTAINER_EXTS = new Set([
  '.mkv',
  '.avi',
  '.ts',
  '.mts',
  '.m2ts',
  '.flv',
  '.wmv',
  '.vob',
  '.mpg',
  '.mpeg',
  '.mxf',
  '.braw',
  '.r3d',
  '.dng',
  '.raw',
  '.y4m',
  '.hevc',
  '.h265',
  '.h264',
  '.av1',
  '.prores',
  '.dnxhr',
  '.dnxhd',
]);

function extractExtension(fileName: string): string {
  const clean = (fileName || '').trim().toLowerCase();
  const idx = clean.lastIndexOf('.');
  return idx >= 0 ? clean.slice(idx) : '';
}

function bytesContainAscii(haystack: Uint8Array, needle: string): boolean {
  const len = needle.length;
  if (len === 0 || haystack.length < len) return false;
  const first = needle.charCodeAt(0);
  const maxStart = haystack.length - len;
  for (let i = 0; i <= maxStart; i++) {
    if (haystack[i] !== first) continue;
    let match = true;
    for (let j = 1; j < len; j++) {
      if (haystack[i + j] !== needle.charCodeAt(j)) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

function hasMagicBytes(bytes: Uint8Array, offset: number, sig: number[]): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

/**
 * Inspects a small byte slice (head and/or tail) of a video file to detect container
 * and codec signatures (HEVC/H.265 hvc1/hev1/dvh1, ProRes, DNxHR, AV1, H.264, MXF,
 * MKV, BRAW, R3D, AVI, MPEG-TS) without ever loading large files into RAM.
 */
export function inspectVideoHeaderBytes(
  sampleBytes: Uint8Array,
  fileName: string
): VideoHeaderInspection {
  const ext = extractExtension(fileName);
  const isRawExt = RAW_OR_CINEMA_EXTS.has(ext);

  // Detect container from magic bytes first, then extension
  let container = ext.replace('.', '') || 'video';
  if (hasMagicBytes(sampleBytes, 4, [0x66, 0x74, 0x79, 0x70])) {
    container = ext === '.mov' ? 'mov' : ext === '.m4v' ? 'm4v' : 'mp4';
  } else if (hasMagicBytes(sampleBytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    container = bytesContainAscii(sampleBytes, 'webm') ? 'webm' : 'mkv';
  } else if (
    hasMagicBytes(sampleBytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
    bytesContainAscii(sampleBytes.subarray(0, 32), 'AVI ')
  ) {
    container = 'avi';
  } else if (hasMagicBytes(sampleBytes, 0, [0x06, 0x0e, 0x2b, 0x34])) {
    container = 'mxf';
  } else if (bytesContainAscii(sampleBytes.subarray(0, 32), 'RED2')) {
    container = 'r3d';
  } else if (
    sampleBytes.length >= 377 &&
    sampleBytes[0] === 0x47 &&
    sampleBytes[188] === 0x47 &&
    sampleBytes[376] === 0x47
  ) {
    container = 'mpegts';
  }

  // Detect video codec FourCC / stream markers inside ISO-BMFF / EBML / RAW headers
  let detectedCodec: DetectedVideoCodec = 'unknown';

  if (ext === '.braw' || bytesContainAscii(sampleBytes, 'braw')) {
    detectedCodec = 'braw';
  } else if (ext === '.r3d' || container === 'r3d') {
    detectedCodec = 'r3d';
  } else if (ext === '.dng' || ext === '.raw' || ext === '.y4m') {
    detectedCodec = 'raw';
  } else if (
    bytesContainAscii(sampleBytes, 'apch') ||
    bytesContainAscii(sampleBytes, 'apcn') ||
    bytesContainAscii(sampleBytes, 'apcs') ||
    bytesContainAscii(sampleBytes, 'apco') ||
    bytesContainAscii(sampleBytes, 'ap4h') ||
    bytesContainAscii(sampleBytes, 'ap4x') ||
    ext === '.prores'
  ) {
    detectedCodec = 'prores';
  } else if (
    bytesContainAscii(sampleBytes, 'AVdn') ||
    bytesContainAscii(sampleBytes, 'AVdh') ||
    ext === '.dnxhr' ||
    ext === '.dnxhd'
  ) {
    detectedCodec = 'dnxhr';
  } else if (
    ext === '.hevc' ||
    ext === '.h265' ||
    bytesContainAscii(sampleBytes, 'hvc1') ||
    bytesContainAscii(sampleBytes, 'hev1') ||
    bytesContainAscii(sampleBytes, 'dvh1') ||
    bytesContainAscii(sampleBytes, 'dvhe') ||
    bytesContainAscii(sampleBytes, 'V_MPEGH/ISO/HEVC')
  ) {
    detectedCodec = 'hevc';
  } else if (
    ext === '.av1' ||
    bytesContainAscii(sampleBytes, 'av01') ||
    bytesContainAscii(sampleBytes, 'V_AV1')
  ) {
    detectedCodec = 'av1';
  } else if (
    bytesContainAscii(sampleBytes, 'vp09') ||
    bytesContainAscii(sampleBytes, 'V_VP9')
  ) {
    detectedCodec = 'vp9';
  } else if (
    bytesContainAscii(sampleBytes, 'vp08') ||
    bytesContainAscii(sampleBytes, 'V_VP8')
  ) {
    detectedCodec = 'vp8';
  } else if (
    ext === '.h264' ||
    bytesContainAscii(sampleBytes, 'avc1') ||
    bytesContainAscii(sampleBytes, 'avc3') ||
    bytesContainAscii(sampleBytes, 'V_MPEG4/ISO/AVC')
  ) {
    detectedCodec = 'h264';
  } else if (container === 'mpegts' || ext === '.mpg' || ext === '.mpeg' || ext === '.vob') {
    detectedCodec = 'mpeg2';
  }

  const isHevcFamily = detectedCodec === 'hevc';
  const isRawOrCinemaFormat =
    isRawExt ||
    container === 'mxf' ||
    detectedCodec === 'prores' ||
    detectedCodec === 'dnxhr' ||
    detectedCodec === 'braw' ||
    detectedCodec === 'r3d' ||
    detectedCodec === 'raw';

  const nonBrowserContainer =
    NON_BROWSER_CONTAINER_EXTS.has(ext) ||
    container === 'mkv' ||
    container === 'avi' ||
    container === 'mxf' ||
    container === 'mpegts' ||
    container === 'r3d';

  const likelyNeedsProxy =
    isHevcFamily || isRawOrCinemaFormat || nonBrowserContainer;

  const codecLabelMap: Record<DetectedVideoCodec, string> = {
    hevc: 'H.265 / HEVC',
    h264: 'H.264 / AVC',
    av1: 'AV1',
    vp9: 'VP9',
    vp8: 'VP8',
    prores: 'Apple ProRes',
    dnxhr: 'Avid DNxHR',
    braw: 'Blackmagic RAW',
    r3d: 'RED R3D RAW',
    raw: 'Cinema RAW',
    mpeg2: 'MPEG-TS',
    unknown: container.toUpperCase(),
  };

  let reason = 'Browser-native playback candidate.';
  if (isHevcFamily) {
    reason = 'HEVC / H.265 detected — browser HTML5 decoders often fail or render black frames on high-bitrate/10-bit HEVC; H.264 edit proxy recommended.';
  } else if (isRawOrCinemaFormat) {
    reason = `${codecLabelMap[detectedCodec]} cinema/raw production format requires FFmpeg edit proxy for real-time timeline playback.`;
  } else if (nonBrowserContainer) {
    reason = `${container.toUpperCase()} container requires FFmpeg H.264 proxy for reliable timeline scrubbing.`;
  }

  return {
    extension: ext,
    container,
    detectedCodec,
    codecDisplayLabel: codecLabelMap[detectedCodec],
    likelyNeedsProxy,
    isRawOrCinemaFormat,
    isHevcFamily,
    reason,
  };
}

/**
 * Computes the optimal ingest & playback strategy for a video file of any size
 * (from 5 MB clips up to 70-80 GB+ / 1 TB raw camera masters).
 */
export function planMediaIngestStrategy(input: {
  fileSizeBytes: number;
  headerInfo: VideoHeaderInspection;
  browserCanDecodeVideo: boolean;
  isNativeDesktop: boolean;
  hasLocalPath: boolean;
  serverFreeDiskBytes?: number | null;
  chunkBytes?: number;
  /**
   * When true, never block interactive NLE import with multi-GB uploads or 100%-CPU
   * proxy transcoding. Link local disk paths or browser handles immediately (<1s, ~0% CPU)
   * and leave GPU proxy generation strictly opt-in.
   */
  deferProxyToManual?: boolean;
}): MediaIngestPlan {
  const chunkBytes = Math.max(
    1024 * 1024,
    Math.min(16 * 1024 * 1024, input.chunkBytes ?? CHUNKED_INGEST_CHUNK_BYTES)
  );
  const safeSize = Math.max(0, Number(input.fileSizeBytes) || 0);
  const totalChunks = Math.max(1, Math.ceil(safeSize / chunkBytes));

  // 0. Instant Zero-CPU Import Mode (for 50 GB+ multi-file editing without 10+ minute wait)
  if (input.deferProxyToManual) {
    if (input.hasLocalPath) {
      return {
        strategy: 'desktop-zero-copy-direct',
        requiresServerProxy: false,
        requiresChunkedUpload: false,
        chunkBytes,
        totalChunks: 0,
        reason: `Instant zero-copy disk link (${formatMediaFileSize(safeSize)} · ${input.headerInfo.codecDisplayLabel}) — 0% CPU, direct streaming.`,
      };
    }
    return {
      strategy: 'browser-direct',
      requiresServerProxy: false,
      requiresChunkedUpload: false,
      chunkBytes,
      totalChunks: 0,
      reason: `Instant zero-copy import (${formatMediaFileSize(safeSize)} · ${input.headerInfo.codecDisplayLabel}) — 0% CPU.`,
    };
  }

  // 1. Native Windows Desktop with direct disk path -> ZERO-COPY for files up to 1 TB!
  if (input.isNativeDesktop && input.hasLocalPath) {
    const needsProxy = !input.browserCanDecodeVideo || input.headerInfo.likelyNeedsProxy;
    return {
      strategy: needsProxy ? 'desktop-zero-copy-proxy' : 'desktop-zero-copy-direct',
      requiresServerProxy: needsProxy,
      requiresChunkedUpload: false,
      chunkBytes,
      totalChunks: 0,
      reason: needsProxy
        ? 'Desktop Zero-Copy: reading master directly from disk (0 GB copied) and building smooth H.264 edit proxy.'
        : 'Desktop Zero-Copy: playing directly from local disk without copying.',
    };
  }

  // 2. Web browser natively decoded video with valid pixel dimensions -> Instant zero-upload playback!
  // Note: If HEVC failed browser decode (`browserCanDecodeVideo === false`), we fall through to chunked proxy.
  if (input.browserCanDecodeVideo && !input.headerInfo.isRawOrCinemaFormat) {
    return {
      strategy: 'browser-direct',
      requiresServerProxy: false,
      requiresChunkedUpload: false,
      chunkBytes,
      totalChunks: 0,
      reason: 'Browser decoded video frames natively — instant zero-copy playback from local file handle.',
    };
  }

  // 3. Web browser cannot decode (e.g., 2K/4K HEVC/H.265, 10-bit, ProRes, MKV, MXF, RAW)
  // Check whether server temp disk has enough headroom (1.25x file size + 512 MB safety buffer)
  const freeDisk = input.serverFreeDiskBytes;
  const requiredDiskBytes = Math.round(safeSize * 1.25) + 512 * 1024 * 1024;
  if (
    typeof freeDisk === 'number' &&
    Number.isFinite(freeDisk) &&
    freeDisk > 0 &&
    safeSize > 0 &&
    requiredDiskBytes > freeDisk
  ) {
    return {
      strategy: 'local-metadata-only',
      requiresServerProxy: false,
      requiresChunkedUpload: false,
      chunkBytes,
      totalChunks,
      reason: `Large ${formatMediaFileSize(safeSize)} ${input.headerInfo.codecDisplayLabel} master exceeds remote preview storage (${formatMediaFileSize(freeDisk)} free). Imported cleanly without error — open in Windows Desktop App for zero-copy 1 TB native playback & mastering.`,
    };
  }

  return {
    strategy: 'chunked-proxy',
    requiresServerProxy: true,
    requiresChunkedUpload: true,
    chunkBytes,
    totalChunks,
    reason: `Streaming ${formatMediaFileSize(safeSize)} ${input.headerInfo.codecDisplayLabel} in ${totalChunks} chunks to build a smooth universal H.264/AAC edit proxy.`,
  };
}

/**
 * Formats byte counts into crisp human-readable production labels (MB, GB, TB).
 */
export function formatMediaFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const TB = 1024 ** 4;
  const GB = 1024 ** 3;
  const MB = 1024 ** 2;
  const KB = 1024;
  if (bytes >= TB) return `${(bytes / TB).toFixed(2)} TB`;
  if (bytes >= GB) return `${(bytes / GB).toFixed(bytes >= 10 * GB ? 1 : 2)} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(bytes >= 100 * MB ? 0 : 1)} MB`;
  if (bytes >= KB) return `${(bytes / KB).toFixed(0)} KB`;
  return `${Math.round(bytes)} B`;
}

/**
 * Parses an HTTP `Range: bytes=start-end` header safely for 206 Partial Content streaming.
 * Returns null if no Range header was provided, or `'invalid'` for unsatisfiable/malformed ranges.
 */
export function parseHttpRangeHeader(
  rangeHeader: string | undefined,
  fileSize: number
): ParsedByteRange | 'invalid' | null {
  if (!rangeHeader || !rangeHeader.trim()) return null;
  if (!Number.isFinite(fileSize) || fileSize <= 0) return 'invalid';

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return 'invalid';

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return 'invalid';

  let start: number;
  let end: number;

  if (!rawStart && rawEnd) {
    // Suffix byte range: bytes=-500 (last 500 bytes)
    const suffixLength = Number(rawEnd);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return 'invalid';
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Number(rawEnd) : fileSize - 1;
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= fileSize
  ) {
    return 'invalid';
  }

  end = Math.min(fileSize - 1, end);
  if (end < start) return 'invalid';

  return {
    start,
    end,
    chunkLength: end - start + 1,
  };
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { Express, Request, Response } from 'express';
import type multer from 'multer';
import {
  buildAlbumAudioFilterChain,
  buildAlbumDeepScrubFfmpegArgs,
  buildAlbumTrackFfmpegMetadataArgs,
  buildAlbumVideoFilterChain,
  buildSanitizedTrackFilename,
  clampNum,
  DEFAULT_ALBUM_EXPORT_OPTIONS,
  DEFAULT_ALBUM_METADATA,
  DEFAULT_TRACK_AUDIO_EDIT,
  DEFAULT_TRACK_VIDEO_EDIT,
  generateAlbumCueSheet,
  generateAlbumM3u8,
  resolveAlbumTrackTrimWindow,
  resolveTrackOutputFormat,
  sanitizeFilenameSegment,
  sanitizeMetadataValue,
  type AlbumBatchExportOptions,
  type AlbumMetadata,
  type AlbumTrackItem,
} from '../utils/albumBatchEngine';
import { buildFullAlbumCatalogCsv, type RawFileTagEntry } from '../utils/audioAlbumCreator';
import { createZipBuffer, type ZipEntryInput } from '../utils/zipBuilder';

export interface AlbumBatchRouteDeps {
  ffmpegBin: string;
  ffprobeBin: string;
  upload: multer.Multer;
}

const MAX_BATCH_FILES = 200;
const ALLOWED_AUDIO_FORMATS = new Set(['flac', 'wav', 'mp3-320', 'm4a-aac', 'ogg']);
const ALLOWED_VIDEO_FORMATS = new Set([
  'mp4-h264',
  'mp4-hevc',
  'webm-vp9',
  'mov-prores',
  'mkv-hevc',
  'gif-hq',
]);

function runSpawnCapture(
  bin: string,
  args: string[],
  timeoutMs = 180_000
): Promise<{ code: number | null; stdout: string; stderr: string; error?: Error }> {
  return new Promise((resolve) => {
    let settled = false;
    const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve({ code: -1, stdout, stderr: `${stderr}\nProcess timed out.` });
      }
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < 250_000) stdout += chunk.toString('utf8');
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-4000);
    });
    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: -1, stdout, stderr, error: err });
      }
    });
    proc.on('close', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      }
    });
  });
}

function assertInsideDir(workDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(workDir);
  const resolvedTarget = path.resolve(targetPath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Unsafe output path rejected.');
  }
  return resolvedTarget;
}

async function safeUnlink(filePath: string | undefined): Promise<void> {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // ignore missing temp files
  }
}

async function safeRmDir(dirPath: string | undefined): Promise<void> {
  if (!dirPath) return;
  try {
    await fs.promises.rm(dirPath, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

function buildAudioOutputCodecArgs(
  formatId: string,
  sampleRateHz: number,
  bitDepth: number
): string[] {
  const sr = [44100, 48000, 96000].includes(sampleRateHz) ? sampleRateHz : 48000;
  switch (formatId) {
    case 'flac':
      return [
        '-c:a',
        'flac',
        '-compression_level',
        '6',
        '-ar',
        String(sr),
        '-sample_fmt',
        bitDepth === 16 ? 's16' : 's32',
      ];
    case 'wav':
      return [
        '-c:a',
        bitDepth === 16 ? 'pcm_s16le' : 'pcm_s24le',
        '-ar',
        String(sr),
      ];
    case 'mp3-320':
      return [
        '-c:a',
        'libmp3lame',
        '-b:a',
        '320k',
        '-ar',
        String(Math.min(48000, sr)),
        '-id3v2_version',
        '3',
      ];
    case 'm4a-aac':
      return ['-c:a', 'aac', '-b:a', '256k', '-ar', String(Math.min(48000, sr)), '-movflags', '+faststart'];
    case 'ogg':
      return ['-c:a', 'libvorbis', '-q:a', '8', '-ar', String(Math.min(48000, sr))];
    default:
      return ['-c:a', 'flac', '-ar', String(sr)];
  }
}

function buildVideoOutputCodecArgs(
  formatId: string,
  crf: number,
  gopSize: number,
  fastStartMoov: boolean
): string[] {
  const safeCrf = Math.round(clampNum(crf, 14, 34, 20));
  const safeGop = Math.round(clampNum(gopSize, 12, 240, 60));
  const moov = fastStartMoov ? ['-movflags', '+faststart'] : [];

  switch (formatId) {
    case 'mp4-hevc':
      return [
        '-c:v',
        'libx265',
        '-preset',
        'fast',
        '-crf',
        String(safeCrf),
        '-g',
        String(safeGop),
        '-pix_fmt',
        'yuv420p',
        '-tag:v',
        'hvc1',
        '-c:a',
        'aac',
        '-b:a',
        '256k',
        ...moov,
      ];
    case 'webm-vp9':
      return [
        '-c:v',
        'libvpx-vp9',
        '-crf',
        String(Math.min(36, safeCrf + 6)),
        '-b:v',
        '0',
        '-deadline',
        'realtime',
        '-cpu-used',
        '5',
        '-c:a',
        'libopus',
        '-b:a',
        '192k',
      ];
    case 'mov-prores':
      return [
        '-c:v',
        'prores_ks',
        '-profile:v',
        '2',
        '-pix_fmt',
        'yuv422p10le',
        '-c:a',
        'pcm_s24le',
        ...moov,
      ];
    case 'mkv-hevc':
      return [
        '-c:v',
        'libx265',
        '-preset',
        'fast',
        '-crf',
        String(safeCrf),
        '-g',
        String(safeGop),
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'flac',
      ];
    case 'gif-hq':
      return ['-loop', '0'];
    case 'mp4-h264':
    default:
      return [
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        String(safeCrf),
        '-g',
        String(safeGop),
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '256k',
        ...moov,
      ];
  }
}

function sanitizeIncomingTrack(raw: Partial<AlbumTrackItem>, fallbackName: string, index: number): AlbumTrackItem {
  const durationSec = clampNum(Number(raw.durationSec ?? 180), 0.5, 43200, 180);
  const trimStartSec = clampNum(Number(raw.trimStartSec ?? 0), 0, Math.max(0, durationSec - 0.1), 0);
  const trimEndSec = clampNum(Number(raw.trimEndSec ?? durationSec), trimStartSec + 0.1, durationSec, durationSec);
  const kind = raw.kind === 'video' || raw.kind === 'image' ? raw.kind : 'audio';

  const rawMeta = raw.metadata ?? ({} as AlbumTrackItem['metadata']);
  const rawAudio = raw.audioEdit ?? DEFAULT_TRACK_AUDIO_EDIT;
  const rawVideo = raw.videoEdit ?? DEFAULT_TRACK_VIDEO_EDIT;

  return {
    id: sanitizeFilenameSegment(String(raw.id || `item-${index}`), `item-${index}`),
    kind,
    filename: sanitizeFilenameSegment(String(raw.filename || fallbackName), `track_${index + 1}`),
    mimeType: String(raw.mimeType || ''),
    sizeBytes: Math.max(0, Number(raw.sizeBytes ?? 0)),
    durationSec,
    trimStartSec,
    trimEndSec,
    selected: raw.selected !== false,
    isDemo: false,
    objectUrl: null,
    coverArtOverrideUrl: null,
    coverArtOverrideName: null,
    metadata: {
      title: sanitizeMetadataValue(rawMeta.title ?? fallbackName),
      artist: sanitizeMetadataValue(rawMeta.artist ?? ''),
      album: sanitizeMetadataValue(rawMeta.album ?? ''),
      albumArtist: sanitizeMetadataValue(rawMeta.albumArtist ?? ''),
      trackNumber: Math.max(1, Math.min(999, Math.floor(Number(rawMeta.trackNumber ?? index + 1)))),
      trackTotal: Math.max(1, Math.min(999, Math.floor(Number(rawMeta.trackTotal ?? 1)))),
      discNumber: Math.max(1, Math.min(99, Math.floor(Number(rawMeta.discNumber ?? 1)))),
      discTotal: Math.max(1, Math.min(99, Math.floor(Number(rawMeta.discTotal ?? 1)))),
      year: sanitizeMetadataValue(rawMeta.year ?? '', 16),
      genre: sanitizeMetadataValue(rawMeta.genre ?? '', 80),
      composer: sanitizeMetadataValue(rawMeta.composer ?? '', 120),
      lyricist: sanitizeMetadataValue(rawMeta.lyricist ?? '', 120),
      producer: sanitizeMetadataValue(rawMeta.producer ?? '', 120),
      featuredArtists: sanitizeMetadataValue(rawMeta.featuredArtists ?? '', 120),
      language: sanitizeMetadataValue(rawMeta.language ?? '', 32),
      upc: sanitizeMetadataValue(rawMeta.upc ?? '', 24),
      catalogNumber: sanitizeMetadataValue(rawMeta.catalogNumber ?? '', 48),
      pLine: sanitizeMetadataValue(rawMeta.pLine ?? '', 160),
      explicitAdvisory:
        rawMeta.explicitAdvisory === 'clean' || rawMeta.explicitAdvisory === 'explicit'
          ? rawMeta.explicitAdvisory
          : 'not-explicit',
      publisher: sanitizeMetadataValue(rawMeta.publisher ?? '', 120),
      isrc: sanitizeMetadataValue(rawMeta.isrc ?? '', 24),
      bpm: rawMeta.bpm ? Math.round(clampNum(Number(rawMeta.bpm), 30, 300, 120)) : null,
      musicalKey: sanitizeMetadataValue(rawMeta.musicalKey ?? '', 24),
      copyright: sanitizeMetadataValue(rawMeta.copyright ?? '', 160),
      comment: sanitizeMetadataValue(rawMeta.comment ?? '', 240),
    },
    audioEdit: {
      ...DEFAULT_TRACK_AUDIO_EDIT,
      ...rawAudio,
      gainDb: clampNum(Number(rawAudio.gainDb ?? 0), -24, 18, 0),
      bassDb: clampNum(Number(rawAudio.bassDb ?? 0), -12, 12, 0),
      midDb: clampNum(Number(rawAudio.midDb ?? 0), -12, 12, 0),
      trebleDb: clampNum(Number(rawAudio.trebleDb ?? 0), -12, 12, 0),
      fadeInSec: clampNum(Number(rawAudio.fadeInSec ?? 0), 0, 15, 0),
      fadeOutSec: clampNum(Number(rawAudio.fadeOutSec ?? 0), 0, 15, 0),
      compressor: Boolean(rawAudio.compressor),
      compressorRatio: clampNum(Number(rawAudio.compressorRatio ?? 3), 1.5, 12, 3),
      loudnessLufs: clampNum(Number(rawAudio.loudnessLufs ?? -14), -24, -6, -14),
      truePeakDbtp: clampNum(Number(rawAudio.truePeakDbtp ?? -1), -3, -0.1, -1),
      stereoWidthPct: clampNum(Number(rawAudio.stereoWidthPct ?? 100), 0, 200, 100),
      highPassHz: clampNum(Number(rawAudio.highPassHz ?? 0), 0, 250, 0),
      lowPassHz: clampNum(Number(rawAudio.lowPassHz ?? 0), 0, 20000, 0),
      deEsser: Boolean(rawAudio.deEsser),
      noiseReduction: Boolean(rawAudio.noiseReduction),
      normalize: rawAudio.normalize !== false,
      speed: clampNum(Number(rawAudio.speed ?? 1), 0.5, 2.0, 1),
      sampleRateHz: [44100, 48000, 96000].includes(Number(rawAudio.sampleRateHz))
        ? (Number(rawAudio.sampleRateHz) as 44100 | 48000 | 96000)
        : 48000,
      bitDepth: Number(rawAudio.bitDepth) === 16 ? 16 : 24,
      dither:
        rawAudio.dither === 'none' || rawAudio.dither === 'shibata'
          ? rawAudio.dither
          : 'triangular',
    },
    videoEdit: {
      ...DEFAULT_TRACK_VIDEO_EDIT,
      ...rawVideo,
      width: Math.round(clampNum(Number(rawVideo.width ?? 1920), 480, 3840, 1920) / 2) * 2,
      height: Math.round(clampNum(Number(rawVideo.height ?? 1080), 480, 2160, 1080) / 2) * 2,
      fps: Math.round(clampNum(Number(rawVideo.fps ?? 30), 15, 60, 30)),
      brightness: clampNum(Number(rawVideo.brightness ?? 0), -0.5, 0.5, 0),
      contrast: clampNum(Number(rawVideo.contrast ?? 1), 0.5, 2.0, 1),
      saturation: clampNum(Number(rawVideo.saturation ?? 1), 0, 2.5, 1),
      gamma: clampNum(Number(rawVideo.gamma ?? 1), 0.5, 2.0, 1),
      sharpen: clampNum(Number(rawVideo.sharpen ?? 0), 0, 2.0, 0),
      denoise: Boolean(rawVideo.denoise),
      deinterlace: Boolean(rawVideo.deinterlace),
      stabilize: Boolean(rawVideo.stabilize),
      imageSlideDurationSec: clampNum(Number(rawVideo.imageSlideDurationSec ?? 8), 1, 120, 8),
      crf: Math.round(clampNum(Number(rawVideo.crf ?? 20), 14, 34, 20)),
      gopSize: Math.round(clampNum(Number(rawVideo.gopSize ?? 60), 12, 240, 60)),
    },
    exportStatus: 'idle',
  };
}

function sanitizeExportOptions(raw: Partial<AlbumBatchExportOptions>): AlbumBatchExportOptions {
  return {
    ...DEFAULT_ALBUM_EXPORT_OPTIONS,
    ...raw,
    mode: raw.mode === 'individual' ? 'individual' : 'zip',
    audioFormat: ALLOWED_AUDIO_FORMATS.has(String(raw.audioFormat))
      ? (raw.audioFormat as AlbumBatchExportOptions['audioFormat'])
      : 'flac',
    videoFormat: ALLOWED_VIDEO_FORMATS.has(String(raw.videoFormat))
      ? (raw.videoFormat as AlbumBatchExportOptions['videoFormat'])
      : 'mp4-h264',
    convertAudioWithCoverToVideo: Boolean(raw.convertAudioWithCoverToVideo),
    convertPicturesToVideo: raw.convertPicturesToVideo !== false,
    embedCoverArt: raw.embedCoverArt !== false,
    includeCueSheet: raw.includeCueSheet !== false,
    includeM3u8: raw.includeM3u8 !== false,
    includeManifestJson: raw.includeManifestJson !== false,
    filenamePattern: sanitizeMetadataValue(raw.filenamePattern || '{track} - {artist} - {title}', 120),
    concurrency: raw.concurrency === 1 ? 1 : raw.concurrency === 4 ? 4 : 2,
    fastStartMoov: raw.fastStartMoov !== false,
    twoPassVideo: Boolean(raw.twoPassVideo),
    stripSourceJunkTags: raw.stripSourceJunkTags !== false,
    stripEncoderAndChapters: raw.stripEncoderAndChapters !== false,
    stripCoverArtExif: raw.stripCoverArtExif !== false,
    includeCatalogCsv: raw.includeCatalogCsv !== false,
  };
}

async function probeMediaDurationSec(
  ffprobeBin: string,
  inputPath: string
): Promise<number | null> {
  const probe = await runSpawnCapture(
    ffprobeBin,
    [
      '-v',
      'error',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      inputPath,
    ],
    20_000
  );
  if (probe.code !== 0 || !probe.stdout) return null;
  try {
    const parsed = JSON.parse(probe.stdout) as {
      format?: { duration?: string };
      streams?: Array<{ codec_type?: string; duration?: string }>;
    };
    const fmtDur = Number(parsed.format?.duration ?? 0);
    if (Number.isFinite(fmtDur) && fmtDur > 0.2) {
      return Number(fmtDur.toFixed(3));
    }
    const aStream = (parsed.streams ?? []).find((s) => s.codec_type === 'audio' || s.codec_type === 'video');
    const streamDur = Number(aStream?.duration ?? 0);
    if (Number.isFinite(streamDur) && streamDur > 0.2) {
      return Number(streamDur.toFixed(3));
    }
  } catch {
    // ignore parse failure
  }
  return null;
}

async function processSingleBatchMedia(
  ffmpegBin: string,
  ffprobeBin: string,
  inputPath: string,
  coverPath: string | null,
  item: AlbumTrackItem,
  options: AlbumBatchExportOptions,
  workDir: string,
  outputFilename: string
): Promise<{ outputPath: string; mime: string; outName: string; actualDurationSec: number }> {
  const spec = resolveTrackOutputFormat(item, options);
  const safeName = sanitizeFilenameSegment(outputFilename, `output.${spec.ext}`);
  const outputPath = assertInsideDir(workDir, path.join(workDir, safeName));

  // Always verify real source duration via ffprobe so full-length songs are NEVER truncated to a 3:00 (180s) fallback.
  const probedDuration =
    item.kind === 'image' ? item.durationSec : await probeMediaDurationSec(ffprobeBin, inputPath);
  const trimWindow = resolveAlbumTrackTrimWindow(item, probedDuration);
  const resolvedItem: AlbumTrackItem =
    item.kind === 'image'
      ? item
      : {
          ...item,
          durationSec:
            probedDuration && probedDuration > 0.2 ? probedDuration : item.durationSec,
          trimStartSec: trimWindow.startSec,
          trimEndSec: trimWindow.endSec,
        };

  const metaArgs = buildAlbumTrackFfmpegMetadataArgs(resolvedItem);
  const stripMapArgs = buildAlbumDeepScrubFfmpegArgs(options, spec.id);
  const trimArgs = trimWindow.ffmpegTrimArgs;

  const args: string[] = ['-y', '-hide_banner', '-loglevel', 'error'];

  if (resolvedItem.kind === 'image' && !options.convertPicturesToVideo) {
    // Picture pass-through / resize & color polish as PNG
    const vf = buildAlbumVideoFilterChain(resolvedItem).replace(/,fps=\d+$/, '');
    args.push('-i', inputPath, ...(vf ? ['-vf', vf] : []), ...stripMapArgs, ...metaArgs, outputPath);
  } else if (item.kind === 'image') {
    // Picture-to-Video slide clip
    const slideDur = clampNum(item.videoEdit.imageSlideDurationSec, 1, 120, 8);
    const vf = buildAlbumVideoFilterChain(item);
    args.push(
      '-loop',
      '1',
      '-t',
      slideDur.toFixed(2),
      '-i',
      inputPath,
      '-f',
      'lavfi',
      '-t',
      slideDur.toFixed(2),
      '-i',
      'anullsrc=channel_layout=stereo:sample_rate=48000',
      '-vf',
      vf,
      '-shortest',
      ...buildVideoOutputCodecArgs(spec.id, item.videoEdit.crf, item.videoEdit.gopSize, options.fastStartMoov),
      ...stripMapArgs,
      ...metaArgs,
      outputPath
    );
  } else if (resolvedItem.kind === 'video') {
    const vf = buildAlbumVideoFilterChain(resolvedItem);
    const af = buildAlbumAudioFilterChain(resolvedItem);
    args.push(
      ...trimArgs,
      '-i',
      inputPath,
      ...(vf ? ['-vf', vf] : []),
      ...(af && spec.id !== 'gif-hq' ? ['-af', af] : []),
      ...buildVideoOutputCodecArgs(spec.id, resolvedItem.videoEdit.crf, resolvedItem.videoEdit.gopSize, options.fastStartMoov),
      ...stripMapArgs,
      ...metaArgs,
      outputPath
    );
  } else if (options.convertAudioWithCoverToVideo) {
    // Audio + Album Cover Art -> Full Music Video
    const vf = buildAlbumVideoFilterChain(resolvedItem);
    const af = buildAlbumAudioFilterChain(resolvedItem);
    if (coverPath) {
      args.push('-loop', '1', '-i', coverPath, ...trimArgs, '-i', inputPath);
    } else {
      args.push(
        '-f',
        'lavfi',
        '-i',
        `color=c=#11131a:s=${resolvedItem.videoEdit.width}x${resolvedItem.videoEdit.height}:r=${resolvedItem.videoEdit.fps}`,
        ...trimArgs,
        '-i',
        inputPath
      );
    }
    args.push(
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-vf',
      vf,
      ...(af ? ['-af', af] : []),
      '-shortest',
      ...buildVideoOutputCodecArgs(spec.id, resolvedItem.videoEdit.crf, resolvedItem.videoEdit.gopSize, options.fastStartMoov),
      ...stripMapArgs,
      ...metaArgs,
      outputPath
    );
  } else {
    // Pure Audio Mastering + Metadata + Optional Embedded Album Cover Art
    const af = buildAlbumAudioFilterChain(resolvedItem);
    const attachCover = Boolean(coverPath && options.embedCoverArt && spec.supportsAttachedCover);
    args.push(...trimArgs, '-i', inputPath);
    if (attachCover && coverPath) {
      args.push('-i', coverPath, '-map', '0:a:0', '-map', '1:v:0', '-c:v', 'mjpeg', '-disposition:v:0', 'attached_pic');
    } else {
      args.push('-map', '0:a:0', '-vn');
    }
    if (af) {
      args.push('-af', af);
    }
    args.push(
      ...buildAudioOutputCodecArgs(spec.id, resolvedItem.audioEdit.sampleRateHz, resolvedItem.audioEdit.bitDepth),
      ...stripMapArgs,
      ...metaArgs,
      outputPath
    );
  }

  const res = await runSpawnCapture(ffmpegBin, args, 240_000);
  if (res.code !== 0) {
    throw new Error(`FFmpeg failed for ${resolvedItem.filename}: ${res.stderr.slice(-260) || 'encode error'}`);
  }
  return {
    outputPath,
    mime: spec.mime,
    outName: safeName,
    actualDurationSec: trimWindow.effectiveDurationSec || resolvedItem.durationSec,
  };
}

async function runWithConcurrency<T, R>(
  list: T[],
  concurrency: number,
  worker: (item: T, idx: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(list.length);
  let cursor = 0;
  const maxWorkers = Math.max(1, Math.min(3, concurrency));

  async function next(): Promise<void> {
    while (cursor < list.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(list[idx], idx);
    }
  }

  const runners = Array.from({ length: Math.min(maxWorkers, list.length) }, () => next());
  await Promise.all(runners);
  return results;
}

export function registerAlbumBatchRoutes(app: Express, deps: AlbumBatchRouteDeps): void {
  const { ffmpegBin, ffprobeBin, upload } = deps;

  /**
   * POST /api/album-batch/probe
   * Probes multiple uploaded audio/video/image files and extracts real durations, dimensions, codecs & tags.
   */
  app.post(
    '/api/album-batch/probe',
    upload.array('files', MAX_BATCH_FILES),
    async (req: Request, res: Response) => {
      const uploaded = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (!uploaded.length) {
        res.status(400).json({ error: 'No media files uploaded for probing.' });
        return;
      }

      try {
        const results = await runWithConcurrency(uploaded, 3, async (file) => {
          const probe = await runSpawnCapture(
            ffprobeBin,
            [
              '-v',
              'error',
              '-print_format',
              'json',
              '-show_format',
              '-show_streams',
              file.path,
            ],
            25_000
          );

          let durationSec = 0;
          let width: number | undefined;
          let height: number | undefined;
          let codec = '';
          const tags: Record<string, string> = {};
          const rawTagEntries: RawFileTagEntry[] = [];

          if (probe.code === 0 && probe.stdout) {
            try {
              const parsed = JSON.parse(probe.stdout) as {
                format?: { duration?: string; tags?: Record<string, string> };
                streams?: Array<{
                  codec_type?: string;
                  codec_name?: string;
                  width?: number;
                  height?: number;
                  duration?: string;
                  tags?: Record<string, string>;
                }>;
              };
              const fmtDur = Number(parsed.format?.duration ?? 0);
              if (Number.isFinite(fmtDur) && fmtDur > 0) durationSec = Number(fmtDur.toFixed(2));
              const streams = parsed.streams ?? [];
              const vStream = streams.find((s) => s.codec_type === 'video');
              const aStream = streams.find((s) => s.codec_type === 'audio');
              if (vStream) {
                width = vStream.width;
                height = vStream.height;
                codec = vStream.codec_name || codec;
              }
              if (aStream && !codec) {
                codec = aStream.codec_name || '';
              }
              if (!durationSec && aStream?.duration) {
                const sd = Number(aStream.duration);
                if (Number.isFinite(sd) && sd > 0) durationSec = Number(sd.toFixed(2));
              }
              const rawTags = parsed.format?.tags ?? {};
              for (const [k, v] of Object.entries(rawTags)) {
                const cleanVal = sanitizeMetadataValue(v, 240);
                tags[k.toLowerCase()] = cleanVal;
                if (cleanVal) {
                  rawTagEntries.push({ scope: 'format', key: k, value: cleanVal });
                }
              }
              for (const stream of streams) {
                const sTags = stream.tags ?? {};
                for (const [k, v] of Object.entries(sTags)) {
                  const cleanVal = sanitizeMetadataValue(v, 240);
                  if (cleanVal) {
                    rawTagEntries.push({ scope: 'stream', key: k, value: cleanVal });
                  }
                }
              }
            } catch {
              // fallback to defaults
            }
          }

          return {
            originalName: file.originalname,
            sizeBytes: file.size,
            durationSec,
            width,
            height,
            codec,
            rawTags: rawTagEntries,
            tags: {
              title: tags.title || '',
              artist: tags.artist || '',
              album: tags.album || '',
              albumArtist: tags.album_artist || tags['album-artist'] || '',
              year: tags.date || tags.year || '',
              genre: tags.genre || '',
              track: tags.track || '',
              composer: tags.composer || '',
              publisher: tags.publisher || '',
              copyright: tags.copyright || '',
              comment: tags.comment || '',
              isrc: tags.tsrc || tags.isrc || '',
              bpm: tags.tbpm || tags.bpm || '',
              musicalKey: tags.tkey || tags.initialkey || '',
            },
          };
        });

        res.json({ ok: true, files: results });
      } catch (err) {
        console.error('Album batch probe failed:', err);
        res.status(500).json({ error: 'Failed to inspect uploaded media files.' });
      } finally {
        await Promise.all(uploaded.map((f) => safeUnlink(f.path)));
      }
    }
  );

  /**
   * POST /api/album-batch/export
   * Processes single or multi-file batch with trim, mastering, metadata & cover art.
   * Returns either a single Album ZIP archive (mode === 'zip') or a single rendered media stream (mode === 'single').
   */
  app.post(
    '/api/album-batch/export',
    upload.fields([
      { name: 'files', maxCount: MAX_BATCH_FILES },
      { name: 'cover', maxCount: 1 },
    ]),
    async (req: Request, res: Response) => {
      const filesMap = (req.files as Record<string, Express.Multer.File[]> | undefined) ?? {};
      const mediaFiles = filesMap.files ?? [];
      const coverFile = filesMap.cover?.[0] ?? null;
      const workDir = path.join(os.tmpdir(), `trgvc-album-${crypto.randomUUID()}`);

      const cleanupAll = async () => {
        await Promise.all([
          ...mediaFiles.map((f) => safeUnlink(f.path)),
          safeUnlink(coverFile?.path),
          safeRmDir(workDir),
        ]);
      };

      if (!mediaFiles.length) {
        await cleanupAll();
        res.status(400).json({ error: 'No media files uploaded for batch export.' });
        return;
      }

      try {
        await fs.promises.mkdir(workDir, { recursive: true });
        let parsedManifest: {
          mode?: 'zip' | 'single';
          albumMeta?: Partial<AlbumMetadata>;
          exportOptions?: Partial<AlbumBatchExportOptions>;
          items?: Array<Partial<AlbumTrackItem>>;
        } = {};

        if (typeof req.body?.manifest === 'string' && req.body.manifest.trim()) {
          parsedManifest = JSON.parse(req.body.manifest);
        }

        const albumMeta: AlbumMetadata = {
          ...DEFAULT_ALBUM_METADATA,
          ...(parsedManifest.albumMeta ?? {}),
          albumTitle: sanitizeMetadataValue(parsedManifest.albumMeta?.albumTitle ?? '', 140),
          albumArtist: sanitizeMetadataValue(parsedManifest.albumMeta?.albumArtist ?? '', 120),
          comment: sanitizeMetadataValue(parsedManifest.albumMeta?.comment ?? '', 240),
        };
        const exportOptions = sanitizeExportOptions(parsedManifest.exportOptions ?? {});
        const responseMode = parsedManifest.mode === 'single' ? 'single' : 'zip';

        // Strip EXIF & AI metadata from album cover art before embedding or bundling
        let effectiveCoverPath: string | null = coverFile?.path ?? null;
        if (coverFile && exportOptions.stripCoverArtExif !== false) {
          const cleanedCoverPath = assertInsideDir(workDir, path.join(workDir, 'clean_cover.jpg'));
          const coverCleanRes = await runSpawnCapture(
            ffmpegBin,
            [
              '-y',
              '-hide_banner',
              '-loglevel',
              'error',
              '-i',
              coverFile.path,
              '-frames:v',
              '1',
              '-map_metadata',
              '-1',
              '-fflags',
              '+bitexact',
              '-q:v',
              '2',
              cleanedCoverPath,
            ],
            30_000
          );
          if (coverCleanRes.code === 0) {
            effectiveCoverPath = cleanedCoverPath;
          }
        }

        const sanitizedItems = mediaFiles.map((file, idx) =>
          sanitizeIncomingTrack(parsedManifest.items?.[idx] ?? {}, file.originalname, idx)
        );

        const usedNames = new Set<string>();
        const plannedOutputs = sanitizedItems.map((item) => {
          const spec = resolveTrackOutputFormat(item, exportOptions);
          let outName = buildSanitizedTrackFilename(item, exportOptions.filenamePattern, spec.ext);
          if (usedNames.has(outName.toLowerCase())) {
            const stem = outName.slice(0, Math.max(1, outName.lastIndexOf('.')));
            outName = `${stem}_${item.metadata.trackNumber}.${spec.ext}`;
          }
          usedNames.add(outName.toLowerCase());
          return outName;
        });

        if (responseMode === 'single') {
          const rendered = await processSingleBatchMedia(
            ffmpegBin,
            ffprobeBin,
            mediaFiles[0].path,
            effectiveCoverPath,
            sanitizedItems[0],
            exportOptions,
            workDir,
            plannedOutputs[0]
          );
          const stat = await fs.promises.stat(rendered.outputPath);
          res.setHeader('Content-Type', rendered.mime);
          res.setHeader('Content-Length', String(stat.size));
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="${sanitizeFilenameSegment(rendered.outName, 'track.bin')}"`
          );

          const stream = fs.createReadStream(rendered.outputPath);
          stream.on('error', () => {
            void cleanupAll();
            if (!res.headersSent) res.status(500).json({ error: 'Failed to stream rendered file.' });
            else res.destroy();
          });
          res.on('finish', () => {
            void cleanupAll();
          });
          res.on('close', () => {
            void cleanupAll();
          });
          stream.pipe(res);
          return;
        }

        // ZIP Multi-File Album Bundle Mode
        const renderedList = await runWithConcurrency(
          mediaFiles,
          exportOptions.concurrency,
          async (file, idx) =>
            processSingleBatchMedia(
              ffmpegBin,
              ffprobeBin,
              file.path,
              effectiveCoverPath,
              sanitizedItems[idx],
              exportOptions,
              workDir,
              plannedOutputs[idx]
            )
        );

        // Reflect true probed durations in playlists, CUE sheets, CSV catalog, and JSON manifest
        const finalItems = sanitizedItems.map((it, idx) => {
          const actual = renderedList[idx]?.actualDurationSec;
          if (!actual || actual <= 0.2) return it;
          return {
            ...it,
            durationSec: actual,
            trimEndSec: it.trimStartSec > 0.05 ? Math.min(actual, it.trimEndSec) : actual,
          };
        });

        const zipEntries: ZipEntryInput[] = [];
        for (const rendered of renderedList) {
          const data = await fs.promises.readFile(rendered.outputPath);
          zipEntries.push({ name: rendered.outName, data });
        }

        if (effectiveCoverPath && exportOptions.embedCoverArt) {
          const coverBytes = await fs.promises.readFile(effectiveCoverPath);
          const coverExt =
            effectiveCoverPath.endsWith('.jpg')
              ? 'jpg'
              : sanitizeFilenameSegment(path.extname(coverFile?.originalname || '.png').slice(1) || 'png', 'png');
          zipEntries.push({ name: `Cover.${coverExt}`, data: coverBytes });
        }

        if (exportOptions.includeM3u8) {
          zipEntries.push({
            name: 'album.m3u8',
            data: Buffer.from(generateAlbumM3u8(albumMeta, finalItems, exportOptions), 'utf8'),
          });
        }

        if (exportOptions.includeCueSheet) {
          zipEntries.push({
            name: 'album.cue',
            data: Buffer.from(generateAlbumCueSheet(albumMeta, finalItems, exportOptions), 'utf8'),
          });
        }

        if (exportOptions.includeCatalogCsv !== false) {
          zipEntries.push({
            name: 'album-catalog.csv',
            data: Buffer.from(buildFullAlbumCatalogCsv(albumMeta, finalItems), 'utf8'),
          });
        }

        if (exportOptions.includeManifestJson) {
          const manifestJson = JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              album: albumMeta,
              tracks: finalItems.map((it, idx) => ({
                outputFile: plannedOutputs[idx],
                kind: it.kind,
                durationSec: it.durationSec,
                trimStartSec: it.trimStartSec,
                trimEndSec: it.trimEndSec,
                metadata: it.metadata,
              })),
            },
            null,
            2
          );
          zipEntries.push({
            name: 'album-metadata.json',
            data: Buffer.from(manifestJson, 'utf8'),
          });
        }

        const zipBuffer = createZipBuffer(zipEntries);
        const zipName = `${sanitizeFilenameSegment(albumMeta.albumTitle || 'TRGVC_Album', 'TRGVC_Album')}.zip`;

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Length', String(zipBuffer.length));
        res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);
        res.send(zipBuffer);
        await cleanupAll();
      } catch (err) {
        console.error('Album batch export failed:', err);
        await cleanupAll();
        if (!res.headersSent) {
          res.status(500).json({
            error: err instanceof Error ? err.message : 'Batch album export failed.',
          });
        }
      }
    }
  );
}

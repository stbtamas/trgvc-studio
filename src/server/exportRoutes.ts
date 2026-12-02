import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import type multer from 'multer';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import {
  buildBitstreamRemuxFfmpegArgs,
  buildBitstreamVideoWrapArgs,
  buildContainerAudioMuxArgs,
  buildHevcFfmpegArgs,
  buildHevcMjpegFfmpegArgs,
  evaluateExportedMediaHealth,
  getEncoderNameForBackend,
  normalizeEvenDimension,
  normalizeExportAudioQuality,
  normalizeExportFps,
  resolveMp4AudioEncodeArgs,
  type BitstreamVideoCodec,
  type ExportedMediaProbe,
  type GpuEncoderBackend,
  type NvencPreset,
} from '../utils/hevcExport';
import {
  buildFfmpegAudioMasterFilter,
  DEFAULT_AUDIO_MASTER,
  hasActiveAudioMasterProcessing,
  normalizeAudioMaster,
} from '../utils/audioMaster';
import {
  buildAudioOnlyFfmpegArgs,
  buildMediaExportFilename,
  getAudioFormatSpec,
  getVideoFormatSpec,
  normalizeExportStreamMode,
} from '../utils/exportFormats';
import { resolveCbrTargetBitrateBps } from '../utils/exportResolution';
import {
  buildStreamConcatMuxFfmpegArgs,
  buildStreamSegmentFfmpegArgs,
  escapeFfmpegConcatPath,
  getMaxConcurrentLiveServerEncoders,
  isValidStreamSessionId,
  MAX_ACTIVE_STREAM_SESSIONS,
  STREAM_MAX_CHUNK_BYTES,
  STREAM_SESSION_TTL_MS,
} from '../utils/streamingExport';
import type { AudioMasterConfig } from '../types';
import { getServerMemorySnapshot, type FfmpegRuntime } from './ffmpegRuntime';

export interface RegisterExportRoutesDeps {
  exportUpload: multer.Multer;
  ffmpegRuntime: FfmpegRuntime;
}

interface StreamSegmentState {
  index: number;
  mode: 'live-pipe' | 'spool-disk';
  mkvPath: string;
  spoolPath: string;
  spoolStream: fs.WriteStream | null;
  proc: ReturnType<typeof spawn> | null;
  procExitPromise: Promise<{ code: number | null; stderr: string; spawnErr?: Error }> | null;
  procExited: boolean;
  procExitCode: number | null;
  procStderr: string;
  usedBackend: GpuEncoderBackend;
  usedNvencPreset: NvencPreset;
  usedCudaMjpegDecode: boolean;
  chunksReceived: number;
  bytesReceived: number;
  startupChunksBackup: Buffer[];
  startupBackupBytes: number;
  ended: boolean;
  encodedReady: boolean;
  spooledEncodePromise: Promise<void> | null;
  writeChain: Promise<void>;
}

interface StreamingExportSession {
  sessionId: string;
  tempDir: string;
  createdAt: number;
  lastActivityAt: number;
  inputKind: 'mjpeg' | 'bitstream';
  bitstreamCodec: BitstreamVideoCodec;
  segmentCount: number;
  streamMode: ReturnType<typeof normalizeExportStreamMode>;
  includeAudio: boolean;
  audioPath: string | null;
  audioMaster: AudioMasterConfig;
  videoFormatSpec: ReturnType<typeof getVideoFormatSpec>;
  targetWidth: number;
  targetHeight: number;
  targetBitrateBps: number;
  targetFps: ReturnType<typeof normalizeExportFps>;
  audioQuality: ReturnType<typeof normalizeExportAudioQuality>;
  clipStartSec: number;
  clipDurationSec: number | undefined;
  audioFilter: string | null;
  downloadFilename: string;
  preferredBackend: GpuEncoderBackend;
  usedBackend: GpuEncoderBackend;
  sourceAudioCodec: string | null;
  maxConcurrentEncoders: number;
  guardSensitivity: 'aggressive' | 'standard' | 'relaxed';
  gpuUtilizationMode: 'balanced' | 'max-gpu';
  cudaMjpegDecode: boolean;
  segments: StreamSegmentState[];
  activeEncoderCount: number;
  aborted: boolean;
  cleaned: boolean;
  finalizing: boolean;
}

interface CompletedExportDownload {
  token: string;
  filePath: string;
  tempDir: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  expiresAt: number;
}

const STREAM_TEMP_ROOT = path.resolve(os.tmpdir(), 'trgvc-stream-exports');
const MAX_COMPLETED_EXPORT_DOWNLOADS = 6;
const COMPLETED_EXPORT_TTL_MS = 15 * 60 * 1000;
const DOWNLOAD_TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseAudioMasterBody(raw: unknown): AudioMasterConfig {
  if (!raw) return DEFAULT_AUDIO_MASTER;
  try {
    const parsed =
      typeof raw === 'string'
        ? (JSON.parse(raw) as Partial<AudioMasterConfig>)
        : (raw as Partial<AudioMasterConfig>);
    return normalizeAudioMaster(DEFAULT_AUDIO_MASTER, parsed);
  } catch {
    return DEFAULT_AUDIO_MASTER;
  }
}

function writeBufferWithBackpressure(
  writable: NodeJS.WritableStream,
  chunk: Buffer
): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const onClose = () => {
      cleanup();
      reject(new Error('Target stream closed before chunk write completed.'));
    };
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const cleanup = () => {
      writable.off('error', onError);
      writable.off('close', onClose);
      writable.off('drain', onDrain);
    };

    writable.on('error', onError);
    writable.on('close', onClose);

    try {
      const ok = writable.write(chunk);
      if (ok) {
        cleanup();
        resolve();
      } else {
        writable.once('drain', onDrain);
      }
    } catch (err) {
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

function closeWriteStreamSafe(stream: fs.WriteStream | null): Promise<void> {
  if (!stream) return Promise.resolve();
  return new Promise((resolve) => {
    if (stream.writableEnded || stream.closed) {
      resolve();
      return;
    }
    const done = () => resolve();
    stream.once('finish', done);
    stream.once('close', done);
    stream.once('error', done);
    try {
      stream.end();
    } catch {
      resolve();
    }
  });
}

export function registerExportRoutes(
  app: express.Express,
  deps: RegisterExportRoutesDeps
): void {
  const { exportUpload, ffmpegRuntime } = deps;
  const {
    ffmpegBin,
    getExportCapabilities,
    getDetectedNvencPreset,
    probeSourceAudioCodec,
    probeExportedMediaStreams,
  } = ffmpegRuntime;

  const activeStreamSessions = new Map<string, StreamingExportSession>();
  const completedExportDownloads = new Map<string, CompletedExportDownload>();

  async function cleanupCompletedExportDownload(entry: CompletedExportDownload): Promise<void> {
    completedExportDownloads.delete(entry.token);
    await fs.promises.rm(entry.tempDir, { recursive: true, force: true }).catch(() => undefined);
  }

  async function registerCompletedExportDownload(options: {
    outputPath: string;
    tempDir: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<string> {
    while (completedExportDownloads.size >= MAX_COMPLETED_EXPORT_DOWNLOADS) {
      const oldest = completedExportDownloads.values().next().value as
        | CompletedExportDownload
        | undefined;
      if (!oldest) break;
      await cleanupCompletedExportDownload(oldest);
    }

    const keepName = path.basename(options.outputPath);
    try {
      const entries = await fs.promises.readdir(options.tempDir);
      await Promise.all(
        entries
          .filter((name) => name !== keepName)
          .map((name) =>
            fs.promises
              .rm(path.join(options.tempDir, name), { recursive: true, force: true })
              .catch(() => undefined)
          )
      );
    } catch {
      // Ignore cleanup errors on intermediate files
    }

    const token = crypto.randomUUID();
    const now = Date.now();
    completedExportDownloads.set(token, {
      token,
      filePath: options.outputPath,
      tempDir: options.tempDir,
      filename: options.filename.replace(/[\r\n"]/g, '_'),
      mimeType: options.mimeType,
      sizeBytes: options.sizeBytes,
      createdAt: now,
      expiresAt: now + COMPLETED_EXPORT_TTL_MS,
    });
    return token;
  }

  async function cleanupStreamSession(
    session: StreamingExportSession,
    options?: { preserveOutputDir?: boolean }
  ): Promise<void> {
    if (session.cleaned) return;
    session.cleaned = true;
    session.aborted = true;
    activeStreamSessions.delete(session.sessionId);

    for (const seg of session.segments) {
      seg.startupChunksBackup = [];
      seg.startupBackupBytes = 0;
      if (seg.proc && !seg.procExited) {
        try {
          seg.proc.stdin?.destroy();
        } catch {
          // Ignore
        }
        try {
          seg.proc.kill('SIGKILL');
        } catch {
          // Ignore
        }
      }
      if (seg.spoolStream) {
        try {
          seg.spoolStream.destroy();
        } catch {
          // Ignore
        }
        seg.spoolStream = null;
      }
    }

    if (session.audioPath) {
      await fs.promises.unlink(session.audioPath).catch(() => undefined);
    }
    if (!options?.preserveOutputDir) {
      await fs.promises.rm(session.tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  // Reap stale streaming sessions & expired disk-backed export downloads every 2 minutes
  const streamReaperTimer = setInterval(() => {
    const now = Date.now();
    for (const session of activeStreamSessions.values()) {
      if (!session.finalizing && now - session.lastActivityAt > STREAM_SESSION_TTL_MS) {
        void cleanupStreamSession(session);
      }
    }
    for (const entry of completedExportDownloads.values()) {
      if (now > entry.expiresAt) {
        void cleanupCompletedExportDownload(entry);
      }
    }
  }, 2 * 60 * 1000);
  streamReaperTimer.unref?.();

  function spawnLiveSegmentEncoder(
    session: StreamingExportSession,
    seg: StreamSegmentState
  ): void {
    const ffmpegArgs = buildStreamSegmentFfmpegArgs({
      inputPath: 'pipe:0',
      outputPath: seg.mkvPath,
      width: session.targetWidth,
      height: session.targetHeight,
      fps: session.targetFps,
      gpuBackend: seg.usedBackend,
      nvencPreset: seg.usedNvencPreset,
      videoFormat: session.videoFormatSpec.id,
      videoBitrateBps: session.targetBitrateBps,
      multiSession: session.maxConcurrentEncoders > 1,
      guardSensitivity: session.guardSensitivity,
      gpuUtilizationMode: session.gpuUtilizationMode,
      cudaMjpegDecode: seg.usedCudaMjpegDecode,
    });

    const proc = spawn(ffmpegBin, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    seg.proc = proc;
    seg.procExited = false;
    seg.procExitCode = null;
    seg.procStderr = '';
    session.activeEncoderCount += 1;

    proc.stdin?.on('error', () => {
      // Handled via proc exit / chunk write recovery
    });

    proc.stderr?.on('data', (chunk: Buffer) => {
      seg.procStderr = (seg.procStderr + chunk.toString('utf8')).slice(-2500);
    });

    seg.procExitPromise = new Promise((resolve) => {
      let settled = false;
      const finish = (code: number | null, spawnErr?: Error) => {
        if (settled) return;
        settled = true;
        seg.procExited = true;
        seg.procExitCode = code;
        session.activeEncoderCount = Math.max(0, session.activeEncoderCount - 1);
        if (code === 0) {
          seg.encodedReady = true;
        }
        resolve({ code, stderr: seg.procStderr, spawnErr });
        maybeScheduleSpooledSegments(session);
      };
      proc.on('error', (err) => finish(-1, err));
      proc.on('close', (code) => finish(code));
    });
  }

  async function encodeSpooledMjpegSegment(
    session: StreamingExportSession,
    seg: StreamSegmentState
  ): Promise<void> {
    if (session.aborted || seg.encodedReady) return;
    await closeWriteStreamSafe(seg.spoolStream);
    seg.spoolStream = null;

    const runWith = (
      backend: GpuEncoderBackend,
      nvPreset: NvencPreset,
      cudaMjpeg: boolean
    ) =>
      new Promise<{ code: number | null; stderr: string; spawnErr?: Error }>((resolve) => {
        const args = buildStreamSegmentFfmpegArgs({
          inputPath: seg.spoolPath,
          outputPath: seg.mkvPath,
          width: session.targetWidth,
          height: session.targetHeight,
          fps: session.targetFps,
          gpuBackend: backend,
          nvencPreset: nvPreset,
          videoFormat: session.videoFormatSpec.id,
          videoBitrateBps: session.targetBitrateBps,
          multiSession: session.maxConcurrentEncoders > 1,
          guardSensitivity: session.guardSensitivity,
          gpuUtilizationMode: session.gpuUtilizationMode,
          cudaMjpegDecode: cudaMjpeg,
        });
        const proc = spawn(ffmpegBin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
        seg.proc = proc;
        seg.procExited = false;
        let stderrTail = '';
        proc.stderr?.on('data', (chunk: Buffer) => {
          stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
        });
        proc.on('error', (err) => {
          seg.procExited = true;
          resolve({ code: -1, stderr: stderrTail, spawnErr: err });
        });
        proc.on('close', (code) => {
          seg.procExited = true;
          resolve({ code, stderr: stderrTail });
        });
      });

    session.activeEncoderCount += 1;
    try {
      let backend: GpuEncoderBackend = session.preferredBackend;
      let nvPreset: NvencPreset = getDetectedNvencPreset();
      let useCudaMjpeg = backend === 'nvenc' && session.cudaMjpegDecode;
      let result = await runWith(backend, nvPreset, useCudaMjpeg);

      if (!session.aborted && result.code !== 0 && backend === 'nvenc' && useCudaMjpeg) {
        useCudaMjpeg = false;
        result = await runWith('nvenc', nvPreset, false);
      }
      if (!session.aborted && result.code !== 0 && backend === 'nvenc' && nvPreset === 'p4-hq') {
        nvPreset = 'p4';
        result = await runWith('nvenc', nvPreset, false);
      }
      if (!session.aborted && result.code !== 0 && backend === 'nvenc' && nvPreset === 'p4') {
        nvPreset = 'fast';
        result = await runWith('nvenc', nvPreset, false);
      }
      if (!session.aborted && result.code !== 0 && backend !== 'cpu') {
        console.warn(
          `Streamed segment #${seg.index} GPU encoder (${getEncoderNameForBackend(backend)}) failed; falling back to CPU:`,
          result.stderr
        );
        backend = 'cpu';
        result = await runWith('cpu', nvPreset, false);
      }

      if (session.aborted) return;
      if (result.code !== 0) {
        throw new Error(
          `Segment #${seg.index} encode failed: ${result.stderr || result.spawnErr?.message || 'Unknown FFmpeg error'}`
        );
      }

      seg.usedBackend = backend;
      seg.usedNvencPreset = nvPreset;
      seg.usedCudaMjpegDecode = useCudaMjpeg;
      if (backend === 'cpu') {
        session.usedBackend = 'cpu';
      }
      seg.encodedReady = true;
      await fs.promises.unlink(seg.spoolPath).catch(() => undefined);
    } finally {
      session.activeEncoderCount = Math.max(0, session.activeEncoderCount - 1);
      maybeScheduleSpooledSegments(session);
    }
  }

  function maybeScheduleSpooledSegments(session: StreamingExportSession): void {
    if (session.aborted || session.inputKind !== 'mjpeg') return;
    for (const seg of session.segments) {
      if (session.activeEncoderCount >= session.maxConcurrentEncoders) break;
      if (
        seg.mode === 'spool-disk' &&
        seg.ended &&
        !seg.encodedReady &&
        !seg.spooledEncodePromise &&
        seg.bytesReceived > 0
      ) {
        seg.spooledEncodePromise = encodeSpooledMjpegSegment(session, seg);
        seg.spooledEncodePromise.catch(() => undefined);
      }
    }
  }

  async function convertSegmentToDiskSpool(
    seg: StreamSegmentState,
    extraChunk?: Buffer
  ): Promise<void> {
    if (seg.proc && !seg.procExited) {
      try {
        seg.proc.stdin?.destroy();
      } catch {
        // Ignore
      }
      try {
        seg.proc.kill('SIGKILL');
      } catch {
        // Ignore
      }
    }
    seg.mode = 'spool-disk';
    if (!seg.spoolStream) {
      seg.spoolStream = fs.createWriteStream(seg.spoolPath, {
        flags: 'a',
        highWaterMark: 2 * 1024 * 1024,
      });
    }
    if (seg.startupChunksBackup.length > 0) {
      const backups = seg.startupChunksBackup;
      seg.startupChunksBackup = [];
      seg.startupBackupBytes = 0;
      for (const backup of backups) {
        if (backup.byteLength > 0) {
          await writeBufferWithBackpressure(seg.spoolStream, backup);
        }
      }
    }
    if (extraChunk && extraChunk.byteLength > 0) {
      await writeBufferWithBackpressure(seg.spoolStream, extraChunk);
    }
  }

  app.post(
    '/api/export/mp4',
    exportUpload.fields([
      { name: 'bitstream', maxCount: 1 },
      { name: 'frames', maxCount: 1 },
      { name: 'audio', maxCount: 1 },
      { name: 'video', maxCount: 1 },
    ]),
    async (req, res) => {
      const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
      const bitstreamFile = files.bitstream?.[0];
      const framesFile = files.frames?.[0];
      const audioFile = files.audio?.[0];
      const videoFile = files.video?.[0];

      const bitstreamPath = bitstreamFile?.path;
      const framesPath = framesFile?.path;
      const audioPath = audioFile?.path;
      const videoPath = videoFile?.path;

      if (!bitstreamPath && !framesPath && !videoPath) {
        res
          .status(400)
          .json({ error: 'No rendered frames or video stream uploaded for video export.' });
        return;
      }

      const streamMode = normalizeExportStreamMode(req.body?.streamMode);
      const includeAudio = streamMode !== 'video-only' && Boolean(audioPath || videoPath);
      const videoFormatSpec = getVideoFormatSpec(req.body?.videoFormat);
      const audioMaster = parseAudioMasterBody(req.body?.audioMaster);

      const outputPath = path.join(
        os.tmpdir(),
        `trgvc-export-${crypto.randomUUID()}.${videoFormatSpec.extension}`
      );
      const tempWrappedVideoPath = path.join(
        os.tmpdir(),
        `trgvc-wrap-${crypto.randomUUID()}.${videoFormatSpec.extension}`
      );
      let cleaned = false;
      let activeFfmpeg: ReturnType<typeof spawn> | null = null;
      let clientAborted = false;

      const cleanupFiles = () => {
        if (cleaned) return;
        cleaned = true;
        if (bitstreamPath) void fs.promises.unlink(bitstreamPath).catch(() => undefined);
        if (framesPath) void fs.promises.unlink(framesPath).catch(() => undefined);
        if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
        if (videoPath) void fs.promises.unlink(videoPath).catch(() => undefined);
        void fs.promises.unlink(tempWrappedVideoPath).catch(() => undefined);
        void fs.promises.unlink(outputPath).catch(() => undefined);
      };

      res.on('close', () => {
        if (!res.writableEnded) {
          clientAborted = true;
          activeFfmpeg?.kill('SIGKILL');
          cleanupFiles();
        }
      });

      const widthRaw = Number(req.body?.width);
      const heightRaw = Number(req.body?.height);
      const clipStartRaw = Number(req.body?.clipStart);
      const clipDurationRaw = Number(req.body?.clipDuration);

      const targetWidth = normalizeEvenDimension(widthRaw, 1920);
      const targetHeight = normalizeEvenDimension(heightRaw, 1080);
      const targetBitrateBps = resolveCbrTargetBitrateBps(targetWidth, targetHeight);
      const targetFps = normalizeExportFps(req.body?.fps);
      const audioQuality = normalizeExportAudioQuality(req.body?.audioQuality);
      const gpuRequested =
        req.body?.gpuAcceleration !== 'false' && req.body?.gpuAcceleration !== 'off';
      const bitstreamCodec: BitstreamVideoCodec =
        req.body?.bitstreamCodec === 'h264' ? 'h264' : 'hevc';

      const clipStartSec = Number.isFinite(clipStartRaw) && clipStartRaw >= 0 ? clipStartRaw : 0;
      const clipDurationSec =
        Number.isFinite(clipDurationRaw) && clipDurationRaw > 0 ? clipDurationRaw : undefined;
      const audioFilter = includeAudio
        ? buildFfmpegAudioMasterFilter(audioMaster, clipDurationSec)
        : null;

      const downloadFilename = buildMediaExportFilename(
        typeof req.body?.filename === 'string' ? req.body.filename : 'trgvc-clip',
        videoFormatSpec.extension,
        streamMode === 'video-only' ? 'video-only' : undefined
      );

      const caps = await getExportCapabilities();
      const isCpuOnlyFormat =
        videoFormatSpec.id === 'webm-vp9' ||
        videoFormatSpec.id === 'mov-prores' ||
        videoFormatSpec.id === 'gif-hq';
      const preferredBackend: GpuEncoderBackend = isCpuOnlyFormat
        ? 'cpu'
        : gpuRequested && caps.gpuAvailable
          ? caps.activeBackend
          : 'cpu';

      const sourceAudioCodec =
        includeAudio && audioPath ? await probeSourceAudioCodec(audioPath) : null;

      const spawnFfmpeg = (
        ffmpegArgs: string[]
      ): Promise<{ code: number | null; stderr: string; spawnErr?: Error }> => {
        return new Promise((resolve) => {
          const proc = spawn(ffmpegBin, ffmpegArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
          activeFfmpeg = proc;
          let stderrTail = '';
          proc.stderr?.on('data', (chunk: Buffer) => {
            stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
          });
          proc.on('error', (err) => {
            resolve({ code: -1, stderr: stderrTail, spawnErr: err });
          });
          proc.on('close', (code) => {
            resolve({ code, stderr: stderrTail });
          });
        });
      };

      const runFfmpegEncode = (
        backend: GpuEncoderBackend,
        codecForAudio: string | null,
        nvencPreset: NvencPreset = getDetectedNvencPreset()
      ): Promise<{ code: number | null; stderr: string; spawnErr?: Error }> => {
        const ffmpegArgs = bitstreamPath
          ? buildBitstreamRemuxFfmpegArgs({
              bitstreamPath,
              codec: bitstreamCodec,
              audioPath: includeAudio ? (audioPath ?? null) : null,
              outputPath,
              fps: targetFps,
              clipStartSec,
              clipDurationSec,
              audioQuality,
              sourceAudioCodec: codecForAudio,
              videoFormat: videoFormatSpec.id,
              includeAudio,
              audioFilter,
            })
          : framesPath
            ? buildHevcMjpegFfmpegArgs({
                framesPath,
                audioPath: includeAudio ? (audioPath ?? null) : null,
                outputPath,
                width: targetWidth,
                height: targetHeight,
                fps: targetFps,
                clipStartSec,
                clipDurationSec,
                crf: 21,
                videoBitrateBps: targetBitrateBps,
                preset: 'veryfast',
                audioQuality,
                sourceAudioCodec: codecForAudio,
                gpuBackend: backend,
                skipScale: true,
                normalizeColorRange: true,
                nvencPreset,
                videoFormat: videoFormatSpec.id,
                includeAudio,
                audioFilter,
              })
            : buildHevcFfmpegArgs({
                inputPath: videoPath!,
                outputPath,
                width: Number.isFinite(widthRaw) && widthRaw > 0 ? targetWidth : undefined,
                height: Number.isFinite(heightRaw) && heightRaw > 0 ? targetHeight : undefined,
                fps: targetFps,
                crf: 21,
                videoBitrateBps: targetBitrateBps,
                preset: 'veryfast',
                audioQuality,
                sourceAudioCodec: codecForAudio,
                gpuBackend: backend,
                nvencPreset,
                videoFormat: videoFormatSpec.id,
                includeAudio,
                audioFilter,
              });

        return spawnFfmpeg(ffmpegArgs);
      };

      const evaluateProbe = (probe: ExportedMediaProbe) =>
        evaluateExportedMediaHealth(probe, {
          clipDurationSec,
          fps: targetFps,
          includeAudio,
        });

      const isProbeHealthy = (probe: ExportedMediaProbe): boolean => evaluateProbe(probe).ok;

      try {
        let usedBackend: GpuEncoderBackend = preferredBackend;
        let usedNvencPreset: NvencPreset = getDetectedNvencPreset();
        let usedAudioCodecHint = sourceAudioCodec;
        let forcedUniversalAac = false;
        let result = await runFfmpegEncode(usedBackend, usedAudioCodecHint, usedNvencPreset);

        if (
          !bitstreamPath &&
          !clientAborted &&
          result.code !== 0 &&
          usedBackend === 'nvenc' &&
          usedNvencPreset === 'p4-hq'
        ) {
          usedNvencPreset = 'p4';
          result = await runFfmpegEncode('nvenc', usedAudioCodecHint, usedNvencPreset);
        }

        if (
          !bitstreamPath &&
          !clientAborted &&
          result.code !== 0 &&
          usedBackend === 'nvenc' &&
          usedNvencPreset === 'p4'
        ) {
          usedNvencPreset = 'fast';
          result = await runFfmpegEncode('nvenc', usedAudioCodecHint, usedNvencPreset);
        }

        if (!bitstreamPath && !clientAborted && result.code !== 0 && usedBackend !== 'cpu') {
          console.warn(
            `GPU encoder (${getEncoderNameForBackend(usedBackend)}) failed; falling back to CPU:`,
            result.stderr
          );
          usedBackend = 'cpu';
          result = await runFfmpegEncode(usedBackend, usedAudioCodecHint, usedNvencPreset);
        }

        const initialAudioMode = includeAudio
          ? resolveMp4AudioEncodeArgs(audioQuality, usedAudioCodecHint, {
              videoFormat: videoFormatSpec.id,
              hasAudioFilter: Boolean(audioFilter),
            }).modeLabel
          : 'none';
        if (!clientAborted && result.code !== 0 && initialAudioMode === 'stream-copy') {
          console.warn('Audio stream-copy fallback to lossless ALAC:', result.stderr);
          usedAudioCodecHint = 'pcm_s16le';
          result = await runFfmpegEncode(usedBackend, usedAudioCodecHint, usedNvencPreset);
        }

        let mediaProbe: ExportedMediaProbe | null = null;
        if (!clientAborted && result.code === 0) {
          mediaProbe = await probeExportedMediaStreams(outputPath);
        }

        const runTwoStepBitstreamFallback = async (stripInBandHeaders: boolean) => {
          const hevcTag: 'hvc1' | 'hev1' | undefined =
            bitstreamCodec === 'hevc' ? (stripInBandHeaders ? 'hvc1' : 'hev1') : undefined;
          const wrapArgs = buildBitstreamVideoWrapArgs({
            bitstreamPath: bitstreamPath!,
            codec: bitstreamCodec,
            outputPath: tempWrappedVideoPath,
            fps: targetFps,
            stripInBandHeaders,
          });
          const wrapRes = await spawnFfmpeg(wrapArgs);
          if (clientAborted || wrapRes.code !== 0) {
            result = wrapRes;
            mediaProbe = null;
            return;
          }

          if (includeAudio && audioPath) {
            const muxArgs = buildContainerAudioMuxArgs({
              videoContainerPath: tempWrappedVideoPath,
              codec: bitstreamCodec,
              audioPath,
              outputPath,
              clipStartSec,
              clipDurationSec,
              audioQuality,
              sourceAudioCodec: usedAudioCodecHint,
              videoFormat: videoFormatSpec.id,
              audioFilter,
              hevcTag,
            });
            result = await spawnFfmpeg(muxArgs);
            mediaProbe =
              !clientAborted && result.code === 0
                ? await probeExportedMediaStreams(outputPath)
                : null;

            const stepHealth = mediaProbe ? evaluateProbe(mediaProbe) : null;
            if (
              !clientAborted &&
              (result.code !== 0 ||
                (stepHealth !== null && stepHealth.videoOk && !stepHealth.audioOk))
            ) {
              console.warn('Two-step mux audio fallback to universal AAC 320k stereo 48kHz.');
              forcedUniversalAac = true;
              const universalMuxArgs = buildContainerAudioMuxArgs({
                videoContainerPath: tempWrappedVideoPath,
                codec: bitstreamCodec,
                audioPath,
                outputPath,
                clipStartSec,
                clipDurationSec,
                audioQuality: 'aac-320',
                sourceAudioCodec: null,
                videoFormat: videoFormatSpec.id,
                audioFilter,
                forceUniversalAac: true,
                hevcTag,
              });
              result = await spawnFfmpeg(universalMuxArgs);
              mediaProbe =
                !clientAborted && result.code === 0
                  ? await probeExportedMediaStreams(outputPath)
                  : null;
            }
          } else {
            await fs.promises.copyFile(tempWrappedVideoPath, outputPath);
            result = wrapRes;
            mediaProbe = await probeExportedMediaStreams(outputPath);
          }
        };

        if (
          bitstreamPath &&
          !clientAborted &&
          (result.code !== 0 || (mediaProbe !== null && !isProbeHealthy(mediaProbe)))
        ) {
          console.warn(
            'Primary WebCodecs bitstream remux failed verification; running two-step container mux fallback (Pass 3a: strip in-band headers).',
            {
              code: result.code,
              reason: mediaProbe ? evaluateProbe(mediaProbe).reason : 'ffmpeg-exit-error',
              mediaProbe,
            }
          );
          await runTwoStepBitstreamFallback(true);

          const pass3aHealth = mediaProbe ? evaluateProbe(mediaProbe) : null;
          if (
            !clientAborted &&
            (result.code !== 0 || (pass3aHealth !== null && !pass3aHealth.videoOk))
          ) {
            console.warn(
              'Two-step Pass 3a still incomplete; retrying Pass 3b preserving in-band parameter sets (hev1).',
              {
                code: result.code,
                reason: pass3aHealth?.reason ?? 'ffmpeg-exit-error',
                mediaProbe,
              }
            );
            await runTwoStepBitstreamFallback(false);
          }
        }

        if (
          !bitstreamPath &&
          includeAudio &&
          !clientAborted &&
          result.code === 0 &&
          mediaProbe !== null &&
          !isProbeHealthy(mediaProbe) &&
          audioQuality !== 'aac-320'
        ) {
          console.warn('Re-encoding audio to AAC 320k after post-export audio verification failure.');
          forcedUniversalAac = true;
          const retryArgs = framesPath
            ? buildHevcMjpegFfmpegArgs({
                framesPath,
                audioPath: audioPath ?? null,
                outputPath,
                width: targetWidth,
                height: targetHeight,
                fps: targetFps,
                clipStartSec,
                clipDurationSec,
                crf: 21,
                videoBitrateBps: targetBitrateBps,
                preset: 'veryfast',
                audioQuality: 'aac-320',
                sourceAudioCodec: null,
                gpuBackend: usedBackend,
                skipScale: true,
                normalizeColorRange: true,
                nvencPreset: usedNvencPreset,
                videoFormat: videoFormatSpec.id,
                includeAudio: true,
                audioFilter,
              })
            : buildHevcFfmpegArgs({
                inputPath: videoPath!,
                outputPath,
                width: Number.isFinite(widthRaw) && widthRaw > 0 ? targetWidth : undefined,
                height: Number.isFinite(heightRaw) && heightRaw > 0 ? targetHeight : undefined,
                fps: targetFps,
                crf: 21,
                videoBitrateBps: targetBitrateBps,
                preset: 'veryfast',
                audioQuality: 'aac-320',
                sourceAudioCodec: null,
                gpuBackend: usedBackend,
                nvencPreset: usedNvencPreset,
                videoFormat: videoFormatSpec.id,
                includeAudio: true,
                audioFilter,
              });
          result = await spawnFfmpeg(retryArgs);
          mediaProbe =
            !clientAborted && result.code === 0
              ? await probeExportedMediaStreams(outputPath)
              : null;
        }

        if (clientAborted) {
          cleanupFiles();
          return;
        }

        if (result.spawnErr) {
          console.error('FFmpeg spawn error:', result.spawnErr);
          cleanupFiles();
          if (!res.headersSent) {
            res.status(500).json({
              error: 'Server FFmpeg media encoder is unavailable.',
            });
          }
          return;
        }

        if (result.code !== 0) {
          console.error(`FFmpeg export failed (code ${result.code}):`, result.stderr);
          cleanupFiles();
          if (!res.headersSent) {
            res.status(500).json({
              error: `Failed to encode video to .${videoFormatSpec.extension}.`,
            });
          }
          return;
        }

        const finalHealth = mediaProbe ? evaluateProbe(mediaProbe) : null;
        if (finalHealth && !finalHealth.videoOk) {
          console.error('Exported file failed final video duration/frame verification:', {
            reason: finalHealth.reason,
            clipDurationSec,
            targetFps,
            bitstream: Boolean(bitstreamPath),
            mediaProbe,
          });
          cleanupFiles();
          if (!res.headersSent) {
            if (bitstreamPath) {
              res.status(422).json({
                code: 'BITSTREAM_INCOMPLETE',
                error:
                  'Hardware WebCodecs GPU bitstream failed duration/frame verification; falling back to server encoder.',
                reason: finalHealth.reason,
              });
            } else {
              res.status(500).json({
                error: `Exported video stream was incomplete (${finalHealth.reason ?? 'unknown video verification error'}).`,
              });
            }
          }
          return;
        }

        if (includeAudio && finalHealth && !finalHealth.audioOk) {
          console.error('Exported file failed final audio verification:', {
            reason: finalHealth.reason,
            mediaProbe,
          });
          cleanupFiles();
          if (!res.headersSent) {
            res.status(500).json({
              error:
                'Audio track could not be muxed cleanly into the exported video. Please try AAC 320k or re-upload the audio file.',
            });
          }
          return;
        }

        const finalAudioMode = includeAudio
          ? forcedUniversalAac
            ? 'aac-320'
            : resolveMp4AudioEncodeArgs(audioQuality, usedAudioCodecHint, {
                videoFormat: videoFormatSpec.id,
                hasAudioFilter: Boolean(audioFilter),
              }).modeLabel
          : 'none';
        const stat = await fs.promises.stat(outputPath);
        const isWebCodecsGpu = Boolean(bitstreamPath);
        const videoCodecHeader = isWebCodecsGpu
          ? bitstreamCodec
          : videoFormatSpec.id === 'webm-vp9'
            ? 'vp9'
            : videoFormatSpec.id === 'mov-prores'
              ? 'prores'
              : videoFormatSpec.id === 'gif-hq'
                ? 'gif'
                : videoFormatSpec.id === 'mp4-h264' ||
                    videoFormatSpec.id === 'mov-studio' ||
                    videoFormatSpec.id === 'ts-mpeg'
                  ? 'h264'
                  : 'hevc';
        const videoEncoderHeader = isWebCodecsGpu
          ? `webcodecs-${bitstreamCodec}-gpu`
          : videoFormatSpec.id === 'webm-vp9'
            ? 'libvpx-vp9'
            : videoFormatSpec.id === 'mov-prores'
              ? 'prores_ks'
              : videoFormatSpec.id === 'gif-hq'
                ? 'gif-palettegen'
                : videoCodecHeader === 'h264'
                  ? usedBackend === 'cpu'
                    ? 'libx264'
                    : `h264_${usedBackend}`
                  : getEncoderNameForBackend(usedBackend);

        res.setHeader('Content-Type', videoFormatSpec.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('X-Video-Format', videoFormatSpec.id);
        res.setHeader('X-Export-Mode', streamMode);
        res.setHeader('X-Video-Codec', videoCodecHeader);
        res.setHeader('X-Video-Encoder', videoEncoderHeader);
        res.setHeader('X-Gpu-Accelerated', isWebCodecsGpu || usedBackend !== 'cpu' ? 'true' : 'false');
        res.setHeader('X-Audio-Mode', finalAudioMode);
        res.setHeader(
          'X-Audio-Verified',
          includeAudio && mediaProbe?.probeAvailable && mediaProbe.hasAudio ? 'true' : 'false'
        );
        res.setHeader(
          'X-Audio-Mastered',
          includeAudio && hasActiveAudioMasterProcessing(audioMaster) ? 'true' : 'false'
        );
        res.setHeader('X-Export-Fps', String(targetFps));
        res.setHeader('X-Video-Rate-Control', 'CBR');
        res.setHeader('X-Video-Bitrate-Mbps', String(Math.round(targetBitrateBps / 1_000_000)));

        const stream = fs.createReadStream(outputPath);
        stream.on('error', (streamErr) => {
          console.error('Error streaming exported video:', streamErr);
          cleanupFiles();
          if (!res.headersSent) {
            res.status(500).json({ error: 'Failed to read encoded video output.' });
          } else {
            res.destroy();
          }
        });
        res.on('finish', cleanupFiles);
        stream.pipe(res);
      } catch (err) {
        console.error('Export error:', err);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Encoded video output file could not be verified.' });
        }
      }
    }
  );

  app.post('/api/export/stream/start', exportUpload.single('audio'), async (req, res) => {
    const audioFile = req.file;
    const audioPath = audioFile?.path ?? null;

    if (activeStreamSessions.size >= MAX_ACTIVE_STREAM_SESSIONS) {
      if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
      res.status(429).json({
        error: 'Too many concurrent export sessions are active. Please wait for an export to finish.',
      });
      return;
    }

    const streamMode = normalizeExportStreamMode(req.body?.streamMode);
    const includeAudio = streamMode !== 'video-only' && Boolean(audioPath);
    const videoFormatSpec = getVideoFormatSpec(req.body?.videoFormat);
    const audioMaster = parseAudioMasterBody(req.body?.audioMaster);

    const inputKind: 'mjpeg' | 'bitstream' =
      req.body?.inputKind === 'bitstream' ? 'bitstream' : 'mjpeg';
    const bitstreamCodec: BitstreamVideoCodec =
      req.body?.bitstreamCodec === 'h264' ? 'h264' : 'hevc';

    const segmentCountRaw = Number(req.body?.segmentCount);
    const segmentCount = Math.max(
      1,
      Math.min(8, Number.isFinite(segmentCountRaw) ? Math.floor(segmentCountRaw) : 1)
    );

    const widthRaw = Number(req.body?.width);
    const heightRaw = Number(req.body?.height);
    const clipStartRaw = Number(req.body?.clipStart);
    const clipDurationRaw = Number(req.body?.clipDuration);

    const targetWidth = normalizeEvenDimension(widthRaw, 1920);
    const targetHeight = normalizeEvenDimension(heightRaw, 1080);
    const targetBitrateBps = resolveCbrTargetBitrateBps(targetWidth, targetHeight);
    const targetFps = normalizeExportFps(req.body?.fps);
    const audioQuality = normalizeExportAudioQuality(req.body?.audioQuality);
    const gpuRequested =
      req.body?.gpuAcceleration !== 'false' && req.body?.gpuAcceleration !== 'off';
    const rawSensitivity = req.body?.guardSensitivity;
    const guardSensitivity: 'aggressive' | 'standard' | 'relaxed' =
      rawSensitivity === 'aggressive' || rawSensitivity === 'relaxed'
        ? rawSensitivity
        : 'standard';
    const gpuUtilizationMode: 'balanced' | 'max-gpu' =
      req.body?.gpuUtilizationMode === 'balanced' ? 'balanced' : 'max-gpu';

    const clipStartSec = Number.isFinite(clipStartRaw) && clipStartRaw >= 0 ? clipStartRaw : 0;
    const clipDurationSec =
      Number.isFinite(clipDurationRaw) && clipDurationRaw > 0 ? clipDurationRaw : undefined;
    const audioFilter = includeAudio
      ? buildFfmpegAudioMasterFilter(audioMaster, clipDurationSec)
      : null;
    const downloadFilename = buildMediaExportFilename(
      typeof req.body?.filename === 'string' ? req.body.filename : 'trgvc-clip',
      videoFormatSpec.extension,
      streamMode === 'video-only' ? 'video-only' : undefined
    );

    const sessionId = crypto.randomUUID();
    const tempDir = path.resolve(STREAM_TEMP_ROOT, sessionId);
    if (!tempDir.startsWith(STREAM_TEMP_ROOT + path.sep)) {
      if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
      res.status(500).json({ error: 'Invalid export session path.' });
      return;
    }

    try {
      await fs.promises.mkdir(tempDir, { recursive: true });
      const caps = await getExportCapabilities();
      const isCpuOnlyStreamFormat =
        videoFormatSpec.id === 'webm-vp9' ||
        videoFormatSpec.id === 'mov-prores' ||
        videoFormatSpec.id === 'gif-hq';
      const preferredBackend: GpuEncoderBackend = isCpuOnlyStreamFormat
        ? 'cpu'
        : gpuRequested && caps.gpuAvailable
          ? caps.activeBackend
          : 'cpu';

      const sourceAudioCodec =
        includeAudio && audioPath ? await probeSourceAudioCodec(audioPath) : null;
      const maxConcurrentEncoders =
        inputKind === 'mjpeg'
          ? getMaxConcurrentLiveServerEncoders(
              preferredBackend,
              segmentCount,
              gpuUtilizationMode,
              { width: targetWidth, height: targetHeight }
            )
          : 0;

      const nvPreset = getDetectedNvencPreset();
      const cudaMjpegDecode =
        inputKind === 'mjpeg' &&
        preferredBackend === 'nvenc' &&
        Boolean(caps.cudaMjpegDecode);
      const segments: StreamSegmentState[] = [];
      for (let i = 0; i < segmentCount; i++) {
        const shouldPipeLive = inputKind === 'mjpeg' && i < maxConcurrentEncoders;
        const seg: StreamSegmentState = {
          index: i,
          mode: shouldPipeLive ? 'live-pipe' : 'spool-disk',
          mkvPath: path.join(tempDir, `seg-${i}.mkv`),
          spoolPath: path.join(
            tempDir,
            inputKind === 'bitstream' ? `seg-${i}.${bitstreamCodec}` : `seg-${i}.mjpeg`
          ),
          spoolStream: null,
          proc: null,
          procExitPromise: null,
          procExited: false,
          procExitCode: null,
          procStderr: '',
          usedBackend: preferredBackend,
          usedNvencPreset: nvPreset,
          usedCudaMjpegDecode: cudaMjpegDecode,
          chunksReceived: 0,
          bytesReceived: 0,
          startupChunksBackup: [],
          startupBackupBytes: 0,
          ended: false,
          encodedReady: false,
          spooledEncodePromise: null,
          writeChain: Promise.resolve(),
        };
        segments.push(seg);
      }

      const session: StreamingExportSession = {
        sessionId,
        tempDir,
        createdAt: Date.now(),
        lastActivityAt: Date.now(),
        inputKind,
        bitstreamCodec,
        segmentCount,
        streamMode,
        includeAudio,
        audioPath,
        audioMaster,
        videoFormatSpec,
        targetWidth,
        targetHeight,
        targetBitrateBps,
        targetFps,
        audioQuality,
        clipStartSec,
        clipDurationSec,
        audioFilter,
        downloadFilename,
        preferredBackend,
        usedBackend: preferredBackend,
        sourceAudioCodec,
        maxConcurrentEncoders,
        guardSensitivity,
        gpuUtilizationMode,
        cudaMjpegDecode,
        segments,
        activeEncoderCount: 0,
        aborted: false,
        cleaned: false,
        finalizing: false,
      };

      let liveEncoderCount = 0;
      for (const seg of segments) {
        if (seg.mode === 'live-pipe') {
          spawnLiveSegmentEncoder(session, seg);
          liveEncoderCount += 1;
        }
      }

      activeStreamSessions.set(sessionId, session);

      const resolveStreamEncoderLabel = (
        backend: GpuEncoderBackend,
        formatId: string
      ): string => {
        if (formatId === 'webm-vp9') return 'libvpx-vp9';
        if (formatId === 'mov-prores') return 'prores_ks';
        if (formatId === 'gif-hq') return 'gif-palettegen';
        const hevcName = getEncoderNameForBackend(backend);
        if (formatId === 'mp4-h264' || formatId === 'mov-studio' || formatId === 'ts-mpeg') {
          return hevcName.replace(/^hevc_/, 'h264_').replace(/^libx265$/, 'libx264');
        }
        return hevcName;
      };

      res.json({
        sessionId,
        backend: preferredBackend,
        encoder: resolveStreamEncoderLabel(preferredBackend, videoFormatSpec.id),
        liveEncoderCount,
        maxConcurrentEncoders,
        segmentCount,
      });
    } catch (err) {
      if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
      await fs.promises.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to initialize streaming export session.',
      });
    }
  });

  app.post(
    '/api/export/stream/:sessionId/chunk',
    express.raw({ type: 'application/octet-stream', limit: STREAM_MAX_CHUNK_BYTES }),
    async (req, res) => {
      const { sessionId } = req.params;
      if (!isValidStreamSessionId(sessionId)) {
        res.status(400).json({ error: 'Invalid streaming export session ID.' });
        return;
      }
      const session = activeStreamSessions.get(sessionId);
      if (!session || session.aborted || session.finalizing) {
        res.status(404).json({ error: 'Streaming export session not found or already closed.' });
        return;
      }

      const segIdx = Number(req.query.segment);
      if (!Number.isInteger(segIdx) || segIdx < 0 || segIdx >= session.segmentCount) {
        res.status(400).json({ error: 'Invalid export segment index.' });
        return;
      }

      const chunkBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      req.body = undefined;
      const chunkByteLength = chunkBuffer.byteLength;
      if (chunkByteLength === 0) {
        res.status(400).json({ error: 'Empty chunk payload.' });
        return;
      }

      session.lastActivityAt = Date.now();
      const seg = session.segments[segIdx];

      const op = seg.writeChain.then(async () => {
        if (session.aborted) {
          throw new Error('Export session aborted.');
        }

        seg.chunksReceived += 1;
        seg.bytesReceived += chunkByteLength;

        const MAX_STARTUP_RECOVERY_CHUNKS = 4;
        const MAX_STARTUP_RECOVERY_BYTES = 28 * 1024 * 1024;
        const isWithinStartupRecovery =
          seg.chunksReceived <= MAX_STARTUP_RECOVERY_CHUNKS &&
          (seg.chunksReceived === 1 || seg.startupChunksBackup.length === seg.chunksReceived - 1);

        if (seg.mode === 'live-pipe') {
          if (!seg.proc || seg.procExited || !seg.proc.stdin || seg.proc.stdin.destroyed) {
            if (isWithinStartupRecovery) {
              console.warn(
                `Live GPU encoder for segment #${seg.index} exited during warm-up (chunk #${seg.chunksReceived}); converting cleanly to disk-spool NVENC:`,
                seg.procStderr || 'pipe closed'
              );
              await convertSegmentToDiskSpool(seg, chunkBuffer);
              return;
            }
            throw new Error(
              `Live GPU encoder for segment #${seg.index} stopped unexpectedly: ${seg.procStderr || 'pipe closed'}`
            );
          }

          const shouldBufferForStartup =
            isWithinStartupRecovery &&
            seg.startupBackupBytes + chunkByteLength <= MAX_STARTUP_RECOVERY_BYTES;
          if (shouldBufferForStartup) {
            seg.startupChunksBackup.push(Buffer.from(chunkBuffer));
            seg.startupBackupBytes += chunkByteLength;
          } else if (seg.startupChunksBackup.length > 0 && seg.chunksReceived > MAX_STARTUP_RECOVERY_CHUNKS) {
            // Live FFmpeg has successfully processed >4 chunks past NVENC lookahead warm-up;
            // release startup recovery buffers immediately to keep server RAM flat.
            seg.startupChunksBackup = [];
            seg.startupBackupBytes = 0;
          }

          try {
            await writeBufferWithBackpressure(seg.proc.stdin, chunkBuffer);
          } catch (writeErr) {
            if (shouldBufferForStartup) {
              console.warn(
                `Live GPU encoder pipe write failed for segment #${seg.index} during warm-up (chunk #${seg.chunksReceived}); converting cleanly to disk-spool NVENC.`
              );
              await convertSegmentToDiskSpool(seg);
              return;
            }
            if (isWithinStartupRecovery) {
              await convertSegmentToDiskSpool(seg, chunkBuffer);
              return;
            }
            throw writeErr;
          }
          return;
        }

        if (!seg.spoolStream) {
          seg.spoolStream = fs.createWriteStream(seg.spoolPath, {
            flags: 'a',
            highWaterMark: 2 * 1024 * 1024,
          });
        }
        await writeBufferWithBackpressure(seg.spoolStream, chunkBuffer);
      });

      seg.writeChain = op.catch(() => undefined);

      try {
        await op;
        res.json({
          ok: true,
          bytes: chunkByteLength,
          mode: seg.mode,
          memory: getServerMemorySnapshot(),
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to stream frame chunk to encoder.',
        });
      }
    }
  );

  app.post('/api/export/stream/:sessionId/segment-done', async (req, res) => {
    const { sessionId } = req.params;
    if (!isValidStreamSessionId(sessionId)) {
      res.status(400).json({ error: 'Invalid streaming export session ID.' });
      return;
    }
    const session = activeStreamSessions.get(sessionId);
    if (!session || session.aborted) {
      res.status(404).json({ error: 'Streaming export session not found.' });
      return;
    }

    const segIdx = Number(req.query.segment ?? req.body?.segment);
    if (!Number.isInteger(segIdx) || segIdx < 0 || segIdx >= session.segmentCount) {
      res.status(400).json({ error: 'Invalid export segment index.' });
      return;
    }

    session.lastActivityAt = Date.now();
    const seg = session.segments[segIdx];
    await seg.writeChain;
    seg.ended = true;

    if (seg.mode === 'live-pipe') {
      if (
        seg.procExited &&
        seg.procExitCode !== 0 &&
        seg.startupChunksBackup.length > 0 &&
        seg.startupChunksBackup.length === seg.chunksReceived
      ) {
        await convertSegmentToDiskSpool(seg);
        await closeWriteStreamSafe(seg.spoolStream);
        seg.spoolStream = null;
        maybeScheduleSpooledSegments(session);
      } else if (seg.proc && seg.proc.stdin && !seg.proc.stdin.destroyed) {
        try {
          seg.proc.stdin.end();
        } catch {
          // Ignore close error
        }
      }
    } else if (seg.mode === 'spool-disk') {
      await closeWriteStreamSafe(seg.spoolStream);
      seg.spoolStream = null;
      maybeScheduleSpooledSegments(session);
    }

    res.json({ ok: true, mode: seg.mode });
  });

  app.delete('/api/export/stream/:sessionId', async (req, res) => {
    const { sessionId } = req.params;
    if (!isValidStreamSessionId(sessionId)) {
      res.status(400).json({ error: 'Invalid streaming export session ID.' });
      return;
    }
    const session = activeStreamSessions.get(sessionId);
    if (session) {
      await cleanupStreamSession(session);
    }
    res.json({ ok: true });
  });

  app.post('/api/export/stream/:sessionId/finish', async (req, res) => {
    const { sessionId } = req.params;
    if (!isValidStreamSessionId(sessionId)) {
      res.status(400).json({ error: 'Invalid streaming export session ID.' });
      return;
    }
    const session = activeStreamSessions.get(sessionId);
    if (!session || session.aborted) {
      res.status(404).json({ error: 'Streaming export session not found or already closed.' });
      return;
    }
    if (session.finalizing) {
      res.status(409).json({ error: 'Export session is already finalizing.' });
      return;
    }

    session.finalizing = true;
    session.lastActivityAt = Date.now();
    let activeMuxProc: ReturnType<typeof spawn> | null = null;

    res.on('close', () => {
      if (!res.writableEnded) {
        session.aborted = true;
        activeMuxProc?.kill('SIGKILL');
        void cleanupStreamSession(session);
      }
    });

    const spawnFfmpegMux = (
      args: string[]
    ): Promise<{ code: number | null; stderr: string; spawnErr?: Error }> =>
      new Promise((resolve) => {
        const proc = spawn(ffmpegBin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
        activeMuxProc = proc;
        let stderrTail = '';
        proc.stderr?.on('data', (chunk: Buffer) => {
          stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
        });
        proc.on('error', (err) => resolve({ code: -1, stderr: stderrTail, spawnErr: err }));
        proc.on('close', (code) => resolve({ code, stderr: stderrTail }));
      });

    const outputPath = path.join(session.tempDir, `final.${session.videoFormatSpec.extension}`);

    try {
      for (const seg of session.segments) {
        await seg.writeChain;
        seg.ended = true;
        if (seg.mode === 'live-pipe' && seg.proc?.stdin && !seg.proc.stdin.destroyed) {
          try {
            seg.proc.stdin.end();
          } catch {
            // Ignore
          }
        }
        if (seg.spoolStream) {
          await closeWriteStreamSafe(seg.spoolStream);
          seg.spoolStream = null;
        }
      }

      let usedAudioCodecHint = session.sourceAudioCodec;
      let forcedUniversalAac = false;

      if (session.inputKind === 'mjpeg') {
        for (const seg of session.segments) {
          if (seg.mode === 'live-pipe' && seg.procExitPromise) {
            const exitRes = await seg.procExitPromise;
            if (exitRes.code !== 0) {
              if (
                seg.startupChunksBackup.length > 0 &&
                seg.startupChunksBackup.length === seg.chunksReceived
              ) {
                await convertSegmentToDiskSpool(seg);
                await closeWriteStreamSafe(seg.spoolStream);
                seg.spoolStream = null;
              } else {
                throw new Error(
                  `Live GPU encoder failed on segment #${seg.index}: ${exitRes.stderr || exitRes.spawnErr?.message || 'non-zero exit'}`
                );
              }
            } else {
              seg.startupChunksBackup = [];
              seg.startupBackupBytes = 0;
            }
          }
        }

        const spooledSegments = session.segments.filter(
          (seg) => seg.mode === 'spool-disk' && !seg.encodedReady && seg.bytesReceived > 0
        );
        if (spooledSegments.length > 0) {
          maybeScheduleSpooledSegments(session);
          const remainingQueue = [...spooledSegments];
          const workerLoops = Array.from(
            { length: Math.min(Math.max(1, session.maxConcurrentEncoders), remainingQueue.length) },
            async () => {
              while (remainingQueue.length > 0 && !session.aborted) {
                const seg = remainingQueue.shift();
                if (!seg || seg.encodedReady) continue;
                if (seg.spooledEncodePromise) {
                  await seg.spooledEncodePromise;
                } else {
                  seg.spooledEncodePromise = encodeSpooledMjpegSegment(session, seg);
                  await seg.spooledEncodePromise;
                }
              }
            }
          );
          await Promise.all(workerLoops);
        }

        if (session.aborted) return;

        const validMkvPaths: string[] = [];
        for (const seg of session.segments) {
          if (seg.bytesReceived <= 0) continue;
          const stat = await fs.promises.stat(seg.mkvPath).catch(() => null);
          if (!stat || stat.size < 256) {
            throw new Error(`Encoded segment #${seg.index} is missing or empty.`);
          }
          validMkvPaths.push(seg.mkvPath);
        }
        if (validMkvPaths.length === 0) {
          throw new Error('No video frames were received by the streaming export session.');
        }

        const concatListPath = path.join(session.tempDir, 'concat.txt');
        const concatBody =
          validMkvPaths.map((p) => `file '${escapeFfmpegConcatPath(p)}'`).join('\n') + '\n';
        await fs.promises.writeFile(concatListPath, concatBody, 'utf8');

        const runConcatMux = (codecHint: string | null, forceAac: boolean) =>
          spawnFfmpegMux(
            buildStreamConcatMuxFfmpegArgs({
              concatListPath,
              audioPath: session.includeAudio ? session.audioPath : null,
              outputPath,
              clipStartSec: session.clipStartSec,
              clipDurationSec: session.clipDurationSec,
              audioQuality: forceAac ? 'aac-320' : session.audioQuality,
              sourceAudioCodec: codecHint,
              videoFormat: session.videoFormatSpec.id,
              includeAudio: session.includeAudio,
              audioFilter: session.audioFilter,
            })
          );

        let muxRes = await runConcatMux(usedAudioCodecHint, false);
        if (!session.aborted && muxRes.code !== 0 && session.includeAudio) {
          usedAudioCodecHint = null;
          muxRes = await runConcatMux(null, false);
        }
        if (!session.aborted && muxRes.code !== 0 && session.includeAudio) {
          forcedUniversalAac = true;
          muxRes = await runConcatMux(null, true);
        }
        if (session.aborted) return;
        if (muxRes.code !== 0) {
          throw new Error(`Final concat mux failed: ${muxRes.stderr || muxRes.spawnErr?.message}`);
        }
      } else {
        const combinedPath = path.join(
          session.tempDir,
          `combined.${session.bitstreamCodec === 'h264' ? 'h264' : 'h265'}`
        );
        const outStream = fs.createWriteStream(combinedPath);
        try {
          for (const seg of session.segments) {
            if (seg.bytesReceived <= 0) continue;
            await new Promise<void>((resolve, reject) => {
              const rs = fs.createReadStream(seg.spoolPath);
              rs.on('error', reject);
              rs.on('end', resolve);
              rs.pipe(outStream, { end: false });
            });
          }
        } finally {
          await closeWriteStreamSafe(outStream);
        }

        const runBitstreamMux = (codecHint: string | null, forceAac: boolean) =>
          spawnFfmpegMux(
            buildBitstreamRemuxFfmpegArgs({
              bitstreamPath: combinedPath,
              codec: session.bitstreamCodec,
              audioPath: session.includeAudio ? session.audioPath : null,
              outputPath,
              fps: session.targetFps,
              clipStartSec: session.clipStartSec,
              clipDurationSec: session.clipDurationSec,
              audioQuality: forceAac ? 'aac-320' : session.audioQuality,
              sourceAudioCodec: codecHint,
              videoFormat: session.videoFormatSpec.id,
              includeAudio: session.includeAudio,
              audioFilter: session.audioFilter,
            })
          );

        let muxRes = await runBitstreamMux(usedAudioCodecHint, false);
        if (!session.aborted && muxRes.code !== 0 && session.includeAudio) {
          usedAudioCodecHint = null;
          muxRes = await runBitstreamMux(null, false);
        }
        if (!session.aborted && muxRes.code !== 0 && session.includeAudio) {
          forcedUniversalAac = true;
          muxRes = await runBitstreamMux(null, true);
        }
        if (session.aborted) return;
        if (muxRes.code !== 0) {
          throw new Error(`Bitstream remux failed: ${muxRes.stderr || muxRes.spawnErr?.message}`);
        }
      }

      const stat = await fs.promises.stat(outputPath);
      if (!stat || stat.size < 1024) {
        throw new Error('Final streamed export output file is unexpectedly empty.');
      }

      const probe = await probeExportedMediaStreams(outputPath);
      const health = evaluateExportedMediaHealth(probe, {
        clipDurationSec: session.clipStartSec >= 0 ? session.clipDurationSec : 0,
        fps: session.targetFps,
        includeAudio: session.includeAudio,
      });
      if (!health.ok) {
        if (session.inputKind === 'bitstream') {
          await cleanupStreamSession(session);
          res.status(422).json({
            code: 'BITSTREAM_INCOMPLETE',
            reason: health.reason,
            error: health.reason || 'Hardware bitstream failed media integrity verification.',
          });
          return;
        }
        throw new Error(health.reason || 'Streamed export failed media integrity verification.');
      }

      const finalAudioMode = !session.includeAudio
        ? 'none'
        : forcedUniversalAac
          ? 'aac-320'
          : resolveMp4AudioEncodeArgs(session.audioQuality, usedAudioCodecHint, {
              videoFormat: session.videoFormatSpec.id,
              hasAudioFilter: Boolean(session.audioFilter),
            }).modeLabel;

      const finalCodec =
        session.inputKind === 'bitstream'
          ? session.bitstreamCodec
          : session.videoFormatSpec.id === 'webm-vp9'
            ? 'vp9'
            : session.videoFormatSpec.id === 'mov-prores'
              ? 'prores'
              : session.videoFormatSpec.id === 'gif-hq'
                ? 'gif'
                : session.videoFormatSpec.id === 'mp4-h264' ||
                    session.videoFormatSpec.id === 'mov-studio' ||
                    session.videoFormatSpec.id === 'ts-mpeg'
                  ? 'h264'
                  : 'hevc';

      const finalEncoder =
        session.inputKind === 'bitstream'
          ? session.bitstreamCodec === 'h264'
            ? 'webcodecs-h264'
            : 'webcodecs-hevc'
          : session.videoFormatSpec.id === 'webm-vp9'
            ? 'libvpx-vp9'
            : session.videoFormatSpec.id === 'mov-prores'
              ? 'prores_ks'
              : session.videoFormatSpec.id === 'gif-hq'
                ? 'gif-palettegen'
                : session.videoFormatSpec.id === 'mp4-h264' ||
                    session.videoFormatSpec.id === 'mov-studio' ||
                    session.videoFormatSpec.id === 'ts-mpeg'
                  ? getEncoderNameForBackend(session.usedBackend)
                      .replace(/^hevc_/, 'h264_')
                      .replace(/^libx265$/, 'libx264')
                  : getEncoderNameForBackend(session.usedBackend);

      const finalGpuUsed =
        session.inputKind === 'bitstream' ||
        (session.videoFormatSpec.id !== 'webm-vp9' &&
          session.videoFormatSpec.id !== 'mov-prores' &&
          session.videoFormatSpec.id !== 'gif-hq' &&
          session.usedBackend !== 'cpu');

      const finalBackend =
        session.inputKind === 'bitstream' ? 'webcodecs' : session.usedBackend;
      const finalPipeline =
        session.inputKind === 'bitstream'
          ? 'live-stream-webcodecs'
          : session.usedBackend === 'nvenc'
            ? 'live-stream-nvenc'
            : session.usedBackend === 'cpu'
              ? 'live-stream-cpu'
              : 'live-stream-gpu';
      const finalBitrateMbps = Math.round(session.targetBitrateBps / 1_000_000);

      const wantsFileUrl =
        req.query.delivery === 'file-url' ||
        String(req.headers['x-export-delivery'] || '').toLowerCase() === 'file-url';

      if (wantsFileUrl) {
        await cleanupStreamSession(session, { preserveOutputDir: true });
        const downloadToken = await registerCompletedExportDownload({
          outputPath,
          tempDir: session.tempDir,
          filename: session.downloadFilename,
          mimeType: session.videoFormatSpec.mimeType,
          sizeBytes: stat.size,
        });
        res.json({
          delivery: 'file-url',
          downloadUrl: `/api/export/download/${downloadToken}?download=1`,
          previewUrl: `/api/export/download/${downloadToken}`,
          filename: session.downloadFilename,
          sizeBytes: stat.size,
          codec: finalCodec,
          encoder: finalEncoder,
          gpuUsed: finalGpuUsed,
          audioMode: finalAudioMode,
          audioMastered: Boolean(session.audioFilter),
          fps: session.targetFps,
          bitrateMbps: finalBitrateMbps,
          backend: finalBackend,
          pipeline: finalPipeline,
        });
        return;
      }

      res.setHeader('Content-Type', session.videoFormatSpec.mimeType);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', `attachment; filename="${session.downloadFilename}"`);
      res.setHeader('X-Video-Codec', finalCodec);
      res.setHeader('X-Video-Encoder', finalEncoder);
      res.setHeader('X-Gpu-Accelerated', finalGpuUsed ? 'true' : 'false');
      res.setHeader('X-Audio-Mode', finalAudioMode);
      res.setHeader('X-Audio-Mastered', session.audioFilter ? 'true' : 'false');
      res.setHeader('X-Export-Fps', String(session.targetFps));
      res.setHeader('X-Export-Backend', finalBackend);
      res.setHeader('X-Export-Pipeline', finalPipeline);
      res.setHeader('X-Video-Bitrate-Mbps', String(finalBitrateMbps));

      const stream = fs.createReadStream(outputPath);
      stream.on('error', (streamErr) => {
        console.error('Error streaming finished export:', streamErr);
        void cleanupStreamSession(session);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to read finalized video output.' });
        } else {
          res.destroy();
        }
      });
      res.on('finish', () => {
        void cleanupStreamSession(session);
      });
      stream.pipe(res);
    } catch (err) {
      console.error('Streaming export finish error:', err);
      await cleanupStreamSession(session);
      if (!res.headersSent) {
        res.status(500).json({
          error:
            err instanceof Error
              ? err.message
              : 'Streaming video export failed during finalization.',
        });
      }
    }
  });

  // Zero-RAM disk-backed export download & Range-enabled video preview endpoint
  app.get('/api/export/download/:token', async (req, res) => {
    const token = String(req.params.token || '').trim();
    if (!DOWNLOAD_TOKEN_RE.test(token)) {
      res.status(400).json({ error: 'Invalid export download token.' });
      return;
    }

    const entry = completedExportDownloads.get(token);
    if (!entry || Date.now() > entry.expiresAt) {
      if (entry) {
        void cleanupCompletedExportDownload(entry);
      }
      res
        .status(404)
        .json({ error: 'Export download has expired or was cleaned up. Please re-export.' });
      return;
    }

    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(entry.filePath);
      if (!stat.isFile()) {
        res.status(404).json({ error: 'Exported media file is unavailable.' });
        return;
      }
    } catch {
      void cleanupCompletedExportDownload(entry);
      res.status(404).json({ error: 'Exported media file is unavailable.' });
      return;
    }

    const totalSize = stat.size;
    const forceDownload = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Disposition',
      `${forceDownload ? 'attachment' : 'inline'}; filename="${entry.filename}"`
    );

    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : '';
    if (rangeHeader.startsWith('bytes=')) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const rawStart = match[1];
      const rawEnd = match[2];
      let start = rawStart ? Number.parseInt(rawStart, 10) : 0;
      let end = rawEnd ? Number.parseInt(rawEnd, 10) : totalSize - 1;
      if (!rawStart && rawEnd) {
        const suffixLen = Number.parseInt(rawEnd, 10);
        start = Math.max(0, totalSize - suffixLen);
        end = totalSize - 1;
      }
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end >= totalSize ||
        start > end
      ) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      const rangeStream = fs.createReadStream(entry.filePath, { start, end });
      rangeStream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.destroy();
      });
      rangeStream.pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(totalSize));
    const fullStream = fs.createReadStream(entry.filePath);
    fullStream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    fullStream.pipe(res);
  });

  app.post('/api/export/audio', exportUpload.single('audio'), async (req, res) => {
    const audioPath = req.file?.path;
    if (!audioPath) {
      res.status(400).json({ error: 'No audio file uploaded for audio export.' });
      return;
    }

    const audioFormatSpec = getAudioFormatSpec(req.body?.audioFormat);
    const audioMaster = parseAudioMasterBody(req.body?.audioMaster);
    const clipStartRaw = Number(req.body?.clipStart);
    const clipDurationRaw = Number(req.body?.clipDuration);
    const clipStartSec = Number.isFinite(clipStartRaw) && clipStartRaw >= 0 ? clipStartRaw : 0;
    const clipDurationSec =
      Number.isFinite(clipDurationRaw) && clipDurationRaw > 0 ? clipDurationRaw : undefined;

    const outputPath = path.join(
      os.tmpdir(),
      `trgvc-audio-${crypto.randomUUID()}.${audioFormatSpec.extension}`
    );
    let cleaned = false;
    let activeFfmpeg: ReturnType<typeof spawn> | null = null;
    let clientAborted = false;

    const cleanupFiles = () => {
      if (cleaned) return;
      cleaned = true;
      void fs.promises.unlink(audioPath).catch(() => undefined);
      void fs.promises.unlink(outputPath).catch(() => undefined);
    };

    res.on('close', () => {
      if (!res.writableEnded) {
        clientAborted = true;
        activeFfmpeg?.kill('SIGKILL');
        cleanupFiles();
      }
    });

    const downloadFilename = buildMediaExportFilename(
      typeof req.body?.filename === 'string' ? req.body.filename : 'trgvc-master',
      audioFormatSpec.extension,
      hasActiveAudioMasterProcessing(audioMaster) ? 'master' : undefined
    );

    const ffmpegArgs = buildAudioOnlyFfmpegArgs({
      audioPath,
      outputPath,
      format: audioFormatSpec.id,
      clipStartSec,
      clipDurationSec,
      audioMaster,
    });

    try {
      const result = await new Promise<{ code: number | null; stderr: string; spawnErr?: Error }>(
        (resolve) => {
          const proc = spawn(ffmpegBin, ffmpegArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
          activeFfmpeg = proc;
          let stderrTail = '';
          proc.stderr?.on('data', (chunk: Buffer) => {
            stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
          });
          proc.on('error', (err) => resolve({ code: -1, stderr: stderrTail, spawnErr: err }));
          proc.on('close', (code) => resolve({ code, stderr: stderrTail }));
        }
      );

      if (clientAborted) {
        cleanupFiles();
        return;
      }

      if (result.spawnErr || result.code !== 0) {
        console.error(`FFmpeg audio export failed (code ${result.code}):`, result.stderr);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({
            error: `Failed to export audio as .${audioFormatSpec.extension}.`,
          });
        }
        return;
      }

      const stat = await fs.promises.stat(outputPath);
      res.setHeader('Content-Type', audioFormatSpec.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('X-Export-Mode', 'audio-only');
      res.setHeader('X-Audio-Format', audioFormatSpec.id);
      res.setHeader(
        'X-Audio-Mastered',
        hasActiveAudioMasterProcessing(audioMaster) ? 'true' : 'false'
      );

      const stream = fs.createReadStream(outputPath);
      stream.on('error', (streamErr) => {
        console.error('Error streaming exported audio:', streamErr);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to read exported audio output.' });
        } else {
          res.destroy();
        }
      });
      res.on('finish', cleanupFiles);
      stream.pipe(res);
    } catch (err) {
      console.error('Audio export error:', err);
      cleanupFiles();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Exported audio output file could not be verified.' });
      }
    }
  });
}

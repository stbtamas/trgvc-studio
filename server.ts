import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel, createPartFromUri } from '@google/genai';
import {
  buildHevcFfmpegArgs,
  buildHevcMjpegFfmpegArgs,
  buildMp4DownloadFilename,
  getEncoderNameForBackend,
  normalizeEvenDimension,
  normalizeExportAudioQuality,
  normalizeExportFps,
  resolveMp4AudioEncodeArgs,
  type ExportCapabilities,
  type GpuEncoderBackend,
} from './src/utils/hevcExport';
import { createZipBuffer, type ZipEntryInput } from './src/utils/zipBuilder';
import {
  shouldIncludeInWindowsInstallerKit,
  WINDOWS_INSTALLER_ARCHIVE_NAME,
} from './src/utils/windowsInstallerKit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

const TRANSCRIBE_INLINE_MAX_BYTES = 14 * 1024 * 1024; // Use Gemini Files API above 14 MB
const TRANSCRIBE_MAX_UPLOAD_MB = 500;
const TRANSCRIBE_MAX_UPLOAD_BYTES = TRANSCRIBE_MAX_UPLOAD_MB * 1024 * 1024; // 500 MB max audio upload
const EXPORT_MAX_UPLOAD_MB = 4096;
const EXPORT_MAX_UPLOAD_BYTES = EXPORT_MAX_UPLOAD_MB * 1024 * 1024; // 4 GB limit for 60fps 4K export

const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, file, cb) => {
      const ext =
        path
          .extname(file.originalname || '')
          .replace(/[^a-zA-Z0-9.]/g, '')
          .slice(0, 8) || '.audio';
      cb(null, `trgvc-lyrics-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: TRANSCRIBE_MAX_UPLOAD_BYTES,
    fieldSize: 50 * 1024 * 1024,
  },
});

const exportUpload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, file, cb) => {
      const ext =
        path
          .extname(file.originalname || '')
          .replace(/[^a-zA-Z0-9.]/g, '')
          .slice(0, 8) || (file.fieldname === 'frames' ? '.mjpeg' : '.bin');
      cb(null, `trgvc-src-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: EXPORT_MAX_UPLOAD_BYTES,
    fieldSize: 50 * 1024 * 1024,
  },
});

function runProcessCapture(
  cmd: string,
  args: string[],
  timeoutMs = 5000
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    const proc = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill('SIGKILL');
        resolve({ code: null, stdout, stderr: stderr + '\nTimed out' });
      }
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      stdout = (stdout + chunk.toString('utf8')).slice(-16000);
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-8000);
    });
    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code: -1, stdout, stderr: err.message });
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

function getBackendLabel(backend: GpuEncoderBackend): string {
  switch (backend) {
    case 'nvenc':
      return 'NVIDIA NVENC GPU (HEVC)';
    case 'amf':
      return 'AMD Radeon AMF GPU (HEVC)';
    case 'qsv':
      return 'Intel Quick Sync GPU (HEVC)';
    case 'videotoolbox':
      return 'Apple VideoToolbox GPU (HEVC)';
    case 'vaapi':
      return 'VA-API Hardware GPU (HEVC)';
    case 'cpu':
    default:
      return 'Multi-Core CPU (libx265)';
  }
}

let cachedCapabilitiesPromise: Promise<ExportCapabilities> | null = null;

async function probeGpuCapabilities(): Promise<ExportCapabilities> {
  const encodersRes = await runProcessCapture('ffmpeg', ['-hide_banner', '-encoders'], 4000);
  const encoderText = encodersRes.stdout;

  const candidates: Array<{ backend: GpuEncoderBackend; encoder: string; probeArgs: string[] }> = [
    {
      backend: 'nvenc',
      encoder: 'hevc_nvenc',
      probeArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=128x128:d=0.1', '-frames:v', '1', '-c:v', 'hevc_nvenc', '-f', 'null', '-'],
    },
    {
      backend: 'amf',
      encoder: 'hevc_amf',
      probeArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=128x128:d=0.1', '-frames:v', '1', '-c:v', 'hevc_amf', '-f', 'null', '-'],
    },
    {
      backend: 'qsv',
      encoder: 'hevc_qsv',
      probeArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=128x128:d=0.1', '-frames:v', '1', '-c:v', 'hevc_qsv', '-f', 'null', '-'],
    },
    {
      backend: 'videotoolbox',
      encoder: 'hevc_videotoolbox',
      probeArgs: ['-f', 'lavfi', '-i', 'color=c=black:s=128x128:d=0.1', '-frames:v', '1', '-c:v', 'hevc_videotoolbox', '-f', 'null', '-'],
    },
    {
      backend: 'vaapi',
      encoder: 'hevc_vaapi',
      probeArgs: [
        '-vaapi_device',
        '/dev/dri/renderD128',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=128x128:d=0.1',
        '-vf',
        'format=nv12,hwupload',
        '-frames:v',
        '1',
        '-c:v',
        'hevc_vaapi',
        '-f',
        'null',
        '-',
      ],
    },
  ];

  const compiledCandidates = candidates.filter((c) => encoderText.includes(c.encoder));
  const detectedEncoders: string[] = [];

  let activeBackend: GpuEncoderBackend = 'cpu';
  for (const candidate of compiledCandidates) {
    const probe = await runProcessCapture('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...candidate.probeArgs], 4000);
    if (probe.code === 0) {
      detectedEncoders.push(candidate.encoder);
      if (activeBackend === 'cpu') {
        activeBackend = candidate.backend;
      }
    }
  }

  return {
    gpuAvailable: activeBackend !== 'cpu',
    activeBackend,
    encoder: getEncoderNameForBackend(activeBackend),
    label: getBackendLabel(activeBackend),
    detectedEncoders,
    maxUploadMb: EXPORT_MAX_UPLOAD_MB,
    maxTranscribeMb: TRANSCRIBE_MAX_UPLOAD_MB,
  };
}

function getExportCapabilities(): Promise<ExportCapabilities> {
  if (!cachedCapabilitiesPromise) {
    cachedCapabilitiesPromise = probeGpuCapabilities().catch(() => ({
      gpuAvailable: false,
      activeBackend: 'cpu',
      encoder: 'libx265',
      label: getBackendLabel('cpu'),
      detectedEncoders: [],
      maxUploadMb: EXPORT_MAX_UPLOAD_MB,
      maxTranscribeMb: TRANSCRIBE_MAX_UPLOAD_MB,
    }));
  }
  return cachedCapabilitiesPromise;
}

async function probeSourceAudioCodec(audioPath: string): Promise<string | null> {
  const res = await runProcessCapture(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'a:0',
      '-show_entries',
      'stream=codec_name',
      '-of',
      'csv=p=0',
      audioPath,
    ],
    4000
  );
  if (res.code !== 0) return null;
  const line = res.stdout.trim().split(/\r?\n/)[0]?.trim().toLowerCase();
  return line || null;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeAudioMimeType(mimeType: string, originalName: string): string {
  const lower = originalName.toLowerCase();
  if (mimeType && mimeType.startsWith('audio/')) {
    if (mimeType === 'audio/x-wav') return 'audio/wav';
    if (mimeType === 'audio/x-m4a') return 'audio/mp4';
    return mimeType;
  }
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.m4a') || lower.endsWith('.aac')) return 'audio/mp4';
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return 'audio/mpeg';
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/export/capabilities', async (_req, res) => {
  const caps = await getExportCapabilities();
  res.json(caps);
});

async function collectWindowsKitEntries(
  rootDir: string,
  currentDir: string,
  out: ZipEntryInput[]
): Promise<void> {
  const dirents = await fs.promises.readdir(currentDir, { withFileTypes: true });
  for (const dirent of dirents) {
    const absPath = path.join(currentDir, dirent.name);
    const relPosix = path.relative(rootDir, absPath).replace(/\\/g, '/');
    if (!shouldIncludeInWindowsInstallerKit(relPosix)) {
      continue;
    }
    if (dirent.isDirectory()) {
      await collectWindowsKitEntries(rootDir, absPath, out);
    } else if (dirent.isFile()) {
      const [data, stat] = await Promise.all([
        fs.promises.readFile(absPath),
        fs.promises.stat(absPath),
      ]);
      out.push({
        name: `SIGNAL-TRGVC-Studio/${relPosix}`,
        data,
        mtime: stat.mtime,
      });
    }
  }
}

app.get('/api/installer/windows-kit.zip', async (_req, res) => {
  try {
    const entries: ZipEntryInput[] = [];
    await collectWindowsKitEntries(__dirname, __dirname, entries);
    const zipBuffer = createZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${WINDOWS_INSTALLER_ARCHIVE_NAME}"`
    );
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.send(zipBuffer);
  } catch (err) {
    console.error('Windows installer kit export failed:', err);
    res.status(500).json({ error: 'Failed to generate Windows installer archive.' });
  }
});

app.post('/api/lyrics/transcribe', upload.single('audio'), async (req, res) => {
  const tempFilePath = req.file?.path ?? null;
  let remoteGeminiFileName: string | null = null;
  let aiClient: GoogleGenAI | null = null;

  try {
    if (!req.file || !tempFilePath) {
      res.status(400).json({ error: 'No audio file uploaded.' });
      return;
    }

    const ai = getGeminiClient();
    aiClient = ai;
    const mimeType = normalizeAudioMimeType(req.file.mimetype, req.file.originalname);
    const durationHint = req.body?.duration ? Number(req.body.duration) : null;

    let audioPart:
      | { inlineData: { mimeType: string; data: string } }
      | ReturnType<typeof createPartFromUri>;

    if (req.file.size <= TRANSCRIBE_INLINE_MAX_BYTES) {
      const fileBuffer = await fs.promises.readFile(tempFilePath);
      audioPart = {
        inlineData: {
          mimeType,
          data: fileBuffer.toString('base64'),
        },
      };
    } else {
      let uploaded = await ai.files.upload({
        file: tempFilePath,
        config: { mimeType },
      });
      if (!uploaded.uri) {
        throw new Error('Failed to upload large audio file for transcription.');
      }
      remoteGeminiFileName = uploaded.name ?? null;

      // Poll until Gemini Files API finishes processing large uploads
      const remoteFileName = uploaded.name;
      if (remoteFileName && uploaded.state === 'PROCESSING') {
        const deadline = Date.now() + 90_000;
        while (uploaded.state === 'PROCESSING' && Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 1500));
          uploaded = await ai.files.get({ name: remoteFileName });
        }
        if (uploaded.state === 'FAILED') {
          throw new Error('Gemini audio processing failed for this file.');
        }
      }

      if (!uploaded.uri) {
        throw new Error('Uploaded audio file is missing a Gemini URI.');
      }

      audioPart = createPartFromUri(uploaded.uri, uploaded.mimeType ?? mimeType);
    }

    const promptLines = [
      'Listen carefully to the uploaded song/audio track and transcribe all sung or spoken lyrics into precisely timed subtitle cues.',
      'Guidelines:',
      '- Break lyrics into natural, readable phrasing lines (typically 3 to 9 words per line, suitable for music video captions).',
      '- Provide accurate startTime and endTime in seconds (floating point, e.g. 12.45) matching when each line begins and ends in the audio.',
      '- Ensure lines are strictly chronological, non-overlapping (endTime <= next startTime), and never exceed the audio duration.',
      '- If there is a purely instrumental section with no vocals (like an intro or solo), skip it rather than inventing lyrics.',
      '- If the audio has no vocals at all, return an empty lyrics array and set isInstrumental to true.',
    ];

    if (durationHint && Number.isFinite(durationHint) && durationHint > 0) {
      promptLines.push(`- Total audio duration is approximately ${durationHint.toFixed(2)} seconds.`);
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          audioPart,
          {
            text: promptLines.join('\n'),
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a precision music transcription and lyric-timing specialist. Output only valid JSON matching the requested schema.',
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            lyrics: {
              type: Type.ARRAY,
              description: 'Chronological list of sung/spoken lyric lines with start and end timestamps in seconds.',
              items: {
                type: Type.OBJECT,
                properties: {
                  startTime: {
                    type: Type.NUMBER,
                    description: 'Start timestamp in seconds.',
                  },
                  endTime: {
                    type: Type.NUMBER,
                    description: 'End timestamp in seconds.',
                  },
                  text: {
                    type: Type.STRING,
                    description: 'Transcribed lyric line.',
                  },
                },
                required: ['startTime', 'endTime', 'text'],
              },
            },
            detectedLanguage: {
              type: Type.STRING,
              description: 'Primary language of the lyrics, e.g. English, Spanish, Instrumental.',
            },
            isInstrumental: {
              type: Type.BOOLEAN,
              description: 'True if no discernible vocals/lyrics exist in the track.',
            },
          },
          required: ['lyrics', 'detectedLanguage', 'isInstrumental'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty transcription response.' });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      lyrics?: Array<{ startTime: number; endTime: number; text: string }>;
      detectedLanguage?: string;
      isInstrumental?: boolean;
    };

    const sanitizedLyrics = (parsed.lyrics ?? [])
      .filter((item) => typeof item.text === 'string' && item.text.trim().length > 0)
      .map((item, idx) => {
        const start = Math.max(0, Number(item.startTime) || 0);
        const end = Math.max(start + 0.4, Number(item.endTime) || start + 2.5);
        return {
          id: `cue-${Date.now()}-${idx}`,
          startTime: Number(start.toFixed(2)),
          endTime: Number(end.toFixed(2)),
          text: item.text.trim(),
        };
      })
      .sort((a, b) => a.startTime - b.startTime);

    res.json({
      lyrics: sanitizedLyrics,
      detectedLanguage: parsed.detectedLanguage ?? 'Unknown',
      isInstrumental: Boolean(parsed.isInstrumental),
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unexpected error while transcribing audio lyrics.';
    console.error('Lyrics transcription error:', err);
    const status = message.includes('GEMINI_API_KEY') ? 500 : 502;
    res.status(status).json({ error: message });
  } finally {
    if (tempFilePath) {
      void fs.promises.unlink(tempFilePath).catch(() => undefined);
    }
    if (remoteGeminiFileName && aiClient) {
      void aiClient.files.delete({ name: remoteGeminiFileName }).catch(() => undefined);
    }
  }
});

app.post(
  '/api/export/mp4',
  exportUpload.fields([
    { name: 'frames', maxCount: 1 },
    { name: 'audio', maxCount: 1 },
    { name: 'video', maxCount: 1 },
  ]),
  async (req, res) => {
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const framesFile = files.frames?.[0];
    const audioFile = files.audio?.[0];
    const videoFile = files.video?.[0];

    const framesPath = framesFile?.path;
    const audioPath = audioFile?.path;
    const videoPath = videoFile?.path;

    if (!framesPath && !videoPath) {
      res.status(400).json({ error: 'No rendered frames or video stream uploaded for MP4 export.' });
      return;
    }

    const outputPath = path.join(os.tmpdir(), `trgvc-hevc-${crypto.randomUUID()}.mp4`);
    let cleaned = false;
    let activeFfmpeg: ReturnType<typeof spawn> | null = null;
    let clientAborted = false;

    const cleanupFiles = () => {
      if (cleaned) return;
      cleaned = true;
      if (framesPath) void fs.promises.unlink(framesPath).catch(() => undefined);
      if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
      if (videoPath) void fs.promises.unlink(videoPath).catch(() => undefined);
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
    const targetFps = normalizeExportFps(req.body?.fps);
    const audioQuality = normalizeExportAudioQuality(req.body?.audioQuality);
    const gpuRequested =
      req.body?.gpuAcceleration !== 'false' && req.body?.gpuAcceleration !== 'off';

    const downloadFilename = buildMp4DownloadFilename(
      typeof req.body?.filename === 'string' ? req.body.filename : 'trgvc-clip'
    );

    const caps = await getExportCapabilities();
    const preferredBackend: GpuEncoderBackend =
      gpuRequested && caps.gpuAvailable ? caps.activeBackend : 'cpu';

    const sourceAudioCodec = audioPath ? await probeSourceAudioCodec(audioPath) : null;

    const runFfmpegEncode = (
      backend: GpuEncoderBackend,
      codecForAudio: string | null
    ): Promise<{ code: number | null; stderr: string; spawnErr?: Error }> => {
      return new Promise((resolve) => {
        const ffmpegArgs = framesPath
          ? buildHevcMjpegFfmpegArgs({
              framesPath,
              audioPath: audioPath ?? null,
              outputPath,
              width: targetWidth,
              height: targetHeight,
              fps: targetFps,
              clipStartSec:
                Number.isFinite(clipStartRaw) && clipStartRaw >= 0 ? clipStartRaw : 0,
              clipDurationSec:
                Number.isFinite(clipDurationRaw) && clipDurationRaw > 0
                  ? clipDurationRaw
                  : undefined,
              crf: 21,
              preset: 'veryfast',
              audioQuality,
              sourceAudioCodec: codecForAudio,
              gpuBackend: backend,
            })
          : buildHevcFfmpegArgs({
              inputPath: videoPath!,
              outputPath,
              width: Number.isFinite(widthRaw) && widthRaw > 0 ? targetWidth : undefined,
              height: Number.isFinite(heightRaw) && heightRaw > 0 ? targetHeight : undefined,
              fps: targetFps,
              crf: 21,
              preset: 'veryfast',
              audioQuality,
              sourceAudioCodec: codecForAudio,
              gpuBackend: backend,
            });

        const proc = spawn('ffmpeg', ffmpegArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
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

    try {
      let usedBackend: GpuEncoderBackend = preferredBackend;
      let usedAudioCodecHint = sourceAudioCodec;
      let result = await runFfmpegEncode(usedBackend, usedAudioCodecHint);

      // Automatic fallback 1: if hardware GPU encoder failed at runtime, fall back to CPU libx265
      if (!clientAborted && result.code !== 0 && usedBackend !== 'cpu') {
        console.warn(
          `GPU encoder (${getEncoderNameForBackend(usedBackend)}) failed; falling back to libx265:`,
          result.stderr
        );
        usedBackend = 'cpu';
        result = await runFfmpegEncode(usedBackend, usedAudioCodecHint);
      }

      // Automatic fallback 2: if stream-copy failed due to non-MP4 container quirks, fall back to lossless ALAC
      const initialAudioMode = resolveMp4AudioEncodeArgs(audioQuality, usedAudioCodecHint).modeLabel;
      if (!clientAborted && result.code !== 0 && initialAudioMode === 'stream-copy') {
        console.warn('Audio stream-copy fallback to lossless ALAC:', result.stderr);
        usedAudioCodecHint = 'pcm_s16le';
        result = await runFfmpegEncode(usedBackend, usedAudioCodecHint);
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
            error: 'Server MP4 H.265 (HEVC) encoder is unavailable.',
          });
        }
        return;
      }

      if (result.code !== 0) {
        console.error(`FFmpeg H.265 transcode failed (code ${result.code}):`, result.stderr);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({
            error: 'Failed to encode video to .mp4 H.265 (HEVC).',
          });
        }
        return;
      }

      const finalAudioMode = audioPath
        ? resolveMp4AudioEncodeArgs(audioQuality, usedAudioCodecHint).modeLabel
        : 'none';
      const stat = await fs.promises.stat(outputPath);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('X-Video-Codec', 'hevc');
      res.setHeader('X-Video-Encoder', getEncoderNameForBackend(usedBackend));
      res.setHeader('X-Gpu-Accelerated', usedBackend !== 'cpu' ? 'true' : 'false');
      res.setHeader('X-Audio-Mode', finalAudioMode);
      res.setHeader('X-Export-Fps', String(targetFps));

      const stream = fs.createReadStream(outputPath);
      stream.on('error', (streamErr) => {
        console.error('Error streaming transcoded MP4:', streamErr);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to read encoded .mp4 output.' });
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
        res.status(500).json({ error: 'Encoded .mp4 output file could not be verified.' });
      }
    }
  }
);

// Multer & payload upload size error handler
app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        const isTranscribe = req.path.includes('/lyrics/transcribe');
        res.status(413).json({
          error: isTranscribe
            ? `Uploaded audio exceeds the ${TRANSCRIBE_MAX_UPLOAD_MB} MB server transcription limit.`
            : `Uploaded export media exceeds the ${EXPORT_MAX_UPLOAD_MB / 1024} GB server export limit.`,
        });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    next(err);
  }
);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Warm hardware GPU encoder capability check
  void getExportCapabilities();

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `SIGNAL (TRGVC) server running at http://localhost:${PORT} (listening on 0.0.0.0:${PORT})`
    );
  });

  // Allow long-running large audio uploads, Gemini Files processing, and 60fps H.265 exports
  httpServer.requestTimeout = 30 * 60 * 1000;
  httpServer.headersTimeout = 65 * 1000;
  httpServer.keepAliveTimeout = 65 * 1000;
  httpServer.setTimeout(30 * 60 * 1000);
}

startServer();

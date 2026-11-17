import crypto from 'crypto';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  buildHevcFfmpegArgs,
  buildHevcMjpegFfmpegArgs,
  buildMp4DownloadFilename,
  normalizeEvenDimension,
} from './src/utils/hevcExport';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB limit for inline audio transcription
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
    fileSize: 1024 * 1024 * 1024, // 1 GB limit for high-res frame + audio export
  },
});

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

app.post('/api/lyrics/transcribe', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No audio file uploaded.' });
      return;
    }

    const ai = getGeminiClient();
    const mimeType = normalizeAudioMimeType(req.file.mimetype, req.file.originalname);
    const base64Audio = req.file.buffer.toString('base64');
    const durationHint = req.body?.duration ? Number(req.body.duration) : null;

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
          {
            inlineData: {
              mimeType,
              data: base64Audio,
            },
          },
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
    const cleanupFiles = () => {
      if (cleaned) return;
      cleaned = true;
      if (framesPath) void fs.promises.unlink(framesPath).catch(() => undefined);
      if (audioPath) void fs.promises.unlink(audioPath).catch(() => undefined);
      if (videoPath) void fs.promises.unlink(videoPath).catch(() => undefined);
      void fs.promises.unlink(outputPath).catch(() => undefined);
    };

    const widthRaw = Number(req.body?.width);
    const heightRaw = Number(req.body?.height);
    const fpsRaw = Number(req.body?.fps);
    const clipStartRaw = Number(req.body?.clipStart);
    const clipDurationRaw = Number(req.body?.clipDuration);

    const targetWidth = normalizeEvenDimension(widthRaw, 1920);
    const targetHeight = normalizeEvenDimension(heightRaw, 1080);
    const targetFps = Number.isFinite(fpsRaw) && fpsRaw > 0 ? fpsRaw : 30;
    const downloadFilename = buildMp4DownloadFilename(
      typeof req.body?.filename === 'string' ? req.body.filename : 'trgvc-clip'
    );

    const ffmpegArgs = framesPath
      ? buildHevcMjpegFfmpegArgs({
          framesPath,
          audioPath: audioPath ?? null,
          outputPath,
          width: targetWidth,
          height: targetHeight,
          fps: targetFps,
          clipStartSec: Number.isFinite(clipStartRaw) && clipStartRaw >= 0 ? clipStartRaw : 0,
          clipDurationSec:
            Number.isFinite(clipDurationRaw) && clipDurationRaw > 0 ? clipDurationRaw : undefined,
          crf: 21,
          preset: 'veryfast',
        })
      : buildHevcFfmpegArgs({
          inputPath: videoPath!,
          outputPath,
          width: Number.isFinite(widthRaw) && widthRaw > 0 ? targetWidth : undefined,
          height: Number.isFinite(heightRaw) && heightRaw > 0 ? targetHeight : undefined,
          fps: targetFps,
          crf: 21,
          preset: 'veryfast',
        });

    const ffmpegProc = spawn('ffmpeg', ffmpegArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderrTail = '';
    ffmpegProc.stderr?.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2500);
    });

    let clientAborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientAborted = true;
        ffmpegProc.kill('SIGKILL');
        cleanupFiles();
      }
    });

    ffmpegProc.on('error', (err) => {
      console.error('FFmpeg spawn error:', err);
      cleanupFiles();
      if (!res.headersSent) {
        res.status(500).json({
          error: 'Server MP4 H.265 (HEVC) encoder is unavailable.',
        });
      }
    });

    ffmpegProc.on('close', async (code) => {
      if (clientAborted) {
        cleanupFiles();
        return;
      }

      if (code !== 0) {
        console.error(`FFmpeg H.265 transcode failed (code ${code}):`, stderrTail);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({
            error: 'Failed to encode video to .mp4 H.265 (HEVC).',
          });
        }
        return;
      }

      try {
        const stat = await fs.promises.stat(outputPath);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('X-Video-Codec', 'hevc');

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
      } catch (statErr) {
        console.error('Missing transcoded MP4 output:', statErr);
        cleanupFiles();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Encoded .mp4 output file could not be verified.' });
        }
      }
    });
  }
);

// Multer file-size error handler
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        error: 'Uploaded media exceeds the server upload size limit.',
      });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIGNAL (TRGVC) server running at http://localhost:${PORT} (listening on 0.0.0.0:${PORT})`);
  });
}

startServer();

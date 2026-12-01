import { execFile } from 'child_process';
import type express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import type multer from 'multer';
import { GoogleGenAI, Type, ThinkingLevel, createPartFromUri } from '@google/genai';
import {
  buildGeminiKeyDiagnosticInfo,
  classifyGeminiApiError,
  parseTranscribedLyricsOutput,
  type GeminiKeyCandidate,
  type GeminiKeyDiagnosticInfo,
  type ParsedTranscriptionResult,
} from '../utils/geminiKeyResolver';
import {
  buildTimedLyricsChunkPrompt,
  getTimedLyricsModelCandidates,
  isNonLyricPlaceholder,
  planAudioTranscriptionChunks,
  stitchChunkedLyrics,
  type AudioTranscriptionChunkPlan,
  type ChunkLyricsResult,
} from '../utils/fullSongTranscription';
import {
  buildAiPictureUpscalePrompt,
  clampUpscaleDimension,
  pickClosestSupportedGeminiAspect,
  pickGeminiImageSizeForTarget,
  type AiUpscaleResolutionPreset,
  type AiUpscaleStyleMode,
} from '../utils/aiImageUpscale';

const execFileAsync = promisify(execFile);

export interface RegisterMediaAiRoutesDeps {
  upload: multer.Multer;
  transcribeInlineMaxBytes: number;
  resolveActiveGeminiKeyCandidates: () => {
    candidates: GeminiKeyCandidate[];
    hadPlaceholderOnly: boolean;
  };
  createGeminiClientForKey: (apiKey: string) => GoogleGenAI;
  ffmpegBin?: string;
  ffprobeBin?: string;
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

async function probeAudioDurationSec(
  ffprobeBin: string | undefined,
  filePath: string
): Promise<number | null> {
  if (!ffprobeBin) return null;
  try {
    const { stdout } = await execFileAsync(
      ffprobeBin,
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      { timeout: 15_000, maxBuffer: 256 * 1024 }
    );
    const parsed = Number.parseFloat(String(stdout ?? '').trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

async function extractAudioChunkMp3(
  ffmpegBin: string,
  inputPath: string,
  startSec: number,
  durationSec: number,
  outputPath: string
): Promise<Buffer> {
  // Output-seeking (-i input -ss start -t dur) is sample/frame-accurate even on VBR MP3s
  const args: string[] = ['-y', '-v', 'error', '-i', inputPath];
  if (startSec > 0.001) {
    args.push('-ss', startSec.toFixed(3));
  }
  if (durationSec > 0.05) {
    args.push('-t', durationSec.toFixed(3));
  }
  args.push(
    '-vn',
    '-ac',
    '1',
    '-ar',
    '24000',
    '-b:a',
    '96k',
    '-f',
    'mp3',
    outputPath
  );

  await execFileAsync(ffmpegBin, args, { timeout: 60_000, maxBuffer: 2 * 1024 * 1024 });
  const buf = await fs.promises.readFile(outputPath);
  if (!buf || buf.length < 128) {
    throw new Error('FFmpeg produced an empty audio segment.');
  }
  return buf;
}

function countRealWords(text: string): number {
  const cleaned = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !isNonLyricPlaceholder(line))
    .join(' ');
  const tokens = cleaned.match(/[\p{L}\p{N}']+/gu);
  return tokens ? tokens.length : 0;
}

class KeyRejectedError extends Error {
  originalError: unknown;
  constructor(originalError: unknown) {
    super('Gemini API key was rejected.');
    this.name = 'KeyRejectedError';
    this.originalError = originalError;
  }
}

export function registerMediaAiRoutes(
  app: express.Express,
  deps: RegisterMediaAiRoutesDeps
): void {
  const {
    upload,
    transcribeInlineMaxBytes,
    resolveActiveGeminiKeyCandidates,
    createGeminiClientForKey,
    ffmpegBin,
    ffprobeBin,
  } = deps;

  app.post('/api/lyrics/transcribe', upload.single('audio'), async (req, res) => {
    const tempFilePath = req.file?.path ?? null;
    const tempChunkFiles: string[] = [];
    const uploadedRemoteFiles: Array<{ client: GoogleGenAI; name: string }> = [];
    let activeKeyDiagnostics: GeminiKeyDiagnosticInfo | null = null;

    try {
      if (!req.file || !tempFilePath) {
        res.status(400).json({ error: 'No audio file uploaded.' });
        return;
      }

      const { candidates: keyCandidates, hadPlaceholderOnly } = resolveActiveGeminiKeyCandidates();
      if (keyCandidates.length === 0) {
        if (hadPlaceholderOnly) {
          throw new Error(
            'GEMINI_API_KEY is still set to a placeholder value (MY_GEMINI_API_KEY). Replace it with your real key in Settings > Secrets or Configure Gemini API Key.'
          );
        }
        throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
      }

      const mimeType = normalizeAudioMimeType(req.file.mimetype, req.file.originalname);
      const durationHintRaw = req.body?.duration ? Number(req.body.duration) : null;
      const durationHint =
        durationHintRaw && Number.isFinite(durationHintRaw) && durationHintRaw > 0
          ? durationHintRaw
          : null;
      const trackTitle =
        typeof req.body?.trackTitle === 'string' ? req.body.trackTitle.trim().slice(0, 140) : '';
      const artistName =
        typeof req.body?.artistName === 'string' ? req.body.artistName.trim().slice(0, 140) : '';

      // Probe exact audio duration via ffprobe when available so chunk boundaries match the real file
      const probedDuration = await probeAudioDurationSec(ffprobeBin, tempFilePath);
      const totalDurationSec = probedDuration ?? durationHint ?? 0;

      const plannedChunks = planAudioTranscriptionChunks(totalDurationSec);

      interface PreparedChunkAudio {
        plan: AudioTranscriptionChunkPlan;
        inlinePart: { inlineData: { mimeType: string; data: string } } | null;
      }

      let preparedChunks: PreparedChunkAudio[] = [];

      // Use FFmpeg to cleanly extract sample-accurate 24kHz mono 96kbps MP3 segments (~600 KB per 50s)
      if (ffmpegBin) {
        try {
          const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const extracted: PreparedChunkAudio[] = [];
          for (const plan of plannedChunks) {
            const chunkOutPath = path.join(
              os.tmpdir(),
              `trgvc-lyric-chunk-${runTag}-${plan.index}.mp3`
            );
            tempChunkFiles.push(chunkOutPath);
            const buf = await extractAudioChunkMp3(
              ffmpegBin,
              tempFilePath,
              plan.startSec,
              plan.durationSec,
              chunkOutPath
            );
            extracted.push({
              plan,
              inlinePart: {
                inlineData: {
                  mimeType: 'audio/mpeg',
                  data: buf.toString('base64'),
                },
              },
            });
          }
          preparedChunks = extracted;
        } catch (ffmpegErr) {
          console.warn(
            'FFmpeg audio chunking unavailable for lyrics transcription; falling back to original file:',
            ffmpegErr instanceof Error ? ffmpegErr.message : ffmpegErr
          );
          preparedChunks = [];
        }
      }

      // Fallback when FFmpeg is unavailable or fails on an exotic container: send full original file
      if (preparedChunks.length === 0) {
        const useInlineOriginal = req.file.size <= transcribeInlineMaxBytes;
        const singlePlan: AudioTranscriptionChunkPlan = {
          index: 0,
          startSec: 0,
          endSec: totalDurationSec,
          durationSec: totalDurationSec,
          overlapPrevSec: 0,
          overlapNextSec: 0,
        };
        preparedChunks = [
          {
            plan: singlePlan,
            inlinePart: useInlineOriginal
              ? {
                  inlineData: {
                    mimeType,
                    data: (await fs.promises.readFile(tempFilePath)).toString('base64'),
                  },
                }
              : null,
          },
        ];
      }

      const lyricsResponseSchema = {
        type: Type.OBJECT,
        properties: {
          lyrics: {
            type: Type.ARRAY,
            description:
              'Complete chronological list of every sung or spoken lyric line with startTime and endTime in seconds relative to 0.00s of this audio segment.',
            items: {
              type: Type.OBJECT,
              properties: {
                startTime: {
                  type: Type.NUMBER,
                  description: 'Start timestamp in seconds relative to 0.00s of this audio segment.',
                },
                endTime: {
                  type: Type.NUMBER,
                  description: 'End timestamp in seconds relative to 0.00s of this audio segment.',
                },
                text: {
                  type: Type.STRING,
                  description: 'Exact sung or spoken lyric line without section labels.',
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
            description: 'True only if no discernible vocals/lyrics exist anywhere in this audio segment.',
          },
        },
        required: ['lyrics', 'detectedLanguage', 'isInstrumental'],
      };

      const modelCandidates = getTimedLyricsModelCandidates(
        process.env.GEMINI_TRANSCRIBE_MODEL
      );
      const timedModels = modelCandidates.filter((m) => !m.includes('transcribe'));
      const asrModel =
        modelCandidates.find((m) => m.includes('transcribe')) ?? 'gemini-3.5-transcribe';

      const primaryKeyDiagnostics = buildGeminiKeyDiagnosticInfo(keyCandidates[0]);
      let stitchedFinal: ReturnType<typeof stitchChunkedLyrics> | null = null;
      let lastError: unknown = null;
      let chunksProcessedCount = 0;

      for (let keyIdx = 0; keyIdx < keyCandidates.length; keyIdx++) {
        const candidate: GeminiKeyCandidate = keyCandidates[keyIdx];
        activeKeyDiagnostics = buildGeminiKeyDiagnosticInfo(candidate);
        const ai = createGeminiClientForKey(candidate.apiKey);

        // If falling back to a single huge original file (> inline threshold), upload via Files API once
        let uploadedOriginalPart: ReturnType<typeof createPartFromUri> | null = null;
        if (preparedChunks.length === 1 && !preparedChunks[0].inlinePart) {
          try {
            let uploaded = await ai.files.upload({
              file: tempFilePath,
              config: { mimeType },
            });
            if (!uploaded.uri) {
              throw new Error('Failed to upload large audio file for transcription.');
            }
            if (uploaded.name) {
              uploadedRemoteFiles.push({ client: ai, name: uploaded.name });
            }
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
            uploadedOriginalPart = createPartFromUri(
              uploaded.uri,
              uploaded.mimeType ?? mimeType
            );
          } catch (uploadErr: unknown) {
            lastError = uploadErr;
            const classifiedUpload = classifyGeminiApiError(uploadErr, activeKeyDiagnostics);
            if (
              (classifiedUpload.code === 'INVALID_KEY' ||
                classifiedUpload.code === 'PERMISSION_DENIED') &&
              keyIdx + 1 < keyCandidates.length
            ) {
              continue;
            }
            break;
          }
        }

        const runStructuredTimedCall = async (
          audioPart:
            | { inlineData: { mimeType: string; data: string } }
            | ReturnType<typeof createPartFromUri>,
          plan: AudioTranscriptionChunkPlan,
          referenceTranscript?: string
        ): Promise<ParsedTranscriptionResult | null> => {
          const promptText = buildTimedLyricsChunkPrompt({
            chunkIndex: plan.index,
            totalChunks: preparedChunks.length,
            chunkDurationSec: plan.durationSec,
            globalStartSec: plan.startSec,
            totalDurationSec: totalDurationSec > 0 ? totalDurationSec : null,
            trackTitle,
            artistName,
            referenceTranscript,
          });

          const modelsToTry = timedModels.length > 0 ? timedModels : ['gemini-4-hydrogen'];
          let untimedFallback: ParsedTranscriptionResult | null = null;

          for (const modelName of modelsToTry) {
            const supportsThinkingLevel = modelName.startsWith('gemini-4-');
            const maxRetries = 2;

            for (let attempt = 0; attempt < maxRetries; attempt++) {
              try {
                const response = await ai.models.generateContent({
                  model: modelName,
                  contents: {
                    parts: [audioPart, { text: promptText }],
                  },
                  config: {
                    systemInstruction:
                      'You are a precision song lyric transcriber and subtitle timing specialist. Transcribe every sung and spoken word verbatim from start to end of the audio segment without skipping repeated choruses or truncating. Output only valid JSON matching the requested schema.',
                    ...(supportsThinkingLevel
                      ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                      : {}),
                    maxOutputTokens: 8192,
                    responseMimeType: 'application/json',
                    responseSchema: lyricsResponseSchema,
                  },
                });

                const rawText = (response.text ?? '').trim();
                const parsed = parseTranscribedLyricsOutput(
                  rawText,
                  plan.durationSec > 0 ? plan.durationSec : durationHint,
                  `chunk-${plan.index}`
                );
                if (parsed) {
                  if (parsed.hasExplicitTimestamps) {
                    return parsed;
                  }
                  if (!untimedFallback && parsed.lyrics.length > 0) {
                    untimedFallback = parsed;
                  }
                }
                break;
              } catch (attemptErr: unknown) {
                lastError = attemptErr;
                const classified = classifyGeminiApiError(attemptErr, activeKeyDiagnostics);
                if (classified.code === 'INVALID_KEY' || classified.code === 'PERMISSION_DENIED') {
                  throw new KeyRejectedError(attemptErr);
                }
                if (classified.retryable && attempt + 1 < maxRetries) {
                  const delayMs =
                    classified.code === 'QUOTA_EXCEEDED'
                      ? 1500 * (attempt + 1)
                      : 900 * (attempt + 1);
                  await new Promise((r) => setTimeout(r, delayMs));
                  continue;
                }
                if (!classified.tryNextModel && !classified.retryable) {
                  return untimedFallback;
                }
                break;
              }
            }
          }

          return untimedFallback;
        };

        let asrRateLimited = false;

        const runDedicatedAsrVocalCheck = async (
          audioPart:
            | { inlineData: { mimeType: string; data: string } }
            | ReturnType<typeof createPartFromUri>
        ): Promise<{ text: string | null; explicitInstrumental: boolean }> => {
          if (asrRateLimited) {
            return { text: null, explicitInstrumental: false };
          }
          try {
            const response = await ai.models.generateContent({
              model: asrModel,
              contents: {
                parts: [
                  audioPart,
                  {
                    text: 'Transcribe every sung or spoken lyric word you hear in this audio clip, line by line, in the original language. Never skip repeated choruses. If there are genuinely no sung or spoken words at all, output only: [Instrumental]',
                  },
                ],
              },
            });
            const raw = (response.text ?? '').trim();
            if (!raw) return { text: null, explicitInstrumental: false };
            if (isNonLyricPlaceholder(raw)) {
              return { text: null, explicitInstrumental: true };
            }
            return { text: raw, explicitInstrumental: false };
          } catch (asrErr: unknown) {
            const classified = classifyGeminiApiError(asrErr, activeKeyDiagnostics);
            if (classified.code === 'INVALID_KEY' || classified.code === 'PERMISSION_DENIED') {
              throw new KeyRejectedError(asrErr);
            }
            if (classified.code === 'QUOTA_EXCEEDED') {
              asrRateLimited = true;
            }
            return { text: null, explicitInstrumental: false };
          }
        };

        const transcribeOneChunk = async (
          item: PreparedChunkAudio
        ): Promise<ChunkLyricsResult | null> => {
          const audioPart = item.inlinePart ?? uploadedOriginalPart;
          if (!audioPart) return null;

          // Pass 1: Structured JSON timed lyrics via Gemini 4 Flash (primary) / 3.1 Flash Lite
          let parsed = await runStructuredTimedCall(audioPart, item.plan);

          // Pass 2: Automatic vocal rescue via dedicated ASR (gemini-3.5-transcribe) when a
          // heavy instrumental mix caused Pass 1 to miss vocals or return <= 1 sparse line
          const pass1WordCount = parsed
            ? parsed.lyrics.reduce((sum, l) => sum + countRealWords(l.text), 0)
            : 0;
          const shouldCheckAsrRescue =
            !parsed ||
            parsed.lyrics.length === 0 ||
            (item.plan.durationSec >= 20 && parsed.lyrics.length <= 1 && pass1WordCount < 10);

          if (shouldCheckAsrRescue) {
            const asrCheck = await runDedicatedAsrVocalCheck(audioPart);
            const asrText = asrCheck.text;
            const asrWordCount = asrText ? countRealWords(asrText) : 0;

            if (asrText && asrWordCount >= Math.max(3, pass1WordCount + 6)) {
              // Re-run Gemini 4 Flash with the ASR reference transcript so every rescued line
              // receives exact startTime / endTime alignment to the audio waveform!
              const aligned = await runStructuredTimedCall(audioPart, item.plan, asrText);
              if (aligned && aligned.lyrics.length > (parsed?.lyrics.length ?? 0)) {
                parsed = aligned;
              } else if (!parsed || parsed.lyrics.length === 0) {
                const fallbackFromAsr = parseTranscribedLyricsOutput(
                  asrText,
                  item.plan.durationSec > 0 ? item.plan.durationSec : durationHint,
                  `chunk-${item.plan.index}`
                );
                if (fallbackFromAsr && fallbackFromAsr.lyrics.length > 0) {
                  parsed = fallbackFromAsr;
                }
              }
            } else if (!parsed && asrCheck.explicitInstrumental) {
              parsed = {
                lyrics: [],
                detectedLanguage: 'Instrumental',
                isInstrumental: true,
                hasExplicitTimestamps: true,
              };
            }
          }

          if (!parsed) return null;
          return {
            chunk: item.plan,
            lyrics: parsed.lyrics,
            detectedLanguage: parsed.detectedLanguage,
            isInstrumental: parsed.isInstrumental,
          };
        };

        // Process chunks with bounded parallelism (concurrency = 2) to stay friendly to Gemini RPM limits
        const CONCURRENCY = Math.min(2, preparedChunks.length);
        const chunkResults: Array<ChunkLyricsResult | null> = new Array(
          preparedChunks.length
        ).fill(null);
        let nextIndex = 0;
        let keyRejected = false;

        const worker = async () => {
          while (!keyRejected) {
            const idx = nextIndex;
            if (idx >= preparedChunks.length) break;
            nextIndex += 1;
            try {
              chunkResults[idx] = await transcribeOneChunk(preparedChunks[idx]);
            } catch (workerErr: unknown) {
              if (workerErr instanceof KeyRejectedError) {
                keyRejected = true;
                lastError = workerErr.originalError;
                break;
              }
              lastError = workerErr;
            }
          }
        };

        await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

        if (keyRejected) {
          if (keyIdx + 1 < keyCandidates.length) {
            continue;
          }
          break;
        }

        const succeeded = chunkResults.filter((r): r is ChunkLyricsResult => r !== null);
        if (succeeded.length > 0) {
          chunksProcessedCount = succeeded.length;
          stitchedFinal = stitchChunkedLyrics(
            succeeded,
            totalDurationSec > 0 ? totalDurationSec : null,
            `cue-${Date.now()}`
          );
          break;
        }

        break;
      }

      if (!stitchedFinal) {
        activeKeyDiagnostics = primaryKeyDiagnostics;
        throw lastError ?? new Error('Gemini returned an empty transcription response.');
      }

      const lastLyricEnd =
        stitchedFinal.lyrics.length > 0
          ? stitchedFinal.lyrics[stitchedFinal.lyrics.length - 1].endTime
          : 0;

      res.json({
        lyrics: stitchedFinal.lyrics,
        detectedLanguage: stitchedFinal.detectedLanguage,
        isInstrumental: stitchedFinal.isInstrumental,
        chunksProcessed: chunksProcessedCount,
        totalChunks: preparedChunks.length,
        coverageSec: Number(lastLyricEnd.toFixed(2)),
      });
    } catch (err: unknown) {
      console.error('Lyrics transcription error:', err);
      const classified = classifyGeminiApiError(err, activeKeyDiagnostics);
      res.status(classified.httpStatus).json({
        error: classified.message,
        code: classified.code,
      });
    } finally {
      if (tempFilePath) {
        void fs.promises.unlink(tempFilePath).catch(() => undefined);
      }
      for (const chunkFile of tempChunkFiles) {
        void fs.promises.unlink(chunkFile).catch(() => undefined);
      }
      for (const remote of uploadedRemoteFiles) {
        void remote.client.files.delete({ name: remote.name }).catch(() => undefined);
      }
    }
  });

  // Server-side Gemini AI Picture Upscale & Detail Restoration endpoint for Picture Studio
  app.post('/api/ai/picture-upscale', async (req, res) => {
    const startedAt = Date.now();
    let activeKeyDiag: GeminiKeyDiagnosticInfo | null = null;
    try {
      const body = (req.body ?? {}) as {
        imageDataUrl?: string;
        targetSize?: '2K' | '4K' | '1K';
        resolutionPreset?: AiUpscaleResolutionPreset;
        targetWidth?: number;
        targetHeight?: number;
        sourceWidth?: number;
        sourceHeight?: number;
        reframeToAspect?: boolean;
        model?: string;
        styleMode?: AiUpscaleStyleMode;
        aspectRatio?: string;
        customDirective?: string;
      };

      const rawDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
      const dataUrlMatch = rawDataUrl.match(
        /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i
      );
      if (!dataUrlMatch) {
        res.status(400).json({
          ok: false,
          error: 'Provide a valid PNG, JPEG, or WebP image data URL for AI upscaling.',
        });
        return;
      }

      const mimeType =
        dataUrlMatch[1].toLowerCase() === 'image/jpg'
          ? 'image/jpeg'
          : dataUrlMatch[1].toLowerCase();
      const base64Data = dataUrlMatch[2].replace(/\s+/g, '');
      if (base64Data.length > 32 * 1024 * 1024) {
        res.status(413).json({
          ok: false,
          error: 'Source image payload is too large for AI upscale (max 24 MB).',
        });
        return;
      }

      const { candidates: keyCandidates, hadPlaceholderOnly } = resolveActiveGeminiKeyCandidates();
      if (keyCandidates.length === 0) {
        res.status(400).json({
          ok: false,
          code: 'MISSING_KEY',
          error: hadPlaceholderOnly
            ? 'GEMINI_API_KEY is still set to a placeholder value. Update your API key in Settings > Secrets, or use Local Super-Res.'
            : 'No Gemini API key is configured on the server. Add your Gemini API key in Settings > Secrets, or use the built-in Local Super-Res option.',
        });
        return;
      }

      const requestedWidth =
        typeof body.targetWidth === 'number' && Number.isFinite(body.targetWidth) && body.targetWidth > 0
          ? clampUpscaleDimension(body.targetWidth)
          : undefined;
      const requestedHeight =
        typeof body.targetHeight === 'number' && Number.isFinite(body.targetHeight) && body.targetHeight > 0
          ? clampUpscaleDimension(body.targetHeight)
          : undefined;

      const targetSize: '1K' | '2K' | '4K' =
        body.targetSize === '4K' || body.targetSize === '2K' || body.targetSize === '1K'
          ? body.targetSize
          : requestedWidth && requestedHeight
            ? pickGeminiImageSizeForTarget(requestedWidth, requestedHeight, body.resolutionPreset)
            : '2K';

      type UpscaleImageModel =
        | 'gemini-nano-banana-2.1'
        | 'gemini-3-pro-image'
        | 'gemini-3.1-flash-lite-image';

      const requestedModel: UpscaleImageModel =
        body.model === 'gemini-3.1-flash-lite-image'
          ? 'gemini-3.1-flash-lite-image'
          : body.model === 'gemini-3-pro-image'
            ? 'gemini-3-pro-image'
            : 'gemini-nano-banana-2.1';

      const modelFallbackChain: UpscaleImageModel[] =
        requestedModel === 'gemini-3.1-flash-lite-image'
          ? ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-2.1']
          : requestedModel === 'gemini-3-pro-image'
            ? ['gemini-3-pro-image', 'gemini-nano-banana-2.1', 'gemini-3.1-flash-lite-image']
            : ['gemini-nano-banana-2.1', 'gemini-3-pro-image', 'gemini-3.1-flash-lite-image'];

      const standardAspectRatios = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);
      const extendedAspectRatios = new Set(['1:1', '3:4', '4:3', '9:16', '16:9', '1:4', '1:8', '4:1', '8:1']);
      const requestedAspect =
        typeof body.aspectRatio === 'string' && extendedAspectRatios.has(body.aspectRatio)
          ? body.aspectRatio
          : requestedWidth && requestedHeight
            ? pickClosestSupportedGeminiAspect(requestedWidth, requestedHeight)
            : '16:9';

      const promptText = buildAiPictureUpscalePrompt({
        styleMode: body.styleMode || 'photo-realism',
        targetWidth: requestedWidth,
        targetHeight: requestedHeight,
        sourceWidth: typeof body.sourceWidth === 'number' ? body.sourceWidth : undefined,
        sourceHeight: typeof body.sourceHeight === 'number' ? body.sourceHeight : undefined,
        geminiAspectRatio: requestedAspect,
        isAspectRatioChanged:
          typeof body.reframeToAspect === 'boolean' ? body.reframeToAspect : undefined,
        customDirective: body.customDirective,
      });

      let lastError: unknown = new Error('Gemini AI upscale did not return an upscaled image.');

      for (let keyIdx = 0; keyIdx < keyCandidates.length; keyIdx++) {
        const candidate = keyCandidates[keyIdx];
        activeKeyDiag = buildGeminiKeyDiagnosticInfo(candidate);
        const ai = createGeminiClientForKey(candidate.apiKey);
        let keyRejected = false;

        for (const modelName of modelFallbackChain) {
          const supportsSizeAndExtendedAspect =
            modelName === 'gemini-nano-banana-2.1' || modelName === 'gemini-3-pro-image';
          const effectiveAspectRatio = supportsSizeAndExtendedAspect
            ? requestedAspect
            : standardAspectRatios.has(requestedAspect)
              ? requestedAspect
              : requestedAspect.startsWith('1:')
                ? '9:16'
                : '16:9';

          const requestConfig = supportsSizeAndExtendedAspect
            ? {
                imageConfig: {
                  aspectRatio: effectiveAspectRatio,
                  imageSize: targetSize,
                },
              }
            : {
                imageConfig: {
                  aspectRatio: effectiveAspectRatio,
                },
              };

          const maxAttempts = 2;
          let stopModelsForKey = false;

          for (let attempt = 0; attempt < maxAttempts; attempt++) {
            try {
              const response = await ai.models.generateContent({
                model: modelName,
                contents: {
                  parts: [
                    {
                      inlineData: {
                        data: base64Data,
                        mimeType,
                      },
                    },
                    {
                      text: promptText,
                    },
                  ],
                },
                config: requestConfig,
              });

              const parts = response.candidates?.[0]?.content?.parts ?? [];
              for (const part of parts) {
                if (part.inlineData?.data) {
                  const outMime = part.inlineData.mimeType || 'image/png';
                  res.json({
                    ok: true,
                    imageDataUrl: `data:${outMime};base64,${part.inlineData.data}`,
                    model: modelName,
                    targetSize: supportsSizeAndExtendedAspect ? targetSize : '1K',
                    aspectRatio: effectiveAspectRatio,
                    requestedWidth,
                    requestedHeight,
                    durationMs: Date.now() - startedAt,
                  });
                  return;
                }
              }

              lastError = new Error(
                `Model ${modelName} returned text without an upscaled image.`
              );
              break; // Try next fallback model
            } catch (err) {
              lastError = err;
              const classified = classifyGeminiApiError(err, activeKeyDiag);
              if (classified.code === 'INVALID_KEY' || classified.code === 'PERMISSION_DENIED') {
                keyRejected = true;
                stopModelsForKey = true;
                break;
              }
              if (classified.retryable && attempt + 1 < maxAttempts) {
                await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
                continue;
              }
              if (classified.tryNextModel) {
                break; // Advance to next model in fallback chain
              }
              stopModelsForKey = true;
              break;
            }
          }

          if (stopModelsForKey) break;
        }

        if (!keyRejected) break;
      }

      const classified = classifyGeminiApiError(lastError, activeKeyDiag);
      res.status(classified.httpStatus).json({
        ok: false,
        code: classified.code,
        error: classified.message,
      });
    } catch (err) {
      const classified = classifyGeminiApiError(err, activeKeyDiag);
      res.status(classified.httpStatus).json({
        ok: false,
        code: classified.code,
        error: classified.message,
      });
    }
  });
}

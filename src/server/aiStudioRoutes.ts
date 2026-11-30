import type { Express, Request, Response } from 'express';
import type { IncomingMessage, Server as HttpServer } from 'http';
import type { Duplex } from 'stream';
import { GoogleGenAI, Modality, ThinkingLevel, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import {
  buildGeminiKeyDiagnosticInfo,
  classifyGeminiApiError,
  type GeminiKeyCandidate,
  type GeminiKeyDiagnosticInfo,
} from '../utils/geminiKeyResolver';
import {
  normalizeImageAspectRatio,
  normalizeImageResolution,
  normalizeLiveVoiceName,
  normalizeMusicMode,
  normalizeVideoAspectRatio,
  normalizeVideoDuration,
  normalizeVideoResolution,
  resolveLyriaModel,
  validateAiPrompt,
} from '../utils/aiStudioHelpers';
import {
  normalizeAiUpscaleModel,
  resolveAiUpscaleImageConfig,
} from '../utils/aiKeyframeUpscaler';

const MAX_BASE64_MEDIA_CHARS = 48 * 1024 * 1024; // ~36 MB decoded binary max for 4K images
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/ogg',
  'audio/flac',
]);
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

interface RegisterAiStudioDeps {
  resolveKeyCandidates: () => {
    candidates: GeminiKeyCandidate[];
    hadPlaceholderOnly: boolean;
  };
  createGeminiClient: (apiKey: string) => GoogleGenAI;
}

function sanitizeBase64Payload(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_BASE64_MEDIA_CHARS) return null;
  // Strip optional data URI prefix if passed
  const commaIdx = trimmed.indexOf(',');
  const payload = trimmed.startsWith('data:') && commaIdx > 0 ? trimmed.slice(commaIdx + 1) : trimmed;
  if (!payload || payload.length > MAX_BASE64_MEDIA_CHARS) return null;
  return payload;
}

function normalizeAudioMime(raw: unknown): string {
  if (typeof raw === 'string') {
    const base = raw.split(';')[0].trim().toLowerCase();
    if (ALLOWED_AUDIO_MIMES.has(base)) return base;
  }
  return 'audio/webm';
}

function normalizeImageMime(raw: unknown): string {
  if (typeof raw === 'string') {
    const base = raw.split(';')[0].trim().toLowerCase();
    if (ALLOWED_IMAGE_MIMES.has(base)) return base;
  }
  return 'image/png';
}

async function runWithKeyCandidates<T>(
  deps: RegisterAiStudioDeps,
  executor: (ai: GoogleGenAI) => Promise<T>
): Promise<{ result: T; keyDiag: GeminiKeyDiagnosticInfo }> {
  const { candidates, hadPlaceholderOnly } = deps.resolveKeyCandidates();
  if (candidates.length === 0) {
    if (hadPlaceholderOnly) {
      throw new Error(
        'GEMINI_API_KEY is still set to a placeholder value. Please select a valid paid API key in AI Studio Settings > Secrets.'
      );
    }
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }

  let lastError: unknown = null;
  let lastDiag = buildGeminiKeyDiagnosticInfo(candidates[0]);

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const diag = buildGeminiKeyDiagnosticInfo(candidate);
    lastDiag = diag;
    const ai = deps.createGeminiClient(candidate.apiKey);
    try {
      const result = await executor(ai);
      return { result, keyDiag: diag };
    } catch (err) {
      lastError = err;
      const classified = classifyGeminiApiError(err, diag);
      if (
        (classified.code === 'INVALID_KEY' || classified.code === 'PERMISSION_DENIED') &&
        i + 1 < candidates.length
      ) {
        continue;
      }
      throw Object.assign(new Error(classified.message), {
        classified,
        originalError: err,
        keyDiag: diag,
      });
    }
  }

  const fallbackClassified = classifyGeminiApiError(lastError, lastDiag);
  throw Object.assign(new Error(fallbackClassified.message), {
    classified: fallbackClassified,
    originalError: lastError,
    keyDiag: lastDiag,
  });
}

function sendAiRouteError(res: Response, err: unknown, label: string): void {
  console.error(`${label} error:`, err);
  const maybeWrapped = err as {
    classified?: { httpStatus: number; message: string; code: string };
  };
  if (maybeWrapped?.classified) {
    res.status(maybeWrapped.classified.httpStatus).json({
      error: maybeWrapped.classified.message,
      code: maybeWrapped.classified.code,
    });
    return;
  }
  const classified = classifyGeminiApiError(err, null);
  res.status(classified.httpStatus).json({
    error: classified.message,
    code: classified.code,
  });
}

async function executeWithRetry<T>(
  task: () => Promise<T>,
  maxAttempts = 2
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await task();
    } catch (err) {
      lastErr = err;
      const classified = classifyGeminiApiError(err, null);
      if (classified.retryable && attempt + 1 < maxAttempts) {
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function extractInteractionVideo(
  interaction: unknown
): { data?: string; uri?: string; mimeType: string } | null {
  const obj = interaction as {
    output_video?: { data?: string; uri?: string; mime_type?: string } | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; uri?: string; mime_type?: string }>;
    }>;
  };
  if (obj?.output_video && (obj.output_video.data || obj.output_video.uri)) {
    return {
      data: obj.output_video.data,
      uri: obj.output_video.uri,
      mimeType: obj.output_video.mime_type || 'video/mp4',
    };
  }
  if (Array.isArray(obj?.steps)) {
    for (let i = obj.steps.length - 1; i >= 0; i--) {
      const step = obj.steps[i];
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        const vid = step.content.find((c) => c.type === 'video' && (c.data || c.uri));
        if (vid) {
          return {
            data: vid.data,
            uri: vid.uri,
            mimeType: vid.mime_type || 'video/mp4',
          };
        }
      }
    }
  }
  return null;
}

export function registerAiStudioRoutes(app: Express, deps: RegisterAiStudioDeps): void {
  // 1. Microphone / Audio Transcription (gemini-3.5-transcribe via generateContent, fallback gemini-4-hydrogen)
  app.post('/api/ai/transcribe-mic', async (req: Request, res: Response) => {
    try {
      const audioBase64 = sanitizeBase64Payload(req.body?.audioBase64);
      if (!audioBase64) {
        res.status(400).json({ error: 'Valid base64 audio recording is required.' });
        return;
      }
      const mimeType = normalizeAudioMime(req.body?.mimeType);
      const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 400) : '';
      const instruction =
        rawPrompt || 'Transcribe this audio accurately with natural punctuation and line breaks.';

      const { result } = await runWithKeyCandidates(deps, async (ai) => {
        const audioPart = {
          inlineData: {
            mimeType,
            data: audioBase64,
          },
        };
        const models = ['gemini-3.5-transcribe', 'gemini-4-hydrogen'] as const;
        let lastModelErr: unknown = null;

        for (const modelName of models) {
          try {
            const response = await executeWithRetry(() =>
              ai.models.generateContent({
                model: modelName,
                contents: {
                  parts: [audioPart, { text: instruction }],
                },
                ...(modelName === 'gemini-4-hydrogen'
                  ? { config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } }
                  : {}),
              })
            );
            const text = (response.text ?? '').trim();
            if (text) {
              return { text, model: modelName };
            }
            lastModelErr = new Error('Transcription completed without discernible speech.');
          } catch (err) {
            lastModelErr = err;
            const classified = classifyGeminiApiError(err, null);
            if (!classified.tryNextModel) {
              throw err;
            }
          }
        }
        throw lastModelErr ?? new Error('Transcription completed without discernible speech.');
      });

      res.json(result);
    } catch (err) {
      sendAiRouteError(res, err, 'Mic transcription');
    }
  });

  // 2. Music Generation (lyria-3-clip-preview for 30s clips, lyria-3-pro-preview for full tracks)
  app.post('/api/ai/generate-music', async (req: Request, res: Response) => {
    try {
      const promptCheck = validateAiPrompt(req.body?.prompt);
      if (!promptCheck.ok) {
        res.status(400).json({ error: promptCheck.error });
        return;
      }

      const mode = normalizeMusicMode(req.body?.mode);
      const model = resolveLyriaModel(mode);
      const refImageBase64 = sanitizeBase64Payload(req.body?.referenceImageBase64);
      const refImageMime = normalizeImageMime(req.body?.referenceImageMimeType);

      const { result } = await runWithKeyCandidates(deps, async (ai) => {
        const contents = refImageBase64
          ? {
              parts: [
                { text: promptCheck.text },
                { inlineData: { data: refImageBase64, mimeType: refImageMime } },
              ],
            }
          : promptCheck.text;

        const stream = await executeWithRetry(() =>
          ai.models.generateContentStream({
            model,
            contents,
          })
        );

        const audioChunks: Buffer[] = [];
        let lyrics = '';
        let mimeType = 'audio/mpeg';

        for await (const chunk of stream) {
          const parts = chunk.candidates?.[0]?.content?.parts;
          if (!parts) continue;
          for (const part of parts) {
            if (part.inlineData?.data) {
              if (audioChunks.length === 0 && part.inlineData.mimeType) {
                mimeType = part.inlineData.mimeType;
              }
              audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
            }
            if (part.text) {
              lyrics += part.text;
            }
          }
        }

        if (audioChunks.length === 0) {
          throw new Error(`Model ${model} completed without returning audio data.`);
        }

        const audioBase64 = Buffer.concat(audioChunks).toString('base64');

        return {
          audioBase64,
          mimeType,
          lyrics: lyrics.trim(),
          model,
          mode,
        };
      });

      res.json(result);
    } catch (err) {
      sendAiRouteError(res, err, 'Music generation');
    }
  });

  // 3. Create & Edit Images up to 4K (gemini-nano-banana-2.1 with resilient fallback)
  app.post('/api/ai/generate-image', async (req: Request, res: Response) => {
    try {
      const promptCheck = validateAiPrompt(req.body?.prompt);
      if (!promptCheck.ok) {
        res.status(400).json({ error: promptCheck.error });
        return;
      }

      const aspectRatio = normalizeImageAspectRatio(req.body?.aspectRatio);
      const imageSize = normalizeImageResolution(req.body?.imageSize);
      const useSearchGrounding = Boolean(req.body?.useSearchGrounding);
      const sourceImageBase64 = sanitizeBase64Payload(req.body?.sourceImageBase64);
      const sourceMimeType = normalizeImageMime(req.body?.sourceMimeType);

      const { result } = await runWithKeyCandidates(deps, async (ai) => {
        const contents = sourceImageBase64
          ? {
              parts: [
                {
                  inlineData: {
                    data: sourceImageBase64,
                    mimeType: sourceMimeType,
                  },
                },
                { text: promptCheck.text },
              ],
            }
          : promptCheck.text;

        const standardAspects = new Set(['1:1', '3:4', '4:3', '9:16', '16:9']);
        const modelChain = [
          'gemini-nano-banana-2.1',
          'gemini-3-pro-image',
          'gemini-3.1-flash-lite-image',
        ] as const;

        let lastErr: unknown = null;

        for (const modelName of modelChain) {
          const supportsSize =
            modelName === 'gemini-nano-banana-2.1' || modelName === 'gemini-3-pro-image';
          const effectiveAspect = supportsSize
            ? aspectRatio
            : standardAspects.has(aspectRatio)
              ? aspectRatio
              : aspectRatio.startsWith('1:')
                ? '9:16'
                : '16:9';

          const config: Record<string, unknown> = {
            imageConfig: supportsSize
              ? { aspectRatio: effectiveAspect, imageSize }
              : { aspectRatio: effectiveAspect },
          };

          if (useSearchGrounding && modelName === 'gemini-nano-banana-2.1') {
            config.tools = [
              {
                googleSearch: {
                  searchTypes: {
                    webSearch: {},
                    imageSearch: {},
                  },
                },
              },
            ];
          } else if (useSearchGrounding && modelName === 'gemini-3-pro-image') {
            config.tools = [{ googleSearch: {} }];
          }

          try {
            const response = await executeWithRetry(() =>
              ai.models.generateContent({
                model: modelName,
                contents,
                config,
              })
            );

            let imageBase64 = '';
            let mimeType = 'image/png';
            const textParts: string[] = [];

            const parts = response.candidates?.[0]?.content?.parts;
            if (Array.isArray(parts)) {
              for (const part of parts) {
                if (part.inlineData?.data && !imageBase64) {
                  imageBase64 = part.inlineData.data;
                  mimeType = part.inlineData.mimeType || 'image/png';
                } else if (typeof part.text === 'string' && part.text.trim()) {
                  textParts.push(part.text.trim());
                }
              }
            }

            if (!imageBase64) {
              const fallbackText = textParts.join('\n').trim();
              lastErr = new Error(
                fallbackText || `Model ${modelName} completed without returning an image.`
              );
              continue;
            }

            const rawChunks = (
              response.candidates?.[0] as {
                groundingMetadata?: {
                  groundingChunks?: Array<{ web?: { title?: string; uri?: string } }>;
                };
              } | undefined
            )?.groundingMetadata?.groundingChunks;

            const groundingSources = Array.isArray(rawChunks)
              ? rawChunks
                  .map((chunk) => ({
                    title: chunk.web?.title || '',
                    uri: chunk.web?.uri || '',
                  }))
                  .filter((item) => item.uri.startsWith('https://') || item.uri.startsWith('http://'))
                  .slice(0, 6)
              : [];

            return {
              imageBase64,
              mimeType,
              text: textParts.join('\n').trim(),
              model: modelName,
              aspectRatio: effectiveAspect,
              imageSize: supportsSize ? imageSize : '1K',
              edited: Boolean(sourceImageBase64),
              searchGrounded: useSearchGrounding && supportsSize,
              groundingSources,
            };
          } catch (err) {
            lastErr = err;
            const classified = classifyGeminiApiError(err, null);
            if (!classified.tryNextModel) {
              throw err;
            }
          }
        }

        throw lastErr ?? new Error('Image generation completed without returning an image.');
      });

      res.json(result);
    } catch (err) {
      sendAiRouteError(res, err, 'Image generation');
    }
  });

  // 3B. Automated 4K Visualizer Keyframe Upscaling / Post-Processing (AI Image Lab models)
  app.post('/api/ai/upscale-keyframe', async (req: Request, res: Response) => {
    try {
      const sourceImageBase64 = sanitizeBase64Payload(req.body?.sourceImageBase64);
      if (!sourceImageBase64) {
        res.status(400).json({ error: 'Valid base64 visualizer keyframe image is required.' });
        return;
      }

      const promptCheck = validateAiPrompt(req.body?.prompt);
      if (!promptCheck.ok) {
        res.status(400).json({ error: promptCheck.error });
        return;
      }

      const requestedModel = normalizeAiUpscaleModel(req.body?.model);
      const rawAspect = req.body?.aspectRatio;
      const aspectRatio =
        rawAspect === '9:16' || rawAspect === '1:1' ? rawAspect : '16:9';
      const sourceMimeType = normalizeImageMime(req.body?.sourceMimeType);
      const startedAt = Date.now();

      const fallbackChain =
        requestedModel === 'gemini-3.1-flash-lite-image'
          ? (['gemini-3.1-flash-lite-image', 'gemini-nano-banana-2.1'] as const)
          : requestedModel === 'gemini-3-pro-image'
            ? (['gemini-3-pro-image', 'gemini-nano-banana-2.1', 'gemini-3.1-flash-lite-image'] as const)
            : (['gemini-nano-banana-2.1', 'gemini-3-pro-image', 'gemini-3.1-flash-lite-image'] as const);

      const { result } = await runWithKeyCandidates(deps, async (ai) => {
        let lastErr: unknown = null;

        for (const model of fallbackChain) {
          const imageConfig = resolveAiUpscaleImageConfig(model, aspectRatio);
          try {
            const response = await executeWithRetry(() =>
              ai.models.generateContent({
                model,
                contents: {
                  parts: [
                    {
                      inlineData: {
                        data: sourceImageBase64,
                        mimeType: sourceMimeType,
                      },
                    },
                    { text: promptCheck.text },
                  ],
                },
                config: {
                  imageConfig,
                },
              })
            );

            let imageBase64 = '';
            let mimeType = 'image/png';
            const textParts: string[] = [];

            const parts = response.candidates?.[0]?.content?.parts;
            if (Array.isArray(parts)) {
              for (const part of parts) {
                if (part.inlineData?.data && !imageBase64) {
                  imageBase64 = part.inlineData.data;
                  mimeType = part.inlineData.mimeType || 'image/png';
                } else if (typeof part.text === 'string' && part.text.trim()) {
                  textParts.push(part.text.trim());
                }
              }
            }

            if (!imageBase64) {
              const fallbackText = textParts.join('\n').trim();
              lastErr = new Error(
                fallbackText || `Model ${model} completed without returning an upscaled keyframe image.`
              );
              continue;
            }

            return {
              imageBase64,
              mimeType,
              model,
              aspectRatio,
              imageSize: imageConfig.imageSize ?? '1K',
              durationMs: Math.max(1, Date.now() - startedAt),
              text: textParts.join('\n').trim(),
            };
          } catch (err) {
            lastErr = err;
            const classified = classifyGeminiApiError(err, null);
            if (!classified.tryNextModel) {
              throw err;
            }
          }
        }

        throw (
          lastErr ??
          new Error(`Model ${requestedModel} completed without returning an upscaled keyframe image.`)
        );
      });

      res.json(result);
    } catch (err) {
      sendAiRouteError(res, err, 'Keyframe 4K upscale');
    }
  });

  // 4 & 5. Generate Video from Text & Animate Images into Video (gemini-omni-1.2-flash via Interactions API)
  app.post('/api/ai/generate-video', async (req: Request, res: Response) => {
    try {
      const promptCheck = validateAiPrompt(req.body?.prompt);
      if (!promptCheck.ok) {
        res.status(400).json({ error: promptCheck.error });
        return;
      }

      const aspectRatio = normalizeVideoAspectRatio(req.body?.aspectRatio);
      const duration = normalizeVideoDuration(req.body?.duration);
      const resolution = normalizeVideoResolution(req.body?.resolution);
      const sourceImageBase64 = sanitizeBase64Payload(req.body?.sourceImageBase64);
      const sourceMimeType = normalizeImageMime(req.body?.sourceMimeType);

      const { result } = await runWithKeyCandidates(deps, async (ai) => {
        const input = sourceImageBase64
          ? [
              {
                type: 'image' as const,
                mime_type: sourceMimeType,
                data: sourceImageBase64,
              },
              {
                type: 'text' as const,
                text: promptCheck.text,
              },
            ]
          : promptCheck.text;

        const interaction = await ai.interactions.create(
          {
            model: 'gemini-omni-1.2-flash',
            input,
            background: false,
            store: false,
            stream: false,
            response_format: {
              type: 'video',
              aspect_ratio: aspectRatio,
              duration,
              resolution,
            },
          },
          { timeout: 300000 }
        );

        const videoPart = extractInteractionVideo(interaction);
        if (!videoPart || (!videoPart.data && !videoPart.uri)) {
          throw new Error('Video generation completed without returning video media.');
        }

        return {
          videoBase64: videoPart.data ?? null,
          videoUri: videoPart.uri ?? null,
          mimeType: videoPart.mimeType,
          model: 'gemini-omni-1.2-flash',
          aspectRatio,
          duration,
          resolution,
          animatedImage: Boolean(sourceImageBase64),
        };
      });

      res.json(result);
    } catch (err) {
      sendAiRouteError(res, err, 'Video generation');
    }
  });
}

// 6. Real-Time Bidirectional Voice Conversations WebSocket Bridge (gemini-3.8-live)
export function attachLiveVoiceWebSocketBridge(
  httpServer: HttpServer,
  deps: RegisterAiStudioDeps
): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });

  httpServer.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    try {
      const parsedUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (parsedUrl.pathname !== '/api/ai/live-voice') {
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, request: IncomingMessage) => {
    const parsedUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const voiceName = normalizeLiveVoiceName(parsedUrl.searchParams.get('voice'));

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const { candidates, hadPlaceholderOnly } = deps.resolveKeyCandidates();
    if (candidates.length === 0) {
      sendSafe({
        type: 'error',
        error: hadPlaceholderOnly
          ? 'GEMINI_API_KEY is still a placeholder. Configure a valid API key in Settings > Secrets.'
          : 'GEMINI_API_KEY is not configured in environment secrets.',
      });
      clientWs.close();
      return;
    }

    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let closed = false;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close race
      }
      liveSession = null;
    };

    let lastConnectErr: unknown = null;
    for (let idx = 0; idx < candidates.length; idx++) {
      const ai = deps.createGeminiClient(candidates[idx].apiKey);
      try {
        liveSession = await ai.live.connect({
          model: 'gemini-3.8-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName,
                },
              },
            },
            outputAudioTranscription: {},
            inputAudioTranscription: {},
            systemInstruction:
              'You are TRGVC Voice Director, a concise, upbeat music video and audio visualizer creative collaborator inside TRGVC Studio. Help the artist brainstorm music prompts, lyric lines, visual aesthetics, palettes, beat pacing, and stage direction in clear natural speech.',
          },
          callbacks: {
            onopen: () => {
              sendSafe({ type: 'ready', model: 'gemini-3.8-live', voice: voiceName });
            },
            onmessage: (message: LiveServerMessage) => {
              const parts = message.serverContent?.modelTurn?.parts;
              if (Array.isArray(parts)) {
                for (const part of parts) {
                  const audioData = part.inlineData?.data;
                  if (audioData) {
                    sendSafe({ type: 'audio', data: audioData });
                  }
                }
              }
              const inputText = message.serverContent?.inputTranscription?.text;
              if (inputText) {
                sendSafe({ type: 'inputTranscript', text: inputText });
              }
              const outputText = message.serverContent?.outputTranscription?.text;
              if (outputText) {
                sendSafe({ type: 'outputTranscript', text: outputText });
              }
              if (message.serverContent?.interrupted) {
                sendSafe({ type: 'interrupted' });
              }
              if (message.serverContent?.turnComplete) {
                sendSafe({ type: 'turnComplete' });
              }
            },
            onerror: (err: unknown) => {
              const classified = classifyGeminiApiError(err, null);
              sendSafe({ type: 'error', error: classified.message });
            },
            onclose: () => {
              sendSafe({ type: 'closed' });
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.close();
              }
            },
          },
        });
        lastConnectErr = null;
        break;
      } catch (err) {
        lastConnectErr = err;
        const classified = classifyGeminiApiError(err, buildGeminiKeyDiagnosticInfo(candidates[idx]));
        if (
          (classified.code === 'INVALID_KEY' || classified.code === 'PERMISSION_DENIED') &&
          idx + 1 < candidates.length
        ) {
          continue;
        }
        break;
      }
    }

    if (!liveSession) {
      const classified = classifyGeminiApiError(lastConnectErr, null);
      sendSafe({ type: 'error', error: classified.message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (closed || !liveSession) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          audio?: string;
          text?: string;
        };
        const audioData = msg.type === 'audio' ? msg.data : msg.audio;
        if (typeof audioData === 'string' && audioData.length > 0 && audioData.length <= 512_000) {
          liveSession.sendRealtimeInput({
            audio: { data: audioData, mimeType: 'audio/pcm;rate=16000' },
          });
          return;
        }
        if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          liveSession.sendRealtimeInput({
            text: msg.text.trim().slice(0, 1000),
          });
        }
      } catch {
        // Ignore malformed client WS frame
      }
    });

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });
}

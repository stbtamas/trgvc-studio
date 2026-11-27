import type { Express, Request, Response } from 'express';
import type { IncomingMessage, Server as HttpServer } from 'http';
import type { Duplex } from 'stream';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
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

function extractInteractionText(interaction: unknown): string {
  const obj = interaction as {
    output_text?: string | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };
  if (typeof obj?.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  let combined = '';
  if (Array.isArray(obj?.steps)) {
    for (const step of obj.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const c of step.content) {
          if (c.type === 'text' && typeof c.text === 'string') {
            combined += c.text;
          }
        }
      }
    }
  }
  return combined.trim();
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
  // 1. Microphone / Audio Transcription (gemini-3.5-transcribe via Interactions API)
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
        const interaction = await ai.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: audioBase64,
              mime_type: mimeType,
            },
            {
              type: 'text',
              text: instruction,
            },
          ],
        });
        const text = extractInteractionText(interaction);
        if (!text) {
          throw new Error('Transcription completed without discernible speech.');
        }
        return { text, model: 'gemini-3.5-transcribe' };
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

        const stream = await ai.models.generateContentStream({
          model,
          contents,
        });

        let audioBase64 = '';
        let lyrics = '';
        let mimeType = 'audio/wav';

        for await (const chunk of stream) {
          const parts = chunk.candidates?.[0]?.content?.parts;
          if (!parts) continue;
          for (const part of parts) {
            if (part.inlineData?.data) {
              if (!audioBase64 && part.inlineData.mimeType) {
                mimeType = part.inlineData.mimeType;
              }
              audioBase64 += part.inlineData.data;
            }
            if (part.text && !lyrics) {
              lyrics = part.text;
            }
          }
        }

        if (!audioBase64) {
          throw new Error(`Model ${model} completed without returning audio data.`);
        }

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

  // 3. Create & Edit Images up to 4K (gemini-nano-banana-2.1 via generateContent)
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

        const config: Record<string, unknown> = {
          imageConfig: {
            aspectRatio,
            imageSize,
          },
        };

        if (useSearchGrounding) {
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
        }

        const response = await ai.models.generateContent({
          model: 'gemini-nano-banana-2.1',
          contents,
          config,
        });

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
          throw new Error(
            fallbackText || 'Image generation completed without returning an image.'
          );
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
          model: 'gemini-nano-banana-2.1',
          aspectRatio,
          imageSize,
          edited: Boolean(sourceImageBase64),
          searchGrounded: useSearchGrounding,
          groundingSources,
        };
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

      const model = normalizeAiUpscaleModel(req.body?.model);
      const rawAspect = req.body?.aspectRatio;
      const aspectRatio =
        rawAspect === '9:16' || rawAspect === '1:1' ? rawAspect : '16:9';
      const sourceMimeType = normalizeImageMime(req.body?.sourceMimeType);
      const imageConfig = resolveAiUpscaleImageConfig(model, aspectRatio);
      const startedAt = Date.now();

      const { result } = await runWithKeyCandidates(deps, async (ai) => {
        const response = await ai.models.generateContent({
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
        });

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
          throw new Error(
            fallbackText || `Model ${model} completed without returning an upscaled keyframe image.`
          );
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

    const ai = deps.createGeminiClient(candidates[0].apiKey);
    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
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
            'You are VEXORA Voice Director, a concise, upbeat music video and audio visualizer creative collaborator inside VEXORA Studio by TRGVC. Help the artist brainstorm music prompts, lyric lines, visual aesthetics, palettes, beat pacing, and stage direction in clear natural speech.',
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
    } catch (err) {
      const classified = classifyGeminiApiError(err, null);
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

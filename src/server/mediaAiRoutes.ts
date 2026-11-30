import type express from 'express';
import fs from 'fs';
import type multer from 'multer';
import { GoogleGenAI, Type, ThinkingLevel, createPartFromUri } from '@google/genai';
import {
  buildGeminiKeyDiagnosticInfo,
  classifyGeminiApiError,
  getLyricsTranscriptionModelCandidates,
  parseTranscribedLyricsOutput,
  type GeminiKeyCandidate,
  type GeminiKeyDiagnosticInfo,
} from '../utils/geminiKeyResolver';

export interface RegisterMediaAiRoutesDeps {
  upload: multer.Multer;
  transcribeInlineMaxBytes: number;
  resolveActiveGeminiKeyCandidates: () => {
    candidates: GeminiKeyCandidate[];
    hadPlaceholderOnly: boolean;
  };
  createGeminiClientForKey: (apiKey: string) => GoogleGenAI;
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

export function registerMediaAiRoutes(
  app: express.Express,
  deps: RegisterMediaAiRoutesDeps
): void {
  const {
    upload,
    transcribeInlineMaxBytes,
    resolveActiveGeminiKeyCandidates,
    createGeminiClientForKey,
  } = deps;

  app.post('/api/lyrics/transcribe', upload.single('audio'), async (req, res) => {
    const tempFilePath = req.file?.path ?? null;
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
      const durationHint = req.body?.duration ? Number(req.body.duration) : null;
      const useInlineAudio = req.file.size <= transcribeInlineMaxBytes;
      const inlineAudioPart = useInlineAudio
        ? {
            inlineData: {
              mimeType,
              data: (await fs.promises.readFile(tempFilePath)).toString('base64'),
            },
          }
        : null;

      const structuredPromptLines = [
        'Listen carefully to the uploaded song/audio track and transcribe all sung or spoken lyrics into precisely timed subtitle cues.',
        'Guidelines:',
        '- Break lyrics into natural, readable phrasing lines (typically 3 to 9 words per line, suitable for music video captions).',
        '- Provide accurate startTime and endTime in seconds (floating point, e.g. 12.45) matching when each line begins and ends in the audio.',
        '- Ensure lines are strictly chronological, non-overlapping (endTime <= next startTime), and never exceed the audio duration.',
        '- If there is a purely instrumental section with no vocals (like an intro or solo), skip it rather than inventing lyrics.',
        '- If the audio has no vocals at all, return an empty lyrics array and set isInstrumental to true.',
      ];

      if (durationHint && Number.isFinite(durationHint) && durationHint > 0) {
        structuredPromptLines.push(
          `- Total audio duration is approximately ${durationHint.toFixed(2)} seconds.`
        );
      }

      const plainTimestampPrompt = [
        'Transcribe all sung or spoken lyrics in this audio track with timestamps.',
        'Format each line strictly as: [MM:SS.xx - MM:SS.xx] Lyric text',
        'Keep each line to 3–9 words, strictly chronological and non-overlapping.',
        'If there are no vocals at all, output only: [Instrumental]',
        durationHint && Number.isFinite(durationHint) && durationHint > 0
          ? `Total audio duration is approximately ${durationHint.toFixed(2)} seconds.`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      const lyricsResponseSchema = {
        type: Type.OBJECT,
        properties: {
          lyrics: {
            type: Type.ARRAY,
            description:
              'Chronological list of sung/spoken lyric lines with start and end timestamps in seconds.',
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
      };

      const modelCandidates = getLyricsTranscriptionModelCandidates(
        process.env.GEMINI_TRANSCRIBE_MODEL
      );

      let parsedResult: ReturnType<typeof parseTranscribedLyricsOutput> = null;
      let lastError: unknown = null;
      const primaryKeyDiagnostics = buildGeminiKeyDiagnosticInfo(keyCandidates[0]);

      for (let keyIdx = 0; keyIdx < keyCandidates.length; keyIdx++) {
        const candidate: GeminiKeyCandidate = keyCandidates[keyIdx];
        activeKeyDiagnostics = buildGeminiKeyDiagnosticInfo(candidate);
        const ai = createGeminiClientForKey(candidate.apiKey);

        let audioPart:
          | { inlineData: { mimeType: string; data: string } }
          | ReturnType<typeof createPartFromUri>;

        try {
          if (inlineAudioPart) {
            audioPart = inlineAudioPart;
          } else {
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

        let keyRejected = false;

        for (const modelName of modelCandidates) {
          const supportsThinkingLevel = modelName.startsWith('gemini-4-');
          const isDedicatedTranscribeModel = modelName.includes('transcribe');

          const attemptModes: Array<'structured' | 'plain'> = isDedicatedTranscribeModel
            ? ['structured', 'plain']
            : ['structured'];

          let stopModels = false;

          for (const mode of attemptModes) {
            const maxRetries = 2;
            for (let attempt = 0; attempt < maxRetries; attempt++) {
              try {
                const response =
                  mode === 'structured'
                    ? await ai.models.generateContent({
                        model: modelName,
                        contents: {
                          parts: [audioPart, { text: structuredPromptLines.join('\n') }],
                        },
                        config: {
                          systemInstruction:
                            'You are a precision music transcription and lyric-timing specialist. Output only valid JSON matching the requested schema.',
                          ...(supportsThinkingLevel
                            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                            : {}),
                          responseMimeType: 'application/json',
                          responseSchema: lyricsResponseSchema,
                        },
                      })
                    : await ai.models.generateContent({
                        model: modelName,
                        contents: {
                          parts: [audioPart, { text: plainTimestampPrompt }],
                        },
                      });

                const rawText = (response.text ?? '').trim();
                const parsed = parseTranscribedLyricsOutput(
                  rawText,
                  durationHint,
                  `cue-${Date.now()}`
                );
                if (parsed) {
                  parsedResult = parsed;
                  break;
                }
                lastError = new Error(`Model ${modelName} returned an empty transcription response.`);
                break;
              } catch (attemptErr: unknown) {
                lastError = attemptErr;
                const classified = classifyGeminiApiError(attemptErr, activeKeyDiagnostics);

                if (classified.code === 'INVALID_KEY' || classified.code === 'PERMISSION_DENIED') {
                  keyRejected = true;
                  stopModels = true;
                  break;
                }

                if (!classified.tryNextModel && !classified.retryable) {
                  stopModels = true;
                  break;
                }

                if (classified.retryable && attempt + 1 < maxRetries) {
                  await new Promise((r) => setTimeout(r, 850 * (attempt + 1)));
                  continue;
                }

                if (classified.code === 'INVALID_CONFIG') {
                  break;
                }

                break;
              }
            }

            if (parsedResult || stopModels) break;
          }

          if (parsedResult || stopModels) break;
        }

        if (parsedResult) break;
        if (!keyRejected) break;
      }

      if (!parsedResult) {
        activeKeyDiagnostics = primaryKeyDiagnostics;
        throw lastError ?? new Error('Gemini returned an empty transcription response.');
      }

      res.json({
        lyrics: parsedResult.lyrics,
        detectedLanguage: parsedResult.detectedLanguage,
        isInstrumental: parsedResult.isInstrumental,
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
        model?: string;
        styleMode?: 'photo-realism' | 'portrait-studio' | 'album-artwork' | 'sharp-typography';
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
            ? 'GEMINI_API_KEY is still set to a placeholder value. Update your API key in Settings > Secrets, or use Local Super-Res 2×/4×.'
            : 'No Gemini API key is configured on the server. Add your Gemini API key in Settings > Secrets, or use the built-in Local 2×/4× Super-Res Sharpen option.',
        });
        return;
      }

      const targetSize: '1K' | '2K' | '4K' =
        body.targetSize === '4K' ? '4K' : body.targetSize === '1K' ? '1K' : '2K';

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
          : '16:9';

      const styleInstructions: Record<string, string> = {
        'photo-realism':
          'Upscale and restore this photograph with crisp micro-textures, natural filmic grain, clean edges, zero artifacts, and faithful color accuracy. Keep the exact composition, subject identity, lighting, and framing unchanged.',
        'portrait-studio':
          'Upscale this studio portrait with natural skin pores, sharp eyes and hair strands, clean studio lighting roll-off, and zero plastic smoothing. Preserve exact facial identity, pose, and composition.',
        'album-artwork':
          'Upscale this cover artwork to ultra-crisp print-ready master resolution with razor-sharp contrast, luminous gradients, clean shadows, and zero compression noise. Preserve exact layout, subjects, and colors.',
        'sharp-typography':
          'Upscale this graphic design image with razor-sharp edges, crisp legible lettering, smooth vector-like gradients, and zero ringing or halo artifacts. Keep all text, symbols, and layout identical.',
      };
      const extraNote =
        typeof body.customDirective === 'string' && body.customDirective.trim()
          ? ` Additional guidance: ${body.customDirective.trim().slice(0, 240)}`
          : '';
      const promptText =
        (styleInstructions[body.styleMode || 'photo-realism'] ||
          styleInstructions['photo-realism']) + extraNote;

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

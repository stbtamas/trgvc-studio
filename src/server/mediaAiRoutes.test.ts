import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type http from 'http';
import express from 'express';
import multer from 'multer';
import type { GoogleGenAI } from '@google/genai';
import { registerMediaAiRoutes } from './mediaAiRoutes';

function startTestServer(app: express.Express): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('POST /api/lyrics/transcribe splits a 150s song via real FFmpeg, rescues missed vocals via ASR, and stitches full-song timeline without overlap duplicates', async () => {
  const tmpMp3 = path.join(os.tmpdir(), `trgvc-test-song-${Date.now()}.mp3`);
  execFileSync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=150',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '64k',
    tmpMp3,
  ]);

  const recordedCalls: Array<{
    model: string;
    hasSchema: boolean;
    hasTemperature: boolean;
    hasThinkingBudget: boolean;
    promptText: string;
    audioByteLen: number;
  }> = [];

  // Mock GoogleGenAI client verifying exact SDK payload & simulating 4 chunks + Pass 2 ASR vocal rescue on chunk 3
  const mockClient = {
    models: {
      generateContent: async (req: {
        model: string;
        contents: { parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> };
        config?: Record<string, unknown>;
      }) => {
        const audioPart = req.contents.parts.find((p) => Boolean(p.inlineData));
        const textPart = req.contents.parts.find((p) => typeof p.text === 'string');
        const promptText = textPart?.text ?? '';
        const audioByteLen = audioPart?.inlineData?.data
          ? Buffer.from(audioPart.inlineData.data, 'base64').length
          : 0;

        const cfg = req.config ?? {};
        const thinkingCfg = cfg.thinkingConfig as Record<string, unknown> | undefined;

        recordedCalls.push({
          model: req.model,
          hasSchema: Boolean(cfg.responseSchema),
          hasTemperature: 'temperature' in cfg || 'topP' in cfg || 'topK' in cfg,
          hasThinkingBudget: Boolean(thinkingCfg && 'thinkingBudget' in thinkingCfg),
          promptText,
          audioByteLen,
        });

        // Simulate Pass 2 ASR vocal rescue call on gemini-3.5-transcribe
        if (req.model === 'gemini-3.5-transcribe') {
          return {
            text: 'Bridge vocals rising over heavy drums\nBring it back all the way to the finale',
          };
        }

        // Segment 1 of 4 (0s–50s)
        if (promptText.includes('segment 1 of 4')) {
          return {
            text: JSON.stringify({
              detectedLanguage: 'English',
              isInstrumental: false,
              lyrics: [
                { startTime: 4.0, endTime: 7.5, text: 'First verse opens in the midnight glow' },
                { startTime: 22.0, endTime: 26.0, text: 'Chorus lights up the whole horizon' },
                { startTime: 45.2, endTime: 49.0, text: 'Hold on tight to the rhythm now' },
              ],
            }),
          };
        }

        // Segment 2 of 4 (44s–94s): includes duplicate overlap line at local 1.2s (global 45.2s)
        if (promptText.includes('segment 2 of 4')) {
          return {
            text: JSON.stringify({
              detectedLanguage: 'English',
              isInstrumental: false,
              lyrics: [
                { startTime: 1.2, endTime: 5.0, text: 'Hold on tight to the rhythm now' },
                { startTime: 18.5, endTime: 22.5, text: 'Second verse running through the neon rain' },
                { startTime: 44.0, endTime: 48.0, text: 'We never fade before the dawn' },
              ],
            }),
          };
        }

        // Segment 3 of 4 (88s–138s): Pass 1 misses vocals due to heavy instrumental mix -> triggers ASR rescue!
        if (promptText.includes('segment 3 of 4')) {
          if (!promptText.includes('VOCAL TRANSCRIPT REFERENCE')) {
            return {
              text: JSON.stringify({
                detectedLanguage: 'Instrumental',
                isInstrumental: true,
                lyrics: [],
              }),
            };
          }
          return {
            text: JSON.stringify({
              detectedLanguage: 'English',
              isInstrumental: false,
              lyrics: [
                { startTime: 12.0, endTime: 16.5, text: 'Bridge vocals rising over heavy drums' },
                {
                  startTime: 28.0,
                  endTime: 33.0,
                  text: 'Bring it back all the way to the finale',
                },
              ],
            }),
          };
        }

        // Segment 4 of 4 (132s–150s): Outro all the way to 148.5s!
        if (promptText.includes('segment 4 of 4')) {
          return {
            text: JSON.stringify({
              detectedLanguage: 'English',
              isInstrumental: false,
              lyrics: [
                { startTime: 5.0, endTime: 9.5, text: 'Final chorus echoes into the night' },
                { startTime: 13.0, endTime: 16.5, text: 'Last breath fading on the final beat' },
              ],
            }),
          };
        }

        return {
          text: JSON.stringify({ detectedLanguage: 'Instrumental', isInstrumental: true, lyrics: [] }),
        };
      },
    },
  } as unknown as GoogleGenAI;

  const app = express();
  const upload = multer({ dest: os.tmpdir() });
  registerMediaAiRoutes(app, {
    upload,
    transcribeInlineMaxBytes: 18 * 1024 * 1024,
    resolveActiveGeminiKeyCandidates: () => ({
      candidates: [
        {
          apiKey: 'AIzaTestMockKey0000000000000000000000000',
          source: 'env-gemini',
          resolvedFilePath: null,
        },
      ],
      hadPlaceholderOnly: false,
    }),
    createGeminiClientForKey: () => mockClient,
    ffmpegBin: 'ffmpeg',
    ffprobeBin: 'ffprobe',
  });

  const { server, baseUrl } = await startTestServer(app);
  try {
    const buf = fs.readFileSync(tmpMp3);
    const form = new FormData();
    form.append('audio', new Blob([buf], { type: 'audio/mpeg' }), 'full-song-150s.mp3');
    form.append('duration', '150');
    form.append('trackTitle', 'Bring It Back');
    form.append('artistName', 'TRGVC');

    const resp = await fetch(`${baseUrl}/api/lyrics/transcribe`, {
      method: 'POST',
      body: form,
    });
    assert.equal(resp.status, 200);
    const body = (await resp.json()) as {
      lyrics: Array<{ id: string; startTime: number; endTime: number; text: string }>;
      detectedLanguage: string;
      isInstrumental: boolean;
      chunksProcessed: number;
      totalChunks: number;
      coverageSec: number;
    };

    // 150s song splits into 4 overlapping chunks (0-50, 44-94, 88-138, 132-150)
    assert.equal(body.totalChunks, 4);
    assert.equal(body.chunksProcessed, 4);
    assert.equal(body.detectedLanguage, 'English');
    assert.equal(body.isInstrumental, false);

    // Every single section from 0:04 to 2:28.5 (148.5s) is present and overlap line is deduplicated!
    assert.equal(body.lyrics.length, 9);
    assert.equal(body.lyrics[0].startTime, 4);
    assert.equal(body.lyrics[0].text, 'First verse opens in the midnight glow');

    // Overlap line "Hold on tight to the rhythm now" must appear ONCE, not twice
    const holdOnCount = body.lyrics.filter((l) =>
      l.text.toLowerCase().includes('hold on tight')
    ).length;
    assert.equal(holdOnCount, 1);

    // Rescued bridge vocals from segment 3 (88s + 12s = 100s) must be present!
    assert.ok(
      body.lyrics.some(
        (l) => l.text === 'Bridge vocals rising over heavy drums' && Math.abs(l.startTime - 100) < 0.2
      )
    );

    // Final outro line at 132s + 13s = 145s..148.5s must be present!
    const lastCue = body.lyrics[body.lyrics.length - 1];
    assert.equal(lastCue.text, 'Last breath fading on the final beat');
    assert.ok(lastCue.endTime >= 148 && lastCue.endTime <= 150.1);
    assert.ok(body.coverageSec >= 148);

    // Strict chronological non-overlapping invariant across the entire song
    for (let i = 1; i < body.lyrics.length; i++) {
      assert.ok(body.lyrics[i].startTime >= body.lyrics[i - 1].endTime);
    }

    // Verify Gemini 4 API compliance: never pass temperature/topP/topK or thinkingBudget
    const structuredCalls = recordedCalls.filter((c) => c.model === 'gemini-4-hydrogen');
    assert.ok(structuredCalls.length >= 5, '4 initial chunks + 1 ASR-aligned rescue chunk');
    for (const c of structuredCalls) {
      assert.equal(c.hasSchema, true);
      assert.equal(c.hasTemperature, false);
      assert.equal(c.hasThinkingBudget, false);
      assert.ok(c.audioByteLen > 50_000, 'Real FFmpeg MP3 chunk bytes must be attached');
      assert.ok(c.promptText.includes('Bring It Back'));
    }

    // Verify Pass 2 ASR rescue invoked gemini-3.5-transcribe WITHOUT schema
    const asrCalls = recordedCalls.filter((c) => c.model === 'gemini-3.5-transcribe');
    assert.equal(asrCalls.length, 1);
    assert.equal(asrCalls[0].hasSchema, false);
  } finally {
    server.close();
    if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3);
  }
});

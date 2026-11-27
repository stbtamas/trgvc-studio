import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_UPSCALE_MODELS,
  buildKeyframeUpscalePrompt,
  clampUpscaleBlendStrength,
  compositeUpscaledKeyframePlate,
  DEFAULT_AI_KEYFRAME_UPSCALE_SETTINGS,
  estimateAiUpscaleOverheadSec,
  getKeyframeCaptureDimensions,
  modelSupportsNative4kImageSize,
  normalizeAiUpscaleModel,
  resolveAiUpscaleImageConfig,
  resolveTemporalKeyframeBlend,
  selectVisualizerKeyframeTimestamps,
} from './aiKeyframeUpscaler';

test('normalizeAiUpscaleModel and resolveAiUpscaleImageConfig enforce valid AI Image Lab models and 4K config', () => {
  assert.equal(normalizeAiUpscaleModel('gemini-nano-banana-2.1'), 'gemini-nano-banana-2.1');
  assert.equal(normalizeAiUpscaleModel('gemini-3-pro-image'), 'gemini-3-pro-image');
  assert.equal(normalizeAiUpscaleModel('gemini-3.1-flash-lite-image'), 'gemini-3.1-flash-lite-image');
  assert.equal(normalizeAiUpscaleModel('unknown-model'), 'gemini-nano-banana-2.1');

  assert.equal(modelSupportsNative4kImageSize('gemini-nano-banana-2.1'), true);
  assert.equal(modelSupportsNative4kImageSize('gemini-3-pro-image'), true);
  assert.equal(modelSupportsNative4kImageSize('gemini-3.1-flash-lite-image'), false);

  assert.deepEqual(resolveAiUpscaleImageConfig('gemini-nano-banana-2.1', '16:9'), {
    aspectRatio: '16:9',
    imageSize: '4K',
  });
  assert.deepEqual(resolveAiUpscaleImageConfig('gemini-3-pro-image', '9:16'), {
    aspectRatio: '9:16',
    imageSize: '4K',
  });
  assert.deepEqual(resolveAiUpscaleImageConfig('gemini-3.1-flash-lite-image', '1:1'), {
    aspectRatio: '1:1',
  });
  assert.equal(AI_UPSCALE_MODELS.length, 3);
});

test('selectVisualizerKeyframeTimestamps snaps each bucket to the highest-energy audio peak', () => {
  const sampleRate = 8000;
  const durationSec = 12;
  const samples = new Float32Array(sampleRate * durationSec);

  // Inject distinct high-energy beat bursts at 2.4s, 6.2s, and 10.1s
  const injectBurst = (sec: number, amp: number) => {
    const start = Math.floor((sec - 0.08) * sampleRate);
    const end = Math.floor((sec + 0.08) * sampleRate);
    for (let i = Math.max(0, start); i < Math.min(samples.length, end); i++) {
      samples[i] = amp * Math.sin(i * 0.2);
    }
  };
  injectBurst(2.4, 0.9);
  injectBurst(6.2, 0.95);
  injectBurst(10.1, 0.85);

  const plan = selectVisualizerKeyframeTimestamps({
    clipStart: 0,
    clipEnd: durationSec,
    count: 3,
    samples,
    sampleRate,
  });

  assert.equal(plan.length, 3);
  assert.equal(plan[0].label, 'Opening');
  assert.equal(plan[1].label, 'Peak Energy');
  assert.equal(plan[2].label, 'Climax');
  assert.ok(Math.abs(plan[0].timeSec - 2.4) < 0.45, `Expected ~2.4s, got ${plan[0].timeSec}`);
  assert.ok(Math.abs(plan[1].timeSec - 6.2) < 0.45, `Expected ~6.2s, got ${plan[1].timeSec}`);
  assert.ok(Math.abs(plan[2].timeSec - 10.1) < 0.45, `Expected ~10.1s, got ${plan[2].timeSec}`);
  assert.ok(plan[1].energyScore > 0.5);

  // 1-keyframe hero mode finds the strongest overall burst
  const single = selectVisualizerKeyframeTimestamps({
    clipStart: 0,
    clipEnd: durationSec,
    count: 1,
    samples,
    sampleRate,
  });
  assert.equal(single.length, 1);
  assert.equal(single[0].label, 'Peak Hero');
  assert.ok(Math.abs(single[0].timeSec - 6.2) < 0.7);
});

test('selectVisualizerKeyframeTimestamps handles missing PCM cleanly with evenly spaced anchors', () => {
  const plan = selectVisualizerKeyframeTimestamps({
    clipStart: 4,
    clipEnd: 24,
    count: 5,
    samples: null,
    sampleRate: 0,
  });

  assert.equal(plan.length, 5);
  for (let i = 0; i < plan.length; i++) {
    assert.ok(plan[i].timeSec >= 4 && plan[i].timeSec <= 24);
    if (i > 0) {
      assert.ok(plan[i].timeSec > plan[i - 1].timeSec);
    }
  }
});

test('buildKeyframeUpscalePrompt includes 4K target dimensions, style preset directive, and anti-text guard', () => {
  const prompt = buildKeyframeUpscalePrompt({
    templateName: 'Radial Pulse',
    paletteName: 'Obsidian Cyan',
    stylePresetId: 'cinema-anamorphic',
    compositeMode: 'optical-detail',
    customDirective: 'crisp laser halos',
    targetWidth: 3840,
    targetHeight: 2160,
  });

  assert.match(prompt, /Radial Pulse/);
  assert.match(prompt, /3840x2160/);
  assert.match(prompt, /Obsidian Cyan/);
  assert.match(prompt, /35mm anamorphic/i);
  assert.match(prompt, /crisp laser halos/);
  assert.match(prompt, /Do not add any text/i);
});

test('resolveTemporalKeyframeBlend smoothly crossfades between adjacent keyframe timestamps', () => {
  const times = [2, 6, 10];

  assert.deepEqual(resolveTemporalKeyframeBlend(1.0, times), {
    primaryIndex: 0,
    secondaryIndex: null,
    secondaryWeight: 0,
  });
  assert.deepEqual(resolveTemporalKeyframeBlend(11.0, times), {
    primaryIndex: 2,
    secondaryIndex: null,
    secondaryWeight: 0,
  });

  const mid = resolveTemporalKeyframeBlend(4.0, times);
  assert.equal(mid.primaryIndex, 0);
  assert.equal(mid.secondaryIndex, 1);
  assert.equal(mid.secondaryWeight, 0.5);

  const quarter = resolveTemporalKeyframeBlend(3.0, times);
  assert.equal(quarter.primaryIndex, 0);
  assert.equal(quarter.secondaryIndex, 1);
  // Smoothstep at 0.25 = 0.25^2 * (3 - 0.5) = 0.15625
  assert.ok(Math.abs(quarter.secondaryWeight - 0.1563) < 0.002);
});

test('estimateAiUpscaleOverheadSec, clampUpscaleBlendStrength, and getKeyframeCaptureDimensions return valid bounds', () => {
  assert.equal(estimateAiUpscaleOverheadSec(DEFAULT_AI_KEYFRAME_UPSCALE_SETTINGS), 0);

  const activeOverhead = estimateAiUpscaleOverheadSec({
    ...DEFAULT_AI_KEYFRAME_UPSCALE_SETTINGS,
    enabled: true,
    model: 'gemini-nano-banana-2.1',
    keyframeCount: 3,
  });
  assert.equal(activeOverhead, 25.5);

  assert.equal(clampUpscaleBlendStrength(0.05), 0.2);
  assert.equal(clampUpscaleBlendStrength(1.5), 1);
  assert.equal(clampUpscaleBlendStrength(Number.NaN), DEFAULT_AI_KEYFRAME_UPSCALE_SETTINGS.blendStrength);

  assert.deepEqual(getKeyframeCaptureDimensions('16:9'), { width: 1024, height: 576 });
  assert.deepEqual(getKeyframeCaptureDimensions('9:16'), { width: 576, height: 1024 });
  assert.deepEqual(getKeyframeCaptureDimensions('1:1'), { width: 1024, height: 1024 });
});

test('compositeUpscaledKeyframePlate draws crossfaded plates without leaking canvas composite state', () => {
  const drawCalls: Array<{ alpha: number; op: string; src: unknown }> = [];
  let saved = 0;
  let restored = 0;

  const mockState = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    save() {
      saved += 1;
    },
    restore() {
      restored += 1;
    },
    drawImage(src: unknown) {
      drawCalls.push({
        alpha: mockState.globalAlpha,
        op: mockState.globalCompositeOperation,
        src,
      });
    },
  };
  const mockCtx = mockState as unknown as CanvasRenderingContext2D;

  const imgA = { id: 'kf-a' } as unknown as CanvasImageSource;
  const imgB = { id: 'kf-b' } as unknown as CanvasImageSource;

  const drew = compositeUpscaledKeyframePlate({
    ctx: mockCtx,
    width: 3840,
    height: 2160,
    keyframes: [
      { timeSec: 2, source: imgA },
      { timeSec: 6, source: imgB },
    ],
    timeSec: 4,
    compositeMode: 'optical-detail',
    blendStrength: 0.8,
  });

  assert.equal(drew, true);
  assert.equal(saved, 1);
  assert.equal(restored, 1);
  assert.equal(drawCalls.length, 2);
  assert.equal(drawCalls[0].op, 'screen');
  assert.equal(drawCalls[1].op, 'screen');
  assert.equal(drawCalls[0].src, imgA);
  assert.equal(drawCalls[1].src, imgB);
  assert.ok(Math.abs(drawCalls[0].alpha - drawCalls[1].alpha) < 0.001);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS } from '../constants/presets';
import type { AudioMetrics } from '../types';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import {
  CHROMATIC_ABERRATION_LIMITS,
  clampGlowBloomIntensity,
  clampMotionBlur,
  clampOuterGlowIntensity,
  computeAlignedProxyDimensions,
  computeAlignedShadowBlur,
  computeChromaticAberrationPlan,
  computeDynamicOuterGlow,
  computeGlowBloomPlan,
  computeMotionBlurPlan,
  formatChromaticAberrationStatus,
  formatGlowBloomPct,
  formatMotionBlurPct,
  formatOuterGlowPct,
  GLOW_BLOOM_LIMITS,
  MOTION_BLUR_LIMITS,
  OUTER_GLOW_LIMITS,
  RENDER_PROXY_LIMITS,
} from './visualizerEffects';
import {
  drawChromaticAberrationPass,
  drawGlowBloomPostPass,
  drawTrailingPreviousFrames,
  renderVisualizerFrame,
} from './visualizerRenderer';

function makeMetrics(overrides: Partial<AudioMetrics> = {}): AudioMetrics {
  return {
    bass: 0.25,
    mid: 0.2,
    treble: 0.15,
    overall: 0.22,
    isBeat: false,
    beatPulse: 0.1,
    estimatedBpm: 120,
    ...overrides,
  };
}

function createTrackingCanvasCtx() {
  const ops: string[] = [];
  const stateStack: Array<{
    globalAlpha: number;
    globalCompositeOperation: string;
    filter: string;
    shadowBlur: number;
    shadowColor: string;
  }> = [];
  const gradient = { addColorStop() {} };
  const ctx: Record<string, unknown> = {
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    filter: 'none',
    shadowColor: 'transparent',
    shadowBlur: 0,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {
      ops.push('save');
      stateStack.push({
        globalAlpha: ctx.globalAlpha as number,
        globalCompositeOperation: ctx.globalCompositeOperation as string,
        filter: ctx.filter as string,
        shadowBlur: ctx.shadowBlur as number,
        shadowColor: ctx.shadowColor as string,
      });
    },
    restore() {
      ops.push('restore');
      const prev = stateStack.pop();
      if (prev) {
        ctx.globalAlpha = prev.globalAlpha;
        ctx.globalCompositeOperation = prev.globalCompositeOperation;
        ctx.filter = prev.filter;
        ctx.shadowBlur = prev.shadowBlur;
        ctx.shadowColor = prev.shadowColor;
      }
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    fillRect() {
      ops.push('fillRect');
    },
    clearRect() {},
    strokeRect() {},
    fillText() {},
    measureText(text: string) {
      return { width: text.length * 8 };
    },
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {},
    createLinearGradient() {
      return gradient;
    },
    createRadialGradient() {
      return gradient;
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, ops };
}

test('clampOuterGlowIntensity and clampMotionBlur enforce valid studio ranges and fallbacks', () => {
  assert.equal(clampOuterGlowIntensity(NaN), OUTER_GLOW_LIMITS.default);
  assert.equal(clampOuterGlowIntensity(-1), OUTER_GLOW_LIMITS.min);
  assert.equal(clampOuterGlowIntensity(5), OUTER_GLOW_LIMITS.max);
  assert.equal(clampOuterGlowIntensity(1.356), 1.36);

  assert.equal(clampMotionBlur(undefined), MOTION_BLUR_LIMITS.default);
  assert.equal(clampMotionBlur(-0.5), MOTION_BLUR_LIMITS.min);
  assert.equal(clampMotionBlur(2.0), MOTION_BLUR_LIMITS.max);
  assert.equal(clampMotionBlur(0.45), 0.45);

  assert.equal(formatOuterGlowPct(0), 'Off');
  assert.equal(formatOuterGlowPct(1.25), '125%');
  assert.equal(formatMotionBlurPct(0), 'Off');
  assert.equal(formatMotionBlurPct(0.5), '50%');
});

test('computeDynamicOuterGlow disables at 0 and scales smoothly with beat detection strength and breathing time', () => {
  const off = computeDynamicOuterGlow(0, makeMetrics({ isBeat: true, beatPulse: 1, bass: 1 }), 720, 1.0);
  assert.equal(off.enabled, false);
  assert.equal(off.effectiveIntensity, 0);
  assert.equal(off.shadowBlurPx, 0);
  assert.equal(off.haloAlpha, 0);

  const quiet = computeDynamicOuterGlow(1.0, makeMetrics({ isBeat: false, beatPulse: 0.05, bass: 0.1 }), 720, 0);
  const strongBeat = computeDynamicOuterGlow(1.0, makeMetrics({ isBeat: true, beatPulse: 0.95, bass: 0.9 }), 720, 0);

  assert.equal(quiet.enabled, true);
  assert.equal(strongBeat.enabled, true);
  assert.ok(strongBeat.effectiveIntensity > quiet.effectiveIntensity * 1.8);
  assert.ok(strongBeat.shadowBlurPx > quiet.shadowBlurPx);
  assert.ok(strongBeat.haloRadiusPx > quiet.haloRadiusPx);
  assert.ok(strongBeat.haloAlpha > quiet.haloAlpha);

  // Breathing oscillation changes gently over time even with identical metrics
  const t0 = computeDynamicOuterGlow(1.0, makeMetrics(), 720, 0);
  const tPeak = computeDynamicOuterGlow(1.0, makeMetrics(), 720, Math.PI / (2 * 2.1));
  assert.ok(tPeak.breathFactor > t0.breathFactor);
  assert.ok(tPeak.effectiveIntensity > t0.effectiveIntensity);
});

test('computeMotionBlurPlan respects motionBlurEnabled toggle and produces semi-transparent trailing frame alphas', () => {
  const offZero = computeMotionBlurPlan(0, makeMetrics({ beatPulse: 0.8 }), true);
  assert.equal(offZero.enabled, false);
  assert.equal(offZero.frameCount, 0);
  assert.deepEqual(offZero.frameAlphas, []);
  assert.equal(offZero.retention, 0);
  assert.equal(offZero.decayAlpha, 1);

  const toggledOff = computeMotionBlurPlan(0.65, makeMetrics({ beatPulse: 0.9 }), false);
  assert.equal(toggledOff.enabled, false);
  assert.equal(toggledOff.frameCount, 0);
  assert.deepEqual(toggledOff.frameAlphas, []);
  assert.equal(formatMotionBlurPct(0.65, false), 'Off');
  assert.equal(formatMotionBlurPct(0.65, true), '65%');

  const low = computeMotionBlurPlan(0.2, makeMetrics({ beatPulse: 0.3 }), true);
  const high = computeMotionBlurPlan(0.75, makeMetrics({ beatPulse: 0.3 }), true);
  assert.equal(low.enabled, true);
  assert.equal(high.enabled, true);
  assert.ok(high.frameCount > low.frameCount);
  assert.equal(high.frameAlphas.length, high.frameCount);
  // Alphas should be strictly semi-transparent and ascending from oldest -> newest
  for (let i = 0; i < high.frameAlphas.length; i++) {
    assert.ok(high.frameAlphas[i] > 0 && high.frameAlphas[i] < 0.75);
    if (i > 0) {
      assert.ok(high.frameAlphas[i] > high.frameAlphas[i - 1]);
    }
  }
  assert.ok(high.retention > low.retention);
  assert.ok(high.decayAlpha < low.decayAlpha);
  assert.ok(high.decayAlpha >= 0.12 && high.decayAlpha < 1);
  assert.ok(high.trailCompositeAlpha > low.trailCompositeAlpha);
});

test('drawTrailingPreviousFrames draws semi-transparent previous frames in oldest-to-newest order and restores alpha', () => {
  const draws: Array<{ source: unknown; alpha: number }> = [];
  let currentAlpha = 1;
  const alphaStack: number[] = [];
  const mockCtx = {
    get globalAlpha() {
      return currentAlpha;
    },
    set globalAlpha(v: number) {
      currentAlpha = v;
    },
    save() {
      alphaStack.push(currentAlpha);
    },
    restore() {
      const prev = alphaStack.pop();
      if (prev !== undefined) currentAlpha = prev;
    },
    drawImage(source: unknown) {
      draws.push({ source, alpha: currentAlpha });
    },
  } as unknown as CanvasRenderingContext2D;

  const frames = [
    { id: 'frame-t-3' } as unknown as CanvasImageSource,
    { id: 'frame-t-2' } as unknown as CanvasImageSource,
    { id: 'frame-t-1' } as unknown as CanvasImageSource,
  ];
  const alphas = [0.12, 0.24, 0.48];

  const drawn = drawTrailingPreviousFrames(mockCtx, frames, alphas, 0.8);
  assert.equal(drawn, 3);
  assert.equal(draws.length, 3);
  assert.equal(draws[0].source, frames[0]);
  assert.equal(draws[1].source, frames[1]);
  assert.equal(draws[2].source, frames[2]);
  assert.ok(Math.abs(draws[0].alpha - 0.12 * 0.8) < 1e-6);
  assert.ok(Math.abs(draws[2].alpha - 0.48 * 0.8) < 1e-6);
  assert.equal(mockCtx.globalAlpha, 1);
});

test('computeChromaticAberrationPlan scales subtle RGB fringe offsets by resolution and beat strength', () => {
  assert.equal(formatChromaticAberrationStatus(false), 'Off');
  assert.equal(formatChromaticAberrationStatus(true), 'Film On');

  const off = computeChromaticAberrationPlan(false, makeMetrics({ isBeat: true, beatPulse: 1 }), 1080);
  assert.equal(off.enabled, false);
  assert.equal(off.offsetXPx, 0);
  assert.equal(off.offsetYPx, 0);
  assert.equal(off.fringeAlpha, 0);

  const quiet720 = computeChromaticAberrationPlan(
    true,
    makeMetrics({ isBeat: false, beatPulse: 0, bass: 0 }),
    720
  );
  const beat720 = computeChromaticAberrationPlan(
    true,
    makeMetrics({ isBeat: true, beatPulse: 0.95, bass: 0.9 }),
    720
  );
  const beat1080 = computeChromaticAberrationPlan(
    true,
    makeMetrics({ isBeat: true, beatPulse: 0.95, bass: 0.9 }),
    1080
  );

  assert.equal(quiet720.enabled, true);
  assert.equal(quiet720.redTint, CHROMATIC_ABERRATION_LIMITS.redTint);
  assert.equal(quiet720.cyanTint, CHROMATIC_ABERRATION_LIMITS.cyanTint);
  assert.ok(beat720.offsetXPx > quiet720.offsetXPx);
  assert.ok(beat720.fringeAlpha > quiet720.fringeAlpha);
  assert.ok(beat1080.offsetXPx > beat720.offsetXPx);
  assert.ok(beat1080.fringeAlpha <= 0.56);
});

test('drawChromaticAberrationPass tints red/cyan channels and composites offset screen fringes cleanly', () => {
  const mainDraws: Array<{
    source: unknown;
    x: number;
    y: number;
    alpha: number;
    composite: string;
  }> = [];

  function makeChannelSlot(id: string) {
    const fills: Array<{ style: string; composite: string }> = [];
    let comp = 'source-over';
    let alpha = 1;
    let fillStyle = '#000';
    const stack: Array<{ comp: string; alpha: number; fillStyle: string }> = [];
    const ctx = {
      get globalCompositeOperation() {
        return comp;
      },
      set globalCompositeOperation(v: string) {
        comp = v;
      },
      get globalAlpha() {
        return alpha;
      },
      set globalAlpha(v: number) {
        alpha = v;
      },
      get fillStyle() {
        return fillStyle;
      },
      set fillStyle(v: string) {
        fillStyle = v;
      },
      save() {
        stack.push({ comp, alpha, fillStyle });
      },
      restore() {
        const prev = stack.pop();
        if (prev) {
          comp = prev.comp;
          alpha = prev.alpha;
          fillStyle = prev.fillStyle;
        }
      },
      clearRect() {},
      drawImage() {},
      fillRect() {
        fills.push({ style: fillStyle, composite: comp });
      },
    } as unknown as CanvasRenderingContext2D;
    return {
      slot: { surface: { id } as unknown as HTMLCanvasElement, ctx },
      fills,
    };
  }

  let mainComp = 'source-over';
  let mainAlpha = 1;
  const mainStack: Array<{ comp: string; alpha: number }> = [];
  const mainCtx = {
    get globalCompositeOperation() {
      return mainComp;
    },
    set globalCompositeOperation(v: string) {
      mainComp = v;
    },
    get globalAlpha() {
      return mainAlpha;
    },
    set globalAlpha(v: number) {
      mainAlpha = v;
    },
    save() {
      mainStack.push({ comp: mainComp, alpha: mainAlpha });
    },
    restore() {
      const prev = mainStack.pop();
      if (prev) {
        mainComp = prev.comp;
        mainAlpha = prev.alpha;
      }
    },
    drawImage(source: unknown, x: number, y: number) {
      mainDraws.push({ source, x, y, alpha: mainAlpha, composite: mainComp });
    },
  } as unknown as CanvasRenderingContext2D;

  const red = makeChannelSlot('red');
  const cyan = makeChannelSlot('cyan');
  const frame = { id: 'live-frame' } as unknown as CanvasImageSource;
  const plan = computeChromaticAberrationPlan(true, makeMetrics({ beatPulse: 0.5 }), 720);

  const applied = drawChromaticAberrationPass(
    mainCtx,
    frame,
    1280,
    720,
    plan,
    0.9,
    red.slot,
    cyan.slot
  );

  assert.equal(applied, true);
  assert.deepEqual(red.fills, [{ style: plan.redTint, composite: 'source-in' }]);
  assert.deepEqual(cyan.fills, [{ style: plan.cyanTint, composite: 'source-in' }]);
  assert.equal(mainDraws.length, 2);
  assert.equal(mainDraws[0].source, red.slot.surface);
  assert.equal(mainDraws[0].x, -plan.offsetXPx);
  assert.equal(mainDraws[0].y, -plan.offsetYPx);
  assert.equal(mainDraws[0].composite, 'screen');
  assert.equal(mainDraws[1].source, cyan.slot.surface);
  assert.equal(mainDraws[1].x, plan.offsetXPx);
  assert.equal(mainDraws[1].y, plan.offsetYPx);
  assert.equal(mainDraws[1].composite, 'screen');
  assert.equal(mainCtx.globalAlpha, 1);
  assert.equal(mainCtx.globalCompositeOperation, 'source-over');
});

test('computeGlowBloomPlan extracts bright-pass filter and dual-radius additive blur parameters', () => {
  assert.equal(clampGlowBloomIntensity(NaN), GLOW_BLOOM_LIMITS.default);
  assert.equal(clampGlowBloomIntensity(-1), GLOW_BLOOM_LIMITS.min);
  assert.equal(clampGlowBloomIntensity(4), GLOW_BLOOM_LIMITS.max);
  assert.equal(formatGlowBloomPct(0.6, false), 'Off');
  assert.equal(formatGlowBloomPct(0, true), 'Off');
  assert.equal(formatGlowBloomPct(0.95, true), '95%');

  const off = computeGlowBloomPlan(0.8, makeMetrics({ isBeat: true, beatPulse: 1 }), 1920, 1080, false);
  assert.equal(off.enabled, false);
  assert.equal(off.coreAlpha, 0);
  assert.equal(off.wideAlpha, 0);
  assert.equal(off.bufferWidth, 480);
  assert.equal(off.bufferHeight, 270);

  const subtle = computeGlowBloomPlan(0.35, makeMetrics({ beatPulse: 0.1 }), 1280, 720, true);
  const radiantBeat = computeGlowBloomPlan(1.35, makeMetrics({ isBeat: true, beatPulse: 0.95, overall: 0.9 }), 1920, 1080, true);

  assert.equal(subtle.enabled, true);
  assert.equal(radiantBeat.enabled, true);
  assert.match(subtle.brightPassFilter, /brightness\(.+\)\s+contrast\(.+\)\s+saturate\(.+\)/);
  assert.ok(subtle.wideBlurPx > subtle.coreBlurPx);
  assert.ok(radiantBeat.coreBlurPx > subtle.coreBlurPx);
  assert.ok(radiantBeat.wideBlurPx > subtle.wideBlurPx);
  assert.ok(radiantBeat.coreAlpha > subtle.coreAlpha);
  assert.ok(radiantBeat.wideAlpha > subtle.wideAlpha);
  assert.ok(radiantBeat.coreAlpha <= 0.72);
  assert.ok(radiantBeat.wideAlpha <= 0.58);
});

test('drawGlowBloomPostPass isolates bright highlights onto downsampled buffer and composites dual additive blurs cleanly', () => {
  const bloomDraws: Array<{ filter: string; dw: number; dh: number }> = [];
  const mainDraws: Array<{ filter: string; alpha: number; composite: string; dw: number; dh: number }> = [];

  let bloomFilter = 'none';
  let bloomComp = 'source-over';
  let bloomAlpha = 1;
  const bloomStack: Array<{ filter: string; comp: string; alpha: number }> = [];
  const bloomCtx = {
    imageSmoothingEnabled: true,
    get filter() { return bloomFilter; },
    set filter(v: string) { bloomFilter = v; },
    get globalCompositeOperation() { return bloomComp; },
    set globalCompositeOperation(v: string) { bloomComp = v; },
    get globalAlpha() { return bloomAlpha; },
    set globalAlpha(v: number) { bloomAlpha = v; },
    save() { bloomStack.push({ filter: bloomFilter, comp: bloomComp, alpha: bloomAlpha }); },
    restore() {
      const prev = bloomStack.pop();
      if (prev) {
        bloomFilter = prev.filter;
        bloomComp = prev.comp;
        bloomAlpha = prev.alpha;
      }
    },
    clearRect() {},
    drawImage(_src: unknown, _sx: number, _sy: number, _sw: number, _sh: number, _dx: number, _dy: number, dw: number, dh: number) {
      bloomDraws.push({ filter: bloomFilter, dw, dh });
    },
  } as unknown as CanvasRenderingContext2D;

  let mainFilter = 'none';
  let mainComp = 'source-over';
  let mainAlpha = 1;
  const mainStack: Array<{ filter: string; comp: string; alpha: number }> = [];
  const mainCtx = {
    imageSmoothingEnabled: true,
    get filter() { return mainFilter; },
    set filter(v: string) { mainFilter = v; },
    get globalCompositeOperation() { return mainComp; },
    set globalCompositeOperation(v: string) { mainComp = v; },
    get globalAlpha() { return mainAlpha; },
    set globalAlpha(v: number) { mainAlpha = v; },
    save() { mainStack.push({ filter: mainFilter, comp: mainComp, alpha: mainAlpha }); },
    restore() {
      const prev = mainStack.pop();
      if (prev) {
        mainFilter = prev.filter;
        mainComp = prev.comp;
        mainAlpha = prev.alpha;
      }
    },
    drawImage(_src: unknown, _sx: number, _sy: number, _sw: number, _sh: number, _dx: number, _dy: number, dw: number, dh: number) {
      mainDraws.push({ filter: mainFilter, alpha: mainAlpha, composite: mainComp, dw, dh });
    },
  } as unknown as CanvasRenderingContext2D;

  const plan = computeGlowBloomPlan(0.95, makeMetrics({ isBeat: true, beatPulse: 0.7 }), 1280, 720, true);
  const bloomSlot = { surface: { id: 'bloom-buf' } as unknown as HTMLCanvasElement, ctx: bloomCtx };
  const sourceFrame = { id: 'main-frame' } as unknown as CanvasImageSource;

  const applied = drawGlowBloomPostPass(mainCtx, sourceFrame, 1280, 720, plan, bloomSlot);
  assert.equal(applied, true);
  assert.equal(bloomDraws.length, 1);
  assert.equal(bloomDraws[0].filter, plan.brightPassFilter);
  assert.equal(bloomDraws[0].dw, plan.bufferWidth);
  assert.equal(bloomDraws[0].dh, plan.bufferHeight);

  assert.equal(mainDraws.length, 2);
  assert.equal(mainDraws[0].composite, 'lighter');
  assert.equal(mainDraws[0].filter, `blur(${plan.coreBlurPx.toFixed(1)}px)`);
  assert.equal(mainDraws[0].alpha, plan.coreAlpha);
  assert.equal(mainDraws[0].dw, 1280);
  assert.equal(mainDraws[0].dh, 720);

  assert.equal(mainDraws[1].composite, 'lighter');
  assert.equal(mainDraws[1].filter, `blur(${plan.wideBlurPx.toFixed(1)}px)`);
  assert.equal(mainDraws[1].alpha, plan.wideAlpha);

  assert.equal(mainCtx.filter, 'none');
  assert.equal(mainCtx.globalAlpha, 1);
  assert.equal(mainCtx.globalCompositeOperation, 'source-over');
});

test('renderVisualizerFrame applies dynamic outer glow, motion blur, glow bloom, and chromatic aberration cleanly without leaking canvas state', () => {
  const { ctx } = createTrackingCanvasCtx();
  const freq = new Uint8Array(128).fill(150);
  const time = new Uint8Array(128).fill(128);
  const peaks = new Float32Array(128);

  for (const template of ['radial-pulse', 'silk-aurora', 'tunnel-rings', 'orbit-particles'] as const) {
    renderVisualizerFrame({
      ctx,
      width: 1280,
      height: 720,
      currentTime: 2.5,
      duration: 20,
      isPlaying: true,
      frequencyData: freq,
      timeDomainData: time,
      metrics: makeMetrics({ isBeat: true, beatPulse: 0.9, bass: 0.85 }),
      config: {
        ...DEFAULT_STUDIO_CONFIG,
        template,
        outerGlowIntensity: 1.6,
        motionBlurEnabled: true,
        motionBlur: 0.55,
        glowBloomEnabled: true,
        glowBloomIntensity: 1.0,
        chromaticAberrationEnabled: true,
      },
      palette: PALETTE_PRESETS[0],
      peakCaps: peaks,
    });

    assert.equal(ctx.globalAlpha, 1);
    assert.equal(ctx.globalCompositeOperation, 'source-over');
    assert.equal(ctx.shadowBlur, 0);
  }
});

test('computeAlignedProxyDimensions & computeGlowBloomPlan keep 4K 16:9 and FHD 9:16 GPU post-processing budgets identical', () => {
  // 4K 16:9 and 4K 9:16 map to identical pixel counts under every proxy budget
  const bloom4k16x9 = computeGlowBloomPlan(0.8, makeMetrics({ beatPulse: 0.7 }), 3840, 2160, true);
  const bloom4k9x16 = computeGlowBloomPlan(0.8, makeMetrics({ beatPulse: 0.7 }), 2160, 3840, true);
  const bloomFhd9x16 = computeGlowBloomPlan(0.8, makeMetrics({ beatPulse: 0.7 }), 1080, 1920, true);

  assert.equal(bloom4k16x9.bufferWidth, 480);
  assert.equal(bloom4k16x9.bufferHeight, 270);
  assert.equal(bloom4k9x16.bufferWidth, 270);
  assert.equal(bloom4k9x16.bufferHeight, 480);
  assert.equal(bloomFhd9x16.bufferWidth, 270);
  assert.equal(bloomFhd9x16.bufferHeight, 480);
  assert.equal(
    bloom4k16x9.bufferWidth * bloom4k16x9.bufferHeight,
    bloomFhd9x16.bufferWidth * bloomFhd9x16.bufferHeight
  );
  // Pre-scaled buffer blur radii stay compact on the 480px surface instead of 200px full-4K blurs
  assert.ok(bloom4k16x9.coreBufferBlurPx > 0 && bloom4k16x9.coreBufferBlurPx <= 15);
  assert.ok(bloom4k16x9.wideBufferBlurPx > bloom4k16x9.coreBufferBlurPx);
  assert.ok(bloom4k16x9.wideBufferBlurPx <= 30);

  // Outer glow & motion blur history proxies align identically across 4K 16:9 and 4K 9:16
  const glow4k = computeAlignedProxyDimensions(3840, 2160, RENDER_PROXY_LIMITS.outerGlowMaxEdge);
  const glowFhd = computeAlignedProxyDimensions(1080, 1920, RENDER_PROXY_LIMITS.outerGlowMaxEdge);
  assert.equal(glow4k.width * glow4k.height, glowFhd.width * glowFhd.height);
  assert.equal(Math.max(glow4k.width, glow4k.height), RENDER_PROXY_LIMITS.outerGlowMaxEdge);

  const hist4k = computeAlignedProxyDimensions(3840, 2160, RENDER_PROXY_LIMITS.motionBlurHistoryMaxEdge);
  assert.equal(hist4k.width, 1280);
  assert.equal(hist4k.height, 720);

  // Per-primitive shadowBlur scales linearly up to 1080p and caps cleanly at 4K
  const sb720 = computeAlignedShadowBlur(14, 720);
  const sb1080 = computeAlignedShadowBlur(14, 1080);
  const sb4k = computeAlignedShadowBlur(14, 2160);
  assert.equal(sb720, 14);
  assert.equal(sb1080, 21);
  assert.ok(sb4k <= RENDER_PROXY_LIMITS.maxPrimitiveShadowBlurPx);
});

test('drawGlowBloomPostPass fast blurSlot path runs blurs on downsampled scratch surface with zero filter on full-4K ctx', () => {
  const blurDraws: Array<{ filter: string; dw: number; dh: number }> = [];
  const mainDraws: Array<{ filter: string; alpha: number; composite: string; dw: number; dh: number }> = [];

  function makeMockCtx(recorder: (entry: { filter: string; alpha: number; composite: string; dw: number; dh: number }) => void) {
    let filter = 'none';
    let comp = 'source-over';
    let alpha = 1;
    const stack: Array<{ filter: string; comp: string; alpha: number }> = [];
    return {
      imageSmoothingEnabled: true,
      get filter() { return filter; },
      set filter(v: string) { filter = v; },
      get globalCompositeOperation() { return comp; },
      set globalCompositeOperation(v: string) { comp = v; },
      get globalAlpha() { return alpha; },
      set globalAlpha(v: number) { alpha = v; },
      save() { stack.push({ filter, comp, alpha }); },
      restore() {
        const prev = stack.pop();
        if (prev) {
          filter = prev.filter;
          comp = prev.comp;
          alpha = prev.alpha;
        }
      },
      clearRect() {},
      drawImage(...args: unknown[]) {
        const dw = typeof args[7] === 'number' ? args[7] : (args[3] as number);
        const dh = typeof args[8] === 'number' ? args[8] : (args[4] as number);
        recorder({ filter, alpha, composite: comp, dw, dh });
      },
    } as unknown as CanvasRenderingContext2D;
  }

  const extractCtx = makeMockCtx(() => undefined);
  const blurCtx = makeMockCtx((e) => blurDraws.push({ filter: e.filter, dw: e.dw, dh: e.dh }));
  const mainCtx = makeMockCtx((e) => mainDraws.push(e));

  const plan = computeGlowBloomPlan(1.0, makeMetrics({ isBeat: true, beatPulse: 0.9 }), 3840, 2160, true);
  const extractSlot = { surface: { id: 'extract' } as unknown as HTMLCanvasElement, ctx: extractCtx };
  const blurSlot = { surface: { id: 'blur' } as unknown as HTMLCanvasElement, ctx: blurCtx };
  const sourceFrame = { id: '4k-frame' } as unknown as CanvasImageSource;

  const applied = drawGlowBloomPostPass(mainCtx, sourceFrame, 3840, 2160, plan, extractSlot, blurSlot);
  assert.equal(applied, true);
  // Both Gaussian blurs happened on the tiny 480x270 scratch buffer
  assert.equal(blurDraws.length, 2);
  assert.equal(blurDraws[0].filter, `blur(${plan.coreBufferBlurPx.toFixed(1)}px)`);
  assert.equal(blurDraws[0].dw, 480);
  assert.equal(blurDraws[0].dh, 270);
  assert.equal(blurDraws[1].filter, `blur(${plan.wideBufferBlurPx.toFixed(1)}px)`);

  // Full 4K destination ctx received pure hardware bilinear composites with filter === 'none'
  assert.equal(mainDraws.length, 2);
  assert.equal(mainDraws[0].filter, 'none');
  assert.equal(mainDraws[0].composite, 'lighter');
  assert.equal(mainDraws[0].dw, 3840);
  assert.equal(mainDraws[0].dh, 2160);
  assert.equal(mainDraws[1].filter, 'none');
  assert.equal(mainDraws[1].composite, 'lighter');
});

test('drawGlowBloomPostPass 3-slot path downsamples 4K source with filter=none before bright-pass filter', () => {
  const downsampleDraws: Array<{ filter: string; dw: number; dh: number }> = [];
  const extractDraws: Array<{ filter: string; dw: number; dh: number }> = [];
  const blurDraws: Array<{ filter: string; dw: number; dh: number }> = [];
  const mainDraws: Array<{ filter: string; dw: number; dh: number }> = [];

  function makeRecorderCtx(recorder: (entry: { filter: string; dw: number; dh: number }) => void) {
    let filter = 'none';
    let comp = 'source-over';
    let alpha = 1;
    const stack: Array<{ filter: string; comp: string; alpha: number }> = [];
    return {
      imageSmoothingEnabled: true,
      get filter() { return filter; },
      set filter(v: string) { filter = v; },
      get globalCompositeOperation() { return comp; },
      set globalCompositeOperation(v: string) { comp = v; },
      get globalAlpha() { return alpha; },
      set globalAlpha(v: number) { alpha = v; },
      save() { stack.push({ filter, comp, alpha }); },
      restore() {
        const prev = stack.pop();
        if (prev) {
          filter = prev.filter;
          comp = prev.comp;
          alpha = prev.alpha;
        }
      },
      clearRect() {},
      drawImage(...args: unknown[]) {
        const dw = typeof args[7] === 'number' ? args[7] : (args[3] as number);
        const dh = typeof args[8] === 'number' ? args[8] : (args[4] as number);
        recorder({ filter, dw, dh });
      },
    } as unknown as CanvasRenderingContext2D;
  }

  const plan = computeGlowBloomPlan(1.0, makeMetrics({ isBeat: true, beatPulse: 0.9 }), 3840, 2160, true);
  const downsampleSlot = { surface: { id: 'downsample' } as unknown as HTMLCanvasElement, ctx: makeRecorderCtx((e) => downsampleDraws.push(e)) };
  const extractSlot = { surface: { id: 'extract' } as unknown as HTMLCanvasElement, ctx: makeRecorderCtx((e) => extractDraws.push(e)) };
  const blurSlot = { surface: { id: 'blur' } as unknown as HTMLCanvasElement, ctx: makeRecorderCtx((e) => blurDraws.push(e)) };
  const mainCtx = makeRecorderCtx((e) => mainDraws.push(e));
  const sourceFrame = { id: '4k-frame' } as unknown as CanvasImageSource;

  const applied = drawGlowBloomPostPass(mainCtx, sourceFrame, 3840, 2160, plan, extractSlot, blurSlot, downsampleSlot);
  assert.equal(applied, true);
  assert.equal(downsampleDraws.length, 1);
  assert.equal(downsampleDraws[0].filter, 'none');
  assert.equal(downsampleDraws[0].dw, 480);
  assert.equal(downsampleDraws[0].dh, 270);

  // Bright-pass color filter runs on the tiny 480x270 downsampled buffer, never the 4K source
  assert.equal(extractDraws.length, 1);
  assert.equal(extractDraws[0].filter, plan.brightPassFilter);
  assert.equal(extractDraws[0].dw, 480);
  assert.equal(extractDraws[0].dh, 270);

  assert.equal(blurDraws.length, 2);
  assert.equal(mainDraws.length, 2);
  assert.equal(mainDraws[0].filter, 'none');
});

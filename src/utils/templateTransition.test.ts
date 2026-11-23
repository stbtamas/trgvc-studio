import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS } from '../constants/presets';
import type { AudioMetrics } from '../types';
import {
  DEFAULT_STUDIO_CONFIG,
  getSectionResetPatch,
  isSectionModified,
} from './inspectorSections';
import { doesConfigMatchPreset } from './presetGallery';
import { cloneVisualizerConfig } from './presetStorage';
import { sanitizeProjectConfig } from './projectBackup';
import {
  clampTemplateTransitionDuration,
  computeTransitionLayerStates,
  DEFAULT_TEMPLATE_TRANSITION,
  formatTransitionDuration,
  getNeighborTemplateId,
  getSlideDirectionForTemplates,
  isDefaultTemplateTransition,
  normalizeTemplateTransition,
  resolveAutoChangeTransition,
  TEMPLATE_TRANSITION_LIMITS,
} from './templateTransition';
import { renderVisualizerFrame, type Canvas2DContext } from './visualizerRenderer';

function createRecordingCanvasContext() {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const stateStack: Array<{ globalAlpha: number }> = [];
  const gradientStub = { addColorStop: () => undefined };

  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    strokeStyle: '#ffffff',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    shadowBlur: 0,
    shadowColor: 'transparent',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    filter: 'none',
    imageSmoothingEnabled: true,
    save() {
      stateStack.push({ globalAlpha: ctx.globalAlpha });
      calls.push({ method: 'save', args: [] });
    },
    restore() {
      const prev = stateStack.pop();
      if (prev) ctx.globalAlpha = prev.globalAlpha;
      calls.push({ method: 'restore', args: [] });
    },
    translate(x: number, y: number) {
      calls.push({ method: 'translate', args: [x, y] });
    },
    scale(x: number, y: number) {
      calls.push({ method: 'scale', args: [x, y] });
    },
    rotate(angle: number) {
      calls.push({ method: 'rotate', args: [angle] });
    },
    fillRect(...args: unknown[]) {
      calls.push({ method: 'fillRect', args });
    },
    strokeRect(...args: unknown[]) {
      calls.push({ method: 'strokeRect', args });
    },
    clearRect(...args: unknown[]) {
      calls.push({ method: 'clearRect', args });
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    rect() {},
    roundRect() {},
    clip() {},
    fill() {},
    stroke() {},
    fillText() {},
    strokeText() {},
    setLineDash() {},
    measureText: (text: string) => ({ width: text.length * 8 }),
    createLinearGradient: () => gradientStub,
    createRadialGradient: () => gradientStub,
  };

  return {
    ctx: ctx as unknown as Canvas2DContext,
    raw: ctx,
    calls,
    getStackDepth: () => stateStack.length,
  };
}

const SAMPLE_METRICS: AudioMetrics = {
  bass: 0.62,
  mid: 0.48,
  treble: 0.35,
  overall: 0.54,
  isBeat: false,
  beatPulse: 0.4,
  isKick: false,
  kickPulse: 0.25,
  estimatedBpm: 120,
  beatPhase: 0.25,
};

test('normalizeTemplateTransition and clamping enforce valid transition types and duration bounds', () => {
  assert.deepEqual(normalizeTemplateTransition(undefined), DEFAULT_TEMPLATE_TRANSITION);
  assert.equal(isDefaultTemplateTransition(DEFAULT_TEMPLATE_TRANSITION), true);

  assert.equal(clampTemplateTransitionDuration(0.01), TEMPLATE_TRANSITION_LIMITS.minDurationSec);
  assert.equal(clampTemplateTransitionDuration(9.5), TEMPLATE_TRANSITION_LIMITS.maxDurationSec);
  assert.equal(clampTemplateTransitionDuration(Number.NaN), TEMPLATE_TRANSITION_LIMITS.defaultDurationSec);
  assert.equal(formatTransitionDuration(0.6), '0.6s');
  assert.equal(formatTransitionDuration(1.25), '1.25s');

  const normalized = normalizeTemplateTransition({ type: 'zoom', durationSec: 1.35 });
  assert.deepEqual(normalized, { type: 'zoom', durationSec: 1.35 });
  assert.equal(isDefaultTemplateTransition(normalized), false);

  const sanitizedInvalid = normalizeTemplateTransition({ type: 'wipe' as never, durationSec: -4 });
  assert.deepEqual(sanitizedInvalid, {
    type: DEFAULT_TEMPLATE_TRANSITION.type,
    durationSec: TEMPLATE_TRANSITION_LIMITS.minDurationSec,
  });
});

test('computeTransitionLayerStates computes smooth fade, zoom, slide, and cut layer transforms', () => {
  const cut = computeTransitionLayerStates('none', 0.5, 1280, 720);
  assert.equal(cut.active, false);
  assert.equal(cut.outgoing.alpha, 0);
  assert.equal(cut.incoming.alpha, 1);

  const fadeMid = computeTransitionLayerStates('fade', 0.5, 1280, 720);
  assert.equal(fadeMid.active, true);
  assert.equal(fadeMid.outgoing.alpha, 0.5);
  assert.equal(fadeMid.incoming.alpha, 0.5);
  assert.equal(fadeMid.outgoing.scale, 1);
  assert.equal(fadeMid.incoming.translateX, 0);

  const zoomMid = computeTransitionLayerStates('zoom', 0.5, 1280, 720);
  assert.equal(zoomMid.active, true);
  assert.ok(zoomMid.outgoing.scale > 1.05, 'outgoing template should expand during zoom');
  assert.ok(zoomMid.incoming.scale < 1 && zoomMid.incoming.scale > 0.68, 'incoming template should zoom up into 1.0');
  assert.ok(zoomMid.incoming.alpha > 0 && zoomMid.incoming.alpha <= 1);

  const slideFwd = computeTransitionLayerStates('slide', 0.5, 1000, 562, 1);
  assert.equal(slideFwd.active, true);
  assert.ok(slideFwd.outgoing.translateX < -100, 'forward slide moves outgoing left');
  assert.ok(slideFwd.incoming.translateX > 100, 'forward slide brings incoming from right');

  const slideBack = computeTransitionLayerStates('slide', 0.5, 1000, 562, -1);
  assert.ok(slideBack.outgoing.translateX > 100, 'reverse slide moves outgoing right');
  assert.ok(slideBack.incoming.translateX < -100, 'reverse slide brings incoming from left');

  const done = computeTransitionLayerStates('slide', 1, 1280, 720, 1);
  assert.equal(done.active, false);
  assert.equal(done.outgoing.alpha, 0);
  assert.equal(done.incoming.alpha, 1);
  assert.equal(done.incoming.scale, 1);
  assert.equal(done.incoming.translateX, 0);
});

test('slide direction and neighbor helpers resolve template ordering deterministically', () => {
  assert.equal(getSlideDirectionForTemplates('radial-pulse', 'spectrum-bars'), 1);
  assert.equal(getSlideDirectionForTemplates('spectrum-bars', 'radial-pulse'), -1);
  assert.notEqual(getNeighborTemplateId('radial-pulse'), 'radial-pulse');
});

test('resolveAutoChangeTransition triggers deterministically across time and beat boundaries', () => {
  assert.equal(
    resolveAutoChangeTransition({
      baseTemplate: 'radial-pulse',
      autoChangeMode: 'off',
      currentTimeSec: 15.2,
      transition: { type: 'fade', durationSec: 1.0 },
    }),
    null
  );

  assert.equal(
    resolveAutoChangeTransition({
      baseTemplate: 'radial-pulse',
      autoChangeMode: 'every-15s',
      currentTimeSec: 15.2,
      transition: { type: 'none', durationSec: 1.0 },
    }),
    null
  );

  // Just past 15s boundary with 1.0s zoom transition -> 0.25 progress
  const timeTx = resolveAutoChangeTransition({
    baseTemplate: 'radial-pulse',
    autoChangeMode: 'every-15s',
    currentTimeSec: 15.25,
    transition: { type: 'zoom', durationSec: 1.0 },
  });
  assert.ok(timeTx);
  assert.equal(timeTx.fromTemplate, 'radial-pulse');
  assert.equal(timeTx.toTemplate, 'spectrum-bars');
  assert.equal(timeTx.type, 'zoom');
  assert.ok(Math.abs(timeTx.progress - 0.25) < 0.01);

  // Past the transition duration -> settled (null)
  assert.equal(
    resolveAutoChangeTransition({
      baseTemplate: 'radial-pulse',
      autoChangeMode: 'every-15s',
      currentTimeSec: 16.5,
      transition: { type: 'zoom', durationSec: 1.0 },
    }),
    null
  );

  // At 120 BPM, 16 beats = 8.0s -> at 8.4s with 0.8s slide transition, progress = 0.5
  const beatTx = resolveAutoChangeTransition({
    baseTemplate: 'radial-pulse',
    autoChangeMode: 'every-16-beats',
    currentTimeSec: 8.4,
    bpm: 120,
    transition: { type: 'slide', durationSec: 0.8 },
  });
  assert.ok(beatTx);
  assert.equal(beatTx.fromTemplate, 'radial-pulse');
  assert.equal(beatTx.toTemplate, 'spectrum-bars');
  assert.equal(beatTx.type, 'slide');
  assert.ok(Math.abs(beatTx.progress - 0.5) < 0.02);
});

test('renderVisualizerFrame renders fade, zoom, and slide transitions cleanly without leaking canvas state', () => {
  const freq = new Uint8Array(256).fill(140);
  const timeDomain = new Uint8Array(256).fill(132);
  const palette = PALETTE_PRESETS[0];

  for (const type of ['fade', 'zoom', 'slide'] as const) {
    const mock = createRecordingCanvasContext();
    const peakCaps = new Float32Array(64);
    renderVisualizerFrame({
      ctx: mock.ctx,
      width: 1280,
      height: 720,
      currentTime: 2.5,
      duration: 20,
      isPlaying: true,
      frequencyData: freq,
      timeDomainData: timeDomain,
      metrics: SAMPLE_METRICS,
      config: {
        ...DEFAULT_STUDIO_CONFIG,
        template: 'spectrum-bars',
        templateTransition: { type, durationSec: 0.8 },
      },
      palette,
      peakCaps,
      activeTransition: {
        fromTemplate: 'radial-pulse',
        toTemplate: 'spectrum-bars',
        type,
        progress: 0.45,
        direction: 1,
      },
    });

    assert.equal(mock.getStackDepth(), 0, `${type} transition must balance ctx.save()/restore()`);
    assert.equal(mock.raw.globalAlpha, 1, `${type} transition must restore globalAlpha`);
    if (type === 'zoom') {
      assert.ok(
        mock.calls.some((c) => c.method === 'scale'),
        'zoom transition must apply scale transforms'
      );
    }
    if (type === 'slide') {
      assert.ok(
        mock.calls.some(
          (c) =>
            c.method === 'translate' &&
            typeof c.args[0] === 'number' &&
            Math.abs(c.args[0] - 640) > 100
        ),
        'slide transition must apply horizontal translate offset'
      );
    }
  }
});

test('templateTransition integrates with section modification state, resets, presets, and project backups', () => {
  const ctx = { duration: 20, isDemoTrack: true, hasBackgroundImage: false };
  assert.equal(isSectionModified('templates', DEFAULT_STUDIO_CONFIG, ctx), false);

  const modified = {
    ...DEFAULT_STUDIO_CONFIG,
    templateTransition: { type: 'slide' as const, durationSec: 1.4 },
  };
  assert.equal(isSectionModified('templates', modified, ctx), true);
  assert.equal(doesConfigMatchPreset(modified, DEFAULT_STUDIO_CONFIG), false);

  const cloned = cloneVisualizerConfig(modified);
  assert.deepEqual(cloned.templateTransition, { type: 'slide', durationSec: 1.4 });

  const resetPatch = getSectionResetPatch('templates');
  assert.deepEqual(resetPatch.templateTransition, DEFAULT_TEMPLATE_TRANSITION);

  const sanitized = sanitizeProjectConfig(
    { templateTransition: { type: 'zoom', durationSec: 1.2 } },
    DEFAULT_STUDIO_CONFIG
  );
  assert.deepEqual(sanitized.templateTransition, { type: 'zoom', durationSec: 1.2 });

  const sanitizedBad = sanitizeProjectConfig(
    { templateTransition: { type: 'invalid', durationSec: 99 } },
    DEFAULT_STUDIO_CONFIG
  );
  assert.deepEqual(sanitizedBad.templateTransition, {
    type: DEFAULT_TEMPLATE_TRANSITION.type,
    durationSec: TEMPLATE_TRANSITION_LIMITS.maxDurationSec,
  });
});

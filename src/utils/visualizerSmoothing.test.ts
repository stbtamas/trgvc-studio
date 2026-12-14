import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS, VISUALIZER_TEMPLATES } from '../constants/presets';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { renderVisualizerFrame } from './visualizerRenderer';
import {
  buildClosedRadialSplinePoints,
  computeEmptyCenterApertureRadius,
  EMPTY_CENTER_TEMPLATES,
  sampleSmoothSpectrum,
} from './visualizerSmoothing';
import type { AudioMetrics, VisualizerTemplateId } from '../types';

function createRecordingCanvasCtx() {
  const arcs: Array<{ x: number; y: number; r: number }> = [];
  const movesAndLines: Array<{ x: number; y: number }> = [];
  const fills: Array<{ rule?: string; arcsBefore: number }> = [];

  const gradientStub = {
    addColorStop: () => {},
  };

  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    shadowBlur: 0,
    shadowColor: 'transparent',
    filter: 'none',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: (x: number, y: number) => {
      movesAndLines.push({ x, y });
    },
    lineTo: (x: number, y: number) => {
      movesAndLines.push({ x, y });
    },
    quadraticCurveTo: (_cx: number, _cy: number, x: number, y: number) => {
      movesAndLines.push({ x, y });
    },
    arc: (x: number, y: number, r: number) => {
      arcs.push({ x, y, r });
    },
    rect: () => {},
    roundRect: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    fill: (rule?: string) => {
      fills.push({ rule, arcsBefore: arcs.length });
    },
    stroke: () => {},
    setLineDash: () => {},
    fillText: () => {},
    strokeText: () => {},
    measureText: (t: string) => ({ width: t.length * 8 }),
    drawImage: () => {},
    createLinearGradient: () => gradientStub,
    createRadialGradient: () => gradientStub,
  } as unknown as CanvasRenderingContext2D;

  return { ctx, arcs, movesAndLines, fills };
}

test('sampleSmoothSpectrum smooths jagged FFT spikes and stays bounded in [0, 1]', () => {
  const jagged = new Uint8Array(512);
  for (let i = 0; i < jagged.length; i++) {
    jagged[i] = i % 2 === 0 ? 240 : 10;
  }

  const unsmoothed = sampleSmoothSpectrum(jagged, 48, { smoothingPasses: 0 });
  const smoothed = sampleSmoothSpectrum(jagged, 48, { smoothingPasses: 3 });

  let rawDiffSum = 0;
  let smoothDiffSum = 0;
  for (let i = 1; i < 48; i++) {
    assert.ok(smoothed[i] >= 0 && smoothed[i] <= 1);
    rawDiffSum += Math.abs(unsmoothed[i] - unsmoothed[i - 1]);
    smoothDiffSum += Math.abs(smoothed[i] - smoothed[i - 1]);
  }
  assert.ok(
    smoothDiffSum < rawDiffSum * 0.5,
    `Expected smoothed variation (${smoothDiffSum.toFixed(3)}) << raw (${rawDiffSum.toFixed(3)})`
  );

  // Symmetric mode mirrors left and right endpoints identically
  const sym = sampleSmoothSpectrum(jagged, 32, { symmetric: true, smoothingPasses: 2 });
  assert.ok(Math.abs(sym[0] - sym[31]) < 1e-5);
  assert.ok(Math.abs(sym[5] - sym[26]) < 1e-5);
});

test('computeEmptyCenterApertureRadius enforces open middle aperture for all 7 empty-core templates', () => {
  const emptyTemplates: VisualizerTemplateId[] = [
    'radial-pulse',
    'liquid-halo',
    'tunnel-rings',
    'orbit-particles',
    'halo-eclipse',
    'starfield-ring',
    'poly-mandala',
  ];

  for (const id of emptyTemplates) {
    assert.equal(EMPTY_CENTER_TEMPLATES.has(id), true);
    const r = computeEmptyCenterApertureRadius(1080, id, 0.5);
    assert.ok(r >= 1080 * 0.17, `Expected clear aperture >= 17% minDim for ${id}, got ${r}`);
  }

  assert.equal(computeEmptyCenterApertureRadius(1080, 'spectrum-bars', 0.5), 0);
  assert.equal(computeEmptyCenterApertureRadius(1080, 'silk-aurora', 0.5), 0);

  // Radial spline vertices stay strictly outside baseRadius
  const pts = buildClosedRadialSplinePoints(640, 360, 150, [0, 0.5, 1, 0.25], 80);
  for (const pt of pts) {
    const dist = Math.hypot(pt.x - 640, pt.y - 360);
    assert.ok(dist >= 149.9, `Expected spline vertex outside baseRadius, got ${dist}`);
  }
});

test('all 21 visualizer templates render without error and empty-center templates keep the middle open', () => {
  assert.equal(VISUALIZER_TEMPLATES.length, 21);

  const freq = new Uint8Array(512);
  const timeDomain = new Uint8Array(512);
  for (let i = 0; i < 512; i++) {
    freq[i] = Math.round(120 + 90 * Math.sin(i * 0.15));
    timeDomain[i] = Math.round(128 + 60 * Math.sin(i * 0.1));
  }
  const metrics: AudioMetrics = {
    bass: 0.65,
    mid: 0.5,
    treble: 0.4,
    overall: 0.55,
    isBeat: false,
    beatPulse: 0.4,
    estimatedBpm: 120,
  };
  const palette = PALETTE_PRESETS[0];

  for (const tpl of VISUALIZER_TEMPLATES) {
    const { ctx } = createRecordingCanvasCtx();
    assert.doesNotThrow(() => {
      renderVisualizerFrame({
        ctx,
        width: 1280,
        height: 720,
        currentTime: 4.5,
        duration: 20,
        isPlaying: true,
        frequencyData: freq,
        timeDomainData: timeDomain,
        metrics,
        config: {
          ...DEFAULT_STUDIO_CONFIG,
          template: tpl.id,
          pulseIntensity: 0,
          showTrackMeta: false,
        },
        palette,
        peakCaps: new Float32Array(64),
      });
    }, `Template ${tpl.id} threw during renderVisualizerFrame`);
  }

  // Verify Radial Pulse, Depth Tunnel, and Orbit Particles never draw center-blocking circles or vertices inside the empty core
  const centerX = 640;
  const centerY = 720 * 0.47;
  const minClearRadius = 720 * 0.14;

  for (const emptyId of ['radial-pulse', 'liquid-halo', 'tunnel-rings', 'orbit-particles', 'halo-eclipse', 'starfield-ring', 'poly-mandala'] as const) {
    const rec = createRecordingCanvasCtx();
    renderVisualizerFrame({
      ctx: rec.ctx,
      width: 1280,
      height: 720,
      currentTime: 3.25,
      duration: 20,
      isPlaying: true,
      frequencyData: freq,
      timeDomainData: timeDomain,
      metrics,
      config: {
        ...DEFAULT_STUDIO_CONFIG,
        template: emptyId,
        pulseIntensity: 0,
        showTrackMeta: false,
      },
      palette,
      peakCaps: new Float32Array(64),
    });

    // No circle centered at (centerX, centerY) should have a tiny radius inside the empty core
    const centerBlockingCircles = rec.arcs.filter(
      (a) => Math.hypot(a.x - centerX, a.y - centerY) < 4 && a.r < minClearRadius
    );
    assert.equal(
      centerBlockingCircles.length,
      0,
      `Expected zero small center-blocking arcs inside empty core for ${emptyId}, found ${JSON.stringify(centerBlockingCircles)}`
    );

    // For orbit-particles, ensure no particle dot is placed inside the empty center core
    if (emptyId === 'orbit-particles') {
      const innerParticles = rec.arcs.filter((a) => {
        const distFromCenter = Math.hypot(a.x - centerX, a.y - centerY);
        return distFromCenter > 1 && distFromCenter < minClearRadius;
      });
      assert.equal(
        innerParticles.length,
        0,
        `Expected zero orbit particles inside empty center core, found ${innerParticles.length}`
      );
    }
  }
});

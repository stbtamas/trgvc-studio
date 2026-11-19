import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS } from '../constants/presets';
import type { AudioMetrics, WaveformStyleId } from '../types';
import {
  DEFAULT_STUDIO_CONFIG,
  getSectionResetPatch,
  isSectionModified,
} from './inspectorSections';
import { cloneVisualizerConfig } from './presetStorage';
import { sanitizeProjectConfig } from './projectBackup';
import { renderVisualizerFrame } from './visualizerRenderer';
import {
  buildBarsWaveformRects,
  buildCircularWaveformPoints,
  buildLineWaveformPoints,
  buildParticleStreamNodes,
  DEFAULT_WAVEFORM_STYLE,
  getWaveformStyleMeta,
  normalizeWaveformStyle,
  sampleWaveformAmplitudes,
  WAVEFORM_STYLE_OPTIONS,
} from './waveformStyle';

const TEST_METRICS: AudioMetrics = {
  bass: 0.72,
  mid: 0.55,
  treble: 0.42,
  overall: 0.61,
  isBeat: true,
  beatPulse: 0.8,
  estimatedBpm: 124,
  beatPhase: 0.25,
};

function makeMockCanvasContext() {
  const ops: string[] = [];
  const gradientStub = { addColorStop: () => {} };
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#fff',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowColor: 'transparent',
    shadowBlur: 0,
    font: '16px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    filter: 'none',
    save: () => ops.push('save'),
    restore: () => ops.push('restore'),
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    beginPath: () => ops.push('beginPath'),
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => ops.push('arc'),
    rect: () => ops.push('rect'),
    roundRect: () => ops.push('roundRect'),
    fill: () => ops.push('fill'),
    stroke: () => ops.push('stroke'),
    fillRect: () => ops.push('fillRect'),
    strokeRect: () => ops.push('strokeRect'),
    clearRect: () => {},
    fillText: () => {},
    strokeText: () => {},
    measureText: (txt: string) => ({ width: txt.length * 10 }),
    createLinearGradient: () => gradientStub,
    createRadialGradient: () => gradientStub,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, ops };
}

test('normalizeWaveformStyle validates all 5 styles and falls back cleanly', () => {
  assert.equal(DEFAULT_WAVEFORM_STYLE, 'auto');
  assert.equal(WAVEFORM_STYLE_OPTIONS.length, 5);
  for (const opt of WAVEFORM_STYLE_OPTIONS) {
    assert.equal(normalizeWaveformStyle(opt.id), opt.id);
    assert.equal(getWaveformStyleMeta(opt.id).id, opt.id);
  }
  assert.equal(normalizeWaveformStyle('invalid-style'), 'auto');
  assert.equal(normalizeWaveformStyle(null, 'line'), 'line');
  assert.equal(normalizeWaveformStyle(123, 'circular'), 'circular');
});

test('sampleWaveformAmplitudes produces bounded signed and magnitude samples for live & idle audio', () => {
  const tdLive = new Uint8Array(256);
  const freq = new Uint8Array(128);
  for (let i = 0; i < tdLive.length; i++) {
    tdLive[i] = Math.round(128 + Math.sin((i / tdLive.length) * Math.PI * 6) * 90);
  }
  for (let i = 0; i < freq.length; i++) {
    freq[i] = Math.round(180 * (1 - i / freq.length));
  }

  const liveSamples = sampleWaveformAmplitudes(tdLive, freq, 64, 0, 1.25);
  assert.equal(liveSamples.length, 64);
  for (const s of liveSamples) {
    assert.ok(s.signed >= -1 && s.signed <= 1);
    assert.ok(s.magnitude >= 0 && s.magnitude <= 1);
  }
  assert.ok(liveSamples.some((s) => Math.abs(s.signed) > 0.25));

  // Idle fallback (flat 128 PCM) still produces expressive smooth curves
  const tdSilent = new Uint8Array(256).fill(128);
  const freqSilent = new Uint8Array(128).fill(0);
  const idleSamples = sampleWaveformAmplitudes(tdSilent, freqSilent, 32, 0.2, 2.0);
  assert.equal(idleSamples.length, 32);
  assert.ok(idleSamples.some((s) => s.magnitude > 0.05));
});

test('Waveform Style geometry builders produce valid, distinct coordinates and respect circular open core', () => {
  const td = new Uint8Array(256);
  const freq = new Uint8Array(128).fill(140);
  for (let i = 0; i < td.length; i++) {
    td[i] = Math.round(128 + Math.sin((i / td.length) * Math.PI * 8) * 80);
  }
  const samples = sampleWaveformAmplitudes(td, freq, 48, 0.1, 3.0);

  const linePts = buildLineWaveformPoints(samples, 1280, 360, 140);
  assert.equal(linePts.length, 48);
  assert.ok(linePts[0].x < linePts[linePts.length - 1].x);

  const barRects = buildBarsWaveformRects(samples, 1280, 360, 150);
  assert.equal(barRects.length, 48);
  for (const r of barRects) {
    assert.ok(r.width > 0 && r.height >= 8);
    assert.ok(r.capY < r.y);
  }

  const baseRadius = 120;
  const circPts = buildCircularWaveformPoints(samples, 640, 360, baseRadius, 80, 1.5);
  assert.equal(circPts.length, 48);
  for (const p of circPts) {
    const dist = Math.hypot(p.x - 640, p.y - 360);
    assert.ok(dist >= baseRadius * 0.95, `Expected circular point outside center aperture (${dist})`);
  }

  const particles = buildParticleStreamNodes(samples, 1280, 360, 140, 2.5, 0.7, 3);
  assert.equal(particles.length, 48 * 3);
  assert.ok(particles.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && n.radius > 0));
});

test('renderVisualizerFrame renders all 5 waveform styles cleanly without leaking canvas state', () => {
  const freq = new Uint8Array(128).fill(150);
  const td = new Uint8Array(256);
  for (let i = 0; i < td.length; i++) {
    td[i] = Math.round(128 + Math.sin(i * 0.25) * 75);
  }
  const peakCaps = new Float32Array(128);
  const styles: WaveformStyleId[] = ['auto', 'line', 'bars', 'circular', 'particles'];

  for (const waveformStyle of styles) {
    const { ctx, ops } = makeMockCanvasContext();
    renderVisualizerFrame({
      ctx,
      width: 1280,
      height: 720,
      currentTime: 4.2,
      duration: 20,
      isPlaying: true,
      frequencyData: freq,
      timeDomainData: td,
      metrics: TEST_METRICS,
      config: {
        ...DEFAULT_STUDIO_CONFIG,
        waveformStyle,
        outerGlowIntensity: 0,
        motionBlurEnabled: false,
        glowBloomEnabled: false,
        chromaticAberrationEnabled: false,
      },
      palette: PALETTE_PRESETS[0],
      peakCaps,
    });

    const saves = ops.filter((o) => o === 'save').length;
    const restores = ops.filter((o) => o === 'restore').length;
    assert.equal(saves, restores, `Unbalanced save/restore for waveformStyle=${waveformStyle}`);
    assert.ok(ops.length > 10, `Expected canvas draw calls for waveformStyle=${waveformStyle}`);
  }
});

test('waveformStyle integrates with section modified state, reset, preset clone, and project sanitization', () => {
  const ctx = { duration: 20, isDemoTrack: true, hasBackgroundImage: false };
  assert.equal(isSectionModified('templates', DEFAULT_STUDIO_CONFIG, ctx), false);

  const modified = { ...DEFAULT_STUDIO_CONFIG, waveformStyle: 'particles' as const };
  assert.equal(isSectionModified('templates', modified, ctx), true);

  const resetPatch = getSectionResetPatch('templates');
  assert.equal(resetPatch.waveformStyle, 'auto');

  const cloned = cloneVisualizerConfig(modified);
  assert.equal(cloned.waveformStyle, 'particles');

  const sanitized = sanitizeProjectConfig({ waveformStyle: 'circular' }, DEFAULT_STUDIO_CONFIG);
  assert.equal(sanitized.waveformStyle, 'circular');

  const sanitizedInvalid = sanitizeProjectConfig({ waveformStyle: 'bogus' }, DEFAULT_STUDIO_CONFIG);
  assert.equal(sanitizedInvalid.waveformStyle, 'auto');
});

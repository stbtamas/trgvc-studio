import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_TRACK_META, formatTrackArtistLabel } from './demoAudio';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { renderVisualizerFrame } from './visualizerRenderer';
import { PALETTE_PRESETS } from '../constants/presets';

test('DEMO_TRACK_META.artist has no BPM suffix', () => {
  assert.equal(DEMO_TRACK_META.artist, 'TRGVC');
  assert.equal(/bpm/i.test(DEMO_TRACK_META.artist), false);
});

test('formatTrackArtistLabel strips BPM details while preserving clean artist names', () => {
  assert.equal(formatTrackArtistLabel('TRGVC · 120 BPM'), 'TRGVC');
  assert.equal(formatTrackArtistLabel('TRGVC'), 'TRGVC');
  assert.equal(formatTrackArtistLabel('Nova Pulse - 128 BPM'), 'Nova Pulse');
  assert.equal(formatTrackArtistLabel('Nova Pulse | 140 bpm'), 'Nova Pulse');
  assert.equal(formatTrackArtistLabel('Nova Pulse (122.5 BPM)'), 'Nova Pulse');
  assert.equal(formatTrackArtistLabel('Nova Pulse [96 BPM]'), 'Nova Pulse');
  assert.equal(formatTrackArtistLabel('120 BPM'), '');
  assert.equal(formatTrackArtistLabel(''), '');
});

test('renderVisualizerFrame renders Show Song Title & Artist Label in 2 rows without BPM details', () => {
  const drawnTexts: Array<{ text: string; x: number; y: number }> = [];

  const mockGradient = { addColorStop: () => {} };
  const mockCtx = {
    canvas: { width: 1280, height: 720 },
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    ellipse: () => {},
    quadraticCurveTo: () => {},
    bezierCurveTo: () => {},
    rect: () => {},
    roundRect: () => {},
    clip: () => {},
    stroke: () => {},
    fill: () => {},
    fillRect: () => {},
    clearRect: () => {},
    strokeRect: () => {},
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    setLineDash: () => {},
    drawImage: () => {},
    createLinearGradient: () => mockGradient,
    createRadialGradient: () => mockGradient,
    measureText: (text: string) => ({ width: text.length * 10 }),
    fillText: (text: string, x: number, y: number) => {
      drawnTexts.push({ text, x, y });
    },
    strokeText: () => {},
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    shadowBlur: 0,
    shadowColor: 'transparent',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    font: '16px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
  } as unknown as CanvasRenderingContext2D;

  renderVisualizerFrame({
    ctx: mockCtx,
    width: 1280,
    height: 720,
    currentTime: 1.5,
    duration: 20,
    isPlaying: true,
    frequencyData: new Uint8Array(128).fill(64),
    timeDomainData: new Uint8Array(128).fill(128),
    peakCaps: new Float32Array(128),
    metrics: {
      bass: 0.35,
      mid: 0.3,
      treble: 0.2,
      overall: 0.3,
      isBeat: false,
      beatPulse: 0,
      estimatedBpm: 120,
    },
    config: {
      ...DEFAULT_STUDIO_CONFIG,
      showTrackMeta: true,
      trackTitle: "When the Lights Don't Lie",
      artistName: 'TRGVC · 120 BPM',
      motionBlurEnabled: false,
      motionBlur: 0,
    },
    palette: PALETTE_PRESETS[0],
  });

  assert.equal(drawnTexts.length, 2);
  assert.equal(drawnTexts[0].text, "When the Lights Don't Lie");
  assert.equal(drawnTexts[1].text, 'TRGVC');
  assert.equal(drawnTexts[0].x, drawnTexts[1].x);
  assert.ok(drawnTexts[1].y > drawnTexts[0].y, 'Artist label should render on row 2 below title');
  assert.equal(drawnTexts.some((entry) => /bpm/i.test(entry.text)), false);
});

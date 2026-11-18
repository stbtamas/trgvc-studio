import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS } from '../constants/presets';
import type { AudioMetrics, LyricCue, LyricStyleId, VisualizerConfig } from '../types';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { renderLyricsOverlay } from './visualizerRenderer';

function createMockCanvasContext() {
  const calls: Array<{ op: string; args: unknown[] }> = [];
  const stateSnapshots: Array<{
    font: string;
    letterSpacing: string;
    fillStyle: string;
    shadowBlur: number;
    globalAlpha: number;
  }> = [];
  const drawnTexts: Array<{ text: string; x: number; y: number; alpha: number }> = [];

  const ctx = {
    textAlign: 'left',
    textBaseline: 'alphabetic',
    font: '',
    letterSpacing: '0px',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    shadowColor: '',
    shadowBlur: 0,
    globalAlpha: 1,
    save() {
      calls.push({ op: 'save', args: [] });
    },
    restore() {
      calls.push({ op: 'restore', args: [] });
    },
    translate(x: number, y: number) {
      calls.push({ op: 'translate', args: [x, y] });
    },
    scale(x: number, y: number) {
      calls.push({ op: 'scale', args: [x, y] });
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    fillRect(x: number, y: number, w: number, h: number) {
      calls.push({ op: 'fillRect', args: [x, y, w, h] });
    },
    beginPath() {},
    roundRect() {},
    fill() {},
    measureText(text: string) {
      return { width: text.length * 10 };
    },
    fillText(text: string, x: number, y: number) {
      calls.push({ op: 'fillText', args: [text, x, y] });
      drawnTexts.push({ text, x, y, alpha: Number(ctx.globalAlpha) });
      stateSnapshots.push({
        font: String(ctx.font),
        letterSpacing: String(ctx.letterSpacing),
        fillStyle: String(ctx.fillStyle),
        shadowBlur: Number(ctx.shadowBlur),
        globalAlpha: Number(ctx.globalAlpha),
      });
    },
    strokeText(text: string, x: number, y: number) {
      calls.push({ op: 'strokeText', args: [text, x, y] });
    },
  };

  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, stateSnapshots, drawnTexts };
}

const SAMPLE_CUES: LyricCue[] = [
  { id: '1', startTime: 2.0, endTime: 5.0, text: 'Clear steady lyrics on stage' },
  { id: '2', startTime: 7.5, endTime: 10.5, text: 'Next lyric line waiting' },
];

const STYLES: LyricStyleId[] = [
  'karaoke-glow',
  'editorial-fade',
  'bold-impact',
  'typewriter-mono',
  'box-highlight',
  'neon-outline',
];

const IDLE_METRICS: AudioMetrics = {
  bass: 0,
  mid: 0,
  treble: 0,
  overall: 0,
  isBeat: false,
  beatPulse: 0,
  estimatedBpm: 120,
  beatPhase: 0,
};

test('renderLyricsOverlay keeps lyrics steady with zero beat-pulse scaling or flicker across all styles', () => {
  const palette = PALETTE_PRESETS[0];

  for (const lyricStyle of STYLES) {
    const config: VisualizerConfig = {
      ...DEFAULT_STUDIO_CONFIG,
      lyricStyle,
      showLyrics: true,
    };

    const heavyBeatMetrics: AudioMetrics = {
      bass: 1,
      mid: 0.9,
      treble: 0.8,
      overall: 0.95,
      isBeat: true,
      beatPulse: 1,
      estimatedBpm: 120,
      beatPhase: 0.02,
    };

    const idleMock = createMockCanvasContext();
    const beatMock = createMockCanvasContext();

    renderLyricsOverlay(idleMock.ctx, 1280, 720, 3.2, SAMPLE_CUES, IDLE_METRICS, config, palette);
    renderLyricsOverlay(beatMock.ctx, 1280, 720, 3.2, SAMPLE_CUES, heavyBeatMetrics, config, palette);

    assert.equal(
      beatMock.calls.some((c) => c.op === 'scale'),
      false,
      `Expected ${lyricStyle} not to apply scale pulse on beat`
    );
    assert.deepEqual(
      beatMock.stateSnapshots,
      idleMock.stateSnapshots,
      `Expected ${lyricStyle} fillStyle and shadowBlur to remain invariant across beatPulse`
    );
  }
});

test('renderLyricsOverlay draws nothing when playback time is outside synchronized lyric cues (no up-next preview)', () => {
  const palette = PALETTE_PRESETS[0];
  const config: VisualizerConfig = {
    ...DEFAULT_STUDIO_CONFIG,
    lyricStyle: 'editorial-fade',
    showLyrics: true,
  };

  // Before first cue (0.5s < 2.0s), between cues (6.0s), and after last cue (12.0s)
  for (const outOfTimeSec of [0.5, 6.0, 12.0]) {
    const mock = createMockCanvasContext();
    renderLyricsOverlay(mock.ctx, 1280, 720, outOfTimeSec, SAMPLE_CUES, IDLE_METRICS, config, palette);
    assert.equal(
      mock.drawnTexts.length,
      0,
      `Expected zero lyric text drawn at out-of-sync time ${outOfTimeSec}s`
    );
  }
});

test('renderLyricsOverlay never places lyrics in the middle of the screen across positions or templates', () => {
  const palette = PALETTE_PRESETS[0];
  const height = 720;

  const cases: Array<Partial<VisualizerConfig>> = [
    { lyricPosition: 'bottom', template: 'radial-pulse' },
    { lyricPosition: 'top', template: 'radial-pulse' },
    { lyricPosition: 'center', template: 'radial-pulse' },
    { lyricPosition: 'bottom', template: 'filter-floor' },
  ];

  for (const patch of cases) {
    const mock = createMockCanvasContext();
    const config: VisualizerConfig = {
      ...DEFAULT_STUDIO_CONFIG,
      ...patch,
      lyricStyle: 'bold-impact',
      showLyrics: true,
    };

    renderLyricsOverlay(mock.ctx, 1280, height, 3.0, SAMPLE_CUES, IDLE_METRICS, config, palette);
    assert.ok(mock.drawnTexts.length > 0);
    for (const item of mock.drawnTexts) {
      const yRatio = item.y / height;
      assert.ok(
        yRatio <= 0.25 || yRatio >= 0.75,
        `Expected lyric Y (${yRatio.toFixed(2)}) to stay outside middle 25%-75% zone for ${JSON.stringify(patch)}`
      );
    }
  }
});

test('renderLyricsOverlay cross-fades and slides smoothly between adjacent cues without beat flicker', () => {
  const palette = PALETTE_PRESETS[0];
  const adjacentCues: LyricCue[] = [
    { id: '1', startTime: 2.0, endTime: 5.0, text: 'Outgoing lyric line' },
    { id: '2', startTime: 5.0, endTime: 8.0, text: 'Incoming lyric line' },
  ];
  const config: VisualizerConfig = {
    ...DEFAULT_STUDIO_CONFIG,
    lyricStyle: 'editorial-fade',
    showLyrics: true,
  };

  // Capture steady-state resting Y at t=3.5s
  const steadyMock = createMockCanvasContext();
  renderLyricsOverlay(steadyMock.ctx, 1280, 720, 3.5, adjacentCues, IDLE_METRICS, config, palette);
  assert.equal(steadyMock.drawnTexts.length, 1);
  assert.equal(steadyMock.drawnTexts[0].alpha, 1);
  const steadyY = steadyMock.drawnTexts[0].y;

  // At t=5.08s, outgoing cue drifts slightly upward while incoming cue rises from below
  const crossMock = createMockCanvasContext();
  renderLyricsOverlay(crossMock.ctx, 1280, 720, 5.08, adjacentCues, IDLE_METRICS, config, palette);
  assert.equal(crossMock.drawnTexts.length, 2);

  const outgoing = crossMock.drawnTexts.find((d) => d.text === 'Outgoing lyric line');
  const incoming = crossMock.drawnTexts.find((d) => d.text === 'Incoming lyric line');
  assert.ok(outgoing && incoming);
  assert.ok(outgoing.alpha > 0 && outgoing.alpha < 1);
  assert.ok(incoming.alpha > 0 && incoming.alpha < 1);
  assert.ok(outgoing.y < steadyY, `Expected outgoing Y (${outgoing.y}) < steadyY (${steadyY})`);
  assert.ok(incoming.y > steadyY, `Expected incoming Y (${incoming.y}) > steadyY (${steadyY})`);

  // Beat pulse must not change transition opacity or positions
  const beatCrossMock = createMockCanvasContext();
  renderLyricsOverlay(
    beatCrossMock.ctx,
    1280,
    720,
    5.08,
    adjacentCues,
    { ...IDLE_METRICS, isBeat: true, beatPulse: 1 },
    config,
    palette
  );
  assert.deepEqual(beatCrossMock.drawnTexts, crossMock.drawnTexts);
});

test('renderLyricsOverlay applies custom fontWeight, letterSpacingPx, and shadowIntensity across styles', () => {
  const palette = PALETTE_PRESETS[0];
  const mockZero = createMockCanvasContext();
  const mockHeavy = createMockCanvasContext();

  renderLyricsOverlay(
    mockZero.ctx,
    1280,
    720,
    3.0,
    SAMPLE_CUES,
    IDLE_METRICS,
    {
      ...DEFAULT_STUDIO_CONFIG,
      lyricStyle: 'editorial-fade',
      textAppearance: { fontWeight: 400, letterSpacingPx: -1, shadowIntensity: 0 },
    },
    palette
  );

  renderLyricsOverlay(
    mockHeavy.ctx,
    1280,
    720,
    3.0,
    SAMPLE_CUES,
    IDLE_METRICS,
    {
      ...DEFAULT_STUDIO_CONFIG,
      lyricStyle: 'editorial-fade',
      textAppearance: { fontWeight: 900, letterSpacingPx: 6, shadowIntensity: 1.8 },
    },
    palette
  );

  assert.ok(mockZero.stateSnapshots.length > 0);
  assert.ok(mockHeavy.stateSnapshots.length > 0);
  assert.ok(mockZero.stateSnapshots[0].font.startsWith('400 '));
  assert.equal(mockZero.stateSnapshots[0].letterSpacing, '-1.00px');
  assert.equal(mockZero.stateSnapshots[0].shadowBlur, 0);

  assert.ok(mockHeavy.stateSnapshots[0].font.startsWith('900 '));
  assert.equal(mockHeavy.stateSnapshots[0].letterSpacing, '6.00px');
  assert.ok(mockHeavy.stateSnapshots[0].shadowBlur > 6);
});



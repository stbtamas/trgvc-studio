import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS } from '../constants/presets';
import type { AudioMetrics, LyricCue, LyricStyleId, VisualizerConfig } from '../types';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { renderLyricsOverlay } from './visualizerRenderer';

function createMockCanvasContext() {
  const calls: Array<{ op: string; args: unknown[] }> = [];
  const stateSnapshots: Array<{ fillStyle: string; shadowBlur: number }> = [];

  const ctx = {
    textAlign: 'left',
    textBaseline: 'alphabetic',
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    shadowColor: '',
    shadowBlur: 0,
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
      stateSnapshots.push({
        fillStyle: String(ctx.fillStyle),
        shadowBlur: Number(ctx.shadowBlur),
      });
    },
    strokeText(text: string, x: number, y: number) {
      calls.push({ op: 'strokeText', args: [text, x, y] });
    },
  };

  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls, stateSnapshots };
}

const SAMPLE_CUES: LyricCue[] = [
  { id: '1', startTime: 0, endTime: 5, text: 'Clear steady lyrics on stage' },
  { id: '2', startTime: 5.5, endTime: 9, text: 'Next lyric line waiting' },
];

const STYLES: LyricStyleId[] = [
  'karaoke-glow',
  'editorial-fade',
  'bold-impact',
  'typewriter-mono',
  'box-highlight',
  'neon-outline',
];

test('renderLyricsOverlay keeps lyrics steady with zero beat-pulse scaling or flicker across all styles', () => {
  const palette = PALETTE_PRESETS[0];

  for (const lyricStyle of STYLES) {
    const config: VisualizerConfig = {
      ...DEFAULT_STUDIO_CONFIG,
      lyricStyle,
      showLyrics: true,
    };

    const idleMetrics: AudioMetrics = {
      bass: 0,
      mid: 0,
      treble: 0,
      overall: 0,
      isBeat: false,
      beatPulse: 0,
      estimatedBpm: 120,
      beatPhase: 0,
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

    renderLyricsOverlay(idleMock.ctx, 1280, 720, 2.0, SAMPLE_CUES, idleMetrics, config, palette);
    renderLyricsOverlay(beatMock.ctx, 1280, 720, 2.0, SAMPLE_CUES, heavyBeatMetrics, config, palette);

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

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { LyricCue } from '../types';
import {
  createBeatDetectorState,
  extractFrequencyBands,
  stepBeatDetector,
} from './beatDetector';
import {
  BEAT_FADE_LIMITS,
  computeBeatFadeEnvelope,
  computeLyricTransitionWeight,
  DEFAULT_BEAT_FADE,
  depthToApproxDuckDb,
  formatBeatFadeSummary,
  isDefaultBeatFade,
  normalizeBeatFadeConfig,
} from './beatFade';
import {
  BEAT_PULSE_OVERLAY_LIMITS,
  computeBeatPulseOverlayPlan,
  drawBeatPulseOverlayPass,
  getBeatPulseOverlayScratchDims,
} from './beatPulseOverlay';
import {
  formatCamelotKey,
  formatDetectedKeyIndicator,
  type DetectedMusicalKey,
} from './bpmAnalyzer';
import {
  DEFAULT_STUDIO_CONFIG,
  getFullStudioResetPatch,
  getSectionResetPatch,
  isSectionModified,
} from './inspectorSections';
import { sanitizeProjectConfig } from './projectBackup';

const SAMPLE_CUES: LyricCue[] = [
  { id: 'c1', startTime: 2.0, endTime: 6.0, text: 'First line' },
  { id: 'c2', startTime: 6.8, endTime: 12.0, text: 'Second line' },
  { id: 'c3', startTime: 16.0, endTime: 20.0, text: 'Third line' },
];

describe('beatDetector kick detection', () => {
  it('extracts low-frequency kick band separately from mids and treble', () => {
    const freq = new Uint8Array(512);
    // Populate kick band bins 1..16 (~35-140 Hz)
    for (let i = 1; i <= 16; i++) {
      freq[i] = 235;
    }
    const bands = extractFrequencyBands(freq);
    assert.ok(bands.kick > 0.85, `Expected high kick energy, got ${bands.kick}`);
    assert.ok(bands.mid < 0.05);
    assert.ok(bands.treble < 0.05);
  });

  it('triggers isKick and kickPulse on kick surge and decays smoothly afterward', () => {
    const state = createBeatDetectorState();
    const quiet = new Uint8Array(512);
    quiet.fill(14);

    // Prime baseline history
    for (let i = 0; i < 12; i++) {
      stepBeatDetector(state, quiet, 1000 + i * 33, 1.15, 0.5);
    }

    const kickFrame = new Uint8Array(512);
    kickFrame.fill(16);
    kickFrame[1] = 245;
    kickFrame[2] = 255;
    kickFrame[3] = 240;
    kickFrame[4] = 200;

    const hit = stepBeatDetector(state, kickFrame, 1600, 1.15, 0.5);
    assert.equal(hit.isKick, true);
    assert.equal(hit.kickPulse, 1);

    const decay1 = stepBeatDetector(state, quiet, 1633, 1.15, 0.5);
    const decay2 = stepBeatDetector(state, quiet, 1666, 1.15, 0.5);
    assert.equal(decay1.isKick, false);
    assert.ok((decay1.kickPulse ?? 0) < 1 && (decay1.kickPulse ?? 0) > 0.3);
    assert.ok((decay2.kickPulse ?? 0) < (decay1.kickPulse ?? 0));
  });
});

describe('beatFade pure logic', () => {
  it('normalizes and clamps Beat-Fade config values safely', () => {
    const normalized = normalizeBeatFadeConfig({
      enabled: true,
      mode: 'invalid' as never,
      scope: 'unknown' as never,
      depth: 5.0,
      releaseMs: 12,
    });
    assert.equal(normalized.enabled, true);
    assert.equal(normalized.mode, DEFAULT_BEAT_FADE.mode);
    assert.equal(normalized.scope, DEFAULT_BEAT_FADE.scope);
    assert.equal(normalized.depth, BEAT_FADE_LIMITS.maxDepth);
    assert.equal(normalized.releaseMs, BEAT_FADE_LIMITS.minReleaseMs);
    assert.equal(isDefaultBeatFade(DEFAULT_BEAT_FADE), true);
    assert.equal(isDefaultBeatFade(normalized), false);
  });

  it('computes lyric transition weight at cue edges, inter-cue gaps, and mid-cue interiors', () => {
    // Right on cue start and end -> 1
    assert.equal(computeLyricTransitionWeight(SAMPLE_CUES, 2.0), 1);
    assert.equal(computeLyricTransitionWeight(SAMPLE_CUES, 6.0), 1);
    // Inside inter-cue gap (6.0..6.8 -> gap = 0.8s <= 1.4s) -> bridged smoothly to 1
    assert.equal(computeLyricTransitionWeight(SAMPLE_CUES, 6.4), 1);
    // Far inside middle of cue 2 (9.4s is > 2.5s away from 6.8 and 12.0) -> 0
    assert.equal(computeLyricTransitionWeight(SAMPLE_CUES, 9.4), 0);
    // Feather window just outside core (e.g., 2.55s is 0.55s from start 2.0 -> between 0.34 and 0.76)
    const feathered = computeLyricTransitionWeight(SAMPLE_CUES, 2.55);
    assert.ok(feathered > 0 && feathered < 1, `Expected feathered weight in (0,1), got ${feathered}`);
    // Empty cues -> 0
    assert.equal(computeLyricTransitionWeight([], 2.0), 0);
  });

  it('applies volume-duck, visual-opacity, and both modes accurately on kick hits', () => {
    const kickMetrics = { isBeat: true, beatPulse: 1, isKick: true, kickPulse: 1, bass: 0.9 };

    // Disabled -> unity
    const offEnv = computeBeatFadeEnvelope({
      config: { enabled: false, mode: 'both', scope: 'every-kick', depth: 0.6 },
      metrics: kickMetrics,
      cues: SAMPLE_CUES,
      currentTime: 2.0,
    });
    assert.equal(offEnv.enabled, false);
    assert.equal(offEnv.audioGainMultiplier, 1);
    assert.equal(offEnv.visualOpacityMultiplier, 1);

    // Volume Duck only
    const duckEnv = computeBeatFadeEnvelope({
      config: { enabled: true, mode: 'volume-duck', scope: 'every-kick', depth: 0.5, releaseMs: 220 },
      metrics: kickMetrics,
      cues: SAMPLE_CUES,
      currentTime: 9.4,
    });
    assert.equal(duckEnv.active, true);
    assert.equal(duckEnv.audioGainMultiplier, 0.5);
    assert.ok(duckEnv.audioDuckDb < -5.5 && duckEnv.audioDuckDb > -6.5);
    assert.equal(duckEnv.visualOpacityMultiplier, 1);
    assert.equal(duckEnv.lyricOpacityMultiplier, 1);

    // Visual Opacity only
    const visualEnv = computeBeatFadeEnvelope({
      config: { enabled: true, mode: 'visual-opacity', scope: 'every-kick', depth: 0.5, releaseMs: 220 },
      metrics: kickMetrics,
      cues: SAMPLE_CUES,
      currentTime: 9.4,
    });
    assert.equal(visualEnv.active, true);
    assert.equal(visualEnv.audioGainMultiplier, 1);
    assert.equal(visualEnv.visualOpacityMultiplier, 0.5);
    assert.ok(visualEnv.lyricOpacityMultiplier < 1 && visualEnv.lyricOpacityMultiplier > 0.5);

    // Lyric Transitions scope silences fade mid-cue and engages at boundary
    const midCueEnv = computeBeatFadeEnvelope({
      config: { enabled: true, mode: 'both', scope: 'lyric-transitions', depth: 0.6 },
      metrics: kickMetrics,
      cues: SAMPLE_CUES,
      currentTime: 9.4,
    });
    assert.equal(midCueEnv.active, false);
    assert.equal(midCueEnv.audioGainMultiplier, 1);
    assert.equal(midCueEnv.visualOpacityMultiplier, 1);

    const edgeCueEnv = computeBeatFadeEnvelope({
      config: { enabled: true, mode: 'both', scope: 'lyric-transitions', depth: 0.6 },
      metrics: kickMetrics,
      cues: SAMPLE_CUES,
      currentTime: 6.4,
    });
    assert.equal(edgeCueEnv.active, true);
    assert.equal(edgeCueEnv.audioGainMultiplier, 0.4);
    assert.equal(edgeCueEnv.visualOpacityMultiplier, 0.4);
  });

  it('shapes decay curve with releaseMs and formats summaries cleanly', () => {
    const midDecayMetrics = { isBeat: false, beatPulse: 0.5, isKick: false, kickPulse: 0.5, bass: 0.4 };
    const fast = computeBeatFadeEnvelope({
      config: { enabled: true, mode: 'both', scope: 'every-kick', depth: 0.5, releaseMs: 80 },
      metrics: midDecayMetrics,
      cues: [],
      currentTime: 1,
    });
    const slow = computeBeatFadeEnvelope({
      config: { enabled: true, mode: 'both', scope: 'every-kick', depth: 0.5, releaseMs: 600 },
      metrics: midDecayMetrics,
      cues: [],
      currentTime: 1,
    });
    assert.ok(
      slow.kickStrength > fast.kickStrength,
      `Longer release should sustain stronger envelope (${slow.kickStrength} vs ${fast.kickStrength})`
    );
    assert.equal(formatBeatFadeSummary({ enabled: false }), 'Off');
    assert.equal(formatBeatFadeSummary({ enabled: true, mode: 'volume-duck', depth: 0.45 }), 'Duck 45%');
    assert.ok(depthToApproxDuckDb(0.5) < -5.5);
  });
});

describe('beatPulseOverlay screen-wide kick chromatic aberration', () => {
  it('stays dormant when disabled or between kick hits and activates sharply on kicks', () => {
    const kickMetrics = { isBeat: true, beatPulse: 1, isKick: true, kickPulse: 1, bass: 0.85 };
    const quietMetrics = { isBeat: false, beatPulse: 0.01, isKick: false, kickPulse: 0.01, bass: 0.1 };

    const disabledPlan = computeBeatPulseOverlayPlan(false, kickMetrics, 1080);
    assert.equal(disabledPlan.active, false);
    assert.equal(disabledPlan.offsetXPx, 0);

    const idlePlan = computeBeatPulseOverlayPlan(true, quietMetrics, 1080);
    assert.equal(idlePlan.enabled, true);
    assert.equal(idlePlan.active, false);
    assert.equal(idlePlan.offsetXPx, 0);

    const active720 = computeBeatPulseOverlayPlan(true, kickMetrics, 720);
    const active1440 = computeBeatPulseOverlayPlan(true, kickMetrics, 1440);
    assert.equal(active720.active, true);
    assert.ok(active720.offsetXPx > 4 && active720.offsetXPx <= BEAT_PULSE_OVERLAY_LIMITS.peakOffsetPx720 * 1.1);
    assert.ok(active720.fringeAlpha > 0 && active720.edgeRimAlpha > 0);
    assert.ok(active1440.offsetXPx > active720.offsetXPx * 1.9);
  });

  it('draws RGB fringe and peripheral rim safely with balanced save/restore', () => {
    const plan = computeBeatPulseOverlayPlan(
      true,
      { isBeat: true, beatPulse: 1, isKick: true, kickPulse: 1, bass: 0.8 },
      720
    );
    let saveCount = 0;
    let restoreCount = 0;
    let drawImageCalls = 0;
    let fillRectCalls = 0;
    const ops: string[] = [];

    const makeMockCtx = () => {
      const mock = {
        globalCompositeOperation: 'source-over',
        globalAlpha: 1,
        imageSmoothingEnabled: true,
        fillStyle: '',
        save() {
          saveCount++;
        },
        restore() {
          restoreCount++;
        },
        clearRect() {},
        drawImage() {
          drawImageCalls++;
          ops.push(mock.globalCompositeOperation);
        },
        fillRect() {
          fillRectCalls++;
        },
        createLinearGradient() {
          return { addColorStop() {} };
        },
      };
      return mock as unknown as CanvasRenderingContext2D;
    };

    const mainCtx = makeMockCtx();
    const redCtx = makeMockCtx();
    const cyanCtx = makeMockCtx();
    const dims = getBeatPulseOverlayScratchDims(1280, 720);

    const drew = drawBeatPulseOverlayPass(
      mainCtx,
      {} as CanvasImageSource,
      1280,
      720,
      plan,
      {
        redSlot: { surface: {}, ctx: redCtx },
        cyanSlot: { surface: {}, ctx: cyanCtx },
        width: dims.width,
        height: dims.height,
      }
    );

    assert.equal(drew, true);
    assert.equal(saveCount, restoreCount);
    assert.ok(drawImageCalls >= 4, 'Should draw both tinted channels + 2 screen passes');
    assert.ok(fillRectCalls >= 4, 'Should multiply-tint both channels + draw left/right rim');
    assert.ok(ops.includes('screen'));
  });
});

describe('key detection indicator & Camelot notation', () => {
  it('maps Major and Minor keys to standard Camelot Wheel codes', () => {
    const aMinor: DetectedMusicalKey = { label: 'A Minor', tonic: 'A', mode: 'Minor', confidence: 0.82 };
    const cMajor: DetectedMusicalKey = { label: 'C Major', tonic: 'C', mode: 'Major', confidence: 0.74 };
    const fsMinor: DetectedMusicalKey = { label: 'F# Minor', tonic: 'F#', mode: 'Minor', confidence: 0.51 };
    const ebMajor: DetectedMusicalKey = { label: 'Eb Major', tonic: 'Eb', mode: 'Major', confidence: 0.38 };

    assert.equal(formatCamelotKey(aMinor), '8A');
    assert.equal(formatCamelotKey(cMajor), '8B');
    assert.equal(formatCamelotKey(fsMinor), '11A');
    assert.equal(formatCamelotKey(ebMajor), '5B');
    assert.equal(formatCamelotKey(null), null);

    const indA = formatDetectedKeyIndicator(aMinor);
    assert.equal(indA.detected, true);
    assert.equal(indA.label, 'A Minor');
    assert.equal(indA.shortLabel, 'Am');
    assert.equal(indA.camelot, '8A');
    assert.equal(indA.confidencePct, 82);
    assert.equal(indA.confidenceTier, 'high');

    const indNone = formatDetectedKeyIndicator(null);
    assert.equal(indNone.detected, false);
    assert.equal(indNone.label, 'Undetermined');
    assert.equal(indNone.camelot, null);
    assert.equal(indNone.confidenceTier, 'none');
  });
});

describe('Beat Pulse Overlay & Beat-Fade config lifecycle (reset + backup)', () => {
  it('tracks modified state in beat section and resets cleanly', () => {
    const ctx = { duration: 16, isDemoTrack: true, hasBackgroundImage: false };
    assert.equal(isSectionModified('beat', DEFAULT_STUDIO_CONFIG, ctx), false);

    const withPulse = { ...DEFAULT_STUDIO_CONFIG, beatPulseOverlayEnabled: true };
    assert.equal(isSectionModified('beat', withPulse, ctx), true);

    const withBeatFade = {
      ...DEFAULT_STUDIO_CONFIG,
      beatFade: { ...DEFAULT_BEAT_FADE, enabled: true, mode: 'volume-duck' as const, depth: 0.65 },
    };
    assert.equal(isSectionModified('beat', withBeatFade, ctx), true);

    const beatReset = getSectionResetPatch('beat');
    assert.equal(beatReset.beatPulseOverlayEnabled, false);
    assert.deepEqual(beatReset.beatFade, DEFAULT_BEAT_FADE);

    const fullReset = getFullStudioResetPatch();
    assert.equal(fullReset.beatPulseOverlayEnabled, false);
    assert.deepEqual(fullReset.beatFade, DEFAULT_BEAT_FADE);
  });

  it('round-trips Beat Pulse Overlay and Beat-Fade through project backup sanitization', () => {
    const sanitized = sanitizeProjectConfig(
      {
        beatPulseOverlayEnabled: true,
        beatFade: {
          enabled: true,
          mode: 'visual-opacity',
          scope: 'every-kick',
          depth: 0.7,
          releaseMs: 320,
        },
      },
      DEFAULT_STUDIO_CONFIG
    );
    assert.equal(sanitized.beatPulseOverlayEnabled, true);
    assert.equal(sanitized.beatFade.enabled, true);
    assert.equal(sanitized.beatFade.mode, 'visual-opacity');
    assert.equal(sanitized.beatFade.scope, 'every-kick');
    assert.equal(sanitized.beatFade.depth, 0.7);
    assert.equal(sanitized.beatFade.releaseMs, 320);

    const recovered = sanitizeProjectConfig(
      {
        beatPulseOverlayEnabled: 'yes' as never,
        beatFade: { enabled: true, mode: 'bogus' as never, depth: 99, releaseMs: -5 } as never,
      },
      DEFAULT_STUDIO_CONFIG
    );
    assert.equal(recovered.beatPulseOverlayEnabled, false);
    assert.equal(recovered.beatFade.mode, DEFAULT_BEAT_FADE.mode);
    assert.equal(recovered.beatFade.depth, BEAT_FADE_LIMITS.maxDepth);
    assert.equal(recovered.beatFade.releaseMs, BEAT_FADE_LIMITS.minReleaseMs);
  });
});

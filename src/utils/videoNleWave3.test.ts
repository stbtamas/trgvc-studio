import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPEED_RAMP_PRESETS,
  buildSpeedCurveSvgPath,
  computeClipEffectiveDurationSec,
  applySpeedRampPresetToClip,
  CINEMA_MATTE_OPTIONS,
  COMPOSITION_GUIDE_OPTIONS,
  computeCinemaMatteGeometry,
  DEFAULT_STABILIZE_LENS,
  isStabilizeLensModified,
  computeStabilizeMonitorTransform,
  AUTO_REFRAME_PRESETS,
  applyVoiceCleanupToMixer,
  computeBroadcastLoudnessReadout,
} from './videoNleWave3';
import { DEFAULT_VIDEO_AUDIO_MIXER } from './videoProTools';
import type { VideoClipItem } from './videoEditorPro200';

function makeClip(id: string, duration = 6): VideoClipItem {
  return {
    id,
    name: `Clip ${id}`,
    sourceKind: 'demo',
    fileIndex: 0,
    sourceDurationSec: duration,
    trimStartSec: 0,
    trimEndSec: duration,
    speed: 1,
    reversed: false,
    volumePct: 100,
    muted: false,
    fadeInSec: 0,
    fadeOutSec: 0,
    transitionInId: 'tr-cut',
    transitionDurationSec: 0,
    vfxId: 'vfx-none',
    vfxIds: [],
    colorTag: '#31a8ff',
  };
}

test('Speed Ramp presets build valid SVG curves and accurately compute clip durations', () => {
  assert.equal(SPEED_RAMP_PRESETS.length, 6);
  const clip = makeClip('c1', 6);
  const slowMo = applySpeedRampPresetToClip(clip, 'hero-slowmo');
  assert.equal(slowMo.speed, 0.5);
  assert.equal(computeClipEffectiveDurationSec(slowMo), 12);

  const hyper = applySpeedRampPresetToClip(clip, 'hyperlapse');
  assert.equal(hyper.speed, 4);
  assert.equal(computeClipEffectiveDurationSec(hyper), 1.5);

  const svg = buildSpeedCurveSvgPath(SPEED_RAMP_PRESETS[2].curvePoints);
  assert.ok(svg.linePath.startsWith('M '));
  assert.ok(svg.areaPath.endsWith(' Z'));
});

test('Cinema Letterbox Matte calculates accurate bar and pillar percentages', () => {
  assert.equal(CINEMA_MATTE_OPTIONS.length, 5);
  assert.equal(COMPOSITION_GUIDE_OPTIONS.length, 5);

  const off = computeCinemaMatteGeometry('none');
  assert.equal(off.barTopBottomPct, 0);
  assert.equal(off.pillarLeftRightPct, 0);

  const scope = computeCinemaMatteGeometry('2.39:1');
  assert.ok(scope.barTopBottomPct > 12 && scope.barTopBottomPct < 14);
  assert.equal(scope.pillarLeftRightPct, 0);

  const vintage = computeCinemaMatteGeometry('4:3');
  assert.equal(vintage.barTopBottomPct, 0);
  assert.ok(vintage.pillarLeftRightPct > 12 && vintage.pillarLeftRightPct < 13);
});

test('Warp Stabilizer & Horizon Tilt auto-scale smoothly to prevent black corners', () => {
  assert.equal(AUTO_REFRAME_PRESETS.length, 5);
  assert.equal(isStabilizeLensModified(DEFAULT_STABILIZE_LENS), false);
  const neutral = computeStabilizeMonitorTransform(DEFAULT_STABILIZE_LENS);
  assert.equal(neutral.cssTransform, 'none');

  const tilted = {
    ...DEFAULT_STABILIZE_LENS,
    stabilizeStrengthPct: 60,
    horizonTiltDeg: 4.5,
    lensProfile: 'action-16mm' as const,
  };
  assert.equal(isStabilizeLensModified(tilted), true);
  const xform = computeStabilizeMonitorTransform(tilted);
  assert.ok(xform.scale > 1.15);
  assert.equal(xform.rotateDeg, 4.5);
  assert.ok(xform.cssTransform.includes('rotate(4.5deg)'));
});

test('Voice Cleanup DSP chain maps rumble cut, de-esser, and clarity into mixer & loudness readout', () => {
  const cleaned = applyVoiceCleanupToMixer(DEFAULT_VIDEO_AUDIO_MIXER, {
    denoisePct: 50,
    deEsserPct: 40,
    clarityPct: 60,
    highPassHz: '80',
  });
  assert.ok(cleaned.eqLowDb < 0);
  assert.ok(cleaned.eqMidDb > 2);
  assert.equal(cleaned.dialogueBoost, true);

  const readout = computeBroadcastLoudnessReadout(cleaned);
  assert.ok(readout.integratedLufs < -5 && readout.integratedLufs > -36);
  assert.ok(readout.meterFillPct >= 5 && readout.meterFillPct <= 100);

  const loud = computeBroadcastLoudnessReadout({
    ...DEFAULT_VIDEO_AUDIO_MIXER,
    masterGainDb: 8,
  });
  assert.equal(loud.complianceLabel, 'Hot / Limiting');
});

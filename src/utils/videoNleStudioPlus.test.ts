import test from 'node:test';
import assert from 'node:assert/strict';
import type { VideoClipItem } from './videoEditorPro200';
import { DEFAULT_VIDEO_AUDIO_MIXER } from './videoProTools';
import {
  applyAutoMontageStyle,
  applyEssentialSoundProfile,
  applySmartCutToClips,
  AUTO_MONTAGE_STYLES,
  buildToneCurveSvgPath,
  computeSmartCutPoints,
  computeToneCurvesCssFilter,
  DEFAULT_VIDEO_TONE_CURVES,
  ESSENTIAL_GRAPHIC_TEMPLATES,
  ESSENTIAL_SOUND_PROFILES,
  isToneCurvesModified,
  TONE_CURVE_PRESETS,
  VIDEO_NLE_SHORTCUT_GROUPS,
} from './videoNleStudioPlus';

function makeClip(id: string, dur = 12): VideoClipItem {
  return {
    id,
    name: `${id}.mp4`,
    sourceKind: 'demo',
    fileIndex: 0,
    sourceDurationSec: dur,
    trimStartSec: 0,
    trimEndSec: dur,
    speed: 1,
    reversed: false,
    volumePct: 100,
    muted: false,
    fadeInSec: 0,
    fadeOutSec: 0,
    transitionInId: 'tr-cut',
    transitionDurationSec: 0,
    audioCrossfadeId: 'constant-power',
    audioCrossfadeDurationSec: 0.35,
    vfxId: 'vfx-none',
    colorTag: '#31a8ff',
  };
}

test('RGB Tone Curves detect modifications, generate valid SVG paths, and emit CSS filters', () => {
  assert.equal(isToneCurvesModified(DEFAULT_VIDEO_TONE_CURVES), false);
  assert.equal(computeToneCurvesCssFilter(DEFAULT_VIDEO_TONE_CURVES), '');

  const cinema = TONE_CURVE_PRESETS.find((p) => p.id === 'cinema-s')!;
  assert.ok(cinema);
  assert.equal(isToneCurvesModified(cinema.state), true);

  const svgPath = buildToneCurveSvgPath(cinema.state.rgb);
  assert.ok(svgPath.startsWith('M '));
  assert.ok(svgPath.includes(' Q 50 '));

  const css = computeToneCurvesCssFilter(cinema.state);
  assert.ok(css.includes('contrast('));
});

test('computeSmartCutPoints & applySmartCutToClips split timeline cleanly on BPM and intervals', () => {
  // 120 BPM with 4 beats per cut = 2.0s per cut on a 10s timeline -> [2, 4, 6, 8]
  const bpmCuts = computeSmartCutPoints(10, 'bpm', 120, 4);
  assert.deepEqual(bpmCuts, [2, 4, 6, 8]);

  const intervalCuts = computeSmartCutPoints(10, 'interval', 3);
  assert.deepEqual(intervalCuts, [3, 6, 9]);

  const base = [makeClip('c1', 10)];
  const result = applySmartCutToClips(base, bpmCuts, 'beat');
  assert.equal(result.cutsApplied, 4);
  assert.equal(result.clips.length, 5);
  assert.equal(result.clips[1].audioCrossfadeId, 'constant-power');
});

test('applyAutoMontageStyle applies rhythm speeds, transitions, and edge fades across clips', () => {
  assert.equal(AUTO_MONTAGE_STYLES.length, 4);
  const base = [makeClip('c1', 6), makeClip('c2', 6), makeClip('c3', 6)];
  const styled = applyAutoMontageStyle(base, 'cinema-trailer');
  assert.equal(styled.length, 3);
  assert.equal(styled[0].transitionInId, 'tr-cut');
  assert.equal(styled[1].transitionInId, 'tr-dissolve');
  assert.ok(styled[0].fadeInSec > 0);
  assert.ok(styled[2].fadeOutSec > 0);
  assert.equal(styled[0].speed, 0.85);
});

test('applyEssentialSoundProfile configures EQ, dialogue boost, ducking, and loudness cleanly', () => {
  assert.equal(ESSENTIAL_SOUND_PROFILES.length, 4);
  const dialogue = applyEssentialSoundProfile(
    DEFAULT_VIDEO_AUDIO_MIXER,
    'dialogue',
    0,
    'youtube-14'
  );
  assert.ok(dialogue.eqMidDb > 0);
  assert.equal(dialogue.dialogueBoost, true);

  const duckedMusic = applyEssentialSoundProfile(
    DEFAULT_VIDEO_AUDIO_MIXER,
    'music',
    50,
    'podcast-16'
  );
  assert.ok(duckedMusic.masterGainDb < dialogue.masterGainDb);
  assert.equal(duckedMusic.autoDuckMusic, true);
  assert.ok(duckedMusic.musicTrackPct < 100);
});

test('Essential Graphics templates and NLE shortcut groups are complete and cleanly structured', () => {
  assert.equal(ESSENTIAL_GRAPHIC_TEMPLATES.length, 8);
  assert.ok(ESSENTIAL_GRAPHIC_TEMPLATES.every((t) => Boolean(t.patch.headline && t.patch.enabled)));
  assert.ok(VIDEO_NLE_SHORTCUT_GROUPS.length >= 4);
});

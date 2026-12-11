import test from 'node:test';
import assert from 'node:assert/strict';
import type { VideoClipItem } from './videoEditorPro200';
import {
  applyThreePointEdit,
  BROADCAST_NLE_TOOLS,
  clampWheelVector,
  computeColorWheelsCssFilter,
  copyClipAttributes,
  DEFAULT_COLOR_WHEELS,
  exportCaptionsToSrt,
  exportCaptionsToVtt,
  exportMarkersToYouTubeChapters,
  findActiveCaptionAtTime,
  formatSequenceTimecodeDisplay,
  isColorWheelsModified,
  parseSrtToCaptions,
  pasteClipAttributes,
  rateStretchClipToDuration,
  selectTrackForwardFromClip,
  slipClipContent,
} from './videoNleProSuite';

function makeClip(id: string, dur = 10, trimStart = 0, trimEnd = 10): VideoClipItem {
  return {
    id,
    name: `${id}.mp4`,
    sourceKind: 'demo',
    fileIndex: 0,
    sourceDurationSec: dur,
    trimStartSec: trimStart,
    trimEndSec: trimEnd,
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

test('BROADCAST_NLE_TOOLS exposes all 8 standard NLE tools with unique shortcuts', () => {
  assert.equal(BROADCAST_NLE_TOOLS.length, 8);
  const shortcuts = new Set(BROADCAST_NLE_TOOLS.map((t) => t.shortcut));
  assert.equal(shortcuts.size, 8);
  assert.ok(shortcuts.has('V'));
  assert.ok(shortcuts.has('A'));
  assert.ok(shortcuts.has('B'));
  assert.ok(shortcuts.has('R'));
  assert.ok(shortcuts.has('C'));
  assert.ok(shortcuts.has('Y'));
  assert.ok(shortcuts.has('H'));
  assert.ok(shortcuts.has('T'));
});

test('selectTrackForwardFromClip selects clicked clip and all downstream clips', () => {
  const clips = [makeClip('c1'), makeClip('c2'), makeClip('c3'), makeClip('c4')];
  assert.deepEqual(selectTrackForwardFromClip(clips, 'c2'), ['c2', 'c3', 'c4']);
  assert.deepEqual(selectTrackForwardFromClip(clips, 'c4'), ['c4']);
  assert.deepEqual(selectTrackForwardFromClip(clips, 'missing'), []);
});

test('slipClipContent shifts internal In/Out window while preserving duration and bounds', () => {
  const clips = [makeClip('c1', 20, 4, 10)]; // 6s window inside 20s source
  const slippedRight = slipClipContent(clips, 'c1', 3);
  assert.equal(slippedRight[0].trimStartSec, 7);
  assert.equal(slippedRight[0].trimEndSec, 13);

  const clampedRight = slipClipContent(clips, 'c1', 50);
  assert.equal(clampedRight[0].trimStartSec, 14);
  assert.equal(clampedRight[0].trimEndSec, 20);

  const clampedLeft = slipClipContent(clips, 'c1', -50);
  assert.equal(clampedLeft[0].trimStartSec, 0);
  assert.equal(clampedLeft[0].trimEndSec, 6);
});

test('rateStretchClipToDuration solves exact clamped playback speed', () => {
  const clips = [makeClip('c1', 10, 0, 10)];
  const doubled = rateStretchClipToDuration(clips, 'c1', 5);
  assert.equal(doubled[0].speed, 2);

  const slowed = rateStretchClipToDuration(clips, 'c1', 20);
  assert.equal(slowed[0].speed, 0.5);

  const clampedFast = rateStretchClipToDuration(clips, 'c1', 0.5);
  assert.equal(clampedFast[0].speed, 4);
});

test('applyThreePointEdit inserts and overwrites bounded Source Monitor clips cleanly', () => {
  const base = [makeClip('c1', 10, 0, 8), makeClip('c2', 10, 0, 8)];
  const inserted = applyThreePointEdit(
    base,
    9,
    { name: 'B-Roll.mp4', sourceKind: 'demo', fileIndex: 1, sourceDurationSec: 12, inSec: 2, outSec: 6 },
    'insert',
    'c-new'
  );
  assert.equal(inserted.clips.length, 3);
  assert.equal(inserted.clips[1].id, 'c-new');
  assert.equal(inserted.clips[1].trimStartSec, 2);
  assert.equal(inserted.clips[1].trimEndSec, 6);

  const overwritten = applyThreePointEdit(
    base,
    9,
    { name: 'Cutaway.mp4', sourceKind: 'demo', fileIndex: 1, sourceDurationSec: 12, inSec: 1, outSec: 5 },
    'overwrite',
    'c-ov'
  );
  assert.equal(overwritten.clips.length, 2);
  assert.equal(overwritten.clips[1].id, 'c-ov');
});

test('copyClipAttributes and pasteClipAttributes honor selective attribute mask', () => {
  const src: VideoClipItem = {
    ...makeClip('c1'),
    speed: 1.5,
    volumePct: 65,
    fadeInSec: 0.4,
    vfxId: 'vfx-anamorphic',
    colorTag: '#f59e0b',
  };
  const dst = makeClip('c2');
  const copied = copyClipAttributes(src);
  const pasted = pasteClipAttributes([src, dst], ['c2'], copied, {
    speed: true,
    audio: false,
    transitions: false,
    vfx: true,
    colorTag: false,
  });
  assert.equal(pasted[1].speed, 1.5);
  assert.equal(pasted[1].vfxId, 'vfx-anamorphic');
  assert.equal(pasted[1].volumePct, 100); // untouched because audio mask is false
});

test('3-Way Color Wheels clamp radius and generate deterministic CSS filter', () => {
  assert.equal(isColorWheelsModified(DEFAULT_COLOR_WHEELS), false);
  assert.equal(computeColorWheelsCssFilter(DEFAULT_COLOR_WHEELS), '');

  const clamped = clampWheelVector({ x: 3, y: 4, luma: 99 });
  assert.ok(Math.hypot(clamped.x, clamped.y) <= 1.001);
  assert.equal(clamped.luma, 50);

  const graded = {
    ...DEFAULT_COLOR_WHEELS,
    highlights: { x: 0.6, y: 0.2, luma: 18 },
    vibrance: 20,
  };
  assert.equal(isColorWheelsModified(graded), true);
  const filter = computeColorWheelsCssFilter(graded);
  assert.ok(filter.includes('brightness('));
  assert.ok(filter.includes('saturate('));
});

test('Captions SRT/VTT roundtrip export, import, and active cue lookup work accurately', () => {
  const cues = [
    { id: 'c1', startSec: 1.5, endSec: 4.25, text: 'Welcome to TRGVC Studio' },
    { id: 'c2', startSec: 5.0, endSec: 8.0, text: 'Pro multi-track editing' },
  ];
  const srt = exportCaptionsToSrt(cues);
  assert.ok(srt.includes('00:00:01,500 --> 00:00:04,250'));
  const parsed = parseSrtToCaptions(srt);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].text, 'Welcome to TRGVC Studio');
  assert.equal(parsed[1].startSec, 5);

  const vtt = exportCaptionsToVtt(cues);
  assert.ok(vtt.startsWith('WEBVTT'));
  assert.ok(vtt.includes('00:00:01.500 --> 00:00:04.250'));

  assert.equal(findActiveCaptionAtTime(cues, 2.0)?.id, 'c1');
  assert.equal(findActiveCaptionAtTime(cues, 4.6), null);
});

test('exportMarkersToYouTubeChapters and formatSequenceTimecodeDisplay format cleanly', () => {
  const chapters = exportMarkersToYouTubeChapters([
    { id: 'm1', timeSec: 15.2, label: 'Main Chorus', color: '#22c55e' },
    { id: 'm2', timeSec: 68.5, label: 'Outro', color: '#ef4444' },
  ]);
  assert.ok(chapters.startsWith('00:00 Intro'));
  assert.ok(chapters.includes('00:15 Main Chorus'));
  assert.ok(chapters.includes('01:08 Outro'));

  assert.equal(formatSequenceTimecodeDisplay(65.5, 30, 'smpte'), '00:01:05:15');
  assert.equal(formatSequenceTimecodeDisplay(2, 30, 'frames'), '60f');
  assert.equal(formatSequenceTimecodeDisplay(12.345, 30, 'seconds'), '12.35s');
});

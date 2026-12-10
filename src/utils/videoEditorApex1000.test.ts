import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VIDEO_APEX_1000_CATEGORIES,
  VIDEO_APEX_1000_FEATURES,
  executeVideoApex1000Feature,
  filterVideoApex1000Features,
  findVideoApex1000Feature,
  type VideoApex1000ExecContext,
} from './videoEditorApex1000';
import {
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TITLE_OVERLAY,
  DEFAULT_VIDEO_TRANSFORM,
} from './videoEditorPro200';
import { DEFAULT_VIDEO_PREVIEW_PERF } from './videoEditorUltra500';
import {
  DEFAULT_VIDEO_AUDIO_MIXER,
  DEFAULT_VIDEO_CHROMA_KEY,
  DEFAULT_VIDEO_FRAME_MASK,
  DEFAULT_VIDEO_MOTION_KEYFRAMES,
} from './videoProTools';
import { DEFAULT_TIMELINE_TRACKS } from './videoTimelinePro';

function createSampleContext(): VideoApex1000ExecContext {
  const clipA = createVideoClip({
    id: 'clip-a',
    name: 'Camera_A_Opening.mp4',
    sourceKind: 'demo',
    fileIndex: 0,
    durationSec: 12,
  });
  const clipB = createVideoClip({
    id: 'clip-b',
    name: 'Camera_B_Interview.mp4',
    sourceKind: 'demo',
    fileIndex: 1,
    durationSec: 10,
  });
  return {
    clips: [clipA, clipB],
    selectedClipId: 'clip-b',
    selectedClipIds: ['clip-b'],
    playheadSec: 5.5,
    brollClips: [
      {
        id: 'br-1',
        trackId: 'v2',
        mediaKind: 'video',
        name: 'B-Roll 01',
        sourceKind: 'demo',
        fileIndex: 0,
        startSec: 2,
        durationSec: 3,
        layout: 'pip-br',
        opacityPct: 100,
        scalePct: 32,
        colorTag: '#10b981',
      },
    ],
    audioClips: [
      {
        id: 'ac-1',
        trackId: 'a2',
        name: 'Music Bed.wav',
        sourceKind: 'demo',
        startSec: 1,
        durationSec: 8,
        volumePct: 90,
        muted: false,
        colorTag: '#10b981',
      },
    ],
    markers: [
      { id: 'mk-1', timeSec: 2.0, label: 'Intro', color: '#2d8ceb' },
      { id: 'mk-2', timeSec: 9.0, label: 'Chorus', color: '#10b981' },
    ],
    inOut: { inSec: 2, outSec: 6 },
    timelineZoomPct: 100,
    snapEnabled: true,
    magneticRippleEnabled: true,
    toolMode: 'select',
    tracks: DEFAULT_TIMELINE_TRACKS.map((t) => ({ ...t })),
    grade: { ...DEFAULT_VIDEO_COLOR_GRADE },
    transform: { ...DEFAULT_VIDEO_TRANSFORM },
    titleOverlay: { ...DEFAULT_VIDEO_TITLE_OVERLAY },
    exportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS },
    perfConfig: { ...DEFAULT_VIDEO_PREVIEW_PERF },
    audioMixer: { ...DEFAULT_VIDEO_AUDIO_MIXER },
    chromaKey: { ...DEFAULT_VIDEO_CHROMA_KEY },
    frameMask: { ...DEFAULT_VIDEO_FRAME_MASK },
    motionState: { ...DEFAULT_VIDEO_MOTION_KEYFRAMES },
  };
}

test('VIDEO_APEX_1000_FEATURES contains exactly 1,000 contiguous tools (#1201-#2200) across 20 x 50 categories', () => {
  assert.equal(VIDEO_APEX_1000_CATEGORIES.length, 20);
  assert.equal(VIDEO_APEX_1000_FEATURES.length, 1000);

  const counts = new Map<string, number>();
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  for (let i = 0; i < VIDEO_APEX_1000_FEATURES.length; i += 1) {
    const f = VIDEO_APEX_1000_FEATURES[i];
    assert.equal(f.localIndex, i + 1, `localIndex mismatch at ${f.id} (${f.name})`);
    assert.equal(f.number, 1201 + i, `number mismatch at ${f.id} (${f.name})`);
    assert.ok(!seenIds.has(f.id), `Duplicate ID: ${f.id}`);
    assert.ok(!seenNames.has(f.name), `Duplicate Name: ${f.name}`);
    seenIds.add(f.id);
    seenNames.add(f.name);
    counts.set(f.category, (counts.get(f.category) ?? 0) + 1);
  }

  for (const cat of VIDEO_APEX_1000_CATEGORIES) {
    assert.equal(
      counts.get(cat.id),
      50,
      `Category ${cat.id} should have 50 features, found ${counts.get(cat.id)}`
    );
  }
});

test('filterVideoApex1000Features filters by category, name, badge, and #number', () => {
  assert.equal(filterVideoApex1000Features('all', '').length, 1000);
  assert.equal(filterVideoApex1000Features('audio-crossfade-master', '').length, 50);

  const byNumber = filterVideoApex1000Features('all', '#1201');
  assert.equal(byNumber.length, 1);
  assert.equal(byNumber[0].number, 1201);

  const byQuery = filterVideoApex1000Features('cinema-luts-world', 'tokyo');
  assert.ok(byQuery.length >= 1);
  assert.ok(byQuery.some((f) => f.name.includes('Tokyo')));
});

test('All 1,000 Apex video editing features execute cleanly with concrete summaries and mutations', () => {
  const ctx = createSampleContext();

  for (const feat of VIDEO_APEX_1000_FEATURES) {
    assert.ok(findVideoApex1000Feature(feat.id), `Lookup failed for ${feat.id}`);
    const res = executeVideoApex1000Feature(feat.id, ctx);
    assert.equal(res.applied, true, `Feature #${feat.number} (${feat.name}) failed to apply`);
    assert.ok(res.summary.includes(`#${feat.number}`), `Missing feature number in summary for #${feat.number}`);

    const hasMutation =
      res.nextClips !== undefined ||
      res.nextBrollClips !== undefined ||
      res.nextAudioClips !== undefined ||
      res.nextMarkers !== undefined ||
      res.nextInOut !== undefined ||
      res.nextTimelineZoomPct !== undefined ||
      res.nextSnapEnabled !== undefined ||
      res.nextMagneticRippleEnabled !== undefined ||
      res.nextToolMode !== undefined ||
      res.nextTracks !== undefined ||
      res.nextGrade !== undefined ||
      res.nextTransform !== undefined ||
      res.nextTitleOverlay !== undefined ||
      res.nextExportOptions !== undefined ||
      res.nextPerfConfig !== undefined ||
      res.nextAudioMixer !== undefined ||
      res.nextChromaKey !== undefined ||
      res.nextFrameMask !== undefined ||
      res.nextMotionState !== undefined ||
      res.nextPlayheadSec !== undefined ||
      res.downloadFile !== undefined;

    assert.ok(hasMutation, `Feature #${feat.number} (${feat.name}) produced no state mutation`);
  }
});

test('Zero third-party brand names appear in Apex 1,000 catalog text', () => {
  const forbidden = /\b(adobe|premiere|after effects|photoshop|davinci)\b/i;
  for (const cat of VIDEO_APEX_1000_CATEGORIES) {
    assert.ok(!forbidden.test(cat.label), `Forbidden brand in category label: ${cat.label}`);
    assert.ok(!forbidden.test(cat.description), `Forbidden brand in category desc: ${cat.description}`);
  }
  for (const feat of VIDEO_APEX_1000_FEATURES) {
    assert.ok(!forbidden.test(feat.name), `Forbidden brand in feature name: ${feat.name}`);
    assert.ok(!forbidden.test(feat.description), `Forbidden brand in feature desc: ${feat.description}`);
  }
});

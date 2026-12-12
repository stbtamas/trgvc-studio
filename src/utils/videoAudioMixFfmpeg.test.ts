import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMultiTrackAudioMixFilterGraph,
  resolveAudioTrackMixPlan,
  sanitizeAudioMixMode,
  sanitizeExportableAudioClips,
  sanitizeExportableAudioTracks,
} from './videoAudioMixFfmpeg';

test('sanitizeExportableAudioClips clamps numeric bounds and rejects out-of-range file indices', () => {
  const clips = sanitizeExportableAudioClips(
    [
      {
        id: 'ac-1',
        trackId: 'A2',
        audioFileIndex: 0,
        startSec: 2.5,
        sourceOffsetSec: 12.25,
        durationSec: 4.5,
        volumePct: 120,
        fadeInSec: 0.5,
        fadeOutSec: 0.4,
        muted: false,
      },
      {
        id: 'ac-invalid-idx',
        trackId: 'a2',
        audioFileIndex: 5,
        startSec: 0,
        sourceOffsetSec: 0,
        durationSec: 3,
        volumePct: 100,
      },
      {
        id: 'ac-bad-track',
        trackId: 'evil;rm -rf /',
        audioFileIndex: 0,
        startSec: -5,
        sourceOffsetSec: -2,
        durationSec: 2,
        volumePct: 999,
      },
    ],
    2
  );

  assert.equal(clips.length, 2);
  assert.equal(clips[0].trackId, 'a2');
  assert.equal(clips[0].sourceOffsetSec, 12.25);
  assert.equal(clips[1].trackId, 'a2'); // sanitized invalid track ID
  assert.equal(clips[1].startSec, 0);
  assert.equal(clips[1].sourceOffsetSec, 0);
  assert.equal(clips[1].volumePct, 200);
});

test('resolveAudioTrackMixPlan handles mix, added-only, original-only, track mute, and solo cleanly', () => {
  const clips = sanitizeExportableAudioClips(
    [
      { id: 'ac-1', trackId: 'a2', audioFileIndex: 0, startSec: 1, sourceOffsetSec: 5, durationSec: 4, volumePct: 80, muted: false },
      { id: 'ac-2', trackId: 'a3', audioFileIndex: 1, startSec: 3, sourceOffsetSec: 0, durationSec: 2, volumePct: 100, muted: false },
      { id: 'ac-3', trackId: 'a2', audioFileIndex: 0, startSec: 6, sourceOffsetSec: 0, durationSec: 2, volumePct: 100, muted: true },
    ],
    2
  );
  const tracks = sanitizeExportableAudioTracks([
    { id: 'a1', kind: 'audio', muted: false, solo: false, volumePct: 90 },
    { id: 'a2', kind: 'audio', muted: false, solo: false, volumePct: 50 },
    { id: 'a3', kind: 'audio', muted: true, solo: false, volumePct: 100 },
  ]);

  // Mix mode: A1 included at 0.9 gain, A2 clip included at 0.5 * 0.8 = 0.4 gain, A3 muted, ac-3 clip muted
  const mixPlan = resolveAudioTrackMixPlan({
    audioClips: clips,
    tracks,
    audioMixMode: 'mix',
    hasOriginalAudio: true,
  });
  assert.equal(mixPlan.includeOriginalAudio, true);
  assert.equal(mixPlan.originalTrackGain, 0.9);
  assert.equal(mixPlan.audibleExtraClips.length, 1);
  assert.equal(mixPlan.audibleExtraClips[0].id, 'ac-1');
  assert.equal(mixPlan.audibleExtraClips[0].effectiveGain, 0.4);

  // Added-only mode: mutes original A1 audio
  const addedOnly = resolveAudioTrackMixPlan({
    audioClips: clips,
    tracks,
    audioMixMode: 'added-only',
    hasOriginalAudio: true,
  });
  assert.equal(addedOnly.includeOriginalAudio, false);
  assert.equal(addedOnly.audibleExtraClips.length, 1);

  // Original-only mode: ignores A2/A3 clips
  const originalOnly = resolveAudioTrackMixPlan({
    audioClips: clips,
    tracks,
    audioMixMode: 'original-only',
    hasOriginalAudio: true,
  });
  assert.equal(originalOnly.includeOriginalAudio, true);
  assert.equal(originalOnly.audibleExtraClips.length, 0);

  // Solo on A2 mutes A1 automatically
  const soloTracks = sanitizeExportableAudioTracks([
    { id: 'a1', kind: 'audio', muted: false, solo: false, volumePct: 100 },
    { id: 'a2', kind: 'audio', muted: false, solo: true, volumePct: 100 },
  ]);
  const soloPlan = resolveAudioTrackMixPlan({
    audioClips: clips,
    tracks: soloTracks,
    audioMixMode: 'mix',
    hasOriginalAudio: true,
  });
  assert.equal(soloPlan.includeOriginalAudio, false);
  assert.equal(soloPlan.audibleExtraClips.length, 1);
});

test('buildMultiTrackAudioMixFilterGraph mixes original video audio + trimmed delayed added audio clip', () => {
  const clips = sanitizeExportableAudioClips(
    [
      {
        id: 'ac-piece',
        trackId: 'a2',
        audioFileIndex: 0,
        startSec: 2.5,
        sourceOffsetSec: 15.0,
        durationSec: 4.0,
        volumePct: 85,
        fadeInSec: 0.4,
        fadeOutSec: 0.5,
        muted: false,
      },
    ],
    1
  );
  const plan = resolveAudioTrackMixPlan({
    audioClips: clips,
    tracks: [],
    audioMixMode: sanitizeAudioMixMode('mix'),
    hasOriginalAudio: true,
  });

  const graph = buildMultiTrackAudioMixFilterGraph({
    baseAudioStreamLabel: '[0:a:0]',
    includeOriginalAudio: plan.includeOriginalAudio,
    originalTrackGain: plan.originalTrackGain,
    extraClips: plan.audibleExtraClips,
    extraInputIndexByFileIndex: new Map([[0, 1]]),
    totalDurationSec: 10,
  });

  assert.equal(graph.usesBaseAudio, true);
  assert.equal(graph.usedExtraClipCount, 1);
  assert.equal(graph.audioOutLabel, '[amix_final]');
  const joined = graph.filterParts.join(';');
  assert.ok(joined.includes('atrim=start=15.000:duration=4.000'), 'Must trim exact cut piece from source audio');
  assert.ok(joined.includes('adelay=2500|2500'), 'Must delay added clip to 2.5s on timeline');
  assert.ok(joined.includes('volume=0.850'), 'Must apply clip volume gain');
  assert.ok(joined.includes('afade=t=in:st=0:d=0.400'), 'Must apply clip fade-in');
  assert.ok(joined.includes('afade=t=out:st=3.500:d=0.500'), 'Must apply clip fade-out');
  assert.ok(joined.includes('amix=inputs=2:duration=longest:dropout_transition=0:normalize=0'), 'Must mix original + added audio without halving gain');
  assert.ok(joined.includes('alimiter=limit=0.95'), 'Must protect against clipping');
});

test('buildMultiTrackAudioMixFilterGraph supports added audio on silent video (no original audio)', () => {
  const clips = sanitizeExportableAudioClips(
    [{ id: 'ac-1', trackId: 'a2', audioFileIndex: 0, startSec: 0, sourceOffsetSec: 3.0, durationSec: 5.0, volumePct: 100 }],
    1
  );
  const plan = resolveAudioTrackMixPlan({
    audioClips: clips,
    tracks: [],
    audioMixMode: 'mix',
    hasOriginalAudio: false,
  });
  const graph = buildMultiTrackAudioMixFilterGraph({
    baseAudioStreamLabel: null,
    includeOriginalAudio: plan.includeOriginalAudio,
    extraClips: plan.audibleExtraClips,
    extraInputIndexByFileIndex: new Map([[0, 1]]),
    totalDurationSec: 8,
  });
  assert.equal(graph.usesBaseAudio, false);
  assert.equal(graph.usedExtraClipCount, 1);
  assert.equal(graph.audioOutLabel, '[amix_final]');
  assert.ok(!graph.filterParts.join(';').includes('amix='), 'Single audible track skips amix cleanly');
});

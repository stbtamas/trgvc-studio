import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_TUNE_DISTRIBUTION_PROFILES,
  analyzeAudioPcmForAutoTune,
  computeAutoTuneForTrack,
  getAutoTuneProfile,
  harmonizeAlbumAutoTuneResults,
  type AutoTuneTrackResult,
} from './autoAudioTune';
import {
  buildAlbumAudioFilterChain,
  DEFAULT_ALBUM_METADATA,
  DEFAULT_TRACK_AUDIO_EDIT,
  DEFAULT_TRACK_VIDEO_EDIT,
  type AlbumTrackItem,
} from './albumBatchEngine';

function synthTone(
  freqs: Array<{ hz: number; amp: number }>,
  durationSec = 2.0,
  sampleRate = 44100
): Float32Array {
  const len = Math.floor(durationSec * sampleRate);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    let sum = 0;
    for (const f of freqs) {
      sum += Math.sin(2 * Math.PI * f.hz * t) * f.amp;
    }
    out[i] = Math.max(-1, Math.min(1, sum));
  }
  return out;
}

function makeTrack(id: string, title: string): AlbumTrackItem {
  return {
    id,
    kind: 'audio',
    filename: `${id}.wav`,
    mimeType: 'audio/wav',
    sizeBytes: 1_000_000,
    durationSec: 180,
    trimStartSec: 0,
    trimEndSec: 180,
    selected: true,
    isDemo: false,
    objectUrl: null,
    coverArtOverrideUrl: null,
    coverArtOverrideName: null,
    metadata: {
      title,
      artist: 'Test Artist',
      album: DEFAULT_ALBUM_METADATA.albumTitle,
      albumArtist: 'Test Artist',
      trackNumber: 1,
      trackTotal: 2,
      discNumber: 1,
      discTotal: 1,
      year: '2026',
      genre: 'Pop',
      composer: '',
      publisher: '',
      isrc: '',
      bpm: 120,
      musicalKey: 'C Minor',
      copyright: '',
      comment: '',
    },
    audioEdit: { ...DEFAULT_TRACK_AUDIO_EDIT, normalize: false },
    videoEdit: { ...DEFAULT_TRACK_VIDEO_EDIT },
    exportStatus: 'idle',
  };
}

test('AUTO_TUNE_DISTRIBUTION_PROFILES defines DistroKid Universal, Apple Music, Spotify/YT, and Club targets', () => {
  assert.equal(AUTO_TUNE_DISTRIBUTION_PROFILES.length, 4);
  const dk = getAutoTuneProfile('distrokid-universal');
  assert.equal(dk.targetLufs, -14.0);
  assert.equal(dk.truePeakDbtp, -1.0);
  assert.equal(dk.sampleRateHz, 44100);
  assert.equal(dk.bitDepth, 24);

  const apple = getAutoTuneProfile('apple-digital-master');
  assert.equal(apple.targetLufs, -16.0);
  assert.equal(apple.truePeakDbtp, -1.0);
  assert.equal(apple.sampleRateHz, 48000);
});

test('analyzeAudioPcmForAutoTune detects sub-rumble, quiet loudness, and sibilance accurately', () => {
  // Heavy 22 Hz rumble + quiet 90 Hz bass
  const rumbly = synthTone([
    { hz: 22, amp: 0.35 },
    { hz: 90, amp: 0.12 },
    { hz: 1000, amp: 0.08 },
  ]);
  const rumblyAnalysis = analyzeAudioPcmForAutoTune(rumbly, 44100);
  assert.equal(rumblyAnalysis.hasSignal, true);
  assert.ok(rumblyAnalysis.subRumbleRatio > 0.7, `expected subRumbleRatio > 0.7, got ${rumblyAnalysis.subRumbleRatio}`);

  const rumblyTuned = computeAutoTuneForTrack(rumblyAnalysis, 'distrokid-universal');
  assert.equal(rumblyTuned.trackAudioEdit.highPassHz, 36);
  assert.equal(rumblyTuned.trackAudioEdit.normalize, true);
  assert.equal(rumblyTuned.trackAudioEdit.loudnessLufs, -14.0);
  assert.equal(rumblyTuned.trackAudioEdit.truePeakDbtp, -1.0);
  assert.ok(rumblyTuned.scoreAfter > rumblyTuned.scoreBefore);

  // Harsh sibilant 6.8 kHz peak
  const sibilant = synthTone([
    { hz: 100, amp: 0.15 },
    { hz: 1000, amp: 0.1 },
    { hz: 6800, amp: 0.32 },
  ]);
  const sibAnalysis = analyzeAudioPcmForAutoTune(sibilant, 44100);
  assert.ok(sibAnalysis.sibilanceIndex > 0.82);
  const sibTuned = computeAutoTuneForTrack(sibAnalysis, 'distrokid-universal');
  assert.equal(sibTuned.trackAudioEdit.deEsser, true);
  assert.ok(sibTuned.trackAudioEdit.trebleDb <= 0, 'harsh track should not boost treble');
});

test('analyzeAudioPcmForAutoTune measures stereo correlation and adapts stereo width safely', () => {
  const left = synthTone([{ hz: 220, amp: 0.25 }, { hz: 1200, amp: 0.2 }]);
  // Identical right channel => pure mono (+1 correlation)
  const monoAnalysis = analyzeAudioPcmForAutoTune(left, 44100, left);
  assert.ok(monoAnalysis.stereoCorrelation > 0.99);
  const monoTuned = computeAutoTuneForTrack(monoAnalysis, 'distrokid-universal');
  assert.ok(monoTuned.trackAudioEdit.stereoWidthPct > 105);

  // Inverted right channel => out-of-phase (-1 correlation)
  const invertedRight = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) invertedRight[i] = -left[i];
  const wideAnalysis = analyzeAudioPcmForAutoTune(left, 44100, invertedRight);
  assert.ok(wideAnalysis.stereoCorrelation < -0.9);
  const wideTuned = computeAutoTuneForTrack(wideAnalysis, 'distrokid-universal');
  assert.ok(wideTuned.trackAudioEdit.stereoWidthPct < 95);
});

test('computeAutoTuneForTrack outputs valid AudioMasterConfig patch and FFmpeg filter chain', () => {
  const dullTrack = synthTone([
    { hz: 85, amp: 0.3 },
    { hz: 320, amp: 0.25 },
    { hz: 1100, amp: 0.12 },
  ]);
  const analysis = analyzeAudioPcmForAutoTune(dullTrack, 44100);
  const res = computeAutoTuneForTrack(analysis, 'spotify-youtube-punch');

  assert.equal(res.audioMasterPatch.bypass, false);
  assert.equal(res.audioMasterPatch.normalizePeak, true);
  assert.equal(res.audioMasterPatch.loudnessTargetLufs, -13.5);
  assert.equal(res.audioMasterPatch.truePeakCeilingDb, -1.0);
  assert.ok((res.trackAudioEdit.trebleDb ?? 0) > 0, 'dull mix should get top-end sheen lift');
  assert.ok(res.adjustmentsSummary.length >= 2);

  // Verify FFmpeg audio filter chain compiles cleanly with loudnorm & highpass
  const track = makeTrack('t1', 'Dull Song');
  track.audioEdit = res.trackAudioEdit;
  const af = buildAlbumAudioFilterChain(track);
  assert.match(af, /highpass=f=\d+/);
  assert.match(af, /loudnorm=I=-13\.5:TP=-1\.0/);
});

test('harmonizeAlbumAutoTuneResults smoothly aligns all tracks in an album to cohesive tonal & loudness targets', () => {
  const t1 = makeTrack('t1', 'Warm Ballad');
  const t2 = makeTrack('t2', 'Bright Dance');

  const r1 = computeAutoTuneForTrack(
    analyzeAudioPcmForAutoTune(
      synthTone([{ hz: 80, amp: 0.35 }, { hz: 400, amp: 0.2 }]),
      44100
    ),
    'distrokid-universal'
  );
  const r2 = computeAutoTuneForTrack(
    analyzeAudioPcmForAutoTune(
      synthTone([{ hz: 1200, amp: 0.15 }, { hz: 7500, amp: 0.3 }]),
      44100
    ),
    'distrokid-universal'
  );

  const resultsByTrackId: Record<string, AutoTuneTrackResult> = { t1: r1, t2: r2 };
  const harmonized = harmonizeAlbumAutoTuneResults([t1, t2], resultsByTrackId, 'distrokid-universal');

  assert.equal(harmonized.tracks.length, 2);
  for (const t of harmonized.tracks) {
    assert.equal(t.audioEdit.normalize, true);
    assert.equal(t.audioEdit.loudnessLufs, -14.0);
    assert.equal(t.audioEdit.truePeakDbtp, -1.0);
    assert.equal(t.audioEdit.sampleRateHz, 44100);
    assert.equal(t.audioEdit.bitDepth, 24);
  }
  assert.ok(harmonized.avgScoreAfter >= 90);
});

test('analyzeAudioPcmForAutoTune handles empty/silent PCM gracefully without NaN', () => {
  const silent = new Float32Array(4096);
  const analysis = analyzeAudioPcmForAutoTune(silent, 44100);
  assert.equal(analysis.hasSignal, false);
  const tuned = computeAutoTuneForTrack(analysis, 'distrokid-universal');
  assert.equal(Number.isFinite(tuned.trackAudioEdit.bassDb), true);
  assert.equal(Number.isFinite(tuned.trackAudioEdit.loudnessLufs), true);
  assert.equal(tuned.trackAudioEdit.normalize, true);
});

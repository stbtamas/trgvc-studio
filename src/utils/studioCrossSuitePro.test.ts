import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_GENRE_MASTER_PRESETS,
  applyAudioGenrePreset,
  computeStreamingLoudnessTargets,
  createDemoStudioAudioWavBytes,
  PHOTO_SMART_RECIPES,
  PHOTO_SOCIAL_ASPECTS,
  computeAutoPhotoDevelopPatch,
  START_HUB_QUICK_WORKFLOWS,
} from './studioCrossSuitePro';
import { DEFAULT_AUDIO_MASTER } from './audioMaster';

test('AUDIO_GENRE_MASTER_PRESETS apply cleanly to AudioMasterConfig', () => {
  assert.equal(AUDIO_GENRE_MASTER_PRESETS.length, 8);
  const hiphop = applyAudioGenrePreset(DEFAULT_AUDIO_MASTER, 'hiphop-sub');
  assert.ok(hiphop.bassDb > 3);
  assert.equal(hiphop.compressor, 'club');
  assert.equal(hiphop.loudnessTargetLufs, -12);
  assert.equal(hiphop.bypass, false);

  const podcast = applyAudioGenrePreset(DEFAULT_AUDIO_MASTER, 'podcast-voice');
  assert.ok(podcast.bassDb < 0);
  assert.ok(podcast.midDb > 2);
  assert.equal(podcast.loudnessTargetLufs, -16);
});

test('computeStreamingLoudnessTargets estimates platform gain deltas accurately', () => {
  const clubMaster = applyAudioGenrePreset(DEFAULT_AUDIO_MASTER, 'edm-festival');
  const clubCheck = computeStreamingLoudnessTargets(clubMaster);
  assert.ok(clubCheck.estimatedLufs > -10);
  const spotify = clubCheck.platforms.find((p) => p.id === 'spotify');
  assert.ok(spotify);
  assert.equal(spotify.status, 'turned-down');
  assert.ok(spotify.deltaDb < -3);

  const gentleMaster = applyAudioGenrePreset(DEFAULT_AUDIO_MASTER, 'transparent');
  const gentleCheck = computeStreamingLoudnessTargets(gentleMaster);
  const yt = gentleCheck.platforms.find((p) => p.id === 'youtube');
  assert.ok(yt);
  assert.equal(yt.status, 'optimal');
});

test('createDemoStudioAudioWavBytes emits a valid RIFF WAVE stereo 16-bit PCM file', () => {
  const wav = createDemoStudioAudioWavBytes(2, 22050);
  assert.ok(wav.byteLength > 44);
  const header = String.fromCharCode(wav[0], wav[1], wav[2], wav[3]);
  const waveTag = String.fromCharCode(wav[8], wav[9], wav[10], wav[11]);
  assert.equal(header, 'RIFF');
  assert.equal(waveTag, 'WAVE');
  // 2s * 22050 samples * 2ch * 2 bytes + 44 header bytes
  assert.equal(wav.byteLength, 44 + 2 * 22050 * 4);
});

test('PHOTO_SMART_RECIPES, Auto Tone, and Start Hub Quick Workflows are complete and valid', () => {
  assert.equal(PHOTO_SMART_RECIPES.length, 8);
  assert.equal(PHOTO_SOCIAL_ASPECTS.length, 5);
  assert.equal(START_HUB_QUICK_WORKFLOWS.length, 4);

  const darkAuto = computeAutoPhotoDevelopPatch({
    meanLuma: 0.2,
    shadowClipPct: 10,
    highlightClipPct: 0,
  });
  assert.ok((darkAuto.exposureEv ?? 0) > 0.25);
  assert.ok((darkAuto.shadows ?? 0) >= 30);

  const brightAuto = computeAutoPhotoDevelopPatch({
    meanLuma: 0.8,
    shadowClipPct: 0,
    highlightClipPct: 12,
  });
  assert.ok((brightAuto.exposureEv ?? 0) < -0.25);
  assert.ok((brightAuto.highlights ?? 0) <= -25);
});

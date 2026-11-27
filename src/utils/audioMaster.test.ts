import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFfmpegAudioMasterFilter,
  computeFadeGainAtTime,
  DEFAULT_AUDIO_MASTER,
  hasActiveAudioMasterProcessing,
  isDefaultAudioMaster,
  normalizeAudioMaster,
  summarizeAudioMaster,
} from './audioMaster';

test('normalizeAudioMaster clamps EQ, gain, pan, and fades cleanly', () => {
  const normalized = normalizeAudioMaster(DEFAULT_AUDIO_MASTER, {
    volumeDb: 25,
    bassDb: -20,
    midDb: 3.45,
    trebleDb: 18,
    pan: -2,
    fadeInSec: 15,
    fadeOutSec: -4,
    compressor: 'broadcast',
    normalizePeak: true,
  });

  assert.equal(normalized.volumeDb, 12);
  assert.equal(normalized.bassDb, -12);
  assert.equal(normalized.midDb, 3.5);
  assert.equal(normalized.trebleDb, 12);
  assert.equal(normalized.pan, -1);
  assert.equal(normalized.fadeInSec, 10);
  assert.equal(normalized.fadeOutSec, 0);
  assert.equal(normalized.compressor, 'broadcast');
  assert.equal(normalized.normalizePeak, true);
  assert.equal(isDefaultAudioMaster(normalized), false);
});

test('buildFfmpegAudioMasterFilter returns null for flat/bypassed and builds complete chain when active', () => {
  assert.equal(buildFfmpegAudioMasterFilter(DEFAULT_AUDIO_MASTER, 20), null);

  const active = normalizeAudioMaster(DEFAULT_AUDIO_MASTER, {
    volumeDb: 2.5,
    bassDb: 4,
    midDb: -1.5,
    trebleDb: 2,
    pan: 0.4,
    compressor: 'club',
    normalizePeak: true,
    fadeInSec: 1.5,
    fadeOutSec: 2.0,
  });

  const filter = buildFfmpegAudioMasterFilter(active, 30);
  assert.ok(filter);
  assert.match(filter, /bass=g=4\.0/);
  assert.match(filter, /equalizer=f=1200/);
  assert.match(filter, /treble=g=2\.0/);
  assert.match(filter, /acompressor=/);
  assert.match(filter, /pan=stereo/);
  assert.match(filter, /volume=2\.5dB/);
  assert.match(filter, /loudnorm=/);
  assert.match(filter, /afade=t=in:st=0:d=1\.50/);
  assert.match(filter, /afade=t=out:st=28\.00:d=2\.00/);

  // Bypass disables processing cleanly
  const bypassed = { ...active, bypass: true };
  assert.equal(hasActiveAudioMasterProcessing(bypassed), false);
  assert.equal(buildFfmpegAudioMasterFilter(bypassed, 30), null);
  assert.equal(summarizeAudioMaster(bypassed), 'Bypassed');
});

test('computeFadeGainAtTime scales smoothly during fade-in and fade-out windows', () => {
  assert.ok(computeFadeGainAtTime(0, 0, 20, 2, 2) < 0.05);
  assert.equal(computeFadeGainAtTime(1, 0, 20, 2, 2), 0.5);
  assert.equal(computeFadeGainAtTime(10, 0, 20, 2, 2), 1);
  assert.equal(computeFadeGainAtTime(19, 0, 20, 2, 2), 0.5);
  assert.ok(computeFadeGainAtTime(20, 0, 20, 2, 2) < 0.05);
});

test('buildFfmpegAudioMasterFilter wires extended Pro Audio DSP controls into FFmpeg chain', () => {
  const pro = normalizeAudioMaster(DEFAULT_AUDIO_MASTER, {
    stereoWidthPct: 145,
    deEsserAmount: 0.5,
    tapeDrive: 0.4,
    loudnessTargetLufs: -16,
    truePeakCeilingDb: -1.5,
    monoSubHz: 120,
    noiseGateDb: -48,
    fadeInSec: 1.0,
    fadeCurve: 'qsin',
    channelMode: 'swap',
    phaseInvert: true,
    normalizePeak: true,
  });
  const filter = buildFfmpegAudioMasterFilter(pro, 40);
  assert.ok(filter);
  assert.match(filter, /agate=/);
  assert.match(filter, /equalizer=f=6800/);
  assert.match(filter, /asoftclip=/);
  assert.match(filter, /extrastereo=m=1\.45/);
  assert.match(filter, /pan=stereo\|c0=c1\|c1=c0/);
  assert.match(filter, /highpass=f=34/);
  assert.match(filter, /aeval=-val\(0\)\|-val\(1\)/);
  assert.match(filter, /loudnorm=I=-16:TP=-1\.5:LRA=11/);
  assert.match(filter, /afade=t=in:st=0:d=1\.00:curve=qsin/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAudioOnlyFfmpegArgs,
  buildMediaExportFilename,
  EXPORT_AUDIO_FORMATS,
  EXPORT_VIDEO_FORMATS,
  getAudioFormatSpec,
  getVideoFormatSpec,
  normalizeExportStreamMode,
} from './exportFormats';
import { DEFAULT_AUDIO_MASTER } from './audioMaster';

test('export format registries expose multiple video and audio formats cleanly', () => {
  assert.ok(EXPORT_VIDEO_FORMATS.length >= 4);
  assert.ok(EXPORT_AUDIO_FORMATS.length >= 5);
  assert.equal(getVideoFormatSpec('webm-vp9').extension, 'webm');
  assert.equal(getVideoFormatSpec('mov-studio').extension, 'mov');
  assert.equal(getVideoFormatSpec('unknown').id, 'mp4-hevc');
  assert.equal(getAudioFormatSpec('flac').extension, 'flac');
  assert.equal(getAudioFormatSpec('mp3-320').extension, 'mp3');
  assert.equal(normalizeExportStreamMode('video-only'), 'video-only');
  assert.equal(normalizeExportStreamMode('audio-only'), 'audio-only');
  assert.equal(normalizeExportStreamMode('invalid'), 'both');
});

test('buildMediaExportFilename builds clean filenames with optional suffix', () => {
  assert.equal(buildMediaExportFilename('Midnight Pulse!', 'flac'), 'midnight-pulse.flac');
  assert.equal(
    buildMediaExportFilename('Midnight Pulse!', 'mp4', 'video-only'),
    'midnight-pulse-video-only.mp4'
  );
});

test('buildAudioOnlyFfmpegArgs supports WAV, FLAC, MP3, M4A, OGG with trim and audio mastering', () => {
  const wavArgs = buildAudioOnlyFfmpegArgs({
    audioPath: '/tmp/in.wav',
    outputPath: '/tmp/out.wav',
    format: 'wav',
    clipStartSec: 5,
    clipDurationSec: 20,
    audioMaster: {
      ...DEFAULT_AUDIO_MASTER,
      bassDb: 3,
      fadeOutSec: 2,
    },
  });

  assert.ok(wavArgs.includes('-ss'));
  assert.ok(wavArgs.includes('5.000'));
  assert.ok(wavArgs.includes('-t'));
  assert.ok(wavArgs.includes('20.000'));
  assert.ok(wavArgs.includes('-vn'));
  assert.ok(wavArgs.includes('pcm_s24le'));
  assert.ok(wavArgs.includes('-af'));
  const afVal = wavArgs[wavArgs.indexOf('-af') + 1];
  assert.match(afVal, /bass=g=3\.0/);
  assert.match(afVal, /afade=t=out/);

  const mp3Args = buildAudioOnlyFfmpegArgs({
    audioPath: '/tmp/in.wav',
    outputPath: '/tmp/out.mp3',
    format: 'mp3-320',
  });
  assert.ok(mp3Args.includes('libmp3lame'));
  assert.ok(mp3Args.includes('320k'));
  assert.equal(mp3Args.includes('-af'), false);
});

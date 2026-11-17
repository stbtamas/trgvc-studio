import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseTranscriptionSampleRate,
  downsampleMonoPcm,
  encodeMonoWavBuffer,
  prepareAudioForTranscription,
  TRANSCRIBE_COMPACT_THRESHOLD_BYTES,
} from './audioTranscribePrep';

test('chooseTranscriptionSampleRate keeps 16kHz for normal tracks and lowers rate for long tracks', () => {
  assert.equal(chooseTranscriptionSampleRate(240, 48000), 16000);
  const longRate = chooseTranscriptionSampleRate(1200, 44100); // 20-minute track
  assert.ok(longRate < 16000 && longRate >= 4000);
});

test('downsampleMonoPcm and encodeMonoWavBuffer produce a valid 16-bit mono WAV header', () => {
  const input = new Float32Array(48000);
  for (let i = 0; i < input.length; i++) {
    input[i] = Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.5;
  }

  const downsampled = downsampleMonoPcm(input, 48000, 16000);
  assert.equal(downsampled.length, 16000);

  const wav = encodeMonoWavBuffer(downsampled, 16000);
  assert.equal(wav.byteLength, 44 + 16000 * 2);
  const view = new DataView(wav);
  const riff = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
  assert.equal(riff, 'RIFF');
  assert.equal(view.getUint16(22, true), 1); // mono
  assert.equal(view.getUint32(24, true), 16000); // sampleRate
});

test('prepareAudioForTranscription compacts oversized audio blobs when decoded PCM is available', () => {
  const smallBlob = new Blob([new Uint8Array(1024)], { type: 'audio/mpeg' });
  const unchanged = prepareAudioForTranscription(smallBlob, 'song.mp3', null);
  assert.equal(unchanged.compacted, false);
  assert.equal(unchanged.blob, smallBlob);

  // Simulate a 12 MB WAV upload for a 60s track -> shrinks to ~1.9 MB 16kHz mono WAV
  const bigBuffer = new Uint8Array(TRANSCRIBE_COMPACT_THRESHOLD_BYTES + 2 * 1024 * 1024);
  const bigBlob = new Blob([bigBuffer], { type: 'audio/wav' });
  const sampleRate = 48000;
  const duration = 60;
  const pcm = new Float32Array(sampleRate * duration);

  const compacted = prepareAudioForTranscription(bigBlob, 'master-mix.wav', {
    channelData: pcm,
    sampleRate,
    duration,
  });

  assert.equal(compacted.compacted, true);
  assert.equal(compacted.fileName, 'master-mix-transcribe.wav');
  assert.ok(compacted.blob.size < 2.2 * 1024 * 1024);
});

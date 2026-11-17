import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSpectrumFrameFromPcm } from './offlineAudioSpectrum';

test('computeSpectrumFrameFromPcm returns silence baseline for empty/silent PCM', () => {
  const sampleRate = 48000;
  const pcm = new Float32Array(sampleRate * 2);
  const freq = new Uint8Array(512);
  const timeDomain = new Uint8Array(512);

  computeSpectrumFrameFromPcm(pcm, sampleRate, 1.0, null, freq, timeDomain);

  assert.equal(freq.every((v) => v === 0), true);
  assert.equal(timeDomain.every((v) => v === 128), true);
});

test('computeSpectrumFrameFromPcm concentrates energy in the expected frequency bin for a sine tone', () => {
  const sampleRate = 48000;
  const targetHz = 750;
  const pcm = new Float32Array(sampleRate * 2);
  for (let i = 0; i < pcm.length; i++) {
    // ~ -35 dBFS amplitude so peak falls inside Web Audio's [-100 dB, -30 dB] window without clipping
    pcm[i] = 0.018 * Math.sin((2 * Math.PI * targetHz * i) / sampleRate);
  }

  const freq = new Uint8Array(512);
  const timeDomain = new Uint8Array(512);
  computeSpectrumFrameFromPcm(pcm, sampleRate, 1.0, null, freq, timeDomain, 0);

  // Bin spacing = 48000 / 1024 = 46.875 Hz -> 750 Hz is bin 16
  const expectedBin = Math.round((targetHz * 1024) / sampleRate);
  let peakBin = 0;
  for (let b = 1; b < freq.length; b++) {
    if (freq[b] > freq[peakBin]) peakBin = b;
  }

  assert.equal(peakBin, expectedBin);
  assert.ok(freq[peakBin] > 180, `expected strong peak magnitude, got ${freq[peakBin]}`);
  assert.equal(freq[100], 0);
});

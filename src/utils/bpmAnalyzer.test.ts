import test from 'node:test';
import assert from 'node:assert/strict';
import { clampBpm, estimateBpmFromPcm, estimateKeyFromPcm } from './bpmAnalyzer.ts';
import { createDemoWavBlob } from './demoAudio.ts';

function synthesizeBeatPcm(bpm: number, durationSec = 16, sampleRate = 22050): Float32Array {
  const numSamples = Math.floor(durationSec * sampleRate);
  const pcm = new Float32Array(numSamples);
  const beatDur = 60 / bpm;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatPos = t % beatDur;
    let sample = 0;
    if (beatPos < 0.18) {
      const env = Math.exp(-beatPos * 20);
      const freq = 50 + 95 * Math.exp(-beatPos * 30);
      sample = Math.sin(2 * Math.PI * freq * beatPos) * env * 0.85;
    }
    pcm[i] = sample;
  }
  return pcm;
}

function synthesizeChordPcm(
  frequenciesHz: number[],
  durationSec = 3,
  sampleRate = 22050
): Float32Array {
  const numSamples = Math.floor(durationSec * sampleRate);
  const pcm = new Float32Array(numSamples);
  const amp = 0.75 / Math.max(1, frequenciesHz.length);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sum = 0;
    for (const freq of frequenciesHz) {
      // Fundamental + subtle second harmonic to mirror real musical timbres
      sum += Math.sin(2 * Math.PI * freq * t) * 0.8 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.2;
    }
    pcm[i] = sum * amp;
  }
  return pcm;
}

test('clampBpm enforces bounds and handles invalid values safely', () => {
  assert.equal(clampBpm(20), 50);
  assert.equal(clampBpm(300), 210);
  assert.equal(clampBpm(127.6), 128);
  assert.equal(clampBpm(Number.NaN), 120);
});

test('estimateBpmFromPcm accurately detects 120 BPM and 140 BPM rhythms via spectral flux', () => {
  const pcm120 = synthesizeBeatPcm(120);
  const detected120 = estimateBpmFromPcm(pcm120, 22050);
  assert.ok(Math.abs(detected120 - 120) <= 2, `Expected ~120 BPM, got ${detected120}`);

  const pcm140 = synthesizeBeatPcm(140);
  const detected140 = estimateBpmFromPcm(pcm140, 22050);
  assert.ok(Math.abs(detected140 - 140) <= 2, `Expected ~140 BPM, got ${detected140}`);

  const pcm92 = synthesizeBeatPcm(92);
  const detected92 = estimateBpmFromPcm(pcm92, 22050);
  assert.ok(Math.abs(detected92 - 92) <= 2, `Expected ~92 BPM, got ${detected92}`);

  const pcm148 = synthesizeBeatPcm(148, 12, 48000);
  const detected148 = estimateBpmFromPcm(pcm148, 48000);
  assert.ok(Math.abs(detected148 - 148) <= 2, `Expected ~148 BPM, got ${detected148}`);
});

test('estimateBpmFromPcm returns default 120 BPM for silent or very short audio', () => {
  const silent = new Float32Array(22050 * 6);
  assert.equal(estimateBpmFromPcm(silent, 22050), 120);

  const short = new Float32Array(1000);
  assert.equal(estimateBpmFromPcm(short, 22050), 120);
});

test('estimateKeyFromPcm detects major and minor musical keys from dominant frequencies', () => {
  // C Major triad: C4 (261.63), E4 (329.63), G4 (392.00)
  const cMajorPcm = synthesizeChordPcm([261.63, 329.63, 392.0], 3, 22050);
  const cMajor = estimateKeyFromPcm(cMajorPcm, 22050);
  assert.ok(cMajor !== null, 'Expected C Major detection');
  assert.equal(cMajor.tonic, 'C');
  assert.equal(cMajor.mode, 'Major');
  assert.equal(cMajor.label, 'C Major');
  assert.ok(cMajor.confidence > 0.4, `Expected confidence > 0.4, got ${cMajor.confidence}`);

  // A Minor triad: A3 (220.00), C4 (261.63), E4 (329.63)
  const aMinorPcm = synthesizeChordPcm([220.0, 261.63, 329.63], 3, 44100);
  const aMinor = estimateKeyFromPcm(aMinorPcm, 44100);
  assert.ok(aMinor !== null, 'Expected A Minor detection');
  assert.equal(aMinor.tonic, 'A');
  assert.equal(aMinor.mode, 'Minor');
  assert.equal(aMinor.label, 'A Minor');

  // F# Minor triad: F#3 (185.00), A3 (220.00), C#4 (277.18)
  const fsMinorPcm = synthesizeChordPcm([185.0, 220.0, 277.18], 3, 48000);
  const fsMinor = estimateKeyFromPcm(fsMinorPcm, 48000);
  assert.ok(fsMinor !== null, 'Expected F# Minor detection');
  assert.equal(fsMinor.tonic, 'F#');
  assert.equal(fsMinor.mode, 'Minor');
  assert.equal(fsMinor.label, 'F# Minor');

  // G Major scale arpeggio: G3, A3, B3, C4, D4, E4, F#4, G4
  const gScale = [196.0, 220.0, 246.94, 261.63, 293.66, 329.63, 369.99, 392.0];
  const gPcm = new Float32Array(22050 * 4);
  for (let i = 0; i < gPcm.length; i++) {
    const step = Math.floor((i / gPcm.length) * gScale.length);
    const freq = gScale[Math.min(gScale.length - 1, step)];
    gPcm[i] = 0.5 * Math.sin((2 * Math.PI * freq * i) / 22050);
  }
  const gMajor = estimateKeyFromPcm(gPcm, 22050);
  assert.ok(gMajor !== null, 'Expected G Major detection');
  assert.equal(gMajor.label, 'G Major');
});

test('estimateKeyFromPcm returns null for silent, too-short, or broadband noise audio', () => {
  const silent = new Float32Array(22050 * 4);
  assert.equal(estimateKeyFromPcm(silent, 22050), null);

  const short = new Float32Array(4000);
  assert.equal(estimateKeyFromPcm(short, 22050), null);

  // Deterministic white noise has flat energy across all 12 pitch classes
  const noise = new Float32Array(22050 * 4);
  let seed = 42;
  for (let i = 0; i < noise.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    noise[i] = ((seed / 0xffffffff) * 2 - 1) * 0.4;
  }
  assert.equal(estimateKeyFromPcm(noise, 22050), null);
});

test('estimateKeyFromPcm detects the harmonic key of the TRGVC Am-F-C-G demo track', async () => {
  const blob = createDemoWavBlob(20, 22050);
  const buf = await blob.arrayBuffer();
  const int16 = new Int16Array(buf, 44);
  const floatPcm = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    floatPcm[i] = int16[i] / 32768;
  }

  const detected = estimateKeyFromPcm(floatPcm, 22050);
  assert.ok(detected !== null, 'Expected detected key for demo track');
  assert.ok(
    detected.label === 'A Minor' || detected.label === 'C Major',
    `Expected A Minor or C Major for Am-F-C-G progression, got ${detected.label}`
  );
  assert.ok(detected.confidence > 0.35, `Expected confidence > 0.35, got ${detected.confidence}`);
});

import type { LyricCue } from '../types';

export const DEMO_TRACK_META = {
  title: "When the Lights Don't Lie",
  artist: 'TRGVC',
  duration: 20,
};

const BPM_SEGMENT_PATTERN =
  /(?:\s*(?:[·•|\-–—/,])\s*)?(?:\(\s*\d+(?:\.\d+)?\s*bpm\s*\)|\[\s*\d+(?:\.\d+)?\s*bpm\s*\]|\b\d+(?:\.\d+)?\s*bpm\b)/gi;
const EDGE_SEPARATOR_PATTERN = /^[\s·•|\-–—/,]+|[\s·•|\-–—/,]+$/g;

/**
 * Strips BPM metadata (e.g. "· 120 BPM", "(128 bpm)", "120 BPM") from an artist label
 * so the stage 2-row overlay displays only the clean artist name.
 */
export function formatTrackArtistLabel(artistName: string): string {
  if (!artistName) return '';
  return artistName
    .replace(BPM_SEGMENT_PATTERN, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(EDGE_SEPARATOR_PATTERN, '')
    .trim();
}

export const DEMO_LYRICS: LyricCue[] = [
  { id: 'demo-1', startTime: 0.4, endTime: 3.8, text: 'Static clears across the midnight dial' },
  { id: 'demo-2', startTime: 4.0, endTime: 7.8, text: 'Every kickdrum shakes the studio glass' },
  { id: 'demo-3', startTime: 8.0, endTime: 11.8, text: 'Hold the frequency until the morning breaks' },
  { id: 'demo-4', startTime: 12.0, endTime: 15.8, text: 'Neon horizons rising in the bassline' },
  { id: 'demo-5', startTime: 16.0, endTime: 19.6, text: 'Fade out slow into the open signal' },
];

/**
 * Generates a deterministic 20-second, 120 BPM electronic groove as a valid RIFF/WAV Blob
 * with kick drums, snare/clap noise bursts, hi-hats, sub-bass, and chord arpeggio.
 * Ensures Web Audio AnalyserNode receives rich Bass, Mid, and Treble energy for visualizers.
 */
export function createDemoWavBlob(durationSec = 20, sampleRate = 22050): Blob {
  const numSamples = Math.floor(durationSec * sampleRate);
  const pcmData = new Int16Array(numSamples);

  const bpm = 120;
  const beatDur = 60 / bpm; // 0.5s per beat
  const sixteenthDur = beatDur / 4; // 0.125s

  // Chord progression (Am - F - C - G) in Hz
  const chords = [
    [220.0, 261.63, 329.63, 440.0],
    [174.61, 220.0, 261.63, 349.23],
    [130.81, 196.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 392.0],
  ];
  const bassNotes = [55.0, 43.65, 65.41, 49.0];

  // Deterministic PRNG for crisp hi-hat/snare noise
  let seed = 1337;
  const nextNoise = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatIndex = Math.floor(t / beatDur);
    const beatPos = t - beatIndex * beatDur;
    const barIndex = Math.floor(beatIndex / 4) % chords.length;
    const sixteenthIndex = Math.floor(t / sixteenthDur);
    const sixteenthPos = t - sixteenthIndex * sixteenthDur;

    // 1. Four-on-the-floor kick drum (exponential pitch drop 135Hz -> 44Hz)
    let kick = 0;
    if (beatPos < 0.24) {
      const env = Math.exp(-beatPos * 18);
      const freq = 44 + 92 * Math.exp(-beatPos * 32);
      kick = Math.sin(2 * Math.PI * freq * beatPos) * env * 0.72;
    }

    // 2. Backbeat snare on beats 2 & 4 (beatIndex % 2 === 1)
    let snare = 0;
    if (beatIndex % 2 === 1 && beatPos < 0.18) {
      const env = Math.exp(-beatPos * 26);
      snare = (nextNoise() * 0.65 + Math.sin(2 * Math.PI * 190 * beatPos) * 0.35) * env * 0.38;
    }

    // 3. Crisp 16th-note hi-hats on off-beats
    let hihat = 0;
    if (sixteenthIndex % 2 === 1 && sixteenthPos < 0.055) {
      const env = Math.exp(-sixteenthPos * 55);
      hihat = nextNoise() * env * 0.16;
    }

    // 4. Driving off-beat sub-bass
    const bassFreq = bassNotes[barIndex];
    const sidechain = Math.min(1, beatPos / 0.12);
    const bass =
      (Math.sin(2 * Math.PI * bassFreq * t) * 0.7 +
        Math.sin(2 * Math.PI * bassFreq * 2 * t) * 0.3) *
      sidechain *
      0.28;

    // 5. Rhythmic chord arp
    const chord = chords[barIndex];
    const arpFreq = chord[sixteenthIndex % chord.length];
    const arpEnv = Math.exp(-sixteenthPos * 12);
    const arp = Math.sin(2 * Math.PI * arpFreq * t) * arpEnv * 0.18;

    // Soft master fade-in/out & limiter
    const fadeIn = Math.min(1, t / 0.2);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 0.4));
    const mixed = Math.tanh((kick + snare + hihat + bass + arp) * 0.95) * fadeIn * fadeOut;

    pcmData[i] = Math.max(-32767, Math.min(32767, Math.round(mixed * 32000)));
  }

  // Encode 44-byte WAV header + PCM payload
  const byteLength = 44 + pcmData.byteLength;
  const buffer = new ArrayBuffer(byteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, byteLength - 8, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, pcmData.byteLength, true);

  const payload = new Int16Array(buffer, 44);
  payload.set(pcmData);

  return new Blob([buffer], { type: 'audio/wav' });
}

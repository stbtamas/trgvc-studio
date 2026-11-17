import type { DecodedAudioData } from './bpmAnalyzer';

export const TRANSCRIBE_COMPACT_THRESHOLD_BYTES = 10 * 1024 * 1024; // 10 MB
export const TRANSCRIBE_TARGET_MAX_BYTES = 12 * 1024 * 1024; // 12 MB safe inline budget

export function chooseTranscriptionSampleRate(
  durationSec: number,
  sourceSampleRate: number
): number {
  const safeDuration = Math.max(1, durationSec);
  const maxBytesForSamples = Math.max(64_000, TRANSCRIBE_TARGET_MAX_BYTES - 44);
  const maxSamples = Math.floor(maxBytesForSamples / 2);
  const maxRate = Math.floor(maxSamples / safeDuration);

  const candidates = [16000, 12000, 11025, 8000];
  for (const rate of candidates) {
    if (rate <= maxRate && rate <= sourceSampleRate) {
      return rate;
    }
  }
  return Math.max(4000, Math.min(sourceSampleRate, maxRate, 8000));
}

export function downsampleMonoPcm(
  samples: Float32Array,
  sourceRate: number,
  targetRate: number
): Float32Array {
  if (samples.length === 0 || sourceRate <= 0 || targetRate <= 0) {
    return new Float32Array(0);
  }
  if (targetRate >= sourceRate) {
    return samples;
  }

  const ratio = sourceRate / targetRate;
  const outLength = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) {
      sum += samples[j];
    }
    out[i] = sum / (end - start);
  }

  return out;
}

export function encodeMonoWavBuffer(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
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
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

export function prepareAudioForTranscription(
  audioBlob: Blob,
  fileName: string,
  decodedAudio: DecodedAudioData | null
): { blob: Blob; fileName: string; compacted: boolean } {
  if (audioBlob.size <= TRANSCRIBE_COMPACT_THRESHOLD_BYTES || !decodedAudio) {
    return { blob: audioBlob, fileName, compacted: false };
  }

  const targetRate = chooseTranscriptionSampleRate(
    decodedAudio.duration || decodedAudio.channelData.length / Math.max(1, decodedAudio.sampleRate),
    decodedAudio.sampleRate
  );
  const downsampled = downsampleMonoPcm(
    decodedAudio.channelData,
    decodedAudio.sampleRate,
    targetRate
  );
  const wavBuffer = encodeMonoWavBuffer(downsampled, targetRate);
  const compactBlob = new Blob([wavBuffer], { type: 'audio/wav' });

  if (compactBlob.size >= audioBlob.size) {
    return { blob: audioBlob, fileName, compacted: false };
  }

  const baseName = fileName.replace(/\.[^/.]+$/, '') || 'audio';
  return {
    blob: compactBlob,
    fileName: `${baseName}-transcribe.wav`,
    compacted: true,
  };
}

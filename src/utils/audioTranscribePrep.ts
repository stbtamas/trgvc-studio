import type { LyricCue } from '../types';
import { slicePcmForTrimRange, type ResolvedAudioTrim } from './audioTrim';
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

export interface PreparedTranscriptionAudio {
  blob: Blob;
  fileName: string;
  compacted: boolean;
  trimmed: boolean;
  durationSec: number;
  offsetSec: number;
}

export function prepareAudioForTranscription(
  audioBlob: Blob,
  fileName: string,
  decodedAudio: DecodedAudioData | null,
  trim?: ResolvedAudioTrim | null
): PreparedTranscriptionAudio {
  const baseName = fileName.replace(/\.[^/.]+$/, '') || 'audio';

  if (trim?.isTrimmed && decodedAudio && decodedAudio.channelData.length > 0) {
    const slicedPcm = slicePcmForTrimRange(
      decodedAudio.channelData,
      decodedAudio.sampleRate,
      trim
    );
    const clipDuration = Math.max(
      0.5,
      trim.trimmedDuration || slicedPcm.length / Math.max(1, decodedAudio.sampleRate)
    );
    const targetRate = chooseTranscriptionSampleRate(clipDuration, decodedAudio.sampleRate);
    const downsampled = downsampleMonoPcm(slicedPcm, decodedAudio.sampleRate, targetRate);
    const wavBuffer = encodeMonoWavBuffer(downsampled, targetRate);
    const trimmedBlob = new Blob([wavBuffer], { type: 'audio/wav' });

    return {
      blob: trimmedBlob,
      fileName: `${baseName}-trimmed-transcribe.wav`,
      compacted: true,
      trimmed: true,
      durationSec: clipDuration,
      offsetSec: trim.startSec,
    };
  }

  const fullDuration =
    decodedAudio?.duration ||
    (decodedAudio
      ? decodedAudio.channelData.length / Math.max(1, decodedAudio.sampleRate)
      : 0);

  if (audioBlob.size <= TRANSCRIBE_COMPACT_THRESHOLD_BYTES || !decodedAudio) {
    return {
      blob: audioBlob,
      fileName,
      compacted: false,
      trimmed: false,
      durationSec: fullDuration,
      offsetSec: 0,
    };
  }

  const targetRate = chooseTranscriptionSampleRate(fullDuration || 60, decodedAudio.sampleRate);
  const downsampled = downsampleMonoPcm(
    decodedAudio.channelData,
    decodedAudio.sampleRate,
    targetRate
  );
  const wavBuffer = encodeMonoWavBuffer(downsampled, targetRate);
  const compactBlob = new Blob([wavBuffer], { type: 'audio/wav' });

  if (compactBlob.size >= audioBlob.size) {
    return {
      blob: audioBlob,
      fileName,
      compacted: false,
      trimmed: false,
      durationSec: fullDuration,
      offsetSec: 0,
    };
  }

  return {
    blob: compactBlob,
    fileName: `${baseName}-transcribe.wav`,
    compacted: true,
    trimmed: false,
    durationSec: fullDuration,
    offsetSec: 0,
  };
}

export function alignTranscribedLyricsToTrim(
  cues: LyricCue[],
  trim?: ResolvedAudioTrim | null
): LyricCue[] {
  if (!trim?.isTrimmed) return cues;

  const offset = Math.max(0, trim.startSec);
  const maxEnd = Math.max(offset + 0.1, trim.endSec);

  return cues
    .map((cue, idx) => {
      const startTime = Number(Math.min(maxEnd, Math.max(offset, cue.startTime + offset)).toFixed(2));
      const endTime = Number(
        Math.min(maxEnd, Math.max(startTime + 0.2, cue.endTime + offset)).toFixed(2)
      );
      return {
        ...cue,
        id: cue.id || `cue-trim-${idx + 1}`,
        startTime,
        endTime,
      };
    })
    .filter((cue) => cue.text.trim().length > 0 && cue.endTime > cue.startTime);
}

/**
 * Formats transcription error responses for display in the studio UI.
 * Guarantees that even if an older local server or upstream proxy returns raw
 * Google RPC JSON (e.g. `API_KEY_INVALID`), the user sees a clear, actionable
 * message instead of an opaque JSON blob.
 */
export function formatClientTranscriptionError(rawError: string | undefined | null): string {
  const trimmed = (rawError ?? '').trim();
  if (!trimmed) return 'Failed to transcribe lyrics from audio.';

  const upper = trimmed.toUpperCase();
  const looksLikeRawGoogleJson =
    trimmed.includes('"error"') && (trimmed.startsWith('{') || trimmed.includes('googleapis.com'));

  if (
    looksLikeRawGoogleJson &&
    (upper.includes('API_KEY_INVALID') || upper.includes('API KEY NOT VALID'))
  ) {
    return 'Google rejected the Gemini API key (API_KEY_INVALID). On Windows desktop, reinstall the latest VEXORA Studio by TRGVC setup.exe (which removes older background servers) and open Start Menu > VEXORA Studio by TRGVC > Configure Gemini API Key to verify your key with "Test Key". In Google AI Studio, verify GEMINI_API_KEY under Settings > Secrets.';
  }

  if (looksLikeRawGoogleJson) {
    const jsonStart = trimmed.indexOf('{');
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
        error?: { message?: string; status?: string };
      };
      if (parsed.error?.message) {
        return parsed.error.status
          ? `Gemini API error (${parsed.error.status}): ${parsed.error.message}`
          : `Gemini API error: ${parsed.error.message}`;
      }
    } catch {
      // Fall through to original message
    }
  }

  return trimmed;
}


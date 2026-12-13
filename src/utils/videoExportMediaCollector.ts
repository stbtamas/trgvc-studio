/**
 * Shared timeline media & audio attachment helpers for Video Editor exports.
 *
 * Used by BOTH direct Video Editor export (`VideoEditorModal`) and Unified
 * Export Studio (`VideoSequenceExportView` — single export & batch queue) so
 * every added audio clip (A2/A3+), video-on-audio-lane clip, demo synth bed,
 * and picture overlay (P1+/V2/V3) attaches reliably with zero silent drops.
 */

import type { AudioTrackClip, BrollOverlayClip } from './videoTimelinePro';
import type {
  VideoEditorExportAssetRef,
  VideoEditorExportAudioAssetRef,
  VideoEditorExportPictureAssetRef,
} from './videoEditorExportBridge';

export interface SerializedExportAudioClip {
  id: string;
  trackId: string;
  audioFileIndex: number;
  /** Optional index into `resolvedSources` when a zero-copy video asset was dropped onto an audio lane */
  sourceVideoIndex?: number;
  startSec: number;
  sourceOffsetSec: number;
  durationSec: number;
  volumePct: number;
  fadeInSec: number;
  fadeOutSec: number;
  muted: boolean;
}

export interface SerializedExportBrollClip extends BrollOverlayClip {
  /** Zero-based index into uploaded `overlayImages` FormData field when `mediaKind === 'picture'` */
  imageFileIndex?: number;
}

/**
 * Generates a clean, real 48 kHz stereo 16-bit PCM WAV ambient pad for demo
 * audio clips (`sourceKind === 'demo'` without an uploaded file) so even demo
 * timeline audio tracks export with real audible sound.
 */
export function synthesizeDemoAmbientWavBlob(durationSec: number): Blob {
  const safeDur = Math.max(0.5, Math.min(60, Number.isFinite(durationSec) ? durationSec : 8));
  const sampleRate = 48000;
  const numChannels = 2;
  const numSamples = Math.floor(safeDur * sampleRate);
  const dataSize = numSamples * numChannels * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  // Warm Cmaj9 ambient pad (C3, G3, B3, D4, E4) with gentle stereo shimmer
  const freqsL = [130.81, 196.0, 246.94, 293.66];
  const freqsR = [130.81, 196.4, 246.94, 329.63];
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.25), Math.floor(numSamples * 0.2));

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    let env = 1;
    if (i < fadeSamples) env = i / Math.max(1, fadeSamples);
    else if (i > numSamples - fadeSamples) env = (numSamples - i) / Math.max(1, fadeSamples);

    const lfo = 0.85 + 0.15 * Math.sin(2 * Math.PI * 0.35 * t);
    let sampleL = 0;
    let sampleR = 0;
    for (let k = 0; k < freqsL.length; k += 1) {
      sampleL += Math.sin(2 * Math.PI * freqsL[k] * t) / freqsL.length;
      sampleR += Math.sin(2 * Math.PI * freqsR[k] * t) / freqsR.length;
    }
    const gain = 0.32 * env * lfo;
    const pcmL = Math.max(-32767, Math.min(32767, Math.round(sampleL * gain * 32767)));
    const pcmR = Math.max(-32767, Math.min(32767, Math.round(sampleR * gain * 32767)));
    view.setInt16(offset, pcmL, true);
    view.setInt16(offset + 2, pcmR, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

async function tryFetchBlobFromUrl(url: string | undefined): Promise<Blob | null> {
  if (!url || typeof fetch !== 'function') return null;
  if (!url.startsWith('blob:') && !url.startsWith('data:')) return null;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

/**
 * Resolves and attaches ALL timeline extra audio clips (`A2`, `A3`, `A4+`) onto `FormData`
 * using a multi-stage fallback chain so added audio is NEVER silently dropped:
 *  1. Match by `audioAssetId` in `audioAssets`
 *  2. Match by `name` in `audioAssets`
 *  3. Match `studioAudioBlob` when `sourceKind === 'studio'`
 *  4. Match in video `videoAssets` (e.g. video dragged from Media Bin onto an audio lane)
 *  5. Fetch live `blob:` / `data:` URL from `clip.audioUrl`
 *  6. Synthesize real WAV pad if `clip.sourceKind === 'demo'`
 */
export async function attachTimelineAudioClipsToFormData(params: {
  formData: FormData;
  audioClips: readonly AudioTrackClip[];
  audioAssets?: readonly VideoEditorExportAudioAssetRef[];
  videoAssets?: readonly VideoEditorExportAssetRef[];
  studioAudioBlob?: Blob | null;
}): Promise<{
  serializedAudioClips: SerializedExportAudioClip[];
  attachedFileCount: number;
  skippedCount: number;
}> {
  const { formData, audioClips, audioAssets = [], videoAssets = [], studioAudioBlob = null } = params;
  const serializedAudioClips: SerializedExportAudioClip[] = [];
  if (!audioClips || audioClips.length === 0) {
    return { serializedAudioClips, attachedFileCount: 0, skippedCount: 0 };
  }

  const audioAssetById = new Map(audioAssets.map((a) => [a.id, a]));
  const uploadedKeyToIndex = new Map<string, number>();
  let nextExtraAudioIndex = 0;
  let skippedCount = 0;

  for (const clip of audioClips) {
    let key: string | null = null;
    let payload: Blob | null = null;
    let uploadName = clip.name || 'audio-track.wav';
    let sourceVideoIndex: number | undefined;

    // 1. Exact ID match in audioAssets
    if (clip.audioAssetId && audioAssetById.has(clip.audioAssetId)) {
      const matched = audioAssetById.get(clip.audioAssetId)!;
      if (matched.file) {
        key = `asset:${matched.id}`;
        payload = matched.file;
        uploadName = matched.file.name || matched.name || uploadName;
      } else if (matched.previewUrl) {
        const fetched = await tryFetchBlobFromUrl(matched.previewUrl);
        if (fetched) {
          key = `asset-url:${matched.id}`;
          payload = fetched;
          uploadName = matched.name || uploadName;
        }
      }
    }

    // 2. Name match in audioAssets
    if (!payload) {
      const byName = audioAssets.find((a) => a.name === clip.name && (a.file || a.previewUrl));
      if (byName?.file) {
        key = `asset-name:${byName.id}`;
        payload = byName.file;
        uploadName = byName.file.name || byName.name || uploadName;
      } else if (byName?.previewUrl) {
        const fetched = await tryFetchBlobFromUrl(byName.previewUrl);
        if (fetched) {
          key = `asset-name-url:${byName.id}`;
          payload = fetched;
          uploadName = byName.name || uploadName;
        }
      }
    }

    // 3. Studio master track audio clip
    if (!payload && clip.sourceKind === 'studio' && studioAudioBlob) {
      key = 'studio:master';
      payload = studioAudioBlob;
      uploadName = 'studio-track.wav';
    }

    // 4. Video dragged onto an audio lane (resolve via videoAssets zero-copy index or File)
    if (!payload && videoAssets.length > 0) {
      const vidIdx = videoAssets.findIndex((va, idx) => {
        const expectedBinId = `vid-up-${idx}`;
        return (
          clip.audioAssetId === expectedBinId ||
          va.name === clip.name ||
          (va.file && va.file.name === clip.name)
        );
      });
      if (vidIdx >= 0) {
        const matchedVideo = videoAssets[vidIdx];
        if (matchedVideo.serverMediaId || matchedVideo.file) {
          sourceVideoIndex = vidIdx;
        }
      }
    }

    // 5. Direct blob:/data: URL stored on the clip itself
    if (!payload && sourceVideoIndex === undefined && clip.audioUrl) {
      const fetched = await tryFetchBlobFromUrl(clip.audioUrl);
      if (fetched) {
        key = `clip-url:${clip.audioUrl}`;
        payload = fetched;
      }
    }

    // 6. Demo ambient audio track -> synthesize real stereo WAV so it exports audibly
    if (!payload && sourceVideoIndex === undefined && clip.sourceKind === 'demo') {
      const dur = Math.max(1, clip.sourceDurationSec ?? clip.durationSec ?? 8);
      key = `demo-wav:${dur.toFixed(1)}`;
      payload = synthesizeDemoAmbientWavBlob(dur);
      uploadName = `${(clip.name || 'ambient-bed').replace(/\.[^.]+$/, '')}.wav`;
    }

    if (sourceVideoIndex !== undefined && !payload) {
      serializedAudioClips.push({
        id: clip.id,
        trackId: clip.trackId,
        audioFileIndex: -1,
        sourceVideoIndex,
        startSec: clip.startSec,
        sourceOffsetSec: clip.sourceOffsetSec ?? 0,
        durationSec: clip.durationSec,
        volumePct: clip.volumePct,
        fadeInSec: clip.fadeInSec ?? 0,
        fadeOutSec: clip.fadeOutSec ?? 0,
        muted: Boolean(clip.muted),
      });
      continue;
    }

    if (!key || !payload) {
      skippedCount += 1;
      continue;
    }

    let audioFileIndex = uploadedKeyToIndex.get(key);
    if (audioFileIndex === undefined) {
      audioFileIndex = nextExtraAudioIndex++;
      uploadedKeyToIndex.set(key, audioFileIndex);
      const safeName = /\.[a-z0-9]{2,5}$/i.test(uploadName) ? uploadName : `${uploadName}.wav`;
      formData.append('extraAudio', payload, safeName);
    }

    serializedAudioClips.push({
      id: clip.id,
      trackId: clip.trackId,
      audioFileIndex,
      startSec: clip.startSec,
      sourceOffsetSec: clip.sourceOffsetSec ?? 0,
      durationSec: clip.durationSec,
      volumePct: clip.volumePct,
      fadeInSec: clip.fadeInSec ?? 0,
      fadeOutSec: clip.fadeOutSec ?? 0,
      muted: Boolean(clip.muted),
    });
  }

  return {
    serializedAudioClips,
    attachedFileCount: nextExtraAudioIndex,
    skippedCount,
  };
}

/**
 * Resolves and attaches uploaded picture overlay files (`P1+`, `V2`, `V3` `mediaKind === 'picture'`)
 * onto `FormData` under field `'overlayImages'`, returning serialized `brollClips` annotated
 * with `imageFileIndex` so FFmpeg composites pictures cleanly in exact Z-order.
 */
export async function attachPictureOverlaysToFormData(params: {
  formData: FormData;
  brollClips: readonly BrollOverlayClip[];
  pictureAssets?: readonly VideoEditorExportPictureAssetRef[];
}): Promise<{
  serializedBrollClips: SerializedExportBrollClip[];
  attachedImageCount: number;
}> {
  const { formData, brollClips, pictureAssets = [] } = params;
  if (!brollClips || brollClips.length === 0) {
    return { serializedBrollClips: [], attachedImageCount: 0 };
  }

  const uploadedKeyToIndex = new Map<string, number>();
  let nextImageIndex = 0;
  const serializedBrollClips: SerializedExportBrollClip[] = [];

  for (const clip of brollClips) {
    if (clip.mediaKind !== 'picture' || clip.sourceKind !== 'upload') {
      serializedBrollClips.push({ ...clip });
      continue;
    }

    let key: string | null = null;
    let payload: Blob | null = null;
    let uploadName = clip.name || 'overlay-image.png';

    const matchedPic =
      pictureAssets.find((p) => p.previewUrl && clip.imageUrl && p.previewUrl === clip.imageUrl) ??
      pictureAssets.find((p) => p.name === clip.name);

    if (matchedPic?.file) {
      key = `pic-file:${matchedPic.id}`;
      payload = matchedPic.file;
      uploadName = matchedPic.file.name || matchedPic.name || uploadName;
    } else if (clip.imageUrl) {
      const fetched = await tryFetchBlobFromUrl(clip.imageUrl);
      if (fetched) {
        key = `pic-url:${clip.imageUrl}`;
        payload = fetched;
      }
    } else if (matchedPic?.previewUrl) {
      const fetched = await tryFetchBlobFromUrl(matchedPic.previewUrl);
      if (fetched) {
        key = `pic-asset-url:${matchedPic.id}`;
        payload = fetched;
        uploadName = matchedPic.name || uploadName;
      }
    }

    if (!key || !payload) {
      serializedBrollClips.push({ ...clip });
      continue;
    }

    let imageFileIndex = uploadedKeyToIndex.get(key);
    if (imageFileIndex === undefined) {
      imageFileIndex = nextImageIndex++;
      uploadedKeyToIndex.set(key, imageFileIndex);
      const safeName = /\.(png|jpe?g|webp|gif|bmp)$/i.test(uploadName)
        ? uploadName
        : `${uploadName}.png`;
      formData.append('overlayImages', payload, safeName);
    }

    serializedBrollClips.push({
      ...clip,
      imageFileIndex,
    });
  }

  return {
    serializedBrollClips,
    attachedImageCount: nextImageIndex,
  };
}

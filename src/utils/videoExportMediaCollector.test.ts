import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attachPictureOverlaysToFormData,
  attachTimelineAudioClipsToFormData,
  synthesizeDemoAmbientWavBlob,
} from './videoExportMediaCollector';
import type { AudioTrackClip, BrollOverlayClip } from './videoTimelinePro';

test('synthesizeDemoAmbientWavBlob produces a valid 48kHz stereo RIFF WAVE payload', async () => {
  const blob = synthesizeDemoAmbientWavBlob(1.0);
  assert.equal(blob.type, 'audio/wav');
  const buf = new Uint8Array(await blob.arrayBuffer());
  assert.equal(String.fromCharCode(...buf.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...buf.slice(8, 12)), 'WAVE');
  // 1s * 48000 samples * 2ch * 2bytes + 44 header = 192044 bytes
  assert.equal(buf.byteLength, 192044);
});

test('attachTimelineAudioClipsToFormData resolves uploaded audio by ID, name, studio blob, video-on-audio lane, and demo WAV', async () => {
  const fd = new FormData();
  const fakeMp3 = new File([new Uint8Array([1, 2, 3, 4])], 'beat.mp3', { type: 'audio/mpeg' });
  const fakeStudio = new Blob([new Uint8Array([5, 6, 7, 8])], { type: 'audio/wav' });
  const fakeVid = new File([new Uint8Array([9, 10, 11, 12])], 'concert.mp4', { type: 'video/mp4' });

  const clips: AudioTrackClip[] = [
    // Piece 1 & Piece 2 (split from same uploaded audio file)
    {
      id: 'a-1',
      trackId: 'a2',
      name: 'beat.mp3',
      sourceKind: 'upload',
      audioAssetId: 'aud-1',
      startSec: 0,
      durationSec: 3,
      sourceOffsetSec: 0,
      volumePct: 100,
      muted: false,
      colorTag: '#10b981',
    },
    {
      id: 'a-2',
      trackId: 'a2',
      name: 'beat.mp3',
      sourceKind: 'upload',
      audioAssetId: 'missing-id-fallback-by-name',
      startSec: 4,
      durationSec: 2,
      sourceOffsetSec: 6,
      volumePct: 85,
      muted: false,
      colorTag: '#10b981',
    },
    // Studio track clip
    {
      id: 'a-3',
      trackId: 'a3',
      name: 'Studio Master',
      sourceKind: 'studio',
      startSec: 1,
      durationSec: 4,
      sourceOffsetSec: 0,
      volumePct: 90,
      muted: false,
      colorTag: '#38bdf8',
    },
    // Video dragged onto audio lane
    {
      id: 'a-4',
      trackId: 'a3',
      name: 'concert.mp4',
      sourceKind: 'upload',
      audioAssetId: 'vid-up-0',
      startSec: 0,
      durationSec: 5,
      sourceOffsetSec: 0,
      volumePct: 100,
      muted: false,
      colorTag: '#10b981',
    },
    // Demo synth clip
    {
      id: 'a-5',
      trackId: 'a2',
      name: 'Ambient Synth Bed.wav',
      sourceKind: 'demo',
      startSec: 0,
      durationSec: 2,
      sourceOffsetSec: 0,
      volumePct: 70,
      muted: false,
      colorTag: '#10b981',
    },
  ];

  const res = await attachTimelineAudioClipsToFormData({
    formData: fd,
    audioClips: clips,
    audioAssets: [{ id: 'aud-1', name: 'beat.mp3', file: fakeMp3, durationSec: 12 }],
    videoAssets: [
      {
        fileIndex: 0,
        name: 'concert.mp4',
        file: fakeVid,
        serverMediaId: null,
        localFilePath: null,
        sizeBytes: 4,
        width: 1920,
        height: 1080,
        codecLabel: 'MP4',
      },
    ],
    studioAudioBlob: fakeStudio,
  });

  assert.equal(res.skippedCount, 0);
  assert.equal(res.serializedAudioClips.length, 5);
  assert.equal(res.serializedAudioClips[3].sourceVideoIndex, 0);
  assert.equal(res.serializedAudioClips[3].audioFileIndex, -1);
  assert.ok(res.attachedFileCount >= 3);
  assert.equal(fd.getAll('extraAudio').length, res.attachedFileCount);
});

test('attachPictureOverlaysToFormData attaches picture files and stamps imageFileIndex onto brollClips', async () => {
  const fd = new FormData();
  const fakePng = new File([new Uint8Array([137, 80, 78, 71])], 'badge.png', { type: 'image/png' });
  const brollClips: BrollOverlayClip[] = [
    {
      id: 'ov-vid',
      trackId: 'v2',
      mediaKind: 'video',
      name: 'broll.mp4',
      sourceKind: 'upload',
      fileIndex: 1,
      startSec: 0,
      durationSec: 4,
      layout: 'pip-br',
      opacityPct: 100,
      scalePct: 35,
      colorTag: '#a855f7',
    },
    {
      id: 'ov-pic',
      trackId: 'p1',
      mediaKind: 'picture',
      name: 'badge.png',
      sourceKind: 'upload',
      fileIndex: 0,
      imageUrl: 'blob:pic-1',
      startSec: 1,
      durationSec: 3,
      layout: 'pip-tr',
      opacityPct: 90,
      scalePct: 25,
      colorTag: '#8b5cf6',
    },
  ];

  const res = await attachPictureOverlaysToFormData({
    formData: fd,
    brollClips,
    pictureAssets: [{ id: 'p-1', name: 'badge.png', file: fakePng, previewUrl: 'blob:pic-1' }],
  });

  assert.equal(res.attachedImageCount, 1);
  assert.equal(res.serializedBrollClips[0].imageFileIndex, undefined);
  assert.equal(res.serializedBrollClips[1].imageFileIndex, 0);
  assert.equal(fd.getAll('overlayImages').length, 1);
});

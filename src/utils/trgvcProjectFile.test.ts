import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findMissingProjectMedia,
  matchRelinkedFilesToMissingMedia,
  parseTrgvcProject,
  serializeTrgvcProject,
  shouldAutoBuildGpuProxy,
} from './trgvcProjectFile';
import {
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TITLE_OVERLAY,
  DEFAULT_VIDEO_TRANSFORM,
} from './videoEditorPro200';
import {
  DEFAULT_VIDEO_AUDIO_MIXER,
  DEFAULT_VIDEO_CHROMA_KEY,
  DEFAULT_VIDEO_FRAME_MASK,
  DEFAULT_VIDEO_MOTION_KEYFRAMES,
} from './videoProTools';

test('serializeTrgvcProject and parseTrgvcProject round-trip full NLE project state cleanly', () => {
  const json = serializeTrgvcProject({
    sequenceName: 'Music Video Cut 01',
    clips: [
      {
        id: 'clip-1',
        name: 'intro_4k.mov',
        sourceKind: 'upload',
        fileIndex: 0,
        sourceDurationSec: 12,
        trimStartSec: 1,
        trimEndSec: 10,
        speed: 1,
        reversed: false,
        muted: false,
        volumePct: 100,
        fadeInSec: 0.4,
        fadeOutSec: 0.5,
        transitionInId: 'tr-cut',
        transitionOutId: 'tr-wave',
        transitionDurationSec: 0.9,
        vfxId: 'vfx-none',
        vfxIds: [],
        colorTag: '#38bdf8',
      },
    ],
    mediaManifest: [
      {
        fileIndex: 0,
        name: 'intro_4k.mov',
        sizeBytes: 340_000_000,
        durationSec: 12,
        width: 3840,
        height: 2160,
        fps: 60,
        codecLabel: 'HEVC / H.265',
        localFilePath: 'D:\\Footage\\intro_4k.mov',
      },
    ],
    tracks: [],
    brollClips: [],
    audioClips: [],
    markers: [],
    grade: { ...DEFAULT_VIDEO_COLOR_GRADE },
    transform: { ...DEFAULT_VIDEO_TRANSFORM },
    titleOverlay: { ...DEFAULT_VIDEO_TITLE_OVERLAY },
    motionKeyframes: { ...DEFAULT_VIDEO_MOTION_KEYFRAMES },
    chromaKey: { ...DEFAULT_VIDEO_CHROMA_KEY },
    frameMask: { ...DEFAULT_VIDEO_FRAME_MASK },
    audioMixer: { ...DEFAULT_VIDEO_AUDIO_MIXER },
    exportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS },
  });

  const parsed = parseTrgvcProject(json);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.document.sequenceName, 'Music Video Cut 01');
  assert.equal(parsed.document.clips.length, 1);
  assert.equal(parsed.document.mediaManifest[0].localFilePath, 'D:\\Footage\\intro_4k.mov');

  const missing = findMissingProjectMedia(parsed.document, new Set());
  assert.equal(missing.length, 1);
  assert.equal(missing[0].referencedClipCount, 1);

  const matches = matchRelinkedFilesToMissingMedia(missing, [
    { name: 'unrelated.mp4', size: 1234 },
    { name: 'INTRO_4K.MOV', size: 340_000_000 },
  ]);
  assert.equal(matches.size, 1);
  assert.equal(matches.get(0)?.name, 'INTRO_4K.MOV');
});

test('shouldAutoBuildGpuProxy triggers only when enabled for 4K, large, or cinema-codec footage', () => {
  assert.equal(
    shouldAutoBuildGpuProxy(
      { sizeBytes: 500_000_000, width: 3840, height: 2160, codecLabel: 'ProRes 422' },
      false
    ).shouldBuild,
    false
  );
  assert.equal(
    shouldAutoBuildGpuProxy(
      { sizeBytes: 25_000_000, width: 3840, height: 2160, codecLabel: 'H.264' },
      true
    ).shouldBuild,
    true
  );
  assert.equal(
    shouldAutoBuildGpuProxy(
      { sizeBytes: 15_000_000, width: 1920, height: 1080, codecLabel: 'HEVC / H.265' },
      true
    ).shouldBuild,
    true
  );
  assert.equal(
    shouldAutoBuildGpuProxy(
      { sizeBytes: 12_000_000, width: 1280, height: 720, codecLabel: 'H.264 / AVC' },
      true
    ).shouldBuild,
    false
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapExportModalFormatToVideoEditorFormat,
  mapVideoEditorDimensionsToResolutionId,
  resolveVideoEditorDimensionsForTier,
  summarizeVideoSequenceForExportModal,
  type VideoEditorExportJob,
} from './videoEditorExportBridge';
import {
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TRANSFORM,
} from './videoEditorPro200';
import { DEFAULT_TIMELINE_TRACKS } from './videoTimelinePro';

test('summarizeVideoSequenceForExportModal accurately counts clips, transitions, server-ready assets, and tracks', () => {
  const c1 = createVideoClip({
    id: 'clip-1',
    name: 'Intro.mp4',
    sourceKind: 'upload',
    fileIndex: 0,
    durationSec: 12,
  });
  const c2 = {
    ...createVideoClip({
      id: 'clip-2',
      name: 'Main.mp4',
      sourceKind: 'upload',
      fileIndex: 1,
      durationSec: 18,
    }),
    transitionInId: 'tr-wave',
    transitionDurationSec: 1.0,
  };

  const job: VideoEditorExportJob = {
    id: 'job-1',
    sequenceName: 'Premiere Master Cut',
    clips: [c1, c2],
    assets: [
      {
        fileIndex: 0,
        name: 'Intro.mp4',
        file: null,
        serverMediaId: 'media-uuid-1',
        localFilePath: null,
        sizeBytes: 25 * 1024 ** 3,
        width: 3840,
        height: 2160,
        codecLabel: 'HEVC',
      },
      {
        fileIndex: 1,
        name: 'Main.mp4',
        file: null,
        serverMediaId: 'media-uuid-2',
        localFilePath: null,
        sizeBytes: 25 * 1024 ** 3,
        width: 3840,
        height: 2160,
        codecLabel: 'HEVC',
      },
    ],
    grade: DEFAULT_VIDEO_COLOR_GRADE,
    transform: DEFAULT_VIDEO_TRANSFORM,
    exportOptions: DEFAULT_VIDEO_EXPORT_OPTIONS,
    tracks: DEFAULT_TIMELINE_TRACKS,
    studioAudioBlob: null,
  };

  const summary = summarizeVideoSequenceForExportModal(job);
  assert.equal(summary.sequenceName, 'Premiere Master Cut');
  assert.equal(summary.clipCount, 2);
  assert.equal(summary.transitionCount, 1);
  assert.deepEqual(summary.transitionNames, ['Wave']);
  assert.equal(summary.zeroCopySourceCount, 2);
  assert.equal(summary.hasZeroCopySources, true);
  assert.equal(summary.sourceSizeBytes, 50 * 1024 ** 3);
  assert.ok(summary.totalDurationSec > 28 && summary.totalDurationSec <= 30);
  assert.ok(summary.trackCount >= 2);
});

test('format and resolution mapping helpers align Export Media Studio tiers with Video Editor formats', () => {
  assert.equal(mapExportModalFormatToVideoEditorFormat('mp4-h264'), 'mp4-h264');
  assert.equal(mapExportModalFormatToVideoEditorFormat('mp4-hevc'), 'mp4-hevc');
  assert.equal(mapExportModalFormatToVideoEditorFormat('webm-vp9'), 'webm-vp9');
  assert.equal(mapExportModalFormatToVideoEditorFormat('mov-prores'), 'mov-prores');
  assert.equal(mapExportModalFormatToVideoEditorFormat('mkv-hevc'), 'mkv-hevc');

  assert.equal(mapVideoEditorDimensionsToResolutionId(3840, 2160), '4k');
  assert.equal(mapVideoEditorDimensionsToResolutionId(2560, 1440), '2k');
  assert.equal(mapVideoEditorDimensionsToResolutionId(1920, 1080), 'fhd');
  assert.equal(mapVideoEditorDimensionsToResolutionId(1280, 720), 'hd');

  assert.deepEqual(resolveVideoEditorDimensionsForTier('4k', '16:9'), {
    width: 3840,
    height: 2160,
    bitrateMbps: 50,
  });
  assert.deepEqual(resolveVideoEditorDimensionsForTier('4k', '9:16'), {
    width: 2160,
    height: 3840,
    bitrateMbps: 50,
  });
  assert.deepEqual(resolveVideoEditorDimensionsForTier('fhd', '1:1'), {
    width: 1080,
    height: 1080,
    bitrateMbps: 30,
  });
});

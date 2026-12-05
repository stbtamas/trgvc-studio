import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDirectVideoFileExportJob,
  estimateStillFrameExportBytes,
  EXPORT_ORIENTATION_OPTIONS,
  EXPORT_STUDIO_TABS,
  getStillExportFormatSpec,
  inferOrientationFromDimensions,
  resolveInitialExportStudioTab,
  resolveOrientedDimensions,
} from './unifiedExportStudio';

test('resolveInitialExportStudioTab routes every studio entry point deterministically', () => {
  assert.equal(
    resolveInitialExportStudioTab({
      hasVideoExportJob: true,
      hasAudio: true,
      initialStreamMode: 'both',
    }),
    'video-sequence'
  );

  assert.equal(
    resolveInitialExportStudioTab({
      hasVideoExportJob: false,
      hasAudio: true,
      initialStreamMode: 'audio-only',
    }),
    'audio-master'
  );

  assert.equal(
    resolveInitialExportStudioTab({
      hasVideoExportJob: false,
      hasAudio: true,
      initialStreamMode: 'both',
      activeStudioMode: 'video',
    }),
    'video-sequence'
  );

  assert.equal(
    resolveInitialExportStudioTab({
      hasVideoExportJob: false,
      hasAudio: true,
      initialStreamMode: 'both',
      activeStudioMode: 'audio',
    }),
    'audio-master'
  );

  assert.equal(
    resolveInitialExportStudioTab({
      hasVideoExportJob: false,
      hasAudio: true,
      initialStreamMode: 'both',
      activeStudioMode: 'photo',
    }),
    'still-frame'
  );

  assert.equal(
    resolveInitialExportStudioTab({
      hasVideoExportJob: false,
      hasAudio: false,
      initialStreamMode: 'both',
    }),
    'video-sequence'
  );

  assert.equal(
    resolveInitialExportStudioTab({
      hasVideoExportJob: false,
      hasAudio: true,
      initialStreamMode: 'both',
    }),
    'visualizer'
  );
});

test('createDirectVideoFileExportJob builds a valid multi-clip VideoEditorExportJob from local files', () => {
  const job = createDirectVideoFileExportJob([
    {
      name: 'concert-intro.mp4',
      sizeBytes: 42_000_000,
      durationSec: 18.5,
      width: 3840,
      height: 2160,
      fps: 60,
    },
    {
      name: 'concert-main.mov',
      sizeBytes: 120_000_000,
      durationSec: 45,
      width: 3840,
      height: 2160,
      fps: 60,
    },
  ]);

  assert.equal(job.sequenceName, 'concert-intro');
  assert.equal(job.clips.length, 2);
  assert.equal(job.assets.length, 2);
  assert.equal(job.exportOptions.width, 3840);
  assert.equal(job.exportOptions.height, 2160);
  assert.equal(job.exportOptions.fps, 60);
  assert.equal(job.clips[0].trimEndSec, 18.5);
  assert.equal(job.clips[1].fileIndex, 1);
});

test('estimateStillFrameExportBytes orders PNG > JPEG > WebP and scales with resolution', () => {
  const png4k = estimateStillFrameExportBytes(3840, 2160, 'png', 0.92);
  const jpg4k = estimateStillFrameExportBytes(3840, 2160, 'jpeg', 0.92);
  const webp4k = estimateStillFrameExportBytes(3840, 2160, 'webp', 0.92);
  const pngHd = estimateStillFrameExportBytes(1920, 1080, 'png', 0.92);

  assert.ok(png4k > jpg4k);
  assert.ok(jpg4k > webp4k);
  assert.ok(png4k > pngHd * 3);
  assert.equal(getStillExportFormatSpec('webp').extension, 'webp');
  assert.equal(EXPORT_STUDIO_TABS.length, 4);
});

test('resolveOrientedDimensions and inferOrientationFromDimensions handle Horizontal 16:9, Vertical 9:16, Square 1:1, and Portrait 4:5 cleanly', () => {
  assert.equal(EXPORT_ORIENTATION_OPTIONS.length, 4);

  assert.deepEqual(resolveOrientedDimensions('16:9', 'fhd'), { width: 1920, height: 1080 });
  assert.deepEqual(resolveOrientedDimensions('9:16', 'fhd'), { width: 1080, height: 1920 });
  assert.deepEqual(resolveOrientedDimensions('1:1', 'fhd'), { width: 1080, height: 1080 });
  assert.deepEqual(resolveOrientedDimensions('4:5', 'fhd'), { width: 1080, height: 1350 });

  assert.deepEqual(resolveOrientedDimensions('16:9', '4k'), { width: 3840, height: 2160 });
  assert.deepEqual(resolveOrientedDimensions('9:16', '4k'), { width: 2160, height: 3840 });

  assert.equal(inferOrientationFromDimensions(1920, 1080), '16:9');
  assert.equal(inferOrientationFromDimensions(1080, 1920), '9:16');
  assert.equal(inferOrientationFromDimensions(1080, 1080), '1:1');
  assert.equal(inferOrientationFromDimensions(1080, 1350), '4:5');
  assert.equal(inferOrientationFromDimensions(1920, 1080, '9:16'), '9:16');
});


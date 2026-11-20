import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePreviewSyncAudit,
  PREVIEW_EXPORT_BUFFER_SEC,
  resolveFirstLyricAnchorInRange,
  resolvePreviewExportWindow,
} from './exportPreviewBuffer';
import type { LyricCue } from '../types';
import type { ExportDiagnosticEntry } from './exportDiagnostics';

const SAMPLE_CUES: LyricCue[] = [
  { id: 'c1', startTime: 0.4, endTime: 3.8, text: 'Static clears across the midnight dial' },
  { id: 'c2', startTime: 12.0, endTime: 15.5, text: 'Every kickdrum shakes the studio glass' },
];

test('resolvePreviewExportWindow clamps a 5-second preview buffer inside track/trim bounds', () => {
  assert.equal(PREVIEW_EXPORT_BUFFER_SEC, 5);

  const win = resolvePreviewExportWindow({
    minBound: 0,
    maxBound: 60,
    requestedStartSec: 10,
    cues: SAMPLE_CUES,
  });
  assert.equal(win.startSec, 10);
  assert.equal(win.endSec, 15);
  assert.equal(win.durationSec, 5);
  assert.equal(win.isCappedToBuffer, true);
  assert.equal(win.anchoredLyricText, 'Every kickdrum shakes the studio glass');

  // Requested start near end clamps cleanly to [maxBound - 5, maxBound]
  const clampedTail = resolvePreviewExportWindow({
    minBound: 10,
    maxBound: 40,
    requestedStartSec: 39,
  });
  assert.equal(clampedTail.startSec, 35);
  assert.equal(clampedTail.endSec, 40);
  assert.equal(clampedTail.durationSec, 5);

  // Short 3-second clip uses the full 3-second span
  const shortClip = resolvePreviewExportWindow({
    minBound: 2,
    maxBound: 5,
    requestedStartSec: 2,
  });
  assert.equal(shortClip.startSec, 2);
  assert.equal(shortClip.endSec, 5);
  assert.equal(shortClip.durationSec, 3);
  assert.equal(shortClip.isCappedToBuffer, false);
});

test('resolveFirstLyricAnchorInRange finds the first lyric cue inside a trimmed range with 0.25s lead-in', () => {
  const anchorFull = resolveFirstLyricAnchorInRange(SAMPLE_CUES, 0, 20);
  assert.deepEqual(anchorFull, {
    startSec: 0.15,
    text: 'Static clears across the midnight dial',
  });

  const anchorTrimmed = resolveFirstLyricAnchorInRange(SAMPLE_CUES, 8, 20);
  assert.deepEqual(anchorTrimmed, {
    startSec: 11.75,
    text: 'Every kickdrum shakes the studio glass',
  });

  const anchorNone = resolveFirstLyricAnchorInRange(SAMPLE_CUES, 16, 20);
  assert.equal(anchorNone, null);
});

test('computePreviewSyncAudit summarizes locked sync, drift warnings, and pipeline stalls', () => {
  const baseEntry: ExportDiagnosticEntry = {
    id: 1,
    wallElapsedSec: 1.0,
    level: 'info',
    phase: 'render',
    frameIndex: 30,
    totalFrames: 150,
    frameTimestampSec: 1.0,
    audioPlayheadSec: 1.0,
    driftMs: 0,
    renderFps: 30,
    message: 'Rendered frame #30',
  };

  assert.deepEqual(computePreviewSyncAudit([baseEntry]), {
    maxAbsDriftMs: 0,
    sampleCount: 1,
    hadStall: false,
    status: 'synced',
  });

  assert.deepEqual(
    computePreviewSyncAudit([
      baseEntry,
      { ...baseEntry, id: 2, driftMs: -120, level: 'warn' },
    ]),
    {
      maxAbsDriftMs: 120,
      sampleCount: 2,
      hadStall: false,
      status: 'drift',
    }
  );

  assert.deepEqual(
    computePreviewSyncAudit([
      baseEntry,
      { ...baseEntry, id: 3, level: 'stall', driftMs: 0 },
    ]),
    {
      maxAbsDriftMs: 0,
      sampleCount: 2,
      hadStall: true,
      status: 'stalled',
    }
  );
});

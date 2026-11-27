import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTemplateSnapshotToBatchItems,
  buildBatchOutputFilename,
  clampBatchClipDuration,
  computeBatchQueueSummary,
  createBatchTemplateSnapshot,
  deriveTrackTitleFromFilename,
  estimateBatchWorkload,
  extractFolderNameFromRelativePath,
  formatBatchBytes,
  isSupportedBatchAudioFile,
  partitionBatchAudioCandidates,
  reorderBatchItem,
  selectNextRunnableBatchItem,
  type BatchExportItemStatus,
} from './batchExportQueue';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { PALETTE_PRESETS } from '../constants/presets';

const SAMPLE_PALETTE = PALETTE_PRESETS[0];
const ALT_PALETTE = PALETTE_PRESETS[1] ?? PALETTE_PRESETS[0];

test('isSupportedBatchAudioFile accepts common audio extensions and skips OS clutter & non-audio files', () => {
  assert.equal(isSupportedBatchAudioFile('01_intro.mp3', 'audio/mpeg'), true);
  assert.equal(isSupportedBatchAudioFile('master.WAV', ''), true);
  assert.equal(isSupportedBatchAudioFile('album/track02.flac', 'audio/flac'), true);
  assert.equal(isSupportedBatchAudioFile('voice.m4a', 'audio/mp4'), true);
  assert.equal(isSupportedBatchAudioFile('ambient.ogg', ''), true);

  assert.equal(isSupportedBatchAudioFile('.DS_Store', ''), false);
  assert.equal(isSupportedBatchAudioFile('._01_intro.mp3', ''), false);
  assert.equal(isSupportedBatchAudioFile('cover.png', 'image/png'), false);
  assert.equal(isSupportedBatchAudioFile('tracklist.txt', 'text/plain'), false);
  assert.equal(isSupportedBatchAudioFile('clip.mp4', 'video/mp4'), false);
});

test('deriveTrackTitleFromFilename strips track numbers, extensions, and underscores', () => {
  assert.equal(deriveTrackTitleFromFilename('01 - Midnight_Signal.wav'), 'Midnight Signal');
  assert.equal(deriveTrackTitleFromFilename('02.Neon_Horizon (Master).mp3'), 'Neon Horizon (Master)');
  assert.equal(deriveTrackTitleFromFilename('Album/03_Velvet_Echo.flac'), 'Velvet Echo');
  assert.equal(deriveTrackTitleFromFilename('solo.ogg'), 'solo');
});

test('extractFolderNameFromRelativePath resolves nested folder paths cleanly', () => {
  assert.equal(extractFolderNameFromRelativePath('My_EP/01_intro.wav'), 'My_EP');
  assert.equal(extractFolderNameFromRelativePath('Releases/2026/EP/track.mp3'), 'Releases/2026/EP');
  assert.equal(extractFolderNameFromRelativePath('standalone.wav'), 'Single Files');
});

test('partitionBatchAudioCandidates sorts naturally, filters non-audio, and deduplicates', () => {
  const files = [
    { name: 'cover.jpg', relativePath: 'EP/cover.jpg', size: 120000, type: 'image/jpeg' },
    { name: '10_outro.wav', relativePath: 'EP/10_outro.wav', size: 840000, type: 'audio/wav' },
    { name: '2_pulse.wav', relativePath: 'EP/2_pulse.wav', size: 640000, type: 'audio/wav' },
    { name: '2_pulse.wav', relativePath: 'EP/2_pulse.wav', size: 640000, type: 'audio/wav' },
    { name: '.DS_Store', relativePath: 'EP/.DS_Store', size: 4096, type: '' },
  ];

  const result = partitionBatchAudioCandidates(files);
  assert.equal(result.accepted.length, 2);
  assert.equal(result.skippedNonAudio, 2);
  assert.equal(result.skippedDuplicates, 1);
  assert.equal(result.accepted[0].trackTitle, 'pulse');
  assert.equal(result.accepted[1].trackTitle, 'outro');
  assert.equal(result.accepted[0].folderName, 'EP');
});

test('createBatchTemplateSnapshot clones active config and palette independently', () => {
  const config = { ...DEFAULT_STUDIO_CONFIG, template: 'spectrum-bars' as const };
  const snap = createBatchTemplateSnapshot(config, SAMPLE_PALETTE, 'Spectrum Columns', 1000);

  assert.equal(snap.templateId, 'spectrum-bars');
  assert.equal(snap.templateName, 'Spectrum Columns');
  assert.equal(snap.paletteId, SAMPLE_PALETTE.id);
  assert.equal(snap.configSnapshot.syncWithAlbumArt, false);
  assert.deepEqual(snap.configSnapshot.customPalette, SAMPLE_PALETTE);
  assert.notEqual(snap.configSnapshot.customPalette, SAMPLE_PALETTE);
});

test('applyTemplateSnapshotToBatchItems stamps active look onto queued/all items without disturbing active render', () => {
  const snapA = createBatchTemplateSnapshot(DEFAULT_STUDIO_CONFIG, SAMPLE_PALETTE, 'Radial Pulse', 100);
  const snapB = createBatchTemplateSnapshot(
    { ...DEFAULT_STUDIO_CONFIG, template: 'neon-wave' },
    ALT_PALETTE,
    'Neon Wave',
    200
  );

  const items = [
    { id: '1', status: 'rendering' as BatchExportItemStatus, appliedTemplate: snapA, progressPct: 50, phaseLabel: 'Rendering', errorMessage: null },
    { id: '2', status: 'queued' as BatchExportItemStatus, appliedTemplate: snapA, progressPct: 0, phaseLabel: 'Queued', errorMessage: null },
    { id: '3', status: 'completed' as BatchExportItemStatus, appliedTemplate: snapA, progressPct: 100, phaseLabel: 'Done', errorMessage: null },
  ];

  const pendingOnly = applyTemplateSnapshotToBatchItems(items, snapB, 'pending');
  assert.equal(pendingOnly.updatedCount, 1);
  assert.equal(pendingOnly.items[0].appliedTemplate.templateId, snapA.templateId);
  assert.equal(pendingOnly.items[1].appliedTemplate.templateId, 'neon-wave');
  assert.equal(pendingOnly.items[2].appliedTemplate.templateId, snapA.templateId);

  const allRequeue = applyTemplateSnapshotToBatchItems(items, snapB, 'all', true);
  assert.equal(allRequeue.updatedCount, 2);
  assert.equal(allRequeue.items[2].status, 'queued');
  assert.equal(allRequeue.items[2].appliedTemplate.paletteId, ALT_PALETTE.id);
});

test('reorderBatchItem and selectNextRunnableBatchItem behave predictably', () => {
  const items = [
    { id: 'a', status: 'completed' as BatchExportItemStatus },
    { id: 'b', status: 'queued' as BatchExportItemStatus },
    { id: 'c', status: 'queued' as BatchExportItemStatus },
  ];

  assert.equal(selectNextRunnableBatchItem(items)?.id, 'b');

  const movedUp = reorderBatchItem(items, 'c', 'up');
  assert.deepEqual(
    movedUp.map((i) => i.id),
    ['a', 'c', 'b']
  );
  assert.equal(selectNextRunnableBatchItem(movedUp)?.id, 'c');

  // Boundary no-op
  assert.deepEqual(
    reorderBatchItem(items, 'a', 'up').map((i) => i.id),
    ['a', 'b', 'c']
  );
});

test('computeBatchQueueSummary aggregates counts and weighted overall progress', () => {
  const summary = computeBatchQueueSummary(
    [
      { id: '1', trackTitle: 'Track A', status: 'completed', progressPct: 100, outputBytes: 1_500_000 },
      { id: '2', trackTitle: 'Track B', status: 'rendering', progressPct: 50, outputBytes: 0 },
      { id: '3', trackTitle: 'Track C', status: 'queued', progressPct: 0, outputBytes: 0 },
    ],
    true,
    false
  );

  assert.equal(summary.total, 3);
  assert.equal(summary.completed, 1);
  assert.equal(summary.active, 1);
  assert.equal(summary.queued, 1);
  assert.equal(summary.overallProgressPct, 50);
  assert.equal(summary.activeJobId, '2');
  assert.equal(summary.activeJobTitle, 'Track B');
  assert.equal(summary.totalOutputBytes, 1_500_000);
});

test('clampBatchClipDuration, buildBatchOutputFilename, estimateBatchWorkload, and formatBatchBytes', () => {
  assert.equal(clampBatchClipDuration(180, 'preview-15s'), 15);
  assert.equal(clampBatchClipDuration(8, 'preview-15s'), 8);
  assert.equal(clampBatchClipDuration(120, 'full'), 120);

  assert.equal(
    buildBatchOutputFilename('01 Midnight Signal!', 'radial-pulse', '.MP4'),
    '01-midnight-signal_radial-pulse.mp4'
  );

  const workload = estimateBatchWorkload(
    [
      { durationSec: 20, status: 'queued' },
      { durationSec: 30, status: 'queued' },
      { durationSec: 25, status: 'completed' },
    ],
    '16:9',
    'fhd',
    30,
    'preview-15s'
  );
  assert.equal(workload.pendingCount, 2);
  assert.equal(workload.totalClipSec, 30);
  assert.equal(workload.totalFrames, 900);
  assert.equal(workload.width, 1920);
  assert.equal(workload.height, 1080);

  assert.equal(formatBatchBytes(0), '0 B');
  assert.equal(formatBatchBytes(2048), '2.0 KB');
  assert.equal(formatBatchBytes(2_500_000), '2.4 MB');
});

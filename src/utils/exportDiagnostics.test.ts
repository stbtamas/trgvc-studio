import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendDiagnosticEntry,
  computeFrameAudioSyncDeltaMs,
  evaluateRenderPipelineStall,
  formatDiagnosticsAsText,
  formatDiagnosticTimecode,
  formatSyncDeltaLabel,
  resolveRenderStallThresholdSec,
  type ExportDiagnosticEntry,
} from './exportDiagnostics';

test('computeFrameAudioSyncDeltaMs measures exact frame timestamp vs audio playhead delta', () => {
  assert.equal(computeFrameAudioSyncDeltaMs(12.5, 12.5), 0);
  assert.equal(computeFrameAudioSyncDeltaMs(12.533, 12.5), 33);
  assert.equal(computeFrameAudioSyncDeltaMs(2.0, 2.25), -250);
  assert.equal(computeFrameAudioSyncDeltaMs(null, 2.0), null);
  assert.equal(computeFrameAudioSyncDeltaMs(2.0, null), null);
});

test('resolveRenderStallThresholdSec scales cleanly for GPU vs CPU and HD vs 4K', () => {
  const fhdGpu = resolveRenderStallThresholdSec({ width: 1080, height: 1920, gpuAccelerated: true });
  const uhdGpu = resolveRenderStallThresholdSec({ width: 2160, height: 3840, gpuAccelerated: true });
  const uhdCpu = resolveRenderStallThresholdSec({ width: 2160, height: 3840, gpuAccelerated: false });

  assert.equal(fhdGpu, 4.5);
  assert.equal(uhdGpu, 7.5);
  assert.equal(uhdCpu, 12.0);
  assert.ok(fhdGpu < uhdGpu && uhdGpu < uhdCpu);
});

test('evaluateRenderPipelineStall detects warning and critical stalls and clears when frames advance or encoding starts', () => {
  // Active rendering, progressed 1.2s ago -> healthy
  const healthy = evaluateRenderPipelineStall({
    status: 'rendering',
    nowMs: 11_200,
    renderStartMs: 10_000,
    lastProgressMs: 10_000,
    lastFrameIndex: 30,
    totalFrames: 1800,
    lastFrameTimestampSec: 1.0,
    lastAudioPlayheadSec: 1.0,
    thresholdSec: 4.5,
  });
  assert.equal(healthy.isStalled, false);
  assert.equal(healthy.severity, 'none');

  // Stalled 5.2s at frame 60 (2.00s) -> warning alert with frame/audio timestamps
  const warning = evaluateRenderPipelineStall({
    status: 'rendering',
    nowMs: 15_200,
    renderStartMs: 5_000,
    lastProgressMs: 10_000,
    lastFrameIndex: 60,
    totalFrames: 1800,
    lastFrameTimestampSec: 2.0,
    lastAudioPlayheadSec: 2.0,
    thresholdSec: 4.5,
  });
  assert.equal(warning.isStalled, true);
  assert.equal(warning.severity, 'warning');
  assert.ok(warning.message.includes('frame 60/1800'));
  assert.ok(warning.message.includes('00:02.00'));

  // Stalled 12.0s (> 2.4 * 4.5s) -> critical alert
  const critical = evaluateRenderPipelineStall({
    status: 'rendering',
    nowMs: 22_000,
    renderStartMs: 5_000,
    lastProgressMs: 10_000,
    lastFrameIndex: 60,
    totalFrames: 1800,
    lastFrameTimestampSec: 2.0,
    lastAudioPlayheadSec: 2.0,
    thresholdSec: 4.5,
  });
  assert.equal(critical.isStalled, true);
  assert.equal(critical.severity, 'critical');
  assert.ok(critical.message.includes('frozen'));

  // Never emitted frame 1 since renderStartMs -> uses renderStartMs as anchor
  const initialHang = evaluateRenderPipelineStall({
    status: 'rendering',
    nowMs: 16_000,
    renderStartMs: 10_000,
    lastProgressMs: 0,
    lastFrameIndex: 0,
    totalFrames: 900,
    lastFrameTimestampSec: null,
    lastAudioPlayheadSec: null,
    thresholdSec: 4.5,
  });
  assert.equal(initialHang.isStalled, true);
  assert.equal(initialHang.severity, 'warning');

  // Encoding phase should not trigger a render stall alert
  const encoding = evaluateRenderPipelineStall({
    status: 'encoding',
    nowMs: 50_000,
    renderStartMs: 5_000,
    lastProgressMs: 10_000,
    lastFrameIndex: 1800,
    totalFrames: 1800,
    lastFrameTimestampSec: 60.0,
    lastAudioPlayheadSec: 60.0,
    thresholdSec: 4.5,
  });
  assert.equal(encoding.isStalled, false);
});

test('appendDiagnosticEntry caps long-duration export logs while preserving initial header entry and latest entries', () => {
  let entries: ExportDiagnosticEntry[] = [];
  for (let i = 0; i < 25; i++) {
    entries = appendDiagnosticEntry(
      entries,
      {
        wallElapsedSec: i * 0.5,
        level: 'info',
        phase: i === 0 ? 'prep' : 'render',
        frameIndex: i * 15,
        totalFrames: 1800,
        frameTimestampSec: i * 0.5,
        audioPlayheadSec: i * 0.5,
        driftMs: 0,
        renderFps: 30,
        message: `entry-${i}`,
      },
      12
    );
  }
  assert.equal(entries.length, 12);
  assert.equal(entries[0].message, 'entry-0');
  assert.equal(entries[entries.length - 1].message, 'entry-24');
});

test('appendDiagnosticEntry preserves fallback, warn, and stall milestones even after hundreds of rolling render frames', () => {
  let entries: ExportDiagnosticEntry[] = [];
  entries = appendDiagnosticEntry(
    entries,
    {
      wallElapsedSec: 0,
      level: 'info',
      phase: 'prep',
      frameIndex: 0,
      totalFrames: 12000,
      frameTimestampSec: 0,
      audioPlayheadSec: 0,
      driftMs: 0,
      renderFps: null,
      message: 'prep-start',
    },
    20
  );
  entries = appendDiagnosticEntry(
    entries,
    {
      wallElapsedSec: 12.5,
      level: 'warn',
      phase: 'fallback',
      frameIndex: 420,
      totalFrames: 12000,
      frameTimestampSec: 7.0,
      audioPlayheadSec: 7.0,
      driftMs: 0,
      renderFps: 33.6,
      message: '4× GPU Canvas interrupted; stepping down to 2× GPU Canvas',
    },
    20
  );
  for (let i = 1; i <= 160; i++) {
    entries = appendDiagnosticEntry(
      entries,
      {
        wallElapsedSec: 13 + i,
        level: 'info',
        phase: 'render',
        frameIndex: 420 + i * 12,
        totalFrames: 12000,
        frameTimestampSec: 7 + i * 0.2,
        audioPlayheadSec: 7 + i * 0.2,
        driftMs: 0,
        renderFps: 30,
        message: `render-${i}`,
      },
      20
    );
  }

  assert.equal(entries.length, 20);
  assert.equal(entries[0].message, 'prep-start');
  assert.ok(
    entries.some((e) => e.phase === 'fallback' && e.message.includes('stepping down to 2× GPU Canvas')),
    'Fallback milestone must remain pinned in diagnostic log'
  );
  assert.equal(entries[entries.length - 1].message, 'render-160');
});

test('formatDiagnosticTimecode, formatSyncDeltaLabel, and formatDiagnosticsAsText produce clean diagnostic output', () => {
  assert.equal(formatDiagnosticTimecode(62.4), '01:02.40');
  assert.equal(formatDiagnosticTimecode(0), '00:00.00');
  assert.equal(formatDiagnosticTimecode(null), '--:--.--');
  assert.equal(formatSyncDeltaLabel(0), '0ms');
  assert.equal(formatSyncDeltaLabel(14), '+14ms');
  assert.equal(formatSyncDeltaLabel(-8), '-8ms');
  assert.equal(formatSyncDeltaLabel(null), '--');

  const text = formatDiagnosticsAsText(
    [
      {
        id: 1,
        wallElapsedSec: 1.25,
        level: 'info',
        phase: 'render',
        frameIndex: 60,
        totalFrames: 1800,
        frameTimestampSec: 2.0,
        audioPlayheadSec: 2.0,
        driftMs: 0,
        renderFps: 48,
        workerLabel: 'GPU #1',
        message: 'Frame 60/1800 rendered',
      },
    ],
    { resolution: '1080×1920', fps: 30, clipDurationSec: 60, pipeline: 'WebCodecs GPU' }
  );
  assert.ok(text.includes('TRGVC Studio Export Diagnostic Log'));
  assert.ok(text.includes('1080×1920 @ 30fps'));
  assert.ok(text.includes('00:02.00'));
  assert.ok(text.includes('[GPU #1] Frame 60/1800 rendered'));
});

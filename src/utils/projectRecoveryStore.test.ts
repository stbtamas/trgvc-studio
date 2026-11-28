import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRecoveryMetaFromSnapshot,
  clearExportInProgress,
  detectInterruptedExport,
  markExportInProgress,
  parseRecoveryQueryFlags,
  sanitizeRecoveryCues,
  sanitizeRecoveryMarkers,
  shouldRestoreRecoverySnapshot,
  type ProjectRecoverySnapshot,
} from './projectRecoveryStore';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

test('export crash sentinel marks, detects, and clears interrupted exports cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(detectInterruptedExport(storage), null);

  markExportInProgress(
    {
      resolution: '4k',
      fps: 60,
      videoFormat: 'mp4-hevc',
      trackTitle: 'Midnight Synth',
    },
    storage,
    1700000000000
  );

  const detected = detectInterruptedExport(storage);
  assert.ok(detected);
  assert.equal(detected.resolution, '4k');
  assert.equal(detected.fps, 60);
  assert.equal(detected.trackTitle, 'Midnight Synth');

  clearExportInProgress(storage);
  assert.equal(detectInterruptedExport(storage), null);
});

test('parseRecoveryQueryFlags detects Electron crash recovery URL flags', () => {
  assert.deepEqual(parseRecoveryQueryFlags('?recovered=1&safeExport=1&reason=oom'), {
    recoveredFromCrash: true,
    forceSafeExport: true,
    reason: 'oom',
  });
  assert.deepEqual(parseRecoveryQueryFlags(''), {
    recoveredFromCrash: false,
    forceSafeExport: false,
    reason: null,
  });
});

test('sanitizeRecoveryCues and sanitizeRecoveryMarkers strip malformed items safely', () => {
  const cues = sanitizeRecoveryCues([
    { id: 'c1', startTime: 2.5, endTime: 5.0, text: 'Hello' },
    { startTime: -4, endTime: 1, text: 'Clamped' },
    null,
    'invalid',
  ]);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, 'Hello');
  assert.equal(cues[1].startTime, 0);

  const markers = sanitizeRecoveryMarkers([
    { id: 'm1', timeSec: 12.2, label: 'Drop', color: '#ff00aa' },
    { timeSec: -2, label: '' },
    42,
  ]);
  assert.equal(markers.length, 2);
  assert.equal(markers[0].label, 'Drop');
  assert.equal(markers[1].timeSec, 0);
  assert.equal(markers[1].label, 'Marker 2');
});

test('shouldRestoreRecoverySnapshot triggers for custom audio, markers, or crash recovery', () => {
  const demoEmpty: ProjectRecoverySnapshot = {
    version: 2,
    updatedAt: 1000,
    config: DEFAULT_STUDIO_CONFIG,
    cues: [],
    timelineMarkers: [],
    activeProjectName: null,
    activeSection: 'audio',
    fileName: 'trgvc-nocturne-demo.wav',
    isDemoTrack: true,
    bgImageName: null,
    audioBlob: null,
    bgImageBlob: null,
    reason: 'autosave',
  };

  assert.equal(shouldRestoreRecoverySnapshot(demoEmpty, null, false), false);
  assert.equal(shouldRestoreRecoverySnapshot(demoEmpty, null, true), true);
  assert.equal(
    shouldRestoreRecoverySnapshot(
      demoEmpty,
      { startedAt: 100, resolution: '4k', fps: 60, videoFormat: 'mp4-hevc', trackTitle: 'Test' },
      false
    ),
    true
  );

  const withCustomAudio: ProjectRecoverySnapshot = {
    ...demoEmpty,
    isDemoTrack: false,
    fileName: 'my-master.wav',
    audioBlob: new Blob(['fake-audio-bytes'], { type: 'audio/wav' }),
  };
  assert.equal(shouldRestoreRecoverySnapshot(withCustomAudio, null, false), true);

  const meta = buildRecoveryMetaFromSnapshot(withCustomAudio);
  assert.equal(meta.hasAudioBlob, true);
  assert.equal(meta.fileName, 'my-master.wav');
});

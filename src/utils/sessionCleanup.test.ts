import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearStudioLocalStorageSync,
  isStudioPersistedStorageKey,
  shouldPreserveCrashRecoveryOnStartup,
  STUDIO_KNOWN_STORAGE_KEYS,
  wipeStudioSessionOnStartup,
} from './sessionCleanup';
import { EXPORT_IN_PROGRESS_KEY, markExportInProgress } from './projectRecoveryStore';

function createEnumerableMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
    keys() {
      return Array.from(map.keys());
    },
  };
}

test('isStudioPersistedStorageKey matches all studio and legacy keys while ignoring unrelated keys', () => {
  for (const key of STUDIO_KNOWN_STORAGE_KEYS) {
    assert.equal(isStudioPersistedStorageKey(key), true, `Expected ${key} to be matched`);
  }
  assert.equal(isStudioPersistedStorageKey('trgvc-custom-setting'), true);
  assert.equal(isStudioPersistedStorageKey('vexora:old-cache'), true);
  assert.equal(isStudioPersistedStorageKey('unrelated-site-pref'), false);
  assert.equal(isStudioPersistedStorageKey(''), false);
});

test('clearStudioLocalStorageSync wipes all studio settings from localStorage and sessionStorage', () => {
  const ls = createEnumerableMemoryStorage({
    'trgvc:project-config-backup:v1': '{"version":1}',
    'trgvc-studio-theme': 'light',
    'trgvc.exportGuardSensitivity.v1': 'aggressive',
    'trgvc.exportGpuUtilization.v1': 'balanced',
    'trgvc.saved-projects.v1': '[{"id":"1"}]',
    'trgvc.custom-presets.v1': '[{"id":"p1"}]',
    'trgvc.mega400.pinned.v1': '["tool-1"]',
    'trgvc:gpu-profile:v1': 'high',
    'vexora-studio-theme': 'light',
    'external-key': 'keep-me',
  });
  const ss = createEnumerableMemoryStorage({
    'trgvc-export-crash-recovered': '1',
    'other-session-key': 'keep',
  });

  const res = clearStudioLocalStorageSync({ localStorage: ls, sessionStorage: ss });
  assert.equal(res.localRemoved, 9);
  assert.equal(res.sessionRemoved, 1);
  assert.deepEqual(ls.keys(), ['external-key']);
  assert.deepEqual(ss.keys(), ['other-session-key']);
});

test('wipeStudioSessionOnStartup clears previous settings on normal start so app boots fresh', () => {
  const ls = createEnumerableMemoryStorage({
    'trgvc:project-config-backup:v1': '{"config":{"trackTitle":"Old Song"}}',
    'trgvc-studio-theme': 'light',
    'trgvc.exportGuardSensitivity.v1': 'aggressive',
    'trgvc:project-recovery-meta:v1': '{"version":2}',
  });
  const ss = createEnumerableMemoryStorage({
    'trgvc-export-crash-recovered': '1',
  });

  assert.equal(shouldPreserveCrashRecoveryOnStartup({ search: '', storage: ls }), false);

  const outcome = wipeStudioSessionOnStartup({
    search: '',
    localStorage: ls,
    sessionStorage: ss,
    skipIndexedDb: true,
  });
  assert.equal(outcome.wiped, true);
  assert.equal(outcome.preservedForCrashRecovery, false);
  assert.deepEqual(ls.keys(), []);
  assert.deepEqual(ss.keys(), []);
});

test('wipeStudioSessionOnStartup preserves recovery data when Electron crash recovery or interrupted export is active', () => {
  const lsWithCrash = createEnumerableMemoryStorage({
    'trgvc:project-config-backup:v1': '{"config":{"trackTitle":"Recover Me"}}',
  });
  markExportInProgress(
    { resolution: '4k', fps: 60, videoFormat: 'mp4-hevc', trackTitle: 'Recover Me' },
    lsWithCrash,
    1700000000000
  );

  assert.equal(shouldPreserveCrashRecoveryOnStartup({ search: '', storage: lsWithCrash }), true);
  const res1 = wipeStudioSessionOnStartup({
    search: '',
    localStorage: lsWithCrash,
    skipIndexedDb: true,
  });
  assert.equal(res1.wiped, false);
  assert.equal(res1.preservedForCrashRecovery, true);
  assert.ok(lsWithCrash.getItem(EXPORT_IN_PROGRESS_KEY));

  // URL flag ?recovered=1 also preserves crash recovery
  const lsUrlCrash = createEnumerableMemoryStorage({
    'trgvc:project-config-backup:v1': '{"config":{"trackTitle":"GPU Crash"}}',
  });
  const res2 = wipeStudioSessionOnStartup({
    search: '?recovered=1&safeExport=1',
    localStorage: lsUrlCrash,
    skipIndexedDb: true,
  });
  assert.equal(res2.wiped, false);
  assert.equal(res2.preservedForCrashRecovery, true);
  assert.ok(lsUrlCrash.getItem('trgvc:project-config-backup:v1'));
});

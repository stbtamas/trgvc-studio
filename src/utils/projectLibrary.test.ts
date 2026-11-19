import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deleteProjectSlot,
  readSavedProjects,
  saveProjectSlot,
} from './projectLibrary';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import type { StorageLike } from './presetStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test('saveProjectSlot, readSavedProjects, overwrite, and deleteProjectSlot manage studio projects cleanly', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(readSavedProjects(storage), []);

  const first = saveProjectSlot(
    {
      name: 'Midnight Tour Visuals',
      config: { ...DEFAULT_STUDIO_CONFIG, template: 'tunnel-rings' },
      cues: [{ id: 'c1', startTime: 1, endTime: 4, text: 'Hello world' }],
      timelineMarkers: [{ id: 'm1', timeSec: 2, label: 'Drop' }],
      trackFileName: 'midnight.wav',
      durationSec: 185,
      showBeatGuide: true,
      isLooping: true,
    },
    storage,
    1000
  );
  assert.ok(first);
  assert.equal(first.projects.length, 1);
  assert.equal(first.saved.config.template, 'tunnel-rings');
  assert.equal(first.saved.cues.length, 1);

  // Case-insensitive overwrite keeps the same id and updates config
  const updated = saveProjectSlot(
    {
      name: 'midnight tour visuals',
      config: { ...DEFAULT_STUDIO_CONFIG, template: 'spectrum-bars' },
      cues: [],
      timelineMarkers: [],
      trackFileName: 'midnight.wav',
      durationSec: 185,
      showBeatGuide: false,
      isLooping: false,
    },
    storage,
    2000
  );
  assert.ok(updated);
  assert.equal(updated.projects.length, 1);
  assert.equal(updated.saved.id, first.saved.id);
  assert.equal(updated.saved.config.template, 'spectrum-bars');

  const remaining = deleteProjectSlot(first.saved.id, storage);
  assert.equal(remaining.length, 0);
});

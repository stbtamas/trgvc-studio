import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import {
  buildProjectExportPayload,
  buildProjectJsonFilename,
  parseProjectImportJson,
  PROJECT_FILE_SCHEMA,
  serializeProjectJson,
} from './projectFile';

test('buildProjectJsonFilename produces safe lowercase .json filenames', () => {
  assert.equal(
    buildProjectJsonFilename("When the Lights Don't Lie"),
    'when-the-lights-don-t-lie-project.json'
  );
  assert.equal(buildProjectJsonFilename('   '), 'signal-project-project.json');
});

test('serializeProjectJson and parseProjectImportJson round-trip config, cues, and custom settings', () => {
  const customConfig = {
    ...DEFAULT_STUDIO_CONFIG,
    template: 'tunnel-rings' as const,
    strobeEnabled: true,
    strobeIntensity: 0.75,
    trackTitle: 'Midnight Signal',
    visualizerChanges: {
      ...DEFAULT_STUDIO_CONFIG.visualizerChanges,
      scale: 2.25,
    },
  };
  const cues = [
    { id: 'cue-1', startTime: 1.2, endTime: 4.5, text: 'First line' },
    { id: 'cue-2', startTime: 5.0, endTime: 8.1, text: 'Second line' },
  ];

  const payload = buildProjectExportPayload({
    config: customConfig,
    cues,
    savedPresets: [
      {
        id: 'preset-1',
        name: 'Live Club',
        updatedAt: 1700000000,
        config: customConfig,
      },
    ],
    showBeatGuide: false,
    isLooping: true,
    fileName: 'midnight.wav',
    durationSec: 42.5,
    isDemoTrack: false,
    nowIso: '2026-11-18T12:00:00.000Z',
  });

  assert.equal(payload.schema, PROJECT_FILE_SCHEMA);
  assert.equal(payload.version, 1);

  const json = serializeProjectJson({
    config: customConfig,
    cues,
    savedPresets: payload.customSettings.savedPresets,
    showBeatGuide: false,
    isLooping: true,
    fileName: 'midnight.wav',
    durationSec: 42.5,
    isDemoTrack: false,
    nowIso: '2026-11-18T12:00:00.000Z',
  });

  const restored = parseProjectImportJson(json, DEFAULT_STUDIO_CONFIG);
  assert.equal(restored.config.template, 'tunnel-rings');
  assert.equal(restored.config.strobeEnabled, true);
  assert.equal(restored.config.strobeIntensity, 0.75);
  assert.equal(restored.config.visualizerChanges.scale, 2.25);
  assert.equal(restored.cues?.length, 2);
  assert.equal(restored.cues?.[1]?.text, 'Second line');
  assert.equal(restored.savedPresets.length, 1);
  assert.equal(restored.savedPresets[0]?.name, 'Live Club');
  assert.equal(restored.uiPreferences.showBeatGuide, false);
  assert.equal(restored.uiPreferences.isLooping, true);
  assert.equal(restored.trackMeta.fileName, 'midnight.wav');
});

test('parseProjectImportJson throws clear error on malformed JSON and sanitizes invalid config fields', () => {
  assert.throws(() => parseProjectImportJson('{broken json', DEFAULT_STUDIO_CONFIG), /Invalid JSON/i);

  const sanitized = parseProjectImportJson(
    JSON.stringify({
      config: {
        template: 'non-existent-template',
        visualizerChanges: { scale: 99 },
      },
      cues: [{ text: 'bad', startTime: 'nope' }, { id: 'ok', startTime: 2, endTime: 4, text: 'Valid' }],
    }),
    DEFAULT_STUDIO_CONFIG
  );

  assert.equal(sanitized.config.template, DEFAULT_STUDIO_CONFIG.template);
  assert.equal(sanitized.config.visualizerChanges.scale, 3.0);
  assert.equal(sanitized.cues?.length, 1);
  assert.equal(sanitized.cues?.[0]?.text, 'Valid');
});

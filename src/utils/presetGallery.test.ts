import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPresetToConfig,
  buildPresetGalleryEntries,
  BUILTIN_STUDIO_PRESETS,
  doesConfigMatchPreset,
  summarizePresetConfig,
} from './presetGallery';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { cloneVisualizerConfig, type SavedVisualizerPreset } from './presetStorage';

test('BUILTIN_STUDIO_PRESETS provides curated distinct full studio configurations', () => {
  assert.ok(BUILTIN_STUDIO_PRESETS.length >= 4);
  const ids = new Set(BUILTIN_STUDIO_PRESETS.map((p) => p.id));
  const templates = new Set(BUILTIN_STUDIO_PRESETS.map((p) => p.config.template));
  assert.equal(ids.size, BUILTIN_STUDIO_PRESETS.length);
  assert.equal(templates.size, BUILTIN_STUDIO_PRESETS.length);
  for (const preset of BUILTIN_STUDIO_PRESETS) {
    assert.equal(preset.isBuiltIn, true);
    assert.ok(preset.name.length > 0);
  }
});

test('applyPresetToConfig switches visualizer, lyrics, textAppearance, and audioEffects while preserving track meta and trim', () => {
  const current = cloneVisualizerConfig({
    ...DEFAULT_STUDIO_CONFIG,
    trackTitle: 'Midnight City (Live)',
    artistName: 'Studio Session',
    audioTrim: { startSec: 12.5, endSec: 64.0 },
  });

  const clubPreset = BUILTIN_STUDIO_PRESETS.find((p) => p.id === 'studio-neon-bass-club')!;
  const applied = applyPresetToConfig(current, clubPreset.config);

  assert.equal(applied.template, 'spectrum-bars');
  assert.equal(applied.paletteId, 'orchid-pulse');
  assert.equal(applied.lyricStyle, 'bold-impact');
  assert.equal(applied.textAppearance.fontWeight, 800);
  assert.equal(applied.textAppearance.letterSpacingPx, 2.0);
  assert.equal(applied.audioEffects.lowPassHz, 900);
  assert.equal(applied.audioEffects.gain, 1.45);
  assert.equal(applied.strobeEnabled, true);

  // Active song metadata & trim boundaries stay intact
  assert.equal(applied.trackTitle, 'Midnight City (Live)');
  assert.equal(applied.artistName, 'Studio Session');
  assert.deepEqual(applied.audioTrim, { startSec: 12.5, endSec: 64.0 });

  assert.equal(doesConfigMatchPreset(applied, clubPreset.config), true);
  assert.equal(doesConfigMatchPreset(current, clubPreset.config), false);
});

test('buildPresetGalleryEntries lists custom presets first followed by studio presets', () => {
  const custom: SavedVisualizerPreset = {
    id: 'custom-1',
    name: 'My Concert Look',
    updatedAt: 1700000000000,
    config: cloneVisualizerConfig({
      ...DEFAULT_STUDIO_CONFIG,
      template: 'neon-wave',
      audioEffects: { highPassHz: 60, lowPassHz: 14000, gain: 1.3 },
    }),
  };

  const entries = buildPresetGalleryEntries([custom]);
  assert.equal(entries.length, 1 + BUILTIN_STUDIO_PRESETS.length);
  assert.equal(entries[0].id, 'custom-1');
  assert.equal(entries[0].isBuiltIn, false);
  assert.equal(entries[1].isBuiltIn, true);
});

test('summarizePresetConfig formats visualizer, lyric weight, and audio effects concisely', () => {
  const clubPreset = BUILTIN_STUDIO_PRESETS.find((p) => p.id === 'studio-neon-bass-club')!;
  const summary = summarizePresetConfig(clubPreset.config);
  assert.equal(summary.templateName, 'Spectrum Columns');
  assert.equal(summary.lyricStyleLabel, 'Impact');
  assert.equal(summary.fontWeightLabel, 'ExtraBold');
  assert.match(summary.audioEffectsLabel, /20 Hz–900 Hz/);
  assert.match(summary.audioEffectsLabel, /1\.45×/);
});

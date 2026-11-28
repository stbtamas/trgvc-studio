import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPresetToConfig,
  buildPresetGalleryEntries,
  BUILTIN_STUDIO_PRESETS,
  doesConfigMatchPreset,
  filterStudioPresetsByCategory,
  filterStudioPresetsByLookCategory,
  groupStudioPresetsByCategory,
  groupStudioPresetsByLookCategory,
  PRESET_LOOK_CATEGORIES,
  STUDIO_PRESET_CATEGORIES,
  summarizePresetConfig,
} from './presetGallery';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import { cloneVisualizerConfig, type SavedVisualizerPreset } from './presetStorage';

test('BUILTIN_STUDIO_PRESETS provides curated distinct full studio configurations organized by category', () => {
  assert.ok(BUILTIN_STUDIO_PRESETS.length >= 4);
  assert.deepEqual(STUDIO_PRESET_CATEGORIES, ['Cinematic', 'Minimal', 'High Energy']);
  const ids = new Set(BUILTIN_STUDIO_PRESETS.map((p) => p.id));
  const templates = new Set(BUILTIN_STUDIO_PRESETS.map((p) => p.config.template));
  assert.equal(ids.size, BUILTIN_STUDIO_PRESETS.length);
  assert.equal(templates.size, BUILTIN_STUDIO_PRESETS.length);
  for (const preset of BUILTIN_STUDIO_PRESETS) {
    assert.equal(preset.isBuiltIn, true);
    assert.ok(preset.name.length > 0);
    assert.ok(STUDIO_PRESET_CATEGORIES.includes(preset.category));
  }

  const grouped = groupStudioPresetsByCategory(BUILTIN_STUDIO_PRESETS);
  assert.ok(grouped.Cinematic.length >= 2);
  assert.ok(grouped.Minimal.length >= 2);
  assert.ok(grouped['High Energy'].length >= 2);
  assert.equal(
    grouped.Cinematic.length + grouped.Minimal.length + grouped['High Energy'].length,
    BUILTIN_STUDIO_PRESETS.length
  );

  assert.deepEqual(
    filterStudioPresetsByCategory(BUILTIN_STUDIO_PRESETS, 'Cinematic').map((p) => p.id),
    [
      'studio-anamorphic-cinema',
      'studio-synthwave-sunset',
      'studio-aurora-score',
      'studio-starlight-odyssey',
    ]
  );
  assert.deepEqual(
    filterStudioPresetsByCategory(BUILTIN_STUDIO_PRESETS, 'Minimal').map((p) => p.id),
    [
      'studio-nocturne-halo',
      'studio-editorial-vinyl',
      'studio-sacred-meditation',
      'studio-horizon-minimal',
      'studio-orbital-calm',
    ]
  );
  assert.deepEqual(
    filterStudioPresetsByCategory(BUILTIN_STUDIO_PRESETS, 'High Energy').map((p) => p.id),
    [
      'studio-neon-bass-club',
      'studio-cyber-tunnel',
      'studio-tokyo-neon-rush',
      'studio-prism-festival',
      'studio-mirror-rave',
    ]
  );
  assert.equal(
    filterStudioPresetsByCategory(BUILTIN_STUDIO_PRESETS, 'all').length,
    BUILTIN_STUDIO_PRESETS.length
  );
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
  assert.equal(entries[0].category, 'Custom');
  assert.equal(entries[0].isBuiltIn, false);
  assert.equal(entries[1].isBuiltIn, true);
  assert.ok(STUDIO_PRESET_CATEGORIES.includes(entries[1].category as 'Cinematic' | 'Minimal' | 'High Energy'));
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

test('BUILTIN_STUDIO_PRESETS maps every studio look cleanly into Cinema, Modern, and Retro categories', () => {
  assert.deepEqual(PRESET_LOOK_CATEGORIES, ['Cinema', 'Modern', 'Retro']);
  const grouped = groupStudioPresetsByLookCategory(BUILTIN_STUDIO_PRESETS);
  assert.ok(grouped.Cinema.length >= 3);
  assert.ok(grouped.Modern.length >= 4);
  assert.ok(grouped.Retro.length >= 3);
  assert.equal(
    grouped.Cinema.length + grouped.Modern.length + grouped.Retro.length,
    BUILTIN_STUDIO_PRESETS.length
  );
  assert.equal(
    filterStudioPresetsByLookCategory(BUILTIN_STUDIO_PRESETS, 'Cinema').length,
    grouped.Cinema.length
  );
  assert.equal(
    filterStudioPresetsByLookCategory(BUILTIN_STUDIO_PRESETS, 'Modern').length,
    grouped.Modern.length
  );
  assert.equal(
    filterStudioPresetsByLookCategory(BUILTIN_STUDIO_PRESETS, 'Retro').length,
    grouped.Retro.length
  );
  assert.equal(
    filterStudioPresetsByLookCategory(BUILTIN_STUDIO_PRESETS, 'all').length,
    BUILTIN_STUDIO_PRESETS.length
  );
});

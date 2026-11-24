import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE_PRESETS } from '../constants/presets';
import {
  ALBUM_ART_PALETTE_ID,
  buildPaletteFromVibrantSwatches,
  computeStudioPaletteCssVars,
  hexToRgb,
  isValidPalettePreset,
  resolveActivePalette,
  rgbToHsl,
} from './albumArtPalette';

test('buildPaletteFromVibrantSwatches extracts primary, distinct secondary, and dark studio backdrop', () => {
  const palette = buildPaletteFromVibrantSwatches({
    Vibrant: { hex: '#FF2A85', population: 1200 },
    LightVibrant: { hex: '#3CE8FF', population: 900 },
    DarkMuted: { hex: '#1B1130', population: 3500 },
    Muted: { hex: '#7A589C', population: 600 },
  });

  assert.equal(palette.id, ALBUM_ART_PALETTE_ID);
  assert.equal(palette.text, '#F5F5F8');
  assert.notEqual(palette.primary, palette.secondary);

  const [, , bgL] = rgbToHsl(...hexToRgb(palette.background));
  const [, , surfL] = rgbToHsl(...hexToRgb(palette.surface));
  const [, , priL] = rgbToHsl(...hexToRgb(palette.primary));
  assert.ok(bgL <= 0.1, `Expected dark background lightness, got ${bgL}`);
  assert.ok(surfL > bgL && surfL <= 0.18, `Expected elevated surface lightness, got ${surfL}`);
  assert.ok(priL >= 0.5, `Expected legible accent lightness, got ${priL}`);
});

test('buildPaletteFromVibrantSwatches boosts overly dark swatches and synthesizes secondary for sparse/monochrome palettes', () => {
  const darkSingle = buildPaletteFromVibrantSwatches({
    DarkVibrant: { hex: '#181038', population: 500 },
  });

  const [, , priL] = rgbToHsl(...hexToRgb(darkSingle.primary));
  assert.ok(priL >= 0.5, `Expected boosted primary lightness on dark swatch, got ${priL}`);
  assert.notEqual(darkSingle.primary, darkSingle.secondary);
  assert.ok(isValidPalettePreset(darkSingle));

  const empty = buildPaletteFromVibrantSwatches(null);
  assert.equal(empty.id, ALBUM_ART_PALETTE_ID);
  assert.equal(empty.primary, PALETTE_PRESETS[0].primary);
});

test('resolveActivePalette returns extracted album art palette when syncWithAlbumArt is enabled', () => {
  const syncedPalette = buildPaletteFromVibrantSwatches({
    Vibrant: { hex: '#FF8A00', population: 950 },
    DarkMuted: { hex: '#281408', population: 2100 },
    LightVibrant: { hex: '#FFD166', population: 700 },
  });

  const activeWhenSynced = resolveActivePalette({
    paletteId: 'trgvc-nocturne',
    syncWithAlbumArt: true,
    customPalette: syncedPalette,
  });
  assert.equal(activeWhenSynced.id, ALBUM_ART_PALETTE_ID);
  assert.equal(activeWhenSynced.primary, syncedPalette.primary);

  const activeWhenDisabled = resolveActivePalette({
    paletteId: 'orchid-pulse',
    syncWithAlbumArt: false,
    customPalette: syncedPalette,
  });
  assert.equal(activeWhenDisabled.id, 'orchid-pulse');

  const activeWithoutExtractedPalette = resolveActivePalette({
    paletteId: 'nordic-ice',
    syncWithAlbumArt: true,
    customPalette: null,
  });
  assert.equal(activeWithoutExtractedPalette.id, 'nordic-ice');
});

test('isValidPalettePreset rejects invalid hex colors or incomplete objects', () => {
  assert.equal(isValidPalettePreset(null), false);
  assert.equal(
    isValidPalettePreset({
      id: ALBUM_ART_PALETTE_ID,
      name: 'Album Art Sync',
      background: 'not-a-hex',
      surface: '#111111',
      primary: '#00D8FF',
      secondary: '#E273EE',
      text: '#F5F5F8',
    }),
    false
  );
  assert.equal(isValidPalettePreset(PALETTE_PRESETS[0]), true);
});

test('computeStudioPaletteCssVars derives distinct dark and light studio backdrop colors with fallbacks', () => {
  const solarFlare = PALETTE_PRESETS.find((p) => p.id === 'solar-flare')!;
  const darkVars = computeStudioPaletteCssVars(solarFlare, 'dark');
  assert.equal(darkVars['--studio-palette-bg'], solarFlare.background);
  assert.equal(darkVars['--studio-palette-surface'], solarFlare.surface);
  assert.equal(darkVars['--studio-palette-primary'], solarFlare.primary);
  assert.equal(darkVars['--studio-palette-secondary'], solarFlare.secondary);
  const [, , darkWellL] = rgbToHsl(...hexToRgb(darkVars['--studio-palette-well']));
  assert.ok(darkWellL > 0 && darkWellL <= 0.06, `Expected deep dark well, got ${darkWellL}`);

  const lightVars = computeStudioPaletteCssVars(solarFlare, 'light');
  const [, , lightBgL] = rgbToHsl(...hexToRgb(lightVars['--studio-palette-bg']));
  const [, , lightWellL] = rgbToHsl(...hexToRgb(lightVars['--studio-palette-well']));
  assert.ok(lightBgL >= 0.94, `Expected airy light background, got ${lightBgL}`);
  assert.ok(lightWellL >= 0.88 && lightWellL < lightBgL, `Expected subtly deeper light well, got ${lightWellL}`);
  assert.equal(lightVars['--studio-palette-primary'], solarFlare.primary);

  const fallbackVars = computeStudioPaletteCssVars(null, 'dark');
  assert.equal(fallbackVars['--studio-palette-bg'], PALETTE_PRESETS[0].background);
  assert.equal(fallbackVars['--studio-palette-primary'], PALETTE_PRESETS[0].primary);
});

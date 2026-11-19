import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_OPEN_INSPECTOR_SECTIONS,
  DEFAULT_STUDIO_CONFIG,
  getFullStudioResetPatch,
  getSectionResetPatch,
  INSPECTOR_GROUPS,
  INSPECTOR_SECTIONS,
  isSectionModified,
  resolveSectionIdFromDomId,
} from './inspectorSections';
import type { VisualizerConfig } from '../types';

test('INSPECTOR_SECTIONS defines 11 titled sections organized into 4 category groups', () => {
  assert.equal(INSPECTOR_SECTIONS.length, 11);
  assert.equal(INSPECTOR_GROUPS.length, 4);
  const validGroups = new Set(INSPECTOR_GROUPS.map((g) => g.id));
  for (const section of INSPECTOR_SECTIONS) {
    assert.ok(section.title.trim().length > 0);
    assert.ok(section.description.trim().length > 15);
    assert.ok(section.domId.startsWith('section-'));
    assert.ok(validGroups.has(section.group), `Invalid group for ${section.id}`);
  }
  assert.equal(DEFAULT_OPEN_INSPECTOR_SECTIONS.audio, true);
  assert.equal(DEFAULT_OPEN_INSPECTOR_SECTIONS['audio-editor'], false);
  assert.equal(DEFAULT_OPEN_INSPECTOR_SECTIONS.beat, false);
});

test('isSectionModified detects changes accurately across sections including Pro Audio Editor', () => {
  const baseCtx = {
    duration: 20,
    isDemoTrack: true,
    hasBackgroundImage: false,
    hasPresetDraftOrSelection: false,
  };

  for (const section of INSPECTOR_SECTIONS) {
    assert.equal(
      isSectionModified(section.id, DEFAULT_STUDIO_CONFIG, baseCtx),
      false,
      `Expected ${section.id} to be unmodified by default`
    );
  }

  const modified: VisualizerConfig = {
    ...DEFAULT_STUDIO_CONFIG,
    template: 'neon-wave',
    aspectRatio: '9:16',
    paletteId: 'orchid-pulse',
    visualizerOffset: { x: 0.25, y: -0.1 },
    beatSensitivity: 1.8,
    audioEffects: { highPassHz: 320, lowPassHz: 14000, gain: 1.5 },
    audioMaster: {
      ...DEFAULT_STUDIO_CONFIG.audioMaster,
      bassDb: 4,
      compressor: 'broadcast',
      normalizePeak: true,
    },
    showLyrics: false,
    textAppearance: { fontWeight: 900, letterSpacingPx: 4, shadowIntensity: 1.5 },
    audioTrim: { startSec: 2, endSec: 15 },
    backgroundImage: { opacity: 0.6, blurPx: 8, fit: 'contain' },
  };

  assert.equal(isSectionModified('audio', modified, baseCtx), true);
  assert.equal(isSectionModified('audio-editor', modified, baseCtx), true);
  assert.equal(isSectionModified('templates', modified, baseCtx), true);
  assert.equal(isSectionModified('appearance', modified, baseCtx), true);
  assert.equal(isSectionModified('background', modified, baseCtx), true);
  assert.equal(isSectionModified('transform', modified, baseCtx), true);
  assert.equal(isSectionModified('beat', modified, baseCtx), true);
  assert.equal(isSectionModified('audio-effects', modified, baseCtx), true);
  assert.equal(isSectionModified('lyrics-style', modified, baseCtx), true);
  assert.equal(isSectionModified('text-appearance', modified, baseCtx), true);
  assert.equal(
    isSectionModified('presets', modified, { ...baseCtx, hasPresetDraftOrSelection: true }),
    true
  );
});

test('getSectionResetPatch restores only the targeted section without affecting others', () => {
  const modified: VisualizerConfig = {
    ...DEFAULT_STUDIO_CONFIG,
    template: 'mirror-matrix',
    aspectRatio: '1:1',
    beatSensitivity: 1.9,
    strobeEnabled: true,
    strobeIntensity: 0.45,
    bpmOverride: 140,
    visualizerOffset: { x: -0.3, y: 0.2 },
    audioEffects: { highPassHz: 500, lowPassHz: 8000, gain: 2.0 },
    audioMaster: { ...DEFAULT_STUDIO_CONFIG.audioMaster, bassDb: 5, fadeInSec: 2 },
  };

  assert.equal(
    isSectionModified(
      'beat',
      { ...DEFAULT_STUDIO_CONFIG, strobeEnabled: true },
      { duration: 20, isDemoTrack: true, hasBackgroundImage: false }
    ),
    true
  );

  const resetBeat: VisualizerConfig = {
    ...modified,
    ...getSectionResetPatch('beat'),
  };

  assert.equal(resetBeat.beatSensitivity, DEFAULT_STUDIO_CONFIG.beatSensitivity);
  assert.equal(resetBeat.strobeEnabled, false);
  assert.equal(resetBeat.strobeIntensity, DEFAULT_STUDIO_CONFIG.strobeIntensity);
  assert.equal(resetBeat.bpmOverride, null);
  // Other sections stay untouched
  assert.equal(resetBeat.template, 'mirror-matrix');
  assert.equal(resetBeat.aspectRatio, '1:1');
  assert.equal(resetBeat.visualizerOffset.x, -0.3);
  assert.equal(resetBeat.audioEffects.highPassHz, 500);
  assert.equal(resetBeat.audioMaster.bassDb, 5);

  const resetAudioEditor = {
    ...modified,
    ...getSectionResetPatch('audio-editor'),
  };
  assert.deepEqual(resetAudioEditor.audioMaster, DEFAULT_STUDIO_CONFIG.audioMaster);
  assert.equal(resetAudioEditor.template, 'mirror-matrix');
});

test('getFullStudioResetPatch resets all visual, beat, audio-effect, audio-master, and lyric sections cleanly', () => {
  const dirty: VisualizerConfig = {
    ...DEFAULT_STUDIO_CONFIG,
    template: 'tunnel-rings',
    aspectRatio: '9:16',
    exportResolution: '4k',
    syncWithAlbumArt: true,
    showLyrics: false,
    textAppearance: { fontWeight: 500, letterSpacingPx: 3, shadowIntensity: 0.4 },
    beatSensitivity: 1.9,
    audioTrim: { startSec: 4, endSec: 12 },
    audioMaster: { ...DEFAULT_STUDIO_CONFIG.audioMaster, volumeDb: 6, normalizePeak: true },
    trackTitle: 'Custom Edit',
  };

  const resetAll = {
    ...dirty,
    ...getFullStudioResetPatch(),
  };

  assert.equal(resetAll.template, DEFAULT_STUDIO_CONFIG.template);
  assert.equal(resetAll.aspectRatio, DEFAULT_STUDIO_CONFIG.aspectRatio);
  assert.equal(resetAll.exportResolution, DEFAULT_STUDIO_CONFIG.exportResolution);
  assert.equal(resetAll.syncWithAlbumArt, false);
  assert.equal(resetAll.showLyrics, true);
  assert.deepEqual(resetAll.textAppearance, DEFAULT_STUDIO_CONFIG.textAppearance);
  assert.deepEqual(resetAll.audioMaster, DEFAULT_STUDIO_CONFIG.audioMaster);
  assert.equal(resetAll.beatSensitivity, DEFAULT_STUDIO_CONFIG.beatSensitivity);
  assert.equal(resetAll.audioTrim.startSec, 0);
  assert.equal(resetAll.trackTitle, DEFAULT_STUDIO_CONFIG.trackTitle);
});

test('getSectionResetPatch restores text-appearance defaults without affecting other sections', () => {
  const modified: VisualizerConfig = {
    ...DEFAULT_STUDIO_CONFIG,
    lyricStyle: 'neon-outline',
    textAppearance: { fontWeight: 900, letterSpacingPx: 5, shadowIntensity: 1.8 },
  };
  const reset = { ...modified, ...getSectionResetPatch('text-appearance') };
  assert.deepEqual(reset.textAppearance, DEFAULT_STUDIO_CONFIG.textAppearance);
  assert.equal(reset.lyricStyle, 'neon-outline');
});

test('resolveSectionIdFromDomId maps section DOM ids back to accordion section ids', () => {
  assert.equal(resolveSectionIdFromDomId('section-audio'), 'audio');
  assert.equal(resolveSectionIdFromDomId('section-audio-editor'), 'audio-editor');
  assert.equal(resolveSectionIdFromDomId('section-templates'), 'templates');
  assert.equal(resolveSectionIdFromDomId('section-style'), 'appearance');
  assert.equal(resolveSectionIdFromDomId('section-beat'), 'beat');
  assert.equal(resolveSectionIdFromDomId('section-text-appearance'), 'text-appearance');
  assert.equal(resolveSectionIdFromDomId('unknown-section'), null);
});

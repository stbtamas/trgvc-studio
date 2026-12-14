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
  resolveGroupIdForSection,
  resolveSectionIdFromDomId,
} from './inspectorSections';
import type { VisualizerConfig } from '../types';

test('INSPECTOR_SECTIONS defines 13 titled sections organized into 6 clear workspace categories', () => {
  assert.equal(INSPECTOR_SECTIONS.length, 13);
  assert.equal(INSPECTOR_GROUPS.length, 6);
  const validGroups = new Set(INSPECTOR_GROUPS.map((g) => g.id));
  for (const section of INSPECTOR_SECTIONS) {
    assert.ok(section.title.trim().length > 0);
    assert.ok(section.description.trim().length > 15);
    assert.ok(section.domId.startsWith('section-'));
    assert.ok(validGroups.has(section.group), `Invalid group for ${section.id}`);
  }
  assert.equal(DEFAULT_OPEN_INSPECTOR_SECTIONS.templates, true);
  assert.equal(DEFAULT_OPEN_INSPECTOR_SECTIONS['lighting-motion'], true);
  assert.equal(DEFAULT_OPEN_INSPECTOR_SECTIONS.appearance, true);
  assert.equal(DEFAULT_OPEN_INSPECTOR_SECTIONS.audio, true);
  assert.equal(DEFAULT_OPEN_INSPECTOR_SECTIONS['audio-editor'], false);
  assert.equal(DEFAULT_OPEN_INSPECTOR_SECTIONS.beat, false);
});

test('isSectionModified detects changes accurately across all 12 sections including Glow & Motion Blur', () => {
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
    outerGlowIntensity: 1.65,
    motionBlur: 0.6,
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
    cinemaFx: {
      ...DEFAULT_STUDIO_CONFIG.cinemaFx!,
      vignette: 0.55,
      letterbox: '2.35:1',
    },
  };

  assert.equal(isSectionModified('audio', modified, baseCtx), true);
  assert.equal(isSectionModified('audio-editor', modified, baseCtx), true);
  assert.equal(isSectionModified('templates', modified, baseCtx), true);
  assert.equal(isSectionModified('lighting-motion', modified, baseCtx), true);
  assert.equal(isSectionModified('cinema-fx', modified, baseCtx), true);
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
    outerGlowIntensity: 1.8,
    motionBlurEnabled: false,
    motionBlur: 0.7,
    glowBloomEnabled: false,
    glowBloomIntensity: 1.25,
    chromaticAberrationEnabled: true,
    aspectRatio: '1:1',
    beatSensitivity: 1.9,
    strobeEnabled: true,
    strobeIntensity: 0.45,
    bpmOverride: 140,
    visualizerOffset: { x: -0.3, y: 0.2 },
    audioEffects: { highPassHz: 500, lowPassHz: 8000, gain: 2.0 },
    audioMaster: { ...DEFAULT_STUDIO_CONFIG.audioMaster, bassDb: 5, fadeInSec: 2 },
  };

  const resetLighting: VisualizerConfig = {
    ...modified,
    ...getSectionResetPatch('lighting-motion'),
  };
  assert.equal(resetLighting.outerGlowIntensity, DEFAULT_STUDIO_CONFIG.outerGlowIntensity);
  assert.equal(resetLighting.motionBlurEnabled, DEFAULT_STUDIO_CONFIG.motionBlurEnabled);
  assert.equal(resetLighting.motionBlur, DEFAULT_STUDIO_CONFIG.motionBlur);
  assert.equal(resetLighting.glowBloomEnabled, DEFAULT_STUDIO_CONFIG.glowBloomEnabled);
  assert.equal(resetLighting.glowBloomIntensity, DEFAULT_STUDIO_CONFIG.glowBloomIntensity);
  assert.equal(
    resetLighting.chromaticAberrationEnabled,
    DEFAULT_STUDIO_CONFIG.chromaticAberrationEnabled
  );
  assert.equal(resetLighting.template, 'mirror-matrix');
  assert.equal(resetLighting.beatSensitivity, 1.9);

  const resetBeat: VisualizerConfig = {
    ...modified,
    ...getSectionResetPatch('beat'),
  };

  assert.equal(resetBeat.beatSensitivity, DEFAULT_STUDIO_CONFIG.beatSensitivity);
  assert.equal(resetBeat.strobeEnabled, false);
  assert.equal(resetBeat.strobeIntensity, DEFAULT_STUDIO_CONFIG.strobeIntensity);
  assert.equal(resetBeat.bpmOverride, null);
  assert.equal(resetBeat.template, 'mirror-matrix');
  assert.equal(resetBeat.outerGlowIntensity, 1.8);
  assert.equal(resetBeat.motionBlur, 0.7);
  assert.equal(resetBeat.audioMaster.bassDb, 5);

  const resetAudioEditor = {
    ...modified,
    ...getSectionResetPatch('audio-editor'),
  };
  assert.deepEqual(resetAudioEditor.audioMaster, DEFAULT_STUDIO_CONFIG.audioMaster);
  assert.equal(resetAudioEditor.template, 'mirror-matrix');
});

test('getFullStudioResetPatch resets all visual, glow/blur, beat, audio, and lyric sections cleanly', () => {
  const dirty: VisualizerConfig = {
    ...DEFAULT_STUDIO_CONFIG,
    template: 'tunnel-rings',
    outerGlowIntensity: 1.9,
    motionBlurEnabled: false,
    motionBlur: 0.8,
    glowBloomEnabled: false,
    glowBloomIntensity: 1.35,
    chromaticAberrationEnabled: true,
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
  assert.equal(resetAll.outerGlowIntensity, DEFAULT_STUDIO_CONFIG.outerGlowIntensity);
  assert.equal(resetAll.motionBlurEnabled, DEFAULT_STUDIO_CONFIG.motionBlurEnabled);
  assert.equal(resetAll.motionBlur, DEFAULT_STUDIO_CONFIG.motionBlur);
  assert.equal(resetAll.glowBloomEnabled, DEFAULT_STUDIO_CONFIG.glowBloomEnabled);
  assert.equal(resetAll.glowBloomIntensity, DEFAULT_STUDIO_CONFIG.glowBloomIntensity);
  assert.equal(
    resetAll.chromaticAberrationEnabled,
    DEFAULT_STUDIO_CONFIG.chromaticAberrationEnabled
  );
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

test('resolveSectionIdFromDomId and resolveGroupIdForSection map cleanly', () => {
  assert.equal(resolveSectionIdFromDomId('section-audio'), 'audio');
  assert.equal(resolveSectionIdFromDomId('section-audio-editor'), 'audio-editor');
  assert.equal(resolveSectionIdFromDomId('section-templates'), 'templates');
  assert.equal(resolveSectionIdFromDomId('section-lighting-motion'), 'lighting-motion');
  assert.equal(resolveSectionIdFromDomId('section-cinema-fx'), 'cinema-fx');
  assert.equal(resolveSectionIdFromDomId('section-style'), 'appearance');
  assert.equal(resolveSectionIdFromDomId('section-beat'), 'beat');
  assert.equal(resolveSectionIdFromDomId('section-text-appearance'), 'text-appearance');
  assert.equal(resolveSectionIdFromDomId('unknown-section'), null);

  assert.equal(resolveGroupIdForSection('templates'), 'templates');
  assert.equal(resolveGroupIdForSection('appearance'), 'stage');
  assert.equal(resolveGroupIdForSection('background'), 'stage');
  assert.equal(resolveGroupIdForSection('transform'), 'stage');
  assert.equal(resolveGroupIdForSection('lighting-motion'), 'effects');
  assert.equal(resolveGroupIdForSection('cinema-fx'), 'effects');
  assert.equal(resolveGroupIdForSection('audio-editor'), 'audio');
  assert.equal(resolveGroupIdForSection('beat'), 'audio');
  assert.equal(resolveGroupIdForSection('text-appearance'), 'lyrics');
  assert.equal(resolveGroupIdForSection('presets'), 'presets');
});

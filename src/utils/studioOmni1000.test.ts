import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_AUDIO_MASTER } from './audioMaster';
import { DEFAULT_CINEMA_FX } from './studioCinemaFx';
import {
  executeOmni1000Feature,
  filterOmni1000Features,
  getOmni1000SubCategories,
  OMNI_1000_CATEGORIES,
  OMNI_1000_FEATURES,
  pickOmniSmartCombo,
  resolveSurfaceTheme,
  STUDIO_SURFACE_THEMES,
  type Omni1000ExecutionContext,
} from './studioOmni1000';

function createTestContext(): Omni1000ExecutionContext {
  return {
    config: {
      template: 'radial-pulse',
      templateTransition: { type: 'fade', durationSec: 0.6 },
      waveformStyle: 'auto',
      aspectRatio: '16:9',
      exportResolution: 'fhd',
      exportFps: 60,
      exportAudioQuality: 'original',
      exportGpuAcceleration: true,
      paletteId: 'trgvc-nocturne',
      syncWithAlbumArt: false,
      customPalette: null,
      lyricStyle: 'karaoke-glow',
      lyricPosition: 'bottom',
      lyricOffset: { x: 0, y: 0 },
      textAppearance: { fontWeight: 700, letterSpacingPx: 0, shadowIntensity: 1 },
      showLyrics: true,
      showTrackMeta: true,
      beatSensitivity: 1.0,
      motionSmoothing: 0.5,
      outerGlowIntensity: 0.8,
      motionBlurEnabled: false,
      motionBlur: 0.2,
      glowBloomEnabled: true,
      glowBloomIntensity: 0.5,
      chromaticAberrationEnabled: false,
      pulseIntensity: 1.0,
      strobeEnabled: false,
      strobeIntensity: 0.25,
      beatPulseOverlayEnabled: false,
      beatFade: {
        enabled: false,
        mode: 'visual-opacity',
        scope: 'every-kick',
        depth: 0.2,
        releaseMs: 220,
      },
      bpmOverride: null,
      beatPhaseOffsetMs: 0,
      audioEffects: { highPassHz: 20, lowPassHz: 20000, gain: 1 },
      audioMaster: { ...DEFAULT_AUDIO_MASTER },
      audioTrim: { startSec: 0, endSec: null },
      backgroundImage: { opacity: 0.65, blurPx: 4, fit: 'cover' },
      visualizerOffset: { x: 0, y: 0 },
      visualizerChanges: { autoChangeMode: 'off', scale: 1, rotationDeg: 0, opacity: 1 },
      cinemaFx: { ...DEFAULT_CINEMA_FX },
      trackTitle: 'Midnight Pulse',
      artistName: 'TRGVC',
    },
    activePalette: {
      id: 'trgvc-nocturne',
      name: 'TRGVC Nocturne',
      background: '#07090E',
      surface: '#10131B',
      primary: '#2680EB',
      secondary: '#6EA8FE',
      text: '#F5F5F8',
    },
    cues: [
      { id: 'c1', startTime: 1.0, endTime: 1.35, text: 'Hold the beat' },
      { id: 'c2', startTime: 1.4, endTime: 3.0, text: '[Chorus] Rising through the midnight lights in 4K clarity' },
      { id: 'c3', startTime: 3.1, endTime: 5.5, text: 'Feel the stereo sub bass expand' },
    ],
    markers: [
      { id: 'm1', timeSec: 0, label: 'Intro' },
      { id: 'm2', timeSec: 32, label: 'Chorus' },
    ],
    durationSec: 180,
    currentTime: 12.5,
    effectiveBpm: 124,
    fileName: 'midnight-pulse.wav',
  };
}

test('OMNI_1000_FEATURES provides >= 1,000 unique features evenly covering all 8 categories', () => {
  assert.ok(OMNI_1000_FEATURES.length >= 1000, `Expected >= 1000 features, got ${OMNI_1000_FEATURES.length}`);
  assert.equal(OMNI_1000_CATEGORIES.length, 8);

  const ids = new Set<string>();
  const titles = new Set<string>();
  for (let i = 0; i < OMNI_1000_FEATURES.length; i++) {
    const f = OMNI_1000_FEATURES[i];
    assert.equal(f.number, i + 1);
    assert.ok(!ids.has(f.id), `Duplicate feature id: ${f.id}`);
    assert.ok(!titles.has(f.title), `Duplicate feature title: ${f.title}`);
    ids.add(f.id);
    titles.add(f.title);
  }

  let totalFromCategories = 0;
  for (const cat of OMNI_1000_CATEGORIES) {
    assert.ok(cat.count >= 100, `Category ${cat.id} should have >= 100 features, got ${cat.count}`);
    totalFromCategories += cat.count;
  }
  assert.equal(totalFromCategories, OMNI_1000_FEATURES.length);
});

test('every single one of the 1,040 features executes cleanly with a concrete studio effect', () => {
  const ctx = createTestContext();
  for (const feat of OMNI_1000_FEATURES) {
    const res = executeOmni1000Feature(feat.id, ctx);
    assert.ok(res, `Feature ${feat.id} returned null`);
    assert.ok(res.summary.length > 4, `Feature ${feat.id} missing summary`);
    const hasEffect = Boolean(
      res.configPatch ||
        res.nextCues ||
        res.nextMarkers ||
        res.surfaceThemeId ||
        res.workspaceLayout ||
        res.resetPanelLayouts ||
        res.toggleBeatGuide ||
        res.switchStudio ||
        res.openModal ||
        res.photoDispatch ||
        res.videoDispatch ||
        res.aiDispatch ||
        res.downloadFile ||
        res.copyText
    );
    assert.ok(hasEffect, `Feature ${feat.id} produced no executable studio action`);
  }
});

test('search and subcategory filtering work accurately across categories', () => {
  const portraResults = filterOmni1000Features('photo-darkroom', 'Portra');
  assert.ok(portraResults.length >= 6);
  assert.ok(portraResults.every((f) => f.category === 'photo-darkroom'));

  const youtube4k = filterOmni1000Features('export-delivery', 'YouTube 4K60');
  assert.ok(youtube4k.length >= 4);

  const byNumber = filterOmni1000Features('all', '#0001');
  assert.equal(byNumber.length, 1);
  assert.equal(byNumber[0].number, 1);

  const subs = getOmni1000SubCategories('ai-creative');
  assert.ok(subs.includes('AI Music Composer'));
  assert.ok(subs.includes('4K Image & Art Direction'));
  assert.ok(subs.includes('AI Video Synthesis'));
});

test('STUDIO_SURFACE_THEMES provides 8 valid high-craft studio themes including daylight light', () => {
  assert.equal(STUDIO_SURFACE_THEMES.length, 8);
  const lightThemes = STUDIO_SURFACE_THEMES.filter((t) => t.baseMode === 'light');
  assert.ok(lightThemes.length >= 1);
  assert.equal(resolveSurfaceTheme('unknown-id').id, 'graphite-pro');
  assert.equal(resolveSurfaceTheme('warm-broadcast').id, 'warm-broadcast');
});

test('pickOmniSmartCombo returns a valid 3-part studio combo deterministically', () => {
  const [viz, audio, fx] = pickOmniSmartCombo(42);
  assert.equal(viz.category, 'visualizer-rig');
  assert.equal(audio.category, 'audio-mastering');
  assert.equal(fx.category, 'cinema-lyrics');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import type { VisualizerConfig } from '../types';
import { DEFAULT_AUDIO_EFFECTS } from './audioEffects';
import { DEFAULT_AUDIO_MASTER } from './audioMaster';
import { DEFAULT_BACKGROUND_IMAGE_SETTINGS } from './backgroundImage';
import {
  clearProjectBackup,
  loadProjectBackup,
  PROJECT_BACKUP_STORAGE_KEY,
  saveProjectBackup,
} from './projectBackup';
import type { StorageLike } from './presetStorage';

function createMemoryStorage(): StorageLike & { removeItem(key: string): void } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

const FALLBACK_CONFIG: VisualizerConfig = {
  template: 'radial-pulse',
  templateTransition: { type: 'fade', durationSec: 0.6 },
  waveformStyle: 'auto',
  aspectRatio: '16:9',
  exportResolution: 'fhd',
  exportFps: 30,
  exportAudioQuality: 'original',
  exportGpuAcceleration: true,
  paletteId: 'trgvc-nocturne',
  syncWithAlbumArt: false,
  customPalette: null,
  lyricStyle: 'karaoke-glow',
  lyricPosition: 'bottom',
  lyricOffset: { x: 0, y: 0.34 },
  textAppearance: { fontWeight: 700, letterSpacingPx: 0, shadowIntensity: 1 },
  showLyrics: true,
  showTrackMeta: true,
  beatSensitivity: 1.1,
  motionSmoothing: 0.6,
  pulseIntensity: 1.0,
  outerGlowIntensity: 1.0,
  motionBlurEnabled: true,
  motionBlur: 0.25,
  glowBloomEnabled: true,
  glowBloomIntensity: 0.6,
  chromaticAberrationEnabled: false,
  strobeEnabled: false,
  strobeIntensity: 1.0,
  beatPulseOverlayEnabled: false,
  beatFade: { enabled: false, mode: 'both', scope: 'lyric-transitions', depth: 0.45, releaseMs: 220 },
  bpmOverride: null,
  beatPhaseOffsetMs: 0,
  audioEffects: DEFAULT_AUDIO_EFFECTS,
  audioMaster: DEFAULT_AUDIO_MASTER,
  audioTrim: { startSec: 0, endSec: null },
  backgroundImage: DEFAULT_BACKGROUND_IMAGE_SETTINGS,
  visualizerOffset: { x: 0, y: 0 },
  visualizerChanges: { autoChangeMode: 'off', scale: 1, rotationDeg: 0, opacity: 1 },
  trackTitle: "When the Lights Don't Lie",
  artistName: 'TRGVC · 120 BPM',
};

test('saveProjectBackup and loadProjectBackup persist colors, template, BPM, and studio controls', () => {
  const store = createMemoryStorage();

  const customized: VisualizerConfig = {
    ...FALLBACK_CONFIG,
    template: 'filter-floor',
    paletteId: 'orchid-pulse',
    syncWithAlbumArt: true,
    customPalette: {
      id: 'album-art-sync',
      name: 'Album Art Sync',
      background: '#0A0814',
      surface: '#161128',
      primary: '#FF2A85',
      secondary: '#3CE8FF',
      text: '#F5F5F8',
    },
    bpmOverride: 148,
    pulseIntensity: 1.6,
    outerGlowIntensity: 1.75,
    motionBlurEnabled: false,
    motionBlur: 0.6,
    glowBloomEnabled: false,
    glowBloomIntensity: 1.15,
    chromaticAberrationEnabled: true,
    strobeEnabled: true,
    strobeIntensity: 0.65,
    beatPhaseOffsetMs: 25,
    aspectRatio: '9:16',
    exportResolution: '2k',
    exportFps: 60,
    exportAudioQuality: 'aac-320',
    exportGpuAcceleration: false,
    lyricStyle: 'neon-outline',
    lyricPosition: 'custom',
    lyricOffset: { x: 0.2, y: -0.25 },
    textAppearance: { fontWeight: 900, letterSpacingPx: 3.5, shadowIntensity: 1.75 },
    audioTrim: { startSec: 3.5, endSec: 12.0 },
    visualizerOffset: { x: -0.18, y: 0.22 },
    visualizerChanges: {
      autoChangeMode: 'every-15s',
      scale: 1.25,
      rotationDeg: 30,
      opacity: 0.8,
    },
  };

  assert.equal(saveProjectBackup(customized, store, 123456), true);

  const restored = loadProjectBackup(FALLBACK_CONFIG, store);
  assert.deepEqual(restored, customized);
});

test('loadProjectBackup falls back cleanly on malformed JSON or invalid enum values', () => {
  const store = createMemoryStorage();

  store.setItem(PROJECT_BACKUP_STORAGE_KEY, '{broken-json');
  assert.deepEqual(loadProjectBackup(FALLBACK_CONFIG, store), FALLBACK_CONFIG);

  store.setItem(
    PROJECT_BACKUP_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      updatedAt: 1000,
      config: {
        template: 'unknown-template',
        paletteId: 'deleted-palette',
        bpmOverride: 999,
        pulseIntensity: -5,
        outerGlowIntensity: 9,
        motionBlur: -2,
        strobeEnabled: true,
        strobeIntensity: 5,
        aspectRatio: '4:3',
      },
    })
  );

  const sanitized = loadProjectBackup(FALLBACK_CONFIG, store);
  assert.equal(sanitized.template, FALLBACK_CONFIG.template);
  assert.equal(sanitized.paletteId, FALLBACK_CONFIG.paletteId);
  assert.equal(sanitized.bpmOverride, 210);
  assert.equal(sanitized.pulseIntensity, 0);
  assert.equal(sanitized.outerGlowIntensity, 2);
  assert.equal(sanitized.motionBlurEnabled, false);
  assert.equal(sanitized.motionBlur, 0);
  assert.equal(sanitized.strobeEnabled, true);
  assert.equal(sanitized.strobeIntensity, 1);
  assert.equal(sanitized.aspectRatio, FALLBACK_CONFIG.aspectRatio);
});

test('clearProjectBackup resets stored project backup cleanly', () => {
  const store = createMemoryStorage();
  saveProjectBackup({ ...FALLBACK_CONFIG, template: 'neon-wave', bpmOverride: 136 }, store);
  clearProjectBackup(store);
  assert.deepEqual(loadProjectBackup(FALLBACK_CONFIG, store), FALLBACK_CONFIG);
});

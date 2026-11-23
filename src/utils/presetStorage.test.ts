import test from 'node:test';
import assert from 'node:assert/strict';
import type { VisualizerConfig } from '../types';
import { DEFAULT_AUDIO_EFFECTS } from './audioEffects';
import { DEFAULT_AUDIO_MASTER } from './audioMaster';
import {
  cloneVisualizerConfig,
  deletePreset,
  PRESET_STORAGE_KEY,
  readSavedPresets,
  savePreset,
  type StorageLike,
} from './presetStorage';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
  };
}

const SAMPLE_CONFIG: VisualizerConfig = {
  template: 'neon-wave',
  templateTransition: { type: 'fade', durationSec: 0.6 },
  waveformStyle: 'auto',
  aspectRatio: '9:16',
  exportResolution: '4k',
  exportFps: 60,
  exportAudioQuality: 'original',
  exportGpuAcceleration: true,
  paletteId: 'nordic-ice',
  syncWithAlbumArt: false,
  customPalette: null,
  lyricStyle: 'bold-impact',
  lyricPosition: 'center',
  lyricOffset: { x: 0, y: 0 },
  textAppearance: { fontWeight: 700, letterSpacingPx: 0, shadowIntensity: 1 },
  showLyrics: true,
  showTrackMeta: false,
  beatSensitivity: 1.5,
  motionSmoothing: 0.45,
  pulseIntensity: 1.35,
  outerGlowIntensity: 1.4,
  motionBlurEnabled: true,
  motionBlur: 0.35,
  glowBloomEnabled: true,
  glowBloomIntensity: 0.85,
  chromaticAberrationEnabled: true,
  strobeEnabled: true,
  strobeIntensity: 0.75,
  beatPulseOverlayEnabled: false,
  beatFade: { enabled: false, mode: 'both', scope: 'lyric-transitions', depth: 0.45, releaseMs: 220 },
  bpmOverride: 132,
  beatPhaseOffsetMs: -45,
  audioEffects: { highPassHz: 120, lowPassHz: 9000, gain: 1.4 },
  audioMaster: DEFAULT_AUDIO_MASTER,
  audioTrim: { startSec: 2, endSec: 14 },
  backgroundImage: { opacity: 0.65, blurPx: 4, fit: 'cover' },
  visualizerOffset: { x: 0.12, y: -0.15 },
  visualizerChanges: { autoChangeMode: 'every-16-beats', scale: 1.15, rotationDeg: -15, opacity: 0.9 },
  trackTitle: 'Night Drive',
  artistName: 'Synth Unit',
};

test('savePreset persists VisualizerConfig to storage and rejects empty names', () => {
  const store = createMemoryStorage();

  assert.equal(savePreset('   ', SAMPLE_CONFIG, store), null);

  const result = savePreset('Club Neon', SAMPLE_CONFIG, store, 1000);
  assert.ok(result);
  assert.equal(result.saved.name, 'Club Neon');
  assert.equal(result.presets.length, 1);

  const reloaded = readSavedPresets(store);
  assert.equal(reloaded.length, 1);
  assert.deepEqual(reloaded[0].config, SAMPLE_CONFIG);
});

test('savePreset updates existing preset by case-insensitive name and deletePreset removes it', () => {
  const store = createMemoryStorage();
  const first = savePreset('Club Neon', SAMPLE_CONFIG, store, 1000);
  assert.ok(first);

  const updatedConfig: VisualizerConfig = {
    ...SAMPLE_CONFIG,
    template: 'kinetic-vinyl',
    audioEffects: DEFAULT_AUDIO_EFFECTS,
  };
  const second = savePreset('club neon', updatedConfig, store, 2000);
  assert.ok(second);
  assert.equal(second.presets.length, 1);
  assert.equal(second.presets[0].id, first.saved.id);
  assert.equal(second.presets[0].config.template, 'kinetic-vinyl');

  const afterDelete = deletePreset(first.saved.id, store);
  assert.equal(afterDelete.length, 0);
  assert.deepEqual(readSavedPresets(store), []);
});

test('readSavedPresets handles malformed JSON gracefully and cloneVisualizerConfig isolates mutations', () => {
  const store = createMemoryStorage();
  store.setItem(PRESET_STORAGE_KEY, '{not-valid-json');
  assert.deepEqual(readSavedPresets(store), []);

  const cloned = cloneVisualizerConfig(SAMPLE_CONFIG);
  cloned.audioEffects.gain = 2.8;
  assert.equal(SAMPLE_CONFIG.audioEffects.gain, 1.4);
});

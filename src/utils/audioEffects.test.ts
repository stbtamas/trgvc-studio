import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AUDIO_EFFECTS,
  formatFrequencyHz,
  isDefaultAudioEffects,
  normalizeAudioEffects,
} from './audioEffects';

test('normalizeAudioEffects clamps values and preserves minimum frequency separation', () => {
  const clampedGain = normalizeAudioEffects(DEFAULT_AUDIO_EFFECTS, { gain: 10 });
  assert.equal(clampedGain.gain, 3.0);

  const lowGain = normalizeAudioEffects(DEFAULT_AUDIO_EFFECTS, { gain: 0.01 });
  assert.equal(lowGain.gain, 0.2);

  // Pushing high-pass above low-pass nudges low-pass up by minGapHz (100)
  const pushedUp = normalizeAudioEffects(
    { highPassHz: 300, lowPassHz: 600, gain: 1.0 },
    { highPassHz: 550 }
  );
  assert.equal(pushedUp.highPassHz, 550);
  assert.equal(pushedUp.lowPassHz, 650);

  // Pushing low-pass below high-pass nudges high-pass down by minGapHz (100)
  const pushedDown = normalizeAudioEffects(
    { highPassHz: 900, lowPassHz: 2000, gain: 1.0 },
    { lowPassHz: 850 }
  );
  assert.equal(pushedDown.lowPassHz, 850);
  assert.equal(pushedDown.highPassHz, 750);
});

test('isDefaultAudioEffects detects default vs modified effects', () => {
  assert.equal(isDefaultAudioEffects(DEFAULT_AUDIO_EFFECTS), true);
  assert.equal(isDefaultAudioEffects({ ...DEFAULT_AUDIO_EFFECTS, lowPassHz: 8000 }), false);
});

test('formatFrequencyHz formats Hz and kHz cleanly', () => {
  assert.equal(formatFrequencyHz(20), '20 Hz');
  assert.equal(formatFrequencyHz(450), '450 Hz');
  assert.equal(formatFrequencyHz(1200), '1.2 kHz');
  assert.equal(formatFrequencyHz(20000), '20.0 kHz');
});

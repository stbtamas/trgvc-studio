import test from 'node:test';
import assert from 'node:assert/strict';
import { createTapTempoState, recordTapTempo } from './tapTempo';

test('recordTapTempo computes accurate BPM after two or more taps at 120 BPM', () => {
  let state = createTapTempoState();
  state = recordTapTempo(state, 1000);
  assert.equal(state.bpm, null);
  assert.equal(state.timestampsMs.length, 1);

  state = recordTapTempo(state, 1500);
  assert.equal(state.bpm, 120);

  state = recordTapTempo(state, 2000);
  assert.equal(state.bpm, 120);
});

test('recordTapTempo resets tap window after pause exceeding resetGapMs and clamps range', () => {
  let state = createTapTempoState();
  state = recordTapTempo(state, 1000);
  state = recordTapTempo(state, 1500);
  assert.equal(state.bpm, 120);

  // Long pause (> 2200ms) starts fresh tap sequence
  state = recordTapTempo(state, 5000);
  assert.equal(state.bpm, null);
  assert.equal(state.timestampsMs.length, 1);

  // Fast 200ms interval -> 300 BPM clamped to 210 max
  state = recordTapTempo(state, 5200);
  assert.equal(state.bpm, 210);
});

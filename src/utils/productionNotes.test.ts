import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendTimecodedNoteLine,
  computeChecklistProgress,
  createDefaultProductionNotes,
  exportProductionNotesMarkdown,
  formatTimecodeStamp,
} from './productionNotes';

test('computeChecklistProgress calculates completion counts and percentage cleanly', () => {
  const state = createDefaultProductionNotes();
  assert.ok(state.items.length >= 6);

  const initial = computeChecklistProgress(state.items);
  assert.equal(initial.completed, 0);
  assert.equal(initial.percent, 0);

  const halfDone = state.items.map((item, idx) => ({
    ...item,
    done: idx < Math.floor(state.items.length / 2),
  }));
  const mid = computeChecklistProgress(halfDone);
  assert.equal(mid.completed, Math.floor(state.items.length / 2));
  assert.ok(mid.percent >= 40 && mid.percent <= 60);

  const empty = computeChecklistProgress([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.percent, 0);
});

test('formatTimecodeStamp and appendTimecodedNoteLine format timestamps reliably', () => {
  assert.equal(formatTimecodeStamp(0), '[00:00.0]');
  assert.equal(formatTimecodeStamp(65.9), '[01:05.9]');
  assert.equal(formatTimecodeStamp(-12), '[00:00.0]');

  const first = appendTimecodedNoteLine('', 42.3, 'Chorus drop');
  assert.equal(first, '[00:42.3] Chorus drop');

  const second = appendTimecodedNoteLine(first, 125.1, 'Check vocal limiter');
  assert.equal(second, '[00:42.3] Chorus drop\n[02:05.1] Check vocal limiter');
});

test('exportProductionNotesMarkdown includes checklist progress, metadata, and timestamped notes', () => {
  const state = createDefaultProductionNotes();
  state.items[0].done = true;
  state.notes = '[00:30.0] Tighten sub bass';

  const md = exportProductionNotesMarkdown({
    projectName: 'Midnight Signal',
    trackTitle: 'Midnight Signal (Master)',
    artistName: 'TRGVC',
    state,
  });

  assert.match(md, /# Midnight Signal — Production Checklist & Notes/);
  assert.match(md, /Midnight Signal \(Master\)/);
  assert.match(md, /- \[x\] /);
  assert.match(md, /\[00:30\.0\] Tighten sub bass/);
});

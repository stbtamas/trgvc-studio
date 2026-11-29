import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeAdjacentLyricGaps,
  DEFAULT_SMART_MERGE_GAP_SEC,
  mergeSingleAdjacentPair,
  smartJoinLyricTexts,
  smartMergeAdjacentCues,
} from './lyricSmartMerge';
import { DEMO_LYRICS } from './demoAudio';
import type { LyricCue } from '../types';

test('smartMergeAdjacentCues merges adjacent cues with gaps strictly under 0.5s and leaves >=0.5s untouched', () => {
  const cues: LyricCue[] = [
    { id: 'c1', startTime: 0.0, endTime: 2.0, text: 'Hold the signal' },
    { id: 'c2', startTime: 2.25, endTime: 4.1, text: 'through the night' }, // 0.25s gap -> merge
    { id: 'c3', startTime: 4.6, endTime: 6.5, text: 'Wait for morning' }, // exactly 0.50s gap -> keep separate
    { id: 'c4', startTime: 6.99, endTime: 8.2, text: 'light to break' }, // 0.49s gap -> merge
    { id: 'c5', startTime: 9.0, endTime: 10.5, text: 'Final line' }, // 0.80s gap -> keep separate
  ];

  const res = smartMergeAdjacentCues(cues);
  assert.equal(DEFAULT_SMART_MERGE_GAP_SEC, 0.5);
  assert.equal(res.mergedPairCount, 2);
  assert.equal(res.mergedGroupCount, 2);
  assert.equal(res.cues.length, 3);

  assert.equal(res.cues[0].id, 'c1');
  assert.equal(res.cues[0].startTime, 0.0);
  assert.equal(res.cues[0].endTime, 4.1);
  assert.equal(res.cues[0].text, 'Hold the signal through the night');

  assert.equal(res.cues[1].id, 'c3');
  assert.equal(res.cues[1].startTime, 4.6);
  assert.equal(res.cues[1].endTime, 8.2);
  assert.equal(res.cues[1].text, 'Wait for morning light to break');

  assert.equal(res.cues[2].id, 'c5');
  assert.equal(res.cues[2].text, 'Final line');
});

test('smartMergeAdjacentCues enforces readability limits so long chains do not become unreadable blobs', () => {
  // DEMO_LYRICS has 5 cues separated by 0.20s gaps each (~34-43 chars, ~3.6-3.8s each)
  const analysis = analyzeAdjacentLyricGaps(DEMO_LYRICS);
  assert.equal(analysis.totalTightGaps, 4);
  assert.equal(analysis.mergeablePairCount, 2);
  assert.equal(analysis.projectedCueCount, 3);

  const merged = smartMergeAdjacentCues(DEMO_LYRICS);
  assert.equal(merged.cues.length, 3);
  assert.equal(merged.mergedPairCount, 2);
  assert.equal(merged.skippedForReadabilityCount, 2);
  // Every merged cue stays concise and comfortable to read
  for (const cue of merged.cues) {
    assert.ok(cue.text.length <= 90, `Expected <= 90 chars, got ${cue.text.length}`);
    assert.ok(cue.endTime - cue.startTime <= 8.5, `Expected <= 8.5s, got ${cue.endTime - cue.startTime}`);
  }
});

test('smartMergeAdjacentCues handles unsorted inputs, zero-gap / slight overlap, and hyphenated joins', () => {
  assert.equal(smartJoinLyricTexts('mid-', 'night'), 'midnight');
  assert.equal(smartJoinLyricTexts('  Hello  ', '  world '), 'Hello world');

  const unsorted: LyricCue[] = [
    { id: 'b', startTime: 1.95, endTime: 3.0, text: 'night' },
    { id: 'a', startTime: 0.5, endTime: 2.0, text: 'mid-' }, // slight -0.05s overlap (< 0.5s)
  ];
  const res = smartMergeAdjacentCues(unsorted);
  assert.equal(res.cues.length, 1);
  assert.equal(res.cues[0].startTime, 0.5);
  assert.equal(res.cues[0].endTime, 3.0);
  assert.equal(res.cues[0].text, 'midnight');
});

test('mergeSingleAdjacentPair merges only the targeted cue with its immediate neighbor', () => {
  const res = mergeSingleAdjacentPair(DEMO_LYRICS, 'demo-2');
  assert.equal(res.merged, true);
  assert.equal(res.cues.length, 4);
  assert.equal(res.cues[0].id, 'demo-1');
  assert.equal(res.cues[1].id, 'demo-2');
  assert.equal(res.cues[1].startTime, 4.0);
  assert.equal(res.cues[1].endTime, 11.8);
  assert.equal(
    res.cues[1].text,
    'Every kickdrum shakes the studio glass Hold the frequency until the morning breaks'
  );
  assert.equal(res.cues[2].id, 'demo-4');
});

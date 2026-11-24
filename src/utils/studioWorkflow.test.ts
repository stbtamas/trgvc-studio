import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import {
  createInitialABSlots,
  createStudioHistory,
  EMPTY_AB_LOOP,
  filterLyricCues,
  filterStudioCommands,
  formatLrc,
  generateRemixLookPatch,
  isABLoopActive,
  MAX_STUDIO_HISTORY,
  pushStudioHistory,
  redoStudioHistory,
  setABLoopPoint,
  switchABSlot,
  transformLyricCuesCase,
  transformTextCase,
  undoStudioHistory,
  type StudioCommandItem,
} from './studioWorkflow';
import type { LyricCue } from '../types';

const SAMPLE_CUES: LyricCue[] = [
  { id: 'c1', startTime: 1.5, endTime: 4.0, text: 'midnight neon lights across the floor' },
  { id: 'c2', startTime: 5.25, endTime: 8.1, text: "we're chasing echoes in the dark" },
];

test('Studio Undo/Redo history pushes, undoes, redoes, and respects 40-entry cap', () => {
  let history = createStudioHistory();
  const snap0 = { config: { ...DEFAULT_STUDIO_CONFIG, template: 'radial-pulse' as const }, cues: SAMPLE_CUES };
  const snap1 = { config: { ...DEFAULT_STUDIO_CONFIG, template: 'cyber-grid' as const }, cues: SAMPLE_CUES };
  const snap2 = { config: { ...DEFAULT_STUDIO_CONFIG, template: 'dna-helix' as const }, cues: [] };

  history = pushStudioHistory(history, snap0);
  history = pushStudioHistory(history, snap1);
  assert.equal(history.past.length, 2);
  assert.equal(history.future.length, 0);

  const undone1 = undoStudioHistory(history, snap2);
  assert.ok(undone1);
  assert.equal(undone1.snapshot.config.template, 'cyber-grid');
  assert.equal(undone1.history.past.length, 1);
  assert.equal(undone1.history.future.length, 1);

  const redone1 = redoStudioHistory(undone1.history, undone1.snapshot);
  assert.ok(redone1);
  assert.equal(redone1.snapshot.config.template, 'dna-helix');
  assert.equal(redone1.snapshot.cues.length, 0);

  // Cap check
  let bigHistory = createStudioHistory();
  for (let i = 0; i < MAX_STUDIO_HISTORY + 15; i++) {
    bigHistory = pushStudioHistory(bigHistory, snap0);
  }
  assert.equal(bigHistory.past.length, MAX_STUDIO_HISTORY);
});

test('A/B Visual Snapshot Compare switches between Slot A and Slot B while preserving track metadata', () => {
  let slots = createInitialABSlots();
  const lookA = {
    ...DEFAULT_STUDIO_CONFIG,
    template: 'cyber-grid' as const,
    paletteId: 'tokyo-crimson',
    trackTitle: 'Song One',
    artistName: 'TRGVC',
  };

  // Switching to B first time clones A into B
  const firstToB = switchABSlot(slots, 'B', lookA);
  slots = firstToB.slots;
  assert.equal(slots.active, 'B');
  assert.equal(firstToB.nextConfig.template, 'cyber-grid');

  // Edit B to a different visual look and track title
  const editedB = {
    ...firstToB.nextConfig,
    template: 'poly-mandala' as const,
    paletteId: 'emerald-matrix',
    trackTitle: 'Updated Track Title',
  };

  // Switch back to A -> restores A's visuals, preserves current trackTitle
  const backToA = switchABSlot(slots, 'A', editedB);
  slots = backToA.slots;
  assert.equal(slots.active, 'A');
  assert.equal(backToA.nextConfig.template, 'cyber-grid');
  assert.equal(backToA.nextConfig.paletteId, 'tokyo-crimson');
  assert.equal(backToA.nextConfig.trackTitle, 'Updated Track Title');

  // Switch back to B -> restores B's visuals
  const backToB = switchABSlot(slots, 'B', backToA.nextConfig);
  assert.equal(backToB.nextConfig.template, 'poly-mandala');
  assert.equal(backToB.nextConfig.paletteId, 'emerald-matrix');
});

test('generateRemixLookPatch selects a fresh template and palette with valid cinemaFx', () => {
  const patch = generateRemixLookPatch(DEFAULT_STUDIO_CONFIG, () => 0.42);
  assert.ok(patch.template && patch.template !== DEFAULT_STUDIO_CONFIG.template);
  assert.ok(patch.paletteId && patch.paletteId !== DEFAULT_STUDIO_CONFIG.paletteId);
  assert.equal(patch.syncWithAlbumArt, false);
  assert.equal(patch.customPalette, null);
  assert.ok(patch.cinemaFx && patch.cinemaFx.vignette >= 0.2);
});

test('Lyric productivity helpers transform case, search cues, and format .LRC cleanly', () => {
  assert.equal(transformTextCase('hello world', 'upper'), 'HELLO WORLD');
  assert.equal(transformTextCase('HELLO WORLD', 'sentence'), 'Hello world');
  assert.equal(transformTextCase('midnight neon lights', 'title'), 'Midnight Neon Lights');

  const upperCues = transformLyricCuesCase(SAMPLE_CUES, 'upper');
  assert.equal(upperCues[0].text, 'MIDNIGHT NEON LIGHTS ACROSS THE FLOOR');

  const filtered = filterLyricCues(SAMPLE_CUES, 'echoes');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'c2');

  const lrc = formatLrc(SAMPLE_CUES, { title: 'Nocturne', artist: 'TRGVC' });
  assert.ok(lrc.includes('[ti:Nocturne]'));
  assert.ok(lrc.includes('[ar:TRGVC]'));
  assert.ok(lrc.includes('[00:01.50] midnight neon lights across the floor'));
  assert.ok(lrc.includes('[00:05.25] we\'re chasing echoes in the dark'));
});

test('Timeline A-B Loop Region clamps points and detects active intervals', () => {
  assert.equal(isABLoopActive(EMPTY_AB_LOOP), false);
  const withA = setABLoopPoint(EMPTY_AB_LOOP, 'A', 4.5, 30);
  assert.equal(withA.startSec, 4.5);
  assert.equal(withA.endSec, null);
  assert.equal(isABLoopActive(withA), false);

  const withAB = setABLoopPoint(withA, 'B', 12.25, 30);
  assert.equal(withAB.startSec, 4.5);
  assert.equal(withAB.endSec, 12.25);
  assert.equal(isABLoopActive(withAB), true);
});

test('filterStudioCommands matches multi-token queries across label, category, subCategory, and keywords', () => {
  const items: StudioCommandItem[] = [
    {
      id: 'tpl-cyber-grid',
      label: 'Template: Retro Horizon Grid',
      category: 'Template',
      keywords: 'synthwave sun grid',
      onSelect: () => {},
    },
    {
      id: 'stage-remix',
      label: 'Remix Look',
      category: 'Stage',
      keywords: 'randomize palette',
      onSelect: () => {},
    },
    {
      id: 'preset-cinema',
      label: 'Preset: Anamorphic Cinema',
      category: 'Preset',
      subCategory: 'Cinematic',
      keywords: 'velvet gold letterbox',
      onSelect: () => {},
    },
    {
      id: 'preset-minimal',
      label: 'Preset: Editorial Vinyl',
      category: 'Preset',
      subCategory: 'Minimal',
      keywords: 'monochrome turntable',
      onSelect: () => {},
    },
    {
      id: 'preset-energy',
      label: 'Preset: Neon Bass Club',
      category: 'Preset',
      subCategory: 'High Energy',
      keywords: 'strobe bass club',
      onSelect: () => {},
    },
  ];

  assert.equal(filterStudioCommands(items, '').length, 5);
  const res = filterStudioCommands(items, 'template synthwave');
  assert.equal(res.length, 1);
  assert.equal(res[0].id, 'tpl-cyber-grid');

  // Search directly by preset subCategory text
  assert.deepEqual(
    filterStudioCommands(items, 'high energy').map((i) => i.id),
    ['preset-energy']
  );
  assert.deepEqual(
    filterStudioCommands(items, 'minimal').map((i) => i.id),
    ['preset-minimal']
  );

  // Explicit category + subCategory filtering
  assert.deepEqual(
    filterStudioCommands(items, '', { category: 'Preset' }).map((i) => i.id),
    ['preset-cinema', 'preset-minimal', 'preset-energy']
  );
  assert.deepEqual(
    filterStudioCommands(items, '', { category: 'Preset', subCategory: 'Cinematic' }).map((i) => i.id),
    ['preset-cinema']
  );
  assert.deepEqual(
    filterStudioCommands(items, 'club', { category: 'Preset', subCategory: 'High Energy' }).map(
      (i) => i.id
    ),
    ['preset-energy']
  );
  assert.equal(
    filterStudioCommands(items, 'club', { category: 'Preset', subCategory: 'Minimal' }).length,
    0
  );
});

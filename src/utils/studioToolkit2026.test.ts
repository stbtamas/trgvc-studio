import assert from 'node:assert/strict';
import test from 'node:test';
import type { LyricCue } from '../types';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections';
import {
  auditLyricContrast,
  auditLyricReadability,
  autoWrapLyricCues,
  buildProjectRenderSheet,
  computeContrastRatio,
  computeLyricStats,
  enforceMinimumCueDuration,
  findAdjacentLyricCue,
  fixOverlappingLyricCues,
  formatPlainTranscript,
  formatWebVtt,
  formatYouTubeChapters,
  generateHarmonyPalette,
  invertPaletteAccents,
  mergeShortAdjacentCues,
  normalizeLyricPunctuation,
  nudgeTimeByBeats,
  PALETTES_2026_CURATED,
  removeEmptyAndDuplicateCues,
  resolveWorkspaceLayoutPanels,
  scaleBpmTempo,
  scaleLyricCueTiming,
  smartCleanLyricCues,
  splitLongLyricCues,
  stripBracketedAnnotations,
  suggestNextChapterLabel,
} from './studioToolkit2026';

const SAMPLE_CUES: LyricCue[] = [
  { id: 'c1', startTime: 0, endTime: 2.5, text: '  [Chorus] Hello ,  world ! ' },
  { id: 'c2', startTime: 2.1, endTime: 2.4, text: 'Short' },
  { id: 'c3', startTime: 2.5, endTime: 3.1, text: 'line two' },
  { id: 'c4', startTime: 5.0, endTime: 13.0, text: 'This is a very long lyric sentence that keeps going far beyond forty characters in length' },
  { id: 'c5', startTime: 14.0, endTime: 15.0, text: '   ' },
];

test('Color harmony generator, palette invert, and WCAG contrast audit', () => {
  const harmony = generateHarmonyPalette('#38BDF8', 'complementary');
  assert.equal(harmony.primary, '#38BDF8');
  assert.notEqual(harmony.secondary, harmony.primary);

  const swapped = invertPaletteAccents(harmony);
  assert.equal(swapped.primary, harmony.secondary);
  assert.equal(swapped.secondary, harmony.primary);

  const ratio = computeContrastRatio('#F8FAFC', '#090B10');
  assert.ok(ratio > 15);
  const audit = auditLyricContrast(PALETTES_2026_CURATED[0]);
  assert.equal(audit.grade, 'AAA');
});

test('Lyric pro batch tools clean, wrap, split, merge, fix overlaps, and strip annotations', () => {
  const deduped = removeEmptyAndDuplicateCues(SAMPLE_CUES);
  assert.equal(deduped.length, 4);

  const stripped = stripBracketedAnnotations(deduped);
  assert.ok(!stripped[0].text.includes('[Chorus]'));

  const punctuated = normalizeLyricPunctuation(stripped);
  assert.equal(punctuated[0].text, 'Hello, world!');

  const noOverlap = fixOverlappingLyricCues(punctuated);
  assert.ok(noOverlap[0].endTime <= noOverlap[1].startTime);

  const minDur = enforceMinimumCueDuration(noOverlap, 1.2, 30);
  assert.ok(minDur[2].endTime - minDur[2].startTime >= 1.19);

  const wrapped = autoWrapLyricCues([SAMPLE_CUES[3]], 34);
  assert.ok(wrapped[0].text.includes('\n'));

  const split = splitLongLyricCues([SAMPLE_CUES[3]], 50, 6);
  assert.equal(split.length, 2);

  const merged = mergeShortAdjacentCues([SAMPLE_CUES[1], SAMPLE_CUES[2]], 0.35, 40);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].text, 'Short line two');

  const scaled = scaleLyricCueTiming([{ id: 'x', startTime: 10, endTime: 12, text: 'Hi' }], 0.5);
  assert.equal(scaled[0].startTime, 5);
  assert.equal(scaled[0].endTime, 6);

  const cleaned = smartCleanLyricCues(SAMPLE_CUES, 30);
  const report = auditLyricReadability(cleaned);
  assert.equal(report.overlapCount, 0);
  assert.equal(report.totalCues, 4);
});

test('WebVTT, Plain Transcript, YouTube Chapters, BPM scale, and Render Sheet exports', () => {
  const vtt = formatWebVtt([{ id: '1', startTime: 1.5, endTime: 4.25, text: 'Midnight neon' }], 'Demo');
  assert.ok(vtt.startsWith('WEBVTT - Demo'));
  assert.ok(vtt.includes('00:00:01.500 --> 00:00:04.250'));

  const txt = formatPlainTranscript([{ id: '1', startTime: 0, endTime: 2, text: 'Line A' }], {
    title: 'Song',
    artist: 'Artist',
  });
  assert.ok(txt.includes('Song'));
  assert.ok(txt.includes('Line A'));

  const chapters = formatYouTubeChapters([
    { id: 'm1', timeSec: 15, label: 'Verse 1' },
    { id: 'm2', timeSec: 48, label: 'Chorus' },
  ]);
  assert.ok(chapters.includes('00:00 Intro'));
  assert.ok(chapters.includes('00:15 Verse 1'));
  assert.ok(chapters.includes('00:48 Chorus'));

  assert.equal(suggestNextChapterLabel([{ id: '1', timeSec: 0, label: 'Intro' }]), 'Verse 1');
  assert.equal(scaleBpmTempo(120, 'half'), 60);
  assert.equal(scaleBpmTempo(95, 'double'), 190);
  assert.equal(nudgeTimeByBeats(10, 120, 2, 60), 11);

  const next = findAdjacentLyricCue(SAMPLE_CUES.slice(0, 4), 1.0, 'next');
  assert.equal(next?.id, 'c2');

  const sheet = buildProjectRenderSheet({
    config: DEFAULT_STUDIO_CONFIG,
    cues: SAMPLE_CUES.slice(0, 2),
    markers: [{ id: 'm1', timeSec: 12, label: 'Drop' }],
    fileName: 'track.wav',
    durationSec: 125,
    estimatedBpm: 124,
    detectedKeyLabel: 'A minor',
  });
  assert.ok(sheet.includes('VEXORA Studio Render Sheet'));
  assert.ok(sheet.includes('124 BPM · A minor'));

  assert.deepEqual(resolveWorkspaceLayoutPanels('stage-focus'), {
    showInspector: false,
    showLyricsPanel: false,
  });
  const stats = computeLyricStats([{ id: '1', startTime: 0, endTime: 2, text: 'one two three' }]);
  assert.equal(stats.wordCount, 3);
  assert.equal(stats.avgCueSec, 2);
});

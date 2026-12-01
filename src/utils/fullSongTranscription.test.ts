import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimedLyricsChunkPrompt,
  getTimedLyricsModelCandidates,
  isNonLyricPlaceholder,
  planAudioTranscriptionChunks,
  stitchChunkedLyrics,
} from './fullSongTranscription';

test('getTimedLyricsModelCandidates prioritizes gemini-4-hydrogen and filters deprecated models', () => {
  const defaults = getTimedLyricsModelCandidates();
  assert.equal(defaults[0], 'gemini-4-hydrogen');
  assert.equal(defaults[1], 'gemini-3.1-flash-lite');
  assert.equal(defaults[2], 'gemini-3.5-transcribe');

  const deprecated = getTimedLyricsModelCandidates('gemini-2.0-flash');
  assert.equal(deprecated.includes('gemini-2.0-flash'), false);
  assert.equal(deprecated[0], 'gemini-4-hydrogen');

  const custom = getTimedLyricsModelCandidates('gemini-3.1-flash-lite');
  assert.equal(custom[0], 'gemini-3.1-flash-lite');
});

test('planAudioTranscriptionChunks keeps short tracks single-shot and chunks full songs with overlap', () => {
  const shortPlan = planAudioTranscriptionChunks(42);
  assert.equal(shortPlan.length, 1);
  assert.equal(shortPlan[0].startSec, 0);
  assert.equal(shortPlan[0].endSec, 42);
  assert.equal(shortPlan[0].overlapPrevSec, 0);

  // 3:30 (210s) full song -> overlapping 50s windows covering 0..210 completely
  const fullSong = planAudioTranscriptionChunks(210);
  assert.equal(fullSong.length, 5);
  assert.equal(fullSong[0].startSec, 0);
  assert.equal(fullSong[0].endSec, 50);
  assert.equal(fullSong[1].startSec, 44);
  assert.equal(fullSong[1].endSec, 94);
  assert.equal(fullSong[1].overlapPrevSec, 6);
  assert.equal(fullSong[0].overlapNextSec, 6);
  assert.equal(fullSong[fullSong.length - 1].endSec, 210);

  // Tail merge: 99s should NOT produce a tiny 5s third chunk
  const tailMerged = planAudioTranscriptionChunks(99);
  assert.equal(tailMerged.length, 2);
  assert.equal(tailMerged[1].endSec, 99);
});

test('isNonLyricPlaceholder filters meta labels and JSON artifacts while preserving real lyrics', () => {
  assert.equal(isNonLyricPlaceholder('[Instrumental]'), true);
  assert.equal(isNonLyricPlaceholder('[Chorus]'), true);
  assert.equal(isNonLyricPlaceholder('(Guitar Solo)'), true);
  assert.equal(isNonLyricPlaceholder('♪ ♫ ...'), true);
  assert.equal(isNonLyricPlaceholder('"startTime": 12.4,'), true);
  assert.equal(isNonLyricPlaceholder('{'), true);

  assert.equal(isNonLyricPlaceholder('Hold on to the night (yeah)'), false);
  assert.equal(isNonLyricPlaceholder('Bring it back to the start'), false);
});

test('stitchChunkedLyrics offsets timestamps, deduplicates overlap lines, and covers full song end-to-end', () => {
  const chunks = planAudioTranscriptionChunks(140);
  assert.equal(chunks.length, 3); // 0-50, 44-94, 88-140

  const stitched = stitchChunkedLyrics(
    [
      {
        chunk: chunks[0],
        detectedLanguage: 'English',
        lyrics: [
          { id: 'a0', startTime: 2.0, endTime: 5.5, text: 'Verse one opens in the dark' },
          { id: 'a1', startTime: 22.0, endTime: 26.0, text: '[Instrumental]' }, // should be filtered
          { id: 'a2', startTime: 46.2, endTime: 49.5, text: 'We rise above the static' }, // near end edge
        ],
      },
      {
        chunk: chunks[1],
        detectedLanguage: 'English',
        lyrics: [
          // Duplicate of a2 inside overlap zone (44 + 2.3 = 46.3s), more complete text
          { id: 'b0', startTime: 2.3, endTime: 6.1, text: 'We rise above the static tonight' },
          { id: 'b1', startTime: 20.0, endTime: 24.5, text: 'Chorus hits across the skyline' },
          { id: 'b2', startTime: 46.5, endTime: 49.8, text: 'Running through the neon rain' },
        ],
      },
      {
        chunk: chunks[2],
        detectedLanguage: 'English',
        lyrics: [
          // Exact duplicate in second overlap zone (88 + 2.5 = 90.5s vs 44 + 46.5 = 90.5s)
          { id: 'c0', startTime: 2.5, endTime: 5.9, text: 'Running through the neon rain' },
          { id: 'c1', startTime: 42.0, endTime: 48.0, text: 'Final outro fades into gold' },
        ],
      },
    ],
    140,
    'song'
  );

  assert.equal(stitched.isInstrumental, false);
  assert.equal(stitched.detectedLanguage, 'English');
  assert.equal(stitched.lyrics.length, 5);
  assert.equal(stitched.lyrics[0].text, 'Verse one opens in the dark');
  assert.equal(stitched.lyrics[0].startTime, 2.0);
  assert.equal(stitched.lyrics[1].text, 'We rise above the static tonight');
  assert.equal(stitched.lyrics[1].startTime, 46.3);
  assert.equal(stitched.lyrics[2].text, 'Chorus hits across the skyline');
  assert.equal(stitched.lyrics[2].startTime, 64.0);
  assert.equal(stitched.lyrics[3].text, 'Running through the neon rain');
  assert.equal(stitched.lyrics[4].text, 'Final outro fades into gold');
  assert.equal(stitched.lyrics[4].startTime, 130.0);
  assert.equal(stitched.lyrics[4].endTime, 136.0);

  // Strictly chronological and non-overlapping
  for (let i = 1; i < stitched.lyrics.length; i++) {
    assert.ok(stitched.lyrics[i].startTime >= stitched.lyrics[i - 1].endTime);
  }
});

test('stitchChunkedLyrics handles models that accidentally emit global timestamps in chunk 2', () => {
  const chunks = planAudioTranscriptionChunks(110);
  const stitched = stitchChunkedLyrics(
    [
      {
        chunk: chunks[0],
        detectedLanguage: 'English',
        lyrics: [{ id: 'a0', startTime: 5, endTime: 9, text: 'First verse line' }],
      },
      {
        chunk: chunks[1],
        detectedLanguage: 'English',
        // Model returned global 75.0s instead of local 31.0s (chunk starts at 44s, dur 66s)
        lyrics: [{ id: 'b0', startTime: 75.0, endTime: 79.0, text: 'Second verse global time' }],
      },
    ],
    110,
    'g'
  );

  assert.equal(stitched.lyrics.length, 2);
  assert.equal(stitched.lyrics[1].startTime, 75.0);
  assert.equal(stitched.lyrics[1].endTime, 79.0);
});

test('buildTimedLyricsChunkPrompt embeds segment bounds and optional vocal reference transcript', () => {
  const prompt = buildTimedLyricsChunkPrompt({
    chunkIndex: 1,
    totalChunks: 4,
    chunkDurationSec: 50,
    globalStartSec: 44,
    trackTitle: 'Bring It Back',
    artistName: 'TRGVC',
    referenceTranscript: 'Bring it back right now',
  });
  assert.match(prompt, /segment 2 of 4/i);
  assert.match(prompt, /50\.00s/);
  assert.match(prompt, /NEVER skip/i);
  assert.match(prompt, /Bring it back right now/);
});

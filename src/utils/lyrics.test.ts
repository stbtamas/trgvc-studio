import test from 'node:test';
import assert from 'node:assert/strict';
import {
  duplicateLyricCue,
  formatSrt,
  formatTimecode,
  getActiveLyricState,
  getLyricRenderTransitions,
  parseLyricsText,
  parseTimecode,
  shiftLyricCues,
} from './lyrics';

test('formatTimecode and parseTimecode round-trip accurately', () => {
  assert.equal(formatTimecode(0), '00:00.0');
  assert.equal(formatTimecode(65.4), '01:05.4');
  assert.equal(parseTimecode('01:05.4'), 65.4);
  assert.equal(parseTimecode('14.25'), 14.25);
  assert.equal(parseTimecode('invalid'), null);
});

test('getActiveLyricState resolves active, previous, next cues and progress', () => {
  const cues = [
    { id: '1', startTime: 2, endTime: 6, text: 'First line' },
    { id: '2', startTime: 7, endTime: 11, text: 'Second line' },
  ];

  const active = getActiveLyricState(cues, 4);
  assert.equal(active.current?.id, '1');
  assert.equal(active.next?.id, '2');
  assert.equal(active.progress, 0.5);

  const gap = getActiveLyricState(cues, 6.5);
  assert.equal(gap.current, null);
  assert.equal(gap.previous?.id, '1');
  assert.equal(gap.next?.id, '2');
});

test('parseLyricsText parses LRC timestamps and plain text fallback', () => {
  const lrc = `[00:02.00] First line\n[00:06.50] Second line`;
  const parsed = parseLyricsText(lrc);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].startTime, 2);
  assert.equal(parsed[0].endTime, 6.4);
  assert.equal(parsed[1].text, 'Second line');

  const plain = parseLyricsText('Line A\nLine B', 10);
  assert.equal(plain.length, 2);
  assert.equal(plain[0].startTime, 0);
  assert.equal(plain[1].startTime, 5);
});

test('formatSrt generates valid SRT subtitle blocks', () => {
  const srt = formatSrt([
    { id: '1', startTime: 1.5, endTime: 4.25, text: 'Hello world' },
    { id: '2', startTime: 3.9999, endTime: 5.0, text: 'Rollover' },
  ]);
  assert.ok(srt.includes('00:00:01,500 --> 00:00:04,250'));
  assert.ok(srt.includes('00:00:04,000 --> 00:00:05,000'));
  assert.ok(srt.includes('Hello world'));
});

test('shiftLyricCues shifts all timestamps while preserving duration and bounds', () => {
  const cues = [
    { id: '1', startTime: 0.4, endTime: 3.4, text: 'Line 1' },
    { id: '2', startTime: 4.0, endTime: 7.0, text: 'Line 2' },
  ];

  const fwd = shiftLyricCues(cues, 0.2, 20);
  assert.equal(fwd[0].startTime, 0.6);
  assert.equal(fwd[0].endTime, 3.6);
  assert.equal(fwd[1].startTime, 4.2);

  const back = shiftLyricCues(cues, -1.0, 20);
  assert.equal(back[0].startTime, 0);
  assert.equal(back[0].endTime, 3);
  assert.equal(back[1].startTime, 3);
});

test('duplicateLyricCue clones target cue immediately after its end time', () => {
  const cues = [{ id: 'a', startTime: 1, endTime: 3, text: 'Chorus' }];
  const next = duplicateLyricCue(cues, 'a', 20);
  assert.equal(next.length, 2);
  assert.equal(next[1].text, 'Chorus');
  assert.equal(next[1].startTime, 3.2);
  assert.equal(next[1].endTime, 5.2);
});

test('getLyricRenderTransitions computes enter slide, steady hold, and adjacent cross-fade', () => {
  const adjacent = [
    { id: '1', startTime: 2.0, endTime: 5.0, text: 'First line' },
    { id: '2', startTime: 5.0, endTime: 8.0, text: 'Second line' },
  ];

  // Entering phase shortly after cue 1 start
  const entering = getLyricRenderTransitions(adjacent, 2.08);
  assert.equal(entering.length, 1);
  assert.equal(entering[0].cue.id, '1');
  assert.equal(entering[0].phase, 'entering');
  assert.ok(entering[0].opacity > 0 && entering[0].opacity < 1);
  assert.ok(entering[0].slideOffsetNorm > 0);

  // Steady hold mid-cue
  const steady = getLyricRenderTransitions(adjacent, 3.5);
  assert.equal(steady.length, 1);
  assert.equal(steady[0].phase, 'steady');
  assert.equal(steady[0].opacity, 1);
  assert.equal(steady[0].slideOffsetNorm, 0);

  // Adjacent cross-fade: cue 1 exiting upward while cue 2 enters from below
  const cross = getLyricRenderTransitions(adjacent, 5.08);
  assert.equal(cross.length, 2);
  assert.equal(cross[0].cue.id, '1');
  assert.equal(cross[0].phase, 'exiting');
  assert.ok(cross[0].opacity > 0 && cross[0].opacity < 1);
  assert.ok(cross[0].slideOffsetNorm < 0);
  assert.equal(cross[1].cue.id, '2');
  assert.equal(cross[1].phase, 'entering');
  assert.ok(cross[1].opacity > 0 && cross[1].opacity < 1);
  assert.ok(cross[1].slideOffsetNorm > 0);

  // Out-of-sync playback stays hidden
  assert.deepEqual(getLyricRenderTransitions(adjacent, 1.0), []);
  assert.deepEqual(getLyricRenderTransitions(adjacent, 9.0), []);
});


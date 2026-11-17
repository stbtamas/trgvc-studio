import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSrt,
  formatTimecode,
  getActiveLyricState,
  parseLyricsText,
  parseTimecode,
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
  const srt = formatSrt([{ id: '1', startTime: 1.5, endTime: 4.25, text: 'Hello world' }]);
  assert.ok(srt.includes('00:00:01,500 --> 00:00:04,250'));
  assert.ok(srt.includes('Hello world'));
});

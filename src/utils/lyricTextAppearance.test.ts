import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampLyricFontWeight,
  clampLyricLetterSpacingPx,
  clampLyricShadowIntensity,
  computeLyricShadowParams,
  DEFAULT_LYRIC_TEXT_APPEARANCE,
  formatLyricLetterSpacingPx,
  formatLyricShadowPct,
  isDefaultLyricTextAppearance,
  normalizeLyricTextAppearance,
} from './lyricTextAppearance';

test('normalizeLyricTextAppearance clamps invalid/out-of-range inputs and snaps cleanly', () => {
  assert.deepEqual(normalizeLyricTextAppearance(undefined), DEFAULT_LYRIC_TEXT_APPEARANCE);

  assert.deepEqual(
    normalizeLyricTextAppearance({
      fontWeight: 999 as never,
      letterSpacingPx: 42,
      shadowIntensity: -3,
    }),
    {
      fontWeight: 900,
      letterSpacingPx: 12,
      shadowIntensity: 0,
    }
  );

  assert.equal(clampLyricFontWeight(540), 500);
  assert.equal(clampLyricFontWeight(Number.NaN), 700);
  assert.equal(clampLyricLetterSpacingPx(-0.0), 0);
  assert.equal(clampLyricLetterSpacingPx(2.3), 2.5);
  assert.equal(clampLyricShadowIntensity(1.666), 1.67);
});

test('isDefaultLyricTextAppearance and formatters work as expected', () => {
  assert.equal(isDefaultLyricTextAppearance(DEFAULT_LYRIC_TEXT_APPEARANCE), true);
  assert.equal(
    isDefaultLyricTextAppearance({
      ...DEFAULT_LYRIC_TEXT_APPEARANCE,
      fontWeight: 400,
    }),
    false
  );
  assert.equal(
    isDefaultLyricTextAppearance({
      ...DEFAULT_LYRIC_TEXT_APPEARANCE,
      letterSpacingPx: 1.5,
    }),
    false
  );
  assert.equal(
    isDefaultLyricTextAppearance({
      ...DEFAULT_LYRIC_TEXT_APPEARANCE,
      shadowIntensity: 1.5,
    }),
    false
  );

  assert.equal(formatLyricLetterSpacingPx(0), '0.0 px');
  assert.equal(formatLyricLetterSpacingPx(2.5), '+2.5 px');
  assert.equal(formatLyricLetterSpacingPx(-1), '-1.0 px');
  assert.equal(formatLyricShadowPct(0), '0% (Off)');
  assert.equal(formatLyricShadowPct(1.35), '135%');
});

test('computeLyricShadowParams scales shadow blur and alpha monotonically and disables cleanly at 0', () => {
  assert.deepEqual(computeLyricShadowParams(6, 0.85, 0, 1.5), { blur: 0, alpha: 0 });

  const soft = computeLyricShadowParams(6, 0.85, 0.5, 1);
  const normal = computeLyricShadowParams(6, 0.85, 1.0, 1);
  const strong = computeLyricShadowParams(6, 0.85, 2.0, 1);

  assert.ok(soft.blur < normal.blur && normal.blur < strong.blur);
  assert.ok(soft.alpha < normal.alpha && normal.alpha <= strong.alpha);
  assert.ok(strong.alpha <= 1);
});

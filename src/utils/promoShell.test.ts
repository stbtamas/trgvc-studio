import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInitialStudioSection, shouldAutoLaunchStudio } from './promoShell';

test('shouldAutoLaunchStudio defaults to showing promo page on root web visits', () => {
  assert.equal(
    shouldAutoLaunchStudio({
      search: '',
      hash: '',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
    }),
    false
  );
  assert.equal(
    shouldAutoLaunchStudio({
      search: '',
      hash: '#showcase',
      userAgent: 'Mozilla/5.0 Safari/537.36',
    }),
    false
  );
});

test('shouldAutoLaunchStudio launches studio directly for autostart, studio hash, section param, recovery, or Electron', () => {
  assert.equal(
    shouldAutoLaunchStudio({ search: '?autostart=1', hash: '', userAgent: 'Chrome' }),
    true
  );
  assert.equal(
    shouldAutoLaunchStudio({ search: '?studio=1', hash: '', userAgent: 'Chrome' }),
    true
  );
  assert.equal(
    shouldAutoLaunchStudio({ search: '?recovered=1', hash: '', userAgent: 'Chrome' }),
    true
  );
  assert.equal(
    shouldAutoLaunchStudio({ search: '', hash: '#studio', userAgent: 'Chrome' }),
    true
  );
  assert.equal(
    shouldAutoLaunchStudio({ search: '', hash: '#studio-picture', userAgent: 'Chrome' }),
    true
  );
  assert.equal(
    shouldAutoLaunchStudio({
      search: '',
      hash: '',
      userAgent: 'Mozilla/5.0 TRGVC-Studio Electron/45.5.0 Chrome/130.0',
    }),
    true
  );
});

test('parseInitialStudioSection resolves explicit, query, and hash workspace targets safely', () => {
  assert.equal(parseInitialStudioSection({ explicit: 'picture' }), 'picture');
  assert.equal(parseInitialStudioSection({ search: '?section=video' }), 'video');
  assert.equal(parseInitialStudioSection({ hash: '#studio-ai' }), 'ai');
  assert.equal(parseInitialStudioSection({ search: '?section=invalid', hash: '#other' }), 'audio');
});

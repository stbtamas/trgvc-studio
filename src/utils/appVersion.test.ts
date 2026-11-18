import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_VERSION,
  compareSemver,
  isNewerVersion,
  normalizeUpdateManifest,
  parseSemver,
} from './appVersion';

test('parseSemver and compareSemver handle v-prefixed and bare semantic versions', () => {
  assert.deepEqual(parseSemver('v1.4.2'), { major: 1, minor: 4, patch: 2 });
  assert.deepEqual(parseSemver('2.0.0-beta.1'), { major: 2, minor: 0, patch: 0 });
  assert.equal(parseSemver('invalid'), null);

  assert.ok(compareSemver('1.5.0', '1.4.0') > 0);
  assert.ok(compareSemver('2.0.0', '1.9.9') > 0);
  assert.equal(compareSemver('v1.4.0', '1.4.0'), 0);
  assert.ok(compareSemver('1.3.9', '1.4.0') < 0);

  assert.equal(isNewerVersion('1.4.1', APP_VERSION), true);
  assert.equal(isNewerVersion(APP_VERSION, APP_VERSION), false);
});

test('normalizeUpdateManifest supports both SIGNAL manifest and GitHub Releases payloads', () => {
  const direct = normalizeUpdateManifest({
    version: 'v1.5.0',
    downloadUrl: 'https://example.com/SIGNAL-TRGVC-Windows-Installer-Kit.zip',
    releasedAt: '2026-11-18T12:00:00Z',
    notes: 'Added project JSON export',
  });
  assert.equal(direct?.version, '1.5.0');
  assert.equal(direct?.downloadUrl, 'https://example.com/SIGNAL-TRGVC-Windows-Installer-Kit.zip');

  const github = normalizeUpdateManifest({
    tag_name: 'v1.6.0',
    published_at: '2026-11-19T12:00:00Z',
    html_url: 'https://github.com/org/signal/releases/tag/v1.6.0',
    body: 'Release notes',
    assets: [
      {
        name: 'SIGNAL-TRGVC-Windows-Installer-Kit.zip',
        browser_download_url: 'https://github.com/org/signal/releases/download/v1.6.0/kit.zip',
      },
    ],
  });
  assert.equal(github?.version, '1.6.0');
  assert.equal(
    github?.downloadUrl,
    'https://github.com/org/signal/releases/download/v1.6.0/kit.zip'
  );
  assert.equal(github?.changelogUrl, 'https://github.com/org/signal/releases/tag/v1.6.0');

  assert.equal(normalizeUpdateManifest({ invalid: true }), null);
});

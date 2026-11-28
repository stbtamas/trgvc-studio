import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_VERSION,
  compareSemver,
  isAllowedGithubDownloadUrl,
  isNewerVersion,
  normalizeUpdateManifest,
  parseGithubRepoInput,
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

  assert.equal(isNewerVersion('2.0.1', APP_VERSION), true);
  assert.equal(isNewerVersion(APP_VERSION, APP_VERSION), false);
});

test('normalizeUpdateManifest supports direct manifest, GitHub ZIP, and prefers setup.exe installers', () => {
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

  const githubExe = normalizeUpdateManifest({
    tag_name: 'v2.2.0',
    name: 'VEXORA Studio v2.2.0',
    published_at: '2026-11-28T12:00:00Z',
    html_url: 'https://github.com/TRGVC/vexora-studio/releases/tag/v2.2.0',
    body: 'Photoshop CC Picture Studio + Safe Export GC',
    assets: [
      {
        name: 'setup.exe',
        size: 98_500_000,
        browser_download_url: 'https://github.com/TRGVC/vexora-studio/releases/download/v2.2.0/setup.exe',
      },
      {
        name: 'kit.zip',
        size: 12_000_000,
        browser_download_url: 'https://github.com/TRGVC/vexora-studio/releases/download/v2.2.0/kit.zip',
      },
    ],
  });
  assert.equal(githubExe?.version, '2.2.0');
  assert.equal(
    githubExe?.installerUrl,
    'https://github.com/TRGVC/vexora-studio/releases/download/v2.2.0/setup.exe'
  );
  assert.equal(githubExe?.assetName, 'setup.exe');
  assert.equal(githubExe?.assetSizeBytes, 98_500_000);
  assert.equal(
    githubExe?.zipDownloadUrl,
    'https://github.com/TRGVC/vexora-studio/releases/download/v2.2.0/kit.zip'
  );

  assert.equal(normalizeUpdateManifest({ invalid: true }), null);
});

test('parseGithubRepoInput and isAllowedGithubDownloadUrl validate strictly against GitHub HTTPS hosts', () => {
  const fromSlug = parseGithubRepoInput('TRGVC/vexora-studio');
  assert.equal(fromSlug?.slug, 'TRGVC/vexora-studio');
  assert.equal(
    fromSlug?.apiLatestReleaseUrl,
    'https://api.github.com/repos/TRGVC/vexora-studio/releases/latest'
  );

  const fromUrl = parseGithubRepoInput('https://github.com/TRGVC/vexora-studio/releases');
  assert.equal(fromUrl?.slug, 'TRGVC/vexora-studio');

  const fromApi = parseGithubRepoInput('https://api.github.com/repos/TRGVC/vexora-studio/releases/latest');
  assert.equal(fromApi?.slug, 'TRGVC/vexora-studio');

  assert.equal(parseGithubRepoInput('http://github.com/TRGVC/vexora-studio'), null);
  assert.equal(parseGithubRepoInput('https://evil.example.com/TRGVC/vexora-studio'), null);
  assert.equal(parseGithubRepoInput('../etc/passwd'), null);

  assert.equal(
    isAllowedGithubDownloadUrl('https://github.com/TRGVC/vexora-studio/releases/download/v2.1.0/setup.exe'),
    true
  );
  assert.equal(
    isAllowedGithubDownloadUrl('https://objects.githubusercontent.com/github-production-release-asset/123'),
    true
  );
  assert.equal(isAllowedGithubDownloadUrl('http://github.com/insecure.exe'), false);
  assert.equal(isAllowedGithubDownloadUrl('https://127.0.0.1/setup.exe'), false);
});


import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_VERSION,
  cleanIpcErrorMessage,
  compareSemver,
  detectAssetKind,
  isAllowedGithubDownloadUrl,
  isNewerVersion,
  normalizeDesktopUpdateProgress,
  normalizeUpdateManifest,
  parseGithubRepoInput,
  parseGithubTagFromRedirectUrl,
  parseSemver,
  selectBestGithubRelease,
  shouldSendGithubAuthHeader,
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
    downloadUrl: 'https://example.com/TRGVC-Studio-Windows-Installer-Kit.zip',
    releasedAt: '2026-11-18T12:00:00Z',
    notes: 'Added project JSON export',
  });
  assert.equal(direct?.version, '1.5.0');
  assert.equal(direct?.downloadUrl, 'https://example.com/TRGVC-Studio-Windows-Installer-Kit.zip');

  const github = normalizeUpdateManifest({
    tag_name: 'v1.6.0',
    published_at: '2026-11-19T12:00:00Z',
    html_url: 'https://github.com/org/trgvc/releases/tag/v1.6.0',
    body: 'Release notes',
    assets: [
      {
        name: 'TRGVC-Studio-Windows-Installer-Kit.zip',
        browser_download_url: 'https://github.com/org/trgvc/releases/download/v1.6.0/kit.zip',
      },
    ],
  });
  assert.equal(github?.version, '1.6.0');
  assert.equal(
    github?.downloadUrl,
    'https://github.com/org/trgvc/releases/download/v1.6.0/kit.zip'
  );
  assert.equal(github?.changelogUrl, 'https://github.com/org/trgvc/releases/tag/v1.6.0');

  const githubExe = normalizeUpdateManifest({
    tag_name: 'v2.2.0',
    name: 'TRGVC Studio v2.2.0',
    published_at: '2026-11-28T12:00:00Z',
    html_url: 'https://github.com/TRGVC/trgvc-studio/releases/tag/v2.2.0',
    body: 'Photoshop CC Picture Studio + Safe Export GC',
    assets: [
      {
        name: 'setup.exe',
        size: 98_500_000,
        browser_download_url: 'https://github.com/TRGVC/trgvc-studio/releases/download/v2.2.0/setup.exe',
      },
      {
        name: 'kit.zip',
        size: 12_000_000,
        browser_download_url: 'https://github.com/TRGVC/trgvc-studio/releases/download/v2.2.0/kit.zip',
      },
    ],
  });
  assert.equal(githubExe?.version, '2.2.0');
  assert.equal(
    githubExe?.installerUrl,
    'https://github.com/TRGVC/trgvc-studio/releases/download/v2.2.0/setup.exe'
  );
  assert.equal(githubExe?.assetName, 'setup.exe');
  assert.equal(githubExe?.assetSizeBytes, 98_500_000);
  assert.equal(
    githubExe?.zipDownloadUrl,
    'https://github.com/TRGVC/trgvc-studio/releases/download/v2.2.0/kit.zip'
  );

  assert.equal(normalizeUpdateManifest({ invalid: true }), null);
});

test('parseGithubRepoInput and isAllowedGithubDownloadUrl validate strictly against GitHub HTTPS hosts including CDN redirects', () => {
  const fromSlug = parseGithubRepoInput('TRGVC/trgvc-studio');
  assert.equal(fromSlug?.slug, 'TRGVC/trgvc-studio');
  assert.equal(
    fromSlug?.apiLatestReleaseUrl,
    'https://api.github.com/repos/TRGVC/trgvc-studio/releases/latest'
  );

  const fromUrl = parseGithubRepoInput('https://github.com/TRGVC/trgvc-studio/releases');
  assert.equal(fromUrl?.slug, 'TRGVC/trgvc-studio');

  const fromSsh = parseGithubRepoInput('git@github.com:TRGVC/trgvc-studio.git');
  assert.equal(fromSsh?.slug, 'TRGVC/trgvc-studio');

  const fromApi = parseGithubRepoInput('https://api.github.com/repos/TRGVC/trgvc-studio/releases/latest');
  assert.equal(fromApi?.slug, 'TRGVC/trgvc-studio');

  assert.equal(parseGithubRepoInput('http://github.com/TRGVC/trgvc-studio'), null);
  assert.equal(parseGithubRepoInput('https://evil.example.com/TRGVC/trgvc-studio'), null);
  assert.equal(parseGithubRepoInput('../etc/passwd'), null);

  assert.equal(
    isAllowedGithubDownloadUrl('https://github.com/TRGVC/trgvc-studio/releases/download/v2.1.0/setup.exe'),
    true
  );
  assert.equal(
    isAllowedGithubDownloadUrl('https://objects.githubusercontent.com/github-production-release-asset/123'),
    true
  );
  assert.equal(
    isAllowedGithubDownloadUrl('https://github-releases.githubusercontent.com/999/setup.exe?sig=abc'),
    true
  );
  assert.equal(
    isAllowedGithubDownloadUrl('https://release-assets.githubusercontent.com/999/setup.exe'),
    true
  );
  assert.equal(isAllowedGithubDownloadUrl('https://evil-githubusercontent.com/setup.exe'), false);
  assert.equal(isAllowedGithubDownloadUrl('https://user:pass@github.com/TRGVC/trgvc-studio'), false);
  assert.equal(isAllowedGithubDownloadUrl('http://github.com/insecure.exe'), false);
  assert.equal(isAllowedGithubDownloadUrl('https://127.0.0.1/setup.exe'), false);

  // Auth header is strictly limited to github.com and api.github.com (never leaked to CDN redirects)
  assert.equal(shouldSendGithubAuthHeader('https://api.github.com/repos/TRGVC/trgvc-studio/releases/latest'), true);
  assert.equal(shouldSendGithubAuthHeader('https://github.com/TRGVC/trgvc-studio/releases/download/v2.1.0/setup.exe'), true);
  assert.equal(shouldSendGithubAuthHeader('https://release-assets.githubusercontent.com/123/setup.exe'), false);
  assert.equal(shouldSendGithubAuthHeader('https://objects.githubusercontent.com/123/setup.exe'), false);
});

test('selectBestGithubRelease skips drafts, prefers stable releases, and falls back to prereleases', () => {
  const onlyPrereleases = selectBestGithubRelease([
    {
      tag_name: 'v2.4.0',
      draft: true,
      assets: [{ name: 'setup.exe', browser_download_url: 'https://github.com/a/b/releases/download/v2.4.0/setup.exe' }],
    },
    {
      tag_name: 'v2.3.0-beta.1',
      prerelease: true,
      assets: [{ name: 'setup.exe', browser_download_url: 'https://github.com/a/b/releases/download/v2.3.0-beta.1/setup.exe' }],
    },
  ]);
  assert.equal(onlyPrereleases?.version, '2.3.0');
  assert.equal(onlyPrereleases?.assetName, 'setup.exe');

  const mixed = selectBestGithubRelease([
    {
      tag_name: 'v2.5.0-rc.1',
      prerelease: true,
      assets: [{ name: 'setup.exe', browser_download_url: 'https://github.com/a/b/releases/download/v2.5.0-rc.1/setup.exe' }],
    },
    {
      tag_name: 'v2.2.0',
      prerelease: false,
      assets: [{ name: 'setup.exe', browser_download_url: 'https://github.com/a/b/releases/download/v2.2.0/setup.exe' }],
    },
  ]);
  assert.equal(mixed?.version, '2.2.0');
});

test('detectAssetKind, parseGithubTagFromRedirectUrl, normalizeDesktopUpdateProgress, and cleanIpcErrorMessage work accurately', () => {
  assert.equal(
    detectAssetKind('https://release-assets.githubusercontent.com/123/setup.exe?se=2026&sig=xyz'),
    'exe'
  );
  assert.equal(
    detectAssetKind('https://api.github.com/repos/TRGVC/trgvc-studio/zipball/v2.1.0'),
    'zip'
  );
  assert.equal(
    parseGithubTagFromRedirectUrl('https://github.com/TRGVC/trgvc-studio/releases/tag/v2.1.5'),
    'v2.1.5'
  );
  assert.equal(parseGithubTagFromRedirectUrl('https://evil.example.com/releases/tag/v2.1.5'), null);

  assert.deepEqual(
    normalizeDesktopUpdateProgress({ phase: 'downloading', percent: 42.4, message: 'Fetching...' }),
    { status: 'downloading', percent: 42, message: 'Fetching...', filePath: undefined }
  );
  assert.deepEqual(
    normalizeDesktopUpdateProgress({ status: 'ready', percent: 100, message: 'Done', filePath: 'C:\\setup.exe' }),
    { status: 'ready', percent: 100, message: 'Done', filePath: 'C:\\setup.exe' }
  );
  assert.equal(
    cleanIpcErrorMessage("Error invoking remote method 'trgvc:install-github-update': Error: HTTP 404"),
    'HTTP 404'
  );
});


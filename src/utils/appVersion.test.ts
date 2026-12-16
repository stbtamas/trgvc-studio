import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_VERSION,
  BUNDLED_CHANGELOG,
  cleanIpcErrorMessage,
  compareSemver,
  computeNextReleaseVersion,
  DEFAULT_GITHUB_REPO,
  detectAssetKind,
  formatReleaseNotesLines,
  isAllowedGithubDownloadUrl,
  isNewerVersion,
  normalizeDesktopUpdateProgress,
  normalizeUpdateManifest,
  parseChangelogMarkdown,
  parseGithubExpandedAssetsHtml,
  parseGithubRepoInput,
  parseGithubTagFromRedirectUrl,
  parseSemver,
  selectBestGithubRelease,
  selectPlatformReleaseAsset,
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

  const parsedApp = parseSemver(APP_VERSION);
  assert.ok(parsedApp, 'APP_VERSION must be valid semver');
  assert.equal(isNewerVersion('2.3.1', '2.3.0'), true);
  assert.equal(
    isNewerVersion(`${parsedApp.major}.${parsedApp.minor}.${parsedApp.patch + 1}`, APP_VERSION),
    true
  );
  assert.equal(isNewerVersion(APP_VERSION, APP_VERSION), false);
  assert.equal(DEFAULT_GITHUB_REPO, 'stbtamas/trgvc-studio');
  assert.ok(parseGithubRepoInput(DEFAULT_GITHUB_REPO));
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
    html_url: 'https://github.com/stbtamas/trgvc-studio/releases/tag/v2.2.0',
    body: 'Photo Darkroom Studio + Safe Export GC',
    assets: [
      {
        name: 'setup.exe',
        size: 98_500_000,
        browser_download_url: 'https://github.com/stbtamas/trgvc-studio/releases/download/v2.2.0/setup.exe',
      },
      {
        name: 'kit.zip',
        size: 12_000_000,
        browser_download_url: 'https://github.com/stbtamas/trgvc-studio/releases/download/v2.2.0/kit.zip',
      },
    ],
  });
  assert.equal(githubExe?.version, '2.2.0');
  assert.equal(
    githubExe?.installerUrl,
    'https://github.com/stbtamas/trgvc-studio/releases/download/v2.2.0/setup.exe'
  );
  assert.equal(githubExe?.assetName, 'setup.exe');
  assert.equal(githubExe?.assetSizeBytes, 98_500_000);
  assert.equal(
    githubExe?.zipDownloadUrl,
    'https://github.com/stbtamas/trgvc-studio/releases/download/v2.2.0/kit.zip'
  );

  // Private GitHub repos require api.github.com asset URLs with Accept: application/octet-stream
  const privateExe = normalizeUpdateManifest(
    {
      tag_name: 'v2.4.0',
      assets: [
        {
          name: 'setup.exe',
          url: 'https://api.github.com/repos/TRGVC/private-studio/releases/assets/987654',
          browser_download_url:
            'https://github.com/TRGVC/private-studio/releases/download/v2.4.0/setup.exe',
        },
      ],
    },
    { useApiAssetUrl: true }
  );
  assert.equal(
    privateExe?.installerUrl,
    'https://api.github.com/repos/TRGVC/private-studio/releases/assets/987654'
  );
  assert.equal(privateExe?.assetName, 'setup.exe');

  assert.equal(normalizeUpdateManifest({ invalid: true }), null);
});

test('parseGithubRepoInput and isAllowedGithubDownloadUrl validate strictly against GitHub HTTPS hosts including CDN redirects', () => {
  const fromSlug = parseGithubRepoInput('stbtamas/trgvc-studio');
  assert.equal(fromSlug?.slug, 'stbtamas/trgvc-studio');
  assert.equal(
    fromSlug?.apiLatestReleaseUrl,
    'https://api.github.com/repos/stbtamas/trgvc-studio/releases/latest'
  );

  const fromUrl = parseGithubRepoInput('https://github.com/stbtamas/trgvc-studio/releases');
  assert.equal(fromUrl?.slug, 'stbtamas/trgvc-studio');

  const fromSsh = parseGithubRepoInput('git@github.com:stbtamas/trgvc-studio.git');
  assert.equal(fromSsh?.slug, 'stbtamas/trgvc-studio');

  const fromApi = parseGithubRepoInput('https://api.github.com/repos/stbtamas/trgvc-studio/releases/latest');
  assert.equal(fromApi?.slug, 'stbtamas/trgvc-studio');

  assert.equal(parseGithubRepoInput('http://github.com/stbtamas/trgvc-studio'), null);
  assert.equal(parseGithubRepoInput('https://evil.example.com/stbtamas/trgvc-studio'), null);
  assert.equal(parseGithubRepoInput('../etc/passwd'), null);

  assert.equal(
    isAllowedGithubDownloadUrl('https://github.com/stbtamas/trgvc-studio/releases/download/v2.1.0/setup.exe'),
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
  assert.equal(isAllowedGithubDownloadUrl('https://user:pass@github.com/stbtamas/trgvc-studio'), false);
  assert.equal(isAllowedGithubDownloadUrl('http://github.com/insecure.exe'), false);
  assert.equal(isAllowedGithubDownloadUrl('https://127.0.0.1/setup.exe'), false);

  // Auth header is strictly limited to github.com and api.github.com (never leaked to CDN redirects)
  assert.equal(shouldSendGithubAuthHeader('https://api.github.com/repos/stbtamas/trgvc-studio/releases/latest'), true);
  assert.equal(shouldSendGithubAuthHeader('https://github.com/stbtamas/trgvc-studio/releases/download/v2.1.0/setup.exe'), true);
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
    detectAssetKind('https://api.github.com/repos/stbtamas/trgvc-studio/zipball/v2.1.0'),
    'zip'
  );
  assert.equal(
    parseGithubTagFromRedirectUrl('https://github.com/stbtamas/trgvc-studio/releases/tag/v2.1.5'),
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

test('parseGithubExpandedAssetsHtml and parseGithubReleasesAtom resolve GitHub releases with zero REST API calls', async () => {
  const { parseGithubExpandedAssetsHtml, parseGithubReleasesAtom } = await import('./appVersion');

  const html = `
    <ul>
      <li><a href="/stbtamas/trgvc-studio/releases/download/v2.3.0/TRGVC-Studio-2.3.0.zip">zip</a></li>
      <li><a href="/stbtamas/trgvc-studio/releases/download/v2.3.0/TRGVC-Studio-Setup-2.3.0.exe">exe</a></li>
      <li><a href="/evil/other/releases/download/v2.3.0/malware.exe">evil</a></li>
    </ul>
  `;
  const assets = parseGithubExpandedAssetsHtml(html, 'stbtamas', 'trgvc-studio', 'v2.3.0');
  assert.equal(
    assets.installerUrl,
    'https://github.com/stbtamas/trgvc-studio/releases/download/v2.3.0/TRGVC-Studio-Setup-2.3.0.exe'
  );
  assert.equal(assets.installerName, 'TRGVC-Studio-Setup-2.3.0.exe');
  assert.equal(
    assets.zipDownloadUrl,
    'https://github.com/stbtamas/trgvc-studio/releases/download/v2.3.0/TRGVC-Studio-2.3.0.zip'
  );

  const atomXml = `<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <id>tag:github.com,2008:Repository/123/v2.1.0</id>
        <updated>2026-11-28T10:00:00Z</updated>
        <link rel="alternate" type="text/html" href="https://github.com/stbtamas/trgvc-studio/releases/tag/v2.1.0"/>
        <title>TRGVC Studio v2.1.0</title>
        <content type="html">&lt;p&gt;Unified header &amp;amp; faster GPU export.&lt;/p&gt;</content>
      </entry>
      <entry>
        <id>tag:github.com,2008:Repository/123/v2.3.0</id>
        <updated>2026-11-30T14:00:00Z</updated>
        <link rel="alternate" type="text/html" href="https://github.com/stbtamas/trgvc-studio/releases/tag/v2.3.0"/>
        <title>TRGVC Studio v2.3.0</title>
        <content type="html">&lt;p&gt;Zero-rate-limit updater &amp;amp; unified desktop chrome.&lt;/p&gt;</content>
      </entry>
    </feed>`;
  const atomRelease = parseGithubReleasesAtom(atomXml, 'stbtamas', 'trgvc-studio');
  assert.equal(atomRelease?.version, '2.3.0');
  assert.equal(atomRelease?.tag, 'v2.3.0');
  assert.equal(atomRelease?.title, 'TRGVC Studio v2.3.0');
  assert.match(atomRelease?.notes || '', /Zero-rate-limit updater & unified desktop chrome/);
});

test('computeNextReleaseVersion guarantees a strictly newer version on every CI push and honors explicit v* tags', () => {
  assert.equal(
    computeNextReleaseVersion({ baseVersion: '2.1.0', refName: 'refs/tags/v2.4.0', runNumber: 42 }),
    '2.4.0'
  );
  assert.equal(
    computeNextReleaseVersion({ baseVersion: '2.1.0', refName: 'main', runNumber: 15 }),
    '2.1.15'
  );
  assert.equal(
    computeNextReleaseVersion({ baseVersion: '2.1.20', refName: 'main', runNumber: 15 }),
    '2.1.21'
  );
  assert.equal(
    computeNextReleaseVersion({ baseVersion: '2.1.0', refName: 'main' }),
    '2.1.1'
  );
  assert.equal(
    isNewerVersion(
      computeNextReleaseVersion({ baseVersion: APP_VERSION, refName: 'main', runNumber: 3 }),
      APP_VERSION
    ),
    true
  );
});

test('formatReleaseNotesLines and parseChangelogMarkdown produce clean structured changelog entries', () => {
  const formatted = formatReleaseNotesLines(
    [
      '## What is New',
      '- **Zero-config updater** with `setup.exe` auto-install',
      '- See [Release Docs](https://github.com/stbtamas/trgvc-studio)',
      '---',
      'Full Changelog: https://github.com/stbtamas/trgvc-studio/compare/v2.0.0...v2.1.0',
    ].join('\n'),
    5
  );
  assert.deepEqual(formatted, [
    'What is New',
    'Zero-config updater with setup.exe auto-install',
    'See Release Docs',
  ]);

  const parsed = parseChangelogMarkdown(
    `# Changelog

## [2.2.0] - 2026-12-03
### Added
- **Built-in repo**: No typing needed, plus *Optical Deep Glow* preset.
### Fixed
- Sustained 4K GPU throughput.

## [2.1.0] - 2026-12-02
- Initial zero-config release.
`
  );
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].version, '2.2.0');
  assert.equal(parsed[0].date, '2026-12-03');
  assert.equal(parsed[0].sections.length, 2);
  assert.equal(parsed[0].sections[0].heading, 'Added');
  assert.equal(
    parsed[0].sections[0].items[0],
    'Built-in repo: No typing needed, plus Optical Deep Glow preset.'
  );
  assert.equal(parsed[1].version, '2.1.0');
  assert.equal(parsed[1].sections[0].items[0], 'Initial zero-config release.');

  const appSemver = parseSemver(APP_VERSION);
  assert.ok(appSemver);
  assert.ok(
    BUNDLED_CHANGELOG.some((entry) => {
      if (entry.version === APP_VERSION) return true;
      const entrySemver = parseSemver(entry.version);
      return Boolean(
        entrySemver &&
          entrySemver.major === appSemver.major &&
          entrySemver.minor === appSemver.minor
      );
    })
  );
});

test('selectPlatformReleaseAsset and normalizeUpdateManifest pick matching Windows, macOS, and Linux installers', () => {
  const assets = [
    {
      name: 'TRGVC-Studio-Setup-2.5.0.exe',
      browser_download_url:
        'https://github.com/stbtamas/trgvc-studio/releases/download/v2.5.0/TRGVC-Studio-Setup-2.5.0.exe',
      size: 112_000_000,
    },
    {
      name: 'TRGVC-Studio-2.5.0-mac-arm64.dmg',
      browser_download_url:
        'https://github.com/stbtamas/trgvc-studio/releases/download/v2.5.0/TRGVC-Studio-2.5.0-mac-arm64.dmg',
      size: 118_000_000,
    },
    {
      name: 'TRGVC-Studio-2.5.0-mac-x64.dmg',
      browser_download_url:
        'https://github.com/stbtamas/trgvc-studio/releases/download/v2.5.0/TRGVC-Studio-2.5.0-mac-x64.dmg',
      size: 121_000_000,
    },
    {
      name: 'TRGVC-Studio-2.5.0-linux-x64.AppImage',
      browser_download_url:
        'https://github.com/stbtamas/trgvc-studio/releases/download/v2.5.0/TRGVC-Studio-2.5.0-linux-x64.AppImage',
      size: 115_000_000,
    },
    {
      name: 'TRGVC-Studio-2.5.0-linux-x64.deb',
      browser_download_url:
        'https://github.com/stbtamas/trgvc-studio/releases/download/v2.5.0/TRGVC-Studio-2.5.0-linux-x64.deb',
      size: 98_000_000,
    },
  ];

  const winAsset = selectPlatformReleaseAsset(assets, 'win32', 'x64');
  assert.equal(winAsset?.name, 'TRGVC-Studio-Setup-2.5.0.exe');

  const macArmAsset = selectPlatformReleaseAsset(assets, 'darwin', 'arm64');
  assert.equal(macArmAsset?.name, 'TRGVC-Studio-2.5.0-mac-arm64.dmg');

  const macIntelAsset = selectPlatformReleaseAsset(assets, 'darwin', 'x64');
  assert.equal(macIntelAsset?.name, 'TRGVC-Studio-2.5.0-mac-x64.dmg');

  const linuxAsset = selectPlatformReleaseAsset(assets, 'linux', 'x64');
  assert.equal(linuxAsset?.name, 'TRGVC-Studio-2.5.0-linux-x64.AppImage');

  const releasePayload = {
    tag_name: 'v2.5.0',
    published_at: '2026-12-16T12:00:00Z',
    html_url: 'https://github.com/stbtamas/trgvc-studio/releases/tag/v2.5.0',
    assets,
  };

  const macManifest = normalizeUpdateManifest(releasePayload, {
    targetPlatform: 'darwin',
    targetArch: 'arm64',
  });
  assert.equal(macManifest?.assetName, 'TRGVC-Studio-2.5.0-mac-arm64.dmg');
  assert.equal(macManifest?.installerUrl, assets[1].browser_download_url);

  const linuxManifest = normalizeUpdateManifest(releasePayload, {
    targetPlatform: 'linux',
    targetArch: 'x64',
  });
  assert.equal(linuxManifest?.assetName, 'TRGVC-Studio-2.5.0-linux-x64.AppImage');
  assert.equal(linuxManifest?.installerUrl, assets[3].browser_download_url);

  const expandedHtml = `
    <a href="/stbtamas/trgvc-studio/releases/download/v2.5.0/TRGVC-Studio-Setup-2.5.0.exe">exe</a>
    <a href="/stbtamas/trgvc-studio/releases/download/v2.5.0/TRGVC-Studio-2.5.0-mac-arm64.dmg">dmg</a>
    <a href="/stbtamas/trgvc-studio/releases/download/v2.5.0/TRGVC-Studio-2.5.0-linux-x64.AppImage">appimage</a>
  `;
  const parsedMac = parseGithubExpandedAssetsHtml(
    expandedHtml,
    'stbtamas',
    'trgvc-studio',
    'v2.5.0',
    'darwin',
    'arm64'
  );
  assert.equal(parsedMac.installerName, 'TRGVC-Studio-2.5.0-mac-arm64.dmg');

  const parsedLinux = parseGithubExpandedAssetsHtml(
    expandedHtml,
    'stbtamas',
    'trgvc-studio',
    'v2.5.0',
    'linux',
    'x64'
  );
  assert.equal(parsedLinux.installerName, 'TRGVC-Studio-2.5.0-linux-x64.AppImage');
});





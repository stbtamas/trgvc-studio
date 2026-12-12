import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const desktopSecurity = require('../../electron/desktopSecurity.cjs') as {
  isAllowedAppOrigin: (url: string, port: number) => boolean;
  isAllowedAuthPopupUrl: (url: string) => boolean;
  isAllowedAuthPopupInitialUrl: (url: string) => boolean;
  sanitizeElectronUserAgentForGoogleAuth: (ua: string) => string;
  sanitizeSecChUaForGoogleAuth: (header: string, chromeVersion?: string) => string;
  isAllowedTitleBarTheme: (theme: string) => boolean;
  isAllowedGithubUpdateUrl: (url: string) => boolean;
  shouldSendGithubAuthHeader: (url: string) => boolean;
  isSafeExternalUrl: (url: string) => boolean;
  sanitizeSaveFilename: (name: string, fallback?: string) => string;
  resolveAllowedAppFolder: (folderKey: string, installDir: string) => string | null;
  isAllowedWindowAction: (action: string) => boolean;
  buildSilentInPlaceNsisArgs: (installDir?: string) => string[];
  getPreservedDesktopQuitStorages: () => string[];
};

test('isAllowedAppOrigin permits only local embedded studio origin matching active port', () => {
  assert.equal(desktopSecurity.isAllowedAppOrigin('http://localhost:3000/', 3000), true);
  assert.equal(desktopSecurity.isAllowedAppOrigin('http://127.0.0.1:41234/studio', 41234), true);
  assert.equal(desktopSecurity.isAllowedAppOrigin('http://localhost:3001/', 3000), false);
  assert.equal(desktopSecurity.isAllowedAppOrigin('https://evil.example.com/', 3000), false);
  assert.equal(desktopSecurity.isAllowedAppOrigin('file:///C:/Windows/System32/cmd.exe', 3000), false);
  assert.equal(desktopSecurity.isAllowedAppOrigin('javascript:alert(1)', 3000), false);
});

test('isAllowedAuthPopupUrl and initial handoff allow Firebase & Google OAuth popups while blocking untrusted domains', () => {
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://accounts.google.com/o/oauth2/auth'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://consent.google.com/m?continue=https://accounts.google.com'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://myaccount.google.com/intro'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://www.google.com/recaptcha/api2/anchor'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://trgvc-website-514821.firebaseapp.com/__/auth/handler'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('http://accounts.google.com/insecure'),
    false
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://user:pass@accounts.google.com/o/oauth2/auth'),
    false
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://evil-google.com/phish'),
    false
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://accounts.google.hu/v3/signin/identifier'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://accounts.google.co.uk/o/oauth2/auth'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://www.recaptcha.net/recaptcha/api2/anchor'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://evil-google.hu/phish'),
    false
  );
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://google.com.evil.com/phish'),
    false
  );
  assert.equal(desktopSecurity.isAllowedAuthPopupInitialUrl('about:blank'), true);
  assert.equal(desktopSecurity.isAllowedAuthPopupInitialUrl(''), true);
  assert.equal(
    desktopSecurity.isAllowedAuthPopupInitialUrl('https://evil-google.com/phish'),
    false
  );
});

test('sanitizeElectronUserAgentForGoogleAuth and sanitizeSecChUaForGoogleAuth remove Electron tokens', () => {
  const raw =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) trgvc-studio/2.0.0 Chrome/136.0.0.0 Electron/45.5.0 Safari/537.36';
  const cleaned = desktopSecurity.sanitizeElectronUserAgentForGoogleAuth(raw);
  assert.doesNotMatch(cleaned, /Electron\//i);
  assert.doesNotMatch(cleaned, /trgvc-studio\//i);
  assert.match(cleaned, /Chrome\/136\.0\.0\.0/);
  assert.match(cleaned, /Safari\/537\.36/);

  const cleanedHints = desktopSecurity.sanitizeSecChUaForGoogleAuth(
    '"Not)A;Brand";v="99", "Chromium";v="136", "Electron";v="36"',
    '136.0.7103.48'
  );
  assert.doesNotMatch(cleanedHints, /Electron/i);
  assert.match(cleanedHints, /"Google Chrome";v="136"/);
  assert.match(cleanedHints, /"Chromium";v="136"/);

  assert.equal(desktopSecurity.isAllowedTitleBarTheme('dark'), true);
  assert.equal(desktopSecurity.isAllowedTitleBarTheme('light'), true);
  assert.equal(desktopSecurity.isAllowedTitleBarTheme('invalid'), false);
});

test('isAllowedGithubUpdateUrl and shouldSendGithubAuthHeader permit GitHub CDN redirects safely without leaking tokens', () => {
  assert.equal(
    desktopSecurity.isAllowedGithubUpdateUrl('https://github.com/stbtamas/trgvc-studio/releases/download/v2.1.0/setup.exe'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedGithubUpdateUrl('https://objects.githubusercontent.com/asset/123'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedGithubUpdateUrl('https://github-releases.githubusercontent.com/asset/123'),
    true
  );
  assert.equal(
    desktopSecurity.isAllowedGithubUpdateUrl('https://release-assets.githubusercontent.com/asset/123'),
    true
  );
  assert.equal(desktopSecurity.isAllowedGithubUpdateUrl('https://evil-githubusercontent.com/setup.exe'), false);
  assert.equal(desktopSecurity.isAllowedGithubUpdateUrl('http://github.com/stbtamas/trgvc-studio'), false);
  assert.equal(desktopSecurity.isAllowedGithubUpdateUrl('https://evil.example.com/setup.exe'), false);

  assert.equal(desktopSecurity.shouldSendGithubAuthHeader('https://github.com/stbtamas/trgvc-studio/releases/download/v2.1.0/setup.exe'), true);
  assert.equal(desktopSecurity.shouldSendGithubAuthHeader('https://api.github.com/repos/stbtamas/trgvc-studio/releases/latest'), true);
  assert.equal(desktopSecurity.shouldSendGithubAuthHeader('https://release-assets.githubusercontent.com/asset/123'), false);
  assert.equal(desktopSecurity.shouldSendGithubAuthHeader('https://objects.githubusercontent.com/asset/123'), false);
});

test('isSafeExternalUrl permits strictly HTTPS URLs and blocks dangerous schemes', () => {
  assert.equal(desktopSecurity.isSafeExternalUrl('https://aistudio.google.com/apikey'), true);
  assert.equal(desktopSecurity.isSafeExternalUrl('http://example.com'), false);
  assert.equal(desktopSecurity.isSafeExternalUrl('file:///C:/Windows/win.ini'), false);
  assert.equal(desktopSecurity.isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(desktopSecurity.isSafeExternalUrl('ms-msdt:/id'), false);
});

test('sanitizeSaveFilename strips directory traversal and Windows invalid filename characters', () => {
  assert.equal(
    desktopSecurity.sanitizeSaveFilename('../../Windows/System32/bad:file*.mp4'),
    'bad_file_.mp4'
  );
  assert.equal(desktopSecurity.sanitizeSaveFilename('...'), 'trgvc-export.bin');
  assert.equal(desktopSecurity.sanitizeSaveFilename('my-track-4k.mp4'), 'my-track-4k.mp4');
});

test('resolveAllowedAppFolder restricts access strictly to allowlisted install and logs folders', () => {
  const base = path.resolve('/tmp/trgvc-install');
  assert.equal(desktopSecurity.resolveAllowedAppFolder('install', base), base);
  assert.equal(desktopSecurity.resolveAllowedAppFolder('logs', base), path.join(base, 'logs'));
  assert.equal(desktopSecurity.resolveAllowedAppFolder('../System32', base), null);
  assert.equal(desktopSecurity.resolveAllowedAppFolder('runtime', base), null);
});

test('isAllowedWindowAction enforces strict window control allowlist', () => {
  assert.equal(desktopSecurity.isAllowedWindowAction('minimize'), true);
  assert.equal(desktopSecurity.isAllowedWindowAction('maximize'), true);
  assert.equal(desktopSecurity.isAllowedWindowAction('toggle-fullscreen'), true);
  assert.equal(desktopSecurity.isAllowedWindowAction('close'), true);
  assert.equal(desktopSecurity.isAllowedWindowAction('exec-shell'), false);
});

test('buildSilentInPlaceNsisArgs produces silent in-place upgrade flags targeting existing install dir', () => {
  assert.deepEqual(
    desktopSecurity.buildSilentInPlaceNsisArgs('C:\\Users\\Demo\\AppData\\Local\\Programs\\TRGVC Studio\\'),
    ['/S', '--updated', '--force-run', '/D=C:\\Users\\Demo\\AppData\\Local\\Programs\\TRGVC Studio']
  );
  // Rejects unsafe or non-Windows paths for /D= while preserving silent flags
  assert.deepEqual(desktopSecurity.buildSilentInPlaceNsisArgs('/linux/path'), [
    '/S',
    '--updated',
    '--force-run',
  ]);
  assert.deepEqual(desktopSecurity.buildSilentInPlaceNsisArgs('C:\\Bad"Path\\App'), [
    '/S',
    '--updated',
    '--force-run',
  ]);
});

test('getPreservedDesktopQuitStorages never wipes localstorage, indexdb, or cookies on exit/update', () => {
  const cleared = desktopSecurity.getPreservedDesktopQuitStorages();
  assert.ok(cleared.includes('cachestorage'));
  assert.ok(cleared.includes('shadercache'));
  assert.equal(cleared.includes('localstorage'), false);
  assert.equal(cleared.includes('indexdb'), false);
  assert.equal(cleared.includes('cookies'), false);
});



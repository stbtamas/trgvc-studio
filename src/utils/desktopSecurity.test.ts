import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const desktopSecurity = require('../../electron/desktopSecurity.cjs') as {
  isAllowedAppOrigin: (url: string, port: number) => boolean;
  isAllowedAuthPopupUrl: (url: string) => boolean;
  isSafeExternalUrl: (url: string) => boolean;
  sanitizeSaveFilename: (name: string, fallback?: string) => string;
  resolveAllowedAppFolder: (folderKey: string, installDir: string) => string | null;
  isAllowedWindowAction: (action: string) => boolean;
};

test('isAllowedAppOrigin permits only local embedded studio origin matching active port', () => {
  assert.equal(desktopSecurity.isAllowedAppOrigin('http://localhost:3000/', 3000), true);
  assert.equal(desktopSecurity.isAllowedAppOrigin('http://127.0.0.1:41234/studio', 41234), true);
  assert.equal(desktopSecurity.isAllowedAppOrigin('http://localhost:3001/', 3000), false);
  assert.equal(desktopSecurity.isAllowedAppOrigin('https://evil.example.com/', 3000), false);
  assert.equal(desktopSecurity.isAllowedAppOrigin('file:///C:/Windows/System32/cmd.exe', 3000), false);
  assert.equal(desktopSecurity.isAllowedAppOrigin('javascript:alert(1)', 3000), false);
});

test('isAllowedAuthPopupUrl allows Firebase & Google OAuth popups while blocking untrusted domains', () => {
  assert.equal(
    desktopSecurity.isAllowedAuthPopupUrl('https://accounts.google.com/o/oauth2/auth'),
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
    desktopSecurity.isAllowedAuthPopupUrl('https://evil-google.com/phish'),
    false
  );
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
  assert.equal(desktopSecurity.sanitizeSaveFilename('...'), 'vexora-export.bin');
  assert.equal(desktopSecurity.sanitizeSaveFilename('my-track-4k.mp4'), 'my-track-4k.mp4');
});

test('resolveAllowedAppFolder restricts access strictly to allowlisted install and logs folders', () => {
  const base = path.resolve('/tmp/vexora-install');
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

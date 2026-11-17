import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldIncludeInWindowsInstallerKit } from './windowsInstallerKit';

test('includes core application, prebuilt dist, and Windows installer scripts', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('Install-SIGNAL-Windows.cmd'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('Build-Installer-EXE.cmd'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/install.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/build-exe.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('server.ts'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('package.json'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('dist/index.html'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('public/assets/aistudio/logoback_18eb1053.png'), true);
});

test('excludes node_modules, secrets (.env), test artifacts, and large binaries', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('node_modules/express/index.js'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('.git/HEAD'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('.playwright-cli/r1-vis-changes.png'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('.env'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('SIGNAL-TRGVC-Setup.exe'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('clip.mp4'), false);
});

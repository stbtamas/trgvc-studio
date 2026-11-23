import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldIncludeInWindowsInstallerKit,
  WINDOWS_INSTALLER_ARCHIVE_NAME,
  WINDOWS_INSTALLER_DOWNLOAD_PATH,
  WINDOWS_INSTALLER_EXE_NAME,
  WINDOWS_INSTALLER_ROOT_DIR,
} from './windowsInstallerKit';

test('exports expected single-file installer.exe and VEXORA kit constants', () => {
  assert.equal(WINDOWS_INSTALLER_EXE_NAME, 'installer.exe');
  assert.equal(WINDOWS_INSTALLER_DOWNLOAD_PATH, '/api/installer/installer.exe');
  assert.equal(WINDOWS_INSTALLER_ROOT_DIR, 'VEXORA-TRGVC-Studio');
  assert.ok(WINDOWS_INSTALLER_ARCHIVE_NAME.endsWith('.zip'));
});

test('includes core application, prebuilt dist, and Windows GUI installer scripts', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/setup-gui.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/install.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/launch.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/build-exe.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('server.ts'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('package.json'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('dist/index.html'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('public/assets/aistudio/logoback_18eb1053.png'), true);
});

test('excludes node_modules, secrets (.env), dev/runtime artifacts, and large binaries', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('node_modules/express/index.js'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('.git/HEAD'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('.playwright-cli/r1-vis-changes.png'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('dev-dist/sw.js'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('runtime/node/node.exe'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('.env'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('installer.exe'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('install.exe'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('clip.mp4'), false);
});

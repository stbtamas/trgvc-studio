import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  shouldIncludeInWindowsInstallerKit,
  WINDOWS_INSTALLER_ARCHIVE_NAME,
  WINDOWS_INSTALLER_DOWNLOAD_PATH,
  WINDOWS_INSTALLER_EXE_NAME,
  WINDOWS_INSTALLER_ROOT_DIR,
} from './windowsInstallerKit';

const REPO_ROOT = process.cwd();

test('exports expected single-file setup.exe and VEXORA kit constants', () => {
  assert.equal(WINDOWS_INSTALLER_EXE_NAME, 'setup.exe');
  assert.equal(WINDOWS_INSTALLER_DOWNLOAD_PATH, '/api/installer/setup.exe');
  assert.equal(WINDOWS_INSTALLER_ROOT_DIR, 'VEXORA-TRGVC-Studio');
  assert.ok(WINDOWS_INSTALLER_ARCHIVE_NAME.endsWith('.zip'));
});

test('includes core application, prebuilt dist, and Windows GUI installer & API key config scripts', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/setup-gui.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/install.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/launch.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/build-exe.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/configure-api-key.ps1'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('windows/configure-api-key-silent.vbs'), true);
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

test('Windows setup GUI & post-install API key menu enforce masked input, env-var handoff, and Start Menu wiring', () => {
  const setupGui = fs.readFileSync(path.join(REPO_ROOT, 'windows/setup-gui.ps1'), 'utf8');
  const installPs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/install.ps1'), 'utf8');
  const configPs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/configure-api-key.ps1'), 'utf8');
  const configVbs = fs.readFileSync(path.join(REPO_ROOT, 'windows/configure-api-key-silent.vbs'), 'utf8');

  // Setup GUI masks input, passes key strictly via child EnvironmentVariables (not CLI args), offers folder picker & shortcut toggles
  assert.match(setupGui, /UseSystemPasswordChar\s*=\s*\$true/);
  assert.match(setupGui, /EnvironmentVariables\['VEXORA_SETUP_GEMINI_KEY'\]/);
  assert.doesNotMatch(setupGui, /\$psi\.Arguments.*enteredKey/);
  assert.match(setupGui, /https:\/\/aistudio\.google\.com\/apikey/);
  assert.match(setupGui, /FolderBrowserDialog/);
  assert.match(setupGui, /-NoDesktopShortcut/);
  assert.match(setupGui, /-SkipLaunch/);

  // install.ps1 clears env var immediately, registers Start Menu shortcut, honors shortcut/launch flags, and never logs the raw key
  assert.match(installPs1, /Remove-Item\s+Env:\\VEXORA_SETUP_GEMINI_KEY/);
  assert.match(installPs1, /Configure Gemini API Key\.lnk/);
  assert.match(installPs1, /configure-api-key-silent\.vbs/);
  assert.match(installPs1, /\[switch\]\$NoDesktopShortcut/);
  assert.match(installPs1, /\[switch\]\$SkipLaunch/);
  assert.doesNotMatch(installPs1, /Write-SetupLog.*\$(?:cleanKey|setupGeminiKey|escapedKey)/);

  // Post-install dialog masks input, strips CR/LF control chars, supports Remove Key, and restarts studio
  assert.match(configPs1, /UseSystemPasswordChar\s*=\s*\$true/);
  assert.match(configPs1, /\[\\r\\n\\x00-\\x1F\\x7F\]/);
  assert.match(configPs1, /stop\.ps1/);
  assert.match(configPs1, /launch\.ps1/);
  assert.match(configPs1, /Remove Key/);
  assert.match(configVbs, /configure-api-key\.ps1/);
});

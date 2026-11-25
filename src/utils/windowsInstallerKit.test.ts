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

test('exports expected single-file setup.exe and VEXORA Studio by TRGVC kit constants', () => {
  assert.equal(WINDOWS_INSTALLER_EXE_NAME, 'setup.exe');
  assert.equal(WINDOWS_INSTALLER_DOWNLOAD_PATH, '/api/installer/setup.exe');
  assert.equal(WINDOWS_INSTALLER_ROOT_DIR, 'VEXORA Studio by TRGVC');
  assert.equal(WINDOWS_INSTALLER_ARCHIVE_NAME, 'VEXORA-Studio-by-TRGVC-Windows-Setup-Kit.zip');
});

test('includes native Electron desktop shell, bundled desktop server, prebuilt dist, and Windows setup scripts', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('Install-VEXORA-Studio-by-TRGVC.cmd'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('Launch-VEXORA-Studio-by-TRGVC.cmd'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('electron/main.cjs'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('electron/preload.cjs'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('electron/desktopSecurity.cjs'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('electron-builder.yml'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('dist-desktop/server.cjs'), true);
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

test('excludes node_modules, secrets (.env), release outputs, dev/runtime artifacts, and large binaries', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('node_modules/express/index.js'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('.git/HEAD'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('.playwright-cli/r1-vis-changes.png'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('dev-dist/sw.js'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('runtime/node/node.exe'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('release/setup.exe'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('resources/app/dist/index.html'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('.env'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('installer.exe'), false);
  assert.equal(shouldIncludeInWindowsInstallerKit('setup.exe'), false);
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

  // Post-install dialog masks input, strips CR/LF control chars, supports Remove Key, and restarts native desktop exe
  assert.match(configPs1, /UseSystemPasswordChar\s*=\s*\$true/);
  assert.match(configPs1, /\[\\r\\n\\x00-\\x1F\\x7F\]/);
  assert.match(configPs1, /stop\.ps1/);
  assert.match(configPs1, /VEXORA Studio by TRGVC\.exe/);
  assert.match(configPs1, /Remove Key/);
  assert.match(configVbs, /configure-api-key\.ps1/);
});

test('Windows installer & launcher build a true native Windows desktop app (zero Edge/Chrome browser launch)', () => {
  const installPs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/install.ps1'), 'utf8');
  const launchPs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/launch.ps1'), 'utf8');
  const stopPs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/stop.ps1'), 'utf8');
  const updatePs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/update.ps1'), 'utf8');
  const buildExePs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/build-exe.ps1'), 'utf8');
  const electronMain = fs.readFileSync(path.join(REPO_ROOT, 'electron/main.cjs'), 'utf8');
  const viteConfig = fs.readFileSync(path.join(REPO_ROOT, 'vite.config.ts'), 'utf8');

  // Zero browser app launching anywhere in install or launch scripts
  assert.doesNotMatch(launchPs1, /msedge\.exe|chrome\.exe|--app=/i);
  assert.doesNotMatch(installPs1, /msedge\.exe|chrome\.exe|--app=/i);

  // Direct native Electron Windows executable installation & shortcut target
  assert.match(installPs1, /VEXORA Studio by TRGVC\.exe/);
  assert.match(installPs1, /Ensure-NativeDesktopRuntime/);
  assert.match(installPs1, /Verify-ElectronZipChecksum/);
  assert.match(installPs1, /resources\\app/);
  assert.match(installPs1, /dist-desktop\\server\.cjs/);
  assert.match(installPs1, /-TargetPath\s+\$NativeExePath/);
  assert.match(launchPs1, /VEXORA Studio by TRGVC\.exe/);

  // Hardened native Electron desktop shell settings
  assert.match(electronMain, /nodeIntegration:\s*false/);
  assert.match(electronMain, /contextIsolation:\s*true/);
  assert.match(electronMain, /sandbox:\s*true/);
  assert.match(electronMain, /ELECTRON_RUN_AS_NODE:\s*'1'/);
  assert.match(electronMain, /HOST:\s*'127\.0\.0\.1'/);
  assert.match(electronMain, /requestSingleInstanceLock/);

  // PowerShell 5.1 stderr guards & Vite code splitting preserved
  assert.match(installPs1, /function\s+Invoke-NativeCli/);
  assert.match(installPs1, /\$ErrorActionPreference\s*=\s*'Continue'/);
  assert.match(updatePs1, /\$ErrorActionPreference\s*=\s*'Continue'/);
  assert.match(buildExePs1, /\$ErrorActionPreference\s*=\s*'Continue'/);
  assert.match(viteConfig, /rolldownOptions/);
  assert.match(viteConfig, /codeSplitting/);

  // Process cleanup & live API key verification preserved
  assert.match(installPs1, /\$bundledStopScript\s*=\s*Join-Path\s+\$SourceRoot\s+'windows\\stop\.ps1'/);
  assert.match(stopPs1, /VEXORA Studio by TRGVC\.exe/);
  assert.match(stopPs1, /Win32_Process/);
});

test('handles unbuilt GitHub checkouts without vite errors and provides CLI + GitHub Actions setup.exe builds', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('.github/workflows/build-windows-setup.yml'), false);

  const installPs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/install.ps1'), 'utf8');
  const buildExePs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/build-exe.ps1'), 'utf8');
  const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };
  const buildSetupScript = fs.readFileSync(path.join(REPO_ROOT, 'scripts/build-setup-exe.ts'), 'utf8');
  const workflowYml = fs.readFileSync(
    path.join(REPO_ROOT, '.github/workflows/build-windows-setup.yml'),
    'utf8'
  );

  // install.ps1 checks for vite.cmd + esbuild and runs npm install --include=dev (plus portable Node fallback) before npm run build
  assert.match(installPs1, /node_modules\\\.bin\\vite\.cmd/);
  assert.match(installPs1, /node_modules\\esbuild\\package\.json/);
  assert.match(installPs1, /'--include=dev'/);
  assert.match(installPs1, /nodejs\.org\/dist\//);

  // build-exe.ps1 also auto-installs dev dependencies before npm run build
  assert.match(buildExePs1, /node_modules\\\.bin\\vite\.cmd/);
  assert.match(buildExePs1, /--include=dev/);

  // Cross-platform CLI builder & package.json script exist and produce release/setup.exe
  assert.equal(pkgJson.scripts?.['build:setup-exe'], 'npm run build && tsx scripts/build-setup-exe.ts');
  assert.match(buildSetupScript, /buildWindowsSelfExtractingExe/);
  assert.match(buildSetupScript, /dist-desktop/);

  // GitHub Actions workflow builds, verifies, uploads artifact, and attaches to v* Releases
  assert.match(workflowYml, /npm run build:setup-exe/);
  assert.match(workflowYml, /actions\/upload-artifact@v4/);
  assert.match(workflowYml, /softprops\/action-gh-release@v2/);
  assert.match(workflowYml, /release\/setup\.exe/);
});


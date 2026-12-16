import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildWindowsInstallerExeName,
  buildWindowsUpdaterWatchdogPs1,
  shouldIncludeInWindowsInstallerKit,
  WINDOWS_INSTALLER_ARCHIVE_NAME,
  WINDOWS_INSTALLER_DOWNLOAD_PATH,
  WINDOWS_INSTALLER_EXE_NAME,
  WINDOWS_INSTALLER_ROOT_DIR,
} from './windowsInstallerKit';
import { APP_VERSION } from './appVersion';

const REPO_ROOT = process.cwd();

test('exports expected versioned TRGVC-Studio-Setup-<version>.exe and kit constants', () => {
  assert.equal(buildWindowsInstallerExeName('2.4.1'), 'TRGVC-Studio-Setup-2.4.1.exe');
  assert.equal(buildWindowsInstallerExeName('v2.4.54'), 'TRGVC-Studio-Setup-2.4.54.exe');
  assert.equal(buildWindowsInstallerExeName(''), 'TRGVC-Studio-Setup.exe');
  assert.equal(WINDOWS_INSTALLER_EXE_NAME, `TRGVC-Studio-Setup-${APP_VERSION}.exe`);
  assert.equal(WINDOWS_INSTALLER_DOWNLOAD_PATH, '/api/installer/setup.exe');
  assert.equal(WINDOWS_INSTALLER_ROOT_DIR, 'TRGVC Studio');
  assert.equal(WINDOWS_INSTALLER_ARCHIVE_NAME, 'TRGVC-Studio-Windows-Setup-Kit.zip');
});

test('includes native Electron desktop shell, bundled desktop server, prebuilt dist, and Windows setup scripts', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('Install-TRGVC-Studio.cmd'), true);
  assert.equal(shouldIncludeInWindowsInstallerKit('Launch-TRGVC-Studio.cmd'), true);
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
  assert.match(setupGui, /EnvironmentVariables\['TRGVC_SETUP_GEMINI_KEY'\]/);
  assert.doesNotMatch(setupGui, /\$psi\.Arguments.*enteredKey/);
  assert.match(setupGui, /https:\/\/aistudio\.google\.com\/apikey/);
  assert.match(setupGui, /FolderBrowserDialog/);
  assert.match(setupGui, /-NoDesktopShortcut/);
  assert.match(setupGui, /-SkipLaunch/);

  // install.ps1 clears env var immediately, registers Start Menu shortcut, honors shortcut/launch flags, and never logs the raw key
  assert.match(installPs1, /Remove-Item\s+Env:\\TRGVC_SETUP_GEMINI_KEY/);
  assert.match(installPs1, /Configure Gemini API Key\.lnk/);
  assert.match(installPs1, /configure-api-key-silent\.vbs/);
  assert.match(installPs1, /\[switch\]\$NoDesktopShortcut/);
  assert.match(installPs1, /\[switch\]\$SkipLaunch/);
  assert.doesNotMatch(installPs1, /Write-SetupLog.*\$(?:cleanKey|setupGeminiKey|escapedKey)/);

  // Post-install dialog masks input, writes to writable %APPDATA% (not read-only Program Files), strips CR/LF, escapes Save && Apply, and avoids UTF-8 mojibake
  assert.match(configPs1, /UseSystemPasswordChar\s*=\s*\$true/);
  assert.match(configPs1, /\$env:APPDATA/);
  assert.match(configPs1, /\[\\r\\n\\x00-\\x1F\\x7F\]/);
  assert.match(configPs1, /Save && Apply/);
  assert.doesNotMatch(configPs1, /[—•â€]/);
  assert.match(configPs1, /stop\.ps1/);
  assert.match(configPs1, /TRGVC Studio\.exe/);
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
  assert.match(installPs1, /TRGVC Studio\.exe/);
  assert.match(installPs1, /Ensure-NativeDesktopRuntime/);
  assert.match(installPs1, /Verify-ElectronZipChecksum/);
  assert.match(installPs1, /resources\\app/);
  assert.match(installPs1, /dist-desktop\\server\.cjs/);
  assert.match(installPs1, /-TargetPath\s+\$NativeExePath/);
  assert.match(launchPs1, /TRGVC Studio\.exe/);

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
  assert.match(stopPs1, /TRGVC Studio\.exe/);
  assert.match(stopPs1, /Win32_Process/);
});

test('integrates Electron Builder NSIS configuration to generate native release/setup.exe', () => {
  assert.equal(shouldIncludeInWindowsInstallerKit('.github/workflows/build-windows-setup.yml'), false);

  const installPs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/install.ps1'), 'utf8');
  const buildExePs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/build-exe.ps1'), 'utf8');
  const electronBuilderYml = fs.readFileSync(path.join(REPO_ROOT, 'electron-builder.yml'), 'utf8');
  const installerNsh = fs.readFileSync(path.join(REPO_ROOT, 'build-resources/installer.nsh'), 'utf8');
  const iconIco = fs.readFileSync(path.join(REPO_ROOT, 'build-resources/icon.ico'));
  const electronMain = fs.readFileSync(path.join(REPO_ROOT, 'electron/main.cjs'), 'utf8');
  const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as {
    main?: string;
    scripts?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const workflowYml = fs.readFileSync(
    path.join(REPO_ROOT, '.github/workflows/build-windows-setup.yml'),
    'utf8'
  );

  // package.json declares electron + electron-builder and uses Electron Builder for build:setup-exe & dist:win
  assert.equal(pkgJson.main, 'electron/main.cjs');
  assert.ok(pkgJson.devDependencies?.electron, 'electron must be in devDependencies');
  assert.ok(pkgJson.devDependencies?.['electron-builder'], 'electron-builder must be in devDependencies');
  assert.match(pkgJson.scripts?.['build:setup-exe'] ?? '', /electron-builder\s+--win\s+nsis\s+--x64/);
  assert.match(
    pkgJson.scripts?.['build:setup-exe'] ?? '',
    /--publish\s+never/,
    'build:setup-exe must pass --publish never so GitHub Actions CI does not fail requiring GH_TOKEN'
  );
  assert.equal(pkgJson.scripts?.['dist:win'], 'npm run build:setup-exe');
  assert.equal(pkgJson.scripts?.['build:icon'], 'node scripts/generate-win-icon.mjs');

  // electron-builder.yml configures native NSIS x64 setup.exe with icon.ico, branded BMP artwork, installer.nsh, extraResources, and zero node_modules bloat
  assert.match(electronBuilderYml, /appId:\s*com\.trgvc\.studio/);
  assert.match(electronBuilderYml, /productName:\s*TRGVC Studio/);
  assert.match(electronBuilderYml, /output:\s*release/);
  assert.match(electronBuilderYml, /buildResources:\s*build-resources/);
  assert.match(electronBuilderYml, /artifactName:\s*TRGVC-Studio-Setup-\$\{version\}\.exe/);
  assert.match(electronBuilderYml, /warningsAsErrors:\s*false/);
  assert.match(electronBuilderYml, /icon:\s*build-resources\/icon\.ico/);
  assert.match(electronBuilderYml, /installerHeader:\s*build-resources\/installerHeader\.bmp/);
  assert.match(electronBuilderYml, /installerSidebar:\s*build-resources\/installerSidebar\.bmp/);
  assert.match(electronBuilderYml, /uninstallerSidebar:\s*build-resources\/uninstallerSidebar\.bmp/);
  assert.match(electronBuilderYml, /signAndEditExecutable:\s*true/);
  assert.match(electronBuilderYml, /include:\s*build-resources\/installer\.nsh/);
  assert.match(electronBuilderYml, /!node_modules\/\*\*\/\*/);
  assert.match(electronBuilderYml, /dist-desktop\/server\.cjs/);

  // Branded 24-bit uncompressed NSIS BMP artwork matches exact MUI2 pixel specs (164x314 sidebar, 150x57 header)
  const verifyBmp24 = (relPath: string, expectedW: number, expectedH: number) => {
    const buf = fs.readFileSync(path.join(REPO_ROOT, relPath));
    assert.equal(buf.subarray(0, 2).toString('ascii'), 'BM', `${relPath} must have BM signature`);
    assert.equal(buf.readInt32LE(18), expectedW, `${relPath} width mismatch`);
    assert.equal(buf.readInt32LE(22), expectedH, `${relPath} height mismatch`);
    assert.equal(buf.readUInt16LE(28), 24, `${relPath} must be 24-bit RGB BMP`);
    assert.equal(buf.readUInt32LE(30), 0, `${relPath} must be uncompressed BI_RGB`);
    const rowStride = Math.ceil((expectedW * 3) / 4) * 4;
    assert.equal(buf.length, 54 + rowStride * expectedH, `${relPath} byte length mismatch`);
  };
  verifyBmp24('build-resources/installerSidebar.bmp', 164, 314);
  verifyBmp24('build-resources/uninstallerSidebar.bmp', 164, 314);
  verifyBmp24('build-resources/installerHeader.bmp', 150, 57);

  // Multi-resolution Windows ICO header (00 00 01 00) with 256x256 first entry (width=0, height=0)
  assert.equal(iconIco.readUInt16LE(0), 0);
  assert.equal(iconIco.readUInt16LE(2), 1);
  assert.ok(iconIco.readUInt16LE(4) >= 4, 'icon.ico should contain multiple icon resolutions');
  assert.equal(iconIco[6], 0); // 256px width
  assert.equal(iconIco[7], 0); // 256px height

  // NSIS custom hooks provide HiDPI rendering, branded Welcome/Finish wizard pages, preserve login/profile AppData &
  // shortcuts across in-place updates (${isUpdated}), back up & restore profile across upgrades from older builds,
  // and clean AppData ONLY on true uninstall
  assert.match(electronBuilderYml, /deleteAppDataOnUninstall:\s*false/);
  assert.match(electronBuilderYml, /createDesktopShortcut:\s*true/);
  assert.match(installerNsh, /!macro\s+customHeader/);
  assert.match(installerNsh, /ManifestDPIAware\s+true/);
  assert.match(installerNsh, /!macro\s+customWelcomePage/);
  assert.match(installerNsh, /!macro\s+customFinishPage/);
  assert.match(installerNsh, /!macro\s+customInit/);
  assert.match(installerNsh, /!macro\s+customInstall/);
  assert.match(installerNsh, /!macro\s+customUnInstall/);
  assert.match(installerNsh, /\$\{IfNot\}\s+\$\{isUpdated\}/);
  assert.match(installerNsh, /trgvc-upgrade-profile-backup/);
  assert.match(installerNsh, /Configure Gemini API Key\.lnk/);
  assert.match(installerNsh, /IfFileExists\s+"\$APPDATA\\TRGVC Studio\\\.env"/);
  assert.match(installerNsh, /RMDir\s+\/r\s+"\$APPDATA\\TRGVC Studio"/);
  assert.match(installerNsh, /RMDir\s+\/r\s+"\$LOCALAPPDATA\\TRGVC Studio"/);

  // electron/main.cjs passes TRGVC_USER_CONFIG_DIR from app.getPath('userData'), triggers in-app modal via IPC,
  // launches silent in-place NSIS updates, retries single-instance lock on --updated, stores logs in userData,
  // flushes stale service workers on upgrade, and preserves Firebase login/profile storages across restarts & updates
  assert.match(electronMain, /app\.getPath\('userData'\)/);
  assert.match(electronMain, /TRGVC_USER_CONFIG_DIR:\s*userConfigDir/);
  assert.match(electronMain, /trgvc:open-api-key-modal/);
  assert.match(electronMain, /buildSilentInPlaceNsisArgs/);
  assert.match(electronMain, /getPreservedDesktopQuitStorages/);
  assert.match(electronMain, /getPostUpdateCacheClearStorages/);
  assert.match(electronMain, /acquireSingleInstanceLockWithRetry/);
  assert.match(electronMain, /did-fail-load/);
  assert.match(electronMain, /color:\s*'#00000000'/);
  assert.doesNotMatch(electronMain, /'localstorage'/);
  assert.doesNotMatch(electronMain, /'indexdb'/);

  // Start Hub & TopHeader reserve right-side safe area for Windows titleBarOverlay and match 44px height
  const homeLauncher = fs.readFileSync(path.join(REPO_ROOT, 'src/components/StudioHomeLauncher.tsx'), 'utf8');
  const topHeader = fs.readFileSync(path.join(REPO_ROOT, 'src/components/TopHeader.tsx'), 'utf8');
  const toolRail = fs.readFileSync(path.join(REPO_ROOT, 'src/components/StudioToolRail.tsx'), 'utf8');
  assert.match(homeLauncher, /pr-\[156px\]/);
  assert.match(homeLauncher, /trgvc-drag-region/);
  assert.match(topHeader, /pr-\[156px\]/);
  assert.match(toolRail, /rail-signin-btn/);
  assert.match(toolRail, /rail-account-btn/);

  // windows/update.ps1 passes NSIS /D= as a single verbatim string so spaces in install paths are never quoted
  const updatePs1 = fs.readFileSync(path.join(REPO_ROOT, 'windows/update.ps1'), 'utf8');
  assert.match(updatePs1, /\/S --updated --force-run \/D=\$cleanInstallDir/);

  // build-exe.ps1 delegates to Electron Builder instead of manual IExpress packaging
  assert.match(buildExePs1, /build:setup-exe/);
  assert.doesNotMatch(buildExePs1, /iexpress\.exe/i);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'scripts/build-setup-exe.ts')), false);

  // install.ps1 still safely auto-installs dependencies if run directly from raw source
  assert.match(installPs1, /node_modules\\\.bin\\vite\.cmd/);
  assert.match(installPs1, /'--include=dev'/);

  // GitHub Actions workflow runs Electron Builder on windows-latest using Node 24-native actions,
  // caches npm + Electron, gates releases with lint & unit tests, and publishes setup.exe + SHA256SUMS.txt
  assert.equal(pkgJson.scripts?.test, 'tsx --test src/utils/*.test.ts');
  assert.match(workflowYml, /runs-on:\s*windows-latest/);
  assert.match(workflowYml, /npm run lint/);
  assert.match(workflowYml, /npm test/);
  assert.ok(
    workflowYml.indexOf('npm test') < workflowYml.indexOf('prepare-release-build.mjs'),
    'npm test should run on clean source before prepare-release-build.mjs stamps release version mutations'
  );
  assert.match(workflowYml, /npm run build:setup-exe/);
  assert.match(workflowYml, /actions\/checkout@v7/);
  assert.match(workflowYml, /actions\/setup-node@v7/);
  assert.doesNotMatch(
    workflowYml,
    /cache:\s*'npm'/,
    'setup-node cache: npm fails when package-lock.json is not committed; cache npm via actions/cache keyed on package.json instead'
  );
  assert.match(workflowYml, /actions\/cache@v6/);
  assert.match(workflowYml, /C:\/npm\/cache/);
  assert.match(workflowYml, /hashFiles\('package-lock\.json',\s*'package\.json'\)/);
  assert.match(workflowYml, /actions\/upload-artifact@v7/);
  assert.match(workflowYml, /softprops\/action-gh-release@v3/);
  assert.doesNotMatch(
    workflowYml,
    /actions\/(checkout|setup-node|upload-artifact|cache)@v4|softprops\/action-gh-release@v2/
  );
  const prepareReleaseScript = fs.readFileSync(
    path.join(REPO_ROOT, 'scripts/prepare-release-build.mjs'),
    'utf8'
  );
  assert.match(prepareReleaseScript, /TRGVC-Studio-Setup-\$\{resolvedVersion\}\.exe/);
  assert.match(prepareReleaseScript, /installer_name=/);
  assert.match(prepareReleaseScript, /installer_path=/);

  assert.match(workflowYml, /Get-FileHash.*SHA256/);
  assert.match(workflowYml, /Get-AuthenticodeSignature/);
  assert.match(workflowYml, /AZURE_SIGNING_ENDPOINT/);
  assert.match(workflowYml, /azureSignOptions/);
  assert.match(workflowYml, /CSC_LINK/);
  assert.match(workflowYml, /steps\.release_meta\.outputs\.installer_path/);
  assert.match(workflowYml, /steps\.release_meta\.outputs\.installer_name/);
  assert.match(workflowYml, /release\/SHA256SUMS\.txt/);
  assert.match(workflowYml, /ELECTRON_RUN_AS_NODE/);
  assert.match(workflowYml, /\/api\/health/);

  const viteConfig = fs.readFileSync(path.join(REPO_ROOT, 'vite.config.ts'), 'utf8');
  assert.match(viteConfig, /studio-video-catalog/);
  assert.match(viteConfig, /studio-video-engine/);
  assert.match(viteConfig, /studio-catalog-engines/);
  assert.match(viteConfig, /studio-export-ui/);
  assert.match(viteConfig, /vendor-firebase-firestore/);
});

test('buildWindowsUpdaterWatchdogPs1 passes unquoted NSIS /D=, escapes quotes, and includes fallback + relaunch', () => {
  const ps1 = buildWindowsUpdaterWatchdogPs1({
    installerPath: 'C:\\Temp\\TRGVC-Studio-Setup.exe',
    installDir: 'C:\\Users\\Studio User\\AppData\\Local\\Programs\\TRGVC Studio\\',
    serverPid: 4321,
    requireElevation: false,
    logPath: 'C:\\Users\\Studio User\\AppData\\Roaming\\TRGVC Studio\\logs\\updater.log',
  });
  assert.match(ps1, /\$installDir = 'C:\\Users\\Studio User\\AppData\\Local\\Programs\\TRGVC Studio'/);
  assert.match(ps1, /\$nsisArgs = '\/S --updated --force-run \/D=' \+ \$installDir/);
  assert.match(ps1, /if \(\$exitCode -ne 0\)/);
  assert.match(ps1, /TRGVC Studio\.exe/);
  assert.throws(() => buildWindowsUpdaterWatchdogPs1({ installerPath: '/bad/unix/path.exe' }));
});

test('cross-platform macOS and Linux packaging, icons, shell, UI, and CI workflow are properly configured', () => {
  const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const builderYml = fs.readFileSync(path.join(REPO_ROOT, 'electron-builder.yml'), 'utf8');
  const electronMain = fs.readFileSync(path.join(REPO_ROOT, 'electron/main.cjs'), 'utf8');
  const workflowYml = fs.readFileSync(
    path.join(REPO_ROOT, '.github/workflows/build-windows-setup.yml'),
    'utf8'
  );
  const homeLauncher = fs.readFileSync(
    path.join(REPO_ROOT, 'src/components/StudioHomeLauncher.tsx'),
    'utf8'
  );
  const topHeader = fs.readFileSync(
    path.join(REPO_ROOT, 'src/components/TopHeader.tsx'),
    'utf8'
  );
  const installerModal = fs.readFileSync(
    path.join(REPO_ROOT, 'src/components/WindowsInstallerModal.tsx'),
    'utf8'
  );
  const ffmpegRuntime = fs.readFileSync(
    path.join(REPO_ROOT, 'src/server/ffmpegRuntime.ts'),
    'utf8'
  );

  // macOS .icns and Linux 512x512.png icons + entitlements exist with valid magic headers
  const icnsBuf = fs.readFileSync(path.join(REPO_ROOT, 'build-resources/icon.icns'));
  assert.equal(icnsBuf.subarray(0, 4).toString('ascii'), 'icns');
  assert.ok(icnsBuf.length > 50_000);

  const pngBuf = fs.readFileSync(path.join(REPO_ROOT, 'build-resources/512x512.png'));
  assert.deepEqual([...pngBuf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const entitlements = fs.readFileSync(
    path.join(REPO_ROOT, 'build-resources/entitlements.mac.plist'),
    'utf8'
  );
  assert.match(entitlements, /com\.apple\.security\.cs\.allow-jit/);
  assert.match(entitlements, /com\.apple\.security\.device\.audio-input/);

  // package.json scripts for macOS & Linux
  assert.match(String(pkgJson.scripts?.['build:mac'] || ''), /--mac/);
  assert.match(String(pkgJson.scripts?.['build:linux'] || ''), /--linux/);

  // electron-builder.yml configures macOS (arm64 + x64 dmg/zip) and Linux (AppImage + deb)
  assert.match(builderYml, /^mac:/m);
  assert.match(builderYml, /icon:\s*build-resources\/icon\.icns/);
  assert.match(builderYml, /hardenedRuntime:\s*true/);
  assert.match(builderYml, /TRGVC-Studio-\$\{version\}-mac-\$\{arch\}\.\$\{ext\}/);
  assert.match(builderYml, /^linux:/m);
  assert.match(builderYml, /icon:\s*build-resources\/512x512\.png/);
  assert.match(builderYml, /AppImage/);
  assert.match(builderYml, /TRGVC-Studio-\$\{version\}-linux-\$\{arch\}\.\$\{ext\}/);

  // Electron shell handles macOS hiddenInset + Dock activate + Homebrew PATH + .dmg/.AppImage/.deb updates
  assert.match(electronMain, /titleBarStyle:\s*'hiddenInset'/);
  assert.match(electronMain, /app\.on\('activate'/);
  assert.match(electronMain, /\/opt\/homebrew\/bin/);
  assert.match(electronMain, /VideoToolboxHardwareVideoEncoder/);
  assert.match(electronMain, /VaapiVideoDecoder/);
  assert.match(electronMain, /\.appimage/i);
  assert.match(electronMain, /\.dmg/i);

  // FFmpeg runtime resolves Homebrew & standard Unix paths
  assert.match(ffmpegRuntime, /findUnixBinary/);
  assert.match(ffmpegRuntime, /\/opt\/homebrew\/bin/);

  // UI headers reserve macOS traffic-light clearance & modal exposes Windows/macOS/Linux tabs
  assert.match(homeLauncher, /pl-\[84px\]/);
  assert.match(topHeader, /pl-\[84px\]/);
  assert.match(installerModal, /installer-tab-\$\{tab\.id\}/);
  assert.match(installerModal, /download-macos-arm64-link/);
  assert.match(installerModal, /download-linux-appimage-link/);

  // GitHub Actions builds Windows, macOS, and Linux in parallel and publishes a unified release
  assert.match(workflowYml, /runs-on:\s*macos-latest/);
  assert.match(workflowYml, /runs-on:\s*ubuntu-latest/);
  assert.match(workflowYml, /build-macos:/);
  assert.match(workflowYml, /build-linux:/);
  assert.match(workflowYml, /publish-release:/);
  assert.match(workflowYml, /actions\/download-artifact@v7/);
  // Never pass empty CSC_LINK="" to electron-builder on macOS (causes "not a file" error)
  assert.doesNotMatch(workflowYml, /CSC_LINK:\s*\$\{\{\s*secrets\.MAC_CSC_LINK\s*\}\}/);
  assert.match(workflowYml, /unset CSC_LINK/);
  assert.match(workflowYml, /release\/mac-arm64\/TRGVC Studio\.app/);
});





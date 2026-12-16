import type express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { APP_VERSION } from '../utils/appVersion';
import {
  buildGeminiKeyDiagnosticInfo,
  type GeminiKeyResolution,
} from '../utils/geminiKeyResolver';
import type { ExportCapabilities } from '../utils/hevcExport';
import { buildWindowsSelfExtractingExe } from '../utils/windowsExeBuilder';
import {
  shouldIncludeInWindowsInstallerKit,
  WINDOWS_INSTALLER_ARCHIVE_NAME,
  WINDOWS_INSTALLER_DOWNLOAD_PATH,
  WINDOWS_INSTALLER_EXE_NAME,
  WINDOWS_INSTALLER_ROOT_DIR,
} from '../utils/windowsInstallerKit';
import { createZipBuffer, type ZipEntryInput } from '../utils/zipBuilder';
import { getServerMemorySnapshot } from './ffmpegRuntime';

export interface RegisterSystemRoutesDeps {
  appRootDir: string;
  serverInstanceTag: string;
  resolveActiveGeminiKey: () => GeminiKeyResolution;
  getExportCapabilities: (forceRefresh?: boolean) => Promise<ExportCapabilities>;
}

export function registerSystemRoutes(
  app: express.Express,
  deps: RegisterSystemRoutesDeps
): void {
  const { appRootDir, serverInstanceTag, resolveActiveGeminiKey, getExportCapabilities } = deps;

  app.get('/api/health', (_req, res) => {
    const keyStatus = resolveActiveGeminiKey();
    const keyDiag = keyStatus.apiKey
      ? buildGeminiKeyDiagnosticInfo({
          apiKey: keyStatus.apiKey,
          source: keyStatus.source as Exclude<typeof keyStatus.source, 'none'>,
          resolvedFilePath: keyStatus.resolvedFilePath ?? null,
        })
      : null;
    res.json({
      ok: true,
      version: APP_VERSION,
      runtime: process.env.TRGVC_DESKTOP_RUNTIME || 'web',
      instanceTag: serverInstanceTag,
      geminiConfigured: Boolean(keyStatus.apiKey),
      geminiKeySource: keyStatus.source,
      geminiKeyMasked: keyDiag?.maskedKey ?? null,
      geminiKeyLength: keyDiag?.keyLength ?? 0,
    });
  });

  app.get('/api/export/capabilities', async (req, res) => {
    const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
    const caps = await getExportCapabilities(forceRefresh);
    res.json(caps);
  });

  app.get('/api/system/hardware', async (req, res) => {
    try {
      const forceRefresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
      const [caps, statFsResult] = await Promise.all([
        getExportCapabilities(forceRefresh),
        typeof fs.promises.statfs === 'function'
          ? fs.promises.statfs(os.tmpdir()).catch(() => null)
          : Promise.resolve(null),
      ]);
      const cpus = os.cpus() || [];
      const cpuCores = Math.max(1, cpus.length || 1);
      const rawModel = cpus[0]?.model ? String(cpus[0].model).replace(/\s+/g, ' ').trim() : '';
      const isUnknownModel = !rawModel || /^unknown$/i.test(rawModel);
      const cpuModel = isUnknownModel
        ? `${cpuCores}-Core ${os.arch()} Processor`
        : rawModel.slice(0, 80);
      const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
      const freeRamGb = Number((os.freemem() / 1024 ** 3).toFixed(1));
      const freeTempDiskGb =
        statFsResult && typeof statFsResult.bavail === 'number' && typeof statFsResult.bsize === 'number'
          ? Number(((statFsResult.bavail * statFsResult.bsize) / 1024 ** 3).toFixed(1))
          : null;

      res.json({
        cpuCores,
        cpuModel,
        totalRamGb,
        freeRamGb,
        freeTempDiskGb,
        gpuAvailable: Boolean(caps.gpuAvailable),
        gpuBackend: caps.activeBackend,
        gpuLabel: caps.label,
        platform: os.platform(),
        arch: os.arch(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to probe system hardware resources.',
      });
    }
  });

  app.get('/api/system/memory', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getServerMemorySnapshot());
  });

  async function collectWindowsKitEntries(
    rootDir: string,
    currentDir: string,
    out: ZipEntryInput[]
  ): Promise<void> {
    const dirents = await fs.promises.readdir(currentDir, { withFileTypes: true });
    for (const dirent of dirents) {
      const absPath = path.join(currentDir, dirent.name);
      const relPosix = path.relative(rootDir, absPath).replace(/\\/g, '/');
      if (!shouldIncludeInWindowsInstallerKit(relPosix)) {
        continue;
      }
      if (dirent.isDirectory()) {
        await collectWindowsKitEntries(rootDir, absPath, out);
      } else if (dirent.isFile()) {
        const [data, stat] = await Promise.all([
          fs.promises.readFile(absPath),
          fs.promises.stat(absPath),
        ]);
        out.push({
          name: `${WINDOWS_INSTALLER_ROOT_DIR}/${relPosix}`,
          data,
          mtime: stat.mtime,
        });
      }
    }
  }

  function getElectronBuilderSetupExePath(): string | null {
    const releaseDir = path.join(appRootDir, 'release');
    const exactCandidate = path.join(releaseDir, WINDOWS_INSTALLER_EXE_NAME);
    if (fs.existsSync(exactCandidate)) return exactCandidate;

    try {
      if (fs.existsSync(releaseDir)) {
        const versionedMatches = fs
          .readdirSync(releaseDir)
          .filter((name) => /^TRGVC-Studio-Setup-.*\.exe$/i.test(name))
          .map((name) => {
            const fullPath = path.join(releaseDir, name);
            return { fullPath, mtimeMs: fs.statSync(fullPath).mtimeMs };
          })
          .sort((a, b) => b.mtimeMs - a.mtimeMs);
        if (versionedMatches.length > 0) {
          return versionedMatches[0].fullPath;
        }
      }
    } catch {
      // Ignore release directory read error
    }

    const legacyCandidate = path.join(releaseDir, 'setup.exe');
    return fs.existsSync(legacyCandidate) ? legacyCandidate : null;
  }

  app.get('/api/installer/info', async (_req, res) => {
    try {
      const builtExePath = getElectronBuilderSetupExePath();
      if (builtExePath) {
        const stat = await fs.promises.stat(builtExePath);
        res.json({
          filename: path.basename(builtExePath),
          downloadPath: WINDOWS_INSTALLER_DOWNLOAD_PATH,
          version: APP_VERSION,
          format: 'electron-builder-nsis',
          desktopEngine: 'electron-native-x64',
          architecture: 'x64',
          prebuiltBundleReady: true,
          bundledDesktopServerReady: true,
          electronBuilderReady: true,
          fileCount: 1,
          estimatedBytes: stat.size,
        });
        return;
      }

      const entries: ZipEntryInput[] = [];
      await collectWindowsKitEntries(appRootDir, appRootDir, entries);
      const totalPayloadBytes = entries.reduce((sum, entry) => sum + entry.data.length, 0);
      const hasPrebuiltDist = fs.existsSync(path.join(appRootDir, 'dist', 'index.html'));
      const hasBundledServer = fs.existsSync(path.join(appRootDir, 'dist-desktop', 'server.cjs'));
      res.json({
        filename: WINDOWS_INSTALLER_EXE_NAME,
        downloadPath: WINDOWS_INSTALLER_DOWNLOAD_PATH,
        version: APP_VERSION,
        format: 'pe32plus-native-desktop-sfx',
        desktopEngine: 'electron-native-x64',
        architecture: 'x64',
        prebuiltBundleReady: hasPrebuiltDist,
        bundledDesktopServerReady: hasBundledServer,
        electronBuilderReady: false,
        fileCount: entries.length,
        estimatedBytes: totalPayloadBytes,
      });
    } catch (err) {
      console.error('Windows installer info lookup failed:', err);
      res.status(500).json({ error: 'Unable to inspect Windows installer package.' });
    }
  });

  async function handleDownloadWindowsInstallerExe(
    _req: express.Request,
    res: express.Response
  ) {
    try {
      const builtExePath = getElectronBuilderSetupExePath();
      if (builtExePath) {
        const stat = await fs.promises.stat(builtExePath);
        const downloadFilename = path.basename(builtExePath);
        res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${downloadFilename}"`
        );
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Installer-Format', 'electron-builder-nsis');
        res.setHeader('X-Desktop-Engine', 'electron-native-x64');
        res.setHeader('X-Bundled-Dist', 'true');
        res.setHeader('X-Bundled-Desktop-Server', 'true');
        fs.createReadStream(builtExePath).pipe(res);
        return;
      }

      const entries: ZipEntryInput[] = [];
      await collectWindowsKitEntries(appRootDir, appRootDir, entries);
      const hasPrebuiltDist = fs.existsSync(path.join(appRootDir, 'dist', 'index.html'));
      const hasBundledServer = fs.existsSync(path.join(appRootDir, 'dist-desktop', 'server.cjs'));
      const exeBuffer = buildWindowsSelfExtractingExe(entries, {
        rootFolderName: WINDOWS_INSTALLER_ROOT_DIR,
      });
      res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${WINDOWS_INSTALLER_EXE_NAME}"`
      );
      res.setHeader('Content-Length', String(exeBuffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Installer-Format', 'pe32plus-native-desktop-sfx');
      res.setHeader('X-Desktop-Engine', 'electron-native-x64');
      res.setHeader('X-Bundled-Dist', hasPrebuiltDist ? 'true' : 'false');
      res.setHeader('X-Bundled-Desktop-Server', hasBundledServer ? 'true' : 'false');
      res.send(exeBuffer);
    } catch (err) {
      console.error('Windows one-click setup.exe export failed:', err);
      res.status(500).json({ error: 'Failed to generate Windows one-click setup.exe.' });
    }
  }

  app.get('/api/installer/setup.exe', handleDownloadWindowsInstallerExe);
  app.get('/api/installer/installer.exe', handleDownloadWindowsInstallerExe);
  app.get('/api/installer/install.exe', handleDownloadWindowsInstallerExe);

  app.get('/api/installer/windows-kit.zip', async (_req, res) => {
    try {
      const entries: ZipEntryInput[] = [];
      await collectWindowsKitEntries(appRootDir, appRootDir, entries);
      const zipBuffer = createZipBuffer(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${WINDOWS_INSTALLER_ARCHIVE_NAME}"`
      );
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.send(zipBuffer);
    } catch (err) {
      console.error('Windows installer kit export failed:', err);
      res.status(500).json({ error: 'Failed to generate Windows installer archive.' });
    }
  });
}

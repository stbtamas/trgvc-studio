import type express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import {
  APP_VERSION,
  detectAssetKind,
  isAllowedGithubDownloadUrl,
  isNewerVersion,
  normalizeUpdateManifest,
  parseGithubRepoInput,
  parseGithubTagFromRedirectUrl,
  selectBestGithubRelease,
  shouldSendGithubAuthHeader,
  type AppUpdateManifest,
  type ParsedGithubRepo,
} from '../utils/appVersion';
import { WINDOWS_INSTALLER_DOWNLOAD_PATH } from '../utils/windowsInstallerKit';

export interface RegisterUpdateRoutesDeps {
  appRootDir: string;
  envRootDir: string;
  userConfigDir: string;
  port: number;
  canEditLocalGeminiKey: (req: express.Request) => boolean;
}

interface SavedUpdateConfig {
  githubRepo: string;
  autoCheck: boolean;
  updatedAt?: string;
}

interface ServerUpdateInstallJob {
  status: 'idle' | 'downloading' | 'installing' | 'ready' | 'error';
  percent: number;
  version: string;
  message: string;
  filePath?: string;
  assetName?: string;
  launched?: boolean;
  downloadReadyPath?: string;
  error?: string;
  updatedAt: string;
}

export function registerUpdateRoutes(
  app: express.Express,
  deps: RegisterUpdateRoutesDeps
): void {
  const { appRootDir, envRootDir, userConfigDir, port, canEditLocalGeminiKey } = deps;
  const updateConfigFile = path.join(userConfigDir, 'update-config.json');

  let activeUpdateInstallJob: ServerUpdateInstallJob = {
    status: 'idle',
    percent: 0,
    version: APP_VERSION,
    message: 'Idle',
    updatedAt: new Date().toISOString(),
  };

  function readPackageJsonGithubRepo(): string {
    try {
      const pkgPath = path.join(appRootDir, 'package.json');
      if (!fs.existsSync(pkgPath)) return '';
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        repository?: string | { url?: string };
      };
      const rawRepo =
        typeof pkg.repository === 'string'
          ? pkg.repository
          : typeof pkg.repository?.url === 'string'
            ? pkg.repository.url
            : '';
      return rawRepo ? parseGithubRepoInput(rawRepo.replace(/^git\+/i, ''))?.slug || '' : '';
    } catch {
      return '';
    }
  }

  function readSavedUpdateConfig(): SavedUpdateConfig {
    let fileRepo = '';
    // Default auto-check is enabled in update-config.json without requiring an env secret
    let autoCheck = true;
    try {
      const resolved = path.resolve(updateConfigFile);
      if (
        resolved.startsWith(path.resolve(userConfigDir) + path.sep) &&
        fs.existsSync(resolved)
      ) {
        const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as Partial<SavedUpdateConfig>;
        if (typeof parsed.githubRepo === 'string') fileRepo = parsed.githubRepo.trim();
        if (typeof parsed.autoCheck === 'boolean') autoCheck = parsed.autoCheck;
      }
    } catch {
      // Ignore corrupt config
    }

    const envRepo = (process.env.GITHUB_UPDATE_REPO || '').trim();
    const envManifest = (process.env.SIGNAL_UPDATE_MANIFEST_URL || '').trim();
    const inferredFromManifest = envManifest ? parseGithubRepoInput(envManifest)?.slug || '' : '';
    const pkgRepo = readPackageJsonGithubRepo();
    const githubRepo = fileRepo || envRepo || inferredFromManifest || pkgRepo;

    return { githubRepo, autoCheck };
  }

  async function writeSavedUpdateConfig(next: SavedUpdateConfig): Promise<SavedUpdateConfig> {
    const baseDir = path.resolve(userConfigDir);
    const resolved = path.resolve(updateConfigFile);
    if (!resolved.startsWith(baseDir + path.sep)) {
      throw new Error('Blocked update config write outside user config directory.');
    }
    await fs.promises.mkdir(baseDir, { recursive: true });
    const payload: SavedUpdateConfig = {
      githubRepo: next.githubRepo,
      autoCheck: next.autoCheck,
      updatedAt: new Date().toISOString(),
    };
    await fs.promises.writeFile(resolved, JSON.stringify(payload, null, 2), 'utf8');
    return payload;
  }

  function buildGithubApiHeaders(targetUrl?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'User-Agent': 'VEXORA-Studio-by-TRGVC',
      Accept: 'application/vnd.github+json',
    };
    const ghToken = (process.env.GITHUB_TOKEN || '').trim();
    if (ghToken && (!targetUrl || shouldSendGithubAuthHeader(targetUrl))) {
      headers.Authorization = `Bearer ${ghToken}`;
    }
    return headers;
  }

  async function fetchGithubReleaseWithFallback(
    repo: ParsedGithubRepo
  ): Promise<{ manifest: AppUpdateManifest | null; noReleasesYet?: boolean }> {
    const latestRes = await fetch(repo.apiLatestReleaseUrl, {
      headers: buildGithubApiHeaders(repo.apiLatestReleaseUrl),
      signal: AbortSignal.timeout(10000),
    });

    if (latestRes.ok) {
      const raw: unknown = await latestRes.json();
      const manifest = normalizeUpdateManifest(raw);
      if (!manifest) {
        throw new Error('Latest release did not include a valid semantic version tag (e.g., v2.1.0).');
      }
      return { manifest };
    }

    // Fallback 1: Repo may only have pre-releases (so /releases/latest returns 404)
    if (latestRes.status === 404) {
      const listUrl = `https://api.github.com/repos/${repo.owner}/${repo.repo}/releases?per_page=10`;
      const listRes = await fetch(listUrl, {
        headers: buildGithubApiHeaders(listUrl),
        signal: AbortSignal.timeout(10000),
      });
      if (listRes.ok) {
        const listData: unknown = await listRes.json();
        if (Array.isArray(listData) && listData.length > 0) {
          const picked = selectBestGithubRelease(listData);
          if (picked) return { manifest: picked };
        }
        return { manifest: null, noReleasesYet: true };
      }
      if (listRes.status === 404) {
        return { manifest: null, noReleasesYet: true };
      }
    }

    // Fallback 2: GitHub unauthenticated API rate limit (403/429) — use non-API HTML redirect
    if (latestRes.status === 403 || latestRes.status === 429) {
      const htmlLatestUrl = `https://github.com/${repo.owner}/${repo.repo}/releases/latest`;
      const redirRes = await fetch(htmlLatestUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'VEXORA-Studio-by-TRGVC' },
        signal: AbortSignal.timeout(10000),
      });
      const loc = redirRes.headers.get('location') || '';
      const tag = loc
        ? parseGithubTagFromRedirectUrl(new URL(loc, htmlLatestUrl).toString())
        : null;
      if (tag) {
        const exeCandidate = `https://github.com/${repo.owner}/${repo.repo}/releases/download/${encodeURIComponent(tag)}/setup.exe`;
        let hasSetupExe = false;
        try {
          const headRes = await fetch(exeCandidate, {
            method: 'HEAD',
            redirect: 'manual',
            headers: { 'User-Agent': 'VEXORA-Studio-by-TRGVC' },
            signal: AbortSignal.timeout(6000),
          });
          hasSetupExe =
            headRes.status === 200 || (headRes.status >= 300 && headRes.status < 400);
        } catch {
          hasSetupExe = false;
        }
        const zipFallback = `https://github.com/${repo.owner}/${repo.repo}/archive/refs/tags/${encodeURIComponent(tag)}.zip`;
        const downloadUrl = hasSetupExe ? exeCandidate : zipFallback;
        const manifest = normalizeUpdateManifest({
          version: tag,
          downloadUrl,
          installerUrl: hasSetupExe ? exeCandidate : undefined,
          zipDownloadUrl: zipFallback,
          assetName: hasSetupExe ? 'setup.exe' : `${repo.repo}-${tag}.zip`,
          releaseName: `Release ${tag}`,
          changelogUrl: `https://github.com/${repo.owner}/${repo.repo}/releases/tag/${encodeURIComponent(tag)}`,
          notes: 'Detected via GitHub Releases fallback (API rate-limit bypass).',
        });
        if (manifest) return { manifest };
      }
      throw new Error(
        'GitHub API rate limit reached (HTTP 403). Try again shortly or set GITHUB_TOKEN in your environment.'
      );
    }

    throw new Error(`GitHub API returned HTTP ${latestRes.status}.`);
  }

  async function fetchGithubAssetFollowingSafeRedirects(
    initialUrl: string,
    timeoutMs = 300000
  ): Promise<{ response: globalThis.Response; finalUrl: string }> {
    let currentUrl = initialUrl;
    for (let hop = 0; hop <= 8; hop += 1) {
      if (!isAllowedGithubDownloadUrl(currentUrl)) {
        throw new Error('Blocked redirect to an unapproved host outside GitHub.');
      }
      const headers: Record<string, string> = {
        'User-Agent': 'VEXORA-Studio-by-TRGVC-Updater',
        Accept: 'application/octet-stream',
      };
      const ghToken = (process.env.GITHUB_TOKEN || '').trim();
      if (ghToken && shouldSendGithubAuthHeader(currentUrl)) {
        headers.Authorization = `Bearer ${ghToken}`;
      }

      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status >= 300 && response.status < 400) {
        const loc = response.headers.get('location');
        if (!loc) {
          throw new Error(`GitHub redirect (${response.status}) missing Location header.`);
        }
        try {
          currentUrl = new URL(loc, currentUrl).toString();
        } catch {
          throw new Error('GitHub returned an invalid redirect URL.');
        }
        continue;
      }

      if (!response.ok || !response.body) {
        throw new Error(`GitHub download failed (HTTP ${response.status}).`);
      }
      return { response, finalUrl: currentUrl };
    }
    throw new Error('Too many redirects while downloading update from GitHub.');
  }

  app.get('/api/app/version', (_req, res) => {
    const cfg = readSavedUpdateConfig();
    res.json({
      version: APP_VERSION,
      autoUpdateEnabled: cfg.autoCheck,
    });
  });

  app.get('/api/app/update-manifest', (req, res) => {
    const host = req.get('host');
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const baseUrl =
      process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL.replace(/\/+$/, '')
        : host
          ? `${proto}://${host}`
          : `http://localhost:${port}`;

    res.json({
      version: APP_VERSION,
      releasedAt: new Date().toISOString(),
      downloadUrl: `${baseUrl}${WINDOWS_INSTALLER_DOWNLOAD_PATH}`,
      notes: 'VEXORA Studio by TRGVC update package.',
    });
  });

  app.get('/api/app/update-config', (_req, res) => {
    const cfg = readSavedUpdateConfig();
    res.json({
      ...cfg,
      currentVersion: APP_VERSION,
      runtimeMode: process.env.VEXORA_DESKTOP_RUNTIME === 'electron' ? 'desktop' : 'web',
      platform: process.platform,
    });
  });

  app.post('/api/app/update-config', async (req, res) => {
    try {
      const rawRepo = typeof req.body?.githubRepo === 'string' ? req.body.githubRepo.trim() : '';
      const autoCheck =
        typeof req.body?.autoCheck === 'boolean'
          ? req.body.autoCheck
          : readSavedUpdateConfig().autoCheck;

      let normalizedSlug = '';
      if (rawRepo) {
        const parsed = parseGithubRepoInput(rawRepo);
        if (!parsed) {
          res.status(400).json({
            error:
              'Enter a valid GitHub repository such as "owner/repo" or "https://github.com/owner/repo".',
          });
          return;
        }
        normalizedSlug = parsed.slug;
      }

      const saved = await writeSavedUpdateConfig({
        githubRepo: normalizedSlug,
        autoCheck,
      });
      res.json({ ok: true, ...saved });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error ? err.message : 'Unable to save GitHub update configuration.',
      });
    }
  });

  app.get('/api/app/update-check', async (req, res) => {
    const savedCfg = readSavedUpdateConfig();
    const autoUpdateEnabled = savedCfg.autoCheck;
    const queryRepoRaw = typeof req.query?.repo === 'string' ? req.query.repo.trim() : '';
    const parsedQueryRepo = queryRepoRaw ? parseGithubRepoInput(queryRepoRaw) : null;
    if (queryRepoRaw && !parsedQueryRepo) {
      res.status(400).json({
        error: 'Invalid GitHub repository format. Expected "owner/repo".',
      });
      return;
    }

    const parsedSavedRepo = savedCfg.githubRepo ? parseGithubRepoInput(savedCfg.githubRepo) : null;
    const activeRepo = parsedQueryRepo || parsedSavedRepo;
    const envManifestUrl = (process.env.SIGNAL_UPDATE_MANIFEST_URL || '').trim();
    const manifestUrl = activeRepo ? activeRepo.apiLatestReleaseUrl : envManifestUrl;
    const runtimeMode = process.env.VEXORA_DESKTOP_RUNTIME === 'electron' ? 'desktop' : 'web';

    if (!manifestUrl) {
      if (savedCfg.githubRepo && !parsedSavedRepo) {
        res.json({
          currentVersion: APP_VERSION,
          latestVersion: APP_VERSION,
          updateAvailable: false,
          autoUpdateEnabled,
          manifestConfigured: false,
          githubRepo: savedCfg.githubRepo,
          runtimeMode,
          canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
          checkedAt: new Date().toISOString(),
          message: `GitHub repository "${savedCfg.githubRepo}" is incomplete — enter the full "owner/repo" (e.g. "${savedCfg.githubRepo}/vexora-studio") below and click Save & Check.`,
        });
        return;
      }
      // Check local update-state.json written by windows/update.ps1 if present
      const statePath = path.join(envRootDir, 'logs', 'update-state.json');
      try {
        const raw = await fs.promises.readFile(statePath, 'utf8');
        const localState = JSON.parse(raw) as Record<string, unknown>;
        const latestVersion =
          typeof localState.latestVersion === 'string' ? localState.latestVersion : APP_VERSION;
        res.json({
          currentVersion: APP_VERSION,
          latestVersion,
          updateAvailable: isNewerVersion(latestVersion, APP_VERSION),
          autoUpdateEnabled,
          manifestConfigured: false,
          githubRepo: '',
          runtimeMode,
          canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
          checkedAt: typeof localState.checkedAt === 'string' ? localState.checkedAt : undefined,
          downloadUrl:
            typeof localState.downloadUrl === 'string' ? localState.downloadUrl : undefined,
          message:
            'Connect your GitHub repository (owner/repo) to receive instant release notifications and 1-click in-app updates.',
        });
        return;
      } catch {
        res.json({
          currentVersion: APP_VERSION,
          latestVersion: APP_VERSION,
          updateAvailable: false,
          autoUpdateEnabled,
          manifestConfigured: false,
          githubRepo: '',
          runtimeMode,
          canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
          checkedAt: new Date().toISOString(),
          message:
            'Up to date — connect your GitHub repo in Update Center to enable automatic GitHub release checks.',
        });
        return;
      }
    }

    try {
      let manifest: AppUpdateManifest | null = null;
      if (activeRepo) {
        const result = await fetchGithubReleaseWithFallback(activeRepo);
        if (result.noReleasesYet || !result.manifest) {
          res.json({
            currentVersion: APP_VERSION,
            latestVersion: APP_VERSION,
            updateAvailable: false,
            autoUpdateEnabled,
            manifestConfigured: true,
            githubRepo: activeRepo.slug,
            changelogUrl: activeRepo.releasesPageUrl,
            runtimeMode,
            canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
            checkedAt: new Date().toISOString(),
            message: `Connected to ${activeRepo.slug} — no published GitHub releases found yet (push a v* tag to publish).`,
          });
          return;
        }
        manifest = result.manifest;
      } else {
        const response = await fetch(manifestUrl, {
          headers: buildGithubApiHeaders(manifestUrl),
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) {
          throw new Error(`Update manifest endpoint returned HTTP ${response.status}.`);
        }
        const rawManifest: unknown = await response.json();
        manifest = normalizeUpdateManifest(rawManifest);
        if (!manifest) {
          throw new Error(
            'Update manifest did not include a valid semantic version tag (e.g., v2.1.0).'
          );
        }
      }

      const updateAvailable = isNewerVersion(manifest.version, APP_VERSION);
      res.json({
        currentVersion: APP_VERSION,
        latestVersion: manifest.version,
        updateAvailable,
        autoUpdateEnabled,
        manifestConfigured: true,
        githubRepo: activeRepo?.slug || '',
        downloadUrl: manifest.downloadUrl,
        installerUrl: manifest.installerUrl,
        zipDownloadUrl: manifest.zipDownloadUrl,
        assetName: manifest.assetName,
        assetSizeBytes: manifest.assetSizeBytes,
        releaseName: manifest.releaseName,
        tagName: manifest.tagName,
        publishedAt: manifest.releasedAt,
        changelogUrl: manifest.changelogUrl || activeRepo?.releasesPageUrl,
        notes: manifest.notes,
        runtimeMode,
        canInstallInApp: Boolean(
          manifest.installerUrl || manifest.zipDownloadUrl || manifest.downloadUrl
        ),
        checkedAt: new Date().toISOString(),
        message: updateAvailable
          ? `New GitHub release v${manifest.version} is available.`
          : `VEXORA Studio by TRGVC v${APP_VERSION} is up to date.`,
      });
    } catch (err) {
      res.json({
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        updateAvailable: false,
        autoUpdateEnabled,
        manifestConfigured: true,
        githubRepo: activeRepo?.slug || '',
        changelogUrl: activeRepo?.releasesPageUrl,
        runtimeMode,
        canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
        checkedAt: new Date().toISOString(),
        message:
          err instanceof Error
            ? `Update check deferred: ${err.message}`
            : 'Could not reach GitHub Releases.',
      });
    }
  });

  app.get('/api/app/update-install/status', (_req, res) => {
    res.json(activeUpdateInstallJob);
  });

  app.get('/api/app/update-install/download', (req, res) => {
    if (!canEditLocalGeminiKey(req)) {
      res.status(403).json({
        error: 'Local update package download is restricted to local sessions.',
      });
      return;
    }
    const filePath = activeUpdateInstallJob.filePath;
    const tmpBase = path.resolve(os.tmpdir());
    if (
      activeUpdateInstallJob.status !== 'ready' ||
      !filePath ||
      !path.resolve(filePath).startsWith(tmpBase + path.sep) ||
      !fs.existsSync(filePath)
    ) {
      res.status(404).json({ error: 'No verified update file is currently ready for download.' });
      return;
    }
    const safeDownloadName =
      activeUpdateInstallJob.assetName || path.basename(filePath) || 'VEXORA-Update.bin';
    res.download(filePath, safeDownloadName);
  });

  app.post('/api/app/update-install', async (req, res) => {
    if (!canEditLocalGeminiKey(req)) {
      res.status(403).json({
        error:
          'Direct in-app binary installation is restricted to local desktop sessions. Use the download link for remote browser sessions.',
      });
      return;
    }

    const downloadUrl = typeof req.body?.downloadUrl === 'string' ? req.body.downloadUrl.trim() : '';
    const version =
      typeof req.body?.version === 'string'
        ? req.body.version.replace(/[^0-9a-zA-Z._-]/g, '')
        : 'latest';
    const assetName = typeof req.body?.assetName === 'string' ? req.body.assetName.trim() : '';

    if (!isAllowedGithubDownloadUrl(downloadUrl)) {
      res.status(400).json({
        error: 'Update download URL must be a valid HTTPS GitHub Releases URL.',
      });
      return;
    }

    if (
      activeUpdateInstallJob.status === 'downloading' ||
      activeUpdateInstallJob.status === 'installing'
    ) {
      res.json({ ok: true, job: activeUpdateInstallJob });
      return;
    }

    activeUpdateInstallJob = {
      status: 'downloading',
      percent: 5,
      version,
      message: `Downloading VEXORA v${version} from GitHub...`,
      updatedAt: new Date().toISOString(),
    };

    void (async () => {
      try {
        const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'vexora-update-'));
        const assetKind = detectAssetKind(downloadUrl, assetName);
        const isExe = assetKind === 'exe';
        const isZip = assetKind === 'zip';
        const safeName = path
          .basename(
            assetName || (isExe ? `VEXORA-Setup-${version}.exe` : `VEXORA-Update-${version}.zip`)
          )
          .replace(/[^a-zA-Z0-9._-]/g, '_');
        const destPath = path.resolve(tempDir, safeName);
        if (!destPath.startsWith(tempDir + path.sep)) {
          throw new Error('Blocked unsafe update path.');
        }

        const { response } = await fetchGithubAssetFollowingSafeRedirects(downloadUrl, 300000);

        const totalBytes = Number(response.headers.get('content-length') || 0);
        let receivedBytes = 0;
        const writer = fs.createWriteStream(destPath);
        const reader = response.body!.getReader();

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              const canContinue = writer.write(Buffer.from(value));
              if (!canContinue) {
                await new Promise<void>((resolve) => writer.once('drain', resolve));
              }
              receivedBytes += value.byteLength;
              const percent =
                totalBytes > 0
                  ? Math.min(95, Math.round((receivedBytes / totalBytes) * 100))
                  : 50;
              activeUpdateInstallJob = {
                status: 'downloading',
                percent,
                version,
                assetName: safeName,
                message: `Downloading v${version} (${(receivedBytes / (1024 * 1024)).toFixed(1)} MB${
                  totalBytes > 0 ? ` / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB` : ''
                })...`,
                updatedAt: new Date().toISOString(),
              };
            }
          }
        } finally {
          writer.end();
        }

        await new Promise<void>((resolve, reject) => {
          writer.on('finish', resolve);
          writer.on('error', reject);
        });

        if (receivedBytes < 64) {
          throw new Error('Downloaded update file was empty or incomplete.');
        }

        const header = Buffer.alloc(4);
        const fd = await fs.promises.open(destPath, 'r');
        try {
          await fd.read(header, 0, 4, 0);
        } finally {
          await fd.close();
        }

        if (isExe && (header[0] !== 0x4d || header[1] !== 0x5a)) {
          await fs.promises.unlink(destPath).catch(() => undefined);
          throw new Error('Downloaded installer failed Windows PE signature validation.');
        }
        if (isZip && (header[0] !== 0x50 || header[1] !== 0x4b)) {
          await fs.promises.unlink(destPath).catch(() => undefined);
          throw new Error('Downloaded update archive failed ZIP signature validation.');
        }

        if (process.platform === 'win32' && isExe) {
          activeUpdateInstallJob = {
            status: 'installing',
            percent: 98,
            version,
            assetName: safeName,
            filePath: destPath,
            message: `Launching VEXORA v${version} setup installer...`,
            updatedAt: new Date().toISOString(),
          };

          await new Promise((r) => setTimeout(r, 300));
          await new Promise<void>((resolve, reject) => {
            const child = spawn(destPath, [], {
              cwd: tempDir,
              detached: true,
              stdio: 'ignore',
              shell: false,
            });
            let settled = false;
            child.once('error', (err) => {
              if (!settled) {
                settled = true;
                reject(new Error(`Unable to start Windows installer: ${err.message}`));
              }
            });
            child.once('spawn', () => {
              if (!settled) {
                settled = true;
                child.unref();
                resolve();
              }
            });
          });

          activeUpdateInstallJob = {
            status: 'ready',
            percent: 100,
            version,
            assetName: safeName,
            filePath: destPath,
            launched: true,
            message: `VEXORA v${version} installer launched! Follow the setup window to complete your upgrade.`,
            updatedAt: new Date().toISOString(),
          };
          return;
        }

        activeUpdateInstallJob = {
          status: 'ready',
          percent: 100,
          version,
          assetName: safeName,
          filePath: destPath,
          launched: false,
          downloadReadyPath: '/api/app/update-install/download',
          message: `Verified VEXORA v${version} (${(receivedBytes / (1024 * 1024)).toFixed(1)} MB) — saving to your Downloads folder.`,
          updatedAt: new Date().toISOString(),
        };
      } catch (err) {
        activeUpdateInstallJob = {
          status: 'error',
          percent: 0,
          version,
          error: err instanceof Error ? err.message : 'Update installation failed.',
          message: err instanceof Error ? err.message : 'Update installation failed.',
          updatedAt: new Date().toISOString(),
        };
      }
    })();

    res.json({ ok: true, job: activeUpdateInstallJob });
  });
}

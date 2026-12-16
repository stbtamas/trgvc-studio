import type express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import {
  APP_VERSION,
  BUNDLED_CHANGELOG,
  compareSemver,
  DEFAULT_GITHUB_REPO,
  detectAssetKind,
  formatReleaseNotesLines,
  isAllowedGithubDownloadUrl,
  isNewerVersion,
  normalizeUpdateManifest,
  parseChangelogMarkdown,
  parseGithubExpandedAssetsHtml,
  parseGithubReleasesAtom,
  parseGithubRepoInput,
  parseGithubTagFromRedirectUrl,
  selectBestGithubRelease,
  shouldSendGithubAuthHeader,
  type AppUpdateManifest,
  type ChangelogEntry,
  type DesktopReleasePlatform,
  type ParsedGithubRepo,
} from '../utils/appVersion';
import {
  buildWindowsInstallerExeName,
  buildWindowsUpdaterWatchdogPs1,
  WINDOWS_INSTALLER_DOWNLOAD_PATH,
  WINDOWS_INSTALLER_LEGACY_EXE_NAME,
} from '../utils/windowsInstallerKit';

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

  function readLocalChangelogEntries(): ChangelogEntry[] {
    const candidates = [
      path.join(appRootDir, 'CHANGELOG.md'),
      path.join(envRootDir, 'CHANGELOG.md'),
    ];
    for (const candidate of candidates) {
      try {
        if (!fs.existsSync(candidate)) continue;
        const raw = fs.readFileSync(candidate, 'utf8');
        const parsed = parseChangelogMarkdown(raw, 12);
        if (parsed.length > 0) return parsed;
      } catch {
        // Fall through to bundled changelog
      }
    }
    return BUNDLED_CHANGELOG;
  }

  function mergeChangelogEntries(
    remoteEntries: ChangelogEntry[],
    localEntries: ChangelogEntry[]
  ): ChangelogEntry[] {
    const byVersion = new Map<string, ChangelogEntry>();
    for (const item of localEntries) {
      byVersion.set(item.version, item);
    }
    for (const remote of remoteEntries) {
      const existing = byVersion.get(remote.version);
      if (!existing || (remote.sections.length > 0 && remote.rawNotes.length >= existing.rawNotes.length)) {
        byVersion.set(remote.version, {
          ...remote,
          changelogUrl: remote.changelogUrl || existing?.changelogUrl,
        });
      } else if (remote.changelogUrl && !existing.changelogUrl) {
        byVersion.set(remote.version, {
          ...existing,
          changelogUrl: remote.changelogUrl,
        });
      }
    }
    return Array.from(byVersion.values())
      .sort((a, b) => compareSemver(b.version, a.version))
      .slice(0, 12);
  }

  function resolveBuiltInGithubRepo(): string {
    const envRepo = (process.env.GITHUB_UPDATE_REPO || '').trim();
    const envManifest = (process.env.TRGVC_UPDATE_MANIFEST_URL || '').trim();
    const inferredFromManifest = envManifest ? parseGithubRepoInput(envManifest)?.slug || '' : '';
    const pkgRepo = readPackageJsonGithubRepo();
    return (
      parseGithubRepoInput(envRepo)?.slug ||
      inferredFromManifest ||
      pkgRepo ||
      DEFAULT_GITHUB_REPO
    );
  }

  function readSavedUpdateConfig(): SavedUpdateConfig & {
    builtInRepo: string;
    usingBuiltInRepo: boolean;
  } {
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

    const builtInRepo = resolveBuiltInGithubRepo();
    const githubRepo = fileRepo || builtInRepo;
    const usingBuiltInRepo = !fileRepo || fileRepo.toLowerCase() === builtInRepo.toLowerCase();

    return { githubRepo, autoCheck, builtInRepo, usingBuiltInRepo };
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

  function resolveGithubToken(): string {
    const direct = (process.env.GITHUB_TOKEN || '').trim();
    if (direct) return direct;
    const candidates = [
      path.join(userConfigDir, '.env'),
      path.join(envRootDir, '.env'),
    ];
    for (const envPath of candidates) {
      try {
        if (!fs.existsSync(envPath)) continue;
        const raw = fs.readFileSync(envPath, 'utf8');
        const match = raw.match(/^\s*GITHUB_TOKEN\s*=\s*(.+)\s*$/m);
        if (match && match[1]) {
          const cleaned = match[1].trim().replace(/^["']|["']$/g, '').trim();
          if (cleaned) return cleaned;
        }
      } catch {
        // Ignore unreadable .env
      }
    }
    return '';
  }

  function buildGithubApiHeaders(targetUrl?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'User-Agent': 'TRGVC-Studio',
      Accept: 'application/vnd.github+json',
    };
    const ghToken = resolveGithubToken();
    if (ghToken && (!targetUrl || shouldSendGithubAuthHeader(targetUrl))) {
      headers.Authorization = `Bearer ${ghToken}`;
    }
    return headers;
  }

  const releaseCache = new Map<
    string,
    {
      fetchedAt: number;
      result: {
        manifest: AppUpdateManifest | null;
        noReleasesYet?: boolean;
        remoteReleases?: ChangelogEntry[];
      };
    }
  >();
  const RELEASE_CACHE_TTL_MS = 60_000;

  function toChangelogEntryFromManifest(manifest: AppUpdateManifest): ChangelogEntry {
    const lines = formatReleaseNotesLines(manifest.notes, 12);
    const dateStr = manifest.releasedAt ? manifest.releasedAt.slice(0, 10) : '';
    return {
      version: manifest.version,
      date: dateStr,
      title: manifest.releaseName || `TRGVC Studio v${manifest.version}`,
      sections: lines.length > 0 ? [{ heading: "What's New", items: lines }] : [],
      rawNotes: manifest.notes || '',
      changelogUrl: manifest.changelogUrl,
      source: 'github',
    };
  }

  async function fetchGithubReleaseViaWeb(
    repo: ParsedGithubRepo
  ): Promise<{
    manifest: AppUpdateManifest | null;
    noReleasesYet?: boolean;
    remoteReleases?: ChangelogEntry[];
  }> {
    const webHeaders = {
      'User-Agent': 'TRGVC-Studio',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    };

    // 1. Follow /releases/latest redirect (zero API rate limit).
    // Do NOT return early on 404 — a repo with only pre-releases still exposes releases.atom.
    const htmlLatestUrl = `https://github.com/${repo.owner}/${repo.repo}/releases/latest`;
    let tag: string | null = null;
    try {
      const redirRes = await fetch(htmlLatestUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: webHeaders,
        signal: AbortSignal.timeout(10000),
      });
      if (redirRes.status >= 300 && redirRes.status < 400) {
        const loc = redirRes.headers.get('location') || '';
        if (loc) {
          tag = parseGithubTagFromRedirectUrl(new URL(loc, htmlLatestUrl).toString());
        }
      }
    } catch {
      // Continue to Atom feed fallback below
    }

    // 2. Read official releases.atom feed (zero API rate limit; covers prereleases, notes & dates)
    let atomInfo: ReturnType<typeof parseGithubReleasesAtom> = null;
    try {
      const atomUrl = `https://github.com/${repo.owner}/${repo.repo}/releases.atom`;
      const atomRes = await fetch(atomUrl, {
        headers: { 'User-Agent': 'TRGVC-Studio', Accept: 'application/atom+xml,application/xml,*/*' },
        signal: AbortSignal.timeout(10000),
      });
      if (atomRes.ok) {
        const xml = await atomRes.text();
        atomInfo = parseGithubReleasesAtom(xml, repo.owner, repo.repo);
      }
    } catch {
      // Non-fatal if Atom feed is unavailable
    }

    if (!tag && atomInfo?.tag) {
      tag = atomInfo.tag;
    }

    if (!tag) {
      return { manifest: null, noReleasesYet: true, remoteReleases: [] };
    }

    const targetPlatform: DesktopReleasePlatform =
      process.env.TRGVC_DESKTOP_RUNTIME === 'electron' &&
      (process.platform === 'darwin' || process.platform === 'linux' || process.platform === 'win32')
        ? process.platform
        : 'win32';
    const targetArch = process.arch || 'x64';

    // 3. Discover exact release assets (.exe / .dmg / .AppImage / .deb / .zip) from expanded_assets
    let parsedAssets: ReturnType<typeof parseGithubExpandedAssetsHtml> = {};
    try {
      const assetsUrl = `https://github.com/${repo.owner}/${repo.repo}/releases/expanded_assets/${encodeURIComponent(tag)}`;
      const assetsRes = await fetch(assetsUrl, {
        headers: webHeaders,
        signal: AbortSignal.timeout(10000),
      });
      if (assetsRes.ok) {
        const html = await assetsRes.text();
        parsedAssets = parseGithubExpandedAssetsHtml(
          html,
          repo.owner,
          repo.repo,
          tag,
          targetPlatform,
          targetArch
        );
      }
    } catch {
      // Fall back to direct installer probe / source tag zip below
    }

    let installerUrl = parsedAssets.installerUrl;
    let installerName = parsedAssets.installerName;
    const cleanVer = String(tag || '').trim().replace(/^v/i, '');

    if (!installerUrl) {
      const candidateNames =
        targetPlatform === 'darwin'
          ? [
              `TRGVC-Studio-${cleanVer}-mac-${targetArch === 'arm64' ? 'arm64' : 'x64'}.dmg`,
              `TRGVC-Studio-${cleanVer}-mac-arm64.dmg`,
              `TRGVC-Studio-${cleanVer}-mac-x64.dmg`,
            ]
          : targetPlatform === 'linux'
            ? [
                `TRGVC-Studio-${cleanVer}-linux-x86_64.AppImage`,
                `TRGVC-Studio-${cleanVer}-linux-x64.AppImage`,
                `TRGVC-Studio-${cleanVer}-linux-amd64.deb`,
                `TRGVC-Studio-${cleanVer}-linux-x64.deb`,
              ]
            : Array.from(
                new Set([buildWindowsInstallerExeName(tag), WINDOWS_INSTALLER_LEGACY_EXE_NAME])
              );
      for (const candidateName of candidateNames) {
        const candidateUrl = `https://github.com/${repo.owner}/${repo.repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(candidateName)}`;
        try {
          const headRes = await fetch(candidateUrl, {
            method: 'HEAD',
            redirect: 'manual',
            headers: { 'User-Agent': 'TRGVC-Studio' },
            signal: AbortSignal.timeout(5000),
          });
          if (headRes.status === 200 || (headRes.status >= 300 && headRes.status < 400)) {
            installerUrl = candidateUrl;
            installerName = candidateName;
            break;
          }
        } catch {
          // Try next installer candidate name
        }
      }
    }

    const zipFallback =
      parsedAssets.zipDownloadUrl ||
      `https://github.com/${repo.owner}/${repo.repo}/archive/refs/tags/${encodeURIComponent(tag)}.zip`;
    const downloadUrl = installerUrl || zipFallback;
    const assetName = installerUrl
      ? installerName || buildWindowsInstallerExeName(tag)
      : parsedAssets.zipName || `${repo.repo}-${tag}.zip`;

    const manifest = normalizeUpdateManifest({
      version: tag,
      releasedAt: atomInfo?.updatedAt || new Date().toISOString(),
      downloadUrl,
      installerUrl,
      zipDownloadUrl: zipFallback,
      assetName,
      releaseName:
        atomInfo && atomInfo.tag === tag && atomInfo.title ? atomInfo.title : `Release ${tag}`,
      changelogUrl: `https://github.com/${repo.owner}/${repo.repo}/releases/tag/${encodeURIComponent(tag)}`,
      notes:
        atomInfo && atomInfo.tag === tag && atomInfo.notes
          ? atomInfo.notes
          : undefined,
    });

    if (!manifest) {
      return { manifest: null, noReleasesYet: true, remoteReleases: [] };
    }
    return { manifest, remoteReleases: [toChangelogEntryFromManifest(manifest)] };
  }

  async function fetchGithubReleaseWithFallback(
    repo: ParsedGithubRepo,
    bypassCache = false
  ): Promise<{
    manifest: AppUpdateManifest | null;
    noReleasesYet?: boolean;
    remoteReleases?: ChangelogEntry[];
  }> {
    const cacheKey = repo.slug.toLowerCase();
    const cached = releaseCache.get(cacheKey);
    if (!bypassCache && cached && Date.now() - cached.fetchedAt < RELEASE_CACHE_TTL_MS) {
      return cached.result;
    }

    const ghToken = resolveGithubToken();

    // Try GitHub Releases REST API first so we receive rich Markdown changelogs,
    // exact setup.exe asset sizes, prerelease fallback, and multi-version history.
    // If rate-limited (403/429), auth-rejected (401), or unreachable, seamlessly fall back
    // to zero-rate-limit public GitHub web endpoints (/releases/latest + /releases.atom).
    try {
      const listUrl = `https://api.github.com/repos/${repo.owner}/${repo.repo}/releases?per_page=8`;
      const listRes = await fetch(listUrl, {
        headers: buildGithubApiHeaders(listUrl),
        signal: AbortSignal.timeout(10000),
      });

      if (listRes.ok) {
        const listData: unknown = await listRes.json();
        const targetPlatform: DesktopReleasePlatform =
          process.env.TRGVC_DESKTOP_RUNTIME === 'electron' &&
          (process.platform === 'darwin' || process.platform === 'linux' || process.platform === 'win32')
            ? process.platform
            : 'win32';
        const releaseOpts = {
          useApiAssetUrl: Boolean(ghToken),
          targetPlatform,
          targetArch: process.arch || 'x64',
        };
        if (Array.isArray(listData) && listData.length > 0) {
          const picked = selectBestGithubRelease(listData, releaseOpts);
          const remoteReleases: ChangelogEntry[] = [];
          for (const item of listData) {
            if (!item || typeof item !== 'object') continue;
            if ((item as Record<string, unknown>).draft === true) continue;
            const norm = normalizeUpdateManifest(item, releaseOpts);
            if (norm) remoteReleases.push(toChangelogEntryFromManifest(norm));
          }
          if (picked) {
            const result = { manifest: picked, remoteReleases };
            releaseCache.set(cacheKey, { fetchedAt: Date.now(), result });
            return result;
          }
        }
        // Empty releases array — double check web redirect/atom just in case before reporting noReleasesYet
        const webCheck = await fetchGithubReleaseViaWeb(repo).catch(() => ({
          manifest: null,
          noReleasesYet: true,
          remoteReleases: [],
        }));
        releaseCache.set(cacheKey, { fetchedAt: Date.now(), result: webCheck });
        return webCheck;
      }

      if (listRes.status === 404) {
        const result = { manifest: null, noReleasesYet: true, remoteReleases: [] };
        releaseCache.set(cacheKey, { fetchedAt: Date.now(), result });
        return result;
      }

      // On invalid/expired token (401), API rate limit (403/429), or transient 5xx,
      // fall back cleanly to zero-rate-limit public GitHub web endpoints.
      if (
        listRes.status === 401 ||
        listRes.status === 403 ||
        listRes.status === 429 ||
        listRes.status >= 500
      ) {
        const webResult = await fetchGithubReleaseViaWeb(repo);
        releaseCache.set(cacheKey, { fetchedAt: Date.now(), result: webResult });
        return webResult;
      }

      throw new Error(`GitHub returned HTTP ${listRes.status}.`);
    } catch (err) {
      try {
        const webResult = await fetchGithubReleaseViaWeb(repo);
        releaseCache.set(cacheKey, { fetchedAt: Date.now(), result: webResult });
        return webResult;
      } catch {
        // Keep original error or stale cache below
      }
      if (cached) {
        return cached.result;
      }
      throw err;
    }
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
        'User-Agent': 'TRGVC-Studio-Updater',
        Accept: 'application/octet-stream',
      };
      const ghToken = resolveGithubToken();
      if (ghToken && shouldSendGithubAuthHeader(currentUrl)) {
        headers.Authorization = `Bearer ${ghToken}`;
      }

      let response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });

      // If an invalid/expired GITHUB_TOKEN caused HTTP 401 on a public release asset, retry anonymously
      if (response.status === 401 && headers.Authorization) {
        const anonHeaders = { ...headers };
        delete anonHeaders.Authorization;
        response = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          headers: anonHeaders,
          signal: AbortSignal.timeout(timeoutMs),
        });
      }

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
      notes: 'TRGVC Studio update package.',
    });
  });

  app.get('/api/app/changelog', (_req, res) => {
    const cfg = readSavedUpdateConfig();
    const cached = cfg.githubRepo ? releaseCache.get(cfg.githubRepo.toLowerCase()) : undefined;
    const entries = mergeChangelogEntries(
      cached?.result.remoteReleases ?? [],
      readLocalChangelogEntries()
    );
    res.json({
      currentVersion: APP_VERSION,
      githubRepo: cfg.githubRepo,
      builtInRepo: cfg.builtInRepo,
      entries,
    });
  });

  app.get('/api/app/update-config', (_req, res) => {
    const cfg = readSavedUpdateConfig();
    res.json({
      ...cfg,
      currentVersion: APP_VERSION,
      runtimeMode: process.env.TRGVC_DESKTOP_RUNTIME === 'electron' ? 'desktop' : 'web',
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
      releaseCache.clear();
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
    const rawEnvManifestUrl = (process.env.TRGVC_UPDATE_MANIFEST_URL || '').trim();
    let envManifestUrl = '';
    if (rawEnvManifestUrl) {
      try {
        const parsedManifest = new URL(rawEnvManifestUrl);
        if (
          parsedManifest.protocol === 'https:' ||
          (parsedManifest.protocol === 'http:' &&
            (parsedManifest.hostname === 'localhost' || parsedManifest.hostname === '127.0.0.1'))
        ) {
          envManifestUrl = parsedManifest.toString();
        }
      } catch {
        // Ignore invalid non-URL placeholder values in TRGVC_UPDATE_MANIFEST_URL
      }
    }
    const manifestUrl = activeRepo ? activeRepo.apiLatestReleaseUrl : envManifestUrl;
    const runtimeMode = process.env.TRGVC_DESKTOP_RUNTIME === 'electron' ? 'desktop' : 'web';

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
          message: `GitHub repository "${savedCfg.githubRepo}" is incomplete — enter the full "owner/repo" (e.g. "${savedCfg.githubRepo}/trgvc-studio") below and click Save & Check.`,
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

    const localChangelog = readLocalChangelogEntries();

    try {
      let manifest: AppUpdateManifest | null = null;
      let remoteReleases: ChangelogEntry[] = [];
      if (activeRepo) {
        const bypassCache = req.query?.force === '1' || req.query?.force === 'true';
        const result = await fetchGithubReleaseWithFallback(activeRepo, bypassCache);
        remoteReleases = result.remoteReleases ?? [];
        if (result.noReleasesYet || !result.manifest) {
          const hasToken = Boolean(resolveGithubToken());
          res.json({
            currentVersion: APP_VERSION,
            latestVersion: APP_VERSION,
            updateAvailable: false,
            autoUpdateEnabled,
            manifestConfigured: true,
            githubRepo: activeRepo.slug,
            builtInRepo: savedCfg.builtInRepo,
            usingBuiltInRepo: savedCfg.usingBuiltInRepo,
            changelogUrl: activeRepo.releasesPageUrl,
            changelogEntries: mergeChangelogEntries(remoteReleases, localChangelog),
            runtimeMode,
            canInstallInApp: runtimeMode === 'desktop' || process.platform === 'win32',
            checkedAt: new Date().toISOString(),
            message: hasToken
              ? `Connected to ${activeRepo.slug} — no published GitHub releases found yet. Push to main to build and publish a versioned release automatically.`
              : `Connected to ${activeRepo.slug} — no public GitHub releases published yet. Every push to main automatically publishes a new versioned release with setup.exe.`,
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
        remoteReleases = [toChangelogEntryFromManifest(manifest)];
      }

      const updateAvailable = isNewerVersion(manifest.version, APP_VERSION);
      res.json({
        currentVersion: APP_VERSION,
        latestVersion: manifest.version,
        updateAvailable,
        autoUpdateEnabled,
        manifestConfigured: true,
        githubRepo: activeRepo?.slug || '',
        builtInRepo: savedCfg.builtInRepo,
        usingBuiltInRepo: savedCfg.usingBuiltInRepo,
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
        changelogEntries: mergeChangelogEntries(remoteReleases, localChangelog),
        runtimeMode,
        canInstallInApp: Boolean(
          manifest.installerUrl || manifest.zipDownloadUrl || manifest.downloadUrl
        ),
        checkedAt: new Date().toISOString(),
        message: updateAvailable
          ? `New version v${manifest.version} is available.`
          : `TRGVC Studio v${APP_VERSION} is up to date.`,
      });
    } catch (err) {
      res.json({
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        updateAvailable: false,
        autoUpdateEnabled,
        manifestConfigured: true,
        githubRepo: activeRepo?.slug || '',
        builtInRepo: savedCfg.builtInRepo,
        usingBuiltInRepo: savedCfg.usingBuiltInRepo,
        changelogUrl: activeRepo?.releasesPageUrl,
        changelogEntries: localChangelog,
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
      activeUpdateInstallJob.assetName || path.basename(filePath) || 'TRGVC-Studio-Update.bin';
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
    const updateMode: 'in-place' | 'interactive' =
      req.body?.mode === 'interactive' ? 'interactive' : 'in-place';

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
      message: `Downloading TRGVC Studio v${version} from GitHub...`,
      updatedAt: new Date().toISOString(),
    };

    void (async () => {
      try {
        const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'trgvc-update-'));
        const assetKind = detectAssetKind(downloadUrl, assetName);
        const isExe = assetKind === 'exe';
        const isZip = assetKind === 'zip';
        const safeName = path
          .basename(
            assetName ||
              (isExe ? `TRGVC-Studio-Setup-${version}.exe` : `TRGVC-Studio-Update-${version}.zip`)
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
          const isInPlace = updateMode === 'in-place';
          const installDir = (process.env.TRGVC_ENV_DIR || process.cwd())
            .replace(/[\r\n\x00]/g, '')
            .trim()
            .replace(/[\\/]+$/, '');

          activeUpdateInstallJob = {
            status: 'installing',
            percent: 98,
            version,
            assetName: safeName,
            filePath: destPath,
            message: isInPlace
              ? `Applying silent in-place update to v${version} (keeping your login, profile & icon)...`
              : `Launching TRGVC Studio v${version} setup installer...`,
            updatedAt: new Date().toISOString(),
          };

          await new Promise((r) => setTimeout(r, 300));
          if (isInPlace) {
            let installDirWritable = false;
            try {
              const probePath = path.join(installDir, `.trgvc-update-probe-${process.pid}.tmp`);
              fs.writeFileSync(probePath, 'ok', 'utf8');
              fs.unlinkSync(probePath);
              installDirWritable = true;
            } catch {
              installDirWritable = false;
            }

            const watchdogScript = buildWindowsUpdaterWatchdogPs1({
              installerPath: destPath,
              installDir,
              serverPid: process.pid,
              requireElevation: !installDirWritable,
              logPath: path.join(userConfigDir, 'logs', 'updater.log'),
            });
            const scriptPath = path.resolve(tempDir, 'trgvc-apply-update.ps1');
            if (!scriptPath.startsWith(tempDir + path.sep)) {
              throw new Error('Unsafe updater watchdog script path.');
            }
            fs.writeFileSync(scriptPath, watchdogScript, 'utf8');

            await new Promise<void>((resolve, reject) => {
              const child = spawn(
                'powershell.exe',
                [
                  '-NoProfile',
                  '-NonInteractive',
                  '-WindowStyle',
                  'Hidden',
                  '-ExecutionPolicy',
                  'Bypass',
                  '-File',
                  scriptPath,
                ],
                {
                  cwd: tempDir,
                  detached: true,
                  stdio: 'ignore',
                  windowsHide: true,
                  shell: false,
                }
              );
              let settled = false;
              child.once('error', (err) => {
                if (!settled) {
                  settled = true;
                  reject(new Error(`Unable to start Windows updater watchdog: ${err.message}`));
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
          } else {
            await new Promise<void>((resolve, reject) => {
              const child = spawn(destPath, [], {
                cwd: tempDir,
                detached: true,
                stdio: 'ignore',
                windowsHide: false,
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
          }

          activeUpdateInstallJob = {
            status: 'ready',
            percent: 100,
            version,
            assetName: safeName,
            filePath: destPath,
            launched: true,
            message: isInPlace
              ? `Updating TRGVC Studio to v${version} in place — studio will restart automatically with your profile & icon intact.`
              : `TRGVC Studio v${version} installer launched! Follow the setup window to complete your upgrade.`,
            updatedAt: new Date().toISOString(),
          };
          if (isInPlace && process.env.TRGVC_DESKTOP_RUNTIME === 'electron') {
            setTimeout(() => {
              process.exit(0);
            }, 900);
          }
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
          message: `Verified TRGVC Studio v${version} (${(receivedBytes / (1024 * 1024)).toFixed(1)} MB) — saving to your Downloads folder.`,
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

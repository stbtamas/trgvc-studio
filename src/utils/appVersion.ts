export const APP_VERSION = '2.0.0';

export interface AppUpdateManifest {
  version: string;
  releasedAt: string;
  downloadUrl: string;
  installerUrl?: string;
  zipDownloadUrl?: string;
  assetName?: string;
  assetSizeBytes?: number;
  releaseName?: string;
  tagName?: string;
  notes?: string;
  changelogUrl?: string;
}

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
}

export interface ParsedGithubRepo {
  owner: string;
  repo: string;
  slug: string;
  apiLatestReleaseUrl: string;
  releasesPageUrl: string;
}

const GITHUB_SEGMENT_RE = /^[a-zA-Z0-9_.-]{1,100}$/;

const ALLOWED_GITHUB_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
  'codeload.github.com',
  'uploads.github.com',
  'raw.githubusercontent.com',
]);

const GITHUB_API_AUTH_HOSTS = new Set(['github.com', 'api.github.com']);

export function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = String(raw || '').trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

/**
 * Returns >0 if a > b, <0 if a < b, 0 if equal (or invalid).
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  return pa.patch - pb.patch;
}

export function isNewerVersion(candidate: string, current: string = APP_VERSION): boolean {
  return compareSemver(candidate, current) > 0;
}

/**
 * Parses a GitHub repository reference in any common format:
 * - "owner/repo"
 * - "https://github.com/owner/repo"
 * - "https://github.com/owner/repo/releases"
 * - "https://api.github.com/repos/owner/repo/releases/latest"
 * - "git@github.com:owner/repo.git"
 * Strictly validates owner/repo segments to prevent SSRF or URL injection.
 */
export function parseGithubRepoInput(raw: string): ParsedGithubRepo | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  let owner = '';
  let repo = '';

  if (/^git@github\.com:/i.test(trimmed)) {
    const cleaned = trimmed.replace(/^git@github\.com:/i, '').replace(/\.git$/i, '');
    const parts = cleaned.split('/').filter(Boolean);
    if (parts.length !== 2) return null;
    owner = parts[0];
    repo = parts[1];
  } else if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (parsed.protocol !== 'https:') return null;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((host === 'github.com' || host === 'www.github.com') && parts.length >= 2) {
        owner = parts[0];
        repo = parts[1].replace(/\.git$/i, '');
      } else if (host === 'api.github.com' && parts.length >= 3 && parts[0] === 'repos') {
        owner = parts[1];
        repo = parts[2].replace(/\.git$/i, '');
      } else {
        return null;
      }
    } catch {
      return null;
    }
  } else {
    const cleaned = trimmed.replace(/^(?:www\.)?github\.com\//i, '').replace(/\.git$/i, '');
    const parts = cleaned.split('/').filter(Boolean);
    if (parts.length !== 2) return null;
    owner = parts[0];
    repo = parts[1];
  }

  if (
    !GITHUB_SEGMENT_RE.test(owner) ||
    !GITHUB_SEGMENT_RE.test(repo) ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..'
  ) {
    return null;
  }

  const slug = `${owner}/${repo}`;
  return {
    owner,
    repo,
    slug,
    apiLatestReleaseUrl: `https://api.github.com/repos/${owner}/${repo}/releases/latest`,
    releasesPageUrl: `https://github.com/${owner}/${repo}/releases`,
  };
}

/**
 * Verifies that an update download URL belongs strictly to an allowlisted HTTPS GitHub host
 * (including GitHub release asset CDN redirects under *.githubusercontent.com).
 */
export function isAllowedGithubDownloadUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_GITHUB_DOWNLOAD_HOSTS.has(host)) return true;
    return host.endsWith('.githubusercontent.com') && host.length > '.githubusercontent.com'.length;
  } catch {
    return false;
  }
}

/**
 * Only send GITHUB_TOKEN Authorization headers to api.github.com / github.com,
 * never to redirected S3/Azure CDN hosts (*.githubusercontent.com).
 */
export function shouldSendGithubAuthHeader(rawUrl: string): boolean {
  if (!isAllowedGithubDownloadUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    return GITHUB_API_AUTH_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Detects whether a GitHub release asset is a Windows .exe installer or .zip archive,
 * ignoring URL query strings (such as signed S3/Azure SAS tokens).
 */
export function detectAssetKind(downloadUrl: string, assetName?: string): 'exe' | 'zip' | 'other' {
  const cleanName = String(assetName || '').trim().toLowerCase();
  if (cleanName.endsWith('.exe')) return 'exe';
  if (cleanName.endsWith('.zip')) return 'zip';
  try {
    const pathname = new URL(downloadUrl).pathname.toLowerCase();
    if (pathname.endsWith('.exe')) return 'exe';
    if (pathname.endsWith('.zip') || pathname.includes('/zipball/')) return 'zip';
  } catch {
    const base = String(downloadUrl || '').split('?')[0].toLowerCase();
    if (base.endsWith('.exe')) return 'exe';
    if (base.endsWith('.zip')) return 'zip';
  }
  return 'other';
}

/**
 * Extracts a semantic version tag from GitHub's `/releases/latest` HTML redirect Location URL
 * (e.g. `https://github.com/owner/repo/releases/tag/v2.1.0` -> `v2.1.0`).
 */
export function parseGithubTagFromRedirectUrl(locationUrl: string): string | null {
  if (typeof locationUrl !== 'string' || !locationUrl.trim()) return null;
  try {
    const parsed = new URL(locationUrl);
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') {
      return null;
    }
    const match = /\/releases\/tag\/([^/?#]+)/i.exec(parsed.pathname);
    if (!match) return null;
    const tag = decodeURIComponent(match[1]);
    return parseSemver(tag) ? tag : null;
  } catch {
    return null;
  }
}

/**
 * Normalizes either a VEXORA/SIGNAL update-manifest.json object or a GitHub Releases API response.
 */
export function normalizeUpdateManifest(raw: unknown): AppUpdateManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  // Standard manifest format
  if (typeof obj.version === 'string' && typeof obj.downloadUrl === 'string') {
    const parsed = parseSemver(obj.version);
    if (!parsed) return null;
    const kind = detectAssetKind(
      obj.downloadUrl,
      typeof obj.assetName === 'string' ? obj.assetName : undefined
    );
    return {
      version: `${parsed.major}.${parsed.minor}.${parsed.patch}`,
      releasedAt:
        typeof obj.releasedAt === 'string' ? obj.releasedAt : new Date().toISOString(),
      downloadUrl: obj.downloadUrl,
      installerUrl:
        typeof obj.installerUrl === 'string'
          ? obj.installerUrl
          : kind === 'exe'
            ? obj.downloadUrl
            : undefined,
      zipDownloadUrl:
        typeof obj.zipDownloadUrl === 'string'
          ? obj.zipDownloadUrl
          : kind === 'zip'
            ? obj.downloadUrl
            : undefined,
      assetName: typeof obj.assetName === 'string' ? obj.assetName : undefined,
      assetSizeBytes: typeof obj.assetSizeBytes === 'number' ? obj.assetSizeBytes : undefined,
      releaseName: typeof obj.releaseName === 'string' ? obj.releaseName : undefined,
      notes: typeof obj.notes === 'string' ? obj.notes : undefined,
      changelogUrl: typeof obj.changelogUrl === 'string' ? obj.changelogUrl : undefined,
    };
  }

  // GitHub Releases API format (/repos/:owner/:repo/releases/latest)
  if (typeof obj.tag_name === 'string') {
    const parsed = parseSemver(obj.tag_name);
    if (!parsed) return null;

    let installerUrl: string | undefined;
    let installerName: string | undefined;
    let installerSize: number | undefined;
    let zipDownloadUrl: string | undefined;
    let zipName: string | undefined;
    let zipSize: number | undefined;

    if (Array.isArray(obj.assets)) {
      const assets = obj.assets.filter(
        (asset): asset is Record<string, unknown> =>
          Boolean(
            asset &&
              typeof asset === 'object' &&
              typeof (asset as Record<string, unknown>).browser_download_url === 'string'
          )
      );

      // Prefer native Windows NSIS setup.exe installer
      const exeAsset =
        assets.find((a) => String(a.name || '').toLowerCase() === 'setup.exe') ??
        assets.find((a) => String(a.name || '').toLowerCase().endsWith('.exe'));
      if (exeAsset && typeof exeAsset.browser_download_url === 'string') {
        installerUrl = exeAsset.browser_download_url;
        installerName = typeof exeAsset.name === 'string' ? exeAsset.name : 'setup.exe';
        installerSize = typeof exeAsset.size === 'number' ? exeAsset.size : undefined;
      }

      const zipAsset = assets.find((a) => String(a.name || '').toLowerCase().endsWith('.zip'));
      if (zipAsset && typeof zipAsset.browser_download_url === 'string') {
        zipDownloadUrl = zipAsset.browser_download_url;
        zipName = typeof zipAsset.name === 'string' ? zipAsset.name : undefined;
        zipSize = typeof zipAsset.size === 'number' ? zipAsset.size : undefined;
      }
    }

    if (!zipDownloadUrl && typeof obj.zipball_url === 'string') {
      zipDownloadUrl = obj.zipball_url;
    }

    const downloadUrl = installerUrl || zipDownloadUrl || '';
    if (!downloadUrl) return null;

    return {
      version: `${parsed.major}.${parsed.minor}.${parsed.patch}`,
      releasedAt:
        typeof obj.published_at === 'string' ? obj.published_at : new Date().toISOString(),
      downloadUrl,
      installerUrl,
      zipDownloadUrl,
      assetName: installerName || zipName,
      assetSizeBytes: installerSize ?? zipSize,
      releaseName:
        typeof obj.name === 'string' && obj.name.trim()
          ? obj.name.trim()
          : `Release ${obj.tag_name}`,
      tagName: obj.tag_name,
      notes: typeof obj.body === 'string' ? obj.body.slice(0, 1200) : undefined,
      changelogUrl: typeof obj.html_url === 'string' ? obj.html_url : undefined,
    };
  }

  return null;
}

/**
 * Picks the highest-semver non-draft release from a GitHub `/releases` array.
 * Prefers stable releases over prereleases, and prefers releases with a Windows `.exe` installer
 * when two entries share the same semver.
 */
export function selectBestGithubRelease(releases: unknown[]): AppUpdateManifest | null {
  if (!Array.isArray(releases) || releases.length === 0) return null;

  const candidates: Array<{
    manifest: AppUpdateManifest;
    prerelease: boolean;
    hasExe: boolean;
  }> = [];

  for (const item of releases) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (rec.draft === true) continue;
    const manifest = normalizeUpdateManifest(rec);
    if (!manifest) continue;
    candidates.push({
      manifest,
      prerelease: rec.prerelease === true,
      hasExe: Boolean(manifest.installerUrl),
    });
  }

  if (candidates.length === 0) return null;

  const stable = candidates.filter((c) => !c.prerelease);
  const pool = stable.length > 0 ? stable : candidates;

  pool.sort((a, b) => {
    const verDiff = compareSemver(b.manifest.version, a.manifest.version);
    if (verDiff !== 0) return verDiff;
    if (a.hasExe !== b.hasExe) return a.hasExe ? -1 : 1;
    return 0;
  });

  return pool[0].manifest;
}

export type NormalizedUpdateStatus = 'idle' | 'downloading' | 'installing' | 'ready' | 'error';

export interface NormalizedDesktopProgress {
  status: NormalizedUpdateStatus;
  percent: number;
  message: string;
  filePath?: string;
}

const VALID_PROGRESS_STATUSES = new Set<NormalizedUpdateStatus>([
  'idle',
  'downloading',
  'installing',
  'ready',
  'error',
]);

/**
 * Normalizes Electron IPC update progress payloads (supporting both `status` and legacy `phase`).
 */
export function normalizeDesktopUpdateProgress(raw: unknown): NormalizedDesktopProgress {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawStatus =
    typeof obj.status === 'string'
      ? obj.status
      : typeof obj.phase === 'string'
        ? obj.phase
        : 'downloading';
  const status: NormalizedUpdateStatus = VALID_PROGRESS_STATUSES.has(
    rawStatus as NormalizedUpdateStatus
  )
    ? (rawStatus as NormalizedUpdateStatus)
    : 'downloading';
  const rawPct = typeof obj.percent === 'number' && Number.isFinite(obj.percent) ? obj.percent : 0;
  const percent = Math.max(0, Math.min(100, Math.round(rawPct)));
  const message = typeof obj.message === 'string' ? obj.message : '';
  const filePath = typeof obj.filePath === 'string' ? obj.filePath : undefined;
  return { status, percent, message, filePath };
}

/**
 * Strips Electron's verbose IPC error prefix so users see clean, actionable error messages.
 */
export function cleanIpcErrorMessage(raw: unknown, fallback = 'Update failed.'): string {
  const text = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : '';
  const cleaned = text
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim();
  return cleaned || fallback;
}

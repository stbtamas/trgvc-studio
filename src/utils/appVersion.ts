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
  'codeload.github.com',
  'uploads.github.com',
]);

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
 * Strictly validates owner/repo segments to prevent SSRF or URL injection.
 */
export function parseGithubRepoInput(raw: string): ParsedGithubRepo | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  let owner = '';
  let repo = '';

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (parsed.protocol !== 'https:') return null;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (host === 'github.com' && parts.length >= 2) {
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
    const cleaned = trimmed.replace(/^github\.com\//i, '').replace(/\.git$/i, '');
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
 * Verifies that an update download URL belongs strictly to an allowlisted HTTPS GitHub host.
 */
export function isAllowedGithubDownloadUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_GITHUB_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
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
    return {
      version: `${parsed.major}.${parsed.minor}.${parsed.patch}`,
      releasedAt:
        typeof obj.releasedAt === 'string' ? obj.releasedAt : new Date().toISOString(),
      downloadUrl: obj.downloadUrl,
      installerUrl:
        typeof obj.installerUrl === 'string'
          ? obj.installerUrl
          : obj.downloadUrl.toLowerCase().endsWith('.exe')
            ? obj.downloadUrl
            : undefined,
      zipDownloadUrl:
        typeof obj.zipDownloadUrl === 'string'
          ? obj.zipDownloadUrl
          : obj.downloadUrl.toLowerCase().endsWith('.zip')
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

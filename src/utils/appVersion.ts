export const APP_VERSION = '2.0.0';

export interface AppUpdateManifest {
  version: string;
  releasedAt: string;
  downloadUrl: string;
  notes?: string;
  changelogUrl?: string;
}

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
}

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
 * Normalizes either a SIGNAL update-manifest.json object or a GitHub Releases API response.
 */
export function normalizeUpdateManifest(raw: unknown): AppUpdateManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  // Standard SIGNAL manifest format
  if (typeof obj.version === 'string' && typeof obj.downloadUrl === 'string') {
    const parsed = parseSemver(obj.version);
    if (!parsed) return null;
    return {
      version: `${parsed.major}.${parsed.minor}.${parsed.patch}`,
      releasedAt:
        typeof obj.releasedAt === 'string' ? obj.releasedAt : new Date().toISOString(),
      downloadUrl: obj.downloadUrl,
      notes: typeof obj.notes === 'string' ? obj.notes : undefined,
      changelogUrl: typeof obj.changelogUrl === 'string' ? obj.changelogUrl : undefined,
    };
  }

  // GitHub Releases API format (/repos/:owner/:repo/releases/latest)
  if (typeof obj.tag_name === 'string') {
    const parsed = parseSemver(obj.tag_name);
    if (!parsed) return null;

    let downloadUrl = '';
    if (Array.isArray(obj.assets)) {
      const zipAsset = obj.assets.find(
        (asset): asset is Record<string, unknown> =>
          Boolean(
            asset &&
              typeof asset === 'object' &&
              typeof (asset as Record<string, unknown>).browser_download_url === 'string' &&
              String((asset as Record<string, unknown>).name || '')
                .toLowerCase()
                .endsWith('.zip')
          )
      );
      if (zipAsset && typeof zipAsset.browser_download_url === 'string') {
        downloadUrl = zipAsset.browser_download_url;
      }
    }
    if (!downloadUrl && typeof obj.zipball_url === 'string') {
      downloadUrl = obj.zipball_url;
    }
    if (!downloadUrl) return null;

    return {
      version: `${parsed.major}.${parsed.minor}.${parsed.patch}`,
      releasedAt:
        typeof obj.published_at === 'string' ? obj.published_at : new Date().toISOString(),
      downloadUrl,
      notes: typeof obj.body === 'string' ? obj.body.slice(0, 600) : undefined,
      changelogUrl: typeof obj.html_url === 'string' ? obj.html_url : undefined,
    };
  }

  return null;
}

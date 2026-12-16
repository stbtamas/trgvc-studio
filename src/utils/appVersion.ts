export const APP_VERSION = '2.4.1';
export const DEFAULT_GITHUB_REPO = 'stbtamas/trgvc-studio';

export interface ChangelogSection {
  heading: string;
  items: string[];
}

export interface ChangelogEntry {
  version: string;
  date: string;
  title?: string;
  sections: ChangelogSection[];
  rawNotes: string;
  changelogUrl?: string;
  source?: 'github' | 'local';
}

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

export interface ParsedGithubWebAssets {
  installerUrl?: string;
  installerName?: string;
  zipDownloadUrl?: string;
  zipName?: string;
}

export type DesktopReleasePlatform = 'win32' | 'darwin' | 'linux';

export interface PlatformAssetCandidate {
  name: string;
  url: string;
  size?: number;
}

/**
 * Selects the best native desktop installer asset from a GitHub Release for the requested OS & CPU arch.
 * Defaults to Windows (.exe) when no platform is specified for full backward compatibility.
 */
export function selectPlatformReleaseAsset<T extends { name: string }>(
  assets: T[],
  targetPlatform: DesktopReleasePlatform = 'win32',
  targetArch: string = 'x64'
): T | undefined {
  if (!Array.isArray(assets) || assets.length === 0) return undefined;
  const lower = (a: T) => String(a.name || '').toLowerCase();
  const normalizedArch = String(targetArch || 'x64').toLowerCase();

  if (targetPlatform === 'darwin') {
    const isArm = normalizedArch === 'arm64' || normalizedArch === 'aarch64';
    const archToken = isArm ? 'arm64' : 'x64';
    return (
      assets.find((a) => lower(a).endsWith('.dmg') && lower(a).includes(archToken)) ??
      assets.find((a) => lower(a).endsWith('.dmg')) ??
      assets.find((a) => lower(a).endsWith('.zip') && lower(a).includes('mac') && lower(a).includes(archToken)) ??
      assets.find((a) => lower(a).endsWith('.zip') && lower(a).includes('mac'))
    );
  }

  if (targetPlatform === 'linux') {
    return (
      assets.find((a) => lower(a).endsWith('.appimage')) ??
      assets.find((a) => lower(a).endsWith('.deb'))
    );
  }

  // Default Windows: prefer setup.exe, then *setup*.exe (e.g. TRGVC-Studio-Setup-2.4.x.exe), then any .exe
  return (
    assets.find((a) => lower(a) === 'setup.exe') ??
    assets.find((a) => /setup.*\.exe$/i.test(a.name)) ??
    assets.find((a) => lower(a).endsWith('.exe'))
  );
}

/**
 * Parses GitHub's public `/releases/expanded_assets/<tag>` HTML fragment (which does NOT count
 * against the 60/hr unauthenticated GitHub REST API rate limit) to locate native desktop
 * installers (.exe, .dmg, .AppImage, .deb) and `.zip` release assets for direct download.
 */
export function parseGithubExpandedAssetsHtml(
  html: string,
  owner: string,
  repo: string,
  tag: string,
  targetPlatform: DesktopReleasePlatform = 'win32',
  targetArch: string = 'x64'
): ParsedGithubWebAssets {
  if (typeof html !== 'string' || !html) return {};
  const escapedOwner = owner.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedRepo = repo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hrefRe = new RegExp(
    `href=["'](/${escapedOwner}/${escapedRepo}/releases/download/[^"'#?]+)["']`,
    'gi'
  );

  const seen = new Set<string>();
  const assets: Array<{ url: string; name: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = hrefRe.exec(html)) !== null) {
    const relPath = match[1];
    if (seen.has(relPath)) continue;
    seen.add(relPath);
    const fullUrl = `https://github.com${relPath}`;
    if (!isAllowedGithubDownloadUrl(fullUrl)) continue;
    const rawSegment = relPath.split('/').pop() || '';
    let decodedName = rawSegment;
    try {
      decodedName = decodeURIComponent(rawSegment);
    } catch {
      decodedName = rawSegment;
    }
    if (!decodedName) continue;
    assets.push({ url: fullUrl, name: decodedName });
  }

  const nativeAsset = selectPlatformReleaseAsset(assets, targetPlatform, targetArch);
  const zipAsset = assets.find((a) => a.name.toLowerCase().endsWith('.zip'));

  return {
    installerUrl: nativeAsset?.url,
    installerName: nativeAsset?.name,
    zipDownloadUrl:
      zipAsset?.url ||
      `https://github.com/${owner}/${repo}/archive/refs/tags/${encodeURIComponent(tag)}.zip`,
    zipName: zipAsset?.name || `${repo}-${tag}.zip`,
  };
}

export interface ParsedGithubAtomRelease {
  tag: string;
  version: string;
  title?: string;
  updatedAt?: string;
  notes?: string;
  changelogUrl: string;
}

function decodeHtmlEntitiesPass(input: string): string {
  return input
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function decodeBasicXmlEntities(input: string): string {
  // Pass 1: unwrap Atom XML escaping (e.g. &lt;p&gt;...&amp;amp;...&lt;/p&gt;)
  const xmlDecoded = decodeHtmlEntitiesPass(input);
  // Strip HTML tags from <content type="html">, then unwrap inner HTML entities
  return decodeHtmlEntitiesPass(xmlDecoded.replace(/<[^>]+>/g, ' '))
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Parses GitHub's public `/releases.atom` Atom XML feed (zero API rate limit) to extract
 * the highest valid semantic version release (including pre-releases) along with its title,
 * date, and plain-text notes.
 */
export function parseGithubReleasesAtom(
  xml: string,
  owner: string,
  repo: string
): ParsedGithubAtomRelease | null {
  if (typeof xml !== 'string' || !xml.includes('<entry')) return null;

  const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi;
  const candidates: ParsedGithubAtomRelease[] = [];
  let entryMatch: RegExpExecArray | null;

  while ((entryMatch = entryRe.exec(xml)) !== null) {
    const block = entryMatch[1];
    const linkMatch = /<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block);
    const linkUrl = linkMatch?.[1] || '';
    const tagFromLink = linkUrl ? parseGithubTagFromRedirectUrl(linkUrl) : null;

    let tag = tagFromLink;
    if (!tag) {
      const idMatch = /<id>([^<]+)<\/id>/i.exec(block);
      const idRaw = idMatch?.[1] || '';
      const idTag = idRaw.split('/').pop()?.trim() || '';
      if (idTag && parseSemver(idTag)) tag = idTag;
    }
    if (!tag) continue;
    const parsed = parseSemver(tag);
    if (!parsed) continue;

    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(block);
    const updatedMatch = /<updated>([^<]+)<\/updated>/i.exec(block);
    const contentMatch = /<content[^>]*>([\s\S]*?)<\/content>/i.exec(block);

    const title = titleMatch ? decodeBasicXmlEntities(titleMatch[1]).slice(0, 140) : undefined;
    const updatedAt = updatedMatch?.[1]?.trim();
    const notes = contentMatch
      ? decodeBasicXmlEntities(contentMatch[1]).slice(0, 900)
      : undefined;

    candidates.push({
      tag,
      version: `${parsed.major}.${parsed.minor}.${parsed.patch}`,
      title: title || `Release ${tag}`,
      updatedAt,
      notes: notes || undefined,
      changelogUrl: `https://github.com/${owner}/${repo}/releases/tag/${encodeURIComponent(tag)}`,
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => compareSemver(b.version, a.version));
  return candidates[0];
}

export interface NormalizeUpdateManifestOptions {
  /** Use GitHub API asset URLs (`asset.url`) instead of `browser_download_url` for private-repo Bearer downloads. */
  useApiAssetUrl?: boolean;
  /** Target OS platform for selecting the native desktop installer asset (defaults to 'win32'). */
  targetPlatform?: DesktopReleasePlatform;
  /** Target CPU architecture for platform asset selection (e.g. 'arm64' or 'x64'). */
  targetArch?: string;
}

/**
 * Normalizes either a TRGVC Studio update-manifest.json object or a GitHub Releases API response.
 */
export function normalizeUpdateManifest(
  raw: unknown,
  options?: NormalizeUpdateManifestOptions
): AppUpdateManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const preferApiAssetUrl = Boolean(options?.useApiAssetUrl);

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

    const pickAssetUrl = (asset: Record<string, unknown>): string | undefined => {
      if (preferApiAssetUrl && typeof asset.url === 'string' && asset.url.trim()) {
        return asset.url.trim();
      }
      if (typeof asset.browser_download_url === 'string' && asset.browser_download_url.trim()) {
        return asset.browser_download_url.trim();
      }
      return typeof asset.url === 'string' && asset.url.trim() ? asset.url.trim() : undefined;
    };

    if (Array.isArray(obj.assets)) {
      const assets = obj.assets.filter(
        (asset): asset is Record<string, unknown> =>
          Boolean(
            asset &&
              typeof asset === 'object' &&
              (typeof (asset as Record<string, unknown>).browser_download_url === 'string' ||
                typeof (asset as Record<string, unknown>).url === 'string')
          )
      );

      // Prefer native installer for the active platform (Windows .exe, macOS .dmg/.zip, Linux .AppImage/.deb)
      const namedAssets = assets.map((a) => ({
        name: typeof a.name === 'string' ? a.name : '',
        raw: a,
      }));
      const nativeMatch = selectPlatformReleaseAsset(
        namedAssets,
        options?.targetPlatform ?? 'win32',
        options?.targetArch ?? 'x64'
      );
      if (nativeMatch) {
        const matchedAsset = nativeMatch.raw;
        installerUrl = pickAssetUrl(matchedAsset);
        installerName = nativeMatch.name || 'setup.exe';
        installerSize = typeof matchedAsset.size === 'number' ? matchedAsset.size : undefined;
      }

      const zipAsset = assets.find((a) => String(a.name || '').toLowerCase().endsWith('.zip'));
      if (zipAsset) {
        zipDownloadUrl = pickAssetUrl(zipAsset);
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
export function selectBestGithubRelease(
  releases: unknown[],
  options?: NormalizeUpdateManifestOptions
): AppUpdateManifest | null {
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
    const manifest = normalizeUpdateManifest(rec, options);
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

/**
 * Computes a guaranteed monotonically increasing semantic version number for automated CI builds:
 * - Explicit `v*` git tags (e.g., `refs/tags/v2.2.0` or `v2.2.0`) use that exact semver.
 * - Branch pushes (main/master) or manual workflow dispatches combine base `major.minor`
 *   with `max(basePatch + 1, runNumber)` so every pushed update automatically receives a new version.
 */
export function computeNextReleaseVersion(input: {
  baseVersion: string;
  refName?: string | null;
  runNumber?: number | null;
}): string {
  const rawRef = String(input.refName || '').trim();
  const cleanRef = rawRef.replace(/^refs\/tags\//i, '');
  if (/^v?\d+\.\d+\.\d+/i.test(cleanRef)) {
    const parsedTag = parseSemver(cleanRef);
    if (parsedTag) {
      return `${parsedTag.major}.${parsedTag.minor}.${parsedTag.patch}`;
    }
  }

  const base = parseSemver(input.baseVersion) ?? { major: 2, minor: 1, patch: 0 };
  const runNum =
    typeof input.runNumber === 'number' && Number.isFinite(input.runNumber) && input.runNumber > 0
      ? Math.floor(input.runNumber)
      : 0;
  const nextPatch = runNum > 0 ? Math.max(base.patch + 1, runNum) : base.patch + 1;
  return `${base.major}.${base.minor}.${nextPatch}`;
}

/**
 * Converts GitHub release Markdown or plain-text release notes into tidy bullet lines
 * suitable for displaying inside the in-app Update Prompt & Changelog viewer.
 */
export function formatReleaseNotesLines(notes?: string | null, maxLines = 18): string[] {
  if (typeof notes !== 'string' || !notes.trim()) return [];
  const rawLines = notes.replace(/\r\n/g, '\n').split('\n');
  const cleaned: string[] = [];

  for (const raw of rawLines) {
    let line = raw.trim();
    if (!line || /^[-*_]{3,}$/.test(line)) continue;
    // Strip markdown heading hashes and bullet prefixes cleanly
    line = line
      .replace(/^#{1,6}\s+/, '')
      .replace(/^[-*•]\s+/, '')
      .replace(/^\d+\.\s+/, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
      .trim();
    if (!line) continue;
    if (/^full changelog:/i.test(line)) continue;
    cleaned.push(line);
    if (cleaned.length >= maxLines) break;
  }

  return cleaned;
}

/**
 * Parses Keep-a-Changelog style `CHANGELOG.md` text into structured per-version entries.
 */
export function parseChangelogMarkdown(markdown: string, maxEntries = 12): ChangelogEntry[] {
  if (typeof markdown !== 'string' || !markdown.trim()) return [];
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const entries: ChangelogEntry[] = [];

  let current: ChangelogEntry | null = null;
  let currentSection: ChangelogSection | null = null;
  let rawLines: string[] = [];

  const flushCurrent = () => {
    if (!current) return;
    current.rawNotes = rawLines.join('\n').trim();
    if (current.sections.length === 0 && current.rawNotes) {
      const fallbackItems = formatReleaseNotesLines(current.rawNotes, 12);
      if (fallbackItems.length > 0) {
        current.sections.push({ heading: 'Highlights', items: fallbackItems });
      }
    }
    entries.push(current);
    current = null;
    currentSection = null;
    rawLines = [];
  };

  for (const line of lines) {
    const verMatch = /^##\s+\[?v?(\d+\.\d+\.\d+)\]?(?:\s*[-–—]\s*(.+))?$/i.exec(line.trim());
    if (verMatch) {
      flushCurrent();
      if (entries.length >= maxEntries) break;
      current = {
        version: verMatch[1],
        date: (verMatch[2] || '').trim(),
        title: `TRGVC Studio v${verMatch[1]}`,
        sections: [],
        rawNotes: '',
        source: 'local',
      };
      continue;
    }

    if (!current) continue;
    const trimmed = line.trim();
    if (/^---+$/.test(trimmed)) continue;

    const secMatch = /^###\s+(.+)$/.exec(trimmed);
    if (secMatch) {
      currentSection = { heading: secMatch[1].trim(), items: [] };
      current.sections.push(currentSection);
      rawLines.push(trimmed);
      continue;
    }

    const bulletMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      const text = bulletMatch[1]
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .trim();
      if (text) {
        if (!currentSection) {
          currentSection = { heading: 'Changes', items: [] };
          current.sections.push(currentSection);
        }
        currentSection.items.push(text);
        rawLines.push(`- ${text}`);
      }
      continue;
    }

    if (trimmed) {
      rawLines.push(trimmed);
    }
  }

  flushCurrent();
  return entries.slice(0, maxEntries);
}

/**
 * Built-in fallback changelog bundled with the app so release notes remain readable even offline.
 */
export const BUNDLED_CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.4.1',
    date: '2026-12-15',
    title: 'TRGVC Studio v2.4.1 — Reliable Post-Update Boot, Seamless 44px Titlebar & Workstation Profile Dock',
    source: 'local',
    sections: [
      {
        heading: 'Fixed',
        items: [
          'Fixed Windows Post-Update Non-Start: Moved runtime & updater logs into userData/logs so files never lock the install directory during NSIS upgrades, hardened the PowerShell update watchdog to wait for all Electron child processes and elevated installer trees before verifying a fresh app launch, added single-instance lock retries on --updated launches, flushed stale Workbox Service Workers once on version upgrade (keeping Firebase login intact), and added an automated packaged Windows boot smoke test in GitHub Actions CI.',
          'Fixed Top Bar & Windows Minimize/Maximize/Close Overlap: Unified Start Hub and Studio headers to an exact 44px height with a transparent native Windows titleBarOverlay and 156px caption safe-area clearance plus full window dragging.',
          'Redesigned Top Bar & Relocated Profile/Login: Centered Quick Search (Ctrl+K) cleanly in the Start Hub titlebar, placed a dedicated Creator Profile / Sign-In card in the Start Hub hero row, and anchored the Studio Profile avatar & account menu at the bottom-left of the Studio Navigation Rail across all editing workspaces.',
        ],
      },
    ],
    rawNotes:
      'Fixes Windows post-update startup failures, eliminates native Minimize/Maximize/Close button overlap with the Start Hub and Studio top bars via a seamless 44px transparent titleBarOverlay + 156px safe zone, centers Quick Search in the top bar, and relocates Profile/Login to the Start Hub hero card and bottom-left Studio Navigation Rail.',
  },
  {
    version: '2.4.0',
    date: '2026-12-15',
    title: 'TRGVC Studio v2.4.0 — Next-Generation Obsidian-Carbon Dark Workstation Redesign & Codebase Modernization',
    source: 'local',
    sections: [
      {
        heading: 'Changed',
        items: [
          'Next-Gen Obsidian-Carbon Design System Across Every Mode: Unified all 6 workspaces (Video Editor, Song Visualizer, Audio Studio & Album Creator, Photo Darkroom, AI Creative Lab, and Export Studio) plus every dialog and popover onto a cohesive 60-30-10 Obsidian-Carbon surface hierarchy with unified Cobalt accents, hairline borders, crisp rounded-md/rounded-xl geometry, and Plus Jakarta Sans + DM Sans + JetBrains Mono tabular-nums typography.',
          'Streamlined Primary Navigation & Start Hub: Rebuilt the Start Hub with 6 symmetric studio cards and 4 quick-start format presets, upgraded the Left Studio Rail to a 68px labeled workspace switcher with Song Visualizer as a first-class workspace, streamlined the 3-zone Top Header with centered Ctrl+K quick search, and removed redundant secondary bars and blocking startup modals.',
          'Codebase Cleanup & Dead-Code Removal: Removed obsolete utility files, legacy unused screenshots, dead modal state, and 100+ unused imports and handlers across core workspaces while preserving all 668 unit tests and full desktop/server parity.',
        ],
      },
      {
        heading: 'Documentation',
        items: [
          'Fresh High-Resolution Studio Screenshots & Modernized Docs: Captured brand-new 1440×900 dark workstation screenshots across all 8 studio views, added a visual showcase gallery to README.md, published docs/DESIGN_SYSTEM.md, and refreshed CHANGELOG.md.',
        ],
      },
    ],
    rawNotes:
      'Complete next-generation Obsidian-Carbon dark workstation redesign across every single mode (Start Hub, Video Editor, Song Visualizer, Audio Studio, Album Creator, Photo Darkroom, AI Creative Lab, Export Studio, and all modals), dead-code & legacy asset cleanup, brand-new 1440x900 screenshots across all modes, and fully updated documentation, README, and CHANGELOG.',
  },
  {
    version: '2.3.5',
    date: '2026-12-15',
    title: 'TRGVC Studio v2.3.5 — Full-Length Album Export Fix, 100% AI Metadata Reset & Wipe, Album Song Reordering & 1-Click Credit Copy',
    source: 'local',
    sections: [
      {
        heading: 'Fixed',
        items: [
          'Full Song Length Preserved for Every Album Track (Not Just First 2 Songs): Removed the 80 MB single-batch probe cutoff that left track 3+ on large albums at the 3:00 (180s) fallback, added instant client-side duration reading + chunked server ffprobe across all tracks, and updated FFmpeg album export to probe real durations and omit -t truncation whenever a song is untrimmed.',
          '100% AI Provenance & Metadata Removal on Reset/Clean Export: Added strict FFmpeg deep-scrub flags (-map_metadata -1, -map_metadata:s:a -1, -map_chapters -1, -fflags +bitexact, -flags:a +bitexact, blanked encoder/software tags, MP3 -write_id3v1 0 -write_xing 0, WAV -write_bext 0), expanded Suno/Udio/Lyria/SynthID/C2PA/prompt/seed/UUID detection, and removed internal scrubbing tags from exported album manifests.',
          'Reliable Windows In-Place Auto-Updater & GitHub Release Publishing: Fixed Windows CI unit tests skipping FFmpeg checks gracefully when FFmpeg is absent on build runners, and hardened the Windows in-place updater with a detached watchdog that waits for app file locks to clear, passes NSIS /D=<installDir> verbatim unquoted, falls back interactively on errors, and guarantees automatic studio relaunch.',
        ],
      },
      {
        heading: 'Added',
        items: [
          'Reset All Metadata (1-Click Complete Wipe): Added a dedicated Reset All Metadata button in Album Creator that clears every album & per-song metadata field, strips AI filename suffixes, and arms 100% bitexact Deep AI Wipe on export.',
          'Flexible Album Song Ordering (Drag-and-Drop, Track Position Picker & Quick Sort): Added drag-and-drop track rows with grip handles, direct per-song Track Position dropdowns (01..N), and a Quick Sort dropdown (Title A–Z / Z–A, Shortest/Longest First, By Filename, Reverse Order) with automatic 1..N renumbering.',
          '1-Click Copy Artist, Composer, Producer & Lyricist Across All Songs: Added Default Composer, Default Producer, and Default Lyricist fields in Album Release Metadata, a 1-click Copy Artist, Composer, Producer & Lyricist to All Songs button, and individual inline Copy to all buttons on each credit field in Song Tags.',
        ],
      },
    ],
    rawNotes:
      'Fixed Album Creator truncating tracks 3+ to 3:00 so every song exports at its true full length, added 1-click Reset All Metadata with 100% bitexact AI-provenance removal across WAV/FLAC/MP3/M4A/OGG, added drag-and-drop / track position dropdown / quick sort album ordering, and added 1-click Copy Artist, Composer, Producer & Lyricist across all songs.',
  },
  {
    version: '2.3.4',
    date: '2026-12-14',
    title: 'TRGVC Studio v2.3.4 — Redesigned Categorized Visualizer, Opening Flash Guard, Intro/Outro Fades, 3 New Templates & Music Progress Bar',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          'Redesigned Categorized Visualizer Workspace (6 Clean Categories + Live Quick Search): Rebuilt the Visualizer Inspector into 6 clear categories (Templates, Stage, Effects, Audio, Lyrics, Presets) with a clean hairline-divided layout, zero cluttered cards-within-cards, and an instant Quick Search bar that filters both templates and controls.',
          'Categorized 21-Template Browser & 3 New Modern Studio Visualizers: Organized all visualizers into All, Circular, Spectrum, Waves, and 3D tabs and added 3 new studio templates — Mirror Horizon (symmetric mirrored frequency reflection), Liquid Halo (luminous breathing double-ring aura), and Broadcast VU (segmented LED studio meter).',
          'Opening Flash Guard, Smooth Video Intro/Outro Fades & 1-Click Clean Look: Added Opening Flash Guard (ON by default) to eliminate the harsh frame-0 flash/glow burst on every visualizer video, smooth Video Intro Fade-In (0–4s) and Outro Fade-Out (0–5s) rendered across live preview and all export pipelines, plus a 1-click Apply Clean Look (No Flash / No Bloom) button.',
          'Built-in Music Progress Bar Overlay (Live & Exported): Added Minimal Line, Glow Pill, and Timecode progress bar overlays with top/bottom placement and optional timecodes rendered directly on the canvas in both live preview and exported videos.',
        ],
      },
      {
        heading: 'Fixed',
        items: [
          'Eliminated Frame-0 Opening Flash & Glow Burst on Visualizer Videos: Fixed beat detector frame-0 BPM latch and un-warmed transient kick spikes at t=0.00s, and smoothly attenuated opening ambient center glow, beat pulse, bloom, and strobe energy across the first 0.75s.',
          'Streamlined Stage Preview Header & Controls: Simplified the Stage Preview header and unified button styling so the visualizer canvas stays clean, spacious, and distraction-free.',
        ],
      },
    ],
    rawNotes:
      'Complete Visualizer redesign and polish: reorganized all controls into 6 clean categories with Quick Search, added 3 new templates (Mirror Horizon, Liquid Halo, Broadcast VU — 21 total), eliminated the frame-0 opening flash/glow burst with Opening Flash Guard + smooth Video Intro/Outro Fades + 1-click Clean Look, and added a built-in Music Progress Bar overlay across live preview and every export pipeline.',
  },
  {
    version: '2.3.3',
    date: '2026-12-13',
    title: 'TRGVC Studio v2.3.3 — Complete Timeline Audio, Multi-Video Overlay Audio, Picture Overlays & Full Visual FX Export',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          'Unified Timeline Media Collector for Added Audio & Picture Overlays: Added resilient 6-stage resolution for every A2/A3+ audio clip (asset ID, filename match, Studio track, videos placed on audio lanes, live blob/data URLs, and synthesized stereo WAV for demo ambient beds) plus automatic attachment of P1+/V2/V3 picture overlays across direct Video Editor export and Unified Export Studio (single & batch queue).',
          'Embedded Overlay Video Audio Mixing (V2/V3/V4+): Multi-track FFmpeg audio mastering now probes and mixes embedded audio streams from visible, unmuted V2/V3/V4+ overlay videos alongside A1 original audio and A2/A3+ added audio tracks, honoring Mix Mode, Solo, Mute, and Track Gain.',
          'Dedicated FFmpeg Input Per Audible Clip: Split or cut segments from the same audio track now receive isolated FFmpeg inputs with safe offset clamping against probed source duration, preventing stream EOF collisions when exporting multi-cut songs.',
          'Full Timeline Visual FX Export Parity: Extended server-side FFmpeg timeline compositing to export Picture Overlays (with PNG transparency), RGB Tone Curves, Chroma Key, Horizon Level Tilt, Frame Masks, Cinema Letterbox/Pillarbox Matte, T1 Titles & Global Title Overlays, Captions Burn-In, and Channel Watermarks alongside V1/V2/V3+ overlays, V1 Free Move/Resize, 3-Way Color Wheels, and FX · Gauss blurs.',
        ],
      },
      {
        heading: 'Fixed',
        items: [
          'Fixed Stale Export Studio Snapshots Dropping Newly Added Audio, Videos & FX: Returning from Export Studio to the Video Editor to add audio, videos, or effects now automatically replaces any stale snapshot in Export Studio so the latest timeline always exports.',
          'Fixed Studio Replacement Audio Bypassing Added A2/A3+ Audio Tracks: Removed the export guard that skipped multi-track audio mixing whenever Studio replacement audio was active, so A2/A3+ clips and V2/V3+ overlay audio mix cleanly on top of replacement A1 audio.',
          'Fixed Apostrophes Breaking FFmpeg Title/Caption/Watermark Drawtext: Escaped ASCII apostrophes safely in drawtext expressions so titles, captions, and watermarks containing contractions export without filter errors.',
        ],
      },
    ],
    rawNotes:
      'Guaranteed complete timeline export across both Video Editor and Unified Export Studio: fixed stale Export Studio snapshots, fixed Studio replacement audio skipping A2/A3+ tracks, added isolated FFmpeg inputs for split audio clips, added V2/V3/V4+ overlay video audio mixing, added resilient 6-stage audio & P1+ picture overlay collection, and expanded FFmpeg FX export to cover Tone Curves, Chroma Key, Horizon Tilt, Frame Masks, Cinema Matte, Titles, Captions Burn-In, and Watermarks (652 passing unit tests).',
  },
  {
    version: '2.3.2',
    date: '2026-12-13',
    title: 'TRGVC Studio v2.3.2 — 3+ Video & 3+ Audio Default Lanes, Full Timeline FX & Multi-Layer Export, and Resilient Cloud Sync',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          '3+ Video Lanes & 3+ Audio Lanes Out of the Box (Expandable up to 8V / 8A): The Video Editor timeline now opens with 3 dedicated video lanes (V3 Video Layer 3, V2 Overlay / B-Roll, V1 Main Video) and 3 dedicated audio lanes (A1 Master Audio, A2 Music / SFX, A3 Voice / Foley) plus T1 Titles and FX · Gauss, expandable up to V8 / P8 / A8.',
          'Simultaneous 3-Video Live Playback & V3 Gaussian Blur Targeting: Added a second dedicated overlay video deck so uploaded videos on V1, V2, and V3 play back synchronized in real time on the Program Monitor, and expanded FX · Gauss targeting across V1 Main, V2 Layer, V3 Layer, and All Layers.',
          'Complete FFmpeg Timeline FX & Multi-Layer Compositing Engine: Unified direct Video Editor export and Unified Export Studio to render V1 free move/resize transforms, V2/V3/V4+ multi-video overlay compositing in strict Z-order (respecting layout, free-box coordinates, opacity, trim offset, and track visibility), per-layer V1/V2/V3/All Gaussian Blurs with rectangular and true elliptical alpha masks, and 3-Way Color Wheels.',
          'Export Studio Active FX & Overlay Telemetry: Unified Export Studio now displays active FX and overlay counts directly in the synced sequence header so you can confirm timeline FX before rendering.',
        ],
      },
      {
        heading: 'Fixed',
        items: [
          'Fixed Timeline FX Not Exporting: Fixed Unified Export Studio dropping FX · Gauss clips, V2/V3 video overlays, and 3-Way Color Wheels from export manifests, and fixed server-side FFmpeg exports previously bypassing single-clip FX, ignoring V2/V3 overlays, skipping V2/V3 targeted Gaussian blurs, and dropping V1 free move/resize transforms.',
          'Fixed Elliptical & Directional Gaussian Blur Export: Replaced rectangular fallback with true FFmpeg YUVA elliptical alpha masking (geq) and clamped directional blur non-active axes to 0.01 for universal FFmpeg compatibility.',
          'Fixed Cloud Firestore Offline/Firewall Connection Errors: Enabled experimentalForceLongPolling and graceful offline-mode retry handling in Firebase Firestore so proxy/firewall environments connect cleanly without transient unavailable error popups.',
        ],
      },
    ],
    rawNotes:
      '3+ Video lanes (V3/V2/V1, expandable to V8) & 3+ Audio lanes (A1/A2/A3, expandable to A8) by default with simultaneous 3-video live preview, complete end-to-end FFmpeg export for timeline FX (V1/V2/V3/All Gaussian Blurs with rect & ellipse masks, V2/V3 multi-video overlays, V1 free move/resize, and 3-Way Color Wheels) from both Video Editor and Unified Export Studio, plus Firestore long-polling reliability fix (647 passing unit tests).',
  },
  {
    version: '2.3.1',
    date: '2026-12-12',
    title: 'TRGVC Studio v2.3.1 — Seamless In-Place Updates, Premiere-Style Gaussian Blur, Free Video Move/Resize, Multi-Track Audio Mix & DistroKid Auto Audio Tune',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          'Seamless In-Place Windows Updates (No Reinstall, Keep Login Profile & Icon): 1-click Update & Restart installs silently in place (/S --updated --force-run) with automatic UAC elevation fallback and optional Full Installer Wizard, preserves Firebase Auth login & studio preferences across app exits and restarts (stable localhost port 3000 retry + NSIS pre-upgrade profile backup/restore), and keeps Desktop and Taskbar icons right where you placed them.',
          'Premiere-Style Gaussian Blur (FX · Gauss) & Dual-Video Layer Targeting: Dedicated FX · Gauss timeline lane supporting Full Video Length or Portion on Timeline (move, trim, Razor/Ctrl+K split, duplicate, delete), multi-video layer targeting (V1 Main, V2 Overlay, or All Layers) with live dual-video V1 + V2 playback, Blurriness (0–100 px), Horizontal/Vertical dimensions, Full Frame or draggable Box/Ellipse masks with feather & invert, and frame-accurate FFmpeg gblur export.',
          'Interactive Free Move & Resize on Program Monitor: Drag and resize V1 Main clips, V2/V3/P1 Overlays (Free Transform), and Gaussian Blur Masks directly on the Program Monitor with 8 unclipped corner/edge handles, Shift proportional lock, center-snap alignment guides, and floating HUD with Reset.',
          'Video Editor Free Multi-Track Audio Editing & Export Mix Modes: Freely cut, slice/split (C / Ctrl+K), trim, move, and layer added audio tracks on A2/A3+, and export with Original + Added Audio, Added Audio Only, or Original Video Audio Only via FFmpeg multi-track audio mixing.',
          'Audio Studio 1-Click Auto Audio Tune (DistroKid / Streaming Master): Fine-tunes single tracks or every song in an album with one click for Apple Music, Spotify, and YouTube Music distribution (-14 LUFS, -1.0 dBTP true-peak safety, and balanced tonal polish).',
        ],
      },
      {
        heading: 'Fixed',
        items: [
          'Fixed Audio Studio Input Spectrum Visualizer not animating during live track playback.',
          'Fixed Video Editor exports dropping added A2/A3+ audio tracks; exports now mix original video audio and added timeline audio cleanly with exact trim and offset timing.',
          'Fixed Windows in-app updates logging users out or resetting desktop icons by preserving IndexedDB/LocalStorage auth tokens on exit and guarding NSIS upgrade uninstall hooks.',
        ],
      },
    ],
    rawNotes:
      'Seamless in-place Windows updates preserving login profile and desktop/taskbar icons, Premiere-style Gaussian Blur (FX · Gauss lane, multi-video layer targeting, draggable masks, FFmpeg gblur export), interactive free on-monitor video move/resize + dual-video playback, free multi-track audio slicing/trimming + Original + Added Audio export mix, Audio Studio 1-click DistroKid Auto Audio Tune, and live Input Spectrum Visualizer fix (642 passing unit tests).',
  },
  {
    version: '2.3.0',
    date: '2026-12-11',
    title: 'TRGVC Studio v2.3.0 — Album Creator & Deep Metadata Scrubber, Broadcast NLE, Cross-Suite Upgrades & 2,200+ Tools',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          'Broadcast Pro NLE Workstation Suite: Docked Source Monitor with 3-Point Insert (,) / Overwrite (.) editing, full 8-Tool Vertical NLE Rail (V Select, A Track Forward, B Ripple, R Rate Stretch, C Razor, Y Slip, H Hand, T Type), Video Editor Keyboard Shortcuts Guide, and Sequence Settings & 6 Workspace Layout Presets (Editing, Assembly, Effects, Color, Audio, Captions, 24–60 fps, SMPTE/Frames/Seconds, Rule of Thirds/Safe Area/Crosshair Guides, and Original | Graded A/B Split Compare).',
          'Smart Cut & 1-Click Auto-Montage Assistant (Editing -> Smart Cut & Auto): Auto-split on Beat-Sync BPM grids (90–140 BPM) or highlight intervals (2s–6s) with automatic audio crossfades, 4 one-click Auto-Montage Styles (Social Fast Cut, Cinema Trailer, Music Beat Sync, Smooth Documentary), and Quick Sequence Polish.',
          'Interactive 3-Way Color Wheels (Shadows, Midtones, Highlights + Auto Match) and dedicated RGB Tone Curves & Secondary Color Finish (Color -> RGB Curves: Master RGB / R / G / B live SVG curve graph, 4 Curve Presets, Skin Warmth, Shadow Tint, Clarity).',
          'Broadcast Audio Track Mixer Console (vertical A1/A2/A3+ and Master Bus dB faders, Mute, Solo) plus dedicated Essential Sound quick-mix tab (Dialogue, Music Bed, SFX Impact, Ambience profiles, Auto-Ducking slider, and -14 / -16 / -23 LUFS target loudness).',
          'Essential Graphics Broadcast Templates (8 categorized 1-click lower thirds, headlines, hooks, slates, and credits in Graphics) plus Cinema Frame & Guides (live 2.39:1 / 2.35:1 / 1.85:1 / 4:3 Letterbox Matte bars, Rule of Thirds / Golden Ratio / 9:16 Reels Safe guides, and Channel Bug Watermark) and Captions & Subtitles Studio (.SRT / .VTT + 4 live burn-in styles).',
          'Speed Ramp & Optical Motion Curves (Editing -> Speed Ramp: live SVG velocity curve, 6 presets including Hero Slow-Mo, Flash Whip-In, Jump Ramp Out, Pulse Beat, and Hyperlapse, Optical Flow interpolation, Reverse Clip, and Pitch-Lock).',
          'Warp Stabilizer, Horizon Leveler, Lens De-Fish & 1-Click Auto-Reframe (Effects -> Stabilize: Smooth Motion / Lock Tripod stabilization with auto edge-fill scaling, live -15°..+15° Horizon Tilt, wide-angle Lens De-Fish profiles, and 5 instant social/cinema Auto-Reframe aspects) plus Studio Voice Cleanup DSP & Broadcast Loudness Radar (Audio -> Voice & Clean: 80/120 Hz High-Pass, De-Noise, De-Esser, Vocal Clarity Exciter, and Integrated LUFS / True Peak / Dynamic Range meter) and interactive draggable Original | Graded A/B split wipe.',
          'Audio Studio Album Creator & Deep Metadata / AI-History Scrubber (dedicated Album Creator tab to import every song of an album, inspect all embedded container & stream tags, flag and completely wipe 100% of existing metadata, chapters, encoder strings, cover EXIF, and AI generation history via bitexact FFmpeg scrubbing, edit album-wide and per-track tags with a transparent Before -> After diff, audition songs inline, auto-generate sequential ISRCs, and export the clean full album as a ZIP bundle or individual files with .m3u8, .cue, and catalog CSV).',
          'Audio Studio Genre Mastering & Streaming Loudness Preview (Genre & Targets tab with 8 one-click mastering chains from Pop Radio and Hip-Hop Sub Punch to Podcast Broadcast and Lo-Fi Tape, live streaming & club LUFS gain preview, header Master ON / Dry Bypass toggle, and 1-click Load Demo Track).',
          'Cross-Suite Upgrades Across Every Studio Section: Audio Mastering Headroom & Loudness Advisor with 1-click safe ceiling fix, Album Creator Batch Title Tools (Smart Title Case, Split Artist - Title, Find & Replace), Video Editor Auto-Chapter Markers (15s/30s) & Timestamp Copy, Photo Darkroom 8 Color Harmony Split-Tone Recipes & 1-Click Delivery Dimensions (3000x3000 Album Cover to A4 300 DPI), Unified Export Studio Live Delivery Spec Compliance Bar with 1-click Apply Spec, AI Creative Lab Studio Style Enhancers across Music/Image/Video, and Start Hub direct Create Clean Album launch.',
          'Photo Darkroom Smart Finish & Start Hub Quick Workflows (1-Click Auto Tone & Exposure Balance, Quick Frame Aspect strip, 8 categorized Smart Look Recipes, 1-click Load Sample Photo on empty canvas, and Quick Start Workflows including Create Clean Album on the Start Workspace).',
          'Docked 8-Color Markers Manager (search, color filter, inline rename, click-to-jump, and 1-click Copy YouTube Chapters) and Clickable Edit History Panel (labeled timeline snapshots with 1-click rollback to any prior edit state).',
          'Copy / Paste Clip Attributes (selective Speed, Gain & Fades, Transitions, and VFX Stack to selected clip or all timeline clips), Slip Content (±0.1s / ±0.5s with locked sequence duration), Rate Stretch target durations (3s/5s/8s/12s), Speed Ramp presets, and Time Interpolation (Frame Sampling, Frame Blending, Optical Flow).',
          '+1,000 new executable Video Editing features (Apex 1,000, #1201–#2200) across 20 categories (50 tools each: Magnetic Easy Cut, Audio Crossfades, Audio DSP & EQ, World Cinema LUTs, Camera Log & Tech, Optical VFX Stacks, Transition Choreography, Keyframe Motion FX, Chroma Key Studio, Frame Masks & Blends, Speed & Time Remap, Smart Framing, Broadcast Titles, Social Hooks, B-Roll Staging, Multi-Track Layouts, Beat Grids & Chapters, Creator Viral Packs, Cinema Finishing Packs, and Delivery Specs) expanding the Video Editor to 2,200+ tools via a direct Tools (2.2K) header tab.',
          'Rebuilt high-visibility Multi-Track NLE Timeline with cursor-anchored scroll-wheel zooming (50%–800%), interactive Sequence Overview Minimap, Track Density presets (Compact / Normal / Tall), live Razor & Snap guides, and Clip Color Label tags.',
          'Easy Cut & Magnetic Ripple auto-attach: press Q (Cut Left) to trim and magnetically attach flush to the previous clip, W (Cut Right) to pull following clips flush, Extract I/O, Hold freeze-frame insertion, Close Gaps, and magnetic ripple delete across overlay and audio tracks.',
          'Dedicated per-cut Audio Crossfade between any two adjacent videos (Constant Power +0 dB, Constant Gain Linear, Exponential Smooth, or None) on both hard video cuts and transitions, directly editable on Track A1 cut seams and exported frame-accurately in FFmpeg with zero A/V sync drift.',
          'Real decoded audio waveforms on Track A1 with draggable Fade-In/Fade-Out corner handles, diagonal ramp overlays, and per-clip dB gain & mute controls wired into live playback.',
          'Live 4-mode Broadcast Video Scopes (RGB Parade, Luma Waveform, Vectorscope, Histogram) in Color Grading plus Multi-Keyframe Motion diamond strip with Linear, Ease In-Out, Ease Out, and Bezier curves.',
          'Unified Export Batch Render Queue (+ Queue and 1-click + Social Bundle for 16:9, 9:16, and 1:1) with sequential multi-job rendering and per-item downloads.',
          'Resumable .trgvc video project save/open with an automatic offline Media Relinker modal and a persisted Auto-Proxy toggle in the Project Media Bin for 4K/HEVC/ProRes imports.',
          'Dual-Deck Broadcast Video Switcher (Deck A / Deck B) with Constant-Power equal-power audio crossfades, lossless 48kHz PCM FFmpeg transition seams, and soft peak limiting.',
          'Automated CI lint & unit test gates, npm/Electron caching, and verified SHA256SUMS.txt checksums published alongside Windows setup.exe.',
        ],
      },
      {
        heading: 'Optimized',
        items: [
          'Unified Export Studio: Added 8 one-click Smart Video Delivery Presets (YT 4K60, YT 1080p, Reels 9:16, Square 1:1, HEVC 4K, Discord 10M, ProRes 422, WebM VP9) across Video Export and Visualizer Video.',
          'Preflight Export Advisor & 1-Click Auto-Optimize: Analyzes GPU readiness, Aggressive Memory Guard throttling, bitrate sweet-spot efficiency, and source upscaling overhead before render.',
          'Target File Size Cap Solver (10 MB / 25 MB / 50 MB / 100 MB) with 1-click Apply Cap across Video Export and Visualizer Export.',
          'Custom editable Output Filenames (auto-sanitized) across all 4 Export Studio destinations, plus a Compact Top 6 / All 12 Formats toggle for Video Export.',
          'Still / Cover Export upgraded with 5 one-click Still Delivery Presets (YT Thumb, 4K PNG, Cover 1:1, Story 9:16, WebP Fast), editable filenames, and 1-click Copy PNG to Clipboard.',
          'Memoized format timing estimates across Export Studio panels to eliminate redundant per-render recalculations.',
        ],
      },
      {
        heading: 'Changed',
        items: [
          'Docked Video Editor now stays alive across tab switches and automatically syncs the active multi-track sequence straight into Unified Export Studio.',
          'Updated default GitHub repository and built-in Releases auto-updater source to stbtamas/trgvc-studio with Node.js 24-native CI actions.',
          'Completed 100% independent TRGVC Studio naming across every UI bar, inspector tab, StudioToolRail, README.md, index.html, and changelog.',
          'Synchronized README.md (5-studio tutorials and /api/album-batch/probe & /api/album-batch/export docs), CHANGELOG.md, in-app Changelog Center, and the in-app Overview & Quick-Start Guide, backed by 625 passing unit tests.',
        ],
      },
      {
        heading: 'Fixed',
        items: [
          'Fixed exported multi-clip videos showing full length while only playing half by replacing hard-cut xfades with frame-exact concat, using closed-GOP packet-accurate segment durations, aligning AVTB timebases, and adding automatic post-export ffprobe A/V integrity verification.',
          'Fixed FFmpeg 7/8 video export failures ("Unrecognized option vsync") by automatically selecting -fps_mode cfr on modern FFmpeg 5.1–8+ builds and -vsync cfr on legacy FFmpeg 4.x.',
          'Fixed Windows GitHub Actions unit test failures by running lint and unit tests before version stamping and making FFmpeg/version test checks cross-platform.',
          'Fixed GitHub Actions setup-node failure when package-lock.json is not committed by caching npm and Electron via lockfile-safe actions/cache@v6 keyed on package.json.',
          'Fixed harsh audio chops, premature Clip 1 cutoffs, and double deck reloads when playing through Wave and other cut transitions.',
          'Eliminated AAC encoder priming silence glitches on multi-clip transition exports by switching intermediate segment audio to zero-delay PCM.',
          'Prevented Video Editor timeline resets when switching to Export, Photo, or Audio tabs.',
        ],
      },
    ],
    rawNotes:
      'Added full Album Creator & Deep AI-Metadata Scrubber (bitexact FFmpeg tag/EXIF/chapter wipe, Before->After diff, Batch Title Tools, sequential ISO 3901 ISRCs, ZIP/M3U8/CUE/CSV export) and Genre Mastering + Mastering Headroom Advisor, Cross-Suite Upgrades (Video Auto-Chapter Markers & Timestamp Copy, Photo Darkroom 8 Color Harmony Split-Tone Recipes & 1-Click Delivery Dimensions, Unified Export Delivery Spec Compliance Bar, AI Lab Studio Style Enhancers, Start Hub Create Clean Album launch), 2,200+ executable Video Editing tools, rebuilt scroll-zoom NLE timeline with Q/W magnetic Easy Cut & per-cut Audio Crossfade, Broadcast Scopes, 3-Way Color Wheels, RGB Curves, Warp Stabilizer, Captions, Export Render Queue, resumable .trgvc projects, synchronized README/CHANGELOG/in-app guides, and 625 passing unit tests.',
  },
  {
    version: '2.2.0',
    date: '2026-12-05',
    title: 'TRGVC Studio v2.2.0 — Pro Workstation & Unified Export',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          'TRGVC Pro Workstation redesign with neutral dark charcoal panels, Studio Blue accents, custom geometric module icons, and Quick Aspect Presets (Horizontal 16:9, Vertical 9:16, Square 1:1).',
          'Broadcast J / K / L shuttle transport (-8x to +8x), single/10-frame stepping, Global FX Bypass (fx / Shift+E), Program Monitor Zoom (Fit / 50% / 100% / 150% / 200%), and 1-click Export Frame camera grab into Photo Studio.',
          '12 new stackable Optical & Lens Video VFX presets (36 total) plus live Effect Controls sliders (FX Mix Opacity, Gaussian Blur, Unsharp Detail, 35mm Film Grain, Anamorphic Vignette).',
          'Photo Filter Gallery with 8 pixel-rendered presets (Mosaic, Emboss, Solarize, Cross-Process, Light Leaks, Radial Zoom Blur, Motion Blur), non-destructive History Snapshots for A/B recall, and Rule of Thirds / Golden Ratio / Center Crosshair composition guides.',
          'One full-page Unified Export Studio (Alt+5) combining Video, Visualizer, Audio Master, and Still / Cover exports with one-click Horizontal (16:9), Vertical (9:16), Square (1:1), and Portrait (4:5) orientation switches.',
          'Dedicated searchable Changelog & Software Updates Center with category filters (Added, Optimized, Changed, Fixed) and one-click Markdown copy.',
        ],
      },
      {
        heading: 'Optimized',
        items: [
          'Program Monitor playback resolution scaling (Full / 1/2 / 1/4) cutting compositor pixel fill by up to 75%-94% during heavy VFX scrubbing while keeping native full-resolution export.',
          'Photo Darkroom HQ / Fast preview proxy mode to keep heavy spatial filters responsive on high-resolution images.',
          'Instant segmented tab and orientation active-state response across Video Editor and Export Studio.',
        ],
      },
      {
        heading: 'Fixed',
        items: [
          'Video VFX presets now stack cleanly as Sequence Defaults even before importing clips and automatically carry over onto newly imported media.',
          'Orientation switcher active states now synchronize instantaneously with target resolution readouts across all export tabs.',
          'Dual-deck Constant-Power transition audio crossfading in live timeline preview and lossless PCM FFmpeg export with quarter-sine acrossfade and peak limiting.',
        ],
      },
    ],
    rawNotes:
      'TRGVC Pro Workstation redesign, J-K-L broadcast shuttle, playback resolution optimization, 36 stackable Optical Video VFX, Photo Filter Gallery & History Snapshots, one unified Export Studio with Horizontal & Vertical options, and searchable Changelog Center.',
  },
  {
    version: '2.1.0',
    date: '2026-12-02',
    title: 'TRGVC Studio v2.1.0',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          'Zero-config built-in GitHub auto-updater with automatic version numbering on every update, interactive Update Available prompt dialog, and full per-version changelogs.',
          'AI Image Upscaling with 16:9 & 9:16 presets (720p, 1080p, 1440p, 2160p) plus free custom pixel sizing and aspect-ratio lock.',
          'Clean Start Page launcher separating Video Studio (NLE + Song & Visualizer), Audio Studio (with full Official Release Metadata), Photo Studio, and AI Creative Lab.',
        ],
      },
      {
        heading: 'Fixed',
        items: [
          'Sustained 4K 60fps Max GPU export utilization by capping concurrent 4K NVENC pipes, adding multi-chunk warm-up recovery, and stepping down parallel GPU workers cleanly instead of collapsing to single-threaded main-thread rendering.',
          'Automatic session data cleanup when closing or uninstalling the desktop app.',
        ],
      },
    ],
    rawNotes:
      'Zero-config built-in auto-updater with automatic versioning & changelogs, 4K 60fps sustained GPU export fixes, AI image upscaling & custom resizing, and separated studio launcher.',
  },
  {
    version: '2.0.0',
    date: '2026-11-30',
    title: 'TRGVC Studio v2.0.0',
    source: 'local',
    sections: [
      {
        heading: 'Changed',
        items: [
          'Full rebrand to TRGVC Studio with native Windows desktop Electron shell, NSIS setup.exe installer, and unified creative studios.',
          'Video NLE transition duration slider (0.15s-4.00s), multi-select marquee batch deletion, and smarter adjacent lyric cue merging.',
        ],
      },
    ],
    rawNotes:
      'Full rebrand to TRGVC Studio with native Windows desktop Electron shell, NSIS setup.exe installer, and video/lyrics upgrades.',
  },
  {
    version: '1.4.0',
    date: '2026-11-18',
    title: 'TRGVC Studio v1.4.0',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          'Portable Project JSON export & import preserving full studio configuration, timed lyric cues, saved presets, and track metadata.',
          'PWA offline support with Workbox precaching and Windows desktop update endpoints.',
        ],
      },
    ],
    rawNotes: 'Portable Project JSON import/export and automatic desktop & PWA updates.',
  },
  {
    version: '1.3.0',
    date: '2026-11-18',
    title: 'TRGVC Studio v1.3.0',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          'GPU-aware export progress bar and adaptive estimated time remaining (ETA) countdown across rendering and MP4 muxing.',
        ],
      },
    ],
    rawNotes: 'GPU-aware export progress bar and real-time ETA countdown.',
  },
  {
    version: '1.1.0',
    date: '2026-11-17',
    title: 'TRGVC Studio v1.1.0',
    source: 'local',
    sections: [
      {
        heading: 'Added',
        items: [
          'Hardware GPU video export pipeline using WebCodecs + server NVENC/AMF/QSV/VideoToolbox encoders up to 4K 60fps.',
          'Snap-to-Beat visual guide overlay, free stage drag repositioning, and standalone Windows installer kit.',
        ],
      },
    ],
    rawNotes: 'Hardware GPU export pipeline, Snap-to-Beat guide, and Windows installer.',
  },
];


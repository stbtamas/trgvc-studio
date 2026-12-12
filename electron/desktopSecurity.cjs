'use strict';

const path = require('node:path');

const ALLOWED_AUTH_HOSTS = new Set([
  'google.com',
  'accounts.google.com',
  'accounts.youtube.com',
  'apis.google.com',
  'consent.google.com',
  'myaccount.google.com',
  'gds.google.com',
  'ogs.google.com',
  'www.google.com',
  'ssl.gstatic.com',
  'www.gstatic.com',
  'securetoken.googleapis.com',
  'identitytoolkit.googleapis.com',
]);

const ALLOWED_AUTH_SUFFIXES = [
  '.google.com',
  '.youtube.com',
  '.gstatic.com',
  '.googleapis.com',
  '.firebaseapp.com',
  '.web.app',
  '.googleusercontent.com',
  '.recaptcha.net',
];

// Matches legitimate regional Google sign-in domains (e.g. accounts.google.hu, accounts.google.co.uk, google.de)
const REGIONAL_GOOGLE_HOST_RE = /^(?:[a-z0-9-]+\.)*google\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/i;

const ALLOWED_GITHUB_UPDATE_HOSTS = new Set([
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

const ALLOWED_WINDOW_ACTIONS = new Set([
  'minimize',
  'maximize',
  'close',
  'toggle-fullscreen',
  'reload',
  'focus',
]);

const ALLOWED_APP_FOLDERS = new Set(['install', 'logs']);

/**
 * Validates that a frame URL belongs strictly to the local embedded studio server origin.
 */
function isAllowedAppOrigin(rawUrl, expectedPort) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  if (!Number.isInteger(expectedPort) || expectedPort <= 0 || expectedPort > 65535) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'localhost' && host !== '127.0.0.1') return false;
    const port = parsed.port ? Number(parsed.port) : 80;
    return port === expectedPort;
  } catch {
    return false;
  }
}

/**
 * Validates whether a popup URL is an allowed Firebase / Google OAuth sign-in popup.
 */
function isAllowedAuthPopupUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_AUTH_HOSTS.has(host)) return true;
    if (REGIONAL_GOOGLE_HOST_RE.test(host)) return true;
    return ALLOWED_AUTH_SUFFIXES.some(
      (suffix) => host.endsWith(suffix) && host.length > suffix.length
    );
  } catch {
    return false;
  }
}

/**
 * Firebase signInWithPopup opens an initial `about:blank` (or empty) window synchronously
 * before navigating it to `https://<project>.firebaseapp.com/__/auth/handler`.
 * Pair this check with a `will-navigate` guard on the child window restricting subsequent
 * navigations strictly to `isAllowedAuthPopupUrl` or `isAllowedAppOrigin`.
 */
function isAllowedAuthPopupInitialUrl(rawUrl) {
  if (rawUrl === '' || rawUrl === 'about:blank') return true;
  return isAllowedAuthPopupUrl(rawUrl);
}

/**
 * Strips the Electron token from Chromium's User-Agent so Google OAuth popups
 * do not reject sign-in with HTTP 403 `disallowed_useragent`.
 */
function sanitizeElectronUserAgentForGoogleAuth(rawUa) {
  const ua = typeof rawUa === 'string' ? rawUa : '';
  return ua
    .replace(/\sElectron\/[^\s]+/gi, '')
    .replace(/\strgvc-studio\/[^\s]+/gi, '')
    .replace(/\svexora-studio\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Removes Electron / custom app tokens from Chromium Client Hints headers
 * (`Sec-CH-UA`, `Sec-CH-UA-Full-Version-List`) so Google OAuth does not reject
 * desktop sign-in with HTTP 403 `disallowed_useragent`.
 */
function sanitizeSecChUaForGoogleAuth(rawHeader, chromeVersion = '136') {
  const versionMatch = String(chromeVersion || '136').match(/^\d+/);
  const major = versionMatch ? versionMatch[0] : '136';
  const fallback = `"Chromium";v="${major}", "Google Chrome";v="${major}", "Not.A/Brand";v="99"`;
  if (typeof rawHeader !== 'string' || !rawHeader.trim()) {
    return fallback;
  }
  const filtered = rawHeader
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !/electron|trgvc|vexora/i.test(part));
  if (filtered.length === 0) {
    return fallback;
  }
  const hasChrome = filtered.some((part) => /"Google Chrome"/i.test(part));
  if (!hasChrome) {
    filtered.push(`"Google Chrome";v="${major}"`);
  }
  return filtered.join(', ');
}

function isAllowedTitleBarTheme(theme) {
  return theme === 'dark' || theme === 'light';
}

/**
 * Validates whether an update download or API URL belongs strictly to HTTPS GitHub hosts
 * (including GitHub Release CDN redirects under *.githubusercontent.com).
 */
function isAllowedGithubUpdateUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_GITHUB_UPDATE_HOSTS.has(host)) return true;
    return host.endsWith('.githubusercontent.com') && host.length > '.githubusercontent.com'.length;
  } catch {
    return false;
  }
}

/**
 * Returns true only when an Authorization header (GITHUB_TOKEN) should be attached.
 * Never send GitHub Bearer tokens to redirected CDN/object-storage hosts (*.githubusercontent.com),
 * which causes both credential exposure and Azure/S3 HTTP 400/403 rejections.
 */
function shouldSendGithubAuthHeader(rawUrl) {
  if (!isAllowedGithubUpdateUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    return GITHUB_API_AUTH_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Validates external URLs opened via shell.openExternal (strictly HTTPS only).
 */
function isSafeExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Allows shell.openExternal to open ONLY the local loopback desktop Google OAuth
 * handoff URL in the user's real system browser (Chrome / Edge / Firefox).
 */
function isAllowedLocalDesktopAuthUrl(rawUrl, expectedPort) {
  if (typeof rawUrl !== 'string' || !rawUrl) return false;
  if (!Number.isInteger(expectedPort) || expectedPort <= 0 || expectedPort > 65535) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'localhost' && host !== '127.0.0.1') return false;
    const port = parsed.port ? Number(parsed.port) : 80;
    if (port !== expectedPort) return false;
    if (parsed.pathname !== '/') return false;
    if (parsed.searchParams.get('desktopGoogleAuth') !== '1') return false;
    const state = parsed.searchParams.get('state') || '';
    return /^[a-f0-9]{32,128}$/i.test(state);
  } catch {
    return false;
  }
}

/**
 * Strips directory components, control chars, and invalid Windows filename chars.
 */
function sanitizeSaveFilename(rawName, fallbackName = 'trgvc-export.bin') {
  const fallback = String(fallbackName || 'trgvc-export.bin');
  if (typeof rawName !== 'string' || !rawName.trim()) return fallback;
  const base = path.basename(rawName.replace(/\\/g, '/'));
  const cleaned = base
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 180);
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback;
  return cleaned;
}

/**
 * Resolves an allowlisted desktop app folder and enforces path confinement within installDir.
 */
function resolveAllowedAppFolder(folderKey, installDir) {
  if (!ALLOWED_APP_FOLDERS.has(folderKey)) return null;
  if (typeof installDir !== 'string' || !installDir.trim()) return null;
  const base = path.resolve(installDir);
  if (folderKey === 'install') return base;
  const target = path.resolve(base, 'logs');
  if (target !== base && !target.startsWith(base + path.sep)) {
    return null;
  }
  return target;
}

function isAllowedWindowAction(action) {
  return typeof action === 'string' && ALLOWED_WINDOW_ACTIONS.has(action);
}

/**
 * Builds NSIS command-line arguments for a silent in-place Windows update that:
 * - Skips the full reinstall wizard (`/S`)
 * - Signals an in-place upgrade (`--updated`) so shortcuts, pinned icons, and AppData stay intact
 * - Automatically relaunches TRGVC Studio when finished (`--force-run`)
 * - Targets the existing installation folder (`/D=<installDir>`, must be last & unquoted per NSIS)
 */
function buildSilentInPlaceNsisArgs(installDir) {
  const args = ['/S', '--updated', '--force-run'];
  if (typeof installDir === 'string') {
    const cleaned = installDir.replace(/[\r\n\x00]/g, '').trim().replace(/[\\/]+$/, '');
    if (cleaned && /^[a-zA-Z]:[\\/]/.test(cleaned) && !cleaned.includes('"')) {
      args.push(`/D=${cleaned}`);
    }
  }
  return args;
}

/**
 * Returns ONLY volatile Chromium cache storages safe to clear on app exit.
 * Intentionally excludes `localstorage`, `indexdb` (Firebase Auth login tokens),
 * `cookies`, and `serviceworkers` so users never get signed out across restarts or updates.
 */
function getPreservedDesktopQuitStorages() {
  return ['cachestorage', 'shadercache'];
}

module.exports = {
  isAllowedAppOrigin,
  isAllowedAuthPopupUrl,
  isAllowedAuthPopupInitialUrl,
  sanitizeElectronUserAgentForGoogleAuth,
  sanitizeSecChUaForGoogleAuth,
  isAllowedTitleBarTheme,
  isAllowedGithubUpdateUrl,
  shouldSendGithubAuthHeader,
  isSafeExternalUrl,
  isAllowedLocalDesktopAuthUrl,
  sanitizeSaveFilename,
  resolveAllowedAppFolder,
  isAllowedWindowAction,
  buildSilentInPlaceNsisArgs,
  getPreservedDesktopQuitStorages,
};

/**
 * Pure, framework-free helpers and ephemeral session store for RFC 8252
 * System-Browser Loopback Google OAuth handoff in the Electron desktop app.
 *
 * Google blocks embedded WebViews / Electron BrowserWindows with
 * "This browser or app may not be secure". Instead, desktop mode opens the
 * user's real default browser (Chrome, Edge, Firefox) on the local studio
 * loopback origin, completes Firebase Google sign-in there, and hands the
 * one-time OAuth credential back to the desktop app via a CSRF-protected
 * state token.
 */

export const DESKTOP_GOOGLE_AUTH_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const MAX_PENDING_DESKTOP_AUTH_SESSIONS = 40;

const STATE_TOKEN_REGEX = /^[a-f0-9]{32,128}$/i;

export type DesktopGoogleAuthPollResult =
  | { status: 'pending' }
  | { status: 'completed'; idToken: string | null; accessToken: string | null }
  | { status: 'error'; error: string }
  | { status: 'expired' };

interface PendingSessionEntry {
  state: string;
  createdAtMs: number;
  expiresAtMs: number;
  status: 'pending' | 'completed' | 'error';
  idToken: string | null;
  accessToken: string | null;
  error: string | null;
}

export function isValidDesktopAuthState(state: unknown): state is string {
  return typeof state === 'string' && STATE_TOKEN_REGEX.test(state.trim());
}

/**
 * Builds the strictly loopback-scoped handoff URL opened in the user's real browser.
 */
export function buildDesktopGoogleAuthUrl(port: number, state: string): string {
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('Invalid local studio port for desktop Google sign-in.');
  }
  const cleanState = typeof state === 'string' ? state.trim() : '';
  if (!isValidDesktopAuthState(cleanState)) {
    throw new Error('Invalid state token for desktop Google sign-in.');
  }
  return `http://localhost:${port}/?desktopGoogleAuth=1&state=${encodeURIComponent(cleanState)}`;
}

/**
 * Validates that a local handoff URL matches the active local loopback server and
 * contains only the desktop Google sign-in handoff query parameters.
 */
export function isAllowedDesktopGoogleAuthUrl(rawUrl: string, expectedPort: number): boolean {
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
    const state = parsed.searchParams.get('state');
    return isValidDesktopAuthState(state);
  } catch {
    return false;
  }
}

export interface DesktopGoogleAuthStore {
  createSession: (state: string, nowMs?: number) => { expiresAtMs: number };
  completeSession: (
    state: string,
    payload: { idToken?: string | null; accessToken?: string | null; error?: string | null },
    nowMs?: number
  ) => { ok: boolean; reason?: 'invalid_state' | 'expired' | 'missing_credential' };
  pollSession: (state: string, nowMs?: number) => DesktopGoogleAuthPollResult;
  cancelSession: (state: string) => void;
  size: () => number;
}

/**
 * Creates a bounded, single-read ephemeral in-memory store for pending desktop
 * Google sign-in handoffs. Tokens are deleted immediately upon first poll read
 * or upon TTL expiration.
 */
export function createDesktopGoogleAuthStore(
  ttlMs = DESKTOP_GOOGLE_AUTH_TTL_MS,
  maxSessions = MAX_PENDING_DESKTOP_AUTH_SESSIONS
): DesktopGoogleAuthStore {
  const sessions = new Map<string, PendingSessionEntry>();

  const pruneExpired = (nowMs: number) => {
    for (const [key, entry] of sessions.entries()) {
      if (nowMs >= entry.expiresAtMs) {
        sessions.delete(key);
      }
    }
  };

  return {
    createSession(rawState: string, nowMs = Date.now()) {
      const state = rawState.trim();
      if (!isValidDesktopAuthState(state)) {
        throw new Error('Invalid desktop auth state token.');
      }
      pruneExpired(nowMs);
      while (sessions.size >= maxSessions) {
        const oldestKey = sessions.keys().next().value;
        if (oldestKey === undefined) break;
        sessions.delete(oldestKey);
      }
      const expiresAtMs = nowMs + ttlMs;
      sessions.set(state, {
        state,
        createdAtMs: nowMs,
        expiresAtMs,
        status: 'pending',
        idToken: null,
        accessToken: null,
        error: null,
      });
      return { expiresAtMs };
    },

    completeSession(rawState, payload, nowMs = Date.now()) {
      const state = typeof rawState === 'string' ? rawState.trim() : '';
      if (!isValidDesktopAuthState(state)) {
        return { ok: false, reason: 'invalid_state' };
      }
      pruneExpired(nowMs);
      const entry = sessions.get(state);
      if (!entry || nowMs >= entry.expiresAtMs) {
        sessions.delete(state);
        return { ok: false, reason: 'expired' };
      }

      const cleanError =
        typeof payload.error === 'string' && payload.error.trim()
          ? payload.error.trim().slice(0, 400)
          : null;
      if (cleanError) {
        entry.status = 'error';
        entry.error = cleanError;
        entry.idToken = null;
        entry.accessToken = null;
        return { ok: true };
      }

      const idToken =
        typeof payload.idToken === 'string' && payload.idToken.trim().length > 0
          ? payload.idToken.trim().slice(0, 16384)
          : null;
      const accessToken =
        typeof payload.accessToken === 'string' && payload.accessToken.trim().length > 0
          ? payload.accessToken.trim().slice(0, 16384)
          : null;

      if (!idToken && !accessToken) {
        return { ok: false, reason: 'missing_credential' };
      }

      entry.status = 'completed';
      entry.idToken = idToken;
      entry.accessToken = accessToken;
      entry.error = null;
      return { ok: true };
    },

    pollSession(rawState: string, nowMs = Date.now()): DesktopGoogleAuthPollResult {
      const state = typeof rawState === 'string' ? rawState.trim() : '';
      if (!isValidDesktopAuthState(state)) {
        return { status: 'expired' };
      }
      pruneExpired(nowMs);
      const entry = sessions.get(state);
      if (!entry || nowMs >= entry.expiresAtMs) {
        sessions.delete(state);
        return { status: 'expired' };
      }
      if (entry.status === 'pending') {
        return { status: 'pending' };
      }
      // Single-use consume & delete so tokens never linger in memory
      sessions.delete(state);
      if (entry.status === 'error') {
        return { status: 'error', error: entry.error || 'Google sign-in failed in browser.' };
      }
      return {
        status: 'completed',
        idToken: entry.idToken,
        accessToken: entry.accessToken,
      };
    },

    cancelSession(rawState: string) {
      const state = typeof rawState === 'string' ? rawState.trim() : '';
      if (state) sessions.delete(state);
    },

    size() {
      return sessions.size;
    },
  };
}

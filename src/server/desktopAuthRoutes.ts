import crypto from 'crypto';
import type express from 'express';
import {
  buildDesktopGoogleAuthUrl,
  createDesktopGoogleAuthStore,
  DESKTOP_GOOGLE_AUTH_TTL_MS,
  isValidDesktopAuthState,
} from '../utils/desktopGoogleAuth';

export interface DesktopAuthRouteDeps {
  port: number;
  isLoopbackRequest: (req: express.Request) => boolean;
}

/**
 * Registers loopback-only API endpoints that allow the native Electron desktop
 * app to hand off Google Sign-In to the user's real default browser (Chrome,
 * Edge, Firefox) instead of an embedded Electron WebView blocked by Google.
 */
export function registerDesktopAuthRoutes(
  app: express.Express,
  deps: DesktopAuthRouteDeps
): void {
  const store = createDesktopGoogleAuthStore(DESKTOP_GOOGLE_AUTH_TTL_MS);

  const ensureLoopback = (req: express.Request, res: express.Response): boolean => {
    if (!deps.isLoopbackRequest(req)) {
      res.status(403).json({
        error: 'Desktop browser sign-in handoff is restricted to the local studio server.',
      });
      return false;
    }
    return true;
  };

  app.post('/api/auth/desktop-google/start', (req, res) => {
    if (!ensureLoopback(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    try {
      const state = crypto.randomBytes(24).toString('hex');
      const localPort =
        typeof req.socket.localPort === 'number' && req.socket.localPort > 0
          ? req.socket.localPort
          : deps.port;
      const { expiresAtMs } = store.createSession(state);
      const authUrl = buildDesktopGoogleAuthUrl(localPort, state);
      res.json({
        state,
        authUrl,
        expiresAtMs,
        expiresInMs: DESKTOP_GOOGLE_AUTH_TTL_MS,
      });
    } catch {
      res.status(500).json({ error: 'Unable to initialize desktop Google sign-in session.' });
    }
  });

  app.post('/api/auth/desktop-google/complete', (req, res) => {
    if (!ensureLoopback(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');

    const body = (req.body ?? {}) as Record<string, unknown>;
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    if (!isValidDesktopAuthState(state)) {
      res.status(400).json({ error: 'Invalid sign-in session state.' });
      return;
    }

    const idToken = typeof body.idToken === 'string' ? body.idToken : null;
    const accessToken = typeof body.accessToken === 'string' ? body.accessToken : null;
    const error = typeof body.error === 'string' ? body.error : null;

    const result = store.completeSession(state, { idToken, accessToken, error });
    if (!result.ok) {
      const status = result.reason === 'expired' ? 410 : 400;
      const message =
        result.reason === 'expired'
          ? 'This sign-in session has expired. Please start Google sign-in again from TRGVC Studio.'
          : 'Missing Google sign-in credentials.';
      res.status(status).json({ error: message });
      return;
    }

    res.json({ ok: true });
  });

  app.get('/api/auth/desktop-google/poll', (req, res) => {
    if (!ensureLoopback(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');

    const rawState = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    if (!isValidDesktopAuthState(rawState)) {
      res.status(400).json({ status: 'expired', error: 'Invalid sign-in state.' });
      return;
    }

    const result = store.pollSession(rawState);
    res.json(result);
  });

  app.post('/api/auth/desktop-google/cancel', (req, res) => {
    if (!ensureLoopback(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');

    const body = (req.body ?? {}) as Record<string, unknown>;
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    if (isValidDesktopAuthState(state)) {
      store.cancelSession(state);
    }
    res.json({ ok: true });
  });
}

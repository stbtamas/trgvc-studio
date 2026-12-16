import type express from 'express';
import fs from 'fs';
import path from 'path';
import {
  buildGeminiKeyDiagnosticInfo,
  describeGeminiKeySource,
  sanitizeGeminiApiKey,
  upsertDotEnvGeminiKeyContent,
  type GeminiKeyCandidate,
  type GeminiKeyResolution,
} from '../utils/geminiKeyResolver';

export interface RegisterSettingsRoutesDeps {
  userConfigDir: string;
  resolveActiveGeminiKey: () => GeminiKeyResolution;
  resolveActiveGeminiKeyCandidates: () => {
    candidates: GeminiKeyCandidate[];
    hadPlaceholderOnly: boolean;
  };
  canEditLocalGeminiKey: (req: express.Request) => boolean;
}

export function registerSettingsRoutes(
  app: express.Express,
  deps: RegisterSettingsRoutesDeps
): void {
  const {
    userConfigDir,
    resolveActiveGeminiKey,
    resolveActiveGeminiKeyCandidates,
    canEditLocalGeminiKey,
  } = deps;

  function buildGeminiKeyStatusPayload(req: express.Request) {
    const { candidates } = resolveActiveGeminiKeyCandidates();
    const primary = candidates[0] ?? null;
    const diag = primary ? buildGeminiKeyDiagnosticInfo(primary) : null;
    const canEdit = canEditLocalGeminiKey(req);
    const envFilePath = path.resolve(userConfigDir, '.env');
    const storagePathDisplay = canEdit
      ? process.platform === 'win32' || process.env.TRGVC_DESKTOP_RUNTIME === 'electron'
        ? envFilePath
        : path.join(path.basename(userConfigDir), '.env')
      : 'Environment Secrets';

    return {
      configured: Boolean(primary),
      maskedKey: diag ? diag.maskedKey : null,
      keyLength: diag ? diag.keyLength : 0,
      source: primary ? primary.source : 'none',
      sourceLabel: primary
        ? describeGeminiKeySource(primary.source, primary.resolvedFilePath)
        : 'not configured',
      formatHint: diag ? diag.formatHint ?? null : null,
      canEdit,
      storagePathDisplay,
    };
  }

  async function testGeminiApiKeyAgainstGoogle(candidateKey: string): Promise<{
    status: 'valid' | 'invalid' | 'offline' | 'unknown';
    message: string;
  }> {
    const clean = sanitizeGeminiApiKey(candidateKey);
    if (!clean) {
      return { status: 'invalid', message: 'API key is empty or contains invalid/masked characters.' };
    }
    if (
      clean.length >= 60 &&
      clean.length % 2 === 0 &&
      clean.slice(0, clean.length / 2) === clean.slice(clean.length / 2)
    ) {
      return {
        status: 'invalid',
        message: `Key appears pasted twice (${clean.length} chars). Clear the input and paste once.`,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const resp = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',
        {
          method: 'GET',
          headers: {
            'x-goog-api-key': clean,
            'User-Agent': 'TRGVC-Studio',
          },
          signal: controller.signal,
        }
      );
      if (resp.ok) {
        return {
          status: 'valid',
          message: `Verified OK with Google Gemini API (${clean.length} chars).`,
        };
      }
      const bodyText = await resp.text().catch(() => '');
      if (
        resp.status === 400 ||
        resp.status === 401 ||
        /API_KEY_INVALID|API key not valid/i.test(bodyText)
      ) {
        const prefixHint = !clean.startsWith('AIza')
          ? ` Keys from aistudio.google.com/apikey normally start with "AIza" (yours starts with "${clean.slice(0, 4)}").`
          : '';
        return {
          status: 'invalid',
          message: `Google rejected this key (API_KEY_INVALID, ${clean.length} chars).${prefixHint} Check aistudio.google.com/apikey for a valid unrestricted key.`,
        };
      }
      if (resp.status === 403 || /PERMISSION_DENIED/i.test(bodyText)) {
        return {
          status: 'invalid',
          message:
            'Google denied access (PERMISSION_DENIED). Ensure the Generative Language API is enabled and remove HTTP-referrer restrictions.',
        };
      }
      return {
        status: 'unknown',
        message: `Unexpected status ${resp.status} while testing key.`,
      };
    } catch {
      return {
        status: 'offline',
        message: 'Could not reach Google to test right now (offline/firewall); key can still be saved.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function writeUserConfigDotEnvKey(rawKey: string): Promise<string> {
    const baseDir = path.resolve(userConfigDir);
    await fs.promises.mkdir(baseDir, { recursive: true });
    const envTarget = path.resolve(baseDir, '.env');
    if (!envTarget.startsWith(baseDir + path.sep)) {
      throw new Error('Resolved .env path escaped user configuration directory.');
    }

    let existing = '';
    if (fs.existsSync(envTarget)) {
      existing = await fs.promises.readFile(envTarget, 'utf8');
    }

    const { content, sanitizedKey } = upsertDotEnvGeminiKeyContent(existing, rawKey);
    await fs.promises.writeFile(envTarget, content, { encoding: 'utf8', mode: 0o600 });

    // Keep .env.local in USER_CONFIG_DIR synchronized if it exists so it cannot shadow .env
    const envLocalTarget = path.resolve(baseDir, '.env.local');
    if (envLocalTarget.startsWith(baseDir + path.sep) && fs.existsSync(envLocalTarget)) {
      const existingLocal = await fs.promises.readFile(envLocalTarget, 'utf8');
      const updatedLocal = upsertDotEnvGeminiKeyContent(existingLocal, rawKey);
      await fs.promises.writeFile(envLocalTarget, updatedLocal.content, {
        encoding: 'utf8',
        mode: 0o600,
      });
    }

    return sanitizedKey;
  }

  app.get('/api/settings/gemini-key', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildGeminiKeyStatusPayload(req));
  });

  app.post('/api/settings/gemini-key/test', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!canEditLocalGeminiKey(req)) {
      res.status(403).json({
        error: 'Testing local API keys is restricted to the native desktop / localhost app.',
      });
      return;
    }
    const rawInput = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
    const candidate = rawInput.trim()
      ? sanitizeGeminiApiKey(rawInput)
      : resolveActiveGeminiKey().apiKey || '';
    if (!candidate) {
      res.status(400).json({
        status: 'invalid',
        message: 'Paste a valid Gemini API key above (or save one first) to test it.',
      });
      return;
    }
    const result = await testGeminiApiKeyAgainstGoogle(candidate);
    res.json(result);
  });

  app.post('/api/settings/gemini-key', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!canEditLocalGeminiKey(req)) {
      res.status(403).json({
        error: 'Saving API keys from the UI is only allowed in the local/native desktop app.',
      });
      return;
    }
    const rawInput = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
    const verify = req.body?.verify !== false;
    const sanitized = sanitizeGeminiApiKey(rawInput);
    if (!sanitized) {
      res.status(400).json({
        ok: false,
        error: 'Please paste a valid Gemini API key (placeholder or masked values are rejected).',
      });
      return;
    }

    let verifyMessage = 'Saved to your user AppData folder and active immediately.';
    if (verify) {
      const check = await testGeminiApiKeyAgainstGoogle(sanitized);
      if (check.status === 'invalid') {
        res.status(400).json({ ok: false, error: check.message });
        return;
      }
      verifyMessage = `${check.message} Saved and active immediately (no restart needed).`;
    }

    try {
      await writeUserConfigDotEnvKey(sanitized);
      res.json({
        ok: true,
        message: verifyMessage,
        status: buildGeminiKeyStatusPayload(req),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error:
          err instanceof Error
            ? `Failed to write user .env: ${err.message}`
            : 'Failed to save API key.',
      });
    }
  });

  app.delete('/api/settings/gemini-key', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!canEditLocalGeminiKey(req)) {
      res.status(403).json({
        error: 'Removing API keys from the UI is only allowed in the local/native desktop app.',
      });
      return;
    }
    try {
      await writeUserConfigDotEnvKey('');
      res.json({
        ok: true,
        message: 'Saved Gemini API key removed from your local user config.',
        status: buildGeminiKeyStatusPayload(req),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error:
          err instanceof Error
            ? `Failed to clear user .env: ${err.message}`
            : 'Failed to clear API key.',
      });
    }
  });
}

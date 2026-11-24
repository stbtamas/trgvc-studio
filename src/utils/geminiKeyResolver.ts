import fs from 'fs';
import path from 'path';

export interface GeminiKeyResolution {
  apiKey: string | null;
  source:
    | 'dotenv-local'
    | 'dotenv'
    | 'env-gemini'
    | 'env-google'
    | 'env-api'
    | 'none';
  resolvedFilePath: string | null;
  hadPlaceholderOnly: boolean;
}

export interface HostGeminiEnvSnapshot {
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  API_KEY?: string;
}

export interface TranscribedLyricCue {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
}

export interface ParsedTranscriptionResult {
  lyrics: TranscribedLyricCue[];
  detectedLanguage: string;
  isInstrumental: boolean;
}

export interface ClassifiedGeminiError {
  httpStatus: number;
  code:
    | 'MISSING_KEY'
    | 'INVALID_KEY'
    | 'PERMISSION_DENIED'
    | 'QUOTA_EXCEEDED'
    | 'MODEL_NOT_FOUND'
    | 'INVALID_CONFIG'
    | 'SERVICE_UNAVAILABLE'
    | 'UPSTREAM_ERROR';
  message: string;
  retryable: boolean;
  tryNextModel: boolean;
}

const PLACEHOLDER_KEYS = new Set([
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'YOUR_API_KEY',
  'GEMINI_API_KEY',
  'REPLACE_ME',
  'REPLACE_WITH_YOUR_KEY',
  'PUT_YOUR_KEY_HERE',
  'INSERT_API_KEY_HERE',
  'CHANGEME',
  'NONE',
  'NULL',
  'UNDEFINED',
]);

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

export const DEFAULT_TRANSCRIPTION_MODELS = [
  'gemini-3.5-transcribe',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

/**
 * Cleans a raw Gemini API key string from env vars, .env files, or pasted text.
 * Strips UTF-8 BOM, control chars, accidental `GEMINI_API_KEY=` prefixes, and surrounding quotes.
 * Returns an empty string for empty or known placeholder values.
 */
export function sanitizeGeminiApiKey(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  let clean = raw
    .replace(/^\uFEFF/, '')
    .replace(/[\r\n\x00-\x1F\x7F]/g, '')
    .trim();

  if (!clean) return '';

  // Handle pasted lines like `export GEMINI_API_KEY="AIza..."` or `GEMINI_API_KEY=AIza...`
  const prefixMatch = clean.match(
    /^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY|API_KEY)\s*=\s*(.+)$/i
  );
  if (prefixMatch) {
    clean = prefixMatch[1].trim();
  }

  // Strip balanced or unbalanced surrounding quotes repeatedly (handles double-wrapped quotes)
  while (
    clean.length >= 2 &&
    ((clean.startsWith('"') && clean.endsWith('"')) ||
      (clean.startsWith("'") && clean.endsWith("'")))
  ) {
    clean = clean.slice(1, -1).trim();
  }
  clean = clean.replace(/^["']+/, '').replace(/["']+$/, '').trim();
  clean = clean.replace(/\\"/g, '"').replace(/\\\\/g, '\\').trim();

  if (!clean) return '';

  const upper = clean.toUpperCase();
  if (PLACEHOLDER_KEYS.has(upper) || upper.startsWith('YOUR_') || upper.includes('REPLACE_ME')) {
    return '';
  }

  return clean;
}

export function isPlaceholderGeminiKey(raw: string | undefined | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw
    .replace(/^\uFEFF/, '')
    .replace(/^["']+/, '')
    .replace(/["']+$/, '')
    .trim();
  if (!trimmed) return false;
  return sanitizeGeminiApiKey(trimmed) === '';
}

function stripInlineCommentIfUnquoted(rawVal: string): string {
  const trimmed = rawVal.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
    const quote = trimmed[0];
    let out = '';
    let escaped = false;
    for (let i = 1; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\' && quote === '"') {
        escaped = true;
        continue;
      }
      if (ch === quote) {
        return out;
      }
      out += ch;
    }
    return out;
  }
  // Unquoted value: strip trailing `# comment` preceded by whitespace
  const commentIdx = trimmed.search(/\s+#/);
  return (commentIdx >= 0 ? trimmed.slice(0, commentIdx) : trimmed).trim();
}

export interface ParsedDotEnvKeys {
  geminiKey: string | null;
  googleKey: string | null;
  apiKey: string | null;
  hasExplicitGeminiDeclaration: boolean;
  hadPlaceholderOnly: boolean;
}

/**
 * Parses a `.env` file's raw contents and extracts Gemini API key variables.
 * Handles UTF-8 BOMs, `export KEY=VALUE`, comments, quotes, and duplicate lines
 * (always preferring the last valid non-placeholder entry per key).
 */
export function parseDotEnvGeminiKey(content: string): ParsedDotEnvKeys {
  const normalized = content.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);

  let geminiKey: string | null = null;
  let googleKey: string | null = null;
  let apiKey: string | null = null;
  let hasExplicitGeminiDeclaration = false;
  let sawPlaceholder = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/^\uFEFF/, '').trim();
    if (!line || line.startsWith('#')) continue;

    const withoutExport = line.replace(/^export\s+/i, '');
    const eqIdx = withoutExport.indexOf('=');
    if (eqIdx <= 0) continue;

    const keyName = withoutExport.slice(0, eqIdx).replace(/^\uFEFF/, '').trim();
    const rawVal = stripInlineCommentIfUnquoted(withoutExport.slice(eqIdx + 1));

    if (keyName === 'GEMINI_API_KEY') {
      hasExplicitGeminiDeclaration = true;
      const sanitized = sanitizeGeminiApiKey(rawVal);
      if (sanitized) {
        geminiKey = sanitized;
      } else if (isPlaceholderGeminiKey(rawVal)) {
        sawPlaceholder = true;
      }
    } else if (keyName === 'GOOGLE_API_KEY') {
      const sanitized = sanitizeGeminiApiKey(rawVal);
      if (sanitized) {
        googleKey = sanitized;
      } else if (isPlaceholderGeminiKey(rawVal)) {
        sawPlaceholder = true;
      }
    } else if (keyName === 'API_KEY') {
      const sanitized = sanitizeGeminiApiKey(rawVal);
      if (sanitized) {
        apiKey = sanitized;
      } else if (isPlaceholderGeminiKey(rawVal)) {
        sawPlaceholder = true;
      }
    }
  }

  return {
    geminiKey,
    googleKey,
    apiKey,
    hasExplicitGeminiDeclaration,
    hadPlaceholderOnly: !geminiKey && !googleKey && !apiKey && sawPlaceholder,
  };
}

function uniqueOrderedPaths(candidates: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of candidates) {
    const resolved = path.resolve(p);
    const key = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(resolved);
    }
  }
  return out;
}

/**
 * Dynamically resolves the active Gemini API key on every request.
 *
 * Priority:
 * 1. Freshly read `.env.local` and `.env` files in `appDir` and `cwd` (so edits made via
 *    Windows "Configure Gemini API Key" or direct `.env` edits apply immediately without
 *    requiring a server restart, even if `process.env` had a stale/empty startup value).
 * 2. Live runtime `process.env` (`GEMINI_API_KEY` -> `GOOGLE_API_KEY` -> `API_KEY`),
 *    which covers AI Studio Settings > Secrets and OS environment variables.
 *    If a local `.env` file explicitly cleared `GEMINI_API_KEY=""` AND the host environment
 *    did not supply a key at startup, stale dotenv-cached values are ignored.
 */
export function resolveGeminiApiKey(options: {
  appDir: string;
  cwd?: string;
  processEnv?: NodeJS.ProcessEnv;
  initialHostEnv?: HostGeminiEnvSnapshot;
}): GeminiKeyResolution {
  const appDir = options.appDir;
  const cwd = options.cwd ?? process.cwd();
  const processEnv = options.processEnv ?? process.env;
  const initialHostEnv = options.initialHostEnv;

  const fileCandidates = uniqueOrderedPaths([
    path.join(appDir, '.env.local'),
    path.join(cwd, '.env.local'),
    path.join(appDir, '.env'),
    path.join(cwd, '.env'),
  ]);

  let hadPlaceholderOnly = false;
  let dotEnvExplicitlyClearedGemini = false;

  for (const filePath of fileCandidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const content = fs.readFileSync(filePath, 'utf8');
      const parsed = parseDotEnvGeminiKey(content);
      const isLocal = path.basename(filePath) === '.env.local';
      const foundKey = parsed.geminiKey || parsed.googleKey || parsed.apiKey;
      if (foundKey) {
        return {
          apiKey: foundKey,
          source: isLocal ? 'dotenv-local' : 'dotenv',
          resolvedFilePath: filePath,
          hadPlaceholderOnly: false,
        };
      }
      if (parsed.hasExplicitGeminiDeclaration) {
        dotEnvExplicitlyClearedGemini = true;
      }
      if (parsed.hadPlaceholderOnly) {
        hadPlaceholderOnly = true;
      }
    } catch {
      // Ignore unreadable candidate file and continue
    }
  }

  const hostHasOriginalKey = initialHostEnv
    ? Boolean(
        sanitizeGeminiApiKey(initialHostEnv.GEMINI_API_KEY) ||
          sanitizeGeminiApiKey(initialHostEnv.GOOGLE_API_KEY) ||
          sanitizeGeminiApiKey(initialHostEnv.API_KEY)
      )
    : true;

  // If .env explicitly cleared GEMINI_API_KEY="" and the OS/host never supplied one originally,
  // respect the removal instead of returning a stale value previously populated by dotenv.
  if (dotEnvExplicitlyClearedGemini && !hostHasOriginalKey) {
    return {
      apiKey: null,
      source: 'none',
      resolvedFilePath: null,
      hadPlaceholderOnly,
    };
  }

  const envSources: Array<{
    val: string | undefined;
    source: 'env-gemini' | 'env-google' | 'env-api';
  }> = [
    { val: processEnv.GEMINI_API_KEY, source: 'env-gemini' },
    { val: processEnv.GOOGLE_API_KEY, source: 'env-google' },
    { val: processEnv.API_KEY, source: 'env-api' },
  ];

  for (const entry of envSources) {
    const clean = sanitizeGeminiApiKey(entry.val);
    if (clean) {
      return {
        apiKey: clean,
        source: entry.source,
        resolvedFilePath: null,
        hadPlaceholderOnly: false,
      };
    }
    if (isPlaceholderGeminiKey(entry.val)) {
      hadPlaceholderOnly = true;
    }
  }

  return {
    apiKey: null,
    source: 'none',
    resolvedFilePath: null,
    hadPlaceholderOnly,
  };
}

/**
 * Returns the ordered list of active Gemini models to try for lyric audio transcription.
 * Uses only current non-deprecated models; ignores deprecated overrides safely.
 */
export function getLyricsTranscriptionModelCandidates(overrideModel?: string): string[] {
  const out: string[] = [];
  const cleanOverride = (overrideModel ?? '').trim();
  if (cleanOverride && !DEPRECATED_MODELS.has(cleanOverride.toLowerCase())) {
    out.push(cleanOverride);
  }
  for (const model of DEFAULT_TRANSCRIPTION_MODELS) {
    if (!out.includes(model)) {
      out.push(model);
    }
  }
  return out;
}

function parseTimestampTokenToSeconds(token: string): number | null {
  const clean = token.trim();
  // Match HH:MM:SS.xx or MM:SS.xx or MM:SS
  const hms = clean.match(/^(\d{1,2}):(\d{2}):(\d{2})(?:[.,](\d{1,3}))?$/);
  if (hms) {
    const h = Number(hms[1]);
    const m = Number(hms[2]);
    const s = Number(hms[3]);
    const frac = hms[4] ? Number(`0.${hms[4]}`) : 0;
    return h * 3600 + m * 60 + s + frac;
  }
  const ms = clean.match(/^(\d{1,3}):(\d{2})(?:[.,](\d{1,3}))?$/);
  if (ms) {
    const m = Number(ms[1]);
    const s = Number(ms[2]);
    const frac = ms[3] ? Number(`0.${ms[3]}`) : 0;
    return m * 60 + s + frac;
  }
  return null;
}

/**
 * Parses either structured JSON or timestamped LRC/plain text transcription output into
 * chronological, non-overlapping LyricCues.
 */
export function parseTranscribedLyricsOutput(
  rawText: string,
  durationHintSec?: number | null,
  idPrefix = 'cue'
): ParsedTranscriptionResult | null {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) return null;

  // 1. Try JSON (raw or inside markdown ```json ... ``` fences)
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonCandidate = (fencedMatch ? fencedMatch[1] : trimmed).trim();

  if (jsonCandidate.startsWith('{') || jsonCandidate.startsWith('[')) {
    try {
      const parsed = JSON.parse(jsonCandidate) as
        | {
            lyrics?: Array<{ startTime?: number; endTime?: number; text?: string }>;
            detectedLanguage?: string;
            isInstrumental?: boolean;
          }
        | Array<{ startTime?: number; endTime?: number; text?: string }>;

      const rawItems = Array.isArray(parsed) ? parsed : parsed.lyrics ?? [];
      const detectedLanguage = Array.isArray(parsed)
        ? 'Unknown'
        : parsed.detectedLanguage || 'Unknown';
      const isInstrumental = Array.isArray(parsed)
        ? rawItems.length === 0
        : Boolean(parsed.isInstrumental);

      const sanitized = normalizeTranscribedCueList(rawItems, durationHintSec, idPrefix);
      return {
        lyrics: sanitized,
        detectedLanguage,
        isInstrumental: isInstrumental && sanitized.length === 0,
      };
    } catch {
      // Fall through to timestamped / plain-text parser
    }
  }

  // 2. Parse timestamped lines like:
  //    [00:12.40 - 00:15.80] Lyric text
  //    [00:12.40] Lyric text
  //    00:12.40 - 00:15.80 Lyric text
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (
    lines.length === 1 &&
    /^(?:\[?\s*instrumental\s*\]?|no\s+(?:vocals|lyrics).*)$/i.test(lines[0])
  ) {
    return {
      lyrics: [],
      detectedLanguage: 'Instrumental',
      isInstrumental: true,
    };
  }

  const timedItems: Array<{ startTime: number; endTime?: number; text: string }> = [];
  for (const line of lines) {
    // Range format: [00:12.40 - 00:15.80] text  OR  00:12.40 --> 00:15.80 text
    const rangeMatch = line.match(
      /^[\[(]?(\d{1,3}:\d{2}(?:[.,]\d{1,3})?(?::\d{2}(?:[.,]\d{1,3})?)?)[\])]?\s*(?:-|–|—|-->|to)\s*[\[(]?(\d{1,3}:\d{2}(?:[.,]\d{1,3})?(?::\d{2}(?:[.,]\d{1,3})?)?)[\])]?[:\s-]*(.+)$/i
    );
    if (rangeMatch) {
      const start = parseTimestampTokenToSeconds(rangeMatch[1]);
      const end = parseTimestampTokenToSeconds(rangeMatch[2]);
      const text = rangeMatch[3].trim();
      if (start !== null && text) {
        timedItems.push({
          startTime: start,
          endTime: end !== null && end > start ? end : undefined,
          text,
        });
        continue;
      }
    }

    // Single LRC timestamp: [00:12.40] text  OR  00:12.40 text
    const singleMatch = line.match(
      /^[\[(]?(\d{1,3}:\d{2}(?:[.,]\d{1,3})?(?::\d{2}(?:[.,]\d{1,3})?)?)[\])]?[:\s-]+(.+)$/
    );
    if (singleMatch) {
      const start = parseTimestampTokenToSeconds(singleMatch[1]);
      const text = singleMatch[2].trim();
      if (start !== null && text) {
        timedItems.push({ startTime: start, text });
      }
    }
  }

  if (timedItems.length > 0) {
    timedItems.sort((a, b) => a.startTime - b.startTime);
    const maxDur =
      durationHintSec && Number.isFinite(durationHintSec) && durationHintSec > 0
        ? durationHintSec
        : null;
    const completed = timedItems.map((item, i) => {
      const nextStart = timedItems[i + 1]?.startTime;
      const fallbackEnd =
        nextStart !== undefined
          ? Math.max(item.startTime + 0.4, nextStart - 0.05)
          : maxDur !== null
            ? Math.min(maxDur, item.startTime + 3.0)
            : item.startTime + 3.0;
      return {
        startTime: item.startTime,
        endTime: item.endTime ?? fallbackEnd,
        text: item.text,
      };
    });
    return {
      lyrics: normalizeTranscribedCueList(completed, durationHintSec, idPrefix),
      detectedLanguage: 'Unknown',
      isInstrumental: false,
    };
  }

  // 3. Plain untimed transcript fallback: distribute cleanly across track duration
  const cleanPlainLines = lines
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length > 0 && !/^```/.test(l));

  if (cleanPlainLines.length === 0) return null;

  const totalDur =
    durationHintSec && Number.isFinite(durationHintSec) && durationHintSec > 1
      ? durationHintSec
      : cleanPlainLines.length * 3;
  const leadIn = Math.min(0.5, totalDur * 0.03);
  const usable = Math.max(1, totalDur - leadIn * 2);
  const step = usable / cleanPlainLines.length;

  const distributed = cleanPlainLines.map((text, idx) => {
    const startTime = leadIn + idx * step;
    const endTime = Math.max(startTime + 0.4, startTime + step - 0.08);
    return { startTime, endTime, text };
  });

  return {
    lyrics: normalizeTranscribedCueList(distributed, durationHintSec, idPrefix),
    detectedLanguage: 'Unknown',
    isInstrumental: false,
  };
}

function normalizeTranscribedCueList(
  items: Array<{ startTime?: number; endTime?: number; text?: string }>,
  durationHintSec: number | null | undefined,
  idPrefix: string
): TranscribedLyricCue[] {
  const maxDur =
    durationHintSec && Number.isFinite(durationHintSec) && durationHintSec > 0
      ? durationHintSec
      : null;

  const sorted = items
    .filter((item) => typeof item.text === 'string' && item.text.trim().length > 0)
    .map((item) => {
      let start = Math.max(0, Number(item.startTime) || 0);
      if (maxDur !== null) {
        start = Math.min(Math.max(0, maxDur - 0.4), start);
      }
      let end = Math.max(start + 0.4, Number(item.endTime) || start + 2.5);
      if (maxDur !== null) {
        end = Math.min(maxDur, Math.max(start + 0.25, end));
      }
      return {
        startTime: Number(start.toFixed(2)),
        endTime: Number(end.toFixed(2)),
        text: item.text!.trim(),
      };
    })
    .sort((a, b) => a.startTime - b.startTime);

  return sorted.map((cue, idx) => {
    const next = sorted[idx + 1];
    let endTime = cue.endTime;
    if (next && endTime > next.startTime) {
      endTime = Number(Math.max(cue.startTime + 0.25, next.startTime - 0.02).toFixed(2));
    }
    return {
      id: `${idPrefix}-${idx}`,
      startTime: cue.startTime,
      endTime,
      text: cue.text,
    };
  });
}

function extractRawErrorDetails(err: unknown): { status?: number; text: string } {
  if (!err) return { text: 'Unexpected Gemini API error.' };
  if (typeof err === 'string') return { text: err };

  const obj = err as {
    status?: number;
    code?: number;
    message?: string;
    error?: { code?: number; status?: string; message?: string };
  };

  let status = typeof obj.status === 'number' ? obj.status : typeof obj.code === 'number' ? obj.code : undefined;
  let text = obj.message || obj.error?.message || String(err);

  // @google/genai often embeds JSON error bodies in Error.message
  const jsonStart = text.indexOf('{');
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(text.slice(jsonStart)) as {
        error?: { code?: number; status?: string; message?: string };
      };
      if (parsed.error) {
        if (typeof parsed.error.code === 'number') status = parsed.error.code;
        if (parsed.error.message) {
          text = parsed.error.status
            ? `${parsed.error.status}: ${parsed.error.message}`
            : parsed.error.message;
        }
      }
    } catch {
      // Keep original text
    }
  }

  return { status, text };
}

/**
 * Classifies Gemini SDK errors into clear, actionable HTTP responses and retry/fallback decisions.
 */
export function classifyGeminiApiError(err: unknown): ClassifiedGeminiError {
  const { status, text } = extractRawErrorDetails(err);
  const upper = text.toUpperCase();

  if (upper.includes('GEMINI_API_KEY') || upper.includes('NOT CONFIGURED')) {
    return {
      httpStatus: 500,
      code: 'MISSING_KEY',
      message:
        'Gemini API key is not configured. In AI Studio, add GEMINI_API_KEY under Settings > Secrets; on Windows desktop, open Start Menu > VEXORA - TRGVC Studio > Configure Gemini API Key (or set GEMINI_API_KEY in .env) — changes apply immediately.',
      retryable: false,
      tryNextModel: false,
    };
  }

  if (
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID') ||
    upper.includes('INVALID API KEY') ||
    status === 401
  ) {
    return {
      httpStatus: 400,
      code: 'INVALID_KEY',
      message:
        'Your Gemini API key was rejected by Google (API_KEY_INVALID). Please check for extra spaces or expired credentials in Settings > Secrets (or Configure Gemini API Key on Windows).',
      retryable: false,
      tryNextModel: false,
    };
  }

  if (status === 403 || upper.includes('PERMISSION_DENIED')) {
    return {
      httpStatus: 403,
      code: 'PERMISSION_DENIED',
      message:
        'Gemini API access was denied for this key (PERMISSION_DENIED). Verify that the Gemini API is enabled for your key in Google AI Studio.',
      retryable: false,
      tryNextModel: false,
    };
  }

  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    return {
      httpStatus: 429,
      code: 'QUOTA_EXCEEDED',
      message:
        'Gemini API rate limit or quota reached (429). Wait a moment and try again, or select a billing-enabled key in Settings > Secrets.',
      retryable: true,
      tryNextModel: true,
    };
  }

  if (
    status === 404 ||
    upper.includes('NOT_FOUND') ||
    upper.includes('IS NOT FOUND FOR API VERSION') ||
    upper.includes('MODEL NOT FOUND')
  ) {
    return {
      httpStatus: 502,
      code: 'MODEL_NOT_FOUND',
      message: `Requested Gemini transcription model is not available for this API key (${text}).`,
      retryable: false,
      tryNextModel: true,
    };
  }

  if (
    status === 400 &&
    (upper.includes('THINKING') ||
      upper.includes('SCHEMA') ||
      upper.includes('RESPONSE_MIME_TYPE') ||
      upper.includes('JSON') ||
      upper.includes('UNSUPPORTED'))
  ) {
    return {
      httpStatus: 502,
      code: 'INVALID_CONFIG',
      message: text,
      retryable: false,
      tryNextModel: true,
    };
  }

  if (
    status === 503 ||
    status === 500 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('OVERLOADED') ||
    upper.includes('DEADLINE_EXCEEDED')
  ) {
    return {
      httpStatus: 503,
      code: 'SERVICE_UNAVAILABLE',
      message:
        'Gemini transcription service is temporarily busy (503). Please try again in a few seconds.',
      retryable: true,
      tryNextModel: true,
    };
  }

  return {
    httpStatus: 502,
    code: 'UPSTREAM_ERROR',
    message: text || 'Failed to transcribe lyrics with Gemini.',
    retryable: false,
    tryNextModel: false,
  };
}

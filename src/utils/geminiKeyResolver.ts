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

export interface GeminiKeyCandidate {
  apiKey: string;
  source: Exclude<GeminiKeyResolution['source'], 'none'>;
  resolvedFilePath: string | null;
}

export interface GeminiKeyDiagnosticInfo {
  source: GeminiKeyResolution['source'];
  resolvedFilePath?: string | null;
  maskedKey: string;
  keyLength: number;
  formatHint?: string | null;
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
  hasExplicitTimestamps?: boolean;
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
 * Strips UTF-8 BOM, zero-width/invisible Unicode chars, smart quotes, accidental
 * `GEMINI_API_KEY=` / `Bearer ` / `key=` prefixes, escaped/surrounding quotes,
 * trailing code punctuation, and stray whitespace.
 * Returns an empty string for empty, masked, or known placeholder values.
 */
export function sanitizeGeminiApiKey(raw: string | undefined | null): string {
  if (!raw || typeof raw !== 'string') return '';
  let clean = raw
    // Strip BOM, zero-width spaces/joiners/direction marks, and ASCII control chars
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/[\r\n\x00-\x1F\x7F]/g, '')
    .replace(/\u00A0/g, ' ')
    .trim();

  if (!clean) return '';

  // Reject masked display strings like "AIza••••••1234" or "********"
  if (/[•*]/.test(clean)) {
    return '';
  }

  // Handle pasted lines like `export GEMINI_API_KEY="AIza..."`, `Bearer AIza...`, or `?key=AIza...`
  const prefixMatch = clean.match(
    /^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY|API_KEY)\s*=\s*(.+)$/i
  );
  if (prefixMatch) {
    clean = prefixMatch[1].trim();
  }
  clean = clean.replace(/^Bearer\s+/i, '').trim();
  const queryKeyMatch = clean.match(/^[?&]?key\s*=\s*(.+)$/i);
  if (queryKeyMatch) {
    clean = queryKeyMatch[1].trim();
  }

  // Unescape backslash-escaped quotes first so outer quote stripping removes them cleanly
  clean = clean.replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/\\\\/g, '\\').trim();

  // Strip trailing JS/JSON delimiters (e.g. copied from `"apiKey": "AIza...",`)
  clean = clean.replace(/[,;]+$/, '').trim();

  // Strip balanced or unbalanced surrounding straight/smart quotes & backticks repeatedly
  const quoteChars = `"'` + '`\u201C\u201D\u2018\u2019';
  const trimQuotesRe = new RegExp(`^[${quoteChars}]+|[${quoteChars}]+$`, 'g');
  let prev = '';
  while (clean !== prev) {
    prev = clean;
    clean = clean.replace(trimQuotesRe, '').replace(/[,;]+$/, '').trim();
  }

  // Google API keys never contain whitespace — strip any accidental internal spaces/tabs
  clean = clean.replace(/\s+/g, '');

  if (!clean) return '';

  const upper = clean.toUpperCase();
  if (PLACEHOLDER_KEYS.has(upper) || upper.startsWith('YOUR_') || upper.includes('REPLACE_ME')) {
    return '';
  }

  return clean;
}

/**
 * Returns a safe non-secret masked preview (e.g. `AIza••••9xQ2`) for diagnostics.
 */
export function formatMaskedGeminiKey(apiKey: string): string {
  if (!apiKey) return '(empty)';
  if (apiKey.length <= 8) return `${apiKey.slice(0, 2)}••••`;
  return `${apiKey.slice(0, 4)}••••${apiKey.slice(-4)}`;
}

/**
 * Inspects a sanitized key for common user copy/paste mistakes without exposing the key itself.
 */
export function inspectGeminiKeyFormatHint(apiKey: string): string | null {
  if (!apiKey) return null;
  if (
    apiKey.length >= 60 &&
    apiKey.length % 2 === 0 &&
    apiKey.slice(0, apiKey.length / 2) === apiKey.slice(apiKey.length / 2)
  ) {
    return `The saved key is ${apiKey.length} characters and appears to have been pasted twice.`;
  }
  if (/^sk-/i.test(apiKey)) {
    return 'The saved key starts with "sk-", which looks like an OpenAI/third-party key rather than a Google AI Studio Gemini API key.';
  }
  if (apiKey.startsWith('AQ.')) {
    if (apiKey.length < 30 || apiKey.length > 80) {
      return `The active Google API key is ${apiKey.length} characters and may be truncated or have extra characters.`;
    }
    return null;
  }
  if (!apiKey.startsWith('AIza')) {
    return `Standard Google AI Studio Gemini API keys start with "AIza" (~39 characters); the active key starts with "${apiKey.slice(0, 4)}" (${apiKey.length} chars).`;
  }
  if (apiKey.length < 35 || apiKey.length > 45) {
    return `Standard Google AI Studio Gemini API keys are 39 characters long; the active key is ${apiKey.length} characters (it may be truncated or have extra characters).`;
  }
  return null;
}

export function describeGeminiKeySource(
  source: GeminiKeyResolution['source'],
  resolvedFilePath?: string | null
): string {
  switch (source) {
    case 'dotenv-local':
      return resolvedFilePath ? `.env.local (${path.basename(resolvedFilePath)})` : '.env.local file';
    case 'dotenv':
      return resolvedFilePath ? `.env (${path.basename(resolvedFilePath)})` : '.env file';
    case 'env-gemini':
      return 'GEMINI_API_KEY environment secret';
    case 'env-google':
      return 'GOOGLE_API_KEY environment variable';
    case 'env-api':
      return 'API_KEY environment variable';
    default:
      return 'unconfigured';
  }
}

export function buildGeminiKeyDiagnosticInfo(
  candidate: Pick<GeminiKeyCandidate, 'apiKey' | 'source' | 'resolvedFilePath'>
): GeminiKeyDiagnosticInfo {
  return {
    source: candidate.source,
    resolvedFilePath: candidate.resolvedFilePath,
    maskedKey: formatMaskedGeminiKey(candidate.apiKey),
    keyLength: candidate.apiKey.length,
    formatHint: inspectGeminiKeyFormatHint(candidate.apiKey),
  };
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

export interface GeminiKeyCandidateSearchResult {
  candidates: GeminiKeyCandidate[];
  hadPlaceholderOnly: boolean;
}

export function resolveWritableUserConfigDir(options?: {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  fallbackDir?: string;
}): string {
  const env = options?.env ?? process.env;
  const platform = options?.platform ?? process.platform;
  const fallbackDir = options?.fallbackDir ?? process.cwd();

  const explicit = (env.TRGVC_USER_CONFIG_DIR || '').trim();
  if (explicit) {
    return path.resolve(explicit);
  }

  if (platform === 'win32') {
    const appData = (env.APPDATA || '').trim();
    if (appData) {
      return path.resolve(appData, 'TRGVC Studio');
    }
  }

  return path.resolve(fallbackDir);
}

/**
 * Updates or inserts a single sanitized `GEMINI_API_KEY="..."` line in `.env` text
 * while stripping BOMs, preventing CR/LF injection, and deduplicating existing entries.
 */
export function upsertDotEnvGeminiKeyContent(
  existingContent: string,
  rawKey: string
): { content: string; sanitizedKey: string } {
  const sanitizedKey = sanitizeGeminiApiKey(rawKey);
  const escaped = sanitizedKey.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const keyLine = `GEMINI_API_KEY="${escaped}"`;

  const normalized = (existingContent || '').replace(/^\uFEFF/, '');
  const lines = normalized.length > 0 ? normalized.split(/\r?\n/) : [];
  const outLines: string[] = [];
  let replaced = false;

  for (const rawLine of lines) {
    const cleanLine = rawLine.replace(/^\uFEFF/, '');
    if (/^\s*(?:export\s+)?GEMINI_API_KEY\s*=/.test(cleanLine)) {
      if (!replaced) {
        outLines.push(keyLine);
        replaced = true;
      }
    } else {
      outLines.push(cleanLine);
    }
  }

  if (!replaced) {
    if (outLines.length > 0 && outLines[outLines.length - 1] !== '') {
      outLines.push(keyLine);
    } else if (outLines.length > 0) {
      outLines[outLines.length - 1] = keyLine;
    } else {
      outLines.push(keyLine);
    }
  }

  const joined = outLines.join('\n').replace(/\n*$/, '\n');
  return { content: joined, sanitizedKey };
}

function isLoopbackHostName(rawHost: string | undefined): boolean {
  if (!rawHost) return false;
  const trimmed = rawHost.trim().toLowerCase();
  if (!trimmed) return false;
  const hostWithoutPort = trimmed.startsWith('[')
    ? trimmed.slice(0, trimmed.indexOf(']') + 1)
    : trimmed.split(':')[0];
  return (
    hostWithoutPort === 'localhost' ||
    hostWithoutPort === '127.0.0.1' ||
    hostWithoutPort === '[::1]' ||
    hostWithoutPort === '::1'
  );
}

export function isLoopbackRemoteAddress(remoteAddress: string | undefined | null): boolean {
  if (!remoteAddress || typeof remoteAddress !== 'string') return false;
  const normalized = remoteAddress.trim().toLowerCase();
  return (
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '::ffff:127.0.0.1'
  );
}

/**
 * Verifies that a request originates strictly from the local machine (loopback interface)
 * and, for state-changing requests, carries a same-origin loopback Origin header when present.
 */
export function isLocalLoopbackRequest(info: {
  remoteAddress?: string | null;
  forwardedFor?: string | string[] | undefined;
  origin?: string | undefined;
  host?: string | undefined;
  method?: string | undefined;
  isElectronDesktop?: boolean;
}): boolean {
  if (!isLoopbackRemoteAddress(info.remoteAddress)) {
    return false;
  }

  // Block requests arriving through an external reverse proxy (e.g. Cloud Run / shared preview)
  if (info.forwardedFor) {
    const raw = Array.isArray(info.forwardedFor) ? info.forwardedFor.join(',') : info.forwardedFor;
    const hops = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (hops.length > 0 && !hops.every((hop) => isLoopbackRemoteAddress(hop))) {
      return false;
    }
  }

  if (info.host && !isLoopbackHostName(info.host)) {
    return false;
  }

  const method = (info.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && info.origin) {
    try {
      const parsed = new URL(info.origin);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }
      if (!isLoopbackHostName(parsed.hostname)) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

/**
 * Collects all distinct, sanitized Gemini API keys in priority order across
 * writable userConfigDir `.env`, app/cwd `.env.local` & `.env`, and runtime
 * environment variables (`GEMINI_API_KEY`, `GOOGLE_API_KEY`, `API_KEY`).
 *
 * Allows server routes to try the primary key first and automatically fall back
 * to another configured source if a stale file key is rejected with API_KEY_INVALID.
 */
export function resolveGeminiApiKeyCandidates(options: {
  appDir: string;
  userConfigDir?: string;
  cwd?: string;
  processEnv?: NodeJS.ProcessEnv;
  initialHostEnv?: HostGeminiEnvSnapshot;
}): GeminiKeyCandidateSearchResult {
  const appDir = options.appDir;
  const userConfigDir = options.userConfigDir;
  const cwd = options.cwd ?? process.cwd();
  const processEnv = options.processEnv ?? process.env;
  const initialHostEnv = options.initialHostEnv;

  const rawFileCandidates: string[] = [];
  if (userConfigDir) {
    rawFileCandidates.push(
      path.join(userConfigDir, '.env.local'),
      path.join(userConfigDir, '.env')
    );
  }
  rawFileCandidates.push(
    path.join(appDir, '.env.local'),
    path.join(cwd, '.env.local'),
    path.join(appDir, '.env'),
    path.join(cwd, '.env')
  );
  const fileCandidates = uniqueOrderedPaths(rawFileCandidates);

  const candidates: GeminiKeyCandidate[] = [];
  const seenKeys = new Set<string>();
  const addCandidate = (
    apiKey: string | null | undefined,
    source: GeminiKeyCandidate['source'],
    resolvedFilePath: string | null
  ) => {
    if (!apiKey || seenKeys.has(apiKey)) return;
    seenKeys.add(apiKey);
    candidates.push({ apiKey, source, resolvedFilePath });
  };

  let hadPlaceholderOnly = false;
  let dotEnvExplicitlyClearedGemini = false;

  for (const filePath of fileCandidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const content = fs.readFileSync(filePath, 'utf8');
      const parsed = parseDotEnvGeminiKey(content);
      const isLocal = path.basename(filePath) === '.env.local';
      const source: GeminiKeyCandidate['source'] = isLocal ? 'dotenv-local' : 'dotenv';
      const foundKey = parsed.geminiKey || parsed.googleKey || parsed.apiKey;
      if (foundKey) {
        addCandidate(foundKey, source, filePath);
      } else {
        if (parsed.hasExplicitGeminiDeclaration) {
          dotEnvExplicitlyClearedGemini = true;
        }
        if (parsed.hadPlaceholderOnly) {
          hadPlaceholderOnly = true;
        }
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
  if (!(candidates.length === 0 && dotEnvExplicitlyClearedGemini && !hostHasOriginalKey)) {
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
        addCandidate(clean, entry.source, null);
      } else if (isPlaceholderGeminiKey(entry.val)) {
        hadPlaceholderOnly = true;
      }
    }
  }

  return {
    candidates,
    hadPlaceholderOnly: candidates.length === 0 && hadPlaceholderOnly,
  };
}

/**
 * Dynamically resolves the primary active Gemini API key on every request.
 */
export function resolveGeminiApiKey(options: {
  appDir: string;
  userConfigDir?: string;
  cwd?: string;
  processEnv?: NodeJS.ProcessEnv;
  initialHostEnv?: HostGeminiEnvSnapshot;
}): GeminiKeyResolution {
  const { candidates, hadPlaceholderOnly } = resolveGeminiApiKeyCandidates(options);
  if (candidates.length > 0) {
    return {
      apiKey: candidates[0].apiKey,
      source: candidates[0].source,
      resolvedFilePath: candidates[0].resolvedFilePath,
      hadPlaceholderOnly: false,
    };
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
        hasExplicitTimestamps: true,
      };
    } catch {
      // Attempt partial JSON recovery for truncated responses before falling through
      const salvaged: Array<{ startTime?: number; endTime?: number; text?: string }> = [];
      const objRe = /\{[^{}]*"text"\s*:\s*"(?:[^"\\]|\\.)*"[^{}]*\}/g;
      let match: RegExpExecArray | null;
      while ((match = objRe.exec(jsonCandidate)) !== null) {
        try {
          const item = JSON.parse(match[0]) as {
            startTime?: number;
            endTime?: number;
            text?: string;
          };
          if (typeof item.text === 'string' && item.text.trim()) {
            salvaged.push(item);
          }
        } catch {
          // Skip malformed fragment
        }
      }
      if (salvaged.length > 0) {
        const sanitized = normalizeTranscribedCueList(salvaged, durationHintSec, idPrefix);
        if (sanitized.length > 0) {
          return {
            lyrics: sanitized,
            detectedLanguage: 'Unknown',
            isInstrumental: false,
            hasExplicitTimestamps: true,
          };
        }
      }
      // If response was clearly malformed JSON with no valid cues, do not turn JSON syntax into lyrics
      if (/"(?:lyrics|startTime|endTime|isInstrumental)"\s*:/i.test(jsonCandidate)) {
        return null;
      }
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
      hasExplicitTimestamps: true,
    };
  }

  // 3. Plain untimed transcript fallback: distribute cleanly across track duration
  const cleanPlainLines = lines
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(
      (l) =>
        l.length > 0 &&
        !/^```/.test(l) &&
        !/^[\{\}\[\],:"]+$/.test(l) &&
        !/^"(?:lyrics|startTime|endTime|text|detectedLanguage|isInstrumental)"\s*:/i.test(l)
    );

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
    hasExplicitTimestamps: false,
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

function extractRawErrorDetails(err: unknown): { status?: number; text: string; reasons: string[] } {
  if (!err) return { text: 'Unexpected Gemini API error.', reasons: [] };
  if (typeof err === 'string') return { text: err, reasons: [] };

  const obj = err as {
    status?: number;
    code?: number;
    message?: string;
    error?: {
      code?: number;
      status?: string;
      message?: string;
      details?: Array<{ reason?: string; message?: string }>;
    };
  };

  let status = typeof obj.status === 'number' ? obj.status : typeof obj.code === 'number' ? obj.code : undefined;
  let text = obj.message || obj.error?.message || String(err);
  const reasons: string[] = [];

  if (Array.isArray(obj.error?.details)) {
    for (const d of obj.error.details) {
      if (typeof d?.reason === 'string' && d.reason.trim()) reasons.push(d.reason.trim());
    }
  }

  // @google/genai often embeds JSON error bodies in Error.message (sometimes nested)
  for (let depth = 0; depth < 2; depth++) {
    const jsonStart = text.indexOf('{');
    if (jsonStart < 0) break;
    try {
      const parsed = JSON.parse(text.slice(jsonStart)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<{ reason?: string; message?: string }>;
        };
      };
      if (parsed.error) {
        if (typeof parsed.error.code === 'number') status = parsed.error.code;
        if (Array.isArray(parsed.error.details)) {
          for (const d of parsed.error.details) {
            if (typeof d?.reason === 'string' && d.reason.trim()) reasons.push(d.reason.trim());
          }
        }
        if (parsed.error.message) {
          text = parsed.error.status
            ? `${parsed.error.status}: ${parsed.error.message}`
            : parsed.error.message;
          continue;
        }
      }
      break;
    } catch {
      break;
    }
  }

  return { status, text, reasons };
}

/**
 * Classifies Gemini SDK errors into clear, actionable HTTP responses and retry/fallback decisions.
 */
export function classifyGeminiApiError(
  err: unknown,
  keyDiagnostics?: GeminiKeyDiagnosticInfo | null
): ClassifiedGeminiError {
  const { status, text, reasons } = extractRawErrorDetails(err);
  const upper = `${text} ${reasons.join(' ')}`.toUpperCase();

  if (upper.includes('GEMINI_API_KEY') || upper.includes('NOT CONFIGURED')) {
    return {
      httpStatus: 500,
      code: 'MISSING_KEY',
      message:
        'Gemini API key is not configured. In AI Studio, add GEMINI_API_KEY under Settings > Secrets; on Windows desktop, open Start Menu > TRGVC Studio > Configure Gemini API Key (or set GEMINI_API_KEY in .env) — changes apply immediately.',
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
    const diagParts: string[] = [];
    if (keyDiagnostics) {
      const srcLabel = describeGeminiKeySource(
        keyDiagnostics.source,
        keyDiagnostics.resolvedFilePath
      );
      diagParts.push(
        `Active key loaded from ${srcLabel} (${keyDiagnostics.maskedKey}, ${keyDiagnostics.keyLength} chars).`
      );
      if (keyDiagnostics.formatHint) {
        diagParts.push(keyDiagnostics.formatHint);
      }
    }
    const diagSuffix = diagParts.length > 0 ? ` ${diagParts.join(' ')}` : '';
    return {
      httpStatus: 400,
      code: 'INVALID_KEY',
      message: `Google rejected the Gemini API key (API_KEY_INVALID).${diagSuffix} Verify the key in Settings > Secrets (or Start Menu > Configure Gemini API Key on Windows), make sure it was created in Google AI Studio (aistudio.google.com/apikey) without HTTP-referrer restrictions, and ensure the Generative Language API is enabled.`,
      retryable: false,
      tryNextModel: false,
    };
  }

  if (status === 403 || upper.includes('PERMISSION_DENIED')) {
    const diagSuffix = keyDiagnostics
      ? ` Active key loaded from ${describeGeminiKeySource(keyDiagnostics.source, keyDiagnostics.resolvedFilePath)} (${keyDiagnostics.maskedKey}).`
      : '';
    return {
      httpStatus: 403,
      code: 'PERMISSION_DENIED',
      message: `Gemini API access was denied for this key (PERMISSION_DENIED).${diagSuffix} Verify that the Generative Language API is enabled and that no HTTP referrer or IP restrictions block server-side requests.`,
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
      upper.includes('SYSTEM_INSTRUCTION') ||
      upper.includes('DEVELOPER INSTRUCTION') ||
      upper.includes('STRUCTURED') ||
      upper.includes('NOT SUPPORTED') ||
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

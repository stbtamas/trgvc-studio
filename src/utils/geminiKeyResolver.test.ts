import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildGeminiKeyDiagnosticInfo,
  classifyGeminiApiError,
  formatMaskedGeminiKey,
  getLyricsTranscriptionModelCandidates,
  inspectGeminiKeyFormatHint,
  isLocalLoopbackRequest,
  parseDotEnvGeminiKey,
  parseTranscribedLyricsOutput,
  resolveGeminiApiKey,
  resolveGeminiApiKeyCandidates,
  resolveWritableUserConfigDir,
  sanitizeGeminiApiKey,
  upsertDotEnvGeminiKeyContent,
} from './geminiKeyResolver';

test('sanitizeGeminiApiKey strips BOM, quotes, env prefixes, control chars, and rejects placeholders', () => {
  assert.equal(sanitizeGeminiApiKey('\uFEFFAIzaSyTestKey123456'), 'AIzaSyTestKey123456');
  assert.equal(sanitizeGeminiApiKey('GEMINI_API_KEY="AIzaSyTestKey123456"\r\n'), 'AIzaSyTestKey123456');
  assert.equal(sanitizeGeminiApiKey("export GEMINI_API_KEY='AIzaSyQuoted999'"), 'AIzaSyQuoted999');
  assert.equal(sanitizeGeminiApiKey('""'), '');
  assert.equal(sanitizeGeminiApiKey('MY_GEMINI_API_KEY'), '');
  assert.equal(sanitizeGeminiApiKey('YOUR_GEMINI_API_KEY'), '');
  assert.equal(sanitizeGeminiApiKey('REPLACE_ME'), '');
  assert.equal(sanitizeGeminiApiKey(undefined), '');
});

test('parseDotEnvGeminiKey handles UTF-8 BOM, duplicate lines, and inline comments', () => {
  const bomDuplicateEnv = [
    '\uFEFFGEMINI_API_KEY=""',
    '# User added key below',
    'GEMINI_API_KEY="AIzaSyRealKeyFromLine3"',
  ].join('\r\n');

  const parsed = parseDotEnvGeminiKey(bomDuplicateEnv);
  assert.equal(parsed.geminiKey, 'AIzaSyRealKeyFromLine3');
  assert.equal(parsed.hasExplicitGeminiDeclaration, true);
  assert.equal(parsed.hadPlaceholderOnly, false);

  const placeholderEnv = 'GEMINI_API_KEY="MY_GEMINI_API_KEY"\nAPP_URL="MY_APP_URL"\n';
  const parsedPlaceholder = parseDotEnvGeminiKey(placeholderEnv);
  assert.equal(parsedPlaceholder.geminiKey, null);
  assert.equal(parsedPlaceholder.hadPlaceholderOnly, true);

  const inlineCommentEnv = 'export GEMINI_API_KEY=AIzaSyUnquotedKey # my personal key\n';
  assert.equal(parseDotEnvGeminiKey(inlineCommentEnv).geminiKey, 'AIzaSyUnquotedKey');
});

test('resolveGeminiApiKey hot-reloads .env changes immediately without restart and handles removal cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vexora-key-test-'));
  try {
    const envPath = path.join(tmpDir, '.env');

    // 1. Starts with placeholder .env and no host env
    fs.writeFileSync(envPath, '\uFEFFGEMINI_API_KEY="MY_GEMINI_API_KEY"\n', 'utf8');
    const r1 = resolveGeminiApiKey({
      appDir: tmpDir,
      cwd: tmpDir,
      processEnv: { GEMINI_API_KEY: '' },
      initialHostEnv: {},
    });
    assert.equal(r1.apiKey, null);
    assert.equal(r1.hadPlaceholderOnly, true);

    // 2. User saves real key to .env while server is still running (processEnv still empty!)
    fs.writeFileSync(envPath, 'GEMINI_API_KEY="AIzaSyLiveReloadedKey"\n', 'utf8');
    const r2 = resolveGeminiApiKey({
      appDir: tmpDir,
      cwd: tmpDir,
      processEnv: { GEMINI_API_KEY: '' },
      initialHostEnv: {},
    });
    assert.equal(r2.apiKey, 'AIzaSyLiveReloadedKey');
    assert.equal(r2.source, 'dotenv');

    // 3. User clears key in .env even though dotenv previously populated processEnv
    fs.writeFileSync(envPath, 'GEMINI_API_KEY=""\n', 'utf8');
    const r3 = resolveGeminiApiKey({
      appDir: tmpDir,
      cwd: tmpDir,
      processEnv: { GEMINI_API_KEY: 'AIzaSyStaleStartupKey' },
      initialHostEnv: {},
    });
    assert.equal(r3.apiKey, null);

    // 4. AI Studio / Cloud Run host env (no .env file)
    fs.unlinkSync(envPath);
    const r4 = resolveGeminiApiKey({
      appDir: tmpDir,
      cwd: tmpDir,
      processEnv: { GEMINI_API_KEY: 'AIzaSyHostSecretKey' },
      initialHostEnv: { GEMINI_API_KEY: 'AIzaSyHostSecretKey' },
    });
    assert.equal(r4.apiKey, 'AIzaSyHostSecretKey');
    assert.equal(r4.source, 'env-gemini');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('getLyricsTranscriptionModelCandidates uses active models and filters deprecated overrides', () => {
  const defaults = getLyricsTranscriptionModelCandidates();
  assert.deepEqual(defaults, [
    'gemini-3.5-transcribe',
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);

  const withDeprecated = getLyricsTranscriptionModelCandidates('gemini-1.5-flash');
  assert.equal(withDeprecated.includes('gemini-1.5-flash'), false);
  assert.equal(withDeprecated[0], 'gemini-3.5-transcribe');

  const withValidOverride = getLyricsTranscriptionModelCandidates('gemini-4-hydrogen');
  assert.equal(withValidOverride[0], 'gemini-4-hydrogen');
  assert.equal(withValidOverride.length, 3);
});

test('parseTranscribedLyricsOutput parses JSON, fenced JSON, LRC timestamps, and plain lines', () => {
  const jsonResult = parseTranscribedLyricsOutput(
    '```json\n{"lyrics":[{"startTime":1.2,"endTime":4.5,"text":"Neon horizon rising"},{"startTime":4.0,"endTime":8.0,"text":"Hold the signal"}],"detectedLanguage":"English","isInstrumental":false}\n```',
    20,
    'test'
  );
  assert.ok(jsonResult);
  assert.equal(jsonResult.detectedLanguage, 'English');
  assert.equal(jsonResult.lyrics.length, 2);
  assert.ok(jsonResult.lyrics[0].endTime <= jsonResult.lyrics[1].startTime);

  const lrcResult = parseTranscribedLyricsOutput(
    '[00:02.50 - 00:05.80] First sung line\n[00:06.10] Second sung line',
    18,
    'lrc'
  );
  assert.ok(lrcResult);
  assert.equal(lrcResult.lyrics.length, 2);
  assert.equal(lrcResult.lyrics[0].startTime, 2.5);
  assert.equal(lrcResult.lyrics[0].endTime, 5.8);
  assert.equal(lrcResult.lyrics[1].startTime, 6.1);

  const instrumentalResult = parseTranscribedLyricsOutput('[Instrumental]', 30, 'inst');
  assert.ok(instrumentalResult);
  assert.equal(instrumentalResult.isInstrumental, true);
  assert.equal(instrumentalResult.lyrics.length, 0);
});

test('classifyGeminiApiError distinguishes missing key, invalid key, model 404, and 503 unavailable', () => {
  const missing = classifyGeminiApiError(new Error('GEMINI_API_KEY is not configured.'));
  assert.equal(missing.code, 'MISSING_KEY');
  assert.equal(missing.tryNextModel, false);

  const invalid = classifyGeminiApiError(
    new Error('{"error":{"code":400,"message":"API key not valid.","status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}')
  );
  assert.equal(invalid.code, 'INVALID_KEY');
  assert.equal(invalid.tryNextModel, false);

  const notFound = classifyGeminiApiError(
    new Error('{"error":{"code":404,"message":"models/foo is not found for API version v1beta","status":"NOT_FOUND"}}')
  );
  assert.equal(notFound.code, 'MODEL_NOT_FOUND');
  assert.equal(notFound.tryNextModel, true);

  const busy = classifyGeminiApiError(
    new Error('{"error":{"code":503,"message":"The model is overloaded.","status":"UNAVAILABLE"}}')
  );
  assert.equal(busy.code, 'SERVICE_UNAVAILABLE');
  assert.equal(busy.retryable, true);
  assert.equal(busy.tryNextModel, true);
});

test('sanitizeGeminiApiKey handles zero-width chars, smart quotes, escaped quotes, Bearer prefix, and rejects masked copies', () => {
  assert.equal(sanitizeGeminiApiKey('\u200B“AIzaSyCleanKey1234567890”\u2060,'), 'AIzaSyCleanKey1234567890');
  assert.equal(sanitizeGeminiApiKey('Bearer AIzaSyBearerKey999;'), 'AIzaSyBearerKey999');
  assert.equal(sanitizeGeminiApiKey('\\"AIzaSyEscapedQuotes\\"'), 'AIzaSyEscapedQuotes');
  assert.equal(sanitizeGeminiApiKey('AIzaSy Space Inside \u00A0 Key'), 'AIzaSySpaceInsideKey');
  assert.equal(sanitizeGeminiApiKey('?key=AIzaSyQueryParamKey'), 'AIzaSyQueryParamKey');
  assert.equal(sanitizeGeminiApiKey('AIza••••••9xQ2'), '');
  assert.equal(sanitizeGeminiApiKey('********'), '');
});

test('resolveGeminiApiKeyCandidates returns deduplicated multi-source candidates for automatic fallback', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vexora-key-candidates-'));
  try {
    fs.writeFileSync(path.join(tmpDir, '.env.local'), 'GEMINI_API_KEY="AIzaSyOldLocalKey1234567890123456789012"\n', 'utf8');
    fs.writeFileSync(path.join(tmpDir, '.env'), 'GEMINI_API_KEY="AIzaSyFreshDotEnvKey1234567890123456789"\n', 'utf8');

    const result = resolveGeminiApiKeyCandidates({
      appDir: tmpDir,
      cwd: tmpDir,
      processEnv: {
        GEMINI_API_KEY: 'AIzaSyHostSecretKey12345678901234567890',
        GOOGLE_API_KEY: 'AIzaSyFreshDotEnvKey1234567890123456789', // duplicate should be skipped
      },
      initialHostEnv: { GEMINI_API_KEY: 'AIzaSyHostSecretKey12345678901234567890' },
    });

    assert.equal(result.candidates.length, 3);
    assert.equal(result.candidates[0].source, 'dotenv-local');
    assert.equal(result.candidates[1].source, 'dotenv');
    assert.equal(result.candidates[2].source, 'env-gemini');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('key diagnostic helpers detect double-pasted or non-AIza keys and enrich API_KEY_INVALID messages safely', () => {
  const validShape = 'AIzaSyA12345678901234567890123456789012';
  assert.equal(formatMaskedGeminiKey(validShape), 'AIza••••9012');
  assert.equal(inspectGeminiKeyFormatHint(validShape), null);

  const doublePasted = validShape + validShape;
  assert.match(inspectGeminiKeyFormatHint(doublePasted) ?? '', /pasted twice/i);

  assert.match(inspectGeminiKeyFormatHint('sk-proj-1234567890abcdef') ?? '', /OpenAI/i);

  const diag = buildGeminiKeyDiagnosticInfo({
    apiKey: doublePasted,
    source: 'dotenv',
    resolvedFilePath: '/app/.env',
  });
  const classified = classifyGeminiApiError(
    new Error('{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}'),
    diag
  );
  assert.equal(classified.code, 'INVALID_KEY');
  assert.match(classified.message, /AIza••••9012/);
  assert.match(classified.message, /pasted twice/i);
  assert.doesNotMatch(classified.message, new RegExp(validShape));
});

test('classifyGeminiApiError catches localized API_KEY_INVALID via details[].reason and falls back on SYSTEM_INSTRUCTION 400', () => {
  const localizedInvalid = classifyGeminiApiError(
    new Error(
      '{"error":{"code":400,"message":"Clave de API no valida.","status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}'
    )
  );
  assert.equal(localizedInvalid.code, 'INVALID_KEY');
  assert.equal(localizedInvalid.httpStatus, 400);

  const unsupportedSysInstr = classifyGeminiApiError(
    new Error(
      '{"error":{"code":400,"message":"Developer instruction is not enabled for this model.","status":"INVALID_ARGUMENT"}}'
    )
  );
  assert.equal(unsupportedSysInstr.code, 'INVALID_CONFIG');
  assert.equal(unsupportedSysInstr.tryNextModel, true);
});

test('resolveWritableUserConfigDir prefers VEXORA_USER_CONFIG_DIR and Windows APPDATA over read-only Program Files', () => {
  const explicitDir = resolveWritableUserConfigDir({
    env: { VEXORA_USER_CONFIG_DIR: '/tmp/vexora-custom-config', APPDATA: 'C:\\Users\\Demo\\AppData\\Roaming' },
    platform: 'win32',
    fallbackDir: '/app',
  });
  assert.equal(explicitDir, path.resolve('/tmp/vexora-custom-config'));

  const winAppDataDir = resolveWritableUserConfigDir({
    env: { APPDATA: '/tmp/mock-appdata' },
    platform: 'win32',
    fallbackDir: '/program-files/vexora',
  });
  assert.equal(winAppDataDir, path.resolve('/tmp/mock-appdata', 'VEXORA Studio by TRGVC'));

  const linuxFallback = resolveWritableUserConfigDir({
    env: {},
    platform: 'linux',
    fallbackDir: '/tmp/vexora-linux',
  });
  assert.equal(linuxFallback, path.resolve('/tmp/vexora-linux'));
});

test('resolveGeminiApiKeyCandidates prioritizes userConfigDir .env before appDir and cwd', () => {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vexora-user-cfg-'));
  const appDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vexora-app-dir-'));
  try {
    fs.writeFileSync(path.join(userDir, '.env'), 'GEMINI_API_KEY="AIzaSyUserAppDataKey1234567890123456789"\n', 'utf8');
    fs.writeFileSync(path.join(appDir, '.env'), 'GEMINI_API_KEY="AIzaSyLegacyAppDirKey123456789012345678"\n', 'utf8');

    const result = resolveGeminiApiKeyCandidates({
      userConfigDir: userDir,
      appDir,
      cwd: appDir,
      processEnv: {},
      initialHostEnv: {},
    });

    assert.equal(result.candidates.length, 2);
    assert.equal(result.candidates[0].apiKey, 'AIzaSyUserAppDataKey1234567890123456789');
    assert.equal(result.candidates[0].resolvedFilePath, path.join(userDir, '.env'));
    assert.equal(result.candidates[1].apiKey, 'AIzaSyLegacyAppDirKey123456789012345678');
  } finally {
    fs.rmSync(userDir, { recursive: true, force: true });
    fs.rmSync(appDir, { recursive: true, force: true });
  }
});

test('upsertDotEnvGeminiKeyContent strips BOM/CR/LF injection, deduplicates keys, and preserves other entries', () => {
  const existing = '\uFEFFAPP_URL="http://127.0.0.1:3000"\r\nGEMINI_API_KEY="old1"\r\nexport GEMINI_API_KEY="old2"\r\nCUSTOM_FLAG="true"\r\n';
  const updated = upsertDotEnvGeminiKeyContent(existing, '  AIzaSyFreshSafeKey12345\r\nEVIL_VAR=injected  ');
  assert.equal(updated.sanitizedKey, 'AIzaSyFreshSafeKey12345EVIL_VAR=injected');
  assert.doesNotMatch(updated.content, /\r/);
  assert.doesNotMatch(updated.content, /\uFEFF/);
  const keyMatches = updated.content.match(/GEMINI_API_KEY=/g) ?? [];
  assert.equal(keyMatches.length, 1);
  assert.match(updated.content, /APP_URL="http:\/\/127\.0\.0\.1:3000"/);
  assert.match(updated.content, /CUSTOM_FLAG="true"/);

  const cleared = upsertDotEnvGeminiKeyContent(updated.content, '');
  assert.equal(cleared.sanitizedKey, '');
  assert.match(cleared.content, /GEMINI_API_KEY=""/);
});

test('isLocalLoopbackRequest allows local desktop loopback and blocks remote/proxied/cross-origin requests', () => {
  assert.equal(
    isLocalLoopbackRequest({
      remoteAddress: '127.0.0.1',
      host: '127.0.0.1:3000',
      origin: 'http://127.0.0.1:3000',
      method: 'POST',
    }),
    true
  );
  assert.equal(
    isLocalLoopbackRequest({
      remoteAddress: '::ffff:127.0.0.1',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      method: 'DELETE',
    }),
    true
  );
  assert.equal(
    isLocalLoopbackRequest({
      remoteAddress: '192.168.1.42',
      host: '127.0.0.1:3000',
      method: 'POST',
    }),
    false
  );
  assert.equal(
    isLocalLoopbackRequest({
      remoteAddress: '127.0.0.1',
      forwardedFor: '203.0.113.10',
      host: 'localhost:3000',
      method: 'POST',
    }),
    false
  );
  assert.equal(
    isLocalLoopbackRequest({
      remoteAddress: '127.0.0.1',
      host: 'localhost:3000',
      origin: 'https://evil.example.com',
      method: 'POST',
    }),
    false
  );
});




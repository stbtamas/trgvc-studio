import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  classifyGeminiApiError,
  getLyricsTranscriptionModelCandidates,
  parseDotEnvGeminiKey,
  parseTranscribedLyricsOutput,
  resolveGeminiApiKey,
  sanitizeGeminiApiKey,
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

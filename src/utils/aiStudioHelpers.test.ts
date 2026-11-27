import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_LIMITS,
  float32ToPcm16Base64,
  isValidFirestoreId,
  normalizeFirestoreDocId,
  normalizeImageAspectRatio,
  normalizeImageResolution,
  normalizeLiveVoiceName,
  normalizeMusicMode,
  normalizeVideoAspectRatio,
  normalizeVideoDuration,
  normalizeVideoResolution,
  pcm16Base64ToFloat32,
  resolveLyriaModel,
  sanitizeAiCreationPayload,
  sanitizeCloudProjectPayload,
  sanitizeUserProfilePayload,
  stripUndefinedDeep,
  transcriptTextToLyricCues,
  validateAiPrompt,
} from './aiStudioHelpers.ts';
import { DEFAULT_STUDIO_CONFIG } from './inspectorSections.ts';

describe('aiStudioHelpers', () => {
  it('round-trips Float32 <-> PCM16 base64 cleanly within 16-bit quantization tolerance', () => {
    const input = new Float32Array([-1, -0.5, 0, 0.25, 0.75, 0.999]);
    const encoded = float32ToPcm16Base64(input);
    const decoded = pcm16Base64ToFloat32(encoded);
    assert.equal(decoded.length, input.length);
    for (let i = 0; i < input.length; i++) {
      assert.ok(Math.abs(decoded[i] - input[i]) < 0.001, `Mismatch at ${i}: ${decoded[i]} vs ${input[i]}`);
    }
  });

  it('converts raw microphone transcript into chronological non-overlapping lyric cues', () => {
    const cues = transcriptTextToLyricCues(
      'Midnight neon pulses on the skyline. Every beat drops like thunder across the stage!',
      2.0,
      10.0
    );
    assert.ok(cues.length >= 2);
    assert.equal(cues[0].startTime, 2);
    for (let i = 0; i < cues.length; i++) {
      assert.ok(cues[i].endTime > cues[i].startTime);
      if (i > 0) {
        assert.ok(cues[i].startTime >= cues[i - 1].endTime);
      }
    }
  });

  it('resolves Lyria models and normalizes video/image/voice options', () => {
    assert.equal(resolveLyriaModel('clip'), 'lyria-3-clip-preview');
    assert.equal(resolveLyriaModel('pro'), 'lyria-3-pro-preview');
    assert.equal(normalizeMusicMode('pro'), 'pro');
    assert.equal(normalizeMusicMode('unknown'), 'clip');
    assert.equal(normalizeVideoAspectRatio('9:16'), '9:16');
    assert.equal(normalizeVideoAspectRatio('4:3'), '16:9');
    assert.equal(normalizeVideoDuration('10s'), '10s');
    assert.equal(normalizeVideoDuration('99s'), '8s');
    assert.equal(normalizeVideoResolution('1080p'), '1080p');
    assert.equal(normalizeVideoResolution('8k'), '720p');
  assert.equal(normalizeImageAspectRatio('1:1'), '1:1');
    assert.equal(normalizeImageAspectRatio('4:1'), '4:1');
    assert.equal(normalizeImageAspectRatio('8:1'), '8:1');
    assert.equal(normalizeImageAspectRatio('1:4'), '1:4');
    assert.equal(normalizeImageAspectRatio('1:8'), '1:8');
    assert.equal(normalizeImageAspectRatio('bad'), '16:9');
    assert.equal(normalizeImageResolution('2K'), '2K');
    assert.equal(normalizeImageResolution('4K'), '4K');
    assert.equal(normalizeImageResolution('bad'), '1K');
    assert.equal(normalizeLiveVoiceName('Kore'), 'Kore');
    assert.equal(normalizeLiveVoiceName('Unknown'), 'Zephyr');
  });

  it('computes 4K pixel dimensions and enhances prompts with art direction presets', async () => {
    const { getImageResolutionDimensions, buildEnhancedImagePrompt } = await import('./aiStudioHelpers.ts');
    const dims4k = getImageResolutionDimensions('16:9', '4K');
    assert.equal(dims4k.width, 3840);
    assert.equal(dims4k.height, 2160);
    assert.equal(dims4k.label, '3840×2160');

    const square4k = getImageResolutionDimensions('1:1', '4K');
    assert.equal(square4k.width, 4096);
    assert.equal(square4k.height, 4096);

    const enhanced = buildEnhancedImagePrompt('Neon skyline', 'album-4k', 'text, blur');
    assert.match(enhanced, /Neon skyline/);
    assert.match(enhanced, /Style direction:/);
    assert.match(enhanced, /Avoid: text, blur/);
  });

  it('validates AI prompts strictly', () => {
    assert.equal(validateAiPrompt('').ok, false);
    assert.equal(validateAiPrompt('   ').ok, false);
    assert.equal(validateAiPrompt('a'.repeat(2001)).ok, false);
    const okRes = validateAiPrompt('  Synthwave sunset drive  ');
    assert.equal(okRes.ok, true);
    if (okRes.ok) assert.equal(okRes.text, 'Synthwave sunset drive');
  });

  it('sanitizes Firestore payloads strictly within firebase-blueprint.json limits', () => {
    assert.equal(isValidFirestoreId('user_123-abc'), true);
    assert.equal(isValidFirestoreId('../evil$id'), false);
    assert.equal(isValidFirestoreId(normalizeFirestoreDocId('My Cool Track!! 2026')), true);

    const profile = sanitizeUserProfilePayload({
      uid: 'uid_abc123',
      displayName: 'A'.repeat(200),
      email: 'creator@example.com',
      photoURL: 'https://example.com/a.png',
    });
    assert.equal(profile.displayName.length, BLUEPRINT_LIMITS.displayNameMaxLength);

    const cues = Array.from({ length: 450 }, (_, i) => ({
      id: `c-${i}`,
      startTime: i,
      endTime: i + 0.8,
      text: 'Line',
    }));
    const project = sanitizeCloudProjectPayload({
      uid: 'uid_abc123',
      name: 'N'.repeat(180),
      config: DEFAULT_STUDIO_CONFIG,
      cues,
      markers: [],
    });
    assert.equal(project.name.length, BLUEPRINT_LIMITS.projectNameMaxLength);
    assert.equal(project.cues.length, BLUEPRINT_LIMITS.cuesMaxCount);
    assert.ok(Object.keys(project.config).length <= BLUEPRINT_LIMITS.configMaxKeys);
    assert.equal(JSON.stringify(stripUndefinedDeep({ a: 1, b: undefined })), '{"a":1}');

    const creation = sanitizeAiCreationPayload({
      uid: 'uid_abc123',
      kind: 'music',
      model: 'lyria-3-clip-preview',
      prompt: 'P'.repeat(2500),
      summary: 'S'.repeat(5000),
      aspectRatio: '16:9',
    });
    assert.equal(creation.prompt.length, BLUEPRINT_LIMITS.promptMaxLength);
    assert.equal(creation.summary.length, BLUEPRINT_LIMITS.summaryMaxLength);
  });
});

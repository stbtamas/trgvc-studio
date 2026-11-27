import type { AspectRatioId, LyricCue, TimelineMarker, VisualizerConfig } from '../types';

export type AiCreationKind = 'transcript' | 'music' | 'image' | 'video' | 'live-session';
export type MusicGenerationMode = 'clip' | 'pro';
export type VideoAspectRatio = '16:9' | '9:16';
export type ImageAspectRatio =
  | '16:9'
  | '9:16'
  | '1:1'
  | '4:3'
  | '3:4'
  | '4:1'
  | '8:1'
  | '1:4'
  | '1:8';
export type ImageResolutionOption = '1K' | '2K' | '4K';
export type LiveVoiceName = 'Zephyr' | 'Kore' | 'Puck' | 'Charon' | 'Fenrir';

export const IMAGE_ASPECT_RATIO_OPTIONS: ReadonlyArray<{
  id: ImageAspectRatio;
  label: string;
  category: 'standard' | 'panoramic';
}> = [
  { id: '16:9', label: '16:9 Widescreen', category: 'standard' },
  { id: '9:16', label: '9:16 Vertical Reels', category: 'standard' },
  { id: '1:1', label: '1:1 Album Cover', category: 'standard' },
  { id: '4:3', label: '4:3 Classic Frame', category: 'standard' },
  { id: '3:4', label: '3:4 Portrait Poster', category: 'standard' },
  { id: '4:1', label: '4:1 Ultrawide Banner', category: 'panoramic' },
  { id: '8:1', label: '8:1 Stage Ribbon', category: 'panoramic' },
  { id: '1:4', label: '1:4 Tall Strip', category: 'panoramic' },
  { id: '1:8', label: '1:8 Skyscraper Strip', category: 'panoramic' },
];

export const IMAGE_RESOLUTION_OPTIONS: ReadonlyArray<{
  id: ImageResolutionOption;
  label: string;
  subtitle: string;
}> = [
  { id: '1K', label: '1K Fast', subtitle: 'Quick iteration (~1024px)' },
  { id: '2K', label: '2K Studio', subtitle: 'Crisp HD master (~2048px)' },
  { id: '4K', label: '4K Ultra HD', subtitle: 'Print & 4K stage master (~4096px)' },
];

export interface Image4KStylePreset {
  id: string;
  name: string;
  directive: string;
}

export const IMAGE_4K_STYLE_PRESETS: readonly Image4KStylePreset[] = [
  {
    id: 'none',
    name: 'Raw Prompt',
    directive: '',
  },
  {
    id: 'album-4k',
    name: 'Album 4K',
    directive:
      'iconic vinyl album sleeve art direction, razor-sharp micro-detail, dramatic studio rim light, zero text watermark',
  },
  {
    id: 'stage-backdrop',
    name: 'Stage Light',
    directive:
      'wide architectural concert stage backdrop, atmospheric volumetric lighting, deep obsidian negative space for visualizer overlay, ultra-clean 4K render',
  },
  {
    id: 'macro-glass',
    name: 'Macro Glass',
    directive:
      'macro studio photography, caustic refraction through precision optical glass, subtle chromatic dispersion, 100mm macro lens bokeh',
  },
  {
    id: 'vinyl-retro',
    name: 'Retro Vinyl',
    directive:
      'editorial 1980s sleeve design, fine archival grain, rich halftone tonal depth, crisp high-resolution print finish',
  },
  {
    id: 'cinema-anamorphic',
    name: '35mm Film',
    directive:
      'shot on 35mm anamorphic cinema lens, subtle horizontal flare, Kodak Vision3 color science, crisp 4K film scan',
  },
  {
    id: 'minimal-arch',
    name: 'Minimal Arch',
    directive:
      'brutalist gallery lighting, serene geometric shadows, matte stone and brushed aluminum surfaces, museum-grade composition',
  },
  {
    id: 'audio-abstract',
    name: 'Sonic Fluid',
    directive:
      'sculptural liquid ferrofluid and luminous harmonic waves suspended in dark space, physically based lighting, 8K texture clarity',
  },
];

export const LIVE_VOICE_OPTIONS: ReadonlyArray<{
  id: LiveVoiceName;
  label: string;
  tone: string;
}> = [
  { id: 'Zephyr', label: 'Zephyr', tone: 'Warm & balanced studio director' },
  { id: 'Kore', label: 'Kore', tone: 'Crisp & articulate producer' },
  { id: 'Puck', label: 'Puck', tone: 'Upbeat creative collaborator' },
  { id: 'Charon', label: 'Charon', tone: 'Deep broadcast announcer' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Energetic music coach' },
];

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  idMaxLength: 128,
  displayNameMaxLength: 120,
  emailMaxLength: 254,
  photoUrlMaxLength: 512,
  projectNameMaxLength: 120,
  trackTitleMaxLength: 160,
  artistNameMaxLength: 160,
  templateMaxLength: 64,
  paletteIdMaxLength: 64,
  configMaxKeys: 80,
  cuesMaxCount: 400,
  markersMaxCount: 100,
  modelMaxLength: 80,
  promptMaxLength: 2000,
  summaryMaxLength: 4000,
  aspectRatioMaxLength: 16,
} as const;

const ALLOWED_PROJECT_ASPECT_RATIOS = new Set<AspectRatioId>(['16:9', '9:16', '1:1']);
const ALLOWED_CREATION_KINDS = new Set<AiCreationKind>([
  'transcript',
  'music',
  'image',
  'video',
  'live-session',
]);
const ALLOWED_IMAGE_ASPECT_RATIOS = new Set<ImageAspectRatio>([
  '16:9',
  '9:16',
  '1:1',
  '4:3',
  '3:4',
  '4:1',
  '8:1',
  '1:4',
  '1:8',
]);

export function isValidFirestoreId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= BLUEPRINT_LIMITS.idMaxLength &&
    BLUEPRINT_LIMITS.idPattern.test(id)
  );
}

export function normalizeFirestoreDocId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
  if (cleaned && isValidFirestoreId(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function resolveLyriaModel(mode: MusicGenerationMode): 'lyria-3-clip-preview' | 'lyria-3-pro-preview' {
  return mode === 'pro' ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';
}

export function normalizeMusicMode(raw: unknown): MusicGenerationMode {
  return raw === 'pro' ? 'pro' : 'clip';
}

export function normalizeVideoAspectRatio(raw: unknown): VideoAspectRatio {
  return raw === '9:16' ? '9:16' : '16:9';
}

export function normalizeVideoDuration(raw: unknown): string {
  if (typeof raw === 'string') {
    const match = raw.trim().match(/^(\d+)s$/);
    if (match) {
      const secs = Number(match[1]);
      if (secs >= 3 && secs <= 15) return `${secs}s`;
    }
  }
  return '8s';
}

export function normalizeVideoResolution(raw: unknown): '360p' | '720p' | '1080p' {
  if (raw === '360p' || raw === '1080p') return raw;
  return '720p';
}

export function normalizeImageAspectRatio(raw: unknown): ImageAspectRatio {
  if (typeof raw === 'string' && ALLOWED_IMAGE_ASPECT_RATIOS.has(raw as ImageAspectRatio)) {
    return raw as ImageAspectRatio;
  }
  return '16:9';
}

export function normalizeImageResolution(raw: unknown): ImageResolutionOption {
  if (raw === '4K' || raw === '2K' || raw === '1K') return raw;
  return '1K';
}

export function getImageResolutionDimensions(
  aspectRatio: ImageAspectRatio,
  imageSize: ImageResolutionOption
): { width: number; height: number; megapixels: number; label: string } {
  const [rw, rh] = aspectRatio.split(':').map(Number);
  const scale = imageSize === '4K' ? 4 : imageSize === '2K' ? 2 : 1;
  const baseLong = 1024 * scale;
  let width: number;
  let height: number;
  if (rw === rh) {
    width = baseLong;
    height = baseLong;
  } else if (rw > rh) {
    // 16:9 at 4K aligns closely to 3840x2160 / 4096x2304 target class
    const targetLong = aspectRatio === '16:9' && imageSize === '4K' ? 3840 : baseLong;
    width = Math.round(targetLong / 16) * 16;
    height = Math.max(64, Math.round((width * (rh / rw)) / 16) * 16);
  } else {
    const targetLong = aspectRatio === '9:16' && imageSize === '4K' ? 3840 : baseLong;
    height = Math.round(targetLong / 16) * 16;
    width = Math.max(64, Math.round((height * (rw / rh)) / 16) * 16);
  }
  const megapixels = Number(((width * height) / 1_000_000).toFixed(1));
  return { width, height, megapixels, label: `${width}×${height}` };
}

export function buildEnhancedImagePrompt(
  basePrompt: string,
  stylePresetId: string,
  avoidPrompt = ''
): string {
  const trimmed = basePrompt.trim();
  if (!trimmed) return '';
  const preset = IMAGE_4K_STYLE_PRESETS.find((p) => p.id === stylePresetId);
  const parts = [trimmed];
  if (preset && preset.directive) {
    parts.push(`Style direction: ${preset.directive}`);
  }
  const cleanAvoid = avoidPrompt.trim();
  if (cleanAvoid) {
    parts.push(`Avoid: ${cleanAvoid}`);
  }
  return parts.join('. ').slice(0, BLUEPRINT_LIMITS.promptMaxLength);
}

export function normalizeLiveVoiceName(raw: unknown): LiveVoiceName {
  if (
    raw === 'Zephyr' ||
    raw === 'Kore' ||
    raw === 'Puck' ||
    raw === 'Charon' ||
    raw === 'Fenrir'
  ) {
    return raw;
  }
  return 'Zephyr';
}

export function validateAiPrompt(
  prompt: unknown,
  maxLength: number = BLUEPRINT_LIMITS.promptMaxLength
): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof prompt !== 'string') {
    return { ok: false, error: 'Prompt must be a text string.' };
  }
  const trimmed = prompt.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a prompt before generating.' };
  }
  if (trimmed.length > maxLength) {
    return {
      ok: false,
      error: `Prompt exceeds the ${maxLength.toLocaleString()}-character limit.`,
    };
  }
  return { ok: true, text: trimmed };
}

/**
 * Strip undefined values deeply so Firestore never rejects writes containing `undefined`.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export interface SanitizedUserProfilePayload {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
}

export function sanitizeUserProfilePayload(input: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}): SanitizedUserProfilePayload {
  const uid = input.uid.trim().slice(0, BLUEPRINT_LIMITS.idMaxLength);
  if (!isValidFirestoreId(uid)) {
    throw new Error('Invalid authenticated user ID.');
  }
  const email = (input.email ?? '').trim().slice(0, BLUEPRINT_LIMITS.emailMaxLength);
  if (email.length < 3) {
    throw new Error('Authenticated Google account must have a valid email address.');
  }
  return {
    uid,
    displayName: (input.displayName ?? '').trim().slice(0, BLUEPRINT_LIMITS.displayNameMaxLength),
    email,
    photoURL: (input.photoURL ?? '').trim().slice(0, BLUEPRINT_LIMITS.photoUrlMaxLength),
  };
}

export interface SanitizedCloudProjectPayload {
  uid: string;
  name: string;
  trackTitle: string;
  artistName: string;
  aspectRatio: AspectRatioId;
  template: string;
  paletteId: string;
  config: Record<string, unknown>;
  cues: Array<{ id: string; startTime: number; endTime: number; text: string }>;
  markers: Array<{ id: string; timeSec: number; label: string }>;
}

export function sanitizeCloudProjectPayload(input: {
  uid: string;
  name: string;
  config: VisualizerConfig;
  cues: LyricCue[];
  markers: TimelineMarker[];
}): SanitizedCloudProjectPayload {
  const uid = input.uid.trim().slice(0, BLUEPRINT_LIMITS.idMaxLength);
  if (!isValidFirestoreId(uid)) {
    throw new Error('Invalid user ID for cloud project.');
  }

  const name = input.name.trim().slice(0, BLUEPRINT_LIMITS.projectNameMaxLength) || 'Untitled Project';
  const trackTitle = (input.config.trackTitle ?? '').trim().slice(0, BLUEPRINT_LIMITS.trackTitleMaxLength);
  const artistName = (input.config.artistName ?? '').trim().slice(0, BLUEPRINT_LIMITS.artistNameMaxLength);
  const aspectRatio: AspectRatioId = ALLOWED_PROJECT_ASPECT_RATIOS.has(input.config.aspectRatio)
    ? input.config.aspectRatio
    : '16:9';
  const template = (input.config.template || 'bar-spectrum').slice(0, BLUEPRINT_LIMITS.templateMaxLength);
  const paletteId = (input.config.paletteId || 'obsidian-cyan').slice(0, BLUEPRINT_LIMITS.paletteIdMaxLength);

  // Build bounded plain map of config keys (strictly <= 80 keys, no undefined values)
  const rawConfig = stripUndefinedDeep(input.config) as unknown as Record<string, unknown>;
  const boundedConfig: Record<string, unknown> = {};
  const entries = Object.entries(rawConfig).slice(0, BLUEPRINT_LIMITS.configMaxKeys);
  for (const [k, v] of entries) {
    boundedConfig[k] = v;
  }

  const boundedCues = input.cues.slice(0, BLUEPRINT_LIMITS.cuesMaxCount).map((cue, idx) => ({
    id: (cue.id || `cue-${idx}`).slice(0, 64),
    startTime: Number.isFinite(cue.startTime) ? Math.max(0, Number(cue.startTime.toFixed(3))) : 0,
    endTime: Number.isFinite(cue.endTime) ? Math.max(0, Number(cue.endTime.toFixed(3))) : 1,
    text: (cue.text ?? '').slice(0, 320),
  }));

  const boundedMarkers = input.markers.slice(0, BLUEPRINT_LIMITS.markersMaxCount).map((m, idx) => ({
    id: (m.id || `m-${idx}`).slice(0, 64),
    timeSec: Number.isFinite(m.timeSec) ? Math.max(0, Number(m.timeSec.toFixed(3))) : 0,
    label: (m.label ?? 'Marker').slice(0, 80),
  }));

  return {
    uid,
    name,
    trackTitle,
    artistName,
    aspectRatio,
    template,
    paletteId,
    config: boundedConfig,
    cues: boundedCues,
    markers: boundedMarkers,
  };
}

export interface SanitizedAiCreationPayload {
  uid: string;
  kind: AiCreationKind;
  model: string;
  prompt: string;
  summary: string;
  aspectRatio: string;
}

export function sanitizeAiCreationPayload(input: {
  uid: string;
  kind: AiCreationKind;
  model: string;
  prompt: string;
  summary?: string;
  aspectRatio?: string;
}): SanitizedAiCreationPayload {
  const uid = input.uid.trim().slice(0, BLUEPRINT_LIMITS.idMaxLength);
  if (!isValidFirestoreId(uid)) {
    throw new Error('Invalid user ID for AI creation log.');
  }
  const kind: AiCreationKind = ALLOWED_CREATION_KINDS.has(input.kind) ? input.kind : 'transcript';
  const model = (input.model || 'gemini').trim().slice(0, BLUEPRINT_LIMITS.modelMaxLength);
  const prompt = (input.prompt || 'Studio session').trim().slice(0, BLUEPRINT_LIMITS.promptMaxLength);
  const summary = (input.summary ?? '').trim().slice(0, BLUEPRINT_LIMITS.summaryMaxLength);
  const aspectRatio = (input.aspectRatio ?? '').trim().slice(0, BLUEPRINT_LIMITS.aspectRatioMaxLength);

  return { uid, kind, model, prompt, summary, aspectRatio };
}

/**
 * Convert Float32 mono audio samples (-1..1) into base64-encoded 16-bit little-endian PCM
 * for Gemini Live API (`audio/pcm;rate=16000`).
 */
export function float32ToPcm16Base64(samples: Float32Array): string {
  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    view.setInt16(i * 2, int16, true);
  }
  const bytes = new Uint8Array(buffer);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Decode base64-encoded 16-bit little-endian PCM (24kHz from Gemini Live API)
 * into normalized Float32 samples (-1..1) for Web Audio playback.
 */
export function pcm16Base64ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  let bytes: Uint8Array;
  if (typeof Buffer !== 'undefined') {
    bytes = new Uint8Array(Buffer.from(base64, 'base64'));
  } else {
    const binary = atob(base64);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  }
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

/**
 * Convert raw microphone transcript text into clean chronological LyricCue lines
 * so users can insert dictated or recorded vocals straight into VEXORA Studio's timeline.
 */
export function transcriptTextToLyricCues(
  rawText: string,
  startAtSec = 0,
  totalDurationSec?: number
): LyricCue[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Split by newlines or sentence punctuation into readable 3-10 word lyric cues
  const rawSegments = normalized
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const lines: string[] = [];
  for (const seg of rawSegments) {
    const words = seg.split(/\s+/).filter(Boolean);
    if (words.length <= 9) {
      lines.push(words.join(' '));
    } else {
      for (let i = 0; i < words.length; i += 7) {
        lines.push(words.slice(i, i + 7).join(' '));
      }
    }
  }

  if (lines.length === 0) return [];
  const baseStart = Math.max(0, startAtSec);
  const totalSpan =
    totalDurationSec && Number.isFinite(totalDurationSec) && totalDurationSec > 0.5
      ? totalDurationSec
      : Math.max(lines.length * 2.6, 3);
  const perLine = Math.max(0.8, totalSpan / lines.length);

  return lines.map((text, idx) => {
    const startTime = Number((baseStart + idx * perLine).toFixed(2));
    const endTime = Number((baseStart + (idx + 1) * perLine - 0.05).toFixed(2));
    return {
      id: `mic-cue-${Date.now().toString(36)}-${idx}`,
      startTime,
      endTime: Math.max(startTime + 0.4, endTime),
      text,
    };
  });
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

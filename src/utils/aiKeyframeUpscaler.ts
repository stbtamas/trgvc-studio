import type { AspectRatioId } from '../types';
import { IMAGE_4K_STYLE_PRESETS } from './aiStudioHelpers';

export type AiUpscaleModelId =
  | 'gemini-nano-banana-2.1'
  | 'gemini-3-pro-image'
  | 'gemini-3.1-flash-lite-image';

export type AiUpscaleKeyframeCount = 1 | 3 | 5;
export type AiUpscaleCompositeMode = 'cinematic-base' | 'optical-detail';

export interface AiUpscaleModelSpec {
  id: AiUpscaleModelId;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
  supportsNative4kSize: boolean;
  estSecPerKeyframe: number;
}

export const AI_UPSCALE_MODELS: readonly AiUpscaleModelSpec[] = [
  {
    id: 'gemini-nano-banana-2.1',
    label: 'Nano Banana 2.1',
    shortLabel: 'NB 2.1 (4K)',
    badge: '4K Native',
    description: 'AI Image Lab 4K master model with sharp geometric fidelity and studio lighting.',
    supportsNative4kSize: true,
    estSecPerKeyframe: 8.5,
  },
  {
    id: 'gemini-3-pro-image',
    label: 'Nano Banana Pro',
    shortLabel: 'Pro (4K)',
    badge: '4K Detail',
    description: 'High-detail 4K reconstruction tuned for rich textures and luminous highlights.',
    supportsNative4kSize: true,
    estSecPerKeyframe: 10.5,
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    label: 'Flash Lite Image',
    shortLabel: 'Flash Lite',
    badge: 'Fast Pass',
    description: 'Low-latency AI Image Lab model for rapid keyframe enhancement passes.',
    supportsNative4kSize: false,
    estSecPerKeyframe: 4.5,
  },
] as const;

export const AI_UPSCALE_KEYFRAME_COUNT_OPTIONS: ReadonlyArray<{
  count: AiUpscaleKeyframeCount;
  label: string;
  hint: string;
}> = [
  { count: 1, label: '1 Hero', hint: 'Peak beat anchor' },
  { count: 3, label: '3 Dynamic', hint: 'Intro · Peak · Climax' },
  { count: 5, label: '5 Cinema', hint: 'Full timeline sweep' },
];

export interface AiKeyframeUpscaleSettings {
  enabled: boolean;
  model: AiUpscaleModelId;
  keyframeCount: AiUpscaleKeyframeCount;
  stylePresetId: string;
  compositeMode: AiUpscaleCompositeMode;
  blendStrength: number; // 0.25 .. 1.0
  customDirective: string;
}

export const DEFAULT_AI_KEYFRAME_UPSCALE_SETTINGS: AiKeyframeUpscaleSettings = {
  enabled: false,
  model: 'gemini-nano-banana-2.1',
  keyframeCount: 3,
  stylePresetId: 'stage-backdrop',
  compositeMode: 'optical-detail',
  blendStrength: 0.72,
  customDirective: '',
};

export interface VisualizerKeyframePlanItem {
  index: number;
  timeSec: number;
  normalizedPos: number;
  energyScore: number;
  label: string;
}

export interface TemporalKeyframeBlend {
  primaryIndex: number;
  secondaryIndex: number | null;
  secondaryWeight: number;
}

export interface UpscaledKeyframePlate {
  timeSec: number;
  source: CanvasImageSource;
}

export function normalizeAiUpscaleModel(raw: unknown): AiUpscaleModelId {
  if (
    raw === 'gemini-nano-banana-2.1' ||
    raw === 'gemini-3-pro-image' ||
    raw === 'gemini-3.1-flash-lite-image'
  ) {
    return raw;
  }
  return 'gemini-nano-banana-2.1';
}

export function getAiUpscaleModelSpec(model: AiUpscaleModelId): AiUpscaleModelSpec {
  return AI_UPSCALE_MODELS.find((m) => m.id === model) ?? AI_UPSCALE_MODELS[0];
}

export function modelSupportsNative4kImageSize(model: AiUpscaleModelId): boolean {
  return getAiUpscaleModelSpec(model).supportsNative4kSize;
}

export function resolveAiUpscaleImageConfig(
  model: AiUpscaleModelId,
  aspectRatio: AspectRatioId
): { aspectRatio: AspectRatioId; imageSize?: '4K' } {
  const safeAspect: AspectRatioId =
    aspectRatio === '9:16' || aspectRatio === '1:1' ? aspectRatio : '16:9';
  if (modelSupportsNative4kImageSize(model)) {
    return { aspectRatio: safeAspect, imageSize: '4K' };
  }
  return { aspectRatio: safeAspect };
}

export function clampUpscaleBlendStrength(raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_AI_KEYFRAME_UPSCALE_SETTINGS.blendStrength;
  return Number(Math.max(0.2, Math.min(1, raw)).toFixed(2));
}

export function getKeyframeCaptureDimensions(aspectRatio: AspectRatioId): {
  width: number;
  height: number;
} {
  if (aspectRatio === '9:16') {
    return { width: 576, height: 1024 };
  }
  if (aspectRatio === '1:1') {
    return { width: 1024, height: 1024 };
  }
  return { width: 1024, height: 576 };
}

/**
 * Estimates additional wall-clock seconds required for the AI 4K keyframe post-processing
 * phase before final video rendering & encoding starts.
 */
export function estimateAiUpscaleOverheadSec(settings: AiKeyframeUpscaleSettings): number {
  if (!settings.enabled) return 0;
  const spec = getAiUpscaleModelSpec(settings.model);
  const count = Math.max(1, Math.min(5, Math.round(settings.keyframeCount)));
  return Number((spec.estSecPerKeyframe * count).toFixed(1));
}

function measurePcmWindowRms(
  samples: Float32Array,
  sampleRate: number,
  centerTimeSec: number,
  windowSec = 0.14
): number {
  if (samples.length === 0 || sampleRate <= 0) return 0;
  const half = Math.max(64, Math.floor((windowSec * sampleRate) / 2));
  const centerIdx = Math.floor(centerTimeSec * sampleRate);
  const start = Math.max(0, centerIdx - half);
  const end = Math.min(samples.length, centerIdx + half);
  if (end <= start) return 0;
  let sumSq = 0;
  const step = Math.max(1, Math.floor((end - start) / 256));
  let count = 0;
  for (let i = start; i < end; i += step) {
    const v = samples[i];
    sumSq += v * v;
    count += 1;
  }
  return count > 0 ? Math.sqrt(sumSq / count) : 0;
}

/**
 * Deterministically plans representative visualizer keyframes across [clipStart, clipEnd].
 * When PCM audio samples are supplied, each segment snaps to its peak-energy beat moment
 * so AI 4K post-processing captures vibrant, active visualizer geometry rather than silence.
 */
export function selectVisualizerKeyframeTimestamps(input: {
  clipStart: number;
  clipEnd: number;
  count: AiUpscaleKeyframeCount;
  samples?: Float32Array | null;
  sampleRate?: number;
}): VisualizerKeyframePlanItem[] {
  const safeStart = Number.isFinite(input.clipStart) ? Math.max(0, input.clipStart) : 0;
  const rawEnd = Number.isFinite(input.clipEnd) ? input.clipEnd : safeStart + 1;
  const safeEnd = Math.max(safeStart + 0.5, rawEnd);
  const span = safeEnd - safeStart;
  const count = input.count === 1 ? 1 : input.count === 5 ? 5 : 3;
  const hasPcm = Boolean(input.samples && input.samples.length > 0 && (input.sampleRate ?? 0) > 0);

  const labelFor = (idx: number, total: number): string => {
    if (total === 1) return 'Peak Hero';
    if (total === 3) {
      return idx === 0 ? 'Opening' : idx === 1 ? 'Peak Energy' : 'Climax';
    }
    const labels = ['Intro', 'Build', 'Peak', 'Bridge', 'Outro'];
    return labels[idx] ?? `Key #${idx + 1}`;
  };

  const results: VisualizerKeyframePlanItem[] = [];

  for (let i = 0; i < count; i++) {
    const bucketStart =
      count === 1
        ? safeStart + span * 0.2
        : safeStart + (span * i) / count + span * 0.04;
    const bucketEnd =
      count === 1
        ? safeStart + span * 0.8
        : safeStart + (span * (i + 1)) / count - span * 0.04;

    const fallbackTime = (bucketStart + bucketEnd) / 2;
    let bestTime = fallbackTime;
    let bestRawRms = 0;

    if (hasPcm && input.samples && input.sampleRate) {
      const bucketSpan = Math.max(0.1, bucketEnd - bucketStart);
      const coarseProbes = Math.min(120, Math.max(32, Math.ceil(bucketSpan / 0.08)));
      const coarseStep = coarseProbes > 1 ? bucketSpan / (coarseProbes - 1) : bucketSpan;
      const topCandidates: Array<{ t: number; rms: number }> = [];

      for (let p = 0; p < coarseProbes; p++) {
        const ratio = coarseProbes > 1 ? p / (coarseProbes - 1) : 0.5;
        const t = bucketStart + bucketSpan * ratio;
        const rms = measurePcmWindowRms(input.samples, input.sampleRate, t, 0.12);
        if (rms > 0) {
          topCandidates.push({ t, rms });
        }
      }

      topCandidates.sort((a, b) => b.rms - a.rms);
      const refineCenters = topCandidates.slice(0, 6);
      for (const cand of refineCenters) {
        const fineStart = Math.max(bucketStart, cand.t - coarseStep);
        const fineEnd = Math.min(bucketEnd, cand.t + coarseStep);
        const fineSteps = 9;
        for (let f = 0; f < fineSteps; f++) {
          const ft = fineStart + ((fineEnd - fineStart) * f) / (fineSteps - 1);
          const rms = measurePcmWindowRms(input.samples, input.sampleRate, ft, 0.1);
          if (rms > bestRawRms + 0.001) {
            bestRawRms = rms;
            bestTime = ft;
          }
        }
      }
    }

    const clampedTime = Number(
      Math.max(safeStart, Math.min(safeEnd, bestTime)).toFixed(2)
    );
    const normalizedPos = Number(
      Math.max(0, Math.min(1, (clampedTime - safeStart) / span)).toFixed(3)
    );
    const normalizedEnergy = Math.min(1, bestRawRms * 1.45);

    results.push({
      index: i,
      timeSec: clampedTime,
      normalizedPos,
      energyScore: Number(normalizedEnergy.toFixed(3)),
      label: labelFor(i, count),
    });
  }

  return results;
}

/**
 * Builds the image-to-image 4K post-processing prompt sent to the AI Image Lab model.
 * Preserves the exact visualizer composition, color palette, and alignment while elevating
 * surface clarity, anti-aliased edge fidelity, and volumetric 4K studio depth.
 */
export function buildKeyframeUpscalePrompt(input: {
  templateName: string;
  paletteName?: string;
  trackTitle?: string;
  stylePresetId: string;
  compositeMode: AiUpscaleCompositeMode;
  customDirective?: string;
  targetWidth: number;
  targetHeight: number;
}): string {
  const preset = IMAGE_4K_STYLE_PRESETS.find((p) => p.id === input.stylePresetId);
  const parts: string[] = [
    `Post-process and upscale this ${input.templateName} audio visualizer keyframe to native ultra-sharp 4K (${input.targetWidth}x${input.targetHeight}) broadcast cinema quality.`,
    'Strictly preserve the exact layout, center position, geometric proportions, horizon alignment, and primary color palette of the input visualizer frame so it aligns seamlessly with animated frames.',
    input.compositeMode === 'optical-detail'
      ? 'Enhance crisp edge micro-detail, smooth anti-aliased light gradients, subtle optical volumetric bloom, and deep dark-stage contrast without shifting or distorting the waveform geometry.'
      : 'Transform the stage atmosphere into a cohesive, ultra-clean 4K studio backdrop with refined volumetric light beams, deep obsidian tonal richness, and razor-sharp micro-texture while keeping the visualizer silhouette centered and recognizable.',
    'Do not add any text, letters, logos, captions, borders, frames, or watermarks.',
  ];

  if (input.paletteName?.trim()) {
    parts.push(`Maintain color harmony matching "${input.paletteName.trim()}".`);
  }

  if (preset && preset.directive) {
    parts.push(`Art direction: ${preset.directive}.`);
  }

  const extra = (input.customDirective ?? '').trim();
  if (extra) {
    parts.push(`Additional finishing notes: ${extra.slice(0, 260)}.`);
  }

  return parts.join(' ');
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes smooth temporal interpolation weights between the nearest surrounding
 * AI-upscaled 4K keyframes for any video timestamp `timeSec`.
 */
export function resolveTemporalKeyframeBlend(
  timeSec: number,
  keyframeTimesSec: readonly number[]
): TemporalKeyframeBlend {
  if (keyframeTimesSec.length === 0) {
    return { primaryIndex: -1, secondaryIndex: null, secondaryWeight: 0 };
  }
  if (keyframeTimesSec.length === 1 || timeSec <= keyframeTimesSec[0]) {
    return { primaryIndex: 0, secondaryIndex: null, secondaryWeight: 0 };
  }
  const lastIdx = keyframeTimesSec.length - 1;
  if (timeSec >= keyframeTimesSec[lastIdx]) {
    return { primaryIndex: lastIdx, secondaryIndex: null, secondaryWeight: 0 };
  }

  for (let i = 0; i < lastIdx; i++) {
    const t0 = keyframeTimesSec[i];
    const t1 = keyframeTimesSec[i + 1];
    if (timeSec >= t0 && timeSec <= t1) {
      const weight = smoothstep(t0, t1, timeSec);
      if (weight <= 0.001) {
        return { primaryIndex: i, secondaryIndex: null, secondaryWeight: 0 };
      }
      if (weight >= 0.999) {
        return { primaryIndex: i + 1, secondaryIndex: null, secondaryWeight: 0 };
      }
      return {
        primaryIndex: i,
        secondaryIndex: i + 1,
        secondaryWeight: Number(weight.toFixed(4)),
      };
    }
  }

  return { primaryIndex: lastIdx, secondaryIndex: null, secondaryWeight: 0 };
}

/**
 * Composites temporally crossfaded AI-upscaled 4K keyframe plates onto an export 2D canvas
 * (works identically on main-thread HTMLCanvasElement and OffscreenCanvas inside workers).
 */
export function compositeUpscaledKeyframePlate(input: {
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  width: number;
  height: number;
  keyframes: readonly UpscaledKeyframePlate[];
  timeSec: number;
  compositeMode: AiUpscaleCompositeMode;
  blendStrength: number;
  beatBoost?: number;
}): boolean {
  const { ctx, width, height, keyframes, timeSec, compositeMode } = input;
  if (!keyframes || keyframes.length === 0) return false;

  const times = keyframes.map((k) => k.timeSec);
  const blend = resolveTemporalKeyframeBlend(timeSec, times);
  if (blend.primaryIndex < 0) return false;

  const primary = keyframes[blend.primaryIndex];
  if (!primary) return false;

  const strength = clampUpscaleBlendStrength(input.blendStrength);
  const beatBoost = Math.max(0, Math.min(0.18, (input.beatBoost ?? 0) * 0.12));

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (compositeMode === 'optical-detail') {
    // Additive optical screen blend preserves live beat-locked motion while infusing 4K AI lighting & micro-detail
    const baseAlpha = Math.min(0.88, strength * 0.68 + beatBoost);
    ctx.globalCompositeOperation = 'screen';

    ctx.globalAlpha = baseAlpha * (1 - blend.secondaryWeight);
    ctx.drawImage(primary.source, 0, 0, width, height);

    if (blend.secondaryIndex !== null && blend.secondaryWeight > 0.001) {
      const secondary = keyframes[blend.secondaryIndex];
      if (secondary) {
        ctx.globalAlpha = baseAlpha * blend.secondaryWeight;
        ctx.drawImage(secondary.source, 0, 0, width, height);
      }
    }
  } else {
    // Cinematic 4K Base: crossfades upscaled 4K studio plates softly over the rendered backdrop
    const baseAlpha = Math.min(0.92, strength * 0.78);
    ctx.globalCompositeOperation = 'source-over';

    ctx.globalAlpha = baseAlpha * (1 - blend.secondaryWeight);
    ctx.drawImage(primary.source, 0, 0, width, height);

    if (blend.secondaryIndex !== null && blend.secondaryWeight > 0.001) {
      const secondary = keyframes[blend.secondaryIndex];
      if (secondary) {
        ctx.globalAlpha = baseAlpha * blend.secondaryWeight;
        ctx.drawImage(secondary.source, 0, 0, width, height);
      }
    }
  }

  ctx.restore();
  return true;
}

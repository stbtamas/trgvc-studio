export type AiUpscaleAspectPreset =
  | '16:9'
  | '9:16'
  | 'original'
  | '1:1'
  | '4:3'
  | '3:4'
  | 'custom';

export type AiUpscaleResolutionPreset =
  | '720p'
  | '1080p'
  | '1440p'
  | '2160p'
  | 'custom';

export type AiUpscaleFitMode = 'cover' | 'contain' | 'stretch';

export type AiUpscaleGeminiImageSize = '1K' | '2K' | '4K';

export type AiUpscaleSupportedGeminiAspect =
  | '16:9'
  | '9:16'
  | '1:1'
  | '4:3'
  | '3:4'
  | '4:1'
  | '8:1'
  | '1:4'
  | '1:8';

export type AiUpscaleStyleMode =
  | 'photo-realism'
  | 'portrait-studio'
  | 'album-artwork'
  | 'sharp-typography';

export const AI_UPSCALE_MIN_DIMENSION = 64;
export const AI_UPSCALE_MAX_DIMENSION = 7680;

export const AI_UPSCALE_ASPECT_OPTIONS: ReadonlyArray<{
  id: AiUpscaleAspectPreset;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: '16:9',
    label: '16:9 Landscape',
    shortLabel: '16:9',
    description: 'Widescreen HD / 4K video, YouTube, desktop wallpaper',
  },
  {
    id: '9:16',
    label: '9:16 Vertical',
    shortLabel: '9:16',
    description: 'Vertical Shorts, Reels, TikTok, mobile wallpaper',
  },
  {
    id: 'original',
    label: 'Keep Original',
    shortLabel: 'Original',
    description: 'Preserve source image proportions exactly',
  },
  {
    id: '1:1',
    label: '1:1 Square',
    shortLabel: '1:1',
    description: 'Album cover art & square social posts',
  },
  {
    id: '4:3',
    label: '4:3 Classic',
    shortLabel: '4:3',
    description: 'Classic photography & display frame',
  },
  {
    id: '3:4',
    label: '3:4 Portrait',
    shortLabel: '3:4',
    description: 'Editorial portrait & poster ratio',
  },
  {
    id: 'custom',
    label: 'Free Custom',
    shortLabel: 'Free Size',
    description: 'Set any custom pixel width & height freely',
  },
];

export const AI_UPSCALE_RESOLUTION_TIERS: ReadonlyArray<{
  id: Exclude<AiUpscaleResolutionPreset, 'custom'>;
  label: string;
  shortEdgePx: number;
  badge: string;
}> = [
  { id: '720p', label: '720p', shortEdgePx: 720, badge: 'HD' },
  { id: '1080p', label: '1080p', shortEdgePx: 1080, badge: 'FHD' },
  { id: '1440p', label: '1440p', shortEdgePx: 1440, badge: 'QHD' },
  { id: '2160p', label: '2160p', shortEdgePx: 2160, badge: '4K' },
];

const EXACT_STANDARD_PRESET_DIMENSIONS: Record<
  '16:9' | '9:16' | '1:1' | '4:3' | '3:4',
  Record<Exclude<AiUpscaleResolutionPreset, 'custom'>, { width: number; height: number }>
> = {
  '16:9': {
    '720p': { width: 1280, height: 720 },
    '1080p': { width: 1920, height: 1080 },
    '1440p': { width: 2560, height: 1440 },
    '2160p': { width: 3840, height: 2160 },
  },
  '9:16': {
    '720p': { width: 720, height: 1280 },
    '1080p': { width: 1080, height: 1920 },
    '1440p': { width: 1440, height: 2560 },
    '2160p': { width: 2160, height: 3840 },
  },
  '1:1': {
    '720p': { width: 720, height: 720 },
    '1080p': { width: 1080, height: 1080 },
    '1440p': { width: 1440, height: 1440 },
    '2160p': { width: 2160, height: 2160 },
  },
  '4:3': {
    '720p': { width: 960, height: 720 },
    '1080p': { width: 1440, height: 1080 },
    '1440p': { width: 1920, height: 1440 },
    '2160p': { width: 2880, height: 2160 },
  },
  '3:4': {
    '720p': { width: 720, height: 960 },
    '1080p': { width: 1080, height: 1440 },
    '1440p': { width: 1440, height: 1920 },
    '2160p': { width: 2160, height: 2880 },
  },
};

const GEMINI_ASPECT_RATIOS: ReadonlyArray<{
  id: AiUpscaleSupportedGeminiAspect;
  ratio: number;
}> = [
  { id: '16:9', ratio: 16 / 9 },
  { id: '9:16', ratio: 9 / 16 },
  { id: '1:1', ratio: 1 },
  { id: '4:3', ratio: 4 / 3 },
  { id: '3:4', ratio: 3 / 4 },
  { id: '4:1', ratio: 4 },
  { id: '1:4', ratio: 0.25 },
  { id: '8:1', ratio: 8 },
  { id: '1:8', ratio: 0.125 },
];

export function clampUpscaleDimension(value: number, fallback = 1080): number {
  if (!Number.isFinite(value) || value <= 0) {
    return Math.max(AI_UPSCALE_MIN_DIMENSION, Math.min(AI_UPSCALE_MAX_DIMENSION, Math.round(fallback)));
  }
  return Math.max(AI_UPSCALE_MIN_DIMENSION, Math.min(AI_UPSCALE_MAX_DIMENSION, Math.round(value)));
}

export function pickClosestSupportedGeminiAspect(
  width: number,
  height: number
): AiUpscaleSupportedGeminiAspect {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const targetRatio = safeW / safeH;

  let best: AiUpscaleSupportedGeminiAspect = '16:9';
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const candidate of GEMINI_ASPECT_RATIOS) {
    // Log-space distance is symmetric for portrait vs landscape ratios
    const delta = Math.abs(Math.log(targetRatio / candidate.ratio));
    if (delta < bestDelta) {
      bestDelta = delta;
      best = candidate.id;
    }
  }
  return best;
}

export function pickGeminiImageSizeForTarget(
  targetWidth: number,
  targetHeight: number,
  resolutionPreset?: AiUpscaleResolutionPreset
): AiUpscaleGeminiImageSize {
  if (resolutionPreset === '2160p' || resolutionPreset === '1440p') {
    return '4K';
  }
  if (resolutionPreset === '1080p') {
    return '2K';
  }
  if (resolutionPreset === '720p') {
    return '2K';
  }
  const maxEdge = Math.max(targetWidth, targetHeight);
  if (maxEdge > 2048) return '4K';
  if (maxEdge > 1100) return '2K';
  return '1K';
}

export interface ComputeUpscaleTargetInput {
  sourceWidth: number;
  sourceHeight: number;
  aspectPreset: AiUpscaleAspectPreset;
  resolutionPreset: AiUpscaleResolutionPreset;
  customWidth?: number;
  customHeight?: number;
}

export interface UpscaleTargetSpec {
  targetWidth: number;
  targetHeight: number;
  geminiAspectRatio: AiUpscaleSupportedGeminiAspect;
  geminiImageSize: AiUpscaleGeminiImageSize;
  isAspectRatioChanged: boolean;
  megapixels: string;
  dimensionsLabel: string;
  aspectLabel: string;
}

export function computeUpscaleTargetSpec(input: ComputeUpscaleTargetInput): UpscaleTargetSpec {
  const srcW = Math.max(16, Math.round(input.sourceWidth || 1280));
  const srcH = Math.max(16, Math.round(input.sourceHeight || 720));
  const srcRatio = srcW / srcH;

  let targetWidth: number;
  let targetHeight: number;

  if (input.aspectPreset === 'custom' || input.resolutionPreset === 'custom') {
    targetWidth = clampUpscaleDimension(input.customWidth ?? srcW, srcW);
    targetHeight = clampUpscaleDimension(input.customHeight ?? srcH, srcH);
  } else if (input.aspectPreset === 'original') {
    const tier =
      AI_UPSCALE_RESOLUTION_TIERS.find((t) => t.id === input.resolutionPreset) ??
      AI_UPSCALE_RESOLUTION_TIERS[1];
    const shortEdge = tier.shortEdgePx;
    if (srcW >= srcH) {
      targetHeight = clampUpscaleDimension(shortEdge, shortEdge);
      targetWidth = clampUpscaleDimension(Math.round(targetHeight * srcRatio), shortEdge);
    } else {
      targetWidth = clampUpscaleDimension(shortEdge, shortEdge);
      targetHeight = clampUpscaleDimension(Math.round(targetWidth / srcRatio), shortEdge);
    }
    // Keep even pixel dimensions for clean video/photo codecs
    targetWidth = Math.min(AI_UPSCALE_MAX_DIMENSION, targetWidth + (targetWidth % 2));
    targetHeight = Math.min(AI_UPSCALE_MAX_DIMENSION, targetHeight + (targetHeight % 2));
  } else {
    const exact = EXACT_STANDARD_PRESET_DIMENSIONS[input.aspectPreset][input.resolutionPreset];
    targetWidth = exact.width;
    targetHeight = exact.height;
  }

  const targetRatio = targetWidth / Math.max(1, targetHeight);
  const ratioDiff = Math.abs(targetRatio - srcRatio) / Math.max(0.01, srcRatio);
  const isAspectRatioChanged = ratioDiff > 0.045;

  const geminiAspectRatio =
    input.aspectPreset === '16:9' ||
    input.aspectPreset === '9:16' ||
    input.aspectPreset === '1:1' ||
    input.aspectPreset === '4:3' ||
    input.aspectPreset === '3:4'
      ? input.aspectPreset
      : pickClosestSupportedGeminiAspect(targetWidth, targetHeight);

  const geminiImageSize = pickGeminiImageSizeForTarget(
    targetWidth,
    targetHeight,
    input.aspectPreset === 'custom' ? 'custom' : input.resolutionPreset
  );

  const mpValue = (targetWidth * targetHeight) / 1_000_000;
  const megapixels = mpValue >= 10 ? mpValue.toFixed(1) : mpValue.toFixed(mpValue < 1 ? 2 : 1);

  const aspectLabel =
    input.aspectPreset === 'custom' || input.resolutionPreset === 'custom'
      ? 'Custom'
      : input.aspectPreset === 'original'
        ? 'Original'
        : input.aspectPreset;

  return {
    targetWidth,
    targetHeight,
    geminiAspectRatio,
    geminiImageSize,
    isAspectRatioChanged,
    megapixels,
    dimensionsLabel: `${targetWidth} × ${targetHeight}`,
    aspectLabel,
  };
}

export function computeFreeCustomDimensions(
  refWidth: number,
  refHeight: number,
  nextWidth: number,
  nextHeight: number,
  lockAspect: boolean,
  editedAxis: 'width' | 'height'
): { width: number; height: number } {
  const safeRefW = Math.max(1, refWidth || 1920);
  const safeRefH = Math.max(1, refHeight || 1080);
  const ratio = safeRefW / safeRefH;

  if (!lockAspect) {
    return {
      width: clampUpscaleDimension(nextWidth, safeRefW),
      height: clampUpscaleDimension(nextHeight, safeRefH),
    };
  }

  if (editedAxis === 'width') {
    const w = clampUpscaleDimension(nextWidth, safeRefW);
    const h = clampUpscaleDimension(Math.round(w / ratio), safeRefH);
    return { width: w, height: h };
  }

  const h = clampUpscaleDimension(nextHeight, safeRefH);
  const w = clampUpscaleDimension(Math.round(h * ratio), safeRefW);
  return { width: w, height: h };
}

export interface CanvasFitRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

export function computeCanvasFitRect(
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  fitMode: AiUpscaleFitMode
): CanvasFitRect {
  const sw = Math.max(1, srcWidth);
  const sh = Math.max(1, srcHeight);
  const dw = Math.max(1, dstWidth);
  const dh = Math.max(1, dstHeight);

  if (fitMode === 'stretch') {
    return { sx: 0, sy: 0, sw, sh, dx: 0, dy: 0, dw, dh };
  }

  const srcRatio = sw / sh;
  const dstRatio = dw / dh;

  if (fitMode === 'cover') {
    if (srcRatio > dstRatio) {
      // Source is wider than target -> crop left/right cleanly centered
      const cropW = sh * dstRatio;
      const sx = (sw - cropW) / 2;
      return { sx, sy: 0, sw: cropW, sh, dx: 0, dy: 0, dw, dh };
    }
    // Source is taller than target -> crop top/bottom cleanly centered
    const cropH = sw / dstRatio;
    const sy = (sh - cropH) / 2;
    return { sx: 0, sy, sw, sh: cropH, dx: 0, dy: 0, dw, dh };
  }

  // contain
  if (srcRatio > dstRatio) {
    const drawH = dw / srcRatio;
    const dy = (dh - drawH) / 2;
    return { sx: 0, sy: 0, sw, sh, dx: 0, dy, dw, dh: drawH };
  }
  const drawW = dh * srcRatio;
  const dx = (dw - drawW) / 2;
  return { sx: 0, sy: 0, sw, sh, dx, dy: 0, dw: drawW, dh };
}

export interface BuildAiPictureUpscalePromptInput {
  styleMode?: AiUpscaleStyleMode;
  targetWidth?: number;
  targetHeight?: number;
  sourceWidth?: number;
  sourceHeight?: number;
  geminiAspectRatio: string;
  isAspectRatioChanged?: boolean;
  customDirective?: string;
}

export function buildAiPictureUpscalePrompt(input: BuildAiPictureUpscalePromptInput): string {
  const styleInstructions: Record<AiUpscaleStyleMode, string> = {
    'photo-realism':
      'Upscale and restore this photograph to ultra-high resolution with crisp micro-textures, natural filmic grain, clean edges, zero compression artifacts, and faithful color accuracy.',
    'portrait-studio':
      'Upscale this studio portrait to ultra-high resolution with natural skin pores, sharp eyes and hair strands, clean studio lighting roll-off, and zero plastic smoothing.',
    'album-artwork':
      'Upscale this cover artwork to ultra-crisp print-ready master resolution with razor-sharp contrast, luminous gradients, clean shadows, and zero compression noise.',
    'sharp-typography':
      'Upscale this graphic design image with razor-sharp edges, crisp legible lettering, smooth vector-like gradients, and zero ringing or halo artifacts.',
  };

  const base = styleInstructions[input.styleMode ?? 'photo-realism'] ?? styleInstructions['photo-realism'];

  const hasRatioChange =
    typeof input.isAspectRatioChanged === 'boolean'
      ? input.isAspectRatioChanged
      : Boolean(
          input.sourceWidth &&
            input.sourceHeight &&
            input.targetWidth &&
            input.targetHeight &&
            Math.abs(
              input.targetWidth / Math.max(1, input.targetHeight) -
                input.sourceWidth / Math.max(1, input.sourceHeight)
            ) /
              Math.max(0.01, input.sourceWidth / Math.max(1, input.sourceHeight)) >
              0.045
        );

  const targetDimsNote =
    input.targetWidth && input.targetHeight
      ? ` Target output frame is ${Math.round(input.targetWidth)}×${Math.round(input.targetHeight)} (${input.geminiAspectRatio}).`
      : ` Target aspect ratio is ${input.geminiAspectRatio}.`;

  const framingRule = hasRatioChange
    ? ` Seamlessly reframe and naturally outpaint/extend the surrounding scene background to fill the entire ${input.geminiAspectRatio} frame edge-to-edge. Keep the main subject proportions, facial/object identity, and lighting completely faithful with ZERO stretching, ZERO squishing, and ZERO black letterbox or pillarbox bars.`
    : ' Keep the exact composition, subject identity, lighting, and framing unchanged with zero added borders or bars.';

  const extraNote =
    typeof input.customDirective === 'string' && input.customDirective.trim()
      ? ` Additional user guidance: ${input.customDirective.trim().slice(0, 240)}`
      : '';

  return `${base}${targetDimsNote}${framingRule}${extraNote}`;
}

export function renderImageSourceToExactCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  fitMode: AiUpscaleFitMode = 'cover',
  backgroundFillHex = '#090b10'
): HTMLCanvasElement {
  const dstW = clampUpscaleDimension(targetWidth);
  const dstH = clampUpscaleDimension(targetHeight);
  const srcW =
    source instanceof HTMLImageElement
      ? Math.max(1, source.naturalWidth || source.width)
      : Math.max(1, source.width);
  const srcH =
    source instanceof HTMLImageElement
      ? Math.max(1, source.naturalHeight || source.height)
      : Math.max(1, source.height);

  // First extract the fitted source crop (or full source for contain/stretch)
  const fit = computeCanvasFitRect(srcW, srcH, dstW, dstH, fitMode);

  // Progressive 2x stepped resampling preserves sharper edges on large upscales or >2x downscales
  let current: HTMLCanvasElement = document.createElement('canvas');
  current.width = Math.max(1, Math.round(fit.sw));
  current.height = Math.max(1, Math.round(fit.sh));
  const initCtx = current.getContext('2d');
  if (initCtx) {
    initCtx.imageSmoothingEnabled = true;
    initCtx.imageSmoothingQuality = 'high';
    initCtx.drawImage(source, fit.sx, fit.sy, fit.sw, fit.sh, 0, 0, current.width, current.height);
  }

  const desiredDrawW = Math.max(1, Math.round(fit.dw));
  const desiredDrawH = Math.max(1, Math.round(fit.dh));

  // Step down or up smoothly in max 2x hops before final draw
  let guard = 0;
  while (
    guard < 5 &&
    (current.width > desiredDrawW * 2 ||
      current.height > desiredDrawH * 2 ||
      current.width * 2 < desiredDrawW ||
      current.height * 2 < desiredDrawH)
  ) {
    guard += 1;
    const nextW =
      current.width > desiredDrawW * 2
        ? Math.max(desiredDrawW, Math.round(current.width / 2))
        : current.width * 2 < desiredDrawW
          ? Math.min(desiredDrawW, Math.round(current.width * 2))
          : desiredDrawW;
    const nextH =
      current.height > desiredDrawH * 2
        ? Math.max(desiredDrawH, Math.round(current.height / 2))
        : current.height * 2 < desiredDrawH
          ? Math.min(desiredDrawH, Math.round(current.height * 2))
          : desiredDrawH;

    const hop = document.createElement('canvas');
    hop.width = nextW;
    hop.height = nextH;
    const hctx = hop.getContext('2d');
    if (!hctx) break;
    hctx.imageSmoothingEnabled = true;
    hctx.imageSmoothingQuality = 'high';
    hctx.drawImage(current, 0, 0, nextW, nextH);
    current = hop;
  }

  const output = document.createElement('canvas');
  output.width = dstW;
  output.height = dstH;
  const octx = output.getContext('2d');
  if (!octx) return current;

  if (fitMode === 'contain') {
    octx.fillStyle = backgroundFillHex;
    octx.fillRect(0, 0, dstW, dstH);
  }
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(current, 0, 0, current.width, current.height, fit.dx, fit.dy, fit.dw, fit.dh);
  return output;
}

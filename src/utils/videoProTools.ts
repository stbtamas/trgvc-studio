/**
 * Pure, unit-tested Pro Video Editing tools for TRGVC Studio Video NLE:
 * - Chroma Key (Green / Blue / Custom Screen) with spill suppression
 * - Motion Keyframes (Ken Burns zoom/pan/rotation interpolation with easing)
 * - Video Audio Mixer & 3-Band EQ state
 * - Mask / Aspect Frame geometry (2.39:1 anamorphic letterbox, rounded frame, circle)
 * - Live RGB Parade / Luma Waveform scope analyzer from ImageData
 */

export type VideoEasingCurve = 'linear' | 'ease-in-out' | 'ease-out';

export type VideoMotionPresetId =
  | 'static'
  | 'slow-zoom-in'
  | 'slow-zoom-out'
  | 'pan-left-right'
  | 'pan-right-left'
  | 'drift-up'
  | 'custom';

export interface VideoMotionKeyframeState {
  enabled: boolean;
  presetId: VideoMotionPresetId;
  easing: VideoEasingCurve;
  startScale: number; // 0.5 .. 2.5
  endScale: number; // 0.5 .. 2.5
  startX: number; // -50 .. 50 (% of frame width)
  endX: number; // -50 .. 50
  startY: number; // -50 .. 50 (% of frame height)
  endY: number; // -50 .. 50
  startRotDeg: number; // -45 .. 45
  endRotDeg: number; // -45 .. 45
}

export interface InterpolatedMotionFrame {
  scale: number;
  offsetXPct: number;
  offsetYPct: number;
  rotationDeg: number;
}

export interface VideoChromaKeySettings {
  enabled: boolean;
  keyColorHex: string; // e.g. '#00b140' (green) or '#0047bb' (blue)
  tolerance: number; // 0 .. 100
  softness: number; // 0 .. 50
  spillSuppression: number; // 0 .. 100
  bgMode: 'black' | 'checker' | 'solid' | 'gradient';
  bgColorHex: string;
}

export type VideoMaskShapeId =
  | 'none'
  | 'cinema-239'
  | 'rounded'
  | 'circle'
  | 'split-vertical';

export type VideoBlendModeId =
  | 'source-over'
  | 'screen'
  | 'multiply'
  | 'overlay'
  | 'soft-light';

export interface VideoFrameMaskSettings {
  shape: VideoMaskShapeId;
  cornerRadiusPct: number; // 0 .. 40
  featherPx: number; // 0 .. 40
  blendMode: VideoBlendModeId;
  opacityPct: number; // 0 .. 100
}

export interface VideoAudioMixerSettings {
  masterGainDb: number; // -24 .. +12
  clipAudioPct: number; // 0 .. 200
  musicTrackPct: number; // 0 .. 200
  fadeInSec: number; // 0 .. 5
  fadeOutSec: number; // 0 .. 5
  eqLowDb: number; // -12 .. +12
  eqMidDb: number; // -12 .. +12
  eqHighDb: number; // -12 .. +12
  dialogueBoost: boolean;
  autoDuckMusic: boolean;
}

export interface VideoScopeAnalysis {
  bins: number;
  luma: number[]; // normalized 0..1
  red: number[];
  green: number[];
  blue: number[];
  peakLumaPct: number;
  avgLumaPct: number;
  clippedHighlightsPct: number;
  crushedShadowsPct: number;
}

export const DEFAULT_VIDEO_MOTION_KEYFRAMES: VideoMotionKeyframeState = {
  enabled: false,
  presetId: 'static',
  easing: 'ease-in-out',
  startScale: 1,
  endScale: 1,
  startX: 0,
  endX: 0,
  startY: 0,
  endY: 0,
  startRotDeg: 0,
  endRotDeg: 0,
};

export const VIDEO_MOTION_PRESETS: ReadonlyArray<{
  id: VideoMotionPresetId;
  label: string;
  description: string;
  patch: Partial<VideoMotionKeyframeState>;
}> = [
  {
    id: 'static',
    label: 'Static',
    description: 'No camera motion',
    patch: {
      enabled: false,
      startScale: 1,
      endScale: 1,
      startX: 0,
      endX: 0,
      startY: 0,
      endY: 0,
      startRotDeg: 0,
      endRotDeg: 0,
    },
  },
  {
    id: 'slow-zoom-in',
    label: 'Slow Push In',
    description: '1.00× → 1.18× cinema push',
    patch: {
      enabled: true,
      easing: 'ease-in-out',
      startScale: 1.0,
      endScale: 1.18,
      startX: 0,
      endX: 0,
      startY: 0,
      endY: 0,
      startRotDeg: 0,
      endRotDeg: 0,
    },
  },
  {
    id: 'slow-zoom-out',
    label: 'Pull Back Reveal',
    description: '1.22× → 1.00× wide reveal',
    patch: {
      enabled: true,
      easing: 'ease-out',
      startScale: 1.22,
      endScale: 1.0,
      startX: 0,
      endX: 0,
      startY: 0,
      endY: 0,
      startRotDeg: 0,
      endRotDeg: 0,
    },
  },
  {
    id: 'pan-left-right',
    label: 'Pan Left → Right',
    description: '1.15× smooth horizontal glide',
    patch: {
      enabled: true,
      easing: 'linear',
      startScale: 1.15,
      endScale: 1.15,
      startX: -6,
      endX: 6,
      startY: 0,
      endY: 0,
      startRotDeg: 0,
      endRotDeg: 0,
    },
  },
  {
    id: 'pan-right-left',
    label: 'Pan Right → Left',
    description: '1.15× reverse glide',
    patch: {
      enabled: true,
      easing: 'linear',
      startScale: 1.15,
      endScale: 1.15,
      startX: 6,
      endX: -6,
      startY: 0,
      endY: 0,
      startRotDeg: 0,
      endRotDeg: 0,
    },
  },
  {
    id: 'drift-up',
    label: 'Crane Tilt Up',
    description: '1.14× vertical lift + subtle zoom',
    patch: {
      enabled: true,
      easing: 'ease-in-out',
      startScale: 1.12,
      endScale: 1.18,
      startX: 0,
      endX: 0,
      startY: 5,
      endY: -5,
      startRotDeg: 0,
      endRotDeg: 0,
    },
  },
];

export const DEFAULT_VIDEO_CHROMA_KEY: VideoChromaKeySettings = {
  enabled: false,
  keyColorHex: '#00b140',
  tolerance: 28,
  softness: 14,
  spillSuppression: 45,
  bgMode: 'solid',
  bgColorHex: '#0c1018',
};

export const DEFAULT_VIDEO_FRAME_MASK: VideoFrameMaskSettings = {
  shape: 'none',
  cornerRadiusPct: 8,
  featherPx: 0,
  blendMode: 'source-over',
  opacityPct: 100,
};

export const DEFAULT_VIDEO_AUDIO_MIXER: VideoAudioMixerSettings = {
  masterGainDb: 0,
  clipAudioPct: 100,
  musicTrackPct: 85,
  fadeInSec: 0,
  fadeOutSec: 0,
  eqLowDb: 0,
  eqMidDb: 0,
  eqHighDb: 0,
  dialogueBoost: false,
  autoDuckMusic: false,
};

export function applyEasingCurve(t: number, curve: VideoEasingCurve): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  if (curve === 'linear') return clamped;
  if (curve === 'ease-out') {
    return 1 - Math.pow(1 - clamped, 3);
  }
  // Smooth cubic ease-in-out
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

export function evaluateMotionKeyframes(
  state: VideoMotionKeyframeState,
  progress01: number
): InterpolatedMotionFrame {
  if (!state.enabled) {
    return { scale: 1, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0 };
  }
  const e = applyEasingCurve(progress01, state.easing);
  const lerp = (a: number, b: number) => a + (b - a) * e;
  return {
    scale: Number(Math.max(0.25, Math.min(4, lerp(state.startScale, state.endScale))).toFixed(4)),
    offsetXPct: Number(lerp(state.startX, state.endX).toFixed(3)),
    offsetYPct: Number(lerp(state.startY, state.endY).toFixed(3)),
    rotationDeg: Number(lerp(state.startRotDeg, state.endRotDeg).toFixed(3)),
  };
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = (hex || '#000000').replace(/^#/, '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return [0, 177, 64];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Applies real-time RGBA Chroma Keying with edge softness and green/blue spill suppression.
 * Mutates `data` in place for zero-allocation 30fps preview performance.
 */
export function applyChromaKeyToRgba(
  data: Uint8ClampedArray,
  settings: VideoChromaKeySettings
): void {
  if (!settings.enabled) return;
  const [kr, kg, kb] = hexToRgbTuple(settings.keyColorHex);
  const [br, bg, bb] = hexToRgbTuple(settings.bgColorHex);

  const tol = Math.max(1, Math.min(100, settings.tolerance)) * 2.4;
  const soft = Math.max(1, Math.min(50, settings.softness)) * 2.4;
  const spill = Math.max(0, Math.min(100, settings.spillSuppression)) / 100;
  const isGreenKey = kg >= kr && kg >= kb;
  const isBlueKey = kb > kr && kb > kg;
  const replaceWithSolid = settings.bgMode === 'solid' || settings.bgMode === 'black';
  const targetR = settings.bgMode === 'black' ? 0 : br;
  const targetG = settings.bgMode === 'black' ? 0 : bg;
  const targetB = settings.bgMode === 'black' ? 0 : bb;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    const dr = r - kr;
    const dg = g - kg;
    const db = b - kb;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);

    let alpha = 1;
    if (dist <= tol) {
      alpha = 0;
    } else if (dist < tol + soft) {
      alpha = (dist - tol) / soft;
    }

    if (spill > 0 && alpha > 0) {
      if (isGreenKey) {
        const avgRb = (r + b) * 0.5;
        if (g > avgRb) {
          g = Math.round(g - (g - avgRb) * spill);
        }
      } else if (isBlueKey) {
        const avgRg = (r + g) * 0.5;
        if (b > avgRg) {
          b = Math.round(b - (b - avgRg) * spill);
        }
      }
    }

    if (replaceWithSolid) {
      const inv = 1 - alpha;
      data[i] = Math.round(r * alpha + targetR * inv);
      data[i + 1] = Math.round(g * alpha + targetG * inv);
      data[i + 2] = Math.round(b * alpha + targetB * inv);
      data[i + 3] = 255;
    } else {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = Math.round(data[i + 3] * alpha);
    }
  }
}

/**
 * Computes fast RGB & Luma histogram/scope bins from an RGBA frame buffer.
 * Strides across pixels for <2ms real-time video monitor scope rendering.
 */
export function computeVideoScopeAnalysis(
  rgba: Uint8ClampedArray,
  bins = 48
): VideoScopeAnalysis {
  const safeBins = Math.max(16, Math.min(128, Math.round(bins)));
  const rHist = new Uint32Array(safeBins);
  const gHist = new Uint32Array(safeBins);
  const bHist = new Uint32Array(safeBins);
  const yHist = new Uint32Array(safeBins);

  const totalPixels = Math.floor(rgba.length / 4);
  const pixelStride = Math.max(1, Math.floor(totalPixels / 12000));

  let sampled = 0;
  let peakLuma = 0;
  let sumLuma = 0;
  let clipped = 0;
  let crushed = 0;

  for (let p = 0; p < totalPixels; p += pixelStride) {
    const idx = p * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);

    rHist[Math.min(safeBins - 1, Math.floor((r / 256) * safeBins))] += 1;
    gHist[Math.min(safeBins - 1, Math.floor((g / 256) * safeBins))] += 1;
    bHist[Math.min(safeBins - 1, Math.floor((b / 256) * safeBins))] += 1;
    yHist[Math.min(safeBins - 1, Math.floor((y / 256) * safeBins))] += 1;

    if (y > peakLuma) peakLuma = y;
    sumLuma += y;
    if (y >= 245) clipped += 1;
    if (y <= 10) crushed += 1;
    sampled += 1;
  }

  const normalize = (arr: Uint32Array): number[] => {
    let maxVal = 1;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] > maxVal) maxVal = arr[i];
    }
    return Array.from(arr, (v) => Number((v / maxVal).toFixed(3)));
  };

  return {
    bins: safeBins,
    luma: normalize(yHist),
    red: normalize(rHist),
    green: normalize(gHist),
    blue: normalize(bHist),
    peakLumaPct: sampled > 0 ? Math.round((peakLuma / 255) * 100) : 0,
    avgLumaPct: sampled > 0 ? Math.round((sumLuma / sampled / 255) * 100) : 0,
    clippedHighlightsPct: sampled > 0 ? Number(((clipped / sampled) * 100).toFixed(1)) : 0,
    crushedShadowsPct: sampled > 0 ? Number(((crushed / sampled) * 100).toFixed(1)) : 0,
  };
}

/**
 * Computes effective gain multiplier (0..2) considering master dB, track pct, and fade-in/fade-out envelope.
 */
export function evaluateVideoAudioGain(
  mixer: VideoAudioMixerSettings,
  timelineSec: number,
  totalDurationSec: number,
  track: 'clip' | 'music'
): number {
  const masterLin = Math.pow(10, Math.max(-24, Math.min(12, mixer.masterGainDb)) / 20);
  const trackPct = track === 'clip' ? mixer.clipAudioPct : mixer.musicTrackPct;
  let gain = (Math.max(0, Math.min(200, trackPct)) / 100) * masterLin;

  if (track === 'music' && mixer.autoDuckMusic) {
    gain *= 0.45;
  }

  if (mixer.fadeInSec > 0 && timelineSec < mixer.fadeInSec) {
    gain *= Math.max(0, timelineSec / mixer.fadeInSec);
  }
  if (
    mixer.fadeOutSec > 0 &&
    totalDurationSec > 0 &&
    timelineSec > totalDurationSec - mixer.fadeOutSec
  ) {
    gain *= Math.max(0, (totalDurationSec - timelineSec) / mixer.fadeOutSec);
  }

  return Number(Math.max(0, Math.min(2, gain)).toFixed(4));
}

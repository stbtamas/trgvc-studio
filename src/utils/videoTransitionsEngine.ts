/**
 * TRGVC Studio — Video Effect Transitions Engine
 * Pure logic + 2D Canvas live transition renderer + FFmpeg 4.4+ xfade filtergraph builder.
 * Supports:
 * - Cinema-grade feathered Fluid Wave, Wave Vertical, and Liquid Ripple transitions
 * - Independent Intro (start of first clip), Cut (between any two clips), and Outro (end of video) transitions
 *   so users can place Wave between Intro → Main Video AND Dip to Black at the end of the same video.
 */

import type { AudioCrossfadeType, TimelineClipSlot } from './videoEditorPro200';

export type VideoTransitionCategory =
  | 'wave'
  | 'dissolve'
  | 'wipe'
  | 'motion'
  | 'stylized';

export type TransitionEdgeKind = 'intro' | 'cut' | 'outro';

export interface StudioVideoTransition {
  id: string;
  name: string;
  shortLabel: string;
  category: VideoTransitionCategory;
  featured?: boolean;
  defaultDurationSec: number;
  description: string;
  /** FFmpeg xfade transition name, or 'custom' when ffmpegCustomExpr is provided */
  ffmpegXfade: string;
  /** Optional FFmpeg xfade custom expression (supported in FFmpeg 4.4+) */
  ffmpegCustomExpr?: string;
}

export const VIDEO_TRANSITION_DRAG_MIME = 'application/x-trgvc-video-transition';
export const VIDEO_TRANSITION_TEXT_PREFIX = 'trgvc-video-transition:';

export const STUDIO_VIDEO_TRANSITIONS: readonly StudioVideoTransition[] = [
  {
    id: 'tr-wave',
    name: 'Wave',
    shortLabel: 'Wave',
    category: 'wave',
    featured: true,
    defaultDurationSec: 0.9,
    description:
      'Silky feathered liquid-glass wave sweeping smoothly between clips with soft optical blending.',
    ffmpegXfade: 'custom',
    // Smooth dual-harmonic sweeping wave with 18% optical alpha feather (no harsh jagged cut)
    ffmpegCustomExpr:
      'A*(1-st(0,clip((P*1.28-0.14-(X/W+0.048*sin(Y/H*7.2-P*8.5)*sin(P*PI)+0.018*sin(Y/H*13.5+P*4.2)*sin(P*PI)))/0.18+0.5,0,1)))+B*ld(0)',
  },
  {
    id: 'tr-dip-black',
    name: 'Dip to Black',
    shortLabel: 'Dip Black',
    category: 'dissolve',
    featured: true,
    defaultDurationSec: 0.85,
    description:
      'Classic cinema fade down through obsidian black between cuts or at the end of a video.',
    ffmpegXfade: 'fadeblack',
  },
  {
    id: 'tr-wave-vertical',
    name: 'Wave Vertical',
    shortLabel: 'Wave V',
    category: 'wave',
    defaultDurationSec: 0.9,
    description:
      'Silky feathered vertical ocean swell sweeping softly top-to-bottom across the frame.',
    ffmpegXfade: 'custom',
    ffmpegCustomExpr:
      'A*(1-st(0,clip((P*1.28-0.14-(Y/H+0.048*sin(X/W*7.2-P*8.5)*sin(P*PI)+0.018*sin(X/W*13.5+P*4.2)*sin(P*PI)))/0.18+0.5,0,1)))+B*ld(0)',
  },
  {
    id: 'tr-wave-ripple',
    name: 'Liquid Ripple',
    shortLabel: 'Ripple',
    category: 'wave',
    defaultDurationSec: 0.95,
    description:
      'Smooth water-drop concentric ripple expanding organically from center with feathered edge.',
    ffmpegXfade: 'custom',
    ffmpegCustomExpr:
      'A*(1-st(0,clip((P*0.92-(hypot((X-W/2)/W,(Y-H/2)/H)+0.032*sin(hypot((X-W/2)/W,(Y-H/2)/H)*18-P*10)*sin(P*PI)))/0.14+0.5,0,1)))+B*ld(0)',
  },
  {
    id: 'tr-dissolve',
    name: 'Cross Dissolve',
    shortLabel: 'Dissolve',
    category: 'dissolve',
    defaultDurationSec: 0.65,
    description: 'Smooth linear opacity crossfade between outgoing and incoming scenes.',
    ffmpegXfade: 'fade',
  },
  {
    id: 'tr-dip-white',
    name: 'Dip to White',
    shortLabel: 'Dip White',
    category: 'dissolve',
    defaultDurationSec: 0.6,
    description: 'Luminous flash fade through crisp white for high-energy cuts and beat drops.',
    ffmpegXfade: 'fadewhite',
  },
  {
    id: 'tr-luma-fade',
    name: 'Film Dissolve',
    shortLabel: 'Film Fade',
    category: 'dissolve',
    defaultDurationSec: 0.75,
    description: 'Luminance-weighted filmic dissolve with organic highlight roll-off.',
    ffmpegXfade: 'fadegrays',
  },
  {
    id: 'tr-wipe-left',
    name: 'Wipe Left',
    shortLabel: 'Wipe L',
    category: 'wipe',
    defaultDurationSec: 0.55,
    description: 'Crisp editorial horizontal wipe revealing the next clip from right to left.',
    ffmpegXfade: 'wipeleft',
  },
  {
    id: 'tr-wipe-right',
    name: 'Wipe Right',
    shortLabel: 'Wipe R',
    category: 'wipe',
    defaultDurationSec: 0.55,
    description: 'Clean horizontal wipe sweeping across from left to right.',
    ffmpegXfade: 'wiperight',
  },
  {
    id: 'tr-wipe-up',
    name: 'Wipe Up',
    shortLabel: 'Wipe Up',
    category: 'wipe',
    defaultDurationSec: 0.55,
    description: 'Vertical curtain wipe lifting smoothly from bottom to top.',
    ffmpegXfade: 'wipeup',
  },
  {
    id: 'tr-wipe-down',
    name: 'Wipe Down',
    shortLabel: 'Wipe Dn',
    category: 'wipe',
    defaultDurationSec: 0.55,
    description: 'Vertical editorial wipe descending cleanly from top to bottom.',
    ffmpegXfade: 'wipedown',
  },
  {
    id: 'tr-wipe-diag-tl',
    name: 'Diagonal Slash',
    shortLabel: 'Diag Wipe',
    category: 'wipe',
    defaultDurationSec: 0.6,
    description: 'Dynamic corner-to-corner diagonal blade reveal.',
    ffmpegXfade: 'wipetl',
  },
  {
    id: 'tr-slide-left',
    name: 'Push Left',
    shortLabel: 'Push L',
    category: 'motion',
    defaultDurationSec: 0.5,
    description: 'Incoming clip pushes the outgoing video smoothly off-screen to the left.',
    ffmpegXfade: 'slideleft',
  },
  {
    id: 'tr-slide-right',
    name: 'Push Right',
    shortLabel: 'Push R',
    category: 'motion',
    defaultDurationSec: 0.5,
    description: 'Incoming clip pushes the outgoing video smoothly off-screen to the right.',
    ffmpegXfade: 'slideright',
  },
  {
    id: 'tr-zoom-in',
    name: 'Zoom Punch',
    shortLabel: 'Zoom',
    category: 'motion',
    defaultDurationSec: 0.5,
    description: 'Dynamic forward lens punch into the incoming clip for music video cuts.',
    ffmpegXfade: 'smoothleft',
  },
  {
    id: 'tr-iris-open',
    name: 'Iris Circle Open',
    shortLabel: 'Iris Open',
    category: 'stylized',
    defaultDurationSec: 0.7,
    description: 'Circular cinema aperture expanding from the center of the frame.',
    ffmpegXfade: 'circleopen',
  },
  {
    id: 'tr-radial-clock',
    name: 'Radial Clock',
    shortLabel: 'Clock',
    category: 'stylized',
    defaultDurationSec: 0.75,
    description: '360-degree clockwise radar sweep transition.',
    ffmpegXfade: 'radial',
  },
  {
    id: 'tr-pixelize',
    name: 'Digital Pixelize',
    shortLabel: 'Pixelize',
    category: 'stylized',
    defaultDurationSec: 0.6,
    description: 'Mosaic block dissolve morphing pixels between clips.',
    ffmpegXfade: 'pixelize',
  },
  {
    id: 'tr-squeeze-h',
    name: 'Anamorphic Squeeze',
    shortLabel: 'Squeeze',
    category: 'stylized',
    defaultDurationSec: 0.55,
    description: 'Kinetic horizontal squeeze compressing Clip A into Clip B.',
    ffmpegXfade: 'squeezeh',
  },
  {
    id: 'tr-hblur',
    name: 'Cinema Blur',
    shortLabel: 'Blur',
    category: 'stylized',
    defaultDurationSec: 0.6,
    description: 'Soft optical defocus crossfade between shots.',
    ffmpegXfade: 'hblur',
  },
];

export const VIDEO_TRANSITION_CATEGORIES: ReadonlyArray<{
  id: 'all' | VideoTransitionCategory;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'wave', label: 'Wave' },
  { id: 'dissolve', label: 'Dissolve' },
  { id: 'wipe', label: 'Wipe' },
  { id: 'motion', label: 'Push & Zoom' },
  { id: 'stylized', label: 'Stylized' },
];

export function findStudioTransition(transitionId: string | null | undefined): StudioVideoTransition | null {
  if (!transitionId || transitionId === 'tr-cut' || transitionId === 'tr-none') return null;
  const aliasMap: Record<string, string> = {
    'tr-cross-dissolve': 'tr-dissolve',
    'tr-fade': 'tr-dissolve',
    'tr-fadeblack': 'tr-dip-black',
    'tr-fadewhite': 'tr-dip-white',
    'tr-wipeleft': 'tr-wipe-left',
    'tr-wiperight': 'tr-wipe-right',
    'tr-slideleft': 'tr-slide-left',
    'tr-slideright': 'tr-slide-right',
    'tr-circleopen': 'tr-iris-open',
    'tr-zoomin': 'tr-zoom-in',
  };
  const normalized = aliasMap[transitionId] ?? transitionId;
  return STUDIO_VIDEO_TRANSITIONS.find((t) => t.id === normalized) ?? null;
}

export function getTransitionShortLabel(transitionId: string | null | undefined): string {
  if (!transitionId || transitionId === 'tr-cut' || transitionId === 'tr-none') return 'Cut';
  const found = findStudioTransition(transitionId);
  if (found) return found.shortLabel;
  return transitionId.replace(/^tr-/, '');
}

export function serializeTransitionDragPayload(transitionId: string): string {
  return `${VIDEO_TRANSITION_TEXT_PREFIX}${transitionId}`;
}

export function parseTransitionDragPayload(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith(VIDEO_TRANSITION_TEXT_PREFIX)) {
    const id = trimmed.slice(VIDEO_TRANSITION_TEXT_PREFIX.length);
    return id === 'tr-cut' || findStudioTransition(id) ? id : null;
  }
  if (trimmed === 'tr-cut' || findStudioTransition(trimmed)) return trimmed;
  return null;
}

export interface ActiveTransitionState {
  edge: TransitionEdgeKind;
  /** Outgoing clip slot (null when edge === 'intro', transitioning from matte into Clip 1) */
  outgoingSlot: TimelineClipSlot | null;
  /** Incoming clip slot (null when edge === 'outro', transitioning from Last Clip into matte) */
  incomingSlot: TimelineClipSlot | null;
  transition: StudioVideoTransition;
  /** Transition window duration in seconds (clamped safely to adjacent clip durations) */
  durationSec: number;
  /** Timeline timestamp where the cut / edge sits */
  cutSec: number;
  /** Normalized progress from 0 (fully outgoing) to 1 (fully incoming) */
  progress: number;
  outgoingSourceTimeSec: number;
  incomingSourceTimeSec: number;
}

function resolveSlotSourceTime(slot: TimelineClipSlot, timelineSec: number): number {
  const local = Math.max(0, Math.min(slot.effectiveDurationSec, timelineSec - slot.timelineStartSec));
  const clip = slot.clip;
  const speed = Math.max(0.25, Math.min(8, clip.speed));
  const raw = clip.reversed
    ? clip.trimEndSec - local * speed
    : clip.trimStartSec + local * speed;
  return Number(Math.max(clip.trimStartSec, Math.min(clip.trimEndSec, raw)).toFixed(4));
}

/**
 * Resolves whether `playheadSec` is currently inside an active transition on Track V1:
 * 1. Cut transitions between any two consecutive clips (Clip A -> Clip B)
 * 2. Opening Intro transition at the start of Clip 1 (Black -> Clip 1)
 * 3. Closing Outro transition at the end of the final clip (Last Clip -> Black)
 */
export function resolveActiveTransitionAtTime(
  slots: readonly TimelineClipSlot[],
  playheadSec: number
): ActiveTransitionState | null {
  if (slots.length === 0) return null;
  const t = Math.max(0, playheadSec);

  // 1. Cut transitions between consecutive clips (highest priority at cut junctions)
  for (let i = 1; i < slots.length; i += 1) {
    const outgoing = slots[i - 1];
    const incoming = slots[i];
    const incomingTr = findStudioTransition(incoming.clip.transitionInId);
    const outgoingTr = !incomingTr ? findStudioTransition(outgoing.clip.transitionOutId) : null;
    const tr = incomingTr ?? outgoingTr;
    if (!tr) continue;

    const rawRequested = incomingTr
      ? incoming.clip.transitionDurationSec || tr.defaultDurationSec
      : outgoing.clip.transitionOutDurationSec || tr.defaultDurationSec;
    const requestedDur = Math.max(0.15, Math.min(3.0, rawRequested));
    const maxSafeDur = Math.min(
      outgoing.effectiveDurationSec * 0.9,
      incoming.effectiveDurationSec * 0.9
    );
    const effectiveDur = Math.min(requestedDur, Math.max(0.1, maxSafeDur));
    const half = effectiveDur * 0.5;
    const cutSec = incoming.timelineStartSec;
    const winStart = cutSec - half;
    const winEnd = cutSec + half;

    if (t >= winStart && t <= winEnd) {
      const progress = Math.max(0, Math.min(1, (t - winStart) / Math.max(0.001, effectiveDur)));
      return {
        edge: 'cut',
        outgoingSlot: outgoing,
        incomingSlot: incoming,
        transition: tr,
        durationSec: Number(effectiveDur.toFixed(3)),
        cutSec,
        progress: Number(progress.toFixed(4)),
        outgoingSourceTimeSec: resolveSlotSourceTime(outgoing, Math.min(cutSec, t)),
        incomingSourceTimeSec: resolveSlotSourceTime(incoming, Math.max(cutSec, t)),
      };
    }
  }

  // 2. Opening Intro transition on Clip 0 (from matte into Clip 0)
  const firstSlot = slots[0];
  const introTr = findStudioTransition(firstSlot.clip.transitionInId);
  if (introTr) {
    const requestedDur = Math.max(
      0.15,
      Math.min(3.0, firstSlot.clip.transitionDurationSec || introTr.defaultDurationSec)
    );
    const effectiveDur = Math.min(requestedDur, Math.max(0.1, firstSlot.effectiveDurationSec * 0.45));
    if (t >= firstSlot.timelineStartSec && t <= firstSlot.timelineStartSec + effectiveDur) {
      const progress = Math.max(
        0,
        Math.min(1, (t - firstSlot.timelineStartSec) / Math.max(0.001, effectiveDur))
      );
      return {
        edge: 'intro',
        outgoingSlot: null,
        incomingSlot: firstSlot,
        transition: introTr,
        durationSec: Number(effectiveDur.toFixed(3)),
        cutSec: firstSlot.timelineStartSec,
        progress: Number(progress.toFixed(4)),
        outgoingSourceTimeSec: 0,
        incomingSourceTimeSec: resolveSlotSourceTime(firstSlot, t),
      };
    }
  }

  // 3. Closing Outro transition at the end of the final clip (Last Clip -> matte, e.g. Dip to Black)
  const lastSlot = slots[slots.length - 1];
  const outroTr = findStudioTransition(lastSlot.clip.transitionOutId);
  if (outroTr) {
    const requestedDur = Math.max(
      0.15,
      Math.min(3.0, lastSlot.clip.transitionOutDurationSec || outroTr.defaultDurationSec)
    );
    const effectiveDur = Math.min(requestedDur, Math.max(0.1, lastSlot.effectiveDurationSec * 0.48));
    const winStart = Math.max(lastSlot.timelineStartSec, lastSlot.timelineEndSec - effectiveDur);
    if (t >= winStart && t <= lastSlot.timelineEndSec + 0.001) {
      const progress = Math.max(0, Math.min(1, (t - winStart) / Math.max(0.001, effectiveDur)));
      return {
        edge: 'outro',
        outgoingSlot: lastSlot,
        incomingSlot: null,
        transition: outroTr,
        durationSec: Number(effectiveDur.toFixed(3)),
        cutSec: lastSlot.timelineEndSec,
        progress: Number(progress.toFixed(4)),
        outgoingSourceTimeSec: resolveSlotSourceTime(lastSlot, t),
        incomingSourceTimeSec: 0,
      };
    }
  }

  return null;
}

/** Smooth cubic ease-in-out helper for fluid motion curves */
function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

/** Quintic smootherstep for extra-silky optical wave easing */
function smootherstep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/** Organic dual-harmonic ocean swell wave returning values in [-1, 1] */
function organicWaveValue(normCoord: number, progress: number): number {
  const primary = Math.sin(normCoord * Math.PI * 2.25 - progress * Math.PI * 2.6);
  const secondary = Math.sin(normCoord * Math.PI * 4.1 + progress * Math.PI * 1.45);
  return 0.72 * primary + 0.28 * secondary;
}

/**
 * Draws a subtle edge-safe overscanned liquid warp of `source` onto `ctx` without EVER
 * exposing black gaps at the edges or stair-stepped blocks.
 */
function drawSmoothLiquidWarpedFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  w: number,
  h: number,
  axis: 'horizontal' | 'vertical',
  maxDisplacementPx: number,
  progress: number,
  directionSign: 1 | -1
): void {
  if (Math.abs(maxDisplacementPx) < 0.75) {
    ctx.drawImage(source, 0, 0, w, h);
    return;
  }

  // Overscan source slightly so lateral displacement never exposes black borders
  const pad = Math.ceil(Math.abs(maxDisplacementPx) * 1.35) + 2;

  if (axis === 'horizontal') {
    const slices = Math.max(96, Math.min(200, Math.round(h / 4)));
    const sliceH = h / slices;
    const drawW = w + pad * 2;
    for (let i = 0; i < slices; i += 1) {
      const sy = i * sliceH;
      const sh = Math.ceil(sliceH) + 1;
      const yNorm = (i + 0.5) / slices;
      const dx = organicWaveValue(yNorm, progress) * maxDisplacementPx * directionSign;
      ctx.drawImage(source, 0, sy, w, sh, -pad + dx, sy, drawW, sh);
    }
  } else {
    const slices = Math.max(96, Math.min(200, Math.round(w / 4)));
    const sliceW = w / slices;
    const drawH = h + pad * 2;
    for (let i = 0; i < slices; i += 1) {
      const sx = i * sliceW;
      const sw = Math.ceil(sliceW) + 1;
      const xNorm = (i + 0.5) / slices;
      const dy = organicWaveValue(xNorm, progress) * maxDisplacementPx * directionSign;
      ctx.drawImage(source, sx, 0, sw, h, sx, -pad + dy, sw, drawH);
    }
  }
}

/** Reusable offscreen scratch canvas for feathered liquid wave compositing (avoids GC churn) */
let waveScratchCanvas: HTMLCanvasElement | null = null;
function getWaveScratchCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (!waveScratchCanvas) {
    waveScratchCanvas = document.createElement('canvas');
  }
  if (waveScratchCanvas.width !== w || waveScratchCanvas.height !== h) {
    waveScratchCanvas.width = w;
    waveScratchCanvas.height = h;
  }
  return waveScratchCanvas;
}

/**
 * 7-step feathered alpha progression producing a dead-smooth optical S-curve feather:
 * cumulative visibility across the wave ribbon: 0.00 -> 0.12 -> 0.26 -> 0.42 -> 0.60 -> 0.78 -> 0.93 -> 1.00
 */
const FEATHER_WAVE_PASSES: ReadonlyArray<{ offsetFactor: number; alpha: number }> = [
  { offsetFactor: 1.0, alpha: 0.12 },
  { offsetFactor: 0.66, alpha: 0.16 },
  { offsetFactor: 0.33, alpha: 0.22 },
  { offsetFactor: 0.0, alpha: 0.3 },
  { offsetFactor: -0.33, alpha: 0.44 },
  { offsetFactor: -0.66, alpha: 0.68 },
  { offsetFactor: -1.0, alpha: 1.0 },
];

/**
 * Live 2D Canvas compositor rendering real visual transitions between outgoing (`fromCanvas`)
 * and incoming (`toCanvas`) frames at normalized `progress` (0..1).
 */
export function renderCanvasTransitionFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fromCanvas: HTMLCanvasElement,
  toCanvas: HTMLCanvasElement,
  transitionId: string,
  rawProgress: number,
  edge: TransitionEdgeKind = 'cut'
): void {
  const p = Math.max(0, Math.min(1, rawProgress));
  const eased = smoothstep(p);
  const silky = smootherstep(p);
  const tr = findStudioTransition(transitionId);
  const id = tr?.id ?? 'tr-dissolve';

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  switch (id) {
    case 'tr-wave': {
      // Cinema Fluid Liquid Wave:
      // 1) Edge-safe smooth liquid swell warp on outgoing Clip A (zero black tears, zero blocky strips)
      // 2) Pre-warped incoming Clip B composited across a 7-pass feathered smooth spline wave ribbon
      // 3) Ultra-clean subtle glass-refraction sheen along the wave crest
      const env = Math.sin(p * Math.PI);
      const smoothEnv = env * env; // quadratic bell: buttery entry & exit
      const featherHalfW = w * 0.11;
      const waveCurveAmp = w * 0.055 * env;
      const baseSweepX = silky * (w + featherHalfW * 2.4 + waveCurveAmp * 2) - (featherHalfW * 1.2 + waveCurveAmp);

      // Step 1: Outgoing clip with gentle liquid refraction drift (never exposes black edges)
      drawSmoothLiquidWarpedFrame(
        ctx,
        fromCanvas,
        w,
        h,
        'horizontal',
        w * 0.022 * smoothEnv,
        p,
        1
      );

      // Step 2: Prepare subtly counter-settling incoming clip (or direct if offscreen unavailable)
      const scratch = getWaveScratchCanvas(w, h);
      let incomingSource: HTMLCanvasElement = toCanvas;
      if (scratch) {
        const sCtx = scratch.getContext('2d');
        if (sCtx) {
          sCtx.clearRect(0, 0, w, h);
          drawSmoothLiquidWarpedFrame(
            sCtx,
            toCanvas,
            w,
            h,
            'horizontal',
            w * 0.018 * smoothEnv,
            p,
            -1
          );
          incomingSource = scratch;
        }
      }

      // Build continuous anti-aliased wave curve points (100 vertices => zero stair-stepping)
      const samples = 100;
      const crestX = new Float32Array(samples + 1);
      for (let i = 0; i <= samples; i += 1) {
        const yNorm = i / samples;
        crestX[i] = baseSweepX + organicWaveValue(yNorm, p) * waveCurveAmp;
      }

      // Composite incoming clip across the 7 feathered wave passes
      for (const pass of FEATHER_WAVE_PASSES) {
        const shiftX = pass.offsetFactor * featherHalfW;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-4, -4);
        ctx.lineTo(crestX[0] + shiftX, -4);
        for (let i = 0; i <= samples; i += 1) {
          const y = (i / samples) * h;
          ctx.lineTo(crestX[i] + shiftX, y);
        }
        ctx.lineTo(crestX[samples] + shiftX, h + 4);
        ctx.lineTo(-4, h + 4);
        ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = pass.alpha;
        ctx.drawImage(incomingSource, 0, 0, w, h);
        ctx.restore();
      }

      // Step 3: Whisper-subtle optical glass caustic highlight right along the sweeping wave crest
      if (p > 0.04 && p < 0.96) {
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= samples; i += 1) {
          const x = crestX[i];
          const y = (i / samples) * h;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.14 * env).toFixed(3)})`;
        ctx.lineWidth = Math.max(4, w * 0.016);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.filter = `blur(${Math.max(4, Math.round(w * 0.012))}px)`;
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'tr-wave-vertical': {
      // Cinema Fluid Vertical Wave Curtain (feathered spline + edge-safe overscan)
      const env = Math.sin(p * Math.PI);
      const smoothEnv = env * env;
      const featherHalfH = h * 0.11;
      const waveCurveAmp = h * 0.055 * env;
      const baseSweepY = silky * (h + featherHalfH * 2.4 + waveCurveAmp * 2) - (featherHalfH * 1.2 + waveCurveAmp);

      drawSmoothLiquidWarpedFrame(
        ctx,
        fromCanvas,
        w,
        h,
        'vertical',
        h * 0.022 * smoothEnv,
        p,
        1
      );

      const scratch = getWaveScratchCanvas(w, h);
      let incomingSource: HTMLCanvasElement = toCanvas;
      if (scratch) {
        const sCtx = scratch.getContext('2d');
        if (sCtx) {
          sCtx.clearRect(0, 0, w, h);
          drawSmoothLiquidWarpedFrame(
            sCtx,
            toCanvas,
            w,
            h,
            'vertical',
            h * 0.018 * smoothEnv,
            p,
            -1
          );
          incomingSource = scratch;
        }
      }

      const samples = 100;
      const crestY = new Float32Array(samples + 1);
      for (let i = 0; i <= samples; i += 1) {
        const xNorm = i / samples;
        crestY[i] = baseSweepY + organicWaveValue(xNorm, p) * waveCurveAmp;
      }

      for (const pass of FEATHER_WAVE_PASSES) {
        const shiftY = pass.offsetFactor * featherHalfH;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-4, -4);
        ctx.lineTo(w + 4, -4);
        ctx.lineTo(w + 4, crestY[samples] + shiftY);
        for (let i = samples; i >= 0; i -= 1) {
          const x = (i / samples) * w;
          ctx.lineTo(x, crestY[i] + shiftY);
        }
        ctx.lineTo(-4, crestY[0] + shiftY);
        ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = pass.alpha;
        ctx.drawImage(incomingSource, 0, 0, w, h);
        ctx.restore();
      }

      if (p > 0.04 && p < 0.96) {
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= samples; i += 1) {
          const x = (i / samples) * w;
          const y = crestY[i];
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.14 * env).toFixed(3)})`;
        ctx.lineWidth = Math.max(4, h * 0.016);
        ctx.filter = `blur(${Math.max(4, Math.round(h * 0.012))}px)`;
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'tr-wave-ripple': {
      // Smooth Feathered Concentric Water-Drop Ripple
      const cx = w * 0.5;
      const cy = h * 0.5;
      const env = Math.sin(p * Math.PI);
      const featherHalfR = Math.min(w, h) * 0.095;
      const maxR = Math.hypot(cx, cy) + featherHalfR * 1.4;
      const baseRadius = silky * (maxR + featherHalfR) - featherHalfR * 0.5;
      const rippleAmp = env * Math.min(w, h) * 0.028;
      const segs = 96;

      ctx.drawImage(fromCanvas, 0, 0, w, h);

      const zoom = 1 + env * 0.032;
      for (const pass of FEATHER_WAVE_PASSES) {
        const rOffset = pass.offsetFactor * featherHalfR;
        const passBaseR = baseRadius + rOffset;
        if (passBaseR <= 0.5) continue;
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= segs; i += 1) {
          const a = (i / segs) * Math.PI * 2;
          const r = Math.max(
            0,
            passBaseR +
              (Math.sin(a * 6 - p * 8) * 0.7 + Math.sin(a * 11 + p * 5) * 0.3) * rippleAmp
          );
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.clip();
        ctx.globalAlpha = pass.alpha;
        ctx.translate(cx, cy);
        ctx.scale(zoom, zoom);
        ctx.drawImage(toCanvas, -cx, -cy, w, h);
        ctx.restore();
      }

      if (p > 0.05 && p < 0.95 && baseRadius > 4) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.16 * env).toFixed(3)})`;
        ctx.lineWidth = Math.max(3, Math.min(w, h) * 0.012);
        ctx.filter = `blur(${Math.max(3, Math.round(Math.min(w, h) * 0.01))}px)`;
        ctx.beginPath();
        ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'tr-dip-black': {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      if (edge === 'outro') {
        // Full-duration cinema fade down to obsidian black at the end of the video
        ctx.globalAlpha = Math.max(0, 1 - silky);
        ctx.drawImage(fromCanvas, 0, 0, w, h);
      } else if (edge === 'intro') {
        // Full-duration cinema fade up from obsidian black at the start of the video
        ctx.globalAlpha = Math.min(1, silky);
        ctx.drawImage(toCanvas, 0, 0, w, h);
      } else if (p < 0.5) {
        ctx.globalAlpha = Math.max(0, 1 - smoothstep(p * 2));
        ctx.drawImage(fromCanvas, 0, 0, w, h);
      } else {
        ctx.globalAlpha = Math.min(1, smoothstep((p - 0.5) * 2));
        ctx.drawImage(toCanvas, 0, 0, w, h);
      }
      break;
    }

    case 'tr-dip-white': {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      if (edge === 'outro') {
        ctx.globalAlpha = Math.max(0, 1 - silky);
        ctx.drawImage(fromCanvas, 0, 0, w, h);
      } else if (edge === 'intro') {
        ctx.globalAlpha = Math.min(1, silky);
        ctx.drawImage(toCanvas, 0, 0, w, h);
      } else if (p < 0.5) {
        ctx.globalAlpha = Math.max(0, 1 - smoothstep(p * 2));
        ctx.drawImage(fromCanvas, 0, 0, w, h);
      } else {
        ctx.globalAlpha = Math.min(1, smoothstep((p - 0.5) * 2));
        ctx.drawImage(toCanvas, 0, 0, w, h);
      }
      break;
    }

    case 'tr-wipe-left': {
      const cutX = Math.round((1 - eased) * w);
      ctx.drawImage(fromCanvas, 0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(cutX, 0, w - cutX, h);
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'tr-wipe-right': {
      const cutX = Math.round(eased * w);
      ctx.drawImage(fromCanvas, 0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, cutX, h);
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'tr-wipe-up': {
      const cutY = Math.round((1 - eased) * h);
      ctx.drawImage(fromCanvas, 0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, cutY, w, h - cutY);
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'tr-wipe-down': {
      const cutY = Math.round(eased * h);
      ctx.drawImage(fromCanvas, 0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, cutY);
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'tr-wipe-diag-tl': {
      ctx.drawImage(fromCanvas, 0, 0, w, h);
      const span = (w + h) * eased;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(span, 0);
      ctx.lineTo(0, span);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'tr-slide-left': {
      const shift = Math.round(eased * w);
      ctx.drawImage(fromCanvas, -shift, 0, w, h);
      ctx.drawImage(toCanvas, w - shift, 0, w, h);
      break;
    }

    case 'tr-slide-right': {
      const shift = Math.round(eased * w);
      ctx.drawImage(fromCanvas, shift, 0, w, h);
      ctx.drawImage(toCanvas, shift - w, 0, w, h);
      break;
    }

    case 'tr-zoom-in': {
      const outScale = 1 + eased * 0.45;
      const inScale = 0.72 + eased * 0.28;
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(outScale, outScale);
      ctx.globalAlpha = 1 - eased;
      ctx.drawImage(fromCanvas, -w * 0.5, -h * 0.5, w, h);
      ctx.restore();

      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(inScale, inScale);
      ctx.globalAlpha = eased;
      ctx.drawImage(toCanvas, -w * 0.5, -h * 0.5, w, h);
      ctx.restore();
      break;
    }

    case 'tr-iris-open': {
      ctx.drawImage(fromCanvas, 0, 0, w, h);
      const maxR = Math.hypot(w * 0.5, h * 0.5);
      ctx.save();
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, maxR * eased, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'tr-radial-clock': {
      ctx.drawImage(fromCanvas, 0, 0, w, h);
      const maxR = Math.hypot(w, h);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.5);
      ctx.arc(
        w * 0.5,
        h * 0.5,
        maxR,
        -Math.PI / 2,
        -Math.PI / 2 + eased * Math.PI * 2
      );
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, w, h);
      ctx.restore();
      break;
    }

    case 'tr-pixelize': {
      const peak = Math.sin(p * Math.PI);
      const block = Math.max(1, Math.round(1 + peak * 28));
      const smallW = Math.max(8, Math.round(w / block));
      const smallH = Math.max(6, Math.round(h / block));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(fromCanvas, 0, 0, smallW, smallH);
      ctx.globalAlpha = eased;
      ctx.drawImage(toCanvas, 0, 0, smallW, smallH);
      ctx.globalAlpha = 1;
      ctx.drawImage(ctx.canvas, 0, 0, smallW, smallH, 0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      break;
    }

    case 'tr-squeeze-h': {
      const outW = Math.max(1, Math.round(w * (1 - eased)));
      const inW = Math.max(1, Math.round(w * eased));
      ctx.fillStyle = '#05070b';
      ctx.fillRect(0, 0, w, h);
      if (p < 0.5) {
        ctx.drawImage(fromCanvas, (w - outW) * 0.5, 0, outW, h);
      } else {
        ctx.drawImage(toCanvas, (w - inW) * 0.5, 0, inW, h);
      }
      break;
    }

    case 'tr-hblur': {
      const blurPx = (Math.sin(p * Math.PI) * 14).toFixed(1);
      ctx.filter = `blur(${blurPx}px)`;
      ctx.drawImage(fromCanvas, 0, 0, w, h);
      ctx.globalAlpha = eased;
      ctx.drawImage(toCanvas, 0, 0, w, h);
      ctx.filter = 'none';
      break;
    }

    case 'tr-luma-fade':
    case 'tr-dissolve':
    default: {
      ctx.drawImage(fromCanvas, 0, 0, w, h);
      ctx.globalAlpha = id === 'tr-luma-fade' ? eased * eased : eased;
      ctx.drawImage(toCanvas, 0, 0, w, h);
      break;
    }
  }

  ctx.restore();
}

export interface TransitionSegmentSpec {
  durationSec: number;
  transitionInId: string;
  transitionDurationSec: number;
  transitionOutId?: string;
  transitionOutDurationSec?: number;
  /** Independent per-cut audio crossfade between previous segment and this segment */
  audioCrossfadeId?: AudioCrossfadeType;
  /** Audio crossfade duration in seconds (0.1 .. 4.0) */
  audioCrossfadeDurationSec?: number;
}

export function resolveFfmpegAudioCrossfadeCurve(
  curveId: AudioCrossfadeType | string | null | undefined
): 'qsin' | 'tri' | 'exp' | null {
  switch (curveId) {
    case 'constant-power':
      return 'qsin';
    case 'constant-gain':
      return 'tri';
    case 'exponential':
      return 'exp';
    case 'none':
    default:
      return null;
  }
}

export interface FfmpegTransitionGraphOptions {
  width?: number;
  height?: number;
  fps?: number;
}

export interface FfmpegTransitionGraphResult {
  hasTransitions: boolean;
  filterComplex: string;
  videoOutLabel: string;
  audioOutLabel: string | null;
  expectedDurationSec?: number;
}

function isSimpleMatteFadeTransition(tr: StudioVideoTransition): 'black' | 'white' | null {
  if (tr.id === 'tr-dip-black' || tr.id === 'tr-dissolve' || tr.id === 'tr-luma-fade') {
    return 'black';
  }
  if (tr.id === 'tr-dip-white') {
    return 'white';
  }
  return null;
}

/**
 * Builds a deterministic FFmpeg 4.4–8.x `xfade` + `concat` + `acrossfade`
 * filter_complex string chaining single or multiple pre-normalized video segments.
 *
 * Critical guarantees for frame-exact playback across FFmpeg 4.x–8.x:
 * - Every input video stream is normalized with `fps=<fps>:round=near,settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p`
 *   so timebases (`AVTB`) and frame rates always match across `.mkv` inputs and `color=` mattes.
 * - Plain hard cuts (`tr-cut`) inside a sequence with other transitions use exact `concat=n=2`
 *   instead of a 0.02s `xfade`, eliminating any possibility of `offset` exceeding input 0 EOF and dropping clips.
 * - Real transitions clamp `offset` strictly within input 0's exact video duration and reset `settb=AVTB`
 *   between chained `xfade` nodes.
 */
export function buildFfmpegXfadeFilterGraph(
  segments: readonly TransitionSegmentSpec[],
  hasAudio: boolean,
  options?: FfmpegTransitionGraphOptions
): FfmpegTransitionGraphResult {
  if (segments.length === 0) {
    return {
      hasTransitions: false,
      filterComplex: '',
      videoOutLabel: '0:v',
      audioOutLabel: hasAudio ? '0:a' : null,
      expectedDurationSec: 0,
    };
  }

  const introTr = findStudioTransition(segments[0].transitionInId);
  const outroTr = findStudioTransition(segments[segments.length - 1].transitionOutId);

  const anyCutTransition = segments.slice(1).some((seg, idx) => {
    const prev = segments[idx];
    const hasAudioXfade =
      hasAudio && resolveFfmpegAudioCrossfadeCurve(seg.audioCrossfadeId) !== null;
    return (
      findStudioTransition(seg.transitionInId) !== null ||
      findStudioTransition(prev.transitionOutId) !== null ||
      hasAudioXfade
    );
  });

  if (!anyCutTransition && !introTr && !outroTr) {
    const sumDur = segments.reduce((acc, s) => acc + Math.max(0.2, s.durationSec), 0);
    return {
      hasTransitions: false,
      filterComplex: '',
      videoOutLabel: '0:v',
      audioOutLabel: hasAudio ? '0:a' : null,
      expectedDurationSec: Number(sumDur.toFixed(3)),
    };
  }

  const outW = Math.max(160, Math.round((options?.width ?? 1920) / 2) * 2);
  const outH = Math.max(90, Math.round((options?.height ?? 1080) / 2) * 2);
  const outFps = Math.max(15, Math.min(60, Math.round(options?.fps ?? 30)));
  const oneFrameSec = 1 / outFps;

  const filterParts: string[] = [];
  for (let i = 0; i < segments.length; i += 1) {
    const segDur = Math.max(0.2, segments[i].durationSec);
    // Uniform CFR + AVTB timebase + zero-based PTS guarantees `xfade` and `concat`
    // never reject mismatched timebases (e.g. Matroska 1/1000 vs lavfi 1/30) or drop frames.
    filterParts.push(
      `[${i}:v]fps=${outFps}:round=near,settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[xv${i}]`
    );
    if (hasAudio) {
      // Lock every clip's audio stream to uniform 48kHz float stereo AND exact video segment duration
      // so `acrossfade` and `concat` align to the exact millisecond with zero cumulative A/V drift.
      filterParts.push(
        `[${i}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,atrim=0:${segDur.toFixed(4)},asetpts=PTS-STARTPTS[xa${i}]`
      );
    }
  }

  let currentVideo = 'xv0';
  let currentAudio = 'xa0';
  let cumulativeDuration = Math.max(0.2, segments[0].durationSec);

  // Chain all cut boundaries across segments 1..N-1
  for (let i = 1; i < segments.length; i += 1) {
    const prev = segments[i - 1];
    const seg = segments[i];
    const segDur = Math.max(0.2, seg.durationSec);
    const incomingTr = findStudioTransition(seg.transitionInId);
    const outgoingTr = !incomingTr ? findStudioTransition(prev.transitionOutId) : null;
    const tr = incomingTr ?? outgoingTr;
    const outV = `vm${i}`;
    const outA = `am${i}`;
    const explicitAudioCurve = resolveFfmpegAudioCrossfadeCurve(seg.audioCrossfadeId);

    if (!tr) {
      // Hard cut (`tr-cut`): use frame-exact `concat` instead of a tiny `xfade`
      // so `offset` can never overshoot input 0 EOF and silently drop Clip 2+.
      filterParts.push(
        `[${currentVideo}][xv${i}]concat=n=2:v=1:a=0,settb=AVTB,setpts=PTS-STARTPTS[${outV}]`
      );
      if (hasAudio) {
        if (explicitAudioCurve) {
          // Non-overlapping `o=0` acrossfade applies the exact Constant Power / Constant Gain /
          // Exponential curve across the hard video cut while preserving exact total audio duration
          // (zero A/V lip-sync drift across the entire sequence).
          const maxAudioDur = Math.max(
            0.08,
            Math.min(cumulativeDuration * 0.45, segDur * 0.45)
          );
          const reqAudioDur = Math.max(0.1, Math.min(4.0, seg.audioCrossfadeDurationSec || 0.6));
          const acDur = Number(Math.min(maxAudioDur, reqAudioDur).toFixed(3));
          filterParts.push(
            `[${currentAudio}][xa${i}]acrossfade=d=${acDur}:o=0:c1=${explicitAudioCurve}:c2=${explicitAudioCurve},asetpts=PTS-STARTPTS[${outA}]`
          );
        } else {
          filterParts.push(
            `[${currentAudio}][xa${i}]concat=n=2:v=0:a=1,asetpts=PTS-STARTPTS[${outA}]`
          );
        }
      }
      currentVideo = outV;
      currentAudio = outA;
      cumulativeDuration = Math.max(0.2, cumulativeDuration + segDur);
      continue;
    }

    const maxAllowed = Math.max(0.05, Math.min(cumulativeDuration * 0.45, segDur * 0.45));
    const rawReq = incomingTr
      ? seg.transitionDurationSec || incomingTr.defaultDurationSec
      : prev.transitionOutDurationSec || tr.defaultDurationSec;
    const requestedDur = Math.max(0.15, Math.min(2.5, rawReq));
    const trDur = Number(Math.min(maxAllowed, requestedDur).toFixed(3));
    // Clamp offset strictly inside input 0's active video range (never past cumulativeDuration - trDur)
    const maxSafeOffset = Math.max(0.02, cumulativeDuration - Math.max(trDur, oneFrameSec * 2));
    const offset = Number(Math.min(maxSafeOffset, Math.max(0.02, cumulativeDuration - trDur)).toFixed(3));

    if (tr.ffmpegXfade === 'custom' && tr.ffmpegCustomExpr) {
      filterParts.push(
        `[${currentVideo}][xv${i}]xfade=transition=custom:duration=${trDur}:offset=${offset}:expr='${tr.ffmpegCustomExpr}',settb=AVTB[${outV}]`
      );
    } else {
      filterParts.push(
        `[${currentVideo}][xv${i}]xfade=transition=${tr.ffmpegXfade}:duration=${trDur}:offset=${offset},settb=AVTB[${outV}]`
      );
    }

    if (hasAudio) {
      if (seg.audioCrossfadeId === 'none') {
        // Explicit hard audio cut synced precisely to the overlapped video transition offset
        const trimPrevA = `atrim_prev_${i}`;
        filterParts.push(
          `[${currentAudio}]atrim=0:${offset.toFixed(4)},asetpts=PTS-STARTPTS[${trimPrevA}]`,
          `[${trimPrevA}][xa${i}]concat=n=2:v=0:a=1,asetpts=PTS-STARTPTS[${outA}]`
        );
      } else {
        // Selected curve (defaults to Constant Power `qsin`) synchronized to the exact video overlap
        const activeCurve = explicitAudioCurve ?? 'qsin';
        filterParts.push(
          `[${currentAudio}][xa${i}]acrossfade=d=${trDur}:o=1:c1=${activeCurve}:c2=${activeCurve}[${outA}]`
        );
      }
    }

    currentVideo = outV;
    currentAudio = outA;
    cumulativeDuration = Math.max(0.2, offset + segDur);
  }

  // Apply Opening Intro Transition on start of sequence (when set on Clip 0)
  if (introTr) {
    const inDur = Number(
      Math.min(
        cumulativeDuration * 0.42,
        Math.max(0.15, Math.min(2.5, segments[0].transitionDurationSec || introTr.defaultDurationSec))
      ).toFixed(3)
    );
    const simpleColor = isSimpleMatteFadeTransition(introTr);
    const nextV = 'vin';
    let introDelayMs = 0;
    if (simpleColor) {
      filterParts.push(
        `[${currentVideo}]fade=t=in:st=0:d=${inDur}:color=${simpleColor}[${nextV}]`
      );
    } else {
      // Stylized intro transition (e.g. Wave / Wipe / Iris from black into Clip 0)
      // Align matte timebase to AVTB so xfade never fails with 1/fps vs 1/1000 mismatch.
      const matteDur = Number((inDur + 0.08).toFixed(3));
      filterParts.push(
        `color=c=black:s=${outW}x${outH}:r=${outFps}:d=${matteDur},settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[intro_blk]`
      );
      if (introTr.ffmpegXfade === 'custom' && introTr.ffmpegCustomExpr) {
        filterParts.push(
          `[intro_blk][${currentVideo}]xfade=transition=custom:duration=${inDur}:offset=0.04:expr='${introTr.ffmpegCustomExpr}',settb=AVTB[${nextV}]`
        );
      } else {
        filterParts.push(
          `[intro_blk][${currentVideo}]xfade=transition=${introTr.ffmpegXfade}:duration=${inDur}:offset=0.04,settb=AVTB[${nextV}]`
        );
      }
      cumulativeDuration = Number((cumulativeDuration + 0.04).toFixed(3));
      introDelayMs = 40;
    }
    currentVideo = nextV;
    if (hasAudio) {
      const nextA = 'ain';
      const delayPrefix = introDelayMs > 0 ? `adelay=${introDelayMs}|${introDelayMs},` : '';
      filterParts.push(
        `[${currentAudio}]${delayPrefix}afade=t=in:st=0:d=${inDur}:curve=qsin,asetpts=PTS-STARTPTS[${nextA}]`
      );
      currentAudio = nextA;
    }
  }

  // Apply Closing Outro Transition at the end of the sequence (e.g. Dip to Black at end of video)
  if (outroTr) {
    const lastSeg = segments[segments.length - 1];
    const outDur = Number(
      Math.min(
        cumulativeDuration * 0.45,
        Math.max(0.15, Math.min(2.5, lastSeg.transitionOutDurationSec || outroTr.defaultDurationSec))
      ).toFixed(3)
    );
    const outStart = Number(Math.max(0.05, cumulativeDuration - outDur).toFixed(3));
    const simpleColor = isSimpleMatteFadeTransition(outroTr);
    const nextV = 'vout_pre';
    if (simpleColor) {
      filterParts.push(
        `[${currentVideo}]fade=t=out:st=${outStart}:d=${outDur}:color=${simpleColor}[${nextV}]`
      );
    } else {
      const matteDur = Number((outDur + 0.1).toFixed(3));
      filterParts.push(
        `color=c=black:s=${outW}x${outH}:r=${outFps}:d=${matteDur},settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[outro_blk]`
      );
      if (outroTr.ffmpegXfade === 'custom' && outroTr.ffmpegCustomExpr) {
        filterParts.push(
          `[${currentVideo}][outro_blk]xfade=transition=custom:duration=${outDur}:offset=${outStart}:expr='${outroTr.ffmpegCustomExpr}',settb=AVTB[${nextV}]`
        );
      } else {
        filterParts.push(
          `[${currentVideo}][outro_blk]xfade=transition=${outroTr.ffmpegXfade}:duration=${outDur}:offset=${outStart},settb=AVTB[${nextV}]`
        );
      }
      cumulativeDuration = Number((outStart + matteDur).toFixed(3));
    }
    currentVideo = nextV;
    if (hasAudio) {
      const nextA = 'aout_pre';
      filterParts.push(
        `[${currentAudio}]afade=t=out:st=${outStart}:d=${outDur}:curve=qsin[${nextA}]`
      );
      currentAudio = nextA;
    }
  }

  // Final video cadence guard: enforce exact CFR and clean zero-based timestamps on [vout]
  filterParts.push(
    `[${currentVideo}]fps=${outFps}:round=near,setpts=PTS-STARTPTS,format=yuv420p[vout]`
  );
  currentVideo = 'vout';

  // Final master audio guard: transparent soft peak limiter prevents overlapping crossfades
  // from ever clipping/crackling above 0 dBFS, and locks clean sample cadence
  if (hasAudio) {
    filterParts.push(
      `[${currentAudio}]alimiter=limit=0.97:attack=5:release=50,aresample=async=1:first_pts=0[aout]`
    );
    currentAudio = 'aout';
  }

  return {
    hasTransitions: true,
    filterComplex: filterParts.join(';'),
    videoOutLabel: `[${currentVideo}]`,
    audioOutLabel: hasAudio ? `[${currentAudio}]` : null,
    expectedDurationSec: Number(cumulativeDuration.toFixed(3)),
  };
}

/**
 * Builds a deterministic `concat` filter_complex graph for multi-clip sequences
 * without transitions. Avoids Matroska `-f concat` demuxer timestamp jumps by
 * normalizing every segment's CFR, timebase (`AVTB`), and exact audio duration.
 */
export function buildFfmpegPlainConcatFilterGraph(
  segmentDurationsSec: readonly number[],
  hasAudio: boolean,
  options?: { fps?: number }
): {
  filterComplex: string;
  videoOutLabel: string;
  audioOutLabel: string | null;
  expectedDurationSec: number;
} {
  const outFps = Math.max(15, Math.min(60, Math.round(options?.fps ?? 30)));
  const count = Math.max(1, segmentDurationsSec.length);
  const filterParts: string[] = [];
  const concatInputs: string[] = [];
  let totalDur = 0;

  for (let i = 0; i < count; i += 1) {
    const segDur = Math.max(0.2, Number(segmentDurationsSec[i]) || 0.2);
    totalDur += segDur;
    filterParts.push(
      `[${i}:v]fps=${outFps}:round=near,settb=AVTB,setpts=PTS-STARTPTS,format=yuv420p[cv${i}]`
    );
    if (hasAudio) {
      filterParts.push(
        `[${i}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,atrim=0:${segDur.toFixed(4)},asetpts=PTS-STARTPTS[ca${i}]`
      );
      concatInputs.push(`[cv${i}][ca${i}]`);
    } else {
      concatInputs.push(`[cv${i}]`);
    }
  }

  if (hasAudio) {
    filterParts.push(`${concatInputs.join('')}concat=n=${count}:v=1:a=1[vcat][acat]`);
    filterParts.push(`[vcat]fps=${outFps}:round=near,setpts=PTS-STARTPTS,format=yuv420p[vout]`);
    filterParts.push(
      `[acat]alimiter=limit=0.97:attack=5:release=50,aresample=async=1:first_pts=0[aout]`
    );
  } else {
    filterParts.push(`${concatInputs.join('')}concat=n=${count}:v=1:a=0[vcat]`);
    filterParts.push(`[vcat]fps=${outFps}:round=near,setpts=PTS-STARTPTS,format=yuv420p[vout]`);
  }

  return {
    filterComplex: filterParts.join(';'),
    videoOutLabel: '[vout]',
    audioOutLabel: hasAudio ? '[aout]' : null,
    expectedDurationSec: Number(totalDur.toFixed(3)),
  };
}


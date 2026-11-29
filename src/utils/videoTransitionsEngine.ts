/**
 * VEXORA Studio — Video Effect Transitions Engine
 * Pure logic + 2D Canvas live transition renderer + FFmpeg 4.4+ xfade filtergraph builder.
 * Supports Wave (featured favorite), Wave Vertical, Liquid Ripple, Dip to Black,
 * Dip to White, Cross Dissolve, Directional Wipes, Push Slides, Zoom Punch,
 * Iris Open/Close, Radial Clock, Pixelize, Squeeze, and Cinema Blur.
 */

import type { TimelineClipSlot } from './videoEditorPro200';

export type VideoTransitionCategory =
  | 'wave'
  | 'dissolve'
  | 'wipe'
  | 'motion'
  | 'stylized';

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

export const VIDEO_TRANSITION_DRAG_MIME = 'application/x-vexora-video-transition';
export const VIDEO_TRANSITION_TEXT_PREFIX = 'vexora-video-transition:';

export const STUDIO_VIDEO_TRANSITIONS: readonly StudioVideoTransition[] = [
  {
    id: 'tr-wave',
    name: 'Wave',
    shortLabel: 'Wave',
    category: 'wave',
    featured: true,
    defaultDurationSec: 0.85,
    description: 'Fluid horizontal sine-wave liquid ripple morph between clips.',
    ffmpegXfade: 'custom',
    ffmpegCustomExpr:
      'if(lt(X/W+0.085*sin(Y/H*18+P*10)*sin(P*PI),P*1.18-0.09),B,A)',
  },
  {
    id: 'tr-dip-black',
    name: 'Dip to Black',
    shortLabel: 'Dip Black',
    category: 'dissolve',
    featured: true,
    defaultDurationSec: 0.8,
    description: 'Classic Premiere cinema fade down through obsidian black into the next shot.',
    ffmpegXfade: 'fadeblack',
  },
  {
    id: 'tr-wave-vertical',
    name: 'Wave Vertical',
    shortLabel: 'Wave V',
    category: 'wave',
    defaultDurationSec: 0.85,
    description: 'Vertical undulating wave curtain sweeping down across the frame.',
    ffmpegXfade: 'custom',
    ffmpegCustomExpr:
      'if(lt(Y/H+0.085*sin(X/W*16+P*10)*sin(P*PI),P*1.18-0.09),B,A)',
  },
  {
    id: 'tr-wave-ripple',
    name: 'Liquid Ripple',
    shortLabel: 'Ripple',
    category: 'wave',
    defaultDurationSec: 0.9,
    description: 'Concentric shockwave rings radiating outward from center to reveal the next clip.',
    ffmpegXfade: 'custom',
    ffmpegCustomExpr:
      'if(lt(hypot((X-W/2)/W,(Y-H/2)/H)+0.05*sin(hypot((X-W/2)/W,(Y-H/2)/H)*28-P*12)*sin(P*PI),P*0.85),B,A)',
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
  if (!transitionId || transitionId === 'tr-cut') return null;
  // Backwards compatibility alias from older batch button ('tr-cross-dissolve' -> 'tr-dissolve')
  const normalized = transitionId === 'tr-cross-dissolve' ? 'tr-dissolve' : transitionId;
  return STUDIO_VIDEO_TRANSITIONS.find((t) => t.id === normalized) ?? null;
}

export function getTransitionShortLabel(transitionId: string | null | undefined): string {
  if (!transitionId || transitionId === 'tr-cut') return 'Cut';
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
  outgoingSlot: TimelineClipSlot;
  incomingSlot: TimelineClipSlot;
  transition: StudioVideoTransition;
  /** Transition window duration in seconds (clamped safely to adjacent clip durations) */
  durationSec: number;
  /** Timeline timestamp where the cut sits */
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
 * Resolves whether `playheadSec` is currently inside an active cut transition between
 * two consecutive clips on Track V1.
 * Transitions center symmetrically across the cut boundary `[cut - d/2, cut + d/2]`
 * and clamp safely to at most 45% of each adjacent clip's effective duration.
 */
export function resolveActiveTransitionAtTime(
  slots: readonly TimelineClipSlot[],
  playheadSec: number
): ActiveTransitionState | null {
  if (slots.length < 2) return null;
  const t = Math.max(0, playheadSec);

  for (let i = 1; i < slots.length; i += 1) {
    const outgoing = slots[i - 1];
    const incoming = slots[i];
    const tr = findStudioTransition(incoming.clip.transitionInId);
    if (!tr) continue;

    const requestedDur = Math.max(
      0.15,
      Math.min(3.0, incoming.clip.transitionDurationSec || tr.defaultDurationSec)
    );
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
  return null;
}

/** Smooth cubic ease-in-out helper for fluid motion curves */
function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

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
  rawProgress: number
): void {
  const p = Math.max(0, Math.min(1, rawProgress));
  const eased = smoothstep(p);
  const tr = findStudioTransition(transitionId);
  const id = tr?.id ?? 'tr-dissolve';

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  switch (id) {
    case 'tr-wave': {
      // Horizontal liquid wave ripple: sinusoidal strip displacement + animated undulating wave curtain
      const strips = 48;
      const stripH = h / strips;
      const amp = Math.sin(p * Math.PI) * w * 0.085;
      const wavePhase = p * Math.PI * 4.5;
      const freq = Math.PI * 5.0;

      // Base background dark fill so edges displaced by wave stay crisp
      ctx.fillStyle = '#05070b';
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < strips; i += 1) {
        const sy = i * stripH;
        const sh = Math.ceil(stripH + 1);
        const yNorm = i / strips;
        const wave = Math.sin(yNorm * freq + wavePhase);
        const dxOut = wave * amp;
        const dxIn = -wave * amp * 0.85;
        // Waving liquid reveal frontier sweeping smoothly left-to-right
        const seamX = Math.max(
          0,
          Math.min(w, (eased * 1.24 - 0.12 + wave * 0.095 * Math.sin(p * Math.PI)) * w)
        );

        // Outgoing strip (right of seam) with horizontal wave ripple
        ctx.save();
        ctx.beginPath();
        ctx.rect(seamX, sy, Math.max(0, w - seamX), sh);
        ctx.clip();
        ctx.drawImage(fromCanvas, 0, sy, w, sh, dxOut, sy, w, sh);
        ctx.restore();

        // Incoming strip (left of seam) with counter-phase wave settling to 0
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, sy, seamX, sh);
        ctx.clip();
        ctx.drawImage(toCanvas, 0, sy, w, sh, dxIn, sy, w, sh);
        ctx.restore();

        // Subtle specular liquid crest shimmer right along the wave frontier
        if (p > 0.04 && p < 0.96) {
          const glowW = Math.max(4, w * 0.018);
          const grad = ctx.createLinearGradient(seamX - glowW, sy, seamX + glowW, sy);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
          grad.addColorStop(0.5, `rgba(186, 230, 253, ${(0.32 * Math.sin(p * Math.PI)).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(seamX - glowW, sy, glowW * 2, sh);
        }
      }
      break;
    }

    case 'tr-wave-vertical': {
      // Vertical wave curtain: undulating vertical columns sweeping top-to-bottom
      const cols = 48;
      const colW = w / cols;
      const amp = Math.sin(p * Math.PI) * h * 0.085;
      const wavePhase = p * Math.PI * 4.5;
      const freq = Math.PI * 5.0;

      ctx.fillStyle = '#05070b';
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < cols; i += 1) {
        const sx = i * colW;
        const sw = Math.ceil(colW + 1);
        const xNorm = i / cols;
        const wave = Math.sin(xNorm * freq + wavePhase);
        const dyOut = wave * amp;
        const dyIn = -wave * amp * 0.85;
        const seamY = Math.max(
          0,
          Math.min(h, (eased * 1.24 - 0.12 + wave * 0.095 * Math.sin(p * Math.PI)) * h)
        );

        ctx.save();
        ctx.beginPath();
        ctx.rect(sx, seamY, sw, Math.max(0, h - seamY));
        ctx.clip();
        ctx.drawImage(fromCanvas, sx, 0, sw, h, sx, dyOut, sw, h);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.rect(sx, 0, sw, seamY);
        ctx.clip();
        ctx.drawImage(toCanvas, sx, 0, sw, h, sx, dyIn, sw, h);
        ctx.restore();
      }
      break;
    }

    case 'tr-wave-ripple': {
      // Concentric ripple wave expanding from center
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.hypot(cx, cy) * 1.08;
      const radius = eased * maxR;

      ctx.drawImage(fromCanvas, 0, 0, w, h);

      // Clip incoming clip to rippled circular wave frontier
      ctx.save();
      ctx.beginPath();
      const segs = 64;
      const rippleAmp = Math.sin(p * Math.PI) * Math.min(w, h) * 0.045;
      for (let i = 0; i <= segs; i += 1) {
        const a = (i / segs) * Math.PI * 2;
        const r = Math.max(0, radius + Math.sin(a * 10 + p * 12) * rippleAmp);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.clip();
      const zoom = 1 + Math.sin(p * Math.PI) * 0.05;
      ctx.translate(cx, cy);
      ctx.scale(zoom, zoom);
      ctx.drawImage(toCanvas, -cx, -cy, w, h);
      ctx.restore();

      // Subtle concentric shockwave highlight ring
      if (p > 0.04 && p < 0.96) {
        ctx.strokeStyle = `rgba(186, 230, 253, ${(0.42 * Math.sin(p * Math.PI)).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1, radius), 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'tr-dip-black': {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      if (p < 0.5) {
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
      if (p < 0.5) {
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
}

export interface FfmpegTransitionGraphResult {
  hasTransitions: boolean;
  filterComplex: string;
  videoOutLabel: string;
  audioOutLabel: string | null;
}

/**
 * Builds a deterministic FFmpeg 4.4+ `xfade` (+ `acrossfade`) filter_complex string
 * chaining multiple pre-normalized video segments with Wave, Dip to Black, Dissolve,
 * Wipe, Slide, Iris, Radial, Pixelize, or Squeeze transitions.
 */
export function buildFfmpegXfadeFilterGraph(
  segments: readonly TransitionSegmentSpec[],
  hasAudio: boolean
): FfmpegTransitionGraphResult {
  if (segments.length < 2) {
    return {
      hasTransitions: false,
      filterComplex: '',
      videoOutLabel: '0:v',
      audioOutLabel: hasAudio ? '0:a' : null,
    };
  }

  const anyTransition = segments
    .slice(1)
    .some((seg) => findStudioTransition(seg.transitionInId) !== null);

  if (!anyTransition) {
    return {
      hasTransitions: false,
      filterComplex: '',
      videoOutLabel: '0:v',
      audioOutLabel: hasAudio ? '0:a' : null,
    };
  }

  const filterParts: string[] = [];
  // Normalize timestamps/timebase across all input segments so xfade never fails with mismatched timebases
  for (let i = 0; i < segments.length; i += 1) {
    filterParts.push(`[${i}:v]setpts=PTS-STARTPTS,format=yuv420p[xv${i}]`);
    if (hasAudio) {
      filterParts.push(`[${i}:a]asetpts=PTS-STARTPTS[xa${i}]`);
    }
  }

  let currentVideo = 'xv0';
  let currentAudio = 'xa0';
  let cumulativeDuration = Math.max(0.2, segments[0].durationSec);

  for (let i = 1; i < segments.length; i += 1) {
    const seg = segments[i];
    const segDur = Math.max(0.2, seg.durationSec);
    const tr = findStudioTransition(seg.transitionInId);
    const outV = i === segments.length - 1 ? 'vout' : `vm${i}`;
    const outA = i === segments.length - 1 ? 'aout' : `am${i}`;

    // Safe overlap duration clamped to <= 45% of shortest adjacent segment
    const maxAllowed = Math.max(0.05, Math.min(cumulativeDuration * 0.45, segDur * 0.45));
    const requestedDur = tr
      ? Math.max(0.15, Math.min(2.5, seg.transitionDurationSec || tr.defaultDurationSec))
      : 0.04;
    const trDur = Number(Math.min(maxAllowed, requestedDur).toFixed(3));
    const offset = Number(Math.max(0.02, cumulativeDuration - trDur).toFixed(3));

    if (tr && tr.ffmpegXfade === 'custom' && tr.ffmpegCustomExpr) {
      filterParts.push(
        `[${currentVideo}][xv${i}]xfade=transition=custom:duration=${trDur}:offset=${offset}:expr='${tr.ffmpegCustomExpr}'[${outV}]`
      );
    } else {
      const xfadeName = tr ? tr.ffmpegXfade : 'fade';
      filterParts.push(
        `[${currentVideo}][xv${i}]xfade=transition=${xfadeName}:duration=${trDur}:offset=${offset}[${outV}]`
      );
    }

    if (hasAudio) {
      filterParts.push(
        `[${currentAudio}][xa${i}]acrossfade=d=${trDur}:c1=tri:c2=tri[${outA}]`
      );
    }

    currentVideo = outV;
    currentAudio = outA;
    cumulativeDuration = Math.max(0.2, cumulativeDuration + segDur - trDur);
  }

  return {
    hasTransitions: true,
    filterComplex: filterParts.join(';'),
    videoOutLabel: `[${currentVideo}]`,
    audioOutLabel: hasAudio ? `[${currentAudio}]` : null,
  };
}

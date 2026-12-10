/**
 * TRGVC Studio — Apex 1,000 Video Editing Features (#1201–#2200)
 * Pure, decoupled TypeScript catalog, search/filter engine & state-mutating executor
 * powering 1,000 additional executable NLE video editing features across 20 categories (50 each).
 */

import {
  buildTimelineLayout,
  computeClipEffectiveDurationSec,
  computeTimelineTotalDurationSec,
  duplicateVideoClip,
  exportVideoTimelineAsEdl,
  exportVideoTimelineAsFcpxml,
  getClipActiveVfxIds,
  splitVideoClipAtTimelineTime,
  type AudioCrossfadeType,
  type VideoClipItem,
  type VideoColorGradeSettings,
  type VideoEditorExportOptions,
  type VideoEditorFormatId,
  type VideoTitleOverlaySettings,
  type VideoTransformSettings,
} from './videoEditorPro200';
import type { VideoPreviewPerfConfig } from './videoEditorUltra500';
import type {
  VideoAudioMixerSettings,
  VideoChromaKeySettings,
  VideoEasingCurve,
  VideoFrameMaskSettings,
  VideoMotionKeyframePoint,
  VideoMotionKeyframeState,
} from './videoProTools';
import {
  applyAudioCrossfadeToAllCuts,
  applyAudioCrossfadeToClip,
  createFreezeFrameAtPlayhead,
  createNextTimelineTrack,
  DEFAULT_TIMELINE_TRACKS,
  exportMarkersAsChaptersText,
  inferTrackKind,
  magneticCloseTrackGaps,
  magneticExtractRange,
  rippleTrimClipToPlayhead,
  TIMELINE_CLIP_COLOR_PALETTE,
  TIMELINE_MAX_ZOOM_PCT,
  TIMELINE_MIN_ZOOM_PCT,
  updateClipColorTag,
  type AudioTrackClip,
  type BrollOverlayClip,
  type BrollOverlayLayout,
  type TimelineMarker,
  type TimelineToolMode,
  type TimelineTrackState,
} from './videoTimelinePro';
import { VIDEO_APEX_1000_PART_A } from './videoEditorApex1000DataA';
import { VIDEO_APEX_1000_PART_B } from './videoEditorApex1000DataB';
import {
  VIDEO_APEX_1000_CATEGORIES,
  type VideoApex1000Category,
  type VideoApex1000CategoryMeta,
  type VideoApex1000ExecContext,
  type VideoApex1000ExecResult,
  type VideoApex1000Feature,
} from './videoEditorApex1000Types';

export {
  VIDEO_APEX_1000_CATEGORIES,
  type VideoApex1000Category,
  type VideoApex1000CategoryMeta,
  type VideoApex1000ExecContext,
  type VideoApex1000ExecResult,
  type VideoApex1000Feature,
};

export const VIDEO_APEX_1000_FEATURES: readonly VideoApex1000Feature[] = [
  ...VIDEO_APEX_1000_PART_A,
  ...VIDEO_APEX_1000_PART_B,
];

const APEX_BY_ID = new Map<string, VideoApex1000Feature>(
  VIDEO_APEX_1000_FEATURES.map((f) => [f.id, f])
);

export function findVideoApex1000Feature(id: string): VideoApex1000Feature | undefined {
  return APEX_BY_ID.get(id);
}

export function filterVideoApex1000Features(
  category: 'all' | VideoApex1000Category,
  searchQuery: string
): VideoApex1000Feature[] {
  const q = searchQuery.trim().toLowerCase();
  const numericQuery = q.startsWith('#') ? q.slice(1) : q;
  return VIDEO_APEX_1000_FEATURES.filter((feat) => {
    if (category !== 'all' && feat.category !== category) return false;
    if (!q) return true;
    if (String(feat.number) === numericQuery || String(feat.localIndex) === numericQuery) {
      return true;
    }
    return (
      feat.name.toLowerCase().includes(q) ||
      feat.description.toLowerCase().includes(q) ||
      feat.badge.toLowerCase().includes(q) ||
      feat.category.toLowerCase().includes(q) ||
      `#${feat.number}`.includes(q)
    );
  });
}

let apexIdCounter = 1;
function nextApexUid(prefix: string): string {
  apexIdCounter += 1;
  return `${prefix}-ax-${Date.now().toString(36)}-${apexIdCounter}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function resolveTargetClip(ctx: VideoApex1000ExecContext): VideoClipItem | null {
  if (ctx.clips.length === 0) return null;
  return ctx.clips.find((c) => c.id === ctx.selectedClipId) ?? ctx.clips[0];
}

function toValidExportFps(raw: unknown, fallback: 24 | 25 | 30 | 50 | 60): 24 | 25 | 30 | 50 | 60 {
  const n = Number(raw);
  if (n === 24 || n === 25 || n === 30 || n === 50 || n === 60) return n;
  return fallback;
}

function buildMultiKeyframes(
  mode: string,
  base: VideoMotionKeyframeState
): VideoMotionKeyframePoint[] {
  if (mode === 'pulse') {
    return [
      { id: 'kf-0', time01: 0, scale: 1.0, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-50', time01: 0.5, scale: 1.18, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-100', time01: 1, scale: 1.0, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
    ];
  }
  if (mode === 'heartbeat') {
    return [
      { id: 'kf-0', time01: 0, scale: 1.0, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-28', time01: 0.28, scale: 1.15, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-55', time01: 0.55, scale: 1.04, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-78', time01: 0.78, scale: 1.2, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-100', time01: 1, scale: 1.04, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
    ];
  }
  if (mode === 'pendulum') {
    return [
      { id: 'kf-0', time01: 0, scale: 1.12, offsetXPct: -4, offsetYPct: 0, rotationDeg: -2, opacityPct: 100 },
      { id: 'kf-50', time01: 0.5, scale: 1.14, offsetXPct: 4, offsetYPct: 0, rotationDeg: 2, opacityPct: 100 },
      { id: 'kf-100', time01: 1, scale: 1.12, offsetXPct: -4, offsetYPct: 0, rotationDeg: -2, opacityPct: 100 },
    ];
  }
  if (mode === 'impact') {
    return [
      { id: 'kf-0', time01: 0, scale: 1.16, offsetXPct: -3, offsetYPct: 2, rotationDeg: -2, opacityPct: 100 },
      { id: 'kf-15', time01: 0.15, scale: 1.12, offsetXPct: 3, offsetYPct: -2, rotationDeg: 1.8, opacityPct: 100 },
      { id: 'kf-32', time01: 0.32, scale: 1.09, offsetXPct: -1.5, offsetYPct: 1, rotationDeg: -0.8, opacityPct: 100 },
      { id: 'kf-100', time01: 1, scale: 1.06, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
    ];
  }
  if (mode === 'opac-in') {
    return [
      { id: 'kf-0', time01: 0, scale: 1.06, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 0 },
      { id: 'kf-35', time01: 0.35, scale: 1.02, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-100', time01: 1, scale: 1.0, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
    ];
  }
  if (mode === 'opac-out') {
    return [
      { id: 'kf-0', time01: 0, scale: 1.0, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-70', time01: 0.7, scale: 1.04, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-100', time01: 1, scale: 1.06, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 0 },
    ];
  }
  if (mode === 'opac-dip') {
    return [
      { id: 'kf-0', time01: 0, scale: 1.02, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
      { id: 'kf-50', time01: 0.5, scale: 1.05, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 70 },
      { id: 'kf-100', time01: 1, scale: 1.08, offsetXPct: 0, offsetYPct: 0, rotationDeg: 0, opacityPct: 100 },
    ];
  }
  return [
    {
      id: 'kf-0',
      time01: 0,
      scale: base.startScale,
      offsetXPct: base.startX,
      offsetYPct: base.startY,
      rotationDeg: base.startRotDeg,
      opacityPct: 100,
    },
    {
      id: 'kf-100',
      time01: 1,
      scale: base.endScale,
      offsetXPct: base.endX,
      offsetYPct: base.endY,
      rotationDeg: base.endRotDeg,
      opacityPct: 100,
    },
  ];
}

function buildTrackPreset(preset: string): TimelineTrackState[] {
  const base = DEFAULT_TIMELINE_TRACKS.map((t) => ({ ...t }));
  if (preset === 'default') return base;
  let tracks = base;
  if (preset === 'documentary') {
    const v3 = createNextTimelineTrack(tracks, 'video');
    if (v3) tracks = v3.tracks;
    const p1 = createNextTimelineTrack(tracks, 'picture');
    if (p1) tracks = p1.tracks;
    const a3 = createNextTimelineTrack(tracks, 'audio');
    if (a3) tracks = a3.tracks;
    return tracks;
  }
  if (preset === 'music-video') {
    const v3 = createNextTimelineTrack(tracks, 'video');
    if (v3) tracks = v3.tracks;
    const v4 = createNextTimelineTrack(tracks, 'video');
    if (v4) tracks = v4.tracks;
    const a3 = createNextTimelineTrack(tracks, 'audio');
    if (a3) tracks = a3.tracks;
    return tracks;
  }
  if (preset === 'podcast') {
    const p1 = createNextTimelineTrack(tracks, 'picture');
    if (p1) tracks = p1.tracks;
    const a3 = createNextTimelineTrack(tracks, 'audio');
    if (a3) tracks = a3.tracks;
    const a4 = createNextTimelineTrack(tracks, 'audio');
    if (a4) tracks = a4.tracks;
    return tracks;
  }
  return tracks;
}

function escapeCsvCell(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function executeVideoApex1000Feature(
  featureId: string,
  ctx: VideoApex1000ExecContext
): VideoApex1000ExecResult {
  const feat = findVideoApex1000Feature(featureId);
  if (!feat) {
    return { applied: false, summary: `Unknown Apex tool: ${featureId}` };
  }

  const p = feat.payload;
  const kind = String(p.kind ?? '');
  const totalSec = Math.max(0, computeTimelineTotalDurationSec(ctx.clips));
  const targetClip = resolveTargetClip(ctx);

  switch (kind) {
    // -----------------------------------------------------------------------
    // 1. MAGNETIC EASY CUT
    // -----------------------------------------------------------------------
    case 'set-magnetic': {
      const enabled = Boolean(p.enabled);
      return {
        applied: true,
        nextMagneticRippleEnabled: enabled,
        summary: `#${feat.number} ${feat.name}: Magnetic Auto-Attach is now ${enabled ? 'ON' : 'OFF'}.`,
      };
    }

    case 'ripple-trim': {
      const side = p.side === 'right' ? 'right' : 'left';
      if (ctx.clips.length === 0) {
        return {
          applied: true,
          nextMagneticRippleEnabled: true,
          summary: `#${feat.number} ${feat.name}: Magnetic ripple armed (import a clip to trim at playhead).`,
        };
      }
      const probeSec =
        ctx.playheadSec > 0.05 && ctx.playheadSec < totalSec - 0.05
          ? ctx.playheadSec
          : Number((totalSec * 0.5).toFixed(2));
      const trimmed = rippleTrimClipToPlayhead(ctx.clips, probeSec, side);
      return {
        applied: true,
        nextMagneticRippleEnabled: true,
        nextClips: trimmed.clips,
        nextPlayheadSec: trimmed.newPlayheadSec,
        summary:
          trimmed.removedSec > 0
            ? `#${feat.number} ${feat.name}: Trimmed ${trimmed.removedSec.toFixed(2)}s and magnetically attached clips flush.`
            : `#${feat.number} ${feat.name}: Playhead already aligned to clip boundary (Magnetic Ripple ON).`,
      };
    }

    case 'magnetic-split': {
      const xfade = (p.xfade as AudioCrossfadeType) ?? 'constant-power';
      const dur = Number(p.dur ?? 0.35);
      if (ctx.clips.length === 0) {
        return {
          applied: true,
          nextMagneticRippleEnabled: true,
          summary: `#${feat.number} ${feat.name}: Ready — import footage to magnetic split at playhead.`,
        };
      }
      const splitAt =
        ctx.playheadSec > 0.25 && ctx.playheadSec < totalSec - 0.25
          ? ctx.playheadSec
          : Number((totalSec * 0.5).toFixed(2));
      const splitRes = splitVideoClipAtTimelineTime(ctx.clips, splitAt, nextApexUid('clip'), {
        audioCrossfadeId: xfade,
        audioCrossfadeDurationSec: xfade === 'none' ? 0 : dur,
      });
      const nextClips = splitRes.clips;
      return {
        applied: true,
        nextMagneticRippleEnabled: true,
        nextClips,
        nextSelectedClipId: splitRes.createdClipId ?? ctx.selectedClipId,
        summary: `#${feat.number} ${feat.name}: Split clip at ${splitAt.toFixed(2)}s${xfade !== 'none' ? ` with ${dur.toFixed(2)}s ${xfade} audio crossfade` : ''}.`,
      };
    }

    case 'magnetic-extract': {
      if (ctx.clips.length === 0) {
        return {
          applied: true,
          nextMagneticRippleEnabled: true,
          summary: `#${feat.number} ${feat.name}: Ready — mark In/Out on a clip to magnetically extract.`,
        };
      }
      const inSec = ctx.inOut.inSec ?? Number((totalSec * 0.25).toFixed(2));
      const outSec = ctx.inOut.outSec ?? Number((totalSec * 0.6).toFixed(2));
      const res = magneticExtractRange(ctx.clips, inSec, outSec, () => nextApexUid('clip'));
      return {
        applied: true,
        nextMagneticRippleEnabled: true,
        nextClips: res.clips.length > 0 ? res.clips : ctx.clips,
        nextInOut: { inSec: null, outSec: null },
        nextPlayheadSec: Math.min(inSec, computeTimelineTotalDurationSec(res.clips)),
        summary: `#${feat.number} ${feat.name}: Extracted ${res.extractedSec.toFixed(2)}s and closed gap magnetically.`,
      };
    }

    case 'close-gaps': {
      const trackId = typeof p.trackId === 'string' ? p.trackId : undefined;
      const anchorZero = Boolean(p.anchorZero);
      const nextBroll = magneticCloseTrackGaps(ctx.brollClips, trackId, anchorZero);
      const nextAudio = trackId
        ? ctx.audioClips
        : magneticCloseTrackGaps(ctx.audioClips, undefined, anchorZero);
      return {
        applied: true,
        nextMagneticRippleEnabled: true,
        nextBrollClips: nextBroll,
        nextAudioClips: nextAudio,
        summary: `#${feat.number} ${feat.name}: Closed gaps across ${trackId ? trackId.toUpperCase() : 'all overlay & audio tracks'}${anchorZero ? ' from 00:00' : ''}.`,
      };
    }

    case 'freeze-hold': {
      const holdSec = clamp(Number(p.sec ?? 2), 0.5, 10);
      if (ctx.clips.length === 0) {
        return {
          applied: true,
          nextMagneticRippleEnabled: true,
          summary: `#${feat.number} ${feat.name}: Import a clip to insert a ${holdSec.toFixed(1)}s freeze hold.`,
        };
      }
      const atSec =
        ctx.playheadSec > 0.1 && ctx.playheadSec < totalSec - 0.1
          ? ctx.playheadSec
          : Number((totalSec * 0.5).toFixed(2));
      const res = createFreezeFrameAtPlayhead(
        ctx.clips,
        atSec,
        nextApexUid('hold'),
        nextApexUid('tail'),
        holdSec
      );
      return {
        applied: true,
        nextClips: res.clips,
        nextSelectedClipId: res.createdClipId ?? ctx.selectedClipId,
        summary: `#${feat.number} ${feat.name}: Inserted ${holdSec.toFixed(1)}s hold frame at ${atSec.toFixed(2)}s.`,
      };
    }

    case 'batch-shave': {
      const edge = p.edge === 'out' ? 'out' : 'in';
      const delta = Number(p.delta ?? 0.25);
      const nextClips = ctx.clips.map((c) => {
        if (edge === 'in') {
          const nextStart = Number(
            Math.min(c.trimEndSec - 0.35, Math.max(0, c.trimStartSec + Math.abs(delta))).toFixed(3)
          );
          return { ...c, trimStartSec: nextStart };
        }
        const nextEnd = Number(
          Math.max(c.trimStartSec + 0.35, c.trimEndSec - Math.abs(delta)).toFixed(3)
        );
        return { ...c, trimEndSec: nextEnd };
      });
      return {
        applied: true,
        nextMagneticRippleEnabled: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Magnetically shaved ${Math.abs(delta).toFixed(2)}s off ${edge === 'in' ? 'clip heads' : 'clip tails'} across ${nextClips.length} clip(s).`,
      };
    }

    case 'equalize-clips': {
      const targetDur = clamp(Number(p.sec ?? 2), 0.25, 30);
      const nextClips = ctx.clips.map((c) => {
        const srcNeeded = targetDur * Math.max(0.25, c.speed || 1);
        const maxEnd = Math.min(c.sourceDurationSec, c.trimStartSec + srcNeeded);
        const nextEnd = Number(Math.max(c.trimStartSec + 0.25, maxEnd).toFixed(3));
        return { ...c, trimEndSec: nextEnd };
      });
      return {
        applied: true,
        nextMagneticRippleEnabled: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Packed ${nextClips.length} clip(s) to ${targetDur}s rhythmic pace.`,
      };
    }

    case 'tag-clip': {
      const color = String(p.color ?? '#2d8ceb');
      const nextClips = targetClip ? updateClipColorTag(ctx.clips, targetClip.id, color) : ctx.clips;
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Tagged ${targetClip ? targetClip.name : 'active clip'} (${color}).`,
      };
    }

    case 'alt-clip-colors': {
      const nextClips = ctx.clips.map((c, idx) => ({
        ...c,
        colorTag: TIMELINE_CLIP_COLOR_PALETTE[idx % TIMELINE_CLIP_COLOR_PALETTE.length].hex,
      }));
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Color-coded ${nextClips.length} clip(s) with alternating palette tags.`,
      };
    }

    // -----------------------------------------------------------------------
    // 2. AUDIO CROSSFADES & TRACK A1 SCULPTING
    // -----------------------------------------------------------------------
    case 'clip-axf': {
      const curve = (p.curve as AudioCrossfadeType) ?? 'constant-power';
      const dur = Number(p.dur ?? 0.6);
      const applyAll = Boolean(p.all);
      let nextClips = ctx.clips;
      if (ctx.clips.length > 1) {
        if (applyAll) {
          nextClips = applyAudioCrossfadeToAllCuts(ctx.clips, curve, dur);
        } else {
          const targetIdx = ctx.clips.findIndex((c) => c.id === ctx.selectedClipId);
          const seamClip = targetIdx > 0 ? ctx.clips[targetIdx] : ctx.clips[1];
          nextClips = applyAudioCrossfadeToClip(ctx.clips, seamClip.id, curve, dur);
        }
      }
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Applied ${curve}${curve !== 'none' ? ` (${dur.toFixed(2)}s)` : ''} ${applyAll ? 'across all cuts' : 'on active cut'}.`,
      };
    }

    case 'batch-a1-fade': {
      const edge = String(p.edge ?? 'both');
      const sec = clamp(Number(p.sec ?? 0.5), 0, 5);
      const nextClips = ctx.clips.map((c) => ({
        ...c,
        fadeInSec: edge === 'in' || edge === 'both' ? sec : c.fadeInSec,
        fadeOutSec: edge === 'out' || edge === 'both' ? sec : c.fadeOutSec,
      }));
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Updated Track A1 clip fades (${sec.toFixed(2)}s).`,
      };
    }

    case 'bookend-a1-fade': {
      const sec = clamp(Number(p.sec ?? 1.0), 0.1, 6);
      const nextClips = ctx.clips.map((c, idx) => ({
        ...c,
        fadeInSec: idx === 0 ? sec : c.fadeInSec,
        fadeOutSec: idx === ctx.clips.length - 1 ? sec : c.fadeOutSec,
      }));
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Applied ${sec.toFixed(1)}s opening & closing audio fades.`,
      };
    }

    case 'batch-a1-gain': {
      const vol = clamp(Number(p.vol ?? 100), 0, 200);
      const nextClips = ctx.clips.map((c) => ({ ...c, volumePct: vol }));
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Set all Track A1 clip gains to ${vol}%.`,
      };
    }

    case 'batch-a1-mute': {
      const muted = Boolean(p.muted);
      const nextClips = ctx.clips.map((c) => ({ ...c, muted }));
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: ${muted ? 'Muted' : 'Unmuted'} Track A1 across ${nextClips.length} clip(s).`,
      };
    }

    // -----------------------------------------------------------------------
    // 3. AUDIO DSP & EQ MIXER
    // -----------------------------------------------------------------------
    case 'audio-mixer': {
      const patch = (p.patch ?? {}) as Partial<VideoAudioMixerSettings>;
      const nextAudioMixer: VideoAudioMixerSettings = { ...ctx.audioMixer, ...patch };
      return {
        applied: true,
        nextAudioMixer,
        summary: `#${feat.number} ${feat.name}: Updated Video Audio Mixer & 3-Band EQ.`,
      };
    }

    // -----------------------------------------------------------------------
    // 4 & 5. WORLD CINEMA LUTS & CAMERA LOG PIPELINE
    // -----------------------------------------------------------------------
    case 'color-grade': {
      const patch = (p.patch ?? {}) as Partial<VideoColorGradeSettings>;
      const nextGrade: VideoColorGradeSettings = { ...ctx.grade, ...patch };
      return {
        applied: true,
        nextGrade,
        summary: `#${feat.number} ${feat.name}: Applied color pipeline to Program Monitor.`,
      };
    }

    // -----------------------------------------------------------------------
    // 6. OPTICAL VFX STACKS
    // -----------------------------------------------------------------------
    case 'vfx-stack': {
      const vfxIds = Array.isArray(p.vfxIds) ? (p.vfxIds as string[]) : [];
      const gradePatch = (p.gradePatch ?? {}) as Partial<VideoColorGradeSettings>;
      const nextGrade: VideoColorGradeSettings = { ...ctx.grade, ...gradePatch };
      let nextClips = ctx.clips;

      if (vfxIds.includes('__sync_all__') && targetClip) {
        const activeStack = getClipActiveVfxIds(targetClip);
        nextClips = ctx.clips.map((c) => ({
          ...c,
          vfxId: activeStack[0] ?? 'vfx-none',
          vfxIds: [...activeStack],
        }));
      } else if (vfxIds.includes('__clear_all__')) {
        nextClips = ctx.clips.map((c) => ({ ...c, vfxId: 'vfx-none', vfxIds: [] }));
      } else if (vfxIds.includes('__clear_one__') && targetClip) {
        nextClips = ctx.clips.map((c) =>
          c.id === targetClip.id ? { ...c, vfxId: 'vfx-none', vfxIds: [] } : c
        );
      } else if (vfxIds.length > 0 && targetClip) {
        nextClips = ctx.clips.map((c) =>
          c.id === targetClip.id
            ? {
                ...c,
                vfxId: vfxIds[0],
                vfxIds: [...vfxIds],
              }
            : c
        );
      }

      return {
        applied: true,
        nextClips,
        nextGrade,
        summary: `#${feat.number} ${feat.name}: Updated optical VFX stack.`,
      };
    }

    // -----------------------------------------------------------------------
    // 7. TRANSITION CHOREOGRAPHY
    // -----------------------------------------------------------------------
    case 'transition-choreo': {
      const trId = String(p.trId ?? 'tr-dissolve');
      const trDur = Number(p.trDur ?? 0.6);
      const scope = String(p.scope ?? 'all');
      const axfCurve = (p.axfCurve as AudioCrossfadeType) ?? 'constant-power';
      const axfDur = Number(p.axfDur ?? trDur);

      const nextClips = ctx.clips.map((c, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === ctx.clips.length - 1;
        const isSel = targetClip ? c.id === targetClip.id : idx === 0;

        if (scope === 'clear-all') {
          return {
            ...c,
            transitionInId: 'tr-cut',
            transitionDurationSec: 0,
            transitionOutId: 'tr-cut',
            transitionOutDurationSec: 0,
            audioCrossfadeId: 'none' as AudioCrossfadeType,
            audioCrossfadeDurationSec: 0,
          };
        }

        if (trId === '__set_dur__') {
          return {
            ...c,
            transitionDurationSec: c.transitionInId !== 'tr-cut' ? trDur : 0,
            transitionOutDurationSec:
              c.transitionOutId && c.transitionOutId !== 'tr-cut'
                ? trDur
                : c.transitionOutDurationSec,
            audioCrossfadeDurationSec:
              c.audioCrossfadeId && c.audioCrossfadeId !== 'none'
                ? axfDur
                : c.audioCrossfadeDurationSec,
          };
        }

        if (scope === 'intro') {
          return isFirst ? { ...c, transitionInId: trId, transitionDurationSec: trDur } : c;
        }
        if (scope === 'outro') {
          return isLast ? { ...c, transitionOutId: trId, transitionOutDurationSec: trDur } : c;
        }
        if (scope === 'bookend') {
          return {
            ...c,
            transitionInId: isFirst ? trId : c.transitionInId,
            transitionDurationSec: isFirst ? trDur : c.transitionDurationSec,
            transitionOutId: isLast ? trId : c.transitionOutId,
            transitionOutDurationSec: isLast ? trDur : c.transitionOutDurationSec,
          };
        }
        if (scope === 'selected') {
          if (!isSel) return c;
          if (isFirst) {
            return { ...c, transitionInId: trId, transitionDurationSec: trDur };
          }
          return {
            ...c,
            transitionInId: trId,
            transitionDurationSec: trDur,
            audioCrossfadeId: axfCurve,
            audioCrossfadeDurationSec: axfCurve === 'none' ? 0 : axfDur,
          };
        }

        // scope === 'all'
        if (isFirst) return c;
        let resolvedTr = trId;
        if (trId === '__alt_wave_diss__') {
          resolvedTr = idx % 2 === 1 ? 'tr-wave' : 'tr-dissolve';
        } else if (trId === '__alt_whip__') {
          resolvedTr = idx % 2 === 1 ? 'tr-whip-left' : 'tr-whip-right';
        } else if (trId === '__alt_reels__') {
          resolvedTr = idx % 2 === 1 ? 'tr-zoom-in' : 'tr-slide-up';
        }
        return {
          ...c,
          transitionInId: resolvedTr,
          transitionDurationSec: trDur,
          audioCrossfadeId: axfCurve,
          audioCrossfadeDurationSec: axfCurve === 'none' ? 0 : axfDur,
        };
      });

      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Applied transition choreography (${scope}).`,
      };
    }

    // -----------------------------------------------------------------------
    // 8. KEYFRAME MOTION FX
    // -----------------------------------------------------------------------
    case 'motion-rig': {
      const disable = Boolean(p.disable);
      const easing = (p.easing as VideoEasingCurve) ?? 'bezier';
      const baseState: VideoMotionKeyframeState = {
        enabled: !disable,
        presetId: disable ? 'static' : 'custom',
        easing,
        startScale: Number(p.startScale ?? 1),
        endScale: Number(p.endScale ?? 1),
        startX: Number(p.startX ?? 0),
        endX: Number(p.endX ?? 0),
        startY: Number(p.startY ?? 0),
        endY: Number(p.endY ?? 0),
        startRotDeg: Number(p.startRotDeg ?? 0),
        endRotDeg: Number(p.endRotDeg ?? 0),
      };
      const multiMode = typeof p.multiMode === 'string' ? p.multiMode : '';
      const nextMotionState: VideoMotionKeyframeState = {
        ...baseState,
        keyframes: disable ? [] : buildMultiKeyframes(multiMode, baseState),
      };
      return {
        applied: true,
        nextMotionState,
        summary: `#${feat.number} ${feat.name}: ${disable ? 'Reset motion to static 1.0×.' : `Applied ${easing} motion keyframe rig.`}`,
      };
    }

    // -----------------------------------------------------------------------
    // 9. CHROMA KEY COMPOSITING
    // -----------------------------------------------------------------------
    case 'chroma-key': {
      const patch = (p.patch ?? {}) as Partial<VideoChromaKeySettings>;
      const nextChromaKey: VideoChromaKeySettings = { ...ctx.chromaKey, ...patch };
      return {
        applied: true,
        nextChromaKey,
        summary: `#${feat.number} ${feat.name}: Updated Chroma Key compositing engine.`,
      };
    }

    // -----------------------------------------------------------------------
    // 10. FRAME MASKS & BLENDS
    // -----------------------------------------------------------------------
    case 'frame-mask': {
      const patch = (p.patch ?? {}) as Partial<VideoFrameMaskSettings>;
      const nextFrameMask: VideoFrameMaskSettings = { ...ctx.frameMask, ...patch };
      return {
        applied: true,
        nextFrameMask,
        summary: `#${feat.number} ${feat.name}: Updated Frame Mask & Blend compositing.`,
      };
    }

    // -----------------------------------------------------------------------
    // 11. SPEED & TIME REMAPPING
    // -----------------------------------------------------------------------
    case 'set-speed': {
      const speed = clamp(Number(p.speed ?? 1), 0.25, 8);
      const all = Boolean(p.all);
      const nextClips = ctx.clips.map((c) =>
        all || (targetClip && c.id === targetClip.id) ? { ...c, speed } : c
      );
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Set speed to ${speed.toFixed(2)}× (${all ? 'all clips' : 'active clip'}).`,
      };
    }

    case 'reverse-clip': {
      const mode = String(p.mode ?? 'toggle-selected');
      const nextClips = ctx.clips.map((c) => {
        if (mode === 'all-on') return { ...c, reversed: true };
        if (mode === 'all-off') return { ...c, reversed: false };
        return targetClip && c.id === targetClip.id ? { ...c, reversed: !c.reversed } : c;
      });
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Updated playback direction.`,
      };
    }

    case 'boomerang-clip': {
      if (!targetClip) {
        return {
          applied: true,
          summary: `#${feat.number} ${feat.name}: Import a clip to create a forward + reverse boomerang loop.`,
        };
      }
      const twinId = nextApexUid('boom');
      const dupClips = duplicateVideoClip(ctx.clips, targetClip.id, twinId);
      const nextClips = dupClips.map((c) =>
        c.id === twinId
          ? { ...c, name: `${targetClip.name} (Reverse)`, reversed: !targetClip.reversed }
          : c
      );
      return {
        applied: true,
        nextClips,
        nextSelectedClipId: twinId,
        summary: `#${feat.number} ${feat.name}: Appended reversed boomerang twin clip.`,
      };
    }

    case 'speed-pattern': {
      const pattern = p.pattern;
      const n = Math.max(1, ctx.clips.length);
      const nextClips = ctx.clips.map((c, idx) => {
        if (Array.isArray(pattern) && pattern.length > 0) {
          const sp = clamp(Number(pattern[idx % pattern.length]), 0.25, 8);
          return { ...c, speed: sp };
        }
        const t = n === 1 ? 0.5 : idx / (n - 1);
        const sp =
          pattern === 'decelerate'
            ? Number((2.0 - t * 1.5).toFixed(2))
            : Number((0.75 + t * 1.25).toFixed(2));
        return { ...c, speed: clamp(sp, 0.25, 8) };
      });
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Applied rhythmic speed ramp across ${nextClips.length} clip(s).`,
      };
    }

    case 'slowmo-dream': {
      const nextClips = ctx.clips.map((c) => ({ ...c, speed: 0.5, muted: true }));
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Set 0.50× silent slow-motion across sequence.`,
      };
    }

    case 'reset-speed-all': {
      const nextClips = ctx.clips.map((c) => ({ ...c, speed: 1, reversed: false }));
      return {
        applied: true,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Reset all clip speeds to 1.00× forward.`,
      };
    }

    // -----------------------------------------------------------------------
    // 12. SMART FRAMING & ASPECT
    // -----------------------------------------------------------------------
    case 'transform': {
      const raw = (p.patch ?? {}) as Record<string, unknown>;
      const nextTransform: VideoTransformSettings = { ...ctx.transform };
      let nextMotionState: VideoMotionKeyframeState | undefined;

      if (raw.__toggleFlipH) {
        nextTransform.flipHorizontal = !ctx.transform.flipHorizontal;
      } else if (raw.__toggleFlipV) {
        nextTransform.flipVertical = !ctx.transform.flipVertical;
      } else {
        if (typeof raw.targetAspect === 'string') {
          nextTransform.targetAspect = raw.targetAspect as VideoTransformSettings['targetAspect'];
        }
        if (raw.fitMode === 'cover' || raw.fitMode === 'contain') {
          nextTransform.fitMode = raw.fitMode;
        } else if (raw.fitMode === 'stretch') {
          nextTransform.fitMode = 'cover';
          nextTransform.zoomPct = Math.max(nextTransform.zoomPct, 108);
        }
        if (typeof raw.scale === 'number') {
          nextTransform.zoomPct = clamp(Math.round(raw.scale * 100), 100, 250);
        }
        if (typeof raw.offsetX === 'number') {
          nextTransform.panX = clamp(raw.offsetX, -50, 50);
        }
        if (typeof raw.offsetY === 'number') {
          nextTransform.panY = clamp(raw.offsetY, -50, 50);
        }
        if (typeof raw.flipH === 'boolean') nextTransform.flipHorizontal = raw.flipH;
        if (typeof raw.flipV === 'boolean') nextTransform.flipVertical = raw.flipV;
        if (typeof raw.rotationDeg === 'number') {
          const deg = raw.rotationDeg;
          if (deg === 0 || deg === 90 || deg === 180 || deg === 270) {
            nextTransform.rotateDeg = deg;
          } else if (deg === -90) {
            nextTransform.rotateDeg = 270;
          } else {
            // Micro horizon level (-3°..+3°): apply via motion rotation + slight overscan
            nextMotionState = {
              ...ctx.motionState,
              enabled: true,
              presetId: 'custom',
              startScale: Math.max(1.07, ctx.motionState.startScale),
              endScale: Math.max(1.07, ctx.motionState.endScale),
              startRotDeg: deg,
              endRotDeg: deg,
              keyframes: [],
            };
          }
        }
      }

      return {
        applied: true,
        nextTransform,
        nextMotionState,
        summary: `#${feat.number} ${feat.name}: Updated sequence framing (${nextTransform.targetAspect}, ${nextTransform.zoomPct}%).`,
      };
    }

    // -----------------------------------------------------------------------
    // 13 & 14. TITLES, LOWER-THIRDS & SOCIAL HOOKS
    // -----------------------------------------------------------------------
    case 'title-overlay': {
      const raw = (p.patch ?? {}) as Record<string, unknown>;
      const nextTitleOverlay: VideoTitleOverlaySettings = { ...ctx.titleOverlay };
      if (typeof raw.enabled === 'boolean') nextTitleOverlay.enabled = raw.enabled;
      if (typeof raw.text === 'string') nextTitleOverlay.headline = raw.text;
      if (typeof raw.headline === 'string') nextTitleOverlay.headline = raw.headline;
      if (typeof raw.subtitle === 'string') nextTitleOverlay.subtitle = raw.subtitle;
      if (typeof raw.color === 'string') nextTitleOverlay.accentColor = raw.color;
      if (typeof raw.accentColor === 'string') nextTitleOverlay.accentColor = raw.accentColor;
      if (typeof raw.showSafeGuides === 'boolean') {
        nextTitleOverlay.showSafeGuides = raw.showSafeGuides;
      }
      if (typeof raw.showTimecodeBurnIn === 'boolean') {
        nextTitleOverlay.showTimecodeBurnIn = raw.showTimecodeBurnIn;
      }
      if (typeof raw.position === 'string') {
        nextTitleOverlay.position =
          raw.position === 'bottom'
            ? 'lower-third'
            : (raw.position as VideoTitleOverlaySettings['position']);
      }
      return {
        applied: true,
        nextTitleOverlay,
        summary: `#${feat.number} ${feat.name}: Updated Graphics & Titles track T1.`,
      };
    }

    // -----------------------------------------------------------------------
    // 15. B-ROLL & OVERLAY STAGING
    // -----------------------------------------------------------------------
    case 'add-overlay': {
      const trackId = typeof p.trackId === 'string' ? p.trackId : 'v2';
      const mediaKind = p.mediaKind === 'picture' ? 'picture' : 'video';
      const layout = (p.layout as BrollOverlayLayout) ?? 'pip-br';
      const dur = clamp(Number(p.dur ?? 4), 0.5, 30);
      const scalePct = clamp(Number(p.scalePct ?? 34), 10, 100);
      const opacityPct = clamp(Number(p.opacityPct ?? 100), 10, 100);
      let nextTracks = ctx.tracks;
      if (trackId === 'p1' && !ctx.tracks.some((t) => t.id === 'p1')) {
        const added = createNextTimelineTrack(ctx.tracks, 'picture');
        if (added) nextTracks = added.tracks;
      }
      const created: BrollOverlayClip = {
        id: nextApexUid('broll'),
        trackId,
        mediaKind,
        name: feat.badge,
        sourceKind: 'demo',
        fileIndex: 0,
        demoPictureStyle: mediaKind === 'picture' ? 'studio-badge' : undefined,
        startSec: Number(Math.max(0, ctx.playheadSec).toFixed(2)),
        durationSec: dur,
        layout,
        opacityPct,
        scalePct,
        colorTag: mediaKind === 'picture' ? '#f59e0b' : '#10b981',
      };
      return {
        applied: true,
        nextTracks,
        nextBrollClips: [...ctx.brollClips, created],
        summary: `#${feat.number} ${feat.name}: Added ${dur}s ${layout} overlay on ${trackId.toUpperCase()}.`,
      };
    }

    case 'add-dual-split': {
      const startSec = Number(Math.max(0, ctx.playheadSec).toFixed(2));
      const left: BrollOverlayClip = {
        id: nextApexUid('split-l'),
        trackId: 'v2',
        mediaKind: 'video',
        name: 'Split Left',
        sourceKind: 'demo',
        fileIndex: 0,
        startSec,
        durationSec: 5,
        layout: 'split-left',
        opacityPct: 100,
        scalePct: 50,
        colorTag: '#2d8ceb',
      };
      const right: BrollOverlayClip = {
        id: nextApexUid('split-r'),
        trackId: 'v2',
        mediaKind: 'video',
        name: 'Split Right',
        sourceKind: 'demo',
        fileIndex: 0,
        startSec,
        durationSec: 5,
        layout: 'split-right',
        opacityPct: 100,
        scalePct: 50,
        colorTag: '#10b981',
      };
      return {
        applied: true,
        nextBrollClips: [...ctx.brollClips, left, right],
        summary: `#${feat.number} ${feat.name}: Staged side-by-side Split Left + Split Right overlays.`,
      };
    }

    case 'batch-overlay-patch': {
      const patch = (p.patch ?? {}) as Partial<BrollOverlayClip>;
      const source =
        ctx.brollClips.length > 0
          ? ctx.brollClips
          : [
              {
                id: nextApexUid('broll'),
                trackId: 'v2',
                mediaKind: 'video' as const,
                name: 'B-Roll Cutaway',
                sourceKind: 'demo' as const,
                fileIndex: 0,
                startSec: Number(Math.max(0, ctx.playheadSec).toFixed(2)),
                durationSec: 4,
                layout: 'pip-br' as BrollOverlayLayout,
                opacityPct: 100,
                scalePct: 34,
                colorTag: '#10b981',
              },
            ];
      const nextBrollClips = source.map((b) => ({ ...b, ...patch }));
      return {
        applied: true,
        nextBrollClips,
        summary: `#${feat.number} ${feat.name}: Updated ${nextBrollClips.length} overlay clip(s).`,
      };
    }

    case 'spread-overlays': {
      if (ctx.brollClips.length === 0) {
        return {
          applied: true,
          summary: `#${feat.number} ${feat.name}: Add overlays on Track V2 to distribute evenly.`,
        };
      }
      const span = Math.max(totalSec, ctx.brollClips.length * 4);
      const step = span / ctx.brollClips.length;
      const nextBrollClips = ctx.brollClips.map((b, idx) => ({
        ...b,
        startSec: Number((idx * step).toFixed(2)),
      }));
      return {
        applied: true,
        nextBrollClips,
        summary: `#${feat.number} ${feat.name}: Distributed ${nextBrollClips.length} overlay(s) across ${span.toFixed(1)}s.`,
      };
    }

    case 'shift-overlays': {
      const delta = Number(p.delta ?? 1);
      const nextBrollClips = ctx.brollClips.map((b) => ({
        ...b,
        startSec: Number(Math.max(0, b.startSec + delta).toFixed(2)),
      }));
      return {
        applied: true,
        nextBrollClips,
        summary: `#${feat.number} ${feat.name}: Shifted ${nextBrollClips.length} overlay(s) by ${delta > 0 ? '+' : ''}${delta.toFixed(1)}s.`,
      };
    }

    case 'dup-last-overlay': {
      if (ctx.brollClips.length === 0) {
        const starter: BrollOverlayClip = {
          id: nextApexUid('broll'),
          trackId: 'v2',
          mediaKind: 'video',
          name: 'Overlay Copy',
          sourceKind: 'demo',
          fileIndex: 0,
          startSec: Number(Math.max(0, ctx.playheadSec).toFixed(2)),
          durationSec: 4,
          layout: 'pip-br',
          opacityPct: 100,
          scalePct: 34,
          colorTag: '#10b981',
        };
        return {
          applied: true,
          nextBrollClips: [starter],
          summary: `#${feat.number} ${feat.name}: Created starter overlay on Track V2.`,
        };
      }
      const last = ctx.brollClips[ctx.brollClips.length - 1];
      const clone: BrollOverlayClip = {
        ...last,
        id: nextApexUid('broll'),
        startSec: Number((last.startSec + last.durationSec).toFixed(2)),
      };
      return {
        applied: true,
        nextBrollClips: [...ctx.brollClips, clone],
        summary: `#${feat.number} ${feat.name}: Cloned ${last.name} flush at ${clone.startSec.toFixed(2)}s.`,
      };
    }

    case 'clear-overlays': {
      return {
        applied: true,
        nextBrollClips: [],
        summary: `#${feat.number} ${feat.name}: Cleared all B-Roll & Picture overlays.`,
      };
    }

    // -----------------------------------------------------------------------
    // 16. MULTI-TRACK STUDIO LAYOUTS & NAVIGATION
    // -----------------------------------------------------------------------
    case 'add-track': {
      const trackKind =
        p.trackKind === 'picture' || p.trackKind === 'audio' ? p.trackKind : 'video';
      const added = createNextTimelineTrack(ctx.tracks, trackKind);
      return {
        applied: true,
        nextTracks: added ? added.tracks : ctx.tracks,
        summary: added
          ? `#${feat.number} ${feat.name}: Added track ${added.created.shortLabel} (${added.created.label}).`
          : `#${feat.number} ${feat.name}: Maximum tracks of kind ${trackKind} already active.`,
      };
    }

    case 'track-preset': {
      const preset = String(p.preset ?? 'default');
      const nextTracks = buildTrackPreset(preset);
      return {
        applied: true,
        nextTracks,
        summary: `#${feat.number} ${feat.name}: Loaded ${preset} multi-track layout (${nextTracks.length} lanes).`,
      };
    }

    case 'add-audio-clip': {
      const trackId = String(p.trackId ?? 'a2');
      const label = String(p.label ?? 'Studio Stem.wav');
      const dur = clamp(Number(p.dur ?? 5), 0.5, 60);
      const created: AudioTrackClip = {
        id: nextApexUid('aud'),
        trackId,
        name: label,
        sourceKind: 'demo',
        startSec: Number(Math.max(0, ctx.playheadSec).toFixed(2)),
        durationSec: dur,
        volumePct: 100,
        muted: false,
        colorTag: '#10b981',
      };
      return {
        applied: true,
        nextAudioClips: [...ctx.audioClips, created],
        summary: `#${feat.number} ${feat.name}: Placed ${label} (${dur}s) on ${trackId.toUpperCase()}.`,
      };
    }

    case 'close-gaps-audio': {
      const nextAudioClips = magneticCloseTrackGaps(ctx.audioClips, undefined, false);
      return {
        applied: true,
        nextAudioClips,
        summary: `#${feat.number} ${feat.name}: Magnetically packed all extra audio stem clips.`,
      };
    }

    case 'clear-audio-clips': {
      return {
        applied: true,
        nextAudioClips: [],
        summary: `#${feat.number} ${feat.name}: Cleared extra audio stem clips on A2+.`,
      };
    }

    case 'set-zoom': {
      const zoomPct = clamp(Number(p.zoomPct ?? 100), TIMELINE_MIN_ZOOM_PCT, TIMELINE_MAX_ZOOM_PCT);
      return {
        applied: true,
        nextTimelineZoomPct: zoomPct,
        summary: `#${feat.number} ${feat.name}: Timeline horizontal zoom set to ${zoomPct}%.`,
      };
    }

    case 'set-tool': {
      const toolMode = (p.toolMode as TimelineToolMode) ?? 'select';
      return {
        applied: true,
        nextToolMode: toolMode,
        summary: `#${feat.number} ${feat.name}: Active timeline tool set to ${toolMode.toUpperCase()}.`,
      };
    }

    case 'set-snap': {
      const enabled = Boolean(p.enabled);
      return {
        applied: true,
        nextSnapEnabled: enabled,
        summary: `#${feat.number} ${feat.name}: Timeline magnetic snapping ${enabled ? 'ON' : 'OFF'}.`,
      };
    }

    case 'seek-pos': {
      const mode = String(p.mode ?? 'start');
      const slots = buildTimelineLayout(ctx.clips);
      const boundaries = [0, ...slots.map((s) => s.timelineEndSec)];
      let nextPlayheadSec = 0;
      if (mode === 'mid') nextPlayheadSec = Number((totalSec * 0.5).toFixed(2));
      else if (mode === 'end') nextPlayheadSec = Number(totalSec.toFixed(2));
      else if (mode === 'next-cut') {
        nextPlayheadSec =
          boundaries.find((b) => b > ctx.playheadSec + 0.05) ?? Number(totalSec.toFixed(2));
      } else if (mode === 'prev-cut') {
        const earlier = boundaries.filter((b) => b < ctx.playheadSec - 0.05);
        nextPlayheadSec = earlier.length > 0 ? earlier[earlier.length - 1] : 0;
      }
      return {
        applied: true,
        nextPlayheadSec,
        summary: `#${feat.number} ${feat.name}: Playhead moved to ${nextPlayheadSec.toFixed(2)}s.`,
      };
    }

    case 'track-flag': {
      const targetId = String(p.trackId ?? 'all');
      const field = String(p.field ?? 'muted') as 'locked' | 'muted' | 'solo' | 'visible';
      const value = Boolean(p.value);
      const nextTracks = ctx.tracks.map((t) => {
        const k = inferTrackKind(t);
        const match =
          targetId === 'all' ||
          (targetId === 'all-audio' && k === 'audio') ||
          (targetId === 'all-visual' && k !== 'audio') ||
          t.id === targetId;
        return match ? { ...t, [field]: value } : t;
      });
      return {
        applied: true,
        nextTracks,
        summary: `#${feat.number} ${feat.name}: Updated track ${field} state.`,
      };
    }

    case 'io-range': {
      const mode = String(p.mode ?? 'clear');
      if (mode === 'clear') {
        return {
          applied: true,
          nextInOut: { inSec: null, outSec: null },
          summary: `#${feat.number} ${feat.name}: Cleared In/Out range.`,
        };
      }
      if (mode === 'selected-clip' && targetClip) {
        const slot = buildTimelineLayout(ctx.clips).find((s) => s.clip.id === targetClip.id);
        if (slot) {
          return {
            applied: true,
            nextInOut: { inSec: slot.timelineStartSec, outSec: slot.timelineEndSec },
            summary: `#${feat.number} ${feat.name}: Marked In/Out around ${targetClip.name}.`,
          };
        }
      }
      if (mode === 'last-10') {
        const start = Math.max(0, Number((totalSec - 10).toFixed(2)));
        return {
          applied: true,
          nextInOut: { inSec: start, outSec: Number(Math.max(10, totalSec).toFixed(2)) },
          summary: `#${feat.number} ${feat.name}: Marked closing 10s In/Out range.`,
        };
      }
      return {
        applied: true,
        nextInOut: { inSec: 0, outSec: Number(Math.min(10, Math.max(2, totalSec || 10)).toFixed(2)) },
        summary: `#${feat.number} ${feat.name}: Marked opening 10s In/Out range.`,
      };
    }

    // -----------------------------------------------------------------------
    // 17. BEAT SYNC GRIDS & CHAPTER MARKERS
    // -----------------------------------------------------------------------
    case 'beat-markers': {
      const bpm = clamp(Number(p.bpm ?? 120), 40, 240);
      const beatsPerMarker = clamp(Number(p.beatsPerMarker ?? 4), 1, 16);
      const stepSec = (60 / bpm) * beatsPerMarker;
      const span = Math.max(12, totalSec);
      const generated: TimelineMarker[] = [];
      for (let t = 0, bar = 1; t <= span + 0.01 && generated.length < 64; t += stepSec, bar += 1) {
        generated.push({
          id: nextApexUid('mk'),
          timeSec: Number(t.toFixed(2)),
          label: `${bpm} BPM · Bar ${bar}`,
          color: '#10b981',
        });
      }
      return {
        applied: true,
        nextMarkers: generated,
        summary: `#${feat.number} ${feat.name}: Generated ${generated.length} beat markers at ${bpm} BPM.`,
      };
    }

    case 'story-markers': {
      const labels = Array.isArray(p.labels) ? (p.labels as string[]) : ['Intro', 'Middle', 'Outro'];
      const span = Math.max(15, totalSec);
      const generated: TimelineMarker[] = labels.map((lbl, idx) => ({
        id: nextApexUid('mk'),
        timeSec: Number(((idx / Math.max(1, labels.length)) * span).toFixed(2)),
        label: lbl,
        color: '#2d8ceb',
      }));
      return {
        applied: true,
        nextMarkers: generated,
        summary: `#${feat.number} ${feat.name}: Dropped ${generated.length} story structure chapter markers.`,
      };
    }

    case 'pin-cuts': {
      const slots = buildTimelineLayout(ctx.clips);
      const generated: TimelineMarker[] = slots.map((s, idx) => ({
        id: nextApexUid('mk'),
        timeSec: Number(s.timelineStartSec.toFixed(2)),
        label: `Cut ${idx + 1} · ${s.clip.name}`,
        color: '#f59e0b',
      }));
      return {
        applied: true,
        nextMarkers: generated.length > 0 ? generated : ctx.markers,
        summary: `#${feat.number} ${feat.name}: Pinned ${generated.length} cut-seam marker(s).`,
      };
    }

    case 'add-marker': {
      const mk: TimelineMarker = {
        id: nextApexUid('mk'),
        timeSec: Number(Math.max(0, ctx.playheadSec).toFixed(2)),
        label: String(p.label ?? 'Marker'),
        color: String(p.color ?? '#f59e0b'),
      };
      return {
        applied: true,
        nextMarkers: [...ctx.markers, mk].sort((a, b) => a.timeSec - b.timeSec),
        summary: `#${feat.number} ${feat.name}: Added "${mk.label}" marker at ${mk.timeSec.toFixed(2)}s.`,
      };
    }

    case 'jump-marker': {
      const dir = String(p.dir ?? 'next');
      const sorted = [...ctx.markers].sort((a, b) => a.timeSec - b.timeSec);
      if (sorted.length === 0) {
        return {
          applied: true,
          nextPlayheadSec: 0,
          summary: `#${feat.number} ${feat.name}: No markers on ruler yet (playhead at 00:00).`,
        };
      }
      let target = sorted[0].timeSec;
      if (dir === 'next') {
        target = sorted.find((m) => m.timeSec > ctx.playheadSec + 0.05)?.timeSec ?? sorted[0].timeSec;
      } else if (dir === 'prev') {
        const prevs = sorted.filter((m) => m.timeSec < ctx.playheadSec - 0.05);
        target = prevs.length > 0 ? prevs[prevs.length - 1].timeSec : sorted[sorted.length - 1].timeSec;
      }
      return {
        applied: true,
        nextPlayheadSec: target,
        summary: `#${feat.number} ${feat.name}: Jumped playhead to marker at ${target.toFixed(2)}s.`,
      };
    }

    case 'remove-nearest-marker': {
      if (ctx.markers.length === 0) {
        return {
          applied: true,
          nextMarkers: [],
          summary: `#${feat.number} ${feat.name}: No markers to remove.`,
        };
      }
      let nearest = ctx.markers[0];
      let best = Math.abs(nearest.timeSec - ctx.playheadSec);
      for (const m of ctx.markers) {
        const d = Math.abs(m.timeSec - ctx.playheadSec);
        if (d < best) {
          best = d;
          nearest = m;
        }
      }
      return {
        applied: true,
        nextMarkers: ctx.markers.filter((m) => m.id !== nearest.id),
        summary: `#${feat.number} ${feat.name}: Removed marker "${nearest.label}".`,
      };
    }

    case 'clear-markers': {
      return {
        applied: true,
        nextMarkers: [],
        summary: `#${feat.number} ${feat.name}: Cleared all timeline markers.`,
      };
    }

    case 'export-chapters': {
      const content = exportMarkersAsChaptersText(ctx.markers);
      return {
        applied: true,
        downloadFile: {
          filename: 'trgvc-youtube-chapters.txt',
          content: content || '00:00 Intro\n',
          mime: 'text/plain;charset=utf-8',
        },
        summary: `#${feat.number} ${feat.name}: Exported YouTube chapters (.txt).`,
      };
    }

    case 'export-marker-csv': {
      const rows = [
        'Index,TimeSec,Label,Color',
        ...ctx.markers.map((m, i) =>
          [i + 1, m.timeSec.toFixed(2), escapeCsvCell(m.label), escapeCsvCell(m.color)].join(',')
        ),
      ];
      return {
        applied: true,
        downloadFile: {
          filename: 'trgvc-marker-cues.csv',
          content: rows.join('\n') + '\n',
          mime: 'text/csv;charset=utf-8',
        },
        summary: `#${feat.number} ${feat.name}: Exported ${ctx.markers.length} marker(s) to CSV cue sheet.`,
      };
    }

    // -----------------------------------------------------------------------
    // 18. SHORTS, REELS & CREATOR VIRAL PACKS
    // -----------------------------------------------------------------------
    case 'creator-pack': {
      const cfg = (p.cfg ?? {}) as Record<string, unknown>;
      const aspect = (cfg.aspect as VideoTransformSettings['targetAspect']) ?? '9:16';
      const nextTransform: VideoTransformSettings = {
        ...ctx.transform,
        targetAspect: aspect,
        fitMode: 'cover',
      };
      const nextExportOptions: VideoEditorExportOptions = {
        ...ctx.exportOptions,
        formatId:
          typeof cfg.formatId === 'string'
            ? (cfg.formatId as VideoEditorFormatId)
            : ctx.exportOptions.formatId,
        width: Number(cfg.w ?? ctx.exportOptions.width),
        height: Number(cfg.h ?? ctx.exportOptions.height),
        fps: toValidExportFps(cfg.fps, ctx.exportOptions.fps),
      };
      const nextGrade: VideoColorGradeSettings = {
        ...ctx.grade,
        contrast: typeof cfg.con === 'number' ? cfg.con : ctx.grade.contrast,
        saturation: typeof cfg.sat === 'number' ? cfg.sat : ctx.grade.saturation,
        temperature: typeof cfg.temp === 'number' ? cfg.temp : ctx.grade.temperature,
        brightness: typeof cfg.bri === 'number' ? cfg.bri : ctx.grade.brightness,
      };
      const nextAudioMixer: VideoAudioMixerSettings = {
        ...ctx.audioMixer,
        dialogueBoost: typeof cfg.dialogue === 'boolean' ? cfg.dialogue : ctx.audioMixer.dialogueBoost,
        autoDuckMusic: typeof cfg.duck === 'boolean' ? cfg.duck : ctx.audioMixer.autoDuckMusic,
      };
      const tr = typeof cfg.tr === 'string' ? cfg.tr : 'tr-cut';
      const trDur = Number(cfg.trDur ?? 0);
      const axf = (cfg.axf as AudioCrossfadeType) ?? 'constant-power';
      const axfDur = Number(cfg.axfDur ?? 0.35);
      const vfxList = Array.isArray(cfg.vfx) ? (cfg.vfx as string[]) : null;
      const nextClips = ctx.clips.map((c, idx) => ({
        ...c,
        transitionInId: idx === 0 ? 'tr-cut' : tr,
        transitionDurationSec: idx === 0 ? 0 : trDur,
        audioCrossfadeId: idx === 0 ? ('none' as AudioCrossfadeType) : axf,
        audioCrossfadeDurationSec: idx === 0 || axf === 'none' ? 0 : axfDur,
        vfxId: vfxList && vfxList.length > 0 ? vfxList[0] : c.vfxId,
        vfxIds: vfxList ? [...vfxList] : c.vfxIds,
      }));
      const nextTitleOverlay: VideoTitleOverlaySettings | undefined =
        typeof cfg.title === 'string'
          ? { ...ctx.titleOverlay, enabled: true, headline: cfg.title, position: 'top' }
          : undefined;

      return {
        applied: true,
        nextMagneticRippleEnabled: true,
        nextTransform,
        nextExportOptions,
        nextGrade,
        nextAudioMixer,
        nextClips,
        nextTitleOverlay,
        summary: `#${feat.number} ${feat.name}: Configured complete ${aspect} creator pipeline (${nextExportOptions.width}×${nextExportOptions.height} ${nextExportOptions.fps}fps).`,
      };
    }

    // -----------------------------------------------------------------------
    // 19. CINEMA & DOCUMENTARY FINISHING PACKS
    // -----------------------------------------------------------------------
    case 'cinema-pack': {
      const con = Number(p.con ?? 1.18);
      const sat = Number(p.sat ?? 1.05);
      const temp = Number(p.temp ?? 0);
      const tr = String(p.tr ?? 'tr-dissolve');
      const vfxList = Array.isArray(p.vfx) ? (p.vfx as string[]) : [];
      const aspect = (p.aspect as VideoTransformSettings['targetAspect']) ?? '16:9';
      const fps = toValidExportFps(p.fps, 24);

      const nextGrade: VideoColorGradeSettings = {
        ...ctx.grade,
        contrast: con,
        saturation: sat,
        temperature: temp,
        grayscale: sat === 0,
      };
      const nextTransform: VideoTransformSettings = {
        ...ctx.transform,
        targetAspect: aspect,
        fitMode: 'cover',
      };
      const nextExportOptions: VideoEditorExportOptions = {
        ...ctx.exportOptions,
        fps,
        width: 3840,
        height: aspect === '21:9' ? 1644 : 2160,
      };
      const nextClips = ctx.clips.map((c, idx) => ({
        ...c,
        transitionInId: idx === 0 ? 'tr-cut' : tr,
        transitionDurationSec: idx === 0 ? 0 : tr === 'tr-cut' ? 0 : 0.85,
        audioCrossfadeId: idx === 0 ? ('none' as AudioCrossfadeType) : ('exponential' as AudioCrossfadeType),
        audioCrossfadeDurationSec: idx === 0 ? 0 : 0.85,
        vfxId: vfxList[0] ?? 'vfx-none',
        vfxIds: [...vfxList],
      }));

      return {
        applied: true,
        nextGrade,
        nextTransform,
        nextExportOptions,
        nextClips,
        summary: `#${feat.number} ${feat.name}: Applied ${aspect} ${fps}fps cinema finishing grade, VFX & audio crossfades.`,
      };
    }

    // -----------------------------------------------------------------------
    // 20. DELIVERY, PERFORMANCE & INTERCHANGE SPECS
    // -----------------------------------------------------------------------
    case 'export-spec': {
      const patch = (p.patch ?? {}) as Partial<VideoEditorExportOptions>;
      const nextExportOptions: VideoEditorExportOptions = { ...ctx.exportOptions, ...patch };
      return {
        applied: true,
        nextExportOptions,
        summary: `#${feat.number} ${feat.name}: Delivery set to ${nextExportOptions.width}×${nextExportOptions.height} ${nextExportOptions.fps}fps (${nextExportOptions.bitrateMbps} Mbps).`,
      };
    }

    case 'perf-spec': {
      const patch = (p.patch ?? {}) as Partial<VideoPreviewPerfConfig>;
      const nextPerfConfig: VideoPreviewPerfConfig = { ...ctx.perfConfig, ...patch };
      return {
        applied: true,
        nextPerfConfig,
        summary: `#${feat.number} ${feat.name}: Updated preview engine (${Math.round(nextPerfConfig.previewScale * 100)}% scale @ ${nextPerfConfig.previewFpsCap}fps).`,
      };
    }

    case 'download-artifact': {
      const artifact = String(p.artifact ?? 'edl');
      if (artifact === 'edl') {
        return {
          applied: true,
          downloadFile: {
            filename: 'trgvc-sequence.edl',
            content: exportVideoTimelineAsEdl(ctx.clips, 'TRGVC_SEQUENCE', ctx.exportOptions.fps),
            mime: 'text/plain;charset=utf-8',
          },
          summary: `#${feat.number} ${feat.name}: Generated CMX 3600 EDL file.`,
        };
      }
      if (artifact === 'fcpxml') {
        return {
          applied: true,
          downloadFile: {
            filename: 'trgvc-sequence.fcpxml',
            content: exportVideoTimelineAsFcpxml(
              ctx.clips,
              'TRGVC Sequence',
              ctx.exportOptions.width,
              ctx.exportOptions.height,
              ctx.exportOptions.fps
            ),
            mime: 'application/xml;charset=utf-8',
          },
          summary: `#${feat.number} ${feat.name}: Generated FCPXML interchange package.`,
        };
      }
      const rows = [
        'ClipIndex,Name,EffectiveSec,Speed,Reversed,TransitionIn,AudioCrossfade,AudioCrossfadeSec,VolumePct',
        ...ctx.clips.map((c, idx) =>
          [
            idx + 1,
            escapeCsvCell(c.name),
            computeClipEffectiveDurationSec(c).toFixed(2),
            c.speed.toFixed(2),
            c.reversed ? 'Yes' : 'No',
            escapeCsvCell(c.transitionInId),
            escapeCsvCell(c.audioCrossfadeId ?? 'none'),
            (c.audioCrossfadeDurationSec ?? 0).toFixed(2),
            c.volumePct,
          ].join(',')
        ),
      ];
      return {
        applied: true,
        downloadFile: {
          filename: 'trgvc-shot-list.csv',
          content: rows.join('\n') + '\n',
          mime: 'text/csv;charset=utf-8',
        },
        summary: `#${feat.number} ${feat.name}: Generated CSV Shot List & Audio Map (${ctx.clips.length} clips).`,
      };
    }

    default:
      return {
        applied: false,
        summary: `Unhandled Apex feature kind: ${kind}`,
      };
  }
}

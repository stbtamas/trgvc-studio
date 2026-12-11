/**
 * TRGVC Studio — Video NLE Studio+ Pure Logic Engine
 * Decoupled TypeScript module (zero DOM dependencies) powering:
 * - RGB Tone Curves (Master RGB + R/G/B lift/gamma/gain) & 1-click Curve Presets
 * - Secondary HSL / Skin-Tone Finishing Presets
 * - Smart Cut & Auto-Montage Engine (BPM beat cuts, interval cuts, 4 montage rhythms)
 * - Essential Sound Audio Profiles (Dialogue, Music, SFX, Ambience + Auto-Duck & LUFS)
 * - Essential Graphics Broadcast Templates (8 lower-thirds, titles, hooks, slates)
 * - Video Editor Keyboard Shortcuts Reference Catalog
 */

import {
  buildTimelineLayout,
  splitVideoClipAtTimelineTime,
  type VideoClipItem,
  type VideoTitleOverlaySettings,
} from './videoEditorPro200';
import type { VideoAudioMixerSettings } from './videoProTools';

// ============================================================================
// 1. RGB TONE CURVES & SECONDARY COLOR FINISHER
// ============================================================================

export type ToneCurveChannelId = 'rgb' | 'red' | 'green' | 'blue';

export interface ToneCurvePoints {
  /** Black point / shadow lift (-50..50) */
  blacks: number;
  /** Midtone gamma curve (-50..50) */
  mids: number;
  /** White point / highlight rolloff (-50..50) */
  whites: number;
}

export interface VideoToneCurvesState {
  rgb: ToneCurvePoints;
  red: ToneCurvePoints;
  green: ToneCurvePoints;
  blue: ToneCurvePoints;
  /** Secondary skin-tone / warmth balance (-50..50) */
  skinWarmth: number;
  /** Secondary shadow teal/cool tint (-50..50) */
  shadowTint: number;
  /** Clarity / micro-contrast boost (-50..50) */
  clarity: number;
}

export const DEFAULT_TONE_CURVE_POINTS: ToneCurvePoints = {
  blacks: 0,
  mids: 0,
  whites: 0,
};

export const DEFAULT_VIDEO_TONE_CURVES: VideoToneCurvesState = {
  rgb: { ...DEFAULT_TONE_CURVE_POINTS },
  red: { ...DEFAULT_TONE_CURVE_POINTS },
  green: { ...DEFAULT_TONE_CURVE_POINTS },
  blue: { ...DEFAULT_TONE_CURVE_POINTS },
  skinWarmth: 0,
  shadowTint: 0,
  clarity: 0,
};

export interface ToneCurvePresetSpec {
  id: string;
  label: string;
  description: string;
  state: VideoToneCurvesState;
}

export const TONE_CURVE_PRESETS: readonly ToneCurvePresetSpec[] = [
  {
    id: 'linear',
    label: 'Linear Reset',
    description: 'Neutral unmodified tonal response',
    state: DEFAULT_VIDEO_TONE_CURVES,
  },
  {
    id: 'cinema-s',
    label: 'Cinema S-Curve',
    description: 'Deep blacks, rich midtones, crisp highlights',
    state: {
      rgb: { blacks: -14, mids: 6, whites: 16 },
      red: { blacks: -4, mids: 5, whites: 6 },
      green: { blacks: 0, mids: 0, whites: 2 },
      blue: { blacks: 8, mids: -4, whites: -6 },
      skinWarmth: 10,
      shadowTint: -8,
      clarity: 14,
    },
  },
  {
    id: 'faded-matte',
    label: 'Faded Film Matte',
    description: 'Lifted filmic shadows with soft highlight roll-off',
    state: {
      rgb: { blacks: 22, mids: 4, whites: -14 },
      red: { blacks: 6, mids: 4, whites: -4 },
      green: { blacks: 4, mids: 2, whites: -2 },
      blue: { blacks: 10, mids: -2, whites: -8 },
      skinWarmth: 8,
      shadowTint: 6,
      clarity: -6,
    },
  },
  {
    id: 'high-key',
    label: 'High-Key Bright',
    description: 'Clean airy commercial lift for studio & lifestyle shots',
    state: {
      rgb: { blacks: 10, mids: 18, whites: 20 },
      red: { blacks: 2, mids: 4, whites: 4 },
      green: { blacks: 2, mids: 3, whites: 4 },
      blue: { blacks: 4, mids: 2, whites: 6 },
      skinWarmth: 6,
      shadowTint: 0,
      clarity: 10,
    },
  },
  {
    id: 'moody-noir',
    label: 'Moody Contrast',
    description: 'Crushed low-key shadows with dramatic cool highlights',
    state: {
      rgb: { blacks: -26, mids: -10, whites: 12 },
      red: { blacks: -8, mids: -4, whites: 2 },
      green: { blacks: -4, mids: 0, whites: 4 },
      blue: { blacks: 10, mids: 6, whites: 10 },
      skinWarmth: -6,
      shadowTint: -16,
      clarity: 22,
    },
  },
] as const;

export function isToneCurvesModified(c: VideoToneCurvesState): boolean {
  const channels: ToneCurvePoints[] = [c.rgb, c.red, c.green, c.blue];
  if (channels.some((ch) => ch.blacks !== 0 || ch.mids !== 0 || ch.whites !== 0)) {
    return true;
  }
  return c.skinWarmth !== 0 || c.shadowTint !== 0 || c.clarity !== 0;
}

/**
 * Generates SVG cubic-bezier curve coordinates (0..100 viewBox) for a single channel.
 */
export function buildToneCurveSvgPath(pts: ToneCurvePoints): string {
  const clampY = (v: number) => Math.max(2, Math.min(98, Number(v.toFixed(1))));
  const y0 = clampY(100 - Math.max(0, pts.blacks * 0.7));
  const x0 = Math.max(0, Math.min(35, pts.blacks < 0 ? Math.abs(pts.blacks) * 0.55 : 0));
  const yMid = clampY(50 - pts.mids * 0.72);
  const y1 = clampY(Math.max(0, -pts.whites * 0.7));
  const x1 = Math.min(100, Math.max(65, pts.whites > 0 ? 100 - pts.whites * 0.45 : 100));
  return `M ${x0.toFixed(1)} ${y0} Q 50 ${yMid} ${x1.toFixed(1)} ${y1}`;
}

/**
 * Maps RGB Tone Curves + Secondary Finisher into fast real-time CSS/Canvas filter directives.
 */
export function computeToneCurvesCssFilter(c: VideoToneCurvesState): string {
  if (!isToneCurvesModified(c)) return '';
  const lumaShift = c.rgb.mids * 0.48 + c.rgb.blacks * 0.25 + c.rgb.whites * 0.28;
  const brightness = Math.max(0.45, Math.min(1.65, 1 + lumaShift / 100));

  const contrastDelta = (c.rgb.whites - c.rgb.blacks) * 0.52 + c.clarity * 0.45;
  const contrast = Math.max(0.55, Math.min(1.85, 1 + contrastDelta / 100));

  const warmBias = (c.red.mids - c.blue.mids) * 0.55 + c.skinWarmth * 0.65;
  const greenBias = c.green.mids * 0.4 + c.shadowTint * 0.45;
  const hueDeg = Math.round(greenBias * 0.45 - warmBias * 0.22);
  const sepia = Math.max(0, Math.min(0.42, warmBias > 0 ? warmBias / 180 : 0));
  const saturate = Math.max(
    0.25,
    Math.min(2.0, 1 + (Math.abs(warmBias) * 0.004 + c.clarity * 0.005))
  );

  const parts: string[] = [];
  if (Math.abs(brightness - 1) > 0.005) parts.push(`brightness(${brightness.toFixed(3)})`);
  if (Math.abs(contrast - 1) > 0.005) parts.push(`contrast(${contrast.toFixed(3)})`);
  if (Math.abs(saturate - 1) > 0.005) parts.push(`saturate(${saturate.toFixed(3)})`);
  if (hueDeg !== 0) parts.push(`hue-rotate(${hueDeg}deg)`);
  if (sepia > 0.01) parts.push(`sepia(${sepia.toFixed(3)})`);
  return parts.join(' ');
}

// ============================================================================
// 2. SMART CUT & AUTO-MONTAGE ASSISTANT
// ============================================================================

export type SmartCutMode = 'bpm' | 'interval';

/**
 * Generates clean, evenly spaced timeline split points aligned to a musical BPM grid
 * (every N beats) or fixed highlight interval in seconds.
 */
export function computeSmartCutPoints(
  totalDurationSec: number,
  mode: SmartCutMode,
  value: number,
  beatsPerCut = 4
): number[] {
  const safeTotal = Math.max(0, Number.isFinite(totalDurationSec) ? totalDurationSec : 0);
  if (safeTotal < 1.5) return [];

  const stepSec =
    mode === 'bpm'
      ? (60 / Math.max(40, Math.min(220, value || 120))) * Math.max(1, beatsPerCut)
      : Math.max(0.75, Math.min(30, value || 3));

  const points: number[] = [];
  for (let t = stepSec; t <= safeTotal - 0.65; t += stepSec) {
    points.push(Number(t.toFixed(2)));
    if (points.length >= 24) break;
  }
  return points;
}

/**
 * Splits timeline clips cleanly at every computed Smart Cut timestamp with automatic
 * seamless audio crossfades.
 */
export function applySmartCutToClips(
  clips: readonly VideoClipItem[],
  cutPointsSec: readonly number[],
  idPrefix = 'clip-smart'
): { clips: VideoClipItem[]; cutsApplied: number } {
  let working = clips.map((c) => ({ ...c }));
  let cutsApplied = 0;
  const sortedPoints = [...cutPointsSec].sort((a, b) => a - b);

  for (let i = 0; i < sortedPoints.length; i++) {
    const t = sortedPoints[i];
    const res = splitVideoClipAtTimelineTime(working, t, `${idPrefix}-${i + 1}`, {
      transitionInId: 'tr-cut',
      audioCrossfadeId: 'constant-power',
      audioCrossfadeDurationSec: 0.3,
    });
    if (res.createdClipId) {
      working = res.clips;
      cutsApplied++;
    }
  }

  return { clips: working, cutsApplied };
}

export type AutoMontageStyleId = 'social-fast' | 'cinema-trailer' | 'beat-sync' | 'smooth-doc';

export interface AutoMontageStyleSpec {
  id: AutoMontageStyleId;
  label: string;
  subtitle: string;
  transitionInId: string;
  transitionDurationSec: number;
  audioCrossfadeDurationSec: number;
  fadeEdgeSec: number;
  speedPattern: readonly number[];
}

export const AUTO_MONTAGE_STYLES: readonly AutoMontageStyleSpec[] = [
  {
    id: 'social-fast',
    label: 'Social Fast Cut',
    subtitle: 'Snappy 1.15×–1.3× pacing with crisp cuts & 0.2s audio crossfades',
    transitionInId: 'tr-cut',
    transitionDurationSec: 0,
    audioCrossfadeDurationSec: 0.2,
    fadeEdgeSec: 0.15,
    speedPattern: [1.15, 1.25, 1.1, 1.3],
  },
  {
    id: 'cinema-trailer',
    label: 'Cinema Trailer',
    subtitle: 'Dramatic 0.85× slow pacing with smooth dissolves & 0.8s fades',
    transitionInId: 'tr-dissolve',
    transitionDurationSec: 0.85,
    audioCrossfadeDurationSec: 0.75,
    fadeEdgeSec: 0.8,
    speedPattern: [0.85, 0.9, 0.8, 1.0],
  },
  {
    id: 'beat-sync',
    label: 'Music Beat Sync',
    subtitle: 'Dynamic rhythmic wave transitions & constant-power audio blends',
    transitionInId: 'tr-wave',
    transitionDurationSec: 0.65,
    audioCrossfadeDurationSec: 0.45,
    fadeEdgeSec: 0.3,
    speedPattern: [1.0, 1.25, 1.0, 1.5],
  },
  {
    id: 'smooth-doc',
    label: 'Smooth Documentary',
    subtitle: 'Natural 1× speed with clean cross-dissolves & balanced 100% audio',
    transitionInId: 'tr-dissolve',
    transitionDurationSec: 0.6,
    audioCrossfadeDurationSec: 0.55,
    fadeEdgeSec: 0.45,
    speedPattern: [1.0],
  },
] as const;

export function applyAutoMontageStyle(
  clips: readonly VideoClipItem[],
  styleId: AutoMontageStyleId
): VideoClipItem[] {
  const spec = AUTO_MONTAGE_STYLES.find((s) => s.id === styleId) ?? AUTO_MONTAGE_STYLES[0];
  return clips.map((clip, idx) => ({
    ...clip,
    speed: spec.speedPattern[idx % spec.speedPattern.length] ?? 1,
    volumePct: 100,
    muted: false,
    fadeInSec: idx === 0 ? spec.fadeEdgeSec : 0,
    fadeOutSec: idx === clips.length - 1 ? spec.fadeEdgeSec : 0,
    transitionInId: idx === 0 ? 'tr-cut' : spec.transitionInId,
    transitionDurationSec: idx === 0 ? 0 : spec.transitionDurationSec,
    audioCrossfadeId: 'constant-power',
    audioCrossfadeDurationSec: spec.audioCrossfadeDurationSec,
  }));
}

// ============================================================================
// 3. ESSENTIAL SOUND AUDIO PROFILES & TARGET LOUDNESS
// ============================================================================

export type EssentialSoundRoleId = 'dialogue' | 'music' | 'sfx' | 'ambience';
export type LoudnessTargetId = 'youtube-14' | 'podcast-16' | 'broadcast-23' | 'raw';

export interface EssentialSoundProfileSpec {
  id: EssentialSoundRoleId;
  label: string;
  tagline: string;
  mixerPatch: Partial<VideoAudioMixerSettings>;
}

export const ESSENTIAL_SOUND_PROFILES: readonly EssentialSoundProfileSpec[] = [
  {
    id: 'dialogue',
    label: 'Dialogue',
    tagline: 'Crisp vocal presence, rumble cut & broadcast clarity',
    mixerPatch: {
      eqLowDb: -2.5,
      eqMidDb: 3.0,
      eqHighDb: 2.0,
      dialogueBoost: true,
      autoDuckMusic: true,
      masterGainDb: 1.5,
    },
  },
  {
    id: 'music',
    label: 'Music Bed',
    tagline: 'Warm low-end punch with smooth vocal-friendly midrange',
    mixerPatch: {
      eqLowDb: 2.5,
      eqMidDb: -1.5,
      eqHighDb: 1.5,
      dialogueBoost: false,
      autoDuckMusic: true,
      masterGainDb: -2.0,
    },
  },
  {
    id: 'sfx',
    label: 'SFX Impact',
    tagline: 'Punchy transients and bright high-frequency shimmer',
    mixerPatch: {
      eqLowDb: 3.5,
      eqMidDb: 1.0,
      eqHighDb: 3.0,
      dialogueBoost: false,
      autoDuckMusic: false,
      masterGainDb: 0.5,
    },
  },
  {
    id: 'ambience',
    label: 'Ambience',
    tagline: 'Soft, unobtrusive room tone & atmospheric bed',
    mixerPatch: {
      eqLowDb: -4.0,
      eqMidDb: -2.0,
      eqHighDb: -1.0,
      dialogueBoost: false,
      autoDuckMusic: false,
      masterGainDb: -6.0,
    },
  },
] as const;

export const LOUDNESS_TARGETS: ReadonlyArray<{
  id: LoudnessTargetId;
  label: string;
  lufsLabel: string;
  gainDb: number;
}> = [
  { id: 'youtube-14', label: 'YouTube / Web', lufsLabel: '-14 LUFS', gainDb: 0 },
  { id: 'podcast-16', label: 'Podcast / Social', lufsLabel: '-16 LUFS', gainDb: -1.5 },
  { id: 'broadcast-23', label: 'TV Broadcast', lufsLabel: '-23 LUFS', gainDb: -5.5 },
  { id: 'raw', label: 'Unprocessed', lufsLabel: '0 dB', gainDb: 0 },
] as const;

export function applyEssentialSoundProfile(
  current: VideoAudioMixerSettings,
  roleId: EssentialSoundRoleId,
  duckingPct: number,
  loudnessId: LoudnessTargetId
): VideoAudioMixerSettings {
  const profile =
    ESSENTIAL_SOUND_PROFILES.find((p) => p.id === roleId) ?? ESSENTIAL_SOUND_PROFILES[0];
  const loud = LOUDNESS_TARGETS.find((l) => l.id === loudnessId) ?? LOUDNESS_TARGETS[0];
  const clampedDuck = Math.max(0, Math.min(100, Math.round(duckingPct)));
  const duckAttenDb = roleId === 'music' ? -(clampedDuck * 0.12) : 0;
  const baseMaster = (profile.mixerPatch.masterGainDb ?? 0) + loud.gainDb + duckAttenDb;
  const musicTrackPct =
    roleId === 'music'
      ? Math.max(15, Math.round(100 - clampedDuck * 0.6))
      : current.musicTrackPct;

  return {
    ...current,
    ...profile.mixerPatch,
    autoDuckMusic: clampedDuck > 0 ? true : Boolean(profile.mixerPatch.autoDuckMusic),
    musicTrackPct,
    masterGainDb: Number(Math.max(-24, Math.min(12, baseMaster)).toFixed(1)),
  };
}

// ============================================================================
// 4. ESSENTIAL GRAPHICS BROADCAST TEMPLATES
// ============================================================================

export interface EssentialGraphicTemplateSpec {
  id: string;
  label: string;
  category: 'Lower Third' | 'Title' | 'Social' | 'Broadcast';
  description: string;
  patch: Partial<VideoTitleOverlaySettings>;
}

export const ESSENTIAL_GRAPHIC_TEMPLATES: readonly EssentialGraphicTemplateSpec[] = [
  {
    id: 'gfx-broadcast-lower',
    label: 'Broadcast Lower Third',
    category: 'Lower Third',
    description: 'Clean studio speaker bar anchored at bottom',
    patch: {
      enabled: true,
      templateId: 'title-lower-third',
      headline: 'ALEX RIVERA',
      subtitle: 'LEAD DIRECTOR · STUDIO SESSION',
      position: 'lower-third',
      accentColor: '#2680eb',
    },
  },
  {
    id: 'gfx-minimal-news',
    label: 'Minimal Headline Bar',
    category: 'Broadcast',
    description: 'High-contrast news ticker bar with crisp accent',
    patch: {
      enabled: true,
      templateId: 'title-broadcast',
      headline: 'LIVE STUDIO UPDATE',
      subtitle: 'MULTI-CAMERA PRODUCTION FEED',
      position: 'lower-third',
      accentColor: '#ef4444',
    },
  },
  {
    id: 'gfx-social-hook',
    label: 'Bold Social Hook',
    category: 'Social',
    description: 'Centered high-retention opener for Reels & Shorts',
    patch: {
      enabled: true,
      templateId: 'title-hero-center',
      headline: 'WATCH THIS TRANSITION',
      subtitle: 'SHOT IN 4K 60FPS',
      position: 'center',
      accentColor: '#f59e0b',
    },
  },
  {
    id: 'gfx-cinema-opener',
    label: 'Cinema Main Title',
    category: 'Title',
    description: 'Wide-tracked film title card with subtle backdrop',
    patch: {
      enabled: true,
      templateId: 'title-cinema',
      headline: 'MIDNIGHT HORIZON',
      subtitle: 'A TRGVC STUDIO PRODUCTION',
      position: 'center',
      accentColor: '#e2e8f0',
    },
  },
  {
    id: 'gfx-chapter-slate',
    label: 'Chapter Slate Card',
    category: 'Title',
    description: 'Top-aligned section divider for tutorials & episodes',
    patch: {
      enabled: true,
      templateId: 'title-chapter',
      headline: 'CHAPTER 01',
      subtitle: 'COLOR GRADING & FINISHING',
      position: 'top',
      accentColor: '#22c55e',
    },
  },
  {
    id: 'gfx-speaker-tag',
    label: 'Clean Speaker Tag',
    category: 'Lower Third',
    description: 'Subtle frosted corner tag for interviews & panels',
    patch: {
      enabled: true,
      templateId: 'title-minimal',
      headline: 'Maya Chen',
      subtitle: 'Sound Designer',
      position: 'bottom-right',
      accentColor: '#06b6d4',
    },
  },
  {
    id: 'gfx-cta-banner',
    label: 'Subscribe & Follow',
    category: 'Social',
    description: 'Clean call-to-action bar for video endings',
    patch: {
      enabled: true,
      templateId: 'title-cta',
      headline: 'SUBSCRIBE FOR MORE',
      subtitle: 'NEW EPISODES EVERY FRIDAY',
      position: 'lower-third',
      accentColor: '#a855f7',
    },
  },
  {
    id: 'gfx-end-credit',
    label: 'Clean End Credits',
    category: 'Broadcast',
    description: 'Minimal centered closing card with studio credit',
    patch: {
      enabled: true,
      templateId: 'title-credits',
      headline: 'DIRECTED & EDITED',
      subtitle: 'MASTERED IN TRGVC STUDIO',
      position: 'center',
      accentColor: '#94a3b8',
    },
  },
] as const;

// ============================================================================
// 5. VIDEO EDITOR KEYBOARD SHORTCUTS CATALOG
// ============================================================================

export interface NleShortcutGroup {
  group: string;
  items: ReadonlyArray<{ keys: string; action: string }>;
}

export const VIDEO_NLE_SHORTCUT_GROUPS: readonly NleShortcutGroup[] = [
  {
    group: 'Broadcast 8-Tool Rail',
    items: [
      { keys: 'V', action: 'Selection Tool' },
      { keys: 'A', action: 'Track Select Forward' },
      { keys: 'B', action: 'Ripple Edit Tool' },
      { keys: 'R', action: 'Rate Stretch Tool' },
      { keys: 'C', action: 'Razor Split Tool' },
      { keys: 'Y', action: 'Slip Content Tool' },
      { keys: 'H', action: 'Hand Pan Tool' },
      { keys: 'T', action: 'Type / Titles Tool' },
    ],
  },
  {
    group: 'Playback & Shuttle',
    items: [
      { keys: 'Space', action: 'Play / Pause Sequence' },
      { keys: 'J / K / L', action: 'Reverse / Stop / Forward Shuttle' },
      { keys: ', / .', action: 'Step Back / Forward 1 Frame' },
      { keys: 'Shift + ←/→', action: 'Jump 10 Frames' },
      { keys: 'Home / End', action: 'Go to In / Out Point' },
    ],
  },
  {
    group: 'Magnetic Editing & Marks',
    items: [
      { keys: 'Q / W', action: 'Easy Cut Left / Right' },
      { keys: 'Ctrl + K', action: 'Split Clip at Playhead' },
      { keys: 'Ctrl + D', action: 'Duplicate Selected Clip' },
      { keys: 'I / O', action: 'Mark Sequence In / Out' },
      { keys: 'M', action: 'Add Timeline Marker' },
      { keys: 'S', action: 'Toggle Magnetic Snapping' },
    ],
  },
  {
    group: 'Timeline Zoom & Monitor',
    items: [
      { keys: 'Wheel', action: 'Cursor-Anchored Zoom' },
      { keys: '\\', action: 'Zoom Timeline to Fit (100%)' },
      { keys: '+ / -', action: 'Zoom In / Out' },
      { keys: 'Shift + E', action: 'Global FX Bypass Toggle' },
      { keys: 'Ctrl + Z / Y', action: 'Undo / Redo History' },
    ],
  },
] as const;

export function getSequenceDurationSec(clips: readonly VideoClipItem[]): number {
  const slots = buildTimelineLayout(clips);
  return slots.length > 0 ? slots[slots.length - 1].timelineEndSec : 0;
}

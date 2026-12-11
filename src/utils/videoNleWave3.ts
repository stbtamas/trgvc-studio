/**
 * TRGVC Studio — Wave 3 Broadcast Finishing, Motion Precision & Framing Engine
 * Pure, deterministic TypeScript logic (zero DOM dependency) covering:
 * - Speed Ramp & Optical Motion Curves (6 studio ramp presets, SVG envelope builder, clip speed/reverse)
 * - Cinema Letterbox Matte, Composition Guides & Channel Bug Watermark
 * - Warp Stabilizer, Horizon Tilt, Lens Correction & 1-Click Auto-Reframe
 * - Studio Voice Cleanup DSP (De-Noise, De-Esser, Clarity Exciter, High-Pass) & Broadcast Loudness Readout
 */

import type { VideoClipItem, VideoTransformSettings } from './videoEditorPro200';
import type { VideoAudioMixerSettings } from './videoProTools';

// ============================================================================
// 1. SPEED RAMP & OPTICAL MOTION CURVES
// ============================================================================

export type SpeedRampPresetId =
  | 'normal'
  | 'hero-slowmo'
  | 'flash-whip-in'
  | 'jump-ramp-out'
  | 'pulse-beat'
  | 'hyperlapse';

export type OpticalFrameMode = 'frame-sampling' | 'frame-blending' | 'optical-flow';

export interface SpeedRampPresetSpec {
  id: SpeedRampPresetId;
  label: string;
  badge: string;
  description: string;
  /** Applied effective clip playback speed */
  effectiveSpeed: number;
  /** 5 normalized envelope control speeds across clip timeline (0%, 25%, 50%, 75%, 100%) */
  curvePoints: readonly [number, number, number, number, number];
  recommendedFrameMode: OpticalFrameMode;
}

export const SPEED_RAMP_PRESETS: readonly SpeedRampPresetSpec[] = [
  {
    id: 'normal',
    label: 'Normal 1.0x',
    badge: '1.0x',
    description: 'Constant native playback speed',
    effectiveSpeed: 1,
    curvePoints: [1, 1, 1, 1, 1],
    recommendedFrameMode: 'frame-sampling',
  },
  {
    id: 'hero-slowmo',
    label: 'Hero Slow-Mo',
    badge: '0.5x',
    description: 'Silky half-speed cinematic highlight',
    effectiveSpeed: 0.5,
    curvePoints: [0.5, 0.5, 0.5, 0.5, 0.5],
    recommendedFrameMode: 'optical-flow',
  },
  {
    id: 'flash-whip-in',
    label: 'Flash Whip-In',
    badge: '2.5x -> 0.5x',
    description: 'Fast energetic entry dropping into dramatic slow-mo',
    effectiveSpeed: 0.85,
    curvePoints: [2.5, 1.8, 0.6, 0.5, 0.5],
    recommendedFrameMode: 'optical-flow',
  },
  {
    id: 'jump-ramp-out',
    label: 'Jump Ramp Out',
    badge: '0.6x -> 3.0x',
    description: 'Smooth opening accelerating into snappy exit whip',
    effectiveSpeed: 1.4,
    curvePoints: [0.6, 0.7, 1.1, 2.2, 3.0],
    recommendedFrameMode: 'frame-blending',
  },
  {
    id: 'pulse-beat',
    label: 'Pulse Beat Ramp',
    badge: 'Beat Surge',
    description: 'Rhythmic mid-clip speed surge synced to music drops',
    effectiveSpeed: 1.25,
    curvePoints: [0.8, 2.4, 0.7, 2.4, 0.9],
    recommendedFrameMode: 'optical-flow',
  },
  {
    id: 'hyperlapse',
    label: 'Hyperlapse',
    badge: '4.0x',
    description: 'High-velocity timelapse motion sweep',
    effectiveSpeed: 4,
    curvePoints: [4, 4, 4, 4, 4],
    recommendedFrameMode: 'frame-blending',
  },
] as const;

export interface SpeedRampUiState {
  presetId: SpeedRampPresetId;
  frameMode: OpticalFrameMode;
  pitchLockAudio: boolean;
}

export const DEFAULT_SPEED_RAMP_UI: SpeedRampUiState = {
  presetId: 'normal',
  frameMode: 'optical-flow',
  pitchLockAudio: true,
};

/**
 * Generates an SVG path + fill polygon for the Speed Ramp Curve Visualizer.
 * Maps speed values [0.25 .. 4.0] smoothly into SVG coordinates [width x height].
 */
export function buildSpeedCurveSvgPath(
  points: readonly number[],
  width = 240,
  height = 84
): { linePath: string; areaPath: string } {
  const safePts = points.length >= 2 ? points : [1, 1];
  const minSpeed = 0.25;
  const maxSpeed = 4.0;
  const padX = 8;
  const padY = 10;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = safePts.map((spd, idx) => {
    const clamped = Math.max(minSpeed, Math.min(maxSpeed, spd));
    const normY = (clamped - minSpeed) / (maxSpeed - minSpeed);
    const x = padX + (idx / (safePts.length - 1)) * innerW;
    const y = padY + (1 - normY) * innerH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const midX = Number(((prev.x + curr.x) / 2).toFixed(1));
    d += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
  }

  const bottomY = Number((height - padY).toFixed(1));
  const areaPath = `${d} L ${coords[coords.length - 1].x} ${bottomY} L ${coords[0].x} ${bottomY} Z`;
  return { linePath: d, areaPath };
}

export function computeClipEffectiveDurationSec(
  clip: Pick<VideoClipItem, 'trimStartSec' | 'trimEndSec' | 'speed'>
): number {
  const rawSpan = Math.max(0.1, clip.trimEndSec - clip.trimStartSec);
  const safeSpeed = Math.max(0.25, Math.min(8, clip.speed || 1));
  return Number((rawSpan / safeSpeed).toFixed(2));
}

export function applySpeedRampPresetToClip(
  clip: VideoClipItem,
  presetId: SpeedRampPresetId
): VideoClipItem {
  const spec = SPEED_RAMP_PRESETS.find((p) => p.id === presetId) ?? SPEED_RAMP_PRESETS[0];
  return {
    ...clip,
    speed: spec.effectiveSpeed,
  };
}

// ============================================================================
// 2. CINEMA LETTERBOX MATTE, COMPOSITION GUIDES & CHANNEL BUG WATERMARK
// ============================================================================

export type CinemaMatteRatioId = 'none' | '2.39:1' | '2.35:1' | '1.85:1' | '4:3';
export type CompositionGuideId = 'none' | 'thirds' | 'golden' | 'crosshair' | 'social-9x16';
export type WatermarkCornerId = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface CinemaFrameOverlaySettings {
  matteRatio: CinemaMatteRatioId;
  guide: CompositionGuideId;
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkCorner: WatermarkCornerId;
  watermarkOpacityPct: number; // 15 .. 100
}

export const DEFAULT_CINEMA_FRAME_OVERLAY: CinemaFrameOverlaySettings = {
  matteRatio: 'none',
  guide: 'none',
  watermarkEnabled: false,
  watermarkText: 'TRGVC STUDIO',
  watermarkCorner: 'top-right',
  watermarkOpacityPct: 65,
};

export const CINEMA_MATTE_OPTIONS: ReadonlyArray<{
  id: CinemaMatteRatioId;
  label: string;
  detail: string;
}> = [
  { id: 'none', label: 'Off', detail: 'Full frame' },
  { id: '2.39:1', label: '2.39:1', detail: 'Anamorphic' },
  { id: '2.35:1', label: '2.35:1', detail: 'CinemaScope' },
  { id: '1.85:1', label: '1.85:1', detail: 'Widescreen' },
  { id: '4:3', label: '4:3', detail: 'Vintage Pillar' },
] as const;

export const COMPOSITION_GUIDE_OPTIONS: ReadonlyArray<{
  id: CompositionGuideId;
  label: string;
  detail: string;
}> = [
  { id: 'none', label: 'None', detail: 'Clean monitor' },
  { id: 'thirds', label: 'Rule of Thirds', detail: '3x3 balance grid' },
  { id: 'golden', label: 'Golden Ratio', detail: 'Phi cinema lines' },
  { id: 'crosshair', label: 'Center Cross', detail: 'Symmetry lock' },
  { id: 'social-9x16', label: '9:16 Reels Safe', detail: 'Vertical crop box' },
] as const;

/**
 * Returns top/bottom letterbox bar height % or left/right pillarbox width %
 * relative to a standard 16:9 (1.7778) display frame.
 */
export function computeCinemaMatteGeometry(ratio: CinemaMatteRatioId): {
  barTopBottomPct: number;
  pillarLeftRightPct: number;
} {
  const baseAspect = 16 / 9;
  if (ratio === 'none') return { barTopBottomPct: 0, pillarLeftRightPct: 0 };
  if (ratio === '4:3') {
    const target = 4 / 3;
    const widthRatio = target / baseAspect;
    return {
      barTopBottomPct: 0,
      pillarLeftRightPct: Number((((1 - widthRatio) / 2) * 100).toFixed(2)),
    };
  }
  const numeric = ratio === '2.39:1' ? 2.39 : ratio === '2.35:1' ? 2.35 : 1.85;
  const heightRatio = baseAspect / numeric;
  return {
    barTopBottomPct: Number((Math.max(0, (1 - heightRatio) / 2) * 100).toFixed(2)),
    pillarLeftRightPct: 0,
  };
}

// ============================================================================
// 3. WARP STABILIZER, HORIZON LEVEL, LENS CORRECTION & AUTO-REFRAME
// ============================================================================

export type StabilizeModeId = 'smooth-motion' | 'no-motion';
export type LensProfileId = 'none' | 'action-16mm' | 'drone-24mm' | 'cinema-anamorphic';

export interface StabilizeLensSettings {
  stabilizeStrengthPct: number; // 0 .. 100
  stabilizeMode: StabilizeModeId;
  horizonTiltDeg: number; // -15 .. +15
  lensProfile: LensProfileId;
  lensVignetteFix: number; // -50 .. +50
  chromaticCleanPct: number; // 0 .. 100
}

export const DEFAULT_STABILIZE_LENS: StabilizeLensSettings = {
  stabilizeStrengthPct: 0,
  stabilizeMode: 'smooth-motion',
  horizonTiltDeg: 0,
  lensProfile: 'none',
  lensVignetteFix: 0,
  chromaticCleanPct: 0,
};

export const AUTO_REFRAME_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  platform: string;
  aspect: VideoTransformSettings['targetAspect'];
  zoomPct: number;
  fitMode: VideoTransformSettings['fitMode'];
}> = [
  { id: 'reframe-16x9', label: '16:9 Cinema', platform: 'YouTube / Desktop', aspect: '16:9', zoomPct: 100, fitMode: 'cover' },
  { id: 'reframe-9x16', label: '9:16 Vertical', platform: 'Reels / Shorts / TikTok', aspect: '9:16', zoomPct: 108, fitMode: 'cover' },
  { id: 'reframe-4x5', label: '4:5 Portrait', platform: 'Social Feed', aspect: '4:5', zoomPct: 104, fitMode: 'cover' },
  { id: 'reframe-1x1', label: '1:1 Square', platform: 'Promo / Carousel', aspect: '1:1', zoomPct: 102, fitMode: 'cover' },
  { id: 'reframe-21x9', label: '21:9 Ultra', platform: 'Widescreen Film', aspect: '21:9', zoomPct: 106, fitMode: 'cover' },
] as const;

export function isStabilizeLensModified(s: StabilizeLensSettings): boolean {
  return (
    s.stabilizeStrengthPct > 0 ||
    Math.abs(s.horizonTiltDeg) > 0.05 ||
    s.lensProfile !== 'none' ||
    s.lensVignetteFix !== 0 ||
    s.chromaticCleanPct > 0
  );
}

/**
 * Computes auto-scale compensation for Warp Stabilizer + Horizon Tilt so
 * corners never expose black gaps, plus lens profile subtle optical stretch.
 */
export function computeStabilizeMonitorTransform(s: StabilizeLensSettings): {
  scale: number;
  rotateDeg: number;
  cssTransform: string;
} {
  const tiltRad = (Math.abs(s.horizonTiltDeg) * Math.PI) / 180;
  // Geometric bounding-box expansion to hide tilted corners
  const tiltScale = 1 + Math.sin(tiltRad) * 0.55;
  const stabScale = 1 + (Math.max(0, Math.min(100, s.stabilizeStrengthPct)) / 100) * 0.14;
  const lensScale =
    s.lensProfile === 'action-16mm'
      ? 1.07
      : s.lensProfile === 'drone-24mm'
        ? 1.03
        : s.lensProfile === 'cinema-anamorphic'
          ? 1.04
          : 1;
  const totalScale = Number((tiltScale * stabScale * lensScale).toFixed(3));
  const rotateDeg = Number(Math.max(-15, Math.min(15, s.horizonTiltDeg)).toFixed(1));
  const cssTransform =
    totalScale === 1 && rotateDeg === 0
      ? 'none'
      : `scale(${totalScale}) rotate(${rotateDeg}deg)`;
  return { scale: totalScale, rotateDeg, cssTransform };
}

// ============================================================================
// 4. STUDIO VOICE CLEANUP DSP & BROADCAST LOUDNESS METER
// ============================================================================

export type HighPassCutHz = 'off' | '80' | '120';

export interface VoiceCleanupSettings {
  denoisePct: number; // 0 .. 100
  deEsserPct: number; // 0 .. 100
  clarityPct: number; // 0 .. 100
  highPassHz: HighPassCutHz;
}

export const DEFAULT_VOICE_CLEANUP: VoiceCleanupSettings = {
  denoisePct: 0,
  deEsserPct: 0,
  clarityPct: 0,
  highPassHz: 'off',
};

export function applyVoiceCleanupToMixer(
  current: VideoAudioMixerSettings,
  voice: VoiceCleanupSettings
): VideoAudioMixerSettings {
  const rumbleCut = voice.highPassHz === '120' ? -5.0 : voice.highPassHz === '80' ? -3.0 : 0;
  const denoiseLowTrim = -(voice.denoisePct / 100) * 1.8;
  const clarityMidBoost = (voice.clarityPct / 100) * 4.0;
  const deEsserHighTrim = -(voice.deEsserPct / 100) * 3.5;
  const clarityAirBoost = (voice.clarityPct / 100) * 2.2;

  const eqLowDb = Number(Math.max(-12, Math.min(12, rumbleCut + denoiseLowTrim)).toFixed(1));
  const eqMidDb = Number(Math.max(-12, Math.min(12, clarityMidBoost)).toFixed(1));
  const eqHighDb = Number(Math.max(-12, Math.min(12, clarityAirBoost + deEsserHighTrim)).toFixed(1));

  return {
    ...current,
    eqLowDb,
    eqMidDb,
    eqHighDb,
    dialogueBoost: voice.clarityPct >= 25 || voice.denoisePct >= 30 || current.dialogueBoost,
  };
}

export interface BroadcastLoudnessReadout {
  integratedLufs: number;
  truePeakDbtp: number;
  dynamicRangeLu: number;
  complianceLabel: 'Streaming Ready' | 'Broadcast Safe' | 'Hot / Limiting' | 'Quiet / Boost';
  meterFillPct: number; // 0 .. 100
}

export function computeBroadcastLoudnessReadout(
  mixer: VideoAudioMixerSettings
): BroadcastLoudnessReadout {
  const clipBoostDb = mixer.clipAudioPct > 0 ? (mixer.clipAudioPct - 100) * 0.05 : -20;
  const eqEnergy = (mixer.eqLowDb + mixer.eqMidDb + mixer.eqHighDb) * 0.12;
  const integratedLufs = Number(
    Math.max(-36, Math.min(-5, -14.2 + mixer.masterGainDb + clipBoostDb + eqEnergy)).toFixed(1)
  );
  const truePeakDbtp = Number(
    Math.max(-18, Math.min(-0.1, integratedLufs + 13.0)).toFixed(1)
  );
  const dynamicRangeLu = Number(
    Math.max(4, Math.min(16, mixer.dialogueBoost ? 7.2 : 9.6 - Math.abs(mixer.masterGainDb) * 0.15)).toFixed(1)
  );

  let complianceLabel: BroadcastLoudnessReadout['complianceLabel'] = 'Streaming Ready';
  if (integratedLufs > -11.5) complianceLabel = 'Hot / Limiting';
  else if (integratedLufs <= -20.5) complianceLabel = 'Broadcast Safe';
  else if (integratedLufs < -18) complianceLabel = 'Quiet / Boost';

  const meterFillPct = Math.max(5, Math.min(100, Math.round(((integratedLufs + 36) / 31) * 100)));
  return {
    integratedLufs,
    truePeakDbtp,
    dynamicRangeLu,
    complianceLabel,
    meterFillPct,
  };
}

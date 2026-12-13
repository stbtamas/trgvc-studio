import {
  buildFfmpegGaussianBlurFilterSteps,
  computeClipFrameRectPct,
  computeOverlayRect,
  isClipFrameCustomTransformed,
  type BrollOverlayClip,
  type BrollOverlayLayout,
  type GaussianBlurClip,
  type TitleTrackClip,
} from './videoTimelinePro';
import type {
  VideoClipItem,
  VideoTitleOverlaySettings,
} from './videoEditorPro200';
import {
  DEFAULT_COLOR_WHEELS,
  isColorWheelsModified,
  type VideoCaptionCue,
  type VideoColorWheelsState,
} from './videoNleProSuite';
import {
  DEFAULT_VIDEO_TONE_CURVES,
  type ToneCurvePoints,
  type VideoToneCurvesState,
} from './videoNleStudioPlus';
import type {
  VideoChromaKeySettings,
  VideoFrameMaskSettings,
} from './videoProTools';
import {
  computeCinemaMatteGeometry,
  DEFAULT_CINEMA_FRAME_OVERLAY,
  DEFAULT_STABILIZE_LENS,
  type CinemaFrameOverlaySettings,
  type CinemaMatteRatioId,
  type StabilizeLensSettings,
  type WatermarkCornerId,
} from './videoNleWave3';

export interface ExportableVisualTrack {
  id: string;
  kind: 'video' | 'picture' | 'title' | 'audio';
  visible: boolean;
}

export interface ExportableBrollOverlayClip extends BrollOverlayClip {
  /** Zero-based index into uploaded `overlayImages` array when `mediaKind === 'picture'` */
  imageFileIndex?: number;
}

export interface ResolvedExportOverlayClip {
  clip: ExportableBrollOverlayClip;
  /** Zero-based FFmpeg `-i` input index for this overlay's video or image file */
  inputIndex: number;
}

export interface TimelineFxCompositeInput {
  baseVideoLabel: string;
  width: number;
  height: number;
  fps: number;
  totalDurationSec: number;
  tracks: readonly ExportableVisualTrack[];
  overlays: readonly ResolvedExportOverlayClip[];
  gaussianBlurs: readonly GaussianBlurClip[];
  colorWheels?: VideoColorWheelsState | null;
  toneCurves?: VideoToneCurvesState | null;
  chromaKey?: VideoChromaKeySettings | null;
  frameMask?: VideoFrameMaskSettings | null;
  stabilizeLens?: StabilizeLensSettings | null;
  cinemaFrameOverlay?: CinemaFrameOverlaySettings | null;
  titleClips?: readonly TitleTrackClip[];
  titleOverlay?: VideoTitleOverlaySettings | null;
  captions?: readonly VideoCaptionCue[];
  captionsBurnIn?: boolean;
  /** Verified TTF font path on host for drawtext (optional; omits fontfile= if unset) */
  fontFilePath?: string | null;
}

export interface TimelineFxCompositeResult {
  filterSteps: string[];
  outLabel: string;
  appliedV1BlurCount: number;
  appliedOverlayCount: number;
  appliedPictureOverlayCount: number;
  appliedOverlayBlurCount: number;
  appliedAllBlurCount: number;
  appliedColorWheels: boolean;
  appliedToneCurves: boolean;
  appliedChromaKey: boolean;
  appliedFrameMask: boolean;
  appliedHorizonTilt: boolean;
  appliedCinemaMatte: boolean;
  appliedTitleCount: number;
  appliedCaptionCount: number;
  appliedWatermark: boolean;
}

const VALID_OVERLAY_LAYOUTS: ReadonlySet<BrollOverlayLayout> = new Set([
  'pip-br',
  'pip-tr',
  'pip-bl',
  'pip-tl',
  'split-left',
  'split-right',
  'full-blend',
  'full-fit',
  'free',
]);

const VALID_MATTE_RATIOS: ReadonlySet<CinemaMatteRatioId> = new Set([
  'none',
  '2.39:1',
  '2.35:1',
  '1.85:1',
  '4:3',
]);

const VALID_WATERMARK_CORNERS: ReadonlySet<WatermarkCornerId> = new Set([
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
]);

function evenPx(val: number, min = 16): number {
  const rounded = Math.max(min, Math.round(val));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function sanitizeHexColor(raw: unknown, fallback = '#00b140'): string {
  if (typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw.trim())) {
    return raw.trim().toLowerCase();
  }
  return fallback;
}

function hexToFfmpegColor(hex: string): string {
  return `0x${sanitizeHexColor(hex, '#ffffff').slice(1)}`;
}

/**
 * Strictly escapes user text for FFmpeg `drawtext=text='...'` so colons, quotes,
 * percent signs, brackets, semicolons, and backslashes can NEVER break filter syntax.
 */
export function escapeFfmpegDrawtext(raw: string, maxLen = 120): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned
    .replace(/\\/g, '\\\\')
    .replace(/'/g, '\u2019')
    .replace(/:/g, '\\:')
    .replace(/%/g, '\\%')
    .replace(/;/g, '\\;')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/,/g, '\\,');
}

function formatFontArg(fontFilePath?: string | null): string {
  if (!fontFilePath || !/^[a-zA-Z0-9_./:-]+$/.test(fontFilePath)) return '';
  return `fontfile='${fontFilePath.replace(/:/g, '\\:')}':`;
}

/**
 * Sanitizes incoming `tracks` array from the export manifest, preserving track visibility
 * and stacking order for V1, V2, V3+, P1+, T1 visual compositing.
 */
export function sanitizeExportableVisualTracks(raw: unknown): ExportableVisualTrack[] {
  if (!Array.isArray(raw)) return [];
  const out: ExportableVisualTrack[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    const id = typeof t.id === 'string' && t.id.trim() ? t.id.trim().toLowerCase() : '';
    if (!id) continue;
    const kind: ExportableVisualTrack['kind'] =
      t.kind === 'video' || t.kind === 'picture' || t.kind === 'title' || t.kind === 'audio'
        ? t.kind
        : id.startsWith('v')
          ? 'video'
          : id.startsWith('p')
            ? 'picture'
            : id.startsWith('t')
              ? 'title'
              : 'audio';
    out.push({
      id,
      kind,
      visible: t.visible !== false,
    });
  }
  return out;
}

/**
 * Sanitizes incoming `brollClips` array (V2, V3, V4+ video AND P1+ picture overlays).
 */
export function sanitizeExportableBrollClips(raw: unknown): ExportableBrollOverlayClip[] {
  if (!Array.isArray(raw)) return [];
  const out: ExportableBrollOverlayClip[] = [];
  for (let i = 0; i < Math.min(raw.length, 64); i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    const layout: BrollOverlayLayout =
      typeof b.layout === 'string' && VALID_OVERLAY_LAYOUTS.has(b.layout as BrollOverlayLayout)
        ? (b.layout as BrollOverlayLayout)
        : 'pip-br';
    const trackId =
      typeof b.trackId === 'string' && b.trackId.trim() ? b.trackId.trim().toLowerCase() : 'v2';
    const rawImgIdx =
      b.imageFileIndex !== undefined && b.imageFileIndex !== null
        ? Math.floor(Number(b.imageFileIndex))
        : -1;
    out.push({
      id: typeof b.id === 'string' && b.id ? b.id : `broll-${i}`,
      trackId,
      mediaKind: b.mediaKind === 'picture' ? 'picture' : 'video',
      name: typeof b.name === 'string' && b.name ? b.name : `Overlay ${i + 1}`,
      sourceKind: b.sourceKind === 'demo' ? 'demo' : 'upload',
      fileIndex: Math.max(0, Math.floor(Number(b.fileIndex) || 0)),
      ...(Number.isFinite(rawImgIdx) && rawImgIdx >= 0 ? { imageFileIndex: rawImgIdx } : {}),
      startSec: Math.max(0, Number(b.startSec) || 0),
      durationSec: Math.max(0.2, Math.min(36000, Number(b.durationSec) || 4)),
      sourceOffsetSec: Math.max(0, Number(b.sourceOffsetSec) || 0),
      sourceDurationSec:
        b.sourceDurationSec !== undefined
          ? Math.max(0.2, Number(b.sourceDurationSec) || 4)
          : undefined,
      layout,
      opacityPct: clamp(Number(b.opacityPct ?? 100), 5, 100),
      scalePct: clamp(Number(b.scalePct ?? 36), 12, 100),
      xPct: typeof b.xPct === 'number' && Number.isFinite(b.xPct) ? clamp(b.xPct, -80, 95) : undefined,
      yPct: typeof b.yPct === 'number' && Number.isFinite(b.yPct) ? clamp(b.yPct, -80, 95) : undefined,
      widthPct:
        typeof b.widthPct === 'number' && Number.isFinite(b.widthPct)
          ? clamp(b.widthPct, 8, 180)
          : undefined,
      heightPct:
        typeof b.heightPct === 'number' && Number.isFinite(b.heightPct)
          ? clamp(b.heightPct, 8, 180)
          : undefined,
      colorTag: typeof b.colorTag === 'string' ? b.colorTag : '#a855f7',
    });
  }
  return out;
}

/**
 * Sanitizes incoming 3-Way Color Wheels state from the export manifest.
 */
export function sanitizeExportableColorWheels(raw: unknown): VideoColorWheelsState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const parseVec = (v: unknown) => {
    if (!v || typeof v !== 'object') return { x: 0, y: 0, luma: 0 };
    const o = v as Record<string, unknown>;
    return {
      x: clamp(Number(o.x) || 0, -1, 1),
      y: clamp(Number(o.y) || 0, -1, 1),
      luma: clamp(Math.round(Number(o.luma) || 0), -50, 50),
    };
  };
  const state: VideoColorWheelsState = {
    shadows: parseVec(r.shadows ?? DEFAULT_COLOR_WHEELS.shadows),
    midtones: parseVec(r.midtones ?? DEFAULT_COLOR_WHEELS.midtones),
    highlights: parseVec(r.highlights ?? DEFAULT_COLOR_WHEELS.highlights),
    vibrance: clamp(Math.round(Number(r.vibrance) || 0), -50, 50),
    fadedFilm: clamp(Math.round(Number(r.fadedFilm) || 0), 0, 100),
  };
  return isColorWheelsModified(state) ? state : undefined;
}

export function isToneCurvesModified(tc: VideoToneCurvesState | null | undefined): boolean {
  if (!tc) return false;
  const mod = (p: ToneCurvePoints) =>
    Math.abs(p.blacks) > 0.5 || Math.abs(p.mids) > 0.5 || Math.abs(p.whites) > 0.5;
  return (
    mod(tc.rgb) ||
    mod(tc.red) ||
    mod(tc.green) ||
    mod(tc.blue) ||
    Math.abs(tc.skinWarmth) > 0.5 ||
    Math.abs(tc.shadowTint) > 0.5 ||
    Math.abs(tc.clarity) > 0.5
  );
}

export function sanitizeExportableToneCurves(raw: unknown): VideoToneCurvesState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const parsePts = (v: unknown): ToneCurvePoints => {
    if (!v || typeof v !== 'object') return { blacks: 0, mids: 0, whites: 0 };
    const o = v as Record<string, unknown>;
    return {
      blacks: clamp(Math.round(Number(o.blacks) || 0), -50, 50),
      mids: clamp(Math.round(Number(o.mids) || 0), -50, 50),
      whites: clamp(Math.round(Number(o.whites) || 0), -50, 50),
    };
  };
  const state: VideoToneCurvesState = {
    rgb: parsePts(r.rgb ?? DEFAULT_VIDEO_TONE_CURVES.rgb),
    red: parsePts(r.red ?? DEFAULT_VIDEO_TONE_CURVES.red),
    green: parsePts(r.green ?? DEFAULT_VIDEO_TONE_CURVES.green),
    blue: parsePts(r.blue ?? DEFAULT_VIDEO_TONE_CURVES.blue),
    skinWarmth: clamp(Math.round(Number(r.skinWarmth) || 0), -50, 50),
    shadowTint: clamp(Math.round(Number(r.shadowTint) || 0), -50, 50),
    clarity: clamp(Math.round(Number(r.clarity) || 0), -50, 50),
  };
  return isToneCurvesModified(state) ? state : undefined;
}

export function sanitizeExportableChromaKey(raw: unknown): VideoChromaKeySettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!r.enabled) return undefined;
  const bgMode =
    r.bgMode === 'solid' || r.bgMode === 'gradient' || r.bgMode === 'checker' || r.bgMode === 'black'
      ? r.bgMode
      : 'black';
  return {
    enabled: true,
    keyColorHex: sanitizeHexColor(r.keyColorHex, '#00b140'),
    tolerance: clamp(Number(r.tolerance ?? 38), 1, 100),
    softness: clamp(Number(r.softness ?? 12), 0, 50),
    spillSuppression: clamp(Number(r.spillSuppression ?? 40), 0, 100),
    bgMode,
    bgColorHex: sanitizeHexColor(r.bgColorHex, '#0b1020'),
  };
}

export function sanitizeExportableFrameMask(raw: unknown): VideoFrameMaskSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const shape =
    r.shape === 'cinema-239' ||
    r.shape === 'rounded' ||
    r.shape === 'circle' ||
    r.shape === 'split-vertical'
      ? r.shape
      : 'none';
  const opacityPct = clamp(Number(r.opacityPct ?? 100), 10, 100);
  if (shape === 'none' && opacityPct >= 99.5) return undefined;
  return {
    shape,
    cornerRadiusPct: clamp(Number(r.cornerRadiusPct ?? 12), 0, 40),
    featherPx: clamp(Number(r.featherPx ?? 0), 0, 40),
    blendMode:
      r.blendMode === 'screen' ||
      r.blendMode === 'multiply' ||
      r.blendMode === 'overlay' ||
      r.blendMode === 'soft-light'
        ? r.blendMode
        : 'source-over',
    opacityPct,
  };
}

export function sanitizeExportableStabilizeLens(raw: unknown): StabilizeLensSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const horizonTiltDeg = clamp(Number(r.horizonTiltDeg ?? 0), -15, 15);
  const stabilizeStrengthPct = clamp(Number(r.stabilizeStrengthPct ?? 0), 0, 100);
  const lensVignetteFix = clamp(Number(r.lensVignetteFix ?? 0), -50, 50);
  const chromaticCleanPct = clamp(Number(r.chromaticCleanPct ?? 0), 0, 100);
  if (Math.abs(horizonTiltDeg) <= 0.1 && Math.abs(lensVignetteFix) <= 1) return undefined;
  return {
    ...DEFAULT_STABILIZE_LENS,
    stabilizeStrengthPct,
    horizonTiltDeg,
    lensVignetteFix,
    chromaticCleanPct,
  };
}

export function sanitizeExportableCinemaFrameOverlay(
  raw: unknown
): CinemaFrameOverlaySettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const matteRatio: CinemaMatteRatioId =
    typeof r.matteRatio === 'string' && VALID_MATTE_RATIOS.has(r.matteRatio as CinemaMatteRatioId)
      ? (r.matteRatio as CinemaMatteRatioId)
      : 'none';
  const watermarkEnabled = Boolean(r.watermarkEnabled);
  const watermarkText =
    typeof r.watermarkText === 'string' ? r.watermarkText.trim().slice(0, 60) : '';
  const watermarkCorner: WatermarkCornerId =
    typeof r.watermarkCorner === 'string' &&
    VALID_WATERMARK_CORNERS.has(r.watermarkCorner as WatermarkCornerId)
      ? (r.watermarkCorner as WatermarkCornerId)
      : 'top-right';
  const watermarkOpacityPct = clamp(Number(r.watermarkOpacityPct ?? 65), 15, 100);
  if (matteRatio === 'none' && (!watermarkEnabled || !watermarkText)) return undefined;
  return {
    ...DEFAULT_CINEMA_FRAME_OVERLAY,
    matteRatio,
    watermarkEnabled,
    watermarkText,
    watermarkCorner,
    watermarkOpacityPct,
  };
}

export function sanitizeExportableTitleClips(raw: unknown): TitleTrackClip[] {
  if (!Array.isArray(raw)) return [];
  const out: TitleTrackClip[] = [];
  for (let i = 0; i < Math.min(raw.length, 48); i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    if (t.hidden) continue;
    const headline = typeof t.headline === 'string' ? t.headline.trim().slice(0, 100) : '';
    const subtitle = typeof t.subtitle === 'string' ? t.subtitle.trim().slice(0, 120) : '';
    if (!headline && !subtitle) continue;
    const position =
      t.position === 'lower-left' ||
      t.position === 'lower-center' ||
      t.position === 'center' ||
      t.position === 'top-center'
        ? t.position
        : 'lower-center';
    out.push({
      id: typeof t.id === 'string' && t.id ? t.id : `title-${i}`,
      trackId: typeof t.trackId === 'string' && t.trackId ? t.trackId.toLowerCase() : 't1',
      headline,
      subtitle,
      position,
      accentColor: sanitizeHexColor(t.accentColor, '#31a8ff'),
      fontSize: clamp(Math.round(Number(t.fontSize ?? 44)), 16, 120),
      startSec: Math.max(0, Number(t.startSec) || 0),
      durationSec: Math.max(0.2, Math.min(36000, Number(t.durationSec) || 4)),
      hidden: false,
    });
  }
  return out;
}

export function sanitizeExportableTitleOverlay(
  raw: unknown
): VideoTitleOverlaySettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!r.enabled) return undefined;
  const headline = typeof r.headline === 'string' ? r.headline.trim().slice(0, 100) : '';
  const subtitle = typeof r.subtitle === 'string' ? r.subtitle.trim().slice(0, 120) : '';
  if (!headline && !subtitle) return undefined;
  const position =
    r.position === 'top' ||
    r.position === 'center' ||
    r.position === 'lower-third' ||
    r.position === 'bottom-right'
      ? r.position
      : 'lower-third';
  return {
    enabled: true,
    templateId: typeof r.templateId === 'string' ? r.templateId : 'title-lower-third',
    headline,
    subtitle,
    position,
    accentColor: sanitizeHexColor(r.accentColor, '#31a8ff'),
    showTimecodeBurnIn: Boolean(r.showTimecodeBurnIn),
    showSafeGuides: false,
  };
}

export function sanitizeExportableCaptions(raw: unknown): VideoCaptionCue[] {
  if (!Array.isArray(raw)) return [];
  const out: VideoCaptionCue[] = [];
  for (let i = 0; i < Math.min(raw.length, 120); i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const text = typeof c.text === 'string' ? c.text.trim().slice(0, 140) : '';
    if (!text) continue;
    const startSec = Math.max(0, Number(c.startSec) || 0);
    const endSec = Math.max(startSec + 0.15, Number(c.endSec) || startSec + 2.5);
    out.push({
      id: typeof c.id === 'string' && c.id ? c.id : `cap-${i}`,
      startSec,
      endSec,
      text,
    });
  }
  return out;
}

/**
 * Converts 3-Way Color Wheels (Shadows / Midtones / Highlights + Vibrance + Faded Film)
 * into a clean FFmpeg `colorbalance` + `eq` filter fragment.
 */
export function buildColorWheelsFfmpegFilter(
  wheels: VideoColorWheelsState | null | undefined
): string | null {
  if (!wheels || !isColorWheelsModified(wheels)) return null;

  const filters: string[] = [];

  const rs = clamp(Number((wheels.shadows.x * 0.45).toFixed(3)), -0.8, 0.8);
  const gs = clamp(Number((wheels.shadows.y * 0.35).toFixed(3)), -0.8, 0.8);
  const bs = clamp(Number((-wheels.shadows.x * 0.45).toFixed(3)), -0.8, 0.8);

  const rm = clamp(Number((wheels.midtones.x * 0.45).toFixed(3)), -0.8, 0.8);
  const gm = clamp(Number((wheels.midtones.y * 0.35).toFixed(3)), -0.8, 0.8);
  const bm = clamp(Number((-wheels.midtones.x * 0.45).toFixed(3)), -0.8, 0.8);

  const rh = clamp(Number((wheels.highlights.x * 0.45).toFixed(3)), -0.8, 0.8);
  const gh = clamp(Number((wheels.highlights.y * 0.35).toFixed(3)), -0.8, 0.8);
  const bh = clamp(Number((-wheels.highlights.x * 0.45).toFixed(3)), -0.8, 0.8);

  if (
    Math.abs(rs) > 0.005 ||
    Math.abs(gs) > 0.005 ||
    Math.abs(bs) > 0.005 ||
    Math.abs(rm) > 0.005 ||
    Math.abs(gm) > 0.005 ||
    Math.abs(bm) > 0.005 ||
    Math.abs(rh) > 0.005 ||
    Math.abs(gh) > 0.005 ||
    Math.abs(bh) > 0.005
  ) {
    filters.push(
      `colorbalance=rs=${rs}:gs=${gs}:bs=${bs}:rm=${rm}:gm=${gm}:bm=${bm}:rh=${rh}:gh=${gh}:bh=${bh}`
    );
  }

  const combinedLuma =
    wheels.shadows.luma * 0.35 +
    wheels.midtones.luma * 0.45 +
    wheels.highlights.luma * 0.4;
  const brightness = clamp(Number((combinedLuma / 140 + wheels.fadedFilm * 0.0008).toFixed(3)), -0.45, 0.45);
  const contrast = clamp(
    Number((1 + ((wheels.highlights.luma - wheels.shadows.luma) * 0.45 - wheels.fadedFilm * 0.25) / 100).toFixed(3)),
    0.55,
    1.75
  );
  const saturation = clamp(Number((1 + wheels.vibrance / 100).toFixed(3)), 0.1, 2.0);

  if (
    Math.abs(brightness) > 0.005 ||
    Math.abs(contrast - 1) > 0.005 ||
    Math.abs(saturation - 1) > 0.005
  ) {
    filters.push(`eq=brightness=${brightness}:contrast=${contrast}:saturation=${saturation}`);
  }

  return filters.length > 0 ? filters.join(',') : null;
}

/**
 * Converts RGB Tone Curves (Master / R / G / B lift-gamma-gain + Skin Warmth / Shadow Tint / Clarity)
 * into an injection-safe FFmpeg `curves` + `colorbalance` + `unsharp` filter fragment.
 */
export function buildToneCurvesFfmpegFilter(
  tc: VideoToneCurvesState | null | undefined
): string | null {
  if (!tc || !isToneCurvesModified(tc)) return null;
  const parts: string[] = [];

  const toCurveStr = (p: ToneCurvePoints): string | null => {
    if (Math.abs(p.blacks) <= 0.5 && Math.abs(p.mids) <= 0.5 && Math.abs(p.whites) <= 0.5) {
      return null;
    }
    const y0 = clamp(Number((0 + p.blacks * 0.0035).toFixed(3)), 0, 0.4);
    const y5 = clamp(Number((0.5 + p.mids * 0.005).toFixed(3)), 0.1, 0.9);
    const y1 = clamp(Number((1 + p.whites * 0.0035).toFixed(3)), 0.6, 1);
    return `0/${y0} 0.5/${y5} 1/${y1}`;
  };

  const curveArgs: string[] = [];
  const m = toCurveStr(tc.rgb);
  const r = toCurveStr(tc.red);
  const g = toCurveStr(tc.green);
  const b = toCurveStr(tc.blue);
  if (m) curveArgs.push(`master='${m}'`);
  if (r) curveArgs.push(`r='${r}'`);
  if (g) curveArgs.push(`g='${g}'`);
  if (b) curveArgs.push(`b='${b}'`);
  if (curveArgs.length > 0) {
    parts.push(`curves=${curveArgs.join(':')}`);
  }

  if (Math.abs(tc.skinWarmth) > 0.5 || Math.abs(tc.shadowTint) > 0.5) {
    const rm = clamp(Number((tc.skinWarmth * 0.006).toFixed(3)), -0.35, 0.35);
    const bm = clamp(Number((-tc.skinWarmth * 0.005).toFixed(3)), -0.35, 0.35);
    const rs = clamp(Number((tc.shadowTint * 0.005).toFixed(3)), -0.35, 0.35);
    const bs = clamp(Number((-tc.shadowTint * 0.006).toFixed(3)), -0.35, 0.35);
    parts.push(`colorbalance=rs=${rs}:bs=${bs}:rm=${rm}:bm=${bm}`);
  }

  if (Math.abs(tc.clarity) > 2) {
    const lumaAmt = clamp(Number((tc.clarity / 45).toFixed(2)), -1.1, 1.4);
    parts.push(`unsharp=5:5:${lumaAmt}:5:5:0`);
  }

  return parts.length > 0 ? parts.join(',') : null;
}

/**
 * Builds an FFmpeg filtergraph segment for a V1 clip that has been freely moved or resized
 * (`frameXPct`, `frameYPct`, `frameWidthPct`, `frameHeightPct`) on the Program Monitor.
 */
export function buildV1FreeTransformFilterSteps(
  clip: Pick<VideoClipItem, 'frameXPct' | 'frameYPct' | 'frameWidthPct' | 'frameHeightPct'> | null | undefined,
  width: number,
  height: number,
  inLabel: string,
  labelPrefix = 'v1ft'
): { filterSteps: string[]; outLabel: string } {
  if (!isClipFrameCustomTransformed(clip)) {
    return { filterSteps: [], outLabel: inLabel };
  }
  const safeW = evenPx(width, 16);
  const safeH = evenPx(height, 16);
  const box = computeClipFrameRectPct(clip);
  const x = Math.round((box.xPct / 100) * safeW);
  const y = Math.round((box.yPct / 100) * safeH);
  const w = evenPx((box.wPct / 100) * safeW, 16);
  const h = evenPx((box.hPct / 100) * safeH, 16);
  const pfx = labelPrefix.replace(/[^a-zA-Z0-9_]/g, '') || 'v1ft';

  const bgSrc = `[${pfx}_bgsrc]`;
  const fgSrc = `[${pfx}_fgsrc]`;
  const bgLbl = `[${pfx}_bg]`;
  const fgLbl = `[${pfx}_fg]`;
  const outLbl = `[${pfx}_out]`;

  return {
    filterSteps: [
      `${inLabel}split=2${bgSrc}${fgSrc}`,
      `${bgSrc}drawbox=x=0:y=0:w=iw:h=ih:color=black@1:t=fill${bgLbl}`,
      `${fgSrc}scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}${fgLbl}`,
      `${bgLbl}${fgLbl}overlay=${x}:${y}:eof_action=pass${outLbl}`,
    ],
    outLabel: outLbl,
  };
}

/**
 * Returns true if the export manifest includes ANY timeline FX, overlay video/picture layers,
 * free-transformed V1 clips, color wheels, tone curves, chroma key, frame mask, horizon tilt,
 * cinema matte, titles, captions burn-in, or watermark that must run through the unified FX compositor.
 */
export function hasActiveTimelineFxOrOverlays(input: {
  clips: readonly VideoClipItem[];
  brollClips: readonly ExportableBrollOverlayClip[];
  gaussianBlurs: readonly GaussianBlurClip[];
  tracks: readonly ExportableVisualTrack[];
  colorWheels?: VideoColorWheelsState | null;
  toneCurves?: VideoToneCurvesState | null;
  chromaKey?: VideoChromaKeySettings | null;
  frameMask?: VideoFrameMaskSettings | null;
  stabilizeLens?: StabilizeLensSettings | null;
  cinemaFrameOverlay?: CinemaFrameOverlaySettings | null;
  titleClips?: readonly TitleTrackClip[];
  titleOverlay?: VideoTitleOverlaySettings | null;
  captions?: readonly VideoCaptionCue[];
  captionsBurnIn?: boolean;
}): boolean {
  if (input.gaussianBlurs.some((gb) => gb.enabled && gb.blurriness > 0.25)) return true;

  const hiddenTrackIds = new Set(
    input.tracks.filter((t) => !t.visible).map((t) => t.id.toLowerCase())
  );
  const hasVisibleOverlay = input.brollClips.some((b) => {
    if (b.sourceKind !== 'upload') return false;
    if (hiddenTrackIds.has((b.trackId ?? 'v2').toLowerCase())) return false;
    if (b.mediaKind === 'picture') return typeof b.imageFileIndex === 'number' && b.imageFileIndex >= 0;
    return true;
  });
  if (hasVisibleOverlay) return true;

  if (hiddenTrackIds.has('v1')) return true;
  if (input.clips.some((c) => isClipFrameCustomTransformed(c))) return true;
  if (input.colorWheels && isColorWheelsModified(input.colorWheels)) return true;
  if (input.toneCurves && isToneCurvesModified(input.toneCurves)) return true;
  if (input.chromaKey?.enabled) return true;
  if (input.frameMask && (input.frameMask.shape !== 'none' || input.frameMask.opacityPct < 99.5)) {
    return true;
  }
  if (input.stabilizeLens && Math.abs(input.stabilizeLens.horizonTiltDeg) > 0.1) return true;
  if (
    input.cinemaFrameOverlay &&
    (input.cinemaFrameOverlay.matteRatio !== 'none' ||
      (input.cinemaFrameOverlay.watermarkEnabled &&
        input.cinemaFrameOverlay.watermarkText.trim().length > 0))
  ) {
    return true;
  }
  const hasVisibleTitles =
    !hiddenTrackIds.has('t1') &&
    (input.titleClips ?? []).some((t) => !t.hidden && (t.headline.trim() || t.subtitle.trim()));
  if (hasVisibleTitles) return true;
  if (
    input.titleOverlay?.enabled &&
    (input.titleOverlay.headline.trim() || input.titleOverlay.subtitle.trim())
  ) {
    return true;
  }
  if (input.captionsBurnIn && (input.captions ?? []).some((c) => c.text.trim().length > 0)) {
    return true;
  }

  return false;
}

function getOverlayTrackZRank(
  trackId: string,
  tracks: readonly ExportableVisualTrack[]
): number {
  const normalized = trackId.toLowerCase();
  const idx = tracks.findIndex((t) => t.id.toLowerCase() === normalized);
  if (idx >= 0) {
    return tracks.length - idx;
  }
  const m = /^([a-z]+)(\d+)$/i.exec(normalized);
  if (m) {
    const kindBonus = m[1] === 'p' ? 100 : 0;
    return kindBonus + Number(m[2]);
  }
  return 2;
}

/**
 * Builds the complete FFmpeg `filter_complex` FX & Multi-Layer compositing chain:
 *   1. Horizon Level Tilt (`stabilizeLens.horizonTiltDeg`) with auto-edge scale crop
 *   2. RGB Tone Curves (`toneCurves`)
 *   3. 3-Way Color Wheels (`colorWheels`)
 *   4. Chroma Key (`chromaKey`) over chosen background
 *   5. `FX · Gauss` targeting `v1` (before V2/V3/P1 overlays)
 *   6. Multi-Video (`V2`, `V3`, `V4+`) AND Picture (`P1+`, `V2/V3` images) overlays in strict Z-order
 *   7. `FX · Gauss` targeting `all` (adjustment-layer blur across all layers)
 *   8. Frame Mask (`frameMask`: cinema-239, split-vertical, circle, rounded)
 *   9. Cinema Matte (`2.39:1`, `2.35:1`, `1.85:1`, `4:3`)
 *  10. Titles (`T1` `titleClips` + global `titleOverlay`), Captions Burn-In, and Channel Watermark
 *  11. Final `format=yuv420p` normalization
 */
export function buildFfmpegTimelineFxCompositeGraph(
  input: TimelineFxCompositeInput
): TimelineFxCompositeResult {
  const filterSteps: string[] = [];
  let curLabel = input.baseVideoLabel;
  let usedAlpha = false;
  const safeW = evenPx(input.width, 16);
  const safeH = evenPx(input.height, 16);
  const safeFps = Math.max(1, Math.round(input.fps || 30));
  const safeTotalDur = Math.max(0.2, input.totalDurationSec);
  const fontArg = formatFontArg(input.fontFilePath);

  const hiddenTrackIds = new Set(
    input.tracks.filter((t) => !t.visible).map((t) => t.id.toLowerCase())
  );

  // 0. If V1 track is explicitly hidden, blank base canvas to black before compositing V2/V3/P1 overlays
  if (hiddenTrackIds.has('v1')) {
    const nextLbl = '[v1_hidden_bg]';
    filterSteps.push(
      `${curLabel}drawbox=x=0:y=0:w=iw:h=ih:color=black@1:t=fill${nextLbl}`
    );
    curLabel = nextLbl;
  }

  // 1. Horizon Level Tilt with auto edge-zoom so no black corners leak
  let appliedHorizonTilt = false;
  if (input.stabilizeLens && Math.abs(input.stabilizeLens.horizonTiltDeg) > 0.1) {
    const deg = clamp(input.stabilizeLens.horizonTiltDeg, -15, 15);
    const rad = (deg * Math.PI) / 180;
    const zoom = 1 + Math.abs(Math.sin(rad)) * 1.15;
    const zoomW = evenPx(safeW * zoom, safeW);
    const zoomH = evenPx(safeH * zoom, safeH);
    const nextLbl = '[fx_horizon]';
    filterSteps.push(
      `${curLabel}rotate=${rad.toFixed(5)}:fillcolor=black,scale=${zoomW}:${zoomH}:flags=lanczos,crop=${safeW}:${safeH},setsar=1${nextLbl}`
    );
    curLabel = nextLbl;
    appliedHorizonTilt = true;
  }

  // 2. RGB Tone Curves
  const curvesFilter = buildToneCurvesFfmpegFilter(input.toneCurves);
  let appliedToneCurves = false;
  if (curvesFilter) {
    const nextLbl = '[fx_curves]';
    filterSteps.push(`${curLabel}${curvesFilter}${nextLbl}`);
    curLabel = nextLbl;
    appliedToneCurves = true;
  }

  // 3. 3-Way Color Wheels
  const wheelFilter = buildColorWheelsFfmpegFilter(input.colorWheels);
  let appliedColorWheels = false;
  if (wheelFilter) {
    const nextLbl = '[fx_wheels]';
    filterSteps.push(`${curLabel}${wheelFilter}${nextLbl}`);
    curLabel = nextLbl;
    appliedColorWheels = true;
  }

  // 4. Chroma Key (Green / Blue / Custom screen)
  let appliedChromaKey = false;
  if (input.chromaKey?.enabled) {
    const keyHex = hexToFfmpegColor(input.chromaKey.keyColorHex);
    const similarity = clamp(Number((input.chromaKey.tolerance / 220).toFixed(3)), 0.04, 0.55);
    const blend = clamp(Number((input.chromaKey.softness / 180).toFixed(3)), 0.01, 0.35);
    const bgHex =
      input.chromaKey.bgMode === 'solid' || input.chromaKey.bgMode === 'gradient'
        ? hexToFfmpegColor(input.chromaKey.bgColorHex)
        : 'black';
    filterSteps.push(`${curLabel}split=2[ck_bgsrc][ck_fgsrc]`);
    filterSteps.push(
      `[ck_bgsrc]drawbox=x=0:y=0:w=iw:h=ih:color=${bgHex}@1:t=fill[ck_bg]`
    );
    filterSteps.push(
      `[ck_fgsrc]format=rgba,colorkey=${keyHex}:${similarity}:${blend}[ck_fg]`
    );
    filterSteps.push(`[ck_bg][ck_fg]overlay=0:0:shortest=1[fx_ck]`);
    curLabel = '[fx_ck]';
    usedAlpha = true;
    appliedChromaKey = true;
  }

  // 5. V1-targeted Gaussian Blur (applied BEFORE V2/V3/P1 overlays)
  const v1Blurs = input.gaussianBlurs.filter(
    (gb) => gb.enabled && gb.blurriness > 0.25 && gb.targetLayer === 'v1'
  );
  if (v1Blurs.length > 0) {
    const v1Res = buildFfmpegGaussianBlurFilterSteps(
      v1Blurs,
      safeW,
      safeH,
      safeTotalDur,
      curLabel,
      'gbv1'
    );
    if (v1Res.filterSteps.length > 0) {
      filterSteps.push(...v1Res.filterSteps);
      curLabel = v1Res.outLabel;
      if (v1Blurs.some((b) => b.maskShape === 'ellipse')) usedAlpha = true;
    }
  }

  // 6. Multi-Video (V2, V3, V4+) AND Picture Overlays (P1+, V2/V3 images) in strict bottom-to-top Z-order
  const visibleOverlays = input.overlays
    .filter(
      (item) =>
        item.clip.sourceKind === 'upload' &&
        !hiddenTrackIds.has((item.clip.trackId ?? 'v2').toLowerCase())
    )
    .sort((a, b) => {
      const rankDiff =
        getOverlayTrackZRank(a.clip.trackId ?? 'v2', input.tracks) -
        getOverlayTrackZRank(b.clip.trackId ?? 'v2', input.tracks);
      if (rankDiff !== 0) return rankDiff;
      return a.clip.startSec - b.clip.startSec;
    });

  let appliedOverlayBlurCount = 0;
  let appliedPictureOverlayCount = 0;

  visibleOverlays.forEach((item, idx) => {
    const { clip, inputIndex } = item;
    const isPicture = clip.mediaKind === 'picture';
    const trackId = (clip.trackId ?? 'v2').toLowerCase();
    const startSec = Math.max(0, Number(clip.startSec) || 0);
    const durSec = Math.max(0.2, Number(clip.durationSec) || 4);
    const endSec = Math.min(safeTotalDur + 0.5, startSec + durSec);
    const srcOffset = Math.max(0, Number(clip.sourceOffsetSec) || 0);

    const rect = computeOverlayRect(clip.layout, safeW, safeH, clip.scalePct, {
      xPct: clip.xPct,
      yPct: clip.yPct,
      widthPct: clip.widthPct,
      heightPct: clip.heightPct,
    });
    const ovW = evenPx(rect.w, 16);
    const ovH = evenPx(rect.h, 16);
    const ovX = Math.round(rect.x);
    const ovY = Math.round(rect.y);

    const scalePart =
      clip.layout === 'full-fit'
        ? `scale=${ovW}:${ovH}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${ovW}:${ovH}:(ow-iw)/2:(oh-ih)/2:black`
        : `scale=${ovW}:${ovH}:force_original_aspect_ratio=increase:flags=lanczos,crop=${ovW}:${ovH}`;

    let ovLbl = `[ov_raw_${idx}]`;
    if (isPicture) {
      appliedPictureOverlayCount += 1;
      // Preserve PNG transparency (`format=rgba`) for picture overlays!
      filterSteps.push(
        `[${inputIndex}:v]trim=start=0:duration=${durSec.toFixed(3)},setpts=PTS-STARTPTS+${startSec.toFixed(3)}/TB,fps=${safeFps},${scalePart},setsar=1,format=yuva420p${ovLbl}`
      );
      usedAlpha = true;
    } else {
      filterSteps.push(
        `[${inputIndex}:v]trim=start=${srcOffset.toFixed(3)}:duration=${durSec.toFixed(3)},setpts=PTS-STARTPTS+${startSec.toFixed(3)}/TB,fps=${safeFps},${scalePart},setsar=1${ovLbl}`
      );
    }

    // Apply per-layer Gaussian Blurs targeting this overlay track (v2 or v3)
    const layerBlurs = input.gaussianBlurs.filter(
      (gb) =>
        gb.enabled &&
        gb.blurriness > 0.25 &&
        ((trackId === 'v2' && gb.targetLayer === 'v2') ||
          (trackId === 'v3' && gb.targetLayer === 'v3'))
    );
    if (layerBlurs.length > 0) {
      const ovBlurRes = buildFfmpegGaussianBlurFilterSteps(
        layerBlurs,
        ovW,
        ovH,
        safeTotalDur,
        ovLbl,
        `gbov${idx}`
      );
      if (ovBlurRes.filterSteps.length > 0) {
        filterSteps.push(...ovBlurRes.filterSteps);
        ovLbl = ovBlurRes.outLabel;
        appliedOverlayBlurCount += layerBlurs.length;
        if (layerBlurs.some((b) => b.maskShape === 'ellipse')) usedAlpha = true;
      }
    }

    // Apply overlay opacity if < 100%
    const opacityAlpha = clamp(Number((clip.opacityPct / 100).toFixed(3)), 0.05, 1);
    if (opacityAlpha < 0.995) {
      const alphaLbl = `[ov_alpha_${idx}]`;
      filterSteps.push(`${ovLbl}format=yuva420p,colorchannelmixer=aa=${opacityAlpha}${alphaLbl}`);
      ovLbl = alphaLbl;
      usedAlpha = true;
    }

    const compLbl = `[ov_comp_${idx}]`;
    filterSteps.push(
      `${curLabel}${ovLbl}overlay=${ovX}:${ovY}:eof_action=pass:enable='between(t,${startSec.toFixed(3)},${endSec.toFixed(3)})'${compLbl}`
    );
    curLabel = compLbl;
  });

  // 7. All-Layers Gaussian Blur (Adjustment Layer across V1 + V2 + V3 + P1 composite)
  const allBlurs = input.gaussianBlurs.filter(
    (gb) => gb.enabled && gb.blurriness > 0.25 && gb.targetLayer === 'all'
  );
  if (allBlurs.length > 0) {
    const allRes = buildFfmpegGaussianBlurFilterSteps(
      allBlurs,
      safeW,
      safeH,
      safeTotalDur,
      curLabel,
      'gball'
    );
    if (allRes.filterSteps.length > 0) {
      filterSteps.push(...allRes.filterSteps);
      curLabel = allRes.outLabel;
      if (allBlurs.some((b) => b.maskShape === 'ellipse')) usedAlpha = true;
    }
  }

  // 8. Frame Mask (cinema-239, split-vertical, circle, rounded, opacity)
  let appliedFrameMask = false;
  if (input.frameMask) {
    const fm = input.frameMask;
    if (fm.shape === 'cinema-239') {
      const barH = Math.max(4, Math.round(safeH * 0.125));
      const nextLbl = '[fx_mask_cin]';
      filterSteps.push(
        `${curLabel}drawbox=x=0:y=0:w=iw:h=${barH}:color=black@1:t=fill,drawbox=x=0:y=ih-${barH}:w=iw:h=${barH}:color=black@1:t=fill${nextLbl}`
      );
      curLabel = nextLbl;
      appliedFrameMask = true;
    } else if (fm.shape === 'split-vertical') {
      const halfW = Math.round(safeW / 2);
      const nextLbl = '[fx_mask_split]';
      filterSteps.push(
        `${curLabel}drawbox=x=${halfW}:y=0:w=${safeW - halfW}:h=ih:color=black@1:t=fill${nextLbl}`
      );
      curLabel = nextLbl;
      appliedFrameMask = true;
    } else if (fm.shape === 'circle') {
      const r = Math.max(16, Math.round(Math.min(safeW, safeH) * 0.45));
      const cx = Math.round(safeW / 2);
      const cy = Math.round(safeH / 2);
      const rSq = r * r;
      const nextLbl = '[fx_mask_circle]';
      filterSteps.push(
        `${curLabel}format=yuv420p,geq=lum='if(lte(pow(X-${cx},2)+pow(Y-${cy},2),${rSq}),lum(X,Y),0)':cb='if(lte(pow(X-${cx},2)+pow(Y-${cy},2),${rSq}),cb(X,Y),128)':cr='if(lte(pow(X-${cx},2)+pow(Y-${cy},2),${rSq}),cr(X,Y),128)'${nextLbl}`
      );
      curLabel = nextLbl;
      appliedFrameMask = true;
    } else if (fm.shape === 'rounded' && fm.cornerRadiusPct > 0.5) {
      const rad = Math.max(8, Math.round((Math.min(safeW, safeH) * fm.cornerRadiusPct) / 100));
      const rSq = rad * rad;
      const wMax = safeW - rad;
      const hMax = safeH - rad;
      const cond = `if(lt(X,${rad})*lt(Y,${rad})*gt(pow(X-${rad},2)+pow(Y-${rad},2),${rSq})+gt(X,${wMax})*lt(Y,${rad})*gt(pow(X-${wMax},2)+pow(Y-${rad},2),${rSq})+lt(X,${rad})*gt(Y,${hMax})*gt(pow(X-${rad},2)+pow(Y-${hMax},2),${rSq})+gt(X,${wMax})*gt(Y,${hMax})*gt(pow(X-${wMax},2)+pow(Y-${hMax},2),${rSq}),0,1)`;
      const nextLbl = '[fx_mask_round]';
      filterSteps.push(
        `${curLabel}format=yuv420p,geq=lum='if(${cond},lum(X,Y),0)':cb='if(${cond},cb(X,Y),128)':cr='if(${cond},cr(X,Y),128)'${nextLbl}`
      );
      curLabel = nextLbl;
      appliedFrameMask = true;
    }
    if (fm.opacityPct < 99.5) {
      const mul = clamp(Number((fm.opacityPct / 100).toFixed(3)), 0.05, 1);
      const nextLbl = '[fx_mask_op]';
      filterSteps.push(`${curLabel}eq=brightness=${((mul - 1) * 0.65).toFixed(3)}:contrast=${mul}${nextLbl}`);
      curLabel = nextLbl;
      appliedFrameMask = true;
    }
  }

  // 9. Cinema Letterbox / Pillarbox Matte
  let appliedCinemaMatte = false;
  if (input.cinemaFrameOverlay && input.cinemaFrameOverlay.matteRatio !== 'none') {
    const geo = computeCinemaMatteGeometry(input.cinemaFrameOverlay.matteRatio);
    if (geo.barTopBottomPct > 0.2) {
      const barH = Math.max(4, Math.round((safeH * geo.barTopBottomPct) / 100));
      const nextLbl = '[fx_matte_tb]';
      filterSteps.push(
        `${curLabel}drawbox=x=0:y=0:w=iw:h=${barH}:color=black@1:t=fill,drawbox=x=0:y=ih-${barH}:w=iw:h=${barH}:color=black@1:t=fill${nextLbl}`
      );
      curLabel = nextLbl;
      appliedCinemaMatte = true;
    } else if (geo.pillarLeftRightPct > 0.2) {
      const pilW = Math.max(4, Math.round((safeW * geo.pillarLeftRightPct) / 100));
      const nextLbl = '[fx_matte_lr]';
      filterSteps.push(
        `${curLabel}drawbox=x=0:y=0:w=${pilW}:h=ih:color=black@1:t=fill,drawbox=x=iw-${pilW}:y=0:w=${pilW}:h=ih:color=black@1:t=fill${nextLbl}`
      );
      curLabel = nextLbl;
      appliedCinemaMatte = true;
    }
  }

  // 10A. Timeline Titles (`T1` clips) & Global Title Overlay
  const drawFilters: string[] = [];
  let appliedTitleCount = 0;

  const activeTitleClips = !hiddenTrackIds.has('t1')
    ? (input.titleClips ?? []).filter((t) => !t.hidden && (t.headline.trim() || t.subtitle.trim()))
    : [];

  for (const tc of activeTitleClips) {
    const startSec = Math.max(0, tc.startSec);
    const endSec = Math.min(safeTotalDur + 0.5, startSec + Math.max(0.2, tc.durationSec));
    const enableExpr = `enable='between(t,${startSec.toFixed(3)},${endSec.toFixed(3)})'`;
    const scaleFactor = safeH / 1080;
    const headSize = Math.max(18, Math.round(tc.fontSize * scaleFactor));
    const subSize = Math.max(14, Math.round(headSize * 0.52));
    const accent = hexToFfmpegColor(tc.accentColor);

    const xExpr = tc.position === 'lower-left' ? `${Math.round(safeW * 0.06)}` : '(w-text_w)/2';
    const baseY =
      tc.position === 'top-center'
        ? Math.round(safeH * 0.1)
        : tc.position === 'center'
          ? Math.round(safeH * 0.44)
          : Math.round(safeH * 0.78);

    const headEsc = escapeFfmpegDrawtext(tc.headline);
    const subEsc = escapeFfmpegDrawtext(tc.subtitle);

    if (headEsc) {
      drawFilters.push(
        `drawtext=${fontArg}text='${headEsc}':fontsize=${headSize}:fontcolor=white:x=${xExpr}:y=${baseY}:shadowcolor=black@0.75:shadowx=2:shadowy=2:box=1:boxcolor=black@0.48:boxborderw=14:${enableExpr}`
      );
    }
    if (subEsc) {
      const subY = baseY + headSize + Math.round(14 * scaleFactor);
      drawFilters.push(
        `drawtext=${fontArg}text='${subEsc}':fontsize=${subSize}:fontcolor=${accent}:x=${xExpr}:y=${subY}:shadowcolor=black@0.75:shadowx=1:shadowy=1:box=1:boxcolor=black@0.42:boxborderw=8:${enableExpr}`
      );
    }
    appliedTitleCount += 1;
  }

  if (
    activeTitleClips.length === 0 &&
    input.titleOverlay?.enabled &&
    (input.titleOverlay.headline.trim() || input.titleOverlay.subtitle.trim())
  ) {
    const to = input.titleOverlay;
    const scaleFactor = safeH / 1080;
    const headSize = Math.max(20, Math.round(46 * scaleFactor));
    const subSize = Math.max(14, Math.round(24 * scaleFactor));
    const accent = hexToFfmpegColor(to.accentColor);
    const xExpr =
      to.position === 'lower-third'
        ? `${Math.round(safeW * 0.06)}`
        : to.position === 'bottom-right'
          ? `w-text_w-${Math.round(safeW * 0.05)}`
          : '(w-text_w)/2';
    const baseY =
      to.position === 'top'
        ? Math.round(safeH * 0.09)
        : to.position === 'center'
          ? Math.round(safeH * 0.44)
          : Math.round(safeH * 0.79);
    const headEsc = escapeFfmpegDrawtext(to.headline);
    const subEsc = escapeFfmpegDrawtext(to.subtitle);
    if (headEsc) {
      drawFilters.push(
        `drawtext=${fontArg}text='${headEsc}':fontsize=${headSize}:fontcolor=white:x=${xExpr}:y=${baseY}:shadowcolor=black@0.75:shadowx=2:shadowy=2:box=1:boxcolor=black@0.5:boxborderw=14`
      );
    }
    if (subEsc) {
      drawFilters.push(
        `drawtext=${fontArg}text='${subEsc}':fontsize=${subSize}:fontcolor=${accent}:x=${xExpr}:y=${baseY + headSize + Math.round(12 * scaleFactor)}:shadowcolor=black@0.75:shadowx=1:shadowy=1:box=1:boxcolor=black@0.45:boxborderw=8`
      );
    }
    appliedTitleCount += 1;
  }

  // 10B. Captions Burn-In
  let appliedCaptionCount = 0;
  if (input.captionsBurnIn && input.captions && input.captions.length > 0) {
    const capSize = Math.max(16, Math.round((safeH / 1080) * 34));
    const capY = Math.round(safeH * 0.87);
    for (const cue of input.captions) {
      const esc = escapeFfmpegDrawtext(cue.text, 120);
      if (!esc) continue;
      const st = Math.max(0, cue.startSec);
      const en = Math.min(safeTotalDur + 0.5, Math.max(st + 0.15, cue.endSec));
      drawFilters.push(
        `drawtext=${fontArg}text='${esc}':fontsize=${capSize}:fontcolor=white:x=(w-text_w)/2:y=${capY}:box=1:boxcolor=black@0.68:boxborderw=12:enable='between(t,${st.toFixed(3)},${en.toFixed(3)})'`
      );
      appliedCaptionCount += 1;
    }
  }

  // 10C. Channel Bug Watermark
  let appliedWatermark = false;
  if (
    input.cinemaFrameOverlay?.watermarkEnabled &&
    input.cinemaFrameOverlay.watermarkText.trim()
  ) {
    const wmEsc = escapeFfmpegDrawtext(input.cinemaFrameOverlay.watermarkText, 60);
    if (wmEsc) {
      const alpha = clamp(Number((input.cinemaFrameOverlay.watermarkOpacityPct / 100).toFixed(2)), 0.15, 1);
      const wmSize = Math.max(14, Math.round((safeH / 1080) * 24));
      const padX = Math.round(safeW * 0.03);
      const padY = Math.round(safeH * 0.04);
      const corner = input.cinemaFrameOverlay.watermarkCorner;
      const xExpr = corner === 'top-left' || corner === 'bottom-left' ? `${padX}` : `w-text_w-${padX}`;
      const yExpr = corner === 'top-left' || corner === 'top-right' ? `${padY}` : `h-text_h-${padY}`;
      drawFilters.push(
        `drawtext=${fontArg}text='${wmEsc}':fontsize=${wmSize}:fontcolor=white@${alpha}:x=${xExpr}:y=${yExpr}:shadowcolor=black@${(alpha * 0.7).toFixed(2)}:shadowx=1:shadowy=1`
      );
      appliedWatermark = true;
    }
  }

  if (drawFilters.length > 0) {
    const nextLbl = '[fx_gfx]';
    filterSteps.push(`${curLabel}${drawFilters.join(',')}${nextLbl}`);
    curLabel = nextLbl;
  }

  // 11. Guarantee clean yuv420p pixel format for hardware & software encoders
  if (usedAlpha && filterSteps.length > 0) {
    const finalFmtLbl = '[fx_yuv420p]';
    filterSteps.push(`${curLabel}format=yuv420p${finalFmtLbl}`);
    curLabel = finalFmtLbl;
  }

  return {
    filterSteps,
    outLabel: curLabel,
    appliedV1BlurCount: v1Blurs.length,
    appliedOverlayCount: visibleOverlays.length,
    appliedPictureOverlayCount,
    appliedOverlayBlurCount,
    appliedAllBlurCount: allBlurs.length,
    appliedColorWheels,
    appliedToneCurves,
    appliedChromaKey,
    appliedFrameMask,
    appliedHorizonTilt,
    appliedCinemaMatte,
    appliedTitleCount,
    appliedCaptionCount,
    appliedWatermark,
  };
}

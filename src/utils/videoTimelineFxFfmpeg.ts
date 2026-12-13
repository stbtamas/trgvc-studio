import {
  buildFfmpegGaussianBlurFilterSteps,
  computeClipFrameRectPct,
  computeOverlayRect,
  isClipFrameCustomTransformed,
  type BrollOverlayClip,
  type BrollOverlayLayout,
  type GaussianBlurClip,
} from './videoTimelinePro';
import type { VideoClipItem } from './videoEditorPro200';
import {
  DEFAULT_COLOR_WHEELS,
  isColorWheelsModified,
  type VideoColorWheelsState,
} from './videoNleProSuite';

export interface ExportableVisualTrack {
  id: string;
  kind: 'video' | 'picture' | 'title' | 'audio';
  visible: boolean;
}

export interface ResolvedExportOverlayClip {
  clip: BrollOverlayClip;
  /** Zero-based FFmpeg `-i` input index for this overlay's video file */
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
}

export interface TimelineFxCompositeResult {
  filterSteps: string[];
  outLabel: string;
  appliedV1BlurCount: number;
  appliedOverlayCount: number;
  appliedOverlayBlurCount: number;
  appliedAllBlurCount: number;
  appliedColorWheels: boolean;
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

function evenPx(val: number, min = 16): number {
  const rounded = Math.max(min, Math.round(val));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Sanitizes incoming `tracks` array from the export manifest, preserving track visibility
 * and stacking order for V1, V2, V3+, P1+ visual compositing.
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
 * Sanitizes incoming `brollClips` array (V2, V3, V4+ overlay clips) from the export manifest.
 */
export function sanitizeExportableBrollClips(raw: unknown): BrollOverlayClip[] {
  if (!Array.isArray(raw)) return [];
  const out: BrollOverlayClip[] = [];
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
    out.push({
      id: typeof b.id === 'string' && b.id ? b.id : `broll-${i}`,
      trackId,
      mediaKind: b.mediaKind === 'picture' ? 'picture' : 'video',
      name: typeof b.name === 'string' && b.name ? b.name : `Overlay ${i + 1}`,
      sourceKind: b.sourceKind === 'demo' ? 'demo' : 'upload',
      fileIndex: Math.max(0, Math.floor(Number(b.fileIndex) || 0)),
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
 * Builds an FFmpeg filtergraph segment for a V1 clip that has been freely moved or resized
 * (`frameXPct`, `frameYPct`, `frameWidthPct`, `frameHeightPct`) on the Program Monitor.
 * Safely handles both shrunk PiP positioning AND off-canvas / oversized (>100%) frames.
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
 * Returns true if the export manifest includes ANY timeline FX, overlay video layers,
 * free-transformed V1 clips, or 3-way color wheel grading that must run through the
 * unified FX compositor rather than the fast single-clip bypass path.
 */
export function hasActiveTimelineFxOrOverlays(input: {
  clips: readonly VideoClipItem[];
  brollClips: readonly BrollOverlayClip[];
  gaussianBlurs: readonly GaussianBlurClip[];
  tracks: readonly ExportableVisualTrack[];
  colorWheels?: VideoColorWheelsState | null;
}): boolean {
  const hasEnabledBlur = input.gaussianBlurs.some((gb) => gb.enabled && gb.blurriness > 0.25);
  if (hasEnabledBlur) return true;

  const hiddenTrackIds = new Set(
    input.tracks.filter((t) => !t.visible).map((t) => t.id.toLowerCase())
  );
  const hasUploadedOverlay = input.brollClips.some(
    (b) =>
      b.sourceKind === 'upload' &&
      b.mediaKind !== 'picture' &&
      !hiddenTrackIds.has((b.trackId ?? 'v2').toLowerCase())
  );
  if (hasUploadedOverlay) return true;

  const hasCustomV1Transform = input.clips.some((c) => isClipFrameCustomTransformed(c));
  if (hasCustomV1Transform) return true;

  if (input.colorWheels && isColorWheelsModified(input.colorWheels)) return true;

  return false;
}

/**
 * Resolves Z-order rank for an overlay track so lower visual layers composite first
 * (`v2` -> `v3` -> `v4` -> `p1` -> `p2`), matching Premiere Pro CC & the live monitor.
 */
function getOverlayTrackZRank(
  trackId: string,
  tracks: readonly ExportableVisualTrack[]
): number {
  const normalized = trackId.toLowerCase();
  const idx = tracks.findIndex((t) => t.id.toLowerCase() === normalized);
  if (idx >= 0) {
    // In `tracks`, index 0 is the TOP-most visual track, so bottom-to-top rank is reversed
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
 * Builds the complete FFmpeg `filter_complex` FX & Multi-Video Layer compositing chain:
 *   1. 3-Way Color Wheels (if modified)
 *   2. `FX · Gauss` targeting `v1` (before overlays so V2/V3 stay razor-sharp!)
 *   3. Multi-video overlay layers (`V2`, `V3`, `V4+`) in strict bottom-to-top Z-order,
 *      each with layout/free-box positioning, opacity, source trim offset, timeline timing,
 *      and optional per-layer `FX · Gauss` (`targetLayer === 'v2'` or `'v3'`)!
 *   4. `FX · Gauss` targeting `all` (adjustment-layer blur across V1 + V2 + V3 composite)
 *   5. Final `format=yuv420p` normalization if any alpha channel filter ran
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

  const hiddenTrackIds = new Set(
    input.tracks.filter((t) => !t.visible).map((t) => t.id.toLowerCase())
  );

  // 1. 3-Way Color Wheels
  const wheelFilter = buildColorWheelsFfmpegFilter(input.colorWheels);
  let appliedColorWheels = false;
  if (wheelFilter) {
    const nextLbl = '[fx_wheels]';
    filterSteps.push(`${curLabel}${wheelFilter}${nextLbl}`);
    curLabel = nextLbl;
    appliedColorWheels = true;
  }

  // 2. V1-targeted Gaussian Blur (applied BEFORE V2/V3 overlays)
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

  // 3. Multi-Video Overlays (V2, V3, V4+ sorted bottom-to-top)
  const visibleOverlays = input.overlays
    .filter(
      (item) =>
        item.clip.sourceKind === 'upload' &&
        item.clip.mediaKind !== 'picture' &&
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

  visibleOverlays.forEach((item, idx) => {
    const { clip, inputIndex } = item;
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
    filterSteps.push(
      `[${inputIndex}:v]trim=start=${srcOffset.toFixed(3)}:duration=${durSec.toFixed(3)},setpts=PTS-STARTPTS+${startSec.toFixed(3)}/TB,fps=${safeFps},${scalePart},setsar=1${ovLbl}`
    );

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

  // 4. All-Layers Gaussian Blur (Adjustment Layer across V1 + V2 + V3 composite)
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

  // 5. Guarantee clean yuv420p pixel format for hardware & software encoders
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
    appliedOverlayBlurCount,
    appliedAllBlurCount: allBlurs.length,
    appliedColorWheels,
  };
}

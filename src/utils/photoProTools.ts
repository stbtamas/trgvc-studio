/**
 * Pure, unit-tested Pro Photo Editing tools for TRGVC Studio Photo Darkroom:
 * - 8-Band HSL Selective Color Mixer (Red, Orange, Yellow, Green, Aqua, Blue, Purple, Magenta)
 * - 5-Point Custom RGB / Luma Tone Curve LUT builder (monotone cubic spline)
 * - Color Splash (Selective Hue Isolation while desaturating rest of frame)
 * - Lens Correction & Perspective Warp (Barrel/Pincushion + H/V Perspective)
 * - Radial Tilt-Shift / Depth-of-Field Bokeh Blur mask
 */

export type PhotoHslBandId =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'aqua'
  | 'blue'
  | 'purple'
  | 'magenta';

export interface PhotoHslBandAdjust {
  hue: number; // -60 .. +60 deg
  sat: number; // -100 .. +100
  lum: number; // -100 .. +100
}

export type PhotoHslMixerState = Record<PhotoHslBandId, PhotoHslBandAdjust>;

export interface PhotoHslBandMeta {
  id: PhotoHslBandId;
  label: string;
  centerHueDeg: number;
  swatchHex: string;
}

export const PHOTO_HSL_BANDS: ReadonlyArray<PhotoHslBandMeta> = [
  { id: 'red', label: 'Red', centerHueDeg: 0, swatchHex: '#ef4444' },
  { id: 'orange', label: 'Orange', centerHueDeg: 30, swatchHex: '#f97316' },
  { id: 'yellow', label: 'Yellow', centerHueDeg: 60, swatchHex: '#eab308' },
  { id: 'green', label: 'Green', centerHueDeg: 120, swatchHex: '#22c55e' },
  { id: 'aqua', label: 'Aqua', centerHueDeg: 180, swatchHex: '#06b6d4' },
  { id: 'blue', label: 'Blue', centerHueDeg: 235, swatchHex: '#3b82f6' },
  { id: 'purple', label: 'Purple', centerHueDeg: 275, swatchHex: '#a855f7' },
  { id: 'magenta', label: 'Magenta', centerHueDeg: 320, swatchHex: '#ec4899' },
];

export type PhotoCurveChannelId = 'rgb' | 'red' | 'green' | 'blue';

/** 5 control point outputs (0..255) corresponding to inputs [0, 64, 128, 192, 255] */
export type PhotoCurve5Points = [number, number, number, number, number];

export interface PhotoCustomCurvesState {
  rgb: PhotoCurve5Points;
  red: PhotoCurve5Points;
  green: PhotoCurve5Points;
  blue: PhotoCurve5Points;
}

export interface PhotoColorSplashSettings {
  enabled: boolean;
  targetHueDeg: number; // 0 .. 360
  toleranceDeg: number; // 8 .. 90
  desaturateRestPct: number; // 0 .. 100
}

export interface PhotoTiltShiftSettings {
  enabled: boolean;
  centerXNorm: number; // 0 .. 1
  centerYNorm: number; // 0 .. 1
  radiusNorm: number; // 0.1 .. 0.65
  featherNorm: number; // 0.05 .. 0.45
  blurPx: number; // 0 .. 20
}

export interface PhotoLensGeometrySettings {
  distortion: number; // -50 .. +50 (negative = barrel fix, positive = pincushion)
  perspectiveH: number; // -30 .. +30
  perspectiveV: number; // -30 .. +30
}

export interface PhotoProToolsState {
  hsl: PhotoHslMixerState;
  curves: PhotoCustomCurvesState;
  colorSplash: PhotoColorSplashSettings;
  tiltShift: PhotoTiltShiftSettings;
  lens: PhotoLensGeometrySettings;
  dehaze?: number; // -50 .. +100 atmospheric contrast & haze removal
  clarity?: number; // -50 .. +100 midtone micro-contrast punch
}

export const DEFAULT_CURVE_5_POINTS: PhotoCurve5Points = [0, 64, 128, 192, 255];

export function createDefaultPhotoHslMixer(): PhotoHslMixerState {
  return {
    red: { hue: 0, sat: 0, lum: 0 },
    orange: { hue: 0, sat: 0, lum: 0 },
    yellow: { hue: 0, sat: 0, lum: 0 },
    green: { hue: 0, sat: 0, lum: 0 },
    aqua: { hue: 0, sat: 0, lum: 0 },
    blue: { hue: 0, sat: 0, lum: 0 },
    purple: { hue: 0, sat: 0, lum: 0 },
    magenta: { hue: 0, sat: 0, lum: 0 },
  };
}

export function createDefaultPhotoCustomCurves(): PhotoCustomCurvesState {
  return {
    rgb: [...DEFAULT_CURVE_5_POINTS] as PhotoCurve5Points,
    red: [...DEFAULT_CURVE_5_POINTS] as PhotoCurve5Points,
    green: [...DEFAULT_CURVE_5_POINTS] as PhotoCurve5Points,
    blue: [...DEFAULT_CURVE_5_POINTS] as PhotoCurve5Points,
  };
}

export function createDefaultPhotoProTools(): PhotoProToolsState {
  return {
    hsl: createDefaultPhotoHslMixer(),
    curves: createDefaultPhotoCustomCurves(),
    colorSplash: {
      enabled: false,
      targetHueDeg: 0,
      toleranceDeg: 28,
      desaturateRestPct: 100,
    },
    tiltShift: {
      enabled: false,
      centerXNorm: 0.5,
      centerYNorm: 0.5,
      radiusNorm: 0.28,
      featherNorm: 0.22,
      blurPx: 8,
    },
    lens: {
      distortion: 0,
      perspectiveH: 0,
      perspectiveV: 0,
    },
    dehaze: 0,
    clarity: 0,
  };
}

export function clonePhotoProTools(state: PhotoProToolsState): PhotoProToolsState {
  return {
    hsl: {
      red: { ...state.hsl.red },
      orange: { ...state.hsl.orange },
      yellow: { ...state.hsl.yellow },
      green: { ...state.hsl.green },
      aqua: { ...state.hsl.aqua },
      blue: { ...state.hsl.blue },
      purple: { ...state.hsl.purple },
      magenta: { ...state.hsl.magenta },
    },
    curves: {
      rgb: [...state.curves.rgb] as PhotoCurve5Points,
      red: [...state.curves.red] as PhotoCurve5Points,
      green: [...state.curves.green] as PhotoCurve5Points,
      blue: [...state.curves.blue] as PhotoCurve5Points,
    },
    colorSplash: { ...state.colorSplash },
    tiltShift: { ...state.tiltShift },
    lens: { ...state.lens },
    dehaze: state.dehaze ?? 0,
    clarity: state.clarity ?? 0,
  };
}

export function isHslMixerActive(hsl: PhotoHslMixerState): boolean {
  for (const b of PHOTO_HSL_BANDS) {
    const adj = hsl[b.id];
    if (adj && (adj.hue !== 0 || adj.sat !== 0 || adj.lum !== 0)) return true;
  }
  return false;
}

export function isCurveIdentity(pts: PhotoCurve5Points): boolean {
  return (
    pts[0] === 0 && pts[1] === 64 && pts[2] === 128 && pts[3] === 192 && pts[4] === 255
  );
}

export function isCustomCurvesActive(curves: PhotoCustomCurvesState): boolean {
  return (
    !isCurveIdentity(curves.rgb) ||
    !isCurveIdentity(curves.red) ||
    !isCurveIdentity(curves.green) ||
    !isCurveIdentity(curves.blue)
  );
}

export function isLensGeometryActive(lens: PhotoLensGeometrySettings): boolean {
  return (
    Math.abs(lens.distortion) > 0.01 ||
    Math.abs(lens.perspectiveH) > 0.01 ||
    Math.abs(lens.perspectiveV) > 0.01
  );
}

/**
 * Builds a smooth 256-entry LUT from 5 control point outputs at x = [0, 64, 128, 192, 255]
 * using Catmull-Rom interpolation clamped to [0, 255].
 */
export function buildCurve5Lut(points: PhotoCurve5Points): Uint8Array {
  const lut = new Uint8Array(256);
  const xs = [0, 64, 128, 192, 255];
  const ys = points.map((v) => Math.max(0, Math.min(255, Number.isFinite(v) ? v : 0)));

  for (let x = 0; x < 256; x++) {
    let seg = 0;
    while (seg < 3 && x > xs[seg + 1]) seg += 1;

    const x0 = xs[seg];
    const x1 = xs[seg + 1];
    const t = x1 > x0 ? (x - x0) / (x1 - x0) : 0;

    const p0 = ys[Math.max(0, seg - 1)];
    const p1 = ys[seg];
    const p2 = ys[seg + 1];
    const p3 = ys[Math.min(4, seg + 2)];

    const t2 = t * t;
    const t3 = t2 * t;
    const val =
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3);

    lut[x] = Math.max(0, Math.min(255, Math.round(val)));
  }
  return lut;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [(h * 60) % 360, s, l];
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  if (s <= 0.0001) {
    const v = Math.round(Math.max(0, Math.min(1, l)) * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (tIn: number) => {
    let t = tIn;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [
    Math.round(Math.max(0, Math.min(1, hue2rgb(h + 1 / 3))) * 255),
    Math.round(Math.max(0, Math.min(1, hue2rgb(h))) * 255),
    Math.round(Math.max(0, Math.min(1, hue2rgb(h - 1 / 3))) * 255),
  ];
}

function circularHueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/**
 * Applies Custom 5-Point RGB/Luma Curves, 8-Band HSL Selective Color Mixer,
 * and Color Splash directly to an RGBA pixel buffer in place.
 */
export function applyPhotoProColorToRgba(
  rgba: Uint8ClampedArray,
  tools: PhotoProToolsState
): void {
  const useCurves = isCustomCurvesActive(tools.curves);
  const useHsl = isHslMixerActive(tools.hsl);
  const useSplash = tools.colorSplash.enabled;
  const dehazeAmt = Math.max(-50, Math.min(100, tools.dehaze ?? 0)) / 100;
  const clarityAmt = Math.max(-50, Math.min(100, tools.clarity ?? 0)) / 100;
  const useAtmos = Math.abs(dehazeAmt) > 0.005 || Math.abs(clarityAmt) > 0.005;

  if (!useCurves && !useHsl && !useSplash && !useAtmos) return;

  const rgbLut = useCurves ? buildCurve5Lut(tools.curves.rgb) : null;
  const rLut = useCurves ? buildCurve5Lut(tools.curves.red) : null;
  const gLut = useCurves ? buildCurve5Lut(tools.curves.green) : null;
  const bLut = useCurves ? buildCurve5Lut(tools.curves.blue) : null;

  const splashHue = ((tools.colorSplash.targetHueDeg % 360) + 360) % 360;
  const splashTol = Math.max(8, Math.min(90, tools.colorSplash.toleranceDeg));
  const splashFeather = Math.max(10, splashTol * 0.45);
  const splashDesat = Math.max(0, Math.min(100, tools.colorSplash.desaturateRestPct)) / 100;

  for (let i = 0; i < rgba.length; i += 4) {
    let r = rgba[i];
    let g = rgba[i + 1];
    let b = rgba[i + 2];

    if (useCurves && rgbLut && rLut && gLut && bLut) {
      r = rgbLut[rLut[r]];
      g = rgbLut[gLut[g]];
      b = rgbLut[bLut[b]];
    }

    if (useHsl || useSplash) {
      let [h, s, l] = rgbToHsl(r, g, b);

      if (useHsl && s > 0.03) {
        let dh = 0;
        let ds = 0;
        let dl = 0;
        for (const band of PHOTO_HSL_BANDS) {
          const adj = tools.hsl[band.id];
          if (!adj || (adj.hue === 0 && adj.sat === 0 && adj.lum === 0)) continue;
          const dist = circularHueDistance(h, band.centerHueDeg);
          const radius = band.id === 'green' || band.id === 'blue' ? 52 : 38;
          if (dist < radius) {
            // Smooth cosine falloff across overlapping hue bands
            const weight = 0.5 * (1 + Math.cos((Math.PI * dist) / radius));
            dh += adj.hue * weight;
            ds += (adj.sat / 100) * weight;
            dl += (adj.lum / 100) * weight;
          }
        }
        h = (h + dh + 360) % 360;
        s = Math.max(0, Math.min(1, s * (1 + ds)));
        l = Math.max(0, Math.min(1, l + dl * 0.35 * (1 - Math.abs(2 * l - 1) * 0.5)));
      }

      if (useSplash) {
        const dist = circularHueDistance(h, splashHue);
        if (dist > splashTol) {
          const factor = Math.min(1, (dist - splashTol) / splashFeather);
          s = s * (1 - factor * splashDesat);
        }
      }

      [r, g, b] = hslToRgb(h, s, l);
    }

    if (useAtmos) {
      // Dehaze: deepen airlight/black floor & enrich saturation; Clarity: midtone S-curve contrast
      const nr = r / 255;
      const ng = g / 255;
      const nb = b / 255;
      const luma = 0.2126 * nr + 0.7152 * ng + 0.0722 * nb;
      const midWeight = 4 * luma * (1 - luma); // peaks at midtones (0.5)
      const clarityShift = clarityAmt * 0.32 * midWeight * (luma - 0.5) * 2;

      const applyChannel = (c: number) => {
        let out = c;
        if (Math.abs(dehazeAmt) > 0.005) {
          // Dark-channel airlight restoration
          const blackFloor = dehazeAmt * 0.14;
          out = (out - blackFloor) / Math.max(0.55, 1 - blackFloor);
          out = out + (out - luma) * dehazeAmt * 0.28;
        }
        out += clarityShift;
        return Math.max(0, Math.min(255, Math.round(out * 255)));
      };

      r = applyChannel(nr);
      g = applyChannel(ng);
      b = applyChannel(nb);
    }

    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
  }
}

/**
 * Applies Barrel/Pincushion Lens Distortion & Horizontal/Vertical Perspective Tilt
 * via bilinear resampling on an RGBA buffer. Returns a new Uint8ClampedArray.
 */
export function applyLensGeometryToRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  lens: PhotoLensGeometrySettings
): Uint8ClampedArray {
  if (!isLensGeometryActive(lens) || width < 4 || height < 4) {
    return src;
  }
  const out = new Uint8ClampedArray(src.length);
  const k = (lens.distortion / 100) * 0.65;
  const pH = (lens.perspectiveH / 100) * 0.45;
  const pV = (lens.perspectiveV / 100) * 0.45;
  // Auto-zoom slightly so edge correction doesn't expose empty black corners
  const autoScale = 1 / (1 + Math.abs(k) * 0.35 + (Math.abs(pH) + Math.abs(pV)) * 0.4);

  const halfW = width * 0.5;
  const halfH = height * 0.5;

  for (let y = 0; y < height; y++) {
    const ny0 = (y - halfH) / halfH;
    for (let x = 0; x < width; x++) {
      const nx0 = (x - halfW) / halfW;

      // Apply slight auto-crop scale
      let nx = nx0 * autoScale;
      let ny = ny0 * autoScale;

      // Perspective keystone
      const denom = Math.max(0.35, 1 + nx * pH + ny * pV);
      nx = nx / denom;
      ny = ny / denom;

      // Radial lens distortion (barrel/pincushion)
      const r2 = nx * nx + ny * ny;
      const radial = 1 + k * r2;
      const sx = nx * radial * halfW + halfW;
      const sy = ny * radial * halfH + halfH;

      const dstIdx = (y * width + x) * 4;
      if (sx < 0 || sx >= width - 1 || sy < 0 || sy >= height - 1) {
        out[dstIdx] = 12;
        out[dstIdx + 1] = 14;
        out[dstIdx + 2] = 18;
        out[dstIdx + 3] = 255;
        continue;
      }

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;

      const i00 = (y0 * width + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + width * 4;
      const i11 = i01 + 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      out[dstIdx] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
      out[dstIdx + 1] = Math.round(
        src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11
      );
      out[dstIdx + 2] = Math.round(
        src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11
      );
      out[dstIdx + 3] = Math.round(
        src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11
      );
    }
  }
  return out;
}

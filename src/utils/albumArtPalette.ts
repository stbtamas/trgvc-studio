import { Vibrant } from 'node-vibrant/browser';
import { PALETTE_PRESETS } from '../constants/presets';
import type { PalettePreset, VisualizerConfig } from '../types';

export const ALBUM_ART_PALETTE_ID = 'album-art-sync';

export interface SwatchLike {
  hex: string;
  population?: number;
}

export interface VibrantPaletteLike {
  Vibrant?: SwatchLike | null;
  DarkVibrant?: SwatchLike | null;
  LightVibrant?: SwatchLike | null;
  Muted?: SwatchLike | null;
  DarkMuted?: SwatchLike | null;
  LightMuted?: SwatchLike | null;
}

const HEX_COLOR_RE = /^#([0-9a-f]{6})$/i;

export function normalizeHex(hex: string): string | null {
  const trimmed = hex.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return null;
  return trimmed.toUpperCase();
}

export function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, '');
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : cleaned;
  const parsed = Number.parseInt(full, 16);
  if (!Number.isFinite(parsed)) return [0, 0, 0];
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return [0, 0, l];
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  h /= 6;
  return [h * 360, s, l];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360 / 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));

  if (sat === 0) {
    const val = Math.round(lig * 255);
    return [val, val, val];
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };

  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  return [
    Math.round(hue2rgb(p, q, hue + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hue) * 255),
    Math.round(hue2rgb(p, q, hue - 1 / 3) * 255),
  ];
}

export function hueDistanceDegrees(h1: number, h2: number): number {
  const diff = Math.abs(((h1 - h2) % 360 + 360) % 360);
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Ensures accent colors extracted from dark or moody covers still have strong
 * luminosity against the studio dark canvas background.
 */
export function ensureAccentReadabilityOnDark(hex: string, minLightness = 0.54): string {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const nextL = Math.max(minLightness, Math.min(0.8, l));
  const nextS = s > 0.08 ? Math.max(s, 0.55) : s;
  const [nr, ng, nb] = hslToRgb(h, nextS, nextL);
  return rgbToHex(nr, ng, nb);
}

/**
 * Derives a deep obsidian background and slightly lifted surface color tinted
 * with the dominant hue of an extracted swatch.
 */
export function deriveDarkBackdropPair(hex: string): { background: string; surface: string } {
  const [r, g, b] = hexToRgb(hex);
  const [h, s] = rgbToHsl(r, g, b);
  const bgSat = Math.min(0.45, s * 0.65);
  const [br, bg, bb] = hslToRgb(h, bgSat, 0.055);
  const [sr, sg, sb] = hslToRgb(h, bgSat, 0.11);
  return {
    background: rgbToHex(br, bg, bb),
    surface: rgbToHex(sr, sg, sb),
  };
}

function deriveDistinctSecondary(primaryHex: string): string {
  const [r, g, b] = hexToRgb(primaryHex);
  const [h, s, l] = rgbToHsl(r, g, b);
  if (s < 0.12) {
    // Grayscale/monochrome album art: produce a crisp contrasting silver-cyan highlight
    const nextL = l > 0.72 ? l - 0.24 : Math.min(0.88, l + 0.18);
    const [nr, ng, nb] = hslToRgb(h, s, nextL);
    return rgbToHex(nr, ng, nb);
  }
  const shiftedHue = (h + 48) % 360;
  const nextL = Math.max(0.58, Math.min(0.82, l + 0.08));
  const [nr, ng, nb] = hslToRgb(shiftedHue, Math.max(0.62, s), nextL);
  return rgbToHex(nr, ng, nb);
}

/**
 * Maps node-vibrant's swatch palette into a cohesive, high-contrast studio
 * PalettePreset ready for real-time Canvas + HEVC video rendering.
 */
export function buildPaletteFromVibrantSwatches(
  swatches: VibrantPaletteLike | null | undefined,
  label = 'Album Art Sync'
): PalettePreset {
  const fallback = PALETTE_PRESETS[0];
  if (!swatches) {
    return {
      ...fallback,
      id: ALBUM_ART_PALETTE_ID,
      name: label,
    };
  }

  const orderedForPrimary = [
    swatches.Vibrant,
    swatches.LightVibrant,
    swatches.DarkVibrant,
    swatches.Muted,
    swatches.LightMuted,
    swatches.DarkMuted,
  ].filter((sw): sw is SwatchLike => Boolean(sw && normalizeHex(sw.hex)));

  if (orderedForPrimary.length === 0) {
    return {
      ...fallback,
      id: ALBUM_ART_PALETTE_ID,
      name: label,
    };
  }

  const primaryRaw = normalizeHex(orderedForPrimary[0].hex) ?? fallback.primary;
  const primary = ensureAccentReadabilityOnDark(primaryRaw, 0.56);
  const [pr, pg, pb] = hexToRgb(primary);
  const [primaryHue, primarySat] = rgbToHsl(pr, pg, pb);

  // Pick a distinct secondary accent swatch prioritizing hue separation and chroma
  const candidatesForSecondary = [
    swatches.LightVibrant,
    swatches.Muted,
    swatches.DarkVibrant,
    swatches.Vibrant,
    swatches.LightMuted,
  ].filter((sw): sw is SwatchLike => Boolean(sw && normalizeHex(sw.hex)));

  let bestSecondaryHex: string | null = null;
  let bestScore = -1;

  for (const sw of candidatesForSecondary) {
    const hex = normalizeHex(sw.hex);
    if (!hex || hex === primaryRaw) continue;
    const [r, g, b] = hexToRgb(hex);
    const [h, s] = rgbToHsl(r, g, b);
    const hueDist = hueDistanceDegrees(primaryHue, h);
    if (hueDist < 16 && primarySat > 0.2) continue;
    const score = hueDist * 0.8 + s * 60 + Math.min(25, Math.log10((sw.population ?? 1) + 1) * 5);
    if (score > bestScore) {
      bestScore = score;
      bestSecondaryHex = hex;
    }
  }

  const secondary = bestSecondaryHex
    ? ensureAccentReadabilityOnDark(bestSecondaryHex, 0.58)
    : deriveDistinctSecondary(primary);

  const backdropSeed =
    normalizeHex(
      swatches.DarkMuted?.hex ??
        swatches.DarkVibrant?.hex ??
        swatches.Muted?.hex ??
        orderedForPrimary[0].hex
    ) ?? fallback.background;

  const { background, surface } = deriveDarkBackdropPair(backdropSeed);

  return {
    id: ALBUM_ART_PALETTE_ID,
    name: label,
    background,
    surface,
    primary,
    secondary,
    text: '#F5F5F8',
  };
}

export function isValidPalettePreset(raw: unknown): raw is PalettePreset {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<PalettePreset>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.name === 'string' &&
    typeof candidate.background === 'string' &&
    Boolean(normalizeHex(candidate.background)) &&
    typeof candidate.surface === 'string' &&
    Boolean(normalizeHex(candidate.surface)) &&
    typeof candidate.primary === 'string' &&
    Boolean(normalizeHex(candidate.primary)) &&
    typeof candidate.secondary === 'string' &&
    Boolean(normalizeHex(candidate.secondary)) &&
    typeof candidate.text === 'string' &&
    Boolean(normalizeHex(candidate.text))
  );
}

/**
 * Resolves the active palette used across live stage rendering, lyrics glow,
 * fast render preview, and full H.265 export.
 */
export function resolveActivePalette(
  config: Pick<VisualizerConfig, 'paletteId' | 'syncWithAlbumArt' | 'customPalette'>
): PalettePreset {
  if (config.syncWithAlbumArt && config.customPalette && isValidPalettePreset(config.customPalette)) {
    return config.customPalette;
  }
  return PALETTE_PRESETS.find((p) => p.id === config.paletteId) ?? PALETTE_PRESETS[0];
}

export interface StudioPaletteCssVars {
  '--studio-palette-bg': string;
  '--studio-palette-surface': string;
  '--studio-palette-well': string;
  '--studio-palette-primary': string;
  '--studio-palette-secondary': string;
}

/**
 * Computes CSS custom properties that smoothly tint the studio workspace
 * background and stage well from the active preset or imported album art
 * while preserving readable dark/light contrast.
 */
export function computeStudioPaletteCssVars(
  palette: PalettePreset | null | undefined,
  theme: 'dark' | 'light' = 'dark'
): StudioPaletteCssVars {
  const fallback = PALETTE_PRESETS[0];
  const validBg = (palette && normalizeHex(palette.background)) || fallback.background;
  const validSurface = (palette && normalizeHex(palette.surface)) || fallback.surface;
  const validPrimary = (palette && normalizeHex(palette.primary)) || fallback.primary;
  const validSecondary = (palette && normalizeHex(palette.secondary)) || fallback.secondary;

  const [pr, pg, pb] = hexToRgb(validPrimary);
  const [primaryHue, primarySat] = rgbToHsl(pr, pg, pb);

  if (theme === 'light') {
    const tintSat = Math.min(0.24, primarySat * 0.28);
    const [br, bg, bb] = hslToRgb(primaryHue, tintSat, 0.96);
    const [sr, sg, sb] = hslToRgb(primaryHue, Math.min(0.18, tintSat * 0.8), 0.985);
    const [wr, wg, wb] = hslToRgb(primaryHue, Math.min(0.3, primarySat * 0.34), 0.915);
    return {
      '--studio-palette-bg': rgbToHex(br, bg, bb),
      '--studio-palette-surface': rgbToHex(sr, sg, sb),
      '--studio-palette-well': rgbToHex(wr, wg, wb),
      '--studio-palette-primary': validPrimary,
      '--studio-palette-secondary': validSecondary,
    };
  }

  const [br, bg, bb] = hexToRgb(validBg);
  const [bgHue, bgSat, bgLig] = rgbToHsl(br, bg, bb);
  const effectiveHue = bgSat > 0.06 ? bgHue : primaryHue;
  const wellSat = Math.min(0.42, Math.max(bgSat, primarySat * 0.32));
  const wellLig = Math.max(0.025, Math.min(0.055, bgLig * 0.78));
  const [wr, wg, wb] = hslToRgb(effectiveHue, wellSat, wellLig);

  return {
    '--studio-palette-bg': validBg,
    '--studio-palette-surface': validSurface,
    '--studio-palette-well': rgbToHex(wr, wg, wb),
    '--studio-palette-primary': validPrimary,
    '--studio-palette-secondary': validSecondary,
  };
}

/**
 * Uses node-vibrant (MMCQ color quantization) to extract a studio-ready
 * PalettePreset from an uploaded album art / background image.
 */
export async function extractPaletteFromImage(
  image: HTMLImageElement | string
): Promise<PalettePreset> {
  try {
    const palette = await Vibrant.from(image).getPalette();
    return buildPaletteFromVibrantSwatches(palette);
  } catch {
    return buildPaletteFromVibrantSwatches(null);
  }
}

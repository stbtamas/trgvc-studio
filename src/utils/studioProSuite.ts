import { PALETTE_PRESETS } from '../constants/presets';
import type {
  AspectRatioId,
  CinemaLetterboxMode,
  CinemaMirrorMode,
  ExportFps,
  ExportResolutionId,
  GpuPerformanceProfile,
  LyricCue,
  LyricPositionId,
  PalettePreset,
  TemplateTransitionType,
  TimelineMarker,
  VisualizerConfig,
  WaveformStyleId,
} from '../types';
import { sortLyricCues } from './lyrics';
import { normalizeCinemaFx } from './studioCinemaFx';

// ============================================================================
// A. ADVANCED COLOR SCIENCE, LUT GRADING & PALETTE STUDIO
// ============================================================================

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function parseHexToRgb(hex: string): RgbColor {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  return { r: 16, g: 185, b: 129 };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number) =>
    Math.round(clamp(n, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
        break;
      case gn:
        h = ((bn - rn) / d + 2) / 6;
        break;
      default:
        h = ((rn - gn) / d + 4) / 6;
        break;
    }
  }
  return {
    h: Math.round(h * 360) % 360,
    s: Math.round(s * 1000) / 10,
    l: Math.round(l * 1000) / 10,
  };
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  if (sn === 0) {
    const gray = Math.round(ln * 255);
    return { r: gray, g: gray, b: gray };
  }
  const hue2rgb = (p: number, q: number, tInput: number) => {
    let t = tInput;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

export function mixHexColors(hexA: string, hexB: string, ratio: number): string {
  const t = clamp(ratio, 0, 1);
  const a = parseHexToRgb(hexA);
  const b = parseHexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

export function shiftHexHue(hex: string, deltaDeg: number): string {
  const hsl = rgbToHsl(parseHexToRgb(hex));
  return rgbToHex(hslToRgb({ ...hsl, h: (hsl.h + deltaDeg + 3600) % 360 }));
}

export function shiftPaletteHue(palette: PalettePreset, deltaDeg: number): PalettePreset {
  return {
    ...palette,
    id: `custom-hue-${Math.round(deltaDeg)}`,
    name: `${palette.name} (${deltaDeg >= 0 ? '+' : ''}${Math.round(deltaDeg)}°)`,
    background: shiftHexHue(palette.background, deltaDeg),
    surface: shiftHexHue(palette.surface, deltaDeg),
    primary: shiftHexHue(palette.primary, deltaDeg),
    secondary: shiftHexHue(palette.secondary, deltaDeg),
  };
}

export function adjustPaletteSaturation(palette: PalettePreset, factor: number): PalettePreset {
  const scale = clamp(factor, 0, 2);
  const adjustHex = (hex: string, keepDark = false) => {
    const hsl = rgbToHsl(parseHexToRgb(hex));
    return rgbToHex(
      hslToRgb({
        ...hsl,
        s: clamp(hsl.s * scale, 0, keepDark ? 65 : 100),
      })
    );
  };
  return {
    ...palette,
    id: `custom-sat-${Math.round(scale * 100)}`,
    name: `${palette.name} (Sat ${Math.round(scale * 100)}%)`,
    background: adjustHex(palette.background, true),
    surface: adjustHex(palette.surface, true),
    primary: adjustHex(palette.primary),
    secondary: adjustHex(palette.secondary),
  };
}

export function adjustPaletteBrightness(palette: PalettePreset, deltaL: number): PalettePreset {
  const shift = clamp(deltaL, -35, 35);
  const adjustHex = (hex: string, minL: number, maxL: number) => {
    const hsl = rgbToHsl(parseHexToRgb(hex));
    return rgbToHex(hslToRgb({ ...hsl, l: clamp(hsl.l + shift, minL, maxL) }));
  };
  const nextBg = adjustHex(palette.background, 3, 28);
  return {
    ...palette,
    id: `custom-lum-${Math.round(shift)}`,
    name: `${palette.name} (${shift >= 0 ? '+' : ''}${Math.round(shift)}L)`,
    background: nextBg,
    surface: adjustHex(palette.surface, 7, 36),
    primary: adjustHex(palette.primary, 32, 78),
    secondary: adjustHex(palette.secondary, 35, 82),
    text: ensureAccessibleTextColor(nextBg),
  };
}

export function computeRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function computeContrastRatio(hexA: string, hexB: string): number {
  const l1 = computeRelativeLuminance(hexA);
  const l2 = computeRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function ensureAccessibleTextColor(backgroundHex: string): string {
  const whiteContrast = computeContrastRatio(backgroundHex, '#f8fafc');
  const darkContrast = computeContrastRatio(backgroundHex, '#09090b');
  return whiteContrast >= darkContrast ? '#f8fafc' : '#09090b';
}

export function buildMonochromePalette(accentHex: string, name = 'Studio Monochrome'): PalettePreset {
  const hsl = rgbToHsl(parseHexToRgb(accentHex));
  const bg = rgbToHex(hslToRgb({ h: hsl.h, s: clamp(hsl.s * 0.28, 6, 26), l: 6 }));
  const surface = rgbToHex(hslToRgb({ h: hsl.h, s: clamp(hsl.s * 0.3, 8, 28), l: 12 }));
  const primary = rgbToHex(hslToRgb({ h: hsl.h, s: clamp(hsl.s, 45, 92), l: 58 }));
  const secondary = rgbToHex(hslToRgb({ h: hsl.h, s: clamp(hsl.s * 0.75, 30, 80), l: 76 }));
  return {
    id: `mono-${accentHex.replace('#', '')}`,
    name,
    background: bg,
    surface,
    primary,
    secondary,
    text: ensureAccessibleTextColor(bg),
  };
}

export function buildTriadicCinemaPalette(seedHex: string, name = 'Triadic Cinema'): PalettePreset {
  const hsl = rgbToHsl(parseHexToRgb(seedHex));
  const bg = rgbToHex(hslToRgb({ h: (hsl.h + 210) % 360, s: 26, l: 7 }));
  const surface = rgbToHex(hslToRgb({ h: (hsl.h + 210) % 360, s: 28, l: 13 }));
  const primary = rgbToHex(hslToRgb({ h: hsl.h, s: clamp(hsl.s, 60, 92), l: 58 }));
  const secondary = rgbToHex(hslToRgb({ h: (hsl.h + 120) % 360, s: clamp(hsl.s * 0.9, 55, 88), l: 64 }));
  return {
    id: `triadic-${seedHex.replace('#', '')}`,
    name,
    background: bg,
    surface,
    primary,
    secondary,
    text: ensureAccessibleTextColor(bg),
  };
}

export type ColorblindSafeMode = 'deuteranopia' | 'protanopia' | 'tritanopia';

export function buildColorblindSafePalette(mode: ColorblindSafeMode): PalettePreset {
  switch (mode) {
    case 'deuteranopia':
      return {
        id: 'cb-safe-deuteranopia',
        name: 'Safe Deuteranopia (Blue/Amber)',
        background: '#080c16',
        surface: '#111a2e',
        primary: '#38bdf8',
        secondary: '#f59e0b',
        text: '#f8fafc',
      };
    case 'protanopia':
      return {
        id: 'cb-safe-protanopia',
        name: 'Safe Protanopia (Cobalt/Gold)',
        background: '#090d18',
        surface: '#131d33',
        primary: '#60a5fa',
        secondary: '#facc15',
        text: '#f8fafc',
      };
    case 'tritanopia':
      return {
        id: 'cb-safe-tritanopia',
        name: 'Safe Tritanopia (Coral/Teal)',
        background: '#0d090c',
        surface: '#1b1218',
        primary: '#fb7185',
        secondary: '#2dd4bf',
        text: '#f8fafc',
      };
  }
}

export function computeColorTemperatureK(hex: string): number {
  const { r, b } = parseHexToRgb(hex);
  const diff = (b - r) / 255; // -1 (warm red) .. +1 (cool blue)
  return Math.round(clamp(5500 + diff * 3500, 2200, 9500));
}

export function warmOrCoolPalette(palette: PalettePreset, warmth: number): PalettePreset {
  const w = clamp(warmth, -1, 1);
  const tint = w >= 0 ? '#ff9944' : '#38bdf8';
  const amount = Math.abs(w) * 0.24;
  return {
    ...palette,
    id: `custom-temp-${w >= 0 ? 'warm' : 'cool'}-${Math.round(Math.abs(w) * 100)}`,
    name: `${palette.name} (${w >= 0 ? 'Warm' : 'Cool'})`,
    background: mixHexColors(palette.background, tint, amount * 0.45),
    surface: mixHexColors(palette.surface, tint, amount * 0.55),
    primary: mixHexColors(palette.primary, tint, amount),
    secondary: mixHexColors(palette.secondary, tint, amount * 0.85),
  };
}

export function exportPaletteAsCssVariables(palette: PalettePreset): string {
  return [
    `:root {`,
    `  --vexora-palette-id: "${palette.id}";`,
    `  --vexora-bg: ${palette.background};`,
    `  --vexora-surface: ${palette.surface};`,
    `  --vexora-primary: ${palette.primary};`,
    `  --vexora-secondary: ${palette.secondary};`,
    `  --vexora-text: ${palette.text};`,
    `}`,
  ].join('\n');
}

export function exportPaletteAsJson(palette: PalettePreset): string {
  return JSON.stringify(palette, null, 2);
}

export function parsePaletteFromJson(raw: string): PalettePreset | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PalettePreset>;
    const hexRe = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
    if (
      typeof parsed.background === 'string' &&
      hexRe.test(parsed.background) &&
      typeof parsed.primary === 'string' &&
      hexRe.test(parsed.primary) &&
      typeof parsed.secondary === 'string' &&
      hexRe.test(parsed.secondary)
    ) {
      const surface =
        typeof parsed.surface === 'string' && hexRe.test(parsed.surface)
          ? parsed.surface
          : mixHexColors(parsed.background, '#ffffff', 0.08);
      const text =
        typeof parsed.text === 'string' && hexRe.test(parsed.text)
          ? parsed.text
          : ensureAccessibleTextColor(parsed.background);
      return {
        id: typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id.trim() : `imported-${Date.now()}`,
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Imported Palette',
        background: parsed.background,
        surface,
        primary: parsed.primary,
        secondary: parsed.secondary,
        text,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export interface ColorGradeLutPreset {
  id: string;
  name: string;
  description: string;
  palette: PalettePreset;
  hueShiftDeg: number;
  saturationPct: number;
  vignette: number;
  filmGrain: number;
  letterbox: CinemaLetterboxMode;
}

export const COLOR_GRADE_LUTS: readonly ColorGradeLutPreset[] = [
  {
    id: 'lut-teal-orange',
    name: 'Teal & Orange Blockbuster',
    description: 'Deep cyan shadows paired with tungsten amber highlights.',
    palette: {
      id: 'lut-teal-orange',
      name: 'Teal & Orange',
      background: '#051015',
      surface: '#0c202a',
      primary: '#fb923c',
      secondary: '#14b8a6',
      text: '#f8fafc',
    },
    hueShiftDeg: 0,
    saturationPct: 112,
    vignette: 0.42,
    filmGrain: 0.14,
    letterbox: '2.35:1',
  },
  {
    id: 'lut-kodak-portra',
    name: 'Kodak Portra 400',
    description: 'Warm analog highlight roll-off with muted pastel midtones.',
    palette: {
      id: 'lut-kodak-portra',
      name: 'Portra 400',
      background: '#13100e',
      surface: '#221c18',
      primary: '#e8a87c',
      secondary: '#8ecae6',
      text: '#fdf8f3',
    },
    hueShiftDeg: 4,
    saturationPct: 92,
    vignette: 0.28,
    filmGrain: 0.24,
    letterbox: '1.85:1',
  },
  {
    id: 'lut-fuji-velvia',
    name: 'Fuji Velvia Chrome',
    description: 'Rich slide-film emerald and magenta saturation with deep blacks.',
    palette: {
      id: 'lut-fuji-velvia',
      name: 'Velvia Chrome',
      background: '#070a0d',
      surface: '#111920',
      primary: '#10b981',
      secondary: '#f43f5e',
      text: '#f8fafc',
    },
    hueShiftDeg: -4,
    saturationPct: 124,
    vignette: 0.34,
    filmGrain: 0.1,
    letterbox: 'off',
  },
  {
    id: 'lut-bleach-bypass',
    name: 'Bleach Bypass Silver',
    description: 'High-contrast desaturated silver gelatin cinema grade.',
    palette: {
      id: 'lut-bleach-bypass',
      name: 'Bleach Bypass',
      background: '#090a0b',
      surface: '#16181c',
      primary: '#cbd5e1',
      secondary: '#64748b',
      text: '#f8fafc',
    },
    hueShiftDeg: 0,
    saturationPct: 58,
    vignette: 0.56,
    filmGrain: 0.28,
    letterbox: '2.35:1',
  },
  {
    id: 'lut-tokyo-neon',
    name: 'Tokyo Rain 800T',
    description: 'Tungsten-balanced midnight blue with electric cyan & crimson accents.',
    palette: {
      id: 'lut-tokyo-neon',
      name: 'Tokyo 800T',
      background: '#060814',
      surface: '#10152b',
      primary: '#22d3ee',
      secondary: '#fb7185',
      text: '#f1f5f9',
    },
    hueShiftDeg: -6,
    saturationPct: 118,
    vignette: 0.45,
    filmGrain: 0.18,
    letterbox: '2.35:1',
  },
  {
    id: 'lut-golden-hour',
    name: 'Golden Hour 35mm',
    description: 'Sun-drenched honey gold and copper highlights for warm ballads.',
    palette: {
      id: 'lut-golden-hour',
      name: 'Golden Hour',
      background: '#140c06',
      surface: '#26170b',
      primary: '#f59e0b',
      secondary: '#fde047',
      text: '#fffbeb',
    },
    hueShiftDeg: 6,
    saturationPct: 108,
    vignette: 0.36,
    filmGrain: 0.16,
    letterbox: '1.85:1',
  },
  {
    id: 'lut-arctic-clean',
    name: 'Arctic Mastering Clean',
    description: 'Crisp glacier blue & alabaster clarity with zero film grain.',
    palette: {
      id: 'lut-arctic-clean',
      name: 'Arctic Clean',
      background: '#060c14',
      surface: '#0e1b2c',
      primary: '#7dd3fc',
      secondary: '#e0f2fe',
      text: '#f8fafc',
    },
    hueShiftDeg: 0,
    saturationPct: 96,
    vignette: 0.12,
    filmGrain: 0,
    letterbox: 'off',
  },
  {
    id: 'lut-noir-crimson',
    name: 'Noir Crimson',
    description: 'Inky obsidian stage punctuated by stark blood-ruby transients.',
    palette: {
      id: 'lut-noir-crimson',
      name: 'Noir Crimson',
      background: '#070506',
      surface: '#160d10',
      primary: '#ef4444',
      secondary: '#e5e7eb',
      text: '#fafafa',
    },
    hueShiftDeg: 0,
    saturationPct: 104,
    vignette: 0.6,
    filmGrain: 0.22,
    letterbox: '2.35:1',
  },
] as const;

export function applyColorGradeLut(
  config: VisualizerConfig,
  lutId: string
): Partial<VisualizerConfig> | null {
  const lut = COLOR_GRADE_LUTS.find((l) => l.id === lutId);
  if (!lut) return null;
  const fx = normalizeCinemaFx(config.cinemaFx);
  return {
    syncWithAlbumArt: false,
    customPalette: { ...lut.palette },
    cinemaFx: {
      ...fx,
      hueShiftDeg: lut.hueShiftDeg,
      saturationPct: lut.saturationPct,
      vignette: lut.vignette,
      filmGrain: lut.filmGrain,
      letterbox: lut.letterbox,
    },
  };
}

// ============================================================================
// B. LYRICS & BROADCAST SUBTITLE PRO SUITE
// ============================================================================

export interface FindReplaceOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
}

export function findAndReplaceInCues(
  cues: readonly LyricCue[],
  search: string,
  replace: string,
  options?: FindReplaceOptions
): { cues: LyricCue[]; replacements: number } {
  if (!search) {
    return { cues: cues.map((c) => ({ ...c })), replacements: 0 };
  }
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = options?.wholeWord ? `\\b${escaped}\\b` : escaped;
  const flags = options?.caseSensitive ? 'g' : 'gi';
  const regex = new RegExp(pattern, flags);
  let replacements = 0;

  const updated = cues.map((cue) => {
    const matches = cue.text.match(regex);
    if (!matches || matches.length === 0) return { ...cue };
    replacements += matches.length;
    return {
      ...cue,
      text: cue.text.replace(regex, replace),
    };
  });

  return { cues: updated, replacements };
}

const DEFAULT_EXPLICIT_WORDS = [
  'fuck',
  'fucking',
  'fucked',
  'motherfucker',
  'shit',
  'shitty',
  'bullshit',
  'bitch',
  'bitches',
  'asshole',
  'bastard',
  'damn',
  'hell',
  'crap',
  'dick',
  'pussy',
  'slut',
  'whore',
];

export function censorExplicitLyrics(
  cues: readonly LyricCue[],
  customWords?: readonly string[]
): { cues: LyricCue[]; censoredCount: number } {
  const dictionary = (customWords && customWords.length > 0 ? customWords : DEFAULT_EXPLICIT_WORDS)
    .map((w) => w.trim())
    .filter(Boolean);
  if (dictionary.length === 0) {
    return { cues: cues.map((c) => ({ ...c })), censoredCount: 0 };
  }
  const pattern = new RegExp(
    `\\b(${dictionary.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`,
    'gi'
  );
  let censoredCount = 0;
  const updated = cues.map((cue) => {
    const nextText = cue.text.replace(pattern, (match) => {
      censoredCount += 1;
      if (match.length <= 2) return '*'.repeat(match.length);
      return `${match[0]}${'*'.repeat(match.length - 2)}${match[match.length - 1]}`;
    });
    return { ...cue, text: nextText };
  });
  return { cues: updated, censoredCount };
}

export function stripPunctuationFromCues(cues: readonly LyricCue[]): LyricCue[] {
  return cues.map((cue) => ({
    ...cue,
    text: cue.text
      .replace(/[.,!?;:"()[\]{}—–-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  }));
}

export function addLineBreaksEveryNWords(cues: readonly LyricCue[], wordsPerLine: number): LyricCue[] {
  const n = Math.max(2, Math.min(12, Math.round(wordsPerLine)));
  return cues.map((cue) => {
    const words = cue.text.trim().split(/\s+/).filter(Boolean);
    if (words.length <= n) return { ...cue };
    const lines: string[] = [];
    for (let i = 0; i < words.length; i += n) {
      lines.push(words.slice(i, i + n).join(' '));
    }
    return { ...cue, text: lines.join('\n') };
  });
}

export function reverseCueOrder(cues: readonly LyricCue[]): LyricCue[] {
  if (cues.length <= 1) return cues.map((c) => ({ ...c }));
  const sorted = sortLyricCues([...cues]);
  const reversedTexts = [...sorted].reverse().map((c) => c.text);
  return sorted.map((cue, idx) => ({
    ...cue,
    text: reversedTexts[idx],
  }));
}

export function shiftSelectedCues(
  cues: readonly LyricCue[],
  selectedIds: readonly string[],
  deltaSec: number,
  maxDurationSec?: number
): LyricCue[] {
  const idSet = new Set(selectedIds);
  const updated = cues.map((cue) => {
    if (!idSet.has(cue.id)) return { ...cue };
    const dur = Math.max(0.2, cue.endTime - cue.startTime);
    const maxStart =
      typeof maxDurationSec === 'number' && maxDurationSec > 0
        ? Math.max(0, maxDurationSec - dur)
        : Number.POSITIVE_INFINITY;
    const nextStart = Number(clamp(cue.startTime + deltaSec, 0, maxStart).toFixed(2));
    const nextEnd = Number((nextStart + dur).toFixed(2));
    return { ...cue, startTime: nextStart, endTime: nextEnd };
  });
  return sortLyricCues(updated);
}

export function quantizeCuesToSubdivision(
  cues: readonly LyricCue[],
  bpm: number,
  subdivision: 1 | 2 | 4 = 2,
  beatOriginSec = 0
): LyricCue[] {
  const safeBpm = clamp(bpm, 40, 240);
  const stepSec = 60 / safeBpm / subdivision;
  if (stepSec <= 0) return cues.map((c) => ({ ...c }));
  const snap = (t: number) => {
    const steps = Math.round((t - beatOriginSec) / stepSec);
    return Number(Math.max(0, beatOriginSec + steps * stepSec).toFixed(2));
  };
  return sortLyricCues(
    cues.map((cue) => {
      const s = snap(cue.startTime);
      const rawEnd = snap(cue.endTime);
      const e = rawEnd > s + 0.15 ? rawEnd : Number((s + Math.max(0.4, stepSec)).toFixed(2));
      return { ...cue, startTime: s, endTime: e };
    })
  );
}

export function distributeCuesEvenly(
  cues: readonly LyricCue[],
  startSec: number,
  endSec: number
): LyricCue[] {
  if (cues.length === 0) return [];
  const s = Math.max(0, startSec);
  const e = Math.max(s + cues.length * 0.5, endSec);
  const slot = (e - s) / cues.length;
  return cues.map((cue, idx) => {
    const cueStart = Number((s + idx * slot).toFixed(2));
    const cueEnd = Number((s + (idx + 1) * slot - Math.min(0.08, slot * 0.05)).toFixed(2));
    return {
      ...cue,
      startTime: cueStart,
      endTime: Math.max(cueStart + 0.25, cueEnd),
    };
  });
}

export function closeTinyCueGaps(cues: readonly LyricCue[], maxGapSec = 0.35): LyricCue[] {
  const sorted = sortLyricCues([...cues]);
  return sorted.map((cue, idx) => {
    const next = sorted[idx + 1];
    if (!next) return { ...cue };
    const gap = next.startTime - cue.endTime;
    if (gap > 0 && gap <= maxGapSec) {
      return { ...cue, endTime: next.startTime };
    }
    return { ...cue };
  });
}

export function insertLeadInGap(cues: readonly LyricCue[], leadInSec: number): LyricCue[] {
  const shift = Math.max(0, leadInSec);
  if (shift === 0) return cues.map((c) => ({ ...c }));
  return cues.map((cue) => ({
    ...cue,
    startTime: Number((cue.startTime + shift).toFixed(2)),
    endTime: Number((cue.endTime + shift).toFixed(2)),
  }));
}

export function trimCuesToRange(
  cues: readonly LyricCue[],
  startSec: number,
  endSec: number
): LyricCue[] {
  const s = Math.max(0, startSec);
  const e = Math.max(s + 0.1, endSec);
  return sortLyricCues(
    cues
      .filter((cue) => cue.endTime > s && cue.startTime < e)
      .map((cue) => ({
        ...cue,
        startTime: Number(Math.max(s, cue.startTime).toFixed(2)),
        endTime: Number(Math.min(e, cue.endTime).toFixed(2)),
      }))
      .filter((cue) => cue.endTime - cue.startTime >= 0.15)
  );
}

export function cloneCueSequenceWithOffset(
  cues: readonly LyricCue[],
  offsetSec: number,
  maxDurationSec?: number
): LyricCue[] {
  const cloned = cues
    .map((cue, idx) => {
      const startTime = Number((cue.startTime + offsetSec).toFixed(2));
      const endTime = Number((cue.endTime + offsetSec).toFixed(2));
      if (typeof maxDurationSec === 'number' && maxDurationSec > 0 && startTime >= maxDurationSec) {
        return null;
      }
      const clampedEnd =
        typeof maxDurationSec === 'number' && maxDurationSec > 0
          ? Math.min(maxDurationSec, endTime)
          : endTime;
      return {
        id: `${cue.id}-copy-${idx}-${Math.round(offsetSec * 10)}`,
        startTime: Math.max(0, startTime),
        endTime: Math.max(startTime + 0.25, clampedEnd),
        text: cue.text,
      };
    })
    .filter((item): item is LyricCue => item !== null);
  return sortLyricCues([...cues.map((c) => ({ ...c })), ...cloned]);
}

export interface ChorusCandidate {
  text: string;
  occurrences: number;
  timestamps: number[];
}

export function extractChorusCandidates(cues: readonly LyricCue[]): ChorusCandidate[] {
  const map = new Map<string, { text: string; timestamps: number[] }>();
  for (const cue of cues) {
    const key = cue.text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (key.length < 8) continue;
    const existing = map.get(key);
    if (existing) {
      existing.timestamps.push(cue.startTime);
    } else {
      map.set(key, { text: cue.text.trim(), timestamps: [cue.startTime] });
    }
  }
  return Array.from(map.values())
    .filter((entry) => entry.timestamps.length >= 2)
    .map((entry) => ({
      text: entry.text,
      occurrences: entry.timestamps.length,
      timestamps: entry.timestamps,
    }))
    .sort((a, b) => b.occurrences - a.occurrences);
}

export interface SyllablePacingReport {
  totalWords: number;
  totalSyllables: number;
  averageSyllablesPerSecond: number;
  averageCharsPerSecond: number;
  fastestCueId: string | null;
  fastestCps: number;
  broadcastSafePct: number;
}

export function estimateWordSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function computeSyllablePacingReport(cues: readonly LyricCue[]): SyllablePacingReport {
  if (cues.length === 0) {
    return {
      totalWords: 0,
      totalSyllables: 0,
      averageSyllablesPerSecond: 0,
      averageCharsPerSecond: 0,
      fastestCueId: null,
      fastestCps: 0,
      broadcastSafePct: 100,
    };
  }
  let totalWords = 0;
  let totalSyllables = 0;
  let totalChars = 0;
  let totalDur = 0;
  let fastestCueId: string | null = null;
  let fastestCps = 0;
  let safeCount = 0;

  for (const cue of cues) {
    const dur = Math.max(0.25, cue.endTime - cue.startTime);
    const words = cue.text.trim().split(/\s+/).filter(Boolean);
    const syllables = words.reduce((acc, w) => acc + estimateWordSyllables(w), 0);
    const chars = cue.text.replace(/\s+/g, ' ').trim().length;
    const cps = chars / dur;
    totalWords += words.length;
    totalSyllables += syllables;
    totalChars += chars;
    totalDur += dur;
    if (cps <= 20) safeCount += 1;
    if (cps > fastestCps) {
      fastestCps = cps;
      fastestCueId = cue.id;
    }
  }

  return {
    totalWords,
    totalSyllables,
    averageSyllablesPerSecond: Number((totalSyllables / Math.max(0.1, totalDur)).toFixed(2)),
    averageCharsPerSecond: Number((totalChars / Math.max(0.1, totalDur)).toFixed(1)),
    fastestCueId,
    fastestCps: Number(fastestCps.toFixed(1)),
    broadcastSafePct: Math.round((safeCount / cues.length) * 100),
  };
}

function formatAssTimestamp(sec: number): string {
  const safe = Math.max(0, sec);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe - Math.floor(safe)) * 100);
  return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function formatAssSubtitles(
  cues: readonly LyricCue[],
  meta?: { title?: string; width?: number; height?: number; fontName?: string }
): string {
  const title = meta?.title || 'VEXORA Studio Subtitles';
  const resX = meta?.width || 1920;
  const resY = meta?.height || 1080;
  const font = meta?.fontName || 'Plus Jakarta Sans';
  const header = [
    '[Script Info]',
    `Title: ${title}`,
    'ScriptType: v4.00+',
    `PlayResX: ${resX}`,
    `PlayResY: ${resY}`,
    'WrapStyle: 0',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${font},54,&H00FFFFFF,&H0000D4FF,&H0009090B,&H80000000,-1,0,0,0,100,100,0,0,1,2.5,1.5,2,40,40,64,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = sortLyricCues([...cues]).map((cue) => {
    const cleanText = cue.text.replace(/\r?\n/g, '\\N');
    return `Dialogue: 0,${formatAssTimestamp(cue.startTime)},${formatAssTimestamp(cue.endTime)},Default,,0,0,0,,${cleanText}`;
  });

  return [...header, ...events].join('\n');
}

export function formatCsvLyrics(cues: readonly LyricCue[]): string {
  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const rows = ['index,start_sec,end_sec,duration_sec,text'];
  sortLyricCues([...cues]).forEach((cue, idx) => {
    const dur = Math.max(0, cue.endTime - cue.startTime).toFixed(2);
    rows.push(
      `${idx + 1},${cue.startTime.toFixed(2)},${cue.endTime.toFixed(2)},${dur},${escapeCsv(cue.text)}`
    );
  });
  return rows.join('\n');
}

export function formatJsonLyrics(
  cues: readonly LyricCue[],
  meta?: { trackTitle?: string; artistName?: string; bpm?: number }
): string {
  return JSON.stringify(
    {
      format: 'vexora-lyrics-v1',
      trackTitle: meta?.trackTitle ?? '',
      artistName: meta?.artistName ?? '',
      bpm: meta?.bpm ?? null,
      cues: sortLyricCues([...cues]),
    },
    null,
    2
  );
}

function parseSubtitleClock(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  const parts = normalized.split(':').map((p) => parseFloat(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return Number((parts[0] * 3600 + parts[1] * 60 + parts[2]).toFixed(2));
  }
  if (parts.length === 2) {
    return Number((parts[0] * 60 + parts[1]).toFixed(2));
  }
  return Number(Math.max(0, parts[0] || 0).toFixed(2));
}

export function parseWebVtt(raw: string): LyricCue[] {
  const blocks = raw
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT[^\n]*\n?/i, '')
    .split(/\n{2,}/);
  const cues: LyricCue[] = [];
  let idx = 1;
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;
    const timingLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingLineIdx === -1) continue;
    const [startRaw, endRawWithMeta] = lines[timingLineIdx].split('-->');
    if (!startRaw || !endRawWithMeta) continue;
    const endRaw = endRawWithMeta.trim().split(/\s+/)[0];
    const startTime = parseSubtitleClock(startRaw);
    const endTime = Math.max(startTime + 0.2, parseSubtitleClock(endRaw));
    const text = lines
      .slice(timingLineIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!text) continue;
    cues.push({ id: `vtt-${idx++}`, startTime, endTime, text });
  }
  return sortLyricCues(cues);
}

export function parseSrtSubtitles(raw: string): LyricCue[] {
  return parseWebVtt(raw);
}

export function detectLyricLanguageHeuristic(cues: readonly LyricCue[]): string {
  const sample = cues.map((c) => c.text).join(' ').toLowerCase();
  if (!sample.trim()) return 'Unknown';
  if (/[\u3040-\u30ff\u4e00-\u9faf]/.test(sample)) return 'Japanese / CJK';
  if (/[\uac00-\ud7af]/.test(sample)) return 'Korean';
  if (/[\u0400-\u04ff]/.test(sample)) return 'Cyrillic';
  if (/\b(que|para|como|pero|todo|noche|corazón|amor)\b/.test(sample)) return 'Spanish';
  if (/\b(dans|avec|pour|mais|nuit|coeur|toujours)\b/.test(sample)) return 'French';
  if (/\b(und|nicht|ich|dich|nacht|liebe|immer)\b/.test(sample)) return 'German';
  return 'English';
}

// ============================================================================
// C. STAGE FRAMING, CAMERA CHOREOGRAPHY, GEOMETRY & FX MACROS
// ============================================================================

export interface SocialPlatformPreset {
  id: string;
  name: string;
  platform: string;
  aspectRatio: AspectRatioId;
  exportResolution: ExportResolutionId;
  exportFps: ExportFps;
  letterbox: CinemaLetterboxMode;
  lyricPosition: LyricPositionId;
  recommendedDurationSec: number | null;
  summary: string;
}

export const SOCIAL_PLATFORM_PRESETS: readonly SocialPlatformPreset[] = [
  {
    id: 'youtube-4k-master',
    name: 'YouTube 4K Master',
    platform: 'YouTube',
    aspectRatio: '16:9',
    exportResolution: '4k',
    exportFps: 60,
    letterbox: 'off',
    lyricPosition: 'bottom',
    recommendedDurationSec: null,
    summary: '3840×2160 · 60fps · Full Widescreen',
  },
  {
    id: 'youtube-shorts',
    name: 'YouTube Shorts',
    platform: 'YouTube Shorts',
    aspectRatio: '9:16',
    exportResolution: 'fhd',
    exportFps: 60,
    letterbox: 'off',
    lyricPosition: 'center',
    recommendedDurationSec: 60,
    summary: '1080×1920 · 60fps · Center Safe Zone',
  },
  {
    id: 'tiktok-vertical',
    name: 'TikTok Vertical HD',
    platform: 'TikTok',
    aspectRatio: '9:16',
    exportResolution: 'fhd',
    exportFps: 60,
    letterbox: 'off',
    lyricPosition: 'center',
    recommendedDurationSec: 30,
    summary: '1080×1920 · 60fps · High Punch Hooks',
  },
  {
    id: 'instagram-reels',
    name: 'Instagram Reels',
    platform: 'Instagram',
    aspectRatio: '9:16',
    exportResolution: 'fhd',
    exportFps: 30,
    letterbox: 'off',
    lyricPosition: 'center',
    recommendedDurationSec: 30,
    summary: '1080×1920 · 30fps · Crisp Feed Compression',
  },
  {
    id: 'instagram-square',
    name: 'Instagram Square Post',
    platform: 'Instagram',
    aspectRatio: '1:1',
    exportResolution: 'fhd',
    exportFps: 30,
    letterbox: 'off',
    lyricPosition: 'bottom',
    recommendedDurationSec: 60,
    summary: '1080×1080 · 30fps · Album Card Framing',
  },
  {
    id: 'spotify-canvas',
    name: 'Spotify Canvas Loop',
    platform: 'Spotify',
    aspectRatio: '9:16',
    exportResolution: 'fhd',
    exportFps: 30,
    letterbox: 'off',
    lyricPosition: 'bottom',
    recommendedDurationSec: 8,
    summary: '1080×1920 · 8s Seamless Visual Loop',
  },
  {
    id: 'cinema-scope',
    name: 'Theatrical 2.35:1 Scope',
    platform: 'Cinema',
    aspectRatio: '16:9',
    exportResolution: '2k',
    exportFps: 30,
    letterbox: '2.35:1',
    lyricPosition: 'bottom',
    recommendedDurationSec: null,
    summary: '2560×1440 · 2.35:1 Anamorphic Matte',
  },
  {
    id: 'podcast-broadcast',
    name: 'Podcast Broadcast 1080p',
    platform: 'Broadcast',
    aspectRatio: '16:9',
    exportResolution: 'fhd',
    exportFps: 30,
    letterbox: 'off',
    lyricPosition: 'bottom',
    recommendedDurationSec: null,
    summary: '1920×1080 · 30fps · Lightweight Safe Encode',
  },
] as const;

export function applySocialPlatformPreset(
  config: VisualizerConfig,
  presetId: string
): Partial<VisualizerConfig> | null {
  const preset = SOCIAL_PLATFORM_PRESETS.find((p) => p.id === presetId);
  if (!preset) return null;
  const fx = normalizeCinemaFx(config.cinemaFx);
  return {
    aspectRatio: preset.aspectRatio,
    exportResolution: preset.exportResolution,
    exportFps: preset.exportFps,
    lyricPosition: preset.lyricPosition,
    cinemaFx: {
      ...fx,
      letterbox: preset.letterbox,
    },
  };
}

export function rotateVisualizerStep(
  config: VisualizerConfig,
  deltaDeg: number
): Partial<VisualizerConfig> {
  let next = (config.visualizerChanges.rotationDeg + deltaDeg) % 360;
  if (next > 180) next -= 360;
  if (next < -180) next += 360;
  return {
    visualizerChanges: {
      ...config.visualizerChanges,
      rotationDeg: Math.round(next),
    },
  };
}

export function flipVisualizerRotation(config: VisualizerConfig): Partial<VisualizerConfig> {
  return rotateVisualizerStep(config, 180);
}

export function nudgeVisualizerOffset(
  config: VisualizerConfig,
  dx: number,
  dy: number
): Partial<VisualizerConfig> {
  return {
    visualizerOffset: {
      x: Number(clamp(config.visualizerOffset.x + dx, -0.5, 0.5).toFixed(3)),
      y: Number(clamp(config.visualizerOffset.y + dy, -0.5, 0.5).toFixed(3)),
    },
  };
}

export function zoomVisualizerStep(
  config: VisualizerConfig,
  deltaScale: number
): Partial<VisualizerConfig> {
  return {
    visualizerChanges: {
      ...config.visualizerChanges,
      scale: Number(clamp(config.visualizerChanges.scale + deltaScale, 0.5, 3.0).toFixed(2)),
    },
  };
}

export function resetVisualizerTransform(config: VisualizerConfig): Partial<VisualizerConfig> {
  return {
    visualizerOffset: { x: 0, y: 0 },
    visualizerChanges: {
      ...config.visualizerChanges,
      scale: 1,
      rotationDeg: 0,
      opacity: 1,
    },
  };
}

export function cycleLyricPosition(config: VisualizerConfig): Partial<VisualizerConfig> {
  const order: LyricPositionId[] = ['bottom', 'center', 'top'];
  const idx = order.indexOf(config.lyricPosition === 'custom' ? 'bottom' : config.lyricPosition);
  return { lyricPosition: order[(idx + 1) % order.length] };
}

export function cycleWaveformStyle(config: VisualizerConfig): Partial<VisualizerConfig> {
  const order: WaveformStyleId[] = ['auto', 'line', 'bars', 'circular', 'particles'];
  const idx = order.indexOf(config.waveformStyle);
  return { waveformStyle: order[(idx + 1) % order.length] };
}

export function cycleMirrorMode(config: VisualizerConfig): Partial<VisualizerConfig> {
  const fx = normalizeCinemaFx(config.cinemaFx);
  const order: CinemaMirrorMode[] = ['off', 'mirror-x', 'mirror-y', 'quad'];
  const idx = order.indexOf(fx.mirrorMode);
  return {
    cinemaFx: {
      ...fx,
      mirrorMode: order[(idx + 1) % order.length],
    },
  };
}

export function cycleLetterboxMode(config: VisualizerConfig): Partial<VisualizerConfig> {
  const fx = normalizeCinemaFx(config.cinemaFx);
  const order: CinemaLetterboxMode[] = ['off', '1.85:1', '2.35:1'];
  const idx = order.indexOf(fx.letterbox);
  return {
    cinemaFx: {
      ...fx,
      letterbox: order[(idx + 1) % order.length],
    },
  };
}

export function cycleTemplateTransition(config: VisualizerConfig): Partial<VisualizerConfig> {
  const order: TemplateTransitionType[] = ['none', 'fade', 'zoom', 'slide'];
  const idx = order.indexOf(config.templateTransition.type);
  return {
    templateTransition: {
      ...config.templateTransition,
      type: order[(idx + 1) % order.length],
    },
  };
}

export type CameraRigId = 'static' | 'steadicam' | 'handheld' | 'club-punch' | 'drift-zoom';

export function buildCameraRigPatch(
  config: VisualizerConfig,
  rigId: CameraRigId
): Partial<VisualizerConfig> {
  const fx = normalizeCinemaFx(config.cinemaFx);
  switch (rigId) {
    case 'static':
      return {
        pulseIntensity: 0.4,
        strobeEnabled: false,
        beatPulseOverlayEnabled: false,
        cinemaFx: { ...fx, beatCameraShake: 0, beatCameraZoom: 0 },
      };
    case 'steadicam':
      return {
        pulseIntensity: 0.85,
        strobeEnabled: false,
        beatPulseOverlayEnabled: false,
        cinemaFx: { ...fx, beatCameraShake: 0.08, beatCameraZoom: 0.24 },
      };
    case 'handheld':
      return {
        pulseIntensity: 1.15,
        strobeEnabled: false,
        beatPulseOverlayEnabled: false,
        cinemaFx: { ...fx, beatCameraShake: 0.42, beatCameraZoom: 0.3 },
      };
    case 'club-punch':
      return {
        pulseIntensity: 1.55,
        strobeEnabled: false,
        beatPulseOverlayEnabled: true,
        cinemaFx: { ...fx, beatCameraShake: 0.58, beatCameraZoom: 0.68 },
      };
    case 'drift-zoom':
      return {
        pulseIntensity: 0.95,
        strobeEnabled: false,
        beatPulseOverlayEnabled: false,
        cinemaFx: { ...fx, beatCameraShake: 0.04, beatCameraZoom: 0.48 },
      };
  }
}

export type AtmosphereMoodId =
  | 'clean'
  | 'analog-35mm'
  | 'crt-retro'
  | 'starlight'
  | 'concert-haze';

export function buildAtmospherePatch(
  config: VisualizerConfig,
  moodId: AtmosphereMoodId
): Partial<VisualizerConfig> {
  const fx = normalizeCinemaFx(config.cinemaFx);
  switch (moodId) {
    case 'clean':
      return {
        chromaticAberrationEnabled: false,
        motionBlurEnabled: false,
        cinemaFx: { ...fx, vignette: 0.1, filmGrain: 0, scanlines: 0, ambientParticles: 0 },
      };
    case 'analog-35mm':
      return {
        chromaticAberrationEnabled: false,
        cinemaFx: { ...fx, vignette: 0.45, filmGrain: 0.26, scanlines: 0, ambientParticles: 0.18 },
      };
    case 'crt-retro':
      return {
        chromaticAberrationEnabled: true,
        cinemaFx: { ...fx, vignette: 0.5, filmGrain: 0.18, scanlines: 0.44, ambientParticles: 0.12 },
      };
    case 'starlight':
      return {
        glowBloomEnabled: true,
        glowBloomIntensity: 0.85,
        cinemaFx: { ...fx, vignette: 0.34, filmGrain: 0.05, scanlines: 0, ambientParticles: 0.88 },
      };
    case 'concert-haze':
      return {
        glowBloomEnabled: true,
        glowBloomIntensity: 1.05,
        motionBlurEnabled: true,
        motionBlur: 0.35,
        cinemaFx: { ...fx, vignette: 0.52, filmGrain: 0.12, scanlines: 0, ambientParticles: 0.65 },
      };
  }
}

export function applyRandomSafePalette(
  config: VisualizerConfig,
  rand: () => number = Math.random
): Partial<VisualizerConfig> {
  const candidates = PALETTE_PRESETS.filter((p) => p.id !== config.paletteId);
  const pick = candidates[Math.floor(clamp(rand(), 0, 0.9999) * candidates.length)] ?? PALETTE_PRESETS[0];
  return {
    syncWithAlbumArt: false,
    customPalette: null,
    paletteId: pick.id,
  };
}

export function matchLyricsToVisualizerContrast(
  config: VisualizerConfig,
  activePalette: PalettePreset
): Partial<VisualizerConfig> {
  const contrast = computeContrastRatio(activePalette.background, activePalette.text);
  return {
    textAppearance: {
      ...config.textAppearance,
      fontWeight: contrast < 7 ? 800 : 700,
      shadowIntensity: contrast < 7 ? 1.55 : 1.0,
    },
  };
}

// ============================================================================
// D. AUDIO ANALYSIS, MASTERING CURVES, TEMPO & MUSICAL THEORY
// ============================================================================

export interface AudioEqSignaturePreset {
  id: string;
  name: string;
  description: string;
  bassDb: number;
  midDb: number;
  trebleDb: number;
  compressor: VisualizerConfig['audioMaster']['compressor'];
  highPassHz: number;
  lowPassHz: number;
}

export const AUDIO_EQ_SIGNATURE_PRESETS: readonly AudioEqSignaturePreset[] = [
  {
    id: 'eq-master-flat',
    name: 'Mastering Reference Flat',
    description: 'Transparent 0 dB curve with gentle glue compression.',
    bassDb: 0,
    midDb: 0,
    trebleDb: 0,
    compressor: 'gentle',
    highPassHz: 20,
    lowPassHz: 20000,
  },
  {
    id: 'eq-vocal-air',
    name: 'Vocal Air & Presence',
    description: 'Lifts 1.2 kHz articulation and 6.5 kHz shimmer for lyric clarity.',
    bassDb: -1.5,
    midDb: 3.2,
    trebleDb: 4.0,
    compressor: 'broadcast',
    highPassHz: 65,
    lowPassHz: 20000,
  },
  {
    id: 'eq-club-sub',
    name: 'Club Sub-Bass Punch',
    description: 'Deep 120 Hz shelf boost with energetic club bus limiting.',
    bassDb: 5.5,
    midDb: -1.0,
    trebleDb: 2.2,
    compressor: 'club',
    highPassHz: 28,
    lowPassHz: 19500,
  },
  {
    id: 'eq-lofi-vinyl',
    name: 'Lo-Fi Warm Tape',
    description: 'Rolled-off highs and cozy midrange warmth for chillhop visualizers.',
    bassDb: 2.5,
    midDb: 1.5,
    trebleDb: -5.5,
    compressor: 'gentle',
    highPassHz: 45,
    lowPassHz: 8500,
  },
  {
    id: 'eq-broadcast-radio',
    name: 'Broadcast Radio Loud',
    description: 'Tight dynamic control and crisp top end for social feed playback.',
    bassDb: 2.0,
    midDb: 2.4,
    trebleDb: 3.0,
    compressor: 'broadcast',
    highPassHz: 50,
    lowPassHz: 18000,
  },
  {
    id: 'eq-acoustic-warmth',
    name: 'Acoustic Unplugged',
    description: 'Natural low-mid bloom without harsh transient compression.',
    bassDb: 1.8,
    midDb: 1.2,
    trebleDb: 1.5,
    compressor: 'off',
    highPassHz: 35,
    lowPassHz: 20000,
  },
  {
    id: 'eq-night-mode',
    name: 'Late-Night Balanced',
    description: 'Tames booming subs while keeping vocals crisp at low volume.',
    bassDb: -3.5,
    midDb: 2.0,
    trebleDb: 1.0,
    compressor: 'broadcast',
    highPassHz: 55,
    lowPassHz: 17000,
  },
  {
    id: 'eq-crisp-podcast',
    name: 'Spoken Word / Podcast',
    description: 'Cuts sub-rumble below 90 Hz and elevates voice intelligibility.',
    bassDb: -4.0,
    midDb: 3.8,
    trebleDb: 2.5,
    compressor: 'broadcast',
    highPassHz: 90,
    lowPassHz: 15500,
  },
] as const;

export function applyAudioEqSignature(
  config: VisualizerConfig,
  presetId: string
): Partial<VisualizerConfig> | null {
  const preset = AUDIO_EQ_SIGNATURE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return null;
  return {
    audioMaster: {
      ...config.audioMaster,
      bypass: false,
      bassDb: preset.bassDb,
      midDb: preset.midDb,
      trebleDb: preset.trebleDb,
      compressor: preset.compressor,
    },
    audioEffects: {
      ...config.audioEffects,
      highPassHz: preset.highPassHz,
      lowPassHz: preset.lowPassHz,
    },
  };
}

export type NoteDivision = '1/1' | '1/2' | '1/4' | '1/8' | '1/16' | '1/8d' | '1/4t';

export function computeBpmDelayMs(bpm: number, division: NoteDivision): number {
  const safeBpm = clamp(bpm, 40, 240);
  const quarterMs = 60000 / safeBpm;
  const multipliers: Record<NoteDivision, number> = {
    '1/1': 4,
    '1/2': 2,
    '1/4': 1,
    '1/8': 0.5,
    '1/16': 0.25,
    '1/8d': 0.75,
    '1/4t': 2 / 3,
  };
  return Number((quarterMs * multipliers[division]).toFixed(1));
}

export function computeBarsToSeconds(bars: number, bpm: number, beatsPerBar = 4): number {
  const safeBpm = clamp(bpm, 40, 240);
  return Number(((Math.max(0, bars) * beatsPerBar * 60) / safeBpm).toFixed(2));
}

export function computeSecondsToBarsBeats(
  sec: number,
  bpm: number,
  beatsPerBar = 4
): { bar: number; beat: number; sixteenth: number } {
  const safeBpm = clamp(bpm, 40, 240);
  const safeSec = Math.max(0, sec);
  const totalBeats = (safeSec * safeBpm) / 60;
  const bar = Math.floor(totalBeats / beatsPerBar) + 1;
  const beatInBar = Math.floor(totalBeats % beatsPerBar) + 1;
  const sixteenth = Math.floor((totalBeats - Math.floor(totalBeats)) * 4) + 1;
  return { bar, beat: beatInBar, sixteenth };
}

export function formatBarsBeatsTimecode(sec: number, bpm: number, beatsPerBar = 4): string {
  const { bar, beat } = computeSecondsToBarsBeats(sec, bpm, beatsPerBar);
  return `Bar ${bar}.${beat}`;
}

export interface EnergyRegion {
  startSec: number;
  endSec: number;
  peakEnergy: number;
}

export function detectEnergyDropRegions(
  waveformPeaks: readonly number[],
  durationSec: number,
  threshold = 0.76
): EnergyRegion[] {
  if (waveformPeaks.length === 0 || durationSec <= 0) return [];
  const stepSec = durationSec / waveformPeaks.length;
  const regions: EnergyRegion[] = [];
  let activeStart: number | null = null;
  let activePeak = 0;

  for (let i = 0; i < waveformPeaks.length; i++) {
    const val = waveformPeaks[i];
    if (val >= threshold) {
      if (activeStart === null) {
        activeStart = i * stepSec;
        activePeak = val;
      } else {
        activePeak = Math.max(activePeak, val);
      }
    } else if (activeStart !== null) {
      const endSec = i * stepSec;
      if (endSec - activeStart >= 1.5) {
        regions.push({
          startSec: Number(activeStart.toFixed(2)),
          endSec: Number(endSec.toFixed(2)),
          peakEnergy: Number(activePeak.toFixed(2)),
        });
      }
      activeStart = null;
      activePeak = 0;
    }
  }
  if (activeStart !== null && durationSec - activeStart >= 1.5) {
    regions.push({
      startSec: Number(activeStart.toFixed(2)),
      endSec: Number(durationSec.toFixed(2)),
      peakEnergy: Number(activePeak.toFixed(2)),
    });
  }
  return regions;
}

export interface DynamicRangeStats {
  peakLinear: number;
  rmsLinear: number;
  peakDbfs: number;
  crestFactorDb: number;
  classification: 'Silent' | 'Dynamic' | 'Balanced' | 'Loud / Club Master';
}

export function computeDynamicRangeStats(waveformPeaks: readonly number[]): DynamicRangeStats {
  if (waveformPeaks.length === 0) {
    return {
      peakLinear: 0,
      rmsLinear: 0,
      peakDbfs: -60,
      crestFactorDb: 0,
      classification: 'Silent',
    };
  }
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < waveformPeaks.length; i++) {
    const v = Math.abs(waveformPeaks[i]);
    if (v > peak) peak = v;
    sumSq += v * v;
  }
  const rms = Math.sqrt(sumSq / waveformPeaks.length);
  if (peak < 0.002) {
    return {
      peakLinear: 0,
      rmsLinear: 0,
      peakDbfs: -60,
      crestFactorDb: 0,
      classification: 'Silent',
    };
  }
  const peakDbfs = Number((20 * Math.log10(peak)).toFixed(1));
  const crestFactorDb = Number((20 * Math.log10(peak / Math.max(0.001, rms))).toFixed(1));
  const classification =
    crestFactorDb >= 9.5
      ? 'Dynamic'
      : crestFactorDb >= 5.5
      ? 'Balanced'
      : 'Loud / Club Master';
  return {
    peakLinear: Number(peak.toFixed(3)),
    rmsLinear: Number(rms.toFixed(3)),
    peakDbfs,
    crestFactorDb,
    classification,
  };
}

export interface HarmonicKeyNeighbors {
  current: string;
  energyBoost: string;
  energyDrop: string;
  relativeMode: string;
}

export function computeHarmonicCompatibleKeys(camelotCode: string): HarmonicKeyNeighbors | null {
  const match = camelotCode.trim().toUpperCase().match(/^(1[0-2]|[1-9])([AB])$/);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  const letter = match[2] as 'A' | 'B';
  const wrap = (n: number) => ((n - 1 + 12) % 12) + 1;
  return {
    current: `${num}${letter}`,
    energyBoost: `${wrap(num + 1)}${letter}`,
    energyDrop: `${wrap(num - 1)}${letter}`,
    relativeMode: `${num}${letter === 'A' ? 'B' : 'A'}`,
  };
}

export function suggestTrimLoopForBars(
  startSec: number,
  bpm: number,
  bars: number,
  durationSec: number
): { startSec: number; endSec: number } {
  const len = computeBarsToSeconds(bars, bpm, 4);
  const safeDur = Math.max(0.5, durationSec);
  const s = clamp(startSec, 0, Math.max(0, safeDur - 0.5));
  const e = clamp(s + len, Math.min(safeDur, s + 0.5), safeDur);
  return {
    startSec: Number(s.toFixed(2)),
    endSec: Number(e.toFixed(2)),
  };
}

export function snapTimeToNearestPeak(
  timeSec: number,
  waveformPeaks: readonly number[],
  durationSec: number,
  windowSec = 0.75
): number {
  if (waveformPeaks.length === 0 || durationSec <= 0) return Number(Math.max(0, timeSec).toFixed(2));
  const stepSec = durationSec / waveformPeaks.length;
  const centerIdx = Math.round(timeSec / stepSec);
  const radius = Math.max(1, Math.round(windowSec / stepSec));
  const startIdx = Math.max(0, centerIdx - radius);
  const endIdx = Math.min(waveformPeaks.length - 1, centerIdx + radius);
  let bestIdx = clamp(centerIdx, 0, waveformPeaks.length - 1);
  let bestVal = -1;
  for (let i = startIdx; i <= endIdx; i++) {
    if (waveformPeaks[i] > bestVal) {
      bestVal = waveformPeaks[i];
      bestIdx = i;
    }
  }
  return Number((bestIdx * stepSec).toFixed(2));
}

export function computeAutoGainCompensationDb(
  waveformPeaks: readonly number[],
  targetPeak = 0.92
): number {
  if (waveformPeaks.length === 0) return 0;
  let peak = 0;
  for (let i = 0; i < waveformPeaks.length; i++) {
    if (waveformPeaks[i] > peak) peak = waveformPeaks[i];
  }
  if (peak < 0.02) return 0;
  const db = 20 * Math.log10(clamp(targetPeak, 0.2, 1) / peak);
  return Number(clamp(db, -12, 10).toFixed(1));
}

export function buildFadeInOutPatch(
  config: VisualizerConfig,
  fadeInSec: number,
  fadeOutSec: number
): Partial<VisualizerConfig> {
  return {
    audioMaster: {
      ...config.audioMaster,
      fadeInSec: Number(clamp(fadeInSec, 0, 10).toFixed(1)),
      fadeOutSec: Number(clamp(fadeOutSec, 0, 10).toFixed(1)),
    },
  };
}

export type BeatFadePresetId = 'off' | 'subtle-breath' | 'sidechain-pump' | 'drop-flash';

export function buildBeatFadePresetPatch(presetId: BeatFadePresetId): Partial<VisualizerConfig> {
  switch (presetId) {
    case 'off':
      return {
        beatFade: {
          enabled: false,
          mode: 'visual-opacity',
          scope: 'every-kick',
          depth: 0.2,
          releaseMs: 220,
        },
      };
    case 'subtle-breath':
      return {
        beatFade: {
          enabled: true,
          mode: 'visual-opacity',
          scope: 'lyric-transitions',
          depth: 0.28,
          releaseMs: 320,
        },
      };
    case 'sidechain-pump':
      return {
        beatFade: {
          enabled: true,
          mode: 'both',
          scope: 'every-kick',
          depth: 0.45,
          releaseMs: 180,
        },
      };
    case 'drop-flash':
      return {
        beatFade: {
          enabled: true,
          mode: 'visual-opacity',
          scope: 'every-kick',
          depth: 0.65,
          releaseMs: 140,
        },
      };
  }
}

export function estimateTrackStructureMarkers(
  waveformPeaks: readonly number[],
  durationSec: number,
  bpm = 120
): TimelineMarker[] {
  if (durationSec <= 0) return [];
  const markers: TimelineMarker[] = [
    { id: 'struct-intro', timeSec: 0, label: 'Intro' },
  ];
  const drops = detectEnergyDropRegions(waveformPeaks, durationSec, 0.72);
  if (drops.length > 0) {
    drops.slice(0, 4).forEach((region, idx) => {
      const buildTime = Math.max(2, Number((region.startSec - computeBarsToSeconds(4, bpm)).toFixed(2)));
      if (idx === 0 && buildTime > 4) {
        markers.push({ id: 'struct-build', timeSec: buildTime, label: 'Build-Up' });
      }
      markers.push({
        id: `struct-drop-${idx + 1}`,
        timeSec: region.startSec,
        label: idx === 0 ? 'Main Drop' : `Drop ${idx + 1}`,
      });
    });
  } else if (durationSec >= 30) {
    markers.push({
      id: 'struct-verse',
      timeSec: Number((durationSec * 0.25).toFixed(2)),
      label: 'Verse / Lift',
    });
    markers.push({
      id: 'struct-chorus',
      timeSec: Number((durationSec * 0.5).toFixed(2)),
      label: 'Peak Chorus',
    });
  }
  const outroSec = Number(Math.max(durationSec * 0.85, durationSec - 16).toFixed(2));
  if (outroSec > 6 && outroSec < durationSec - 2) {
    markers.push({ id: 'struct-outro', timeSec: outroSec, label: 'Outro' });
  }
  return deduplicateMarkers(sortTimelineMarkers(markers), 4);
}

// ============================================================================
// E. TIMELINE, MARKERS & BATCH WORKFLOW HELPERS
// ============================================================================

export function sortTimelineMarkers(markers: readonly TimelineMarker[]): TimelineMarker[] {
  return [...markers]
    .map((m) => ({ ...m }))
    .sort((a, b) => a.timeSec - b.timeSec);
}

export function generateBarMarkers(
  bpm: number,
  durationSec: number,
  everyNBars = 8
): TimelineMarker[] {
  const safeDuration = Math.max(0, durationSec);
  if (safeDuration <= 0) return [];
  const interval = computeBarsToSeconds(Math.max(1, everyNBars), bpm, 4);
  if (interval <= 0) return [];
  const markers: TimelineMarker[] = [];
  let bar = 1;
  for (let t = 0; t < safeDuration - 0.5 && markers.length < 40; t += interval) {
    markers.push({
      id: `bar-${bar}`,
      timeSec: Number(t.toFixed(2)),
      label: `Bar ${bar}`,
    });
    bar += everyNBars;
  }
  return markers;
}

export function generateMarkersFromLyrics(
  cues: readonly LyricCue[],
  maxMarkers = 12
): TimelineMarker[] {
  const sorted = sortLyricCues([...cues]);
  if (sorted.length === 0) return [];
  const step = Math.max(1, Math.ceil(sorted.length / Math.max(1, maxMarkers)));
  const result: TimelineMarker[] = [];
  for (let i = 0; i < sorted.length && result.length < maxMarkers; i += step) {
    const cue = sorted[i];
    const snippet = cue.text.replace(/\s+/g, ' ').trim().slice(0, 26);
    result.push({
      id: `lyric-mk-${i + 1}`,
      timeSec: cue.startTime,
      label: snippet.length === 26 ? `${snippet}…` : snippet || `Cue ${i + 1}`,
    });
  }
  return result;
}

export function deduplicateMarkers(
  markers: readonly TimelineMarker[],
  minSpacingSec = 1.5
): TimelineMarker[] {
  const sorted = sortTimelineMarkers(markers);
  const kept: TimelineMarker[] = [];
  for (const m of sorted) {
    const prev = kept[kept.length - 1];
    if (!prev || m.timeSec - prev.timeSec >= minSpacingSec) {
      kept.push(m);
    }
  }
  return kept;
}

export function shiftAllMarkers(
  markers: readonly TimelineMarker[],
  deltaSec: number,
  durationSec: number
): TimelineMarker[] {
  const maxT = Math.max(0, durationSec);
  return sortTimelineMarkers(
    markers.map((m) => ({
      ...m,
      timeSec: Number(clamp(m.timeSec + deltaSec, 0, maxT).toFixed(2)),
    }))
  );
}

function formatSmpteTimecode(sec: number, fps = 30): string {
  const safe = Math.max(0, sec);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe - Math.floor(safe)) * fps);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function exportMarkersAsEdl(
  markers: readonly TimelineMarker[],
  title = 'VEXORA_STUDIO_CUT',
  fps = 30
): string {
  const sorted = sortTimelineMarkers(markers);
  const lines = [`TITLE: ${title.toUpperCase().replace(/[^A-Z0-9_ -]/g, '')}`, 'FCM: NON-DROP FRAME', ''];
  sorted.forEach((m, idx) => {
    const num = String(idx + 1).padStart(3, '0');
    const tcIn = formatSmpteTimecode(m.timeSec, fps);
    const tcOut = formatSmpteTimecode(m.timeSec + 1 / fps, fps);
    lines.push(`${num}  001      V     C        ${tcIn} ${tcOut} ${tcIn} ${tcOut}`);
    lines.push(`* FROM CLIP NAME: ${m.label}`);
  });
  return lines.join('\n');
}

export function exportMarkersAsAudacityLabels(markers: readonly TimelineMarker[]): string {
  return sortTimelineMarkers(markers)
    .map((m) => `${m.timeSec.toFixed(6)}\t${m.timeSec.toFixed(6)}\t${m.label}`)
    .join('\n');
}

export interface MarkerSectionSpan {
  label: string;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export function computeMarkerSections(
  markers: readonly TimelineMarker[],
  durationSec: number
): MarkerSectionSpan[] {
  const sorted = sortTimelineMarkers(markers);
  if (sorted.length === 0) return [];
  return sorted.map((m, idx) => {
    const next = sorted[idx + 1];
    const endSec = next ? next.timeSec : Math.max(m.timeSec, durationSec);
    return {
      label: m.label,
      startSec: m.timeSec,
      endSec: Number(endSec.toFixed(2)),
      durationSec: Number(Math.max(0, endSec - m.timeSec).toFixed(2)),
    };
  });
}

export function findNearestMarker(
  markers: readonly TimelineMarker[],
  currentTimeSec: number,
  direction: 'prev' | 'next'
): TimelineMarker | null {
  const sorted = sortTimelineMarkers(markers);
  if (sorted.length === 0) return null;
  if (direction === 'next') {
    return sorted.find((m) => m.timeSec > currentTimeSec + 0.15) ?? null;
  }
  const prevs = sorted.filter((m) => m.timeSec < currentTimeSec - 0.15);
  return prevs.length > 0 ? prevs[prevs.length - 1] : null;
}

export function mergeMarkerLists(
  existing: readonly TimelineMarker[],
  incoming: readonly TimelineMarker[],
  minSpacingSec = 1.0
): TimelineMarker[] {
  return deduplicateMarkers([...existing, ...incoming], minSpacingSec);
}

export interface ProjectHealthCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn';
  detail: string;
  actionId?: 'upload-audio' | 'auto-fix-lyrics' | 'boost-contrast' | 'add-structure-markers' | 'enable-safe-mode';
}

export function buildProjectHealthChecklist(params: {
  hasAudio: boolean;
  durationSec: number;
  cues: readonly LyricCue[];
  markers: readonly TimelineMarker[];
  activePalette: PalettePreset;
  exportResolution: ExportResolutionId;
  exportSafeMode: boolean;
}): ProjectHealthCheckItem[] {
  const checks: ProjectHealthCheckItem[] = [];
  checks.push({
    id: 'health-audio',
    label: 'Master Audio Loaded',
    status: params.hasAudio && params.durationSec > 0 ? 'pass' : 'warn',
    detail:
      params.hasAudio && params.durationSec > 0
        ? `${Math.round(params.durationSec)}s track ready on timeline`
        : 'Import an MP3, WAV, FLAC, or M4A track to render with audio',
    actionId: params.hasAudio ? undefined : 'upload-audio',
  });

  const sortedCues = sortLyricCues([...params.cues]);
  let overlapCount = 0;
  for (let i = 0; i < sortedCues.length - 1; i++) {
    if (sortedCues[i].endTime > sortedCues[i + 1].startTime + 0.02) overlapCount += 1;
  }
  checks.push({
    id: 'health-lyrics',
    label: 'Synced Lyrics Integrity',
    status: params.cues.length > 0 && overlapCount === 0 ? 'pass' : 'warn',
    detail:
      params.cues.length === 0
        ? 'No lyric cues added yet'
        : overlapCount > 0
        ? `${overlapCount} overlapping lyric cue${overlapCount > 1 ? 's' : ''} detected`
        : `${params.cues.length} clean lyric cues with zero overlaps`,
    actionId: overlapCount > 0 ? 'auto-fix-lyrics' : undefined,
  });

  const contrast = computeContrastRatio(params.activePalette.background, params.activePalette.text);
  checks.push({
    id: 'health-contrast',
    label: 'Lyric Readability Contrast',
    status: contrast >= 4.5 ? 'pass' : 'warn',
    detail: `${contrast}:1 text-to-stage contrast (${contrast >= 7 ? 'AAA' : contrast >= 4.5 ? 'AA' : 'Low'})`,
    actionId: contrast < 4.5 ? 'boost-contrast' : undefined,
  });

  checks.push({
    id: 'health-markers',
    label: 'Timeline Chapters & Cues',
    status: params.markers.length > 0 ? 'pass' : 'warn',
    detail:
      params.markers.length > 0
        ? `${params.markers.length} timeline chapter marker${params.markers.length > 1 ? 's' : ''} placed`
        : 'Add structure markers for YouTube chapters & quick navigation',
    actionId: params.markers.length === 0 ? 'add-structure-markers' : undefined,
  });

  const heavy4k = params.exportResolution === '4k' && !params.exportSafeMode;
  checks.push({
    id: 'health-export',
    label: 'Render Stability Profile',
    status: heavy4k ? 'warn' : 'pass',
    detail: params.exportSafeMode
      ? 'Safe Mode active — bounded canvas & shaders disabled for maximum stability'
      : heavy4k
      ? '4K render selected — consider Safe Mode on integrated GPUs'
      : `${params.exportResolution.toUpperCase()} export profile ready`,
    actionId: heavy4k ? 'enable-safe-mode' : undefined,
  });

  return checks;
}

// ============================================================================
// F. EXPORT ESTIMATION, BITRATE CALCULATOR & DELIVERY PACK
// ============================================================================

export function computeAspectDimensions(
  aspectRatio: AspectRatioId,
  resolution: ExportResolutionId
): { width: number; height: number } {
  const shortSideMap: Record<ExportResolutionId, number> = {
    hd: 720,
    fhd: 1080,
    '2k': 1440,
    '4k': 2160,
  };
  const base = shortSideMap[resolution];
  if (aspectRatio === '9:16') {
    return { width: base, height: Math.round((base * 16) / 9) };
  }
  if (aspectRatio === '1:1') {
    return { width: base, height: base };
  }
  return { width: Math.round((base * 16) / 9), height: base };
}

export function computeRecommendedBitrateMbps(
  width: number,
  height: number,
  fps: ExportFps,
  codec: 'h264' | 'hevc' | 'vp9' = 'h264'
): number {
  const pixels = width * height;
  const base1080p30 = 8.0;
  const pixelScale = pixels / (1920 * 1080);
  const fpsScale = fps === 60 ? 1.48 : 1.0;
  const codecEfficiency = codec === 'hevc' ? 0.72 : codec === 'vp9' ? 0.78 : 1.0;
  return Number(clamp(base1080p30 * pixelScale * fpsScale * codecEfficiency, 2.5, 68).toFixed(1));
}

export function estimateExportFileSizeMb(
  width: number,
  height: number,
  fps: ExportFps,
  durationSec: number,
  codec: 'h264' | 'hevc' | 'vp9' = 'h264',
  audioKbps = 320
): number {
  const safeDur = Math.max(0, durationSec);
  if (safeDur <= 0) return 0;
  const videoMbps = computeRecommendedBitrateMbps(width, height, fps, codec);
  const totalMbps = videoMbps + audioKbps / 1000;
  return Number(((totalMbps * safeDur) / 8).toFixed(1));
}

export function estimateRenderWallTimeSec(
  width: number,
  height: number,
  fps: ExportFps,
  durationSec: number,
  gpuProfile: GpuPerformanceProfile = 'balanced',
  safeMode = false
): number {
  const safeDur = Math.max(0, durationSec);
  if (safeDur <= 0) return 0;
  const pixelFactor = (width * height) / (1920 * 1080);
  const fpsFactor = fps === 60 ? 1.55 : 1.0;
  const profileFactor = gpuProfile === 'performance' ? 0.78 : gpuProfile === 'eco' ? 1.15 : 0.95;
  const safeSpeedup = safeMode ? 0.62 : 1.0;
  return Math.max(1, Math.round(safeDur * 0.55 * pixelFactor * fpsFactor * profileFactor * safeSpeedup));
}

export function computeFrameCountExact(durationSec: number, fps: ExportFps): number {
  return Math.max(0, Math.round(Math.max(0, durationSec) * fps));
}

export function formatFileSizeHuman(megabytes: number): string {
  if (megabytes >= 1024) {
    return `${(megabytes / 1024).toFixed(2)} GB`;
  }
  return `${Math.max(0, megabytes).toFixed(1)} MB`;
}

export function computeEstimatedUploadTimeSec(fileSizeMb: number, uploadMbps = 25): number {
  if (fileSizeMb <= 0 || uploadMbps <= 0) return 0;
  return Math.max(1, Math.round((fileSizeMb * 8) / uploadMbps));
}

export function buildFfmpegCommandPreview(params: {
  width: number;
  height: number;
  fps: ExportFps;
  codec: 'h264' | 'hevc' | 'vp9';
  audioKbps: number;
  outputFilename: string;
}): string {
  const vcodec =
    params.codec === 'hevc'
      ? 'libx265 -tag:v hvc1'
      : params.codec === 'vp9'
      ? 'libvpx-vp9'
      : 'libx264 -pix_fmt yuv420p';
  const bitrate = `${computeRecommendedBitrateMbps(params.width, params.height, params.fps, params.codec)}M`;
  return `ffmpeg -y -r ${params.fps} -i frames_%06d.png -i audio.wav -vf scale=${params.width}:${params.height} -c:v ${vcodec} -b:v ${bitrate} -c:a aac -b:a ${params.audioKbps}k "${params.outputFilename}"`;
}

export function buildSocialCaptionPack(params: {
  trackTitle: string;
  artistName: string;
  bpm: number;
  musicalKey?: string;
  markers: readonly TimelineMarker[];
  cues: readonly LyricCue[];
}): { youtubeDescription: string; shortFormCaption: string } {
  const title = params.trackTitle.trim() || 'Untitled Track';
  const artist = params.artistName.trim() || 'Independent Artist';
  const formatClock = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  const chapterLines =
    params.markers.length > 0
      ? [
          '',
          'Chapters:',
          ...sortTimelineMarkers(params.markers).map((m) => `${formatClock(m.timeSec)} ${m.label}`),
        ]
      : [];

  const hookLine = params.cues[0]?.text?.trim() ? `"${params.cues[0].text.trim()}"` : '';
  const youtubeDescription = [
    `${artist} — ${title} (Official Lyric Visualizer)`,
    hookLine,
    `Tempo: ${Math.round(params.bpm)} BPM${params.musicalKey ? ` · Key: ${params.musicalKey}` : ''}`,
    ...chapterLines,
    '',
    'Visualized in VEXORA Studio by TRGVC',
    '#MusicVisualizer #LyricVideo #NewMusic #AudioReactive',
  ]
    .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''))
    .join('\n');

  const shortFormCaption = `${artist} - ${title} ${hookLine ? `| ${hookLine} ` : ''}#NewMusic #LyricVideo #Visualizer`;
  return { youtubeDescription, shortFormCaption };
}

export function validateExportReadiness(params: {
  hasAudio: boolean;
  durationSec: number;
  width: number;
  height: number;
  fps: ExportFps;
}): { ready: boolean; warnings: string[] } {
  const warnings: string[] = [];
  if (!params.hasAudio || params.durationSec <= 0) {
    warnings.push('No audio track loaded — video will render silent or demo audio.');
  }
  if (params.width * params.height >= 3840 * 2160 && params.fps === 60) {
    warnings.push('4K @ 60fps uses peak VRAM. Enable Safe Mode if your system throttles.');
  }
  if (params.durationSec > 600) {
    warnings.push('Track exceeds 10 minutes — consider trimming a clip range for faster social exports.');
  }
  return {
    ready: params.durationSec > 0,
    warnings,
  };
}

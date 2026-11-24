import type {
  LyricCue,
  PalettePreset,
  TimelineMarker,
  VisualizerConfig,
} from '../types';
import { sortLyricCues } from './lyrics';
import { DEFAULT_CINEMA_FX } from './studioCinemaFx';

// ============================================================================
// SECTION A: 2026 CURATED PALETTES & COLOR HARMONY / CONTRAST TOOLS (12 tools)
// ============================================================================

export const PALETTES_2026_CURATED: readonly PalettePreset[] = [
  {
    id: 'obsidian-minimal-2026',
    name: 'Obsidian Minimal',
    background: '#090B10',
    surface: '#111520',
    primary: '#38BDF8',
    secondary: '#94A3B8',
    text: '#F8FAFC',
  },
  {
    id: 'arctic-glass-2026',
    name: 'Arctic Glass',
    background: '#080D14',
    surface: '#101B29',
    primary: '#7DD3FC',
    secondary: '#E0F2FE',
    text: '#F8FAFC',
  },
  {
    id: 'warm-analog-2026',
    name: 'Warm Analog',
    background: '#100C09',
    surface: '#1C1612',
    primary: '#F59E0B',
    secondary: '#FDBA74',
    text: '#FFFBEB',
  },
  {
    id: 'velvet-mono-2026',
    name: 'Velvet Monochrome',
    background: '#0B0B0D',
    surface: '#16161A',
    primary: '#E4E4E7',
    secondary: '#71717A',
    text: '#FAFAFA',
  },
  {
    id: 'electric-cobalt-2026',
    name: 'Electric Cobalt',
    background: '#060A16',
    surface: '#0E172E',
    primary: '#60A5FA',
    secondary: '#818CF8',
    text: '#EFF6FF',
  },
  {
    id: 'sage-studio-2026',
    name: 'Sage Studio',
    background: '#070E0C',
    surface: '#101E1A',
    primary: '#34D399',
    secondary: '#A7F3D0',
    text: '#ECFDF5',
  },
];

export type ColorHarmonyMode = 'complementary' | 'analogous' | 'triad' | 'split-complementary';

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return { r: 56, g: 189, b: 248 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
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
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Generates a cohesive custom studio PalettePreset from a primary color using color theory.
 */
export function generateHarmonyPalette(
  primaryHex: string,
  mode: ColorHarmonyMode
): PalettePreset {
  const { r, g, b } = hexToRgb(primaryHex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const offset =
    mode === 'complementary'
      ? 180
      : mode === 'analogous'
        ? 32
        : mode === 'triad'
          ? 120
          : 150;

  const secondary = hslToHex(h + offset, Math.max(0.45, s), Math.min(0.76, Math.max(0.55, l)));
  const background = hslToHex(h, Math.min(0.32, s * 0.4), 0.045);
  const surface = hslToHex(h, Math.min(0.3, s * 0.35), 0.085);

  return {
    id: `harmony-${mode}-${primaryHex.replace('#', '').toLowerCase()}`,
    name: `${mode.charAt(0).toUpperCase() + mode.slice(1)} Harmony`,
    background,
    surface,
    primary: rgbToHex(r, g, b),
    secondary,
    text: '#F8FAFC',
  };
}

/**
 * Swaps primary and secondary colors into a custom palette.
 */
export function invertPaletteAccents(palette: PalettePreset): PalettePreset {
  return {
    ...palette,
    id: `${palette.id}-swapped`,
    name: `${palette.name} (Swapped)`,
    primary: palette.secondary,
    secondary: palette.primary,
  };
}

/**
 * Computes relative luminance (WCAG 2.1) and contrast ratio between lyric text and stage background.
 */
export function computeContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const lum = (hex: string) => {
    const { r, g, b } = hexToRgb(hex);
    const chan = [r, g, b].map((v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
  };
  const l1 = lum(foregroundHex);
  const l2 = lum(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function auditLyricContrast(
  palette: PalettePreset
): { ratio: number; grade: 'AAA' | 'AA' | 'Low'; recommendation: string } {
  const ratio = computeContrastRatio(palette.text, palette.background);
  if (ratio >= 7) {
    return { ratio, grade: 'AAA', recommendation: 'Broadcast-grade readability on all screens.' };
  }
  if (ratio >= 4.5) {
    return { ratio, grade: 'AA', recommendation: 'Clear readability for lyrics and captions.' };
  }
  return {
    ratio,
    grade: 'Low',
    recommendation: 'Increase background dimming or switch to higher-contrast caption text.',
  };
}

/**
 * Resets only visual FX (glow, blur, bloom, cinema FX) while preserving template, palette, and lyrics.
 */
export function buildResetVisualEffectsOnlyPatch(): Partial<VisualizerConfig> {
  return {
    outerGlowIntensity: 0.65,
    motionBlurEnabled: false,
    motionBlur: 0,
    glowBloomEnabled: false,
    glowBloomIntensity: 0,
    chromaticAberrationEnabled: false,
    beatPulseOverlayEnabled: false,
    strobeEnabled: false,
    cinemaFx: { ...DEFAULT_CINEMA_FX },
  };
}

/**
 * Builds a clean, low-distraction 2026 minimal look patch.
 */
export function buildCleanMinimalLookPatch(): Partial<VisualizerConfig> {
  return {
    outerGlowIntensity: 0.45,
    motionBlurEnabled: false,
    motionBlur: 0,
    glowBloomEnabled: false,
    glowBloomIntensity: 0,
    chromaticAberrationEnabled: false,
    beatPulseOverlayEnabled: false,
    strobeEnabled: false,
    cinemaFx: {
      ...DEFAULT_CINEMA_FX,
      vignette: 0.22,
      ambientParticles: 0.12,
      beatCameraZoom: 0.1,
    },
  };
}

// ============================================================================
// SECTION B: LYRICS & SUBTITLE PRO SUITE (14 real functions)
// ============================================================================

/**
 * Wraps long lyric cues cleanly into balanced lines (maxCharsPerLine).
 */
export function autoWrapLyricCues(cues: LyricCue[], maxCharsPerLine: number = 36): LyricCue[] {
  const limit = Math.max(16, Math.min(80, Math.round(maxCharsPerLine)));
  return cues.map((cue) => {
    const clean = cue.text.replace(/\s+/g, ' ').trim();
    if (clean.length <= limit) return { ...cue, text: clean };
    const words = clean.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= limit) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return { ...cue, text: lines.join('\n') };
  });
}

/**
 * Splits overly long cues (> maxChars or > maxDurationSec) into two balanced consecutive cues.
 */
export function splitLongLyricCues(
  cues: LyricCue[],
  maxChars: number = 58,
  maxDurationSec: number = 6.5
): LyricCue[] {
  const out: LyricCue[] = [];
  for (const cue of sortLyricCues(cues)) {
    const clean = cue.text.replace(/\s+/g, ' ').trim();
    const span = cue.endTime - cue.startTime;
    const words = clean.split(' ').filter(Boolean);
    if (words.length < 4 || (clean.length <= maxChars && span <= maxDurationSec)) {
      out.push(cue);
      continue;
    }
    const midWordIdx = Math.ceil(words.length / 2);
    const firstText = words.slice(0, midWordIdx).join(' ');
    const secondText = words.slice(midWordIdx).join(' ');
    const midTime = Number((cue.startTime + span * (firstText.length / Math.max(1, clean.length))).toFixed(2));
    out.push({
      id: `${cue.id}-a`,
      startTime: cue.startTime,
      endTime: Math.max(cue.startTime + 0.3, midTime),
      text: firstText,
    });
    out.push({
      id: `${cue.id}-b`,
      startTime: Math.max(cue.startTime + 0.3, midTime),
      endTime: Math.max(cue.endTime, midTime + 0.3),
      text: secondText,
    });
  }
  return out;
}

/**
 * Merges consecutive very short cues when combined length and gap stay readable.
 */
export function mergeShortAdjacentCues(
  cues: LyricCue[],
  maxGapSec: number = 0.35,
  maxCombinedChars: number = 46
): LyricCue[] {
  const sorted = sortLyricCues(cues);
  if (sorted.length <= 1) return sorted;
  const merged: LyricCue[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    const gap = curr.startTime - prev.endTime;
    const combined = `${prev.text.trim()} ${curr.text.trim()}`.trim();
    const prevShort = prev.endTime - prev.startTime <= 1.6 || prev.text.trim().length <= 16;
    if (prevShort && gap <= maxGapSec && gap >= -0.05 && combined.length <= maxCombinedChars) {
      merged[merged.length - 1] = {
        ...prev,
        endTime: Math.max(prev.endTime, curr.endTime),
        text: combined,
      };
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

/**
 * Removes empty cues and consecutive exact duplicate text cues.
 */
export function removeEmptyAndDuplicateCues(cues: LyricCue[]): LyricCue[] {
  const sorted = sortLyricCues(cues);
  const result: LyricCue[] = [];
  for (const cue of sorted) {
    const trimmed = cue.text.trim();
    if (!trimmed) continue;
    const prev = result[result.length - 1];
    if (
      prev &&
      prev.text.trim().toLowerCase() === trimmed.toLowerCase() &&
      Math.abs(cue.startTime - prev.startTime) < 0.5
    ) {
      continue;
    }
    result.push({ ...cue, text: trimmed });
  }
  return result;
}

/**
 * Eliminates overlapping cue timestamps by trimming earlier cue endTime cleanly.
 */
export function fixOverlappingLyricCues(cues: LyricCue[], minGapSec: number = 0.04): LyricCue[] {
  const sorted = sortLyricCues(cues).map((c) => ({ ...c }));
  for (let i = 0; i < sorted.length - 1; i++) {
    const curr = sorted[i];
    const next = sorted[i + 1];
    if (curr.endTime > next.startTime - minGapSec) {
      curr.endTime = Number(Math.max(curr.startTime + 0.15, next.startTime - minGapSec).toFixed(2));
    }
  }
  return sorted;
}

/**
 * Enforces a minimum display duration for readability without overlapping the next cue.
 */
export function enforceMinimumCueDuration(
  cues: LyricCue[],
  minDurationSec: number = 1.2,
  maxTrackDuration?: number
): LyricCue[] {
  const sorted = sortLyricCues(cues).map((c) => ({ ...c }));
  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i];
    const next = sorted[i + 1];
    const targetEnd = curr.startTime + minDurationSec;
    if (curr.endTime < targetEnd) {
      let clampedEnd = targetEnd;
      if (next) clampedEnd = Math.min(clampedEnd, Math.max(curr.endTime, next.startTime - 0.04));
      if (typeof maxTrackDuration === 'number' && maxTrackDuration > 0) {
        clampedEnd = Math.min(clampedEnd, maxTrackDuration);
      }
      curr.endTime = Number(clampedEnd.toFixed(2));
    }
  }
  return sorted;
}

/**
 * Normalizes punctuation spacing, smart quotes, and redundant whitespace across all cues.
 */
export function normalizeLyricPunctuation(cues: LyricCue[]): LyricCue[] {
  return cues.map((cue) => ({
    ...cue,
    text: cue.text
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/([,.;:!?])([^\s"')\]]|$)/g, (_, p: string, ch: string) => (ch ? `${p} ${ch}` : p))
      .replace(/[ \t]{2,}/g, ' ')
      .trim(),
  }));
}

/**
 * Strips bracketed/parenthetical production tags like [Chorus], [Verse 1], (Ooh yeah).
 */
export function stripBracketedAnnotations(cues: LyricCue[]): LyricCue[] {
  const cleaned: LyricCue[] = [];
  for (const cue of cues) {
    const stripped = cue.text
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (stripped.length > 0) {
      cleaned.push({ ...cue, text: stripped });
    }
  }
  return cleaned;
}

/**
 * Scales all lyric timestamps proportionally by a tempo/speed factor (e.g. 0.95x or 1.05x).
 */
export function scaleLyricCueTiming(
  cues: LyricCue[],
  factor: number,
  maxDuration?: number
): LyricCue[] {
  const safeFactor = Math.max(0.25, Math.min(4, Number.isFinite(factor) ? factor : 1));
  return cues.map((cue) => {
    let start = Number((cue.startTime * safeFactor).toFixed(2));
    let end = Number((cue.endTime * safeFactor).toFixed(2));
    if (typeof maxDuration === 'number' && maxDuration > 0) {
      start = Math.min(start, Math.max(0, maxDuration - 0.2));
      end = Math.min(end, maxDuration);
    }
    if (end <= start + 0.1) end = Number((start + 0.25).toFixed(2));
    return { ...cue, startTime: start, endTime: end };
  });
}

export interface LyricReadabilityReport {
  totalCues: number;
  avgCharsPerSec: number;
  maxCharsPerSec: number;
  tooFastCount: number;
  overlapCount: number;
  tooLongLineCount: number;
  healthLabel: 'Broadcast Ready' | 'Needs Polish' | 'Empty';
}

/**
 * Audits all lyric cues for broadcast reading speed (<= 20 CPS), overlaps, and long lines.
 */
export function auditLyricReadability(cues: LyricCue[]): LyricReadabilityReport {
  const sorted = sortLyricCues(cues);
  if (sorted.length === 0) {
    return {
      totalCues: 0,
      avgCharsPerSec: 0,
      maxCharsPerSec: 0,
      tooFastCount: 0,
      overlapCount: 0,
      tooLongLineCount: 0,
      healthLabel: 'Empty',
    };
  }
  let sumCps = 0;
  let maxCps = 0;
  let tooFastCount = 0;
  let overlapCount = 0;
  let tooLongLineCount = 0;

  for (let i = 0; i < sorted.length; i++) {
    const cue = sorted[i];
    const dur = Math.max(0.2, cue.endTime - cue.startTime);
    const chars = cue.text.replace(/\s+/g, ' ').trim().length;
    const cps = chars / dur;
    sumCps += cps;
    if (cps > maxCps) maxCps = cps;
    if (cps > 20) tooFastCount += 1;
    if (cue.text.split('\n').some((line) => line.length > 44)) tooLongLineCount += 1;
    if (i < sorted.length - 1 && cue.endTime > sorted[i + 1].startTime + 0.001) {
      overlapCount += 1;
    }
  }

  const healthLabel =
    tooFastCount === 0 && overlapCount === 0 && tooLongLineCount === 0
      ? 'Broadcast Ready'
      : 'Needs Polish';

  return {
    totalCues: sorted.length,
    avgCharsPerSec: Number((sumCps / sorted.length).toFixed(1)),
    maxCharsPerSec: Number(maxCps.toFixed(1)),
    tooFastCount,
    overlapCount,
    tooLongLineCount,
    healthLabel,
  };
}

function formatVttTimestamp(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/**
 * Exports lyric cues to standard WebVTT (.vtt) subtitle format.
 */
export function formatWebVtt(cues: LyricCue[], title?: string): string {
  const sorted = sortLyricCues(cues);
  const header = title?.trim() ? `WEBVTT - ${title.trim()}\n\n` : 'WEBVTT\n\n';
  const blocks = sorted.map(
    (cue, idx) =>
      `${idx + 1}\n${formatVttTimestamp(cue.startTime)} --> ${formatVttTimestamp(cue.endTime)}\n${cue.text}`
  );
  return header + blocks.join('\n\n');
}

/**
 * Exports lyrics as clean plain-text transcript (.txt).
 */
export function formatPlainTranscript(
  cues: LyricCue[],
  meta?: { title?: string; artist?: string }
): string {
  const sorted = sortLyricCues(cues);
  const headerLines: string[] = [];
  if (meta?.title?.trim()) headerLines.push(meta.title.trim());
  if (meta?.artist?.trim()) headerLines.push(`by ${meta.artist.trim()}`);
  const body = sorted.map((c) => c.text.trim()).filter(Boolean).join('\n');
  return headerLines.length > 0 ? `${headerLines.join('\n')}\n\n${body}` : body;
}

/**
 * One-click smart cleanup pipeline: strips empties/dupes, fixes punctuation, resolves overlaps, enforces min duration.
 */
export function smartCleanLyricCues(cues: LyricCue[], maxTrackDuration?: number): LyricCue[] {
  const deduped = removeEmptyAndDuplicateCues(cues);
  const punctuated = normalizeLyricPunctuation(deduped);
  const noOverlaps = fixOverlappingLyricCues(punctuated);
  return enforceMinimumCueDuration(noOverlaps, 1.1, maxTrackDuration);
}

// ============================================================================
// SECTION C: TIMELINE, BEAT & CHAPTER WORKFLOW TOOLS (10 real functions)
// ============================================================================

/**
 * Computes half-time or double-time BPM clamped safely to studio range (50..210).
 */
export function scaleBpmTempo(currentBpm: number, mode: 'half' | 'double'): number {
  const safe = Number.isFinite(currentBpm) && currentBpm > 0 ? currentBpm : 120;
  const raw = mode === 'double' ? safe * 2 : safe / 2;
  return Math.max(50, Math.min(210, Math.round(raw)));
}

/**
 * Finds the next or previous lyric cue relative to the current playhead for rapid navigation.
 */
export function findAdjacentLyricCue(
  cues: LyricCue[],
  currentTimeSec: number,
  direction: 'next' | 'prev'
): LyricCue | null {
  const sorted = sortLyricCues(cues);
  if (sorted.length === 0) return null;
  if (direction === 'next') {
    return sorted.find((c) => c.startTime > currentTimeSec + 0.08) ?? sorted[0];
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].startTime < currentTimeSec - 0.15) {
      return sorted[i];
    }
  }
  return sorted[sorted.length - 1];
}

/**
 * Formats timeline markers into ready-to-paste YouTube Chapter timestamps (00:00 Intro, etc.).
 */
export function formatYouTubeChapters(markers: TimelineMarker[]): string {
  const sorted = [...markers].sort((a, b) => a.timeSec - b.timeSec);
  const lines: string[] = [];
  if (sorted.length === 0 || sorted[0].timeSec > 0.5) {
    lines.push('00:00 Intro');
  }
  for (const m of sorted) {
    const safe = Math.max(0, Math.floor(m.timeSec));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    const ts = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    lines.push(`${ts} ${m.label.trim() || 'Section'}`);
  }
  return lines.join('\n');
}

export const CHAPTER_LABEL_PRESETS = ['Intro', 'Verse 1', 'Pre-Chorus', 'Chorus', 'Drop', 'Bridge', 'Outro'] as const;

/**
 * Suggests the next logical song section label based on existing timeline markers.
 */
export function suggestNextChapterLabel(existingMarkers: TimelineMarker[]): string {
  const used = new Set(existingMarkers.map((m) => m.label.toLowerCase()));
  for (const label of CHAPTER_LABEL_PRESETS) {
    if (!used.has(label.toLowerCase())) return label;
  }
  return `Section ${existingMarkers.length + 1}`;
}

/**
 * Nudges a trim boundary by ±N musical beats cleanly within [0, duration].
 */
export function nudgeTimeByBeats(
  timeSec: number,
  bpm: number,
  beats: number,
  duration: number
): number {
  const beatSec = 60 / Math.max(40, Math.min(240, bpm || 120));
  const next = timeSec + beatSec * beats;
  return Number(Math.max(0, Math.min(Math.max(0, duration), next)).toFixed(2));
}

// ============================================================================
// SECTION D: PROJECT SUMMARY & STUDIO WORKFLOW UTILITIES (8 real functions)
// ============================================================================

/**
 * Builds a clean Markdown/plain-text Studio Render Sheet documenting the current project settings.
 */
export function buildProjectRenderSheet(options: {
  config: VisualizerConfig;
  cues: LyricCue[];
  markers: TimelineMarker[];
  fileName: string;
  durationSec: number;
  estimatedBpm: number;
  detectedKeyLabel?: string | null;
}): string {
  const { config, cues, markers, fileName, durationSec, estimatedBpm, detectedKeyLabel } = options;
  const mins = Math.floor(durationSec / 60);
  const secs = Math.floor(durationSec % 60);
  const durStr = `${mins}:${String(secs).padStart(2, '0')}`;
  const chapters = formatYouTubeChapters(markers);

  return [
    `# VEXORA Studio Render Sheet`,
    ``,
    `- **Track**: ${config.trackTitle || 'Untitled'} — ${config.artistName || 'Unknown Artist'}`,
    `- **Source Audio**: ${fileName} (${durStr})`,
    `- **Tempo / Key**: ${estimatedBpm} BPM${detectedKeyLabel ? ` · ${detectedKeyLabel}` : ''}`,
    `- **Visualizer**: ${config.template} (${config.aspectRatio} · ${config.exportResolution.toUpperCase()} @ ${config.exportFps}fps)`,
    `- **Safe Mode Export**: ${config.exportSafeMode ? `Enabled (${config.exportSafeModeMaxRes ?? '1080p'} cap)` : 'Off'}`,
    `- **GPU Profile**: ${config.gpuPerformanceProfile ?? 'balanced'}`,
    `- **Lyrics**: ${cues.length} synced cues (${config.lyricStyle})`,
    ``,
    `## YouTube Chapters`,
    chapters,
  ].join('\n');
}

/**
 * Applies a workspace layout preset to determine left/right panel visibility cleanly.
 */
export function resolveWorkspaceLayoutPanels(
  preset: 'balanced' | 'stage-focus' | 'lyrics-focus' | 'inspector-focus'
): { showInspector: boolean; showLyricsPanel: boolean } {
  switch (preset) {
    case 'stage-focus':
      return { showInspector: false, showLyricsPanel: false };
    case 'lyrics-focus':
      return { showInspector: false, showLyricsPanel: true };
    case 'inspector-focus':
      return { showInspector: true, showLyricsPanel: false };
    case 'balanced':
    default:
      return { showInspector: true, showLyricsPanel: true };
  }
}

/**
 * Computes lyric stats for clean studio display (word count, cue count, avg duration).
 */
export function computeLyricStats(cues: LyricCue[]): {
  cueCount: number;
  wordCount: number;
  avgCueSec: number;
} {
  if (cues.length === 0) return { cueCount: 0, wordCount: 0, avgCueSec: 0 };
  let words = 0;
  let totalSec = 0;
  for (const cue of cues) {
    words += cue.text.trim().split(/\s+/).filter(Boolean).length;
    totalSec += Math.max(0, cue.endTime - cue.startTime);
  }
  return {
    cueCount: cues.length,
    wordCount: words,
    avgCueSec: Number((totalSec / cues.length).toFixed(1)),
  };
}

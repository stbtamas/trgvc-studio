import {
  applyPhotoPresetWithStrength,
  DEFAULT_PHOTO_DEVELOP_SETTINGS,
  normalizePhotoDevelopSettings,
  PHOTO_LUT_PRESETS,
  type PhotoDevelopSettings,
  type PhotoLutPreset,
} from './photoEditorEngine';

export type QuickFilterCategoryId = 'all' | 'film' | 'monochrome' | 'hdr' | 'cinema';

export interface QuickFilterPreset {
  id: string;
  name: string;
  category: Exclude<QuickFilterCategoryId, 'all'>;
  subtitle: string;
  accentHex: string;
  /** Lightweight CSS filter used for instant live thumbnail and drag-hover previews */
  cssPreviewFilter: string;
  /** Optional subtle color-wash overlay for thumbnail tint realism */
  tintOverlayCss?: string;
  /** Full non-destructive pixel grading LUT definition */
  lutPreset: PhotoLutPreset;
}

export const QUICK_FILTER_DRAG_MIME = 'application/x-vexora-quick-filter';
export const QUICK_FILTER_TEXT_PREFIX = 'vexora-quick-filter:';

export const QUICK_FILTER_CATEGORIES: ReadonlyArray<{
  id: QuickFilterCategoryId;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'film', label: 'Film' },
  { id: 'monochrome', label: 'B&W' },
  { id: 'hdr', label: 'HDR' },
  { id: 'cinema', label: 'Cinema' },
];

export const QUICK_FILTER_PRESETS: ReadonlyArray<QuickFilterPreset> = [
  {
    id: 'quick-vintage-film',
    name: 'Vintage Film',
    category: 'film',
    subtitle: 'Warm 35mm matte blacks & organic grain',
    accentHex: '#d99b43',
    cssPreviewFilter: 'sepia(0.28) contrast(0.94) saturate(0.92) brightness(1.04)',
    tintOverlayCss:
      'linear-gradient(135deg, rgba(245, 180, 90, 0.16) 0%, rgba(18, 72, 74, 0.2) 100%)',
    lutPreset: {
      id: 'quick-vintage-film',
      name: 'Vintage Film',
      category: 'analog-film',
      subtitle: 'Warm 35mm matte blacks & organic grain',
      accentHex: '#d99b43',
      patch: {
        exposureEv: 0.08,
        temperature: 18,
        tint: 5,
        contrast: 8,
        highlights: -20,
        shadows: 18,
        blacks: 20,
        saturation: -10,
        vibrance: 12,
        toneCurve: 'matte-film',
        shadowTintHex: '#134e4a',
        shadowTintAmount: 20,
        highlightTintHex: '#fde68a',
        highlightTintAmount: 22,
        grain: 28,
        vignette: -20,
      },
    },
  },
  {
    id: 'quick-bw-contrast',
    name: 'B&W Contrast',
    category: 'monochrome',
    subtitle: 'Punchy silver-gelatin monochrome & crisp blacks',
    accentHex: '#e2e8f0',
    cssPreviewFilter: 'grayscale(1) contrast(1.36) brightness(0.98)',
    lutPreset: {
      id: 'quick-bw-contrast',
      name: 'B&W Contrast',
      category: 'monochrome',
      subtitle: 'Punchy silver-gelatin monochrome & crisp blacks',
      accentHex: '#e2e8f0',
      patch: {
        bwMode: true,
        contrast: 36,
        highlights: -8,
        shadows: -6,
        whites: 18,
        blacks: -18,
        clarity: 32,
        sharpen: 22,
        grain: 16,
        toneCurve: 's-curve',
        vignette: -18,
      },
    },
  },
  {
    id: 'quick-vivid-hdr',
    name: 'Vivid HDR',
    category: 'hdr',
    subtitle: 'Recovered skies, open shadows & crisp color pop',
    accentHex: '#2f8bff',
    cssPreviewFilter: 'contrast(1.18) saturate(1.42) brightness(1.04)',
    lutPreset: {
      id: 'quick-vivid-hdr',
      name: 'Vivid HDR',
      category: 'social-crisp',
      subtitle: 'Recovered skies, open shadows & crisp color pop',
      accentHex: '#2f8bff',
      patch: {
        exposureEv: 0.08,
        contrast: 20,
        highlights: -46,
        shadows: 44,
        whites: 14,
        blacks: -8,
        vibrance: 36,
        saturation: 12,
        clarity: 30,
        dehaze: 22,
        sharpen: 26,
      },
    },
  },
  {
    id: 'quick-cinema-teal-amber',
    name: 'Teal & Amber',
    category: 'cinema',
    subtitle: '35mm anamorphic split-tone cinema grade',
    accentHex: '#2ec4b6',
    cssPreviewFilter: 'contrast(1.15) saturate(1.16) hue-rotate(-6deg)',
    tintOverlayCss:
      'linear-gradient(135deg, rgba(255, 159, 28, 0.16) 0%, rgba(15, 76, 92, 0.24) 100%)',
    lutPreset: {
      id: 'quick-cinema-teal-amber',
      name: 'Teal & Amber',
      category: 'cinema',
      subtitle: '35mm anamorphic split-tone cinema grade',
      accentHex: '#2ec4b6',
      patch: {
        contrast: 20,
        highlights: -18,
        shadows: 12,
        vibrance: 20,
        clarity: 18,
        toneCurve: 's-curve',
        shadowTintHex: '#0f4c5c',
        shadowTintAmount: 30,
        highlightTintHex: '#ff9f1c',
        highlightTintAmount: 24,
        vignette: -18,
      },
    },
  },
  {
    id: 'quick-golden-hour',
    name: 'Golden Hour',
    category: 'film',
    subtitle: 'Sun-kissed highlight halation & warm glow',
    accentHex: '#f59e0b',
    cssPreviewFilter: 'sepia(0.24) saturate(1.28) brightness(1.07) contrast(1.04)',
    tintOverlayCss:
      'linear-gradient(180deg, rgba(251, 191, 36, 0.18) 0%, rgba(180, 83, 9, 0.1) 100%)',
    lutPreset: {
      id: 'quick-golden-hour',
      name: 'Golden Hour',
      category: 'portrait',
      subtitle: 'Sun-kissed highlight halation & warm glow',
      accentHex: '#f59e0b',
      patch: {
        exposureEv: 0.14,
        temperature: 26,
        tint: 6,
        highlights: -22,
        shadows: 26,
        vibrance: 22,
        halation: 20,
        highlightTintHex: '#fbbf24',
        highlightTintAmount: 20,
      },
    },
  },
  {
    id: 'quick-noir-matte',
    name: 'Noir Matte',
    category: 'monochrome',
    subtitle: 'Low-key darkroom shadows & velvet silver roll-off',
    accentHex: '#94a3b8',
    cssPreviewFilter: 'grayscale(0.95) contrast(1.24) brightness(0.86)',
    lutPreset: {
      id: 'quick-noir-matte',
      name: 'Noir Matte',
      category: 'monochrome',
      subtitle: 'Low-key darkroom shadows & velvet silver roll-off',
      accentHex: '#94a3b8',
      patch: {
        bwMode: true,
        exposureEv: -0.14,
        contrast: 30,
        blacks: 10,
        highlights: -14,
        toneCurve: 'low-key',
        shadowTintHex: '#1e293b',
        shadowTintAmount: 22,
        grain: 22,
        vignette: -30,
      },
    },
  },
  {
    id: 'quick-cyber-neon',
    name: 'Cyber Nocturne',
    category: 'cinema',
    subtitle: 'Electric violet shadows & cyan rim halation',
    accentHex: '#8b5cf6',
    cssPreviewFilter: 'contrast(1.22) saturate(1.36) hue-rotate(12deg)',
    tintOverlayCss:
      'linear-gradient(135deg, rgba(56, 189, 248, 0.18) 0%, rgba(109, 40, 217, 0.24) 100%)',
    lutPreset: {
      id: 'quick-cyber-neon',
      name: 'Cyber Nocturne',
      category: 'cinema',
      subtitle: 'Electric violet shadows & cyan rim halation',
      accentHex: '#8b5cf6',
      patch: {
        exposureEv: -0.06,
        contrast: 24,
        highlights: 6,
        shadows: -8,
        vibrance: 30,
        clarity: 24,
        halation: 22,
        chromaticShift: 18,
        toneCurve: 's-curve',
        shadowTintHex: '#4c1d95',
        shadowTintAmount: 32,
        highlightTintHex: '#38bdf8',
        highlightTintAmount: 26,
        vignette: -22,
      },
    },
  },
  {
    id: 'quick-clean-studio',
    name: 'Clean Studio',
    category: 'hdr',
    subtitle: 'True-to-life keylight exposure & razor micro-detail',
    accentHex: '#38bdf8',
    cssPreviewFilter: 'brightness(1.06) contrast(1.08) saturate(1.06)',
    lutPreset: {
      id: 'quick-clean-studio',
      name: 'Clean Studio',
      category: 'social-crisp',
      subtitle: 'True-to-life keylight exposure & razor micro-detail',
      accentHex: '#38bdf8',
      patch: {
        exposureEv: 0.12,
        contrast: 12,
        highlights: -16,
        shadows: 20,
        whites: 10,
        vibrance: 14,
        clarity: 20,
        sharpen: 24,
      },
    },
  },
];

export function serializeQuickFilterDragPayload(presetId: string): string {
  return `${QUICK_FILTER_TEXT_PREFIX}${presetId}`;
}

export function resolveLutPresetById(presetId: string | null | undefined): PhotoLutPreset | null {
  if (!presetId) return null;
  const quick = QUICK_FILTER_PRESETS.find((item) => item.id === presetId);
  if (quick) return quick.lutPreset;
  return PHOTO_LUT_PRESETS.find((item) => item.id === presetId) ?? null;
}

export function findQuickFilterById(
  presetId: string | null | undefined
): QuickFilterPreset | null {
  if (!presetId) return null;
  return QUICK_FILTER_PRESETS.find((item) => item.id === presetId) ?? null;
}

export function parseQuickFilterDragPayload(
  raw: string | null | undefined
): PhotoLutPreset | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const id = trimmed.startsWith(QUICK_FILTER_TEXT_PREFIX)
    ? trimmed.slice(QUICK_FILTER_TEXT_PREFIX.length)
    : trimmed;
  return resolveLutPresetById(id);
}

export function filterQuickPresetsByCategory(
  category: QuickFilterCategoryId
): ReadonlyArray<QuickFilterPreset> {
  if (category === 'all') return QUICK_FILTER_PRESETS;
  return QUICK_FILTER_PRESETS.filter((preset) => preset.category === category);
}

/**
 * Applies a Quick Filter (or any PhotoLutPreset ID) onto the current develop settings
 * while preserving crop, orientation, frames, and branding overlays.
 */
export function applyQuickFilterToSettings(
  current: PhotoDevelopSettings,
  presetId: string,
  strengthPct = 100
): PhotoDevelopSettings | null {
  const lut = resolveLutPresetById(presetId);
  if (!lut) return null;
  return applyPhotoPresetWithStrength(current, lut, strengthPct);
}

/**
 * Clears active color/tone/FX filter adjustments back to neutral while preserving
 * framing, rotation, flip, crop aspect, border frames, and watermark settings.
 */
export function clearQuickFilterFromSettings(
  current: PhotoDevelopSettings
): PhotoDevelopSettings {
  return normalizePhotoDevelopSettings({
    ...DEFAULT_PHOTO_DEVELOP_SETTINGS,
    rotateQuarterTurns: current.rotateQuarterTurns,
    straightenDeg: current.straightenDeg,
    flipX: current.flipX,
    flipY: current.flipY,
    cropAspect: current.cropAspect,
    zoomCrop: current.zoomCrop,
    frameStyle: current.frameStyle,
    trgvcWatermark: current.trgvcWatermark,
    trgvcWatermarkPosition: current.trgvcWatermarkPosition,
    trgvcWatermarkOpacity: current.trgvcWatermarkOpacity,
    textOverlay: { ...current.textOverlay },
    activePresetId: null,
    presetStrength: 100,
  });
}

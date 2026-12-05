export type PhotoToneCurveId =
  | 'linear'
  | 's-curve'
  | 'matte-film'
  | 'high-key'
  | 'low-key'
  | 'cinema-rolloff';

export type PhotoCropAspectId = 'free' | '1:1' | '16:9' | '9:16' | '4:5' | '4:3' | '21:9';

export type PhotoFrameStyleId =
  | 'none'
  | 'gallery-white'
  | 'cinema-letterbox'
  | 'vinyl-sleeve'
  | 'keyline';

export type TrgvcWatermarkPosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'center-crest';

export interface PhotoTextOverlaySettings {
  enabled: boolean;
  title: string;
  subtitle: string;
  position: 'bottom-left' | 'center' | 'top-left';
  color: string;
  sizePct: number;
  scrim: boolean;
}

export interface SpotHealPoint {
  id: string;
  /** Normalized 0..1 coordinates on transformed image */
  xNorm: number;
  yNorm: number;
  radiusNorm: number;
}

export type PhotoBlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'color-dodge'
  | 'difference'
  | 'luminosity';

export interface PhotoTextLayer {
  id: string;
  name: string;
  text: string;
  xNorm: number; // 0..1 center X
  yNorm: number; // 0..1 center Y
  fontFamily: string;
  fontSizePx: number; // relative to 1080p reference height
  fontWeight: 400 | 600 | 700 | 800 | 900;
  italic: boolean;
  color: string;
  strokeColor: string;
  strokeWidth: number; // 0..16
  shadowBlur: number; // 0..40
  shadowColor: string;
  letterSpacing: number; // -4..24
  opacity: number; // 0.05..1
  rotationDeg: number; // -180..180
  align: 'left' | 'center' | 'right';
  bgEnabled: boolean;
  bgColor: string;
  bgOpacity: number; // 0..1
  blendMode: PhotoBlendMode;
  visible: boolean;
  locked: boolean;
}

export type PhotoShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow';

export interface PhotoShapeLayer {
  id: string;
  name: string;
  shape: PhotoShapeKind;
  xNorm: number; // 0..1 center X
  yNorm: number; // 0..1 center Y
  widthNorm: number; // 0.02..1
  heightNorm: number; // 0.02..1
  fillColor: string;
  fillOpacity: number; // 0..1
  strokeColor: string;
  strokeWidth: number; // 0..24
  cornerRadius: number; // 0..100
  rotationDeg: number; // -180..180
  opacity: number; // 0.05..1
  blendMode: PhotoBlendMode;
  visible: boolean;
  locked: boolean;
}

export type BrushStrokeMode = 'brush' | 'eraser' | 'dodge' | 'burn';

export interface BrushStrokeItem {
  id: string;
  mode?: BrushStrokeMode;
  color: string;
  sizeNorm: number;
  opacity: number;
  hardness?: number; // 0..1
  points: Array<{ xNorm: number; yNorm: number }>;
}

export interface PhotoDevelopSettings {
  // Light & Tone
  exposureEv: number; // -2.5 .. +2.5
  contrast: number; // -100 .. +100
  highlights: number; // -100 .. +100
  shadows: number; // -100 .. +100
  whites: number; // -100 .. +100
  blacks: number; // -100 .. +100

  // Photoshop Levels
  levelsBlack?: number; // 0 .. 120
  levelsGamma?: number; // 0.25 .. 3.0
  levelsWhite?: number; // 135 .. 255

  // Color & Presence
  temperature: number; // -100 .. +100
  tint: number; // -100 .. +100
  vibrance: number; // -100 .. +100
  saturation: number; // -100 .. +100
  hueShiftDeg: number; // -180 .. +180
  clarity: number; // 0 .. 100
  dehaze: number; // -50 .. +100

  // RGB Color Balance
  channelRed?: number; // -100 .. +100
  channelGreen?: number; // -100 .. +100
  channelBlue?: number; // -100 .. +100

  // Resolve Color Wheels & Curve
  toneCurve: PhotoToneCurveId;
  shadowTintHex: string;
  shadowTintAmount: number; // 0 .. 100
  highlightTintHex: string;
  highlightTintAmount: number; // 0 .. 100
  bwMode: boolean;

  // Photoshop Creative Filters & Cutout
  duotoneEnabled?: boolean;
  duotoneDarkHex?: string;
  duotoneLightHex?: string;
  invertColors?: boolean;
  posterizeLevels?: number; // 0 = off, 2..16
  thresholdLevel?: number; // 0 = off, 1..255
  gaussianBlur?: number; // 0 .. 25
  bgCutoutEnabled?: boolean;
  bgCutoutColorHex?: string;
  bgCutoutTolerance?: number; // 0 .. 100
  bgCutoutSoftness?: number; // 0 .. 50

  // Detail & Optics FX
  sharpen: number; // 0 .. 100
  denoise: number; // 0 .. 100
  vignette: number; // -100 .. +100
  grain: number; // 0 .. 100
  halation: number; // 0 .. 100
  chromaticShift: number; // 0 .. 100

  // Photoshop Filter Gallery (Stylize, Blur, Analog Leaks)
  pixelateSize?: number; // 0 = off, 2..32 px mosaic blocks
  embossStrength?: number; // 0 .. 100 bas-relief emboss
  solarizeAmount?: number; // 0 .. 100 solarize inversion fold
  sepiaWarmth?: number; // 0 .. 100 archival sepia tone
  crossProcess?: number; // 0 .. 100 E-6 / C-41 film cross-process
  radialBlur?: number; // 0 .. 100 radial zoom blur
  motionBlur?: number; // 0 .. 100 directional motion blur
  motionBlurAngle?: number; // 0 .. 360 degrees
  lightLeakMode?: 'none' | 'warm' | 'prism' | 'vintage';
  lightLeakStrength?: number; // 0 .. 100

  // Geometry & Crop
  rotateQuarterTurns: 0 | 1 | 2 | 3;
  straightenDeg: number; // -15 .. +15
  flipX: boolean;
  flipY: boolean;
  cropAspect: PhotoCropAspectId;
  zoomCrop: number; // 1.0 .. 2.5

  // Frame, Branding & Overlays
  frameStyle: PhotoFrameStyleId;
  trgvcWatermark: boolean;
  trgvcWatermarkPosition: TrgvcWatermarkPosition;
  trgvcWatermarkOpacity: number; // 0.1 .. 1.0
  textOverlay: PhotoTextOverlaySettings;

  // Preset reference
  activePresetId: string | null;
  presetStrength: number; // 0 .. 150
}

export type PhotoPresetCategory =
  | 'cinema'
  | 'portrait'
  | 'cover-art'
  | 'analog-film'
  | 'monochrome'
  | 'social-crisp';

export interface PhotoLutPreset {
  id: string;
  name: string;
  category: PhotoPresetCategory;
  subtitle: string;
  accentHex: string;
  patch: Partial<PhotoDevelopSettings>;
}

export interface PhotoHistogramResult {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
  shadowClipPct: number;
  highlightClipPct: number;
  meanLuma: number;
}

export const DEFAULT_PHOTO_DEVELOP_SETTINGS: PhotoDevelopSettings = {
  exposureEv: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  levelsBlack: 0,
  levelsGamma: 1,
  levelsWhite: 255,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  hueShiftDeg: 0,
  clarity: 0,
  dehaze: 0,
  channelRed: 0,
  channelGreen: 0,
  channelBlue: 0,
  toneCurve: 'linear',
  shadowTintHex: '#1d3557',
  shadowTintAmount: 0,
  highlightTintHex: '#ffb703',
  highlightTintAmount: 0,
  bwMode: false,
  duotoneEnabled: false,
  duotoneDarkHex: '#0f172a',
  duotoneLightHex: '#38bdf8',
  invertColors: false,
  posterizeLevels: 0,
  thresholdLevel: 0,
  gaussianBlur: 0,
  bgCutoutEnabled: false,
  bgCutoutColorHex: '#090d1a',
  bgCutoutTolerance: 22,
  bgCutoutSoftness: 12,
  sharpen: 0,
  denoise: 0,
  vignette: 0,
  grain: 0,
  halation: 0,
  chromaticShift: 0,
  pixelateSize: 0,
  embossStrength: 0,
  solarizeAmount: 0,
  sepiaWarmth: 0,
  crossProcess: 0,
  radialBlur: 0,
  motionBlur: 0,
  motionBlurAngle: 0,
  lightLeakMode: 'none',
  lightLeakStrength: 0,
  rotateQuarterTurns: 0,
  straightenDeg: 0,
  flipX: false,
  flipY: false,
  cropAspect: 'free',
  zoomCrop: 1,
  frameStyle: 'none',
  trgvcWatermark: false,
  trgvcWatermarkPosition: 'bottom-right',
  trgvcWatermarkOpacity: 0.85,
  textOverlay: {
    enabled: false,
    title: 'NOCTURNE',
    subtitle: 'TRGVC STUDIO EDITION',
    position: 'bottom-left',
    color: '#ffffff',
    sizePct: 100,
    scrim: true,
  },
  activePresetId: null,
  presetStrength: 100,
};

export const PHOTO_PRESET_CATEGORIES: Array<{ id: PhotoPresetCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Looks' },
  { id: 'cinema', label: 'Cinema & Resolve' },
  { id: 'cover-art', label: 'Album & Cover Art' },
  { id: 'portrait', label: 'Portrait & Studio' },
  { id: 'analog-film', label: 'Analog 35mm' },
  { id: 'monochrome', label: 'B&W Fine Art' },
  { id: 'social-crisp', label: 'Social & HDR' },
];

export interface PhotoshopFilterGalleryPreset {
  id: string;
  name: string;
  group: 'Blur' | 'Stylize' | 'Analog' | 'Pixelate';
  description: string;
  patch: Partial<PhotoDevelopSettings>;
}

export const PHOTOSHOP_FILTER_GALLERY_PRESETS: readonly PhotoshopFilterGalleryPreset[] = [
  {
    id: 'ps-fg-anamorphic-burn',
    name: '35mm Film Burn',
    group: 'Analog',
    description: 'Warm amber reel light leak + subtle halation & grain.',
    patch: { lightLeakMode: 'warm', lightLeakStrength: 62, halation: 34, grain: 22, sepiaWarmth: 12 },
  },
  {
    id: 'ps-fg-prism-flare',
    name: 'Cyber Prism Leak',
    group: 'Analog',
    description: 'Spectral cyan/magenta prism wash + optical chromatic shift.',
    patch: { lightLeakMode: 'prism', lightLeakStrength: 58, chromaticShift: 36, contrast: 14 },
  },
  {
    id: 'ps-fg-cross-process',
    name: 'Cross-Process 90s',
    group: 'Analog',
    description: 'Classic E-6 slide film developed in C-41 chemistry.',
    patch: { crossProcess: 72, contrast: 16, grain: 18, vignette: -22 },
  },
  {
    id: 'ps-fg-radial-zoom',
    name: 'Radial Zoom Focus',
    group: 'Blur',
    description: 'Center-locked radial action blur pulling focus inward.',
    patch: { radialBlur: 48, vignette: -28, clarity: 18 },
  },
  {
    id: 'ps-fg-motion-pan',
    name: 'Motion Pan Streak',
    group: 'Blur',
    description: 'Horizontal high-speed camera panning shutter blur.',
    patch: { motionBlur: 44, motionBlurAngle: 0, contrast: 10 },
  },
  {
    id: 'ps-fg-emboss-relief',
    name: 'Bas-Relief Emboss',
    group: 'Stylize',
    description: 'Sculpted Photoshop metallic bas-relief surface depth.',
    patch: { embossStrength: 78, contrast: 18, saturation: -45 },
  },
  {
    id: 'ps-fg-solarize',
    name: 'Electric Solarize',
    group: 'Stylize',
    description: 'Darkroom Sabattier tonal inversion for bold album covers.',
    patch: { solarizeAmount: 75, contrast: 22, saturation: 20 },
  },
  {
    id: 'ps-fg-mosaic-pop',
    name: '8-Bit Mosaic Grid',
    group: 'Pixelate',
    description: 'Crisp Photoshop Filter > Pixelate > Mosaic graphic blocks.',
    patch: { pixelateSize: 10, contrast: 14, saturation: 18 },
  },
];

export const PHOTO_LUT_PRESETS: PhotoLutPreset[] = [
  // Cinema & Resolve (6)
  {
    id: 'resolve-teal-orange',
    name: 'Resolve Teal & Amber',
    category: 'cinema',
    subtitle: 'Blockbuster 35mm split grade',
    accentHex: '#2ec4b6',
    patch: {
      contrast: 18,
      highlights: -18,
      shadows: 14,
      vibrance: 18,
      clarity: 16,
      toneCurve: 's-curve',
      shadowTintHex: '#0f4c5c',
      shadowTintAmount: 28,
      highlightTintHex: '#ff9f1c',
      highlightTintAmount: 22,
      vignette: -18,
    },
  },
  {
    id: 'arri-logc-clean',
    name: 'ARRI Alexa Natural 709',
    category: 'cinema',
    subtitle: 'Soft highlight roll-off & true skin',
    accentHex: '#4ea8de',
    patch: {
      exposureEv: 0.1,
      contrast: 8,
      highlights: -26,
      shadows: 18,
      whites: -6,
      vibrance: 10,
      saturation: -4,
      toneCurve: 'cinema-rolloff',
    },
  },
  {
    id: 'trgvc-cyber-nocturne',
    name: 'TRGVC Cyber Nocturne',
    category: 'cinema',
    subtitle: 'Electric violet shadows & cyan rim',
    accentHex: '#8b5cf6',
    patch: {
      exposureEv: -0.08,
      contrast: 24,
      highlights: 8,
      shadows: -8,
      vibrance: 28,
      clarity: 24,
      halation: 18,
      toneCurve: 's-curve',
      shadowTintHex: '#4c1d95',
      shadowTintAmount: 34,
      highlightTintHex: '#38bdf8',
      highlightTintAmount: 26,
      vignette: -24,
    },
  },
  {
    id: 'dune-amber-anamorphic',
    name: 'Desert Anamorphic Gold',
    category: 'cinema',
    subtitle: 'Warm atmospheric dust & deep blacks',
    accentHex: '#eab308',
    patch: {
      temperature: 26,
      tint: 4,
      contrast: 14,
      highlights: -20,
      blacks: -10,
      saturation: -12,
      dehaze: 18,
      toneCurve: 'cinema-rolloff',
      highlightTintHex: '#fbbf24',
      highlightTintAmount: 24,
    },
  },
  {
    id: 'nordic-slate-thriller',
    name: 'Nordic Slate Thriller',
    category: 'cinema',
    subtitle: 'Cool desaturated steel & crisp detail',
    accentHex: '#64748b',
    patch: {
      temperature: -22,
      contrast: 22,
      highlights: -14,
      shadows: -6,
      saturation: -28,
      vibrance: 8,
      clarity: 28,
      vignette: -22,
    },
  },
  {
    id: 'emerald-matrix-night',
    name: 'Neon Rain Matrix',
    category: 'cinema',
    subtitle: 'Deep obsidian shadows & emerald mids',
    accentHex: '#10b981',
    patch: {
      temperature: -8,
      tint: -22,
      contrast: 26,
      blacks: -14,
      highlights: -10,
      toneCurve: 'low-key',
      shadowTintHex: '#064e3b',
      shadowTintAmount: 30,
      halation: 14,
    },
  },

  // Album & Cover Art (6)
  {
    id: 'cover-vinyl-matte',
    name: 'Vinyl Sleeve Matte',
    category: 'cover-art',
    subtitle: 'Lifted velvet blacks & subtle grain',
    accentHex: '#f59e0b',
    patch: {
      contrast: 10,
      blacks: 18,
      highlights: -16,
      vibrance: 16,
      toneCurve: 'matte-film',
      grain: 26,
      vignette: -16,
    },
  },
  {
    id: 'cover-synthwave-chrome',
    name: 'Synthwave Prism Cover',
    category: 'cover-art',
    subtitle: 'Punchy magenta-cyan & prism edge',
    accentHex: '#ec4899',
    patch: {
      contrast: 24,
      tint: 18,
      vibrance: 34,
      clarity: 20,
      chromaticShift: 28,
      halation: 22,
      shadowTintHex: '#701a75',
      shadowTintAmount: 30,
      highlightTintHex: '#22d3ee',
      highlightTintAmount: 24,
    },
  },
  {
    id: 'cover-dark-techno',
    name: 'Warehouse Techno Minimal',
    category: 'cover-art',
    subtitle: 'Crushed industrial contrast & grit',
    accentHex: '#ef4444',
    patch: {
      exposureEv: -0.18,
      contrast: 36,
      blacks: -22,
      whites: 12,
      saturation: -38,
      clarity: 38,
      grain: 32,
      vignette: -30,
    },
  },
  {
    id: 'cover-dream-pop-haze',
    name: 'Dream Pop Halation',
    category: 'cover-art',
    subtitle: 'Pastel highlights & glowing bloom',
    accentHex: '#f472b6',
    patch: {
      exposureEv: 0.18,
      contrast: -12,
      highlights: -20,
      shadows: 26,
      vibrance: 22,
      halation: 36,
      toneCurve: 'high-key',
    },
  },
  {
    id: 'cover-golden-rnb',
    name: 'Velvet R&B Amber',
    category: 'cover-art',
    subtitle: 'Lush warm midtones & smooth skin',
    accentHex: '#d97706',
    patch: {
      temperature: 18,
      tint: 8,
      contrast: 12,
      shadows: 14,
      highlights: -14,
      vibrance: 20,
      denoise: 18,
      vignette: -20,
    },
  },
  {
    id: 'cover-arctic-ambient',
    name: 'Glacial Ambient Minimal',
    category: 'cover-art',
    subtitle: 'Airy cyan-white & crystalline clarity',
    accentHex: '#38bdf8',
    patch: {
      exposureEv: 0.22,
      temperature: -20,
      contrast: 6,
      highlights: -12,
      shadows: 24,
      saturation: -16,
      clarity: 18,
      toneCurve: 'high-key',
    },
  },

  // Portrait & Studio (6)
  {
    id: 'portrait-editorial-clean',
    name: 'Studio Keylight Clean',
    category: 'portrait',
    subtitle: 'Balanced skin luminance & crisp eyes',
    accentHex: '#fb923c',
    patch: {
      exposureEv: 0.12,
      contrast: 10,
      highlights: -18,
      shadows: 18,
      vibrance: 12,
      saturation: -4,
      sharpen: 22,
      denoise: 14,
    },
  },
  {
    id: 'portrait-golden-hour',
    name: 'Golden Hour Backlight',
    category: 'portrait',
    subtitle: 'Sun-kissed rim warmth & lifted shadows',
    accentHex: '#facc15',
    patch: {
      temperature: 22,
      tint: 6,
      exposureEv: 0.15,
      highlights: -24,
      shadows: 28,
      vibrance: 18,
      halation: 14,
    },
  },
  {
    id: 'portrait-rembrandt-drama',
    name: 'Rembrandt Chiaroscuro',
    category: 'portrait',
    subtitle: 'Sculpted studio shadows & rich warmth',
    accentHex: '#b45309',
    patch: {
      exposureEv: -0.08,
      temperature: 10,
      contrast: 24,
      highlights: -10,
      shadows: -12,
      clarity: 18,
      vignette: -26,
      toneCurve: 's-curve',
    },
  },
  {
    id: 'portrait-porcelain-soft',
    name: 'Soft Beauty Diffused',
    category: 'portrait',
    subtitle: 'Gentle contrast & smooth complexion',
    accentHex: '#fda4af',
    patch: {
      exposureEv: 0.16,
      contrast: -10,
      highlights: -16,
      shadows: 22,
      denoise: 34,
      halation: 12,
      toneCurve: 'high-key',
    },
  },
  {
    id: 'portrait-magazine-punch',
    name: 'Editorial Cover Grit',
    category: 'portrait',
    subtitle: 'Micro-contrast & neutral studio grey',
    accentHex: '#94a3b8',
    patch: {
      contrast: 20,
      whites: 10,
      blacks: -8,
      saturation: -14,
      clarity: 30,
      sharpen: 28,
    },
  },
  {
    id: 'portrait-tungsten-club',
    name: 'Backstage VIP Neon',
    category: 'portrait',
    subtitle: 'Balanced club magenta & crisp highlights',
    accentHex: '#c084fc',
    patch: {
      temperature: -10,
      tint: 14,
      contrast: 16,
      highlights: -22,
      shadows: 16,
      vibrance: 24,
    },
  },

  // Analog 35mm Film (6)
  {
    id: 'film-portra-400',
    name: 'Kodak Portra 400',
    category: 'analog-film',
    subtitle: 'Warm pastel tones & organic 35mm grain',
    accentHex: '#f59e0b',
    patch: {
      exposureEv: 0.12,
      temperature: 14,
      tint: 4,
      contrast: 8,
      highlights: -20,
      shadows: 20,
      vibrance: 14,
      toneCurve: 'matte-film',
      grain: 22,
    },
  },
  {
    id: 'film-cinestill-800t',
    name: 'CineStill 800T Tungsten',
    category: 'analog-film',
    subtitle: 'Cool night cinema with red halation glow',
    accentHex: '#ef4444',
    patch: {
      temperature: -18,
      contrast: 18,
      highlights: -12,
      shadows: 10,
      vibrance: 20,
      halation: 38,
      grain: 28,
      shadowTintHex: '#164e63',
      shadowTintAmount: 22,
    },
  },
  {
    id: 'film-fuji-velvia-50',
    name: 'Fuji Velvia 50 Slide',
    category: 'analog-film',
    subtitle: 'Rich landscape saturation & deep blacks',
    accentHex: '#22c55e',
    patch: {
      contrast: 24,
      blacks: -12,
      vibrance: 32,
      saturation: 18,
      dehaze: 14,
      toneCurve: 's-curve',
      grain: 14,
    },
  },
  {
    id: 'film-superia-400',
    name: 'Fuji Superia Everyday',
    category: 'analog-film',
    subtitle: 'Subtle emerald shadows & nostalgic warmth',
    accentHex: '#34d399',
    patch: {
      tint: -8,
      contrast: 12,
      blacks: 10,
      vibrance: 14,
      shadowTintHex: '#14532d',
      shadowTintAmount: 18,
      toneCurve: 'matte-film',
      grain: 24,
    },
  },
  {
    id: 'film-ektar-100',
    name: 'Kodak Ektar 100 Fine',
    category: 'analog-film',
    subtitle: 'Ultra-fine grain & vivid warm primaries',
    accentHex: '#f97316',
    patch: {
      temperature: 12,
      contrast: 20,
      highlights: -14,
      vibrance: 26,
      sharpen: 18,
      grain: 10,
    },
  },
  {
    id: 'film-polaroid-instant',
    name: 'Instant SX-70 Vintage',
    category: 'analog-film',
    subtitle: 'Creamy highlights & faded teal shadows',
    accentHex: '#eab308',
    patch: {
      temperature: 16,
      contrast: -6,
      blacks: 24,
      highlights: -18,
      saturation: -12,
      toneCurve: 'matte-film',
      shadowTintHex: '#134e4a',
      shadowTintAmount: 20,
      highlightTintHex: '#fef08a',
      highlightTintAmount: 22,
      vignette: -22,
      grain: 26,
    },
  },

  // B&W Fine Art (6)
  {
    id: 'bw-ilford-hp5',
    name: 'Ilford HP5 Plus 400',
    category: 'monochrome',
    subtitle: 'Classic documentary B&W & silver grain',
    accentHex: '#e2e8f0',
    patch: {
      bwMode: true,
      contrast: 22,
      highlights: -12,
      shadows: 10,
      clarity: 20,
      grain: 28,
      toneCurve: 's-curve',
    },
  },
  {
    id: 'bw-leica-monochrom',
    name: 'Leica Monochrom Crisp',
    category: 'monochrome',
    subtitle: 'Pure tonal range & razor micro-contrast',
    accentHex: '#cbd5e1',
    patch: {
      bwMode: true,
      contrast: 28,
      whites: 14,
      blacks: -14,
      clarity: 32,
      sharpen: 26,
    },
  },
  {
    id: 'bw-noir-stage',
    name: 'Stage Spotlight Noir',
    category: 'monochrome',
    subtitle: 'Dramatic darkroom blacks & stage beam',
    accentHex: '#94a3b8',
    patch: {
      bwMode: true,
      exposureEv: -0.15,
      contrast: 42,
      blacks: -24,
      highlights: 10,
      vignette: -34,
      toneCurve: 'low-key',
    },
  },
  {
    id: 'bw-silver-selenium',
    name: 'Selenium Darkroom Print',
    category: 'monochrome',
    subtitle: 'Cool archival silver-blue toning',
    accentHex: '#7dd3fc',
    patch: {
      bwMode: true,
      contrast: 18,
      toneCurve: 'cinema-rolloff',
      shadowTintHex: '#1e293b',
      shadowTintAmount: 22,
      highlightTintHex: '#e2e8f0',
      highlightTintAmount: 12,
    },
  },
  {
    id: 'bw-platinum-matte',
    name: 'Platinum Matte Portrait',
    category: 'monochrome',
    subtitle: 'Velvet lifted shadows & gentle roll-off',
    accentHex: '#d6d3d1',
    patch: {
      bwMode: true,
      contrast: 8,
      blacks: 20,
      highlights: -20,
      toneCurve: 'matte-film',
      grain: 16,
    },
  },
  {
    id: 'bw-warm-sepia-press',
    name: 'Warm Fiber Press',
    category: 'monochrome',
    subtitle: 'Subtle warm gallery paper tint',
    accentHex: '#d6b48a',
    patch: {
      bwMode: true,
      contrast: 16,
      shadowTintHex: '#3e2723',
      shadowTintAmount: 16,
      highlightTintHex: '#f5ebe0',
      highlightTintAmount: 18,
    },
  },

  // Social & HDR Crisp (6)
  {
    id: 'social-youtube-thumb',
    name: 'YouTube Thumbnail Pop',
    category: 'social-crisp',
    subtitle: 'High clarity, vibrant color & crisp edges',
    accentHex: '#3b82f6',
    patch: {
      exposureEv: 0.1,
      contrast: 22,
      highlights: -14,
      shadows: 22,
      vibrance: 32,
      clarity: 30,
      sharpen: 28,
    },
  },
  {
    id: 'social-hdr-landscape',
    name: 'Dynamic HDR Balanced',
    category: 'social-crisp',
    subtitle: 'Recovered skies & open shadow detail',
    accentHex: '#06b6d4',
    patch: {
      highlights: -48,
      shadows: 46,
      whites: 12,
      blacks: -8,
      vibrance: 24,
      dehaze: 22,
      clarity: 24,
    },
  },
  {
    id: 'social-clean-minimal',
    name: 'Clean Bright Scandi',
    category: 'social-crisp',
    subtitle: 'Airy whites & natural true-to-life color',
    accentHex: '#60a5fa',
    patch: {
      exposureEv: 0.2,
      temperature: -4,
      contrast: 6,
      highlights: -16,
      shadows: 24,
      whites: 14,
      saturation: -6,
      vibrance: 12,
    },
  },
  {
    id: 'social-concert-live',
    name: 'Live Concert Stage Fix',
    category: 'social-crisp',
    subtitle: 'Tames harsh LED clipping & boosts crowd',
    accentHex: '#a855f7',
    patch: {
      highlights: -42,
      shadows: 28,
      contrast: 16,
      dehaze: 18,
      clarity: 22,
      denoise: 20,
    },
  },
  {
    id: 'social-product-macro',
    name: 'Studio Product Razor',
    category: 'social-crisp',
    subtitle: 'Neutral white balance & crisp micro-detail',
    accentHex: '#14b8a6',
    patch: {
      exposureEv: 0.08,
      contrast: 16,
      whites: 10,
      clarity: 26,
      sharpen: 36,
    },
  },
  {
    id: 'social-sunset-vivid',
    name: 'Twilight Horizon Boost',
    category: 'social-crisp',
    subtitle: 'Rich sunset gradients without clipping',
    accentHex: '#f43f5e',
    patch: {
      temperature: 16,
      tint: 10,
      highlights: -28,
      shadows: 20,
      vibrance: 36,
      toneCurve: 's-curve',
    },
  },
];

export function clampRange(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

export function normalizePhotoDevelopSettings(
  raw: Partial<PhotoDevelopSettings> | undefined
): PhotoDevelopSettings {
  const base = { ...DEFAULT_PHOTO_DEVELOP_SETTINGS, ...(raw || {}) };
  const qTurns = (((Math.round(base.rotateQuarterTurns || 0) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
  return {
    ...base,
    exposureEv: clampRange(base.exposureEv, -2.5, 2.5),
    contrast: clampRange(base.contrast, -100, 100),
    highlights: clampRange(base.highlights, -100, 100),
    shadows: clampRange(base.shadows, -100, 100),
    whites: clampRange(base.whites, -100, 100),
    blacks: clampRange(base.blacks, -100, 100),
    levelsBlack: clampRange(base.levelsBlack ?? 0, 0, 120),
    levelsGamma: Number(clampRange(base.levelsGamma ?? 1, 0.25, 3).toFixed(2)),
    levelsWhite: clampRange(base.levelsWhite ?? 255, 135, 255),
    temperature: clampRange(base.temperature, -100, 100),
    tint: clampRange(base.tint, -100, 100),
    vibrance: clampRange(base.vibrance, -100, 100),
    saturation: clampRange(base.saturation, -100, 100),
    hueShiftDeg: clampRange(base.hueShiftDeg, -180, 180),
    clarity: clampRange(base.clarity, 0, 100),
    dehaze: clampRange(base.dehaze, -50, 100),
    channelRed: clampRange(base.channelRed ?? 0, -100, 100),
    channelGreen: clampRange(base.channelGreen ?? 0, -100, 100),
    channelBlue: clampRange(base.channelBlue ?? 0, -100, 100),
    shadowTintAmount: clampRange(base.shadowTintAmount, 0, 100),
    highlightTintAmount: clampRange(base.highlightTintAmount, 0, 100),
    duotoneEnabled: Boolean(base.duotoneEnabled),
    duotoneDarkHex: base.duotoneDarkHex || '#0f172a',
    duotoneLightHex: base.duotoneLightHex || '#38bdf8',
    invertColors: Boolean(base.invertColors),
    posterizeLevels: base.posterizeLevels && base.posterizeLevels >= 2 ? Math.round(clampRange(base.posterizeLevels, 2, 16)) : 0,
    thresholdLevel: base.thresholdLevel && base.thresholdLevel >= 1 ? Math.round(clampRange(base.thresholdLevel, 1, 255)) : 0,
    gaussianBlur: clampRange(base.gaussianBlur ?? 0, 0, 25),
    bgCutoutEnabled: Boolean(base.bgCutoutEnabled),
    bgCutoutColorHex: base.bgCutoutColorHex || '#090d1a',
    bgCutoutTolerance: clampRange(base.bgCutoutTolerance ?? 22, 0, 100),
    bgCutoutSoftness: clampRange(base.bgCutoutSoftness ?? 12, 0, 50),
    sharpen: clampRange(base.sharpen, 0, 100),
    denoise: clampRange(base.denoise, 0, 100),
    vignette: clampRange(base.vignette, -100, 100),
    grain: clampRange(base.grain, 0, 100),
    halation: clampRange(base.halation, 0, 100),
    chromaticShift: clampRange(base.chromaticShift, 0, 100),
    pixelateSize:
      base.pixelateSize && base.pixelateSize >= 2
        ? Math.round(clampRange(base.pixelateSize, 2, 32))
        : 0,
    embossStrength: clampRange(base.embossStrength ?? 0, 0, 100),
    solarizeAmount: clampRange(base.solarizeAmount ?? 0, 0, 100),
    sepiaWarmth: clampRange(base.sepiaWarmth ?? 0, 0, 100),
    crossProcess: clampRange(base.crossProcess ?? 0, 0, 100),
    radialBlur: clampRange(base.radialBlur ?? 0, 0, 100),
    motionBlur: clampRange(base.motionBlur ?? 0, 0, 100),
    motionBlurAngle: ((Math.round(base.motionBlurAngle ?? 0) % 360) + 360) % 360,
    lightLeakMode:
      base.lightLeakMode === 'warm' ||
      base.lightLeakMode === 'prism' ||
      base.lightLeakMode === 'vintage'
        ? base.lightLeakMode
        : 'none',
    lightLeakStrength: clampRange(base.lightLeakStrength ?? 0, 0, 100),
    rotateQuarterTurns: qTurns,
    straightenDeg: clampRange(base.straightenDeg, -15, 15),
    zoomCrop: clampRange(base.zoomCrop, 1, 2.5),
    trgvcWatermarkOpacity: clampRange(base.trgvcWatermarkOpacity, 0.1, 1),
    presetStrength: clampRange(base.presetStrength, 0, 150),
    textOverlay: {
      ...DEFAULT_PHOTO_DEVELOP_SETTINGS.textOverlay,
      ...(base.textOverlay || {}),
      sizePct: clampRange(base.textOverlay?.sizePct ?? 100, 50, 200),
    },
  };
}

export function isDefaultPhotoDevelopSettings(settings: PhotoDevelopSettings): boolean {
  const s = normalizePhotoDevelopSettings(settings);
  const d = DEFAULT_PHOTO_DEVELOP_SETTINGS;
  return (
    Math.abs(s.exposureEv - d.exposureEv) < 0.001 &&
    s.contrast === d.contrast &&
    s.highlights === d.highlights &&
    s.shadows === d.shadows &&
    s.whites === d.whites &&
    s.blacks === d.blacks &&
    (s.levelsBlack ?? 0) === 0 &&
    Math.abs((s.levelsGamma ?? 1) - 1) < 0.005 &&
    (s.levelsWhite ?? 255) === 255 &&
    s.temperature === d.temperature &&
    s.tint === d.tint &&
    s.vibrance === d.vibrance &&
    s.saturation === d.saturation &&
    s.hueShiftDeg === d.hueShiftDeg &&
    s.clarity === d.clarity &&
    s.dehaze === d.dehaze &&
    (s.channelRed ?? 0) === 0 &&
    (s.channelGreen ?? 0) === 0 &&
    (s.channelBlue ?? 0) === 0 &&
    s.toneCurve === d.toneCurve &&
    s.shadowTintAmount === d.shadowTintAmount &&
    s.highlightTintAmount === d.highlightTintAmount &&
    s.bwMode === d.bwMode &&
    !s.duotoneEnabled &&
    !s.invertColors &&
    (s.posterizeLevels ?? 0) === 0 &&
    (s.thresholdLevel ?? 0) === 0 &&
    (s.gaussianBlur ?? 0) === 0 &&
    !s.bgCutoutEnabled &&
    s.sharpen === d.sharpen &&
    s.denoise === d.denoise &&
    s.vignette === d.vignette &&
    s.grain === d.grain &&
    s.halation === d.halation &&
    s.chromaticShift === d.chromaticShift &&
    (s.pixelateSize ?? 0) === 0 &&
    (s.embossStrength ?? 0) === 0 &&
    (s.solarizeAmount ?? 0) === 0 &&
    (s.sepiaWarmth ?? 0) === 0 &&
    (s.crossProcess ?? 0) === 0 &&
    (s.radialBlur ?? 0) === 0 &&
    (s.motionBlur ?? 0) === 0 &&
    ((s.lightLeakMode ?? 'none') === 'none' || (s.lightLeakStrength ?? 0) === 0) &&
    s.rotateQuarterTurns === d.rotateQuarterTurns &&
    s.straightenDeg === d.straightenDeg &&
    s.flipX === d.flipX &&
    s.flipY === d.flipY &&
    s.cropAspect === d.cropAspect &&
    Math.abs(s.zoomCrop - d.zoomCrop) < 0.001 &&
    s.frameStyle === d.frameStyle &&
    s.trgvcWatermark === d.trgvcWatermark &&
    s.textOverlay.enabled === d.textOverlay.enabled
  );
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r, g, b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  return [128, 128, 128];
}

/**
 * Applies a PhotoLutPreset onto existing geometry/overlay settings scaled by strengthPct (0..150).
 */
export function applyPhotoPresetWithStrength(
  current: PhotoDevelopSettings,
  preset: PhotoLutPreset,
  strengthPct = 100
): PhotoDevelopSettings {
  const k = clampRange(strengthPct, 0, 150) / 100;
  const p = preset.patch;
  const d = DEFAULT_PHOTO_DEVELOP_SETTINGS;
  const scaleNum = (patchVal: number | undefined, defVal: number) =>
    patchVal === undefined ? defVal : defVal + (patchVal - defVal) * k;

  return normalizePhotoDevelopSettings({
    ...current,
    exposureEv: Number(scaleNum(p.exposureEv, d.exposureEv).toFixed(2)),
    contrast: Math.round(scaleNum(p.contrast, d.contrast)),
    highlights: Math.round(scaleNum(p.highlights, d.highlights)),
    shadows: Math.round(scaleNum(p.shadows, d.shadows)),
    whites: Math.round(scaleNum(p.whites, d.whites)),
    blacks: Math.round(scaleNum(p.blacks, d.blacks)),
    temperature: Math.round(scaleNum(p.temperature, d.temperature)),
    tint: Math.round(scaleNum(p.tint, d.tint)),
    vibrance: Math.round(scaleNum(p.vibrance, d.vibrance)),
    saturation: Math.round(scaleNum(p.saturation, d.saturation)),
    hueShiftDeg: Math.round(scaleNum(p.hueShiftDeg, d.hueShiftDeg)),
    clarity: Math.round(scaleNum(p.clarity, d.clarity)),
    dehaze: Math.round(scaleNum(p.dehaze, d.dehaze)),
    toneCurve: k >= 0.35 && p.toneCurve ? p.toneCurve : 'linear',
    shadowTintHex: p.shadowTintHex ?? current.shadowTintHex,
    shadowTintAmount: Math.round(scaleNum(p.shadowTintAmount, d.shadowTintAmount)),
    highlightTintHex: p.highlightTintHex ?? current.highlightTintHex,
    highlightTintAmount: Math.round(scaleNum(p.highlightTintAmount, d.highlightTintAmount)),
    bwMode: k >= 0.5 ? Boolean(p.bwMode) : false,
    sharpen: Math.round(scaleNum(p.sharpen, d.sharpen)),
    denoise: Math.round(scaleNum(p.denoise, d.denoise)),
    vignette: Math.round(scaleNum(p.vignette, d.vignette)),
    grain: Math.round(scaleNum(p.grain, d.grain)),
    halation: Math.round(scaleNum(p.halation, d.halation)),
    chromaticShift: Math.round(scaleNum(p.chromaticShift, d.chromaticShift)),
    activePresetId: preset.id,
    presetStrength: clampRange(strengthPct, 0, 150),
  });
}

export function buildToneCurveLut(
  settings: PhotoDevelopSettings
): Float32Array {
  const lut = new Float32Array(256);
  const expGain = Math.pow(2, settings.exposureEv);
  const contrastNorm = settings.contrast / 100;
  const contrastFactor =
    contrastNorm >= 0 ? 1 + contrastNorm * 1.15 : 1 + contrastNorm * 0.65;
  const highlightsNorm = settings.highlights / 100;
  const shadowsNorm = settings.shadows / 100;
  const whitesNorm = settings.whites / 100;
  const blacksNorm = settings.blacks / 100;
  const dehazeNorm = settings.dehaze / 100;

  for (let i = 0; i < 256; i += 1) {
    let v = (i / 255) * expGain;
    // Dehaze lifts mid/high contrast and trims atmospheric veil
    if (dehazeNorm !== 0) {
      v = (v - 0.09 * dehazeNorm) / Math.max(0.35, 1 - 0.14 * dehazeNorm);
    }
    v = clampRange(v, 0, 1.25);

    // Shadow / Highlight / White / Black recovery zones
    const clamped01 = clampRange(v, 0, 1);
    const shadowMask = Math.pow(1 - clamped01, 2.1);
    const highlightMask = Math.pow(clamped01, 2.1);
    const blackMask = Math.pow(1 - clamped01, 4.2);
    const whiteMask = Math.pow(clamped01, 4.2);

    v += shadowsNorm * 0.28 * shadowMask;
    v += highlightsNorm * 0.28 * highlightMask;
    v += blacksNorm * 0.18 * blackMask;
    v += whitesNorm * 0.18 * whiteMask;

    // Contrast centered around middle gray (0.5)
    v = (v - 0.5) * contrastFactor + 0.5;
    v = clampRange(v, 0, 1);

    // Tone curve shaping
    switch (settings.toneCurve) {
      case 's-curve': {
        v = v * v * (3 - 2 * v);
        v = 0.35 * (i / 255) + 0.65 * v;
        break;
      }
      case 'matte-film': {
        v = 0.065 + v * 0.875;
        break;
      }
      case 'high-key': {
        v = Math.pow(v, 0.82);
        break;
      }
      case 'low-key': {
        v = Math.pow(v, 1.26);
        break;
      }
      case 'cinema-rolloff': {
        // Soft shoulder above 0.68
        if (v > 0.65) {
          const t = (v - 0.65) / 0.35;
          v = 0.65 + 0.31 * (1 - Math.exp(-2.2 * t));
        }
        break;
      }
      case 'linear':
      default:
        break;
    }

    lut[i] = clampRange(v, 0, 1);
  }
  return lut;
}

/**
 * Processes an RGBA buffer non-destructively using PhotoDevelopSettings.
 */
export function processPhotoRgbaBuffer(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  rawSettings: PhotoDevelopSettings
): Uint8ClampedArray {
  const s = normalizePhotoDevelopSettings(rawSettings);
  const out = new Uint8ClampedArray(srcData.length);
  const lut = buildToneCurveLut(s);

  const tempR = 1 + (s.temperature / 100) * 0.22;
  const tempB = 1 - (s.temperature / 100) * 0.22;
  const tintG = 1 - (s.tint / 100) * 0.16;
  const tintRB = 1 + (s.tint / 100) * 0.08;

  const satFactor = 1 + s.saturation / 100;
  const vibNorm = s.vibrance / 100;
  const hueRad = (s.hueShiftDeg * Math.PI) / 180;
  const hasHueShift = Math.abs(s.hueShiftDeg) > 0.2;
  const cosH = Math.cos(hueRad);
  const sinH = Math.sin(hueRad);

  const [shR, shG, shB] = hexToRgbTuple(s.shadowTintHex).map((x) => x / 255);
  const [hiR, hiG, hiB] = hexToRgbTuple(s.highlightTintHex).map((x) => x / 255);
  const shAmt = (s.shadowTintAmount / 100) * 0.42;
  const hiAmt = (s.highlightTintAmount / 100) * 0.38;

  const lvBlack = (s.levelsBlack ?? 0) / 255;
  const lvWhite = Math.max(lvBlack + 0.05, (s.levelsWhite ?? 255) / 255);
  const lvGammaInv = 1 / Math.max(0.25, s.levelsGamma ?? 1);
  const hasLevels = lvBlack > 0.001 || lvWhite < 0.999 || Math.abs(lvGammaInv - 1) > 0.005;

  const chR = (s.channelRed ?? 0) / 100;
  const chG = (s.channelGreen ?? 0) / 100;
  const chB = (s.channelBlue ?? 0) / 100;
  const hasChannelBalance = chR !== 0 || chG !== 0 || chB !== 0;

  const duotoneEnabled = Boolean(s.duotoneEnabled);
  const [duoDarkR, duoDarkG, duoDarkB] = hexToRgbTuple(s.duotoneDarkHex || '#0f172a').map((x) => x / 255);
  const [duoLightR, duoLightG, duoLightB] = hexToRgbTuple(s.duotoneLightHex || '#38bdf8').map((x) => x / 255);
  const invertColors = Boolean(s.invertColors);
  const posterizeSteps = s.posterizeLevels && s.posterizeLevels >= 2 ? s.posterizeLevels - 1 : 0;
  const thresholdNorm = s.thresholdLevel && s.thresholdLevel >= 1 ? s.thresholdLevel / 255 : 0;

  const cutoutEnabled = Boolean(s.bgCutoutEnabled);
  const [keyR, keyG, keyB] = hexToRgbTuple(s.bgCutoutColorHex || '#090d1a');
  const cutoutTol = ((s.bgCutoutTolerance ?? 22) / 100) * 442; // Max Euclidean RGB distance = sqrt(255^2 * 3) ~= 441.67
  const cutoutSoft = Math.max(1, ((s.bgCutoutSoftness ?? 12) / 100) * 200);

  const vigNorm = s.vignette / 100;
  const grainNorm = (s.grain / 100) * 0.14;
  const chromaPx = Math.round((s.chromaticShift / 100) * Math.max(1, Math.round(width * 0.006)));

  const sepiaAmt = (s.sepiaWarmth ?? 0) / 100;
  const crossAmt = (s.crossProcess ?? 0) / 100;
  const solarAmt = (s.solarizeAmount ?? 0) / 100;
  const leakMode = s.lightLeakMode ?? 'none';
  const leakAmt = leakMode !== 'none' ? (s.lightLeakStrength ?? 0) / 100 : 0;

  const halfW = Math.max(1, width * 0.5);
  const halfH = Math.max(1, height * 0.5);

  for (let y = 0; y < height; y += 1) {
    const dy = (y - halfH) / halfH;
    const rowOff = y * width * 4;

    for (let x = 0; x < width; x += 1) {
      const idx = rowOff + x * 4;

      // Chromatic aberration R/B lateral shift when enabled
      let rRaw = srcData[idx];
      const gRaw = srcData[idx + 1];
      let bRaw = srcData[idx + 2];
      let aRaw = srcData[idx + 3];

      // Magic Chroma Background Cutout (alpha feathering)
      if (cutoutEnabled && aRaw > 0) {
        const dr = rRaw - keyR;
        const dg = gRaw - keyG;
        const db = bRaw - keyB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist <= cutoutTol) {
          aRaw = 0;
        } else if (dist < cutoutTol + cutoutSoft) {
          const factor = (dist - cutoutTol) / cutoutSoft;
          aRaw = Math.round(aRaw * factor);
        }
      }

      if (chromaPx > 0) {
        const xLeft = Math.max(0, x - chromaPx);
        const xRight = Math.min(width - 1, x + chromaPx);
        rRaw = srcData[rowOff + xLeft * 4];
        bRaw = srcData[rowOff + xRight * 4 + 2];
      }

      // White balance before tone curve
      const wbR = clampRange(Math.round(rRaw * tempR * tintRB), 0, 255);
      const wbG = clampRange(Math.round(gRaw * tintG), 0, 255);
      const wbB = clampRange(Math.round(bRaw * tempB * tintRB), 0, 255);

      let r = lut[wbR];
      let g = lut[wbG];
      let b = lut[wbB];

      // Photoshop Levels (Black point / Gamma / White point)
      if (hasLevels) {
        r = Math.pow(clampRange((r - lvBlack) / (lvWhite - lvBlack), 0, 1), lvGammaInv);
        g = Math.pow(clampRange((g - lvBlack) / (lvWhite - lvBlack), 0, 1), lvGammaInv);
        b = Math.pow(clampRange((b - lvBlack) / (lvWhite - lvBlack), 0, 1), lvGammaInv);
      }

      // RGB Channel Color Balance
      if (hasChannelBalance) {
        r = clampRange(r + chR * 0.25, 0, 1);
        g = clampRange(g + chG * 0.25, 0, 1);
        b = clampRange(b + chB * 0.25, 0, 1);
      }

      // Hue rotation in YIQ-like luma-preserving matrix
      if (hasHueShift) {
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const iCh = 0.596 * r - 0.274 * g - 0.322 * b;
        const qCh = 0.211 * r - 0.523 * g + 0.312 * b;
        const iRot = iCh * cosH - qCh * sinH;
        const qRot = iCh * sinH + qCh * cosH;
        r = clampRange(luma + 0.956 * iRot + 0.621 * qRot, 0, 1);
        g = clampRange(luma - 0.272 * iRot - 0.647 * qRot, 0, 1);
        b = clampRange(luma - 1.106 * iRot + 1.703 * qRot, 0, 1);
      }

      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      if (duotoneEnabled) {
        r = duoDarkR + (duoLightR - duoDarkR) * luma;
        g = duoDarkG + (duoLightG - duoDarkG) * luma;
        b = duoDarkB + (duoLightB - duoDarkB) * luma;
      } else if (s.bwMode) {
        r = luma;
        g = luma;
        b = luma;
      } else {
        // Vibrance selectively boosts less-saturated pixels
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const curSat = maxC - minC;
        const vibBoost = 1 + vibNorm * (1 - curSat * 0.85);
        const totalSat = Math.max(0, satFactor * vibBoost);
        r = luma + (r - luma) * totalSat;
        g = luma + (g - luma) * totalSat;
        b = luma + (b - luma) * totalSat;
      }

      // 3-Way Resolve Shadow & Highlight Split Toning (works on B&W toning too!)
      if (shAmt > 0) {
        const wSh = (1 - luma) * (1 - luma) * shAmt;
        r = r * (1 - wSh) + shR * wSh;
        g = g * (1 - wSh) + shG * wSh;
        b = b * (1 - wSh) + shB * wSh;
      }
      if (hiAmt > 0) {
        const wHi = luma * luma * hiAmt;
        r = r * (1 - wHi) + hiR * wHi;
        g = g * (1 - wHi) + hiG * wHi;
        b = b * (1 - wHi) + hiB * wHi;
      }

      // Optical radial vignette
      if (vigNorm !== 0) {
        const dx = (x - halfW) / halfW;
        const distSq = (dx * dx + dy * dy) * 0.55;
        const vigMask = Math.pow(clampRange(distSq, 0, 1.35), 1.35);
        if (vigNorm < 0) {
          const factor = 1 + vigNorm * 0.78 * vigMask;
          r *= factor;
          g *= factor;
          b *= factor;
        } else {
          const factor = vigNorm * 0.65 * vigMask;
          r = r + (1 - r) * factor;
          g = g + (1 - g) * factor;
          b = b + (1 - b) * factor;
        }
      }

      // Deterministic organic 35mm film grain (weighted toward midtones)
      if (grainNorm > 0) {
        const hash = Math.sin(x * 12.9898 + y * 78.233 + 37.719) * 43758.5453;
        const n = (hash - Math.floor(hash)) * 2 - 1;
        const midWeight = 1 - Math.abs(luma - 0.5) * 1.1;
        const delta = n * grainNorm * Math.max(0.25, midWeight);
        r += delta;
        g += delta;
        b += delta;
      }

      // Photoshop Filter Gallery Per-Pixel Passes: Sepia, Cross-Process, Solarize, Analog Light Leak
      if (sepiaAmt > 0.005) {
        const sr = clampRange(r * 0.393 + g * 0.769 + b * 0.189, 0, 1);
        const sg = clampRange(r * 0.349 + g * 0.686 + b * 0.168, 0, 1);
        const sb = clampRange(r * 0.272 + g * 0.534 + b * 0.131, 0, 1);
        r = r * (1 - sepiaAmt) + sr * sepiaAmt;
        g = g * (1 - sepiaAmt) + sg * sepiaAmt;
        b = b * (1 - sepiaAmt) + sb * sepiaAmt;
      }
      if (crossAmt > 0.005) {
        // E-6 / C-41 cross-process: cool cyan shadows, golden-green midtones, magenta highlights
        const cr = clampRange(r < 0.5 ? r * (1 - 0.28 * crossAmt) : r + (1 - r) * 0.24 * crossAmt, 0, 1);
        const cg = clampRange(g + Math.sin(g * Math.PI) * 0.14 * crossAmt, 0, 1);
        const cb = clampRange(b < 0.5 ? b + (0.5 - b) * 0.32 * crossAmt : b * (1 - 0.22 * crossAmt), 0, 1);
        r = cr;
        g = cg;
        b = cb;
      }
      if (solarAmt > 0.005) {
        // Sabattier solarize curve folds highlights above 0.5 back down
        const solR = r > 0.5 ? 1 - r : r;
        const solG = g > 0.5 ? 1 - g : g;
        const solB = b > 0.5 ? 1 - b : b;
        r = r * (1 - solarAmt) + clampRange(solR * 2, 0, 1) * solarAmt;
        g = g * (1 - solarAmt) + clampRange(solG * 2, 0, 1) * solarAmt;
        b = b * (1 - solarAmt) + clampRange(solB * 2, 0, 1) * solarAmt;
      }
      if (leakAmt > 0.005) {
        const nx = x / Math.max(1, width - 1);
        const ny = y / Math.max(1, height - 1);
        if (leakMode === 'warm') {
          const d1 = Math.max(0, 1 - Math.hypot((nx - 0.12) * 1.4, (ny - 0.3) * 1.1));
          const d2 = Math.max(0, 1 - Math.hypot((nx - 0.88) * 1.5, (ny - 0.72) * 1.2));
          const w1 = d1 * d1 * leakAmt * 0.78;
          const w2 = d2 * d2 * leakAmt * 0.55;
          r = 1 - (1 - r) * (1 - Math.min(0.95, w1 * 1.0 + w2 * 0.92));
          g = 1 - (1 - g) * (1 - Math.min(0.95, w1 * 0.48 + w2 * 0.26));
          b = 1 - (1 - b) * (1 - Math.min(0.95, w1 * 0.12 + w2 * 0.32));
        } else if (leakMode === 'prism') {
          const dC = Math.max(0, 1 - Math.hypot((nx - 0.15) * 1.35, (ny - 0.22) * 1.2));
          const dM = Math.max(0, 1 - Math.hypot((nx - 0.85) * 1.35, (ny - 0.78) * 1.2));
          const wC = dC * dC * leakAmt * 0.72;
          const wM = dM * dM * leakAmt * 0.72;
          r = 1 - (1 - r) * (1 - Math.min(0.95, wM * 0.95 + wC * 0.12));
          g = 1 - (1 - g) * (1 - Math.min(0.95, wC * 0.78 + wM * 0.18));
          b = 1 - (1 - b) * (1 - Math.min(0.95, wC * 0.95 + wM * 0.82));
        } else {
          // vintage golden corner burn
          const dV = Math.max(0, 1 - Math.hypot((nx - 0.08) * 1.25, (ny - 0.85) * 1.25));
          const wV = dV * dV * leakAmt * 0.72;
          r = 1 - (1 - r) * (1 - Math.min(0.95, wV * 0.95));
          g = 1 - (1 - g) * (1 - Math.min(0.95, wV * 0.65));
          b = 1 - (1 - b) * (1 - Math.min(0.95, wV * 0.2));
        }
      }

      // Photoshop Creative Filters: Posterize, Threshold, Invert
      if (posterizeSteps > 0) {
        r = Math.round(clampRange(r, 0, 1) * posterizeSteps) / posterizeSteps;
        g = Math.round(clampRange(g, 0, 1) * posterizeSteps) / posterizeSteps;
        b = Math.round(clampRange(b, 0, 1) * posterizeSteps) / posterizeSteps;
      }
      if (thresholdNorm > 0) {
        const bw = (0.2126 * r + 0.7152 * g + 0.0722 * b) >= thresholdNorm ? 1 : 0;
        r = bw;
        g = bw;
        b = bw;
      }
      if (invertColors) {
        r = 1 - clampRange(r, 0, 1);
        g = 1 - clampRange(g, 0, 1);
        b = 1 - clampRange(b, 0, 1);
      }

      out[idx] = Math.round(clampRange(r, 0, 1) * 255);
      out[idx + 1] = Math.round(clampRange(g, 0, 1) * 255);
      out[idx + 2] = Math.round(clampRange(b, 0, 1) * 255);
      out[idx + 3] = aRaw;
    }
  }

  // Optional spatial passes: Denoise / Sharpen & Clarity / Halation / Emboss
  const embossAmt = (s.embossStrength ?? 0) / 100;
  const needsSpatial =
    s.denoise > 2 || s.sharpen > 2 || s.clarity > 2 || s.halation > 2 || embossAmt > 0.02;
  if (needsSpatial && width >= 4 && height >= 4) {
    const spatialSource = new Uint8ClampedArray(out);
    const sharpenAmt = (s.sharpen / 100) * 0.85 + (s.clarity / 100) * 0.45;
    const denoiseAmt = (s.denoise / 100) * 0.65;
    const halationAmt = (s.halation / 100) * 0.45;

    for (let y = 1; y < height - 1; y += 1) {
      const row = y * width * 4;
      const rowUp = (y - 1) * width * 4;
      const rowDn = (y + 1) * width * 4;
      for (let x = 1; x < width - 1; x += 1) {
        const i = row + x * 4;
        const iL = row + (x - 1) * 4;
        const iR = row + (x + 1) * 4;
        const iU = rowUp + x * 4;
        const iD = rowDn + x * 4;
        const iTL = rowUp + (x - 1) * 4;
        const iBR = rowDn + (x + 1) * 4;

        for (let c = 0; c < 3; c += 1) {
          const center = spatialSource[i + c];
          const avg4 =
            (spatialSource[iL + c] +
              spatialSource[iR + c] +
              spatialSource[iU + c] +
              spatialSource[iD + c]) *
            0.25;
          let val = center;
          if (denoiseAmt > 0) {
            val = val * (1 - denoiseAmt) + avg4 * denoiseAmt;
          }
          if (sharpenAmt > 0) {
            val = val + (center - avg4) * sharpenAmt;
          }
          if (halationAmt > 0 && c === 0 && avg4 > 185) {
            val += (avg4 - 185) * halationAmt * 0.85;
          } else if (halationAmt > 0 && c === 1 && avg4 > 200) {
            val += (avg4 - 200) * halationAmt * 0.35;
          }
          if (embossAmt > 0.02) {
            const relief =
              128 +
              (spatialSource[iBR + c] * 2 + spatialSource[iR + c] + spatialSource[iD + c]) -
              (spatialSource[iTL + c] * 2 + spatialSource[iL + c] + spatialSource[iU + c]);
            val = val * (1 - embossAmt) + relief * embossAmt;
          }
          out[i + c] = Math.round(clampRange(val, 0, 255));
        }
      }
    }
  }

  // Photoshop Filter > Blur > Radial Zoom Blur
  const radialAmt = (s.radialBlur ?? 0) / 100;
  if (radialAmt > 0.02 && width >= 4 && height >= 4) {
    const srcCopy = new Uint8ClampedArray(out);
    const samples = 7;
    const maxScale = radialAmt * 0.14;
    for (let y = 0; y < height; y += 1) {
      const dy = y - halfH;
      for (let x = 0; x < width; x += 1) {
        const dx = x - halfW;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        for (let k = 0; k < samples; k += 1) {
          const frac = (k / (samples - 1)) * maxScale;
          const sx = Math.max(0, Math.min(width - 1, Math.round(halfW + dx * (1 - frac))));
          const sy = Math.max(0, Math.min(height - 1, Math.round(halfH + dy * (1 - frac))));
          const si = (sy * width + sx) * 4;
          rSum += srcCopy[si];
          gSum += srcCopy[si + 1];
          bSum += srcCopy[si + 2];
        }
        const di = (y * width + x) * 4;
        out[di] = Math.round(rSum / samples);
        out[di + 1] = Math.round(gSum / samples);
        out[di + 2] = Math.round(bSum / samples);
      }
    }
  }

  // Photoshop Filter > Blur > Motion Blur
  const motionAmt = (s.motionBlur ?? 0) / 100;
  if (motionAmt > 0.02 && width >= 4 && height >= 4) {
    const srcCopy = new Uint8ClampedArray(out);
    const radius = Math.max(1, Math.round(motionAmt * Math.min(24, Math.max(width, height) * 0.045)));
    const angleRad = ((s.motionBlurAngle ?? 0) * Math.PI) / 180;
    const dirX = Math.cos(angleRad);
    const dirY = Math.sin(angleRad);
    const taps = 7;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        for (let t = 0; t < taps; t += 1) {
          const off = ((t / (taps - 1)) * 2 - 1) * radius;
          const sx = Math.max(0, Math.min(width - 1, Math.round(x + dirX * off)));
          const sy = Math.max(0, Math.min(height - 1, Math.round(y + dirY * off)));
          const si = (sy * width + sx) * 4;
          rSum += srcCopy[si];
          gSum += srcCopy[si + 1];
          bSum += srcCopy[si + 2];
        }
        const di = (y * width + x) * 4;
        out[di] = Math.round(rSum / taps);
        out[di + 1] = Math.round(gSum / taps);
        out[di + 2] = Math.round(bSum / taps);
      }
    }
  }

  // Photoshop Filter > Pixelate > Mosaic
  const block = s.pixelateSize ?? 0;
  if (block >= 2 && width >= 2 && height >= 2) {
    for (let by = 0; by < height; by += block) {
      const yEnd = Math.min(height, by + block);
      for (let bx = 0; bx < width; bx += block) {
        const xEnd = Math.min(width, bx + block);
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;
        for (let y = by; y < yEnd; y += 1) {
          const rowOff = y * width * 4;
          for (let x = bx; x < xEnd; x += 1) {
            const i = rowOff + x * 4;
            rSum += out[i];
            gSum += out[i + 1];
            bSum += out[i + 2];
            count += 1;
          }
        }
        if (count === 0) continue;
        const rAvg = Math.round(rSum / count);
        const gAvg = Math.round(gSum / count);
        const bAvg = Math.round(bSum / count);
        for (let y = by; y < yEnd; y += 1) {
          const rowOff = y * width * 4;
          for (let x = bx; x < xEnd; x += 1) {
            const i = rowOff + x * 4;
            out[i] = rAvg;
            out[i + 1] = gAvg;
            out[i + 2] = bAvg;
          }
        }
      }
    }
  }

  return out;
}

/**
 * Computes normalized RGB & Luminance histograms plus clipping telemetry.
 */
export function computeImageHistogram(
  rgba: Uint8ClampedArray,
  bins = 64
): PhotoHistogramResult {
  const safeBins = Math.max(8, Math.min(256, Math.floor(bins)));
  const rHist = new Array<number>(safeBins).fill(0);
  const gHist = new Array<number>(safeBins).fill(0);
  const bHist = new Array<number>(safeBins).fill(0);
  const lHist = new Array<number>(safeBins).fill(0);

  const totalPixels = Math.floor(rgba.length / 4);
  if (totalPixels === 0) {
    return {
      r: rHist,
      g: gHist,
      b: bHist,
      luma: lHist,
      shadowClipPct: 0,
      highlightClipPct: 0,
      meanLuma: 0.5,
    };
  }

  // Sub-sample large buffers so histogram updates stay < 2ms
  const stride = Math.max(1, Math.floor(totalPixels / 45000));
  let sampled = 0;
  let shadowClips = 0;
  let highlightClips = 0;
  let lumaSum = 0;
  const scale = (safeBins - 1) / 255;

  for (let p = 0; p < totalPixels; p += stride) {
    const idx = p * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const luma = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);

    rHist[Math.round(r * scale)] += 1;
    gHist[Math.round(g * scale)] += 1;
    bHist[Math.round(b * scale)] += 1;
    lHist[Math.round(luma * scale)] += 1;

    if (luma <= 4) shadowClips += 1;
    if (luma >= 251) highlightClips += 1;
    lumaSum += luma / 255;
    sampled += 1;
  }

  let peak = 1;
  for (let i = 0; i < safeBins; i += 1) {
    peak = Math.max(peak, rHist[i], gHist[i], bHist[i], lHist[i]);
  }

  return {
    r: rHist.map((v) => v / peak),
    g: gHist.map((v) => v / peak),
    b: bHist.map((v) => v / peak),
    luma: lHist.map((v) => v / peak),
    shadowClipPct: Number(((shadowClips / Math.max(1, sampled)) * 100).toFixed(1)),
    highlightClipPct: Number(((highlightClips / Math.max(1, sampled)) * 100).toFixed(1)),
    meanLuma: Number((lumaSum / Math.max(1, sampled)).toFixed(3)),
  };
}

/**
 * Analyzes image luminance distribution to produce a balanced 1-click Auto Tone patch.
 */
export function computeAutoTonePatch(rgba: Uint8ClampedArray): Partial<PhotoDevelopSettings> {
  const totalPixels = Math.floor(rgba.length / 4);
  if (totalPixels === 0) return {};

  const buckets = new Uint32Array(256);
  const stride = Math.max(1, Math.floor(totalPixels / 40000));
  let count = 0;
  let lumaSum = 0;

  for (let p = 0; p < totalPixels; p += stride) {
    const idx = p * 4;
    const l = Math.round(0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2]);
    buckets[clampRange(l, 0, 255)] += 1;
    lumaSum += l / 255;
    count += 1;
  }

  const percentile = (pct: number): number => {
    const target = count * pct;
    let acc = 0;
    for (let i = 0; i < 256; i += 1) {
      acc += buckets[i];
      if (acc >= target) return i / 255;
    }
    return 1;
  };

  const p02 = percentile(0.02);
  const p50 = percentile(0.5);
  const p98 = percentile(0.98);
  const mean = lumaSum / Math.max(1, count);

  const targetMid = 0.48;
  const rawEv = Math.log2(clampRange(targetMid / Math.max(0.08, (p50 + mean) * 0.5), 0.55, 1.85));
  const exposureEv = Number(clampRange(rawEv * 0.75, -1.25, 1.25).toFixed(2));

  const dynamicSpan = p98 - p02;
  const contrast = Math.round(clampRange((0.82 - dynamicSpan) * 55, -18, 28));
  const shadows = p02 < 0.08 ? Math.round(clampRange((0.12 - p02) * 260, 8, 36)) : 6;
  const highlights = p98 > 0.9 ? -Math.round(clampRange((p98 - 0.86) * 260, 10, 42)) : -8;
  const blacks = p02 > 0.14 ? -Math.round((p02 - 0.1) * 90) : 0;
  const whites = p98 < 0.82 ? Math.round((0.88 - p98) * 90) : 4;

  return {
    exposureEv,
    contrast,
    highlights,
    shadows,
    whites: clampRange(whites, -30, 30),
    blacks: clampRange(blacks, -30, 30),
    vibrance: 14,
    clarity: 10,
  };
}

/**
 * Applies a localized feathered spot-heal retouch at (cx, cy) by sampling clean perimeter pixels.
 */
export function applySpotHealToRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radiusPx: number
): void {
  const r = Math.max(2, Math.min(80, Math.round(radiusPx)));
  const ringR = r + Math.max(2, Math.round(r * 0.35));

  // Sample 16 points around the outer clean ring
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let samples = 0;
  for (let k = 0; k < 16; k += 1) {
    const angle = (k / 16) * Math.PI * 2;
    const sx = Math.round(cx + Math.cos(angle) * ringR);
    const sy = Math.round(cy + Math.sin(angle) * ringR);
    if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
      const idx = (sy * width + sx) * 4;
      sumR += rgba[idx];
      sumG += rgba[idx + 1];
      sumB += rgba[idx + 2];
      samples += 1;
    }
  }
  if (samples === 0) return;
  const meanR = sumR / samples;
  const meanG = sumG / samples;
  const meanB = sumB / samples;

  const minX = Math.max(0, Math.floor(cx - r));
  const maxX = Math.min(width - 1, Math.ceil(cx + r));
  const minY = Math.max(0, Math.floor(cy - r));
  const maxY = Math.min(height - 1, Math.ceil(cy + r));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > r) continue;
      const t = 1 - dist / r;
      const weight = t * t * (3 - 2 * t) * 0.92;
      const idx = (y * width + x) * 4;
      rgba[idx] = Math.round(rgba[idx] * (1 - weight) + meanR * weight);
      rgba[idx + 1] = Math.round(rgba[idx + 1] * (1 - weight) + meanG * weight);
      rgba[idx + 2] = Math.round(rgba[idx + 2] * (1 - weight) + meanB * weight);
    }
  }
}

export function resolveCropRect(
  srcW: number,
  srcH: number,
  cropAspect: PhotoCropAspectId,
  zoomCrop: number
): { sx: number; sy: number; sw: number; sh: number } {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  let targetRatio = safeW / safeH;

  switch (cropAspect) {
    case '1:1':
      targetRatio = 1;
      break;
    case '16:9':
      targetRatio = 16 / 9;
      break;
    case '9:16':
      targetRatio = 9 / 16;
      break;
    case '4:5':
      targetRatio = 4 / 5;
      break;
    case '4:3':
      targetRatio = 4 / 3;
      break;
    case '21:9':
      targetRatio = 21 / 9;
      break;
    case 'free':
    default:
      targetRatio = safeW / safeH;
      break;
  }

  let baseW = safeW;
  let baseH = safeH;
  if (safeW / safeH > targetRatio) {
    baseW = safeH * targetRatio;
  } else {
    baseH = safeW / targetRatio;
  }

  const z = clampRange(zoomCrop, 1, 2.5);
  const sw = Math.max(1, Math.round(baseW / z));
  const sh = Math.max(1, Math.round(baseH / z));
  const sx = Math.round((safeW - sw) * 0.5);
  const sy = Math.round((safeH - sh) * 0.5);
  return { sx, sy, sw, sh };
}

// Pure browser-compatible PKZIP builder (no Node Buffer required)
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32Bytes(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createBrowserZipBytes(
  entries: Array<{ name: string; data: Uint8Array }>
): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '') || 'photo.png';
    const nameBytes = encoder.encode(cleanName);
    const data = entry.data;
    const crc = crc32Bytes(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x21, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.byteLength, true);
    lv.setUint32(22, data.byteLength, true);
    lv.setUint16(26, nameBytes.byteLength, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localChunks.push(local, data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.byteLength, true);
    cv.setUint32(24, data.byteLength, true);
    cv.setUint16(28, nameBytes.byteLength, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    centralChunks.push(central);
    offset += local.byteLength + data.byteLength;
  }

  let centralSize = 0;
  for (const c of centralChunks) centralSize += c.byteLength;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, centralChunks.length, true);
  ev.setUint16(10, centralChunks.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.byteLength;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const ch of localChunks) {
    result.set(ch, pos);
    pos += ch.byteLength;
  }
  for (const ch of centralChunks) {
    result.set(ch, pos);
    pos += ch.byteLength;
  }
  result.set(eocd, pos);
  return result;
}

// ============================================================================
// PHOTOSHOP CC EXTENSIONS: RESIZE, CANVAS RESIZE, MULTI-FORMAT EXPORT & HISTORY
// ============================================================================

export type PhotoResampleMode = 'high' | 'medium' | 'pixelated';

export type CanvasAnchor9 = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br';

export type PhotoExportFormatId =
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp'
  | 'image/bmp'
  | 'image/x-icon'
  | 'image/avif'
  | 'image/svg+xml';

export type PhotoOutputSizePresetId =
  | 'original'
  | 'custom'
  | '4k-uhd'
  | '2k-qhd'
  | 'fhd-1080'
  | 'hd-720'
  | 'album-3000'
  | 'ig-square-1080'
  | 'ig-portrait-1080'
  | 'reels-1080x1920'
  | 'yt-thumb-1280'
  | 'print-4x6-300dpi'
  | 'print-a4-300dpi';

export interface PhotoExportFormatSpec {
  id: PhotoExportFormatId;
  label: string;
  shortLabel: string;
  extension: string;
  supportsQuality: boolean;
  supportsAlpha: boolean;
  description: string;
}

export const PHOTO_EXPORT_FORMATS: ReadonlyArray<PhotoExportFormatSpec> = [
  {
    id: 'image/png',
    label: 'PNG — Lossless Master',
    shortLabel: 'PNG',
    extension: 'png',
    supportsQuality: false,
    supportsAlpha: true,
    description: 'Lossless 24/32-bit RGBA with full transparency support.',
  },
  {
    id: 'image/jpeg',
    label: 'JPEG — Pro Photography',
    shortLabel: 'JPG',
    extension: 'jpg',
    supportsQuality: true,
    supportsAlpha: false,
    description: 'Universal photographic delivery with adjustable compression.',
  },
  {
    id: 'image/webp',
    label: 'WebP — Modern Web & Alpha',
    shortLabel: 'WEBP',
    extension: 'webp',
    supportsQuality: true,
    supportsAlpha: true,
    description: 'Compact modern web format with transparency and sharp edges.',
  },
  {
    id: 'image/bmp',
    label: 'BMP — Uncompressed Bitmap',
    shortLabel: 'BMP',
    extension: 'bmp',
    supportsQuality: false,
    supportsAlpha: true,
    description: 'Raw 32-bit uncompressed bitmap for legacy & print workflows.',
  },
  {
    id: 'image/x-icon',
    label: 'ICO — Windows & Favicon',
    shortLabel: 'ICO',
    extension: 'ico',
    supportsQuality: false,
    supportsAlpha: true,
    description: 'App icon & website favicon container (auto-fit up to 256×256).',
  },
  {
    id: 'image/avif',
    label: 'AVIF — Next-Gen HDR Web',
    shortLabel: 'AVIF',
    extension: 'avif',
    supportsQuality: true,
    supportsAlpha: true,
    description: 'Ultra-efficient next-gen codec (graceful WebP fallback if unsupported).',
  },
  {
    id: 'image/svg+xml',
    label: 'SVG — Scalable Container',
    shortLabel: 'SVG',
    extension: 'svg',
    supportsQuality: false,
    supportsAlpha: true,
    description: 'Scalable SVG document wrapping crisp lossless artwork.',
  },
];

export interface PhotoOutputSizePreset {
  id: PhotoOutputSizePresetId;
  label: string;
  category: 'Standard' | 'Social' | 'Music & Web' | 'Print (300 DPI)';
  width: number | null;
  height: number | null;
  detail: string;
}

export const PHOTO_OUTPUT_SIZE_PRESETS: ReadonlyArray<PhotoOutputSizePreset> = [
  { id: 'original', label: 'Original Size', category: 'Standard', width: null, height: null, detail: 'Keep current canvas pixels' },
  { id: '4k-uhd', label: '4K UHD (3840×2160)', category: 'Standard', width: 3840, height: 2160, detail: '16:9 Cinema / 4K Display' },
  { id: '2k-qhd', label: '2K QHD (2560×1440)', category: 'Standard', width: 2560, height: 1440, detail: '16:9 High-Res Monitor' },
  { id: 'fhd-1080', label: 'Full HD (1920×1080)', category: 'Standard', width: 1920, height: 1080, detail: '16:9 Broadcast / Web' },
  { id: 'hd-720', label: 'HD (1280×720)', category: 'Standard', width: 1280, height: 720, detail: '16:9 Compact HD' },
  { id: 'album-3000', label: 'Album Master (3000×3000)', category: 'Music & Web', width: 3000, height: 3000, detail: 'Spotify / Apple Music / Vinyl' },
  { id: 'yt-thumb-1280', label: 'YouTube Thumb (1280×720)', category: 'Music & Web', width: 1280, height: 720, detail: '16:9 Thumbnail Master' },
  { id: 'ig-square-1080', label: 'Instagram Square (1080×1080)', category: 'Social', width: 1080, height: 1080, detail: '1:1 Feed Post' },
  { id: 'ig-portrait-1080', label: 'Instagram 4:5 (1080×1350)', category: 'Social', width: 1080, height: 1350, detail: '4:5 High-Engagement Post' },
  { id: 'reels-1080x1920', label: 'Reels / Story (1080×1920)', category: 'Social', width: 1080, height: 1920, detail: '9:16 Vertical Fullscreen' },
  { id: 'print-4x6-300dpi', label: '4×6" Print (1800×1200)', category: 'Print (300 DPI)', width: 1800, height: 1200, detail: '300 DPI Photo Print' },
  { id: 'print-a4-300dpi', label: 'A4 Poster (2480×3508)', category: 'Print (300 DPI)', width: 2480, height: 3508, detail: '300 DPI ISO A4 Print' },
  { id: 'custom', label: 'Custom Dimensions…', category: 'Standard', width: null, height: null, detail: 'Set exact width & height' },
];

export const PHOTOSHOP_FONT_FAMILIES: ReadonlyArray<{ id: string; label: string }> = [
  { id: '"Plus Jakarta Sans", system-ui, sans-serif', label: 'Plus Jakarta Sans' },
  { id: '"Inter", system-ui, sans-serif', label: 'Inter Clean' },
  { id: 'Impact, "Arial Black", sans-serif', label: 'Impact Poster' },
  { id: 'Georgia, "Times New Roman", serif', label: 'Georgia Editorial' },
  { id: '"JetBrains Mono", Consolas, monospace', label: 'JetBrains Mono' },
  { id: '"Trebuchet MS", Helvetica, sans-serif', label: 'Trebuchet Modern' },
  { id: '"Playfair Display", Georgia, serif', label: 'Playfair Serif' },
  { id: '"Arial Narrow", "Oswald", sans-serif', label: 'Condensed Display' },
  { id: 'Verdana, Geneva, sans-serif', label: 'Verdana Wide' },
  { id: '"Brush Script MT", "Segoe Script", cursive', label: 'Studio Script' },
];

export const PHOTOSHOP_BLEND_MODES: ReadonlyArray<{ id: PhotoBlendMode; label: string }> = [
  { id: 'source-over', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'screen', label: 'Screen' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'soft-light', label: 'Soft Light' },
  { id: 'hard-light', label: 'Hard Light' },
  { id: 'color-dodge', label: 'Color Dodge' },
  { id: 'difference', label: 'Difference' },
  { id: 'luminosity', label: 'Luminosity' },
];

export function createDefaultTextLayer(index = 1, text = 'STUDIO TITLE'): PhotoTextLayer {
  return {
    id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Text Layer ${index}`,
    text,
    xNorm: 0.5,
    yNorm: 0.5,
    fontFamily: PHOTOSHOP_FONT_FAMILIES[0].id,
    fontSizePx: 72,
    fontWeight: 800,
    italic: false,
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 0,
    shadowBlur: 14,
    shadowColor: 'rgba(0,0,0,0.75)',
    letterSpacing: 2,
    opacity: 1,
    rotationDeg: 0,
    align: 'center',
    bgEnabled: false,
    bgColor: '#000000',
    bgOpacity: 0.55,
    blendMode: 'source-over',
    visible: true,
    locked: false,
  };
}

export function createDefaultShapeLayer(
  shape: PhotoShapeKind = 'rect',
  index = 1
): PhotoShapeLayer {
  return {
    id: `shp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${shape.charAt(0).toUpperCase() + shape.slice(1)} ${index}`,
    shape,
    xNorm: 0.5,
    yNorm: 0.5,
    widthNorm: 0.28,
    heightNorm: shape === 'line' || shape === 'arrow' ? 0.08 : 0.22,
    fillColor: '#2680eb',
    fillOpacity: shape === 'line' || shape === 'arrow' ? 0 : 0.35,
    strokeColor: '#ffffff',
    strokeWidth: 4,
    cornerRadius: shape === 'rect' ? 8 : 0,
    rotationDeg: 0,
    opacity: 1,
    blendMode: 'source-over',
    visible: true,
    locked: false,
  };
}

export function computeResizedDimensions(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  lockAspect: boolean,
  changedAxis: 'width' | 'height'
): { width: number; height: number } {
  const safeSrcW = Math.max(1, Math.round(srcW));
  const safeSrcH = Math.max(1, Math.round(srcH));
  const aspect = safeSrcW / safeSrcH;

  let nextW = Math.max(16, Math.min(8192, Math.round(Number.isFinite(targetW) ? targetW : safeSrcW)));
  let nextH = Math.max(16, Math.min(8192, Math.round(Number.isFinite(targetH) ? targetH : safeSrcH)));

  if (lockAspect) {
    if (changedAxis === 'width') {
      nextH = Math.max(16, Math.min(8192, Math.round(nextW / aspect)));
    } else {
      nextW = Math.max(16, Math.min(8192, Math.round(nextH * aspect)));
    }
  }
  return { width: nextW, height: nextH };
}

export function resolveCanvasResizePlacement(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  anchor: CanvasAnchor9
): { dx: number; dy: number } {
  const col = anchor[1]; // l, c, r
  const row = anchor[0]; // t, m, b

  const dx =
    col === 'l'
      ? 0
      : col === 'r'
        ? Math.round(targetW - srcW)
        : Math.round((targetW - srcW) * 0.5);

  const dy =
    row === 't'
      ? 0
      : row === 'b'
        ? Math.round(targetH - srcH)
        : Math.round((targetH - srcH) * 0.5);

  return { dx, dy };
}

export function resolveExportTargetDimensions(
  srcW: number,
  srcH: number,
  presetId: PhotoOutputSizePresetId,
  customW: number,
  customH: number,
  scalePct = 100
): { width: number; height: number } {
  const safeSrcW = Math.max(16, Math.round(srcW));
  const safeSrcH = Math.max(16, Math.round(srcH));
  const scaleFactor = clampRange(scalePct, 10, 400) / 100;

  if (presetId === 'original') {
    return {
      width: Math.max(16, Math.min(8192, Math.round(safeSrcW * scaleFactor))),
      height: Math.max(16, Math.min(8192, Math.round(safeSrcH * scaleFactor))),
    };
  }
  if (presetId === 'custom') {
    return {
      width: Math.max(16, Math.min(8192, Math.round(customW || safeSrcW))),
      height: Math.max(16, Math.min(8192, Math.round(customH || safeSrcH))),
    };
  }

  const preset = PHOTO_OUTPUT_SIZE_PRESETS.find((p) => p.id === presetId);
  if (preset && preset.width && preset.height) {
    return { width: preset.width, height: preset.height };
  }
  return { width: safeSrcW, height: safeSrcH };
}

/**
 * Pure client-side 32-bit BGRA Windows BMP encoder (zero dependencies, valid across all OS viewers).
 */
export function encodeRgbaToBmpBytes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Uint8Array {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const pixelBytes = safeW * safeH * 4;
  const headerSize = 54;
  const out = new Uint8Array(headerSize + pixelBytes);
  const view = new DataView(out.buffer);

  // BITMAPFILEHEADER (14 bytes)
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, headerSize + pixelBytes, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, headerSize, true);

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true);
  view.setInt32(18, safeW, true);
  view.setInt32(22, -safeH, true); // Top-down DIB
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 32, true); // 32 bpp BGRA
  view.setUint32(30, 0, true); // BI_RGB
  view.setUint32(34, pixelBytes, true);
  view.setInt32(38, 11811, true); // 300 DPI X
  view.setInt32(42, 11811, true); // 300 DPI Y
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  for (let i = 0; i < safeW * safeH; i += 1) {
    const srcOff = i * 4;
    const dstOff = headerSize + srcOff;
    out[dstOff] = rgba[srcOff + 2]; // B
    out[dstOff + 1] = rgba[srcOff + 1]; // G
    out[dstOff + 2] = rgba[srcOff]; // R
    out[dstOff + 3] = rgba[srcOff + 3]; // A
  }

  return out;
}

/**
 * Wraps PNG bytes into a valid Windows/Favicon .ICO container (PNG-compressed ICONDIR + ICONDIRENTRY).
 */
export function encodePngBytesToIcoBytes(
  pngBytes: Uint8Array,
  width: number,
  height: number
): Uint8Array {
  const headerLen = 6 + 16;
  const out = new Uint8Array(headerLen + pngBytes.byteLength);
  const view = new DataView(out.buffer);

  // ICONDIR (6 bytes)
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, 1, true); // image count = 1

  // ICONDIRENTRY (16 bytes)
  out[6] = width >= 256 ? 0 : Math.max(1, Math.round(width));
  out[7] = height >= 256 ? 0 : Math.max(1, Math.round(height));
  out[8] = 0; // palette colors
  out[9] = 0; // reserved
  view.setUint16(10, 1, true); // color planes
  view.setUint16(12, 32, true); // bits per pixel
  view.setUint32(14, pngBytes.byteLength, true); // payload size
  view.setUint32(18, headerLen, true); // payload offset

  out.set(pngBytes, headerLen);
  return out;
}

export function wrapPngDataUrlInSvg(pngDataUrl: string, width: number, height: number): string {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${safeW}" height="${safeH}" viewBox="0 0 ${safeW} ${safeH}">`,
    `  <image href="${pngDataUrl}" width="${safeW}" height="${safeH}" preserveAspectRatio="none" />`,
    `</svg>`,
  ].join('\n');
}

export function estimateExportFileSizeBytes(
  width: number,
  height: number,
  format: PhotoExportFormatId,
  qualityPct = 92
): number {
  const pixels = Math.max(1, Math.round(width) * Math.round(height));
  const q = clampRange(qualityPct, 40, 100) / 100;
  switch (format) {
    case 'image/bmp':
      return 54 + pixels * 4;
    case 'image/png':
      return Math.round(pixels * 1.45);
    case 'image/svg+xml':
      return Math.round(pixels * 1.95);
    case 'image/x-icon': {
      const icoPixels = Math.min(256, width) * Math.min(256, height);
      return Math.round(icoPixels * 1.35 + 22);
    }
    case 'image/jpeg':
      return Math.round(pixels * (0.12 + 0.58 * q * q));
    case 'image/webp':
      return Math.round(pixels * (0.08 + 0.36 * q * q));
    case 'image/avif':
      return Math.round(pixels * (0.05 + 0.24 * q * q));
    default:
      return Math.round(pixels * 0.8);
  }
}

/**
 * Edge-preserving local Unsharp Mask pass for instant offline 2× / 4× Super-Resolution sharpening.
 */
export function applyLocalSuperResSharpenRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 0.62
): Uint8ClampedArray {
  if (width < 3 || height < 3) return new Uint8ClampedArray(rgba);
  const out = new Uint8ClampedArray(rgba);
  const k = clampRange(strength, 0, 1.5);

  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width * 4;
    const rowUp = (y - 1) * width * 4;
    const rowDn = (y + 1) * width * 4;
    for (let x = 1; x < width - 1; x += 1) {
      const i = row + x * 4;
      for (let c = 0; c < 3; c += 1) {
        const center = rgba[i + c];
        const blur =
          (rgba[rowUp + x * 4 + c] +
            rgba[rowDn + x * 4 + c] +
            rgba[row + (x - 1) * 4 + c] +
            rgba[row + (x + 1) * 4 + c]) *
          0.25;
        const detail = center - blur;
        // Soft-threshold tiny noise while crisping real edges
        const edgeFactor = Math.abs(detail) > 2.5 ? k : k * 0.25;
        out[i + c] = Math.round(clampRange(center + detail * edgeFactor, 0, 255));
      }
      out[i + 3] = rgba[i + 3];
    }
  }
  return out;
}

export interface PhotoHistoryEntry<T> {
  id: string;
  label: string;
  timestamp: number;
  state: T;
}

export interface PhotoHistoryStack<T> {
  entries: Array<PhotoHistoryEntry<T>>;
  index: number;
}

export function createPhotoHistory<T>(initialState: T, label = 'Original'): PhotoHistoryStack<T> {
  return {
    entries: [{ id: 'hist-0', label, timestamp: Date.now(), state: initialState }],
    index: 0,
  };
}

export function pushPhotoHistory<T>(
  stack: PhotoHistoryStack<T>,
  nextState: T,
  label: string,
  maxEntries = 30
): PhotoHistoryStack<T> {
  const truncated = stack.entries.slice(0, stack.index + 1);
  const nextEntry: PhotoHistoryEntry<T> = {
    id: `hist-${Date.now()}-${truncated.length}`,
    label,
    timestamp: Date.now(),
    state: nextState,
  };
  const combined = [...truncated, nextEntry];
  const trimmed = combined.length > maxEntries ? combined.slice(combined.length - maxEntries) : combined;
  return {
    entries: trimmed,
    index: trimmed.length - 1,
  };
}

export function undoPhotoHistory<T>(stack: PhotoHistoryStack<T>): {
  stack: PhotoHistoryStack<T>;
  state: T | null;
} {
  if (stack.index <= 0) return { stack, state: null };
  const nextIndex = stack.index - 1;
  return {
    stack: { ...stack, index: nextIndex },
    state: stack.entries[nextIndex].state,
  };
}

export function redoPhotoHistory<T>(stack: PhotoHistoryStack<T>): {
  stack: PhotoHistoryStack<T>;
  state: T | null;
} {
  if (stack.index >= stack.entries.length - 1) return { stack, state: null };
  const nextIndex = stack.index + 1;
  return {
    stack: { ...stack, index: nextIndex },
    state: stack.entries[nextIndex].state,
  };
}


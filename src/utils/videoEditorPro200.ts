/**
 * TRGVC Studio — Pro Video Editor & 200-Feature Multi-Format NLE Engine
 * Pure, deterministic TypeScript logic (zero DOM dependency) covering:
 * - 12 Multi-Format Video Containers & Codecs (MP4 HEVC/H.264/AV1, WebM VP9, MOV Studio/ProRes 422, MKV HEVC/H.264, AVI MJPEG, MPEG-TS, GIF, WebP)
 * - 40 Cinema Color Grade & Film LUT Presets
 * - 24 Video Transitions (Canvas + FFmpeg xfade)
 * - 24 Speed Ramp & Motion Curves
 * - 24 Smart Crop, Aspect & Reframe Presets
 * - 24 Video VFX, Lens & Stylize Filters
 * - 24 Animated Title, Lower-Third & Slate Templates
 * - 20 Multi-Format Transcode & Delivery Recipes
 * - 20 NLE Timeline, Sync & Broadcast Engineering Tools
 * Total Catalog: 200 distinct, executable video editing & format features.
 */

export type VideoEditorFormatId =
  | 'mp4-hevc'
  | 'mp4-h264'
  | 'webm-vp9'
  | 'mov-studio'
  | 'mov-prores'
  | 'mkv-hevc'
  | 'mkv-h264'
  | 'avi-mjpeg'
  | 'ts-mpeg'
  | 'gif-hq'
  | 'webp-anim'
  | 'mp4-av1';

export interface VideoEditorFormatSpec {
  id: VideoEditorFormatId;
  label: string;
  shortLabel: string;
  extension: 'mp4' | 'webm' | 'mov' | 'mkv' | 'avi' | 'ts' | 'gif' | 'webp';
  mimeType: string;
  videoCodec: string;
  audioCodec: string;
  category: 'universal' | 'pro-nle' | 'broadcast' | 'web-loop';
  supportsAudio: boolean;
  description: string;
  defaultBitrateMbps: number;
}

export const VIDEO_EDITOR_FORMATS: readonly VideoEditorFormatSpec[] = [
  {
    id: 'mp4-h264',
    label: 'MP4 · H.264 (AVC)',
    shortLabel: 'MP4 H.264',
    extension: 'mp4',
    mimeType: 'video/mp4',
    videoCodec: 'libx264',
    audioCodec: 'AAC 320k',
    category: 'universal',
    supportsAudio: true,
    description: 'Universal social, web, mobile, and desktop playback with faststart streaming.',
    defaultBitrateMbps: 18,
  },
  {
    id: 'mp4-hevc',
    label: 'MP4 · H.265 (HEVC)',
    shortLabel: 'MP4 HEVC',
    extension: 'mp4',
    mimeType: 'video/mp4',
    videoCodec: 'libx265',
    audioCodec: 'AAC 320k',
    category: 'universal',
    supportsAudio: true,
    description: 'High-efficiency 4K cinema compression with Apple/QuickTime hvc1 tagging.',
    defaultBitrateMbps: 24,
  },
  {
    id: 'webm-vp9',
    label: 'WebM · VP9',
    shortLabel: 'WebM VP9',
    extension: 'webm',
    mimeType: 'video/webm',
    videoCodec: 'libvpx-vp9',
    audioCodec: 'Opus 256k',
    category: 'web-loop',
    supportsAudio: true,
    description: 'Open royalty-free web video tuned for YouTube, browsers, and HTML5 embeds.',
    defaultBitrateMbps: 14,
  },
  {
    id: 'mov-studio',
    label: 'MOV · QuickTime Master',
    shortLabel: 'MOV Master',
    extension: 'mov',
    mimeType: 'video/quicktime',
    videoCodec: 'libx264',
    audioCodec: '24-bit PCM',
    category: 'pro-nle',
    supportsAudio: true,
    description: 'High-bitrate QuickTime MOV with uncompressed 24-bit PCM audio for pro NLE timelines.',
    defaultBitrateMbps: 35,
  },
  {
    id: 'mov-prores',
    label: 'MOV · Apple ProRes 422',
    shortLabel: 'ProRes 422',
    extension: 'mov',
    mimeType: 'video/quicktime',
    videoCodec: 'prores_ks',
    audioCodec: '24-bit PCM',
    category: 'pro-nle',
    supportsAudio: true,
    description: 'Intra-frame 10-bit 4:2:2 studio intermediate mezzanine codec for zero-lag NLE timelines.',
    defaultBitrateMbps: 110,
  },
  {
    id: 'mkv-hevc',
    label: 'MKV · Matroska HEVC + FLAC',
    shortLabel: 'MKV HEVC',
    extension: 'mkv',
    mimeType: 'video/x-matroska',
    videoCodec: 'libx265',
    audioCodec: 'FLAC Lossless',
    category: 'pro-nle',
    supportsAudio: true,
    description: 'Archival Matroska container pairing H.265 video with bit-exact lossless FLAC audio.',
    defaultBitrateMbps: 26,
  },
  {
    id: 'mkv-h264',
    label: 'MKV · Matroska H.264',
    shortLabel: 'MKV H.264',
    extension: 'mkv',
    mimeType: 'video/x-matroska',
    videoCodec: 'libx264',
    audioCodec: 'AAC 320k',
    category: 'universal',
    supportsAudio: true,
    description: 'Resilient open Matroska container ideal for OBS, VLC, and multi-track archiving.',
    defaultBitrateMbps: 20,
  },
  {
    id: 'avi-mjpeg',
    label: 'AVI · Broadcast MJPEG',
    shortLabel: 'AVI MJPEG',
    extension: 'avi',
    mimeType: 'video/x-msvideo',
    videoCodec: 'mjpeg',
    audioCodec: '16-bit PCM',
    category: 'broadcast',
    supportsAudio: true,
    description: 'Frame-accurate legacy Windows & broadcast AVI with intra-frame Motion JPEG.',
    defaultBitrateMbps: 42,
  },
  {
    id: 'ts-mpeg',
    label: 'MPEG-TS · Broadcast Stream',
    shortLabel: 'MPEG-TS',
    extension: 'ts',
    mimeType: 'video/mp2t',
    videoCodec: 'libx264',
    audioCodec: 'AAC 256k',
    category: 'broadcast',
    supportsAudio: true,
    description: 'Packetized transport stream built for IPTV, HLS ingestion, and live broadcast decks.',
    defaultBitrateMbps: 16,
  },
  {
    id: 'gif-hq',
    label: 'GIF · High-Quality Loop',
    shortLabel: 'GIF Loop',
    extension: 'gif',
    mimeType: 'image/gif',
    videoCodec: 'gif-palettegen',
    audioCodec: 'Silent',
    category: 'web-loop',
    supportsAudio: false,
    description: '2-pass adaptive 256-color palette GIF with Floyd-Steinberg dithering for social loops.',
    defaultBitrateMbps: 8,
  },
  {
    id: 'webp-anim',
    label: 'WebP · Animated Social',
    shortLabel: 'Anim WebP',
    extension: 'webp',
    mimeType: 'image/webp',
    videoCodec: 'libwebp',
    audioCodec: 'Silent',
    category: 'web-loop',
    supportsAudio: false,
    description: 'Ultra-compact 24-bit animated WebP loop (~60% smaller than GIF with richer color).',
    defaultBitrateMbps: 5,
  },
  {
    id: 'mp4-av1',
    label: 'MP4 · Ultra-Compact Stream',
    shortLabel: 'MP4 Compact',
    extension: 'mp4',
    mimeType: 'video/mp4',
    videoCodec: 'libx264-compact',
    audioCodec: 'AAC 192k',
    category: 'universal',
    supportsAudio: true,
    description: 'High-compression streaming MP4 optimized for instant Discord, Slack, and web sharing.',
    defaultBitrateMbps: 6,
  },
];

export const ACCEPTED_VIDEO_INPUT_EXTENSIONS = [
  '.mp4',
  '.mov',
  '.webm',
  '.mkv',
  '.avi',
  '.m4v',
  '.ts',
  '.mts',
  '.m2ts',
  '.mxf',
  '.braw',
  '.r3d',
  '.dng',
  '.raw',
  '.y4m',
  '.hevc',
  '.h265',
  '.h264',
  '.av1',
  '.prores',
  '.dnxhr',
  '.dnxhd',
  '.mpg',
  '.mpeg',
  '.vob',
  '.3gp',
  '.flv',
  '.ogv',
  '.wmv',
  '.gif',
] as const;

export function getVideoEditorFormatSpec(id: unknown): VideoEditorFormatSpec {
  return (
    VIDEO_EDITOR_FORMATS.find((f) => f.id === id) ?? VIDEO_EDITOR_FORMATS[0]
  );
}

// ============================================================================
// CORE VIDEO EDITOR DATA STRUCTURES
// ============================================================================

export interface VideoColorGradeSettings {
  presetId: string;
  brightness: number; // -0.5 .. 0.5 (0 neutral)
  contrast: number; // 0.5 .. 2.0 (1 neutral)
  saturation: number; // 0 .. 2.5 (1 neutral)
  exposure: number; // -1.0 .. 1.0 (0 neutral)
  temperature: number; // -100 .. 100 (0 neutral)
  hueRotateDeg: number; // -180 .. 180
  sepia: number; // 0 .. 1
  vignette: number; // 0 .. 1
  sharpen: number; // 0 .. 1
  blurPx: number; // 0 .. 12
  grainAmount?: number; // 0 .. 1 (After Effects film grain)
  vfxMixPct?: number; // 0 .. 100 (VFX overlay blend opacity)
  grayscale: boolean;
  invert: boolean;
}

export const DEFAULT_VIDEO_COLOR_GRADE: VideoColorGradeSettings = {
  presetId: 'cg-neutral',
  brightness: 0,
  contrast: 1,
  saturation: 1,
  exposure: 0,
  temperature: 0,
  hueRotateDeg: 0,
  sepia: 0,
  vignette: 0,
  sharpen: 0,
  blurPx: 0,
  grainAmount: 0,
  vfxMixPct: 100,
  grayscale: false,
  invert: false,
};

export interface VideoTransformSettings {
  cropPresetId: string;
  targetAspect: 'source' | '16:9' | '9:16' | '1:1' | '4:5' | '4:3' | '21:9';
  rotateDeg: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
  zoomPct: number; // 100 .. 250
  panX: number; // -50 .. 50
  panY: number; // -50 .. 50
  fitMode: 'cover' | 'contain';
}

export const DEFAULT_VIDEO_TRANSFORM: VideoTransformSettings = {
  cropPresetId: 'crop-16x9',
  targetAspect: '16:9',
  rotateDeg: 0,
  flipHorizontal: false,
  flipVertical: false,
  zoomPct: 100,
  panX: 0,
  panY: 0,
  fitMode: 'cover',
};

export interface VideoTitleOverlaySettings {
  enabled: boolean;
  templateId: string;
  headline: string;
  subtitle: string;
  position: 'top' | 'center' | 'lower-third' | 'bottom-right';
  accentColor: string;
  showTimecodeBurnIn: boolean;
  showSafeGuides: boolean;
}

export const DEFAULT_VIDEO_TITLE_OVERLAY: VideoTitleOverlaySettings = {
  enabled: false,
  templateId: 'title-lower-third',
  headline: 'TRGVC STUDIO CUT',
  subtitle: '4K MASTER SEQUENCE',
  position: 'lower-third',
  accentColor: '#31a8ff',
  showTimecodeBurnIn: false,
  showSafeGuides: false,
};

export type AudioCrossfadeType =
  | 'none'
  | 'constant-power'
  | 'constant-gain'
  | 'exponential';

export interface VideoClipItem {
  id: string;
  name: string;
  sourceKind: 'upload' | 'demo';
  fileIndex: number; // maps to uploaded file index or 0 for demo
  sourceDurationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  speed: number; // 0.25 .. 8.0
  reversed: boolean;
  volumePct: number; // 0 .. 200
  muted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  transitionInId: string;
  transitionDurationSec: number;
  /** Independent outgoing/ending transition (e.g. Dip to Black at the end of a clip or sequence) */
  transitionOutId?: string;
  transitionOutDurationSec?: number;
  /** Independent per-cut audio crossfade between the previous clip and this clip */
  audioCrossfadeId?: AudioCrossfadeType;
  /** Audio crossfade duration in seconds (0.1 .. 4.0) */
  audioCrossfadeDurationSec?: number;
  vfxId: string;
  /** Multi-effect VFX stack allowing multiple visual filters on the same clip simultaneously */
  vfxIds?: string[];
  /** Optional independent on-canvas free transform box (percentage of canvas 0..100). Defaults to full frame (0, 0, 100, 100). */
  frameXPct?: number;
  frameYPct?: number;
  frameWidthPct?: number;
  frameHeightPct?: number;
  colorTag: string;
}

export type VideoExportAudioMixMode = 'mix' | 'added-only' | 'original-only';

export interface VideoEditorExportOptions {
  formatId: VideoEditorFormatId;
  width: number;
  height: number;
  fps: 24 | 25 | 30 | 50 | 60;
  bitrateMbps: number;
  replaceWithStudioAudio: boolean;
  /** Controls how original video audio (A1) and added timeline audio tracks (A2/A3+) are exported. */
  audioMixMode?: VideoExportAudioMixMode;
  audioFadeInSec: number;
  audioFadeOutSec: number;
  deinterlace: boolean;
  denoise: boolean;
  stabilizeGuard: boolean;
}

export const DEFAULT_VIDEO_EXPORT_OPTIONS: VideoEditorExportOptions = {
  formatId: 'mp4-h264',
  width: 1920,
  height: 1080,
  fps: 30,
  bitrateMbps: 18,
  replaceWithStudioAudio: false,
  audioMixMode: 'mix',
  audioFadeInSec: 0,
  audioFadeOutSec: 0,
  deinterlace: false,
  denoise: false,
  stabilizeGuard: false,
};

// ============================================================================
// 1. 40 CINEMA COLOR GRADE & FILM LUT PRESETS
// ============================================================================

export interface VideoColorGradePreset {
  id: string;
  name: string;
  category: 'cinema' | 'film' | 'broadcast' | 'noir' | 'neon' | 'vintage';
  description: string;
  patch: Partial<VideoColorGradeSettings>;
}

export const VIDEO_COLOR_GRADE_PRESETS: readonly VideoColorGradePreset[] = [
  { id: 'cg-neutral', name: 'Rec.709 Neutral', category: 'broadcast', description: 'Clean unmodified studio reference color.', patch: { brightness: 0, contrast: 1, saturation: 1, exposure: 0, temperature: 0, hueRotateDeg: 0, sepia: 0, vignette: 0, sharpen: 0, grayscale: false, invert: false } },
  { id: 'cg-teal-orange', name: 'Blockbuster Teal & Orange', category: 'cinema', description: 'Classic theatrical contrast with warm skin highlights and cool shadows.', patch: { contrast: 1.18, saturation: 1.22, temperature: 12, hueRotateDeg: -6, vignette: 0.25, sharpen: 0.2 } },
  { id: 'cg-kodak-2383', name: 'Kodak 2383 Print Film', category: 'film', description: 'Rich print-film density with warm midtones and controlled highlights.', patch: { contrast: 1.22, saturation: 1.15, temperature: 16, sepia: 0.08, vignette: 0.3 } },
  { id: 'cg-kodak-portra', name: 'Portra 400 Natural', category: 'film', description: 'Soft warm pastels and natural skin-tone rolloff.', patch: { brightness: 0.04, contrast: 0.96, saturation: 1.08, temperature: 18, sepia: 0.06, vignette: 0.12 } },
  { id: 'cg-fuji-velvia', name: 'Fuji Velvia 50 Vivid', category: 'film', description: 'High-impact landscape saturation and deep obsidian blacks.', patch: { contrast: 1.24, saturation: 1.48, temperature: -4, sharpen: 0.3 } },
  { id: 'cg-fuji-eterna', name: 'Fuji Eterna Cinema', category: 'cinema', description: 'Understated low-contrast motion-picture shadow latitude.', patch: { brightness: 0.02, contrast: 0.92, saturation: 0.88, temperature: -8, vignette: 0.18 } },
  { id: 'cg-cinestill-800t', name: 'CineStill 800T Tungsten', category: 'film', description: 'Cool tungsten city-night cast with luminous highlight pop.', patch: { contrast: 1.16, saturation: 1.18, temperature: -28, hueRotateDeg: -10, vignette: 0.32 } },
  { id: 'cg-arri-logc', name: 'ARRI Alexa Clean Grade', category: 'cinema', description: 'Balanced studio cinema curve with smooth highlight compression.', patch: { contrast: 1.12, saturation: 1.06, temperature: 4, sharpen: 0.15, vignette: 0.15 } },
  { id: 'cg-red-ipp2', name: 'RED IPP2 Punch', category: 'cinema', description: 'Crisp digital cinema clarity with bold micro-contrast.', patch: { contrast: 1.2, saturation: 1.14, sharpen: 0.35, vignette: 0.18 } },
  { id: 'cg-sony-scinetone', name: 'Sony S-Cinetone Soft', category: 'broadcast', description: 'Creamy midtones and gentle highlight rolloff for interviews.', patch: { brightness: 0.03, contrast: 1.05, saturation: 1.04, temperature: 6 } },
  { id: 'cg-bleach-bypass', name: 'Bleach Bypass Silver', category: 'cinema', description: 'Desaturated high-contrast metallic action thriller look.', patch: { contrast: 1.42, saturation: 0.45, brightness: -0.04, vignette: 0.38, sharpen: 0.35 } },
  { id: 'cg-blade-amber', name: 'Desert Amber 2049', category: 'cinema', description: 'Hazy sodium-orange dystopian atmosphere.', patch: { contrast: 1.15, saturation: 1.25, temperature: 58, sepia: 0.28, vignette: 0.34 } },
  { id: 'cg-nordic-slate', name: 'Nordic Cold Slate', category: 'cinema', description: 'Crisp Scandinavian blue-gray steel tones for drama.', patch: { contrast: 1.14, saturation: 0.72, temperature: -42, hueRotateDeg: -8, vignette: 0.24 } },
  { id: 'cg-golden-hour', name: 'Golden Hour Sunset', category: 'cinema', description: 'Warm late-afternoon honey highlights and lifted shadows.', patch: { brightness: 0.05, contrast: 1.08, saturation: 1.26, temperature: 44, sepia: 0.14 } },
  { id: 'cg-blue-hour', name: 'Twilight Blue Hour', category: 'cinema', description: 'Deep cobalt dusk tone with cool ambient shadows.', patch: { brightness: -0.04, contrast: 1.12, saturation: 1.14, temperature: -46, vignette: 0.28 } },
  { id: 'cg-tokyo-cyber', name: 'Tokyo Night Neon', category: 'neon', description: 'Electric magenta-cyan street contrast for night music videos.', patch: { contrast: 1.28, saturation: 1.52, temperature: -16, hueRotateDeg: 18, vignette: 0.3 } },
  { id: 'cg-miami-vice', name: 'Miami Vapor Wave', category: 'neon', description: 'Vibrant pastel pink & turquoise coastal synth aesthetic.', patch: { brightness: 0.04, contrast: 1.12, saturation: 1.46, hueRotateDeg: -22 } },
  { id: 'cg-matrix-emerald', name: 'Emerald Code Green', category: 'neon', description: 'Sci-fi phosphor green shadow cast with high crispness.', patch: { contrast: 1.24, saturation: 1.12, hueRotateDeg: 68, temperature: -14, vignette: 0.3 } },
  { id: 'cg-ultraviolet-club', name: 'Ultraviolet Club Laser', category: 'neon', description: 'Deep indigo stage black with glowing violet midtones.', patch: { contrast: 1.3, saturation: 1.42, hueRotateDeg: -38, vignette: 0.36 } },
  { id: 'cg-crimson-thriller', name: 'Crimson Velvet Dark', category: 'neon', description: 'Moody ruby red highlights over dark charcoal.', patch: { brightness: -0.06, contrast: 1.26, saturation: 1.24, temperature: 32, hueRotateDeg: -14, vignette: 0.42 } },
  { id: 'cg-noir-classic', name: 'Silver Screen Noir', category: 'noir', description: 'High-contrast 1940s monochrome with dramatic shadow falloff.', patch: { grayscale: true, contrast: 1.45, brightness: -0.05, vignette: 0.48, sharpen: 0.25 } },
  { id: 'cg-ilford-hp5', name: 'Ilford HP5 Street B&W', category: 'noir', description: 'Balanced documentary black-and-white with smooth grays.', patch: { grayscale: true, contrast: 1.18, brightness: 0.02, vignette: 0.22 } },
  { id: 'cg-tri-x-400', name: 'Kodak Tri-X 400 Grit', category: 'noir', description: 'Punchy street-photography monochrome with deep blacks.', patch: { grayscale: true, contrast: 1.34, brightness: -0.02, sharpen: 0.4, vignette: 0.3 } },
  { id: 'cg-highkey-bw', name: 'High-Key Fashion B&W', category: 'noir', description: 'Bright editorial monochrome with airy luminous skin.', patch: { grayscale: true, brightness: 0.14, contrast: 1.16, sharpen: 0.2 } },
  { id: 'cg-sepia-archive', name: '1920s Archival Sepia', category: 'vintage', description: 'Warm museum print sepia with softened contrast.', patch: { sepia: 0.82, contrast: 1.08, saturation: 0.78, vignette: 0.42 } },
  { id: 'cg-super8-warm', name: 'Super 8 Home Movie', category: 'vintage', description: 'Nostalgic faded amber home-reel color cast.', patch: { brightness: 0.04, contrast: 0.94, saturation: 1.18, temperature: 34, sepia: 0.26, vignette: 0.36 } },
  { id: 'cg-vhs-1988', name: '1988 VHS Tape Wash', category: 'vintage', description: 'Slightly washed chroma with warm analog tracking lift.', patch: { brightness: 0.05, contrast: 0.9, saturation: 1.12, hueRotateDeg: 8, sepia: 0.16, blurPx: 0.6 } },
  { id: 'cg-polaroid-fade', name: 'Instant Film Fade', category: 'vintage', description: 'Lifted matte blacks and creamy cyan-warm nostalgia.', patch: { brightness: 0.06, contrast: 0.88, saturation: 0.92, temperature: 14, sepia: 0.2, vignette: 0.25 } },
  { id: 'cg-70s-kodachrome', name: '70s Kodachrome Warm', category: 'vintage', description: 'Bold retro reds, golden yellows, and rich vintage contrast.', patch: { contrast: 1.2, saturation: 1.32, temperature: 24, sepia: 0.12, vignette: 0.2 } },
  { id: 'cg-90s-mtv', name: '90s Music Video Punch', category: 'vintage', description: 'Cross-processed bold contrast with cool highlight pop.', patch: { contrast: 1.28, saturation: 1.35, hueRotateDeg: -12, sharpen: 0.3 } },
  { id: 'cg-broadcast-rec709', name: 'Broadcast News Crisp', category: 'broadcast', description: 'Clean legal-range broadcast grade with crisp detail.', patch: { contrast: 1.08, saturation: 1.04, sharpen: 0.32 } },
  { id: 'cg-youtube-hdr', name: 'YouTube Vivid Pop', category: 'broadcast', description: 'Eye-catching creator contrast and punchy color separation.', patch: { brightness: 0.02, contrast: 1.16, saturation: 1.28, sharpen: 0.28 } },
  { id: 'cg-documentary-raw', name: 'Documentary Natural', category: 'broadcast', description: 'Honest restrained tones for long-form storytelling.', patch: { contrast: 1.04, saturation: 0.94, temperature: 2 } },
  { id: 'cg-sport-stadium', name: 'Stadium Action Crisp', category: 'broadcast', description: 'High-clarity daylight punch for fast sports footage.', patch: { contrast: 1.18, saturation: 1.22, sharpen: 0.45 } },
  { id: 'cg-pastel-dream', name: 'Pastel Dream Airy', category: 'film', description: 'Bright low-contrast dreamy softness for music promos.', patch: { brightness: 0.1, contrast: 0.86, saturation: 0.92, temperature: 10, blurPx: 0.4 } },
  { id: 'cg-moody-forest', name: 'Moody Evergreen', category: 'cinema', description: 'Deep desaturated forest greens and earthy shadows.', patch: { brightness: -0.04, contrast: 1.18, saturation: 0.82, temperature: -10, hueRotateDeg: 14, vignette: 0.32 } },
  { id: 'cg-autumn-copper', name: 'Autumn Copper Grade', category: 'cinema', description: 'Rich burnt orange foliage and warm bronze tones.', patch: { contrast: 1.14, saturation: 1.24, temperature: 36, sepia: 0.15, vignette: 0.22 } },
  { id: 'cg-arctic-ice', name: 'Arctic Glacier Crisp', category: 'cinema', description: 'Bright icy cyan highlights and clean snow whites.', patch: { brightness: 0.06, contrast: 1.12, saturation: 0.95, temperature: -38, sharpen: 0.25 } },
  { id: 'cg-solar-invert', name: 'Negative Film Invert', category: 'neon', description: 'Experimental inverted negative film reel aesthetic.', patch: { invert: true, contrast: 1.15, saturation: 1.2 } },
  { id: 'cg-obsidian-studio', name: 'Obsidian Dark Stage', category: 'cinema', description: 'Crushed velvety studio blacks built for concert & visualizer edits.', patch: { brightness: -0.08, contrast: 1.32, saturation: 1.18, vignette: 0.38, sharpen: 0.22 } },
];

// ============================================================================
// 2. 24 VIDEO TRANSITION PRESETS
// ============================================================================

export interface VideoTransitionPreset {
  id: string;
  name: string;
  category: 'dissolve' | 'wipe' | 'motion' | 'stylized';
  ffmpegXfade: string;
  defaultDurationSec: number;
  description: string;
}

export const VIDEO_TRANSITION_PRESETS: readonly VideoTransitionPreset[] = [
  { id: 'tr-cut', name: 'Hard Cut', category: 'dissolve', ffmpegXfade: 'fade', defaultDurationSec: 0, description: 'Instant frame-accurate straight cut.' },
  { id: 'tr-dissolve', name: 'Cross Dissolve', category: 'dissolve', ffmpegXfade: 'fade', defaultDurationSec: 0.6, description: 'Smooth linear opacity blend between clips.' },
  { id: 'tr-dip-black', name: 'Dip to Black', category: 'dissolve', ffmpegXfade: 'fadeblack', defaultDurationSec: 0.8, description: 'Classic cinema fade through obsidian black.' },
  { id: 'tr-dip-white', name: 'Flash to White', category: 'dissolve', ffmpegXfade: 'fadewhite', defaultDurationSec: 0.5, description: 'Bright camera flash dissolve for beat drops.' },
  { id: 'tr-luma-fade', name: 'Luma Gray Fade', category: 'dissolve', ffmpegXfade: 'fadegrays', defaultDurationSec: 0.7, description: 'Luminance-weighted filmic transition.' },
  { id: 'tr-smooth-dissolve', name: 'Organic Dissolve', category: 'dissolve', ffmpegXfade: 'dissolve', defaultDurationSec: 0.65, description: 'Textured stochastic pixel dissolve.' },
  { id: 'tr-wipe-left', name: 'Wipe Left', category: 'wipe', ffmpegXfade: 'wipeleft', defaultDurationSec: 0.5, description: 'Clean editorial horizontal wipe leftward.' },
  { id: 'tr-wipe-right', name: 'Wipe Right', category: 'wipe', ffmpegXfade: 'wiperight', defaultDurationSec: 0.5, description: 'Clean editorial horizontal wipe rightward.' },
  { id: 'tr-wipe-up', name: 'Wipe Up', category: 'wipe', ffmpegXfade: 'wipeup', defaultDurationSec: 0.5, description: 'Vertical reveal sweeping upward.' },
  { id: 'tr-wipe-down', name: 'Wipe Down', category: 'wipe', ffmpegXfade: 'wipedown', defaultDurationSec: 0.5, description: 'Vertical reveal sweeping downward.' },
  { id: 'tr-wipe-diag-tl', name: 'Diagonal Wipe TL', category: 'wipe', ffmpegXfade: 'wipetl', defaultDurationSec: 0.55, description: 'Dynamic corner-to-corner slash reveal.' },
  { id: 'tr-wipe-diag-br', name: 'Diagonal Wipe BR', category: 'wipe', ffmpegXfade: 'wipebr', defaultDurationSec: 0.55, description: 'Reverse diagonal slash reveal.' },
  { id: 'tr-slide-left', name: 'Slide Push Left', category: 'motion', ffmpegXfade: 'slideleft', defaultDurationSec: 0.45, description: 'Fast horizontal whip-slide push.' },
  { id: 'tr-slide-right', name: 'Slide Push Right', category: 'motion', ffmpegXfade: 'slideright', defaultDurationSec: 0.45, description: 'Reverse horizontal whip-slide push.' },
  { id: 'tr-slide-up', name: 'Slide Push Up', category: 'motion', ffmpegXfade: 'slideup', defaultDurationSec: 0.45, description: 'Vertical social reel swipe transition.' },
  { id: 'tr-slide-down', name: 'Slide Push Down', category: 'motion', ffmpegXfade: 'slidedown', defaultDurationSec: 0.45, description: 'Downward reel push transition.' },
  { id: 'tr-smooth-left', name: 'Feather Whip Left', category: 'motion', ffmpegXfade: 'smoothleft', defaultDurationSec: 0.5, description: 'Soft feathered directional pan.' },
  { id: 'tr-smooth-right', name: 'Feather Whip Right', category: 'motion', ffmpegXfade: 'smoothright', defaultDurationSec: 0.5, description: 'Feathered reverse directional pan.' },
  { id: 'tr-zoom-in', name: 'Zoom Punch In', category: 'motion', ffmpegXfade: 'zoomin', defaultDurationSec: 0.45, description: 'High-energy music video punch zoom.' },
  { id: 'tr-iris-open', name: 'Iris Circle Open', category: 'stylized', ffmpegXfade: 'circleopen', defaultDurationSec: 0.65, description: 'Classic cinema circular aperture reveal.' },
  { id: 'tr-iris-close', name: 'Iris Circle Close', category: 'stylized', ffmpegXfade: 'circleclose', defaultDurationSec: 0.65, description: 'Circular aperture iris close.' },
  { id: 'tr-radial-clock', name: 'Radial Clock Sweep', category: 'stylized', ffmpegXfade: 'radial', defaultDurationSec: 0.7, description: '360-degree radial clock wipe.' },
  { id: 'tr-pixelize', name: 'Digital Pixelize', category: 'stylized', ffmpegXfade: 'pixelize', defaultDurationSec: 0.5, description: 'Mosaic block dissolve for electronic edits.' },
  { id: 'tr-squeeze-h', name: 'Anamorphic Squeeze', category: 'stylized', ffmpegXfade: 'squeezeh', defaultDurationSec: 0.5, description: 'Horizontal kinetic squeeze morph.' },
];

// ============================================================================
// 3. 24 SPEED RAMP & MOTION CURVE PRESETS
// ============================================================================

export interface VideoSpeedPreset {
  id: string;
  name: string;
  speed: number;
  reversed: boolean;
  category: 'slow-mo' | 'normal' | 'fast' | 'creative';
  description: string;
}

export const VIDEO_SPEED_PRESETS: readonly VideoSpeedPreset[] = [
  { id: 'spd-025', name: '0.25× Ultra Slow-Mo', speed: 0.25, reversed: false, category: 'slow-mo', description: 'Quarter-speed dramatic impact slow motion.' },
  { id: 'spd-033', name: '0.33× Dream Float', speed: 0.33, reversed: false, category: 'slow-mo', description: 'Third-speed ethereal floating motion.' },
  { id: 'spd-040', name: '0.40× 60→24fps Cinema', speed: 0.4, reversed: false, category: 'slow-mo', description: 'True 60fps-to-24fps mathematical cinema slow-mo.' },
  { id: 'spd-050', name: '0.50× Half Speed', speed: 0.5, reversed: false, category: 'slow-mo', description: 'Classic 2× slow motion for B-roll & drops.' },
  { id: 'spd-065', name: '0.65× Smooth Glide', speed: 0.65, reversed: false, category: 'slow-mo', description: 'Gentle gimbal stabilization slow pace.' },
  { id: 'spd-075', name: '0.75× Laid-Back', speed: 0.75, reversed: false, category: 'slow-mo', description: 'Subtle dreamy slowdown keeping vocal rhythm.' },
  { id: 'spd-080', name: '0.80× 30→24fps Film', speed: 0.8, reversed: false, category: 'slow-mo', description: 'Conforms 30fps footage smoothly to 24fps film cadence.' },
  { id: 'spd-090', name: '0.90× Subtle Weight', speed: 0.9, reversed: false, category: 'slow-mo', description: 'Adds subtle cinematic gravitas without feeling slow.' },
  { id: 'spd-100', name: '1.00× Native Real-Time', speed: 1.0, reversed: false, category: 'normal', description: 'Exact original capture timing.' },
  { id: 'spd-110', name: '1.10× Tight Pacing', speed: 1.1, reversed: false, category: 'fast', description: 'Subtle retention speedup for talking-head edits.' },
  { id: 'spd-125', name: '1.25× Brisk Energy', speed: 1.25, reversed: false, category: 'fast', description: 'Punchy upbeat tempo for tutorials & reels.' },
  { id: 'spd-150', name: '1.50× Dynamic Cut', speed: 1.5, reversed: false, category: 'fast', description: 'Fast montage pacing for high-BPM tracks.' },
  { id: 'spd-175', name: '1.75× High Tempo', speed: 1.75, reversed: false, category: 'fast', description: 'Accelerated action sequence pacing.' },
  { id: 'spd-200', name: '2.00× Double Time', speed: 2.0, reversed: false, category: 'fast', description: 'Clean 2× speed-up with pitch-safe audio.' },
  { id: 'spd-300', name: '3.00× Montage Rush', speed: 3.0, reversed: false, category: 'fast', description: 'Triple-speed travel & behind-the-scenes rush.' },
  { id: 'spd-400', name: '4.00× Timelapse', speed: 4.0, reversed: false, category: 'fast', description: '4× timelapse compression for clouds & cityscapes.' },
  { id: 'spd-600', name: '6.00× Rapid Timelapse', speed: 6.0, reversed: false, category: 'fast', description: '6× rapid environment passage.' },
  { id: 'spd-800', name: '8.00× Hyperlapse', speed: 8.0, reversed: false, category: 'fast', description: 'Extreme 8× street hyperlapse motion.' },
  { id: 'spd-rev-100', name: 'Reverse 1.0×', speed: 1.0, reversed: true, category: 'creative', description: 'Full-speed backward rewind playback.' },
  { id: 'spd-rev-050', name: 'Reverse Slow-Mo 0.5×', speed: 0.5, reversed: true, category: 'creative', description: 'Surreal half-speed reverse rewind.' },
  { id: 'spd-rev-150', name: 'Reverse Snap 1.5×', speed: 1.5, reversed: true, category: 'creative', description: 'Energetic fast reverse transition clip.' },
  { id: 'spd-rev-200', name: 'Tape Rewind 2.0×', speed: 2.0, reversed: true, category: 'creative', description: 'Classic VHS double-speed rewind cue.' },
  { id: 'spd-rev-400', name: 'Flash Rewind 4.0×', speed: 4.0, reversed: true, category: 'creative', description: 'Rapid 4× rewind whip for music video loops.' },
  { id: 'spd-096', name: '0.96× NTSC Pulldown', speed: 0.96, reversed: false, category: 'normal', description: '25fps PAL to 24fps film broadcast conform.' },
];

// ============================================================================
// 4. 24 SMART CROP, ASPECT & REFRAME PRESETS
// ============================================================================

export interface VideoCropPreset {
  id: string;
  name: string;
  targetAspect: VideoTransformSettings['targetAspect'];
  zoomPct: number;
  panX: number;
  panY: number;
  rotateDeg: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  flipVertical: boolean;
  fitMode: 'cover' | 'contain';
  description: string;
}

export const VIDEO_CROP_PRESETS: readonly VideoCropPreset[] = [
  { id: 'crop-16x9', name: '16:9 Widescreen UHD', targetAspect: '16:9', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Standard YouTube, TV, and desktop widescreen.' },
  { id: 'crop-9x16', name: '9:16 Vertical Reels/TikTok', targetAspect: '9:16', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Full-bleed mobile vertical reframe.' },
  { id: 'crop-1x1', name: '1:1 Square Social', targetAspect: '1:1', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Centered square frame for feeds & album promos.' },
  { id: 'crop-4x5', name: '4:5 Instagram Portrait', targetAspect: '4:5', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'High-engagement portrait feed aspect ratio.' },
  { id: 'crop-21x9', name: '21:9 CinemaScope Ultra', targetAspect: '21:9', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Anamorphic theatrical widescreen crop.' },
  { id: 'crop-4x3', name: '4:3 Vintage Academy', targetAspect: '4:3', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Classic 90s skate/MTV CRT television frame.' },
  { id: 'crop-source', name: 'Native Source Aspect', targetAspect: 'source', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'contain', description: 'Preserve exact original camera dimensions.' },
  { id: 'crop-punch-110', name: 'Jump-Cut Punch 110%', targetAspect: '16:9', zoomPct: 110, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Subtle 10% scale punch to hide talking-head cuts.' },
  { id: 'crop-punch-125', name: 'Close-Up Punch 125%', targetAspect: '16:9', zoomPct: 125, panX: 0, panY: -4, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Tight medium close-up emphasis crop.' },
  { id: 'crop-macro-150', name: 'Detail Macro 150%', targetAspect: '16:9', zoomPct: 150, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: '1.5× digital telephoto zoom.' },
  { id: 'crop-extreme-200', name: 'Extreme 200% Zoom', targetAspect: '16:9', zoomPct: 200, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: '2× dramatic close-up magnification.' },
  { id: 'crop-thirds-left', name: 'Rule of Thirds Left', targetAspect: '16:9', zoomPct: 120, panX: -18, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Frames subject on left third for right-side titles.' },
  { id: 'crop-thirds-right', name: 'Rule of Thirds Right', targetAspect: '16:9', zoomPct: 120, panX: 18, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Frames subject on right third for left-side titles.' },
  { id: 'crop-headroom-top', name: 'Headroom Lift Focus', targetAspect: '16:9', zoomPct: 118, panX: 0, panY: -14, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Shifts frame upward to tighten excessive headroom.' },
  { id: 'crop-low-horizon', name: 'Low Horizon Focus', targetAspect: '16:9', zoomPct: 118, panX: 0, panY: 14, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Emphasizes foreground and ground-level action.' },
  { id: 'crop-vertical-letterbox', name: '9:16 Letterbox Fit', targetAspect: '9:16', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'contain', description: 'Fits full 16:9 widescreen cleanly inside vertical frame.' },
  { id: 'crop-square-fit', name: '1:1 Cinema Pillar Fit', targetAspect: '1:1', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'contain', description: 'Preserves full frame width inside square container.' },
  { id: 'crop-rotate-90', name: 'Rotate 90° Clockwise', targetAspect: '9:16', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 90, flipHorizontal: false, flipVertical: false, fitMode: 'contain', description: 'Fixes sideways portrait phone footage.' },
  { id: 'crop-rotate-270', name: 'Rotate 90° Counter-CW', targetAspect: '9:16', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 270, flipHorizontal: false, flipVertical: false, fitMode: 'contain', description: 'Rotates clip 270° for inverted vertical mounts.' },
  { id: 'crop-rotate-180', name: 'Flip Upside Down 180°', targetAspect: '16:9', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 180, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Corrects inverted rig/drone/dashcam mounts.' },
  { id: 'crop-mirror-h', name: 'Mirror Horizontal', targetAspect: '16:9', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: true, flipVertical: false, fitMode: 'cover', description: 'Flips selfie-camera orientation left-to-right.' },
  { id: 'crop-mirror-v', name: 'Mirror Vertical', targetAspect: '16:9', zoomPct: 100, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: true, fitMode: 'cover', description: 'Reflective upside-down mirror effect.' },
  { id: 'crop-overscan-guard', name: 'Stabilize 106% Overscan', targetAspect: '16:9', zoomPct: 106, panX: 0, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Trims jittery camera edges & lens distortion.' },
  { id: 'crop-vertical-left', name: '9:16 Subject Left Track', targetAspect: '9:16', zoomPct: 112, panX: -20, panY: 0, rotateDeg: 0, flipHorizontal: false, flipVertical: false, fitMode: 'cover', description: 'Crops vertical reel locked onto left subject.' },
];

// ============================================================================
// 5. 24 VIDEO VFX, LENS & STYLIZE FILTERS
// ============================================================================

export interface VideoVfxPreset {
  id: string;
  name: string;
  category: 'ae-optical' | 'lens' | 'analog' | 'stylize' | 'cleanup';
  ffmpegFilter: string;
  canvasOverlayKind:
    | 'none'
    | 'scanlines'
    | 'grain'
    | 'letterbox'
    | 'vignette-heavy'
    | 'chromatic'
    | 'rec-hud'
    | 'duotone-cyan'
    | 'duotone-amber'
    | 'frame-border'
    | 'ae-glow'
    | 'lens-flare'
    | 'film-burn'
    | 'glitch-tear'
    | 'halftone'
    | 'motion-streak'
    | 'radial-blur'
    | '8mm-gate';
  canvasFilterExtra: string;
  description: string;
}

export const VIDEO_VFX_PRESETS: readonly VideoVfxPreset[] = [
  { id: 'vfx-none', name: 'Clean Optical Pass', category: 'cleanup', ffmpegFilter: '', canvasOverlayKind: 'none', canvasFilterExtra: '', description: 'Zero additional VFX processing.' },
  { id: 'vfx-unsharp-4k', name: '4K Crisp Unsharp', category: 'lens', ffmpegFilter: 'unsharp=5:5:0.8:5:5:0.0', canvasOverlayKind: 'none', canvasFilterExtra: 'contrast(1.06)', description: 'Micro-detail edge sharpening for 4K masters.' },
  { id: 'vfx-denoise-hq', name: 'HQDN3D Temporal Denoise', category: 'cleanup', ffmpegFilter: 'hqdn3d=3:2:4:3', canvasOverlayKind: 'none', canvasFilterExtra: '', description: 'Removes low-light ISO sensor grain cleanly.' },
  { id: 'vfx-deinterlace', name: 'YADIF Broadcast Deinterlace', category: 'cleanup', ffmpegFilter: 'yadif=0:-1:0', canvasOverlayKind: 'none', canvasFilterExtra: '', description: 'Eliminates interlaced broadcast combing lines.' },
  { id: 'vfx-deflicker', name: 'LED Deflicker Smooth', category: 'cleanup', ffmpegFilter: 'deflicker=mode=pm:size=5', canvasOverlayKind: 'none', canvasFilterExtra: '', description: 'Smooths LED stage lighting & timelapse exposure flicker.' },
  { id: 'vfx-grain-16mm', name: '16mm Organic Film Grain', category: 'analog', ffmpegFilter: 'noise=alls=14:allf=t+u', canvasOverlayKind: 'grain', canvasFilterExtra: 'contrast(1.05)', description: 'Tactile temporal 16mm silver halide grain.' },
  { id: 'vfx-grain-35mm', name: '35mm Fine Cinema Grain', category: 'analog', ffmpegFilter: 'noise=alls=7:allf=t+u', canvasOverlayKind: 'grain', canvasFilterExtra: '', description: 'Subtle fine-pitch 35mm theatrical texture.' },
  { id: 'vfx-vhs-scanlines', name: 'CRT / VHS Scanlines', category: 'analog', ffmpegFilter: 'noise=alls=10:allf=t,eq=saturation=1.18:contrast=1.08', canvasOverlayKind: 'scanlines', canvasFilterExtra: 'contrast(1.08) saturate(1.18)', description: 'Retro horizontal CRT scanlines & chroma lift.' },
  { id: 'vfx-cinema-bars', name: '2.39:1 Anamorphic Bars', category: 'lens', ffmpegFilter: 'drawbox=y=0:w=iw:h=ih*0.12:color=black:t=fill,drawbox=y=ih*0.88:w=iw:h=ih*0.12:color=black:t=fill', canvasOverlayKind: 'letterbox', canvasFilterExtra: '', description: 'Classic theatrical top/bottom black letterbox bars.' },
  { id: 'vfx-camcorder-hud', name: 'Camcorder REC Viewfinder', category: 'analog', ffmpegFilter: 'noise=alls=6:allf=t', canvasOverlayKind: 'rec-hud', canvasFilterExtra: 'contrast(1.06)', description: 'Authentic viewfinder brackets & live REC indicator.' },
  { id: 'vfx-heavy-vignette', name: 'Anamorphic Lens Vignette', category: 'lens', ffmpegFilter: 'vignette=PI/3.2', canvasOverlayKind: 'vignette-heavy', canvasFilterExtra: '', description: 'Deep optical falloff pulling focus to center.' },
  { id: 'vfx-orton-dream', name: 'Orton Dream Glow', category: 'lens', ffmpegFilter: 'gblur=sigma=1.6,eq=brightness=0.05:contrast=1.08:saturation=1.12', canvasOverlayKind: 'none', canvasFilterExtra: 'blur(1.2px) brightness(1.06) contrast(1.08)', description: 'Soft ethereal highlight bloom for ballad edits.' },
  { id: 'vfx-soft-focus', name: 'Pro-Mist 1/4 Soft Focus', category: 'lens', ffmpegFilter: 'gblur=sigma=0.9,eq=contrast=0.96', canvasOverlayKind: 'none', canvasFilterExtra: 'blur(0.7px) contrast(0.96)', description: 'Diffusion filter softening harsh digital skin edges.' },
  { id: 'vfx-chromatic-split', name: 'RGB Chromatic Fringe', category: 'stylize', ffmpegFilter: 'rgbashift=rh=-3:bh=3', canvasOverlayKind: 'chromatic', canvasFilterExtra: 'contrast(1.08)', description: 'Optical cyan/crimson RGB channel split.' },
  { id: 'vfx-edge-neon', name: 'Neon Edge Detect', category: 'stylize', ffmpegFilter: 'edgedetect=low=0.1:high=0.3', canvasOverlayKind: 'none', canvasFilterExtra: 'contrast(2.1) saturate(1.8)', description: 'Glowing wireframe edge outline stylization.' },
  { id: 'vfx-emboss', name: 'Metallic Emboss Relief', category: 'stylize', ffmpegFilter: 'convolution=-2 -1 0 -1 1 1 0 1 2:-2 -1 0 -1 1 1 0 1 2:-2 -1 0 -1 1 1 0 1 2:-2 -1 0 -1 1 1 0 1 2', canvasOverlayKind: 'none', canvasFilterExtra: 'grayscale(1) contrast(1.6)', description: 'Sculpted metallic bas-relief texture pass.' },
  { id: 'vfx-duotone-cyan', name: 'Duotone Electric Cyan', category: 'stylize', ffmpegFilter: 'hue=s=0,colorbalance=bs=0.35:bm=0.25:gs=0.15', canvasOverlayKind: 'duotone-cyan', canvasFilterExtra: 'grayscale(1) contrast(1.25)', description: 'High-impact cyan monochrome wash for promos.' },
  { id: 'vfx-duotone-amber', name: 'Duotone Molten Gold', category: 'stylize', ffmpegFilter: 'hue=s=0,colorbalance=rs=0.35:rm=0.25:gs=0.15', canvasOverlayKind: 'duotone-amber', canvasFilterExtra: 'grayscale(1) sepia(0.85) contrast(1.2)', description: 'Warm amber-gold tonal wash.' },
  { id: 'vfx-night-vision', name: 'Phosphor Night Vision', category: 'stylize', ffmpegFilter: 'hue=s=0,colorbalance=gs=0.45:gm=0.45,noise=alls=14:allf=t', canvasOverlayKind: 'scanlines', canvasFilterExtra: 'grayscale(1) sepia(1) hue-rotate(70deg) saturate(2.4) contrast(1.3)', description: 'Tactical green phosphor surveillance lens.' },
  { id: 'vfx-thermal', name: 'Thermal Heat Map', category: 'stylize', ffmpegFilter: 'hue=h=140:s=2.4,eq=contrast=1.5', canvasOverlayKind: 'none', canvasFilterExtra: 'hue-rotate(155deg) saturate(2.8) contrast(1.45)', description: 'High-contrast infrared thermal palette.' },
  { id: 'vfx-vintage-border', name: 'Super 16 Matte Gate', category: 'analog', ffmpegFilter: 'drawbox=x=0:y=0:w=iw:h=ih:color=black:t=24', canvasOverlayKind: 'frame-border', canvasFilterExtra: '', description: 'Clean dark cinema film-gate border matte.' },
  { id: 'vfx-posterize', name: 'Graphic Comic Pop', category: 'stylize', ffmpegFilter: 'eq=contrast=1.55:saturation=1.8', canvasOverlayKind: 'none', canvasFilterExtra: 'contrast(1.65) saturate(1.9)', description: 'Bold graphic novel tonal compression.' },
  { id: 'vfx-mirror-kaleido', name: 'Split Mirror Reflection', category: 'stylize', ffmpegFilter: 'crop=iw/2:ih:0:0,split[left][tmp];[tmp]hflip[right];[left][right]hstack', canvasOverlayKind: 'none', canvasFilterExtra: '', description: 'Symmetrical horizontal mirror kaleidoscope.' },
  { id: 'vfx-broadcast-legal', name: 'Broadcast Legal Limiter', category: 'cleanup', ffmpegFilter: 'limiter=min=16:max=235', canvasOverlayKind: 'none', canvasFilterExtra: '', description: 'Clamps luma to legal 16–235 TV broadcast spec.' },
  // Expanded Optical / Motion / Film FX Pack (12 new)
  { id: 'vfx-ae-optical-glow', name: 'Optical Deep Glow', category: 'ae-optical', ffmpegFilter: 'gblur=sigma=1.1,eq=brightness=0.06:contrast=1.12:saturation=1.18', canvasOverlayKind: 'ae-glow', canvasFilterExtra: 'brightness(1.06) contrast(1.1) saturate(1.16)', description: 'Inverse-square optical highlight bloom.' },
  { id: 'vfx-ae-anamorphic-flare', name: 'Anamorphic Blue Flare', category: 'ae-optical', ffmpegFilter: 'colorbalance=bh=0.18:bm=0.08,eq=contrast=1.08', canvasOverlayKind: 'lens-flare', canvasFilterExtra: 'contrast(1.08) saturate(1.12)', description: 'Horizontal cinema anamorphic streak flare across highlights.' },
  { id: 'vfx-ae-halation-bloom', name: '35mm Red Halation', category: 'ae-optical', ffmpegFilter: 'colorbalance=rh=0.22:gh=0.04,eq=contrast=1.06', canvasOverlayKind: 'film-burn', canvasFilterExtra: 'contrast(1.07) saturate(1.14)', description: 'Authentic Kodak Vision3 warm-crimson edge halation glow.' },
  { id: 'vfx-ae-directional-blur', name: 'Directional Motion Streak', category: 'ae-optical', ffmpegFilter: 'avgblur=sizeX=7:sizeY=1', canvasOverlayKind: 'motion-streak', canvasFilterExtra: 'contrast(1.05)', description: 'Directional shutter streak for high-speed motion.' },
  { id: 'vfx-ae-radial-zoom', name: 'Radial Fast Blur', category: 'ae-optical', ffmpegFilter: 'vignette=PI/4,unsharp=3:3:0.5:3:3:0.0', canvasOverlayKind: 'radial-blur', canvasFilterExtra: 'contrast(1.1)', description: 'Center-locked radial speed zoom focus ring.' },
  { id: 'vfx-ae-glitch-tear', name: 'VHS RGB Glitch Tear', category: 'stylize', ffmpegFilter: 'rgbashift=rh=-5:bh=5,noise=alls=12:allf=t', canvasOverlayKind: 'glitch-tear', canvasFilterExtra: 'contrast(1.14) saturate(1.25)', description: 'Animated digital signal tear with chromatic displacement.' },
  { id: 'vfx-ae-film-burn', name: 'Analog Light Leak Burn', category: 'analog', ffmpegFilter: 'colorbalance=rm=0.18:gm=0.07:bm=-0.08,eq=brightness=0.04', canvasOverlayKind: 'film-burn', canvasFilterExtra: 'saturate(1.2) contrast(1.06)', description: 'Organic warm amber & magenta 35mm reel light leak.' },
  { id: 'vfx-ae-teal-orange', name: 'Blockbuster Teal & Orange', category: 'ae-optical', ffmpegFilter: 'colorbalance=rs=-0.16:bs=0.22:rh=0.22:gh=0.06:bh=-0.16,eq=contrast=1.14:saturation=1.18', canvasOverlayKind: 'none', canvasFilterExtra: 'contrast(1.14) saturate(1.2) hue-rotate(-6deg)', description: 'Cinema teal-shadow / amber-skin split grade.' },
  { id: 'vfx-ae-halftone-print', name: 'Halftone Print Matrix', category: 'stylize', ffmpegFilter: 'eq=contrast=1.35:saturation=1.25', canvasOverlayKind: 'halftone', canvasFilterExtra: 'contrast(1.3) saturate(1.25)', description: 'Editorial halftone dot-screen print texture overlay.' },
  { id: 'vfx-ae-8mm-projector', name: 'Super 8mm Projector Gate', category: 'analog', ffmpegFilter: 'noise=alls=16:allf=t+u,eq=contrast=1.15:saturation=0.82', canvasOverlayKind: '8mm-gate', canvasFilterExtra: 'sepia(0.28) contrast(1.14) saturate(0.85)', description: 'Rounded Super 8 film gate with sprocket jitter & dust.' },
  { id: 'vfx-ae-solarize-psyche', name: 'Solarize Neon Pulse', category: 'stylize', ffmpegFilter: 'hue=h=95:s=2.1,eq=contrast=1.45', canvasOverlayKind: 'chromatic', canvasFilterExtra: 'invert(0.22) hue-rotate(95deg) saturate(2.1) contrast(1.35)', description: 'High-energy music video solarized tonal inversion.' },
  { id: 'vfx-ae-cyber-prism', name: 'Prism Split Dispersion', category: 'ae-optical', ffmpegFilter: 'rgbashift=rh=-4:gh=2:bh=4,eq=contrast=1.12:saturation=1.24', canvasOverlayKind: 'lens-flare', canvasFilterExtra: 'contrast(1.12) saturate(1.28)', description: 'Optical glass prism edge dispersion with luminous flare.' },
];

// ============================================================================
// 6. 24 ANIMATED TITLE, LOWER-THIRD & SLATE TEMPLATES
// ============================================================================

export interface VideoTitleTemplate {
  id: string;
  name: string;
  position: VideoTitleOverlaySettings['position'];
  accentColor: string;
  headlineDefault: string;
  subtitleDefault: string;
  description: string;
}

export const VIDEO_TITLE_TEMPLATES: readonly VideoTitleTemplate[] = [
  { id: 'title-lower-third', name: 'Broadcast Lower-Third', position: 'lower-third', accentColor: '#31a8ff', headlineDefault: 'TRGVC STUDIO', subtitleDefault: 'OFFICIAL STUDIO SESSION', description: 'Clean broadcast lower-third nameplate.' },
  { id: 'title-cinema-center', name: 'Theatrical Center Title', position: 'center', accentColor: '#f5f5f8', headlineDefault: 'MIDNIGHT SIGNAL', subtitleDefault: 'DIRECTED & EDITED IN TRGVC STUDIO', description: 'Wide-tracked film opening title card.' },
  { id: 'title-chapter-card', name: 'Chapter Marker Slate', position: 'center', accentColor: '#38bdf8', headlineDefault: 'CHAPTER 01', subtitleDefault: 'THE OPENING MOVEMENT', description: 'Editorial chapter divider overlay.' },
  { id: 'title-social-hook', name: 'Viral Hook Header', position: 'top', accentColor: '#f59e0b', headlineDefault: 'WAIT FOR THE DROP', subtitleDefault: 'FULL 4K AUDIO REMIX', description: 'Top-third retention hook for Shorts & Reels.' },
  { id: 'title-music-credit', name: 'MTV Music Credit Bug', position: 'lower-third', accentColor: '#e2e8f0', headlineDefault: 'ARTIST — TRACK TITLE', subtitleDefault: 'ALBUM · LABEL · 2026', description: 'Classic bottom-left music video track ID.' },
  { id: 'title-interview-id', name: 'Documentary Speaker ID', position: 'lower-third', accentColor: '#10b981', headlineDefault: 'ALEX MERCER', subtitleDefault: 'MASTERING ENGINEER', description: 'Clean non-fiction speaker identification.' },
  { id: 'title-breaking-bar', name: 'Live Broadcast Chyron', position: 'lower-third', accentColor: '#ef4444', headlineDefault: 'LIVE STUDIO FEED', subtitleDefault: 'SIGNAL LOCKED · 4K 60FPS', description: 'High-contrast news/live broadcast chyron.' },
  { id: 'title-watermark-bug', name: 'Corner Channel Watermark', position: 'bottom-right', accentColor: '#94a3b8', headlineDefault: 'TRGVC STUDIO', subtitleDefault: 'OFFICIAL MASTER', description: 'Subtle bottom-right brand watermark.' },
  { id: 'title-end-cta', name: 'Subscribe & Listen Outro', position: 'center', accentColor: '#31a8ff', headlineDefault: 'STREAM THE FULL TRACK', subtitleDefault: 'OUT NOW ON ALL PLATFORMS', description: 'End-screen call-to-action card.' },
  { id: 'title-lyric-quote', name: 'Editorial Lyric Pull-Quote', position: 'center', accentColor: '#e0f2fe', headlineDefault: 'EVERY SIGNAL FINDS ITS ECHO', subtitleDefault: 'VERSE II', description: 'Centered typographic pull-quote slate.' },
  { id: 'title-tour-date', name: 'Tour Date Announcement', position: 'center', accentColor: '#f97316', headlineDefault: 'WORLD TOUR 2026', subtitleDefault: 'LONDON · BERLIN · TOKYO', description: 'Bold concert promo typography.' },
  { id: 'title-premiere-slate', name: 'Release Countdown Slate', position: 'center', accentColor: '#31a8ff', headlineDefault: 'OFFICIAL RELEASE', subtitleDefault: '4K ULTRA HD MASTER', description: 'Launch slate for official releases.' },
  { id: 'title-bts-stamp', name: 'Behind The Scenes Stamp', position: 'top', accentColor: '#a78bfa', headlineDefault: 'STUDIO REEL · TAKE 04', subtitleDefault: 'RAW SESSION FOOTAGE', description: 'Top-bar documentary production slate.' },
  { id: 'title-location-tag', name: 'Location & Date Stamp', position: 'lower-third', accentColor: '#22d3ee', headlineDefault: 'REYKJAVIK, ICELAND', subtitleDefault: '64.1466° N · 21.9426° W', description: 'Travel & documentary location super.' },
  { id: 'title-podcast-ep', name: 'Podcast Episode Banner', position: 'top', accentColor: '#34d399', headlineDefault: 'EPISODE 42 · SOUND DESIGN', subtitleDefault: 'STUDIO DEEP DIVE', description: 'Top episode identifier for video podcasts.' },
  { id: 'title-tech-spec', name: 'Camera & Lens Spec Tag', position: 'bottom-right', accentColor: '#cbd5e1', headlineDefault: '24FPS · 35MM ANAMORPHIC', subtitleDefault: 'REC.709 · 4K UHD', description: 'Technical cinematography metadata tag.' },
  { id: 'title-before-after', name: 'Before / After Grade Tag', position: 'top', accentColor: '#fbbf24', headlineDefault: 'COLOR GRADE COMPARISON', subtitleDefault: 'RAW LOG → FINAL MASTER', description: 'Showcase label for colorist reels.' },
  { id: 'title-teaser-coming', name: 'Coming Soon Teaser', position: 'center', accentColor: '#f43f5e', headlineDefault: 'COMING THIS FRIDAY', subtitleDefault: 'PRE-SAVE LINK IN BIO', description: 'Release teaser overlay for short clips.' },
  { id: 'title-remix-badge', name: 'VIP Remix Tag', position: 'top', accentColor: '#06b6d4', headlineDefault: 'VIP CLUB REMIX', subtitleDefault: '128 BPM · MASTERED', description: 'Track remix callout for DJ promos.' },
  { id: 'title-minimal-footer', name: 'Minimalist Credit Footer', position: 'bottom-right', accentColor: '#e2e8f0', headlineDefault: 'PRODUCED BY TRGVC', subtitleDefault: 'ALL RIGHTS RESERVED', description: 'Quiet end-corner copyright & credit.' },
  { id: 'title-album-drop', name: 'Album Release Card', position: 'center', accentColor: '#60a5fa', headlineDefault: 'NEW ALBUM OUT NOW', subtitleDefault: '12 TRACKS · DELUXE EDITION', description: 'Full-frame album promo title.' },
  { id: 'title-tutorial-step', name: 'Tutorial Step Callout', position: 'top', accentColor: '#4ade80', headlineDefault: 'STEP 01 · PREPARE AUDIO', subtitleDefault: 'PRO WORKFLOW GUIDE', description: 'Clear numbered step header for tutorials.' },
  { id: 'title-split-caption', name: 'Kinetic Bold Caption', position: 'lower-third', accentColor: '#facc15', headlineDefault: 'HIGH-IMPACT CAPTIONS', subtitleDefault: 'SYNCED FOR RETENTION', description: 'Punchy creator subtitle bar.' },
  { id: 'title-clean-slate', name: 'Director Clapper Slate', position: 'center', accentColor: '#ffffff', headlineDefault: 'PROD: TRGVC STUDIO · ROLL A01', subtitleDefault: 'SCENE 01 · TAKE 01 · 24FPS', description: 'Classic film production clapperboard slate.' },
];

// ============================================================================
// 7. 20 MULTI-FORMAT TRANSCODE & DELIVERY RECIPES
// ============================================================================

export interface VideoTranscodeRecipe {
  id: string;
  name: string;
  formatId: VideoEditorFormatId;
  width: number;
  height: number;
  fps: 24 | 25 | 30 | 50 | 60;
  bitrateMbps: number;
  targetAspect: VideoTransformSettings['targetAspect'];
  description: string;
}

export const VIDEO_TRANSCODE_RECIPES: readonly VideoTranscodeRecipe[] = [
  { id: 'rec-yt-4k60', name: 'YouTube 4K 60fps Master', formatId: 'mp4-hevc', width: 3840, height: 2160, fps: 60, bitrateMbps: 45, targetAspect: '16:9', description: 'Ultra-crisp 4K60 H.265 master for YouTube VP9/AV1 ingestion.' },
  { id: 'rec-yt-1080p60', name: 'YouTube 1080p 60fps', formatId: 'mp4-h264', width: 1920, height: 1080, fps: 60, bitrateMbps: 18, targetAspect: '16:9', description: 'Fast universal 1080p60 H.264 upload.' },
  { id: 'rec-tiktok-9x16', name: 'TikTok / Reels 9:16 60fps', formatId: 'mp4-h264', width: 1080, height: 1920, fps: 60, bitrateMbps: 16, targetAspect: '9:16', description: 'Vertical 1080×1920 H.264 optimized for Reels & TikTok.' },
  { id: 'rec-shorts-4k', name: 'YouTube Shorts 4K Vertical', formatId: 'mp4-hevc', width: 2160, height: 3840, fps: 60, bitrateMbps: 35, targetAspect: '9:16', description: 'Native vertical 4K HEVC for flagship mobile displays.' },
  { id: 'rec-ig-4x5', name: 'Instagram Feed 4:5 HD', formatId: 'mp4-h264', width: 1080, height: 1350, fps: 30, bitrateMbps: 12, targetAspect: '4:5', description: 'Maximum vertical feed screen real-estate on Instagram.' },
  { id: 'rec-square-promo', name: 'Square 1:1 Album Promo', formatId: 'mp4-h264', width: 1080, height: 1080, fps: 30, bitrateMbps: 12, targetAspect: '1:1', description: 'Balanced 1080×1080 square cut for Spotify Canvas/feeds.' },
  { id: 'rec-prores-4k', name: 'Apple ProRes 422 4K NLE', formatId: 'mov-prores', width: 3840, height: 2160, fps: 24, bitrateMbps: 140, targetAspect: '16:9', description: 'Editing-grade ProRes 422 mezzanine for pro NLE suites.' },
  { id: 'rec-prores-hd', name: 'Apple ProRes 422 1080p', formatId: 'mov-prores', width: 1920, height: 1080, fps: 30, bitrateMbps: 95, targetAspect: '16:9', description: 'Zero-generation-loss Full HD ProRes master.' },
  { id: 'rec-mov-studio', name: 'QuickTime Studio + PCM', formatId: 'mov-studio', width: 1920, height: 1080, fps: 30, bitrateMbps: 35, targetAspect: '16:9', description: 'MOV container with uncompressed 24-bit WAV/PCM audio.' },
  { id: 'rec-mkv-archive', name: 'MKV Archival 4K + FLAC', formatId: 'mkv-hevc', width: 3840, height: 2160, fps: 30, bitrateMbps: 36, targetAspect: '16:9', description: 'Long-term Matroska archive with H.265 video & lossless FLAC.' },
  { id: 'rec-mkv-universal', name: 'MKV Universal 1080p', formatId: 'mkv-h264', width: 1920, height: 1080, fps: 30, bitrateMbps: 16, targetAspect: '16:9', description: 'Open Matroska H.264 for VLC, Plex, and media servers.' },
  { id: 'rec-webm-hero', name: 'WebM VP9 Hero Loop', formatId: 'webm-vp9', width: 1920, height: 1080, fps: 30, bitrateMbps: 10, targetAspect: '16:9', description: 'Lightweight HTML5 background video loop in WebM VP9.' },
  { id: 'rec-gif-social', name: 'Crisp Social GIF 720p', formatId: 'gif-hq', width: 720, height: 406, fps: 24, bitrateMbps: 8, targetAspect: '16:9', description: 'Adaptive-palette animated GIF for Discord, X, and blogs.' },
  { id: 'rec-gif-square', name: 'Square Reaction GIF', formatId: 'gif-hq', width: 540, height: 540, fps: 24, bitrateMbps: 6, targetAspect: '1:1', description: 'Compact 540×540 looping reaction GIF.' },
  { id: 'rec-webp-sticker', name: 'Animated WebP Loop', formatId: 'webp-anim', width: 720, height: 406, fps: 24, bitrateMbps: 5, targetAspect: '16:9', description: 'High-color lightweight WebP animation for modern web UI.' },
  { id: 'rec-broadcast-ts', name: 'Broadcast MPEG-TS 50fps', formatId: 'ts-mpeg', width: 1920, height: 1080, fps: 50, bitrateMbps: 18, targetAspect: '16:9', description: 'European/PAL 50fps transport stream for live playout.' },
  { id: 'rec-avi-legacy', name: 'Windows AVI MJPEG 1080p', formatId: 'avi-mjpeg', width: 1920, height: 1080, fps: 30, bitrateMbps: 40, targetAspect: '16:9', description: 'Frame-accurate legacy Windows AVI with PCM audio.' },
  { id: 'rec-discord-compact', name: 'Discord Fast Share 720p', formatId: 'mp4-av1', width: 1280, height: 720, fps: 30, bitrateMbps: 4, targetAspect: '16:9', description: 'Ultra-compact MP4 sized to drop straight into Discord chat.' },
  { id: 'rec-cinema-24', name: 'CinemaScope 21:9 · 24fps', formatId: 'mp4-hevc', width: 2560, height: 1080, fps: 24, bitrateMbps: 24, targetAspect: '21:9', description: 'True 24fps theatrical ultrawide master.' },
  { id: 'rec-whatsapp-mobile', name: 'Mobile Chat 720p MP4', formatId: 'mp4-av1', width: 1280, height: 720, fps: 30, bitrateMbps: 5, targetAspect: '16:9', description: 'Fast-sending mobile MP4 for WhatsApp, iMessage, and Telegram.' },
];

// ============================================================================
// 8. 20 NLE TIMELINE, SYNC & BROADCAST ENGINEERING TOOLS
// ============================================================================

export type VideoNleActionId =
  | 'nle-split-playhead'
  | 'nle-duplicate-clip'
  | 'nle-reverse-clip'
  | 'nle-move-left'
  | 'nle-move-right'
  | 'nle-trim-head'
  | 'nle-trim-tail'
  | 'nle-reset-trim'
  | 'nle-fade-in-out'
  | 'nle-mute-toggle'
  | 'nle-normalize-vol'
  | 'nle-sync-studio-audio'
  | 'nle-timecode-burn'
  | 'nle-safe-guides'
  | 'nle-deinterlace-toggle'
  | 'nle-denoise-toggle'
  | 'nle-stabilize-guard'
  | 'nle-export-edl'
  | 'nle-export-fcpxml'
  | 'nle-copy-ffmpeg';

export interface VideoNleToolSpec {
  id: VideoNleActionId;
  name: string;
  category: 'timeline' | 'audio-sync' | 'broadcast' | 'interchange';
  description: string;
}

export const VIDEO_NLE_TOOLS: readonly VideoNleToolSpec[] = [
  { id: 'nle-split-playhead', name: 'Razor Split at Playhead', category: 'timeline', description: 'Cuts the active clip cleanly into two editable segments at current time.' },
  { id: 'nle-duplicate-clip', name: 'Duplicate Selected Clip', category: 'timeline', description: 'Clones clip with all trims, speed, and VFX onto the timeline.' },
  { id: 'nle-reverse-clip', name: 'Reverse Clip Direction', category: 'timeline', description: 'Toggles backward rewind playback & FFmpeg reverse filter.' },
  { id: 'nle-move-left', name: 'Reorder Clip Earlier', category: 'timeline', description: 'Shifts selected clip one slot earlier in the sequence.' },
  { id: 'nle-move-right', name: 'Reorder Clip Later', category: 'timeline', description: 'Shifts selected clip one slot later in the sequence.' },
  { id: 'nle-trim-head', name: 'Ripple Trim In to Playhead', category: 'timeline', description: 'Sets clip In-point directly to current playhead position.' },
  { id: 'nle-trim-tail', name: 'Ripple Trim Out to Playhead', category: 'timeline', description: 'Sets clip Out-point directly to current playhead position.' },
  { id: 'nle-reset-trim', name: 'Restore Full Clip Bounds', category: 'timeline', description: 'Resets In/Out trims back to full source duration.' },
  { id: 'nle-fade-in-out', name: 'Apply 0.8s Audio/Video Fades', category: 'audio-sync', description: 'Adds smooth 0.8s entrance and exit fades to selected clip.' },
  { id: 'nle-mute-toggle', name: 'Mute / Unmute Clip Audio', category: 'audio-sync', description: 'Silences original camera audio for clean B-roll overlays.' },
  { id: 'nle-normalize-vol', name: 'Normalize All Clip Volumes', category: 'audio-sync', description: 'Levels every clip on the timeline to uniform 100% unity gain.' },
  { id: 'nle-sync-studio-audio', name: 'Replace Audio with Studio Track', category: 'audio-sync', description: 'Links your TRGVC Studio music/master track to the video export.' },
  { id: 'nle-timecode-burn', name: 'Toggle SMPTE Timecode Burn-In', category: 'broadcast', description: 'Overlays live HH:MM:SS:FF review timecode onto the monitor.' },
  { id: 'nle-safe-guides', name: 'Toggle Action/Title Safe Guides', category: 'broadcast', description: 'Displays 90% action-safe and 80% title-safe broadcast guides.' },
  { id: 'nle-deinterlace-toggle', name: 'Toggle YADIF Deinterlace', category: 'broadcast', description: 'Enables hardware-clean broadcast deinterlacing on export.' },
  { id: 'nle-denoise-toggle', name: 'Toggle HQDN3D Video Denoise', category: 'broadcast', description: 'Activates temporal low-light sensor noise cleanup.' },
  { id: 'nle-stabilize-guard', name: 'Toggle Edge Overscan Guard', category: 'broadcast', description: 'Applies subtle 6% edge crop to mask shaky border artifacts.' },
  { id: 'nle-export-edl', name: 'Export CMX 3600 .EDL', category: 'interchange', description: 'Downloads industry-standard CMX 3600 EDL edit list for NLE timelines.' },
  { id: 'nle-export-fcpxml', name: 'Export DaVinci / FCP .FCPXML', category: 'interchange', description: 'Downloads FCPXML 1.9 timeline interchange for Resolve & Final Cut.' },
  { id: 'nle-copy-ffmpeg', name: 'Copy Multi-Format FFmpeg CLI', category: 'interchange', description: 'Copies the exact multi-format FFmpeg render command for batch use.' },
];

// ============================================================================
// UNIFIED 200-FEATURE REGISTRY (40+24+24+24+24+24+20+20 = 200)
// ============================================================================

export type ProVideoFeatureGroup =
  | 'color-grade'
  | 'transition'
  | 'speed'
  | 'crop'
  | 'vfx'
  | 'title'
  | 'format-recipe'
  | 'nle-tool';

export interface ProVideoFeatureItem {
  id: string;
  number: number; // 1 .. 200
  group: ProVideoFeatureGroup;
  groupLabel: string;
  name: string;
  description: string;
  refId: string;
}

export const PRO_VIDEO_200_FEATURES: readonly ProVideoFeatureItem[] = (() => {
  const list: ProVideoFeatureItem[] = [];
  let n = 1;

  for (const item of VIDEO_COLOR_GRADE_PRESETS) {
    list.push({
      id: `feat-${String(n).padStart(3, '0')}-${item.id}`,
      number: n++,
      group: 'color-grade',
      groupLabel: 'Color Grade & LUT',
      name: item.name,
      description: item.description,
      refId: item.id,
    });
  }
  for (const item of VIDEO_TRANSITION_PRESETS) {
    list.push({
      id: `feat-${String(n).padStart(3, '0')}-${item.id}`,
      number: n++,
      group: 'transition',
      groupLabel: 'Transition',
      name: item.name,
      description: item.description,
      refId: item.id,
    });
  }
  for (const item of VIDEO_SPEED_PRESETS) {
    list.push({
      id: `feat-${String(n).padStart(3, '0')}-${item.id}`,
      number: n++,
      group: 'speed',
      groupLabel: 'Speed & Motion',
      name: item.name,
      description: item.description,
      refId: item.id,
    });
  }
  for (const item of VIDEO_CROP_PRESETS) {
    list.push({
      id: `feat-${String(n).padStart(3, '0')}-${item.id}`,
      number: n++,
      group: 'crop',
      groupLabel: 'Crop & Reframe',
      name: item.name,
      description: item.description,
      refId: item.id,
    });
  }
  for (const item of VIDEO_VFX_PRESETS) {
    list.push({
      id: `feat-${String(n).padStart(3, '0')}-${item.id}`,
      number: n++,
      group: 'vfx',
      groupLabel: 'Video VFX & Lens',
      name: item.name,
      description: item.description,
      refId: item.id,
    });
  }
  for (const item of VIDEO_TITLE_TEMPLATES) {
    list.push({
      id: `feat-${String(n).padStart(3, '0')}-${item.id}`,
      number: n++,
      group: 'title',
      groupLabel: 'Title & Overlay',
      name: item.name,
      description: item.description,
      refId: item.id,
    });
  }
  for (const item of VIDEO_TRANSCODE_RECIPES) {
    list.push({
      id: `feat-${String(n).padStart(3, '0')}-${item.id}`,
      number: n++,
      group: 'format-recipe',
      groupLabel: 'Multi-Format Recipe',
      name: item.name,
      description: item.description,
      refId: item.id,
    });
  }
  for (const item of VIDEO_NLE_TOOLS) {
    list.push({
      id: `feat-${String(n).padStart(3, '0')}-${item.id}`,
      number: n++,
      group: 'nle-tool',
      groupLabel: 'NLE & Broadcast Tool',
      name: item.name,
      description: item.description,
      refId: item.id,
    });
  }

  return list;
})();

// ============================================================================
// PURE NLE TIMELINE OPERATIONS
// ============================================================================

const CLIP_COLORS = ['#31a8ff', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4'];

export function createVideoClip(input: {
  id: string;
  name: string;
  sourceKind: 'upload' | 'demo';
  fileIndex: number;
  durationSec: number;
  colorIndex?: number;
}): VideoClipItem {
  const safeDur = Math.max(0.5, Number.isFinite(input.durationSec) ? input.durationSec : 12);
  return {
    id: input.id,
    name: input.name || 'Untitled Clip',
    sourceKind: input.sourceKind,
    fileIndex: Math.max(0, Math.floor(input.fileIndex)),
    sourceDurationSec: Number(safeDur.toFixed(3)),
    trimStartSec: 0,
    trimEndSec: Number(safeDur.toFixed(3)),
    speed: 1,
    reversed: false,
    volumePct: 100,
    muted: false,
    fadeInSec: 0,
    fadeOutSec: 0,
    transitionInId: 'tr-cut',
    transitionDurationSec: 0.5,
    transitionOutId: 'tr-cut',
    transitionOutDurationSec: 0,
    vfxId: 'vfx-none',
    vfxIds: [],
    colorTag: CLIP_COLORS[(input.colorIndex ?? 0) % CLIP_COLORS.length],
  };
}

/** Resolves all active stacked VFX IDs on a clip (backwards-compatible with single vfxId). */
export function getClipActiveVfxIds(
  clip: Pick<VideoClipItem, 'vfxId' | 'vfxIds'> | null | undefined
): string[] {
  if (!clip) return [];
  const raw =
    Array.isArray(clip.vfxIds) && clip.vfxIds.length > 0
      ? clip.vfxIds
      : clip.vfxId && clip.vfxId !== 'vfx-none'
        ? [clip.vfxId]
        : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of raw) {
    if (!id || id === 'vfx-none' || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** Toggles a VFX preset on/off in a clip's multi-effect stack while keeping vfxId synced. */
export function toggleClipVfxId(clip: VideoClipItem, targetVfxId: string): VideoClipItem {
  if (!targetVfxId || targetVfxId === 'vfx-none') {
    return { ...clip, vfxId: 'vfx-none', vfxIds: [] };
  }
  const current = getClipActiveVfxIds(clip);
  const exists = current.includes(targetVfxId);
  const nextIds = exists
    ? current.filter((id) => id !== targetVfxId)
    : [...current, targetVfxId];
  return {
    ...clip,
    vfxId: nextIds[0] ?? 'vfx-none',
    vfxIds: nextIds,
  };
}

export function computeClipEffectiveDurationSec(clip: VideoClipItem): number {
  const rawSpan = Math.max(0.1, clip.trimEndSec - clip.trimStartSec);
  const safeSpeed = Math.max(0.25, Math.min(8, Number.isFinite(clip.speed) ? clip.speed : 1));
  return Number((rawSpan / safeSpeed).toFixed(3));
}

export function computeTimelineTotalDurationSec(clips: readonly VideoClipItem[]): number {
  return Number(
    clips.reduce((sum, clip) => sum + computeClipEffectiveDurationSec(clip), 0).toFixed(3)
  );
}

export interface TimelineClipSlot {
  clip: VideoClipItem;
  index: number;
  timelineStartSec: number;
  timelineEndSec: number;
  effectiveDurationSec: number;
}

export function buildTimelineLayout(clips: readonly VideoClipItem[]): TimelineClipSlot[] {
  let cursor = 0;
  return clips.map((clip, index) => {
    const eff = computeClipEffectiveDurationSec(clip);
    const slot: TimelineClipSlot = {
      clip,
      index,
      timelineStartSec: Number(cursor.toFixed(3)),
      timelineEndSec: Number((cursor + eff).toFixed(3)),
      effectiveDurationSec: eff,
    };
    cursor += eff;
    return slot;
  });
}

export function resolveActiveClipAtTimelineTime(
  clips: readonly VideoClipItem[],
  timelineTimeSec: number
): {
  slot: TimelineClipSlot;
  localOffsetSec: number;
  sourceTimeSec: number;
} | null {
  if (clips.length === 0) return null;
  const slots = buildTimelineLayout(clips);
  const safeTime = Math.max(0, Number.isFinite(timelineTimeSec) ? timelineTimeSec : 0);

  let activeSlot = slots[slots.length - 1];
  for (const s of slots) {
    if (safeTime >= s.timelineStartSec && safeTime < s.timelineEndSec) {
      activeSlot = s;
      break;
    }
  }

  const localOffsetSec = Math.max(
    0,
    Math.min(activeSlot.effectiveDurationSec, safeTime - activeSlot.timelineStartSec)
  );
  const safeSpeed = Math.max(0.25, Math.min(8, activeSlot.clip.speed || 1));
  const rawAdvance = localOffsetSec * safeSpeed;
  const sourceTimeSec = activeSlot.clip.reversed
    ? Math.max(activeSlot.clip.trimStartSec, activeSlot.clip.trimEndSec - rawAdvance)
    : Math.min(activeSlot.clip.trimEndSec, activeSlot.clip.trimStartSec + rawAdvance);

  return {
    slot: activeSlot,
    localOffsetSec: Number(localOffsetSec.toFixed(3)),
    sourceTimeSec: Number(sourceTimeSec.toFixed(3)),
  };
}

export function splitVideoClipAtTimelineTime(
  clips: readonly VideoClipItem[],
  timelineTimeSec: number,
  nextId: string,
  options?: {
    transitionInId?: string;
    transitionDurationSec?: number;
    audioCrossfadeId?: AudioCrossfadeType;
    audioCrossfadeDurationSec?: number;
  }
): { clips: VideoClipItem[]; createdClipId: string | null } {
  const active = resolveActiveClipAtTimelineTime(clips, timelineTimeSec);
  if (!active) return { clips: [...clips], createdClipId: null };

  const { slot, sourceTimeSec } = active;
  const minRemain = 0.25;
  if (
    sourceTimeSec - slot.clip.trimStartSec < minRemain ||
    slot.clip.trimEndSec - sourceTimeSec < minRemain
  ) {
    return { clips: [...clips], createdClipId: null };
  }

  const splitPoint = Number(sourceTimeSec.toFixed(3));
  const firstHalf: VideoClipItem = {
    ...slot.clip,
    trimEndSec: splitPoint,
  };
  const nextTransitionId = options?.transitionInId ?? 'tr-dissolve';
  const nextTransitionDur =
    options?.transitionDurationSec ??
    (nextTransitionId === 'tr-cut' ? 0 : slot.clip.transitionDurationSec || 0.5);
  const secondHalf: VideoClipItem = {
    ...slot.clip,
    id: nextId,
    name: `${slot.clip.name.replace(/\s+\(Part \d+\)$/i, '')} (Part 2)`,
    trimStartSec: splitPoint,
    transitionInId: nextTransitionId,
    transitionDurationSec: nextTransitionDur,
    ...(options?.audioCrossfadeId !== undefined
      ? {
          audioCrossfadeId: options.audioCrossfadeId,
          audioCrossfadeDurationSec:
            options.audioCrossfadeId === 'none'
              ? 0
              : Math.max(0.1, Math.min(4, options.audioCrossfadeDurationSec ?? 0.5)),
        }
      : {}),
  };

  const next = [...clips];
  next.splice(slot.index, 1, firstHalf, secondHalf);
  return { clips: next, createdClipId: secondHalf.id };
}

export function duplicateVideoClip(
  clips: readonly VideoClipItem[],
  clipId: string,
  nextId: string
): VideoClipItem[] {
  const idx = clips.findIndex((c) => c.id === clipId);
  if (idx < 0) return [...clips];
  const orig = clips[idx];
  const copy: VideoClipItem = {
    ...orig,
    id: nextId,
    name: `${orig.name} (Copy)`,
    colorTag: CLIP_COLORS[(idx + 1) % CLIP_COLORS.length],
  };
  const next = [...clips];
  next.splice(idx + 1, 0, copy);
  return next;
}

export function reorderVideoClip(
  clips: readonly VideoClipItem[],
  clipId: string,
  direction: -1 | 1
): VideoClipItem[] {
  const idx = clips.findIndex((c) => c.id === clipId);
  if (idx < 0) return [...clips];
  const target = idx + direction;
  if (target < 0 || target >= clips.length) return [...clips];
  const next = [...clips];
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  return next;
}

export function deleteVideoClip(
  clips: readonly VideoClipItem[],
  clipId: string
): VideoClipItem[] {
  if (clips.length <= 1) return [...clips];
  return clips.filter((c) => c.id !== clipId);
}

// ============================================================================
// REAL-TIME CANVAS FILTER & FFMPEG FILTERGRAPH BUILDERS
// ============================================================================

export function buildLiveCanvasFilterString(
  grade: VideoColorGradeSettings,
  vfxInput?: string | readonly string[]
): string {
  const parts: string[] = [];
  const effBrightness = Math.max(0.2, Math.min(2.2, 1 + grade.brightness + grade.exposure * 0.35));
  if (Math.abs(effBrightness - 1) > 0.01) {
    parts.push(`brightness(${effBrightness.toFixed(2)})`);
  }
  if (Math.abs(grade.contrast - 1) > 0.01) {
    parts.push(`contrast(${Math.max(0.3, Math.min(2.5, grade.contrast)).toFixed(2)})`);
  }
  if (Math.abs(grade.saturation - 1) > 0.01) {
    parts.push(`saturate(${Math.max(0, Math.min(3, grade.saturation)).toFixed(2)})`);
  }
  const combinedHue = grade.hueRotateDeg + grade.temperature * 0.25;
  if (Math.abs(combinedHue) > 0.5) {
    parts.push(`hue-rotate(${Math.round(combinedHue)}deg)`);
  }
  const extraSepia = Math.min(
    1,
    Math.max(0, grade.sepia + (grade.temperature > 20 ? (grade.temperature - 20) * 0.0025 : 0))
  );
  if (extraSepia > 0.01) {
    parts.push(`sepia(${extraSepia.toFixed(2)})`);
  }
  if (grade.grayscale) {
    parts.push('grayscale(1)');
  }
  if (grade.invert) {
    parts.push('invert(1)');
  }
  if (grade.blurPx > 0.1) {
    parts.push(`blur(${Math.min(12, grade.blurPx).toFixed(1)}px)`);
  }

  const ids = Array.isArray(vfxInput)
    ? vfxInput
    : typeof vfxInput === 'string' && vfxInput !== 'vfx-none'
      ? [vfxInput]
      : [];
  for (const id of ids) {
    const vfx = VIDEO_VFX_PRESETS.find((v) => v.id === id);
    if (vfx?.canvasFilterExtra) {
      parts.push(vfx.canvasFilterExtra);
    }
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function buildChainedAtempoFilters(speed: number): string[] {
  const safe = Math.max(0.25, Math.min(8, Number.isFinite(speed) ? speed : 1));
  if (Math.abs(safe - 1) < 0.005) return [];
  const filters: string[] = [];
  let remaining = safe;
  while (remaining > 2.0 + 1e-4) {
    filters.push('atempo=2.0');
    remaining /= 2.0;
  }
  while (remaining < 0.5 - 1e-4) {
    filters.push('atempo=0.5');
    remaining /= 0.5;
  }
  if (Math.abs(remaining - 1) >= 0.005) {
    filters.push(`atempo=${remaining.toFixed(3)}`);
  }
  return filters;
}

export function buildFfmpegVideoFilterChain(input: {
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  vfxId?: string;
  vfxIds?: readonly string[];
  speed?: number;
  reversed?: boolean;
  fadeInSec?: number;
  fadeOutSec?: number;
  clipEffectiveDurationSec?: number;
  width: number;
  height: number;
  fps: number;
  deinterlace?: boolean;
  denoise?: boolean;
  stabilizeGuard?: boolean;
}): string {
  const filters: string[] = [];
  const { grade, transform } = input;

  if (input.deinterlace) {
    filters.push('yadif=0:-1:0');
  }
  if (input.denoise) {
    filters.push('hqdn3d=3:2:4:3');
  }

  // Rotation & Flip
  if (transform.rotateDeg === 90) filters.push('transpose=1');
  else if (transform.rotateDeg === 180) filters.push('hflip,vflip');
  else if (transform.rotateDeg === 270) filters.push('transpose=2');
  if (transform.flipHorizontal) filters.push('hflip');
  if (transform.flipVertical) filters.push('vflip');

  // Zoom / Overscan crop
  const effZoom = Math.max(
    100,
    Math.min(250, transform.zoomPct + (input.stabilizeGuard ? 6 : 0))
  );
  if (effZoom > 100.5) {
    const scaleFactor = effZoom / 100;
    const xRatio = 0.5 + Math.max(-0.45, Math.min(0.45, transform.panX / 100));
    const yRatio = 0.5 + Math.max(-0.45, Math.min(0.45, transform.panY / 100));
    filters.push(
      `crop=iw/${scaleFactor.toFixed(3)}:ih/${scaleFactor.toFixed(3)}:(iw-ow)*${xRatio.toFixed(3)}:(ih-oh)*${yRatio.toFixed(3)}`
    );
  }

  // Target scale + aspect fit
  const evenW = Math.max(256, Math.round(input.width / 2) * 2);
  const evenH = Math.max(256, Math.round(input.height / 2) * 2);
  if (transform.fitMode === 'contain') {
    filters.push(
      `scale=${evenW}:${evenH}:force_original_aspect_ratio=decrease:flags=lanczos`,
      `pad=${evenW}:${evenH}:(ow-iw)/2:(oh-ih)/2:black`
    );
  } else {
    filters.push(
      `scale=${evenW}:${evenH}:force_original_aspect_ratio=increase:flags=lanczos`,
      `crop=${evenW}:${evenH}`
    );
  }

  // Color Grade eq
  const eqBrightness = Math.max(-0.5, Math.min(0.5, grade.brightness + grade.exposure * 0.18));
  const eqContrast = Math.max(0.4, Math.min(2.2, grade.contrast));
  const eqSaturation = grade.grayscale ? 0 : Math.max(0, Math.min(3, grade.saturation));
  if (
    Math.abs(eqBrightness) > 0.01 ||
    Math.abs(eqContrast - 1) > 0.01 ||
    Math.abs(eqSaturation - 1) > 0.01
  ) {
    filters.push(
      `eq=brightness=${eqBrightness.toFixed(2)}:contrast=${eqContrast.toFixed(2)}:saturation=${eqSaturation.toFixed(2)}`
    );
  }

  if (Math.abs(grade.hueRotateDeg) > 0.5) {
    filters.push(`hue=h=${Math.round(grade.hueRotateDeg)}`);
  }

  if (Math.abs(grade.temperature) > 3) {
    const t = Math.max(-0.35, Math.min(0.35, (grade.temperature / 100) * 0.35));
    filters.push(`colorbalance=rm=${t.toFixed(2)}:bm=${(-t).toFixed(2)}`);
  }

  if (grade.sepia > 0.05) {
    const s = Math.min(1, grade.sepia);
    filters.push(`colorchannelmixer=${(1 - 0.607 * s).toFixed(2)}:${(0.769 * s).toFixed(2)}:${(0.189 * s).toFixed(2)}:0:${(0.349 * s).toFixed(2)}:${(1 - 0.314 * s).toFixed(2)}:${(0.168 * s).toFixed(2)}:0:${(0.272 * s).toFixed(2)}:${(0.534 * s).toFixed(2)}:${(1 - 0.869 * s).toFixed(2)}`);
  }

  if (grade.invert) {
    filters.push('negate');
  }
  if (grade.blurPx > 0.2) {
    filters.push(`gblur=sigma=${Math.min(8, grade.blurPx * 0.7).toFixed(2)}`);
  }
  if (grade.sharpen > 0.05) {
    filters.push(`unsharp=5:5:${(grade.sharpen * 1.4).toFixed(2)}:5:5:0.0`);
  }
  if (grade.vignette > 0.05) {
    const angle = (Math.PI / 5) * (0.6 + grade.vignette * 1.4);
    filters.push(`vignette=${angle.toFixed(3)}`);
  }
  if ((grade.grainAmount ?? 0) > 0.03) {
    const strength = Math.max(2, Math.min(28, Math.round((grade.grainAmount ?? 0) * 24)));
    filters.push(`noise=alls=${strength}:allf=t+u`);
  }

  // Stacked VFX preset filters (supports multiple effects on the same clip)
  const activeVfxIds =
    Array.isArray(input.vfxIds) && input.vfxIds.length > 0
      ? input.vfxIds
      : input.vfxId && input.vfxId !== 'vfx-none'
        ? [input.vfxId]
        : [];
  const appliedVfx = new Set<string>();
  for (const id of activeVfxIds) {
    if (!id || id === 'vfx-none' || appliedVfx.has(id)) continue;
    appliedVfx.add(id);
    const vfx = VIDEO_VFX_PRESETS.find((v) => v.id === id);
    if (vfx?.ffmpegFilter && !vfx.ffmpegFilter.includes('split[')) {
      filters.push(vfx.ffmpegFilter);
    }
  }

  // Speed & Reverse — always normalize PTS to zero so trimmed / VFR clips
  // never stutter or drop frames before fades and constant-frame-rate resampling
  const speed = Math.max(0.25, Math.min(8, input.speed ?? 1));
  if (Math.abs(speed - 1) > 0.005) {
    filters.push(`setpts=(PTS-STARTPTS)*${(1 / speed).toFixed(4)}`);
  } else {
    filters.push('setpts=PTS-STARTPTS');
  }
  if (input.reversed) {
    filters.push('reverse', 'setpts=PTS-STARTPTS');
  }

  // Fades
  if ((input.fadeInSec ?? 0) > 0.05) {
    filters.push(`fade=t=in:st=0:d=${(input.fadeInSec ?? 0).toFixed(2)}`);
  }
  if (
    (input.fadeOutSec ?? 0) > 0.05 &&
    (input.clipEffectiveDurationSec ?? 0) > (input.fadeOutSec ?? 0) + 0.1
  ) {
    const outStart = Math.max(
      0,
      (input.clipEffectiveDurationSec ?? 0) - (input.fadeOutSec ?? 0)
    );
    filters.push(`fade=t=out:st=${outStart.toFixed(2)}:d=${(input.fadeOutSec ?? 0).toFixed(2)}`);
  }

  const safeFps = Math.max(10, Math.min(60, Math.round(input.fps)));
  filters.push(`fps=${safeFps}:round=near`);
  return filters.join(',');
}

export function buildFfmpegAudioFilterChain(input: {
  speed?: number;
  reversed?: boolean;
  volumePct?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  clipEffectiveDurationSec?: number;
}): string {
  const filters: string[] = ['asetpts=PTS-STARTPTS'];
  const atempos = buildChainedAtempoFilters(input.speed ?? 1);
  filters.push(...atempos);
  if (input.reversed) {
    filters.push('areverse', 'asetpts=PTS-STARTPTS');
  }
  const vol = Math.max(0, Math.min(2, (input.volumePct ?? 100) / 100));
  if (Math.abs(vol - 1) > 0.01) {
    filters.push(`volume=${vol.toFixed(2)}`);
  }
  if ((input.fadeInSec ?? 0) > 0.05) {
    filters.push(`afade=t=in:st=0:d=${(input.fadeInSec ?? 0).toFixed(2)}:curve=qsin`);
  }
  if (
    (input.fadeOutSec ?? 0) > 0.05 &&
    (input.clipEffectiveDurationSec ?? 0) > (input.fadeOutSec ?? 0) + 0.1
  ) {
    const outStart = Math.max(
      0,
      (input.clipEffectiveDurationSec ?? 0) - (input.fadeOutSec ?? 0)
    );
    filters.push(
      `afade=t=out:st=${outStart.toFixed(2)}:d=${(input.fadeOutSec ?? 0).toFixed(2)}:curve=qsin`
    );
  }
  filters.push('aresample=async=1:first_pts=0');
  return filters.join(',');
}

export type VideoEditorGpuBackend = 'nvenc' | 'amf' | 'qsv' | 'videotoolbox' | 'vaapi' | 'cpu';

export function buildHardwareDecodePreInputArgs(
  gpuBackend: VideoEditorGpuBackend = 'cpu',
  gpuUtilizationMode: 'balanced' | 'max-gpu' = 'max-gpu'
): string[] {
  const turbo = gpuUtilizationMode === 'max-gpu';
  const threadFeedArgs = turbo
    ? ['-threads', '0', '-filter_threads', '0', '-filter_complex_threads', '0']
    : ['-threads', '0', '-filter_threads', '0'];
  switch (gpuBackend) {
    case 'nvenc':
    case 'amf':
    case 'qsv':
    case 'videotoolbox':
      return [
        ...threadFeedArgs,
        '-hwaccel',
        'auto',
        ...(turbo ? ['-extra_hw_frames', '16'] : []),
      ];
    case 'vaapi':
      return [
        ...threadFeedArgs,
        '-vaapi_device',
        '/dev/dri/renderD128',
        '-hwaccel',
        'auto',
        ...(turbo ? ['-extra_hw_frames', '16'] : []),
      ];
    case 'cpu':
    default:
      return threadFeedArgs;
  }
}

export function getVideoEditorMaxSegmentConcurrency(
  gpuBackend: VideoEditorGpuBackend,
  segmentCount: number,
  gpuUtilizationMode: 'balanced' | 'max-gpu' = 'max-gpu'
): number {
  const safeCount = Math.max(1, Math.floor(segmentCount));
  if (gpuBackend === 'cpu' || gpuUtilizationMode !== 'max-gpu') {
    return 1;
  }
  switch (gpuBackend) {
    case 'nvenc':
      return Math.min(4, safeCount);
    case 'amf':
    case 'qsv':
    case 'videotoolbox':
    case 'vaapi':
      return Math.min(3, safeCount);
    default:
      return 1;
  }
}

export interface ParallelVideoClipSlice {
  index: number;
  trimStartSec: number;
  trimEndSec: number;
  isFirst: boolean;
  isLast: boolean;
}

const STREAM_COPY_CONCAT_FORMATS = new Set<VideoEditorFormatId>([
  'mp4-hevc',
  'mp4-h264',
  'mov-studio',
  'mkv-hevc',
  'mkv-h264',
  'ts-mpeg',
]);

/**
 * Splits a single long clip (>=12s) into N parallel time-slices in Max GPU Turbo mode
 * so multiple hardware NVENC/AMF/QSV encoder + filter pipelines run concurrently instead
 * of idling the GPU at 10-15% behind a single CPU filter chain.
 */
export function planParallelVideoClipSlices(options: {
  trimStartSec: number;
  trimEndSec: number;
  gpuBackend: VideoEditorGpuBackend;
  gpuUtilizationMode: 'balanced' | 'max-gpu';
  formatId: VideoEditorFormatId;
  fps?: number;
  speed?: number;
  reversed?: boolean;
  deinterlace?: boolean;
}): ParallelVideoClipSlice[] {
  const trimStart = Math.max(0, options.trimStartSec);
  const trimEnd = Math.max(trimStart, options.trimEndSec);
  const durationSec = trimEnd - trimStart;
  const speed = options.speed ?? 1;
  const safeFps = Math.max(10, Math.min(120, Math.round(options.fps ?? 30)));

  if (
    options.gpuBackend === 'cpu' ||
    options.gpuUtilizationMode !== 'max-gpu' ||
    !STREAM_COPY_CONCAT_FORMATS.has(options.formatId) ||
    options.reversed ||
    options.deinterlace ||
    Math.abs(speed - 1) > 0.001 ||
    durationSec < 12
  ) {
    return [];
  }

  const maxParallel = getVideoEditorMaxSegmentConcurrency(options.gpuBackend, 4, 'max-gpu');
  // Keep at least 5 seconds per slice so GOP/keyframe overhead stays negligible
  const sliceCount = Math.min(maxParallel, Math.floor(durationSec / 5));
  if (sliceCount < 2) {
    return [];
  }

  // Snap interior slice boundaries to exact 1/fps frame edges so stream-copy concat
  // joins slices with zero fractional-frame stutter or duplicate timestamps.
  const step = durationSec / sliceCount;
  const frameStep = 1 / safeFps;
  const boundaries: number[] = [Number(trimStart.toFixed(4))];
  for (let i = 1; i < sliceCount; i++) {
    const raw = trimStart + step * i;
    const snapped = Math.round(raw * safeFps) / safeFps;
    const clamped = Math.max(
      boundaries[i - 1] + frameStep,
      Math.min(trimEnd - frameStep, snapped)
    );
    boundaries.push(Number(clamped.toFixed(4)));
  }
  boundaries.push(Number(trimEnd.toFixed(4)));

  const slices: ParallelVideoClipSlice[] = [];
  for (let i = 0; i < sliceCount; i++) {
    slices.push({
      index: i,
      trimStartSec: boundaries[i],
      trimEndSec: boundaries[i + 1],
      isFirst: i === 0,
      isLast: i === sliceCount - 1,
    });
  }
  return slices;
}

export function getVideoEditorGpuEncoderLabel(
  formatId: VideoEditorFormatId,
  gpuBackend: VideoEditorGpuBackend = 'cpu'
): string {
  const isHevc = formatId === 'mp4-hevc' || formatId === 'mkv-hevc';
  const isGpuCapable =
    formatId === 'mp4-h264' ||
    formatId === 'mp4-hevc' ||
    formatId === 'mov-studio' ||
    formatId === 'mkv-hevc' ||
    formatId === 'mkv-h264' ||
    formatId === 'ts-mpeg' ||
    formatId === 'mp4-av1';

  if (!isGpuCapable || gpuBackend === 'cpu') {
    if (formatId === 'mov-prores') return 'prores_ks (CPU)';
    if (formatId === 'webm-vp9') return 'libvpx-vp9 (CPU)';
    if (formatId === 'gif-hq') return 'palettegen GIF';
    if (formatId === 'webp-anim') return 'libwebp';
    if (formatId === 'avi-mjpeg') return 'mjpeg';
    return isHevc ? 'libx265 (CPU)' : 'libx264 (CPU)';
  }
  const family = isHevc ? 'hevc' : 'h264';
  return `${family}_${gpuBackend}`;
}

function buildGpuHardwareVideoArgs(
  family: 'h264' | 'hevc',
  gpuBackend: VideoEditorGpuBackend,
  bitrateMbps: number,
  maxGpuTurbo: boolean
): string[] | null {
  if (gpuBackend === 'cpu') return null;
  const targetKbps = Math.max(1000, Math.round(bitrateMbps * 1000));
  const kbps = `${targetKbps}k`;
  const maxKbps = `${Math.round(targetKbps * 1.25)}k`;
  const bufKbps = `${Math.round(targetKbps * 1.5)}k`;

  switch (gpuBackend) {
    case 'nvenc':
      return [
        '-c:v',
        family === 'hevc' ? 'hevc_nvenc' : 'h264_nvenc',
        '-preset',
        'p4',
        '-tune',
        'hq',
        '-rc',
        'vbr',
        '-b:v',
        kbps,
        '-maxrate',
        maxKbps,
        '-bufsize',
        bufKbps,
        '-surfaces',
        maxGpuTurbo ? '32' : '16',
        ...(maxGpuTurbo ? ['-rc-lookahead', '16', '-spatial-aq', '1', '-temporal-aq', '1'] : []),
        '-pix_fmt',
        'yuv420p',
        ...(family === 'h264' ? ['-profile:v', 'high'] : ['-tag:v', 'hvc1']),
      ];
    case 'amf':
      return [
        '-c:v',
        family === 'hevc' ? 'hevc_amf' : 'h264_amf',
        '-quality',
        maxGpuTurbo ? 'speed' : 'balanced',
        '-rc',
        'vbr_latency',
        '-b:v',
        kbps,
        '-maxrate',
        maxKbps,
        '-pix_fmt',
        'yuv420p',
        ...(family === 'hevc' ? ['-tag:v', 'hvc1'] : []),
      ];
    case 'qsv':
      return [
        '-c:v',
        family === 'hevc' ? 'hevc_qsv' : 'h264_qsv',
        '-preset',
        maxGpuTurbo ? 'veryfast' : 'medium',
        '-async_depth',
        maxGpuTurbo ? '8' : '4',
        '-b:v',
        kbps,
        '-maxrate',
        maxKbps,
        '-pix_fmt',
        'yuv420p',
        ...(family === 'hevc' ? ['-tag:v', 'hvc1'] : []),
      ];
    case 'videotoolbox':
      return [
        '-c:v',
        family === 'hevc' ? 'hevc_videotoolbox' : 'h264_videotoolbox',
        '-b:v',
        kbps,
        '-maxrate',
        maxKbps,
        '-pix_fmt',
        'yuv420p',
        ...(family === 'hevc' ? ['-tag:v', 'hvc1'] : []),
      ];
    case 'vaapi':
      return [
        '-c:v',
        family === 'hevc' ? 'hevc_vaapi' : 'h264_vaapi',
        '-b:v',
        kbps,
        '-maxrate',
        maxKbps,
        ...(family === 'hevc' ? ['-tag:v', 'hvc1'] : []),
      ];
    default:
      return null;
  }
}

export function buildFormatOutputCodecArgs(
  formatId: VideoEditorFormatId,
  bitrateMbps: number,
  fps: number,
  gpuBackend: VideoEditorGpuBackend = 'cpu',
  gpuUtilizationMode: 'balanced' | 'max-gpu' = 'max-gpu'
): string[] {
  const kbps = `${Math.max(1000, Math.round(bitrateMbps * 1000))}k`;
  const maxGpuTurbo = gpuUtilizationMode === 'max-gpu';

  switch (formatId) {
    case 'mp4-hevc': {
      const hw = buildGpuHardwareVideoArgs('hevc', gpuBackend, bitrateMbps, maxGpuTurbo);
      if (hw) return [...hw, '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart'];
      return [
        '-c:v', 'libx265', '-preset', 'fast', '-b:v', kbps, '-pix_fmt', 'yuv420p',
        '-tag:v', 'hvc1', '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart',
      ];
    }
    case 'webm-vp9':
      return [
        '-c:v', 'libvpx-vp9', '-b:v', kbps, '-row-mt', '1', '-deadline', 'realtime',
        '-cpu-used', '5', '-pix_fmt', 'yuv420p', '-c:a', 'libopus', '-b:a', '256k',
      ];
    case 'mov-studio': {
      const hw = buildGpuHardwareVideoArgs('h264', gpuBackend, bitrateMbps, maxGpuTurbo);
      if (hw) return [...hw, '-c:a', 'pcm_s24le', '-movflags', '+faststart'];
      return [
        '-c:v', 'libx264', '-preset', 'fast', '-b:v', kbps, '-pix_fmt', 'yuv420p',
        '-c:a', 'pcm_s24le', '-movflags', '+faststart',
      ];
    }
    case 'mov-prores':
      return [
        '-c:v', 'prores_ks', '-profile:v', '2', '-vendor', 'apl0',
        '-pix_fmt', 'yuv422p10le', '-c:a', 'pcm_s24le',
      ];
    case 'mkv-hevc': {
      const hw = buildGpuHardwareVideoArgs('hevc', gpuBackend, bitrateMbps, maxGpuTurbo);
      if (hw) {
        // Strip MP4-only -tag:v hvc1 for Matroska
        const mkvHw: string[] = [];
        for (let i = 0; i < hw.length; i++) {
          if (hw[i] === '-tag:v') {
            i++;
            continue;
          }
          mkvHw.push(hw[i]);
        }
        return [...mkvHw, '-c:a', 'flac'];
      }
      return [
        '-c:v', 'libx265', '-preset', 'fast', '-b:v', kbps, '-pix_fmt', 'yuv420p',
        '-c:a', 'flac',
      ];
    }
    case 'mkv-h264': {
      const hw = buildGpuHardwareVideoArgs('h264', gpuBackend, bitrateMbps, maxGpuTurbo);
      if (hw) return [...hw, '-c:a', 'aac', '-b:a', '320k'];
      return [
        '-c:v', 'libx264', '-preset', 'fast', '-b:v', kbps, '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '320k',
      ];
    }
    case 'avi-mjpeg':
      return [
        '-c:v', 'mjpeg', '-q:v', '3', '-pix_fmt', 'yuvj420p',
        '-c:a', 'pcm_s16le',
      ];
    case 'ts-mpeg': {
      const hw = buildGpuHardwareVideoArgs('h264', gpuBackend, bitrateMbps, maxGpuTurbo);
      if (hw) return [...hw, '-c:a', 'aac', '-b:a', '256k', '-f', 'mpegts'];
      return [
        '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', kbps, '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '256k', '-f', 'mpegts',
      ];
    }
    case 'gif-hq':
      return ['-loop', '0', '-r', String(Math.min(24, fps)), '-an'];
    case 'webp-anim':
      return [
        '-c:v', 'libwebp', '-lossless', '0', '-q:v', '78', '-loop', '0',
        '-preset', 'picture', '-r', String(Math.min(24, fps)), '-an',
      ];
    case 'mp4-av1': {
      const hw = buildGpuHardwareVideoArgs('h264', gpuBackend, Math.max(2, bitrateMbps * 0.7), maxGpuTurbo);
      if (hw) return [...hw, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart'];
      return [
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '26', '-maxrate', kbps,
        '-bufsize', kbps, '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
        '-movflags', '+faststart',
      ];
    }
    case 'mp4-h264':
    default: {
      const hw = buildGpuHardwareVideoArgs('h264', gpuBackend, bitrateMbps, maxGpuTurbo);
      if (hw) return [...hw, '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart'];
      return [
        '-c:v', 'libx264', '-preset', 'fast', '-b:v', kbps, '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart',
      ];
    }
  }
}

export type FfmpegCfrFlag = '-fps_mode' | '-vsync';

/**
 * Resolves the Constant Frame Rate (CFR) CLI option supported by the active FFmpeg binary:
 * - FFmpeg 5.1, 6.x, 7.x, 8.x+ & master builds (`N-...` / `git-...`): `-fps_mode` (`-vsync` was removed in FFmpeg 8)
 * - Legacy FFmpeg 4.x / 5.0: `-vsync` (`-fps_mode` did not exist prior to 5.1)
 */
export function resolveFfmpegCfrFlag(ffmpegHelpOrVersionText: string): FfmpegCfrFlag {
  const text = String(ffmpegHelpOrVersionText || '');
  if (/(?:^|\s)-fps_mode(?:\s|$)/m.test(text)) {
    return '-fps_mode';
  }
  if (/(?:^|\s)-vsync(?:\s|$)/m.test(text)) {
    return '-vsync';
  }
  const semverMatch = /ffmpeg\s+version\s+n?(\d+)\.(\d+)/i.exec(text);
  if (semverMatch) {
    const major = Number(semverMatch[1]);
    const minor = Number(semverMatch[2]);
    if (major > 5 || (major === 5 && minor >= 1)) {
      return '-fps_mode';
    }
    return '-vsync';
  }
  if (/ffmpeg\s+version\s+(?:N-\d+|git-)/i.test(text)) {
    return '-fps_mode';
  }
  return '-fps_mode';
}

export function buildFfmpegCfrArgs(cfrFlag: FfmpegCfrFlag = '-fps_mode'): string[] {
  return [cfrFlag, 'cfr', '-avoid_negative_ts', 'make_zero'];
}

/**
 * Resolves the true video-stream duration of a CFR intermediate `.mkv` segment.
 * Matroska `format.duration` often includes 30–120ms of trailing audio/B-frame flush
 * beyond the last video frame; preferring exact `videoPacketCount / targetFps` prevents
 * `xfade` offsets from overshooting input 0's video EOF and dropping subsequent clips.
 */
export function resolveSegmentVideoDurationSec(input: {
  videoPacketCount?: number | null;
  targetFps: number;
  videoStreamDurationSec?: number | null;
  formatDurationSec?: number | null;
  fallbackSec: number;
}): number {
  const safeFps = Math.max(1, Number.isFinite(input.targetFps) ? input.targetFps : 30);
  const pktCount =
    typeof input.videoPacketCount === 'number' &&
    Number.isFinite(input.videoPacketCount) &&
    input.videoPacketCount > 0
      ? Math.floor(input.videoPacketCount)
      : 0;
  if (pktCount > 0) {
    return Number(Math.max(0.2, pktCount / safeFps).toFixed(4));
  }
  const vidDur =
    typeof input.videoStreamDurationSec === 'number' &&
    Number.isFinite(input.videoStreamDurationSec) &&
    input.videoStreamDurationSec > 0
      ? input.videoStreamDurationSec
      : 0;
  if (vidDur > 0) {
    return Number(Math.max(0.2, vidDur).toFixed(4));
  }
  const fmtDur =
    typeof input.formatDurationSec === 'number' &&
    Number.isFinite(input.formatDurationSec) &&
    input.formatDurationSec > 0
      ? input.formatDurationSec
      : 0;
  if (fmtDur > 0) {
    return Number(Math.max(0.2, fmtDur).toFixed(4));
  }
  return Number(Math.max(0.2, Number(input.fallbackSec) || 0.2).toFixed(4));
}

export interface ExportedVideoIntegrityResult {
  ok: boolean;
  reason?: string;
}

/**
 * Verifies that a finalized exported video file actually contains full playable video
 * matching the expected timeline duration and audio track length (catching silent FFmpeg
 * video-stream truncation where the container reports full duration but plays only half).
 */
export function evaluateExportedVideoIntegrity(input: {
  expectedDurationSec: number;
  videoDurationSec: number | null;
  audioDurationSec: number | null;
  videoPacketCount: number | null;
  hasAudio: boolean;
  isReplacementAudio?: boolean;
}): ExportedVideoIntegrityResult {
  const videoDur =
    typeof input.videoDurationSec === 'number' && Number.isFinite(input.videoDurationSec)
      ? input.videoDurationSec
      : 0;
  const audioDur =
    typeof input.audioDurationSec === 'number' && Number.isFinite(input.audioDurationSec)
      ? input.audioDurationSec
      : 0;
  const packets =
    typeof input.videoPacketCount === 'number' && Number.isFinite(input.videoPacketCount)
      ? input.videoPacketCount
      : null;

  if (packets !== null && packets <= 0) {
    return { ok: false, reason: 'Output video stream contains 0 frames.' };
  }
  if (videoDur <= 0.05) {
    return { ok: false, reason: 'Output video stream duration is empty or unreadable.' };
  }

  const expected = Math.max(0, Number(input.expectedDurationSec) || 0);
  if (expected >= 1.5) {
    const minAcceptableVideo = Math.max(0.5, expected * 0.88 - 0.35);
    if (videoDur < minAcceptableVideo) {
      return {
        ok: false,
        reason: `Rendered video stream (${videoDur.toFixed(2)}s) is shorter than expected timeline (${expected.toFixed(2)}s).`,
      };
    }
  }

  if (input.hasAudio && !input.isReplacementAudio && audioDur >= 1.5) {
    const minSyncedVideo = Math.max(0.5, audioDur * 0.9 - 0.4);
    if (videoDur < minSyncedVideo) {
      return {
        ok: false,
        reason: `Video stream (${videoDur.toFixed(2)}s) ended prematurely compared to audio track (${audioDur.toFixed(2)}s).`,
      };
    }
  }

  return { ok: true };
}

export function buildVideoEditorFfmpegArgs(input: {
  inputPath: string;
  outputPath: string;
  replacementAudioPath?: string | null;
  clip: VideoClipItem;
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  exportOptions: VideoEditorExportOptions;
  gpuBackend?: VideoEditorGpuBackend;
  gpuUtilizationMode?: 'balanced' | 'max-gpu';
  closedGopForConcat?: boolean;
  cfrFlag?: FfmpegCfrFlag;
}): string[] {
  const { clip, grade, transform, exportOptions } = input;
  const spec = getVideoEditorFormatSpec(exportOptions.formatId);
  const effDur = computeClipEffectiveDurationSec(clip);
  const gpuBackend = input.gpuBackend ?? 'cpu';
  const gpuUtilizationMode = input.gpuUtilizationMode ?? 'max-gpu';
  const safeFps = Math.max(10, Math.min(60, Math.round(exportOptions.fps)));
  const args: string[] = [
    '-y',
    ...buildHardwareDecodePreInputArgs(gpuBackend, gpuUtilizationMode),
  ];

  const trimStart = Math.max(0, clip.trimStartSec);
  const trimDur = Math.max(0.2, clip.trimEndSec - trimStart);

  args.push(
    '-fflags',
    '+genpts',
    '-ss',
    trimStart.toFixed(3),
    '-t',
    trimDur.toFixed(3),
    '-i',
    input.inputPath
  );

  const hasReplacementAudio = Boolean(
    spec.supportsAudio && exportOptions.replaceWithStudioAudio && input.replacementAudioPath
  );
  if (hasReplacementAudio && input.replacementAudioPath) {
    args.push('-i', input.replacementAudioPath);
  }

  const baseVf = buildFfmpegVideoFilterChain({
    grade,
    transform,
    vfxId: clip.vfxId,
    vfxIds: clip.vfxIds,
    speed: clip.speed,
    reversed: clip.reversed,
    fadeInSec: clip.fadeInSec,
    fadeOutSec: clip.fadeOutSec,
    clipEffectiveDurationSec: effDur,
    width: exportOptions.width,
    height: exportOptions.height,
    fps: safeFps,
    deinterlace: exportOptions.deinterlace,
    denoise: exportOptions.denoise,
    stabilizeGuard: exportOptions.stabilizeGuard,
  });

  if (spec.id === 'gif-hq') {
    args.push(
      '-vf',
      `${baseVf},split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=floyd_steinberg`
    );
  } else if (gpuBackend === 'vaapi' && spec.id !== 'webm-vp9' && spec.id !== 'mov-prores' && spec.id !== 'avi-mjpeg' && spec.id !== 'webp-anim') {
    args.push('-vf', `${baseVf},format=nv12,hwupload`);
  } else {
    args.push('-vf', baseVf);
  }

  // Enforce strict Constant Frame Rate + explicit output framerate + non-negative timestamps
  if (spec.id !== 'gif-hq' && spec.id !== 'webp-anim') {
    args.push('-r', String(safeFps), ...buildFfmpegCfrArgs(input.cfrFlag ?? '-fps_mode'));
  }

  if (hasReplacementAudio) {
    args.push('-map', '0:v:0', '-map', '1:a:0', '-shortest');
    const repAf = buildFfmpegAudioFilterChain({
      fadeInSec: exportOptions.audioFadeInSec,
      fadeOutSec: exportOptions.audioFadeOutSec,
      clipEffectiveDurationSec: effDur,
    });
    if (repAf) args.push('-af', repAf);
  } else if (!spec.supportsAudio || clip.muted) {
    args.push('-an');
  } else {
    const af = buildFfmpegAudioFilterChain({
      speed: clip.speed,
      reversed: clip.reversed,
      volumePct: clip.volumePct,
      fadeInSec: Math.max(clip.fadeInSec, exportOptions.audioFadeInSec),
      fadeOutSec: Math.max(clip.fadeOutSec, exportOptions.audioFadeOutSec),
      clipEffectiveDurationSec: effDur,
    });
    if (af) args.push('-af', af);
  }

  const codecArgs = buildFormatOutputCodecArgs(
    spec.id,
    exportOptions.bitrateMbps,
    safeFps,
    gpuBackend,
    gpuUtilizationMode
  );
  // Remove audio args if muted or format doesn't support audio
  if (!spec.supportsAudio || clip.muted) {
    for (let i = 0; i < codecArgs.length; i++) {
      if (codecArgs[i] === '-c:a' || codecArgs[i] === '-b:a') {
        i += 1;
        continue;
      }
      args.push(codecArgs[i]);
    }
  } else {
    args.push(...codecArgs);
  }

  // Closed GOP without B-frame reordering prevents PTS jump stutter across lossless concat slice seams
  if (input.closedGopForConcat) {
    args.push('-bf', '0', '-g', String(safeFps));
  }

  // Standardize MP4/MOV timescale to 90kHz so players & browsers decode every frame cleanly
  if (spec.extension === 'mp4' || spec.extension === 'mov') {
    args.push('-video_track_timescale', '90000');
  }

  args.push(input.outputPath);
  return args;
}

// ============================================================================
// TIMECODE, SIZE ESTIMATION, EDL & FCPXML INTERCHANGE
// ============================================================================

export function computeSmpteFromSec(seconds: number, fps = 30): string {
  const safeFps = Math.max(1, Math.round(fps));
  const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalFrames = Math.floor(safeSec * safeFps);
  const frames = totalFrames % safeFps;
  const totalSecs = Math.floor(totalFrames / safeFps);
  const secs = totalSecs % 60;
  const mins = Math.floor(totalSecs / 60) % 60;
  const hrs = Math.floor(totalSecs / 3600);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function estimateTranscodeOutputSizeMb(
  durationSec: number,
  bitrateMbps: number,
  includeAudio: boolean
): number {
  const safeDur = Math.max(0.1, durationSec);
  const audioMbps = includeAudio ? 0.32 : 0;
  const totalMbps = Math.max(0.5, bitrateMbps) + audioMbps;
  return Number(((totalMbps * safeDur) / 8).toFixed(2));
}

export function exportVideoTimelineAsEdl(
  clips: readonly VideoClipItem[],
  title = 'TRGVC_VIDEO_SEQUENCE',
  fps = 30
): string {
  const slots = buildTimelineLayout(clips);
  const lines = [
    `TITLE: ${title.toUpperCase().replace(/[^A-Z0-9_ -]/g, '')}`,
    'FCM: NON-DROP FRAME',
    '',
  ];
  for (const s of slots) {
    const idx = String(s.index + 1).padStart(3, '0');
    const srcIn = computeSmpteFromSec(s.clip.trimStartSec, fps);
    const srcOut = computeSmpteFromSec(s.clip.trimEndSec, fps);
    const recIn = computeSmpteFromSec(s.timelineStartSec, fps);
    const recOut = computeSmpteFromSec(s.timelineEndSec, fps);
    lines.push(`${idx}  AX       V     C        ${srcIn} ${srcOut} ${recIn} ${recOut}`);
    lines.push(`* FROM CLIP NAME: ${s.clip.name}`);
  }
  return lines.join('\n');
}

export function exportVideoTimelineAsFcpxml(
  clips: readonly VideoClipItem[],
  title = 'TRGVC Video Sequence',
  width = 1920,
  height = 1080,
  fps = 30
): string {
  const slots = buildTimelineLayout(clips);
  const totalSec = computeTimelineTotalDurationSec(clips);
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clipXml = slots
    .map(
      (s) =>
        `          <asset-clip name="${esc(s.clip.name)}" offset="${s.timelineStartSec.toFixed(2)}s" start="${s.clip.trimStartSec.toFixed(2)}s" duration="${s.effectiveDurationSec.toFixed(2)}s" />`
    )
    .join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<fcpxml version="1.9">',
    '  <resources>',
    `    <format id="r1" name="FFVideoFormat${height}p${fps}" frameDuration="1/${fps}s" width="${width}" height="${height}" />`,
    '  </resources>',
    '  <library>',
    '    <event name="TRGVC Studio Export">',
    `      <project name="${esc(title)}">`,
    `        <sequence format="r1" duration="${totalSec.toFixed(2)}s">`,
    '          <spine>',
    clipXml,
    '          </spine>',
    '        </sequence>',
    '      </project>',
    '    </event>',
    '  </library>',
    '</fcpxml>',
  ].join('\n');
}

export function buildVideoEditorCliPreview(input: {
  clip: VideoClipItem;
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  exportOptions: VideoEditorExportOptions;
}): string {
  const spec = getVideoEditorFormatSpec(input.exportOptions.formatId);
  const args = buildVideoEditorFfmpegArgs({
    inputPath: `"${input.clip.name || 'input.mp4'}"`,
    outputPath: `"trgvc-edit.${spec.extension}"`,
    replacementAudioPath: input.exportOptions.replaceWithStudioAudio ? '"studio-master.wav"' : null,
    clip: input.clip,
    grade: input.grade,
    transform: input.transform,
    exportOptions: input.exportOptions,
  });
  return `ffmpeg ${args.join(' ')}`;
}

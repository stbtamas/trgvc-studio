/**
 * VEXORA Studio — 500 Additional Pro Video Editing Features & Performance Optimizations
 * Pure, decoupled TypeScript module (zero DOM dependencies) extending Video Editor Studio
 * from 200 to 700 dedicated NLE & video engine tools (#201–#700):
 *
 * 10 Categories × 50 Distinct Features = 500 New Video Features & Optimizations:
 *  1. timeline-precision (50): Frame-accurate cuts, ripple trims, slip/slide, beat slices, splits & clip sequencing
 *  2. color-grading-lut (50): Cinema color grades, film emulations, exposure/contrast/temp/hue/vignette adjustments
 *  3. camera-framing-motion (50): Reframing, aspect locks, zoom/pan punches, rotations, flips & safe-crop presets
 *  4. speed-time-remapping (50): Optical slow-mo, speed ramps, hyperlapse, reverse playback & FPS cadence locks
 *  5. transitions-vfx-polish (50): Cross-clip transitions, lens VFX, sharpen/blur polish, batch fades & stylization
 *  6. titles-motion-graphics (50): Animated titles, lower-thirds, timecode burn-in, safe guides & brand accents
 *  7. audio-for-video (50): Clip volume, ducking, fade envelopes, studio audio swap, mute/solo & batch audio leveling
 *  8. encoding-codec-mastering (50): 12-format mastering presets, resolution ladders, bitrate targets & delivery specs
 *  9. playback-preview-opt (50): Real-time preview proxy scaling (100%/50%/25%), FPS pacing, fast-seek & VFX bypass
 * 10. render-pipeline-opt (50): FFmpeg render acceleration, deinterlace/denoise/stabilize, EDL/FCPXML/CLI & thermal presets
 */

import {
  buildVideoEditorCliPreview,
  computeClipEffectiveDurationSec,
  computeTimelineTotalDurationSec,
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TITLE_OVERLAY,
  DEFAULT_VIDEO_TRANSFORM,
  duplicateVideoClip,
  exportVideoTimelineAsEdl,
  exportVideoTimelineAsFcpxml,
  reorderVideoClip,
  splitVideoClipAtTimelineTime,
  type VideoClipItem,
  type VideoColorGradeSettings,
  type VideoEditorExportOptions,
  type VideoEditorFormatId,
  type VideoTitleOverlaySettings,
  type VideoTransformSettings,
} from './videoEditorPro200';

export type VideoUltra500Category =
  | 'timeline-precision'
  | 'color-grading-lut'
  | 'camera-framing-motion'
  | 'speed-time-remapping'
  | 'transitions-vfx-polish'
  | 'titles-motion-graphics'
  | 'audio-for-video'
  | 'encoding-codec-mastering'
  | 'playback-preview-opt'
  | 'render-pipeline-opt';

export interface VideoUltra500CategoryMeta {
  id: VideoUltra500Category;
  label: string;
  shortLabel: string;
  description: string;
}

export const VIDEO_ULTRA_500_CATEGORIES: readonly VideoUltra500CategoryMeta[] = [
  {
    id: 'timeline-precision',
    label: 'Timeline & Precision Cuts',
    shortLabel: 'Timeline',
    description: 'Frame-accurate trims, ripple edits, splits, loops, beat slices & clip ordering (50)',
  },
  {
    id: 'color-grading-lut',
    label: 'Cinema Color & Curves',
    shortLabel: 'Color',
    description: 'Film stock looks, exposure, contrast, temperature, hue, vignette & monochrome grades (50)',
  },
  {
    id: 'camera-framing-motion',
    label: 'Framing, Zoom & Aspect',
    shortLabel: 'Framing',
    description: 'Aspect reframing, Ken Burns punch-in zooms, pan offsets, rotations & fit modes (50)',
  },
  {
    id: 'speed-time-remapping',
    label: 'Speed & Time Remapping',
    shortLabel: 'Speed',
    description: 'Slow-motion, hyperlapse, reverse playback, speed curves & timeline FPS locks (50)',
  },
  {
    id: 'transitions-vfx-polish',
    label: 'Transitions & Optical VFX',
    shortLabel: 'VFX & Trans',
    description: 'Batch transitions, fades, sharpen, gaussian blur, lens overlays & stylization (50)',
  },
  {
    id: 'titles-motion-graphics',
    label: 'Titles, Slates & Guides',
    shortLabel: 'Titles',
    description: 'Lower-thirds, centered headlines, timecode burn-in, safe margins & accent palettes (50)',
  },
  {
    id: 'audio-for-video',
    label: 'Audio-for-Video Mixing',
    shortLabel: 'Audio Mix',
    description: 'Clip volume, ducking, fade envelopes, studio music swap, mute & batch leveling (50)',
  },
  {
    id: 'encoding-codec-mastering',
    label: 'Codecs, Formats & Bitrates',
    shortLabel: 'Codecs',
    description: '12-format mastering presets, 4K/2K/1080p/9:16 ladders & social delivery specs (50)',
  },
  {
    id: 'playback-preview-opt',
    label: 'Live Preview Optimization',
    shortLabel: 'Preview Opt',
    description: 'Proxy canvas scaling (1/2x, 1/4x), FPS cap pacing, fast-seek & scrub VFX bypass (50)',
  },
  {
    id: 'render-pipeline-opt',
    label: 'FFmpeg Render Optimization',
    shortLabel: 'Render Opt',
    description: 'Deinterlace, denoise, stabilize guard, thermal/speed modes & EDL/FCPXML/CLI exports (50)',
  },
];

export interface VideoPreviewPerfConfig {
  previewScale: 1 | 0.5 | 0.25;
  previewFpsCap: 15 | 24 | 30 | 60;
  fastSeekEnabled: boolean;
  seekThresholdSec: number; // 0.06 .. 0.35
  bypassVfxPreview: boolean;
  bypassColorPreview: boolean;
  skipOverlaysDuringPlay: boolean;
  lowMemoryClipCap: number; // 16 .. 120
  autoLoopPreview: boolean;
  showPerfHud: boolean;
}

export const DEFAULT_VIDEO_PREVIEW_PERF: VideoPreviewPerfConfig = {
  previewScale: 1,
  previewFpsCap: 30,
  fastSeekEnabled: true,
  seekThresholdSec: 0.16,
  bypassVfxPreview: false,
  bypassColorPreview: false,
  skipOverlaysDuringPlay: false,
  lowMemoryClipCap: 64,
  autoLoopPreview: true,
  showPerfHud: true,
};

export interface VideoUltra500Feature {
  number: number; // 201 .. 700
  localIndex: number; // 1 .. 500
  id: string;
  category: VideoUltra500Category;
  name: string;
  description: string;
  badge: string;
  opType: string;
  payload: Record<string, string | number | boolean>;
}

export interface VideoUltra500Context {
  clips: VideoClipItem[];
  selectedClipId: string;
  playheadSec: number;
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  titleOverlay: VideoTitleOverlaySettings;
  exportOptions: VideoEditorExportOptions;
  perfConfig: VideoPreviewPerfConfig;
}

export interface VideoUltra500Result {
  applied: boolean;
  summary: string;
  nextClips?: VideoClipItem[];
  nextSelectedClipId?: string;
  nextPlayheadSec?: number;
  nextGrade?: VideoColorGradeSettings;
  nextTransform?: VideoTransformSettings;
  nextTitleOverlay?: VideoTitleOverlaySettings;
  nextExportOptions?: VideoEditorExportOptions;
  nextPerfConfig?: VideoPreviewPerfConfig;
  downloadFile?: { filename: string; content: string; mime: string };
}

type FeatureTuple = [
  name: string,
  description: string,
  badge: string,
  opType: string,
  payload: Record<string, string | number | boolean>,
];

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function buildGroup(
  startLocalIndex: number,
  category: VideoUltra500Category,
  specs: FeatureTuple[]
): VideoUltra500Feature[] {
  return specs.map(([name, description, badge, opType, payload], idx) => {
    const localIndex = startLocalIndex + idx;
    return {
      number: 200 + localIndex,
      localIndex,
      id: `ve500-${category}-${String(idx + 1).padStart(2, '0')}`,
      category,
      name,
      description,
      badge,
      opType,
      payload,
    };
  });
}

// ============================================================================
// 1. TIMELINE & PRECISION CUTS (50)
// ============================================================================
const TIMELINE_PRECISION_SPECS: FeatureTuple[] = [
  ['Ripple Trim In +1 Frame (33ms)', 'Advances clip in-point by 1 frame at 30fps', '+1F', 'clip-trim-delta', { startDelta: 0.033 }],
  ['Ripple Trim In -1 Frame (33ms)', 'Pulls clip in-point earlier by 1 frame', '-1F', 'clip-trim-delta', { startDelta: -0.033 }],
  ['Ripple Trim In +5 Frames (167ms)', 'Advances clip in-point by 5 frames', '+5F', 'clip-trim-delta', { startDelta: 0.167 }],
  ['Ripple Trim In -5 Frames (167ms)', 'Pulls clip in-point earlier by 5 frames', '-5F', 'clip-trim-delta', { startDelta: -0.167 }],
  ['Ripple Trim In +0.5s', 'Tightens clip head by half a second', '+0.5s', 'clip-trim-delta', { startDelta: 0.5 }],
  ['Ripple Trim In +1.0s', 'Cuts 1 full second off clip start', '+1.0s', 'clip-trim-delta', { startDelta: 1.0 }],
  ['Ripple Trim In +2.0s (Slate Cut)', 'Removes 2-second camera slate at clip head', '+2.0s', 'clip-trim-delta', { startDelta: 2.0 }],
  ['Ripple Trim Out -1 Frame (33ms)', 'Tightens clip out-point by 1 frame', '-1F', 'clip-trim-delta', { endDelta: -0.033 }],
  ['Ripple Trim Out +1 Frame (33ms)', 'Extends clip out-point by 1 frame', '+1F', 'clip-trim-delta', { endDelta: 0.033 }],
  ['Ripple Trim Out -5 Frames (167ms)', 'Tightens clip out-point by 5 frames', '-5F', 'clip-trim-delta', { endDelta: -0.167 }],
  ['Ripple Trim Out +5 Frames (167ms)', 'Extends clip out-point by 5 frames', '+5F', 'clip-trim-delta', { endDelta: 0.167 }],
  ['Ripple Trim Out -0.5s', 'Tightens clip tail by half a second', '-0.5s', 'clip-trim-delta', { endDelta: -0.5 }],
  ['Ripple Trim Out -1.0s', 'Cuts 1 full second off clip tail', '-1.0s', 'clip-trim-delta', { endDelta: -1.0 }],
  ['Ripple Trim Out -2.0s', 'Removes 2 seconds of trailing silence/black', '-2.0s', 'clip-trim-delta', { endDelta: -2.0 }],
  ['Slip Clip Content +0.5s', 'Slides source window +0.5s while keeping clip duration fixed', 'SLIP+', 'clip-slip', { delta: 0.5 }],
  ['Slip Clip Content -0.5s', 'Slides source window -0.5s while keeping clip duration fixed', 'SLIP-', 'clip-slip', { delta: -0.5 }],
  ['Slip Clip Content +1.5s', 'Shifts visible footage window +1.5s inside cut', 'SLIP', 'clip-slip', { delta: 1.5 }],
  ['Slip Clip Content -1.5s', 'Shifts visible footage window -1.5s inside cut', 'SLIP', 'clip-slip', { delta: -1.5 }],
  ['Razor Split at Playhead', 'Splits active clip cleanly at current playhead position', 'RAZOR', 'split-playhead', {}],
  ['Razor Split Clip in Exact Halves', 'Divides selected clip 50/50 into Part A and Part B', '50/50', 'split-half', {}],
  ['Split into 3 Equal Montage Cuts', 'Slices selected clip into 3 rhythmic montage segments', '3-CUT', 'split-n', { parts: 3 }],
  ['Split into 4 Beat-Sync Quarters', 'Slices selected clip into 4 equal bar segments', '4-CUT', 'split-n', { parts: 4 }],
  ['Quick Cut: 2s Flash Hook', 'Trims selected clip to a punchy 2-second center cut', '2s', 'clip-window', { lengthSec: 2, anchor: 'center' }],
  ['Quick Cut: 3s TikTok Hook', 'Trims selected clip to a 3-second opening hook', '3s', 'clip-window', { lengthSec: 3, anchor: 'start' }],
  ['Quick Cut: 5s B-Roll Insert', 'Trims selected clip to a tight 5-second center B-roll', '5s', 'clip-window', { lengthSec: 5, anchor: 'center' }],
  ['Quick Cut: 6s Bumper Ad', 'Trims selected clip to 6-second bumper specification', '6s', 'clip-window', { lengthSec: 6, anchor: 'start' }],
  ['Quick Cut: 8s Spotify Canvas', 'Trims selected clip to 8-second vertical canvas loop', '8s', 'clip-window', { lengthSec: 8, anchor: 'center' }],
  ['Quick Cut: 10s Story Teaser', 'Trims selected clip to 10-second social teaser', '10s', 'clip-window', { lengthSec: 10, anchor: 'center' }],
  ['Quick Cut: 15s Reel Segment', 'Trims selected clip to 15-second story/reel block', '15s', 'clip-window', { lengthSec: 15, anchor: 'start' }],
  ['Quick Cut: 30s Commercial Spot', 'Trims selected clip to 30-second broadcast spot', '30s', 'clip-window', { lengthSec: 30, anchor: 'start' }],
  ['Quick Cut: Final 4s Outro', 'Isolates the final 4 seconds of selected clip', 'OUTRO', 'clip-window', { lengthSec: 4, anchor: 'end' }],
  ['Reset Active Clip Trim Bounds', 'Restores full source in/out duration on active clip', 'RESET', 'clip-trim-reset', { scope: 'active' }],
  ['Reset All Timeline Trim Bounds', 'Restores full source bounds on every clip in timeline', 'ALL', 'clip-trim-reset', { scope: 'all' }],
  ['Duplicate Selected Clip (Clone)', 'Inserts an immediate duplicate clip after selection', 'CLONE', 'clip-duplicate', {}],
  ['Create Boomerang Loop Pair', 'Clones clip and reverses the copy for seamless boomerang', 'BOOM', 'clip-boomerang', {}],
  ['Create 3x Stutter Repeat Cut', 'Builds a 3-beat rhythmic 1.5s stutter montage sequence', 'STUT', 'clip-stutter', { repeats: 3 }],
  ['Move Selected Clip Left', 'Swaps selected clip one slot earlier on timeline', 'LEFT', 'clip-move', { dir: -1 }],
  ['Move Selected Clip Right', 'Swaps selected clip one slot later on timeline', 'RIGHT', 'clip-move', { dir: 1 }],
  ['Promote Selected Clip to Opener', 'Moves active clip to timeline slot #1', 'FIRST', 'clip-edge', { edge: 'start' }],
  ['Send Selected Clip to Finale', 'Moves active clip to final timeline slot', 'LAST', 'clip-edge', { edge: 'end' }],
  ['Reverse Full Timeline Order', 'Reverses sequence order of all clips end-to-end', 'REV', 'timeline-sort', { by: 'reverse' }],
  ['Sort Clips Short → Long', 'Arranges montage clips in ascending duration order', 'ASC', 'timeline-sort', { by: 'dur-asc' }],
  ['Sort Clips Long → Short', 'Arranges montage clips in descending duration order', 'DESC', 'timeline-sort', { by: 'dur-desc' }],
  ['Sort Clips Alphabetically', 'Orders timeline clips A–Z by clip label', 'A–Z', 'timeline-sort', { by: 'name' }],
  ['Batch Uniform 4s Montage Cuts', 'Trims every clip in timeline to a crisp 4s montage beat', '4s×N', 'clip-all-window', { lengthSec: 4 }],
  ['Batch Uniform 6s Reel Cuts', 'Trims every clip in timeline to a uniform 6s reel beat', '6s×N', 'clip-all-window', { lengthSec: 6 }],
  ['Batch Trim Head 0.5s (All Clips)', 'Removes 0.5s head handle on every clip in sequence', 'HEAD', 'clip-all-trim-delta', { startDelta: 0.5 }],
  ['Batch Trim Tail 0.5s (All Clips)', 'Removes 0.5s tail handle on every clip in sequence', 'TAIL', 'clip-all-trim-delta', { endDelta: -0.5 }],
  ['Jump Playhead to Timeline Start', 'Seeks monitor playhead cleanly to 00:00:00:00', 'HOME', 'seek-playhead', { target: 'start' }],
  ['Jump Playhead to Timeline Midpoint', 'Seeks monitor playhead to exact 50% sequence center', 'MID', 'seek-playhead', { target: 'mid' }],
];

// ============================================================================
// 2. CINEMA COLOR & CURVES (50)
// ============================================================================
const COLOR_GRADING_SPECS: FeatureTuple[] = [
  ['Exposure Lift +0.10 EV', 'Brightens exposure gently by +0.10', '+0.10', 'grade-delta', { exposure: 0.1 }],
  ['Exposure Lift +0.25 EV', 'Recovers underexposed indoor shots', '+0.25', 'grade-delta', { exposure: 0.25 }],
  ['Exposure Drop -0.10 EV', 'Deepens exposure subtly for moody scenes', '-0.10', 'grade-delta', { exposure: -0.1 }],
  ['Exposure Drop -0.25 EV', 'Tames blown-out daylight highlights', '-0.25', 'grade-delta', { exposure: -0.25 }],
  ['Exposure Reset 0.00 EV', 'Resets exposure slider to zero', '0 EV', 'grade-patch', { exposure: 0 }],
  ['Contrast Soft Matte (0.85)', 'Lifts shadows for dreamy indie matte finish', '0.85', 'grade-patch', { contrast: 0.85 }],
  ['Contrast Balanced Cinema (1.12)', 'Clean theatrical S-curve contrast', '1.12', 'grade-patch', { contrast: 1.12 }],
  ['Contrast Punchy Commercial (1.26)', 'Bold high-impact promo contrast', '1.26', 'grade-patch', { contrast: 1.26 }],
  ['Contrast Graphic Noir (1.48)', 'Razor-sharp silhouette shadow crush', '1.48', 'grade-patch', { contrast: 1.48 }],
  ['Contrast Reset (1.00)', 'Restores linear neutral contrast', '1.00', 'grade-patch', { contrast: 1.0 }],
  ['Saturation Muted Editorial (0.65)', 'Subtle desaturated magazine film palette', '0.65', 'grade-patch', { saturation: 0.65 }],
  ['Saturation Filmic Natural (0.90)', 'Restrained true-to-life cinema color', '0.90', 'grade-patch', { saturation: 0.9 }],
  ['Saturation Vivid Pop (1.28)', 'Rich commercial color separation', '1.28', 'grade-patch', { saturation: 1.28 }],
  ['Saturation Hyper-Chroma (1.65)', 'Electric neon concert & EDM saturation', '1.65', 'grade-patch', { saturation: 1.65 }],
  ['Saturation Reset (1.00)', 'Restores neutral saturation', '1.00', 'grade-patch', { saturation: 1.0 }],
  ['Temp Warm Daylight (+25)', 'Adds golden afternoon skin warmth', '+25K', 'grade-patch', { temperature: 25 }],
  ['Temp Sunset Amber (+55)', 'Rich sunset orange warmth cast', '+55K', 'grade-patch', { temperature: 55 }],
  ['Temp Cool Tungsten (-25)', 'Crisp blue-hour urban cool tone', '-25K', 'grade-patch', { temperature: -25 }],
  ['Temp Arctic Cyan (-55)', 'Deep sci-fi glacial blue atmosphere', '-55K', 'grade-patch', { temperature: -55 }],
  ['Temp Neutral White Balance (0)', 'Resets color temperature to 5600K neutral', '5600K', 'grade-patch', { temperature: 0 }],
  ['Hue Shift +12° (Emerald Shift)', 'Subtle creative hue rotation toward emerald', '+12°', 'grade-patch', { hueRotateDeg: 12 }],
  ['Hue Shift -12° (Crimson Shift)', 'Subtle creative hue rotation toward ruby', '-12°', 'grade-patch', { hueRotateDeg: -12 }],
  ['Hue Shift +35° (Cyber Split)', 'Stylized sci-fi spectrum hue shift', '+35°', 'grade-patch', { hueRotateDeg: 35 }],
  ['Hue Shift -35° (Violet Haze)', 'Dreamy purple/magenta club hue shift', '-35°', 'grade-patch', { hueRotateDeg: -35 }],
  ['Hue Shift +180° (Complementary)', 'Full opposite-wheel avant-garde color flip', '180°', 'grade-patch', { hueRotateDeg: 180 }],
  ['Hue Reset (0°)', 'Resets hue wheel to 0 degrees', '0°', 'grade-patch', { hueRotateDeg: 0 }],
  ['Brightness Shadow Lift (+0.08)', 'Opens crushed dark concert shadows', '+0.08', 'grade-patch', { brightness: 0.08 }],
  ['Brightness Deep Black (-0.08)', 'Anchors studio blacks cleanly', '-0.08', 'grade-patch', { brightness: -0.08 }],
  ['Vignette Subtle Lens (0.22)', 'Gentle cinema lens edge falloff', '22%', 'grade-patch', { vignette: 0.22 }],
  ['Vignette Dramatic Spotlight (0.50)', 'Strong subject-focus dark vignette', '50%', 'grade-patch', { vignette: 0.5 }],
  ['Vignette Heavy Tunnel (0.78)', 'Intense thriller corner darkening', '78%', 'grade-patch', { vignette: 0.78 }],
  ['Vignette Clear (0%)', 'Removes lens vignetting', '0%', 'grade-patch', { vignette: 0 }],
  ['Look: Dune Golden Sand', 'Warm ochre highlights with controlled contrast', 'DUNE', 'grade-patch', { presetId: 've500-dune', contrast: 1.18, saturation: 1.15, temperature: 48, sepia: 0.22, vignette: 0.28, grayscale: false, invert: false }],
  ['Look: Cyberpunk 2077 Rain', 'High-contrast cyan/magenta night glow', 'CYBER', 'grade-patch', { presetId: 've500-cyber', contrast: 1.32, saturation: 1.54, temperature: -22, hueRotateDeg: 16, vignette: 0.34, grayscale: false, invert: false }],
  ['Look: Kodak Vision3 500T', 'Classic 35mm tungsten motion picture stock', '500T', 'grade-patch', { presetId: 've500-500t', contrast: 1.15, saturation: 1.08, temperature: -18, sepia: 0.05, vignette: 0.22, grayscale: false, invert: false }],
  ['Look: Kodak Vision3 250D', 'Balanced daylight theatrical print stock', '250D', 'grade-patch', { presetId: 've500-250d', brightness: 0.03, contrast: 1.12, saturation: 1.14, temperature: 14, vignette: 0.16, grayscale: false, invert: false }],
  ['Look: IMAX 70mm Blockbuster', 'Ultra-crisp 70mm micro-contrast & deep teal', 'IMAX', 'grade-patch', { presetId: 've500-imax', contrast: 1.24, saturation: 1.18, temperature: -6, sharpen: 0.35, vignette: 0.2, grayscale: false, invert: false }],
  ['Look: A24 Pastel Indie', 'Soft airy shadows with warm nostalgic skin', 'A24', 'grade-patch', { presetId: 've500-a24', brightness: 0.06, contrast: 0.9, saturation: 0.88, temperature: 16, sepia: 0.12, grayscale: false, invert: false }],
  ['Look: Fincher Yellow-Green', 'Clinical thriller contrast with emerald undertone', 'THRILL', 'grade-patch', { presetId: 've500-fincher', brightness: -0.05, contrast: 1.25, saturation: 0.78, hueRotateDeg: 24, vignette: 0.35, grayscale: false, invert: false }],
  ['Look: Wes Anderson Warm Pastel', 'Bright symmetrical golden storybook palette', 'PASTEL', 'grade-patch', { presetId: 've500-wes', brightness: 0.07, contrast: 1.04, saturation: 1.24, temperature: 32, sepia: 0.1, grayscale: false, invert: false }],
  ['Look: Leica Monochrom Crisp', 'Gallery-grade high-acutance black & white', 'LEICA', 'grade-patch', { presetId: 've500-leica', grayscale: true, contrast: 1.38, sharpen: 0.4, vignette: 0.26, invert: false }],
  ['Look: Infrared Dreamscape', 'Surreal crimson/white infrared music video palette', 'IR', 'grade-patch', { presetId: 've500-ir', contrast: 1.28, saturation: 1.45, hueRotateDeg: -145, vignette: 0.24, grayscale: false, invert: false }],
  ['Look: Log-to-Rec.709 Auto Convert', 'Expands flat S-Log / C-Log / V-Log footage instantly', 'LOG', 'grade-patch', { presetId: 've500-log709', contrast: 1.3, saturation: 1.32, brightness: -0.02, sharpen: 0.2, grayscale: false, invert: false }],
  ['Look: Underexposed Stage Rescue', 'Brightens dark concert footage cleanly', 'RESCUE', 'grade-patch', { presetId: 've500-rescue', brightness: 0.14, exposure: 0.3, contrast: 1.08, saturation: 1.1, grayscale: false, invert: false }],
  ['Look: Overexposed Sky Recovery', 'Pulls exposure down and deepens sky saturation', 'SKY', 'grade-patch', { presetId: 've500-sky', exposure: -0.22, brightness: -0.05, contrast: 1.15, saturation: 1.2 }],
  ['Look: Broadcast Legal Safe Rec.709', 'Locks clean news/TV broadcast contrast & saturation', 'LEGAL', 'grade-patch', { presetId: 've500-legal', brightness: 0, exposure: 0, contrast: 1.05, saturation: 1.0, sharpen: 0.2, grayscale: false, invert: false }],
  ['Sepia Vintage 45% Wash', 'Adds subtle antique sepia warmth', 'SEPIA', 'grade-patch', { sepia: 0.45 }],
  ['Toggle Grayscale Monochrome', 'Switches monochrome B&W mode on/off', 'B&W', 'grade-toggle', { field: 'grayscale' }],
  ['Toggle Film Negative Invert', 'Switches experimental negative invert on/off', 'INV', 'grade-toggle', { field: 'invert' }],
  ['Reset All Color Grading Controls', 'Restores every color grade slider to Rec.709 neutral', 'RESET', 'grade-reset', {}],
];

// ============================================================================
// 3. CAMERA FRAMING, ZOOM & ASPECT (50)
// ============================================================================
const CAMERA_FRAMING_SPECS: FeatureTuple[] = [
  ['Aspect: 16:9 Widescreen HD/4K', 'Standard YouTube, TV & desktop canvas', '16:9', 'transform-patch', { targetAspect: '16:9', cropPresetId: 'crop-16x9' }],
  ['Aspect: 9:16 Vertical Shorts/Reels', 'Full-screen TikTok, Reels & YouTube Shorts', '9:16', 'transform-patch', { targetAspect: '9:16', cropPresetId: 'crop-9x16' }],
  ['Aspect: 1:1 Square Feed', 'Instagram & album visual square frame', '1:1', 'transform-patch', { targetAspect: '1:1', cropPresetId: 'crop-1x1' }],
  ['Aspect: 4:5 Portrait Feed', 'High-engagement Instagram/LinkedIn portrait', '4:5', 'transform-patch', { targetAspect: '4:5', cropPresetId: 'crop-4x5' }],
  ['Aspect: 4:3 Vintage CRT Academy', 'Retro MTV / 90s broadcast 4:3 frame', '4:3', 'transform-patch', { targetAspect: '4:3', cropPresetId: 'crop-4x3' }],
  ['Aspect: 21:9 CinemaScope Ultrawide', 'Theatrical anamorphic 2.39:1 widescreen', '21:9', 'transform-patch', { targetAspect: '21:9', cropPresetId: 'crop-21x9' }],
  ['Aspect: Match Source Native', 'Preserves original imported video aspect ratio', 'SRC', 'transform-patch', { targetAspect: 'source' }],
  ['Fit Mode: Fill / Cover Crop', 'Fills canvas edge-to-edge with zero black bars', 'COVER', 'transform-patch', { fitMode: 'cover' }],
  ['Fit Mode: Letterbox / Contain', 'Shows entire frame without cropping edges', 'FIT', 'transform-patch', { fitMode: 'contain' }],
  ['Zoom: 100% Native Uncropped', 'Resets digital zoom to 100%', '100%', 'transform-patch', { zoomPct: 100 }],
  ['Zoom: 105% Stabilization Overscan', '5% overscan hiding shaky border edges', '105%', 'transform-patch', { zoomPct: 105 }],
  ['Zoom: 112% Subtle Interview Punch', 'Clean talking-head B-cam jump-cut zoom', '112%', 'transform-patch', { zoomPct: 112 }],
  ['Zoom: 120% Medium Close-Up', '20% punch-in framing for emotional emphasis', '120%', 'transform-patch', { zoomPct: 120 }],
  ['Zoom: 135% Tight Close-Up', '35% dramatic subject magnification', '135%', 'transform-patch', { zoomPct: 135 }],
  ['Zoom: 150% Detail Macro Punch', '1.5x digital telephoto lens punch-in', '150%', 'transform-patch', { zoomPct: 150 }],
  ['Zoom: 175% Extreme Close-Up', '1.75x intense face/instrument zoom', '175%', 'transform-patch', { zoomPct: 175 }],
  ['Zoom: 200% 4K-to-1080p Lossless Crop', '2x lossless crop from 4K source to 1080p', '200%', 'transform-patch', { zoomPct: 200 }],
  ['Zoom: 240% Ultra Macro', 'Maximum 2.4x digital magnification', '240%', 'transform-patch', { zoomPct: 240 }],
  ['Zoom Step +10%', 'Increases camera zoom by +10%', '+10%', 'transform-delta', { zoomPct: 10 }],
  ['Zoom Step -10%', 'Decreases camera zoom by -10%', '-10%', 'transform-delta', { zoomPct: -10 }],
  ['Pan Center (0, 0)', 'Centers camera framing horizontally and vertically', 'CTR', 'transform-patch', { panX: 0, panY: 0 }],
  ['Pan Rule-of-Thirds Left (-18%)', 'Frames subject on left vertical third', 'L-3RD', 'transform-patch', { panX: -18, zoomPct: 120 }],
  ['Pan Rule-of-Thirds Right (+18%)', 'Frames subject on right vertical third', 'R-3RD', 'transform-patch', { panX: 18, zoomPct: 120 }],
  ['Pan Upper Headroom (-15% Y)', 'Lifts vertical framing for portrait headroom', 'UP', 'transform-patch', { panY: -15, zoomPct: 115 }],
  ['Pan Lower Foreground (+15% Y)', 'Tilts framing down toward hands/stage/desk', 'DOWN', 'transform-patch', { panY: 15, zoomPct: 115 }],
  ['Pan Extreme Left (-35%)', 'Pans far left for split-screen focus', 'FAR-L', 'transform-patch', { panX: -35, zoomPct: 145 }],
  ['Pan Extreme Right (+35%)', 'Pans far right for split-screen focus', 'FAR-R', 'transform-patch', { panX: 35, zoomPct: 145 }],
  ['Pan Top-Left Corner (-25, -25)', 'Focuses framing into upper-left quadrant', 'TL', 'transform-patch', { panX: -25, panY: -25, zoomPct: 140 }],
  ['Pan Top-Right Corner (+25, -25)', 'Focuses framing into upper-right quadrant', 'TR', 'transform-patch', { panX: 25, panY: -25, zoomPct: 140 }],
  ['Pan Bottom-Left Corner (-25, +25)', 'Focuses framing into lower-left quadrant', 'BL', 'transform-patch', { panX: -25, panY: 25, zoomPct: 140 }],
  ['Pan Bottom-Right Corner (+25, +25)', 'Focuses framing into lower-right quadrant', 'BR', 'transform-patch', { panX: 25, panY: 25, zoomPct: 140 }],
  ['Nudge Pan Left (-5%)', 'Fine-tunes horizontal pan -5%', '←5%', 'transform-delta', { panX: -5 }],
  ['Nudge Pan Right (+5%)', 'Fine-tunes horizontal pan +5%', '→5%', 'transform-delta', { panX: 5 }],
  ['Nudge Pan Up (-5%)', 'Fine-tunes vertical pan -5%', '↑5%', 'transform-delta', { panY: -5 }],
  ['Nudge Pan Down (+5%)', 'Fine-tunes vertical pan +5%', '↓5%', 'transform-delta', { panY: 5 }],
  ['Rotate 0° (Upright)', 'Resets frame rotation to 0 degrees', '0°', 'transform-patch', { rotateDeg: 0 }],
  ['Rotate 90° Clockwise', 'Rotates vertical/sideways phone footage +90°', '90°', 'transform-patch', { rotateDeg: 90 }],
  ['Rotate 180° Upside-Down Fix', 'Flips inverted drone/rig camera 180°', '180°', 'transform-patch', { rotateDeg: 180 }],
  ['Rotate 270° Counter-Clockwise', 'Rotates sideways footage 90° CCW', '270°', 'transform-patch', { rotateDeg: 270 }],
  ['Rotate +90° Step', 'Cycles rotation clockwise in 90° increments', '+90°', 'transform-rotate-step', { step: 90 }],
  ['Toggle Mirror Horizontal', 'Flips video left-to-right (selfie mirror fix)', 'FLIP-H', 'transform-toggle', { field: 'flipHorizontal' }],
  ['Toggle Flip Vertical', 'Flips video top-to-bottom', 'FLIP-V', 'transform-toggle', { field: 'flipVertical' }],
  ['Clear Mirror & Flip Flags', 'Restores unflipped camera orientation', 'NORM', 'transform-patch', { flipHorizontal: false, flipVertical: false }],
  ['Auto-Reframe 16:9 → 9:16 Reels', 'Sets 9:16 cover crop + 1080×1920 vertical export', 'REELS', 'reframe-combo', { targetAspect: '9:16', fitMode: 'cover', width: 1080, height: 1920 }],
  ['Auto-Reframe 16:9 → 1:1 Square', 'Sets 1:1 cover crop + 1080×1080 square export', 'SQ', 'reframe-combo', { targetAspect: '1:1', fitMode: 'cover', width: 1080, height: 1080 }],
  ['Auto-Reframe 16:9 → 4:5 Feed', 'Sets 4:5 cover crop + 1080×1350 portrait export', '4:5', 'reframe-combo', { targetAspect: '4:5', fitMode: 'cover', width: 1080, height: 1350 }],
  ['Auto-Reframe → 21:9 CinemaScope', 'Sets 21:9 ultrawide crop + 2560×1080 cinema export', 'SCOPE', 'reframe-combo', { targetAspect: '21:9', fitMode: 'cover', width: 2560, height: 1080 }],
  ['Auto-Reframe → 4K 16:9 Master', 'Sets 16:9 cover crop + 3840×2160 UHD export', '4K', 'reframe-combo', { targetAspect: '16:9', fitMode: 'cover', width: 3840, height: 2160 }],
  ['Podcast Split-Cam Crop (118% Left)', 'Frames guest #1 cleanly in multi-cam shot', 'CAM-A', 'transform-patch', { zoomPct: 118, panX: -22, panY: -4 }],
  ['Reset All Camera & Transform Settings', 'Resets aspect, zoom, pan, rotation & flips', 'RESET', 'transform-reset', {}],
];

// ============================================================================
// 4. SPEED & TIME REMAPPING (50)
// ============================================================================
const SPEED_TIME_SPECS: FeatureTuple[] = [
  ['Speed 0.25x (Ultra Slow-Mo)', 'Quarter-speed 400% stretched cinematic motion', '0.25x', 'clip-patch', { speed: 0.25 }],
  ['Speed 0.33x (Dramatic Slow-Mo)', 'Third-speed ethereal slow motion', '0.33x', 'clip-patch', { speed: 0.33 }],
  ['Speed 0.40x (60p→24p Cinema)', 'Exact 60fps-to-24fps buttery optical slow-mo', '0.40x', 'clip-patch', { speed: 0.4 }],
  ['Speed 0.50x (Half-Speed Slow-Mo)', 'Classic 50% slow-motion B-roll cadence', '0.50x', 'clip-patch', { speed: 0.5 }],
  ['Speed 0.60x (Dreamy Drift)', '60% floating cinematic drift pace', '0.60x', 'clip-patch', { speed: 0.6 }],
  ['Speed 0.75x (Smooth Decel)', '75% relaxed rhythmic motion', '0.75x', 'clip-patch', { speed: 0.75 }],
  ['Speed 0.80x (30p→24p Match)', 'Exact 30fps-to-24fps conform slowdown', '0.80x', 'clip-patch', { speed: 0.8 }],
  ['Speed 0.90x (Subtle Weight)', 'Adds subtle 10% cinematic gravity to handheld shots', '0.90x', 'clip-patch', { speed: 0.9 }],
  ['Speed 1.00x (Real-Time Native)', 'Restores 100% original playback speed', '1.0x', 'clip-patch', { speed: 1.0 }],
  ['Speed 1.10x (Snappy Pace +10%)', 'Tightens talking-head energy by +10%', '1.10x', 'clip-patch', { speed: 1.1 }],
  ['Speed 1.25x (Energetic +25%)', 'Brisk vlog / tutorial momentum', '1.25x', 'clip-patch', { speed: 1.25 }],
  ['Speed 1.50x (Fast Montage)', '1.5x brisk music-video B-roll', '1.50x', 'clip-patch', { speed: 1.5 }],
  ['Speed 1.75x (Rapid Cut)', '1.75x high-energy transition build', '1.75x', 'clip-patch', { speed: 1.75 }],
  ['Speed 2.00x (Double-Time)', '2x fast-motion montage cadence', '2.0x', 'clip-patch', { speed: 2.0 }],
  ['Speed 2.50x (Hyper Walk)', '2.5x street hyperlapse motion', '2.5x', 'clip-patch', { speed: 2.5 }],
  ['Speed 3.00x (Triple-Time)', '3x timelapse studio setup montage', '3.0x', 'clip-patch', { speed: 3.0 }],
  ['Speed 4.00x (Hyperlapse 4x)', '4x smooth city/sky timelapse', '4.0x', 'clip-patch', { speed: 4.0 }],
  ['Speed 6.00x (Fast Clouds 6x)', '6x accelerated environmental timelapse', '6.0x', 'clip-patch', { speed: 6.0 }],
  ['Speed 8.00x (Max Hyperlapse 8x)', '8x ultra-fast build/travel timelapse', '8.0x', 'clip-patch', { speed: 8.0 }],
  ['Speed Nudge +0.10x', 'Increases active clip speed by +0.10x', '+0.1x', 'clip-speed-delta', { delta: 0.1 }],
  ['Speed Nudge -0.10x', 'Decreases active clip speed by -0.10x', '-0.1x', 'clip-speed-delta', { delta: -0.1 }],
  ['Toggle Reverse Playback', 'Plays active clip backwards end-to-start', 'REV', 'clip-toggle', { field: 'reversed' }],
  ['Enable Reverse Playback', 'Forces active clip into reverse motion', 'BACK', 'clip-patch', { reversed: true }],
  ['Disable Reverse Playback', 'Restores forward chronological motion', 'FWD', 'clip-patch', { reversed: false }],
  ['Batch Reverse All Timeline Clips', 'Reverses every clip across entire sequence', 'ALL-R', 'clip-all-patch', { reversed: true }],
  ['Batch Forward All Timeline Clips', 'Restores forward playback across entire sequence', 'ALL-F', 'clip-all-patch', { reversed: false }],
  ['Batch 0.5x Slow-Mo All Clips', 'Sets every timeline clip to 50% slow motion', 'ALL .5', 'clip-all-patch', { speed: 0.5 }],
  ['Batch 1.25x Snappy Edit All Clips', 'Speeds up full timeline by +25%', 'ALL 1.25', 'clip-all-patch', { speed: 1.25 }],
  ['Batch 2.0x Timelapse All Clips', 'Converts entire sequence into 2x timelapse', 'ALL 2x', 'clip-all-patch', { speed: 2.0 }],
  ['Batch Reset Speed to 1.0x (All)', 'Resets every clip back to real-time 1.0x', 'ALL 1x', 'clip-all-patch', { speed: 1.0 }],
  ['Speed Ramp: Fast-Slow-Fast Split', 'Splits clip into 3 segments (2x → 0.5x → 2x) ramp', 'RAMP', 'speed-ramp-3', { s1: 2.0, s2: 0.5, s3: 2.0 }],
  ['Speed Ramp: Slow-Fast-Slow Drop', 'Splits clip into 3 segments (0.5x → 2.5x → 0.5x)', 'DROP', 'speed-ramp-3', { s1: 0.5, s2: 2.5, s3: 0.5 }],
  ['Speed Ramp: Gradual Accel Build', 'Splits clip into 3 accelerating cuts (0.75x→1.25x→2x)', 'ACCEL', 'speed-ramp-3', { s1: 0.75, s2: 1.25, s3: 2.0 }],
  ['Speed Ramp: Dramatic Decel Brake', 'Splits clip into 3 decelerating cuts (2x→1x→0.4x)', 'BRAKE', 'speed-ramp-3', { s1: 2.0, s2: 1.0, s3: 0.4 }],
  ['Speed Ramp: Flash Punch Entry', 'Splits clip into 3x intro burst settling into 1.0x', 'PUNCH', 'speed-ramp-3', { s1: 3.0, s2: 1.0, s3: 1.0 }],
  ['Speed Ramp: Whip-Out Exit', 'Normal 1.0x body accelerating into 3.5x exit whip', 'WHIP', 'speed-ramp-3', { s1: 1.0, s2: 1.0, s3: 3.5 }],
  ['Reverse Slow-Mo Rewind (0.5x Rev)', 'Dreamy half-speed backwards motion', 'REV.5', 'clip-patch', { speed: 0.5, reversed: true }],
  ['Tape Rewind Fast Back (4.0x Rev)', 'Classic 4x VCR rewind transition effect', 'VCR', 'clip-patch', { speed: 4.0, reversed: true }],
  ['Conform Sequence FPS: 24 fps Cinema', 'Locks export framerate to true 24 fps film cadence', '24fps', 'export-patch', { fps: 24 }],
  ['Conform Sequence FPS: 25 fps PAL', 'Locks export framerate to 25 fps European broadcast', '25fps', 'export-patch', { fps: 25 }],
  ['Conform Sequence FPS: 30 fps Web', 'Locks export framerate to 30 fps universal web', '30fps', 'export-patch', { fps: 30 }],
  ['Conform Sequence FPS: 50 fps Broadcast', 'Locks export framerate to 50 fps PAL HFR sports', '50fps', 'export-patch', { fps: 50 }],
  ['Conform Sequence FPS: 60 fps Smooth', 'Locks export framerate to 60 fps fluid HFR', '60fps', 'export-patch', { fps: 60 }],
  ['Fit Active Clip to Exactly 5.0s', 'Auto-calculates clip speed to land precisely on 5.0s', 'FIT 5s', 'clip-fit-duration', { targetSec: 5 }],
  ['Fit Active Clip to Exactly 10.0s', 'Auto-calculates clip speed to land precisely on 10.0s', 'FIT 10s', 'clip-fit-duration', { targetSec: 10 }],
  ['Fit Active Clip to Exactly 15.0s', 'Auto-calculates clip speed to land precisely on 15.0s', 'FIT 15s', 'clip-fit-duration', { targetSec: 15 }],
  ['Fit Active Clip to Exactly 30.0s', 'Auto-calculates clip speed to land precisely on 30.0s', 'FIT 30s', 'clip-fit-duration', { targetSec: 30 }],
  ['Double Clip Duration (0.5x Half)', 'Halves current speed to stretch clip 2x longer', '2x LEN', 'clip-speed-scale', { factor: 0.5 }],
  ['Halve Clip Duration (2x Fast)', 'Doubles current speed to tighten clip 2x shorter', '1/2 LEN', 'clip-speed-scale', { factor: 2.0 }],
  ['Restore Original Speed & Forward', 'Resets active clip speed to 1.0x forward', 'RESET', 'clip-patch', { speed: 1.0, reversed: false }],
];

// ============================================================================
// 5. TRANSITIONS & OPTICAL VFX (50)
// ============================================================================
const TRANSITIONS_VFX_SPECS: FeatureTuple[] = [
  ['Transition: Hard Cut (0.0s)', 'Clean instantaneous editorial cut', 'CUT', 'clip-patch', { transitionInId: 'tr-none', transitionDurationSec: 0 }],
  ['Transition: Cross Dissolve (0.6s)', 'Smooth classic cinema dissolve', 'DISS', 'clip-patch', { transitionInId: 'tr-fade', transitionDurationSec: 0.6 }],
  ['Transition: Slow Dissolve (1.5s)', 'Dreamy extended 1.5s crossfade', 'SLOW', 'clip-patch', { transitionInId: 'tr-fade', transitionDurationSec: 1.5 }],
  ['Transition: Dip to Black (0.8s)', 'Theatrical chapter dip through black', 'BLK', 'clip-patch', { transitionInId: 'tr-fadeblack', transitionDurationSec: 0.8 }],
  ['Transition: Flash to White (0.4s)', 'Energetic music-video camera flash cut', 'WHT', 'clip-patch', { transitionInId: 'tr-fadewhite', transitionDurationSec: 0.4 }],
  ['Transition: Wipe Left (0.6s)', 'Directional wipe sweeping left', 'WIPE-L', 'clip-patch', { transitionInId: 'tr-wipeleft', transitionDurationSec: 0.6 }],
  ['Transition: Wipe Right (0.6s)', 'Directional wipe sweeping right', 'WIPE-R', 'clip-patch', { transitionInId: 'tr-wiperight', transitionDurationSec: 0.6 }],
  ['Transition: Slide Left (0.5s)', 'Snappy motion push slide left', 'SLIDE-L', 'clip-patch', { transitionInId: 'tr-slideleft', transitionDurationSec: 0.5 }],
  ['Transition: Slide Right (0.5s)', 'Snappy motion push slide right', 'SLIDE-R', 'clip-patch', { transitionInId: 'tr-slideright', transitionDurationSec: 0.5 }],
  ['Transition: Circle Iris Open (0.7s)', 'Classic cinema iris reveal', 'IRIS', 'clip-patch', { transitionInId: 'tr-circleopen', transitionDurationSec: 0.7 }],
  ['Transition: Pixelize Glitch (0.4s)', 'Retro digital pixel transition burst', 'PIX', 'clip-patch', { transitionInId: 'tr-pixelize', transitionDurationSec: 0.4 }],
  ['Transition: Zoom In Punch (0.5s)', 'Dynamic music-video zoom transition', 'ZOOM', 'clip-patch', { transitionInId: 'tr-zoomin', transitionDurationSec: 0.5 }],
  ['Batch Cross Dissolve (All Clips)', 'Applies 0.6s dissolve across entire timeline', 'ALL', 'clip-all-patch', { transitionInId: 'tr-fade', transitionDurationSec: 0.6 }],
  ['Batch Dip to Black (All Clips)', 'Applies 0.8s dip-to-black between all scenes', 'ALL', 'clip-all-patch', { transitionInId: 'tr-fadeblack', transitionDurationSec: 0.8 }],
  ['Batch Flash Cut White (All Clips)', 'Applies 0.35s music-video flash across cuts', 'ALL', 'clip-all-patch', { transitionInId: 'tr-fadewhite', transitionDurationSec: 0.35 }],
  ['Batch Hard Cuts Only (All Clips)', 'Removes all transitions for razor-sharp cuts', 'CUTS', 'clip-all-patch', { transitionInId: 'tr-none', transitionDurationSec: 0 }],
  ['Transition Duration: Snappy 0.25s', 'Sets active transition speed to 250ms', '0.25s', 'clip-patch', { transitionDurationSec: 0.25 }],
  ['Transition Duration: Standard 0.60s', 'Sets active transition speed to 600ms', '0.60s', 'clip-patch', { transitionDurationSec: 0.6 }],
  ['Transition Duration: Cinematic 1.25s', 'Sets active transition speed to 1.25s', '1.25s', 'clip-patch', { transitionDurationSec: 1.25 }],
  ['Transition Duration: Ambient 2.00s', 'Sets active transition speed to 2.0s', '2.00s', 'clip-patch', { transitionDurationSec: 2.0 }],
  ['Clip Fade-In: Quick 0.3s', 'Smooth 300ms visual fade from black', 'IN .3', 'clip-patch', { fadeInSec: 0.3 }],
  ['Clip Fade-In: Studio 1.0s', '1.0s theatrical opening fade from black', 'IN 1s', 'clip-patch', { fadeInSec: 1.0 }],
  ['Clip Fade-In: Slow 2.5s', '2.5s atmospheric intro reveal', 'IN 2.5', 'clip-patch', { fadeInSec: 2.5 }],
  ['Clip Fade-Out: Quick 0.3s', 'Smooth 300ms visual fade to black', 'OUT .3', 'clip-patch', { fadeOutSec: 0.3 }],
  ['Clip Fade-Out: Studio 1.2s', '1.2s commercial ending fade to black', 'OUT 1.2', 'clip-patch', { fadeOutSec: 1.2 }],
  ['Clip Fade-Out: Cinema 3.0s', '3.0s feature-film closing fade', 'OUT 3s', 'clip-patch', { fadeOutSec: 3.0 }],
  ['Batch Smooth Fades (0.5s In/Out)', 'Adds symmetrical 0.5s fade in & out to all clips', 'FADES', 'clip-all-patch', { fadeInSec: 0.5, fadeOutSec: 0.5 }],
  ['Clear All Clip Visual Fades', 'Zeros fade-in and fade-out across timeline', 'CLEAR', 'clip-all-patch', { fadeInSec: 0, fadeOutSec: 0 }],
  ['VFX: Cinema 2.39 Letterbox Bars', 'Overlays crisp theatrical black letterbox mattes', 'BARS', 'clip-patch', { vfxId: 'vfx-letterbox' }],
  ['VFX: Retro CRT Scanlines', 'Overlays analog broadcast scanline grid', 'CRT', 'clip-patch', { vfxId: 'vfx-scanlines' }],
  ['VFX: Analog 35mm Film Grain', 'Adds organic motion-picture grain overlay', 'GRAIN', 'clip-patch', { vfxId: 'vfx-film-grain' }],
  ['VFX: VHS Glitch Tracking', 'Applies retro analog VHS tape distortion', 'VHS', 'clip-patch', { vfxId: 'vfx-vhs-glitch' }],
  ['VFX: Dreamy Halation Glow', 'Soft highlight bloom & ethereal haze', 'BLOOM', 'clip-patch', { vfxId: 'vfx-dream-glow' }],
  ['VFX: Heavy Dark Vignette', 'Intense lens edge spotlight focus', 'VIG', 'clip-patch', { vfxId: 'vfx-vignette-heavy' }],
  ['VFX: Chromatic Prism Edge', 'Subtle optical RGB edge refraction', 'PRISM', 'clip-patch', { vfxId: 'vfx-chromatic' }],
  ['VFX: REC Camcorder Viewfinder', 'Overlays live REC camera frame HUD', 'REC', 'clip-patch', { vfxId: 'vfx-rec-overlay' }],
  ['VFX: Clear Active Clip VFX', 'Removes active VFX overlay cleanly', 'NONE', 'clip-patch', { vfxId: 'vfx-none' }],
  ['Batch Letterbox All Timeline Clips', 'Applies cinema letterbox bars to entire edit', 'ALL', 'clip-all-patch', { vfxId: 'vfx-letterbox' }],
  ['Batch Film Grain All Clips', 'Applies cohesive 35mm grain across sequence', 'ALL', 'clip-all-patch', { vfxId: 'vfx-film-grain' }],
  ['Batch Clear All VFX Overlays', 'Strips VFX overlays from every clip', 'CLEAR', 'clip-all-patch', { vfxId: 'vfx-none' }],
  ['Sharpen: Micro Detail (0.20)', 'Gentle lens crispness enhancement', '0.20', 'grade-patch', { sharpen: 0.2 }],
  ['Sharpen: 4K Broadcast Crisp (0.45)', 'High-definition edge acutance boost', '0.45', 'grade-patch', { sharpen: 0.45 }],
  ['Sharpen: Extreme Clarity (0.80)', 'Maximum sharpness for soft/upscaled clips', '0.80', 'grade-patch', { sharpen: 0.8 }],
  ['Sharpen: Off (0.00)', 'Disables sharpening filter', 'OFF', 'grade-patch', { sharpen: 0 }],
  ['Blur: Soft Skin Diffusion (0.6px)', 'Subtle Pro-Mist optical lens softness', '0.6px', 'grade-patch', { blurPx: 0.6 }],
  ['Blur: Dreamy Bokeh Wash (2.0px)', 'Soft defocused background plate for lyrics/titles', '2.0px', 'grade-patch', { blurPx: 2.0 }],
  ['Blur: Heavy Frosted Glass (5.5px)', 'Deep frosted blur for title card backdrops', '5.5px', 'grade-patch', { blurPx: 5.5 }],
  ['Blur: Privacy Censorship (10px)', 'Maximum heavy gaussian defocus', '10px', 'grade-patch', { blurPx: 10 }],
  ['Blur: Razor Sharp Clear (0px)', 'Removes blur completely', '0px', 'grade-patch', { blurPx: 0 }],
  ['Cinema Polish Combo (Letterbox + Grain)', 'Combines 2.39 bars, subtle vignette & 0.25 sharpen', 'COMBO', 'vfx-cinema-combo', {}],
];

// ============================================================================
// 6. TITLES, SLATES & GUIDES (50)
// ============================================================================
const TITLES_GRAPHICS_SPECS: FeatureTuple[] = [
  ['Enable Title Graphics Layer', 'Turns on live monitor & render title overlay', 'ON', 'title-patch', { enabled: true }],
  ['Disable Title Graphics Layer', 'Hides title graphics cleanly for clean-feed export', 'OFF', 'title-patch', { enabled: false }],
  ['Position: Lower-Third Broadcast', 'Anchors title card in lower-third safe zone', 'LOW-3', 'title-patch', { enabled: true, position: 'lower-third' }],
  ['Position: Center Cinema Hero', 'Centers main title dramatically on screen', 'CTR', 'title-patch', { enabled: true, position: 'center' }],
  ['Position: Top Header Bar', 'Places sleek banner headline along top safe margin', 'TOP', 'title-patch', { enabled: true, position: 'top' }],
  ['Position: Bottom-Right Watermark', 'Anchors compact studio bug in bottom-right corner', 'BR', 'title-patch', { enabled: true, position: 'bottom-right' }],
  ['Enable SMPTE Timecode Burn-In', 'Renders live HH:MM:SS:FF review timecode on frame', 'TC ON', 'title-patch', { showTimecodeBurnIn: true }],
  ['Disable SMPTE Timecode Burn-In', 'Hides timecode overlay for clean master render', 'TC OFF', 'title-patch', { showTimecodeBurnIn: false }],
  ['Show Action/Title Safe Guides', 'Displays 90% Action & 80% Title broadcast guides', 'SAFE', 'title-patch', { showSafeGuides: true }],
  ['Hide Action/Title Safe Guides', 'Turns off broadcast safe overlay lines', 'CLEAN', 'title-patch', { showSafeGuides: false }],
  ['Accent: Adobe Spectrum Blue (#31a8ff)', 'Sets title accent bar to studio cyan-blue', 'BLUE', 'title-patch', { accentColor: '#31a8ff' }],
  ['Accent: Broadcast Emerald (#10b981)', 'Sets title accent bar to crisp studio green', 'GREEN', 'title-patch', { accentColor: '#10b981' }],
  ['Accent: Cinema Amber Gold (#f59e0b)', 'Sets title accent bar to warm gold', 'GOLD', 'title-patch', { accentColor: '#f59e0b' }],
  ['Accent: Neon Crimson Red (#ef4444)', 'Sets title accent bar to live broadcast red', 'RED', 'title-patch', { accentColor: '#ef4444' }],
  ['Accent: Ultraviolet Synth (#a855f7)', 'Sets title accent bar to electric violet', 'PURP', 'title-patch', { accentColor: '#a855f7' }],
  ['Accent: Hot Magenta Pop (#ec4899)', 'Sets title accent bar to music-video pink', 'PINK', 'title-patch', { accentColor: '#ec4899' }],
  ['Accent: Pure White Minimal (#ffffff)', 'Sets title accent bar to clean gallery white', 'WHITE', 'title-patch', { accentColor: '#ffffff' }],
  ['Accent: Cyber Mint (#2dd4bf)', 'Sets title accent bar to bright teal-mint', 'MINT', 'title-patch', { accentColor: '#2dd4bf' }],
  ['Accent: Sunset Coral (#fb7185)', 'Sets title accent bar to warm coral rose', 'CORAL', 'title-patch', { accentColor: '#fb7185' }],
  ['Accent: Electric Lime (#84cc16)', 'Sets title accent bar to high-vis neon lime', 'LIME', 'title-patch', { accentColor: '#84cc16' }],
  ['Slate: Official Music Video Intro', 'Sets centered Official Music Video title slate', 'MV', 'title-patch', { enabled: true, position: 'center', headline: 'OFFICIAL MUSIC VIDEO', subtitle: 'DIRECTED IN VEXORA STUDIO', accentColor: '#31a8ff' }],
  ['Slate: 4K Remastered Edition', 'Applies 4K Remastered archival badge slate', '4K', 'title-patch', { enabled: true, position: 'lower-third', headline: '4K UHD REMASTER', subtitle: '24-BIT STUDIO AUDIO MASTER', accentColor: '#f59e0b' }],
  ['Slate: Client Rough Cut Review', 'Enables timecode + Rough Cut review stamp', 'REV', 'title-patch', { enabled: true, position: 'top', headline: 'ROUGH CUT — FOR REVIEW ONLY', subtitle: 'DO NOT DISTRIBUTE', showTimecodeBurnIn: true, accentColor: '#ef4444' }],
  ['Slate: Chapter 01 Opening Card', 'Creates clean centered Chapter 01 divider card', 'CH 1', 'title-patch', { enabled: true, position: 'center', headline: 'CHAPTER 01', subtitle: 'THE OPENING SEQUENCE', accentColor: '#ffffff' }],
  ['Slate: Chapter 02 Act Two Card', 'Creates centered Act II story divider card', 'CH 2', 'title-patch', { enabled: true, position: 'center', headline: 'ACT II', subtitle: 'RISING TENSION', accentColor: '#31a8ff' }],
  ['Slate: Finale & End Credits Card', 'Creates clean centered closing credits slate', 'END', 'title-patch', { enabled: true, position: 'center', headline: 'FINALE', subtitle: 'PRODUCED BY TRGVC · VEXORA STUDIO', accentColor: '#a855f7' }],
  ['Slate: Live Session Performance', 'Lower-third card for live studio performances', 'LIVE', 'title-patch', { enabled: true, position: 'lower-third', headline: 'LIVE STUDIO SESSION', subtitle: 'RECORDED IN 4K · STEREO MASTER', accentColor: '#10b981' }],
  ['Slate: Behind The Scenes (BTS)', 'Top-bar documentary BTS label', 'BTS', 'title-patch', { enabled: true, position: 'top', headline: 'BEHIND THE SCENES', subtitle: 'EXCLUSIVE STUDIO FOOTAGE', accentColor: '#f59e0b' }],
  ['Slate: Director Cut Identification', 'Lower-third Director Cut credit card', 'DIR', 'title-patch', { enabled: true, position: 'lower-third', headline: "DIRECTOR'S CUT", subtitle: 'EXTENDED EDITION', accentColor: '#ffffff' }],
  ['Slate: Breaking News Broadcast Bug', 'Live red-accent broadcast lower-third', 'NEWS', 'title-patch', { enabled: true, position: 'lower-third', headline: 'LIVE BROADCAST FEED', subtitle: 'STUDIO CONTROL ROOM A', accentColor: '#ef4444' }],
  ['Slate: Podcast Guest Lower-Third', 'Clean interview guest identification plate', 'GUEST', 'title-patch', { enabled: true, position: 'lower-third', headline: 'FEATURED GUEST', subtitle: 'PRODUCER & COMPOSER', accentColor: '#31a8ff' }],
  ['Slate: YouTube Subscribe Callout', 'Bottom-right creator watermark callout', 'SUB', 'title-patch', { enabled: true, position: 'bottom-right', headline: 'SUBSCRIBE FOR MORE', subtitle: 'NEW RELEASES WEEKLY', accentColor: '#ef4444' }],
  ['Slate: Album Teaser Out Now', 'Centered release announcement card', 'OUT', 'title-patch', { enabled: true, position: 'center', headline: 'NEW ALBUM OUT NOW', subtitle: 'STREAMING EVERYWHERE', accentColor: '#ec4899' }],
  ['Slate: Tour Dates Announcement', 'Centered concert tour promo card', 'TOUR', 'title-patch', { enabled: true, position: 'center', headline: 'WORLD TOUR 2026', subtitle: 'TICKETS AVAILABLE NOW', accentColor: '#f59e0b' }],
  ['Slate: Tutorial Step Counter', 'Top bar instructional step banner', 'STEP', 'title-patch', { enabled: true, position: 'top', headline: 'STEP 01 · SETUP', subtitle: 'PRO WORKFLOW GUIDE', accentColor: '#2dd4bf' }],
  ['Slate: Product Launch Reveal', 'Minimalist white center product reveal title', 'LAUNCH', 'title-patch', { enabled: true, position: 'center', headline: 'INTRODUCING NEXT-GEN', subtitle: 'ENGINEERED FOR CREATORS', accentColor: '#ffffff' }],
  ['Slate: Cinematic Trailer Coming Soon', 'High-drama centered trailer card', 'SOON', 'title-patch', { enabled: true, position: 'center', headline: 'COMING SOON', subtitle: 'EXPERIENCE IN 4K HDR', accentColor: '#f59e0b' }],
  ['Slate: Lyric Video Visualizer Tag', 'Bottom-right synced lyric badge', 'LYRIC', 'title-patch', { enabled: true, position: 'bottom-right', headline: 'OFFICIAL LYRIC VIDEO', subtitle: 'SYNCED AUDIO VISUALIZER', accentColor: '#a855f7' }],
  ['Slate: DJ Mix Track ID Card', 'Lower-third track identification overlay', 'ID', 'title-patch', { enabled: true, position: 'lower-third', headline: 'NOW PLAYING', subtitle: '124 BPM · CLUB MASTER', accentColor: '#2dd4bf' }],
  ['Slate: Social Vertical Hook Banner', 'Top-anchored bold hook banner for 9:16 Reels', 'HOOK', 'title-patch', { enabled: true, position: 'top', headline: 'WAIT FOR THE DROP', subtitle: 'SOUND ON 🔊', accentColor: '#ec4899' }],
  ['Sync Headline from Active Clip Name', 'Populates title headline automatically from selected clip', 'AUTO', 'title-from-clip', {}],
  ['Uppercase Title Typography', 'Converts headline & subtitle to bold uppercase', 'AA', 'title-case', { mode: 'upper' }],
  ['Title Case Typography', 'Formats headline & subtitle in clean Title Case', 'Aa', 'title-case', { mode: 'title' }],
  ['Swap Headline & Subtitle', 'Exchanges primary headline and secondary subtitle lines', 'SWAP', 'title-swap', {}],
  ['Clear Subtitle Line Only', 'Removes secondary subtitle for single-line minimal title', '1-LINE', 'title-patch', { subtitle: '' }],
  ['Broadcast QC Overlay Pack', 'Turns on Safe Guides + Timecode Burn-In together', 'QC', 'title-patch', { showSafeGuides: true, showTimecodeBurnIn: true }],
  ['Clean Master Feed (Zero Overlays)', 'Disables titles, timecode & safe guides for clean export', 'CLEAN', 'title-patch', { enabled: false, showSafeGuides: false, showTimecodeBurnIn: false }],
  ['Watermark Corner Studio Lock', 'Compact VEXORA Studio watermark in bottom-right', 'BUG', 'title-patch', { enabled: true, position: 'bottom-right', headline: 'VEXORA STUDIO', subtitle: 'BY TRGVC', accentColor: '#31a8ff' }],
  ['Color-Match Accent to Cinema Grade', 'Matches title accent bar to current color palette', 'MATCH', 'title-match-grade', {}],
  ['Reset All Title & Guide Settings', 'Restores title overlay controls to clean defaults', 'RESET', 'title-reset', {}],
];

// ============================================================================
// 7. AUDIO-FOR-VIDEO MIXING (50)
// ============================================================================
const AUDIO_VIDEO_SPECS: FeatureTuple[] = [
  ['Clip Audio: Mute Active Clip', 'Silences audio track on selected video clip', 'MUTE', 'clip-patch', { muted: true }],
  ['Clip Audio: Unmute Active Clip', 'Restores audio track on selected video clip', 'ON', 'clip-patch', { muted: false }],
  ['Batch Mute All Video Clips', 'Silences camera audio across entire timeline (B-roll mode)', 'ALL-M', 'clip-all-patch', { muted: true }],
  ['Batch Unmute All Video Clips', 'Enables camera audio across all timeline clips', 'ALL-U', 'clip-all-patch', { muted: false }],
  ['Solo Active Clip Audio', 'Mutes every other clip except the selected clip', 'SOLO', 'clip-solo-audio', {}],
  ['Volume: 25% Subtle Ambient Bed', 'Drops clip audio to 25% background level', '25%', 'clip-patch', { volumePct: 25, muted: false }],
  ['Volume: 40% Dialogue Ducking', 'Ducks music/background clip under voiceover', 'DUCK', 'clip-patch', { volumePct: 40, muted: false }],
  ['Volume: 65% Balanced Background', 'Moderate 65% mix level for B-roll ambience', '65%', 'clip-patch', { volumePct: 65, muted: false }],
  ['Volume: 85% Safe Headroom', 'Leaves slight headroom before master mix', '85%', 'clip-patch', { volumePct: 85, muted: false }],
  ['Volume: 100% Unity Nominal', 'Standard 0 dB untouched audio level', '100%', 'clip-patch', { volumePct: 100, muted: false }],
  ['Volume: 120% Presence Boost', 'Lifts quiet interview mic +20%', '120%', 'clip-patch', { volumePct: 120, muted: false }],
  ['Volume: 145% Quiet Camera Recovery', 'Boosts distant camera mic +45%', '145%', 'clip-patch', { volumePct: 145, muted: false }],
  ['Volume: 175% Field Rescue Boost', 'Strong +75% gain recovery for soft clips', '175%', 'clip-patch', { volumePct: 175, muted: false }],
  ['Volume: 200% Maximum Gain (+6 dB)', 'Applies maximum 200% clip audio amplification', '200%', 'clip-patch', { volumePct: 200, muted: false }],
  ['Volume Nudge +10%', 'Raises active clip volume by +10%', '+10%', 'clip-vol-delta', { delta: 10 }],
  ['Volume Nudge -10%', 'Lowers active clip volume by -10%', '-10%', 'clip-vol-delta', { delta: -10 }],
  ['Batch Level All Clips to 100%', 'Normalizes all clip volume faders to unity 100%', 'ALL', 'clip-all-patch', { volumePct: 100, muted: false }],
  ['Batch Duck All Clips to 35%', 'Ducks all camera tracks to 35% for narration', 'DUCK', 'clip-all-patch', { volumePct: 35, muted: false }],
  ['Batch Boost Quiet Clips (+25%)', 'Raises every clip volume by +25% safely capped', '+25%', 'clip-all-vol-delta', { delta: 25 }],
  ['Batch Trim Loud Clips (-20%)', 'Reduces every clip volume by -20% for headroom', '-20%', 'clip-all-vol-delta', { delta: -20 }],
  ['Swap Audio with VEXORA Studio Track', 'Replaces video audio with active studio music master', 'SWAP', 'export-patch', { replaceWithStudioAudio: true }],
  ['Use Native Video Clip Audio', 'Keeps original camera/video audio tracks in render', 'ORIG', 'export-patch', { replaceWithStudioAudio: false }],
  ['Master Audio Fade-In: 0.2s Anti-Click', 'Tiny 200ms de-click ramp at sequence start', '0.2s', 'export-patch', { audioFadeInSec: 0.2 }],
  ['Master Audio Fade-In: 0.5s Snappy', 'Clean 0.5s audio ramp at video opening', '0.5s', 'export-patch', { audioFadeInSec: 0.5 }],
  ['Master Audio Fade-In: 1.5s Smooth', '1.5s cinematic music intro swell', '1.5s', 'export-patch', { audioFadeInSec: 1.5 }],
  ['Master Audio Fade-In: 3.0s Ambient', '3.0s atmospheric audio rise', '3.0s', 'export-patch', { audioFadeInSec: 3.0 }],
  ['Master Audio Fade-In: 5.0s Film Score', '5.0s long opening feature fade-in', '5.0s', 'export-patch', { audioFadeInSec: 5.0 }],
  ['Master Audio Fade-In: Off (0s)', 'Starts sequence audio immediately at full punch', '0s', 'export-patch', { audioFadeInSec: 0 }],
  ['Master Audio Fade-Out: 0.3s Anti-Pop', 'Prevents abrupt end-of-video click', '0.3s', 'export-patch', { audioFadeOutSec: 0.3 }],
  ['Master Audio Fade-Out: 1.0s Tight', '1.0s social reel closing audio fade', '1.0s', 'export-patch', { audioFadeOutSec: 1.0 }],
  ['Master Audio Fade-Out: 2.0s Commercial', '2.0s standard commercial outro fade', '2.0s', 'export-patch', { audioFadeOutSec: 2.0 }],
  ['Master Audio Fade-Out: 4.0s Music Video', '4.0s graceful song outro fade', '4.0s', 'export-patch', { audioFadeOutSec: 4.0 }],
  ['Master Audio Fade-Out: 6.0s End Credits', '6.0s cinematic credits tail fade', '6.0s', 'export-patch', { audioFadeOutSec: 6.0 }],
  ['Master Audio Fade-Out: Off (0s)', 'Hard stop at exact final video frame', '0s', 'export-patch', { audioFadeOutSec: 0 }],
  ['Music Video Audio Master Combo', 'Studio Track swap + 0.5s in + 2.5s out + mute raw clips', 'MV-AUD', 'audio-mv-combo', {}],
  ['Documentary Interview Audio Combo', 'Native camera audio + 115% boost + 0.4s fades', 'DOC-AUD', 'audio-doc-combo', {}],
  ['Silent B-Roll / GIF Prep Combo', 'Mutes all clips & disables studio audio swap', 'SILENT', 'audio-silent-combo', {}],
  ['Podcast Video Master Combo', 'Native audio + 110% clarity + 0.3s clean fades', 'POD-AUD', 'audio-pod-combo', {}],
  ['Sync Audio Fade with Visual Fade-In', 'Matches master audio fade-in to selected clip fade-in', 'SYNC-I', 'audio-sync-fade', { side: 'in' }],
  ['Sync Audio Fade with Visual Fade-Out', 'Matches master audio fade-out to selected clip fade-out', 'SYNC-O', 'audio-sync-fade', { side: 'out' }],
  ['Match All Clips to Active Volume', 'Clones selected clip volume & mute state across timeline', 'MATCH', 'clip-clone-audio', {}],
  ['Alternating A/B Audio Duck Pattern', 'Sets odd clips 100% and even B-roll clips 35%', 'ALT', 'clip-alt-duck', {}],
  ['Mute All Reversed Clips', 'Silences backwards clips to avoid garbled reverse audio', 'M-REV', 'clip-mute-reversed', {}],
  ['Mute All Timelapse (>2x) Clips', 'Silences chipmunk audio on hyperlapse clips', 'M-FAST', 'clip-mute-fast', {}],
  ['Mute All Slow-Mo (<0.6x) Clips', 'Silences distorted stretched audio on slow-mo shots', 'M-SLOW', 'clip-mute-slow', {}],
  ['Smart Auto-Mute Speed FX Clips', 'Mutes reversed, >2x fast, and <0.6x slow clips automatically', 'SMART', 'clip-mute-fx', {}],
  ['Fade-In/Out 1.0s Balanced Pair', 'Sets symmetrical 1.0s audio fade-in and fade-out', '1s/1s', 'export-patch', { audioFadeInSec: 1.0, audioFadeOutSec: 1.0 }],
  ['Fade-In/Out 2.0s Cinema Pair', 'Sets symmetrical 2.0s audio fade-in and fade-out', '2s/2s', 'export-patch', { audioFadeInSec: 2.0, audioFadeOutSec: 2.0 }],
  ['Unmute First Clip Only (Lead Audio)', 'Keeps opener audio active and mutes subsequent B-roll', 'LEAD', 'clip-lead-audio', {}],
  ['Reset All Video Audio Mixing', 'Restores 100% unmuted clips & 0s master fades', 'RESET', 'audio-mix-reset', {}],
];

// ============================================================================
// 8. CODECS, FORMATS & BITRATES (50)
// ============================================================================
const ENCODING_CODEC_SPECS: FeatureTuple[] = [
  ['Format: MP4 H.264 Universal', 'Maximum compatibility across all devices', 'H.264', 'export-patch', { formatId: 'mp4-h264', bitrateMbps: 18 }],
  ['Format: MP4 H.265 HEVC 4K', 'High-efficiency 4K cinema compression', 'HEVC', 'export-patch', { formatId: 'mp4-hevc', bitrateMbps: 24 }],
  ['Format: WebM VP9 + Opus', 'Open royalty-free web cinema stream', 'VP9', 'export-patch', { formatId: 'webm-vp9', bitrateMbps: 14 }],
  ['Format: MOV QuickTime Master', 'QuickTime MOV + 24-bit uncompressed PCM', 'MOV', 'export-patch', { formatId: 'mov-studio', bitrateMbps: 35 }],
  ['Format: MOV Apple ProRes 422', '10-bit 4:2:2 intra-frame NLE mezzanine master', 'PRO422', 'export-patch', { formatId: 'mov-prores', bitrateMbps: 110 }],
  ['Format: MKV HEVC + FLAC Lossless', 'Archival Matroska with lossless FLAC audio', 'MKV-5', 'export-patch', { formatId: 'mkv-hevc', bitrateMbps: 26 }],
  ['Format: MKV H.264 Studio', 'Resilient Matroska container for OBS/VLC', 'MKV-4', 'export-patch', { formatId: 'mkv-h264', bitrateMbps: 20 }],
  ['Format: AVI Broadcast MJPEG', 'Frame-accurate legacy Windows MJPEG AVI', 'AVI', 'export-patch', { formatId: 'avi-mjpeg', bitrateMbps: 42 }],
  ['Format: MPEG-TS Broadcast Stream', 'Transport stream for HLS & live decks', 'TS', 'export-patch', { formatId: 'ts-mpeg', bitrateMbps: 16 }],
  ['Format: High-Color GIF Loop', '2-pass adaptive 256-color dithered GIF', 'GIF', 'export-patch', { formatId: 'gif-hq', bitrateMbps: 8, fps: 24 }],
  ['Format: Animated WebP Loop', '24-bit animated WebP (~60% smaller than GIF)', 'WEBP', 'export-patch', { formatId: 'webp-anim', bitrateMbps: 5, fps: 24 }],
  ['Format: MP4 Ultra-Compact Share', 'Lightweight MP4 for instant chat/email', 'SMALL', 'export-patch', { formatId: 'mp4-av1', bitrateMbps: 5 }],
  ['Res: 4K UHD (3840×2160)', 'Full 4K 16:9 mastering resolution', '4K', 'export-patch', { width: 3840, height: 2160 }],
  ['Res: 4K DCI Cinema (4096×2160)', 'True theatrical 1.90:1 DCI 4K canvas', 'DCI4K', 'export-patch', { width: 4096, height: 2160 }],
  ['Res: 2.5K QHD (2560×1440)', 'YouTube VP9 sweet-spot 1440p resolution', '1440p', 'export-patch', { width: 2560, height: 1440 }],
  ['Res: Full HD (1920×1080)', 'Standard 1080p production resolution', '1080p', 'export-patch', { width: 1920, height: 1080 }],
  ['Res: HD Web (1280×720)', 'Fast-encoding 720p web streaming resolution', '720p', 'export-patch', { width: 1280, height: 720 }],
  ['Res: SD Compact (854×480)', 'Ultra-fast 480p mobile draft resolution', '480p', 'export-patch', { width: 854, height: 480 }],
  ['Res: Vertical 4K Shorts (2160×3840)', 'Ultra-crisp 9:16 4K vertical reel output', '4K 9:16', 'export-patch', { width: 2160, height: 3840 }],
  ['Res: Vertical 1080p Reels (1080×1920)', 'Standard TikTok/Reels/Shorts 9:16 output', '9:16', 'export-patch', { width: 1080, height: 1920 }],
  ['Res: Square HD (1080×1080)', '1:1 Instagram & album visual output', '1:1', 'export-patch', { width: 1080, height: 1080 }],
  ['Res: Square 2K (2048×2048)', 'High-detail 2K square release visual', '2K 1:1', 'export-patch', { width: 2048, height: 2048 }],
  ['Res: Portrait 4:5 (1080×1350)', 'Optimal 4:5 social feed vertical height', '4:5', 'export-patch', { width: 1080, height: 1350 }],
  ['Res: CinemaScope 21:9 (2560×1080)', 'Anamorphic ultrawide 2.39:1 render', '21:9', 'export-patch', { width: 2560, height: 1080 }],
  ['Res: 4K CinemaScope (3840×1600)', '4K theatrical ultrawide music video master', '4K 21:9', 'export-patch', { width: 3840, height: 1600 }],
  ['Bitrate: 4 Mbps (Tiny Email/Chat)', 'Ultra-compact streaming bitrate', '4M', 'export-patch', { bitrateMbps: 4 }],
  ['Bitrate: 8 Mbps (Web Standard)', 'Efficient social & web embed bitrate', '8M', 'export-patch', { bitrateMbps: 8 }],
  ['Bitrate: 12 Mbps (YouTube 1080p30)', 'Matches YouTube 1080p SDR target', '12M', 'export-patch', { bitrateMbps: 12 }],
  ['Bitrate: 18 Mbps (Studio 1080p60)', 'Crisp high-motion 1080p60 bitrate', '18M', 'export-patch', { bitrateMbps: 18 }],
  ['Bitrate: 28 Mbps (2K / 1440p Crisp)', 'Rich 1440p detail preservation', '28M', 'export-patch', { bitrateMbps: 28 }],
  ['Bitrate: 45 Mbps (YouTube 4K30)', 'Matches YouTube 4K SDR mastering spec', '45M', 'export-patch', { bitrateMbps: 45 }],
  ['Bitrate: 65 Mbps (YouTube 4K60)', 'High-motion 4K60 streaming master', '65M', 'export-patch', { bitrateMbps: 65 }],
  ['Bitrate: 100 Mbps (Archival Vault)', 'Near-lossless mastering archive bitrate', '100M', 'export-patch', { bitrateMbps: 100 }],
  ['Bitrate: 150 Mbps (Mezzanine Master)', 'Studio broadcast mezzanine delivery', '150M', 'export-patch', { bitrateMbps: 150 }],
  ['Preset: YouTube 4K60 HEVC Master', '3840×2160 · 60fps · HEVC · 55 Mbps', 'YT4K60', 'export-patch', { formatId: 'mp4-hevc', width: 3840, height: 2160, fps: 60, bitrateMbps: 55 }],
  ['Preset: YouTube 1080p60 H.264', '1920×1080 · 60fps · H.264 · 18 Mbps', 'YT1080', 'export-patch', { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 60, bitrateMbps: 18 }],
  ['Preset: TikTok 1080×1920 60fps', 'Vertical 9:16 H.264 tuned for TikTok', 'TIKTOK', 'export-patch', { formatId: 'mp4-h264', width: 1080, height: 1920, fps: 60, bitrateMbps: 16 }],
  ['Preset: Instagram Reels 1080×1920', 'Vertical 9:16 30fps H.264 crisp mobile', 'REELS', 'export-patch', { formatId: 'mp4-h264', width: 1080, height: 1920, fps: 30, bitrateMbps: 12 }],
  ['Preset: Instagram Feed 4:5 Crisp', '1080×1350 · 30fps · H.264 · 10 Mbps', 'IG4:5', 'export-patch', { formatId: 'mp4-h264', width: 1080, height: 1350, fps: 30, bitrateMbps: 10 }],
  ['Preset: Spotify Canvas 9:16 Silent', '1080×1920 · 24fps · H.264 · 8 Mbps loop', 'CANVAS', 'export-patch', { formatId: 'mp4-h264', width: 1080, height: 1920, fps: 24, bitrateMbps: 8 }],
  ['Preset: Twitter / X Fast 1080p', '1920×1080 · 30fps · H.264 · 10 Mbps', 'X-1080', 'export-patch', { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 30, bitrateMbps: 10 }],
  ['Preset: Discord Under-10MB Share', '1280×720 · 24fps · Compact MP4 · 4 Mbps', 'DISC', 'export-patch', { formatId: 'mp4-av1', width: 1280, height: 720, fps: 24, bitrateMbps: 4 }],
  ['Preset: Premiere / Resolve ProRes 4K', '3840×2160 · 24fps · ProRes 422 · 140 Mbps', 'NLE4K', 'export-patch', { formatId: 'mov-prores', width: 3840, height: 2160, fps: 24, bitrateMbps: 140 }],
  ['Preset: Broadcast TV 1080p25 EBU', '1920×1080 · 25fps · MPEG-TS · 20 Mbps', 'EBU', 'export-patch', { formatId: 'ts-mpeg', width: 1920, height: 1080, fps: 25, bitrateMbps: 20 }],
  ['Preset: Blu-ray Archival MKV 4K', '3840×2160 · 24fps · MKV HEVC+FLAC · 48 Mbps', 'ARCH', 'export-patch', { formatId: 'mkv-hevc', width: 3840, height: 2160, fps: 24, bitrateMbps: 48 }],
  ['Preset: Web Hero Banner VP9', '1920×1080 · 30fps · WebM VP9 · 8 Mbps', 'HERO', 'export-patch', { formatId: 'webm-vp9', width: 1920, height: 1080, fps: 30, bitrateMbps: 8 }],
  ['Preset: Sticker Loop GIF 480p', '640×640 · 24fps · 2-Pass GIF', 'GIF-SM', 'export-patch', { formatId: 'gif-hq', width: 640, height: 640, fps: 24, bitrateMbps: 5 }],
  ['Preset: Crisp Animated WebP 720p', '1280×720 · 24fps · WebP Loop', 'WEBP720', 'export-patch', { formatId: 'webp-anim', width: 1280, height: 720, fps: 24, bitrateMbps: 5 }],
  ['Preset: Apple TV 4K HDR Ready', '3840×2160 · 24fps · MP4 HEVC hvc1 · 40 Mbps', 'ATV4K', 'export-patch', { formatId: 'mp4-hevc', width: 3840, height: 2160, fps: 24, bitrateMbps: 40 }],
  ['Reset Export Codec to 1080p H.264', 'Restores balanced universal studio defaults', 'RESET', 'export-reset', {}],
];

// ============================================================================
// 9. LIVE PREVIEW ENGINE OPTIMIZATIONS (50)
// ============================================================================
const PLAYBACK_PREVIEW_OPT_SPECS: FeatureTuple[] = [
  ['Preview Proxy: Full 100% Native', 'Renders Program Monitor at crisp 100% native scale', '100%', 'perf-patch', { previewScale: 1 }],
  ['Preview Proxy: Half 50% (4x Faster)', 'Cuts monitor pixel fill-rate by 75% for silky editing', '1/2x', 'perf-patch', { previewScale: 0.5 }],
  ['Preview Proxy: Quarter 25% (16x Faster)', 'Ultra-light proxy resolution for 4K multi-clip scrubbing', '1/4x', 'perf-patch', { previewScale: 0.25 }],
  ['Monitor FPS Cap: 60 fps Butter', 'Full 60fps real-time compositor playback', '60fps', 'perf-patch', { previewFpsCap: 60 }],
  ['Monitor FPS Cap: 30 fps Balanced', 'Halves React/Canvas draw rate vs 60Hz monitors', '30fps', 'perf-patch', { previewFpsCap: 30 }],
  ['Monitor FPS Cap: 24 fps Film Cadence', 'Matches true cinema 24fps preview pacing', '24fps', 'perf-patch', { previewFpsCap: 24 }],
  ['Monitor FPS Cap: 15 fps Eco Battery', 'Drastically cuts laptop GPU & battery draw while cutting', '15fps', 'perf-patch', { previewFpsCap: 15 }],
  ['Enable Hardware Fast-Seek Mode', 'Uses browser fastSeek keyframe snapping for zero scrub lag', 'FAST', 'perf-patch', { fastSeekEnabled: true }],
  ['Disable Fast-Seek (Exact Frame Seek)', 'Forces frame-exact decoder seeks during precision cuts', 'EXACT', 'perf-patch', { fastSeekEnabled: false }],
  ['Seek Tolerance: Razor Tight (60ms)', 'Frame-accurate video sync during slow inspection', '60ms', 'perf-patch', { seekThresholdSec: 0.06 }],
  ['Seek Tolerance: Studio Balanced (160ms)', 'Smooth playback without constant decoder stalls', '160ms', 'perf-patch', { seekThresholdSec: 0.16 }],
  ['Seek Tolerance: Turbo Scrub (280ms)', 'Eliminates H.265/4K decoder stutter during fast scrubbing', '280ms', 'perf-patch', { seekThresholdSec: 0.28 }],
  ['Seek Tolerance: Max Smooth (350ms)', 'Ultra-forgiving sync window for heavy 4K files', '350ms', 'perf-patch', { seekThresholdSec: 0.35 }],
  ['Bypass VFX Overlays in Preview', 'Skips scanlines/grain/vignette draws in monitor (kept on export)', 'NO-VFX', 'perf-patch', { bypassVfxPreview: true }],
  ['Enable Live VFX Preview', 'Shows full VFX overlays in Program Monitor', 'VFX ON', 'perf-patch', { bypassVfxPreview: false }],
  ['Bypass Color LUT in Preview (Raw)', 'Shows raw ungraded image for faster GPU draw & A/B check', 'RAW', 'perf-patch', { bypassColorPreview: true }],
  ['Enable Live Color Grade Preview', 'Shows full color grade & LUT in Program Monitor', 'LUT ON', 'perf-patch', { bypassColorPreview: false }],
  ['Skip Overlays During Active Playback', 'Hides heavy HUD/title draws while playing for locked FPS', 'CLEAN', 'perf-patch', { skipOverlaysDuringPlay: true }],
  ['Always Render Overlays on Playback', 'Keeps titles, guides & timecode visible during playback', 'SHOW', 'perf-patch', { skipOverlaysDuringPlay: false }],
  ['Enable Seamless Preview Loop', 'Auto-loops timeline monitor cleanly at end', 'LOOP', 'perf-patch', { autoLoopPreview: true }],
  ['Disable Auto-Loop (Stop at End)', 'Stops monitor playhead cleanly at final frame', 'ONCE', 'perf-patch', { autoLoopPreview: false }],
  ['Show Live Engine Performance HUD', 'Displays proxy scale & FPS cap pill in monitor bar', 'HUD ON', 'perf-patch', { showPerfHud: true }],
  ['Hide Engine Performance HUD', 'Minimalist distraction-free monitor bar', 'HUD OFF', 'perf-patch', { showPerfHud: false }],
  ['Memory Cap: Strict 16-Clip Budget', 'Limits active timeline clip buffer for low-RAM laptops', '16-CAP', 'perf-patch', { lowMemoryClipCap: 16 }],
  ['Memory Cap: Standard 64-Clip Budget', 'Balanced clip memory pool for normal music videos', '64-CAP', 'perf-patch', { lowMemoryClipCap: 64 }],
  ['Memory Cap: Workstation 120-Clip Pool', 'Expanded feature-length clip pool for desktop rigs', '120-CAP', 'perf-patch', { lowMemoryClipCap: 120 }],
  ['Profile: Ultra-Fast 4K Proxy Edit', '1/4x scale + 24fps + FastSeek + VFX bypass for zero lag', 'TURBO', 'perf-patch', { previewScale: 0.25, previewFpsCap: 24, fastSeekEnabled: true, seekThresholdSec: 0.28, bypassVfxPreview: true, skipOverlaysDuringPlay: true }],
  ['Profile: Balanced Studio Playback', '1/2x scale + 30fps + FastSeek + full color & VFX', 'BAL', 'perf-patch', { previewScale: 0.5, previewFpsCap: 30, fastSeekEnabled: true, seekThresholdSec: 0.16, bypassVfxPreview: false, bypassColorPreview: false }],
  ['Profile: Mastering Color QC Mode', 'Full 100% scale + 60fps + Exact Seek + full VFX & LUT', 'QC', 'perf-patch', { previewScale: 1, previewFpsCap: 60, fastSeekEnabled: false, seekThresholdSec: 0.08, bypassVfxPreview: false, bypassColorPreview: false, skipOverlaysDuringPlay: false }],
  ['Profile: Eco Battery Saver Mode', '1/2x scale + 15fps + FastSeek + skip overlays on play', 'ECO', 'perf-patch', { previewScale: 0.5, previewFpsCap: 15, fastSeekEnabled: true, seekThresholdSec: 0.25, skipOverlaysDuringPlay: true }],
  ['Profile: Zero-Filter Raw Speed Cut', 'Bypasses both color & VFX filters for instant rough cuts', 'CUTTER', 'perf-patch', { previewScale: 0.5, bypassVfxPreview: true, bypassColorPreview: true, fastSeekEnabled: true }],
  ['Profile: Live 60fps Action Review', '1/2x proxy at 60fps for smooth high-motion timing QA', 'ACT60', 'perf-patch', { previewScale: 0.5, previewFpsCap: 60, fastSeekEnabled: true, seekThresholdSec: 0.16 }],
  ['Profile: Low-Spec Integrated GPU', '1/4x scale + 15fps + 320ms seek + VFX bypass', 'iGPU', 'perf-patch', { previewScale: 0.25, previewFpsCap: 15, seekThresholdSec: 0.32, bypassVfxPreview: true, lowMemoryClipCap: 24 }],
  ['Profile: Cinema 24p Reference', '100% full scale locked to 24fps film cadence', '24P', 'perf-patch', { previewScale: 1, previewFpsCap: 24, bypassColorPreview: false, bypassVfxPreview: false }],
  ['Toggle Instant Grade A/B Bypass', 'Flips live color grading on/off for instant before/after QA', 'A/B', 'perf-toggle', { field: 'bypassColorPreview' }],
  ['Toggle Instant VFX A/B Bypass', 'Flips live VFX overlays on/off for instant comparison', 'VFX A/B', 'perf-toggle', { field: 'bypassVfxPreview' }],
  ['Toggle Proxy 100% ↔ 50%', 'One-click switch between Full and Half proxy resolution', '1x/2x', 'perf-cycle-scale', {}],
  ['Cycle Preview FPS (15→24→30→60)', 'Steps through monitor frame pacing caps', 'FPS', 'perf-cycle-fps', {}],
  ['Flush Unused Timeline Trims (Compact)', 'Trims invalid/zero-length clips cleanly from memory', 'FLUSH', 'timeline-sanitize', {}],
  ['Purge Duplicate Idle Demo Clips', 'Keeps single lean demo clip if only demos exist', 'LEAN', 'timeline-lean-demo', {}],
  ['Disable Heavy Blur Filter for Speed', 'Zeros Gaussian blurPx to eliminate GPU shader bottleneck', 'NO-BLR', 'grade-patch', { blurPx: 0 }],
  ['Disable Heavy Sharpen for Speed', 'Zeros sharpen pass for faster preview & export', 'NO-SHP', 'grade-patch', { sharpen: 0 }],
  ['Disable Vignette Pass for Speed', 'Zeros radial vignette gradient draw', 'NO-VIG', 'grade-patch', { vignette: 0 }],
  ['Strip All Heavy Canvas Passes', 'Zeros blur, sharpen & vignette for max frame rate', 'FAST-FX', 'grade-patch', { blurPx: 0, sharpen: 0, vignette: 0 }],
  ['Reset Safe Guides & Burn-In for Speed', 'Removes overlay draw calls during fast rough cuts', 'NO-HUD', 'title-patch', { showSafeGuides: false, showTimecodeBurnIn: false }],
  ['Optimize Scrubbing for Vertical 9:16', 'Sets 1/2x proxy + 30fps + 200ms seek for vertical video', '9:16-P', 'perf-patch', { previewScale: 0.5, previewFpsCap: 30, seekThresholdSec: 0.2 }],
  ['Optimize Scrubbing for 4K Ultrawide', 'Sets 1/4x proxy + 24fps + FastSeek for 21:9 4K reels', '21:9-P', 'perf-patch', { previewScale: 0.25, previewFpsCap: 24, fastSeekEnabled: true }],
  ['Optimize Live Preview for GIF Loops', 'Sets 1/2x scale + 24fps + auto-loop on', 'GIF-P', 'perf-patch', { previewScale: 0.5, previewFpsCap: 24, autoLoopPreview: true }],
  ['Enable Precision Frame-Step Editing', 'Full scale + Exact Seek + 60ms threshold + Safe Guides', 'STEP', 'perf-precision-combo', {}],
  ['Restore Default Preview Engine Config', 'Resets all live preview optimization flags to balanced', 'RESET', 'perf-reset', {}],
];

// ============================================================================
// 10. FFMPEG RENDER PIPELINE OPTIMIZATIONS (50)
// ============================================================================
const RENDER_PIPELINE_OPT_SPECS: FeatureTuple[] = [
  ['Enable Deinterlace (YADIF Filter)', 'Eliminates interlaced comb lines on broadcast/VHS clips', 'YADIF', 'export-patch', { deinterlace: true }],
  ['Disable Deinterlace (Progressive Fast)', 'Skips YADIF filter on clean digital progressive clips', 'PROG', 'export-patch', { deinterlace: false }],
  ['Enable Temporal Video Denoise (hqdn3d)', 'Cleans high-ISO night grain & compression noise', 'DENOISE', 'export-patch', { denoise: true }],
  ['Disable Video Denoise (3x Faster Render)', 'Bypasses heavy hqdn3d filter for 3x faster FFmpeg encode', 'FAST', 'export-patch', { denoise: false }],
  ['Enable Stabilization Overscan Guard', 'Applies safe edge guard for shaky handheld footage', 'STAB', 'export-patch', { stabilizeGuard: true }],
  ['Disable Stabilization Guard (Fast)', 'Skips stabilization filter pass for tripod/gimbal shots', 'NO-STB', 'export-patch', { stabilizeGuard: false }],
  ['Restoration Triple Pack (All On)', 'Enables Deinterlace + Denoise + Stabilize Guard together', 'RESTORE', 'export-patch', { deinterlace: true, denoise: true, stabilizeGuard: true }],
  ['Zero-Overhead Fast Transcode Pack', 'Disables Deinterlace, Denoise & Stabilize for max speed', 'TURBO', 'export-patch', { deinterlace: false, denoise: false, stabilizeGuard: false }],
  ['Optimize for Smallest File Size', '720p · 24fps · Compact MP4 · 4 Mbps (cuts size ~75%)', 'TINY', 'export-patch', { formatId: 'mp4-av1', width: 1280, height: 720, fps: 24, bitrateMbps: 4, denoise: false, deinterlace: false }],
  ['Optimize for Fastest Export Time', '1080p · 30fps · H.264 · Zero heavy FFmpeg pre-filters', 'SPEED', 'export-patch', { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 30, bitrateMbps: 14, denoise: false, deinterlace: false, stabilizeGuard: false }],
  ['Optimize for Maximum 4K Sharpness', '4K · 30fps · HEVC · 50 Mbps + 0.25 sharpen', 'SHARP', 'render-4k-sharp', {}],
  ['Optimize for Low-Light Concert Video', '1080p · 30fps · Denoise ON · 22 Mbps to preserve grain', 'NIGHT', 'export-patch', { width: 1920, height: 1080, fps: 30, bitrateMbps: 22, denoise: true }],
  ['Optimize for Fast Sports / Gaming 60p', '1080p · 60fps · H.264 · 28 Mbps zero-blur motion', 'SPORT', 'export-patch', { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 60, bitrateMbps: 28, denoise: false }],
  ['Optimize for Screen Recording / UI', '1080p · 30fps · H.264 · 12 Mbps crisp text edges', 'UI', 'export-patch', { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 30, bitrateMbps: 12, denoise: false }],
  ['Optimize for VHS / Camcorder Archive', 'Deinterlace + Denoise + Stabilize + MKV H.264', 'VHS', 'export-patch', { formatId: 'mkv-h264', deinterlace: true, denoise: true, stabilizeGuard: true, bitrateMbps: 20 }],
  ['Optimize for Drone 4K Footage', '4K · 30fps · HEVC · 48 Mbps + Stabilize Guard', 'DRONE', 'export-patch', { formatId: 'mp4-hevc', width: 3840, height: 2160, fps: 30, bitrateMbps: 48, stabilizeGuard: true }],
  ['Optimize for iPhone / QuickTime Play', 'MP4 HEVC hvc1 · 1080p · 30fps · 18 Mbps', 'APPLE', 'export-patch', { formatId: 'mp4-hevc', width: 1920, height: 1080, fps: 30, bitrateMbps: 18 }],
  ['Optimize for Android / Windows Play', 'MP4 H.264 · 1080p · 30fps · 16 Mbps universal', 'WIN', 'export-patch', { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 30, bitrateMbps: 16 }],
  ['Optimize for Premiere Pro Roundtrip', 'MOV ProRes 422 · 1080p · 24fps · 110 Mbps PCM', 'PR', 'export-patch', { formatId: 'mov-prores', width: 1920, height: 1080, fps: 24, bitrateMbps: 110 }],
  ['Optimize for DaVinci Resolve Grade', 'MOV QuickTime Master · 4K · 24fps · 75 Mbps PCM', 'DVR', 'export-patch', { formatId: 'mov-studio', width: 3840, height: 2160, fps: 24, bitrateMbps: 75 }],
  ['Optimize for Final Cut Pro X', 'MOV ProRes 422 · 4K · 30fps · 140 Mbps', 'FCPX', 'export-patch', { formatId: 'mov-prores', width: 3840, height: 2160, fps: 30, bitrateMbps: 140 }],
  ['Optimize for OBS / Streaming Deck', 'MKV H.264 · 1080p · 60fps · 20 Mbps crash-safe', 'OBS', 'export-patch', { formatId: 'mkv-h264', width: 1920, height: 1080, fps: 60, bitrateMbps: 20 }],
  ['Optimize for HLS / IPTV Broadcast', 'MPEG-TS · 1080p · 30fps · 14 Mbps', 'HLS', 'export-patch', { formatId: 'ts-mpeg', width: 1920, height: 1080, fps: 30, bitrateMbps: 14 }],
  ['Optimize for Website Autoplay Hero', 'WebM VP9 · 1280×720 · 24fps · 5 Mbps', 'CDN', 'export-patch', { formatId: 'webm-vp9', width: 1280, height: 720, fps: 24, bitrateMbps: 5 }],
  ['Optimize for Email Attachment (<8 MB)', '854×480 · 24fps · Compact MP4 · 3 Mbps', 'MAIL', 'export-patch', { formatId: 'mp4-av1', width: 854, height: 480, fps: 24, bitrateMbps: 3 }],
  ['Optimize for Thermal-Cool Laptop Export', '720p · 30fps · H.264 · 8 Mbps · Zero pre-filters', 'COOL', 'export-patch', { formatId: 'mp4-h264', width: 1280, height: 720, fps: 30, bitrateMbps: 8, denoise: false, deinterlace: false, stabilizeGuard: false }],
  ['Optimize for Archival Master + FLAC', 'MKV HEVC + FLAC · 4K · 24fps · 55 Mbps', 'VAULT', 'export-patch', { formatId: 'mkv-hevc', width: 3840, height: 2160, fps: 24, bitrateMbps: 55 }],
  ['Optimize Bitrate +25% Quality Headroom', 'Bumps export bitrate +25% for complex particles/confetti', '+25%B', 'export-bitrate-scale', { factor: 1.25 }],
  ['Optimize Bitrate -25% Bandwidth Save', 'Trims export bitrate -25% for faster cloud uploads', '-25%B', 'export-bitrate-scale', { factor: 0.75 }],
  ['Optimize Bitrate -50% Proxy Draft', 'Halves export bitrate for quick client review links', '-50%B', 'export-bitrate-scale', { factor: 0.5 }],
  ['Auto-Match Export Resolution to Aspect', 'Syncs output width×height precisely to current canvas aspect', 'MATCH', 'export-match-aspect', {}],
  ['Auto-Match Export FPS to Preview Cap', 'Aligns FFmpeg render FPS with active preview FPS cap', 'SYNC', 'export-match-fps', {}],
  ['Download CMX 3600 EDL Edit List (.edl)', 'Exports industry-standard EDL for Premiere/Resolve/Avid', 'EDL', 'download-edl', {}],
  ['Download Final Cut Pro XML (.fcpxml)', 'Exports timeline structure as Apple FCPXML 1.9', 'XML', 'download-fcpxml', {}],
  ['Download FFmpeg Render Script (.sh)', 'Downloads reproducible command-line FFmpeg encode script', 'SH', 'download-cli', {}],
  ['Download Timeline Project Spec (.json)', 'Exports complete clips, grade, transform & perf JSON', 'JSON', 'download-project-json', {}],
  ['Download Render QC Checklist (.txt)', 'Generates broadcast delivery QC sheet with specs & duration', 'QC-TXT', 'download-qc-report', {}],
  ['Export Clean-Feed Prep (No Titles/VFX)', 'Disables titles, guides & VFX for clean master pass', 'CLEAN', 'render-clean-feed', {}],
  ['Export Review Screener Prep', '720p · 6 Mbps + Timecode Burn-In + Safe Guides', 'SCRN', 'render-screener-prep', {}],
  ['Export Master + Proxy Ready Flag', 'Sets 1080p H.264 16M + Half Proxy monitor for speed', 'DUAL', 'render-dual-opt', {}],
  ['Compress Timeline Gaps & Sanity-Check', 'Validates all clip trim bounds & finite durations', 'CHECK', 'timeline-sanitize', {}],
  ['Cap Every Clip Bitrate Overhead (4K→2K)', 'Drops 4K output to 1440p cutting render time ~55%', '2K-OPT', 'export-patch', { width: 2560, height: 1440, bitrateMbps: 24 }],
  ['Cap Every Clip Bitrate Overhead (2K→1080p)', 'Drops 1440p output to 1080p cutting render time ~45%', 'HD-OPT', 'export-patch', { width: 1920, height: 1080, bitrateMbps: 16 }],
  ['Strip Transition Overhead for Fast Render', 'Removes xfade transitions to speed up multi-clip renders', 'NO-XF', 'clip-all-patch', { transitionInId: 'tr-none', transitionDurationSec: 0 }],
  ['Strip Color Grade Overhead (Pass-Through)', 'Resets color filters for near-instant transcode speed', 'RAW-TR', 'grade-reset', {}],
  ['Strip Transform Overhead (1:1 Pixel Copy)', 'Resets zoom/pan/rotate for sharpest 1:1 pixel mapping', '1:1 PX', 'transform-reset', {}],
  ['Full Zero-Bottleneck Express Render', '1080p30 H.264 + no denoise/deinterlace + 1/2x preview', 'EXPR', 'render-express-combo', {}],
  ['Cinema Grade + 4K HEVC Delivery Combo', '4K 24fps HEVC 42 Mbps + Kodak Print color + 100% QC', 'CINE4K', 'render-cinema4k-combo', {}],
  ['Social Vertical 9:16 Turbo Delivery', '9:16 1080×1920 30fps H.264 + 1/2x proxy + fast-seek', 'SOC916', 'render-social916-combo', {}],
  ['Restore Balanced Studio Render Pipeline', 'Resets render options & preview engine to studio defaults', 'RESET', 'render-full-reset', {}],
];

export const VIDEO_ULTRA_500_FEATURES: readonly VideoUltra500Feature[] = [
  ...buildGroup(1, 'timeline-precision', TIMELINE_PRECISION_SPECS),
  ...buildGroup(51, 'color-grading-lut', COLOR_GRADING_SPECS),
  ...buildGroup(101, 'camera-framing-motion', CAMERA_FRAMING_SPECS),
  ...buildGroup(151, 'speed-time-remapping', SPEED_TIME_SPECS),
  ...buildGroup(201, 'transitions-vfx-polish', TRANSITIONS_VFX_SPECS),
  ...buildGroup(251, 'titles-motion-graphics', TITLES_GRAPHICS_SPECS),
  ...buildGroup(301, 'audio-for-video', AUDIO_VIDEO_SPECS),
  ...buildGroup(351, 'encoding-codec-mastering', ENCODING_CODEC_SPECS),
  ...buildGroup(401, 'playback-preview-opt', PLAYBACK_PREVIEW_OPT_SPECS),
  ...buildGroup(451, 'render-pipeline-opt', RENDER_PIPELINE_OPT_SPECS),
];

export function filterVideoUltra500Features(
  category: VideoUltra500Category | 'all',
  query: string
): VideoUltra500Feature[] {
  const q = query.trim().toLowerCase();
  return VIDEO_ULTRA_500_FEATURES.filter((f) => {
    if (category !== 'all' && f.category !== category) return false;
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q) ||
      f.description.toLowerCase().includes(q) ||
      f.badge.toLowerCase().includes(q) ||
      `#${f.number}`.includes(q) ||
      `#${f.localIndex}`.includes(q)
    );
  });
}

function toTitleCase(input: string): string {
  return input
    .toLowerCase()
    .replace(/(^|\s|[-([/])([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
}

export function executeVideoUltra500Feature(
  featureId: string,
  ctx: VideoUltra500Context
): VideoUltra500Result {
  const feature = VIDEO_ULTRA_500_FEATURES.find((f) => f.id === featureId);
  if (!feature) {
    return { applied: false, summary: `Unknown video feature: ${featureId}` };
  }

  const { clips, selectedClipId, playheadSec, grade, transform, titleOverlay, exportOptions, perfConfig } = ctx;
  const activeIdx = Math.max(
    0,
    clips.findIndex((c) => c.id === selectedClipId)
  );
  const activeClip = clips[activeIdx];
  const p = feature.payload;

  const mapActiveClip = (fn: (c: VideoClipItem) => VideoClipItem): VideoClipItem[] =>
    clips.map((c, idx) => (idx === activeIdx ? fn(c) : c));

  switch (feature.opType) {
    case 'clip-trim-delta': {
      const sd = Number(p.startDelta ?? 0);
      const ed = Number(p.endDelta ?? 0);
      const nextClips = mapActiveClip((c) => {
        const dur = Math.max(0.5, c.sourceDurationSec);
        const trimStartSec = Number(clamp(c.trimStartSec + sd, 0, Math.max(0, c.trimEndSec - 0.15)).toFixed(3));
        const trimEndSec = Number(clamp(c.trimEndSec + ed, trimStartSec + 0.15, dur).toFixed(3));
        return { ...c, trimStartSec, trimEndSec };
      });
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-all-trim-delta': {
      const sd = Number(p.startDelta ?? 0);
      const ed = Number(p.endDelta ?? 0);
      const nextClips = clips.map((c) => {
        const dur = Math.max(0.5, c.sourceDurationSec);
        const trimStartSec = Number(clamp(c.trimStartSec + sd, 0, Math.max(0, c.trimEndSec - 0.2)).toFixed(3));
        const trimEndSec = Number(clamp(c.trimEndSec + ed, trimStartSec + 0.2, dur).toFixed(3));
        return { ...c, trimStartSec, trimEndSec };
      });
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-slip': {
      const delta = Number(p.delta ?? 0);
      const nextClips = mapActiveClip((c) => {
        const span = Math.max(0.2, c.trimEndSec - c.trimStartSec);
        const maxStart = Math.max(0, c.sourceDurationSec - span);
        const trimStartSec = Number(clamp(c.trimStartSec + delta, 0, maxStart).toFixed(3));
        const trimEndSec = Number(clamp(trimStartSec + span, trimStartSec + 0.2, c.sourceDurationSec).toFixed(3));
        return { ...c, trimStartSec, trimEndSec };
      });
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-window': {
      const len = Number(p.lengthSec ?? 5);
      const anchor = String(p.anchor ?? 'center');
      const nextClips = mapActiveClip((c) => {
        const dur = Math.max(0.5, c.sourceDurationSec);
        const win = Math.min(dur, Math.max(0.3, len));
        let start = 0;
        if (anchor === 'center') start = Math.max(0, (dur - win) / 2);
        else if (anchor === 'end') start = Math.max(0, dur - win);
        return {
          ...c,
          trimStartSec: Number(start.toFixed(3)),
          trimEndSec: Number(Math.min(dur, start + win).toFixed(3)),
        };
      });
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-all-window': {
      const len = Number(p.lengthSec ?? 4);
      const nextClips = clips.map((c) => {
        const dur = Math.max(0.5, c.sourceDurationSec);
        const win = Math.min(dur, len);
        const start = Math.max(0, (dur - win) / 2);
        return {
          ...c,
          trimStartSec: Number(start.toFixed(3)),
          trimEndSec: Number(Math.min(dur, start + win).toFixed(3)),
        };
      });
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-trim-reset': {
      const resetFn = (c: VideoClipItem): VideoClipItem => ({
        ...c,
        trimStartSec: 0,
        trimEndSec: c.sourceDurationSec,
      });
      const nextClips = p.scope === 'all' ? clips.map(resetFn) : mapActiveClip(resetFn);
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'split-playhead': {
      const splitTime = playheadSec > 0.25 ? playheadSec : computeTimelineTotalDurationSec(clips) * 0.5;
      const res = splitVideoClipAtTimelineTime(clips, splitTime, `clip-sp-${Date.now().toString(36)}`);
      if (!res.createdClipId) {
        // Fallback: split active clip at midpoint
        if (!activeClip) return { applied: false, summary: 'No active clip to split.' };
        const mid = Number(((activeClip.trimStartSec + activeClip.trimEndSec) / 2).toFixed(3));
        const a = { ...activeClip, trimEndSec: mid, name: `${activeClip.name} A` };
        const b = {
          ...activeClip,
          id: `clip-sp-${Date.now().toString(36)}`,
          trimStartSec: mid,
          name: `${activeClip.name} B`,
        };
        const next = [...clips];
        next.splice(activeIdx, 1, a, b);
        return { applied: true, nextClips: next, nextSelectedClipId: b.id, summary: 'Split active clip at midpoint' };
      }
      return {
        applied: true,
        nextClips: res.clips,
        nextSelectedClipId: res.createdClipId ?? selectedClipId,
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'split-half':
    case 'split-n': {
      if (!activeClip) return { applied: false, summary: 'No active clip selected.' };
      const parts = feature.opType === 'split-half' ? 2 : Math.max(2, Math.min(6, Number(p.parts ?? 3)));
      const span = Math.max(0.4, activeClip.trimEndSec - activeClip.trimStartSec);
      const step = span / parts;
      const generated: VideoClipItem[] = Array.from({ length: parts }, (_, idx) => ({
        ...activeClip,
        id: idx === 0 ? activeClip.id : `${activeClip.id}-p${idx + 1}-${Date.now().toString(36)}`,
        name: `${activeClip.name} (${idx + 1}/${parts})`,
        trimStartSec: Number((activeClip.trimStartSec + idx * step).toFixed(3)),
        trimEndSec: Number((activeClip.trimStartSec + (idx + 1) * step).toFixed(3)),
      }));
      const next = [...clips];
      next.splice(activeIdx, 1, ...generated);
      return { applied: true, nextClips: next, summary: `Split "${activeClip.name}" into ${parts} cuts` };
    }

    case 'clip-duplicate': {
      if (!activeClip) return { applied: false, summary: 'No clip to duplicate.' };
      const newId = `clip-dup-${Date.now().toString(36)}`;
      const nextClips = duplicateVideoClip(clips, activeClip.id, newId);
      return { applied: true, nextClips, nextSelectedClipId: newId, summary: `Duplicated "${activeClip.name}"` };
    }

    case 'clip-boomerang': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const revClip: VideoClipItem = {
        ...activeClip,
        id: `clip-boom-${Date.now().toString(36)}`,
        name: `${activeClip.name} (Boomerang Rev)`,
        reversed: !activeClip.reversed,
      };
      const next = [...clips];
      next.splice(activeIdx + 1, 0, revClip);
      return { applied: true, nextClips: next, nextSelectedClipId: revClip.id, summary: 'Created seamless boomerang loop pair' };
    }

    case 'clip-stutter': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const repeats = Math.max(2, Math.min(4, Number(p.repeats ?? 3)));
      const end = Math.min(activeClip.sourceDurationSec, activeClip.trimStartSec + 1.5);
      const stutterClips: VideoClipItem[] = Array.from({ length: repeats }, (_, i) => ({
        ...activeClip,
        id: i === 0 ? activeClip.id : `${activeClip.id}-st-${i}-${Date.now().toString(36)}`,
        name: `${activeClip.name} Stutter #${i + 1}`,
        trimEndSec: Number(end.toFixed(3)),
      }));
      const next = [...clips];
      next.splice(activeIdx, 1, ...stutterClips);
      return { applied: true, nextClips: next, summary: `Created ${repeats}x rhythmic stutter repeat sequence` };
    }

    case 'clip-move': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const dir = Number(p.dir) < 0 ? -1 : 1;
      return {
        applied: true,
        nextClips: reorderVideoClip(clips, activeClip.id, dir),
        summary: `Moved "${activeClip.name}" ${dir < 0 ? 'earlier' : 'later'}`,
      };
    }

    case 'clip-edge': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const rest = clips.filter((c) => c.id !== activeClip.id);
      const nextClips = p.edge === 'start' ? [activeClip, ...rest] : [...rest, activeClip];
      return { applied: true, nextClips, summary: `Moved "${activeClip.name}" to ${p.edge}` };
    }

    case 'timeline-sort': {
      const copy = [...clips];
      const by = String(p.by ?? 'reverse');
      if (by === 'reverse') copy.reverse();
      else if (by === 'dur-asc') copy.sort((a, b) => computeClipEffectiveDurationSec(a) - computeClipEffectiveDurationSec(b));
      else if (by === 'dur-desc') copy.sort((a, b) => computeClipEffectiveDurationSec(b) - computeClipEffectiveDurationSec(a));
      else if (by === 'name') copy.sort((a, b) => a.name.localeCompare(b.name));
      return { applied: true, nextClips: copy, summary: `Reordered timeline (${by})` };
    }

    case 'seek-playhead': {
      const total = computeTimelineTotalDurationSec(clips);
      const nextPlayheadSec = p.target === 'mid' ? Number((total * 0.5).toFixed(3)) : 0;
      return { applied: true, nextPlayheadSec, summary: `Seeked playhead to ${nextPlayheadSec}s` };
    }

    case 'clip-patch': {
      const nextClips = mapActiveClip((c) => ({ ...c, ...p } as VideoClipItem));
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-all-patch': {
      const nextClips = clips.map((c) => ({ ...c, ...p } as VideoClipItem));
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name} to all clips` };
    }

    case 'clip-toggle': {
      const field = String(p.field) as 'reversed' | 'muted';
      const nextClips = mapActiveClip((c) => ({ ...c, [field]: !c[field] }));
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-speed-delta': {
      const d = Number(p.delta ?? 0);
      const nextClips = mapActiveClip((c) => ({
        ...c,
        speed: Number(clamp(c.speed + d, 0.25, 8.0).toFixed(2)),
      }));
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-speed-scale': {
      const factor = Number(p.factor ?? 1);
      const nextClips = mapActiveClip((c) => ({
        ...c,
        speed: Number(clamp(c.speed * factor, 0.25, 8.0).toFixed(2)),
      }));
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-fit-duration': {
      const targetSec = Math.max(0.5, Number(p.targetSec ?? 10));
      const nextClips = mapActiveClip((c) => {
        const rawSpan = Math.max(0.2, c.trimEndSec - c.trimStartSec);
        const nextSpeed = Number(clamp(rawSpan / targetSec, 0.25, 8.0).toFixed(2));
        return { ...c, speed: nextSpeed };
      });
      return { applied: true, nextClips, summary: `Conformed active clip speed toward ${targetSec}s` };
    }

    case 'speed-ramp-3': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const speeds = [Number(p.s1 ?? 2), Number(p.s2 ?? 0.5), Number(p.s3 ?? 2)];
      const span = Math.max(0.6, activeClip.trimEndSec - activeClip.trimStartSec);
      const step = span / 3;
      const rampClips: VideoClipItem[] = speeds.map((spd, idx) => ({
        ...activeClip,
        id: idx === 0 ? activeClip.id : `${activeClip.id}-rmp${idx}-${Date.now().toString(36)}`,
        name: `${activeClip.name} (${spd}x)`,
        trimStartSec: Number((activeClip.trimStartSec + idx * step).toFixed(3)),
        trimEndSec: Number((activeClip.trimStartSec + (idx + 1) * step).toFixed(3)),
        speed: spd,
      }));
      const next = [...clips];
      next.splice(activeIdx, 1, ...rampClips);
      return { applied: true, nextClips: next, summary: `Built 3-stage speed ramp (${speeds.join('x → ')}x)` };
    }

    case 'grade-patch': {
      return {
        applied: true,
        nextGrade: { ...grade, ...p } as VideoColorGradeSettings,
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'grade-delta': {
      const nextGrade: VideoColorGradeSettings = {
        ...grade,
        exposure: clamp(Number((grade.exposure + Number(p.exposure ?? 0)).toFixed(2)), -1, 1),
      };
      return { applied: true, nextGrade, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'grade-toggle': {
      const field = String(p.field) as 'grayscale' | 'invert';
      return {
        applied: true,
        nextGrade: { ...grade, [field]: !grade[field] },
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'grade-reset': {
      return {
        applied: true,
        nextGrade: { ...DEFAULT_VIDEO_COLOR_GRADE },
        summary: 'Reset color grading to neutral Rec.709',
      };
    }

    case 'transform-patch': {
      return {
        applied: true,
        nextTransform: { ...transform, ...p } as VideoTransformSettings,
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'transform-delta': {
      const nextTransform: VideoTransformSettings = {
        ...transform,
        zoomPct: Math.round(clamp(transform.zoomPct + Number(p.zoomPct ?? 0), 100, 250)),
        panX: Math.round(clamp(transform.panX + Number(p.panX ?? 0), -50, 50)),
        panY: Math.round(clamp(transform.panY + Number(p.panY ?? 0), -50, 50)),
      };
      return { applied: true, nextTransform, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'transform-rotate-step': {
      const order: Array<0 | 90 | 180 | 270> = [0, 90, 180, 270];
      const nextRot = order[(order.indexOf(transform.rotateDeg) + 1) % order.length];
      return {
        applied: true,
        nextTransform: { ...transform, rotateDeg: nextRot },
        summary: `Rotated frame to ${nextRot}°`,
      };
    }

    case 'transform-toggle': {
      const field = String(p.field) as 'flipHorizontal' | 'flipVertical';
      return {
        applied: true,
        nextTransform: { ...transform, [field]: !transform[field] },
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'transform-reset': {
      return {
        applied: true,
        nextTransform: { ...DEFAULT_VIDEO_TRANSFORM },
        summary: 'Reset camera framing & transforms',
      };
    }

    case 'reframe-combo': {
      return {
        applied: true,
        nextTransform: {
          ...transform,
          targetAspect: p.targetAspect as VideoTransformSettings['targetAspect'],
          fitMode: p.fitMode as VideoTransformSettings['fitMode'],
        },
        nextExportOptions: {
          ...exportOptions,
          width: Number(p.width ?? exportOptions.width),
          height: Number(p.height ?? exportOptions.height),
        },
        summary: `Reframed canvas & export to ${p.targetAspect} (${p.width}×${p.height})`,
      };
    }

    case 'vfx-cinema-combo': {
      return {
        applied: true,
        nextClips: mapActiveClip((c) => ({ ...c, vfxId: 'vfx-letterbox' })),
        nextGrade: { ...grade, vignette: 0.28, sharpen: 0.25, contrast: Math.max(1.12, grade.contrast) },
        summary: 'Applied Cinema Letterbox + Vignette + Micro-Sharpen polish',
      };
    }

    case 'title-patch': {
      return {
        applied: true,
        nextTitleOverlay: { ...titleOverlay, ...p } as VideoTitleOverlaySettings,
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'title-from-clip': {
      const title = activeClip?.name || 'VEXORA STUDIO CUT';
      return {
        applied: true,
        nextTitleOverlay: { ...titleOverlay, enabled: true, headline: title.toUpperCase() },
        summary: `Synced headline to "${title}"`,
      };
    }

    case 'title-case': {
      const upper = p.mode === 'upper';
      return {
        applied: true,
        nextTitleOverlay: {
          ...titleOverlay,
          headline: upper ? titleOverlay.headline.toUpperCase() : toTitleCase(titleOverlay.headline),
          subtitle: upper ? titleOverlay.subtitle.toUpperCase() : toTitleCase(titleOverlay.subtitle),
        },
        summary: `Formatted title typography (${p.mode})`,
      };
    }

    case 'title-swap': {
      return {
        applied: true,
        nextTitleOverlay: {
          ...titleOverlay,
          headline: titleOverlay.subtitle || titleOverlay.headline,
          subtitle: titleOverlay.headline,
        },
        summary: 'Swapped title headline & subtitle',
      };
    }

    case 'title-match-grade': {
      const accentColor = grade.grayscale
        ? '#ffffff'
        : grade.temperature > 15
          ? '#f59e0b'
          : grade.temperature < -15
            ? '#31a8ff'
            : '#a855f7';
      return {
        applied: true,
        nextTitleOverlay: { ...titleOverlay, accentColor },
        summary: `Matched title accent (${accentColor}) to current color grade`,
      };
    }

    case 'title-reset': {
      return {
        applied: true,
        nextTitleOverlay: { ...DEFAULT_VIDEO_TITLE_OVERLAY },
        summary: 'Reset title & overlay settings',
      };
    }

    case 'clip-solo-audio': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const nextClips = clips.map((c) => ({ ...c, muted: c.id !== activeClip.id }));
      return { applied: true, nextClips, summary: `Soloed audio on "${activeClip.name}"` };
    }

    case 'clip-vol-delta': {
      const d = Number(p.delta ?? 0);
      const nextClips = mapActiveClip((c) => ({
        ...c,
        muted: false,
        volumePct: Math.round(clamp(c.volumePct + d, 0, 200)),
      }));
      return { applied: true, nextClips, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clip-all-vol-delta': {
      const d = Number(p.delta ?? 0);
      const nextClips = clips.map((c) => ({
        ...c,
        volumePct: Math.round(clamp(c.volumePct + d, 0, 200)),
      }));
      return { applied: true, nextClips, summary: `Adjusted all clip volumes by ${d > 0 ? `+${d}` : d}%` };
    }

    case 'audio-mv-combo': {
      return {
        applied: true,
        nextClips: clips.map((c) => ({ ...c, muted: true })),
        nextExportOptions: { ...exportOptions, replaceWithStudioAudio: true, audioFadeInSec: 0.5, audioFadeOutSec: 2.5 },
        summary: 'Configured Music Video Audio Master (Studio track + smooth fades)',
      };
    }

    case 'audio-doc-combo': {
      return {
        applied: true,
        nextClips: clips.map((c) => ({ ...c, muted: false, volumePct: 115 })),
        nextExportOptions: { ...exportOptions, replaceWithStudioAudio: false, audioFadeInSec: 0.4, audioFadeOutSec: 0.6 },
        summary: 'Configured Documentary Interview Audio mix',
      };
    }

    case 'audio-silent-combo': {
      return {
        applied: true,
        nextClips: clips.map((c) => ({ ...c, muted: true })),
        nextExportOptions: { ...exportOptions, replaceWithStudioAudio: false, audioFadeInSec: 0, audioFadeOutSec: 0 },
        summary: 'Prepared silent timeline for B-roll / GIF loop',
      };
    }

    case 'audio-pod-combo': {
      return {
        applied: true,
        nextClips: clips.map((c) => ({ ...c, muted: false, volumePct: 110 })),
        nextExportOptions: { ...exportOptions, replaceWithStudioAudio: false, audioFadeInSec: 0.3, audioFadeOutSec: 0.5 },
        summary: 'Configured Podcast Video audio clarity mix',
      };
    }

    case 'audio-sync-fade': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const val = p.side === 'in' ? activeClip.fadeInSec : activeClip.fadeOutSec;
      return {
        applied: true,
        nextExportOptions: {
          ...exportOptions,
          ...(p.side === 'in' ? { audioFadeInSec: val } : { audioFadeOutSec: val }),
        },
        summary: `Synced audio fade-${p.side} to ${val}s`,
      };
    }

    case 'clip-clone-audio': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      return {
        applied: true,
        nextClips: clips.map((c) => ({ ...c, volumePct: activeClip.volumePct, muted: activeClip.muted })),
        summary: `Matched all clips to ${activeClip.volumePct}% volume`,
      };
    }

    case 'clip-alt-duck': {
      return {
        applied: true,
        nextClips: clips.map((c, idx) => ({ ...c, muted: false, volumePct: idx % 2 === 0 ? 100 : 35 })),
        summary: 'Applied alternating A/B 100%/35% audio ducking',
      };
    }

    case 'clip-mute-reversed': {
      return {
        applied: true,
        nextClips: clips.map((c) => (c.reversed ? { ...c, muted: true } : c)),
        summary: 'Muted all reversed video clips',
      };
    }

    case 'clip-mute-fast': {
      return {
        applied: true,
        nextClips: clips.map((c) => (c.speed > 2 ? { ...c, muted: true } : c)),
        summary: 'Muted all fast-motion (>2x) clips',
      };
    }

    case 'clip-mute-slow': {
      return {
        applied: true,
        nextClips: clips.map((c) => (c.speed < 0.6 ? { ...c, muted: true } : c)),
        summary: 'Muted all slow-motion (<0.6x) clips',
      };
    }

    case 'clip-mute-fx': {
      return {
        applied: true,
        nextClips: clips.map((c) => (c.reversed || c.speed > 2 || c.speed < 0.6 ? { ...c, muted: true } : c)),
        summary: 'Auto-muted all speed-warped & reversed clips',
      };
    }

    case 'clip-lead-audio': {
      return {
        applied: true,
        nextClips: clips.map((c, idx) => ({ ...c, muted: idx !== 0 })),
        summary: 'Kept opener clip audio active and muted trailing B-roll',
      };
    }

    case 'audio-mix-reset': {
      return {
        applied: true,
        nextClips: clips.map((c) => ({ ...c, muted: false, volumePct: 100 })),
        nextExportOptions: { ...exportOptions, replaceWithStudioAudio: false, audioFadeInSec: 0, audioFadeOutSec: 0 },
        summary: 'Reset all video audio levels & fades',
      };
    }

    case 'export-patch': {
      return {
        applied: true,
        nextExportOptions: { ...exportOptions, ...p } as VideoEditorExportOptions,
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'export-reset': {
      return {
        applied: true,
        nextExportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS },
        summary: 'Reset export format & options to 1080p H.264 defaults',
      };
    }

    case 'export-bitrate-scale': {
      const factor = Number(p.factor ?? 1);
      const nextRate = Math.round(clamp(exportOptions.bitrateMbps * factor, 3, 180));
      return {
        applied: true,
        nextExportOptions: { ...exportOptions, bitrateMbps: nextRate },
        summary: `Adjusted export bitrate to ${nextRate} Mbps`,
      };
    }

    case 'export-match-aspect': {
      const map: Record<VideoTransformSettings['targetAspect'], [number, number]> = {
        '16:9': [1920, 1080],
        '9:16': [1080, 1920],
        '1:1': [1080, 1080],
        '4:5': [1080, 1350],
        '4:3': [1440, 1080],
        '21:9': [2560, 1080],
        source: [1920, 1080],
      };
      const [width, height] = map[transform.targetAspect] ?? [1920, 1080];
      return {
        applied: true,
        nextExportOptions: { ...exportOptions, width, height },
        summary: `Matched export resolution to ${width}×${height} (${transform.targetAspect})`,
      };
    }

    case 'export-match-fps': {
      const mappedFps = perfConfig.previewFpsCap === 15 ? 24 : perfConfig.previewFpsCap;
      return {
        applied: true,
        nextExportOptions: { ...exportOptions, fps: mappedFps as VideoEditorExportOptions['fps'] },
        summary: `Synced export framerate to ${mappedFps} fps`,
      };
    }

    case 'perf-patch': {
      return {
        applied: true,
        nextPerfConfig: { ...perfConfig, ...p } as VideoPreviewPerfConfig,
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'perf-toggle': {
      const field = String(p.field) as 'bypassColorPreview' | 'bypassVfxPreview';
      return {
        applied: true,
        nextPerfConfig: { ...perfConfig, [field]: !perfConfig[field] },
        summary: `Toggled ${field === 'bypassColorPreview' ? 'Color Preview Bypass' : 'VFX Preview Bypass'}`,
      };
    }

    case 'perf-cycle-scale': {
      const nextScale: 1 | 0.5 | 0.25 = perfConfig.previewScale === 1 ? 0.5 : 1;
      return {
        applied: true,
        nextPerfConfig: { ...perfConfig, previewScale: nextScale },
        summary: `Switched live preview resolution to ${Math.round(nextScale * 100)}%`,
      };
    }

    case 'perf-cycle-fps': {
      const order: Array<15 | 24 | 30 | 60> = [15, 24, 30, 60];
      const nextFps = order[(order.indexOf(perfConfig.previewFpsCap) + 1) % order.length];
      return {
        applied: true,
        nextPerfConfig: { ...perfConfig, previewFpsCap: nextFps },
        summary: `Set monitor frame pacing cap to ${nextFps} fps`,
      };
    }

    case 'perf-precision-combo': {
      return {
        applied: true,
        nextPerfConfig: {
          ...perfConfig,
          previewScale: 1,
          fastSeekEnabled: false,
          seekThresholdSec: 0.06,
          bypassColorPreview: false,
          bypassVfxPreview: false,
        },
        nextTitleOverlay: { ...titleOverlay, showSafeGuides: true, showTimecodeBurnIn: true },
        summary: 'Enabled Precision Frame-Step Editing mode',
      };
    }

    case 'perf-reset': {
      return {
        applied: true,
        nextPerfConfig: { ...DEFAULT_VIDEO_PREVIEW_PERF },
        summary: 'Restored balanced live preview performance defaults',
      };
    }

    case 'timeline-sanitize': {
      const clean = clips
        .filter((c) => c.sourceDurationSec > 0.1)
        .map((c) => {
          const trimStartSec = Number(clamp(c.trimStartSec, 0, Math.max(0, c.sourceDurationSec - 0.1)).toFixed(3));
          const trimEndSec = Number(clamp(c.trimEndSec, trimStartSec + 0.1, c.sourceDurationSec).toFixed(3));
          return { ...c, trimStartSec, trimEndSec };
        });
      return {
        applied: true,
        nextClips: clean.length ? clean : clips,
        summary: `Validated & compacted ${clean.length} timeline clips`,
      };
    }

    case 'timeline-lean-demo': {
      const hasUploads = clips.some((c) => c.sourceKind === 'upload');
      if (hasUploads) {
        const uploadsOnly = clips.filter((c) => c.sourceKind === 'upload');
        return {
          applied: true,
          nextClips: uploadsOnly,
          nextSelectedClipId: uploadsOnly[0]?.id,
          summary: `Removed demo placeholders, kept ${uploadsOnly.length} real clips`,
        };
      }
      const single = [
        createVideoClip({
          id: clips[0]?.id || 'clip-demo-1',
          name: 'Studio Cinema Reel (Demo)',
          sourceKind: 'demo',
          fileIndex: 0,
          durationSec: 12,
          colorIndex: 0,
        }),
      ];
      return { applied: true, nextClips: single, nextSelectedClipId: single[0].id, summary: 'Compacted demo timeline to 1 lean clip' };
    }

    case 'render-4k-sharp': {
      return {
        applied: true,
        nextExportOptions: { ...exportOptions, formatId: 'mp4-hevc' as VideoEditorFormatId, width: 3840, height: 2160, fps: 30, bitrateMbps: 50 },
        nextGrade: { ...grade, sharpen: 0.25 },
        summary: 'Configured 4K Sharp HEVC mastering pipeline',
      };
    }

    case 'render-clean-feed': {
      return {
        applied: true,
        nextTitleOverlay: { ...titleOverlay, enabled: false, showSafeGuides: false, showTimecodeBurnIn: false },
        nextClips: clips.map((c) => ({ ...c, vfxId: 'vfx-none' })),
        summary: 'Prepared Clean-Feed master (titles, guides & VFX stripped)',
      };
    }

    case 'render-screener-prep': {
      return {
        applied: true,
        nextExportOptions: { ...exportOptions, formatId: 'mp4-h264', width: 1280, height: 720, fps: 24, bitrateMbps: 6 },
        nextTitleOverlay: { ...titleOverlay, showSafeGuides: true, showTimecodeBurnIn: true },
        summary: 'Prepared 720p Client Review Screener with Timecode & Safe Guides',
      };
    }

    case 'render-dual-opt': {
      return {
        applied: true,
        nextExportOptions: { ...exportOptions, formatId: 'mp4-h264', width: 1920, height: 1080, bitrateMbps: 16 },
        nextPerfConfig: { ...perfConfig, previewScale: 0.5, previewFpsCap: 30, fastSeekEnabled: true },
        summary: 'Activated Dual-Speed Edit + 1080p H.264 render optimization',
      };
    }

    case 'render-express-combo': {
      return {
        applied: true,
        nextExportOptions: { ...exportOptions, formatId: 'mp4-h264', width: 1920, height: 1080, fps: 30, bitrateMbps: 14, denoise: false, deinterlace: false, stabilizeGuard: false },
        nextPerfConfig: { ...perfConfig, previewScale: 0.5, previewFpsCap: 30, fastSeekEnabled: true, bypassVfxPreview: false },
        summary: 'Activated Zero-Bottleneck Express Render & Preview pipeline',
      };
    }

    case 'render-cinema4k-combo': {
      return {
        applied: true,
        nextExportOptions: { ...exportOptions, formatId: 'mp4-hevc', width: 3840, height: 2160, fps: 24, bitrateMbps: 42 },
        nextGrade: { ...grade, presetId: 'cg-kodak-2383', contrast: 1.2, saturation: 1.14, temperature: 12, vignette: 0.24 },
        nextPerfConfig: { ...perfConfig, previewScale: 1, previewFpsCap: 24 },
        summary: 'Configured 4K Cinema 24p HEVC + Kodak Print delivery combo',
      };
    }

    case 'render-social916-combo': {
      return {
        applied: true,
        nextTransform: { ...transform, targetAspect: '9:16', fitMode: 'cover' },
        nextExportOptions: { ...exportOptions, formatId: 'mp4-h264', width: 1080, height: 1920, fps: 30, bitrateMbps: 14, denoise: false },
        nextPerfConfig: { ...perfConfig, previewScale: 0.5, previewFpsCap: 30, fastSeekEnabled: true },
        summary: 'Configured Social 9:16 Vertical Turbo Delivery pipeline',
      };
    }

    case 'render-full-reset': {
      return {
        applied: true,
        nextExportOptions: { ...DEFAULT_VIDEO_EXPORT_OPTIONS },
        nextPerfConfig: { ...DEFAULT_VIDEO_PREVIEW_PERF },
        summary: 'Restored balanced studio render & preview defaults',
      };
    }

    case 'download-edl': {
      return {
        applied: true,
        summary: 'Generated CMX 3600 EDL timeline export',
        downloadFile: {
          filename: 'vexora-sequence.edl',
          content: exportVideoTimelineAsEdl(clips, 'VEXORA_STUDIO_CUT', exportOptions.fps),
          mime: 'text/plain',
        },
      };
    }

    case 'download-fcpxml': {
      return {
        applied: true,
        summary: 'Generated Apple Final Cut Pro XML (.fcpxml) export',
        downloadFile: {
          filename: 'vexora-sequence.fcpxml',
          content: exportVideoTimelineAsFcpxml(clips, 'VEXORA_STUDIO_CUT', exportOptions.fps),
          mime: 'application/xml',
        },
      };
    }

    case 'download-cli': {
      const clip = activeClip ?? clips[0];
      const cmd = clip
        ? buildVideoEditorCliPreview({ clip, grade, transform, exportOptions })
        : 'ffmpeg -version';
      return {
        applied: true,
        summary: 'Downloaded reproducible FFmpeg CLI script',
        downloadFile: {
          filename: 'vexora-render.sh',
          content: `#!/usr/bin/env bash\nset -euo pipefail\n# Generated by VEXORA Studio by TRGVC\n${cmd}\n`,
          mime: 'text/x-shellscript',
        },
      };
    }

    case 'download-project-json': {
      return {
        applied: true,
        summary: 'Downloaded Video Editor sequence specification (.json)',
        downloadFile: {
          filename: 'vexora-video-sequence.json',
          content: JSON.stringify(
            {
              studio: 'VEXORA Studio by TRGVC',
              exportedAt: new Date().toISOString(),
              totalDurationSec: computeTimelineTotalDurationSec(clips),
              clips,
              grade,
              transform,
              titleOverlay,
              exportOptions,
              perfConfig,
            },
            null,
            2
          ),
          mime: 'application/json',
        },
      };
    }

    case 'download-qc-report': {
      const totalDur = computeTimelineTotalDurationSec(clips);
      const report = [
        'VEXORA STUDIO BY TRGVC — VIDEO RENDER QC REPORT',
        `Generated: ${new Date().toISOString()}`,
        `Format: ${exportOptions.formatId} | Canvas: ${exportOptions.width}x${exportOptions.height} @ ${exportOptions.fps}fps | ${exportOptions.bitrateMbps} Mbps`,
        `Clips: ${clips.length} | Total Effective Duration: ${totalDur.toFixed(2)}s`,
        `Preview Engine: ${Math.round(perfConfig.previewScale * 100)}% Proxy | ${perfConfig.previewFpsCap}fps Cap | FastSeek=${perfConfig.fastSeekEnabled}`,
        `Pre-Filters: Deinterlace=${exportOptions.deinterlace} | Denoise=${exportOptions.denoise} | Stabilize=${exportOptions.stabilizeGuard}`,
        '',
        'SEQUENCE CLIPS:',
        ...clips.map(
          (c, i) =>
            `${String(i + 1).padStart(2, '0')}. ${c.name} | In ${c.trimStartSec}s -> Out ${c.trimEndSec}s | ${c.speed}x ${c.reversed ? 'REV' : 'FWD'} | Vol ${c.muted ? 'MUTE' : `${c.volumePct}%`}`
        ),
      ].join('\n');
      return {
        applied: true,
        summary: 'Generated broadcast Video QC report (.txt)',
        downloadFile: {
          filename: 'vexora-video-qc-report.txt',
          content: `${report}\n`,
          mime: 'text/plain',
        },
      };
    }

    default:
      return { applied: false, summary: `Unhandled video feature op: ${feature.opType}` };
  }
}

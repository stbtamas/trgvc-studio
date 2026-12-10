/**
 * TRGVC Studio — Apex 1,000 Video Editing Features (#1201–#2200) — Core Types & Categories
 * Pure, decoupled TypeScript definitions for 20 NLE categories × 50 tools each = 1,000 new video tools.
 */

import type {
  VideoClipItem,
  VideoColorGradeSettings,
  VideoEditorExportOptions,
  VideoTitleOverlaySettings,
  VideoTransformSettings,
} from './videoEditorPro200';
import type { VideoPreviewPerfConfig } from './videoEditorUltra500';
import type {
  VideoAudioMixerSettings,
  VideoChromaKeySettings,
  VideoFrameMaskSettings,
  VideoMotionKeyframeState,
} from './videoProTools';
import type {
  AudioTrackClip,
  BrollOverlayClip,
  TimelineInOutRange,
  TimelineMarker,
  TimelineToolMode,
  TimelineTrackState,
} from './videoTimelinePro';

export type VideoApex1000Category =
  | 'magnetic-easy-cut'
  | 'audio-crossfade-master'
  | 'audio-dsp-mixer'
  | 'cinema-luts-world'
  | 'camera-log-pipeline'
  | 'optical-vfx-stacks'
  | 'transition-choreography'
  | 'keyframe-motion-fx'
  | 'chroma-key-compositing'
  | 'frame-masks-blends'
  | 'speed-time-ramping'
  | 'framing-aspect-reframe'
  | 'titles-lower-thirds'
  | 'captions-social-hooks'
  | 'broll-overlay-staging'
  | 'multitrack-studio-layouts'
  | 'beat-sync-chapters'
  | 'shorts-reels-creator'
  | 'cinema-documentary-packs'
  | 'delivery-mastering-specs';

export interface VideoApex1000CategoryMeta {
  id: VideoApex1000Category;
  label: string;
  shortLabel: string;
  description: string;
}

export const VIDEO_APEX_1000_CATEGORIES: readonly VideoApex1000CategoryMeta[] = [
  {
    id: 'magnetic-easy-cut',
    label: 'Magnetic Easy Cut',
    shortLabel: 'Easy Cut',
    description: 'Ripple Q/W cuts, auto-attach trims, hold frames, gap closing & clip color tagging (50)',
  },
  {
    id: 'audio-crossfade-master',
    label: 'Audio Crossfades',
    shortLabel: 'Audio X-Fade',
    description: 'Constant Power, Constant Gain & Exponential clip crossfades, Track A1 fades & gain riders (50)',
  },
  {
    id: 'audio-dsp-mixer',
    label: 'Audio DSP & EQ Mix',
    shortLabel: 'Audio DSP',
    description: '3-Band EQ sculpting, dialogue boost, auto-ducking & broadcast mix templates (50)',
  },
  {
    id: 'cinema-luts-world',
    label: 'World Cinema LUTs',
    shortLabel: 'World LUTs',
    description: '50 location, film-stock, weather & mood color grading looks (50)',
  },
  {
    id: 'camera-log-pipeline',
    label: 'Camera Log & Tech',
    shortLabel: 'Camera Log',
    description: 'Log-to-Rec.709 transforms, Kelvin white balance & highlight/shadow technical fixes (50)',
  },
  {
    id: 'optical-vfx-stacks',
    label: 'Optical VFX Stacks',
    shortLabel: 'VFX Stacks',
    description: 'Multi-layered optical glow, halation, anamorphic flare, grain & prism VFX recipes (50)',
  },
  {
    id: 'transition-choreography',
    label: 'Transition Choreography',
    shortLabel: 'Transitions+',
    description: 'Synchronized Intro, Cut & Outro video transitions paired with seamless audio crossfades (50)',
  },
  {
    id: 'keyframe-motion-fx',
    label: 'Keyframe Motion FX',
    shortLabel: 'Keyframes',
    description: 'Multi-keyframe Ken Burns zooms, pans, orbital drifts & Bezier camera motion rigs (50)',
  },
  {
    id: 'chroma-key-compositing',
    label: 'Chroma Key Studio',
    shortLabel: 'Chroma Key',
    description: 'Green screen, blue screen, spill killer & edge feather keying recipes (50)',
  },
  {
    id: 'frame-masks-blends',
    label: 'Frame Masks & Blends',
    shortLabel: 'Masks',
    description: 'Anamorphic 2.39:1 mattes, rounded frames, circular vignettes, split masks & blend modes (50)',
  },
  {
    id: 'speed-time-ramping',
    label: 'Speed & Time Remap',
    shortLabel: 'Speed FX',
    description: 'Slow-motion, hyperlapse, reverse & alternating montage speed curves (50)',
  },
  {
    id: 'framing-aspect-reframe',
    label: 'Smart Framing & Aspect',
    shortLabel: 'Framing',
    description: 'Aspect ratios, subject pans, horizon leveling, flips & cinema crop setups (50)',
  },
  {
    id: 'titles-lower-thirds',
    label: 'Broadcast Titles',
    shortLabel: 'Titles+',
    description: 'Lower-thirds, documentary slates, speaker cards, tickers & end-screen templates (50)',
  },
  {
    id: 'captions-social-hooks',
    label: 'Social Hooks & Captions',
    shortLabel: 'Hooks',
    description: 'High-retention short-form hooks, bold caption styles, callouts & countdown slates (50)',
  },
  {
    id: 'broll-overlay-staging',
    label: 'B-Roll & Overlay Stage',
    shortLabel: 'Overlays+',
    description: 'Track V2/P1 PiP placements, split-screens, double exposures & magnetic gap packing (50)',
  },
  {
    id: 'multitrack-studio-layouts',
    label: 'Multi-Track Layouts',
    shortLabel: 'Tracks+',
    description: 'Track stacks (V3/P1/A3/A4), zoom presets (50%–800%), snapping & track solo/lock presets (50)',
  },
  {
    id: 'beat-sync-chapters',
    label: 'Beat Grids & Chapters',
    shortLabel: 'Beat Sync',
    description: '60–180 BPM beat marker grids, story structure pins & chapter cue exports (50)',
  },
  {
    id: 'shorts-reels-creator',
    label: 'Creator Viral Packs',
    shortLabel: 'Creator Packs',
    description: 'Complete 1-click vertical & horizontal creator workflows for Shorts, Reels & Vlogs (50)',
  },
  {
    id: 'cinema-documentary-packs',
    label: 'Cinema Finishing Packs',
    shortLabel: 'Cinema Packs',
    description: 'Complete film, wedding, commercial, sports & music-video finishing pipelines (50)',
  },
  {
    id: 'delivery-mastering-specs',
    label: 'Delivery & Export Pro',
    shortLabel: 'Delivery+',
    description: 'Platform masters, proxy performance profiles, EDL/FCPXML/Shot List CSV & FFmpeg specs (50)',
  },
];

export interface ApexFeatureDef {
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}

export interface VideoApex1000Feature {
  id: string;
  number: number; // 1201..2200
  localIndex: number; // 1..1000
  category: VideoApex1000Category;
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}

export interface VideoApex1000ExecContext {
  clips: VideoClipItem[];
  selectedClipId: string;
  selectedClipIds: string[];
  playheadSec: number;
  brollClips: BrollOverlayClip[];
  audioClips: AudioTrackClip[];
  markers: TimelineMarker[];
  inOut: TimelineInOutRange;
  timelineZoomPct: number;
  snapEnabled: boolean;
  magneticRippleEnabled: boolean;
  toolMode: TimelineToolMode;
  tracks: TimelineTrackState[];
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  titleOverlay: VideoTitleOverlaySettings;
  exportOptions: VideoEditorExportOptions;
  perfConfig: VideoPreviewPerfConfig;
  audioMixer: VideoAudioMixerSettings;
  chromaKey: VideoChromaKeySettings;
  frameMask: VideoFrameMaskSettings;
  motionState: VideoMotionKeyframeState;
}

export interface VideoApex1000ExecResult {
  applied: boolean;
  summary: string;
  nextClips?: VideoClipItem[];
  nextSelectedClipId?: string;
  nextSelectedClipIds?: string[];
  nextPlayheadSec?: number;
  nextBrollClips?: BrollOverlayClip[];
  nextAudioClips?: AudioTrackClip[];
  nextMarkers?: TimelineMarker[];
  nextInOut?: TimelineInOutRange;
  nextTimelineZoomPct?: number;
  nextSnapEnabled?: boolean;
  nextMagneticRippleEnabled?: boolean;
  nextToolMode?: TimelineToolMode;
  nextTracks?: TimelineTrackState[];
  nextGrade?: VideoColorGradeSettings;
  nextTransform?: VideoTransformSettings;
  nextTitleOverlay?: VideoTitleOverlaySettings;
  nextExportOptions?: VideoEditorExportOptions;
  nextPerfConfig?: VideoPreviewPerfConfig;
  nextAudioMixer?: VideoAudioMixerSettings;
  nextChromaKey?: VideoChromaKeySettings;
  nextFrameMask?: VideoFrameMaskSettings;
  nextMotionState?: VideoMotionKeyframeState;
  downloadFile?: { filename: string; content: string; mime: string };
}

export function buildApexCategoryBatch(
  category: VideoApex1000Category,
  startNumber: number,
  startLocalIndex: number,
  defs: readonly ApexFeatureDef[]
): VideoApex1000Feature[] {
  return defs.map((d, idx) => ({
    id: `ve2200-${category}-${idx + 1}`,
    number: startNumber + idx,
    localIndex: startLocalIndex + idx,
    category,
    name: d.name,
    description: d.description,
    badge: d.badge,
    payload: d.payload,
  }));
}

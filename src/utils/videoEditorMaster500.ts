/**
 * VEXORA Studio — 500 Additional Pro NLE Video Editing Tools (#701–#1200)
 * Pure, decoupled TypeScript module (zero DOM dependencies) expanding Video Editor Studio
 * from 700 to 1,200 dedicated video editing tools across 10 fresh categories of 50 tools each:
 *
 *  1. multiclip-editing (50): Multi-clip montage cuts, batch transitions, ripple sequences & reorder tools
 *  2. broll-pip-layers (50): V2 Overlay & Picture-in-Picture layouts, split-screens, blend & B-Roll timing
 *  3. markers-chapters (50): Chapter markers, beat marker generators, navigation & YouTube chapters export
 *  4. timeline-navigation (50): Zoom presets, In/Out loop ranges, Razor/Select modes, snapping & track controls
 *  5. color-cinema-pro (50): 50 fresh Hollywood, documentary, music-video & Log-to-Rec709 color looks
 *  6. motion-camera-fx (50): Dynamic punch-in zooms, Shorts/Reels reframing, rule-of-thirds pans & flips
 *  7. audio-ducking-mix (50): Voiceover ducking, podcast loudness, fade envelopes, mute/solo & music beds
 *  8. subtitles-graphics (50): Lower-thirds, title cards, end-screens, subscribe banners & broadcast slates
 *  9. workflow-automation (50): One-click complete editing recipes for Vlog, Reels, Trailer, Podcast & Music
 * 10. multi-export-delivery (50): Platform-tuned export profiles, bitrates, FPS ladders & bundle exports
 */

import {
  buildTimelineLayout,
  buildVideoEditorCliPreview,
  computeTimelineTotalDurationSec,
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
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
import type { VideoPreviewPerfConfig } from './videoEditorUltra500';
import {
  DEFAULT_TIMELINE_TRACKS,
  exportMarkersAsChaptersText,
  trimClipEdge,
  type BrollOverlayClip,
  type BrollOverlayLayout,
  type TimelineInOutRange,
  type TimelineMarker,
  type TimelineToolMode,
  type TimelineTrackId,
  type TimelineTrackState,
} from './videoTimelinePro';

export type VideoMaster500Category =
  | 'multiclip-editing'
  | 'broll-pip-layers'
  | 'markers-chapters'
  | 'timeline-navigation'
  | 'color-cinema-pro'
  | 'motion-camera-fx'
  | 'audio-ducking-mix'
  | 'subtitles-graphics'
  | 'workflow-automation'
  | 'multi-export-delivery';

export interface VideoMaster500CategoryMeta {
  id: VideoMaster500Category;
  label: string;
  shortLabel: string;
  description: string;
}

export const VIDEO_MASTER_500_CATEGORIES: readonly VideoMaster500CategoryMeta[] = [
  {
    id: 'multiclip-editing',
    label: 'Multi-Clip & Montage',
    shortLabel: 'Multi-Clip',
    description: 'Batch transitions, montage rhythm cuts, ripple trimming & sequence ordering (50)',
  },
  {
    id: 'broll-pip-layers',
    label: 'B-Roll & PiP Layers',
    shortLabel: 'B-Roll / PiP',
    description: 'Track V2 Picture-in-Picture, split-screen, full-frame blend & overlay timing (50)',
  },
  {
    id: 'markers-chapters',
    label: 'Markers & Chapters',
    shortLabel: 'Markers',
    description: 'Chapter pins, beat marker grids, playhead jumps & YouTube chapter export (50)',
  },
  {
    id: 'timeline-navigation',
    label: 'Timeline & Tracks',
    shortLabel: 'Timeline',
    description: 'Zoom presets, In/Out loop ranges, Razor/Select switches, snap & track lock/mute (50)',
  },
  {
    id: 'color-cinema-pro',
    label: 'Cinema Color Pro',
    shortLabel: 'Color Pro',
    description: '50 additional film, commercial, documentary & Log-to-Rec709 color grades (50)',
  },
  {
    id: 'motion-camera-fx',
    label: 'Camera & Reframing',
    shortLabel: 'Camera FX',
    description: 'Punch-in zooms, vertical reframing, rule-of-thirds pans & perspective flips (50)',
  },
  {
    id: 'audio-ducking-mix',
    label: 'Audio Ducking & Mix',
    shortLabel: 'Audio Mix',
    description: 'Voiceover ducking, fade envelopes, broadcast gain & studio soundtrack sync (50)',
  },
  {
    id: 'subtitles-graphics',
    label: 'Titles & Graphics',
    shortLabel: 'Graphics',
    description: 'Lower-thirds, subscribe banners, podcast guest cards, end-screens & slates (50)',
  },
  {
    id: 'workflow-automation',
    label: 'One-Click Recipes',
    shortLabel: 'Recipes',
    description: 'Complete multi-step studio setups for YouTube, Reels, Trailers & Podcasts (50)',
  },
  {
    id: 'multi-export-delivery',
    label: 'Platform Delivery',
    shortLabel: 'Delivery',
    description: '4K/1080p/Vertical delivery profiles, codec bitrates & timeline bundle exports (50)',
  },
];

export interface VideoMaster500Feature {
  id: string;
  number: number; // 701..1200
  localIndex: number; // 1..500
  category: VideoMaster500Category;
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}

export interface VideoMaster500ExecContext {
  clips: VideoClipItem[];
  selectedClipId: string;
  selectedClipIds: string[];
  playheadSec: number;
  brollClips: BrollOverlayClip[];
  markers: TimelineMarker[];
  inOut: TimelineInOutRange;
  timelineZoomPct: number;
  snapEnabled: boolean;
  toolMode: TimelineToolMode;
  tracks: TimelineTrackState[];
  grade: VideoColorGradeSettings;
  transform: VideoTransformSettings;
  titleOverlay: VideoTitleOverlaySettings;
  exportOptions: VideoEditorExportOptions;
  perfConfig: VideoPreviewPerfConfig;
}

export interface VideoMaster500ExecResult {
  applied: boolean;
  summary: string;
  nextClips?: VideoClipItem[];
  nextSelectedClipId?: string;
  nextSelectedClipIds?: string[];
  nextPlayheadSec?: number;
  nextBrollClips?: BrollOverlayClip[];
  nextMarkers?: TimelineMarker[];
  nextInOut?: TimelineInOutRange;
  nextTimelineZoomPct?: number;
  nextSnapEnabled?: boolean;
  nextToolMode?: TimelineToolMode;
  nextTracks?: TimelineTrackState[];
  nextGrade?: VideoColorGradeSettings;
  nextTransform?: VideoTransformSettings;
  nextTitleOverlay?: VideoTitleOverlaySettings;
  nextExportOptions?: VideoEditorExportOptions;
  nextPerfConfig?: VideoPreviewPerfConfig;
  downloadFile?: { filename: string; content: string; mime: string };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function makeBatch(
  category: VideoMaster500Category,
  startNumber: number,
  startLocalIndex: number,
  defs: ReadonlyArray<{
    name: string;
    description: string;
    badge: string;
    payload: Record<string, unknown>;
  }>
): VideoMaster500Feature[] {
  return defs.map((d, idx) => ({
    id: `ve1200-${category}-${idx + 1}`,
    number: startNumber + idx,
    localIndex: startLocalIndex + idx,
    category,
    name: d.name,
    description: d.description,
    badge: d.badge,
    payload: d.payload,
  }));
}

// ---------------------------------------------------------------------------
// 1. MULTI-CLIP & MONTAGE EDITING (50 tools: #701–#750)
// ---------------------------------------------------------------------------
const MULTICLIP_DEFS: ReadonlyArray<{
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}> = [
  { name: 'Select All Timeline Clips', description: 'Highlights every clip on Track V1 for quick batch edits', badge: 'Batch', payload: { kind: 'select-all' } },
  { name: 'Add Demo Multi-Clip Sequence (3 Clips)', description: 'Appends 3 studio reels to practice multi-video editing immediately', badge: '+3 Clips', payload: { kind: 'add-demo-pack', count: 3 } },
  { name: 'Add Demo Multi-Clip Sequence (5 Clips)', description: 'Appends 5 color-tagged clips for fast montage assembly', badge: '+5 Clips', payload: { kind: 'add-demo-pack', count: 5 } },
  { name: 'Apply Cross Dissolve to All Cuts', description: 'Sets smooth cross dissolve transition across every clip on V1', badge: 'Dissolve', payload: { kind: 'batch-transition', trId: 'tr-cross-dissolve' } },
  { name: 'Apply Dip to Black on All Cuts', description: 'Adds dramatic dip-to-black between all clips', badge: 'Dip Blk', payload: { kind: 'batch-transition', trId: 'tr-dip-black' } },
  { name: 'Apply Dip to White Flash Cuts', description: 'Adds energetic white flash transition across all clips', badge: 'Flash', payload: { kind: 'batch-transition', trId: 'tr-dip-white' } },
  { name: 'Apply Whip Pan Left on All Cuts', description: 'Adds high-energy whip pan transitions between clips', badge: 'Whip', payload: { kind: 'batch-transition', trId: 'tr-whip-left' } },
  { name: 'Apply Zoom Punch on All Cuts', description: 'Adds kinetic zoom transition across the entire sequence', badge: 'Zoom', payload: { kind: 'batch-transition', trId: 'tr-zoom-in' } },
  { name: 'Apply Glitch Cut on All Clips', description: 'Applies digital glitch transition on every cut point', badge: 'Glitch', payload: { kind: 'batch-transition', trId: 'tr-glitch' } },
  { name: 'Apply Slide Left on All Cuts', description: 'Applies smooth horizontal slide transitions to all clips', badge: 'Slide', payload: { kind: 'batch-transition', trId: 'tr-slide-left' } },
  { name: 'Clear All Transitions (Hard Cuts)', description: 'Resets every clip transition back to crisp straight cuts', badge: 'Cut', payload: { kind: 'batch-transition', trId: 'tr-cut' } },
  { name: 'Equalize All Clips to 2.0s Montage', description: 'Trims every clip to a snappy 2.0-second rhythm beat', badge: '2.0s', payload: { kind: 'equalize-dur', sec: 2.0 } },
  { name: 'Equalize All Clips to 3.0s Pacing', description: 'Sets all V1 clips to uniform 3.0-second pacing', badge: '3.0s', payload: { kind: 'equalize-dur', sec: 3.0 } },
  { name: 'Equalize All Clips to 4.0s Story Beat', description: 'Sets all V1 clips to balanced 4.0-second editorial beats', badge: '4.0s', payload: { kind: 'equalize-dur', sec: 4.0 } },
  { name: 'Equalize All Clips to 1.0s Fast Cuts', description: 'Creates a punchy 1-second music-video cut sequence', badge: '1.0s', payload: { kind: 'equalize-dur', sec: 1.0 } },
  { name: 'Equalize All Clips to 0.5s Hyper Cut', description: 'Creates ultra-fast half-second trailer strobe edits', badge: '0.5s', payload: { kind: 'equalize-dur', sec: 0.5 } },
  { name: 'Equalize All Clips to 5.0s Showcase', description: 'Gives every clip a generous 5-second visual hold', badge: '5.0s', payload: { kind: 'equalize-dur', sec: 5.0 } },
  { name: 'Equalize All Clips to 6.0s Documentary', description: 'Sets calm 6-second documentary pacing across V1', badge: '6.0s', payload: { kind: 'equalize-dur', sec: 6.0 } },
  { name: 'Reverse Entire Clip Order', description: 'Flips the sequence playback order from last clip to first', badge: 'Reorder', payload: { kind: 'reverse-order' } },
  { name: 'Shuffle Multi-Clip Montage Order', description: 'Deterministically interleaves clips for fresh montage variety', badge: 'Shuffle', payload: { kind: 'interleave-order' } },
  { name: 'Sort Clips Shortest to Longest', description: 'Arranges sequence clips in ascending duration order', badge: 'Asc Dur', payload: { kind: 'sort-dur', dir: 'asc' } },
  { name: 'Sort Clips Longest to Shortest', description: 'Arranges sequence clips from longest anchor shot to shortest', badge: 'Desc Dur', payload: { kind: 'sort-dur', dir: 'desc' } },
  { name: 'Sort Clips Alphabetically A–Z', description: 'Orders all timeline clips cleanly by filename', badge: 'A–Z', payload: { kind: 'sort-name' } },
  { name: 'Duplicate Entire Sequence ×2', description: 'Doubles the current multi-clip sequence for extended playback', badge: '×2 Seq', payload: { kind: 'dup-sequence' } },
  { name: 'Send Selected Clip to Start of Timeline', description: 'Moves active clip immediately to position #1 on Track V1', badge: 'To Start', payload: { kind: 'move-clip-pos', pos: 'start' } },
  { name: 'Send Selected Clip to End of Timeline', description: 'Moves active clip to the final slot on Track V1', badge: 'To End', payload: { kind: 'move-clip-pos', pos: 'end' } },
  { name: 'Nudge Selected Clip Earlier (−1 Slot)', description: 'Swaps active clip one position earlier on Track V1', badge: '← Slot', payload: { kind: 'move-clip-dir', dir: -1 } },
  { name: 'Nudge Selected Clip Later (+1 Slot)', description: 'Swaps active clip one position later on Track V1', badge: 'Slot →', payload: { kind: 'move-clip-dir', dir: 1 } },
  { name: 'Trim All Clip Heads +0.25s (Clean Entry)', description: 'Shaves 0.25s camera shake off the start of every clip', badge: '+0.25s In', payload: { kind: 'batch-trim', edge: 'in', delta: 0.25 } },
  { name: 'Trim All Clip Tails −0.25s (Clean Exit)', description: 'Shaves 0.25s off the end of every clip for tighter cuts', badge: '−0.25s Out', payload: { kind: 'batch-trim', edge: 'out', delta: -0.25 } },
  { name: 'Trim All Clip Heads +0.5s', description: 'Trims half a second from the start of every clip on V1', badge: '+0.5s In', payload: { kind: 'batch-trim', edge: 'in', delta: 0.5 } },
  { name: 'Trim All Clip Tails −0.5s', description: 'Trims half a second from the end of every clip on V1', badge: '−0.5s Out', payload: { kind: 'batch-trim', edge: 'out', delta: -0.5 } },
  { name: 'Restore Full Source Bounds on All Clips', description: 'Uncrops every clip back to its full original duration', badge: 'Reset All', payload: { kind: 'reset-all-trims' } },
  { name: 'Auto-Split Selected Clip into Halves', description: 'Splits active clip cleanly at its exact midpoint', badge: 'Split 1/2', payload: { kind: 'split-parts', parts: 2 } },
  { name: 'Auto-Split Selected Clip into Thirds', description: 'Divides active clip into 3 equal editing segments', badge: 'Split 1/3', payload: { kind: 'split-parts', parts: 3 } },
  { name: 'Auto-Split Selected Clip into 4 Beat Cuts', description: 'Slices active clip into 4 rhythmic montage segments', badge: 'Split 1/4', payload: { kind: 'split-parts', parts: 4 } },
  { name: 'Ripple Split at Playhead', description: 'Cuts the active clip right at the current playhead needle', badge: 'Razor', payload: { kind: 'split-playhead' } },
  { name: 'Duplicate Selected Clip ×2 (Echo Repeat)', description: 'Creates a 2× rhythmic repeat of the active clip', badge: 'Repeat ×2', payload: { kind: 'dup-clip', times: 1 } },
  { name: 'Duplicate Selected Clip ×3 (Stutter Loop)', description: 'Creates a 3× hype stutter repeat of the selected clip', badge: 'Repeat ×3', payload: { kind: 'dup-clip', times: 2 } },
  { name: 'Create Boomerang Pair (Forward + Reverse)', description: 'Duplicates selected clip immediately in reverse playback', badge: 'Boomerang', payload: { kind: 'boomerang' } },
  { name: 'Speed Ramp All Clips to 1.25× Energetic', description: 'Applies subtle 1.25× pacing boost to every V1 clip', badge: '1.25× All', payload: { kind: 'batch-speed', speed: 1.25 } },
  { name: 'Speed Ramp All Clips to 1.5× Recap', description: 'Sets all sequence clips to upbeat 1.5× recap speed', badge: '1.5× All', payload: { kind: 'batch-speed', speed: 1.5 } },
  { name: 'Slow-Mo All Clips to 0.75× Dreamy', description: 'Applies smooth 0.75× slow motion across every clip', badge: '0.75× All', payload: { kind: 'batch-speed', speed: 0.75 } },
  { name: 'Slow-Mo All Clips to 0.5× Cinema', description: 'Sets dramatic half-speed across the entire V1 timeline', badge: '0.5× All', payload: { kind: 'batch-speed', speed: 0.5 } },
  { name: 'Normalize All Clip Speeds to 1.0×', description: 'Resets every clip on V1 back to natural 1.0× playback speed', badge: '1.0× All', payload: { kind: 'batch-speed', speed: 1.0 } },
  { name: 'Apply Clean Optical VFX to All Clips', description: 'Clears per-clip VFX across the entire sequence', badge: 'Clean VFX', payload: { kind: 'batch-vfx', vfxId: 'vfx-none' } },
  { name: 'Apply Soft Bloom VFX to All Clips', description: 'Adds subtle cinematic glow across every clip on V1', badge: 'Bloom All', payload: { kind: 'batch-vfx', vfxId: 'vfx-bloom' } },
  { name: 'Apply Film Grain VFX to All Clips', description: 'Unifies multi-camera footage with cohesive film texture', badge: 'Grain All', payload: { kind: 'batch-vfx', vfxId: 'vfx-film-grain' } },
  { name: 'Color-Tag Clips in Rainbow Studio Palette', description: 'Assigns distinct color labels to each clip for instant visual clarity', badge: 'Color Tag', payload: { kind: 'recolor-clips' } },
  { name: 'Keep Only Selected Clip (Solo Sequence)', description: 'Trims sequence down to the currently selected clip for focused export', badge: 'Solo Clip', payload: { kind: 'solo-clip' } },
];

// ---------------------------------------------------------------------------
// 2. B-ROLL & PICTURE-IN-PICTURE LAYERS (50 tools: #751–#800)
// ---------------------------------------------------------------------------
const BROLL_LAYOUTS: ReadonlyArray<{ layout: BrollOverlayLayout; name: string; badge: string }> = [
  { layout: 'pip-br', name: 'Bottom-Right PiP', badge: 'PiP BR' },
  { layout: 'pip-tr', name: 'Top-Right PiP', badge: 'PiP TR' },
  { layout: 'pip-bl', name: 'Bottom-Left PiP', badge: 'PiP BL' },
  { layout: 'pip-tl', name: 'Top-Left PiP', badge: 'PiP TL' },
  { layout: 'split-left', name: 'Left Split-Screen', badge: 'Split L' },
  { layout: 'split-right', name: 'Right Split-Screen', badge: 'Split R' },
  { layout: 'full-blend', name: 'Full-Frame Blend', badge: 'Blend' },
];

const BROLL_DEFS: Array<{
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}> = [
  ...BROLL_LAYOUTS.map((l) => ({
    name: `Add V2 B-Roll: ${l.name}`,
    description: `Places a new V2 overlay clip at playhead using ${l.name} layout`,
    badge: l.badge,
    payload: { kind: 'add-broll', layout: l.layout, dur: 5, opacity: l.layout === 'full-blend' ? 55 : 96, scale: 34 },
  })),
  ...BROLL_LAYOUTS.map((l) => ({
    name: `Switch Active V2 Layout → ${l.name}`,
    description: `Repositions the topmost V2 overlay to ${l.name}`,
    badge: l.badge,
    payload: { kind: 'set-broll-layout', layout: l.layout },
  })),
  ...[20, 25, 30, 35, 40, 45, 50, 60].map((sc) => ({
    name: `V2 PiP Scale ${sc}%`,
    description: `Sets Picture-in-Picture overlay size to ${sc}% of the Program Monitor`,
    badge: `${sc}% Size`,
    payload: { kind: 'set-broll-scale', scale: sc },
  })),
  ...[20, 35, 50, 65, 75, 85, 95, 100].map((op) => ({
    name: `V2 Overlay Opacity ${op}%`,
    description: `Adjusts V2 B-Roll transparency to ${op}% for subtle or solid layering`,
    badge: `${op}% Op`,
    payload: { kind: 'set-broll-opacity', opacity: op },
  })),
  ...[2, 3, 4, 6, 8, 10, 12].map((dur) => ({
    name: `Set V2 Overlay Duration to ${dur}s`,
    description: `Resizes the active V2 overlay clip duration to ${dur} seconds`,
    badge: `${dur}s V2`,
    payload: { kind: 'set-broll-dur', dur },
  })),
  { name: 'Reaction Cam Preset (Bottom-Right 30%)', description: 'Instant reaction / gaming face-cam overlay in bottom-right corner', badge: 'React', payload: { kind: 'add-broll', layout: 'pip-br', dur: 8, opacity: 100, scale: 30, label: 'Reaction Cam' } },
  { name: 'Tutorial Host Cam (Top-Right 28%)', description: 'Clean screencast presenter camera in top-right corner', badge: 'Host', payload: { kind: 'add-broll', layout: 'pip-tr', dur: 10, opacity: 100, scale: 28, label: 'Presenter Cam' } },
  { name: 'Podcast Dual Split-Screen (50/50 Right)', description: 'Side-by-side two-speaker podcast split view', badge: 'Podcast', payload: { kind: 'add-broll', layout: 'split-right', dur: 10, opacity: 100, scale: 50, label: 'Guest Cam' } },
  { name: 'Before / After Split Comparison (Left)', description: 'Left half comparison layer for grading or product demos', badge: 'Compare', payload: { kind: 'add-broll', layout: 'split-left', dur: 8, opacity: 100, scale: 50, label: 'Comparison Layer' } },
  { name: 'Double-Exposure Dream Overlay (45%)', description: 'Full-frame translucent second video texture for music videos', badge: 'DoubleExp', payload: { kind: 'add-broll', layout: 'full-blend', dur: 6, opacity: 45, scale: 100, label: 'Double Exposure' } },
  { name: 'Ghost Memory Overlay (30% Blend)', description: 'Subtle cinematic flashback overlay across the main cut', badge: 'Flashback', payload: { kind: 'add-broll', layout: 'full-blend', dur: 5, opacity: 30, scale: 100, label: 'Flashback Blend' } },
  { name: 'Align V2 Overlay to Playhead', description: 'Moves the active V2 B-Roll start point to the current playhead', badge: 'Sync Play', payload: { kind: 'move-broll-playhead' } },
  { name: 'Align V2 Overlay to Timeline Start', description: 'Snaps active V2 layer back to 00:00', badge: 'Start 0s', payload: { kind: 'move-broll-zero' } },
  { name: 'Nudge V2 Overlay +1.0s Later', description: 'Shifts V2 overlay 1 second later along the timeline', badge: '+1.0s', payload: { kind: 'nudge-broll', delta: 1 } },
  { name: 'Nudge V2 Overlay −1.0s Earlier', description: 'Shifts V2 overlay 1 second earlier along the timeline', badge: '−1.0s', payload: { kind: 'nudge-broll', delta: -1 } },
  { name: 'Duplicate Active V2 Overlay', description: 'Clones active B-Roll layer immediately after its out point', badge: 'Clone V2', payload: { kind: 'dup-broll' } },
  { name: 'Toggle Track V2 Visibility', description: 'Shows or hides all Track V2 B-Roll layers in Program Monitor', badge: 'Eye V2', payload: { kind: 'toggle-track', trackId: 'v2', prop: 'visible' } },
  { name: 'Clear All V2 B-Roll Layers', description: 'Removes every overlay clip from Track V2 cleanly', badge: 'Clear V2', payload: { kind: 'clear-broll' } },
];

// ---------------------------------------------------------------------------
// 3. MARKERS & CHAPTERS (50 tools: #801–#850)
// ---------------------------------------------------------------------------
const MARKER_LABELS: ReadonlyArray<{ label: string; color: string; badge: string }> = [
  { label: 'Intro', color: '#38bdf8', badge: 'Intro' },
  { label: 'Hook', color: '#f59e0b', badge: 'Hook' },
  { label: 'Title Card', color: '#a855f7', badge: 'Title' },
  { label: 'Verse 1', color: '#22c55e', badge: 'V1' },
  { label: 'Pre-Chorus', color: '#10b981', badge: 'Pre' },
  { label: 'Chorus / Drop', color: '#ef4444', badge: 'Drop' },
  { label: 'Verse 2', color: '#22c55e', badge: 'V2' },
  { label: 'Bridge', color: '#8b5cf6', badge: 'Bridge' },
  { label: 'Guitar / Synth Solo', color: '#ec4899', badge: 'Solo' },
  { label: 'Final Chorus', color: '#f97316', badge: 'Finale' },
  { label: 'Outro', color: '#64748b', badge: 'Outro' },
  { label: 'B-Roll Cue', color: '#06b6d4', badge: 'B-Roll' },
  { label: 'Cut Here', color: '#f43f5e', badge: 'Cut' },
  { label: 'Transition Cue', color: '#3b82f6', badge: 'Trans' },
  { label: 'VFX Punch', color: '#c084fc', badge: 'VFX' },
  { label: 'Color Check', color: '#eab308', badge: 'Grade' },
  { label: 'Sound FX Hit', color: '#14b8a6', badge: 'SFX' },
  { label: 'Voiceover Start', color: '#22d3ee', badge: 'VO' },
  { label: 'Sponsor Read', color: '#fb923c', badge: 'Sponsor' },
  { label: 'Subscribe CTA', color: '#ef4444', badge: 'CTA' },
  { label: 'Key Quote', color: '#a3e635', badge: 'Quote' },
  { label: 'Highlight Moment', color: '#facc15', badge: 'Best' },
  { label: 'Slow-Mo Peak', color: '#818cf8', badge: 'SloMo' },
  { label: 'Speed Ramp In', color: '#34d399', badge: 'Ramp' },
  { label: 'Camera Angle A', color: '#60a5fa', badge: 'Cam A' },
  { label: 'Camera Angle B', color: '#f472b6', badge: 'Cam B' },
  { label: 'Camera Angle C', color: '#fbbf24', badge: 'Cam C' },
  { label: 'Client Review Note', color: '#fb7185', badge: 'Review' },
  { label: 'Fix Audio Pop', color: '#f87171', badge: 'Fix' },
  { label: 'Approved Segment', color: '#4ade80', badge: 'OK' },
];

const MARKERS_DEFS: Array<{
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}> = [
  ...MARKER_LABELS.map((m) => ({
    name: `Add Marker: ${m.label}`,
    description: `Drops a "${m.label}" marker pin at the current playhead timestamp`,
    badge: m.badge,
    payload: { kind: 'add-marker', label: m.label, color: m.color },
  })),
  ...[1, 2, 3, 4, 5, 8, 10, 15].map((interval) => ({
    name: `Generate Rhythm Markers Every ${interval}s`,
    description: `Places evenly spaced beat markers every ${interval}s across the full sequence`,
    badge: `${interval}s Grid`,
    payload: { kind: 'gen-markers-interval', interval },
  })),
  { name: 'Auto-Mark Every Clip Cut Point', description: 'Drops a marker pin at the exact start of every clip on Track V1', badge: 'Mark Cuts', payload: { kind: 'mark-clip-cuts' } },
  { name: 'Generate 4-Part YouTube Chapter Template', description: 'Adds Intro, Main Topic, Key Takeaway & Outro markers proportionally', badge: 'YT 4-Ch', payload: { kind: 'gen-yt-chapters', count: 4 } },
  { name: 'Generate 6-Part Documentary Act Markers', description: 'Creates a 6-chapter documentary narrative guide across the timeline', badge: 'Doc 6-Act', payload: { kind: 'gen-yt-chapters', count: 6 } },
  { name: 'Generate 3-Act Trailer Beat Sheet', description: 'Places Setup, Escalation, and Climax markers for trailer editing', badge: '3-Act', payload: { kind: 'gen-yt-chapters', count: 3 } },
  { name: 'Jump Playhead to Next Marker', description: 'Steps the playhead forward to the nearest upcoming marker pin', badge: 'Next Pin', payload: { kind: 'jump-marker', dir: 1 } },
  { name: 'Jump Playhead to Previous Marker', description: 'Steps the playhead backward to the previous marker pin', badge: 'Prev Pin', payload: { kind: 'jump-marker', dir: -1 } },
  { name: 'Jump Playhead to First Marker', description: 'Jumps directly to the earliest chapter marker on the ruler', badge: 'First Pin', payload: { kind: 'jump-marker-edge', edge: 'first' } },
  { name: 'Jump Playhead to Last Marker', description: 'Jumps directly to the final marker pin on the ruler', badge: 'Last Pin', payload: { kind: 'jump-marker-edge', edge: 'last' } },
  { name: 'Remove Marker Nearest to Playhead', description: 'Deletes the marker closest to the current playhead time', badge: 'Del Pin', payload: { kind: 'del-nearest-marker' } },
  { name: 'Sort & Deduplicate Timeline Markers', description: 'Cleans overlapping markers within 0.2s of each other', badge: 'Clean', payload: { kind: 'clean-markers' } },
  { name: 'Export YouTube Chapters (.txt)', description: 'Downloads formatted 00:00 YouTube chapter timestamps from markers', badge: '.TXT', payload: { kind: 'export-chapters' } },
  { name: 'Clear All Timeline Markers', description: 'Removes all marker pins from the timeline ruler', badge: 'Clear All', payload: { kind: 'clear-markers' } },
];

// ---------------------------------------------------------------------------
// 4. TIMELINE NAVIGATION, ZOOM & TRACK CONTROLS (50 tools: #851–#900)
// ---------------------------------------------------------------------------
const TIMELINE_NAV_DEFS: Array<{
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}> = [
  { name: 'Switch to Select Tool (V)', description: 'Enables clip selection, drag reorder, and edge trimming handles', badge: 'Tool V', payload: { kind: 'set-tool', mode: 'select' } },
  { name: 'Switch to Razor Split Tool (C)', description: 'Click anywhere on any V1 clip to split it instantly at that point', badge: 'Tool C', payload: { kind: 'set-tool', mode: 'razor' } },
  { name: 'Enable Magnetic Timeline Snapping', description: 'Locks scrubbing and cuts cleanly onto clip boundaries and markers', badge: 'Snap On', payload: { kind: 'set-snap', enabled: true } },
  { name: 'Disable Magnetic Snapping (Free Scrub)', description: 'Allows completely free micro-frame scrubbing without magnetic pull', badge: 'Snap Off', payload: { kind: 'set-snap', enabled: false } },
  ...[50, 75, 100, 150, 200, 300, 400].map((z) => ({
    name: `Timeline Zoom ${z}%`,
    description: `Sets horizontal timeline magnification to ${z}% for ${z >= 200 ? 'fine frame trimming' : 'full sequence overview'}`,
    badge: `${z}%`,
    payload: { kind: 'set-zoom', zoom: z },
  })),
  { name: 'Zoom In Timeline (+40%)', description: 'Expands timeline tracks horizontally for precise edits', badge: 'Zoom +', payload: { kind: 'delta-zoom', delta: 40 } },
  { name: 'Zoom Out Timeline (−40%)', description: 'Compacts timeline tracks horizontally to see more clips at once', badge: 'Zoom −', payload: { kind: 'delta-zoom', delta: -40 } },
  { name: 'Set In Point at Playhead (I)', description: 'Marks loop/export range start at the current playhead timestamp', badge: 'In (I)', payload: { kind: 'set-inout', edge: 'in' } },
  { name: 'Set Out Point at Playhead (O)', description: 'Marks loop/export range end at the current playhead timestamp', badge: 'Out (O)', payload: { kind: 'set-inout', edge: 'out' } },
  { name: 'Set In/Out Range to Selected Clip', description: 'Wraps the In/Out highlight bar cleanly around the active clip', badge: 'Clip I/O', payload: { kind: 'inout-clip' } },
  { name: 'Set In/Out Range: First 5 Seconds (Hook)', description: 'Highlights 00:00 to 00:05 for hook polish and review', badge: '0–5s', payload: { kind: 'inout-preset', inSec: 0, outSec: 5 } },
  { name: 'Set In/Out Range: First 10 Seconds', description: 'Highlights opening 10 seconds for short teaser review', badge: '0–10s', payload: { kind: 'inout-preset', inSec: 0, outSec: 10 } },
  { name: 'Set In/Out Range: First 15 Seconds (Story)', description: 'Highlights 15-second vertical Story window', badge: '0–15s', payload: { kind: 'inout-preset', inSec: 0, outSec: 15 } },
  { name: 'Set In/Out Range: First 30 Seconds (Reel)', description: 'Highlights 30-second Reels/Shorts edit range', badge: '0–30s', payload: { kind: 'inout-preset', inSec: 0, outSec: 30 } },
  { name: 'Clear In/Out Range', description: 'Removes In/Out markers so full timeline plays continuously', badge: 'Clear I/O', payload: { kind: 'inout-clear' } },
  { name: 'Jump Playhead to Start (00:00)', description: 'Rewinds playhead immediately to frame 0', badge: 'Home', payload: { kind: 'seek', mode: 'start' } },
  { name: 'Jump Playhead to Sequence Midpoint', description: 'Centers playhead at 50% of the total sequence duration', badge: '50%', payload: { kind: 'seek', mode: 'mid' } },
  { name: 'Jump Playhead to Sequence End', description: 'Moves playhead to the final frame of the timeline', badge: 'End', payload: { kind: 'seek', mode: 'end' } },
  { name: 'Jump Playhead to Next Clip Cut', description: 'Steps playhead to the start of the next clip on V1', badge: 'Next Cut', payload: { kind: 'seek-cut', dir: 1 } },
  { name: 'Jump Playhead to Previous Clip Cut', description: 'Steps playhead back to the previous clip boundary on V1', badge: 'Prev Cut', payload: { kind: 'seek-cut', dir: -1 } },
  { name: 'Step Playhead Forward +1.0s', description: 'Nudges playhead 1 second forward', badge: '+1s', payload: { kind: 'seek-delta', delta: 1 } },
  { name: 'Step Playhead Backward −1.0s', description: 'Nudges playhead 1 second backward', badge: '−1s', payload: { kind: 'seek-delta', delta: -1 } },
  { name: 'Step Playhead Forward +5.0s', description: 'Skips 5 seconds ahead along the sequence', badge: '+5s', payload: { kind: 'seek-delta', delta: 5 } },
  { name: 'Step Playhead Backward −5.0s', description: 'Skips 5 seconds back along the sequence', badge: '−5s', payload: { kind: 'seek-delta', delta: -5 } },
  { name: 'Step Playhead +1 Frame (33ms)', description: 'Advances playhead by one single video frame', badge: '+1F', payload: { kind: 'seek-delta', delta: 0.033 } },
  { name: 'Step Playhead −1 Frame (33ms)', description: 'Rewinds playhead by one single video frame', badge: '−1F', payload: { kind: 'seek-delta', delta: -0.033 } },
  { name: 'Toggle Track V1 Visibility', description: 'Shows or hides main Track V1 video output', badge: 'V1 Eye', payload: { kind: 'toggle-track', trackId: 'v1', prop: 'visible' } },
  { name: 'Toggle Track V1 Lock', description: 'Locks or unlocks Track V1 against accidental edits', badge: 'V1 Lock', payload: { kind: 'toggle-track', trackId: 'v1', prop: 'locked' } },
  { name: 'Toggle Track V2 Lock', description: 'Locks or unlocks Track V2 B-Roll overlay layer', badge: 'V2 Lock', payload: { kind: 'toggle-track', trackId: 'v2', prop: 'locked' } },
  { name: 'Toggle Track T1 Titles Visibility', description: 'Shows or hides Track T1 title & graphics overlays', badge: 'T1 Eye', payload: { kind: 'toggle-track', trackId: 't1', prop: 'visible' } },
  { name: 'Toggle Track T1 Lock', description: 'Locks or unlocks Track T1 titles track', badge: 'T1 Lock', payload: { kind: 'toggle-track', trackId: 't1', prop: 'locked' } },
  { name: 'Toggle Track A1 Audio Mute', description: 'Mutes or unmutes the A1 timeline audio track', badge: 'A1 Mute', payload: { kind: 'toggle-track', trackId: 'a1', prop: 'muted' } },
  { name: 'Toggle Track A1 Audio Solo', description: 'Solos Track A1 audio monitoring', badge: 'A1 Solo', payload: { kind: 'toggle-track', trackId: 'a1', prop: 'solo' } },
  { name: 'Toggle Track A1 Lock', description: 'Locks or unlocks Track A1 audio settings', badge: 'A1 Lock', payload: { kind: 'toggle-track', trackId: 'a1', prop: 'locked' } },
  { name: 'Unlock & Show All Timeline Tracks', description: 'Resets visibility, mute, and lock states on V2, V1, T1, and A1', badge: 'Reset Trk', payload: { kind: 'reset-tracks' } },
  { name: 'Toggle Auto-Loop Playback', description: 'Switches continuous loop playback on or off at sequence end', badge: 'Loop', payload: { kind: 'toggle-loop' } },
  { name: 'Enable Ultra-Smooth 50% Proxy Scrub', description: 'Halves preview backing pixels for silky-smooth multi-video scrubbing', badge: '50% Prx', payload: { kind: 'set-proxy', scale: 0.5, fps: 30 } },
  { name: 'Enable Turbo 25% Proxy Scrub (4K Clips)', description: 'Quarter-res live proxy for zero-stutter 4K multi-clip editing', badge: '25% Prx', payload: { kind: 'set-proxy', scale: 0.25, fps: 30 } },
  { name: 'Restore Full 100% Native Preview', description: 'Switches Program Monitor back to full sharp pixel resolution', badge: '100% HD', payload: { kind: 'set-proxy', scale: 1, fps: 60 } },
  { name: 'Bypass Color & VFX for Raw Timeline Speed', description: 'Temporarily disables preview LUT/VFX passes while cutting', badge: 'Raw Cut', payload: { kind: 'set-bypass', color: true, vfx: true } },
  { name: 'Re-Enable Full Color & VFX Live Preview', description: 'Restores real-time color grading and VFX compositing', badge: 'Full FX', payload: { kind: 'set-bypass', color: false, vfx: false } },
  { name: 'Toggle Performance Proxy HUD', description: 'Shows or hides the Proxy resolution badge in Program Monitor bar', badge: 'HUD', payload: { kind: 'toggle-hud' } },
  { name: 'Select Next Clip on Track V1', description: 'Moves active selection focus to the next clip in sequence', badge: 'Sel Next', payload: { kind: 'select-adj', dir: 1 } },
  { name: 'Select Previous Clip on Track V1', description: 'Moves active selection focus to the previous clip in sequence', badge: 'Sel Prev', payload: { kind: 'select-adj', dir: -1 } },
];

// ---------------------------------------------------------------------------
// 5. CINEMA COLOR PRO (50 tools: #901–#950)
// ---------------------------------------------------------------------------
const COLOR_PRO_SPEC: ReadonlyArray<
  [string, string, Partial<VideoColorGradeSettings>]
> = [
  ['ARRI Alexa LogC → Rec.709 Clean', 'Natural skin tones & soft highlight roll-off', { brightness: 0.02, contrast: 1.12, saturation: 1.06, temperature: 4, vignette: 0.12 }],
  ['Sony S-Log3 → Commercial Punch', 'Crisp commercial clarity with rich blacks', { brightness: 0, contrast: 1.22, saturation: 1.18, temperature: 0, sharpen: 0.22 }],
  ['RED IPP2 Cinema Drama', 'Deep theatrical contrast and warm amber midtones', { brightness: -0.04, contrast: 1.28, saturation: 1.04, temperature: 12, vignette: 0.28 }],
  ['Canon C-Log2 Warm Portrait', 'Flattering golden skin warmth for talking heads', { brightness: 0.05, contrast: 1.08, saturation: 1.08, temperature: 16, vignette: 0.1 }],
  ['Blackmagic Gen5 Film Neutral', 'Balanced filmic curve ready for fine grading', { brightness: 0.01, contrast: 1.1, saturation: 1.02, temperature: 2, vignette: 0.08 }],
  ['Fujifilm Eterna Soft Cinema', 'Muted pastel greens and delicate shadow lift', { brightness: 0.04, contrast: 0.98, saturation: 0.9, temperature: -4, vignette: 0.14 }],
  ['Fujifilm Velvia Vivid Landscape', 'Hyper-saturated nature blues and emerald foliage', { brightness: 0, contrast: 1.18, saturation: 1.42, temperature: 4, sharpen: 0.18 }],
  ['Kodak Vision3 500T Night', 'Tungsten-balanced cool shadows for night exteriors', { brightness: -0.06, contrast: 1.2, saturation: 1.08, temperature: -22, vignette: 0.3 }],
  ['Kodak Vision3 250D Daylight', 'Warm sunny analog emulsion for outdoor shoots', { brightness: 0.06, contrast: 1.12, saturation: 1.16, temperature: 18, vignette: 0.12 }],
  ['Kodak Portra 400 Editorial', 'Creamy highlights and soft warm editorial skin', { brightness: 0.07, contrast: 1.04, saturation: 0.98, temperature: 14, vignette: 0.1 }],
  ['CineStill 800T Neon Halation', 'Electric urban night tones with cool cyan shadows', { brightness: -0.04, contrast: 1.24, saturation: 1.26, temperature: -26, hueRotateDeg: -8, vignette: 0.26 }],
  ['Ilford HP5 Silver Monochrome', 'Classic crisp black-and-white documentary contrast', { brightness: 0.02, contrast: 1.26, saturation: 0, grayscale: true, vignette: 0.22 }],
  ['Tri-X 400 Gritty Street B&W', 'Punchy high-contrast black-and-white street look', { brightness: -0.05, contrast: 1.46, saturation: 0, grayscale: true, sharpen: 0.3, vignette: 0.35 }],
  ['Platinum Matte Black & White', 'Silky low-contrast luxury monochrome', { brightness: 0.08, contrast: 0.96, saturation: 0, grayscale: true, vignette: 0.14 }],
  ['Nordic Winter Slate', 'Crisp desaturated glacial blues and clean whites', { brightness: 0.04, contrast: 1.14, saturation: 0.72, temperature: -28, vignette: 0.18 }],
  ['Mediterranean Summer Gold', 'Sun-drenched coastal warmth with lively turquoise', { brightness: 0.06, contrast: 1.12, saturation: 1.24, temperature: 24, vignette: 0.1 }],
  ['Tokyo Midnight Synth', 'Cool indigo shadows with electric magenta pop', { brightness: -0.05, contrast: 1.26, saturation: 1.34, temperature: -24, hueRotateDeg: 14, vignette: 0.3 }],
  ['Seoul Indie Pastel', 'Airy bright highlights and soft rose undertones', { brightness: 0.1, contrast: 0.96, saturation: 0.92, temperature: 8, hueRotateDeg: -4 }],
  ['Parisian Autumn Cafe', 'Cozy sepia warmth with understated film contrast', { brightness: 0.01, contrast: 1.1, saturation: 0.88, temperature: 22, sepia: 0.15, vignette: 0.24 }],
  ['London Fog Thriller', 'Moody overcast teal-gray grade for suspense edits', { brightness: -0.08, contrast: 1.22, saturation: 0.68, temperature: -18, vignette: 0.34 }],
  ['Desert Mirage Heat', 'Sun-baked ochre tones and bright desert contrast', { brightness: 0.08, contrast: 1.16, saturation: 1.14, temperature: 34, vignette: 0.18 }],
  ['Emerald Forest Mood', 'Rich deep woodland greens and shadowy atmosphere', { brightness: -0.05, contrast: 1.18, saturation: 1.06, temperature: -10, hueRotateDeg: -12, vignette: 0.26 }],
  ['Oceanic Deep Blue', 'Submerged cobalt blues for travel and marine footage', { brightness: -0.02, contrast: 1.16, saturation: 1.22, temperature: -30, hueRotateDeg: -6, vignette: 0.2 }],
  ['Sunset Rose Quartz', 'Dreamy magenta-amber twilight atmosphere', { brightness: 0.04, contrast: 1.08, saturation: 1.2, temperature: 20, hueRotateDeg: -14, vignette: 0.16 }],
  ['Tech Keynote Crisp White', 'Ultra-clean neutral corporate broadcast look', { brightness: 0.05, contrast: 1.12, saturation: 1.04, temperature: -4, sharpen: 0.24 }],
  ['Podcast Studio Cozy Warm', 'Inviting studio tungsten warmth with clear faces', { brightness: 0.03, contrast: 1.1, saturation: 1.06, temperature: 12, vignette: 0.16 }],
  ['Sports Arena High Energy', 'Punchy broadcast saturation and razor sharpness', { brightness: 0.04, contrast: 1.26, saturation: 1.3, temperature: 2, sharpen: 0.36 }],
  ['Music Video Chromatic Pop', 'Bold stylized music-video contrast and vibrant color', { brightness: 0, contrast: 1.32, saturation: 1.44, temperature: -8, hueRotateDeg: 8, vignette: 0.24 }],
  ['Lo-Fi Vintage Tape 1994', 'Warm nostalgic faded contrast with mellow colors', { brightness: 0.02, contrast: 0.92, saturation: 0.82, temperature: 18, blurPx: 0.4, vignette: 0.32 }],
  ['Super 8 Home Movie Glow', 'Soft amber nostalgia with gentle edge falloff', { brightness: 0.04, contrast: 1.02, saturation: 0.94, temperature: 28, sepia: 0.12, vignette: 0.36 }],
  ['Sci-Fi Clinical Cyan', 'Futuristic sterile cyan grade for tech & VFX shots', { brightness: -0.02, contrast: 1.24, saturation: 0.96, temperature: -34, vignette: 0.22 }],
  ['Horror Shadow Desat', 'Bone-chilling drained color and heavy dark corners', { brightness: -0.14, contrast: 1.38, saturation: 0.42, temperature: -16, vignette: 0.48 }],
  ['Luxury Fashion Editorial', 'Rich obsidian blacks and champagne skin highlights', { brightness: -0.02, contrast: 1.26, saturation: 0.9, temperature: 10, sharpen: 0.2, vignette: 0.22 }],
  ['Food & Culinary Appetite', 'Mouth-watering warm saturation and crisp texture', { brightness: 0.06, contrast: 1.16, saturation: 1.32, temperature: 16, sharpen: 0.26 }],
  ['Automotive Showroom Gloss', 'Metallic contrast punch with deep glossy shadows', { brightness: -0.02, contrast: 1.34, saturation: 1.12, temperature: -6, sharpen: 0.32, vignette: 0.24 }],
  ['Real Estate Bright Airy', 'Lifted bright interiors with clean natural whites', { brightness: 0.12, contrast: 1.04, saturation: 1.08, temperature: 4, sharpen: 0.16 }],
  ['Wedding Romantic Silk', 'Luminous soft highlights and timeless pastel warmth', { brightness: 0.08, contrast: 0.98, saturation: 0.96, temperature: 12, vignette: 0.12 }],
  ['Documentary Raw Truth', 'Unvarnished crisp journalism look with honest color', { brightness: 0, contrast: 1.14, saturation: 0.94, temperature: 0, sharpen: 0.18 }],
  ['Gaming RGB Vibrant', 'Electric saturation boost for gameplay highlights', { brightness: 0.02, contrast: 1.24, saturation: 1.48, temperature: -4, sharpen: 0.28 }],
  ['Cyber Acid Lime Tint', 'Stylized neon-green alternate color shift for EDM', { brightness: -0.02, contrast: 1.26, saturation: 1.36, hueRotateDeg: 42, vignette: 0.26 }],
  ['Ultraviolet Club Pulse', 'Deep violet nightlife look for concerts and DJ sets', { brightness: -0.06, contrast: 1.28, saturation: 1.38, temperature: -20, hueRotateDeg: -28, vignette: 0.3 }],
  ['Exposure Rescue +15%', 'Brightens underexposed footage cleanly', { brightness: 0.15 }],
  ['Exposure Pull −12%', 'Recovers overly bright highlights', { brightness: -0.12 }],
  ['Micro-Contrast Boost +15%', 'Adds crisp three-dimensional depth without clipping', { contrast: 1.15, sharpen: 0.15 }],
  ['Soft Matte Lift (−12% Contrast)', 'Creates a trendy faded film-matte look', { contrast: 0.88, brightness: 0.04 }],
  ['Rich Vibrance +25%', 'Boosts dull colors into lively social-ready visuals', { saturation: 1.25 }],
  ['Muted Editorial −25% Sat', 'Tames loud colors for refined storytelling', { saturation: 0.75 }],
  ['Crisp Clarity Sharpen (40%)', 'Enhances edge detail for soft camera lenses', { sharpen: 0.4 }],
  ['Soft Dream Diffusion (1.2px)', 'Adds gentle optical mist across highlights', { blurPx: 1.2, brightness: 0.04 }],
  ['Reset Color Grade to Neutral', 'Restores every color slider back to clean camera raw', { ...DEFAULT_VIDEO_COLOR_GRADE }],
];

const COLOR_PRO_DEFS = COLOR_PRO_SPEC.map(([name, description, patch]) => ({
  name,
  description,
  badge: 'LUT',
  payload: { kind: 'set-grade', patch },
}));

// ---------------------------------------------------------------------------
// 6. MOTION & CAMERA REFRAMING FX (50 tools: #951–#1000)
// ---------------------------------------------------------------------------
const CAMERA_FX_DEFS: Array<{
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}> = [
  { name: 'Reframe for YouTube Widescreen (16:9)', description: 'Locks Program Monitor and export to 16:9 Fill', badge: '16:9', payload: { kind: 'set-transform', patch: { targetAspect: '16:9', fitMode: 'cover' } } },
  { name: 'Reframe for TikTok / Reels / Shorts (9:16)', description: 'Instant vertical 9:16 full-bleed framing', badge: '9:16', payload: { kind: 'set-transform', patch: { targetAspect: '9:16', fitMode: 'cover' } } },
  { name: 'Reframe for Instagram Feed Portrait (4:5)', description: 'Maximizes vertical screen space on Instagram feeds', badge: '4:5', payload: { kind: 'set-transform', patch: { targetAspect: '4:5', fitMode: 'cover' } } },
  { name: 'Reframe for Square Social Card (1:1)', description: 'Balanced 1:1 square crop for LinkedIn and X', badge: '1:1', payload: { kind: 'set-transform', patch: { targetAspect: '1:1', fitMode: 'cover' } } },
  { name: 'Reframe for Anamorphic Cinema (21:9)', description: 'Ultrawide theatrical scope framing for music videos', badge: '21:9', payload: { kind: 'set-transform', patch: { targetAspect: '21:9', fitMode: 'cover' } } },
  { name: 'Reframe for Classic Retro TV (4:3)', description: 'Nostalgic 4:3 academy / VHS music video framing', badge: '4:3', payload: { kind: 'set-transform', patch: { targetAspect: '4:3', fitMode: 'cover' } } },
  { name: 'Fit Mode: Cover (No Black Bars)', description: 'Fills the entire frame cleanly without letterboxing', badge: 'Cover', payload: { kind: 'set-transform', patch: { fitMode: 'cover' } } },
  { name: 'Fit Mode: Contain (Preserve Full Frame)', description: 'Displays the entire source video frame with letterbox', badge: 'Contain', payload: { kind: 'set-transform', patch: { fitMode: 'contain' } } },
  { name: 'Fit Mode: Overscan Edge Fill (106%)', description: 'Fills edge-to-edge cleanly while trimming sensor borders', badge: 'EdgeFill', payload: { kind: 'set-transform', patch: { fitMode: 'cover', zoomPct: 106 } } },
  ...[105, 110, 115, 120, 125, 130, 140, 150, 165, 180, 200, 225].map((z) => ({
    name: `Camera Punch-In Zoom ${z}%`,
    description: `Scales camera framing to ${z}% for dynamic jump-cut emphasis`,
    badge: `${z}%`,
    payload: { kind: 'set-transform', patch: { zoomPct: z } },
  })),
  { name: 'Rule of Thirds: Pan Left (−22%)', description: 'Positions subject on the left third for titles on the right', badge: 'Left 1/3', payload: { kind: 'set-transform', patch: { zoomPct: 125, panX: -22, panY: 0 } } },
  { name: 'Rule of Thirds: Pan Right (+22%)', description: 'Positions subject on the right third for graphics on the left', badge: 'Right 1/3', payload: { kind: 'set-transform', patch: { zoomPct: 125, panX: 22, panY: 0 } } },
  { name: 'Headroom Lift: Pan Up (−18%)', description: 'Raises vertical framing to focus on faces and upper action', badge: 'Pan Up', payload: { kind: 'set-transform', patch: { zoomPct: 122, panY: -18 } } },
  { name: 'Lower Action Focus: Pan Down (+18%)', description: 'Shifts framing lower for tabletop, hands, or product shots', badge: 'Pan Dn', payload: { kind: 'set-transform', patch: { zoomPct: 122, panY: 18 } } },
  { name: 'Corner Framing: Top-Left Focus', description: 'Zooms 135% toward the upper-left quadrant', badge: 'TL Zoom', payload: { kind: 'set-transform', patch: { zoomPct: 135, panX: -24, panY: -20 } } },
  { name: 'Corner Framing: Top-Right Focus', description: 'Zooms 135% toward the upper-right quadrant', badge: 'TR Zoom', payload: { kind: 'set-transform', patch: { zoomPct: 135, panX: 24, panY: -20 } } },
  { name: 'Corner Framing: Bottom-Left Focus', description: 'Zooms 135% toward the lower-left quadrant', badge: 'BL Zoom', payload: { kind: 'set-transform', patch: { zoomPct: 135, panX: -24, panY: 20 } } },
  { name: 'Corner Framing: Bottom-Right Focus', description: 'Zooms 135% toward the lower-right quadrant', badge: 'BR Zoom', payload: { kind: 'set-transform', patch: { zoomPct: 135, panX: 24, panY: 20 } } },
  { name: 'Extreme Detail Macro Zoom (250%)', description: 'Deep close-up punch-in for product or lyric emphasis', badge: 'Macro', payload: { kind: 'set-transform', patch: { zoomPct: 250, panX: 0, panY: 0 } } },
  { name: 'Center Pan Reset (0, 0)', description: 'Recenters horizontal and vertical pan offsets immediately', badge: 'Center', payload: { kind: 'set-transform', patch: { panX: 0, panY: 0 } } },
  { name: 'Mirror Horizontal Flip', description: 'Flips video left-to-right (ideal for fixing front-camera footage)', badge: 'Flip H', payload: { kind: 'toggle-flip', axis: 'h' } },
  { name: 'Flip Vertical (Upside Down)', description: 'Inverts video vertically for artistic reflections', badge: 'Flip V', payload: { kind: 'toggle-flip', axis: 'v' } },
  { name: 'Rotate 90° Clockwise', description: 'Fixes sideways vertical phone recordings in one click', badge: '+90°', payload: { kind: 'set-transform', patch: { rotateDeg: 90 } } },
  { name: 'Rotate 180° (Inverted Mount)', description: 'Corrects upside-down action camera or gimbal mounts', badge: '180°', payload: { kind: 'set-transform', patch: { rotateDeg: 180 } } },
  { name: 'Rotate 270° (90° Counter-Clockwise)', description: 'Rotates sideways landscape footage upright', badge: '270°', payload: { kind: 'set-transform', patch: { rotateDeg: 270 } } },
  { name: 'Rotate 0° (Level Upright)', description: 'Resets rotation angle back to standard 0°', badge: '0°', payload: { kind: 'set-transform', patch: { rotateDeg: 0 } } },
  { name: 'Subtle Interview Punch (112% Center)', description: 'Hides talking-head jump cuts naturally without jarring movement', badge: '112% Cut', payload: { kind: 'set-transform', patch: { zoomPct: 112, panX: 0, panY: -4 } } },
  { name: 'Talking Head A-Cam Framing (118%)', description: 'Tightens medium shot into confident studio close-up', badge: 'A-Cam', payload: { kind: 'set-transform', patch: { zoomPct: 118, panX: 0, panY: -6 } } },
  { name: 'Talking Head B-Cam Offset (132%)', description: 'Simulated second camera angle for two-cam interview edits', badge: 'B-Cam', payload: { kind: 'set-transform', patch: { zoomPct: 132, panX: 8, panY: -8 } } },
  { name: 'Vertical Shorts Speaker Left-Track', description: '9:16 crop tracking a subject positioned left of center', badge: '9:16 L', payload: { kind: 'set-transform', patch: { targetAspect: '9:16', fitMode: 'cover', zoomPct: 115, panX: -20, panY: 0 } } },
  { name: 'Vertical Shorts Speaker Right-Track', description: '9:16 crop tracking a subject positioned right of center', badge: '9:16 R', payload: { kind: 'set-transform', patch: { targetAspect: '9:16', fitMode: 'cover', zoomPct: 115, panX: 20, panY: 0 } } },
  { name: 'Square Product Hero Framing', description: '1:1 crop with 118% centered product focus', badge: '1:1 Hero', payload: { kind: 'set-transform', patch: { targetAspect: '1:1', fitMode: 'cover', zoomPct: 118, panX: 0, panY: 0 } } },
  { name: 'Cinema Scope Upper Sky Focus', description: '21:9 widescreen framing biased toward horizon/sky', badge: '21:9 Sky', payload: { kind: 'set-transform', patch: { targetAspect: '21:9', fitMode: 'cover', zoomPct: 110, panY: -16 } } },
  { name: 'Cinema Scope Ground / Road Focus', description: '21:9 widescreen framing biased toward foreground action', badge: '21:9 Low', payload: { kind: 'set-transform', patch: { targetAspect: '21:9', fitMode: 'cover', zoomPct: 110, panY: 16 } } },
  { name: 'Vlog Close-Up Reaction (145%)', description: 'Comedic or emphatic punch-in for vlog punchlines', badge: '145% Pop', payload: { kind: 'set-transform', patch: { zoomPct: 145, panX: 0, panY: -10 } } },
  { name: 'Screen-Share Top Bar Crop (108%)', description: 'Gently crops out browser tabs / taskbar edges on tutorials', badge: 'Clean UI', payload: { kind: 'set-transform', patch: { zoomPct: 108, panX: 0, panY: 6 } } },
  { name: 'Safe Overscan Guard (104%)', description: 'Removes black edge artifacts from vintage VHS / capture cards', badge: '104% Safe', payload: { kind: 'set-transform', patch: { zoomPct: 104, panX: 0, panY: 0 } } },
  { name: 'Music Performance Wide Framing (106%)', description: 'Subtle centered tightening for concert & stage shots', badge: '106% Stage', payload: { kind: 'set-transform', patch: { zoomPct: 106, panX: 0, panY: -3 } } },
  { name: 'Reset All Camera Framing & Zoom', description: 'Restores 16:9 aspect, 100% zoom, 0° rotation, and centered pan', badge: 'Reset Cam', payload: { kind: 'set-transform', patch: { ...DEFAULT_VIDEO_TRANSFORM } } },
];

// ---------------------------------------------------------------------------
// 7. AUDIO DUCKING & MIXING (50 tools: #1001–#1050)
// ---------------------------------------------------------------------------
const AUDIO_MIX_DEFS: Array<{
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}> = [
  ...[10, 25, 40, 50, 65, 75, 85, 100, 115, 125, 150, 175, 200].map((vol) => ({
    name: `Set Selected Clip Volume to ${vol}%`,
    description: `Adjusts active clip audio gain to ${vol}%${vol <= 30 ? ' (ideal under voiceover)' : vol > 100 ? ' (gain boost)' : ''}`,
    badge: `${vol}%`,
    payload: { kind: 'clip-vol', vol },
  })),
  ...[15, 25, 40, 60, 80, 100, 120, 150].map((vol) => ({
    name: `Batch Level All Clips to ${vol}%`,
    description: `Applies uniform ${vol}% audio gain across every clip on Track V1`,
    badge: `All ${vol}%`,
    payload: { kind: 'batch-vol', vol },
  })),
  { name: 'Voiceover Ducking: Soft Music Bed (22%)', description: 'Ducks all clip audio to 22% so narration cuts through cleanly', badge: 'Duck 22%', payload: { kind: 'batch-vol', vol: 22 } },
  { name: 'Voiceover Ducking: Subtle Ambience (12%)', description: 'Drops source room tone to 12% beneath studio soundtrack', badge: 'Duck 12%', payload: { kind: 'batch-vol', vol: 12 } },
  { name: 'Podcast Clarity Boost (135%)', description: 'Boosts quiet dialogue clips cleanly to 135%', badge: 'Vox +35%', payload: { kind: 'batch-vol', vol: 135 } },
  { name: 'Broadcast Dialogue Target (110%)', description: 'Consistent broadcast level for interviews and vlogs', badge: '110% Bcast', payload: { kind: 'batch-vol', vol: 110 } },
  { name: 'Mute Selected Clip Audio', description: 'Silences only the currently selected clip', badge: 'Mute Clip', payload: { kind: 'clip-mute', muted: true } },
  { name: 'Unmute Selected Clip Audio', description: 'Restores audio on the currently selected clip', badge: 'Unmute', payload: { kind: 'clip-mute', muted: false } },
  { name: 'Mute All Clips on Track V1', description: 'Silences all source camera audio (great for music videos)', badge: 'Mute All', payload: { kind: 'batch-mute', muted: true } },
  { name: 'Unmute All Clips on Track V1', description: 'Restores original audio on every clip on Track V1', badge: 'Unmute All', payload: { kind: 'batch-mute', muted: false } },
  { name: 'Swap Audio to VEXORA Studio Track', description: 'Replaces source video audio with your loaded VEXORA master track', badge: 'Studio Trk', payload: { kind: 'swap-studio-audio', enabled: true } },
  { name: 'Restore Source Video Audio Track', description: 'Switches audio output back to original video clip sound', badge: 'Src Audio', payload: { kind: 'swap-studio-audio', enabled: false } },
  ...[0.25, 0.5, 1.0, 1.5, 2.0, 3.0].map((sec) => ({
    name: `Audio & Video Fade-In ${sec}s`,
    description: `Sets smooth ${sec}-second fade-in on the active clip`,
    badge: `In ${sec}s`,
    payload: { kind: 'clip-fade', edge: 'in', sec },
  })),
  ...[0.25, 0.5, 1.0, 1.5, 2.0, 3.0].map((sec) => ({
    name: `Audio & Video Fade-Out ${sec}s`,
    description: `Sets smooth ${sec}-second fade-out on the active clip`,
    badge: `Out ${sec}s`,
    payload: { kind: 'clip-fade', edge: 'out', sec },
  })),
  { name: 'Apply Smooth 0.5s Bookend Fades to All Clips', description: 'Eliminates harsh audio pops at every cut with 0.5s fades', badge: '0.5s All', payload: { kind: 'batch-fade', inSec: 0.5, outSec: 0.5 } },
  { name: 'Apply Cinema 1.5s Fade In/Out on Sequence', description: 'Fades in the first clip and fades out the last clip cinematically', badge: '1.5s Book', payload: { kind: 'bookend-fade', sec: 1.5 } },
  { name: 'Apply Gentle 2.5s Outro Fade-Out', description: 'Creates a polished 2.5-second fade-out on the final clip', badge: '2.5s End', payload: { kind: 'outro-fade', sec: 2.5 } },
  { name: 'Clear All Clip Fades (Instant Cuts)', description: 'Removes fade-in and fade-out ramps from every clip', badge: 'No Fades', payload: { kind: 'batch-fade', inSec: 0, outSec: 0 } },
  { name: 'High-Fidelity 320kbps Export Audio', description: 'Sets export audio mastering bitrate to 320 kbps', badge: '320k', payload: { kind: 'export-audio', bitrate: 320, normalize: true } },
  { name: 'Streaming Broadcast −14 LUFS Loudness', description: 'Enables loudness normalization at 192 kbps for YouTube/Spotify', badge: '−14 LUFS', payload: { kind: 'export-audio', bitrate: 192, normalize: true } },
  { name: 'Compact Social Audio (128kbps)', description: 'Optimizes file size for messaging and quick social previews', badge: '128k', payload: { kind: 'export-audio', bitrate: 128, normalize: true } },
];

// ---------------------------------------------------------------------------
// 8. SUBTITLES, TITLES & MOTION GRAPHICS (50 tools: #1051–#1100)
// ---------------------------------------------------------------------------
const GRAPHICS_SPEC: ReadonlyArray<
  [string, string, Partial<VideoTitleOverlaySettings>]
> = [
  ['Lower-Third: Host Nameplate', 'Clean studio presenter lower-third on bottom left', { enabled: true, position: 'lower-third', templateId: 'title-lower-third', headline: 'HOST NAME', subtitle: 'VEXORA Studio Presenter', accentColor: '#31a8ff' }],
  ['Lower-Third: Guest Interview Card', 'Warm editorial guest credit banner', { enabled: true, position: 'lower-third', templateId: 'title-lower-third', headline: 'FEATURED GUEST', subtitle: 'Creative Director · Live Session', accentColor: '#f59e0b' }],
  ['Lower-Third: Music Track Credit', 'Now Playing song & artist corner slate', { enabled: true, position: 'bottom-right', templateId: 'title-lower-third', headline: 'NOW PLAYING', subtitle: 'Official Studio Master · 4K', accentColor: '#10b981' }],
  ['Lower-Third: Location Stamp', 'Clean travel documentary city & date banner', { enabled: true, position: 'lower-third', templateId: 'title-lower-third', headline: 'TOKYO, JAPAN', subtitle: '4K Documentary Reel', accentColor: '#38bdf8' }],
  ['Center Hero Title: Feature Film', 'Bold centered opening title card', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: 'A VEXORA ORIGINAL', subtitle: 'DIRECTED & EDITED IN STUDIO', accentColor: '#e2e8f0' }],
  ['Center Hero Title: Music Video', 'High-impact music video main title drop', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: 'OFFICIAL MUSIC VIDEO', subtitle: 'MASTERED IN 4K ULTRA HD', accentColor: '#ec4899' }],
  ['Center Hero Title: Episode Intro', 'YouTube / Podcast episode opener card', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: 'EPISODE 01', subtitle: 'BEHIND THE STUDIO SESSIONS', accentColor: '#31a8ff' }],
  ['Center Hero Title: Breaking Chapter', 'Clean chapter divider title slide', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: 'CHAPTER ONE', subtitle: 'THE BEGINNING', accentColor: '#f59e0b' }],
  ['Top Banner: Subscribe & Follow CTA', 'Non-intrusive top call-to-action header', { enabled: true, position: 'top', templateId: 'title-top-banner', headline: 'SUBSCRIBE FOR NEW RELEASES', subtitle: '@VEXORASTUDIO', accentColor: '#ef4444' }],
  ['Top Banner: Live Session Watermark', 'Crisp top broadcast session indicator', { enabled: true, position: 'top', templateId: 'title-top-banner', headline: 'LIVE STUDIO SESSION', subtitle: 'DIRECT MASTER FEED', accentColor: '#22c55e' }],
  ['Top Banner: Tutorial Step Header', 'Clear numbered step bar for how-to videos', { enabled: true, position: 'top', templateId: 'title-top-banner', headline: 'STEP 01 · TIMELINE SETUP', subtitle: 'MULTI-CLIP WORKFLOW', accentColor: '#38bdf8' }],
  ['End-Screen: Thanks for Watching', 'Polished centered closing thank-you card', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: 'THANKS FOR WATCHING', subtitle: 'LIKE · COMMENT · SUBSCRIBE', accentColor: '#31a8ff' }],
  ['End-Screen: Next Episode Teaser', 'Retention-focused next video callout', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: 'UP NEXT', subtitle: 'WATCH THE FULL ALBUM SESSION', accentColor: '#a855f7' }],
  ['End-Screen: Brand Sign-Off', 'Minimalist studio credit closing card', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: 'VEXORA STUDIO', subtitle: 'CREATED BY TRGVC', accentColor: '#e2e8f0' }],
  ['Promo Card: New Release Out Now', 'Bold album or single launch announcement', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: 'OUT NOW EVERYWHERE', subtitle: 'STREAMING ON ALL PLATFORMS', accentColor: '#10b981' }],
  ['Promo Card: Limited Launch Drop', 'High-contrast product launch headline', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: 'NEW COLLECTION', subtitle: 'AVAILABLE NOW', accentColor: '#f97316' }],
  ['Shorts Hook: Watch Till The End', 'High-retention vertical Shorts opener', { enabled: true, position: 'top', templateId: 'title-top-banner', headline: 'WAIT FOR THE DROP', subtitle: 'TURN SOUND ON', accentColor: '#facc15' }],
  ['Shorts Hook: 3 Pro Tips', 'Educational Reels / TikTok headline', { enabled: true, position: 'top', templateId: 'title-top-banner', headline: '3 PRO EDITING TIPS', subtitle: 'SAVE THIS VIDEO', accentColor: '#38bdf8' }],
  ['Podcast Quote Pull-Out', 'Clean centered pull-quote highlight card', { enabled: true, position: 'center', templateId: 'title-cinema-center', headline: '“QUALITY IS NEVER AN ACCIDENT.”', subtitle: 'PODCAST HIGHLIGHT CLIP', accentColor: '#f59e0b' }],
  ['Cinema Slate: Director Cut', 'Film clapperboard technical slate overlay', { enabled: true, position: 'lower-third', templateId: 'title-lower-third', headline: 'DIRECTOR’S CUT · TAKE 01', subtitle: '24FPS · REC.709 MASTER', accentColor: '#94a3b8', showTimecodeBurnIn: true }],
  ['Client Review Watermark + Timecode', 'Enables SMPTE timecode burn-in for client feedback notes', { enabled: true, position: 'top', templateId: 'title-top-banner', headline: 'CLIENT REVIEW DRAFT', subtitle: 'DO NOT DISTRIBUTE', accentColor: '#f59e0b', showTimecodeBurnIn: true }],
  ['Broadcast Safe Title Guides On', 'Displays Action-Safe & Title-Safe bounding rectangles', { showSafeGuides: true }],
  ['Broadcast Safe Title Guides Off', 'Hides framing guide lines for clean review', { showSafeGuides: false }],
  ['SMPTE Timecode Burn-In On', 'Burns live HH:MM:SS:FF timecode onto video preview & export', { showTimecodeBurnIn: true }],
  ['SMPTE Timecode Burn-In Off', 'Removes burned-in timecode stamp', { showTimecodeBurnIn: false }],
  ['Subtitle Position: Lower Third', 'Places caption/title graphics cleanly in lower third', { enabled: true, position: 'lower-third' }],
  ['Subtitle Position: Center Impact', 'Centers typography for bold vertical hooks', { enabled: true, position: 'center' }],
  ['Subtitle Position: Top Header', 'Anchors headline safely near the top margin', { enabled: true, position: 'top' }],
  ['Subtitle Position: Bottom-Right Corner', 'Anchors discreet credit badge in lower-right safe corner', { enabled: true, position: 'bottom-right' }],
  ['Title Style: Minimalist Clean Bar', 'Applies sleek studio bar lower-third layout', { enabled: true, templateId: 'title-lower-third', position: 'lower-third' }],
  ['Title Style: Cinema Feature Card', 'Applies theatrical full-center typography layout', { enabled: true, templateId: 'title-cinema-center', position: 'center' }],
  ['Title Style: Top Social Hook Banner', 'Applies high-retention top hook caption layout', { enabled: true, templateId: 'title-top-banner', position: 'top' }],
  ['Title Style: Broadcast Corner Tag', 'Applies crisp lower-right corner credit overlay', { enabled: true, templateId: 'title-corner-tag', position: 'bottom-right' }],
  ['Accent Palette: Studio Blue (#31a8ff)', 'Applies clean Adobe-style studio blue title accent', { enabled: true, accentColor: '#31a8ff' }],
  ['Accent Palette: Broadcast Amber (#f59e0b)', 'Warm golden highlight bar for interviews', { enabled: true, accentColor: '#f59e0b' }],
  ['Accent Palette: Emerald Mint (#10b981)', 'Fresh green accent for music & tech channels', { enabled: true, accentColor: '#10b981' }],
  ['Accent Palette: Crimson Alert (#ef4444)', 'High-urgency red accent for subscribe & breaking news', { enabled: true, accentColor: '#ef4444' }],
  ['Accent Palette: Electric Violet (#a855f7)', 'Creative purple accent for music & gaming', { enabled: true, accentColor: '#a855f7' }],
  ['Accent Palette: Pure Editorial White (#f8fafc)', 'Minimalist crisp white accent for luxury films', { enabled: true, accentColor: '#f8fafc' }],
  ['Accent Palette: Sunset Coral (#fb7185)', 'Lifestyle coral tone for vlogs and fashion', { enabled: true, accentColor: '#fb7185' }],
  ['Accent Palette: Cyan Laser (#22d3ee)', 'Crisp cyber-blue accent for EDM visualizers', { enabled: true, accentColor: '#22d3ee' }],
  ['Accent Palette: Warm Gold (#eab308)', 'Awards-show metallic gold accent', { enabled: true, accentColor: '#eab308' }],
  ['Accent Palette: Lime Energy (#84cc16)', 'Athletic neon-lime accent for sports edits', { enabled: true, accentColor: '#84cc16' }],
  ['News Ticker Style Bar', 'Compact broadcast lower-third news layout', { enabled: true, position: 'lower-third', headline: 'STUDIO UPDATE', subtitle: 'NEW TRACK PREMIERING THIS FRIDAY', accentColor: '#ef4444' }],
  ['Minimalist Date & Year Stamp', 'Clean archival date label in bottom corner', { enabled: true, position: 'bottom-right', headline: 'NOVEMBER 2026', subtitle: 'ARCHIVE EDITION', accentColor: '#cbd5e1' }],
  ['Lyric Karaoke Center Banner', 'Centers clean song line overlay on stage', { enabled: true, position: 'center', headline: 'FEEL THE FREQUENCY', subtitle: 'LIVE MIX', accentColor: '#38bdf8' }],
  ['Before / After Label Overlay', 'Clean top indicator for comparison showcases', { enabled: true, position: 'top', headline: 'COLOR GRADE COMPARISON', subtitle: 'RAW VS FINAL MASTER', accentColor: '#f59e0b' }],
  ['Enable Title Graphics Track', 'Turns Track T1 title overlay rendering ON', { enabled: true }],
  ['Hide Title Graphics Track', 'Turns Track T1 title overlay rendering OFF', { enabled: false }],
  ['Reset Titles & Guides to Default', 'Restores clean default title settings', { ...DEFAULT_VIDEO_TITLE_OVERLAY }],
];

const GRAPHICS_DEFS = GRAPHICS_SPEC.map(([name, description, patch]) => ({
  name,
  description,
  badge: 'GFX',
  payload: { kind: 'set-title', patch },
}));

// ---------------------------------------------------------------------------
// 9. ONE-CLICK WORKFLOW AUTOMATION RECIPES (50 tools: #1101–#1150)
// ---------------------------------------------------------------------------
const WORKFLOW_RECIPES: ReadonlyArray<{
  name: string;
  description: string;
  badge: string;
  aspect: VideoTransformSettings['targetAspect'];
  fps: VideoEditorExportOptions['fps'];
  width: number;
  height: number;
  formatId: VideoEditorFormatId;
  gradePatch: Partial<VideoColorGradeSettings>;
  trId: string;
  titleEnabled?: boolean;
  headline?: string;
  subtitle?: string;
}> = [
  { name: 'Recipe: YouTube 4K Vlog Master', description: '16:9 4K 30fps, warm commercial grade, cross dissolves & clean audio', badge: 'YT 4K', aspect: '16:9', fps: 30, width: 3840, height: 2160, formatId: 'mp4-h264', gradePatch: { brightness: 0.04, contrast: 1.12, saturation: 1.1, temperature: 8 }, trId: 'tr-cross-dissolve' },
  { name: 'Recipe: TikTok Viral Vertical 60fps', description: '9:16 1080p 60fps, punchy vibrant grade & whip transitions', badge: 'TikTok', aspect: '9:16', fps: 60, width: 1080, height: 1920, formatId: 'mp4-h264', gradePatch: { brightness: 0.03, contrast: 1.18, saturation: 1.24 }, trId: 'tr-whip-left' },
  { name: 'Recipe: Instagram Reels Aesthetic', description: '9:16 30fps, warm pastel editorial tone & smooth dissolves', badge: 'Reels', aspect: '9:16', fps: 30, width: 1080, height: 1920, formatId: 'mp4-h264', gradePatch: { brightness: 0.06, contrast: 1.05, saturation: 1.04, temperature: 14 }, trId: 'tr-cross-dissolve' },
  { name: 'Recipe: YouTube Shorts Fast Hook', description: '9:16 60fps, crisp contrast, zoom cuts & top hook title', badge: 'Shorts', aspect: '9:16', fps: 60, width: 1080, height: 1920, formatId: 'mp4-h264', gradePatch: { brightness: 0.02, contrast: 1.2, saturation: 1.18, sharpen: 0.2 }, trId: 'tr-zoom-in', titleEnabled: true, headline: 'WATCH THIS', subtitle: 'STUDIO HIGHLIGHT' },
  { name: 'Recipe: Cinema Feature Film 24fps', description: '21:9 anamorphic 4K 24fps, rich filmic curve & dip-to-black cuts', badge: 'Cinema', aspect: '21:9', fps: 24, width: 3840, height: 2160, formatId: 'mp4-hevc', gradePatch: { brightness: -0.04, contrast: 1.24, saturation: 0.98, temperature: 6, vignette: 0.26 }, trId: 'tr-dip-black' },
  { name: 'Recipe: Music Video Neon Master', description: '16:9 4K 30fps, moody midnight neon grade & flash cuts', badge: 'MusicVid', aspect: '16:9', fps: 30, width: 3840, height: 2160, formatId: 'mp4-h264', gradePatch: { brightness: -0.04, contrast: 1.28, saturation: 1.32, temperature: -16, vignette: 0.24 }, trId: 'tr-dip-white' },
  { name: 'Recipe: Podcast Video Episode', description: '16:9 1080p 30fps, cozy warm faces, clean cuts & lower-third', badge: 'Podcast', aspect: '16:9', fps: 30, width: 1920, height: 1080, formatId: 'mp4-h264', gradePatch: { brightness: 0.04, contrast: 1.08, saturation: 1.05, temperature: 10 }, trId: 'tr-cut', titleEnabled: true, headline: 'STUDIO PODCAST', subtitle: 'FULL EPISODE' },
  { name: 'Recipe: Gaming 60fps Highlight Reel', description: '16:9 1080p 60fps, vivid RGB boost & glitch cut transitions', badge: 'Gaming', aspect: '16:9', fps: 60, width: 1920, height: 1080, formatId: 'mp4-h264', gradePatch: { brightness: 0.02, contrast: 1.24, saturation: 1.4, sharpen: 0.26 }, trId: 'tr-glitch' },
  { name: 'Recipe: Documentary Clean Broadcast', description: '16:9 1080p 24fps, neutral journalism color & subtle dissolves', badge: 'Doc', aspect: '16:9', fps: 24, width: 1920, height: 1080, formatId: 'mov-prores', gradePatch: { brightness: 0, contrast: 1.12, saturation: 0.94, vignette: 0.12 }, trId: 'tr-cross-dissolve' },
  { name: 'Recipe: Wedding Romantic Film', description: '16:9 4K 24fps, soft luminous warmth & gentle fades', badge: 'Wedding', aspect: '16:9', fps: 24, width: 3840, height: 2160, formatId: 'mp4-hevc', gradePatch: { brightness: 0.08, contrast: 0.98, saturation: 0.98, temperature: 14, vignette: 0.14 }, trId: 'tr-cross-dissolve' },
  { name: 'Recipe: Product Launch Commercial', description: '16:9 4K 30fps, sharp glossy contrast & slide transitions', badge: 'Promo', aspect: '16:9', fps: 30, width: 3840, height: 2160, formatId: 'mp4-h264', gradePatch: { brightness: 0.02, contrast: 1.26, saturation: 1.14, sharpen: 0.28 }, trId: 'tr-slide-left' },
  { name: 'Recipe: LinkedIn Square Thought-Leader', description: '1:1 1080×1080 30fps, crisp keynote white & clean lower-third', badge: 'LinkedIn', aspect: '1:1', fps: 30, width: 1080, height: 1080, formatId: 'mp4-h264', gradePatch: { brightness: 0.05, contrast: 1.1, saturation: 1.04, temperature: -2 }, trId: 'tr-cut', titleEnabled: true, headline: 'KEY TAKEAWAY', subtitle: 'STUDIO INSIGHTS' },
  { name: 'Recipe: Instagram 4:5 Portrait Showcase', description: '4:5 vertical feed framing with editorial Portra color', badge: 'IG 4:5', aspect: '4:5', fps: 30, width: 1080, height: 1350, formatId: 'mp4-h264', gradePatch: { brightness: 0.06, contrast: 1.06, saturation: 1.02, temperature: 12 }, trId: 'tr-cross-dissolve' },
  { name: 'Recipe: Action Movie Trailer Cut', description: '21:9 24fps, high-drama teal/amber contrast & dip-to-black', badge: 'Trailer', aspect: '21:9', fps: 24, width: 3840, height: 2160, formatId: 'mp4-hevc', gradePatch: { brightness: -0.06, contrast: 1.34, saturation: 1.08, temperature: -10, vignette: 0.32 }, trId: 'tr-dip-black' },
  { name: 'Recipe: Retro VHS 90s Edit', description: '4:3 24fps, nostalgic faded tape grade & subtle vignette', badge: 'VHS 90s', aspect: '4:3', fps: 24, width: 1280, height: 960, formatId: 'mp4-h264', gradePatch: { brightness: 0.02, contrast: 0.92, saturation: 0.84, temperature: 18, vignette: 0.34 }, trId: 'tr-glitch' },
  { name: 'Recipe: Noir Monochrome Short', description: '16:9 24fps, dramatic black-and-white contrast & slow dissolves', badge: 'Noir', aspect: '16:9', fps: 24, width: 1920, height: 1080, formatId: 'mp4-h264', gradePatch: { brightness: -0.04, contrast: 1.38, saturation: 0, grayscale: true, vignette: 0.36 }, trId: 'tr-dip-black' },
  { name: 'Recipe: Travel Adventure 4K60', description: '16:9 4K 60fps, sunlit Mediterranean vivid color & whip cuts', badge: 'Travel', aspect: '16:9', fps: 60, width: 3840, height: 2160, formatId: 'mp4-hevc', gradePatch: { brightness: 0.06, contrast: 1.14, saturation: 1.28, temperature: 16 }, trId: 'tr-whip-left' },
  { name: 'Recipe: Real Estate Luxury Tour', description: '16:9 4K 30fps, bright airy interiors & smooth dissolves', badge: 'Estate', aspect: '16:9', fps: 30, width: 3840, height: 2160, formatId: 'mp4-h264', gradePatch: { brightness: 0.12, contrast: 1.04, saturation: 1.08, sharpen: 0.16 }, trId: 'tr-cross-dissolve' },
  { name: 'Recipe: Culinary Food Reel', description: '9:16 60fps, rich appetizing warmth & crisp micro-sharpen', badge: 'Food', aspect: '9:16', fps: 60, width: 1080, height: 1920, formatId: 'mp4-h264', gradePatch: { brightness: 0.06, contrast: 1.16, saturation: 1.32, temperature: 16, sharpen: 0.24 }, trId: 'tr-zoom-in' },
  { name: 'Recipe: Fitness & Sports Hype', description: '9:16 60fps, punchy arena contrast & energetic hard cuts', badge: 'Sports', aspect: '9:16', fps: 60, width: 1080, height: 1920, formatId: 'mp4-h264', gradePatch: { brightness: 0.02, contrast: 1.28, saturation: 1.26, sharpen: 0.32 }, trId: 'tr-whip-left' },
  { name: 'Recipe: Tutorial / Course Lesson', description: '16:9 1080p 30fps, ultra-clear neutral tone & step header', badge: 'Course', aspect: '16:9', fps: 30, width: 1920, height: 1080, formatId: 'mp4-h264', gradePatch: { brightness: 0.04, contrast: 1.1, saturation: 1.02, sharpen: 0.2 }, trId: 'tr-cut', titleEnabled: true, headline: 'LESSON 01', subtitle: 'WALKTHROUGH' },
  { name: 'Recipe: DJ Set / Concert Live', description: '16:9 1080p 60fps, deep ultraviolet club color & flash cuts', badge: 'DJ Live', aspect: '16:9', fps: 60, width: 1920, height: 1080, formatId: 'mp4-h264', gradePatch: { brightness: -0.06, contrast: 1.28, saturation: 1.36, temperature: -18, hueRotateDeg: -18 }, trId: 'tr-dip-white' },
  { name: 'Recipe: Fashion Lookbook Vertical', description: '9:16 24fps, luxury obsidian contrast & champagne skin', badge: 'Fashion', aspect: '9:16', fps: 24, width: 1080, height: 1920, formatId: 'mp4-hevc', gradePatch: { brightness: -0.01, contrast: 1.24, saturation: 0.92, temperature: 8, vignette: 0.2 }, trId: 'tr-cross-dissolve' },
  { name: 'Recipe: Automotive Rolling Shot', description: '21:9 60fps, metallic showroom gloss & sleek whip pans', badge: 'Auto', aspect: '21:9', fps: 60, width: 3840, height: 2160, formatId: 'mp4-hevc', gradePatch: { brightness: -0.02, contrast: 1.32, saturation: 1.14, temperature: -6, sharpen: 0.3 }, trId: 'tr-whip-left' },
  { name: 'Recipe: Animated Web GIF Teaser', description: '1:1 24fps lightweight loopable GIF delivery', badge: 'GIF Loop', aspect: '1:1', fps: 24, width: 1080, height: 1080, formatId: 'gif-hq', gradePatch: { brightness: 0.04, contrast: 1.16, saturation: 1.2 }, trId: 'tr-cut' },
];

const EXTRA_WORKFLOW_ACTIONS: ReadonlyArray<{
  name: string;
  description: string;
  badge: string;
  payload: Record<string, unknown>;
}> = [
  { name: 'Fast Client Rough-Cut Setup (50% Proxy + TC)', description: 'Enables 50% proxy speed and SMPTE timecode burn-in for review', badge: 'RoughCut', payload: { kind: 'macro-roughcut' } },
  { name: 'Final Master QC Mode (100% HD + Safe Guides)', description: 'Restores 100% monitor resolution and turns on broadcast safe guides', badge: 'QC Mode', payload: { kind: 'macro-qc' } },
  { name: 'One-Click Music Video Sync Setup', description: 'Mutes clip camera audio and swaps timeline to VEXORA studio track', badge: 'MV Sync', payload: { kind: 'macro-mv-sync' } },
  { name: 'Multi-Cam Podcast PiP Quick-Start', description: 'Adds a V2 guest split-screen layer and cozy studio grade', badge: '2-Cam', payload: { kind: 'macro-podcast-2cam' } },
  { name: 'Reaction Video Quick-Start (Corner Cam)', description: 'Adds bottom-right V2 Reaction Cam + 16:9 YouTube master setup', badge: 'Reaction', payload: { kind: 'macro-reaction' } },
  { name: 'Instant 3-Clip Montage Sandbox', description: 'Loads 3 demo clips, equalizes to 3s, and applies cross dissolves', badge: 'Sandbox', payload: { kind: 'macro-sandbox', clips: 3 } },
  { name: 'Instant 5-Clip Trailer Sandbox', description: 'Loads 5 clips, 21:9 scope framing, drama grade, and dip-to-black', badge: 'Trailer5', payload: { kind: 'macro-sandbox', clips: 5 } },
  { name: 'Tighten Edit: Shave 0.2s Off All Cuts', description: 'Removes dead air at every clip head and tail across V1', badge: 'Tighten', payload: { kind: 'macro-tighten', sec: 0.2 } },
  { name: 'Tighten Edit: Shave 0.5s Off All Cuts', description: 'Aggressive jump-cut cleanup trimming 0.5s from every clip boundary', badge: 'Snappy', payload: { kind: 'macro-tighten', sec: 0.5 } },
  { name: 'Beat-Sync Prep: Mark Every 2s + Snap On', description: 'Enables magnetic snap and drops rhythm markers every 2 seconds', badge: 'BeatPrep', payload: { kind: 'macro-beatprep', interval: 2 } },
  { name: 'Beat-Sync Prep: Mark Every 4s + Snap On', description: 'Enables magnetic snap and drops bar markers every 4 seconds', badge: 'BarPrep', payload: { kind: 'macro-beatprep', interval: 4 } },
  { name: 'Smooth Story Polish: Dissolves + 0.5s Fades', description: 'Adds cross dissolves and soft 0.5s audio fades across all clips', badge: 'Polish', payload: { kind: 'macro-polish' } },
  { name: 'Clean Slate: Reset Color, Transform & Titles', description: 'Resets visual styling while keeping your timeline clips intact', badge: 'Clean FX', payload: { kind: 'macro-clean-fx' } },
  { name: 'Export All Project Metadata (EDL + Chapters)', description: 'Downloads formatted YouTube chapter timestamps for your sequence', badge: 'Chapters', payload: { kind: 'export-chapters' } },
  { name: 'Export Premiere / Resolve EDL (.edl)', description: 'Downloads industry-standard CMX 3600 Edit Decision List', badge: 'EDL', payload: { kind: 'export-edl' } },
  { name: 'Export Final Cut Pro XML (.fcpxml)', description: 'Downloads Final Cut Pro timeline XML interchange file', badge: 'FCPXML', payload: { kind: 'export-fcpxml' } },
  { name: 'Export FFmpeg Render Command (.sh)', description: 'Downloads exact FFmpeg command-line script for batch automation', badge: 'CLI .sh', payload: { kind: 'export-cli' } },
  { name: 'Low-Power Laptop Editing Profile', description: 'Sets 25% proxy, 24fps preview cap, and skips overlays while playing', badge: 'Eco Edit', payload: { kind: 'macro-laptop' } },
  { name: 'Desktop Workstation 60fps Profile', description: 'Sets 100% monitor clarity, 60fps preview, and full VFX rendering', badge: 'Max Perf', payload: { kind: 'macro-workstation' } },
  { name: 'Auto-Focus First 15s Hook Loop', description: 'Sets 0–15s In/Out range, enables loop, and zooms timeline to 175%', badge: 'Hook15s', payload: { kind: 'macro-hook-loop', sec: 15 } },
  { name: 'Auto-Focus First 5s Intro Loop', description: 'Sets 0–5s In/Out range, enables loop, and zooms timeline to 250%', badge: 'Hook5s', payload: { kind: 'macro-hook-loop', sec: 5 } },
  { name: 'Broadcast Delivery Compliance Check', description: 'Turns on safe guides, −14 LUFS audio normalization & 1080p H.264', badge: 'Bcast OK', payload: { kind: 'macro-broadcast' } },
  { name: 'Archive Master Prep (ProRes 422 4K)', description: 'Configures lossless-grade MOV ProRes 422 4K with 320k audio', badge: 'Archive', payload: { kind: 'macro-archive' } },
  { name: 'Social Multi-Cut Prep (9:16 + 2s Beats)', description: 'Switches to vertical 9:16 and trims all clips to punchy 2s beats', badge: 'Social2s', payload: { kind: 'macro-social-2s' } },
  { name: 'Full Studio Factory Reset (Keep Clips)', description: 'Resets color, transform, titles, tracks, In/Out, and 100% zoom', badge: 'Reset', payload: { kind: 'macro-factory-reset' } },
];

const WORKFLOW_DEFS = [
  ...WORKFLOW_RECIPES.map((r) => ({
    name: r.name,
    description: r.description,
    badge: r.badge,
    payload: { kind: 'workflow-recipe', recipe: r },
  })),
  ...EXTRA_WORKFLOW_ACTIONS,
];

// ---------------------------------------------------------------------------
// 10. MULTI-PLATFORM EXPORT & DELIVERY PROFILES (50 tools: #1151–#1200)
// ---------------------------------------------------------------------------
const DELIVERY_PROFILES: ReadonlyArray<{
  name: string;
  description: string;
  badge: string;
  patch: Partial<VideoEditorExportOptions>;
}> = [
  { name: 'YouTube 4K UHD 60fps Master (45 Mbps)', description: 'Maximum YouTube 4K60 clarity with MP4 H.264', badge: 'YT 4K60', patch: { formatId: 'mp4-h264', width: 3840, height: 2160, fps: 60, bitrateMbps: 45 } },
  { name: 'YouTube 4K UHD 30fps Standard (35 Mbps)', description: 'Crisp 4K30 YouTube upload profile', badge: 'YT 4K30', patch: { formatId: 'mp4-h264', width: 3840, height: 2160, fps: 30, bitrateMbps: 35 } },
  { name: 'YouTube 1440p QHD 60fps (24 Mbps)', description: 'Triggers YouTube VP9 high-bitrate transcoding', badge: 'YT 1440p', patch: { formatId: 'mp4-h264', width: 2560, height: 1440, fps: 60, bitrateMbps: 24 } },
  { name: 'YouTube 1080p Full HD 60fps (16 Mbps)', description: 'Smooth 60fps Full HD YouTube delivery', badge: 'YT 1080', patch: { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 60, bitrateMbps: 16 } },
  { name: 'YouTube 1080p Cinema 24fps (12 Mbps)', description: 'Efficient 24fps Full HD upload', badge: 'YT 24p', patch: { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 24, bitrateMbps: 12 } },
  { name: 'TikTok Vertical 1080×1920 60fps (15 Mbps)', description: 'Optimal sharpness before TikTok server compression', badge: 'TikTok60', patch: { formatId: 'mp4-h264', width: 1080, height: 1920, fps: 60, bitrateMbps: 15 } },
  { name: 'TikTok Vertical 1080×1920 30fps (10 Mbps)', description: 'Fast-upload standard TikTok vertical spec', badge: 'TikTok30', patch: { formatId: 'mp4-h264', width: 1080, height: 1920, fps: 30, bitrateMbps: 10 } },
  { name: 'Instagram Reels 1080×1920 30fps (12 Mbps)', description: 'Avoids Instagram aggressive re-encoding', badge: 'IG Reels', patch: { formatId: 'mp4-h264', width: 1080, height: 1920, fps: 30, bitrateMbps: 12 } },
  { name: 'Instagram Story Quick Upload (8 Mbps)', description: 'Lightweight vertical H.264 for instant mobile posting', badge: 'IG Story', patch: { formatId: 'mp4-h264', width: 1080, height: 1920, fps: 30, bitrateMbps: 8 } },
  { name: 'Instagram Square 1080×1080 (10 Mbps)', description: 'Crisp 1:1 feed video master', badge: 'IG 1:1', patch: { formatId: 'mp4-h264', width: 1080, height: 1080, fps: 30, bitrateMbps: 10 } },
  { name: 'YouTube Shorts 1080×1920 60fps (18 Mbps)', description: 'High-bitrate vertical 60fps master for Shorts', badge: 'Shorts60', patch: { formatId: 'mp4-h264', width: 1080, height: 1920, fps: 60, bitrateMbps: 18 } },
  { name: 'X / Twitter 1080p 60fps Crisp (12 Mbps)', description: 'Clean H.264 profile tailored for X timeline playback', badge: 'X 60fps', patch: { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 60, bitrateMbps: 12 } },
  { name: 'LinkedIn 1080p Professional (10 Mbps)', description: 'Reliable corporate compatibility across desktop & mobile', badge: 'LinkedIn', patch: { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 30, bitrateMbps: 10 } },
  { name: 'Facebook Watch 1080p30 (10 Mbps)', description: 'Balanced bitrate for smooth Facebook streaming', badge: 'FB 1080', patch: { formatId: 'mp4-h264', width: 1920, height: 1080, fps: 30, bitrateMbps: 10 } },
  { name: 'Vimeo 4K HEVC Cinema Showcase (30 Mbps)', description: 'High-efficiency H.265 master for portfolio reels', badge: 'Vimeo 4K', patch: { formatId: 'mp4-hevc', width: 3840, height: 2160, fps: 24, bitrateMbps: 30 } },
  { name: 'Apple ProRes 422 4K24 Editing Master', description: 'Broadcast-grade MOV ProRes intermediate for DaVinci / Premiere', badge: 'ProRes4K', patch: { formatId: 'mov-prores', width: 3840, height: 2160, fps: 24, bitrateMbps: 110 } },
  { name: 'Apple ProRes 422 1080p30 Studio Master', description: 'Fast intra-frame MOV master for post-production handoff', badge: 'ProResHD', patch: { formatId: 'mov-prores', width: 1920, height: 1080, fps: 30, bitrateMbps: 85 } },
  { name: 'Apple QuickTime MOV Master 4K30', description: 'Native macOS / iOS QuickTime delivery with 24-bit PCM audio', badge: 'MOV 4K', patch: { formatId: 'mov-studio', width: 3840, height: 2160, fps: 30, bitrateMbps: 35 } },
  { name: 'HEVC / H.265 4K60 Space-Saver (24 Mbps)', description: 'Half the file size of H.264 at equal 4K visual fidelity', badge: 'HEVC 4K', patch: { formatId: 'mp4-hevc', width: 3840, height: 2160, fps: 60, bitrateMbps: 24 } },
  { name: 'HEVC / H.265 1080p30 Mobile Archive (8 Mbps)', description: 'Compact modern H.265 for phones and tablets', badge: 'HEVC HD', patch: { formatId: 'mp4-hevc', width: 1920, height: 1080, fps: 30, bitrateMbps: 8 } },
  { name: 'WebM VP9 1080p60 Web Embed (10 Mbps)', description: 'Royalty-free HTML5 website hero background video', badge: 'WebM 60', patch: { formatId: 'webm-vp9', width: 1920, height: 1080, fps: 60, bitrateMbps: 10 } },
  { name: 'WebM VP9 720p30 Ultra-Light Web Loop (4 Mbps)', description: 'Instant-loading landing page background loop', badge: 'WebM Lt', patch: { formatId: 'webm-vp9', width: 1280, height: 720, fps: 30, bitrateMbps: 4 } },
  { name: 'MP4 AV1 4K30 Next-Gen Compression (16 Mbps)', description: 'Cutting-edge AV1 codec for ultra-efficient 4K streaming', badge: 'AV1 4K', patch: { formatId: 'mp4-av1', width: 3840, height: 2160, fps: 30, bitrateMbps: 16 } },
  { name: 'MP4 AV1 1080p30 Tiny Streaming (5 Mbps)', description: 'Crystal-clear 1080p at ultra-low bandwidth', badge: 'AV1 HD', patch: { formatId: 'mp4-av1', width: 1920, height: 1080, fps: 30, bitrateMbps: 5 } },
  { name: 'Matroska MKV HEVC 4K Archival Master (40 Mbps)', description: 'Resilient open-source MKV + FLAC archival container', badge: 'MKV 4K', patch: { formatId: 'mkv-hevc', width: 3840, height: 2160, fps: 30, bitrateMbps: 40 } },
  { name: 'Matroska MKV H.264 1080p60 Recording Master', description: 'Reliable MKV container for long-form recordings', badge: 'MKV 60', patch: { formatId: 'mkv-h264', width: 1920, height: 1080, fps: 60, bitrateMbps: 18 } },
  { name: 'Broadcast MPEG-TS 1080p30 Live Feed', description: 'Standard television & streaming transport stream (.ts)', badge: 'MPEG-TS', patch: { formatId: 'ts-mpeg', width: 1920, height: 1080, fps: 30, bitrateMbps: 16 } },
  { name: 'Broadcast AVI MJPEG 1080p30 Windows Deck', description: 'Classic intra-frame AVI container for legacy players and signage', badge: 'AVI HD', patch: { formatId: 'avi-mjpeg', width: 1920, height: 1080, fps: 30, bitrateMbps: 42 } },
  { name: 'Animated WebP 1080p24 Crisp Social Loop', description: 'Modern transparent-capable animated WebP delivery', badge: 'WebP HD', patch: { formatId: 'webp-anim', width: 1080, height: 1080, fps: 24, bitrateMbps: 8 } },
  { name: 'QuickTime MOV Studio 1080p60 Master', description: 'High-bitrate QuickTime MOV with uncompressed PCM audio', badge: 'MOV 60', patch: { formatId: 'mov-studio', width: 1920, height: 1080, fps: 60, bitrateMbps: 35 } },
  { name: 'WebM VP9 4K30 Open-Source Cinema', description: 'Open-standard 4K VP9 + Opus web video export', badge: 'VP9 4K', patch: { formatId: 'webm-vp9', width: 3840, height: 2160, fps: 30, bitrateMbps: 22 } },
  { name: 'Discord / WhatsApp Under-10MB Compact', description: '720p 30fps 4 Mbps for effortless chat sharing', badge: 'Chat <10M', patch: { formatId: 'mp4-h264', width: 1280, height: 720, fps: 30, bitrateMbps: 4 } },
  { name: 'Email Attachment Ultra-Compact (3 Mbps)', description: 'Lightweight 720p 24fps draft for quick client emails', badge: 'Email', patch: { formatId: 'mp4-h264', width: 1280, height: 720, fps: 24, bitrateMbps: 3 } },
  { name: 'Animated GIF Smooth 24fps Reaction', description: 'Silky adaptive-palette GIF for socials & newsletters', badge: 'GIF 24p', patch: { formatId: 'gif-hq', width: 1080, height: 1080, fps: 24, bitrateMbps: 8 } },
  { name: 'Animated GIF Compact 720p Sticker', description: 'Compact looping GIF for fast web loading', badge: 'GIF 720', patch: { formatId: 'gif-hq', width: 1280, height: 720, fps: 24, bitrateMbps: 6 } },
  { name: 'Enable FFmpeg Hardware Deinterlace', description: 'Removes comb lines from broadcast & camcorder footage', badge: 'Deint', patch: { deinterlace: true } },
  { name: 'Disable Deinterlace (Progressive Source)', description: 'Skips deinterlace filter for faster progressive exports', badge: 'Prog', patch: { deinterlace: false } },
  { name: 'Enable Temporal Video Denoise', description: 'Cleans low-light sensor noise during final FFmpeg render', badge: 'Denoise', patch: { denoise: true } },
  { name: 'Disable Video Denoise (Fastest Render)', description: 'Keeps organic film grain and maximizes render throughput', badge: 'Raw Grain', patch: { denoise: false } },
  { name: 'Enable Optical Stabilization Guard', description: 'Smooths handheld camera micro-jitters on export', badge: 'Stabilize', patch: { stabilizeGuard: true } },
  { name: 'Disable Stabilization (Locked Tripod)', description: 'Avoids unwanted zoom crop on tripod or visualizer shots', badge: 'Tripod', patch: { stabilizeGuard: false } },
  { name: 'Enable Export Audio Fade Bookends (0.5s)', description: 'Adds clean 0.5s master audio fade-in and fade-out on export', badge: 'Fade 0.5s', patch: { audioFadeInSec: 0.5, audioFadeOutSec: 0.5 } },
  { name: 'Disable Export Audio Bookends (0s)', description: 'Preserves exact hard start/end audio cuts on final render', badge: 'Fade 0s', patch: { audioFadeInSec: 0, audioFadeOutSec: 0 } },
  { name: 'Set Cinema Cadence 24 fps', description: 'Locks output frame rate to classic 24 frames per second', badge: '24 fps', patch: { fps: 24 } },
  { name: 'Set Broadcast PAL 25 fps', description: 'Locks output frame rate to European 25 fps standard', badge: '25 fps', patch: { fps: 25 } },
  { name: 'Set Standard Web 30 fps', description: 'Locks output frame rate to universal 30 fps', badge: '30 fps', patch: { fps: 30 } },
  { name: 'Set Smooth Action 60 fps', description: 'Locks output frame rate to fluid 60 fps motion', badge: '60 fps', patch: { fps: 60 } },
  { name: 'Bitrate Boost: 50 Mbps Studio Master', description: 'Ultra-high bitrate ceiling for zero banding in dark gradients', badge: '50 Mbps', patch: { bitrateMbps: 50 } },
  { name: 'Bitrate Balance: 14 Mbps Smart HD', description: 'Optimal quality-to-size balance for 1080p sharing', badge: '14 Mbps', patch: { bitrateMbps: 14 } },
  { name: 'Reset Standard Full HD 1920×1080 30fps', description: 'Restores clean 1080p 30fps 18 Mbps universal master output', badge: '1080p', patch: { width: 1920, height: 1080, fps: 30, bitrateMbps: 18 } },
];

const DELIVERY_DEFS = DELIVERY_PROFILES.map((d) => ({
  name: d.name,
  description: d.description,
  badge: d.badge,
  payload: { kind: 'set-export', patch: d.patch },
}));

export const VIDEO_MASTER_500_FEATURES: readonly VideoMaster500Feature[] = [
  ...makeBatch('multiclip-editing', 701, 1, MULTICLIP_DEFS),
  ...makeBatch('broll-pip-layers', 751, 51, BROLL_DEFS),
  ...makeBatch('markers-chapters', 801, 101, MARKERS_DEFS),
  ...makeBatch('timeline-navigation', 851, 151, TIMELINE_NAV_DEFS),
  ...makeBatch('color-cinema-pro', 901, 201, COLOR_PRO_DEFS),
  ...makeBatch('motion-camera-fx', 951, 251, CAMERA_FX_DEFS),
  ...makeBatch('audio-ducking-mix', 1001, 301, AUDIO_MIX_DEFS),
  ...makeBatch('subtitles-graphics', 1051, 351, GRAPHICS_DEFS),
  ...makeBatch('workflow-automation', 1101, 401, WORKFLOW_DEFS),
  ...makeBatch('multi-export-delivery', 1151, 451, DELIVERY_DEFS),
];

export function filterVideoMaster500Features(
  category: VideoMaster500Category | 'all',
  query: string
): VideoMaster500Feature[] {
  const q = query.trim().toLowerCase();
  return VIDEO_MASTER_500_FEATURES.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.badge.toLowerCase().includes(q) ||
      String(item.number).includes(q)
    );
  });
}

const CLIP_PALETTE = ['#31a8ff', '#a855f7', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#f97316'];

export function executeVideoMaster500Feature(
  featureId: string,
  ctx: VideoMaster500ExecContext
): VideoMaster500ExecResult {
  const feat = VIDEO_MASTER_500_FEATURES.find((f) => f.id === featureId);
  if (!feat) {
    return { applied: false, summary: 'Tool not found.' };
  }
  const p = feat.payload;
  const kind = String(p.kind || '');
  const activeClip = ctx.clips.find((c) => c.id === ctx.selectedClipId) ?? ctx.clips[0];
  const totalDur = computeTimelineTotalDurationSec(ctx.clips);

  switch (kind) {
    case 'select-all':
      return {
        applied: true,
        nextSelectedClipIds: ctx.clips.map((c) => c.id),
        summary: `Selected all ${ctx.clips.length} clips on Track V1`,
      };

    case 'add-demo-pack': {
      const count = Number(p.count) || 3;
      const added: VideoClipItem[] = [];
      for (let i = 0; i < count; i += 1) {
        added.push(
          createVideoClip({
            id: `clip-pack-${Date.now()}-${i}`,
            name: `Studio Scene ${ctx.clips.length + i + 1}`,
            sourceKind: 'demo',
            fileIndex: 0,
            durationSec: 6 + (i % 3) * 2,
            colorIndex: ctx.clips.length + i,
          })
        );
      }
      return {
        applied: true,
        nextClips: [...ctx.clips, ...added],
        nextSelectedClipId: added[0].id,
        summary: `Added ${count} studio clips to Track V1 for multi-video editing`,
      };
    }

    case 'batch-transition': {
      const trId = String(p.trId || 'tr-cut');
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({ ...c, transitionInId: trId })),
        summary: `Applied ${feat.name} across ${ctx.clips.length} clips`,
      };
    }

    case 'equalize-dur': {
      const sec = Number(p.sec) || 2;
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({
          ...c,
          trimStartSec: 0,
          trimEndSec: Number(Math.min(c.sourceDurationSec, Math.max(0.25, sec * c.speed)).toFixed(3)),
        })),
        summary: `Equalized all ${ctx.clips.length} clips to ${sec}s pacing`,
      };
    }

    case 'reverse-order':
      return {
        applied: true,
        nextClips: [...ctx.clips].reverse(),
        summary: `Reversed sequence order across ${ctx.clips.length} clips`,
      };

    case 'interleave-order': {
      const evens = ctx.clips.filter((_, idx) => idx % 2 === 0);
      const odds = ctx.clips.filter((_, idx) => idx % 2 === 1);
      return {
        applied: true,
        nextClips: [...odds, ...evens],
        summary: `Shuffled multi-clip sequence order`,
      };
    }

    case 'sort-dur': {
      const dir = p.dir === 'desc' ? -1 : 1;
      const sorted = [...ctx.clips].sort(
        (a, b) =>
          ((a.trimEndSec - a.trimStartSec) / a.speed - (b.trimEndSec - b.trimStartSec) / b.speed) * dir
      );
      return {
        applied: true,
        nextClips: sorted,
        summary: `Sorted clips ${dir > 0 ? 'shortest to longest' : 'longest to shortest'}`,
      };
    }

    case 'sort-name':
      return {
        applied: true,
        nextClips: [...ctx.clips].sort((a, b) => a.name.localeCompare(b.name)),
        summary: `Sorted ${ctx.clips.length} clips alphabetically A–Z`,
      };

    case 'dup-sequence': {
      const clones = ctx.clips.map((c, idx) => ({
        ...c,
        id: `${c.id}-seq2-${idx}-${Date.now()}`,
        name: `${c.name} (Copy)`,
      }));
      return {
        applied: true,
        nextClips: [...ctx.clips, ...clones],
        summary: `Duplicated full sequence (${ctx.clips.length * 2} clips total)`,
      };
    }

    case 'move-clip-pos': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const rest = ctx.clips.filter((c) => c.id !== activeClip.id);
      const nextClips = p.pos === 'start' ? [activeClip, ...rest] : [...rest, activeClip];
      return {
        applied: true,
        nextClips,
        summary: `Moved "${activeClip.name}" to ${p.pos === 'start' ? 'start' : 'end'} of timeline`,
      };
    }

    case 'move-clip-dir': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const dir: -1 | 1 = Number(p.dir) < 0 ? -1 : 1;
      return {
        applied: true,
        nextClips: reorderVideoClip(ctx.clips, activeClip.id, dir),
        summary: `Moved "${activeClip.name}" ${dir < 0 ? 'earlier' : 'later'} on Track V1`,
      };
    }

    case 'batch-trim': {
      const edge = p.edge === 'in' ? 'in' : 'out';
      const delta = Number(p.delta) || 0;
      let next = [...ctx.clips];
      for (const c of ctx.clips) {
        next = trimClipEdge(next, c.id, edge, delta);
      }
      return {
        applied: true,
        nextClips: next,
        summary: `Applied ${feat.name} across ${ctx.clips.length} clips`,
      };
    }

    case 'reset-all-trims':
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({ ...c, trimStartSec: 0, trimEndSec: c.sourceDurationSec })),
        summary: `Restored full original bounds on all ${ctx.clips.length} clips`,
      };

    case 'split-parts': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const parts = Math.max(2, Number(p.parts) || 2);
      const span = activeClip.trimEndSec - activeClip.trimStartSec;
      const step = span / parts;
      if (step < 0.25) {
        return { applied: false, summary: 'Clip is too short to split into that many segments.' };
      }
      const replacements: VideoClipItem[] = [];
      for (let i = 0; i < parts; i += 1) {
        replacements.push({
          ...activeClip,
          id: i === 0 ? activeClip.id : `${activeClip.id}-p${i + 1}-${Date.now()}`,
          name: `${activeClip.name} (${i + 1}/${parts})`,
          trimStartSec: Number((activeClip.trimStartSec + i * step).toFixed(3)),
          trimEndSec: Number((activeClip.trimStartSec + (i + 1) * step).toFixed(3)),
          colorTag: CLIP_PALETTE[(i + 1) % CLIP_PALETTE.length],
        });
      }
      const nextClips = ctx.clips.flatMap((c) => (c.id === activeClip.id ? replacements : [c]));
      return {
        applied: true,
        nextClips,
        nextSelectedClipId: replacements[0].id,
        summary: `Split "${activeClip.name}" into ${parts} equal segments`,
      };
    }

    case 'split-playhead': {
      const res = splitVideoClipAtTimelineTime(
        ctx.clips,
        ctx.playheadSec,
        `clip-split-${Date.now()}`
      );
      if (!res.createdClipId) {
        return {
          applied: false,
          summary: 'Move playhead inside a clip (at least 0.25s from edges) to split.',
        };
      }
      return {
        applied: true,
        nextClips: res.clips,
        nextSelectedClipId: res.createdClipId,
        summary: `Split clip at ${ctx.playheadSec.toFixed(2)}s`,
      };
    }

    case 'dup-clip': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const times = Math.max(1, Number(p.times) || 1);
      let next = [...ctx.clips];
      let lastId = activeClip.id;
      for (let i = 0; i < times; i += 1) {
        const newId = `clip-dup-${Date.now()}-${i}`;
        next = duplicateVideoClip(next, lastId, newId);
        lastId = newId;
      }
      return {
        applied: true,
        nextClips: next,
        nextSelectedClipId: lastId,
        summary: `Duplicated "${activeClip.name}" ×${times + 1}`,
      };
    }

    case 'boomerang': {
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      const revId = `clip-boom-${Date.now()}`;
      const revClip: VideoClipItem = {
        ...activeClip,
        id: revId,
        name: `${activeClip.name} (Reverse)`,
        reversed: !activeClip.reversed,
        colorTag: '#f59e0b',
      };
      const idx = ctx.clips.findIndex((c) => c.id === activeClip.id);
      const next = [...ctx.clips];
      next.splice(idx + 1, 0, revClip);
      return {
        applied: true,
        nextClips: next,
        nextSelectedClipId: revId,
        summary: `Created forward + reverse boomerang pair for "${activeClip.name}"`,
      };
    }

    case 'batch-speed': {
      const speed = Number(p.speed) || 1;
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({ ...c, speed })),
        summary: `Set playback speed to ${speed}× across all ${ctx.clips.length} clips`,
      };
    }

    case 'batch-vfx': {
      const vfxId = String(p.vfxId || 'vfx-none');
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({ ...c, vfxId })),
        summary: `Applied ${feat.name} across ${ctx.clips.length} clips`,
      };
    }

    case 'recolor-clips':
      return {
        applied: true,
        nextClips: ctx.clips.map((c, idx) => ({
          ...c,
          colorTag: CLIP_PALETTE[idx % CLIP_PALETTE.length],
        })),
        summary: `Color-coded all ${ctx.clips.length} timeline clips`,
      };

    case 'solo-clip':
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      return {
        applied: true,
        nextClips: [activeClip],
        nextSelectedClipId: activeClip.id,
        nextPlayheadSec: 0,
        summary: `Isolated "${activeClip.name}" as solo sequence`,
      };

    // ----- V2 B-Roll / PiP -----
    case 'add-broll': {
      const layout = (p.layout as BrollOverlayLayout) || 'pip-br';
      const dur = Number(p.dur) || 5;
      const opacity = Number(p.opacity) || 96;
      const scale = Number(p.scale) || 34;
      const label = String(p.label || `B-Roll ${ctx.brollClips.length + 1}`);
      const newOv: BrollOverlayClip = {
        id: `broll-${Date.now()}-${ctx.brollClips.length}`,
        name: label,
        sourceKind: activeClip?.sourceKind ?? 'demo',
        fileIndex: activeClip?.fileIndex ?? 0,
        startSec: Number(ctx.playheadSec.toFixed(2)),
        durationSec: dur,
        layout,
        opacityPct: opacity,
        scalePct: scale,
        colorTag: '#a855f7',
      };
      return {
        applied: true,
        nextBrollClips: [...ctx.brollClips, newOv],
        summary: `Added "${label}" on Track V2 (${layout}) at ${newOv.startSec.toFixed(1)}s`,
      };
    }

    case 'set-broll-layout': {
      const layout = (p.layout as BrollOverlayLayout) || 'pip-br';
      if (ctx.brollClips.length === 0) {
        const autoOv: BrollOverlayClip = {
          id: `broll-${Date.now()}`,
          name: 'B-Roll Overlay 1',
          sourceKind: activeClip?.sourceKind ?? 'demo',
          fileIndex: activeClip?.fileIndex ?? 0,
          startSec: Number(ctx.playheadSec.toFixed(2)),
          durationSec: 5,
          layout,
          opacityPct: layout === 'full-blend' ? 55 : 96,
          scalePct: 34,
          colorTag: '#a855f7',
        };
        return {
          applied: true,
          nextBrollClips: [autoOv],
          summary: `Created V2 B-Roll overlay with ${layout} layout`,
        };
      }
      const next = ctx.brollClips.map((ov, idx) =>
        idx === ctx.brollClips.length - 1 ? { ...ov, layout } : ov
      );
      return {
        applied: true,
        nextBrollClips: next,
        summary: `Switched V2 overlay layout to ${layout}`,
      };
    }

    case 'set-broll-scale': {
      const scalePct = clamp(Number(p.scale) || 34, 18, 65);
      const list =
        ctx.brollClips.length > 0
          ? ctx.brollClips.map((ov, idx) =>
              idx === ctx.brollClips.length - 1 ? { ...ov, scalePct } : ov
            )
          : [
              {
                id: `broll-${Date.now()}`,
                name: 'PiP Overlay',
                sourceKind: activeClip?.sourceKind ?? 'demo',
                fileIndex: activeClip?.fileIndex ?? 0,
                startSec: Number(ctx.playheadSec.toFixed(2)),
                durationSec: 5,
                layout: 'pip-br' as BrollOverlayLayout,
                opacityPct: 96,
                scalePct,
                colorTag: '#a855f7',
              },
            ];
      return {
        applied: true,
        nextBrollClips: list,
        summary: `Set Track V2 PiP size to ${scalePct}%`,
      };
    }

    case 'set-broll-opacity': {
      const opacityPct = clamp(Number(p.opacity) || 90, 10, 100);
      const list =
        ctx.brollClips.length > 0
          ? ctx.brollClips.map((ov, idx) =>
              idx === ctx.brollClips.length - 1 ? { ...ov, opacityPct } : ov
            )
          : [
              {
                id: `broll-${Date.now()}`,
                name: 'Blended B-Roll',
                sourceKind: activeClip?.sourceKind ?? 'demo',
                fileIndex: activeClip?.fileIndex ?? 0,
                startSec: Number(ctx.playheadSec.toFixed(2)),
                durationSec: 5,
                layout: 'full-blend' as BrollOverlayLayout,
                opacityPct,
                scalePct: 35,
                colorTag: '#a855f7',
              },
            ];
      return {
        applied: true,
        nextBrollClips: list,
        summary: `Set Track V2 overlay opacity to ${opacityPct}%`,
      };
    }

    case 'set-broll-dur': {
      const durationSec = Math.max(1, Number(p.dur) || 5);
      if (ctx.brollClips.length === 0) {
        return {
          applied: true,
          nextBrollClips: [
            {
              id: `broll-${Date.now()}`,
              name: `B-Roll (${durationSec}s)`,
              sourceKind: activeClip?.sourceKind ?? 'demo',
              fileIndex: activeClip?.fileIndex ?? 0,
              startSec: Number(ctx.playheadSec.toFixed(2)),
              durationSec,
              layout: 'pip-br',
              opacityPct: 96,
              scalePct: 34,
              colorTag: '#a855f7',
            },
          ],
          summary: `Added ${durationSec}s V2 B-Roll overlay`,
        };
      }
      return {
        applied: true,
        nextBrollClips: ctx.brollClips.map((ov, idx) =>
          idx === ctx.brollClips.length - 1 ? { ...ov, durationSec } : ov
        ),
        summary: `Resized active V2 overlay to ${durationSec}s`,
      };
    }

    case 'move-broll-playhead':
    case 'move-broll-zero':
    case 'nudge-broll': {
      if (ctx.brollClips.length === 0) {
        return { applied: false, summary: 'Add a V2 B-Roll overlay first.' };
      }
      const next = ctx.brollClips.map((ov, idx) => {
        if (idx !== ctx.brollClips.length - 1) return ov;
        const startSec =
          kind === 'move-broll-zero'
            ? 0
            : kind === 'move-broll-playhead'
              ? Number(ctx.playheadSec.toFixed(2))
              : Number(Math.max(0, ov.startSec + Number(p.delta || 0)).toFixed(2));
        return { ...ov, startSec };
      });
      return {
        applied: true,
        nextBrollClips: next,
        summary: `Updated V2 B-Roll start timing`,
      };
    }

    case 'dup-broll': {
      if (ctx.brollClips.length === 0) {
        return { applied: false, summary: 'No V2 overlay to duplicate.' };
      }
      const last = ctx.brollClips[ctx.brollClips.length - 1];
      const clone: BrollOverlayClip = {
        ...last,
        id: `broll-dup-${Date.now()}`,
        name: `${last.name} (Copy)`,
        startSec: Number((last.startSec + last.durationSec + 0.5).toFixed(2)),
      };
      return {
        applied: true,
        nextBrollClips: [...ctx.brollClips, clone],
        summary: `Duplicated V2 overlay "${last.name}"`,
      };
    }

    case 'clear-broll':
      return {
        applied: true,
        nextBrollClips: [],
        summary: 'Cleared all V2 B-Roll overlays',
      };

    // ----- Markers & Chapters -----
    case 'add-marker': {
      const m: TimelineMarker = {
        id: `mk-${Date.now()}-${ctx.markers.length}`,
        timeSec: Number(ctx.playheadSec.toFixed(2)),
        label: String(p.label || 'Marker'),
        color: String(p.color || '#f59e0b'),
      };
      return {
        applied: true,
        nextMarkers: [...ctx.markers, m].sort((a, b) => a.timeSec - b.timeSec),
        summary: `Added "${m.label}" marker at ${m.timeSec.toFixed(2)}s`,
      };
    }

    case 'gen-markers-interval': {
      const step = Math.max(0.5, Number(p.interval) || 2);
      const generated: TimelineMarker[] = [];
      let idx = 1;
      for (let t = 0; t <= totalDur; t += step) {
        generated.push({
          id: `mk-grid-${idx}-${Date.now()}`,
          timeSec: Number(t.toFixed(2)),
          label: `Beat ${idx}`,
          color: '#38bdf8',
        });
        idx += 1;
      }
      return {
        applied: true,
        nextMarkers: generated,
        summary: `Generated ${generated.length} rhythm markers every ${step}s`,
      };
    }

    case 'mark-clip-cuts': {
      const slots = buildTimelineLayout(ctx.clips);
      const generated: TimelineMarker[] = slots.map((s, idx) => ({
        id: `mk-cut-${idx}-${Date.now()}`,
        timeSec: Number(s.timelineStartSec.toFixed(2)),
        label: `Cut ${idx + 1}: ${s.clip.name.slice(0, 14)}`,
        color: s.clip.colorTag,
      }));
      return {
        applied: true,
        nextMarkers: generated,
        summary: `Marked all ${generated.length} clip boundaries on ruler`,
      };
    }

    case 'gen-yt-chapters': {
      const count = Math.max(3, Number(p.count) || 4);
      const names = ['Intro', 'Hook & Setup', 'Main Feature', 'Key Highlights', 'Deep Dive', 'Outro'];
      const generated: TimelineMarker[] = [];
      for (let i = 0; i < count; i += 1) {
        generated.push({
          id: `mk-ch-${i}-${Date.now()}`,
          timeSec: Number(((totalDur / count) * i).toFixed(2)),
          label: names[i % names.length],
          color: CLIP_PALETTE[i % CLIP_PALETTE.length],
        });
      }
      return {
        applied: true,
        nextMarkers: generated,
        summary: `Created ${count}-chapter timeline structure`,
      };
    }

    case 'jump-marker': {
      const dir = Number(p.dir) < 0 ? -1 : 1;
      const sorted = [...ctx.markers].sort((a, b) => a.timeSec - b.timeSec);
      const target =
        dir > 0
          ? sorted.find((m) => m.timeSec > ctx.playheadSec + 0.05)
          : [...sorted].reverse().find((m) => m.timeSec < ctx.playheadSec - 0.05);
      if (!target) {
        return { applied: false, summary: 'No marker found in that direction.' };
      }
      return {
        applied: true,
        nextPlayheadSec: target.timeSec,
        summary: `Jumped playhead to marker "${target.label}" (${target.timeSec.toFixed(2)}s)`,
      };
    }

    case 'jump-marker-edge': {
      if (ctx.markers.length === 0) return { applied: false, summary: 'No markers on timeline.' };
      const sorted = [...ctx.markers].sort((a, b) => a.timeSec - b.timeSec);
      const target = p.edge === 'first' ? sorted[0] : sorted[sorted.length - 1];
      return {
        applied: true,
        nextPlayheadSec: target.timeSec,
        summary: `Jumped to "${target.label}" (${target.timeSec.toFixed(2)}s)`,
      };
    }

    case 'del-nearest-marker': {
      if (ctx.markers.length === 0) return { applied: false, summary: 'No markers to remove.' };
      let closestIdx = 0;
      let bestDist = Infinity;
      ctx.markers.forEach((m, idx) => {
        const d = Math.abs(m.timeSec - ctx.playheadSec);
        if (d < bestDist) {
          bestDist = d;
          closestIdx = idx;
        }
      });
      const removed = ctx.markers[closestIdx];
      return {
        applied: true,
        nextMarkers: ctx.markers.filter((_, i) => i !== closestIdx),
        summary: `Removed marker "${removed.label}"`,
      };
    }

    case 'clean-markers': {
      const sorted = [...ctx.markers].sort((a, b) => a.timeSec - b.timeSec);
      const deduped: TimelineMarker[] = [];
      for (const m of sorted) {
        if (deduped.length === 0 || Math.abs(m.timeSec - deduped[deduped.length - 1].timeSec) >= 0.2) {
          deduped.push(m);
        }
      }
      return {
        applied: true,
        nextMarkers: deduped,
        summary: `Cleaned markers (${deduped.length} remaining)`,
      };
    }

    case 'export-chapters':
      return {
        applied: true,
        downloadFile: {
          filename: 'vexora-youtube-chapters.txt',
          content: exportMarkersAsChaptersText(ctx.markers),
          mime: 'text/plain',
        },
        summary: `Exported YouTube chapters (${ctx.markers.length} markers)`,
      };

    case 'clear-markers':
      return { applied: true, nextMarkers: [], summary: 'Cleared all timeline markers' };

    // ----- Timeline Navigation & Track Controls -----
    case 'set-tool': {
      const mode: TimelineToolMode = p.mode === 'razor' ? 'razor' : 'select';
      return {
        applied: true,
        nextToolMode: mode,
        summary: mode === 'razor' ? 'Razor Split Tool active — click any clip to split' : 'Select Tool active',
      };
    }

    case 'set-snap':
      return {
        applied: true,
        nextSnapEnabled: Boolean(p.enabled),
        summary: `Magnetic timeline snapping ${p.enabled ? 'enabled' : 'disabled'}`,
      };

    case 'set-zoom':
      return {
        applied: true,
        nextTimelineZoomPct: clamp(Number(p.zoom) || 100, 50, 400),
        summary: `Timeline zoom set to ${clamp(Number(p.zoom) || 100, 50, 400)}%`,
      };

    case 'delta-zoom': {
      const next = clamp(ctx.timelineZoomPct + Number(p.delta || 0), 50, 400);
      return {
        applied: true,
        nextTimelineZoomPct: next,
        summary: `Timeline zoom adjusted to ${next}%`,
      };
    }

    case 'set-inout': {
      const edge = p.edge === 'in' ? 'in' : 'out';
      const nextInOut: TimelineInOutRange =
        edge === 'in'
          ? { inSec: Number(ctx.playheadSec.toFixed(2)), outSec: ctx.inOut.outSec }
          : { inSec: ctx.inOut.inSec, outSec: Number(ctx.playheadSec.toFixed(2)) };
      return {
        applied: true,
        nextInOut,
        summary: `Set ${edge === 'in' ? 'In' : 'Out'} point at ${ctx.playheadSec.toFixed(2)}s`,
      };
    }

    case 'inout-clip': {
      const slots = buildTimelineLayout(ctx.clips);
      const slot = slots.find((s) => s.clip.id === activeClip?.id) ?? slots[0];
      if (!slot) return { applied: false, summary: 'No clip available.' };
      return {
        applied: true,
        nextInOut: {
          inSec: Number(slot.timelineStartSec.toFixed(2)),
          outSec: Number(slot.timelineEndSec.toFixed(2)),
        },
        summary: `Set In/Out loop range around "${slot.clip.name}"`,
      };
    }

    case 'inout-preset': {
      const inSec = Number(p.inSec) || 0;
      const outSec = Math.min(totalDur, Number(p.outSec) || totalDur);
      return {
        applied: true,
        nextInOut: { inSec, outSec: Number(outSec.toFixed(2)) },
        nextPlayheadSec: inSec,
        summary: `Set In/Out range ${inSec.toFixed(1)}s → ${outSec.toFixed(1)}s`,
      };
    }

    case 'inout-clear':
      return { applied: true, nextInOut: { inSec: null, outSec: null }, summary: 'Cleared In/Out range' };

    case 'seek': {
      const nextSec = p.mode === 'start' ? 0 : p.mode === 'mid' ? totalDur * 0.5 : totalDur;
      return {
        applied: true,
        nextPlayheadSec: Number(nextSec.toFixed(3)),
        summary: `Moved playhead to ${nextSec.toFixed(2)}s`,
      };
    }

    case 'seek-delta': {
      const nextSec = clamp(ctx.playheadSec + Number(p.delta || 0), 0, totalDur);
      return {
        applied: true,
        nextPlayheadSec: Number(nextSec.toFixed(3)),
        summary: `Playhead at ${nextSec.toFixed(2)}s`,
      };
    }

    case 'seek-cut': {
      const slots = buildTimelineLayout(ctx.clips);
      const dir = Number(p.dir) < 0 ? -1 : 1;
      const boundaries = Array.from(
        new Set(slots.flatMap((s) => [s.timelineStartSec, s.timelineEndSec]))
      ).sort((a, b) => a - b);
      const target =
        dir > 0
          ? boundaries.find((t) => t > ctx.playheadSec + 0.05) ?? totalDur
          : [...boundaries].reverse().find((t) => t < ctx.playheadSec - 0.05) ?? 0;
      return {
        applied: true,
        nextPlayheadSec: Number(target.toFixed(3)),
        summary: `Jumped playhead to cut at ${target.toFixed(2)}s`,
      };
    }

    case 'toggle-track': {
      const trackId = p.trackId as TimelineTrackId;
      const prop = p.prop as 'visible' | 'muted' | 'locked' | 'solo';
      const nextTracks = ctx.tracks.map((tr) =>
        tr.id === trackId ? { ...tr, [prop]: !tr[prop] } : tr
      );
      return {
        applied: true,
        nextTracks,
        summary: `Toggled ${trackId.toUpperCase()} ${prop}`,
      };
    }

    case 'reset-tracks':
      return {
        applied: true,
        nextTracks: DEFAULT_TIMELINE_TRACKS.map((t) => ({ ...t })),
        summary: 'Unlocked and enabled all timeline tracks',
      };

    case 'toggle-loop':
      return {
        applied: true,
        nextPerfConfig: { ...ctx.perfConfig, autoLoopPreview: !ctx.perfConfig.autoLoopPreview },
        summary: `Auto-loop playback ${!ctx.perfConfig.autoLoopPreview ? 'enabled' : 'disabled'}`,
      };

    case 'set-proxy':
      return {
        applied: true,
        nextPerfConfig: {
          ...ctx.perfConfig,
          previewScale: (p.scale as 1 | 0.5 | 0.25) ?? 1,
          previewFpsCap: (p.fps as 15 | 24 | 30 | 60) ?? 30,
        },
        summary: `Live preview set to ${Math.round(Number(p.scale || 1) * 100)}% proxy · ${p.fps}fps`,
      };

    case 'set-bypass':
      return {
        applied: true,
        nextPerfConfig: {
          ...ctx.perfConfig,
          bypassColorPreview: Boolean(p.color),
          bypassVfxPreview: Boolean(p.vfx),
        },
        summary: p.color ? 'Bypassed preview Color/VFX for fastest scrubbing' : 'Restored full live Color & VFX preview',
      };

    case 'toggle-hud':
      return {
        applied: true,
        nextPerfConfig: { ...ctx.perfConfig, showPerfHud: !ctx.perfConfig.showPerfHud },
        summary: `Preview performance HUD ${!ctx.perfConfig.showPerfHud ? 'shown' : 'hidden'}`,
      };

    case 'select-adj': {
      if (ctx.clips.length === 0) return { applied: false, summary: 'No clips on timeline.' };
      const idx = Math.max(0, ctx.clips.findIndex((c) => c.id === ctx.selectedClipId));
      const nextIdx = (idx + (Number(p.dir) < 0 ? -1 : 1) + ctx.clips.length) % ctx.clips.length;
      const target = ctx.clips[nextIdx];
      return {
        applied: true,
        nextSelectedClipId: target.id,
        summary: `Selected "${target.name}"`,
      };
    }

    // ----- Color Pro -----
    case 'set-grade':
      return {
        applied: true,
        nextGrade: { ...ctx.grade, ...(p.patch as Partial<VideoColorGradeSettings>) },
        summary: `Applied #${feat.number} ${feat.name}`,
      };

    // ----- Camera FX -----
    case 'set-transform':
      return {
        applied: true,
        nextTransform: { ...ctx.transform, ...(p.patch as Partial<VideoTransformSettings>) },
        summary: `Applied #${feat.number} ${feat.name}`,
      };

    case 'toggle-flip':
      return {
        applied: true,
        nextTransform:
          p.axis === 'h'
            ? { ...ctx.transform, flipHorizontal: !ctx.transform.flipHorizontal }
            : { ...ctx.transform, flipVertical: !ctx.transform.flipVertical },
        summary: `Toggled ${p.axis === 'h' ? 'horizontal mirror' : 'vertical flip'}`,
      };

    // ----- Audio Mix -----
    case 'clip-vol':
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      return {
        applied: true,
        nextClips: ctx.clips.map((c) =>
          c.id === activeClip.id ? { ...c, volumePct: Number(p.vol) || 100, muted: false } : c
        ),
        summary: `Set "${activeClip.name}" audio gain to ${p.vol}%`,
      };

    case 'batch-vol':
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({ ...c, volumePct: Number(p.vol) || 100, muted: false })),
        summary: `Set all clips audio gain to ${p.vol}%`,
      };

    case 'clip-mute':
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      return {
        applied: true,
        nextClips: ctx.clips.map((c) =>
          c.id === activeClip.id ? { ...c, muted: Boolean(p.muted) } : c
        ),
        summary: `${p.muted ? 'Muted' : 'Unmuted'} "${activeClip.name}"`,
      };

    case 'batch-mute':
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({ ...c, muted: Boolean(p.muted) })),
        summary: `${p.muted ? 'Muted' : 'Unmuted'} all ${ctx.clips.length} clips`,
      };

    case 'swap-studio-audio':
      return {
        applied: true,
        nextExportOptions: { ...ctx.exportOptions, replaceWithStudioAudio: Boolean(p.enabled) },
        summary: p.enabled ? 'Synced video timeline to VEXORA Studio Audio Track' : 'Restored original video source audio',
      };

    case 'clip-fade':
      if (!activeClip) return { applied: false, summary: 'No clip selected.' };
      return {
        applied: true,
        nextClips: ctx.clips.map((c) =>
          c.id === activeClip.id
            ? p.edge === 'in'
              ? { ...c, fadeInSec: Number(p.sec) || 0 }
              : { ...c, fadeOutSec: Number(p.sec) || 0 }
            : c
        ),
        summary: `Set ${p.edge === 'in' ? 'fade-in' : 'fade-out'} to ${p.sec}s on "${activeClip.name}"`,
      };

    case 'batch-fade':
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({
          ...c,
          fadeInSec: Number(p.inSec) || 0,
          fadeOutSec: Number(p.outSec) || 0,
        })),
        summary: `Applied fade ramps across all ${ctx.clips.length} clips`,
      };

    case 'bookend-fade': {
      const sec = Number(p.sec) || 1.5;
      return {
        applied: true,
        nextClips: ctx.clips.map((c, idx) => ({
          ...c,
          fadeInSec: idx === 0 ? sec : c.fadeInSec,
          fadeOutSec: idx === ctx.clips.length - 1 ? sec : c.fadeOutSec,
        })),
        summary: `Added ${sec}s bookend fade-in and fade-out to sequence`,
      };
    }

    case 'outro-fade': {
      const sec = Number(p.sec) || 2.5;
      return {
        applied: true,
        nextClips: ctx.clips.map((c, idx) =>
          idx === ctx.clips.length - 1 ? { ...c, fadeOutSec: sec } : c
        ),
        summary: `Applied ${sec}s closing fade-out on final clip`,
      };
    }

    case 'export-audio':
      return {
        applied: true,
        nextExportOptions: {
          ...ctx.exportOptions,
          audioFadeInSec: Boolean(p.normalize) ? 0.25 : 0,
          audioFadeOutSec: Boolean(p.normalize) ? 0.5 : 0,
          bitrateMbps: Number(p.bitrate) >= 320 ? Math.max(ctx.exportOptions.bitrateMbps, 24) : ctx.exportOptions.bitrateMbps,
        },
        summary: `Configured studio export audio profile (${p.bitrate} kbps target)`,
      };

    // ----- Subtitles & Graphics -----
    case 'set-title':
      return {
        applied: true,
        nextTitleOverlay: { ...ctx.titleOverlay, ...(p.patch as Partial<VideoTitleOverlaySettings>) },
        summary: `Applied #${feat.number} ${feat.name}`,
      };

    // ----- Workflow Automation Recipes & Macros -----
    case 'workflow-recipe': {
      const r = p.recipe as (typeof WORKFLOW_RECIPES)[number];
      return {
        applied: true,
        nextTransform: { ...ctx.transform, targetAspect: r.aspect, fitMode: 'cover' },
        nextGrade: { ...DEFAULT_VIDEO_COLOR_GRADE, ...r.gradePatch },
        nextClips: ctx.clips.map((c) => ({ ...c, transitionInId: r.trId })),
        nextExportOptions: {
          ...ctx.exportOptions,
          formatId: r.formatId,
          width: r.width,
          height: r.height,
          fps: r.fps,
        },
        nextTitleOverlay: r.titleEnabled
          ? {
              ...ctx.titleOverlay,
              enabled: true,
              headline: r.headline ?? ctx.titleOverlay.headline,
              subtitle: r.subtitle ?? ctx.titleOverlay.subtitle,
            }
          : ctx.titleOverlay,
        summary: `Applied complete workflow: ${r.name}`,
      };
    }

    case 'macro-roughcut':
      return {
        applied: true,
        nextPerfConfig: { ...ctx.perfConfig, previewScale: 0.5, previewFpsCap: 30 },
        nextTitleOverlay: { ...ctx.titleOverlay, showTimecodeBurnIn: true },
        summary: 'Activated Fast Rough-Cut Mode (50% Proxy + Timecode Burn-In)',
      };

    case 'macro-qc':
      return {
        applied: true,
        nextPerfConfig: { ...ctx.perfConfig, previewScale: 1, bypassColorPreview: false, bypassVfxPreview: false },
        nextTitleOverlay: { ...ctx.titleOverlay, showSafeGuides: true },
        summary: 'Activated Final Master QC Mode (100% Preview + Safe Guides)',
      };

    case 'macro-mv-sync':
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({ ...c, muted: true })),
        nextExportOptions: { ...ctx.exportOptions, replaceWithStudioAudio: true },
        summary: 'Muted source video clips & linked VEXORA Studio master soundtrack',
      };

    case 'macro-podcast-2cam':
      return {
        applied: true,
        nextBrollClips: [
          ...ctx.brollClips,
          {
            id: `broll-pod-${Date.now()}`,
            name: 'Guest Camera (V2)',
            sourceKind: activeClip?.sourceKind ?? 'demo',
            fileIndex: activeClip?.fileIndex ?? 0,
            startSec: 0,
            durationSec: Math.min(totalDur, 10),
            layout: 'split-right',
            opacityPct: 100,
            scalePct: 50,
            colorTag: '#a855f7',
          },
        ],
        nextGrade: { ...DEFAULT_VIDEO_COLOR_GRADE, brightness: 0.03, contrast: 1.1, temperature: 10 },
        summary: 'Configured 2-Cam Podcast split-screen on Track V2',
      };

    case 'macro-reaction':
      return {
        applied: true,
        nextBrollClips: [
          ...ctx.brollClips,
          {
            id: `broll-react-${Date.now()}`,
            name: 'Reaction Face-Cam',
            sourceKind: activeClip?.sourceKind ?? 'demo',
            fileIndex: activeClip?.fileIndex ?? 0,
            startSec: 0,
            durationSec: Math.min(totalDur, 10),
            layout: 'pip-br',
            opacityPct: 100,
            scalePct: 30,
            colorTag: '#10b981',
          },
        ],
        nextTransform: { ...ctx.transform, targetAspect: '16:9' },
        summary: 'Added Reaction Face-Cam Picture-in-Picture on Track V2',
      };

    case 'macro-sandbox': {
      const count = Number(p.clips) || 3;
      const nextClips: VideoClipItem[] = [];
      for (let i = 0; i < count; i += 1) {
        nextClips.push({
          ...createVideoClip({
            id: `clip-sb-${Date.now()}-${i}`,
            name: `Scene ${i + 1}`,
            sourceKind: 'demo',
            fileIndex: 0,
            durationSec: 4,
            colorIndex: i,
          }),
          transitionInId: count >= 5 ? 'tr-dip-black' : 'tr-cross-dissolve',
        });
      }
      return {
        applied: true,
        nextClips,
        nextSelectedClipId: nextClips[0].id,
        nextPlayheadSec: 0,
        nextTransform: count >= 5 ? { ...ctx.transform, targetAspect: '21:9' } : ctx.transform,
        summary: `Loaded ${count}-clip multi-video editing sandbox`,
      };
    }

    case 'macro-tighten': {
      const sec = Number(p.sec) || 0.2;
      let next = [...ctx.clips];
      for (const c of ctx.clips) {
        next = trimClipEdge(next, c.id, 'in', sec);
        next = trimClipEdge(next, c.id, 'out', -sec);
      }
      return {
        applied: true,
        nextClips: next,
        summary: `Tightened every clip by trimming ${sec}s off head & tail`,
      };
    }

    case 'macro-beatprep': {
      const step = Number(p.interval) || 2;
      const generated: TimelineMarker[] = [];
      let n = 1;
      for (let t = 0; t <= totalDur; t += step) {
        generated.push({ id: `mk-bp-${n}-${Date.now()}`, timeSec: Number(t.toFixed(2)), label: `Beat ${n}`, color: '#38bdf8' });
        n += 1;
      }
      return {
        applied: true,
        nextSnapEnabled: true,
        nextMarkers: generated,
        summary: `Enabled snap & generated ${generated.length} beat markers (${step}s)`,
      };
    }

    case 'macro-polish':
      return {
        applied: true,
        nextClips: ctx.clips.map((c) => ({
          ...c,
          transitionInId: 'tr-cross-dissolve',
          fadeInSec: 0.5,
          fadeOutSec: 0.5,
        })),
        summary: 'Applied smooth cross dissolves & 0.5s audio fades across all clips',
      };

    case 'macro-clean-fx':
      return {
        applied: true,
        nextGrade: { ...DEFAULT_VIDEO_COLOR_GRADE },
        nextTransform: { ...DEFAULT_VIDEO_TRANSFORM },
        nextTitleOverlay: { ...DEFAULT_VIDEO_TITLE_OVERLAY },
        summary: 'Reset color grade, framing, and titles to clean studio defaults',
      };

    case 'export-edl':
      return {
        applied: true,
        downloadFile: {
          filename: 'vexora-timeline.edl',
          content: exportVideoTimelineAsEdl(ctx.clips, 'VEXORA_PRO_TIMELINE', ctx.exportOptions.fps),
          mime: 'text/plain',
        },
        summary: 'Exported CMX 3600 EDL timeline file',
      };

    case 'export-fcpxml':
      return {
        applied: true,
        downloadFile: {
          filename: 'vexora-timeline.fcpxml',
          content: exportVideoTimelineAsFcpxml(
            ctx.clips,
            'VEXORA Pro Timeline',
            1920,
            1080,
            ctx.exportOptions.fps
          ),
          mime: 'application/xml',
        },
        summary: 'Exported Final Cut Pro XML (.fcpxml) file',
      };

    case 'export-cli':
      return {
        applied: true,
        downloadFile: {
          filename: 'vexora-ffmpeg-render.sh',
          content: `#!/usr/bin/env bash\n${buildVideoEditorCliPreview({
            clip: activeClip ?? ctx.clips[0],
            grade: ctx.grade,
            transform: ctx.transform,
            exportOptions: ctx.exportOptions,
          })}\n`,
          mime: 'text/x-shellscript',
        },
        summary: 'Exported FFmpeg automation script (.sh)',
      };

    case 'macro-laptop':
      return {
        applied: true,
        nextPerfConfig: {
          ...ctx.perfConfig,
          previewScale: 0.25,
          previewFpsCap: 24,
          skipOverlaysDuringPlay: true,
        },
        summary: 'Activated Low-Power Laptop Editing Profile (25% Proxy · 24fps)',
      };

    case 'macro-workstation':
      return {
        applied: true,
        nextPerfConfig: {
          ...ctx.perfConfig,
          previewScale: 1,
          previewFpsCap: 60,
          bypassColorPreview: false,
          bypassVfxPreview: false,
          skipOverlaysDuringPlay: false,
        },
        summary: 'Activated Workstation 60fps Full-Quality Profile',
      };

    case 'macro-hook-loop': {
      const sec = Math.min(totalDur, Number(p.sec) || 15);
      return {
        applied: true,
        nextInOut: { inSec: 0, outSec: Number(sec.toFixed(2)) },
        nextPlayheadSec: 0,
        nextTimelineZoomPct: sec <= 6 ? 250 : 175,
        nextPerfConfig: { ...ctx.perfConfig, autoLoopPreview: true },
        summary: `Locked loop focus on opening ${sec.toFixed(1)}s hook`,
      };
    }

    case 'macro-broadcast':
      return {
        applied: true,
        nextTitleOverlay: { ...ctx.titleOverlay, showSafeGuides: true },
        nextExportOptions: {
          ...ctx.exportOptions,
          formatId: 'mp4-h264',
          width: 1920,
          height: 1080,
          fps: 30,
          deinterlace: true,
        },
        summary: 'Applied Broadcast Compliance (Safe Guides + 1080p + Deinterlace)',
      };

    case 'macro-archive':
      return {
        applied: true,
        nextExportOptions: {
          ...ctx.exportOptions,
          formatId: 'mov-prores',
          width: 3840,
          height: 2160,
          fps: 24,
          bitrateMbps: 110,
        },
        summary: 'Configured ProRes 422 4K Archival Master export',
      };

    case 'macro-social-2s':
      return {
        applied: true,
        nextTransform: { ...ctx.transform, targetAspect: '9:16', fitMode: 'cover' },
        nextClips: ctx.clips.map((c) => ({
          ...c,
          trimStartSec: 0,
          trimEndSec: Number(Math.min(c.sourceDurationSec, 2 * c.speed).toFixed(3)),
          transitionInId: 'tr-whip-left',
        })),
        summary: 'Configured 9:16 Vertical + 2s Social Beat Cuts',
      };

    case 'macro-factory-reset':
      return {
        applied: true,
        nextGrade: { ...DEFAULT_VIDEO_COLOR_GRADE },
        nextTransform: { ...DEFAULT_VIDEO_TRANSFORM },
        nextTitleOverlay: { ...DEFAULT_VIDEO_TITLE_OVERLAY },
        nextTracks: DEFAULT_TIMELINE_TRACKS.map((t) => ({ ...t })),
        nextInOut: { inSec: null, outSec: null },
        nextTimelineZoomPct: 100,
        summary: 'Reset studio visual & timeline view settings cleanly',
      };

    // ----- Platform Delivery -----
    case 'set-export':
      return {
        applied: true,
        nextExportOptions: {
          ...ctx.exportOptions,
          ...(p.patch as Partial<VideoEditorExportOptions>),
        },
        summary: `Configured delivery: #${feat.number} ${feat.name}`,
      };

    default:
      return { applied: false, summary: `Unsupported tool action: ${kind}` };
  }
}

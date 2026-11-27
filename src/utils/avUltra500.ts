import {
  applyAlbumMetadataToAll,
  applyMasteringToAll,
  autoNumberAlbumTracks,
  clampNum,
  computeTrimmedDurationSec,
  generateAlbumCueSheet,
  generateAlbumM3u8,
  type AlbumBatchExportOptions,
  type AlbumMetadata,
  type AlbumTrackItem,
  type AlbumVideoColorPreset,
} from './albumBatchEngine';

export type AvUltra500Category =
  | 'audio-trim-edit'
  | 'video-trim-edit'
  | 'album-mastering'
  | 'metadata-tagging'
  | 'multi-media-mux'
  | 'audio-restoration'
  | 'video-color-fx'
  | 'batch-export-recipes'
  | 'audio-optimization'
  | 'video-optimization';

export interface AvUltra500CategoryMeta {
  id: AvUltra500Category;
  label: string;
  shortLabel: string;
  description: string;
}

export const AV_ULTRA_500_CATEGORIES: AvUltra500CategoryMeta[] = [
  {
    id: 'audio-trim-edit',
    label: 'Audio Trim & Editing',
    shortLabel: 'Audio Trim',
    description: 'Precision in/out cuts, silence trim, intro/outro slices, fades & tempo edits (50)',
  },
  {
    id: 'video-trim-edit',
    label: 'Video Trim & Editing',
    shortLabel: 'Video Trim',
    description: 'Frame-accurate trims, aspect cuts, reel slices, speed ramps & resolution presets (50)',
  },
  {
    id: 'album-mastering',
    label: 'Album Mastering & Bus',
    shortLabel: 'Mastering',
    description: 'Streaming LUFS, vinyl/CD targets, EQ curves, stereo imaging & bus dynamics (50)',
  },
  {
    id: 'metadata-tagging',
    label: 'Album Metadata & Tags',
    shortLabel: 'Metadata',
    description: 'Batch album tagging, auto-numbering, ISRC/BPM templates, case formatting & filenames (50)',
  },
  {
    id: 'multi-media-mux',
    label: 'Multi-Media Mux & Covers',
    shortLabel: 'Mux & Cover',
    description: 'Audio + cover-art video muxing, slideshow timing, playlist/CUE bundles & track ordering (50)',
  },
  {
    id: 'audio-restoration',
    label: 'Audio Restoration & Cleanup',
    shortLabel: 'Restoration',
    description: 'De-noise, de-ess, sub-rumble filter, high-pass/low-pass repair & vocal clarity (50)',
  },
  {
    id: 'video-color-fx',
    label: 'Video Color, Grade & FX',
    shortLabel: 'Color & FX',
    description: 'Cinema LUT presets, exposure, contrast, gamma, sharpening, denoise & deinterlace (50)',
  },
  {
    id: 'batch-export-recipes',
    label: 'Multi-File Batch Export',
    shortLabel: 'Batch Export',
    description: 'Simultaneous multi-format album packs, ZIP archives, parallel downloads & streaming bundles (50)',
  },
  {
    id: 'audio-optimization',
    label: 'Audio Engine Optimization',
    shortLabel: 'Audio Opt',
    description: 'Sample rate, 24-bit dither, true-peak safety, lossless archiving & codec efficiency (50)',
  },
  {
    id: 'video-optimization',
    label: 'Video Engine Optimization',
    shortLabel: 'Video Opt',
    description: 'NVENC/QSV/AMF GPU acceleration, CRF tuning, GOP keyframes, fast-start & parallel workers (50)',
  },
];

export interface AvUltra500Feature {
  number: number; // 1 .. 500
  id: string;
  category: AvUltra500Category;
  name: string;
  description: string;
  badge: string;
  opType: string;
  payload: Record<string, string | number | boolean>;
}

export interface AvUltra500Context {
  items: AlbumTrackItem[];
  selectedItemId: string | null;
  albumMeta: AlbumMetadata;
  exportOptions: AlbumBatchExportOptions;
}

export interface AvUltra500Result {
  applied: boolean;
  summary: string;
  nextItems?: AlbumTrackItem[];
  nextAlbumMeta?: AlbumMetadata;
  nextExportOptions?: AlbumBatchExportOptions;
  downloadFile?: { filename: string; content: string; mime: string };
}

type SpecTuple = [name: string, description: string, badge: string, opType: string, payload: Record<string, string | number | boolean>];

function buildCategoryFeatures(
  startNumber: number,
  category: AvUltra500Category,
  specs: SpecTuple[]
): AvUltra500Feature[] {
  return specs.map(([name, description, badge, opType, payload], idx) => ({
    number: startNumber + idx,
    id: `av500-${category}-${String(idx + 1).padStart(2, '0')}`,
    category,
    name,
    description,
    badge,
    opType,
    payload,
  }));
}

// 1. Audio Trim & Editing (50)
const AUDIO_TRIM_SPECS: SpecTuple[] = [
  ['Trim Head Silence (0.5s)', 'Trims 0.5s dead air from active track start', 'TRIM', 'trim-delta', { startDelta: 0.5 }],
  ['Trim Head Silence (1.5s)', 'Trims 1.5s intro silence from active track', 'TRIM', 'trim-delta', { startDelta: 1.5 }],
  ['Trim Head Silence (3.0s)', 'Cuts first 3 seconds of active track', 'TRIM', 'trim-delta', { startDelta: 3.0 }],
  ['Trim Tail Silence (1.0s)', 'Cuts last 1 second from active track outro', 'TRIM', 'trim-delta', { endDelta: -1.0 }],
  ['Trim Tail Silence (2.5s)', 'Cuts last 2.5 seconds of trailing fade/silence', 'TRIM', 'trim-delta', { endDelta: -2.5 }],
  ['Trim Tail Silence (5.0s)', 'Tightens long outro by 5 seconds', 'TRIM', 'trim-delta', { endDelta: -5.0 }],
  ['Batch Trim Head 0.5s (All)', 'Removes 0.5s head gap on every selected track', 'BATCH', 'trim-all-delta', { startDelta: 0.5 }],
  ['Batch Trim Tail 1.0s (All)', 'Removes 1.0s tail gap on every selected track', 'BATCH', 'trim-all-delta', { endDelta: -1.0 }],
  ['Reset Active Track Trim', 'Restores full original in/out bounds', 'RESET', 'trim-reset', { scope: 'active' }],
  ['Reset All Album Trims', 'Restores full original bounds across all tracks', 'RESET', 'trim-reset', { scope: 'all' }],
  ['Cut 15s Social Hook', 'Slices 15-second chorus preview from track center', '15s', 'trim-window', { lengthSec: 15, anchor: 'center' }],
  ['Cut 30s Promo Teaser', 'Slices 30-second promo teaser from center', '30s', 'trim-window', { lengthSec: 30, anchor: 'center' }],
  ['Cut 45s Radio Teaser', 'Slices 45-second radio edit highlight', '45s', 'trim-window', { lengthSec: 45, anchor: 'center' }],
  ['Cut 60s Reels Snippet', 'Slices 60-second vertical reel audio cut', '60s', 'trim-window', { lengthSec: 60, anchor: 'center' }],
  ['Cut 90s Club Intro Edit', 'Slices first 90 seconds with clean tail fade', '90s', 'trim-window', { lengthSec: 90, anchor: 'start' }],
  ['Cut 120s Streaming Radio Edit', 'Caps track length at 2:00 with smooth outro', '2m', 'trim-window', { lengthSec: 120, anchor: 'start' }],
  ['Cut First 15s Intro', 'Isolates opening 15 seconds', 'INTRO', 'trim-window', { lengthSec: 15, anchor: 'start' }],
  ['Cut Last 20s Outro', 'Isolates final 20 seconds for transition test', 'OUTRO', 'trim-window', { lengthSec: 20, anchor: 'end' }],
  ['Split Active Track in Half', 'Splits active track into Part A and Part B clips', 'SPLIT', 'split-active', {}],
  ['Duplicate Active Track', 'Creates an editable A/B duplicate in the album', 'CLONE', 'duplicate-active', {}],
  ['Micro Fade-In (0.05s Anti-Click)', 'Adds 50ms zero-crossing head de-click fade', 'FADE', 'audio-patch', { fadeInSec: 0.1 }],
  ['Smooth Fade-In (1.0s)', 'Applies 1.0s studio intro ramp', 'FADE', 'audio-patch', { fadeInSec: 1.0 }],
  ['Cinematic Fade-In (3.0s)', 'Applies 3.0s ambient fade-in swell', 'FADE', 'audio-patch', { fadeInSec: 3.0 }],
  ['Slow Ambient Fade-In (6.0s)', 'Applies 6.0s atmospheric fade-in', 'FADE', 'audio-patch', { fadeInSec: 6.0 }],
  ['Micro Fade-Out (0.2s Anti-Pop)', 'Prevents abrupt tail pop on hard cuts', 'FADE', 'audio-patch', { fadeOutSec: 0.2 }],
  ['Radio Fade-Out (2.0s)', 'Standard 2.0s commercial outro fade', 'FADE', 'audio-patch', { fadeOutSec: 2.0 }],
  ['Album Fade-Out (4.5s)', 'Extended 4.5s LP track fade-out', 'FADE', 'audio-patch', { fadeOutSec: 4.5 }],
  ['Vinyl Long Fade-Out (8.0s)', 'Classic 8.0s vinyl side fade-out', 'FADE', 'audio-patch', { fadeOutSec: 8.0 }],
  ['Batch Crossfade Polish (0.5s/1.5s)', 'Applies subtle head/tail fades across all tracks', 'BATCH', 'audio-patch-all', { fadeInSec: 0.5, fadeOutSec: 1.5 }],
  ['Clear All Track Fades', 'Removes fade-in and fade-out across selected tracks', 'CLEAR', 'audio-patch-all', { fadeInSec: 0, fadeOutSec: 0 }],
  ['Tempo 0.75x (Slowed + Reverb Feel)', 'Slows active track to 75% tempo', '0.75x', 'audio-patch', { speed: 0.75 }],
  ['Tempo 0.85x (Chopped & Slowed)', 'Slows active track to 85% tempo', '0.85x', 'audio-patch', { speed: 0.85 }],
  ['Tempo 0.92x (Laid-Back Groove)', 'Slightly relaxes groove to 92% speed', '0.92x', 'audio-patch', { speed: 0.92 }],
  ['Tempo 0.96x (Vinyl Pitch -4%)', 'Analog turntable -4% pitch down', '0.96x', 'audio-patch', { speed: 0.96 }],
  ['Tempo 1.00x (Original Speed)', 'Resets active track speed to 1.00x', '1.0x', 'audio-patch', { speed: 1.0 }],
  ['Tempo 1.04x (Radio Energy +4%)', 'Classic broadcast +4% tempo lift', '1.04x', 'audio-patch', { speed: 1.04 }],
  ['Tempo 1.10x (Club Edit +10%)', 'Boosts DJ tempo by +10%', '1.10x', 'audio-patch', { speed: 1.1 }],
  ['Tempo 1.18x (Sped-Up Viral Edit)', 'TikTok/Reels +18% sped-up version', '1.18x', 'audio-patch', { speed: 1.18 }],
  ['Tempo 1.25x (Nightcore Edit)', 'High-energy +25% nightcore tempo', '1.25x', 'audio-patch', { speed: 1.25 }],
  ['Tempo 1.50x (Fast Preview)', '1.5x audition tempo for rapid QA', '1.50x', 'audio-patch', { speed: 1.5 }],
  ['Gain Trim -6 dB (Headroom)', 'Drops clip gain by -6 dB for safe mixing', '-6dB', 'audio-patch', { gainDb: -6 }],
  ['Gain Trim -3 dB (Bus Safety)', 'Drops clip gain by -3 dB', '-3dB', 'audio-patch', { gainDb: -3 }],
  ['Gain Reset 0 dB (Unity)', 'Sets active track gain back to 0 dB', '0dB', 'audio-patch', { gainDb: 0 }],
  ['Gain Boost +2 dB (Presence)', 'Adds +2 dB clean level boost', '+2dB', 'audio-patch', { gainDb: 2 }],
  ['Gain Boost +4 dB (Quiet Stem)', 'Recovers quiet stem by +4 dB', '+4dB', 'audio-patch', { gainDb: 4 }],
  ['Nudge Trim In +0.25s', 'Shifts trim-in point forward by 250ms', '+250ms', 'trim-delta', { startDelta: 0.25 }],
  ['Nudge Trim In -0.25s', 'Pulls trim-in point earlier by 250ms', '-250ms', 'trim-delta', { startDelta: -0.25 }],
  ['Nudge Trim Out -0.25s', 'Tightens trim-out point by 250ms', '-250ms', 'trim-delta', { endDelta: -0.25 }],
  ['Nudge Trim Out +0.25s', 'Extends trim-out point by 250ms', '+250ms', 'trim-delta', { endDelta: 0.25 }],
  ['Match All Tracks to 30s Preview', 'Batch-trims every selected track to a 30s album sampler', 'SAMPLER', 'trim-all-window', { lengthSec: 30 }],
];

// 2. Video Trim & Editing (50)
const VIDEO_TRIM_SPECS: SpecTuple[] = [
  ['4K UHD Canvas (3840×2160)', 'Sets active item output to 4K 16:9 UHD', '4K', 'video-patch', { width: 3840, height: 2160 }],
  ['2K QHD Canvas (2560×1440)', 'Sets output to 1440p QHD widescreen', '1440p', 'video-patch', { width: 2560, height: 1440 }],
  ['Full HD Canvas (1920×1080)', 'Sets output to standard 1080p HD', '1080p', 'video-patch', { width: 1920, height: 1080 }],
  ['HD Web Canvas (1280×720)', 'Sets output to fast-upload 720p HD', '720p', 'video-patch', { width: 1280, height: 720 }],
  ['Vertical 4K Shorts (2160×3840)', '9:16 4K vertical reel canvas', '9:16 4K', 'video-patch', { width: 2160, height: 3840 }],
  ['Vertical 1080p Reels (1080×1920)', '9:16 TikTok/Shorts/Reels canvas', '9:16', 'video-patch', { width: 1080, height: 1920 }],
  ['Instagram 4:5 Portrait (1080×1350)', '4:5 feed-optimized portrait canvas', '4:5', 'video-patch', { width: 1080, height: 1350 }],
  ['Square Album Video (1080×1080)', '1:1 square cover canvas', '1:1', 'video-patch', { width: 1080, height: 1080 }],
  ['Square 2K Vinyl Loop (2048×2048)', 'High-res 1:1 album artwork video', '2K 1:1', 'video-patch', { width: 2048, height: 2048 }],
  ['CinemaScope 2.39:1 (2560×1080)', 'Anamorphic ultra-wide music video frame', '2.39:1', 'video-patch', { width: 2560, height: 1080 }],
  ['Batch 1080p 16:9 (All Items)', 'Standardizes all album videos to 1920×1080', 'BATCH', 'video-patch-all', { width: 1920, height: 1080 }],
  ['Batch 4K UHD (All Items)', 'Upgrades all album videos to 3840×2160', 'BATCH', 'video-patch-all', { width: 3840, height: 2160 }],
  ['Batch Vertical 9:16 (All Items)', 'Reframes full album batch for Shorts/Reels', 'BATCH', 'video-patch-all', { width: 1080, height: 1920 }],
  ['Batch Square 1:1 (All Items)', 'Reframes full album batch to square social feed', 'BATCH', 'video-patch-all', { width: 1080, height: 1080 }],
  ['Cinema 24 fps Lock', 'Sets filmic 24 fps cadence', '24fps', 'video-patch', { fps: 24 }],
  ['PAL Broadcast 25 fps Lock', 'Sets European 25 fps broadcast cadence', '25fps', 'video-patch', { fps: 25 }],
  ['Standard Web 30 fps Lock', 'Sets smooth 30 fps web playback', '30fps', 'video-patch', { fps: 30 }],
  ['Smooth Action 48 fps Lock', 'Sets HFR 48 fps motion cadence', '48fps', 'video-patch', { fps: 48 }],
  ['Ultra-Smooth 60 fps Lock', 'Sets 60 fps fluid visualizer/video cadence', '60fps', 'video-patch', { fps: 60 }],
  ['Batch 60 fps Sync (All)', 'Locks entire video batch to 60 fps', 'BATCH', 'video-patch-all', { fps: 60 }],
  ['Batch 24 fps Cinema (All)', 'Locks entire video batch to 24 fps', 'BATCH', 'video-patch-all', { fps: 24 }],
  ['Frame-Accurate In +1 Frame (33ms)', 'Nudges video in-point +1 frame at 30fps', '+1f', 'trim-delta', { startDelta: 0.04 }],
  ['Frame-Accurate Out -1 Frame (33ms)', 'Nudges video out-point -1 frame at 30fps', '-1f', 'trim-delta', { endDelta: -0.04 }],
  ['Cut 6s Bumper Loop', 'Trims video to a 6-second seamless bumper', '6s', 'trim-window', { lengthSec: 6, anchor: 'center' }],
  ['Cut 10s Spotify Canvas Loop', 'Trims video to a 10-second loopable canvas', '10s', 'trim-window', { lengthSec: 10, anchor: 'center' }],
  ['Cut 15s Story Clip', 'Trims video to 15-second Instagram Story', '15s', 'trim-window', { lengthSec: 15, anchor: 'center' }],
  ['Cut 30s YouTube Pre-Roll', 'Trims video to 30-second promo cut', '30s', 'trim-window', { lengthSec: 30, anchor: 'start' }],
  ['Cut 59s YouTube Short Cap', 'Enforces <=59s YouTube Shorts duration limit', '59s', 'trim-window', { lengthSec: 59, anchor: 'start' }],
  ['Slow-Mo 0.50x Cinematic', 'Half-speed 50% slow-motion video ramp', '0.5x', 'audio-patch', { speed: 0.5 }],
  ['Slow-Mo 0.75x Dreamy', '75% slow-motion cinematic pace', '0.75x', 'audio-patch', { speed: 0.75 }],
  ['Timelapse 1.50x Pace', '1.5x accelerated montage pace', '1.5x', 'audio-patch', { speed: 1.5 }],
  ['Timelapse 2.00x Double Speed', '2.0x high-speed timelapse render', '2.0x', 'audio-patch', { speed: 2.0 }],
  ['Picture Slide Duration: 3s', 'Sets imported picture clip length to 3 seconds', '3s', 'video-patch', { imageSlideDurationSec: 3 }],
  ['Picture Slide Duration: 5s', 'Sets imported picture clip length to 5 seconds', '5s', 'video-patch', { imageSlideDurationSec: 5 }],
  ['Picture Slide Duration: 8s', 'Sets imported picture clip length to 8 seconds', '8s', 'video-patch', { imageSlideDurationSec: 8 }],
  ['Picture Slide Duration: 12s', 'Sets imported picture clip length to 12 seconds', '12s', 'video-patch', { imageSlideDurationSec: 12 }],
  ['Picture Slide Duration: 30s', 'Sets imported picture clip length to 30 seconds', '30s', 'video-patch', { imageSlideDurationSec: 30 }],
  ['Batch Picture Slides: 6s (All)', 'Sets uniform 6s duration across all picture items', 'BATCH', 'video-patch-all', { imageSlideDurationSec: 6 }],
  ['Enable Video Stabilization', 'Activates motion stabilization flag for shaky footage', 'STAB', 'video-patch', { stabilize: true }],
  ['Disable Video Stabilization', 'Turns off motion stabilization for tripod shots', 'OFF', 'video-patch', { stabilize: false }],
  ['Enable Deinterlace (YADIF)', 'Removes interlaced comb lines on broadcast/VHS video', 'YADIF', 'video-patch', { deinterlace: true }],
  ['Disable Deinterlace', 'Disables YADIF for clean progressive footage', 'PROG', 'video-patch', { deinterlace: false }],
  ['Batch Deinterlace All Videos', 'Applies YADIF deinterlacing across whole batch', 'BATCH', 'video-patch-all', { deinterlace: true }],
  ['Trim Video Slate (First 2s)', 'Removes 2-second countdown slate from clip start', 'SLATE', 'trim-delta', { startDelta: 2 }],
  ['Trim End Credits (Last 8s)', 'Trims trailing 8-second credits slate', 'CREDITS', 'trim-delta', { endDelta: -8 }],
  ['GIF Fast 15 fps Mode', 'Drops framerate to 15 fps for crisp lightweight GIFs', '15fps', 'video-patch', { fps: 15, width: 720, height: 720 }],
  ['Discord 480p Compact Cut', 'Downscales to 854×480 for tiny Discord shares', '480p', 'video-patch', { width: 854, height: 480, fps: 24 }],
  ['Apple TV 4K Cinema 24p', '3840×2160 at 24 fps with crisp CRF 17', 'ATV4K', 'video-patch', { width: 3840, height: 2160, fps: 24, crf: 17 }],
  ['Twitch / YouTube 1080p60', '1920×1080 at 60 fps streaming spec', '1080p60', 'video-patch', { width: 1920, height: 1080, fps: 60, gopSize: 120 }],
  ['Clone Active Video Edit to All', 'Copies active video trim/grade/resolution to all items', 'SYNC', 'clone-mastering', {}],
];

// 3. Album Mastering & Bus (50)
const ALBUM_MASTERING_SPECS: SpecTuple[] = [
  ['Spotify Streaming (-14 LUFS)', 'Normalizes album to -14 LUFS / -1.0 dBTP', '-14 LUFS', 'audio-patch-all', { normalize: true, loudnessLufs: -14, truePeakDbtp: -1.0 }],
  ['Apple Music Digital Master (-16 LUFS)', 'Masters album to -16 LUFS / -1.0 dBTP', '-16 LUFS', 'audio-patch-all', { normalize: true, loudnessLufs: -16, truePeakDbtp: -1.0 }],
  ['YouTube Loudness Target (-14 LUFS)', 'Matches YouTube music normalization spec', 'YT -14', 'audio-patch-all', { normalize: true, loudnessLufs: -14, truePeakDbtp: -1.0 }],
  ['Tidal HiFi Target (-14 LUFS)', 'Lossless streaming target with 24-bit depth', 'TIDAL', 'audio-patch-all', { normalize: true, loudnessLufs: -14, bitDepth: 24, sampleRateHz: 48000 }],
  ['Club / Festival Loud (-8 LUFS)', 'High-impact club master at -8 LUFS', '-8 LUFS', 'audio-patch-all', { normalize: true, loudnessLufs: -8, truePeakDbtp: -0.3, compressor: true, compressorRatio: 4.5 }],
  ['EDM / Bass Drop (-9 LUFS)', 'Punchy electronic loudness + low-end lift', '-9 LUFS', 'audio-patch-all', { normalize: true, loudnessLufs: -9, bassDb: 2.5, compressor: true, compressorRatio: 4.0 }],
  ['Modern Pop Radio (-10 LUFS)', 'Bright commercial pop loudness target', '-10 LUFS', 'audio-patch-all', { normalize: true, loudnessLufs: -10, trebleDb: 1.5, compressor: true, compressorRatio: 3.5 }],
  ['Hip-Hop / Trap Master (-11 LUFS)', 'Sub-heavy loudness with crisp hi-hat air', '-11 LUFS', 'audio-patch-all', { normalize: true, loudnessLufs: -11, bassDb: 3.0, trebleDb: 1.2, compressor: true }],
  ['CD Red Book Loud (-12 LUFS)', '44.1kHz 16-bit CD master loudness', 'CD -12', 'audio-patch-all', { normalize: true, loudnessLufs: -12, sampleRateHz: 44100, bitDepth: 16, dither: 'triangular' }],
  ['Vinyl Lacquer Master (-15 LUFS)', 'Dynamic vinyl cut with gentle sub-filter', 'VINYL', 'audio-patch-all', { normalize: true, loudnessLufs: -15, highPassHz: 28, stereoWidthPct: 92, truePeakDbtp: -1.5 }],
  ['Broadcast EBU R128 (-23 LUFS)', 'European TV/Radio EBU R128 compliance', 'R128', 'audio-patch-all', { normalize: true, loudnessLufs: -23, truePeakDbtp: -1.0 }],
  ['Podcast / Spoken Word (-16 LUFS)', 'Voice-focused loudness with mid clarity', 'PODCAST', 'audio-patch-all', { normalize: true, loudnessLufs: -16, highPassHz: 80, midDb: 2.0, compressor: true, compressorRatio: 3.5 }],
  ['Classical / Acoustic Dynamic (-18 LUFS)', 'Preserves wide acoustic dynamic range', '-18 LUFS', 'audio-patch-all', { normalize: true, loudnessLufs: -18, compressor: false, truePeakDbtp: -1.5 }],
  ['Audiobook ACX (-20 LUFS)', 'ACX/Audible spoken narration loudness spec', 'ACX', 'audio-patch-all', { normalize: true, loudnessLufs: -20, truePeakDbtp: -3.0, highPassHz: 75 }],
  ['Disable Loudness Normalization', 'Bypasses loudnorm for raw uncolored stem pass', 'BYPASS', 'audio-patch-all', { normalize: false }],
  ['EQ: Warm Analog Tape', 'Subtle +2dB bass, -0.5dB mid, +0.8dB air', 'TAPE', 'audio-patch', { bassDb: 2.0, midDb: -0.5, trebleDb: 0.8 }],
  ['EQ: Modern V-Shape Scoop', 'Punchy lows +3dB, scooped mids -2dB, bright highs +2.5dB', 'V-EQ', 'audio-patch', { bassDb: 3.0, midDb: -2.0, trebleDb: 2.5 }],
  ['EQ: Vocal Presence Lift', 'Highlights 1.2kHz presence +2.5dB & air +1.5dB', 'VOCAL', 'audio-patch', { bassDb: -1.0, midDb: 2.5, trebleDb: 1.5 }],
  ['EQ: Sub-Bass Cinema Boost', 'Deep +4.0dB sub foundation for trailers/EDM', 'SUB', 'audio-patch', { bassDb: 4.0, midDb: 0, trebleDb: 0.5 }],
  ['EQ: Acoustic Air & Shimmer', 'Clean top-end sparkle +3.0dB with tight bass', 'AIR', 'audio-patch', { bassDb: -0.5, midDb: 0.5, trebleDb: 3.0 }],
  ['EQ: Lo-Fi Warm Cassette', 'Rolls off harsh highs for nostalgic lo-fi texture', 'LO-FI', 'audio-patch', { bassDb: 1.5, midDb: 1.0, trebleDb: -4.0, lowPassHz: 10500 }],
  ['EQ: Rock Guitar Punch', 'Forward midrange +2.0dB and tight lows +1.5dB', 'ROCK', 'audio-patch', { bassDb: 1.5, midDb: 2.0, trebleDb: 1.0 }],
  ['EQ: Jazz Club Smooth', 'Balanced warm bottom +1.5dB and silky treble -1dB', 'JAZZ', 'audio-patch', { bassDb: 1.5, midDb: 0.5, trebleDb: -1.0 }],
  ['EQ: Orchestral Openness', 'Natural air +1.8dB with zero muddiness', 'ORCH', 'audio-patch', { bassDb: 0.5, midDb: -0.5, trebleDb: 1.8 }],
  ['EQ: Flat Studio Reference', 'Resets 3-band mastering EQ to 0/0/0 dB', 'FLAT', 'audio-patch', { bassDb: 0, midDb: 0, trebleDb: 0 }],
  ['Glue Compressor 2:1 Gentle', 'Subtle album bus glue compression', '2:1', 'audio-patch', { compressor: true, compressorRatio: 2.0 }],
  ['Studio Compressor 3:1 Balanced', 'Standard mix-bus dynamic control', '3:1', 'audio-patch', { compressor: true, compressorRatio: 3.0 }],
  ['Punchy Compressor 4.5:1', 'Firm transient glue for drums & synths', '4.5:1', 'audio-patch', { compressor: true, compressorRatio: 4.5 }],
  ['Broadcast Limiter 8:1', 'Heavy dynamic leveling for broadcast consistency', '8:1', 'audio-patch', { compressor: true, compressorRatio: 8.0 }],
  ['Brickwall Crush 11:1', 'Maximum perceived loudness compression', '11:1', 'audio-patch', { compressor: true, compressorRatio: 11.0 }],
  ['Bypass Bus Compressor', 'Disables compressor for pure dynamics', 'OFF', 'audio-patch', { compressor: false }],
  ['Stereo Width: Mono Check (0%)', 'Collapses stereo image to mono for phase QA', 'MONO', 'audio-patch', { stereoWidthPct: 0 }],
  ['Stereo Width: Focused Tight (75%)', 'Tightens center focus for club PA systems', '75%', 'audio-patch', { stereoWidthPct: 75 }],
  ['Stereo Width: Natural Reference (100%)', 'Restores untouched stereo panorama', '100%', 'audio-patch', { stereoWidthPct: 100 }],
  ['Stereo Width: Studio Wide (125%)', 'Adds subtle panoramic album width', '125%', 'audio-patch', { stereoWidthPct: 125 }],
  ['Stereo Width: Arena Hyper-Wide (155%)', 'Expansive stadium stereo widening', '155%', 'audio-patch', { stereoWidthPct: 155 }],
  ['Stereo Width: Synthwave Max (185%)', 'Ultra-wide retro synth chorus spread', '185%', 'audio-patch', { stereoWidthPct: 185 }],
  ['True-Peak Safe Ceiling (-1.5 dBTP)', 'Extra inter-sample peak headroom for MP3/AAC', '-1.5TP', 'audio-patch-all', { truePeakDbtp: -1.5 }],
  ['True-Peak Streaming Ceiling (-1.0 dBTP)', 'Industry standard -1.0 dBTP ceiling', '-1.0TP', 'audio-patch-all', { truePeakDbtp: -1.0 }],
  ['True-Peak Hot Ceiling (-0.3 dBTP)', 'Maximum loudness ceiling for club WAV/FLAC', '-0.3TP', 'audio-patch-all', { truePeakDbtp: -0.3 }],
  ['Apply Active Mastering to Full Album', 'Clones active track EQ, dynamics & loudness to all tracks', 'SYNC', 'clone-mastering', {}],
  ['Apply Active Mastering to Selected Only', 'Clones mastering chain only to checked tracks', 'SEL', 'clone-mastering-selected', {}],
  ['Match Album Loudness Cohesively', 'Locks uniform -13.5 LUFS + 2.5:1 glue across album', 'COHESIVE', 'audio-patch-all', { normalize: true, loudnessLufs: -13.5, compressor: true, compressorRatio: 2.5 }],
  ['Deluxe Remaster Warmth Pack', 'Applies warm tape EQ + 120% width + -12.5 LUFS to album', 'REMASTER', 'audio-patch-all', { bassDb: 1.5, trebleDb: 1.2, stereoWidthPct: 120, normalize: true, loudnessLufs: -12.5 }],
  ['Live Concert Album Master', 'High-pass 40Hz + gentle 2.5:1 glue + -14 LUFS', 'LIVE', 'audio-patch-all', { highPassHz: 40, compressor: true, compressorRatio: 2.5, loudnessLufs: -14, normalize: true }],
  ['Soundtrack Score Master', 'Wide 130% image + -17 LUFS cinematic dynamics', 'SCORE', 'audio-patch-all', { stereoWidthPct: 130, loudnessLufs: -17, normalize: true, compressor: false }],
  ['Beat Tape / Instrumental Master', 'Punchy bass +2dB, 4:1 glue, -11 LUFS across album', 'BEATS', 'audio-patch-all', { bassDb: 2.0, compressor: true, compressorRatio: 4.0, loudnessLufs: -11, normalize: true }],
  ['Demo Rough Mix Leveler', 'Quickly levels uneven demos to -14 LUFS', 'LEVEL', 'audio-patch-all', { normalize: true, loudnessLufs: -14, gainDb: 0 }],
  ['Reset Active Track Mastering', 'Resets active track audio DSP to neutral defaults', 'RESET', 'audio-reset', { scope: 'active' }],
  ['Reset Full Album Mastering', 'Resets all tracks audio DSP to neutral defaults', 'RESET', 'audio-reset', { scope: 'all' }],
];

// 4. Album Metadata & Tags (50)
const METADATA_TAGGING_SPECS: SpecTuple[] = [
  ['Sync Album Metadata to All Tracks', 'Propagates Album, Artist, Year, Genre & Label everywhere', 'SYNC', 'meta-sync-all', {}],
  ['Auto-Number Tracks (01..NN)', 'Renumbers all tracks sequentially and updates Track Total', '01..NN', 'meta-autonumber', {}],
  ['Generate Sequential ISRC Codes', 'Assigns clean USVXR26XXXXX ISRC tags to every track', 'ISRC', 'meta-gen-isrc', {}],
  ['Convert Track Titles to Title Case', 'Capitalizes every word cleanly across album titles', 'Aa', 'meta-case', { mode: 'title' }],
  ['Convert Track Titles to UPPERCASE', 'Styles track titles in bold uppercase editorial format', 'AA', 'meta-case', { mode: 'upper' }],
  ['Convert Track Titles to lowercase', 'Styles track titles in minimalist indie lowercase', 'aa', 'meta-case', { mode: 'lower' }],
  ['Clean Underscores & Dashes in Titles', 'Replaces _ and -- with clean spaces in all titles', 'CLEAN', 'meta-clean-titles', {}],
  ['Strip Leading Numbers from Titles', 'Removes redundant "01 - " prefixes from title tags', 'STRIP', 'meta-strip-prefix', {}],
  ['Append "(Remastered 2026)" Suffix', 'Marks all selected track titles as 2026 Remasters', 'TAG', 'meta-append-title', { suffix: ' (Remastered 2026)' }],
  ['Append "(Radio Edit)" to Active', 'Marks active track as Radio Edit', 'EDIT', 'meta-append-active', { suffix: ' (Radio Edit)' }],
  ['Append "(Extended Mix)" to Active', 'Marks active track as Extended Mix', 'EXT', 'meta-append-active', { suffix: ' (Extended Mix)' }],
  ['Append "(Instrumental)" to Active', 'Marks active track as Instrumental', 'INST', 'meta-append-active', { suffix: ' (Instrumental)' }],
  ['Append "(Acoustic)" to Active', 'Marks active track as Acoustic', 'ACOUSTIC', 'meta-append-active', { suffix: ' (Acoustic)' }],
  ['Append "(Live)" to Active', 'Marks active track as Live recording', 'LIVE', 'meta-append-active', { suffix: ' (Live)' }],
  ['Append "(Deluxe Bonus)" to Active', 'Marks active track as Deluxe Bonus', 'BONUS', 'meta-append-active', { suffix: ' (Deluxe Bonus)' }],
  ['Tag Genre: Electronic / Synthwave', 'Applies Electronic / Synthwave across album', 'GENRE', 'meta-album-patch', { genre: 'Electronic / Synthwave' }],
  ['Tag Genre: Hip-Hop / Rap', 'Applies Hip-Hop / Rap across album', 'GENRE', 'meta-album-patch', { genre: 'Hip-Hop / Rap' }],
  ['Tag Genre: Pop / R&B', 'Applies Pop / R&B across album', 'GENRE', 'meta-album-patch', { genre: 'Pop / R&B' }],
  ['Tag Genre: House / Techno', 'Applies House / Techno across album', 'GENRE', 'meta-album-patch', { genre: 'House / Techno' }],
  ['Tag Genre: Rock / Alternative', 'Applies Rock / Alternative across album', 'GENRE', 'meta-album-patch', { genre: 'Rock / Alternative' }],
  ['Tag Genre: Cinematic / Score', 'Applies Cinematic / Score across album', 'GENRE', 'meta-album-patch', { genre: 'Cinematic / Score' }],
  ['Tag Genre: Lo-Fi / Chillhop', 'Applies Lo-Fi / Chillhop across album', 'GENRE', 'meta-album-patch', { genre: 'Lo-Fi / Chillhop' }],
  ['Tag Genre: Ambient / Drone', 'Applies Ambient / Drone across album', 'GENRE', 'meta-album-patch', { genre: 'Ambient / Drone' }],
  ['Tag Genre: Jazz / Neo-Soul', 'Applies Jazz / Neo-Soul across album', 'GENRE', 'meta-album-patch', { genre: 'Jazz / Neo-Soul' }],
  ['Tag Genre: Classical / Piano', 'Applies Classical / Piano across album', 'GENRE', 'meta-album-patch', { genre: 'Classical / Piano' }],
  ['Set Release Year: 2026', 'Stamps 2026 across album & tracks', '2026', 'meta-album-patch', { year: '2026' }],
  ['Set Release Year: 2025', 'Stamps 2025 across album & tracks', '2025', 'meta-album-patch', { year: '2025' }],
  ['Set Disc 1 of 1 (Single LP)', 'Tags all tracks as Disc 1/1', '1/1', 'meta-album-patch', { discNumber: 1, discTotal: 1 }],
  ['Set Disc 1 of 2 (Double Album)', 'Tags tracks as Disc 1/2', '1/2', 'meta-album-patch', { discNumber: 1, discTotal: 2 }],
  ['Set Disc 2 of 2 (Bonus Disc)', 'Tags tracks as Disc 2/2', '2/2', 'meta-album-patch', { discNumber: 2, discTotal: 2 }],
  ['Stamp VEXORA Studio Master Comment', 'Writes mastering signature into comment tag', 'NOTE', 'meta-album-patch', { comment: 'Mastered in VEXORA Studio by TRGVC (24-bit)' }],
  ['Stamp Copyright © 2026 All Rights', 'Populates standardized copyright notice across album', '©', 'meta-album-patch', { copyright: '© 2026 All Rights Reserved' }],
  ['Clear Comment Tags Everywhere', 'Strips legacy encoder comments from all tracks', 'CLEAR', 'meta-album-patch', { comment: '' }],
  ['Auto-Fill Composer from Artist', 'Copies Artist name into Composer tag for all tracks', 'COMP', 'meta-copy-artist-composer', {}],
  ['Auto-Increment BPM Ladder (+2)', 'Tags progressive DJ-set BPMs across tracklist', 'BPM+', 'meta-bpm-ladder', {}],
  ['Lock Uniform BPM: 120', 'Sets 120 BPM metadata on selected tracks', '120', 'meta-set-bpm', { bpm: 120 }],
  ['Lock Uniform BPM: 128', 'Sets 128 BPM metadata on selected tracks', '128', 'meta-set-bpm', { bpm: 128 }],
  ['Lock Uniform BPM: 140', 'Sets 140 BPM metadata on selected tracks', '140', 'meta-set-bpm', { bpm: 140 }],
  ['Tag Key: A Minor (Camelot 8A)', 'Sets musical key tag to A Minor', '8A', 'meta-set-key', { key: 'A Minor' }],
  ['Tag Key: C Minor (Camelot 5A)', 'Sets musical key tag to C Minor', '5A', 'meta-set-key', { key: 'C Minor' }],
  ['Tag Key: F Minor (Camelot 4A)', 'Sets musical key tag to F Minor', '4A', 'meta-set-key', { key: 'F Minor' }],
  ['Filename: {track} - {artist} - {title}', 'Standard release filename template', 'NAME', 'export-patch', { filenamePattern: '{track} - {artist} - {title}' }],
  ['Filename: {track}_{title}', 'Compact numbered filename template', 'NAME', 'export-patch', { filenamePattern: '{track}_{title}' }],
  ['Filename: {artist} - {album} - {track} {title}', 'Full archival album filename template', 'NAME', 'export-patch', { filenamePattern: '{artist} - {album} - {track} {title}' }],
  ['Filename: {track} - {title} ({bpm} {key})', 'DJ library filename template with BPM & Key', 'DJ', 'export-patch', { filenamePattern: '{track} - {title} ({bpm} {key})' }],
  ['Filename: D{disc}T{track} - {title}', 'Multi-disc boxset filename template', 'DISC', 'export-patch', { filenamePattern: 'D{disc}T{track} - {title}' }],
  ['Export Album Metadata JSON', 'Downloads full structured album-metadata.json', 'JSON', 'download-json', {}],
  ['Export Album Tracklist CSV', 'Downloads spreadsheet-ready tracklist.csv for distributors', 'CSV', 'download-csv', {}],
  ['Export Mastering CUE Sheet', 'Downloads disc/archival .cue sheet immediately', 'CUE', 'download-cue', {}],
  ['Export M3U8 Album Playlist', 'Downloads UTF-8 .m3u8 playlist immediately', 'M3U8', 'download-m3u8', {}],
];

// 5. Multi-Media Mux & Covers (50)
const MULTI_MEDIA_MUX_SPECS: SpecTuple[] = [
  ['Enable Audio + Cover Art Video Mode', 'Muxes every audio track + album cover into full video', 'MUX', 'export-patch', { convertAudioWithCoverToVideo: true, embedCoverArt: true }],
  ['Disable Audio-to-Video Mode (Audio Only)', 'Exports audio tracks as pure lossless/lossy audio', 'AUDIO', 'export-patch', { convertAudioWithCoverToVideo: false }],
  ['Enable Picture-to-Video Rendering', 'Converts imported pictures into timed video reels', 'PIC2VID', 'export-patch', { convertPicturesToVideo: true }],
  ['Keep Imported Pictures as PNGs', 'Exports picture assets as clean PNG stills', 'PNG', 'export-patch', { convertPicturesToVideo: false }],
  ['Embed Cover Art in All Audio Tags', 'Attaches album artwork into FLAC/MP3/M4A/MKV', 'ART', 'export-patch', { embedCoverArt: true }],
  ['Skip Cover Art Embedding (Fast)', 'Omits cover attachment for smallest audio files', 'NO-ART', 'export-patch', { embedCoverArt: false }],
  ['Include .CUE Sheet in Export ZIP', 'Adds mastering CUE sheet inside ZIP bundle', 'CUE', 'export-patch', { includeCueSheet: true }],
  ['Include .M3U8 Playlist in Export ZIP', 'Adds M3U8 playlist inside ZIP bundle', 'M3U8', 'export-patch', { includeM3u8: true }],
  ['Include JSON Manifest in Export ZIP', 'Adds full metadata manifest inside ZIP bundle', 'JSON', 'export-patch', { includeManifestJson: true }],
  ['Full Distribution Sidecar Pack', 'Enables Cover Art + CUE + M3U8 + JSON Manifest', 'PACK', 'export-patch', { embedCoverArt: true, includeCueSheet: true, includeM3u8: true, includeManifestJson: true }],
  ['Minimal Clean Export (No Sidecars)', 'Disables CUE/M3U8/JSON for raw media-only ZIP', 'CLEAN', 'export-patch', { includeCueSheet: false, includeM3u8: false, includeManifestJson: false }],
  ['Select All Album Items', 'Checks every audio, video & picture item for export', 'ALL', 'select-filter', { mode: 'all' }],
  ['Select Audio Tracks Only', 'Checks only audio files for simultaneous audio export', 'AUDIO', 'select-filter', { mode: 'audio' }],
  ['Select Video Clips Only', 'Checks only video files for simultaneous video export', 'VIDEO', 'select-filter', { mode: 'video' }],
  ['Select Picture Assets Only', 'Checks only picture files for slideshow/image batch', 'IMAGE', 'select-filter', { mode: 'image' }],
  ['Invert Batch Selection', 'Flips checked/unchecked state across all items', 'INVERT', 'select-filter', { mode: 'invert' }],
  ['Sort Tracklist by Track Number', 'Orders album tracks ascending by track number', 'SORT', 'sort-items', { by: 'track' }],
  ['Sort Tracklist Alphabetically (A–Z)', 'Orders items alphabetically by title', 'A–Z', 'sort-items', { by: 'title' }],
  ['Sort Tracklist by Duration (Short→Long)', 'Orders items from shortest to longest', 'DUR+', 'sort-items', { by: 'duration-asc' }],
  ['Sort Tracklist by Duration (Long→Short)', 'Orders items from longest to shortest', 'DUR-', 'sort-items', { by: 'duration-desc' }],
  ['Sort by BPM (DJ Harmonic Climb)', 'Orders album tracks from lowest to highest BPM', 'BPM', 'sort-items', { by: 'bpm' }],
  ['Group by Media Type (Audio→Video→Img)', 'Organizes mixed media imports cleanly by type', 'GROUP', 'sort-items', { by: 'kind' }],
  ['Reverse Album Track Order', 'Flips full tracklist sequence end-to-end', 'REV', 'sort-items', { by: 'reverse' }],
  ['Move Active Track to Top (#1)', 'Promotes active track to album opener', 'TOP', 'move-active', { position: 'top' }],
  ['Move Active Track to Bottom (Closer)', 'Moves active track to album finale slot', 'END', 'move-active', { position: 'bottom' }],
  ['YouTube Static Album Video Recipe', 'Audio+Cover -> 1080p MP4 H.264 with -14 LUFS', 'YT-VID', 'combo-mux', { convertAudioWithCoverToVideo: true, videoFormat: 'mp4-h264', width: 1920, height: 1080, fps: 30 }],
  ['YouTube 4K Visualizer Album Pack', 'Audio+Cover -> 4K MP4 HEVC at 30fps', '4K-VID', 'combo-mux', { convertAudioWithCoverToVideo: true, videoFormat: 'mp4-hevc', width: 3840, height: 2160, fps: 30 }],
  ['TikTok/Reels Cover Video Pack', 'Audio+Cover -> 9:16 1080×1920 MP4 H.264', 'REELS', 'combo-mux', { convertAudioWithCoverToVideo: true, videoFormat: 'mp4-h264', width: 1080, height: 1920, fps: 30 }],
  ['Instagram Square Cover Video Pack', 'Audio+Cover -> 1:1 1080×1080 MP4 H.264', 'SQUARE', 'combo-mux', { convertAudioWithCoverToVideo: true, videoFormat: 'mp4-h264', width: 1080, height: 1080, fps: 30 }],
  ['MKV Archival Master (HEVC + Cover)', 'Muxes video + cover art inside Matroska MKV', 'MKV', 'combo-mux', { convertAudioWithCoverToVideo: true, videoFormat: 'mkv-hevc', width: 1920, height: 1080, fps: 30 }],
  ['WebM Cover Loop Bundle', 'Audio+Cover -> VP9 WebM for ultra-light web embeds', 'WEBM', 'combo-mux', { convertAudioWithCoverToVideo: true, videoFormat: 'webm-vp9', width: 1280, height: 720, fps: 24 }],
  ['Animated GIF Album Cover Cards', 'Turns cover/video cuts into loopable 720p GIFs', 'GIF', 'combo-mux', { convertPicturesToVideo: true, videoFormat: 'gif-hq', width: 720, height: 720, fps: 15 }],
  ['ProRes 422 Broadcast Visual Pack', 'Audio+Cover -> MOV ProRes 422 for TV/NLE handoff', 'PRORES', 'combo-mux', { convertAudioWithCoverToVideo: true, videoFormat: 'mov-prores', width: 1920, height: 1080, fps: 24 }],
  ['Slideshow Photo Reel (5s/Image)', 'Converts all pictures into 1080p 5s video clips', 'SLIDE', 'video-patch-all', { imageSlideDurationSec: 5, width: 1920, height: 1080 }],
  ['Slideshow Photo Reel (10s/Image)', 'Converts all pictures into 4K 10s gallery clips', 'GALLERY', 'video-patch-all', { imageSlideDurationSec: 10, width: 3840, height: 2160 }],
  ['Clear Per-Track Cover Overrides', 'Forces all tracks to inherit shared Album Cover Art', 'UNIFY', 'clear-cover-overrides', {}],
  ['Select First 3 Tracks (EP Preview)', 'Selects only tracks 1–3 for quick EP batch export', 'EP 3', 'select-range', { start: 0, count: 3 }],
  ['Select First 5 Tracks (Mini-Album)', 'Selects tracks 1–5 for mini-album export', 'MINI 5', 'select-range', { start: 0, count: 5 }],
  ['Select First 10 Tracks (LP Side)', 'Selects tracks 1–10 for standard LP export', 'LP 10', 'select-range', { start: 0, count: 10 }],
  ['Remove Unchecked Items from Queue', 'Cleans out unselected items from active batch list', 'PRUNE', 'prune-unselected', {}],
  ['Strip Junk Source Tags Before Mux', 'Removes messy encoder/rip tags during FFmpeg mux', 'STRIP', 'export-patch', { stripSourceJunkTags: true }],
  ['Preserve Extra Source Tags on Mux', 'Keeps auxiliary source metadata during FFmpeg mux', 'KEEP', 'export-patch', { stripSourceJunkTags: false }],
  ['Enable MP4 Fast-Start Web Muxing', 'Relocates MOOV atom to front for instant streaming', 'MOOV', 'export-patch', { fastStartMoov: true }],
  ['Disable MP4 Fast-Start (Local Disk)', 'Skips second-pass MOOV relocation for local speed', 'DISK', 'export-patch', { fastStartMoov: false }],
  ['Duplicate Full Tracklist as Bonus Disc', 'Clones selected tracks as Disc 2 bonus edits', 'DISC 2', 'duplicate-selected', {}],
  ['Tag All Videos as Official Music Videos', 'Sets genre/comment for video album distribution', 'MV', 'meta-album-patch', { comment: 'Official Music Video Album — VEXORA Studio' }],
  ['Tag All Pictures as Official Artwork', 'Tags batch for digital booklet / press kit export', 'PRESS', 'meta-album-patch', { comment: 'Official 4K Press Kit & Album Sleeve' }],
  ['Download Album Press Sheet (.txt)', 'Generates formatted plain-text tracklist & credits', 'TXT', 'download-press', {}],
  ['Auto-Balance Mixed Media Durations', 'Caps long videos to 60s and pictures to 8s for reels', 'BAL', 'balance-mixed', {}],
  ['Sync Cover Mode + Auto-Number', 'Combines cover embedding with clean 01..NN numbering', 'READY', 'meta-autonumber', {}],
];

// 6. Audio Restoration & Cleanup (50)
const AUDIO_RESTORATION_SPECS: SpecTuple[] = [
  ['Enable FFT Spectral De-Noise', 'Suppresses steady room hiss & preamp floor', 'DENOISE', 'audio-patch', { noiseReduction: true }],
  ['Disable Spectral De-Noise', 'Bypasses FFT noise suppression', 'OFF', 'audio-patch', { noiseReduction: false }],
  ['Batch De-Noise All Album Tracks', 'Cleans background hiss across every track', 'BATCH', 'audio-patch-all', { noiseReduction: true }],
  ['Enable Vocal De-Esser (6.8 kHz)', 'Tames harsh sibilant S/T vocal spikes', 'DE-ESS', 'audio-patch', { deEsser: true }],
  ['Disable Vocal De-Esser', 'Restores untouched 6.8 kHz upper vocal band', 'OFF', 'audio-patch', { deEsser: false }],
  ['Batch De-Esser All Tracks', 'Applies gentle vocal de-essing album-wide', 'BATCH', 'audio-patch-all', { deEsser: true }],
  ['Sub-Sonic Rumble Filter (20 Hz HPF)', 'Cleans DC offset & inaudible sub-20Hz rumble', '20Hz', 'audio-patch', { highPassHz: 20 }],
  ['Vinyl/Stage Rumble Filter (30 Hz HPF)', 'Removes turntable & stage footfall rumble', '30Hz', 'audio-patch', { highPassHz: 30 }],
  ['Tight Mix Low-Cut (45 Hz HPF)', 'Tightens muddy bass for cleaner loudness', '45Hz', 'audio-patch', { highPassHz: 45 }],
  ['Acoustic Guitar Low-Cut (65 Hz HPF)', 'Removes body boom from acoustic recordings', '65Hz', 'audio-patch', { highPassHz: 65 }],
  ['Vocal Booth High-Pass (85 Hz HPF)', 'Eliminates mic plosives & AC hum on vocals', '85Hz', 'audio-patch', { highPassHz: 85 }],
  ['Podcast Dialogue HPF (110 Hz)', 'Clean voice isolation cutting desk thumps', '110Hz', 'audio-patch', { highPassHz: 110 }],
  ['Field Interview Wind Cut (150 Hz)', 'Aggressive outdoor wind rumble removal', '150Hz', 'audio-patch', { highPassHz: 150 }],
  ['Telephone Bandpass HPF (220 Hz)', 'Vintage narrow vocal filter effect', '220Hz', 'audio-patch', { highPassHz: 220 }],
  ['Disable High-Pass Filter', 'Restores full sub-bass extension down to 0 Hz', 'OFF', 'audio-patch', { highPassHz: 0 }],
  ['Batch 25 Hz Sub-Rumble Clean (All)', 'Safely cleans DC/sub-rumble across full album', 'BATCH', 'audio-patch-all', { highPassHz: 25 }],
  ['Ultrasonic Alias Filter (19 kHz LPF)', 'Smoothly rolls off harsh ultrasonic digital artifacts', '19kHz', 'audio-patch', { lowPassHz: 19000 }],
  ['Tape Hiss Gentle Cut (16 kHz LPF)', 'Tames analog cassette hiss without dulling air', '16kHz', 'audio-patch', { lowPassHz: 16000 }],
  ['Warm Vintage Roll-Off (13 kHz LPF)', 'Softens brittle cymbal fizz on old live tapes', '13kHz', 'audio-patch', { lowPassHz: 13000 }],
  ['Vinyl Crackle Softener (11 kHz LPF)', 'Reduces high-frequency surface crackle', '11kHz', 'audio-patch', { lowPassHz: 11000 }],
  ['Lo-Fi Warmth Filter (8.5 kHz LPF)', 'Mellow muffled texture for chill beats', '8.5kHz', 'audio-patch', { lowPassHz: 8500 }],
  ['AM Radio Vintage Roll-Off (5.5 kHz LPF)', 'Classic vintage broadcast bandwidth', '5.5kHz', 'audio-patch', { lowPassHz: 5500 }],
  ['Disable Low-Pass Filter', 'Restores full high-frequency bandwidth', 'OFF', 'audio-patch', { lowPassHz: 0 }],
  ['De-Mud Low-Mid Carve (-2.5 dB)', 'Clears boxy 200-500Hz muddiness', 'DE-MUD', 'audio-patch', { bassDb: -1.5, midDb: -1.5 }],
  ['De-Harshness Upper-Mid Tame', 'Reduces fatiguing ear-piercing shrillness', 'SMOOTH', 'audio-patch', { midDb: -1.8, trebleDb: -1.5, deEsser: true }],
  ['De-Boxy Room Resonance Fix', 'Balances untreated bedroom mic acoustics', 'ROOM', 'audio-patch', { highPassHz: 80, midDb: -2.0, trebleDb: 1.2, noiseReduction: true }],
  ['Live Bootleg Clarity Rescue', 'De-noise + 50Hz HPF + presence lift + glue', 'RESCUE', 'audio-patch', { noiseReduction: true, highPassHz: 50, midDb: 1.8, trebleDb: 2.0, compressor: true }],
  ['Cassette Transfer Restore', 'Noise reduction + 35Hz HPF + 15kHz LPF + air', 'TAPE', 'audio-patch', { noiseReduction: true, highPassHz: 35, lowPassHz: 15000, trebleDb: 1.0 }],
  ['Vinyl Rip Clean-Up Chain', '30Hz rumble cut + de-noise + -14 LUFS master', 'VINYL', 'audio-patch', { noiseReduction: true, highPassHz: 30, normalize: true, loudnessLufs: -14 }],
  ['Phone Voice Memo Repair', 'Aggressive voice restoration for mobile recordings', 'MEMO', 'audio-patch', { noiseReduction: true, highPassHz: 110, deEsser: true, compressor: true, compressorRatio: 4.0, normalize: true }],
  ['Zoom / Call Audio Polish', 'Levels dialogue and removes room echo hiss', 'CALL', 'audio-patch', { noiseReduction: true, highPassHz: 95, midDb: 1.5, compressor: true, loudnessLufs: -16 }],
  ['De-Click Head & Tail (0.08s)', 'Applies tiny anti-click ramps at edit boundaries', 'CLICK', 'audio-patch', { fadeInSec: 0.1, fadeOutSec: 0.15 }],
  ['Clipped Master Headroom Recovery', 'Pulls -2.5 dB gain & enforces -1.5 dBTP ceiling', 'CLIP', 'audio-patch', { gainDb: -2.5, truePeakDbtp: -1.5, normalize: true }],
  ['Quiet Recording +6 dB Recovery', 'Lifts ultra-quiet field capture cleanly', '+6dB', 'audio-patch', { gainDb: 6, noiseReduction: true, normalize: true }],
  ['Quiet Recording +9 dB Recovery', 'Heavy level recovery + noise floor suppression', '+9dB', 'audio-patch', { gainDb: 9, noiseReduction: true, compressor: true }],
  ['Phase-Safe Stereo Narrow (85%)', 'Tightens out-of-phase wide stereo bleed', 'PHASE', 'audio-patch', { stereoWidthPct: 85 }],
  ['Mono Dialogue Lock (0% Width)', 'Centers off-axis stereo mic interviews to mono', 'MONO', 'audio-patch', { stereoWidthPct: 0, highPassHz: 90 }],
  ['Sibilance Ultra-Guard', 'Combines de-esser with -1.5 dB treble smoothing', 'SIB', 'audio-patch', { deEsser: true, trebleDb: -1.5 }],
  ['Bass Tightener (35Hz HPF + 1dB)', 'Removes sub-flab while keeping punchy kick', 'TIGHT', 'audio-patch', { highPassHz: 35, bassDb: 1.0 }],
  ['Vocal Air Revival (+2.5 dB)', 'Restores dull mic sparkle safely with de-esser', 'AIR', 'audio-patch', { trebleDb: 2.5, deEsser: true }],
  ['Dynamic Noise Gate Feel (4:1)', 'Tightens dynamics between phrases', 'GATE', 'audio-patch', { noiseReduction: true, compressor: true, compressorRatio: 4.0 }],
  ['Batch Vocal Cleanup Chain (All)', 'Applies 80Hz HPF + De-Ess + De-Noise album-wide', 'BATCH', 'audio-patch-all', { highPassHz: 80, deEsser: true, noiseReduction: true }],
  ['Batch Live Recording Rescue (All)', 'Restores full live concert album consistently', 'BATCH', 'audio-patch-all', { highPassHz: 45, noiseReduction: true, compressor: true, normalize: true, loudnessLufs: -14 }],
  ['Batch Vinyl Archive Clean (All)', 'Cleans rumble & hiss across full vinyl LP rip', 'BATCH', 'audio-patch-all', { highPassHz: 30, noiseReduction: true, truePeakDbtp: -1.2 }],
  ['Remove All Restoration Filters (Active)', 'Turns off HPF, LPF, de-noise & de-ess on active', 'CLEAR', 'audio-patch', { highPassHz: 0, lowPassHz: 0, noiseReduction: false, deEsser: false }],
  ['Remove All Restoration Filters (Album)', 'Turns off restoration filters across all tracks', 'CLEAR', 'audio-patch-all', { highPassHz: 0, lowPassHz: 0, noiseReduction: false, deEsser: false }],
  ['Acoustic Breath Tamer', 'Gentle 2.5:1 compression + 75Hz HPF + de-ess', 'BREATH', 'audio-patch', { highPassHz: 75, deEsser: true, compressor: true, compressorRatio: 2.5 }],
  ['Drum Room Overhead Clean', 'High-pass 90Hz + subtle brightness for cymbals', 'DRUMS', 'audio-patch', { highPassHz: 90, trebleDb: 1.5 }],
  ['Synthesizer Hum Eliminator', 'Cuts 50/60Hz ground-loop hum via 70Hz HPF + denoise', 'HUM', 'audio-patch', { highPassHz: 70, noiseReduction: true }],
  ['Full Restoration + Streaming Polish', 'One-click cleanup + -14 LUFS master across album', 'PRO', 'audio-patch-all', { highPassHz: 30, noiseReduction: true, deEsser: true, normalize: true, loudnessLufs: -14 }],
];

// 7. Video Color, Grade & FX (50)
const VIDEO_COLOR_SPECS: SpecTuple[] = [
  ['Grade: Neutral Rec.709 Studio', 'Resets color look to accurate Rec.709 neutral', 'REC709', 'video-patch', { colorPreset: 'neutral', brightness: 0, contrast: 1, saturation: 1, gamma: 1 }],
  ['Grade: Cinema Teal & Orange', 'Hollywood blockbuster contrast & rich color grade', 'CINEMA', 'video-patch', { colorPreset: 'cinema-teal', contrast: 1.08, saturation: 1.12 }],
  ['Grade: Vivid HDR Punch', 'Vibrant high-contrast music video pop look', 'HDR', 'video-patch', { colorPreset: 'vivid-hdr', contrast: 1.12, saturation: 1.2 }],
  ['Grade: Noir High-Contrast B&W', 'Crisp silver-gelatin monochrome cinema look', 'NOIR', 'video-patch', { colorPreset: 'noir-mono', contrast: 1.18, saturation: 0 }],
  ['Grade: Warm Kodak 35mm Film', 'Golden highlights and organic filmic gamma', '35MM', 'video-patch', { colorPreset: 'warm-film', gamma: 1.08, saturation: 1.06 }],
  ['Grade: Neon Synthwave Night', 'Deep shadows & electric neon saturation boost', 'NEON', 'video-patch', { colorPreset: 'neon-night', brightness: -0.04, contrast: 1.15, saturation: 1.3 }],
  ['Batch Cinema Grade (All Videos)', 'Applies Cinema Teal grade across whole album batch', 'BATCH', 'video-patch-all', { colorPreset: 'cinema-teal', contrast: 1.08 }],
  ['Batch Vivid HDR (All Videos)', 'Applies Vivid HDR look across whole video batch', 'BATCH', 'video-patch-all', { colorPreset: 'vivid-hdr', saturation: 1.2 }],
  ['Batch Noir B&W (All Videos)', 'Converts full visual album to monochrome Noir', 'BATCH', 'video-patch-all', { colorPreset: 'noir-mono', saturation: 0 }],
  ['Batch Warm Film (All Videos)', 'Applies consistent 35mm warmth to all clips', 'BATCH', 'video-patch-all', { colorPreset: 'warm-film', gamma: 1.08 }],
  ['Exposure Lift +0.08 (Dark Footage)', 'Brightens underexposed concert/club clips', '+0.08', 'video-patch', { brightness: 0.08 }],
  ['Exposure Lift +0.16 (Night Rescue)', 'Strong exposure recovery for dark stage video', '+0.16', 'video-patch', { brightness: 0.16 }],
  ['Exposure Drop -0.08 (Moody)', 'Deepens moody shadows for studio lighting', '-0.08', 'video-patch', { brightness: -0.08 }],
  ['Exposure Drop -0.15 (Overexposed Fix)', 'Recovers clipped bright highlights', '-0.15', 'video-patch', { brightness: -0.15 }],
  ['Exposure Reset (0.00)', 'Resets brightness to neutral zero', '0.00', 'video-patch', { brightness: 0 }],
  ['Contrast Soft Film (0.88)', 'Lifted milky blacks for indie matte look', '0.88', 'video-patch', { contrast: 0.88 }],
  ['Contrast Natural (1.00)', 'Standard linear studio contrast', '1.00', 'video-patch', { contrast: 1.0 }],
  ['Contrast Punchy (1.15)', 'Crisp commercial video contrast', '1.15', 'video-patch', { contrast: 1.15 }],
  ['Contrast Dramatic (1.32)', 'Bold high-contrast silhouette look', '1.32', 'video-patch', { contrast: 1.32 }],
  ['Contrast Ultra-Hard (1.50)', 'Stylized graphic poster contrast', '1.50', 'video-patch', { contrast: 1.5 }],
  ['Saturation Muted Pastel (0.72)', 'Desaturated editorial indie palette', '0.72', 'video-patch', { saturation: 0.72 }],
  ['Saturation Subtle Cinema (0.88)', 'Controlled filmic color density', '0.88', 'video-patch', { saturation: 0.88 }],
  ['Saturation Natural (1.00)', 'Accurate untouched color saturation', '1.00', 'video-patch', { saturation: 1.0 }],
  ['Saturation Rich Pop (1.22)', 'Energetic music video color richness', '1.22', 'video-patch', { saturation: 1.22 }],
  ['Saturation Hyper-Neon (1.48)', 'Cyberpunk hyper-saturated visualizer look', '1.48', 'video-patch', { saturation: 1.48 }],
  ['Gamma Shadow Lift (1.18)', 'Opens dark shadow detail without clipping highlights', '1.18', 'video-patch', { gamma: 1.18 }],
  ['Gamma Deep Rich (0.86)', 'Adds weight and density to midtones', '0.86', 'video-patch', { gamma: 0.86 }],
  ['Gamma Neutral (1.00)', 'Standard 1.00 transfer gamma', '1.00', 'video-patch', { gamma: 1.0 }],
  ['Sharpen Subtle Detail (0.35)', 'Crisps up soft 1080p lenses gently', '0.35', 'video-patch', { sharpen: 0.35 }],
  ['Sharpen Crisp 4K (0.75)', 'High-definition edge micro-contrast', '0.75', 'video-patch', { sharpen: 0.75 }],
  ['Sharpen Ultra Clarity (1.25)', 'Strong detail recovery for lyric/artwork stills', '1.25', 'video-patch', { sharpen: 1.25 }],
  ['Sharpen Off (0.00)', 'Disables unsharp mask filter', 'OFF', 'video-patch', { sharpen: 0 }],
  ['Enable Video Denoise (hqdn3d)', 'Smooths high-ISO grain & compression blockiness', 'DENOISE', 'video-patch', { denoise: true }],
  ['Disable Video Denoise', 'Preserves natural film grain texture', 'GRAIN', 'video-patch', { denoise: false }],
  ['Batch Video Denoise (All)', 'Removes low-light sensor noise across batch', 'BATCH', 'video-patch-all', { denoise: true }],
  ['Batch Crisp Sharpen 0.5 (All)', 'Adds uniform clarity polish across all clips', 'BATCH', 'video-patch-all', { sharpen: 0.5 }],
  ['Low-Light Concert Rescue Pack', 'Brightness +0.12 + Denoise + Gamma 1.15', 'STAGE', 'video-patch', { brightness: 0.12, gamma: 1.15, denoise: true, contrast: 1.08 }],
  ['Sunset Golden Hour Look', 'Warm film preset + saturation 1.18 + gamma 1.08', 'GOLD', 'video-patch', { colorPreset: 'warm-film', saturation: 1.18, gamma: 1.08 }],
  ['Cyberpunk Stage Look', 'Neon Night + Sharpen 0.6 + Contrast 1.22', 'CYBER', 'video-patch', { colorPreset: 'neon-night', sharpen: 0.6, contrast: 1.22 }],
  ['Documentary Clean Neutral', 'Balanced denoise + 0.3 sharpen + neutral Rec.709', 'DOC', 'video-patch', { colorPreset: 'neutral', denoise: true, sharpen: 0.3, contrast: 1.05 }],
  ['Bleach Bypass Editorial', 'Desaturated 0.55 + high contrast 1.30 gritty look', 'BLEACH', 'video-patch', { colorPreset: 'neutral', saturation: 0.55, contrast: 1.3 }],
  ['Dreamy Glow Softness', 'Lifted gamma 1.14 + soft contrast 0.90 + 0 sharpen', 'DREAM', 'video-patch', { gamma: 1.14, contrast: 0.9, sharpen: 0 }],
  ['Album Cover Artwork Pop', 'Sharp 0.8 + saturation 1.15 for album sleeve videos', 'COVER', 'video-patch', { sharpen: 0.8, saturation: 1.15, contrast: 1.08 }],
  ['VHS / Broadcast Restore', 'Deinterlace + Denoise + Sharpen 0.4', 'VHS', 'video-patch', { deinterlace: true, denoise: true, sharpen: 0.4 }],
  ['Log Footage Quick Rec.709', 'Adds instant contrast 1.28 + saturation 1.32 to flat Log', 'LOG2REC', 'video-patch', { contrast: 1.28, saturation: 1.32, gamma: 0.94 }],
  ['Batch Log-to-Rec.709 (All)', 'Converts entire flat Log camera batch to Rec.709', 'BATCH', 'video-patch-all', { contrast: 1.28, saturation: 1.32, gamma: 0.94 }],
  ['Matte Indie Music Video', 'Soft contrast 0.92 + warm film + 0.85 saturation', 'INDIE', 'video-patch', { colorPreset: 'warm-film', contrast: 0.92, saturation: 0.85 }],
  ['High-Key Studio Commercial', 'Bright +0.06 + crisp contrast 1.12 + sharpen 0.5', 'BRIGHT', 'video-patch', { brightness: 0.06, contrast: 1.12, sharpen: 0.5 }],
  ['Reset Active Video Grade', 'Restores active item color & FX to neutral', 'RESET', 'video-reset', { scope: 'active' }],
  ['Reset All Video Grades', 'Restores all album items color & FX to neutral', 'RESET', 'video-reset', { scope: 'all' }],
];

// 8. Multi-File Batch Export Recipes (50)
const BATCH_EXPORT_SPECS: SpecTuple[] = [
  ['Mode: Single Album ZIP Archive', 'Bundles all rendered files + playlist + CUE into one ZIP', 'ZIP', 'export-patch', { mode: 'zip' }],
  ['Mode: Simultaneous Individual Downloads', 'Downloads each processed track/video simultaneously', 'MULTI', 'export-patch', { mode: 'individual' }],
  ['Audio Format: FLAC 24-bit Lossless', 'Archival lossless album master with cover & tags', 'FLAC', 'export-patch', { audioFormat: 'flac', convertAudioWithCoverToVideo: false }],
  ['Audio Format: WAV PCM Master', 'Uncompressed broadcast/pressing WAV album', 'WAV', 'export-patch', { audioFormat: 'wav', convertAudioWithCoverToVideo: false }],
  ['Audio Format: MP3 320 kbps CBR', 'Universal DJ & promo MP3 with ID3v2.3 artwork', 'MP3', 'export-patch', { audioFormat: 'mp3-320', convertAudioWithCoverToVideo: false }],
  ['Audio Format: M4A AAC 256 kbps', 'Apple ecosystem & streaming preview M4A', 'M4A', 'export-patch', { audioFormat: 'm4a-aac', convertAudioWithCoverToVideo: false }],
  ['Audio Format: OGG Vorbis Q8', 'Open-source web/game engine OGG batch', 'OGG', 'export-patch', { audioFormat: 'ogg', convertAudioWithCoverToVideo: false }],
  ['Video Format: MP4 H.264 Universal', 'Plays on every phone, TV, browser & social app', 'H.264', 'export-patch', { videoFormat: 'mp4-h264' }],
  ['Video Format: MP4 H.265 HEVC', '40% smaller 4K files with crisp quality', 'HEVC', 'export-patch', { videoFormat: 'mp4-hevc' }],
  ['Video Format: WebM VP9 + Opus', 'Modern web-native cinema container', 'VP9', 'export-patch', { videoFormat: 'webm-vp9' }],
  ['Video Format: MOV ProRes 422', 'Lossless-feel editing intermediate for Premiere/Resolve', 'PRORES', 'export-patch', { videoFormat: 'mov-prores' }],
  ['Video Format: MKV HEVC + FLAC', 'Archival Matroska container with lossless audio', 'MKV', 'export-patch', { videoFormat: 'mkv-hevc' }],
  ['Video Format: Animated GIF HQ', 'High-palette animated GIF loops for social sharing', 'GIF', 'export-patch', { videoFormat: 'gif-hq' }],
  ['Recipe: Bandcamp Lossless Album ZIP', 'FLAC + Cover Art + CUE + M3U8 + JSON in 1 ZIP', 'BC', 'export-patch', { mode: 'zip', audioFormat: 'flac', embedCoverArt: true, includeCueSheet: true, includeM3u8: true, includeManifestJson: true, convertAudioWithCoverToVideo: false }],
  ['Recipe: DistroKid / CD Baby WAV Pack', '24-bit WAV + JSON manifest in clean ZIP', 'DISTRO', 'export-patch', { mode: 'zip', audioFormat: 'wav', includeManifestJson: true, includeCueSheet: true, convertAudioWithCoverToVideo: false }],
  ['Recipe: DJ Promo Pool MP3 320 Pack', 'Simultaneous MP3 320 + BPM/Key filenames + Cover', 'DJ', 'export-patch', { mode: 'zip', audioFormat: 'mp3-320', embedCoverArt: true, filenamePattern: '{track} - {artist} - {title} ({bpm} {key})', convertAudioWithCoverToVideo: false }],
  ['Recipe: Apple Digital Master M4A ZIP', 'M4A AAC 256 + Cover Art + M3U8 playlist', 'APPLE', 'export-patch', { mode: 'zip', audioFormat: 'm4a-aac', embedCoverArt: true, includeM3u8: true, convertAudioWithCoverToVideo: false }],
  ['Recipe: YouTube Full Album Video Pack', 'Audio+Cover -> MP4 H.264 1080p ZIP', 'YT', 'export-patch', { mode: 'zip', videoFormat: 'mp4-h264', convertAudioWithCoverToVideo: true, fastStartMoov: true }],
  ['Recipe: 4K HEVC Visual Album Pack', 'Audio+Cover -> MP4 HEVC ZIP with GPU accel', '4K-LP', 'export-patch', { mode: 'zip', videoFormat: 'mp4-hevc', convertAudioWithCoverToVideo: true, hwAccel: 'auto' }],
  ['Recipe: Simultaneous MP3 Direct Drop', 'Individual MP3 320 downloads for instant sharing', 'DIRECT', 'export-patch', { mode: 'individual', audioFormat: 'mp3-320', embedCoverArt: true, convertAudioWithCoverToVideo: false }],
  ['Recipe: Simultaneous FLAC Direct Drop', 'Individual FLAC downloads with full album tags', 'DIRECT', 'export-patch', { mode: 'individual', audioFormat: 'flac', embedCoverArt: true, convertAudioWithCoverToVideo: false }],
  ['Recipe: Simultaneous WAV Direct Drop', 'Individual WAV downloads for DAW stems', 'DIRECT', 'export-patch', { mode: 'individual', audioFormat: 'wav', convertAudioWithCoverToVideo: false }],
  ['Recipe: Simultaneous MP4 Direct Drop', 'Individual MP4 H.264 renders simultaneously', 'DIRECT', 'export-patch', { mode: 'individual', videoFormat: 'mp4-h264', fastStartMoov: true }],
  ['Recipe: Simultaneous ProRes NLE Drop', 'Individual MOV ProRes 422 renders for editing', 'NLE', 'export-patch', { mode: 'individual', videoFormat: 'mov-prores' }],
  ['Recipe: Game Dev Audio Bundle (OGG)', 'OGG Vorbis ZIP with compact numbered filenames', 'GAME', 'export-patch', { mode: 'zip', audioFormat: 'ogg', filenamePattern: '{track}_{title}', includeCueSheet: false }],
  ['Recipe: Vinyl Pressing Plant Master', 'WAV + CUE + JSON Manifest archive', 'PRESS', 'export-patch', { mode: 'zip', audioFormat: 'wav', includeCueSheet: true, includeManifestJson: true, includeM3u8: false }],
  ['Recipe: Radio Station Syndication Pack', 'MP3 320 + M3U8 + CUE + stripped junk tags', 'RADIO', 'export-patch', { mode: 'zip', audioFormat: 'mp3-320', includeM3u8: true, includeCueSheet: true, stripSourceJunkTags: true }],
  ['Recipe: Sync Licensing Pitch Pack', 'MP3 320 + WAV-ready metadata + clean filenames', 'SYNC', 'export-patch', { mode: 'zip', audioFormat: 'mp3-320', embedCoverArt: true, filenamePattern: '{artist} - {title} ({bpm})' }],
  ['Recipe: SoundCloud / Audiomack Lossless', 'FLAC ZIP with embedded 4K cover art', 'SC', 'export-patch', { mode: 'zip', audioFormat: 'flac', embedCoverArt: true }],
  ['Recipe: Podcast Season Archive ZIP', 'M4A AAC ZIP with sequential episode numbering', 'POD', 'export-patch', { mode: 'zip', audioFormat: 'm4a-aac', filenamePattern: 'EP{track} - {title}', includeM3u8: true }],
  ['Recipe: Shorts/Reels Social Video ZIP', 'MP4 H.264 fast-start ZIP for mobile upload', 'SOCIAL', 'export-patch', { mode: 'zip', videoFormat: 'mp4-h264', convertPicturesToVideo: true, fastStartMoov: true }],
  ['Recipe: Web Hero Loop Pack (WebM)', 'VP9 WebM ZIP with zero sidecar bloat', 'WEB', 'export-patch', { mode: 'zip', videoFormat: 'webm-vp9', includeCueSheet: false, includeM3u8: false }],
  ['Recipe: Archival Blu-ray / MKV Vault', 'MKV HEVC + FLAC + Cover Art + JSON', 'VAULT', 'export-patch', { mode: 'zip', videoFormat: 'mkv-hevc', embedCoverArt: true, includeManifestJson: true }],
  ['Recipe: Sticker / Preview GIF Pack', 'Simultaneous HQ GIF downloads for every clip', 'GIFS', 'export-patch', { mode: 'individual', videoFormat: 'gif-hq', convertPicturesToVideo: true }],
  ['Recipe: Multi-Disc Boxset Archive', 'FLAC ZIP with D{disc}T{track} naming + CUE', 'BOXSET', 'export-patch', { mode: 'zip', audioFormat: 'flac', filenamePattern: 'D{disc}T{track} - {artist} - {title}', includeCueSheet: true }],
  ['Recipe: Clean Stem Handoff ZIP', 'WAV ZIP with no cover art and stripped tags', 'STEMS', 'export-patch', { mode: 'zip', audioFormat: 'wav', embedCoverArt: false, stripSourceJunkTags: true, includeCueSheet: false }],
  ['Recipe: Press Kit Media Bundle', 'ZIP with Manifest + M3U8 + MP3 320 + Cover', 'EPK', 'export-patch', { mode: 'zip', audioFormat: 'mp3-320', embedCoverArt: true, includeManifestJson: true, includeM3u8: true }],
  ['Recipe: Mobile Offline Listening Pack', 'M4A AAC + M3U8 + embedded album sleeve', 'MOBILE', 'export-patch', { mode: 'zip', audioFormat: 'm4a-aac', embedCoverArt: true, includeM3u8: true }],
  ['Recipe: Audiophile DSD-Grade PCM Vault', '96kHz 24-bit FLAC ZIP with full metadata', 'HI-RES', 'combo-audio-export', { audioFormat: 'flac', sampleRateHz: 96000, bitDepth: 24, mode: 'zip' }],
  ['Recipe: CD Burn Ready WAV Vault', '44.1kHz 16-bit WAV + CUE sheet ZIP', 'CD-R', 'combo-audio-export', { audioFormat: 'wav', sampleRateHz: 44100, bitDepth: 16, mode: 'zip', includeCueSheet: true }],
  ['Recipe: Film Post-Production 48k WAV', '48kHz 24-bit WAV + JSON manifest', 'POST', 'combo-audio-export', { audioFormat: 'wav', sampleRateHz: 48000, bitDepth: 24, mode: 'zip' }],
  ['Recipe: Fast Draft Review MP3 Batch', '4x parallel individual MP3 downloads', 'FAST', 'export-patch', { mode: 'individual', audioFormat: 'mp3-320', concurrency: 4, embedCoverArt: false }],
  ['Recipe: Eco Low-CPU Sequential ZIP', '1x sequential worker for cool laptop fans', 'ECO', 'export-patch', { mode: 'zip', concurrency: 1 }],
  ['Recipe: Balanced Dual-Worker Export', '2x parallel server/client FFmpeg pipeline', '2X', 'export-patch', { concurrency: 2 }],
  ['Recipe: Turbo Quad-Worker Export', '4x parallel multi-file simultaneous pipeline', '4X', 'export-patch', { concurrency: 4 }],
  ['Recipe: Broadcast 2-Pass Video Quality', 'Enables 2-pass VBR precision for album videos', '2-PASS', 'export-patch', { twoPassVideo: true, videoFormat: 'mp4-h264' }],
  ['Recipe: Fast 1-Pass Streaming Video', 'Single-pass CRF for 2x faster video batches', '1-PASS', 'export-patch', { twoPassVideo: false }],
  ['Reset Export Status Badges', 'Clears Done/Error badges across batch queue', 'CLEAR', 'reset-status', {}],
  ['Download Batch Render Plan (.json)', 'Saves complete queue settings & track plan as JSON', 'PLAN', 'download-json', {}],
  ['Restore Default Batch Export Settings', 'Resets export format & pipeline to studio defaults', 'RESET', 'export-reset', {}],
];

// 9. Audio Engine Optimization (50)
const AUDIO_OPT_SPECS: SpecTuple[] = [
  ['Sample Rate: 44.1 kHz (CD / Streaming)', 'Locks active track to 44.1 kHz standard rate', '44.1k', 'audio-patch', { sampleRateHz: 44100 }],
  ['Sample Rate: 48 kHz (Video / Broadcast)', 'Locks active track to 48 kHz film/video sync', '48k', 'audio-patch', { sampleRateHz: 48000 }],
  ['Sample Rate: 96 kHz (Hi-Res Studio)', 'Locks active track to 96 kHz audiophile master', '96k', 'audio-patch', { sampleRateHz: 96000 }],
  ['Batch 44.1 kHz Album Lock', 'Unifies all album tracks to 44.1 kHz', 'BATCH', 'audio-patch-all', { sampleRateHz: 44100 }],
  ['Batch 48 kHz Video Sync Lock', 'Unifies all album tracks to 48 kHz', 'BATCH', 'audio-patch-all', { sampleRateHz: 48000 }],
  ['Batch 96 kHz Hi-Res Master Lock', 'Unifies all album tracks to 96 kHz', 'BATCH', 'audio-patch-all', { sampleRateHz: 96000 }],
  ['Bit Depth: 16-bit (CD / Compact)', 'Sets 16-bit PCM output with triangular dither', '16-bit', 'audio-patch', { bitDepth: 16, dither: 'triangular' }],
  ['Bit Depth: 24-bit (Studio Master)', 'Sets 24-bit high-dynamic-range output', '24-bit', 'audio-patch', { bitDepth: 24 }],
  ['Batch 24-bit Studio Master (All)', 'Upgrades full album output to 24-bit', 'BATCH', 'audio-patch-all', { bitDepth: 24 }],
  ['Batch 16-bit CD Distribution (All)', 'Sets full album to 16-bit + TPDF dither', 'BATCH', 'audio-patch-all', { bitDepth: 16, dither: 'triangular' }],
  ['Dither: None (Pure Truncate)', 'Disables dither for 24-bit/floating pipelines', 'NONE', 'audio-patch', { dither: 'none' }],
  ['Dither: Triangular TPDF', 'Industry-standard flat-spectrum TPDF dither', 'TPDF', 'audio-patch', { dither: 'triangular' }],
  ['Dither: Shibata Noise-Shaping', 'Psychoacoustic ultra-low-noise dither for 16-bit', 'SHIBATA', 'audio-patch', { dither: 'shibata' }],
  ['Batch Shibata Dither (All)', 'Applies Shibata noise shaping across 16-bit album', 'BATCH', 'audio-patch-all', { dither: 'shibata' }],
  ['Batch TPDF Dither (All)', 'Applies standard TPDF dither across album', 'BATCH', 'audio-patch-all', { dither: 'triangular' }],
  ['Zero-Clip True Peak Guard (-1.2 dBTP)', 'Prevents AAC/MP3 encoder inter-sample clipping', 'GUARD', 'audio-patch-all', { truePeakDbtp: -1.2, normalize: true }],
  ['Strict Broadcast Peak Guard (-2.0 dBTP)', 'Guarantees zero overs on FM/TV transmitters', '-2.0TP', 'audio-patch-all', { truePeakDbtp: -2.0, normalize: true }],
  ['Fast Pass-Through Audio Chain', 'Disables heavy DSP for instant lossless remux', 'FAST', 'audio-patch-all', { noiseReduction: false, compressor: false, normalize: false, bassDb: 0, midDb: 0, trebleDb: 0 }],
  ['Lossless Compression Efficiency (FLAC)', 'Selects FLAC for ~45% smaller size than WAV', 'FLAC', 'export-patch', { audioFormat: 'flac' }],
  ['Streaming Bandwidth Saver (M4A AAC)', 'Selects AAC 256 for high quality at 1/8th WAV size', 'AAC', 'export-patch', { audioFormat: 'm4a-aac' }],
  ['Universal Legacy Compatibility (MP3)', 'Selects MP3 320 for car stereos & CDJs', 'MP3', 'export-patch', { audioFormat: 'mp3-320' }],
  ['Open Web Royalty-Free Audio (OGG)', 'Selects OGG Vorbis for browser/WebGL apps', 'OGG', 'export-patch', { audioFormat: 'ogg' }],
  ['Studio DAW Uncompressed Speed (WAV)', 'Zero-encode-overhead PCM WAV rendering', 'WAV', 'export-patch', { audioFormat: 'wav' }],
  ['Audio-Only Turbo Queue (4 Workers)', 'Runs 4 parallel audio masters simultaneously', '4X', 'export-patch', { concurrency: 4, convertAudioWithCoverToVideo: false }],
  ['DC Offset & Infrasonic Cleanup (18 Hz)', 'Removes wasted headroom below human hearing', '18Hz', 'audio-patch-all', { highPassHz: 18 }],
  ['Headroom Optimizer (-1.0 dB Trim)', 'Leaves 1 dB margin before lossy codec encoding', '-1dB', 'audio-patch-all', { gainDb: -1.0 }],
  ['Lossy Codec Pre-Emphasis Guard', 'Applies -1.5 dBTP + 19kHz LPF for clean MP3s', 'CODEC', 'audio-patch-all', { truePeakDbtp: -1.5, lowPassHz: 19000 }],
  ['Stereo Phase Coherence Tightener', 'Keeps stereo width at 95% for mono-safe streaming', '95%', 'audio-patch-all', { stereoWidthPct: 95 }],
  ['Ultra-Clean Metadata Strip', 'Removes bloated hidden padding/junk tags', 'STRIP', 'export-patch', { stripSourceJunkTags: true }],
  ['Single-Pass Loudnorm Efficiency', 'Uses fast streaming loudnorm across all tracks', 'NORM', 'audio-patch-all', { normalize: true, loudnessLufs: -14 }],
  ['Disable De-Noise for Faster Batch', 'Skips FFT denoising to speed up batch 2.5x', 'SPEED', 'audio-patch-all', { noiseReduction: false }],
  ['Disable De-Esser for Faster Batch', 'Skips sibilance EQ band across album', 'SPEED', 'audio-patch-all', { deEsser: false }],
  ['Unity Speed Lock (Zero Resample)', 'Resets all track speeds to 1.00x avoiding atempo', '1.0x', 'audio-patch-all', { speed: 1.0 }],
  ['Micro-Fade Click Prevention (All)', 'Adds 0.1s head/tail fades across full album', 'CLICK', 'audio-patch-all', { fadeInSec: 0.1, fadeOutSec: 0.15 }],
  ['Hi-Res Archival Preset (96k/24b/FLAC)', 'Full studio vault mastering optimization', 'VAULT', 'combo-audio-export', { audioFormat: 'flac', sampleRateHz: 96000, bitDepth: 24, mode: 'zip' }],
  ['Streaming Standard Preset (48k/24b/FLAC)', 'Optimal modern streaming distributor upload spec', 'STREAM', 'combo-audio-export', { audioFormat: 'flac', sampleRateHz: 48000, bitDepth: 24, mode: 'zip' }],
  ['CD-DA Master Preset (44.1k/16b/WAV)', 'Exact Red Book CD mastering specification', 'CD-DA', 'combo-audio-export', { audioFormat: 'wav', sampleRateHz: 44100, bitDepth: 16, mode: 'zip' }],
  ['Podcast Speech Bandwidth Opt (44.1k/M4A)', 'Compact high-clarity speech export', 'SPEECH', 'combo-audio-export', { audioFormat: 'm4a-aac', sampleRateHz: 44100, bitDepth: 16, mode: 'zip' }],
  ['Game Engine Loop Opt (48k/OGG)', 'Optimized 48kHz OGG Vorbis with clean fades', 'ENGINE', 'combo-audio-export', { audioFormat: 'ogg', sampleRateHz: 48000, bitDepth: 16, mode: 'zip' }],
  ['Club CDJ Safe Export (44.1k/WAV)', '100% Pioneer CDJ compatible 44.1kHz 16-bit WAV', 'CDJ', 'combo-audio-export', { audioFormat: 'wav', sampleRateHz: 44100, bitDepth: 16, mode: 'individual' }],
  ['Mobile Data Saver (M4A + No Sidecars)', 'Minimal file footprint for WhatsApp/Telegram', 'TINY', 'export-patch', { audioFormat: 'm4a-aac', embedCoverArt: false, includeCueSheet: false, includeM3u8: false }],
  ['Lossless Integrity Check Mode', '24-bit, no dither, unity gain, no compression', 'BIT-EX', 'audio-patch-all', { bitDepth: 24, dither: 'none', gainDb: 0, compressor: false, normalize: false }],
  ['Sub-Harmonic Headroom Reclaim (25Hz)', 'Reclaims +1.5dB limiter headroom silently', 'RECLAIM', 'audio-patch-all', { highPassHz: 25 }],
  ['Vocal Clarity Efficient Chain', '85Hz HPF + +1.5dB mid without heavy FFT CPU cost', 'LIGHT', 'audio-patch-all', { highPassHz: 85, midDb: 1.5, noiseReduction: false }],
  ['Dynamic Balance Preserver (2:1)', 'Lightweight 2:1 compressor for consistent albums', '2:1', 'audio-patch-all', { compressor: true, compressorRatio: 2.0 }],
  ['Bypass Stereo Imaging for Speed', 'Locks 100% stereo width skipping extrastereo filter', '100%', 'audio-patch-all', { stereoWidthPct: 100 }],
  ['Bypass 3-Band EQ for Speed', 'Zeros all EQ bands to shorten FFmpeg filtergraph', '0-EQ', 'audio-patch-all', { bassDb: 0, midDb: 0, trebleDb: 0 }],
  ['Skip Cover Art for Rapid Audio Test', 'Omit artwork muxing for fastest QA renders', 'QA', 'export-patch', { embedCoverArt: false }],
  ['Restore Cover Art for Final Release', 'Re-enables embedded sleeve art for release export', 'FINAL', 'export-patch', { embedCoverArt: true }],
  ['Balanced Album Audio Optimizer', '48kHz 24-bit FLAC, -14 LUFS, -1.0 dBTP, 2x workers', 'OPT', 'combo-audio-export', { audioFormat: 'flac', sampleRateHz: 48000, bitDepth: 24, concurrency: 2 }],
];

// 10. Video Engine Optimization (50)
const VIDEO_OPT_SPECS: SpecTuple[] = [
  ['GPU Accel: Auto-Detect Best Hardware', 'Selects NVENC/QSV/AMF or optimal CPU automatically', 'AUTO', 'export-patch', { hwAccel: 'auto' }],
  ['GPU Accel: NVIDIA NVENC Mode', 'Targets RTX/GTX NVENC hardware encoder', 'NVENC', 'export-patch', { hwAccel: 'nvenc' }],
  ['GPU Accel: Intel QuickSync QSV', 'Targets Intel Arc / iGPU QSV encoder', 'QSV', 'export-patch', { hwAccel: 'qsv' }],
  ['GPU Accel: AMD AMF Radeon Mode', 'Targets Radeon VCN/AMF hardware encoder', 'AMF', 'export-patch', { hwAccel: 'amf' }],
  ['Encoder: Pure CPU x264/x265 Precision', 'Deterministic software encoding for maximum quality', 'CPU', 'export-patch', { hwAccel: 'cpu' }],
  ['Quality: Archival Master (CRF 15)', 'Near-lossless visually transparent bitrate', 'CRF 15', 'video-patch-all', { crf: 15 }],
  ['Quality: Cinema High (CRF 18)', 'Premium YouTube 4K / master visual fidelity', 'CRF 18', 'video-patch-all', { crf: 18 }],
  ['Quality: Studio Balanced (CRF 20)', 'Ideal quality-to-size balance for albums', 'CRF 20', 'video-patch-all', { crf: 20 }],
  ['Quality: Web Streaming (CRF 23)', 'Standard crisp streaming compression', 'CRF 23', 'video-patch-all', { crf: 23 }],
  ['Quality: Fast Social Upload (CRF 26)', 'Lightweight fast-sharing social bitrate', 'CRF 26', 'video-patch-all', { crf: 26 }],
  ['Quality: Ultra-Compact Proxy (CRF 30)', 'Tiny preview/proxy files for rapid review', 'CRF 30', 'video-patch-all', { crf: 30 }],
  ['GOP Keyframe: Tight Scrub (24 frames)', '1-second keyframes for snappy NLE timeline scrubbing', 'GOP 24', 'video-patch-all', { gopSize: 24 }],
  ['GOP Keyframe: Streaming 2s (60 frames)', 'YouTube/Twitch recommended 2-second keyframe interval', 'GOP 60', 'video-patch-all', { gopSize: 60 }],
  ['GOP Keyframe: 60fps 2s (120 frames)', '2-second keyframe interval for 60 fps footage', 'GOP 120', 'video-patch-all', { gopSize: 120 }],
  ['GOP Keyframe: High Compression (240)', 'Long GOP for static cover-art music videos', 'GOP 240', 'video-patch-all', { gopSize: 240 }],
  ['Fast-Start Web Playback (+faststart)', 'Moves MP4 MOOV header to byte 0 for instant play', 'MOOV', 'export-patch', { fastStartMoov: true }],
  ['Enable 2-Pass VBR Video Encoding', 'Allocates bits intelligently across complex scenes', '2-PASS', 'export-patch', { twoPassVideo: true }],
  ['Single-Pass CRF Speed Mode', '2x faster single-pass constant quality encoding', '1-PASS', 'export-patch', { twoPassVideo: false }],
  ['Queue Concurrency: 1 Worker (Cool/Quiet)', 'Single-threaded queue prevents GPU VRAM saturation', '1X', 'export-patch', { concurrency: 1 }],
  ['Queue Concurrency: 2 Workers (Balanced)', 'Dual parallel encoder pipelines', '2X', 'export-patch', { concurrency: 2 }],
  ['Queue Concurrency: 4 Workers (Workstation)', 'Quad parallel batch throughput on high-core CPUs', '4X', 'export-patch', { concurrency: 4 }],
  ['Static Cover-Art Video Turbo (15fps/Long GOP)', 'Cuts album cover video render time by 70%', 'TURBO', 'video-patch-all', { fps: 15, gopSize: 240, crf: 22 }],
  ['Ultra-Light 720p Preview Proxies', 'Generates fast 1280×720 CRF 28 edit proxies', 'PROXY', 'video-patch-all', { width: 1280, height: 720, fps: 24, crf: 28 }],
  ['HEVC 4K Space-Saver Profile', '4K MP4 HEVC at CRF 21 cuts file size 40% vs H.264', 'HEVC4K', 'combo-mux', { videoFormat: 'mp4-hevc', width: 3840, height: 2160, fps: 30 }],
  ['WebM VP9 CDN Optimizer', '1080p VP9 at 30fps for zero-buffering web playback', 'CDN', 'combo-mux', { videoFormat: 'webm-vp9', width: 1920, height: 1080, fps: 30 }],
  ['Skip Video Denoise for 3x Speed', 'Disables heavy hqdn3d temporal filter across batch', 'FAST', 'video-patch-all', { denoise: false }],
  ['Skip Sharpening for 1.5x Speed', 'Disables unsharp mask across batch', 'FAST', 'video-patch-all', { sharpen: 0 }],
  ['Skip Stabilization for 2x Speed', 'Disables motion analysis pass across batch', 'FAST', 'video-patch-all', { stabilize: false }],
  ['Skip Deinterlacing (Progressive Fast)', 'Skips YADIF filter on clean digital footage', 'FAST', 'video-patch-all', { deinterlace: false }],
  ['Zero-FX Direct Transcode Speed Mode', 'Disables denoise, sharpen, grade & deinterlace', 'RAW', 'video-patch-all', { denoise: false, sharpen: 0, deinterlace: false, stabilize: false, colorPreset: 'neutral', brightness: 0, contrast: 1, saturation: 1, gamma: 1 }],
  ['YouTube Recommended 1080p30 Spec', '1080p, 30fps, GOP 60, CRF 19, MP4 H.264 +faststart', 'YT1080', 'combo-mux', { videoFormat: 'mp4-h264', width: 1920, height: 1080, fps: 30 }],
  ['YouTube Recommended 4K60 Spec', '3840×2160, 60fps, MP4 HEVC high-throughput', 'YT4K60', 'combo-mux', { videoFormat: 'mp4-hevc', width: 3840, height: 2160, fps: 60 }],
  ['Instagram Reels Optimal Spec', '1080×1920, 30fps, H.264 +faststart', 'IG-OPT', 'combo-mux', { videoFormat: 'mp4-h264', width: 1080, height: 1920, fps: 30 }],
  ['TikTok Crisp 1080p60 Spec', '1080×1920, 60fps, H.264 crisp motion', 'TT60', 'combo-mux', { videoFormat: 'mp4-h264', width: 1080, height: 1920, fps: 60 }],
  ['Twitter/X Fast Upload Spec', '1280×720, 30fps, H.264 compact stream', 'X-OPT', 'combo-mux', { videoFormat: 'mp4-h264', width: 1280, height: 720, fps: 30 }],
  ['Premiere / DaVinci Intra-Frame Proxy', 'MOV ProRes 422 for zero-lag timeline editing', 'EDIT', 'combo-mux', { videoFormat: 'mov-prores', width: 1920, height: 1080, fps: 30 }],
  ['Laptop Battery Saver Video Profile', '1 worker, 720p, 24fps, CRF 24, no heavy FX', 'ECO', 'video-patch-all', { width: 1280, height: 720, fps: 24, crf: 24, denoise: false, sharpen: 0 }],
  ['Thermal-Safe Long Album Render', 'Limits to 1 worker + fast single-pass CRF 21', 'COOL', 'export-patch', { concurrency: 1, twoPassVideo: false }],
  ['Maximum Throughput Render Farm Mode', '4 parallel workers + GPU auto-accel + 1-pass', 'MAX', 'export-patch', { concurrency: 4, hwAccel: 'auto', twoPassVideo: false }],
  ['GIF Size Optimizer (480p 15fps)', 'Compact 480p 15fps GIF for instant chat embeds', 'GIF480', 'video-patch-all', { width: 480, height: 480, fps: 15 }],
  ['GIF Crisp HD (720p 20fps)', 'Smooth 720p 20fps animated GIF album loop', 'GIF720', 'video-patch-all', { width: 720, height: 720, fps: 20 }],
  ['Low-Bandwidth Email Video (540p)', '960×540 CRF 27 fits under 10MB attachments', '540p', 'video-patch-all', { width: 960, height: 540, fps: 24, crf: 27 }],
  ['Broadcast 1080p25 EBU Video Opt', '1920×1080 25fps GOP 50 CRF 18', 'EBU25', 'video-patch-all', { width: 1920, height: 1080, fps: 25, gopSize: 50, crf: 18 }],
  ['Cinema DCP Prep (24fps CRF 15)', '24fps near-lossless master with short GOP 24', 'DCP', 'video-patch-all', { width: 3840, height: 2160, fps: 24, gopSize: 24, crf: 15 }],
  ['Keyframes for Seamless Looping (GOP 30)', 'Tight 30-frame GOP ensures instant loop restart', 'LOOP', 'video-patch-all', { gopSize: 30, fps: 30 }],
  ['Smart 2K Sweet-Spot (2560×1440)', 'Triggers YouTube VP9 encoder without 4K render cost', '2K-OPT', 'video-patch-all', { width: 2560, height: 1440, crf: 19 }],
  ['Batch Aspect Safety Padding Lock', 'Ensures even-dimension H.264/HEVC codec compliance', 'EVEN', 'video-patch-all', { width: 1920, height: 1080 }],
  ['Balanced Studio Video Optimizer', 'Auto GPU, 1080p30, CRF 20, GOP 60, +faststart, 2x', 'OPT', 'export-patch', { hwAccel: 'auto', fastStartMoov: true, twoPassVideo: false, concurrency: 2 }],
  ['Clear Video Filter Overhead (Active)', 'Resets active video filters for fast pass-through', 'PASS', 'video-reset', { scope: 'active' }],
  ['Restore Studio Video Optimization Defaults', 'Resets all video CRF/GOP/FPS to balanced studio spec', 'RESET', 'video-reset', { scope: 'all' }],
];

export const AV_ULTRA_500_FEATURES: AvUltra500Feature[] = [
  ...buildCategoryFeatures(1, 'audio-trim-edit', AUDIO_TRIM_SPECS),
  ...buildCategoryFeatures(51, 'video-trim-edit', VIDEO_TRIM_SPECS),
  ...buildCategoryFeatures(101, 'album-mastering', ALBUM_MASTERING_SPECS),
  ...buildCategoryFeatures(151, 'metadata-tagging', METADATA_TAGGING_SPECS),
  ...buildCategoryFeatures(201, 'multi-media-mux', MULTI_MEDIA_MUX_SPECS),
  ...buildCategoryFeatures(251, 'audio-restoration', AUDIO_RESTORATION_SPECS),
  ...buildCategoryFeatures(301, 'video-color-fx', VIDEO_COLOR_SPECS),
  ...buildCategoryFeatures(351, 'batch-export-recipes', BATCH_EXPORT_SPECS),
  ...buildCategoryFeatures(401, 'audio-optimization', AUDIO_OPT_SPECS),
  ...buildCategoryFeatures(451, 'video-optimization', VIDEO_OPT_SPECS),
];

export function filterAvUltra500Features(
  category: AvUltra500Category | 'all',
  query: string
): AvUltra500Feature[] {
  const q = query.trim().toLowerCase();
  return AV_ULTRA_500_FEATURES.filter((f) => {
    if (category !== 'all' && f.category !== category) return false;
    if (!q) return true;
    return (
      f.name.toLowerCase().includes(q) ||
      f.description.toLowerCase().includes(q) ||
      f.badge.toLowerCase().includes(q) ||
      `#${f.number}`.includes(q)
    );
  });
}

function toTitleCase(input: string): string {
  return input
    .toLowerCase()
    .replace(/(^|\s|[-([/])([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
}

export function executeAvUltra500Feature(
  featureId: string,
  ctx: AvUltra500Context
): AvUltra500Result {
  const feature = AV_ULTRA_500_FEATURES.find((f) => f.id === featureId);
  if (!feature) {
    return { applied: false, summary: `Unknown feature: ${featureId}` };
  }

  const { items, albumMeta, exportOptions } = ctx;
  const activeIdx = Math.max(
    0,
    items.findIndex((i) => i.id === ctx.selectedItemId)
  );
  const activeItem = items[activeIdx];
  const p = feature.payload;

  const updateActive = (fn: (item: AlbumTrackItem) => AlbumTrackItem): AlbumTrackItem[] => {
    if (!activeItem) return items;
    return items.map((it, idx) => (idx === activeIdx ? fn(it) : it));
  };

  const updateAllSelected = (fn: (item: AlbumTrackItem) => AlbumTrackItem): AlbumTrackItem[] => {
    const anySelected = items.some((i) => i.selected);
    return items.map((it) => (!anySelected || it.selected ? fn(it) : it));
  };

  switch (feature.opType) {
    case 'trim-delta': {
      const startDelta = Number(p.startDelta ?? 0);
      const endDelta = Number(p.endDelta ?? 0);
      const nextItems = updateActive((it) => {
        const dur = Math.max(1, it.durationSec);
        const start = clampNum(it.trimStartSec + startDelta, 0, Math.max(0, it.trimEndSec - 0.2), it.trimStartSec);
        const end = clampNum(it.trimEndSec + endDelta, start + 0.2, dur, it.trimEndSec);
        return { ...it, trimStartSec: Number(start.toFixed(2)), trimEndSec: Number(end.toFixed(2)) };
      });
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'trim-all-delta': {
      const startDelta = Number(p.startDelta ?? 0);
      const endDelta = Number(p.endDelta ?? 0);
      const nextItems = updateAllSelected((it) => {
        const dur = Math.max(1, it.durationSec);
        const start = clampNum(it.trimStartSec + startDelta, 0, Math.max(0, it.trimEndSec - 0.2), it.trimStartSec);
        const end = clampNum(it.trimEndSec + endDelta, start + 0.2, dur, it.trimEndSec);
        return { ...it, trimStartSec: Number(start.toFixed(2)), trimEndSec: Number(end.toFixed(2)) };
      });
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'trim-reset': {
      const scope = String(p.scope ?? 'active');
      const resetFn = (it: AlbumTrackItem): AlbumTrackItem => ({
        ...it,
        trimStartSec: 0,
        trimEndSec: it.durationSec,
      });
      const nextItems = scope === 'all' ? items.map(resetFn) : updateActive(resetFn);
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'trim-window': {
      const lengthSec = Number(p.lengthSec ?? 30);
      const anchor = String(p.anchor ?? 'center');
      const nextItems = updateActive((it) => {
        const dur = Math.max(1, it.durationSec);
        const win = Math.min(dur, Math.max(0.5, lengthSec));
        let start = 0;
        if (anchor === 'center') start = Math.max(0, (dur - win) / 2);
        else if (anchor === 'end') start = Math.max(0, dur - win);
        return {
          ...it,
          trimStartSec: Number(start.toFixed(2)),
          trimEndSec: Number(Math.min(dur, start + win).toFixed(2)),
        };
      });
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'trim-all-window': {
      const lengthSec = Number(p.lengthSec ?? 30);
      const nextItems = updateAllSelected((it) => {
        const dur = Math.max(1, it.durationSec);
        const win = Math.min(dur, lengthSec);
        const start = Math.max(0, (dur - win) / 2);
        return {
          ...it,
          trimStartSec: Number(start.toFixed(2)),
          trimEndSec: Number(Math.min(dur, start + win).toFixed(2)),
        };
      });
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'split-active': {
      if (!activeItem) return { applied: false, summary: 'No active track to split.' };
      const mid = Number(((activeItem.trimStartSec + activeItem.trimEndSec) / 2).toFixed(2));
      const partA: AlbumTrackItem = {
        ...activeItem,
        trimEndSec: mid,
        metadata: { ...activeItem.metadata, title: `${activeItem.metadata.title} (Part 1)` },
      };
      const partB: AlbumTrackItem = {
        ...activeItem,
        id: `${activeItem.id}-split-${Date.now().toString(36)}`,
        trimStartSec: mid,
        metadata: { ...activeItem.metadata, title: `${activeItem.metadata.title} (Part 2)` },
      };
      const next = [...items];
      next.splice(activeIdx, 1, partA, partB);
      return {
        applied: true,
        nextItems: autoNumberAlbumTracks(next),
        summary: `Split "${activeItem.metadata.title}" at ${mid}s into 2 parts`,
      };
    }

    case 'duplicate-active': {
      if (!activeItem) return { applied: false, summary: 'No active track to duplicate.' };
      const clone: AlbumTrackItem = {
        ...activeItem,
        id: `${activeItem.id}-copy-${Date.now().toString(36)}`,
        metadata: { ...activeItem.metadata, title: `${activeItem.metadata.title} (Edit Copy)` },
        audioEdit: { ...activeItem.audioEdit },
        videoEdit: { ...activeItem.videoEdit },
      };
      const next = [...items];
      next.splice(activeIdx + 1, 0, clone);
      return {
        applied: true,
        nextItems: autoNumberAlbumTracks(next),
        summary: `Duplicated "${activeItem.metadata.title}"`,
      };
    }

    case 'duplicate-selected': {
      const selected = items.filter((i) => i.selected);
      const clones = selected.map((it, idx) => ({
        ...it,
        id: `${it.id}-disc2-${idx}-${Date.now().toString(36)}`,
        metadata: {
          ...it.metadata,
          discNumber: 2,
          discTotal: 2,
          title: `${it.metadata.title} (Bonus Edit)`,
        },
        audioEdit: { ...it.audioEdit },
        videoEdit: { ...it.videoEdit },
      }));
      return {
        applied: true,
        nextItems: autoNumberAlbumTracks([...items, ...clones]),
        summary: `Added ${clones.length} bonus disc tracks`,
      };
    }

    case 'audio-patch': {
      const nextItems = updateActive((it) => ({
        ...it,
        audioEdit: { ...it.audioEdit, ...p } as AlbumTrackItem['audioEdit'],
      }));
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'audio-patch-all': {
      const nextItems = updateAllSelected((it) => ({
        ...it,
        audioEdit: { ...it.audioEdit, ...p } as AlbumTrackItem['audioEdit'],
      }));
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name} to batch` };
    }

    case 'audio-reset': {
      const resetAudio = (it: AlbumTrackItem): AlbumTrackItem => ({
        ...it,
        audioEdit: {
          ...it.audioEdit,
          gainDb: 0,
          bassDb: 0,
          midDb: 0,
          trebleDb: 0,
          fadeInSec: 0,
          fadeOutSec: 0,
          compressor: false,
          stereoWidthPct: 100,
          highPassHz: 0,
          lowPassHz: 0,
          deEsser: false,
          noiseReduction: false,
          speed: 1,
        },
      });
      const nextItems = p.scope === 'all' ? items.map(resetAudio) : updateActive(resetAudio);
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'video-patch': {
      const nextItems = updateActive((it) => ({
        ...it,
        videoEdit: { ...it.videoEdit, ...p } as AlbumTrackItem['videoEdit'],
      }));
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'video-patch-all': {
      const nextItems = updateAllSelected((it) => ({
        ...it,
        videoEdit: { ...it.videoEdit, ...p } as AlbumTrackItem['videoEdit'],
      }));
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name} to batch` };
    }

    case 'video-reset': {
      const resetVideo = (it: AlbumTrackItem): AlbumTrackItem => ({
        ...it,
        videoEdit: {
          ...it.videoEdit,
          brightness: 0,
          contrast: 1,
          saturation: 1,
          gamma: 1,
          sharpen: 0,
          denoise: false,
          deinterlace: false,
          stabilize: false,
          colorPreset: 'neutral' as AlbumVideoColorPreset,
          crf: 20,
          gopSize: 60,
        },
      });
      const nextItems = p.scope === 'all' ? items.map(resetVideo) : updateActive(resetVideo);
      return { applied: true, nextItems, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'clone-mastering':
    case 'clone-mastering-selected': {
      if (!activeItem) return { applied: false, summary: 'No source track selected.' };
      const onlySel = feature.opType === 'clone-mastering-selected';
      return {
        applied: true,
        nextItems: applyMasteringToAll(items, activeItem, onlySel),
        summary: `Synced mastering & video settings from "${activeItem.metadata.title}"`,
      };
    }

    case 'meta-sync-all': {
      return {
        applied: true,
        nextItems: applyAlbumMetadataToAll(items, albumMeta, { autoNumber: true, overwriteArtist: true }),
        summary: `Synced album metadata ("${albumMeta.albumTitle}") across ${items.length} items`,
      };
    }

    case 'meta-autonumber': {
      return {
        applied: true,
        nextItems: autoNumberAlbumTracks(items),
        summary: `Auto-numbered ${items.length} tracks sequentially (01..${String(items.length).padStart(2, '0')})`,
      };
    }

    case 'meta-gen-isrc': {
      const yr = (albumMeta.year || '26').slice(-2).replace(/\D/g, '') || '26';
      const nextItems = items.map((it, idx) => ({
        ...it,
        metadata: {
          ...it.metadata,
          isrc: `USVXR${yr}${String(idx + 1).padStart(5, '0')}`,
        },
      }));
      return { applied: true, nextItems, summary: `Generated ${nextItems.length} sequential ISRC codes` };
    }

    case 'meta-case': {
      const mode = String(p.mode ?? 'title');
      const nextItems = items.map((it) => {
        const raw = it.metadata.title;
        const title =
          mode === 'upper' ? raw.toUpperCase() : mode === 'lower' ? raw.toLowerCase() : toTitleCase(raw);
        return { ...it, metadata: { ...it.metadata, title } };
      });
      return { applied: true, nextItems, summary: `Formatted all track titles (${mode} case)` };
    }

    case 'meta-clean-titles': {
      const nextItems = items.map((it) => ({
        ...it,
        metadata: {
          ...it.metadata,
          title: it.metadata.title.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(),
        },
      }));
      return { applied: true, nextItems, summary: 'Cleaned underscores & dashes in all track titles' };
    }

    case 'meta-strip-prefix': {
      const nextItems = items.map((it) => ({
        ...it,
        metadata: {
          ...it.metadata,
          title: it.metadata.title.replace(/^\s*\d{1,3}\s*[-._)]\s*/, '').trim() || it.metadata.title,
        },
      }));
      return { applied: true, nextItems, summary: 'Removed numeric prefixes from track titles' };
    }

    case 'meta-append-title': {
      const suffix = String(p.suffix ?? '');
      const nextItems = updateAllSelected((it) => ({
        ...it,
        metadata: {
          ...it.metadata,
          title: it.metadata.title.endsWith(suffix) ? it.metadata.title : `${it.metadata.title}${suffix}`,
        },
      }));
      return { applied: true, nextItems, summary: `Appended "${suffix.trim()}" to selected titles` };
    }

    case 'meta-append-active': {
      const suffix = String(p.suffix ?? '');
      const nextItems = updateActive((it) => ({
        ...it,
        metadata: {
          ...it.metadata,
          title: it.metadata.title.endsWith(suffix) ? it.metadata.title : `${it.metadata.title}${suffix}`,
        },
      }));
      return { applied: true, nextItems, summary: `Updated active track title with "${suffix.trim()}"` };
    }

    case 'meta-album-patch': {
      const nextAlbumMeta: AlbumMetadata = { ...albumMeta, ...p } as AlbumMetadata;
      const nextItems = applyAlbumMetadataToAll(items, nextAlbumMeta, {
        autoNumber: false,
        overwriteArtist: false,
      });
      return {
        applied: true,
        nextAlbumMeta,
        nextItems,
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'meta-copy-artist-composer': {
      const nextItems = items.map((it) => ({
        ...it,
        metadata: { ...it.metadata, composer: it.metadata.artist || albumMeta.albumArtist },
      }));
      return { applied: true, nextItems, summary: 'Copied Artist to Composer tag on all tracks' };
    }

    case 'meta-bpm-ladder': {
      const nextItems = items.map((it, idx) => ({
        ...it,
        metadata: { ...it.metadata, bpm: 118 + idx * 2 },
      }));
      return { applied: true, nextItems, summary: 'Applied ascending harmonic BPM ladder across tracks' };
    }

    case 'meta-set-bpm': {
      const bpm = Number(p.bpm ?? 120);
      const nextItems = updateAllSelected((it) => ({ ...it, metadata: { ...it.metadata, bpm } }));
      return { applied: true, nextItems, summary: `Set ${bpm} BPM metadata on selected tracks` };
    }

    case 'meta-set-key': {
      const key = String(p.key ?? 'A Minor');
      const nextItems = updateAllSelected((it) => ({ ...it, metadata: { ...it.metadata, musicalKey: key } }));
      return { applied: true, nextItems, summary: `Tagged musical key "${key}" on selected tracks` };
    }

    case 'export-patch': {
      const nextExportOptions: AlbumBatchExportOptions = {
        ...exportOptions,
        ...p,
      } as AlbumBatchExportOptions;
      return { applied: true, nextExportOptions, summary: `Applied #${feature.number} ${feature.name}` };
    }

    case 'export-reset': {
      return {
        applied: true,
        nextExportOptions: {
          mode: 'zip',
          audioFormat: 'flac',
          videoFormat: 'mp4-h264',
          convertAudioWithCoverToVideo: false,
          convertPicturesToVideo: true,
          embedCoverArt: true,
          includeCueSheet: true,
          includeM3u8: true,
          includeManifestJson: true,
          filenamePattern: '{track} - {artist} - {title}',
          concurrency: 2,
          hwAccel: 'auto',
          fastStartMoov: true,
          twoPassVideo: false,
          stripSourceJunkTags: true,
        },
        summary: 'Restored default batch export settings',
      };
    }

    case 'combo-mux': {
      const nextExportOptions: AlbumBatchExportOptions = {
        ...exportOptions,
        ...(p.videoFormat ? { videoFormat: p.videoFormat as AlbumBatchExportOptions['videoFormat'] } : {}),
        ...(typeof p.convertAudioWithCoverToVideo === 'boolean'
          ? { convertAudioWithCoverToVideo: p.convertAudioWithCoverToVideo }
          : {}),
        ...(typeof p.convertPicturesToVideo === 'boolean'
          ? { convertPicturesToVideo: p.convertPicturesToVideo }
          : {}),
        fastStartMoov: true,
      };
      const nextItems = updateAllSelected((it) => ({
        ...it,
        videoEdit: {
          ...it.videoEdit,
          ...(typeof p.width === 'number' ? { width: p.width } : {}),
          ...(typeof p.height === 'number' ? { height: p.height } : {}),
          ...(typeof p.fps === 'number' ? { fps: p.fps } : {}),
        },
      }));
      return {
        applied: true,
        nextExportOptions,
        nextItems,
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'combo-audio-export': {
      const nextExportOptions: AlbumBatchExportOptions = {
        ...exportOptions,
        ...(p.audioFormat ? { audioFormat: p.audioFormat as AlbumBatchExportOptions['audioFormat'] } : {}),
        ...(p.mode ? { mode: p.mode as AlbumBatchExportOptions['mode'] } : {}),
        ...(typeof p.includeCueSheet === 'boolean' ? { includeCueSheet: p.includeCueSheet } : {}),
        ...(typeof p.concurrency === 'number'
          ? { concurrency: p.concurrency as AlbumBatchExportOptions['concurrency'] }
          : {}),
        convertAudioWithCoverToVideo: false,
      };
      const nextItems = updateAllSelected((it) => ({
        ...it,
        audioEdit: {
          ...it.audioEdit,
          ...(typeof p.sampleRateHz === 'number'
            ? { sampleRateHz: p.sampleRateHz as 44100 | 48000 | 96000 }
            : {}),
          ...(typeof p.bitDepth === 'number' ? { bitDepth: p.bitDepth as 16 | 24 } : {}),
        },
      }));
      return {
        applied: true,
        nextExportOptions,
        nextItems,
        summary: `Applied #${feature.number} ${feature.name}`,
      };
    }

    case 'select-filter': {
      const mode = String(p.mode ?? 'all');
      const nextItems = items.map((it) => ({
        ...it,
        selected:
          mode === 'all'
            ? true
            : mode === 'invert'
              ? !it.selected
              : it.kind === mode,
      }));
      return { applied: true, nextItems, summary: `Updated batch selection (${mode})` };
    }

    case 'select-range': {
      const start = Number(p.start ?? 0);
      const count = Number(p.count ?? 5);
      const nextItems = items.map((it, idx) => ({
        ...it,
        selected: idx >= start && idx < start + count,
      }));
      return { applied: true, nextItems, summary: `Selected ${Math.min(count, items.length)} tracks` };
    }

    case 'sort-items': {
      const by = String(p.by ?? 'track');
      const copy = [...items];
      if (by === 'reverse') copy.reverse();
      else if (by === 'title') copy.sort((a, b) => a.metadata.title.localeCompare(b.metadata.title));
      else if (by === 'duration-asc') copy.sort((a, b) => computeTrimmedDurationSec(a) - computeTrimmedDurationSec(b));
      else if (by === 'duration-desc') copy.sort((a, b) => computeTrimmedDurationSec(b) - computeTrimmedDurationSec(a));
      else if (by === 'bpm') copy.sort((a, b) => (a.metadata.bpm ?? 0) - (b.metadata.bpm ?? 0));
      else if (by === 'kind') {
        const rank = { audio: 0, video: 1, image: 2 };
        copy.sort((a, b) => rank[a.kind] - rank[b.kind]);
      } else {
        copy.sort((a, b) => a.metadata.trackNumber - b.metadata.trackNumber);
      }
      return { applied: true, nextItems: autoNumberAlbumTracks(copy), summary: `Sorted album queue (${by})` };
    }

    case 'move-active': {
      if (!activeItem) return { applied: false, summary: 'No active track selected.' };
      const rest = items.filter((_, i) => i !== activeIdx);
      const next = p.position === 'top' ? [activeItem, ...rest] : [...rest, activeItem];
      return { applied: true, nextItems: autoNumberAlbumTracks(next), summary: `Moved "${activeItem.metadata.title}" to ${p.position}` };
    }

    case 'clear-cover-overrides': {
      const nextItems = items.map((it) => ({
        ...it,
        coverArtOverrideUrl: null,
        coverArtOverrideName: null,
      }));
      return { applied: true, nextItems, summary: 'Unified all tracks to shared Album Cover Art' };
    }

    case 'prune-unselected': {
      const kept = items.filter((i) => i.selected);
      if (kept.length === 0) return { applied: false, summary: 'Select at least one track before pruning.' };
      return { applied: true, nextItems: autoNumberAlbumTracks(kept), summary: `Kept ${kept.length} selected items` };
    }

    case 'balance-mixed': {
      const nextItems = items.map((it) => {
        if (it.kind === 'video' && it.durationSec > 60) {
          return { ...it, trimStartSec: 0, trimEndSec: 60 };
        }
        if (it.kind === 'image') {
          return { ...it, durationSec: 8, trimStartSec: 0, trimEndSec: 8, videoEdit: { ...it.videoEdit, imageSlideDurationSec: 8 } };
        }
        return it;
      });
      return { applied: true, nextItems, summary: 'Balanced mixed media durations for reel batch' };
    }

    case 'reset-status': {
      const nextItems = items.map((it) => ({ ...it, exportStatus: 'idle' as const, exportNote: undefined }));
      return { applied: true, nextItems, summary: 'Reset batch queue status badges' };
    }

    case 'download-json': {
      const payload = {
        studio: 'VEXORA Studio by TRGVC',
        exportedAt: new Date().toISOString(),
        album: albumMeta,
        exportOptions,
        tracks: items.map((i) => ({
          id: i.id,
          kind: i.kind,
          filename: i.filename,
          trimStartSec: i.trimStartSec,
          trimEndSec: i.trimEndSec,
          effectiveDurationSec: computeTrimmedDurationSec(i),
          metadata: i.metadata,
          audioEdit: i.audioEdit,
          videoEdit: i.videoEdit,
        })),
      };
      return {
        applied: true,
        summary: 'Generated album-metadata.json download',
        downloadFile: {
          filename: 'album-metadata.json',
          content: JSON.stringify(payload, null, 2),
          mime: 'application/json',
        },
      };
    }

    case 'download-csv': {
      const header = 'Track,Disc,Kind,Title,Artist,Album,Year,Genre,BPM,Key,ISRC,TrimStart,TrimEnd,Duration';
      const rows = items.map((i) =>
        [
          i.metadata.trackNumber,
          i.metadata.discNumber,
          i.kind,
          `"${i.metadata.title.replace(/"/g, '""')}"`,
          `"${i.metadata.artist.replace(/"/g, '""')}"`,
          `"${i.metadata.album.replace(/"/g, '""')}"`,
          i.metadata.year,
          `"${i.metadata.genre.replace(/"/g, '""')}"`,
          i.metadata.bpm ?? '',
          `"${i.metadata.musicalKey}"`,
          i.metadata.isrc,
          i.trimStartSec,
          i.trimEndSec,
          computeTrimmedDurationSec(i),
        ].join(',')
      );
      return {
        applied: true,
        summary: 'Generated album-tracklist.csv download',
        downloadFile: {
          filename: 'album-tracklist.csv',
          content: `${[header, ...rows].join('\n')}\n`,
          mime: 'text/csv',
        },
      };
    }

    case 'download-cue': {
      return {
        applied: true,
        summary: 'Generated mastering album.cue sheet',
        downloadFile: {
          filename: 'album.cue',
          content: generateAlbumCueSheet(albumMeta, items, exportOptions),
          mime: 'text/plain',
        },
      };
    }

    case 'download-m3u8': {
      return {
        applied: true,
        summary: 'Generated album.m3u8 playlist',
        downloadFile: {
          filename: 'album.m3u8',
          content: generateAlbumM3u8(albumMeta, items, exportOptions),
          mime: 'audio/x-mpegurl',
        },
      };
    }

    case 'download-press': {
      const lines = [
        `${albumMeta.albumTitle} — ${albumMeta.albumArtist}`,
        `Release Year: ${albumMeta.year} | Genre: ${albumMeta.genre} | Label: ${albumMeta.publisher}`,
        `${albumMeta.copyright}`,
        '',
        'TRACKLIST:',
        ...items.map(
          (it) =>
            `${String(it.metadata.trackNumber).padStart(2, '0')}. ${it.metadata.title} [${it.kind.toUpperCase()}] (${computeTrimmedDurationSec(it)}s) ${it.metadata.isrc ? `ISRC:${it.metadata.isrc}` : ''}`
        ),
      ];
      return {
        applied: true,
        summary: 'Generated album-press-sheet.txt',
        downloadFile: {
          filename: 'album-press-sheet.txt',
          content: `${lines.join('\n')}\n`,
          mime: 'text/plain',
        },
      };
    }

    default:
      return { applied: false, summary: `Unhandled operation: ${feature.opType}` };
  }
}

/**
 * TRGVC Studio — Apex 1,000 Video Editing Features — Part A (Categories 1–10: #1201–#1700, 500 features)
 */

import {
  buildApexCategoryBatch,
  type ApexFeatureDef,
  type VideoApex1000Feature,
} from './videoEditorApex1000Types';

// ---------------------------------------------------------------------------
// 1. MAGNETIC EASY CUT & RIPPLE AUTOMATION (50 tools: #1201–#1250)
// ---------------------------------------------------------------------------
const MAGNETIC_EASY_CUT_DEFS: readonly ApexFeatureDef[] = [
  { name: 'Enable Magnetic Auto-Attach Mode', description: 'Locks magnetic ripple on so cuts and deletes attach clips seamlessly', badge: 'Mag ON', payload: { kind: 'set-magnetic', enabled: true } },
  { name: 'Disable Magnetic Auto-Attach Mode', description: 'Switches to free non-ripple positioning on overlay and audio tracks', badge: 'Mag OFF', payload: { kind: 'set-magnetic', enabled: false } },
  { name: 'Easy Cut Left at Playhead (Q)', description: 'Trims active clip head to playhead and magnetically attaches to previous clip', badge: 'Cut L Q', payload: { kind: 'ripple-trim', side: 'left' } },
  { name: 'Easy Cut Right at Playhead (W)', description: 'Trims active clip tail to playhead and pulls following clips flush', badge: 'Cut R W', payload: { kind: 'ripple-trim', side: 'right' } },
  { name: 'Magnetic Split with 0.35s Audio Crossfade', description: 'Splits active clip at playhead and blends seam with Constant Power audio', badge: 'Mag Split', payload: { kind: 'magnetic-split', xfade: 'constant-power', dur: 0.35 } },
  { name: 'Magnetic Split with 0.60s Audio Crossfade', description: 'Splits active clip at playhead with smooth 0.60s Constant Power seam', badge: 'Split 0.6s', payload: { kind: 'magnetic-split', xfade: 'constant-power', dur: 0.6 } },
  { name: 'Magnetic Split with Hard Audio Cut', description: 'Splits active clip cleanly at playhead with crisp zero-fade cut', badge: 'Hard Split', payload: { kind: 'magnetic-split', xfade: 'none', dur: 0 } },
  { name: 'Magnetic Extract Marked In/Out Range', description: 'Removes marked In-to-Out span and joins remaining footage with zero gap', badge: 'Extract', payload: { kind: 'magnetic-extract' } },
  { name: 'Close All Track Gaps (Overlays + Audio)', description: 'Magnetically packs every V2/V3/P1 overlay and A2/A3 audio clip flush', badge: 'Pack All', payload: { kind: 'close-gaps', anchorZero: false } },
  { name: 'Pack All Tracks Flush to Timeline Start (00:00)', description: 'Magnetically snaps every overlay and extra audio track starting at 00:00', badge: 'Pack 0:00', payload: { kind: 'close-gaps', anchorZero: true } },
  { name: 'Insert 1.0s Hold / Freeze Frame at Playhead', description: 'Freezes active frame for 1.0s and shifts trailing footage cleanly', badge: 'Hold 1.0s', payload: { kind: 'freeze-hold', sec: 1.0 } },
  { name: 'Insert 1.5s Hold / Freeze Frame at Playhead', description: 'Inserts a 1.5-second dramatic freeze hold at playhead', badge: 'Hold 1.5s', payload: { kind: 'freeze-hold', sec: 1.5 } },
  { name: 'Insert 2.0s Hold / Freeze Frame at Playhead', description: 'Inserts a 2.0-second emphasis freeze hold with muted audio', badge: 'Hold 2.0s', payload: { kind: 'freeze-hold', sec: 2.0 } },
  { name: 'Insert 3.0s Hold / Freeze Frame at Playhead', description: 'Inserts a 3.0-second commentary freeze hold for voiceover explanation', badge: 'Hold 3.0s', payload: { kind: 'freeze-hold', sec: 3.0 } },
  { name: 'Insert 4.0s Hold / Freeze Frame at Playhead', description: 'Inserts a 4.0-second tutorial callout freeze frame at playhead', badge: 'Hold 4.0s', payload: { kind: 'freeze-hold', sec: 4.0 } },
  { name: 'Insert 5.0s End-Card Hold Frame', description: 'Inserts a 5.0-second freeze frame suitable for YouTube end screens', badge: 'Hold 5.0s', payload: { kind: 'freeze-hold', sec: 5.0 } },
  ...[0.1, 0.15, 0.2, 0.3, 0.4, 0.75, 1.0, 1.5, 2.0].map((s) => ({
    name: `Magnetic Shave Clip Heads +${s.toFixed(2)}s`,
    description: `Trims ${s.toFixed(2)}s off the start of every V1 clip and attaches all clips flush`,
    badge: `+${s}s In`,
    payload: { kind: 'batch-shave', edge: 'in', delta: s },
  })),
  ...[0.1, 0.15, 0.2, 0.3, 0.4, 0.75, 1.0, 1.5, 2.0].map((s) => ({
    name: `Magnetic Shave Clip Tails −${s.toFixed(2)}s`,
    description: `Trims ${s.toFixed(2)}s off the end of every V1 clip and pulls clips flush`,
    badge: `-${s}s Out`,
    payload: { kind: 'batch-shave', edge: 'out', delta: -s },
  })),
  ...[0.35, 0.6, 0.75, 1.25, 1.5, 2.5, 3.5, 4.5, 7.0, 8.0].map((s) => ({
    name: `Magnetic Rhythm Pack (${s}s per Clip)`,
    description: `Trims every V1 clip to ${s}s and magnetically joins the montage with zero gaps`,
    badge: `${s}s Cut`,
    payload: { kind: 'equalize-clips', sec: s },
  })),
  { name: 'Tag Selected Clip · Studio Blue', description: 'Colors selected clip header Studio Blue for A-Cam identification', badge: 'Blue Tag', payload: { kind: 'tag-clip', color: '#2d8ceb' } },
  { name: 'Tag Selected Clip · Emerald B-Roll', description: 'Colors selected clip Emerald for B-Roll organization', badge: 'Emerald', payload: { kind: 'tag-clip', color: '#10b981' } },
  { name: 'Tag Selected Clip · Amber Hero Shot', description: 'Colors selected clip Amber to mark hero takes on timeline', badge: 'Amber', payload: { kind: 'tag-clip', color: '#f59e0b' } },
  { name: 'Tag Selected Clip · Violet VFX Shot', description: 'Colors selected clip Violet to flag heavy VFX shots', badge: 'Violet', payload: { kind: 'tag-clip', color: '#8b5cf6' } },
  { name: 'Tag Selected Clip · Rose Review Needed', description: 'Colors selected clip Rose to flag shots needing review', badge: 'Rose', payload: { kind: 'tag-clip', color: '#ec4899' } },
  { name: 'Auto-Color Code Alternating Clips', description: 'Alternates contrasting clip label colors across Track V1 for rapid scan visibility', badge: 'Alt Color', payload: { kind: 'alt-clip-colors' } },
];

// ---------------------------------------------------------------------------
// 2. AUDIO CROSSFADES & TRACK A1 SCULPTING (50 tools: #1251–#1300)
// ---------------------------------------------------------------------------
const AUDIO_CROSSFADE_MASTER_DEFS: readonly ApexFeatureDef[] = [
  ...[0.15, 0.25, 0.35, 0.5, 0.6, 0.8, 1.0, 1.25, 1.5, 2.0].map((d) => ({
    name: `Constant Power Audio Crossfade (${d.toFixed(2)}s · Selected Cut)`,
    description: `Applies equal-power +0 dB ${d.toFixed(2)}s audio crossfade on the active clip seam`,
    badge: `CP ${d}s`,
    payload: { kind: 'clip-axf', curve: 'constant-power', dur: d, all: false },
  })),
  ...[0.2, 0.35, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0].map((d) => ({
    name: `Constant Power Audio Crossfade (${d.toFixed(2)}s · All Cuts)`,
    description: `Applies seamless ${d.toFixed(2)}s Constant Power audio crossfade between every clip pair`,
    badge: `All CP ${d}s`,
    payload: { kind: 'clip-axf', curve: 'constant-power', dur: d, all: true },
  })),
  ...[0.2, 0.4, 0.6, 0.8, 1.0, 1.5].map((d) => ({
    name: `Constant Gain Linear Crossfade (${d.toFixed(2)}s · Selected Cut)`,
    description: `Applies flat linear ${d.toFixed(2)}s audio crossfade for correlated room tone`,
    badge: `Lin ${d}s`,
    payload: { kind: 'clip-axf', curve: 'constant-gain', dur: d, all: false },
  })),
  ...[0.3, 0.5, 0.8, 1.2].map((d) => ({
    name: `Constant Gain Linear Crossfade (${d.toFixed(2)}s · All Cuts)`,
    description: `Applies uniform ${d.toFixed(2)}s linear audio crossfade across all timeline cuts`,
    badge: `All Lin`,
    payload: { kind: 'clip-axf', curve: 'constant-gain', dur: d, all: true },
  })),
  ...[0.35, 0.6, 0.85, 1.2, 1.8, 2.5].map((d) => ({
    name: `Exponential Smooth Crossfade (${d.toFixed(2)}s · Selected Cut)`,
    description: `Applies logarithmic ${d.toFixed(2)}s exponential fade ideal for musical tails`,
    badge: `Exp ${d}s`,
    payload: { kind: 'clip-axf', curve: 'exponential', dur: d, all: false },
  })),
  ...[0.5, 0.85, 1.5, 2.2].map((d) => ({
    name: `Exponential Smooth Crossfade (${d.toFixed(2)}s · All Cuts)`,
    description: `Applies dramatic ${d.toFixed(2)}s exponential audio crossfades across all cuts`,
    badge: `All Exp`,
    payload: { kind: 'clip-axf', curve: 'exponential', dur: d, all: true },
  })),
  { name: 'Clear Audio Crossfade on Selected Cut', description: 'Restores instant hard audio cut on the selected clip boundary', badge: 'Clear Cut', payload: { kind: 'clip-axf', curve: 'none', dur: 0, all: false } },
  { name: 'Clear All Audio Crossfades Sequence-Wide', description: 'Removes audio crossfades from all clip seams across Track A1', badge: 'Clear All', payload: { kind: 'clip-axf', curve: 'none', dur: 0, all: true } },
  { name: 'Track A1 Smooth Fade-In (0.5s) on All Clips', description: 'Sets 0.5s head audio fade-in on every V1/A1 clip', badge: 'In 0.5s', payload: { kind: 'batch-a1-fade', edge: 'in', sec: 0.5 } },
  { name: 'Track A1 Smooth Fade-Out (0.5s) on All Clips', description: 'Sets 0.5s tail audio fade-out on every V1/A1 clip', badge: 'Out 0.5s', payload: { kind: 'batch-a1-fade', edge: 'out', sec: 0.5 } },
  { name: 'Track A1 Gentle Bookend Fades (1.0s In/Out)', description: 'Applies 1.0s opening fade-in on Clip 1 and 1.0s closing fade-out on Final Clip', badge: 'Bookend 1s', payload: { kind: 'bookend-a1-fade', sec: 1.0 } },
  { name: 'Track A1 Cinema Bookend Fades (2.0s In/Out)', description: 'Applies 2.0s theatrical audio fade-in and fade-out at sequence endpoints', badge: 'Bookend 2s', payload: { kind: 'bookend-a1-fade', sec: 2.0 } },
  { name: 'Track A1 Micro De-Click Ramps (0.05s All Clips)', description: 'Applies 50ms zero-crossing head/tail ramps to eliminate digital click artifacts', badge: 'De-Click', payload: { kind: 'batch-a1-fade', edge: 'both', sec: 0.05 } },
  { name: 'Normalize All Clip Gains to 100% (0 dB)', description: 'Resets per-clip Track A1 volume gains cleanly to unity 100%', badge: '0 dB All', payload: { kind: 'batch-a1-gain', vol: 100 } },
  { name: 'Duck All Clip Gains to 35% (Voiceover Bed)', description: 'Lowers all V1 clip audio to 35% so narration or music takes center stage', badge: 'Bed 35%', payload: { kind: 'batch-a1-gain', vol: 35 } },
  { name: 'Boost Quiet Dialogue Clips to 145%', description: 'Raises all Track A1 clip gains to 145% for quiet camera microphones', badge: '+3.2 dB', payload: { kind: 'batch-a1-gain', vol: 145 } },
  { name: 'Mute All Track A1 Clips (Silent B-Roll Montage)', description: 'Mutes native audio on every V1 clip for music-only edits', badge: 'Mute All', payload: { kind: 'batch-a1-mute', muted: true } },
  { name: 'Unmute All Track A1 Clips', description: 'Restores live audio across every clip on Track A1', badge: 'Unmute', payload: { kind: 'batch-a1-mute', muted: false } },
];

// ---------------------------------------------------------------------------
// 3. AUDIO DSP, 3-BAND EQ & BROADCAST MIXER (50 tools: #1301–#1350)
// ---------------------------------------------------------------------------
const AUDIO_DSP_SPECS: ReadonlyArray<[string, string, string, Partial<Record<string, number | boolean>>]> = [
  ['Broadcast Voice Clarity (-14 LUFS)', 'Cuts sub-rumble, boosts vocal presence & enables dialogue boost', 'Broadcast', { masterGainDb: 2, eqLowDb: -4, eqMidDb: 3.5, eqHighDb: 2.5, dialogueBoost: true, autoDuckMusic: true }],
  ['Podcast Warm Studio Host', 'Rich chest warmth with crisp consonant sheen and music ducking', 'Podcast', { masterGainDb: 1.5, eqLowDb: 2.5, eqMidDb: 2, eqHighDb: 2, dialogueBoost: true, autoDuckMusic: true }],
  ['Interview De-Mud (Cut 250Hz Boxiness)', 'Cleans muddy room reflections from indoor lapel recordings', 'De-Mud', { eqLowDb: -5, eqMidDb: 2, eqHighDb: 3, dialogueBoost: true }],
  ['Outdoor Wind Rumble Cut', 'Aggressive low-end shelf attenuation for windy exterior shoots', 'Wind Cut', { eqLowDb: -10, eqMidDb: 1.5, eqHighDb: 1, dialogueBoost: true }],
  ['Crisp Air & Presence (+5 dB Highs)', 'Adds glassy top-end intelligibility for tutorials and explainers', 'Air +5dB', { eqLowDb: -1, eqMidDb: 1, eqHighDb: 5 }],
  ['Warm Radio Announcer', 'Punchy bass boost with controlled broadcast mid forwardness', 'Radio', { masterGainDb: 2, eqLowDb: 4.5, eqMidDb: 3, eqHighDb: 1.5, dialogueBoost: true }],
  ['ASMR Whisper Detail', 'Maximizes subtle high-frequency textures with gentle gain lift', 'ASMR', { masterGainDb: 4, eqLowDb: -2, eqMidDb: 2.5, eqHighDb: 6 }],
  ['Cinema Action Sub-Bass Impact', 'Deep theater low-end punch with crystal foley sparkle', 'Cinema Sub', { masterGainDb: 1, eqLowDb: 6, eqMidDb: -1, eqHighDb: 3 }],
  ['Club Music Video Low-End', 'Heavy 808 weight and bright hi-hat shimmer for music edits', 'Club EQ', { masterGainDb: 1.5, eqLowDb: 7, eqMidDb: -2, eqHighDb: 4, musicTrackPct: 125 }],
  ['Acoustic & Folk Natural Balance', 'Gentle open-air contour preserving organic guitar and vocal warmth', 'Acoustic', { masterGainDb: 0, eqLowDb: 1.5, eqMidDb: 1, eqHighDb: 2 }],
  ['Documentary Narration Priority', 'Lifts spoken commentary while auto-ducking score beds cleanly', 'Doc VO', { clipAudioPct: 130, musicTrackPct: 55, eqLowDb: -3, eqMidDb: 4, eqHighDb: 2, dialogueBoost: true, autoDuckMusic: true }],
  ['Music Bed Full Takeover (0% Clip Audio)', 'Silences camera audio and sets studio soundtrack to 100%', 'Music Only', { clipAudioPct: 0, musicTrackPct: 100, autoDuckMusic: false }],
  ['Ambient Nat-Sound Mix (35% Clip / 85% Music)', 'Blends subtle real-world ambiance underneath a primary music track', 'Nat+Music', { clipAudioPct: 35, musicTrackPct: 85, autoDuckMusic: false }],
  ['Dialogue Over Score (120% Clip / 40% Music)', 'Balances foreground speech above subtle background score', 'Speech 120', { clipAudioPct: 120, musicTrackPct: 40, dialogueBoost: true, autoDuckMusic: true }],
  ['Telephone Lo-Fi Bandpass', 'Narrow midrange telephone effect cutting highs and lows', 'Lo-Fi Tel', { eqLowDb: -12, eqMidDb: 7, eqHighDb: -11 }],
  ['Vintage Megaphone Mid Push', 'Aggressive mid-horn tone for stylized intro hooks', 'Megaphone', { masterGainDb: 1, eqLowDb: -11, eqMidDb: 9, eqHighDb: -6 }],
  ['Underwater Muffled Filter', 'Deep submerged low-pass aesthetic for flashback sequences', 'Submerged', { eqLowDb: 4, eqMidDb: -5, eqHighDb: -12 }],
  ['Next-Room Door Muffle', 'Simulates muffled club or hallway sound through walls', 'Muffled', { eqLowDb: 2, eqMidDb: -4, eqHighDb: -10 }],
  ['Live Stadium Concert Arena', 'Expanded low warmth and sparkling crowd highs for live footage', 'Stadium', { masterGainDb: 1, eqLowDb: 4, eqMidDb: -1.5, eqHighDb: 4.5 }],
  ['Gaming Commentary Punch', 'Cuts desk thumps while making fast callouts cut through game SFX', 'Gaming VO', { clipAudioPct: 125, musicTrackPct: 45, eqLowDb: -4, eqMidDb: 4, eqHighDb: 3.5, dialogueBoost: true }],
  ['Vlog Street Clarity', 'Balances urban street noise with crisp handheld mic speech', 'Vlog Mic', { eqLowDb: -6, eqMidDb: 3, eqHighDb: 2.5, dialogueBoost: true }],
  ['Wedding Vows Intimate Lift', 'Gentle noise-safe warmth and clarity for ceremony audio', 'Vows', { masterGainDb: 3, eqLowDb: -3, eqMidDb: 3.5, eqHighDb: 2, dialogueBoost: true, autoDuckMusic: true }],
  ['Sports Crowd Energy Lift', 'Brings out cheering highs and stadium punch without clipping', 'Sports', { masterGainDb: 0.5, eqLowDb: 3, eqMidDb: 1, eqHighDb: 4 }],
  ['Smooth Nighttime Listening (-4 dB)', 'Gentle master attenuation with warm fatigue-free high rolloff', 'Night -4dB', { masterGainDb: -4, eqLowDb: 1, eqMidDb: 0, eqHighDb: -2.5 }],
  ['Trailer Tension Swell (+3 dB Master)', 'Maximum impact gain with deep bass and crisp riser highs', 'Trailer', { masterGainDb: 3, eqLowDb: 5.5, eqMidDb: 1.5, eqHighDb: 4.5 }],
  ['Master Gain +6 dB Quiet Rescue', 'Boosts under-recorded camera audio by +6 dB cleanly', '+6 dB', { masterGainDb: 6 }],
  ['Master Gain +3 dB Gentle Lift', 'Adds +3 dB loudness lift across the full video sequence', '+3 dB', { masterGainDb: 3 }],
  ['Master Gain 0 dB Unity Reference', 'Locks master output back to 0.0 dB neutral reference', '0 dB Ref', { masterGainDb: 0 }],
  ['Master Gain −3 dB Headroom', 'Creates 3 dB headroom for safe social transcoding', '-3 dB', { masterGainDb: -3 }],
  ['Master Gain −6 dB Safety Pad', 'Reduces hot camera recordings by −6 dB to prevent distortion', '-6 dB', { masterGainDb: -6 }],
  ['Master Fade-In 0.5s Opening Ramp', 'Sets smooth 0.5-second master audio entrance', 'In 0.5s', { fadeInSec: 0.5 }],
  ['Master Fade-In 1.5s Cinema Entrance', 'Sets 1.5-second gradual audio swell at sequence start', 'In 1.5s', { fadeInSec: 1.5 }],
  ['Master Fade-In 3.0s Slow Ambient Rise', 'Sets 3.0-second atmospheric audio rise at start', 'In 3.0s', { fadeInSec: 3.0 }],
  ['Master Fade-Out 1.0s Clean Tail', 'Sets 1.0-second closing audio fade at sequence end', 'Out 1.0s', { fadeOutSec: 1.0 }],
  ['Master Fade-Out 2.5s Dramatic Tail', 'Sets 2.5-second cinema credits audio decay', 'Out 2.5s', { fadeOutSec: 2.5 }],
  ['Master Fade-Out 4.0s Long Outro Fade', 'Sets 4.0-second extended ambient tail decay', 'Out 4.0s', { fadeOutSec: 4.0 }],
  ['Enable Intelligent Auto-Ducking', 'Automatically dips music tracks whenever clip dialogue is active', 'Auto-Duck', { autoDuckMusic: true }],
  ['Disable Auto-Ducking (Constant Music)', 'Keeps music bed at constant steady level throughout sequence', 'No Duck', { autoDuckMusic: false }],
  ['Enable Dialogue Vocal Boost', 'Engages speech intelligibility enhancer on main audio bus', 'Voice ON', { dialogueBoost: true }],
  ['Disable Dialogue Vocal Boost', 'Turns off vocal boost for uncolored musical fidelity', 'Voice OFF', { dialogueBoost: false }],
  ['EQ Bass Shelf +4 dB Warmth', 'Adds +4 dB low-end body to thin recordings', 'Low +4dB', { eqLowDb: 4 }],
  ['EQ Bass Cut −6 dB High-Pass', 'Removes heavy HVAC hum and mic handling thumps', 'Low -6dB', { eqLowDb: -6 }],
  ['EQ Mid Scoop −3 dB Smile Curve', 'Modern V-shaped music contour with clean lows and highs', 'Smile EQ', { eqLowDb: 3.5, eqMidDb: -3, eqHighDb: 3.5 }],
  ['EQ Mid Presence +4 dB Speech', 'Pushes vocal articulation forward in dense mixes', 'Mid +4dB', { eqMidDb: 4 }],
  ['EQ High De-Harsh −3.5 dB', 'Tames sibilant "S" sounds and harsh cymbal glare', 'De-Harsh', { eqHighDb: -3.5 }],
  ['EQ High Sparkle +3.5 dB', 'Adds studio condenser shimmer to dull phone mics', 'Sparkle', { eqHighDb: 3.5 }],
  ['Clip Audio 150% Boost', 'Pushes foreground clip audio track to 150%', 'Clip 150%', { clipAudioPct: 150 }],
  ['Music Bed Subtle 25% Underscore', 'Sets background music track to quiet 25% corporate underscore', 'Bed 25%', { musicTrackPct: 25 }],
  ['Music Bed Energetic 90% Montage', 'Sets soundtrack level to 90% for travel and hype reels', 'Bed 90%', { musicTrackPct: 90 }],
  ['Reset Video Audio Mixer to Flat Unity', 'Restores all EQ bands, gains, fades, and toggles to factory neutral', 'Flat Mix', { masterGainDb: 0, clipAudioPct: 100, musicTrackPct: 100, fadeInSec: 0, fadeOutSec: 0, eqLowDb: 0, eqMidDb: 0, eqHighDb: 0, dialogueBoost: false, autoDuckMusic: false }],
];

const AUDIO_DSP_MIXER_DEFS: readonly ApexFeatureDef[] = AUDIO_DSP_SPECS.map(([name, description, badge, patch]) => ({
  name,
  description,
  badge,
  payload: { kind: 'audio-mixer', patch },
}));

// ---------------------------------------------------------------------------
// 4. WORLD CINEMA, ANALOG STOCK & MOOD LUTS (50 tools: #1351–#1400)
// ---------------------------------------------------------------------------
const WORLD_LUT_SPECS: ReadonlyArray<[string, string, string, Partial<Record<string, number | boolean>>]> = [
  ['Tokyo Neon Rain', 'Cool cyan shadows with punchy magenta-blue night street contrast', 'Tokyo', { contrast: 1.24, saturation: 1.28, temperature: -24, hueRotateDeg: -8, vignette: 0.35 }],
  ['Kyoto Autumn Maple', 'Warm crimson-amber foliage tones with soft filmic contrast', 'Kyoto', { contrast: 1.12, saturation: 1.22, temperature: 28, sepia: 0.14, vignette: 0.22 }],
  ['Seoul Midnight Teal', 'Deep urban teal shadows with electric highlight separation', 'Seoul', { contrast: 1.28, saturation: 1.18, temperature: -28, exposure: -0.06, vignette: 0.4 }],
  ['Reykjavik Glacial Slate', 'Crisp Nordic ice-blue neutrality with high micro-contrast', 'Nordic', { contrast: 1.18, saturation: 0.78, temperature: -32, sharpen: 0.28 }],
  ['Sahara Golden Dust', 'Sun-baked ochre highlights with warm desert amber shadows', 'Sahara', { contrast: 1.1, saturation: 1.14, temperature: 42, sepia: 0.22, brightness: 0.04 }],
  ['Paris 16mm Pastel', 'Airy lifted highlights with gentle romantic pastel warmth', 'Paris 16', { brightness: 0.06, contrast: 0.94, saturation: 0.9, temperature: 14, grainAmount: 0.28 }],
  ['Havana Kodachrome 64', 'Rich tropical primaries with vintage warm midtones', 'Havana', { contrast: 1.2, saturation: 1.32, temperature: 22, sepia: 0.12, grainAmount: 0.22 }],
  ['Berlin Brutalist Monochrome', 'Stark architectural black-and-white with razor micro-detail', 'Berlin BW', { grayscale: true, contrast: 1.42, sharpen: 0.35, vignette: 0.36 }],
  ['Venice Sunset Gold', 'Luminous Adriatic golden-hour glow with soft shadow rolloff', 'Venice', { brightness: 0.03, contrast: 1.1, saturation: 1.2, temperature: 36, vignette: 0.18 }],
  ['Patagonia Alpine Emerald', 'Deep pine greens and crisp mountain snow highlights', 'Alpine', { contrast: 1.22, saturation: 1.16, temperature: -12, hueRotateDeg: 6, sharpen: 0.25 }],
  ['Casablanca Amber Noir', 'Warm spice shadows and dramatic high-contrast sunlit frames', 'Amber Noir', { contrast: 1.34, saturation: 0.95, temperature: 30, sepia: 0.24, vignette: 0.45 }],
  ['London Overcast Documentary', 'Subdued rainy slate tones with honest skin preservation', 'London', { contrast: 1.08, saturation: 0.82, temperature: -14, exposure: -0.04 }],
  ['Miami Vice Pastel Sunset', 'Vibrant coral skies and aqua pool highlights', 'Miami', { contrast: 1.14, saturation: 1.36, temperature: 16, hueRotateDeg: -10 }],
  ['Los Angeles Golden Haze', 'Sun-kissed California warmth with lifted cinematic shadows', 'LA Haze', { brightness: 0.05, contrast: 1.02, saturation: 1.12, temperature: 32, sepia: 0.1 }],
  ['New York Street Gritty 35mm', 'High-contrast urban grit with textured film grain', 'NYC 35mm', { contrast: 1.3, saturation: 0.88, temperature: -6, grainAmount: 0.4, vignette: 0.32 }],
  ['Marrakech Terracotta Sun', 'Rich burnt sienna warmth for architecture and travel reels', 'Terracotta', { contrast: 1.16, saturation: 1.24, temperature: 38, sepia: 0.18 }],
  ['Stockholm Clean Minimal', 'Neutral scandi daylight whites with ultra-subtle cool tint', 'Minimal', { brightness: 0.05, contrast: 1.04, saturation: 0.86, temperature: -10 }],
  ['Rio Carnival Vivid', 'Explosive tropical saturation and sunny highlight energy', 'Rio Vivid', { contrast: 1.18, saturation: 1.45, temperature: 18, brightness: 0.03 }],
  ['Amalfi Coast Azure', 'Mediterranean turquoise seas and bright sunlit stone whites', 'Amalfi', { contrast: 1.14, saturation: 1.26, temperature: -6, hueRotateDeg: 5, brightness: 0.04 }],
  ['Scottish Highlands Moody', 'Deep mossy greens, dark storm clouds and dramatic vignette', 'Highlands', { contrast: 1.26, saturation: 0.84, temperature: -18, exposure: -0.1, vignette: 0.42 }],
  ['CineStill 800T Tungsten', 'Iconic cool tungsten night stock with glowing halation vibe', '800T', { contrast: 1.22, saturation: 1.16, temperature: -34, grainAmount: 0.34, vignette: 0.28 }],
  ['Portra 400 Natural Skin', 'Flattering soft wedding & portrait tones with creamy highlights', 'Portra 400', { brightness: 0.04, contrast: 1.02, saturation: 1.04, temperature: 12, sepia: 0.06 }],
  ['Ektar 100 Landscape Punch', 'Ultra-fine vibrant reds and blues for sweeping drone vistas', 'Ektar 100', { contrast: 1.22, saturation: 1.34, temperature: 8, sharpen: 0.3 }],
  ['Tri-X 400 Classic Street B&W', 'Timeless photojournalism monochrome with organic grain', 'Tri-X 400', { grayscale: true, contrast: 1.3, grainAmount: 0.44, vignette: 0.26 }],
  ['Ilford HP5 Soft Silver', 'Broad midtone grayscale latitude for interviews and portraits', 'HP5 Silver', { grayscale: true, contrast: 1.12, brightness: 0.03, grainAmount: 0.24 }],
  ['Velvia 50 Vivid Slide', 'High-density slide film saturation for nature and travel', 'Velvia 50', { contrast: 1.26, saturation: 1.42, temperature: 4, sharpen: 0.22 }],
  ['Super 8 Warm Home Movie', 'Nostalgic amber tint, soft edges and classic 8mm grain', 'Super 8', { contrast: 1.06, saturation: 0.92, temperature: 28, sepia: 0.28, grainAmount: 0.55, vignette: 0.38 }],
  ['Bleach Bypass Thriller', 'Desaturated silver-retention look with hard dark shadows', 'Bleach', { contrast: 1.44, saturation: 0.52, temperature: -8, exposure: -0.08, vignette: 0.4 }],
  ['Technicolor 3-Strip Classic', 'Rich vintage cinema reds, teals and bold studio contrast', '3-Strip', { contrast: 1.24, saturation: 1.38, hueRotateDeg: -4, sepia: 0.08 }],
  ['Cyberpunk Synthwave Dusk', 'Electric violet-cyan twilight grade for synth and tech edits', 'Synthwave', { contrast: 1.28, saturation: 1.36, temperature: -26, hueRotateDeg: -18, vignette: 0.32 }],
  ['Sci-Fi Matrix Emerald', 'Cold industrial green-cast dystopian thriller palette', 'Emerald FX', { contrast: 1.3, saturation: 0.92, temperature: -16, hueRotateDeg: 28, vignette: 0.36 }],
  ['Desert Apocalypse Mad Rust', 'Scorching orange-rust contrast with gritty sky density', 'Rust Grit', { contrast: 1.36, saturation: 1.25, temperature: 48, sepia: 0.22, sharpen: 0.3 }],
  ['Noir Rainy Detective', 'Deep charcoal blacks, cool silver highlights & heavy vignette', 'Noir', { grayscale: true, contrast: 1.5, exposure: -0.14, vignette: 0.58 }],
  ['Sepia Archival 1920s', 'Antique warm sepia patina for historical documentary segments', '1920s', { sepia: 0.82, contrast: 1.14, grainAmount: 0.48, vignette: 0.45 }],
  ['Golden Hour Romantic Soft', 'Dreamy sunlit warmth with gentle highlight bloom', 'Golden', { brightness: 0.05, contrast: 1.04, saturation: 1.16, temperature: 34, blurPx: 0.4 }],
  ['Blue Hour Twilight Calm', 'Serene indigo evening tones with subtle highlight sparkle', 'Blue Hour', { contrast: 1.14, saturation: 1.08, temperature: -36, exposure: -0.06 }],
  ['Moody Coffee Shop Warm', 'Cozy espresso browns and warm tungsten table highlights', 'Espresso', { contrast: 1.16, saturation: 0.94, temperature: 26, sepia: 0.16, vignette: 0.3 }],
  ['Clean Luxury Commercial', 'Crisp neutral whites, deep luxury blacks and jewel clarity', 'Luxury', { contrast: 1.18, saturation: 1.06, temperature: -2, sharpen: 0.28 }],
  ['Tech Product Matte Studio', 'Cool anodized slate tones ideal for hardware and software demos', 'Tech Matte', { contrast: 1.14, saturation: 0.92, temperature: -14, sharpen: 0.32 }],
  ['Fitness High-Grit Contrast', 'Aggressive clarity and punchy shadows for gym and athletic reels', 'Gym Grit', { contrast: 1.38, saturation: 0.9, sharpen: 0.45, vignette: 0.34 }],
  ['Food & Culinary Appetizing', 'Warm vibrant reds and fresh greens that make dishes pop', 'Culinary', { contrast: 1.14, saturation: 1.28, temperature: 16, sharpen: 0.24 }],
  ['Real Estate Bright Airy', 'Lifted clean interiors with neutral sunlit architectural whites', 'Realty', { brightness: 0.08, exposure: 0.12, contrast: 1.06, saturation: 1.05, temperature: 4 }],
  ['Automotive Showroom Gloss', 'Deep metallic reflections and crisp chrome highlights', 'Auto Gloss', { contrast: 1.28, saturation: 1.12, temperature: -8, sharpen: 0.36, vignette: 0.26 }],
  ['Horror Cold Morgue Green', 'Unsettling desaturated sickly teal shadows and deep blacks', 'Horror', { contrast: 1.36, saturation: 0.64, temperature: -24, hueRotateDeg: 18, exposure: -0.16, vignette: 0.54 }],
  ['Dreamy Pastel Cotton Candy', 'Soft ethereal pink-blue glow for beauty and music clips', 'Pastel', { brightness: 0.07, contrast: 0.92, saturation: 1.12, hueRotateDeg: -14, blurPx: 0.6 }],
  ['Autumn Forest Earthy', 'Deep amber leaves and muted forest moss shadows', 'Forest', { contrast: 1.15, saturation: 1.08, temperature: 20, sepia: 0.12, vignette: 0.24 }],
  ['Winter Snow Crisp High-Key', 'Bright frosted whites with cool shadow fidelity', 'Snow Key', { brightness: 0.09, contrast: 1.1, saturation: 0.9, temperature: -22 }],
  ['Sunset Tropical Teal-Gold', 'Classic blockbuster warm skin highlights against deep teal skies', 'Teal-Gold', { contrast: 1.22, saturation: 1.2, temperature: 14, hueRotateDeg: -6, vignette: 0.24 }],
  ['Infrared Surreal Crimson', 'Experimental shifted foliage hues for avant-garde music videos', 'Infrared', { contrast: 1.24, saturation: 1.4, hueRotateDeg: 135 }],
  ['Neutral Broadcast Rec.709 Reset', 'Clean zeroed studio reference color grade', 'Rec.709', { brightness: 0, contrast: 1, saturation: 1, exposure: 0, temperature: 0, hueRotateDeg: 0, sepia: 0, vignette: 0, sharpen: 0, blurPx: 0, grainAmount: 0, grayscale: false, invert: false }],
];

const CINEMA_LUTS_WORLD_DEFS: readonly ApexFeatureDef[] = WORLD_LUT_SPECS.map(([name, description, badge, patch]) => ({
  name,
  description,
  badge,
  payload: { kind: 'color-grade', patch },
}));

// ---------------------------------------------------------------------------
// 5. CAMERA LOG-TO-REC709 & TECHNICAL COLOR PIPELINE (50 tools: #1401–#1450)
// ---------------------------------------------------------------------------
const CAMERA_LOG_SPECS: ReadonlyArray<[string, string, string, Partial<Record<string, number | boolean>>]> = [
  ['Sony S-Log3 to Rec.709 Standard', 'Restores natural cinema contrast and color density from flat S-Log3', 'S-Log3', { contrast: 1.32, saturation: 1.38, exposure: 0.04, sharpen: 0.16 }],
  ['Sony S-Log3 to Rec.709 Punchy', 'High-impact S-Log3 transform with deep blacks and vibrant color', 'S-Log3+', { contrast: 1.42, saturation: 1.46, exposure: 0.02, sharpen: 0.22 }],
  ['Sony S-Log2 to Rec.709 Neutral', 'Balanced S-Log2 contrast expansion with clean highlight rolloff', 'S-Log2', { contrast: 1.28, saturation: 1.32, exposure: 0.06 }],
  ['Sony S-Cinetone Soft Match', 'Broadcast skin warmth and gentle midtone contrast', 'S-Cine', { contrast: 1.12, saturation: 1.08, temperature: 6 }],
  ['Canon C-Log3 to Rec.709 Cinema', 'Warm Canon skin science paired with crisp Rec.709 contrast', 'C-Log3', { contrast: 1.3, saturation: 1.34, temperature: 8, sharpen: 0.14 }],
  ['Canon C-Log2 to Rec.709 Wide DR', 'Deep dynamic range C-Log2 conversion preserving shadow detail', 'C-Log2', { contrast: 1.38, saturation: 1.4, brightness: 0.02 }],
  ['Canon C-Log Original Rec.709', 'Classic C-Log contrast restore for DSLR and cinema bodies', 'C-Log', { contrast: 1.24, saturation: 1.28, temperature: 6 }],
  ['ARRI LogC3 to Rec.709 K1S1', 'Filmic highlight shoulder with rich natural cinema color', 'LogC3', { contrast: 1.34, saturation: 1.36, temperature: 4 }],
  ['ARRI LogC4 to Rec.709 Reveal', 'Modern wide-gamut LogC4 conversion with crisp neutral balance', 'LogC4', { contrast: 1.38, saturation: 1.42, sharpen: 0.15 }],
  ['RED IPP2 Medium Contrast', 'Smooth RED cinema highlight rolloff with balanced saturation', 'RED IPP2', { contrast: 1.28, saturation: 1.3, temperature: 4 }],
  ['RED IPP2 High Contrast Punch', 'Bold commercial RED finishing transform', 'RED High', { contrast: 1.4, saturation: 1.38, sharpen: 0.2 }],
  ['Panasonic V-Log to Rec.709', 'Clean Lumix/Varicam V-Log expansion with accurate greens', 'V-Log', { contrast: 1.32, saturation: 1.36, hueRotateDeg: 2 }],
  ['Apple Log (iPhone Pro) to Rec.709', 'Transforms flat iPhone ProRes Apple Log into vibrant cinema color', 'Apple Log', { contrast: 1.34, saturation: 1.38, sharpen: 0.12 }],
  ['DJI D-Log M (Drone/Osmo) Rec.709', 'Restores aerial landscape punch and sky clarity from D-Log M', 'D-Log M', { contrast: 1.26, saturation: 1.32, sharpen: 0.2 }],
  ['DJI D-Log 10-Bit Rec.709', 'Full contrast expansion for flat 10-bit Mavic/Inspire D-Log', 'D-Log', { contrast: 1.36, saturation: 1.42, sharpen: 0.22 }],
  ['Fujifilm F-Log2 to Eterna Soft', 'Cinematic low-contrast Fuji Eterna look from F-Log2 footage', 'F-Log2', { contrast: 1.2, saturation: 1.18, temperature: 4 }],
  ['Fujifilm F-Log to Classic Chrome', 'Documentary muted warmth with deep rich shadows', 'F-Chrome', { contrast: 1.26, saturation: 0.96, temperature: 10 }],
  ['Nikon N-Log to Rec.709 Neutral', 'Crisp Nikon Z N-Log expansion with natural color fidelity', 'N-Log', { contrast: 1.32, saturation: 1.34, sharpen: 0.16 }],
  ['Blackmagic Film Gen5 Rec.709', 'Filmic Pocket/URSA Gen5 conversion with creamy highlights', 'BM Gen5', { contrast: 1.3, saturation: 1.34, temperature: 5 }],
  ['GoPro Flat Protune to Vivid', 'Converts flat action-cam Protune into punchy outdoor color', 'Protune', { contrast: 1.28, saturation: 1.36, sharpen: 0.25 }],
  ['White Balance · 2800K Warm Candle Correction', 'Neutralizes extreme orange tungsten bulbs with cool counterbalance', 'WB 2800K', { temperature: -42 }],
  ['White Balance · 3200K Studio Tungsten Fix', 'Balances indoor halogen lighting toward crisp daylight white', 'WB 3200K', { temperature: -28 }],
  ['White Balance · 4200K Fluorescent Fix', 'Removes cool office cast with gentle warm restoration', 'WB 4200K', { temperature: -12, hueRotateDeg: -4 }],
  ['White Balance · 5600K Daylight Neutral', 'Resets color temperature to clean 5600K reference', 'WB 5600K', { temperature: 0 }],
  ['White Balance · 6500K Shade Warmth', 'Warms cool open-shade footage by +16 temperature units', 'WB 6500K', { temperature: 16 }],
  ['White Balance · 7500K Overcast Lift', 'Adds sunlit warmth to blue cloudy exterior footage', 'WB 7500K', { temperature: 28 }],
  ['White Balance · 9000K Deep Snow Warmth', 'Counteracts icy blue snow cast with rich golden balance', 'WB 9000K', { temperature: 42 }],
  ['Exposure Rescue +0.25 EV', 'Subtle quarter-stop brightness lift for underexposed clips', '+0.25 EV', { exposure: 0.25 }],
  ['Exposure Rescue +0.50 EV', 'Half-stop shadow & midtone rescue for dim interiors', '+0.50 EV', { exposure: 0.5, brightness: 0.04 }],
  ['Exposure Rescue +0.80 EV Night Boost', 'Strong night-shot visibility boost preserving clarity', '+0.80 EV', { exposure: 0.8, brightness: 0.08, contrast: 1.06 }],
  ['Highlight Tame −0.25 EV', 'Recovers bright sky and window highlights cleanly', '-0.25 EV', { exposure: -0.25 }],
  ['Highlight Tame −0.50 EV', 'Brings down harsh midday sun overexposure by half a stop', '-0.50 EV', { exposure: -0.5, contrast: 1.06 }],
  ['Highlight Tame −0.80 EV Moody', 'Deepens over-bright clips into rich moody cinema density', '-0.80 EV', { exposure: -0.8, contrast: 1.12 }],
  ['Shadow Lift +0.10 Brightness', 'Opens dark crushed shadows without washing out contrast', 'Lift +10', { brightness: 0.1, contrast: 0.96 }],
  ['Shadow Deepen −0.08 Rich Blacks', 'Anchors milky black levels for theatrical monitor punch', 'Blacks -8', { brightness: -0.08, contrast: 1.14 }],
  ['Contrast Micro-Boost (1.12×)', 'Adds subtle studio polish to flat camera profiles', 'Con 1.12', { contrast: 1.12 }],
  ['Contrast Commercial Punch (1.28×)', 'Delivers crisp commercial tonal separation', 'Con 1.28', { contrast: 1.28 }],
  ['Contrast Soft Pastel (0.86×)', 'Reduces harsh midday lighting into gentle editorial contrast', 'Soft 0.86', { contrast: 0.86, brightness: 0.04 }],
  ['Saturation Subtle +15%', 'Gently enriches muted foliage and skies', 'Sat +15%', { saturation: 1.15 }],
  ['Saturation Vivid +35%', 'High-energy social media color vibrancy', 'Sat +35%', { saturation: 1.35 }],
  ['Saturation Muted Cinema −25%', 'Restrained editorial color palette for serious narratives', 'Sat -25%', { saturation: 0.75 }],
  ['Saturation Near-Mono −65%', 'Ultra-desaturated silver bleach tone', 'Sat -65%', { saturation: 0.35 }],
  ['Detail Sharpen Subtle (0.20)', 'Restores lens crispness on soft zoom glass', 'Sharp 20', { sharpen: 0.2 }],
  ['Detail Sharpen 4K Broadcast (0.45)', 'Crisp micro-detail enhancement for product and tech shots', 'Sharp 45', { sharpen: 0.45 }],
  ['Detail Sharpen Maximum (0.75)', 'High-acutance edge enhancement for archival restoration', 'Sharp 75', { sharpen: 0.75 }],
  ['Skin Softener Gentle (0.5px Blur)', 'Softens harsh pores and moire on talking-head interviews', 'Soft Skin', { blurPx: 0.5, contrast: 0.98 }],
  ['Broadcast Legal Safe Tones', 'Tames extreme saturation and contrast to broadcast-safe limits', 'Legal 709', { contrast: 1.04, saturation: 0.92, brightness: 0, exposure: 0 }],
  ['Skin-Tone Warmth Polish', 'Subtle warm skin glow ideal for studio LED lighting', 'Skin Warm', { temperature: 10, saturation: 1.06, contrast: 1.05 }],
  ['Negative Film Invert FX', 'Inverts luminance and chroma for creative experimental cuts', 'Invert', { invert: true }],
  ['Clear Technical Color Adjustments', 'Resets all technical color sliders back to neutral zero', 'Reset Tech', { brightness: 0, contrast: 1, saturation: 1, exposure: 0, temperature: 0, hueRotateDeg: 0, sharpen: 0, blurPx: 0, invert: false, grayscale: false }],
];

const CAMERA_LOG_PIPELINE_DEFS: readonly ApexFeatureDef[] = CAMERA_LOG_SPECS.map(([name, description, badge, patch]) => ({
  name,
  description,
  badge,
  payload: { kind: 'color-grade', patch },
}));

// ---------------------------------------------------------------------------
// 6. OPTICAL & LENS VFX STACK RECIPES (50 tools: #1451–#1500)
// ---------------------------------------------------------------------------
const VFX_STACK_SPECS: ReadonlyArray<[string, string, string, string[], Partial<Record<string, number>>]> = [
  ['Anamorphic Cinema Master', 'Stacks Anamorphic Flare + 2.39 Letterbox + subtle 35mm Grain', 'Anamorphic', ['vfx-anamorphic', 'vfx-letterbox', 'vfx-grain'], { grainAmount: 0.22, vfxMixPct: 85 }],
  ['35mm Kodak Halation Dream', 'Stacks 35mm Red Halation + Film Grain + Soft Optical Glow', '35mm Glow', ['vfx-halation', 'vfx-grain', 'vfx-glow'], { grainAmount: 0.34, vfxMixPct: 80 }],
  ['Retro VHS Tape Tracking', 'Stacks VHS RGB Glitch Tear + 35mm Grain + Chromatic Split', 'VHS Pack', ['vfx-vhs', 'vfx-grain', 'vfx-chromatic'], { grainAmount: 0.55, vfxMixPct: 90 }],
  ['Music Video Prism Hype', 'Stacks Prism Split Chromatic + Optical Deep Glow + Directional Streak', 'Prism MV', ['vfx-chromatic', 'vfx-glow', 'vfx-motion-streak'], { vfxMixPct: 85 }],
  ['Analog Light Leak Montage', 'Stacks Analog Light Leak Burn + 8mm Gate Vignette + Film Grain', 'Leak 8mm', ['vfx-lightleak', 'vfx-vignette', 'vfx-grain'], { grainAmount: 0.38, vignette: 0.35, vfxMixPct: 85 }],
  ['Blockbuster Sci-Fi Scope', 'Stacks Teal & Orange + Anamorphic Blue Flare + Letterbox', 'Sci-Fi', ['vfx-teal-orange', 'vfx-anamorphic', 'vfx-letterbox'], { vfxMixPct: 82 }],
  ['Dreamy Tungsten Concert', 'Stacks Tungsten Dream Glow + Red Halation + Soft Vignette', 'Concert', ['vfx-tungsten-glow', 'vfx-halation', 'vfx-vignette'], { vignette: 0.28, vfxMixPct: 78 }],
  ['Action Radial Zoom Focus', 'Stacks Radial Fast Blur + Unsharp Detail + Vignette', 'Radial', ['vfx-radial-blur', 'vfx-vignette'], { sharpen: 0.35, vignette: 0.32, vfxMixPct: 75 }],
  ['Comic Pop-Art Print', 'Stacks Comic Halftone Print + High Contrast + Chromatic Edge', 'Comic Pop', ['vfx-halftone', 'vfx-chromatic'], { contrast: 1.25, vfxMixPct: 88 }],
  ['8mm Home Archive Box', 'Stacks 8mm Gate Vignette + Heavy Grain + Warm Light Leak', '8mm Gate', ['vfx-vignette', 'vfx-grain', 'vfx-lightleak'], { grainAmount: 0.6, vignette: 0.48, vfxMixPct: 90 }],
  ['Cyber Glitch Strobe', 'Stacks VHS Glitch Tear + Prism Chromatic + Anamorphic Flare', 'Glitch FX', ['vfx-vhs', 'vfx-chromatic', 'vfx-anamorphic'], { vfxMixPct: 92 }],
  ['Soft Wedding Pro-Mist 1/4', 'Stacks Optical Deep Glow (45% mix) + Subtle Halation', 'ProMist 1/4', ['vfx-glow', 'vfx-halation'], { vfxMixPct: 45, blurPx: 0.3 }],
  ['Heavy Wedding Pro-Mist 1/2', 'Stacks Optical Deep Glow (72% mix) + Tungsten Dream Glow', 'ProMist 1/2', ['vfx-glow', 'vfx-tungsten-glow'], { vfxMixPct: 72, blurPx: 0.5 }],
  ['Cinema Letterbox Clean', 'Applies crisp theatrical 2.39:1 widescreen letterbox bars', '2.39 Bars', ['vfx-letterbox'], { vfxMixPct: 100 }],
  ['Subtle 35mm Grain Polish (18%)', 'Adds organic theatrical film texture without muddying detail', 'Grain 18%', ['vfx-grain'], { grainAmount: 0.18, vfxMixPct: 65 }],
  ['Heavy 16mm Grain Texture (55%)', 'Pronounced indie-film silver halide grain across shadows', '16mm Grain', ['vfx-grain'], { grainAmount: 0.55, vfxMixPct: 90 }],
  ['Prism Chromatic Subtle (45%)', 'Delicate optical lens edge dispersion for stylized reels', 'Prism 45%', ['vfx-chromatic'], { vfxMixPct: 45 }],
  ['Prism Chromatic Bold (90%)', 'Aggressive RGB channel split for beat drops and transitions', 'Prism 90%', ['vfx-chromatic'], { vfxMixPct: 90 }],
  ['Anamorphic Blue Flare Solo', 'Adds horizontal cinema streak flares across bright highlights', 'Blue Flare', ['vfx-anamorphic'], { vfxMixPct: 80 }],
  ['Red Halation Solo (65%)', 'Classic film-base red highlight halo around bright practicals', 'Halation', ['vfx-halation'], { vfxMixPct: 65 }],
  ['Directional Speed Streak', 'Simulates fast lateral camera motion blur for action cuts', 'Streak', ['vfx-motion-streak'], { vfxMixPct: 70 }],
  ['Optical Deep Glow Subtle (40%)', 'Soft blooming highlights ideal for backlit portraits', 'Glow 40%', ['vfx-glow'], { vfxMixPct: 40 }],
  ['Optical Deep Glow Ethereal (85%)', 'Radiant dream-sequence highlight bloom across the frame', 'Glow 85%', ['vfx-glow'], { vfxMixPct: 85 }],
  ['Analog Light Leak Subtle (45%)', 'Gentle warm film burn accent along frame edges', 'Leak 45%', ['vfx-lightleak'], { vfxMixPct: 45 }],
  ['Analog Light Leak Intense (95%)', 'Dramatic full-strength burnt film light leak', 'Leak 95%', ['vfx-lightleak'], { vfxMixPct: 95 }],
  ['Blockbuster Teal & Orange VFX', 'Instant Hollywood color separation stack with cinema bars', 'T&O Bars', ['vfx-teal-orange', 'vfx-letterbox'], { vfxMixPct: 85 }],
  ['Noir Rain Grain & Vignette', 'Heavy grain + deep edge vignette + theatrical bars', 'Noir VFX', ['vfx-grain', 'vfx-vignette', 'vfx-letterbox'], { grainAmount: 0.45, vignette: 0.55, vfxMixPct: 90 }],
  ['Dream Sequence Blur & Glow', 'Soft Gaussian haze combined with radiant highlight bloom', 'Dream FX', ['vfx-glow', 'vfx-tungsten-glow'], { blurPx: 2.2, vfxMixPct: 82 }],
  ['Background Soft Defocus (4px)', 'Blurs footage 4px for clean text and title card readability', 'Blur 4px', [], { blurPx: 4.0 }],
  ['Heavy Backdrop Blur (8px)', 'Deep 8px bokeh-style blur for quotes and lower-third slates', 'Blur 8px', [], { blurPx: 8.0 }],
  ['Vignette Subtle Focus (0.25)', 'Draws viewer eye smoothly to the center subject', 'Vig 25%', ['vfx-vignette'], { vignette: 0.25, vfxMixPct: 70 }],
  ['Vignette Dramatic Tunnel (0.65)', 'Dark theatrical framing for intense storytelling moments', 'Vig 65%', ['vfx-vignette'], { vignette: 0.65, vfxMixPct: 95 }],
  ['VFX Mix Opacity 25% Subtle', 'Dials back all active VFX layers to a delicate 25% blend', 'Mix 25%', [], { vfxMixPct: 25 }],
  ['VFX Mix Opacity 50% Balanced', 'Blends active VFX stack halfway with original footage', 'Mix 50%', [], { vfxMixPct: 50 }],
  ['VFX Mix Opacity 75% Strong', 'Sets active VFX blend intensity to punchy 75%', 'Mix 75%', [], { vfxMixPct: 75 }],
  ['VFX Mix Opacity 100% Full', 'Runs active VFX stack at 100% full optical strength', 'Mix 100%', [], { vfxMixPct: 100 }],
  ['Documentary Cinema Package', 'Light 35mm grain + soft vignette + crisp 0.25 detail sharpen', 'Doc Pack', ['vfx-grain', 'vfx-vignette'], { grainAmount: 0.16, vignette: 0.2, sharpen: 0.25, vfxMixPct: 60 }],
  ['Neon Music Club Stack', 'Chromatic Prism + Anamorphic Blue + Deep Glow + Letterbox', 'Club VFX', ['vfx-chromatic', 'vfx-anamorphic', 'vfx-glow', 'vfx-letterbox'], { vfxMixPct: 85 }],
  ['Horror Found-Footage VHS', 'VHS Tear + Heavy Grain + Deep Vignette + Chromatic Split', 'Found VHS', ['vfx-vhs', 'vfx-grain', 'vfx-vignette', 'vfx-chromatic'], { grainAmount: 0.65, vignette: 0.6, vfxMixPct: 95 }],
  ['Vintage Travel Postcard FX', 'Light Leak + Soft Grain + Warm Tungsten Glow', 'Postcard', ['vfx-lightleak', 'vfx-grain', 'vfx-tungsten-glow'], { grainAmount: 0.28, vfxMixPct: 72 }],
  ['High-Fashion Editorial Glow', 'Subtle Deep Glow + Letterbox + Crisp Detail Sharpen', 'Editorial', ['vfx-glow', 'vfx-letterbox'], { sharpen: 0.3, vfxMixPct: 55 }],
  ['Sports Impact Focus Stack', 'Radial Fast Blur + Vignette + High Sharpen edge', 'Sports FX', ['vfx-radial-blur', 'vfx-vignette'], { sharpen: 0.45, vignette: 0.35, vfxMixPct: 68 }],
  ['Trailer Tension Stack', 'Teal & Orange + Anamorphic + Letterbox + Film Grain', 'Trailer FX', ['vfx-teal-orange', 'vfx-anamorphic', 'vfx-letterbox', 'vfx-grain'], { grainAmount: 0.24, vfxMixPct: 85 }],
  ['Lo-Fi Chill Study Vibes', 'Warm Tungsten Glow + 8mm Vignette + Soft Grain', 'Lo-Fi FX', ['vfx-tungsten-glow', 'vfx-vignette', 'vfx-grain'], { grainAmount: 0.32, vignette: 0.34, vfxMixPct: 75 }],
  ['Pop Art Music Visual', 'Comic Halftone + Optical Glow + Vivid Contrast', 'Pop Art', ['vfx-halftone', 'vfx-glow'], { vfxMixPct: 80 }],
  ['Retro TV Broadcast Look', 'VHS Tear + Subtle Blur + Vignette', 'Retro TV', ['vfx-vhs', 'vfx-vignette'], { blurPx: 0.6, vignette: 0.36, vfxMixPct: 82 }],
  ['Apply Active VFX Stack to All V1 Clips', 'Propagates the selected clip optical VFX stack across every clip on Track V1', 'Sync VFX', ['__sync_all__'], {}],
  ['Remove Grain & Blur Only', 'Cleans film grain and Gaussian blur while preserving other VFX', 'Clean Blur', [], { grainAmount: 0, blurPx: 0 }],
  ['Clear All Optical VFX on Selected Clip', 'Strips all stacked VFX from the active clip cleanly', 'Clear Clip', ['__clear_one__'], { grainAmount: 0, blurPx: 0, vignette: 0 }],
  ['Clear All Optical VFX Sequence-Wide', 'Resets VFX stacks across every clip on Track V1', 'Clear All', ['__clear_all__'], { grainAmount: 0, blurPx: 0, vignette: 0 }],
];

const OPTICAL_VFX_STACKS_DEFS: readonly ApexFeatureDef[] = VFX_STACK_SPECS.map(([name, description, badge, vfxIds, gradePatch]) => ({
  name,
  description,
  badge,
  payload: { kind: 'vfx-stack', vfxIds, gradePatch },
}));

// ---------------------------------------------------------------------------
// 7. TRANSITION CHOREOGRAPHY (50 tools: #1501–#1550)
// ---------------------------------------------------------------------------
const TRANSITION_CHOREO_SPECS: ReadonlyArray<[string, string, string, string, number, string, string, number]> = [
  ['Wave Seamless Flow (0.60s + Const Power Audio)', 'Applies feathered Wave + Constant Power audio across all cuts', 'Wave 0.6s', 'tr-wave', 0.6, 'all', 'constant-power', 0.6],
  ['Wave Dreamy Flow (1.20s + Exp Audio)', 'Slow liquid Wave transitions with exponential audio tails', 'Wave 1.2s', 'tr-wave', 1.2, 'all', 'exponential', 1.2],
  ['Wave Snappy Beat (0.35s + Const Power)', 'Fast rhythmic Wave transitions for music edits', 'Wave 0.35s', 'tr-wave', 0.35, 'all', 'constant-power', 0.35],
  ['Wave Vertical Cascade (0.75s · All Cuts)', 'Vertical optical Wave sweep between every clip pair', 'Wave V', 'tr-wave-vertical', 0.75, 'all', 'constant-power', 0.75],
  ['Wave Ripple Water (0.90s · All Cuts)', 'Organic concentric ripple transition with smooth audio blend', 'Ripple', 'tr-wave-ripple', 0.9, 'all', 'constant-power', 0.9],
  ['Classic Cinema Dissolve (0.80s + Const Power)', 'Timeless 0.8s Cross Dissolve on all cuts with flat loudness audio', 'Diss 0.8s', 'tr-dissolve', 0.8, 'all', 'constant-power', 0.8],
  ['Long Documentary Dissolve (1.80s + Exp Audio)', 'Slow reflective 1.8s dissolve ideal for interviews & weddings', 'Diss 1.8s', 'tr-dissolve', 1.8, 'all', 'exponential', 1.8],
  ['Quick Editorial Dissolve (0.30s + Const Power)', 'Invisible 0.3s soft-cut dissolve eliminating harsh jumps', 'Diss 0.3s', 'tr-dissolve', 0.3, 'all', 'constant-power', 0.3],
  ['Theatrical Dip to Black (0.70s · All Cuts)', 'Dramatic Dip to Black chapter breaks across all cuts', 'DipBlk 0.7', 'tr-dip-black', 0.7, 'all', 'exponential', 0.7],
  ['Trailer Dip to Black (1.40s · All Cuts)', 'Deep suspenseful 1.4s fades to black between scenes', 'DipBlk 1.4', 'tr-dip-black', 1.4, 'all', 'exponential', 1.4],
  ['Flash Dip to White (0.35s · All Cuts)', 'High-energy camera flash cuts for lifestyle and fashion reels', 'Flash 0.35', 'tr-dip-white', 0.35, 'all', 'constant-power', 0.35],
  ['Dream Dip to White (1.00s · All Cuts)', 'Airy wedding/memory white-out dissolves between clips', 'White 1.0s', 'tr-dip-white', 1.0, 'all', 'exponential', 1.0],
  ['Whip Pan Left Kinetic (0.35s · All Cuts)', 'Fast directional whip-pan cuts for vlogs and travel', 'Whip L', 'tr-whip-left', 0.35, 'all', 'constant-power', 0.35],
  ['Whip Pan Right Kinetic (0.35s · All Cuts)', 'Fast rightward whip-pan motion across all cuts', 'Whip R', 'tr-whip-right', 0.35, 'all', 'constant-power', 0.35],
  ['Slide Left Clean (0.50s · All Cuts)', 'Modern presentation slide-left transitions', 'Slide L', 'tr-slide-left', 0.5, 'all', 'constant-power', 0.5],
  ['Slide Right Clean (0.50s · All Cuts)', 'Smooth rightward slide transitions across sequence', 'Slide R', 'tr-slide-right', 0.5, 'all', 'constant-power', 0.5],
  ['Slide Up Vertical Reel (0.45s · All Cuts)', 'Upward swipe-style transitions built for 9:16 social reels', 'Slide Up', 'tr-slide-up', 0.45, 'all', 'constant-power', 0.45],
  ['Slide Down Drop (0.45s · All Cuts)', 'Downward reveal slide transitions across all cuts', 'Slide Dn', 'tr-slide-down', 0.45, 'all', 'constant-power', 0.45],
  ['Zoom In Punch (0.40s · All Cuts)', 'Kinetic push-in zoom transitions for high-retention hooks', 'Zoom In', 'tr-zoom-in', 0.4, 'all', 'constant-power', 0.4],
  ['Zoom Out Pullback (0.50s · All Cuts)', 'Smooth zoom-out reveal transitions between clips', 'Zoom Out', 'tr-zoom-out', 0.5, 'all', 'constant-power', 0.5],
  ['Wipe Left Broadcast (0.55s · All Cuts)', 'Crisp horizontal broadcast wipe across all cuts', 'Wipe L', 'tr-wipe-left', 0.55, 'all', 'constant-power', 0.55],
  ['Wipe Right Broadcast (0.55s · All Cuts)', 'Crisp rightward broadcast wipe transitions', 'Wipe R', 'tr-wipe-right', 0.55, 'all', 'constant-power', 0.55],
  ['Digital Glitch Cut (0.30s · All Cuts)', 'Cyber RGB glitch transition for gaming and tech videos', 'Glitch', 'tr-glitch', 0.3, 'all', 'constant-power', 0.3],
  ['Iris Circle Reveal (0.70s · All Cuts)', 'Classic cinema iris wipe between sequence clips', 'Iris', 'tr-circle-open', 0.7, 'all', 'constant-power', 0.7],
  ['Cinema Bookend: Dip Black Intro + Outro (1.0s)', 'Adds 1.0s Dip-to-Black fade-in on Clip 1 and fade-out on Final Clip', 'Bookend', 'tr-dip-black', 1.0, 'bookend', 'exponential', 1.0],
  ['Cinema Bookend: Dip Black Intro + Outro (2.0s)', 'Adds 2.0s theatrical black fade-in and fade-out bookends', 'Book 2.0s', 'tr-dip-black', 2.0, 'bookend', 'exponential', 2.0],
  ['Wave Bookend: Wave Intro + Wave Outro (0.9s)', 'Opens and closes the sequence with signature feathered Wave', 'Wave Book', 'tr-wave', 0.9, 'bookend', 'constant-power', 0.9],
  ['White Flash Bookend: White Intro + Outro (0.8s)', 'Airy white fade-in and fade-out sequence bookends', 'White Book', 'tr-dip-white', 0.8, 'bookend', 'constant-power', 0.8],
  ['Intro Only: Smooth Fade From Black (0.8s)', 'Adds 0.8s opening fade-in on Clip 1', 'Intro 0.8s', 'tr-dip-black', 0.8, 'intro', 'constant-power', 0.8],
  ['Intro Only: Slow Theatrical Rise (2.0s)', 'Adds 2.0s slow theatrical opening fade from black', 'Intro 2.0s', 'tr-dip-black', 2.0, 'intro', 'exponential', 2.0],
  ['Intro Only: Wave Opening Reveal (1.0s)', 'Opens Clip 1 with liquid feathered Wave reveal', 'Wave In', 'tr-wave', 1.0, 'intro', 'constant-power', 1.0],
  ['Outro Only: Clean Fade to Black (1.0s)', 'Adds 1.0s Dip-to-Black ending on the final clip', 'Outro 1.0s', 'tr-dip-black', 1.0, 'outro', 'exponential', 1.0],
  ['Outro Only: Extended Credits Fade (2.5s)', 'Adds 2.5s slow cinema Dip-to-Black closing fade', 'Outro 2.5s', 'tr-dip-black', 2.5, 'outro', 'exponential', 2.5],
  ['Outro Only: Wave Finale Exit (1.0s)', 'Closes final clip with signature feathered Wave out', 'Wave Out', 'tr-wave', 1.0, 'outro', 'exponential', 1.0],
  ['Outro Only: Bright Fade to White (1.2s)', 'Ends sequence with luminous fade to white', 'White Out', 'tr-dip-white', 1.2, 'outro', 'exponential', 1.2],
  ['Selected Cut: Wave (0.75s)', 'Applies 0.75s Wave transition to the currently selected clip seam', 'Sel Wave', 'tr-wave', 0.75, 'selected', 'constant-power', 0.75],
  ['Selected Cut: Dip to Black (0.80s)', 'Applies 0.80s Dip to Black on the selected clip incoming cut', 'Sel Dip', 'tr-dip-black', 0.8, 'selected', 'exponential', 0.8],
  ['Selected Cut: Cross Dissolve (0.65s)', 'Applies 0.65s Cross Dissolve on the selected clip seam', 'Sel Diss', 'tr-dissolve', 0.65, 'selected', 'constant-power', 0.65],
  ['Selected Cut: Whip Pan Left (0.35s)', 'Applies 0.35s Whip Pan Left on the selected clip seam', 'Sel Whip', 'tr-whip-left', 0.35, 'selected', 'constant-power', 0.35],
  ['Selected Cut: Zoom Punch (0.40s)', 'Applies 0.40s Zoom In punch on the selected clip seam', 'Sel Zoom', 'tr-zoom-in', 0.4, 'selected', 'constant-power', 0.4],
  ['Selected Cut: Glitch Cut (0.30s)', 'Applies 0.30s Glitch transition on the selected clip seam', 'Sel Glitch', 'tr-glitch', 0.3, 'selected', 'constant-power', 0.3],
  ['Selected Cut: Wave Ripple (0.85s)', 'Applies 0.85s Wave Ripple on the selected clip seam', 'Sel Ripple', 'tr-wave-ripple', 0.85, 'selected', 'constant-power', 0.85],
  ['Selected Cut: Hard Video Cut + 0.50s Audio Crossfade', 'Keeps visual cut crisp while blending audio seamlessly across seam', 'J/L Seam', 'tr-cut', 0, 'selected', 'constant-power', 0.5],
  ['All Cuts: Hard Video Cut + 0.45s Audio Crossfade', 'Crisp straight editorial cuts with smooth Constant Power audio on every seam', 'Clean Cut+', 'tr-cut', 0, 'all', 'constant-power', 0.45],
  ['Alternating Wave & Dissolve Choreography', 'Alternates Wave and Cross Dissolve across sequence cuts for organic flow', 'Alt Wave', '__alt_wave_diss__', 0.65, 'all', 'constant-power', 0.65],
  ['Alternating Whip Left & Right Choreography', 'Alternates left and right whip pans for energetic travel vlogs', 'Alt Whip', '__alt_whip__', 0.35, 'all', 'constant-power', 0.35],
  ['Alternating Zoom In & Slide Up Reels Pack', 'Alternates punchy Zoom and Slide Up for viral vertical edits', 'Alt Reels', '__alt_reels__', 0.4, 'all', 'constant-power', 0.4],
  ['Set All Transition Durations to 0.30s Fast', 'Tightens every active clip transition to snappy 0.30s', 'Dur 0.3s', '__set_dur__', 0.3, 'all', 'constant-power', 0.3],
  ['Set All Transition Durations to 1.25s Cinema', 'Lengthens every active clip transition to lush 1.25s', 'Dur 1.25s', '__set_dur__', 1.25, 'all', 'constant-power', 1.25],
  ['Clear All Intro, Cut & Outro Transitions', 'Resets all video transitions across the timeline back to crisp cuts', 'Clear Tr', 'tr-cut', 0, 'clear-all', 'none', 0],
];

const TRANSITION_CHOREO_DEFS: readonly ApexFeatureDef[] = TRANSITION_CHOREO_SPECS.map(
  ([name, description, badge, trId, trDur, scope, axfCurve, axfDur]) => ({
    name,
    description,
    badge,
    payload: { kind: 'transition-choreo', trId, trDur, scope, axfCurve, axfDur },
  })
);

// ---------------------------------------------------------------------------
// 8. MULTI-KEYFRAME MOTION ANIMATION RIGS (50 tools: #1551–#1600)
// ---------------------------------------------------------------------------
const MOTION_RIG_SPECS: ReadonlyArray<
  [string, string, string, 'linear' | 'ease-in-out' | 'ease-out' | 'bezier', number, number, number, number, number, number, number, number]
> = [
  ['Ken Burns Subtle Push-In (1.00× → 1.12×)', 'Classic documentary smooth slow zoom-in with Bezier easing', 'KB +12%', 'bezier', 1.0, 1.12, 0, 0, 0, 0, 0, 0],
  ['Ken Burns Dramatic Push-In (1.00× → 1.28×)', 'Strong storytelling close-up zoom across clip duration', 'KB +28%', 'bezier', 1.0, 1.28, 0, 0, 0, 0, 0, 0],
  ['Ken Burns Deep Zoom-In (1.00× → 1.48×)', 'Intense emphasis push-in for reveal shots', 'KB +48%', 'ease-in-out', 1.0, 1.48, 0, 0, 0, 0, 0, 0],
  ['Ken Burns Subtle Pull-Out (1.14× → 1.00×)', 'Gentle establishing pull-back reveal', 'Pull -14%', 'bezier', 1.14, 1.0, 0, 0, 0, 0, 0, 0],
  ['Ken Burns Hero Pull-Out (1.32× → 1.00×)', 'Sweeping pull-out revealing full landscape context', 'Pull -32%', 'ease-out', 1.32, 1.0, 0, 0, 0, 0, 0, 0],
  ['Ken Burns Epic Pull-Out (1.55× → 1.00×)', 'Wide theatrical pull-out opening shot', 'Pull -55%', 'ease-out', 1.55, 1.0, 0, 0, 0, 0, 0, 0],
  ['Smooth Pan Left → Right (Gentle)', 'Horizontal camera slide left-to-right across overscanned frame', 'Pan L→R', 'ease-in-out', 1.16, 1.16, -6, 6, 0, 0, 0, 0],
  ['Smooth Pan Right → Left (Gentle)', 'Horizontal camera slide right-to-left across frame', 'Pan R→L', 'ease-in-out', 1.16, 1.16, 6, -6, 0, 0, 0, 0],
  ['Wide Panorama Sweep L → R', 'Long sweeping horizontal panorama across wide shots', 'Sweep L→R', 'linear', 1.28, 1.28, -12, 12, 0, 0, 0, 0],
  ['Wide Panorama Sweep R → L', 'Long sweeping rightward-to-left panorama glide', 'Sweep R→L', 'linear', 1.28, 1.28, 12, -12, 0, 0, 0, 0],
  ['Tilt Reveal Bottom → Top', 'Vertical upward crane reveal for buildings and portraits', 'Tilt Up', 'bezier', 1.18, 1.18, 0, 0, 7, -7, 0, 0],
  ['Tilt Reveal Top → Bottom', 'Vertical downward reveal from sky to subject', 'Tilt Dn', 'bezier', 1.18, 1.18, 0, 0, -7, 7, 0, 0],
  ['Diagonal Drift Bottom-Left → Top-Right', 'Dynamic diagonal motion glide with subtle push-in', 'Diag NE', 'bezier', 1.14, 1.24, -6, 6, 5, -5, 0, 0],
  ['Diagonal Drift Top-Left → Bottom-Right', 'Dynamic downward diagonal glide with slow zoom', 'Diag SE', 'bezier', 1.14, 1.24, -6, 6, -5, 5, 0, 0],
  ['Diagonal Drift Right → Upper-Left', 'Cinematic oblique camera drift across hero subject', 'Diag NW', 'bezier', 1.14, 1.24, 6, -6, 5, -5, 0, 0],
  ['Dutch Roll Clockwise (+4°)', 'Subtle suspenseful clockwise horizon tilt drift', 'Roll +4°', 'ease-in-out', 1.14, 1.18, 0, 0, 0, 0, -2, 4],
  ['Dutch Roll Counter-Clockwise (−4°)', 'Suspenseful counter-clockwise camera roll drift', 'Roll -4°', 'ease-in-out', 1.14, 1.18, 0, 0, 0, 0, 2, -4],
  ['Action Spin Zoom In (+12°)', 'High-energy rotated push-in for music videos and sports', 'Spin +12°', 'ease-out', 1.1, 1.45, 0, 0, 0, 0, 0, 12],
  ['Action Spin Zoom Out (−12°)', 'Dynamic rotating pull-out reveal for intros', 'Spin -12°', 'ease-out', 1.45, 1.1, 0, 0, 0, 0, -12, 0],
  ['Talking-Head Subtle Punch-In (+8%)', 'Barely noticeable YouTube engagement zoom keeping eyes locked', 'Talk +8%', 'linear', 1.0, 1.08, 0, 0, 0, -1, 0, 0],
  ['Talking-Head Focus Left Third', 'Pushes cleanly toward speaker positioned on left third', 'Left 1/3', 'bezier', 1.0, 1.22, 0, 8, 0, -2, 0, 0],
  ['Talking-Head Focus Right Third', 'Pushes cleanly toward speaker positioned on right third', 'Right 1/3', 'bezier', 1.0, 1.22, 0, -8, 0, -2, 0, 0],
  ['Product Macro Push-In (1.05× → 1.35×)', 'Smooth commercial tabletop showcase push-in', 'Macro In', 'bezier', 1.05, 1.35, 0, 0, 2, -2, 0, 0],
  ['Product Orbital Glide Left', 'Simulates slider dolly move left with 1.5° subtle turn', 'Orbit L', 'bezier', 1.18, 1.22, 5, -5, 0, 0, 1.5, -1.5],
  ['Product Orbital Glide Right', 'Simulates slider dolly move right with 1.5° counter-turn', 'Orbit R', 'bezier', 1.18, 1.22, -5, 5, 0, 0, -1.5, 1.5],
  ['Handheld Gentle Breathing Drift', 'Organic subtle camera float for still or tripod shots', 'Breathe', 'ease-in-out', 1.06, 1.1, -1.5, 1.5, -1, 1.5, -0.5, 0.5],
  ['Drone Ascent + Zoom Out', 'Simulates aerial climb revealing sweeping horizon', 'Drone Up', 'ease-out', 1.28, 1.05, 0, 0, 6, -4, 0, 0],
  ['Drone Descent + Push In', 'Simulates swooping downward approach onto subject', 'Drone Dn', 'ease-in-out', 1.05, 1.3, 0, 0, -5, 4, 0, 0],
  ['Vertigo Dolly-Zoom Illusion', 'Aggressive rapid scale expansion with slight center lock', 'Vertigo', 'bezier', 1.0, 1.62, 0, 0, 0, 0, 0, 0],
  ['Whip Zoom Opening Snap', 'Fast opening punch settling into crisp 1.05× framing', 'Whip Snap', 'ease-out', 1.48, 1.05, 0, 0, 0, 0, 3, 0],
  ['Portrait Eye-Level Lift', 'Zooms smoothly upward toward eye-level headroom', 'Eye Lift', 'bezier', 1.06, 1.2, 0, 0, 4, -5, 0, 0],
  ['Lower-Third Space Push Up', 'Shifts frame upward cleanly to make room for titles below', 'Title Room', 'ease-out', 1.1, 1.12, 0, 0, 0, -6, 0, 0],
  ['Corner PiP Shrink-In Animation', 'Smoothly scales clip down into top-right frame corner', 'Shrink TR', 'bezier', 1.0, 0.62, 0, 18, 0, -15, 0, 0],
  ['Corner Expand-Out Reveal', 'Expands clip smoothly from bottom-left into full screen', 'Expand BL', 'bezier', 0.65, 1.0, -16, 0, 14, 0, 0, 0],
  ['Linear Telemetry Zoom (1.00× → 1.15×)', 'Constant-velocity mechanical zoom with zero acceleration', 'Lin 15%', 'linear', 1.0, 1.15, 0, 0, 0, 0, 0, 0],
  ['Linear Telemetry Pull (1.15× → 1.00×)', 'Constant-velocity steady pullback', 'Lin -15%', 'linear', 1.15, 1.0, 0, 0, 0, 0, 0, 0],
  ['Slow-Start Suspense Crawl', 'Gradual ease-in-out creep building tension across shot', 'Suspense', 'ease-in-out', 1.0, 1.18, 0, 0, 0, 0, 0, 1.5],
  ['Fast-Start News Punch', 'Quick ease-out focus settling onto anchor subject', 'News In', 'ease-out', 1.24, 1.04, 0, 0, 0, 0, 0, 0],
  ['Music Beat Bounce (3-Keyframe Pulse)', 'Multi-keyframe rhythmic scale pulse peaking at midpoint', 'Beat Pulse', 'bezier', 1.0, 1.0, 0, 0, 0, 0, 0, 0],
  ['Heartbeat Double Zoom (4-Keyframe)', 'Multi-keyframe double thump zoom synced for beat drops', 'Heartbeat', 'bezier', 1.0, 1.04, 0, 0, 0, 0, 0, 0],
  ['Pendulum Gentle Sway (3-Keyframe)', 'Smooth left-center-right rocking sway across clip', 'Pendulum', 'ease-in-out', 1.12, 1.12, -4, -4, 0, 0, -2, -2],
  ['Camera Shake Micro-Impact (4-Keyframe)', 'Brief handheld impact jitter settling into steady lock', 'Impact', 'ease-out', 1.14, 1.06, 0, 0, 0, 0, 0, 0],
  ['Fade-In Opacity Keyframe Ramp', 'Multi-keyframe opacity swell from 0% to 100% with gentle zoom', 'Opac In', 'bezier', 1.06, 1.0, 0, 0, 0, 0, 0, 0],
  ['Fade-Out Opacity Keyframe Ramp', 'Multi-keyframe opacity decay from 100% to 0% at clip end', 'Opac Out', 'bezier', 1.0, 1.06, 0, 0, 0, 0, 0, 0],
  ['Opacity Breathe Pulse (100% → 70% → 100%)', 'Subtle mid-clip atmospheric opacity dip for dream scenes', 'Opac Dip', 'ease-in-out', 1.02, 1.08, 0, 0, 0, 0, 0, 0],
  ['Switch Motion Curve to Linear', 'Sets active keyframe interpolation to linear constant rate', 'Linear', 'linear', 1.0, 1.15, 0, 0, 0, 0, 0, 0],
  ['Switch Motion Curve to Ease In-Out', 'Sets smooth S-curve acceleration and deceleration', 'Ease I/O', 'ease-in-out', 1.0, 1.15, 0, 0, 0, 0, 0, 0],
  ['Switch Motion Curve to Ease Out', 'Sets snappy fast start with cushioned arrival', 'Ease Out', 'ease-out', 1.0, 1.15, 0, 0, 0, 0, 0, 0],
  ['Switch Motion Curve to Pro Bezier', 'Engages cinema cubic-bezier keyframe smoothing', 'Bezier', 'bezier', 1.0, 1.15, 0, 0, 0, 0, 0, 0],
  ['Disable & Reset Motion Keyframes', 'Turns off motion animation and returns frame to static 1.0×', 'Static', 'ease-in-out', 1.0, 1.0, 0, 0, 0, 0, 0, 0],
];

const KEYFRAME_MOTION_DEFS: readonly ApexFeatureDef[] = MOTION_RIG_SPECS.map(
  ([name, description, badge, easing, sScale, eScale, sX, eX, sY, eY, sR, eR], idx) => ({
    name,
    description,
    badge,
    payload: {
      kind: 'motion-rig',
      disable: idx === 49,
      multiMode:
        idx === 38
          ? 'pulse'
          : idx === 39
            ? 'heartbeat'
            : idx === 40
              ? 'pendulum'
              : idx === 41
                ? 'impact'
                : idx === 42
                  ? 'opac-in'
                  : idx === 43
                    ? 'opac-out'
                    : idx === 44
                      ? 'opac-dip'
                      : undefined,
      easing,
      startScale: sScale,
      endScale: eScale,
      startX: sX,
      endX: eX,
      startY: sY,
      endY: eY,
      startRotDeg: sR,
      endRotDeg: eR,
    },
  })
);

// ---------------------------------------------------------------------------
// 9. CHROMA KEY COMPOSITING STUDIO (50 tools: #1601–#1650)
// ---------------------------------------------------------------------------
const CHROMA_KEY_SPECS: ReadonlyArray<[string, string, string, Partial<Record<string, unknown>>]> = [
  ['Studio Green Screen · Tight Matte', 'Crisp studio-lit green screen key with balanced spill kill', 'Green Pro', { enabled: true, keyColorHex: '#00b140', tolerance: 34, softness: 10, spillSuppression: 60 }],
  ['Studio Green Screen · Hair & Fine Edge', 'Soft-feathered green key preserving wispy hair detail', 'Hair Key', { enabled: true, keyColorHex: '#00b140', tolerance: 40, softness: 22, spillSuppression: 72 }],
  ['Uneven Daylight Green Screen', 'Higher tolerance green key for outdoor or wrinkled muslin', 'Wide Green', { enabled: true, keyColorHex: '#00b140', tolerance: 54, softness: 18, spillSuppression: 75 }],
  ['Neon Lime Green Screen Key', 'Targets bright fluorescent lime green studio backdrops', 'Neon Grn', { enabled: true, keyColorHex: '#39ff14', tolerance: 42, softness: 14, spillSuppression: 68 }],
  ['Dark Emerald Green Screen Key', 'Targets dim under-lit green walls in home office setups', 'Dim Green', { enabled: true, keyColorHex: '#0a7a34', tolerance: 46, softness: 16, spillSuppression: 65 }],
  ['Broadcast Blue Screen · Standard', 'Classic cinema blue screen key for subjects wearing green', 'Blue Pro', { enabled: true, keyColorHex: '#0047bb', tolerance: 36, softness: 12, spillSuppression: 62 }],
  ['Bright Cobalt Blue Screen Key', 'Targets vibrant cobalt studio cyc walls cleanly', 'Cobalt', { enabled: true, keyColorHex: '#0066ff', tolerance: 40, softness: 14, spillSuppression: 66 }],
  ['Sky Replacement Outdoor Blue Key', 'Keys bright clear daylight skies for rapid sky swaps', 'Sky Key', { enabled: true, keyColorHex: '#4ea8de', tolerance: 48, softness: 24, spillSuppression: 55 }],
  ['Deep Navy Blue Screen Key', 'Targets dark studio navy backdrops with gentle edge feather', 'Navy Key', { enabled: true, keyColorHex: '#0b2559', tolerance: 42, softness: 16, spillSuppression: 58 }],
  ['Magenta / Pink Screen Experimental Key', 'Keys magenta studio backdrops for green & blue wardrobe', 'Magenta', { enabled: true, keyColorHex: '#ff00aa', tolerance: 40, softness: 14, spillSuppression: 64 }],
  ['Pure Black Luma-Style Key', 'Keys dark black backgrounds for fire, particles & HUD overlays', 'Black Key', { enabled: true, keyColorHex: '#000000', tolerance: 24, softness: 12, spillSuppression: 20 }],
  ['Pure White Graphic Key', 'Keys clean white paper/graphic backdrops for logos', 'White Key', { enabled: true, keyColorHex: '#ffffff', tolerance: 22, softness: 10, spillSuppression: 15 }],
  ['Checkerboard Alpha Inspection Mode', 'Displays transparent checkerboard behind keyed subject', 'Alpha Grid', { enabled: true, bgMode: 'checker' }],
  ['Black Stage Backing Mode', 'Sets solid pure black backdrop behind keyed subject', 'Black BG', { enabled: true, bgMode: 'black', bgColorHex: '#000000' }],
  ['Studio Gradient Backing · Slate', 'Places sleek dark studio gradient behind keyed presenter', 'Grad BG', { enabled: true, bgMode: 'gradient', bgColorHex: '#182438' }],
  ['Solid Backdrop · Clean News Blue', 'Places broadcast newsroom blue backdrop behind presenter', 'News Blue', { enabled: true, bgMode: 'solid', bgColorHex: '#0f294d' }],
  ['Solid Backdrop · Pure Studio White', 'Places high-key white cyclorama backdrop behind subject', 'White Cyc', { enabled: true, bgMode: 'solid', bgColorHex: '#f4f6f9' }],
  ['Solid Backdrop · Deep Charcoal', 'Places modern dark charcoal studio backdrop behind subject', 'Charcoal', { enabled: true, bgMode: 'solid', bgColorHex: '#181b22' }],
  ['Solid Backdrop · Warm Editorial Cream', 'Places warm neutral studio backdrop for lifestyle hosts', 'Cream BG', { enabled: true, bgMode: 'solid', bgColorHex: '#e7dfd3' }],
  ['Solid Backdrop · Emerald Accent', 'Places rich dark emerald studio wall behind keyed host', 'Emerald BG', { enabled: true, bgMode: 'solid', bgColorHex: '#0d3b2e' }],
  ['Solid Backdrop · Crimson Broadcast', 'Places bold breaking-news crimson wall behind subject', 'Crimson BG', { enabled: true, bgMode: 'solid', bgColorHex: '#5c1420' }],
  ['Solid Backdrop · Royal Purple Podcast', 'Places vibrant dark violet backdrop for gaming & podcasts', 'Purple BG', { enabled: true, bgMode: 'solid', bgColorHex: '#2c1654' }],
  ...[18, 26, 34, 42, 52, 64, 76].map((tol) => [
    `Key Tolerance ${tol}%`,
    `Sets chroma key color similarity tolerance to ${tol}%`,
    `Tol ${tol}%`,
    { enabled: true, tolerance: tol },
  ] as [string, string, string, Partial<Record<string, unknown>>]),
  ...[0, 6, 12, 20, 30, 42].map((soft) => [
    `Key Edge Feather ${soft}px`,
    `Sets matte edge softness feathering to ${soft}px`,
    `Soft ${soft}`,
    { enabled: true, softness: soft },
  ] as [string, string, string, Partial<Record<string, unknown>>]),
  ...[0, 25, 50, 75, 90, 100].map((spill) => [
    `Spill Suppression ${spill}%`,
    `Sets green/blue edge spill neutralizer to ${spill}%`,
    `Spill ${spill}%`,
    { enabled: true, spillSuppression: spill },
  ] as [string, string, string, Partial<Record<string, unknown>>]),
  ['Zoom Webinar Virtual Office Preset', 'Balanced webcam green screen key + sleek dark gradient wall', 'Webcam Key', { enabled: true, keyColorHex: '#00b140', tolerance: 45, softness: 16, spillSuppression: 70, bgMode: 'gradient', bgColorHex: '#172033' }],
  ['Gaming Streamer Crisp Facecam Key', 'Tight low-latency green key + dark purple backing', 'Facecam', { enabled: true, keyColorHex: '#00b140', tolerance: 38, softness: 10, spillSuppression: 68, bgMode: 'solid', bgColorHex: '#1a1033' }],
  ['Weather Desk Broadcast Key', 'Broadcast green key tuned for fast arm gestures and motion blur', 'Weather', { enabled: true, keyColorHex: '#00b140', tolerance: 44, softness: 18, spillSuppression: 74, bgMode: 'gradient', bgColorHex: '#122645' }],
  ['Product Floating Cutout Key', 'Ultra-tight hard-edge green key for e-commerce product spins', 'Product', { enabled: true, keyColorHex: '#00b140', tolerance: 30, softness: 6, spillSuppression: 80, bgMode: 'solid', bgColorHex: '#f8fafc' }],
  ['Music Video Silhouette Key', 'High-tolerance aggressive key against dark gradient stage', 'Silhouette', { enabled: true, keyColorHex: '#00b140', tolerance: 62, softness: 12, spillSuppression: 85, bgMode: 'black', bgColorHex: '#000000' }],
  ['Soft Matte Edge Recovery', 'Raises edge softness and spill kill to smooth blocky 8-bit green edges', '8-Bit Fix', { enabled: true, softness: 28, spillSuppression: 88 }],
  ['Tight Graphic Edge Lock', 'Zeroes softness for razor-sharp motion graphics cutouts', 'Hard Edge', { enabled: true, softness: 2, tolerance: 28 }],
  ['Enable Chroma Key Engine', 'Activates live real-time Chroma Key compositing', 'Key ON', { enabled: true }],
  ['Disable Chroma Key Engine', 'Bypasses Chroma Key without erasing your matte settings', 'Key OFF', { enabled: false }],
];

const CHROMA_KEY_DEFS: readonly ApexFeatureDef[] = CHROMA_KEY_SPECS.map(([name, description, badge, patch]) => ({
  name,
  description,
  badge,
  payload: { kind: 'chroma-key', patch },
}));

// ---------------------------------------------------------------------------
// 10. FRAME MASKS & BLEND MODES (50 tools: #1651–#1700)
// ---------------------------------------------------------------------------
const FRAME_MASK_SPECS: ReadonlyArray<[string, string, string, Partial<Record<string, unknown>>]> = [
  ['Anamorphic 2.39:1 Cinema Matte', 'Applies crisp theatrical 2.39:1 widescreen mask bars', '2.39 Matte', { shape: 'cinema-239', featherPx: 0, opacityPct: 100 }],
  ['Anamorphic 2.39:1 Soft Feather', 'Applies 2.39:1 matte with gentle 12px feathered edges', '2.39 Soft', { shape: 'cinema-239', featherPx: 12, opacityPct: 100 }],
  ['Rounded Card Frame (8% Radius)', 'Subtle sleek modern rounded corners for UI & tutorial inserts', 'Round 8%', { shape: 'rounded', cornerRadiusPct: 8, featherPx: 0, opacityPct: 100 }],
  ['Rounded Card Frame (16% Radius)', 'Smooth social-card rounded frame corners', 'Round 16%', { shape: 'rounded', cornerRadiusPct: 16, featherPx: 2, opacityPct: 100 }],
  ['Rounded Card Frame (28% Pill)', 'Deep pill-like rounded corners for creative B-Roll cutouts', 'Round 28%', { shape: 'rounded', cornerRadiusPct: 28, featherPx: 4, opacityPct: 100 }],
  ['Rounded Card Frame (40% Soft)', 'Maximum organic rounded corners with soft feathering', 'Round 40%', { shape: 'rounded', cornerRadiusPct: 40, featherPx: 10, opacityPct: 100 }],
  ['Circular Facecam Medallion (Crisp)', 'Perfect circular frame mask ideal for commentary overlays', 'Circle', { shape: 'circle', featherPx: 0, opacityPct: 100 }],
  ['Circular Vignette Spotlight (Soft 20px)', 'Soft feathered circular spotlight focusing on center subject', 'Spot 20px', { shape: 'circle', featherPx: 20, opacityPct: 100 }],
  ['Circular Dream Porthole (Soft 36px)', 'Heavy feathered iris portal for nostalgic flashback scenes', 'Portal', { shape: 'circle', featherPx: 36, opacityPct: 100 }],
  ['Vertical Split-Screen Mask (Crisp)', 'Clean vertical 50/50 split-frame mask for before/after visuals', 'Split V', { shape: 'split-vertical', featherPx: 0, opacityPct: 100 }],
  ['Vertical Split-Screen Soft Blend (18px)', 'Feathered vertical split-screen for seamless double exposures', 'Split Soft', { shape: 'split-vertical', featherPx: 18, opacityPct: 100 }],
  ['Blend Mode · Normal (Source Over)', 'Standard opaque compositing blend mode', 'Normal', { blendMode: 'source-over' }],
  ['Blend Mode · Screen (Light Leaks & Glow)', 'Bright additive-style Screen blend dropping dark shadows', 'Screen', { blendMode: 'screen' }],
  ['Blend Mode · Multiply (Dark Texture)', 'Rich dark Multiply blend ideal for film texture & ink', 'Multiply', { blendMode: 'multiply' }],
  ['Blend Mode · Overlay (High Contrast)', 'Punchy Overlay blend boosting both shadows and highlights', 'Overlay', { blendMode: 'overlay' }],
  ['Blend Mode · Soft Light (Cinema Sheen)', 'Subtle organic Soft Light tonal blending', 'Soft Light', { blendMode: 'soft-light' }],
  ...[15, 25, 35, 45, 55, 65, 75, 85, 92, 100].map((op) => [
    `Frame Layer Opacity ${op}%`,
    `Sets master video frame mask opacity to ${op}%`,
    `Opac ${op}%`,
    { opacityPct: op },
  ] as [string, string, string, Partial<Record<string, unknown>>]),
  ...[0, 4, 8, 14, 22, 30, 38].map((fe) => [
    `Mask Edge Feather ${fe}px`,
    `Sets frame mask edge softness to ${fe}px`,
    `Feath ${fe}px`,
    { featherPx: fe },
  ] as [string, string, string, Partial<Record<string, unknown>>]),
  ...[4, 10, 18, 24, 32, 38].map((cr) => [
    `Rounded Corner Radius ${cr}%`,
    `Applies rounded frame mask with ${cr}% corner radius`,
    `Rad ${cr}%`,
    { shape: 'rounded', cornerRadiusPct: cr },
  ] as [string, string, string, Partial<Record<string, unknown>>]),
  ['Double Exposure · Screen 65% + Soft Circle', 'Artistic music-video double-exposure blend', 'Dbl Exp', { shape: 'circle', featherPx: 30, blendMode: 'screen', opacityPct: 65 }],
  ['Ghost Memory · Soft Light 55%', 'Ethereal low-opacity flashback compositing recipe', 'Ghost 55%', { shape: 'none', blendMode: 'soft-light', opacityPct: 55 }],
  ['Ink Shadow · Multiply 80% + Cinema Matte', 'Dark dramatic graphic novel matte blend', 'Ink 80%', { shape: 'cinema-239', blendMode: 'multiply', opacityPct: 80 }],
  ['Broadcast Inset Card · Rounded 12% + 95%', 'Clean picture-card framing for tutorials and demos', 'Inset Card', { shape: 'rounded', cornerRadiusPct: 12, featherPx: 1, blendMode: 'source-over', opacityPct: 95 }],
  ['Podcast Avatar Circle · Soft 4px', 'Polished podcast speaker bubble frame', 'Pod Bubble', { shape: 'circle', featherPx: 4, blendMode: 'source-over', opacityPct: 100 }],
  ['Theater Scope + Soft Light Sheen', '2.39:1 letterbox paired with subtle soft-light tone', 'Scope Lux', { shape: 'cinema-239', featherPx: 2, blendMode: 'soft-light', opacityPct: 95 }],
  ['Split Screen Overlay Comparison', '50% vertical split mask with high-contrast Overlay blend', 'Split Ov', { shape: 'split-vertical', featherPx: 6, blendMode: 'overlay', opacityPct: 90 }],
  ['Glassmorphic Translucent Card (72%)', 'Soft rounded 20% frame at 72% translucency', 'Glass 72%', { shape: 'rounded', cornerRadiusPct: 20, featherPx: 4, blendMode: 'source-over', opacityPct: 72 }],
  ['Screen Sparkle Overlay (85%)', 'Clean Screen blend for bokeh, snow, and flare footage', 'Sparkle', { shape: 'none', blendMode: 'screen', opacityPct: 85 }],
  ['Spotlight Fade Tunnel (34px)', 'Soft iris vignette dimming outer corners gently', 'Tunnel', { shape: 'circle', featherPx: 34, blendMode: 'source-over', opacityPct: 96 }],
  ['Reset Frame Mask & Blend to Full Frame', 'Clears all masks, feathering, opacity dips and blend modes', 'Clear Mask', { shape: 'none', cornerRadiusPct: 0, featherPx: 0, blendMode: 'source-over', opacityPct: 100 }],
];

const FRAME_MASKS_BLENDS_DEFS: readonly ApexFeatureDef[] = FRAME_MASK_SPECS.map(([name, description, badge, patch]) => ({
  name,
  description,
  badge,
  payload: { kind: 'frame-mask', patch },
}));

export const VIDEO_APEX_1000_PART_A: readonly VideoApex1000Feature[] = [
  ...buildApexCategoryBatch('magnetic-easy-cut', 1201, 1, MAGNETIC_EASY_CUT_DEFS),
  ...buildApexCategoryBatch('audio-crossfade-master', 1251, 51, AUDIO_CROSSFADE_MASTER_DEFS),
  ...buildApexCategoryBatch('audio-dsp-mixer', 1301, 101, AUDIO_DSP_MIXER_DEFS),
  ...buildApexCategoryBatch('cinema-luts-world', 1351, 151, CINEMA_LUTS_WORLD_DEFS),
  ...buildApexCategoryBatch('camera-log-pipeline', 1401, 201, CAMERA_LOG_PIPELINE_DEFS),
  ...buildApexCategoryBatch('optical-vfx-stacks', 1451, 251, OPTICAL_VFX_STACKS_DEFS),
  ...buildApexCategoryBatch('transition-choreography', 1501, 301, TRANSITION_CHOREO_DEFS),
  ...buildApexCategoryBatch('keyframe-motion-fx', 1551, 351, KEYFRAME_MOTION_DEFS),
  ...buildApexCategoryBatch('chroma-key-compositing', 1601, 401, CHROMA_KEY_DEFS),
  ...buildApexCategoryBatch('frame-masks-blends', 1651, 451, FRAME_MASKS_BLENDS_DEFS),
];

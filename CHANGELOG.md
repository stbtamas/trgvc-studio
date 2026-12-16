# Changelog

All notable changes to **TRGVC Studio** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.4.1] - 2026-12-15

### Fixed
- **Reliable Windows Startup After GitHub Updates**:
  - **Install-Dir Lock Prevention**: Moved Electron runtime logs (`desktop-server-*.log`, `desktop-crash.log`, `updater.log`) into `%APPDATA%/TRGVC Studio/logs` so open log handles never collide with NSIS directory replacement during silent upgrades.
  - **Hardened Update Watchdog & Relaunch Verification**: Updated `trgvc-apply-update.ps1`, `windowsInstallerKit.ts`, and `windows/update.ps1` to wait for all Electron GPU/Renderer/Utility child processes and elevated NSIS sub-processes to exit, fix unquoted `/D=` argument handling, resolve the upgraded `TRGVC Studio.exe` via install path or uninstall registry, and actively verify + relaunch a fresh post-update instance.
  - **Post-Update Boot Resilience**: Added `--updated` single-instance lock retry, synchronous backend shutdown before update handoff, `did-fail-load` retry + splash timeout fallback, and one-time stale Workbox Service Worker cache clearing on version bumps (preserving Firebase Auth login and saved projects).
  - **GitHub Actions CI Boot Verification**: Added an automated `Verify packaged Windows app & embedded server boot` smoke test on `windows-latest` before publishing `setup.exe`.
- **Seamless 44px Top Bar & Zero Caption-Button Overlap**:
  - Matched both the Start Hub and Studio headers to an exact `44px` (`h-11`) height with a transparent native Windows `titleBarOverlay` (`#00000000`), `156px` right safe-area clearance, and full titlebar drag regions (`trgvc-drag-region`) so Windows Minimize/Maximize/Close controls never overlap text or buttons.
  - Eliminated the empty Start Hub header void by centering the `Quick Search (Ctrl+K)` command bar in the top bar alongside clean ghost `Projects`, `Tools`, and theme controls.
- **Dedicated Workstation Placement for Profile & Sign-In**:
  - Moved Profile / Sign-In off the crowded top-right corner into a dedicated **Creator Profile** card on the Start Hub hero row and a **bottom-left Avatar & Account Popover** pinned to the `StudioToolRail` across all 6 editing workspaces (with mobile fallback preserved on narrow screens).

---

## [2.4.0] - 2026-12-15

### Added
- **Next-Generation Obsidian-Carbon Dark Workstation Redesign Across Every Mode**:
  - **Unified Obsidian-Carbon Token Architecture (`src/index.css`)**: Established a calm 60–30–10 neutral-first surface system (`--studio-bg`, `--studio-stage-well`, `--studio-panel`, `--studio-panel-header`, `--studio-elevated`, `--studio-hover`, `--studio-border`) with focused **Studio Cobalt (`#3b82f6`)** focal accents, `tabular-nums` monospace telemetry, modern `6px` pill scrollbars, and translucent blurred modal shells (`.studio-dialog-backdrop` / `.studio-dialog-panel`).
  - **Redesigned Start Hub**: Clean hero heading, symmetric 3×2 grid of all 6 creative studios (**Video Editor**, **Song Visualizer**, **Audio Studio** with direct `Open Album Creator` link, **Photo Darkroom**, **AI Creative Lab**, **Export Studio**), inline `Quick Search... Ctrl+K` pill, 6 instant surface theme swatches, **Quick Start Formats** 4-card strip (*YouTube Widescreen 16:9*, *Reels / TikTok / Shorts 9:16*, *Square Visualizer 1:1*, *New Album Package*), and a quiet utility footer.
  - **First-Class Left Studio Rail (`68px`) & 3-Zone Top Header**: Promoted **Song Visualizer** to its own dedicated workspace alongside `Home`, `Video`, `Audio`, `Photo`, `AI Lab`, and `Export`, paired with a streamlined `TRGVC > Active Studio` breadcrumb header, centered `Ctrl+K` Command Palette search bar, and single high-contrast `Export` CTA.
  - **Mode-by-Mode Dark Workstation Modernization**: Unified surface hierarchy, rounded geometry (`rounded-md` / `rounded-lg` / `rounded-xl` / `rounded-2xl`), high-contrast white-on-Cobalt CTAs, and crisp hairline dividers across **Video Editor**, **Song Visualizer**, **Audio Mastering**, **Album Creator**, **Photo Darkroom**, **AI Creative Lab**, **Export Studio**, and all popovers/modals.
- **Refreshed `1440×900` Documentation & Studio Guide Screenshots**:
  - Captured brand-new high-resolution screenshots of all 8 modernized modes in `docs/screenshots/` (`01-start-hub.png` through `08-export-studio.png`) and updated all 6 `public/promo/` showcase images used by OpenGraph metadata and the built-in Studio Guide.
- **Design System Documentation (`docs/DESIGN_SYSTEM.md`)**:
  - Added a dedicated architecture guide covering the Obsidian-Carbon semantic token table, unified shell specification, typography/geometry standards, and per-mode layout contracts.

### Changed & Cleaned
- **Codebase & Legacy Asset Cleanup**:
  - Replaced 950+ legacy hardcoded neon-cyan/magenta and mismatched dark hex colors across 65 component files with semantic `--studio-*` variables, removing legacy CSS override hacks from `src/index.css`.
  - Removed confirmed unreferenced legacy source files (`src/utils/waveform.ts`) and obsolete legacy screenshot assets from `public/assets/aistudio/`.
  - Pruned dead code, unused state hooks, unused helper generators (including a dead 160-line procedural canvas fallback in `PictureEditorWorkspace.tsx`), and 80+ unused icon/type/utility imports across `App.tsx`, `useStudioModals.ts`, `InspectorSidebar.tsx`, `VideoEditorModal.tsx`, `ExportModal.tsx`, `AIStudioSuiteModal.tsx`, `VideoSequenceExportView.tsx`, `LyricsPanel.tsx`, and `studioMega400.ts`.

### Fixed
- **Video Editor Timeline Toolbar Fit (`1440px`)**: Tightened toolbar spacing so `Magnetic` and all NLE controls fit cleanly without right-edge clipping at standard desktop viewports.
- **Song Visualizer `Beat Grid` Theme Parity**: Replaced the legacy magenta active border on `Beat Grid` with the unified Studio Cobalt accent token.
- **Export Studio Inline Footer & Memory Guard Telemetry**: Removed the redundant `Close` button when Export Studio is rendered inline and wrapped Memory Guard worker/ring telemetry cleanly so metrics never truncate mid-label.

---

## [2.3.5] - 2026-12-15

### Fixed
- **Full Song Length Preserved for All Album Tracks (Fixed 3:00 Truncation After Song 2)**:
  - **All-Track Probing**: Replaced the 80 MB single-batch probe cutoff (which stopped probing after ~2 lossless WAV/FLAC songs and left tracks 3+ at the 180s = `03:00` fallback) with instant zero-upload browser `<audio>` duration reading for every track plus chunked server `ffprobe` batches across the entire album.
  - **Untrimmed Full-Length FFmpeg Export**: Server-side Album Batch export now probes each uploaded file's real duration via `ffprobe` and omits `-ss` / `-t` truncation arguments whenever a song is untrimmed, guaranteeing every song exports at its true full length in `WAV`, `FLAC`, `MP3`, `M4A`, `OGG`, `album.m3u8`, `album.cue`, and `album-catalog.csv`.
- **100% AI Provenance & Metadata Removal**:
  - **Bitexact Container & Stream Scrubbing**: Hardened FFmpeg deep scrubbing with `-map_metadata -1`, `-map_metadata:s:a -1`, `-map_chapters -1`, `-fflags +bitexact`, `-flags:a +bitexact`, explicit blanking of `encoder`/`encoded_by`/`software`, MP3 `-write_id3v1 0 -write_xing 0`, and WAV `-write_bext 0`, plus expanded AI tag detection (`Suno`, `Udio`, `Lyria`, `SynthID`, `AudioCraft`, `C2PA`, `bext`/`iXML`/`c2pa` WAV chunks, prompts, seeds, and generation UUIDs).
  - **Clean Bundle Manifests**: Removed internal studio/scrub references from exported `album-metadata.json` so exported bundles contain zero AI-generation or scrubbing traces.
- **Reliable Windows In-Place Auto-Updater & CI Release Publishing**:
  - **Windows CI Build Fix**: Guarded the FFmpeg deep-scrub unit test when `ffmpeg`/`ffprobe` are not installed on Windows CI runners so automated GitHub Releases (`setup.exe` + `SHA256SUMS.txt`) build and publish reliably.
  - **Hardened In-Place Update Watchdog**: Replaced direct Node-quoted NSIS spawning with a detached PowerShell updater watchdog that waits for `TRGVC Studio.exe` and its embedded server to release all file locks before installing, passes `/D=<installDir>` verbatim and unquoted (required by NSIS for paths with spaces), falls back to the interactive installer if silent mode returns a non-zero exit code, and guarantees `TRGVC Studio.exe` relaunches automatically into the new version.

### Added
- **1-Click `Reset All Metadata` (Complete Wipe + Deep AI Scrub)**: Clears all album and per-song metadata fields, strips AI filename suffixes (`_v4`, `[suno]`, UUID hashes), resets Genre to blank, and arms 100% bitexact Deep AI Wipe on export.
- **Full Album Song Ordering Controls**:
  - **Direct Track Position Picker (`01..N`)**: Choose the exact album slot for any song directly from its row dropdown.
  - **Drag-and-Drop Reordering**: Drag any song row by its grip handle to reorder your tracklist smoothly.
  - **Quick Sort Dropdown (`Order…`)**: Instantly sort songs by **Title A → Z**, **Title Z → A**, **Shortest First**, **Longest First**, **By Filename**, or **Reverse Order**, with automatic `1..N` renumbering across exports.
- **Copy Artist, Composer, Producer & Lyricist Across Every Song (Zero Repetitive Typing)**:
  - Added shared **Default Composer**, **Default Producer**, and **Default Lyricist** fields in Album Release Metadata (`Apply to All Songs`).
  - Added a 1-click **`Copy Artist, Composer, Producer & Lyricist to All N Songs`** button plus individual **`Copy to all`** buttons on **Artist**, **Composer**, **Producer**, and **Lyricist** inside `Song Tags`.

---

## [2.3.4] - 2026-12-14

### Added
- **Redesigned Categorized Visualizer Workspace (6 Categories + Live Quick Search)**:
  - **Clean 6-Category Inspector**: Rebuilt the Visualizer sidebar into **6 focused categories** (`Templates`, `Stage`, `Effects`, `Audio`, `Lyrics`, `Presets`) with flat hairline dividers (eliminating nested cards-within-cards), subtle modified dots, and a streamlined **Stage Preview** header.
  - **Live Quick Search**: Type any keyword (such as `halo`, `glow`, `fade`, `progress`, or `bass`) at the top of the Visualizer sidebar to jump straight to matching templates and controls.
- **Categorized 21-Template Browser & 3 New Modern Studio Visualizers**:
  - **Instant Category Filters**: Browse all 21 templates right at the top of `Templates` filtered by **`All`**, **`Circular`**, **`Spectrum`**, **`Waves`**, and **`3D`**.
  - **3 New Templates**: Added **`Mirror Horizon`** (symmetric mirrored spectrum with luminous horizon reflection), **`Liquid Halo`** (smooth organic double-ring aura ideal around center logos or artwork), and **`Broadcast VU`** (clean segmented studio LED equalizer bars with peak-hold caps).
- **Opening Flash Guard, Smooth Video Intro/Outro Fades & 1-Click Clean Look**:
  - **Opening Flash Guard (ON by Default)**: Eliminates the harsh opening flash/glow burst on frame 0 across live playback and every video export.
  - **Smooth Video Intro Fade-In (`0–4s`) & Outro Fade-Out (`0–5s`)**: Cinema-grade black fade-in and fade-out curves rendered identically in live preview, WebCodecs/Worker export, batch export, and server FFmpeg export.
  - **1-Click `Apply Clean Look (No Flash / No Bloom)`**: Instantly resets beat flash, bloom, strobe, and chromatic overlay for a crisp, broadcast-clean studio video.
- **Built-in Music Progress Bar Overlay (Live & Exported)**:
  - Choose **`Off`**, **`Minimal Line`**, **`Glow Pill`**, or **`Timecode`** progress bars anchored to the **Bottom** or **Top** edge with optional `0:00 / 3:45` timecodes—rendered live on stage and baked cleanly into every exported video.

### Fixed
- **Opening Flash / Glow Burst at Start of Every Visualizer Video**: Fixed `beatDetector` firing a false frame-0 BPM latch (`<280ms`) and un-warmed transient kick spikes (`<350ms`), and smoothly attenuated opening ambient center glow, beat pulse, glow bloom, and strobe flashes over the first `0.75s`.
- **Cluttered Visualizer Layout**: Consolidated scattered controls, removed nested box-in-box cards, and shortened section headers so titles and controls stay crisp and untruncated.

---

## [2.3.3] - 2026-12-13

### Added
- **Complete Timeline Audio, Multi-Video Audio & Picture Overlay Collection (`videoExportMediaCollector`)**:
  - **Resilient 6-Stage Added Audio Resolution**: Every audio clip on `A2`, `A3`, and higher lanes is now resolved across direct asset ID, filename match, Studio master audio, videos placed on audio lanes, live `blob:`/`data:` URLs, and 48 kHz stereo WAV synthesis for demo ambient clips across direct Video Editor export and Unified Export Studio (single & batch render queue).
  - **Embedded `V2 / V3 / V4+` Overlay Video Audio Mixing**: Visible, unmuted overlay videos on `V2`, `V3`, and higher video tracks now have their embedded audio probed and mixed cleanly alongside `A1` and `A2/A3+` clips while honoring Audio Mix Mode (`Original + Added Audio`, `Added Audio Only`, `Original Only`), Mute, Solo, and track gain.
  - **Isolated FFmpeg Inputs for Split Audio Clips**: Every audible timeline clip (including multiple split/trimmed cuts from the same audio file) now receives its own dedicated FFmpeg `-i` stream with duration-safe `atrim` clamping to eliminate shared-stream EOF dropouts.
  - **Full Timeline Visual FX & Graphics FFmpeg Export**: Expanded server-side FFmpeg timeline compositing to render **Picture Overlays (`P1+`, `V2/V3` images with PNG alpha)**, **RGB Tone Curves**, **Chroma Key**, **Horizon Level Tilt**, **Frame Masks**, **Cinema Letterbox/Pillarbox Matte**, **`T1` Titles & Global Title Overlays**, **Captions Burn-In**, and **Channel Bug Watermarks** in addition to **`V1/V2/V3+` video overlays**, **`V1` Free Move/Resize**, **3-Way Color Wheels**, and **`FX · Gauss`**.

### Fixed
- **Added Audio, Multi-Video & FX Missing After Returning from Export Studio**: Fixed stale `pendingVideoExportJob` snapshots in Export Studio masking edits made after switching back to the Video Editor; Export Studio now stays live-synced with every timeline change.
- **Studio Replacement Audio Dropping `A2 / A3+` Audio Lanes**: Removed the server-side skip condition that bypassed the Multi-Track Audio Mix pass whenever Studio replacement audio was active, so added `A2/A3+` audio and overlay video audio always mix together with replacement `A1` audio.
- **Title, Caption & Watermark Apostrophe Export Errors**: Hardened FFmpeg `drawtext` text escaping so apostrophes in titles, burned-in captions, and watermarks never break filtergraph quoting.

---

## [2.3.2] - 2026-12-13

### Added
- **3+ Video Lanes & 3+ Audio Lanes by Default (Expandable up to `V8` / `A8`)**:
  - **Immediate Multi-Layer Timeline Ready on Launch**: The Video Editor timeline now starts with **3 Video lanes** (`V3 · Video Layer 3`, `V2 · Overlay / B-Roll`, `V1 · Main Video`) and **3 Audio lanes** (`A1 · Master Audio`, `A2 · Music / SFX`, `A3 · Voice / Foley`) alongside `T1 · Titles & Graphics` and `FX · Gauss`, with dynamic expansion raised from 6 to **8 tracks per kind** (`V1–V8`, `P1–P8`, `A1–A8`).
  - **Simultaneous 3-Video Live Playback & `V3` Layer Blur Targeting**: Added a dedicated `V3` overlay video deck alongside `V1` and `V2` so three uploaded videos play back synchronized in real time on the Program Monitor, and expanded `FX · Gauss` layer targeting to **`V1 Main`**, **`V2 Layer`**, **`V3 Layer`**, and **`All Layers`** (with `V1 / V2 / V3 / ALL` timeline badges).
- **Complete End-to-End Timeline FX & Multi-Layer FFmpeg Export**:
  - **Decoupled FFmpeg Timeline FX Compositor (`videoTimelineFxFfmpeg`)**: Exports now composite every active timeline effect in exact Program Monitor order—**3-Way Color Wheels** (`colorbalance` + `eq`), **`V1` Free Move & Resize** (`frameXPct / frameYPct / frameWidthPct / frameHeightPct`, including off-canvas and oversized framing), **`V1` Gaussian Blur** (keeping overlays sharp), **`V2` / `V3` / `V4+` Multi-Video Overlays** (strict Z-order, PiP/Split/Full/Free layout, opacity, trim offset, track visibility, plus per-layer `V2` & `V3` Gaussian Blurs), and **`All Layers` Adjustment Gaussian Blur**.
  - **True Elliptical Alpha Masks & Export Studio FX Sync**: Upgraded elliptical Gaussian blur export to native FFmpeg YUVA alpha masking (`geq`), synced `gaussianBlurs`, `brollClips`, `colorWheels`, and track visibility into **Unified Export Studio** (both direct export and Batch Render Queue), and added an active **FX & Overlay counter** to the Export Studio sequence summary.

### Fixed
- **Timeline FX & Multi-Video Overlays Not Exporting**: Fixed Unified Export Studio omitting `gaussianBlurs`, `brollClips`, and `colorWheels` from export payloads, and fixed the FFmpeg backend previously skipping single-clip FX, ignoring `V2/V3` video overlays, skipping `V2/V3`-targeted Gaussian blurs, and dropping `V1` free move/resize transforms.
- **Directional & Elliptical Gaussian Blur FFmpeg Compatibility**: Clamped inactive directional blur axes to `0.01` sigma and ensured clean `format=yuv420p` output normalization after alpha operations for universal NVENC/AMF/QSV/CPU compatibility.
- **Cloud Firestore `[code=unavailable]` Connection Reliability**: Switched Firestore initialization to `initializeFirestore` with `experimentalForceLongPolling: true`, added offline-safe deferral and automatic recovery on reconnect so firewall/proxy environments sync reliably without transient error banners.

---

## [2.3.1] - 2026-12-12

### Added
- **Seamless In-Place Windows Desktop Updates (No Reinstall, Keep Login Profile & Icon)**:
  - **1-Click `Update & Restart`**: In-app GitHub updates on Windows now run silently in place (`/S --updated --force-run /D=<installDir>`) with automatic UAC elevation fallback for protected folders—no manual setup wizard, plus an optional **Full Installer Wizard** button if you ever want to change folders.
  - **Persistent Sign-In & Profile Preservation**: Stopped clearing Electron `localstorage` and `indexdb` (Firebase Auth tokens and studio preferences) on app close, added localhost port `3000` retry stabilization across restarts so your auth origin never shifts, and added NSIS pre-upgrade profile backup/restore (`customInit` / `customInstall`) with an `${IfNot} ${isUpdated}` uninstall guard so upgrades from both older and new builds never wipe your profile, `.env`, or settings.
  - **Preserved Desktop & Taskbar Icon Placement**: Switched NSIS `createDesktopShortcut` from `always` to `true`, set `deleteAppDataOnUninstall: false`, guarded Desktop shortcut recreation in `windows/install.ps1` when it already targets `TRGVC Studio.exe`, and upgraded `windows/update.ps1` to support silent in-place NSIS `.exe` upgrades.
- **Premiere-Style Gaussian Blur (`FX · Gauss`), Dual-Video Playback & Free On-Monitor Move/Resize**:
  - **Dedicated `FX · Gauss` Timeline Lane**: Apply Gaussian Blur across the **Full Video Length** or any **Portion on Timeline** (`Add Portion`, movable, edge-trimmable, Razor/`Ctrl+K` splittable, `Ctrl+D` duplicatable, and Delete-removable).
  - **Multi-Video Layer Targeting & Directional Blur**: When working with 2 videos on the timeline, target **V1 Main**, **V2 Overlay**, or **All Layers** independently (e.g., blur V1 background while keeping V2 crisp, or blur V2 only) with Blurriness (`0–100 px`), Blur Dimensions (`Horizontal & Vertical`, `Horizontal Only`, `Vertical Only`), and Full Frame or draggable/resizable **Portion Box / Portion Ellipse** masks with Mask Feather and Invert Mask—rendered live on the Program Monitor and exported frame-accurately via FFmpeg `gblur` (`enable='between(t,...)'` + optional mask).
  - **Interactive Free Move & Resize on Program Monitor (`MonitorTransformOverlay`)**: Drag and resize **V1 Main clips**, **V2/V3/P1 Overlays** (`Free Transform` layout), and **Gaussian Blur Masks** directly on the Program Monitor with 8 unclipped corner/edge handles, `Shift` proportional resize lock, center-snap alignment guides, floating dimension/position HUD with Reset, and live dual-video (`V1` + `V2`) synchronized playback.
- **Video Editor Free Multi-Track Audio Editing & Export Audio Mix Modes**:
  - **Full Per-Layer Audio Timeline Freedom**: Freely slice/split (`C` / `Ctrl+K`), trim start/end edges (`Q` / `W` or handles), move/reposition, duplicate, mute, gain-adjust, and delete imported audio files on `A2/A3+` alongside every video, photo, and title layer.
  - **Video Export Audio Mix Modes**: Choose **`Original + Added Audio`**, **`Added Audio Only`**, or **`Original Video Audio Only`** in Video Export, wired into server-side FFmpeg multi-track `amix` mastering so added audio lanes export cleanly together with (or replacing) the original video soundtrack.
- **Audio Studio — 1-Click Auto Audio Tune (DistroKid / Streaming Master) & Live Input Spectrum Fix**:
  - **1-Click Auto Audio Tune for DistroKid, Spotify, Apple Music & YouTube Music**: Automatically analyzes and fine-tunes single tracks or every song across an entire album in one click to streaming-ready loudness (`-14 LUFS`), true-peak safety (`-1.0 dBTP`), and balanced tonal polish for seamless upload through DistroKid.

### Fixed
- **Audio Studio Live Input Spectrum Visualizer**: Fixed the Audio Studio input spectrum visualizer so real-time frequency bars animate accurately during live playback and auditioning.
- **Video Export Missing Added Audio Lanes**: Fixed Video Editor exports previously dropping added `A2/A3+` audio tracks; exports now honor your selected Audio Mix Mode (`Original + Added Audio` by default) with accurate timeline offset and trim alignment.
- **Windows Update Logging Out Users & Resetting Icons**: Fixed Electron exit cleanup wiping Firebase Auth storage and legacy NSIS uninstaller hooks resetting profile data and desktop shortcuts during in-app updates.

---

## [2.3.0] - 2026-12-11

### Added
- **Broadcast Pro NLE Workstation Suite (Source Monitor, 8-Tool Rail, 3-Way Color Wheels, Track Mixer, Captions, Markers & History)**:
  - **Docked Source Monitor & 3-Point Editing (`Insert ,` / `Overwrite .`)**: Inspect raw Project Bin clips independently in Quadrant 1 (`Source` dock tab), scrub and mark **Source In / Out** ranges, and drop precise sub-clips straight into the sequence via non-destructive **Insert** (splits & pushes downstream clips) or **Overwrite** (replaces target span cleanly).
  - **Full 8-Tool Broadcast NLE Rail (`V`, `A`, `B`, `R`, `C`, `Y`, `H`, `T`)**: Expanded the vertical editing toolbar and keyboard shortcuts with **Selection (`V`)**, **Track Select Forward (`A`)** (clicks select the clip and every downstream clip on the track), **Ripple Edit (`B`)**, **Rate Stretch (`R`)**, **Razor (`C`)**, **Slip (`Y`)**, **Hand (`H`)**, and **Type (`T`)**.
  - **Interactive 3-Way Color Wheels & Auto Match**: Added draggable **Shadows**, **Midtones**, and **Highlights** chroma wheels with individual **Luminance** sliders, **Vibrance**, **Faded Film**, and 1-click **Auto Match** balancing wired live into the Program Monitor GPU preview and compositor canvas.
  - **Broadcast Audio Track Mixer Console**: Added a vertical channel-strip **Audio Track Mixer** (`A1`, `A2`, `A3+`, and **Master Bus**) with live dB fader readouts, **Mute (`M`)**, and **Solo (`S`)** controls right above the 3-Band EQ & Dynamics rack.
  - **Captions & Subtitles Studio (`.SRT` / `.VTT` + Live Burn-In)**: Added a dedicated **`Captions`** workspace tab with `+ Add Caption at Playhead`, inline timecode and subtitle editing, **4 visual caption styles** (*Broadcast Box*, *Cinema Outline*, *Social Bold*, *Minimal*), **`.SRT` import**, **`.SRT` / `.VTT` export**, and live Program Monitor subtitle burn-in.
  - **8-Color Markers Manager, YouTube Chapters & Clickable Edit History**: Added docked **`Markers`** (8 broadcast color labels, search & color filtering, inline rename, click-to-jump, and 1-click **Copy YouTube Chapters**) and **`History`** (labeled undo/redo timeline snapshots with 1-click jump back to any prior edit state) panels in Quadrant 1.
  - **Copy / Paste Attributes, Slip Content (`Y`), Rate Stretch (`R`) & Speed Ramp Interpolation**: Added selective **Copy / Paste Attributes** (`Speed & Reverse`, `Gain & Fades`, `Transitions`, `VFX Stack`) to selected clip or all timeline clips, **Slip Content (`-0.5s / -0.1s / +0.1s / +0.5s`)** shifting source In/Out while keeping sequence duration locked, **Rate Stretch Target Duration (`3s / 5s / 8s / 12s`)**, Speed Ramp presets, and **Time Interpolation** (`Frame Sampling`, `Frame Blending`, `Optical Flow`).
  - **Smart Cut & 1-Click Auto-Montage Assistant (`Editing → Smart Cut & Auto`)**: Auto-split timelines cleanly on musical **Beat-Sync BPM grids** (`90 / 120 / 128 / 140 BPM`) or fixed highlight intervals (`2s / 3s / 4s / 6s`) with automatic audio crossfades, apply **4 one-click Auto-Montage Styles** (*Social Fast Cut*, *Cinema Trailer*, *Music Beat Sync*, *Smooth Documentary*), and polish sequences in one click (*Normalize All Audio*, *Crossfade All Cuts*, *Fade Intro & Outro*, *Reverse Clip*).
  - **Interactive RGB Tone Curves & Secondary Color Finish (`Color → RGB Curves`)**: Live SVG curve graph across **Master RGB**, **Red**, **Green**, and **Blue** channels (`Blacks / Lift`, `Midtones / Gamma`, `Whites / Gain`), **4 instant Curve Presets** (*Cinema S-Curve*, *Faded Film Matte*, *High-Key Bright*, *Moody Contrast*), and **Secondary Color Finish** (*Skin Warmth*, *Shadow Cool/Tint*, *Clarity / Punch*) stacked cleanly in live preview with an **Original | Graded A/B Split Compare** divider.
  - **Essential Sound Quick Mix (`Audio → Essential Sound`)**: One-click 4-role broadcast audio mixing (*Dialogue*, *Music Bed*, *SFX Impact*, *Ambience*), **Auto-Ducking** slider (`Duck Music Under Dialogue`), and **Target Delivery Loudness** (`-14 LUFS YouTube`, `-16 LUFS Podcast`, `-23 LUFS TV Broadcast`, `Unprocessed`).
  - **Essential Graphics Broadcast Templates (`Graphics`)**: 8 categorized 1-click graphic templates (*Broadcast Lower Third*, *Minimal Headline Bar*, *Bold Social Hook*, *Cinema Main Title*, *Chapter Slate Card*, *Clean Speaker Tag*, *Subscribe & Follow*, *Clean End Credits*) with live preview and editable text/accent controls.
  - **Speed Ramp & Optical Motion Curves (`Editing → Speed Ramp`)**: Live interactive SVG velocity envelope (`0.25x` Slow-Mo to `4.0x` Hyperlapse), **6 one-click Speed Ramp Presets** (*Normal 1.0x*, *Hero Slow-Mo*, *Flash Whip-In*, *Jump Ramp Out*, *Pulse Beat Ramp*, *Hyperlapse*), fine velocity slider with live clip duration calculation, **Time Interpolation** (`Frame Sampling`, `Frame Blending`, `Optical Flow`), **Reverse Clip**, and **Audio Pitch-Lock** toggles.
  - **Warp Stabilizer, Horizon Leveler, Lens De-Fish & 1-Click Auto-Reframe (`Effects → Stabilize`)**: Smooth Motion / Lock Tripod stabilization strength with automatic geometric edge-fill scaling, **Horizon Level Tilt (`-15°` to `+15°`)** rendered live on the Program Monitor, wide-angle **Lens De-Fish Profiles** (*Action 16mm*, *Drone 24mm*, *Anamorphic*), and **5 one-click Auto-Reframe presets** (*16:9 Cinema*, *9:16 Vertical*, *4:5 Portrait*, *1:1 Square*, *21:9 Ultra*).
  - **Studio Voice Cleanup DSP & Broadcast Loudness Radar (`Audio → Voice & Clean`)**: Real-time **High-Pass Rumble Filter (`Off / 80 Hz / 120 Hz`)**, **De-Noise & Room Hum**, **De-Esser (Sibilance Cut)**, **Vocal Clarity Exciter**, **1-Click Broadcast Vocal Polish**, and a live **Broadcast Loudness Radar** displaying Integrated `LUFS`, True Peak `dBTP`, Dynamic Range `LU`, and streaming/TV compliance bar.
  - **Cinema Letterbox Matte, Composition Guides & Channel Bug Watermark (`Graphics → Frame & Guides`)**: Live Program Monitor **Cinema Aspect Matte Bars** (`2.39:1 Anamorphic`, `2.35:1 CinemaScope`, `1.85:1 Widescreen`, `4:3 Vintage Pillar`), **Composition & Social Safe Guides** (*Rule of Thirds*, *Golden Ratio*, *Center Cross*, *9:16 Reels Safe* vertical crop box), and a customizable corner **Channel Bug Watermark** with editable label, 4 corner slots, and opacity slider.
  - **Video Editor Keyboard Shortcuts & Quick Guide**: Added a clean Keyboard Shortcuts popover (`Keyboard` icon in Video Editor header) organized by 8-Tool Rail, Playback & Shuttle, Magnetic Editing & Marks, and Timeline Zoom & Monitor.
  - **Sequence Settings, Workspace Layout Presets & Interactive A/B Wipe**: Added a **Sequence & Layout** popover in the Video Editor header with **6 one-click Workspace Layouts** (*Editing*, *Assembly*, *Effects*, *Color*, *Audio*, *Captions*), **Sequence FPS (`24 / 25 / 30 / 50 / 60 fps`)**, **Timecode Display (`SMPTE / Frames / Seconds`)**, **Program Monitor Framing Guides**, an **Interactive Draggable `Original | Graded` A/B Split Compare** wipe slider (`10%–90%`), `Go to In` / `Go to Out` transport buttons, and a **Load Demo Sequence** quick-start CTA on empty timelines.
- **Audio Studio — Album Creator, Deep Metadata & AI-History Scrubber, Genre Mastering Chains & Loudness Preview**:
  - Added a dedicated full-width **`Album Creator`** tab inside Audio Studio for importing every song of an album at once (`MP3`, `WAV`, `FLAC`, `M4A`, `OGG`, `AAC`), inspecting all embedded container & stream metadata tags, automatically flagging AI-generator prompt/model history and encoder stamps, and stripping **100% of existing metadata, chapters, encoder strings (`-map_metadata -1 -map_chapters -1 -fflags +bitexact`), and cover art EXIF** before embedding strictly your finalized album metadata and artwork.
  - Added shared Album Release Metadata editing with 1-click **Apply to All Songs**, **Clean All Existing Metadata**, **Auto-Number**, **Sequential ISO 3901 ISRC Generator**, inline per-track playback audition, drag/arrow track reordering, per-song **Song Tags / Scrub & Audit (Before → After Diff) / Audio & Trim** tabs, direct **Master** handoff into the Mastering Console, **Load Demo Album (4 Tracks)**, and 1-click **Clean & Export Full Album** (`ZIP` bundle with `album.m3u8`, `album.cue`, `album-catalog.csv`, `album-metadata.json`, and clean `Cover.jpg`, or individual song downloads).
  - Added a dedicated **`Genre & Targets`** tab in Audio Studio featuring **8 one-click Studio Genre Mastering Chains** (*Pop Radio Polish*, *Hip-Hop Sub Punch*, *EDM Festival Loud*, *Acoustic & Indie Warm*, *Rock Guitar Drive*, *Podcast Broadcast*, *Lo-Fi Tape Chill*, *Transparent Master*) and a live **Streaming Loudness Normalization Preview**.
  - Added a 1-click **A/B Master Bypass (`Master ON` / `Dry Bypass`)** toggle directly in the Audio Studio header bar and a **Load Demo Track** button synthesizing a 120 BPM stereo studio WAV in-memory for instant mastering and spectrum testing.
- **Photo Darkroom — Smart Finish Recipes, 1-Click Auto Tone, Quick Aspect Crop & Sample Photo**:
  - Added a **Smart Finish** panel at the top of the Photo Darkroom `Looks` inspector with **1-Click Auto Tone & Exposure Balance** (driven by the live RGB & Luma Histogram), a **Quick Frame Aspect** bar (`Original`, `16:9`, `4:5`, `1:1`, `9:16`), and **8 categorized Smart Look Recipes** (*Editorial Clean*, *Golden Hour Film*, *Moody Noir B&W*, *Vibrant Travel*, *Matte Analog 35mm*, *Studio Portrait Glow*, *Cyber Neon Night*, *Crisp Product White*).
  - Added a **Load Sample Photo** quick-start button on the Photo Darkroom empty state generating a high-resolution golden-hour studio photograph for instant testing.
- **Cross-Suite Upgrades Across Every Studio Section**:
  - **Audio Studio — Mastering Headroom Advisor & Album Batch Title Tools**: Added a live **Mastering Advisor** bar above the Pro Mastering Console checking EQ boost headroom, True-Peak safety ceiling, mono compatibility, and loudness normalization with a 1-click **Enable Safe Limiter & -14 LUFS** quick-fix; added collapsible **Batch Title Tools** inside Album Creator (`Smart Title Case All`, `Split "Artist - Title"`, and inline `Find & Replace All` across every song title).
  - **Video Editor — Auto-Chapter Markers & Instant Timestamp Copy**: Added an **Auto-Chapter Markers** utility (`Mark Every 15s` / `Mark Every 30s`) and 1-click **Copy Chapter Timestamps** (`00:00 Chapter 01 ...`) directly inside `Edit → Smart Cut`.
  - **Photo Darkroom — 8 Color Harmony Split-Tone Recipes & 1-Click Delivery Dimensions**: Added **Color Harmony & Split-Tone Recipes** (*Teal & Orange*, *Amber & Slate*, *Emerald & Rose*, *Nordic Ice*, *Gold & Indigo*, *Violet & Cyan*, *Archival Sepia*, *Neutral Reset*) in the `Color` inspector and **1-Click Delivery Dimensions** (*Album Cover Master 3000×3000*, *4K Landscape 3840×2160*, *HD Thumbnail 1920×1080*, *Portrait Feed 1080×1350*, *Square Tile 1080×1080*, *A4 Poster 300 DPI*) in the `Resize` inspector.
  - **Unified Export Studio — Live Delivery Spec Compliance Bar**: Added a compact **Delivery Spec** compliance strip above Visualizer & Audio Master export settings comparing live resolution, aspect ratio, frame rate, and codec against 5 delivery targets (*4K Widescreen Master*, *Vertical Short-Form*, *HD Web Standard*, *Square Feed Release*, *Lossless Studio Master*) with 1-click **Apply Spec**.
  - **AI Creative Lab — Curated Studio Style Enhancers & Start Hub Quick Launch**: Added 1-click **Style Enhancers** (`+ Analog Tape Warmth`, `+ Wide Cinematic Mix`, `+ 35mm Editorial Film`, `+ Minimal Album Art`, `+ Smooth Dolly Push`, `+ Golden Hour Grade`, etc.) across the Music, Image, and Video prompt editors, plus a **Create Clean Album** Start Hub workflow card and direct **Album Creator** button on the Audio Studio tile.
- **Start Hub Quick Start Workflows Strip**: Added a compact 5-card **Quick Start Workflows** strip (*4K Landscape Cut*, *Vertical Short*, *Photo Retouch*, *Master a Track*, *Create Clean Album*) directly on the Start Workspace launcher alongside refreshed studio module summaries.
- **+1,000 New Video Editing Features (`Apex 1,000`, `#1201–#2200`) & Direct `Tools (2.2K)` Workspace Tab**: Expanded the Video Editing suite from 1,200 to **2,200+ executable video editing tools** with 1,000 brand-new tools organized cleanly across 20 dedicated categories (50 tools each): *Magnetic Easy Cut*, *Audio Crossfades*, *Audio DSP & EQ Mix*, *World Cinema LUTs*, *Camera Log & Tech* (Sony S-Log3, Canon C-Log3, ARRI LogC3/4, RED IPP2, Apple Log, DJI D-Log, Kelvin WB), *Optical VFX Stacks*, *Transition Choreography*, *Keyframe Motion FX* (multi-keyframe Bezier & opacity rigs), *Chroma Key Studio*, *Frame Masks & Blends*, *Speed & Time Remap* (incl. Boomerang & alternating ramps), *Smart Framing & Aspect*, *Broadcast Titles*, *Social Hooks & Captions*, *B-Roll & Overlay Stage*, *Multi-Track Layouts*, *Beat Grids & Chapters* (60–180 BPM + YouTube Chapters/CSV), *Creator Viral Packs*, *Cinema Finishing Packs*, and *Delivery & Export Pro* (EDL/FCPXML/Shot List CSV + platform mastering specs). Accessible in one click via the new **`Tools (2.2K)`** tab in the Video Editor header with live search, category filters, pinned Quick Actions, and fast chunked rendering.
- **Rebuilt High-Visibility Multi-Track NLE Timeline & Scroll-Wheel Zoom (`50%–800%`)**: Redesigned the Video Editor timeline for maximum visual clarity and editing speed with crisp tabular SMPTE timecode readouts, colored track-type edge indicators, **cursor-anchored mouse-wheel zooming** (`Wheel` on ruler or `Ctrl/Alt+Wheel` anywhere, `Shift+Wheel` horizontal pan, `\` Fit-to-View), an interactive bottom **Sequence Overview Minimap**, **Track Density** presets (`Compact / Normal / Tall`), live **Razor** & **Magnetic Snap** preview hairlines, and click-to-cycle **Clip Color Label** tags.
- **Easy Cut & Magnetic Ripple Auto-Attach (`Q`, `W`, `Extract I/O`, `Hold`, `Close Gaps`)**: Added one-key magnetic ripple editing—**`Q` (Cut Left)** trims the clip start to the playhead and automatically magnetically attaches it flush to the previous clip, **`W` (Cut Right)** trims the clip tail and pulls following clips together, **`C` / `Ctrl+K`** splits with an automatic seamless audio crossfade, **`Extract I/O`** removes an In-to-Out span cleanly without gaps, **`Hold`** inserts a freeze-frame clip at the playhead, **`Close Gaps`** packs overlay and audio tracks seamlessly, and deleting overlay or audio clips magnetically shifts subsequent items when **Magnetic Mode** is active.
- **Per-Cut Audio Crossfade Between Any Two Videos (`Constant Power`, `Constant Gain`, `Exponential`)**: Added independent audio crossfading between any two adjacent video clips—working seamlessly on both hard video cuts and video transitions—accessible directly from clickable Track A1 cut seams (with visual X-curve wedges), the timeline **Audio X-Fade** toolbar bar, and the Transitions panel (`0.15s–3.00s` duration + **Apply to All Cuts**). Powered by dual-deck live preview curves and frame-exact FFmpeg `acrossfade` (`qsin`/`tri`/`exp`, non-overlapping `o=0` on hard cuts for zero A/V sync drift).
- **Real Decoded Audio Waveforms & Draggable Fade Handles on Track A1**: Decodes real Web Audio waveform peaks for imported video clips directly on Track A1, adds interactive draggable **Fade-In** / **Fade-Out** corner handles with diagonal ramp overlays, and adds inline per-clip dB gain and mute controls wired into live preview playback.
- **Live Broadcast Video Scopes (`RGB Parade`, `Luma Waveform`, `Vectorscope`, `Histogram`)**: Upgraded Color Grading with a 4-mode live broadcast scope monitor featuring spatial RGB Parade columns, 0–100 IRE Luma Waveform graticules, Vectorscope chroma targets (`R/Mg/B/Cy/G/Yl`), and RGB/Luma Histogram.
- **Multi-Keyframe Motion Timeline Strip & Bezier Easing**: Added an interactive keyframe diamond rail in Motion Controls (`Add @ X%`, select, delete) supporting Position X/Y, Scale, Rotation, and Opacity keyframes with `Linear`, `Ease In-Out`, `Ease Out`, and smooth `Bezier` curves.
- **Unified Export Batch Render Queue & 1-Click Social Delivery Bundle**: Added an interactive Render Queue inside Video Export (`+ Queue`, `+ Social Bundle` for `16:9` YouTube + `9:16` TikTok/Reels + `1:1` Square, reorder/remove, and sequential `Render Queue (N)` batch runner with per-job downloads).
- **Resumable `.trgvc` Video Projects, Offline Media Relinker & Background Auto-Proxy**: Added `Save .trgvc` and `Open .trgvc` project files in the Video Editor header, an interactive **Media Relinker** modal that auto-matches missing source files by name and size, and a persisted **Auto-Proxy** toggle in the Project Media Bin for automatic background GPU H.264 proxy generation on 4K/HEVC/ProRes/large (`>250 MB`) imports.
- **Reload-Free Dual-Deck Transition Engine & Constant-Power Transition Audio**: Added a ping-pong Deck A / Deck B video switcher with silent background pre-cueing, broadcast-standard Constant-Power (`cos`/`sin` & `acrossfade=o=1:c1=qsin:c2=qsin`) audio crossfades, lossless `48kHz` stereo `pcm_s16le` intermediate FFmpeg audio segments, and a transparent master peak guard (`alimiter=limit=0.97`).
- **SHA-256 Release Checksums & Automated CI Test Gates**: Added `npm test` script, pre-build `npm run lint` + `npm test` gates, npm + Electron (`actions/cache@v6`) caching, and automatic `release/SHA256SUMS.txt` generation and release attachment alongside `setup.exe`.

### Optimized
- **Unified Export Studio — Smart Delivery Presets, Preflight Advisor & Target Size Cap Solver**:
  - Added **8 one-click Smart Video Delivery Presets** (*YT 4K60*, *YT 1080p*, *Reels 9:16*, *Square 1:1*, *HEVC 4K*, *Discord 10M*, *ProRes 422*, *WebM VP9*) across Video Export and Visualizer Video that configure format, aspect orientation, resolution, frame rate, and optimal bitrate in one click.
  - Added a live **Preflight Export Advisor** with **1-click `Auto-Optimize`** that inspects hardware GPU readiness, Aggressive Memory Guard throttling on Max GPU mode, bitrate sweet-spot efficiency, and unnecessary source upscaling before rendering.
  - Added a **Target File Size Cap Solver** (`10 MB`, `25 MB`, `50 MB`, `100 MB`) with **1-click `Apply Cap`** across Video Export and Visualizer Export so platform upload limits (Discord, Email, Social) are met accurately without guesswork.
  - Added **Custom Editable Output Filenames** (auto-sanitized cross-platform) across all four Export Studio destinations (*Video Export*, *Visualizer Video*, *Audio Master*, *Still / Cover*) and replaced static 8-format truncation with a **Compact Top 6 / All 12 Formats** toggle.
  - Upgraded **Still / Cover Export** with **5 one-click Still Delivery Presets** (*YT Thumb*, *4K PNG*, *Cover 1:1*, *Story 9:16*, *WebP Fast*), editable output filenames, and a **1-click `Copy PNG` to Clipboard** action.
  - Memoized per-format encode timing estimations in `ExportFormatPanel` and `ExportDeliveryOptimizerCard` to eliminate redundant recalculations on UI interaction.

### Changed
- **Persistent Video Editor State & Live Auto-Sync to Export Studio**: Docked Video Editor now stays alive in memory when switching across Export, Photo, or Audio tabs and automatically syncs the active multi-track sequence directly into the Unified Export Studio.
- **Default Repository & Built-In Auto-Updater (`stbtamas/trgvc-studio`)**: Updated `package.json`, `DEFAULT_GITHUB_REPO`, unit tests, `README.md`, and `index.html` to `stbtamas/trgvc-studio`.
- **Node.js 24-Native GitHub Actions Release Pipeline**: Upgraded `.github/workflows/build-windows-setup.yml` to `actions/checkout@v7`, `actions/setup-node@v7`, `actions/cache@v6` (lockfile-safe npm + Electron cache keyed on `package.json`), `actions/upload-artifact@v7`, and `softprops/action-gh-release@v3`.
- **100% Independent TRGVC Studio Branding & Clean Internal Architecture**: Removed all third-party product branding across every UI bar, inspector tab, transition description, `README.md`, `index.html`, and internal tool rail (`StudioToolRail`).
- **Synchronized Documentation, Album API & 625-Test Suite**: Updated `README.md` (5-studio tutorials, Album Creator & Deep AI-Metadata Scrubber guide, Cross-Suite feature reference, and `POST /api/album-batch/probe` & `POST /api/album-batch/export` API docs), `CHANGELOG.md`, offline `BUNDLED_CHANGELOG`, and the in-app Overview & Quick-Start Guide (`index.html`), verified across **625 automated unit tests**.
- **Always-Warm Dual GPU Video Surfaces**: Mounted both Deck A and Deck B inside the Program Monitor stage (eliminating `display: none` decoder throttling) for instant post-transition GPU handoff.

### Fixed
- **Exported Video Playing Only Half of Full Timeline Duration**: Fixed a multi-clip FFmpeg timeline bug where Matroska container padding inflated `xfade` offsets past Clip 1's actual video end (dropping Clip 2+ while keeping full-length audio). Hard cuts inside transitioned timelines now use frame-exact `concat=n=2` instead of a 20ms `xfade`, intermediate segments use closed-GOP (`-bf 0`) CFR encoding with packet-accurate video duration probing, stylized intro/outro mattes align to `AVTB` timebase, multi-input final passes avoid single-input `-hwaccel auto` decode mismatches while keeping full GPU hardware encoding, explicit `-r` locks output CFR across FFmpeg 4.x–8.x, and a post-export `ffprobe` integrity verifier automatically falls back to a clean pass if any video/audio duration mismatch is detected.
- **FFmpeg 7 / 8 Export Error (`Unrecognized option 'vsync'`)**: Added automatic runtime FFmpeg CFR flag detection (`-fps_mode cfr` on FFmpeg 5.1 / 6 / 7 / 8+ and master builds; legacy `-vsync cfr` on FFmpeg 4.x) across single-clip, parallel GPU slice, multi-clip segment, and final transition export passes.
- **Windows GitHub Actions Unit Test Compatibility**: Reordered CI to run `npm run lint` and `npm test` prior to release version stamping, made `appVersion` assertions resilient to auto-bumped patch versions, and replaced the POSIX-only `sh` FFmpeg probe in `videoTransitionsEngine.test.ts` with cross-platform `spawnSync` detection.
- **GitHub Actions `setup-node` Lockfile Cache Error**: Replaced `actions/setup-node`'s `cache: 'npm'` (which failed when `package-lock.json` is not committed) with lockfile-safe `actions/cache@v6` caching `C:/npm/cache`, `~/AppData/Local/npm-cache`, and Electron builder caches keyed on `hashFiles('package-lock.json', 'package.json')`.
- **Wave & Cut Transition Audio Glitches**: Eliminated premature Clip 1 audio cutoffs, double `<video>` element reloads at transition entry, hardcoded secondary-deck muting, and frozen-frame `0.0s` seek-thrashing on untrimmed incoming clips.
- **AAC Priming Silence Pops**: Removed lossy intermediate AAC encoding on multi-clip transition segments that introduced ~21ms encoder padding seams across `acrossfade`.
- **Tab-Switch Video Editor Reset**: Switching from Video Editor to Export Studio or Photo Studio no longer resets imported clips, cuts, transitions, or keyframes.

---

## [2.2.0] - 2026-12-05

### Added
- **TRGVC Pro Workstation Redesign**: Neutral dark charcoal workstation surfaces (`#0f0f0f` / `#181818` / `#232323`), Studio Blue (`#2680eb`) accents, crisp `2px–3px` geometry, custom geometric TRGVC module emblems, and a 2-pane Start Workspace with Quick Aspect Presets (`Horizontal 16:9`, `Vertical 9:16`, `Square 1:1`).
- **Broadcast Transport & Program Monitor Tools**: Added `J / K / L` multi-speed shuttle transport (`-8×` through `+8×`), single-frame and 10-frame stepping (`,` / `.` and `Shift+Arrow`), `Home`/`End` navigation, Global FX Bypass (`fx` / `Shift+E`), Program Monitor Zoom (`Fit`, `50%`, `100%`, `150%`, `200%`), and a 1-click **Export Frame** camera button that grabs the active frame straight into Photo Studio.
- **36 Stackable Optical & Lens Video VFX + Effect Controls**: Expanded the Video Lens FX library with 12 new stackable optical/analog effects (*Optical Deep Glow*, *Anamorphic Blue Flare*, *35mm Red Halation*, *Directional Motion Streak*, *Radial Fast Blur*, *VHS RGB Glitch Tear*, *Analog Light Leak Burn*, *Blockbuster Teal & Orange*, *8mm Gate Vignette*, *Comic Halftone Print*, *Prism Split Chromatic*, *Tungsten Dream Glow*), live Effect Controls sliders (`FX Mix Opacity`, `Gaussian Blur`, `Unsharp Detail`, `35mm Film Grain`, `Anamorphic Vignette`), and sequence-level default VFX stacking before clip import.
- **Photo Filter Gallery, History Snapshots & Composition Guides**: Added 8 real pixel-rendered Filter Gallery recipes (*35mm Film Burn*, *Cyber Prism Leak*, *Cross-Process 90s*, *Radial Zoom Focus*, *Motion Pan Streak*, *Bas-Relief Emboss*, *Electric Solarize*, *8-Bit Mosaic Grid*), non-destructive **History Snapshots** for instant A/B look recall, and cycleable Composition Guides (*Rule of Thirds*, *Golden Ratio*, *Center Crosshair*).
- **One Full-Page Unified Export Studio (`Alt+5`)**: Consolidated Visualizer Video, NLE Video Export, Audio Master, and Still / Cover exports into a single docked export workspace with one-click **Horizontal (16:9)**, **Vertical (9:16)**, **Square (1:1)**, and **Portrait (4:5)** orientation switchers, live GPU encoding telemetry, and real-time ETA countdowns.
- **Interactive Searchable Changelog Center**: Upgraded the Changelog & Updates Center with dedicated Changelog and Software Updates tabs, live search, category filters (`All`, `Added`, `Optimized`, `Changed`, `Fixed`), and one-click Markdown copy.

### Optimized
- **Program Monitor Playback Resolution Scaling (`Full` / `1/2` / `1/4`)**: Dynamically scales compositor backing buffers with even-aligned dimensions (cutting pixel fill cost by 75% at `1/2` and 94% at `1/4`) and adapts image smoothing quality for smooth 4K timeline scrubbing.
- **Photo Studio Fast Preview Proxy Mode (`HQ` / `Fast`)**: Accelerates heavy spatial filters (Radial Blur, Motion Blur, Emboss, Sharpen, Denoise) via adaptive preview dimension capping while preserving full-resolution export fidelity.
- **Instant Active Control Response**: Eliminated CSS background-transition lag on segmented orientation switches and effects sub-tabs for crisp native desktop responsiveness.

### Fixed
- **Pre-Import Video VFX Stacking**: Clicking optical filters on an empty timeline now stores sequence-default stacked VFX and automatically carries them onto newly imported clips.
- **Orientation Switcher Visual Sync**: Ensured active Horizontal/Vertical/Square/Portrait button highlights update instantaneously alongside resolution readouts across all export tabs.
- **Broadcast-Grade Transition Audio Crossfades**: Upgraded live preview to a reload-free dual-deck switcher with Constant-Power equal-power audio crossfading and lossless PCM intermediate FFmpeg segments with quarter-sine `acrossfade` and soft peak limiting.

---

## [2.1.0] - 2026-12-02

### Added
- **Zero-Config Built-In Auto-Updater & Changelog**: Integrated the GitHub release repository directly into TRGVC Studio with automatic version bumping on every release, an interactive **Update Available** prompt dialog with full per-version changelogs, and one-click manual **Check for Updates** access from the Start Page, Top Header, and Status Bar.
- **AI Image Upscaling & Free Custom Resizing**: Added 16:9 and 9:16 aspect ratio presets (`720p`, `1080p`, `1440p`, `2160p`) alongside free custom pixel dimensions, aspect-ratio lock, orientation swap, and smart framing controls.
- **Clean Studio Start Page & Separated Workspaces**: Added a distraction-free Start Page launcher separating **Video Studio** (NLE + Song & Visualizer with grouped effects menus), **Audio Studio** (with complete Official Release Metadata for ISRC/UPC/DDEX), **Photo Studio**, and **AI Creative Lab**.

### Fixed
- **Sustained 4K 60fps Max GPU Export Performance**: Fixed mid-export VRAM pipe drops that collapsed parallel GPU workers onto single-threaded main-thread rendering (<10% GPU); capped concurrent 4K live NVENC pipes with bounded surfaces/lookahead, added multi-chunk warm-up recovery, and introduced a parallel GPU worker step-down ladder (`4× → 2×` GPU workers).
- **Clean Session Reset on Close/Uninstall**: Automatically clears cached local studio session data when closing or uninstalling the desktop app.

---

## [2.0.0] - 2026-11-30

### Changed
- **Full Rebrand to TRGVC Studio**: Unified web app, `index.html` landing page & interactive tutorial, GitHub `README.md`, Electron native Windows desktop shell (`TRGVC Studio.exe`), Electron Builder NSIS `setup.exe` installer, Start Menu shortcuts, and GitHub auto-updater under **TRGVC Studio**.
- **Video NLE & Lyrics Upgrades**: Added Transition Duration slider (`0.15s–4.00s`) for Wave & Dip-to-Black transitions, native full-quality preview monitor, Multi-Select & `Shift+Drag` marquee batch deletion, and intelligent `<0.5s` adjacent lyric cue merging.

---

## [1.4.0] - 2026-11-18

### Added
- **Project JSON Export & Import (`Export Project JSON` / `Import JSON`)**: Added header actions and pure serialization helpers to download and restore the full studio configuration, timed lyric cues, saved presets, track metadata, and stage UI preferences as portable `.json` files.
- **Automatic App Updates (Windows Desktop & Installed PWA)**:
  - Configured `vite-plugin-pwa` (`registerType: 'autoUpdate'`) with Workbox asset precaching, offline studio availability, periodic background update checks, install prompt UI (`PWAInstallButton`), and `192x192` / `512x512` / maskable / Apple touch PNG icons.
  - Added `/api/app/version`, `/api/app/update-manifest`, and `/api/app/update-check` endpoints alongside `windows/update.ps1` and automatic background update checks on launch in `windows/launch.ps1` (preserving `.env` secrets across updates).
  - Added a **"Check for Updates"** and auto-update status panel inside the **Windows Desktop Installer** modal and a Start Menu update shortcut.
- **GitHub Project Changelog**: Added complete `CHANGELOG.md` history from initial studio release through v1.4.0.

---

## [1.3.0] - 2026-11-18

### Added
- **GPU-Aware Export Progress Bar & ETA Countdown (`ExportModal`)**:
  - Added `estimateExportTiming` and `computeLiveExportProgress` using **GPU Acceleration** (`exportGpuAcceleration`) as the primary calculation driver, factoring in WebCodecs hardware encoding, server NVENC/AMF/QSV availability, output resolution, FPS, and clip duration.
  - Added a pre-export **Est. Export Time** readout inside the GPU Acceleration panel that updates immediately when toggling GPU/CPU mode.
  - Added a unified accessible progress bar (`role="progressbar"`) with overall percentage, adaptive **estimated time remaining** (`~Xs left` / `Finalizing .mp4...`), active pipeline indicator, and elapsed clock across both frame-rendering and MP4 encoding phases.

---

## [1.2.0] - 2026-11-18

### Added
- **Optional Beat Strobe Flash Effect (`renderVisualizerFrame`)**: Added `strobeEnabled` and `strobeIntensity` (`0.1–1.0`) controls in the **Beat & Tempo Sync** inspector section with `computeStrobeFlashVisuals`, rendering optional beat-triggered stage flashes cleanly in both live preview and exported `.mp4` frames.
- **Smooth Lyric Cue Transitions (`renderLyricsOverlay`)**: Added `getLyricRenderTransitions` for 240ms cubic ease-out cue entry slide/fade, 220ms cosine exit drift/fade, and unified contrast scrims across all 6 caption styles without distracting beat jitter.
- **300% Visualizer Scale Range & Studio Controls**: Expanded visualizer scaling from `50%` up to `300%` (`0.5x–3.0x`) with quick presets, numeric percentage input, scroll-wheel zoom on stage, keyboard shortcuts (`[`, `]`, `0`), and section reset support.

---

## [1.1.0] - 2026-11-17

### Added
- **Hardware GPU Video Export Pipeline (`WebCodecs` + `NVENC`/`AMF`/`QSV`)**:
  - Added client-side WebCodecs `VideoEncoder` hardware encoding (H.265/HEVC & H.264) with zero-copy GPU `OffscreenCanvas` rendering and server-side direct bitstream copy muxing (`-c:v copy`).
  - Added quad-buffered `OffscreenCanvas` fallback + server FFmpeg hardware encoder probing (`hevc_nvenc`, `hevc_amf`, `hevc_qsv`, `hevc_videotoolbox`, `hevc_vaapi`) with automatic `libx265` fallback and 4K/2K/1080p/720p presets at 30/60 FPS.
- **Snap-to-Beat Visual Guide & Free Stage Repositioning**:
  - Added `SnapBeatGuideOverlay` on `StagePreview` with 4-beat bar phase readout, `±10 ms` beat phase offset controls, magnetic snap grid, and direct stage drag-repositioning for both the visualizer and on-screen lyrics (`lyricOffset`).
- **One-Click Windows Installer & Standalone `Setup.exe` Builder**:
  - Added `Install-SIGNAL-Windows.cmd`, `Build-Installer-EXE.cmd` (IExpress self-extractor), `windows/install.ps1`, `windows/launch.ps1`, `windows/stop.ps1`, `windows/uninstall.ps1`, and `/api/installer/windows-kit.zip` download modal.
- **Collapsible Studio Inspector & One-Click Resets**:
  - Converted studio controls into titled dropdown sections with per-section **Reset** buttons, **Expand All / Collapse All**, **Reset All**, and clean studio hierarchy.

---

## [1.0.0] - 2026-11-16

### Added
- **Core Audio Visualizer & Lyric Video Studio (`SIGNAL — TRGVC`)**:
  - Built 9 beat-reactive visualizer templates: *Radial Pulse*, *Spectrum Columns*, *Waveform Horizon*, *Kinetic Turntable*, *Neon Wave*, *Orbit Particles*, *Mirror Matrix*, *Depth Tunnel*, and *Filter Floor*.
  - Added 6 synced caption styles (*Karaoke*, *Editorial*, *Impact*, *Typewriter*, *Caption Box*, *Neon Outline*) with steady, high-readability rendering.
  - Added **Gemini AI Auto-Generated Lyrics** (`/api/lyrics/transcribe`) scoped strictly to active **Audio Trim** start/end windows, alongside manual tap-sync, `.LRC` / text paste, `±0.2s` cue shift, and `.SRT` export.
  - Added real-time **BPM & Musical Key Detection**, manual BPM override & tap tempo, **High-Pass / Low-Pass / Gain** frequency filters, **Background Image** upload with **Sync with Album Art** (`node-vibrant` palette extraction), zoomable waveform scrubber, keyboard shortcuts, and `localStorage` project backup & presets.

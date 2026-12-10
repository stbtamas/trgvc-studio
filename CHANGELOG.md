# Changelog

All notable changes to **TRGVC Studio** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.3.0] - 2026-12-10

### Added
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

# Changelog

All notable changes to **TRGVC Studio** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.3.0] - 2026-12-06

### Added
- **Reload-Free Dual-Deck Transition Engine**: Added a ping-pong Deck A / Deck B video switcher inside the Video Editor Program Monitor that silently pre-cues upcoming clips in the background so transitions play smoothly with zero deck reloads or stalls.
- **Constant-Power Equal-Power Transition Audio**: Upgraded live preview and FFmpeg video exports to broadcast-standard Constant-Power (`cos`/`sin` & `acrossfade=o=1:c1=qsin:c2=qsin`) audio crossfades so Wave, Dip to Black, Dissolve, and all other transitions keep smooth, flat perceived loudness with zero volume hole.
- **Lossless PCM Intermediate FFmpeg Audio Pipeline & Soft Limiter**: Switched intermediate multi-clip transition segments to zero-delay `48kHz stereo pcm_s16le`, locked every clip's audio stream to exact video segment duration (`aformat + apad + atrim`) for millisecond-accurate A/V sync, and added a transparent master peak guard (`alimiter=limit=0.97`) so overlapping clips never clip or crackle.
- **Refreshed v2.3.0 Showcase Captures & Updated Landing Page**: Rebuilt all 6 workspace showcase screenshots at `1440×900` directly from the live v2.3.0 workstation and synchronized `index.html` with the new features and changelog.

### Changed
- **Default Repository & Built-In Auto-Updater (`stbtamas/trgvc-studio`)**: Updated `package.json` repository metadata (`https://github.com/stbtamas/trgvc-studio.git`), default in-app GitHub Releases updater (`DEFAULT_GITHUB_REPO`), test suites, and `index.html` install/clone commands to `stbtamas/trgvc-studio`.
- **Node.js 24-Native GitHub Actions Release Pipeline**: Upgraded `.github/workflows/build-windows-setup.yml` to `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, and `softprops/action-gh-release@v3` to eliminate Node.js 20 runner deprecation warnings.
- **100% Independent TRGVC Studio Branding & Naming**: Removed all third-party product references across every UI bar, inspector tab (`Effects & VFX`, `Color Grading`, `Graphics & Titles`), Photo Darkroom (`Input Levels`, `Photo Tool Palette`), preset library, landing page, and changelog.
- **Always-Warm Dual GPU Video Surfaces**: Mounted both Deck A and Deck B inside the Program Monitor stage (eliminating `display: none` decoder throttling) for instant post-transition GPU handoff.

### Fixed
- **Wave & Cut Transition Audio Glitches**: Eliminated premature Clip 1 audio cutoffs, double `<video>` element reloads at transition entry, hardcoded secondary-deck muting, and frozen-frame `0.0s` seek-thrashing on untrimmed incoming clips.
- **AAC Priming Silence Pops**: Removed lossy intermediate AAC encoding on multi-clip transition segments that introduced ~21ms encoder padding seams across `acrossfade`.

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

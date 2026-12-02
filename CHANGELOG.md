# Changelog

All notable changes to **TRGVC Studio** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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

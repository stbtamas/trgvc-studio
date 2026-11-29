# VEXORA Studio by TRGVC — Audio Visualizer, Premiere-Style Video NLE, Photo Darkroom & AI Lab

**VEXORA Studio by TRGVC** (`v2.0.0`) is a unified native Windows desktop and web production suite combining four dedicated creative studios in one workstation:

1. **Audio Visualizer & Essential Lyrics Studio** — 18+ beat-reactive templates, Cinema FX, mastering chain, Flow Mode, AI transcription, and intelligent `<0.5s` adjacent lyric cue merging.
2. **Premiere-Style Multi-Track Video NLE** — instant zero-CPU 50GB+ / 1TB import, multi-track drag-and-drop (`V1/V2/V3+`, `P1+`, `T1`, `A1/A2/A3+`), Wave & Dip-to-Black transitions with duration control, Multi-Select & `Shift+Drag` marquee deletion, native HQ preview, and 100% GPU hardware export.
3. **Picture Darkroom & Typography Studio** — drag-and-drop **Quick Filters** onto canvas, live RGB histogram, Photoshop-style Exposure & Levels, draggable custom text overlays, AI upscale, and multi-format export.
4. **TRGVC AI Creative Lab & Wide 3-Column 4K Export Media Studio** — Lyria 3 music, 4K Image Lab, Video synthesis, hardware GPU encoding (`NVENC`, `AMF`, `QSV`, `VideoToolbox`, `VAAPI`), and configurable **RAM & GPU Memory Guard** (`Aggressive`, `Standard`, `Relaxed`).

---

## Table of Contents

1. [Tutorial: How to Install & Update VEXORA Studio](#1-tutorial-how-to-install--update-vexora-studio)
   - [Option A — Run Instantly in Your Browser (or Install as Offline PWA)](#option-a--run-instantly-in-your-browser-or-install-as-offline-pwa)
   - [Option B — Native Windows 10/11 Desktop Installer (`setup.exe`)](#option-b--native-windows-1011-desktop-installer-setupexe)
   - [Option C — Direct In-App Updates (GitHub Auto-Update Center)](#option-c--direct-in-app-updates-github-auto-update-center)
   - [Option D — Run or Build Locally from Source](#option-d--run-or-build-locally-from-source)
2. [Tutorial: How to Use Each Studio (Step-by-Step)](#2-tutorial-how-to-use-each-studio-step-by-step)
   - [Studio 1 — Audio Visualizer & Synced Lyrics](#studio-1--audio-visualizer--synced-lyrics)
   - [Studio 2 — Multi-Track Video NLE (Premiere Pro CC Workflow)](#studio-2--multi-track-video-nle-premiere-pro-cc-workflow)
   - [Studio 3 — Picture Darkroom & Drag-and-Drop Quick Filters](#studio-3--picture-darkroom--drag-and-drop-quick-filters)
   - [Studio 4 — 4K GPU Export Media Studio & Memory Guard](#studio-4--4k-gpu-export-media-studio--memory-guard)
3. [Complete Feature Reference](#3-complete-feature-reference)
4. [Keyboard Shortcuts (`?` / `Ctrl+K`)](#4-keyboard-shortcuts---ctrlk)
5. [Configuring Gemini AI Features (Optional)](#5-configuring-gemini-ai-features-optional)
6. [Architecture, Testing & API Endpoints](#6-architecture-testing--api-endpoints)

---

## 1. Tutorial: How to Install & Update VEXORA Studio

### Option A — Run Instantly in Your Browser (or Install as Offline PWA)
1. Open the app URL (or `http://localhost:3000` when running locally) in **Google Chrome** or **Microsoft Edge** for full WebCodecs GPU acceleration and `OffscreenCanvas` worker rendering.
2. Click **Launch VEXORA Studio** on the landing page to enter the workstation immediately with the built-in demo session.
3. *(Optional)* Click the **Install** icon in the browser address bar to install VEXORA Studio as a standalone offline-capable desktop PWA.

### Option B — Native Windows 10/11 Desktop Installer (`setup.exe`)
Install the self-contained 64-bit Windows desktop application (**no external Node.js, npm, or browser required**):

1. **Get `setup.exe`**:
   - **From GitHub Releases**: Open the repository's **Releases** page and download `setup.exe` from the latest release (automatically built on `windows-latest` via `.github/workflows/build-windows-setup.yml` whenever a `v*` tag is pushed).
   - **From Inside the Running App**: Click **File → Windows Desktop setup.exe** (or the status bar installer button).
   - **Build Locally on Windows**:
     ```bash
     npm install
     npm run build:setup-exe
     ```
     This builds the production bundle and outputs **`release/setup.exe`** (NSIS installer with multi-size icon, Start Menu & Desktop shortcuts, and Windows Installed Apps uninstaller).
2. **Install**:
   - Double-click **`setup.exe`** *(if Windows SmartScreen prompts for an unsigned build, click **More info → Run anyway**)*.
   - Pick your install folder (defaults to per-user `%LOCALAPPDATA%\Programs\VEXORA Studio by TRGVC`, no administrator elevation needed).
   - Launch **VEXORA Studio by TRGVC** from your Desktop or Start Menu.

### Option C — Direct In-App Updates (GitHub Auto-Update Center)
VEXORA Studio supports direct in-app updates from GitHub Releases in both the native Windows desktop app and browser/local server sessions:

1. Inside VEXORA Studio, open **Help → Check for GitHub Updates...** (or click the **Updates** badge in the top studio bar).
2. Under **GitHub Releases Source**, enter your repository slug (for example `owner/repo` or `https://github.com/owner/repo`) and click **Save & Check**.
3. Keep **Automatically check GitHub Releases on startup** enabled to receive non-blocking update banners whenever a newer `v*` tag is published.
4. When a newer release appears, click **Update Now to vX.Y.Z**:
   - **Windows Desktop App**: Downloads the verified `setup.exe` across GitHub's HTTPS CDN redirects (`github.com` / `*.githubusercontent.com`), validates its Windows PE executable header, stops the embedded backend cleanly, launches the installer via Windows ShellExecute, and exits so the upgrade completes in place.
   - **Web / Local Server Sessions**: Downloads and verifies the release asset (or applies Service Worker bundle updates with one click via **Reload Into New Version**) and delivers the verified installer straight to your browser Downloads folder.
   - **Resilient Release Detection**: Automatically checks `/releases/latest`, falls back to `/releases` if only pre-releases are published, and bypasses anonymous GitHub API rate limits cleanly via GitHub's release redirect fallback.

### Option D — Run or Build Locally from Source
**Prerequisites**: **Node.js `v20+`** and **FFmpeg** on `PATH` (for GPU/CPU video muxing, mastering, and hardware encoding).

```bash
# 1. Clone the repository and install dependencies
git clone <your-repo-url>
cd vexora-studio-by-trgvc
npm install

# 2. (Optional) Configure .env for AI Lab / Auto-Lyrics or private GitHub repos
cp .env.example .env
# Edit .env to set GEMINI_API_KEY and/or GITHUB_UPDATE_REPO

# 3. Start the studio (Express backend + Vite frontend on http://localhost:3000)
npm run dev
```

Open **`http://localhost:3000`** in Chrome or Edge.

---

## 2. Tutorial: How to Use Each Studio (Step-by-Step)

### Studio 1 — Audio Visualizer & Synced Lyrics
1. **Load Audio & Cover Art**: Drag and drop any audio file (`MP3`, `WAV`, `FLAC`, `M4A`, `OGG`) onto the stage or click **Import Audio**. VEXORA detects **BPM** and **Musical Key** automatically and extracts a matching color palette from album artwork.
2. **Design the Stage**: Open **Visualizer Style** to pick from **18+ beat-reactive templates** (including 6 *Empty Core* center-aperture styles), choose a waveform overlay, adjust **Cinema & Atmosphere FX** (vignette, 35mm film grain, scanlines, beat camera punch, bloom, motion blur), and configure **Template Transitions** (`Cut`, `Fade`, `Zoom`, `Slide`).
3. **Master Audio**: Open the **Audio Mastering** controls to dial in 3-band EQ, 4-mode dynamics compression, `-14 LUFS` loudness normalization, stereo pan, and fades with live A/B bypass.
4. **Sync & Smooth Lyrics (`Essential Lyrics` panel)**:
   - Click **AI Auto-Generate** (or import `.LRC` / `.SRT` / type lines manually).
   - Use **Beat-Grid Snap** and **Flow Mode** to drag groups of cues while preserving exact spacing.
   - **Intelligent `<0.5s` Cue Merge**: Click **Merge <0.5s (N)** to merge overly brief adjacent lyric gaps under `0.5s` into smooth, readable lines automatically—or click inline **`Merge pair`** buttons between individual cues, toggle **`Auto`** mode, and revert anytime with 1-click **`Undo`**.
   - Export clean `.SRT` or `.LRC` subtitle files at any time.

### Studio 2 — Multi-Track Video NLE (Premiere Pro CC Workflow)
1. **Zero-CPU Instant Import**: Click **Import Media** (or drag files directly from Windows Explorer / Finder). Large **50 GB+ / 1 TB** `MP4`, `MOV`, `HEVC/H.265`, `ProRes`, `MKV`, and RAW files import instantly without blocking CPU transcoding. Optional GPU proxies can be generated on demand.
2. **Build Multi-Track Sequences**:
   - Drag clips from the **Project Media Bin** directly onto **`V1` / `V2` / `V3+`** (video), **`P1+`** (picture/overlay), **`T1`** (titles), and **`A1` / `A2` / `A3+`** (audio) at exact timecodes.
   - Drag clips vertically across tracks or drag track headers to reorder compositing layers.
   - Preview at **native full quality** directly in the Program Monitor (direct `<video>` playback + Full-HD/2K canvas).
3. **Add Video Transitions with Duration Control**:
   - Select any cut between two clips on the timeline and open the **Transitions** menu.
   - Pick **Wave**, **Dip to Black**, Cross Dissolve, Slide, Zoom, Wipe, or other transitions.
   - Drag the **Transition Duration** slider (`0.15s` – `4.00s`) right inside the transition menu to fine-tune the exact transition length.
4. **Multi-Select, Marquee & Batch Delete**:
   - Toggle **Multi-Select Mode** (`Multi` button or vertical tool strip) to click-select multiple clips across any tracks, or hold **`Shift` + Drag** on the timeline to marquee-select a region of clips.
   - Press **`Delete`** / **`Backspace`** or click the red **Trash** icon to delete all selected items simultaneously (fully undoable with **`Ctrl+Z`**).
5. **Export on GPU via Export Media Studio**:
   - Click **Export in Media Studio** inside the Video NLE to hand your edited multi-track sequence directly to the **Export Media Studio** for **100% GPU hardware encoding** (`NVENC` / `AMF` / `QSV` / `VideoToolbox` / `VAAPI`).

### Studio 3 — Picture Darkroom & Drag-and-Drop Quick Filters
1. **Open a Photo or Cover Art**: Switch to the **Picture** workspace and load any `PNG`, `JPEG`, `WebP`, or `AVIF` image.
2. **Drag-and-Drop Quick Filters**:
   - Open the **Quick Filter** panel (*Vintage Film*, *B&W Contrast*, *Vivid HDR*, *Cinematic Teal & Orange*, *Matte Fade*, and more).
   - **Drag any filter preset card directly onto the image canvas** (or click to apply) to preview and stack its look immediately.
3. **Grade & Add Typography**:
   - Monitor tonal balance on the live **RGB Histogram** while refining **Exposure**, **Photoshop-style Levels**, contrast, highlights, shadows, vibrance, and clarity.
   - Add custom **Text Overlay** layers with custom fonts, colors, outlines, and shadows—drag them directly on the canvas to position.
4. **Upscale & Export**: Optionally run AI upscaling and export at exact pixel dimensions in `PNG`, `JPEG`, `WebP`, or `AVIF`.

### Studio 4 — 4K GPU Export Media Studio & Memory Guard
1. **Choose Format & Resolution**: Open the wide no-scroll 3-column **Export Media Studio** and pick `MP4 H.265 (HEVC)`, `MP4 H.264 (AVC)`, `MOV ProRes 422`, `WebM VP9`, `MKV`, `MPEG-TS`, `GIF`, or lossless audio (`WAV`, `FLAC`, `MP3 320k`, `AAC 320k`) up to **4K UHD (3840×2160) @ 60 FPS**.
2. **Maximize GPU Speed**: Enable hardware GPU encoding (`NVENC`, `AMF`, `QSV`, `VideoToolbox`, or `VAAPI`) and **Max GPU Turbo** to utilize up to **100% GPU throughput** for fast renders.
3. **Configure RAM & GPU Memory Guard (Crash Prevention for Large 4K Renders)**:
   - Under **RAM & GPU Memory Guard**, select the sensitivity that matches your system memory:
     - **`Aggressive`**: Tightest RAM ceiling, frequent texture GC & chunk flushing — ideal for 8–16 GB RAM PCs or long 4K 60fps renders.
     - **`Standard`** *(Default)*: Balanced bounded streaming memory protection with full output quality.
     - **`Relaxed`**: Higher chunk buffers for 32–64 GB RAM workstations prioritizing maximum throughput.
   - Automatic IndexedDB crash-recovery checkpoints preserve your active project if a system interruption ever occurs.
4. **Verify & Render**: Run a **5-Second Preview Export** first to confirm audio/lyric/transition sync, then launch the full render with live ETA, elapsed timer, and stall diagnostics.

---

## 3. Complete Feature Reference

- **Audio Visualizer (18+ Templates & 5 Waveform Styles)**: *Radial Pulse*, *Orbit Particles*, *Depth Tunnel*, *Halo Eclipse*, *Celestial Ring*, *Sacred Geometry*, *Retro Horizon Grid*, *Harmonic Helix*, *Plasma Core*, *Spectrum Columns*, *Harmonic Spectrum*, *Waveform Horizon*, *Neon Wave*, *Silk Aurora*, *Prism Crest*, *Kinetic Turntable*, *Mirror Matrix*, and *Filter Floor*, plus 5 waveform overlays and live A/B visual compare.
- **Cinema & Atmosphere FX**: Vignette, 35mm Film Grain, CRT Scanlines, Beat-reactive Starfield/Particles, Beat Camera Shake & Zoom Punch, Kaleidoscope/Mirror Symmetry, Hue/Saturation grading, Cinema Letterbox (`1.85:1`, `2.35:1`), Watermark/Channel Tag, Beat Pulse Chromatic Aberration, and Beat-Fade.
- **Essential Lyrics**: AI Auto-Lyrics, `.LRC`/`.SRT` import & export, Flow Mode multi-cue drag, Beat-Grid Snapping, Rhythm Auto-Sync, Search & Jump, fine time-shift, batch case conversion, 6 animated caption styles, and **Intelligent `<0.5s` Adjacent Cue Merge** (batch, per-pair inline, Auto toggle, 1-click Undo).
- **Video NLE**: Zero-CPU 50GB+/1TB import, Premiere-style multi-track timeline (`V1/V2/V3+`, `P1+`, `T1`, `A1/A2/A3+`), drag-and-drop bin & desktop ingest, Multi-Select & `Shift+Drag` marquee batch deletion, **Wave** & **Dip to Black** transitions with `0.15s–4.00s` Transition Duration slider, Razor split, Speed Remap, 24 Smart Reframe presets, Rec.709 LUTs, native HQ preview, and direct GPU export handoff.
- **Picture Darkroom**: Drag-and-drop Quick Filters, live RGB histogram, Exposure & Levels, layer stack, interactive on-canvas Text Tool, AI upscale, multi-format output (`PNG`, `JPEG`, `WebP`, `AVIF`).
- **Export Media Studio**: Wide 3-column layout, 8 video + 5 audio formats, 720p/1080p/2K/4K UHD @ 30/60 FPS, 100% GPU hardware encoding, bounded streaming RAM protection with **Aggressive / Standard / Relaxed** Memory Guard sensitivity, 5s Preview Export, Batch Queue, and Export Diagnostics.
- **AI Creative Lab**: Lyria 3 Music Composer, 4K Image Lab & Keyframe Upscaling, Video Synthesis, and Voice Transcription.
- **Cloud, Projects & Updates**: Firebase project sync, portable `.json` project export/import, IndexedDB crash recovery, Hardware Auto-Optimizer, and verified Direct In-App GitHub Auto-Updates.

---

## 4. Keyboard Shortcuts (`?` / `Ctrl+K`)

Press **`?`** for the searchable shortcuts modal or **`Ctrl+K` / `Cmd+K`** for the Studio Command Palette:

| Category | Shortcut | Action |
| :--- | :--- | :--- |
| **Playback & Transport** | `Space` | Play / Pause |
| | `←` / `→` | Seek backward / forward `5s` |
| | `Shift + ←` / `→` | Fine seek `1s` |
| | `,` / `.` | Step `-1` / `+1` video frame |
| | `L` / `M` | Toggle loop / Mute audio |
| **Timeline, Video NLE & Lyrics** | `Shift + Drag` | Marquee multi-select clips on the Video NLE timeline |
| | `Delete` / `Backspace` | Delete all selected timeline clips simultaneously |
| | `I` / `O` | Set Trim In / Trim Out at playhead |
| | `S` / `B` | Split cue at playhead / Add timeline marker |
| | `Scroll` | Zoom waveform or sequence timeline |
| **Stage & Visuals** | `G` | Toggle Beat Guide overlay |
| | `[` / `]` / `0` | Scale visualizer `-10%` / `+10%` / reset `100%` |
| | `F` / `P` / `R` | Cinema Full-Stage / PNG Snapshot / Remix Look |
| **Workspace & History** | `Ctrl+K` / `Cmd+K` | Open Studio Command Palette |
| | `Ctrl+Z` / `Ctrl+Y` | Undo / Redo Studio & Timeline Edits |
| | `?` / `Esc` | Shortcuts modal / Close active modal |

---

## 5. Configuring Gemini AI Features (Optional)

All visualizers, Cinema FX, Video NLE editing, Picture Darkroom Quick Filters, mastering, manual/LRC lyrics, and 4K GPU exports work **100% offline** with no API key. To enable **AI Auto-Lyrics** and **AI Creative Lab**, obtain a key from **[Google AI Studio — API Keys](https://aistudio.google.com/apikey)**:

- **Inside the App**: Open **Settings → Gemini API Key** (or **File → Configure Gemini API Key...** in Windows Desktop) and paste your key. It is stored privately on the server / local `%APPDATA%\VEXORA Studio by TRGVC\.env` and never exposed to client bundles.
- **Start Menu (Windows)**: Open **Start Menu → VEXORA Studio by TRGVC → Configure Gemini API Key**.
- **Local Development (`.env`)**: Set `GEMINI_API_KEY="AIza..."` in `.env` and restart `npm run dev`.

---

## 6. Architecture, Testing & API Endpoints

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite 8, Web Audio API, Canvas 2D / `OffscreenCanvas` Workers, WebCodecs, Motion, `vite-plugin-pwa`.
- **Desktop & Backend (`electron/main.cjs`, `server.ts`)**: Electron 45 native Windows desktop shell with isolated preload bridge (`electron/preload.cjs`) + Express 4 server on port `3000` with FFmpeg GPU/CPU export pipelines, zero-copy media streaming, Gemini server proxy, and verified GitHub Releases auto-updater.

### Build, Type-Check & Test Commands
```bash
npm run lint                             # TypeScript type-check
npm run build                            # Production web + desktop server build
npx --yes tsx --test src/utils/*.test.ts # Run unit test suite
```

### Core Server API Endpoints

| Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Server health check & active version |
| `GET /api/app/update-config`, `POST /api/app/update-config` | Read or save connected GitHub repository (`owner/repo`) & auto-check preference |
| `GET /api/app/update-check` | Check GitHub Releases (with pre-release & rate-limit fallbacks) |
| `POST /api/app/update-install`, `GET /api/app/update-install/status`, `GET /api/app/update-install/download` | Download, verify (`MZ`/`PK` headers), launch on Windows, or deliver update asset to browser |
| `GET /api/installer/setup.exe`, `/api/installer/info` | Native Windows `setup.exe` installer download & metadata |
| `GET /api/export/capabilities`, `GET /api/system/hardware` | Hardware GPU encoder (`NVENC`, `AMF`, `QSV`, `VideoToolbox`, `VAAPI`), CPU, RAM & VRAM probe |
| `POST /api/export/mp4`, `POST /api/export/audio` | Multi-format 4K GPU/CPU video & lossless audio export pipelines |
| `POST /api/lyrics/transcribe` | Server-side Gemini audio-to-synced-lyrics transcription |

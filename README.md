# TRGVC Studio — Multi-Track Video NLE, Photo Darkroom, Audio Visualizer & Unified GPU Export

**TRGVC Studio** (`v2.3.0`) is an independent native Windows desktop and web production workstation unifying four creative studios and one 4K GPU delivery hub:

1. **Multi-Track Video NLE & Motion FX** — instant zero-CPU 50GB+ / 1TB import, optional background **Auto-Proxy** for 4K/HEVC/ProRes, multi-track drag-and-drop (`V1/V2/V3+`, `P1+`, `T1`, `A1/A2/A3+`), **real decoded audio waveforms & draggable Fade-In/Fade-Out handles on Track A1**, reload-free dual-deck transition playback with **Constant-Power equal-power audio crossfades**, **Live Broadcast Video Scopes** (`RGB Parade`, `Luma Waveform`, `Vectorscope`, `Histogram`), **Multi-Keyframe Motion Strip with diamond markers & Bezier easing**, **Resumable `.trgvc` projects with offline Media Relinker**, 36 stackable Optical & Lens VFX, and strict Constant Frame Rate (CFR) anti-stutter GPU export.
2. **Photo Darkroom & Quick Filters** — drag-and-drop **Quick Filters**, **Filter Gallery** (Radial/Motion Blur, Light Leaks, Emboss, Mosaic, Cross-Process), live RGB & Luma Histogram, Input Levels, 8-Band HSL, Composition Guides, non-destructive **History Snapshots**, draggable typography, 4K AI Upscale, and multi-format export.
3. **Audio Mastering, Visualizer & Essential Lyrics** — 18+ beat-reactive templates, Cinema FX, 3-band EQ, 4-mode dynamics compression, `-14 LUFS` loudness normalization, Flow Mode, AI transcription, and intelligent `<0.5s` adjacent lyric cue merging.
4. **Unified 4K GPU Export Studio & AI Creative Lab** — auto-synced Video NLE sequence export, **Batch Render Queue** with 1-click **Social Delivery Bundle (`16:9` + `9:16` + `1:1`)**, hardware GPU encoding (`NVENC`, `AMF`, `QSV`, `VideoToolbox`, `VAAPI`), configurable **RAM & GPU Memory Guard** (`Aggressive`, `Standard`, `Relaxed`), plus Lyria 3 music, 4K Image Lab, Video synthesis, and voice transcription.

---

## Table of Contents

1. [Tutorial: How to Install & Update TRGVC Studio](#1-tutorial-how-to-install--update-trgvc-studio)
   - [Option A — Run Instantly in Your Browser (or Install as Offline PWA)](#option-a--run-instantly-in-your-browser-or-install-as-offline-pwa)
   - [Option B — Native Windows 10/11 Desktop Installer (`setup.exe` + `SHA256SUMS.txt`)](#option-b--native-windows-1011-desktop-installer-setupexe--sha256sumstxt)
   - [Option C — Direct In-App Updates (GitHub Auto-Update Center)](#option-c--direct-in-app-updates-github-auto-update-center)
   - [Option D — Run or Build Locally from Source](#option-d--run-or-build-locally-from-source)
2. [Tutorial: How to Use Each Studio (Step-by-Step)](#2-tutorial-how-to-use-each-studio-step-by-step)
   - [Studio 1 — Multi-Track Video NLE, Broadcast Scopes & `.trgvc` Projects](#studio-1--multi-track-video-nle-broadcast-scopes--trgvc-projects)
   - [Studio 2 — Photo Darkroom, Quick Filters & History Snapshots](#studio-2--photo-darkroom-quick-filters--history-snapshots)
   - [Studio 3 — Audio Mastering, Visualizer & Essential Lyrics](#studio-3--audio-mastering-visualizer--essential-lyrics)
   - [Studio 4 — Unified 4K GPU Export Studio & Batch Render Queue](#studio-4--unified-4k-gpu-export-studio--batch-render-queue)
3. [Complete Feature Reference](#3-complete-feature-reference)
4. [Keyboard Shortcuts (`?` / `Ctrl+K`)](#4-keyboard-shortcuts---ctrlk)
5. [Configuring Gemini AI Features (Optional)](#5-configuring-gemini-ai-features-optional)
6. [Architecture, Testing & API Endpoints](#6-architecture-testing--api-endpoints)

---

## 1. Tutorial: How to Install & Update TRGVC Studio

### Option A — Run Instantly in Your Browser (or Install as Offline PWA)
1. Open the app URL (or `http://localhost:3000` when running locally) in **Google Chrome** or **Microsoft Edge** for full WebCodecs GPU acceleration and `OffscreenCanvas` worker rendering.
2. Click **Launch TRGVC Studio** on the landing page to enter the workstation immediately.
3. *(Optional)* Click the **Install** icon in the browser address bar to install TRGVC Studio as a standalone offline-capable desktop PWA.

### Option B — Native Windows 10/11 Desktop Installer (`setup.exe` + `SHA256SUMS.txt`)
Install the self-contained 64-bit Windows desktop application (**no external Node.js, npm, or browser required**):

1. **Get `setup.exe`**:
   - **From GitHub Releases**: Open **[stbtamas/trgvc-studio Releases](https://github.com/stbtamas/trgvc-studio/releases)** and download `setup.exe` alongside its verified `SHA256SUMS.txt` checksum (automatically built, type-checked, unit-tested, and published on `windows-latest` via `.github/workflows/build-windows-setup.yml` with lockfile-safe npm + Electron caching).
   - **From Inside the Running App**: Click **File → Windows Desktop setup.exe** (or the status bar installer button).
   - **Build Locally on Windows**:
     ```bash
     npm install
     npm run lint
     npm test
     npm run build:setup-exe
     ```
     This builds the production bundle and outputs **`release/setup.exe`** (NSIS installer with multi-size icon, Start Menu & Desktop shortcuts, and clean uninstaller).
2. **Install**:
   - Double-click **`setup.exe`** *(if Windows SmartScreen prompts for an unsigned build, click **More info → Run anyway**)*.
   - Pick your install folder (defaults to per-user `%LOCALAPPDATA%\Programs\TRGVC Studio`, no administrator elevation needed).
   - Launch **TRGVC Studio** from your Desktop or Start Menu.

### Option C — Direct In-App Updates (GitHub Auto-Update Center)
TRGVC Studio is pre-connected to **`stbtamas/trgvc-studio`** for direct in-app updates in both the native Windows desktop app and browser/local server sessions:

1. Inside TRGVC Studio, open **Help → Check for GitHub Updates...** (or click the **v2.3.0 / Updates** button in the top bar or Start page).
2. Keep **Automatically check GitHub Releases on startup** enabled to receive non-blocking update prompts with full per-version changelogs whenever a newer release is published.
3. Click **Update Now to vX.Y.Z**:
   - **Windows Desktop App**: Downloads the verified `setup.exe` across GitHub's HTTPS CDN redirects (`github.com` / `*.githubusercontent.com`), validates its Windows PE executable header, stops the embedded backend cleanly, launches the installer via Windows ShellExecute, and exits so the upgrade completes in place.
   - **Web / Local Server Sessions**: Downloads and verifies the release asset (or applies Service Worker bundle updates with one click via **Reload Into New Version**).

### Option D — Run or Build Locally from Source
**Prerequisites**: **Node.js `v22+`** and **FFmpeg** on `PATH` (for GPU/CPU video muxing, mastering, and hardware encoding).

```bash
# 1. Clone the repository and install dependencies
git clone https://github.com/stbtamas/trgvc-studio.git
cd trgvc-studio
npm install

# 2. (Optional) Configure .env for AI Creative Lab / Auto-Lyrics or private GitHub repos
cp .env.example .env
# Edit .env to set GEMINI_API_KEY and/or GITHUB_UPDATE_REPO

# 3. Start the studio (Express backend + Vite frontend on http://localhost:3000)
npm run dev
```

Open **`http://localhost:3000`** in Chrome or Edge.

---

## 2. Tutorial: How to Use Each Studio (Step-by-Step)

### Studio 1 — Multi-Track Video NLE, Broadcast Scopes & `.trgvc` Projects
1. **Zero-CPU Instant Import & Auto-Proxy**:
   - Click **Import** (or drag files directly from Windows Explorer / Finder). Large **50 GB+ / 1 TB** `MP4`, `MOV`, `HEVC/H.265`, `ProRes`, `MKV`, and RAW files import instantly without blocking CPU transcoding.
   - Toggle **Auto-Proxy** in the Project Media Bin header to automatically build smooth background H.264 GPU proxies whenever you import 4K, HEVC, ProRes, or large (`>250 MB`) footage.
2. **Real Audio Waveforms & Draggable Fade Handles on Track A1**:
   - Track **A1** decodes real audio waveform peaks for every imported video clip.
   - Drag the amber top-left / top-right **Fade-In** and **Fade-Out** corner handles directly on Track A1 to sculpt smooth audio ramps, or click the inline **dB gain** and **Mute** buttons per clip.
3. **Broadcast Transition Audio & Dual-Deck Playback**:
   - Select any cut between clips, open **Effects & VFX → Transitions**, and pick **Wave**, **Dip to Black**, Cross Dissolve, Slide, Zoom, or Wipe with a `0.15s–4.00s` duration slider.
   - Reload-free Deck A / Deck B pre-cueing pairs with **Constant-Power equal-power audio crossfades** (`cos/sin` preview + lossless `48kHz` PCM `acrossfade qsin` + soft peak limiter on export) so audio transitions stay smooth with zero pops or volume dips.
   - Use **`J` / `K` / `L`** multi-speed shuttle (`-8×` to `+8×`), `,` / `.` frame stepping, `Full / 1/2 / 1/4` playback resolution scaling, and Global **FX Bypass (`Shift+E`)**.
4. **Live Broadcast Video Scopes & Multi-Keyframe Motion**:
   - Open **Color Grading** to inspect live **RGB Parade**, **Luma Waveform**, **Vectorscope**, and **Histogram** scopes with IRE/SMPTE graticules and Before/After Split Compare.
   - Open **Effects & VFX → Motion** to place multiple **Keyframe Diamonds** along the clip progress strip with **`Linear`**, **`Ease In-Out`**, **`Ease Out`**, and **`Bezier`** easing curves for Position, Scale, Rotation, and Opacity.
5. **Save & Resume `.trgvc` Video Projects + Offline Media Relinker**:
   - Click **Save .trgvc** in the Video Editor header to download a compact project file preserving every clip, cut, transition, fade, track, color grade, VFX stack, title overlay, and keyframe.
   - Click **Open .trgvc** anytime to resume editing—if source files aren't loaded yet, the built-in **Media Relinker** lets you select the source files once and auto-matches them back onto the timeline.
   - Switching to **Export**, **Photo**, or **Audio** tabs keeps your Video Editor sequence alive in memory and auto-syncs it straight into the Unified Export Studio.

### Studio 2 — Photo Darkroom, Quick Filters & History Snapshots
1. **Open a Photo or Grab a Video Frame**: Switch to **Photo Studio** (`Alt+3`), load any `PNG`, `JPEG`, `WebP`, or `AVIF` image, or click **Export Frame** inside the Video Editor Program Monitor to send the active video frame straight into Photo Studio.
2. **Drag-and-Drop Quick Filters & Filter Gallery**: Drag any Quick Filter card onto the canvas or apply pixel-rendered **Filter Gallery** looks (*35mm Film Burn*, *Cyber Prism Leak*, *Cross-Process 90s*, *Radial Zoom Focus*, *Motion Pan Streak*, *Emboss*, *Solarize*, *Mosaic*).
3. **Grade, Snapshot & Export**: Monitor tonal balance on the live **RGB & Luma Histogram** while refining Exposure, **Input Levels**, 8-Band HSL, and Composition Guides (*Rule of Thirds*, *Golden Ratio*, *Crosshair*). Save non-destructive **History Snapshots** for instant A/B recall, add draggable text overlays, optionally run 4K AI Upscale, and export in `PNG`, `JPEG`, `WebP`, or `AVIF`.

### Studio 3 — Audio Mastering, Visualizer & Essential Lyrics
1. **Load Audio & Cover Art**: Drag and drop `MP3`, `WAV`, `FLAC`, `M4A`, or `OGG` files for automatic **BPM** & **Musical Key** detection plus palette extraction from album artwork.
2. **Master Audio**: Dial in 3-band EQ, 4-mode dynamics compression, `-14 LUFS` loudness normalization, stereo width, and fades with live A/B bypass.
3. **Visualizer & Essential Lyrics**: Pick from **18+ beat-reactive templates**, Cinema & Atmosphere FX, AI Auto-Lyrics or `.LRC`/`.SRT` import, Beat-Grid Snap, Flow Mode, and **Intelligent `<0.5s` Adjacent Cue Merge** with 1-click Undo.

### Studio 4 — Unified 4K GPU Export Studio & Batch Render Queue
1. **Auto-Synced Multi-Studio Delivery (`Alt+5`)**: Switch directly to **Export** from Video Editor, Visualizer, Audio, or Photo Studio—your active Video NLE sequence automatically syncs into **Video Export** without losing your edits.
2. **Format, Orientation & Verified CFR GPU Encoding**: Pick `MP4 H.265 (HEVC)`, `MP4 H.264`, `MOV ProRes 422`, `WebM VP9`, `MKV`, `MPEG-TS`, `GIF`, or lossless audio up to **4K UHD (3840×2160) @ 60 FPS** in **Horizontal (`16:9`)**, **Vertical (`9:16`)**, **Square (`1:1`)**, or **Portrait (`4:5`)** with automatic FFmpeg 4.x–8.x Constant Frame Rate (CFR) encoding (`-fps_mode cfr` / `-vsync cfr`), frame-exact multi-clip `concat`/`xfade` mastering, **NVENC / AMF / QSV / VideoToolbox / VAAPI** GPU acceleration, automatic post-export `ffprobe` video/audio duration integrity verification, and HTTP Range-capable disk downloads.
3. **Batch Render Queue & 1-Click Social Delivery Bundle**:
   - Click **`+ Queue`** to queue the current format/aspect configuration, or click **`+ Social Bundle`** to queue **16:9 YouTube**, **9:16 TikTok/Reels**, and **1:1 Square** deliverables in one click.
   - Reorder or remove queued jobs, then click **`Render Queue (N)`** to render and download every deliverable sequentially with live per-job progress.
4. **RAM & GPU Memory Guard**: Choose **`Aggressive`**, **`Standard`** *(Default)*, or **`Relaxed`** memory ceilings alongside IndexedDB crash recovery checkpoints for reliable long 4K renders.

---

## 3. Complete Feature Reference

- **Multi-Track Video NLE**: Zero-CPU 50GB+/1TB import, persisted **Auto-Proxy** toggle, multi-track timeline (`V1/V2/V3+`, `P1+`, `T1`, `A1/A2/A3+`), **real decoded Track A1 audio waveforms with draggable Fade-In/Fade-Out handles & per-clip gain/mute**, reload-free Dual-Deck transition preview, **Constant-Power transition audio crossfades** & lossless PCM FFmpeg seams, **Live Broadcast Scopes** (`RGB Parade`, `Luma Waveform`, `Vectorscope`, `Histogram`), **Multi-Keyframe Motion Diamond Strip with Bezier easing**, **Resumable `.trgvc` Projects + Media Relinker**, `J/K/L` shuttle, `Full/1/2/1/4` proxy preview, Global FX Bypass, 36 stackable Optical & Lens VFX, Wave & Dip-to-Black transitions (`0.15s–4.00s`), Multi-Select & `Shift+Drag` marquee delete, and strict CFR GPU export.
- **Photo Darkroom**: Drag-and-drop Quick Filters, 8 pixel-rendered Filter Gallery presets, non-destructive History Snapshots, live RGB & Luma Histogram, Input Levels, 8-Band HSL, Composition Guides, interactive Text Tool, 4K AI Upscale, and `PNG`/`JPEG`/`WebP`/`AVIF` export.
- **Audio Mastering, Visualizer & Lyrics**: 18+ beat-reactive templates, 5 waveform styles, Cinema FX, 3-band EQ, compressor, `-14 LUFS` loudness normalization, Album Batch Studio, AI Auto-Lyrics, `.LRC`/`.SRT` export, Flow Mode, and `<0.5s` smart cue merge.
- **Unified Export Studio**: One full-page 3-column hub for Video, Visualizer, Audio, and Stills, auto-synced with the live Video Editor, **Batch Render Queue + 1-click Social Bundle (`16:9` + `9:16` + `1:1`)**, 4K 60fps GPU hardware encoding, live ETA/FPS/slice telemetry, and **Aggressive / Standard / Relaxed** Memory Guard.
- **AI Creative Lab**: Lyria 3 Music Composer, 4K Image Lab & Upscaling, Video Synthesis, Live Voice, and Mic Transcribe.
- **Desktop, Projects & Verified Updates**: Native Windows `setup.exe` with `SHA256SUMS.txt`, searchable Changelog Center, portable `.trgvc` & `.json` projects, IndexedDB crash recovery, Hardware Auto-Optimizer, and verified Direct In-App GitHub Updates (`stbtamas/trgvc-studio`).

---

## 4. Keyboard Shortcuts (`?` / `Ctrl+K`)

Press **`?`** for the searchable shortcuts modal or **`Ctrl+K` / `Cmd+K`** for the Studio Command Palette:

| Category | Shortcut | Action |
| :--- | :--- | :--- |
| **Workspaces** | `Alt+1` – `Alt+5` | Switch Audio · Video · Photo · AI Lab · Export Studio |
| **Playback & Transport** | `Space` | Play / Pause |
| | `J` / `K` / `L` | Reverse shuttle (`-8×`) / Pause / Forward shuttle (`+8×`) |
| | `,` / `.` | Step `-1` / `+1` video frame (`Shift` for 10 frames) |
| | `←` / `→` | Seek backward / forward `5s` (`Shift` for `1s`) |
| | `L` / `M` | Toggle loop (Visualizer) / Mute audio |
| **Timeline, Video NLE & Lyrics** | `Shift + Drag` | Marquee multi-select clips on the Video NLE timeline |
| | `Delete` / `Backspace` | Delete all selected timeline clips simultaneously |
| | `Shift + E` | Toggle Global FX Bypass in Program Monitor |
| | `I` / `O` | Set Trim In / Trim Out at playhead |
| | `S` / `B` | Split cue at playhead / Add timeline marker |
| **Stage & History** | `G` / `F` / `P` / `R` | Beat Guide / Cinema Full-Stage / PNG Snapshot / Remix Look |
| | `Ctrl+K` / `Ctrl+Z` / `Ctrl+Y` | Command Palette / Undo / Redo |

---

## 5. Configuring Gemini AI Features (Optional)

All Video NLE editing, Broadcast Scopes, Keyframes, Photo Darkroom tools, Audio Mastering, Visualizers, manual/LRC lyrics, and 4K GPU exports work **100% offline** with no API key. To enable **AI Auto-Lyrics** and **AI Creative Lab**, obtain a key from **[Google AI Studio — API Keys](https://aistudio.google.com/apikey)**:

- **Inside the App**: Open **Settings → Gemini API Key** (or **File → Configure Gemini API Key...** in Windows Desktop) and paste your key. It is stored privately on the server / local `%APPDATA%\TRGVC Studio\.env` and never exposed to client bundles.
- **Start Menu (Windows)**: Open **Start Menu → TRGVC Studio → Configure Gemini API Key**.
- **Local Development (`.env`)**: Set `GEMINI_API_KEY="AIza..."` in `.env` and restart `npm run dev`.

---

## 6. Architecture, Testing & API Endpoints

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite 8, Web Audio API, Canvas 2D / `OffscreenCanvas` Workers, WebCodecs, Motion, `vite-plugin-pwa`.
- **Desktop & Backend (`electron/main.cjs`, `server.ts`)**: Electron 45 native Windows desktop shell with isolated preload bridge (`electron/preload.cjs`) + Express 4 server on port `3000` with FFmpeg GPU/CPU CFR export pipelines, zero-copy media streaming, Gemini server proxy, and verified GitHub Releases auto-updater.

### Build, Type-Check & Test Commands
```bash
npm run lint           # TypeScript type-check (tsc --noEmit)
npm test               # Run full cross-platform unit test suite (Windows/macOS/Linux, node:test via tsx)
npm run build          # Production web + desktop server build
npm run build:setup-exe # Build native Windows NSIS installer (release/setup.exe)
```

### Core Server API Endpoints

| Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Server health check & active version |
| `GET /api/app/update-config`, `POST /api/app/update-config` | Read or save connected GitHub repository (`stbtamas/trgvc-studio`) & auto-check preference |
| `GET /api/app/update-check` | Check GitHub Releases (with pre-release & rate-limit fallbacks) |
| `POST /api/app/update-install`, `GET /api/app/update-install/status`, `GET /api/app/update-install/download` | Download, verify (`MZ`/`PK` headers), launch on Windows, or deliver update asset to browser |
| `GET /api/installer/setup.exe`, `/api/installer/info` | Native Windows `setup.exe` installer download & metadata |
| `GET /api/export/capabilities`, `GET /api/system/hardware` | Hardware GPU encoder (`NVENC`, `AMF`, `QSV`, `VideoToolbox`, `VAAPI`), CPU, RAM & VRAM probe |
| `POST /api/video-editor/export/start`, `GET /api/video-editor/export/:id/status` | Live-tracked multi-track CFR GPU video sequence export & batch render queue backend |
| `POST /api/export/mp4`, `POST /api/export/audio` | Multi-format 4K GPU/CPU visualizer video & lossless audio export pipelines |
| `POST /api/lyrics/transcribe` | Server-side Gemini audio-to-synced-lyrics transcription |

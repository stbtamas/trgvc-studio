# VEXORA Studio by TRGVC — Audio Visualizer, Mastering & Lyric Video Studio

**VEXORA Studio by TRGVC** (`v2.0.0`) is a standalone desktop & web studio for building beat-reactive music visualizers, cinema-grade FX, mastered audio tracks, synced animated lyrics, and GPU-accelerated video & lossless audio masters up to **4K 60 FPS** and **100 GB**.

---

## Table of Contents

1. [One-Click Native Windows Installer (`setup.exe`)](#1-one-click-native-windows-installer-setupexe)
2. [Local Development & Verification](#2-local-development--verification)
3. [Key Studio Features (v2.0.0)](#3-key-studio-features-v200)
   - [18 Beat-Reactive Visualizer Templates & 5 Waveform Styles](#18-beat-reactive-visualizer-templates--5-waveform-styles)
   - [Cinema & Atmosphere FX Engine (Live + 4K Export Parity)](#cinema--atmosphere-fx-engine-live--4k-export-parity)
   - [Template Transitions (Cut, Fade, Zoom & Slide)](#template-transitions-cut-fade-zoom--slide)
   - [Pro Stage Workflow, Meters, Command Palette & Undo/Redo](#pro-stage-workflow-meters-command-palette--undoredo)
   - [Post-Processing, Beat-Fade & Film Optics](#post-processing-beat-fade--film-optics)
   - [Pro Audio Mastering, Key Detection & Visualizer EQ](#pro-audio-mastering-key-detection--visualizer-eq)
   - [Synced Lyrics Studio, Flow Mode, Search, Case, `.LRC` & AI Auto-Lyrics](#synced-lyrics-studio-flow-mode-search-case-lrc--ai-auto-lyrics)
   - [11 Curated Palettes, Custom Accent Pickers, 8 Presets & Project Manager](#11-curated-palettes-custom-accent-pickers-8-presets--project-manager)
   - [GPU-Accelerated Multi-Format Export, 5s Preview & Diagnostics](#gpu-accelerated-multi-format-export-5s-preview--diagnostics)
4. [Keyboard Shortcuts (`?` / `Ctrl+K`)](#4-keyboard-shortcuts---ctrlk)
5. [Configuring Gemini AI Auto-Lyrics (Optional)](#5-configuring-gemini-ai-auto-lyrics-optional)
6. [Architecture, Directory Layout & API Endpoints](#6-architecture-directory-layout--api-endpoints)

---

## 1. One-Click Native Windows Installer (`setup.exe`)

Install **VEXORA Studio by TRGVC v2.0.0** on **Windows 10/11 (64-bit)** using a single self-extracting native executable — no manual unzipping, multi-step wizard, or terminal commands required.

### How to Get `setup.exe`
1. **GitHub Actions / Releases (Automatic when published to GitHub)**:
   - Every push to `main`/`master` (or manual click of **Actions → Build Windows setup.exe → Run workflow**) automatically builds and uploads **`setup.exe`** as a downloadable build artifact.
   - Pushing a version tag (e.g. `git tag v2.0.0 && git push origin v2.0.0`) automatically publishes **`setup.exe`** directly onto your repository's **Releases** page.
2. **Inside the Running App**: Click **Windows setup.exe** in the studio status bar (or **File / Export → Windows Desktop setup.exe**, or `/api/installer/setup.exe`) and click **Download setup.exe**.
3. **Build Locally from Source (Windows / macOS / Linux)**:
   ```bash
   npm install
   npm run build:setup-exe
   ```
   Outputs a ready-to-distribute **`release/setup.exe`** with pre-built `dist/` and embedded `dist-desktop/server.cjs` inside (on Windows you can also double-click `Build-Installer-EXE.cmd`).

### Run `setup.exe` on Windows 10/11
1. Double-click **`setup.exe`** *(if Windows SmartScreen prompts for an unsigned local build, click **More info → Run anyway**)*.
2. In the native Windows setup dialog, optionally pick a custom **Install Folder** (`Browse...`), toggle **Create Desktop shortcut** / **Launch after install**, paste your optional **Gemini API key** (or leave blank to skip), and click **Install VEXORA Studio by TRGVC**. The native PE32+ x64 installer automatically:
   - Extracts the embedded **VEXORA Studio by TRGVC** native desktop bundle into a temporary staging folder and cleans it up on completion.
   - Downloads the genuine **Native Windows Desktop Engine (`VEXORA Studio by TRGVC.exe`)** and portable **FFmpeg** (with NVENC/AMF/QSV & H.265 support) automatically without requiring `winget` or Administrator rights.
   - Installs per-user into your selected folder (default `%LOCALAPPDATA%\Programs\VEXORA Studio by TRGVC`, *zero UAC prompts*) while preserving any existing `.env` configuration on upgrades.
   - Generates the **TRGVC** desktop icon, creates **Desktop (`VEXORA Studio by TRGVC`)** and **Start Menu (`VEXORA Studio by TRGVC`)** shortcuts (*Configure Gemini API Key*, *Check for Updates*, *Uninstall*), registers an entry in Windows **Installed Apps**, and launches **`VEXORA Studio by TRGVC.exe`** immediately as a true native Windows desktop application.

### Installing Directly from a GitHub Clone (No `setup.exe`)
If you cloned or downloaded the source ZIP from GitHub, double-click **`Install-VEXORA-Studio-by-TRGVC.cmd`** (or run `windows\install.ps1`). If pre-built bundles are absent, the installer automatically installs build dependencies (`npm install --include=dev`) — even downloading a temporary portable Node.js if needed — builds the studio, and installs the native Windows desktop app.

### Automatic Updates & Offline PWA
- **Installed PWA / Web App**: Installable directly from Chrome/Edge and updated automatically in the background via Workbox Service Worker (`vite-plugin-pwa`).
- **Windows Desktop App**: Runs a non-blocking update check on launch via `windows/update.ps1` (also reachable via Start Menu → *Check for VEXORA Updates* or inside the **Windows App** dialog).

---

## 2. Local Development & Verification

### Prerequisites
- **Node.js** `v20+`
- **FFmpeg** on `PATH` (for server-side video/audio muxing, mastering, and GPU hardware encoding)

### Run Locally
```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure environment variables for AI Auto-Lyrics
cp .env.example .env
# Edit .env and set GEMINI_API_KEY="AIza..."

# 3. Start the studio (Express API + Vite on http://localhost:3000)
npm run dev
```

### Type-Check, Build & Unit Tests
```bash
# Type-check (TypeScript)
npm run lint

# Production bundle
npm run build

# Run the full unit test suite (250 tests)
npx --yes tsx --test src/utils/*.test.ts
```

Open **`http://localhost:3000`** in Chrome or Edge for full WebCodecs GPU acceleration and OffscreenCanvas worker rendering.

---

## 3. Key Studio Features (v2.0.0)

### 18 Beat-Reactive Visualizer Templates & 5 Waveform Styles
Every template uses Gaussian and temporal spectrum smoothing for fluid studio motion. Six templates feature an **Empty Core** center aperture crafted to frame logos, album art, or centered lyrics cleanly:

| Template | Style Tag | Highlights |
| :--- | :--- | :--- |
| **Radial Pulse** | `Empty Core` | Open-center frequency halo with layered gradient rays & reactive shockwave rings |
| **Orbit Particles** | `Empty Core` | Open-center orbital constellation with silky motion trails & perimeter harmonic arcs |
| **Depth Tunnel** | `Empty Core` | Open-portal perspective tunnel expanding outward from a clear central aperture on every beat |
| **Halo Eclipse** | `Empty Core` | Empty-center liquid corona ring with counter-flowing harmonic splines & beat ripples |
| **Celestial Ring** | `Empty Core` | Open-center orbital arc ring with sweeping comet trails & outward starlight |
| **Sacred Geometry** | `Empty Core` | Counter-rotating polygonal star mandala with golden-ratio concentric geometry |
| **Retro Horizon Grid** | `Synthwave` | Perspective neon laser floor, synthwave sunset disc & bass-reactive mountain ridges |
| **Harmonic Helix** | `Twin DNA` | Counter-rotating sinusoidal energy strands linked by spectrum-driven harmonic rungs |
| **Plasma Core** | `Liquid Orb` | Morphing fluid energy sphere pulsing with multi-harmonic sine ripples & luminous core |
| **Spectrum Columns** | `64-Band EQ` | Precision studio analyzer bars with peak-hold caps & sub-bass glow |
| **Harmonic Spectrum** | `Pro Mirror` | Broadcast-grade mirrored capsule spectrum with Gaussian smoothing & floating peak beads |
| **Waveform Horizon** | `Oscilloscope` | Layered ribbon oscillators across a rhythmic harmonic horizon |
| **Neon Wave** | `Bezier Flow` | Mirrored quadratic Bezier spline ribbons with luminous harmonic contours |
| **Silk Aurora** | `Silk Flow` | Fluid multi-layer northern-lights Bezier ribbons with luminous crests |
| **Prism Crest** | `Liquid Peaks` | Layered crystalline frequency horizons with glossy ridge highlights & mirror reflection |
| **Kinetic Turntable** | `Groove Sync` | Rotating vinyl disc driven by tempo with outer radial frequency teeth |
| **Mirror Matrix** | `Dual Meter` | Dual symmetric LED studio meter columns reflecting bass & mid peaks |
| **Filter Floor** | `EQ Floor` | Bottom-docked logarithmic spectrum bar chart shaped by high-pass & low-pass filters |

- **5 Waveform Styles** (`Visualizer Style` panel): Switch between **Auto** (*Template Default*), **Line**, **Bars**, **Circular**, and **Particle Stream** to layer custom amplitude geometry over any template.

### Cinema & Atmosphere FX Engine (Live + 4K Export Parity)
Dedicated **Cinema & Atmosphere** section inside the Inspector renders identically on the live stage and in 4K exports:
- **Cinema Vignette** (`0–100%`), **Analog 35mm Film Grain** (`0–60%`), and **CRT / Studio Scanlines** (`0–65%`).
- **Ambient Floating Particles / Starfield** (`0–100%`) accelerated by beats while respecting open-center apertures.
- **Beat Camera Shake** (`0–100%`) & **Beat Camera Zoom Punch** (`0–100%`) triggered precisely on kick impulses.
- **Kaleidoscope / Mirror Symmetry** (`Off`, `Mirror X`, `Mirror Y`, `Quad`).
- **Real-Time Color Grading**: Live **Hue Shift** (`-180°` to `+180°`) and **Saturation** (`40%` to `180%`).
- **Cinema Letterbox Bars** (`Off`, `1.85:1`, `2.35:1`) and **Custom Stage Watermark / Channel Tag** (text, opacity, 4 corner placements).

### Template Transitions (Cut, Fade, Zoom & Slide)
- **4 Transition Styles**: Choose **Cut** (*Instant*), **Fade** (*Crossfade dissolve*), **Zoom** (*Outgoing expand + incoming focus morph*), or **Slide** (*Directional stage glide*) inside **Visualizer Style → Template Transition**.
- **Configurable Duration**: Fine-tune duration from `0.15s` to `2.5s` via slider or quick presets (`0.3s`, `0.6s`, `1.0s`, `1.8s`), with a one-click **Preview** button to test transitions live on stage.
- **Studio & Export Parity**: Smooth 60 FPS dual-layer offscreen compositing animates live template switching (whether playing or paused) and renders deterministically on **Auto-Switch** boundaries during both live playback and full video exports.

### Pro Stage Workflow, Meters, Command Palette & Undo/Redo
- **Studio Command Palette (`Ctrl+K` / `Cmd+K`)**: Fuzzy instant launcher across all 18 templates, 11 palettes, 8 presets, stage tools, Inspector sections, and export actions.
- **Full Undo / Redo History (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`)**: 40-snapshot history stack covering visual settings and lyric edits.
- **A/B Visual Compare (`A ↔ B`)**: Compare two complete visual setups live on the same track.
- **Smart Look Randomizer (`Remix`, `R`)**: Curated instant visual remixer (undoable via `Ctrl+Z`).
- **Instant High-Res PNG Stage Snapshot (`P`)**: Download a crisp rendered still frame with all Cinema FX & lyrics applied.
- **Cinema Full-Stage Mode (`F`)**: Collapse sidebars for distraction-free full-stage preview.
- **Safe-Area Guides (`16:9 Broadcast` / `9:16 Reels & TikTok`)**: Non-exported alignment guides overlaid on stage.
- **Live Bass / Mid / High / Peak dB Meter Strip**: Real-time zero-re-render audio telemetry HUD docked beside the stage.
- **Timeline A-B Loop Region**: Set `A` and `B` markers on the waveform timeline to loop any chorus or verse automatically.

### Post-Processing, Beat-Fade & Film Optics
- **Beat Pulse Overlay**: Toggleable screen-wide chromatic aberration impulse synced directly to every detected kick drum hit for high-energy visual punch.
- **Beat-Fade**: Kick-drum-synchronized **Volume Duck**, **Visual Opacity**, or **Duck + Opacity** transitions scoped to **Lyric Transitions** or **Every Kick**, with adjustable **Depth** (`10%–85%`) and **Release** (`80–600 ms`).
- **Dynamic Breathing Outer Glow**, **Glow Bloom Post-Processing**, **Motion Blur** (`0–85%`), **Chromatic Aberration**, and **Beat Strobe Flash**.
- **Direct Stage Control**: Drag the visualizer or lyrics directly on canvas, scroll to scale (`50%–300%`), rotate (`-180°` to `+180°`), adjust opacity, and snap to the **Beat Guide** overlay.

### Pro Audio Mastering, Key Detection & Visualizer EQ
- **Pro Audio Editor (Live Preview + Export)**: Output Volume (`-24 dB` to `+12 dB`), Stereo Pan, 3-Band Mastering EQ (`120 Hz` / `1.2 kHz` / `6.5 kHz`), 4-mode Dynamics Compressor, `-14 LUFS` Loudness Normalization, Fade In/Out (`0–10s`), 4 Mastering Presets, and A/B Bypass.
- **Visualizer Frequency Filter**: Independent High-Pass, Low-Pass, and Input Gain controls.
- **BPM, Musical Key & Timeline Editor**: Automatic BPM and musical key detection with Camelot badge, Tap Tempo, manual BPM override, `±10 ms` phase offset, zoomable waveform timeline, A-B Loop Region, draggable trim handles, frame stepping, and markers.

### Synced Lyrics Studio, Flow Mode, Search, Case, `.LRC` & AI Auto-Lyrics
- **Flow Mode (Multi-Cue Drag)**: Select and drag multiple lyric cues together while keeping exact relative timing gaps locked.
- **Lyrics Productivity Bar**: Live **Search & Jump** filter, quick fine time-shift (`-0.5s`, `-0.1s`, `+0.1s`, `+0.5s`), batch case transformer (`UPPER`, `Title`, `Sent.`), and one-click **`.LRC`** + **`.SRT`** subtitle export.
- **Beat-Grid Snapping & Rhythm Auto-Sync**: Snap cues to `1/2 Beat`, `1 Beat`, or `Bar` subdivisions, or run automatic rhythm sync.
- **6 Animated Caption Styles**: *Karaoke*, *Editorial*, *Impact*, *Typewriter*, *Caption Box*, and *Neon Outline* with customizable font weight, letter spacing, shadow intensity, and stage placement.
- **AI Auto-Generate Lyrics**: Transcribes vocals via Gemini scoped to your active trim range (supports uploads up to **500 MB**).

### 11 Curated Palettes, Custom Accent Pickers, 8 Presets & Project Manager
- **11 Curated Palettes + Custom Accent Pickers**: *TRGVC Nocturne*, *Orchid Haze*, *Cyan Drift*, *Spotify Signal*, *Nocturne Silver*, *Solar Flare*, *Tokyo Crimson*, *Emerald Matrix*, *Royal Cobalt*, *Velvet Gold*, and *Ultraviolet Mist* — plus live **Custom Primary & Secondary Hex Color Pickers** and **Sync with Album Art** (`node-vibrant`).
- **8 Built-In Studio Presets**: *Nocturne Halo*, *Neon Bass Club*, *Cyber Depth Tunnel*, *Editorial Vinyl*, *Anamorphic Cinema*, *Synthwave Sunset*, *Sacred Meditation*, and *Tokyo Neon Rush* — plus unlimited custom presets.
- **Project Manager & Auto-Backup**: Save, load, duplicate, auto-recover, or exchange portable `.json` project files.

### GPU-Accelerated Multi-Format Export, 5s Preview & Diagnostics
- **5-Second Preview Export**: Run the exact export render pipeline over a short **5-second buffer** (with one-click jump to the first lyric cue) to play back and verify lyric, beat-reactive effect, and audio sync before committing to a full-length render.
- **Export Diagnostic Log & Stall Watchdog**: Live diagnostic telemetry inside the Export modal tracks frame render timestamps against audio playhead position, reports sync drift, and alerts immediately if the render pipeline stalls during long-duration or vertical (`9:16`) exports.
- **Export Stream Modes**: Export **Video + Audio**, **Video Only**, or **Audio Only**.
- **Video Formats**:
  - `MP4 · H.265 (HEVC)` — high-efficiency 4K/60 FPS with GPU hardware encoding
  - `MP4 · H.264 (AVC)` — universal compatibility for social media & video editors
  - `WebM · VP9` — open web & YouTube streaming format
  - `MOV · Studio Master` — QuickTime H.264 + uncompressed PCM audio for NLEs
- **Audio-Only Formats**: `WAV (24-bit PCM)`, `FLAC (Lossless)`, `MP3 (320 kbps)`, `M4A (AAC 320 kbps)`, and `OGG (Vorbis HQ)`.
- **Resolutions & Aspect Ratios**: `16:9` (Widescreen), `9:16` (Vertical), `1:1` (Square) at `720p`, `1080p`, `2K (1440p)`, and `4K (2160p)`, `30 FPS` or `60 FPS`.
- **Hardware GPU & Offscreen Worker Pipeline**:
  - Live stage rendering runs in a dedicated `OffscreenCanvas` Web Worker (`stageRenderWorker.ts`) that suspends and releases VRAM automatically during exports so export workers get full GPU throughput.
  - Uses hardware-accelerated browser **WebCodecs `VideoEncoder`** with server-side direct bitstream copy muxing (`-c:v copy`) or server-side GPU FFmpeg encoders (**NVIDIA NVENC** `hevc_nvenc` / `h264_nvenc`, **AMD AMF**, **Intel QSV**, **Apple VideoToolbox**, **VAAPI**) with automatic CPU fallback and accurate **BT.709** color/brightness preservation.
  - Supports exports up to **100 GB** with live **elapsed time**, **ETA**, and tab-backgrounding keepalive protection.

---

## 4. Keyboard Shortcuts (`?` / `Ctrl+K`)

Press **`?`** for the searchable Keyboard Shortcuts panel, or **`Ctrl+K` / `Cmd+K`** for the Studio Command Palette:

| Category | Shortcut | Action |
| :--- | :--- | :--- |
| **Playback & Transport** | `Space` | Play / Pause |
| | `←` / `→` | Seek backward / forward `5s` |
| | `Shift + ←` / `→` | Fine seek `1s` |
| | `,` / `.` | Step `-1` / `+1` video frame |
| | `L` | Toggle clip loop |
| | `M` | Mute / Unmute audio |
| **Timeline & Lyrics** | `I` / `O` | Set Trim In / Trim Out at playhead |
| | `S` | Split lyric cue at playhead |
| | `B` | Add timeline marker at playhead |
| | `Scroll` | Zoom waveform timeline |
| **Stage & Visuals** | `G` | Toggle Beat Guide overlay |
| | `[` / `]` | Scale visualizer `-10%` / `+10%` |
| | `0` | Reset visualizer scale to `100%` |
| | `F` | Toggle Cinema Full-Stage Mode |
| | `P` | Capture High-Res PNG Stage Snapshot |
| | `R` | Remix Look (Smart Randomizer) |
| **Workspace & Panels** | `Ctrl+K` / `Cmd+K` | Open Studio Command Palette |
| | `Ctrl+Z` / `Ctrl+Y` | Undo / Redo Studio Edit |
| | `?` | Open / Close Keyboard Shortcuts panel |
| | `Esc` | Close active overlay or modal |

---

## 5. Configuring Gemini AI Auto-Lyrics (Optional)

All visualizers, Cinema FX, template transitions, mastering controls, Flow Mode, manual/LRC lyrics, and video/audio exports work **100% offline** with no API key. To enable **Auto-Generate Lyrics from Audio**, create a free key at **[Google AI Studio — API Keys](https://aistudio.google.com/apikey)** and add it using whichever method fits your setup:

### Option A — During Windows Installation (`setup.exe`)
- Double-click `setup.exe`, paste your Gemini API key into the masked **Gemini API Key (Optional)** box (or click **Paste** / **Get a free key**), pick your install folder, and click **Install VEXORA Studio by TRGVC**. Your key is written directly to your private local `.env` file and AI Auto-Lyrics is ready on first launch.

### Option B — Anytime After Windows Installation (Start Menu)
1. Open **Start Menu → VEXORA Studio by TRGVC → Configure Gemini API Key**.
2. View your current masked key status, click **Paste** to add or replace your key (or **Remove Key** to clear it), and click **Save & Apply**.
3. The menu saves directly to `%LOCALAPPDATA%\Programs\VEXORA Studio by TRGVC\.env` (or your custom install folder) and restarts VEXORA Studio by TRGVC automatically.

### Option C — Manual / Local Development (`.env`)
1. Add the key to `.env` in your project folder:
   ```env
   GEMINI_API_KEY="AIza..."
   ```
2. Restart the studio server.

---

## 6. Architecture, Directory Layout & API Endpoints

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite 8, Web Audio API, Canvas 2D / `OffscreenCanvas` Web Workers, WebCodecs, Motion, `vite-plugin-pwa`.
- **Backend (`server.ts`)**: Express server running on port `3000` with FFmpeg GPU/CPU video & audio export pipelines, server-side Gemini transcription, auto-update manifest, and dynamic PE32+ x64 Windows `setup.exe` packaging.

| Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Server health check (`version: "2.0.0"`) |
| `GET /api/installer/setup.exe` | Generates and downloads the single-file PE32+ x64 Windows installer (`installer.exe` & `install.exe` also aliased) |
| `GET /api/installer/info` | Reports Windows installer bundle metadata and build availability |
| `GET /api/installer/windows-kit.zip` | Downloads the manual Windows setup kit archive |
| `GET /api/export/capabilities` | Probes available hardware GPU encoders (NVENC, AMF, QSV, VideoToolbox, VAAPI) & FFmpeg |
| `POST /api/export/mp4` | Renders multi-format video (`MP4 H.265/H.264`, `WebM VP9`, `MOV`) with GPU encoding, mastering & BT.709 preservation |
| `POST /api/export/audio` | Renders mastered audio-only exports (`WAV`, `FLAC`, `MP3`, `M4A`, `OGG`) |
| `POST /api/lyrics/transcribe` | Transcribes uploaded audio into timed lyric cues via `@google/genai` |
| `GET /api/app/version`, `/api/app/update-manifest`, `/api/app/update-check` | Version reporting & Windows/PWA auto-update endpoints |

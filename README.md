# VEXORA by TRGVC — Audio Visualizer, Mastering & Lyric Video Studio

**VEXORA by TRGVC** (`v1.4.0`) is a standalone desktop & web studio for building beat-reactive music visualizers, mastering audio tracks, syncing animated lyrics, and exporting GPU-accelerated video & lossless audio masters up to **4K 60 FPS** and **100 GB**.

---

## Table of Contents

1. [One-Click Windows Installer (`installer.exe`)](#1-one-click-windows-installer-installerexe)
2. [Local Development & Verification](#2-local-development--verification)
3. [Key Studio Features](#3-key-studio-features)
   - [14 Beat-Reactive Visualizer Templates & 5 Waveform Styles](#14-beat-reactive-visualizer-templates--5-waveform-styles)
   - [Template Transitions (Cut, Fade, Zoom & Slide)](#template-transitions-cut-fade-zoom--slide)
   - [Post-Processing, Beat-Fade & Film Optics](#post-processing-beat-fade--film-optics)
   - [Pro Audio Mastering, Key Detection & Visualizer EQ](#pro-audio-mastering-key-detection--visualizer-eq)
   - [Synced Lyrics Studio, Flow Mode & AI Auto-Lyrics](#synced-lyrics-studio-flow-mode--ai-auto-lyrics)
   - [Preset Gallery & Project Manager](#preset-gallery--project-manager)
   - [GPU-Accelerated Multi-Format Export, 5s Preview & Diagnostics](#gpu-accelerated-multi-format-export-5s-preview--diagnostics)
4. [Keyboard Shortcuts (`?`)](#4-keyboard-shortcuts-)
5. [Configuring Gemini AI Auto-Lyrics (Optional)](#5-configuring-gemini-ai-auto-lyrics-optional)
6. [Architecture, Directory Layout & API Endpoints](#6-architecture-directory-layout--api-endpoints)

---

## 1. One-Click Windows Installer (`installer.exe`)

Install **VEXORA by TRGVC Studio** on **Windows 10/11 (64-bit)** using a single self-extracting executable — no manual unzipping, multi-step wizard, or terminal commands required.

### Download & Run `installer.exe`
1. Click **Windows App** in the top header of the running studio (or download directly from `/api/installer/installer.exe`) and click **Download installer.exe**.
2. Double-click **`installer.exe`** *(if Windows SmartScreen prompts for an unsigned local build, click **More info → Run anyway**)*.
3. In the setup window, optionally paste your **Gemini API key** (for AI Auto-Lyrics) — or leave it blank to skip — and click **Install VEXORA Studio**. The native PE32+ x64 installer automatically:
   - Extracts the embedded VEXORA studio bundle into a temporary staging folder and cleans it up on completion.
   - Prepares portable **Node.js LTS (v20+)** and **FFmpeg** (with NVENC/AMF/QSV & H.265 support) automatically without requiring `winget` or Administrator rights.
   - Installs per-user into `%LOCALAPPDATA%\Programs\VEXORA-TRGVC` *(zero UAC prompts)* while preserving any existing `.env` configuration on upgrades.
   - Generates the **TRGVC** desktop icon, creates **Desktop (`VEXORA - TRGVC Studio`)** and **Start Menu** shortcuts (*Configure Gemini API Key*, *Check for VEXORA Updates*, *Stop VEXORA Server*, *Uninstall VEXORA*), registers an entry in Windows **Installed Apps**, and opens VEXORA immediately in a hardware-accelerated standalone window.

### Manual `.zip` Kit (Enterprise / Restricted Networks)
If your network blocks `.exe` downloads, choose **Manual .zip kit** in the Windows Installer dialog (or download `/api/installer/windows-kit.zip`), extract it, and run `windows\install.ps1`.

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

## 3. Key Studio Features

### 14 Beat-Reactive Visualizer Templates & 5 Waveform Styles
Every template uses Gaussian and temporal spectrum smoothing for fluid studio motion. Five templates feature an **Empty Core** center aperture crafted to frame logos, album art, or centered lyrics cleanly:

| Template | Style Tag | Highlights |
| :--- | :--- | :--- |
| **Radial Pulse** | `Empty Core` | Open-center frequency halo with layered gradient rays & reactive shockwave rings |
| **Orbit Particles** | `Empty Core` | Open-center orbital constellation with silky motion trails & perimeter harmonic arcs |
| **Depth Tunnel** | `Empty Core` | Open-portal perspective tunnel expanding outward from a clear central aperture on every beat |
| **Halo Eclipse** | `Empty Core` | Empty-center liquid corona ring with counter-flowing harmonic splines & beat ripples |
| **Celestial Ring** | `Empty Core` | Open-center orbital arc ring with sweeping comet trails & outward starlight |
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

### Template Transitions (Cut, Fade, Zoom & Slide)
- **4 Transition Styles**: Choose **Cut** (*Instant*), **Fade** (*Crossfade dissolve*), **Zoom** (*Outgoing expand + incoming focus morph*), or **Slide** (*Directional stage glide*) inside **Visualizer Style → Template Transition**.
- **Configurable Duration**: Fine-tune duration from `0.15s` to `2.5s` via slider or quick presets (`0.3s`, `0.6s`, `1.0s`, `1.8s`), with a one-click **Preview** button to test transitions live on stage.
- **Studio & Export Parity**: Smooth 60 FPS dual-layer offscreen compositing animates live template switching (whether playing or paused) and renders deterministically on **Auto-Switch** boundaries (`Every 15s`, `Every 30s`, `Every 16 Beats`, `Every 32 Beats`) during both live playback and full video exports.

### Post-Processing, Beat-Fade & Film Optics
- **Beat Pulse Overlay**: Toggleable screen-wide chromatic aberration impulse synced directly to every detected kick drum hit for high-energy visual punch.
- **Beat-Fade**: Kick-drum-synchronized **Volume Duck**, **Visual Opacity**, or **Duck + Opacity** transitions scoped to **Lyric Transitions** or **Every Kick**, with adjustable **Depth** (`10%–85%`) and **Release** (`80–600 ms`).
- **Dynamic Breathing Outer Glow**: Scales halo intensity and spread organically with live beat strength.
- **Glow Bloom Post-Processing**: Toggleable downsampled bright-pass extraction and dual-stage additive blur for luminous highlights without heavy 4K GPU overhead.
- **Motion Blur**: Toggle and intensity slider (`0–85%`) rendering semi-transparent trailing visualizer frames while keeping background artwork and lyrics crisp.
- **Chromatic Aberration**: Toggleable film-optics RGB color-fringe pass scaled to output resolution and beat energy.
- **Beat Strobe Flash & Pulse**: Optional beat-triggered stage flash and pulse intensity controls.
- **Direct Stage Control**: Drag the visualizer or lyrics directly on canvas, scroll to scale (`50%–300%`), rotate (`-180°` to `+180°`), adjust opacity, and snap to the **Beat Guide** overlay.
- **Background Art & Color Sync**: Upload cover art (`Cover` / `Contain`, opacity, blur) and enable **Sync with Album Art** (`node-vibrant`) or pick from 5 curated studio palettes (*TRGVC Nocturne*, *Orchid Haze*, *Cyan Drift*, *Spotify Signal*, *Nocturne Silver*).

### Pro Audio Mastering, Key Detection & Visualizer EQ
- **Pro Audio Editor (Live Preview + Export)**: Shapes both real-time Web Audio playback and exported FFmpeg audio tracks:
  - **Output Volume** (`-24 dB` to `+12 dB`) & **Stereo Pan** (`100% L` to `100% R`)
  - **3-Band Mastering EQ**: Bass (`120 Hz` shelf), Mid (`1.2 kHz` bell), Treble (`6.5 kHz` shelf), each `±12 dB`
  - **Dynamics Compressor**: *Off*, *Gentle Glue*, *Broadcast*, and *Club Punch*
  - **Loudness Normalization**: Broadcast-safe `-14 LUFS` / `-1.0 dBTP` leveling
  - **Fade In / Fade Out**: `0–10s` smooth clip fades
  - **One-Click Mastering Presets** (*Flat Studio*, *Vocal Clarity*, *Deep Bass*, *Warm Master*) + instant **A/B Bypass**
- **Visualizer Frequency Filter**: Independent **High-Pass**, **Low-Pass**, and **Input Gain** controls that sculpt visualizer reactivity without altering your exported master audio.
- **BPM, Musical Key & Timeline Editor**: Automatic BPM and musical key detection with Camelot notation badge (`A Minor 8A`, etc.) in the stage bar, Tap Tempo, manual BPM override, `±10 ms` beat-phase alignment, zoomable waveform timeline, draggable Start/End trim handles, frame stepping, and timeline markers.

### Synced Lyrics Studio, Flow Mode & AI Auto-Lyrics
- **Flow Mode (Multi-Cue Drag)**: Enable **Flow Mode** in the Synced Lyrics panel to select and drag multiple lyric cues together while keeping the exact relative timing gaps between them locked.
- **Beat-Grid Snapping & Rhythm Auto-Sync**: Snap cues individually or click **Snap All** to align to `1/2 Beat`, `1 Beat`, or `Bar` subdivisions, nudge all cues by `-1 Beat` / `+1 Beat`, or run automatic rhythm sync.
- **6 Animated Caption Styles**: *Karaoke*, *Editorial*, *Impact*, *Typewriter*, *Caption Box*, and *Neon Outline* with smooth cue entry/exit animations and customizable font weight (`400–900`), letter spacing, shadow intensity, and stage placement.
- **AI Auto-Generate Lyrics**: Transcribes vocals via Gemini and generates timed lyric cues scoped to your active trim range (supports uploads up to **500 MB** in `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, `.aac`, `.webm`).
- **Offline Lyric Tools**: Paste `.LRC` or plain text, live tap-sync (*Set start to current time*), split cues at playhead (`S`), duplicate/edit lines inline, and export `.SRT` subtitles.

### Preset Gallery & Project Manager
- **Preset Gallery**: Apply complete visualizer, transition, post-processing, lyric, palette, and audio-filter setups in one click — includes 4 built-in studio presets (*Nocturne Halo*, *Neon Bass Club*, *Cyber Depth Tunnel*, *Editorial Vinyl*) plus unlimited saved custom presets.
- **Project Manager & Auto-Backup**: Save, load, duplicate, and organize projects locally, rely on automatic localStorage recovery backups, or exchange portable **Project JSON** (`.json`) files.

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

## 4. Keyboard Shortcuts (`?`)

Press **`?`** anywhere in the studio (or click **Shortcuts** on the timeline bar) to open the searchable **Keyboard Shortcuts** panel:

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
| **Workspace & Panels** | `?` | Open / Close Keyboard Shortcuts panel |
| | `Esc` | Close active overlay or modal |

---

## 5. Configuring Gemini AI Auto-Lyrics (Optional)

All visualizers, template transitions, mastering controls, Flow Mode, manual/LRC lyrics, and video/audio exports work **100% offline** with no API key. To enable **Auto-Generate Lyrics from Audio**, create a free key at **[Google AI Studio — API Keys](https://aistudio.google.com/apikey)** and add it using whichever method fits your setup:

### Option A — During Windows Installation (`installer.exe`)
- Double-click `installer.exe`, paste your Gemini API key into the masked **Gemini API Key (Optional)** box (or click **Paste** / **Get a free key**), and click **Install VEXORA Studio**. Your key is written directly to your private local `.env` file and AI Auto-Lyrics is ready on first launch.

### Option B — Anytime After Windows Installation (Start Menu)
1. Open **Start Menu → VEXORA - TRGVC Studio → Configure Gemini API Key**.
2. View your current masked key status, click **Paste** to add or replace your key (or **Remove Key** to clear it), and click **Save & Apply**.
3. The menu saves directly to `%LOCALAPPDATA%\Programs\VEXORA-TRGVC\.env` and restarts VEXORA Studio automatically.

### Option C — Manual / Local Development (`.env`)
1. Add the key to `.env` in your project folder:
   ```env
   GEMINI_API_KEY="AIza..."
   ```
2. Restart the studio server.

---

## 6. Architecture, Directory Layout & API Endpoints

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite 8, Web Audio API, Canvas 2D / `OffscreenCanvas` Web Workers, WebCodecs, Motion, `vite-plugin-pwa`.
- **Backend (`server.ts`)**: Express server running on port `3000` with FFmpeg GPU/CPU video & audio export pipelines, server-side Gemini transcription, auto-update manifest, and dynamic PE32+ x64 Windows `installer.exe` packaging.

```text
├── server.ts                  # Express API, FFmpeg GPU export, Gemini lyrics & Windows installer endpoints
├── src/
│   ├── App.tsx                # Studio workspace state, Web Audio graph & live stage orchestration
│   ├── components/            # InspectorSidebar, StagePreview, LyricsPanel, ExportModal, StudioTimeline, etc.
│   ├── workers/               # OffscreenCanvas live stage & offline export Web Workers
│   ├── constants/             # Visualizer templates, palettes & studio presets
│   └── utils/                 # Pure DSP, beat/key detection, transitions, export diagnostics & 250 unit tests
└── windows/                   # PowerShell installer, updater & desktop shortcut scripts
```

| Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Server health check |
| `GET /api/installer/installer.exe` | Generates and downloads the single-file PE32+ x64 Windows installer (`install.exe` also aliased) |
| `GET /api/installer/info` | Reports Windows installer bundle metadata and build availability |
| `GET /api/installer/windows-kit.zip` | Downloads the manual Windows setup kit archive |
| `GET /api/export/capabilities` | Probes available hardware GPU encoders (NVENC, AMF, QSV, VideoToolbox, VAAPI) & FFmpeg |
| `POST /api/export/mp4` | Renders multi-format video (`MP4 H.265/H.264`, `WebM VP9`, `MOV`) with GPU encoding, mastering & BT.709 preservation |
| `POST /api/export/audio` | Renders mastered audio-only exports (`WAV`, `FLAC`, `MP3`, `M4A`, `OGG`) |
| `POST /api/lyrics/transcribe` | Transcribes uploaded audio into timed lyric cues via `@google/genai` |
| `GET /api/app/version`, `/api/app/update-manifest`, `/api/app/update-check` | Version reporting & Windows/PWA auto-update endpoints |

# VEXORA by TRGVC — Audio Visualizer, Mastering & Lyric Video Studio

**VEXORA by TRGVC** is a standalone desktop & web studio for creating beat-reactive music visualizers, mastering audio tracks, syncing animated lyrics, and exporting GPU-accelerated video & lossless audio masters up to **4K 60 FPS** and **100 GB**.

---

## Table of Contents

1. [One-Click Windows Installer (`install.exe`)](#1-one-click-windows-installer-installexe)
2. [Local Development & Manual Setup](#2-local-development--manual-setup)
3. [Key Studio Features](#3-key-studio-features)
   - [14 Beat-Reactive Visualizer Templates](#14-beat-reactive-visualizer-templates)
   - [Post-Processing & Film Optics](#post-processing--film-optics)
   - [Preset Gallery & Project Manager](#preset-gallery--project-manager)
   - [Pro Audio Mastering & Visualizer EQ](#pro-audio-mastering--visualizer-eq)
   - [Synced Lyrics Studio & Gemini AI Auto-Lyrics](#synced-lyrics-studio--gemini-ai-auto-lyrics)
   - [GPU-Accelerated Multi-Format Export (Up to 100 GB)](#gpu-accelerated-multi-format-export-up-to-100-gb)
4. [Keyboard Shortcuts (`?`)](#4-keyboard-shortcuts-)
5. [Configuring Gemini AI Auto-Lyrics (Optional)](#5-configuring-gemini-ai-auto-lyrics-optional)
6. [Architecture & API Endpoints](#6-architecture--api-endpoints)

---

## 1. One-Click Windows Installer (`install.exe`)

Install **VEXORA by TRGVC Studio** on **Windows 10/11 (64-bit)** with a single self-extracting executable — no manual unzipping, wizard clicks, or command line required.

### Download & Run `install.exe`
1. Click **Windows App** in the top header of the running studio (or download directly from `/api/installer/install.exe`) and click **Download install.exe**.
2. Double-click **`install.exe`** *(if Windows SmartScreen prompts for an unsigned local build, click **More info → Run anyway**)*.
3. The native PE32+ x64 self-extracting installer automatically:
   - Extracts the embedded VEXORA studio bundle cleanly into a temporary staging folder and cleans it up afterward.
   - Checks for **Node.js LTS (v20+)** and **FFmpeg** (with GPU NVENC/AMF/QSV & H.265 support) and installs them automatically via `winget` if missing.
   - Installs the studio per-user into `%LOCALAPPDATA%\Programs\VEXORA-TRGVC` *(no Administrator UAC prompt required)* and preserves any existing `.env` configuration on upgrades.
   - Generates the **TRGVC** desktop icon, creates **Desktop (`VEXORA - TRGVC Studio`)** and **Start Menu** shortcuts (including *Check for VEXORA Updates*, *Stop VEXORA Server*, and *Uninstall VEXORA*), registers a 1-click entry in Windows **Installed Apps**, and launches VEXORA immediately in a hardware-accelerated standalone window.

### Manual `.zip` Kit (Enterprise / Restricted Networks)
If your network blocks `.exe` downloads, click **Manual .zip kit** in the Windows Installer dialog (or download `/api/installer/windows-kit.zip`), extract it, and run `windows\install.ps1` (or `Install-SIGNAL-Windows.cmd`).

### Automatic Updates
- **Installed PWA / Web App**: Automatically refreshes in the background via Workbox Service Worker (`vite-plugin-pwa`).
- **Windows Desktop App**: Runs a non-blocking update check on launch via `windows/update.ps1` (also available from Start Menu → *Check for VEXORA Updates* or inside the **Windows App** modal).

---

## 2. Local Development & Manual Setup

### Prerequisites
- **Node.js** `v20+`
- **FFmpeg** on `PATH` (for video/audio rendering and GPU hardware encoding)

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

### Build, Lint & Unit Tests
```bash
# Type-check (TypeScript)
npm run lint

# Production bundle
npm run build

# Run full unit test suite (192 tests)
npx --yes tsx --test src/utils/*.test.ts
```

Open **`http://localhost:3000`** in Chrome or Edge for full WebCodecs GPU acceleration.

---

## 3. Key Studio Features

### 14 Beat-Reactive Visualizer Templates
Every template features Gaussian/temporal spectrum smoothing for fluid studio motion. Five templates feature an **Empty Core** center aperture designed to frame artist logos, album art, or center lyrics cleanly:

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

### Post-Processing & Film Optics
- **Dynamic Breathing Outer Glow**: Scales halo intensity and spread organically with live beat-detection strength.
- **Glow Bloom Post-Processing**: Toggleable additive highlight bloom pass using downsampled bright-pass extraction and dual-stage additive blur for an ethereal, polished finish.
- **Motion Blur**: Toggle and intensity slider (`0–85%`) applying semi-transparent previous-frame persistence trails directly on the visualizer canvas.
- **Chromatic Aberration**: Toggleable film-optics RGB color-fringe pass scaled cleanly to output resolution and beat energy.
- **Beat Strobe Flash & Pulse**: Optional beat-triggered stage flash and pulse intensity controls.
- **Direct Stage Control**: Drag the visualizer or lyrics directly on canvas, scroll to zoom (`50%–300%`), rotate (`-180°` to `+180°`), adjust opacity, or enable **Auto-Switch Template** (`Fixed`, `15s`, `30s`, `16 Beats`, `32 Beats`).
- **Background Art & Color Sync**: Upload cover artwork (`Cover` / `Contain`, opacity, blur) and enable **Sync with Album Art** (`node-vibrant`) or choose from 5 built-in palettes (*TRGVC Nocturne*, *Orchid Haze*, *Cyan Drift*, *Spotify Signal*, *Nocturne Silver*).
- **Clean 2-Row Track Label**: *Show Song Title & Artist Label* renders track title and artist cleanly on two rows without BPM clutter.

### Preset Gallery & Project Manager
- **Preset Gallery**: Switch full visualizer, post-processing, lyric, palette, and audio-filter setups in a single click — includes 4 curated studio presets (*Nocturne Halo*, *Neon Bass Club*, *Cyber Depth Tunnel*, *Editorial Vinyl*) plus unlimited custom saved presets.
- **Save / Load Projects**: Built-in **Project Manager** modal to save, load, duplicate, rename, and organize multiple projects locally, plus portable **Export / Import Project JSON** (`.json`) for sharing or backup.

### Pro Audio Mastering & Visualizer EQ
- **Pro Audio Editor (Live Preview + Export)**: Shapes both real-time Web Audio playback and exported FFmpeg audio tracks:
  - **Output Volume** (`-24 dB` to `+12 dB`) & **Stereo Pan** (`100% L` to `100% R`)
  - **3-Band Mastering EQ**: Bass (`120 Hz` shelf), Mid (`1.2 kHz` bell), Treble (`6.5 kHz` shelf), each `±12 dB`
  - **Dynamics Compressor**: *Off*, *Gentle Glue*, *Broadcast*, and *Club Punch*
  - **Loudness Normalization**: Broadcast-safe `-14 LUFS` / `-1.0 dBTP` leveling
  - **Fade In / Fade Out**: `0–10s` smooth clip fades
  - **One-Click Mastering Presets** (*Flat Studio*, *Vocal Clarity*, *Deep Bass*, *Warm Master*) + instant **A/B Bypass**
- **Visualizer Frequency Filter**: Independent **High-Pass**, **Low-Pass**, and **Input Gain** controls that shape visualizer reactivity without coloring your exported master audio.
- **BPM, Harmonic Key & Timeline Editor**: Automatic BPM and musical key detection, Tap Tempo, manual BPM override, `±10 ms` beat-phase alignment, Snap-to-Beat guide overlay, zoomable waveform timeline, draggable Start/End trim handles, frame stepping, and timeline markers.

### Synced Lyrics Studio & Gemini AI Auto-Lyrics
- **6 Animated Caption Styles**: *Karaoke*, *Editorial*, *Impact*, *Typewriter*, *Caption Box*, and *Neon Outline* with smooth cue entry/exit transitions and customizable font weight (`400–900`), letter spacing, shadow intensity, and stage placement.
- **AI Auto-Generate Lyrics**: Transcribes vocals and generates timed lyric cues scoped to your active trim range (supports uploads up to **500 MB** in `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, `.aac`, `.webm`).
- **Offline Lyric Tools**: Paste `.LRC` or plain text, live tap-sync (`Set start to current time`), split cues at playhead (`S`), Auto-Sync timing alignment, `±0.2s` global offset nudge, and `.SRT` subtitle export.

### GPU-Accelerated Multi-Format Export (Up to 100 GB)
- **Export Stream Modes**: Export **Video + Audio**, **Video Only**, or **Audio Only**.
- **Video Formats**:
  - `MP4 · H.265 (HEVC)` — high-efficiency 4K/60 FPS with GPU hardware encoding
  - `MP4 · H.264 (AVC)` — universal compatibility for social media & editors
  - `WebM · VP9` — open web & YouTube streaming format
  - `MOV · Studio Master` — QuickTime H.264 + uncompressed PCM audio for NLEs
- **Audio-Only Formats**: `WAV (24-bit PCM)`, `FLAC (Lossless)`, `MP3 (320 kbps)`, `M4A (AAC 320 kbps)`, and `OGG (Vorbis HQ)`.
- **Resolutions & Aspect Ratios**: `16:9` (Widescreen), `9:16` (Vertical), `1:1` (Square) at `720p`, `1080p`, `2K (1440p)`, and `4K (2160p)`, `30 FPS` or `60 FPS`.
- **Hardware GPU Pipeline & Accurate Brightness**:
  - Uses hardware-accelerated browser **WebCodecs `VideoEncoder`** + zero-copy `OffscreenCanvas` rendering with server-side direct bitstream copy muxing (`-c:v copy`), or server-side GPU FFmpeg encoders (**NVIDIA NVENC** `hevc_nvenc` / `h264_nvenc`, **AMD AMF**, **Intel QSV**, **Apple VideoToolbox**, **VAAPI**) with automatic CPU fallback.
  - Preserves accurate BT.709 color & brightness metadata so exported videos match the live studio preview without darkening.
  - Supports media exports up to **100 GB** with live **elapsed time** and **estimated time remaining** readouts (formatted in seconds, minutes, or hours).

---

## 4. Keyboard Shortcuts (`?`)

Press **`?`** anywhere in the studio (or click **Shortcuts** on the timeline bar) to open the live, searchable **Keyboard Shortcuts** panel showing real-time engagement state for every hotkey:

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

All visualizers, mastering controls, manual/LRC lyrics, and video/audio exports work **100% offline** with no API key. To enable **Auto-Generate Lyrics from Audio**:

1. Create an API key at **[Google AI Studio — API Keys](https://aistudio.google.com/apikey)**.
2. Add it to `.env` in your studio folder:
   ```env
   GEMINI_API_KEY="AIza..."
   ```
3. Restart the studio server.

---

## 6. Architecture & API Endpoints

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite 8, Web Audio API, Canvas 2D / OffscreenCanvas, WebCodecs, `vite-plugin-pwa`.
- **Backend (`server.ts`)**: Express server running on port `3000` with FFmpeg GPU/CPU export pipelines, Gemini AI transcription, auto-update manifest, and dynamic Windows PE32+ `install.exe` generation.

| Endpoint | Description |
| :--- | :--- |
| `GET /api/installer/install.exe` | Generates and downloads the self-extracting PE32+ x64 one-click Windows installer |
| `GET /api/installer/windows-kit.zip` | Downloads the manual Windows setup kit archive |
| `GET /api/export/capabilities` | Probes available hardware GPU encoders (NVENC, AMF, QSV, VideoToolbox, VAAPI) & FFmpeg |
| `POST /api/export/mp4`, `POST /api/export/audio` | Renders multi-format video/audio exports with GPU encoding, FFmpeg mastering & BT.709 color preservation |
| `POST /api/lyrics/transcribe` | Transcribes uploaded audio into timed lyric cues via `@google/genai` |
| `GET /api/app/version`, `/api/app/update-manifest`, `/api/app/update-check` | Version reporting & Windows/PWA auto-update endpoints |

# SIGNAL — TRGVC Audio Visualizer & Lyric Video Studio

Beat-reactive audio visualizer and synced lyric video studio with harmonic key detection, audio trimming, album-art color extraction, fast low-res preview, and `.mp4` H.265 (HEVC) export.

---

## 1. Easy Windows Installer (Recommended)

You can install **SIGNAL — TRGVC Studio** with a single double-click on Windows 10/11 (or click **Windows App** in the top header of the running studio to download `SIGNAL-TRGVC-Windows-Installer-Kit.zip`).

### Option A: One-Click Automated Setup
1. Extract the downloaded `.zip` folder (or clone the repo).
2. Double-click **`Install-SIGNAL-Windows.cmd`**.
3. The installer automatically:
   - Installs **Node.js LTS** and **FFmpeg** (with H.265 / GPU hardware support) via `winget` if missing.
   - Copies the app to `%LOCALAPPDATA%\Programs\SIGNAL-TRGVC` and installs dependencies cleanly.
   - Optionally saves your `GEMINI_API_KEY` into `.env` (for AI Auto-Lyrics).
   - Creates **Desktop (`SIGNAL - TRGVC Studio`)** and **Start Menu** shortcuts with the TRGVC icon, registers a 1-click entry in Windows **Installed Apps**, and opens SIGNAL in a standalone desktop window.

### Option B: Build a Standalone `SIGNAL-TRGVC-Setup.exe`
Double-click **`Build-Installer-EXE.cmd`** on any Windows 10/11 PC to package the studio into a single redistributable **`SIGNAL-TRGVC-Setup.exe`** file using Windows' built-in IExpress packager (`C:\Windows\System32\iexpress.exe`) — no extra installer tools required.

### Manual PowerShell Setup (Alternative)
1. Install **Node.js (v20 LTS+)** and **FFmpeg** (`winget install Gyan.FFmpeg`).
2. Inside the project folder run `npm install`, optionally copy `.env.example` to `.env` and add `GEMINI_API_KEY="AIza..."`, then start with `npm run dev` (or `npm run build` followed by `$env:NODE_ENV="production"; npx tsx server.ts`).
3. Open **`http://localhost:3000`** in Chrome or Edge.

---

## 2. How to Get & Use the Lyrics API (Gemini)

The **Auto-Generate Lyrics from Audio** button sends your uploaded track (up to **500 MB**: `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, `.aac`, `.webm`) to `/api/lyrics/transcribe`, which calls the **Google Gemini API** (`@google/genai`) to transcribe vocals and generate timed lyric cues. Large files are automatically compacted or uploaded via the Gemini Files API.

### Getting a Gemini API Key
1. Go to **[Google AI Studio — API Keys](https://aistudio.google.com/apikey)** and sign in with your Google account.
2. Click **Create API key**, select or create a Google Cloud project, and copy the key (`AIza...`).
3. Paste it into your `.env` file as `GEMINI_API_KEY="AIza..."` and restart the server (`Ctrl+C`, then `npm run dev`).

> **Standalone Windows note:** If you run outside AI Studio with a standard Google AI Studio API key and see a model-not-found error from `/api/lyrics/transcribe`, update the `model` string in `server.ts` to `'gemini-2.5-flash'` (which supports audio transcription + structured JSON on the public Gemini Developer API).

### Using Lyrics Without an API Key
Even without `GEMINI_API_KEY`, the **Synced Lyrics** panel on the right gives you full control:
- **Paste `.LRC` / Text**: Paste timestamped `[mm:ss.xx] line` LRC lyrics or plain text lines (automatically distributed across the track).
- **Manual Timing**: Click any line's clock icon (`Set start to current time`) while playing to tap-sync lines live, or edit `start → end` timestamps directly.
- **Export `.SRT`**: Download standard `.srt` subtitle files for Premiere, DaVinci Resolve, CapCut, or YouTube.

---

## 3. Studio Feature Guide

- **Audio Source & Trim**: Upload any audio file (or use the built-in demo loop). Drag **Start / End** trim handles to focus playback, waveform peaks, BPM/key analysis, fast preview, and `.mp4` export on a specific section of your song.
- **BPM & Harmonic Key Detection**: Automatically estimates tempo (with Manual BPM override and `±10 ms` beat-phase alignment) and detects the musical key of the active/trimmed audio.
- **Background Picture & Sync with Album Art**: Upload a cover image (`Fill Frame` / `Fit Inside`, opacity, and blur). Toggle **Sync with Album Art** under **Color Palette** to extract matching colors from your cover art automatically.
- **Visualizer Position & Changes**: Drag the visualizer directly on the stage canvas (or use **Left/Right X** & **Up/Down Y** sliders), and use **Visualizer Changes** for **Auto-Switch Template** (`Fixed`, `15s`, `30s`, `16 Beats`, `32 Beats`), **Scale**, **Rotation**, and **Opacity**.
- **Templates & Resolutions**: Switch between 9 beat-reactive templates, `16:9` / `9:16` / `1:1` aspect ratios, and `HD (720p)`, `Full HD (1080p)`, `2K (1440p)`, or `4K (2160p)` resolutions.
- **Audio Effects**: Shape the visualizer's response with **High-Pass**, **Low-Pass**, and **Input Gain** controls (without altering your exported audio track).
- **Export `.mp4` (H.265 / HEVC)**: Choose **30 FPS** or **60 FPS**, **Original Quality** audio (stream-copied original or bit-exact lossless ALAC) or **AAC 320 kbps**, and **GPU Acceleration** (uses double-buffered GPU OffscreenCanvas + hardware `hevc_nvenc` / `hevc_amf` / `hevc_qsv` when available on your GPU, with automatic `libx265` fallback).
- **Keyboard Shortcuts**: Press **`?`** (or click **Shortcuts** on the timeline bar) — `Space` Play/Pause, `←` / `→` Seek `5s`, `Shift + ←` / `→` Fine seek `1s`, `Scroll` Zoom timeline.

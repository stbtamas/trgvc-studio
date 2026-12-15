# TRGVC Studio — Multi-Track Video NLE, Photo Darkroom, Audio Visualizer & Unified GPU Export

[![GitHub Release](https://img.shields.io/github/v/release/stbtamas/trgvc-studio?style=flat-square&color=2680eb)](https://github.com/stbtamas/trgvc-studio/releases)
[![Windows Installer CI](https://img.shields.io/github/actions/workflow/status/stbtamas/trgvc-studio/build-windows-setup.yml?style=flat-square&label=Windows%20setup.exe)](https://github.com/stbtamas/trgvc-studio/actions/workflows/build-windows-setup.yml)
[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square)](https://www.typescriptlang.org/)
[![Changelog](https://img.shields.io/badge/Changelog-v2.4.0-3b82f6?style=flat-square)](./CHANGELOG.md)
[![Design System](https://img.shields.io/badge/Design-Obsidian%20Carbon-090b0f?style=flat-square)](./docs/DESIGN_SYSTEM.md)

**TRGVC Studio** (`v2.4.0`) is a next-generation **Obsidian-Carbon dark workstation** for native Windows desktop and web production, unifying **six dedicated creative studios** inside a calm, zero-clutter 60–30–10 workspace shell:

1. **Multi-Track Video Editor (`V3/V2/V1+` · `A1/A2/A3+` · 2,200+ Tools)** — instant zero-CPU 50GB+ / 1TB import, optional background **Auto-Proxy** for 4K/HEVC/ProRes, **3+ Video Lanes (`V3 / V2 / V1` default, expandable to `V8`) & 3+ Audio Lanes (`A1 / A2 / A3` default, expandable to `A8`) with Simultaneous 3-Video Live Playback**, **Complete Timeline Audio, Multi-Layer & Visual FX FFmpeg Export** (**all `A1/A2/A3+` added & split audio clips + embedded `V2/V3+` overlay video audio**, **Premiere-Style `FX · Gauss` lane** with Full Length or Portion timing, **`V1 / V2 / V3 / All`** layer targeting, Directional Blur, Box & true Elliptical Alpha Masks, **`V2/V3+` Z-ordered video & `P1+` PNG picture overlays**, **`V1` Free Move/Resize**, **3-Way Color Wheels, RGB Tone Curves, Chroma Key, Horizon Tilt, Frame Masks, Cinema Matte, `T1` Titles, Captions Burn-In & Watermark** live-synced across both Video Editor and Unified Export Studio), **Interactive Free Move & Resize directly on the Program Monitor**, **Free Multi-Track Audio Slicing/Trimming (`A1/A2/A3+`) & Export Audio Mix Modes (`Original + Added Audio`, `Added Audio Only`, `Original Only`)**, **Docked Source Monitor with 3-Point Insert (`,`) / Overwrite (`.`) Editing**, **8-Tool NLE Rail (`V`, `A`, `B`, `R`, `C`, `Y`, `H`, `T`)**, **Sequence Settings & 6 Workspace Layout Presets**, **cursor-anchored scroll-wheel zoom (`50%–800%`)**, **Easy Cut & Magnetic Ripple (`Q`, `W`, `Extract I/O`, `Hold`, `Close Gaps`)**, **Broadcast Audio Track Mixer & per-cut Audio Crossfades**, **Live Broadcast Scopes**, **Captions (`.SRT`/`.VTT`)**, **Multi-Keyframe Motion Strip**, **`Tools (2.2K)`**, **Resumable `.trgvc` projects + Media Relinker**, 36 Optical & Lens VFX, and strict CFR GPU export.
2. **Song Visualizer (Dedicated Audio-Reactive Stage)** — promoted to its own first-class workspace on the Left Studio Rail with a **6-Category Effect Controls Inspector** (`Templates`, `Stage`, `Effects`, `Audio`, `Lyrics`, `Presets`), **Live Quick Search**, **21 Categorized Beat-Reactive Templates** (*Circular, Spectrum, Waves, 3D* — including **Mirror Horizon**, **Liquid Halo**, and **Broadcast VU**), **Opening Flash Guard** (zero frame-0 flash/glow burst), **Smooth Video Intro/Outro Fades**, **1-Click Clean Look**, **Built-in Music Progress Bar Overlay** (`Minimal Line`, `Glow Pill`, `Timecode`), Beat-Grid Snap, and live Essential Lyrics timeline sync.
3. **Audio Studio — Pro Mastering Console, Full Album Creator & Deep AI-Metadata Scrubber** — dedicated **Album Creator** preserving **true full song lengths across every album track**, **1-click `Reset All Metadata` & 100% bitexact AI-provenance wipe**, **Drag-and-Drop / Track Position Picker / Quick Sort song ordering**, **1-click Copy Artist, Composer, Producer & Lyricist to All Songs**, **1-Click Auto Audio Tune (DistroKid Master)** (`-14 LUFS` / `-1.0 dBTP`), live **Input Spectrum Visualizer**, **8 Genre Mastering Chains**, Mastering Advisor, 3-band EQ, 4-mode dynamics compression, and synced lyrics.
4. **Photo Darkroom & Cover Designer** — **1-Click Auto Tone & Smart Look Recipes**, **8 Color Harmony & Split-Tone Recipes** (*Teal & Orange*, *Amber & Slate*, *Emerald & Rose*, *Nordic Ice*, *Gold & Indigo*, *Violet & Cyan*, *Archival Sepia*), **1-Click Delivery Dimensions** (*3000×3000 Album Cover*, *4K Backdrop*, *Portrait 4:5*, *A4 300 DPI*), drag-and-drop **Quick Filters**, **Filter Gallery** (Radial/Motion Blur, Light Leaks, Emboss, Mosaic, Cross-Process), live RGB & Luma Histogram, Input Levels, 8-Band HSL, Composition Guides, non-destructive **History Snapshots**, draggable typography, 4K AI Upscale, and multi-format export.
5. **AI Creative Lab & Unified 4K GPU Export Studio** — full-page **Export Studio** with auto-synced Video NLE sequence export, **Multi-Track Audio Mix Mode**, **Live Delivery Spec Compliance Bar** with 1-click **Apply Spec**, **Preflight Export Advisor (`Auto-Optimize`)**, **Target File Size Cap Solver (`10/25/50/100 MB`)**, **Custom Output Filenames**, **Still Delivery Presets & `Copy PNG`**, **Batch Render Queue + Social Delivery Bundle (`16:9` + `9:16` + `1:1`)**, GPU encoding (`NVENC`, `AMF`, `QSV`, `VideoToolbox`, `VAAPI`), configurable **RAM & GPU Memory Guard**, plus **AI Creative Lab** with **1-Click Studio Style Enhancers** across Music Composer, 4K Image Lab, Video Gen, Transcribe, Live Voice, and Release Kit.

> **Release Notes & Architecture**: See **[CHANGELOG.md](./CHANGELOG.md)** for full release history, **[docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md)** for the `v2.4.0` Obsidian-Carbon design system specification, or **[GitHub Releases](https://github.com/stbtamas/trgvc-studio/releases)** to download the latest signed-checksum Windows `setup.exe`.

---

## Table of Contents

1. [Workstation Screenshots (`v2.4.0`)](#workstation-screenshots-v240)
2. [Tutorial: How to Install & Update TRGVC Studio](#1-tutorial-how-to-install--update-trgvc-studio)
   - [Option A — Run Instantly in Your Browser (or Install as Offline PWA)](#option-a--run-instantly-in-your-browser-or-install-as-offline-pwa)
   - [Option B — Native Windows 10/11 Desktop Installer (`setup.exe` + `SHA256SUMS.txt`)](#option-b--native-windows-1011-desktop-installer-setupexe--sha256sumstxt)
   - [Option C — Direct In-App Updates (GitHub Auto-Update Center)](#option-c--seamless-in-place-updates-no-reinstall-keep-login-profile--icon)
   - [Option D — Run or Build Locally from Source](#option-d--run-or-build-locally-from-source)
3. [Tutorial: How to Use Each Studio (Step-by-Step)](#2-tutorial-how-to-use-each-studio-step-by-step)
   - [Studio 1 — Multi-Track Video NLE, Broadcast Scopes & `.trgvc` Projects](#studio-1--multi-track-video-nle-broadcast-scopes--trgvc-projects)
   - [Studio 2 — Photo Darkroom, Split-Tone Harmonies & Delivery Dimensions](#studio-2--photo-darkroom-split-tone-harmonies--delivery-dimensions)
   - [Studio 3 — Audio Studio, Album Creator, Deep Metadata Scrubber & Mastering](#studio-3--audio-studio-album-creator-deep-metadata-scrubber--mastering)
   - [Studio 4 — Unified 4K GPU Export Studio & Delivery Spec Compliance](#studio-4--unified-4k-gpu-export-studio--delivery-spec-compliance)
   - [Studio 5 — AI Creative Lab & Studio Style Enhancers](#studio-5--ai-creative-lab--studio-style-enhancers)
4. [Complete Feature Reference](#3-complete-feature-reference)
5. [Keyboard Shortcuts (`?` / `Ctrl+K`)](#4-keyboard-shortcuts---ctrlk)
6. [Configuring Gemini AI Features (Optional)](#5-configuring-gemini-ai-features-optional)
7. [Architecture, Testing & API Endpoints](#6-architecture-testing--api-endpoints)

---

## Workstation Screenshots (`v2.4.0`)

Every workspace in TRGVC Studio shares the unified **Obsidian-Carbon** dark design system (`#090b0f` canvas, `#101319` panels, Studio Cobalt `#3b82f6` accents, 68px labeled Studio Rail, and 3-zone top bar with `Ctrl+K` Command Palette).

| Start Hub | Multi-Track Video Editor |
| :---: | :---: |
| ![Start Hub](./docs/screenshots/01-start-hub.png) | ![Video Editor](./docs/screenshots/02-video-editor.png) |

| Song Visualizer | Audio Studio & Mastering Console |
| :---: | :---: |
| ![Song Visualizer](./docs/screenshots/03-song-visualizer.png) | ![Audio Mastering](./docs/screenshots/04-audio-mastering.png) |

| Album Creator & Deep AI Scrubber | Photo Darkroom |
| :---: | :---: |
| ![Album Creator](./docs/screenshots/05-album-creator.png) | ![Photo Darkroom](./docs/screenshots/06-photo-darkroom.png) |

| AI Creative Lab | Unified Export Studio |
| :---: | :---: |
| ![AI Creative Lab](./docs/screenshots/07-ai-creative-lab.png) | ![Export Studio](./docs/screenshots/08-export-studio.png) |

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

### Option C — Seamless In-Place Updates (No Reinstall, Keep Login Profile & Icon)
TRGVC Studio is pre-connected to **`stbtamas/trgvc-studio`** for seamless in-place updates in both the native Windows desktop app and browser/local server sessions:

1. Inside TRGVC Studio, open **Help → Check for GitHub Updates...** (or click the **v2.4.0** status button / Start Hub **Changelog** link).
2. Keep **Automatically check GitHub Releases on startup** enabled to receive non-blocking update prompts with full per-version changelogs whenever a newer release is published.
3. Click **Update & Restart** *(no reinstall wizard needed)*:
   - **Windows Desktop App**: Downloads and verifies the release `setup.exe` across GitHub's HTTPS CDN redirects (`github.com` / `*.githubusercontent.com`), validates its Windows PE header, backs up your profile, stops the embedded backend cleanly, and runs a **silent in-place NSIS upgrade (`/S --updated --force-run /D=<installDir>`)** with automatic UAC fallback for protected folders. Your **signed-in profile (Firebase Auth)**, saved `.env`, settings, and **Desktop / Taskbar icon placement** stay completely intact across updates and restarts—plus an optional **Full Installer Wizard** button remains available whenever you want to change install folders.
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
2. **High-Visibility Multi-Track Timeline, Scroll Zoom & Easy Cut Magnetic Ripple**:
   - Scroll directly over the timecode ruler (or hold `Ctrl`/`Alt` + Mouse Wheel anywhere on the timeline) for **cursor-anchored zooming from `50%` to `800%`**, press **`\`** for instant Fit-to-View, drag the bottom **Sequence Overview Minimap** to pan long edits, and toggle **Track Density** (`Compact`, `Normal`, `Tall`) or clip color tags for instant visual clarity.
   - Use **Easy Cut & Magnetic Ripple** (enabled by default): press **`Q`** (*Cut Left*) to trim the active clip up to the playhead and **automatically magnetically attach** it flush against the previous clip, press **`W`** (*Cut Right*) to trim the tail and magnetically pull following clips together, press **`C`** for the live **Razor** cut guide, click **`Extract I/O`** to excise an In/Out range without leaving a gap, insert a **`Hold`** freeze frame at the playhead, or click **`Close Gaps`** to pack overlay and audio tracks seamlessly.
3. **3+ Video & 3+ Audio Lanes, Premiere-Style Gaussian Blur (`FX · Gauss`), Simultaneous 3-Video Playback & Full FX Export**:
   - The timeline opens ready with **3 Video lanes** (`V3`, `V2`, `V1` — expandable up to `V8` + `P1–P8` picture tracks) and **3 Audio lanes** (`A1`, `A2`, `A3` — expandable up to `A8`) plus `T1 · Titles` and `FX · Gauss`.
   - Click **`+ Gauss Blur`** in the timeline toolbar (or open **`Effects → Gauss Blur`**) to add a dedicated **`FX · Gauss`** clip spanning either the **Full Video Length** or any **Portion on Timeline**—move, trim, Razor/`Ctrl+K` split, duplicate (`Ctrl+D`), or delete it freely.
   - Working with **2 or 3 videos on the timeline** (`V1` + `V2` + `V3`)? All three video decks play back synchronized in real time, and each `FX · Gauss` clip can target **`V1 Main`**, **`V2 Layer`**, **`V3 Layer`**, or **`All Layers`** independently with **Blurriness (`0–100 px`)**, **Blur Dimensions** (*Horizontal & Vertical*, *Horizontal Only*, *Vertical Only*), **Full Frame** or draggable/resizable **Portion Box / Portion Ellipse** masks with **Mask Feather** & **Invert Mask**.
   - Toggle **`Move/Resize`** on the Program Monitor (or select a `V2/V3/P1` overlay in **Free Transform** layout or a Gaussian Blur mask) to freely drag and resize clips directly on the video canvas with **8 unclipped corner/edge handles**, `Shift` proportional lock, center-snap alignment guides, and a floating coordinate/size HUD with 1-click Reset.
   - **Full Timeline FX Export (Direct & Export Studio)**: Exporting from either the Video Editor or **Unified Export Studio** renders every active timeline FX through FFmpeg—including `V1` free move/resize, `V2/V3/V4+` Z-ordered video overlays, per-layer `V1/V2/V3/All` Gaussian Blurs (with box and true elliptical alpha masks), stacked clip VFX, and 3-Way Color Wheels.
4. **Track A1/A2+ Free Audio Editing, Real Waveforms, Crossfades & Export Audio Mix Modes**:
   - Track **A1** decodes real audio waveform peaks for every imported video clip with draggable amber **Fade-In** / **Fade-Out** corner handles and inline **dB gain** / **Mute** controls.
   - Import additional music or voiceover files onto **`A2/A3+`** and freely **slice/split (`C` / `Ctrl+K`)**, **trim start/end (`Q` / `W` or edge handles)**, **move/reposition**, duplicate, gain-adjust, or mute any piece on the timeline.
   - In **Video Export**, choose your **Audio Mix Mode**—**`Original + Added Audio`** (default), **`Added Audio Only`**, or **`Original Video Audio Only`**—so FFmpeg mixes your original video soundtrack and edited audio layers together cleanly.
   - Click any cut seam on Track **A1** (or open **Audio X-Fade** in the timeline toolbar / Transitions panel) to apply seamless **Audio Crossfades** between any two adjacent videos—even on hard video cuts—choosing **Constant Power (`+0 dB`)**, **Constant Gain (Linear)**, **Exponential Smooth**, or **None** with a `0.15s–3.00s` duration slider and **Apply to All Cuts**.
   - Select any cut between clips, open **Effects & VFX → Transitions**, and pick **Wave**, **Dip to Black**, Cross Dissolve, Slide, Zoom, or Wipe with a `0.15s–4.00s` duration slider, and use **`J` / `K` / `L`** multi-speed shuttle (`-8×` to `+8×`), `,` / `.` frame stepping, `Full / 1/2 / 1/4` playback proxy scaling, and Global **FX Bypass (`Shift+E`)**.
5. **Source Monitor 3-Point Editing, 8-Tool Rail, Smart Cut, Speed Ramp & Copy/Paste Attributes**:
   - Switch Quadrant 1's docked tabs between **`Inspector`**, **`Source`**, **`Markers`**, and **`History`**. In **`Source`**, scrub any Project Bin asset, set **In (`I`) / Out (`O`)** bounds, and drop precise sub-clips into the timeline via **`Insert (,)`** or **`Overwrite (.)`**.
   - Switch **`Editing`** cleanly across **`Clip Controls`** (Trim, Speed, Rate Stretch, Slip Content `±0.1s/±0.5s`, selective **Copy/Paste Attributes**), **`Smart Cut`** (1-click **Beat-Sync BPM Splitter** `90–140 BPM`, Interval Highlight Cuts, **4 Auto-Montage Styles**, Quick Sequence Polish, and **Auto-Chapter Markers (`Mark Every 15s` / `Mark Every 30s`)** with 1-click **Copy Chapter Timestamps**), and **`Speed Ramp`** (live SVG velocity curve, **6 one-click Speed Ramp Presets**, Optical Flow / Frame Blending, Reverse Clip, and Pitch-Lock).
   - Use the **8-Tool NLE Rail** (`V` Selection, `A` Track Select Forward, `B` Ripple Edit, `R` Rate Stretch, `C` Razor, `Y` Slip, `H` Hand, `T` Type), open **`Sequence & Layout`** for 6 Workspace Layouts, FPS (`24–60 fps`), Timecode (`SMPTE / Frames / Seconds`), and the interactive draggable **`Original | Graded` A/B Split Wipe**, or click the header **Keyboard Shortcuts** button for a complete hotkey reference.
5. **Color Wheels & RGB Curves, Stabilize & Auto-Reframe, Essential Sound & Voice Cleanup, Cinema Frame & Captions**:
   - Switch **`Color`** cleanly across **`Wheels & Grade`** (interactive **3-Way Color Wheels** + Auto Match + Live Broadcast Scopes), **`RGB Curves`** (live interactive Master RGB / R / G / B tone curves, 4 Curve Presets, and Secondary Skin Warmth / Clarity finisher), and **`40 LUTs`**.
   - Switch **`Effects`** across **Motion** (Multi-Keyframe Diamond Strip with Bezier easing), **Key / Mask**, **Lens FX**, **`Stabilize`** (Warp Stabilizer Smooth Motion / Lock Tripod, live **Horizon Level Tilt (`-15°..+15°`)**, Lens De-Fish, and **5 one-click Auto-Reframe** social/cinema aspects), **Transitions**, and **Library**.
   - Switch **`Audio`** across **`Track Mixer`** (vertical broadcast channel faders `A1/A2/Master` + 3-Band EQ & Dynamics), **`Essential`** (1-click *Dialogue*, *Music Bed*, *SFX Impact*, *Ambience* profiles, Auto-Ducking, and target LUFS), and **`Voice & Clean`** (High-Pass `80/120 Hz`, De-Noise, De-Esser, Vocal Clarity Exciter, 1-Click Broadcast Vocal Polish, and live **Broadcast Loudness Radar**).
   - Switch **`Graphics`** between **`Titles & Graphics`** (**8 one-click Essential Graphics Templates**) and **`Frame & Guides`** (live Program Monitor **Cinema Letterbox Matte Bars** `2.39:1 / 2.35:1 / 1.85:1 / 4:3`, **Rule of Thirds / Golden Ratio / 9:16 Vertical Safe** guides, and customizable **Channel Bug Watermark**), plus **`Captions`** (4 live burn-in styles + `.SRT`/`.VTT`), **`Markers`** (Chapter Timestamps), and **`History`**.
6. **2,200-Tool Video Editing Suite (`Tools (2.2K)` & `Effects & VFX → Library`)**:
   - Open the **`Tools (2.2K)`** tab in the Video Editor header to browse and one-click apply **2,200 executable video editing tools** organized into 4 suites: **Apex (1,000 · `#1201–#2200`)** across 20 specialized categories (*Magnetic Easy Cut*, *Audio Crossfades*, *Audio DSP & EQ Mix*, *World Cinema LUTs*, *Camera Log & Tech*, *Optical VFX Stacks*, *Transition Choreography*, *Keyframe Motion FX*, *Chroma Key Studio*, *Frame Masks & Blends*, *Speed & Time Remap*, *Smart Framing & Aspect*, *Broadcast Titles*, *Social Hooks & Captions*, *B-Roll & Overlay Stage*, *Multi-Track Layouts*, *Beat Grids & Chapters*, *Creator Viral Packs*, *Cinema Finishing Packs*, and *Delivery & Export Pro*), plus **Pro NLE (500)**, **Ultra (500)**, and **Classic (200)** with live `#number`/keyword search, category filters, and pinned Quick Actions.
7. **Save & Resume `.trgvc` Video Projects + Offline Media Relinker**:
   - Click **Save .trgvc** in the Video Editor header to download a compact project file preserving every clip, cut, transition, fade, track, color grade, VFX stack, title overlay, and keyframe.
   - Click **Open .trgvc** anytime to resume editing—if source files aren't loaded yet, the built-in **Media Relinker** lets you select the source files once and auto-matches them back onto the timeline.
   - Switching to **Export**, **Photo**, or **Audio** tabs keeps your Video Editor sequence alive in memory and auto-syncs it straight into the Unified Export Studio.

### Studio 2 — Photo Darkroom, Split-Tone Harmonies & Delivery Dimensions
1. **Open a Photo, Load Sample Photo, or Grab a Video Frame**: Switch to **Photo Studio** (`Alt+3`), load any `PNG`, `JPEG`, `WebP`, or `AVIF` image, click **Load Sample Photo** on the empty canvas for instant studio testing, or click **Export Frame** inside the Video Editor Program Monitor to send the active video frame straight into Photo Studio.
2. **Smart Finish, 8 Color Harmony Split-Tone Recipes & Filter Gallery**:
   - Open **`Looks`** for **1-Click Auto Tone & Exposure Balance** (driven by the live histogram), **Quick Frame Aspect** (`Original`, `16:9`, `4:5`, `1:1`, `9:16`), and **8 categorized Smart Look Recipes** (*Editorial Clean*, *Golden Hour Film*, *Moody Noir B&W*, *Vibrant Travel*, *Matte Analog 35mm*, *Studio Portrait Glow*, *Cyber Neon Night*, *Crisp Product White*).
   - Open **`Color`** to apply **8 one-click Color Harmony & Split-Tone Recipes** (*Teal & Orange*, *Amber & Slate*, *Emerald & Rose*, *Nordic Ice*, *Gold & Indigo*, *Violet & Cyan*, *Archival Sepia*, *Neutral Reset*) alongside Tone Curves and RGB Channel Balance, or drag Quick Filters and pixel-rendered **Filter Gallery** effects directly onto the canvas.
3. **1-Click Delivery Dimensions, Snapshots & Export**:
   - Open **`Resize`** for **1-Click Delivery Dimensions** (*Album Cover Master 3000×3000*, *4K Landscape Backdrop 3840×2160*, *HD Video Thumbnail 1920×1080*, *Portrait Feed Post 1080×1350*, *Square Promo Tile 1080×1080*, *A4 Poster 300 DPI 2480×3508*) plus 4K AI Upscale.
   - Monitor tonal balance on the live **RGB & Luma Histogram** while refining Exposure, **Input Levels**, 8-Band HSL, and Composition Guides (*Rule of Thirds*, *Golden Ratio*, *Crosshair*), save non-destructive **History Snapshots**, add draggable text overlays, and export in `PNG`, `JPEG`, `WebP`, or `AVIF`.

### Studio 3 — Audio Studio, Album Creator, Deep Metadata Scrubber & Mastering
1. **Full Album Creator & Deep AI-Metadata Scrubber**:
   - Click **Create Clean Album** on the Start Hub (or open **Audio Studio → Album Creator**) to import every song of an album at once (`MP3`, `WAV`, `FLAC`, `M4A`, `OGG`, `AAC`)—or click **Load Demo Album (4 Tracks)** to test the complete scrubbing workflow immediately. Every song is probed individually (instant browser duration + chunked server `ffprobe`) so **every track preserves its full original length** on export (never truncated to 3:00).
   - TRGVC Studio automatically inspects all embedded container & stream tags (`ID3v1/v2`, `RIFF INFO`, `bext`/`iXML`/`c2pa`, `Vorbis/FLAC`, `MP4/M4A`, `EXIF`, chapters, encoder strings) and flags **AI generator history** (`Suno`, `Udio`, `Lyria`, `SynthID`, prompts, seeds, model IDs, generation UUIDs) and legacy software stamps.
   - Edit shared **Album Release Metadata** (Album Title, Album Artist, Genre, Year, Disc #, Label, Copyright, UPC/EAN, **Default Composer**, **Default Producer**, **Default Lyricist**, square Cover Art with automatic EXIF stripping) and click **Apply to All Songs**, **Clean All Existing Metadata**, or **Reset All Metadata** (1-click complete metadata wipe + 100% Deep AI Scrub).
   - Choose your exact album song order with **Drag-and-Drop rows**, per-song **Track Position dropdowns (`01..N`)**, **`↑`/`↓` arrows**, or the **Quick Sort (`Order…`)** menu (*Title A–Z / Z–A, Shortest/Longest First, By Filename, Reverse Order*).
   - Inside **Song Tags**, use **`Copy Artist, Composer, Producer & Lyricist to All N Songs`** or individual inline **`Copy to all`** buttons on **Artist**, **Composer**, **Producer**, and **Lyricist** so you never have to retype credits for each song, alongside **Batch Title Tools**, **Auto-Number**, **Generate ISRCs** (ISO 3901 sequential codes), inline audio audition, **Scrub & Audit (Before → After Diff)**, **Audio & Trim**, and direct **Master** handoff.
   - Click **Clean & Export Full Album** to run bitexact FFmpeg scrubbing (`-map_metadata -1 -map_metadata:s:a -1 -map_chapters -1 -fflags +bitexact -flags:a +bitexact` + MP3 `-write_id3v1 0 -write_xing 0` / WAV `-write_bext 0`) that removes 100% of old metadata and AI traces and embeds only your finalized album tags and cleaned cover art into a ready-to-distribute `ZIP` bundle (`MP3 320 / FLAC 24-bit / WAV / M4A / OGG` + `album.m3u8`, `album.cue`, `album-catalog.csv`, `album-metadata.json`, and `Cover.jpg`) or individual clean files.
2. **1-Click Auto Audio Tune (DistroKid / Streaming Master), Live Input Spectrum & Pro Mastering Console**:
   - Load any track (or click **Load Demo Track** for an instant 120 BPM stereo studio WAV) with automatic **BPM** & **Musical Key** detection and a real-time **Input Spectrum Visualizer** animating live during playback.
   - Click **Auto Audio Tune (DistroKid Master)** on a single track or across every song in **Album Creator** to optimize tonal balance, `-14 LUFS` streaming loudness, and `-1.0 dBTP` true-peak safety in one click for **DistroKid, Apple Music, Spotify, and YouTube Music**.
   - Monitor the **Mastering Advisor** bar above the console for real-time **EQ Headroom**, **True-Peak Safety (`-1.0 dBTP`)**, **Mono Compatibility**, and **Loudness Target** diagnostics—click **Enable Safe Limiter & -14 LUFS** to apply a release-ready dynamics ceiling in one click.
   - Open **`Genre & Targets`** for **8 one-click Studio Genre Mastering Chains** (*Pop Radio Polish*, *Hip-Hop Sub Punch*, *EDM Festival Loud*, *Acoustic & Indie Warm*, *Rock Guitar Drive*, *Podcast Broadcast*, *Lo-Fi Tape Chill*, *Transparent Master*), live loudness target previews (`-14 LUFS Streaming`, `-16 LUFS Broadcast`, `-11 LUFS Commercial`, `-9 LUFS Club`), and a 1-click **Master ON / Dry Bypass** header toggle.
3. **Redesigned Categorized Visualizer & Essential Lyrics**: Browse **21 beat-reactive templates** across **6 clean categories** (`Templates`, `Stage`, `Effects`, `Audio`, `Lyrics`, `Presets`) with **Live Quick Search** and category tabs (`All`, `Circular`, `Spectrum`, `Waves`, `3D`, including **Mirror Horizon**, **Liquid Halo**, and **Broadcast VU**). Keep videos free of frame-0 flash bursts with **Opening Flash Guard** (ON by default), add **Smooth Intro/Outro Fades (`0–4s` / `0–5s`)** or **1-Click Clean Look**, enable the **Built-in Music Progress Bar Overlay** (`Minimal Line`, `Glow Pill`, `Timecode`), and pair with Cinema & Atmosphere FX, AI Auto-Lyrics or `.LRC`/`.SRT` import, Beat-Grid Snap, Flow Mode, and `<0.5s` Adjacent Cue Merge.

### Studio 4 — Unified 4K GPU Export Studio & Delivery Spec Compliance
1. **Auto-Synced Multi-Studio Delivery (`Alt+5`)**: Switch directly to **Export** from Video Editor, Visualizer, Audio, or Photo Studio—your active Video NLE sequence automatically syncs into **Video Export** without losing your edits.
2. **Live Delivery Spec Compliance Bar & 1-Click Spec Application**:
   - Use the **Delivery Spec** bar across Visualizer Video and Audio Master to compare your live Mode, Aspect Ratio, Resolution, Frame Rate, and Codec against **5 delivery targets** (*4K Widescreen Master*, *Vertical Short-Form*, *HD Web Standard*, *Square Feed Release*, *Lossless Studio Master*)—click **Apply Spec** to snap every setting cleanly to `Spec Ready`.
3. **Smart Delivery Presets, Custom Output Filenames & 12 Codecs**:
   - Pick platform presets (*4K60 Wide*, *1080p Standard*, *Vertical 9:16*, *Square 1:1*, *HEVC 4K*, *Compact 10M*, *ProRes 422*, *WebM VP9*) or edit the **Output Filename** directly across all four export tabs (*Video Export*, *Visualizer Video*, *Audio Master*, *Still / Cover*) with automatic cross-platform filename sanitization.
   - Toggle between the compact **Top 6** formats and **All 12 Formats** (`MP4 H.264/HEVC`, `MOV ProRes 422`, `WebM VP9`, `MKV`, `MPEG-TS`, `GIF`, and lossless audio) with automatic FFmpeg 4.x–8.x Constant Frame Rate (CFR) encoding (`-fps_mode cfr` / `-vsync cfr`), frame-exact multi-clip `concat`/`xfade` mastering, **NVENC / AMF / QSV / VideoToolbox / VAAPI** GPU acceleration, and post-export `ffprobe` A/V duration verification.
4. **Preflight Export Advisor (`Auto-Optimize`), Target Size Cap Solver & Batch Queue**:
   - The **Target Size Solver** (`10 MB`, `25 MB`, `50 MB`, `100 MB`) calculates exact bitrate, resolution, and frame rate to fit upload caps—click **`Apply Cap`** immediately.
   - The **Preflight Export Advisor** checks GPU readiness, Memory Guard throttling, bitrate efficiency, and upscaling overhead—click **`Auto-Optimize`** to fix every warning in one click.
   - Use **Still / Cover** for 1-click presets (*Thumbnail*, *4K PNG*, *Cover 1:1*, *Vertical 9:16*, *WebP Fast*) and **`Copy PNG`** to clipboard, queue multiple exports with **`+ Queue`** or **`+ Social Bundle`** (`16:9` + `9:16` + `1:1`), and protect long 4K renders with **`Aggressive` / `Standard` / `Relaxed`** Memory Guard and IndexedDB crash recovery.

### Studio 5 — AI Creative Lab & Studio Style Enhancers
1. **Multi-Modal Creative Suite (`Alt+4`)**: Compose short clips or full songs in **Music Gen**, generate or upscale exact-dimension 4K artwork in **4K Image Lab**, synthesize or animate frames in **Video Studio**, transcribe vocals in **Transcribe**, converse in **Live Voice**, or generate promo copy in **Release Kit**.
2. **1-Click Studio Style Enhancers**: Use the **Style Enhancers** bar beneath the Music, Image, and Video prompt editors (`+ Analog Tape Warmth`, `+ Wide Cinematic Mix`, `+ Tight Club Punch`, `+ 35mm Editorial Film`, `+ Minimal Album Art`, `+ Smooth Dolly Push`, `+ Golden Hour Grade`, and more) to append refined production direction without duplicating phrasing, then send finished assets straight into Audio Studio, Photo Darkroom, or Video Editor.

---

## 3. Complete Feature Reference

- **Next-Gen Obsidian-Carbon Workstation & Start Hub**: Symmetric **3×2 6-Studio Launch Grid** (*Video Editor*, *Song Visualizer*, *Audio Studio* + direct *Open Album Creator* link, *Photo Darkroom*, *AI Creative Lab*, *Export Studio*), **4-Card Quick Start Formats** strip (*YouTube Widescreen 16:9*, *Reels / TikTok / Shorts 9:16*, *Square Visualizer 1:1*, *New Album Package*), **68px Labeled Left Studio Rail** promoting Song Visualizer to a first-class workspace, **3-Zone Top Bar** with centered `Ctrl+K` Command Palette, **6 Obsidian-Carbon Surface Themes** + Light toggle, 1,040+ Studio Feature Suite catalog, Hardware Optimizer, and interactive Changelog Center (see [docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md)).
- **Multi-Track Video NLE (2,200+ Tools)**: Zero-CPU 50GB+/1TB import, persisted **Auto-Proxy** toggle, **3+ Video (`V3/V2/V1`, up to `V8`) & 3+ Audio (`A1/A2/A3`, up to `A8`) default lanes with simultaneous 3-video live playback**, **Complete Timeline FX & Multi-Layer FFmpeg Export** (**Premiere-Style `FX · Gauss`** with Full Length or Portion, `V1/V2/V3/All` layer targeting, directional blur, draggable Box & true Elliptical Alpha masks, **`V2/V3+` Z-ordered video overlays**, **`V1` free move/resize**, and **3-Way Color Wheels** exported cleanly from both Video Editor and Export Studio), **Free Multi-Track Audio Slicing/Trimming (`A1/A2/A3+`) & Export Audio Mix Modes (`Original + Added Audio` / `Added Audio Only` / `Original Only`)**, rebuilt high-visibility multi-track timeline with **cursor-anchored scroll-wheel zoom (`50%–800%`)**, **Easy Cut & Magnetic Ripple (`Q`, `W`, `C`, `Extract I/O`, `Hold`, `Close Gaps`)**, **Smart Cut BPM/Interval Splitter & Auto-Chapter Markers**, **real decoded Track A1 audio waveforms with draggable Fade handles & per-cut Audio Crossfades**, reload-free Dual-Deck preview, **Interactive 3-Way Color Wheels, RGB Tone Curves & Live Broadcast Scopes**, **Multi-Keyframe Motion Diamond Strip**, **2,200+-Tool Video Editing Suite (`Tools (2.2K)`)**, **Resumable `.trgvc` Projects + Media Relinker**, `J/K/L` shuttle, 36 Optical & Lens VFX, and strict CFR GPU export.
- **Photo Darkroom**: **1-Click Auto Tone & Smart Look Recipes**, **8 Color Harmony & Split-Tone Recipes**, **1-Click Delivery Dimensions (`3000×3000` Album Cover to `A4 300 DPI`)**, drag-and-drop Quick Filters, 8 pixel-rendered Filter Gallery presets, non-destructive History Snapshots, live RGB & Luma Histogram, Input Levels, 8-Band HSL, Composition Guides, interactive Text Tool, 4K AI Upscale, and `PNG`/`JPEG`/`WebP`/`AVIF` export.
- **Audio Studio, Album Creator & Categorized Visualizer**: **Redesigned 6-Category Visualizer** (`Templates`, `Stage`, `Effects`, `Audio`, `Lyrics`, `Presets`) with **Live Quick Search**, **21 categorized templates** (*Mirror Horizon*, *Liquid Halo*, *Broadcast VU*, plus 18 classics), **Opening Flash Guard**, **Video Intro/Outro Fades**, **1-Click Clean Look**, and **Music Progress Bar Overlay**, paired with the **Album Creator & Deep AI-Metadata Scrubber** (multi-song import, bitexact FFmpeg tag/chapter/encoder/EXIF wipe, **Batch Title Tools**, Before → After metadata diff, sequential ISRCs, inline audition, full ZIP export with `.m3u8`/`.cue`/`.csv`), **1-Click Auto Audio Tune (DistroKid Master)**, live **Input Spectrum Visualizer**, live **Mastering Headroom & Loudness Advisor**, **8 Genre Mastering Chains**, A/B dry bypass, 3-band EQ, 4-mode dynamics compressor, `-14 LUFS` loudness normalization, 5 waveform styles, AI Auto-Lyrics, `.LRC`/`.SRT` export, Flow Mode, and `<0.5s` smart cue merge.
- **Unified Export Studio**: One full-page 3-column hub for Video, Visualizer, Audio, and Stills, auto-synced with the live Video Editor (including **Audio Mix Mode** for added timeline audio tracks), **Live Delivery Spec Compliance Bar (5 targets + 1-click Apply Spec)**, **Smart Delivery Presets + 5 Still Presets**, **Preflight Export Advisor with 1-click `Auto-Optimize`**, **Target Size Cap Solver (`10/25/50/100 MB` + `Apply Cap`)**, **Custom Output Filenames**, **Compact 6 / All 12 Formats toggle**, **`Copy PNG` to Clipboard**, **Batch Render Queue + 1-click Social Bundle (`16:9` + `9:16` + `1:1`)**, 4K 60fps GPU hardware encoding, live ETA/FPS/slice telemetry, and **Aggressive / Standard / Relaxed** Memory Guard.
- **AI Creative Lab**: Music Composer, 4K Image Lab & Upscaling, Video Synthesis, Live Voice, Mic Transcribe, Release Kit, and **1-Click Studio Style Enhancers** across Music, Image, and Video prompts.
- **Desktop, Projects & Seamless In-Place Updates**: Native Windows `setup.exe` with `SHA256SUMS.txt`, **Seamless In-Place Updates (`Update & Restart`)** keeping login profile, `.env`, settings, and Desktop/Taskbar icons intact (plus optional Full Installer Wizard), searchable Changelog Center, portable `.trgvc` & `.json` projects, IndexedDB crash recovery, and Hardware Auto-Optimizer.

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
| **Timeline, Video NLE & Lyrics** | `Wheel` (on ruler) / `Ctrl+Wheel` | Cursor-anchored timeline zoom (`50%–800%`), `\` to Fit, `+`/`-` step zoom |
| | `Q` / `W` | **Easy Cut Left / Right** with Magnetic Ripple auto-attach to adjacent clip |
| | `V` / `C` / `Ctrl+K` | Select Tool / Razor Cut Tool (with hover preview guide) / Split at playhead |
| | `Ctrl+D` | Duplicate selected clip |
| | `Shift + Drag` | Marquee multi-select clips on the Video NLE timeline |
| | `Delete` / `Backspace` | Delete all selected timeline clips simultaneously (magnetically attaches remaining clips) |
| | `Shift + E` | Toggle Global FX Bypass in Program Monitor |
| | `I` / `O` | Set Trim In / Trim Out at playhead (enables one-click `Extract I/O`) |
| | `S` / `B` | Toggle Magnetic Snap (Video NLE) or Split cue (Lyrics) / Add timeline marker |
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
npm test               # Run full 668-test cross-platform unit test suite (Windows/macOS/Linux, node:test via tsx)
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
| `POST /api/album-batch/probe`, `POST /api/album-batch/export` | Server-side `ffprobe` container/stream metadata & AI-history tag inspection + bitexact FFmpeg deep-scrub full-album ZIP/track export (`-map_metadata -1 -map_chapters -1 -fflags +bitexact`) |
| `POST /api/export/mp4`, `POST /api/export/audio` | Multi-format 4K GPU/CPU visualizer video & lossless audio export pipelines |
| `POST /api/lyrics/transcribe` | Server-side Gemini audio-to-synced-lyrics transcription |

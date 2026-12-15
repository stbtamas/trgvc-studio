# TRGVC Studio — Next-Generation Dark Workstation Design System (`v2.4.0`)

This document defines the **Obsidian-Carbon** visual language, semantic token architecture, workspace shell geometry, and UI standards implemented across every mode in TRGVC Studio.

---

## 1. Design Philosophy (60–30–10 Neutral-First Discipline)

Creative workstations should never compete with the user's video, photography, album artwork, or waveform scopes. TRGVC Studio enforces a calm, high-contrast neutral surface system:

- **60% Base Canvas & Stage Wells** — Deep Obsidian (`#090b0f` / `#05070a`) minimizes eye strain during long editing and mastering sessions and keeps colors on the Program Monitor and Photo Canvas perceptually accurate.
- **30% Structural Panels & Inspector Surfaces** — Layered Carbon surfaces (`#101319` panels, `#141820` headers, `#181d27` elevated controls) separated by `1px` low-contrast hairlines (`rgba(255,255,255,0.07)`) instead of heavy boxes or drop shadows.
- **10% Focused Signal & Interactive Accents** — **Studio Cobalt (`#3b82f6` / `#2563eb`)** for active studio states, primary CTAs, and active timeline indicators, paired with restrained semantic indicators:
  - **Emerald (`#10b981`)**: Compliance ready, safe headroom, active scrubbing/sync.
  - **Amber (`#f59e0b`)**: Advisory notices, fades, keyframes, markers.
  - **Rose (`#ef4444`)**: Peak clipping, destructive delete confirmations, active recording.

---

## 2. Semantic CSS Token Architecture

All studio components consume semantic CSS custom properties defined in `src/index.css` rather than raw hex values. This guarantees instant visual parity across all **6 Surface Themes** (`Obsidian`, `Graphite`, `Midnight`, `Slate`, `Warm Studio`, and `Light` toggle):

| Token | Role | Default (`Obsidian`) |
| :--- | :--- | :--- |
| `--studio-bg` | Root application canvas | `#090b0f` |
| `--studio-stage-well` | Monitor & darkroom media well | `#05070a` |
| `--studio-panel` | Primary docked panels & sidebars | `#101319` |
| `--studio-panel-header` | Section toolbars & panel headers | `#141820` |
| `--studio-elevated` | Cards, segmented rails, inputs, popovers | `#181d27` |
| `--studio-hover` | Interactive hover surface | `#202736` |
| `--studio-border` | Standard `1px` structural hairline | `#232938` |
| `--studio-border-subtle` | Soft divider inside grouped sections | `#1a1f2b` |
| `--studio-accent` | Primary interactive Cobalt accent | `#3b82f6` |
| `--studio-accent-strong` | Hover / pressed primary accent | `#2563eb` |
| `--studio-text-primary` | High-contrast titles & active labels | `#f1f5f9` |
| `--studio-text-secondary` | Supporting copy & inactive tabs | `#94a3b8` |
| `--studio-text-muted` | Metadata, shortcuts, & quiet captions | `#64748b` |

---

## 3. Unified Workstation Shell

Every creative mode shares a single, predictable 3-part workstation frame:

1. **Top 3-Zone Header (`48px`)**:
   - **Left**: `TRGVC > Active Studio` breadcrumb + clean `File / Edit / View / Tools / Help` menus.
   - **Center**: Global **Quick Search / Command Palette (`Ctrl+K`)** trigger for jumping to any studio, tool, preset, or action.
   - **Right**: Account status (`Sign In` / Profile) and a single high-contrast **`Export`** (or `Back to Edit`) primary action.
2. **Left Studio Rail (`68px`)**:
   - Labeled vertical navigation across all first-class workspaces: **`Home`**, **`Video`**, **`Visualizer`**, **`Audio`**, **`Photo`**, **`AI Lab`**, and **`Export`**.
   - Bottom utility icons for quick access to **Album Creator**, **Hardware Optimizer**, and **Keyboard Shortcuts (`?`)**.
3. **Bottom Status Bar (`28px`)**:
   - Displays active sequence/track summary (`1920×1080 · 30 fps · BPM · Key`), contextual hotkey hint, performance mode (`Eco / Auto`), version (`v2.4.0`), and native Desktop App status.

---

## 4. Mode-by-Mode Structural Architecture

| Mode | Core Layout | Key Ergonomics |
| :--- | :--- | :--- |
| **Start Hub** | Centered hero + symmetric `3×2` Studio Card Grid + `4`-card Quick Start Formats strip | Direct launch into all 6 studios, `Open Album Creator` shortcut, `Ctrl+K` quick search, 6 surface theme swatches, quiet utility footer |
| **Video Editor** | 4-quadrant NLE (Inspector/Source/Markers/History, Project Bin, Program Monitor + Meters, Multi-Track Timeline) | `V3/V2/V1` + `T1` + `A1/A2/A3` default lanes, 8-tool vertical rail (`40px`), magnetic ripple & `FX · Gauss` lane, zero-clipping toolbar |
| **Song Visualizer** | 3-column audio-reactive stage (6-category Effect Controls, Center Canvas + Beat Timeline, Essential Lyrics) | Categorized 21-template browser (`All / Circular / Spectrum / Waves / 3D`), Live Quick Search, Opening Flash Guard, Beat Grid snap |
| **Audio Studio** | Tabbed Console (`Mastering`, `Album Creator`, `Presets`, `Trim & Loops`, `Metadata`) + Lyrics dock | Live waveform & Input Spectrum, 1-Click DistroKid Auto Audio Tune, Mastering Advisor, full multi-song Album Creator with track ordering & 1-click credit copy |
| **Photo Darkroom** | Tool Rail + Media Bin + Central Canvas + Quick Filters Strip + Histogram/Develop Inspector | Non-destructive History Snapshots, live RGB & Luma Histogram, Split A/B compare, 1-Click Auto Tone & Delivery Dimensions |
| **AI Creative Lab** | Segmented Lab Switcher (`Music Composer`, `4K Image Lab`, `Video Gen`, `Transcribe`, `Live Voice`, `Release Kit`) + 2-column prompt/output studio | 1-Click Studio Style Enhancers, frame handoff from stage, direct send to Audio/Photo/Video workspaces |
| **Export Studio** | Full-page 3-column delivery hub (`Visualizer Video`, `Video Export`, `Audio Master`, `Still / Cover`) | Live Delivery Spec Compliance bar, Preflight Advisor, Target Size Cap Solver, Memory Guard telemetry, Batch Render Queue |

---

## 5. Geometry, Typography & Motion Rules

- **Surface Radii**:
  - Compact toolbar buttons & badges: `rounded` (`4px`) or `rounded-md` (`6px`).
  - Inputs, format cards, and nested trays: `rounded-lg` (`8px`).
  - Primary workspace cards and popovers: `rounded-xl` (`12px`).
  - Modal dialogs: `rounded-2xl` (`16px`) over a `backdrop-blur-md` obsidian scrim (`.studio-dialog-backdrop` / `.studio-dialog-panel`).
- **Typography**:
  - Primary UI font: `Inter` (`11px`–`13px` crisp workstation hierarchy, `28px` Start Hub display heading).
  - Numerical readouts, timecodes, BPM, LUFS, and shortcut hints: `JetBrains Mono` with `tabular-nums` so counters never jitter during playback or export.
- **Accessibility & Contrast**:
  - All primary solid Cobalt CTAs use pure white text (`#ffffff`) for `>= 4.5:1` contrast.
  - Scrollbars use slim `6px` pill thumbs tied to `--studio-border` and `--studio-text-muted` for quiet visual integration.

import {
  Aperture,
  Camera,
  Clapperboard,
  Crosshair,
  Disc3,
  Download,
  Frame,
  Home,
  Keyboard,
  Maximize2,
  Minimize2,
  MonitorDown,
  MousePointer2,
  Music2,
  PanelLeft,
  PanelRight,
  Shuffle,
  Sliders,
  Sparkles,
  Type,
  Wand2,
} from 'lucide-react';
import type { SafeAreaGuideMode } from '../types';
import { StudioModuleIcon } from './StudioModuleIcon';
import type { StudioPrimarySection } from './TopHeader';

interface AdobeToolRailProps {
  activeSection: StudioPrimarySection;
  videoSubMode?: 'editor' | 'visualizer';
  onReturnHome?: () => void;
  onSelectSection: (section: StudioPrimarySection) => void;
  showInspector: boolean;
  showLyricsPanel: boolean;
  showBeatGuide: boolean;
  safeAreaMode: SafeAreaGuideMode;
  isCinemaMode: boolean;
  onFocusVisuals: () => void;
  onFocusLyrics: () => void;
  onToggleInspector: () => void;
  onToggleLyricsPanel: () => void;
  onToggleBeatGuide: () => void;
  onCycleSafeAreaMode: () => void;
  onRemixLook: () => void;
  onCaptureSnapshot: () => void;
  onToggleCinemaMode: () => void;
  onOpenAiStudio: () => void;
  onOpenVideoEditor: () => void;
  onOpenAlbumBatch: () => void;
  onOpenProTools: () => void;
  onOpenWindowsInstaller: () => void;
  onToggleShortcuts: () => void;
}

/**
 * Docked vertical Premiere Pro / DaVinci Resolve workstation rail on the far
 * left. Top group switches the 4 core studios (Audio, Video, Picture, AI);
 * middle group exposes stage tools; bottom group opens Batch & Pro utilities.
 */
export function AdobeToolRail({
  activeSection,
  videoSubMode = 'editor',
  onReturnHome,
  onSelectSection,
  showInspector,
  showLyricsPanel,
  showBeatGuide,
  safeAreaMode,
  isCinemaMode,
  onFocusVisuals,
  onFocusLyrics,
  onToggleInspector,
  onToggleLyricsPanel,
  onToggleBeatGuide,
  onCycleSafeAreaMode,
  onRemixLook,
  onCaptureSnapshot,
  onToggleCinemaMode,
  onOpenAlbumBatch,
  onOpenProTools,
  onOpenWindowsInstaller,
  onToggleShortcuts,
}: AdobeToolRailProps) {
  const toolBtn = (active = false) =>
    `relative w-7 h-7 rounded-[4px] inline-flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
      active
        ? 'bg-[var(--studio-accent)]/22 text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/60'
        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] border border-transparent'
    }`;

  return (
    <aside
      aria-label="Studio tool rail"
      data-testid="adobe-tool-rail"
      className="hidden md:flex flex-col items-center justify-between w-10 shrink-0 bg-[var(--studio-panel)] py-2 select-none"
    >
      {/* Top Group: Home + 4 Primary Studio Pillars + Contextual Visualizer Stage Tools */}
      <div className="flex flex-col items-center gap-1">
        {onReturnHome && (
          <>
            <button
              type="button"
              data-testid="tool-rail-home-btn"
              onClick={onReturnHome}
              title="TRGVC Studio Start Page"
              aria-label="Return to Start Page"
              className={toolBtn(false)}
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="w-5 h-px bg-[var(--studio-border)] my-0.5" aria-hidden="true" />
          </>
        )}

        <button
          type="button"
          data-testid="tool-rail-audio-btn"
          onClick={() => onSelectSection('audio')}
          title="Audio Mastering & Lyrics Studio (Alt+1)"
          aria-label="Switch to Audio Studio"
          className={toolBtn(activeSection === 'audio')}
        >
          <StudioModuleIcon kind="audio" size="sm" variant="glyph" />
        </button>

        <button
          type="button"
          data-testid="tool-rail-video-editor-btn"
          onClick={() => onSelectSection('video')}
          title="Video Studio — Multi-Track Video Editor & Song Visualizer (Alt+2)"
          aria-label="Switch to Video Studio"
          className={toolBtn(activeSection === 'video')}
        >
          <StudioModuleIcon kind="video" size="sm" variant="glyph" />
        </button>

        <button
          type="button"
          data-testid="tool-rail-picture-btn"
          onClick={() => onSelectSection('picture')}
          title="Photo Darkroom Studio (8-Band HSL · Curves · Retouch · 4K Upscale · Alt+3)"
          aria-label="Switch to Photo Studio"
          className={toolBtn(activeSection === 'picture')}
        >
          <StudioModuleIcon kind="photo" size="sm" variant="glyph" />
        </button>

        <button
          type="button"
          data-testid="tool-rail-ai-studio-btn"
          onClick={() => onSelectSection('ai')}
          title="AI Creative Lab (Lyria 3 Music · 4K Image · Omni Video · Voice · Alt+4)"
          aria-label="Switch to AI Creative Lab"
          className={toolBtn(activeSection === 'ai')}
        >
          <StudioModuleIcon kind="ai" size="sm" variant="glyph" />
        </button>

        <button
          type="button"
          data-testid="tool-rail-export-btn"
          onClick={() => onSelectSection('export')}
          title="Unified Export Studio — Video · Visualizer · Photo Still (Alt+5)"
          aria-label="Switch to Export Studio"
          className={toolBtn(activeSection === 'export')}
        >
          <StudioModuleIcon kind="export" size="sm" variant="glyph" />
        </button>

        {activeSection === 'video' && videoSubMode === 'visualizer' && (
          <>
            <span className="w-5 h-px bg-[var(--studio-border)] my-1" aria-hidden="true" />

            <button
              type="button"
              data-testid="tool-rail-select-btn"
              onClick={onFocusVisuals}
              title="Select & Stage Visuals (Inspector)"
              aria-label="Select and open Visuals controls"
              className={toolBtn(showInspector && !isCinemaMode)}
            >
              <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="tool-rail-type-btn"
              onClick={onFocusLyrics}
              title="Type & Synced Lyrics Tool"
              aria-label="Open Lyrics and Typography controls"
              className={toolBtn(showLyricsPanel && !isCinemaMode)}
            >
              <Type className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="tool-rail-beat-guide-btn"
              aria-pressed={showBeatGuide}
              onClick={onToggleBeatGuide}
              title="Beat Grid & Alignment Reticle (G)"
              aria-label="Toggle Beat Grid Guide"
              className={toolBtn(showBeatGuide)}
            >
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="tool-rail-safe-area-btn"
              aria-pressed={safeAreaMode !== 'off'}
              onClick={onCycleSafeAreaMode}
              title={`Safe Area Margins: ${
                safeAreaMode === 'off'
                  ? 'Off (click for 16:9 / 9:16)'
                  : safeAreaMode === 'broadcast-16-9'
                    ? 'Broadcast 16:9'
                    : 'Vertical 9:16'
              }`}
              aria-label="Cycle Safe Area Guides"
              className={toolBtn(safeAreaMode !== 'off')}
            >
              <Frame className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="tool-rail-remix-btn"
              onClick={onRemixLook}
              title="Remix Visual Look (R)"
              aria-label="Remix Visual Look"
              className={toolBtn(false)}
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="tool-rail-snapshot-btn"
              onClick={onCaptureSnapshot}
              title="Capture High-Res PNG Frame (P)"
              aria-label="Capture High-Res PNG Frame"
              className={toolBtn(false)}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="tool-rail-cinema-btn"
              aria-pressed={isCinemaMode}
              onClick={onToggleCinemaMode}
              title={isCinemaMode ? 'Exit Cinema Full-Stage (F)' : 'Cinema Full-Stage Mode (F)'}
              aria-label={isCinemaMode ? 'Exit Cinema Mode' : 'Enter Cinema Mode'}
              className={toolBtn(isCinemaMode)}
            >
              {isCinemaMode ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>

            <span className="w-5 h-px bg-[var(--studio-border)] my-1" aria-hidden="true" />

            <button
              type="button"
              data-testid="tool-rail-toggle-inspector-btn"
              aria-pressed={showInspector}
              onClick={onToggleInspector}
              title={showInspector ? 'Hide Effect Controls Panel' : 'Show Effect Controls Panel'}
              aria-label={showInspector ? 'Hide Effect Controls Panel' : 'Show Effect Controls Panel'}
              className={toolBtn(showInspector)}
            >
              <PanelLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="tool-rail-toggle-lyrics-btn"
              aria-pressed={showLyricsPanel}
              onClick={onToggleLyricsPanel}
              title={showLyricsPanel ? 'Hide Essential Lyrics Panel' : 'Show Essential Lyrics Panel'}
              aria-label={showLyricsPanel ? 'Hide Essential Lyrics Panel' : 'Show Essential Lyrics Panel'}
              className={toolBtn(showLyricsPanel)}
            >
              <PanelRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {/* Bottom Workstation Utilities */}
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          data-testid="tool-rail-album-batch-btn"
          onClick={onOpenAlbumBatch}
          title="Album & Multi-File Batch Studio (Multi-Import · Mastering · Metadata · ZIP)"
          aria-label="Open Album and Multi-File Batch Studio"
          className={toolBtn(false)}
        >
          <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="tool-rail-pro-tools-btn"
          onClick={onOpenProTools}
          title="Pro Color, LUT & Audio Workbench (Shift+P)"
          aria-label="Open Studio Pro Tools"
          className={toolBtn(false)}
        >
          <Sliders className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="tool-rail-windows-setup-btn"
          onClick={onOpenWindowsInstaller}
          title="Windows Native Desktop App (setup.exe)"
          aria-label="Open Windows Desktop Setup"
          className={toolBtn(false)}
        >
          <MonitorDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="tool-rail-shortcuts-btn"
          onClick={onToggleShortcuts}
          title="Keyboard Shortcuts (?)"
          aria-label="Open Keyboard Shortcuts"
          className={toolBtn(false)}
        >
          <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <span className="sr-only">
          <Sparkles className="w-3 h-3" />
        </span>
      </div>
    </aside>
  );
}

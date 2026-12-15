import {
  Aperture,
  Clapperboard,
  Disc3,
  Download,
  Home,
  Keyboard,
  Music2,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { SafeAreaGuideMode } from '../types';
import type { StudioPrimarySection } from './TopHeader';

interface StudioToolRailProps {
  activeSection: StudioPrimarySection;
  videoSubMode?: 'editor' | 'visualizer';
  onReturnHome?: () => void;
  onSelectSection: (section: StudioPrimarySection) => void;
  onSelectVideoSubMode?: (mode: 'editor' | 'visualizer') => void;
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
 * Primary left-docked labeled Studio Navigation Rail (68px).
 * Acts as the single, clear source of truth for switching between TRGVC Studio's
 * 6 first-class workspaces: Video, Visualizer, Audio, Photo, AI Lab, and Export.
 */
export function StudioToolRail({
  activeSection,
  videoSubMode = 'editor',
  onReturnHome,
  onSelectSection,
  onSelectVideoSubMode,
  onOpenAlbumBatch,
  onOpenProTools,
  onToggleShortcuts,
}: StudioToolRailProps) {
  const navItems: Array<{
    id: string;
    testId: string;
    label: string;
    title: string;
    active: boolean;
    icon: typeof Clapperboard;
    onClick: () => void;
  }> = [
    {
      id: 'video',
      testId: 'tool-rail-video-btn',
      label: 'Video',
      title: 'Multi-Track Video Editor (Alt+2)',
      active: activeSection === 'video' && videoSubMode === 'editor',
      icon: Clapperboard,
      onClick: () => {
        onSelectSection('video');
        onSelectVideoSubMode?.('editor');
      },
    },
    {
      id: 'visualizer',
      testId: 'tool-rail-visualizer-btn',
      label: 'Visualizer',
      title: 'Song & Audio-Reactive Visualizer',
      active: activeSection === 'video' && videoSubMode === 'visualizer',
      icon: Sparkles,
      onClick: () => {
        onSelectSection('video');
        onSelectVideoSubMode?.('visualizer');
      },
    },
    {
      id: 'audio',
      testId: 'tool-rail-audio-btn',
      label: 'Audio',
      title: 'Audio Mastering, Lyrics & Album Creator (Alt+1)',
      active: activeSection === 'audio',
      icon: Music2,
      onClick: () => onSelectSection('audio'),
    },
    {
      id: 'picture',
      testId: 'tool-rail-picture-btn',
      label: 'Photo',
      title: 'Photo Darkroom & Cover Designer (Alt+3)',
      active: activeSection === 'picture',
      icon: Aperture,
      onClick: () => onSelectSection('picture'),
    },
    {
      id: 'ai',
      testId: 'tool-rail-ai-btn',
      label: 'AI Lab',
      title: 'AI Creative Lab — Music, Image, Video & Voice (Alt+4)',
      active: activeSection === 'ai',
      icon: Wand2,
      onClick: () => onSelectSection('ai'),
    },
    {
      id: 'export',
      testId: 'tool-rail-export-btn',
      label: 'Export',
      title: 'Unified Export Studio (Alt+5)',
      active: activeSection === 'export',
      icon: Download,
      onClick: () => onSelectSection('export'),
    },
  ];

  return (
    <aside
      aria-label="Primary studio navigation"
      data-testid="studio-tool-rail"
      className="hidden md:flex flex-col items-center justify-between w-[68px] shrink-0 bg-[var(--studio-panel)] border-r border-[var(--studio-border)] py-2.5 px-1.5 select-none"
    >
      {/* Top: Home + 6 First-Class Workspaces */}
      <nav aria-label="Studio workspaces" className="w-full flex flex-col items-center gap-1">
        {onReturnHome && (
          <>
            <button
              type="button"
              data-testid="tool-rail-home-btn"
              onClick={onReturnHome}
              title="TRGVC Studio Start Hub"
              aria-label="Return to Start Hub"
              className="w-full py-1.5 rounded-lg flex flex-col items-center justify-center gap-1 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/75 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span className="text-[10px] font-medium leading-none tracking-tight">Home</span>
            </button>
            <div className="w-9 h-px bg-[var(--studio-border)] my-1" aria-hidden="true" />
          </>
        )}

        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={item.testId}
              aria-current={item.active ? 'page' : undefined}
              onClick={item.onClick}
              title={item.title}
              className={`group relative w-full py-2 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                item.active
                  ? 'bg-[var(--studio-accent)]/15 text-[var(--studio-ink)]'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/70'
              }`}
            >
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--studio-accent)]"
                />
              )}
              <Icon
                className={`w-[18px] h-[18px] transition-colors ${
                  item.active
                    ? 'text-[var(--studio-accent-strong)]'
                    : 'text-[var(--studio-ink-muted)] group-hover:text-[var(--studio-ink)]'
                }`}
                aria-hidden="true"
              />
              <span
                className={`text-[10px] leading-none tracking-tight ${
                  item.active ? 'font-semibold text-[var(--studio-ink)]' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Bottom: Quiet Studio Utilities */}
      <div className="w-full flex flex-col items-center gap-1 pt-2 border-t border-[var(--studio-border)]">
        <button
          type="button"
          data-testid="tool-rail-album-btn"
          onClick={onOpenAlbumBatch}
          title="Album Batch Queue (Multiple Songs)"
          aria-label="Open Album Batch Queue"
          className="w-9 h-8 rounded-lg inline-flex items-center justify-center text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/75 transition-colors"
        >
          <Disc3 className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="tool-rail-pro-btn"
          onClick={onOpenProTools}
          title="Pro Studio Workbench & Presets"
          aria-label="Open Pro Studio Workbench"
          className="w-9 h-8 rounded-lg inline-flex items-center justify-center text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/75 transition-colors"
        >
          <Sliders className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="tool-rail-shortcuts-btn"
          onClick={onToggleShortcuts}
          title="Keyboard Shortcuts (?)"
          aria-label="Toggle Keyboard Shortcuts"
          className="w-9 h-8 rounded-lg inline-flex items-center justify-center text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/75 transition-colors"
        >
          <Keyboard className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

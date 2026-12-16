import { useEffect, useRef, useState } from 'react';
import {
  Aperture,
  Bookmark,
  Clapperboard,
  Cloud,
  Disc3,
  Download,
  Home,
  KeyRound,
  Keyboard,
  LogIn,
  LogOut,
  Music2,
  Sliders,
  Sparkles,
  User as UserIcon,
  Wand2,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import type { SafeAreaGuideMode } from '../types';
import type { AuthModalMode } from './AuthModal';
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
  onOpenAuthModal?: (mode?: AuthModalMode) => void;
  onOpenProjectManager?: () => void;
  onOpenApiKeySettings?: () => void;
}

/**
 * Primary left-docked labeled Studio Navigation Rail (68px).
 * Acts as the single, clear source of truth for switching between TRGVC Studio's
 * 6 first-class workspaces plus a bottom-anchored Creator Profile / Sign-In dock
 * (keeping account controls cleanly clear of Windows caption buttons).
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
  onOpenAuthModal,
  onOpenProjectManager,
  onOpenApiKeySettings,
}: StudioToolRailProps) {
  const { user, authBusy, cloudProjects, signInWithGoogle, signOutUser } = useFirebase();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountDockRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (!accountDockRef.current?.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [accountMenuOpen]);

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

  const handleOpenSignIn = () => {
    if (onOpenAuthModal) {
      onOpenAuthModal('signin');
    } else {
      void signInWithGoogle();
    }
  };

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

      {/* Bottom: Quiet Studio Utilities + Anchored Creator Profile / Sign-In Dock */}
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

        <div className="w-9 h-px bg-[var(--studio-border)] my-1" aria-hidden="true" />

        {/* Profile / Sign-In Dock (bottom-left standard workstation placement) */}
        <div ref={accountDockRef} className="relative w-full flex justify-center">
          {user ? (
            <button
              type="button"
              data-testid="rail-account-btn"
              aria-expanded={accountMenuOpen}
              onClick={() => setAccountMenuOpen((v) => !v)}
              title={`Account: ${user.displayName || user.email || 'Creator'}`}
              className={`w-full py-1.5 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors ${
                accountMenuOpen
                  ? 'bg-[var(--studio-hover)] text-[var(--studio-ink)]'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/75'
              }`}
            >
              <span className="relative inline-flex">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    className="w-7 h-7 rounded-full object-cover border border-[var(--studio-border-strong)]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-full bg-[var(--studio-accent)]/20 border border-[var(--studio-accent)]/40 inline-flex items-center justify-center text-[11px] font-semibold text-[var(--studio-accent-strong)]">
                    {(user.displayName || user.email || 'C').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[var(--studio-panel)]" />
              </span>
              <span className="text-[9.5px] font-medium leading-none tracking-tight max-w-[54px] truncate">
                {user.displayName?.split(' ')[0] || 'Account'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="rail-signin-btn"
              disabled={authBusy}
              onClick={handleOpenSignIn}
              title="Sign in to sync projects & presets across devices"
              className="w-full py-1.5 rounded-lg flex flex-col items-center justify-center gap-1 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/75 disabled:opacity-50 transition-colors"
            >
              <span className="w-7 h-7 rounded-full bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] inline-flex items-center justify-center">
                <LogIn className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              </span>
              <span className="text-[9.5px] font-medium leading-none tracking-tight">Sign In</span>
            </button>
          )}

          {accountMenuOpen && user && (
            <div
              role="menu"
              data-testid="rail-account-menu"
              className="absolute left-full bottom-0 ml-2 w-64 rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1.5 z-50"
            >
              <div className="px-3.5 py-2 border-b border-[var(--studio-border)]">
                <div className="text-[12.5px] font-semibold text-[var(--studio-ink)] truncate">
                  {user.displayName || 'Creator Account'}
                </div>
                <div className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                  {user.email || 'Cloud sync enabled'}
                </div>
                <div className="mt-1 inline-flex items-center gap-1 text-[10.5px] text-emerald-400 font-medium tabular-nums">
                  <Cloud className="w-3 h-3" />
                  <span>
                    {cloudProjects.length} cloud project{cloudProjects.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
              {onOpenProjectManager && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onOpenProjectManager();
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 transition-colors text-left"
                >
                  <Bookmark className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                  <span>Saved &amp; Cloud Projects</span>
                </button>
              )}
              {onOpenAuthModal && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onOpenAuthModal('signin');
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 transition-colors text-left"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                  <span>Profile &amp; Sync Settings</span>
                </button>
              )}
              {onOpenApiKeySettings && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onOpenApiKeySettings();
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 transition-colors text-left"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                  <span>AI API Key Settings</span>
                </button>
              )}
              <div className="my-1 border-t border-[var(--studio-border)]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountMenuOpen(false);
                  void signOutUser();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-[12px] text-red-400 hover:bg-red-500/10 transition-colors text-left"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

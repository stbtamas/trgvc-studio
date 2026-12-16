import { useEffect, useRef, useState } from 'react';
import {
  Aperture,
  ArrowRight,
  Bookmark,
  ChevronDown,
  Clapperboard,
  ClipboardCheck,
  Cloud,
  Cpu,
  Disc3,
  Download,
  FileText,
  FolderOpen,
  KeyRound,
  Keyboard,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Music2,
  Radio,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  User as UserIcon,
  Wand2,
  Wrench,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import type { StudioThemeMode } from '../types';
import { getTrgvcDesktopBridge } from '../utils/desktopBridge';
import {
  STUDIO_SURFACE_THEMES,
  type Omni1000CategoryId,
  type StudioSurfaceThemeId,
} from '../utils/studioOmni1000';
import type { AuthModalMode } from './AuthModal';
import { TrgvcBrandMark } from './TrgvcBrandMark';

export type StudioLaunchTarget =
  | { section: 'audio'; initialMenu?: 'mastering' | 'album' }
  | { section: 'video'; videoSubMode: 'editor' | 'visualizer'; aspectRatio?: '16:9' | '9:16' | '1:1' }
  | { section: 'picture' }
  | { section: 'ai' }
  | { section: 'export' };

export interface StudioHomeLauncherProps {
  onLaunch: (target: StudioLaunchTarget) => void;
  onOpenProjectManager: () => void;
  onOpenAlbumBatch: () => void;
  onOpenApiKeySettings: () => void;
  onToggleShortcuts: () => void;
  onOpenOverviewGuide: () => void;
  studioTheme: StudioThemeMode;
  onToggleStudioTheme: () => void;
  savedProjectsCount: number;
  hasActiveAudio: boolean;
  activeTrackTitle?: string | null;
  appVersion: string;
  updateAvailable?: boolean;
  latestUpdateVersion?: string;
  onOpenUpdateCenter: () => void;
  onOpenAuthModal: (mode?: AuthModalMode) => void;
  onOpenProductionNotes: () => void;
  onOpenStudioTools: () => void;
  onOpenHardwareOptimizer: () => void;
  onOpenCommandPalette?: () => void;
  checklistCompletedCount?: number;
  checklistTotalCount?: number;
  projectBpm?: number;
  activeSurfaceTheme?: StudioSurfaceThemeId;
  onSelectSurfaceTheme?: (themeId: StudioSurfaceThemeId) => void;
  onOpenOmniHub?: (initialCategory?: 'all' | Omni1000CategoryId) => void;
}

/**
 * TRGVC Studio Start Hub — Clean, spacious, single-surface launcher.
 * Eliminates duplicate sidebars and repetitive workflow strips in favor of
 * 6 clear studio cards + 4 quick-start presets + minimal header & footer.
 */
export function StudioHomeLauncher({
  onLaunch,
  onOpenProjectManager,
  onOpenAlbumBatch,
  onOpenApiKeySettings,
  onToggleShortcuts,
  onOpenOverviewGuide,
  studioTheme,
  onToggleStudioTheme,
  savedProjectsCount,
  hasActiveAudio,
  activeTrackTitle,
  appVersion,
  updateAvailable = false,
  latestUpdateVersion,
  onOpenUpdateCenter,
  onOpenAuthModal,
  onOpenProductionNotes,
  onOpenStudioTools,
  onOpenHardwareOptimizer,
  onOpenCommandPalette,
  checklistCompletedCount = 0,
  checklistTotalCount = 0,
  projectBpm = 120,
  activeSurfaceTheme = 'graphite-pro',
  onSelectSurfaceTheme,
  onOpenOmniHub,
}: StudioHomeLauncherProps) {
  const { user, authBusy, cloudProjects, signOutUser } = useFirebase();
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const desktopBridge = getTrgvcDesktopBridge();
  const isWindowsDesktop = Boolean(
    desktopBridge?.isNativeDesktop && desktopBridge?.platform === 'win32'
  );
  const isMacDesktop = Boolean(
    desktopBridge?.isNativeDesktop && desktopBridge?.platform === 'darwin'
  );
  const hasIntegratedTitlebar = isWindowsDesktop || isMacDesktop;

  useEffect(() => {
    const bridge = getTrgvcDesktopBridge();
    if (!bridge || bridge.platform !== 'win32') return;
    void bridge.setTitleBarTheme?.(studioTheme);
  }, [studioTheme]);

  useEffect(() => {
    if (!toolsMenuOpen && !accountMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (toolsMenuOpen && !toolsMenuRef.current?.contains(target)) {
        setToolsMenuOpen(false);
      }
      if (accountMenuOpen && !accountMenuRef.current?.contains(target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [toolsMenuOpen, accountMenuOpen]);

  const studios: Array<{
    id: string;
    testId: string;
    title: string;
    subtitle: string;
    description: string;
    icon: typeof Clapperboard;
    accentColor: string;
    target: StudioLaunchTarget;
    secondaryLink?: { label: string; testId: string; onClick: () => void };
  }> = [
    {
      id: 'video-editor',
      testId: 'home-launch-video-editor',
      title: 'Video Editor',
      subtitle: 'Multi-Track NLE',
      description: '3+ video & audio lanes, timeline FX, chroma key, keyframes, color grading, and titles.',
      icon: Clapperboard,
      accentColor: '#3b82f6',
      target: { section: 'video', videoSubMode: 'editor' },
    },
    {
      id: 'visualizer',
      testId: 'home-launch-video-visualizer',
      title: 'Song Visualizer',
      subtitle: 'Audio-Reactive Stage',
      description: 'Beat-synced visualizers, synced lyric animations, camera motion, and 4K/60fps renders.',
      icon: Sparkles,
      accentColor: '#8b5cf6',
      target: { section: 'video', videoSubMode: 'visualizer' },
    },
    {
      id: 'audio',
      testId: 'home-launch-audio',
      title: 'Audio Studio',
      subtitle: 'Mastering & Albums',
      description: '10-band EQ, LUFS loudness mastering, waveform trim, metadata scrubbing, and Album Creator.',
      icon: Music2,
      accentColor: '#10b981',
      target: { section: 'audio', initialMenu: 'mastering' },
      secondaryLink: {
        label: 'Open Album Creator',
        testId: 'home-launch-album-creator',
        onClick: () => onLaunch({ section: 'audio', initialMenu: 'album' }),
      },
    },
    {
      id: 'photo',
      testId: 'home-launch-photo',
      title: 'Photo Darkroom',
      subtitle: 'Cover Art & Grading',
      description: 'Non-destructive RAW/cover retouching, curves, LUTs, typography layers, and clean exports.',
      icon: Aperture,
      accentColor: '#f59e0b',
      target: { section: 'picture' },
    },
    {
      id: 'ai',
      testId: 'home-launch-ai',
      title: 'AI Creative Lab',
      subtitle: 'Generative Suite',
      description: 'Create full songs, 4K artwork, motion clips, synced lyric transcripts, and release kits.',
      icon: Wand2,
      accentColor: '#ec4899',
      target: { section: 'ai' },
    },
    {
      id: 'export',
      testId: 'home-launch-export',
      title: 'Export Studio',
      subtitle: 'Unified Delivery',
      description: 'Render full multi-track videos, visualizers, lossless WAV/MP3 masters, and hi-res covers.',
      icon: Download,
      accentColor: '#06b6d4',
      target: { section: 'export' },
    },
  ];

  const quickTemplates: Array<{
    id: string;
    title: string;
    meta: string;
    icon: typeof Monitor;
    onClick: () => void;
  }> = [
    {
      id: '16-9',
      title: 'YouTube Widescreen',
      meta: '16:9 · 1920×1080',
      icon: Monitor,
      onClick: () => onLaunch({ section: 'video', videoSubMode: 'editor', aspectRatio: '16:9' }),
    },
    {
      id: '9-16',
      title: 'Reels / TikTok / Shorts',
      meta: '9:16 · Vertical Video',
      icon: Smartphone,
      onClick: () => onLaunch({ section: 'video', videoSubMode: 'visualizer', aspectRatio: '9:16' }),
    },
    {
      id: '1-1',
      title: 'Square Visualizer',
      meta: '1:1 · Album Promo',
      icon: Square,
      onClick: () => onLaunch({ section: 'video', videoSubMode: 'visualizer', aspectRatio: '1:1' }),
    },
    {
      id: 'album',
      title: 'New Album Package',
      meta: 'Track Order · Clean Tags',
      icon: Disc3,
      onClick: () => onLaunch({ section: 'audio', initialMenu: 'album' }),
    },
  ];

  return (
    <div
      data-testid="studio-home-launcher"
      className="flex-1 min-h-0 flex flex-col bg-[var(--studio-bg)] text-[var(--studio-ink)] overflow-hidden"
    >
      {/* Unified 44px Native Desktop Titlebar (matches Windows titleBarOverlay & macOS hiddenInset) */}
      <header
        data-testid="home-top-header"
        className={`h-11 shrink-0 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] select-none ${
          hasIntegratedTitlebar ? 'trgvc-drag-region' : ''
        }`}
      >
        <div
          className={`h-full flex items-center justify-between gap-4 ${
            isMacDesktop ? 'pl-[84px]' : 'pl-3.5 sm:pl-5'
          } ${isWindowsDesktop ? 'pr-[156px]' : 'pr-3.5 sm:pr-5'}`}
        >
          {/* Zone 1 (Left): Brand Wordmark */}
          <div className="flex items-center gap-2 min-w-0 shrink-0 trgvc-no-drag">
            <TrgvcBrandMark size="sm" showWordmark={false} />
            <span className="font-display text-[13.5px] font-semibold tracking-tight text-[var(--studio-ink)] whitespace-nowrap">
              TRGVC Studio
            </span>
            <span className="hidden md:inline font-mono text-[11px] text-[var(--studio-ink-muted)] pl-0.5 tabular-nums">
              v{appVersion}
            </span>
          </div>

          {/* Zone 2 (Center): Command Search Bar (fills the titlebar cleanly like modern desktop IDEs) */}
          <div className="hidden md:flex flex-1 justify-center max-w-md px-2 trgvc-no-drag">
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                data-testid="home-command-search-btn"
                className="w-full max-w-[340px] h-7 px-3 rounded-md bg-[var(--studio-bg)]/90 hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] flex items-center justify-between gap-2 text-[12px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink-secondary)] transition-colors"
                title="Quick Search (Ctrl+K)"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Search studios, tools, or presets...</span>
                </span>
                <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-ink-muted)] shrink-0">
                  {isMacDesktop ? '⌘K' : 'Ctrl+K'}
                </kbd>
              </button>
            )}
          </div>

          {/* Zone 3 (Right): Quiet Ghost Utilities (with clean safe-area clearance before Windows controls) */}
          <div className="flex items-center gap-1 shrink-0 trgvc-no-drag">
            <button
              type="button"
              onClick={onOpenProjectManager}
              data-testid="home-projects-btn"
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[12px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/75 transition-colors whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
              <span className="hidden sm:inline">Projects</span>
              {(savedProjectsCount > 0 || cloudProjects.length > 0) && (
                <span className="font-mono text-[10.5px] text-[var(--studio-ink-muted)] tabular-nums">
                  {savedProjectsCount + cloudProjects.length}
                </span>
              )}
            </button>

            {/* Compact Tools Dropdown */}
            <div ref={toolsMenuRef} className="relative">
              <button
                type="button"
                data-testid="home-tools-menu-btn"
                aria-expanded={toolsMenuOpen}
                onClick={() => setToolsMenuOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  toolsMenuOpen
                    ? 'bg-[var(--studio-hover)] text-[var(--studio-ink)]'
                    : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/75'
                }`}
              >
                <Wrench className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                <span className="hidden sm:inline">Tools</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {toolsMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-60 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1.5 z-50">
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      onOpenAlbumBatch();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                  >
                    <Disc3 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                    <span>Album Batch Renderer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      onOpenHardwareOptimizer();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                  >
                    <Cpu className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                    <span>PC Hardware Optimizer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      onOpenProductionNotes();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <ClipboardCheck className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Release Checklist</span>
                    </span>
                    {checklistTotalCount > 0 && (
                      <span className="font-mono text-[10px] text-[var(--studio-ink-muted)] tabular-nums">
                        {checklistCompletedCount}/{checklistTotalCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      onOpenStudioTools();
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Radio className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Metronome &amp; Loudness</span>
                    </span>
                    <span className="font-mono text-[10px] text-[var(--studio-ink-muted)] tabular-nums">
                      {Math.round(projectBpm)} BPM
                    </span>
                  </button>
                  {onOpenOmniHub && (
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        onOpenOmniHub('all');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                      <span>All Studio Modules</span>
                    </button>
                  )}
                  <div className="my-1 border-t border-[var(--studio-border)]" />
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      onOpenApiKeySettings();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                    <span>AI API Key Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      onToggleShortcuts();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                  >
                    <Keyboard className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                    <span>Keyboard Shortcuts</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleStudioTheme}
              title={`Switch to ${studioTheme === 'dark' ? 'Light' : 'Dark'} Mode`}
              aria-label={`Switch to ${studioTheme === 'dark' ? 'Light' : 'Dark'} Mode`}
              className="w-7 h-7 rounded-md inline-flex items-center justify-center text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/75 transition-colors shrink-0"
            >
              {studioTheme === 'dark' ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>

            {isWindowsDesktop && (
              <span
                aria-hidden="true"
                className="w-px h-4 bg-[var(--studio-border-strong)] ml-1.5 shrink-0"
              />
            )}
          </div>
        </div>
      </header>

      {/* Scrollable Centered Start Hub Body */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll">
        <div className="max-w-[1120px] mx-auto px-6 sm:px-10 py-8 sm:py-9 space-y-8">
          {/* Sleek Non-Blocking Inline Update Strip (replaces hijacking startup popup) */}
          {updateAvailable && (
            <div
              data-testid="home-inline-update-banner"
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-accent)]/35"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-[var(--studio-accent-strong)] shrink-0" />
                <p className="text-[12.5px] text-[var(--studio-ink-secondary)] truncate">
                  <strong className="font-semibold text-[var(--studio-ink)]">
                    {latestUpdateVersion
                      ? `TRGVC Studio v${latestUpdateVersion} is ready`
                      : 'A new studio update is ready'}
                  </strong>
                  <span className="hidden sm:inline text-[var(--studio-ink-muted)]">
                    {' '}— installs smoothly in place while keeping your projects and settings.
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenUpdateCenter}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--studio-accent)]/15 hover:bg-[var(--studio-accent)]/25 text-[12px] font-semibold text-[var(--studio-accent-strong)] transition-colors shrink-0"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Review &amp; Update</span>
              </button>
            </div>
          )}

          {/* Hero Heading + Dedicated Creator Profile / Sign-In Card */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5 min-w-0">
              <h1 className="font-display text-2xl sm:text-[30px] font-semibold tracking-tight text-[var(--studio-ink)] leading-tight">
                What are you creating today?
              </h1>
              <p className="text-[13.5px] text-[var(--studio-ink-muted)] max-w-xl">
                {hasActiveAudio && activeTrackTitle
                  ? `Active session loaded: ${activeTrackTitle} — pick any studio below to continue.`
                  : 'Choose a studio to edit video, craft beat-synced visualizers, master audio, design cover art, or generate with AI.'}
              </p>
            </div>

            {/* Dedicated Profile / Sign-In Dock (well clear of native window controls) */}
            <div ref={accountMenuRef} className="relative shrink-0">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((v) => !v)}
                    data-testid="home-account-btn"
                    aria-expanded={accountMenuOpen}
                    className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] transition-colors text-left"
                  >
                    <div className="relative shrink-0">
                      {user.photoURL ? (
                        <img
                          src={user.photoURL}
                          alt={user.displayName || 'Creator avatar'}
                          className="w-9 h-9 rounded-full object-cover border border-[var(--studio-border-strong)]"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[var(--studio-accent)]/15 border border-[var(--studio-accent)]/35 flex items-center justify-center text-[13px] font-semibold text-[var(--studio-accent-strong)]">
                          {(user.displayName || user.email || 'C').slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <span
                        title="Cloud Sync Active"
                        className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--studio-panel)]"
                      />
                    </div>
                    <div className="min-w-0 max-w-[175px]">
                      <div className="text-[13px] font-semibold text-[var(--studio-ink)] truncate">
                        {user.displayName || user.email?.split('@')[0] || 'Creator Account'}
                      </div>
                      <div className="text-[11px] text-[var(--studio-ink-muted)] truncate tabular-nums">
                        {cloudProjects.length} cloud project{cloudProjects.length === 1 ? '' : 's'} · Synced
                      </div>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" />
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      data-testid="home-account-menu"
                      className="absolute right-0 top-full mt-1.5 w-64 rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1.5 z-50"
                    >
                      <div className="px-3.5 py-2 border-b border-[var(--studio-border)]">
                        <div className="text-[12.5px] font-semibold text-[var(--studio-ink)] truncate">
                          {user.displayName || 'Creator Account'}
                        </div>
                        <div className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                          {user.email || 'Cloud sync enabled'}
                        </div>
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onOpenProjectManager();
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                      >
                        <Bookmark className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>Saved &amp; Cloud Projects</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onOpenAuthModal('signin');
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                      >
                        <UserIcon className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>Profile &amp; Sync Settings</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onOpenApiKeySettings();
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 text-left transition-colors"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>AI API Key Settings</span>
                      </button>
                      <div className="my-1 border-t border-[var(--studio-border)]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          void signOutUser();
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-1.5 text-[12px] text-red-400 hover:bg-red-500/10 text-left transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border)]">
                  <div className="w-9 h-9 rounded-full bg-[var(--studio-bg)] border border-[var(--studio-border)] flex items-center justify-center text-[var(--studio-ink-muted)] shrink-0">
                    <UserIcon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 pr-1">
                    <div className="text-[12.5px] font-semibold text-[var(--studio-ink)] leading-tight">
                      Creator Profile
                    </div>
                    <div className="text-[11px] text-[var(--studio-ink-muted)] leading-tight mt-0.5">
                      Cloud saves &amp; sync
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => onOpenAuthModal('signin')}
                    data-testid="home-signin-btn"
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-[12px] font-semibold text-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    <span>Sign In</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 6 First-Class Studio Cards (Clean 3×2 Grid) */}
          <section aria-label="Creative studios">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {studios.map((studio) => {
                const Icon = studio.icon;
                return (
                  <div
                    key={studio.id}
                    className="group relative rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] hover:bg-[var(--studio-elevated)]/65 transition-all flex flex-col justify-between p-5"
                  >
                    <button
                      type="button"
                      data-testid={studio.testId}
                      onClick={() => onLaunch(studio.target)}
                      className="text-left focus-visible:outline-none after:absolute after:inset-0 after:rounded-xl"
                    >
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div
                          className="w-10 h-10 rounded-lg flex items-center justify-center border border-white/10"
                          style={{
                            backgroundColor: `${studio.accentColor}1a`,
                            color: studio.accentColor,
                          }}
                        >
                          <Icon className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <ArrowRight
                          className="w-4 h-4 text-[var(--studio-ink-muted)] opacity-40 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:text-[var(--studio-ink)] transition-all"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-baseline gap-2">
                          <h2 className="font-display text-[16px] font-semibold tracking-tight text-[var(--studio-ink)]">
                            {studio.title}
                          </h2>
                          <span className="text-[11px] font-medium text-[var(--studio-ink-muted)]">
                            {studio.subtitle}
                          </span>
                        </div>
                        <p className="text-[12.5px] leading-relaxed text-[var(--studio-ink-secondary)]/85">
                          {studio.description}
                        </p>
                      </div>
                    </button>

                    {studio.secondaryLink && (
                      <div className="relative z-10 mt-3">
                        <button
                          type="button"
                          data-testid={studio.secondaryLink.testId}
                          onClick={studio.secondaryLink.onClick}
                          className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--studio-accent-strong)] hover:underline"
                        >
                          <Disc3 className="w-3.5 h-3.5" />
                          <span>{studio.secondaryLink.label}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Quick Start Sequence Presets (4 Clean Horizontal Tiles) */}
          <section aria-label="Quick start formats" className="space-y-3">
            <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--studio-ink-muted)]">
              Quick Start Formats
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {quickTemplates.map((tpl) => {
                const Icon = tpl.icon;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={tpl.onClick}
                    className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[var(--studio-panel)]/70 hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-left transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] flex items-center justify-center text-[var(--studio-accent-strong)] shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-[var(--studio-ink)] truncate">
                        {tpl.title}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--studio-ink-muted)] truncate">
                        {tpl.meta}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Minimal Unboxed Footer Utility Row */}
          <footer className="pt-4 border-t border-[var(--studio-border)] flex flex-wrap items-center justify-between gap-4 text-[12px] text-[var(--studio-ink-muted)]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <button
                type="button"
                onClick={onOpenHardwareOptimizer}
                className="hover:text-[var(--studio-ink)] transition-colors"
              >
                Hardware Optimizer
              </button>
              <button
                type="button"
                onClick={onOpenProductionNotes}
                className="hover:text-[var(--studio-ink)] transition-colors"
              >
                Release Checklist
              </button>
              <button
                type="button"
                onClick={onOpenStudioTools}
                className="hover:text-[var(--studio-ink)] transition-colors"
              >
                Metronome &amp; Loudness
              </button>
              <button
                type="button"
                onClick={onToggleShortcuts}
                className="hover:text-[var(--studio-ink)] transition-colors"
              >
                Shortcuts
              </button>
              <button
                type="button"
                onClick={onOpenOverviewGuide}
                className="hover:text-[var(--studio-ink)] transition-colors"
              >
                Studio Guide
              </button>
              <button
                type="button"
                onClick={onOpenUpdateCenter}
                className="hover:text-[var(--studio-ink)] transition-colors"
              >
                Changelog
              </button>
            </div>

            <div className="flex items-center gap-4">
              {onSelectSurfaceTheme && (
                <div
                  className="inline-flex items-center gap-1.5"
                  aria-label="Workspace color themes"
                >
                  <span className="text-[11px] text-[var(--studio-ink-muted)] mr-1">Surface</span>
                  {STUDIO_SURFACE_THEMES.slice(0, 6).map((theme) => {
                    const isSelected = activeSurfaceTheme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => onSelectSurfaceTheme(theme.id)}
                        title={`Theme: ${theme.name}`}
                        aria-label={`Select ${theme.name} theme`}
                        className={`w-3.5 h-3.5 rounded-full transition-transform ${
                          isSelected
                            ? 'ring-2 ring-[var(--studio-ink)] ring-offset-2 ring-offset-[var(--studio-bg)] scale-105'
                            : 'opacity-65 hover:opacity-100 hover:scale-110'
                        }`}
                        style={{ backgroundColor: theme.previewSwatches[2] }}
                      />
                    );
                  })}
                </div>
              )}

              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono">
                {user ? (
                  <>
                    <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Cloud Sync Active</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                    <span>Local Workspace</span>
                  </>
                )}
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}

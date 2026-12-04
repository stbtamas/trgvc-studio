import { useEffect, useRef, useState } from 'react';
import {
  Aperture,
  ArrowRight,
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
  Moon,
  Music2,
  Radio,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  User as UserIcon,
  Wand2,
  Wrench,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import type { StudioThemeMode } from '../types';
import {
  OMNI_1000_FEATURES,
  STUDIO_SURFACE_THEMES,
  type Omni1000CategoryId,
  type StudioSurfaceThemeId,
} from '../utils/studioOmni1000';
import type { AuthModalMode } from './AuthModal';
import { TrgvcBrandMark } from './TrgvcBrandMark';

export type StudioLaunchTarget =
  | { section: 'audio' }
  | { section: 'video'; videoSubMode: 'editor' | 'visualizer' }
  | { section: 'picture' }
  | { section: 'ai' };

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
  checklistCompletedCount?: number;
  checklistTotalCount?: number;
  projectBpm?: number;
  activeSurfaceTheme?: StudioSurfaceThemeId;
  onSelectSurfaceTheme?: (themeId: StudioSurfaceThemeId) => void;
  onOpenOmniHub?: (initialCategory?: 'all' | Omni1000CategoryId) => void;
}

/**
 * Clean, distraction-free TRGVC Studio Starting Page.
 * Organizes utilities into a crisp top Tools menu, provides unified Email + Google account access,
 * and presents the 4 dedicated creative studios plus a focused quick-tools utility strip.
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
  checklistCompletedCount = 0,
  checklistTotalCount = 0,
  projectBpm = 120,
  activeSurfaceTheme = 'graphite-pro',
  onSelectSurfaceTheme,
  onOpenOmniHub,
}: StudioHomeLauncherProps) {
  const { user, cloudProjects } = useFirebase();
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!toolsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (!toolsMenuRef.current?.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsMenuOpen(false);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [toolsMenuOpen]);

  const runToolAction = (action: () => void) => {
    setToolsMenuOpen(false);
    action();
  };

  const menuItemClass =
    'w-full flex items-center justify-between gap-3 px-3 py-2 text-xs text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/15 transition-colors text-left';

  return (
    <div
      data-testid="studio-home-launcher"
      className="flex-1 min-h-0 flex flex-col bg-[var(--studio-bg)] text-[var(--studio-ink)] overflow-y-auto studio-scroll"
    >
      {/* Top Bar: Brand Mark + Organized Menu Controls */}
      <header className="h-14 px-6 sm:px-10 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <TrgvcBrandMark size="md" showWordmark />
          <span className="hidden md:inline text-[11px] font-mono text-[var(--studio-ink-muted)]">
            v{appVersion}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenOmniHub && (
            <button
              type="button"
              data-testid="home-omni-hub-btn"
              onClick={() => onOpenOmniHub('all')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Feature Suite</span>
              <span className="hidden md:inline font-mono text-[10.5px] tabular-nums text-[var(--studio-ink-muted)]">
                {OMNI_1000_FEATURES.length.toLocaleString()}
              </span>
            </button>
          )}

          {/* Organized Tools & Settings Dropdown Menu */}
          <div ref={toolsMenuRef} className="relative">
            <button
              type="button"
              data-testid="home-tools-menu-btn"
              aria-haspopup="menu"
              aria-expanded={toolsMenuOpen}
              onClick={() => setToolsMenuOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                toolsMenuOpen
                  ? 'bg-[var(--studio-hover)] text-[var(--studio-ink)]'
                  : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
              }`}
            >
              <Wrench className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Tools</span>
              <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
            </button>

            {toolsMenuOpen && (
              <div
                role="menu"
                data-testid="home-tools-dropdown"
                className="absolute right-0 top-full mt-1.5 w-64 rounded-[6px] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1 z-50"
              >
                <div className="px-3 pt-1.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                  Studio Utilities
                </div>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="home-menu-production-notes"
                  onClick={() => runToolAction(onOpenProductionNotes)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <ClipboardCheck className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Release Checklist &amp; Notes</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="home-menu-studio-tools"
                  onClick={() => runToolAction(onOpenStudioTools)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Radio className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Metronome &amp; Calibration</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runToolAction(onOpenAlbumBatch)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Disc3 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Album &amp; Multi-File Batch</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runToolAction(onOpenHardwareOptimizer)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Cpu className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Hardware &amp; GPU Optimizer</span>
                  </span>
                </button>

                <div className="my-1 border-t border-[var(--studio-border)]" />
                <div className="px-3 pt-1 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                  Preferences &amp; Help
                </div>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="home-api-key-btn"
                  onClick={() => runToolAction(onOpenApiKeySettings)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <KeyRound className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                    <span>Gemini API Key...</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runToolAction(onToggleStudioTheme)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    {studioTheme === 'dark' ? (
                      <Sun className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    )}
                    <span>
                      {studioTheme === 'dark' ? 'Switch to Daylight Light' : 'Switch to Resolve Dark'}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runToolAction(onToggleShortcuts)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Keyboard className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Keyboard Shortcuts</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">?</kbd>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runToolAction(onOpenOverviewGuide)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Documentation &amp; Guide</span>
                  </span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenUpdateCenter}
            data-testid="home-updates-btn"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              updateAvailable
                ? 'bg-[#00d8ff]/15 border border-[#00d8ff]/45 text-[#00d8ff] hover:bg-[#00d8ff]/25 font-semibold'
                : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
            }`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">
              {updateAvailable && latestUpdateVersion
                ? `Update v${latestUpdateVersion}`
                : 'Updates'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAuthModal('signin')}
            data-testid={user ? 'home-account-btn' : 'home-signin-btn'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            {user ? (
              <>
                <UserIcon className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {user.displayName?.split(' ')[0] || user.email?.split('@')[0] || 'Account'}
                </span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Sign In</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenProjectManager}
            data-testid="home-projects-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[5px] text-xs font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-[var(--studio-accent-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Projects{savedProjectsCount > 0 ? ` (${savedProjectsCount})` : ''}
            </span>
          </button>
        </div>
      </header>

      {/* Main Centered Studio Chooser */}
      <main className="flex-1 flex flex-col justify-center px-6 sm:px-10 py-5 max-w-6xl w-full mx-auto">
        <div className="mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--studio-ink-muted)]">
              TRGVC Creative Suite · 4 Studios · {OMNI_1000_FEATURES.length.toLocaleString()} Live Tools
              {user?.displayName ? ` · Welcome, ${user.displayName.split(' ')[0]}` : ''}
              {hasActiveAudio && activeTrackTitle ? ` · Track: ${activeTrackTitle}` : ''}
            </p>
            <h1
              className="text-3xl sm:text-[34px] font-semibold tracking-tight text-[var(--studio-ink)] leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              One clean workstation for every media format.
            </h1>
            <p className="text-sm text-[var(--studio-ink-secondary)] max-w-2xl leading-relaxed">
              Audio mastering, multi-track video editing, photo darkroom retouching, and AI generation—backed by {OMNI_1000_FEATURES.length.toLocaleString()} instant studio presets and customizable themes.
            </p>
          </div>
          {onSelectSurfaceTheme && (
            <div
              aria-label="Studio surface theme selector"
              className="flex items-center gap-1.5 self-start sm:self-end shrink-0"
            >
              {STUDIO_SURFACE_THEMES.map((theme) => {
                const active = activeSurfaceTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    data-testid={`home-theme-swatch-${theme.id}`}
                    onClick={() => onSelectSurfaceTheme(theme.id)}
                    title={`${theme.name} — ${theme.tagline}`}
                    aria-label={`Switch to ${theme.name} theme`}
                    aria-pressed={active}
                    className={`w-6 h-6 rounded-[5px] border flex items-center justify-center transition-all ${
                      active
                        ? 'border-[var(--studio-accent-strong)] scale-105 ring-2 ring-[var(--studio-accent)]/35'
                        : 'border-[var(--studio-border-strong)] opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: theme.previewSwatches[0] }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: theme.previewSwatches[2] }}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 4 Clean Dedicated Studio Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. VIDEO STUDIO */}
          <article
            data-testid="home-card-video"
            className="group rounded-[8px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center text-[var(--studio-accent-strong)]">
                  <Clapperboard className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-mono text-[var(--studio-ink-muted)]">Alt+2</span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[var(--studio-ink)]">Video Studio</h2>
                <p className="text-xs text-[var(--studio-ink-muted)]">
                  Multi-Track NLE · Effects Inspector · Song &amp; Visualizer
                </p>
                <p className="text-[13px] text-[var(--studio-ink-secondary)] leading-relaxed pt-0.5">
                  Edit video with organized sections for Motion, Chroma Key &amp; Masks, Lens FX, Color Scopes, and Audio Mix—or craft beat-reactive song visualizers.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--studio-border)]">
              <button
                type="button"
                data-testid="home-launch-video-editor"
                onClick={() => onLaunch({ section: 'video', videoSubMode: 'editor' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-[var(--studio-accent-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Video Editor</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="home-launch-video-visualizer"
                onClick={() => onLaunch({ section: 'video', videoSubMode: 'visualizer' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Song &amp; Visualizer</span>
              </button>
            </div>
          </article>

          {/* 2. AUDIO STUDIO */}
          <article
            data-testid="home-card-audio"
            className="group rounded-[8px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center text-[var(--studio-accent-strong)]">
                  <Music2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-mono text-[var(--studio-ink-muted)]">Alt+1</span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[var(--studio-ink)]">Audio Studio</h2>
                <p className="text-xs text-[var(--studio-ink-muted)]">
                  Mastering &amp; LUFS · Official Release Metadata (ISRC/UPC) · Lyrics
                </p>
                <p className="text-[13px] text-[var(--studio-ink-secondary)] leading-relaxed pt-0.5">
                  Master tracks with EQ, dynamics, stereo imaging, and streaming LUFS targets, manage official release metadata (ISRC, UPC, ℗/©, DDEX), and sync lyrics.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--studio-border)]">
              <button
                type="button"
                data-testid="home-launch-audio"
                onClick={() => onLaunch({ section: 'audio' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Open Audio Studio</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-testid="home-launch-album-batch"
                onClick={onOpenAlbumBatch}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[5px] text-xs font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors whitespace-nowrap shrink-0"
              >
                <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Album Batch</span>
              </button>
            </div>
          </article>

          {/* 3. PHOTO STUDIO */}
          <article
            data-testid="home-card-photo"
            className="group rounded-[8px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center text-[var(--studio-accent-strong)]">
                  <Aperture className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-mono text-[var(--studio-ink-muted)]">Alt+3</span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[var(--studio-ink)]">Photo Studio</h2>
                <p className="text-xs text-[var(--studio-ink-muted)]">
                  8-Band HSL · Tone Curves · Retouch &amp; Layers · 4K AI Upscale
                </p>
                <p className="text-[13px] text-[var(--studio-ink-secondary)] leading-relaxed pt-0.5">
                  Develop cover art and photos with curves, selective HSL color mixing, tilt-shift blur, healing brushes, and custom 16:9 / 9:16 / freeform AI upscaling.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--studio-border)]">
              <button
                type="button"
                data-testid="home-launch-photo"
                onClick={() => onLaunch({ section: 'picture' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Photo Studio</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* 4. AI LAB */}
          <article
            data-testid="home-card-ai"
            className="group rounded-[8px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="w-10 h-10 rounded-[6px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center text-[var(--studio-accent-strong)]">
                  <Wand2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-mono text-[var(--studio-ink-muted)]">Alt+4</span>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[var(--studio-ink)]">AI Creative Lab</h2>
                <p className="text-xs text-[var(--studio-ink-muted)]">
                  Music Composer · 4K Image Gen · Video Gen · Official Release Kit
                </p>
                <p className="text-[13px] text-[var(--studio-ink-secondary)] leading-relaxed pt-0.5">
                  Compose songs with Lyria 3, generate 4K cover art, synthesize video clips, transcribe vocals, and build ready-to-paste release pitches and promo kits.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--studio-border)]">
              <button
                type="button"
                data-testid="home-launch-ai"
                onClick={() => onLaunch({ section: 'ai' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[5px] text-xs font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open AI Lab</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </article>
        </div>

        {/* Focused Studio Utilities Strip */}
        <section
          aria-label="Quick production utilities"
          className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          {onOpenOmniHub && (
            <button
              type="button"
              data-testid="home-quick-omni-btn"
              onClick={() => onOpenOmniHub('all')}
              className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[7px] bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/60 text-left transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Sparkles className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                    1,040+ Feature Suite
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] truncate">
                    8 Studios · Instant Apply
                  </div>
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            data-testid="home-quick-checklist-btn"
            onClick={onOpenProductionNotes}
            className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[7px] bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ClipboardCheck className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                  Release Checklist
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] truncate">
                  {checklistCompletedCount}/{checklistTotalCount} tasks complete
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="home-quick-metronome-btn"
            onClick={onOpenStudioTools}
            className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[7px] bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Radio className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                  Metronome &amp; Tone
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] truncate">
                  {Math.round(projectBpm)} BPM · A440 · 1 kHz
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="home-quick-account-btn"
            onClick={() => onOpenAuthModal(user ? 'signin' : 'register')}
            className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[7px] bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {user ? (
                <Cloud className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                  {user ? 'Cloud Sync Active' : 'Create Free Account'}
                </div>
                <div className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                  {user
                    ? `${cloudProjects.length} cloud projects · ${user.email}`
                    : 'Any email or Google'}
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" aria-hidden="true" />
          </button>
        </section>

        {/* Quiet Footer Actions Row */}
        <div className="mt-4 pt-3 border-t border-[var(--studio-border)] flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--studio-ink-muted)]">
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onToggleShortcuts}
              className="inline-flex items-center gap-1.5 hover:text-[var(--studio-ink)] transition-colors"
            >
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Keyboard Shortcuts</span>
            </button>
            <button
              type="button"
              onClick={onOpenOverviewGuide}
              className="inline-flex items-center gap-1.5 hover:text-[var(--studio-ink)] transition-colors"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Documentation &amp; Desktop Guide</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenUpdateCenter}
            className="font-mono hover:text-[var(--studio-ink)] transition-colors"
            title="Check for updates and view changelog"
          >
            TRGVC Studio v{appVersion}
          </button>
        </div>
      </main>
    </div>
  );
}

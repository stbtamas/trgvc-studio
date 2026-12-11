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
import { StudioModuleIcon, type StudioModuleIconKind } from './StudioModuleIcon';
import { TrgvcBrandMark } from './TrgvcBrandMark';
import { START_HUB_QUICK_WORKFLOWS } from '../utils/studioCrossSuitePro';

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
  checklistCompletedCount?: number;
  checklistTotalCount?: number;
  projectBpm?: number;
  activeSurfaceTheme?: StudioSurfaceThemeId;
  onSelectSurfaceTheme?: (themeId: StudioSurfaceThemeId) => void;
  onOpenOmniHub?: (initialCategory?: 'all' | Omni1000CategoryId) => void;
}

/**
 * TRGVC Studio Start Workspace.
 * Left workstation navigation rail with quick Horizontal (16:9) / Vertical (9:16) / Square (1:1)
 * sequence presets + docked dark-charcoal studio launch grid.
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
      className="flex-1 min-h-0 flex flex-col bg-[var(--studio-frame)] text-[var(--studio-ink)] overflow-hidden"
    >
      {/* TRGVC Studio Application Title Bar */}
      <header className="h-11 px-4 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <TrgvcBrandMark size="sm" showWordmark />
          <span className="hidden md:inline text-[11px] font-mono text-[var(--studio-ink-muted)]">
            Creative Suite · v{appVersion}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenOmniHub && (
            <button
              type="button"
              data-testid="home-omni-hub-btn"
              onClick={() => onOpenOmniHub('all')}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[3px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Feature Suite</span>
              <span className="hidden md:inline font-mono text-[10px] tabular-nums text-[var(--studio-ink-muted)]">
                {OMNI_1000_FEATURES.length.toLocaleString()}
              </span>
            </button>
          )}

          {/* Organized Tools & Preferences Dropdown */}
          <div ref={toolsMenuRef} className="relative">
            <button
              type="button"
              data-testid="home-tools-menu-btn"
              aria-haspopup="menu"
              aria-expanded={toolsMenuOpen}
              onClick={() => setToolsMenuOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[3px] text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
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
                className="absolute right-0 top-full mt-1 w-64 rounded-[3px] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1 z-50"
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
                      {studioTheme === 'dark' ? 'Switch to Daylight Light' : 'Switch to Studio Dark'}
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
            className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[3px] text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              updateAvailable
                ? 'bg-[var(--studio-accent)]/18 border border-[var(--studio-accent)]/50 text-[var(--studio-accent-strong)] font-semibold'
                : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
            }`}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">
              {updateAvailable && latestUpdateVersion
                ? `Update v${latestUpdateVersion}`
                : 'Changelog'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAuthModal('signin')}
            data-testid={user ? 'home-account-btn' : 'home-signin-btn'}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[3px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink)] transition-colors whitespace-nowrap shrink-0"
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
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-[3px] text-[11px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-[var(--studio-accent-ink)] transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Projects{savedProjectsCount > 0 ? ` (${savedProjectsCount})` : ''}
            </span>
          </button>
        </div>
      </header>

      {/* Authentic Adobe Creative Cloud 2-Pane Start Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT ADOBE CC RAIL */}
        <aside
          aria-label="Creative Suite Workspaces"
          className="hidden md:flex w-[232px] shrink-0 bg-[var(--studio-panel)] border-r border-[var(--studio-border)] flex-col justify-between p-3 select-none overflow-y-auto studio-scroll"
        >
          <div className="space-y-4">
            {/* Primary Adobe Actions */}
            <div className="space-y-1.5">
              <button
                type="button"
                data-testid="home-sidebar-new-video"
                onClick={() => onLaunch({ section: 'video', videoSubMode: 'editor', aspectRatio: '16:9' })}
                className="w-full py-2 px-3 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Clapperboard className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Sequence</span>
              </button>
              <button
                type="button"
                onClick={onOpenProjectManager}
                className="w-full py-1.5 px-3 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] text-xs font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                <span>Open Project...</span>
              </button>
            </div>

            {/* Studio Workspaces Quick Switcher */}
            <div className="pt-3 border-t border-[var(--studio-border)] space-y-1">
              <div className="px-2 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                Workspaces
              </div>
              {(
                [
                  {
                    id: 'video',
                    iconKind: 'video',
                    label: 'Video Editor',
                    meta: 'NLE',
                    onClick: () => onLaunch({ section: 'video', videoSubMode: 'editor' }),
                  },
                  {
                    id: 'motion',
                    iconKind: 'motion',
                    label: 'Motion & Visualizer',
                    meta: 'FX',
                    onClick: () => onLaunch({ section: 'video', videoSubMode: 'visualizer' }),
                  },
                  {
                    id: 'photo',
                    iconKind: 'photo',
                    label: 'Photo Darkroom',
                    meta: 'RAW',
                    onClick: () => onLaunch({ section: 'picture' }),
                  },
                  {
                    id: 'audio',
                    iconKind: 'audio',
                    label: 'Audio Mastering',
                    meta: 'DSP',
                    onClick: () => onLaunch({ section: 'audio' }),
                  },
                  {
                    id: 'export',
                    iconKind: 'export',
                    label: 'Export Studio',
                    meta: 'ALL',
                    onClick: () => onLaunch({ section: 'export' }),
                  },
                  {
                    id: 'ai',
                    iconKind: 'ai',
                    label: 'AI Creative Lab',
                    meta: 'GEN',
                    onClick: () => onLaunch({ section: 'ai' }),
                  },
                ] satisfies Array<{
                  id: string;
                  iconKind: StudioModuleIconKind;
                  label: string;
                  meta: string;
                  onClick: () => void;
                }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[3px] text-left hover:bg-[var(--studio-hover)] transition-colors"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <StudioModuleIcon kind={item.iconKind} size="sm" />
                    <span className="text-xs font-medium text-[var(--studio-ink)] truncate">
                      {item.label}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)] shrink-0">
                    {item.meta}
                  </span>
                </button>
              ))}
            </div>

            {/* Quick Format Presets: Horizontal / Vertical / Square */}
            <div className="pt-3 border-t border-[var(--studio-border)] space-y-1.5">
              <div className="px-2 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                Quick Aspect Presets
              </div>
              <button
                type="button"
                data-testid="home-preset-horizontal"
                onClick={() => onLaunch({ section: 'video', videoSubMode: 'editor', aspectRatio: '16:9' })}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="w-4 h-2.5 rounded-[1px] border border-[var(--studio-accent-strong)] inline-block" />
                  <span>Horizontal 16:9</span>
                </span>
                <span className="font-mono text-[10px] text-[var(--studio-ink-muted)]">4K UHD</span>
              </button>
              <button
                type="button"
                data-testid="home-preset-vertical"
                onClick={() => onLaunch({ section: 'video', videoSubMode: 'editor', aspectRatio: '9:16' })}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="w-2.5 h-4 rounded-[1px] border border-[var(--studio-accent-strong)] inline-block mx-0.5" />
                  <span>Vertical 9:16</span>
                </span>
                <span className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Reels</span>
              </button>
              <button
                type="button"
                data-testid="home-preset-square"
                onClick={() => onLaunch({ section: 'video', videoSubMode: 'visualizer', aspectRatio: '1:1' })}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-[1px] border border-[var(--studio-accent-strong)] inline-block mx-0.5" />
                  <span>Square 1:1</span>
                </span>
                <span className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Cover</span>
              </button>
            </div>
          </div>

          {/* Left Footer Shortcuts */}
          <div className="pt-3 border-t border-[var(--studio-border)] space-y-1 text-[11px] text-[var(--studio-ink-muted)]">
            <button
              type="button"
              onClick={onToggleShortcuts}
              className="w-full flex items-center justify-between px-2 py-1 rounded-[3px] hover:bg-[var(--studio-hover)] hover:text-[var(--studio-ink)] transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Shortcuts</span>
              </span>
              <kbd className="font-mono text-[10px]">?</kbd>
            </button>
            <button
              type="button"
              onClick={onOpenOverviewGuide}
              className="w-full flex items-center gap-2 px-2 py-1 rounded-[3px] hover:bg-[var(--studio-hover)] hover:text-[var(--studio-ink)] transition-colors"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Desktop Guide</span>
            </button>
          </div>
        </aside>

        {/* MAIN ADOBE START WORKSPACE CANVAS */}
        <main className="flex-1 min-w-0 bg-[var(--studio-bg)] overflow-y-auto studio-scroll px-6 sm:px-8 py-6">
          <div className="max-w-5xl mx-auto space-y-5">
            {/* Compact Workspace Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[var(--studio-border)]">
              <div className="space-y-1">
                <p className="text-[11px] font-mono text-[var(--studio-ink-muted)]">
                  TRGVC Creative Workstation · Multi-Track NLE · Optical VFX · Photo Darkroom · Unified Export
                  {user?.displayName ? ` · ${user.displayName.split(' ')[0]}` : ''}
                  {hasActiveAudio && activeTrackTitle ? ` · Track: ${activeTrackTitle}` : ''}
                </p>
                <h1
                  className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[var(--studio-ink)] leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Choose a workspace to start editing.
                </h1>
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
                        className={`w-5 h-5 rounded-[3px] border flex items-center justify-center transition-all ${
                          active
                            ? 'border-[var(--studio-accent-strong)] ring-2 ring-[var(--studio-accent)]/35'
                            : 'border-[var(--studio-border-strong)] opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: theme.previewSwatches[0] }}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: theme.previewSwatches[2] }}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Clean Quick Start Workflows Strip */}
            <div
              data-testid="home-quick-workflows"
              className="grid grid-cols-2 lg:grid-cols-5 gap-2"
            >
              {START_HUB_QUICK_WORKFLOWS.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  data-testid={`home-workflow-${wf.id}`}
                  onClick={() => onLaunch(wf.target)}
                  className="group flex items-center justify-between gap-2 px-3 py-2 rounded-[4px] bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 text-left transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-semibold text-[var(--studio-ink)] truncate">
                      {wf.label}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--studio-ink-muted)] truncate">
                      {wf.meta}
                    </div>
                  </div>
                  <ArrowRight
                    className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] group-hover:text-[var(--studio-accent-strong)] shrink-0 transition-colors"
                    aria-hidden="true"
                  />
                </button>
              ))}
              <button
                type="button"
                data-testid="home-workflow-album-creator"
                onClick={() => onLaunch({ section: 'audio', initialMenu: 'album' })}
                className="group flex items-center justify-between gap-2 px-3 py-2 rounded-[4px] bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 text-left transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-[var(--studio-ink)] truncate">
                    Create Clean Album
                  </div>
                  <div className="text-[10px] font-mono text-[var(--studio-ink-muted)] truncate">
                    Scrub AI Tags · ZIP
                  </div>
                </div>
                <ArrowRight
                  className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] group-hover:text-[var(--studio-accent-strong)] shrink-0 transition-colors"
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* 5 Docked TRGVC Studio Workspace Tiles */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {/* 1. VIDEO STUDIO */}
              <article
                data-testid="home-card-video"
                className="rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 flex flex-col justify-between transition-colors overflow-hidden"
              >
                <div className="px-3.5 py-2 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StudioModuleIcon kind="video" size="md" />
                    <h2 className="text-xs font-semibold text-[var(--studio-ink)]">Video Editor</h2>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">Alt+2</span>
                </div>
                <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                  <p className="text-[12px] text-[var(--studio-ink-secondary)] leading-relaxed">
                    Multi-track NLE with Smart Cut, Speed Ramp curves, Warp Stabilizer, RGB Curves &amp; Color Wheels, Essential Sound, Cinema Frame Guides, and 2,200+ tools.
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      data-testid="home-launch-video-editor"
                      onClick={() => onLaunch({ section: 'video', videoSubMode: 'editor' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] text-[11px] font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap"
                    >
                      <span>Open Video Editor</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      data-testid="home-launch-video-visualizer"
                      onClick={() => onLaunch({ section: 'video', videoSubMode: 'visualizer' })}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      <StudioModuleIcon kind="motion" size="xs" variant="glyph" />
                      <span>Song &amp; Visualizer</span>
                    </button>
                  </div>
                </div>
              </article>

              {/* 2. PHOTO STUDIO */}
              <article
                data-testid="home-card-photo"
                className="rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 flex flex-col justify-between transition-colors overflow-hidden"
              >
                <div className="px-3.5 py-2 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StudioModuleIcon kind="photo" size="md" />
                    <h2 className="text-xs font-semibold text-[var(--studio-ink)]">Photo Studio</h2>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">Alt+3</span>
                </div>
                <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                  <p className="text-[12px] text-[var(--studio-ink-secondary)] leading-relaxed">
                    Darkroom engine with 1-Click Auto Tone, 8 Split-Tone Color Harmonies, Smart Look Recipes, 8-Band HSL, RGB curves, 1-click delivery sizes, and 4K AI Upscale.
                  </p>
                  <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      data-testid="home-launch-photo"
                      onClick={() => onLaunch({ section: 'picture' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] text-[11px] font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      <StudioModuleIcon kind="photo" size="xs" variant="glyph" />
                      <span>Open Photo Studio</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>

              {/* 3. UNIFIED EXPORT STUDIO */}
              <article
                data-testid="home-card-export"
                className="rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 flex flex-col justify-between transition-colors overflow-hidden"
              >
                <div className="px-3.5 py-2 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StudioModuleIcon kind="export" size="md" />
                    <h2 className="text-xs font-semibold text-[var(--studio-ink)]">Unified Export Studio</h2>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">Alt+5</span>
                </div>
                <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                  <p className="text-[12px] text-[var(--studio-ink-secondary)] leading-relaxed">
                    One destination for Video, Visualizer, Audio Master, and Still exports with Live Delivery Spec Compliance, GPU encoding, Batch Queue, and live ETA.
                  </p>
                  <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      data-testid="home-launch-export"
                      onClick={() => onLaunch({ section: 'export' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] text-[11px] font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      <StudioModuleIcon kind="export" size="xs" variant="glyph" />
                      <span>Open Export Studio</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>

              {/* 4. AUDIO STUDIO */}
              <article
                data-testid="home-card-audio"
                className="rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 flex flex-col justify-between transition-colors overflow-hidden"
              >
                <div className="px-3.5 py-2 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StudioModuleIcon kind="audio" size="md" />
                    <h2 className="text-xs font-semibold text-[var(--studio-ink)]">Audio Studio</h2>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">Alt+1</span>
                </div>
                <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                  <p className="text-[12px] text-[var(--studio-ink-secondary)] leading-relaxed">
                    Full Album Creator with deep AI-metadata scrubbing, Batch Title Tools, 8 Genre Mastering Chains, Live Headroom Advisor, A/B dry bypass, and synced lyrics.
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      data-testid="home-launch-audio"
                      onClick={() => onLaunch({ section: 'audio', initialMenu: 'mastering' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] text-[11px] font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      <StudioModuleIcon kind="audio" size="xs" variant="glyph" />
                      <span>Open Audio Studio</span>
                    </button>
                    <button
                      type="button"
                      data-testid="home-launch-album-creator"
                      onClick={() => onLaunch({ section: 'audio', initialMenu: 'album' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[3px] text-[11px] font-medium text-[var(--studio-accent-strong)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors whitespace-nowrap"
                    >
                      <Disc3 className="w-3 h-3" aria-hidden="true" />
                      <span>Album Creator</span>
                    </button>
                  </div>
                </div>
              </article>

              {/* 5. AI CREATIVE LAB */}
              <article
                data-testid="home-card-ai"
                className="rounded-[4px] bg-[var(--studio-panel)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 flex flex-col justify-between transition-colors overflow-hidden md:col-span-2 lg:col-span-2"
              >
                <div className="px-3.5 py-2 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StudioModuleIcon kind="ai" size="md" />
                    <h2 className="text-xs font-semibold text-[var(--studio-ink)]">AI Creative Lab &amp; Production Utilities</h2>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">Alt+4</span>
                </div>
                <div className="p-3.5 flex flex-col justify-between gap-3 flex-1">
                  <p className="text-[12px] text-[var(--studio-ink-secondary)] leading-relaxed">
                    Compose tracks, generate 4K cover art, synthesize video clips with 1-click Studio Style Enhancers, transcribe lyrics, and build release kits.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      data-testid="home-launch-ai"
                      onClick={() => onLaunch({ section: 'ai' })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] text-[11px] font-semibold bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      <StudioModuleIcon kind="ai" size="xs" variant="glyph" />
                      <span>Open AI Lab</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      data-testid="home-quick-checklist-btn"
                      onClick={onOpenProductionNotes}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] text-[11px] font-medium bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      <ClipboardCheck className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span>Checklist ({checklistCompletedCount}/{checklistTotalCount})</span>
                    </button>
                    <button
                      type="button"
                      data-testid="home-quick-metronome-btn"
                      onClick={onOpenStudioTools}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] text-[11px] font-medium bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      <Radio className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span>{Math.round(projectBpm)} BPM</span>
                    </button>
                    <button
                      type="button"
                      data-testid="home-quick-account-btn"
                      onClick={() => onOpenAuthModal(user ? 'signin' : 'register')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[3px] text-[11px] font-medium bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                    >
                      {user ? (
                        <Cloud className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      )}
                      <span>
                        {user ? `${cloudProjects.length} Cloud Projects` : 'Cloud Account'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            </div>

            {/* Compact Status Footer Row */}
            <div className="pt-2 border-t border-[var(--studio-border)] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--studio-ink-muted)]">
              <div className="flex items-center gap-4">
                <span className="font-mono tabular-nums">
                  {OMNI_1000_FEATURES.length.toLocaleString()} Studio Tools Ready
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onOpenHardwareOptimizer()}
                  className="hover:text-[var(--studio-ink)] transition-colors"
                >
                  GPU Hardware Optimizer
                </button>
              </div>
              <button
                type="button"
                onClick={onOpenUpdateCenter}
                className="font-mono hover:text-[var(--studio-ink)] transition-colors"
              >
                TRGVC Studio v{appVersion}
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

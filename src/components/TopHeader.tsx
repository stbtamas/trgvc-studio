import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bookmark,
  Check,
  ChevronRight,
  ClipboardCheck,
  Cloud,
  Cpu,
  Disc3,
  Download,
  FileJson,
  FilePlus2,
  FileText,
  Film,
  FolderOpen,
  Gauge,
  Home,
  ImagePlus,
  KeyRound,
  Keyboard,
  LayoutGrid,
  LogIn,
  LogOut,
  Maximize2,
  Minimize2,
  MonitorDown,
  Moon,
  Music2,
  PanelLeft,
  PanelRight,
  Radio,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Type,
  Undo2,
  User as UserIcon,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import type {
  ExportStreamMode,
  GpuPerformanceProfile,
  StudioThemeMode,
  WorkspaceLayoutPreset,
} from '../types';
import {
  getTrgvcDesktopBridge,
  type TrgvcDesktopInfo,
  type TrgvcDesktopWindowState,
} from '../utils/desktopBridge';
import { GPU_PERFORMANCE_PROFILES } from '../utils/gpuResourceOptimizer';
import { dispatchResetAllPanelLayouts } from '../utils/panelLayout';
import {
  STUDIO_SURFACE_THEMES,
  type Omni1000CategoryId,
  type StudioSurfaceThemeId,
} from '../utils/studioOmni1000';
import type { AuthModalMode } from './AuthModal';
import { PWAInstallButton } from './PWAInstallButton';
import { TrgvcBrandMark } from './TrgvcBrandMark';

export type MobilePaneId = 'stage' | 'customize' | 'lyrics';
export type StudioPrimarySection = 'audio' | 'video' | 'picture' | 'ai' | 'export';
type MenuId = 'file' | 'edit' | 'view' | 'tools' | 'help' | 'account';

interface TopHeaderProps {
  activeSection: StudioPrimarySection;
  videoSubMode?: 'editor' | 'visualizer';
  onSelectSection: (section: StudioPrimarySection) => void;
  onSelectVideoSubMode?: (mode: 'editor' | 'visualizer') => void;
  onReturnHome?: () => void;
  activeMobilePane: MobilePaneId;
  onSelectMobilePane: (pane: MobilePaneId) => void;
  onJumpToSection: (sectionId: string, mobilePane: MobilePaneId) => void;
  onOpenExport: (initialMode?: ExportStreamMode) => void;
  onOpenProjectManager: () => void;
  onOpenWindowsInstaller: () => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
  onExportRenderSheet?: () => void;
  onNewProjectReset: () => void;
  onTriggerUploadAudio: () => void;
  onTriggerUploadBackground: () => void;
  showInspector: boolean;
  showLyricsPanel: boolean;
  showBeatGuide: boolean;
  onToggleInspector: () => void;
  onToggleLyricsPanel: () => void;
  onToggleBeatGuide: () => void;
  onToggleShortcuts: () => void;
  activeProjectName?: string | null;
  projectSyncFeedback?: { kind: 'ok' | 'error'; message: string } | null;
  hasAudio: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onOpenCommandPalette?: () => void;
  studioTheme?: StudioThemeMode;
  onToggleStudioTheme?: () => void;
  gpuProfile?: GpuPerformanceProfile;
  onChangeGpuProfile?: (profile: GpuPerformanceProfile) => void;
  onSelectWorkspaceLayout?: (preset: WorkspaceLayoutPreset) => void;
  onOpenProTools?: () => void;
  onOpenAiStudio?: () => void;
  onOpenVideoEditor?: () => void;
  onOpenAlbumBatch?: () => void;
  onOpenApiKeySettings?: () => void;
  onOpenUpdateCenter?: () => void;
  updateAvailable?: boolean;
  latestUpdateVersion?: string;
  onOpenAuthModal?: (mode?: AuthModalMode) => void;
  onOpenProductionNotes?: () => void;
  onOpenStudioTools?: () => void;
  onOpenHardwareOptimizer?: () => void;
  showPerformanceHud?: boolean;
  onTogglePerformanceHud?: () => void;
  onOpenOmniHub?: (initialCategory?: 'all' | Omni1000CategoryId) => void;
  activeSurfaceTheme?: StudioSurfaceThemeId;
  onSelectSurfaceTheme?: (themeId: StudioSurfaceThemeId) => void;
}

const WORKSPACE_LABELS: Record<string, string> = {
  'video-editor': 'Video Editor',
  'video-visualizer': 'Song Visualizer',
  audio: 'Audio Studio',
  picture: 'Photo Darkroom',
  ai: 'AI Creative Lab',
  export: 'Export Studio',
};

export function TopHeader({
  activeSection,
  videoSubMode = 'editor',
  onSelectSection,
  onSelectVideoSubMode,
  onReturnHome,
  activeMobilePane,
  onSelectMobilePane,
  onOpenExport,
  onOpenProjectManager,
  onOpenWindowsInstaller,
  onExportProjectJson,
  onImportProjectJson,
  onExportRenderSheet,
  onNewProjectReset,
  onTriggerUploadAudio,
  onTriggerUploadBackground,
  showInspector,
  showLyricsPanel,
  showBeatGuide,
  onToggleInspector,
  onToggleLyricsPanel,
  onToggleBeatGuide,
  onToggleShortcuts,
  projectSyncFeedback,
  hasAudio,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onOpenCommandPalette,
  studioTheme = 'dark',
  onToggleStudioTheme,
  gpuProfile = 'balanced',
  onChangeGpuProfile,
  onSelectWorkspaceLayout,
  onOpenProTools,
  onOpenAlbumBatch,
  onOpenApiKeySettings,
  onOpenUpdateCenter,
  updateAvailable = false,
  latestUpdateVersion,
  onOpenAuthModal,
  onOpenProductionNotes,
  onOpenStudioTools,
  onOpenHardwareOptimizer,
  showPerformanceHud = false,
  onTogglePerformanceHud,
  onOpenOmniHub,
  activeSurfaceTheme = 'graphite-pro',
  onSelectSurfaceTheme,
}: TopHeaderProps) {
  const { user, authBusy, authError, cloudProjects, signInWithGoogle, signOutUser } = useFirebase();
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const menuBarRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const openedByHoverRef = useRef<MenuId | null>(null);
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);

  const handleMenuButtonClick = (id: MenuId) => {
    if (openedByHoverRef.current === id) {
      openedByHoverRef.current = null;
      setOpenMenu(id);
      return;
    }
    openedByHoverRef.current = null;
    setOpenMenu((current) => (current === id ? null : id));
  };

  const handleMenuButtonMouseEnter = (id: MenuId) => {
    if (openMenu && openMenu !== 'account' && openMenu !== id) {
      openedByHoverRef.current = id;
      setOpenMenu(id);
    }
  };

  const desktopBridge = getTrgvcDesktopBridge();
  const isNativeDesktop = Boolean(desktopBridge?.isNativeDesktop);
  const isWindowsDesktop = Boolean(isNativeDesktop && desktopBridge?.platform === 'win32');
  const isMacDesktop = Boolean(isNativeDesktop && desktopBridge?.platform === 'darwin');
  const hasIntegratedTitlebar = isWindowsDesktop || isMacDesktop;
  const [desktopInfo, setDesktopInfo] = useState<TrgvcDesktopInfo | null>(null);
  const [windowState, setWindowState] = useState<TrgvcDesktopWindowState>({
    isMaximized: false,
    isFullScreen: false,
  });

  useEffect(() => {
    const bridge = getTrgvcDesktopBridge();
    if (!bridge) return;
    let active = true;
    void bridge
      .getDesktopInfo()
      .then((info) => {
        if (active) setDesktopInfo(info);
      })
      .catch(() => {});
    const unsubState = bridge.onWindowStateChange((next) => {
      if (active) setWindowState(next);
    });
    return () => {
      active = false;
      unsubState();
    };
  }, []);

  useEffect(() => {
    const bridge = getTrgvcDesktopBridge();
    if (!bridge || bridge.platform !== 'win32') return;
    void bridge.setTitleBarTheme?.(studioTheme);
  }, [studioTheme]);

  useEffect(() => {
    if (!openMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideMenuBar = menuBarRef.current?.contains(target) ?? false;
      const insideAccount = accountMenuRef.current?.contains(target) ?? false;
      if (!insideMenuBar && !insideAccount) {
        setOpenMenu(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [openMenu]);

  const runMenuAction = (action: () => void) => {
    openedByHoverRef.current = null;
    setOpenMenu(null);
    action();
  };

  const openSignInFlow = (mode: AuthModalMode = 'signin') => {
    if (onOpenAuthModal) {
      onOpenAuthModal(mode);
    } else {
      void signInWithGoogle();
    }
  };

  const activeWorkspaceKey =
    activeSection === 'video' ? `video-${videoSubMode}` : activeSection;
  const activeWorkspaceTitle = WORKSPACE_LABELS[activeWorkspaceKey] ?? 'Studio';

  const menuButtonClass = (id: MenuId) =>
    `inline-flex items-center h-7 px-2.5 text-[12px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--studio-accent)] ${
      openMenu === id
        ? 'bg-[var(--studio-hover)] text-[var(--studio-ink)]'
        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/60'
    }`;

  const menuItemClass =
    'w-full flex items-center justify-between gap-3 px-3 py-1.5 text-[12px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/12 transition-colors text-left';

  const menuSectionHeaderClass =
    'px-3 pt-2 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]';

  const dropdownPanelClass =
    'absolute left-0 top-full mt-1.5 w-64 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1.5 z-50';

  return (
    <header
      className={`sticky top-0 z-40 shrink-0 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] select-none ${
        hasIntegratedTitlebar ? 'trgvc-drag-region' : ''
      }`}
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.trgvc.json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImportProjectJson(file);
          e.target.value = '';
        }}
      />

      {/* 3-Zone Application Header (44px — matches Windows titleBarOverlay & macOS hiddenInset) */}
      <div
        className={`h-11 flex items-center justify-between gap-3 ${
          isMacDesktop ? 'pl-[84px]' : 'pl-3'
        } ${isWindowsDesktop ? 'pr-[156px]' : 'pr-3'}`}
      >
        {/* ZONE 1 (Left): Brand Breadcrumb + 5 Crisp Text Menus */}
        <div
          ref={menuBarRef}
          className="flex items-center gap-1 min-w-0 trgvc-no-drag"
        >
          <button
            type="button"
            onClick={() => onReturnHome?.()}
            data-testid="header-home-brand-btn"
            className="inline-flex items-center gap-2 pr-1.5 py-1 rounded-md text-left hover:bg-[var(--studio-hover)]/60 transition-colors shrink-0"
            title="Return to TRGVC Studio Start Hub"
          >
            <TrgvcBrandMark size="sm" showWordmark={false} />
            <span className="font-display text-[13px] font-semibold tracking-tight text-[var(--studio-ink)] whitespace-nowrap hidden sm:inline">
              TRGVC
            </span>
          </button>

          <ChevronRight
            className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]/60 shrink-0 hidden sm:block"
            aria-hidden="true"
          />

          <span
            data-testid="header-active-workspace"
            className="text-[12.5px] font-semibold text-[var(--studio-ink)] whitespace-nowrap truncate max-w-[140px] pr-2"
          >
            {activeWorkspaceTitle}
          </span>

          <span
            className="hidden lg:inline-block w-px h-4 bg-[var(--studio-border)] mr-1 shrink-0"
            aria-hidden="true"
          />

          {/* Compact Desktop Menu Bar: File, Edit, View, Tools, Help */}
          <nav
            aria-label="Application menu bar"
            className="hidden lg:flex items-center gap-0.5 shrink-0"
          >
            {/* FILE */}
            <div className="relative">
              <button
                type="button"
                data-testid="menu-file-btn"
                aria-expanded={openMenu === 'file'}
                onClick={() => handleMenuButtonClick('file')}
                onMouseEnter={() => handleMenuButtonMouseEnter('file')}
                className={menuButtonClass('file')}
              >
                File
              </button>
              {openMenu === 'file' && (
                <div role="menu" data-testid="menu-file-panel" className={dropdownPanelClass}>
                  {onReturnHome && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(onReturnHome)}
                        className={menuItemClass}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Home className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                          <span>Start Hub</span>
                        </span>
                      </button>
                      <div className="my-1 border-t border-[var(--studio-border)]" />
                    </>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onNewProjectReset)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <FilePlus2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>New Project</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenProjectManager)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Save className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Projects &amp; Cloud Saves...</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Ctrl+S</kbd>
                  </button>
                  <div className="my-1 border-t border-[var(--studio-border)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onTriggerUploadAudio)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Music2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                      <span>{hasAudio ? 'Replace Audio Track...' : 'Import Audio Track...'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onTriggerUploadBackground)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <ImagePlus className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Import Background Image...</span>
                    </span>
                  </button>
                  <div className="my-1 border-t border-[var(--studio-border)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => importInputRef.current?.click())}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <FolderOpen className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Import Project (.json)...</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onExportProjectJson)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <FileJson className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Export Project (.json)</span>
                    </span>
                  </button>
                  {onExportRenderSheet && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onExportRenderSheet)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>Export Render Sheet (.md)</span>
                      </span>
                    </button>
                  )}
                  <div className="my-1 border-t border-[var(--studio-border)]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => onOpenExport('both'))}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Download className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                      <span>Export Studio...</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Ctrl+E</kbd>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => onOpenExport('audio-only'))}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Music2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Export Audio Only (WAV / MP3)...</span>
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* EDIT */}
            <div className="relative">
              <button
                type="button"
                data-testid="menu-edit-btn"
                aria-expanded={openMenu === 'edit'}
                onClick={() => handleMenuButtonClick('edit')}
                onMouseEnter={() => handleMenuButtonMouseEnter('edit')}
                className={menuButtonClass('edit')}
              >
                Edit
              </button>
              {openMenu === 'edit' && (
                <div role="menu" data-testid="menu-edit-panel" className={dropdownPanelClass}>
                  {onUndo && (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!canUndo}
                      onClick={() => runMenuAction(onUndo)}
                      className={`${menuItemClass} disabled:opacity-40`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Undo2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>Undo</span>
                      </span>
                      <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Ctrl+Z</kbd>
                    </button>
                  )}
                  {onRedo && (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!canRedo}
                      onClick={() => runMenuAction(onRedo)}
                      className={`${menuItemClass} disabled:opacity-40`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Redo2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>Redo</span>
                      </span>
                      <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Ctrl+Y</kbd>
                    </button>
                  )}
                  <div className="my-1 border-t border-[var(--studio-border)]" />
                  {onOpenCommandPalette && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenCommandPalette)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Search className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                        <span>Command Palette...</span>
                      </span>
                      <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Ctrl+K</kbd>
                    </button>
                  )}
                  {onOpenApiKeySettings && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenApiKeySettings)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <KeyRound className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>AI API Keys &amp; Settings...</span>
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* VIEW */}
            <div className="relative">
              <button
                type="button"
                data-testid="menu-view-btn"
                aria-expanded={openMenu === 'view'}
                onClick={() => handleMenuButtonClick('view')}
                onMouseEnter={() => handleMenuButtonMouseEnter('view')}
                className={menuButtonClass('view')}
              >
                View
              </button>
              {openMenu === 'view' && (
                <div role="menu" data-testid="menu-view-panel" className={dropdownPanelClass}>
                  <div className={menuSectionHeaderClass}>Visualizer Panels</div>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showInspector}
                    onClick={() => runMenuAction(onToggleInspector)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <PanelLeft className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Inspector Sidebar</span>
                    </span>
                    {showInspector && <Check className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showLyricsPanel}
                    onClick={() => runMenuAction(onToggleLyricsPanel)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <PanelRight className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Lyrics &amp; Timeline Panel</span>
                    </span>
                    {showLyricsPanel && <Check className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />}
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showBeatGuide}
                    onClick={() => runMenuAction(onToggleBeatGuide)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Beat Grid Overlay</span>
                    </span>
                    {showBeatGuide && <Check className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />}
                  </button>

                  {onSelectWorkspaceLayout && (
                    <>
                      <div className="my-1 border-t border-[var(--studio-border)]" />
                      <div className={menuSectionHeaderClass}>Layout Presets</div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(() => onSelectWorkspaceLayout('balanced'))}
                        className={menuItemClass}
                      >
                        <span className="inline-flex items-center gap-2">
                          <LayoutGrid className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                          <span>Balanced Studio</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(() => onSelectWorkspaceLayout('stage-focus'))}
                        className={menuItemClass}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Film className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                          <span>Cinema Focus</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(() => onSelectWorkspaceLayout('lyrics-focus'))}
                        className={menuItemClass}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Type className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                          <span>Lyrics Focus</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(() => dispatchResetAllPanelLayouts())}
                        className={menuItemClass}
                      >
                        <span className="inline-flex items-center gap-2">
                          <RotateCcw className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                          <span>Reset Panel Sizes</span>
                        </span>
                      </button>
                    </>
                  )}

                  {onToggleStudioTheme && (
                    <>
                      <div className="my-1 border-t border-[var(--studio-border)]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => runMenuAction(onToggleStudioTheme)}
                        className={menuItemClass}
                      >
                        <span className="inline-flex items-center gap-2">
                          {studioTheme === 'dark' ? (
                            <Sun className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <Moon className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                          )}
                          <span>Switch to {studioTheme === 'dark' ? 'Light' : 'Dark'} Mode</span>
                        </span>
                      </button>
                    </>
                  )}

                  {onSelectSurfaceTheme && (
                    <div className="px-3 py-2 border-t border-[var(--studio-border)] mt-1">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)] mb-1.5">
                        Surface Theme
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {STUDIO_SURFACE_THEMES.map((theme) => {
                          const isSelected = activeSurfaceTheme === theme.id;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => runMenuAction(() => onSelectSurfaceTheme(theme.id))}
                              className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] border text-left transition-colors ${
                                isSelected
                                  ? 'bg-[var(--studio-accent)]/18 border-[var(--studio-accent)]/60 text-[var(--studio-ink)] font-medium'
                                  : 'bg-[var(--studio-bg)] border-transparent text-[var(--studio-ink-secondary)] hover:border-[var(--studio-border)]'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                                style={{ backgroundColor: theme.previewSwatches[2] }}
                              />
                              <span className="truncate">{theme.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {isNativeDesktop && desktopBridge && (
                    <>
                      <div className="my-1 border-t border-[var(--studio-border)]" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() =>
                          runMenuAction(() => {
                            void desktopBridge.windowControl('toggle-fullscreen');
                          })
                        }
                        className={menuItemClass}
                      >
                        <span className="inline-flex items-center gap-2">
                          {windowState.isFullScreen ? (
                            <Minimize2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                          ) : (
                            <Maximize2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                          )}
                          <span>{windowState.isFullScreen ? 'Exit Fullscreen' : 'Toggle Fullscreen'}</span>
                        </span>
                        <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">F11</kbd>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* TOOLS */}
            <div className="relative">
              <button
                type="button"
                data-testid="menu-tools-btn"
                aria-expanded={openMenu === 'tools'}
                onClick={() => handleMenuButtonClick('tools')}
                onMouseEnter={() => handleMenuButtonMouseEnter('tools')}
                className={menuButtonClass('tools')}
              >
                Tools
              </button>
              {openMenu === 'tools' && (
                <div role="menu" data-testid="menu-tools-panel" className={dropdownPanelClass}>
                  <div className={menuSectionHeaderClass}>Production Utilities</div>
                  {onOpenAlbumBatch && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenAlbumBatch)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Disc3 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                        <span>Album Batch Renderer</span>
                      </span>
                    </button>
                  )}
                  {onOpenProTools && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenProTools)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Sliders className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>Pro Workbench &amp; Presets</span>
                      </span>
                    </button>
                  )}
                  {onOpenOmniHub && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(() => onOpenOmniHub('all'))}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                        <span>All Studio Tools &amp; Modules...</span>
                      </span>
                      <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Ctrl+Shift+F</kbd>
                    </button>
                  )}
                  {onOpenProductionNotes && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenProductionNotes)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <ClipboardCheck className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>Release Checklist &amp; Notes</span>
                      </span>
                    </button>
                  )}
                  {onOpenStudioTools && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenStudioTools)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Radio className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>Metronome &amp; Loudness Calc</span>
                      </span>
                    </button>
                  )}

                  <div className="my-1 border-t border-[var(--studio-border)]" />
                  <div className={menuSectionHeaderClass}>Performance &amp; Hardware</div>
                  {onOpenHardwareOptimizer && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenHardwareOptimizer)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Cpu className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                        <span>PC Hardware Optimizer...</span>
                      </span>
                    </button>
                  )}
                  {onTogglePerformanceHud && (
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={showPerformanceHud}
                      onClick={() => runMenuAction(onTogglePerformanceHud)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Activity className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                        <span>FPS &amp; Resource Monitor</span>
                      </span>
                      {showPerformanceHud && <Check className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />}
                    </button>
                  )}
                  {onChangeGpuProfile && (
                    <div className="px-3 pt-1.5 pb-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)] mb-1">
                        <Gauge className="w-3 h-3" />
                        <span>GPU Profile</span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {GPU_PERFORMANCE_PROFILES.map((spec) => (
                          <button
                            key={spec.id}
                            type="button"
                            onClick={() => runMenuAction(() => onChangeGpuProfile(spec.id))}
                            className={`w-full flex items-center justify-between px-2 py-1 rounded-md text-[11px] transition-colors ${
                              gpuProfile === spec.id
                                ? 'bg-[var(--studio-accent)]/15 text-[var(--studio-ink)] font-medium'
                                : 'text-[var(--studio-ink-secondary)] hover:bg-[var(--studio-hover)]'
                            }`}
                          >
                            <span>{spec.label}</span>
                            {gpuProfile === spec.id && (
                              <Check className="w-3 h-3 text-[var(--studio-accent-strong)]" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* HELP */}
            <div className="relative">
              <button
                type="button"
                data-testid="menu-help-btn"
                aria-expanded={openMenu === 'help'}
                onClick={() => handleMenuButtonClick('help')}
                onMouseEnter={() => handleMenuButtonMouseEnter('help')}
                className={menuButtonClass('help')}
              >
                Help
              </button>
              {openMenu === 'help' && (
                <div role="menu" data-testid="menu-help-panel" className={dropdownPanelClass}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onToggleShortcuts)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Keyboard className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Keyboard Shortcuts</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">?</kbd>
                  </button>
                  {onOpenUpdateCenter && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenUpdateCenter)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <RefreshCw className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                        <span>Updates &amp; Changelog</span>
                      </span>
                      {updateAvailable && (
                        <span className="text-[10px] font-mono font-semibold text-[var(--studio-accent-strong)]">
                          New
                        </span>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenWindowsInstaller)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <MonitorDown className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>Windows Desktop App</span>
                    </span>
                  </button>
                  {desktopInfo && (
                    <div className="mt-1 pt-1.5 px-3 border-t border-[var(--studio-border)] text-[10px] font-mono text-[var(--studio-ink-muted)]">
                      Desktop v{desktopInfo.appVersion} · {desktopInfo.arch}
                    </div>
                  )}
                </div>
              )}
            </div>
          </nav>

          {/* Subtle Transient Feedback Toast (only when an action just succeeded/failed) */}
          {projectSyncFeedback && (
            <span
              role="status"
              className={`hidden xl:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium truncate max-w-[200px] ml-1 ${
                projectSyncFeedback.kind === 'error'
                  ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                  : 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25'
              }`}
            >
              {projectSyncFeedback.message}
            </span>
          )}
        </div>

        {/* ZONE 2 (Center): Calm Command Search Trigger (Ctrl+K) */}
        <div className="hidden md:flex flex-1 justify-center max-w-md px-2 trgvc-no-drag">
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              data-testid="header-command-palette-btn"
              className="w-full max-w-[320px] h-7 px-3 rounded-md bg-[var(--studio-bg)]/90 hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] flex items-center justify-between gap-2 text-[12px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink-secondary)] transition-colors"
              title="Open Command Palette (Ctrl+K)"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Search tools, presets, or actions...</span>
              </span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-ink-muted)] shrink-0">
                Ctrl+K
              </kbd>
            </button>
          )}
        </div>

        {/* ZONE 3 (Right): Quiet Update Indicator + Mobile Account Fallback + 1 Primary Export CTA */}
        <div className="flex items-center gap-2 shrink-0 trgvc-no-drag">
          {!isNativeDesktop && (
            <div className="hidden xl:block">
              <PWAInstallButton />
            </div>
          )}

          {onOpenUpdateCenter && updateAvailable && (
            <button
              type="button"
              onClick={onOpenUpdateCenter}
              data-testid="header-update-btn"
              className="hidden sm:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-[var(--studio-accent)]/12 hover:bg-[var(--studio-accent)]/20 border border-[var(--studio-accent)]/35 text-[11.5px] font-medium text-[var(--studio-accent-strong)] transition-colors whitespace-nowrap"
              title={
                latestUpdateVersion
                  ? `Update ready: v${latestUpdateVersion} (Click to review & install)`
                  : 'Update ready — click to review & install'
              }
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--studio-accent-strong)]" />
              <span>{latestUpdateVersion ? `v${latestUpdateVersion}` : 'Update'}</span>
            </button>
          )}

          {/* Mobile-only Account trigger (on desktop, Profile/Login lives at the bottom of the Left Studio Rail) */}
          <div ref={accountMenuRef} className="relative md:hidden">
            {user ? (
              <button
                type="button"
                data-testid="header-account-btn"
                aria-expanded={openMenu === 'account'}
                onClick={() => handleMenuButtonClick('account')}
                className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
                title={`Signed in as ${user.displayName || user.email || 'Creator'}`}
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    className="w-4 h-4 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <UserIcon className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                )}
              </button>
            ) : (
              <button
                type="button"
                data-testid="header-signin-btn"
                disabled={authBusy}
                onClick={() => openSignInFlow('signin')}
                className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11.5px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-50 transition-colors whitespace-nowrap"
                title={authError || 'Sign in to sync projects across devices'}
              >
                <LogIn className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                <span>Sign In</span>
              </button>
            )}

            {openMenu === 'account' && user && (
              <div
                role="menu"
                data-testid="header-account-menu"
                className="absolute right-0 top-full mt-1.5 w-64 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1.5 z-50"
              >
                <div className="px-3 py-2 border-b border-[var(--studio-border)]">
                  <div className="text-[12px] font-semibold text-[var(--studio-ink)] truncate">
                    {user.displayName || 'Creator Account'}
                  </div>
                  <div className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                    {user.email || 'Cloud sync enabled'}
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1 text-[10.5px] text-emerald-400 font-medium">
                    <Cloud className="w-3 h-3" />
                    <span>{cloudProjects.length} cloud project{cloudProjects.length === 1 ? '' : 's'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onOpenProjectManager)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Bookmark className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                    <span>Saved Projects</span>
                  </span>
                </button>
                {onOpenApiKeySettings && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenApiKeySettings)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" />
                      <span>API Key Settings</span>
                    </span>
                  </button>
                )}
                <div className="my-1 border-t border-[var(--studio-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(() => void signOutUser())}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-[12px] text-red-400 hover:bg-red-500/10 transition-colors text-left"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>

          {/* Primary CTA: Export */}
          <button
            type="button"
            data-testid="open-export-btn"
            onClick={() => {
              if (activeSection === 'export') {
                onSelectSection('video');
                onSelectVideoSubMode?.('editor');
              } else {
                onOpenExport(activeSection === 'audio' ? 'audio-only' : 'both');
              }
            }}
            className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-md text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeSection === 'export'
                ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border border-[var(--studio-border-strong)] hover:bg-[var(--studio-hover)]'
                : 'bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white shadow-sm'
            }`}
            title={
              activeSection === 'export'
                ? 'Return to Editing Workspace'
                : 'Open Export Studio (Ctrl+E)'
            }
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{activeSection === 'export' ? 'Back to Edit' : 'Export'}</span>
          </button>

          {isWindowsDesktop && (
            <span
              aria-hidden="true"
              className="w-px h-4 bg-[var(--studio-border-strong)] ml-1 shrink-0"
            />
          )}
        </div>
      </div>

      {/* Mobile Visualizer Sub-Pane Tabs (ONLY on narrow screens inside Song Visualizer) */}
      {activeSection === 'video' && videoSubMode === 'visualizer' && (
        <div className="flex lg:hidden items-center justify-center gap-1 px-2 py-1.5 bg-[var(--studio-panel)] border-t border-[var(--studio-border)]">
          {(
            [
              { id: 'stage', label: 'Stage' },
              { id: 'customize', label: 'Controls' },
              { id: 'lyrics', label: 'Lyrics' },
            ] as const
          ).map((pane) => (
            <button
              key={pane.id}
              type="button"
              onClick={() => onSelectMobilePane(pane.id)}
              className={`flex-1 py-1 rounded-md text-[11px] font-medium transition-colors ${
                activeMobilePane === pane.id
                  ? 'bg-[var(--studio-accent)] text-white'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              {pane.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}

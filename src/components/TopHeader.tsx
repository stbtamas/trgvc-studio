import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Aperture,
  Bookmark,
  Check,
  Clapperboard,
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
  Headphones,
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
  Video,
  Wand2,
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
export type StudioPrimarySection = 'audio' | 'video' | 'picture' | 'ai';
type MenuId = 'file' | 'edit' | 'studio' | 'view' | 'performance' | 'help' | 'account';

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

export function TopHeader({
  activeSection,
  videoSubMode = 'editor',
  onSelectSection,
  onSelectVideoSubMode,
  onReturnHome,
  activeMobilePane,
  onSelectMobilePane,
  onJumpToSection,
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
  const {
    user,
    authBusy,
    authError,
    cloudProjects,
    signInWithGoogle,
    signOutUser,
  } = useFirebase();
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
      .catch(() => {
        // Non-fatal desktop metadata fetch
      });
    const unsubState = bridge.onWindowStateChange((next) => {
      if (active) setWindowState(next);
    });
    return () => {
      active = false;
      unsubState();
    };
  }, []);

  // Keep native Windows caption overlay (- □ ×) synced with studio dark/light theme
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
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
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

  const menuButtonClass = (id: MenuId) =>
    `inline-flex items-center h-7 px-2 text-[11.5px] font-medium rounded-[4px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--studio-accent)] ${
      openMenu === id
        ? 'bg-[var(--studio-hover)] text-[var(--studio-ink)]'
        : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/70'
    }`;

  const menuItemClass =
    'w-full flex items-center justify-between gap-3 px-3 py-1.5 text-[11.5px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/15 transition-colors text-left';

  const menuSectionHeaderClass =
    'px-3 pt-1.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]';

  const dropdownPanelClass =
    'absolute left-0 top-full mt-1 w-64 rounded-[6px] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1 z-50';

  const primarySections: Array<{
    id: StudioPrimarySection;
    label: string;
    shortcut: string;
    icon: typeof Music2;
  }> = [
    { id: 'audio', label: 'Audio', shortcut: 'Alt+1', icon: Music2 },
    { id: 'video', label: 'Video', shortcut: 'Alt+2', icon: Clapperboard },
    { id: 'picture', label: 'Photo', shortcut: 'Alt+3', icon: Aperture },
    { id: 'ai', label: 'AI Lab', shortcut: 'Alt+4', icon: Wand2 },
  ];

  return (
    <header
      data-testid="studio-top-header"
      data-desktop-mode={isNativeDesktop ? 'true' : 'false'}
      onDoubleClick={(e) => {
        if (!isNativeDesktop) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('.trgvc-no-drag')) return;
        void desktopBridge?.windowControl('maximize');
      }}
      className={`relative z-40 h-11 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] pl-3 flex items-center justify-between gap-2 shrink-0 select-none ${
        isNativeDesktop ? 'trgvc-drag-region' : ''
      } ${isWindowsDesktop ? 'pr-[148px]' : 'pr-3'}`}
    >
      {/* Zone 1: Brand Lockup + Clean 6-Menu Native Workstation Menu Bar */}
      <div className="trgvc-no-drag flex items-center gap-2 min-w-0">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            if (onReturnHome) {
              onReturnHome();
            } else {
              onSelectSection('audio');
            }
          }}
          title="Return to TRGVC Studio Start Page"
          aria-label="TRGVC Studio Home"
          data-testid="brand-lockup"
          className="inline-flex items-center whitespace-nowrap shrink-0 rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)]"
        >
          <TrgvcBrandMark size="sm" showWordmark />
        </a>

        <span
          className="hidden lg:block h-4 w-px bg-[var(--studio-border-strong)] shrink-0"
          aria-hidden="true"
        />

        {/* Organized 6-Menu Workstation Bar: File | Edit | Studio | View | Performance | Help */}
        <div
          ref={menuBarRef}
          role="menubar"
          aria-label="Studio menu bar"
          className="hidden lg:flex items-center gap-0.5 shrink-0"
        >
          {/* FILE */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'file'}
              data-testid="menu-file-btn"
              onClick={() => handleMenuButtonClick('file')}
              onMouseEnter={() => handleMenuButtonMouseEnter('file')}
              className={menuButtonClass('file')}
            >
              <span>File</span>
            </button>

            {openMenu === 'file' && (
              <div role="menu" data-testid="menu-file-dropdown" className={dropdownPanelClass}>
                {onReturnHome && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="menu-file-home"
                      onClick={() => runMenuAction(onReturnHome)}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Home className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                        <span>Start Page / Studio Chooser</span>
                      </span>
                    </button>
                    <div className="my-1 border-t border-[var(--studio-border)]" />
                  </>
                )}

                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-file-projects"
                  onClick={() => runMenuAction(onOpenProjectManager)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Save className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Save / Load Project...</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-file-save-json"
                  onClick={() => runMenuAction(onExportProjectJson)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <FileJson className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Export Project (.json)</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-file-load-json"
                  onClick={() => runMenuAction(() => importInputRef.current?.click())}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <FolderOpen className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Import Project (.json)</span>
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
                      <FileText className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      <span>Download Render Sheet (.md)</span>
                    </span>
                  </button>
                )}

                <div className="my-1 border-t border-[var(--studio-border)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('audio');
                      onTriggerUploadAudio();
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Music2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Import Audio Track...</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('video');
                      onSelectVideoSubMode?.('visualizer');
                      onTriggerUploadBackground();
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <ImagePlus className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Import Stage Backdrop...</span>
                  </span>
                </button>
                {onOpenAlbumBatch && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-file-album-batch"
                    onClick={() => runMenuAction(onOpenAlbumBatch)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Disc3 className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                      <span>Album &amp; Multi-File Batch...</span>
                    </span>
                  </button>
                )}

                <div className="my-1 border-t border-[var(--studio-border)]" />

                <button
                  type="button"
                  role="menuitem"
                  disabled={!hasAudio}
                  data-testid="menu-export-both"
                  onClick={() => runMenuAction(() => onOpenExport('both'))}
                  className={`${menuItemClass} disabled:opacity-40`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Film className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Export Video + Audio...</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!hasAudio}
                  data-testid="menu-export-video-only"
                  onClick={() => runMenuAction(() => onOpenExport('video-only'))}
                  className={`${menuItemClass} disabled:opacity-40`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Video className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Export Video Only...</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!hasAudio}
                  data-testid="menu-export-audio-only"
                  onClick={() => runMenuAction(() => onOpenExport('audio-only'))}
                  className={`${menuItemClass} disabled:opacity-40`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Headphones className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Export Audio Master...</span>
                  </span>
                </button>

                <div className="my-1 border-t border-[var(--studio-border)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onNewProjectReset)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <FilePlus2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>New / Reset Studio</span>
                  </span>
                </button>
                {isNativeDesktop && desktopBridge && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => void desktopBridge.windowControl('reload'))}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      <span>Reload Studio Window</span>
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* EDIT */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'edit'}
              data-testid="menu-edit-btn"
              onClick={() => handleMenuButtonClick('edit')}
              onMouseEnter={() => handleMenuButtonMouseEnter('edit')}
              className={menuButtonClass('edit')}
            >
              <span>Edit</span>
            </button>

            {openMenu === 'edit' && (
              <div role="menu" data-testid="menu-edit-dropdown" className={dropdownPanelClass}>
                {onUndo && onRedo && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!canUndo}
                      data-testid="menu-edit-undo"
                      onClick={() => runMenuAction(onUndo)}
                      className={`${menuItemClass} disabled:opacity-40`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Undo2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                        <span>Undo</span>
                      </span>
                      <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Ctrl+Z</kbd>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!canRedo}
                      data-testid="menu-edit-redo"
                      onClick={() => runMenuAction(onRedo)}
                      className={`${menuItemClass} disabled:opacity-40`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Redo2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                        <span>Redo</span>
                      </span>
                      <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Ctrl+Y</kbd>
                    </button>
                    <div className="my-1 border-t border-[var(--studio-border)]" />
                  </>
                )}

                <div className={menuSectionHeaderClass}>Audio &amp; Visualizer Modules</div>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-edit-audio-editor"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('audio');
                      onJumpToSection('section-audio-editor', 'customize');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Pro Audio Mastering</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('audio');
                      onJumpToSection('section-audio', 'customize');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Music2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Audio Track &amp; Trim</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('video');
                      onSelectVideoSubMode?.('visualizer');
                      onJumpToSection('section-templates', 'customize');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Visualizer Style &amp; Colors</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-edit-lighting-motion"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('video');
                      onSelectVideoSubMode?.('visualizer');
                      onJumpToSection('section-lighting-motion', 'customize');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Sun className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Glow &amp; Motion Blur</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-edit-cinema-fx"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('video');
                      onSelectVideoSubMode?.('visualizer');
                      onJumpToSection('section-cinema-fx', 'customize');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Film className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Cinema &amp; Atmosphere</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('video');
                      onSelectVideoSubMode?.('visualizer');
                      onJumpToSection('section-beat', 'customize');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Beat &amp; Tempo Sync</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('video');
                      onSelectVideoSubMode?.('visualizer');
                      onJumpToSection('section-lyrics', 'lyrics');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Type className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Lyrics Editor</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('video');
                      onSelectVideoSubMode?.('visualizer');
                      onJumpToSection('section-presets', 'customize');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Bookmark className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Preset Gallery</span>
                  </span>
                </button>

                <div className="my-1 border-t border-[var(--studio-border)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onNewProjectReset)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <RotateCcw className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Reset All Controls</span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* STUDIO (Workspaces + Production Utilities) */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'studio'}
              data-testid="menu-studio-btn"
              onClick={() => handleMenuButtonClick('studio')}
              onMouseEnter={() => handleMenuButtonMouseEnter('studio')}
              className={menuButtonClass('studio')}
            >
              <span>Studio</span>
            </button>

            {openMenu === 'studio' && (
              <div role="menu" data-testid="menu-studio-dropdown" className={dropdownPanelClass}>
                <div className={menuSectionHeaderClass}>Workspaces</div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(() => onSelectSection('audio'))}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Music2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Audio Mastering Studio</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Alt+1</kbd>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('video');
                      onSelectVideoSubMode?.('editor');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Clapperboard className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Video Editor (NLE)</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Alt+2</kbd>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('video');
                      onSelectVideoSubMode?.('visualizer');
                    })
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Song &amp; Visualizer Stage</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(() => onSelectSection('picture'))}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Aperture className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Photo Darkroom &amp; Upscaler</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Alt+3</kbd>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(() => onSelectSection('ai'))}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Wand2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>AI Creative Lab</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Alt+4</kbd>
                </button>

                <div className="my-1 border-t border-[var(--studio-border)]" />
                <div className={menuSectionHeaderClass}>Production Tools</div>

                {onOpenOmniHub && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-studio-omni-hub"
                    onClick={() => runMenuAction(() => onOpenOmniHub('all'))}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span>1,040+ Feature Suite...</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Ctrl+Shift+F</kbd>
                  </button>
                )}

                {onOpenProductionNotes && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-studio-production-notes"
                    onClick={() => runMenuAction(onOpenProductionNotes)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <ClipboardCheck className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                      <span>Release Checklist &amp; Notes...</span>
                    </span>
                  </button>
                )}
                {onOpenStudioTools && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-studio-audio-tools"
                    onClick={() => runMenuAction(onOpenStudioTools)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Radio className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                      <span>Metronome &amp; Calibration...</span>
                    </span>
                  </button>
                )}
                {onOpenProTools && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-edit-pro-tools"
                    onClick={() => runMenuAction(onOpenProTools)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Sliders className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      <span>Studio Pro Workbench...</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Shift+P</kbd>
                  </button>
                )}
                {onOpenAlbumBatch && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenAlbumBatch)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Disc3 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      <span>Album &amp; Multi-File Batch...</span>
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
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'view'}
              data-testid="menu-view-btn"
              onClick={() => handleMenuButtonClick('view')}
              onMouseEnter={() => handleMenuButtonMouseEnter('view')}
              className={menuButtonClass('view')}
            >
              <span>View</span>
            </button>

            {openMenu === 'view' && (
              <div role="menu" data-testid="menu-view-dropdown" className={dropdownPanelClass}>
                <div className={menuSectionHeaderClass}>Panels &amp; Guides</div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onToggleInspector)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <PanelLeft className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Audio Effect Controls</span>
                  </span>
                  {showInspector && <Check className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onToggleLyricsPanel)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <PanelRight className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Synced Lyrics Panel</span>
                  </span>
                  {showLyricsPanel && <Check className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onToggleBeatGuide)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Beat Guide Overlay</span>
                  </span>
                  {showBeatGuide && <Check className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />}
                </button>

                {onSelectWorkspaceLayout && (
                  <>
                    <div className="my-1 border-t border-[var(--studio-border)]" />
                    <div className={menuSectionHeaderClass}>Visualizer Layout Preset</div>
                    {(
                      [
                        { id: 'balanced', label: 'Balanced 3-Column' },
                        { id: 'stage-focus', label: 'Stage Focus (Zen)' },
                        { id: 'lyrics-focus', label: 'Lyrics Studio' },
                        { id: 'inspector-focus', label: 'Controls Focus' },
                      ] as const
                    ).map((layout) => (
                      <button
                        key={layout.id}
                        type="button"
                        role="menuitem"
                        onClick={() =>
                          runMenuAction(() => {
                            onSelectSection('video');
                            onSelectVideoSubMode?.('visualizer');
                            onSelectWorkspaceLayout(layout.id);
                          })
                        }
                        className={menuItemClass}
                      >
                        <span className="inline-flex items-center gap-2">
                          <LayoutGrid className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                          <span>{layout.label}</span>
                        </span>
                      </button>
                    ))}
                  </>
                )}

                <div className="my-1 border-t border-[var(--studio-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-view-reset-panels"
                  onClick={() => runMenuAction(() => dispatchResetAllPanelLayouts())}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <RotateCcw className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Reset Workspace Panel Sizes</span>
                  </span>
                </button>

                <div className="my-1 border-t border-[var(--studio-border)]" />
                <div className={menuSectionHeaderClass}>Studio Surface Themes</div>

                {onSelectSurfaceTheme ? (
                  STUDIO_SURFACE_THEMES.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      role="menuitem"
                      data-testid={`menu-view-theme-${theme.id}`}
                      onClick={() => runMenuAction(() => onSelectSurfaceTheme(theme.id))}
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full border border-white/20 shrink-0"
                          style={{ backgroundColor: theme.previewSwatches[2] }}
                          aria-hidden="true"
                        />
                        <span>{theme.name}</span>
                      </span>
                      {activeSurfaceTheme === theme.id && (
                        <Check className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                      )}
                    </button>
                  ))
                ) : (
                  onToggleStudioTheme && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="menu-view-theme-toggle"
                      onClick={() => runMenuAction(onToggleStudioTheme)}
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
                  )
                )}

                {isNativeDesktop && desktopBridge && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-view-fullscreen"
                    onClick={() =>
                      runMenuAction(() => void desktopBridge.windowControl('toggle-fullscreen'))
                    }
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      {windowState.isFullScreen ? (
                        <Minimize2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      )}
                      <span>
                        {windowState.isFullScreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                      </span>
                    </span>
                    <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">F11</kbd>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* PERFORMANCE */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'performance'}
              data-testid="menu-performance-btn"
              onClick={() => handleMenuButtonClick('performance')}
              onMouseEnter={() => handleMenuButtonMouseEnter('performance')}
              className={menuButtonClass('performance')}
            >
              <span>Performance</span>
            </button>

            {openMenu === 'performance' && (
              <div role="menu" data-testid="menu-performance-dropdown" className={dropdownPanelClass}>
                {onChangeGpuProfile && (
                  <>
                    <div className={menuSectionHeaderClass}>GPU Preview &amp; Export Profile</div>
                    {GPU_PERFORMANCE_PROFILES.map((prof) => (
                      <button
                        key={prof.id}
                        type="button"
                        role="menuitem"
                        data-testid={`menu-gpu-profile-${prof.id}`}
                        onClick={() => runMenuAction(() => onChangeGpuProfile(prof.id))}
                        className={menuItemClass}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Cpu className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                          <span>{prof.label}</span>
                        </span>
                        {gpuProfile === prof.id && (
                          <Check className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                        )}
                      </button>
                    ))}
                    <div className="my-1 border-t border-[var(--studio-border)]" />
                  </>
                )}

                {onTogglePerformanceHud && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-performance-hud-toggle"
                    onClick={() => runMenuAction(onTogglePerformanceHud)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Gauge className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                      <span>Live FPS &amp; Memory Monitor</span>
                    </span>
                    {showPerformanceHud && (
                      <Check className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    )}
                  </button>
                )}

                {onOpenHardwareOptimizer && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-performance-hardware-optimizer"
                    onClick={() => runMenuAction(onOpenHardwareOptimizer)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Sliders className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      <span>Hardware &amp; NVENC Optimizer...</span>
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* HELP */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'help'}
              data-testid="menu-help-btn"
              onClick={() => handleMenuButtonClick('help')}
              onMouseEnter={() => handleMenuButtonMouseEnter('help')}
              className={menuButtonClass('help')}
            >
              <span>Help</span>
            </button>

            {openMenu === 'help' && (
              <div role="menu" data-testid="menu-help-dropdown" className={dropdownPanelClass}>
                <div className={menuSectionHeaderClass}>Account &amp; Credentials</div>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-help-account"
                  onClick={() => runMenuAction(() => openSignInFlow('signin'))}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>{user ? 'Account & Cloud Sync...' : 'Sign In / Create Account...'}</span>
                  </span>
                </button>
                {onOpenApiKeySettings && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-help-api-key"
                    onClick={() => runMenuAction(onOpenApiKeySettings)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <KeyRound className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      <span>Gemini API Key...</span>
                    </span>
                  </button>
                )}

                <div className="my-1 border-t border-[var(--studio-border)]" />
                <div className={menuSectionHeaderClass}>Updates &amp; Guides</div>

                {onOpenUpdateCenter && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-help-updates"
                    onClick={() => runMenuAction(onOpenUpdateCenter)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Download
                        className={`w-3.5 h-3.5 ${
                          updateAvailable ? 'text-emerald-400' : 'text-[var(--studio-accent)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {updateAvailable && latestUpdateVersion
                          ? `Update Available (v${latestUpdateVersion})...`
                          : 'Check for GitHub Updates...'}
                      </span>
                    </span>
                  </button>
                )}
                {!isNativeDesktop && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="open-windows-installer-btn"
                    onClick={() => runMenuAction(onOpenWindowsInstaller)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <MonitorDown className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                      <span>Windows Desktop setup.exe</span>
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-view-instructions"
                  onClick={() => runMenuAction(() => window.__showTrgvcPromo?.('instructions'))}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>README &amp; Instructions Guide</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-view-promo-page"
                  onClick={() => runMenuAction(() => window.__showTrgvcPromo?.())}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Film className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>App Overview &amp; Showcase</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onToggleShortcuts)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Keyboard className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    <span>Keyboard Shortcuts</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">?</kbd>
                </button>

                {isNativeDesktop && desktopBridge && (
                  <>
                    <div className="my-1 border-t border-[var(--studio-border)]" />
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="menu-help-logs-folder"
                      onClick={() =>
                        runMenuAction(() => void desktopBridge.openAppFolder('logs'))
                      }
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <FolderOpen className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                        <span>Open Desktop Logs Folder</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="menu-help-install-folder"
                      onClick={() =>
                        runMenuAction(() => void desktopBridge.openAppFolder('install'))
                      }
                      className={menuItemClass}
                    >
                      <span className="inline-flex items-center gap-2">
                        <FolderOpen className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                        <span>Open Install Folder</span>
                      </span>
                    </button>
                    {desktopInfo?.appVersion && (
                      <div className="mt-1 px-3 pt-1.5 pb-1 border-t border-[var(--studio-border)] text-[10px] font-mono text-[var(--studio-ink-muted)]">
                        TRGVC Studio v{desktopInfo.appVersion} · Desktop
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Quiet ephemeral feedback toast */}
        {projectSyncFeedback && (
          <span
            className={`hidden 2xl:inline text-[11px] font-medium truncate max-w-[160px] ${
              projectSyncFeedback.kind === 'ok' ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {projectSyncFeedback.message}
          </span>
        )}
      </div>

      {/* Zone 2: Clean Centered 4-Pillar Workstation Switcher */}
      <div className="trgvc-no-drag flex items-center justify-center gap-2 min-w-0">
        <nav
          aria-label="TRGVC Studio sections"
          data-testid="adobe-workspace-tabs"
          className="inline-flex items-center rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5 shrink-0"
        >
          {primarySections.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                data-testid={`workspace-tab-${sec.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectSection(sec.id)}
                title={`${sec.label} Studio (${sec.shortcut})`}
                className={`relative px-2.5 sm:px-3.5 py-1 rounded-[4px] inline-flex items-center gap-1.5 text-[11.5px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                  active
                    ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] shadow-sm'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    active ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'
                  }`}
                  aria-hidden="true"
                />
                <span>{sec.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-[var(--studio-accent)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Mobile sub-pane switcher when inside Video Song Visualizer */}
        {activeSection === 'video' && videoSubMode === 'visualizer' && (
          <div className="flex md:hidden items-center gap-0.5 bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5 rounded-[4px] shrink-0">
            {(
              [
                { id: 'stage', label: 'Stage' },
                { id: 'customize', label: 'FX' },
                { id: 'lyrics', label: 'Lyrics' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectMobilePane(tab.id)}
                className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[3px] transition-colors whitespace-nowrap ${
                  activeMobilePane === tab.id
                    ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)]'
                    : 'text-[var(--studio-ink-muted)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Zone 3: Focused Utility Bar (Search + Account + Export) */}
      <div className="trgvc-no-drag flex items-center gap-1.5 shrink-0">
        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          data-testid="import-project-json-input"
          aria-label="Choose project JSON file to load"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportProjectJson(file);
            }
            e.currentTarget.value = '';
          }}
        />

        {onOpenOmniHub && (
          <button
            type="button"
            data-testid="open-omni-hub-btn"
            onClick={() => onOpenOmniHub('all')}
            title="Open 1,040+ Multifunction Feature Suite (Ctrl+Shift+F)"
            className="inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-medium text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] rounded-[4px] transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <span className="hidden lg:inline">1,040+ Tools</span>
          </button>
        )}

        {onOpenCommandPalette && (
          <button
            type="button"
            data-testid="open-command-palette-btn"
            onClick={onOpenCommandPalette}
            aria-label="Search tools and presets (Ctrl+K)"
            title="Command Palette & Tool Search (Ctrl+K)"
            className="inline-flex items-center gap-1.5 h-7 px-2 text-[11px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-[4px] transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden xl:inline font-mono text-[10px]">Ctrl+K</span>
          </button>
        )}

        {onOpenUpdateCenter && updateAvailable && (
          <button
            type="button"
            data-testid="header-update-btn"
            onClick={onOpenUpdateCenter}
            title={`TRGVC Studio v${latestUpdateVersion || 'new'} available on GitHub — click to update`}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-semibold text-emerald-200 hover:text-white bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 rounded-[4px] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
            <span>Update{latestUpdateVersion ? ` v${latestUpdateVersion}` : ''}</span>
          </button>
        )}

        <PWAInstallButton />

        <span
          className="hidden sm:block h-4 w-px bg-[var(--studio-border)] mx-0.5 shrink-0"
          aria-hidden="true"
        />

        {/* Account / Unified Sign-In (Email + Google) */}
        <div ref={accountMenuRef} className="relative shrink-0">
          {user ? (
            <>
              <button
                type="button"
                data-testid="header-account-btn"
                onClick={() => setOpenMenu((m) => (m === 'account' ? null : 'account'))}
                className="inline-flex items-center gap-1.5 h-7 px-2 text-[11.5px] font-medium text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-[4px] transition-colors whitespace-nowrap shrink-0"
                title={user.email || user.displayName || 'Cloud Account'}
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account'}
                    className="w-4 h-4 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <UserIcon className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                )}
                <span className="hidden xl:inline max-w-[92px] truncate">
                  {user.displayName?.split(' ')[0] || user.email?.split('@')[0] || 'Account'}
                </span>
              </button>
              {openMenu === 'account' && (
                <div
                  role="menu"
                  data-testid="header-account-dropdown"
                  className="absolute right-0 top-full mt-1 w-64 rounded-[6px] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1 z-50"
                >
                  <div className="px-3 py-2 border-b border-[var(--studio-border)]">
                    <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                      {user.displayName || 'Studio Creator'}
                    </div>
                    <div className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                      {user.email}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--studio-ink-muted)] mt-0.5">
                      {user.emailVerified ? 'Verified account' : 'Verification email pending'}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(() => openSignInFlow('signin'))}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span>Account &amp; Security</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenProjectManager)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Cloud className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      <span>Cloud Projects ({cloudProjects.length})</span>
                    </span>
                  </button>
                  <div className="my-1 border-t border-[var(--studio-border)]" />
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="header-signout-btn"
                    onClick={() => runMenuAction(() => void signOutUser())}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <LogOut className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                      <span>Sign Out</span>
                    </span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              data-testid="header-signin-btn"
              disabled={authBusy}
              onClick={() => openSignInFlow('signin')}
              title={authError || 'Sign in or create a TRGVC Studio account with any email or Google'}
              className={`inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-medium rounded-[4px] transition-colors whitespace-nowrap shrink-0 disabled:opacity-55 ${
                authError
                  ? 'text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45'
                  : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)]'
              }`}
            >
              <LogIn className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span className="hidden sm:inline">{authBusy ? 'Signing in...' : 'Sign In'}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenExport('both')}
          disabled={!hasAudio}
          data-testid="open-export-btn"
          className="inline-flex items-center gap-1.5 h-7 px-3 text-[11.5px] font-semibold text-[var(--studio-accent-ink)] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none rounded-[4px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)]"
        >
          <Film className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}

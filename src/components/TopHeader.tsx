import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Aperture,
  Bookmark,
  Check,
  Clapperboard,
  Cloud,
  Cpu,
  Disc3,
  Download,
  FileJson,
  FilePlus2,
  FileText,
  Film,
  FolderOpen,
  Headphones,
  ImagePlus,
  KeyRound,
  Keyboard,
  LayoutGrid,
  LogIn,
  LogOut,
  MonitorDown,
  Moon,
  Music2,
  PanelLeft,
  PanelRight,
  Redo2,
  RotateCcw,
  Save,
  Search,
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
import { GPU_PERFORMANCE_PROFILES } from '../utils/gpuResourceOptimizer';
import { PWAInstallButton } from './PWAInstallButton';
import { TrgvcBrandMark } from './TrgvcBrandMark';

export type MobilePaneId = 'stage' | 'customize' | 'lyrics';
export type StudioPrimarySection = 'audio' | 'video' | 'picture' | 'ai';
type MenuId = 'file' | 'edit' | 'view' | 'export' | 'account';

interface TopHeaderProps {
  activeSection: StudioPrimarySection;
  onSelectSection: (section: StudioPrimarySection) => void;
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
}

export function TopHeader({
  activeSection,
  onSelectSection,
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
  activeProjectName = null,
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
}: TopHeaderProps) {
  const { user, authBusy, authError, cloudProjects, signInWithGoogle, signOutUser } = useFirebase();
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const menuBarRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);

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
    setOpenMenu(null);
    action();
  };

  const menuButtonClass = (id: MenuId) =>
    `inline-flex items-center px-2 py-1 text-[11.5px] font-medium rounded-[4px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--studio-accent)] ${
      openMenu === id
        ? 'bg-[var(--studio-hover)] text-[var(--studio-ink)]'
        : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/70'
    }`;

  const menuItemClass =
    'w-full flex items-center justify-between gap-3 px-3 py-1.5 text-[11.5px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-accent)]/20 transition-colors text-left';

  const dropdownPanelClass =
    'absolute left-0 top-full mt-1 w-64 rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1 z-50';

  const primarySections: Array<{
    id: StudioPrimarySection;
    label: string;
    shortcut: string;
    icon: typeof Music2;
  }> = [
    { id: 'audio', label: 'Audio', shortcut: 'Alt+1', icon: Music2 },
    { id: 'video', label: 'Video', shortcut: 'Alt+2', icon: Clapperboard },
    { id: 'picture', label: 'Picture', shortcut: 'Alt+3', icon: Aperture },
    { id: 'ai', label: 'AI Lab', shortcut: 'Alt+4', icon: Wand2 },
  ];

  return (
    <header className="relative z-40 h-11 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] px-3 flex items-center justify-between gap-3 shrink-0 select-none">
      {/* Zone 1: TRGVC Studio Brand Mark + Native Workstation Menu Bar + Undo/Redo */}
      <div className="flex items-center gap-2.5 min-w-0">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection('audio');
          }}
          aria-label="TRGVC Studio Home"
          data-testid="brand-lockup"
          className="inline-flex items-center whitespace-nowrap shrink-0 rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)]"
        >
          <TrgvcBrandMark size="md" showWordmark />
        </a>

        <span
          className="hidden md:block h-4 w-px bg-[var(--studio-border-strong)] shrink-0"
          aria-hidden="true"
        />

        {/* Workstation Menu Bar */}
        <div
          ref={menuBarRef}
          role="menubar"
          aria-label="Studio menu bar"
          className="hidden md:flex items-center gap-0.5 shrink-0"
        >
          {/* FILE */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'file'}
              data-testid="menu-file-btn"
              onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
              onMouseEnter={() => {
                if (openMenu) setOpenMenu('file');
              }}
              className={menuButtonClass('file')}
            >
              <span>File</span>
            </button>

            {openMenu === 'file' && (
              <div role="menu" data-testid="menu-file-dropdown" className={dropdownPanelClass}>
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
                      onSelectSection('audio');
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
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-file-video-editor"
                  onClick={() => runMenuAction(() => onSelectSection('video'))}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Clapperboard className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Video NLE Studio (1,200 Tools)</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Alt+2</kbd>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-file-picture-editor"
                  onClick={() => runMenuAction(() => onSelectSection('picture'))}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Aperture className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Picture Darkroom Studio</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Alt+3</kbd>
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
                      <Disc3 className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span>Album &amp; Multi-File Batch Studio...</span>
                    </span>
                  </button>
                )}
                <div className="my-1 border-t border-[var(--studio-border)]" />
                {onOpenApiKeySettings && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-file-api-key"
                    onClick={() => runMenuAction(onOpenApiKeySettings)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <KeyRound className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                      <span>Gemini API Key...</span>
                    </span>
                  </button>
                )}
                {onOpenUpdateCenter && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-file-updates"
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
              onClick={() => setOpenMenu((m) => (m === 'edit' ? null : 'edit'))}
              onMouseEnter={() => {
                if (openMenu) setOpenMenu('edit');
              }}
              className={menuButtonClass('edit')}
            >
              <span>Edit</span>
            </button>

            {openMenu === 'edit' && (
              <div role="menu" data-testid="menu-edit-dropdown" className={dropdownPanelClass}>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-edit-ai-studio"
                  onClick={() => runMenuAction(() => onSelectSection('ai'))}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Wand2 className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>AI Creative Lab</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Alt+4</kbd>
                </button>
                {onOpenProTools && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="menu-edit-pro-tools"
                    onClick={() => runMenuAction(onOpenProTools)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                      <span>Studio Pro Workbench...</span>
                    </span>
                    <kbd className="font-mono text-[10px] text-[var(--studio-ink-muted)]">Shift+P</kbd>
                  </button>
                )}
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
                <div className="my-1 border-t border-[var(--studio-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => {
                      onSelectSection('audio');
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
                      onSelectSection('audio');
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
                      onSelectSection('audio');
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
                      onSelectSection('audio');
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
                      onSelectSection('audio');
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
                      onSelectSection('audio');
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

          {/* VIEW */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'view'}
              data-testid="menu-view-btn"
              onClick={() => setOpenMenu((m) => (m === 'view' ? null : 'view'))}
              onMouseEnter={() => {
                if (openMenu) setOpenMenu('view');
              }}
              className={menuButtonClass('view')}
            >
              <span>View</span>
            </button>

            {openMenu === 'view' && (
              <div role="menu" data-testid="menu-view-dropdown" className={dropdownPanelClass}>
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
                    <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                      Audio Layout Preset
                    </div>
                    {(
                      [
                        { id: 'balanced', label: 'Balanced 3-Column' },
                        { id: 'stage-focus', label: 'Stage Focus (Zen)' },
                        { id: 'lyrics-focus', label: 'Lyrics Studio' },
                        { id: 'inspector-focus', label: 'Mastering Focus' },
                      ] as const
                    ).map((layout) => (
                      <button
                        key={layout.id}
                        type="button"
                        role="menuitem"
                        onClick={() =>
                          runMenuAction(() => {
                            onSelectSection('audio');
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
                {onChangeGpuProfile && (
                  <>
                    <div className="my-1 border-t border-[var(--studio-border)]" />
                    <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                      GPU Preview Profile
                    </div>
                    {GPU_PERFORMANCE_PROFILES.map((prof) => (
                      <button
                        key={prof.id}
                        type="button"
                        role="menuitem"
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
                  </>
                )}
                <div className="my-1 border-t border-[var(--studio-border)]" />
                {onToggleStudioTheme && (
                  <button
                    type="button"
                    role="menuitem"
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
                )}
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
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">?</span>
                </button>
                <div className="my-1 border-t border-[var(--studio-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-view-instructions"
                  onClick={() => runMenuAction(() => window.__showTrgvcPromo?.('instructions'))}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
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
              </div>
            )}
          </div>

          {/* EXPORT */}
          <div className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'export'}
              data-testid="menu-export-btn"
              onClick={() => setOpenMenu((m) => (m === 'export' ? null : 'export'))}
              onMouseEnter={() => {
                if (openMenu) setOpenMenu('export');
              }}
              className={menuButtonClass('export')}
            >
              <span>Export</span>
            </button>

            {openMenu === 'export' && (
              <div role="menu" data-testid="menu-export-dropdown" className={dropdownPanelClass}>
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
                    <span>Export Audio Master Only...</span>
                  </span>
                </button>
                <div className="my-1 border-t border-[var(--studio-border)]" />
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
              </div>
            )}
          </div>
        </div>

        {/* Compact Undo / Redo */}
        {onUndo && onRedo && activeSection === 'audio' && (
          <div className="hidden xl:inline-flex items-center rounded-[4px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] overflow-hidden shrink-0">
            <button
              type="button"
              data-testid="header-undo-btn"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo last studio change"
              title="Undo (Ctrl+Z)"
              className="p-1 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="h-3.5 w-px bg-[var(--studio-border)]" aria-hidden="true" />
            <button
              type="button"
              data-testid="header-redo-btn"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Redo last undone change"
              title="Redo (Ctrl+Y)"
              className="p-1 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Quiet feedback message */}
        {projectSyncFeedback && (
          <span
            className={`hidden 2xl:inline text-[11px] font-medium truncate max-w-[180px] ${
              projectSyncFeedback.kind === 'ok' ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {projectSyncFeedback.message}
          </span>
        )}
        {!projectSyncFeedback && activeProjectName && (
          <span
            data-testid="active-project-label"
            className="hidden 2xl:inline text-[11px] text-[var(--studio-ink-muted)] truncate max-w-[150px]"
          >
            {activeProjectName}
          </span>
        )}
      </div>

      {/* Zone 2: Separated 4-Pillar Workstation Switcher (AUDIO | VIDEO | PICTURE | AI) */}
      <div className="flex items-center justify-center gap-2 min-w-0">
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

        {/* Mobile sub-pane switcher when inside Audio Studio */}
        {activeSection === 'audio' && (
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

      {/* Zone 3: Focused Workstation Utilities + Primary Master Export */}
      <div className="flex items-center gap-1.5 shrink-0">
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

        {onOpenCommandPalette && (
          <button
            type="button"
            data-testid="open-command-palette-btn"
            onClick={onOpenCommandPalette}
            aria-label="Open Studio Command Palette"
            title="Search Tools, Presets & Workspaces (Ctrl+K)"
            className="hidden lg:inline-flex items-center justify-between gap-3 w-44 xl:w-52 px-2.5 py-1 text-[11px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] bg-[var(--studio-bg)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] rounded-[4px] transition-colors whitespace-nowrap shrink-0"
          >
            <span className="inline-flex items-center gap-1.5 truncate">
              <Search className="w-3 h-3 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
              <span className="truncate">Search tools...</span>
            </span>
            <kbd className="font-mono text-[9.5px] text-[var(--studio-ink-muted)] shrink-0">Ctrl+K</kbd>
          </button>
        )}

        {onOpenAlbumBatch && (
          <button
            type="button"
            data-testid="open-album-batch-btn"
            onClick={onOpenAlbumBatch}
            title="Album & Multi-File Batch Studio (Multi-Import, Mastering, Metadata & ZIP Export)"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-[4px] transition-colors whitespace-nowrap shrink-0"
          >
            <Disc3 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <span className="hidden xl:inline">Batch</span>
          </button>
        )}

        {onOpenApiKeySettings && (
          <button
            type="button"
            data-testid="open-api-key-btn"
            onClick={onOpenApiKeySettings}
            aria-label="Configure Gemini API Key"
            title="Configure Gemini API Key (Live — No Restart Needed)"
            className="inline-flex items-center justify-center p-1.5 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-[4px] transition-colors shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          </button>
        )}

        {onToggleStudioTheme && (
          <button
            type="button"
            data-testid="header-theme-toggle-btn"
            onClick={onToggleStudioTheme}
            aria-label={studioTheme === 'dark' ? 'Switch to Light Studio Theme' : 'Switch to Dark Studio Theme'}
            title={studioTheme === 'dark' ? 'Switch to Light Workstation Theme' : 'Switch to Dark Workstation Theme'}
            className="inline-flex items-center justify-center p-1.5 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-[4px] transition-colors shrink-0"
          >
            {studioTheme === 'dark' ? (
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        )}

        {onOpenUpdateCenter && updateAvailable && (
          <button
            type="button"
            data-testid="header-update-btn"
            onClick={onOpenUpdateCenter}
            title={`TRGVC Studio v${latestUpdateVersion || 'new'} available on GitHub — click to update now`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:text-white bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/45 rounded-[4px] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
            <span>Update{latestUpdateVersion ? ` v${latestUpdateVersion}` : ''}</span>
          </button>
        )}

        <PWAInstallButton />

        {/* Cloud Auth / Google Sign-In */}
        <div ref={accountMenuRef} className="relative shrink-0">
          {user ? (
            <>
              <button
                type="button"
                data-testid="header-account-btn"
                onClick={() => setOpenMenu((m) => (m === 'account' ? null : 'account'))}
                className="inline-flex items-center gap-1.5 px-2 py-1 text-[11.5px] font-medium text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-[4px] transition-colors whitespace-nowrap shrink-0"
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
                <span className="hidden 2xl:inline max-w-[84px] truncate">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
              </button>
              {openMenu === 'account' && (
                <div
                  role="menu"
                  data-testid="header-account-dropdown"
                  className="absolute right-0 top-full mt-1 w-60 rounded-[5px] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl py-1 z-50"
                >
                  <div className="px-3 py-2 border-b border-[var(--studio-border)]">
                    <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                      {user.displayName || 'Studio Creator'}
                    </div>
                    <div className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                      {user.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenProjectManager)}
                    className={menuItemClass}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Cloud className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span>Cloud Projects ({cloudProjects.length})</span>
                    </span>
                  </button>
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
              onClick={() => void signInWithGoogle()}
              title={authError || 'Sign in with Google to sync projects and AI history'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[4px] transition-colors whitespace-nowrap shrink-0 disabled:opacity-55 ${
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
          className="inline-flex items-center gap-1.5 px-3 py-1 text-[11.5px] font-semibold text-[var(--studio-accent-ink)] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none rounded-[4px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)]"
        >
          <Film className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}

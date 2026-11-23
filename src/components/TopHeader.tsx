import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bookmark,
  Check,
  ChevronDown,
  Command,
  FileJson,
  FilePlus2,
  Film,
  FolderOpen,
  Headphones,
  ImagePlus,
  Keyboard,
  MonitorDown,
  Music2,
  PanelLeft,
  PanelRight,
  Redo2,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Sun,
  Type,
  Undo2,
  Video,
} from 'lucide-react';
import type { ExportStreamMode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export type MobilePaneId = 'stage' | 'customize' | 'lyrics';
type MenuId = 'file' | 'edit' | 'view' | 'export';

interface TopHeaderProps {
  activeMobilePane: MobilePaneId;
  onSelectMobilePane: (pane: MobilePaneId) => void;
  onJumpToSection: (sectionId: string, mobilePane: MobilePaneId) => void;
  onOpenExport: (initialMode?: ExportStreamMode) => void;
  onOpenProjectManager: () => void;
  onOpenWindowsInstaller: () => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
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
}

export function TopHeader({
  activeMobilePane,
  onSelectMobilePane,
  onJumpToSection,
  onOpenExport,
  onOpenProjectManager,
  onOpenWindowsInstaller,
  onExportProjectJson,
  onImportProjectJson,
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
}: TopHeaderProps) {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const menuBarRef = useRef<HTMLDivElement | null>(null);
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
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
    `inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#00d8ff] ${
      openMenu === id
        ? 'bg-[#181e2c] text-[#f5f5f8]'
        : 'text-[#b6bccb] hover:text-[#f5f5f8] hover:bg-white/[0.05]'
    }`;

  const menuItemClass =
    'w-full flex items-center justify-between gap-3 px-3 py-1.5 text-xs text-[#d6dce8] hover:text-[#f5f5f8] hover:bg-[#1a2234] transition-colors text-left';

  return (
    <header className="relative z-40 h-14 border-b border-[rgba(234,241,255,0.1)] bg-[#06080d]/95 backdrop-blur-xl px-3 md:px-4 flex items-center justify-between gap-2 md:gap-3 shrink-0">
      {/* Zone 1: Brand + Professional Desktop Studio Menu Bar */}
      <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
        <a
          href="#top"
          aria-label="VEXORA by TRGVC — Audio Visualizer & Lyric Video Studio"
          data-testid="brand-lockup"
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] rounded-md"
        >
          <img
            src="/assets/aistudio/logoback_18eb1053.png"
            alt="TRGVC Logo"
            width={34}
            height={34}
            className="h-8 w-8 rounded-md object-cover border border-[rgba(234,241,255,0.22)] shadow-[0_0_14px_rgba(0,216,255,0.16)] group-hover:border-[#00d8ff]/60 transition-colors shrink-0"
          />
          <span className="flex flex-col leading-none">
            <span className="font-display text-sm font-extrabold tracking-[0.2em] uppercase text-[#f5f5f8]">
              VEXORA
            </span>
            <span className="mt-0.5 text-[9px] font-mono font-medium tracking-[0.22em] uppercase text-[#82e5ff]/80">
              by TRGVC
            </span>
          </span>
        </a>

        <span
          className="hidden md:block h-5 w-px bg-[rgba(234,241,255,0.14)] shrink-0"
          aria-hidden="true"
        />

        {/* Desktop Menu Bar: File / Edit / View / Export */}
        <div
          ref={menuBarRef}
          role="menubar"
          aria-label="Studio menu bar"
          className="hidden md:flex items-center gap-0.5 shrink-0"
        >
          {/* FILE MENU */}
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
              <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
            </button>

            {openMenu === 'file' && (
              <div
                role="menu"
                data-testid="menu-file-dropdown"
                className="absolute left-0 top-full mt-1.5 w-60 rounded-lg bg-[#0d111a] border border-[rgba(234,241,255,0.15)] shadow-2xl py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-file-projects"
                  onClick={() => runMenuAction(onOpenProjectManager)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Save className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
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
                    <FileJson className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                    <span>Save Project File (.json)</span>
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
                    <FolderOpen className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                    <span>Load Project File (.json)</span>
                  </span>
                </button>
                <div className="my-1 border-t border-[rgba(234,241,255,0.09)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onTriggerUploadAudio)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Music2 className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Import Audio Track...</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onTriggerUploadBackground)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <ImagePlus className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Import Background Image...</span>
                  </span>
                </button>
                <div className="my-1 border-t border-[rgba(234,241,255,0.09)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onNewProjectReset)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <FilePlus2 className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>New / Reset Studio</span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* EDIT MENU */}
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
              <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
            </button>

            {openMenu === 'edit' && (
              <div
                role="menu"
                data-testid="menu-edit-dropdown"
                className="absolute left-0 top-full mt-1.5 w-60 rounded-lg bg-[#0d111a] border border-[rgba(234,241,255,0.15)] shadow-2xl py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-edit-audio-editor"
                  onClick={() =>
                    runMenuAction(() => onJumpToSection('section-audio-editor', 'customize'))
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                    <span>Pro Audio Editor</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => onJumpToSection('section-audio', 'customize'))
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Music2 className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Audio Track &amp; Trim</span>
                  </span>
                </button>
                <div className="my-1 border-t border-[rgba(234,241,255,0.09)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => onJumpToSection('section-templates', 'customize'))
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Visualizer Style &amp; Colors</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-edit-lighting-motion"
                  onClick={() =>
                    runMenuAction(() => onJumpToSection('section-lighting-motion', 'customize'))
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Sun className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                    <span>Glow &amp; Motion Blur</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="menu-edit-cinema-fx"
                  onClick={() =>
                    runMenuAction(() => onJumpToSection('section-cinema-fx', 'customize'))
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Film className="w-3.5 h-3.5 text-[#e273ee]" aria-hidden="true" />
                    <span>Cinema &amp; Atmosphere</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => onJumpToSection('section-beat', 'customize'))
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Beat &amp; Tempo Sync</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => onJumpToSection('section-lyrics', 'lyrics'))
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Type className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Lyrics Editor</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    runMenuAction(() => onJumpToSection('section-presets', 'customize'))
                  }
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Bookmark className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Preset Gallery</span>
                  </span>
                </button>
                <div className="my-1 border-t border-[rgba(234,241,255,0.09)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onNewProjectReset)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <RotateCcw className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Reset All Controls</span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* VIEW MENU */}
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
              <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
            </button>

            {openMenu === 'view' && (
              <div
                role="menu"
                data-testid="menu-view-dropdown"
                className="absolute left-0 top-full mt-1.5 w-56 rounded-lg bg-[#0d111a] border border-[rgba(234,241,255,0.15)] shadow-2xl py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onToggleInspector)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <PanelLeft className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Studio Inspector</span>
                  </span>
                  {showInspector && <Check className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onToggleLyricsPanel)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <PanelRight className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Lyrics Panel</span>
                  </span>
                  {showLyricsPanel && <Check className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onToggleBeatGuide)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Beat Guide Overlay</span>
                  </span>
                  {showBeatGuide && <Check className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />}
                </button>
                <div className="my-1 border-t border-[rgba(234,241,255,0.09)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onToggleShortcuts)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <Keyboard className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Keyboard Shortcuts</span>
                  </span>
                  <span className="text-[10px] font-mono text-[#7b8394]">?</span>
                </button>
              </div>
            )}
          </div>

          {/* EXPORT MENU */}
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
              <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
            </button>

            {openMenu === 'export' && (
              <div
                role="menu"
                data-testid="menu-export-dropdown"
                className="absolute left-0 top-full mt-1.5 w-60 rounded-lg bg-[#0d111a] border border-[rgba(234,241,255,0.15)] shadow-2xl py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={!hasAudio}
                  data-testid="menu-export-both"
                  onClick={() => runMenuAction(() => onOpenExport('both'))}
                  className={`${menuItemClass} disabled:opacity-40`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Film className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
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
                    <Video className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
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
                    <Headphones className="w-3.5 h-3.5 text-[#a0a5b4]" aria-hidden="true" />
                    <span>Export Audio Master Only...</span>
                  </span>
                </button>
                <div className="my-1 border-t border-[rgba(234,241,255,0.09)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onOpenWindowsInstaller)}
                  className={menuItemClass}
                >
                  <span className="inline-flex items-center gap-2">
                    <MonitorDown className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                    <span>Windows Desktop App</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Active project or feedback label (clean unboxed text) */}
        {(projectSyncFeedback || activeProjectName) && (
          <div className="hidden xl:flex items-center gap-2 text-[11px] min-w-0">
            <span className="h-3.5 w-px bg-[rgba(234,241,255,0.14)] shrink-0" aria-hidden="true" />
            {projectSyncFeedback ? (
              <span
                className={`truncate font-medium ${
                  projectSyncFeedback.kind === 'ok' ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {projectSyncFeedback.message}
              </span>
            ) : (
              <span
                data-testid="active-project-label"
                className="truncate text-[#8d96aa]"
                title={`Active saved project: ${activeProjectName}`}
              >
                Project: <span className="text-[#d6dce8] font-medium">{activeProjectName}</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Mobile pane selector */}
      <div className="flex md:hidden items-center gap-0.5 bg-[#10131b] border border-[rgba(234,241,255,0.11)] p-0.5 rounded-lg shrink-0">
        {(
          [
            { id: 'stage', label: 'Stage' },
            { id: 'customize', label: 'Studio' },
            { id: 'lyrics', label: 'Lyrics' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelectMobilePane(tab.id)}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeMobilePane === tab.id
                ? 'bg-[#181e2c] text-[#f5f5f8]'
                : 'text-[#a0a5b4] hover:text-[#f5f5f8]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Zone 3: Quick Projects Button + PWA Install + Windows App + Primary Export CTA */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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

        {onUndo && onRedo && (
          <div className="hidden md:inline-flex items-center rounded-[5px] bg-[#10131b] border border-[rgba(234,241,255,0.12)] overflow-hidden shrink-0">
            <button
              type="button"
              data-testid="header-undo-btn"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo last studio change"
              title="Undo (Ctrl+Z)"
              className="p-1.5 text-[#cbd3e3] hover:text-[#f5f5f8] hover:bg-[#181e2c] disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="h-3.5 w-px bg-[rgba(234,241,255,0.1)]" aria-hidden="true" />
            <button
              type="button"
              data-testid="header-redo-btn"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Redo last undone change"
              title="Redo (Ctrl+Y)"
              className="p-1.5 text-[#cbd3e3] hover:text-[#f5f5f8] hover:bg-[#181e2c] disabled:opacity-30 disabled:pointer-events-none transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {onOpenCommandPalette && (
          <button
            type="button"
            data-testid="open-command-palette-btn"
            onClick={onOpenCommandPalette}
            aria-label="Open Studio Command Palette"
            title="Command Palette (Ctrl+K)"
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#cbd3e3] hover:text-[#f5f5f8] bg-[#10131b] hover:bg-[#181e2c] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff]"
          >
            <Command className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
            <kbd className="font-mono text-[10px] text-[#8d96aa]">Ctrl+K</kbd>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenProjectManager}
          data-testid="open-projects-btn"
          title="Save or load studio projects"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#d6dce8] hover:text-[#f5f5f8] bg-[#10131b] hover:bg-[#181e2c] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff]"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
          <span className="hidden sm:inline">Projects</span>
        </button>

        <PWAInstallButton />

        <button
          type="button"
          onClick={onOpenWindowsInstaller}
          data-testid="open-windows-installer-btn"
          aria-label="Download 1-file Windows setup.exe"
          title="Download 1-File Native Windows setup.exe"
          className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#d6dce8] hover:text-[#f5f5f8] bg-[#10131b] hover:bg-[#181e2c] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff]"
        >
          <MonitorDown className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
          <span className="hidden xl:inline">setup.exe</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenExport('both')}
          disabled={!hasAudio}
          data-testid="open-export-btn"
          className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] disabled:opacity-40 disabled:pointer-events-none rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#82e5ff]"
        >
          <Film className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}

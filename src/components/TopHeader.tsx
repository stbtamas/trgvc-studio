import { useRef } from 'react';
import { Check, FileJson, Film, FolderOpen, MonitorDown } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type MobilePaneId = 'stage' | 'customize' | 'lyrics';

interface TopHeaderProps {
  activeMobilePane: MobilePaneId;
  onSelectMobilePane: (pane: MobilePaneId) => void;
  onJumpToSection: (sectionId: string, mobilePane: MobilePaneId) => void;
  onOpenExport: () => void;
  onOpenWindowsInstaller: () => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
  projectSyncFeedback?: { kind: 'ok' | 'error'; message: string } | null;
  hasAudio: boolean;
}

export function TopHeader({
  activeMobilePane,
  onSelectMobilePane,
  onJumpToSection,
  onOpenExport,
  onOpenWindowsInstaller,
  onExportProjectJson,
  onImportProjectJson,
  projectSyncFeedback,
  hasAudio,
}: TopHeaderProps) {
  const importInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="h-14 border-b border-[rgba(234,241,255,0.11)] bg-[#07090e]/92 backdrop-blur-xl px-3 md:px-5 flex items-center justify-between gap-2 md:gap-4 shrink-0">
      {/* Zone 1: Attached TRGVC logo + SIGNAL companion app name */}
      <a
        href="#top"
        aria-label="SIGNAL by TRGVC — Audio Visualizer & Lyric Video Studio"
        className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] rounded-md"
      >
        <img
          src="/assets/aistudio/logoback_18eb1053.png"
          alt="TRGVC Logo"
          width={40}
          height={40}
          className="h-9 w-9 sm:h-10 sm:w-10 rounded-md object-cover border border-[rgba(234,241,255,0.2)] shadow-[0_0_14px_rgba(0,216,255,0.16)] group-hover:border-[#00d8ff]/55 transition-colors shrink-0"
        />
        <span className="hidden sm:block h-5 w-px bg-[rgba(234,241,255,0.16)] shrink-0" aria-hidden="true" />
        <span className="inline-flex items-baseline gap-2">
          <span className="font-display text-sm sm:text-[15px] font-extrabold tracking-[0.2em] uppercase text-[#f5f5f8]">
            SIGNAL
          </span>
          <span className="hidden 2xl:inline text-[10px] font-mono font-medium tracking-[0.16em] uppercase text-[#a0a5b4]">
            Visualizer Studio
          </span>
        </span>
      </a>

      {/* Zone 2: Clean single-line navigation links */}
      <nav
        aria-label="Workspace sections"
        className="hidden md:flex items-center gap-3 lg:gap-4 xl:gap-5 text-xs lg:text-sm font-medium text-[#a0a5b4]"
      >
        <button
          type="button"
          onClick={() => onJumpToSection('section-audio', 'customize')}
          className="hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#00d8ff]/70"
        >
          Audio &amp; Trim
        </button>
        <button
          type="button"
          onClick={() => onJumpToSection('section-templates', 'customize')}
          className="hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#00d8ff]/70"
        >
          Visualizer Style
        </button>
        <button
          type="button"
          onClick={() => onJumpToSection('section-style', 'customize')}
          className="hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#00d8ff]/70"
        >
          Colors &amp; Beat
        </button>
        <button
          type="button"
          onClick={() => onJumpToSection('section-lyrics', 'lyrics')}
          className="hover:text-[#f5f5f8] transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#00d8ff]/70"
        >
          Lyrics Editor
        </button>
      </nav>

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

      {/* Zone 3: Project JSON Save/Load + Windows App + PWA Install + Primary Export CTA */}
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

        <button
          type="button"
          onClick={() => importInputRef.current?.click()}
          data-testid="import-project-json-btn"
          aria-label="Import Project JSON"
          title="Load saved configuration, lyric cues, and custom settings from a .json file"
          className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 sm:py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] bg-[#10131b] hover:bg-[#181e2c] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff]"
        >
          <FolderOpen className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
          <span className="hidden xl:inline">Import JSON</span>
        </button>

        <button
          type="button"
          onClick={onExportProjectJson}
          data-testid="export-project-json-btn"
          aria-label="Export Project JSON"
          title="Save current configuration, lyric cues, and custom settings as a .json file"
          className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 sm:py-2 text-xs font-medium rounded-[5px] border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] ${
            projectSyncFeedback?.kind === 'ok'
              ? 'text-emerald-300 bg-emerald-500/12 border-emerald-500/40'
              : projectSyncFeedback?.kind === 'error'
                ? 'text-red-300 bg-red-500/12 border-red-500/40'
                : 'text-[#f5f5f8] bg-[#10131b] hover:bg-[#181e2c] border-[rgba(234,241,255,0.16)]'
          }`}
        >
          {projectSyncFeedback?.kind === 'ok' ? (
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <FileJson className="w-3.5 h-3.5 text-[#00d8ff] shrink-0" aria-hidden="true" />
          )}
          <span className="hidden lg:inline">
            {projectSyncFeedback ? projectSyncFeedback.message : 'Export Project JSON'}
          </span>
        </button>

        <PWAInstallButton />

        <button
          type="button"
          onClick={onOpenWindowsInstaller}
          data-testid="open-windows-installer-btn"
          aria-label="Windows App Installer & Auto-Updates"
          title="Download 1-Click Windows Installer & Check Auto-Updates"
          className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 sm:py-2 text-xs font-medium text-[#f5f5f8] bg-[#10131b] hover:bg-[#181e2c] border border-[rgba(234,241,255,0.16)] rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff]"
        >
          <MonitorDown className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
          <span className="hidden xl:inline">Windows App</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          disabled={!hasAudio}
          className="inline-flex items-center gap-1.5 md:gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] disabled:opacity-40 disabled:pointer-events-none rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#82e5ff]"
        >
          <Film className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Export Clip</span>
          <span className="sm:hidden">Export</span>
        </button>
      </div>
    </header>
  );
}


import { Clock, Download, FolderOpen, Frame, Loader2, Upload, X } from 'lucide-react';
import type {
  VideoNleActionId,
  VideoTitleOverlaySettings,
  VideoTransformSettings,
} from '../../utils/videoEditorPro200';

export type VideoEditorInspectorTabId =
  | 'edit'
  | 'keying'
  | 'transitions'
  | 'color'
  | 'audio'
  | 'titles'
  | 'tools200'
  | 'export';

export interface VideoEditorHeaderProps {
  studioTrackTitle?: string;
  activeTab: VideoEditorInspectorTabId;
  onSelectTab: (tab: VideoEditorInspectorTabId) => void;
  showMediaBin: boolean;
  onToggleMediaBin: () => void;
  isImporting: boolean;
  onTriggerImport: () => void;
  targetAspect: VideoTransformSettings['targetAspect'];
  onChangeTargetAspect: (aspect: VideoTransformSettings['targetAspect']) => void;
  showSafeGuides: VideoTitleOverlaySettings['showSafeGuides'];
  showTimecodeBurnIn: VideoTitleOverlaySettings['showTimecodeBurnIn'];
  onRunNleAction: (actionId: VideoNleActionId) => void;
  onOpenExportStudio: () => void;
  isDocked: boolean;
  onClose: () => void;
}

const WORKSPACE_TABS: ReadonlyArray<{
  id: string;
  label: string;
  tab: VideoEditorInspectorTabId;
}> = [
  { id: 'editing', label: 'Editing', tab: 'edit' },
  { id: 'keying', label: 'Motion & Key', tab: 'keying' },
  { id: 'transitions', label: 'Transitions', tab: 'transitions' },
  { id: 'color', label: 'Color & Scopes', tab: 'color' },
  { id: 'audio', label: 'Audio Mix', tab: 'audio' },
  { id: 'graphics', label: 'Graphics', tab: 'titles' },
  { id: 'effects', label: 'Effects', tab: 'tools200' },
];

export function VideoEditorHeader({
  studioTrackTitle,
  activeTab,
  onSelectTab,
  showMediaBin,
  onToggleMediaBin,
  isImporting,
  onTriggerImport,
  targetAspect,
  onChangeTargetAspect,
  showSafeGuides,
  showTimecodeBurnIn,
  onRunNleAction,
  onOpenExportStudio,
  isDocked,
  onClose,
}: VideoEditorHeaderProps) {
  return (
    <header className="h-9 px-3 border-b border-[#2f2f2f] bg-[#1d1d1d] flex items-center justify-between gap-2 shrink-0">
      {/* Left: Premiere-style Monogram & Sequence Name */}
      <div className="flex items-center gap-2 min-w-0">
        <span className="inline-flex items-center justify-center w-5 h-5 rounded-[3px] bg-[#1a1830] border border-[#9999ff]/60 text-[#b2b2ff] text-[10px] font-bold tracking-tight shrink-0">
          Pr
        </span>
        <h2
          id="video-editor-modal-title"
          className="text-[12px] font-semibold text-[#e4e4e4] truncate leading-none"
        >
          {studioTrackTitle || 'Sequence 01'}
        </h2>
      </div>

      {/* Center: Premiere Pro CC Workspace Switcher (Editing | Color | Effects | Audio | Export) */}
      <nav
        aria-label="Premiere workspace presets"
        data-testid="premiere-workspace-switcher"
        className="hidden md:flex items-center gap-0.5 h-full"
      >
        {WORKSPACE_TABS.map((ws) => {
          const isActive = activeTab === ws.tab;
          return (
            <button
              key={ws.id}
              type="button"
              onClick={() => onSelectTab(ws.tab)}
              className={`relative h-full px-3 text-[11px] font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'text-[#2d8ceb] font-semibold'
                  : 'text-[#a3a3a3] hover:text-[#e4e4e4]'
              }`}
            >
              {ws.label}
              {isActive && (
                <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#2d8ceb]" />
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenExportStudio}
          className="relative h-full px-3 text-[11px] font-medium text-[#a3a3a3] hover:text-[#2d8ceb] transition-colors whitespace-nowrap"
        >
          Export
        </button>
      </nav>

      {/* Right: Aspect Ratio, Instant Import, Safe Guides & Export Media Studio GPU CTA */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          data-testid="video-editor-bin-toggle"
          aria-pressed={showMediaBin}
          onClick={onToggleMediaBin}
          title="Toggle Project Bin panel"
          className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-[3px] border transition-colors whitespace-nowrap ${
            showMediaBin
              ? 'bg-[#233245] border-[#2d8ceb]/70 text-[#8fc7ff]'
              : 'bg-[#262626] border-[#383838] text-[#a3a3a3] hover:text-[#e4e4e4]'
          }`}
        >
          <FolderOpen className="w-3 h-3" />
          <span className="hidden xl:inline">Project</span>
        </button>

        <button
          type="button"
          data-testid="video-editor-import-btn"
          disabled={isImporting}
          onClick={onTriggerImport}
          title="Instant zero-CPU import (supports 50GB+ & 1TB raw files)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[3px] bg-[#262626] hover:bg-[#323232] border border-[#3e3e3e] text-[#e4e4e4] transition-colors whitespace-nowrap"
        >
          {isImporting ? (
            <Loader2 className="w-3 h-3 animate-spin text-[#2d8ceb]" />
          ) : (
            <Upload className="w-3 h-3 text-[#2d8ceb]" />
          )}
          <span>{isImporting ? 'Indexing...' : 'Import'}</span>
        </button>

        {/* Compact Aspect Ratio Switcher */}
        <div
          role="group"
          aria-label="Sequence aspect ratio"
          className="hidden xl:inline-flex items-center rounded-[3px] bg-[#141414] border border-[#2f2f2f] p-0.5"
        >
          {(['16:9', '9:16', '1:1'] as const).map((aspect) => (
            <button
              key={aspect}
              type="button"
              onClick={() => onChangeTargetAspect(aspect)}
              className={`px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] transition-colors ${
                targetAspect === aspect
                  ? 'bg-[#2d8ceb] text-white font-semibold'
                  : 'text-[#8e8e8e] hover:text-[#e4e4e4]'
              }`}
            >
              {aspect}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={showSafeGuides}
          onClick={() => onRunNleAction('nle-safe-guides')}
          title="Toggle Safe Margins"
          aria-label="Toggle Broadcast Safe Area Guides"
          className={`p-1 rounded-[3px] border transition-colors ${
            showSafeGuides
              ? 'bg-[#233245] border-[#2d8ceb] text-[#8fc7ff]'
              : 'bg-[#262626] border-[#383838] text-[#8e8e8e] hover:text-[#e4e4e4]'
          }`}
        >
          <Frame className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          aria-pressed={showTimecodeBurnIn}
          onClick={() => onRunNleAction('nle-timecode-burn')}
          title="Toggle SMPTE Timecode Overlay"
          aria-label="Toggle SMPTE Timecode Burn-In"
          className={`p-1 rounded-[3px] border transition-colors ${
            showTimecodeBurnIn
              ? 'bg-[#233245] border-[#2d8ceb] text-[#8fc7ff]'
              : 'bg-[#262626] border-[#383838] text-[#8e8e8e] hover:text-[#e4e4e4]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          data-testid="video-editor-open-export-studio-btn"
          onClick={onOpenExportStudio}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-[3px] bg-[#2d8ceb] hover:bg-[#419bf5] text-white transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Media Studio</span>
        </button>

        {!isDocked && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Video Editor Studio"
            data-testid="video-editor-close-btn"
            className="p-1 rounded-[3px] text-[#8e8e8e] hover:text-[#e4e4e4] hover:bg-[#2a2a2a] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </header>
  );
}

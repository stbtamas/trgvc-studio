import { Clapperboard, Clock, Download, FolderOpen, Frame, Loader2, Save, Upload, X } from 'lucide-react';
import { StudioModuleIcon } from '../StudioModuleIcon';
import type {
  VideoNleActionId,
  VideoTitleOverlaySettings,
  VideoTransformSettings,
} from '../../utils/videoEditorPro200';

export type VideoEditorInspectorTabId =
  | 'edit'
  | 'effects'
  | 'color'
  | 'audio'
  | 'titles'
  | 'tools'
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
  onSaveProjectFile?: () => void;
  onOpenProjectFile?: () => void;
  isDocked: boolean;
  onClose: () => void;
}

const WORKSPACE_SECTIONS: ReadonlyArray<{
  id: VideoEditorInspectorTabId;
  label: string;
  testId: string;
}> = [
  { id: 'edit', label: 'Editing', testId: 'video-editor-edit-tab' },
  { id: 'effects', label: 'Effects & VFX', testId: 'video-editor-effects-tab' },
  { id: 'color', label: 'Color Grading', testId: 'video-editor-color-tab' },
  { id: 'audio', label: 'Audio Mix', testId: 'video-editor-audio-tab' },
  { id: 'titles', label: 'Graphics & Titles', testId: 'video-editor-titles-tab' },
  { id: 'tools', label: 'Tools (2.2K)', testId: 'video-editor-tools-tab' },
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
  onSaveProjectFile,
  onOpenProjectFile,
  isDocked,
  onClose,
}: VideoEditorHeaderProps) {
  return (
    <header className="h-10 px-3 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-3 shrink-0">
      {/* Left: Video Sequence Title */}
      <div className="flex items-center gap-2 min-w-0">
        <StudioModuleIcon kind="video" size="sm" />
        <span className="sr-only">
          <Clapperboard className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
        <h2
          id="video-editor-modal-title"
          className="text-xs font-semibold text-[var(--studio-ink)] truncate leading-none"
        >
          {studioTrackTitle || 'Sequence 01'}
        </h2>
      </div>

      {/* Center: Studio Workspace Sub-Tabs */}
      <nav
        aria-label="Video editor menu sections"
        data-testid="video-editor-section-menu"
        className="flex items-center gap-0.5 p-0.5 rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)] overflow-x-auto"
      >
        {WORKSPACE_SECTIONS.map((ws) => {
          const isActive = activeTab === ws.id;
          return (
            <button
              key={ws.id}
              type="button"
              data-testid={ws.testId}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(ws.id)}
              className={`px-2.5 py-1 rounded-[2px] text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[var(--studio-accent)] text-white font-semibold'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/60'
              }`}
            >
              {ws.label}
            </button>
          );
        })}
      </nav>

      {/* Right: Project Bin, Import, Aspect Ratio, Guides & Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          data-testid="video-editor-bin-toggle"
          aria-pressed={showMediaBin}
          onClick={onToggleMediaBin}
          title="Toggle Project Bin panel"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[4px] border transition-colors whitespace-nowrap ${
            showMediaBin
              ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)]/60 text-[var(--studio-accent-strong)]'
              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden xl:inline">Bin</span>
        </button>

        {onOpenProjectFile && (
          <button
            type="button"
            data-testid="video-editor-open-project-btn"
            onClick={onOpenProjectFile}
            title="Open a saved .trgvc video project file"
            className="hidden sm:inline-flex items-center gap-1 h-7 px-2 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink-secondary)] hover:text-white transition-colors whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 text-sky-300" />
            <span>Open .trgvc</span>
          </button>
        )}

        {onSaveProjectFile && (
          <button
            type="button"
            data-testid="video-editor-save-project-btn"
            onClick={onSaveProjectFile}
            title="Save timeline, cuts, transitions, color grade, and keyframes as .trgvc project"
            className="hidden sm:inline-flex items-center gap-1 h-7 px-2 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink-secondary)] hover:text-white transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-emerald-300" />
            <span>Save .trgvc</span>
          </button>
        )}

        <button
          type="button"
          data-testid="video-editor-import-btn"
          disabled={isImporting}
          onClick={onTriggerImport}
          title="Import video, photo, or audio files"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
        >
          {isImporting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--studio-accent-strong)]" aria-hidden="true" />
          ) : (
            <Upload className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          )}
          <span>{isImporting ? 'Indexing...' : 'Import'}</span>
        </button>

        {/* Compact Aspect Ratio Switcher */}
        <div
          role="group"
          aria-label="Sequence aspect ratio"
          className="hidden xl:inline-flex items-center rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5"
        >
          {(['16:9', '9:16', '1:1'] as const).map((aspect) => (
            <button
              key={aspect}
              type="button"
              onClick={() => onChangeTargetAspect(aspect)}
              className={`px-1.5 py-0.5 text-[10px] font-mono rounded-[3px] transition-colors ${
                targetAspect === aspect
                  ? 'bg-[var(--studio-accent)] text-white font-semibold'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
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
          title="Toggle Broadcast Safe Area Guides"
          aria-label="Toggle Broadcast Safe Area Guides"
          className={`p-1.5 rounded-[4px] border transition-colors ${
            showSafeGuides
              ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          <Frame className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-pressed={showTimecodeBurnIn}
          onClick={() => onRunNleAction('nle-timecode-burn')}
          title="Toggle SMPTE Timecode Overlay"
          aria-label="Toggle SMPTE Timecode Burn-In"
          className={`p-1.5 rounded-[4px] border transition-colors ${
            showTimecodeBurnIn
              ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="video-editor-open-export-studio-btn"
          onClick={onOpenExportStudio}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export Video</span>
        </button>

        {!isDocked && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Video Editor Studio"
            data-testid="video-editor-close-btn"
            className="p-1 rounded-[4px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </header>
  );
}

import { useState } from 'react';
import {
  Clapperboard,
  Clock,
  Download,
  FolderOpen,
  Frame,
  Keyboard,
  LayoutGrid,
  Loader2,
  Save,
  Settings2,
  Upload,
  X,
} from 'lucide-react';
import { StudioModuleIcon } from '../StudioModuleIcon';
import type {
  VideoNleActionId,
  VideoTitleOverlaySettings,
  VideoTransformSettings,
} from '../../utils/videoEditorPro200';
import {
  NLE_WORKSPACE_PRESETS,
  type MonitorGuideMode,
  type NleWorkspacePresetId,
  type TimecodeDisplayFormat,
} from '../../utils/videoNleProSuite';
import { VIDEO_NLE_SHORTCUT_GROUPS } from '../../utils/videoNleStudioPlus';

export type VideoEditorInspectorTabId =
  | 'edit'
  | 'effects'
  | 'color'
  | 'audio'
  | 'titles'
  | 'captions'
  | 'tools'
  | 'export';

export interface VideoEditorHeaderProps {
  studioTrackTitle?: string;
  activeTab: VideoEditorInspectorTabId;
  onSelectTab: (tab: VideoEditorInspectorTabId) => void;
  activeWorkspacePreset?: NleWorkspacePresetId;
  onApplyWorkspacePreset?: (presetId: NleWorkspacePresetId) => void;
  sequenceFps?: 24 | 25 | 30 | 50 | 60;
  onChangeSequenceFps?: (fps: 24 | 25 | 30 | 50 | 60) => void;
  timecodeDisplay?: TimecodeDisplayFormat;
  onChangeTimecodeDisplay?: (mode: TimecodeDisplayFormat) => void;
  monitorGuideMode?: MonitorGuideMode;
  onChangeMonitorGuideMode?: (mode: MonitorGuideMode) => void;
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
  { id: 'effects', label: 'Effects', testId: 'video-editor-effects-tab' },
  { id: 'color', label: 'Color', testId: 'video-editor-color-tab' },
  { id: 'audio', label: 'Audio', testId: 'video-editor-audio-tab' },
  { id: 'titles', label: 'Graphics', testId: 'video-editor-titles-tab' },
  { id: 'captions', label: 'Captions', testId: 'video-editor-captions-tab' },
  { id: 'tools', label: 'Tools', testId: 'video-editor-tools-tab' },
];

export function VideoEditorHeader({
  studioTrackTitle,
  activeTab,
  onSelectTab,
  activeWorkspacePreset = 'editing',
  onApplyWorkspacePreset,
  sequenceFps = 30,
  onChangeSequenceFps,
  timecodeDisplay = 'smpte',
  onChangeTimecodeDisplay,
  monitorGuideMode = 'off',
  onChangeMonitorGuideMode,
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
  const [showSeqPopover, setShowSeqPopover] = useState(false);
  const [showShortcutsPopover, setShowShortcutsPopover] = useState(false);

  return (
    <header className="relative h-11 px-3.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2.5 shrink-0">
      {/* Left: Video Sequence Title + Sequence Settings Trigger */}
      <div className="flex items-center gap-2 min-w-0">
        {!isDocked && <StudioModuleIcon kind="video" size="sm" />}
        <span className="sr-only">
          <Clapperboard className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
        <h2
          id="video-editor-modal-title"
          className="text-[12px] font-semibold text-[var(--studio-ink)] truncate leading-none max-w-[140px]"
        >
          {studioTrackTitle || 'Sequence 01'}
        </h2>
        <button
          type="button"
          data-testid="video-sequence-settings-btn"
          aria-expanded={showSeqPopover}
          onClick={() => setShowSeqPopover((v) => !v)}
          title="Sequence Settings & Workspace Layout Presets"
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] font-mono tabular-nums whitespace-nowrap transition-colors ${
            showSeqPopover
              ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
              : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          <Settings2 className="w-3 h-3" aria-hidden="true" />
          <span>{sequenceFps}fps</span>
        </button>
      </div>

      {/* Center: Studio Workspace Sub-Tabs */}
      <nav
        aria-label="Video editor menu sections"
        data-testid="video-editor-section-menu"
        className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] overflow-x-auto"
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
              className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold shadow-sm'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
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
          className={`inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded-md border whitespace-nowrap ${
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
            className="hidden 2xl:inline-flex items-center gap-1 h-7 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink-secondary)] hover:text-white whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 text-sky-300" />
            <span>Open</span>
          </button>
        )}

        {onSaveProjectFile && (
          <button
            type="button"
            data-testid="video-editor-save-project-btn"
            onClick={onSaveProjectFile}
            title="Save timeline, cuts, transitions, color grade, and keyframes as .trgvc project"
            className="hidden xl:inline-flex items-center gap-1 h-7 px-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink-secondary)] hover:text-white whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-emerald-300" />
            <span>Save</span>
          </button>
        )}

        <button
          type="button"
          data-testid="video-editor-import-btn"
          disabled={isImporting}
          onClick={onTriggerImport}
          title="Import video, photo, or audio files"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] whitespace-nowrap"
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
          className="hidden xl:inline-flex items-center rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5"
        >
          {(['16:9', '9:16', '1:1'] as const).map((aspect) => (
            <button
              key={aspect}
              type="button"
              onClick={() => onChangeTargetAspect(aspect)}
              className={`px-1.5 py-0.5 text-[10px] font-mono rounded-md ${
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
          aria-pressed={showSafeGuides || monitorGuideMode !== 'off'}
          onClick={() => onRunNleAction('nle-safe-guides')}
          title="Toggle Broadcast Safe Area Guides"
          aria-label="Toggle Broadcast Safe Area Guides"
          className={`p-1.5 rounded-md border ${
            showSafeGuides || monitorGuideMode !== 'off'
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
          className={`p-1.5 rounded-md border ${
            showTimecodeBurnIn
              ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="video-editor-shortcuts-btn"
          aria-expanded={showShortcutsPopover}
          onClick={() => {
            setShowShortcutsPopover((v) => !v);
            setShowSeqPopover(false);
          }}
          title="Video Editor Keyboard Shortcuts & Quick Guide"
          aria-label="Video Editor Keyboard Shortcuts"
          className={`p-1.5 rounded-md border ${
            showShortcutsPopover
              ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="video-editor-open-export-studio-btn"
          onClick={onOpenExportStudio}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] font-semibold rounded-md transition-colors whitespace-nowrap ${
            isDocked
              ? 'bg-[var(--studio-accent)]/15 hover:bg-[var(--studio-accent)]/25 border border-[var(--studio-accent)]/45 text-[var(--studio-accent-strong)]'
              : 'bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white'
          }`}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Render Video</span>
        </button>

        {!isDocked && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Video Editor Studio"
            data-testid="video-editor-close-btn"
            className="p-1 rounded-md text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Sequence Settings & Workspace Layouts Popover */}
      {showSeqPopover && (
        <div
          data-testid="video-sequence-settings-popover"
          className="absolute top-12 left-3 z-50 w-80 p-3.5 rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[var(--studio-border)]">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-display font-semibold text-[var(--studio-ink)]">
              <LayoutGrid className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Sequence Settings &amp; Workspaces</span>
            </span>
            <button
              type="button"
              onClick={() => setShowSeqPopover(false)}
              aria-label="Close Sequence Settings"
              className="p-1 rounded-md text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {onApplyWorkspacePreset && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                Workspace Layout Preset
              </span>
              <div className="grid grid-cols-3 gap-1">
                {NLE_WORKSPACE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`workspace-preset-${preset.id}`}
                    aria-pressed={activeWorkspacePreset === preset.id}
                    onClick={() => {
                      onApplyWorkspacePreset(preset.id);
                      setShowSeqPopover(false);
                    }}
                    className={`py-1.5 px-2 rounded-md text-[10.5px] font-medium border transition-colors ${
                      activeWorkspacePreset === preset.id
                        ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                        : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {onChangeSequenceFps && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                Sequence Timebase (FPS)
              </span>
              <div className="grid grid-cols-5 gap-1">
                {([24, 25, 30, 50, 60] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={sequenceFps === f}
                    onClick={() => onChangeSequenceFps(f)}
                    className={`py-1.5 rounded-md text-[10.5px] font-mono tabular-nums border transition-colors ${
                      sequenceFps === f
                        ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                        : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}

          {onChangeTimecodeDisplay && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                Timecode Display Format
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'smpte', label: 'SMPTE' },
                    { id: 'frames', label: 'Frames' },
                    { id: 'seconds', label: 'Seconds' },
                  ] as const
                ).map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    aria-pressed={timecodeDisplay === tc.id}
                    onClick={() => onChangeTimecodeDisplay(tc.id)}
                    className={`py-1.5 rounded-md text-[10.5px] font-medium border transition-colors ${
                      timecodeDisplay === tc.id
                        ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                        : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
                    }`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {onChangeMonitorGuideMode && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
                Program Monitor Framing Guide
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'off', label: 'Off' },
                    { id: 'safe-area', label: 'Safe' },
                    { id: 'rule-of-thirds', label: 'Thirds' },
                    { id: 'crosshair', label: 'Center' },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    data-testid={`monitor-guide-${g.id}`}
                    aria-pressed={monitorGuideMode === g.id}
                    onClick={() => onChangeMonitorGuideMode(g.id)}
                    className={`py-1.5 rounded-md text-[10.5px] font-medium border transition-colors ${
                      monitorGuideMode === g.id
                        ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                        : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Clean Video Editor Shortcuts & Quick Guide Popover */}
      {showShortcutsPopover && (
        <div
          data-testid="video-editor-shortcuts-popover"
          className="absolute top-12 right-3 z-50 w-[520px] max-w-[92vw] p-4 rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--studio-border)] pb-2.5">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-display font-semibold text-[var(--studio-ink)]">
              <Keyboard className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Video Editor Shortcuts &amp; Quick Guide</span>
            </span>
            <button
              type="button"
              onClick={() => setShowShortcutsPopover(false)}
              aria-label="Close Video Editor Shortcuts"
              className="p-1 rounded-md text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {VIDEO_NLE_SHORTCUT_GROUPS.map((grp) => (
              <div key={grp.group} className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--studio-accent-strong)]">
                  {grp.group}
                </div>
                <div className="space-y-1">
                  {grp.items.map((item) => (
                    <div
                      key={item.keys}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="text-[var(--studio-ink-secondary)] truncate">{item.action}</span>
                      <kbd className="px-1.5 py-0.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] font-mono text-[9.5px] text-[var(--studio-ink)] whitespace-nowrap shrink-0">
                        {item.keys}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}


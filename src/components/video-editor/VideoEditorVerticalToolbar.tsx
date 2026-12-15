import {
  ArrowRightToLine,
  CheckSquare,
  Flag,
  Gauge,
  Hand,
  Magnet,
  MousePointer2,
  MoveHorizontal,
  PanelLeftClose,
  Plus,
  Scissors,
  Trash2,
  Type,
} from 'lucide-react';
import type { TimelineToolMode } from '../../utils/videoTimelinePro';
import type { ExtendedNleToolId } from '../../utils/videoNleProSuite';

export interface VideoEditorVerticalToolbarProps {
  toolMode: TimelineToolMode;
  activeNleTool?: ExtendedNleToolId;
  multiSelectMode: boolean;
  snapEnabled: boolean;
  canDeleteSelection: boolean;
  onSelectPointerTool: () => void;
  onSelectNleTool?: (tool: ExtendedNleToolId) => void;
  onToggleMultiSelectMode: () => void;
  onSelectRazorTool: () => void;
  onToggleSnap: () => void;
  onAddMarker: () => void;
  onAddDemoClip: () => void;
  onDeleteSelection: () => void;
}

export function VideoEditorVerticalToolbar({
  toolMode,
  activeNleTool,
  multiSelectMode,
  snapEnabled,
  canDeleteSelection,
  onSelectPointerTool,
  onSelectNleTool,
  onToggleMultiSelectMode,
  onSelectRazorTool,
  onToggleSnap,
  onAddMarker,
  onAddDemoClip,
  onDeleteSelection,
}: VideoEditorVerticalToolbarProps) {
  const resolvedTool: ExtendedNleToolId =
    activeNleTool ?? (toolMode === 'razor' ? 'razor' : toolMode === 'ripple' ? 'ripple' : 'select');

  const selectTool = (tool: ExtendedNleToolId) => {
    if (onSelectNleTool) {
      onSelectNleTool(tool);
      return;
    }
    if (tool === 'razor') onSelectRazorTool();
    else onSelectPointerTool();
  };

  const toolItems: ReadonlyArray<{
    id: ExtendedNleToolId;
    title: string;
    label: string;
    icon: typeof MousePointer2;
  }> = [
    { id: 'select', title: 'Selection Tool (V)', label: 'Selection Tool (V)', icon: MousePointer2 },
    { id: 'track-forward', title: 'Track Select Forward Tool (A)', label: 'Track Select Forward Tool (A)', icon: ArrowRightToLine },
    { id: 'ripple', title: 'Ripple Edit Tool (B)', label: 'Ripple Edit Tool (B)', icon: PanelLeftClose },
    { id: 'rate-stretch', title: 'Rate Stretch Tool (R)', label: 'Rate Stretch Tool (R)', icon: Gauge },
    { id: 'razor', title: 'Razor Tool (C)', label: 'Razor Tool (C)', icon: Scissors },
    { id: 'slip', title: 'Slip Tool (Y)', label: 'Slip Tool (Y)', icon: MoveHorizontal },
    { id: 'hand', title: 'Hand Pan Tool (H)', label: 'Hand Tool (H)', icon: Hand },
    { id: 'type', title: 'Type & Title Tool (T)', label: 'Type Tool (T)', icon: Type },
  ];

  return (
    <div
      role="toolbar"
      aria-label="Vertical editing tools"
      data-testid="premiere-vertical-toolbar"
      className="w-10 shrink-0 bg-[var(--studio-panel-header)] border-r border-[var(--studio-border)] py-2 flex flex-col items-center gap-1 select-none overflow-y-auto studio-scroll"
    >
      {toolItems.map((item) => {
        const Icon = item.icon;
        const isActive = !multiSelectMode && resolvedTool === item.id;
        return (
          <button
            key={item.id}
            type="button"
            data-testid={`nle-tool-${item.id}`}
            aria-label={item.label}
            aria-pressed={isActive}
            onClick={() => selectTool(item.id)}
            title={item.title}
            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
              isActive
                ? 'bg-[var(--studio-accent)] text-white shadow-sm'
                : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        );
      })}

      <span className="w-5 h-px bg-[var(--studio-border-strong)] my-0.5 shrink-0" />

      <button
        type="button"
        data-testid="premiere-vertical-multiselect-btn"
        aria-pressed={multiSelectMode}
        onClick={onToggleMultiSelectMode}
        title="Multi-Select Marquee Mode (Shift+Drag)"
        aria-label="Multi-Select Mode"
        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
          multiSelectMode
            ? 'bg-[var(--studio-accent)] text-white shadow-sm'
            : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
        }`}
      >
        <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-pressed={snapEnabled}
        onClick={onToggleSnap}
        title="Snap in Timeline (S)"
        aria-label="Snap in Timeline"
        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-colors ${
          snapEnabled
            ? 'bg-[var(--studio-accent)]/15 text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/50'
            : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
        }`}
      >
        <Magnet className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onAddMarker}
        title="Add Sequence Marker (M)"
        aria-label="Add Sequence Marker"
        className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--studio-ink-muted)] hover:text-amber-300 hover:bg-[var(--studio-hover)] shrink-0 transition-colors"
      >
        <Flag className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onAddDemoClip}
        title="Append Clip to V1"
        aria-label="Append Clip to V1"
        className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] shrink-0 transition-colors"
      >
        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-testid="premiere-vertical-trash-btn"
        disabled={!canDeleteSelection}
        onClick={onDeleteSelection}
        title="Delete Selected Timeline Items (Delete / Backspace)"
        aria-label="Delete Selected Timeline Items"
        className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--studio-ink-muted)] hover:text-red-300 hover:bg-red-500/15 disabled:opacity-30 mt-auto shrink-0 transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}


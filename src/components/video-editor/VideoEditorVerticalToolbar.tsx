import {
  CheckSquare,
  Flag,
  Magnet,
  MousePointer2,
  Plus,
  Scissors,
  Trash2,
} from 'lucide-react';
import type { TimelineToolMode } from '../../utils/videoTimelinePro';

export interface VideoEditorVerticalToolbarProps {
  toolMode: TimelineToolMode;
  multiSelectMode: boolean;
  snapEnabled: boolean;
  canDeleteSelection: boolean;
  onSelectPointerTool: () => void;
  onToggleMultiSelectMode: () => void;
  onSelectRazorTool: () => void;
  onToggleSnap: () => void;
  onAddMarker: () => void;
  onAddDemoClip: () => void;
  onDeleteSelection: () => void;
}

export function VideoEditorVerticalToolbar({
  toolMode,
  multiSelectMode,
  snapEnabled,
  canDeleteSelection,
  onSelectPointerTool,
  onToggleMultiSelectMode,
  onSelectRazorTool,
  onToggleSnap,
  onAddMarker,
  onAddDemoClip,
  onDeleteSelection,
}: VideoEditorVerticalToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Premiere vertical editing tools"
      data-testid="premiere-vertical-toolbar"
      className="w-9 shrink-0 bg-[#232323] border-r border-[#2f2f2f] py-1.5 flex flex-col items-center gap-1 select-none"
    >
      <button
        type="button"
        aria-pressed={toolMode === 'select' && !multiSelectMode}
        onClick={onSelectPointerTool}
        title="Selection Tool (V)"
        className={`w-7 h-7 rounded-[3px] flex items-center justify-center transition-colors ${
          toolMode === 'select' && !multiSelectMode
            ? 'bg-[#2d8ceb] text-white'
            : 'text-[#9d9d9d] hover:text-white hover:bg-[#323232]'
        }`}
      >
        <MousePointer2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        data-testid="premiere-vertical-multiselect-btn"
        aria-pressed={multiSelectMode}
        onClick={onToggleMultiSelectMode}
        title="Multi-Select Mode (Click clips or Shift+drag marquee)"
        aria-label="Multi-Select Mode"
        className={`w-7 h-7 rounded-[3px] flex items-center justify-center transition-colors ${
          multiSelectMode
            ? 'bg-[#2d8ceb] text-white'
            : 'text-[#9d9d9d] hover:text-white hover:bg-[#323232]'
        }`}
      >
        <CheckSquare className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        aria-pressed={toolMode === 'razor'}
        onClick={onSelectRazorTool}
        title="Razor Tool (C)"
        className={`w-7 h-7 rounded-[3px] flex items-center justify-center transition-colors ${
          toolMode === 'razor'
            ? 'bg-[#2d8ceb] text-white'
            : 'text-[#9d9d9d] hover:text-white hover:bg-[#323232]'
        }`}
      >
        <Scissors className="w-3.5 h-3.5" />
      </button>
      <span className="w-5 h-px bg-[#333333] my-0.5" />
      <button
        type="button"
        aria-pressed={snapEnabled}
        onClick={onToggleSnap}
        title="Snap in Timeline (S)"
        className={`w-7 h-7 rounded-[3px] flex items-center justify-center transition-colors ${
          snapEnabled
            ? 'bg-[#233245] text-[#2d8ceb] border border-[#2d8ceb]/50'
            : 'text-[#9d9d9d] hover:text-white hover:bg-[#323232]'
        }`}
      >
        <Magnet className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onAddMarker}
        title="Add Marker (M)"
        className="w-7 h-7 rounded-[3px] flex items-center justify-center text-[#9d9d9d] hover:text-amber-300 hover:bg-[#323232] transition-colors"
      >
        <Flag className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onAddDemoClip}
        title="Append Clip to V1"
        className="w-7 h-7 rounded-[3px] flex items-center justify-center text-[#9d9d9d] hover:text-white hover:bg-[#323232] transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        data-testid="premiere-vertical-trash-btn"
        disabled={!canDeleteSelection}
        onClick={onDeleteSelection}
        title="Delete Selected Timeline Items (Delete / Backspace)"
        aria-label="Delete Selected Timeline Items"
        className="w-7 h-7 rounded-[3px] flex items-center justify-center text-[#9d9d9d] hover:text-red-300 hover:bg-red-500/20 disabled:opacity-30 transition-colors mt-auto"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

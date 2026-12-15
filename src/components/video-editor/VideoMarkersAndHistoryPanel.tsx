import { useMemo, useState } from 'react';
import { Copy, Flag, History, Plus, RotateCcw, Search, Trash2, Undo2, Redo2 } from 'lucide-react';
import type { TimelineMarker } from '../../utils/videoTimelinePro';
import {
  exportMarkersToYouTubeChapters,
  formatSequenceTimecodeDisplay,
  MARKER_COLOR_SWATCHES,
} from '../../utils/videoNleProSuite';

export interface VideoMarkersPanelProps {
  markers: TimelineMarker[];
  playheadSec: number;
  fps: number;
  onAddMarker: (label: string, color: string) => void;
  onUpdateMarker: (id: string, patch: Partial<TimelineMarker>) => void;
  onRemoveMarker: (id: string) => void;
  onJumpToTime: (sec: number) => void;
  onNotify: (msg: string) => void;
}

export function VideoMarkersPanel({
  markers,
  playheadSec,
  fps,
  onAddMarker,
  onUpdateMarker,
  onRemoveMarker,
  onJumpToTime,
  onNotify,
}: VideoMarkersPanelProps) {
  const [selectedColor, setSelectedColor] = useState<string>(MARKER_COLOR_SWATCHES[0].hex);
  const [newLabel, setNewLabel] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterColor, setFilterColor] = useState<string>('all');

  const filteredMarkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return markers.filter((m) => {
      if (filterColor !== 'all' && m.color !== filterColor) return false;
      if (q && !m.label.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [markers, searchQuery, filterColor]);

  const handleCopyChapters = () => {
    const chapters = exportMarkersToYouTubeChapters(markers);
    void navigator.clipboard?.writeText(chapters).catch(() => undefined);
    onNotify(`Copied ${Math.max(1, markers.length)} chapter timestamps to clipboard`);
  };

  return (
    <div data-testid="video-markers-panel" className="space-y-2.5">
      {/* Add Marker Composer */}
      <div className="p-2.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            <Flag className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>Markers ({markers.length})</span>
          </span>
          <button
            type="button"
            data-testid="markers-copy-chapters-btn"
            onClick={handleCopyChapters}
            title="Copy YouTube chapter timestamps to clipboard"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] text-[#4da6ff]"
          >
            <Copy className="w-2.5 h-2.5" aria-hidden="true" />
            <span>Copy Chapters</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            aria-label="New marker name"
            data-testid="markers-new-label-input"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder={`Chapter / Note at ${formatSequenceTimecodeDisplay(playheadSec, fps, 'smpte')}`}
            className="flex-1 min-w-0 px-2 py-1 rounded-md bg-[#121214] border border-[#2f2f35] text-[11px] text-white placeholder:text-[#666a73] focus:outline-none focus:border-[var(--studio-accent)]"
          />
          <button
            type="button"
            data-testid="markers-add-btn"
            onClick={() => {
              onAddMarker(newLabel.trim() || `Marker ${markers.length + 1}`, selectedColor);
              setNewLabel('');
            }}
            className="px-2.5 py-1 rounded-md bg-[var(--studio-accent)] hover:bg-[#3b91f5] text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        {/* 8 Broadcast Marker Colors */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" role="group" aria-label="Marker color">
            {MARKER_COLOR_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                aria-label={`Select ${sw.label} marker color`}
                aria-pressed={selectedColor === sw.hex}
                onClick={() => setSelectedColor(sw.hex)}
                className={`w-4 h-4 rounded border ${
                  selectedColor === sw.hex ? 'border-white scale-110' : 'border-black/40 opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            ))}
          </div>
          <select
            aria-label="Filter markers by color"
            value={filterColor}
            onChange={(e) => setFilterColor(e.target.value)}
            className="px-1.5 py-0.5 rounded-md bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[10px] text-[var(--studio-ink-secondary)]"
          >
            <option value="all">All Colors</option>
            {MARKER_COLOR_SWATCHES.map((sw) => (
              <option key={sw.id} value={sw.hex}>
                {sw.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Search Bar */}
      {markers.length > 0 && (
        <div className="relative">
          <Search
            className="w-3 h-3 text-[#7a7a85] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search markers"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter markers..."
            className="w-full pl-6 pr-2 py-1 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] text-[11px] text-white placeholder:text-[#666a73] focus:outline-none focus:border-[var(--studio-accent)]"
          />
        </div>
      )}

      {/* Marker List */}
      {filteredMarkers.length === 0 ? (
        <div className="p-4 rounded-md bg-[var(--studio-bg)] border border-dashed border-[var(--studio-border)] text-center space-y-1">
          <p className="text-[11px] font-medium text-[var(--studio-ink)]">No sequence markers</p>
          <p className="text-[10px] text-[var(--studio-ink-muted)]">
            Press M or click Add to drop color-coded chapter, edit, or beat markers at the playhead.
          </p>
        </div>
      ) : (
        <div className="space-y-1">
          {filteredMarkers.map((mk) => (
            <div
              key={mk.id}
              data-testid={`marker-row-${mk.id}`}
              className="flex items-center gap-2 p-1.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/60"
            >
              <span
                className="w-2.5 h-5 rounded shrink-0"
                style={{ backgroundColor: mk.color }}
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={() => onJumpToTime(mk.timeSec)}
                className="text-[10.5px] font-mono tabular-nums text-[#4da6ff] hover:underline shrink-0"
              >
                {formatSequenceTimecodeDisplay(mk.timeSec, fps, 'smpte')}
              </button>
              <input
                type="text"
                aria-label="Edit marker label"
                value={mk.label}
                onChange={(e) => onUpdateMarker(mk.id, { label: e.target.value })}
                className="flex-1 min-w-0 bg-transparent text-[11px] text-white focus:outline-none focus:bg-[#141418] px-1 rounded"
              />
              <button
                type="button"
                onClick={() => onRemoveMarker(mk.id)}
                aria-label={`Delete marker ${mk.label}`}
                className="p-1 text-[var(--studio-ink-muted)] hover:text-red-400 shrink-0"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export interface VideoHistoryEntryView {
  id: string;
  label: string;
  timestamp: string;
  clipCount: number;
}

export interface VideoHistoryPanelProps {
  pastEntries: VideoHistoryEntryView[];
  futureCount: number;
  currentClipCount: number;
  onUndo: () => void;
  onRedo: () => void;
  onJumpToPastIndex: (index: number) => void;
}

export function VideoHistoryPanel({
  pastEntries,
  futureCount,
  currentClipCount,
  onUndo,
  onRedo,
  onJumpToPastIndex,
}: VideoHistoryPanelProps) {
  return (
    <div data-testid="video-history-panel" className="space-y-2.5">
      <div className="p-2.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
          <History className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
          <span>Edit History ({pastEntries.length})</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={pastEntries.length === 0}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-white disabled:opacity-35"
          >
            <Undo2 className="w-3 h-3" aria-hidden="true" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            disabled={futureCount === 0}
            onClick={onRedo}
            title="Redo (Ctrl+Y)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] text-white disabled:opacity-35"
          >
            <Redo2 className="w-3 h-3" aria-hidden="true" />
            <span>Redo</span>
          </button>
        </div>
      </div>

      <div className="space-y-1">
        {/* Current Active State Row */}
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#172336] border border-[var(--studio-accent)] text-[11px]">
          <span className="font-semibold text-white">Current Sequence State</span>
          <span className="font-mono tabular-nums text-[10px] text-[#74b9ff]">
            {currentClipCount} clip{currentClipCount === 1 ? '' : 's'}
          </span>
        </div>

        {pastEntries.length === 0 ? (
          <div className="p-4 rounded-md bg-[var(--studio-bg)] border border-dashed border-[var(--studio-border)] text-center space-y-1">
            <p className="text-[11px] font-medium text-[var(--studio-ink)]">No edit snapshots yet</p>
            <p className="text-[10px] text-[var(--studio-ink-muted)]">
              Every cut, trim, insert, reorder, and attribute edit is recorded here for 1-click rollback.
            </p>
          </div>
        ) : (
          [...pastEntries].reverse().map((entry, revIdx) => {
            const origIdx = pastEntries.length - 1 - revIdx;
            return (
              <button
                key={entry.id}
                type="button"
                data-testid={`history-entry-${origIdx}`}
                onClick={() => onJumpToPastIndex(origIdx)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[var(--studio-bg)] hover:bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-left"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <RotateCcw className="w-3 h-3 text-[#8a8a95] shrink-0" aria-hidden="true" />
                  <span className="text-[11px] text-[var(--studio-ink)] truncate">
                    {entry.label}
                  </span>
                </div>
                <span className="font-mono tabular-nums text-[9.5px] text-[var(--studio-ink-muted)] shrink-0">
                  {entry.timestamp} · {entry.clipCount}c
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

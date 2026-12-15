import { useRef } from 'react';
import { GripHorizontal, Link2 } from 'lucide-react';
import type { LyricCue } from '../types';
import { computeTrackDragDeltaSec, formatFlowDeltaSec, type FlowGroupBounds } from '../utils/lyricFlowMode';
import { formatTimecode } from '../utils/lyrics';

interface LyricFlowTrackProps {
  cues: LyricCue[];
  previewCues: LyricCue[];
  selectedIds: readonly string[];
  duration: number;
  beatStepSec: number;
  beatOriginSec: number;
  snapToGrid: boolean;
  isDragging: boolean;
  activeDeltaSec: number;
  groupBounds: FlowGroupBounds | null;
  onStartTrackDrag: (
    clientX: number,
    trackWidthPx: number,
    anchorCueId: string
  ) => void;
  onMoveTrackDrag: (deltaSec: number) => void;
  onEndTrackDrag: (commit: boolean) => void;
}

export function LyricFlowTrack({
  cues,
  previewCues,
  selectedIds,
  duration,
  beatStepSec,
  beatOriginSec,
  snapToGrid,
  isDragging,
  activeDeltaSec,
  groupBounds,
  onStartTrackDrag,
  onMoveTrackDrag,
  onEndTrackDrag,
}: LyricFlowTrackProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const safeDuration = Math.max(
    1,
    duration > 0 ? duration : cues.reduce((max, c) => Math.max(max, c.endTime), 10)
  );
  const selectedSet = new Set(selectedIds);
  const displayCues = isDragging ? previewCues : cues;

  // Compute bounding box of displayed selected cues for the linked cluster bridge
  let clusterMin = Number.POSITIVE_INFINITY;
  let clusterMax = Number.NEGATIVE_INFINITY;
  let firstSelectedId: string | null = null;
  for (const cue of displayCues) {
    if (!selectedSet.has(cue.id)) continue;
    if (!firstSelectedId) firstSelectedId = cue.id;
    if (cue.startTime < clusterMin) clusterMin = cue.startTime;
    if (cue.endTime > clusterMax) clusterMax = cue.endTime;
  }
  const hasCluster =
    firstSelectedId !== null &&
    Number.isFinite(clusterMin) &&
    Number.isFinite(clusterMax);

  const clusterLeftPct = hasCluster ? Math.max(0, Math.min(100, (clusterMin / safeDuration) * 100)) : 0;
  const clusterWidthPct = hasCluster
    ? Math.max(2, Math.min(100 - clusterLeftPct, ((clusterMax - clusterMin) / safeDuration) * 100))
    : 0;

  // Render subtle beat ticks when snapToGrid is enabled and density is readable
  const beatTicks: number[] = [];
  if (snapToGrid && beatStepSec > 0 && safeDuration / beatStepSec <= 96) {
    for (let t = beatOriginSec; t <= safeDuration + 0.001; t += beatStepSec) {
      if (t >= 0 && t <= safeDuration) {
        beatTicks.push((t / safeDuration) * 100);
      }
    }
  }

  const handleClusterPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !firstSelectedId || !trackRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = trackRef.current.getBoundingClientRect();
    const startX = e.clientX;
    const widthPx = Math.max(40, rect.width);

    onStartTrackDrag(startX, widthPx, firstSelectedId);

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const rawDelta = computeTrackDragDeltaSec(dx, widthPx, safeDuration);
      onMoveTrackDrag(rawDelta);
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        cleanup();
        onEndTrackDrag(false);
      }
    };

    const handleUp = () => {
      cleanup();
      onEndTrackDrag(true);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      window.removeEventListener('keydown', handleKeyDown);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    window.addEventListener('keydown', handleKeyDown);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#8d96aa]">
        <span>00:00</span>
        <span className="text-[var(--studio-accent-strong)]">
          {isDragging
            ? `Drop shift: ${formatFlowDeltaSec(activeDeltaSec)}`
            : hasCluster && groupBounds
              ? `Span ${formatTimecode(clusterMin)}–${formatTimecode(clusterMax)}`
              : 'Select 2+ cues to drag as a locked group'}
        </span>
        <span>{formatTimecode(safeDuration)}</span>
      </div>

      <div
        ref={trackRef}
        data-testid="flow-timeline-bar"
        aria-label="Flow mode multi-cue drop timeline"
        className="relative h-9 rounded-md bg-[#04060b] border border-[rgba(234,241,255,0.12)] overflow-hidden select-none"
      >
        {/* Subtle beat grid ticks */}
        {beatTicks.map((pct, i) => (
          <div
            key={i}
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-px bg-[#00d8ff]/[0.12] pointer-events-none"
            style={{ left: `${pct}%` }}
          />
        ))}

        {/* Ghost outlines showing original positions during active drag */}
        {isDragging &&
          cues.map((origCue) => {
            if (!selectedSet.has(origCue.id)) return null;
            const leftPct = Math.max(0, Math.min(100, (origCue.startTime / safeDuration) * 100));
            const widthPct = Math.max(
              1.5,
              Math.min(100 - leftPct, ((origCue.endTime - origCue.startTime) / safeDuration) * 100)
            );
            return (
              <div
                key={`ghost-${origCue.id}`}
                aria-hidden="true"
                className="absolute top-2 bottom-2 rounded-md border border-dashed border-[var(--studio-accent)]/40 bg-[#00d8ff]/[0.06] pointer-events-none"
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              />
            );
          })}

        {/* Unselected cue blocks */}
        {displayCues.map((cue) => {
          if (selectedSet.has(cue.id)) return null;
          const leftPct = Math.max(0, Math.min(100, (cue.startTime / safeDuration) * 100));
          const widthPct = Math.max(
            1.5,
            Math.min(100 - leftPct, ((cue.endTime - cue.startTime) / safeDuration) * 100)
          );
          return (
            <div
              key={cue.id}
              title={cue.text}
              className="absolute top-2 bottom-2 rounded-md bg-white/10 border border-white/15 pointer-events-none"
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
            />
          );
        })}

        {/* Linked selected cluster bridge + draggable drop handle */}
        {hasCluster && (
          <div
            role="slider"
            tabIndex={0}
            aria-label={`Drag ${selectedIds.length} selected lyric cues together`}
            aria-valuemin={0}
            aria-valuemax={Math.round(safeDuration * 100) / 100}
            aria-valuenow={Math.round(clusterMin * 100) / 100}
            data-testid="flow-linked-cluster"
            onPointerDown={handleClusterPointerDown}
            title="Drag horizontally and drop to shift all selected lyric cues while locking relative gaps"
            className={`absolute top-1 bottom-1 rounded-md border transition-colors ${
              isDragging
                ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)] shadow-[0_0_12px_rgba(0,216,255,0.35)] cursor-grabbing'
                : 'bg-[var(--studio-accent)]/14 border-[var(--studio-accent)]/70 hover:bg-[var(--studio-accent)]/22 cursor-grab'
            }`}
            style={{
              left: `${clusterLeftPct}%`,
              width: `${clusterWidthPct}%`,
              touchAction: 'none',
            }}
          >
            {/* Individual cue pills inside the linked bridge showing preserved gaps */}
            {displayCues.map((cue) => {
              if (!selectedSet.has(cue.id)) return null;
              const span = Math.max(0.05, clusterMax - clusterMin);
              const relLeft = ((cue.startTime - clusterMin) / span) * 100;
              const relWidth = Math.max(4, ((cue.endTime - cue.startTime) / span) * 100);
              return (
                <div
                  key={cue.id}
                  aria-hidden="true"
                  className="absolute top-1 bottom-1 rounded bg-[var(--studio-accent)]/65 border border-[#82e5ff]/80 pointer-events-none"
                  style={{
                    left: `${Math.max(0, Math.min(100, relLeft))}%`,
                    width: `${Math.min(100 - Math.max(0, relLeft), relWidth)}%`,
                  }}
                />
              );
            })}

            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#07141d]/85 text-[var(--studio-accent-strong)] text-[9px] font-mono font-bold shadow">
                <GripHorizontal className="w-2.5 h-2.5" aria-hidden="true" />
                {selectedIds.length > 1 && <Link2 className="w-2.5 h-2.5" aria-hidden="true" />}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

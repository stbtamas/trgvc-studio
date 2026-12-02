import { useRef, useState } from 'react';

export interface PanelResizeHandleProps {
  /** 'vertical' sits between left/right panes (drag horizontally); 'horizontal' sits between top/bottom panes (drag vertically). */
  orientation: 'vertical' | 'horizontal';
  ariaLabel: string;
  testId?: string;
  /** Current size value (px or %) for accessibility aria-valuenow. */
  valueNow?: number;
  valueMin?: number;
  valueMax?: number;
  /** Called on pointerdown so the parent can snapshot its starting size. */
  onDragStart: () => void;
  /** Called continuously during drag with total signed pixel delta from drag start. */
  onDragDelta: (deltaPx: number) => void;
  /** Optional double-click handler to snap the panel back to its default Adobe proportion. */
  onReset?: () => void;
  /** Optional keyboard arrow nudge callback (signed pixel step). */
  onKeyboardStep?: (stepPx: number) => void;
  className?: string;
}

/**
 * Adobe Premiere / After Effects / Photoshop-style precision panel splitter.
 * Uses Pointer Capture so mouse dragging remains buttery smooth over WebGL canvases,
 * videos, and timelines without dropping focus or highlighting text.
 */
export function PanelResizeHandle({
  orientation,
  ariaLabel,
  testId,
  valueNow,
  valueMin,
  valueMax,
  onDragStart,
  onDragDelta,
  onReset,
  onKeyboardStep,
  className = '',
}: PanelResizeHandleProps) {
  const [isDragging, setIsDragging] = useState(false);
  const startCoordRef = useRef<number>(0);
  const activePointerIdRef = useRef<number | null>(null);
  const previousUserSelectRef = useRef<string>('');
  const previousCursorRef = useRef<string>('');

  const isVertical = orientation === 'vertical';

  const restoreBodyDragStyles = () => {
    document.body.style.userSelect = previousUserSelectRef.current;
    document.body.style.cursor = previousCursorRef.current;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    activePointerIdRef.current = e.pointerId;
    startCoordRef.current = isVertical ? e.clientX : e.clientY;
    previousUserSelectRef.current = document.body.style.userSelect;
    previousCursorRef.current = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = isVertical ? 'col-resize' : 'row-resize';
    setIsDragging(true);
    onDragStart();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if synthetic event has no active pointer id
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    const currentCoord = isVertical ? e.clientX : e.clientY;
    onDragDelta(currentCoord - startCoordRef.current);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;
    setIsDragging(false);
    restoreBodyDragStyles();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors on synthetic events
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Home' || e.key === 'Enter') {
      if (onReset) {
        e.preventDefault();
        onReset();
      }
      return;
    }
    if (!onKeyboardStep) return;
    const step = e.shiftKey ? 48 : 16;
    if (isVertical && e.key === 'ArrowRight') {
      e.preventDefault();
      onKeyboardStep(step);
    } else if (isVertical && e.key === 'ArrowLeft') {
      e.preventDefault();
      onKeyboardStep(-step);
    } else if (!isVertical && e.key === 'ArrowDown') {
      e.preventDefault();
      onKeyboardStep(step);
    } else if (!isVertical && e.key === 'ArrowUp') {
      e.preventDefault();
      onKeyboardStep(-step);
    }
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-orientation={orientation}
      aria-valuenow={valueNow !== undefined ? Math.round(valueNow) : undefined}
      aria-valuemin={valueMin !== undefined ? Math.round(valueMin) : undefined}
      aria-valuemax={valueMax !== undefined ? Math.round(valueMax) : undefined}
      data-testid={testId}
      data-dragging={isDragging ? 'true' : 'false'}
      title={`${ariaLabel} — drag to resize${onReset ? ', double-click to reset' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onReset?.();
      }}
      onKeyDown={handleKeyDown}
      className={`group relative shrink-0 select-none touch-none flex items-center justify-center transition-colors focus-visible:outline-none ${
        isVertical
          ? 'w-[7px] cursor-col-resize self-stretch'
          : 'h-[7px] cursor-row-resize w-full'
      } ${
        isDragging ? 'bg-[var(--studio-accent)]/18 z-30' : 'bg-[var(--studio-frame)] hover:bg-[var(--studio-accent)]/10 z-20'
      } ${className}`}
    >
      {/* Crisp Adobe-style 1px->2px guide line */}
      <span
        aria-hidden="true"
        className={`pointer-events-none transition-all ${
          isVertical
            ? isDragging
              ? 'w-[2px] h-full bg-[var(--studio-accent)]'
              : 'w-[1px] h-full bg-[var(--studio-border-strong)] group-hover:w-[2px] group-hover:bg-[var(--studio-accent)] group-focus-visible:w-[2px] group-focus-visible:bg-[var(--studio-accent)]'
            : isDragging
              ? 'h-[2px] w-full bg-[var(--studio-accent)]'
              : 'h-[1px] w-full bg-[var(--studio-border-strong)] group-hover:h-[2px] group-hover:bg-[var(--studio-accent)] group-focus-visible:h-[2px] group-focus-visible:bg-[var(--studio-accent)]'
        }`}
      />
      {/* Subtle centered micro-grip pill visible on hover/drag */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-full transition-opacity ${
          isVertical ? 'w-[3px] h-7' : 'h-[3px] w-7'
        } ${
          isDragging
            ? 'opacity-100 bg-[var(--studio-accent-strong)]'
            : 'opacity-40 group-hover:opacity-100 bg-[var(--studio-ink-muted)] group-hover:bg-[var(--studio-accent-strong)]'
        }`}
      />
    </div>
  );
}

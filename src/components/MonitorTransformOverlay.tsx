import React, { useRef, useState } from 'react';
import {
  applyInteractiveBoxDrag,
  type InteractiveBoxHandle,
  type NormalizedCanvasBoxPct,
} from '../utils/videoTimelinePro';

export type MonitorTransformTargetKind = 'v1' | 'overlay' | 'gauss-mask';

interface MonitorTransformOverlayProps {
  targetKind: MonitorTransformTargetKind;
  label: string;
  box: NormalizedCanvasBoxPct;
  isEllipse?: boolean;
  onChange: (nextBox: NormalizedCanvasBoxPct) => void;
  onReset?: () => void;
}

const HANDLES: ReadonlyArray<{
  id: Exclude<InteractiveBoxHandle, 'move'>;
  posClass: string;
  cursorClass: string;
}> = [
  { id: 'nw', posClass: '-top-1.5 -left-1.5', cursorClass: 'cursor-nwse-resize' },
  { id: 'n', posClass: '-top-1.5 left-1/2 -translate-x-1/2', cursorClass: 'cursor-ns-resize' },
  { id: 'ne', posClass: '-top-1.5 -right-1.5', cursorClass: 'cursor-nesw-resize' },
  { id: 'e', posClass: 'top-1/2 -right-1.5 -translate-y-1/2', cursorClass: 'cursor-ew-resize' },
  { id: 'se', posClass: '-bottom-1.5 -right-1.5', cursorClass: 'cursor-nwse-resize' },
  { id: 's', posClass: '-bottom-1.5 left-1/2 -translate-x-1/2', cursorClass: 'cursor-ns-resize' },
  { id: 'sw', posClass: '-bottom-1.5 -left-1.5', cursorClass: 'cursor-nesw-resize' },
  { id: 'w', posClass: 'top-1/2 -left-1.5 -translate-y-1/2', cursorClass: 'cursor-ew-resize' },
];

export const MonitorTransformOverlay: React.FC<MonitorTransformOverlayProps> = ({
  targetKind,
  label,
  box,
  isEllipse = false,
  onChange,
  onReset,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [snapGuides, setSnapGuides] = useState<{ cx: boolean; cy: boolean }>({ cx: false, cy: false });
  const [dragging, setDragging] = useState(false);

  const startDrag = (e: React.PointerEvent, handle: InteractiveBoxHandle) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const stageW = Math.max(40, rect.width);
    const stageH = Math.max(40, rect.height);
    const originX = e.clientX;
    const originY = e.clientY;
    const startBox = { ...box };
    setDragging(true);

    const onMove = (ev: PointerEvent) => {
      const dxPct = ((ev.clientX - originX) / stageW) * 100;
      const dyPct = ((ev.clientY - originY) / stageH) * 100;
      const res = applyInteractiveBoxDrag(startBox, handle, dxPct, dyPct, {
        lockAspect: ev.shiftKey,
        minSizePct: 8,
        maxSizePct: targetKind === 'gauss-mask' ? 100 : 180,
      });
      setSnapGuides({ cx: res.snappedCenterX, cy: res.snappedCenterY });
      onChange(res.box);
    };

    const onUp = () => {
      setDragging(false);
      setSnapGuides({ cx: false, cy: false });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const borderColor =
    targetKind === 'gauss-mask'
      ? 'border-indigo-400 border-dashed'
      : targetKind === 'overlay'
        ? 'border-purple-400'
        : 'border-[#31a8ff]';

  const handleBg =
    targetKind === 'gauss-mask'
      ? 'bg-indigo-400 border-indigo-950'
      : targetKind === 'overlay'
        ? 'bg-purple-400 border-purple-950'
        : 'bg-[#31a8ff] border-[#071525]';

  const badgeAccent =
    targetKind === 'gauss-mask'
      ? 'bg-indigo-950/90 border-indigo-400/70 text-indigo-100'
      : targetKind === 'overlay'
        ? 'bg-purple-950/90 border-purple-400/70 text-purple-100'
        : 'bg-[#081728]/90 border-[#31a8ff]/75 text-sky-100';

  const hudInsideTop = box.yPct < 10;

  return (
    <div
      ref={stageRef}
      data-testid="monitor-transform-stage"
      className="absolute inset-0 z-25 pointer-events-none select-none overflow-visible"
    >
      {/* Center Snap Guides */}
      {snapGuides.cx && (
        <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-amber-300/90 shadow-[0_0_6px_rgba(251,191,36,0.9)] pointer-events-none" />
      )}
      {snapGuides.cy && (
        <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-amber-300/90 shadow-[0_0_6px_rgba(251,191,36,0.9)] pointer-events-none" />
      )}

      {/* Draggable & Resizable Bounding Box */}
      <div
        data-testid="monitor-transform-box"
        data-transform-target={targetKind}
        onPointerDown={(e) => startDrag(e, 'move')}
        style={{
          left: `${box.xPct}%`,
          top: `${box.yPct}%`,
          width: `${box.wPct}%`,
          height: `${box.hPct}%`,
        }}
        title="Drag to move freely · Pull corners or edges to resize · Hold Shift for proportional corner resize"
        className={`absolute pointer-events-auto border-2 ${borderColor} ${
          isEllipse ? 'rounded-full' : 'rounded-[2px]'
        } ${dragging ? 'cursor-grabbing' : 'cursor-move'} shadow-[0_0_0_1px_rgba(0,0,0,0.65)]`}
      >
        {/* Floating HUD Tag (flips inside top edge when box is near top of monitor so it never clips) */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute ${
            hudInsideTop ? 'top-1.5 left-1.5' : '-top-6 left-0'
          } z-20 inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[3px] border text-[9.5px] font-mono whitespace-nowrap shadow-md ${badgeAccent}`}
        >
          <span className="font-semibold">{label}</span>
          <span className="opacity-85">
            {Math.round(box.wPct)}%×{Math.round(box.hPct)}%
          </span>
          <span className="opacity-70">
            X:{Math.round(box.xPct)} Y:{Math.round(box.yPct)}
          </span>
          {onReset && (
            <button
              type="button"
              data-testid="monitor-transform-reset-btn"
              onClick={(e) => {
                e.stopPropagation();
                onReset();
              }}
              className="ml-0.5 px-1 rounded bg-white/10 hover:bg-white/25 text-[8.5px] uppercase tracking-wider"
            >
              Reset
            </button>
          )}
        </div>

        {/* Center Crosshair Dot */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border border-white/80 bg-black/40 pointer-events-none" />

        {/* 8 Interactive Corner & Edge Resize Handles */}
        {HANDLES.map((h) => (
          <div
            key={h.id}
            data-testid={`transform-handle-${h.id}`}
            onPointerDown={(e) => startDrag(e, h.id)}
            className={`absolute ${h.posClass} ${h.cursorClass} w-3.5 h-3.5 rounded-[2px] border ${handleBg} shadow-md hover:scale-125 transition-transform pointer-events-auto z-20`}
          />
        ))}
      </div>
    </div>
  );
};

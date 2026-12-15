import React, { useRef } from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import {
  clampWheelVector,
  DEFAULT_COLOR_WHEELS,
  type ColorWheelVector,
  type VideoColorWheelsState,
} from '../../utils/videoNleProSuite';

interface SingleColorWheelProps {
  id: 'shadows' | 'midtones' | 'highlights';
  label: string;
  value: ColorWheelVector;
  onChange: (next: ColorWheelVector) => void;
}

function SingleColorWheel({ id, label, value, onChange }: SingleColorWheelProps) {
  const wheelRef = useRef<HTMLDivElement | null>(null);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = Math.max(10, rect.width / 2 - 6);
    const nx = (clientX - cx) / radius;
    const ny = -(clientY - cy) / radius;
    onChange(clampWheelVector({ ...value, x: nx, y: ny }));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const puckLeftPct = 50 + value.x * 42;
  const puckTopPct = 50 - value.y * 42;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="w-full flex items-center justify-between text-[10px]">
        <span className="font-semibold text-[var(--studio-ink-secondary)]">{label}</span>
        <button
          type="button"
          onClick={() => onChange({ x: 0, y: 0, luma: 0 })}
          title={`Reset ${label} wheel`}
          aria-label={`Reset ${label} wheel`}
          className="text-[var(--studio-ink-muted)] hover:text-white"
        >
          <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
        </button>
      </div>

      <div
        ref={wheelRef}
        role="slider"
        tabIndex={0}
        aria-label={`${label} color wheel`}
        aria-valuenow={Math.round(value.x * 100)}
        aria-valuemin={-100}
        aria-valuemax={100}
        data-testid={`color-wheel-${id}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => onChange({ x: 0, y: 0, luma: 0 })}
        className="relative w-24 h-24 rounded-full border border-[#3a3a3f] cursor-crosshair select-none touch-none"
        style={{
          background:
            'radial-gradient(circle at center, rgba(24,24,27,0.92) 0%, rgba(24,24,27,0.45) 45%, rgba(24,24,27,0.12) 100%), conic-gradient(from 0deg, #ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)',
        }}
      >
        {/* Crosshair */}
        <div className="pointer-events-none absolute inset-x-2 top-1/2 h-px bg-white/15" />
        <div className="pointer-events-none absolute inset-y-2 left-1/2 w-px bg-white/15" />
        {/* Draggable Puck */}
        <div
          className="pointer-events-none absolute w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white border-2 border-[var(--studio-accent)] shadow"
          style={{ left: `${puckLeftPct}%`, top: `${puckTopPct}%` }}
        />
      </div>

      {/* Luma Offset Slider */}
      <div className="w-full space-y-0.5">
        <div className="flex items-center justify-between text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
          <span>Luma</span>
          <span className="text-[#4da6ff]">
            {value.luma > 0 ? `+${value.luma}` : value.luma}
          </span>
        </div>
        <input
          type="range"
          min={-50}
          max={50}
          step={1}
          aria-label={`${label} luminance`}
          data-testid={`color-wheel-${id}-luma`}
          value={value.luma}
          onChange={(e) => onChange({ ...value, luma: Number(e.target.value) })}
          className="w-full h-1"
        />
      </div>
    </div>
  );
}

export interface VideoColorWheelsPanelProps {
  wheels: VideoColorWheelsState;
  onChangeWheels: (next: VideoColorWheelsState) => void;
  onAutoBalanceColor?: () => void;
}

export function VideoColorWheelsPanel({
  wheels,
  onChangeWheels,
  onAutoBalanceColor,
}: VideoColorWheelsPanelProps) {
  return (
    <section
      data-testid="video-color-wheels-panel"
      className="space-y-2.5 p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)]"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
          3-Way Color Wheels
        </h4>
        <div className="flex items-center gap-2">
          {onAutoBalanceColor && (
            <button
              type="button"
              data-testid="color-wheels-auto-balance"
              onClick={onAutoBalanceColor}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--studio-accent)]/20 border border-[var(--studio-accent)]/70 text-[10px] font-semibold text-[#4da6ff] hover:bg-[var(--studio-accent)]/30"
            >
              <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Auto Match</span>
            </button>
          )}
          <button
            type="button"
            data-testid="color-wheels-reset-all"
            onClick={() => onChangeWheels({ ...DEFAULT_COLOR_WHEELS })}
            className="text-[10px] text-[var(--studio-ink-muted)] hover:text-white"
          >
            Reset Wheels
          </button>
        </div>
      </div>

      {/* Shadows / Midtones / Highlights Interactive Wheels */}
      <div className="grid grid-cols-3 gap-2">
        <SingleColorWheel
          id="shadows"
          label="Shadows"
          value={wheels.shadows}
          onChange={(shadows) => onChangeWheels({ ...wheels, shadows })}
        />
        <SingleColorWheel
          id="midtones"
          label="Midtones"
          value={wheels.midtones}
          onChange={(midtones) => onChangeWheels({ ...wheels, midtones })}
        />
        <SingleColorWheel
          id="highlights"
          label="Highlights"
          value={wheels.highlights}
          onChange={(highlights) => onChangeWheels({ ...wheels, highlights })}
        />
      </div>

      {/* Creative Vibrance & Faded Film */}
      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--studio-border)]">
        <label className="space-y-0.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Vibrance</span>
            <span className="font-mono tabular-nums text-[#4da6ff]">
              {wheels.vibrance > 0 ? `+${wheels.vibrance}` : wheels.vibrance}
            </span>
          </div>
          <input
            type="range"
            min={-50}
            max={50}
            step={1}
            data-testid="color-wheels-vibrance"
            value={wheels.vibrance}
            onChange={(e) => onChangeWheels({ ...wheels, vibrance: Number(e.target.value) })}
            className="w-full h-1"
          />
        </label>
        <label className="space-y-0.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Faded Film</span>
            <span className="font-mono tabular-nums text-[#4da6ff]">{wheels.fadedFilm}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            data-testid="color-wheels-faded-film"
            value={wheels.fadedFilm}
            onChange={(e) => onChangeWheels({ ...wheels, fadedFilm: Number(e.target.value) })}
            className="w-full h-1"
          />
        </label>
      </div>
    </section>
  );
}

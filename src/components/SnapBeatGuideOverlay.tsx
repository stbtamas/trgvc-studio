import { useEffect, useRef, useState } from 'react';
import { Move } from 'lucide-react';
import type { AudioMetrics, VisualizerOffset } from '../types';
import { formatLyricOffsetPct } from '../utils/lyricPosition';
import { BEAT_GRID_GUIDE_LINES, computeBeatGuideMetrics } from '../utils/snapBeatGuide';
import { formatVisualizerOffsetPct } from '../utils/visualizerPosition';

export type StageDragTarget = 'visualizer' | 'lyrics';

interface SnapBeatGuideOverlayProps {
  visible: boolean;
  isDragging: boolean;
  dragTarget: StageDragTarget;
  snapEnabled: boolean;
  snappedX: number | null;
  snappedY: number | null;
  visualizerCenterNorm: { xNorm: number; yNorm: number };
  visualizerOffset: VisualizerOffset;
  showLyrics: boolean;
  lyricAnchorNorm: { xNorm: number; yNorm: number };
  lyricOffset: VisualizerOffset;
  currentTime: number;
  bpm: number;
  beatPhaseOffsetMs: number;
  isPlaying: boolean;
  subscribeBeatMetrics?: (listener: (metrics: AudioMetrics) => void) => () => void;
  onStartLyricDrag?: (e: React.PointerEvent<HTMLElement>) => void;
  onMoveLyricDrag?: (e: React.PointerEvent<HTMLElement>) => void;
  onEndLyricDrag?: (e: React.PointerEvent<HTMLElement>) => void;
  onResetLyricPosition?: () => void;
}

export function SnapBeatGuideOverlay({
  visible,
  isDragging,
  dragTarget,
  snapEnabled,
  snappedX,
  snappedY,
  visualizerCenterNorm,
  visualizerOffset,
  showLyrics,
  lyricAnchorNorm,
  lyricOffset,
  currentTime,
  bpm,
  beatPhaseOffsetMs,
  isPlaying,
  subscribeBeatMetrics,
  onStartLyricDrag,
  onMoveLyricDrag,
  onEndLyricDrag,
  onResetLyricPosition,
}: SnapBeatGuideOverlayProps) {
  const phaseArcRef = useRef<SVGCircleElement | null>(null);
  const reticleRingRef = useRef<HTMLDivElement | null>(null);
  const [isOnBeatLive, setIsOnBeatLive] = useState<boolean>(false);

  const staticBeat = computeBeatGuideMetrics(currentTime * 1000, bpm, beatPhaseOffsetMs);
  const circumference = 2 * Math.PI * 22;

  useEffect(() => {
    setIsOnBeatLive(staticBeat.isOnBeat);
    if (phaseArcRef.current) {
      phaseArcRef.current.style.strokeDashoffset = String(circumference * (1 - staticBeat.phase));
    }
  }, [staticBeat.isOnBeat, staticBeat.phase, circumference]);

  useEffect(() => {
    if (!visible || !subscribeBeatMetrics) return;
    let prevOnBeat = false;
    return subscribeBeatMetrics((metrics) => {
      const guide = computeBeatGuideMetrics(currentTime * 1000, bpm, beatPhaseOffsetMs);
      const livePhase =
        typeof metrics.beatPhase === 'number' && isPlaying ? metrics.beatPhase : guide.phase;
      const onBeatNow = isPlaying ? metrics.isBeat || livePhase < 0.16 : guide.isOnBeat;

      if (phaseArcRef.current) {
        phaseArcRef.current.style.strokeDashoffset = String(circumference * (1 - livePhase));
      }
      if (reticleRingRef.current) {
        const pulseScale = isPlaying ? 1 + metrics.beatPulse * 0.14 : 1;
        reticleRingRef.current.style.transform = `translate(-50%, -50%) scale(${pulseScale.toFixed(3)})`;
      }
      if (onBeatNow !== prevOnBeat) {
        prevOnBeat = onBeatNow;
        setIsOnBeatLive(onBeatNow);
      }
    });
  }, [visible, subscribeBeatMetrics, currentTime, bpm, beatPhaseOffsetMs, isPlaying, circumference]);

  if (!visible && !isDragging) return null;

  const isLyricTarget = dragTarget === 'lyrics';

  return (
    <div
      data-testid="snap-beat-guide-overlay"
      aria-label="Snap to beat alignment guide"
      className="pointer-events-none absolute inset-0 rounded-lg overflow-hidden select-none"
    >
      {/* 1. Precision Spatial Grid & Snap Axis Highlights */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="w-full h-full"
      >
        {/* Safe Title / Lyric Frame Inset (8%) */}
        <rect
          x={80}
          y={80}
          width={840}
          height={840}
          fill="none"
          stroke="rgba(234,241,255,0.08)"
          strokeWidth={1}
          strokeDasharray="6 6"
        />

        {/* Vertical & Horizontal Beat-Grid Lines (Center, ±25% Quarters, ±33% Thirds) */}
        {BEAT_GRID_GUIDE_LINES.map((line) => {
          const pos = (0.5 + line.offset) * 1000;
          const xMatched = isDragging && snapEnabled && snappedX === line.offset;
          const yMatched = isDragging && snapEnabled && snappedY === line.offset;
          const baseStroke =
            line.kind === 'center' ? 'rgba(234,241,255,0.16)' : 'rgba(234,241,255,0.07)';

          return (
            <g key={line.offset}>
              <line
                x1={pos}
                y1={0}
                x2={pos}
                y2={1000}
                stroke={xMatched ? '#00d8ff' : baseStroke}
                strokeWidth={xMatched ? 2 : 1}
                strokeDasharray={xMatched || line.kind === 'center' ? undefined : '4 6'}
              />
              <line
                x1={0}
                y1={pos}
                x2={1000}
                y2={pos}
                stroke={yMatched ? '#00d8ff' : baseStroke}
                strokeWidth={yMatched ? 2 : 1}
                strokeDasharray={yMatched || line.kind === 'center' ? undefined : '4 6'}
              />
            </g>
          );
        })}

        {/* Alignment Connector Vector from Canvas Center to Visualizer Center when off-center */}
        {(Math.abs(visualizerOffset.x) >= 0.01 || Math.abs(visualizerOffset.y) >= 0.01) && (
          <line
            x1={500}
            y1={visualizerCenterNorm.yNorm * 1000 - visualizerOffset.y * 1000}
            x2={visualizerCenterNorm.xNorm * 1000}
            y2={visualizerCenterNorm.yNorm * 1000}
            stroke="rgba(0,216,255,0.42)"
            strokeWidth={1.2}
            strokeDasharray="3 4"
          />
        )}
      </svg>

      {/* 2. True-Aspect Visualizer Center Reticle + Live BPM Phase Sweep Ring */}
      <div
        ref={reticleRingRef}
        data-testid="beat-guide-reticle"
        data-on-beat={isOnBeatLive ? 'true' : 'false'}
        style={{
          left: `${visualizerCenterNorm.xNorm * 100}%`,
          top: `${visualizerCenterNorm.yNorm * 100}%`,
          transform: 'translate(-50%, -50%)',
        }}
        className="absolute w-14 h-14 flex items-center justify-center transition-opacity duration-150"
      >
        <svg viewBox="0 0 56 56" className="w-full h-full overflow-visible" aria-hidden="true">
          <circle
            cx={28}
            cy={28}
            r={22}
            fill="none"
            stroke={
              isDragging && !isLyricTarget ? 'rgba(0,216,255,0.42)' : 'rgba(234,241,255,0.18)'
            }
            strokeWidth={1.2}
          />
          <circle
            ref={phaseArcRef}
            cx={28}
            cy={28}
            r={22}
            fill="none"
            stroke={isOnBeatLive ? '#e273ee' : '#00d8ff'}
            strokeWidth={isOnBeatLive ? 2.2 : 1.6}
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - staticBeat.phase)}
            strokeLinecap="round"
            transform="rotate(-90 28 28)"
          />
          <line x1={28} y1={1} x2={28} y2={9} stroke="#00d8ff" strokeWidth={1.2} opacity={0.85} />
          <line x1={28} y1={47} x2={28} y2={55} stroke="#00d8ff" strokeWidth={1.2} opacity={0.85} />
          <line x1={1} y1={28} x2={9} y2={28} stroke="#00d8ff" strokeWidth={1.2} opacity={0.85} />
          <line x1={47} y1={28} x2={55} y2={28} stroke="#00d8ff" strokeWidth={1.2} opacity={0.85} />
          <circle cx={28} cy={28} r={2.5} fill={isOnBeatLive ? '#e273ee' : '#00d8ff'} />
        </svg>

        {isDragging && !isLyricTarget && (
          <div className="absolute top-full mt-1 px-1.5 py-0.5 rounded bg-[#07090e]/92 border border-[var(--studio-accent)]/45 text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)] whitespace-nowrap">
            X {formatVisualizerOffsetPct(visualizerOffset.x)} · Y{' '}
            {formatVisualizerOffsetPct(visualizerOffset.y)}
            {snapEnabled && (snappedX !== null || snappedY !== null) ? ' · SNAP' : ''}
          </div>
        )}
      </div>

      {/* 3. Draggable Lyric Anchor Handle (unobtrusive at rest; highlighted on hover or Lyrics drag mode) */}
      {showLyrics && (
        <button
          type="button"
          data-testid="lyric-guide-handle"
          aria-label="Drag to reposition lyrics on stage"
          title="Drag to move lyrics freely anywhere on screen (double-click to reset)"
          onPointerDown={onStartLyricDrag}
          onPointerMove={onMoveLyricDrag}
          onPointerUp={onEndLyricDrag}
          onPointerCancel={onEndLyricDrag}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onResetLyricPosition?.();
          }}
          style={{
            left: `${lyricAnchorNorm.xNorm * 100}%`,
            top: `${lyricAnchorNorm.yNorm * 100}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className={`group pointer-events-auto absolute min-w-[240px] min-h-[48px] rounded-md border border-dashed cursor-grab active:cursor-grabbing touch-none transition-all flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[#e273ee] ${
            isLyricTarget || (isDragging && isLyricTarget)
              ? 'border-[#e273ee]/75 bg-[#e273ee]/[0.04] opacity-100'
              : 'border-transparent hover:border-[#e273ee]/65 hover:bg-[#e273ee]/[0.04] opacity-0 hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <span
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#07090e]/92 border border-[#e273ee]/45 text-[10px] font-mono tabular-nums text-[#f5f5f8] whitespace-nowrap shadow-sm ${
              lyricAnchorNorm.yNorm < 0.2 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
            }`}
          >
            <Move className="w-2.5 h-2.5 text-[#e273ee] shrink-0" aria-hidden="true" />
            <span>
              Lyrics X {formatLyricOffsetPct(lyricOffset.x)} · Y {formatLyricOffsetPct(lyricOffset.y)}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}

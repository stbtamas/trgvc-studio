import { useEffect, useState } from 'react';
import { Activity, X } from 'lucide-react';
import type { GpuPerformanceProfile } from '../types';
import { getGpuProfileSpec } from '../utils/gpuResourceOptimizer';

interface PerformanceHudProps {
  visible: boolean;
  onClose: () => void;
  gpuProfile: GpuPerformanceProfile;
  resolutionLabel: string;
  targetFps: number;
}

export function PerformanceHud({
  visible,
  onClose,
  gpuProfile,
  resolutionLabel,
  targetFps,
}: PerformanceHudProps) {
  const [measuredFps, setMeasuredFps] = useState(0);
  const [frameTimeMs, setFrameTimeMs] = useState(0);
  const [heapMb, setHeapMb] = useState<number | null>(null);

  useEffect(() => {
    if (!visible) return;
    let rafId = 0;
    let frameCount = 0;
    let hasInitialSample = false;
    let windowStart = performance.now();

    const step = (now: number) => {
      frameCount += 1;
      const elapsed = now - windowStart;
      const threshold = hasInitialSample ? 500 : 150;
      if (elapsed >= threshold) {
        hasInitialSample = true;
        const fps = Math.round((frameCount * 1000) / elapsed);
        setMeasuredFps(fps);
        setFrameTimeMs(Number((elapsed / Math.max(1, frameCount)).toFixed(1)));
        const perfMem = (
          performance as unknown as { memory?: { usedJSHeapSize?: number } }
        ).memory;
        if (perfMem && typeof perfMem.usedJSHeapSize === 'number') {
          setHeapMb(Math.round(perfMem.usedJSHeapSize / (1024 * 1024)));
        }
        frameCount = 0;
        windowStart = now;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [visible]);

  if (!visible) return null;

  const gpuSpec = getGpuProfileSpec(gpuProfile);

  return (
    <aside
      aria-label="Live Studio Performance Monitor"
      data-testid="performance-hud"
      className="fixed bottom-11 left-3 z-40 rounded-lg bg-[var(--studio-panel)]/95 backdrop-blur-md border border-[var(--studio-border-strong)] shadow-xl px-3 py-2 text-[11px] font-mono tabular-nums text-[var(--studio-ink)] flex items-center gap-3 select-none"
    >
      <Activity className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
      <span>
        {measuredFps} fps <span className="text-[var(--studio-ink-muted)]">({frameTimeMs} ms)</span>
      </span>
      <span aria-hidden="true" className="text-[var(--studio-border-strong)]">|</span>
      <span className="text-[var(--studio-ink-secondary)]">
        {resolutionLabel} @ {targetFps}p
      </span>
      <span aria-hidden="true" className="text-[var(--studio-border-strong)]">|</span>
      <span className="text-[var(--studio-ink-secondary)]">{gpuSpec.shortLabel}</span>
      {heapMb !== null && (
        <>
          <span aria-hidden="true" className="text-[var(--studio-border-strong)]">|</span>
          <span className="text-[var(--studio-ink-muted)]">{heapMb} MB heap</span>
        </>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label="Hide performance monitor"
        className="p-0.5 rounded text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors"
      >
        <X className="w-3 h-3" aria-hidden="true" />
      </button>
    </aside>
  );
}

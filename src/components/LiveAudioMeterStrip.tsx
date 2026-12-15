import { useEffect, useRef } from 'react';
import type { AudioMetrics } from '../types';

interface LiveAudioMeterStripProps {
  subscribeBeatMetrics?: (listener: (metrics: AudioMetrics) => void) => () => void;
  isPlaying: boolean;
}

export function LiveAudioMeterStrip({
  subscribeBeatMetrics,
  isPlaying,
}: LiveAudioMeterStripProps) {
  const bassBarRef = useRef<HTMLDivElement | null>(null);
  const midBarRef = useRef<HTMLDivElement | null>(null);
  const trebleBarRef = useRef<HTMLDivElement | null>(null);
  const peakTextRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!subscribeBeatMetrics) return;
    return subscribeBeatMetrics((metrics) => {
      const bassPct = Math.round(Math.min(1, Math.max(0, metrics.bass)) * 100);
      const midPct = Math.round(Math.min(1, Math.max(0, metrics.mid)) * 100);
      const treblePct = Math.round(Math.min(1, Math.max(0, metrics.treble)) * 100);
      const peakDb =
        metrics.overall <= 0.004
          ? '-∞'
          : `${Math.max(-48, Math.min(0, Math.round(20 * Math.log10(metrics.overall))))}`;

      if (bassBarRef.current) bassBarRef.current.style.width = `${bassPct}%`;
      if (midBarRef.current) midBarRef.current.style.width = `${midPct}%`;
      if (trebleBarRef.current) trebleBarRef.current.style.width = `${treblePct}%`;
      if (peakTextRef.current) peakTextRef.current.textContent = `${peakDb} dB`;
    });
  }, [subscribeBeatMetrics]);

  return (
    <div
      data-testid="live-audio-meter-strip"
      aria-label="Live frequency band meters"
      className="hidden xl:inline-flex items-center gap-1.5 pl-2 border-l border-[rgba(234,241,255,0.1)] font-mono text-[10px] tabular-nums text-[#8d96aa] shrink-0"
    >
      <div className="inline-flex items-center gap-1">
        <span className="text-[9px] text-[#7b8394]">LOW</span>
        <div className="w-7 h-1.5 rounded-full bg-[#121722] overflow-hidden">
          <div
            ref={bassBarRef}
            className="h-full bg-[var(--studio-accent)] transition-[width] duration-75"
            style={{ width: isPlaying ? '24%' : '8%' }}
          />
        </div>
      </div>
      <div className="inline-flex items-center gap-1">
        <span className="text-[9px] text-[#7b8394]">MID</span>
        <div className="w-7 h-1.5 rounded-full bg-[#121722] overflow-hidden">
          <div
            ref={midBarRef}
            className="h-full bg-[#82e5ff] transition-[width] duration-75"
            style={{ width: isPlaying ? '18%' : '6%' }}
          />
        </div>
      </div>
      <div className="inline-flex items-center gap-1">
        <span className="text-[9px] text-[#7b8394]">HI</span>
        <div className="w-7 h-1.5 rounded-full bg-[#121722] overflow-hidden">
          <div
            ref={trebleBarRef}
            className="h-full bg-[#e273ee] transition-[width] duration-75"
            style={{ width: isPlaying ? '14%' : '4%' }}
          />
        </div>
      </div>
      <span ref={peakTextRef} className="w-10 text-right text-[#cbd3e3]">
        -24 dB
      </span>
    </div>
  );
}

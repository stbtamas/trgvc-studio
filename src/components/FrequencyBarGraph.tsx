import { useEffect, useRef } from 'react';
import { computeLogFrequencyBands, stepPeakHoldLevels } from '../utils/frequencyMeter';

interface FrequencyBarGraphProps {
  isPlaying: boolean;
  primaryColor: string;
  secondaryColor: string;
  subscribeFrequencyData: (
    listener: (frequencyData: Uint8Array, sampleRate: number, isPlaying: boolean) => void
  ) => () => void;
}

const BAND_COUNT = 32;

export function FrequencyBarGraph({
  isPlaying,
  primaryColor,
  secondaryColor,
  subscribeFrequencyData,
}: FrequencyBarGraphProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const barsRef = useRef<Float32Array>(new Float32Array(BAND_COUNT));
  const peaksRef = useRef<Float32Array>(new Float32Array(BAND_COUNT));
  const peakReadoutRef = useRef<HTMLSpanElement | null>(null);
  const colorsRef = useRef({ primaryColor, secondaryColor });
  colorsRef.current = { primaryColor, secondaryColor };

  const drawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    if (width <= 0 || height <= 0) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Subtle technical dB reference lines
    ctx.strokeStyle = 'rgba(234, 241, 255, 0.06)';
    ctx.lineWidth = 1;
    for (const ratio of [0.25, 0.5, 0.75]) {
      const y = Math.round(height * ratio) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const gap = 2;
    const barWidth = Math.max(2, (width - gap * (BAND_COUNT - 1)) / BAND_COUNT);
    const { primaryColor: pCol, secondaryColor: sCol } = colorsRef.current;

    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, pCol);
    grad.addColorStop(1, sCol);

    const bars = barsRef.current;
    const peaks = peaksRef.current;

    for (let i = 0; i < BAND_COUNT; i++) {
      const val = bars[i];
      const peakVal = peaks[i];
      const x = i * (barWidth + gap);

      // Dim inactive track slot for calibrated technical look
      ctx.fillStyle = 'rgba(234, 241, 255, 0.045)';
      ctx.fillRect(x, 2, barWidth, height - 3);

      const barH = Math.max(0, val * (height - 4));
      if (barH > 0.5) {
        ctx.fillStyle = grad;
        ctx.fillRect(x, height - 1 - barH, barWidth, barH);
      }

      if (peakVal > 0.02) {
        const peakY = Math.max(1, height - 1 - peakVal * (height - 4));
        ctx.fillStyle = 'rgba(245, 245, 248, 0.78)';
        ctx.fillRect(x, peakY, barWidth, 1.25);
      }
    }

    ctx.restore();
  };

  // Keep canvas DPR & crisp CSS dimensions synced via ResizeObserver (supports resizable spectrum pane)
  useEffect(() => {
    const container = containerRef.current;
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const parentH = root?.parentElement?.getBoundingClientRect().height ?? 0;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(120, Math.floor(rect.width));
      const dynamicH = parentH > 92 ? Math.floor(parentH - 42) : 44;
      const h = Math.max(44, Math.min(168, dynamicH));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      drawCanvas();
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);
    if (root?.parentElement) {
      ro.observe(root.parentElement);
    }
    return () => ro.disconnect();
  }, []);

  // Re-draw immediately when palette colors change
  useEffect(() => {
    drawCanvas();
  }, [primaryColor, secondaryColor]);

  // Subscribe to 60fps AnalyserNode frequency snapshots without React re-renders
  useEffect(() => {
    const unsubscribe = subscribeFrequencyData((frequencyData, sampleRate, playing) => {
      const nextBands = playing
        ? computeLogFrequencyBands(frequencyData, { bandCount: BAND_COUNT, sampleRate })
        : new Float32Array(BAND_COUNT);

      // Smooth attack / exponential release for responsive yet readable studio metering
      const current = barsRef.current;
      let maxBand = 0;
      let activeBandCount = 0;
      for (let i = 0; i < BAND_COUNT; i++) {
        const target = nextBands[i];
        current[i] = target >= current[i] ? target : current[i] * 0.82 + target * 0.18;
        if (current[i] > maxBand) maxBand = current[i];
        if (current[i] > 0.02) activeBandCount++;
      }

      stepPeakHoldLevels(peaksRef.current, current, 0.015);
      drawCanvas();

      if (peakReadoutRef.current) {
        if (!playing || maxBand < 0.005) {
          peakReadoutRef.current.textContent = 'IDLE';
          if (rootRef.current) {
            rootRef.current.dataset.activeBands = '0';
            rootRef.current.dataset.peakDb = '-60';
          }
        } else {
          const db = Math.max(-60, Math.round(20 * Math.log10(maxBand)));
          peakReadoutRef.current.textContent = `${db > -1 ? '0' : db} dBFS`;
          if (rootRef.current) {
            rootRef.current.dataset.activeBands = String(activeBandCount);
            rootRef.current.dataset.peakDb = String(db > -1 ? 0 : db);
          }
        }
      }
    });
    return unsubscribe;
  }, [subscribeFrequencyData]);

  // Settle bars smoothly down to 0 when playback stops
  useEffect(() => {
    if (isPlaying) return;
    let rafId = 0;
    const settle = () => {
      const current = barsRef.current;
      const peaks = peaksRef.current;
      let anyVisible = false;
      for (let i = 0; i < BAND_COUNT; i++) {
        current[i] = current[i] < 0.004 ? 0 : current[i] * 0.78;
        peaks[i] = peaks[i] < 0.004 ? 0 : Math.max(0, peaks[i] - 0.03);
        if (current[i] > 0 || peaks[i] > 0) anyVisible = true;
      }
      drawCanvas();
      if (anyVisible) {
        rafId = requestAnimationFrame(settle);
      } else if (peakReadoutRef.current) {
        peakReadoutRef.current.textContent = 'IDLE';
        if (rootRef.current) {
          rootRef.current.dataset.activeBands = '0';
          rootRef.current.dataset.peakDb = '-60';
        }
      }
    };
    rafId = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <div
      ref={rootRef}
      data-testid="inspector-frequency-graph"
      data-playing={isPlaying ? 'true' : 'false'}
      data-active-bands="0"
      data-peak-db="-60"
      className="rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] px-1.5 pt-1.5 pb-1 space-y-1"
    >
      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#7b8394]">
        <span className="uppercase tracking-wider text-[#a0a5b4]">Input Spectrum</span>
        <span
          ref={peakReadoutRef}
          data-testid="inspector-frequency-readout"
          className={isPlaying ? 'text-[var(--studio-accent-strong)]' : 'text-[#7b8394]'}
        >
          {isPlaying ? 'LIVE' : 'IDLE'}
        </span>
      </div>
      <div ref={containerRef} className="w-full">
        <canvas
          ref={canvasRef}
          data-testid="inspector-frequency-canvas"
          aria-label="Real-time audio input frequency bar graph"
          className="block w-full rounded-md"
        />
      </div>
      <div
        aria-hidden="true"
        className="flex items-center justify-between text-[9px] font-mono tabular-nums text-[#7b8394]/80 px-0.5"
      >
        <span>40Hz</span>
        <span>250Hz</span>
        <span>1kHz</span>
        <span>4kHz</span>
        <span>16kHz</span>
      </div>
    </div>
  );
}

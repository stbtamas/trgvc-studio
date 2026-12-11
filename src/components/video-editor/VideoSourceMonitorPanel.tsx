import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Film,
  Pause,
  Play,
  Replace,
  RotateCcw,
  SkipBack,
  SkipForward,
  Upload,
} from 'lucide-react';
import type { MediaBinAssetItem } from '../VideoMediaBin';
import {
  formatSequenceTimecodeDisplay,
  type SourceMonitorClipInput,
  type ThreePointEditMode,
} from '../../utils/videoNleProSuite';

export interface VideoSourceMonitorPanelProps {
  assets: MediaBinAssetItem[];
  fps: number;
  selectedAssetIndex: number;
  onSelectAssetIndex: (idx: number) => void;
  onThreePointEdit: (source: SourceMonitorClipInput, mode: ThreePointEditMode) => void;
  onTriggerImport: () => void;
}

export function VideoSourceMonitorPanel({
  assets,
  fps,
  selectedAssetIndex,
  onSelectAssetIndex,
  onThreePointEdit,
  onTriggerImport,
}: VideoSourceMonitorPanelProps) {
  const activeAsset = assets[selectedAssetIndex] ?? assets[0] ?? null;
  const sourceDuration = Math.max(1, activeAsset?.durationSec ?? 10);

  const [sourceTimeSec, setSourceTimeSec] = useState<number>(0);
  const [inSec, setInSec] = useState<number>(0);
  const [outSec, setOutSec] = useState<number>(sourceDuration);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const dur = Math.max(1, activeAsset?.durationSec ?? 10);
    setSourceTimeSec(0);
    setInSec(0);
    setOutSec(Number(dur.toFixed(2)));
    setIsPlaying(false);
  }, [activeAsset?.id, activeAsset?.durationSec]);

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setSourceTimeSec((prev) => {
        const next = prev + dt;
        if (next >= outSec) {
          setIsPlaying(false);
          return inSec;
        }
        return Number(next.toFixed(3));
      });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isPlaying, inSec, outSec]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !activeAsset?.previewUrl) return;
    if (Math.abs(el.currentTime - sourceTimeSec) > 0.12) {
      try {
        el.currentTime = Math.max(0, Math.min(sourceDuration, sourceTimeSec));
      } catch {
        // ignore seek before ready
      }
    }
  }, [sourceTimeSec, activeAsset?.previewUrl, sourceDuration]);

  const selectionDuration = Math.max(0.25, outSec - inSec);
  const inPct = Math.max(0, Math.min(100, (inSec / sourceDuration) * 100));
  const outPct = Math.max(inPct, Math.min(100, (outSec / sourceDuration) * 100));
  const playPct = Math.max(0, Math.min(100, (sourceTimeSec / sourceDuration) * 100));

  const handleDispatchEdit = (mode: ThreePointEditMode) => {
    const target: SourceMonitorClipInput = activeAsset
      ? {
          name: activeAsset.name,
          sourceKind: activeAsset.sourceKind,
          fileIndex: activeAsset.fileIndex,
          sourceDurationSec: sourceDuration,
          inSec,
          outSec,
        }
      : {
          name: 'Studio Source Clip.mp4',
          sourceKind: 'demo',
          fileIndex: 0,
          sourceDurationSec: 10,
          inSec,
          outSec,
        };
    onThreePointEdit(target, mode);
  };

  return (
    <div data-testid="video-source-monitor-panel" className="space-y-2.5">
      {/* Clip Selector Bar */}
      <div className="flex items-center gap-1.5">
        <select
          aria-label="Source Monitor clip"
          data-testid="source-monitor-clip-select"
          value={String(selectedAssetIndex)}
          onChange={(e) => onSelectAssetIndex(Number(e.target.value))}
          className="flex-1 min-w-0 px-2 py-1 rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)] text-[11px] text-[var(--studio-ink)] truncate"
        >
          {assets.length === 0 ? (
            <option value="0">Studio Sample Clip (10.0s)</option>
          ) : (
            assets.map((asset, i) => (
              <option key={asset.id} value={String(i)}>
                {asset.name} ({asset.durationSec.toFixed(1)}s)
              </option>
            ))
          )}
        </select>
        <button
          type="button"
          onClick={onTriggerImport}
          title="Import new source media"
          className="px-2 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink)] inline-flex items-center gap-1 shrink-0"
        >
          <Upload className="w-3 h-3 text-[#4da6ff]" aria-hidden="true" />
          <span>Import</span>
        </button>
      </div>

      {/* Source Preview Viewport */}
      <div className="relative aspect-video w-full rounded-[3px] bg-[#09090b] border border-[var(--studio-border)] overflow-hidden flex items-center justify-center">
        {activeAsset?.previewUrl ? (
          <video
            ref={videoRef}
            src={activeAsset.previewUrl}
            muted
            playsInline
            preload="metadata"
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-center px-4 gap-1.5">
            <Film className="w-6 h-6 text-[#4da6ff]/70" aria-hidden="true" />
            <span className="text-[11px] font-medium text-[#d4d4d8]">
              {activeAsset ? activeAsset.name : 'Studio Sample Plate · 1920×1080'}
            </span>
            <span className="text-[10px] font-mono text-[#8a8a8a] tabular-nums">
              In {inSec.toFixed(2)}s · Out {outSec.toFixed(2)}s · Span {selectionDuration.toFixed(2)}s
            </span>
          </div>
        )}
        <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-[2px] bg-black/75 text-[9.5px] font-mono tabular-nums text-[#4da6ff]">
          SRC {formatSequenceTimecodeDisplay(sourceTimeSec, fps, 'smpte')}
        </div>
        <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-[2px] bg-black/75 text-[9.5px] font-mono tabular-nums text-[#d4d4d8]">
          Δ {formatSequenceTimecodeDisplay(selectionDuration, fps, 'smpte')}
        </div>
      </div>

      {/* Interactive Source In/Out Scrub Ruler */}
      <div className="space-y-1.5 p-2 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
        <div className="relative h-5 rounded-[2px] bg-[#121214] border border-[#2d2d30] overflow-hidden">
          {/* Highlighted In-to-Out Range */}
          <div
            className="absolute top-0 bottom-0 bg-[#2680eb]/30 border-x border-[#4da6ff]"
            style={{ left: `${inPct}%`, width: `${Math.max(1, outPct - inPct)}%` }}
          />
          {/* Playhead */}
          <div
            className="absolute top-0 bottom-0 w-[2px] bg-[#4da6ff]"
            style={{ left: `${playPct}%` }}
          />
          <input
            type="range"
            min={0}
            max={sourceDuration}
            step={0.05}
            aria-label="Source Monitor scrub position"
            data-testid="source-monitor-scrub"
            value={sourceTimeSec}
            onChange={(e) => {
              setIsPlaying(false);
              setSourceTimeSec(Number(e.target.value));
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
          />
        </div>

        {/* Transport & Mark In/Out Controls */}
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="source-monitor-mark-in"
              onClick={() => {
                const nextIn = Math.min(outSec - 0.25, sourceTimeSec);
                setInSec(Number(Math.max(0, nextIn).toFixed(2)));
              }}
              title="Mark Source In (I)"
              className="px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-mono text-[var(--studio-ink)]"
            >
              {'{'} In
            </button>
            <button
              type="button"
              data-testid="source-monitor-mark-out"
              onClick={() => {
                const nextOut = Math.max(inSec + 0.25, sourceTimeSec);
                setOutSec(Number(Math.min(sourceDuration, nextOut).toFixed(2)));
              }}
              title="Mark Source Out (O)"
              className="px-1.5 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-mono text-[var(--studio-ink)]"
            >
              Out {'}'}
            </button>
            <button
              type="button"
              onClick={() => {
                setInSec(0);
                setOutSec(Number(sourceDuration.toFixed(2)));
              }}
              title="Clear Source In/Out"
              aria-label="Clear Source In and Out"
              className="p-1 rounded-[3px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSourceTimeSec(inSec)}
              title="Jump to Source In"
              aria-label="Jump to Source In"
              className="p-1 rounded-[3px] text-[var(--studio-ink-muted)] hover:text-white hover:bg-[var(--studio-hover)]"
            >
              <SkipBack className="w-3 h-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="source-monitor-play-btn"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause Source Monitor' : 'Play Source Monitor'}
              className="px-2 py-1 rounded-[3px] bg-[#2680eb] hover:bg-[#3b91f5] text-white text-[10px] font-semibold inline-flex items-center gap-1"
            >
              {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceTimeSec(outSec)}
              title="Jump to Source Out"
              aria-label="Jump to Source Out"
              className="p-1 rounded-[3px] text-[var(--studio-ink-muted)] hover:text-white hover:bg-[var(--studio-hover)]"
            >
              <SkipForward className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 3-Point Editing Action Buttons: Insert (,) & Overwrite (.) */}
        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--studio-border)]">
          <button
            type="button"
            data-testid="source-monitor-insert-btn"
            onClick={() => handleDispatchEdit('insert')}
            title="3-Point Insert at timeline playhead — shifts downstream clips (,)"
            className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[3px] bg-[#2680eb] hover:bg-[#3b91f5] text-white text-[11px] font-semibold"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Insert (,)</span>
          </button>
          <button
            type="button"
            data-testid="source-monitor-overwrite-btn"
            onClick={() => handleDispatchEdit('overwrite')}
            title="3-Point Overwrite at timeline playhead (.)"
            className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] text-[11px] font-semibold"
          >
            <Replace className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
            <span>Overwrite (.)</span>
          </button>
        </div>
      </div>
    </div>
  );
}

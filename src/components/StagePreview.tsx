import { useMemo, useRef, useState, type RefObject } from 'react';
import {
  Move,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ASPECT_RATIOS } from '../constants/presets';
import type { AspectRatioId, ExportResolutionId, VisualizerOffset } from '../types';
import { getResolutionDimensions } from '../utils/exportResolution';
import { formatTimecode } from '../utils/lyrics';
import {
  applyCanvasDragDelta,
  DEFAULT_VISUALIZER_OFFSET,
  formatVisualizerOffsetPct,
  isDefaultVisualizerOffset,
  normalizeVisualizerOffset,
} from '../utils/visualizerPosition';
import {
  WAVEFORM_ZOOM_LEVELS,
  getPlayheadPctInWindow,
  getWaveformWindow,
  scrubRatioToTime,
  slicePeaksForWindow,
} from '../utils/waveformZoom';
import { KeyboardShortcutsPopover } from './KeyboardShortcutsPopover';

interface StagePreviewProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  aspectRatio: AspectRatioId;
  exportResolution: ExportResolutionId;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  estimatedBpm: number;
  isManualBpm?: boolean;
  isMuted: boolean;
  waveformPeaks: number[];
  templateName: string;
  visualizerOffset?: VisualizerOffset;
  onChangeVisualizerOffset?: (next: VisualizerOffset) => void;
  trimWindow?: { startSec: number; endSec: number } | null;
  showInspector?: boolean;
  showLyricsPanel?: boolean;
  isShortcutsOpen: boolean;
  onToggleShortcuts: () => void;
  onCloseShortcuts: () => void;
  onToggleInspector?: () => void;
  onToggleLyricsPanel?: () => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleMute: () => void;
}

export function StagePreview({
  canvasRef,
  aspectRatio,
  exportResolution,
  isPlaying,
  currentTime,
  duration,
  estimatedBpm,
  isManualBpm = false,
  isMuted,
  waveformPeaks,
  templateName,
  visualizerOffset = DEFAULT_VISUALIZER_OFFSET,
  onChangeVisualizerOffset,
  trimWindow = null,
  showInspector = true,
  showLyricsPanel = true,
  isShortcutsOpen,
  onToggleShortcuts,
  onCloseShortcuts,
  onToggleInspector,
  onToggleLyricsPanel,
  onTogglePlay,
  onSeek,
  onToggleMute,
}: StagePreviewProps) {
  const scrubberRef = useRef<HTMLDivElement>(null);
  const dragOriginRef = useRef<{
    clientX: number;
    clientY: number;
    startOffset: VisualizerOffset;
  } | null>(null);
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const [zoomIdx, setZoomIdx] = useState<number>(0);
  const zoomLevel = WAVEFORM_ZOOM_LEVELS[zoomIdx] ?? 1;

  const normalizedOffset = normalizeVisualizerOffset(visualizerOffset);
  const offsetIsCentered = isDefaultVisualizerOffset(normalizedOffset);

  const ratioMeta = ASPECT_RATIOS.find((r) => r.id === aspectRatio) ?? ASPECT_RATIOS[0];
  const dimensions = getResolutionDimensions(aspectRatio, exportResolution);

  const waveformWindow = useMemo(
    () => getWaveformWindow(duration, currentTime, zoomLevel),
    [duration, currentTime, zoomLevel]
  );

  const visiblePeaks = useMemo(
    () => slicePeaksForWindow(waveformPeaks, waveformWindow.startRatio, waveformWindow.endRatio, 120),
    [waveformPeaks, waveformWindow.startRatio, waveformWindow.endRatio]
  );

  const progressPct = getPlayheadPctInWindow(currentTime, waveformWindow);

  const handleScrubPointer = (clientX: number) => {
    const el = scrubberRef.current;
    if (!el || duration <= 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(scrubRatioToTime(ratio, waveformWindow));
  };

  const handleZoomIn = () => {
    setZoomIdx((prev) => Math.min(WAVEFORM_ZOOM_LEVELS.length - 1, prev + 1));
  };

  const handleZoomOut = () => {
    setZoomIdx((prev) => Math.max(0, prev - 1));
  };

  return (
    <section
      aria-label="Visualizer stage preview"
      className="flex-1 flex flex-col min-w-0 bg-[#07090e]"
    >
      {/* Clean unboxed studio status strip */}
      <div className="px-4 md:px-5 py-2.5 border-b border-[rgba(234,241,255,0.11)] bg-[#0b0d13]/80 flex items-center justify-between gap-3 text-xs text-[#a0a5b4]">
        <div className="flex items-center gap-2 min-w-0 truncate">
          {onToggleInspector && (
            <button
              type="button"
              data-testid="toggle-inspector-btn"
              onClick={onToggleInspector}
              aria-label={showInspector ? 'Hide studio inspector' : 'Show studio inspector'}
              aria-pressed={showInspector}
              title={showInspector ? 'Hide Studio Inspector' : 'Show Studio Inspector'}
              className={`hidden md:inline-flex items-center justify-center p-1 rounded transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
                showInspector
                  ? 'text-[#00d8ff] bg-[#00d8ff]/10 hover:bg-[#00d8ff]/16'
                  : 'text-[#7b8394] hover:text-[#f5f5f8] hover:bg-white/8'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <span className="text-[#f5f5f8] font-semibold truncate">{templateName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums shrink-0" data-testid="stage-resolution">
            {dimensions.width}×{dimensions.height}
          </span>
          <span className="hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline truncate">
            {dimensions.label} · {dimensions.qualityTag} ({ratioMeta.sublabel})
          </span>
        </div>
        <div className="flex items-center gap-2.5 font-mono tabular-nums shrink-0" data-testid="stage-bpm-readout">
          {!offsetIsCentered && (
            <div className="hidden lg:inline-flex items-center gap-1.5 text-[11px] text-[#00d8ff] bg-[#00d8ff]/8 border border-[#00d8ff]/25 px-2 py-0.5 rounded">
              <Move className="w-3 h-3" aria-hidden="true" />
              <span data-testid="stage-offset-readout">
                X {formatVisualizerOffsetPct(normalizedOffset.x)} · Y {formatVisualizerOffsetPct(normalizedOffset.y)}
              </span>
              {onChangeVisualizerOffset && (
                <button
                  type="button"
                  data-testid="stage-offset-reset"
                  onClick={() => onChangeVisualizerOffset(DEFAULT_VISUALIZER_OFFSET)}
                  aria-label="Center visualizer position"
                  title="Reset visualizer to center"
                  className="text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          <span>
            {estimatedBpm} BPM{isManualBpm ? ' · Manual' : ''}
          </span>
          {onToggleLyricsPanel && (
            <button
              type="button"
              data-testid="toggle-lyrics-btn"
              onClick={onToggleLyricsPanel}
              aria-label={showLyricsPanel ? 'Hide lyrics panel' : 'Show lyrics panel'}
              aria-pressed={showLyricsPanel}
              title={showLyricsPanel ? 'Hide Lyrics Panel' : 'Show Lyrics Panel'}
              className={`hidden md:inline-flex items-center justify-center p-1 rounded transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
                showLyricsPanel
                  ? 'text-[#00d8ff] bg-[#00d8ff]/10 hover:bg-[#00d8ff]/16'
                  : 'text-[#7b8394] hover:text-[#f5f5f8] hover:bg-white/8'
              }`}
            >
              <PanelRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Centered Aspect-Ratio-Locked Canvas Viewport */}
      <div className="flex-1 min-h-0 p-4 md:p-6 flex items-center justify-center overflow-hidden trgvc-stage-backdrop">
        <div
          className="relative flex items-center justify-center w-full h-full"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative flex items-center justify-center"
            style={{
              aspectRatio: `${dimensions.width} / ${dimensions.height}`,
              width: `min(100cqw, calc(100cqh * (${dimensions.width} / ${dimensions.height})))`,
              height: 'auto',
              maxWidth: '100%',
              maxHeight: '100%',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="visualizer-canvas"
              data-is-beat="false"
              data-beat-pulse="0.000"
              data-pulse-intensity="1.00"
              data-offset-x={normalizedOffset.x.toFixed(2)}
              data-offset-y={normalizedOffset.y.toFixed(2)}
              width={dimensions.width}
              height={dimensions.height}
              title="Drag to move visualizer position"
              onPointerDown={(e) => {
                if (!onChangeVisualizerOffset || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                dragOriginRef.current = {
                  clientX: e.clientX,
                  clientY: e.clientY,
                  startOffset: normalizedOffset,
                };
                setIsDraggingCanvas(true);
              }}
              onPointerMove={(e) => {
                const origin = dragOriginRef.current;
                if (!origin || !onChangeVisualizerOffset) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const next = applyCanvasDragDelta(
                  origin.startOffset,
                  e.clientX - origin.clientX,
                  e.clientY - origin.clientY,
                  rect.width,
                  rect.height
                );
                onChangeVisualizerOffset(next);
              }}
              onPointerUp={(e) => {
                if (dragOriginRef.current) {
                  dragOriginRef.current = null;
                  setIsDraggingCanvas(false);
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }
              }}
              onPointerCancel={() => {
                dragOriginRef.current = null;
                setIsDraggingCanvas(false);
              }}
              className={`w-full h-full rounded-lg border border-[rgba(234,241,255,0.12)] shadow-2xl bg-[#07090e] touch-none select-none ${
                onChangeVisualizerOffset
                  ? isDraggingCanvas
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : ''
              }`}
            />

            {isDraggingCanvas && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-lg overflow-hidden"
              >
                <div className="absolute inset-y-0 left-1/2 w-px bg-[#00d8ff]/35" />
                <div className="absolute inset-x-0 top-1/2 h-px bg-[#00d8ff]/35" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Transport & Waveform Scrubber */}
      <div className="px-5 py-3.5 border-t border-[rgba(234,241,255,0.11)] bg-[#0b0d13] space-y-2.5">
        {/* Waveform Zoom Header */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#a0a5b4]">
          <div className="flex items-center gap-2 font-mono tabular-nums min-w-0 truncate">
            <span>Timeline</span>
            {trimWindow && (
              <>
                <span aria-hidden="true">·</span>
                <span data-testid="stage-trim-readout" className="text-[#00d8ff]">
                  Trim {formatTimecode(trimWindow.startSec)}–{formatTimecode(trimWindow.endSec)}
                </span>
              </>
            )}
            {zoomLevel > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span data-testid="waveform-window-range" className="text-[#f5f5f8]">
                  {formatTimecode(waveformWindow.startTime)} – {formatTimecode(waveformWindow.endTime)}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomIdx === 0}
              aria-label="Zoom out waveform"
              data-testid="waveform-zoom-out"
              className="p-1 rounded text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span
              data-testid="waveform-zoom-level"
              className="w-7 text-center font-mono tabular-nums text-[#f5f5f8]"
            >
              {zoomLevel}x
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomIdx === WAVEFORM_ZOOM_LEVELS.length - 1}
              aria-label="Zoom in waveform"
              data-testid="waveform-zoom-in"
              className="p-1 rounded text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Interactive Waveform Scrub Bar */}
        <div
          ref={scrubberRef}
          role="slider"
          tabIndex={0}
          aria-label="Audio playback timeline"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(e) => handleScrubPointer(e.clientX)}
          onWheel={(e) => {
            if (e.deltaY < 0) {
              handleZoomIn();
            } else if (e.deltaY > 0) {
              handleZoomOut();
            }
          }}
          onKeyDown={(e) => {
            const stepSec = Math.max(0.5, 2 / zoomLevel);
            if (e.key === 'ArrowRight') onSeek(Math.min(duration, currentTime + stepSec));
            if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - stepSec));
          }}
          className="relative h-12 flex items-center gap-[2px] px-1 rounded-md bg-[#07090e] border border-[rgba(234,241,255,0.11)] cursor-pointer select-none overflow-hidden focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
        >
          {visiblePeaks.map((peak, idx) => {
            const barPct = (idx / Math.max(1, visiblePeaks.length)) * 100;
            const passed = barPct <= progressPct;
            return (
              <div
                key={idx}
                className="flex-1 rounded-full transition-colors duration-75"
                style={{
                  height: `${Math.round(peak * 82)}%`,
                  backgroundColor: passed ? '#00D8FF' : 'rgba(234,241,255,0.16)',
                }}
              />
            );
          })}
          {/* Playhead line */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[#e273ee] shadow-[0_0_8px_rgba(226,115,238,0.8)] pointer-events-none"
            style={{ left: `${progressPct}%` }}
          />
        </div>

        {/* Transport Buttons + Timecode */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSeek(0)}
              aria-label="Jump to start"
              className="p-2 rounded-[5px] text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
            >
              <SkipBack className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
              data-testid="play-toggle-btn"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[5px] text-xs font-bold bg-[#f5f5f8] text-[#07090e] hover:bg-[#82e5ff] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Play</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 rounded-[5px] text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-[#a0a5b4]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <KeyboardShortcutsPopover
              isOpen={isShortcutsOpen}
              onToggle={onToggleShortcuts}
              onClose={onCloseShortcuts}
            />
            <div className="font-mono text-xs tabular-nums text-[#a0a5b4]">
              <span className="text-[#f5f5f8]">{formatTimecode(currentTime)}</span>
              <span className="text-[#7b8394] mx-1">/</span>
              <span className="text-[#a0a5b4]">{formatTimecode(duration)}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

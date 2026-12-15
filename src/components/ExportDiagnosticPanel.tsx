import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  RefreshCw,
} from 'lucide-react';
import {
  formatDiagnosticsAsText,
  formatDiagnosticTimecode,
  formatSyncDeltaLabel,
  type ExportDiagnosticEntry,
  type PipelineStallState,
} from '../utils/exportDiagnostics';

interface ExportDiagnosticPanelProps {
  entries: ExportDiagnosticEntry[];
  stallState: PipelineStallState;
  status: 'idle' | 'upscaling' | 'rendering' | 'encoding' | 'done' | 'error';
  lastFrameTimestampSec: number | null;
  lastAudioPlayheadSec: number | null;
  lastDriftMs: number | null;
  currentRenderFps: number | null;
  canFallbackToServer: boolean;
  onTriggerServerFallback?: () => void;
  onCancelExport?: () => void;
  summaryMeta?: {
    resolution: string;
    fps: number;
    clipDurationSec: number;
    pipeline: string;
  };
}

export function ExportDiagnosticPanel({
  entries,
  stallState,
  status,
  lastFrameTimestampSec,
  lastAudioPlayheadSec,
  lastDriftMs,
  currentRenderFps,
  canFallbackToServer,
  onTriggerServerFallback,
  onCancelExport,
  summaryMeta,
}: ExportDiagnosticPanelProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [copied, setCopied] = useState(false);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (stallState.isStalled) {
      setIsExpanded(true);
    }
  }, [stallState.isStalled]);

  const prevExpandedRef = useRef(isExpanded);

  useEffect(() => {
    const el = logContainerRef.current;
    if (!el || !isExpanded) {
      prevExpandedRef.current = isExpanded;
      return;
    }
    const justExpanded = !prevExpandedRef.current;
    prevExpandedRef.current = isExpanded;
    // Pin to newest entries on expand or when user is already near the bottom
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (justExpanded || distanceFromBottom < 64) {
      el.scrollTop = el.scrollHeight;
    }
  }, [entries.length, isExpanded]);

  if (entries.length === 0 && !stallState.isStalled) {
    return null;
  }

  const absDriftMs = lastDriftMs !== null ? Math.abs(lastDriftMs) : 0;
  const syncStatus = stallState.isStalled
    ? 'stalled'
    : absDriftMs >= 80
      ? 'drift'
      : 'locked';

  const handleCopyLog = async () => {
    const text = formatDiagnosticsAsText(entries, summaryMeta);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div className="space-y-2.5" data-testid="export-diagnostic-section">
      {stallState.isStalled && (
        <div
          role="alert"
          data-testid="export-stall-alert"
          className={`p-3 rounded-lg border text-xs space-y-2 ${
            stallState.severity === 'critical'
              ? 'bg-red-500/12 border-red-500/45 text-red-100'
              : 'bg-amber-500/12 border-amber-400/45 text-amber-100'
          }`}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                stallState.severity === 'critical' ? 'text-red-400' : 'text-amber-300'
              }`}
              aria-hidden="true"
            />
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold">
                {stallState.severity === 'critical'
                  ? 'Render Pipeline Stalled — Action Recommended'
                  : 'Render Pipeline Stall Detected'}
              </p>
              <p className="text-[11px] opacity-90 leading-snug">{stallState.message}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
            {canFallbackToServer && onTriggerServerFallback && status === 'rendering' && (
              <button
                type="button"
                data-testid="export-stall-fallback-btn"
                onClick={onTriggerServerFallback}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--studio-accent)]/20 hover:bg-[var(--studio-accent)]/30 border border-[var(--studio-accent)]/50 text-[#e6f9ff] text-[11px] font-semibold transition-colors"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Switch to Server Pipeline</span>
              </button>
            )}
            {onCancelExport && status === 'rendering' && (
              <button
                type="button"
                data-testid="export-stall-cancel-btn"
                onClick={onCancelExport}
                className="px-2.5 py-1 rounded bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-medium text-[#f5f5f8] transition-colors"
              >
                Cancel Export
              </button>
            )}
          </div>
        </div>
      )}

      <div
        data-testid="export-diagnostic-panel"
        className="rounded-lg bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] overflow-hidden"
      >
        <div className="bg-[#0b0e16] border-b border-[rgba(234,241,255,0.08)]">
          <div className="px-3 py-1.5 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-expanded={isExpanded}
              data-testid="export-diagnostic-toggle"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f5f5f8] hover:text-[var(--studio-accent-strong)] transition-colors min-w-0 flex-1"
            >
              <Activity
                className={`w-3.5 h-3.5 shrink-0 ${
                  syncStatus === 'stalled'
                    ? 'text-amber-300'
                    : syncStatus === 'drift'
                      ? 'text-amber-400'
                      : 'text-[var(--studio-accent-strong)]'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">Export Diagnostic Log</span>
              <span className="text-[10px] font-mono tabular-nums text-[#8d96aa] shrink-0">
                ({entries.length})
              </span>
              {isExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 text-[#8d96aa] shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[#8d96aa] shrink-0" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              data-testid="export-diagnostic-copy"
              onClick={() => void handleCopyLog()}
              aria-label="Copy export diagnostic log"
              className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#141821] hover:bg-[#1c2333] border border-[rgba(234,241,255,0.12)] text-[10px] font-medium text-[#d6dce8] transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-[#8d96aa]" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <div
            data-testid="export-diagnostic-sync-readout"
            className="px-3 py-1 border-t border-[rgba(234,241,255,0.06)] bg-[#090c13] flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[#a0a5b4]"
          >
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  syncStatus === 'stalled'
                    ? 'bg-amber-400'
                    : syncStatus === 'drift'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                }`}
                aria-hidden="true"
              />
              <span>Frame {formatDiagnosticTimecode(lastFrameTimestampSec)}</span>
              <span className="text-[#566075]">vs</span>
              <span>Audio {formatDiagnosticTimecode(lastAudioPlayheadSec)}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={
                  syncStatus === 'locked' ? 'text-emerald-300' : 'text-amber-300'
                }
              >
                Δ {formatSyncDeltaLabel(lastDriftMs)}
              </span>
              {currentRenderFps !== null && currentRenderFps > 0 && status === 'rendering' && (
                <span className="text-[var(--studio-accent-strong)]">· {currentRenderFps.toFixed(1)} fps</span>
              )}
            </div>
          </div>
        </div>

        {isExpanded && (
          <div className="divide-y divide-[rgba(234,241,255,0.06)]">
            <div className="grid grid-cols-[44px_66px_66px_46px_1fr] gap-2 px-3 py-1 bg-[var(--studio-panel)] text-[10px] font-mono uppercase tracking-wider text-[#7b8394]">
              <span>Wall</span>
              <span>Frame TS</span>
              <span>Audio Pos</span>
              <span className="text-right">Δ Sync</span>
              <span>Pipeline Event</span>
            </div>

            <div
              ref={logContainerRef}
              data-testid="export-diagnostic-log"
              className="max-h-40 overflow-y-auto studio-scroll divide-y divide-[rgba(234,241,255,0.04)] font-mono tabular-nums text-[11px]"
            >
              {entries.map((entry) => {
                const rowColor =
                  entry.level === 'error'
                    ? 'text-red-300 bg-red-500/6'
                    : entry.level === 'stall'
                      ? 'text-amber-200 bg-amber-500/8'
                      : entry.level === 'warn'
                        ? 'text-amber-200/90'
                        : entry.level === 'success'
                          ? 'text-emerald-300'
                          : 'text-[#c5cde0]';

                const deltaColor =
                  entry.driftMs === null
                    ? 'text-[#6a7284]'
                    : Math.abs(entry.driftMs) >= 80
                      ? 'text-amber-300'
                      : 'text-emerald-300';

                return (
                  <div
                    key={entry.id}
                    data-testid="export-diagnostic-row"
                    className={`grid grid-cols-[44px_66px_66px_46px_1fr] gap-2 px-3 py-1 items-baseline ${rowColor}`}
                  >
                    <span className="text-[#7b8394]">
                      {entry.wallElapsedSec.toFixed(1)}s
                    </span>
                    <span className="text-[#f5f5f8]">
                      {formatDiagnosticTimecode(entry.frameTimestampSec)}
                    </span>
                    <span className="text-[var(--studio-accent-strong)]">
                      {formatDiagnosticTimecode(entry.audioPlayheadSec)}
                    </span>
                    <span className={`text-right ${deltaColor}`}>
                      {formatSyncDeltaLabel(entry.driftMs)}
                    </span>
                    <span className="truncate" title={entry.message}>
                      {entry.workerLabel && (
                        <span className="text-[var(--studio-accent-strong)]">[{entry.workerLabel}] </span>
                      )}
                      {entry.message}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

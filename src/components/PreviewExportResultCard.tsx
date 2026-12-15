import { AlertTriangle, CheckCircle2, Download, Film, Headphones, PlayCircle } from 'lucide-react';
import type { ExportStreamMode } from '../types';
import { formatExportFileSize } from '../utils/hevcExport';
import { formatMinutesHoursDuration } from '../utils/exportEta';
import { formatTimecode } from '../utils/lyrics';
import type { PreviewSyncAudit } from '../utils/exportPreviewBuffer';

interface PreviewExportResultCardProps {
  mediaUrl: string;
  downloadUrl?: string;
  downloadFilename: string;
  streamMode: ExportStreamMode;
  formatLabel: string;
  extension: string;
  windowStartSec: number;
  windowEndSec: number;
  exportedBytes: number;
  elapsedSec: number;
  fullClipDurationSec: number;
  fps?: number;
  bitrateMbps?: number;
  encoder?: string;
  audioMode?: string;
  syncAudit: PreviewSyncAudit;
  onCommitFullExport: () => void;
}

export function PreviewExportResultCard({
  mediaUrl,
  downloadUrl,
  downloadFilename,
  streamMode,
  formatLabel,
  extension,
  windowStartSec,
  windowEndSec,
  exportedBytes,
  elapsedSec,
  fullClipDurationSec,
  fps,
  bitrateMbps,
  encoder,
  audioMode,
  syncAudit,
  onCommitFullExport,
}: PreviewExportResultCardProps) {
  const isAudioOnly = streamMode === 'audio-only';
  const bufferDurationSec = Math.max(1, windowEndSec - windowStartSec);
  const fullRuntimeLabel = formatMinutesHoursDuration(fullClipDurationSec);

  const syncBadgeClass =
    syncAudit.status === 'synced'
      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
      : 'bg-amber-500/15 border-amber-400/40 text-amber-200';

  const syncBadgeText =
    syncAudit.status === 'synced'
      ? `Sync Verified · Δ ${syncAudit.maxAbsDriftMs}ms`
      : syncAudit.status === 'stalled'
        ? `Stall Observed · Max Δ ${syncAudit.maxAbsDriftMs}ms`
        : `Sync Drift · Max Δ ${syncAudit.maxAbsDriftMs}ms`;

  const audioSyncLabel =
    !audioMode || audioMode === 'none'
      ? null
      : audioMode === 'lossless-alac'
        ? 'lossless'
        : audioMode === 'stream-copy'
          ? 'original'
          : audioMode === 'aac-320k'
            ? 'AAC 320k'
            : audioMode === 'opus'
              ? 'Opus'
              : audioMode;

  return (
    <div
      data-testid="preview-export-result-card"
      className="rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-accent)]/40 overflow-hidden"
    >
      <div className="px-3.5 py-2.5 bg-[#0c1420] border-b border-[rgba(234,241,255,0.09)] flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <PlayCircle className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#f5f5f8]">
              {bufferDurationSec.toFixed(0)}s Preview Export Ready — Inspect Sync Before Full Render
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#8d96aa] leading-snug mt-0.5">
              Window {formatTimecode(windowStartSec)}–{formatTimecode(windowEndSec)} · {formatLabel}
              {!isAudioOnly && fps ? ` · ${fps} fps` : ''}
              {!isAudioOnly && bitrateMbps ? ` · ${bitrateMbps} Mbps CBR` : ''}
              {encoder ? ` · ${encoder}` : ''} · {formatExportFileSize(exportedBytes)} (ran{' '}
              {formatMinutesHoursDuration(Math.max(1, elapsedSec))})
            </p>
          </div>
        </div>

        <span
          data-testid="preview-export-sync-badge"
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono tabular-nums shrink-0 ${syncBadgeClass}`}
        >
          {syncAudit.status === 'synced' ? (
            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
          )}
          <span>{syncBadgeText}</span>
        </span>
      </div>

      <div className="p-3 space-y-3">
        <div className="rounded-md bg-[#040508] border border-[rgba(234,241,255,0.08)] overflow-hidden flex items-center justify-center">
          {isAudioOnly ? (
            <div className="w-full p-3">
              <audio
                controls
                preload="auto"
                src={mediaUrl}
                data-testid="preview-export-audio-player"
                className="w-full h-9"
              />
            </div>
          ) : (
            <video
              controls
              playsInline
              preload="auto"
              src={mediaUrl}
              data-testid="preview-export-video-player"
              className="w-full max-h-60 bg-black"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#a0a5b4]">
          <span>
            Play the rendered {bufferDurationSec.toFixed(0)}s file above to verify lyrics, beat-reactive motion
            {audioSyncLabel ? `, and ${audioSyncLabel} audio sync` : ''}.
          </span>
          <div className="flex items-center gap-2 ml-auto shrink-0">
            <a
              href={downloadUrl || mediaUrl}
              download={downloadFilename}
              data-testid="download-preview-export-link"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141821] hover:bg-[#1c2333] border border-[rgba(234,241,255,0.14)] text-[#d6dce8] text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save 5s .{extension.toUpperCase()}</span>
            </a>
            <button
              type="button"
              data-testid="commit-full-export-btn"
              onClick={onCommitFullExport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              {isAudioOnly ? (
                <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Film className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Commit Full Export ({fullRuntimeLabel})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

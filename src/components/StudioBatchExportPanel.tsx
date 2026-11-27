import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Download,
  FileAudio,
  FolderArchive,
  FolderUp,
  Layers,
  Loader2,
  Paintbrush,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { VISUALIZER_TEMPLATES } from '../constants/presets';
import type {
  ExportFps,
  ExportResolutionId,
  PalettePreset,
  VisualizerConfig,
} from '../types';
import type { BatchExportController } from '../hooks/useBatchExportQueue';
import {
  createBatchTemplateSnapshot,
  estimateBatchWorkload,
  formatBatchBytes,
  isActiveBatchStatus,
  type BatchExportDurationMode,
  type BatchExportFormatId,
  type BatchExportJobItem,
} from '../utils/batchExportQueue';
import {
  collectDroppedAudioFiles,
  type BatchDiscoveredFile,
} from '../utils/batchExportRunner';

interface StudioBatchExportPanelProps {
  config: VisualizerConfig;
  activePalette: PalettePreset;
  controller: BatchExportController;
  onNotify: (message: string) => void;
}

function formatSecShort(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec <= 0) return '—';
  const safe = Math.round(sec);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function StudioBatchExportPanel({
  config,
  activePalette,
  controller,
  onNotify,
}: StudioBatchExportPanelProps) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [lastUploadReport, setLastUploadReport] = useState<string | null>(null);
  const [requeueCompletedOnStamp, setRequeueCompletedOnStamp] = useState(false);

  const activeTemplateName = useMemo(() => {
    const match = VISUALIZER_TEMPLATES.find((t) => t.id === config.template);
    return match ? match.name : config.template;
  }, [config.template]);

  const currentSnapshot = useMemo(
    () => createBatchTemplateSnapshot(config, activePalette, activeTemplateName),
    [config, activePalette, activeTemplateName]
  );

  const effectiveRes: ExportResolutionId =
    controller.resolutionOverride === 'match-template'
      ? config.exportResolution
      : controller.resolutionOverride;
  const effectiveFps: ExportFps =
    controller.fpsOverride === 'match-template'
      ? config.exportFps
      : controller.fpsOverride;

  const workload = useMemo(
    () =>
      estimateBatchWorkload(
        controller.items,
        config.aspectRatio,
        effectiveRes,
        effectiveFps,
        controller.durationMode
      ),
    [
      controller.items,
      config.aspectRatio,
      effectiveRes,
      effectiveFps,
      controller.durationMode,
    ]
  );

  const handleIngestDiscoveredFiles = (discovered: BatchDiscoveredFile[]) => {
    if (discovered.length === 0) {
      setLastUploadReport('No files found in selection.');
      return;
    }
    const result = controller.addFolderFiles(discovered, currentSnapshot);
    const parts: string[] = [];
    if (result.added > 0) {
      parts.push(
        `Queued ${result.added} audio track${result.added > 1 ? 's' : ''} with ${activeTemplateName} + ${activePalette.name}`
      );
    }
    if (result.skippedNonAudio > 0) {
      parts.push(
        `skipped ${result.skippedNonAudio} non-audio file${result.skippedNonAudio > 1 ? 's' : ''}`
      );
    }
    if (result.skippedDuplicates > 0) {
      parts.push(
        `ignored ${result.skippedDuplicates} duplicate${result.skippedDuplicates > 1 ? 's' : ''}`
      );
    }
    const summaryText = parts.join(' · ') || 'No new supported audio files found.';
    setLastUploadReport(summaryText);
    onNotify(summaryText);
  };

  const handleFolderInputChange = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const discovered: BatchDiscoveredFile[] = Array.from(fileList).map((file) => {
      const withRel = file as File & { webkitRelativePath?: string };
      return {
        file,
        relativePath: withRel.webkitRelativePath || file.name,
      };
    });
    handleIngestDiscoveredFiles(discovered);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const discovered = await collectDroppedAudioFiles(e.dataTransfer);
    handleIngestDiscoveredFiles(discovered);
  };

  const { summary, items } = controller;
  const hasQueued = summary.queued > 0;
  const hasCompleted = summary.completed > 0;
  const hasFailedOrCancelled = summary.failed > 0 || summary.cancelled > 0;

  const outdatedCount = useMemo(
    () =>
      items.filter(
        (item) =>
          !isActiveBatchStatus(item.status) &&
          (item.appliedTemplate.templateId !== currentSnapshot.templateId ||
            item.appliedTemplate.paletteId !== currentSnapshot.paletteId)
      ).length,
    [items, currentSnapshot.templateId, currentSnapshot.paletteId]
  );

  const cardClass =
    'rounded-xl bg-[var(--studio-elevated)]/70 border border-[var(--studio-border)] p-3';
  const btnClass =
    'px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed';

  const renderStatusLabel = (job: BatchExportJobItem) => {
    switch (job.status) {
      case 'queued':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--studio-ink-muted)]">
            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Queued</span>
          </span>
        );
      case 'decoding':
      case 'rendering':
      case 'encoding':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--studio-accent)]">
            <Loader2 className="w-3 h-3 shrink-0 animate-spin" aria-hidden="true" />
            <span>
              {summary.isPaused
                ? 'Paused'
                : job.status === 'decoding'
                  ? 'Decoding'
                  : job.status === 'rendering'
                    ? 'Rendering'
                    : 'Encoding'}
            </span>
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Completed</span>
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400">
            <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Failed</span>
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400">
            <Square className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Cancelled</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-3" data-testid="pro-tools-panel-batch">
      {/* Hidden Folder & Multi-File Inputs */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.opus,.aiff"
        data-testid="batch-folder-input"
        aria-label="Upload audio folder"
        className="hidden"
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        onChange={(e) => {
          handleFolderInputChange(e.target.files);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac,.opus,.aiff"
        data-testid="batch-files-input"
        aria-label="Add audio files"
        className="hidden"
        onChange={(e) => {
          handleFolderInputChange(e.target.files);
          e.currentTarget.value = '';
        }}
      />

      {/* Section 1: Active Template & Palette Stamp + Output Configuration */}
      <div className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[var(--studio-ink)]">
              Active Stage Template &amp; Palette
            </h3>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[var(--studio-ink-muted)]">
              <span
                className="font-medium text-[var(--studio-ink)]"
                data-testid="batch-active-template-name"
              >
                {activeTemplateName}
              </span>
              <span aria-hidden="true">·</span>
              <span data-testid="batch-active-palette-name">{activePalette.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {config.aspectRatio} · {workload.width}×{workload.height} · {effectiveFps} fps
              </span>
            </div>
            {/* Color Palette Swatch Strip */}
            <div
              className="mt-2.5 flex items-center gap-2"
              aria-label={`Active palette swatches for ${activePalette.name}`}
            >
              <div className="flex items-center h-2.5 w-36 rounded overflow-hidden border border-[var(--studio-border)]">
                <span className="flex-1 h-full" style={{ backgroundColor: activePalette.background }} />
                <span className="flex-1 h-full" style={{ backgroundColor: activePalette.surface }} />
                <span className="flex-1 h-full" style={{ backgroundColor: activePalette.primary }} />
                <span className="flex-1 h-full" style={{ backgroundColor: activePalette.secondary }} />
                <span className="flex-1 h-full" style={{ backgroundColor: activePalette.text }} />
              </div>
              <span className="text-[11px] text-[var(--studio-ink-muted)]">
                Automatically applied to all uploaded audio files
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="batch-apply-active-look-btn"
              disabled={items.length === 0}
              onClick={() =>
                controller.applyActiveTemplateToAll(currentSnapshot, requeueCompletedOnStamp)
              }
              className={`${btnClass} inline-flex items-center gap-1.5`}
            >
              <Paintbrush className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
              <span>
                Apply Active Look to All{outdatedCount > 0 ? ` (${outdatedCount})` : ''}
              </span>
            </button>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-muted)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={requeueCompletedOnStamp}
                onChange={(e) => setRequeueCompletedOnStamp(e.target.checked)}
                className="accent-[var(--studio-accent)]"
              />
              <span>Re-queue completed tracks on apply</span>
            </label>
          </div>
        </div>

        {/* Batch Render Settings Row */}
        <div className="mt-3 pt-2.5 border-t border-[var(--studio-border)] grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[var(--studio-ink-muted)]">Video Format</span>
            <select
              data-testid="batch-format-select"
              value={controller.format}
              onChange={(e) => controller.setFormat(e.target.value as BatchExportFormatId)}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
            >
              <option value="mp4-h264">MP4 (H.264 Universal)</option>
              <option value="mp4-hevc">MP4 (HEVC H.265)</option>
              <option value="webm-vp9">WebM (VP9)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[var(--studio-ink-muted)]">Resolution</span>
            <select
              data-testid="batch-resolution-select"
              value={controller.resolutionOverride}
              onChange={(e) =>
                controller.setResolutionOverride(
                  e.target.value as ExportResolutionId | 'match-template'
                )
              }
              className="px-2.5 py-1.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
            >
              <option value="hd">720p HD (Fast Batch)</option>
              <option value="fhd">1080p Full HD</option>
              <option value="2k">1440p QHD (2K)</option>
              <option value="4k">4K UHD</option>
              <option value="match-template">Match Stage ({config.exportResolution.toUpperCase()})</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[var(--studio-ink-muted)]">Frame Rate</span>
            <select
              data-testid="batch-fps-select"
              value={String(controller.fpsOverride)}
              onChange={(e) => {
                const v = e.target.value;
                controller.setFpsOverride(
                  v === 'match-template' ? 'match-template' : (Number(v) as ExportFps)
                );
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
            >
              <option value="24">24 fps Cinema</option>
              <option value="30">30 fps Standard</option>
              <option value="60">60 fps Smooth</option>
              <option value="match-template">Match Stage ({config.exportFps} fps)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[var(--studio-ink-muted)]">Clip Length</span>
            <select
              data-testid="batch-duration-select"
              value={controller.durationMode}
              onChange={(e) =>
                controller.setDurationMode(e.target.value as BatchExportDurationMode)
              }
              className="px-2.5 py-1.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
            >
              <option value="full">Full Track</option>
              <option value="preview-5s">First 5s (Quick Proof)</option>
              <option value="preview-15s">First 15s (Teaser)</option>
              <option value="preview-30s">First 30s (Social Cut)</option>
            </select>
          </label>
        </div>
      </div>

      {/* Section 2: Folder Upload & Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          void handleDrop(e);
        }}
        data-testid="batch-folder-dropzone"
        className={`rounded-xl border border-dashed p-3 transition-colors ${
          isDraggingOver
            ? 'bg-[var(--studio-accent)]/12 border-[var(--studio-accent)]'
            : 'bg-[var(--studio-panel)]/65 border-[var(--studio-border-strong)]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--studio-elevated)] border border-[var(--studio-border)] flex items-center justify-center shrink-0">
              <FolderUp className="w-4 h-4 text-[var(--studio-accent)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--studio-ink)]">
                Drop an Audio Folder or Select Tracks
              </div>
              <p className="text-[11px] text-[var(--studio-ink-muted)] mt-0.5">
                Supports MP3, WAV, FLAC, M4A, OGG, AAC &amp; AIFF. Non-audio folder assets are skipped automatically.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="batch-upload-folder-btn"
              onClick={() => folderInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FolderUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upload Audio Folder</span>
            </button>
            <button
              type="button"
              data-testid="batch-add-files-btn"
              onClick={() => filesInputRef.current?.click()}
              className={`${btnClass} inline-flex items-center gap-1.5`}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Files</span>
            </button>
            <button
              type="button"
              data-testid="batch-load-sample-folder-btn"
              onClick={() => {
                const added = controller.loadSampleFolder(currentSnapshot);
                if (added > 0) {
                  setLastUploadReport(
                    `Loaded ${added} tracks from VEXORA_Demo_Album/ with ${activeTemplateName} + ${activePalette.name}`
                  );
                }
              }}
              className={`${btnClass} inline-flex items-center gap-1.5`}
            >
              <FileAudio className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
              <span>Load Sample Folder (3)</span>
            </button>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-[var(--studio-border)]/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--studio-ink-muted)]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="batch-autostart-checkbox"
              checked={controller.autoStartOnUpload}
              onChange={(e) => controller.setAutoStartOnUpload(e.target.checked)}
              className="accent-[var(--studio-accent)]"
            />
            <span>Auto-start background processing immediately after folder upload</span>
          </label>
          {lastUploadReport && (
            <span className="font-mono text-[11px] text-[var(--studio-ink-secondary)]">
              {lastUploadReport}
            </span>
          )}
        </div>
      </div>

      {/* Section 3: Background Queue Controls & Aggregate Progress */}
      <div className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-[var(--studio-ink)]">
                Background Processing Queue
              </h3>
              <span
                className="font-mono text-[11px] text-[var(--studio-ink-muted)] tabular-nums"
                data-testid="batch-queue-stats"
              >
                · {summary.completed}/{summary.total} done · {summary.queued} queued
                {summary.failed > 0 ? ` · ${summary.failed} failed` : ''}
                {summary.totalOutputBytes > 0
                  ? ` · ${formatBatchBytes(summary.totalOutputBytes)}`
                  : ''}
              </span>
            </div>
            <p className="text-[11px] text-[var(--studio-ink-muted)] mt-0.5">
              You can close this modal at any time — queued renders continue in the background with a compact progress tracker.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!summary.isRunning ? (
              <button
                type="button"
                data-testid="batch-start-queue-btn"
                disabled={!hasQueued}
                onClick={controller.startQueue}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Start Background Queue</span>
              </button>
            ) : summary.isPaused ? (
              <button
                type="button"
                data-testid="batch-resume-queue-btn"
                onClick={controller.resumeQueue}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Resume Queue</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="batch-pause-queue-btn"
                onClick={controller.pauseQueue}
                className={`${btnClass} inline-flex items-center gap-1.5`}
              >
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause</span>
              </button>
            )}

            {summary.isRunning && (
              <button
                type="button"
                data-testid="batch-cancel-all-btn"
                onClick={controller.cancelAllPending}
                className={`${btnClass} inline-flex items-center gap-1.5 text-rose-400 hover:text-rose-300`}
              >
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Stop Queue</span>
              </button>
            )}

            <button
              type="button"
              data-testid="batch-download-all-zip-btn"
              disabled={!hasCompleted || controller.isPackingZip}
              onClick={() => void controller.downloadAllCompletedZip()}
              className={`${btnClass} inline-flex items-center gap-1.5`}
            >
              {controller.isPackingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <FolderArchive className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              )}
              <span>
                Download All{summary.completed > 1 ? ` (${summary.completed} .ZIP)` : ''}
              </span>
            </button>

            {hasFailedOrCancelled && (
              <button
                type="button"
                data-testid="batch-retry-failed-btn"
                onClick={controller.retryAllFailed}
                className={`${btnClass} inline-flex items-center gap-1.5`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry Stopped</span>
              </button>
            )}

            {hasCompleted && (
              <button
                type="button"
                data-testid="batch-clear-done-btn"
                onClick={controller.clearCompleted}
                className={btnClass}
              >
                Clear Done
              </button>
            )}

            {items.length > 0 && (
              <button
                type="button"
                data-testid="batch-clear-all-btn"
                onClick={controller.clearAll}
                className={btnClass}
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {/* Overall Progress Bar */}
        {items.length > 0 && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] mb-1">
              <span>
                {summary.activeJobTitle
                  ? `Processing: ${summary.activeJobTitle}`
                  : summary.completed === summary.total && summary.total > 0
                    ? 'All queued tracks completed'
                    : `Ready · ${workload.pendingCount} pending · ~${workload.totalFrames.toLocaleString()} frames`}
              </span>
              <span data-testid="batch-overall-progress-pct">{summary.overallProgressPct}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--studio-panel)] overflow-hidden border border-[var(--studio-border)]">
              <div
                className="h-full bg-[var(--studio-accent)] transition-all duration-200"
                style={{ width: `${summary.overallProgressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Section 4: Queue Items List */}
      <div className={cardClass} data-testid="batch-queue-list">
        {items.length === 0 ? (
          <div className="py-10 text-center space-y-2" data-testid="batch-queue-empty">
            <p className="text-xs font-medium text-[var(--studio-ink-secondary)]">
              No audio files queued yet
            </p>
            <p className="text-[11px] text-[var(--studio-ink-muted)] max-w-md mx-auto">
              Click <span className="text-[var(--studio-ink)]">Upload Audio Folder</span> to import an album or stem folder, or try{' '}
              <span className="text-[var(--studio-ink)]">Load Sample Folder (3)</span> to test background batch rendering with{' '}
              {activeTemplateName} &amp; {activePalette.name}.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--studio-border)] max-h-[320px] overflow-y-auto studio-scroll -mx-1 px-1">
            {items.map((job, idx) => {
              const active = isActiveBatchStatus(job.status);
              const isOutdatedLook =
                job.appliedTemplate.templateId !== currentSnapshot.templateId ||
                job.appliedTemplate.paletteId !== currentSnapshot.paletteId;

              return (
                <div
                  key={job.id}
                  data-testid={`batch-job-row-${idx}`}
                  data-job-status={job.status}
                  className="py-2.5 flex flex-col gap-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="font-mono text-[11px] text-[var(--studio-ink-muted)] tabular-nums w-5 text-right shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="text"
                            aria-label={`Track title for ${job.fileName}`}
                            value={job.trackTitle}
                            disabled={active}
                            onChange={(e) => controller.updateJobTitle(job.id, e.target.value)}
                            className="bg-transparent text-xs font-semibold text-[var(--studio-ink)] focus:bg-[var(--studio-panel)] focus:px-1.5 rounded border border-transparent focus:border-[var(--studio-accent)] outline-none truncate min-w-0 flex-1 disabled:opacity-80"
                          />
                          {renderStatusLabel(job)}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[var(--studio-ink-muted)] font-mono tabular-nums">
                          <span className="truncate max-w-[180px]" title={job.relativePath}>
                            {job.folderName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBatchBytes(job.fileSizeBytes)}</span>
                          {job.durationSec !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatSecShort(job.durationSec)}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-sans text-[var(--studio-ink-secondary)]">
                            <span
                              className="inline-flex h-2 w-6 rounded-sm overflow-hidden border border-[var(--studio-border)] shrink-0"
                              aria-hidden="true"
                            >
                              <span
                                className="flex-1"
                                style={{ backgroundColor: job.appliedTemplate.palette.background }}
                              />
                              <span
                                className="flex-1"
                                style={{ backgroundColor: job.appliedTemplate.palette.primary }}
                              />
                              <span
                                className="flex-1"
                                style={{ backgroundColor: job.appliedTemplate.palette.secondary }}
                              />
                            </span>
                            <span>
                              {job.appliedTemplate.templateName} / {job.appliedTemplate.paletteName}
                            </span>
                            {isOutdatedLook && !active && (
                              <span className="text-[10px] text-amber-400">(previous look)</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Row Controls */}
                    <div className="flex items-center gap-1 shrink-0">
                      {job.status === 'queued' && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => controller.moveJob(job.id, 'up')}
                            aria-label={`Move ${job.trackTitle} up`}
                            className="p-1.5 rounded-lg text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-panel)] disabled:opacity-35 transition-colors"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === items.length - 1}
                            onClick={() => controller.moveJob(job.id, 'down')}
                            aria-label={`Move ${job.trackTitle} down`}
                            className="p-1.5 rounded-lg text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-panel)] disabled:opacity-35 transition-colors"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}

                      {job.status === 'completed' && job.outputBlob && (
                        <button
                          type="button"
                          data-testid={`batch-download-job-${idx}`}
                          onClick={() => controller.downloadJob(job.id)}
                          aria-label={`Download rendered video for ${job.trackTitle}`}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" />
                          <span>
                            Download ({formatBatchBytes(job.outputBytes)})
                          </span>
                        </button>
                      )}

                      {(job.status === 'failed' || job.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => controller.retryJob(job.id)}
                          aria-label={`Retry ${job.trackTitle}`}
                          className={`${btnClass} inline-flex items-center gap-1`}
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => controller.removeJob(job.id)}
                        aria-label={`Remove ${job.trackTitle} from batch queue`}
                        className="p-1.5 rounded-lg text-[var(--studio-ink-muted)] hover:text-rose-400 hover:bg-[var(--studio-panel)] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Per-item Progress Bar or Error Detail */}
                  {(active || job.status === 'completed' || job.errorMessage) && (
                    <div className="pl-7 space-y-1">
                      <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                        <span className={job.errorMessage ? 'text-rose-400' : ''}>
                          {job.errorMessage || job.phaseLabel}
                        </span>
                        <span>{job.progressPct}%</span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-[var(--studio-panel)] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-150 ${
                            job.status === 'completed'
                              ? 'bg-emerald-400'
                              : job.status === 'failed'
                                ? 'bg-rose-400'
                                : 'bg-[var(--studio-accent)]'
                          }`}
                          style={{ width: `${job.progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

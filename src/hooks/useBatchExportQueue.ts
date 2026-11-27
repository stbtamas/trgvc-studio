import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ExportFps, ExportResolutionId } from '../types';
import {
  applyTemplateSnapshotToBatchItems,
  computeBatchQueueSummary,
  isActiveBatchStatus,
  partitionBatchAudioCandidates,
  reorderBatchItem,
  selectNextRunnableBatchItem,
  type BatchExportDurationMode,
  type BatchExportFormatId,
  type BatchExportJobItem,
  type BatchQueueSummary,
  type BatchTemplateSnapshot,
} from '../utils/batchExportQueue';
import {
  createSampleBatchAudioFolderFiles,
  renderBatchExportJob,
  type BatchDiscoveredFile,
} from '../utils/batchExportRunner';
import { createBrowserZipBytes } from '../utils/photoEditorEngine';

export interface UseBatchExportQueueOptions {
  backgroundImage: HTMLImageElement | null;
  defaultArtistName: string;
  onNotify?: (message: string) => void;
}

export interface BatchExportController {
  items: BatchExportJobItem[];
  summary: BatchQueueSummary;
  format: BatchExportFormatId;
  setFormat: (format: BatchExportFormatId) => void;
  resolutionOverride: ExportResolutionId | 'match-template';
  setResolutionOverride: (res: ExportResolutionId | 'match-template') => void;
  fpsOverride: ExportFps | 'match-template';
  setFpsOverride: (fps: ExportFps | 'match-template') => void;
  durationMode: BatchExportDurationMode;
  setDurationMode: (mode: BatchExportDurationMode) => void;
  autoStartOnUpload: boolean;
  setAutoStartOnUpload: (enabled: boolean) => void;
  addFolderFiles: (
    discovered: BatchDiscoveredFile[],
    snapshot: BatchTemplateSnapshot,
    autoStartOverride?: boolean
  ) => { added: number; skippedNonAudio: number; skippedDuplicates: number };
  loadSampleFolder: (snapshot: BatchTemplateSnapshot) => number;
  applyActiveTemplateToAll: (
    snapshot: BatchTemplateSnapshot,
    requeueCompleted?: boolean
  ) => number;
  startQueue: () => void;
  pauseQueue: () => void;
  resumeQueue: () => void;
  cancelActiveJob: () => void;
  cancelAllPending: () => void;
  retryJob: (id: string) => void;
  retryAllFailed: () => void;
  removeJob: (id: string) => void;
  clearCompleted: () => void;
  clearAll: () => void;
  moveJob: (id: string, direction: 'up' | 'down') => void;
  updateJobTitle: (id: string, nextTitle: string) => void;
  downloadJob: (id: string) => void;
  downloadAllCompletedZip: () => Promise<void>;
  isPackingZip: boolean;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Lifted background Batch Export queue controller.
 * Mount at the App root so closing StudioProToolsModal allows queued audio renders
 * to continue seamlessly in the background.
 */
export function useBatchExportQueue({
  backgroundImage,
  defaultArtistName,
  onNotify,
}: UseBatchExportQueueOptions): BatchExportController {
  const [items, setItems] = useState<BatchExportJobItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [format, setFormat] = useState<BatchExportFormatId>('mp4-h264');
  const [resolutionOverride, setResolutionOverride] = useState<
    ExportResolutionId | 'match-template'
  >('hd');
  const [fpsOverride, setFpsOverride] = useState<ExportFps | 'match-template'>(30);
  const [durationMode, setDurationMode] = useState<BatchExportDurationMode>('full');
  const [autoStartOnUpload, setAutoStartOnUpload] = useState<boolean>(false);
  const [isPackingZip, setIsPackingZip] = useState<boolean>(false);

  const itemsRef = useRef<BatchExportJobItem[]>(items);
  itemsRef.current = items;

  const isRunningRef = useRef(isRunning);
  isRunningRef.current = isRunning;

  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;

  const pauseResolversRef = useRef<Array<() => void>>([]);
  const activeAbortRef = useRef<AbortController | null>(null);
  const workerLoopActiveRef = useRef(false);

  const formatRef = useRef(format);
  formatRef.current = format;
  const resolutionRef = useRef(resolutionOverride);
  resolutionRef.current = resolutionOverride;
  const fpsRef = useRef(fpsOverride);
  fpsRef.current = fpsOverride;
  const durationModeRef = useRef(durationMode);
  durationModeRef.current = durationMode;
  const bgImageRef = useRef(backgroundImage);
  bgImageRef.current = backgroundImage;
  const notifyRef = useRef(onNotify);
  notifyRef.current = onNotify;

  const releasePauseWaiters = useCallback(() => {
    const waiters = pauseResolversRef.current.splice(0);
    for (const resolve of waiters) {
      resolve();
    }
  }, []);

  const waitWhilePaused = useCallback(async () => {
    while (isPausedRef.current && isRunningRef.current) {
      await new Promise<void>((resolve) => {
        pauseResolversRef.current.push(resolve);
      });
    }
  }, []);

  const updateJob = useCallback(
    (id: string, updater: (job: BatchExportJobItem) => BatchExportJobItem) => {
      setItems((prev) => prev.map((item) => (item.id === id ? updater(item) : item)));
    },
    []
  );

  const runBackgroundLoop = useCallback(async () => {
    if (workerLoopActiveRef.current) return;
    workerLoopActiveRef.current = true;
    setIsRunning(true);
    isRunningRef.current = true;

    let completedInRun = 0;

    try {
      while (isRunningRef.current) {
        await waitWhilePaused();
        if (!isRunningRef.current) break;

        const nextJob = selectNextRunnableBatchItem(itemsRef.current);
        if (!nextJob) {
          break;
        }

        const controller = new AbortController();
        activeAbortRef.current = controller;

        updateJob(nextJob.id, (job) => ({
          ...job,
          status: 'decoding',
          progressPct: 2,
          phaseLabel: 'Starting background worker...',
          errorMessage: null,
          startedAtMs: Date.now(),
        }));

        try {
          const result = await renderBatchExportJob({
            job: nextJob,
            format: formatRef.current,
            resolutionOverride: resolutionRef.current,
            fpsOverride: fpsRef.current,
            durationMode: durationModeRef.current,
            backgroundImage: bgImageRef.current,
            signal: controller.signal,
            waitWhilePaused,
            onProgress: (update) => {
              updateJob(nextJob.id, (job) => ({
                ...job,
                status: update.status,
                progressPct: update.progressPct,
                phaseLabel: update.phaseLabel,
                durationSec: update.durationSec ?? job.durationSec,
              }));
            },
          });

          const outputUrl = URL.createObjectURL(result.blob);
          completedInRun += 1;

          updateJob(nextJob.id, (job) => {
            if (job.outputUrl) {
              URL.revokeObjectURL(job.outputUrl);
            }
            return {
              ...job,
              status: 'completed',
              progressPct: 100,
              phaseLabel: `Ready · ${result.encoderLabel}`,
              durationSec: result.durationSec,
              outputBlob: result.blob,
              outputUrl,
              outputFileName: result.fileName,
              outputBytes: result.blob.size,
              outputMimeType: result.mimeType,
              encoderLabel: result.encoderLabel,
              errorMessage: null,
              completedAtMs: Date.now(),
            };
          });
        } catch (err) {
          const isAbort =
            (err instanceof DOMException && err.name === 'AbortError') ||
            controller.signal.aborted;
          updateJob(nextJob.id, (job) => ({
            ...job,
            status: isAbort ? 'cancelled' : 'failed',
            progressPct: isAbort ? 0 : job.progressPct,
            phaseLabel: isAbort ? 'Cancelled' : 'Export failed',
            errorMessage: isAbort
              ? null
              : err instanceof Error
                ? err.message
                : 'Unexpected render failure',
            completedAtMs: Date.now(),
          }));
        } finally {
          if (activeAbortRef.current === controller) {
            activeAbortRef.current = null;
          }
        }
      }
    } finally {
      workerLoopActiveRef.current = false;
      setIsRunning(false);
      isRunningRef.current = false;
      setIsPaused(false);
      isPausedRef.current = false;
      releasePauseWaiters();
      if (completedInRun > 0) {
        notifyRef.current?.(
          `Batch Export finished ${completedInRun} track${completedInRun > 1 ? 's' : ''}`
        );
      }
    }
  }, [releasePauseWaiters, updateJob, waitWhilePaused]);

  const startQueue = useCallback(() => {
    if (isPausedRef.current) {
      setIsPaused(false);
      isPausedRef.current = false;
      releasePauseWaiters();
    }
    const hasQueued = itemsRef.current.some((item) => item.status === 'queued');
    if (!hasQueued) {
      notifyRef.current?.('No queued audio tracks waiting to render');
      return;
    }
    void runBackgroundLoop();
  }, [releasePauseWaiters, runBackgroundLoop]);

  const pauseQueue = useCallback(() => {
    if (!isRunningRef.current) return;
    setIsPaused(true);
    isPausedRef.current = true;
    notifyRef.current?.('Batch Export paused');
  }, []);

  const resumeQueue = useCallback(() => {
    if (!isRunningRef.current) {
      startQueue();
      return;
    }
    setIsPaused(false);
    isPausedRef.current = false;
    releasePauseWaiters();
    notifyRef.current?.('Batch Export resumed');
  }, [releasePauseWaiters, startQueue]);

  const cancelActiveJob = useCallback(() => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      releasePauseWaiters();
      notifyRef.current?.('Cancelled active batch track');
    }
  }, [releasePauseWaiters]);

  const cancelAllPending = useCallback(() => {
    isRunningRef.current = false;
    setIsRunning(false);
    isPausedRef.current = false;
    setIsPaused(false);
    releasePauseWaiters();
    activeAbortRef.current?.abort();
    setItems((prev) =>
      prev.map((item) =>
        item.status === 'queued' || isActiveBatchStatus(item.status)
          ? {
              ...item,
              status: 'cancelled',
              progressPct: 0,
              phaseLabel: 'Cancelled',
              errorMessage: null,
            }
          : item
      )
    );
    notifyRef.current?.('Cancelled all pending batch exports');
  }, [releasePauseWaiters]);

  const addFolderFiles = useCallback(
    (
      discovered: BatchDiscoveredFile[],
      snapshot: BatchTemplateSnapshot,
      autoStartOverride?: boolean
    ) => {
      const existingKeys = new Set(
        itemsRef.current.map((item) => `${item.relativePath.toLowerCase()}::${item.fileSizeBytes}`)
      );

      const descriptors = discovered.map((d) => ({
        file: d.file,
        name: d.file.name,
        relativePath: d.relativePath || d.file.name,
        size: d.file.size,
        type: d.file.type,
      }));

      const partitioned = partitionBatchAudioCandidates(descriptors, existingKeys);
      const now = Date.now();
      const created: BatchExportJobItem[] = partitioned.accepted.map((entry, idx) => ({
        id: `batch-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        file: entry.source.file,
        fileName: entry.source.file.name,
        relativePath: entry.relativePath,
        folderName: entry.folderName,
        trackTitle: entry.trackTitle,
        artistName: defaultArtistName || 'TRGVC',
        fileSizeBytes: entry.source.size,
        durationSec: null,
        status: 'queued',
        progressPct: 0,
        phaseLabel: `Queued · ${snapshot.templateName}`,
        appliedTemplate: snapshot,
        outputBlob: null,
        outputUrl: null,
        outputFileName: null,
        outputBytes: 0,
        outputMimeType: null,
        encoderLabel: null,
        errorMessage: null,
        addedAtMs: now + idx,
        startedAtMs: null,
        completedAtMs: null,
      }));

      if (created.length > 0) {
        setItems((prev) => {
          const next = [...prev, ...created];
          itemsRef.current = next;
          return next;
        });

        const shouldAutoStart = autoStartOverride ?? autoStartOnUpload;
        if (shouldAutoStart) {
          window.setTimeout(() => {
            void runBackgroundLoop();
          }, 0);
        }
      }

      return {
        added: created.length,
        skippedNonAudio: partitioned.skippedNonAudio,
        skippedDuplicates: partitioned.skippedDuplicates,
      };
    },
    [autoStartOnUpload, defaultArtistName, runBackgroundLoop]
  );

  const loadSampleFolder = useCallback(
    (snapshot: BatchTemplateSnapshot) => {
      const sampleFiles = createSampleBatchAudioFolderFiles();
      const res = addFolderFiles(sampleFiles, snapshot, false);
      if (res.added > 0) {
        notifyRef.current?.(
          `Loaded ${res.added} sample folder track${res.added > 1 ? 's' : ''} with ${snapshot.templateName} & ${snapshot.paletteName}`
        );
      } else {
        notifyRef.current?.('Sample folder tracks are already in the batch queue');
      }
      return res.added;
    },
    [addFolderFiles]
  );

  const applyActiveTemplateToAll = useCallback(
    (snapshot: BatchTemplateSnapshot, requeueCompleted = false) => {
      const result = applyTemplateSnapshotToBatchItems(
        itemsRef.current,
        snapshot,
        'all',
        requeueCompleted
      );
      setItems(result.items);
      itemsRef.current = result.items;
      if (result.updatedCount > 0) {
        notifyRef.current?.(
          `Applied ${snapshot.templateName} + ${snapshot.paletteName} to ${result.updatedCount} track${result.updatedCount > 1 ? 's' : ''}`
        );
      }
      return result.updatedCount;
    },
    []
  );

  const retryJob = useCallback(
    (id: string) => {
      updateJob(id, (job) => ({
        ...job,
        status: 'queued',
        progressPct: 0,
        phaseLabel: `Queued · ${job.appliedTemplate.templateName}`,
        errorMessage: null,
      }));
      if (isRunningRef.current && !isPausedRef.current) {
        void runBackgroundLoop();
      }
    },
    [runBackgroundLoop, updateJob]
  );

  const retryAllFailed = useCallback(() => {
    setItems((prev) =>
      prev.map((job) =>
        job.status === 'failed' || job.status === 'cancelled'
          ? {
              ...job,
              status: 'queued',
              progressPct: 0,
              phaseLabel: `Queued · ${job.appliedTemplate.templateName}`,
              errorMessage: null,
            }
          : job
      )
    );
  }, []);

  const removeJob = useCallback((id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target && isActiveBatchStatus(target.status)) {
        activeAbortRef.current?.abort();
      }
      if (target?.outputUrl) {
        URL.revokeObjectURL(target.outputUrl);
      }
      const next = prev.filter((item) => item.id !== id);
      itemsRef.current = next;
      return next;
    });
  }, []);

  const clearCompleted = useCallback(() => {
    setItems((prev) => {
      const next: BatchExportJobItem[] = [];
      for (const item of prev) {
        if (item.status === 'completed' || item.status === 'cancelled') {
          if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
        } else {
          next.push(item);
        }
      }
      itemsRef.current = next;
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    isRunningRef.current = false;
    setIsRunning(false);
    isPausedRef.current = false;
    setIsPaused(false);
    releasePauseWaiters();
    activeAbortRef.current?.abort();
    for (const item of itemsRef.current) {
      if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
    }
    itemsRef.current = [];
    setItems([]);
  }, [releasePauseWaiters]);

  const moveJob = useCallback((id: string, direction: 'up' | 'down') => {
    setItems((prev) => {
      const next = reorderBatchItem(prev, id, direction);
      itemsRef.current = next;
      return next;
    });
  }, []);

  const updateJobTitle = useCallback(
    (id: string, nextTitle: string) => {
      updateJob(id, (job) => ({
        ...job,
        trackTitle: nextTitle,
      }));
    },
    [updateJob]
  );

  const downloadJob = useCallback((id: string) => {
    const job = itemsRef.current.find((item) => item.id === id);
    if (!job || !job.outputBlob || !job.outputFileName) return;
    triggerBlobDownload(job.outputBlob, job.outputFileName);
  }, []);

  const downloadAllCompletedZip = useCallback(async () => {
    const completed = itemsRef.current.filter(
      (item) => item.status === 'completed' && item.outputBlob && item.outputFileName
    );
    if (completed.length === 0) {
      notifyRef.current?.('No completed batch videos ready to download yet');
      return;
    }

    if (completed.length === 1 && completed[0].outputBlob && completed[0].outputFileName) {
      triggerBlobDownload(completed[0].outputBlob, completed[0].outputFileName);
      notifyRef.current?.(`Downloaded ${completed[0].outputFileName}`);
      return;
    }

    setIsPackingZip(true);
    try {
      const entries: Array<{ name: string; data: Uint8Array }> = [];
      const usedNames = new Set<string>();
      for (const job of completed) {
        const baseName = job.outputFileName || `${job.trackTitle}.mp4`;
        let uniqueName = baseName;
        let suffix = 2;
        while (usedNames.has(uniqueName.toLowerCase())) {
          const dotIdx = baseName.lastIndexOf('.');
          uniqueName =
            dotIdx > 0
              ? `${baseName.slice(0, dotIdx)}-${suffix}${baseName.slice(dotIdx)}`
              : `${baseName}-${suffix}`;
          suffix += 1;
        }
        usedNames.add(uniqueName.toLowerCase());
        const bytes = new Uint8Array(await job.outputBlob!.arrayBuffer());
        entries.push({ name: uniqueName, data: bytes });
      }
      const zipBytes = createBrowserZipBytes(entries);
      const zipBlob = new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(zipBlob, `vexora-batch-export-${stamp}.zip`);
      notifyRef.current?.(
        `Downloaded ZIP archive with ${completed.length} rendered visualizer videos`
      );
    } finally {
      setIsPackingZip(false);
    }
  }, []);

  // Revoke any remaining blob URLs on unmount
  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
      for (const item of itemsRef.current) {
        if (item.outputUrl) {
          URL.revokeObjectURL(item.outputUrl);
        }
      }
    };
  }, []);

  const summary = useMemo(
    () => computeBatchQueueSummary(items, isRunning, isPaused),
    [items, isRunning, isPaused]
  );

  return {
    items,
    summary,
    format,
    setFormat,
    resolutionOverride,
    setResolutionOverride,
    fpsOverride,
    setFpsOverride,
    durationMode,
    setDurationMode,
    autoStartOnUpload,
    setAutoStartOnUpload,
    addFolderFiles,
    loadSampleFolder,
    applyActiveTemplateToAll,
    startQueue,
    pauseQueue,
    resumeQueue,
    cancelActiveJob,
    cancelAllPending,
    retryJob,
    retryAllFailed,
    removeJob,
    clearCompleted,
    clearAll,
    moveJob,
    updateJobTitle,
    downloadJob,
    downloadAllCompletedZip,
    isPackingZip,
  };
}

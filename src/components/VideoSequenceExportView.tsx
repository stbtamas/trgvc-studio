import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  Flame,
  Layers,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { ExportResolutionId } from '../types';
import { EXPORT_RESOLUTIONS } from '../utils/exportResolution';
import { formatElapsedClock } from '../utils/exportEta';
import { formatExportFileSize, type ExportCapabilities } from '../utils/hevcExport';
import {
  MEMORY_GUARD_SENSITIVITY_ORDER,
  MEMORY_GUARD_SENSITIVITY_PROFILES,
  type GpuUtilizationMode,
  type MemoryGuardSensitivity,
  type ServerSystemMemorySnapshot,
} from '../utils/exportResourceGuard';
import {
  getVideoEditorFormatSpec,
  getVideoEditorGpuEncoderLabel,
  VIDEO_EDITOR_FORMATS,
  type VideoEditorFormatId,
  type VideoEditorGpuBackend,
} from '../utils/videoEditorPro200';
import {
  mapVideoEditorDimensionsToResolutionId,
  resolveVideoEditorDimensionsForTier,
  summarizeVideoSequenceForExportModal,
  type VideoEditorExportJob,
} from '../utils/videoEditorExportBridge';

interface VideoSequenceExportViewProps {
  job: VideoEditorExportJob;
  capabilities: ExportCapabilities | null;
  exportGpuAcceleration: boolean;
  onChangeGpuAcceleration: (enabled: boolean) => void;
  gpuUtilizationMode: GpuUtilizationMode;
  onChangeGpuUtilizationMode: (mode: GpuUtilizationMode) => void;
  guardSensitivity: MemoryGuardSensitivity;
  onChangeGuardSensitivity: (level: MemoryGuardSensitivity) => void;
  serverMemory: ServerSystemMemorySnapshot | null;
  onSwitchToAudioVisualizer: () => void;
  onClose: () => void;
  onExportingChange?: (isExporting: boolean) => void;
}

const SEQUENCE_FPS_OPTIONS = [24, 30, 60] as const;

export function VideoSequenceExportView({
  job,
  capabilities,
  exportGpuAcceleration,
  onChangeGpuAcceleration,
  gpuUtilizationMode,
  onChangeGpuUtilizationMode,
  guardSensitivity,
  onChangeGuardSensitivity,
  serverMemory,
  onSwitchToAudioVisualizer,
  onClose,
  onExportingChange,
}: VideoSequenceExportViewProps) {
  const [formatId, setFormatId] = useState<VideoEditorFormatId>(job.exportOptions.formatId);
  const [resolutionId, setResolutionId] = useState<ExportResolutionId>(() =>
    mapVideoEditorDimensionsToResolutionId(job.exportOptions.width, job.exportOptions.height)
  );
  const [fps, setFps] = useState<24 | 25 | 30 | 50 | 60>(job.exportOptions.fps);
  const [bitrateMbps, setBitrateMbps] = useState<number>(job.exportOptions.bitrateMbps);
  const [replaceWithStudioAudio, setReplaceWithStudioAudio] = useState<boolean>(
    Boolean(job.exportOptions.replaceWithStudioAudio && job.studioAudioBlob)
  );

  const [status, setStatus] = useState<'idle' | 'preparing' | 'encoding' | 'done' | 'error'>('idle');
  const [progressPct, setProgressPct] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<{
    url: string;
    filename: string;
    sizeBytes: number;
    encoderName: string;
    backend: string;
    elapsedSec: number;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const startMsRef = useRef<number>(0);
  const resultUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setFormatId(job.exportOptions.formatId);
    setResolutionId(
      mapVideoEditorDimensionsToResolutionId(job.exportOptions.width, job.exportOptions.height)
    );
    setFps(job.exportOptions.fps);
    setBitrateMbps(job.exportOptions.bitrateMbps);
    setReplaceWithStudioAudio(
      Boolean(job.exportOptions.replaceWithStudioAudio && job.studioAudioBlob)
    );
  }, [job.id]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
      }
    };
  }, []);

  const isBusy = status === 'preparing' || status === 'encoding';
  useEffect(() => {
    onExportingChange?.(isBusy);
  }, [isBusy, onExportingChange]);

  useEffect(() => {
    if (!isBusy) return;
    const timer = window.setInterval(() => {
      if (startMsRef.current > 0) {
        const elapsed = Math.max(0, (performance.now() - startMsRef.current) / 1000);
        setElapsedSec(elapsed);
        if (status === 'encoding') {
          setProgressPct((prev) => Math.min(94, Math.max(prev, Math.round(14 + (1 - Math.exp(-elapsed / 12)) * 80))));
        }
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [isBusy, status]);

  const summary = useMemo(() => summarizeVideoSequenceForExportModal(job), [job]);
  const formatSpec = getVideoEditorFormatSpec(formatId);
  const targetDims = useMemo(
    () => resolveVideoEditorDimensionsForTier(resolutionId, job.transform.targetAspect),
    [resolutionId, job.transform.targetAspect]
  );

  const isCpuOnlyFormat =
    formatId === 'webm-vp9' || formatId === 'mov-prores' || formatId === 'gif-hq';
  const activeBackend: VideoEditorGpuBackend =
    exportGpuAcceleration && !isCpuOnlyFormat && capabilities?.gpuAvailable
      ? (capabilities.activeBackend as VideoEditorGpuBackend)
      : 'cpu';
  const expectedEncoderLabel = getVideoEditorGpuEncoderLabel(formatId, activeBackend);
  const activeGuardProfile = MEMORY_GUARD_SENSITIVITY_PROFILES[guardSensitivity];

  const safeSlug =
    (job.sequenceName || 'sequence-01')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'sequence-01';
  const outputFilename = `${safeSlug}-${resolutionId}-${fps}fps.${formatSpec.extension}`;

  const handleCancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus('idle');
    setProgressPct(0);
    setStatusMessage('');
  };

  const handleStartSequenceExport = async () => {
    if (isBusy) return;
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
    setErrorMessage(null);
    setStatus('preparing');
    setProgressPct(6);
    setElapsedSec(0);
    setStatusMessage('Preparing zero-copy sequence sources for GPU pipeline...');
    startMsRef.current = performance.now();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const formData = new FormData();
      const mediaIds: Array<string | null> = [];
      let attachedFileCount = 0;

      for (let i = 0; i < job.assets.length; i++) {
        const asset = job.assets[i];
        if (asset.serverMediaId) {
          mediaIds.push(asset.serverMediaId);
        } else {
          mediaIds.push(null);
          if (asset.file) {
            formData.append('videos', asset.file, asset.file.name || asset.name);
            attachedFileCount += 1;
          }
        }
      }

      const hasAnyZeroCopy = mediaIds.some(Boolean);
      if (!hasAnyZeroCopy && attachedFileCount === 0 && job.captureDemoBlob) {
        setStatusMessage('Capturing sequence preview source for hardware encode...');
        const demoBlob = await job.captureDemoBlob();
        if (controller.signal.aborted) return;
        formData.append('videos', demoBlob, `${safeSlug}-source.webm`);
      }

      if (replaceWithStudioAudio && job.studioAudioBlob) {
        formData.append('audio', job.studioAudioBlob, 'studio-master-audio.wav');
      }

      const manifest = {
        clips: job.clips,
        mediaIds,
        grade: job.grade,
        transform: job.transform,
        exportOptions: {
          ...job.exportOptions,
          formatId,
          width: targetDims.width,
          height: targetDims.height,
          fps,
          bitrateMbps,
          replaceWithStudioAudio: Boolean(replaceWithStudioAudio && job.studioAudioBlob),
        },
        filename: safeSlug,
        gpuAcceleration: exportGpuAcceleration,
        gpuUtilizationMode,
      };
      formData.append('manifest', JSON.stringify(manifest));

      setStatus('encoding');
      setProgressPct(16);
      setStatusMessage(
        exportGpuAcceleration && !isCpuOnlyFormat
          ? `Encoding ${summary.clipCount} clip${summary.clipCount === 1 ? '' : 's'} with ${expectedEncoderLabel} (${gpuUtilizationMode === 'max-gpu' ? 'Max GPU Turbo 100%' : 'Balanced'})...`
          : `Encoding ${summary.clipCount} clip${summary.clipCount === 1 ? '' : 's'} (${formatSpec.shortLabel})...`
      );

      const response = await fetch('/api/video-editor/export', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        let message = `Video sequence export failed (${response.status}).`;
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) message = payload.error;
        } catch {
          // keep default message
        }
        throw new Error(message);
      }

      const encoderName =
        response.headers.get('X-Video-Encoder-Name') || expectedEncoderLabel;
      const backend =
        response.headers.get('X-Video-Encoder-Backend') || activeBackend;

      const blob = await response.blob();
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;
      const finalElapsed = Math.max(0.1, (performance.now() - startMsRef.current) / 1000);
      setElapsedSec(finalElapsed);
      setProgressPct(100);
      setResult({
        url,
        filename: outputFilename,
        sizeBytes: blob.size,
        encoderName,
        backend,
        elapsedSec: finalElapsed,
      });
      setStatus('done');
    } catch (err) {
      if (controller.signal.aborted) return;
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to export video sequence.'
      );
    } finally {
      abortRef.current = null;
    }
  };

  return (
    <div
      data-testid="video-sequence-export-view"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* WIDE 3-COLUMN VIDEO NLE GPU EXPORT CONSOLE */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden studio-scroll grid grid-cols-1 lg:grid-cols-12">
        {/* COLUMN 1: SEQUENCE OVERVIEW, FORMAT, RESOLUTION, FPS & BITRATE */}
        <div className="lg:col-span-4 p-4 space-y-3 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
          {/* Sequence Overview Card */}
          <div
            data-testid="video-sequence-summary-card"
            className="p-2.5 rounded-md bg-[#070a10] border border-[#2d8ceb]/40 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f5f5f8] min-w-0">
                <Layers className="w-3.5 h-3.5 text-[#2d8ceb] shrink-0" aria-hidden="true" />
                <span className="truncate">{summary.sequenceName}</span>
              </div>
              <span className="text-[10px] font-mono tabular-nums text-[#74b9ff] shrink-0">
                {formatElapsedClock(summary.totalDurationSec)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums">
              <div className="px-2 py-1 rounded bg-[#0c1018] border border-[rgba(234,241,255,0.08)]">
                <span className="block text-[#7e879c]">Clips</span>
                <span className="text-[#f5f5f8] font-semibold">{summary.clipCount}</span>
              </div>
              <div className="px-2 py-1 rounded bg-[#0c1018] border border-[rgba(234,241,255,0.08)]">
                <span className="block text-[#7e879c]">Tracks</span>
                <span className="text-[#f5f5f8] font-semibold">
                  {summary.videoTrackCount}V · {summary.pictureTrackCount}P · {summary.audioTrackCount}A
                </span>
              </div>
              <div className="px-2 py-1 rounded bg-[#0c1018] border border-[rgba(234,241,255,0.08)]">
                <span className="block text-[#7e879c]">Zero-Copy</span>
                <span className="text-emerald-300 font-semibold">
                  {summary.zeroCopySourceCount > 0 ? `${summary.zeroCopySourceCount} Disk` : 'Live'}
                </span>
              </div>
            </div>
            {summary.transitionNames.length > 0 && (
              <div className="text-[10px] text-[#9aa3b5] truncate">
                Transitions:{' '}
                <span className="text-[#74b9ff] font-medium">
                  {summary.transitionNames.join(', ')}
                </span>
              </div>
            )}
          </div>

          {/* Video Format & Codec Grid */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Video Format &amp; Codec
              </span>
              <span className="text-[10px] text-[#7c8599]">GPU Hardware Ready</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {VIDEO_EDITOR_FORMATS.slice(0, 8).map((fmt) => {
                const active = formatId === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    disabled={isBusy}
                    data-testid={`video-export-format-${fmt.id}`}
                    onClick={() => {
                      setFormatId(fmt.id);
                      setBitrateMbps(fmt.defaultBitrateMbps);
                    }}
                    className={`p-2 rounded-md border text-left transition-colors ${
                      active
                        ? 'bg-[#141c2b] border-[#2d8ceb] text-[#f5f5f8]'
                        : 'bg-[#07090e] border-[rgba(234,241,255,0.1)] text-[#a0a5b4] hover:border-[rgba(234,241,255,0.22)] hover:text-[#f5f5f8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11.5px] font-semibold text-[#f5f5f8] truncate">
                        {fmt.shortLabel}
                      </span>
                      <span className="text-[9.5px] font-mono text-[#74b9ff] uppercase shrink-0">
                        .{fmt.extension}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#8d96aa] mt-0.5 line-clamp-1">{fmt.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resolution + FPS + Bitrate */}
          <div className="space-y-2 pt-2 border-t border-[rgba(234,241,255,0.08)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Resolution
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#f5f5f8]">
                {targetDims.width}×{targetDims.height}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 bg-[#07090e] p-1 rounded-md border border-[rgba(234,241,255,0.1)]">
              {EXPORT_RESOLUTIONS.map((res) => {
                const active = resolutionId === res.id;
                return (
                  <button
                    key={res.id}
                    type="button"
                    disabled={isBusy}
                    data-testid={`video-export-res-${res.id}`}
                    onClick={() => setResolutionId(res.id)}
                    className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[#182233] text-[#f5f5f8] border border-[#2d8ceb]/70'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {res.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="space-y-1">
                <span className="block text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                  Frame Rate
                </span>
                <div className="grid grid-cols-3 gap-1 bg-[#07090e] p-0.5 rounded-md border border-[rgba(234,241,255,0.1)]">
                  {SEQUENCE_FPS_OPTIONS.map((f) => {
                    const active = fps === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        disabled={isBusy}
                        onClick={() => setFps(f)}
                        className={`py-1 rounded text-[10.5px] font-mono tabular-nums font-medium ${
                          active
                            ? 'bg-[#182233] text-[#f5f5f8] border border-[#2d8ceb]/70'
                            : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                        }`}
                      >
                        {f}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono">
                  <span className="uppercase tracking-wider text-[#9aa3b5]">Bitrate</span>
                  <span className="text-[#74b9ff] tabular-nums">{bitrateMbps} Mbps</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={120}
                  step={2}
                  disabled={isBusy}
                  value={bitrateMbps}
                  onChange={(e) => setBitrateMbps(Number(e.target.value))}
                  aria-label="Target video bitrate in Mbps"
                  className="w-full accent-[#2d8ceb] cursor-pointer mt-1.5"
                />
              </div>
            </div>

            {job.studioAudioBlob && formatSpec.supportsAudio && (
              <label className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#cbd3e3] cursor-pointer">
                <span>Replace video audio with Audio Studio track</span>
                <input
                  type="checkbox"
                  disabled={isBusy}
                  checked={replaceWithStudioAudio}
                  onChange={(e) => setReplaceWithStudioAudio(e.target.checked)}
                  className="accent-[#2d8ceb]"
                />
              </label>
            )}
          </div>
        </div>

        {/* COLUMN 2: GPU HARDWARE ENGINE (100% MAX TURBO) & RAM MEMORY GUARD */}
        <div className="lg:col-span-4 p-4 space-y-3 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
          {/* GPU Hardware Encoder Card */}
          <div
            data-testid="video-export-gpu-card"
            className="p-3 rounded-md border border-[rgba(234,241,255,0.12)] bg-[#07090e] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f5f5f8]">
                <Cpu className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                <span>GPU Hardware Encoding</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={exportGpuAcceleration && !isCpuOnlyFormat}
                disabled={isBusy || isCpuOnlyFormat}
                data-testid="video-export-gpu-toggle"
                onClick={() => onChangeGpuAcceleration(!exportGpuAcceleration)}
                className={`px-2.5 py-0.5 rounded text-[10.5px] font-semibold border transition-colors ${
                  exportGpuAcceleration && !isCpuOnlyFormat
                    ? 'bg-[#00d8ff]/15 border-[#00d8ff]/60 text-[#00d8ff]'
                    : 'bg-[#121620] border-[rgba(234,241,255,0.14)] text-[#9aa3b5]'
                }`}
              >
                {isCpuOnlyFormat ? 'CPU Format' : exportGpuAcceleration ? 'GPU ON' : 'CPU Only'}
              </button>
            </div>

            <div className="px-2.5 py-1.5 rounded bg-[#0b0f18] border border-[rgba(234,241,255,0.08)] flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#8d96aa]">Active Encoder</span>
              <span
                data-testid="video-export-encoder-label"
                className="font-mono text-[#00d8ff] font-medium truncate"
              >
                {expectedEncoderLabel}
              </span>
            </div>

            {/* GPU Utilization Selector: Balanced vs Max GPU Turbo (100%) */}
            {!isCpuOnlyFormat && (
              <div className="space-y-1.5 pt-1 border-t border-[rgba(234,241,255,0.08)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#d6dff2]">
                    <Flame className="w-3 h-3 text-amber-400" aria-hidden="true" />
                    <span>GPU Utilization Target</span>
                  </span>
                  <span className="text-[10px] font-mono text-amber-300">
                    {gpuUtilizationMode === 'max-gpu' ? 'Up to 100% GPU' : '~50% Balanced'}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="GPU Utilization Target"
                  className="grid grid-cols-2 gap-1 bg-[#05070c] p-0.5 rounded border border-[rgba(234,241,255,0.12)]"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={gpuUtilizationMode === 'balanced'}
                    disabled={isBusy}
                    data-testid="export-gpu-util-balanced"
                    onClick={() => onChangeGpuUtilizationMode('balanced')}
                    className={`py-1 px-2 rounded text-[10.5px] font-medium transition-colors ${
                      gpuUtilizationMode === 'balanced'
                        ? 'bg-[#172133] text-[#8cecff] border border-[#00d8ff]/50'
                        : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    Balanced (~50%)
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={gpuUtilizationMode === 'max-gpu'}
                    disabled={isBusy}
                    data-testid="export-gpu-util-max-gpu"
                    onClick={() => onChangeGpuUtilizationMode('max-gpu')}
                    className={`py-1 px-2 rounded text-[10.5px] font-semibold transition-colors ${
                      gpuUtilizationMode === 'max-gpu'
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-400/60'
                        : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    Max GPU Turbo (100%)
                  </button>
                </div>
                <p className="text-[10px] text-[#8d96aa] leading-snug">
                  {gpuUtilizationMode === 'max-gpu'
                    ? 'Full GPU decode (-hwaccel auto), parallel multi-segment NVENC/AMF/QSV sessions, and 32-surface lookahead for maximum render speed.'
                    : 'Single hardware encode pass with lighter GPU queue depth for quiet multitasking.'}
                </p>
              </div>
            )}
          </div>

          {/* RAM & GPU Memory Guard Card */}
          <div
            data-testid="export-memory-guard-card"
            className="p-3 rounded-md border border-emerald-400/25 bg-emerald-500/[0.045] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f5f5f8]">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>RAM &amp; GPU Memory Guard</span>
              </div>
              <span className="text-[10px] font-mono tabular-nums text-emerald-300">
                Zero-Copy Streaming
              </span>
            </div>

            <div
              className="grid grid-cols-3 gap-1 bg-[#070a10] p-0.5 rounded border border-[rgba(234,241,255,0.12)]"
              role="radiogroup"
              aria-label="RAM and GPU Memory Guard sensitivity"
            >
              {MEMORY_GUARD_SENSITIVITY_ORDER.map((level) => {
                const prof = MEMORY_GUARD_SENSITIVITY_PROFILES[level];
                const active = guardSensitivity === level;
                return (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isBusy}
                    data-testid={`export-guard-sensitivity-${level}`}
                    onClick={() => onChangeGuardSensitivity(level)}
                    className={`py-1 px-1.5 rounded text-[10.5px] font-medium transition-colors ${
                      active
                        ? level === 'aggressive'
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/55'
                          : level === 'standard'
                            ? 'bg-[#00d8ff]/15 text-[#8cecff] border border-[#00d8ff]/50'
                            : 'bg-amber-500/15 text-amber-200 border border-amber-400/45'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {prof.label}
                  </button>
                );
              })}
            </div>

            <p className="text-[10px] text-[#9aa3b5] leading-snug">
              {activeGuardProfile.description}
            </p>

            {serverMemory && (
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                  <span className="text-[#c5cde0]">
                    PC RAM: {(serverMemory.usedMb / 1024).toFixed(1)} /{' '}
                    {(serverMemory.totalMb / 1024).toFixed(1)} GB (
                    {Math.round(serverMemory.usedRatio * 100)}%)
                  </span>
                  <span className="text-emerald-300">
                    {(serverMemory.freeMb / 1024).toFixed(1)} GB free
                  </span>
                </div>
                <div className="relative h-1.5 w-full rounded-full bg-[#090d14] border border-[rgba(234,241,255,0.1)] overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(4, Math.round(serverMemory.usedRatio * 100)))}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* COLUMN 3: LIVE GPU RENDER MONITOR */}
        <div className="lg:col-span-4 p-4 space-y-3 bg-[#090c12] lg:overflow-y-auto studio-scroll flex flex-col">
          <div className="grid grid-cols-3 gap-2 p-2.5 rounded-md bg-[#06080d] border border-[rgba(234,241,255,0.12)] shrink-0">
            <div>
              <span className="block text-[9.5px] font-mono uppercase text-[#8d96aa]">Runtime</span>
              <span className="block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8]">
                {formatElapsedClock(summary.totalDurationSec)}
              </span>
              <span className="block text-[10px] text-[#7e879c]">
                {summary.clipCount} clip{summary.clipCount === 1 ? '' : 's'}
              </span>
            </div>
            <div className="border-l border-[rgba(234,241,255,0.09)] pl-2">
              <span className="block text-[9.5px] font-mono uppercase text-[#00d8ff]">Output</span>
              <span className="block text-[13px] font-mono tabular-nums font-semibold text-[#00d8ff]">
                {resolutionId.toUpperCase()}
              </span>
              <span className="block text-[10px] text-[#7e879c]">
                {fps} fps · {bitrateMbps}M
              </span>
            </div>
            <div className="border-l border-[rgba(234,241,255,0.09)] pl-2">
              <span className="block text-[9.5px] font-mono uppercase text-[#8d96aa]">Pipeline</span>
              <span className="block text-[13px] font-mono font-semibold text-[#f5f5f8] truncate">
                {activeBackend === 'cpu' ? 'CPU' : activeBackend.toUpperCase()}
              </span>
              <span className="block text-[10px] text-[#7e879c] truncate">
                {gpuUtilizationMode === 'max-gpu' ? 'Max Turbo' : 'Balanced'}
              </span>
            </div>
          </div>

          <div className="rounded-md bg-[#06080d] border border-[rgba(234,241,255,0.12)] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Sequence GPU Render Monitor
              </span>
              <span className="text-[10.5px] font-mono tabular-nums text-[#00d8ff]">
                {isBusy
                  ? `${progressPct}%`
                  : status === 'done'
                    ? 'COMPLETE'
                    : status === 'error'
                      ? 'ERROR'
                      : 'READY'}
              </span>
            </div>

            {isBusy ? (
              <div className="space-y-2" data-testid="video-sequence-export-progress">
                <div className="flex items-center gap-2 text-xs text-[#f5f5f8]">
                  <Loader2 className="w-3.5 h-3.5 text-[#00d8ff] animate-spin shrink-0" />
                  <span className="truncate">{statusMessage}</span>
                </div>
                <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#2d8ceb] to-[#00d8ff] transition-[width] duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-[#9aa3b5]">
                  <span>Elapsed: {formatElapsedClock(elapsedSec)}</span>
                  <span className="text-[#00d8ff]">{expectedEncoderLabel}</span>
                </div>
              </div>
            ) : status === 'error' && errorMessage ? (
              <div
                role="alert"
                className="p-2.5 rounded bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span className="leading-snug">{errorMessage}</span>
              </div>
            ) : status === 'done' && result ? (
              <div
                data-testid="video-sequence-export-done"
                className="p-3 rounded bg-emerald-500/10 border border-emerald-500/30 space-y-2"
              >
                <div className="flex items-start gap-2 text-xs text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#f5f5f8] truncate">{result.filename}</div>
                    <div className="text-[10.5px] text-emerald-200/90 mt-0.5">
                      {formatExportFileSize(result.sizeBytes)} · {result.encoderName} ·{' '}
                      {result.elapsedSec.toFixed(1)}s
                    </div>
                  </div>
                </div>
                <a
                  href={result.url}
                  download={result.filename}
                  data-testid="video-sequence-download-link"
                  className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 px-3 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-semibold text-emerald-100 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save .{formatSpec.extension.toUpperCase()} File</span>
                </a>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="h-2 rounded-full bg-white/8 overflow-hidden" />
                <p className="text-[11px] text-[#8d96aa] leading-snug">
                  Ready to render directly from your zero-copy source files using{' '}
                  <strong className="text-[#f5f5f8]">{expectedEncoderLabel}</strong> with all color
                  grades, multi-track cuts, and transitions ({summary.transitionNames.join(', ') || 'Direct Cut'}).
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="switch-to-audio-export-btn"
            disabled={isBusy}
            onClick={onSwitchToAudioVisualizer}
            className="mt-auto text-[11px] text-[#8d96aa] hover:text-[#f5f5f8] inline-flex items-center gap-1.5 self-start transition-colors"
          >
            <Sparkles className="w-3 h-3 text-[#00d8ff]" />
            <span>Switch back to Audio Visualizer Export</span>
          </button>
        </div>
      </div>

      {/* PINNED FOOTER ACTION BAR */}
      <div className="px-4 py-2.5 border-t border-[rgba(234,241,255,0.1)] bg-[#090b10] flex items-center justify-between gap-3 shrink-0">
        <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#8d96aa] min-w-0">
          <span className="truncate text-[#cbd3e3]" title={outputFilename}>
            {outputFilename}
          </span>
          <span className="text-[#566075]">·</span>
          <span className="text-[#00d8ff] whitespace-nowrap">{expectedEncoderLabel}</span>
        </div>
        <div className="flex items-center justify-end gap-2 ml-auto shrink-0">
          {isBusy ? (
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-1.5 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors"
            >
              Cancel Export
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
              >
                Close
              </button>
              {result && (
                <a
                  href={result.url}
                  download={result.filename}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#d6dce8] bg-[#141821] hover:bg-[#1c2333] border border-[rgba(234,241,255,0.14)] rounded-[5px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
              )}
              <button
                type="button"
                data-testid="video-sequence-start-export-btn"
                onClick={() => void handleStartSequenceExport()}
                className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors whitespace-nowrap"
              >
                <Film className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {result
                    ? `Re-Export ${formatSpec.shortLabel}`
                    : `Export Sequence with GPU (${formatSpec.shortLabel})`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

import { useMemo } from 'react';
import { Film, Headphones, Music, PlayCircle, Sparkles, Upload, Video, Volume2 } from 'lucide-react';
import type {
  AspectRatioId,
  ExportAudioFormatId,
  ExportAudioQuality,
  ExportFps,
  ExportResolutionId,
  ExportStreamMode,
  ExportVideoFormatId,
} from '../../types';
import {
  EXPORT_AUDIO_FORMATS,
  EXPORT_VIDEO_FORMATS,
} from '../../utils/exportFormats';
import {
  EXPORT_RESOLUTIONS,
  getResolutionDimensions,
} from '../../utils/exportResolution';
import {
  estimateExportTiming,
  formatEtaDuration,
  formatMinutesHoursDuration,
} from '../../utils/exportEta';
import { EXPORT_FPS_OPTIONS, type ExportCapabilities } from '../../utils/hevcExport';
import { formatTimecode } from '../../utils/lyrics';
import {
  sanitizeExportBaseName,
  SMART_VIDEO_DELIVERY_PRESETS,
} from '../../utils/exportOptimizer';

export interface ExportFormatPanelProps {
  isAudioOnly: boolean;
  isVideoOnly: boolean;
  isBusy: boolean;
  hasAudio: boolean;
  audioFileName: string;
  onChangeStreamMode?: (mode: ExportStreamMode) => void;
  onRequestLoadAudio?: () => void;
  streamMode: ExportStreamMode;
  audioFormat: ExportAudioFormatId;
  onChangeAudioFormat: (fmt: ExportAudioFormatId) => void;
  videoFormat: ExportVideoFormatId;
  onChangeVideoFormat: (fmt: ExportVideoFormatId) => void;
  aspectRatio: AspectRatioId;
  onChangeAspectRatio?: (ratio: AspectRatioId) => void;
  ratioLabel: string;
  exportResolution: ExportResolutionId;
  onChangeResolution: (res: ExportResolutionId) => void;
  dimensions: {
    width: number;
    height: number;
    label: string;
    qualityTag: string;
    totalPixels: number;
    megapixelsLabel: string;
  };
  aiUpscaleEnabled: boolean;
  aiUpscaleOverheadSec: number;
  targetBitrateLabel: string;
  audioModeText: string;
  exportFps: ExportFps;
  onChangeFps: (fps: ExportFps) => void;
  exportAudioQuality: ExportAudioQuality;
  onChangeAudioQuality: (q: ExportAudioQuality) => void;
  exportGpuAcceleration: boolean;
  webCodecsProbe: { codec: 'hevc' | 'h264' } | null;
  capabilities: ExportCapabilities | null;
  plannedTotalFrames: number;
  clipDuration: number;
  hasAudioMastering: boolean;
  rangeMode: 'full' | 'custom' | 'preview';
  onChangeRangeMode: (mode: 'full' | 'custom' | 'preview') => void;
  resolvedTrim: { isTrimmed: boolean; trimmedDuration: number };
  duration: number;
  minBound: number;
  maxBound: number;
  startSec: number;
  endSec: number;
  onChangeStartSec: (sec: number) => void;
  onChangeEndSec: (sec: number) => void;
  previewWindow: {
    startSec: number;
    endSec: number;
    durationSec: number;
    anchoredLyricText: string | null;
  };
  previewBoundMin: number;
  previewBoundMax: number;
  firstLyricAnchor: { startSec: number } | null;
  onChangePreviewBufferStartSec: (sec: number) => void;
  customExportName?: string;
  onChangeCustomExportName?: (value: string) => void;
  defaultExportName?: string;
}

export function ExportFormatPanel({
  isAudioOnly,
  isVideoOnly,
  isBusy,
  hasAudio,
  audioFileName,
  onChangeStreamMode,
  onRequestLoadAudio,
  streamMode,
  audioFormat,
  onChangeAudioFormat,
  videoFormat,
  onChangeVideoFormat,
  aspectRatio,
  onChangeAspectRatio,
  ratioLabel,
  exportResolution,
  onChangeResolution,
  dimensions,
  aiUpscaleEnabled,
  aiUpscaleOverheadSec,
  targetBitrateLabel,
  audioModeText,
  exportFps,
  onChangeFps,
  exportAudioQuality,
  onChangeAudioQuality,
  exportGpuAcceleration,
  webCodecsProbe,
  capabilities,
  plannedTotalFrames,
  clipDuration,
  hasAudioMastering,
  rangeMode,
  onChangeRangeMode,
  resolvedTrim,
  duration,
  minBound,
  maxBound,
  startSec,
  endSec,
  onChangeStartSec,
  onChangeEndSec,
  previewWindow,
  previewBoundMin,
  previewBoundMax,
  firstLyricAnchor,
  onChangePreviewBufferStartSec,
  customExportName = '',
  onChangeCustomExportName,
  defaultExportName = 'trgvc-export',
}: ExportFormatPanelProps) {
  const audioFormatEstimates = useMemo(() => {
    if (!isAudioOnly) return {} as Record<string, ReturnType<typeof estimateExportTiming>>;
    const map: Record<string, ReturnType<typeof estimateExportTiming>> = {};
    for (const fmt of EXPORT_AUDIO_FORMATS) {
      map[fmt.id] = estimateExportTiming({
        totalFrames: 0,
        width: dimensions.width,
        height: dimensions.height,
        gpuAccelerated: exportGpuAcceleration,
        streamMode: 'audio-only',
        audioFormat: fmt.id,
        clipDurationSec: clipDuration,
        hasAudioMastering,
      });
    }
    return map;
  }, [
    isAudioOnly,
    dimensions.width,
    dimensions.height,
    exportGpuAcceleration,
    clipDuration,
    hasAudioMastering,
  ]);

  const videoFormatEstimates = useMemo(() => {
    if (isAudioOnly) return {} as Record<string, ReturnType<typeof estimateExportTiming>>;
    const map: Record<string, ReturnType<typeof estimateExportTiming>> = {};
    for (const fmt of EXPORT_VIDEO_FORMATS) {
      map[fmt.id] = estimateExportTiming({
        totalFrames: plannedTotalFrames,
        width: dimensions.width,
        height: dimensions.height,
        gpuAccelerated: exportGpuAcceleration,
        hasWebCodecs:
          fmt.supportsWebCodecsCopy &&
          Boolean(webCodecsProbe) &&
          (fmt.id === 'mp4-hevc' || webCodecsProbe?.codec === 'h264'),
        hasServerGpu: Boolean(capabilities?.gpuAvailable),
        streamMode,
        videoFormat: fmt.id,
        clipDurationSec: clipDuration,
        hasAudioMastering,
        aiUpscaleExtraSec: aiUpscaleOverheadSec,
      });
    }
    return map;
  }, [
    isAudioOnly,
    plannedTotalFrames,
    dimensions.width,
    dimensions.height,
    exportGpuAcceleration,
    webCodecsProbe,
    capabilities?.gpuAvailable,
    streamMode,
    clipDuration,
    hasAudioMastering,
    aiUpscaleOverheadSec,
  ]);

  return (
    <div className="lg:col-span-4 p-4 space-y-4 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
      {/* Unified Source Summary & Audio-Track Toggle Strip */}
      <div
        data-testid="export-audio-source-strip"
        className="pb-3.5 border-b border-[rgba(234,241,255,0.09)] space-y-2.5"
      >
        {hasAudio ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#f5f5f8] min-w-0">
                {isAudioOnly ? (
                  <Headphones className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                ) : (
                  <Music className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                )}
                <span className="truncate" title={audioFileName || 'Studio Audio Track'}>
                  {audioFileName || 'Studio Audio Track'}
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#74b9ff] shrink-0">
                {formatTimecode(duration)}
              </span>
            </div>

            {!isAudioOnly && onChangeStreamMode && (
              <div
                role="group"
                aria-label="Visualizer Stream Output"
                className="grid grid-cols-2 gap-1 bg-[#070a10] p-0.5 rounded-lg border border-[rgba(234,241,255,0.09)]"
              >
                <button
                  type="button"
                  disabled={isBusy}
                  data-testid="export-mode-both"
                  aria-pressed={streamMode === 'both'}
                  onClick={() => onChangeStreamMode('both')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1 px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                    streamMode === 'both'
                      ? 'bg-[#172336] text-[#f5f5f8] border border-[#2d8ceb]/75'
                      : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                  }`}
                >
                  <Film className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <span>Video + Audio</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  data-testid="export-mode-video-only"
                  aria-pressed={streamMode === 'video-only'}
                  onClick={() => onChangeStreamMode('video-only')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1 px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                    streamMode === 'video-only'
                      ? 'bg-[#172336] text-[#f5f5f8] border border-[#2d8ceb]/75'
                      : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                  }`}
                >
                  <Video className="w-3 h-3 text-[#74b9ff]" aria-hidden="true" />
                  <span>Video Only</span>
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#f5f5f8]">
                <Music className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Audio Source Required</span>
              </span>
              <span className="text-[10.5px] font-mono text-[#7e879c]">WAV · MP3 · FLAC</span>
            </div>
            <p className="text-[11px] text-[#9aa3b5] leading-relaxed">
              Load an audio track to render a beat-reactive visualizer or audio master, or switch to{' '}
              <strong className="text-[#e6ecf8]">Video Export</strong> above for video files.
            </p>
            {onRequestLoadAudio && (
              <button
                type="button"
                data-testid="export-load-audio-btn"
                onClick={onRequestLoadAudio}
                className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 px-3 rounded-lg bg-[#121c2c] hover:bg-[#192840] border border-[#2d8ceb]/70 text-xs font-semibold text-[#e6f2ff] transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Load Audio Track</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 1-Click Smart Delivery Presets (Visualizer Video) */}
      {!isAudioOnly && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
              Smart Delivery Presets
            </span>
            <span className="text-[10px] text-[#7c8599]">1-Click Spec</span>
          </div>
          <div
            data-testid="visualizer-export-smart-presets"
            className="grid grid-cols-4 gap-1"
          >
            {SMART_VIDEO_DELIVERY_PRESETS.slice(0, 4).map((preset) => {
              const active =
                aspectRatio === preset.visualizerAspect &&
                exportResolution === preset.resolutionId &&
                exportFps === preset.visualizerFps &&
                videoFormat === preset.visualizerFormatId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isBusy}
                  data-testid={`visualizer-export-preset-${preset.id}`}
                  title={preset.platformHint}
                  onClick={() => {
                    onChangeAspectRatio?.(preset.visualizerAspect);
                    onChangeResolution(preset.resolutionId);
                    onChangeFps(preset.visualizerFps);
                    onChangeVideoFormat(preset.visualizerFormatId);
                    onChangeAudioQuality(preset.audioQuality);
                  }}
                  aria-pressed={active}
                  className={`px-1.5 py-1.5 rounded-md border text-[10px] font-medium text-center truncate disabled:opacity-50 ${
                    active
                      ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                      : 'bg-[var(--studio-bg)] border-[rgba(234,241,255,0.1)] text-[#b8c1d4] hover:border-[rgba(234,241,255,0.24)] hover:text-white'
                  }`}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Editable Output Filename */}
      {onChangeCustomExportName && (
        <div className="space-y-1">
          <label
            htmlFor="studio-export-filename"
            className="block text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]"
          >
            Output Filename
          </label>
          <input
            id="studio-export-filename"
            type="text"
            disabled={isBusy}
            data-testid="export-filename-input"
            value={customExportName}
            onChange={(e) => onChangeCustomExportName(e.target.value)}
            placeholder={sanitizeExportBaseName(defaultExportName, 'trgvc-export')}
            className="w-full px-2.5 py-1.5 rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] text-xs font-mono text-[#f5f5f8] placeholder:text-[#5c6578] focus:outline-none focus:border-[var(--studio-accent)] disabled:opacity-55"
          />
        </div>
      )}

      {/* Format Selector */}
      {isAudioOnly ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
              Audio Export Format
            </span>
            <span className="text-[10.5px] text-[#7c8599]">Est. encode time</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {EXPORT_AUDIO_FORMATS.map((fmt) => {
              const active = audioFormat === fmt.id;
              const fmtEst = audioFormatEstimates[fmt.id];
              return (
                <button
                  key={fmt.id}
                  type="button"
                  disabled={isBusy}
                  data-testid={`export-audio-format-${fmt.id}`}
                  aria-pressed={active}
                  onClick={() => onChangeAudioFormat(fmt.id)}
                  className={`p-2 rounded-md border text-left transition-colors ${
                    active
                      ? 'bg-[#141c2b] border-[var(--studio-accent)] text-[#f5f5f8]'
                      : 'bg-[var(--studio-bg)] border-[rgba(234,241,255,0.1)] text-[#a0a5b4] hover:border-[rgba(234,241,255,0.22)] hover:text-[#f5f5f8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11.5px] font-semibold text-[#f5f5f8] truncate">
                      {fmt.label}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0">
                      {formatEtaDuration(fmtEst.estimatedTotalSec)}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-[#8d96aa] mt-0.5 line-clamp-1" title={fmt.description}>
                    {fmt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
              Video Format &amp; Codec
            </span>
            <span className="text-[10.5px] text-[#7c8599]">Est. render time</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {EXPORT_VIDEO_FORMATS.map((fmt) => {
              const active = videoFormat === fmt.id;
              const fmtEst = videoFormatEstimates[fmt.id];
              return (
                <button
                  key={fmt.id}
                  type="button"
                  disabled={isBusy}
                  data-testid={`export-video-format-${fmt.id}`}
                  aria-pressed={active}
                  onClick={() => onChangeVideoFormat(fmt.id)}
                  className={`p-2 rounded-md border text-left transition-colors ${
                    active
                      ? 'bg-[#141c2b] border-[var(--studio-accent)] text-[#f5f5f8]'
                      : 'bg-[var(--studio-bg)] border-[rgba(234,241,255,0.1)] text-[#a0a5b4] hover:border-[rgba(234,241,255,0.22)] hover:text-[#f5f5f8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11.5px] font-semibold text-[#f5f5f8] truncate">
                      {fmt.label}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0">
                      {formatMinutesHoursDuration(fmtEst.estimatedTotalSec)}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-[#8d96aa] mt-0.5 line-clamp-1" title={fmt.description}>
                    {fmt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Orientation (Horizontal / Vertical / Square) + Resolution + Frame Rate */}
      {!isAudioOnly && (
        <>
          {onChangeAspectRatio && (
            <div className="space-y-1.5 pt-2.5 border-t border-[rgba(234,241,255,0.08)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                  Orientation &amp; Aspect
                </span>
                <span className="text-[10.5px] font-mono text-[#4da6ff]">
                  {aspectRatio === '9:16'
                    ? 'Vertical'
                    : aspectRatio === '1:1'
                      ? 'Square'
                      : 'Horizontal'}{' '}
                  · {aspectRatio}
                </span>
              </div>
              <div
                role="group"
                aria-label="Export orientation"
                data-testid="export-orientation-group"
                className="grid grid-cols-3 gap-1 bg-[#141414] p-1 rounded-md border border-[rgba(255,255,255,0.09)]"
              >
                {(
                  [
                    { id: '16:9', label: 'Horizontal', ratio: '16:9', box: 'w-4 h-2.5' },
                    { id: '9:16', label: 'Vertical', ratio: '9:16', box: 'w-2.5 h-4' },
                    { id: '1:1', label: 'Square', ratio: '1:1', box: 'w-3 h-3' },
                  ] as const
                ).map((opt) => {
                  const active = aspectRatio === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isBusy}
                      data-testid={`export-orientation-${opt.id.replace(':', '-')}`}
                      aria-pressed={active}
                      onClick={() => onChangeAspectRatio(opt.id)}
                      className={`flex items-center justify-center gap-1.5 py-1.5 px-1.5 rounded-md text-[11px] font-medium whitespace-nowrap ${
                        active
                          ? 'bg-[var(--studio-accent)] text-white font-semibold'
                          : 'bg-transparent text-[#a3a3a3] hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`inline-block rounded-[1px] border ${opt.box} ${
                          active ? 'border-white bg-white/20' : 'border-current opacity-70'
                        }`}
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5 pt-2.5 border-t border-[rgba(234,241,255,0.08)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Resolution
              </span>
              <span
                data-testid="export-modal-resolution"
                className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[11px] text-[#f5f5f8] whitespace-nowrap"
              >
                {aiUpscaleEnabled && (
                  <span
                    data-testid="export-ai-4k-badge"
                    className="inline-flex items-center gap-0.5 text-[10px] font-sans font-semibold text-[var(--studio-accent-strong)]"
                  >
                    <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>AI 4K ·</span>
                  </span>
                )}
                <span>
                  {dimensions.width}×{dimensions.height} ({ratioLabel})
                </span>
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 bg-[var(--studio-bg)] p-1 rounded-md border border-[rgba(234,241,255,0.1)]">
              {EXPORT_RESOLUTIONS.map((res) => {
                const active = exportResolution === res.id;
                const tierDims = getResolutionDimensions(aspectRatio, res.id);
                return (
                  <button
                    key={res.id}
                    type="button"
                    disabled={isBusy}
                    data-testid={`export-res-${res.id}`}
                    title={`${res.label} (${res.qualityTag}) · ${tierDims.width} × ${tierDims.height}`}
                    aria-pressed={active}
                    onClick={() => onChangeResolution(res.id)}
                    className={`py-1 px-1.5 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/45'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {res.label}
                  </button>
                );
              })}
            </div>
            <p
              data-testid="export-target-bitrate"
              className="text-[10.5px] font-mono tabular-nums text-[#8d96aa] truncate"
              title={`${dimensions.label} (${dimensions.qualityTag}) · ${targetBitrateLabel} · ${dimensions.totalPixels.toLocaleString()} px (${dimensions.megapixelsLabel}) · ${audioModeText}`}
            >
              {dimensions.qualityTag} · {targetBitrateLabel} · {dimensions.megapixelsLabel} ·{' '}
              {audioModeText}
            </p>
          </div>

          {/* Frame Rate & Embedded Audio Side-by-Side */}
          <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[rgba(234,241,255,0.08)]">
            <div className="space-y-1">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Frame Rate
              </span>
              <div className="grid grid-cols-2 gap-1 bg-[var(--studio-bg)] p-0.5 rounded-md border border-[rgba(234,241,255,0.1)]">
                {EXPORT_FPS_OPTIONS.map((fpsOption) => {
                  const active = exportFps === fpsOption;
                  return (
                    <button
                      key={fpsOption}
                      type="button"
                      disabled={isBusy}
                      data-testid={`export-fps-${fpsOption}`}
                      aria-pressed={active}
                      onClick={() => onChangeFps(fpsOption)}
                      className={`py-1 px-1.5 rounded text-[11px] font-mono tabular-nums font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/45'
                          : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                      }`}
                    >
                      {fpsOption} FPS
                    </button>
                  );
                })}
              </div>
            </div>

            {!isVideoOnly && (videoFormat === 'mp4-hevc' || videoFormat === 'mp4-h264') && (
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                  <Volume2 className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <span>Audio Track</span>
                </span>
                <div className="grid grid-cols-2 gap-1 bg-[var(--studio-bg)] p-0.5 rounded-md border border-[rgba(234,241,255,0.1)]">
                  {(
                    [
                      {
                        id: 'original',
                        label: 'Original',
                        title: 'Preserve original audio quality (stream copy or lossless ALAC)',
                      },
                      {
                        id: 'aac-320',
                        label: 'AAC 320k',
                        title: 'High-bitrate AAC 320 kbps for social/mobile compatibility',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = exportAudioQuality === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isBusy}
                        data-testid={`export-audio-${opt.id}`}
                        title={opt.title}
                        aria-pressed={active}
                        onClick={() => onChangeAudioQuality(opt.id)}
                        className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/45'
                            : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Clip Range */}
      <div className="space-y-1.5 pt-2.5 border-t border-[rgba(234,241,255,0.08)]">
        <span className="block text-[11px] font-mono uppercase tracking-wider text-[#9aa3b5]">
          Clip Range
        </span>
        <div className="grid grid-cols-3 gap-1 bg-[var(--studio-bg)] p-0.5 rounded-md border border-[rgba(234,241,255,0.1)]">
          <button
            type="button"
            disabled={isBusy}
            data-testid="export-range-full"
            aria-pressed={rangeMode === 'full'}
            onClick={() => onChangeRangeMode('full')}
            className={`py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors truncate ${
              rangeMode === 'full'
                ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/45'
                : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
            }`}
          >
            {resolvedTrim.isTrimmed
              ? `Trim (${formatTimecode(resolvedTrim.trimmedDuration)})`
              : `Full (${formatTimecode(duration)})`}
          </button>
          <button
            type="button"
            disabled={isBusy}
            data-testid="export-range-custom"
            aria-pressed={rangeMode === 'custom'}
            onClick={() => onChangeRangeMode('custom')}
            className={`py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors truncate ${
              rangeMode === 'custom'
                ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/45'
                : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
            }`}
          >
            Custom
          </button>
          <button
            type="button"
            disabled={isBusy}
            data-testid="export-range-preview"
            aria-pressed={rangeMode === 'preview'}
            onClick={() => onChangeRangeMode('preview')}
            className={`inline-flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors truncate ${
              rangeMode === 'preview'
                ? 'bg-[var(--studio-accent)]/15 text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/60'
                : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
            }`}
          >
            <PlayCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">5s Test</span>
          </button>
        </div>

        {rangeMode === 'custom' && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label htmlFor="export-start" className="block text-[10.5px] text-[#a0a5b4] mb-0.5">
                Start (sec)
              </label>
              <input
                id="export-start"
                type="number"
                min={minBound}
                max={Math.max(minBound, maxBound - 1)}
                step={0.5}
                disabled={isBusy}
                value={startSec}
                onChange={(e) => onChangeStartSec(Number(e.target.value))}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] rounded text-[#f5f5f8] focus:outline-none focus:border-[var(--studio-accent)]"
              />
            </div>
            <div>
              <label htmlFor="export-end" className="block text-[10.5px] text-[#a0a5b4] mb-0.5">
                End (sec)
              </label>
              <input
                id="export-end"
                type="number"
                min={Math.min(maxBound, minBound + 1)}
                max={maxBound}
                step={0.5}
                disabled={isBusy}
                value={endSec}
                onChange={(e) => onChangeEndSec(Number(e.target.value))}
                className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] rounded text-[#f5f5f8] focus:outline-none focus:border-[var(--studio-accent)]"
              />
            </div>
          </div>
        )}

        {rangeMode === 'preview' && (
          <div
            data-testid="export-preview-buffer-controls"
            className="rounded-md bg-[var(--studio-bg)] border border-[var(--studio-accent)]/35 p-2.5 space-y-2 mt-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-[#c5cde0]">
                {previewWindow.durationSec.toFixed(0)}s sync verification buffer
              </span>
              {firstLyricAnchor && (
                <button
                  type="button"
                  disabled={isBusy}
                  data-testid="export-preview-lyric-anchor-btn"
                  onClick={() => onChangePreviewBufferStartSec(firstLyricAnchor.startSec)}
                  className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#141a26] hover:bg-[#1c2537] border border-[var(--studio-accent)]/40 text-[var(--studio-accent-strong)] transition-colors whitespace-nowrap shrink-0"
                >
                  1st Lyric ({formatTimecode(firstLyricAnchor.startSec)})
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 items-end">
              <div>
                <label htmlFor="export-preview-start" className="block text-[10px] text-[#a0a5b4] mb-0.5">
                  Start (sec)
                </label>
                <input
                  id="export-preview-start"
                  data-testid="export-preview-start-input"
                  type="number"
                  min={previewBoundMin}
                  max={Math.max(
                    previewBoundMin,
                    Number((previewBoundMax - previewWindow.durationSec).toFixed(2))
                  )}
                  step={0.5}
                  disabled={isBusy}
                  value={previewWindow.startSec}
                  onChange={(e) => onChangePreviewBufferStartSec(Number(e.target.value))}
                  className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-[#0b0e16] border border-[rgba(234,241,255,0.14)] rounded text-[#f5f5f8] focus:outline-none focus:border-[var(--studio-accent)]"
                />
              </div>
              <div className="px-2 py-1 rounded bg-[#0b0e16] border border-[rgba(234,241,255,0.09)] text-[11px] font-mono tabular-nums text-center">
                <span data-testid="export-preview-window-readout" className="text-[var(--studio-accent-strong)] font-semibold">
                  {formatTimecode(previewWindow.startSec)}–{formatTimecode(previewWindow.endSec)}
                </span>
              </div>
            </div>
            {previewWindow.anchoredLyricText && (
              <p data-testid="export-preview-lyric-snippet" className="text-[10.5px] text-[var(--studio-accent-strong)] truncate">
                Lyric: &ldquo;{previewWindow.anchoredLyricText}&rdquo;
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

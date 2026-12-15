import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  Upload,
} from 'lucide-react';
import { ASPECT_RATIOS, VISUALIZER_TEMPLATES } from '../../constants/presets';
import type { AspectRatioId, ExportResolutionId, LyricCue, VisualizerConfig } from '../../types';
import { EXPORT_RESOLUTIONS, getResolutionDimensions } from '../../utils/exportResolution';
import { formatExportFileSize } from '../../utils/hevcExport';
import { resolveActivePalette } from '../../utils/albumArtPalette';
import { renderVisualizerFrame } from '../../utils/visualizerRenderer';
import {
  estimateStillFrameExportBytes,
  getStillExportFormatSpec,
  STILL_EXPORT_FORMATS,
  type StillExportFormatId,
} from '../../utils/unifiedExportStudio';
import {
  sanitizeExportBaseName,
  STILL_DELIVERY_PRESETS,
} from '../../utils/exportOptimizer';

export interface StillFrameExportViewProps {
  config: VisualizerConfig;
  cues: LyricCue[];
  backgroundImage: HTMLImageElement | null;
  exportResolution: ExportResolutionId;
  onChangeResolution: (res: ExportResolutionId) => void;
  onChangeAspectRatio?: (ratio: AspectRatioId) => void;
  photoStudioStill?: {
    id: string;
    imageDataUrl: string;
    filename: string;
    width: number;
    height: number;
  } | null;
  onClose: () => void;
}

const STILL_STAGES = [
  { id: 'prepare', label: 'Source' },
  { id: 'render', label: 'Render' },
  { id: 'encode', label: 'Encode' },
  { id: 'ready', label: 'Ready' },
] as const;

export function StillFrameExportView({
  config,
  cues,
  backgroundImage,
  exportResolution,
  onChangeResolution,
  onChangeAspectRatio,
  photoStudioStill = null,
  onClose,
}: StillFrameExportViewProps) {
  const [formatId, setFormatId] = useState<StillExportFormatId>('png');
  const [qualityPct, setQualityPct] = useState<number>(92);
  const [sourceKind, setSourceKind] = useState<'visualizer' | 'artwork' | 'upload'>(
    photoStudioStill ? 'upload' : 'visualizer'
  );
  const [uploadedImage, setUploadedImage] = useState<HTMLImageElement | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>(
    photoStudioStill?.filename ?? ''
  );
  const [status, setStatus] = useState<'idle' | 'done'>('idle');
  const [customFilename, setCustomFilename] = useState<string>('');
  const [copiedFeedback, setCopiedFeedback] = useState<boolean>(false);
  const [exportedResult, setExportedResult] = useState<{
    url: string;
    filename: string;
    sizeBytes: number;
    elapsedMs: number;
  } | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastUrlRef = useRef<string | null>(null);

  // Sync incoming edited photo from Photo Studio
  useEffect(() => {
    if (!photoStudioStill?.imageDataUrl) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      setUploadedImage(img);
      setUploadedFileName(photoStudioStill.filename || 'Photo_Studio_Master.png');
      setSourceKind('upload');
      setStatus('idle');
    };
    img.src = photoStudioStill.imageDataUrl;
    return () => {
      cancelled = true;
    };
  }, [photoStudioStill?.id, photoStudioStill?.imageDataUrl, photoStudioStill?.filename]);

  useEffect(() => {
    return () => {
      if (lastUrlRef.current) {
        URL.revokeObjectURL(lastUrlRef.current);
        lastUrlRef.current = null;
      }
    };
  }, []);

  const dims = useMemo(
    () => getResolutionDimensions(config.aspectRatio, exportResolution),
    [config.aspectRatio, exportResolution]
  );
  const formatSpec = getStillExportFormatSpec(formatId);
  const ratioMeta =
    ASPECT_RATIOS.find((r) => r.id === config.aspectRatio) ?? ASPECT_RATIOS[0];
  const templateMeta =
    VISUALIZER_TEMPLATES.find((t) => t.id === config.template) ?? VISUALIZER_TEMPLATES[0];

  const estBytes = useMemo(
    () => estimateStillFrameExportBytes(dims.width, dims.height, formatId, qualityPct / 100),
    [dims.width, dims.height, formatId, qualityPct]
  );

  const safeSlug = sanitizeExportBaseName(
    customFilename || uploadedFileName || config.trackTitle || 'trgvc-still',
    'trgvc-still'
  );
  const outputFilename = `${safeSlug}-${exportResolution}.${formatSpec.extension}`;

  const drawFrameToCanvas = useCallback(
    (canvas: HTMLCanvasElement, targetWidth: number, targetHeight: number) => {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if ((sourceKind === 'upload' && uploadedImage) || (sourceKind === 'artwork' && backgroundImage)) {
        const img = sourceKind === 'upload' ? uploadedImage! : backgroundImage!;
        ctx.fillStyle = '#05070b';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        const scale = Math.max(targetWidth / img.naturalWidth, targetHeight / img.naturalHeight);
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        ctx.drawImage(img, (targetWidth - drawW) / 2, (targetHeight - drawH) / 2, drawW, drawH);
        return;
      }

      // Render crisp studio visualizer frame with rich synthetic spectrum
      const bins = new Uint8Array(128);
      const timeDomain = new Uint8Array(128);
      const peakCaps = new Float32Array(128);
      for (let i = 0; i < bins.length; i++) {
        const norm = i / bins.length;
        const wave = Math.sin(norm * Math.PI * 3.5) * 0.45 + 0.55;
        const envelope = Math.pow(1 - norm, 0.72);
        const val = Math.min(255, Math.max(18, Math.round(wave * envelope * 235)));
        bins[i] = val;
        peakCaps[i] = val / 255;
        timeDomain[i] = Math.round(128 + Math.sin(norm * Math.PI * 6) * 54);
      }
      renderVisualizerFrame({
        ctx,
        width: targetWidth,
        height: targetHeight,
        currentTime: 12.5,
        duration: 180,
        isPlaying: true,
        frequencyData: bins,
        timeDomainData: timeDomain,
        metrics: {
          overall: 0.64,
          bass: 0.74,
          mid: 0.58,
          treble: 0.46,
          isBeat: true,
          beatPulse: 0.42,
          kickPulse: 0.35,
          estimatedBpm: 124,
        },
        config,
        palette: resolveActivePalette(config),
        peakCaps,
        backgroundImage: uploadedImage || backgroundImage,
        cues,
      });
    },
    [sourceKind, uploadedImage, backgroundImage, config, cues]
  );

  // Keep preview canvas updated whenever resolution/source/config changes
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const previewW = 480;
    const previewH = Math.max(180, Math.round((previewW * dims.height) / Math.max(1, dims.width)));
    drawFrameToCanvas(canvas, previewW, previewH);
  }, [dims.width, dims.height, drawFrameToCanvas]);

  const handleUploadImage = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setUploadedImage(img);
      setUploadedFileName(file.name);
      setSourceKind('upload');
      setStatus('idle');
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const handleExportStill = async () => {
    const startMs = performance.now();
    const offscreen = document.createElement('canvas');
    drawFrameToCanvas(offscreen, dims.width, dims.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      offscreen.toBlob(
        (b) => resolve(b),
        formatSpec.mimeType,
        formatSpec.supportsQuality ? qualityPct / 100 : undefined
      )
    );
    if (!blob) return;

    if (lastUrlRef.current) {
      URL.revokeObjectURL(lastUrlRef.current);
    }
    const url = URL.createObjectURL(blob);
    lastUrlRef.current = url;
    const elapsedMs = Math.max(1, Math.round(performance.now() - startMs));

    setExportedResult({
      url,
      filename: outputFilename,
      sizeBytes: blob.size,
      elapsedMs,
    });
    setStatus('done');
  };

  const handleCopyStillToClipboard = async () => {
    try {
      const offscreen = document.createElement('canvas');
      drawFrameToCanvas(offscreen, dims.width, dims.height);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        offscreen.toBlob((b) => resolve(b), 'image/png')
      );
      if (!pngBlob || typeof navigator === 'undefined' || !navigator.clipboard?.write) return;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setCopiedFeedback(true);
      window.setTimeout(() => setCopiedFeedback(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted iframe/browser context
    }
  };

  return (
    <div
      data-testid="still-frame-export-view"
      className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#0a0d13]"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          handleUploadImage(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* UNIFIED 3-COLUMN STUDIO BODY */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden studio-scroll grid grid-cols-1 lg:grid-cols-12">
        {/* COLUMN 1: SOURCE, FORMAT & RESOLUTION */}
        <div className="lg:col-span-4 p-4 space-y-4 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
          {/* Source Selector */}
          <div className="pb-3.5 border-b border-[rgba(234,241,255,0.09)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#f5f5f8]">
                <Layers className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Still Source</span>
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#74b9ff] hover:text-[#a8d4ff] transition-colors"
              >
                <Upload className="w-3 h-3" aria-hidden="true" />
                <span>Load Image</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 bg-[#070a10] p-0.5 rounded-lg border border-[rgba(234,241,255,0.09)]">
              <button
                type="button"
                data-testid="still-source-visualizer"
                onClick={() => {
                  setSourceKind('visualizer');
                  setStatus('idle');
                }}
                className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors ${
                  sourceKind === 'visualizer'
                    ? 'bg-[#172336] text-[#f5f5f8] border border-[#2d8ceb]/75'
                    : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                }`}
              >
                Visualizer
              </button>
              <button
                type="button"
                disabled={!backgroundImage}
                data-testid="still-source-artwork"
                onClick={() => {
                  setSourceKind('artwork');
                  setStatus('idle');
                }}
                className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors disabled:opacity-40 ${
                  sourceKind === 'artwork'
                    ? 'bg-[#172336] text-[#f5f5f8] border border-[#2d8ceb]/75'
                    : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                }`}
              >
                Cover Art
              </button>
              <button
                type="button"
                data-testid="still-source-upload"
                onClick={() => {
                  if (uploadedImage) {
                    setSourceKind('upload');
                    setStatus('idle');
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors truncate ${
                  sourceKind === 'upload'
                    ? 'bg-[#172336] text-[#f5f5f8] border border-[#2d8ceb]/75'
                    : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                }`}
              >
                {uploadedImage ? 'Custom' : 'Upload…'}
              </button>
            </div>
            <p className="text-[11px] text-[#8d96aa] truncate">
              {sourceKind === 'upload' && uploadedFileName
                ? uploadedFileName
                : sourceKind === 'artwork'
                  ? 'Original loaded background artwork'
                  : `${templateMeta.name} · ${config.trackTitle || 'Studio Frame'}`}
            </p>
          </div>

          {/* 1-Click Still Delivery Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Quick Still Presets
              </span>
              <span className="text-[10px] text-[#7c8599]">1-Click Spec</span>
            </div>
            <div
              data-testid="still-delivery-presets"
              className="flex flex-wrap gap-1"
            >
              {STILL_DELIVERY_PRESETS.map((preset) => {
                const active =
                  config.aspectRatio === preset.aspectRatio &&
                  exportResolution === preset.resolutionId &&
                  formatId === preset.formatId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`still-preset-${preset.id}`}
                    title={preset.hint}
                    onClick={() => {
                      onChangeAspectRatio?.(preset.aspectRatio);
                      onChangeResolution(preset.resolutionId);
                      setFormatId(preset.formatId);
                      setQualityPct(preset.qualityPct);
                      setStatus('idle');
                    }}
                    aria-pressed={active}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-medium border whitespace-nowrap ${
                      active
                        ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                        : 'bg-[#070a10] border-[rgba(234,241,255,0.1)] text-[#b8c1d4] hover:border-[rgba(234,241,255,0.24)] hover:text-white'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editable Output Filename */}
          <div className="space-y-1">
            <label
              htmlFor="still-output-filename"
              className="block text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]"
            >
              Output Name
            </label>
            <input
              id="still-output-filename"
              type="text"
              data-testid="still-output-filename-input"
              value={customFilename}
              onChange={(e) => {
                setCustomFilename(e.target.value);
                setStatus('idle');
              }}
              placeholder={sanitizeExportBaseName(
                uploadedFileName || config.trackTitle || 'trgvc-still',
                'trgvc-still'
              )}
              className="w-full px-2.5 py-1.5 rounded-md bg-[#070a10] border border-[rgba(234,241,255,0.12)] text-xs font-mono text-[#f5f5f8] placeholder:text-[#5c6578] focus:outline-none focus:border-[var(--studio-accent)]"
            />
          </div>

          {/* Still Format Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Image Format
              </span>
              <span className="text-[10.5px] font-mono text-[#7c8599]">
                .{formatSpec.extension.toUpperCase()}
              </span>
            </div>
            <div className="space-y-1.5">
              {STILL_EXPORT_FORMATS.map((fmt) => {
                const active = formatId === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    data-testid={`still-format-${fmt.id}`}
                    onClick={() => {
                      setFormatId(fmt.id);
                      setStatus('idle');
                    }}
                    className={`w-full p-2.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[#121c2c] border-[#2d8ceb] text-[#f5f5f8]'
                        : 'bg-[#070a10] border-[rgba(234,241,255,0.09)] text-[#a0a5b4] hover:border-[rgba(234,241,255,0.2)] hover:text-[#f5f5f8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#f5f5f8]">{fmt.label}</span>
                      <span className="text-[10px] font-mono text-[#74b9ff] uppercase">
                        .{fmt.extension}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#8d96aa] mt-0.5">{fmt.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Orientation (Horizontal / Vertical / Square) + Resolution & Quality */}
          <div className="space-y-2.5 pt-3 border-t border-[rgba(234,241,255,0.09)]">
            {onChangeAspectRatio && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                    Orientation &amp; Aspect
                  </span>
                  <span className="text-[10.5px] font-mono text-[#4da6ff]">
                    {config.aspectRatio === '9:16'
                      ? 'Vertical'
                      : config.aspectRatio === '1:1'
                        ? 'Square'
                        : 'Horizontal'}{' '}
                    · {config.aspectRatio}
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Still image orientation"
                  data-testid="still-orientation-group"
                  className="grid grid-cols-3 gap-1 bg-[#141414] p-1 rounded-md border border-[rgba(255,255,255,0.09)]"
                >
                  {(
                    [
                      { id: '16:9', label: 'Horizontal', box: 'w-4 h-2.5' },
                      { id: '9:16', label: 'Vertical', box: 'w-2.5 h-4' },
                      { id: '1:1', label: 'Square', box: 'w-3 h-3' },
                    ] as const
                  ).map((opt) => {
                    const active = config.aspectRatio === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`still-orient-${opt.id.replace(':', '-')}`}
                        aria-pressed={active}
                        onClick={() => {
                          onChangeAspectRatio(opt.id);
                          setStatus('idle');
                        }}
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

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
                Output Resolution
              </span>
              <span
                data-testid="still-resolution-readout"
                className="text-[11px] font-mono tabular-nums text-[#e6ecf8]"
              >
                {dims.width}×{dims.height} ({ratioMeta.label})
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 bg-[#070a10] p-1 rounded-lg border border-[rgba(234,241,255,0.09)]">
              {EXPORT_RESOLUTIONS.map((res) => {
                const active = exportResolution === res.id;
                return (
                  <button
                    key={res.id}
                    type="button"
                    data-testid={`still-res-${res.id}`}
                    onClick={() => {
                      onChangeResolution(res.id);
                      setStatus('idle');
                    }}
                    aria-pressed={active}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-medium ${
                      active
                        ? 'bg-[var(--studio-accent)] text-white font-semibold border border-[var(--studio-accent)]'
                        : 'text-[#9aa3b5] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {res.label}
                  </button>
                );
              })}
            </div>

            {formatSpec.supportsQuality && (
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono">
                  <span className="uppercase tracking-wider text-[#9aa3b5]">Compression Quality</span>
                  <span className="text-[#74b9ff] tabular-nums">{qualityPct}%</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={100}
                  step={2}
                  value={qualityPct}
                  onChange={(e) => {
                    setQualityPct(Number(e.target.value));
                    setStatus('idle');
                  }}
                  aria-label="Still image compression quality"
                  className="w-full accent-[#2d8ceb] cursor-pointer"
                />
              </div>
            )}
          </div>
        </div>

        {/* COLUMN 2: LIVE FRAME PREVIEW & COLOR SPEC */}
        <div className="lg:col-span-3 p-4 flex flex-col gap-4 lg:overflow-y-auto studio-scroll lg:border-r border-[rgba(234,241,255,0.09)]">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[#9aa3b5]">
              <span>Frame Preview</span>
              <span className="text-[#74b9ff]">{ratioMeta.label}</span>
            </div>
            <div className="rounded-lg bg-[#04060a] border border-[rgba(234,241,255,0.1)] overflow-hidden flex items-center justify-center min-h-[168px]">
              <canvas
                ref={previewCanvasRef}
                data-testid="still-export-preview-canvas"
                className="block max-h-[210px] w-auto max-w-full"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[rgba(234,241,255,0.09)] space-y-2 text-[11px]">
            <div className="flex items-center justify-between font-mono tabular-nums">
              <span className="text-[#7e879c]">Color Space</span>
              <span className="text-[#e6ecf8]">sRGB 24-bit</span>
            </div>
            <div className="flex items-center justify-between font-mono tabular-nums">
              <span className="text-[#7e879c]">Total Pixels</span>
              <span className="text-[#e6ecf8]">{dims.megapixelsLabel}</span>
            </div>
            <div className="flex items-center justify-between font-mono tabular-nums">
              <span className="text-[#7e879c]">Encoder</span>
              <span className="text-[var(--studio-accent-strong)]">Native Canvas 2D</span>
            </div>
          </div>
        </div>

        {/* COLUMN 3: UNIFIED RENDER MONITOR */}
        <div className="lg:col-span-5 p-5 bg-[#07090f] lg:overflow-y-auto studio-scroll flex flex-col gap-4">
          <div
            data-testid={status === 'done' ? 'still-export-done' : undefined}
            className="space-y-3"
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-[#8d96aa]">
                {status === 'done' ? 'Still Export Complete' : 'Estimated Render Time'}
              </span>
              <span
                className={`text-sm font-mono tabular-nums font-semibold ${
                  status === 'done' ? 'text-emerald-400' : 'text-[#9aa3b5]'
                }`}
              >
                {status === 'done' ? '100%' : 'READY'}
              </span>
            </div>

            <div>
              <div
                data-testid="still-export-eta-readout"
                className={`text-[28px] leading-tight font-mono tabular-nums font-semibold tracking-tight ${
                  status === 'done' ? 'text-emerald-300' : 'text-[#f5f5f8]'
                }`}
              >
                {status === 'done' && exportedResult
                  ? exportedResult.elapsedMs >= 1000
                    ? `${(exportedResult.elapsedMs / 1000).toFixed(1)}s`
                    : `${exportedResult.elapsedMs}ms`
                  : '< 1s'}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-[#9aa3b5] min-w-0">
                {status === 'done' && exportedResult ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate text-[#d5deef]">{exportedResult.filename}</span>
                  </>
                ) : (
                  <>
                    <Clock className="w-3.5 h-3.5 text-[#74b9ff] shrink-0" />
                    <span className="truncate">
                      {dims.width}×{dims.height} · {formatSpec.label} · ~{formatExportFileSize(estBytes)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-[rgba(234,241,255,0.08)] overflow-hidden">
              <div
                className={`h-full transition-[width] duration-300 ${
                  status === 'done' ? 'bg-emerald-400' : 'bg-[var(--studio-accent)]'
                }`}
                style={{ width: status === 'done' ? '100%' : '0%' }}
              />
            </div>

            {status === 'done' && exportedResult && (
              <a
                href={exportedResult.url}
                download={exportedResult.filename}
                data-testid="still-export-download-link"
                className="inline-flex items-center justify-center gap-2 w-full py-2 px-3.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-semibold text-emerald-100 transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Download .{formatSpec.extension.toUpperCase()} (
                  {formatExportFileSize(exportedResult.sizeBytes)})
                </span>
              </a>
            )}
          </div>

          {/* 4-Stage Pipeline */}
          <div className="grid grid-cols-4 border-y border-[rgba(234,241,255,0.09)] py-2.5">
            {STILL_STAGES.map((stage, idx) => {
              const completed = status === 'done';
              return (
                <div key={stage.id} className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono shrink-0 border ${
                      completed
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                        : 'bg-transparent border-[rgba(234,241,255,0.16)] text-[#687287]'
                    }`}
                  >
                    {completed ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                  </span>
                  <span
                    className={`text-[11px] truncate ${
                      completed ? 'text-emerald-200 font-medium' : 'text-[#778196]'
                    }`}
                  >
                    {stage.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* 2×3 Spec Matrix */}
          <div className="grid grid-cols-3 rounded-[6px] border border-[rgba(234,241,255,0.09)] bg-[#0a0e16] overflow-hidden">
            <div className="p-2.5 border-r border-b border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Dimensions
              </span>
              <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8]">
                {dims.width}×{dims.height}
              </span>
              <span className="block text-[10px] font-mono text-[#7e879c]">{ratioMeta.label}</span>
            </div>
            <div className="p-2.5 border-r border-b border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Format
              </span>
              <span className="mt-0.5 block text-[13px] font-mono font-semibold text-[var(--studio-accent-strong)]">
                {formatSpec.shortLabel}
              </span>
              <span className="block text-[10px] font-mono text-[#7e879c]">
                {formatSpec.supportsQuality ? `${qualityPct}% quality` : 'Lossless RGBA'}
              </span>
            </div>
            <div className="p-2.5 border-b border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                File Size
              </span>
              <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8]">
                {status === 'done' && exportedResult
                  ? formatExportFileSize(exportedResult.sizeBytes)
                  : `~${formatExportFileSize(estBytes)}`}
              </span>
              <span className="block text-[10px] font-mono text-[#7e879c]">
                {status === 'done' ? 'Finalized' : 'Estimated'}
              </span>
            </div>
            <div className="p-2.5 border-r border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Resolution Tier
              </span>
              <span className="mt-0.5 block text-[13px] font-mono font-semibold text-[#f5f5f8]">
                {dims.label}
              </span>
              <span className="block text-[10px] font-mono text-[#7e879c]">{dims.qualityTag}</span>
            </div>
            <div className="p-2.5 border-r border-[rgba(234,241,255,0.08)]">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Megapixels
              </span>
              <span className="mt-0.5 block text-[13px] font-mono tabular-nums font-semibold text-[#f5f5f8]">
                {dims.megapixelsLabel}
              </span>
              <span className="block text-[10px] font-mono text-[#7e879c]">Full canvas</span>
            </div>
            <div className="p-2.5">
              <span className="block text-[9.5px] font-mono uppercase tracking-wider text-[#7e879c]">
                Pipeline
              </span>
              <span className="mt-0.5 block text-[13px] font-mono font-semibold text-[#f5f5f8]">
                Instant 2D
              </span>
              <span className="block text-[10px] font-mono text-[#7e879c]">Zero server wait</span>
            </div>
          </div>

          <div className="mt-auto pt-3 border-t border-[rgba(234,241,255,0.09)] text-[11px] text-[#8d96aa] leading-relaxed">
            Exports an exact, lossless or compressed full-resolution frame suitable for YouTube
            thumbnails, album cover art, and social promos.
          </div>
        </div>
      </div>

      {/* PINNED FOOTER */}
      <div className="px-4 py-2.5 border-t border-[rgba(234,241,255,0.1)] bg-[#090b10] flex items-center justify-between gap-3 shrink-0">
        <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#8d96aa] min-w-0">
          <span className="truncate text-[#cbd3e3]" title={outputFilename}>
            {outputFilename}
          </span>
          <span className="text-[#4a5468]">·</span>
          <span className="text-[var(--studio-accent-strong)] whitespace-nowrap">{formatSpec.label}</span>
          <span className="text-[#4a5468]">·</span>
          <span className="text-[#9aa3b5] whitespace-nowrap">
            {status === 'done' && exportedResult
              ? formatExportFileSize(exportedResult.sizeBytes)
              : `~${formatExportFileSize(estBytes)}`}
          </span>
        </div>
        <div className="flex items-center justify-end gap-2 ml-auto shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            data-testid="still-copy-clipboard-btn"
            onClick={() => void handleCopyStillToClipboard()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#d6dce8] bg-[#141821] hover:bg-[#1c2333] border border-[rgba(234,241,255,0.14)] rounded-lg transition-colors whitespace-nowrap"
          >
            {copiedFeedback ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#74b9ff]" aria-hidden="true" />
            )}
            <span>{copiedFeedback ? 'Copied!' : 'Copy PNG'}</span>
          </button>
          <button
            type="button"
            data-testid="still-start-export-btn"
            onClick={() => void handleExportStill()}
            className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold text-white bg-[var(--studio-accent)] hover:bg-[#3a8ff2] rounded-lg transition-colors whitespace-nowrap"
          >
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {status === 'done'
                ? `Re-Export ${formatSpec.shortLabel}`
                : `Export Still (${formatSpec.shortLabel})`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

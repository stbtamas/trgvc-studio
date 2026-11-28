import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileImage,
  FolderArchive,
  Link2,
  Lock,
  Unlock,
  X,
} from 'lucide-react';
import {
  computeResizedDimensions,
  estimateExportFileSizeBytes,
  PHOTO_EXPORT_FORMATS,
  PHOTO_OUTPUT_SIZE_PRESETS,
  resolveExportTargetDimensions,
  type PhotoExportFormatId,
  type PhotoOutputSizePresetId,
  type PhotoResampleMode,
} from '../utils/photoEditorEngine';

export type PhotoExportFitMode = 'cover' | 'contain' | 'stretch';

export interface PictureExportOptions {
  format: PhotoExportFormatId;
  qualityPct: number;
  sizePreset: PhotoOutputSizePresetId;
  customWidth: number;
  customHeight: number;
  scalePct: number;
  fitMode: PhotoExportFitMode;
  resampleMode: PhotoResampleMode;
  fileNameBase: string;
}

export interface PictureExportModalProps {
  open: boolean;
  onClose: () => void;
  photoName: string;
  sourceWidth: number;
  sourceHeight: number;
  totalPhotosCount: number;
  previewDataUrl: string | null;
  initialFormat: PhotoExportFormatId;
  initialQuality: number;
  initialSizePreset: PhotoOutputSizePresetId;
  isExportingSingle: boolean;
  isExportingBatch: boolean;
  onExportSingle: (options: PictureExportOptions) => Promise<void>;
  onExportBatchZip: (options: PictureExportOptions) => Promise<void>;
}

function formatBytesHuman(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PictureExportModal({
  open,
  onClose,
  photoName,
  sourceWidth,
  sourceHeight,
  totalPhotosCount,
  previewDataUrl,
  initialFormat,
  initialQuality,
  initialSizePreset,
  isExportingSingle,
  isExportingBatch,
  onExportSingle,
  onExportBatchZip,
}: PictureExportModalProps) {
  const [format, setFormat] = useState<PhotoExportFormatId>(initialFormat);
  const [qualityPct, setQualityPct] = useState<number>(initialQuality);
  const [sizePreset, setSizePreset] = useState<PhotoOutputSizePresetId>(initialSizePreset);
  const [scalePct, setScalePct] = useState<number>(100);
  const [customWidth, setCustomWidth] = useState<number>(sourceWidth);
  const [customHeight, setCustomHeight] = useState<number>(sourceHeight);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [fitMode, setFitMode] = useState<PhotoExportFitMode>('cover');
  const [resampleMode, setResampleMode] = useState<PhotoResampleMode>('high');
  const [fileNameBase, setFileNameBase] = useState<string>(() =>
    photoName.replace(/\.[^.]+$/, '') || 'TRGVC_Photo'
  );

  useEffect(() => {
    if (!open) return;
    setCustomWidth(sourceWidth);
    setCustomHeight(sourceHeight);
    setFileNameBase(photoName.replace(/\.[^.]+$/, '') || 'TRGVC_Photo');
  }, [open, photoName, sourceWidth, sourceHeight]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const formatSpec = useMemo(
    () => PHOTO_EXPORT_FORMATS.find((f) => f.id === format) ?? PHOTO_EXPORT_FORMATS[0],
    [format]
  );

  const targetDims = useMemo(
    () =>
      resolveExportTargetDimensions(
        sourceWidth,
        sourceHeight,
        sizePreset,
        customWidth,
        customHeight,
        scalePct
      ),
    [sourceWidth, sourceHeight, sizePreset, customWidth, customHeight, scalePct]
  );

  const effectiveExportDims = useMemo(() => {
    if (format === 'image/x-icon') {
      return {
        width: Math.min(256, targetDims.width),
        height: Math.min(256, targetDims.height),
      };
    }
    return targetDims;
  }, [format, targetDims]);

  const estimatedBytes = useMemo(
    () =>
      estimateExportFileSizeBytes(
        effectiveExportDims.width,
        effectiveExportDims.height,
        format,
        qualityPct
      ),
    [effectiveExportDims.width, effectiveExportDims.height, format, qualityPct]
  );

  if (!open) return null;

  const currentOptions: PictureExportOptions = {
    format,
    qualityPct,
    sizePreset,
    customWidth,
    customHeight,
    scalePct,
    fitMode,
    resampleMode,
    fileNameBase: fileNameBase.trim() || 'TRGVC_Photo',
  };

  const handleCustomWidthChange = (rawVal: number) => {
    const dims = computeResizedDimensions(
      sourceWidth,
      sourceHeight,
      rawVal,
      customHeight,
      lockAspect,
      'width'
    );
    setCustomWidth(dims.width);
    setCustomHeight(dims.height);
    setSizePreset('custom');
  };

  const handleCustomHeightChange = (rawVal: number) => {
    const dims = computeResizedDimensions(
      sourceWidth,
      sourceHeight,
      customWidth,
      rawVal,
      lockAspect,
      'height'
    );
    setCustomWidth(dims.width);
    setCustomHeight(dims.height);
    setSizePreset('custom');
  };

  const presetCategories = ['Standard', 'Music & Web', 'Social', 'Print (300 DPI)'] as const;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="picture-export-modal-title"
        data-testid="picture-export-modal"
        className="w-full max-w-4xl max-h-[90vh] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] rounded-[6px] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="h-11 px-4 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <FileImage className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <h2
              id="picture-export-modal-title"
              className="text-[13px] font-semibold text-[var(--studio-ink)]"
            >
              Export As — Multi-Format &amp; Output Size Studio
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Export As dialog"
            onClick={onClose}
            className="p-1 rounded-[3px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[1fr_360px] overflow-hidden">
          {/* Left: Live Preview & Output Telemetry */}
          <div className="p-4 bg-[#111318] border-b md:border-b-0 md:border-r border-[var(--studio-border)] flex flex-col min-h-0">
            <div className="flex items-center justify-between text-[11px] text-[var(--studio-ink-secondary)] mb-2 shrink-0">
              <span className="font-medium truncate max-w-[60%]">
                {currentOptions.fileNameBase}.{formatSpec.extension}
              </span>
              <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                {effectiveExportDims.width} × {effectiveExportDims.height} px · ~{formatBytesHuman(estimatedBytes)}
              </span>
            </div>

            <div
              className="flex-1 min-h-[200px] rounded-[4px] border border-[var(--studio-border)] flex items-center justify-center p-3 overflow-hidden relative"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #1b1e26 25%, transparent 25%), linear-gradient(-45deg, #1b1e26 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b1e26 75%), linear-gradient(-45deg, transparent 75%, #1b1e26 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                backgroundColor: '#13151b',
              }}
            >
              {previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt="Export preview"
                  className="max-w-full max-h-[420px] object-contain shadow-xl border border-white/10"
                />
              ) : (
                <span className="text-[11px] text-[var(--studio-ink-muted)]">
                  Preview ready
                </span>
              )}
            </div>

            <div className="mt-3 pt-2.5 border-t border-[var(--studio-border)] grid grid-cols-3 gap-2 text-[10.5px] shrink-0">
              <div className="p-2 rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                <div className="text-[var(--studio-ink-muted)]">Source Canvas</div>
                <div className="font-mono tabular-nums text-[var(--studio-ink)] mt-0.5">
                  {sourceWidth} × {sourceHeight}
                </div>
              </div>
              <div className="p-2 rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                <div className="text-[var(--studio-ink-muted)]">Alpha Channel</div>
                <div className="text-[var(--studio-ink)] mt-0.5">
                  {formatSpec.supportsAlpha ? 'Preserved (RGBA)' : 'Flattened (RGB)'}
                </div>
              </div>
              <div className="p-2 rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                <div className="text-[var(--studio-ink-muted)]">Target Format</div>
                <div className="font-mono text-[var(--studio-ink)] mt-0.5">
                  {formatSpec.shortLabel} ({formatSpec.extension.toUpperCase()})
                </div>
              </div>
            </div>
          </div>

          {/* Right: Format, Output Size, Quality & Fit Controls */}
          <div className="p-4 overflow-y-auto studio-scroll space-y-4">
            {/* File Name */}
            <div className="space-y-1">
              <label
                htmlFor="picture-export-filename"
                className="block text-[11px] font-medium text-[var(--studio-ink-secondary)]"
              >
                File Name
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="picture-export-filename"
                  type="text"
                  value={fileNameBase}
                  onChange={(e) => setFileNameBase(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-[11.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                />
                <span className="px-2 py-1.5 text-[11px] font-mono rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)] text-[var(--studio-ink-muted)] shrink-0">
                  .{formatSpec.extension}
                </span>
              </div>
            </div>

            {/* Format Grid (7 formats) */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--studio-ink)]">
                Export Format ({PHOTO_EXPORT_FORMATS.length} Available)
              </div>
              <div className="grid grid-cols-4 gap-1">
                {PHOTO_EXPORT_FORMATS.map((fmt) => {
                  const selected = format === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      data-testid={`picture-export-fmt-${fmt.extension}`}
                      onClick={() => setFormat(fmt.id)}
                      className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-[3px] border transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                          : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      {fmt.shortLabel}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10.5px] text-[var(--studio-ink-muted)]">
                {formatSpec.description}
              </p>
            </div>

            {/* Quality Slider */}
            {formatSpec.supportsQuality && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label
                    htmlFor="picture-export-quality"
                    className="text-[var(--studio-ink-secondary)]"
                  >
                    Compression Quality
                  </label>
                  <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                    {qualityPct}%
                  </span>
                </div>
                <input
                  id="picture-export-quality"
                  type="range"
                  min={40}
                  max={100}
                  step={1}
                  value={qualityPct}
                  onChange={(e) => setQualityPct(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            )}

            {/* Output Size Preset */}
            <div className="space-y-1.5 pt-2 border-t border-[var(--studio-border)]">
              <label
                htmlFor="picture-export-size-preset"
                className="block text-[11px] font-semibold text-[var(--studio-ink)]"
              >
                Output Size Preset ({PHOTO_OUTPUT_SIZE_PRESETS.length} Sizes)
              </label>
              <select
                id="picture-export-size-preset"
                data-testid="picture-export-size-select"
                value={sizePreset}
                onChange={(e) => {
                  const next = e.target.value as PhotoOutputSizePresetId;
                  setSizePreset(next);
                  const found = PHOTO_OUTPUT_SIZE_PRESETS.find((p) => p.id === next);
                  if (found?.width && found?.height) {
                    setCustomWidth(found.width);
                    setCustomHeight(found.height);
                  } else if (next === 'original') {
                    setCustomWidth(sourceWidth);
                    setCustomHeight(sourceHeight);
                  }
                }}
                className="w-full px-2.5 py-1.5 text-[11.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              >
                {presetCategories.map((cat) => (
                  <optgroup key={cat} label={cat}>
                    {PHOTO_OUTPUT_SIZE_PRESETS.filter((p) => p.category === cat).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>

              {/* Quick Scale % (when Original) */}
              {sizePreset === 'original' && (
                <div className="grid grid-cols-4 gap-1 pt-1">
                  {[50, 100, 150, 200].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setScalePct(pct)}
                      className={`py-1 text-[10.5px] font-mono rounded-[3px] border transition-colors ${
                        scalePct === pct
                          ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                          : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              )}

              {/* Exact Width × Height */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5 pt-1">
                <label className="space-y-1 text-[10.5px]">
                  <span className="text-[var(--studio-ink-muted)]">Width (px)</span>
                  <input
                    type="number"
                    min={16}
                    max={8192}
                    aria-label="Export output width in pixels"
                    value={sizePreset === 'custom' ? customWidth : targetDims.width}
                    onChange={(e) => handleCustomWidthChange(Number(e.target.value))}
                    className="w-full px-2 py-1.5 text-[11.5px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setLockAspect((v) => !v)}
                  aria-label={lockAspect ? 'Unlock export aspect ratio' : 'Lock export aspect ratio'}
                  title={lockAspect ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}
                  className={`mb-0.5 p-1.5 rounded-[3px] border transition-colors ${
                    lockAspect
                      ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                      : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                  }`}
                >
                  {lockAspect ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                </button>

                <label className="space-y-1 text-[10.5px]">
                  <span className="text-[var(--studio-ink-muted)]">Height (px)</span>
                  <input
                    type="number"
                    min={16}
                    max={8192}
                    aria-label="Export output height in pixels"
                    value={sizePreset === 'custom' ? customHeight : targetDims.height}
                    onChange={(e) => handleCustomHeightChange(Number(e.target.value))}
                    className="w-full px-2 py-1.5 text-[11.5px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                  />
                </label>
              </div>
            </div>

            {/* Fit Mode & Resampling */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--studio-border)]">
              <label className="space-y-1 text-[10.5px]">
                <span className="text-[var(--studio-ink-muted)]">Aspect Fit Mode</span>
                <select
                  value={fitMode}
                  onChange={(e) => setFitMode(e.target.value as PhotoExportFitMode)}
                  className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                >
                  <option value="cover">Cover (Crop to Fill)</option>
                  <option value="contain">Contain (Fit Inside)</option>
                  <option value="stretch">Stretch (Exact Fit)</option>
                </select>
              </label>

              <label className="space-y-1 text-[10.5px]">
                <span className="text-[var(--studio-ink-muted)]">Resampling</span>
                <select
                  value={resampleMode}
                  onChange={(e) => setResampleMode(e.target.value as PhotoResampleMode)}
                  className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                >
                  <option value="high">Bicubic / Lanczos High</option>
                  <option value="medium">Bilinear Smooth</option>
                  <option value="pixelated">Nearest (Pixel Art)</option>
                </select>
              </label>
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-4 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-muted)]">
            <Link2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <span>
              Non-destructive render · {effectiveExportDims.width}×{effectiveExportDims.height}px {formatSpec.shortLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[11.5px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isExportingBatch || isExportingSingle || totalPhotosCount === 0}
              onClick={() => void onExportBatchZip(currentOptions)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <FolderArchive className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
              <span>
                {isExportingBatch
                  ? 'Packaging ZIP...'
                  : `Batch Export All (${totalPhotosCount}) .ZIP`}
              </span>
            </button>
            <button
              type="button"
              data-testid="picture-export-confirm-btn"
              disabled={isExportingSingle || isExportingBatch}
              onClick={() => void onExportSingle(currentOptions)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-[11.5px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isExportingSingle ? 'Exporting...' : `Export ${formatSpec.shortLabel}`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

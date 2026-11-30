import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Lock,
  Maximize2,
  Scaling,
  Sparkles,
  Unlock,
  Wand2,
} from 'lucide-react';
import {
  computeResizedDimensions,
  type CanvasAnchor9,
  type PhotoResampleMode,
} from '../utils/photoEditorEngine';

export type AiUpscaleModelId =
  | 'gemini-nano-banana-2.1'
  | 'gemini-3-pro-image'
  | 'gemini-3.1-flash-lite-image';
export type AiUpscaleTargetSize = '2K' | '4K';
export type AiUpscaleStyleMode =
  | 'photo-realism'
  | 'portrait-studio'
  | 'album-artwork'
  | 'sharp-typography';

export interface PictureResizeUpscalePanelProps {
  width: number;
  height: number;
  isAiUpscaling: boolean;
  aiUpscaleError: string | null;
  onApplyImageResize: (
    nextWidth: number,
    nextHeight: number,
    resampleMode: PhotoResampleMode
  ) => void;
  onApplyCanvasResize: (
    nextWidth: number,
    nextHeight: number,
    anchor: CanvasAnchor9,
    fillHex: string | null
  ) => void;
  onRunLocalSuperRes: (factor: 2 | 4) => void;
  onRunGeminiAiUpscale: (options: {
    targetSize: AiUpscaleTargetSize;
    model: AiUpscaleModelId;
    styleMode: AiUpscaleStyleMode;
  }) => Promise<void>;
}

const ANCHOR_GRID: Array<{ id: CanvasAnchor9; label: string }> = [
  { id: 'tl', label: 'Top Left' },
  { id: 'tc', label: 'Top Center' },
  { id: 'tr', label: 'Top Right' },
  { id: 'ml', label: 'Middle Left' },
  { id: 'mc', label: 'Center' },
  { id: 'mr', label: 'Middle Right' },
  { id: 'bl', label: 'Bottom Left' },
  { id: 'bc', label: 'Bottom Center' },
  { id: 'br', label: 'Bottom Right' },
];

export function PictureResizeUpscalePanel({
  width,
  height,
  isAiUpscaling,
  aiUpscaleError,
  onApplyImageResize,
  onApplyCanvasResize,
  onRunLocalSuperRes,
  onRunGeminiAiUpscale,
}: PictureResizeUpscalePanelProps) {
  // Image Resize state
  const [imgW, setImgW] = useState<number>(width);
  const [imgH, setImgH] = useState<number>(height);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [resampleMode, setResampleMode] = useState<PhotoResampleMode>('high');

  // Canvas Resize state
  const [canvasW, setCanvasW] = useState<number>(width);
  const [canvasH, setCanvasH] = useState<number>(height);
  const [anchor, setAnchor] = useState<CanvasAnchor9>('mc');
  const [transparentBg, setTransparentBg] = useState<boolean>(true);
  const [canvasFillHex, setCanvasFillHex] = useState<string>('#0a0a0c');

  // Gemini AI Upscale state
  const [aiTargetSize, setAiTargetSize] = useState<AiUpscaleTargetSize>('2K');
  const [aiModel, setAiModel] = useState<AiUpscaleModelId>('gemini-nano-banana-2.1');
  const [aiStyle, setAiStyle] = useState<AiUpscaleStyleMode>('photo-realism');

  useEffect(() => {
    setImgW(width);
    setImgH(height);
    setCanvasW(width);
    setCanvasH(height);
  }, [width, height]);

  const handleImgWidthChange = (val: number) => {
    const next = computeResizedDimensions(width, height, val, imgH, lockAspect, 'width');
    setImgW(next.width);
    setImgH(next.height);
  };

  const handleImgHeightChange = (val: number) => {
    const next = computeResizedDimensions(width, height, imgW, val, lockAspect, 'height');
    setImgW(next.width);
    setImgH(next.height);
  };

  const handleQuickScale = (pct: number) => {
    const nextW = Math.max(16, Math.min(8192, Math.round((width * pct) / 100)));
    const nextH = Math.max(16, Math.min(8192, Math.round((height * pct) / 100)));
    setImgW(nextW);
    setImgH(nextH);
  };

  return (
    <div className="space-y-4">
      {/* SECTION 1: AI UPSCALE (GEMINI NEURAL + LOCAL SUPER-RES) */}
      <div
        data-testid="picture-ai-upscale-section"
        className="p-3 rounded-[4px] bg-[var(--studio-bg)]/80 border border-[var(--studio-accent)]/40 space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
            <span>AI Neural Upscale</span>
          </h3>
          <span className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
            Now {width}×{height}
          </span>
        </div>

        <p className="text-[10.5px] text-[var(--studio-ink-muted)] leading-relaxed">
          Restore micro-textures, sharpen soft edges, and upscale to 2K or 4K master resolution with full Undo support.
        </p>

        <div className="grid grid-cols-2 gap-1.5">
          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Target Resolution</span>
            <select
              aria-label="AI Upscale Target Resolution"
              value={aiTargetSize}
              onChange={(e) => setAiTargetSize(e.target.value as AiUpscaleTargetSize)}
              className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              <option value="2K">2K Master</option>
              <option value="4K">4K Ultra-HD</option>
            </select>
          </label>

          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">AI Engine</span>
            <select
              aria-label="AI Upscale Model"
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value as AiUpscaleModelId)}
              className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              <option value="gemini-nano-banana-2.1">Nano Banana 2.1 (2K/4K)</option>
              <option value="gemini-3-pro-image">Nano Banana Pro (2K/4K Detail)</option>
              <option value="gemini-3.1-flash-lite-image">Flash Lite (Fast Enhance)</option>
            </select>
          </label>
        </div>

        <label className="block space-y-1 text-[10px]">
          <span className="text-[var(--studio-ink-muted)]">Restoration Profile</span>
          <select
            aria-label="AI Restoration Profile"
            value={aiStyle}
            onChange={(e) => setAiStyle(e.target.value as AiUpscaleStyleMode)}
            className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
          >
            <option value="photo-realism">Photo Realism &amp; Film Detail</option>
            <option value="portrait-studio">Studio Portrait &amp; Natural Skin</option>
            <option value="album-artwork">Album Artwork &amp; Print Master</option>
            <option value="sharp-typography">Sharp Graphics &amp; Typography</option>
          </select>
        </label>

        <button
          type="button"
          data-testid="picture-gemini-upscale-btn"
          disabled={isAiUpscaling}
          onClick={() =>
            void onRunGeminiAiUpscale({
              targetSize: aiTargetSize,
              model: aiModel,
              styleMode: aiStyle,
            })
          }
          className="w-full py-2 px-3 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-60 text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          {isAiUpscaling ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Upscaling with AI Neural Engine...</span>
            </>
          ) : (
            <>
              <Wand2 className="w-3.5 h-3.5" />
              <span>Run Gemini AI Upscale ({aiTargetSize})</span>
            </>
          )}
        </button>

        {aiUpscaleError && (
          <div
            role="alert"
            className="p-2 rounded-[3px] bg-red-500/10 border border-red-500/35 text-[10.5px] text-red-200 flex items-start gap-1.5"
          >
            <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
            <span>{aiUpscaleError}</span>
          </div>
        )}

        {/* Instant Offline Local Super-Res Sharpen */}
        <div className="pt-2 border-t border-[var(--studio-border)] space-y-1.5">
          <div className="text-[10.5px] font-medium text-[var(--studio-ink-secondary)]">
            Instant Offline Local Super-Res (No API Key Needed)
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="picture-local-upscale-2x-btn"
              disabled={isAiUpscaling}
              onClick={() => onRunLocalSuperRes(2)}
              className="py-1.5 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[11px] font-medium text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              Local Super-Res 2×
            </button>
            <button
              type="button"
              data-testid="picture-local-upscale-4x-btn"
              disabled={isAiUpscaling}
              onClick={() => onRunLocalSuperRes(4)}
              className="py-1.5 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[11px] font-medium text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              Local Super-Res 4×
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 2: IMAGE RESIZE */}
      <div
        data-testid="picture-image-resize-section"
        className="p-3 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)] inline-flex items-center gap-1.5">
            <Scaling className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
            <span>Image Size (Resample)</span>
          </h3>
          <span className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
            {width}×{height}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {[50, 75, 150, 200].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => handleQuickScale(pct)}
              className="py-1 text-[10.5px] font-mono rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
            >
              {pct}%
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5">
          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Width (px)</span>
            <input
              type="number"
              min={16}
              max={8192}
              data-testid="picture-resize-width-input"
              aria-label="Image resize width"
              value={imgW}
              onChange={(e) => handleImgWidthChange(Number(e.target.value))}
              className="w-full px-2 py-1.5 text-[11.5px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            />
          </label>
          <button
            type="button"
            aria-label={lockAspect ? 'Unlock resize aspect ratio' : 'Lock resize aspect ratio'}
            onClick={() => setLockAspect((v) => !v)}
            className={`mb-0.5 p-1.5 rounded-[3px] border transition-colors ${
              lockAspect
                ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
            }`}
          >
            {lockAspect ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Height (px)</span>
            <input
              type="number"
              min={16}
              max={8192}
              data-testid="picture-resize-height-input"
              aria-label="Image resize height"
              value={imgH}
              onChange={(e) => handleImgHeightChange(Number(e.target.value))}
              className="w-full px-2 py-1.5 text-[11.5px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            />
          </label>
        </div>

        <label className="block space-y-1 text-[10px]">
          <span className="text-[var(--studio-ink-muted)]">Resampling Filter</span>
          <select
            aria-label="Image resize resampling filter"
            value={resampleMode}
            onChange={(e) => setResampleMode(e.target.value as PhotoResampleMode)}
            className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
          >
            <option value="high">Bicubic Smoother / High</option>
            <option value="medium">Bilinear Standard</option>
            <option value="pixelated">Nearest Neighbor (Hard Edges)</option>
          </select>
        </label>

        <button
          type="button"
          data-testid="picture-apply-resize-btn"
          onClick={() => onApplyImageResize(imgW, imgH, resampleMode)}
          className="w-full py-1.5 px-3 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-accent)]/60 text-[11.5px] font-semibold text-[var(--studio-ink)] transition-colors"
        >
          Apply Image Resize ({imgW}×{imgH})
        </button>
      </div>

      {/* SECTION 3: CANVAS SIZE (3x3 ANCHOR) */}
      <div className="p-3 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2.5">
        <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)] inline-flex items-center gap-1.5">
          <Maximize2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
          <span>Canvas Size (Expand / Crop Frame)</span>
        </h3>

        <div className="grid grid-cols-2 gap-1.5">
          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Canvas W (px)</span>
            <input
              type="number"
              min={16}
              max={8192}
              aria-label="Canvas resize width"
              value={canvasW}
              onChange={(e) => setCanvasW(Math.max(16, Math.min(8192, Number(e.target.value) || width)))}
              className="w-full px-2 py-1.5 text-[11.5px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            />
          </label>
          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Canvas H (px)</span>
            <input
              type="number"
              min={16}
              max={8192}
              aria-label="Canvas resize height"
              value={canvasH}
              onChange={(e) => setCanvasH(Math.max(16, Math.min(8192, Number(e.target.value) || height)))}
              className="w-full px-2 py-1.5 text-[11.5px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] text-[var(--studio-ink-muted)] mb-1">Anchor Point</div>
            <div className="grid grid-cols-3 gap-1 w-[84px]">
              {ANCHOR_GRID.map((cell) => (
                <button
                  key={cell.id}
                  type="button"
                  title={cell.label}
                  aria-label={`Canvas anchor ${cell.label}`}
                  onClick={() => setAnchor(cell.id)}
                  className={`h-6 rounded-[2px] border flex items-center justify-center transition-colors ${
                    anchor === cell.id
                      ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                      : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      anchor === cell.id ? 'bg-white' : 'bg-[var(--studio-ink-muted)]'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
              />
              <span>Transparent Extension</span>
            </label>
            {!transparentBg && (
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-[var(--studio-ink-muted)]">Canvas Fill</span>
                <input
                  type="color"
                  aria-label="Canvas extension background color"
                  value={canvasFillHex}
                  onChange={(e) => setCanvasFillHex(e.target.value)}
                  className="w-7 h-5 bg-transparent cursor-pointer"
                />
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          data-testid="picture-apply-canvas-resize-btn"
          onClick={() =>
            onApplyCanvasResize(canvasW, canvasH, anchor, transparentBg ? null : canvasFillHex)
          }
          className="w-full py-1.5 px-3 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[11px] font-medium text-[var(--studio-ink)] transition-colors"
        >
          Apply Canvas Size ({canvasW}×{canvasH})
        </button>
      </div>
    </div>
  );
}

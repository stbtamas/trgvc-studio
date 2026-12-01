import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Loader2,
  Lock,
  Maximize2,
  Scaling,
  Sparkles,
  Unlock,
  Wand2,
} from 'lucide-react';
import {
  type CanvasAnchor9,
  type PhotoResampleMode,
} from '../utils/photoEditorEngine';
import {
  AI_UPSCALE_RESOLUTION_TIERS,
  clampUpscaleDimension,
  computeFreeCustomDimensions,
  computeUpscaleTargetSpec,
  type AiUpscaleAspectPreset,
  type AiUpscaleFitMode,
  type AiUpscaleGeminiImageSize,
  type AiUpscaleResolutionPreset,
  type AiUpscaleStyleMode,
} from '../utils/aiImageUpscale';

export type AiUpscaleModelId =
  | 'gemini-nano-banana-2.1'
  | 'gemini-3-pro-image'
  | 'gemini-3.1-flash-lite-image';
export type AiUpscaleTargetSize = AiUpscaleGeminiImageSize;
export type { AiUpscaleStyleMode };

export interface GeminiAiUpscaleRequestOptions {
  targetSize: AiUpscaleTargetSize;
  targetWidth: number;
  targetHeight: number;
  aspectPreset: AiUpscaleAspectPreset;
  resolutionPreset: AiUpscaleResolutionPreset;
  geminiAspectRatio: string;
  isAspectRatioChanged: boolean;
  fitMode: AiUpscaleFitMode;
  model: AiUpscaleModelId;
  styleMode: AiUpscaleStyleMode;
}

export interface PictureResizeUpscalePanelProps {
  width: number;
  height: number;
  isAiUpscaling: boolean;
  aiUpscaleError: string | null;
  onApplyImageResize: (
    nextWidth: number,
    nextHeight: number,
    resampleMode: PhotoResampleMode,
    fitMode?: AiUpscaleFitMode
  ) => void;
  onApplyCanvasResize: (
    nextWidth: number,
    nextHeight: number,
    anchor: CanvasAnchor9,
    fillHex: string | null
  ) => void;
  onRunLocalSuperRes: (factor: 2 | 4) => void;
  onRunLocalTargetUpscale?: (
    targetWidth: number,
    targetHeight: number,
    fitMode: AiUpscaleFitMode
  ) => void;
  onRunGeminiAiUpscale: (options: GeminiAiUpscaleRequestOptions) => Promise<void>;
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

const QUICK_ASPECT_BUTTONS: ReadonlyArray<{
  id: AiUpscaleAspectPreset;
  label: string;
  sub: string;
}> = [
  { id: '16:9', label: '16:9', sub: 'Wide' },
  { id: '9:16', label: '9:16', sub: 'Vertical' },
  { id: 'original', label: 'Orig', sub: 'Keep' },
  { id: '1:1', label: '1:1', sub: 'Square' },
  { id: 'custom', label: 'Free', sub: 'Custom' },
];

export function PictureResizeUpscalePanel({
  width,
  height,
  isAiUpscaling,
  aiUpscaleError,
  onApplyImageResize,
  onApplyCanvasResize,
  onRunLocalSuperRes,
  onRunLocalTargetUpscale,
  onRunGeminiAiUpscale,
}: PictureResizeUpscalePanelProps) {
  // AI Upscale target configuration (16:9 / 9:16 / Original / 1:1 / Free Custom + 720p/1080p/1440p/2160p)
  const [aiAspectPreset, setAiAspectPreset] = useState<AiUpscaleAspectPreset>(() =>
    height > width * 1.15 ? '9:16' : '16:9'
  );
  const [aiResolutionPreset, setAiResolutionPreset] =
    useState<AiUpscaleResolutionPreset>('1080p');
  const [aiCustomW, setAiCustomW] = useState<number>(1920);
  const [aiCustomH, setAiCustomH] = useState<number>(1080);
  const [aiLockAspect, setAiLockAspect] = useState<boolean>(false);
  const [aiFitMode, setAiFitMode] = useState<AiUpscaleFitMode>('cover');
  const [aiModel, setAiModel] = useState<AiUpscaleModelId>('gemini-nano-banana-2.1');
  const [aiStyle, setAiStyle] = useState<AiUpscaleStyleMode>('photo-realism');

  // Direct Image Resize state
  const [imgW, setImgW] = useState<number>(width);
  const [imgH, setImgH] = useState<number>(height);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [imgFitMode, setImgFitMode] = useState<AiUpscaleFitMode>('cover');
  const [resampleMode, setResampleMode] = useState<PhotoResampleMode>('high');

  // Canvas Resize state
  const [canvasW, setCanvasW] = useState<number>(width);
  const [canvasH, setCanvasH] = useState<number>(height);
  const [anchor, setAnchor] = useState<CanvasAnchor9>('mc');
  const [transparentBg, setTransparentBg] = useState<boolean>(true);
  const [canvasFillHex, setCanvasFillHex] = useState<string>('#0a0a0c');

  useEffect(() => {
    setImgW(width);
    setImgH(height);
    setCanvasW(width);
    setCanvasH(height);
  }, [width, height]);

  const targetSpec = useMemo(
    () =>
      computeUpscaleTargetSpec({
        sourceWidth: width,
        sourceHeight: height,
        aspectPreset: aiAspectPreset,
        resolutionPreset: aiResolutionPreset,
        customWidth: aiCustomW,
        customHeight: aiCustomH,
      }),
    [width, height, aiAspectPreset, aiResolutionPreset, aiCustomW, aiCustomH]
  );

  // Sync displayed WxH inputs when switching presets (outside free custom mode)
  useEffect(() => {
    if (aiAspectPreset !== 'custom' && aiResolutionPreset !== 'custom') {
      setAiCustomW(targetSpec.targetWidth);
      setAiCustomH(targetSpec.targetHeight);
    }
  }, [aiAspectPreset, aiResolutionPreset, targetSpec.targetWidth, targetSpec.targetHeight]);

  const handleSelectAspectPreset = (preset: AiUpscaleAspectPreset) => {
    setAiAspectPreset(preset);
    if (preset === 'custom') {
      setAiResolutionPreset('custom');
      setAiLockAspect(false);
    } else if (aiResolutionPreset === 'custom') {
      setAiResolutionPreset('1080p');
    }
  };

  const handleSelectResolutionTier = (tier: Exclude<AiUpscaleResolutionPreset, 'custom'>) => {
    setAiResolutionPreset(tier);
    if (aiAspectPreset === 'custom') {
      setAiAspectPreset(aiCustomH > aiCustomW ? '9:16' : '16:9');
    }
  };

  const handleAiCustomWidthChange = (rawVal: number) => {
    const next = computeFreeCustomDimensions(
      aiCustomW || width,
      aiCustomH || height,
      rawVal,
      aiCustomH,
      aiLockAspect,
      'width'
    );
    setAiAspectPreset('custom');
    setAiResolutionPreset('custom');
    setAiCustomW(next.width);
    setAiCustomH(next.height);
  };

  const handleAiCustomHeightChange = (rawVal: number) => {
    const next = computeFreeCustomDimensions(
      aiCustomW || width,
      aiCustomH || height,
      aiCustomW,
      rawVal,
      aiLockAspect,
      'height'
    );
    setAiAspectPreset('custom');
    setAiResolutionPreset('custom');
    setAiCustomW(next.width);
    setAiCustomH(next.height);
  };

  const handleSwapAiDimensions = () => {
    if (aiAspectPreset === '16:9') {
      setAiAspectPreset('9:16');
      return;
    }
    if (aiAspectPreset === '9:16') {
      setAiAspectPreset('16:9');
      return;
    }
    setAiAspectPreset('custom');
    setAiResolutionPreset('custom');
    setAiCustomW(targetSpec.targetHeight);
    setAiCustomH(targetSpec.targetWidth);
  };

  const handleImgWidthChange = (val: number) => {
    const next = computeFreeCustomDimensions(
      width,
      height,
      val,
      imgH,
      lockAspect,
      'width'
    );
    setImgW(next.width);
    setImgH(next.height);
  };

  const handleImgHeightChange = (val: number) => {
    const next = computeFreeCustomDimensions(
      width,
      height,
      imgW,
      val,
      lockAspect,
      'height'
    );
    setImgW(next.width);
    setImgH(next.height);
  };

  const handleQuickScale = (pct: number) => {
    const nextW = clampUpscaleDimension(Math.round((width * pct) / 100), width);
    const nextH = clampUpscaleDimension(Math.round((height * pct) / 100), height);
    setImgW(nextW);
    setImgH(nextH);
  };

  const handleQuickResizePreset = (w: number, h: number) => {
    setLockAspect(false);
    setImgW(w);
    setImgH(h);
  };

  const activeAspectForPreview: AiUpscaleAspectPreset =
    aiAspectPreset === 'custom'
      ? aiCustomH > aiCustomW
        ? '9:16'
        : '16:9'
      : aiAspectPreset;

  return (
    <div className="space-y-4">
      {/* SECTION 1: AI UPSCALE & SMART REFRAME */}
      <div
        data-testid="picture-ai-upscale-section"
        className="p-3 rounded-[4px] bg-[var(--studio-bg)]/80 border border-[var(--studio-accent)]/40 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)] inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
            <span>AI Neural Upscale &amp; Size</span>
          </h3>
          <span
            data-testid="picture-current-dims"
            className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)]"
          >
            Now {width}×{height}
          </span>
        </div>

        {/* Aspect Ratio Selector (16:9, 9:16, Original, 1:1, Free Custom) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium text-[var(--studio-ink-muted)]">
              Aspect Ratio
            </span>
            <button
              type="button"
              data-testid="ai-upscale-swap-dims"
              onClick={handleSwapAiDimensions}
              title="Swap Width and Height (16:9 ↔ 9:16)"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
            >
              <ArrowLeftRight className="w-2.5 h-2.5" />
              <span>Swap W↔H</span>
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {QUICK_ASPECT_BUTTONS.map((opt) => {
              const active = aiAspectPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`ai-upscale-aspect-${opt.id.replace(':', '-')}`}
                  aria-pressed={active}
                  onClick={() => handleSelectAspectPreset(opt.id)}
                  className={`py-1.5 px-1 rounded-[3px] border text-center transition-colors ${
                    active
                      ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                      : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  <span className="block text-[10.5px] font-semibold leading-tight">
                    {opt.label}
                  </span>
                  <span className="block text-[9px] text-[var(--studio-ink-muted)] leading-tight mt-0.5">
                    {opt.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Resolution Tiers: 720p, 1080p, 1440p, 2160p (4K) */}
        <div className="space-y-1">
          <span className="block text-[10px] font-medium text-[var(--studio-ink-muted)]">
            Target Resolution (HD → 4K)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {AI_UPSCALE_RESOLUTION_TIERS.map((tier) => {
              const tierSpec = computeUpscaleTargetSpec({
                sourceWidth: width,
                sourceHeight: height,
                aspectPreset: activeAspectForPreview,
                resolutionPreset: tier.id,
              });
              const active = aiResolutionPreset === tier.id && aiAspectPreset !== 'custom';
              return (
                <button
                  key={tier.id}
                  type="button"
                  data-testid={`ai-upscale-res-${tier.id}`}
                  aria-pressed={active}
                  onClick={() => handleSelectResolutionTier(tier.id)}
                  className={`px-2 py-1.5 rounded-[3px] border text-left transition-colors ${
                    active
                      ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                      : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold">{tier.label}</span>
                    <span className="text-[9px] font-mono uppercase text-[var(--studio-accent-strong)]">
                      {tier.badge}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)] mt-0.5">
                    {tierSpec.targetWidth}×{tierSpec.targetHeight}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Free Custom Pixel Size Controls */}
        <div className="space-y-1.5 pt-1 border-t border-[var(--studio-border)]/70">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium text-[var(--studio-ink-muted)]">
              Free Custom Size (px)
            </span>
            <span
              data-testid="ai-upscale-target-readout"
              className="text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)]"
            >
              {targetSpec.targetWidth}×{targetSpec.targetHeight} · {targetSpec.megapixels} MP
            </span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5">
            <label className="space-y-0.5 text-[10px]">
              <span className="text-[var(--studio-ink-muted)]">Width</span>
              <input
                type="number"
                min={64}
                max={7680}
                data-testid="ai-upscale-custom-width"
                aria-label="AI upscale target width"
                value={aiCustomW}
                onChange={(e) => handleAiCustomWidthChange(Number(e.target.value))}
                className="w-full px-2 py-1 text-[11px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              />
            </label>
            <button
              type="button"
              data-testid="ai-upscale-lock-aspect"
              aria-label={aiLockAspect ? 'Unlock custom upscale aspect ratio' : 'Lock custom upscale aspect ratio'}
              title={aiLockAspect ? 'Aspect ratio locked' : 'Free width & height unlocked'}
              onClick={() => setAiLockAspect((v) => !v)}
              className={`mb-0.5 p-1.5 rounded-[3px] border transition-colors ${
                aiLockAspect
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
              }`}
            >
              {aiLockAspect ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
            </button>
            <label className="space-y-0.5 text-[10px]">
              <span className="text-[var(--studio-ink-muted)]">Height</span>
              <input
                type="number"
                min={64}
                max={7680}
                data-testid="ai-upscale-custom-height"
                aria-label="AI upscale target height"
                value={aiCustomH}
                onChange={(e) => handleAiCustomHeightChange(Number(e.target.value))}
                className="w-full px-2 py-1 text-[11px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
              />
            </label>
          </div>

          {targetSpec.isAspectRatioChanged && (
            <div className="px-2 py-1 rounded-[3px] bg-[var(--studio-accent)]/10 border border-[var(--studio-accent)]/30 text-[10px] text-[var(--studio-ink-secondary)]">
              AI will reframe &amp; expand scene edges to exact{' '}
              <strong className="text-[var(--studio-ink)]">
                {targetSpec.targetWidth}×{targetSpec.targetHeight}
              </strong>{' '}
              ({targetSpec.aspectLabel}) without stretching.
            </div>
          )}
        </div>

        {/* Engine, Framing Fit, & Restoration Profile */}
        <div className="grid grid-cols-2 gap-1.5">
          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">AI Engine</span>
            <select
              aria-label="AI Upscale Model"
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value as AiUpscaleModelId)}
              className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              <option value="gemini-nano-banana-2.1">Nano Banana 2.1</option>
              <option value="gemini-3-pro-image">Nano Banana Pro</option>
              <option value="gemini-3.1-flash-lite-image">Flash Lite (Fast)</option>
            </select>
          </label>

          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Exact Frame Fit</span>
            <select
              aria-label="AI Upscale Frame Fit Mode"
              data-testid="ai-upscale-fit-select"
              value={aiFitMode}
              onChange={(e) => setAiFitMode(e.target.value as AiUpscaleFitMode)}
              className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              <option value="cover">Smart Fill (No Bars)</option>
              <option value="contain">Fit Whole Image</option>
              <option value="stretch">Exact Stretch</option>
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
              targetSize: targetSpec.geminiImageSize,
              targetWidth: targetSpec.targetWidth,
              targetHeight: targetSpec.targetHeight,
              aspectPreset: aiAspectPreset,
              resolutionPreset: aiResolutionPreset,
              geminiAspectRatio: targetSpec.geminiAspectRatio,
              isAspectRatioChanged: targetSpec.isAspectRatioChanged,
              fitMode: aiFitMode,
              model: aiModel,
              styleMode: aiStyle,
            })
          }
          className="w-full py-2 px-3 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-60 text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          {isAiUpscaling ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                AI Upscaling to {targetSpec.targetWidth}×{targetSpec.targetHeight}...
              </span>
            </>
          ) : (
            <>
              <Wand2 className="w-3.5 h-3.5" />
              <span>
                AI Upscale → {targetSpec.targetWidth}×{targetSpec.targetHeight} (
                {aiResolutionPreset === 'custom' ? 'Custom' : aiResolutionPreset})
              </span>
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
          {onRunLocalTargetUpscale && (
            <button
              type="button"
              data-testid="picture-local-upscale-target-btn"
              disabled={isAiUpscaling}
              onClick={() =>
                onRunLocalTargetUpscale(
                  targetSpec.targetWidth,
                  targetSpec.targetHeight,
                  aiFitMode
                )
              }
              className="w-full py-1.5 px-2.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-accent)]/55 text-[11px] font-semibold text-[var(--studio-ink)] transition-colors"
            >
              Offline Super-Res → {targetSpec.targetWidth}×{targetSpec.targetHeight}
            </button>
          )}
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

      {/* SECTION 2: FREE IMAGE RESIZE */}
      <div
        data-testid="picture-image-resize-section"
        className="p-3 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)] inline-flex items-center gap-1.5">
            <Scaling className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
            <span>Free Image Size (Resample)</span>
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

        <div className="grid grid-cols-4 gap-1">
          {[
            { label: '720p', w: 1280, h: 720 },
            { label: '1080p', w: 1920, h: 1080 },
            { label: '1440p', w: 2560, h: 1440 },
            { label: '4K', w: 3840, h: 2160 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              title={`${preset.w}×${preset.h} (16:9)`}
              onClick={() => handleQuickResizePreset(preset.w, preset.h)}
              className="py-1 text-[10px] font-mono rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5">
          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Width (px)</span>
            <input
              type="number"
              min={64}
              max={7680}
              data-testid="picture-resize-width-input"
              aria-label="Image resize width"
              value={imgW}
              onChange={(e) => handleImgWidthChange(Number(e.target.value))}
              className="w-full px-2 py-1.5 text-[11.5px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            />
          </label>
          <button
            type="button"
            data-testid="picture-resize-lock-aspect"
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
              min={64}
              max={7680}
              data-testid="picture-resize-height-input"
              aria-label="Image resize height"
              value={imgH}
              onChange={(e) => handleImgHeightChange(Number(e.target.value))}
              className="w-full px-2 py-1.5 text-[11.5px] font-mono tabular-nums rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Fit Mode</span>
            <select
              aria-label="Image resize fit mode"
              value={imgFitMode}
              onChange={(e) => setImgFitMode(e.target.value as AiUpscaleFitMode)}
              className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              <option value="cover">Smart Fill (Cover)</option>
              <option value="contain">Fit Inside (Contain)</option>
              <option value="stretch">Free Stretch</option>
            </select>
          </label>

          <label className="space-y-1 text-[10px]">
            <span className="text-[var(--studio-ink-muted)]">Resampling</span>
            <select
              aria-label="Image resize resampling filter"
              value={resampleMode}
              onChange={(e) => setResampleMode(e.target.value as PhotoResampleMode)}
              className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              <option value="high">Bicubic High</option>
              <option value="medium">Bilinear</option>
              <option value="pixelated">Nearest Neighbor</option>
            </select>
          </label>
        </div>

        <button
          type="button"
          data-testid="picture-apply-resize-btn"
          onClick={() => onApplyImageResize(imgW, imgH, resampleMode, imgFitMode)}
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

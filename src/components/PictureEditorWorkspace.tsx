import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Aperture,
  Columns2,
  Copy,
  Crop,
  Download,
  Eraser,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  FolderArchive,
  Frame,
  ImagePlus,
  Layers,
  MousePointer2,
  Paintbrush,
  PanelLeft,
  RotateCcw,
  RotateCw,
  Send,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  applyPhotoPresetWithStrength,
  applySpotHealToRgba,
  computeAutoTonePatch,
  computeImageHistogram,
  createBrowserZipBytes,
  DEFAULT_PHOTO_DEVELOP_SETTINGS,
  isDefaultPhotoDevelopSettings,
  normalizePhotoDevelopSettings,
  PHOTO_LUT_PRESETS,
  PHOTO_PRESET_CATEGORIES,
  processPhotoRgbaBuffer,
  resolveCropRect,
  type BrushStrokeItem,
  type PhotoCropAspectId,
  type PhotoDevelopSettings,
  type PhotoFrameStyleId,
  type PhotoHistogramResult,
  type PhotoPresetCategory,
  type PhotoToneCurveId,
  type SpotHealPoint,
  type TrgvcWatermarkPosition,
} from '../utils/photoEditorEngine';
import { drawTrgvcCrestOnCanvas } from './TrgvcBrandMark';

export interface PictureEditorWorkspaceProps {
  onApplyToAudioStage?: (file: File) => void;
  onSendToAiImageLab?: (dataUrl: string, name: string) => void;
  externalImportedPhoto?: { id: string; dataUrl: string; name: string } | null;
  onNotify?: (message: string) => void;
}

interface PhotoAssetItem {
  id: string;
  name: string;
  width: number;
  height: number;
  sourceCanvas: HTMLCanvasElement;
  thumbnailUrl: string;
  settings: PhotoDevelopSettings;
  spotHeals: SpotHealPoint[];
  brushStrokes: BrushStrokeItem[];
}

type DarkroomToolId = 'loupe' | 'heal' | 'brush' | 'crop';
type InspectorTabId = 'develop' | 'color' | 'fx' | 'overlays' | 'presets';
type ExportFormatId = 'image/png' | 'image/jpeg' | 'image/webp';
type ExportTargetSizeId = 'original' | '4k-uhd' | 'cover-1080' | 'thumb-720';

function createProceduralSampleCanvas(
  kind: 'concert' | 'sunset' | 'vinyl',
  width = 1280,
  height = 800
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  if (kind === 'concert') {
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#090d1a');
    bg.addColorStop(0.5, '#131d38');
    bg.addColorStop(1, '#1e1035');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Volumetric concert stage beams
    const beamColors = [
      'rgba(56, 189, 248, 0.28)',
      'rgba(168, 85, 247, 0.26)',
      'rgba(59, 130, 246, 0.25)',
      'rgba(236, 72, 153, 0.20)',
    ];
    for (let i = 0; i < 6; i += 1) {
      const topX = width * (0.18 + i * 0.13);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(topX - 18, 0);
      ctx.lineTo(topX + 18, 0);
      ctx.lineTo(topX + 220 - i * 35, height);
      ctx.lineTo(topX - 220 - i * 20, height);
      ctx.closePath();
      const g = ctx.createLinearGradient(topX, 0, topX, height);
      g.addColorStop(0, beamColors[i % beamColors.length]);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }

    // Stage horizon & luminous center orb
    const orb = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      20,
      width * 0.5,
      height * 0.48,
      height * 0.36
    );
    orb.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    orb.addColorStop(0.25, 'rgba(96, 165, 250, 0.55)');
    orb.addColorStop(0.65, 'rgba(139, 92, 246, 0.18)');
    orb.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#070910';
    ctx.fillRect(0, height * 0.78, width, height * 0.22);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, height * 0.78);
    ctx.lineTo(width, height * 0.78);
    ctx.stroke();
  } else if (kind === 'sunset') {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#172554');
    sky.addColorStop(0.38, '#7c2d12');
    sky.addColorStop(0.62, '#f97316');
    sky.addColorStop(0.76, '#fde047');
    sky.addColorStop(1, '#0f172a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Sun disc
    const sun = ctx.createRadialGradient(
      width * 0.62,
      height * 0.56,
      10,
      width * 0.62,
      height * 0.56,
      170
    );
    sun.addColorStop(0, '#fffbeb');
    sun.addColorStop(0.35, 'rgba(253, 224, 71, 0.85)');
    sun.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, width, height);

    // Layered mountain ridges
    const ridges = [
      { yBase: 0.64, amp: 75, freq: 0.0045, fill: '#311b3b' },
      { yBase: 0.73, amp: 55, freq: 0.0065, fill: '#1e1633' },
      { yBase: 0.83, amp: 36, freq: 0.009, fill: '#0c0a1d' },
    ];
    ridges.forEach((r, idx) => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 16) {
        const y =
          height * r.yBase -
          Math.sin(x * r.freq + idx * 1.7) * r.amp -
          Math.cos(x * r.freq * 2.3) * (r.amp * 0.35);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = r.fill;
      ctx.fill();
    });
  } else {
    // Studio Vinyl & Warm Tungsten Sleeve Macro
    const bg = ctx.createRadialGradient(
      width * 0.35,
      height * 0.35,
      40,
      width * 0.5,
      height * 0.5,
      width * 0.75
    );
    bg.addColorStop(0, '#292524');
    bg.addColorStop(0.6, '#171717');
    bg.addColorStop(1, '#0a0a0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const cx = width * 0.52;
    const cy = height * 0.5;
    const maxR = Math.min(width, height) * 0.42;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
    ctx.fillStyle = '#0e0f12';
    ctx.fill();

    for (let r = maxR * 0.38; r < maxR * 0.96; r += 6) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = r % 12 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Center record label
    const lblGrad = ctx.createLinearGradient(cx - 90, cy - 90, cx + 90, cy + 90);
    lblGrad.addColorStop(0, '#f59e0b');
    lblGrad.addColorStop(1, '#dc2626');
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = lblGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0a0a';
    ctx.fill();
  }

  return c;
}

function makeThumbnailDataUrl(canvas: HTMLCanvasElement): string {
  const thumb = document.createElement('canvas');
  thumb.width = 160;
  thumb.height = Math.max(90, Math.round((160 * canvas.height) / Math.max(1, canvas.width)));
  const tctx = thumb.getContext('2d');
  if (tctx) {
    tctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
  }
  return thumb.toDataURL('image/jpeg', 0.8);
}

function buildRenderedPhotoCanvas(
  asset: PhotoAssetItem,
  mode: 'after' | 'before',
  maxEdgePx?: number
): HTMLCanvasElement {
  const s =
    mode === 'before'
      ? {
          ...DEFAULT_PHOTO_DEVELOP_SETTINGS,
          rotateQuarterTurns: asset.settings.rotateQuarterTurns,
          straightenDeg: asset.settings.straightenDeg,
          flipX: asset.settings.flipX,
          flipY: asset.settings.flipY,
          cropAspect: asset.settings.cropAspect,
          zoomCrop: asset.settings.zoomCrop,
        }
      : normalizePhotoDevelopSettings(asset.settings);

  const swappedAxes = s.rotateQuarterTurns === 1 || s.rotateQuarterTurns === 3;
  const rotW = swappedAxes ? asset.height : asset.width;
  const rotH = swappedAxes ? asset.width : asset.height;

  const crop = resolveCropRect(rotW, rotH, s.cropAspect, s.zoomCrop);
  const scale = maxEdgePx ? Math.min(1, maxEdgePx / Math.max(crop.sw, crop.sh)) : 1;
  const outW = Math.max(16, Math.round(crop.sw * scale));
  const outH = Math.max(16, Math.round(crop.sh * scale));

  // Step 1: Rotate & flip onto intermediate canvas
  const oriented = document.createElement('canvas');
  oriented.width = Math.max(16, Math.round(rotW * scale));
  oriented.height = Math.max(16, Math.round(rotH * scale));
  const octx = oriented.getContext('2d');
  if (octx) {
    octx.save();
    octx.translate(oriented.width * 0.5, oriented.height * 0.5);
    const totalRad =
      (s.rotateQuarterTurns * 90 * Math.PI) / 180 + (s.straightenDeg * Math.PI) / 180;
    octx.rotate(totalRad);
    // Slight auto-overscan when straightening so corners never show black triangles
    const straightenScale =
      Math.abs(s.straightenDeg) > 0.1
        ? 1 + Math.abs(Math.sin((s.straightenDeg * Math.PI) / 180)) * 1.35
        : 1;
    octx.scale(
      (s.flipX ? -1 : 1) * straightenScale,
      (s.flipY ? -1 : 1) * straightenScale
    );
    const drawW = Math.round(asset.width * scale);
    const drawH = Math.round(asset.height * scale);
    octx.drawImage(asset.sourceCanvas, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    octx.restore();
  }

  // Step 2: Crop into output canvas
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return outCanvas;

  ctx.drawImage(
    oriented,
    Math.round(crop.sx * scale),
    Math.round(crop.sy * scale),
    outW,
    outH,
    0,
    0,
    outW,
    outH
  );

  if (mode === 'before') {
    return outCanvas;
  }

  // Step 3: Pixel grading + Spot Heal
  const imgData = ctx.getImageData(0, 0, outW, outH);
  for (const heal of asset.spotHeals) {
    applySpotHealToRgba(
      imgData.data,
      outW,
      outH,
      heal.xNorm * outW,
      heal.yNorm * outH,
      Math.max(3, heal.radiusNorm * Math.min(outW, outH))
    );
  }

  const graded = isDefaultPhotoDevelopSettings(s)
    ? imgData.data
    : processPhotoRgbaBuffer(imgData.data, outW, outH, s);

  const gradedData = new ImageData(new Uint8ClampedArray(graded), outW, outH);
  ctx.putImageData(gradedData, 0, 0);

  // Step 4: Freehand retouch/paint strokes
  for (const stroke of asset.brushStrokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, stroke.sizeNorm * Math.min(outW, outH));
    if (stroke.points.length === 1) {
      ctx.beginPath();
      ctx.arc(
        stroke.points[0].xNorm * outW,
        stroke.points[0].yNorm * outH,
        ctx.lineWidth * 0.5,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].xNorm * outW, stroke.points[0].yNorm * outH);
      for (let i = 1; i < stroke.points.length; i += 1) {
        ctx.lineTo(stroke.points[i].xNorm * outW, stroke.points[i].yNorm * outH);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Step 5: Frame Styles
  if (s.frameStyle === 'cinema-letterbox') {
    const barH = Math.round(outH * 0.11);
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, outW, barH);
    ctx.fillRect(0, outH - barH, outW, barH);
  } else if (s.frameStyle === 'gallery-white') {
    const pad = Math.max(10, Math.round(Math.min(outW, outH) * 0.045));
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = pad * 2;
    ctx.strokeRect(0, 0, outW, outH);
  } else if (s.frameStyle === 'vinyl-sleeve') {
    const pad = Math.max(8, Math.round(Math.min(outW, outH) * 0.03));
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = pad * 2;
    ctx.strokeRect(0, 0, outW, outH);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, pad, outW - pad * 2, outH - pad * 2);
  } else if (s.frameStyle === 'keyline') {
    const inset = Math.max(12, Math.round(Math.min(outW, outH) * 0.035));
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = Math.max(1.5, Math.round(Math.min(outW, outH) * 0.003));
    ctx.strokeRect(inset, inset, outW - inset * 2, outH - inset * 2);
  }

  // Step 6: Typography Overlay
  if (s.textOverlay.enabled && (s.textOverlay.title.trim() || s.textOverlay.subtitle.trim())) {
    const minDim = Math.min(outW, outH);
    const titlePx = Math.max(18, Math.round(minDim * 0.068 * (s.textOverlay.sizePct / 100)));
    const subPx = Math.max(11, Math.round(titlePx * 0.36));
    const margin = Math.round(minDim * 0.065);

    if (s.textOverlay.scrim) {
      const grad =
        s.textOverlay.position === 'top-left'
          ? ctx.createLinearGradient(0, 0, 0, outH * 0.42)
          : ctx.createLinearGradient(0, outH, 0, outH * 0.52);
      grad.addColorStop(0, 'rgba(0,0,0,0.72)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.save();
    ctx.fillStyle = s.textOverlay.color || '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 12;

    if (s.textOverlay.position === 'center') {
      ctx.textAlign = 'center';
      ctx.font = `800 ${titlePx}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(s.textOverlay.title, outW * 0.5, outH * 0.5);
      if (s.textOverlay.subtitle.trim()) {
        ctx.font = `600 ${subPx}px "JetBrains Mono", monospace`;
        ctx.globalAlpha = 0.85;
        ctx.fillText(s.textOverlay.subtitle, outW * 0.5, outH * 0.5 + subPx * 1.65);
      }
    } else if (s.textOverlay.position === 'top-left') {
      ctx.textAlign = 'left';
      ctx.font = `800 ${titlePx}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(s.textOverlay.title, margin, margin + titlePx * 0.85);
      if (s.textOverlay.subtitle.trim()) {
        ctx.font = `600 ${subPx}px "JetBrains Mono", monospace`;
        ctx.globalAlpha = 0.85;
        ctx.fillText(s.textOverlay.subtitle, margin, margin + titlePx * 0.85 + subPx * 1.55);
      }
    } else {
      ctx.textAlign = 'left';
      const baseY = outH - margin - (s.textOverlay.subtitle.trim() ? subPx * 1.6 : 0);
      ctx.font = `800 ${titlePx}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(s.textOverlay.title, margin, baseY);
      if (s.textOverlay.subtitle.trim()) {
        ctx.font = `600 ${subPx}px "JetBrains Mono", monospace`;
        ctx.globalAlpha = 0.85;
        ctx.fillText(s.textOverlay.subtitle, margin, baseY + subPx * 1.55);
      }
    }
    ctx.restore();
  }

  // Step 7: TRGVC Vector Emblem Stamp
  if (s.trgvcWatermark) {
    const minDim = Math.min(outW, outH);
    const pad = Math.round(minDim * 0.045);
    if (s.trgvcWatermarkPosition === 'center-crest') {
      const crestSize = Math.round(minDim * 0.28);
      drawTrgvcCrestOnCanvas(
        ctx,
        (outW - crestSize) * 0.5,
        (outH - crestSize * 1.15) * 0.5,
        crestSize,
        s.trgvcWatermarkOpacity,
        true
      );
    } else {
      const crestSize = Math.max(36, Math.round(minDim * 0.095));
      const x =
        s.trgvcWatermarkPosition === 'bottom-left' ? pad : outW - crestSize - pad;
      const y =
        s.trgvcWatermarkPosition === 'top-right' ? pad : outH - crestSize * 1.25 - pad;
      drawTrgvcCrestOnCanvas(ctx, x, y, crestSize, s.trgvcWatermarkOpacity, true);
    }
  }

  return outCanvas;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue?: number;
  onChange: (next: number) => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  defaultValue = 0,
  onChange,
}: SliderRowProps) {
  const formatted =
    step < 1 ? `${value > 0 ? '+' : ''}${value.toFixed(2)}${unit}` : `${value > 0 && min < 0 ? '+' : ''}${Math.round(value)}${unit}`;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <button
          type="button"
          onClick={() => onChange(defaultValue)}
          title={`Double-click or click label to reset ${label}`}
          className="text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors text-left"
        >
          {label}
        </button>
        <span className="font-mono tabular-nums text-[10.5px] text-[var(--studio-ink)]">
          {formatted}
        </span>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

export function PictureEditorWorkspace({
  onApplyToAudioStage,
  onSendToAiImageLab,
  externalImportedPhoto,
  onNotify,
}: PictureEditorWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastExternalIdRef = useRef<string | null>(null);

  const [photos, setPhotos] = useState<PhotoAssetItem[]>(() => {
    const concert = createProceduralSampleCanvas('concert', 1280, 720);
    const sunset = createProceduralSampleCanvas('sunset', 1280, 800);
    const vinyl = createProceduralSampleCanvas('vinyl', 1080, 1080);

    return [
      {
        id: 'sample-concert-stage',
        name: 'Anamorphic_Stage_Beams.png',
        width: concert.width,
        height: concert.height,
        sourceCanvas: concert,
        thumbnailUrl: makeThumbnailDataUrl(concert),
        settings: { ...DEFAULT_PHOTO_DEVELOP_SETTINGS },
        spotHeals: [],
        brushStrokes: [],
      },
      {
        id: 'sample-sunset-ridge',
        name: 'Twilight_Mountain_Horizon.png',
        width: sunset.width,
        height: sunset.height,
        sourceCanvas: sunset,
        thumbnailUrl: makeThumbnailDataUrl(sunset),
        settings: { ...DEFAULT_PHOTO_DEVELOP_SETTINGS },
        spotHeals: [],
        brushStrokes: [],
      },
      {
        id: 'sample-vinyl-macro',
        name: 'Studio_Vinyl_Sleeve_1x1.png',
        width: vinyl.width,
        height: vinyl.height,
        sourceCanvas: vinyl,
        thumbnailUrl: makeThumbnailDataUrl(vinyl),
        settings: { ...DEFAULT_PHOTO_DEVELOP_SETTINGS },
        spotHeals: [],
        brushStrokes: [],
      },
    ];
  });

  const [selectedPhotoId, setSelectedPhotoId] = useState<string>('sample-concert-stage');
  const [showFilmstrip, setShowFilmstrip] = useState<boolean>(true);
  const [activeTool, setActiveTool] = useState<DarkroomToolId>('loupe');
  const [inspectorTab, setInspectorTab] = useState<InspectorTabId>('develop');
  const [presetCategory, setPresetCategory] = useState<PhotoPresetCategory | 'all'>('all');

  const [splitCompare, setSplitCompare] = useState<boolean>(false);
  const [splitPosNorm, setSplitPosNorm] = useState<number>(0.5);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const [holdOriginal, setHoldOriginal] = useState<boolean>(false);
  const [zoomPct, setZoomPct] = useState<'fit' | 75 | 100 | 150>('fit');

  const [healRadiusPct, setHealRadiusPct] = useState<number>(3.2);
  const [brushColor, setBrushColor] = useState<string>('#38bdf8');
  const [brushSizePct, setBrushSizePct] = useState<number>(1.8);
  const [brushOpacity, setBrushOpacity] = useState<number>(0.85);
  const activeStrokeRef = useRef<BrushStrokeItem | null>(null);

  const [copiedSettings, setCopiedSettings] = useState<PhotoDevelopSettings | null>(null);
  const [loupeReadout, setLoupeReadout] = useState<{ r: number; g: number; b: number; hex: string } | null>(null);
  const [histogram, setHistogram] = useState<PhotoHistogramResult>(() =>
    computeImageHistogram(new Uint8ClampedArray(16), 48)
  );

  const [exportFormat, setExportFormat] = useState<ExportFormatId>('image/png');
  const [exportQuality, setExportQuality] = useState<number>(92);
  const [exportSize, setExportSize] = useState<ExportTargetSizeId>('original');
  const [isExportingBatch, setIsExportingBatch] = useState<boolean>(false);

  // Also load the authentic TRGVC Crest artwork (/assets/aistudio/logoback_18eb1053.png) into the library once mounted
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled || img.naturalWidth === 0) return;
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const item: PhotoAssetItem = {
        id: 'sample-trgvc-emblem',
        name: 'TRGVC_Master_Emblem.png',
        width: c.width,
        height: c.height,
        sourceCanvas: c,
        thumbnailUrl: makeThumbnailDataUrl(c),
        settings: { ...DEFAULT_PHOTO_DEVELOP_SETTINGS },
        spotHeals: [],
        brushStrokes: [],
      };
      setPhotos((prev) => {
        if (prev.some((p) => p.id === item.id)) return prev;
        return [item, ...prev];
      });
    };
    img.src = '/assets/aistudio/logoback_18eb1053.png';
    return () => {
      cancelled = true;
    };
  }, []);

  // Support receiving generated/captured images from AI Studio or Audio Stage
  useEffect(() => {
    if (!externalImportedPhoto || externalImportedPhoto.id === lastExternalIdRef.current) return;
    lastExternalIdRef.current = externalImportedPhoto.id;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.max(16, img.naturalWidth);
      c.height = Math.max(16, img.naturalHeight);
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const newId = `ai-photo-${Date.now()}`;
      const newItem: PhotoAssetItem = {
        id: newId,
        name: externalImportedPhoto.name || 'AI_Generated_Artwork.png',
        width: c.width,
        height: c.height,
        sourceCanvas: c,
        thumbnailUrl: makeThumbnailDataUrl(c),
        settings: { ...DEFAULT_PHOTO_DEVELOP_SETTINGS },
        spotHeals: [],
        brushStrokes: [],
      };
      setPhotos((prev) => [newItem, ...prev]);
      setSelectedPhotoId(newId);
    };
    img.src = externalImportedPhoto.dataUrl;
  }, [externalImportedPhoto]);

  const activePhoto = useMemo(
    () => photos.find((p) => p.id === selectedPhotoId) ?? photos[0] ?? null,
    [photos, selectedPhotoId]
  );

  const updateActiveSettings = useCallback(
    (patchOrUpdater: Partial<PhotoDevelopSettings> | ((prev: PhotoDevelopSettings) => PhotoDevelopSettings)) => {
      if (!activePhoto) return;
      setPhotos((prev) =>
        prev.map((p) => {
          if (p.id !== activePhoto.id) return p;
          const nextRaw =
            typeof patchOrUpdater === 'function'
              ? patchOrUpdater(p.settings)
              : { ...p.settings, ...patchOrUpdater };
          return {
            ...p,
            settings: normalizePhotoDevelopSettings(nextRaw),
          };
        })
      );
    },
    [activePhoto]
  );

  // Render preview canvas & compute live RGB histogram
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !activePhoto) return;

    const previewMaxEdge = 1120;
    const afterCanvas = buildRenderedPhotoCanvas(activePhoto, 'after', previewMaxEdge);
    canvas.width = afterCanvas.width;
    canvas.height = afterCanvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    if (holdOriginal) {
      const beforeCanvas = buildRenderedPhotoCanvas(activePhoto, 'before', previewMaxEdge);
      ctx.drawImage(beforeCanvas, 0, 0);
    } else if (splitCompare) {
      const beforeCanvas = buildRenderedPhotoCanvas(activePhoto, 'before', previewMaxEdge);
      const splitX = Math.round(afterCanvas.width * splitPosNorm);
      ctx.drawImage(afterCanvas, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, afterCanvas.height);
      ctx.clip();
      ctx.drawImage(beforeCanvas, 0, 0);
      ctx.restore();

      // Divider line
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, afterCanvas.height);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.drawImage(afterCanvas, 0, 0);
    }

    const afterCtx = afterCanvas.getContext('2d', { willReadFrequently: true });
    if (afterCtx) {
      const data = afterCtx.getImageData(0, 0, afterCanvas.width, afterCanvas.height);
      setHistogram(computeImageHistogram(data.data, 56));
    }
  }, [activePhoto, splitCompare, splitPosNorm, holdOriginal]);

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name));
      if (list.length === 0) {
        onNotify?.('Select one or more image files (PNG, JPG, WEBP, AVIF).');
        return;
      }

      const loadedItems: PhotoAssetItem[] = [];
      for (const file of list) {
        try {
          const url = URL.createObjectURL(file);
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Decode failed'));
            el.src = url;
          });
          const c = document.createElement('canvas');
          c.width = Math.max(16, img.naturalWidth);
          c.height = Math.max(16, img.naturalHeight);
          const ctx = c.getContext('2d');
          if (ctx) ctx.drawImage(img, 0, 0);
          URL.revokeObjectURL(url);

          loadedItems.push({
            id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            width: c.width,
            height: c.height,
            sourceCanvas: c,
            thumbnailUrl: makeThumbnailDataUrl(c),
            settings: { ...DEFAULT_PHOTO_DEVELOP_SETTINGS },
            spotHeals: [],
            brushStrokes: [],
          });
        } catch {
          // Skip unreadable image
        }
      }

      if (loadedItems.length > 0) {
        setPhotos((prev) => [...loadedItems, ...prev]);
        setSelectedPhotoId(loadedItems[0].id);
        onNotify?.(`Imported ${loadedItems.length} ${loadedItems.length === 1 ? 'photo' : 'photos'} into Picture Darkroom`);
      }
    },
    [onNotify]
  );

  const handleAutoTone = () => {
    if (!activePhoto) return;
    const rawPreview = buildRenderedPhotoCanvas(activePhoto, 'before', 512);
    const ctx = rawPreview.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, rawPreview.width, rawPreview.height);
    const patch = computeAutoTonePatch(data.data);
    updateActiveSettings({ ...patch, activePresetId: null });
    onNotify?.('Applied intelligent Auto Tone exposure & dynamic range recovery');
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !activePhoto) return;
    const rect = canvas.getBoundingClientRect();
    const xNorm = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const yNorm = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));

    if (splitCompare && Math.abs(xNorm - splitPosNorm) < 0.045) {
      setIsDraggingSplit(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'heal') {
      const healPoint: SpotHealPoint = {
        id: `heal-${Date.now()}`,
        xNorm,
        yNorm,
        radiusNorm: healRadiusPct / 100,
      };
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === activePhoto.id ? { ...p, spotHeals: [...p.spotHeals, healPoint] } : p
        )
      );
      return;
    }

    if (activeTool === 'brush') {
      const stroke: BrushStrokeItem = {
        id: `stroke-${Date.now()}`,
        color: brushColor,
        sizeNorm: brushSizePct / 100,
        opacity: brushOpacity,
        points: [{ xNorm, yNorm }],
      };
      activeStrokeRef.current = stroke;
      e.currentTarget.setPointerCapture(e.pointerId);
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === activePhoto.id ? { ...p, brushStrokes: [...p.brushStrokes, stroke] } : p
        )
      );
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !activePhoto) return;
    const rect = canvas.getBoundingClientRect();
    const xNorm = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const yNorm = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));

    if (isDraggingSplit) {
      setSplitPosNorm(Math.max(0.05, Math.min(0.95, xNorm)));
      return;
    }

    if (activeTool === 'brush' && activeStrokeRef.current) {
      const strokeId = activeStrokeRef.current.id;
      setPhotos((prev) =>
        prev.map((p) => {
          if (p.id !== activePhoto.id) return p;
          return {
            ...p,
            brushStrokes: p.brushStrokes.map((st) =>
              st.id === strokeId ? { ...st, points: [...st.points, { xNorm, yNorm }] } : st
            ),
          };
        })
      );
      return;
    }

    // Update live RGB loupe readout
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const px = Math.min(canvas.width - 1, Math.max(0, Math.floor(xNorm * canvas.width)));
      const py = Math.min(canvas.height - 1, Math.max(0, Math.floor(yNorm * canvas.height)));
      const pixel = ctx.getImageData(px, py, 1, 1).data;
      const hex = `#${[pixel[0], pixel[1], pixel[2]]
        .map((c) => c.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()}`;
      setLoupeReadout({ r: pixel[0], g: pixel[1], b: pixel[2], hex });
    }
  };

  const handleCanvasPointerUp = () => {
    setIsDraggingSplit(false);
    activeStrokeRef.current = null;
  };

  const exportPhotoBlob = async (
    asset: PhotoAssetItem,
    format: ExportFormatId,
    qualityPct: number,
    targetSize: ExportTargetSizeId
  ): Promise<{ blob: Blob; filename: string }> => {
    const fullRendered = buildRenderedPhotoCanvas(asset, 'after');
    let finalCanvas = fullRendered;

    if (targetSize !== 'original') {
      const targetDims =
        targetSize === '4k-uhd'
          ? { w: 3840, h: Math.round((3840 * fullRendered.height) / Math.max(1, fullRendered.width)) }
          : targetSize === 'cover-1080'
            ? { w: 1080, h: 1080 }
            : { w: 1280, h: 720 };

      const scaled = document.createElement('canvas');
      scaled.width = targetDims.w;
      scaled.height = targetDims.h;
      const sctx = scaled.getContext('2d');
      if (sctx) {
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        // Cover-fit into target frame
        const ratio = Math.max(
          targetDims.w / Math.max(1, fullRendered.width),
          targetDims.h / Math.max(1, fullRendered.height)
        );
        const dw = Math.round(fullRendered.width * ratio);
        const dh = Math.round(fullRendered.height * ratio);
        sctx.drawImage(
          fullRendered,
          Math.round((targetDims.w - dw) * 0.5),
          Math.round((targetDims.h - dh) * 0.5),
          dw,
          dh
        );
      }
      finalCanvas = scaled;
    }

    const ext = format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';
    const baseSlug = asset.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `${baseSlug}_TRGVC.${ext}`;

    const blob = await new Promise<Blob>((resolve, reject) => {
      finalCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Canvas encode failed'))),
        format,
        qualityPct / 100
      );
    });
    return { blob, filename };
  };

  const handleDownloadSingle = async () => {
    if (!activePhoto) return;
    try {
      const { blob, filename } = await exportPhotoBlob(
        activePhoto,
        exportFormat,
        exportQuality,
        exportSize
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
      onNotify?.(`Exported ${filename}`);
    } catch {
      onNotify?.('Failed to export photo');
    }
  };

  const handleBatchExportZip = async () => {
    if (photos.length === 0) return;
    setIsExportingBatch(true);
    try {
      const entries: Array<{ name: string; data: Uint8Array }> = [];
      for (let i = 0; i < photos.length; i += 1) {
        const { blob, filename } = await exportPhotoBlob(
          photos[i],
          exportFormat,
          exportQuality,
          exportSize
        );
        const buf = new Uint8Array(await blob.arrayBuffer());
        entries.push({
          name: `${String(i + 1).padStart(2, '0')}_${filename}`,
          data: buf,
        });
      }
      const zipBytes = createBrowserZipBytes(entries);
      const zipBlob = new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'TRGVC_Picture_Darkroom_Batch.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify?.(`Exported ${entries.length} graded photos in TRGVC_Picture_Darkroom_Batch.zip`);
    } catch {
      onNotify?.('Batch ZIP export failed');
    } finally {
      setIsExportingBatch(false);
    }
  };

  const handleSendToAudioStage = async () => {
    if (!activePhoto || !onApplyToAudioStage) return;
    try {
      const { blob, filename } = await exportPhotoBlob(activePhoto, 'image/png', 95, 'original');
      const file = new File([blob], filename, { type: 'image/png' });
      onApplyToAudioStage(file);
    } catch {
      onNotify?.('Could not transfer photo to Audio Stage');
    }
  };

  const handleSendToAiLab = () => {
    if (!activePhoto || !onSendToAiImageLab) return;
    const rendered = buildRenderedPhotoCanvas(activePhoto, 'after', 1600);
    onSendToAiImageLab(rendered.toDataURL('image/png'), activePhoto.name);
  };

  const filteredPresets = useMemo(
    () =>
      presetCategory === 'all'
        ? PHOTO_LUT_PRESETS
        : PHOTO_LUT_PRESETS.filter((p) => p.category === presetCategory),
    [presetCategory]
  );

  const settings = activePhoto?.settings ?? DEFAULT_PHOTO_DEVELOP_SETTINGS;
  const activePresetObj = PHOTO_LUT_PRESETS.find((p) => p.id === settings.activePresetId) ?? null;

  return (
    <section
      aria-label="Picture and Photo Darkroom Studio"
      data-testid="picture-editor-workspace"
      className="flex-1 flex min-w-0 min-h-0 overflow-hidden bg-[var(--studio-frame)] gap-[2px]"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp"
        className="sr-only"
        aria-label="Import photos into Picture Darkroom"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportFiles(e.target.files);
          }
          e.currentTarget.value = '';
        }}
      />

      {/* LEFT PANEL: Lightroom-Style Photo Filmstrip & Batch Grade Sync */}
      {showFilmstrip && (
        <aside
          aria-label="Photo Filmstrip Library"
          data-testid="picture-filmstrip-panel"
          className="w-56 lg:w-60 shrink-0 bg-[var(--studio-panel)] flex flex-col min-h-0 select-none"
        >
          <div className="h-9 px-3 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2 shrink-0">
            <span className="adobe-panel-tab -ml-3">
              <Aperture className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Photo Bin ({photos.length})</span>
            </span>
            <button
              type="button"
              data-testid="picture-import-btn"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors"
            >
              <Upload className="w-3 h-3" aria-hidden="true" />
              <span>Import</span>
            </button>
          </div>

          {/* Copy / Paste / Sync Grade Strip */}
          <div className="p-2 border-b border-[var(--studio-border)] grid grid-cols-3 gap-1 bg-[var(--studio-bg)]/50">
            <button
              type="button"
              onClick={() => {
                if (!activePhoto) return;
                setCopiedSettings({ ...activePhoto.settings });
                onNotify?.('Copied Develop grade settings');
              }}
              title="Copy current photo's color & develop settings"
              className="px-1.5 py-1 text-[10.5px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] inline-flex items-center justify-center gap-1 transition-colors"
            >
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              disabled={!copiedSettings || !activePhoto}
              onClick={() => {
                if (!copiedSettings) return;
                updateActiveSettings({ ...copiedSettings });
                onNotify?.('Pasted Develop grade settings');
              }}
              title="Paste copied grade onto selected photo"
              className="px-1.5 py-1 text-[10.5px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] disabled:opacity-35 border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] inline-flex items-center justify-center gap-1 transition-colors"
            >
              <Layers className="w-3 h-3" />
              <span>Paste</span>
            </button>
            <button
              type="button"
              disabled={!activePhoto || photos.length < 2}
              onClick={() => {
                if (!activePhoto) return;
                const gradeCopy = { ...activePhoto.settings };
                setPhotos((prev) => prev.map((p) => ({ ...p, settings: { ...gradeCopy } })));
                onNotify?.(`Synced Develop grade across all ${photos.length} photos`);
              }}
              title="Sync current Develop grade across all photos in bin"
              className="px-1.5 py-1 text-[10.5px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] disabled:opacity-35 border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] inline-flex items-center justify-center gap-1 transition-colors"
            >
              <Sparkles className="w-3 h-3 text-[var(--studio-accent-strong)]" />
              <span>Sync All</span>
            </button>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.length) {
                void handleImportFiles(e.dataTransfer.files);
              }
            }}
            className="flex-1 overflow-y-auto studio-scroll p-2 space-y-1.5"
          >
            {photos.map((item, idx) => {
              const selected = item.id === activePhoto?.id;
              const modified = !isDefaultPhotoDevelopSettings(item.settings) || item.spotHeals.length > 0 || item.brushStrokes.length > 0;
              return (
                <div
                  key={item.id}
                  className={`group rounded-[4px] border transition-colors overflow-hidden ${
                    selected
                      ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)]'
                      : 'bg-[var(--studio-bg)]/60 border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`picture-item-${idx}`}
                    onClick={() => setSelectedPhotoId(item.id)}
                    className="w-full text-left p-1.5 flex items-center gap-2.5"
                  >
                    <img
                      src={item.thumbnailUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-9 rounded-[2px] object-cover bg-black shrink-0 border border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium text-[var(--studio-ink)] truncate">
                        {item.name}
                      </div>
                      <div className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                        {item.width}×{item.height}
                        {modified ? ' · Edited' : ''}
                      </div>
                    </div>
                  </button>
                  {selected && photos.length > 1 && (
                    <div className="px-2 pb-1.5 flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const dupId = `dup-${Date.now()}`;
                          const clone: PhotoAssetItem = {
                            ...item,
                            id: dupId,
                            name: `Copy_${item.name}`,
                            settings: { ...item.settings, textOverlay: { ...item.settings.textOverlay } },
                            spotHeals: [...item.spotHeals],
                            brushStrokes: [...item.brushStrokes],
                          };
                          setPhotos((prev) => [clone, ...prev]);
                          setSelectedPhotoId(dupId);
                        }}
                        className="px-1.5 py-0.5 text-[10px] rounded bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink-secondary)]"
                        title="Duplicate virtual copy"
                      >
                        Virtual Copy
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => {
                          setPhotos((prev) => {
                            const next = prev.filter((p) => p.id !== item.id);
                            if (next[0]) setSelectedPhotoId(next[0].id);
                            return next;
                          });
                        }}
                        className="p-0.5 rounded text-[var(--studio-ink-muted)] hover:text-red-400"
                        title="Remove from bin"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* CENTER PANEL: Precision Darkroom Viewer + Interactive Tools */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--studio-bg)]">
        {/* Top Darkroom Tool Strip */}
        <div className="h-9 px-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2 shrink-0 select-none overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowFilmstrip((v) => !v)}
              aria-pressed={showFilmstrip}
              aria-label="Toggle Photo Bin"
              title="Toggle Photo Filmstrip Bin"
              className={`p-1.5 rounded-[3px] border transition-colors ${
                showFilmstrip
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>

            <div
              role="group"
              aria-label="Darkroom canvas tools"
              className="inline-flex items-center rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5"
            >
              {(
                [
                  { id: 'loupe', label: 'Loupe', icon: MousePointer2 },
                  { id: 'crop', label: 'Crop', icon: Crop },
                  { id: 'heal', label: 'Spot Heal', icon: Eraser },
                  { id: 'brush', label: 'Brush', icon: Paintbrush },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = activeTool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`picture-tool-${t.id}`}
                    onClick={() => setActiveTool(t.id)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-[3px] transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[var(--studio-accent)] text-white'
                        : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Geometry Quick Controls */}
            <div className="hidden xl:inline-flex items-center gap-0.5 pl-1 border-l border-[var(--studio-border)]">
              <button
                type="button"
                aria-label="Rotate 90 degrees counter-clockwise"
                title="Rotate -90°"
                onClick={() =>
                  updateActiveSettings((s) => ({
                    ...s,
                    rotateQuarterTurns: (((s.rotateQuarterTurns + 3) % 4) as 0 | 1 | 2 | 3),
                  }))
                }
                className="p-1 rounded-[3px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Rotate 90 degrees clockwise"
                title="Rotate +90°"
                onClick={() =>
                  updateActiveSettings((s) => ({
                    ...s,
                    rotateQuarterTurns: (((s.rotateQuarterTurns + 1) % 4) as 0 | 1 | 2 | 3),
                  }))
                }
                className="p-1 rounded-[3px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Flip Horizontal"
                title="Flip Horizontal"
                onClick={() => updateActiveSettings((s) => ({ ...s, flipX: !s.flipX }))}
                className={`p-1 rounded-[3px] hover:bg-[var(--studio-hover)] ${
                  settings.flipX ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-secondary)]'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Flip Vertical"
                title="Flip Vertical"
                onClick={() => updateActiveSettings((s) => ({ ...s, flipY: !s.flipY }))}
                className={`p-1 rounded-[3px] hover:bg-[var(--studio-hover)] ${
                  settings.flipY ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-secondary)]'
                }`}
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="picture-auto-tone-btn"
              onClick={handleAutoTone}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-accent)]/50 text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              <Wand2 className="w-3 h-3 text-[var(--studio-accent-strong)]" />
              <span>Auto Tone</span>
            </button>

            <button
              type="button"
              data-testid="picture-split-compare-btn"
              aria-pressed={splitCompare}
              onClick={() => setSplitCompare((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[3px] border transition-colors whitespace-nowrap ${
                splitCompare
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Before / After</span>
            </button>

            <button
              type="button"
              onPointerDown={() => setHoldOriginal(true)}
              onPointerUp={() => setHoldOriginal(false)}
              onPointerLeave={() => setHoldOriginal(false)}
              title="Hold to view unedited original"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Hold Raw</span>
            </button>

            <select
              aria-label="Preview zoom level"
              value={String(zoomPct)}
              onChange={(e) =>
                setZoomPct(e.target.value === 'fit' ? 'fit' : (Number(e.target.value) as 75 | 100 | 150))
              }
              className="px-2 py-1 text-[11px] font-mono rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              <option value="fit">Fit</option>
              <option value="75">75%</option>
              <option value="100">100%</option>
              <option value="150">150%</option>
            </select>

            <button
              type="button"
              data-testid="picture-reset-all-btn"
              onClick={() => {
                if (!activePhoto) return;
                setPhotos((prev) =>
                  prev.map((p) =>
                    p.id === activePhoto.id
                      ? {
                          ...p,
                          settings: { ...DEFAULT_PHOTO_DEVELOP_SETTINGS },
                          spotHeals: [],
                          brushStrokes: [],
                        }
                      : p
                  )
                );
                onNotify?.('Reset photo to original raw state');
              }}
              className="px-2 py-1 text-[11px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] whitespace-nowrap"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Contextual Tool Sub-Bar (when Crop, Spot Heal, or Brush is selected) */}
        {activeTool !== 'loupe' && (
          <div className="h-8 px-3 border-b border-[var(--studio-border)] bg-[var(--studio-panel)] flex items-center justify-between gap-3 text-[11px] shrink-0 overflow-x-auto">
            {activeTool === 'crop' && (
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--studio-ink-muted)]">Aspect Ratio:</span>
                {(['free', '1:1', '16:9', '9:16', '4:5', '4:3', '21:9'] as PhotoCropAspectId[]).map(
                  (ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => updateActiveSettings({ cropAspect: ratio })}
                      className={`px-2 py-0.5 rounded-[3px] font-mono text-[10.5px] transition-colors ${
                        settings.cropAspect === ratio
                          ? 'bg-[var(--studio-accent)] text-white font-semibold'
                          : 'bg-[var(--studio-elevated)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      {ratio === 'free' ? 'Original' : ratio}
                    </button>
                  )
                )}
              </div>
            )}

            {activeTool === 'heal' && (
              <div className="flex items-center gap-3">
                <span className="text-[var(--studio-ink-secondary)]">
                  Click any blemish or dust spot on the canvas to feather-heal
                </span>
                <label className="inline-flex items-center gap-2 font-mono text-[10.5px]">
                  <span>Size {healRadiusPct.toFixed(1)}%</span>
                  <input
                    type="range"
                    min={0.8}
                    max={8}
                    step={0.2}
                    value={healRadiusPct}
                    onChange={(e) => setHealRadiusPct(Number(e.target.value))}
                    className="w-24"
                  />
                </label>
                {activePhoto && activePhoto.spotHeals.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setPhotos((prev) =>
                        prev.map((p) =>
                          p.id === activePhoto.id
                            ? { ...p, spotHeals: p.spotHeals.slice(0, -1) }
                            : p
                        )
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--studio-elevated)] text-[var(--studio-ink)]"
                  >
                    <Undo2 className="w-3 h-3" />
                    <span>Undo Heal ({activePhoto.spotHeals.length})</span>
                  </button>
                )}
              </div>
            )}

            {activeTool === 'brush' && (
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-[var(--studio-ink-muted)]">Color</span>
                  <input
                    type="color"
                    value={brushColor}
                    onChange={(e) => setBrushColor(e.target.value)}
                    className="w-5 h-5 rounded border border-[var(--studio-border)] bg-transparent cursor-pointer"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 font-mono text-[10.5px]">
                  <span>Size</span>
                  <input
                    type="range"
                    min={0.4}
                    max={6}
                    step={0.2}
                    value={brushSizePct}
                    onChange={(e) => setBrushSizePct(Number(e.target.value))}
                    className="w-20"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 font-mono text-[10.5px]">
                  <span>Opacity {Math.round(brushOpacity * 100)}%</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={brushOpacity}
                    onChange={(e) => setBrushOpacity(Number(e.target.value))}
                    className="w-20"
                  />
                </label>
                {activePhoto && activePhoto.brushStrokes.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setPhotos((prev) =>
                        prev.map((p) =>
                          p.id === activePhoto.id
                            ? { ...p, brushStrokes: p.brushStrokes.slice(0, -1) }
                            : p
                        )
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--studio-elevated)] text-[var(--studio-ink)]"
                  >
                    <Undo2 className="w-3 h-3" />
                    <span>Undo Stroke ({activePhoto.brushStrokes.length})</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Neutral Darkroom Canvas Well */}
        <div className="flex-1 min-h-0 overflow-auto studio-scroll bg-[var(--studio-stage-well)] flex items-center justify-center p-4 relative">
          <div className="relative inline-flex items-center justify-center">
            <canvas
              ref={displayCanvasRef}
              data-testid="picture-darkroom-canvas"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              style={
                zoomPct === 'fit'
                  ? { maxWidth: '100%', maxHeight: 'calc(100vh - 215px)' }
                  : { width: `${zoomPct}%` }
              }
              className={`rounded-[2px] shadow-[0_20px_50px_rgba(0,0,0,0.75)] border border-white/10 ${
                activeTool === 'heal' || activeTool === 'brush'
                  ? 'cursor-crosshair'
                  : splitCompare
                    ? 'cursor-ew-resize'
                    : 'cursor-default'
              }`}
            />
            {splitCompare && !holdOriginal && (
              <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider">
                <span className="px-2 py-0.5 rounded bg-black/75 text-white/90">Before</span>
                <span className="px-2 py-0.5 rounded bg-black/75 text-[#60a5fa]">After Grade</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Darkroom Readout & Cross-Section Handoff Bar */}
        <div className="h-9 px-3 border-t border-[var(--studio-border)] bg-[var(--studio-panel)] flex items-center justify-between gap-3 text-[11px] shrink-0 select-none">
          <div className="flex items-center gap-2.5 min-w-0 font-mono tabular-nums text-[10.5px] text-[var(--studio-ink-muted)] truncate">
            <span className="text-[var(--studio-ink-secondary)] font-sans font-medium truncate max-w-[200px]">
              {activePhoto?.name}
            </span>
            <span>·</span>
            <span>
              {activePhoto?.width}×{activePhoto?.height}
            </span>
            <span>·</span>
            <span>{activePresetObj ? activePresetObj.name : 'Custom Raw Grade'}</span>
            {loupeReadout && (
              <>
                <span className="hidden lg:inline">·</span>
                <span className="hidden lg:inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] border border-white/25 inline-block"
                    style={{ backgroundColor: loupeReadout.hex }}
                  />
                  <span>
                    RGB({loupeReadout.r}, {loupeReadout.g}, {loupeReadout.b}) {loupeReadout.hex}
                  </span>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onSendToAiImageLab && (
              <button
                type="button"
                data-testid="picture-send-to-ai-btn"
                onClick={handleSendToAiLab}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
              >
                <Wand2 className="w-3 h-3 text-[var(--studio-accent-strong)]" />
                <span>Edit in AI Lab</span>
              </button>
            )}
            {onApplyToAudioStage && (
              <button
                type="button"
                data-testid="picture-send-to-stage-btn"
                onClick={() => void handleSendToAudioStage()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-accent)]/45 text-[var(--studio-ink)] transition-colors whitespace-nowrap"
              >
                <Send className="w-3 h-3 text-[var(--studio-accent-strong)]" />
                <span>Send to Audio Stage</span>
              </button>
            )}
            <button
              type="button"
              data-testid="picture-quick-export-btn"
              onClick={() => void handleDownloadSingle()}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              <span>Export Photo</span>
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT PANEL: Live RGB Histogram + 5-Tab Lightroom / Resolve Inspector */}
      <aside
        aria-label="Photo Develop and Color Grading Inspector"
        data-testid="picture-inspector-panel"
        className="w-80 xl:w-[344px] shrink-0 bg-[var(--studio-panel)] flex flex-col min-h-0 select-none"
      >
        {/* Pinned Live RGB + Luminance Scope Histogram */}
        <div className="p-3 border-b border-[var(--studio-border)] bg-[var(--studio-bg)]/65 shrink-0">
          <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-[var(--studio-ink-muted)] mb-1.5">
            <span className="font-sans font-semibold text-[11px] text-[var(--studio-ink-secondary)]">
              RGB &amp; Luma Histogram
            </span>
            <span>
              Blk {histogram.shadowClipPct}% · Mid {Math.round(histogram.meanLuma * 100)}% · Wht{' '}
              {histogram.highlightClipPct}%
            </span>
          </div>
          <div className="h-16 w-full rounded-[3px] bg-[#0d0f14] border border-[var(--studio-border)] overflow-hidden relative">
            <svg
              viewBox={`0 0 ${histogram.luma.length} 100`}
              preserveAspectRatio="none"
              className="w-full h-full"
              aria-label="Live RGB Histogram"
            >
              {(
                [
                  { data: histogram.r, fill: 'rgba(248, 113, 113, 0.42)' },
                  { data: histogram.g, fill: 'rgba(52, 211, 153, 0.40)' },
                  { data: histogram.b, fill: 'rgba(96, 165, 250, 0.45)' },
                  { data: histogram.luma, fill: 'rgba(241, 245, 249, 0.28)' },
                ] as const
              ).map((ch, idx) => {
                const pts = ch.data
                  .map((v, i) => `${i},${(1 - Math.max(0, Math.min(1, v))) * 96 + 4}`)
                  .join(' ');
                return (
                  <polygon
                    key={idx}
                    points={`0,100 ${pts} ${ch.data.length - 1},100`}
                    fill={ch.fill}
                  />
                );
              })}
            </svg>
          </div>
        </div>

        {/* 5 Clean Inspector Mode Tabs */}
        <div
          role="tablist"
          aria-label="Photo Inspector Sections"
          className="grid grid-cols-5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] shrink-0"
        >
          {(
            [
              { id: 'develop', label: 'Develop', icon: Sliders },
              { id: 'color', label: 'Color', icon: Sun },
              { id: 'fx', label: 'FX', icon: Sparkles },
              { id: 'overlays', label: 'Frame', icon: Frame },
              { id: 'presets', label: 'Looks', icon: Aperture },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = inspectorTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`picture-tab-${tab.id}`}
                onClick={() => setInspectorTab(tab.id)}
                className={`relative py-2 flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors ${
                  active
                    ? 'text-[var(--studio-ink)] bg-[var(--studio-panel)]'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute top-0 left-0 right-0 h-[2px] bg-[var(--studio-accent)]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Inspector Scrollable Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-3.5 space-y-4">
          {inspectorTab === 'develop' && (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    Light &amp; Exposure
                  </h3>
                  <button
                    type="button"
                    onClick={handleAutoTone}
                    className="text-[10.5px] text-[var(--studio-accent-strong)] hover:underline"
                  >
                    Auto Balance
                  </button>
                </div>
                <SliderRow
                  label="Exposure"
                  value={settings.exposureEv}
                  min={-2.5}
                  max={2.5}
                  step={0.05}
                  unit=" EV"
                  onChange={(exposureEv) => updateActiveSettings({ exposureEv })}
                />
                <SliderRow
                  label="Contrast"
                  value={settings.contrast}
                  min={-100}
                  max={100}
                  onChange={(contrast) => updateActiveSettings({ contrast })}
                />
                <SliderRow
                  label="Highlights"
                  value={settings.highlights}
                  min={-100}
                  max={100}
                  onChange={(highlights) => updateActiveSettings({ highlights })}
                />
                <SliderRow
                  label="Shadows"
                  value={settings.shadows}
                  min={-100}
                  max={100}
                  onChange={(shadows) => updateActiveSettings({ shadows })}
                />
                <SliderRow
                  label="Whites"
                  value={settings.whites}
                  min={-100}
                  max={100}
                  onChange={(whites) => updateActiveSettings({ whites })}
                />
                <SliderRow
                  label="Blacks"
                  value={settings.blacks}
                  min={-100}
                  max={100}
                  onChange={(blacks) => updateActiveSettings({ blacks })}
                />
              </div>

              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  White Balance &amp; Presence
                </h3>
                <SliderRow
                  label="Temperature"
                  value={settings.temperature}
                  min={-100}
                  max={100}
                  onChange={(temperature) => updateActiveSettings({ temperature })}
                />
                <SliderRow
                  label="Tint"
                  value={settings.tint}
                  min={-100}
                  max={100}
                  onChange={(tint) => updateActiveSettings({ tint })}
                />
                <SliderRow
                  label="Vibrance"
                  value={settings.vibrance}
                  min={-100}
                  max={100}
                  onChange={(vibrance) => updateActiveSettings({ vibrance })}
                />
                <SliderRow
                  label="Saturation"
                  value={settings.saturation}
                  min={-100}
                  max={100}
                  onChange={(saturation) => updateActiveSettings({ saturation })}
                />
                <SliderRow
                  label="Clarity (Midtone Punch)"
                  value={settings.clarity}
                  min={0}
                  max={100}
                  onChange={(clarity) => updateActiveSettings({ clarity })}
                />
                <SliderRow
                  label="Dehaze"
                  value={settings.dehaze}
                  min={-50}
                  max={100}
                  onChange={(dehaze) => updateActiveSettings({ dehaze })}
                />
              </div>
            </>
          )}

          {inspectorTab === 'color' && (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    Resolve Tone Curve
                  </h3>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.bwMode}
                      onChange={(e) => updateActiveSettings({ bwMode: e.target.checked })}
                    />
                    <span>B&amp;W Monochrome</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'linear', label: 'Linear 709' },
                      { id: 's-curve', label: 'Cinema S-Curve' },
                      { id: 'cinema-rolloff', label: 'Soft Roll-Off' },
                      { id: 'matte-film', label: 'Matte Lifted' },
                      { id: 'high-key', label: 'High-Key Airy' },
                      { id: 'low-key', label: 'Low-Key Noir' },
                    ] as Array<{ id: PhotoToneCurveId; label: string }>
                  ).map((curve) => (
                    <button
                      key={curve.id}
                      type="button"
                      onClick={() => updateActiveSettings({ toneCurve: curve.id })}
                      className={`px-2.5 py-1.5 text-[11px] font-medium rounded-[3px] border text-left transition-colors ${
                        settings.toneCurve === curve.id
                          ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                          : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      {curve.label}
                    </button>
                  ))}
                </div>

                <SliderRow
                  label="Master Hue Shift"
                  value={settings.hueShiftDeg}
                  min={-180}
                  max={180}
                  unit="°"
                  onChange={(hueShiftDeg) => updateActiveSettings({ hueShiftDeg })}
                />
              </div>

              <div className="pt-3 border-t border-[var(--studio-border)] space-y-3">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  Split Toning (Shadows &amp; Highlights)
                </h3>

                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--studio-ink-secondary)]">Shadow Color Wheel</span>
                    <input
                      type="color"
                      aria-label="Shadow tint color"
                      value={settings.shadowTintHex}
                      onChange={(e) => updateActiveSettings({ shadowTintHex: e.target.value })}
                      className="w-6 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </div>
                  <SliderRow
                    label="Shadow Tint Amount"
                    value={settings.shadowTintAmount}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(shadowTintAmount) => updateActiveSettings({ shadowTintAmount })}
                  />
                </div>

                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--studio-ink-secondary)]">Highlight Color Wheel</span>
                    <input
                      type="color"
                      aria-label="Highlight tint color"
                      value={settings.highlightTintHex}
                      onChange={(e) => updateActiveSettings({ highlightTintHex: e.target.value })}
                      className="w-6 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </div>
                  <SliderRow
                    label="Highlight Tint Amount"
                    value={settings.highlightTintAmount}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(highlightTintAmount) => updateActiveSettings({ highlightTintAmount })}
                  />
                </div>
              </div>
            </>
          )}

          {inspectorTab === 'fx' && (
            <>
              <div className="space-y-2.5">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  Detail, Optics &amp; Analog Film FX
                </h3>
                <SliderRow
                  label="Sharpen Detail"
                  value={settings.sharpen}
                  min={0}
                  max={100}
                  onChange={(sharpen) => updateActiveSettings({ sharpen })}
                />
                <SliderRow
                  label="Luminance Denoise"
                  value={settings.denoise}
                  min={0}
                  max={100}
                  onChange={(denoise) => updateActiveSettings({ denoise })}
                />
                <SliderRow
                  label="Optical Vignette"
                  value={settings.vignette}
                  min={-100}
                  max={100}
                  onChange={(vignette) => updateActiveSettings({ vignette })}
                />
                <SliderRow
                  label="35mm Film Grain"
                  value={settings.grain}
                  min={0}
                  max={100}
                  onChange={(grain) => updateActiveSettings({ grain })}
                />
                <SliderRow
                  label="CineStill Highlight Halation"
                  value={settings.halation}
                  min={0}
                  max={100}
                  onChange={(halation) => updateActiveSettings({ halation })}
                />
                <SliderRow
                  label="Anamorphic Prism Shift"
                  value={settings.chromaticShift}
                  min={0}
                  max={100}
                  onChange={(chromaticShift) => updateActiveSettings({ chromaticShift })}
                />
              </div>

              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  Geometry &amp; Reframe
                </h3>
                <SliderRow
                  label="Straighten Horizon"
                  value={settings.straightenDeg}
                  min={-15}
                  max={15}
                  step={0.25}
                  unit="°"
                  onChange={(straightenDeg) => updateActiveSettings({ straightenDeg })}
                />
                <SliderRow
                  label="Crop Zoom"
                  value={settings.zoomCrop}
                  min={1}
                  max={2.5}
                  step={0.05}
                  defaultValue={1}
                  unit="×"
                  onChange={(zoomCrop) => updateActiveSettings({ zoomCrop })}
                />
              </div>
            </>
          )}

          {inspectorTab === 'overlays' && (
            <>
              {/* TRGVC Brand Emblem Stamp */}
              <div className="p-3 rounded-[4px] bg-[var(--studio-bg)]/70 border border-[var(--studio-border)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    TRGVC Brand Crest Stamp
                  </span>
                  <input
                    type="checkbox"
                    data-testid="picture-trgvc-watermark-toggle"
                    checked={settings.trgvcWatermark}
                    onChange={(e) => updateActiveSettings({ trgvcWatermark: e.target.checked })}
                  />
                </div>
                <p className="text-[10.5px] text-[var(--studio-ink-muted)]">
                  Stamps the crisp vector TRGVC V-Wing emblem onto cover art or promotional stills.
                </p>
                {settings.trgvcWatermark && (
                  <>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'bottom-right', label: 'Bottom Right' },
                          { id: 'bottom-left', label: 'Bottom Left' },
                          { id: 'top-right', label: 'Top Right' },
                          { id: 'center-crest', label: 'Center Hero' },
                        ] as Array<{ id: TrgvcWatermarkPosition; label: string }>
                      ).map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => updateActiveSettings({ trgvcWatermarkPosition: pos.id })}
                          className={`px-2 py-1 text-[10.5px] rounded-[3px] border transition-colors ${
                            settings.trgvcWatermarkPosition === pos.id
                              ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                          }`}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>
                    <SliderRow
                      label="Crest Opacity"
                      value={Math.round(settings.trgvcWatermarkOpacity * 100)}
                      min={15}
                      max={100}
                      defaultValue={85}
                      unit="%"
                      onChange={(pct) =>
                        updateActiveSettings({ trgvcWatermarkOpacity: pct / 100 })
                      }
                    />
                  </>
                )}
              </div>

              {/* Cover Art Typography */}
              <div className="p-3 rounded-[4px] bg-[var(--studio-bg)]/70 border border-[var(--studio-border)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-[var(--studio-ink)] inline-flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                    <span>Cover Art Title Overlay</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={settings.textOverlay.enabled}
                    onChange={(e) =>
                      updateActiveSettings({
                        textOverlay: { ...settings.textOverlay, enabled: e.target.checked },
                      })
                    }
                  />
                </div>
                {settings.textOverlay.enabled && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      aria-label="Overlay headline"
                      value={settings.textOverlay.title}
                      onChange={(e) =>
                        updateActiveSettings({
                          textOverlay: { ...settings.textOverlay, title: e.target.value },
                        })
                      }
                      placeholder="Album or Thumbnail Title"
                      className="w-full px-2.5 py-1.5 text-[11.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                    />
                    <input
                      type="text"
                      aria-label="Overlay subtitle"
                      value={settings.textOverlay.subtitle}
                      onChange={(e) =>
                        updateActiveSettings({
                          textOverlay: { ...settings.textOverlay, subtitle: e.target.value },
                        })
                      }
                      placeholder="Artist / Release Subtitle"
                      className="w-full px-2.5 py-1.5 text-[11.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                    />
                    <div className="grid grid-cols-3 gap-1">
                      {(['bottom-left', 'center', 'top-left'] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() =>
                            updateActiveSettings({
                              textOverlay: { ...settings.textOverlay, position: pos },
                            })
                          }
                          className={`py-1 text-[10.5px] rounded-[3px] border capitalize ${
                            settings.textOverlay.position === pos
                              ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                          }`}
                        >
                          {pos.replace('-', ' ')}
                        </button>
                      ))}
                    </div>
                    <SliderRow
                      label="Title Scale"
                      value={settings.textOverlay.sizePct}
                      min={50}
                      max={180}
                      defaultValue={100}
                      unit="%"
                      onChange={(sizePct) =>
                        updateActiveSettings({
                          textOverlay: { ...settings.textOverlay, sizePct },
                        })
                      }
                    />
                  </div>
                )}
              </div>

              {/* Gallery & Cinema Frames */}
              <div className="space-y-2">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  Border &amp; Cinema Matte
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'none', label: 'No Border' },
                      { id: 'cinema-letterbox', label: '2.39:1 Letterbox' },
                      { id: 'gallery-white', label: 'Gallery White' },
                      { id: 'vinyl-sleeve', label: 'Dark Vinyl Frame' },
                      { id: 'keyline', label: 'Editorial Keyline' },
                    ] as Array<{ id: PhotoFrameStyleId; label: string }>
                  ).map((fr) => (
                    <button
                      key={fr.id}
                      type="button"
                      onClick={() => updateActiveSettings({ frameStyle: fr.id })}
                      className={`px-2.5 py-1.5 text-[11px] rounded-[3px] border text-left transition-colors ${
                        settings.frameStyle === fr.id
                          ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                          : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                      }`}
                    >
                      {fr.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {inspectorTab === 'presets' && (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    36 Pro Color LUTs &amp; Film Stocks
                  </h3>
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">
                    {filteredPresets.length} looks
                  </span>
                </div>

                {/* Category Filter */}
                <div className="flex flex-wrap gap-1">
                  {PHOTO_PRESET_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPresetCategory(cat.id)}
                      className={`px-2 py-0.5 text-[10.5px] rounded-[3px] border transition-colors ${
                        presetCategory === cat.id
                          ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                          : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {activePresetObj && (
                  <SliderRow
                    label={`Look Intensity (${activePresetObj.name})`}
                    value={settings.presetStrength}
                    min={0}
                    max={150}
                    defaultValue={100}
                    unit="%"
                    onChange={(strength) =>
                      updateActiveSettings((cur) =>
                        applyPhotoPresetWithStrength(cur, activePresetObj, strength)
                      )
                    }
                  />
                )}

                <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto studio-scroll pr-0.5">
                  {filteredPresets.map((preset) => {
                    const active = settings.activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`photo-preset-${preset.id}`}
                        onClick={() =>
                          updateActiveSettings((cur) =>
                            applyPhotoPresetWithStrength(cur, preset, cur.presetStrength || 100)
                          )
                        }
                        className={`p-2 rounded-[4px] border text-left transition-colors ${
                          active
                            ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)]'
                            : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold text-[var(--studio-ink)] truncate">
                            {preset.name}
                          </span>
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: preset.accentHex }}
                          />
                        </div>
                        <div className="text-[9.5px] text-[var(--studio-ink-muted)] truncate mt-0.5">
                          {preset.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Multi-Format & Batch ZIP Export */}
              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  Deliver &amp; Batch Export
                </h3>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[10.5px]">
                    <span className="text-[var(--studio-ink-muted)]">Format</span>
                    <select
                      value={exportFormat}
                      onChange={(e) => setExportFormat(e.target.value as ExportFormatId)}
                      className="w-full px-2 py-1.5 rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                    >
                      <option value="image/png">PNG (Lossless)</option>
                      <option value="image/jpeg">JPEG (Pro Photo)</option>
                      <option value="image/webp">WebP (Studio Web)</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[10.5px]">
                    <span className="text-[var(--studio-ink-muted)]">Output Size</span>
                    <select
                      value={exportSize}
                      onChange={(e) => setExportSize(e.target.value as ExportTargetSizeId)}
                      className="w-full px-2 py-1.5 rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                    >
                      <option value="original">Original Resolution</option>
                      <option value="4k-uhd">4K UHD (3840px)</option>
                      <option value="cover-1080">Album Cover (1080×1080)</option>
                      <option value="thumb-720">YouTube Thumb (1280×720)</option>
                    </select>
                  </label>
                </div>

                {exportFormat !== 'image/png' && (
                  <SliderRow
                    label="Encoding Quality"
                    value={exportQuality}
                    min={60}
                    max={100}
                    defaultValue={92}
                    unit="%"
                    onChange={setExportQuality}
                  />
                )}

                <button
                  type="button"
                  onClick={() => void handleDownloadSingle()}
                  className="w-full py-2 px-3 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Selected Photo</span>
                </button>

                <button
                  type="button"
                  disabled={isExportingBatch || photos.length === 0}
                  onClick={() => void handleBatchExportZip()}
                  className="w-full py-2 px-3 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <FolderArchive className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                  <span>
                    {isExportingBatch
                      ? 'Packaging Batch ZIP...'
                      : `Batch Export All (${photos.length}) as .ZIP`}
                  </span>
                </button>

                {onApplyToAudioStage && (
                  <button
                    type="button"
                    onClick={() => void handleSendToAudioStage()}
                    className="w-full py-1.5 px-3 rounded-[4px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] text-[11px] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
                    <span>Set as Audio Visualizer Backdrop</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </section>
  );
}

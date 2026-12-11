import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Aperture,
  Bookmark,
  Columns2,
  Copy,
  Crop,
  Download,
  Eraser,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Grid3X3,
  ImagePlus,
  Layers,
  MousePointer2,
  Paintbrush,
  PanelLeft,
  Pipette,
  Redo2,
  RotateCcw,
  RotateCw,
  Scaling,
  Send,
  Shapes,
  Sliders,
  Sparkles,
  Sun,
  SunMedium,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wand2,
  Zap,
  ZoomIn,
} from 'lucide-react';
import {
  PHOTO_COMPOSITION_GUIDES,
  createPhotoSnapshot,
  nextCompositionGuide,
  removePhotoSnapshot,
  resolvePhotoPreviewMaxDim,
  type PhotoCompositionGuide,
  type PhotoEditSnapshot,
} from '../utils/proEditEngine';
import { StudioModuleIcon } from './StudioModuleIcon';
import { PhotoSmartFinishPanel } from './picture-editor/PhotoSmartFinishPanel';
import {
  PhotoColorSplitTonePanel,
  PhotoDeliverySizesPanel,
} from './picture-editor/PhotoColorSplitTonePanel';
import {
  computeAutoPhotoDevelopPatch,
  type PhotoSmartRecipeId,
} from '../utils/studioCrossSuitePro';
import {
  applyLocalSuperResSharpenRgba,
  applyPhotoPresetWithStrength,
  applySpotHealToRgba,
  computeAutoTonePatch,
  computeImageHistogram,
  createBrowserZipBytes,
  createDefaultShapeLayer,
  createDefaultTextLayer,
  createPhotoHistory,
  DEFAULT_PHOTO_DEVELOP_SETTINGS,
  encodePngBytesToIcoBytes,
  encodeRgbaToBmpBytes,
  isDefaultPhotoDevelopSettings,
  normalizePhotoDevelopSettings,
  PHOTO_EXPORT_FORMATS,
  PHOTO_LUT_PRESETS,
  PHOTO_PRESET_CATEGORIES,
  processPhotoRgbaBuffer,
  PHOTOSHOP_FILTER_GALLERY_PRESETS,
  pushPhotoHistory,
  redoPhotoHistory,
  resolveCanvasResizePlacement,
  resolveCropRect,
  resolveExportTargetDimensions,
  undoPhotoHistory,
  wrapPngDataUrlInSvg,
  type BrushStrokeItem,
  type BrushStrokeMode,
  type CanvasAnchor9,
  type PhotoCropAspectId,
  type PhotoDevelopSettings,
  type PhotoExportFormatId,
  type PhotoFrameStyleId,
  type PhotoHistogramResult,
  type PhotoHistoryStack,
  type PhotoOutputSizePresetId,
  type PhotoPresetCategory,
  type PhotoResampleMode,
  type PhotoShapeKind,
  type PhotoShapeLayer,
  type PhotoTextLayer,
  type PhotoToneCurveId,
  type SpotHealPoint,
  type TrgvcWatermarkPosition,
} from '../utils/photoEditorEngine';
import { drawTrgvcCrestOnCanvas } from './TrgvcBrandMark';
import { PictureExportModal, type PictureExportOptions } from './PictureExportModal';
import {
  PictureResizeUpscalePanel,
  type GeminiAiUpscaleRequestOptions,
} from './PictureResizeUpscalePanel';
import {
  clampUpscaleDimension,
  computeCanvasFitRect,
  renderImageSourceToExactCanvas,
  type AiUpscaleFitMode,
} from '../utils/aiImageUpscale';
import { PictureLayersPanel } from './PictureLayersPanel';
import { PictureTextOptionsBar } from './PictureTextOptionsBar';
import {
  applyTextStylePreset,
  computeMagneticSnapPosition,
  hitTestTextLayerAccurate,
  nudgeTextLayerPosition,
  type TextStylePresetId,
} from '../utils/pictureTextOverlay';
import {
  applyQuickFilterToSettings,
  clearQuickFilterFromSettings,
  parseQuickFilterDragPayload,
  QUICK_FILTER_DRAG_MIME,
  resolveLutPresetById,
  serializeQuickFilterDragPayload,
  type QuickFilterPreset,
} from '../utils/quickFilterPresets';
import { PictureQuickFilterPanel } from './PictureQuickFilterPanel';
import {
  PhotoCreativeGeometryPanel,
  PhotoHslMixerPanel,
  PhotoToneCurveEditor,
} from './picture-editor/PhotoProToolsPanels';
import {
  applyLensGeometryToRgba,
  applyPhotoProColorToRgba,
  clonePhotoProTools,
  createDefaultPhotoProTools,
  isCustomCurvesActive,
  isHslMixerActive,
  isLensGeometryActive,
  type PhotoProToolsState,
} from '../utils/photoProTools';
import {
  applyPaneDelta,
  DEFAULT_STUDIO_PANEL_LAYOUT,
  PANEL_LAYOUT_RESET_EVENT,
} from '../utils/panelLayout';
import {
  OMNI_PHOTO_PRESET_EVENT,
  type OmniPhotoPresetDispatch,
} from '../utils/studioOmni1000';
import { PanelResizeHandle } from './PanelResizeHandle';

export interface PictureEditorWorkspaceProps {
  onApplyToAudioStage?: (file: File) => void;
  onSendToAiImageLab?: (dataUrl: string, name: string) => void;
  onSendToExportStudio?: (payload: {
    imageDataUrl: string;
    filename: string;
    width: number;
    height: number;
  }) => void;
  externalImportedPhoto?: { id: string; dataUrl: string; name: string } | null;
  onNotify?: (message: string) => void;
}

interface PhotoSnapshot {
  width: number;
  height: number;
  sourceCanvas: HTMLCanvasElement;
  settings: PhotoDevelopSettings;
  proTools: PhotoProToolsState;
  spotHeals: SpotHealPoint[];
  brushStrokes: BrushStrokeItem[];
  textLayers: PhotoTextLayer[];
  shapeLayers: PhotoShapeLayer[];
}

interface PhotoAssetItem {
  id: string;
  name: string;
  width: number;
  height: number;
  sourceCanvas: HTMLCanvasElement;
  thumbnailUrl: string;
  settings: PhotoDevelopSettings;
  proTools: PhotoProToolsState;
  spotHeals: SpotHealPoint[];
  brushStrokes: BrushStrokeItem[];
  textLayers: PhotoTextLayer[];
  shapeLayers: PhotoShapeLayer[];
  history: PhotoHistoryStack<PhotoSnapshot>;
}

type PhotoshopToolId =
  | 'move'
  | 'crop'
  | 'text'
  | 'shape'
  | 'brush'
  | 'eraser'
  | 'heal'
  | 'dodge-burn'
  | 'eyedropper'
  | 'cutout'
  | 'zoom';

type InspectorTabId = 'develop' | 'color' | 'fx' | 'layers' | 'looks' | 'resize';
type ZoomLevelValue = 'fit' | 25 | 50 | 100 | 200 | 400;

function cloneSnapshotFromItem(item: {
  width: number;
  height: number;
  sourceCanvas: HTMLCanvasElement;
  settings: PhotoDevelopSettings;
  proTools?: PhotoProToolsState;
  spotHeals: SpotHealPoint[];
  brushStrokes: BrushStrokeItem[];
  textLayers: PhotoTextLayer[];
  shapeLayers: PhotoShapeLayer[];
}): PhotoSnapshot {
  return {
    width: item.width,
    height: item.height,
    sourceCanvas: item.sourceCanvas,
    settings: {
      ...item.settings,
      textOverlay: { ...item.settings.textOverlay },
    },
    proTools: clonePhotoProTools(item.proTools ?? createDefaultPhotoProTools()),
    spotHeals: item.spotHeals.map((h) => ({ ...h })),
    brushStrokes: item.brushStrokes.map((b) => ({
      ...b,
      points: b.points.map((pt) => ({ ...pt })),
    })),
    textLayers: item.textLayers.map((t) => ({ ...t })),
    shapeLayers: item.shapeLayers.map((s) => ({ ...s })),
  };
}

function createInitialPhotoAsset(
  id: string,
  name: string,
  sourceCanvas: HTMLCanvasElement
): PhotoAssetItem {
  const base = {
    width: sourceCanvas.width,
    height: sourceCanvas.height,
    sourceCanvas,
    settings: { ...DEFAULT_PHOTO_DEVELOP_SETTINGS, textOverlay: { ...DEFAULT_PHOTO_DEVELOP_SETTINGS.textOverlay } },
    proTools: createDefaultPhotoProTools(),
    spotHeals: [] as SpotHealPoint[],
    brushStrokes: [] as BrushStrokeItem[],
    textLayers: [] as PhotoTextLayer[],
    shapeLayers: [] as PhotoShapeLayer[],
  };
  return {
    id,
    name,
    ...base,
    thumbnailUrl: makeThumbnailDataUrl(sourceCanvas),
    history: createPhotoHistory(cloneSnapshotFromItem(base), 'Original'),
  };
}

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

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, Math.min(w, h) * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function buildRenderedPhotoCanvas(
  asset: PhotoAssetItem,
  mode: 'after' | 'before',
  maxEdgePx?: number,
  selectedLayerRef?: { kind: 'text' | 'shape'; id: string } | null,
  showSelectionBounds = false,
  hiddenTextLayerId: string | null = null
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

  // Step 2: Crop into output canvas (with optional Photoshop Gaussian Blur pre-pass)
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return outCanvas;

  ctx.save();
  if (mode === 'after' && (s.gaussianBlur ?? 0) > 0.1) {
    const blurPx = Math.max(0.5, (s.gaussianBlur ?? 0) * (Math.min(outW, outH) / 720));
    ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  }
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
  ctx.restore();

  if (mode === 'before') {
    return outCanvas;
  }

  // Step 3: Pixel grading + Spot Heal + Levels + Magic Cutout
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

  let finalPixels: Uint8ClampedArray = new Uint8ClampedArray(graded);
  const proTools = asset.proTools ?? createDefaultPhotoProTools();
  if (
    isCustomCurvesActive(proTools.curves) ||
    isHslMixerActive(proTools.hsl) ||
    proTools.colorSplash.enabled ||
    Math.abs(proTools.dehaze ?? 0) > 0 ||
    Math.abs(proTools.clarity ?? 0) > 0
  ) {
    applyPhotoProColorToRgba(finalPixels, proTools);
  }
  if (isLensGeometryActive(proTools.lens)) {
    finalPixels = applyLensGeometryToRgba(finalPixels, outW, outH, proTools.lens);
  }

  const gradedData = new ImageData(new Uint8ClampedArray(finalPixels), outW, outH);
  ctx.putImageData(gradedData, 0, 0);

  // Step 3B: Radial Tilt-Shift / Depth-of-Field Bokeh Blur composite
  if (proTools.tiltShift.enabled && proTools.tiltShift.blurPx > 0.25) {
    const blurCanvas = document.createElement('canvas');
    blurCanvas.width = outW;
    blurCanvas.height = outH;
    const bCtx = blurCanvas.getContext('2d');
    if (bCtx) {
      const scaledBlur = Math.max(1, proTools.tiltShift.blurPx * (Math.min(outW, outH) / 720));
      bCtx.filter = `blur(${scaledBlur.toFixed(1)}px)`;
      bCtx.drawImage(outCanvas, 0, 0);
      bCtx.filter = 'none';
      // Punch a feathered circular hole where the subject stays razor sharp
      const cx = proTools.tiltShift.centerXNorm * outW;
      const cy = proTools.tiltShift.centerYNorm * outH;
      const minDim = Math.min(outW, outH);
      const innerR = Math.max(8, proTools.tiltShift.radiusNorm * minDim);
      const outerR = innerR + Math.max(16, proTools.tiltShift.featherNorm * minDim);
      bCtx.globalCompositeOperation = 'destination-out';
      const grad = bCtx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      bCtx.fillStyle = grad;
      bCtx.fillRect(0, 0, outW, outH);
      ctx.drawImage(blurCanvas, 0, 0);
    }
  }

  // Step 4: Freehand Brush / Alpha Eraser / Dodge / Burn strokes
  for (const stroke of asset.brushStrokes) {
    if (stroke.points.length === 0) continue;
    const strokeMode: BrushStrokeMode = stroke.mode || 'brush';
    ctx.save();
    if (strokeMode === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = stroke.opacity;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.fillStyle = 'rgba(0,0,0,1)';
    } else if (strokeMode === 'dodge') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.45, stroke.opacity * 0.38);
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = Math.max(4, stroke.sizeNorm * Math.min(outW, outH) * 0.35);
    } else if (strokeMode === 'burn') {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = Math.min(0.55, stroke.opacity * 0.45);
      ctx.strokeStyle = '#3f3f46';
      ctx.fillStyle = '#3f3f46';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = stroke.opacity;
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
    }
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

  // Step 5: Photoshop Vector Shape Layers
  const pxScale = Math.min(outW, outH) / 1080;
  for (const layer of asset.shapeLayers) {
    if (!layer.visible) continue;
    const cx = layer.xNorm * outW;
    const cy = layer.yNorm * outH;
    const sw = Math.max(8, layer.widthNorm * outW);
    const sh = Math.max(8, layer.heightNorm * outH);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((layer.rotationDeg * Math.PI) / 180);
    ctx.globalAlpha = layer.opacity;
    ctx.globalCompositeOperation = layer.blendMode;

    const strokePx = Math.max(0, layer.strokeWidth * Math.max(0.45, pxScale));

    if (layer.shape === 'rect') {
      drawRoundedRectPath(ctx, -sw * 0.5, -sh * 0.5, sw, sh, layer.cornerRadius * Math.max(0.45, pxScale));
      if (layer.fillOpacity > 0) {
        ctx.save();
        ctx.globalAlpha = layer.opacity * layer.fillOpacity;
        ctx.fillStyle = layer.fillColor;
        ctx.fill();
        ctx.restore();
      }
      if (strokePx > 0) {
        ctx.strokeStyle = layer.strokeColor;
        ctx.lineWidth = strokePx;
        ctx.stroke();
      }
    } else if (layer.shape === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(0, 0, sw * 0.5, sh * 0.5, 0, 0, Math.PI * 2);
      if (layer.fillOpacity > 0) {
        ctx.save();
        ctx.globalAlpha = layer.opacity * layer.fillOpacity;
        ctx.fillStyle = layer.fillColor;
        ctx.fill();
        ctx.restore();
      }
      if (strokePx > 0) {
        ctx.strokeStyle = layer.strokeColor;
        ctx.lineWidth = strokePx;
        ctx.stroke();
      }
    } else {
      // Line or Arrow
      ctx.strokeStyle = layer.strokeColor;
      ctx.lineWidth = Math.max(2, strokePx);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-sw * 0.5, 0);
      ctx.lineTo(sw * 0.5, 0);
      ctx.stroke();

      if (layer.shape === 'arrow') {
        const headLen = Math.max(12, Math.min(sw * 0.35, ctx.lineWidth * 4));
        ctx.beginPath();
        ctx.moveTo(sw * 0.5, 0);
        ctx.lineTo(sw * 0.5 - headLen, -headLen * 0.65);
        ctx.moveTo(sw * 0.5, 0);
        ctx.lineTo(sw * 0.5 - headLen, headLen * 0.65);
        ctx.stroke();
      }
    }

    if (showSelectionBounds && selectedLayerRef?.kind === 'shape' && selectedLayerRef.id === layer.id) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(-sw * 0.5 - 6, -sh * 0.5 - 6, sw + 12, sh + 12);
    }
    ctx.restore();
  }

  // Step 6: Photoshop Multi-Layer Typography
  for (const layer of asset.textLayers) {
    if (!layer.visible || !layer.text.trim() || layer.id === hiddenTextLayerId) continue;
    const cx = layer.xNorm * outW;
    const cy = layer.yNorm * outH;
    const fontPx = Math.max(12, Math.round(layer.fontSizePx * (outH / 1080)));
    const lines = layer.text.split('\n');
    const lineHeight = fontPx * 1.18;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((layer.rotationDeg * Math.PI) / 180);
    ctx.globalAlpha = layer.opacity;
    ctx.globalCompositeOperation = layer.blendMode;
    ctx.font = `${layer.italic ? 'italic ' : ''}${layer.fontWeight} ${fontPx}px ${layer.fontFamily}`;
    ctx.textAlign = layer.align;
    ctx.textBaseline = 'middle';

    // Measure block width for optional background box & selection outline
    let maxLineWidth = 0;
    const extraTrack = layer.letterSpacing * (outH / 1080);
    for (const ln of lines) {
      const baseW = ctx.measureText(ln).width;
      maxLineWidth = Math.max(maxLineWidth, baseW + Math.max(0, ln.length - 1) * extraTrack);
    }
    const blockH = lines.length * lineHeight;
    const boxLeft =
      layer.align === 'left'
        ? 0
        : layer.align === 'right'
          ? -maxLineWidth
          : -maxLineWidth * 0.5;

    if (layer.bgEnabled) {
      const padX = Math.max(10, fontPx * 0.35);
      const padY = Math.max(6, fontPx * 0.22);
      ctx.save();
      ctx.globalAlpha = layer.opacity * layer.bgOpacity;
      ctx.fillStyle = layer.bgColor;
      drawRoundedRectPath(
        ctx,
        boxLeft - padX,
        -blockH * 0.5 - padY,
        maxLineWidth + padX * 2,
        blockH + padY * 2,
        Math.max(4, fontPx * 0.16)
      );
      ctx.fill();
      ctx.restore();
    }

    if (layer.shadowBlur > 0) {
      ctx.shadowColor = layer.shadowColor || 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = layer.shadowBlur * (outH / 1080);
      ctx.shadowOffsetY = Math.max(1, (layer.shadowBlur * 0.18) * (outH / 1080));
    }

    const drawTrackedLine = (lineText: string, yPos: number, modeOp: 'fill' | 'stroke') => {
      if (Math.abs(extraTrack) < 0.2) {
        if (modeOp === 'stroke') ctx.strokeText(lineText, 0, yPos);
        else ctx.fillText(lineText, 0, yPos);
        return;
      }
      const chars = Array.from(lineText);
      const totalW =
        chars.reduce((acc, ch) => acc + ctx.measureText(ch).width, 0) +
        Math.max(0, chars.length - 1) * extraTrack;
      let cursorX =
        layer.align === 'left' ? 0 : layer.align === 'right' ? -totalW : -totalW * 0.5;
      ctx.save();
      ctx.textAlign = 'left';
      for (const ch of chars) {
        if (modeOp === 'stroke') ctx.strokeText(ch, cursorX, yPos);
        else ctx.fillText(ch, cursorX, yPos);
        cursorX += ctx.measureText(ch).width + extraTrack;
      }
      ctx.restore();
    };

    const startY = -((lines.length - 1) * lineHeight) * 0.5;
    for (let li = 0; li < lines.length; li += 1) {
      const yPos = startY + li * lineHeight;
      if (layer.strokeWidth > 0) {
        ctx.strokeStyle = layer.strokeColor;
        ctx.lineWidth = Math.max(1, layer.strokeWidth * (outH / 1080));
        ctx.lineJoin = 'round';
        drawTrackedLine(lines[li], yPos, 'stroke');
      }
      ctx.fillStyle = layer.color;
      drawTrackedLine(lines[li], yPos, 'fill');
    }

    if (showSelectionBounds && selectedLayerRef?.kind === 'text' && selectedLayerRef.id === layer.id) {
      ctx.shadowBlur = 0;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(boxLeft - 10, -blockH * 0.5 - 8, maxLineWidth + 20, blockH + 16);
    }
    ctx.restore();
  }

  // Step 7: Frame Styles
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

  // Step 8: Legacy Cover Art Headline Overlay (if enabled)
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

  // Step 9: TRGVC Vector Emblem Stamp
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
    step < 1
      ? `${value > 0 && min < 0 ? '+' : ''}${value.toFixed(2)}${unit}`
      : `${value > 0 && min < 0 ? '+' : ''}${Math.round(value)}${unit}`;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <button
          type="button"
          onClick={() => onChange(defaultValue)}
          title={`Click label to reset ${label}`}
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
  onSendToExportStudio,
  externalImportedPhoto,
  onNotify,
}: PictureEditorWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastExternalIdRef = useRef<string | null>(null);

  const [photos, setPhotos] = useState<PhotoAssetItem[]>([]);

  const [selectedPhotoId, setSelectedPhotoId] = useState<string>('');
  const [showFilmstrip, setShowFilmstrip] = useState<boolean>(true);
  const [leftBinPx, setLeftBinPx] = useState<number>(DEFAULT_STUDIO_PANEL_LAYOUT.photoLeftBinPx);
  const [rightInspectorPx, setRightInspectorPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.photoRightInspectorPx
  );
  const [histogramPx, setHistogramPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.photoHistogramPx
  );
  const [quickFiltersPx, setQuickFiltersPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.photoQuickFiltersPx
  );
  const binDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.photoLeftBinPx);
  const inspectorDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.photoRightInspectorPx);
  const histogramDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.photoHistogramPx);
  const quickFiltersDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.photoQuickFiltersPx);

  useEffect(() => {
    const handleReset = () => {
      setLeftBinPx(DEFAULT_STUDIO_PANEL_LAYOUT.photoLeftBinPx);
      setRightInspectorPx(DEFAULT_STUDIO_PANEL_LAYOUT.photoRightInspectorPx);
      setHistogramPx(DEFAULT_STUDIO_PANEL_LAYOUT.photoHistogramPx);
      setQuickFiltersPx(DEFAULT_STUDIO_PANEL_LAYOUT.photoQuickFiltersPx);
    };
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
  }, []);

  const [showQuickFilters, setShowQuickFilters] = useState<boolean>(true);
  const [draggingQuickFilter, setDraggingQuickFilter] = useState<QuickFilterPreset | null>(null);
  const [isCanvasFilterDragOver, setIsCanvasFilterDragOver] = useState<boolean>(false);
  const canvasFilterDragDepthRef = useRef<number>(0);
  const [activeTool, setActiveTool] = useState<PhotoshopToolId>('move');
  const [inspectorTab, setInspectorTab] = useState<InspectorTabId>('develop');
  const [presetCategory, setPresetCategory] = useState<PhotoPresetCategory | 'all'>('all');
  const [activeSmartRecipeId, setActiveSmartRecipeId] = useState<PhotoSmartRecipeId | null>(null);

  const [selectedLayerRef, setSelectedLayerRef] = useState<{
    kind: 'text' | 'shape';
    id: string;
  } | null>(null);
  const [editingTextLayerId, setEditingTextLayerId] = useState<string | null>(null);
  const [activeSnapGuides, setActiveSnapGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const inlineTextInputRef = useRef<HTMLTextAreaElement | null>(null);
  const draggingLayerRef = useRef<{
    kind: 'text' | 'shape';
    id: string;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);

  const [splitCompare, setSplitCompare] = useState<boolean>(false);
  const [splitPosNorm, setSplitPosNorm] = useState<number>(0.5);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const [holdOriginal, setHoldOriginal] = useState<boolean>(false);
  const [compositionGuide, setCompositionGuide] = useState<PhotoCompositionGuide>('none');
  const [previewPerfMode, setPreviewPerfMode] = useState<'quality' | 'fast'>('quality');
  const [editSnapshots, setEditSnapshots] = useState<PhotoEditSnapshot<PhotoDevelopSettings>[]>([]);
  const [activeSnapshotId, setActiveSnapshotId] = useState<string | null>(null);
  const [zoomPct, setZoomPct] = useState<ZoomLevelValue>('fit');

  // Tool options state
  const [healRadiusPct, setHealRadiusPct] = useState<number>(3.2);
  const [brushColor, setBrushColor] = useState<string>('#38bdf8');
  const [brushSizePct, setBrushSizePct] = useState<number>(2.0);
  const [brushOpacity, setBrushOpacity] = useState<number>(0.88);
  const [dodgeBurnSubMode, setDodgeBurnSubMode] = useState<'dodge' | 'burn'>('dodge');
  const [activeShapeKind, setActiveShapeKind] = useState<PhotoShapeKind>('rect');
  const activeStrokeRef = useRef<BrushStrokeItem | null>(null);

  const [copiedSettings, setCopiedSettings] = useState<PhotoDevelopSettings | null>(null);
  const [copiedProTools, setCopiedProTools] = useState<PhotoProToolsState | null>(null);
  const [loupeReadout, setLoupeReadout] = useState<{
    r: number;
    g: number;
    b: number;
    hex: string;
  } | null>(null);
  const [histogram, setHistogram] = useState<PhotoHistogramResult>(() =>
    computeImageHistogram(new Uint8ClampedArray(16), 48)
  );

  // Export Modal & AI Upscale state
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [exportModalPreviewUrl, setExportModalPreviewUrl] = useState<string | null>(null);
  const [lastExportFormat, setLastExportFormat] = useState<PhotoExportFormatId>('image/png');
  const [lastExportQuality, setLastExportQuality] = useState<number>(92);
  const [lastExportSize, setLastExportSize] = useState<PhotoOutputSizePresetId>('original');
  const [isExportingSingle, setIsExportingSingle] = useState<boolean>(false);
  const [isExportingBatch, setIsExportingBatch] = useState<boolean>(false);

  const [isAiUpscaling, setIsAiUpscaling] = useState<boolean>(false);
  const [aiUpscaleError, setAiUpscaleError] = useState<string | null>(null);

  // External images from AI Lab or Audio Stage are imported below

  // Receive external images from AI Lab or Audio Stage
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
      const newItem = createInitialPhotoAsset(
        newId,
        externalImportedPhoto.name || 'AI_Generated_Artwork.png',
        c
      );
      setPhotos((prev) => [newItem, ...prev]);
      setSelectedPhotoId(newId);
      setSelectedLayerRef(null);
    };
    img.src = externalImportedPhoto.dataUrl;
  }, [externalImportedPhoto]);

  const activePhoto = useMemo(
    () => photos.find((p) => p.id === selectedPhotoId) ?? photos[0] ?? null,
    [photos, selectedPhotoId]
  );

  // Mutate active photo with optional Undo History commit
  const mutateActivePhoto = useCallback(
    (updater: (photo: PhotoAssetItem) => PhotoAssetItem, historyLabel?: string) => {
      if (!activePhoto) return;
      const targetId = activePhoto.id;
      setPhotos((prev) =>
        prev.map((p) => {
          if (p.id !== targetId) return p;
          const updated = updater(p);
          if (historyLabel) {
            return {
              ...updated,
              history: pushPhotoHistory(
                updated.history,
                cloneSnapshotFromItem(updated),
                historyLabel,
                30
              ),
            };
          }
          // Keep the current non-root history entry in sync with live edits (e.g. typing in a new text layer)
          // so undoing a subsequent action (like Resize or Upscale) does not erase the typed text.
          if (updated.history.index > 0) {
            const entries = updated.history.entries.slice();
            entries[updated.history.index] = {
              ...entries[updated.history.index],
              state: cloneSnapshotFromItem(updated),
            };
            return {
              ...updated,
              history: { ...updated.history, entries },
            };
          }
          return updated;
        })
      );
    },
    [activePhoto]
  );

  const updateActiveSettings = useCallback(
    (
      patchOrUpdater:
        | Partial<PhotoDevelopSettings>
        | ((prev: PhotoDevelopSettings) => PhotoDevelopSettings),
      historyLabel?: string
    ) => {
      mutateActivePhoto((p) => {
        const nextRaw =
          typeof patchOrUpdater === 'function'
            ? patchOrUpdater(p.settings)
            : { ...p.settings, ...patchOrUpdater };
        return {
          ...p,
          settings: normalizePhotoDevelopSettings(nextRaw),
        };
      }, historyLabel);
    },
    [mutateActivePhoto]
  );

  const handleApplyQuickFilter = useCallback(
    (presetId: string) => {
      const lut = resolveLutPresetById(presetId);
      if (!lut) return;
      updateActiveSettings(
        (cur) => applyQuickFilterToSettings(cur, presetId, cur.presetStrength || 100) ?? cur,
        `Quick Filter: ${lut.name}`
      );
      onNotify?.(`Applied Quick Filter: ${lut.name}`);
    },
    [updateActiveSettings, onNotify]
  );

  const handleResetQuickFilter = useCallback(() => {
    updateActiveSettings((cur) => clearQuickFilterFromSettings(cur), 'Reset Quick Filter');
    onNotify?.('Reset Quick Filter back to original tone');
  }, [updateActiveSettings, onNotify]);

  useEffect(() => {
    const onOmniPhotoPreset = (ev: Event) => {
      const detail = (ev as CustomEvent<OmniPhotoPresetDispatch>).detail;
      if (!detail?.patch) return;
      updateActiveSettings(
        (cur) => ({
          ...cur,
          ...detail.patch,
        }),
        `Feature Suite: ${detail.label}`
      );
      onNotify?.(`Applied Photo Preset: ${detail.label}`);
    };
    window.addEventListener(OMNI_PHOTO_PRESET_EVENT, onOmniPhotoPreset);
    return () => window.removeEventListener(OMNI_PHOTO_PRESET_EVENT, onOmniPhotoPreset);
  }, [updateActiveSettings, onNotify]);

  const hasQuickFilterDragData = useCallback(
    (dt: DataTransfer | null): boolean => {
      if (draggingQuickFilter) return true;
      if (!dt) return false;
      const types = Array.from(dt.types || []);
      return types.includes(QUICK_FILTER_DRAG_MIME) || types.includes('text/plain');
    },
    [draggingQuickFilter]
  );

  const handleCanvasFilterDragEnter = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!hasQuickFilterDragData(e.dataTransfer)) return;
      e.preventDefault();
      canvasFilterDragDepthRef.current += 1;
      setIsCanvasFilterDragOver(true);
    },
    [hasQuickFilterDragData]
  );

  const handleCanvasFilterDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (e.dataTransfer.types.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        return;
      }
      if (!hasQuickFilterDragData(e.dataTransfer)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isCanvasFilterDragOver) {
        setIsCanvasFilterDragOver(true);
      }
    },
    [hasQuickFilterDragData, isCanvasFilterDragOver]
  );

  const handleCanvasFilterDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (canvasFilterDragDepthRef.current <= 0) return;
    e.preventDefault();
    canvasFilterDragDepthRef.current = Math.max(0, canvasFilterDragDepthRef.current - 1);
    if (canvasFilterDragDepthRef.current === 0) {
      setIsCanvasFilterDragOver(false);
    }
  }, []);

  const handleCanvasFilterDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      const raw =
        e.dataTransfer.getData(QUICK_FILTER_DRAG_MIME) ||
        e.dataTransfer.getData('text/plain') ||
        draggingQuickFilter?.id ||
        '';
      canvasFilterDragDepthRef.current = 0;
      setIsCanvasFilterDragOver(false);
      setDraggingQuickFilter(null);
      const parsed = parseQuickFilterDragPayload(raw);
      if (!parsed) return;
      e.preventDefault();
      handleApplyQuickFilter(parsed.id);
    },
    [draggingQuickFilter, handleApplyQuickFilter]
  );

  const applyHistorySnapshot = useCallback((photo: PhotoAssetItem, snap: PhotoSnapshot): PhotoAssetItem => {
    return {
      ...photo,
      width: snap.width,
      height: snap.height,
      sourceCanvas: snap.sourceCanvas,
      thumbnailUrl: makeThumbnailDataUrl(snap.sourceCanvas),
      settings: normalizePhotoDevelopSettings(snap.settings),
      proTools: clonePhotoProTools(snap.proTools ?? createDefaultPhotoProTools()),
      spotHeals: snap.spotHeals.map((h) => ({ ...h })),
      brushStrokes: snap.brushStrokes.map((b) => ({
        ...b,
        points: b.points.map((pt) => ({ ...pt })),
      })),
      textLayers: snap.textLayers.map((t) => ({ ...t })),
      shapeLayers: snap.shapeLayers.map((s) => ({ ...s })),
    };
  }, []);

  const activeProTools = activePhoto?.proTools ?? createDefaultPhotoProTools();

  const updateActiveProTools = useCallback(
    (
      updater: PhotoProToolsState | ((cur: PhotoProToolsState) => PhotoProToolsState),
      historyLabel?: string
    ) => {
      mutateActivePhoto(
        (photo) => ({
          ...photo,
          proTools:
            typeof updater === 'function'
              ? updater(photo.proTools ?? createDefaultPhotoProTools())
              : updater,
        }),
        historyLabel
      );
    },
    [mutateActivePhoto]
  );

  const handleCopyEdits = useCallback(() => {
    if (!activePhoto) return;
    setCopiedSettings({
      ...activePhoto.settings,
      textOverlay: { ...activePhoto.settings.textOverlay },
    });
    setCopiedProTools(clonePhotoProTools(activePhoto.proTools ?? createDefaultPhotoProTools()));
    onNotify?.('Copied color, HSL, curve, and FX settings');
  }, [activePhoto, onNotify]);

  const handlePasteEdits = useCallback(() => {
    if (!activePhoto || !copiedSettings) return;
    mutateActivePhoto(
      (photo) => ({
        ...photo,
        settings: {
          ...copiedSettings,
          textOverlay: { ...photo.settings.textOverlay },
        },
        proTools: copiedProTools
          ? clonePhotoProTools(copiedProTools)
          : photo.proTools ?? createDefaultPhotoProTools(),
      }),
      'Paste Edit Settings'
    );
    onNotify?.('Pasted edit settings onto current photo');
  }, [activePhoto, copiedProTools, copiedSettings, mutateActivePhoto, onNotify]);

  const handleUndo = useCallback(() => {
    if (!activePhoto) return;
    const { stack, state } = undoPhotoHistory(activePhoto.history);
    if (!state) return;
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === activePhoto.id ? { ...applyHistorySnapshot(p, state), history: stack } : p
      )
    );
    onNotify?.(`Undo: ${stack.entries[stack.index]?.label ?? 'Previous state'}`);
  }, [activePhoto, applyHistorySnapshot, onNotify]);

  const handleRedo = useCallback(() => {
    if (!activePhoto) return;
    const { stack, state } = redoPhotoHistory(activePhoto.history);
    if (!state) return;
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === activePhoto.id ? { ...applyHistorySnapshot(p, state), history: stack } : p
      )
    );
    onNotify?.(`Redo: ${stack.entries[stack.index]?.label ?? 'Next state'}`);
  }, [activePhoto, applyHistorySnapshot, onNotify]);

  const handleJumpToHistory = useCallback(
    (index: number) => {
      if (!activePhoto) return;
      const entry = activePhoto.history.entries[index];
      if (!entry) return;
      const nextStack: PhotoHistoryStack<PhotoSnapshot> = {
        ...activePhoto.history,
        index,
      };
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === activePhoto.id
            ? { ...applyHistorySnapshot(p, entry.state), history: nextStack }
            : p
        )
      );
    },
    [activePhoto, applyHistorySnapshot]
  );

  // Add Text Layer (opens inline on-canvas editor immediately)
  const handleAddTextLayer = useCallback(
    (xNorm = 0.5, yNorm = 0.5) => {
      if (!activePhoto) return;
      const layer = createDefaultTextLayer(activePhoto.textLayers.length + 1, 'STUDIO TITLE');
      layer.xNorm = xNorm;
      layer.yNorm = yNorm;
      layer.color = '#ffffff';
      mutateActivePhoto(
        (p) => ({
          ...p,
          textLayers: [...p.textLayers, layer],
        }),
        'Add Text Layer'
      );
      setSelectedLayerRef({ kind: 'text', id: layer.id });
      setEditingTextLayerId(layer.id);
      setInspectorTab('layers');
      setActiveTool('text');
      onNotify?.('Type directly on the canvas — drag to reposition or double-click any text to edit');
    },
    [activePhoto, mutateActivePhoto, onNotify]
  );

  const handleUpdateTextLayer = useCallback(
    (id: string, patch: Partial<PhotoTextLayer>, commit = false) => {
      mutateActivePhoto(
        (p) => ({
          ...p,
          textLayers: p.textLayers.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        }),
        commit ? 'Style Text Overlay' : undefined
      );
    },
    [mutateActivePhoto]
  );

  const handleApplyTextStylePreset = useCallback(
    (id: string, presetId: TextStylePresetId) => {
      mutateActivePhoto(
        (p) => ({
          ...p,
          textLayers: p.textLayers.map((t) =>
            t.id === id ? applyTextStylePreset(t, presetId) : t
          ),
        }),
        `Text Style (${presetId})`
      );
    },
    [mutateActivePhoto]
  );

  const handleCommitInlineText = useCallback(() => {
    setEditingTextLayerId((currentId) => {
      if (!currentId) return null;
      return null;
    });
  }, []);

  const activeSelectedTextLayer = useMemo(() => {
    if (!activePhoto || selectedLayerRef?.kind !== 'text') return null;
    return activePhoto.textLayers.find((t) => t.id === selectedLayerRef.id) ?? null;
  }, [activePhoto, selectedLayerRef]);

  const editingTextLayer = useMemo(() => {
    if (!activePhoto || !editingTextLayerId) return null;
    return activePhoto.textLayers.find((t) => t.id === editingTextLayerId) ?? null;
  }, [activePhoto, editingTextLayerId]);

  useEffect(() => {
    if (editingTextLayerId && inlineTextInputRef.current) {
      inlineTextInputRef.current.focus();
      inlineTextInputRef.current.select();
    }
  }, [editingTextLayerId]);

  // Add Shape Layer
  const handleAddShapeLayer = useCallback(
    (shape: PhotoShapeKind, xNorm = 0.5, yNorm = 0.5) => {
      if (!activePhoto) return;
      const layer = createDefaultShapeLayer(shape, activePhoto.shapeLayers.length + 1);
      layer.xNorm = xNorm;
      layer.yNorm = yNorm;
      layer.fillColor = brushColor;
      mutateActivePhoto(
        (p) => ({
          ...p,
          shapeLayers: [...p.shapeLayers, layer],
        }),
        `Add ${shape} Shape`
      );
      setSelectedLayerRef({ kind: 'shape', id: layer.id });
      setInspectorTab('layers');
      setActiveTool('move');
    },
    [activePhoto, brushColor, mutateActivePhoto]
  );

  const handleDeleteLayer = useCallback(
    (kind: 'text' | 'shape', id: string) => {
      mutateActivePhoto((p) => {
        if (kind === 'text') {
          return { ...p, textLayers: p.textLayers.filter((l) => l.id !== id) };
        }
        return { ...p, shapeLayers: p.shapeLayers.filter((l) => l.id !== id) };
      }, `Delete ${kind} Layer`);
      setSelectedLayerRef((cur) => (cur?.id === id ? null : cur));
      setEditingTextLayerId((cur) => (cur === id ? null : cur));
    },
    [mutateActivePhoto]
  );

  // Keyboard shortcuts (Ctrl+Z, Ctrl+Shift+Z, Delete layer, single-key Photoshop tools)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (isEditingInput) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (isEditingInput) return;
        e.preventDefault();
        handleRedo();
        return;
      }
      if (isEditingInput || exportModalOpen) return;

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedLayerRef) {
        e.preventDefault();
        handleDeleteLayer(selectedLayerRef.kind, selectedLayerRef.id);
        return;
      }

      if (
        selectedLayerRef?.kind === 'text' &&
        (e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 0.025 : 0.005;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        mutateActivePhoto(
          (p) => ({
            ...p,
            textLayers: p.textLayers.map((t) =>
              t.id === selectedLayerRef.id
                ? { ...t, ...nudgeTextLayerPosition(t.xNorm, t.yNorm, dx, dy) }
                : t
            ),
          }),
          'Nudge Text Position'
        );
        return;
      }

      const keyMap: Record<string, PhotoshopToolId> = {
        v: 'move',
        c: 'crop',
        t: 'text',
        u: 'shape',
        b: 'brush',
        e: 'eraser',
        j: 'heal',
        o: 'dodge-burn',
        i: 'eyedropper',
        w: 'cutout',
        z: 'zoom',
      };
      const mapped = keyMap[e.key.toLowerCase()];
      if (mapped && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setActiveTool(mapped);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exportModalOpen, handleDeleteLayer, handleRedo, handleUndo, mutateActivePhoto, selectedLayerRef]);

  // Render preview canvas & live RGB histogram
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !activePhoto) return;

    const curSettings = activePhoto.settings;
    const hasHeavySpatialFilter = Boolean(
      (curSettings.radialBlur ?? 0) > 0 ||
        (curSettings.motionBlur ?? 0) > 0 ||
        (curSettings.embossStrength ?? 0) > 0 ||
        curSettings.sharpen > 0 ||
        curSettings.denoise > 0 ||
        (curSettings.gaussianBlur ?? 0) > 0
    );
    const previewMaxEdge = resolvePhotoPreviewMaxDim({
      isInteractiveScrubbing: false,
      hasHeavySpatialFilter,
      performanceMode: previewPerfMode,
    });
    const afterCanvas = buildRenderedPhotoCanvas(
      activePhoto,
      'after',
      previewMaxEdge,
      selectedLayerRef,
      activeTool === 'move' || activeTool === 'text' || activeTool === 'shape',
      editingTextLayerId
    );
    canvas.width = afterCanvas.width;
    canvas.height = afterCanvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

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
      ctx.clearRect(0, 0, splitX, afterCanvas.height);
      ctx.drawImage(beforeCanvas, 0, 0);
      ctx.restore();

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

    if (compositionGuide !== 'none') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 1;
      if (compositionGuide === 'thirds') {
        for (let i = 1; i <= 2; i += 1) {
          const gx = Math.round((canvas.width * i) / 3);
          const gy = Math.round((canvas.height * i) / 3);
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, canvas.height);
          ctx.moveTo(0, gy);
          ctx.lineTo(canvas.width, gy);
          ctx.stroke();
        }
      } else if (compositionGuide === 'golden') {
        const phiA = 0.382;
        const phiB = 0.618;
        for (const ratio of [phiA, phiB]) {
          const gx = Math.round(canvas.width * ratio);
          const gy = Math.round(canvas.height * ratio);
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, canvas.height);
          ctx.moveTo(0, gy);
          ctx.lineTo(canvas.width, gy);
          ctx.stroke();
        }
      } else if (compositionGuide === 'crosshair') {
        const cx = Math.round(canvas.width / 2);
        const cy = Math.round(canvas.height / 2);
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, canvas.height);
        ctx.moveTo(0, cy);
        ctx.lineTo(canvas.width, cy);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(canvas.width, canvas.height) * 0.08, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (activeSnapGuides.x !== null || activeSnapGuides.y !== null) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      if (activeSnapGuides.x !== null) {
        const sx = Math.round(canvas.width * activeSnapGuides.x);
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, canvas.height);
        ctx.stroke();
      }
      if (activeSnapGuides.y !== null) {
        const sy = Math.round(canvas.height * activeSnapGuides.y);
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(canvas.width, sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    const afterCtx = afterCanvas.getContext('2d', { willReadFrequently: true });
    if (afterCtx) {
      const data = afterCtx.getImageData(0, 0, afterCanvas.width, afterCanvas.height);
      setHistogram(computeImageHistogram(data.data, 56));
    }
  }, [
    activePhoto,
    activeTool,
    selectedLayerRef,
    editingTextLayerId,
    activeSnapGuides,
    splitCompare,
    splitPosNorm,
    holdOriginal,
    compositionGuide,
    previewPerfMode,
  ]);

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter(
        (f) =>
          f.type.startsWith('image/') ||
          /\.(png|jpe?g|webp|gif|bmp|avif|ico|svg)$/i.test(f.name)
      );
      if (list.length === 0) {
        onNotify?.('Select one or more image files (PNG, JPG, WEBP, AVIF, BMP, SVG).');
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

          loadedItems.push(
            createInitialPhotoAsset(
              `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              file.name,
              c
            )
          );
        } catch {
          // Skip unreadable image
        }
      }

      if (loadedItems.length > 0) {
        setPhotos((prev) => [...loadedItems, ...prev]);
        setSelectedPhotoId(loadedItems[0].id);
        setSelectedLayerRef(null);
        onNotify?.(
          `Imported ${loadedItems.length} ${loadedItems.length === 1 ? 'photo' : 'photos'} into Picture Studio`
        );
      }
    },
    [onNotify]
  );

  // Image Resize (true pixel resample with Cover/Contain/Stretch fit mode + undoable)
  const handleApplyImageResize = useCallback(
    (
      nextWidth: number,
      nextHeight: number,
      resampleMode: PhotoResampleMode,
      fitMode: AiUpscaleFitMode = 'stretch'
    ) => {
      if (!activePhoto) return;
      const w = clampUpscaleDimension(nextWidth, activePhoto.width);
      const h = clampUpscaleDimension(nextHeight, activePhoto.height);

      let resized: HTMLCanvasElement;
      if (resampleMode === 'high') {
        resized = renderImageSourceToExactCanvas(activePhoto.sourceCanvas, w, h, fitMode);
      } else {
        resized = document.createElement('canvas');
        resized.width = w;
        resized.height = h;
        const rctx = resized.getContext('2d');
        if (!rctx) return;
        if (fitMode === 'contain') {
          rctx.fillStyle = '#090b10';
          rctx.fillRect(0, 0, w, h);
        }
        rctx.imageSmoothingEnabled = resampleMode !== 'pixelated';
        if (resampleMode !== 'pixelated') {
          rctx.imageSmoothingQuality = 'medium';
        }
        const fit = computeCanvasFitRect(
          activePhoto.sourceCanvas.width,
          activePhoto.sourceCanvas.height,
          w,
          h,
          fitMode
        );
        rctx.drawImage(
          activePhoto.sourceCanvas,
          fit.sx,
          fit.sy,
          fit.sw,
          fit.sh,
          fit.dx,
          fit.dy,
          fit.dw,
          fit.dh
        );
      }

      mutateActivePhoto(
        (p) => ({
          ...p,
          width: w,
          height: h,
          sourceCanvas: resized,
          thumbnailUrl: makeThumbnailDataUrl(resized),
        }),
        `Image Resize (${w}×${h})`
      );
      onNotify?.(`Resized image to ${w} × ${h} px (${fitMode} · ${resampleMode})`);
    },
    [activePhoto, mutateActivePhoto, onNotify]
  );

  // Canvas Resize (3x3 anchor expand/crop + undoable)
  const handleApplyCanvasResize = useCallback(
    (nextWidth: number, nextHeight: number, anchor: CanvasAnchor9, fillHex: string | null) => {
      if (!activePhoto) return;
      const w = Math.max(16, Math.min(8192, Math.round(nextWidth)));
      const h = Math.max(16, Math.min(8192, Math.round(nextHeight)));
      const nextCanvas = document.createElement('canvas');
      nextCanvas.width = w;
      nextCanvas.height = h;
      const ctx = nextCanvas.getContext('2d');
      if (!ctx) return;

      if (fillHex) {
        ctx.fillStyle = fillHex;
        ctx.fillRect(0, 0, w, h);
      }
      const { dx, dy } = resolveCanvasResizePlacement(
        activePhoto.width,
        activePhoto.height,
        w,
        h,
        anchor
      );
      ctx.drawImage(activePhoto.sourceCanvas, dx, dy);

      mutateActivePhoto(
        (p) => ({
          ...p,
          width: w,
          height: h,
          sourceCanvas: nextCanvas,
          thumbnailUrl: makeThumbnailDataUrl(nextCanvas),
        }),
        `Canvas Size (${w}×${h})`
      );
      onNotify?.(`Updated canvas frame to ${w} × ${h} px`);
    },
    [activePhoto, mutateActivePhoto, onNotify]
  );

  // Offline Local Super-Res 2x / 4x (progressive high-quality resample + edge-preserving unsharp mask)
  const handleRunLocalSuperRes = useCallback(
    (factor: 2 | 4) => {
      if (!activePhoto) return;
      const targetW = Math.min(8192, Math.round(activePhoto.width * factor));
      const targetH = Math.min(8192, Math.round(activePhoto.height * factor));

      // Progressive 2x steps preserve cleaner edges
      let current = activePhoto.sourceCanvas;
      const steps = factor === 4 ? 2 : 1;
      for (let stepIdx = 0; stepIdx < steps; stepIdx += 1) {
        const stepW =
          stepIdx === steps - 1
            ? targetW
            : Math.min(targetW, Math.round(current.width * 2));
        const stepH =
          stepIdx === steps - 1
            ? targetH
            : Math.min(targetH, Math.round(current.height * 2));

        const nextCanvas = document.createElement('canvas');
        nextCanvas.width = stepW;
        nextCanvas.height = stepH;
        const nctx = nextCanvas.getContext('2d', { willReadFrequently: true });
        if (!nctx) break;
        nctx.imageSmoothingEnabled = true;
        nctx.imageSmoothingQuality = 'high';
        nctx.drawImage(current, 0, 0, stepW, stepH);

        // Apply local unsharp mask when image pixel count is safe for main-thread responsiveness
        if (stepW * stepH <= 16_000_000) {
          const imgData = nctx.getImageData(0, 0, stepW, stepH);
          const sharpened = applyLocalSuperResSharpenRgba(imgData.data, stepW, stepH, 0.58);
          nctx.putImageData(new ImageData(new Uint8ClampedArray(sharpened), stepW, stepH), 0, 0);
        }
        current = nextCanvas;
      }

      mutateActivePhoto(
        (p) => ({
          ...p,
          width: current.width,
          height: current.height,
          sourceCanvas: current,
          thumbnailUrl: makeThumbnailDataUrl(current),
        }),
        `Local Super-Res ${factor}× (${current.width}×${current.height})`
      );
      onNotify?.(`Applied Local ${factor}× Super-Res Sharpen → ${current.width} × ${current.height} px`);
    },
    [activePhoto, mutateActivePhoto, onNotify]
  );

  // Offline Local Super-Res to EXACT target dimensions (e.g. 720p/1080p/1440p/2160p 16:9 / 9:16 or custom)
  const handleRunLocalTargetUpscale = useCallback(
    (targetWidth: number, targetHeight: number, fitMode: AiUpscaleFitMode) => {
      if (!activePhoto) return;
      const dstW = clampUpscaleDimension(targetWidth, activePhoto.width);
      const dstH = clampUpscaleDimension(targetHeight, activePhoto.height);

      const nextCanvas = renderImageSourceToExactCanvas(
        activePhoto.sourceCanvas,
        dstW,
        dstH,
        fitMode
      );

      // Edge-preserving unsharp pass when enlarging and within safe main-thread pixel budget
      const isEnlarging =
        dstW > activePhoto.sourceCanvas.width || dstH > activePhoto.sourceCanvas.height;
      if (isEnlarging && dstW * dstH <= 16_000_000) {
        const nctx = nextCanvas.getContext('2d', { willReadFrequently: true });
        if (nctx) {
          const imgData = nctx.getImageData(0, 0, dstW, dstH);
          const sharpened = applyLocalSuperResSharpenRgba(imgData.data, dstW, dstH, 0.52);
          nctx.putImageData(
            new ImageData(new Uint8ClampedArray(sharpened), dstW, dstH),
            0,
            0
          );
        }
      }

      mutateActivePhoto(
        (p) => ({
          ...p,
          width: dstW,
          height: dstH,
          sourceCanvas: nextCanvas,
          thumbnailUrl: makeThumbnailDataUrl(nextCanvas),
        }),
        `Offline Super-Res (${dstW}×${dstH})`
      );
      onNotify?.(`Applied Offline Super-Res → ${dstW} × ${dstH} px (${fitMode})`);
    },
    [activePhoto, mutateActivePhoto, onNotify]
  );

  // Server-side Gemini AI Neural Upscale (POST /api/ai/picture-upscale) with exact target sizing
  const handleRunGeminiAiUpscale = useCallback(
    async (options: GeminiAiUpscaleRequestOptions) => {
      if (!activePhoto) return;
      setIsAiUpscaling(true);
      setAiUpscaleError(null);
      try {
        // Send clean sourceCanvas (<=1536px max edge) so non-destructive adjustments & layers are never double-baked
        const srcCanvas = activePhoto.sourceCanvas;
        const maxUploadEdge = 1536;
        const uploadScale = Math.min(1, maxUploadEdge / Math.max(srcCanvas.width, srcCanvas.height));
        const uploadW = Math.max(16, Math.round(srcCanvas.width * uploadScale));
        const uploadH = Math.max(16, Math.round(srcCanvas.height * uploadScale));
        const payloadCanvas = document.createElement('canvas');
        payloadCanvas.width = uploadW;
        payloadCanvas.height = uploadH;
        const pctx = payloadCanvas.getContext('2d');
        if (pctx) {
          pctx.imageSmoothingEnabled = true;
          pctx.imageSmoothingQuality = 'high';
          pctx.drawImage(srcCanvas, 0, 0, uploadW, uploadH);
        }
        const imageDataUrl = payloadCanvas.toDataURL('image/png');

        const resp = await fetch('/api/ai/picture-upscale', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl,
            targetSize: options.targetSize,
            resolutionPreset: options.resolutionPreset,
            targetWidth: options.targetWidth,
            targetHeight: options.targetHeight,
            sourceWidth: activePhoto.width,
            sourceHeight: activePhoto.height,
            reframeToAspect: options.isAspectRatioChanged,
            model: options.model,
            styleMode: options.styleMode,
            aspectRatio: options.geminiAspectRatio,
          }),
        });

        const payload = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          imageDataUrl?: string;
          model?: string;
          error?: string;
        };

        if (!resp.ok || !payload.ok || !payload.imageDataUrl) {
          throw new Error(
            payload.error || `AI upscale request failed (HTTP ${resp.status}).`
          );
        }

        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not decode AI-upscaled image.'));
          el.src = payload.imageDataUrl!;
        });

        // Conform AI master output to exact requested pixel dimensions (e.g. 1920x1080, 3840x2160, 1080x1920, or custom WxH)
        const exactW = clampUpscaleDimension(options.targetWidth, img.naturalWidth);
        const exactH = clampUpscaleDimension(options.targetHeight, img.naturalHeight);
        const nextCanvas = renderImageSourceToExactCanvas(img, exactW, exactH, options.fitMode);

        // If Gemini fallback model returned lower native resolution than requested, add subtle micro-sharpening
        if (
          (img.naturalWidth < exactW * 0.9 || img.naturalHeight < exactH * 0.9) &&
          exactW * exactH <= 16_000_000
        ) {
          const nctx = nextCanvas.getContext('2d', { willReadFrequently: true });
          if (nctx) {
            const imgData = nctx.getImageData(0, 0, exactW, exactH);
            const sharpened = applyLocalSuperResSharpenRgba(imgData.data, exactW, exactH, 0.36);
            nctx.putImageData(
              new ImageData(new Uint8ClampedArray(sharpened), exactW, exactH),
              0,
              0
            );
          }
        }

        const presetTag =
          options.resolutionPreset === 'custom'
            ? 'Custom'
            : `${options.resolutionPreset} ${options.aspectPreset}`;

        mutateActivePhoto(
          (p) => ({
            ...p,
            width: nextCanvas.width,
            height: nextCanvas.height,
            sourceCanvas: nextCanvas,
            thumbnailUrl: makeThumbnailDataUrl(nextCanvas),
          }),
          `Gemini AI Upscale ${presetTag} (${nextCanvas.width}×${nextCanvas.height})`
        );
        onNotify?.(
          `AI Neural Upscale complete → ${nextCanvas.width} × ${nextCanvas.height} px (${presetTag})`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI upscale failed.';
        setAiUpscaleError(msg);
      } finally {
        setIsAiUpscaling(false);
      }
    },
    [activePhoto, mutateActivePhoto, onNotify]
  );

  const handleAutoTone = () => {
    if (!activePhoto) return;
    const rawPreview = buildRenderedPhotoCanvas(activePhoto, 'before', 512);
    const ctx = rawPreview.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, rawPreview.width, rawPreview.height);
    const patch = computeAutoTonePatch(data.data);
    updateActiveSettings({ ...patch, activePresetId: null }, 'Auto Tone Balance');
    onNotify?.('Applied Auto Tone exposure & dynamic range recovery');
  };

  // Hit-test topmost text/shape layer for direct canvas drag
  const hitTestLayerAt = (
    asset: PhotoAssetItem,
    xNorm: number,
    yNorm: number
  ): { kind: 'text' | 'shape'; id: string; centerX: number; centerY: number } | null => {
    const aspectRatio = asset.width / Math.max(1, asset.height);
    for (let i = asset.textLayers.length - 1; i >= 0; i -= 1) {
      const t = asset.textLayers[i];
      if (hitTestTextLayerAccurate(t, xNorm, yNorm, aspectRatio)) {
        return { kind: 'text', id: t.id, centerX: t.xNorm, centerY: t.yNorm };
      }
    }
    for (let i = asset.shapeLayers.length - 1; i >= 0; i -= 1) {
      const sh = asset.shapeLayers[i];
      if (!sh.visible || sh.locked) continue;
      if (
        Math.abs(xNorm - sh.xNorm) <= Math.max(0.05, sh.widthNorm * 0.55) &&
        Math.abs(yNorm - sh.yNorm) <= Math.max(0.05, sh.heightNorm * 0.55)
      ) {
        return { kind: 'shape', id: sh.id, centerX: sh.xNorm, centerY: sh.yNorm };
      }
    }
    return null;
  };

  const sampleCanvasPixelAt = (canvas: HTMLCanvasElement, xNorm: number, yNorm: number) => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const px = Math.min(canvas.width - 1, Math.max(0, Math.floor(xNorm * canvas.width)));
    const py = Math.min(canvas.height - 1, Math.max(0, Math.floor(yNorm * canvas.height)));
    const pixel = ctx.getImageData(px, py, 1, 1).data;
    const hex = `#${[pixel[0], pixel[1], pixel[2]]
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()}`;
    return { r: pixel[0], g: pixel[1], b: pixel[2], hex };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !activePhoto) return;
    if (editingTextLayerId) {
      setEditingTextLayerId(null);
    }
    const rect = canvas.getBoundingClientRect();
    const xNorm = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const yNorm = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));

    if (splitCompare && Math.abs(xNorm - splitPosNorm) < 0.045) {
      setIsDraggingSplit(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'zoom') {
      const zoomOrder: ZoomLevelValue[] = ['fit', 100, 200, 400];
      const idx = zoomOrder.indexOf(zoomPct);
      setZoomPct(zoomOrder[(idx + 1) % zoomOrder.length]);
      return;
    }

    if (activeTool === 'eyedropper') {
      const sample = sampleCanvasPixelAt(canvas, xNorm, yNorm);
      if (sample) {
        setBrushColor(sample.hex);
        setLoupeReadout(sample);
        onNotify?.(`Sampled foreground color ${sample.hex}`);
      }
      return;
    }

    if (activeTool === 'cutout') {
      const sample = sampleCanvasPixelAt(canvas, xNorm, yNorm);
      if (sample) {
        updateActiveSettings(
          {
            bgCutoutEnabled: true,
            bgCutoutColorHex: sample.hex,
          },
          `Magic BG Cutout (${sample.hex})`
        );
        setInspectorTab('fx');
        onNotify?.(`Magic Cutout removed background color ${sample.hex} — adjust Tolerance in FX`);
      }
      return;
    }

    if (activeTool === 'text') {
      const hit = hitTestLayerAt(activePhoto, xNorm, yNorm);
      if (hit?.kind === 'text') {
        setSelectedLayerRef({ kind: 'text', id: hit.id });
        setInspectorTab('layers');
        draggingLayerRef.current = {
          kind: 'text',
          id: hit.id,
          offsetX: xNorm - hit.centerX,
          offsetY: yNorm - hit.centerY,
          moved: false,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      } else {
        handleAddTextLayer(xNorm, yNorm);
      }
      return;
    }

    if (activeTool === 'shape') {
      const hit = hitTestLayerAt(activePhoto, xNorm, yNorm);
      if (hit?.kind === 'shape') {
        setSelectedLayerRef({ kind: 'shape', id: hit.id });
        setInspectorTab('layers');
        draggingLayerRef.current = {
          kind: 'shape',
          id: hit.id,
          offsetX: xNorm - hit.centerX,
          offsetY: yNorm - hit.centerY,
          moved: false,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      } else {
        handleAddShapeLayer(activeShapeKind, xNorm, yNorm);
      }
      return;
    }

    if (activeTool === 'move') {
      const hit = hitTestLayerAt(activePhoto, xNorm, yNorm);
      if (hit) {
        setSelectedLayerRef({ kind: hit.kind, id: hit.id });
        draggingLayerRef.current = {
          kind: hit.kind,
          id: hit.id,
          offsetX: xNorm - hit.centerX,
          offsetY: yNorm - hit.centerY,
          moved: false,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      } else {
        setSelectedLayerRef(null);
      }
      return;
    }

    if (activeTool === 'heal') {
      const healPoint: SpotHealPoint = {
        id: `heal-${Date.now()}`,
        xNorm,
        yNorm,
        radiusNorm: healRadiusPct / 100,
      };
      mutateActivePhoto(
        (p) => ({ ...p, spotHeals: [...p.spotHeals, healPoint] }),
        'Spot Heal'
      );
      return;
    }

    if (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'dodge-burn') {
      const mode: BrushStrokeMode =
        activeTool === 'eraser'
          ? 'eraser'
          : activeTool === 'dodge-burn'
            ? dodgeBurnSubMode
            : 'brush';
      const stroke: BrushStrokeItem = {
        id: `stroke-${Date.now()}`,
        mode,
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

    if (draggingLayerRef.current) {
      const drag = draggingLayerRef.current;
      drag.moved = true;
      const rawX = Math.max(0.02, Math.min(0.98, xNorm - drag.offsetX));
      const rawY = Math.max(0.02, Math.min(0.98, yNorm - drag.offsetY));
      const snapped = computeMagneticSnapPosition(rawX, rawY, { enabled: !e.shiftKey });
      setActiveSnapGuides({ x: snapped.guideX, y: snapped.guideY });
      setPhotos((prev) =>
        prev.map((p) => {
          if (p.id !== activePhoto.id) return p;
          if (drag.kind === 'text') {
            return {
              ...p,
              textLayers: p.textLayers.map((t) =>
                t.id === drag.id ? { ...t, xNorm: snapped.xNorm, yNorm: snapped.yNorm } : t
              ),
            };
          }
          return {
            ...p,
            shapeLayers: p.shapeLayers.map((sh) =>
              sh.id === drag.id ? { ...sh, xNorm: snapped.xNorm, yNorm: snapped.yNorm } : sh
            ),
          };
        })
      );
      return;
    }

    if (activeStrokeRef.current) {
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

    const sample = sampleCanvasPixelAt(canvas, xNorm, yNorm);
    if (sample) setLoupeReadout(sample);
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas || !activePhoto) return;
    const rect = canvas.getBoundingClientRect();
    const xNorm = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const yNorm = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const hit = hitTestLayerAt(activePhoto, xNorm, yNorm);
    if (hit?.kind === 'text') {
      setSelectedLayerRef({ kind: 'text', id: hit.id });
      setEditingTextLayerId(hit.id);
      setActiveTool('text');
    }
  };

  const handleCanvasPointerUp = () => {
    setIsDraggingSplit(false);
    setActiveSnapGuides({ x: null, y: null });
    if (draggingLayerRef.current?.moved && activePhoto) {
      const label =
        draggingLayerRef.current.kind === 'text' ? 'Move Text Layer' : 'Move Shape Layer';
      mutateActivePhoto((p) => p, label);
    }
    draggingLayerRef.current = null;

    if (activeStrokeRef.current && activePhoto) {
      const modeLabel =
        activeStrokeRef.current.mode === 'eraser'
          ? 'Eraser Stroke'
          : activeStrokeRef.current.mode === 'dodge'
            ? 'Dodge Stroke'
            : activeStrokeRef.current.mode === 'burn'
              ? 'Burn Stroke'
              : 'Brush Stroke';
      mutateActivePhoto((p) => p, modeLabel);
    }
    activeStrokeRef.current = null;
  };

  // Multi-Format & Multi-Size Export Encoder (7 formats: PNG, JPEG, WebP, BMP, ICO, AVIF, SVG)
  const exportPhotoBlobWithOptions = async (
    asset: PhotoAssetItem,
    options: PictureExportOptions
  ): Promise<{ blob: Blob; filename: string; usedFallbackFormat?: string }> => {
    const fullRendered = buildRenderedPhotoCanvas(asset, 'after');
    const resolvedDims = resolveExportTargetDimensions(
      fullRendered.width,
      fullRendered.height,
      options.sizePreset,
      options.customWidth,
      options.customHeight,
      options.scalePct
    );

    let outW = resolvedDims.width;
    let outH = resolvedDims.height;
    if (options.format === 'image/x-icon') {
      outW = Math.min(256, outW);
      outH = Math.min(256, outH);
    }

    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = outW;
    finalCanvas.height = outH;
    const fctx = finalCanvas.getContext('2d', { willReadFrequently: true });
    if (fctx) {
      fctx.imageSmoothingEnabled = options.resampleMode !== 'pixelated';
      if (options.resampleMode !== 'pixelated') {
        fctx.imageSmoothingQuality = options.resampleMode === 'high' ? 'high' : 'medium';
      }
      if (options.format === 'image/jpeg') {
        fctx.fillStyle = '#000000';
        fctx.fillRect(0, 0, outW, outH);
      }

      if (options.fitMode === 'stretch') {
        fctx.drawImage(fullRendered, 0, 0, outW, outH);
      } else if (options.fitMode === 'contain') {
        const ratio = Math.min(
          outW / Math.max(1, fullRendered.width),
          outH / Math.max(1, fullRendered.height)
        );
        const dw = Math.round(fullRendered.width * ratio);
        const dh = Math.round(fullRendered.height * ratio);
        fctx.drawImage(
          fullRendered,
          Math.round((outW - dw) * 0.5),
          Math.round((outH - dh) * 0.5),
          dw,
          dh
        );
      } else {
        // Cover
        const ratio = Math.max(
          outW / Math.max(1, fullRendered.width),
          outH / Math.max(1, fullRendered.height)
        );
        const dw = Math.round(fullRendered.width * ratio);
        const dh = Math.round(fullRendered.height * ratio);
        fctx.drawImage(
          fullRendered,
          Math.round((outW - dw) * 0.5),
          Math.round((outH - dh) * 0.5),
          dw,
          dh
        );
      }
    }

    const fmtSpec =
      PHOTO_EXPORT_FORMATS.find((f) => f.id === options.format) ?? PHOTO_EXPORT_FORMATS[0];
    const cleanBase = (options.fileNameBase || asset.name.replace(/\.[^.]+$/, ''))
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 80);

    if (options.format === 'image/bmp') {
      const ctx2d = finalCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx2d) throw new Error('BMP canvas context unavailable');
      const imgData = ctx2d.getImageData(0, 0, outW, outH);
      const bmpBytes = encodeRgbaToBmpBytes(imgData.data, outW, outH);
      return {
        blob: new Blob([bmpBytes.buffer as ArrayBuffer], { type: 'image/bmp' }),
        filename: `${cleanBase}.bmp`,
      };
    }

    if (options.format === 'image/x-icon') {
      const pngBlob = await new Promise<Blob>((resolve, reject) => {
        finalCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('PNG-for-ICO encode failed'))),
          'image/png'
        );
      });
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
      const icoBytes = encodePngBytesToIcoBytes(pngBytes, outW, outH);
      return {
        blob: new Blob([icoBytes.buffer as ArrayBuffer], { type: 'image/x-icon' }),
        filename: `${cleanBase}.ico`,
      };
    }

    if (options.format === 'image/svg+xml') {
      const pngDataUrl = finalCanvas.toDataURL('image/png');
      const svgMarkup = wrapPngDataUrlInSvg(pngDataUrl, outW, outH);
      return {
        blob: new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' }),
        filename: `${cleanBase}.svg`,
      };
    }

    const encodeViaCanvas = (mime: string, q: number) =>
      new Promise<Blob | null>((resolve) => {
        finalCanvas.toBlob((b) => resolve(b), mime, q);
      });

    let blob = await encodeViaCanvas(options.format, options.qualityPct / 100);
    let usedFallbackFormat: string | undefined;
    let ext = fmtSpec.extension;

    // Graceful fallback if browser lacks AVIF encoding
    if (options.format === 'image/avif' && (!blob || blob.type !== 'image/avif')) {
      blob = await encodeViaCanvas('image/webp', options.qualityPct / 100);
      ext = 'webp';
      usedFallbackFormat = 'WebP (browser AVIF encoder unavailable)';
    }

    if (!blob) throw new Error('Canvas export encoding failed');
    return {
      blob,
      filename: `${cleanBase}.${ext}`,
      usedFallbackFormat,
    };
  };

  const openExportAsModal = () => {
    if (!activePhoto) return;
    if (onSendToExportStudio) {
      const fullCanvas = buildRenderedPhotoCanvas(activePhoto, 'after', 3840);
      onSendToExportStudio({
        imageDataUrl: fullCanvas.toDataURL('image/png'),
        filename: activePhoto.name || 'TRGVC_Photo_Master.png',
        width: fullCanvas.width,
        height: fullCanvas.height,
      });
      return;
    }
    const previewCanvas = buildRenderedPhotoCanvas(activePhoto, 'after', 720);
    setExportModalPreviewUrl(previewCanvas.toDataURL('image/png'));
    setExportModalOpen(true);
  };

  const handleExportSingleFromModal = async (options: PictureExportOptions) => {
    if (!activePhoto) return;
    setIsExportingSingle(true);
    setLastExportFormat(options.format);
    setLastExportQuality(options.qualityPct);
    setLastExportSize(options.sizePreset);
    try {
      const { blob, filename, usedFallbackFormat } = await exportPhotoBlobWithOptions(
        activePhoto,
        options
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
      setExportModalOpen(false);
      onNotify?.(
        usedFallbackFormat
          ? `Exported ${filename} via ${usedFallbackFormat}`
          : `Exported ${filename}`
      );
    } catch {
      onNotify?.('Failed to export photo');
    } finally {
      setIsExportingSingle(false);
    }
  };

  const handleExportBatchZipFromModal = async (options: PictureExportOptions) => {
    if (photos.length === 0) return;
    setIsExportingBatch(true);
    setLastExportFormat(options.format);
    setLastExportQuality(options.qualityPct);
    setLastExportSize(options.sizePreset);
    try {
      const entries: Array<{ name: string; data: Uint8Array }> = [];
      for (let i = 0; i < photos.length; i += 1) {
        const item = photos[i];
        const { blob, filename } = await exportPhotoBlobWithOptions(item, {
          ...options,
          fileNameBase: item.name.replace(/\.[^.]+$/, ''),
        });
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
      a.download = 'TRGVC_Picture_Studio_Batch.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportModalOpen(false);
      onNotify?.(`Exported ${entries.length} photos in TRGVC_Picture_Studio_Batch.zip`);
    } catch {
      onNotify?.('Batch ZIP export failed');
    } finally {
      setIsExportingBatch(false);
    }
  };

  const handleSendToAudioStage = async () => {
    if (!activePhoto || !onApplyToAudioStage) return;
    try {
      const { blob, filename } = await exportPhotoBlobWithOptions(activePhoto, {
        format: 'image/png',
        qualityPct: 95,
        sizePreset: 'original',
        customWidth: activePhoto.width,
        customHeight: activePhoto.height,
        scalePct: 100,
        fitMode: 'cover',
        resampleMode: 'high',
        fileNameBase: activePhoto.name.replace(/\.[^.]+$/, ''),
      });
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
  const activePresetObj = resolveLutPresetById(settings.activePresetId);
  const canUndo = (activePhoto?.history.index ?? 0) > 0;
  const canRedo =
    activePhoto != null && activePhoto.history.index < activePhoto.history.entries.length - 1;

  const PHOTOSHOP_TOOLS: Array<{
    id: PhotoshopToolId;
    label: string;
    shortcut: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'move', label: 'Move & Select Layer', shortcut: 'V', icon: MousePointer2 },
    { id: 'crop', label: 'Crop & Straighten', shortcut: 'C', icon: Crop },
    { id: 'text', label: 'Type / Add Text', shortcut: 'T', icon: Type },
    { id: 'shape', label: 'Vector Shape', shortcut: 'U', icon: Shapes },
    { id: 'brush', label: 'Paint Brush', shortcut: 'B', icon: Paintbrush },
    { id: 'eraser', label: 'Alpha Eraser', shortcut: 'E', icon: Eraser },
    { id: 'heal', label: 'Spot Healing Brush', shortcut: 'J', icon: Sparkles },
    { id: 'dodge-burn', label: 'Dodge / Burn', shortcut: 'O', icon: SunMedium },
    { id: 'eyedropper', label: 'Eyedropper Color Picker', shortcut: 'I', icon: Pipette },
    { id: 'cutout', label: 'Magic BG Cutout', shortcut: 'W', icon: Wand2 },
    { id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: ZoomIn },
  ];

  const canvasCursorClass =
    activeTool === 'move'
      ? 'cursor-default'
      : activeTool === 'zoom'
        ? 'cursor-zoom-in'
        : activeTool === 'text'
          ? 'cursor-text'
          : 'cursor-crosshair';

  return (
    <section
      aria-label="Picture and Photo Studio Workspace"
      data-testid="picture-editor-workspace"
      className="flex-1 flex min-w-0 min-h-0 overflow-hidden bg-[var(--studio-frame)]"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp,image/svg+xml"
        className="sr-only"
        aria-label="Import photos into Picture Studio"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportFiles(e.target.files);
          }
          e.currentTarget.value = '';
        }}
      />

      {/* FAR-LEFT VERTICAL PHOTOSHOP CC TOOL PALETTE */}
      <nav
        aria-label="Photo Tool Palette"
        data-testid="picture-tool-palette"
        className="w-11 shrink-0 bg-[var(--studio-panel-header)] border-r border-[var(--studio-border)] flex flex-col items-center py-2 gap-1 select-none overflow-y-auto studio-scroll"
      >
        {PHOTOSHOP_TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              data-testid={`ps-tool-${tool.id}`}
              aria-label={`${tool.label} (${tool.shortcut})`}
              aria-pressed={active}
              title={`${tool.label} (${tool.shortcut})`}
              onClick={() => setActiveTool(tool.id)}
              className={`relative w-8 h-8 rounded-[3px] flex items-center justify-center transition-colors ${
                active
                  ? 'bg-[var(--studio-accent)] text-white shadow-sm'
                  : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="absolute bottom-0.5 right-0.5 text-[7px] font-mono opacity-65">
                {tool.shortcut}
              </span>
            </button>
          );
        })}

        {/* Foreground Color Swatch */}
        <div className="mt-auto pt-2 border-t border-[var(--studio-border)] flex flex-col items-center gap-1">
          <label
            title="Active Foreground Color"
            className="w-7 h-7 rounded-[3px] border border-white/30 overflow-hidden cursor-pointer block shadow"
            style={{ backgroundColor: brushColor }}
          >
            <input
              type="color"
              aria-label="Active foreground color swatch"
              value={brushColor}
              onChange={(e) => setBrushColor(e.target.value)}
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </label>
          <span className="text-[8px] font-mono text-[var(--studio-ink-muted)]">FG</span>
        </div>
      </nav>

      {/* LEFT PANEL: Collapsible Photo Bin Filmstrip */}
      {showFilmstrip && (
        <>
          <aside
            aria-label="Photo Filmstrip Library"
            data-testid="picture-filmstrip-panel"
            style={{ '--photo-bin-px': `${leftBinPx}px` } as React.CSSProperties}
            className="w-[var(--photo-bin-px)] shrink-0 bg-[var(--studio-panel)] flex flex-col min-h-0 select-none"
          >
          <div className="h-9 px-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-1.5 shrink-0">
            <span className="text-[11px] font-semibold text-[var(--studio-ink)] inline-flex items-center gap-1.5 truncate">
              <Aperture className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" />
              <span>Bin ({photos.length})</span>
            </span>
            <button
              type="button"
              data-testid="picture-import-btn"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-medium rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap"
            >
              <Upload className="w-3 h-3" aria-hidden="true" />
              <span>Import</span>
            </button>
          </div>

          <div className="p-1.5 border-b border-[var(--studio-border)] grid grid-cols-3 gap-1 bg-[var(--studio-bg)]/50">
            <button
              type="button"
              onClick={() => {
                if (!activePhoto) return;
                setCopiedSettings({ ...activePhoto.settings });
                onNotify?.('Copied Develop grade settings');
              }}
              className="px-1 py-1 text-[10px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] inline-flex items-center justify-center gap-1"
            >
              <Copy className="w-2.5 h-2.5" />
              <span>Copy</span>
            </button>
            <button
              type="button"
              disabled={!copiedSettings || !activePhoto}
              onClick={() => {
                if (!copiedSettings) return;
                updateActiveSettings({ ...copiedSettings }, 'Paste Grade');
                onNotify?.('Pasted Develop grade settings');
              }}
              className="px-1 py-1 text-[10px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] disabled:opacity-35 border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] inline-flex items-center justify-center gap-1"
            >
              <Layers className="w-2.5 h-2.5" />
              <span>Paste</span>
            </button>
            <button
              type="button"
              disabled={!activePhoto || photos.length < 2}
              onClick={() => {
                if (!activePhoto) return;
                const gradeCopy = { ...activePhoto.settings };
                setPhotos((prev) => prev.map((p) => ({ ...p, settings: { ...gradeCopy } })));
                onNotify?.(`Synced grade across all ${photos.length} photos`);
              }}
              className="px-1 py-1 text-[10px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] disabled:opacity-35 border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] inline-flex items-center justify-center gap-1"
            >
              <Sparkles className="w-2.5 h-2.5 text-[var(--studio-accent-strong)]" />
              <span>Sync</span>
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
            className="flex-1 overflow-y-auto studio-scroll p-1.5 space-y-1.5"
          >
            {photos.length === 0 ? (
              <div
                data-testid="picture-bin-empty"
                className="h-full min-h-[140px] flex flex-col items-center justify-center text-center px-2.5 py-5 rounded-[4px] border border-dashed border-[var(--studio-border-strong)] bg-[var(--studio-bg)]/45 space-y-2"
              >
                <Upload className="w-4 h-4 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                <p className="text-[10.5px] font-medium text-[var(--studio-ink-secondary)]">
                  No photos in bin
                </p>
                <p className="text-[9.5px] text-[var(--studio-ink-muted)] leading-snug">
                  Drop PNG, JPG, or WebP files here.
                </p>
              </div>
            ) : (
              photos.map((item, idx) => {
              const selected = item.id === activePhoto?.id;
              const modified =
                !isDefaultPhotoDevelopSettings(item.settings) ||
                item.spotHeals.length > 0 ||
                item.brushStrokes.length > 0 ||
                item.textLayers.length > 0 ||
                item.shapeLayers.length > 0;
              return (
                <div
                  key={item.id}
                  className={`rounded-[4px] border transition-colors overflow-hidden ${
                    selected
                      ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)]'
                      : 'bg-[var(--studio-bg)]/60 border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`picture-item-${idx}`}
                    onClick={() => {
                      setSelectedPhotoId(item.id);
                      setSelectedLayerRef(null);
                    }}
                    className="w-full text-left p-1.5 flex items-center gap-2"
                  >
                    <img
                      src={item.thumbnailUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-8 rounded-[2px] object-cover bg-black shrink-0 border border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] font-medium text-[var(--studio-ink)] truncate">
                        {item.name}
                      </div>
                      <div className="text-[9.5px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                        {item.width}×{item.height}
                        {modified ? ' · Edited' : ''}
                      </div>
                    </div>
                  </button>
                  {selected && photos.length > 1 && (
                    <div className="px-1.5 pb-1.5 flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const dupId = `dup-${Date.now()}`;
                          const clone: PhotoAssetItem = {
                            ...item,
                            id: dupId,
                            name: `Copy_${item.name}`,
                            settings: {
                              ...item.settings,
                              textOverlay: { ...item.settings.textOverlay },
                            },
                            proTools: clonePhotoProTools(item.proTools ?? createDefaultPhotoProTools()),
                            spotHeals: [...item.spotHeals],
                            brushStrokes: [...item.brushStrokes],
                            textLayers: item.textLayers.map((t) => ({ ...t })),
                            shapeLayers: item.shapeLayers.map((s) => ({ ...s })),
                            history: createPhotoHistory(cloneSnapshotFromItem(item), 'Duplicated'),
                          };
                          setPhotos((prev) => [clone, ...prev]);
                          setSelectedPhotoId(dupId);
                        }}
                        className="px-1.5 py-0.5 text-[9.5px] rounded-[2px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink-secondary)]"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => {
                          setPhotos((prev) => {
                            const next = prev.filter((p) => p.id !== item.id);
                            if (next.length > 0) setSelectedPhotoId(next[0].id);
                            return next;
                          });
                        }}
                        className="p-1 rounded-[2px] text-[var(--studio-ink-muted)] hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
              })
            )}
          </div>
        </aside>
        <PanelResizeHandle
          orientation="vertical"
          ariaLabel="Resize photo bin filmstrip width"
          testId="photo-resize-bin"
          valueNow={leftBinPx}
          valueMin={140}
          valueMax={380}
          onDragStart={() => {
            binDragStartRef.current = leftBinPx;
          }}
          onDragDelta={(deltaPx) => {
            setLeftBinPx(applyPaneDelta(binDragStartRef.current, deltaPx, 1, 140, 380));
          }}
          onReset={() => setLeftBinPx(DEFAULT_STUDIO_PANEL_LAYOUT.photoLeftBinPx)}
          onKeyboardStep={(stepPx) =>
            setLeftBinPx((prev) => applyPaneDelta(prev, stepPx, 1, 140, 380))
          }
        />
        </>
      )}

      {/* CENTER STAGE: Photoshop Contextual Options Bar + Interactive Canvas + Footer Bar */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#121317]">
        {/* Top Photoshop Options Bar */}
        <div className="min-h-10 px-2.5 py-1.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          {/* Left: Filmstrip + Undo/Redo + Quick Photoshop Actions */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setShowFilmstrip((v) => !v)}
              aria-label="Toggle Photo Bin Filmstrip"
              title="Toggle Photo Bin"
              className={`p-1.5 rounded-[3px] border transition-colors ${
                showFilmstrip
                  ? 'bg-[var(--studio-elevated)] border-[var(--studio-border-strong)] text-[var(--studio-ink)]'
                  : 'border-transparent text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)] overflow-hidden">
              <button
                type="button"
                data-testid="picture-undo-btn"
                disabled={!canUndo}
                onClick={handleUndo}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                className="px-2 py-1 text-[11px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-30 inline-flex items-center gap-1 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="picture-redo-btn"
                disabled={!canRedo}
                onClick={handleRedo}
                title="Redo (Ctrl+Shift+Z)"
                aria-label="Redo"
                className="px-2 py-1 text-[11px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-30 border-l border-[var(--studio-border)] inline-flex items-center gap-1 transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              data-testid="picture-toolbar-add-text-btn"
              onClick={() => handleAddTextLayer(0.5, 0.5)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink)] whitespace-nowrap transition-colors"
            >
              <Type className="w-3 h-3 text-[var(--studio-accent-strong)]" />
              <span>Add Text</span>
            </button>

            <button
              type="button"
              data-testid="picture-toolbar-resize-ai-btn"
              onClick={() => setInspectorTab('resize')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[3px] border whitespace-nowrap transition-colors ${
                inspectorTab === 'resize'
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                  : 'bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border-[var(--studio-border)] text-[var(--studio-ink)]'
              }`}
            >
              <Scaling className="w-3 h-3 text-[var(--studio-accent-strong)]" />
              <span>Resize &amp; AI Upscale</span>
            </button>

            <button
              type="button"
              data-testid="picture-toggle-quick-filters-btn"
              aria-pressed={showQuickFilters}
              onClick={() => setShowQuickFilters((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[3px] border whitespace-nowrap transition-colors ${
                showQuickFilters
                  ? 'bg-[#2F8BFF]/20 border-[#2F8BFF] text-[var(--studio-ink)]'
                  : 'bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
              }`}
            >
              <Sparkles className="w-3 h-3 text-[#2F8BFF]" aria-hidden="true" />
              <span>Quick Filters</span>
            </button>

            <div className="inline-flex items-center rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)] overflow-hidden">
              <button
                type="button"
                data-testid="picture-copy-edits-btn"
                disabled={!activePhoto}
                onClick={handleCopyEdits}
                title="Copy all color, HSL, curve, and FX settings from current photo"
                className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] disabled:opacity-35 whitespace-nowrap transition-colors"
              >
                <Copy className="w-3 h-3" aria-hidden="true" />
                <span>Copy Edits</span>
              </button>
              <button
                type="button"
                data-testid="picture-paste-edits-btn"
                disabled={!activePhoto || !copiedSettings}
                onClick={handlePasteEdits}
                title="Paste copied settings onto current photo"
                className="px-2 py-1 text-[10.5px] font-medium border-l border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] disabled:opacity-35 whitespace-nowrap transition-colors"
              >
                Paste
              </button>
            </div>

            {/* Contextual Tool Options */}
            {(activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'dodge-burn') && (
              <div className="flex items-center gap-2 pl-2 border-l border-[var(--studio-border)] text-[10.5px]">
                {activeTool === 'dodge-burn' && (
                  <div className="flex rounded-[3px] overflow-hidden border border-[var(--studio-border)]">
                    <button
                      type="button"
                      onClick={() => setDodgeBurnSubMode('dodge')}
                      className={`px-2 py-0.5 text-[10px] ${
                        dodgeBurnSubMode === 'dodge'
                          ? 'bg-[var(--studio-accent)] text-white'
                          : 'bg-[var(--studio-bg)] text-[var(--studio-ink-secondary)]'
                      }`}
                    >
                      Dodge
                    </button>
                    <button
                      type="button"
                      onClick={() => setDodgeBurnSubMode('burn')}
                      className={`px-2 py-0.5 text-[10px] ${
                        dodgeBurnSubMode === 'burn'
                          ? 'bg-[var(--studio-accent)] text-white'
                          : 'bg-[var(--studio-bg)] text-[var(--studio-ink-secondary)]'
                      }`}
                    >
                      Burn
                    </button>
                  </div>
                )}
                <label className="inline-flex items-center gap-1 text-[var(--studio-ink-secondary)]">
                  <span>Size</span>
                  <input
                    type="range"
                    min={0.5}
                    max={10}
                    step={0.2}
                    value={brushSizePct}
                    onChange={(e) => setBrushSizePct(Number(e.target.value))}
                    className="w-16"
                  />
                </label>
                <label className="inline-flex items-center gap-1 text-[var(--studio-ink-secondary)]">
                  <span>Opacity</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={brushOpacity}
                    onChange={(e) => setBrushOpacity(Number(e.target.value))}
                    className="w-14"
                  />
                </label>
              </div>
            )}

            {activeTool === 'heal' && (
              <div className="flex items-center gap-1.5 pl-2 border-l border-[var(--studio-border)] text-[10.5px] text-[var(--studio-ink-secondary)]">
                <span>Heal Radius</span>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.2}
                  value={healRadiusPct}
                  onChange={(e) => setHealRadiusPct(Number(e.target.value))}
                  className="w-16"
                />
              </div>
            )}

            {activeTool === 'shape' && (
              <div className="flex items-center gap-1 pl-2 border-l border-[var(--studio-border)]">
                {(['rect', 'ellipse', 'line', 'arrow'] as PhotoShapeKind[]).map((sk) => (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => setActiveShapeKind(sk)}
                    className={`px-1.5 py-0.5 text-[10px] rounded-[2px] border capitalize ${
                      activeShapeKind === sk
                        ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                        : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                    }`}
                  >
                    {sk}
                  </button>
                ))}
              </div>
            )}

            {activeTool === 'crop' && (
              <div className="flex items-center gap-1 pl-2 border-l border-[var(--studio-border)]">
                {(['free', '1:1', '16:9', '9:16', '4:5', '4:3'] as PhotoCropAspectId[]).map(
                  (asp) => (
                    <button
                      key={asp}
                      type="button"
                      onClick={() => updateActiveSettings({ cropAspect: asp }, `Crop ${asp}`)}
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] border ${
                        settings.cropAspect === asp
                          ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                          : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                      }`}
                    >
                      {asp.toUpperCase()}
                    </button>
                  )
                )}
              </div>
            )}
          </div>

          {/* Right: Transform, Grid, Compare, Zoom */}
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              title="Rotate 90° CCW"
              aria-label="Rotate 90 degrees counter-clockwise"
              onClick={() =>
                updateActiveSettings(
                  (cur) => ({
                    ...cur,
                    rotateQuarterTurns: ((cur.rotateQuarterTurns + 3) % 4) as 0 | 1 | 2 | 3,
                  }),
                  'Rotate CCW'
                )
              }
              className="p-1.5 rounded-[3px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Rotate 90° CW"
              aria-label="Rotate 90 degrees clockwise"
              onClick={() =>
                updateActiveSettings(
                  (cur) => ({
                    ...cur,
                    rotateQuarterTurns: ((cur.rotateQuarterTurns + 1) % 4) as 0 | 1 | 2 | 3,
                  }),
                  'Rotate CW'
                )
              }
              className="p-1.5 rounded-[3px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Flip Horizontal"
              aria-label="Flip Horizontal"
              onClick={() => updateActiveSettings((cur) => ({ ...cur, flipX: !cur.flipX }), 'Flip Horizontal')}
              className={`p-1.5 rounded-[3px] ${
                settings.flipX
                  ? 'bg-[var(--studio-accent)]/25 text-[var(--studio-accent-strong)]'
                  : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Flip Vertical"
              aria-label="Flip Vertical"
              onClick={() => updateActiveSettings((cur) => ({ ...cur, flipY: !cur.flipY }), 'Flip Vertical')}
              className={`p-1.5 rounded-[3px] ${
                settings.flipY
                  ? 'bg-[var(--studio-accent)]/25 text-[var(--studio-accent-strong)]'
                  : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-testid="picture-composition-guide-btn"
              data-guide={compositionGuide}
              title={`Composition Guide: ${PHOTO_COMPOSITION_GUIDES.find((g) => g.id === compositionGuide)?.label ?? 'Off'} (click to cycle)`}
              aria-label="Cycle composition guide overlay"
              onClick={() => {
                const next = nextCompositionGuide(compositionGuide);
                setCompositionGuide(next);
                onNotify?.(
                  `Composition Guide: ${PHOTO_COMPOSITION_GUIDES.find((g) => g.id === next)?.label ?? 'Off'}`
                );
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-[3px] border whitespace-nowrap ${
                compositionGuide !== 'none'
                  ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Grid3X3 className="w-3 h-3" aria-hidden="true" />
              <span>
                {compositionGuide === 'none'
                  ? 'Guide'
                  : compositionGuide === 'thirds'
                    ? '3×3'
                    : compositionGuide === 'golden'
                      ? 'Golden'
                      : 'Center'}
              </span>
            </button>

            <button
              type="button"
              data-testid="picture-preview-perf-btn"
              aria-pressed={previewPerfMode === 'fast'}
              onClick={() => {
                const next = previewPerfMode === 'quality' ? 'fast' : 'quality';
                setPreviewPerfMode(next);
                onNotify?.(
                  next === 'fast'
                    ? 'Fast Preview Proxy enabled (accelerated spatial filter rendering)'
                    : 'Full HQ Preview enabled (1600px crisp darkroom render)'
                );
              }}
              title="Toggle Fast Proxy Preview vs Full HQ Preview"
              className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-[3px] border whitespace-nowrap ${
                previewPerfMode === 'fast'
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Zap className="w-3 h-3" aria-hidden="true" />
              <span>{previewPerfMode === 'fast' ? 'Fast' : 'HQ'}</span>
            </button>

            <button
              type="button"
              data-testid="picture-split-compare-btn"
              onClick={() => setSplitCompare((v) => !v)}
              title="Before / After Split Wipe"
              className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-[3px] border whitespace-nowrap ${
                splitCompare
                  ? 'bg-[var(--studio-accent)] text-white border-[var(--studio-accent)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Columns2 className="w-3 h-3" />
              <span>Split</span>
            </button>

            <button
              type="button"
              onPointerDown={() => setHoldOriginal(true)}
              onPointerUp={() => setHoldOriginal(false)}
              onPointerLeave={() => setHoldOriginal(false)}
              title="Hold to view original unedited image"
              className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] whitespace-nowrap"
            >
              <Eye className="w-3 h-3" />
              <span>Orig</span>
            </button>

            <select
              aria-label="Canvas preview zoom"
              value={String(zoomPct)}
              onChange={(e) => {
                const v = e.target.value;
                setZoomPct(v === 'fit' ? 'fit' : (Number(v) as ZoomLevelValue));
              }}
              className="px-1.5 py-1 text-[10.5px] font-mono rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
            >
              <option value="fit">Fit</option>
              <option value="25">25%</option>
              <option value="50">50%</option>
              <option value="100">100%</option>
              <option value="200">200%</option>
              <option value="400">400%</option>
            </select>
          </div>
        </div>

        {/* Contextual Text Overlay Formatting & Positioning Bar */}
        {(activeTool === 'text' || selectedLayerRef?.kind === 'text') && (
          <PictureTextOptionsBar
            activeTextLayer={activeSelectedTextLayer}
            onAddNewText={() => handleAddTextLayer(0.5, 0.5)}
            onUpdateTextLayer={handleUpdateTextLayer}
            onApplyStylePreset={handleApplyTextStylePreset}
            onStartInlineEdit={(id) => {
              setSelectedLayerRef({ kind: 'text', id });
              setEditingTextLayerId(id);
            }}
            onDeleteTextLayer={(id) => handleDeleteLayer('text', id)}
          />
        )}

        {/* Canvas Viewport (with Photoshop Transparency Checkerboard & Quick Filter Drop Surface) */}
        <div
          data-testid="picture-canvas-drop-surface"
          onDragEnter={handleCanvasFilterDragEnter}
          onDragOver={handleCanvasFilterDragOver}
          onDragLeave={handleCanvasFilterDragLeave}
          onDrop={(e) => {
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              e.preventDefault();
              canvasFilterDragDepthRef.current = 0;
              setIsCanvasFilterDragOver(false);
              setDraggingQuickFilter(null);
              void handleImportFiles(e.dataTransfer.files);
              return;
            }
            handleCanvasFilterDrop(e);
          }}
          className={`flex-1 min-h-0 overflow-auto studio-scroll flex items-center justify-center p-4 relative bg-[#0c0d11] transition-colors ${
            isCanvasFilterDragOver ? 'bg-[#0c1422]' : ''
          }`}
        >
          {activePhoto ? (
            <div
              className={`relative inline-flex items-center justify-center shadow-2xl border transition-all ${
                isCanvasFilterDragOver
                  ? 'border-[#2F8BFF] ring-2 ring-[#2F8BFF]/55'
                  : 'border-white/10'
              }`}
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #1d2028 25%, transparent 25%), linear-gradient(-45deg, #1d2028 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1d2028 75%), linear-gradient(-45deg, transparent 75%, #1d2028 75%)',
                backgroundSize: '18px 18px',
                backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
                backgroundColor: '#14161c',
              }}
            >
              <canvas
                ref={displayCanvasRef}
                data-testid="picture-editor-canvas"
                data-active-preset={settings.activePresetId ?? ''}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                onDoubleClick={handleCanvasDoubleClick}
                style={
                  zoomPct === 'fit'
                    ? {
                        maxWidth: '100%',
                        maxHeight: showQuickFilters ? 'calc(100vh - 376px)' : 'calc(100vh - 256px)',
                        width: 'auto',
                        height: 'auto',
                        filter:
                          isCanvasFilterDragOver && draggingQuickFilter
                            ? draggingQuickFilter.cssPreviewFilter
                            : undefined,
                      }
                    : {
                        width: `${Math.round((activePhoto.width * zoomPct) / 100)}px`,
                        height: 'auto',
                        filter:
                          isCanvasFilterDragOver && draggingQuickFilter
                            ? draggingQuickFilter.cssPreviewFilter
                            : undefined,
                      }
                }
                className={`block select-none touch-none ${canvasCursorClass}`}
              />

              {/* Quick Filter Drag-and-Drop Hover Cue Overlay */}
              {isCanvasFilterDragOver && (
                <div
                  data-testid="picture-canvas-filter-dropzone"
                  className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center bg-[#061224]/30 border-2 border-dashed border-[#2F8BFF]"
                >
                  <div className="px-3.5 py-2 rounded-[4px] bg-[#0a0f18]/92 border border-[#2F8BFF]/80 text-[#f5f7fb] shadow-xl flex items-center gap-2 text-xs font-semibold">
                    <Sparkles className="w-3.5 h-3.5 text-[#2F8BFF]" aria-hidden="true" />
                    <span>
                      Drop to apply {draggingQuickFilter ? draggingQuickFilter.name : 'Quick Filter'}
                    </span>
                  </div>
                </div>
              )}

              {/* Direct On-Canvas WYSIWYG Inline Text Editor */}
              {editingTextLayer && (() => {
                const canvasRect = displayCanvasRef.current?.getBoundingClientRect();
                const displayH = canvasRect?.height || 520;
                const scaledFontPx = Math.max(
                  14,
                  Math.min(120, Math.round(editingTextLayer.fontSizePx * (displayH / 1080)))
                );
                const translateX =
                  editingTextLayer.align === 'left'
                    ? '0%'
                    : editingTextLayer.align === 'right'
                      ? '-100%'
                      : '-50%';
                const lineCount = Math.max(1, editingTextLayer.text.split('\n').length);

                return (
                  <div
                    style={{
                      left: `${editingTextLayer.xNorm * 100}%`,
                      top: `${editingTextLayer.yNorm * 100}%`,
                      transform: `translate(${translateX}, -50%) rotate(${editingTextLayer.rotationDeg}deg)`,
                    }}
                    className="absolute z-20 flex flex-col items-center gap-1"
                  >
                    <textarea
                      ref={inlineTextInputRef}
                      data-testid="canvas-inline-text-editor"
                      aria-label="Edit text overlay directly on canvas"
                      rows={lineCount}
                      value={editingTextLayer.text}
                      onChange={(e) =>
                        handleUpdateTextLayer(editingTextLayer.id, { text: e.target.value }, false)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
                          e.preventDefault();
                          handleCommitInlineText();
                        }
                      }}
                      onBlur={(e) => {
                        // Keep open if clicking the Done button directly below
                        const next = e.relatedTarget as HTMLElement | null;
                        if (next?.dataset?.inlineTextKeep === 'true') return;
                        handleCommitInlineText();
                      }}
                      style={{
                        fontFamily: editingTextLayer.fontFamily,
                        fontSize: `${scaledFontPx}px`,
                        fontWeight: editingTextLayer.fontWeight,
                        fontStyle: editingTextLayer.italic ? 'italic' : 'normal',
                        color: editingTextLayer.color,
                        textAlign: editingTextLayer.align,
                        letterSpacing: `${editingTextLayer.letterSpacing * (displayH / 1080)}px`,
                        lineHeight: 1.18,
                      }}
                      className="min-w-[160px] max-w-[78vw] px-3 py-1 rounded-[4px] border border-dashed border-[#38bdf8] bg-black/55 backdrop-blur-xs outline-none resize-none shadow-lg"
                    />
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-[#090d16]/90 border border-[#38bdf8]/45 text-[10px] text-[#cbd5e1] shadow-md">
                      <span>Shift+Enter for new line · Esc to finish</span>
                      <button
                        type="button"
                        data-inline-text-keep="true"
                        data-testid="canvas-inline-text-done-btn"
                        onClick={handleCommitInlineText}
                        className="px-1.5 py-0.5 rounded-[2px] bg-[#00d8ff] text-[#07141d] font-semibold hover:brightness-110"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : (
            <div
              data-testid="picture-canvas-empty-state"
              className="flex flex-col items-center justify-center text-center px-8 py-8 max-w-sm rounded-lg border border-dashed border-[var(--studio-border-strong)] bg-[#11131a]/80 space-y-3"
            >
              <div className="w-11 h-11 rounded-md bg-[var(--studio-accent)]/12 border border-[var(--studio-accent)]/35 flex items-center justify-center">
                <Aperture className="w-5 h-5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-[13px] font-semibold text-[var(--studio-ink)]">
                  No photo open
                </p>
                <p className="text-[11px] text-[var(--studio-ink-muted)] leading-relaxed">
                  Drop PNG, JPG, WebP, or AVIF images here or import from your computer to start editing.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="picture-empty-import-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-xs font-semibold transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Import Photos</span>
                </button>
                <button
                  type="button"
                  data-testid="picture-load-demo-btn"
                  onClick={() => {
                    const c = document.createElement('canvas');
                    c.width = 1600;
                    c.height = 1066;
                    const ctx = c.getContext('2d');
                    if (!ctx) return;
                    // Rich golden-hour coastal horizon studio test photograph
                    const sky = ctx.createLinearGradient(0, 0, 0, 680);
                    sky.addColorStop(0, '#0f1b3d');
                    sky.addColorStop(0.45, '#3b4c80');
                    sky.addColorStop(0.78, '#d97757');
                    sky.addColorStop(1, '#fbbf67');
                    ctx.fillStyle = sky;
                    ctx.fillRect(0, 0, 1600, 1066);

                    // Glowing sun disc
                    const sun = ctx.createRadialGradient(1080, 560, 18, 1080, 560, 290);
                    sun.addColorStop(0, 'rgba(255,248,225,0.98)');
                    sun.addColorStop(0.32, 'rgba(253,186,116,0.55)');
                    sun.addColorStop(1, 'rgba(251,146,60,0)');
                    ctx.fillStyle = sun;
                    ctx.fillRect(760, 240, 640, 640);

                    // Distant mountain ridge silhouette
                    ctx.fillStyle = '#252846';
                    ctx.beginPath();
                    ctx.moveTo(0, 670);
                    ctx.lineTo(240, 530);
                    ctx.lineTo(520, 615);
                    ctx.lineTo(840, 490);
                    ctx.lineTo(1210, 600);
                    ctx.lineTo(1600, 520);
                    ctx.lineTo(1600, 720);
                    ctx.lineTo(0, 720);
                    ctx.closePath();
                    ctx.fill();

                    // Reflective ocean water plane
                    const sea = ctx.createLinearGradient(0, 660, 0, 1066);
                    sea.addColorStop(0, '#1e2742');
                    sea.addColorStop(0.5, '#152038');
                    sea.addColorStop(1, '#0b101e');
                    ctx.fillStyle = sea;
                    ctx.fillRect(0, 665, 1600, 401);

                    // Warm sun shimmer on water
                    for (let i = 0; i < 28; i++) {
                      const y = 680 + i * 13;
                      const w = Math.max(36, 260 - i * 6);
                      ctx.fillStyle = `rgba(254, 215, 140, ${(0.42 - i * 0.012).toFixed(3)})`;
                      ctx.fillRect(1080 - w / 2, y, w, 4);
                    }

                    // Foreground minimalist architectural pier
                    ctx.fillStyle = '#0c0f18';
                    ctx.fillRect(0, 860, 620, 206);
                    ctx.fillStyle = '#38bdf8';
                    ctx.fillRect(140, 860, 380, 4);

                    c.toBlob((blob) => {
                      if (!blob) return;
                      const file = new File([blob], 'TRGVC-Sample-Golden-Horizon.png', {
                        type: 'image/png',
                      });
                      void handleImportFiles([file]);
                    }, 'image/png');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] text-xs font-medium transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  <span>Load Sample Photo</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Quick Filter Drag-and-Drop Preset Dock (Independently Resizable Height) */}
        {showQuickFilters && activePhoto && (
          <>
            <PanelResizeHandle
              orientation="horizontal"
              ariaLabel="Resize Quick Filters preset dock height"
              testId="photo-resize-quickfilters"
              valueNow={quickFiltersPx}
              valueMin={88}
              valueMax={260}
              onDragStart={() => {
                quickFiltersDragStartRef.current = quickFiltersPx;
              }}
              onDragDelta={(deltaPx) => {
                setQuickFiltersPx(
                  applyPaneDelta(quickFiltersDragStartRef.current, deltaPx, -1, 88, 260)
                );
              }}
              onReset={() => setQuickFiltersPx(DEFAULT_STUDIO_PANEL_LAYOUT.photoQuickFiltersPx)}
              onKeyboardStep={(stepPx) =>
                setQuickFiltersPx((prev) => applyPaneDelta(prev, stepPx, -1, 88, 260))
              }
            />
            <PictureQuickFilterPanel
              heightPx={quickFiltersPx}
              thumbnailUrl={activePhoto.thumbnailUrl}
              activePresetId={settings.activePresetId}
              presetStrength={settings.presetStrength}
              hasActiveFilter={!isDefaultPhotoDevelopSettings(settings)}
              onApplyFilter={handleApplyQuickFilter}
              onChangeStrength={(strength) => {
                if (!activePresetObj) return;
                updateActiveSettings((cur) =>
                  applyPhotoPresetWithStrength(cur, activePresetObj, strength)
                );
              }}
              onResetFilter={handleResetQuickFilter}
              onDragFilterStart={(preset) => setDraggingQuickFilter(preset)}
              onDragFilterEnd={() => {
                canvasFilterDragDepthRef.current = 0;
                setIsCanvasFilterDragOver(false);
                setDraggingQuickFilter(null);
              }}
            />
          </>
        )}

        {/* Bottom Studio Status & Export Bar */}
        <div className="h-10 px-3 border-t border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-3 text-[10.5px] font-mono tabular-nums text-[var(--studio-ink-secondary)] whitespace-nowrap">
            {activePhoto && (
              <>
                <span data-testid="picture-active-dims" className="text-[var(--studio-ink)] font-semibold">
                  {activePhoto.width} × {activePhoto.height} px
                </span>
                <span>
                  Layers: {activePhoto.textLayers.length + activePhoto.shapeLayers.length + 1}
                </span>
                <span>
                  Tool: <strong className="text-[var(--studio-ink)] uppercase">{activeTool}</strong>
                </span>
              </>
            )}
            {loupeReadout && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-[2px] border border-white/25 inline-block"
                  style={{ backgroundColor: loupeReadout.hex }}
                />
                <span>
                  {loupeReadout.hex} ({loupeReadout.r},{loupeReadout.g},{loupeReadout.b})
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onSendToAiImageLab && (
              <button
                type="button"
                disabled={!activePhoto}
                data-testid="picture-send-to-ai-btn"
                onClick={handleSendToAiLab}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] disabled:opacity-40 border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
              >
                <Wand2 className="w-3 h-3 text-[var(--studio-accent-strong)]" />
                <span>AI Image Lab</span>
              </button>
            )}
            {onApplyToAudioStage && (
              <button
                type="button"
                disabled={!activePhoto}
                data-testid="picture-send-to-stage-btn"
                onClick={() => void handleSendToAudioStage()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] disabled:opacity-40 border border-[var(--studio-accent)]/45 text-[var(--studio-ink)] transition-colors whitespace-nowrap"
              >
                <Send className="w-3 h-3 text-[var(--studio-accent-strong)]" />
                <span>Send to Stage</span>
              </button>
            )}
            <button
              type="button"
              disabled={!activePhoto}
              data-testid="picture-open-export-modal-btn"
              onClick={openExportAsModal}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              <span>Export As…</span>
            </button>
          </div>
        </div>
      </div>

      <PanelResizeHandle
        orientation="vertical"
        ariaLabel="Resize photo inspector panel width"
        testId="photo-resize-inspector"
        valueNow={rightInspectorPx}
        valueMin={260}
        valueMax={580}
        onDragStart={() => {
          inspectorDragStartRef.current = rightInspectorPx;
        }}
        onDragDelta={(deltaPx) => {
          setRightInspectorPx(
            applyPaneDelta(inspectorDragStartRef.current, deltaPx, -1, 260, 580)
          );
        }}
        onReset={() => setRightInspectorPx(DEFAULT_STUDIO_PANEL_LAYOUT.photoRightInspectorPx)}
        onKeyboardStep={(stepPx) =>
          setRightInspectorPx((prev) => applyPaneDelta(prev, stepPx, -1, 260, 580))
        }
      />

      {/* RIGHT PANEL: Live RGB Histogram + 6-Tab Photoshop CC Inspector */}
      <aside
        aria-label="Photo Studio Inspector"
        data-testid="picture-inspector-panel"
        style={{ '--photo-inspector-px': `${rightInspectorPx}px` } as React.CSSProperties}
        className="w-[var(--photo-inspector-px)] shrink-0 bg-[var(--studio-panel)] flex flex-col min-h-0 select-none"
      >
        {/* Pinned Live RGB Histogram */}
        <div
          data-testid="photo-histogram-pane"
          style={{ height: `${histogramPx}px` }}
          className="p-2.5 bg-[var(--studio-bg)]/65 shrink-0 flex flex-col min-h-0 overflow-hidden"
        >
          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)] mb-1 shrink-0">
            <span className="font-sans font-semibold text-[11px] text-[var(--studio-ink-secondary)]">
              RGB &amp; Luma Histogram
            </span>
            <span>
              Blk {histogram.shadowClipPct}% · Mid {Math.round(histogram.meanLuma * 100)}% · Wht{' '}
              {histogram.highlightClipPct}%
            </span>
          </div>
          <div className="flex-1 min-h-[40px] w-full rounded-[3px] bg-[#0d0f14] border border-[var(--studio-border)] overflow-hidden relative">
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

        <PanelResizeHandle
          orientation="horizontal"
          ariaLabel="Resize RGB histogram height"
          testId="photo-resize-histogram"
          valueNow={histogramPx}
          valueMin={76}
          valueMax={240}
          onDragStart={() => {
            histogramDragStartRef.current = histogramPx;
          }}
          onDragDelta={(deltaPx) => {
            setHistogramPx(applyPaneDelta(histogramDragStartRef.current, deltaPx, 1, 76, 240));
          }}
          onReset={() => setHistogramPx(DEFAULT_STUDIO_PANEL_LAYOUT.photoHistogramPx)}
          onKeyboardStep={(stepPx) =>
            setHistogramPx((prev) => applyPaneDelta(prev, stepPx, 1, 76, 240))
          }
        />

        {/* 6 Clean Photoshop CC Inspector Tabs */}
        <div
          role="tablist"
          aria-label="Picture Studio Inspector Tabs"
          className="grid grid-cols-6 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] shrink-0"
        >
          {(
            [
              { id: 'develop', label: 'Develop', icon: Sliders },
              { id: 'color', label: 'Color', icon: Sun },
              { id: 'fx', label: 'FX', icon: Sparkles },
              { id: 'layers', label: 'Layers', icon: Layers },
              { id: 'looks', label: 'Looks', icon: Aperture },
              { id: 'resize', label: 'Size/AI', icon: Scaling },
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
                className={`relative py-2 flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active
                    ? 'text-[var(--studio-ink)] bg-[var(--studio-panel)]'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="truncate">{tab.label}</span>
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
              {/* Photoshop History Snapshots (Instant A/B Look Recall) */}
              <div
                data-testid="photo-history-snapshots"
                className="p-2.5 rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                    <h3 className="text-[11px] font-semibold text-[var(--studio-ink)]">
                      History Snapshots ({editSnapshots.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    data-testid="photo-save-snapshot-btn"
                    onClick={() => {
                      const nextList = createPhotoSnapshot(editSnapshots, settings);
                      setEditSnapshots(nextList);
                      setActiveSnapshotId(nextList[0]?.id ?? null);
                      onNotify?.(`Saved ${nextList[0]?.name ?? 'Snapshot'} for instant A/B recall`);
                    }}
                    className="px-2 py-0.5 rounded-[2px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[10px] font-semibold whitespace-nowrap"
                  >
                    + Snapshot
                  </button>
                </div>
                {editSnapshots.length === 0 ? (
                  <p className="text-[10px] text-[var(--studio-ink-muted)] leading-relaxed">
                    Save non-destructive grading states to compare alternate looks in one click.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {editSnapshots.map((snap) => {
                      const isCurrent = activeSnapshotId === snap.id;
                      return (
                        <div
                          key={snap.id}
                          className={`inline-flex items-center rounded-[2px] border text-[10px] overflow-hidden ${
                            isCurrent
                              ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                          }`}
                        >
                          <button
                            type="button"
                            data-testid={`photo-snapshot-apply-${snap.id}`}
                            onClick={() => {
                              updateActiveSettings({ ...snap.settings }, `Restore ${snap.name}`);
                              setActiveSnapshotId(snap.id);
                              onNotify?.(`Restored ${snap.name}`);
                            }}
                            className="px-2 py-0.5 font-medium hover:text-[var(--studio-ink)]"
                          >
                            {snap.name}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${snap.name}`}
                            onClick={() => {
                              setEditSnapshots((prev) => removePhotoSnapshot(prev, snap.id));
                              if (activeSnapshotId === snap.id) setActiveSnapshotId(null);
                            }}
                            className="px-1.5 py-0.5 border-l border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-red-300"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    Light &amp; Exposure
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAutoTone}
                      className="text-[10.5px] text-[var(--studio-accent-strong)] hover:underline"
                    >
                      Auto Tone
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveSettings(
                          { ...DEFAULT_PHOTO_DEVELOP_SETTINGS },
                          'Reset Develop'
                        )
                      }
                      className="text-[10.5px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                    >
                      Reset
                    </button>
                  </div>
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

              {/* Photoshop Levels */}
              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  Input Levels (Tonal Range)
                </h3>
                <SliderRow
                  label="Black Point"
                  value={settings.levelsBlack ?? 0}
                  min={0}
                  max={120}
                  defaultValue={0}
                  onChange={(levelsBlack) => updateActiveSettings({ levelsBlack })}
                />
                <SliderRow
                  label="Midtone Gamma"
                  value={settings.levelsGamma ?? 1}
                  min={0.25}
                  max={3.0}
                  step={0.05}
                  defaultValue={1}
                  onChange={(levelsGamma) => updateActiveSettings({ levelsGamma })}
                />
                <SliderRow
                  label="White Point"
                  value={settings.levelsWhite ?? 255}
                  min={135}
                  max={255}
                  defaultValue={255}
                  onChange={(levelsWhite) => updateActiveSettings({ levelsWhite })}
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
                  label="Clarity"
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
                    Tone Curve &amp; Mode
                  </h3>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.bwMode}
                      onChange={(e) => updateActiveSettings({ bwMode: e.target.checked }, 'Toggle B&W')}
                    />
                    <span>B&amp;W</span>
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
                      onClick={() => updateActiveSettings({ toneCurve: curve.id }, `Curve ${curve.label}`)}
                      className={`px-2 py-1.5 text-[11px] font-medium rounded-[3px] border text-left transition-colors ${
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

              <PhotoColorSplitTonePanel
                settings={settings}
                onApplyPatch={(patch, label) => updateActiveSettings(patch, label)}
              />

              {/* RGB Color Balance */}
              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  RGB Channel Color Balance
                </h3>
                <SliderRow
                  label="Cyan ↔ Red"
                  value={settings.channelRed ?? 0}
                  min={-100}
                  max={100}
                  onChange={(channelRed) => updateActiveSettings({ channelRed })}
                />
                <SliderRow
                  label="Magenta ↔ Green"
                  value={settings.channelGreen ?? 0}
                  min={-100}
                  max={100}
                  onChange={(channelGreen) => updateActiveSettings({ channelGreen })}
                />
                <SliderRow
                  label="Yellow ↔ Blue"
                  value={settings.channelBlue ?? 0}
                  min={-100}
                  max={100}
                  onChange={(channelBlue) => updateActiveSettings({ channelBlue })}
                />
              </div>

              {/* Duotone Gradient Map */}
              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    Duotone Gradient Map
                  </h3>
                  <input
                    type="checkbox"
                    aria-label="Enable Duotone Gradient Map"
                    checked={Boolean(settings.duotoneEnabled)}
                    onChange={(e) =>
                      updateActiveSettings({ duotoneEnabled: e.target.checked }, 'Toggle Duotone')
                    }
                  />
                </div>
                {settings.duotoneEnabled && (
                  <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                    <label className="flex items-center justify-between px-2 py-1.5 rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)]">
                      <span>Shadows</span>
                      <input
                        type="color"
                        value={settings.duotoneDarkHex || '#0f172a'}
                        onChange={(e) => updateActiveSettings({ duotoneDarkHex: e.target.value })}
                        className="w-5 h-4 bg-transparent cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between px-2 py-1.5 rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)]">
                      <span>Highlights</span>
                      <input
                        type="color"
                        value={settings.duotoneLightHex || '#38bdf8'}
                        onChange={(e) => updateActiveSettings({ duotoneLightHex: e.target.value })}
                        className="w-5 h-4 bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Split Toning */}
              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  Split Toning
                </h3>
                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--studio-ink-secondary)]">Shadow Tint</span>
                    <input
                      type="color"
                      aria-label="Shadow tint color"
                      value={settings.shadowTintHex}
                      onChange={(e) => updateActiveSettings({ shadowTintHex: e.target.value })}
                      className="w-6 h-5 bg-transparent cursor-pointer"
                    />
                  </div>
                  <SliderRow
                    label="Shadow Amount"
                    value={settings.shadowTintAmount}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(shadowTintAmount) => updateActiveSettings({ shadowTintAmount })}
                  />
                </div>
                <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--studio-ink-secondary)]">Highlight Tint</span>
                    <input
                      type="color"
                      aria-label="Highlight tint color"
                      value={settings.highlightTintHex}
                      onChange={(e) => updateActiveSettings({ highlightTintHex: e.target.value })}
                      className="w-6 h-5 bg-transparent cursor-pointer"
                    />
                  </div>
                  <SliderRow
                    label="Highlight Amount"
                    value={settings.highlightTintAmount}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(highlightTintAmount) => updateActiveSettings({ highlightTintAmount })}
                  />
                </div>
              </div>

              {/* 8-Band HSL Selective Color Mixer */}
              <PhotoHslMixerPanel
                hsl={activeProTools.hsl}
                onChangeHsl={(nextHsl, label) =>
                  updateActiveProTools((cur) => ({ ...cur, hsl: nextHsl }), label)
                }
              />

              {/* 5-Point Interactive RGB / Luma Tone Curve */}
              <PhotoToneCurveEditor
                curves={activeProTools.curves}
                onChangeCurves={(nextCurves, label) =>
                  updateActiveProTools((cur) => ({ ...cur, curves: nextCurves }), label)
                }
              />
            </>
          )}

          {inspectorTab === 'fx' && (
            <>
              <div className="space-y-2.5">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  Detail, Blur &amp; Film Optics
                </h3>
                <SliderRow
                  label="Sharpen Detail"
                  value={settings.sharpen}
                  min={0}
                  max={100}
                  onChange={(sharpen) => updateActiveSettings({ sharpen })}
                />
                <SliderRow
                  label="Gaussian Blur"
                  value={settings.gaussianBlur ?? 0}
                  min={0}
                  max={25}
                  step={0.5}
                  unit=" px"
                  onChange={(gaussianBlur) => updateActiveSettings({ gaussianBlur })}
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
                  label="Highlight Halation"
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

              {/* Adobe Photoshop Filter Gallery — Smart Presets & Real Pixel Effects */}
              <div
                data-testid="photoshop-filter-gallery-panel"
                className="pt-3 border-t border-[var(--studio-border)] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <StudioModuleIcon kind="photo" size="sm" />
                    <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                      Filter Gallery
                    </h3>
                  </div>
                  <button
                    type="button"
                    data-testid="ps-filter-gallery-reset-btn"
                    onClick={() =>
                      updateActiveSettings(
                        {
                          pixelateSize: 0,
                          embossStrength: 0,
                          solarizeAmount: 0,
                          sepiaWarmth: 0,
                          crossProcess: 0,
                          radialBlur: 0,
                          motionBlur: 0,
                          motionBlurAngle: 0,
                          lightLeakMode: 'none',
                          lightLeakStrength: 0,
                          invertColors: false,
                          posterizeLevels: 0,
                          thresholdLevel: 0,
                        },
                        'Reset Filter Gallery'
                      )
                    }
                    className="text-[10px] text-[var(--studio-accent-strong)] hover:underline"
                  >
                    Reset Filters
                  </button>
                </div>

                {/* One-Click Smart Filter Recipes */}
                <div className="grid grid-cols-2 gap-1.5">
                  {PHOTOSHOP_FILTER_GALLERY_PRESETS.map((recipe) => (
                    <button
                      key={recipe.id}
                      type="button"
                      data-testid={`ps-fg-preset-${recipe.id}`}
                      onClick={() => updateActiveSettings(recipe.patch, `Filter: ${recipe.name}`)}
                      title={recipe.description}
                      className="px-2 py-1.5 rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-elevated)] hover:border-[var(--studio-accent)] text-left transition-colors"
                    >
                      <div className="text-[10.5px] font-semibold text-[var(--studio-ink)] truncate">
                        {recipe.name}
                      </div>
                      <div className="text-[9.5px] text-[var(--studio-ink-muted)] truncate">
                        {recipe.group}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Blur & Motion Gallery */}
                <div className="space-y-2 pt-1">
                  <SliderRow
                    label="Radial Zoom Blur"
                    value={settings.radialBlur ?? 0}
                    min={0}
                    max={100}
                    onChange={(radialBlur) => updateActiveSettings({ radialBlur })}
                  />
                  <SliderRow
                    label="Motion Blur"
                    value={settings.motionBlur ?? 0}
                    min={0}
                    max={100}
                    onChange={(motionBlur) => updateActiveSettings({ motionBlur })}
                  />
                  {(settings.motionBlur ?? 0) > 0 && (
                    <SliderRow
                      label="Motion Angle"
                      value={settings.motionBlurAngle ?? 0}
                      min={0}
                      max={360}
                      unit="°"
                      onChange={(motionBlurAngle) => updateActiveSettings({ motionBlurAngle })}
                    />
                  )}
                </div>

                {/* Stylize & Pixelate Gallery */}
                <div className="space-y-2 pt-1 border-t border-[var(--studio-border)]/70">
                  <SliderRow
                    label="Pixelate / Mosaic"
                    value={settings.pixelateSize ?? 0}
                    min={0}
                    max={32}
                    unit=" px"
                    onChange={(pixelateSize) =>
                      updateActiveSettings({ pixelateSize: pixelateSize < 2 ? 0 : pixelateSize })
                    }
                  />
                  <SliderRow
                    label="Bas-Relief Emboss"
                    value={settings.embossStrength ?? 0}
                    min={0}
                    max={100}
                    onChange={(embossStrength) => updateActiveSettings({ embossStrength })}
                  />
                  <SliderRow
                    label="Sabattier Solarize"
                    value={settings.solarizeAmount ?? 0}
                    min={0}
                    max={100}
                    onChange={(solarizeAmount) => updateActiveSettings({ solarizeAmount })}
                  />
                  <SliderRow
                    label="Archival Sepia Tone"
                    value={settings.sepiaWarmth ?? 0}
                    min={0}
                    max={100}
                    onChange={(sepiaWarmth) => updateActiveSettings({ sepiaWarmth })}
                  />
                  <SliderRow
                    label="Cross-Process Film"
                    value={settings.crossProcess ?? 0}
                    min={0}
                    max={100}
                    onChange={(crossProcess) => updateActiveSettings({ crossProcess })}
                  />
                </div>

                {/* Analog Film Light Leaks */}
                <div className="space-y-2 pt-1 border-t border-[var(--studio-border)]/70">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--studio-ink-secondary)]">Analog Light Leak</span>
                    <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[3px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                      {(['none', 'warm', 'prism', 'vintage'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          data-testid={`ps-light-leak-${mode}`}
                          onClick={() =>
                            updateActiveSettings({
                              lightLeakMode: mode,
                              lightLeakStrength:
                                mode === 'none'
                                  ? 0
                                  : Math.max(45, settings.lightLeakStrength ?? 0),
                            })
                          }
                          className={`px-1.5 py-0.5 text-[10px] rounded-[2px] capitalize transition-colors ${
                            (settings.lightLeakMode ?? 'none') === mode
                              ? 'bg-[var(--studio-accent)] text-white font-semibold'
                              : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                  {(settings.lightLeakMode ?? 'none') !== 'none' && (
                    <SliderRow
                      label="Light Leak Intensity"
                      value={settings.lightLeakStrength ?? 0}
                      min={0}
                      max={100}
                      onChange={(lightLeakStrength) => updateActiveSettings({ lightLeakStrength })}
                    />
                  )}
                </div>

                {/* Classic Photoshop Tone Filters */}
                <div className="space-y-2 pt-1 border-t border-[var(--studio-border)]/70">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--studio-ink-secondary)]">
                      Graphic Tone Overrides
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(settings.invertColors)}
                        onChange={(e) =>
                          updateActiveSettings({ invertColors: e.target.checked }, 'Invert Colors')
                        }
                      />
                      <span>Invert</span>
                    </label>
                  </div>
                  <SliderRow
                    label="Posterize (0 = Off)"
                    value={settings.posterizeLevels ?? 0}
                    min={0}
                    max={16}
                    onChange={(posterizeLevels) =>
                      updateActiveSettings({ posterizeLevels: posterizeLevels < 2 ? 0 : posterizeLevels })
                    }
                  />
                  <SliderRow
                    label="B&W Threshold (0 = Off)"
                    value={settings.thresholdLevel ?? 0}
                    min={0}
                    max={255}
                    onChange={(thresholdLevel) => updateActiveSettings({ thresholdLevel })}
                  />
                </div>
              </div>

              {/* Magic Chroma Background Cutout */}
              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    Magic Background Cutout (Alpha)
                  </h3>
                  <input
                    type="checkbox"
                    aria-label="Enable Magic Background Cutout"
                    checked={Boolean(settings.bgCutoutEnabled)}
                    onChange={(e) =>
                      updateActiveSettings({ bgCutoutEnabled: e.target.checked }, 'Toggle BG Cutout')
                    }
                  />
                </div>
                <p className="text-[10px] text-[var(--studio-ink-muted)]">
                  Select the Magic Cutout tool (W) and click the canvas to remove a background color with transparent alpha edges.
                </p>
                {settings.bgCutoutEnabled && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--studio-ink-secondary)]">Key Color</span>
                      <input
                        type="color"
                        aria-label="Magic cutout key color"
                        value={settings.bgCutoutColorHex || '#090d1a'}
                        onChange={(e) => updateActiveSettings({ bgCutoutColorHex: e.target.value })}
                        className="w-6 h-5 bg-transparent cursor-pointer"
                      />
                    </div>
                    <SliderRow
                      label="Tolerance"
                      value={settings.bgCutoutTolerance ?? 22}
                      min={1}
                      max={100}
                      defaultValue={22}
                      onChange={(bgCutoutTolerance) => updateActiveSettings({ bgCutoutTolerance })}
                    />
                    <SliderRow
                      label="Edge Feather Softness"
                      value={settings.bgCutoutSoftness ?? 12}
                      min={0}
                      max={50}
                      defaultValue={12}
                      onChange={(bgCutoutSoftness) => updateActiveSettings({ bgCutoutSoftness })}
                    />
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  Straighten &amp; Crop Zoom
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

              {/* Pro Creative & Geometry: Color Splash, Tilt-Shift Bokeh, Lens/Perspective, Frames & Watermark */}
              <PhotoCreativeGeometryPanel
                colorSplash={activeProTools.colorSplash}
                onChangeColorSplash={(next, label) =>
                  updateActiveProTools((cur) => ({ ...cur, colorSplash: next }), label)
                }
                tiltShift={activeProTools.tiltShift}
                onChangeTiltShift={(next, label) =>
                  updateActiveProTools((cur) => ({ ...cur, tiltShift: next }), label)
                }
                lens={activeProTools.lens}
                onChangeLens={(next, label) =>
                  updateActiveProTools((cur) => ({ ...cur, lens: next }), label)
                }
                dehaze={activeProTools.dehaze ?? 0}
                clarity={activeProTools.clarity ?? 0}
                onChangeAtmosphere={(patch, label) =>
                  updateActiveProTools((cur) => ({ ...cur, ...patch }), label)
                }
                settings={settings}
                onUpdateSettings={(patch, label) => updateActiveSettings(patch, label)}
              />
            </>
          )}

          {inspectorTab === 'layers' && activePhoto && (
            <PictureLayersPanel
              photoName={activePhoto.name}
              width={activePhoto.width}
              height={activePhoto.height}
              textLayers={activePhoto.textLayers}
              shapeLayers={activePhoto.shapeLayers}
              selectedLayerRef={selectedLayerRef}
              history={activePhoto.history}
              onSelectLayer={setSelectedLayerRef}
              onAddTextLayer={() => handleAddTextLayer(0.5, 0.5)}
              onAddShapeLayer={(shape) => handleAddShapeLayer(shape, 0.5, 0.5)}
              onUpdateTextLayer={(id, patch, commitHistory) =>
                mutateActivePhoto(
                  (p) => ({
                    ...p,
                    textLayers: p.textLayers.map((t) => (t.id === id ? { ...t, ...patch } : t)),
                  }),
                  commitHistory ? 'Edit Text Layer' : undefined
                )
              }
              onUpdateShapeLayer={(id, patch, commitHistory) =>
                mutateActivePhoto(
                  (p) => ({
                    ...p,
                    shapeLayers: p.shapeLayers.map((s) => (s.id === id ? { ...s, ...patch } : s)),
                  }),
                  commitHistory ? 'Edit Shape Layer' : undefined
                )
              }
              onDuplicateLayer={(kind, id) => {
                mutateActivePhoto((p) => {
                  if (kind === 'text') {
                    const orig = p.textLayers.find((t) => t.id === id);
                    if (!orig) return p;
                    const dup: PhotoTextLayer = {
                      ...orig,
                      id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                      name: `${orig.name} Copy`,
                      xNorm: Math.min(0.92, orig.xNorm + 0.04),
                      yNorm: Math.min(0.92, orig.yNorm + 0.04),
                    };
                    setSelectedLayerRef({ kind: 'text', id: dup.id });
                    return { ...p, textLayers: [...p.textLayers, dup] };
                  }
                  const orig = p.shapeLayers.find((s) => s.id === id);
                  if (!orig) return p;
                  const dup: PhotoShapeLayer = {
                    ...orig,
                    id: `shp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                    name: `${orig.name} Copy`,
                    xNorm: Math.min(0.92, orig.xNorm + 0.04),
                    yNorm: Math.min(0.92, orig.yNorm + 0.04),
                  };
                  setSelectedLayerRef({ kind: 'shape', id: dup.id });
                  return { ...p, shapeLayers: [...p.shapeLayers, dup] };
                }, `Duplicate ${kind} Layer`);
              }}
              onDeleteLayer={handleDeleteLayer}
              onMoveLayer={(kind, id, dir) => {
                mutateActivePhoto((p) => {
                  if (kind === 'text') {
                    const arr = [...p.textLayers];
                    const idx = arr.findIndex((t) => t.id === id);
                    const nextIdx = idx + dir;
                    if (idx < 0 || nextIdx < 0 || nextIdx >= arr.length) return p;
                    [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
                    return { ...p, textLayers: arr };
                  }
                  const arr = [...p.shapeLayers];
                  const idx = arr.findIndex((s) => s.id === id);
                  const nextIdx = idx + dir;
                  if (idx < 0 || nextIdx < 0 || nextIdx >= arr.length) return p;
                  [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
                  return { ...p, shapeLayers: arr };
                }, 'Reorder Layers');
              }}
              onJumpToHistoryIndex={handleJumpToHistory}
            />
          )}

          {inspectorTab === 'looks' && (
            <>
              <PhotoSmartFinishPanel
                activeCropAspect={settings.cropAspect}
                activeRecipeId={activeSmartRecipeId}
                onApplyAutoTone={() => {
                  const patch = computeAutoPhotoDevelopPatch(histogram);
                  setActiveSmartRecipeId(null);
                  updateActiveSettings((cur) => ({ ...cur, ...patch }), 'Smart Auto Tone');
                  onNotify?.('Applied Smart Auto Tone & Exposure Balance');
                }}
                onApplyRecipe={(recipe) => {
                  setActiveSmartRecipeId(recipe.id);
                  updateActiveSettings((cur) => ({ ...cur, ...recipe.patch }), `Look: ${recipe.label}`);
                  onNotify?.(`Applied Smart Finish look: ${recipe.label}`);
                }}
                onSelectAspect={(aspect) => {
                  updateActiveSettings((cur) => ({ ...cur, cropAspect: aspect }), `Crop ${aspect}`);
                  onNotify?.(`Frame aspect set to ${aspect === 'free' ? 'Original' : aspect}`);
                }}
              />
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    36 Pro Color LUTs &amp; Film Stocks
                  </h3>
                  <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">
                    {filteredPresets.length} looks
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {PHOTO_PRESET_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPresetCategory(cat.id)}
                      className={`px-2 py-0.5 text-[10px] rounded-[3px] border transition-colors ${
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

                <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto studio-scroll pr-0.5">
                  {filteredPresets.map((preset) => {
                    const active = settings.activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        draggable
                        data-testid={`photo-preset-${preset.id}`}
                        title={`Click or drag ${preset.name} onto the canvas`}
                        onDragStart={(e) => {
                          const payload = serializeQuickFilterDragPayload(preset.id);
                          e.dataTransfer.setData(QUICK_FILTER_DRAG_MIME, payload);
                          e.dataTransfer.setData('text/plain', payload);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() =>
                          updateActiveSettings(
                            (cur) =>
                              applyPhotoPresetWithStrength(cur, preset, cur.presetStrength || 100),
                            `LUT: ${preset.name}`
                          )
                        }
                        className={`p-2 rounded-[4px] border text-left transition-colors cursor-grab active:cursor-grabbing ${
                          active
                            ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)]'
                            : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10.5px] font-semibold text-[var(--studio-ink)] truncate">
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

              {/* TRGVC Brand Crest & Frames */}
              <div className="pt-3 border-t border-[var(--studio-border)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                    TRGVC Brand Crest Stamp
                  </span>
                  <input
                    type="checkbox"
                    data-testid="picture-trgvc-watermark-toggle"
                    checked={settings.trgvcWatermark}
                    onChange={(e) =>
                      updateActiveSettings(
                        { trgvcWatermark: e.target.checked },
                        'Toggle TRGVC Crest'
                      )
                    }
                  />
                </div>
                {settings.trgvcWatermark && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-1">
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
                          className={`px-2 py-1 text-[10px] rounded-[3px] border ${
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
                  </div>
                )}

                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)] pt-2">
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
                      onClick={() => updateActiveSettings({ frameStyle: fr.id }, `Frame ${fr.label}`)}
                      className={`px-2 py-1.5 text-[10.5px] rounded-[3px] border text-left ${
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

          {inspectorTab === 'resize' && activePhoto && (
            <>
              <PictureResizeUpscalePanel
                width={activePhoto.width}
                height={activePhoto.height}
                isAiUpscaling={isAiUpscaling}
                aiUpscaleError={aiUpscaleError}
                onApplyImageResize={handleApplyImageResize}
                onApplyCanvasResize={handleApplyCanvasResize}
                onRunLocalSuperRes={handleRunLocalSuperRes}
                onRunLocalTargetUpscale={handleRunLocalTargetUpscale}
                onRunGeminiAiUpscale={handleRunGeminiAiUpscale}
              />
              <PhotoDeliverySizesPanel
                currentWidth={activePhoto.width}
                currentHeight={activePhoto.height}
                onApplyTargetSize={(w, h) => {
                  handleApplyImageResize(w, h, 'high', 'cover');
                }}
              />
            </>
          )}

          {/* Pinned Quick Export CTA at bottom of inspector */}
          <div className="pt-3 border-t border-[var(--studio-border)] space-y-1.5">
            <button
              type="button"
              onClick={openExportAsModal}
              className="w-full py-2 px-3 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export As… (7 Formats &amp; 13 Sizes)</span>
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
        </div>
      </aside>

      {/* Multi-Format & Output Size Export Modal */}
      {activePhoto && (
        <PictureExportModal
          open={exportModalOpen}
          onClose={() => setExportModalOpen(false)}
          photoName={activePhoto.name}
          sourceWidth={activePhoto.width}
          sourceHeight={activePhoto.height}
          totalPhotosCount={photos.length}
          previewDataUrl={exportModalPreviewUrl}
          initialFormat={lastExportFormat}
          initialQuality={lastExportQuality}
          initialSizePreset={lastExportSize}
          isExportingSingle={isExportingSingle}
          isExportingBatch={isExportingBatch}
          onExportSingle={handleExportSingleFromModal}
          onExportBatchZip={handleExportBatchZipFromModal}
        />
      )}
    </section>
  );
}

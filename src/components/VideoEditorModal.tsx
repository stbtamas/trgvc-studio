import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clapperboard,
  Clock,
  Copy,
  Download,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Frame,
  Layers,
  Loader2,
  Pause,
  Pin,
  Play,
  Plus,
  Repeat,
  Rewind,
  RotateCcw,
  RotateCw,
  Search,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Type,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import {
  ACCEPTED_VIDEO_INPUT_EXTENSIONS,
  buildLiveCanvasFilterString,
  buildTimelineLayout,
  buildVideoEditorCliPreview,
  computeClipEffectiveDurationSec,
  computeSmpteFromSec,
  createVideoClip,
  DEFAULT_VIDEO_COLOR_GRADE,
  DEFAULT_VIDEO_EXPORT_OPTIONS,
  DEFAULT_VIDEO_TITLE_OVERLAY,
  DEFAULT_VIDEO_TRANSFORM,
  deleteVideoClip,
  duplicateVideoClip,
  estimateTranscodeOutputSizeMb,
  exportVideoTimelineAsEdl,
  exportVideoTimelineAsFcpxml,
  getVideoEditorFormatSpec,
  PRO_VIDEO_200_FEATURES,
  reorderVideoClip,
  resolveActiveClipAtTimelineTime,
  splitVideoClipAtTimelineTime,
  VIDEO_COLOR_GRADE_PRESETS,
  VIDEO_CROP_PRESETS,
  VIDEO_EDITOR_FORMATS,
  VIDEO_SPEED_PRESETS,
  VIDEO_TITLE_TEMPLATES,
  VIDEO_TRANSCODE_RECIPES,
  VIDEO_TRANSITION_PRESETS,
  VIDEO_VFX_PRESETS,
  type ProVideoFeatureGroup,
  type ProVideoFeatureItem,
  type VideoClipItem,
  type VideoColorGradeSettings,
  type VideoEditorExportOptions,
  type VideoNleActionId,
  type VideoTitleOverlaySettings,
  type VideoTransformSettings,
} from '../utils/videoEditorPro200';
import {
  DEFAULT_VIDEO_PREVIEW_PERF,
  executeVideoUltra500Feature,
  filterVideoUltra500Features,
  VIDEO_ULTRA_500_CATEGORIES,
  VIDEO_ULTRA_500_FEATURES,
  type VideoPreviewPerfConfig,
  type VideoUltra500Category,
} from '../utils/videoEditorUltra500';
import {
  executeVideoMaster500Feature,
  filterVideoMaster500Features,
  VIDEO_MASTER_500_CATEGORIES,
  VIDEO_MASTER_500_FEATURES,
  type VideoMaster500Category,
} from '../utils/videoEditorMaster500';
import {
  computeOverlayRect,
  computeSequenceTotalDurationSec,
  DEFAULT_TIMELINE_TRACKS,
  reorderClipById,
  resolveActiveOverlayAtTime,
  trimClipEdge,
  type BrollOverlayClip,
  type BrollOverlayLayout,
  type TimelineInOutRange,
  type TimelineMarker,
  type TimelineToolMode,
  type TimelineTrackId,
  type TimelineTrackState,
} from '../utils/videoTimelinePro';
import { VideoTimelinePro } from './VideoTimelinePro';
import {
  VideoMediaBin,
  type MediaBinAssetItem,
  type MediaBinImportProgress,
} from './VideoMediaBin';
import { getVexoraDesktopBridge } from '../utils/desktopBridge';
import {
  CHUNKED_INGEST_CHUNK_BYTES,
  formatMediaFileSize,
  HEADER_INSPECT_SLICE_BYTES,
  inspectVideoHeaderBytes,
  planMediaIngestStrategy,
  PRODUCTION_MAX_FILE_SIZE_BYTES,
  PRODUCTION_MAX_FILE_SIZE_GB,
  PRODUCTION_MAX_MULTI_FILES,
} from '../utils/mediaIngestEngine';

export interface VideoEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: 'modal' | 'docked';
  studioAudioBlob?: Blob | null;
  studioTrackTitle?: string;
  onNotify?: (message: string) => void;
}

type InspectorTabId = 'edit' | 'color' | 'titles' | 'tools200' | 'export';

interface UploadedVideoAsset {
  file: File | null;
  previewUrl: string;
  name: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  codecLabel: string;
  serverMediaId?: string | null;
  localFilePath?: string | null;
  ingestMode: 'direct' | 'proxy' | 'desktop-zero-copy' | 'metadata-only';
  isProxyActive?: boolean;
}

interface VideoEditorCapabilities {
  maxFileSizeGb: number;
  maxBatchFiles: number;
  chunkSizeBytes: number;
  freeTempDiskBytes: number | null;
  supportsLocalZeroCopy: boolean;
}

async function inspectLocalFileHeader(file: File) {
  const size = file.size || 0;
  const headEnd = Math.min(size, HEADER_INSPECT_SLICE_BYTES);
  const headBuf = new Uint8Array(await file.slice(0, headEnd).arrayBuffer());
  let sample = headBuf;
  // Many MP4/MOV/HEVC files place the moov atom (with hvc1/hev1/avc1 codec tags) at the tail!
  if (size > HEADER_INSPECT_SLICE_BYTES) {
    const tailStart = Math.max(headEnd, size - HEADER_INSPECT_SLICE_BYTES);
    const tailBuf = new Uint8Array(await file.slice(tailStart, size).arrayBuffer());
    const combined = new Uint8Array(headBuf.length + tailBuf.length);
    combined.set(headBuf, 0);
    combined.set(tailBuf, headBuf.length);
    sample = combined;
  }
  return inspectVideoHeaderBytes(sample, file.name);
}

/**
 * Tests whether this browser can actually decode video frames (videoWidth > 0)
 * from a local zero-copy Blob URL without uploading a single byte.
 * Catches Chromium's classic HEVC/H.265 audio-only black-screen failure (videoWidth === 0).
 */
function probeBrowserLocalVideoDecode(
  blobUrl: string,
  timeoutMs = 3500
): Promise<{ canDecodeVideo: boolean; durationSec: number; width: number; height: number }> {
  return new Promise((resolve) => {
    const el = document.createElement('video');
    el.muted = true;
    el.playsInline = true;
    el.preload = 'auto';
    let settled = false;

    const finish = (res: {
      canDecodeVideo: boolean;
      durationSec: number;
      width: number;
      height: number;
    }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      el.onloadeddata = null;
      el.onloadedmetadata = null;
      el.onerror = null;
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // ignore cleanup errors
      }
      resolve(res);
    };

    const timer = window.setTimeout(() => {
      const ok = el.videoWidth > 0 && el.videoHeight > 0 && el.readyState >= 2;
      finish({
        canDecodeVideo: ok,
        durationSec: Number.isFinite(el.duration) && el.duration > 0.2 ? el.duration : 0,
        width: el.videoWidth || 0,
        height: el.videoHeight || 0,
      });
    }, timeoutMs);

    el.onloadeddata = () => {
      const ok = el.videoWidth > 0 && el.videoHeight > 0;
      finish({
        canDecodeVideo: ok,
        durationSec: Number.isFinite(el.duration) && el.duration > 0.2 ? el.duration : 0,
        width: el.videoWidth || 0,
        height: el.videoHeight || 0,
      });
    };

    el.onerror = () => {
      finish({ canDecodeVideo: false, durationSec: 0, width: 0, height: 0 });
    };

    el.src = blobUrl;
    el.load();
  });
}

function resolveMonitorCanvasSize(aspect: VideoTransformSettings['targetAspect']): {
  w: number;
  h: number;
} {
  switch (aspect) {
    case '9:16':
      return { w: 432, h: 768 };
    case '1:1':
      return { w: 600, h: 600 };
    case '4:5':
      return { w: 512, h: 640 };
    case '4:3':
      return { w: 720, h: 540 };
    case '21:9':
      return { w: 840, h: 360 };
    case '16:9':
    case 'source':
    default:
      return { w: 800, h: 450 };
  }
}

function drawProceduralDemoFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  clipIndex: number
): void {
  const hueBase = (205 + clipIndex * 42 + t * 14) % 360;
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.05, w * 0.5, h * 0.5, w * 0.72);
  bg.addColorStop(0, `hsl(${hueBase}, 52%, 22%)`);
  bg.addColorStop(0.55, `hsl(${(hueBase + 35) % 360}, 42%, 10%)`);
  bg.addColorStop(1, '#07090e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Perspective horizon grid
  ctx.save();
  ctx.strokeStyle = `hsla(${hueBase}, 85%, 64%, 0.16)`;
  ctx.lineWidth = 1;
  const horizonY = h * 0.62;
  for (let i = 0; i < 9; i++) {
    const p = ((i + (t * 0.7) % 1) / 9);
    const y = horizonY + p * p * (h - horizonY);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let i = -8; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + i * 24, horizonY);
    ctx.lineTo(w * 0.5 + i * 110, h);
    ctx.stroke();
  }
  ctx.restore();

  // Concentric orbital cinema rings
  const cx = w * 0.5;
  const cy = h * 0.44;
  const baseR = Math.min(w, h) * 0.24;
  const pulse = 1 + Math.sin(t * 4.2) * 0.06;

  for (let r = 0; r < 3; r++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * (0.45 + r * 0.22) * (r % 2 === 0 ? 1 : -1));
    ctx.strokeStyle =
      r === 0
        ? `hsla(${hueBase}, 95%, 65%, 0.85)`
        : r === 1
          ? `hsla(${(hueBase + 130) % 360}, 90%, 62%, 0.55)`
          : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = r === 0 ? 3 : 1.5;
    ctx.setLineDash(r === 1 ? [14, 8] : r === 2 ? [4, 10] : []);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * (0.72 + r * 0.28) * pulse, 0, Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();
  }

  // Dynamic waveform bars at center
  const barCount = 28;
  const barSpan = Math.min(w * 0.48, 320);
  const startX = cx - barSpan / 2;
  for (let i = 0; i < barCount; i++) {
    const norm = i / (barCount - 1);
    const wave =
      Math.abs(Math.sin(t * 5.2 + i * 0.45)) * 0.65 +
      Math.abs(Math.cos(t * 3.1 - i * 0.28)) * 0.35;
    const barH = Math.max(8, wave * Math.min(h * 0.22, 92));
    const x = startX + norm * barSpan;
    ctx.fillStyle = `hsla(${(hueBase + norm * 65) % 360}, 92%, 64%, 0.88)`;
    ctx.fillRect(x - 2.5, cy - barH / 2, 5, barH);
  }

  // Floating studio particles
  for (let i = 0; i < 18; i++) {
    const px = ((Math.sin(i * 19.3 + t * 0.35) * 0.5 + 0.5) * w) | 0;
    const py = ((Math.cos(i * 11.7 + t * 0.25) * 0.5 + 0.5) * h) | 0;
    ctx.fillStyle = `hsla(${(hueBase + i * 18) % 360}, 90%, 75%, 0.42)`;
    ctx.beginPath();
    ctx.arc(px, py, 1.5 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle corner slate label
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`VEXORA DEMO REEL · CAM A${clipIndex + 1}`, 18, 24);
  ctx.restore();
}

function drawVfxOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vfxId: string,
  vignetteSlider: number,
  t: number
): void {
  const vfxSpec = VIDEO_VFX_PRESETS.find((v) => v.id === vfxId);
  const kind = vfxSpec?.canvasOverlayKind ?? 'none';

  const effectiveVignette = Math.max(
    vignetteSlider,
    kind === 'vignette-heavy' ? 0.72 : 0
  );
  if (effectiveVignette > 0.02) {
    const grad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.28,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.68
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.88, effectiveVignette * 0.9)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (kind === 'letterbox') {
    const barH = Math.round(h * 0.12);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  } else if (kind === 'scanlines') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }
    const bandY = ((t * 95) % h) | 0;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, bandY, w, 8);
  } else if (kind === 'grain') {
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    for (let i = 0; i < 220; i++) {
      const gx = ((Math.sin(i * 78.233 + t * 50) * 43758.5453) % 1 + 1) % 1;
      const gy = ((Math.sin(i * 12.989 + t * 37) * 24634.6345) % 1 + 1) % 1;
      ctx.fillRect(gx * w, gy * h, 1.5, 1.5);
    }
  } else if (kind === 'chromatic') {
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 230, 255, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.strokeStyle = 'rgba(255, 50, 100, 0.35)';
    ctx.strokeRect(7, 5, w - 14, h - 10);
    ctx.restore();
  } else if (kind === 'duotone-cyan') {
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = 'rgba(0, 212, 255, 0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (kind === 'duotone-amber') {
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = 'rgba(245, 158, 11, 0.42)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else if (kind === 'rec-hud') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    const pad = 18;
    const len = 18;
    ctx.beginPath();
    ctx.moveTo(pad, pad + len); ctx.lineTo(pad, pad); ctx.lineTo(pad + len, pad);
    ctx.moveTo(w - pad - len, pad); ctx.lineTo(w - pad, pad); ctx.lineTo(w - pad, pad + len);
    ctx.moveTo(pad, h - pad - len); ctx.lineTo(pad, h - pad); ctx.lineTo(pad + len, h - pad);
    ctx.moveTo(w - pad - len, h - pad); ctx.lineTo(w - pad, h - pad); ctx.lineTo(w - pad, h - pad - len);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(pad + 18, pad + 18, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('REC', pad + 30, pad + 22);
    ctx.restore();
  } else if (kind === 'frame-border') {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
  }
}

function drawTitleOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: VideoTitleOverlaySettings
): void {
  if (!title.enabled) return;
  const headline = (title.headline || 'VEXORA STUDIO').trim();
  const subtitle = (title.subtitle || '').trim();
  const accent = title.accentColor || '#31a8ff';

  ctx.save();
  if (title.position === 'center') {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5, 8, 14, 0.56)';
    ctx.fillRect(w * 0.14, h * 0.37, w * 0.72, h * 0.25);
    ctx.fillStyle = accent;
    ctx.fillRect(w * 0.14, h * 0.37, w * 0.72, 3);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(h * 0.075)}px Inter, system-ui, sans-serif`;
    ctx.fillText(headline, w * 0.5, h * 0.49);
    if (subtitle) {
      ctx.fillStyle = '#d1d9e6';
      ctx.font = `600 ${Math.round(h * 0.036)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillText(subtitle, w * 0.5, h * 0.57);
    }
  } else if (title.position === 'top') {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5, 8, 14, 0.68)';
    ctx.fillRect(0, 0, w, Math.round(h * 0.14));
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(h * 0.048)}px Inter, system-ui, sans-serif`;
    ctx.fillText(headline, w * 0.5, Math.round(h * 0.075));
    if (subtitle) {
      ctx.fillStyle = accent;
      ctx.font = `600 ${Math.round(h * 0.028)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillText(subtitle, w * 0.5, Math.round(h * 0.115));
    }
  } else if (title.position === 'bottom-right') {
    ctx.textAlign = 'right';
    const boxW = Math.min(w * 0.42, 300);
    const boxH = 56;
    ctx.fillStyle = 'rgba(6, 10, 18, 0.76)';
    ctx.fillRect(w - boxW - 22, h - boxH - 22, boxW, boxH);
    ctx.fillStyle = accent;
    ctx.fillRect(w - 26, h - boxH - 22, 4, boxH);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px Inter, system-ui, sans-serif';
    ctx.fillText(headline, w - 34, h - 50);
    if (subtitle) {
      ctx.fillStyle = '#b6c2d6';
      ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(subtitle, w - 34, h - 32);
    }
  } else {
    // Lower-third default
    ctx.textAlign = 'left';
    const boxW = Math.min(w * 0.62, 430);
    const boxH = 66;
    const x = 24;
    const y = h - boxH - 26;
    ctx.fillStyle = 'rgba(6, 10, 18, 0.8)';
    ctx.fillRect(x, y, boxW, boxH);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, 5, boxH);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px Inter, system-ui, sans-serif';
    ctx.fillText(headline, x + 16, y + 29);
    if (subtitle) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 11.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(subtitle, x + 16, y + 50);
    }
  }
  ctx.restore();
}

function downloadTextArtifact(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const FEATURE_GROUP_FILTERS: ReadonlyArray<{ id: 'all' | ProVideoFeatureGroup; label: string }> = [
  { id: 'all', label: 'All (200)' },
  { id: 'color-grade', label: 'Color (40)' },
  { id: 'transition', label: 'Transitions (24)' },
  { id: 'speed', label: 'Speed (24)' },
  { id: 'crop', label: 'Crop (24)' },
  { id: 'vfx', label: 'VFX (24)' },
  { id: 'title', label: 'Titles (24)' },
  { id: 'format-recipe', label: 'Formats (20)' },
  { id: 'nle-tool', label: 'NLE (20)' },
];

export function VideoEditorModal({
  isOpen,
  onClose,
  mode = 'modal',
  studioAudioBlob = null,
  studioTrackTitle = 'TRGVC Studio Track',
  onNotify,
}: VideoEditorModalProps) {
  const isDocked = mode === 'docked';
  const [activeTab, setActiveTab] = useState<InspectorTabId>('edit');
  const [assets, setAssets] = useState<UploadedVideoAsset[]>([]);
  const assetsRef = useRef<UploadedVideoAsset[]>([]);
  assetsRef.current = assets;
  const [importProgress, setImportProgress] = useState<MediaBinImportProgress | null>(null);
  const [videoFrameTick, setVideoFrameTick] = useState<number>(0);
  const proxyAutoRecoveringRef = useRef<Set<number>>(new Set());
  const [serverCapabilities, setServerCapabilities] = useState<VideoEditorCapabilities>({
    maxFileSizeGb: PRODUCTION_MAX_FILE_SIZE_GB,
    maxBatchFiles: PRODUCTION_MAX_MULTI_FILES,
    chunkSizeBytes: CHUNKED_INGEST_CHUNK_BYTES,
    freeTempDiskBytes: null,
    supportsLocalZeroCopy: false,
  });
  const [clips, setClips] = useState<VideoClipItem[]>(() => [
    createVideoClip({
      id: 'clip-demo-1',
      name: 'Studio Cinema Reel (Demo)',
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 12,
      colorIndex: 0,
    }),
  ]);
  const [selectedClipId, setSelectedClipId] = useState<string>('clip-demo-1');
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [grade, setGrade] = useState<VideoColorGradeSettings>(() => ({
    ...DEFAULT_VIDEO_COLOR_GRADE,
  }));
  const [transform, setTransform] = useState<VideoTransformSettings>(() => ({
    ...DEFAULT_VIDEO_TRANSFORM,
  }));
  const [titleOverlay, setTitleOverlay] = useState<VideoTitleOverlaySettings>(() => ({
    ...DEFAULT_VIDEO_TITLE_OVERLAY,
  }));
  const [exportOptions, setExportOptions] = useState<VideoEditorExportOptions>(() => ({
    ...DEFAULT_VIDEO_EXPORT_OPTIONS,
  }));

  const [colorCatFilter, setColorCatFilter] = useState<string>('all');
  const [featureSearch, setFeatureSearch] = useState<string>('');
  const [featureGroupFilter, setFeatureGroupFilter] = useState<'all' | ProVideoFeatureGroup>('all');
  const [lastAppliedFeatureId, setLastAppliedFeatureId] = useState<string | null>(null);
  const [toolsCatalogMode, setToolsCatalogMode] = useState<'master500' | 'ultra500' | 'classic200'>(
    'master500'
  );
  const [master500Category, setMaster500Category] = useState<VideoMaster500Category | 'all'>('all');
  const [master500Search, setMaster500Search] = useState<string>('');
  const [lastAppliedMaster500Id, setLastAppliedMaster500Id] = useState<string | null>(null);
  const [pinnedMaster500Ids, setPinnedMaster500Ids] = useState<string[]>([
    've1200-multiclip-editing-2',
    've1200-broll-pip-layers-1',
    've1200-markers-chapters-32',
    've1200-workflow-automation-1',
  ]);
  const [ultra500Category, setUltra500Category] = useState<VideoUltra500Category | 'all'>('all');
  const [ultra500Search, setUltra500Search] = useState<string>('');
  const [lastAppliedUltra500Id, setLastAppliedUltra500Id] = useState<string | null>(null);
  const [pinnedUltra500Ids, setPinnedUltra500Ids] = useState<string[]>([
    've500-playback-preview-opt-27',
    've500-color-grading-lut-33',
    've500-camera-framing-motion-44',
    've500-render-pipeline-opt-47',
  ]);
  const [perfConfig, setPerfConfig] = useState<VideoPreviewPerfConfig>(() => ({
    ...DEFAULT_VIDEO_PREVIEW_PERF,
  }));

  // Pro Multi-Track Timeline & Media Bin State
  const [showMediaBin, setShowMediaBin] = useState<boolean>(true);
  const [selectedClipIds, setSelectedClipIds] = useState<string[]>(['clip-demo-1']);
  const [brollClips, setBrollClips] = useState<BrollOverlayClip[]>([]);
  const [markers, setMarkers] = useState<TimelineMarker[]>([
    { id: 'mk-init-1', timeSec: 0, label: 'Intro', color: '#38bdf8' },
  ]);
  const [inOut, setInOut] = useState<TimelineInOutRange>({ inSec: null, outSec: null });
  const [timelineZoomPct, setTimelineZoomPct] = useState<number>(100);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [toolMode, setToolMode] = useState<TimelineToolMode>('select');
  const [tracks, setTracks] = useState<TimelineTrackState[]>(() =>
    DEFAULT_TIMELINE_TRACKS.map((t) => ({ ...t }))
  );
  const [historyPast, setHistoryPast] = useState<
    Array<{ clips: VideoClipItem[]; brollClips: BrollOverlayClip[]; markers: TimelineMarker[] }>
  >([]);
  const [historyFuture, setHistoryFuture] = useState<
    Array<{ clips: VideoClipItem[]; brollClips: BrollOverlayClip[]; markers: TimelineMarker[] }>
  >([]);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgressLabel, setExportProgressLabel] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const clipCounterRef = useRef<number>(2);
  const lastLoadedUrlRef = useRef<string>('');
  const playheadRef = useRef<number>(0);
  playheadRef.current = playheadSec;

  const showNotice = useCallback(
    (msg: string) => {
      setStatusMessage(msg);
      onNotify?.(msg);
    },
    [onNotify]
  );

  const pushTimelineHistory = useCallback(() => {
    setHistoryPast((prev) => [
      ...prev.slice(-24),
      {
        clips: clips.map((c) => ({ ...c })),
        brollClips: brollClips.map((b) => ({ ...b })),
        markers: markers.map((m) => ({ ...m })),
      },
    ]);
    setHistoryFuture([]);
  }, [brollClips, clips, markers]);

  const handleUndoTimeline = useCallback(() => {
    setHistoryPast((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setHistoryFuture((fut) => [
        {
          clips: clips.map((c) => ({ ...c })),
          brollClips: brollClips.map((b) => ({ ...b })),
          markers: markers.map((m) => ({ ...m })),
        },
        ...fut.slice(0, 24),
      ]);
      setClips(last.clips);
      setBrollClips(last.brollClips);
      setMarkers(last.markers);
      if (last.clips[0]) setSelectedClipId(last.clips[0].id);
      showNotice('Undid last timeline change');
      return prev.slice(0, -1);
    });
  }, [brollClips, clips, markers, showNotice]);

  const handleRedoTimeline = useCallback(() => {
    setHistoryFuture((prev) => {
      if (prev.length === 0) return prev;
      const [next, ...rest] = prev;
      setHistoryPast((past) => [
        ...past.slice(-24),
        {
          clips: clips.map((c) => ({ ...c })),
          brollClips: brollClips.map((b) => ({ ...b })),
          markers: markers.map((m) => ({ ...m })),
        },
      ]);
      setClips(next.clips);
      setBrollClips(next.brollClips);
      setMarkers(next.markers);
      if (next.clips[0]) setSelectedClipId(next.clips[0].id);
      showNotice('Redid timeline change');
      return rest;
    });
  }, [brollClips, clips, markers, showNotice]);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      for (const a of assets) {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      }
    };
  }, [assets]);

  const timelineSlots = useMemo(() => buildTimelineLayout(clips), [clips]);
  const totalDurationSec = useMemo(
    () => computeSequenceTotalDurationSec(clips, brollClips),
    [clips, brollClips]
  );
  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) ?? clips[0] ?? null,
    [clips, selectedClipId]
  );
  const activeFormatSpec = useMemo(
    () => getVideoEditorFormatSpec(exportOptions.formatId),
    [exportOptions.formatId]
  );

  const mediaBinItems = useMemo<MediaBinAssetItem[]>(
    () =>
      assets.map((a, idx) => ({
        id: `up-asset-${idx}`,
        name: a.name,
        sourceKind: 'upload',
        fileIndex: idx,
        durationSec: a.durationSec,
        width: a.width,
        height: a.height,
        codecLabel: a.codecLabel.toUpperCase(),
        sizeBytes: a.sizeBytes,
        ingestMode: a.ingestMode,
        previewUrl: a.previewUrl,
      })),
    [assets]
  );

  // Fetch server production capabilities (1 TB max file size, free temp disk, GPU proxy backend)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void fetch('/api/video-editor/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data === 'object') {
          setServerCapabilities({
            maxFileSizeGb: Number(data.maxFileSizeGb) || PRODUCTION_MAX_FILE_SIZE_GB,
            maxBatchFiles: Number(data.maxBatchFiles) || PRODUCTION_MAX_MULTI_FILES,
            chunkSizeBytes: Number(data.chunkSizeBytes) || CHUNKED_INGEST_CHUNK_BYTES,
            freeTempDiskBytes:
              typeof data.freeTempDiskBytes === 'number' ? data.freeTempDiskBytes : null,
            supportsLocalZeroCopy: Boolean(data.supportsLocalZeroCopy),
          });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const filteredFeatures = useMemo(() => {
    const q = featureSearch.trim().toLowerCase();
    return PRO_VIDEO_200_FEATURES.filter((item) => {
      if (featureGroupFilter !== 'all' && item.group !== featureGroupFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.groupLabel.toLowerCase().includes(q) ||
        String(item.number).includes(q)
      );
    });
  }, [featureSearch, featureGroupFilter]);

  const filteredUltra500Features = useMemo(
    () => filterVideoUltra500Features(ultra500Category, ultra500Search),
    [ultra500Category, ultra500Search]
  );

  const filteredMaster500Features = useMemo(
    () => filterVideoMaster500Features(master500Category, master500Search),
    [master500Category, master500Search]
  );

  const handleApplyMaster500Feature = useCallback(
    (featureId: string) => {
      const result = executeVideoMaster500Feature(featureId, {
        clips,
        selectedClipId: selectedClip?.id ?? selectedClipId,
        selectedClipIds,
        playheadSec,
        brollClips,
        markers,
        inOut,
        timelineZoomPct,
        snapEnabled,
        toolMode,
        tracks,
        grade,
        transform,
        titleOverlay,
        exportOptions,
        perfConfig,
      });
      if (!result.applied) {
        showNotice(result.summary);
        return;
      }
      if (result.nextClips || result.nextBrollClips || result.nextMarkers) {
        pushTimelineHistory();
      }
      if (result.nextClips) setClips(result.nextClips);
      if (result.nextSelectedClipId) {
        setSelectedClipId(result.nextSelectedClipId);
        setSelectedClipIds([result.nextSelectedClipId]);
      }
      if (result.nextSelectedClipIds) setSelectedClipIds(result.nextSelectedClipIds);
      if (typeof result.nextPlayheadSec === 'number') setPlayheadSec(result.nextPlayheadSec);
      if (result.nextBrollClips) setBrollClips(result.nextBrollClips);
      if (result.nextMarkers) setMarkers(result.nextMarkers);
      if (result.nextInOut) setInOut(result.nextInOut);
      if (typeof result.nextTimelineZoomPct === 'number') {
        setTimelineZoomPct(result.nextTimelineZoomPct);
      }
      if (typeof result.nextSnapEnabled === 'boolean') setSnapEnabled(result.nextSnapEnabled);
      if (result.nextToolMode) setToolMode(result.nextToolMode);
      if (result.nextTracks) setTracks(result.nextTracks);
      if (result.nextGrade) setGrade(result.nextGrade);
      if (result.nextTransform) setTransform(result.nextTransform);
      if (result.nextTitleOverlay) setTitleOverlay(result.nextTitleOverlay);
      if (result.nextExportOptions) setExportOptions(result.nextExportOptions);
      if (result.nextPerfConfig) setPerfConfig(result.nextPerfConfig);
      if (result.downloadFile) {
        downloadTextArtifact(
          result.downloadFile.content,
          result.downloadFile.filename,
          result.downloadFile.mime
        );
      }
      setLastAppliedMaster500Id(featureId);
      showNotice(result.summary);
    },
    [
      brollClips,
      clips,
      exportOptions,
      grade,
      inOut,
      markers,
      perfConfig,
      playheadSec,
      pushTimelineHistory,
      selectedClip?.id,
      selectedClipId,
      selectedClipIds,
      showNotice,
      snapEnabled,
      timelineZoomPct,
      titleOverlay,
      toolMode,
      tracks,
      transform,
    ]
  );

  const togglePinMaster500 = useCallback((featureId: string) => {
    setPinnedMaster500Ids((prev) =>
      prev.includes(featureId) ? prev.filter((id) => id !== featureId) : [featureId, ...prev]
    );
  }, []);

  const handleApplyUltra500Feature = useCallback(
    (featureId: string) => {
      const result = executeVideoUltra500Feature(featureId, {
        clips,
        selectedClipId: selectedClip?.id ?? selectedClipId,
        playheadSec,
        grade,
        transform,
        titleOverlay,
        exportOptions,
        perfConfig,
      });
      if (!result.applied) {
        showNotice(result.summary);
        return;
      }
      if (result.nextClips) {
        pushTimelineHistory();
        setClips(result.nextClips);
      }
      if (result.nextSelectedClipId) setSelectedClipId(result.nextSelectedClipId);
      if (typeof result.nextPlayheadSec === 'number') setPlayheadSec(result.nextPlayheadSec);
      if (result.nextGrade) setGrade(result.nextGrade);
      if (result.nextTransform) setTransform(result.nextTransform);
      if (result.nextTitleOverlay) setTitleOverlay(result.nextTitleOverlay);
      if (result.nextExportOptions) setExportOptions(result.nextExportOptions);
      if (result.nextPerfConfig) setPerfConfig(result.nextPerfConfig);
      if (result.downloadFile) {
        downloadTextArtifact(
          result.downloadFile.content,
          result.downloadFile.filename,
          result.downloadFile.mime
        );
      }
      setLastAppliedUltra500Id(featureId);
      showNotice(result.summary);
    },
    [
      clips,
      exportOptions,
      grade,
      perfConfig,
      playheadSec,
      pushTimelineHistory,
      selectedClip?.id,
      selectedClipId,
      showNotice,
      titleOverlay,
      transform,
    ]
  );

  const togglePinUltra500 = useCallback((featureId: string) => {
    setPinnedUltra500Ids((prev) =>
      prev.includes(featureId) ? prev.filter((id) => id !== featureId) : [featureId, ...prev]
    );
  }, []);

  // Keyboard shortcuts for comfortable NLE editing while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedoTimeline();
        else handleUndoTimeline();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'v') {
        setToolMode('select');
      } else if (e.key.toLowerCase() === 'c') {
        setToolMode('razor');
      } else if (e.key.toLowerCase() === 'm') {
        pushTimelineHistory();
        setMarkers((prev) => [
          ...prev,
          {
            id: `mk-${Date.now()}`,
            timeSec: Number(playheadRef.current.toFixed(2)),
            label: `Marker ${prev.length + 1}`,
            color: '#f59e0b',
          },
        ]);
        showNotice(`Added marker at ${playheadRef.current.toFixed(2)}s`);
      } else if (e.key.toLowerCase() === 'i') {
        setInOut((prev) => ({ ...prev, inSec: Number(playheadRef.current.toFixed(2)) }));
      } else if (e.key.toLowerCase() === 'o') {
        setInOut((prev) => ({ ...prev, outSec: Number(playheadRef.current.toFixed(2)) }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedoTimeline, handleUndoTimeline, isOpen, pushTimelineHistory, showNotice]);

  const estimatedSizeMb = useMemo(
    () =>
      estimateTranscodeOutputSizeMb(
        totalDurationSec,
        exportOptions.bitrateMbps,
        activeFormatSpec.supportsAudio
      ),
    [totalDurationSec, exportOptions.bitrateMbps, activeFormatSpec.supportsAudio]
  );

  const cliPreview = useMemo(() => {
    if (!selectedClip) return '';
    return buildVideoEditorCliPreview({
      clip: selectedClip,
      grade,
      transform,
      exportOptions,
    });
  }, [selectedClip, grade, transform, exportOptions]);

  const updateSelectedClip = useCallback(
    (updater: (clip: VideoClipItem) => VideoClipItem) => {
      setClips((prev) =>
        prev.map((c) => (c.id === (selectedClip?.id ?? '') ? updater(c) : c))
      );
    },
    [selectedClip?.id]
  );

  // Playback loop with adaptive FPS pacing (avoids redundant 120Hz React re-renders)
  useEffect(() => {
    if (!isOpen || !isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastCommitTs = lastTs;
    const minFrameMs = 1000 / Math.max(15, perfConfig.previewFpsCap);

    const tick = (now: number) => {
      if (now - lastCommitTs >= minFrameMs) {
        const dt = Math.min(0.15, (now - lastTs) / 1000);
        lastTs = now;
        lastCommitTs = now;
        setPlayheadSec((prev) => {
          const loopStart = inOut.inSec !== null ? inOut.inSec : 0;
          const loopEnd =
            inOut.outSec !== null && inOut.outSec > loopStart + 0.1
              ? Math.min(totalDurationSec, inOut.outSec)
              : totalDurationSec;
          const next = prev + dt;
          if (next >= loopEnd) {
            if (!perfConfig.autoLoopPreview) {
              setIsPlaying(false);
              return loopEnd;
            }
            return loopStart;
          }
          return Number(next.toFixed(3));
        });
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    isOpen,
    isPlaying,
    totalDurationSec,
    inOut.inSec,
    inOut.outSec,
    perfConfig.previewFpsCap,
    perfConfig.autoLoopPreview,
  ]);

  // Program Monitor live compositor rendering (with proxy resolution scaling & filter bypass)
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h } = resolveMonitorCanvasSize(transform.targetAspect);
    const scale = perfConfig.previewScale;
    const backingW = Math.max(96, Math.round(w * scale));
    const backingH = Math.max(96, Math.round(h * scale));
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }

    const active = resolveActiveClipAtTimelineTime(clips, playheadSec);
    const activeClip = active?.slot.clip ?? clips[0];
    const sourceTime = active?.sourceTimeSec ?? 0;

    // Sync hidden <video> element smoothly:
    // - While playing: actually play() the video element instead of thrashing currentTime 60x/sec!
    // - Only seek when paused/scrubbing, switching clips, or when drift exceeds 0.45s.
    const asset =
      activeClip && activeClip.sourceKind === 'upload'
        ? assets[activeClip.fileIndex] ?? null
        : null;
    const vid = videoElRef.current;
    if (asset && vid && asset.previewUrl) {
      if (lastLoadedUrlRef.current !== asset.previewUrl) {
        lastLoadedUrlRef.current = asset.previewUrl;
        vid.src = asset.previewUrl;
        vid.load();
      }

      const desiredRate = Math.max(0.25, Math.min(4, activeClip?.speed || 1));
      if (Math.abs((vid.playbackRate || 1) - desiredRate) > 0.02) {
        try {
          vid.playbackRate = desiredRate;
        } catch {
          // ignore unsupported rate
        }
      }
      const shouldMute = Boolean(activeClip?.muted || activeClip?.volumePct === 0);
      vid.muted = shouldMute;
      if (!shouldMute && activeClip) {
        vid.volume = Math.max(0, Math.min(1, activeClip.volumePct / 100));
      }

      const driftSec = Math.abs((vid.currentTime || 0) - sourceTime);
      const allowedDrift = isPlaying ? Math.max(0.45, perfConfig.seekThresholdSec * 3) : Math.max(0.06, perfConfig.seekThresholdSec);

      if (driftSec > allowedDrift && vid.readyState >= 1 && !vid.seeking) {
        try {
          if (!isPlaying && perfConfig.fastSeekEnabled && typeof vid.fastSeek === 'function') {
            vid.fastSeek(sourceTime);
          } else {
            vid.currentTime = sourceTime;
          }
        } catch {
          // ignore seek errors before metadata
        }
      }

      if (isPlaying) {
        if (vid.paused && vid.readyState >= 2) {
          void vid.play().catch(() => {
            // Autoplay policy fallback: mute and play video frames cleanly
            vid.muted = true;
            void vid.play().catch(() => undefined);
          });
        }
      } else if (!vid.paused) {
        vid.pause();
      }
    } else if (vid && !vid.paused) {
      vid.pause();
    }

    const drawFrame = () => {
      ctx.save();
      ctx.setTransform(backingW / w, 0, 0, backingH / h, 0, 0);
      ctx.fillStyle = '#05070b';
      ctx.fillRect(0, 0, w, h);

      // Apply live CSS filter (or bypass for zero-overhead raw preview)
      ctx.filter = perfConfig.bypassColorPreview
        ? 'none'
        : buildLiveCanvasFilterString(
            grade,
            perfConfig.bypassVfxPreview ? 'vfx-none' : activeClip?.vfxId
          );

      // Apply transform (rotate, flip, zoom, pan)
      ctx.translate(w * 0.5, h * 0.5);
      if (transform.rotateDeg !== 0) {
        ctx.rotate((transform.rotateDeg * Math.PI) / 180);
      }
      const zoomScale = Math.max(1, transform.zoomPct / 100);
      ctx.scale(
        (transform.flipHorizontal ? -1 : 1) * zoomScale,
        (transform.flipVertical ? -1 : 1) * zoomScale
      );
      ctx.translate(-(transform.panX / 100) * w * 0.5, -(transform.panY / 100) * h * 0.5);

      const v1Visible = tracks.find((t) => t.id === 'v1')?.visible ?? true;
      const v2Visible = tracks.find((t) => t.id === 'v2')?.visible ?? true;
      const t1Visible = tracks.find((t) => t.id === 't1')?.visible ?? true;

      if (v1Visible) {
        if (asset && vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          const srcAspect = vid.videoWidth / vid.videoHeight;
          const dstAspect = w / h;
          let drawW = w;
          let drawH = h;
          if (transform.fitMode === 'contain') {
            if (srcAspect > dstAspect) {
              drawH = w / srcAspect;
            } else {
              drawW = h * srcAspect;
            }
          } else {
            if (srcAspect > dstAspect) {
              drawW = h * srcAspect;
            } else {
              drawH = w / srcAspect;
            }
          }
          ctx.drawImage(vid, -drawW / 2, -drawH / 2, drawW, drawH);
        } else {
          ctx.translate(-w * 0.5, -h * 0.5);
          drawProceduralDemoFrame(ctx, w, h, sourceTime, active?.slot.index ?? 0);
        }
      }
      ctx.restore();

      ctx.save();
      ctx.setTransform(backingW / w, 0, 0, backingH / h, 0, 0);

      // Track V2 B-Roll / Picture-in-Picture / Split-Screen live compositor
      if (v2Visible && brollClips.length > 0) {
        const activeOv = resolveActiveOverlayAtTime(brollClips, playheadSec);
        if (activeOv) {
          const rect = computeOverlayRect(
            activeOv.clip.layout,
            w,
            h,
            activeOv.clip.scalePct
          );
          ctx.save();
          ctx.globalAlpha = Math.max(0.1, Math.min(1, activeOv.clip.opacityPct / 100));
          ctx.beginPath();
          ctx.rect(rect.x, rect.y, rect.w, rect.h);
          ctx.clip();
          ctx.translate(rect.x, rect.y);
          drawProceduralDemoFrame(ctx, rect.w, rect.h, activeOv.localTimeSec + 3.2, 3);
          ctx.restore();

          if (activeOv.clip.layout !== 'full-blend') {
            ctx.save();
            ctx.strokeStyle = 'rgba(168, 85, 247, 0.85)';
            ctx.lineWidth = 2;
            ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
            ctx.fillRect(rect.x + 6, rect.y + 6, Math.min(rect.w - 12, 132), 18);
            ctx.fillStyle = '#e9d5ff';
            ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
            ctx.fillText(`V2 · ${activeOv.clip.name.slice(0, 18)}`, rect.x + 11, rect.y + 18);
            ctx.restore();
          }
        }
      }

      // VFX & Vignette overlay (unfiltered, optional bypass for performance)
      if (!perfConfig.bypassVfxPreview) {
        drawVfxOverlay(ctx, w, h, activeClip?.vfxId ?? 'vfx-none', grade.vignette, playheadSec);
      }

      // Fade In / Fade Out black opacity envelope
      if (activeClip && active) {
        let fadeAlpha = 0;
        if (activeClip.fadeInSec > 0.05 && active.localOffsetSec < activeClip.fadeInSec) {
          fadeAlpha = Math.max(fadeAlpha, 1 - active.localOffsetSec / activeClip.fadeInSec);
        }
        const remain = active.slot.effectiveDurationSec - active.localOffsetSec;
        if (activeClip.fadeOutSec > 0.05 && remain < activeClip.fadeOutSec) {
          fadeAlpha = Math.max(fadeAlpha, 1 - remain / activeClip.fadeOutSec);
        }
        if (fadeAlpha > 0.01) {
          ctx.fillStyle = `rgba(0,0,0,${Math.min(1, fadeAlpha)})`;
          ctx.fillRect(0, 0, w, h);
        }
      }

      const hideHudForPlayback = isPlaying && perfConfig.skipOverlaysDuringPlay;

      // Title / Lower-third overlay (Track T1)
      if (!hideHudForPlayback && t1Visible) {
        drawTitleOverlay(ctx, w, h, titleOverlay);
      }

      // Broadcast Action/Title Safe Guides
      if (!hideHudForPlayback && titleOverlay.showSafeGuides) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(49, 168, 255, 0.72)';
        ctx.lineWidth = 1;
        ctx.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        ctx.strokeRect(w * 0.1, h * 0.1, w * 0.8, h * 0.8);
        ctx.restore();
      }

      // SMPTE Timecode Burn-In
      if (!hideHudForPlayback && titleOverlay.showTimecodeBurnIn) {
        const tc = computeSmpteFromSec(playheadSec, exportOptions.fps);
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillRect(w * 0.5 - 66, 12, 132, 24);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tc, w * 0.5, 29);
        ctx.restore();
      }

      ctx.restore();
    };

    drawFrame();
  }, [
    isOpen,
    isPlaying,
    clips,
    brollClips,
    tracks,
    assets,
    playheadSec,
    grade,
    transform,
    titleOverlay,
    exportOptions.fps,
    perfConfig,
    videoFrameTick,
  ]);

  // Streams a video file in 8 MB chunks directly to disk (bypasses 32 MB proxy limits & supports 200 MB - 1 TB)
  // and builds a universal 8-bit H.264/AAC Range-streamed edit proxy for 2K/4K HEVC/H.265, 10-bit, ProRes & RAW.
  const uploadFileInChunksAndBuildProxy = async (
    file: File,
    fileIdx: number,
    totalFiles: number,
    forceProxy = true
  ): Promise<{
    mediaId: string;
    probe: {
      durationSec: number;
      width: number;
      height: number;
      fps: number;
      videoCodec: string | null;
      formatName: string;
    };
    proxyReady: boolean;
    proxyUrl: string | null;
    streamUrl: string;
  }> => {
    const chunkBytes = serverCapabilities.chunkSizeBytes || CHUNKED_INGEST_CHUNK_BYTES;
    const totalChunks = Math.max(1, Math.ceil(file.size / chunkBytes));

    setImportProgress({
      fileName: file.name,
      currentFile: fileIdx + 1,
      totalFiles,
      percent: 4,
      stage: `Initializing ${formatMediaFileSize(file.size)} stream...`,
    });

    const initResp = await fetch('/api/video-editor/media/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        sizeBytes: file.size,
        mimeType: file.type,
      }),
    });
    if (!initResp.ok) {
      const errData = (await initResp.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || `Chunked upload init failed (HTTP ${initResp.status})`);
    }
    const { mediaId } = (await initResp.json()) as { mediaId: string };

    for (let c = 0; c < totalChunks; c++) {
      const start = c * chunkBytes;
      const end = Math.min(file.size, start + chunkBytes);
      const sliceBlob = file.slice(start, end);

      let uploaded = false;
      let lastErr = '';
      for (let attempt = 0; attempt < 3; attempt++) {
        const chunkResp = await fetch(`/api/video-editor/media/${mediaId}/chunk`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Chunk-Offset': String(start),
            'X-Chunk-Index': String(c),
          },
          body: sliceBlob,
        });
        if (chunkResp.ok) {
          uploaded = true;
          break;
        }
        const errPayload = (await chunkResp.json().catch(() => ({}))) as { error?: string };
        lastErr = errPayload.error || `HTTP ${chunkResp.status}`;
      }
      if (!uploaded) {
        throw new Error(`Chunk ${c + 1}/${totalChunks} upload failed: ${lastErr}`);
      }

      const pct = Math.min(82, Math.round(((c + 1) / totalChunks) * 80) + 2);
      setImportProgress({
        fileName: file.name,
        currentFile: fileIdx + 1,
        totalFiles,
        percent: pct,
        stage: `Streaming chunk ${c + 1}/${totalChunks} (${formatMediaFileSize(end)} / ${formatMediaFileSize(file.size)})`,
      });
    }

    setImportProgress({
      fileName: file.name,
      currentFile: fileIdx + 1,
      totalFiles,
      percent: 88,
      stage: 'Building smooth H.264/AAC edit proxy for 2K/HEVC/RAW playback...',
    });

    const completeResp = await fetch(`/api/video-editor/media/${mediaId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceProxy }),
    });
    if (!completeResp.ok) {
      const errPayload = (await completeResp.json().catch(() => ({}))) as { error?: string };
      throw new Error(errPayload.error || `Proxy generation failed (HTTP ${completeResp.status})`);
    }
    const result = (await completeResp.json()) as {
      mediaId: string;
      probe: {
        durationSec: number;
        width: number;
        height: number;
        fps: number;
        videoCodec: string | null;
        formatName: string;
      };
      proxyReady: boolean;
      proxyUrl: string | null;
      streamUrl: string;
    };

    setImportProgress({
      fileName: file.name,
      currentFile: fileIdx + 1,
      totalFiles,
      percent: 100,
      stage: result.proxyReady ? 'H.264 edit proxy ready!' : 'Media stream ready!',
    });

    return result;
  };

  // Register a native Desktop local disk path (ZERO-COPY for 70-80 GB - 1 TB raw camera masters!)
  const handleImportDesktopLocalPath = async (
    picked: { name: string; path: string; sizeBytes: number },
    fileIdx: number,
    totalFiles: number
  ) => {
    setImportProgress({
      fileName: picked.name,
      currentFile: fileIdx + 1,
      totalFiles,
      percent: 25,
      stage: `Zero-copy registering ${formatMediaFileSize(picked.sizeBytes)} from local disk...`,
    });
    const resp = await fetch('/api/video-editor/media/register-local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath: picked.path }),
    });
    if (!resp.ok) {
      const errData = (await resp.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || `Zero-copy local import failed (HTTP ${resp.status})`);
    }
    const data = (await resp.json()) as {
      mediaId: string;
      sizeBytes: number;
      probe: {
        durationSec: number;
        width: number;
        height: number;
        fps: number;
        videoCodec: string | null;
        formatName: string;
      };
      proxyReady: boolean;
      proxyUrl: string | null;
      streamUrl: string;
    };

    const nextAssetIndex = assetsRef.current.length;
    const durationSec = Math.max(0.5, Number(data.probe?.durationSec) || 12);
    const width = Number(data.probe?.width) || 1920;
    const height = Number(data.probe?.height) || 1080;
    const fps = Number(data.probe?.fps) || 30;
    const codecLabel = data.probe?.videoCodec || data.probe?.formatName || 'video';
    const previewUrl = data.proxyReady && data.proxyUrl ? data.proxyUrl : data.streamUrl;

    const newAsset: UploadedVideoAsset = {
      file: null,
      previewUrl,
      name: picked.name,
      sizeBytes: data.sizeBytes || picked.sizeBytes,
      durationSec,
      width,
      height,
      fps,
      codecLabel,
      serverMediaId: data.mediaId,
      localFilePath: picked.path,
      ingestMode: data.proxyReady ? 'proxy' : 'desktop-zero-copy',
      isProxyActive: data.proxyReady,
    };

    assetsRef.current = [...assetsRef.current, newAsset];
    setAssets(assetsRef.current);

    const newClipId = `clip-up-${clipCounterRef.current++}`;
    const newClip = createVideoClip({
      id: newClipId,
      name: picked.name,
      sourceKind: 'upload',
      fileIndex: nextAssetIndex,
      durationSec,
      colorIndex: nextAssetIndex + 1,
    });

    setClips((prev) => {
      if (prev.length === 1 && prev[0].sourceKind === 'demo') {
        return [newClip];
      }
      return [...prev, newClip];
    });
    setSelectedClipId(newClipId);
    setPlayheadSec(0);
    setVideoFrameTick((t) => t + 1);
    showNotice(
      `Zero-Copy Imported ${picked.name} (${formatMediaFileSize(newAsset.sizeBytes)} · ${width}×${height} · ${codecLabel.toUpperCase()}${data.proxyReady ? ' → H.264 Proxy' : ''})`
    );
  };

  // Manual or automatic H.264 proxy build for an already-imported asset (e.g., if browser decode fails on HEVC)
  const handleBuildProxyForAssetIndex = async (assetIndex: number) => {
    const target = assetsRef.current[assetIndex];
    if (!target || target.isProxyActive || proxyAutoRecoveringRef.current.has(assetIndex)) return;
    proxyAutoRecoveringRef.current.add(assetIndex);
    setIsImporting(true);
    try {
      let proxyUrl: string | null = null;
      let serverMediaId = target.serverMediaId ?? null;
      let probeMeta: {
        durationSec?: number;
        width?: number;
        height?: number;
        fps?: number;
        videoCodec?: string | null;
      } = {};

      if (target.localFilePath && serverCapabilities.supportsLocalZeroCopy) {
        const resp = await fetch('/api/video-editor/media/register-local', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filePath: target.localFilePath, forceProxy: true }),
        });
        if (!resp.ok) {
          const err = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'Local proxy build failed.');
        }
        const data = (await resp.json()) as {
          mediaId: string;
          proxyReady: boolean;
          proxyUrl: string | null;
          probe?: typeof probeMeta;
        };
        serverMediaId = data.mediaId;
        proxyUrl = data.proxyReady ? data.proxyUrl : null;
        probeMeta = data.probe ?? {};
      } else if (target.file) {
        const res = await uploadFileInChunksAndBuildProxy(target.file, 0, 1, true);
        serverMediaId = res.mediaId;
        proxyUrl = res.proxyReady ? res.proxyUrl : res.streamUrl;
        probeMeta = res.probe;
      }

      if (proxyUrl) {
        const updated = assetsRef.current.map((a, idx) =>
          idx === assetIndex
            ? {
                ...a,
                previewUrl: proxyUrl as string,
                serverMediaId,
                durationSec: Math.max(0.5, Number(probeMeta.durationSec) || a.durationSec),
                width: Number(probeMeta.width) || a.width,
                height: Number(probeMeta.height) || a.height,
                fps: Number(probeMeta.fps) || a.fps,
                codecLabel: probeMeta.videoCodec || a.codecLabel,
                ingestMode: 'proxy' as const,
                isProxyActive: true,
              }
            : a
        );
        assetsRef.current = updated;
        setAssets(updated);
        if (probeMeta.durationSec && probeMeta.durationSec > 0.5) {
          const dur = Number(probeMeta.durationSec);
          setClips((prev) =>
            prev.map((c) =>
              c.sourceKind === 'upload' && c.fileIndex === assetIndex
                ? { ...c, sourceDurationSec: dur, trimEndSec: Math.min(dur, Math.max(c.trimEndSec, dur)) }
                : c
            )
          );
        }
        lastLoadedUrlRef.current = '';
        setVideoFrameTick((t) => t + 1);
        showNotice(`Smooth H.264 edit proxy ready for ${target.name} — press Play to preview.`);
      }
    } catch (err) {
      showNotice(
        err instanceof Error
          ? `Proxy build failed for ${target.name}: ${err.message}`
          : `Could not build proxy for ${target.name}.`
      );
    } finally {
      proxyAutoRecoveringRef.current.delete(assetIndex);
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  // Production Multi-Format Video Import (200 MB 2K HEVC/H.265 up to 70-80 GB+ / 1 TB RAW)
  const handleImportVideoFile = async (file: File, fileIdx = 0, totalFiles = 1) => {
    if (file.size > PRODUCTION_MAX_FILE_SIZE_BYTES) {
      showNotice(
        `${file.name} (${formatMediaFileSize(file.size)}) exceeds the ${PRODUCTION_MAX_FILE_SIZE_GB} GB (1 TB) limit.`
      );
      return;
    }

    setStatusMessage(`Inspecting ${file.name} (${formatMediaFileSize(file.size)})...`);
    setImportProgress({
      fileName: file.name,
      currentFile: fileIdx + 1,
      totalFiles,
      percent: 10,
      stage: `Inspecting container & codec header (${formatMediaFileSize(file.size)})...`,
    });

    try {
      // 1. Check if Electron Desktop can resolve a zero-copy disk path for dropped File
      const bridge = getVexoraDesktopBridge();
      const localPath = bridge?.getPathForFile?.(file) || '';
      if (localPath && serverCapabilities.supportsLocalZeroCopy) {
        await handleImportDesktopLocalPath(
          { name: file.name, path: localPath, sizeBytes: file.size },
          fileIdx,
          totalFiles
        );
        return;
      }

      // 2. Zero-RAM client header inspection (reads <= 4 MB even for an 80 GB raw file!)
      const headerInfo = await inspectLocalFileHeader(file);

      // 3. Fast zero-copy local browser <video> decode check (catches HEVC black screen / videoWidth === 0!)
      let previewUrl = URL.createObjectURL(file);
      const localProbe = await probeBrowserLocalVideoDecode(previewUrl, 3200);

      // 4. Select optimal production ingest plan (direct / chunked H.264 proxy / large-file safe import)
      const plan = planMediaIngestStrategy({
        fileSizeBytes: file.size,
        headerInfo,
        browserCanDecodeVideo: localProbe.canDecodeVideo,
        isNativeDesktop: Boolean(bridge?.isNativeDesktop),
        hasLocalPath: Boolean(localPath),
        serverFreeDiskBytes: serverCapabilities.freeTempDiskBytes,
        chunkBytes: serverCapabilities.chunkSizeBytes,
      });

      let durationSec = localProbe.durationSec > 0.2 ? localProbe.durationSec : 12;
      let width = localProbe.width > 0 ? localProbe.width : 1920;
      let height = localProbe.height > 0 ? localProbe.height : 1080;
      let fps = 30;
      let codecLabel = headerInfo.codecDisplayLabel;
      let serverMediaId: string | null = null;
      let ingestMode: UploadedVideoAsset['ingestMode'] = 'direct';
      let isProxyActive = false;

      if (plan.strategy === 'chunked-proxy') {
        setStatusMessage(
          `Transcoding ${file.name} (${headerInfo.codecDisplayLabel}) into smooth H.264 edit proxy...`
        );
        const streamed = await uploadFileInChunksAndBuildProxy(file, fileIdx, totalFiles, true);
        serverMediaId = streamed.mediaId;
        durationSec = Math.max(0.5, Number(streamed.probe.durationSec) || durationSec);
        width = Number(streamed.probe.width) || width;
        height = Number(streamed.probe.height) || height;
        fps = Number(streamed.probe.fps) || 30;
        codecLabel = streamed.probe.videoCodec || headerInfo.codecDisplayLabel;
        if (streamed.proxyReady && streamed.proxyUrl) {
          URL.revokeObjectURL(previewUrl);
          previewUrl = streamed.proxyUrl;
          ingestMode = 'proxy';
          isProxyActive = true;
        }
      } else if (plan.strategy === 'local-metadata-only') {
        ingestMode = 'metadata-only';
      }

      const nextAssetIndex = assetsRef.current.length;
      const newAsset: UploadedVideoAsset = {
        file,
        previewUrl,
        name: file.name,
        sizeBytes: file.size,
        durationSec,
        width,
        height,
        fps,
        codecLabel,
        serverMediaId,
        localFilePath: localPath || null,
        ingestMode,
        isProxyActive,
      };

      assetsRef.current = [...assetsRef.current, newAsset];
      setAssets(assetsRef.current);

      const newClipId = `clip-up-${clipCounterRef.current++}`;
      const newClip = createVideoClip({
        id: newClipId,
        name: file.name,
        sourceKind: 'upload',
        fileIndex: nextAssetIndex,
        durationSec,
        colorIndex: nextAssetIndex + 1,
      });

      setClips((prev) => {
        if (prev.length === 1 && prev[0].sourceKind === 'demo') {
          return [newClip];
        }
        return [...prev, newClip];
      });
      setSelectedClipId(newClipId);
      setPlayheadSec(0);
      setVideoFrameTick((t) => t + 1);

      if (ingestMode === 'metadata-only') {
        showNotice(plan.reason);
      } else {
        showNotice(
          `Imported ${file.name} (${formatMediaFileSize(file.size)} · ${width}×${height} · ${codecLabel.toUpperCase()}${isProxyActive ? ' → H.264 Proxy' : ''})`
        );
      }
    } catch (err) {
      showNotice(
        err instanceof Error ? `Import failed (${file.name}): ${err.message}` : `Could not import ${file.name}.`
      );
    }
  };

  const handleImportMultipleVideoFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).slice(0, PRODUCTION_MAX_MULTI_FILES);
    if (files.length === 0) return;
    pushTimelineHistory();
    setIsImporting(true);
    try {
      for (let i = 0; i < files.length; i++) {
        await handleImportVideoFile(files[i], i, files.length);
      }
      if (files.length > 1) {
        showNotice(`Imported ${files.length} videos into Media Bin & Track V1`);
      }
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  // Trigger native Desktop zero-copy multi-file dialog when running in Electron, or standard web picker
  const handleTriggerVideoImport = async () => {
    const bridge = getVexoraDesktopBridge();
    if (bridge?.openMediaFilesDialog && serverCapabilities.supportsLocalZeroCopy) {
      try {
        const picked = await bridge.openMediaFilesDialog();
        if (picked.canceled || !picked.files.length) return;
        pushTimelineHistory();
        setIsImporting(true);
        try {
          for (let i = 0; i < picked.files.length; i++) {
            await handleImportDesktopLocalPath(picked.files[i], i, picked.files.length);
          }
          if (picked.files.length > 1) {
            showNotice(`Zero-Copy imported ${picked.files.length} production files into Media Bin`);
          }
        } finally {
          setIsImporting(false);
          setImportProgress(null);
        }
        return;
      } catch {
        // Fall through to standard file input
      }
    }
    fileInputRef.current?.click();
  };

  const handleAppendMediaBinToV1 = (item: MediaBinAssetItem) => {
    pushTimelineHistory();
    const id = `clip-bin-${clipCounterRef.current++}`;
    const nextClip = createVideoClip({
      id,
      name: item.name,
      sourceKind: item.sourceKind,
      fileIndex: item.fileIndex,
      durationSec: item.durationSec,
      colorIndex: clips.length,
    });
    setClips((prev) => [...prev, nextClip]);
    setSelectedClipId(id);
    setSelectedClipIds([id]);
    showNotice(`Added "${item.name}" to Main Video Track V1`);
  };

  const handleAddMediaBinToV2 = (item: MediaBinAssetItem) => {
    pushTimelineHistory();
    const id = `broll-${Date.now()}-${brollClips.length}`;
    const newOverlay: BrollOverlayClip = {
      id,
      name: item.name,
      sourceKind: item.sourceKind,
      fileIndex: item.fileIndex,
      startSec: Number(playheadSec.toFixed(2)),
      durationSec: Math.min(8, Math.max(2, item.durationSec)),
      layout: 'pip-br',
      opacityPct: 96,
      scalePct: 34,
      colorTag: '#a855f7',
    };
    setBrollClips((prev) => [...prev, newOverlay]);
    showNotice(`Added "${item.name}" as Picture-in-Picture on Track V2`);
  };

  const handleAddDemoClip = () => {
    pushTimelineHistory();
    const id = `clip-demo-${clipCounterRef.current++}`;
    const nextClip = createVideoClip({
      id,
      name: `Studio Reel #${clipCounterRef.current - 1}`,
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 8,
      colorIndex: clips.length,
    });
    setClips((prev) => [...prev, nextClip]);
    setSelectedClipId(id);
    setSelectedClipIds([id]);
    showNotice(`Added ${nextClip.name} to timeline`);
  };

  const runNleAction = useCallback(
    (actionId: VideoNleActionId) => {
      switch (actionId) {
        case 'nle-split-playhead': {
          const splitTime =
            playheadRef.current > 0.3 && playheadRef.current < totalDurationSec - 0.3
              ? playheadRef.current
              : totalDurationSec * 0.5;
          const nextId = `clip-split-${clipCounterRef.current++}`;
          const res = splitVideoClipAtTimelineTime(clips, splitTime, nextId);
          if (res.createdClipId) {
            setClips(res.clips);
            setSelectedClipId(res.createdClipId);
            showNotice(`Split clip cleanly at ${computeSmpteFromSec(splitTime, exportOptions.fps)}`);
          } else {
            showNotice('Move playhead at least 0.25s inside a clip to split.');
          }
          break;
        }
        case 'nle-duplicate-clip': {
          if (!selectedClip) return;
          const nextId = `clip-dup-${clipCounterRef.current++}`;
          setClips((prev) => duplicateVideoClip(prev, selectedClip.id, nextId));
          setSelectedClipId(nextId);
          showNotice(`Duplicated "${selectedClip.name}"`);
          break;
        }
        case 'nle-reverse-clip': {
          updateSelectedClip((c) => ({ ...c, reversed: !c.reversed }));
          showNotice('Toggled Reverse clip playback');
          break;
        }
        case 'nle-move-left': {
          if (!selectedClip) return;
          setClips((prev) => reorderVideoClip(prev, selectedClip.id, -1));
          showNotice('Moved clip earlier in sequence');
          break;
        }
        case 'nle-move-right': {
          if (!selectedClip) return;
          setClips((prev) => reorderVideoClip(prev, selectedClip.id, 1));
          showNotice('Moved clip later in sequence');
          break;
        }
        case 'nle-trim-head': {
          const active = resolveActiveClipAtTimelineTime(clips, playheadRef.current);
          if (!active) return;
          const nextIn = Math.min(active.slot.clip.trimEndSec - 0.5, active.sourceTimeSec);
          setClips((prev) =>
            prev.map((c) =>
              c.id === active.slot.clip.id ? { ...c, trimStartSec: Number(nextIn.toFixed(2)) } : c
            )
          );
          showNotice(`Trimmed In-point to ${nextIn.toFixed(2)}s`);
          break;
        }
        case 'nle-trim-tail': {
          const active = resolveActiveClipAtTimelineTime(clips, playheadRef.current);
          if (!active) return;
          const nextOut = Math.max(active.slot.clip.trimStartSec + 0.5, active.sourceTimeSec);
          setClips((prev) =>
            prev.map((c) =>
              c.id === active.slot.clip.id ? { ...c, trimEndSec: Number(nextOut.toFixed(2)) } : c
            )
          );
          showNotice(`Trimmed Out-point to ${nextOut.toFixed(2)}s`);
          break;
        }
        case 'nle-reset-trim': {
          updateSelectedClip((c) => ({
            ...c,
            trimStartSec: 0,
            trimEndSec: c.sourceDurationSec,
          }));
          showNotice('Restored full clip trim bounds');
          break;
        }
        case 'nle-fade-in-out': {
          updateSelectedClip((c) => ({ ...c, fadeInSec: 0.8, fadeOutSec: 0.8 }));
          showNotice('Applied 0.8s smooth entrance & exit fades');
          break;
        }
        case 'nle-mute-toggle': {
          updateSelectedClip((c) => ({ ...c, muted: !c.muted }));
          showNotice('Toggled clip audio mute');
          break;
        }
        case 'nle-normalize-vol': {
          setClips((prev) => prev.map((c) => ({ ...c, volumePct: 100, muted: false })));
          showNotice('Normalized all timeline clips to 100% unity volume');
          break;
        }
        case 'nle-sync-studio-audio': {
          setExportOptions((prev) => ({
            ...prev,
            replaceWithStudioAudio: !prev.replaceWithStudioAudio,
          }));
          showNotice('Toggled VEXORA Studio audio track replacement');
          break;
        }
        case 'nle-timecode-burn': {
          setTitleOverlay((prev) => ({ ...prev, showTimecodeBurnIn: !prev.showTimecodeBurnIn }));
          showNotice('Toggled SMPTE Timecode burn-in');
          break;
        }
        case 'nle-safe-guides': {
          setTitleOverlay((prev) => ({ ...prev, showSafeGuides: !prev.showSafeGuides }));
          showNotice('Toggled Broadcast Action/Title Safe Guides');
          break;
        }
        case 'nle-deinterlace-toggle': {
          setExportOptions((prev) => ({ ...prev, deinterlace: !prev.deinterlace }));
          showNotice('Toggled YADIF broadcast deinterlace');
          break;
        }
        case 'nle-denoise-toggle': {
          setExportOptions((prev) => ({ ...prev, denoise: !prev.denoise }));
          showNotice('Toggled HQDN3D video noise reduction');
          break;
        }
        case 'nle-stabilize-guard': {
          setExportOptions((prev) => ({ ...prev, stabilizeGuard: !prev.stabilizeGuard }));
          showNotice('Toggled 6% edge overscan stabilization guard');
          break;
        }
        case 'nle-export-edl': {
          const edl = exportVideoTimelineAsEdl(clips, studioTrackTitle, exportOptions.fps);
          downloadTextArtifact(edl, 'vexora-video-sequence.edl', 'text/plain;charset=utf-8');
          showNotice('Downloaded CMX 3600 .EDL edit list');
          break;
        }
        case 'nle-export-fcpxml': {
          const xml = exportVideoTimelineAsFcpxml(
            clips,
            studioTrackTitle,
            exportOptions.width,
            exportOptions.height,
            exportOptions.fps
          );
          downloadTextArtifact(xml, 'vexora-video-sequence.fcpxml', 'application/xml;charset=utf-8');
          showNotice('Downloaded DaVinci / Final Cut .FCPXML timeline');
          break;
        }
        case 'nle-copy-ffmpeg': {
          if (cliPreview && navigator.clipboard?.writeText) {
            void navigator.clipboard.writeText(cliPreview);
          }
          showNotice('Copied multi-format FFmpeg CLI command');
          break;
        }
      }
    },
    [
      clips,
      selectedClip,
      totalDurationSec,
      exportOptions.fps,
      exportOptions.width,
      exportOptions.height,
      studioTrackTitle,
      cliPreview,
      updateSelectedClip,
      showNotice,
    ]
  );

  // Execute ANY of the 200 features with one click
  const applyProFeature = useCallback(
    (item: ProVideoFeatureItem) => {
      setLastAppliedFeatureId(item.id);
      switch (item.group) {
        case 'color-grade': {
          const preset = VIDEO_COLOR_GRADE_PRESETS.find((p) => p.id === item.refId);
          if (preset) {
            setGrade({ ...DEFAULT_VIDEO_COLOR_GRADE, ...preset.patch, presetId: preset.id });
            showNotice(`Applied Color Grade #${item.number}: ${preset.name}`);
          }
          break;
        }
        case 'transition': {
          const tr = VIDEO_TRANSITION_PRESETS.find((t) => t.id === item.refId);
          if (tr) {
            updateSelectedClip((c) => ({ ...c, transitionInId: tr.id }));
            showNotice(`Applied Transition #${item.number}: ${tr.name}`);
          }
          break;
        }
        case 'speed': {
          const sp = VIDEO_SPEED_PRESETS.find((s) => s.id === item.refId);
          if (sp) {
            updateSelectedClip((c) => ({
              ...c,
              speed: sp.speed,
              reversed: Boolean(sp.reversed),
            }));
            showNotice(`Applied Speed Preset #${item.number}: ${sp.name}`);
          }
          break;
        }
        case 'crop': {
          const cr = VIDEO_CROP_PRESETS.find((c) => c.id === item.refId);
          if (cr) {
            setTransform((prev) => ({
              ...prev,
              cropPresetId: cr.id,
              targetAspect: cr.targetAspect,
              zoomPct: cr.zoomPct,
              panX: cr.panX,
              panY: cr.panY,
              rotateDeg: cr.rotateDeg,
              flipHorizontal: cr.flipHorizontal,
              flipVertical: cr.flipVertical,
              fitMode: cr.fitMode,
            }));
            showNotice(`Applied Crop/Reframe #${item.number}: ${cr.name}`);
          }
          break;
        }
        case 'vfx': {
          const vf = VIDEO_VFX_PRESETS.find((v) => v.id === item.refId);
          if (vf) {
            updateSelectedClip((c) => ({ ...c, vfxId: vf.id }));
            showNotice(`Applied Video VFX #${item.number}: ${vf.name}`);
          }
          break;
        }
        case 'title': {
          const tt = VIDEO_TITLE_TEMPLATES.find((t) => t.id === item.refId);
          if (tt) {
            setTitleOverlay((prev) => ({
              ...prev,
              enabled: true,
              templateId: tt.id,
              position: tt.position,
              accentColor: tt.accentColor,
              headline: tt.headlineDefault,
              subtitle: tt.subtitleDefault,
            }));
            showNotice(`Applied Title Template #${item.number}: ${tt.name}`);
          }
          break;
        }
        case 'format-recipe': {
          const rec = VIDEO_TRANSCODE_RECIPES.find((r) => r.id === item.refId);
          if (rec) {
            setExportOptions((prev) => ({
              ...prev,
              formatId: rec.formatId,
              width: rec.width,
              height: rec.height,
              fps: rec.fps,
              bitrateMbps: rec.bitrateMbps,
            }));
            setTransform((prev) => ({ ...prev, targetAspect: rec.targetAspect }));
            showNotice(`Loaded Delivery Recipe #${item.number}: ${rec.name}`);
          }
          break;
        }
        case 'nle-tool': {
          runNleAction(item.refId as VideoNleActionId);
          break;
        }
      }
    },
    [updateSelectedClip, runNleAction, showNotice]
  );

  // Record a real 3-second WebM source from the procedural demo canvas when exporting without an uploaded file
  const captureProceduralDemoBlob = async (): Promise<Blob> => {
    const off = document.createElement('canvas');
    off.width = 960;
    off.height = 540;
    const ctx = off.getContext('2d');
    if (!ctx) throw new Error('2D Canvas unavailable for demo reel capture.');

    const stream = off.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const done = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    });

    recorder.start(100);
    const captureSec = Math.min(4, Math.max(1.5, totalDurationSec));
    const totalFrames = Math.round(captureSec * 30);
    for (let f = 0; f < totalFrames; f++) {
      drawProceduralDemoFrame(ctx, off.width, off.height, f / 30, 0);
      await new Promise((r) => window.setTimeout(r, 25));
    }
    recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    return done;
  };

  // Real server-side FFmpeg multi-format export
  const handleRealMultiFormatExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportProgressLabel(`Preparing ${activeFormatSpec.shortLabel} render...`);
    try {
      const fd = new FormData();
      let exportClips = clips;

      const mediaIds: Array<string | null> = [];
      if (assets.length > 0) {
        for (const asset of assets) {
          if (asset.serverMediaId) {
            // Reuse already-staged or zero-copy local 70-80 GB master without re-uploading!
            mediaIds.push(asset.serverMediaId);
          } else if (asset.file) {
            mediaIds.push(null);
            fd.append('video', asset.file, asset.name);
          }
        }
      } else {
        setExportProgressLabel('Capturing Studio Demo Reel frames...');
        const demoBlob = await captureProceduralDemoBlob();
        fd.append('video', demoBlob, 'vexora-demo-reel.webm');
        exportClips = clips.map((c) => ({
          ...c,
          fileIndex: 0,
          trimStartSec: Math.min(c.trimStartSec, 1.5),
          trimEndSec: Math.min(c.trimEndSec, 3.5),
          sourceDurationSec: 3.5,
        }));
      }

      if (exportOptions.replaceWithStudioAudio && studioAudioBlob) {
        fd.append('audio', studioAudioBlob, 'studio-master-track.audio');
      }

      const manifest = {
        clips: exportClips,
        mediaIds,
        grade,
        transform,
        exportOptions,
        filename: `${studioTrackTitle || 'vexora'}-edit`,
      };
      fd.append('manifest', JSON.stringify(manifest));

      setExportProgressLabel(
        `Encoding ${activeFormatSpec.label} (${exportOptions.width}×${exportOptions.height} @ ${exportOptions.fps}fps)...`
      );
      const resp = await fetch('/api/video-editor/export', {
        method: 'POST',
        body: fd,
      });

      if (!resp.ok) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `Server returned HTTP ${resp.status}`);
      }

      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const slug = (studioTrackTitle || 'vexora-edit')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'vexora-edit';
      a.download = `${slug}-${activeFormatSpec.id}.${activeFormatSpec.extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      showNotice(
        `Exported ${activeFormatSpec.label} (${(blob.size / (1024 * 1024)).toFixed(2)} MB)`
      );
    } catch (err) {
      showNotice(
        err instanceof Error ? `Export failed: ${err.message}` : 'Multi-format export failed.'
      );
    } finally {
      setIsExporting(false);
      setExportProgressLabel('');
    }
  };

  if (!isOpen) return null;

  const activeColorName =
    VIDEO_COLOR_GRADE_PRESETS.find((p) => p.id === grade.presetId)?.name ?? 'Custom Grade';
  const activeVfxName =
    VIDEO_VFX_PRESETS.find((v) => v.id === (selectedClip?.vfxId ?? 'vfx-none'))?.name ?? 'Clean';

  return (
    <div
      role={isDocked ? 'region' : 'dialog'}
      aria-modal={isDocked ? undefined : 'true'}
      aria-labelledby="video-editor-modal-title"
      data-testid="video-editor-modal"
      className={
        isDocked
          ? 'flex-1 flex min-w-0 min-h-0 overflow-hidden'
          : 'fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-2.5 md:p-4'
      }
    >
      {/* Hidden multi-format, multi-file video picker & video decoder */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={`${ACCEPTED_VIDEO_INPUT_EXTENSIONS.join(',')},video/*`}
        className="sr-only"
        aria-label="Import one or more video files"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportMultipleVideoFiles(e.target.files);
          }
          e.currentTarget.value = '';
        }}
      />
      <video
        ref={videoElRef}
        muted
        playsInline
        preload="auto"
        className="hidden"
        onLoadedMetadata={() => setVideoFrameTick((t) => t + 1)}
        onLoadedData={(e) => {
          const el = e.currentTarget;
          setVideoFrameTick((t) => t + 1);
          // Catch Chromium HEVC audio-only decode (videoWidth === 0) and auto-build H.264 proxy
          if (el.videoWidth === 0 || el.videoHeight === 0) {
            const active = resolveActiveClipAtTimelineTime(clips, playheadSec);
            const activeClip = active?.slot.clip ?? clips[0];
            if (activeClip?.sourceKind === 'upload') {
              void handleBuildProxyForAssetIndex(activeClip.fileIndex);
            }
          }
        }}
        onCanPlay={() => setVideoFrameTick((t) => t + 1)}
        onSeeked={() => setVideoFrameTick((t) => t + 1)}
        onError={() => {
          const active = resolveActiveClipAtTimelineTime(clips, playheadSec);
          const activeClip = active?.slot.clip ?? clips[0];
          if (activeClip?.sourceKind === 'upload') {
            void handleBuildProxyForAssetIndex(activeClip.fileIndex);
          }
        }}
      />

      <div
        className={
          isDocked
            ? 'w-full h-full flex-1 min-w-0 min-h-0 bg-[var(--studio-panel)] flex flex-col overflow-hidden text-[var(--studio-ink)]'
            : 'w-full max-w-[1410px] h-[93vh] max-h-[880px] rounded-[6px] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl flex flex-col overflow-hidden text-[var(--studio-ink)]'
        }
      >
        {/* Top Clean Studio Header Bar */}
        <header className="h-9 px-3 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-[4px] bg-[#14263b] border border-[#31a8ff]/70 text-[#31a8ff] shrink-0">
              <Clapperboard className="w-3 h-3" aria-hidden="true" />
            </span>
            <div className="flex items-baseline gap-2 min-w-0">
              <h2
                id="video-editor-modal-title"
                className="text-[12px] font-semibold tracking-normal text-[var(--studio-ink)] truncate leading-none inline-flex items-center gap-1.5"
              >
                <span className="font-bold">TRGVC</span>
                <span>Video NLE</span>
              </h2>
              <p className="hidden md:inline text-[10px] text-[var(--studio-ink-muted)] font-mono truncate">
                Multi-Track Sequence · 12 Formats · 1,200 Tools
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="video-editor-bin-toggle"
              aria-pressed={showMediaBin}
              onClick={() => setShowMediaBin((v) => !v)}
              title="Toggle Multi-Video Media Bin panel"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[4px] border transition-colors whitespace-nowrap ${
                showMediaBin
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Media Bin</span>
            </button>

            <button
              type="button"
              data-testid="video-editor-import-btn"
              disabled={isImporting}
              onClick={() => void handleTriggerVideoImport()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              {isImporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--studio-accent)]" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" />
              )}
              <span>{isImporting ? 'Importing...' : 'Import Videos'}</span>
            </button>

            <button
              type="button"
              onClick={handleAddDemoClip}
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>Add Clip</span>
            </button>

            <span className="hidden lg:block h-4 w-px bg-[var(--studio-border)] mx-0.5" />

            {/* Quick Aspect Ratio Switcher */}
            <div
              role="group"
              aria-label="Sequence aspect ratio"
              className="hidden lg:inline-flex items-center rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5"
            >
              {(['16:9', '9:16', '1:1', '4:5', '21:9'] as const).map((aspect) => (
                <button
                  key={aspect}
                  type="button"
                  onClick={() => setTransform((prev) => ({ ...prev, targetAspect: aspect }))}
                  className={`px-2 py-0.5 text-[10.5px] font-mono rounded-[3px] transition-colors ${
                    transform.targetAspect === aspect
                      ? 'bg-[var(--studio-accent)] text-white font-semibold'
                      : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {aspect}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-pressed={titleOverlay.showSafeGuides}
              onClick={() => runNleAction('nle-safe-guides')}
              title="Toggle Broadcast Safe Area Guides"
              aria-label="Toggle Broadcast Safe Area Guides"
              className={`p-1.5 rounded-[4px] border transition-colors ${
                titleOverlay.showSafeGuides
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Frame className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              aria-pressed={titleOverlay.showTimecodeBurnIn}
              onClick={() => runNleAction('nle-timecode-burn')}
              title="Toggle SMPTE Timecode Burn-In"
              aria-label="Toggle SMPTE Timecode Burn-In"
              className={`p-1.5 rounded-[4px] border transition-colors ${
                titleOverlay.showTimecodeBurnIn
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('export')}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-[11.5px] font-semibold rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export {activeFormatSpec.extension.toUpperCase()}</span>
            </button>

            {!isDocked && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Video Editor Studio"
                data-testid="video-editor-close-btn"
                className="p-1.5 rounded-[4px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Main 3-Pane Studio Body: Media Bin + Program Monitor & Pro Timeline + Right Inspector */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {showMediaBin && (
            <VideoMediaBin
              assets={mediaBinItems}
              isImporting={isImporting}
              importProgress={importProgress}
              onTriggerImport={() => void handleTriggerVideoImport()}
              onDropFiles={(files) => void handleImportMultipleVideoFiles(files)}
              onAppendToV1={handleAppendMediaBinToV1}
              onAddToV2Overlay={handleAddMediaBinToV2}
              onBuildProxy={(asset) => void handleBuildProxyForAssetIndex(asset.fileIndex)}
              onLoadStarterMultiClip={() => handleApplyMaster500Feature('ve1200-multiclip-editing-2')}
            />
          )}

          {/* Center: Program Monitor + Clean Playback Transport + Pro Multi-Track NLE Timeline */}
          <div className="flex-1 flex flex-col min-w-0 border-r border-[var(--studio-border)] bg-[var(--studio-bg)]">
            {/* Program Monitor Sub-Bar */}
            <div className="h-8 px-3 border-b border-[var(--studio-border)] bg-[var(--studio-panel)] flex items-center justify-between gap-2 text-[10.5px] shrink-0">
              <div className="flex items-center gap-2 min-w-0 font-mono text-[var(--studio-ink-secondary)]">
                <span className="text-[var(--studio-ink)] font-semibold truncate">
                  Program Monitor
                </span>
                <span className="text-[var(--studio-ink-muted)]">·</span>
                <span className="truncate">{selectedClip?.name ?? 'No Clip'}</span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--studio-ink-muted)] shrink-0">
                {perfConfig.showPerfHud && (
                  <button
                    type="button"
                    data-testid="video-perf-proxy-btn"
                    onClick={() => {
                      const nextScale: 1 | 0.5 | 0.25 =
                        perfConfig.previewScale === 1
                          ? 0.5
                          : perfConfig.previewScale === 0.5
                            ? 0.25
                            : 1;
                      setPerfConfig((p) => ({ ...p, previewScale: nextScale }));
                      showNotice(`Preview proxy resolution set to ${Math.round(nextScale * 100)}%`);
                    }}
                    title="Click to cycle live preview proxy resolution (100% / 50% / 25%)"
                    className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] hover:border-[var(--studio-accent)] text-emerald-300"
                  >
                    Proxy {Math.round(perfConfig.previewScale * 100)}% · {perfConfig.previewFpsCap}fps
                  </button>
                )}
                <span>LUT: {perfConfig.bypassColorPreview ? 'RAW' : activeColorName}</span>
                <span>·</span>
                <span>VFX: {perfConfig.bypassVfxPreview ? 'BYPASS' : activeVfxName}</span>
                <span>·</span>
                <span className="text-[var(--studio-accent-strong)]">
                  {activeFormatSpec.shortLabel}
                </span>
              </div>
            </div>

            {/* Live Compositor Canvas Stage */}
            <div className="flex-1 min-h-0 flex items-center justify-center p-3 bg-[#06080d] relative overflow-hidden">
              {(() => {
                const monitorSize = resolveMonitorCanvasSize(transform.targetAspect);
                return (
                  <div className="w-full h-full flex items-center justify-center [container-type:size]">
                    <canvas
                      ref={canvasRef}
                      data-testid="video-editor-monitor"
                      style={{
                        aspectRatio: `${monitorSize.w} / ${monitorSize.h}`,
                        width: `min(100cqw, 100cqh * ${monitorSize.w} / ${monitorSize.h})`,
                        height: 'auto',
                      }}
                      className="max-w-full max-h-full block rounded-[4px] border border-white/10 shadow-2xl bg-black"
                    />
                  </div>
                );
              })()}
              {statusMessage && (
                <div
                  role="status"
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-[4px] bg-[#0e1522]/95 border border-[#31a8ff]/45 text-[11px] text-[#e6edf7] shadow-lg max-w-[90%] truncate"
                >
                  {statusMessage}
                </div>
              )}
            </div>

            {/* Clean Focused Playback Transport Bar */}
            <div className="h-9 px-3 border-t border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlayheadSec(inOut.inSec ?? 0)}
                  aria-label="Jump to start"
                  title="Jump to Start"
                  className="p-1.5 rounded-[3px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="video-editor-play-btn"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'Pause video preview' : 'Play video preview'}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[11px] font-semibold whitespace-nowrap"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPlayheadSec((p) =>
                      Math.min(totalDurationSec, Number((p + 1 / exportOptions.fps).toFixed(3)))
                    )
                  }
                  aria-label="Step forward one frame"
                  title="Step +1 Frame"
                  className="p-1.5 rounded-[3px] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>

                <span
                  data-testid="video-editor-timecode"
                  className="ml-2 font-mono tabular-nums text-[12px] font-semibold text-[var(--studio-accent-strong)]"
                >
                  {computeSmpteFromSec(playheadSec, exportOptions.fps)}
                  <span className="text-[var(--studio-ink-muted)] font-normal">
                    {' '}
                    / {computeSmpteFromSec(totalDurationSec, exportOptions.fps)}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-[10.5px]">
                <button
                  type="button"
                  aria-pressed={perfConfig.autoLoopPreview}
                  onClick={() =>
                    setPerfConfig((p) => ({ ...p, autoLoopPreview: !p.autoLoopPreview }))
                  }
                  title="Toggle continuous loop playback"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] border whitespace-nowrap ${
                    perfConfig.autoLoopPreview
                      ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                      : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                  }`}
                >
                  <Repeat className="w-3 h-3" />
                  <span>Loop</span>
                </button>
                <button
                  type="button"
                  aria-pressed={Boolean(selectedClip?.reversed)}
                  onClick={() => runNleAction('nle-reverse-clip')}
                  title="Reverse Selected Clip"
                  aria-label="Reverse Selected Clip"
                  className={`p-1.5 rounded-[3px] border ${
                    selectedClip?.reversed
                      ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                      : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  <Rewind className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => runNleAction('nle-mute-toggle')}
                  title={selectedClip?.muted ? 'Unmute Clip Audio' : 'Mute Clip Audio'}
                  aria-label={selectedClip?.muted ? 'Unmute Clip Audio' : 'Mute Clip Audio'}
                  className={`p-1.5 rounded-[3px] border ${
                    selectedClip?.muted
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                      : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {selectedClip?.muted ? (
                    <VolumeX className="w-3 h-3" />
                  ) : (
                    <Volume2 className="w-3 h-3" />
                  )}
                </button>
              </div>
            </div>

            {/* Pro Multi-Track NLE Timeline (V2 Overlay, V1 Main Video, T1 Titles, A1 Waveform) */}
            <VideoTimelinePro
              clips={clips}
              timelineSlots={timelineSlots}
              totalDurationSec={totalDurationSec}
              playheadSec={playheadSec}
              selectedClipId={selectedClip?.id ?? selectedClipId}
              selectedClipIds={selectedClipIds}
              brollClips={brollClips}
              markers={markers}
              inOut={inOut}
              zoomPct={timelineZoomPct}
              snapEnabled={snapEnabled}
              toolMode={toolMode}
              tracks={tracks}
              titleOverlay={titleOverlay}
              canUndo={historyPast.length > 0}
              canRedo={historyFuture.length > 0}
              replaceWithStudioAudio={exportOptions.replaceWithStudioAudio}
              studioTrackTitle={studioTrackTitle}
              hasStudioAudio={Boolean(studioAudioBlob)}
              onSeek={(sec) => setPlayheadSec(sec)}
              onSelectClip={(clipId, shiftKey) => {
                setSelectedClipId(clipId);
                if (shiftKey) {
                  setSelectedClipIds((prev) =>
                    prev.includes(clipId)
                      ? prev.length > 1
                        ? prev.filter((id) => id !== clipId)
                        : prev
                      : [...prev, clipId]
                  );
                } else {
                  setSelectedClipIds([clipId]);
                }
              }}
              onSplitAtTime={(sec) => {
                pushTimelineHistory();
                const res = splitVideoClipAtTimelineTime(
                  clips,
                  sec,
                  `clip-split-${clipCounterRef.current++}`
                );
                if (!res.createdClipId) {
                  showNotice('Click further inside a clip (at least 0.25s from edges) to split.');
                  return;
                }
                setClips(res.clips);
                setSelectedClipId(res.createdClipId);
                setSelectedClipIds([res.createdClipId]);
                showNotice(`Split clip cleanly at ${sec.toFixed(2)}s`);
              }}
              onTrimClipEdge={(clipId, edge, deltaSec) => {
                setClips((prev) => trimClipEdge(prev, clipId, edge, deltaSec));
              }}
              onReorderClips={(sourceId, targetId) => {
                pushTimelineHistory();
                setClips((prev) => reorderClipById(prev, sourceId, targetId));
                showNotice('Reordered timeline clips');
              }}
              onDuplicateClip={() => {
                pushTimelineHistory();
                runNleAction('nle-duplicate-clip');
              }}
              onDeleteSelectedClip={() => {
                if (!selectedClip || clips.length <= 1) return;
                pushTimelineHistory();
                const next = deleteVideoClip(clips, selectedClip.id);
                setClips(next);
                const nextSel = next[0]?.id ?? '';
                setSelectedClipId(nextSel);
                setSelectedClipIds(nextSel ? [nextSel] : []);
                showNotice(`Removed "${selectedClip.name}"`);
              }}
              onMoveSelectedClip={(dir) => {
                pushTimelineHistory();
                runNleAction(dir === 'left' ? 'nle-move-left' : 'nle-move-right');
              }}
              onSetToolMode={(mode) => {
                setToolMode(mode);
                showNotice(
                  mode === 'razor'
                    ? 'Razor tool active — click anywhere on a V1 clip to split'
                    : 'Select tool active — drag clips to reorder or pull edges to trim'
                );
              }}
              onToggleSnap={() => setSnapEnabled((s) => !s)}
              onZoomChange={(z) => setTimelineZoomPct(z)}
              onAddMarkerAtPlayhead={() => {
                pushTimelineHistory();
                const mk: TimelineMarker = {
                  id: `mk-${Date.now()}`,
                  timeSec: Number(playheadSec.toFixed(2)),
                  label: `Marker ${markers.length + 1}`,
                  color: '#f59e0b',
                };
                setMarkers((prev) => [...prev, mk].sort((a, b) => a.timeSec - b.timeSec));
                showNotice(`Added "${mk.label}" at ${mk.timeSec.toFixed(2)}s`);
              }}
              onRemoveMarker={(id) => {
                pushTimelineHistory();
                setMarkers((prev) => prev.filter((m) => m.id !== id));
              }}
              onSetInPoint={() => {
                setInOut((prev) => ({ ...prev, inSec: Number(playheadSec.toFixed(2)) }));
                showNotice(`Marked In point at ${playheadSec.toFixed(2)}s`);
              }}
              onSetOutPoint={() => {
                setInOut((prev) => ({ ...prev, outSec: Number(playheadSec.toFixed(2)) }));
                showNotice(`Marked Out point at ${playheadSec.toFixed(2)}s`);
              }}
              onClearInOut={() => {
                setInOut({ inSec: null, outSec: null });
                showNotice('Cleared In/Out loop range');
              }}
              onToggleTrack={(trackId: TimelineTrackId, prop) => {
                setTracks((prev) =>
                  prev.map((tr) => (tr.id === trackId ? { ...tr, [prop]: !tr[prop] } : tr))
                );
              }}
              onAddQuickBroll={() => {
                pushTimelineHistory();
                const ov: BrollOverlayClip = {
                  id: `broll-${Date.now()}`,
                  name: `B-Roll Overlay ${brollClips.length + 1}`,
                  sourceKind: 'demo',
                  fileIndex: 0,
                  startSec: Number(playheadSec.toFixed(2)),
                  durationSec: 5,
                  layout: 'pip-br',
                  opacityPct: 96,
                  scalePct: 34,
                  colorTag: '#a855f7',
                };
                setBrollClips((prev) => [...prev, ov]);
                showNotice(`Added Picture-in-Picture B-Roll on Track V2`);
              }}
              onCycleBrollLayout={(brollId) => {
                const cycle: BrollOverlayLayout[] = [
                  'pip-br',
                  'pip-tr',
                  'pip-bl',
                  'pip-tl',
                  'split-right',
                  'split-left',
                  'full-blend',
                ];
                setBrollClips((prev) =>
                  prev.map((ov) => {
                    if (ov.id !== brollId) return ov;
                    const nextLayout = cycle[(cycle.indexOf(ov.layout) + 1) % cycle.length];
                    return {
                      ...ov,
                      layout: nextLayout,
                      opacityPct: nextLayout === 'full-blend' ? 55 : 96,
                    };
                  })
                );
                showNotice('Cycled V2 overlay layout (PiP / Split-Screen / Blend)');
              }}
              onRemoveBroll={(brollId) => {
                pushTimelineHistory();
                setBrollClips((prev) => prev.filter((ov) => ov.id !== brollId));
                showNotice('Removed V2 B-Roll overlay');
              }}
              onOpenTitlesTab={() => setActiveTab('titles')}
              onToggleStudioAudio={() => runNleAction('nle-sync-studio-audio')}
              onUndo={handleUndoTimeline}
              onRedo={handleRedoTimeline}
              onBatchTransitionSelected={(trId) => {
                pushTimelineHistory();
                setClips((prev) =>
                  prev.map((c) => (selectedClipIds.includes(c.id) ? { ...c, transitionInId: trId } : c))
                );
                showNotice(`Applied cross dissolve to ${selectedClipIds.length} selected clips`);
              }}
              onBatchMuteSelected={() => {
                pushTimelineHistory();
                setClips((prev) =>
                  prev.map((c) => (selectedClipIds.includes(c.id) ? { ...c, muted: !c.muted } : c))
                );
                showNotice(`Toggled mute on ${selectedClipIds.length} selected clips`);
              }}
              onClearMultiSelection={() => setSelectedClipIds(selectedClip ? [selectedClip.id] : [])}
            />
          </div>

          {/* Right Inspector Panel (5 Clear Studio Tabs) */}
          <aside className="w-[392px] shrink-0 flex flex-col min-h-0 bg-[var(--studio-panel)]">
            <nav
              aria-label="Video editor inspector tabs"
              className="grid grid-cols-5 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] shrink-0"
            >
              {(
                [
                  { id: 'edit', label: 'Edit', icon: Sliders, testId: 'video-editor-edit-tab' },
                  { id: 'color', label: 'Color', icon: Wand2, testId: 'video-editor-color-tab' },
                  { id: 'titles', label: 'Titles', icon: Type, testId: 'video-editor-titles-tab' },
                  { id: 'tools200', label: '1200 Tools', icon: Sparkles, testId: 'video-editor-200-tab' },
                  { id: 'export', label: 'Export', icon: Download, testId: 'video-editor-export-tab' },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={tab.testId}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative py-2.5 px-1 flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors ${
                      active
                        ? 'text-[var(--studio-ink)] bg-[var(--studio-panel)]'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 ${
                        active ? 'text-[var(--studio-accent-strong)]' : ''
                      }`}
                    />
                    <span className="whitespace-nowrap">{tab.label}</span>
                    {active && (
                      <span className="absolute bottom-0 left-1 right-1 h-[2px] bg-[var(--studio-accent)]" />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
              {/* TAB 1: EDIT & TRIM */}
              {activeTab === 'edit' && selectedClip && (
                <>
                  {/* Trim Section */}
                  <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        Clip Trim &amp; Bounds
                      </h3>
                      <button
                        type="button"
                        onClick={() => runNleAction('nle-reset-trim')}
                        className="text-[10.5px] text-[var(--studio-accent-strong)] hover:underline"
                      >
                        Reset Trim
                      </button>
                    </div>
                    <div className="space-y-2">
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--studio-ink-muted)]">Trim In</span>
                          <span className="font-mono tabular-nums">
                            {selectedClip.trimStartSec.toFixed(2)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.2, selectedClip.trimEndSec - 0.25)}
                          step={0.05}
                          value={selectedClip.trimStartSec}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateSelectedClip((c) => ({ ...c, trimStartSec: val }));
                          }}
                          className="w-full accent-[#31a8ff] h-1.5"
                        />
                      </label>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--studio-ink-muted)]">Trim Out</span>
                          <span className="font-mono tabular-nums">
                            {selectedClip.trimEndSec.toFixed(2)}s
                          </span>
                        </div>
                        <input
                          type="range"
                          min={Math.min(selectedClip.sourceDurationSec, selectedClip.trimStartSec + 0.25)}
                          max={selectedClip.sourceDurationSec}
                          step={0.05}
                          value={selectedClip.trimEndSec}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateSelectedClip((c) => ({ ...c, trimEndSec: val }));
                          }}
                          className="w-full accent-[#31a8ff] h-1.5"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => runNleAction('nle-trim-head')}
                          className="px-2 py-1 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)]"
                        >
                          Set In to Playhead
                        </button>
                        <button
                          type="button"
                          onClick={() => runNleAction('nle-trim-tail')}
                          className="px-2 py-1 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)]"
                        >
                          Set Out to Playhead
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Speed & Motion */}
                  <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        Speed &amp; Time Remap
                      </h3>
                      <span className="font-mono text-[11px] text-[var(--studio-accent-strong)]">
                        {selectedClip.speed.toFixed(2)}× ·{' '}
                        {computeClipEffectiveDurationSec(selectedClip).toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={4}
                      step={0.05}
                      aria-label="Clip playback speed"
                      value={selectedClip.speed}
                      onChange={(e) => {
                        const sp = Number(e.target.value);
                        updateSelectedClip((c) => ({ ...c, speed: sp }));
                      }}
                      className="w-full accent-[#31a8ff] h-1.5"
                    />
                    <div className="grid grid-cols-5 gap-1">
                      {[0.5, 0.75, 1, 1.5, 2].map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          onClick={() => updateSelectedClip((c) => ({ ...c, speed: sp }))}
                          className={`py-1 text-[10.5px] font-mono rounded-[3px] border ${
                            Math.abs(selectedClip.speed - sp) < 0.02
                              ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)]'
                          }`}
                        >
                          {sp}×
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Transform, Crop & Reframe */}
                  <section className="space-y-2.5 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        Transform &amp; Smart Reframe
                      </h3>
                      <button
                        type="button"
                        onClick={() => setTransform({ ...DEFAULT_VIDEO_TRANSFORM })}
                        className="text-[10.5px] text-[var(--studio-accent-strong)] hover:underline"
                      >
                        Reset
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setTransform((t) => ({
                            ...t,
                            rotateDeg: ((t.rotateDeg + 270) % 360) as 0 | 90 | 180 | 270,
                          }))
                        }
                        className="inline-flex items-center justify-center gap-1 py-1 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)]"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>-90°</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTransform((t) => ({
                            ...t,
                            rotateDeg: ((t.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270,
                          }))
                        }
                        className="inline-flex items-center justify-center gap-1 py-1 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)]"
                      >
                        <RotateCw className="w-3 h-3" />
                        <span>+90°</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={transform.flipHorizontal}
                        onClick={() =>
                          setTransform((t) => ({ ...t, flipHorizontal: !t.flipHorizontal }))
                        }
                        className={`inline-flex items-center justify-center gap-1 py-1 text-[10.5px] rounded-[3px] border ${
                          transform.flipHorizontal
                            ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                            : 'bg-[var(--studio-elevated)] border-[var(--studio-border)]'
                        }`}
                      >
                        <FlipHorizontal2 className="w-3 h-3" />
                        <span>Flip H</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={transform.flipVertical}
                        onClick={() =>
                          setTransform((t) => ({ ...t, flipVertical: !t.flipVertical }))
                        }
                        className={`inline-flex items-center justify-center gap-1 py-1 text-[10.5px] rounded-[3px] border ${
                          transform.flipVertical
                            ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                            : 'bg-[var(--studio-elevated)] border-[var(--studio-border)]'
                        }`}
                      >
                        <FlipVertical2 className="w-3 h-3" />
                        <span>Flip V</span>
                      </button>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--studio-ink-muted)]">Zoom Scale</span>
                        <span className="font-mono tabular-nums">{transform.zoomPct}%</span>
                      </div>
                      <input
                        type="range"
                        min={100}
                        max={220}
                        step={1}
                        value={transform.zoomPct}
                        onChange={(e) =>
                          setTransform((t) => ({ ...t, zoomPct: Number(e.target.value) }))
                        }
                        className="w-full accent-[#31a8ff] h-1.5"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-[var(--studio-ink-muted)]">Pan X</span>
                          <span className="font-mono">{transform.panX}</span>
                        </div>
                        <input
                          type="range"
                          min={-40}
                          max={40}
                          step={1}
                          value={transform.panX}
                          onChange={(e) =>
                            setTransform((t) => ({ ...t, panX: Number(e.target.value) }))
                          }
                          className="w-full accent-[#31a8ff] h-1.5"
                        />
                      </label>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-[var(--studio-ink-muted)]">Pan Y</span>
                          <span className="font-mono">{transform.panY}</span>
                        </div>
                        <input
                          type="range"
                          min={-40}
                          max={40}
                          step={1}
                          value={transform.panY}
                          onChange={(e) =>
                            setTransform((t) => ({ ...t, panY: Number(e.target.value) }))
                          }
                          className="w-full accent-[#31a8ff] h-1.5"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[10.5px] text-[var(--studio-ink-muted)]">
                        24 Smart Reframe Presets
                      </span>
                      <select
                        value={transform.cropPresetId}
                        onChange={(e) => {
                          const cr = VIDEO_CROP_PRESETS.find((p) => p.id === e.target.value);
                          if (cr) {
                            setTransform((prev) => ({
                              ...prev,
                              cropPresetId: cr.id,
                              targetAspect: cr.targetAspect,
                              zoomPct: cr.zoomPct,
                              panX: cr.panX,
                              panY: cr.panY,
                              rotateDeg: cr.rotateDeg,
                              flipHorizontal: cr.flipHorizontal,
                              flipVertical: cr.flipVertical,
                              fitMode: cr.fitMode,
                            }));
                          }
                        }}
                        className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                      >
                        {VIDEO_CROP_PRESETS.map((cr) => (
                          <option key={cr.id} value={cr.id}>
                            {cr.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </section>

                  {/* Audio & Fades */}
                  <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                      Clip Audio &amp; Fades
                    </h3>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--studio-ink-muted)]">Clip Audio Gain</span>
                        <span className="font-mono tabular-nums">{selectedClip.volumePct}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        step={5}
                        value={selectedClip.volumePct}
                        onChange={(e) =>
                          updateSelectedClip((c) => ({ ...c, volumePct: Number(e.target.value) }))
                        }
                        className="w-full accent-[#31a8ff] h-1.5"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-[var(--studio-ink-muted)]">Fade In</span>
                          <span className="font-mono">{selectedClip.fadeInSec.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeInSec}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({ ...c, fadeInSec: Number(e.target.value) }))
                          }
                          className="w-full accent-[#31a8ff] h-1.5"
                        />
                      </label>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-[var(--studio-ink-muted)]">Fade Out</span>
                          <span className="font-mono">{selectedClip.fadeOutSec.toFixed(1)}s</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeOutSec}
                          onChange={(e) =>
                            updateSelectedClip((c) => ({ ...c, fadeOutSec: Number(e.target.value) }))
                          }
                          className="w-full accent-[#31a8ff] h-1.5"
                        />
                      </label>
                    </div>
                  </section>
                </>
              )}

              {/* TAB 2: COLOR GRADE & VFX */}
              {activeTab === 'color' && (
                <>
                  <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        Lumetri Color Controls
                      </h3>
                      <button
                        type="button"
                        onClick={() => setGrade({ ...DEFAULT_VIDEO_COLOR_GRADE })}
                        className="text-[10.5px] text-[var(--studio-accent-strong)] hover:underline"
                      >
                        Reset Color
                      </button>
                    </div>

                    {(
                      [
                        { key: 'brightness', label: 'Brightness', min: -0.4, max: 0.4, step: 0.02 },
                        { key: 'contrast', label: 'Contrast', min: 0.5, max: 1.9, step: 0.02 },
                        { key: 'saturation', label: 'Saturation', min: 0, max: 2.2, step: 0.02 },
                        { key: 'temperature', label: 'Temperature', min: -80, max: 80, step: 2 },
                        { key: 'hueRotateDeg', label: 'Hue Shift', min: -180, max: 180, step: 2 },
                        { key: 'vignette', label: 'Vignette', min: 0, max: 1, step: 0.02 },
                      ] as const
                    ).map((s) => (
                      <label key={s.key} className="block space-y-0.5">
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-[var(--studio-ink-muted)]">{s.label}</span>
                          <span className="font-mono tabular-nums">
                            {Number(grade[s.key]).toFixed(s.step < 1 ? 2 : 0)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={s.min}
                          max={s.max}
                          step={s.step}
                          value={grade[s.key]}
                          onChange={(e) =>
                            setGrade((prev) => ({
                              ...prev,
                              presetId: 'custom',
                              [s.key]: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#31a8ff] h-1.5"
                        />
                      </label>
                    ))}
                  </section>

                  {/* 40 Cinema Color Grades */}
                  <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        40 Cinema LUTs &amp; Grades
                      </h3>
                      <select
                        aria-label="Filter color grades"
                        value={colorCatFilter}
                        onChange={(e) => setColorCatFilter(e.target.value)}
                        className="px-1.5 py-0.5 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)]"
                      >
                        <option value="all">All (40)</option>
                        <option value="cinema">Cinema</option>
                        <option value="film">Film</option>
                        <option value="neon">Neon</option>
                        <option value="noir">Noir</option>
                        <option value="vintage">Vintage</option>
                        <option value="broadcast">Broadcast</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 max-h-[200px] overflow-y-auto pr-0.5">
                      {VIDEO_COLOR_GRADE_PRESETS.filter(
                        (p) => colorCatFilter === 'all' || p.category === colorCatFilter
                      ).map((preset) => {
                        const active = grade.presetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setGrade({
                                ...DEFAULT_VIDEO_COLOR_GRADE,
                                ...preset.patch,
                                presetId: preset.id,
                              });
                              showNotice(`Applied LUT: ${preset.name}`);
                            }}
                            className={`px-2 py-1.5 rounded-[3px] border text-left transition-colors ${
                              active
                                ? 'bg-[#15283d] border-[#31a8ff] text-white'
                                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                            }`}
                          >
                            <div className="text-[10.5px] font-semibold truncate">{preset.name}</div>
                            <div className="text-[9.5px] uppercase font-mono text-[var(--studio-ink-muted)]">
                              {preset.category}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* 24 Video VFX & Lens Filters */}
                  <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                      24 Video VFX &amp; Lens Filters
                    </h3>
                    <div className="grid grid-cols-2 gap-1.5 max-h-[190px] overflow-y-auto pr-0.5">
                      {VIDEO_VFX_PRESETS.map((vfx) => {
                        const active = selectedClip?.vfxId === vfx.id;
                        return (
                          <button
                            key={vfx.id}
                            type="button"
                            onClick={() => {
                              updateSelectedClip((c) => ({ ...c, vfxId: vfx.id }));
                              showNotice(`Applied VFX: ${vfx.name}`);
                            }}
                            className={`px-2 py-1.5 rounded-[3px] border text-left transition-colors ${
                              active
                                ? 'bg-[#15283d] border-[#31a8ff] text-white'
                                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                            }`}
                          >
                            <div className="text-[10.5px] font-semibold truncate">{vfx.name}</div>
                            <div className="text-[9.5px] text-[var(--studio-ink-muted)] truncate">
                              {vfx.category}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}

              {/* TAB 3: TITLES & TRANSITIONS */}
              {activeTab === 'titles' && (
                <>
                  <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        Title &amp; Lower-Third Overlay
                      </h3>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={titleOverlay.enabled}
                        onClick={() =>
                          setTitleOverlay((prev) => ({ ...prev, enabled: !prev.enabled }))
                        }
                        className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[3px] border ${
                          titleOverlay.enabled
                            ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                            : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                        }`}
                      >
                        {titleOverlay.enabled ? 'Visible' : 'Hidden'}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={titleOverlay.headline}
                        aria-label="Title headline"
                        placeholder="Headline text..."
                        onChange={(e) =>
                          setTitleOverlay((prev) => ({
                            ...prev,
                            enabled: true,
                            headline: e.target.value,
                          }))
                        }
                        className="w-full px-2 py-1 text-[11.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                      />
                      <input
                        type="text"
                        value={titleOverlay.subtitle}
                        aria-label="Title subtitle"
                        placeholder="Subtitle text..."
                        onChange={(e) =>
                          setTitleOverlay((prev) => ({
                            ...prev,
                            enabled: true,
                            subtitle: e.target.value,
                          }))
                        }
                        className="w-full px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 max-h-[200px] overflow-y-auto pt-1">
                      {VIDEO_TITLE_TEMPLATES.map((tpl) => {
                        const active = titleOverlay.enabled && titleOverlay.templateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              setTitleOverlay((prev) => ({
                                ...prev,
                                enabled: true,
                                templateId: tpl.id,
                                position: tpl.position,
                                accentColor: tpl.accentColor,
                                headline: tpl.headlineDefault,
                                subtitle: tpl.subtitleDefault,
                              }));
                              showNotice(`Applied Title Template: ${tpl.name}`);
                            }}
                            className={`px-2 py-1.5 rounded-[3px] border text-left ${
                              active
                                ? 'bg-[#15283d] border-[#31a8ff] text-white'
                                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                            }`}
                          >
                            <div className="text-[10.5px] font-semibold truncate">{tpl.name}</div>
                            <div className="text-[9.5px] text-[var(--studio-ink-muted)] truncate">
                              {tpl.position}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        24 Clip Transitions (FFmpeg xfade)
                      </h3>
                      <span className="font-mono text-[10.5px] text-[var(--studio-accent-strong)]">
                        {(selectedClip?.transitionDurationSec ?? 0.5).toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={2.0}
                      step={0.1}
                      aria-label="Transition duration"
                      value={selectedClip?.transitionDurationSec ?? 0.5}
                      onChange={(e) =>
                        updateSelectedClip((c) => ({
                          ...c,
                          transitionDurationSec: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#31a8ff] h-1.5"
                    />
                    <div className="grid grid-cols-2 gap-1.5 max-h-[210px] overflow-y-auto">
                      {VIDEO_TRANSITION_PRESETS.map((tr) => {
                        const active = selectedClip?.transitionInId === tr.id;
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() => {
                              updateSelectedClip((c) => ({ ...c, transitionInId: tr.id }));
                              showNotice(`Transition In: ${tr.name}`);
                            }}
                            className={`px-2 py-1.5 rounded-[3px] border text-left ${
                              active
                                ? 'bg-[#15283d] border-[#31a8ff] text-white'
                                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                            }`}
                          >
                            <div className="text-[10.5px] font-semibold truncate">{tr.name}</div>
                            <div className="text-[9.5px] font-mono text-[var(--studio-ink-muted)] truncate">
                              {tr.category}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}

              {/* TAB 4: 1,200 VIDEO PRO TOOLS (+500 PRO NLE +500 ULTRA +200 CLASSIC) */}
              {activeTab === 'tools200' && (
                <div className="space-y-2.5" data-testid="video-500-panel">
                  {/* Clean 3-Suite Segmented Switcher */}
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <button
                      type="button"
                      data-testid="video-tools-mode-master500"
                      onClick={() => setToolsCatalogMode('master500')}
                      className={`py-1.5 px-1.5 rounded-[3px] text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                        toolsCatalogMode === 'master500'
                          ? 'bg-[var(--studio-accent)] text-white'
                          : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      Pro NLE (500)
                    </button>
                    <button
                      type="button"
                      data-testid="video-tools-mode-ultra500"
                      onClick={() => setToolsCatalogMode('ultra500')}
                      className={`py-1.5 px-1.5 rounded-[3px] text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                        toolsCatalogMode === 'ultra500'
                          ? 'bg-[var(--studio-accent)] text-white'
                          : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      Ultra Opt (500)
                    </button>
                    <button
                      type="button"
                      data-testid="video-tools-mode-classic200"
                      onClick={() => setToolsCatalogMode('classic200')}
                      className={`py-1.5 px-1.5 rounded-[3px] text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                        toolsCatalogMode === 'classic200'
                          ? 'bg-[var(--studio-accent)] text-white'
                          : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      Classic (200)
                    </button>
                  </div>

                  {toolsCatalogMode === 'master500' ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="relative flex-1">
                          <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="search"
                            value={master500Search}
                            data-testid="video-1200-search"
                            aria-label="Search 500 Pro NLE video tools (#701 to #1200)"
                            placeholder="Search Pro NLE tools (B-Roll, markers, TikTok, ducking...)"
                            onChange={(e) => setMaster500Search(e.target.value)}
                            className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)]"
                          />
                        </div>
                        <span
                          data-testid="video-1200-count"
                          className="text-[11px] font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0"
                        >
                          {filteredMaster500Features.length} / {VIDEO_MASTER_500_FEATURES.length}
                        </span>
                      </div>

                      {/* 10 Category Filter Buttons */}
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setMaster500Category('all')}
                          className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                            master500Category === 'all'
                              ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                              : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                          }`}
                        >
                          All (500)
                        </button>
                        {VIDEO_MASTER_500_CATEGORIES.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            data-testid={`video-1200-cat-${cat.id}`}
                            onClick={() => setMaster500Category(cat.id)}
                            className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                              master500Category === cat.id
                                ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                                : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                            }`}
                          >
                            {cat.shortLabel} (50)
                          </button>
                        ))}
                      </div>

                      {/* Pinned Quick Actions */}
                      {pinnedMaster500Ids.length > 0 &&
                        !master500Search &&
                        master500Category === 'all' && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[10px] text-[var(--studio-ink-muted)] shrink-0">
                              Quick:
                            </span>
                            {pinnedMaster500Ids.map((pid) => {
                              const feat = VIDEO_MASTER_500_FEATURES.find((f) => f.id === pid);
                              if (!feat) return null;
                              const shortTitle =
                                feat.name.length > 22 ? `${feat.badge} · ${feat.name.split(':')[0]}` : feat.name;
                              return (
                                <button
                                  key={pid}
                                  type="button"
                                  title={feat.name}
                                  onClick={() => handleApplyMaster500Feature(pid)}
                                  className="px-2 py-0.5 text-[10px] rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-accent)] text-[var(--studio-ink)] hover:text-white border border-[var(--studio-border)] whitespace-nowrap transition-colors"
                                >
                                  {shortTitle}
                                </button>
                              );
                            })}
                          </div>
                        )}

                      {/* Scrollable 500 Pro NLE Tools (#701–#1200) */}
                      <div
                        data-testid="video-1200-list"
                        className="space-y-1 max-h-[520px] overflow-y-auto pr-0.5"
                      >
                        {filteredMaster500Features.map((item) => {
                          const applied = lastAppliedMaster500Id === item.id;
                          const isPinned = pinnedMaster500Ids.includes(item.id);
                          return (
                            <div
                              key={item.id}
                              data-testid={`video-1200-item-${item.localIndex}`}
                              className={`w-full px-2.5 py-2 rounded-[4px] border flex items-center justify-between gap-2 transition-colors ${
                                applied
                                  ? 'bg-[#15283d] border-[#31a8ff] text-white'
                                  : 'bg-[var(--studio-bg)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-[var(--studio-ink)]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[11.5px] font-semibold truncate">
                                  {item.name}
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px] text-[var(--studio-ink-muted)] mt-0.5 truncate">
                                  <span className="font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0">
                                    #{item.number}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-emerald-300/90 shrink-0">
                                    {item.badge}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{item.description}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Pin ${item.name}`}
                                  onClick={() => togglePinMaster500(item.id)}
                                  className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                                    isPinned ? 'text-amber-400' : 'text-[var(--studio-ink-muted)]'
                                  }`}
                                >
                                  <Pin className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  data-testid={`video-1200-apply-${item.localIndex}`}
                                  onClick={() => handleApplyMaster500Feature(item.id)}
                                  className="px-2.5 py-1 text-[10.5px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white whitespace-nowrap"
                                >
                                  {applied ? 'Applied' : 'Apply'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : toolsCatalogMode === 'ultra500' ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="relative flex-1">
                          <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="search"
                            value={ultra500Search}
                            data-testid="video-500-search"
                            aria-label="Search 500 Ultra video editing features and optimizations"
                            placeholder="Search 500 Ultra tools (proxy, ramp, LUT, 4K...)"
                            onChange={(e) => setUltra500Search(e.target.value)}
                            className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)]"
                          />
                        </div>
                        <span
                          data-testid="video-500-count"
                          className="text-[11px] font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0"
                        >
                          {filteredUltra500Features.length} / {VIDEO_ULTRA_500_FEATURES.length}
                        </span>
                      </div>

                      {/* 10 Category Filter Buttons (50 each) */}
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setUltra500Category('all')}
                          className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                            ultra500Category === 'all'
                              ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                              : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                          }`}
                        >
                          All (500)
                        </button>
                        {VIDEO_ULTRA_500_CATEGORIES.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            data-testid={`video-500-cat-${cat.id}`}
                            onClick={() => setUltra500Category(cat.id)}
                            className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                              ultra500Category === cat.id
                                ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                                : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                            }`}
                          >
                            {cat.shortLabel} (50)
                          </button>
                        ))}
                      </div>

                      {/* Pinned Quick Actions */}
                      {pinnedUltra500Ids.length > 0 && !ultra500Search && ultra500Category === 'all' && (
                        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                          <span className="text-[10px] text-[var(--studio-ink-muted)] shrink-0">
                            Quick:
                          </span>
                          {pinnedUltra500Ids.map((pid) => {
                            const feat = VIDEO_ULTRA_500_FEATURES.find((f) => f.id === pid);
                            if (!feat) return null;
                            return (
                              <button
                                key={pid}
                                type="button"
                                onClick={() => handleApplyUltra500Feature(pid)}
                                className="px-2 py-0.5 text-[10px] rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-accent)] text-[var(--studio-ink)] hover:text-white border border-[var(--studio-border)] whitespace-nowrap shrink-0 transition-colors"
                              >
                                {feat.name}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Scrollable 500-Feature Interactive List */}
                      <div
                        data-testid="video-500-list"
                        className="space-y-1 max-h-[520px] overflow-y-auto pr-0.5"
                      >
                        {filteredUltra500Features.map((item) => {
                          const applied = lastAppliedUltra500Id === item.id;
                          const isPinned = pinnedUltra500Ids.includes(item.id);
                          return (
                            <div
                              key={item.id}
                              data-testid={`video-500-item-${item.localIndex}`}
                              className={`w-full px-2.5 py-2 rounded-[4px] border flex items-center justify-between gap-2 transition-colors ${
                                applied
                                  ? 'bg-[#15283d] border-[#31a8ff] text-white'
                                  : 'bg-[var(--studio-bg)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-[var(--studio-ink)]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-[11.5px] font-semibold truncate">
                                  {item.name}
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px] text-[var(--studio-ink-muted)] mt-0.5 truncate">
                                  <span className="font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0">
                                    #{item.number}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-emerald-300/90 shrink-0">
                                    {item.badge}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{item.description}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Pin ${item.name}`}
                                  onClick={() => togglePinUltra500(item.id)}
                                  className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                                    isPinned ? 'text-amber-400' : 'text-[var(--studio-ink-muted)]'
                                  }`}
                                >
                                  <Pin className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  data-testid={`video-500-apply-${item.localIndex}`}
                                  onClick={() => handleApplyUltra500Feature(item.id)}
                                  className="px-2.5 py-1 text-[10.5px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white whitespace-nowrap"
                                >
                                  {applied ? 'Applied' : 'Apply'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="relative flex-1">
                          <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="search"
                            value={featureSearch}
                            data-testid="video-200-search"
                            aria-label="Search 200 classic video editing features"
                            placeholder="Search 200 classic video features (LUT, ProRes, GIF, split...)"
                            onChange={(e) => setFeatureSearch(e.target.value)}
                            className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)]"
                          />
                        </div>
                        <span
                          data-testid="video-200-count"
                          className="text-[11px] font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0"
                        >
                          {filteredFeatures.length} / {PRO_VIDEO_200_FEATURES.length}
                        </span>
                      </div>

                      {/* Category Filter Strip */}
                      <div className="flex flex-wrap gap-1">
                        {FEATURE_GROUP_FILTERS.map((gf) => (
                          <button
                            key={gf.id}
                            type="button"
                            onClick={() => setFeatureGroupFilter(gf.id)}
                            className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                              featureGroupFilter === gf.id
                                ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                                : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                            }`}
                          >
                            {gf.label}
                          </button>
                        ))}
                      </div>

                      {/* Interactive Classic 200-Feature Catalog */}
                      <div
                        data-testid="video-200-list"
                        className="space-y-1 max-h-[480px] overflow-y-auto pr-0.5"
                      >
                        {filteredFeatures.map((item) => {
                          const applied = lastAppliedFeatureId === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => applyProFeature(item)}
                              className={`w-full px-2.5 py-2 rounded-[4px] border text-left flex items-start justify-between gap-2 transition-colors ${
                                applied
                                  ? 'bg-[#15283d] border-[#31a8ff] text-white'
                                  : 'bg-[var(--studio-bg)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-[var(--studio-ink)]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-[10px] text-[var(--studio-accent-strong)] shrink-0">
                                    #{String(item.number).padStart(3, '0')}
                                  </span>
                                  <span className="text-[11.5px] font-semibold truncate">
                                    {item.name}
                                  </span>
                                </div>
                                <p className="text-[10.5px] text-[var(--studio-ink-muted)] leading-snug mt-0.5">
                                  {item.description}
                                </p>
                              </div>
                              <span className="shrink-0 flex flex-col items-end gap-1">
                                <span className="text-[9.5px] font-mono uppercase text-[var(--studio-ink-muted)]">
                                  {item.groupLabel}
                                </span>
                                {applied && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* TAB 5: 12-FORMAT MULTI-FORMAT EXPORT */}
              {activeTab === 'export' && (
                <div className="space-y-3">
                  {/* 12 Container & Codec Formats */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        12 Output Video Formats
                      </h3>
                      <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">
                        Real FFmpeg Render
                      </span>
                    </div>
                    <div
                      data-testid="video-editor-formats-grid"
                      className="grid grid-cols-2 gap-1.5"
                    >
                      {VIDEO_EDITOR_FORMATS.map((fmt) => {
                        const active = exportOptions.formatId === fmt.id;
                        return (
                          <button
                            key={fmt.id}
                            type="button"
                            data-testid={`video-fmt-${fmt.id}`}
                            aria-pressed={active}
                            onClick={() =>
                              setExportOptions((prev) => ({
                                ...prev,
                                formatId: fmt.id,
                                bitrateMbps: fmt.defaultBitrateMbps,
                              }))
                            }
                            className={`p-2 rounded-[4px] border text-left transition-colors ${
                              active
                                ? 'bg-[#15283d] border-[#31a8ff] text-white'
                                : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-ink)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-semibold truncate">
                                {fmt.shortLabel}
                              </span>
                              <span className="text-[9.5px] font-mono uppercase text-[var(--studio-accent-strong)] shrink-0">
                                .{fmt.extension}
                              </span>
                            </div>
                            <div className="text-[9.5px] font-mono text-[var(--studio-ink-muted)] truncate mt-0.5">
                              {fmt.videoCodec} · {fmt.audioCodec}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Resolution, FPS, Bitrate */}
                  <section className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                      Output Specs &amp; Cleanup
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[10.5px] text-[var(--studio-ink-muted)]">
                          Resolution
                        </span>
                        <select
                          value={`${exportOptions.width}x${exportOptions.height}`}
                          onChange={(e) => {
                            const [w, h] = e.target.value.split('x').map(Number);
                            if (w && h) {
                              setExportOptions((prev) => ({ ...prev, width: w, height: h }));
                            }
                          }}
                          className="w-full px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)]"
                        >
                          <option value="1280x720">720p HD (1280×720)</option>
                          <option value="1920x1080">1080p Full HD (1920×1080)</option>
                          <option value="2560x1440">2K QHD (2560×1440)</option>
                          <option value="3840x2160">4K UHD (3840×2160)</option>
                          <option value="1080x1920">Vertical 9:16 (1080×1920)</option>
                          <option value="1080x1080">Square 1:1 (1080×1080)</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10.5px] text-[var(--studio-ink-muted)]">
                          Frame Rate
                        </span>
                        <select
                          value={exportOptions.fps}
                          onChange={(e) =>
                            setExportOptions((prev) => ({
                              ...prev,
                              fps: Number(e.target.value) as 24 | 25 | 30 | 50 | 60,
                            }))
                          }
                          className="w-full px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)]"
                        >
                          {[24, 25, 30, 50, 60].map((f) => (
                            <option key={f} value={f}>
                              {f} fps
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--studio-ink-muted)]">Target Bitrate</span>
                        <span className="font-mono tabular-nums">
                          {exportOptions.bitrateMbps} Mbps · ~{estimatedSizeMb.toFixed(1)} MB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={120}
                        step={2}
                        value={exportOptions.bitrateMbps}
                        onChange={(e) =>
                          setExportOptions((prev) => ({
                            ...prev,
                            bitrateMbps: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-[#31a8ff] h-1.5"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(
                        [
                          { key: 'deinterlace', label: 'Deinterlace' },
                          { key: 'denoise', label: 'Denoise' },
                          { key: 'stabilizeGuard', label: 'Edge Guard' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          aria-pressed={exportOptions[opt.key]}
                          onClick={() =>
                            setExportOptions((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))
                          }
                          className={`py-1 px-1.5 text-[10px] font-medium rounded-[3px] border ${
                            exportOptions[opt.key]
                              ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-accent-strong)]'
                              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Quick Delivery Recipes */}
                  <section className="space-y-1.5 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                    <label className="block space-y-1">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        20 One-Click Delivery Recipes
                      </span>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const rec = VIDEO_TRANSCODE_RECIPES.find((r) => r.id === e.target.value);
                          if (rec) {
                            setExportOptions((prev) => ({
                              ...prev,
                              formatId: rec.formatId,
                              width: rec.width,
                              height: rec.height,
                              fps: rec.fps,
                              bitrateMbps: rec.bitrateMbps,
                            }));
                            setTransform((prev) => ({ ...prev, targetAspect: rec.targetAspect }));
                            showNotice(`Loaded Recipe: ${rec.name}`);
                          }
                        }}
                        className="w-full px-2 py-1.5 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)]"
                      >
                        <option value="" disabled>
                          Choose a delivery preset (YouTube, TikTok, ProRes, GIF...)
                        </option>
                        {VIDEO_TRANSCODE_RECIPES.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.width}×{r.height} · {r.fps}fps)
                          </option>
                        ))}
                      </select>
                    </label>
                  </section>

                  {/* Primary Render CTA */}
                  <button
                    type="button"
                    data-testid="video-editor-render-btn"
                    disabled={isExporting}
                    onClick={() => void handleRealMultiFormatExport()}
                    className="w-full py-2.5 px-3 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-50 text-white text-[12px] font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    {isExporting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{exportProgressLabel || 'Rendering...'}</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>
                          Render &amp; Download {activeFormatSpec.shortLabel} (.
                          {activeFormatSpec.extension.toUpperCase()})
                        </span>
                      </>
                    )}
                  </button>

                  {/* NLE Interchange & FFmpeg CLI */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => runNleAction('nle-export-edl')}
                      className="py-1.5 px-2 text-[10.5px] font-medium rounded-[3px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] inline-flex items-center justify-center gap-1"
                    >
                      <Layers className="w-3 h-3 text-[var(--studio-accent-strong)]" />
                      <span>.EDL</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => runNleAction('nle-export-fcpxml')}
                      className="py-1.5 px-2 text-[10.5px] font-medium rounded-[3px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] inline-flex items-center justify-center gap-1"
                    >
                      <Film className="w-3 h-3 text-[var(--studio-accent-strong)]" />
                      <span>.FCPXML</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => runNleAction('nle-copy-ffmpeg')}
                      className="py-1.5 px-2 text-[10.5px] font-medium rounded-[3px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] inline-flex items-center justify-center gap-1"
                    >
                      <Copy className="w-3 h-3 text-[var(--studio-accent-strong)]" />
                      <span>FFmpeg CLI</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

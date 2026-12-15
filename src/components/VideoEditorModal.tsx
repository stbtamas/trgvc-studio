import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckSquare,
  Clapperboard,
  Clock,
  Copy,
  Download,
  Droplets,
  FastForward,
  Film,
  Flag,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Frame,
  Layers,
  Loader2,
  Magnet,
  MousePointer2,
  Move,
  Pause,
  Pin,
  Play,
  Plus,
  Repeat,
  Rewind,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  Waves,
  X,
} from 'lucide-react';
import { PanelResizeHandle } from './PanelResizeHandle';
import { StudioModuleIcon } from './StudioModuleIcon';
import {
  resolveMonitorFrameSourceMode,
  resolveVideoPreviewSyncPlan,
} from '../utils/videoPlaybackSync';
import {
  resolveDualDeckTransitionPlan,
  type DeckSyncTarget,
} from '../utils/videoTransitionAudio';
import {
  attachPictureOverlaysToFormData,
  attachTimelineAudioClipsToFormData,
} from '../utils/videoExportMediaCollector';
import {
  DEFAULT_STUDIO_PANEL_LAYOUT,
  PANEL_LAYOUT_RESET_EVENT,
  applyPaneDelta,
  applySplitRatioDelta,
} from '../utils/panelLayout';
import {
  MONITOR_ZOOM_PRESETS,
  formatShuttleBadge,
  resolvePlaybackBufferDimensions,
  stepFrameTime,
  stepShuttleRate,
  type MonitorZoomPreset,
  type ShuttleRate,
} from '../utils/proEditEngine';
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
  duplicateVideoClip,
  estimateTranscodeOutputSizeMb,
  exportVideoTimelineAsEdl,
  exportVideoTimelineAsFcpxml,
  getClipActiveVfxIds,
  getVideoEditorFormatSpec,
  PRO_VIDEO_200_FEATURES,
  reorderVideoClip,
  resolveActiveClipAtTimelineTime,
  splitVideoClipAtTimelineTime,
  toggleClipVfxId,
  VIDEO_COLOR_GRADE_PRESETS,
  VIDEO_CROP_PRESETS,
  VIDEO_EDITOR_FORMATS,
  VIDEO_SPEED_PRESETS,
  VIDEO_TITLE_TEMPLATES,
  VIDEO_TRANSCODE_RECIPES,
  VIDEO_TRANSITION_PRESETS,
  VIDEO_VFX_PRESETS,
  type AudioCrossfadeType,
  type ProVideoFeatureGroup,
  type ProVideoFeatureItem,
  type VideoClipItem,
  type VideoColorGradeSettings,
  type VideoEditorExportOptions,
  type VideoExportAudioMixMode,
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
  clampTransitionDurationSec,
  removeMultiTrackSelection,
  reorderTimelineTracks,
  resolveMonitorCanvasDimensions,
  toggleMultiSelectionId,
  TRANSITION_DURATION_MAX_SEC,
  TRANSITION_DURATION_MIN_SEC,
  TRANSITION_DURATION_STEP_SEC,
  type MediaBinDragPayload,
  type MultiTrackSelectionIds,
} from '../utils/videoEditorTimelineActions';
import {
  applyAudioCrossfadeToAllCuts,
  applyAudioCrossfadeToClip,
  computeClipFrameRectPct,
  computeOverlayRect,
  computeSequenceTotalDurationSec,
  createFreezeFrameAtPlayhead,
  createGaussianBlurClip,
  createNextTimelineTrack,
  DEFAULT_TIMELINE_TRACKS,
  duplicateAudioClip,
  duplicateGaussianBlurClip,
  duplicateOverlayClip,
  duplicateTitleClip,
  inferTrackKind,
  isClipFrameCustomTransformed,
  magneticCloseTrackGaps,
  magneticExtractRange,
  moveAudioClip,
  moveGaussianBlurClip,
  moveOverlayClip,
  moveTitleClip,
  removePositionedWithMagneticRipple,
  removeTimelineTrack,
  reorderClipById,
  resolveActiveGaussianBlursAtTime,
  resolveActiveTitleClipAtTime,
  resolveActiveVisualLayersAtTime,
  resolveOverlayBoxPct,
  rippleTrimAudioClipToPlayhead,
  rippleTrimClipToPlayhead,
  rippleTrimOverlayClipToPlayhead,
  rippleTrimTitleClipToPlayhead,
  setGaussianBlurScope,
  splitAudioClipAtTime,
  splitGaussianBlurClipAtTime,
  splitOverlayClipAtTime,
  splitTitleClipAtTime,
  TIMELINE_MAX_ZOOM_PCT,
  TIMELINE_MIN_ZOOM_PCT,
  trimAudioClip,
  trimClipEdge,
  trimGaussianBlurClip,
  trimOverlayClip,
  trimTitleClip,
  updateAudioClipFade,
  updateAudioClipSourceRange,
  updateClipColorTag,
  type AudioTrackClip,
  type BrollOverlayClip,
  type BrollOverlayLayout,
  type GaussianBlurClip,
  type GaussianBlurDimensions,
  type GaussianBlurMaskShape,
  type GaussianBlurTarget,
  type NormalizedCanvasBoxPct,
  type TimelineInOutRange,
  type TimelineMarker,
  type TimelineToolMode,
  type TitleClipPosition,
  type TitleTrackClip,
  type TimelineTrackId,
  type TimelineTrackState,
} from '../utils/videoTimelinePro';
import { applyGaussianBlursToCanvas } from '../utils/canvasGaussianBlur';
import { MonitorTransformOverlay } from './MonitorTransformOverlay';
import {
  findStudioTransition,
  renderCanvasTransitionFrame,
  resolveActiveTransitionAtTime,
  type TransitionEdgeKind,
} from '../utils/videoTransitionsEngine';
import { VideoTimelinePro } from './VideoTimelinePro';
import {
  VideoTransitionsPanel,
  type TransitionTargetRef,
} from './VideoTransitionsPanel';
import {
  VideoMediaBin,
  type MediaBinAssetItem,
  type MediaBinImportProgress,
} from './VideoMediaBin';
import { getTrgvcDesktopBridge } from '../utils/desktopBridge';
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
import type { VideoEditorExportJob } from '../utils/videoEditorExportBridge';
import { formatElapsedClock } from '../utils/exportEta';
import {
  formatBitrateKbps,
  formatEtaRemaining,
  type VideoExportJobStatus,
} from '../utils/videoExportProgress';
import {
  buildChapterTimestampList,
  generateAutoChapterMarkers,
} from '../utils/studioEverySectionPro';
import {
  VideoEditorHeader,
  type VideoEditorInspectorTabId,
} from './video-editor/VideoEditorHeader';
import { VideoEditorVerticalToolbar } from './video-editor/VideoEditorVerticalToolbar';
import {
  VideoToolsCatalogPanel,
  type VideoToolsCatalogMode,
} from './video-editor/VideoToolsCatalogPanel';
import {
  executeVideoApex1000Feature,
  filterVideoApex1000Features,
  type VideoApex1000Category,
} from '../utils/videoEditorApex1000';
import {
  VideoAudioMixerPanel,
  VideoMotionAndKeyPanel,
  VideoScopesAndComparePanel,
} from './video-editor/VideoProToolsPanels';
import {
  applyChromaKeyToRgba,
  computeVideoScopeAnalysis,
  DEFAULT_VIDEO_AUDIO_MIXER,
  DEFAULT_VIDEO_CHROMA_KEY,
  DEFAULT_VIDEO_FRAME_MASK,
  DEFAULT_VIDEO_MOTION_KEYFRAMES,
  evaluateMotionKeyframes,
  evaluateMotionOpacityPct,
  evaluateVideoAudioGain,
  type VideoAudioMixerSettings,
  type VideoChromaKeySettings,
  type VideoFrameMaskSettings,
  type VideoMotionKeyframeState,
  type VideoScopeAnalysis,
} from '../utils/videoProTools';
import {
  decodeMediaFileAudioPeaks,
  evaluateClipAudioEnvelope,
} from '../utils/videoAudioWaveform';
import {
  findMissingProjectMedia,
  parseTrgvcProject,
  serializeTrgvcProject,
  shouldAutoBuildGpuProxy,
  type MissingProjectMediaEntry,
  type TrgvcProjectDocument,
} from '../utils/trgvcProjectFile';
import { MediaRelinkModal } from './video-editor/MediaRelinkModal';
import { VideoSourceMonitorPanel } from './video-editor/VideoSourceMonitorPanel';
import { VideoColorWheelsPanel } from './video-editor/VideoColorWheelsPanel';
import { VideoCaptionsPanel } from './video-editor/VideoCaptionsPanel';
import {
  VideoHistoryPanel,
  VideoMarkersPanel,
  type VideoHistoryEntryView,
} from './video-editor/VideoMarkersAndHistoryPanel';
import { VideoTrackMixerStrip } from './video-editor/VideoTrackMixerStrip';
import {
  applyThreePointEdit,
  computeColorWheelsCssFilter,
  copyClipAttributes,
  DEFAULT_COLOR_WHEELS,
  DEFAULT_PASTE_ATTRIBUTE_MASK,
  findActiveCaptionAtTime,
  formatSequenceTimecodeDisplay,
  getNleToolSpec,
  NLE_WORKSPACE_PRESETS,
  pasteClipAttributes,
  rateStretchClipToDuration,
  selectTrackForwardFromClip,
  slipClipContent,
  SPEED_RAMP_PRESETS,
  type CaptionVisualStyleId,
  type CopiedClipAttributes,
  type ExtendedNleToolId,
  type MonitorGuideMode,
  type NleWorkspacePresetId,
  type PasteAttributeMask,
  type SourceMonitorClipInput,
  type SpeedInterpolationMode,
  type ThreePointEditMode,
  type TimecodeDisplayFormat,
  type VideoCaptionCue,
  type VideoColorWheelsState,
} from '../utils/videoNleProSuite';
import { VideoToneCurvesPanel } from './video-editor/VideoToneCurvesPanel';
import { VideoEssentialSoundPanel } from './video-editor/VideoEssentialSoundPanel';
import { VideoSmartCutPanel } from './video-editor/VideoSmartCutPanel';
import { VideoEssentialGraphicsPanel } from './video-editor/VideoEssentialGraphicsPanel';
import { VideoSpeedRampPanel } from './video-editor/VideoSpeedRampPanel';
import { VideoCinemaFramePanel } from './video-editor/VideoCinemaFramePanel';
import { VideoStabilizeReframePanel } from './video-editor/VideoStabilizeReframePanel';
import { VideoVoiceEnhancePanel } from './video-editor/VideoVoiceEnhancePanel';
import {
  applyAutoMontageStyle,
  applyEssentialSoundProfile,
  applySmartCutToClips,
  computeSmartCutPoints,
  computeToneCurvesCssFilter,
  DEFAULT_VIDEO_TONE_CURVES,
  type AutoMontageStyleId,
  type EssentialSoundRoleId,
  type LoudnessTargetId,
  type SmartCutMode,
  type VideoToneCurvesState,
} from '../utils/videoNleStudioPlus';
import {
  applySpeedRampPresetToClip,
  applyVoiceCleanupToMixer,
  computeCinemaMatteGeometry,
  computeStabilizeMonitorTransform,
  DEFAULT_CINEMA_FRAME_OVERLAY,
  DEFAULT_SPEED_RAMP_UI,
  DEFAULT_STABILIZE_LENS,
  DEFAULT_VOICE_CLEANUP,
  type CinemaFrameOverlaySettings,
  type SpeedRampPresetId,
  type SpeedRampUiState,
  type StabilizeLensSettings,
  type VoiceCleanupSettings,
} from '../utils/videoNleWave3';

export interface VideoEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode?: 'modal' | 'docked';
  studioAudioBlob?: Blob | null;
  studioTrackTitle?: string;
  onSendToExportMediaStudio?: (job: VideoEditorExportJob) => void;
  onSyncActiveSequenceJob?: (job: VideoEditorExportJob | null) => void;
  onSendFrameToPhotoStudio?: (dataUrl: string, name: string) => void;
  onNotify?: (message: string) => void;
}

type InspectorTabId = VideoEditorInspectorTabId;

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

function resolveMonitorCanvasSize(
  aspect: VideoTransformSettings['targetAspect'],
  nativeWidth = 0,
  nativeHeight = 0
): {
  w: number;
  h: number;
} {
  const dims = resolveMonitorCanvasDimensions(aspect, nativeWidth, nativeHeight, 1);
  return { w: dims.logicalW, h: dims.logicalH };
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
  ctx.fillText(`TRGVC DEMO REEL · CAM A${clipIndex + 1}`, 18, 24);
  ctx.restore();
}

function drawDemoPicturePlate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: 'sunset-card' | 'studio-badge' | 'neon-frame' | undefined,
  label: string
): void {
  ctx.save();
  if (style === 'studio-badge') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.03);
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42, Math.min(w, h) * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.max(11, Math.round(h * 0.14))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('TRGVC', w * 0.5, h * 0.78);
  } else {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#312e81');
    grad.addColorStop(0.55, '#7c3aed');
    grad.addColorStop(1, '#f97316');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 237, 213, 0.9)';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.44, Math.min(w, h) * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, h * 0.68, w, h * 0.32);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.max(10, Math.round(h * 0.13))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label.replace(/\.[^/.]+$/, '').slice(0, 22), w * 0.5, h * 0.87);
  }
  ctx.restore();
}

function drawVfxOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vfxInput: string | readonly string[],
  vignetteSlider: number,
  t: number,
  vfxMixPct = 100,
  grainAmount = 0
): void {
  const mix = Math.max(0, Math.min(1, vfxMixPct / 100));
  const ids = Array.isArray(vfxInput)
    ? vfxInput
    : typeof vfxInput === 'string' && vfxInput !== 'vfx-none'
      ? [vfxInput]
      : [];
  const kinds = new Set<string>();
  for (const id of ids) {
    const spec = VIDEO_VFX_PRESETS.find((v) => v.id === id);
    if (spec?.canvasOverlayKind && spec.canvasOverlayKind !== 'none') {
      kinds.add(spec.canvasOverlayKind);
    }
  }

  const effectiveVignette = Math.max(
    vignetteSlider,
    kinds.has('vignette-heavy') ? 0.72 * mix : 0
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

  if (mix <= 0.01 && grainAmount <= 0.01) return;

  ctx.save();
  ctx.globalAlpha = mix;

  if (kinds.has('letterbox')) {
    const barH = Math.round(h * 0.12);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  }
  if (kinds.has('scanlines')) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < h; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }
    const bandY = ((t * 95) % h) | 0;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, bandY, w, 8);
  }
  if (kinds.has('grain') || grainAmount > 0.02) {
    const density = Math.round((kinds.has('grain') ? 220 : 0) + grainAmount * 360);
    const alpha = Math.min(0.24, (kinds.has('grain') ? 0.09 : 0) + grainAmount * 0.16);
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    for (let i = 0; i < density; i++) {
      const gx = ((Math.sin(i * 78.233 + t * 50) * 43758.5453) % 1 + 1) % 1;
      const gy = ((Math.sin(i * 12.989 + t * 37) * 24634.6345) % 1 + 1) % 1;
      ctx.fillRect(gx * w, gy * h, 1.5, 1.5);
    }
  }
  if (kinds.has('chromatic')) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 230, 255, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.strokeStyle = 'rgba(255, 50, 100, 0.35)';
    ctx.strokeRect(7, 5, w - 14, h - 10);
    ctx.restore();
  }
  if (kinds.has('ae-glow')) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    glow.addColorStop(0, 'rgba(120, 200, 255, 0.24)');
    glow.addColorStop(0.55, 'rgba(77, 166, 255, 0.1)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (kinds.has('lens-flare')) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const flareY = h * (0.38 + Math.sin(t * 0.7) * 0.06);
    const streak = ctx.createLinearGradient(0, flareY, w, flareY);
    streak.addColorStop(0, 'rgba(38, 128, 235, 0)');
    streak.addColorStop(0.32, 'rgba(77, 196, 255, 0.28)');
    streak.addColorStop(0.5, 'rgba(235, 248, 255, 0.55)');
    streak.addColorStop(0.68, 'rgba(77, 196, 255, 0.28)');
    streak.addColorStop(1, 'rgba(38, 128, 235, 0)');
    ctx.fillStyle = streak;
    ctx.fillRect(0, flareY - Math.max(3, h * 0.012), w, Math.max(6, h * 0.024));
    const halo = ctx.createRadialGradient(w * 0.5, flareY, 2, w * 0.5, flareY, w * 0.24);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
    halo.addColorStop(0.45, 'rgba(90, 180, 255, 0.16)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (kinds.has('film-burn')) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const shiftX = w * (0.14 + Math.sin(t * 0.9) * 0.08);
    const burn = ctx.createRadialGradient(shiftX, h * 0.25, 10, shiftX, h * 0.3, Math.max(w, h) * 0.55);
    burn.addColorStop(0, 'rgba(255, 140, 45, 0.42)');
    burn.addColorStop(0.45, 'rgba(235, 65, 95, 0.22)');
    burn.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = burn;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (kinds.has('glitch-tear')) {
    ctx.save();
    const bandCount = 5;
    for (let i = 0; i < bandCount; i++) {
      const seed = Math.sin(i * 41.3 + Math.floor(t * 14) * 19.7);
      const y = (((seed * 43758.5) % 1 + 1) % 1) * h;
      const bandH = 4 + (i % 3) * 5;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 235, 255, 0.22)' : 'rgba(255, 45, 120, 0.22)';
      ctx.fillRect(0, y, w, bandH);
    }
    ctx.restore();
  }
  if (kinds.has('halftone')) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    const step = Math.max(8, Math.round(Math.min(w, h) / 68));
    for (let y = step / 2; y < h; y += step) {
      for (let x = step / 2; x < w; x += step) {
        ctx.fillRect(x, y, 1.8, 1.8);
      }
    }
    ctx.restore();
  }
  if (kinds.has('motion-streak')) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const streak = ctx.createLinearGradient(0, 0, w, 0);
    streak.addColorStop(0, 'rgba(255,255,255,0.08)');
    streak.addColorStop(0.5, 'rgba(255,255,255,0)');
    streak.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = streak;
    for (let y = 10; y < h; y += 18) {
      ctx.fillRect(0, y, w, 1.5);
    }
    ctx.restore();
  }
  if (kinds.has('radial-blur')) {
    ctx.save();
    const radial = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    radial.addColorStop(0, 'rgba(0,0,0,0)');
    radial.addColorStop(0.75, 'rgba(255,255,255,0.07)');
    radial.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (kinds.has('8mm-gate')) {
    ctx.save();
    ctx.strokeStyle = '#070707';
    ctx.lineWidth = Math.max(16, Math.round(Math.min(w, h) * 0.045));
    ctx.strokeRect(0, 0, w, h);
    // Film sprocket cutout on left border
    const jitterY = Math.sin(t * 28) * 1.5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(4, h * 0.44 + jitterY, 7, h * 0.12);
    ctx.restore();
  }
  if (kinds.has('duotone-cyan')) {
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = 'rgba(0, 212, 255, 0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (kinds.has('duotone-amber')) {
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = 'rgba(245, 158, 11, 0.42)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (kinds.has('rec-hud')) {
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
  }
  if (kinds.has('frame-border')) {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
  }
  ctx.restore();
}

function drawTitleOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: VideoTitleOverlaySettings
): void {
  if (!title.enabled) return;
  const headline = (title.headline || 'TRGVC STUDIO').trim();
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


export function VideoEditorModal({
  isOpen,
  onClose,
  mode = 'modal',
  studioAudioBlob = null,
  studioTrackTitle = 'TRGVC Studio Track',
  onNotify,
  onSendToExportMediaStudio,
  onSyncActiveSequenceJob,
  onSendFrameToPhotoStudio,
}: VideoEditorModalProps) {
  const isDocked = mode === 'docked';
  const [activeTab, setActiveTab] = useState<InspectorTabId>('edit');
  const [effectsSubMenu, setEffectsSubMenu] = useState<
    'motion' | 'keying' | 'vfx' | 'stabilize' | 'transitions' | 'profx'
  >('motion');
  const [colorSubMenu, setColorSubMenu] = useState<'grade' | 'curves' | 'luts'>('grade');
  const [editSubMenu, setEditSubMenu] = useState<'clip' | 'smart' | 'speed'>('clip');
  const [audioSubMenu, setAudioSubMenu] = useState<'mixer' | 'essential' | 'voice'>('mixer');
  const [graphicsSubMenu, setGraphicsSubMenu] = useState<'titles' | 'frame'>('titles');
  const [speedRampUi, setSpeedRampUi] = useState<SpeedRampUiState>(DEFAULT_SPEED_RAMP_UI);
  const [cinemaFrameOverlay, setCinemaFrameOverlay] = useState<CinemaFrameOverlaySettings>(
    DEFAULT_CINEMA_FRAME_OVERLAY
  );
  const [stabilizeLens, setStabilizeLens] = useState<StabilizeLensSettings>(DEFAULT_STABILIZE_LENS);
  const [voiceCleanup, setVoiceCleanup] = useState<VoiceCleanupSettings>(DEFAULT_VOICE_CLEANUP);
  const [compareSplitPct, setCompareSplitPct] = useState<number>(50);
  const [toneCurves, setToneCurves] = useState<VideoToneCurvesState>(() => ({
    ...DEFAULT_VIDEO_TONE_CURVES,
    rgb: { ...DEFAULT_VIDEO_TONE_CURVES.rgb },
    red: { ...DEFAULT_VIDEO_TONE_CURVES.red },
    green: { ...DEFAULT_VIDEO_TONE_CURVES.green },
    blue: { ...DEFAULT_VIDEO_TONE_CURVES.blue },
  }));
  const [essentialSoundRole, setEssentialSoundRole] = useState<EssentialSoundRoleId>('dialogue');
  const [essentialDuckingPct, setEssentialDuckingPct] = useState<number>(25);
  const [loudnessTarget, setLoudnessTarget] = useState<LoudnessTargetId>('youtube-14');
  const [vfxCatFilter, setVfxCatFilter] = useState<string>('all');
  const [sequenceVfxIds, setSequenceVfxIds] = useState<string[]>([]);
  const [shuttleRate, setShuttleRate] = useState<ShuttleRate>(0);
  const [monitorZoom, setMonitorZoom] = useState<MonitorZoomPreset>('fit');
  const [assets, setAssets] = useState<UploadedVideoAsset[]>([]);
  const assetsRef = useRef<UploadedVideoAsset[]>([]);
  assetsRef.current = assets;
  const [clipWaveforms, setClipWaveforms] = useState<Record<number, number[]>>({});
  const waveformDecodingRef = useRef<Set<number>>(new Set());
  const [autoProxyEnabled, setAutoProxyEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('trgvc-studio:auto-proxy-enabled') === '1';
    } catch {
      return false;
    }
  });
  const autoProxyEnabledRef = useRef<boolean>(autoProxyEnabled);
  autoProxyEnabledRef.current = autoProxyEnabled;
  const projectFileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRelinkState, setPendingRelinkState] = useState<{
    project: TrgvcProjectDocument;
    missing: MissingProjectMediaEntry[];
  } | null>(null);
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
  const [clips, setClips] = useState<VideoClipItem[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string>('');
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
  const [motionKeyframes, setMotionKeyframes] = useState<VideoMotionKeyframeState>(() => ({
    ...DEFAULT_VIDEO_MOTION_KEYFRAMES,
  }));
  const [chromaKey, setChromaKey] = useState<VideoChromaKeySettings>(() => ({
    ...DEFAULT_VIDEO_CHROMA_KEY,
  }));
  const [frameMask, setFrameMask] = useState<VideoFrameMaskSettings>(() => ({
    ...DEFAULT_VIDEO_FRAME_MASK,
  }));
  const [audioMixer, setAudioMixer] = useState<VideoAudioMixerSettings>(() => ({
    ...DEFAULT_VIDEO_AUDIO_MIXER,
  }));
  const [compareSplitActive, setCompareSplitActive] = useState<boolean>(false);
  const [liveScope, setLiveScope] = useState<VideoScopeAnalysis | null>(null);
  const lastScopeSampleMsRef = useRef<number>(0);

  const [colorCatFilter, setColorCatFilter] = useState<string>('all');
  const [featureSearch, setFeatureSearch] = useState<string>('');
  const [featureGroupFilter, setFeatureGroupFilter] = useState<'all' | ProVideoFeatureGroup>('all');
  const [lastAppliedFeatureId, setLastAppliedFeatureId] = useState<string | null>(null);
  const [toolsCatalogMode, setToolsCatalogMode] = useState<VideoToolsCatalogMode>('apex1000');
  const [apex1000Category, setApex1000Category] = useState<VideoApex1000Category | 'all'>('all');
  const [apex1000Search, setApex1000Search] = useState<string>('');
  const [lastAppliedApex1000Id, setLastAppliedApex1000Id] = useState<string | null>(null);
  const [pinnedApex1000Ids, setPinnedApex1000Ids] = useState<string[]>([
    've2200-magnetic-easy-cut-5',
    've2200-audio-crossfade-master-13',
    've2200-cinema-luts-world-1',
    've2200-shorts-reels-creator-1',
  ]);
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
  const quadrantGridRef = useRef<HTMLDivElement | null>(null);
  const [topRowPct, setTopRowPct] = useState<number>(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorTopPct);
  const [topLeftPx, setTopLeftPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftTopPx
  );
  const [bottomLeftPx, setBottomLeftPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftBottomPx
  );
  const dragStartTopPctRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorTopPct);
  const dragStartTopLeftPxRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftTopPx);
  const dragStartBottomLeftPxRef = useRef<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftBottomPx
  );

  useEffect(() => {
    const handleReset = () => {
      setTopRowPct(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorTopPct);
      setTopLeftPx(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftTopPx);
      setBottomLeftPx(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftBottomPx);
    };
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleReset);
  }, []);
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [selectedClipIds, setSelectedClipIds] = useState<string[]>([]);
  const [activeTransitionTarget, setActiveTransitionTarget] =
    useState<TransitionTargetRef | null>(null);
  const [selectedOverlayIds, setSelectedOverlayIds] = useState<string[]>([]);
  const [selectedAudioIds, setSelectedAudioIds] = useState<string[]>([]);
  const [selectedTitleIds, setSelectedTitleIds] = useState<string[]>([]);
  const [brollClips, setBrollClips] = useState<BrollOverlayClip[]>([]);
  const [audioClips, setAudioClips] = useState<AudioTrackClip[]>([]);
  const [titleClips, setTitleClips] = useState<TitleTrackClip[]>([]);
  const [gaussianBlurs, setGaussianBlurs] = useState<GaussianBlurClip[]>([]);
  const [selectedGaussianBlurId, setSelectedGaussianBlurId] = useState<string | null>(null);
  const [monitorTransformEnabled, setMonitorTransformEnabled] = useState<boolean>(false);
  const [pictureAssets, setPictureAssets] = useState<MediaBinAssetItem[]>([]);
  const [audioAssets, setAudioAssets] = useState<MediaBinAssetItem[]>([]);
  const [markers, setMarkers] = useState<TimelineMarker[]>([]);
  const [inOut, setInOut] = useState<TimelineInOutRange>({ inSec: null, outSec: null });
  const [timelineZoomPct, setTimelineZoomPct] = useState<number>(100);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [magneticRippleEnabled, setMagneticRippleEnabled] = useState<boolean>(true);
  const [toolMode, setToolMode] = useState<TimelineToolMode>('select');
  const [activeNleTool, setActiveNleTool] = useState<ExtendedNleToolId>('select');
  const [leftDockTab, setLeftDockTab] = useState<'inspector' | 'source' | 'markers' | 'history'>(
    'inspector'
  );
  const [sourceAssetIndex, setSourceAssetIndex] = useState<number>(0);
  const [colorWheels, setColorWheels] = useState<VideoColorWheelsState>(() => ({
    ...DEFAULT_COLOR_WHEELS,
    shadows: { ...DEFAULT_COLOR_WHEELS.shadows },
    midtones: { ...DEFAULT_COLOR_WHEELS.midtones },
    highlights: { ...DEFAULT_COLOR_WHEELS.highlights },
  }));
  const [captions, setCaptions] = useState<VideoCaptionCue[]>([]);
  const [captionStyle, setCaptionStyle] = useState<CaptionVisualStyleId>('broadcast-box');
  const [captionsBurnIn, setCaptionsBurnIn] = useState<boolean>(true);
  const [copiedAttrs, setCopiedAttrs] = useState<CopiedClipAttributes | null>(null);
  const [pasteMask, setPasteMask] = useState<PasteAttributeMask>(() => ({
    ...DEFAULT_PASTE_ATTRIBUTE_MASK,
  }));
  const [speedInterpolation, setSpeedInterpolation] =
    useState<SpeedInterpolationMode>('frame-blending');
  const [activeWorkspacePreset, setActiveWorkspacePreset] =
    useState<NleWorkspacePresetId>('editing');
  const [timecodeDisplay, setTimecodeDisplay] = useState<TimecodeDisplayFormat>('smpte');
  const [monitorGuideMode, setMonitorGuideMode] = useState<MonitorGuideMode>('off');
  const [tracks, setTracks] = useState<TimelineTrackState[]>(() =>
    DEFAULT_TIMELINE_TRACKS.map((t) => ({ ...t }))
  );
  const [historyPast, setHistoryPast] = useState<
    Array<{
      id: string;
      label: string;
      timestamp: string;
      clips: VideoClipItem[];
      brollClips: BrollOverlayClip[];
      audioClips: AudioTrackClip[];
      tracks: TimelineTrackState[];
      markers: TimelineMarker[];
    }>
  >([]);
  const [historyFuture, setHistoryFuture] = useState<
    Array<{
      id: string;
      label: string;
      timestamp: string;
      clips: VideoClipItem[];
      brollClips: BrollOverlayClip[];
      audioClips: AudioTrackClip[];
      tracks: TimelineTrackState[];
      markers: TimelineMarker[];
    }>
  >([]);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgressLabel, setExportProgressLabel] = useState<string>('');
  const [directExportStatus, setDirectExportStatus] = useState<VideoExportJobStatus | null>(null);
  const directExportJobIdRef = useRef<string | null>(null);
  const directExportPollRef = useRef<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const outgoingVideoElRef = useRef<HTMLVideoElement | null>(null);
  const overlayVideoElRef = useRef<HTMLVideoElement | null>(null);
  const lastOverlayVideoUrlRef = useRef<string>('');
  const overlayVideoElV3Ref = useRef<HTMLVideoElement | null>(null);
  const lastOverlayVideoV3UrlRef = useRef<string>('');
  const gaussScratchSrcRef = useRef<HTMLCanvasElement | null>(null);
  const gaussScratchBlurRef = useRef<HTMLCanvasElement | null>(null);
  const v2OffscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fromCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const toCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pictureInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const pictureImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const extraAudioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const clipCounterRef = useRef<number>(2);
  const lastLoadedUrlRef = useRef<string>('');
  const lastOutgoingUrlRef = useRef<string>('');
  const pendingPrimarySeekRef = useRef<number | null>(null);
  const pendingOutgoingSeekRef = useRef<number | null>(null);
  const lastPrimarySeekMsRef = useRef<number>(0);
  const lastOutgoingSeekMsRef = useRef<number>(0);
  const deckShouldPlayRef = useRef<{ A: boolean; B: boolean }>({ A: false, B: false });
  const lastDecodedFrameRef = useRef<HTMLCanvasElement | null>(null);
  const playheadRef = useRef<number>(0);
  playheadRef.current = playheadSec;

  const showNotice = useCallback(
    (msg: string) => {
      setStatusMessage(msg);
      if (onNotify) {
        queueMicrotask(() => onNotify(msg));
      }
    },
    [onNotify]
  );

  const pushTimelineHistory = useCallback(
    (label = 'Timeline Edit') => {
      const now = new Date();
      const timestamp = now.toTimeString().slice(0, 8);
      setHistoryPast((prev) => [
        ...prev.slice(-24),
        {
          id: `hist-${Date.now()}-${prev.length}`,
          label,
          timestamp,
          clips: clips.map((c) => ({ ...c })),
          brollClips: brollClips.map((b) => ({ ...b })),
          audioClips: audioClips.map((a) => ({ ...a })),
          tracks: tracks.map((t) => ({ ...t })),
          markers: markers.map((m) => ({ ...m })),
        },
      ]);
      setHistoryFuture([]);
    },
    [audioClips, brollClips, clips, markers, tracks]
  );

  const handleUndoTimeline = useCallback(() => {
    setHistoryPast((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      const now = new Date();
      setHistoryFuture((fut) => [
        {
          id: `hist-redo-${Date.now()}`,
          label: last.label,
          timestamp: now.toTimeString().slice(0, 8),
          clips: clips.map((c) => ({ ...c })),
          brollClips: brollClips.map((b) => ({ ...b })),
          audioClips: audioClips.map((a) => ({ ...a })),
          tracks: tracks.map((t) => ({ ...t })),
          markers: markers.map((m) => ({ ...m })),
        },
        ...fut.slice(0, 24),
      ]);
      setClips(last.clips);
      setBrollClips(last.brollClips);
      setAudioClips(last.audioClips);
      setTracks(last.tracks);
      setMarkers(last.markers);
      if (last.clips[0]) setSelectedClipId(last.clips[0].id);
      showNotice(`Undid: ${last.label}`);
      return prev.slice(0, -1);
    });
  }, [audioClips, brollClips, clips, markers, showNotice, tracks]);

  const handleRedoTimeline = useCallback(() => {
    setHistoryFuture((prev) => {
      if (prev.length === 0) return prev;
      const [next, ...rest] = prev;
      const now = new Date();
      setHistoryPast((past) => [
        ...past.slice(-24),
        {
          id: `hist-undo-${Date.now()}`,
          label: next.label,
          timestamp: now.toTimeString().slice(0, 8),
          clips: clips.map((c) => ({ ...c })),
          brollClips: brollClips.map((b) => ({ ...b })),
          audioClips: audioClips.map((a) => ({ ...a })),
          tracks: tracks.map((t) => ({ ...t })),
          markers: markers.map((m) => ({ ...m })),
        },
      ]);
      setClips(next.clips);
      setBrollClips(next.brollClips);
      setAudioClips(next.audioClips);
      setTracks(next.tracks);
      setMarkers(next.markers);
      if (next.clips[0]) setSelectedClipId(next.clips[0].id);
      showNotice(`Redid: ${next.label}`);
      return rest;
    });
  }, [audioClips, brollClips, clips, markers, showNotice, tracks]);

  const handleJumpToHistoryIndex = useCallback(
    (targetIdx: number) => {
      if (targetIdx < 0 || targetIdx >= historyPast.length) return;
      const target = historyPast[targetIdx];
      if (!target) return;
      const now = new Date();
      const currentSnapshot = {
        id: `hist-jump-${Date.now()}`,
        label: 'Before History Restore',
        timestamp: now.toTimeString().slice(0, 8),
        clips: clips.map((c) => ({ ...c })),
        brollClips: brollClips.map((b) => ({ ...b })),
        audioClips: audioClips.map((a) => ({ ...a })),
        tracks: tracks.map((t) => ({ ...t })),
        markers: markers.map((m) => ({ ...m })),
      };
      const remainingPast = historyPast.slice(0, targetIdx);
      const movedToFuture = [...historyPast.slice(targetIdx + 1), currentSnapshot];
      setHistoryPast(remainingPast);
      setHistoryFuture(movedToFuture);
      setClips(target.clips);
      setBrollClips(target.brollClips);
      setAudioClips(target.audioClips);
      setTracks(target.tracks);
      setMarkers(target.markers);
      if (target.clips[0]) {
        setSelectedClipId(target.clips[0].id);
        setSelectedClipIds([target.clips[0].id]);
      }
      showNotice(`Restored history state: ${target.label}`);
    },
    [audioClips, brollClips, clips, historyPast, markers, showNotice, tracks]
  );

  const historyEntryViews = useMemo<VideoHistoryEntryView[]>(
    () =>
      historyPast.map((entry) => ({
        id: entry.id,
        label: entry.label,
        timestamp: entry.timestamp,
        clipCount: entry.clips.length,
      })),
    [historyPast]
  );

  const handleSelectNleTool = useCallback(
    (toolId: ExtendedNleToolId) => {
      const spec = getNleToolSpec(toolId);
      setActiveNleTool(toolId);
      setToolMode(spec.baseTimelineMode);
      setMultiSelectMode(false);
      if (toolId === 'type') {
        setActiveTab('titles');
        setLeftDockTab('inspector');
      }
      showNotice(`${spec.label} (${spec.shortcut}) — ${spec.description}`);
    },
    [showNotice]
  );

  const handleApplyWorkspacePreset = useCallback(
    (presetId: NleWorkspacePresetId) => {
      const preset = NLE_WORKSPACE_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setActiveWorkspacePreset(presetId);
      setActiveTab(preset.inspectorTab);
      setLeftDockTab('inspector');
      setShowMediaBin(preset.showMediaBin);
      setTopLeftPx(preset.topLeftPx);
      setBottomLeftPx(preset.bottomLeftPx);
      setTopRowPct(preset.topRowPct);
      showNotice(`Workspace Layout: ${preset.label}`);
    },
    [showNotice]
  );

  const handleThreePointEditFromSource = useCallback(
    (source: SourceMonitorClipInput, editMode: ThreePointEditMode) => {
      pushTimelineHistory(editMode === 'insert' ? 'Insert from Source' : 'Overwrite from Source');
      const nextId = `clip-src-${clipCounterRef.current++}`;
      const result = applyThreePointEdit(
        clips,
        playheadRef.current,
        source,
        editMode,
        nextId
      );
      setClips(result.clips);
      setSelectedClipId(result.insertedClipId);
      setSelectedClipIds([result.insertedClipId]);
      setPlayheadSec(result.newPlayheadSec);
      showNotice(
        `${editMode === 'insert' ? 'Inserted' : 'Overwrote'} "${source.name}" (${(source.outSec - source.inSec).toFixed(2)}s) at ${formatSequenceTimecodeDisplay(playheadRef.current, exportOptions.fps, timecodeDisplay)}`
      );
    },
    [clips, exportOptions.fps, pushTimelineHistory, showNotice, timecodeDisplay]
  );

  const handleAutoBalanceColor = useCallback(() => {
    setGrade((prev) => ({
      ...prev,
      presetId: 'custom',
      brightness: 0.04,
      contrast: 1.12,
      saturation: 1.08,
      temperature: 4,
    }));
    setColorWheels({
      shadows: { x: -0.06, y: -0.05, luma: -4 },
      midtones: { x: 0.04, y: 0.02, luma: 3 },
      highlights: { x: 0.05, y: 0.04, luma: 5 },
      vibrance: 14,
      fadedFilm: 0,
    });
    showNotice('Auto Match balanced exposure, shadows, midtones & vibrance');
  }, [showNotice]);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  // Clean up object URLs & audio/video decks on unmount
  useEffect(() => {
    const deckAEl = videoElRef.current;
    const deckBEl = outgoingVideoElRef.current;
    return () => {
      deckAEl?.pause();
      deckBEl?.pause();
      for (const a of assets) {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      }
      for (const el of extraAudioElsRef.current.values()) {
        el.pause();
      }
      extraAudioElsRef.current.clear();
    };
  }, [assets]);

  // Pause both video decks immediately if modal closes
  useEffect(() => {
    if (!isOpen) {
      videoElRef.current?.pause();
      outgoingVideoElRef.current?.pause();
    }
  }, [isOpen]);

  const timelineSlots = useMemo(() => buildTimelineLayout(clips), [clips]);
  const totalDurationSec = useMemo(() => {
    const base = computeSequenceTotalDurationSec(clips, brollClips, audioClips);
    let maxTitleEnd = 0;
    for (const tc of titleClips) {
      maxTitleEnd = Math.max(maxTitleEnd, tc.startSec + tc.durationSec);
    }
    return Math.max(base, maxTitleEnd);
  }, [clips, brollClips, audioClips, titleClips]);
  const activeTransition = useMemo(
    () => resolveActiveTransitionAtTime(timelineSlots, playheadSec),
    [timelineSlots, playheadSec]
  );
  const activePlayheadClip = useMemo(
    () => resolveActiveClipAtTimelineTime(clips, playheadSec),
    [clips, playheadSec]
  );
  const dualDeckPlan = useMemo(
    () =>
      resolveDualDeckTransitionPlan({
        slots: timelineSlots,
        activeSlot: activePlayheadClip?.slot ?? null,
        activeSourceTimeSec: activePlayheadClip?.sourceTimeSec ?? 0,
        activeTransition,
        playheadSec,
        isPlaying,
      }),
    [timelineSlots, activePlayheadClip, activeTransition, playheadSec, isPlaying]
  );
  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) ?? clips[0] ?? null,
    [clips, selectedClipId]
  );
  const selectedAudioClip = useMemo(
    () =>
      selectedAudioIds.length === 1
        ? audioClips.find((a) => a.id === selectedAudioIds[0]) ?? null
        : null,
    [audioClips, selectedAudioIds]
  );
  const selectedOverlayClip = useMemo(
    () =>
      selectedOverlayIds.length === 1
        ? brollClips.find((b) => b.id === selectedOverlayIds[0]) ?? null
        : null,
    [brollClips, selectedOverlayIds]
  );
  const selectedTitleClip = useMemo(
    () =>
      selectedTitleIds.length === 1
        ? titleClips.find((t) => t.id === selectedTitleIds[0]) ?? null
        : null,
    [titleClips, selectedTitleIds]
  );
  const selectedGaussianBlur = useMemo(
    () =>
      selectedGaussianBlurId
        ? gaussianBlurs.find((g) => g.id === selectedGaussianBlurId) ?? null
        : null,
    [gaussianBlurs, selectedGaussianBlurId]
  );

  // Sync dedicated V2 + V3 Overlay Video Decks so uploaded videos across V2 & V3 render real frames simultaneously
  useEffect(() => {
    if (!isOpen) return;
    const activeLayers = resolveActiveVisualLayersAtTime(tracks, brollClips, playheadSec);
    const activeUploadedVideos = activeLayers.filter(
      (l) => l.clip.sourceKind === 'upload' && l.clip.mediaKind !== 'picture' && l.track.kind !== 'picture'
    );

    const syncDeck = (
      ovEl: HTMLVideoElement | null,
      lastUrlRef: React.MutableRefObject<string>,
      layer: (typeof activeUploadedVideos)[number] | undefined
    ) => {
      if (!ovEl) return;
      if (!layer) {
        if (!ovEl.paused) ovEl.pause();
        return;
      }
      const asset = assets[layer.clip.fileIndex] ?? assets[0] ?? null;
      if (!asset?.previewUrl) return;
      if (lastUrlRef.current !== asset.previewUrl) {
        lastUrlRef.current = asset.previewUrl;
        ovEl.src = asset.previewUrl;
        ovEl.load();
      }
      const targetTime = Math.max(
        0,
        (layer.clip.sourceOffsetSec ?? 0) + layer.localTimeSec
      );
      const drift = Math.abs((ovEl.currentTime || 0) - targetTime);
      if (ovEl.readyState >= 1 && (!isPlaying || drift > 0.25)) {
        try {
          ovEl.currentTime = Math.min(ovEl.duration || targetTime, targetTime);
        } catch {
          // ignore seek errors while buffering
        }
      }
      if (isPlaying && ovEl.paused && ovEl.readyState >= 2) {
        ovEl.muted = true;
        void ovEl.play().catch(() => undefined);
      } else if (!isPlaying && !ovEl.paused) {
        ovEl.pause();
      }
    };

    const v2Layer =
      activeUploadedVideos.find((l) => l.track.id === 'v2') ?? activeUploadedVideos[0];
    const v3Layer =
      activeUploadedVideos.find((l) => l.track.id === 'v3') ??
      activeUploadedVideos.find((l) => l !== v2Layer);

    syncDeck(overlayVideoElRef.current, lastOverlayVideoUrlRef, v2Layer);
    syncDeck(overlayVideoElV3Ref.current, lastOverlayVideoV3UrlRef, v3Layer);
  }, [isOpen, isPlaying, playheadSec, tracks, brollClips, assets]);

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

  const filteredApex1000Features = useMemo(
    () => filterVideoApex1000Features(apex1000Category, apex1000Search),
    [apex1000Category, apex1000Search]
  );

  const handleApplyApex1000Feature = useCallback(
    (featureId: string) => {
      const result = executeVideoApex1000Feature(featureId, {
        clips,
        selectedClipId: selectedClip?.id ?? selectedClipId,
        selectedClipIds,
        playheadSec,
        brollClips,
        audioClips,
        markers,
        inOut,
        timelineZoomPct,
        snapEnabled,
        magneticRippleEnabled,
        toolMode,
        tracks,
        grade,
        transform,
        titleOverlay,
        exportOptions,
        perfConfig,
        audioMixer,
        chromaKey,
        frameMask,
        motionState: motionKeyframes,
      });
      if (!result.applied) {
        showNotice(result.summary);
        return;
      }
      if (
        result.nextClips ||
        result.nextBrollClips ||
        result.nextAudioClips ||
        result.nextMarkers
      ) {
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
      if (result.nextAudioClips) setAudioClips(result.nextAudioClips);
      if (result.nextMarkers) setMarkers(result.nextMarkers);
      if (result.nextInOut) setInOut(result.nextInOut);
      if (typeof result.nextTimelineZoomPct === 'number') {
        setTimelineZoomPct(result.nextTimelineZoomPct);
      }
      if (typeof result.nextSnapEnabled === 'boolean') setSnapEnabled(result.nextSnapEnabled);
      if (typeof result.nextMagneticRippleEnabled === 'boolean') {
        setMagneticRippleEnabled(result.nextMagneticRippleEnabled);
      }
      if (result.nextToolMode) setToolMode(result.nextToolMode);
      if (result.nextTracks) setTracks(result.nextTracks);
      if (result.nextGrade) setGrade(result.nextGrade);
      if (result.nextTransform) setTransform(result.nextTransform);
      if (result.nextTitleOverlay) setTitleOverlay(result.nextTitleOverlay);
      if (result.nextExportOptions) setExportOptions(result.nextExportOptions);
      if (result.nextPerfConfig) setPerfConfig(result.nextPerfConfig);
      if (result.nextAudioMixer) setAudioMixer(result.nextAudioMixer);
      if (result.nextChromaKey) setChromaKey(result.nextChromaKey);
      if (result.nextFrameMask) setFrameMask(result.nextFrameMask);
      if (result.nextMotionState) setMotionKeyframes(result.nextMotionState);
      if (result.downloadFile) {
        downloadTextArtifact(
          result.downloadFile.content,
          result.downloadFile.filename,
          result.downloadFile.mime
        );
      }
      setLastAppliedApex1000Id(featureId);
      showNotice(result.summary);
    },
    [
      audioClips,
      audioMixer,
      brollClips,
      chromaKey,
      clips,
      exportOptions,
      frameMask,
      grade,
      inOut,
      magneticRippleEnabled,
      markers,
      motionKeyframes,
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

  const togglePinApex1000 = useCallback((featureId: string) => {
    setPinnedApex1000Ids((prev) =>
      prev.includes(featureId) ? prev.filter((id) => id !== featureId) : [featureId, ...prev]
    );
  }, []);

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

  const handleDeleteMultiTrackSelection = useCallback(
    (v1Ids: readonly string[], overlayIds: readonly string[], audioIds: readonly string[]) => {
      const v1Track = tracks.find((t) => t.id === 'v1');
      const allowedV1Ids = v1Track?.locked ? [] : v1Ids;
      const res = removeMultiTrackSelection({
        clips,
        brollClips,
        audioClips,
        v1Ids: allowedV1Ids,
        overlayIds,
        audioIds,
        currentSelectedV1Id: selectedClipId,
      });
      if (res.removedCount === 0) {
        if (v1Track?.locked && v1Ids.length > 0) {
          showNotice('Unlock Track V1 to delete V1 clips');
        }
        return;
      }
      pushTimelineHistory();
      setClips(res.clips);
      setBrollClips(res.brollClips);
      setAudioClips(res.audioClips);
      setSelectedClipId(res.nextSelectedV1Id);
      setSelectedClipIds(res.nextSelectedV1Id ? [res.nextSelectedV1Id] : []);
      setSelectedOverlayIds([]);
      setSelectedAudioIds([]);
      if (res.clips.length === 0) {
        setIsPlaying(false);
        setPlayheadSec(0);
      }
      showNotice(
        res.removedCount === 1
          ? 'Deleted 1 selected item from timeline (Ctrl+Z to undo)'
          : `Deleted ${res.removedCount} selected items simultaneously (Ctrl+Z to undo)`
      );
    },
    [audioClips, brollClips, clips, pushTimelineHistory, selectedClipId, showNotice, tracks]
  );

  const handleDeleteCurrentSelection = useCallback(() => {
    if (selectedGaussianBlurId) {
      pushTimelineHistory();
      setGaussianBlurs((prev) => prev.filter((gb) => gb.id !== selectedGaussianBlurId));
      setSelectedGaussianBlurId(null);
      showNotice('Deleted Gaussian Blur clip from FX · Gauss track');
      if (
        selectedClipIds.length === 0 &&
        selectedOverlayIds.length === 0 &&
        selectedAudioIds.length === 0 &&
        selectedTitleIds.length === 0
      ) {
        return;
      }
    }
    if (selectedTitleIds.length > 0) {
      const t1Track = tracks.find((t) => t.id === 't1');
      if (t1Track?.locked) {
        showNotice('Unlock Track T1 to delete title clips');
        return;
      }
      pushTimelineHistory();
      const removeSet = new Set(selectedTitleIds);
      setTitleClips((prev) => prev.filter((tc) => !removeSet.has(tc.id)));
      setSelectedTitleIds([]);
      showNotice(
        selectedTitleIds.length === 1
          ? 'Deleted 1 title clip from Track T1'
          : `Deleted ${selectedTitleIds.length} title clips from Track T1`
      );
      if (selectedClipIds.length === 0 && selectedOverlayIds.length === 0 && selectedAudioIds.length === 0) {
        return;
      }
    }
    const v1Ids =
      selectedClipIds.length > 0
        ? selectedClipIds
        : selectedOverlayIds.length === 0 &&
            selectedAudioIds.length === 0 &&
            selectedTitleIds.length === 0 &&
            selectedClip
          ? [selectedClip.id]
          : [];
    handleDeleteMultiTrackSelection(v1Ids, selectedOverlayIds, selectedAudioIds);
  }, [
    handleDeleteMultiTrackSelection,
    pushTimelineHistory,
    selectedAudioIds,
    selectedClip,
    selectedClipIds,
    selectedGaussianBlurId,
    selectedOverlayIds,
    selectedTitleIds,
    showNotice,
    tracks,
  ]);

  const handleClearTimeline = useCallback(() => {
    if (
      clips.length === 0 &&
      brollClips.length === 0 &&
      audioClips.length === 0 &&
      titleClips.length === 0 &&
      gaussianBlurs.length === 0
    ) {
      return;
    }
    pushTimelineHistory();
    setClips([]);
    setBrollClips([]);
    setAudioClips([]);
    setTitleClips([]);
    setGaussianBlurs([]);
    setSelectedClipId('');
    setSelectedClipIds([]);
    setSelectedOverlayIds([]);
    setSelectedAudioIds([]);
    setSelectedTitleIds([]);
    setSelectedGaussianBlurId(null);
    setMultiSelectMode(false);
    setIsPlaying(false);
    setPlayheadSec(0);
    showNotice('Cleared timeline (Ctrl+Z to undo)');
  }, [audioClips.length, brollClips.length, clips.length, gaussianBlurs.length, pushTimelineHistory, showNotice, titleClips.length]);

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
      if (
        e.key === 'Escape' &&
        (multiSelectMode ||
          selectedClipIds.length > 1 ||
          selectedOverlayIds.length > 0 ||
          selectedAudioIds.length > 0 ||
          selectedTitleIds.length > 0 ||
          Boolean(selectedGaussianBlurId))
      ) {
        e.preventDefault();
        setMultiSelectMode(false);
        setSelectedOverlayIds([]);
        setSelectedAudioIds([]);
        setSelectedTitleIds([]);
        setSelectedGaussianBlurId(null);
        setSelectedClipIds(selectedClip ? [selectedClip.id] : []);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (
          clips.length > 0 ||
          selectedOverlayIds.length > 0 ||
          selectedAudioIds.length > 0 ||
          selectedTitleIds.length > 0 ||
          Boolean(selectedGaussianBlurId)
        ) {
          e.preventDefault();
          handleDeleteCurrentSelection();
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => {
          const next = !p;
          setShuttleRate(next ? 1 : 0);
          return next;
        });
      } else if (e.key.toLowerCase() === 'l' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShuttleRate((prev) => {
          const next = stepShuttleRate(prev, 'l');
          setIsPlaying(next !== 0);
          showNotice(`Shuttle Transport: ${formatShuttleBadge(next)}`);
          return next;
        });
      } else if (e.key.toLowerCase() === 'j' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShuttleRate((prev) => {
          const next = stepShuttleRate(prev, 'j');
          setIsPlaying(next !== 0);
          showNotice(`Shuttle Transport: ${formatShuttleBadge(next)}`);
          return next;
        });
      } else if (e.key.toLowerCase() === 'k' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShuttleRate(0);
        setIsPlaying(false);
      } else if (e.key === ',' || (e.key === 'ArrowLeft' && !e.altKey)) {
        e.preventDefault();
        const delta = e.shiftKey ? -10 : -1;
        setIsPlaying(false);
        setShuttleRate(0);
        setPlayheadSec((p) => stepFrameTime(p, delta, exportOptions.fps, totalDurationSec));
      } else if (e.key === '.' || (e.key === 'ArrowRight' && !e.altKey)) {
        e.preventDefault();
        const delta = e.shiftKey ? 10 : 1;
        setIsPlaying(false);
        setShuttleRate(0);
        setPlayheadSec((p) => stepFrameTime(p, delta, exportOptions.fps, totalDurationSec));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setPlayheadSec(inOut.inSec ?? 0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setPlayheadSec(inOut.outSec ?? totalDurationSec);
      } else if (e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setPerfConfig((prev) => {
          const nextBypass = !(prev.bypassColorPreview || prev.bypassVfxPreview);
          showNotice(nextBypass ? 'Global FX Bypass: ON (Raw Source)' : 'Global FX Bypass: OFF (Graded + VFX)');
          return { ...prev, bypassColorPreview: nextBypass, bypassVfxPreview: nextBypass };
        });
      } else if (e.key.toLowerCase() === 'v' && !e.ctrlKey && !e.metaKey) {
        handleSelectNleTool('select');
      } else if (e.key.toLowerCase() === 'a' && !e.ctrlKey && !e.metaKey) {
        handleSelectNleTool('track-forward');
      } else if (e.key.toLowerCase() === 'b' && !e.ctrlKey && !e.metaKey) {
        handleSelectNleTool('ripple');
      } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
        handleSelectNleTool('rate-stretch');
      } else if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey) {
        handleSelectNleTool('razor');
      } else if (e.key.toLowerCase() === 'y' && !e.ctrlKey && !e.metaKey) {
        handleSelectNleTool('slip');
      } else if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey) {
        handleSelectNleTool('hand');
      } else if (e.key.toLowerCase() === 't' && !e.ctrlKey && !e.metaKey) {
        handleSelectNleTool('type');
      } else if (e.key.toLowerCase() === 'q' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        pushTimelineHistory();
        if (selectedAudioClip) {
          const aRes = rippleTrimAudioClipToPlayhead(
            audioClips,
            selectedAudioClip.id,
            playheadRef.current,
            'left'
          );
          if (aRes.trimmedClipId) {
            setAudioClips(aRes.audioClips);
            showNotice(`Trimmed ${aRes.removedSec.toFixed(2)}s off start of "${selectedAudioClip.name}"`);
          } else {
            showNotice('Move playhead inside the selected audio clip to Cut Left (Q)');
          }
        } else if (selectedOverlayClip) {
          const oRes = rippleTrimOverlayClipToPlayhead(
            brollClips,
            selectedOverlayClip.id,
            playheadRef.current,
            'left'
          );
          if (oRes.trimmedClipId) {
            setBrollClips(oRes.overlays);
            showNotice(`Trimmed ${oRes.removedSec.toFixed(2)}s off start of "${selectedOverlayClip.name}"`);
          } else {
            showNotice('Move playhead inside the selected overlay clip to Cut Left (Q)');
          }
        } else if (selectedTitleClip) {
          const tRes = rippleTrimTitleClipToPlayhead(
            titleClips,
            selectedTitleClip.id,
            playheadRef.current,
            'left'
          );
          if (tRes.trimmedClipId) {
            setTitleClips(tRes.titleClips);
            showNotice(`Trimmed ${tRes.removedSec.toFixed(2)}s off start of title "${selectedTitleClip.headline}"`);
          } else {
            showNotice('Move playhead inside the selected title clip to Cut Left (Q)');
          }
        } else {
          const res = rippleTrimClipToPlayhead(clips, playheadRef.current, 'left');
          if (res.trimmedClipId) {
            setClips(res.clips);
            setPlayheadSec(res.newPlayheadSec);
            showNotice(`Easy Cut Left (${res.removedSec.toFixed(2)}s trimmed · magnetically attached)`);
          } else {
            showNotice('Move playhead inside a clip to Ripple Trim Left (Q)');
          }
        }
      } else if (e.key.toLowerCase() === 'w' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        pushTimelineHistory();
        if (selectedAudioClip) {
          const aRes = rippleTrimAudioClipToPlayhead(
            audioClips,
            selectedAudioClip.id,
            playheadRef.current,
            'right'
          );
          if (aRes.trimmedClipId) {
            setAudioClips(aRes.audioClips);
            showNotice(`Trimmed ${aRes.removedSec.toFixed(2)}s off end of "${selectedAudioClip.name}"`);
          } else {
            showNotice('Move playhead inside the selected audio clip to Cut Right (W)');
          }
        } else if (selectedOverlayClip) {
          const oRes = rippleTrimOverlayClipToPlayhead(
            brollClips,
            selectedOverlayClip.id,
            playheadRef.current,
            'right'
          );
          if (oRes.trimmedClipId) {
            setBrollClips(oRes.overlays);
            showNotice(`Trimmed ${oRes.removedSec.toFixed(2)}s off end of "${selectedOverlayClip.name}"`);
          } else {
            showNotice('Move playhead inside the selected overlay clip to Cut Right (W)');
          }
        } else if (selectedTitleClip) {
          const tRes = rippleTrimTitleClipToPlayhead(
            titleClips,
            selectedTitleClip.id,
            playheadRef.current,
            'right'
          );
          if (tRes.trimmedClipId) {
            setTitleClips(tRes.titleClips);
            showNotice(`Trimmed ${tRes.removedSec.toFixed(2)}s off end of title "${selectedTitleClip.headline}"`);
          } else {
            showNotice('Move playhead inside the selected title clip to Cut Right (W)');
          }
        } else {
          const res = rippleTrimClipToPlayhead(clips, playheadRef.current, 'right');
          if (res.trimmedClipId) {
            setClips(res.clips);
            setPlayheadSec(res.newPlayheadSec);
            showNotice(`Easy Cut Right (${res.removedSec.toFixed(2)}s trimmed · next clips attached)`);
          } else {
            showNotice('Move playhead inside a clip to Ripple Trim Right (W)');
          }
        }
      } else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey) {
        setSnapEnabled((prev) => {
          showNotice(!prev ? 'Magnetic Snapping: ON' : 'Magnetic Snapping: OFF');
          return !prev;
        });
      } else if (e.key === '\\') {
        e.preventDefault();
        setTimelineZoomPct(100);
        showNotice('Timeline zoomed to fit (100%)');
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        setTimelineZoomPct((z) => Math.min(TIMELINE_MAX_ZOOM_PCT, z + 25));
      } else if (e.key === '-' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setTimelineZoomPct((z) => Math.max(TIMELINE_MIN_ZOOM_PCT, z - 25));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        pushTimelineHistory();
        if (selectedAudioClip) {
          const aSplit = splitAudioClipAtTime(
            audioClips,
            playheadRef.current,
            `aud-split-${clipCounterRef.current++}`,
            selectedAudioClip.id
          );
          if (aSplit.createdClipId) {
            setAudioClips(aSplit.audioClips);
            setSelectedAudioIds([aSplit.createdClipId]);
            showNotice(`Split audio clip "${selectedAudioClip.name}" at ${playheadRef.current.toFixed(2)}s`);
          } else {
            showNotice('Move playhead at least 0.25s inside the selected audio clip to split.');
          }
        } else if (selectedOverlayClip) {
          const oSplit = splitOverlayClipAtTime(
            brollClips,
            playheadRef.current,
            `ov-split-${clipCounterRef.current++}`,
            selectedOverlayClip.id
          );
          if (oSplit.createdClipId) {
            setBrollClips(oSplit.overlays);
            setSelectedOverlayIds([oSplit.createdClipId]);
            showNotice(`Split overlay "${selectedOverlayClip.name}" at ${playheadRef.current.toFixed(2)}s`);
          } else {
            showNotice('Move playhead at least 0.25s inside the selected overlay clip to split.');
          }
        } else if (selectedTitleClip) {
          const tSplit = splitTitleClipAtTime(
            titleClips,
            playheadRef.current,
            `title-split-${clipCounterRef.current++}`,
            selectedTitleClip.id
          );
          if (tSplit.createdClipId) {
            setTitleClips(tSplit.titleClips);
            setSelectedTitleIds([tSplit.createdClipId]);
            showNotice(`Split title "${selectedTitleClip.headline}" at ${playheadRef.current.toFixed(2)}s`);
          } else {
            showNotice('Move playhead at least 0.25s inside the selected title clip to split.');
          }
        } else if (selectedGaussianBlur) {
          const gSplit = splitGaussianBlurClipAtTime(
            gaussianBlurs,
            playheadRef.current,
            `gauss-split-${clipCounterRef.current++}`,
            selectedGaussianBlur.id,
            Math.max(1, totalDurationSec)
          );
          if (gSplit.createdBlurId) {
            setGaussianBlurs(gSplit.blurs);
            setSelectedGaussianBlurId(gSplit.createdBlurId);
            showNotice(`Split "${selectedGaussianBlur.name}" at ${playheadRef.current.toFixed(2)}s`);
          } else {
            showNotice('Move playhead at least 0.25s inside the Gaussian Blur bar to split.');
          }
        } else {
          const res = splitVideoClipAtTimelineTime(
            clips,
            playheadRef.current,
            `clip-split-${clipCounterRef.current++}`,
            {
              transitionInId: 'tr-cut',
              audioCrossfadeId: 'constant-power',
              audioCrossfadeDurationSec: 0.35,
            }
          );
          if (res.createdClipId) {
            setClips(res.clips);
            setSelectedClipId(res.createdClipId);
            setSelectedClipIds([res.createdClipId]);
            showNotice(`Split clip cleanly at ${playheadRef.current.toFixed(2)}s`);
          }
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (selectedAudioClip) {
          pushTimelineHistory();
          const dup = duplicateAudioClip(
            audioClips,
            selectedAudioClip.id,
            `aud-dup-${clipCounterRef.current++}`
          );
          if (dup.createdClipId) {
            setAudioClips(dup.audioClips);
            setSelectedAudioIds([dup.createdClipId]);
            showNotice(`Duplicated audio "${selectedAudioClip.name}"`);
          }
        } else if (selectedOverlayClip) {
          pushTimelineHistory();
          const dup = duplicateOverlayClip(
            brollClips,
            selectedOverlayClip.id,
            `ov-dup-${clipCounterRef.current++}`
          );
          if (dup.createdClipId) {
            setBrollClips(dup.overlays);
            setSelectedOverlayIds([dup.createdClipId]);
            showNotice(`Duplicated overlay "${selectedOverlayClip.name}"`);
          }
        } else if (selectedTitleClip) {
          pushTimelineHistory();
          const dup = duplicateTitleClip(
            titleClips,
            selectedTitleClip.id,
            `title-dup-${clipCounterRef.current++}`
          );
          if (dup.createdClipId) {
            setTitleClips(dup.titleClips);
            setSelectedTitleIds([dup.createdClipId]);
            showNotice(`Duplicated title "${selectedTitleClip.headline}"`);
          }
        } else if (selectedGaussianBlur) {
          pushTimelineHistory();
          const dup = duplicateGaussianBlurClip(
            gaussianBlurs,
            selectedGaussianBlur.id,
            `gauss-dup-${clipCounterRef.current++}`
          );
          if (dup.createdBlurId) {
            setGaussianBlurs(dup.blurs);
            setSelectedGaussianBlurId(dup.createdBlurId);
            showNotice(`Duplicated "${selectedGaussianBlur.name}"`);
          }
        } else if (selectedClip) {
          pushTimelineHistory();
          const nextId = `clip-dup-${clipCounterRef.current++}`;
          setClips((prev) => duplicateVideoClip(prev, selectedClip.id, nextId));
          setSelectedClipId(nextId);
          setSelectedClipIds([nextId]);
          showNotice(`Duplicated "${selectedClip.name}"`);
        }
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
  }, [
    audioClips,
    brollClips,
    clips,
    exportOptions.fps,
    handleDeleteCurrentSelection,
    handleRedoTimeline,
    handleSelectNleTool,
    handleUndoTimeline,
    inOut.inSec,
    inOut.outSec,
    isOpen,
    multiSelectMode,
    pushTimelineHistory,
    gaussianBlurs,
    selectedAudioClip,
    selectedGaussianBlur,
    selectedGaussianBlurId,
    selectedOverlayClip,
    selectedTitleClip,
    selectedAudioIds.length,
    selectedClip,
    selectedClipIds.length,
    selectedOverlayIds.length,
    selectedTitleIds.length,
    titleClips,
    showNotice,
    totalDurationSec,
  ]);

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
          const rate = shuttleRate !== 0 ? shuttleRate : 1;
          const next = prev + dt * rate;
          if (rate > 0 && next >= loopEnd) {
            if (!perfConfig.autoLoopPreview) {
              setIsPlaying(false);
              setShuttleRate(0);
              return loopEnd;
            }
            return loopStart;
          }
          if (rate < 0 && next <= loopStart) {
            if (!perfConfig.autoLoopPreview) {
              setIsPlaying(false);
              setShuttleRate(0);
              return loopStart;
            }
            return loopEnd;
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
    shuttleRate,
    totalDurationSec,
    inOut.inSec,
    inOut.outSec,
    perfConfig.previewFpsCap,
    perfConfig.autoLoopPreview,
  ]);

  // Synchronize extra Audio tracks (A2, A3...) during playback respecting sourceOffsetSec, Fades, Mute/Solo/Gain
  useEffect(() => {
    const audioTracks = tracks.filter((t) => (t.kind ?? inferTrackKind(t)) === 'audio');
    const anySolo = audioTracks.some((t) => t.solo);

    const activeIds = new Set<string>();
    for (const ac of audioClips) {
      if (!ac.audioUrl) continue;
      activeIds.add(ac.id);
      const track = tracks.find((t) => t.id === ac.trackId);
      const audible =
        Boolean(track) &&
        !ac.muted &&
        !track!.muted &&
        (!anySolo || Boolean(track!.solo)) &&
        playheadSec >= ac.startSec &&
        playheadSec < ac.startSec + ac.durationSec;

      let el = extraAudioElsRef.current.get(ac.id);
      if (!el) {
        el = new Audio(ac.audioUrl);
        el.preload = 'auto';
        extraAudioElsRef.current.set(ac.id, el);
      }

      const localElapsed = Math.max(0, playheadSec - ac.startSec);
      const fi = Math.max(0, ac.fadeInSec ?? 0);
      const fo = Math.max(0, ac.fadeOutSec ?? 0);
      let fadeEnv = 1;
      if (fi > 0.02 && localElapsed < fi) {
        fadeEnv = Math.min(fadeEnv, Math.max(0, localElapsed / fi));
      }
      const remain = Math.max(0, ac.durationSec - localElapsed);
      if (fo > 0.02 && remain < fo) {
        fadeEnv = Math.min(fadeEnv, Math.max(0, remain / fo));
      }

      const trackGain = (track?.volumePct ?? 100) / 100;
      const clipGain = (ac.volumePct ?? 100) / 100;
      const mixerMusicGain = evaluateVideoAudioGain(audioMixer, playheadSec, totalDurationSec, 'music');
      el.volume = Math.max(0, Math.min(1, trackGain * clipGain * mixerMusicGain * fadeEnv));
      el.muted = !audible;

      if (isPlaying && audible) {
        const sourceTime = Math.max(0, (ac.sourceOffsetSec ?? 0) + localElapsed);
        if (Math.abs((el.currentTime || 0) - sourceTime) > 0.35) {
          try {
            el.currentTime = sourceTime;
          } catch {
            // ignore before metadata
          }
        }
        if (el.paused) {
          void el.play().catch(() => undefined);
        }
      } else if (!el.paused) {
        el.pause();
      }
    }

    for (const [id, el] of extraAudioElsRef.current.entries()) {
      if (!activeIds.has(id)) {
        el.pause();
        extraAudioElsRef.current.delete(id);
      }
    }
  }, [audioClips, audioMixer, isPlaying, playheadSec, totalDurationSec, tracks]);

  // Program Monitor live compositor rendering (with live transitions, Z-ordered Video/Picture layers & proxy scaling)
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const active = activePlayheadClip;
    const activeClip = active?.slot.clip ?? clips[0] ?? null;
    const sourceTime = active?.sourceTimeSec ?? 0;

    deckShouldPlayRef.current = {
      A: dualDeckPlan.deckA.shouldPlay,
      B: dualDeckPlan.deckB.shouldPlay,
    };

    const activeAssetMeta =
      activeClip && activeClip.sourceKind === 'upload' ? assets[activeClip.fileIndex] ?? null : null;
    const primaryDeckElInitial =
      dualDeckPlan.primaryActiveDeck === 'A' ? videoElRef.current : outgoingVideoElRef.current;
    const nativeW = primaryDeckElInitial?.videoWidth || activeAssetMeta?.width || 0;
    const nativeH = primaryDeckElInitial?.videoHeight || activeAssetMeta?.height || 0;

    const dims = resolveMonitorCanvasDimensions(
      transform.targetAspect,
      nativeW,
      nativeH,
      perfConfig.previewScale
    );
    const w = dims.logicalW;
    const h = dims.logicalH;
    const backingW = dims.backingW;
    const backingH = dims.backingH;
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = perfConfig.previewScale < 1 ? 'medium' : 'high';

    // Helper to sync a <video> deck with reload-free pre-cueing & Constant-Power audio crossfade gains
    const syncVideoElement = (
      vid: HTMLVideoElement | null,
      lastUrlRef: React.MutableRefObject<string>,
      pendingSeekRef: React.MutableRefObject<number | null>,
      lastSeekMsRef: React.MutableRefObject<number>,
      deckTarget: DeckSyncTarget
    ) => {
      const clip = deckTarget.clip;
      const asset =
        clip && clip.sourceKind === 'upload' ? assets[clip.fileIndex] ?? null : null;
      const desiredUrl = asset?.previewUrl || '';
      const nowMs = performance.now();

      if (asset && vid && desiredUrl) {
        const plan = resolveVideoPreviewSyncPlan({
          hasUploadedAsset: true,
          desiredUrl,
          loadedUrl: lastUrlRef.current,
          readyState: vid.readyState,
          seeking: vid.seeking,
          paused: vid.paused,
          currentTimeSec: vid.currentTime || 0,
          targetTimeSec: deckTarget.targetTimeSec,
          isPlaying: deckTarget.shouldPlay,
          shuttleRate,
          clipSpeed: clip?.speed || 1,
          seekThresholdSec: perfConfig.seekThresholdSec,
          nowMs,
          lastSeekMs: lastSeekMsRef.current,
        });

        if (plan.needsReload) {
          lastUrlRef.current = desiredUrl;
          pendingSeekRef.current = plan.pendingSeekSec;
          vid.preload = 'auto';
          vid.src = desiredUrl;
          vid.load();
        } else if (plan.pendingSeekSec !== null) {
          pendingSeekRef.current = plan.pendingSeekSec;
        }

        if (Math.abs((vid.playbackRate || 1) - plan.desiredPlaybackRate) > 0.02) {
          try {
            vid.playbackRate = plan.desiredPlaybackRate;
          } catch {
            // ignore unsupported playbackRate
          }
        }

        const a1Track = tracks.find((t) => t.id === 'a1');
        const crossfadeGain = Math.max(0, Math.min(1, deckTarget.audioGain));
        const shouldMute =
          deckTarget.isPreCue ||
          crossfadeGain <= 0.002 ||
          Boolean(a1Track?.muted) ||
          Boolean(clip?.muted || clip?.volumePct === 0);
        vid.muted = shouldMute;
        if (!shouldMute && clip) {
          const trackGain = (a1Track?.volumePct ?? 100) / 100;
          const mixerClipGain = evaluateVideoAudioGain(audioMixer, playheadSec, totalDurationSec, 'clip');
          const slotForClip = timelineSlots.find((s) => s.clip.id === clip.id);
          const clipLocalSec = slotForClip
            ? Math.max(0, playheadSec - slotForClip.timelineStartSec)
            : 0;
          const clipEffDur = slotForClip?.effectiveDurationSec ?? Math.max(0.2, clip.sourceDurationSec);
          const fadeEnvGain = evaluateClipAudioEnvelope(clipLocalSec, clipEffDur, {
            fadeInSec: clip.fadeInSec,
            fadeOutSec: clip.fadeOutSec,
            gainDb: 0,
            muted: false,
          });
          vid.volume = Math.max(
            0,
            Math.min(1, (clip.volumePct / 100) * trackGain * mixerClipGain * crossfadeGain * fadeEnvGain)
          );
        } else {
          vid.volume = 0;
        }

        if (plan.shouldSeek) {
          lastSeekMsRef.current = nowMs;
          try {
            if (
              !deckTarget.shouldPlay &&
              perfConfig.fastSeekEnabled &&
              typeof vid.fastSeek === 'function'
            ) {
              vid.fastSeek(plan.seekTargetSec);
            } else {
              vid.currentTime = plan.seekTargetSec;
            }
          } catch {
            pendingSeekRef.current = plan.seekTargetSec;
          }
        }

        if (plan.shouldPlay) {
          void vid.play().catch((err: unknown) => {
            const errName = (err as { name?: string } | null)?.name;
            if (errName === 'NotAllowedError') {
              vid.muted = true;
              void vid.play().catch(() => undefined);
            }
          });
        } else if (plan.shouldPause) {
          vid.pause();
        }
        return asset;
      } else if (vid) {
        vid.muted = true;
        vid.volume = 0;
        if (!vid.paused) {
          vid.pause();
        }
      }
      return null;
    };

    const deckAAsset = syncVideoElement(
      videoElRef.current,
      lastLoadedUrlRef,
      pendingPrimarySeekRef,
      lastPrimarySeekMsRef,
      dualDeckPlan.deckA
    );

    const deckBAsset = syncVideoElement(
      outgoingVideoElRef.current,
      lastOutgoingUrlRef,
      pendingOutgoingSeekRef,
      lastOutgoingSeekMsRef,
      dualDeckPlan.deckB
    );

    const getDeckMedia = (deckId: 'A' | 'B' | null) => {
      if (deckId === 'B') {
        return { el: outgoingVideoElRef.current, asset: deckBAsset };
      }
      return { el: videoElRef.current, asset: deckAAsset };
    };

    const primaryDeckMedia = getDeckMedia(dualDeckPlan.primaryActiveDeck);
    const primaryAsset = primaryDeckMedia.asset;
    const primaryVideoEl = primaryDeckMedia.el;

    const clipProgress01 = active
      ? Math.max(0, Math.min(1, active.localOffsetSec / Math.max(0.1, active.slot.effectiveDurationSec)))
      : 0;
    const liveMotion = evaluateMotionKeyframes(motionKeyframes, clipProgress01);

    const renderSingleClipOnCtx = (
      targetCtx: CanvasRenderingContext2D,
      clipObj: VideoClipItem | null | undefined,
      clipIndex: number,
      tSec: number,
      assetObj: UploadedVideoAsset | null,
      vidEl: HTMLVideoElement | null,
      bypassLook = false
    ) => {
      targetCtx.save();
      targetCtx.fillStyle = '#05070b';
      targetCtx.fillRect(0, 0, w, h);

      const wheelFilterStr = computeColorWheelsCssFilter(colorWheels);
      const curveFilterStr = computeToneCurvesCssFilter(toneCurves);
      const extraColorFilters = [wheelFilterStr, curveFilterStr].filter(Boolean).join(' ');
      const baseCanvasFilter =
        bypassLook || perfConfig.bypassColorPreview
          ? 'none'
          : buildLiveCanvasFilterString(
              grade,
              perfConfig.bypassVfxPreview ? [] : getClipActiveVfxIds(clipObj)
            );
      targetCtx.filter =
        baseCanvasFilter === 'none'
          ? !extraColorFilters || bypassLook || perfConfig.bypassColorPreview
            ? 'none'
            : extraColorFilters
          : !extraColorFilters
            ? baseCanvasFilter
            : `${baseCanvasFilter} ${extraColorFilters}`;

      if (!bypassLook) {
        const motionOpacityMul = evaluateMotionOpacityPct(motionKeyframes, clipProgress01) / 100;
        targetCtx.globalAlpha = Math.max(
          0.02,
          Math.min(1, (frameMask.opacityPct / 100) * motionOpacityMul)
        );
        targetCtx.globalCompositeOperation = frameMask.blendMode;
      }

      const frameBox = computeClipFrameRectPct(clipObj);
      const customFrame = isClipFrameCustomTransformed(clipObj);
      const boxCx = ((frameBox.xPct + frameBox.wPct * 0.5) / 100) * w;
      const boxCy = ((frameBox.yPct + frameBox.hPct * 0.5) / 100) * h;
      const boxScaleX = frameBox.wPct / 100;
      const boxScaleY = frameBox.hPct / 100;

      if (customFrame) {
        targetCtx.beginPath();
        targetCtx.rect(
          (frameBox.xPct / 100) * w,
          (frameBox.yPct / 100) * h,
          (frameBox.wPct / 100) * w,
          (frameBox.hPct / 100) * h
        );
        targetCtx.clip();
      }

      targetCtx.translate(boxCx, boxCy);
      const totalRotDeg = transform.rotateDeg + (bypassLook ? 0 : liveMotion.rotationDeg);
      if (totalRotDeg !== 0) {
        targetCtx.rotate((totalRotDeg * Math.PI) / 180);
      }
      const zoomScale = Math.max(0.25, (transform.zoomPct / 100) * (bypassLook ? 1 : liveMotion.scale));
      targetCtx.scale(
        (transform.flipHorizontal ? -1 : 1) * zoomScale * boxScaleX,
        (transform.flipVertical ? -1 : 1) * zoomScale * boxScaleY
      );
      const panXPct = transform.panX + (bypassLook ? 0 : liveMotion.offsetXPct);
      const panYPct = transform.panY + (bypassLook ? 0 : liveMotion.offsetYPct);
      targetCtx.translate(-(panXPct / 100) * w * 0.5, -(panYPct / 100) * h * 0.5);

      if (
        assetObj &&
        vidEl &&
        vidEl.readyState >= 2 &&
        vidEl.videoWidth > 0 &&
        vidEl.videoHeight > 0
      ) {
        const srcAspect = vidEl.videoWidth / vidEl.videoHeight;
        const dstAspect = w / h;
        let drawW = w;
        let drawH = h;
        if (transform.fitMode === 'contain') {
          if (srcAspect > dstAspect) drawH = w / srcAspect;
          else drawW = h * srcAspect;
        } else {
          if (srcAspect > dstAspect) drawW = h * srcAspect;
          else drawH = w / srcAspect;
        }
        targetCtx.drawImage(vidEl, -drawW / 2, -drawH / 2, drawW, drawH);

        // Cache latest decoded video frame so brief clip-switch seeks never flash black or demo bars
        if (vidEl === primaryVideoEl) {
          if (!lastDecodedFrameRef.current) {
            lastDecodedFrameRef.current = document.createElement('canvas');
          }
          const cacheCv = lastDecodedFrameRef.current;
          const cw = Math.min(960, vidEl.videoWidth);
          const ch = Math.max(2, Math.round((cw / Math.max(1, vidEl.videoWidth)) * vidEl.videoHeight));
          if (cacheCv.width !== cw || cacheCv.height !== ch) {
            cacheCv.width = cw;
            cacheCv.height = ch;
          }
          const cacheCtx = cacheCv.getContext('2d');
          cacheCtx?.drawImage(vidEl, 0, 0, cw, ch);
        }
      } else if (clipObj?.sourceKind === 'upload' && assetObj?.previewUrl) {
        // Hold last decoded frame while uploaded video buffers or completes a seek
        const cacheCv = lastDecodedFrameRef.current;
        if (cacheCv && cacheCv.width > 0 && cacheCv.height > 0) {
          const srcAspect = cacheCv.width / cacheCv.height;
          const dstAspect = w / h;
          let drawW = w;
          let drawH = h;
          if (transform.fitMode === 'contain') {
            if (srcAspect > dstAspect) drawH = w / srcAspect;
            else drawW = h * srcAspect;
          } else {
            if (srcAspect > dstAspect) drawW = h * srcAspect;
            else drawH = w / srcAspect;
          }
          targetCtx.drawImage(cacheCv, -drawW / 2, -drawH / 2, drawW, drawH);
        } else {
          targetCtx.restore();
          targetCtx.save();
          targetCtx.fillStyle = '#090c12';
          targetCtx.fillRect(0, 0, w, h);
          targetCtx.fillStyle = '#9aa4b8';
          targetCtx.font = '600 13px "Plus Jakarta Sans", sans-serif';
          targetCtx.textAlign = 'center';
          targetCtx.fillText('Buffering video preview…', w * 0.5, h * 0.5);
        }
      } else {
        targetCtx.translate(-w * 0.5, -h * 0.5);
        drawProceduralDemoFrame(targetCtx, w, h, tSec, clipIndex);
      }
      targetCtx.restore();
    };

    const drawFrame = () => {
      ctx.save();
      ctx.setTransform(backingW / w, 0, 0, backingH / h, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const v1Visible = tracks.find((t) => t.id === 'v1')?.visible ?? true;
      const t1Visible = tracks.find((t) => t.id === 't1')?.visible ?? true;
      const activeV1Blurs = resolveActiveGaussianBlursAtTime(
        gaussianBlurs,
        playheadSec,
        totalDurationSec,
        'v1'
      );
      const activeV2Blurs = resolveActiveGaussianBlursAtTime(
        gaussianBlurs,
        playheadSec,
        totalDurationSec,
        'v2'
      );
      const activeV3Blurs = resolveActiveGaussianBlursAtTime(
        gaussianBlurs,
        playheadSec,
        totalDurationSec,
        'v3'
      );
      const activeAllBlurs = resolveActiveGaussianBlursAtTime(
        gaussianBlurs,
        playheadSec,
        totalDurationSec,
        'all'
      );
      const hasAnyActiveGaussianBlur =
        activeV1Blurs.length > 0 ||
        activeV2Blurs.length > 0 ||
        activeV3Blurs.length > 0 ||
        activeAllBlurs.length > 0;
      const requiresCanvasEffects =
        motionKeyframes.enabled ||
        chromaKey.enabled ||
        frameMask.shape !== 'none' ||
        frameMask.opacityPct < 100 ||
        frameMask.blendMode !== 'source-over' ||
        compareSplitActive ||
        activeTab === 'color' ||
        hasAnyActiveGaussianBlur ||
        isClipFrameCustomTransformed(activeClip) ||
        monitorTransformEnabled;

      const frameMode = resolveMonitorFrameSourceMode({
        isUploadedClip: activeClip?.sourceKind === 'upload',
        hasPreviewUrl: Boolean(primaryAsset?.previewUrl),
        v1Visible,
        hasActiveTransition: Boolean(activeTransition),
        requiresCanvasEffects,
        previewScale: perfConfig.previewScale,
        readyState: primaryVideoEl?.readyState ?? 0,
        videoWidth: primaryVideoEl?.videoWidth ?? 0,
        videoHeight: primaryVideoEl?.videoHeight ?? 0,
      });

      const nativeVideoSurfaceActive = frameMode === 'native-video';

      if (nativeVideoSurfaceActive) {
        ctx.clearRect(0, 0, w, h);
      } else {
        ctx.fillStyle = '#05070b';
        ctx.fillRect(0, 0, w, h);
      }

      if (v1Visible && !nativeVideoSurfaceActive) {
        if (clips.length === 0) {
          ctx.fillStyle = '#090b10';
          ctx.fillRect(0, 0, w, h);
        } else if (activeTransition) {
          if (!fromCanvasRef.current) {
            fromCanvasRef.current = document.createElement('canvas');
          }
          if (!toCanvasRef.current) {
            toCanvasRef.current = document.createElement('canvas');
          }
          const fromCv = fromCanvasRef.current;
          const toCv = toCanvasRef.current;
          if (fromCv.width !== backingW || fromCv.height !== backingH) {
            fromCv.width = backingW;
            fromCv.height = backingH;
          }
          if (toCv.width !== backingW || toCv.height !== backingH) {
            toCv.width = backingW;
            toCv.height = backingH;
          }
          const fromCtx = fromCv.getContext('2d');
          const toCtx = toCv.getContext('2d');
          if (fromCtx && toCtx) {
            const matteFill =
              activeTransition.transition.id === 'tr-dip-white' ? '#ffffff' : '#000000';

            fromCtx.save();
            fromCtx.setTransform(backingW / w, 0, 0, backingH / h, 0, 0);
            fromCtx.imageSmoothingEnabled = true;
            fromCtx.imageSmoothingQuality = 'high';
            if (activeTransition.outgoingSlot) {
              const outMedia = getDeckMedia(dualDeckPlan.outgoingDeck);
              renderSingleClipOnCtx(
                fromCtx,
                activeTransition.outgoingSlot.clip,
                activeTransition.outgoingSlot.index,
                activeTransition.outgoingSourceTimeSec,
                outMedia.asset,
                outMedia.el
              );
            } else {
              fromCtx.fillStyle = matteFill;
              fromCtx.fillRect(0, 0, w, h);
            }
            fromCtx.restore();

            toCtx.save();
            toCtx.setTransform(backingW / w, 0, 0, backingH / h, 0, 0);
            toCtx.imageSmoothingEnabled = true;
            toCtx.imageSmoothingQuality = 'high';
            if (activeTransition.incomingSlot) {
              const inMedia = getDeckMedia(dualDeckPlan.incomingDeck);
              renderSingleClipOnCtx(
                toCtx,
                activeTransition.incomingSlot.clip,
                activeTransition.incomingSlot.index,
                activeTransition.incomingSourceTimeSec,
                inMedia.asset,
                inMedia.el
              );
            } else {
              toCtx.fillStyle = matteFill;
              toCtx.fillRect(0, 0, w, h);
            }
            toCtx.restore();

            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            renderCanvasTransitionFrame(
              ctx,
              backingW,
              backingH,
              fromCv,
              toCv,
              activeTransition.transition.id,
              activeTransition.progress,
              activeTransition.edge
            );
            ctx.restore();
          }
        } else {
          renderSingleClipOnCtx(
            ctx,
            activeClip,
            active?.slot.index ?? 0,
            sourceTime,
            primaryAsset,
            primaryVideoEl
          );
        }
      }

      // Apply Premiere-style V1-only Gaussian Blur BEFORE drawing V2/V3 overlays on top!
      if (v1Visible && !nativeVideoSurfaceActive && activeV1Blurs.length > 0) {
        if (!gaussScratchSrcRef.current) gaussScratchSrcRef.current = document.createElement('canvas');
        if (!gaussScratchBlurRef.current) gaussScratchBlurRef.current = document.createElement('canvas');
        applyGaussianBlursToCanvas(
          ctx,
          w,
          h,
          activeV1Blurs,
          gaussScratchSrcRef.current,
          gaussScratchBlurRef.current
        );
      }

      // Multi-Track Z-Ordered Visual Layers (V2, V3..., P1, P2... bottom to top)
      const activeVisualLayers = resolveActiveVisualLayersAtTime(
        tracks,
        brollClips,
        playheadSec
      );
      const ovVideoElV2 = overlayVideoElRef.current;
      const ovVideoElV3 = overlayVideoElV3Ref.current;
      for (const layer of activeVisualLayers) {
        const ovVideoEl =
          layer.track.id === 'v3'
            ? ovVideoElV3 ?? ovVideoElV2
            : layer.track.id === 'v2'
              ? ovVideoElV2
              : ovVideoElV3 && ovVideoElV3.readyState >= 2
                ? ovVideoElV3
                : ovVideoElV2;
        const rect = computeOverlayRect(
          layer.clip.layout,
          w,
          h,
          layer.clip.scalePct,
          {
            xPct: layer.clip.xPct,
            yPct: layer.clip.yPct,
            widthPct: layer.clip.widthPct,
            heightPct: layer.clip.heightPct,
          }
        );
        const isPic =
          layer.clip.mediaKind === 'picture' || layer.track.kind === 'picture';

        const drawOverlayContent = (target: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }) => {
          target.save();
          target.beginPath();
          target.rect(r.x, r.y, r.w, r.h);
          target.clip();

          if (isPic && layer.clip.imageUrl) {
            let img = pictureImagesRef.current.get(layer.clip.imageUrl);
            if (!img) {
              img = new Image();
              img.onload = () => setVideoFrameTick((t) => t + 1);
              img.src = layer.clip.imageUrl;
              pictureImagesRef.current.set(layer.clip.imageUrl, img);
            }
            if (img.complete && img.naturalWidth > 0) {
              const srcAspect = img.naturalWidth / img.naturalHeight;
              const dstAspect = r.w / r.h;
              let dw = r.w;
              let dh = r.h;
              let dx = r.x;
              let dy = r.y;
              if (layer.clip.layout === 'full-fit') {
                if (srcAspect > dstAspect) {
                  dh = r.w / srcAspect;
                  dy = r.y + (r.h - dh) / 2;
                } else {
                  dw = r.h * srcAspect;
                  dx = r.x + (r.w - dw) / 2;
                }
              } else {
                if (srcAspect > dstAspect) {
                  dw = r.h * srcAspect;
                  dx = r.x - (dw - r.w) / 2;
                } else {
                  dh = r.w / srcAspect;
                  dy = r.y - (dh - r.h) / 2;
                }
              }
              target.drawImage(img, dx, dy, dw, dh);
            } else {
              target.translate(r.x, r.y);
              drawDemoPicturePlate(target, r.w, r.h, layer.clip.demoPictureStyle, layer.clip.name);
            }
          } else if (isPic) {
            target.translate(r.x, r.y);
            drawDemoPicturePlate(target, r.w, r.h, layer.clip.demoPictureStyle, layer.clip.name);
          } else if (
            layer.clip.sourceKind === 'upload' &&
            ovVideoEl &&
            ovVideoEl.readyState >= 2 &&
            ovVideoEl.videoWidth > 0 &&
            ovVideoEl.videoHeight > 0
          ) {
            const srcAspect = ovVideoEl.videoWidth / ovVideoEl.videoHeight;
            const dstAspect = r.w / Math.max(1, r.h);
            let dw = r.w;
            let dh = r.h;
            let dx = r.x;
            let dy = r.y;
            if (srcAspect > dstAspect) {
              dw = r.h * srcAspect;
              dx = r.x - (dw - r.w) / 2;
            } else {
              dh = r.w / srcAspect;
              dy = r.y - (dh - r.h) / 2;
            }
            target.drawImage(ovVideoEl, dx, dy, dw, dh);
          } else {
            target.translate(r.x, r.y);
            drawProceduralDemoFrame(target, r.w, r.h, layer.localTimeSec + 3.2, 3);
          }
          target.restore();
        };

        const layerBlurs =
          layer.track.id === 'v3'
            ? activeV3Blurs
            : layer.track.id === 'v2'
              ? activeV2Blurs
              : [];
        if (layerBlurs.length > 0) {
          if (!v2OffscreenCanvasRef.current) v2OffscreenCanvasRef.current = document.createElement('canvas');
          if (!gaussScratchSrcRef.current) gaussScratchSrcRef.current = document.createElement('canvas');
          if (!gaussScratchBlurRef.current) gaussScratchBlurRef.current = document.createElement('canvas');
          const v2Cv = v2OffscreenCanvasRef.current;
          if (v2Cv.width !== backingW || v2Cv.height !== backingH) {
            v2Cv.width = backingW;
            v2Cv.height = backingH;
          }
          const v2Ctx = v2Cv.getContext('2d');
          if (v2Ctx) {
            v2Ctx.save();
            v2Ctx.setTransform(1, 0, 0, 1, 0, 0);
            v2Ctx.clearRect(0, 0, backingW, backingH);
            v2Ctx.setTransform(backingW / w, 0, 0, backingH / h, 0, 0);
            drawOverlayContent(v2Ctx, rect);
            v2Ctx.restore();
            applyGaussianBlursToCanvas(
              v2Ctx,
              w,
              h,
              layerBlurs,
              gaussScratchSrcRef.current,
              gaussScratchBlurRef.current
            );
            ctx.save();
            ctx.globalAlpha = Math.max(0.1, Math.min(1, layer.clip.opacityPct / 100));
            ctx.drawImage(v2Cv, 0, 0, w, h);
            ctx.restore();
          }
        } else {
          ctx.save();
          ctx.globalAlpha = Math.max(0.1, Math.min(1, layer.clip.opacityPct / 100));
          drawOverlayContent(ctx, rect);
          ctx.restore();
        }

        if (
          layer.clip.layout !== 'full-blend' &&
          layer.clip.layout !== 'full-fit'
        ) {
          ctx.save();
          ctx.strokeStyle = isPic
            ? 'rgba(139, 92, 246, 0.9)'
            : 'rgba(168, 85, 247, 0.85)';
          ctx.lineWidth = 2;
          ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
          ctx.fillRect(
            rect.x + 6,
            rect.y + 6,
            Math.min(rect.w - 12, 138),
            18
          );
          ctx.fillStyle = isPic ? '#ddd6fe' : '#e9d5ff';
          ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
          ctx.fillText(
            `${layer.track.shortLabel} · ${layer.clip.name.slice(0, 16)}`,
            rect.x + 11,
            rect.y + 18
          );
          ctx.restore();
        }
      }

      // Apply Premiere-style All-Layers Gaussian Blur (Adjustment Layer) across V1 + V2 composite
      if (activeAllBlurs.length > 0) {
        if (!gaussScratchSrcRef.current) gaussScratchSrcRef.current = document.createElement('canvas');
        if (!gaussScratchBlurRef.current) gaussScratchBlurRef.current = document.createElement('canvas');
        applyGaussianBlursToCanvas(
          ctx,
          w,
          h,
          activeAllBlurs,
          gaussScratchSrcRef.current,
          gaussScratchBlurRef.current
        );
      }

      // VFX & Vignette overlay (unfiltered, supports stacked multi-VFX on the same clip)
      if (!perfConfig.bypassVfxPreview) {
        drawVfxOverlay(
          ctx,
          w,
          h,
          getClipActiveVfxIds(activeClip),
          grade.vignette,
          playheadSec,
          grade.vfxMixPct ?? 100,
          grade.grainAmount ?? 0
        );
      }

      // Fade In / Fade Out black opacity envelope
      if (activeClip && active && !activeTransition) {
        let fadeAlpha = 0;
        if (
          activeClip.fadeInSec > 0.05 &&
          active.localOffsetSec < activeClip.fadeInSec
        ) {
          fadeAlpha = Math.max(
            fadeAlpha,
            1 - active.localOffsetSec / activeClip.fadeInSec
          );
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

      // Title / Lower-third overlay (Track T1 — active timeline title clip or global fallback)
      if (!hideHudForPlayback && t1Visible) {
        if (titleClips.length > 0) {
          const activeTitleClip = resolveActiveTitleClipAtTime(titleClips, playheadSec);
          if (activeTitleClip) {
            const mappedPos: 'lower-third' | 'center' | 'top' | 'bottom-right' =
              activeTitleClip.position === 'top-center'
                ? 'top'
                : activeTitleClip.position === 'center'
                  ? 'center'
                  : activeTitleClip.position === 'lower-center'
                    ? 'bottom-right'
                    : 'lower-third';
            drawTitleOverlay(ctx, w, h, {
              ...titleOverlay,
              enabled: true,
              headline: activeTitleClip.headline,
              subtitle: activeTitleClip.subtitle,
              position: mappedPos,
              accentColor: activeTitleClip.accentColor,
            });
          }
        } else {
          drawTitleOverlay(ctx, w, h, titleOverlay);
        }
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

      // Live Chroma Key pixel pass on the composite frame
      if (chromaKey.enabled && clips.length > 0 && backingW > 0 && backingH > 0) {
        try {
          const frameData = ctx.getImageData(0, 0, backingW, backingH);
          applyChromaKeyToRgba(frameData.data, chromaKey);
          if (chromaKey.bgMode === 'checker') {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.putImageData(frameData, 0, 0);
            ctx.globalCompositeOperation = 'destination-over';
            const tile = 16;
            for (let y = 0; y < backingH; y += tile) {
              for (let x = 0; x < backingW; x += tile) {
                ctx.fillStyle = ((x / tile + y / tile) & 1) === 0 ? '#1b1f29' : '#282e3b';
                ctx.fillRect(x, y, tile, tile);
              }
            }
            ctx.restore();
          } else {
            ctx.putImageData(frameData, 0, 0);
          }
        } catch {
          // Ignore tainted cross-origin frame reads
        }
      }

      // Live Frame Mask Shape Overlays (2.39:1 Cinema Letterbox / Rounded / Circle / Split)
      if (frameMask.shape !== 'none' && clips.length > 0) {
        ctx.save();
        ctx.fillStyle = '#000000';
        if (frameMask.shape === 'cinema-239') {
          const barH = Math.round(h * 0.125);
          ctx.fillRect(0, 0, w, barH);
          ctx.fillRect(0, h - barH, w, barH);
        } else if (frameMask.shape === 'circle') {
          ctx.beginPath();
          ctx.rect(0, 0, w, h);
          ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.44, 0, Math.PI * 2, true);
          ctx.fill('evenodd');
        } else if (frameMask.shape === 'rounded') {
          const pad = Math.round(Math.min(w, h) * 0.04);
          const rad = Math.round((Math.min(w, h) * frameMask.cornerRadiusPct) / 100);
          ctx.beginPath();
          ctx.rect(0, 0, w, h);
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, rad);
          } else {
            ctx.rect(pad, pad, w - pad * 2, h - pad * 2);
          }
          ctx.fill('evenodd');
        } else if (frameMask.shape === 'split-vertical') {
          ctx.fillRect(w * 0.5 - 2, 0, 4, h);
        }
        ctx.restore();
      }

      // Before / After Split Compare Curtain (left half = original ungraded frame)
      if (compareSplitActive && clips.length > 0 && !activeTransition) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w * 0.5, h);
        ctx.clip();
        renderSingleClipOnCtx(
          ctx,
          activeClip,
          active?.slot.index ?? 0,
          sourceTime,
          primaryAsset,
          primaryVideoEl,
          true
        );
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.88)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, 0);
        ctx.lineTo(w * 0.5, h);
        ctx.stroke();
        ctx.fillStyle = 'rgba(8,10,16,0.75)';
        ctx.fillRect(10, 10, 56, 18);
        ctx.fillRect(w - 62, 10, 52, 18);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText('BEFORE', 16, 22);
        ctx.fillText('AFTER', w - 54, 22);
        ctx.restore();
      }

      // Throttled live RGB/Luma scope analysis when Color & Scopes tab is active
      if (activeTab === 'color' && backingW > 0 && backingH > 0) {
        const now = performance.now();
        if (now - lastScopeSampleMsRef.current > 220) {
          lastScopeSampleMsRef.current = now;
          try {
            const sampleData = ctx.getImageData(0, 0, backingW, backingH);
            setLiveScope(computeVideoScopeAnalysis(sampleData.data, 48, backingW, backingH));
          } catch {
            // ignore tainted canvas reads
          }
        }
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
    activePlayheadClip,
    activeTransition,
    dualDeckPlan,
    playheadSec,
    grade,
    colorWheels,
    toneCurves,
    transform,
    titleOverlay,
    titleClips,
    gaussianBlurs,
    monitorTransformEnabled,
    totalDurationSec,
    exportOptions.fps,
    perfConfig,
    videoFrameTick,
    motionKeyframes,
    chromaKey,
    frameMask,
    compareSplitActive,
    activeTab,
    audioMixer,
    totalDurationSec,
    shuttleRate,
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
      percent: 35,
      stage: `Zero-copy indexing ${formatMediaFileSize(picked.sizeBytes)} from disk (0% CPU)...`,
    });
    const resp = await fetch('/api/video-editor/media/register-local', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath: picked.path, forceProxy: false }),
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
    const baseClip = createVideoClip({
      id: newClipId,
      name: picked.name,
      sourceKind: 'upload',
      fileIndex: nextAssetIndex,
      durationSec,
      colorIndex: nextAssetIndex + 1,
    });
    const newClip =
      sequenceVfxIds.length > 0
        ? { ...baseClip, vfxId: sequenceVfxIds[0], vfxIds: [...sequenceVfxIds] }
        : baseClip;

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
    if (
      autoProxyEnabledRef.current &&
      !data.proxyReady &&
      shouldAutoBuildGpuProxy(
        {
          sizeBytes: newAsset.sizeBytes,
          width,
          height,
          codecLabel,
        },
        true
      ).shouldBuild
    ) {
      void handleBuildProxyForAssetIndex(nextAssetIndex);
    }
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

      if (target.serverMediaId) {
        const resp = await fetch(
          `/api/video-editor/media/${encodeURIComponent(target.serverMediaId)}/build-proxy`,
          { method: 'POST' }
        );
        if (!resp.ok) {
          const err = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'GPU proxy build failed.');
        }
        const data = (await resp.json()) as {
          mediaId: string;
          proxyReady: boolean;
          proxyUrl: string | null;
        };
        serverMediaId = data.mediaId;
        proxyUrl = data.proxyReady ? data.proxyUrl : null;
      } else if (target.localFilePath && serverCapabilities.supportsLocalZeroCopy) {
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
      const bridge = getTrgvcDesktopBridge();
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

      // 3. Fast zero-copy local browser <video> metadata probe (900ms cap so 50GB+ files import instantly)
      let previewUrl = URL.createObjectURL(file);
      const localProbe = await probeBrowserLocalVideoDecode(previewUrl, 900);

      // 4. Instant Zero-CPU import plan (defer proxy transcoding to explicit user opt-in in Project Bin)
      const plan = planMediaIngestStrategy({
        fileSizeBytes: file.size,
        headerInfo,
        browserCanDecodeVideo: localProbe.canDecodeVideo,
        isNativeDesktop: Boolean(bridge?.isNativeDesktop),
        hasLocalPath: Boolean(localPath),
        serverFreeDiskBytes: serverCapabilities.freeTempDiskBytes,
        chunkBytes: serverCapabilities.chunkSizeBytes,
        deferProxyToManual: true,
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
      const baseClip = createVideoClip({
        id: newClipId,
        name: file.name,
        sourceKind: 'upload',
        fileIndex: nextAssetIndex,
        durationSec,
        colorIndex: nextAssetIndex + 1,
      });
      const newClip =
        sequenceVfxIds.length > 0
          ? { ...baseClip, vfxId: sequenceVfxIds[0], vfxIds: [...sequenceVfxIds] }
          : baseClip;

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
      if (
        autoProxyEnabledRef.current &&
        !isProxyActive &&
        shouldAutoBuildGpuProxy(
          {
            sizeBytes: newAsset.sizeBytes,
            width,
            height,
            codecLabel,
          },
          true
        ).shouldBuild
      ) {
        void handleBuildProxyForAssetIndex(nextAssetIndex);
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
    const bridge = getTrgvcDesktopBridge();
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

  const handleAddMediaBinToV2 = (
    item: MediaBinAssetItem,
    targetTrackId?: TimelineTrackId,
    explicitStartSec?: number
  ) => {
    pushTimelineHistory();
    const resolvedTrackId =
      targetTrackId ??
      tracks.find(
        (t) => (t.kind ?? inferTrackKind(t)) === 'video' && t.id !== 'v1'
      )?.id ??
      'v2';
    const startSec =
      typeof explicitStartSec === 'number' && Number.isFinite(explicitStartSec)
        ? Math.max(0, Number(explicitStartSec.toFixed(2)))
        : Number(playheadSec.toFixed(2));
    const id = `broll-${Date.now()}-${brollClips.length}`;
    const newOverlay: BrollOverlayClip = {
      id,
      trackId: resolvedTrackId,
      mediaKind: 'video',
      name: item.name,
      sourceKind: item.sourceKind,
      fileIndex: item.fileIndex,
      startSec,
      sourceOffsetSec: 0,
      sourceDurationSec: Math.max(0.5, item.durationSec),
      durationSec: Math.min(8, Math.max(2, item.durationSec)),
      layout: 'pip-br',
      opacityPct: 96,
      scalePct: 34,
      colorTag: '#a855f7',
    };
    setBrollClips((prev) => [...prev, newOverlay]);
    setSelectedOverlayIds([id]);
    setSelectedAudioIds([]);
    showNotice(
      `Placed "${item.name}" on Track ${resolvedTrackId.toUpperCase()} at ${startSec.toFixed(1)}s — select to cut, split, or trim`
    );
  };

  const ensureTrackForKind = useCallback(
    (kind: 'video' | 'picture' | 'audio'): TimelineTrackId => {
      const existing = tracks.find((t) => {
        const k = t.kind ?? inferTrackKind(t);
        if (kind === 'video') return k === 'video' && t.id !== 'v1';
        if (kind === 'audio') return k === 'audio' && t.id !== 'a1';
        return k === 'picture';
      });
      if (existing) return existing.id;
      const res = createNextTimelineTrack(tracks, kind);
      if (!res) return kind === 'audio' ? 'a2' : 'v2';
      setTracks(res.tracks);
      return res.created.id;
    },
    [tracks]
  );

  const handleAddPictureToTrack = useCallback(
    (
      item: MediaBinAssetItem,
      explicitTrackId?: TimelineTrackId,
      explicitStartSec?: number
    ) => {
      pushTimelineHistory();
      const targetTrackId = explicitTrackId ?? ensureTrackForKind('picture');
      const startSec =
        typeof explicitStartSec === 'number' && Number.isFinite(explicitStartSec)
          ? Math.max(0, Number(explicitStartSec.toFixed(2)))
          : Number(playheadSec.toFixed(2));
      const id = `pic-${Date.now()}-${brollClips.length}`;
      const newPic: BrollOverlayClip = {
        id,
        trackId: targetTrackId,
        mediaKind: 'picture',
        name: item.name,
        sourceKind: item.sourceKind,
        fileIndex: item.fileIndex,
        imageUrl: item.previewUrl,
        demoPictureStyle: item.demoPictureStyle ?? 'sunset-card',
        startSec,
        durationSec: Math.max(2, Math.min(12, item.durationSec || 5)),
        layout: 'pip-tr',
        opacityPct: 100,
        scalePct: 36,
        colorTag: '#8b5cf6',
      };
      setBrollClips((prev) => [...prev, newPic]);
      showNotice(
        `Placed picture "${item.name}" on Track ${targetTrackId.toUpperCase()} at ${startSec.toFixed(1)}s`
      );
    },
    [brollClips.length, ensureTrackForKind, playheadSec, pushTimelineHistory, showNotice]
  );

  const handleAddAudioToTrack = useCallback(
    (
      item: MediaBinAssetItem,
      explicitTrackId?: TimelineTrackId,
      explicitStartSec?: number
    ) => {
      pushTimelineHistory();
      const targetTrackId = explicitTrackId ?? ensureTrackForKind('audio');
      const startSec =
        typeof explicitStartSec === 'number' && Number.isFinite(explicitStartSec)
          ? Math.max(0, Number(explicitStartSec.toFixed(2)))
          : Number(playheadSec.toFixed(2));
      const id = `aud-${Date.now()}-${audioClips.length}`;
      const fullDur = Math.max(0.5, Number((item.durationSec || 6).toFixed(2)));
      const nextAudio: AudioTrackClip = {
        id,
        trackId: targetTrackId,
        name: item.name,
        sourceKind: item.sourceKind,
        audioUrl: item.previewUrl,
        audioAssetId: item.id,
        startSec,
        durationSec: fullDur,
        sourceOffsetSec: 0,
        sourceDurationSec: fullDur,
        fadeInSec: 0,
        fadeOutSec: 0,
        waveformPeaks: item.waveformPeaks,
        volumePct: 100,
        muted: false,
        colorTag: '#10b981',
      };
      setAudioClips((prev) => [...prev, nextAudio]);
      setSelectedClipIds([]);
      setSelectedOverlayIds([]);
      setSelectedAudioIds([id]);
      showNotice(
        `Placed audio "${item.name}" on Track ${targetTrackId.toUpperCase()} at ${startSec.toFixed(1)}s — select to cut, split, or mix`
      );
    },
    [audioClips.length, ensureTrackForKind, playheadSec, pushTimelineHistory, showNotice]
  );

  const handleDropMediaBinOnTrack = useCallback(
    (trackId: TimelineTrackId, payload: MediaBinDragPayload, dropTimeSec: number) => {
      const targetTrack = tracks.find((t) => t.id === trackId);
      const trackKind = targetTrack ? (targetTrack.kind ?? inferTrackKind(targetTrack)) : 'video';
      const picStyle: MediaBinAssetItem['demoPictureStyle'] =
        payload.demoPictureStyle === 'studio-badge' || payload.demoPictureStyle === 'neon-frame'
          ? payload.demoPictureStyle
          : 'sunset-card';
      const matchedAudioAsset =
        payload.mediaKind === 'audio'
          ? audioAssets.find((a) => a.id === payload.id) ?? null
          : null;
      const assetItem: MediaBinAssetItem = matchedAudioAsset ?? {
        id: payload.id,
        mediaKind: payload.mediaKind,
        name: payload.name,
        sourceKind: payload.sourceKind,
        fileIndex: payload.fileIndex,
        durationSec: payload.durationSec,
        width: payload.mediaKind === 'audio' ? 0 : 1920,
        height: payload.mediaKind === 'audio' ? 0 : 1080,
        codecLabel: payload.mediaKind.toUpperCase(),
        previewUrl: payload.previewUrl,
        demoPictureStyle: picStyle,
      };

      // Dropped onto Main Video Track V1
      if (trackId === 'v1' && payload.mediaKind === 'video') {
        pushTimelineHistory();
        const id = `clip-bin-${clipCounterRef.current++}`;
        const nextClip = createVideoClip({
          id,
          name: assetItem.name,
          sourceKind: assetItem.sourceKind,
          fileIndex: assetItem.fileIndex,
          durationSec: assetItem.durationSec,
          colorIndex: clips.length,
        });
        const insertIdx = timelineSlots.findIndex(
          (slot) => dropTimeSec < slot.timelineStartSec + slot.effectiveDurationSec * 0.5
        );
        setClips((prev) => {
          if (insertIdx < 0 || insertIdx >= prev.length) return [...prev, nextClip];
          const copy = [...prev];
          copy.splice(insertIdx, 0, nextClip);
          return copy;
        });
        setSelectedClipId(id);
        setSelectedClipIds([id]);
        showNotice(`Dropped "${assetItem.name}" onto Track V1`);
        return;
      }

      // Dropped onto an Audio track (A2, A3+) or dragging an Audio asset
      if (trackKind === 'audio' || payload.mediaKind === 'audio') {
        const audioTrackId =
          trackKind === 'audio' && trackId !== 'a1' ? trackId : ensureTrackForKind('audio');
        handleAddAudioToTrack(assetItem, audioTrackId, dropTimeSec);
        return;
      }

      // Dropped Picture asset or dropped onto a Picture track (P1+)
      if (payload.mediaKind === 'picture' || trackKind === 'picture') {
        const picTrackId = trackId === 'v1' ? ensureTrackForKind('picture') : trackId;
        handleAddPictureToTrack(assetItem, picTrackId, dropTimeSec);
        return;
      }

      // Video asset dropped onto V2 / V3+ overlay track
      handleAddMediaBinToV2(assetItem, trackId, dropTimeSec);
    },
    [
      audioAssets,
      clips.length,
      ensureTrackForKind,
      handleAddAudioToTrack,
      handleAddMediaBinToV2,
      handleAddPictureToTrack,
      pushTimelineHistory,
      showNotice,
      timelineSlots,
      tracks,
    ]
  );

  const handleReorderTracks = useCallback(
    (sourceTrackId: TimelineTrackId, targetTrackId: TimelineTrackId) => {
      if (sourceTrackId === targetTrackId) return;
      pushTimelineHistory();
      setTracks((prev) => reorderTimelineTracks(prev, sourceTrackId, targetTrackId));
      showNotice(
        `Reordered Track ${sourceTrackId.toUpperCase()} → ${targetTrackId.toUpperCase()}`
      );
    },
    [pushTimelineHistory, showNotice]
  );

  const handleImportPictureFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)
    );
    if (files.length === 0) return;

    const targetTrackId = ensureTrackForKind('picture');
    const createdAssets: MediaBinAssetItem[] = [];
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const img = new Image();
        img.onload = () => {
          pictureImagesRef.current.set(url, img);
          resolve({ w: img.naturalWidth || 1920, h: img.naturalHeight || 1080 });
        };
        img.onerror = () => resolve({ w: 1920, h: 1080 });
        img.src = url;
      });
      const item: MediaBinAssetItem = {
        id: `pic-up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        mediaKind: 'picture',
        name: file.name,
        sourceKind: 'upload',
        fileIndex: 0,
        durationSec: 5,
        width: dims.w,
        height: dims.h,
        codecLabel: (file.name.split('.').pop() || 'IMG').toUpperCase(),
        sizeBytes: file.size,
        previewUrl: url,
        file,
      };
      createdAssets.push(item);
    }

    setPictureAssets((prev) => [...prev, ...createdAssets]);
    if (createdAssets[0]) {
      handleAddPictureToTrack(createdAssets[0], targetTrackId);
    }
    setVideoFrameTick((t) => t + 1);
  };

  const handleImportAudioFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) =>
        f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(f.name)
    );
    if (files.length === 0) return;

    const targetTrackId = ensureTrackForKind('audio');
    const createdAssets: MediaBinAssetItem[] = [];
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const durationSec = await new Promise<number>((resolve) => {
        const el = document.createElement('audio');
        el.preload = 'metadata';
        el.onloadedmetadata = () =>
          resolve(Number.isFinite(el.duration) && el.duration > 0.2 ? el.duration : 8);
        el.onerror = () => resolve(8);
        el.src = url;
      });
      const item: MediaBinAssetItem = {
        id: `aud-up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        mediaKind: 'audio',
        name: file.name,
        sourceKind: 'upload',
        fileIndex: 0,
        durationSec: Number(durationSec.toFixed(2)),
        width: 0,
        height: 0,
        codecLabel: (file.name.split('.').pop() || 'AUDIO').toUpperCase(),
        sizeBytes: file.size,
        previewUrl: url,
        file,
      };
      createdAssets.push(item);

      // Decode real audio waveform peaks asynchronously so A2/A3+ clips display true transients
      void decodeMediaFileAudioPeaks(file, 200).then((peaks) => {
        if (!peaks || peaks.length === 0) return;
        setAudioAssets((prev) =>
          prev.map((a) => (a.id === item.id ? { ...a, waveformPeaks: peaks } : a))
        );
        setAudioClips((prev) =>
          prev.map((ac) => (ac.audioAssetId === item.id ? { ...ac, waveformPeaks: peaks } : ac))
        );
      });
    }

    setAudioAssets((prev) => [...prev, ...createdAssets]);
    if (createdAssets[0]) {
      handleAddAudioToTrack(createdAssets[0], targetTrackId);
    }
  };

  const handleSmartDropFiles = async (files: FileList) => {
    const all = Array.from(files);
    const images = all.filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)
    );
    const audios = all.filter(
      (f) =>
        f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(f.name)
    );
    const videos = all.filter((f) => !images.includes(f) && !audios.includes(f));
    if (videos.length > 0) await handleImportMultipleVideoFiles(videos);
    if (images.length > 0) await handleImportPictureFiles(images);
    if (audios.length > 0) await handleImportAudioFiles(audios);
  };

  const handleLoadMultiClipStarterPack = useCallback(() => {
    pushTimelineHistory();
    const c1 = createVideoClip({
      id: `clip-pack-${clipCounterRef.current++}`,
      name: 'Scene 1 · Main Camera A',
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 6,
      colorIndex: 0,
    });
    const c2 = createVideoClip({
      id: `clip-pack-${clipCounterRef.current++}`,
      name: 'Scene 2 · Wide Stage B',
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 6,
      colorIndex: 1,
    });
    c2.transitionInId = 'tr-wave';
    c2.transitionDurationSec = 0.9;

    const c3 = createVideoClip({
      id: `clip-pack-${clipCounterRef.current++}`,
      name: 'Scene 3 · Closing Shot C',
      sourceKind: 'demo',
      fileIndex: 0,
      durationSec: 6,
      colorIndex: 2,
    });
    c3.transitionInId = 'tr-wave';
    c3.transitionDurationSec = 0.9;
    c3.transitionOutId = 'tr-dip-black';
    c3.transitionOutDurationSec = 0.9;

    setClips([c1, c2, c3]);
    setSelectedClipId(c2.id);
    setSelectedClipIds([c2.id]);
    setActiveTransitionTarget({ clipId: c2.id, edge: 'cut' });
    setPlayheadSec(5.75);
    showNotice('Loaded 3-Clip Pack: Wave between scenes + Dip to Black at video end');
  }, [pushTimelineHistory, showNotice]);

  const handleApplyTransitionToTarget = useCallback(
    (target: TransitionTargetRef, transitionId: string, durationSec?: number) => {
      pushTimelineHistory();
      const spec = findStudioTransition(transitionId);
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== target.clipId) return c;
          if (target.edge === 'outro') {
            if (transitionId === 'tr-cut') {
              return { ...c, transitionOutId: 'tr-cut', transitionOutDurationSec: 0 };
            }
            return {
              ...c,
              transitionOutId: transitionId,
              transitionOutDurationSec:
                typeof durationSec === 'number'
                  ? durationSec
                  : (c.transitionOutDurationSec ?? 0) > 0.1
                    ? c.transitionOutDurationSec
                    : spec?.defaultDurationSec ?? 0.85,
            };
          }
          if (transitionId === 'tr-cut') {
            return { ...c, transitionInId: 'tr-cut', transitionDurationSec: 0 };
          }
          return {
            ...c,
            transitionInId: transitionId,
            transitionDurationSec:
              typeof durationSec === 'number'
                ? durationSec
                : c.transitionDurationSec > 0.1
                  ? c.transitionDurationSec
                  : spec?.defaultDurationSec ?? 0.9,
          };
        })
      );
      setSelectedClipId(target.clipId);
      setSelectedClipIds([target.clipId]);
      setActiveTransitionTarget(target);
      const edgeLabel =
        target.edge === 'outro'
          ? 'Video End'
          : target.edge === 'intro'
            ? 'Video Start'
            : 'Cut';
      showNotice(
        spec
          ? `Applied ${spec.name} to ${edgeLabel} (${(durationSec ?? spec.defaultDurationSec).toFixed(2)}s)`
          : `Cleared ${edgeLabel} transition`
      );
    },
    [pushTimelineHistory, showNotice]
  );

  const handleUpdateTargetDuration = useCallback(
    (target: TransitionTargetRef, durationSec: number) => {
      const clamped = clampTransitionDurationSec(durationSec);
      setClips((prev) =>
        prev.map((c) => {
          if (c.id !== target.clipId) return c;
          return target.edge === 'outro'
            ? { ...c, transitionOutDurationSec: clamped }
            : { ...c, transitionDurationSec: clamped };
        })
      );
    },
    []
  );

  const handleApplyTransitionToAllCuts = useCallback(
    (transitionId: string, durationSec: number) => {
      pushTimelineHistory();
      const spec = findStudioTransition(transitionId);
      setClips((prev) =>
        prev.map((c, idx) =>
          idx === 0
            ? c
            : {
                ...c,
                transitionInId: transitionId,
                transitionDurationSec: durationSec,
              }
        )
      );
      showNotice(
        `Applied ${spec?.name ?? transitionId} (${durationSec.toFixed(2)}s) to all ${Math.max(
          0,
          clips.length - 1
        )} cuts`
      );
    },
    [clips.length, pushTimelineHistory, showNotice]
  );

  const handlePreviewTransitionTarget = useCallback(
    (target: TransitionTargetRef) => {
      const slot = timelineSlots.find((s) => s.clip.id === target.clipId);
      if (!slot) return;
      setSelectedClipId(target.clipId);
      setActiveTransitionTarget(target);
      if (target.edge === 'intro') {
        setPlayheadSec(0);
        setIsPlaying(true);
        return;
      }
      if (target.edge === 'outro') {
        const dur = Math.max(0.4, slot.clip.transitionOutDurationSec || 0.85);
        const startSec = Math.max(
          slot.timelineStartSec,
          Number((slot.timelineEndSec - dur - 0.35).toFixed(2))
        );
        setPlayheadSec(startSec);
        setIsPlaying(true);
        return;
      }
      const dur = Math.max(0.4, slot.clip.transitionDurationSec || 0.9);
      const startSec = Math.max(0, Number((slot.timelineStartSec - dur * 0.7).toFixed(2)));
      setPlayheadSec(startSec);
      setIsPlaying(true);
    },
    [timelineSlots]
  );

  const handleAddTimelineTrack = useCallback(
    (kind: 'video' | 'picture' | 'audio') => {
      const res = createNextTimelineTrack(tracks, kind);
      if (!res) {
        showNotice(`Maximum ${kind} track count reached`);
        return;
      }
      pushTimelineHistory();
      setTracks(res.tracks);
      showNotice(
        `Added track ${res.created.shortLabel} (${res.created.label})`
      );
    },
    [pushTimelineHistory, showNotice, tracks]
  );

  const handleRemoveTimelineTrack = useCallback(
    (trackId: TimelineTrackId) => {
      pushTimelineHistory();
      const target = tracks.find((t) => t.id === trackId);
      setTracks((prev) => removeTimelineTrack(prev, trackId));
      setBrollClips((prev) => prev.filter((ov) => (ov.trackId ?? 'v2') !== trackId));
      setAudioClips((prev) => prev.filter((ac) => ac.trackId !== trackId));
      if (target) {
        showNotice(`Removed track ${target.shortLabel}`);
      }
    },
    [pushTimelineHistory, showNotice, tracks]
  );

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
          showNotice('Toggled TRGVC Studio audio track replacement');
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
          downloadTextArtifact(edl, 'trgvc-video-sequence.edl', 'text/plain;charset=utf-8');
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
          downloadTextArtifact(xml, 'trgvc-video-sequence.fcpxml', 'application/xml;charset=utf-8');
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

  const handleCancelDirectExport = useCallback(async () => {
    if (directExportPollRef.current !== null) {
      window.clearInterval(directExportPollRef.current);
      directExportPollRef.current = null;
    }
    const jobId = directExportJobIdRef.current;
    directExportJobIdRef.current = null;
    setIsExporting(false);
    setExportProgressLabel('');
    setDirectExportStatus(null);
    if (jobId) {
      try {
        await fetch(`/api/video-editor/export/${encodeURIComponent(jobId)}/cancel`, {
          method: 'POST',
        });
      } catch {
        // Ignore network error on cancel
      }
      showNotice('Video export cancelled.');
    }
  }, [showNotice]);

  useEffect(() => {
    return () => {
      if (directExportPollRef.current !== null) {
        window.clearInterval(directExportPollRef.current);
        directExportPollRef.current = null;
      }
      const pendingJobId = directExportJobIdRef.current;
      if (pendingJobId) {
        directExportJobIdRef.current = null;
        void fetch(`/api/video-editor/export/${encodeURIComponent(pendingJobId)}/cancel`, {
          method: 'POST',
        }).catch(() => {});
      }
    };
  }, []);

  // Real server-side FFmpeg multi-format export with live ETA & progress telemetry
  const handleRealMultiFormatExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setDirectExportStatus(null);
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
        fd.append('video', demoBlob, 'trgvc-demo-reel.webm');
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

      // Attach ALL referenced timeline extra audio files (A2/A3+, video-on-audio-lane, studio, or demo WAV)
      const { serializedAudioClips: exportAudioClips } = await attachTimelineAudioClipsToFormData({
        formData: fd,
        audioClips,
        audioAssets: audioAssets.map((a) => ({
          id: a.id,
          name: a.name,
          file: a.file ?? null,
          previewUrl: a.previewUrl,
          durationSec: a.durationSec,
        })),
        videoAssets: assetsRef.current.map((a, idx) => ({
          fileIndex: idx,
          name: a.name,
          file: a.file ?? null,
          serverMediaId: a.serverMediaId ?? null,
          localFilePath: a.localFilePath ?? null,
          sizeBytes: a.sizeBytes,
          durationSec: a.durationSec,
          width: a.width,
          height: a.height,
          fps: a.fps,
          codecLabel: a.codecLabel,
        })),
        studioAudioBlob: studioAudioBlob ?? null,
      });

      // Attach ALL uploaded picture overlays (P1+, V2/V3 images)
      const { serializedBrollClips } = await attachPictureOverlaysToFormData({
        formData: fd,
        brollClips,
        pictureAssets: pictureAssets.map((p) => ({
          id: p.id,
          name: p.name,
          file: p.file ?? null,
          previewUrl: p.previewUrl,
        })),
      });

      const manifest = {
        clips: exportClips,
        mediaIds,
        brollClips: serializedBrollClips,
        audioClips: exportAudioClips,
        gaussianBlurs,
        colorWheels,
        toneCurves,
        chromaKey,
        frameMask,
        stabilizeLens,
        cinemaFrameOverlay,
        titleClips,
        titleOverlay,
        captions,
        captionsBurnIn,
        tracks: tracks.map((t) => ({
          id: t.id,
          kind: t.kind,
          visible: t.visible !== false,
          muted: t.muted,
          solo: t.solo,
          volumePct: t.volumePct ?? 100,
        })),
        grade,
        transform,
        exportOptions: {
          ...exportOptions,
          audioMixMode: exportOptions.audioMixMode ?? 'mix',
        },
        filename: `${studioTrackTitle || 'trgvc'}-edit`,
      };
      fd.append('manifest', JSON.stringify(manifest));

      setExportProgressLabel(
        `Starting ${activeFormatSpec.label} (${exportOptions.width}×${exportOptions.height} @ ${exportOptions.fps}fps)...`
      );
      const startResp = await fetch('/api/video-editor/export/start', {
        method: 'POST',
        body: fd,
      });

      if (!startResp.ok) {
        const errData = (await startResp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `Server returned HTTP ${startResp.status}`);
      }

      const started = (await startResp.json()) as {
        jobId: string;
        status: VideoExportJobStatus;
      };
      directExportJobIdRef.current = started.jobId;
      setDirectExportStatus(started.status);

      await new Promise<void>((resolve, reject) => {
        const pollOnce = async () => {
          const currentId = directExportJobIdRef.current;
          if (!currentId) {
            resolve();
            return;
          }
          try {
            const resp = await fetch(
              `/api/video-editor/export/${encodeURIComponent(currentId)}/status`,
              { cache: 'no-store' }
            );
            if (!resp.ok) {
              if (resp.status === 404) {
                throw new Error('Export session expired on server.');
              }
              return;
            }
            const snap = (await resp.json()) as VideoExportJobStatus;
            if (directExportJobIdRef.current !== currentId) return;
            setDirectExportStatus(snap);
            setExportProgressLabel(
              `${snap.progressPct.toFixed(0)}% · ${formatEtaRemaining(snap.etaSec)}`
            );

            if (snap.phase === 'done') {
              if (directExportPollRef.current !== null) {
                window.clearInterval(directExportPollRef.current);
                directExportPollRef.current = null;
              }
              directExportJobIdRef.current = null;
              if (snap.downloadUrl) {
                const a = document.createElement('a');
                a.href = snap.downloadUrl;
                a.download = snap.filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
              }
              showNotice(
                `Exported ${activeFormatSpec.label} (${(snap.outputBytes / (1024 * 1024)).toFixed(2)} MB in ${snap.elapsedSec.toFixed(1)}s)`
              );
              resolve();
            } else if (snap.phase === 'error') {
              if (directExportPollRef.current !== null) {
                window.clearInterval(directExportPollRef.current);
                directExportPollRef.current = null;
              }
              directExportJobIdRef.current = null;
              reject(new Error(snap.error || 'Multi-format export failed.'));
            } else if (snap.phase === 'cancelled') {
              if (directExportPollRef.current !== null) {
                window.clearInterval(directExportPollRef.current);
                directExportPollRef.current = null;
              }
              directExportJobIdRef.current = null;
              resolve();
            }
          } catch (pollErr) {
            if (directExportPollRef.current !== null) {
              window.clearInterval(directExportPollRef.current);
              directExportPollRef.current = null;
            }
            directExportJobIdRef.current = null;
            reject(pollErr instanceof Error ? pollErr : new Error('Export status polling failed.'));
          }
        };

        void pollOnce();
        directExportPollRef.current = window.setInterval(() => {
          void pollOnce();
        }, 300);
      });
    } catch (err) {
      showNotice(
        err instanceof Error ? `Export failed: ${err.message}` : 'Multi-format export failed.'
      );
    } finally {
      if (directExportPollRef.current !== null) {
        window.clearInterval(directExportPollRef.current);
        directExportPollRef.current = null;
      }
      directExportJobIdRef.current = null;
      setIsExporting(false);
      setExportProgressLabel('');
      setDirectExportStatus(null);
    }
  };

  // Decode real audio waveforms asynchronously for imported video files
  useEffect(() => {
    let cancelled = false;
    assets.forEach((asset, idx) => {
      if (!asset.file || clipWaveforms[idx] || waveformDecodingRef.current.has(idx)) return;
      waveformDecodingRef.current.add(idx);
      void decodeMediaFileAudioPeaks(asset.file, 240).then((peaks) => {
        if (cancelled) return;
        if (peaks && peaks.length > 0) {
          setClipWaveforms((prev) => ({ ...prev, [idx]: peaks }));
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [assets, clipWaveforms]);

  const handleToggleAutoProxy = () => {
    const next = !autoProxyEnabledRef.current;
    setAutoProxyEnabled(next);
    try {
      window.localStorage.setItem('trgvc-studio:auto-proxy-enabled', next ? '1' : '0');
    } catch {
      // ignore storage restrictions
    }
    showNotice(
      next
        ? 'Background Auto-Proxy ON — 4K, HEVC, ProRes & large imports will automatically build GPU H.264 proxies'
        : 'Background Auto-Proxy OFF — imports stay instant zero-CPU direct decode'
    );
  };

  const buildCurrentExportJob = (jobId?: string): VideoEditorExportJob => ({
    id: jobId ?? `nle-job-${Date.now()}`,
    sequenceName: studioTrackTitle || 'Sequence 01',
    clips: clips.map((c) => ({ ...c })),
    assets: assetsRef.current.map((a, idx) => ({
      fileIndex: idx,
      name: a.name,
      sizeBytes: a.sizeBytes,
      durationSec: a.durationSec,
      width: a.width,
      height: a.height,
      fps: a.fps,
      codecLabel: a.codecLabel,
      serverMediaId: a.serverMediaId ?? null,
      localFilePath: a.localFilePath ?? null,
      file: a.file ?? null,
    })),
    grade: { ...grade },
    transform: { ...transform },
    exportOptions: {
      ...exportOptions,
      audioMixMode: exportOptions.audioMixMode ?? 'mix',
    },
    tracks: tracks.map((t) => ({ ...t })),
    brollClips: brollClips.map((b) => ({ ...b })),
    brollClipsCount: brollClips.length,
    pictureAssets: pictureAssets.map((p) => ({
      id: p.id,
      name: p.name,
      file: p.file ?? null,
      previewUrl: p.previewUrl,
    })),
    gaussianBlurs: gaussianBlurs.map((g) => ({ ...g })),
    colorWheels: {
      shadows: { ...colorWheels.shadows },
      midtones: { ...colorWheels.midtones },
      highlights: { ...colorWheels.highlights },
      vibrance: colorWheels.vibrance,
      fadedFilm: colorWheels.fadedFilm,
    },
    toneCurves: {
      rgb: { ...toneCurves.rgb },
      red: { ...toneCurves.red },
      green: { ...toneCurves.green },
      blue: { ...toneCurves.blue },
      skinWarmth: toneCurves.skinWarmth,
      shadowTint: toneCurves.shadowTint,
      clarity: toneCurves.clarity,
    },
    chromaKey: { ...chromaKey },
    frameMask: { ...frameMask },
    stabilizeLens: { ...stabilizeLens },
    cinemaFrameOverlay: { ...cinemaFrameOverlay },
    titleClips: titleClips.map((t) => ({ ...t })),
    titleOverlay: { ...titleOverlay },
    captions: captions.map((c) => ({ ...c })),
    captionStyle,
    captionsBurnIn,
    audioClips: audioClips.map((a) => ({ ...a })),
    audioAssets: audioAssets.map((a) => ({
      id: a.id,
      name: a.name,
      file: a.file ?? null,
      previewUrl: a.previewUrl,
      durationSec: a.durationSec,
    })),
    audioClipsCount: audioClips.length,
    studioAudioBlob: studioAudioBlob ?? null,
    studioTrackTitle: studioTrackTitle || 'Sequence 01',
    captureDemoBlob: captureProceduralDemoBlob,
  });

  // Auto-sync active Video Editor sequence into Unified Export Studio whenever sequence changes
  useEffect(() => {
    if (!onSyncActiveSequenceJob) return;
    if (clips.length === 0 && brollClips.length === 0 && audioClips.length === 0) {
      onSyncActiveSequenceJob(null);
      return;
    }
    onSyncActiveSequenceJob(buildCurrentExportJob('nle-live-sequence'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    clips,
    assets,
    grade,
    transform,
    exportOptions,
    tracks,
    brollClips,
    pictureAssets,
    gaussianBlurs,
    colorWheels,
    toneCurves,
    chromaKey,
    frameMask,
    stabilizeLens,
    cinemaFrameOverlay,
    titleClips,
    titleOverlay,
    captions,
    captionStyle,
    captionsBurnIn,
    audioClips,
    audioAssets,
    studioAudioBlob,
    studioTrackTitle,
  ]);

  const handleSaveProjectFile = () => {
    try {
      const json = serializeTrgvcProject({
        sequenceName: studioTrackTitle || 'Sequence 01',
        mediaManifest: assetsRef.current.map((a, idx) => ({
          fileIndex: idx,
          name: a.name,
          sizeBytes: a.sizeBytes,
          durationSec: a.durationSec,
          width: a.width,
          height: a.height,
          fps: a.fps,
          codecLabel: a.codecLabel,
          localFilePath: a.localFilePath ?? null,
        })),
        clips,
        brollClips,
        audioClips,
        markers,
        tracks,
        grade,
        transform,
        titleOverlay,
        motionKeyframes,
        chromaKey,
        frameMask,
        audioMixer,
        exportOptions,
      });
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const slug = (studioTrackTitle || 'trgvc-sequence')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug || 'trgvc-sequence'}.trgvc`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showNotice(`Saved resumable project ${slug || 'trgvc-sequence'}.trgvc (${clips.length} clips)`);
    } catch (err) {
      showNotice(err instanceof Error ? `Save failed: ${err.message}` : 'Could not save .trgvc project.');
    }
  };

  const applyParsedTrgvcProject = (
    project: TrgvcProjectDocument,
    relinkedFilesByIndex: Record<number, File> = {}
  ) => {
    const nextAssets: UploadedVideoAsset[] = project.mediaManifest.map((m) => {
      const relinked = relinkedFilesByIndex[m.fileIndex];
      if (relinked) {
        return {
          file: relinked,
          previewUrl: URL.createObjectURL(relinked),
          name: relinked.name,
          sizeBytes: relinked.size,
          durationSec: m.durationSec,
          width: m.width,
          height: m.height,
          fps: m.fps,
          codecLabel: m.codecLabel,
          serverMediaId: null,
          localFilePath: m.localFilePath ?? null,
          ingestMode: 'direct',
          isProxyActive: false,
        };
      }
      const existing = assetsRef.current.find(
        (a) => a.name.toLowerCase() === m.name.toLowerCase() && (a.sizeBytes === m.sizeBytes || m.sizeBytes <= 0)
      );
      if (existing) return existing;
      return {
        file: null,
        previewUrl: '',
        name: m.name,
        sizeBytes: m.sizeBytes,
        durationSec: m.durationSec,
        width: m.width,
        height: m.height,
        fps: m.fps,
        codecLabel: m.codecLabel,
        serverMediaId: null,
        localFilePath: m.localFilePath ?? null,
        ingestMode: 'metadata-only',
        isProxyActive: false,
      };
    });

    assetsRef.current = nextAssets;
    setAssets(nextAssets);
    setClipWaveforms({});
    waveformDecodingRef.current.clear();
    setClips(project.clips.map((c) => ({ ...c })));
    setBrollClips(project.brollClips.map((b) => ({ ...b })));
    setAudioClips(project.audioClips.map((a) => ({ ...a })));
    setMarkers(project.markers.map((mk) => ({ ...mk })));
    if (project.tracks.length > 0) setTracks(project.tracks.map((t) => ({ ...t })));
    if (project.grade) setGrade({ ...project.grade });
    if (project.transform) setTransform({ ...project.transform });
    if (project.titleOverlay) setTitleOverlay({ ...project.titleOverlay });
    if (project.motionKeyframes) setMotionKeyframes({ ...project.motionKeyframes });
    if (project.chromaKey) setChromaKey({ ...project.chromaKey });
    if (project.frameMask) setFrameMask({ ...project.frameMask });
    if (project.audioMixer) setAudioMixer({ ...project.audioMixer });
    if (project.exportOptions) setExportOptions({ ...project.exportOptions });
    setSelectedClipId(project.clips[0]?.id ?? '');
    setSelectedClipIds(project.clips[0]?.id ? [project.clips[0].id] : []);
    setPlayheadSec(0);
    setVideoFrameTick((t) => t + 1);
    const linkedCount = nextAssets.filter((a) => Boolean(a.previewUrl)).length;
    showNotice(
      `Opened project "${project.sequenceName}" (${project.clips.length} clips · ${linkedCount}/${nextAssets.length} media online)`
    );
  };

  const handleProjectFileChosen = async (file: File | null) => {
    if (!file) return;
    try {
      const rawText = await file.text();
      const parsed = parseTrgvcProject(rawText);
      if (!parsed.ok) {
        showNotice(parsed.error);
        return;
      }
      const doc = parsed.document;
      const linkedIndices = new Set<number>();
      doc.mediaManifest.forEach((m) => {
        const match = assetsRef.current.find(
          (a) =>
            Boolean(a.previewUrl) &&
            a.name.toLowerCase() === m.name.toLowerCase() &&
            (a.sizeBytes === m.sizeBytes || m.sizeBytes <= 0)
        );
        if (match) linkedIndices.add(m.fileIndex);
      });
      const missing = findMissingProjectMedia(doc, linkedIndices);
      if (missing.length > 0) {
        setPendingRelinkState({ project: doc, missing });
      } else {
        applyParsedTrgvcProject(doc);
      }
    } catch (err) {
      showNotice(err instanceof Error ? `Open project failed: ${err.message}` : 'Invalid .trgvc project file.');
    }
  };

  // Route the edited multi-track Video NLE sequence directly into Export Media Studio with GPU encoding
  const handleOpenInExportMediaStudio = () => {
    if (!onSendToExportMediaStudio) {
      setActiveTab('export');
      return;
    }
    onSendToExportMediaStudio(buildCurrentExportJob());
  };

  if (!isOpen) return null;

  const activeColorName =
    VIDEO_COLOR_GRADE_PRESETS.find((p) => p.id === grade.presetId)?.name ?? 'Custom Grade';
  const activeVfxIds = selectedClip ? getClipActiveVfxIds(selectedClip) : sequenceVfxIds;
  const activeVfxName =
    activeVfxIds.length === 0
      ? 'Clean'
      : activeVfxIds.length === 1
        ? VIDEO_VFX_PRESETS.find((v) => v.id === activeVfxIds[0])?.name ?? '1 FX'
        : `${activeVfxIds.length} Stacked FX`;

  const toggleActiveVfxId = (vfxId: string) => {
    if (selectedClip) {
      updateSelectedClip((c) => toggleClipVfxId(c, vfxId));
      return;
    }
    setSequenceVfxIds((prev) => {
      if (vfxId === 'vfx-none') return [];
      if (prev.includes(vfxId)) return prev.filter((id) => id !== vfxId);
      return [...prev, vfxId];
    });
  };

  const clearAllActiveVfx = () => {
    if (selectedClip) {
      updateSelectedClip((c) => ({ ...c, vfxId: 'vfx-none', vfxIds: [] }));
      return;
    }
    setSequenceVfxIds([]);
  };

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
      {/* Hidden multi-media pickers (Video, Picture, Audio) & dual video decoders */}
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
      <input
        ref={pictureInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/*"
        className="sr-only"
        aria-label="Import picture or graphic overlays"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportPictureFiles(e.target.files);
          }
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
        className="sr-only"
        aria-label="Import audio or music tracks"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportAudioFiles(e.target.files);
          }
          e.currentTarget.value = '';
        }}
      />

      <div
        className={
          isDocked
            ? 'w-full h-full flex-1 min-w-0 min-h-0 bg-[var(--studio-panel)] flex flex-col overflow-hidden text-[var(--studio-ink)]'
            : 'w-full max-w-[1440px] h-[94vh] max-h-[900px] rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl flex flex-col overflow-hidden text-[var(--studio-ink)]'
        }
      >
        {/* STUDIO NLE TOP WORKSPACE BAR */}
        <VideoEditorHeader
          studioTrackTitle={studioTrackTitle}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            setLeftDockTab('inspector');
          }}
          showMediaBin={showMediaBin}
          onToggleMediaBin={() => setShowMediaBin((v) => !v)}
          isImporting={isImporting}
          onTriggerImport={() => void handleTriggerVideoImport()}
          targetAspect={transform.targetAspect}
          onChangeTargetAspect={(aspect) =>
            setTransform((prev) => ({ ...prev, targetAspect: aspect }))
          }
          showSafeGuides={titleOverlay.showSafeGuides}
          showTimecodeBurnIn={titleOverlay.showTimecodeBurnIn}
          activeWorkspacePreset={activeWorkspacePreset}
          onApplyWorkspacePreset={handleApplyWorkspacePreset}
          sequenceFps={exportOptions.fps}
          onChangeSequenceFps={(fps) => {
            setExportOptions((prev) => ({ ...prev, fps }));
            showNotice(`Sequence Frame Rate set to ${fps} fps`);
          }}
          timecodeDisplay={timecodeDisplay}
          onChangeTimecodeDisplay={setTimecodeDisplay}
          monitorGuideMode={monitorGuideMode}
          onChangeMonitorGuideMode={setMonitorGuideMode}
          onRunNleAction={runNleAction}
          onOpenExportStudio={handleOpenInExportMediaStudio}
          onSaveProjectFile={handleSaveProjectFile}
          onOpenProjectFile={() => projectFileInputRef.current?.click()}
          isDocked={isDocked}
          onClose={onClose}
        />

        {/* 4-QUADRANT INDEPENDENTLY RESIZABLE WORKSTATION */}
        <div
          ref={quadrantGridRef}
          data-testid="premiere-4quadrant-grid"
          style={
            {
              '--ve-top-left-px': `${topLeftPx}px`,
              '--ve-bottom-left-px': `${bottomLeftPx}px`,
              '--ve-top-pct': `${topRowPct}%`,
            } as React.CSSProperties
          }
          className="flex-1 min-h-0 grid grid-cols-1 lg:grid-rows-[minmax(0,var(--ve-top-pct))_7px_minmax(0,1fr)] gap-0 bg-[var(--studio-frame)] p-[3px] overflow-hidden"
        >
          {/* TOP-ROW VERTICAL SPLITTER (Effect Controls <-> Program Monitor — independent of Bottom Row) */}
          <PanelResizeHandle
            orientation="vertical"
            ariaLabel="Resize Effect Controls and Program Monitor width"
            testId="video-resize-top-col"
            valueNow={topLeftPx}
            valueMin={240}
            valueMax={720}
            onDragStart={() => {
              dragStartTopLeftPxRef.current = topLeftPx;
            }}
            onDragDelta={(deltaPx) => {
              const containerW = quadrantGridRef.current?.clientWidth ?? 1280;
              const maxAllowed = Math.max(320, Math.min(720, containerW - 360));
              setTopLeftPx(
                applyPaneDelta(dragStartTopLeftPxRef.current, deltaPx, 1, 240, maxAllowed)
              );
            }}
            onReset={() => setTopLeftPx(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftTopPx)}
            onKeyboardStep={(step) =>
              setTopLeftPx((prev) => applyPaneDelta(prev, step, 1, 240, 720))
            }
            className="hidden lg:flex lg:col-start-1 lg:row-start-1 lg:justify-self-start lg:ml-[var(--ve-top-left-px)] lg:h-full"
          />

          {/* HORIZONTAL CENTER SPLITTER (Program Monitor / Effects <-> Timeline / Project Bin) */}
          <PanelResizeHandle
            orientation="horizontal"
            ariaLabel="Resize Video Preview and Multi-Track Timeline height"
            testId="video-resize-row-split"
            valueNow={Math.round(topRowPct)}
            valueMin={22}
            valueMax={78}
            onDragStart={() => {
              dragStartTopPctRef.current = topRowPct;
            }}
            onDragDelta={(deltaPx) => {
              const containerH = quadrantGridRef.current?.clientHeight ?? 800;
              setTopRowPct(applySplitRatioDelta(dragStartTopPctRef.current, deltaPx, containerH, 22, 78));
            }}
            onReset={() => setTopRowPct(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorTopPct)}
            onKeyboardStep={(step) => {
              const containerH = quadrantGridRef.current?.clientHeight ?? 800;
              setTopRowPct((prev) => applySplitRatioDelta(prev, step, containerH, 22, 78));
            }}
            className="hidden lg:flex lg:col-start-1 lg:row-start-2"
          />

          {/* BOTTOM-ROW VERTICAL SPLITTER (Project Bin <-> Multi-Track Timeline — independent of Top Row) */}
          {showMediaBin && (
            <PanelResizeHandle
              orientation="vertical"
              ariaLabel="Resize Project Bin and Timeline width"
              testId="video-resize-bottom-col"
              valueNow={bottomLeftPx}
              valueMin={220}
              valueMax={720}
              onDragStart={() => {
                dragStartBottomLeftPxRef.current = bottomLeftPx;
              }}
              onDragDelta={(deltaPx) => {
                const containerW = quadrantGridRef.current?.clientWidth ?? 1280;
                const maxAllowed = Math.max(320, Math.min(720, containerW - 360));
                setBottomLeftPx(
                  applyPaneDelta(dragStartBottomLeftPxRef.current, deltaPx, 1, 220, maxAllowed)
                );
              }}
              onReset={() => setBottomLeftPx(DEFAULT_STUDIO_PANEL_LAYOUT.videoEditorLeftBottomPx)}
              onKeyboardStep={(step) =>
                setBottomLeftPx((prev) => applyPaneDelta(prev, step, 1, 220, 720))
              }
              className="hidden lg:flex lg:col-start-1 lg:row-start-3 lg:justify-self-start lg:ml-[var(--ve-bottom-left-px)] lg:h-full"
            />
          )}

          {/* QUADRANT 3 (BOTTOM-LEFT): PREMIERE PROJECT BIN */}
          {showMediaBin && (
            <div
              data-testid="video-media-bin-pane"
              className="lg:col-start-1 lg:row-start-3 lg:justify-self-start lg:w-[var(--ve-bottom-left-px)] lg:h-full min-h-0 min-w-0 flex border border-[#2f2f2f] bg-[#1d1d1d] overflow-hidden"
            >
              <VideoMediaBin
                assets={mediaBinItems}
                pictureAssets={pictureAssets}
                audioAssets={audioAssets}
                isImporting={isImporting}
                importProgress={importProgress}
                onTriggerImport={() => void handleTriggerVideoImport()}
                onTriggerPictureImport={() => pictureInputRef.current?.click()}
                onTriggerAudioImport={() => audioInputRef.current?.click()}
                onDropFiles={(files) => void handleSmartDropFiles(files)}
                onAppendToV1={handleAppendMediaBinToV1}
                onAddToV2Overlay={(item) => handleAddMediaBinToV2(item)}
                onAddPictureToTrack={(item) => handleAddPictureToTrack(item)}
                onAddAudioToTrack={(item) => handleAddAudioToTrack(item)}
                onBuildProxy={(asset) => void handleBuildProxyForAssetIndex(asset.fileIndex)}
                onLoadStarterMultiClip={handleLoadMultiClipStarterPack}
                autoProxyEnabled={autoProxyEnabled}
                onToggleAutoProxy={handleToggleAutoProxy}
              />
            </div>
          )}

          {/* QUADRANT 2 (TOP-RIGHT): STUDIO PROGRAM MONITOR + STEREO VU METER + TRANSPORT */}
          <section
            aria-label="Program Monitor"
            data-testid="video-program-monitor-pane"
            className="lg:col-start-1 lg:row-start-1 lg:justify-self-start lg:ml-[calc(var(--ve-top-left-px)+7px)] lg:w-[calc(100%-var(--ve-top-left-px)-7px)] lg:h-full min-h-0 min-w-0 flex flex-col border border-[#2f2f2f] bg-[#1d1d1d] overflow-hidden"
          >
            {/* Program Monitor Panel Tab Bar */}
            <div className="h-8 px-2.5 border-b border-[#2f2f2f] bg-[#232323] flex items-center justify-between gap-2 text-[10.5px] shrink-0">
              <div className="flex items-center gap-2 min-w-0 h-full">
                <span className="inline-flex items-center h-full px-2 border-t-2 border-t-[#2d8ceb] bg-[#1d1d1d] text-[#e4e4e4] font-semibold whitespace-nowrap">
                  Program: {studioTrackTitle || 'Sequence 01'}
                </span>
                <span className="text-[#8e8e8e] truncate font-mono text-[10px]">
                  {selectedClip?.name ?? 'No Clip'}
                </span>
                {activeTransition && (
                  <span
                    data-testid="monitor-active-transition-label"
                    className="text-amber-300 font-mono text-[10px] font-semibold whitespace-nowrap"
                  >
                    FX: {activeTransition.transition.name} ({Math.round(activeTransition.progress * 100)}%)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#8e8e8e] shrink-0">
                <button
                  type="button"
                  data-testid="monitor-free-transform-toggle"
                  aria-pressed={monitorTransformEnabled}
                  onClick={() => {
                    setMonitorTransformEnabled((v) => {
                      const next = !v;
                      showNotice(
                        next
                          ? 'Free Move & Resize ON — drag the box or corner handles on the video'
                          : 'Free Move & Resize handles hidden'
                      );
                      return next;
                    });
                  }}
                  title="Freely move & resize video directly on the Program Monitor"
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border font-semibold ${
                    monitorTransformEnabled
                      ? 'bg-[#2680eb]/25 border-[#2680eb] text-[#66b8ff]'
                      : 'bg-[#161616] border-[#383838] hover:border-[#2680eb] text-[#cccccc]'
                  }`}
                >
                  <Move className="w-3 h-3" />
                  <span>Move/Resize</span>
                </button>
                <button
                  type="button"
                  data-testid="monitor-compare-toggle"
                  aria-pressed={compareSplitActive}
                  onClick={() => {
                    setCompareSplitActive((v) => {
                      const next = !v;
                      showNotice(next ? 'Program Monitor A/B Split Compare: ON' : 'Program Monitor A/B Split Compare: OFF');
                      return next;
                    });
                  }}
                  title="Toggle A/B Split-Screen Color Compare"
                  className={`px-1.5 py-0.5 rounded-[2px] border font-semibold ${
                    compareSplitActive
                      ? 'bg-[#2680eb]/25 border-[#2680eb] text-[#4da6ff]'
                      : 'bg-[#161616] border-[#383838] hover:border-[#2680eb] text-[#cccccc]'
                  }`}
                >
                  A/B
                </button>
                <button
                  type="button"
                  data-testid="video-fx-bypass-btn"
                  aria-pressed={perfConfig.bypassColorPreview || perfConfig.bypassVfxPreview}
                  onClick={() => {
                    const nextBypass = !(perfConfig.bypassColorPreview || perfConfig.bypassVfxPreview);
                    setPerfConfig((p) => ({
                      ...p,
                      bypassColorPreview: nextBypass,
                      bypassVfxPreview: nextBypass,
                    }));
                    showNotice(
                      nextBypass
                        ? 'Global FX Bypass: ON (Raw Source Preview)'
                        : 'Global FX Bypass: OFF (Color + VFX Active)'
                    );
                  }}
                  title="Global FX Mute — Bypass Color & VFX (Shift+E)"
                  className={`px-1.5 py-0.5 rounded-[2px] border font-semibold italic ${
                    perfConfig.bypassColorPreview || perfConfig.bypassVfxPreview
                      ? 'bg-amber-500/20 border-amber-400/70 text-amber-300'
                      : 'bg-[#161616] border-[#383838] hover:border-[#2680eb] text-[#4da6ff]'
                  }`}
                >
                  fx
                </button>
                <select
                  aria-label="Program Monitor Zoom"
                  data-testid="video-monitor-zoom-select"
                  value={String(monitorZoom)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMonitorZoom(val === 'fit' ? 'fit' : (Number(val) as MonitorZoomPreset));
                  }}
                  className="px-1.5 py-0.5 rounded-[2px] bg-[#161616] border border-[#383838] hover:border-[#2680eb] text-[#cccccc] text-[10px] font-mono"
                >
                  {MONITOR_ZOOM_PRESETS.map((z) => (
                    <option key={String(z.id)} value={String(z.id)}>
                      {z.label}
                    </option>
                  ))}
                </select>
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
                    const spec = resolvePlaybackBufferDimensions(1920, 1080, nextScale);
                    setPerfConfig((p) => ({ ...p, previewScale: nextScale }));
                    showNotice(
                      `Playback Resolution: ${spec.label}${spec.pixelSavingsPct > 0 ? ` (−${spec.pixelSavingsPct}% pixel fill)` : ' (Native HQ)'}`
                    );
                  }}
                  title="Playback Resolution (Full / 1/2 / 1/4 Proxy Buffer Optimization)"
                  className={`px-1.5 py-0.5 rounded-[2px] border ${
                    perfConfig.previewScale < 1
                      ? 'bg-[#2680eb]/20 border-[#2680eb] text-[#4da6ff]'
                      : 'bg-[#161616] border-[#383838] hover:border-[#2680eb] text-[#cccccc]'
                  }`}
                >
                  {perfConfig.previewScale === 1 ? 'Full' : perfConfig.previewScale === 0.5 ? '1/2' : '1/4'}
                </button>
                <span className="hidden xl:inline">{activeColorName}</span>
                <span className="text-[#4da6ff]">{activeFormatSpec.shortLabel}</span>
              </div>
            </div>

            {/* Program Monitor Native GPU Video + HiDPI Overlay Stage + Right Stereo Audio VU Level Meter */}
            <div className="flex-1 min-h-0 flex bg-[#0a0a0a] relative overflow-hidden">
              <div className="flex-1 min-w-0 min-h-0 flex items-center justify-center p-2.5 relative overflow-hidden">
                {(() => {
                  const activePlaySlot = activePlayheadClip;
                  const activeRenderClip = activePlaySlot?.slot.clip ?? clips[0] ?? null;
                  const activeRenderAsset =
                    activeRenderClip && activeRenderClip.sourceKind === 'upload'
                      ? assets[activeRenderClip.fileIndex] ?? null
                      : null;
                  const v1VisibleNow = tracks.find((t) => t.id === 'v1')?.visible ?? true;
                  const hasActiveGaussNow =
                    resolveActiveGaussianBlursAtTime(gaussianBlurs, playheadSec, totalDurationSec, 'v1').length > 0 ||
                    resolveActiveGaussianBlursAtTime(gaussianBlurs, playheadSec, totalDurationSec, 'v2').length > 0 ||
                    resolveActiveGaussianBlursAtTime(gaussianBlurs, playheadSec, totalDurationSec, 'v3').length > 0 ||
                    resolveActiveGaussianBlursAtTime(gaussianBlurs, playheadSec, totalDurationSec, 'all').length > 0;
                  const showNativeVideoLayer = Boolean(
                    v1VisibleNow &&
                      !activeTransition &&
                      !hasActiveGaussNow &&
                      !monitorTransformEnabled &&
                      !isClipFrameCustomTransformed(activeRenderClip) &&
                      perfConfig.previewScale === 1 &&
                      activeRenderClip?.sourceKind === 'upload' &&
                      activeRenderAsset?.previewUrl
                  );
                  const primaryDeckNow = dualDeckPlan.primaryActiveDeck;
                  const activeDeckElNow =
                    primaryDeckNow === 'A' ? videoElRef.current : outgoingVideoElRef.current;
                  const wheelCssFilter = computeColorWheelsCssFilter(colorWheels);
                  const curveCssFilter = computeToneCurvesCssFilter(toneCurves);
                  const extraNativeFilters = [wheelCssFilter, curveCssFilter].filter(Boolean).join(' ');
                  const baseNativeCssFilter = perfConfig.bypassColorPreview
                    ? 'none'
                    : buildLiveCanvasFilterString(
                        grade,
                        perfConfig.bypassVfxPreview ? [] : getClipActiveVfxIds(activeRenderClip)
                      );
                  const nativeCssFilter =
                    baseNativeCssFilter === 'none'
                      ? !extraNativeFilters || perfConfig.bypassColorPreview
                        ? 'none'
                        : extraNativeFilters
                      : !extraNativeFilters
                        ? baseNativeCssFilter
                        : `${baseNativeCssFilter} ${extraNativeFilters}`;
                  const activeCaptionCue =
                    captionsBurnIn ? findActiveCaptionAtTime(captions, playheadSec) : null;
                  const zoomScale = Math.max(1, transform.zoomPct / 100);
                  const nativeCssTransform = [
                    transform.rotateDeg !== 0 ? `rotate(${transform.rotateDeg}deg)` : '',
                    `scale(${(transform.flipHorizontal ? -1 : 1) * zoomScale}, ${(transform.flipVertical ? -1 : 1) * zoomScale})`,
                    transform.panX !== 0 || transform.panY !== 0
                      ? `translate(${-transform.panX * 0.5}%, ${-transform.panY * 0.5}%)`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  const monitorSize = resolveMonitorCanvasSize(
                    transform.targetAspect,
                    activeDeckElNow?.videoWidth || activeRenderAsset?.width || 0,
                    activeDeckElNow?.videoHeight || activeRenderAsset?.height || 0
                  );
                  const showDeckANative = showNativeVideoLayer && primaryDeckNow === 'A';
                  const showDeckBNative = showNativeVideoLayer && primaryDeckNow === 'B';
                  return (
                    <div className="w-full h-full flex items-center justify-center [container-type:size]">
                      <div
                        data-testid="video-editor-monitor-stage"
                        data-native-gpu-preview={showNativeVideoLayer ? 'true' : 'false'}
                        data-primary-deck={primaryDeckNow}
                        data-fx-bypass={perfConfig.bypassColorPreview || perfConfig.bypassVfxPreview ? 'true' : 'false'}
                        data-playback-scale={String(perfConfig.previewScale)}
                        data-monitor-zoom={String(monitorZoom)}
                        style={{
                          aspectRatio: `${monitorSize.w} / ${monitorSize.h}`,
                          width: `min(100cqw, 100cqh * ${monitorSize.w} / ${monitorSize.h})`,
                          height: 'auto',
                          transform: monitorZoom === 'fit' ? undefined : `scale(${monitorZoom / 100})`,
                        }}
                        className="relative max-w-full max-h-full border border-[#2a2a2a] bg-black overflow-visible"
                      >
                        <div className="relative w-full h-full overflow-hidden">
                        {/* Direct 100% Native GPU Video Deck A (Even Timeline Slots + Constant-Power Crossfade) */}
                        <video
                          ref={videoElRef}
                          data-testid="video-deck-a"
                          data-deck="A"
                          playsInline
                          preload="auto"
                          style={{
                            filter: nativeCssFilter,
                            transform: nativeCssTransform,
                            objectFit: transform.fitMode === 'contain' ? 'contain' : 'cover',
                          }}
                          className={`absolute inset-0 w-full h-full transition-opacity duration-75 ${
                            showDeckANative ? 'opacity-100' : 'opacity-0 pointer-events-none'
                          }`}
                          onLoadedMetadata={(e) => {
                            const el = e.currentTarget;
                            if (pendingPrimarySeekRef.current !== null) {
                              const t = pendingPrimarySeekRef.current;
                              pendingPrimarySeekRef.current = null;
                              try {
                                el.currentTime = Math.max(0, Math.min(el.duration || t, t));
                              } catch {
                                // ignore seek errors
                              }
                            }
                            if (deckShouldPlayRef.current.A && shuttleRate >= 0 && el.paused) {
                              void el.play().catch((err: unknown) => {
                                const errName = (err as { name?: string } | null)?.name;
                                if (errName === 'NotAllowedError') {
                                  el.muted = true;
                                  void el.play().catch(() => undefined);
                                }
                              });
                            }
                            setVideoFrameTick((tick) => tick + 1);
                          }}
                          onLoadedData={(e) => {
                            const el = e.currentTarget;
                            setVideoFrameTick((t) => t + 1);
                            if (el.videoWidth === 0 || el.videoHeight === 0) {
                              setStatusMessage(
                                'Raw codec loaded zero-copy. Click "Optional: Build GPU Proxy" in Project Bin for smooth scrubbing, or export directly with GPU.'
                              );
                            }
                          }}
                          onCanPlay={() => setVideoFrameTick((t) => t + 1)}
                          onPlaying={() => setVideoFrameTick((t) => t + 1)}
                          onSeeked={() => setVideoFrameTick((t) => t + 1)}
                          onError={() => {
                            setStatusMessage(
                              'Codec requires optional GPU Proxy for live preview — click "Optional: Build GPU Proxy" in Project Bin.'
                            );
                          }}
                        />
                        {/* Direct 100% Native GPU Video Deck B (Odd Timeline Slots + Reload-Free Transition Pre-Cue) */}
                        <video
                          ref={outgoingVideoElRef}
                          data-testid="video-deck-b"
                          data-deck="B"
                          playsInline
                          preload="auto"
                          style={{
                            filter: nativeCssFilter,
                            transform: nativeCssTransform,
                            objectFit: transform.fitMode === 'contain' ? 'contain' : 'cover',
                          }}
                          className={`absolute inset-0 w-full h-full transition-opacity duration-75 ${
                            showDeckBNative ? 'opacity-100' : 'opacity-0 pointer-events-none'
                          }`}
                          onLoadedMetadata={(e) => {
                            const el = e.currentTarget;
                            if (pendingOutgoingSeekRef.current !== null) {
                              const t = pendingOutgoingSeekRef.current;
                              pendingOutgoingSeekRef.current = null;
                              try {
                                el.currentTime = Math.max(0, Math.min(el.duration || t, t));
                              } catch {
                                // ignore seek errors
                              }
                            }
                            if (deckShouldPlayRef.current.B && shuttleRate >= 0 && el.paused) {
                              void el.play().catch((err: unknown) => {
                                const errName = (err as { name?: string } | null)?.name;
                                if (errName === 'NotAllowedError') {
                                  el.muted = true;
                                  void el.play().catch(() => undefined);
                                }
                              });
                            }
                            setVideoFrameTick((tick) => tick + 1);
                          }}
                          onLoadedData={() => setVideoFrameTick((t) => t + 1)}
                          onCanPlay={() => setVideoFrameTick((t) => t + 1)}
                          onPlaying={() => setVideoFrameTick((t) => t + 1)}
                          onSeeked={() => setVideoFrameTick((t) => t + 1)}
                        />
                        {/* Dedicated Hidden Video Decks for simultaneous V2 & V3 Overlay Videos */}
                        <video
                          ref={overlayVideoElRef}
                          data-testid="video-deck-overlay"
                          muted
                          playsInline
                          preload="auto"
                          className="hidden"
                          onLoadedData={() => setVideoFrameTick((t) => t + 1)}
                          onCanPlay={() => setVideoFrameTick((t) => t + 1)}
                          onSeeked={() => setVideoFrameTick((t) => t + 1)}
                        />
                        <video
                          ref={overlayVideoElV3Ref}
                          data-testid="video-deck-overlay-v3"
                          muted
                          playsInline
                          preload="auto"
                          className="hidden"
                          onLoadedData={() => setVideoFrameTick((t) => t + 1)}
                          onCanPlay={() => setVideoFrameTick((t) => t + 1)}
                          onSeeked={() => setVideoFrameTick((t) => t + 1)}
                        />
                        {/* Full-HD / Native Overlay & Live Transitions Compositor Canvas */}
                        <canvas
                          ref={canvasRef}
                          data-testid="video-editor-monitor"
                          data-active-transition={activeTransition?.transition.id ?? 'none'}
                          style={{
                            transform:
                              computeStabilizeMonitorTransform(stabilizeLens).cssTransform !== 'none'
                                ? computeStabilizeMonitorTransform(stabilizeLens).cssTransform
                                : undefined,
                          }}
                          className="relative z-10 w-full h-full block pointer-events-none transition-transform duration-100"
                        />
                        </div>

                        {/* Premiere-Style Interactive Free Move & Resize Overlay (Gaussian Mask / V2 Overlay / V1 Video) */}
                        {selectedGaussianBlur && selectedGaussianBlur.maskShape !== 'full-frame' ? (
                          <MonitorTransformOverlay
                            targetKind="gauss-mask"
                            label={`Gauss Mask (${selectedGaussianBlur.invertMask ? 'Inverted' : 'Area'})`}
                            isEllipse={selectedGaussianBlur.maskShape === 'ellipse'}
                            box={{
                              xPct: selectedGaussianBlur.maskXPct,
                              yPct: selectedGaussianBlur.maskYPct,
                              wPct: selectedGaussianBlur.maskWidthPct,
                              hPct: selectedGaussianBlur.maskHeightPct,
                            }}
                            onChange={(nextBox: NormalizedCanvasBoxPct) => {
                              setGaussianBlurs((prev) =>
                                prev.map((g) =>
                                  g.id === selectedGaussianBlur.id
                                    ? {
                                        ...g,
                                        maskXPct: nextBox.xPct,
                                        maskYPct: nextBox.yPct,
                                        maskWidthPct: nextBox.wPct,
                                        maskHeightPct: nextBox.hPct,
                                      }
                                    : g
                                )
                              );
                            }}
                            onReset={() => {
                              setGaussianBlurs((prev) =>
                                prev.map((g) =>
                                  g.id === selectedGaussianBlur.id
                                    ? { ...g, maskXPct: 28, maskYPct: 28, maskWidthPct: 44, maskHeightPct: 42 }
                                    : g
                                )
                              );
                            }}
                          />
                        ) : selectedOverlayClip ? (
                          <MonitorTransformOverlay
                            targetKind="overlay"
                            label={`${(selectedOverlayClip.trackId || 'v2').toUpperCase()} · ${selectedOverlayClip.name.slice(0, 14)}`}
                            box={resolveOverlayBoxPct(selectedOverlayClip)}
                            onChange={(nextBox: NormalizedCanvasBoxPct) => {
                              setBrollClips((prev) =>
                                prev.map((ov) =>
                                  ov.id === selectedOverlayClip.id
                                    ? {
                                        ...ov,
                                        layout: 'free',
                                        xPct: nextBox.xPct,
                                        yPct: nextBox.yPct,
                                        widthPct: nextBox.wPct,
                                        heightPct: nextBox.hPct,
                                        scalePct: Math.round(Math.max(12, Math.min(100, nextBox.wPct))),
                                      }
                                    : ov
                                )
                              );
                            }}
                            onReset={() => {
                              setBrollClips((prev) =>
                                prev.map((ov) =>
                                  ov.id === selectedOverlayClip.id
                                    ? { ...ov, layout: 'pip-br', scalePct: 34, xPct: undefined, yPct: undefined, widthPct: undefined, heightPct: undefined }
                                    : ov
                                )
                              );
                            }}
                          />
                        ) : monitorTransformEnabled && activeRenderClip ? (
                          <MonitorTransformOverlay
                            targetKind="v1"
                            label={`V1 · ${activeRenderClip.name.slice(0, 14)}`}
                            box={computeClipFrameRectPct(activeRenderClip)}
                            onChange={(nextBox: NormalizedCanvasBoxPct) => {
                              setClips((prev) =>
                                prev.map((c) =>
                                  c.id === activeRenderClip.id
                                    ? {
                                        ...c,
                                        frameXPct: nextBox.xPct,
                                        frameYPct: nextBox.yPct,
                                        frameWidthPct: nextBox.wPct,
                                        frameHeightPct: nextBox.hPct,
                                      }
                                    : c
                                )
                              );
                            }}
                            onReset={() => {
                              setClips((prev) =>
                                prev.map((c) =>
                                  c.id === activeRenderClip.id
                                    ? {
                                        ...c,
                                        frameXPct: undefined,
                                        frameYPct: undefined,
                                        frameWidthPct: undefined,
                                        frameHeightPct: undefined,
                                      }
                                    : c
                                )
                              );
                            }}
                          />
                        ) : null}

                        {/* Program Monitor Broadcast Framing Guides (Rule of Thirds / Title Safe / Crosshair) */}
                        {monitorGuideMode === 'rule-of-thirds' && (
                          <div
                            data-testid="monitor-guide-overlay"
                            className="absolute inset-0 z-15 pointer-events-none"
                          >
                            <div className="absolute top-0 bottom-0 left-1/3 w-px bg-white/30" />
                            <div className="absolute top-0 bottom-0 left-2/3 w-px bg-white/30" />
                            <div className="absolute left-0 right-0 top-1/3 h-px bg-white/30" />
                            <div className="absolute left-0 right-0 top-2/3 h-px bg-white/30" />
                          </div>
                        )}
                        {monitorGuideMode === 'safe-area' && (
                          <div
                            data-testid="monitor-guide-overlay"
                            className="absolute inset-0 z-15 pointer-events-none"
                          >
                            <div className="absolute inset-[5%] border border-dashed border-sky-400/55" />
                            <div className="absolute inset-[10%] border border-dashed border-amber-400/65" />
                          </div>
                        )}
                        {monitorGuideMode === 'crosshair' && (
                          <div
                            data-testid="monitor-guide-overlay"
                            className="absolute inset-0 z-15 pointer-events-none flex items-center justify-center"
                          >
                            <div className="w-8 h-px bg-amber-300/75" />
                            <div className="absolute h-8 w-px bg-amber-300/75" />
                          </div>
                        )}

                        {/* Cinema Letterbox Matte Bars (2.39:1 / 2.35:1 / 1.85:1 / 4:3) */}
                        {cinemaFrameOverlay.matteRatio !== 'none' &&
                          (() => {
                            const geo = computeCinemaMatteGeometry(cinemaFrameOverlay.matteRatio);
                            return (
                              <div
                                data-testid="monitor-cinema-matte"
                                data-ratio={cinemaFrameOverlay.matteRatio}
                                className="absolute inset-0 z-15 pointer-events-none"
                              >
                                {geo.barTopBottomPct > 0 && (
                                  <>
                                    <div
                                      className="absolute inset-x-0 top-0 bg-black"
                                      style={{ height: `${geo.barTopBottomPct}%` }}
                                    />
                                    <div
                                      className="absolute inset-x-0 bottom-0 bg-black"
                                      style={{ height: `${geo.barTopBottomPct}%` }}
                                    />
                                  </>
                                )}
                                {geo.pillarLeftRightPct > 0 && (
                                  <>
                                    <div
                                      className="absolute inset-y-0 left-0 bg-black"
                                      style={{ width: `${geo.pillarLeftRightPct}%` }}
                                    />
                                    <div
                                      className="absolute inset-y-0 right-0 bg-black"
                                      style={{ width: `${geo.pillarLeftRightPct}%` }}
                                    />
                                  </>
                                )}
                              </div>
                            );
                          })()}

                        {/* Cinema Composition & 9:16 Social Safe Guides */}
                        {cinemaFrameOverlay.guide !== 'none' && (
                          <div
                            data-testid="monitor-cinema-guide"
                            data-guide={cinemaFrameOverlay.guide}
                            className="absolute inset-0 z-15 pointer-events-none"
                          >
                            {cinemaFrameOverlay.guide === 'thirds' && (
                              <>
                                <div className="absolute top-0 bottom-0 left-1/3 w-px bg-white/35" />
                                <div className="absolute top-0 bottom-0 left-2/3 w-px bg-white/35" />
                                <div className="absolute left-0 right-0 top-1/3 h-px bg-white/35" />
                                <div className="absolute left-0 right-0 top-2/3 h-px bg-white/35" />
                              </>
                            )}
                            {cinemaFrameOverlay.guide === 'golden' && (
                              <>
                                <div className="absolute top-0 bottom-0 left-[38.2%] w-px bg-amber-300/45" />
                                <div className="absolute top-0 bottom-0 left-[61.8%] w-px bg-amber-300/45" />
                                <div className="absolute left-0 right-0 top-[38.2%] h-px bg-amber-300/45" />
                                <div className="absolute left-0 right-0 top-[61.8%] h-px bg-amber-300/45" />
                              </>
                            )}
                            {cinemaFrameOverlay.guide === 'crosshair' && (
                              <div className="w-full h-full flex items-center justify-center">
                                <div className="w-10 h-px bg-sky-300/75" />
                                <div className="absolute h-10 w-px bg-sky-300/75" />
                                <div className="absolute w-4 h-4 rounded-full border border-sky-300/60" />
                              </div>
                            )}
                            {cinemaFrameOverlay.guide === 'social-9x16' && (
                              <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[31.6%] border-x border-dashed border-[#31a8ff]/85 bg-[#31a8ff]/[0.04]">
                                <span className="absolute top-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-[2px] bg-black/75 text-[8.5px] font-mono text-[#7bc4ff] whitespace-nowrap">
                                  9:16 REELS SAFE
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Broadcast Channel Bug Watermark */}
                        {cinemaFrameOverlay.watermarkEnabled &&
                          cinemaFrameOverlay.watermarkText.trim() && (
                            <div
                              data-testid="monitor-cinema-watermark"
                              style={{ opacity: cinemaFrameOverlay.watermarkOpacityPct / 100 }}
                              className={`absolute z-20 pointer-events-none px-2 py-0.5 rounded-[3px] bg-black/50 border border-white/15 text-[10px] font-semibold tracking-[0.14em] uppercase text-white shadow-sm ${
                                cinemaFrameOverlay.watermarkCorner === 'top-left'
                                  ? compareSplitActive
                                    ? 'top-9 left-3'
                                    : 'top-3 left-3'
                                  : cinemaFrameOverlay.watermarkCorner === 'top-right'
                                    ? compareSplitActive
                                      ? 'top-9 right-3'
                                      : 'top-3 right-3'
                                    : cinemaFrameOverlay.watermarkCorner === 'bottom-left'
                                      ? compareSplitActive
                                        ? 'bottom-9 left-3'
                                        : 'bottom-3 left-3'
                                      : compareSplitActive
                                        ? 'bottom-9 right-3'
                                        : 'bottom-3 right-3'
                              }`}
                            >
                              {cinemaFrameOverlay.watermarkText.trim()}
                            </div>
                          )}

                        {/* Interactive Program Monitor A/B Split Compare Wipe */}
                        {compareSplitActive && (
                          <div
                            data-testid="monitor-ab-compare-divider"
                            className="absolute inset-0 z-20 pointer-events-none"
                          >
                            <div
                              style={{ left: `${compareSplitPct}%` }}
                              className="absolute top-0 bottom-0 w-[1.5px] bg-[#4da6ff] shadow-[0_0_8px_rgba(77,166,255,0.8)]"
                            >
                              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#131822]/95 border border-[#4da6ff] flex items-center justify-center text-[9px] font-bold text-[#7bc4ff] shadow">
                                ⇆
                              </div>
                            </div>
                            <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[2px] bg-black/75 border border-white/15 text-[9.5px] font-mono uppercase tracking-wider text-white/85">
                              Original {compareSplitPct}%
                            </span>
                            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-[2px] bg-[#2680eb]/85 border border-[#4da6ff]/50 text-[9.5px] font-mono uppercase tracking-wider text-white">
                              Graded
                            </span>
                            <input
                              type="range"
                              aria-label="Drag A/B split compare divider"
                              data-testid="monitor-ab-split-range"
                              min={10}
                              max={90}
                              step={1}
                              value={compareSplitPct}
                              onChange={(e) => setCompareSplitPct(Number(e.target.value))}
                              className="pointer-events-auto absolute inset-x-0 bottom-2 mx-auto w-[46%] h-1.5 accent-[#31a8ff] opacity-85 hover:opacity-100 cursor-ew-resize"
                            />
                          </div>
                        )}

                        {/* Live Caption / Subtitle Burn-In Overlay */}
                        {activeCaptionCue && (
                          <div
                            data-testid="monitor-caption-overlay"
                            className="absolute inset-x-4 bottom-5 z-20 flex justify-center pointer-events-none"
                          >
                            <span
                              className={
                                captionStyle === 'broadcast-box'
                                  ? 'px-3 py-1 rounded-[3px] bg-black/80 text-white text-[13px] font-medium text-center leading-snug max-w-[90%] shadow'
                                  : captionStyle === 'social-pop'
                                    ? 'px-3 py-1 rounded-[4px] bg-amber-400 text-[#0c0d10] text-[14px] font-extrabold uppercase tracking-wide text-center leading-snug max-w-[90%] shadow-md'
                                    : captionStyle === 'minimal-lower'
                                      ? 'px-2.5 py-0.5 text-white/95 text-[12px] tracking-wide bg-black/45 rounded-[2px] text-center max-w-[90%]'
                                      : 'px-2 py-0.5 text-white text-[14px] font-bold text-center leading-snug max-w-[90%] [text-shadow:0_1px_3px_rgba(0,0,0,0.95),0_0_8px_rgba(0,0,0,0.9)]'
                              }
                            >
                              {activeCaptionCue.text}
                            </span>
                          </div>
                        )}

                        {clips.length === 0 && brollClips.length === 0 && audioClips.length === 0 && (
                          <div
                            data-testid="video-monitor-empty-state"
                            className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-6 bg-[#080a0f]/85"
                          >
                            <div className="w-10 h-10 rounded-md bg-[#2d8ceb]/12 border border-[#2d8ceb]/30 flex items-center justify-center mb-3">
                              <Film className="w-5 h-5 text-[#2d8ceb]" aria-hidden="true" />
                            </div>
                            <p className="text-[13px] font-semibold text-[#e6eaf2]">
                              No media on timeline
                            </p>
                            <p className="text-[11px] text-[#8d96a8] mt-1 max-w-xs leading-relaxed">
                              Import video, picture, or audio files into the Project Bin or load a sample multi-clip sequence to start editing.
                            </p>
                            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                              <button
                                type="button"
                                data-testid="video-monitor-import-btn"
                                onClick={() => fileInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[#2d8ceb] hover:bg-[#3a98f5] text-white text-[11.5px] font-semibold transition-colors"
                              >
                                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Import Video / Media</span>
                              </button>
                              <button
                                type="button"
                                data-testid="video-monitor-load-demo-btn"
                                onClick={handleLoadMultiClipStarterPack}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[#22252d] hover:bg-[#2c303a] border border-[#3a3f4b] text-[#e4e8f0] text-[11.5px] font-medium transition-colors"
                              >
                                <Clapperboard className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
                                <span>Load Demo Sequence</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
                {statusMessage && (
                  <div
                    role="status"
                    className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-[3px] bg-[#161b24]/95 border border-[#2d8ceb]/55 text-[10.5px] text-[#e4e4e4] shadow-lg max-w-[92%] truncate"
                  >
                    {statusMessage}
                  </div>
                )}
              </div>

              {/* Premiere Pro CC Vertical Stereo Audio Meter (L / R dB) */}
              <div
                aria-label="Master Stereo Audio Level Meter"
                data-testid="premiere-audio-vu-meter"
                className="w-8 shrink-0 bg-[#161616] border-l border-[#2f2f2f] py-2 px-1 flex flex-col items-center justify-between select-none"
              >
                <span className="text-[8.5px] font-mono text-[#767676]">dB</span>
                <div className="flex-1 w-full my-1 flex items-end justify-center gap-[3px]">
                  {[0, 1].map((ch) => {
                    const hasTimelineMedia = clips.length > 0 || audioClips.length > 0;
                    const muted = !hasTimelineMedia || Boolean(selectedClip?.muted);
                    const lvl = muted
                      ? 0
                      : isPlaying
                        ? Math.round(
                            38 +
                              Math.abs(Math.sin(playheadSec * (ch === 0 ? 7.3 : 8.1) + ch)) * 46
                          )
                        : 4;
                    return (
                      <div
                        key={ch}
                        className="w-[7px] h-full bg-[#0c0c0c] border border-[#292929] rounded-[1px] overflow-hidden flex flex-col justify-end"
                      >
                        <div
                          className="w-full transition-[height] duration-75"
                          style={{
                            height: `${lvl}%`,
                            background:
                              'linear-gradient(to top, #10b981 0%, #22c55e 65%, #f59e0b 86%, #ef4444 100%)',
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
                <span className="text-[8px] font-mono text-[#767676]">L R</span>
              </div>
            </div>

            {/* Authentic Premiere Pro CC Program Transport Bar */}
            <div className="h-9 px-3 border-t border-[#2f2f2f] bg-[#232323] flex items-center justify-between gap-2 shrink-0">
              {/* Left: Broadcast Blue Timecode (SMPTE / Frames / Seconds) */}
              <span
                data-testid="video-editor-timecode"
                className="font-mono tabular-nums text-[12px] font-semibold text-[#2d8ceb] shrink-0"
              >
                {formatSequenceTimecodeDisplay(playheadSec, exportOptions.fps, timecodeDisplay)}
              </span>

              {/* Center: Broadcast Transport Controls */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setInOut((prev) => ({ ...prev, inSec: Number(playheadSec.toFixed(2)) }))}
                  title="Mark In (I)"
                  className="px-1.5 py-0.5 rounded-[2px] text-[11px] font-mono text-[#a3a3a3] hover:text-white hover:bg-[#323232]"
                >
                  {'{'}
                </button>
                <button
                  type="button"
                  onClick={() => setInOut((prev) => ({ ...prev, outSec: Number(playheadSec.toFixed(2)) }))}
                  title="Mark Out (O)"
                  className="px-1.5 py-0.5 rounded-[2px] text-[11px] font-mono text-[#a3a3a3] hover:text-white hover:bg-[#323232]"
                >
                  {'}'}
                </button>
                <button
                  type="button"
                  onClick={() => setPlayheadSec(inOut.inSec ?? 0)}
                  title="Go to In Point (Home)"
                  className="px-1 py-0.5 rounded-[2px] text-[10px] font-mono text-[#8e8e8e] hover:text-white hover:bg-[#323232]"
                >
                  |&lt;
                </button>
                <button
                  type="button"
                  onClick={() => setPlayheadSec(inOut.outSec ?? totalDurationSec)}
                  title="Go to Out Point (End)"
                  className="px-1 py-0.5 rounded-[2px] text-[10px] font-mono text-[#8e8e8e] hover:text-white hover:bg-[#323232]"
                >
                  &gt;|
                </button>
                <button
                  type="button"
                  data-testid="video-shuttle-rev-btn"
                  onClick={() => {
                    setShuttleRate((prev) => {
                      const next = stepShuttleRate(prev, 'j');
                      setIsPlaying(next !== 0);
                      return next;
                    });
                  }}
                  aria-label="Shuttle reverse (J)"
                  title="Shuttle Reverse (J: -1x / -2x / -4x / -8x)"
                  className="p-1.5 rounded-[2px] text-[#b8b8b8] hover:text-white hover:bg-[#323232]"
                >
                  <Rewind className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setShuttleRate(0);
                    setPlayheadSec((p) => stepFrameTime(p, -1, exportOptions.fps, totalDurationSec));
                  }}
                  aria-label="Step back one frame"
                  title="Step Back 1 Frame (,)"
                  className="p-1.5 rounded-[2px] text-[#b8b8b8] hover:text-white hover:bg-[#323232]"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="video-editor-play-btn"
                  onClick={() =>
                    setIsPlaying((p) => {
                      const next = !p;
                      setShuttleRate(next ? 1 : 0);
                      return next;
                    })
                  }
                  aria-label={isPlaying ? 'Pause video preview' : 'Play video preview'}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[2px] bg-[#2680eb] hover:bg-[#3b91f5] text-white text-[11px] font-semibold whitespace-nowrap"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setShuttleRate(0);
                    setPlayheadSec((p) => stepFrameTime(p, 1, exportOptions.fps, totalDurationSec));
                  }}
                  aria-label="Step forward one frame"
                  title="Step Forward 1 Frame (.)"
                  className="p-1.5 rounded-[2px] text-[#b8b8b8] hover:text-white hover:bg-[#323232]"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="video-shuttle-fwd-btn"
                  onClick={() => {
                    setShuttleRate((prev) => {
                      const next = stepShuttleRate(prev, 'l');
                      setIsPlaying(next !== 0);
                      return next;
                    });
                  }}
                  aria-label="Shuttle forward (L)"
                  title="Shuttle Forward (L: +1x / +2x / +4x / +8x)"
                  className="p-1.5 rounded-[2px] text-[#b8b8b8] hover:text-white hover:bg-[#323232]"
                >
                  <FastForward className="w-3.5 h-3.5" />
                </button>
                <span
                  data-testid="video-shuttle-badge"
                  title="Broadcast J-K-L Shuttle Speed"
                  className={`px-1.5 py-0.5 rounded-[2px] font-mono tabular-nums text-[10px] border ${
                    shuttleRate !== 0
                      ? 'bg-[#2680eb]/20 border-[#2680eb] text-[#4da6ff] font-semibold'
                      : 'bg-[#181818] border-[#333333] text-[#888888]'
                  }`}
                >
                  {shuttleRate === 0 ? 'J·K·L' : formatShuttleBadge(shuttleRate)}
                </span>
                <button
                  type="button"
                  aria-pressed={perfConfig.autoLoopPreview}
                  onClick={() =>
                    setPerfConfig((p) => ({ ...p, autoLoopPreview: !p.autoLoopPreview }))
                  }
                  title="Loop Playback"
                  className={`p-1.5 rounded-[2px] ${
                    perfConfig.autoLoopPreview
                      ? 'bg-[#233245] text-[#4da6ff]'
                      : 'text-[#8e8e8e] hover:text-white hover:bg-[#323232]'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => runNleAction('nle-mute-toggle')}
                  title={selectedClip?.muted ? 'Unmute Clip Audio' : 'Mute Clip Audio'}
                  aria-label={selectedClip?.muted ? 'Unmute Clip Audio' : 'Mute Clip Audio'}
                  className={`p-1.5 rounded-[2px] ${
                    selectedClip?.muted
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'text-[#8e8e8e] hover:text-white hover:bg-[#323232]'
                  }`}
                >
                  {selectedClip?.muted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  data-testid="video-export-frame-btn"
                  onClick={() => {
                    const canvas = canvasRef.current;
                    if (!canvas || canvas.width === 0 || canvas.height === 0) {
                      showNotice('Load media to export a still frame.');
                      return;
                    }
                    try {
                      const dataUrl = canvas.toDataURL('image/png');
                      if (onSendFrameToPhotoStudio) {
                        onSendFrameToPhotoStudio(
                          dataUrl,
                          `${(selectedClip?.name || 'frame').replace(/\.[^.]+$/, '')}-${computeSmpteFromSec(playheadSec, exportOptions.fps).replace(/:/g, '-')}.png`
                        );
                        showNotice('Grabbed frame and sent to Photo Studio');
                      } else {
                        const a = document.createElement('a');
                        a.href = dataUrl;
                        a.download = `trgvc-frame-${Date.now()}.png`;
                        a.click();
                        showNotice('Exported still frame PNG');
                      }
                    } catch {
                      showNotice('Frame grab ready once media is loaded.');
                    }
                  }}
                  title="Export Frame to Photo Studio (Camera Frame Grab)"
                  aria-label="Export Frame"
                  className="p-1.5 rounded-[2px] text-[#b8b8b8] hover:text-[#4da6ff] hover:bg-[#323232]"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Right: Sequence Total Duration */}
              <span className="font-mono tabular-nums text-[11px] text-[#9d9d9d] shrink-0">
                {formatSequenceTimecodeDisplay(
                  clips.length === 0 && brollClips.length === 0 && audioClips.length === 0
                    ? 0
                    : totalDurationSec,
                  exportOptions.fps,
                  timecodeDisplay
                )}
              </span>
            </div>
          </section>

          {/* QUADRANT 4 (BOTTOM-RIGHT): VERTICAL NLE TOOL STRIP + MULTI-TRACK TIMELINE */}
          <div
            data-testid="video-timeline-pane"
            className={`lg:col-start-1 lg:row-start-3 lg:justify-self-start lg:h-full ${
              showMediaBin
                ? 'lg:ml-[calc(var(--ve-bottom-left-px)+7px)] lg:w-[calc(100%-var(--ve-bottom-left-px)-7px)]'
                : 'lg:w-full'
            } min-h-0 min-w-0 flex border border-[#2f2f2f] bg-[#1d1d1d] overflow-hidden`}
          >
            {/* Broadcast 8-Tool Vertical Editing Rail */}
            <VideoEditorVerticalToolbar
              toolMode={toolMode}
              activeNleTool={activeNleTool}
              onSelectNleTool={handleSelectNleTool}
              multiSelectMode={multiSelectMode}
              snapEnabled={snapEnabled}
              canDeleteSelection={
                clips.length > 0 ||
                selectedOverlayIds.length > 0 ||
                selectedAudioIds.length > 0
              }
              onSelectPointerTool={() => handleSelectNleTool('select')}
              onToggleMultiSelectMode={() => {
                setToolMode('select');
                setActiveNleTool('select');
                setMultiSelectMode((m) => !m);
              }}
              onSelectRazorTool={() => handleSelectNleTool('razor')}
              onToggleSnap={() => setSnapEnabled((s) => !s)}
              onAddMarker={() => {
                pushTimelineHistory('Add Marker');
                const mk: TimelineMarker = {
                  id: `mk-${Date.now()}`,
                  timeSec: Number(playheadSec.toFixed(2)),
                  label: `Marker ${markers.length + 1}`,
                  color: '#f59e0b',
                };
                setMarkers((prev) => [...prev, mk].sort((a, b) => a.timeSec - b.timeSec));
                showNotice(`Added "${mk.label}" at ${mk.timeSec.toFixed(2)}s`);
              }}
              onAddDemoClip={handleAddDemoClip}
              onDeleteSelection={handleDeleteCurrentSelection}
            />

            {/* Pro Multi-Track NLE Timeline (V1/V2/V3+, P1+, T1, A1/A2/A3+) */}
            <VideoTimelinePro
              clips={clips}
              timelineSlots={timelineSlots}
              totalDurationSec={totalDurationSec}
              playheadSec={playheadSec}
              selectedClipId={selectedClip?.id ?? selectedClipId}
              selectedClipIds={selectedClipIds}
              selectedOverlayIds={selectedOverlayIds}
              selectedAudioIds={selectedAudioIds}
              selectedTitleIds={selectedTitleIds}
              multiSelectMode={multiSelectMode}
              brollClips={brollClips}
              audioClips={audioClips}
              titleClips={titleClips}
              markers={markers}
              inOut={inOut}
              zoomPct={timelineZoomPct}
              snapEnabled={snapEnabled}
              magneticRippleEnabled={magneticRippleEnabled}
              toolMode={toolMode}
              tracks={tracks}
              titleOverlay={titleOverlay}
              canUndo={historyPast.length > 0}
              canRedo={historyFuture.length > 0}
              replaceWithStudioAudio={exportOptions.replaceWithStudioAudio}
              studioTrackTitle={studioTrackTitle}
              hasStudioAudio={Boolean(studioAudioBlob)}
              clipWaveforms={clipWaveforms}
              onToggleMagneticRipple={() => {
                setMagneticRippleEnabled((prev) => {
                  showNotice(
                    !prev
                      ? 'Magnetic Auto-Attach: ON — cuts & deletes snap clips flush to previous clip'
                      : 'Magnetic Auto-Attach: OFF'
                  );
                  return !prev;
                });
              }}
              onRippleTrimAtPlayhead={(side, atTimeSec, target) => {
                const cutSec = typeof atTimeSec === 'number' && Number.isFinite(atTimeSec) ? atTimeSec : playheadSec;
                pushTimelineHistory();
                const targetAudio =
                  target?.kind === 'audio'
                    ? audioClips.find((ac) => ac.id === target.id) ?? null
                    : !target
                      ? selectedAudioClip
                      : null;
                if (targetAudio) {
                  const aRes = rippleTrimAudioClipToPlayhead(
                    audioClips,
                    targetAudio.id,
                    cutSec,
                    side
                  );
                  if (!aRes.trimmedClipId) {
                    showNotice(
                      side === 'left'
                        ? 'Move playhead at least 0.25s inside the audio clip to Cut Left (Q)'
                        : 'Move playhead at least 0.25s before the audio clip end to Cut Right (W)'
                    );
                    return;
                  }
                  setAudioClips(aRes.audioClips);
                  showNotice(
                    side === 'left'
                      ? `Cut ${aRes.removedSec.toFixed(2)}s off start of "${targetAudio.name}"`
                      : `Cut ${aRes.removedSec.toFixed(2)}s off end of "${targetAudio.name}"`
                  );
                  return;
                }
                const targetOverlay =
                  target?.kind === 'overlay'
                    ? brollClips.find((ov) => ov.id === target.id) ?? null
                    : !target
                      ? selectedOverlayClip
                      : null;
                if (targetOverlay) {
                  const oRes = rippleTrimOverlayClipToPlayhead(
                    brollClips,
                    targetOverlay.id,
                    cutSec,
                    side
                  );
                  if (!oRes.trimmedClipId) {
                    showNotice(
                      side === 'left'
                        ? 'Move playhead at least 0.25s inside the overlay clip to Cut Left (Q)'
                        : 'Move playhead at least 0.25s before the overlay clip end to Cut Right (W)'
                    );
                    return;
                  }
                  setBrollClips(oRes.overlays);
                  showNotice(
                    side === 'left'
                      ? `Cut ${oRes.removedSec.toFixed(2)}s off start of "${targetOverlay.name}"`
                      : `Cut ${oRes.removedSec.toFixed(2)}s off end of "${targetOverlay.name}"`
                  );
                  return;
                }
                const targetTitle =
                  target?.kind === 'title'
                    ? titleClips.find((tc) => tc.id === target.id) ?? null
                    : !target
                      ? selectedTitleClip
                      : null;
                if (targetTitle) {
                  const tRes = rippleTrimTitleClipToPlayhead(
                    titleClips,
                    targetTitle.id,
                    cutSec,
                    side
                  );
                  if (!tRes.trimmedClipId) {
                    showNotice(
                      side === 'left'
                        ? 'Move playhead at least 0.25s inside the title clip to Cut Left (Q)'
                        : 'Move playhead at least 0.25s before the title clip end to Cut Right (W)'
                    );
                    return;
                  }
                  setTitleClips(tRes.titleClips);
                  showNotice(
                    side === 'left'
                      ? `Cut ${tRes.removedSec.toFixed(2)}s off start of title "${targetTitle.headline}"`
                      : `Cut ${tRes.removedSec.toFixed(2)}s off end of title "${targetTitle.headline}"`
                  );
                  return;
                }
                const res = rippleTrimClipToPlayhead(clips, cutSec, side);
                if (!res.trimmedClipId) {
                  showNotice(
                    side === 'left'
                      ? 'Move playhead at least 0.25s inside a clip to Cut Left (Q)'
                      : 'Move playhead at least 0.25s before a clip end to Cut Right (W)'
                  );
                  return;
                }
                setClips(res.clips);
                setPlayheadSec(res.newPlayheadSec);
                showNotice(
                  side === 'left'
                    ? `Cut Left (${res.removedSec.toFixed(2)}s) — magnetically attached to previous clip`
                    : `Cut Right (${res.removedSec.toFixed(2)}s) — next clips magnetically attached`
                );
              }}
              onExtractInOutRange={() => {
                if (inOut.inSec === null || inOut.outSec === null) return;
                pushTimelineHistory();
                const res = magneticExtractRange(
                  clips,
                  inOut.inSec,
                  inOut.outSec,
                  () => `clip-ext-${clipCounterRef.current++}`
                );
                if (res.extractedSec <= 0) return;
                setClips(res.clips);
                setPlayheadSec(Math.min(inOut.inSec, inOut.outSec));
                setInOut({ inSec: null, outSec: null });
                showNotice(
                  `Extracted ${res.extractedSec.toFixed(2)}s range — magnetically joined surrounding clips`
                );
              }}
              onFreezeFrameAtPlayhead={() => {
                pushTimelineHistory();
                const res = createFreezeFrameAtPlayhead(
                  clips,
                  playheadSec,
                  `clip-hold-${clipCounterRef.current++}`,
                  `clip-tail-${clipCounterRef.current++}`,
                  2.0
                );
                if (!res.createdClipId) {
                  showNotice('Add a clip to insert a Hold / Freeze Frame');
                  return;
                }
                setClips(res.clips);
                setSelectedClipId(res.createdClipId);
                setSelectedClipIds([res.createdClipId]);
                showNotice('Inserted 2.0s Hold / Freeze Frame at playhead');
              }}
              onMagneticCloseGaps={() => {
                pushTimelineHistory();
                setBrollClips((prev) => magneticCloseTrackGaps(prev));
                setAudioClips((prev) => magneticCloseTrackGaps(prev));
                showNotice('Magnetically closed all gaps across overlay and audio tracks');
              }}
              onUpdateClipAudioCrossfade={(clipId, curve: AudioCrossfadeType, durationSec: number) => {
                pushTimelineHistory();
                setClips((prev) => applyAudioCrossfadeToClip(prev, clipId, curve, durationSec));
                showNotice(
                  curve === 'none'
                    ? 'Cleared audio crossfade on cut'
                    : `Audio Crossfade: ${curve} (${durationSec.toFixed(2)}s)`
                );
              }}
              onApplyAudioCrossfadeAll={(curve: AudioCrossfadeType, durationSec: number) => {
                pushTimelineHistory();
                setClips((prev) => applyAudioCrossfadeToAllCuts(prev, curve, durationSec));
                showNotice(
                  curve === 'none'
                    ? 'Cleared audio crossfade on all cuts'
                    : `Applied ${curve} audio crossfade (${durationSec.toFixed(2)}s) to all ${Math.max(0, clips.length - 1)} cuts`
                );
              }}
              onUpdateClipColorTag={(clipId, colorTag) => {
                setClips((prev) => updateClipColorTag(prev, clipId, colorTag));
              }}
              onUpdateClipFade={(clipId, edge, sec) => {
                setClips((prev) =>
                  prev.map((c) =>
                    c.id === clipId
                      ? edge === 'in'
                        ? { ...c, fadeInSec: sec }
                        : { ...c, fadeOutSec: sec }
                      : c
                  )
                );
              }}
              onUpdateClipGain={(clipId, volumePct) => {
                setClips((prev) =>
                  prev.map((c) => (c.id === clipId ? { ...c, volumePct, muted: false } : c))
                );
              }}
              onToggleClipMute={(clipId) => {
                setClips((prev) =>
                  prev.map((c) => (c.id === clipId ? { ...c, muted: !c.muted } : c))
                );
              }}
              onSeek={(sec) => setPlayheadSec(sec)}
              onToggleMultiSelectMode={() => {
                const next = !multiSelectMode;
                setMultiSelectMode(next);
                showNotice(
                  next
                    ? 'Multi-Select Mode ON — click clips or drag to marquee select, then press Delete'
                    : 'Multi-Select Mode OFF'
                );
              }}
              onSelectClip={(clipId, additive) => {
                setSelectedClipId(clipId);
                if (activeNleTool === 'track-forward') {
                  const forwardIds = selectTrackForwardFromClip(clips, clipId);
                  setSelectedClipIds(forwardIds);
                  setSelectedOverlayIds([]);
                  setSelectedAudioIds([]);
                  setSelectedTitleIds([]);
                  setSelectedGaussianBlurId(null);
                  showNotice(`Track Select Forward: ${forwardIds.length} clip${forwardIds.length === 1 ? '' : 's'} selected`);
                } else if (additive) {
                  setSelectedClipIds((prev) => toggleMultiSelectionId(prev, clipId));
                } else {
                  setSelectedClipIds([clipId]);
                  setSelectedOverlayIds([]);
                  setSelectedAudioIds([]);
                  setSelectedTitleIds([]);
                  setSelectedGaussianBlurId(null);
                }
              }}
              onToggleOverlaySelection={(overlayId, additive) => {
                if (additive) {
                  setSelectedOverlayIds((prev) => toggleMultiSelectionId(prev, overlayId));
                } else {
                  setSelectedClipIds([]);
                  setSelectedAudioIds([]);
                  setSelectedTitleIds([]);
                  setSelectedGaussianBlurId(null);
                  setSelectedOverlayIds([overlayId]);
                }
              }}
              onToggleAudioSelection={(audioId, additive) => {
                if (additive) {
                  setSelectedAudioIds((prev) => toggleMultiSelectionId(prev, audioId));
                } else {
                  setSelectedClipIds([]);
                  setSelectedOverlayIds([]);
                  setSelectedTitleIds([]);
                  setSelectedGaussianBlurId(null);
                  setSelectedAudioIds([audioId]);
                }
              }}
              onApplyMarqueeSelection={(sel: MultiTrackSelectionIds) => {
                setSelectedClipIds(sel.v1Ids);
                setSelectedOverlayIds(sel.overlayIds);
                setSelectedAudioIds(sel.audioIds);
                if (sel.v1Ids.length > 0) {
                  setSelectedClipId(sel.v1Ids[0]);
                }
              }}
              onSelectAllClips={() => {
                setSelectedClipIds(clips.map((c) => c.id));
                setSelectedOverlayIds(brollClips.map((b) => b.id));
                setSelectedAudioIds(audioClips.map((a) => a.id));
                if (clips.length > 0) setSelectedClipId(clips[0].id);
              }}
              onSplitAtTime={(sec, forceV1 = false) => {
                pushTimelineHistory();
                if (!forceV1 && selectedAudioClip) {
                  const aSplit = splitAudioClipAtTime(
                    audioClips,
                    sec,
                    `aud-split-${clipCounterRef.current++}`,
                    selectedAudioClip.id
                  );
                  if (aSplit.createdClipId) {
                    setAudioClips(aSplit.audioClips);
                    setSelectedAudioIds([aSplit.createdClipId]);
                    showNotice(
                      `Split audio "${selectedAudioClip.name}" cleanly at ${sec.toFixed(2)}s`
                    );
                    return;
                  }
                  showNotice('Move playhead at least 0.25s inside the selected audio clip to split.');
                  return;
                }
                if (!forceV1 && selectedOverlayClip) {
                  const oSplit = splitOverlayClipAtTime(
                    brollClips,
                    sec,
                    `ov-split-${clipCounterRef.current++}`,
                    selectedOverlayClip.id
                  );
                  if (oSplit.createdClipId) {
                    setBrollClips(oSplit.overlays);
                    setSelectedOverlayIds([oSplit.createdClipId]);
                    showNotice(
                      `Split overlay "${selectedOverlayClip.name}" cleanly at ${sec.toFixed(2)}s`
                    );
                    return;
                  }
                  showNotice('Move playhead at least 0.25s inside the selected overlay clip to split.');
                  return;
                }
                if (!forceV1 && selectedTitleClip) {
                  const tSplit = splitTitleClipAtTime(
                    titleClips,
                    sec,
                    `title-split-${clipCounterRef.current++}`,
                    selectedTitleClip.id
                  );
                  if (tSplit.createdClipId) {
                    setTitleClips(tSplit.titleClips);
                    setSelectedTitleIds([tSplit.createdClipId]);
                    showNotice(
                      `Split title "${selectedTitleClip.headline}" cleanly at ${sec.toFixed(2)}s`
                    );
                    return;
                  }
                  showNotice('Move playhead at least 0.25s inside the selected title clip to split.');
                  return;
                }
                if (!forceV1 && selectedGaussianBlur) {
                  const gSplit = splitGaussianBlurClipAtTime(
                    gaussianBlurs,
                    sec,
                    `gauss-split-${clipCounterRef.current++}`,
                    selectedGaussianBlur.id,
                    Math.max(1, totalDurationSec)
                  );
                  if (gSplit.createdBlurId) {
                    setGaussianBlurs(gSplit.blurs);
                    setSelectedGaussianBlurId(gSplit.createdBlurId);
                    showNotice(
                      `Split "${selectedGaussianBlur.name}" cleanly at ${sec.toFixed(2)}s`
                    );
                    return;
                  }
                  showNotice('Move playhead at least 0.25s inside the Gaussian Blur bar to split.');
                  return;
                }
                if (forceV1) {
                  setSelectedAudioIds([]);
                  setSelectedOverlayIds([]);
                  setSelectedTitleIds([]);
                  setSelectedGaussianBlurId(null);
                }
                const res = splitVideoClipAtTimelineTime(
                  clips,
                  sec,
                  `clip-split-${clipCounterRef.current++}`,
                  {
                    transitionInId: magneticRippleEnabled ? 'tr-cut' : 'tr-dissolve',
                    transitionDurationSec: magneticRippleEnabled ? 0 : 0.5,
                    audioCrossfadeId: 'constant-power',
                    audioCrossfadeDurationSec: 0.35,
                  }
                );
                if (!res.createdClipId) {
                  // Fallback: if no V1 clip is under playhead, try splitting an audio or overlay clip at sec
                  const fallbackAud = splitAudioClipAtTime(
                    audioClips,
                    sec,
                    `aud-split-${clipCounterRef.current++}`
                  );
                  if (fallbackAud.createdClipId) {
                    setAudioClips(fallbackAud.audioClips);
                    setSelectedAudioIds([fallbackAud.createdClipId]);
                    showNotice(`Split audio clip cleanly at ${sec.toFixed(2)}s`);
                    return;
                  }
                  showNotice('Click further inside a clip (at least 0.25s from edges) to split.');
                  return;
                }
                setClips(res.clips);
                setSelectedClipId(res.createdClipId);
                setSelectedClipIds([res.createdClipId]);
                showNotice(
                  `Split cleanly at ${sec.toFixed(2)}s · magnetically attached with 0.35s Constant Power audio crossfade`
                );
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
                if (selectedAudioClip) {
                  const dup = duplicateAudioClip(
                    audioClips,
                    selectedAudioClip.id,
                    `aud-dup-${clipCounterRef.current++}`
                  );
                  if (dup.createdClipId) {
                    setAudioClips(dup.audioClips);
                    setSelectedAudioIds([dup.createdClipId]);
                    showNotice(`Duplicated audio "${selectedAudioClip.name}"`);
                  }
                  return;
                }
                if (selectedOverlayClip) {
                  const dup = duplicateOverlayClip(
                    brollClips,
                    selectedOverlayClip.id,
                    `ov-dup-${clipCounterRef.current++}`
                  );
                  if (dup.createdClipId) {
                    setBrollClips(dup.overlays);
                    setSelectedOverlayIds([dup.createdClipId]);
                    showNotice(`Duplicated overlay "${selectedOverlayClip.name}"`);
                  }
                  return;
                }
                if (selectedTitleClip) {
                  const dup = duplicateTitleClip(
                    titleClips,
                    selectedTitleClip.id,
                    `title-dup-${clipCounterRef.current++}`
                  );
                  if (dup.createdClipId) {
                    setTitleClips(dup.titleClips);
                    setSelectedTitleIds([dup.createdClipId]);
                    showNotice(`Duplicated title "${selectedTitleClip.headline}"`);
                  }
                  return;
                }
                if (selectedGaussianBlur) {
                  const dup = duplicateGaussianBlurClip(
                    gaussianBlurs,
                    selectedGaussianBlur.id,
                    `gauss-dup-${clipCounterRef.current++}`
                  );
                  if (dup.createdBlurId) {
                    setGaussianBlurs(dup.blurs);
                    setSelectedGaussianBlurId(dup.createdBlurId);
                    showNotice(`Duplicated "${selectedGaussianBlur.name}"`);
                  }
                  return;
                }
                runNleAction('nle-duplicate-clip');
              }}
              onDeleteSelectedClip={handleDeleteCurrentSelection}
              onDeleteClipById={(clipId) => {
                handleDeleteMultiTrackSelection([clipId], [], []);
              }}
              onBatchDeleteSelected={handleDeleteCurrentSelection}
              onClearTimeline={handleClearTimeline}
              onMoveSelectedClip={(dir) => {
                pushTimelineHistory();
                runNleAction(dir === 'left' ? 'nle-move-left' : 'nle-move-right');
              }}
              onSetToolMode={(mode) => {
                setToolMode(mode);
                showNotice(
                  mode === 'razor'
                    ? 'Razor tool active — click any Video, Overlay, Picture, or Audio clip on any layer to cut'
                    : 'Select tool active — click any layer clip to edit, drag to move, or pull edges to trim'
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
              onTrackVolumeChange={(trackId, volumePct) => {
                setTracks((prev) =>
                  prev.map((tr) => (tr.id === trackId ? { ...tr, volumePct } : tr))
                );
              }}
              onAddTrack={handleAddTimelineTrack}
              onRemoveTrack={handleRemoveTimelineTrack}
              onSelectTransitionCut={(clipId, edge = 'cut') => {
                setSelectedClipId(clipId);
                setSelectedClipIds([clipId]);
                setActiveTransitionTarget({ clipId, edge });
                setActiveTab('effects');
                setEffectsSubMenu('transitions');
                const slot = timelineSlots.find((s) => s.clip.id === clipId);
                if (slot) {
                  if (edge === 'outro') {
                    const dur = Math.max(0.4, slot.clip.transitionOutDurationSec || 0.85);
                    setPlayheadSec(
                      Math.max(slot.timelineStartSec, Number((slot.timelineEndSec - dur * 0.5).toFixed(2)))
                    );
                  } else if (edge === 'intro') {
                    setPlayheadSec(0.15);
                  } else {
                    setPlayheadSec(slot.timelineStartSec);
                  }
                }
              }}
              onDropTransitionOnCut={(clipId, transitionId, edge = 'cut') => {
                const spec = findStudioTransition(transitionId);
                handleApplyTransitionToTarget(
                  { clipId, edge },
                  transitionId,
                  spec?.defaultDurationSec ?? 0.9
                );
                setActiveTab('effects');
                setEffectsSubMenu('transitions');
                const slot = timelineSlots.find((s) => s.clip.id === clipId);
                if (slot) {
                  if (edge === 'outro') {
                    const dur = spec?.defaultDurationSec ?? 0.85;
                    setPlayheadSec(
                      Math.max(slot.timelineStartSec, Number((slot.timelineEndSec - dur * 0.5).toFixed(2)))
                    );
                  } else if (edge === 'intro') {
                    setPlayheadSec(0.15);
                  } else {
                    setPlayheadSec(slot.timelineStartSec);
                  }
                }
              }}
              onAddQuickBroll={(targetTrackId) => {
                pushTimelineHistory();
                const tid = targetTrackId ?? 'v2';
                const ov: BrollOverlayClip = {
                  id: `broll-${Date.now()}`,
                  trackId: tid,
                  mediaKind: 'video',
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
                showNotice(`Added Picture-in-Picture B-Roll on Track ${tid.toUpperCase()}`);
              }}
              onAddPictureToTrack={(targetTrackId) => {
                const firstUploadedPic = pictureAssets[0];
                if (firstUploadedPic) {
                  handleAddPictureToTrack(firstUploadedPic, targetTrackId);
                } else {
                  handleAddPictureToTrack(
                    {
                      id: `demo-pic-${Date.now()}`,
                      mediaKind: 'picture',
                      name: 'Album Cover Plate.png',
                      sourceKind: 'demo',
                      fileIndex: 0,
                      durationSec: 5,
                      width: 1920,
                      height: 1080,
                      codecLabel: 'PNG',
                      demoPictureStyle: 'sunset-card',
                    },
                    targetTrackId
                  );
                }
              }}
              onMoveOverlayClip={(overlayId, nextStartSec, targetTrackId) => {
                setBrollClips((prev) =>
                  moveOverlayClip(prev, overlayId, nextStartSec, targetTrackId)
                );
              }}
              onTrimOverlayClip={(overlayId, edge, deltaSec) => {
                setBrollClips((prev) => trimOverlayClip(prev, overlayId, edge, deltaSec));
              }}
              onCycleBrollLayout={(brollId) => {
                const cycle: BrollOverlayLayout[] = [
                  'pip-br',
                  'pip-tr',
                  'pip-bl',
                  'pip-tl',
                  'split-right',
                  'split-left',
                  'full-fit',
                  'full-blend',
                ];
                setBrollClips((prev) =>
                  prev.map((ov) => {
                    if (ov.id !== brollId) return ov;
                    const nextLayout = cycle[(cycle.indexOf(ov.layout) + 1) % cycle.length];
                    return {
                      ...ov,
                      layout: nextLayout,
                      opacityPct: nextLayout === 'full-blend' ? 55 : 98,
                    };
                  })
                );
                showNotice('Cycled overlay layout (PiP / Split-Screen / Full Fit / Blend)');
              }}
              onRemoveBroll={(brollId) => {
                pushTimelineHistory();
                setBrollClips((prev) =>
                  removePositionedWithMagneticRipple(prev, brollId, magneticRippleEnabled)
                );
                showNotice(
                  magneticRippleEnabled
                    ? 'Removed overlay clip — following clips magnetically attached'
                    : 'Removed overlay clip'
                );
              }}
              onAddAudioToTrack={(targetTrackId) => {
                const firstAudio = audioAssets[0];
                if (firstAudio) {
                  handleAddAudioToTrack(firstAudio, targetTrackId);
                } else {
                  handleAddAudioToTrack(
                    {
                      id: `demo-aud-${Date.now()}`,
                      mediaKind: 'audio',
                      name: 'Ambient Synth Bed.wav',
                      sourceKind: 'demo',
                      fileIndex: 0,
                      durationSec: 8,
                      width: 0,
                      height: 0,
                      codecLabel: 'WAV',
                    },
                    targetTrackId
                  );
                }
              }}
              onMoveAudioClip={(audioId, nextStartSec, targetTrackId) => {
                setAudioClips((prev) =>
                  moveAudioClip(prev, audioId, nextStartSec, targetTrackId)
                );
              }}
              onTrimAudioClip={(audioId, edge, deltaSec) => {
                setAudioClips((prev) => trimAudioClip(prev, audioId, edge, deltaSec));
              }}
              onRemoveAudioClip={(audioId) => {
                pushTimelineHistory();
                setAudioClips((prev) =>
                  removePositionedWithMagneticRipple(prev, audioId, magneticRippleEnabled)
                );
                setSelectedAudioIds((prev) => prev.filter((id) => id !== audioId));
                showNotice(
                  magneticRippleEnabled
                    ? 'Removed audio clip — following clips magnetically attached'
                    : 'Removed audio track clip'
                );
              }}
              onSplitAudioClipAtTime={(audioId, cutTime) => {
                pushTimelineHistory();
                const res = splitAudioClipAtTime(
                  audioClips,
                  cutTime,
                  `aud-split-${clipCounterRef.current++}`,
                  audioId
                );
                if (!res.createdClipId) {
                  showNotice('Click at least 0.25s inside the audio clip to cut.');
                  return;
                }
                setAudioClips(res.audioClips);
                setSelectedClipIds([]);
                setSelectedOverlayIds([]);
                setSelectedAudioIds([res.createdClipId]);
                showNotice(`Cut audio clip cleanly at ${cutTime.toFixed(2)}s — delete or trim either piece freely`);
              }}
              onSplitOverlayClipAtTime={(overlayId, cutTime) => {
                pushTimelineHistory();
                const res = splitOverlayClipAtTime(
                  brollClips,
                  cutTime,
                  `ov-split-${clipCounterRef.current++}`,
                  overlayId
                );
                if (!res.createdClipId) {
                  showNotice('Click at least 0.25s inside the overlay clip to cut.');
                  return;
                }
                setBrollClips(res.overlays);
                setSelectedClipIds([]);
                setSelectedAudioIds([]);
                setSelectedOverlayIds([res.createdClipId]);
                showNotice(`Cut overlay clip cleanly at ${cutTime.toFixed(2)}s`);
              }}
              onUpdateAudioClipGain={(audioId, volumePct) => {
                setAudioClips((prev) =>
                  prev.map((ac) => (ac.id === audioId ? { ...ac, volumePct, muted: false } : ac))
                );
              }}
              onToggleAudioClipMute={(audioId) => {
                setAudioClips((prev) =>
                  prev.map((ac) => (ac.id === audioId ? { ...ac, muted: !ac.muted } : ac))
                );
              }}
              onUpdateAudioClipFade={(audioId, edge, sec) => {
                setAudioClips((prev) => updateAudioClipFade(prev, audioId, edge, sec));
              }}
              onAddTitleClip={(atSec) => {
                pushTimelineHistory();
                const startSec = Number(Math.max(0, atSec ?? playheadSec).toFixed(2));
                const id = `title-${clipCounterRef.current++}`;
                const defaultTitlePos: TitleClipPosition =
                  titleOverlay.position === 'top'
                    ? 'top-center'
                    : titleOverlay.position === 'center'
                      ? 'center'
                      : titleOverlay.position === 'bottom-right'
                        ? 'lower-center'
                        : 'lower-left';
                const nextTitle: TitleTrackClip = {
                  id,
                  trackId: 't1',
                  headline: titleOverlay.headline || `Title ${titleClips.length + 1}`,
                  subtitle: titleOverlay.subtitle || 'Lower-Third Subtitle',
                  position: defaultTitlePos,
                  accentColor: titleOverlay.accentColor || '#38bdf8',
                  fontSize: 42,
                  startSec,
                  durationSec: Math.min(4, Math.max(2, totalDurationSec - startSec || 3)),
                };
                setTitleClips((prev) => [...prev, nextTitle]);
                setSelectedClipIds([]);
                setSelectedOverlayIds([]);
                setSelectedAudioIds([]);
                setSelectedTitleIds([id]);
                setActiveTab('edit');
                setEditSubMenu('clip');
                showNotice(`Added Title clip on Track T1 at ${startSec.toFixed(1)}s — drag, trim, or split freely`);
              }}
              onMoveTitleClip={(titleId, nextStartSec) => {
                setTitleClips((prev) => moveTitleClip(prev, titleId, nextStartSec));
              }}
              onTrimTitleClip={(titleId, edge, deltaSec) => {
                setTitleClips((prev) => trimTitleClip(prev, titleId, edge, deltaSec));
              }}
              onSplitTitleClipAtTime={(titleId, cutTime) => {
                pushTimelineHistory();
                const res = splitTitleClipAtTime(
                  titleClips,
                  cutTime,
                  `title-split-${clipCounterRef.current++}`,
                  titleId
                );
                if (!res.createdClipId) {
                  showNotice('Click at least 0.25s inside the title clip to split.');
                  return;
                }
                setTitleClips(res.titleClips);
                setSelectedClipIds([]);
                setSelectedOverlayIds([]);
                setSelectedAudioIds([]);
                setSelectedTitleIds([res.createdClipId]);
                showNotice(`Split title clip cleanly at ${cutTime.toFixed(2)}s`);
              }}
              onRemoveTitleClip={(titleId) => {
                pushTimelineHistory();
                setTitleClips((prev) => prev.filter((tc) => tc.id !== titleId));
                setSelectedTitleIds((prev) => prev.filter((id) => id !== titleId));
                showNotice('Removed title clip from Track T1');
              }}
              onToggleTitleSelection={(titleId, additive) => {
                setSelectedGaussianBlurId(null);
                if (additive) {
                  setSelectedTitleIds((prev) => toggleMultiSelectionId(prev, titleId));
                } else {
                  setSelectedClipIds([]);
                  setSelectedOverlayIds([]);
                  setSelectedAudioIds([]);
                  setSelectedTitleIds([titleId]);
                  setActiveTab('edit');
                  setEditSubMenu('clip');
                }
              }}
              gaussianBlurs={gaussianBlurs}
              selectedGaussianBlurId={selectedGaussianBlurId}
              onAddGaussianBlur={(scope = 'portion', atSec) => {
                pushTimelineHistory();
                const id = `gauss-${clipCounterRef.current++}`;
                const nextBlur = createGaussianBlurClip(id, {
                  timeScope: scope,
                  startSec: scope === 'full' ? 0 : Math.max(0, atSec ?? playheadSec),
                  durationSec: scope === 'full' ? Math.max(2, totalDurationSec) : Math.min(3, Math.max(1.5, totalDurationSec * 0.4)),
                  totalDurationSec: Math.max(2, totalDurationSec),
                  blurriness: 32,
                  targetLayer: brollClips.length > 0 ? 'v1' : 'all',
                  maskShape: 'full-frame',
                });
                setGaussianBlurs((prev) => [...prev, nextBlur]);
                setSelectedClipIds([]);
                setSelectedOverlayIds([]);
                setSelectedAudioIds([]);
                setSelectedTitleIds([]);
                setSelectedGaussianBlurId(id);
                setActiveTab('edit');
                setEditSubMenu('clip');
                showNotice(
                  scope === 'full'
                    ? 'Added Full-Length Gaussian Blur (Premiere FX) — adjust Blurriness, Layer (V1/V2/All), or Mask Area'
                    : `Added Gaussian Blur portion at ${(atSec ?? playheadSec).toFixed(1)}s — drag/trim edges on timeline or switch to Full Length`
                );
              }}
              onSelectGaussianBlur={(blurId) => {
                setSelectedGaussianBlurId(blurId);
                if (blurId) {
                  setSelectedClipIds([]);
                  setSelectedOverlayIds([]);
                  setSelectedAudioIds([]);
                  setSelectedTitleIds([]);
                  setActiveTab('edit');
                  setEditSubMenu('clip');
                }
              }}
              onMoveGaussianBlur={(blurId, nextStartSec) => {
                setGaussianBlurs((prev) => moveGaussianBlurClip(prev, blurId, nextStartSec));
              }}
              onTrimGaussianBlur={(blurId, edge, deltaSec) => {
                setGaussianBlurs((prev) => {
                  const target = prev.find((g) => g.id === blurId);
                  if (!target) return prev;
                  const effStart = target.timeScope === 'full' ? 0 : target.startSec;
                  const effEnd = effStart + (target.timeScope === 'full' ? Math.max(totalDurationSec, target.durationSec) : target.durationSec);
                  const targetTime = edge === 'in' ? effStart + deltaSec : effEnd + deltaSec;
                  return trimGaussianBlurClip(prev, blurId, edge, targetTime);
                });
              }}
              onSplitGaussianBlurAtTime={(blurId, cutTime) => {
                pushTimelineHistory();
                const res = splitGaussianBlurClipAtTime(
                  gaussianBlurs,
                  cutTime,
                  `gauss-split-${clipCounterRef.current++}`,
                  blurId,
                  Math.max(2, totalDurationSec)
                );
                if (!res.createdBlurId) {
                  showNotice('Click at least 0.25s inside the Gaussian Blur bar to split.');
                  return;
                }
                setGaussianBlurs(res.blurs);
                setSelectedGaussianBlurId(res.createdBlurId);
                showNotice(`Split Gaussian Blur cleanly at ${cutTime.toFixed(2)}s`);
              }}
              onRemoveGaussianBlur={(blurId) => {
                pushTimelineHistory();
                setGaussianBlurs((prev) => prev.filter((g) => g.id !== blurId));
                setSelectedGaussianBlurId((prev) => (prev === blurId ? null : prev));
                showNotice('Removed Gaussian Blur effect');
              }}
              onToggleGaussianBlurScope={(blurId) => {
                pushTimelineHistory();
                const target = gaussianBlurs.find((g) => g.id === blurId);
                if (!target) return;
                const nextScope = target.timeScope === 'full' ? 'portion' : 'full';
                setGaussianBlurs((prev) =>
                  setGaussianBlurScope(prev, blurId, nextScope, Math.max(2, totalDurationSec), playheadSec)
                );
                showNotice(
                  nextScope === 'full'
                    ? 'Gaussian Blur set to Full Video Length'
                    : 'Gaussian Blur switched to Editable Timeline Portion'
                );
              }}
              onDuplicateClipByTarget={(kind, targetId) => {
                pushTimelineHistory();
                if (kind === 'audio') {
                  const dup = duplicateAudioClip(audioClips, targetId, `aud-dup-${clipCounterRef.current++}`);
                  if (dup.createdClipId) {
                    setAudioClips(dup.audioClips);
                    setSelectedAudioIds([dup.createdClipId]);
                    showNotice('Duplicated audio clip');
                  }
                } else if (kind === 'overlay') {
                  const dup = duplicateOverlayClip(brollClips, targetId, `ov-dup-${clipCounterRef.current++}`);
                  if (dup.createdClipId) {
                    setBrollClips(dup.overlays);
                    setSelectedOverlayIds([dup.createdClipId]);
                    showNotice('Duplicated overlay clip');
                  }
                } else if (kind === 'title') {
                  const dup = duplicateTitleClip(titleClips, targetId, `title-dup-${clipCounterRef.current++}`);
                  if (dup.createdClipId) {
                    setTitleClips(dup.titleClips);
                    setSelectedTitleIds([dup.createdClipId]);
                    showNotice('Duplicated title clip');
                  }
                } else {
                  const nextId = `clip-dup-${clipCounterRef.current++}`;
                  setClips((prev) => duplicateVideoClip(prev, targetId, nextId));
                  setSelectedClipId(nextId);
                  setSelectedClipIds([nextId]);
                  showNotice('Duplicated video clip');
                }
              }}
              onDropMediaBinOnTrack={handleDropMediaBinOnTrack}
              onDropFilesOnTrack={(_trackId, files) => {
                void handleSmartDropFiles(files);
              }}
              onReorderTracks={handleReorderTracks}
              onOpenTitlesTab={() => setActiveTab('titles')}
              onToggleStudioAudio={() => runNleAction('nle-sync-studio-audio')}
              onUndo={handleUndoTimeline}
              onRedo={handleRedoTimeline}
              onBatchTransitionSelected={(trId) => {
                pushTimelineHistory();
                const spec = findStudioTransition(trId);
                setClips((prev) =>
                  prev.map((c, idx) =>
                    idx > 0 && selectedClipIds.includes(c.id)
                      ? {
                          ...c,
                          transitionInId: trId,
                          transitionDurationSec: spec?.defaultDurationSec ?? 0.8,
                        }
                      : c
                  )
                );
                showNotice(
                  `Applied ${spec?.name ?? trId} to selected clips`
                );
              }}
              onBatchMuteSelected={() => {
                pushTimelineHistory();
                setClips((prev) =>
                  prev.map((c) => (selectedClipIds.includes(c.id) ? { ...c, muted: !c.muted } : c))
                );
                showNotice(`Toggled mute on ${selectedClipIds.length} selected clips`);
              }}
              onClearMultiSelection={() => {
                setMultiSelectMode(false);
                setSelectedClipIds(selectedClip ? [selectedClip.id] : []);
                setSelectedOverlayIds([]);
                setSelectedAudioIds([]);
              }}
            />
          </div>

          {/* QUADRANT 1 (TOP-LEFT): CONTEXTUAL SECTION PANEL (NO DUPLICATE TAB STRIP) */}
          <aside
            data-testid="video-effects-pane"
            className="lg:col-start-1 lg:row-start-1 lg:justify-self-start lg:w-[var(--ve-top-left-px)] lg:h-full flex flex-col min-h-0 min-w-0 border border-[var(--studio-border)] bg-[var(--studio-panel)] overflow-hidden"
          >
            {/* Docked Broadcast NLE Panel Tab Bar (Inspector | Source | Markers | History) */}
            <div
              data-testid="quadrant1-dock-tabs"
              className="h-8 px-1.5 border-b border-[#2f2f2f] bg-[#232323] flex items-center gap-0.5 shrink-0"
            >
              {(
                [
                  { id: 'inspector', label: 'Inspector', testId: 'dock-tab-inspector' },
                  { id: 'source', label: 'Source', testId: 'dock-tab-source' },
                  {
                    id: 'markers',
                    label: markers.length > 0 ? `Markers (${markers.length})` : 'Markers',
                    testId: 'dock-tab-markers',
                  },
                  {
                    id: 'history',
                    label: historyPast.length > 0 ? `History (${historyPast.length})` : 'History',
                    testId: 'dock-tab-history',
                  },
                ] as const
              ).map((tab) => {
                const active = leftDockTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={tab.testId}
                    aria-pressed={active}
                    onClick={() => setLeftDockTab(tab.id)}
                    className={`h-full px-2 text-[10.5px] font-medium border-t-2 whitespace-nowrap transition-colors ${
                      active
                        ? 'border-t-[#2d8ceb] bg-[#1d1d1d] text-[#e4e4e4] font-semibold'
                        : 'border-t-transparent text-[#8e8e8e] hover:text-[#d8d8d8] hover:bg-[#2a2a2a]/60'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Clean Contextual Section Bar */}
            {leftDockTab === 'inspector' && (
            <div className="px-3 py-2 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] shrink-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                  {activeTab === 'edit'
                    ? 'Edit & Clip Controls'
                    : activeTab === 'effects'
                      ? 'Video Effects Studio'
                      : activeTab === 'color'
                        ? 'Color & Scopes'
                        : activeTab === 'audio'
                          ? 'Audio Mix & EQ'
                          : activeTab === 'titles'
                            ? 'Titles & Graphics'
                            : activeTab === 'captions'
                              ? 'Captions & Subtitles'
                              : activeTab === 'tools'
                                ? 'Video Editing Tools (2,200+)'
                                : 'Export Formats & Queue'}
                </h3>
                <span className="text-[10px] text-[var(--studio-ink-muted)] truncate">
                  {selectedClip ? selectedClip.name : 'Sequence Master'}
                </span>
              </div>

              {/* Clean Separated Effects Sub-Menu Categories */}
              {activeTab === 'effects' && (
                <nav
                  aria-label="Video effects categories"
                  data-testid="video-effects-submenu"
                  className="grid grid-cols-3 gap-1 p-0.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                >
                  {(
                    [
                      { id: 'motion', label: 'Motion', testId: 'video-fx-sub-motion' },
                      { id: 'keying', label: 'Key / Mask', testId: 'video-fx-sub-keying' },
                      { id: 'vfx', label: 'Lens FX', testId: 'video-fx-sub-vfx' },
                      { id: 'stabilize', label: 'Stabilize', testId: 'video-fx-sub-stabilize' },
                      { id: 'transitions', label: 'Transitions', testId: 'video-fx-sub-transitions' },
                      { id: 'profx', label: 'Library', testId: 'video-fx-sub-profx' },
                    ] as const
                  ).map((sub) => {
                    const active = effectsSubMenu === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        data-testid={sub.testId}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setEffectsSubMenu(sub.id)}
                        className={`py-1 px-1.5 rounded-[3px] text-[10.5px] font-medium whitespace-nowrap truncate ${
                          active
                            ? 'bg-[var(--studio-accent)] text-white font-semibold'
                            : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/40'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </nav>
              )}

              {/* Clean Editing Sub-Menu (Clip Controls | Smart Cut | Speed Ramp) */}
              {activeTab === 'edit' && (
                <nav
                  aria-label="Editing workspace sections"
                  data-testid="video-edit-submenu"
                  className="grid grid-cols-3 gap-1 p-0.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                >
                  <button
                    type="button"
                    data-testid="video-edit-sub-clip"
                    onClick={() => setEditSubMenu('clip')}
                    className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      editSubMenu === 'clip'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Clip Controls
                  </button>
                  <button
                    type="button"
                    data-testid="video-edit-sub-smart"
                    onClick={() => setEditSubMenu('smart')}
                    className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      editSubMenu === 'smart'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Smart Cut
                  </button>
                  <button
                    type="button"
                    data-testid="video-edit-sub-speed"
                    onClick={() => setEditSubMenu('speed')}
                    className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      editSubMenu === 'speed'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Speed Ramp
                  </button>
                </nav>
              )}

              {/* Clean Audio Sub-Menu (Track Mixer | Essential | Voice & Clean) */}
              {activeTab === 'audio' && (
                <nav
                  aria-label="Audio workspace sections"
                  data-testid="video-audio-submenu"
                  className="grid grid-cols-3 gap-1 p-0.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                >
                  <button
                    type="button"
                    data-testid="video-audio-sub-mixer"
                    onClick={() => setAudioSubMenu('mixer')}
                    className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      audioSubMenu === 'mixer'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Track Mixer
                  </button>
                  <button
                    type="button"
                    data-testid="video-audio-sub-essential"
                    onClick={() => setAudioSubMenu('essential')}
                    className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      audioSubMenu === 'essential'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Essential
                  </button>
                  <button
                    type="button"
                    data-testid="video-audio-sub-voice"
                    onClick={() => setAudioSubMenu('voice')}
                    className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      audioSubMenu === 'voice'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Voice &amp; Clean
                  </button>
                </nav>
              )}

              {/* Clean Color Sub-Menu (Wheels & Grade | RGB Curves | 40 LUTs) */}
              {activeTab === 'color' && (
                <nav
                  aria-label="Color workspace sections"
                  data-testid="video-color-submenu"
                  className="grid grid-cols-3 gap-1 p-0.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                >
                  <button
                    type="button"
                    data-testid="video-color-sub-grade"
                    onClick={() => setColorSubMenu('grade')}
                    className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      colorSubMenu === 'grade'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Wheels &amp; Grade
                  </button>
                  <button
                    type="button"
                    data-testid="video-color-sub-curves"
                    onClick={() => setColorSubMenu('curves')}
                    className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      colorSubMenu === 'curves'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    RGB Curves
                  </button>
                  <button
                    type="button"
                    data-testid="video-color-sub-luts"
                    onClick={() => setColorSubMenu('luts')}
                    className={`py-1 px-1.5 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      colorSubMenu === 'luts'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    40 LUTs
                  </button>
                </nav>
              )}

              {/* Clean Graphics Sub-Menu (Titles & Graphics | Frame & Guides) */}
              {activeTab === 'titles' && (
                <nav
                  aria-label="Graphics workspace sections"
                  data-testid="video-graphics-submenu"
                  className="grid grid-cols-2 gap-1 p-0.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                >
                  <button
                    type="button"
                    data-testid="video-graphics-sub-titles"
                    onClick={() => setGraphicsSubMenu('titles')}
                    className={`py-1 px-2 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      graphicsSubMenu === 'titles'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Titles &amp; Graphics
                  </button>
                  <button
                    type="button"
                    data-testid="video-graphics-sub-frame"
                    onClick={() => setGraphicsSubMenu('frame')}
                    className={`py-1 px-2 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                      graphicsSubMenu === 'frame'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] font-semibold'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Frame &amp; Guides
                  </button>
                </nav>
              )}
            </div>
            )}

            <div className="flex-1 overflow-y-auto studio-scroll p-2.5 space-y-3 bg-[var(--studio-panel)]">
              {/* DOCKED SOURCE MONITOR (3-POINT INSERT / OVERWRITE EDITING) */}
              {leftDockTab === 'source' && (
                <VideoSourceMonitorPanel
                  assets={mediaBinItems}
                  fps={exportOptions.fps}
                  selectedAssetIndex={sourceAssetIndex}
                  onSelectAssetIndex={setSourceAssetIndex}
                  onThreePointEdit={handleThreePointEditFromSource}
                  onTriggerImport={() => void handleTriggerVideoImport()}
                />
              )}

              {/* DOCKED MARKERS MANAGER & YOUTUBE CHAPTERS */}
              {leftDockTab === 'markers' && (
                <VideoMarkersPanel
                  markers={markers}
                  playheadSec={playheadSec}
                  fps={exportOptions.fps}
                  onAddMarker={(label, color) => {
                    pushTimelineHistory('Add Marker');
                    const mk: TimelineMarker = {
                      id: `mk-${Date.now()}`,
                      timeSec: Number(playheadSec.toFixed(2)),
                      label,
                      color,
                    };
                    setMarkers((prev) => [...prev, mk].sort((a, b) => a.timeSec - b.timeSec));
                    showNotice(`Added marker "${label}" at ${mk.timeSec.toFixed(2)}s`);
                  }}
                  onUpdateMarker={(id, patch) => {
                    setMarkers((prev) =>
                      prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
                    );
                  }}
                  onRemoveMarker={(id) => {
                    pushTimelineHistory('Delete Marker');
                    setMarkers((prev) => prev.filter((m) => m.id !== id));
                  }}
                  onJumpToTime={(sec) => {
                    setIsPlaying(false);
                    setShuttleRate(0);
                    setPlayheadSec(sec);
                  }}
                  onNotify={showNotice}
                />
              )}

              {/* DOCKED VISUAL EDIT HISTORY PANEL */}
              {leftDockTab === 'history' && (
                <VideoHistoryPanel
                  pastEntries={historyEntryViews}
                  futureCount={historyFuture.length}
                  currentClipCount={clips.length}
                  onUndo={handleUndoTimeline}
                  onRedo={handleRedoTimeline}
                  onJumpToPastIndex={handleJumpToHistoryIndex}
                />
              )}

              {leftDockTab === 'inspector' && (
                <>
              {/* SECTION 2: SEPARATED VIDEO EFFECTS STUDIO */}
              {activeTab === 'effects' && effectsSubMenu === 'motion' && (
                <VideoMotionAndKeyPanel
                  mode="motion"
                  motion={motionKeyframes}
                  onChangeMotion={setMotionKeyframes}
                  chromaKey={chromaKey}
                  onChangeChromaKey={setChromaKey}
                  frameMask={frameMask}
                  onChangeFrameMask={setFrameMask}
                  clipProgress01={
                    activePlayheadClip
                      ? Math.max(
                          0,
                          Math.min(
                            1,
                            activePlayheadClip.localOffsetSec /
                              Math.max(0.1, activePlayheadClip.slot.effectiveDurationSec)
                          )
                        )
                      : 0
                  }
                />
              )}

              {activeTab === 'effects' && effectsSubMenu === 'keying' && (
                <VideoMotionAndKeyPanel
                  mode="keying"
                  motion={motionKeyframes}
                  onChangeMotion={setMotionKeyframes}
                  chromaKey={chromaKey}
                  onChangeChromaKey={setChromaKey}
                  frameMask={frameMask}
                  onChangeFrameMask={setFrameMask}
                />
              )}

              {activeTab === 'effects' && effectsSubMenu === 'stabilize' && (
                <VideoStabilizeReframePanel
                  settings={stabilizeLens}
                  transform={transform}
                  onChangeSettings={setStabilizeLens}
                  onApplyAutoReframe={(aspect, zoomPct, fitMode) => {
                    setTransform((prev) => ({
                      ...prev,
                      targetAspect: aspect,
                      zoomPct,
                      fitMode,
                    }));
                    showNotice(`Auto-Reframed sequence to ${aspect}`);
                  }}
                />
              )}

              {activeTab === 'effects' && effectsSubMenu === 'vfx' && (
                <section
                  data-testid="video-fx-lens-panel"
                  className="space-y-2.5 p-2.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <StudioModuleIcon kind="motion" size="sm" />
                      <div className="min-w-0">
                        <h4 className="text-[11px] font-semibold text-[var(--studio-ink)] truncate">
                          Optical &amp; Lens FX ({VIDEO_VFX_PRESETS.length})
                        </h4>
                        <div className="text-[9.5px] text-[var(--studio-ink-muted)] truncate">
                          Stack multiple VFX presets + live optical controls
                        </div>
                      </div>
                    </div>
                    <select
                      aria-label="Filter video VFX category"
                      value={vfxCatFilter}
                      onChange={(e) => setVfxCatFilter(e.target.value)}
                      className="px-1.5 py-0.5 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)] shrink-0"
                    >
                      <option value="all">All ({VIDEO_VFX_PRESETS.length})</option>
                      {Array.from(new Set(VIDEO_VFX_PRESETS.map((v) => v.category))).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat === 'ae-optical' ? 'Optical' : cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* After Effects Live Parameter Controls */}
                  <div
                    data-testid="video-ae-fx-controls"
                    className="p-2 rounded-[3px] bg-[var(--studio-panel)] border border-[var(--studio-border)] space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        Effect Controls
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setGrade((prev) => ({
                            ...prev,
                            vfxMixPct: 100,
                            blurPx: 0,
                            sharpen: 0,
                            vignette: 0,
                            grainAmount: 0,
                          }))
                        }
                        className="text-[10px] text-[var(--studio-accent-strong)] hover:underline"
                      >
                        Reset FX Params
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2.5 gap-y-1.5">
                      <label className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[var(--studio-ink-muted)]">FX Mix Opacity</span>
                          <span className="adobe-param-num">{Math.round(grade.vfxMixPct ?? 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          data-testid="video-ae-mix-slider"
                          value={grade.vfxMixPct ?? 100}
                          onChange={(e) =>
                            setGrade((prev) => ({ ...prev, vfxMixPct: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[var(--studio-ink-muted)]">Gaussian Blur</span>
                          <span className="adobe-param-num">{grade.blurPx.toFixed(1)} px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={12}
                          step={0.2}
                          data-testid="video-ae-blur-slider"
                          value={grade.blurPx}
                          onChange={(e) =>
                            setGrade((prev) => ({ ...prev, blurPx: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </label>
                      <div className="col-span-2 grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--studio-border)]">
                        <button
                          type="button"
                          data-testid="effects-add-gauss-portion-btn"
                          onClick={() => {
                            pushTimelineHistory();
                            const id = `gauss-${clipCounterRef.current++}`;
                            const nextBlur = createGaussianBlurClip(id, {
                              timeScope: 'portion',
                              startSec: Math.max(0, playheadSec),
                              durationSec: Math.min(3, Math.max(1.5, totalDurationSec * 0.4)),
                              totalDurationSec: Math.max(2, totalDurationSec),
                              blurriness: 32,
                              targetLayer: brollClips.length > 0 ? 'v1' : 'all',
                            });
                            setGaussianBlurs((prev) => [...prev, nextBlur]);
                            setSelectedClipIds([]);
                            setSelectedOverlayIds([]);
                            setSelectedAudioIds([]);
                            setSelectedTitleIds([]);
                            setSelectedGaussianBlurId(id);
                            setActiveTab('edit');
                            setEditSubMenu('clip');
                            showNotice('Added Gaussian Blur Portion on FX Track');
                          }}
                          className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-400/55 text-[10px] font-semibold text-indigo-100"
                        >
                          <Droplets className="w-3 h-3 text-indigo-300" />
                          <span>+ Gauss (Portion)</span>
                        </button>
                        <button
                          type="button"
                          data-testid="effects-add-gauss-full-btn"
                          onClick={() => {
                            pushTimelineHistory();
                            const id = `gauss-${clipCounterRef.current++}`;
                            const nextBlur = createGaussianBlurClip(id, {
                              timeScope: 'full',
                              totalDurationSec: Math.max(2, totalDurationSec),
                              blurriness: 32,
                              targetLayer: brollClips.length > 0 ? 'v1' : 'all',
                            });
                            setGaussianBlurs((prev) => [...prev, nextBlur]);
                            setSelectedClipIds([]);
                            setSelectedOverlayIds([]);
                            setSelectedAudioIds([]);
                            setSelectedTitleIds([]);
                            setSelectedGaussianBlurId(id);
                            setActiveTab('edit');
                            setEditSubMenu('clip');
                            showNotice('Added Full-Length Gaussian Blur on FX Track');
                          }}
                          className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-indigo-500/15 hover:bg-indigo-500/30 border border-indigo-400/45 text-[10px] font-semibold text-indigo-200"
                        >
                          <Droplets className="w-3 h-3 text-indigo-300" />
                          <span>+ Gauss (Full Length)</span>
                        </button>
                      </div>
                      <label className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[var(--studio-ink-muted)]">Unsharp Detail</span>
                          <span className="adobe-param-num">{Math.round(grade.sharpen * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          data-testid="video-ae-sharpen-slider"
                          value={grade.sharpen}
                          onChange={(e) =>
                            setGrade((prev) => ({ ...prev, sharpen: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[var(--studio-ink-muted)]">35mm Film Grain</span>
                          <span className="adobe-param-num">{Math.round((grade.grainAmount ?? 0) * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          data-testid="video-ae-grain-slider"
                          value={grade.grainAmount ?? 0}
                          onChange={(e) =>
                            setGrade((prev) => ({ ...prev, grainAmount: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="col-span-2 space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[var(--studio-ink-muted)]">Anamorphic Vignette</span>
                          <span className="adobe-param-num">{Math.round(grade.vignette * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          data-testid="video-ae-vignette-slider"
                          value={grade.vignette}
                          onChange={(e) =>
                            setGrade((prev) => ({ ...prev, vignette: Number(e.target.value) }))
                          }
                          className="w-full"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Active Stacked Effects Strip */}
                  {activeVfxIds.length > 0 && (
                    <div
                      data-testid="video-fx-active-stack"
                      className="flex items-center flex-wrap gap-1 p-1.5 rounded-[4px] bg-[var(--studio-elevated)] border border-[var(--studio-border)]"
                    >
                      <span className="text-[9.5px] font-mono text-[var(--studio-ink-muted)] mr-0.5">
                        Stacked ({activeVfxIds.length}){!selectedClip ? ' · Sequence Default' : ''}:
                      </span>
                      {activeVfxIds.map((id) => {
                        const spec = VIDEO_VFX_PRESETS.find((v) => v.id === id);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              toggleActiveVfxId(id);
                              showNotice(`Removed FX: ${spec?.name ?? id}`);
                            }}
                            title="Click to remove this effect from the stack"
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[var(--studio-accent)]/20 border border-[var(--studio-accent)]/60 text-[9.5px] font-medium text-[var(--studio-ink)] hover:bg-red-500/20 hover:border-red-400/60"
                          >
                            <span>{spec?.name ?? id}</span>
                            <span aria-hidden="true">×</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          clearAllActiveVfx();
                          showNotice('Cleared all stacked Lens FX');
                        }}
                        className="ml-auto px-1.5 py-0.5 rounded-[3px] text-[9.5px] font-mono text-[var(--studio-ink-muted)] hover:text-red-300"
                      >
                        Clear All
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5">
                    {VIDEO_VFX_PRESETS.filter(
                      (v) => vfxCatFilter === 'all' || v.category === vfxCatFilter
                    ).map((vfx) => {
                      const active =
                        vfx.id === 'vfx-none'
                          ? activeVfxIds.length === 0
                          : activeVfxIds.includes(vfx.id);
                      return (
                        <button
                          key={vfx.id}
                          type="button"
                          data-testid={`video-vfx-btn-${vfx.id}`}
                          onClick={() => {
                            const wasActive = activeVfxIds.includes(vfx.id);
                            toggleActiveVfxId(vfx.id);
                            showNotice(
                              vfx.id === 'vfx-none'
                                ? 'Reset VFX stack to Clean'
                                : wasActive
                                  ? `Removed Lens FX: ${vfx.name}`
                                  : `Stacked Lens FX: ${vfx.name}`
                            );
                          }}
                          className={`px-2 py-1.5 rounded-[3px] border text-left ${
                            active
                              ? 'bg-[var(--studio-accent)]/18 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10.5px] font-semibold truncate">{vfx.name}</span>
                            {active && vfx.id !== 'vfx-none' && (
                              <span className="text-[9px] font-mono text-[var(--studio-accent-strong)] shrink-0">
                                ON
                              </span>
                            )}
                          </div>
                          <div className="text-[9.5px] text-[var(--studio-ink-muted)] truncate">
                            {vfx.category}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {activeTab === 'effects' && effectsSubMenu === 'transitions' && (
                <VideoTransitionsPanel
                  timelineSlots={timelineSlots}
                  selectedClipId={selectedClip?.id ?? selectedClipId}
                  activeTarget={activeTransitionTarget}
                  fps={exportOptions.fps}
                  onSelectTransitionTarget={(target) => {
                    setSelectedClipId(target.clipId);
                    setSelectedClipIds([target.clipId]);
                    setActiveTransitionTarget(target);
                    const slot = timelineSlots.find((s) => s.clip.id === target.clipId);
                    if (slot) {
                      if (target.edge === 'outro') {
                        const dur = Math.max(0.4, slot.clip.transitionOutDurationSec || 0.85);
                        setPlayheadSec(
                          Math.max(
                            slot.timelineStartSec,
                            Number((slot.timelineEndSec - dur * 0.5).toFixed(2))
                          )
                        );
                      } else if (target.edge === 'intro') {
                        setPlayheadSec(0.15);
                      } else {
                        setPlayheadSec(slot.timelineStartSec);
                      }
                    }
                  }}
                  onApplyTransitionToTarget={handleApplyTransitionToTarget}
                  onUpdateTargetDuration={handleUpdateTargetDuration}
                  onApplyTransitionToAllCuts={handleApplyTransitionToAllCuts}
                  onUpdateClipAudioCrossfade={(clipId, curve, durationSec) => {
                    pushTimelineHistory();
                    setClips((prev) => applyAudioCrossfadeToClip(prev, clipId, curve, durationSec));
                    showNotice(
                      curve === 'none'
                        ? 'Cleared audio crossfade on cut'
                        : `Audio Crossfade: ${curve} (${durationSec.toFixed(2)}s)`
                    );
                  }}
                  onApplyAudioCrossfadeAll={(curve, durationSec) => {
                    pushTimelineHistory();
                    setClips((prev) => applyAudioCrossfadeToAllCuts(prev, curve, durationSec));
                    showNotice(
                      curve === 'none'
                        ? 'Cleared audio crossfade on all cuts'
                        : `Applied ${curve} audio crossfade (${durationSec.toFixed(2)}s) to all cuts`
                    );
                  }}
                  onPreviewTransitionTarget={handlePreviewTransitionTarget}
                  onLoadMultiClipPack={handleLoadMultiClipStarterPack}
                />
              )}

              {(activeTab === 'tools' || (activeTab === 'effects' && effectsSubMenu === 'profx')) && (
                <VideoToolsCatalogPanel
                  toolsCatalogMode={toolsCatalogMode}
                  onChangeToolsCatalogMode={setToolsCatalogMode}
                  apex1000Search={apex1000Search}
                  onChangeApex1000Search={setApex1000Search}
                  apex1000Category={apex1000Category}
                  onChangeApex1000Category={setApex1000Category}
                  filteredApex1000Features={filteredApex1000Features}
                  pinnedApex1000Ids={pinnedApex1000Ids}
                  lastAppliedApex1000Id={lastAppliedApex1000Id}
                  onTogglePinApex1000={togglePinApex1000}
                  onApplyApex1000Feature={handleApplyApex1000Feature}
                  master500Search={master500Search}
                  onChangeMaster500Search={setMaster500Search}
                  master500Category={master500Category}
                  onChangeMaster500Category={setMaster500Category}
                  filteredMaster500Features={filteredMaster500Features}
                  pinnedMaster500Ids={pinnedMaster500Ids}
                  lastAppliedMaster500Id={lastAppliedMaster500Id}
                  onTogglePinMaster500={togglePinMaster500}
                  onApplyMaster500Feature={handleApplyMaster500Feature}
                  ultra500Search={ultra500Search}
                  onChangeUltra500Search={setUltra500Search}
                  ultra500Category={ultra500Category}
                  onChangeUltra500Category={setUltra500Category}
                  filteredUltra500Features={filteredUltra500Features}
                  pinnedUltra500Ids={pinnedUltra500Ids}
                  lastAppliedUltra500Id={lastAppliedUltra500Id}
                  onTogglePinUltra500={togglePinUltra500}
                  onApplyUltra500Feature={handleApplyUltra500Feature}
                  featureSearch={featureSearch}
                  onChangeFeatureSearch={setFeatureSearch}
                  featureGroupFilter={featureGroupFilter}
                  onChangeFeatureGroupFilter={setFeatureGroupFilter}
                  filteredFeatures={filteredFeatures}
                  lastAppliedFeatureId={lastAppliedFeatureId}
                  onApplyProFeature={applyProFeature}
                />
              )}

              {/* SECTION 4: BROADCAST AUDIO TRACK MIXER + 3-BAND EQ / ESSENTIAL SOUND */}
              {activeTab === 'audio' && audioSubMenu === 'mixer' && (
                <div className="space-y-3">
                  <VideoTrackMixerStrip
                    tracks={tracks}
                    masterGainPct={Math.max(
                      0,
                      Math.min(200, Math.round(Math.pow(10, audioMixer.masterGainDb / 20) * 100))
                    )}
                    onChangeTrackVolume={(trackId, volumePct) =>
                      setTracks((prev) =>
                        prev.map((t) => (t.id === trackId ? { ...t, volumePct } : t))
                      )
                    }
                    onToggleTrack={(trackId, prop) =>
                      setTracks((prev) =>
                        prev.map((t) => (t.id === trackId ? { ...t, [prop]: !t[prop] } : t))
                      )
                    }
                    onChangeMasterGain={(gainPct) =>
                      setAudioMixer((prev) => ({
                        ...prev,
                        masterGainDb:
                          gainPct <= 0
                            ? -24
                            : Number(
                                Math.max(-24, Math.min(12, 20 * Math.log10(gainPct / 100))).toFixed(
                                  1
                                )
                              ),
                      }))
                    }
                  />
                  <VideoAudioMixerPanel
                    mixer={audioMixer}
                    onChangeMixer={setAudioMixer}
                  />
                </div>
              )}
              {activeTab === 'audio' && audioSubMenu === 'essential' && (
                <VideoEssentialSoundPanel
                  activeRole={essentialSoundRole}
                  duckingPct={essentialDuckingPct}
                  loudnessTarget={loudnessTarget}
                  onApplyRole={(role, duck, loud) => {
                    setEssentialSoundRole(role);
                    setAudioMixer((prev) => applyEssentialSoundProfile(prev, role, duck, loud));
                    showNotice(`Applied Essential Sound: ${role.toUpperCase()} (${loud})`);
                  }}
                  onChangeDucking={setEssentialDuckingPct}
                  onChangeLoudness={setLoudnessTarget}
                />
              )}
              {activeTab === 'audio' && audioSubMenu === 'voice' && (
                <VideoVoiceEnhancePanel
                  voice={voiceCleanup}
                  mixer={audioMixer}
                  onChangeVoice={(next) => {
                    setVoiceCleanup(next);
                    setAudioMixer((prev) => applyVoiceCleanupToMixer(prev, next));
                  }}
                  onResetVoice={() => {
                    setVoiceCleanup(DEFAULT_VOICE_CLEANUP);
                    setAudioMixer((prev) => applyVoiceCleanupToMixer(prev, DEFAULT_VOICE_CLEANUP));
                    showNotice('Reset Voice Cleanup DSP');
                  }}
                />
              )}

              {/* SECTION 5B: CAPTIONS & SUBTITLES (.SRT / .VTT + LIVE BURN-IN) */}
              {activeTab === 'captions' && (
                <VideoCaptionsPanel
                  captions={captions}
                  captionStyle={captionStyle}
                  burnInEnabled={captionsBurnIn}
                  playheadSec={playheadSec}
                  fps={exportOptions.fps}
                  onChangeCaptions={setCaptions}
                  onChangeStyle={setCaptionStyle}
                  onToggleBurnIn={() => setCaptionsBurnIn((v) => !v)}
                  onSeek={(sec) => {
                    setIsPlaying(false);
                    setShuttleRate(0);
                    setPlayheadSec(sec);
                  }}
                  onNotify={showNotice}
                />
              )}

              {/* SECTION 1: SMART CUT & AUTO-MONTAGE ASSISTANT */}
              {activeTab === 'edit' && editSubMenu === 'smart' && (
                <VideoSmartCutPanel
                  clipCount={clips.length}
                  totalDurationSec={totalDurationSec}
                  markerCount={markers.length}
                  onRunSmartCut={(mode: SmartCutMode, value: number, beatsPerCut?: number) => {
                    const points = computeSmartCutPoints(
                      totalDurationSec,
                      mode,
                      value,
                      beatsPerCut ?? 4
                    );
                    if (points.length === 0) {
                      showNotice('Sequence is too short to auto-split at this interval.');
                      return;
                    }
                    pushTimelineHistory(
                      mode === 'bpm' ? `Smart Cut (${value} BPM)` : `Smart Cut (${value}s)`
                    );
                    const res = applySmartCutToClips(
                      clips,
                      points,
                      `clip-smart-${clipCounterRef.current++}`
                    );
                    if (res.cutsApplied > 0) {
                      setClips(res.clips);
                      showNotice(
                        `Smart Cut applied ${res.cutsApplied} beat-aligned cut${res.cutsApplied === 1 ? '' : 's'} with audio crossfades`
                      );
                    } else {
                      showNotice('No new cut points needed on current sequence.');
                    }
                  }}
                  onApplyAutoMontage={(styleId: AutoMontageStyleId) => {
                    pushTimelineHistory(`Auto-Montage: ${styleId}`);
                    setClips((prev) => applyAutoMontageStyle(prev, styleId));
                    showNotice(`Applied 1-click Auto-Montage style across ${clips.length} clips`);
                  }}
                  onQuickAction={(action) => {
                    if (action === 'normalize-audio') {
                      runNleAction('nle-normalize-vol');
                    } else if (action === 'reverse-clip') {
                      runNleAction('nle-reverse-clip');
                    } else if (action === 'crossfade-all') {
                      pushTimelineHistory('Crossfade All Cuts');
                      setClips((prev) =>
                        prev.map((c) => ({
                          ...c,
                          audioCrossfadeId: 'constant-power',
                          audioCrossfadeDurationSec: 0.45,
                        }))
                      );
                      showNotice('Applied 0.45s Constant Power audio crossfades to all cuts');
                    } else if (action === 'fade-all') {
                      pushTimelineHistory('Fade Intro & Outro');
                      setClips((prev) =>
                        prev.map((c, idx) => ({
                          ...c,
                          fadeInSec: idx === 0 ? 0.8 : c.fadeInSec,
                          fadeOutSec: idx === prev.length - 1 ? 0.8 : c.fadeOutSec,
                        }))
                      );
                      showNotice('Applied smooth 0.8s Intro & Outro fades');
                    }
                  }}
                  onGenerateAutoChapters={(intervalSec) => {
                    const nextMarkers = generateAutoChapterMarkers(
                      totalDurationSec,
                      intervalSec,
                      markers
                    );
                    const added = nextMarkers.length - markers.length;
                    setMarkers(nextMarkers);
                    showNotice(
                      added > 0
                        ? `Added ${added} Auto-Chapter marker${added === 1 ? '' : 's'} (every ${intervalSec}s)`
                        : `Chapter markers already cover this sequence at ${intervalSec}s intervals`
                    );
                  }}
                  onCopyChapterTimestamps={() => {
                    const list = buildChapterTimestampList(markers);
                    if (!list) return;
                    if (navigator.clipboard?.writeText) {
                      void navigator.clipboard.writeText(list).catch(() => {});
                    }
                    showNotice(`Copied ${markers.length} chapter timestamp${markers.length === 1 ? '' : 's'} to clipboard`);
                  }}
                />
              )}

              {/* SECTION 1C: SPEED RAMP & OPTICAL MOTION CURVES */}
              {activeTab === 'edit' && editSubMenu === 'speed' && (
                <VideoSpeedRampPanel
                  selectedClip={selectedClip}
                  rampUi={speedRampUi}
                  onChangeRampUi={setSpeedRampUi}
                  onApplyPreset={(presetId: SpeedRampPresetId) => {
                    if (!selectedClip) return;
                    pushTimelineHistory(`Speed Ramp: ${presetId}`);
                    setSpeedRampUi((prev) => ({ ...prev, presetId }));
                    updateSelectedClip((c) => applySpeedRampPresetToClip(c, presetId));
                    showNotice(`Applied speed ramp preset: ${presetId}`);
                  }}
                  onUpdateClipSpeed={(spd: number) => {
                    if (!selectedClip) return;
                    updateSelectedClip((c) => ({ ...c, speed: spd }));
                  }}
                  onToggleReverse={() => {
                    if (!selectedClip) return;
                    runNleAction('nle-reverse-clip');
                  }}
                />
              )}

              {/* SECTION 1B: EDIT & CLIP CONTROLS (Dynamic Multi-Layer Inspector: Audio A2/A3+, Overlay V2/V3/P1, or Video V1) */}
              {activeTab === 'edit' && editSubMenu === 'clip' && selectedAudioClip && (
                <section
                  data-testid="audio-layer-clip-inspector"
                  className="space-y-2.5 p-2.5 rounded-[5px] bg-emerald-950/25 border border-emerald-500/45"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded-[2px] bg-emerald-500/25 border border-emerald-400/50 text-[9.5px] font-mono font-bold text-emerald-200 uppercase">
                          {selectedAudioClip.trackId}
                        </span>
                        <h3 className="text-[11px] font-semibold text-emerald-100 truncate">
                          {selectedAudioClip.name}
                        </h3>
                      </div>
                      <p className="text-[9.5px] text-emerald-300/80 mt-0.5">
                        Cut any piece of this audio file, adjust fades, or mix with original video audio
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        pushTimelineHistory();
                        const fullDur = Math.max(
                          0.5,
                          selectedAudioClip.sourceDurationSec ??
                            (selectedAudioClip.sourceOffsetSec ?? 0) + selectedAudioClip.durationSec
                        );
                        setAudioClips((prev) =>
                          updateAudioClipSourceRange(prev, selectedAudioClip.id, 0, fullDur)
                        );
                        showNotice(`Restored full bounds of "${selectedAudioClip.name}"`);
                      }}
                      className="text-[10px] text-emerald-300 hover:underline shrink-0"
                    >
                      Reset Cut
                    </button>
                  </div>

                  {/* Source File Cut Range (Cut just a piece of the audio file) */}
                  {(() => {
                    const srcIn = Math.max(0, selectedAudioClip.sourceOffsetSec ?? 0);
                    const srcOut = Number((srcIn + selectedAudioClip.durationSec).toFixed(2));
                    const srcTotal = Math.max(
                      srcOut,
                      selectedAudioClip.sourceDurationSec ?? srcOut
                    );
                    const audioTracks = tracks.filter(
                      (t) => (t.kind ?? inferTrackKind(t)) === 'audio' && t.id !== 'a1'
                    );
                    return (
                      <div className="space-y-2">
                        <div className="p-2 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-emerald-300">
                            <span>Audio Piece Cut Bounds</span>
                            <span data-testid="audio-inspector-duration" className="tabular-nums text-emerald-200">
                              {selectedAudioClip.durationSec.toFixed(2)}s / {srcTotal.toFixed(1)}s
                            </span>
                          </div>
                          <label className="block space-y-0.5">
                            <div className="flex justify-between text-[10.5px]">
                              <span className="text-[var(--studio-ink-muted)]">Start Inside Audio (In)</span>
                              <span className="font-mono tabular-nums text-emerald-200">{srcIn.toFixed(2)}s</span>
                            </div>
                            <input
                              type="range"
                              data-testid="audio-inspector-source-in"
                              min={0}
                              max={Math.max(0.25, srcOut - 0.25)}
                              step={0.05}
                              value={srcIn}
                              onChange={(e) => {
                                const nextIn = Number(e.target.value);
                                setAudioClips((prev) =>
                                  updateAudioClipSourceRange(prev, selectedAudioClip.id, nextIn, srcOut)
                                );
                              }}
                              className="w-full accent-emerald-400 h-1.5"
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <div className="flex justify-between text-[10.5px]">
                              <span className="text-[var(--studio-ink-muted)]">End Inside Audio (Out)</span>
                              <span className="font-mono tabular-nums text-emerald-200">{srcOut.toFixed(2)}s</span>
                            </div>
                            <input
                              type="range"
                              data-testid="audio-inspector-source-out"
                              min={Math.min(srcTotal, srcIn + 0.25)}
                              max={srcTotal}
                              step={0.05}
                              value={srcOut}
                              onChange={(e) => {
                                const nextOut = Number(e.target.value);
                                setAudioClips((prev) =>
                                  updateAudioClipSourceRange(prev, selectedAudioClip.id, srcIn, nextOut)
                                );
                              }}
                              className="w-full accent-emerald-400 h-1.5"
                            />
                          </label>

                          {/* Instant Split / Cut Left / Cut Right at Playhead */}
                          <div className="grid grid-cols-3 gap-1 pt-0.5">
                            <button
                              type="button"
                              data-testid="audio-inspector-split-btn"
                              onClick={() => {
                                pushTimelineHistory();
                                const inside =
                                  playheadSec > selectedAudioClip.startSec + 0.25 &&
                                  playheadSec < selectedAudioClip.startSec + selectedAudioClip.durationSec - 0.25;
                                const cutAt = inside
                                  ? playheadSec
                                  : selectedAudioClip.startSec + selectedAudioClip.durationSec / 2;
                                const res = splitAudioClipAtTime(
                                  audioClips,
                                  cutAt,
                                  `aud-split-${clipCounterRef.current++}`,
                                  selectedAudioClip.id
                                );
                                if (res.createdClipId) {
                                  setAudioClips(res.audioClips);
                                  setSelectedAudioIds([res.createdClipId]);
                                  showNotice(`Split "${selectedAudioClip.name}" at ${cutAt.toFixed(2)}s`);
                                }
                              }}
                              className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-[10px] font-semibold text-emerald-100"
                            >
                              <Scissors className="w-3 h-3" />
                              <span>Split</span>
                            </button>
                            <button
                              type="button"
                              data-testid="audio-inspector-cut-left-btn"
                              onClick={() => {
                                pushTimelineHistory();
                                const res = rippleTrimAudioClipToPlayhead(
                                  audioClips,
                                  selectedAudioClip.id,
                                  playheadSec,
                                  'left'
                                );
                                if (res.trimmedClipId) {
                                  setAudioClips(res.audioClips);
                                  showNotice(`Cut ${res.removedSec.toFixed(2)}s off start`);
                                } else {
                                  showNotice('Move playhead inside this audio clip to Cut Left (Q)');
                                }
                              }}
                              className="py-1 px-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-medium text-[var(--studio-ink)]"
                            >
                              Cut L (Q)
                            </button>
                            <button
                              type="button"
                              data-testid="audio-inspector-cut-right-btn"
                              onClick={() => {
                                pushTimelineHistory();
                                const res = rippleTrimAudioClipToPlayhead(
                                  audioClips,
                                  selectedAudioClip.id,
                                  playheadSec,
                                  'right'
                                );
                                if (res.trimmedClipId) {
                                  setAudioClips(res.audioClips);
                                  showNotice(`Cut ${res.removedSec.toFixed(2)}s off end`);
                                } else {
                                  showNotice('Move playhead inside this audio clip to Cut Right (W)');
                                }
                              }}
                              className="py-1 px-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-medium text-[var(--studio-ink)]"
                            >
                              Cut R (W)
                            </button>
                          </div>
                        </div>

                        {/* Timeline Placement, Track, Gain & Fades */}
                        <div className="p-2 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block space-y-0.5">
                              <span className="text-[10px] text-[var(--studio-ink-muted)]">
                                Timeline Start ({selectedAudioClip.startSec.toFixed(1)}s)
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={Math.max(20, totalDurationSec + 5)}
                                step={0.1}
                                value={selectedAudioClip.startSec}
                                onChange={(e) => {
                                  const nextStart = Number(e.target.value);
                                  setAudioClips((prev) =>
                                    moveAudioClip(prev, selectedAudioClip.id, nextStart)
                                  );
                                }}
                                className="w-full accent-emerald-400 h-1.5"
                              />
                            </label>
                            <label className="block space-y-0.5">
                              <span className="text-[10px] text-[var(--studio-ink-muted)]">Audio Track</span>
                              <select
                                value={selectedAudioClip.trackId}
                                onChange={(e) => {
                                  const nextTid = e.target.value as TimelineTrackId;
                                  setAudioClips((prev) =>
                                    moveAudioClip(prev, selectedAudioClip.id, selectedAudioClip.startSec, nextTid)
                                  );
                                }}
                                className="w-full px-1.5 py-1 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                              >
                                {audioTracks.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.shortLabel} · {t.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>

                          <div className="flex items-center gap-2">
                            <label className="flex-1 space-y-0.5">
                              <div className="flex justify-between text-[10.5px]">
                                <span className="text-[var(--studio-ink-muted)]">Clip Volume</span>
                                <span className="font-mono tabular-nums">{selectedAudioClip.volumePct}%</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={200}
                                step={5}
                                value={selectedAudioClip.volumePct}
                                onChange={(e) => {
                                  const vol = Number(e.target.value);
                                  setAudioClips((prev) =>
                                    prev.map((a) =>
                                      a.id === selectedAudioClip.id
                                        ? { ...a, volumePct: vol, muted: false }
                                        : a
                                    )
                                  );
                                }}
                                className="w-full accent-emerald-400 h-1.5"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                setAudioClips((prev) =>
                                  prev.map((a) =>
                                    a.id === selectedAudioClip.id ? { ...a, muted: !a.muted } : a
                                  )
                                )
                              }
                              className={`px-2 py-1 rounded-[3px] border text-[10px] font-semibold mt-3 ${
                                selectedAudioClip.muted
                                  ? 'bg-red-500/20 border-red-400/60 text-red-200'
                                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink)]'
                              }`}
                            >
                              {selectedAudioClip.muted ? 'Muted' : 'Mute'}
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <label className="block space-y-0.5">
                              <div className="flex justify-between text-[10px]">
                                <span className="text-[var(--studio-ink-muted)]">Fade In</span>
                                <span className="font-mono tabular-nums">{(selectedAudioClip.fadeInSec ?? 0).toFixed(2)}s</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={Math.min(5, Number((selectedAudioClip.durationSec * 0.45).toFixed(2)))}
                                step={0.05}
                                value={selectedAudioClip.fadeInSec ?? 0}
                                onChange={(e) => {
                                  const fi = Number(e.target.value);
                                  setAudioClips((prev) =>
                                    prev.map((a) =>
                                      a.id === selectedAudioClip.id ? { ...a, fadeInSec: fi } : a
                                    )
                                  );
                                }}
                                className="w-full accent-emerald-400 h-1.5"
                              />
                            </label>
                            <label className="block space-y-0.5">
                              <div className="flex justify-between text-[10px]">
                                <span className="text-[var(--studio-ink-muted)]">Fade Out</span>
                                <span className="font-mono tabular-nums">{(selectedAudioClip.fadeOutSec ?? 0).toFixed(2)}s</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={Math.min(5, Number((selectedAudioClip.durationSec * 0.45).toFixed(2)))}
                                step={0.05}
                                value={selectedAudioClip.fadeOutSec ?? 0}
                                onChange={(e) => {
                                  const fo = Number(e.target.value);
                                  setAudioClips((prev) =>
                                    prev.map((a) =>
                                      a.id === selectedAudioClip.id ? { ...a, fadeOutSec: fo } : a
                                    )
                                  );
                                }}
                                className="w-full accent-emerald-400 h-1.5"
                              />
                            </label>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--studio-border)]">
                            <button
                              type="button"
                              onClick={() => {
                                pushTimelineHistory();
                                const dup = duplicateAudioClip(
                                  audioClips,
                                  selectedAudioClip.id,
                                  `aud-dup-${clipCounterRef.current++}`
                                );
                                if (dup.createdClipId) {
                                  setAudioClips(dup.audioClips);
                                  setSelectedAudioIds([dup.createdClipId]);
                                  showNotice(`Duplicated "${selectedAudioClip.name}"`);
                                }
                              }}
                              className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium"
                            >
                              <Copy className="w-3 h-3" />
                              <span>Duplicate</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                pushTimelineHistory();
                                setAudioClips((prev) =>
                                  removePositionedWithMagneticRipple(
                                    prev,
                                    selectedAudioClip.id,
                                    magneticRippleEnabled
                                  )
                                );
                                setSelectedAudioIds([]);
                                showNotice(`Deleted "${selectedAudioClip.name}"`);
                              }}
                              className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-red-500/15 hover:bg-red-500/25 border border-red-400/45 text-[10.5px] font-medium text-red-200"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </section>
              )}

              {activeTab === 'edit' && editSubMenu === 'clip' && selectedOverlayClip && (
                <section
                  data-testid="overlay-layer-clip-inspector"
                  className="space-y-2.5 p-2.5 rounded-[5px] bg-purple-950/25 border border-purple-400/45"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-purple-500/25 border border-purple-400/50 text-[9.5px] font-mono font-bold text-purple-200 uppercase">
                        {selectedOverlayClip.trackId ?? 'V2'}
                      </span>
                      <h3 className="text-[11px] font-semibold text-purple-100 truncate">
                        {selectedOverlayClip.name}
                      </h3>
                    </div>
                    <span className="font-mono text-[10px] text-purple-300 shrink-0">
                      {selectedOverlayClip.durationSec.toFixed(1)}s
                    </span>
                  </div>

                  <div className="p-2 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        data-testid="overlay-inspector-split-btn"
                        onClick={() => {
                          pushTimelineHistory();
                          const inside =
                            playheadSec > selectedOverlayClip.startSec + 0.25 &&
                            playheadSec < selectedOverlayClip.startSec + selectedOverlayClip.durationSec - 0.25;
                          const cutAt = inside
                            ? playheadSec
                            : selectedOverlayClip.startSec + selectedOverlayClip.durationSec / 2;
                          const res = splitOverlayClipAtTime(
                            brollClips,
                            cutAt,
                            `ov-split-${clipCounterRef.current++}`,
                            selectedOverlayClip.id
                          );
                          if (res.createdClipId) {
                            setBrollClips(res.overlays);
                            setSelectedOverlayIds([res.createdClipId]);
                            showNotice(`Split overlay "${selectedOverlayClip.name}" at ${cutAt.toFixed(2)}s`);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-purple-600/25 hover:bg-purple-600/40 border border-purple-400/50 text-[10px] font-semibold text-purple-100"
                      >
                        <Scissors className="w-3 h-3" />
                        <span>Split</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          pushTimelineHistory();
                          const res = rippleTrimOverlayClipToPlayhead(
                            brollClips,
                            selectedOverlayClip.id,
                            playheadSec,
                            'left'
                          );
                          if (res.trimmedClipId) {
                            setBrollClips(res.overlays);
                            showNotice(`Cut ${res.removedSec.toFixed(2)}s off overlay start`);
                          } else {
                            showNotice('Move playhead inside overlay to Cut Left (Q)');
                          }
                        }}
                        className="py-1 px-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-medium"
                      >
                        Cut L (Q)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          pushTimelineHistory();
                          const res = rippleTrimOverlayClipToPlayhead(
                            brollClips,
                            selectedOverlayClip.id,
                            playheadSec,
                            'right'
                          );
                          if (res.trimmedClipId) {
                            setBrollClips(res.overlays);
                            showNotice(`Cut ${res.removedSec.toFixed(2)}s off overlay end`);
                          } else {
                            showNotice('Move playhead inside overlay to Cut Right (W)');
                          }
                        }}
                        className="py-1 px-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-medium"
                      >
                        Cut R (W)
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Start ({selectedOverlayClip.startSec.toFixed(1)}s)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(20, totalDurationSec + 5)}
                          step={0.1}
                          value={selectedOverlayClip.startSec}
                          onChange={(e) => {
                            const nextStart = Number(e.target.value);
                            setBrollClips((prev) =>
                              moveOverlayClip(prev, selectedOverlayClip.id, nextStart)
                            );
                          }}
                          className="w-full accent-purple-400 h-1.5"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Duration ({selectedOverlayClip.durationSec.toFixed(1)}s)
                        </span>
                        <input
                          type="range"
                          min={0.25}
                          max={Math.max(30, totalDurationSec)}
                          step={0.1}
                          value={selectedOverlayClip.durationSec}
                          onChange={(e) => {
                            const nextDur = Number(e.target.value);
                            setBrollClips((prev) =>
                              prev.map((ov) =>
                                ov.id === selectedOverlayClip.id ? { ...ov, durationSec: nextDur } : ov
                              )
                            );
                          }}
                          className="w-full accent-purple-400 h-1.5"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Opacity ({selectedOverlayClip.opacityPct}%)
                        </span>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          step={2}
                          value={selectedOverlayClip.opacityPct}
                          onChange={(e) => {
                            const opacityPct = Number(e.target.value);
                            setBrollClips((prev) =>
                              prev.map((ov) =>
                                ov.id === selectedOverlayClip.id ? { ...ov, opacityPct } : ov
                              )
                            );
                          }}
                          className="w-full accent-purple-400 h-1.5"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Scale ({selectedOverlayClip.scalePct}%)
                        </span>
                        <input
                          type="range"
                          min={18}
                          max={85}
                          step={1}
                          value={selectedOverlayClip.scalePct}
                          onChange={(e) => {
                            const scalePct = Number(e.target.value);
                            setBrollClips((prev) =>
                              prev.map((ov) =>
                                ov.id === selectedOverlayClip.id ? { ...ov, scalePct } : ov
                              )
                            );
                          }}
                          className="w-full accent-purple-400 h-1.5"
                        />
                      </label>
                    </div>

                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Layout Mode</span>
                      <select
                        data-testid="overlay-layout-select"
                        value={selectedOverlayClip.layout}
                        onChange={(e) => {
                          const layout = e.target.value as BrollOverlayLayout;
                          setBrollClips((prev) =>
                            prev.map((ov) => {
                              if (ov.id !== selectedOverlayClip.id) return ov;
                              if (layout === 'free') {
                                const box = resolveOverlayBoxPct(ov);
                                return {
                                  ...ov,
                                  layout: 'free',
                                  xPct: box.xPct,
                                  yPct: box.yPct,
                                  widthPct: box.wPct,
                                  heightPct: box.hPct,
                                };
                              }
                              return { ...ov, layout };
                            })
                          );
                        }}
                        className="w-full px-1.5 py-1 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                      >
                        <option value="free">Free Transform (Drag &amp; Resize on Monitor)</option>
                        <option value="pip-br">Picture-in-Picture (Bottom Right)</option>
                        <option value="pip-tr">Picture-in-Picture (Top Right)</option>
                        <option value="pip-bl">Picture-in-Picture (Bottom Left)</option>
                        <option value="pip-tl">Picture-in-Picture (Top Left)</option>
                        <option value="split-left">Split Screen (Left)</option>
                        <option value="split-right">Split Screen (Right)</option>
                        <option value="full-fit">Full Frame</option>
                        <option value="full-blend">Full Frame Blend</option>
                      </select>
                    </label>

                    {/* Direct Free Position & Size Sliders for V2/V3 Overlay */}
                    {(() => {
                      const ovBox = resolveOverlayBoxPct(selectedOverlayClip);
                      const patchOvBox = (patch: Partial<NormalizedCanvasBoxPct>) => {
                        const next = { ...ovBox, ...patch };
                        setBrollClips((prev) =>
                          prev.map((ov) =>
                            ov.id === selectedOverlayClip.id
                              ? {
                                  ...ov,
                                  layout: 'free',
                                  xPct: next.xPct,
                                  yPct: next.yPct,
                                  widthPct: next.wPct,
                                  heightPct: next.hPct,
                                  scalePct: Math.round(Math.max(12, Math.min(100, next.wPct))),
                                }
                              : ov
                          )
                        );
                      };
                      return (
                        <div className="p-2 rounded-[4px] bg-black/25 border border-purple-500/25 space-y-1.5">
                          <div className="flex items-center justify-between text-[9.5px] font-mono text-purple-200">
                            <span>FREE SIZE &amp; POSITION</span>
                            <span>
                              {Math.round(ovBox.wPct)}%×{Math.round(ovBox.hPct)}%
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <label className="block space-y-0.5">
                              <span className="text-[9.5px] text-[var(--studio-ink-muted)]">
                                Width ({Math.round(ovBox.wPct)}%)
                              </span>
                              <input
                                type="range"
                                data-testid="overlay-free-width-slider"
                                min={10}
                                max={150}
                                step={1}
                                value={ovBox.wPct}
                                onChange={(e) => patchOvBox({ wPct: Number(e.target.value) })}
                                className="w-full accent-purple-400 h-1.5"
                              />
                            </label>
                            <label className="block space-y-0.5">
                              <span className="text-[9.5px] text-[var(--studio-ink-muted)]">
                                Height ({Math.round(ovBox.hPct)}%)
                              </span>
                              <input
                                type="range"
                                data-testid="overlay-free-height-slider"
                                min={10}
                                max={150}
                                step={1}
                                value={ovBox.hPct}
                                onChange={(e) => patchOvBox({ hPct: Number(e.target.value) })}
                                className="w-full accent-purple-400 h-1.5"
                              />
                            </label>
                            <label className="block space-y-0.5">
                              <span className="text-[9.5px] text-[var(--studio-ink-muted)]">
                                Pos X ({Math.round(ovBox.xPct)}%)
                              </span>
                              <input
                                type="range"
                                min={-40}
                                max={90}
                                step={1}
                                value={ovBox.xPct}
                                onChange={(e) => patchOvBox({ xPct: Number(e.target.value) })}
                                className="w-full accent-purple-400 h-1.5"
                              />
                            </label>
                            <label className="block space-y-0.5">
                              <span className="text-[9.5px] text-[var(--studio-ink-muted)]">
                                Pos Y ({Math.round(ovBox.yPct)}%)
                              </span>
                              <input
                                type="range"
                                min={-40}
                                max={90}
                                step={1}
                                value={ovBox.yPct}
                                onChange={(e) => patchOvBox({ yPct: Number(e.target.value) })}
                                className="w-full accent-purple-400 h-1.5"
                              />
                            </label>
                          </div>
                          <div className="grid grid-cols-3 gap-1 pt-0.5">
                            <button
                              type="button"
                              onClick={() => patchOvBox({ xPct: 0, yPct: 0, wPct: 100, hPct: 100 })}
                              className="py-0.5 px-1 rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[9.5px]"
                            >
                              Full 100%
                            </button>
                            <button
                              type="button"
                              onClick={() => patchOvBox({ xPct: 25, yPct: 25, wPct: 50, hPct: 50 })}
                              className="py-0.5 px-1 rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[9.5px]"
                            >
                              50% Center
                            </button>
                            <button
                              type="button"
                              onClick={() => patchOvBox({ xPct: (100 - ovBox.wPct) / 2, yPct: (100 - ovBox.hPct) / 2 })}
                              className="py-0.5 px-1 rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[9.5px]"
                            >
                              Center
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--studio-border)]">
                      <button
                        type="button"
                        onClick={() => {
                          pushTimelineHistory();
                          const dup = duplicateOverlayClip(
                            brollClips,
                            selectedOverlayClip.id,
                            `ov-dup-${clipCounterRef.current++}`
                          );
                          if (dup.createdClipId) {
                            setBrollClips(dup.overlays);
                            setSelectedOverlayIds([dup.createdClipId]);
                            showNotice(`Duplicated overlay "${selectedOverlayClip.name}"`);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          pushTimelineHistory();
                          setBrollClips((prev) =>
                            removePositionedWithMagneticRipple(
                              prev,
                              selectedOverlayClip.id,
                              magneticRippleEnabled
                            )
                          );
                          setSelectedOverlayIds([]);
                          showNotice(`Deleted overlay "${selectedOverlayClip.name}"`);
                        }}
                        className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-red-500/15 hover:bg-red-500/25 border border-red-400/45 text-[10.5px] font-medium text-red-200"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {activeTab === 'edit' && editSubMenu === 'clip' && selectedTitleClip && (
                <section
                  data-testid="title-layer-clip-inspector"
                  className="space-y-2.5 p-2.5 rounded-[5px] bg-sky-950/25 border border-sky-400/45"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-sky-500/25 border border-sky-400/50 text-[9.5px] font-mono font-bold text-sky-200 uppercase">
                        T1
                      </span>
                      <h3 className="text-[11px] font-semibold text-sky-100 truncate">
                        {selectedTitleClip.headline || 'Title Clip'}
                      </h3>
                    </div>
                    <span className="font-mono text-[10px] text-sky-300 shrink-0">
                      {selectedTitleClip.durationSec.toFixed(1)}s
                    </span>
                  </div>

                  <div className="p-2 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        data-testid="title-inspector-split-btn"
                        onClick={() => {
                          pushTimelineHistory();
                          const inside =
                            playheadSec > selectedTitleClip.startSec + 0.25 &&
                            playheadSec < selectedTitleClip.startSec + selectedTitleClip.durationSec - 0.25;
                          const cutAt = inside
                            ? playheadSec
                            : selectedTitleClip.startSec + selectedTitleClip.durationSec / 2;
                          const res = splitTitleClipAtTime(
                            titleClips,
                            cutAt,
                            `title-split-${clipCounterRef.current++}`,
                            selectedTitleClip.id
                          );
                          if (res.createdClipId) {
                            setTitleClips(res.titleClips);
                            setSelectedTitleIds([res.createdClipId]);
                            showNotice(`Split title "${selectedTitleClip.headline}" at ${cutAt.toFixed(2)}s`);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-sky-600/30 hover:bg-sky-600/45 border border-sky-400/60 text-[10px] font-semibold text-sky-100"
                      >
                        <Scissors className="w-3 h-3" />
                        <span>Split</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          pushTimelineHistory();
                          const res = rippleTrimTitleClipToPlayhead(
                            titleClips,
                            selectedTitleClip.id,
                            playheadSec,
                            'left'
                          );
                          if (res.trimmedClipId) {
                            setTitleClips(res.titleClips);
                            showNotice(`Cut ${res.removedSec.toFixed(2)}s off start of title`);
                          } else {
                            showNotice('Move playhead inside the title clip to Cut Left (Q)');
                          }
                        }}
                        className="py-1 px-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-medium"
                      >
                        Cut L (Q)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          pushTimelineHistory();
                          const res = rippleTrimTitleClipToPlayhead(
                            titleClips,
                            selectedTitleClip.id,
                            playheadSec,
                            'right'
                          );
                          if (res.trimmedClipId) {
                            setTitleClips(res.titleClips);
                            showNotice(`Cut ${res.removedSec.toFixed(2)}s off end of title`);
                          } else {
                            showNotice('Move playhead inside the title clip to Cut Right (W)');
                          }
                        }}
                        className="py-1 px-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-medium"
                      >
                        Cut R (W)
                      </button>
                    </div>

                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Headline</span>
                      <input
                        type="text"
                        data-testid="title-inspector-headline-input"
                        value={selectedTitleClip.headline}
                        onChange={(e) => {
                          const headline = e.target.value;
                          setTitleClips((prev) =>
                            prev.map((tc) =>
                              tc.id === selectedTitleClip.id ? { ...tc, headline } : tc
                            )
                          );
                        }}
                        className="w-full px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                      />
                    </label>

                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Subtitle</span>
                      <input
                        type="text"
                        value={selectedTitleClip.subtitle}
                        onChange={(e) => {
                          const subtitle = e.target.value;
                          setTitleClips((prev) =>
                            prev.map((tc) =>
                              tc.id === selectedTitleClip.id ? { ...tc, subtitle } : tc
                            )
                          );
                        }}
                        className="w-full px-2 py-1 text-[11px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Start ({selectedTitleClip.startSec.toFixed(1)}s)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(10, Number(totalDurationSec.toFixed(1)))}
                          step={0.1}
                          value={selectedTitleClip.startSec}
                          onChange={(e) =>
                            setTitleClips((prev) =>
                              moveTitleClip(prev, selectedTitleClip.id, Number(e.target.value))
                            )
                          }
                          className="w-full accent-sky-400 h-1.5"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Duration ({selectedTitleClip.durationSec.toFixed(1)}s)
                        </span>
                        <input
                          type="range"
                          min={0.5}
                          max={Math.max(15, Number(totalDurationSec.toFixed(1)))}
                          step={0.1}
                          value={selectedTitleClip.durationSec}
                          onChange={(e) => {
                            const nextDur = Math.max(0.25, Number(e.target.value));
                            setTitleClips((prev) =>
                              prev.map((tc) =>
                                tc.id === selectedTitleClip.id ? { ...tc, durationSec: nextDur } : tc
                              )
                            );
                          }}
                          className="w-full accent-sky-400 h-1.5"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">Position</span>
                        <select
                          value={selectedTitleClip.position}
                          onChange={(e) => {
                            const position = e.target.value as TitleClipPosition;
                            setTitleClips((prev) =>
                              prev.map((tc) =>
                                tc.id === selectedTitleClip.id ? { ...tc, position } : tc
                              )
                            );
                          }}
                          className="w-full px-1.5 py-1 text-[10.5px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                        >
                          <option value="lower-left">Lower Left</option>
                          <option value="lower-center">Lower Center</option>
                          <option value="center">Center</option>
                          <option value="top-center">Top Center</option>
                        </select>
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Size ({selectedTitleClip.fontSize}px)
                        </span>
                        <input
                          type="range"
                          min={20}
                          max={84}
                          step={2}
                          value={selectedTitleClip.fontSize}
                          onChange={(e) => {
                            const fontSize = Number(e.target.value);
                            setTitleClips((prev) =>
                              prev.map((tc) =>
                                tc.id === selectedTitleClip.id ? { ...tc, fontSize } : tc
                              )
                            );
                          }}
                          className="w-full accent-sky-400 h-1.5 mt-1.5"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--studio-border)]">
                      <button
                        type="button"
                        onClick={() => {
                          pushTimelineHistory();
                          const dup = duplicateTitleClip(
                            titleClips,
                            selectedTitleClip.id,
                            `title-dup-${clipCounterRef.current++}`
                          );
                          if (dup.createdClipId) {
                            setTitleClips(dup.titleClips);
                            setSelectedTitleIds([dup.createdClipId]);
                            showNotice(`Duplicated title "${selectedTitleClip.headline}"`);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          pushTimelineHistory();
                          setTitleClips((prev) =>
                            prev.filter((tc) => tc.id !== selectedTitleClip.id)
                          );
                          setSelectedTitleIds([]);
                          showNotice(`Deleted title "${selectedTitleClip.headline}"`);
                        }}
                        className="inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-red-500/15 hover:bg-red-500/25 border border-red-400/45 text-[10.5px] font-medium text-red-200"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* Premiere Pro–Style Gaussian Blur FX Inspector */}
              {activeTab === 'edit' && editSubMenu === 'clip' && selectedGaussianBlur && (
                <section
                  data-testid="gaussian-blur-inspector"
                  className="space-y-2.5 p-2.5 rounded-[5px] bg-indigo-950/30 border border-indigo-400/55"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-indigo-500/25 border border-indigo-400/50 text-[9.5px] font-mono font-bold text-indigo-200 uppercase">
                        FX · GAUSS
                      </span>
                      <h3 className="text-[11px] font-semibold text-indigo-100 truncate">
                        Gaussian Blur
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setGaussianBlurs((prev) =>
                          prev.map((g) =>
                            g.id === selectedGaussianBlur.id ? { ...g, enabled: !g.enabled } : g
                          )
                        )
                      }
                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono border ${
                        selectedGaussianBlur.enabled
                          ? 'bg-indigo-500/25 border-indigo-400/60 text-indigo-100'
                          : 'bg-black/30 border-white/15 text-slate-400'
                      }`}
                    >
                      {selectedGaussianBlur.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  {/* Blurriness (Premiere Pro 0..100) */}
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[var(--studio-ink-muted)]">Blurriness</span>
                      <span className="font-mono tabular-nums text-indigo-200">
                        {Math.round(selectedGaussianBlur.blurriness)} px
                      </span>
                    </div>
                    <input
                      type="range"
                      data-testid="gauss-blurriness-slider"
                      min={0}
                      max={100}
                      step={1}
                      value={selectedGaussianBlur.blurriness}
                      onChange={(e) => {
                        const blurriness = Number(e.target.value);
                        setGaussianBlurs((prev) =>
                          prev.map((g) =>
                            g.id === selectedGaussianBlur.id ? { ...g, blurriness } : g
                          )
                        );
                      }}
                      className="w-full accent-indigo-400 h-1.5"
                    />
                  </label>

                  {/* Time Length: Full Length vs Portion on Timeline */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-200/80">
                      Duration Scope
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        data-testid="gauss-scope-full-btn"
                        aria-pressed={selectedGaussianBlur.timeScope === 'full'}
                        onClick={() => {
                          pushTimelineHistory();
                          setGaussianBlurs((prev) =>
                            setGaussianBlurScope(prev, selectedGaussianBlur.id, 'full', Math.max(2, totalDurationSec), playheadSec)
                          );
                        }}
                        className={`py-1 px-2 rounded-[3px] border text-[10px] font-semibold ${
                          selectedGaussianBlur.timeScope === 'full'
                            ? 'bg-indigo-500/35 border-indigo-300 text-white'
                            : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-white'
                        }`}
                      >
                        Full Video Length
                      </button>
                      <button
                        type="button"
                        data-testid="gauss-scope-portion-btn"
                        aria-pressed={selectedGaussianBlur.timeScope === 'portion'}
                        onClick={() => {
                          pushTimelineHistory();
                          setGaussianBlurs((prev) =>
                            setGaussianBlurScope(prev, selectedGaussianBlur.id, 'portion', Math.max(2, totalDurationSec), playheadSec)
                          );
                        }}
                        className={`py-1 px-2 rounded-[3px] border text-[10px] font-semibold ${
                          selectedGaussianBlur.timeScope === 'portion'
                            ? 'bg-indigo-500/35 border-indigo-300 text-white'
                            : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-white'
                        }`}
                      >
                        Portion on Timeline
                      </button>
                    </div>
                  </div>

                  {selectedGaussianBlur.timeScope === 'portion' && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Start ({selectedGaussianBlur.startSec.toFixed(1)}s)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(1, totalDurationSec - 0.25)}
                          step={0.1}
                          value={selectedGaussianBlur.startSec}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setGaussianBlurs((prev) => moveGaussianBlurClip(prev, selectedGaussianBlur.id, val));
                          }}
                          className="w-full accent-indigo-400 h-1.5"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Duration ({selectedGaussianBlur.durationSec.toFixed(1)}s)
                        </span>
                        <input
                          type="range"
                          min={0.25}
                          max={Math.max(5, totalDurationSec)}
                          step={0.1}
                          value={selectedGaussianBlur.durationSec}
                          onChange={(e) => {
                            const dur = Number(e.target.value);
                            setGaussianBlurs((prev) =>
                              prev.map((g) =>
                                g.id === selectedGaussianBlur.id ? { ...g, durationSec: dur } : g
                              )
                            );
                          }}
                          className="w-full accent-indigo-400 h-1.5"
                        />
                      </label>
                    </div>
                  )}

                  {/* Multi-Video Target Layer (V1, V2, V3, or All Layers) */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-200/80">
                      Target Video Layer (Multi-Video)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'v1', label: 'V1 Main' },
                          { id: 'v2', label: 'V2 Layer' },
                          { id: 'v3', label: 'V3 Layer' },
                          { id: 'all', label: 'All Layers' },
                        ] as ReadonlyArray<{ id: GaussianBlurTarget; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`gauss-target-${opt.id}`}
                          aria-pressed={selectedGaussianBlur.targetLayer === opt.id}
                          onClick={() =>
                            setGaussianBlurs((prev) =>
                              prev.map((g) =>
                                g.id === selectedGaussianBlur.id ? { ...g, targetLayer: opt.id } : g
                              )
                            )
                          }
                          className={`py-1 px-1.5 rounded-[3px] border text-[10px] font-semibold ${
                            selectedGaussianBlur.targetLayer === opt.id
                              ? 'bg-indigo-500/35 border-indigo-300 text-white'
                              : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Blur Dimensions + Mask Portion Shape */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Blur Dimensions</span>
                      <select
                        data-testid="gauss-dimensions-select"
                        value={selectedGaussianBlur.dimensions}
                        onChange={(e) => {
                          const dimensions = e.target.value as GaussianBlurDimensions;
                          setGaussianBlurs((prev) =>
                            prev.map((g) =>
                              g.id === selectedGaussianBlur.id ? { ...g, dimensions } : g
                            )
                          );
                        }}
                        className="w-full px-1.5 py-1 text-[10px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                      >
                        <option value="both">Horizontal &amp; Vertical</option>
                        <option value="horizontal">Horizontal Only</option>
                        <option value="vertical">Vertical Only</option>
                      </select>
                    </label>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] text-[var(--studio-ink-muted)]">Blur Area</span>
                      <select
                        data-testid="gauss-mask-shape-select"
                        value={selectedGaussianBlur.maskShape}
                        onChange={(e) => {
                          const maskShape = e.target.value as GaussianBlurMaskShape;
                          setGaussianBlurs((prev) =>
                            prev.map((g) =>
                              g.id === selectedGaussianBlur.id ? { ...g, maskShape } : g
                            )
                          );
                        }}
                        className="w-full px-1.5 py-1 text-[10px] rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                      >
                        <option value="full-frame">Full Frame</option>
                        <option value="rect">Portion Box (Drag on Video)</option>
                        <option value="ellipse">Portion Ellipse (Drag on Video)</option>
                      </select>
                    </label>
                  </div>

                  {selectedGaussianBlur.maskShape !== 'full-frame' && (
                    <div className="p-2 rounded-[4px] bg-black/25 border border-indigo-400/30 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-indigo-200 font-medium">
                          Drag &amp; resize mask box directly on Monitor
                        </span>
                        <label className="inline-flex items-center gap-1 cursor-pointer text-indigo-100">
                          <input
                            type="checkbox"
                            data-testid="gauss-invert-mask-checkbox"
                            checked={selectedGaussianBlur.invertMask}
                            onChange={(e) => {
                              const invertMask = e.target.checked;
                              setGaussianBlurs((prev) =>
                                prev.map((g) =>
                                  g.id === selectedGaussianBlur.id ? { ...g, invertMask } : g
                                )
                              );
                            }}
                            className="accent-indigo-400"
                          />
                          <span>Invert</span>
                        </label>
                      </div>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[9.5px] text-[var(--studio-ink-muted)]">
                          <span>Mask Feather</span>
                          <span className="font-mono">{selectedGaussianBlur.maskFeatherPx}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={60}
                          step={2}
                          value={selectedGaussianBlur.maskFeatherPx}
                          onChange={(e) => {
                            const maskFeatherPx = Number(e.target.value);
                            setGaussianBlurs((prev) =>
                              prev.map((g) =>
                                g.id === selectedGaussianBlur.id ? { ...g, maskFeatherPx } : g
                              )
                            );
                          }}
                          className="w-full accent-indigo-400 h-1.5"
                        />
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      data-testid="gauss-inspector-split-btn"
                      onClick={() => {
                        pushTimelineHistory();
                        const effStart = selectedGaussianBlur.timeScope === 'full' ? 0 : selectedGaussianBlur.startSec;
                        const effDur = selectedGaussianBlur.timeScope === 'full' ? Math.max(2, totalDurationSec) : selectedGaussianBlur.durationSec;
                        const inside = playheadSec > effStart + 0.25 && playheadSec < effStart + effDur - 0.25;
                        const cutAt = inside ? playheadSec : effStart + effDur / 2;
                        const res = splitGaussianBlurClipAtTime(
                          gaussianBlurs,
                          cutAt,
                          `gauss-split-${clipCounterRef.current++}`,
                          selectedGaussianBlur.id,
                          Math.max(2, totalDurationSec)
                        );
                        if (res.createdBlurId) {
                          setGaussianBlurs(res.blurs);
                          setSelectedGaussianBlurId(res.createdBlurId);
                          showNotice(`Split Gaussian Blur at ${cutAt.toFixed(2)}s`);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-400/50 text-[10px] font-semibold text-indigo-100"
                    >
                      <Scissors className="w-3 h-3" />
                      <span>Split</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pushTimelineHistory();
                        const dup = duplicateGaussianBlurClip(
                          gaussianBlurs,
                          selectedGaussianBlur.id,
                          `gauss-dup-${clipCounterRef.current++}`
                        );
                        if (dup.createdBlurId) {
                          setGaussianBlurs(dup.blurs);
                          setSelectedGaussianBlurId(dup.createdBlurId);
                          showNotice('Duplicated Gaussian Blur clip');
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-medium"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pushTimelineHistory();
                        setGaussianBlurs((prev) => prev.filter((g) => g.id !== selectedGaussianBlur.id));
                        setSelectedGaussianBlurId(null);
                        showNotice('Deleted Gaussian Blur clip');
                      }}
                      className="inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-[3px] bg-red-500/15 hover:bg-red-500/25 border border-red-400/45 text-[10px] font-medium text-red-200"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </section>
              )}

              {activeTab === 'edit' &&
                editSubMenu === 'clip' &&
                !selectedClip &&
                !selectedAudioClip &&
                !selectedOverlayClip &&
                !selectedTitleClip &&
                !selectedGaussianBlur && (
                <div className="p-4 rounded-[5px] bg-[var(--studio-bg)] border border-dashed border-[var(--studio-border)] text-center space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--studio-ink)]">
                    No clip selected
                  </p>
                  <p className="text-[11px] text-[var(--studio-ink-muted)] leading-relaxed">
                    Import video, photo, or audio files to edit trim bounds, cut pieces, speed, framing, or open Effects from the top menu.
                  </p>
                  <div className="flex items-center justify-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('effects')}
                      className="px-2.5 py-1 rounded-[4px] text-[11px] font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink)]"
                    >
                      Open Effects Menu
                    </button>
                  </div>
                </div>
              )}
              {activeTab === 'edit' &&
                editSubMenu === 'clip' &&
                selectedClip &&
                !selectedAudioClip &&
                !selectedOverlayClip &&
                !selectedTitleClip &&
                !selectedGaussianBlur && (
                <>
                  {/* Free Video Size & Position (Independent per V1 Clip + On-Monitor Drag/Resize) */}
                  {(() => {
                    const fBox = computeClipFrameRectPct(selectedClip);
                    const patchV1Box = (patch: Partial<NormalizedCanvasBoxPct>) => {
                      const next = { ...fBox, ...patch };
                      updateSelectedClip((c) => ({
                        ...c,
                        frameXPct: next.xPct,
                        frameYPct: next.yPct,
                        frameWidthPct: next.wPct,
                        frameHeightPct: next.hPct,
                      }));
                    };
                    return (
                      <section
                        data-testid="v1-free-transform-section"
                        className="space-y-2 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                            Video Size &amp; Position
                          </h3>
                          <button
                            type="button"
                            data-testid="v1-free-transform-btn"
                            aria-pressed={monitorTransformEnabled}
                            onClick={() => setMonitorTransformEnabled((v) => !v)}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border text-[10px] font-semibold ${
                              monitorTransformEnabled
                                ? 'bg-[#2680eb]/25 border-[#31a8ff] text-[#66b8ff]'
                                : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink)] hover:border-[#31a8ff]'
                            }`}
                          >
                            <Move className="w-3 h-3" />
                            <span>{monitorTransformEnabled ? 'Handles ON' : 'Drag on Monitor'}</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="block space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-[var(--studio-ink-muted)]">Width</span>
                              <span className="font-mono tabular-nums">{Math.round(fBox.wPct)}%</span>
                            </div>
                            <input
                              type="range"
                              data-testid="v1-frame-width-slider"
                              min={15}
                              max={180}
                              step={1}
                              value={fBox.wPct}
                              onChange={(e) => patchV1Box({ wPct: Number(e.target.value) })}
                              className="w-full accent-[#31a8ff] h-1.5"
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-[var(--studio-ink-muted)]">Height</span>
                              <span className="font-mono tabular-nums">{Math.round(fBox.hPct)}%</span>
                            </div>
                            <input
                              type="range"
                              data-testid="v1-frame-height-slider"
                              min={15}
                              max={180}
                              step={1}
                              value={fBox.hPct}
                              onChange={(e) => patchV1Box({ hPct: Number(e.target.value) })}
                              className="w-full accent-[#31a8ff] h-1.5"
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-[var(--studio-ink-muted)]">Pos X</span>
                              <span className="font-mono tabular-nums">{Math.round(fBox.xPct)}%</span>
                            </div>
                            <input
                              type="range"
                              min={-50}
                              max={85}
                              step={1}
                              value={fBox.xPct}
                              onChange={(e) => patchV1Box({ xPct: Number(e.target.value) })}
                              className="w-full accent-[#31a8ff] h-1.5"
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-[var(--studio-ink-muted)]">Pos Y</span>
                              <span className="font-mono tabular-nums">{Math.round(fBox.yPct)}%</span>
                            </div>
                            <input
                              type="range"
                              min={-50}
                              max={85}
                              step={1}
                              value={fBox.yPct}
                              onChange={(e) => patchV1Box({ yPct: Number(e.target.value) })}
                              className="w-full accent-[#31a8ff] h-1.5"
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateSelectedClip((c) => ({
                                ...c,
                                frameXPct: undefined,
                                frameYPct: undefined,
                                frameWidthPct: undefined,
                                frameHeightPct: undefined,
                              }))
                            }
                            className="py-0.5 px-1 rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[9.5px]"
                          >
                            Fit 100%
                          </button>
                          <button
                            type="button"
                            onClick={() => patchV1Box({ xPct: 25, yPct: 25, wPct: 50, hPct: 50 })}
                            className="py-0.5 px-1 rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[9.5px]"
                          >
                            50% PiP
                          </button>
                          <button
                            type="button"
                            onClick={() => patchV1Box({ xPct: 0, yPct: 0, wPct: 50, hPct: 100 })}
                            className="py-0.5 px-1 rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[9.5px]"
                          >
                            Left Half
                          </button>
                          <button
                            type="button"
                            onClick={() => patchV1Box({ xPct: 50, yPct: 0, wPct: 50, hPct: 100 })}
                            className="py-0.5 px-1 rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[9.5px]"
                          >
                            Right Half
                          </button>
                        </div>
                      </section>
                    );
                  })()}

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

                    {/* Rate Stretch (R) & Speed Ramp Presets + Time Interpolation */}
                    <div className="pt-1.5 border-t border-[var(--studio-border)] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-[var(--studio-ink-muted)]">
                          Rate Stretch Target (R)
                        </span>
                        <div className="flex items-center gap-1">
                          {[3, 5, 8, 12].map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              data-testid={`rate-stretch-${sec}s`}
                              onClick={() => {
                                pushTimelineHistory(`Rate Stretch to ${sec}s`);
                                setClips((prev) =>
                                  rateStretchClipToDuration(prev, selectedClip.id, sec)
                                );
                                showNotice(`Rate Stretched clip to ${sec}.0s`);
                              }}
                              className="px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-mono text-[var(--studio-ink)]"
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-[var(--studio-ink-muted)]">
                          Time Interpolation
                        </span>
                        <select
                          aria-label="Time interpolation mode"
                          data-testid="speed-interpolation-select"
                          value={speedInterpolation}
                          onChange={(e) => {
                            const val = e.target.value as SpeedInterpolationMode;
                            setSpeedInterpolation(val);
                            showNotice(`Time Interpolation: ${val.replace('-', ' ')}`);
                          }}
                          className="px-1.5 py-0.5 rounded-[3px] bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[10px] text-[var(--studio-ink)]"
                        >
                          <option value="frame-sampling">Frame Sampling</option>
                          <option value="frame-blending">Frame Blending</option>
                          <option value="optical-flow">Optical Flow (Smooth)</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-1">
                        {SPEED_RAMP_PRESETS.slice(0, 4).map((ramp) => (
                          <button
                            key={ramp.id}
                            type="button"
                            onClick={() => {
                              pushTimelineHistory(`Speed Ramp: ${ramp.label}`);
                              updateSelectedClip((c) => ({ ...c, speed: ramp.speed }));
                              setSpeedInterpolation(ramp.interpolation);
                              showNotice(`Applied ${ramp.label} (${ramp.speed}× · ${ramp.interpolation})`);
                            }}
                            title={ramp.hint}
                            className="px-2 py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] text-left truncate text-[var(--studio-ink-secondary)] hover:text-white"
                          >
                            {ramp.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>

                  {/* Slip Content (Y) & Copy / Paste Clip Attributes */}
                  <section
                    data-testid="video-slip-and-attributes-panel"
                    className="space-y-2.5 p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                        Slip (Y) &amp; Copy Attributes
                      </h3>
                      <span className="text-[10px] font-mono text-[var(--studio-ink-muted)]">
                        {selectedClip.trimStartSec.toFixed(1)}s–{selectedClip.trimEndSec.toFixed(1)}s
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      {[-0.5, -0.1, 0.1, 0.5].map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          data-testid={`slip-clip-${delta}`}
                          onClick={() => {
                            pushTimelineHistory(`Slip Clip ${delta > 0 ? `+${delta}s` : `${delta}s`}`);
                            setClips((prev) => slipClipContent(prev, selectedClip.id, delta));
                            showNotice(`Slipped source window ${delta > 0 ? `+${delta}s` : `${delta}s`} (duration locked)`);
                          }}
                          className="py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-mono text-[var(--studio-ink)]"
                        >
                          {delta > 0 ? `+${delta}s` : `${delta}s`}
                        </button>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-[var(--studio-border)] space-y-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-testid="copy-clip-attributes-btn"
                          onClick={() => {
                            setCopiedAttrs(copyClipAttributes(selectedClip));
                            showNotice(`Copied attributes from "${selectedClip.name}"`);
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-2 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink)]"
                        >
                          <Copy className="w-3 h-3 text-[#4da6ff]" aria-hidden="true" />
                          <span>Copy Attributes</span>
                        </button>
                        <button
                          type="button"
                          data-testid="paste-clip-attributes-btn"
                          disabled={!copiedAttrs}
                          onClick={() => {
                            if (!copiedAttrs) return;
                            pushTimelineHistory('Paste Attributes');
                            setClips((prev) =>
                              pasteClipAttributes(prev, [selectedClip.id], copiedAttrs, pasteMask)
                            );
                            showNotice(`Pasted attributes from "${copiedAttrs.sourceClipName}"`);
                          }}
                          className="flex-1 py-1 px-2 rounded-[3px] bg-[#2680eb] hover:bg-[#3b91f5] text-white text-[10.5px] font-semibold disabled:opacity-35"
                        >
                          Paste to Clip
                        </button>
                      </div>

                      {copiedAttrs && (
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-2 gap-1 text-[10px] text-[var(--studio-ink-muted)]">
                            {(
                              [
                                { key: 'speed', label: 'Speed & Reverse' },
                                { key: 'audio', label: 'Gain & Fades' },
                                { key: 'transitions', label: 'Transitions' },
                                { key: 'vfx', label: 'VFX Stack' },
                              ] as const
                            ).map((item) => (
                              <label key={item.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={pasteMask[item.key]}
                                  onChange={(e) =>
                                    setPasteMask((prev) => ({ ...prev, [item.key]: e.target.checked }))
                                  }
                                  className="accent-[#2680eb]"
                                />
                                <span>{item.label}</span>
                              </label>
                            ))}
                          </div>
                          {clips.length > 1 && (
                            <button
                              type="button"
                              data-testid="paste-attributes-all-btn"
                              onClick={() => {
                                pushTimelineHistory('Paste Attributes to All Clips');
                                setClips((prev) =>
                                  pasteClipAttributes(
                                    prev,
                                    prev.map((c) => c.id),
                                    copiedAttrs,
                                    pasteMask
                                  )
                                );
                                showNotice(`Applied attributes to all ${clips.length} timeline clips`);
                              }}
                              className="w-full py-1 rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10px] font-medium text-[#4da6ff]"
                            >
                              Paste Attributes to All {clips.length} Clips
                            </button>
                          )}
                        </div>
                      )}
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
                  <VideoScopesAndComparePanel
                    scope={liveScope}
                    compareSplit={compareSplitActive}
                    onToggleCompareSplit={() => setCompareSplitActive((v) => !v)}
                    onGrabFramePng={() => {
                      try {
                        const cv = canvasRef.current;
                        if (!cv) return;
                        const dataUrl = cv.toDataURL('image/png');
                        const link = document.createElement('a');
                        link.href = dataUrl;
                        link.download = `trgvc-video-frame-${Math.round(playheadSec * 10)}s.png`;
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                        showNotice('Exported current video frame as PNG');
                      } catch {
                        showNotice('Unable to capture frame PNG from current monitor');
                      }
                    }}
                    onSendFrameToPhoto={
                      onSendFrameToPhotoStudio
                        ? () => {
                            try {
                              const cv = canvasRef.current;
                              if (!cv) return;
                              const dataUrl = cv.toDataURL('image/png');
                              onSendFrameToPhotoStudio(
                                dataUrl,
                                `${selectedClip?.name || studioTrackTitle || 'Video Frame'} (${computeSmpteFromSec(playheadSec, exportOptions.fps)})`
                              );
                            } catch {
                              showNotice('Unable to send frame to Photo Studio');
                            }
                          }
                        : undefined
                    }
                  />
                  {colorSubMenu === 'grade' && (
                    <>
                    <VideoColorWheelsPanel
                      wheels={colorWheels}
                      onChangeWheels={setColorWheels}
                      onAutoBalanceColor={handleAutoBalanceColor}
                    />
                    <section className="space-y-2 p-2.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-semibold text-[var(--studio-ink)]">
                          Pro Color Controls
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
                            className="w-full accent-[var(--studio-accent)] h-1.5"
                          />
                        </label>
                      ))}
                    </section>
                    </>
                  )}

                  {/* RGB Tone Curves & Secondary Color Finish */}
                  {colorSubMenu === 'curves' && (
                    <VideoToneCurvesPanel
                      curves={toneCurves}
                      onChangeCurves={setToneCurves}
                      onNotify={showNotice}
                    />
                  )}

                  {/* 40 Cinema Color Grades (Dedicated LUTs sub-tab) */}
                  {colorSubMenu === 'luts' && (
                    <section className="space-y-2 p-2.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[11px] font-semibold text-[var(--studio-ink)]">
                          40 Cinema LUTs &amp; Grades
                        </h3>
                        <select
                          aria-label="Filter color grades"
                          value={colorCatFilter}
                          onChange={(e) => setColorCatFilter(e.target.value)}
                          className="px-1.5 py-0.5 text-[10.5px] rounded-[4px] bg-[var(--studio-elevated)] border border-[var(--studio-border)]"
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
                      <div className="grid grid-cols-2 gap-1.5">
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
                              className={`px-2 py-1.5 rounded-[4px] border text-left transition-colors ${
                                active
                                  ? 'bg-[var(--studio-accent)]/18 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
                              }`}
                            >
                              <div className="text-[10.5px] font-semibold truncate">{preset.name}</div>
                              <div className="text-[9.5px] font-mono text-[var(--studio-ink-muted)]">
                                {preset.category}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </>
              )}

              {/* TAB 3: TITLES, ESSENTIAL GRAPHICS & CINEMA FRAME GUIDES */}
              {activeTab === 'titles' && graphicsSubMenu === 'frame' && (
                <VideoCinemaFramePanel
                  settings={cinemaFrameOverlay}
                  onChange={setCinemaFrameOverlay}
                />
              )}
              {activeTab === 'titles' && graphicsSubMenu === 'titles' && (
                <>
                  <VideoEssentialGraphicsPanel
                    onApplyTemplate={(tpl) => {
                      setTitleOverlay((prev) => ({
                        ...prev,
                        ...tpl.patch,
                      }));
                      showNotice(`Applied graphic template: ${tpl.label}`);
                    }}
                  />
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
                        Transition Duration · {(selectedClip?.transitionDurationSec ?? 0.85).toFixed(2)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={TRANSITION_DURATION_MIN_SEC}
                      max={TRANSITION_DURATION_MAX_SEC}
                      step={TRANSITION_DURATION_STEP_SEC}
                      aria-label="Transition Duration"
                      value={selectedClip?.transitionDurationSec ?? 0.85}
                      onChange={(e) =>
                        updateSelectedClip((c) => ({
                          ...c,
                          transitionDurationSec: clampTransitionDurationSec(Number(e.target.value)),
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

              {/* Pro FX Library moved cleanly under Effects -> Library */}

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

                    {/* Multi-Track Audio Export Mix Mode */}
                    {activeFormatSpec.supportsAudio && (
                      <div
                        data-testid="video-editor-audio-mix-mode"
                        className="pt-2 mt-1 border-t border-[var(--studio-border)] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
                            Audio Tracks Export Mix
                          </span>
                          <span className="font-mono text-[9.5px] text-emerald-300">
                            {audioClips.length > 0
                              ? `${audioClips.length} added clip${audioClips.length === 1 ? '' : 's'}`
                              : 'A1 + A2/A3+'}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'mix', label: 'Original + Added' },
                              { id: 'added-only', label: 'Added Only' },
                              { id: 'original-only', label: 'Original Only' },
                            ] as Array<{ id: VideoExportAudioMixMode; label: string }>
                          ).map((modeOpt) => {
                            const active = (exportOptions.audioMixMode ?? 'mix') === modeOpt.id;
                            return (
                              <button
                                key={modeOpt.id}
                                type="button"
                                data-testid={`video-editor-audio-mix-${modeOpt.id}`}
                                aria-pressed={active}
                                onClick={() =>
                                  setExportOptions((prev) => ({
                                    ...prev,
                                    audioMixMode: modeOpt.id,
                                  }))
                                }
                                className={`py-1 px-1.5 rounded-[3px] border text-[9.5px] font-semibold transition-colors ${
                                  active
                                    ? 'bg-emerald-500/20 border-emerald-400/75 text-emerald-200'
                                    : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                                }`}
                              >
                                {modeOpt.label}
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[9.5px] text-[var(--studio-ink-muted)] leading-snug">
                          {(exportOptions.audioMixMode ?? 'mix') === 'mix'
                            ? 'Mixes original video sound (A1) together with all trimmed A2/A3+ audio clips.'
                            : (exportOptions.audioMixMode ?? 'mix') === 'added-only'
                              ? 'Mutes original camera sound and exports only your A2/A3+ timeline audio lanes.'
                              : 'Exports only the original video sound and ignores added A2/A3+ lanes.'}
                        </p>
                      </div>
                    )}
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

                  {/* Live Direct Export ETA & Details Telemetry Strip */}
                  {isExporting && (
                    <div
                      data-testid="video-editor-direct-export-monitor"
                      className="rounded-[4px] border border-[var(--studio-border)] bg-[#070a10] p-2.5 space-y-2"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[9.5px] font-mono uppercase tracking-wider text-[#8d96aa]">
                          Est. Remaining
                        </span>
                        <span className="text-xs font-mono tabular-nums font-semibold text-[#00d8ff]">
                          {directExportStatus
                            ? `${directExportStatus.progressPct.toFixed(1)}%`
                            : 'Starting…'}
                        </span>
                      </div>
                      <div className="text-lg font-mono tabular-nums font-semibold text-[#f5f5f8] leading-none">
                        {formatEtaRemaining(directExportStatus?.etaSec ?? null)}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#2d8ceb] to-[#00d8ff] transition-[width] duration-300"
                          style={{
                            width: `${Math.max(4, Math.min(100, directExportStatus?.progressPct ?? 6))}%`,
                          }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] font-mono tabular-nums text-[#9aa3b5] pt-0.5 border-t border-[rgba(234,241,255,0.08)]">
                        <span>
                          Elapsed:{' '}
                          <strong className="text-[#e6ecf8]">
                            {formatElapsedClock(directExportStatus?.elapsedSec ?? 0)}
                          </strong>
                        </span>
                        <span className="text-right">
                          Speed:{' '}
                          <strong className="text-[#00d8ff]">
                            {directExportStatus && directExportStatus.speedX > 0
                              ? `${directExportStatus.speedX.toFixed(1)}×`
                              : '—'}
                          </strong>
                        </span>
                        <span>
                          Frames:{' '}
                          <strong className="text-[#e6ecf8]">
                            {directExportStatus
                              ? `${directExportStatus.framesRendered.toLocaleString()}/${directExportStatus.totalFrames.toLocaleString()}`
                              : '—'}
                          </strong>
                        </span>
                        <span className="text-right">
                          Bitrate:{' '}
                          <strong className="text-[#e6ecf8]">
                            {formatBitrateKbps(directExportStatus?.bitrateKbps ?? null)}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[10px] text-[#8d96aa] truncate">
                          {directExportStatus?.statusMessage || exportProgressLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCancelDirectExport()}
                          className="text-[10px] font-medium text-red-300 hover:text-red-200 shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Primary Render CTA: Open in Export Media Studio (100% GPU Hardware Encoding) */}
                  <button
                    type="button"
                    data-testid="video-editor-render-btn"
                    disabled={isExporting}
                    onClick={() =>
                      onSendToExportMediaStudio
                        ? handleOpenInExportMediaStudio()
                        : void handleRealMultiFormatExport()
                    }
                    className="w-full py-2.5 px-3 rounded-[3px] bg-[#2d8ceb] hover:bg-[#419bf5] disabled:opacity-50 text-white text-[11.5px] font-semibold flex items-center justify-center gap-2 transition-colors"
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
                          {onSendToExportMediaStudio
                            ? `Open in Export Studio (GPU ${activeFormatSpec.shortLabel})`
                            : `Render & Download ${activeFormatSpec.shortLabel} (.${activeFormatSpec.extension.toUpperCase()})`}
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
                </>
              )}
            </div>
          </aside>
        </div>
      </div>

      <input
        ref={projectFileInputRef}
        type="file"
        accept=".trgvc,.json"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          e.currentTarget.value = '';
          void handleProjectFileChosen(picked);
        }}
      />

      <MediaRelinkModal
        isOpen={Boolean(pendingRelinkState)}
        projectTitle={pendingRelinkState?.project.sequenceName ?? 'Sequence 01'}
        missingItems={pendingRelinkState?.missing ?? []}
        onCancel={() => setPendingRelinkState(null)}
        onApplyRelink={(relinkedFilesByIndex) => {
          if (pendingRelinkState) {
            applyParsedTrgvcProject(pendingRelinkState.project, relinkedFilesByIndex);
          }
          setPendingRelinkState(null);
        }}
      />
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AudioWaveform,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Cpu,
  Download,
  Film,
  FolderUp,
  HeartPulse,
  Palette,
  Scissors,
  Search,
  Share2,
  Sliders,
  Sparkles,
  Type,
  Upload,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { StudioMega400Panel } from './StudioMega400Panel';
import { StudioBatchExportPanel } from './StudioBatchExportPanel';
import { useBatchExportQueue, type BatchExportController } from '../hooks/useBatchExportQueue';
import type {
  AudioChannelModeId,
  AudioFadeCurveId,
  LyricCue,
  PalettePreset,
  TimelineMarker,
  VisualizerConfig,
} from '../types';
import type { DetectedMusicalKey } from '../utils/bpmAnalyzer';
import {
  AUDIO_EQ_SIGNATURE_PRESETS,
  COLOR_GRADE_LUTS,
  SOCIAL_PLATFORM_PRESETS,
  addLineBreaksEveryNWords,
  adjustPaletteBrightness,
  adjustPaletteSaturation,
  applyAudioEqSignature,
  applyColorGradeLut,
  applySocialPlatformPreset,
  buildAtmospherePatch,
  buildBeatFadePresetPatch,
  buildCameraRigPatch,
  buildFadeInOutPatch,
  buildFfmpegCommandPreview,
  buildMonochromePalette,
  buildProjectHealthChecklist,
  buildSocialCaptionPack,
  buildTriadicCinemaPalette,
  censorExplicitLyrics,
  closeTinyCueGaps,
  computeAspectDimensions,
  computeAutoGainCompensationDb,
  computeBpmDelayMs,
  computeContrastRatio,
  computeDynamicRangeStats,
  computeEstimatedUploadTimeSec,
  computeFrameCountExact,
  computeHarmonicCompatibleKeys,
  computeMarkerSections,
  computeRecommendedBitrateMbps,
  computeSyllablePacingReport,
  deduplicateMarkers,
  detectLyricLanguageHeuristic,
  distributeCuesEvenly,
  estimateExportFileSizeMb,
  estimateRenderWallTimeSec,
  estimateTrackStructureMarkers,
  exportMarkersAsAudacityLabels,
  exportMarkersAsEdl,
  exportPaletteAsCssVariables,
  exportPaletteAsJson,
  extractChorusCandidates,
  findAndReplaceInCues,
  formatAssSubtitles,
  formatCsvLyrics,
  formatFileSizeHuman,
  formatJsonLyrics,
  generateBarMarkers,
  generateMarkersFromLyrics,
  insertLeadInGap,
  matchLyricsToVisualizerContrast,
  parseSrtSubtitles,
  parseWebVtt,
  quantizeCuesToSubdivision,
  shiftAllMarkers,
  shiftPaletteHue,
  stripPunctuationFromCues,
  suggestTrimLoopForBars,
  warmOrCoolPalette,
  buildColorblindSafePalette,
  computeColorTemperatureK,
  type AtmosphereMoodId,
  type BeatFadePresetId,
  type CameraRigId,
  type NoteDivision,
} from '../utils/studioProSuite';

import { buildFfmpegAudioMasterFilter, normalizeAudioMaster } from '../utils/audioMaster';
import {
  applyProAudioMasteringPreset,
  applyProVideoOpticsProfile,
  applyVideoDeliveryProfile,
  buildAdvancedAudioFfmpegCommand,
  buildAutoMasterForStandard,
  buildVideoOptimizationFfmpegFlags,
  computeBitDepthDynamicRangeDb,
  computeBitrateForTargetFileSizeMb,
  computeBpmReverbTable,
  computeNyquistFrequencyHz,
  computeSafeZoneOverlayRect,
  computeShutterAngleBlurIntensity,
  computeSmpteTimecode,
  computeTempoStretchRatio,
  detectSilenceAndTrimPoints,
  estimateAudioFileSizeMb,
  estimateSnrAndNoiseFloorDb,
  evaluateLoudnessCompliance,
  findPeakEnergyHookWindow,
  frequencyHzToMusicalNote,
  LOUDNESS_STANDARDS,
  planBatchMultiPlatformExport,
  planHardwareEncodingOptimization,
  PRO_AUDIO_MASTERING_PRESETS,
  PRO_VIDEO_OPTICS_PROFILES,
  VIDEO_DELIVERY_PROFILES,
  type AudioMasteringCategory,
  type ChromaSubsamplingId,
  type VideoColorDepthBits,
  type VideoColorSpaceId,
  type VideoDeliveryCategory,
  type VideoOpticsCategory,
  type VideoRateControlId,
} from '../utils/audioVideoProEngine';

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export type StudioProToolsTab =
  | 'mega400'
  | 'batch'
  | 'color'
  | 'social'
  | 'lyrics'
  | 'audio'
  | 'video'
  | 'timeline';

interface StudioProToolsModalProps {
  isOpen: boolean;
  initialTab?: StudioProToolsTab;
  onClose: () => void;
  config: VisualizerConfig;
  activePalette: PalettePreset;
  cues: LyricCue[];
  markers: TimelineMarker[];
  waveformPeaks: number[];
  durationSec: number;
  currentTime: number;
  effectiveBpm: number;
  hasAudio: boolean;
  detectedKey: DetectedMusicalKey | null;
  backgroundImage?: HTMLImageElement | null;
  batchExport?: BatchExportController;
  onPatchConfig: (patch: Partial<VisualizerConfig>) => void;
  onUpdateCues: (nextCues: LyricCue[]) => void;
  onUpdateMarkers: (nextMarkers: TimelineMarker[]) => void;
  onSeek: (timeSec: number) => void;
  onTriggerUploadAudio: () => void;
  onAutoFixLyricsOverlaps: () => void;
  onReleaseRendererBuffers?: () => void;
  onNotify: (message: string) => void;
}

const NOTE_DIVISIONS: readonly NoteDivision[] = ['1/1', '1/2', '1/4', '1/8', '1/8d', '1/4t', '1/16'];

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function StudioProToolsModal({
  isOpen,
  initialTab = 'mega400',
  onClose,
  config,
  activePalette,
  cues,
  markers,
  waveformPeaks,
  durationSec,
  currentTime,
  effectiveBpm,
  hasAudio,
  detectedKey,
  backgroundImage = null,
  batchExport,
  onPatchConfig,
  onUpdateCues,
  onUpdateMarkers,
  onSeek,
  onTriggerUploadAudio,
  onAutoFixLyricsOverlaps,
  onReleaseRendererBuffers,
  onNotify,
}: StudioProToolsModalProps) {
  const [activeTab, setActiveTab] = useState<StudioProToolsTab>(initialTab);
  const fallbackBatchExport = useBatchExportQueue({
    backgroundImage,
    defaultArtistName: config.artistName || 'TRGVC',
    onNotify,
  });
  const activeBatchExport = batchExport ?? fallbackBatchExport;
  const [codec, setCodec] = useState<'h264' | 'hevc' | 'vp9'>('h264');
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [camelotInput, setCamelotInput] = useState('8A');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const subtitleFileRef = useRef<HTMLInputElement | null>(null);

  // Audio Pro Lab state
  const [audioCatFilter, setAudioCatFilter] = useState<'all' | AudioMasteringCategory>('all');
  const [audioSearch, setAudioSearch] = useState('');
  const [loudnessStdId, setLoudnessStdId] = useState('spotify');
  const [pitchFreqHz, setPitchFreqHz] = useState(440);
  const [a4TuningHz, setA4TuningHz] = useState<432 | 440 | 442>(440);
  const [targetTempoBpm, setTargetTempoBpm] = useState(128);
  const [audioSampleRate, setAudioSampleRate] = useState<44100 | 48000 | 96000>(48000);
  const [audioBitDepth, setAudioBitDepth] = useState<16 | 24 | 32>(24);
  const [audioDither, setAudioDither] = useState<'none' | 'triangular' | 'shibata'>('triangular');

  // Video Pro Lab state
  const [videoOpticsCat, setVideoOpticsCat] = useState<'all' | VideoOpticsCategory>('all');
  const [videoOpticsSearch, setVideoOpticsSearch] = useState('');
  const [videoDeliveryCat, setVideoDeliveryCat] = useState<'all' | VideoDeliveryCategory>('all');
  const [targetFileMb, setTargetFileMb] = useState(10);
  const [targetAudioKbps, setTargetAudioKbps] = useState(192);
  const [videoColorDepth, setVideoColorDepth] = useState<VideoColorDepthBits>(10);
  const [videoChroma, setVideoChroma] = useState<ChromaSubsamplingId>('4:2:0');
  const [videoColorSpace, setVideoColorSpace] = useState<VideoColorSpaceId>('bt709');
  const [videoRateControl, setVideoRateControl] = useState<VideoRateControlId>('crf');
  const [videoDeband, setVideoDeband] = useState(true);
  const [videoSharpen, setVideoSharpen] = useState(false);
  const [videoFastStart, setVideoFastStart] = useState(true);
  const [videoGopTarget, setVideoGopTarget] = useState<'streaming' | 'nle-edit' | 'low-latency' | 'intra-only'>('streaming');
  const [dropFrameTc, setDropFrameTc] = useState(false);
  const [safeZonePlatform, setSafeZonePlatform] = useState<'broadcast-title' | 'broadcast-action' | 'tiktok-ui' | 'reels-ui' | 'shorts-ui'>('tiktok-ui');
  const [batchProfileIds, setBatchProfileIds] = useState<string[]>(['yt-4k60', 'tiktok-hd60', 'ig-square']);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const dims = useMemo(
    () => computeAspectDimensions(config.aspectRatio, config.exportResolution),
    [config.aspectRatio, config.exportResolution]
  );

  const contrastRatio = useMemo(
    () => computeContrastRatio(activePalette.background, activePalette.text),
    [activePalette.background, activePalette.text]
  );

  const colorTempK = useMemo(
    () => computeColorTemperatureK(activePalette.primary),
    [activePalette.primary]
  );

  const pacingReport = useMemo(() => computeSyllablePacingReport(cues), [cues]);
  const chorusHooks = useMemo(() => extractChorusCandidates(cues), [cues]);
  const detectedLang = useMemo(() => detectLyricLanguageHeuristic(cues), [cues]);
  const dynamicStats = useMemo(() => computeDynamicRangeStats(waveformPeaks), [waveformPeaks]);
  const autoGainDb = useMemo(() => computeAutoGainCompensationDb(waveformPeaks), [waveformPeaks]);
  const harmonicKeys = useMemo(() => computeHarmonicCompatibleKeys(camelotInput), [camelotInput]);
  const markerSections = useMemo(
    () => computeMarkerSections(markers, durationSec),
    [markers, durationSec]
  );

  const healthChecks = useMemo(
    () =>
      buildProjectHealthChecklist({
        hasAudio,
        durationSec,
        cues,
        markers,
        activePalette,
        exportResolution: config.exportResolution,
        exportSafeMode: Boolean(config.exportSafeMode),
      }),
    [hasAudio, durationSec, cues, markers, activePalette, config.exportResolution, config.exportSafeMode]
  );

  const bitrateMbps = useMemo(
    () => computeRecommendedBitrateMbps(dims.width, dims.height, config.exportFps, codec),
    [dims.width, dims.height, config.exportFps, codec]
  );
  const estFileMb = useMemo(
    () => estimateExportFileSizeMb(dims.width, dims.height, config.exportFps, durationSec || 60, codec, 320),
    [dims.width, dims.height, config.exportFps, durationSec, codec]
  );
  const estWallSec = useMemo(
    () =>
      estimateRenderWallTimeSec(
        dims.width,
        dims.height,
        config.exportFps,
        durationSec || 60,
        config.gpuPerformanceProfile ?? 'balanced',
        Boolean(config.exportSafeMode)
      ),
    [dims.width, dims.height, config.exportFps, durationSec, config.gpuPerformanceProfile, config.exportSafeMode]
  );
  const exactFrames = useMemo(
    () => computeFrameCountExact(durationSec || 60, config.exportFps),
    [durationSec, config.exportFps]
  );
  const uploadSec = useMemo(() => computeEstimatedUploadTimeSec(estFileMb, 25), [estFileMb]);

  const socialPack = useMemo(
    () =>
      buildSocialCaptionPack({
        trackTitle: config.trackTitle,
        artistName: config.artistName,
        bpm: effectiveBpm,
        musicalKey: detectedKey?.label,
        markers,
        cues,
      }),
    [config.trackTitle, config.artistName, effectiveBpm, detectedKey, markers, cues]
  );

  const ffmpegCmd = useMemo(
    () =>
      buildFfmpegCommandPreview({
        width: dims.width,
        height: dims.height,
        fps: config.exportFps,
        codec,
        audioKbps: 320,
        outputFilename: `${(config.trackTitle || 'vexora-master').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mp4`,
      }),
    [dims.width, dims.height, config.exportFps, codec, config.trackTitle]
  );

  // Audio Pro Lab computed values
  const filteredAudioPresets = useMemo(() => {
    const q = audioSearch.trim().toLowerCase();
    return PRO_AUDIO_MASTERING_PRESETS.filter((p) => {
      if (audioCatFilter !== 'all' && p.category !== audioCatFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [audioCatFilter, audioSearch]);

  const loudnessReport = useMemo(
    () => evaluateLoudnessCompliance(waveformPeaks, config.audioMaster, loudnessStdId),
    [waveformPeaks, config.audioMaster, loudnessStdId]
  );

  const snrAudit = useMemo(() => estimateSnrAndNoiseFloorDb(waveformPeaks), [waveformPeaks]);
  const reverbTable = useMemo(() => computeBpmReverbTable(effectiveBpm), [effectiveBpm]);
  const noteCalc = useMemo(
    () => frequencyHzToMusicalNote(pitchFreqHz, a4TuningHz),
    [pitchFreqHz, a4TuningHz]
  );
  const tempoRatio = useMemo(
    () => computeTempoStretchRatio(effectiveBpm || 120, targetTempoBpm),
    [effectiveBpm, targetTempoBpm]
  );
  const silenceTrimSuggestion = useMemo(
    () => detectSilenceAndTrimPoints(waveformPeaks, durationSec || 60),
    [waveformPeaks, durationSec]
  );
  const proAudioFfmpegCmd = useMemo(() => {
    const chain = buildFfmpegAudioMasterFilter(config.audioMaster, durationSec || 60);
    return buildAdvancedAudioFfmpegCommand({
      inputFile: 'input_master.wav',
      outputFile: `${(config.trackTitle || 'vexora-audio').toLowerCase().replace(/[^a-z0-9]+/g, '-')}_${audioSampleRate / 1000}k_${audioBitDepth}bit.wav`,
      sampleRateHz: audioSampleRate,
      bitDepth: audioBitDepth,
      ditherMethod: audioDither,
      speedRatio: 1,
      filterChain: chain,
      title: config.trackTitle,
      artist: config.artistName,
      bpm: effectiveBpm,
    });
  }, [config.audioMaster, config.trackTitle, config.artistName, durationSec, audioSampleRate, audioBitDepth, audioDither, effectiveBpm]);

  // Video Pro Lab computed values
  const filteredVideoOptics = useMemo(() => {
    const q = videoOpticsSearch.trim().toLowerCase();
    return PRO_VIDEO_OPTICS_PROFILES.filter((p) => {
      if (videoOpticsCat !== 'all' && p.category !== videoOpticsCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [videoOpticsCat, videoOpticsSearch]);

  const filteredDeliveryProfiles = useMemo(
    () =>
      VIDEO_DELIVERY_PROFILES.filter(
        (p) => videoDeliveryCat === 'all' || p.category === videoDeliveryCat
      ),
    [videoDeliveryCat]
  );

  const targetSizePlan = useMemo(
    () =>
      computeBitrateForTargetFileSizeMb(
        targetFileMb,
        durationSec > 0 ? durationSec : 60,
        targetAudioKbps
      ),
    [targetFileMb, durationSec, targetAudioKbps]
  );

  const videoOptFlags = useMemo(
    () =>
      buildVideoOptimizationFfmpegFlags({
        codec,
        width: dims.width,
        height: dims.height,
        fps: config.exportFps,
        bitrateMbps,
        rateControl: videoRateControl,
        colorDepth: videoColorDepth,
        chroma: videoChroma,
        colorSpace: videoColorSpace,
        deband: videoDeband,
        sharpen: videoSharpen,
        fastStart: videoFastStart,
        gopTarget: videoGopTarget,
      }),
    [
      codec,
      dims.width,
      dims.height,
      config.exportFps,
      bitrateMbps,
      videoRateControl,
      videoColorDepth,
      videoChroma,
      videoColorSpace,
      videoDeband,
      videoSharpen,
      videoFastStart,
      videoGopTarget,
    ]
  );

  const hwOptPlan = useMemo(
    () =>
      planHardwareEncodingOptimization({
        width: dims.width,
        height: dims.height,
        fps: config.exportFps,
        cpuCores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8,
        hasWebCodecs: typeof window !== 'undefined' && 'VideoEncoder' in window,
        hasServerGpu: config.exportGpuAcceleration,
        darkBackground: true,
        colorDepth: videoColorDepth,
      }),
    [dims.width, dims.height, config.exportFps, config.exportGpuAcceleration, videoColorDepth]
  );

  const safeZoneRect = useMemo(
    () => computeSafeZoneOverlayRect(dims.width, dims.height, safeZonePlatform),
    [dims.width, dims.height, safeZonePlatform]
  );

  const batchPlan = useMemo(
    () => planBatchMultiPlatformExport(durationSec > 0 ? durationSec : 60, batchProfileIds),
    [durationSec, batchProfileIds]
  );

  if (!isOpen) return null;

  const copyText = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify(`Copied ${label} to clipboard`);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      onNotify(`Could not access clipboard for ${label}`);
    }
  };

  const applyCustomPalette = (next: PalettePreset, label: string) => {
    onPatchConfig({ syncWithAlbumArt: false, customPalette: next });
    onNotify(label);
  };

  const batchQueueCount = activeBatchExport.summary.total;
  const batchTabLabel =
    batchQueueCount > 0 ? `Batch Export (${batchQueueCount})` : 'Batch Export';

  const tabs: ReadonlyArray<{ id: StudioProToolsTab; label: string; icon: typeof Palette }> = [
    { id: 'mega400', label: '400+ Suite & Optimize', icon: Zap },
    { id: 'batch', label: batchTabLabel, icon: FolderUp },
    { id: 'audio', label: 'Audio Mastering Lab', icon: Sliders },
    { id: 'video', label: 'Video & Encoding Lab', icon: Video },
    { id: 'color', label: 'Color & LUTs', icon: Palette },
    { id: 'social', label: 'Social & Delivery', icon: Share2 },
    { id: 'lyrics', label: 'Lyrics Pro', icon: Type },
    { id: 'timeline', label: 'Timeline & Health', icon: HeartPulse },
  ];

  const cardClass =
    'rounded-xl bg-[var(--studio-elevated)]/70 border border-[var(--studio-border)] p-4';
  const btnClass =
    'px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] transition-colors';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="VEXORA Studio Pro Workbench"
      data-testid="studio-pro-tools-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[86vh] rounded-2xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[var(--studio-border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--studio-ink)] truncate">
              Studio Pro Workbench
            </h2>
            <span className="hidden sm:inline font-mono text-[11px] text-[var(--studio-ink-muted)] tabular-nums">
              · {dims.width}×{dims.height} · {Math.round(effectiveBpm)} BPM · {cues.length} cues
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pro Workbench"
            data-testid="close-pro-tools-btn"
            className="p-1.5 rounded-lg text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-elevated)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Studio Pro Workbench sections"
          className="px-4 py-2 border-b border-[var(--studio-border)] bg-[var(--studio-bg)]/45 flex items-center gap-1 overflow-x-auto studio-scroll"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`pro-tools-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--studio-elevated)] text-[var(--studio-accent)] border border-[var(--studio-border-strong)]'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-4">
          {/* TAB 0: 400+ STUDIO SUITE & OPTIMIZATION ENGINE */}
          {activeTab === 'mega400' && (
            <StudioMega400Panel
              config={config}
              activePalette={activePalette}
              cues={cues}
              markers={markers}
              durationSec={durationSec}
              currentTime={currentTime}
              effectiveBpm={effectiveBpm}
              onPatchConfig={onPatchConfig}
              onUpdateCues={onUpdateCues}
              onUpdateMarkers={onUpdateMarkers}
              onSeek={onSeek}
              onReleaseRendererBuffers={onReleaseRendererBuffers}
              onNotify={onNotify}
            />
          )}

          {/* TAB 0.5: BATCH EXPORT FOLDER QUEUE */}
          {activeTab === 'batch' && (
            <StudioBatchExportPanel
              config={config}
              activePalette={activePalette}
              controller={activeBatchExport}
              onNotify={onNotify}
            />
          )}

          {/* TAB 1: COLOR & LUTs */}
          {activeTab === 'color' && (
            <div className="space-y-4" data-testid="pro-tools-panel-color">
              <div className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)]">
                      Cinema Color Grade LUTs
                    </h3>
                    <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
                      One-click film color grade with matching palette, saturation, vignette, and letterbox.
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[var(--studio-ink-muted)] tabular-nums">
                    Contrast {contrastRatio}:1 · Accent {colorTempK}K
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {COLOR_GRADE_LUTS.map((lut) => (
                    <button
                      key={lut.id}
                      type="button"
                      data-testid={`apply-lut-${lut.id}`}
                      onClick={() => {
                        const patch = applyColorGradeLut(config, lut.id);
                        if (patch) {
                          onPatchConfig(patch);
                          onNotify(`Applied ${lut.name} LUT`);
                        }
                      }}
                      className="text-left p-2.5 rounded-lg bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/60 transition-colors flex flex-col gap-2"
                    >
                      <div className="flex items-center gap-1 h-2.5 w-full rounded overflow-hidden">
                        <span className="flex-1 h-full" style={{ backgroundColor: lut.palette.background }} />
                        <span className="flex-1 h-full" style={{ backgroundColor: lut.palette.surface }} />
                        <span className="flex-1 h-full" style={{ backgroundColor: lut.palette.primary }} />
                        <span className="flex-1 h-full" style={{ backgroundColor: lut.palette.secondary }} />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-[var(--studio-ink)]">{lut.name}</div>
                        <div className="text-[11px] text-[var(--studio-ink-muted)] line-clamp-2 mt-0.5">
                          {lut.description}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                    Live Palette Grading &amp; Harmony
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="palette-hue-minus"
                      onClick={() => applyCustomPalette(shiftPaletteHue(activePalette, -30), 'Shifted palette hue -30°')}
                      className={btnClass}
                    >
                      Hue -30°
                    </button>
                    <button
                      type="button"
                      data-testid="palette-hue-plus"
                      onClick={() => applyCustomPalette(shiftPaletteHue(activePalette, 30), 'Shifted palette hue +30°')}
                      className={btnClass}
                    >
                      Hue +30°
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(shiftPaletteHue(activePalette, 180), 'Inverted palette complement')}
                      className={btnClass}
                    >
                      Complement 180°
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(adjustPaletteSaturation(activePalette, 1.22), 'Boosted saturation +22%')}
                      className={btnClass}
                    >
                      Vivid +22%
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(adjustPaletteSaturation(activePalette, 0.72), 'Muted saturation -28%')}
                      className={btnClass}
                    >
                      Pastel Mute
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(warmOrCoolPalette(activePalette, 0.7), 'Warmed studio palette')}
                      className={btnClass}
                    >
                      Warm Grade
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(warmOrCoolPalette(activePalette, -0.7), 'Cooled studio palette')}
                      className={btnClass}
                    >
                      Cool Grade
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(adjustPaletteBrightness(activePalette, 6), 'Lifted studio brightness')}
                      className={btnClass}
                    >
                      Lift +6L
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(buildMonochromePalette(activePalette.primary), 'Built monochrome palette')}
                      className={btnClass}
                    >
                      Monochrome Harmony
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(buildTriadicCinemaPalette(activePalette.primary), 'Built triadic cinema palette')}
                      className={btnClass}
                    >
                      Triadic Harmony
                    </button>
                  </div>
                </div>

                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                    Accessible Palettes &amp; Token Export
                  </h3>
                  <div className="flex flex-wrap gap-2 mb-3">
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(buildColorblindSafePalette('deuteranopia'), 'Applied Deuteranopia-safe palette')}
                      className={btnClass}
                    >
                      Deuteranopia Safe
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(buildColorblindSafePalette('protanopia'), 'Applied Protanopia-safe palette')}
                      className={btnClass}
                    >
                      Protanopia Safe
                    </button>
                    <button
                      type="button"
                      onClick={() => applyCustomPalette(buildColorblindSafePalette('tritanopia'), 'Applied Tritanopia-safe palette')}
                      className={btnClass}
                    >
                      Tritanopia Safe
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPatchConfig(matchLyricsToVisualizerContrast(config, activePalette));
                        onNotify('Optimized lyric weight & shadow for palette contrast');
                      }}
                      className={btnClass}
                    >
                      Auto-Balance Lyric Contrast
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      onClick={() => copyText('css', exportPaletteAsCssVariables(activePalette), 'CSS variables')}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      {copiedId === 'css' ? <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy CSS Tokens</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText('json-pal', exportPaletteAsJson(activePalette), 'Palette JSON')}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      {copiedId === 'json-pal' ? <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy Palette JSON</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SOCIAL & DELIVERY */}
          {activeTab === 'social' && (
            <div className="space-y-4" data-testid="pro-tools-panel-social">
              <div className={cardClass}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-1">
                  One-Click Social &amp; Broadcast Formats
                </h3>
                <p className="text-xs text-[var(--studio-ink-muted)] mb-3">
                  Instantly switches aspect ratio, export resolution, FPS, letterbox matte, and lyric safe-zone position.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {SOCIAL_PLATFORM_PRESETS.map((preset) => {
                    const isMatch =
                      config.aspectRatio === preset.aspectRatio &&
                      config.exportResolution === preset.exportResolution &&
                      config.exportFps === preset.exportFps;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`social-preset-${preset.id}`}
                        onClick={() => {
                          const patch = applySocialPlatformPreset(config, preset.id);
                          if (patch) {
                            onPatchConfig(patch);
                            onNotify(`Switched stage to ${preset.name} (${preset.aspectRatio})`);
                          }
                        }}
                        className={`text-left p-3 rounded-lg border transition-colors ${
                          isMatch
                            ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)] text-[var(--studio-ink)]'
                            : 'bg-[var(--studio-panel)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-[var(--studio-ink-secondary)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--studio-ink)]">{preset.name}</div>
                        <div className="text-[11px] font-mono text-[var(--studio-ink-muted)] mt-1 tabular-nums">
                          {preset.summary}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cardClass}>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)]">
                      Export Bitrate &amp; Size Estimator
                    </h3>
                    <div className="inline-flex rounded-lg border border-[var(--studio-border)] overflow-hidden">
                      {(['h264', 'hevc', 'vp9'] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setCodec(c)}
                          className={`px-2 py-0.5 text-[10px] font-mono uppercase ${
                            codec === c
                              ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] font-semibold'
                              : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)]'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Output Frame</div>
                      <div className="text-sm font-semibold text-[var(--studio-ink)]">
                        {dims.width}×{dims.height} @ {config.exportFps}fps
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Target Video Bitrate</div>
                      <div className="text-sm font-semibold text-[var(--studio-accent)]">{bitrateMbps} Mbps</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Est. File Size</div>
                      <div className="text-sm font-semibold text-[var(--studio-ink)]">{formatFileSizeHuman(estFileMb)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Total Frames</div>
                      <div className="text-sm font-semibold text-[var(--studio-ink)]">{exactFrames.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Est. Render Time</div>
                      <div className="text-sm font-semibold text-[var(--studio-ink)]">~{formatTime(estWallSec)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Upload (25 Mbps)</div>
                      <div className="text-sm font-semibold text-[var(--studio-ink)]">~{formatTime(uploadSec)}</div>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      onClick={() => copyText('ffmpeg', ffmpegCmd, 'FFmpeg command')}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>Copy Reference FFmpeg CLI</span>
                    </button>
                  </div>
                </div>

                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-2">
                    Release Caption &amp; Chapters Pack
                  </h3>
                  <pre className="text-[11px] font-mono text-[var(--studio-ink-secondary)] bg-[var(--studio-panel)] border border-[var(--studio-border)] rounded-lg p-3 max-h-36 overflow-y-auto studio-scroll whitespace-pre-wrap">
                    {socialPack.youtubeDescription}
                  </pre>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => copyText('yt-desc', socialPack.youtubeDescription, 'YouTube description & chapters')}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      {copiedId === 'yt-desc' ? <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy YouTube Pack</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText('short-cap', socialPack.shortFormCaption, 'Shorts / Reels caption')}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      {copiedId === 'short-cap' ? <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy Reels/TikTok Caption</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LYRICS PRO */}
          {activeTab === 'lyrics' && (
            <div className="space-y-4" data-testid="pro-tools-panel-lyrics">
              <div className={cardClass}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                  Find &amp; Replace Across All Lyric Cues
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                    placeholder="Find text..."
                    data-testid="lyrics-find-input"
                    className="px-3 py-1.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
                  />
                  <input
                    type="text"
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    placeholder="Replace with..."
                    data-testid="lyrics-replace-input"
                    className="px-3 py-1.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
                  />
                  <button
                    type="button"
                    data-testid="lyrics-replace-apply-btn"
                    onClick={() => {
                      const result = findAndReplaceInCues(cues, findQuery, replaceQuery, {
                        caseSensitive,
                        wholeWord,
                      });
                      if (result.replacements > 0) {
                        onUpdateCues(result.cues);
                        onNotify(`Replaced ${result.replacements} occurrence${result.replacements > 1 ? 's' : ''} in lyrics`);
                      } else {
                        onNotify('No matching lyric text found');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors"
                  >
                    Replace All
                  </button>
                </div>
                <div className="flex items-center gap-4 mt-2.5 text-xs text-[var(--studio-ink-muted)]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={caseSensitive}
                      onChange={(e) => setCaseSensitive(e.target.checked)}
                    />
                    <span>Case sensitive</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wholeWord}
                      onChange={(e) => setWholeWord(e.target.checked)}
                    />
                    <span>Whole word only</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                    Batch Timing &amp; Clean-Version Processors
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="lyrics-censor-btn"
                      onClick={() => {
                        const res = censorExplicitLyrics(cues);
                        onUpdateCues(res.cues);
                        onNotify(
                          res.censoredCount > 0
                            ? `Censored ${res.censoredCount} explicit word${res.censoredCount > 1 ? 's' : ''}`
                            : 'Lyrics already radio-clean'
                        );
                      }}
                      className={btnClass}
                    >
                      Radio-Clean / Censor
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCues(stripPunctuationFromCues(cues));
                        onNotify('Stripped punctuation from all cues');
                      }}
                      className={btnClass}
                    >
                      Strip Punctuation
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCues(addLineBreaksEveryNWords(cues, 6));
                        onNotify('Wrapped long lines at 6 words');
                      }}
                      className={btnClass}
                    >
                      Wrap 6 Words/Line
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCues(quantizeCuesToSubdivision(cues, effectiveBpm, 2));
                        onNotify(`Quantized cues to 1/8 note grid (${Math.round(effectiveBpm)} BPM)`);
                      }}
                      className={btnClass}
                    >
                      Quantize 1/8 Beat
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCues(closeTinyCueGaps(cues, 0.35));
                        onNotify('Closed micro-gaps under 0.35s');
                      }}
                      className={btnClass}
                    >
                      Close Gaps &lt;0.35s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCues(insertLeadInGap(cues, 1.0));
                        onNotify('Inserted +1.0s intro lead-in');
                      }}
                      className={btnClass}
                    >
                      +1.0s Lead-In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCues(distributeCuesEvenly(cues, 0, durationSec > 0 ? durationSec : 30));
                        onNotify('Distributed cues evenly across timeline');
                      }}
                      className={btnClass}
                    >
                      Distribute Evenly
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-[var(--studio-border)]">
                    <input
                      ref={subtitleFileRef}
                      type="file"
                      accept=".vtt,.srt,text/vtt"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const text = await file.text();
                        const parsed = file.name.toLowerCase().endsWith('.srt')
                          ? parseSrtSubtitles(text)
                          : parseWebVtt(text);
                        if (parsed.length > 0) {
                          onUpdateCues(parsed);
                          onNotify(`Imported ${parsed.length} cues from ${file.name}`);
                        } else {
                          onNotify('No valid subtitle cues found in file');
                        }
                        e.currentTarget.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => subtitleFileRef.current?.click()}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import .VTT / .SRT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile(
                          `${(config.trackTitle || 'vexora-lyrics').replace(/\s+/g, '_')}.ass`,
                          formatAssSubtitles(cues, {
                            title: config.trackTitle,
                            width: dims.width,
                            height: dims.height,
                          })
                        );
                        onNotify('Exported SubStation Alpha (.ass)');
                      }}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .ASS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile(
                          `${(config.trackTitle || 'vexora-lyrics').replace(/\s+/g, '_')}.csv`,
                          formatCsvLyrics(cues),
                          'text/csv;charset=utf-8'
                        );
                        onNotify('Exported Lyrics Spreadsheet (.csv)');
                      }}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile(
                          `${(config.trackTitle || 'vexora-lyrics').replace(/\s+/g, '_')}.lyrics.json`,
                          formatJsonLyrics(cues, {
                            trackTitle: config.trackTitle,
                            artistName: config.artistName,
                            bpm: effectiveBpm,
                          }),
                          'application/json;charset=utf-8'
                        );
                        onNotify('Exported Structured Lyrics (.json)');
                      }}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .JSON</span>
                    </button>
                  </div>
                </div>

                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                    Syllable &amp; Broadcast Readability Audit
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Words / Syllables</div>
                      <div className="text-sm font-semibold text-[var(--studio-ink)]">
                        {pacingReport.totalWords} / {pacingReport.totalSyllables}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Avg Reading Speed</div>
                      <div className="text-sm font-semibold text-[var(--studio-accent)]">
                        {pacingReport.averageCharsPerSecond} cps · {pacingReport.averageSyllablesPerSecond} syl/s
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Broadcast Safe (&le;20 cps)</div>
                      <div className="text-sm font-semibold text-emerald-400">{pacingReport.broadcastSafePct}%</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Detected Language</div>
                      <div className="text-sm font-semibold text-[var(--studio-ink)]">{detectedLang}</div>
                    </div>
                  </div>
                  {chorusHooks.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-[var(--studio-border)]">
                      <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--studio-ink-muted)] mb-1.5">
                        Detected Repeated Hooks / Choruses
                      </div>
                      <div className="space-y-1 max-h-24 overflow-y-auto studio-scroll">
                        {chorusHooks.slice(0, 3).map((hook, i) => (
                          <div key={i} className="text-xs text-[var(--studio-ink-secondary)] flex items-center justify-between gap-2">
                            <span className="truncate">“{hook.text}”</span>
                            <span className="font-mono text-[10px] text-[var(--studio-ink-muted)] shrink-0">
                              ×{hook.occurrences}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: AUDIO MASTERING & DSP LAB */}
          {activeTab === 'audio' && (
            <div className="space-y-4" data-testid="pro-tools-panel-audio">
              {/* 32 Pro Audio Mastering Presets */}
              <div className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)]">
                      Audio Mastering &amp; Genre DSP Library ({PRO_AUDIO_MASTERING_PRESETS.length} Presets)
                    </h3>
                    <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
                      One-click multi-stage mastering chains wired directly into live playback &amp; FFmpeg export.
                    </p>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      type="text"
                      value={audioSearch}
                      onChange={(e) => setAudioSearch(e.target.value)}
                      placeholder="Filter mastering presets..."
                      data-testid="audio-preset-search"
                      className="pl-7 pr-2.5 py-1 rounded-md bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)] w-48"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {(['all', 'mastering', 'electronic', 'vocal', 'broadcast', 'analog', 'creative'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setAudioCatFilter(cat)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize border transition-colors ${
                        audioCatFilter === cat
                          ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] border-[var(--studio-accent)]'
                          : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] border-[var(--studio-border)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-56 overflow-y-auto studio-scroll pr-1">
                  {filteredAudioPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`apply-audio-master-${preset.id}`}
                      onClick={() => {
                        const patch = applyProAudioMasteringPreset(config, preset.id);
                        if (patch) {
                          onPatchConfig(patch);
                          onNotify(`Applied ${preset.name} (${preset.targetLufs} LUFS)`);
                        }
                      }}
                      className="text-left p-2.5 rounded-lg bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/60 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-[var(--studio-ink)] truncate">{preset.name}</span>
                        <span className="text-[10px] font-mono tabular-nums text-[var(--studio-accent)] shrink-0">
                          {preset.targetLufs} LU
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--studio-ink-muted)] mt-0.5 line-clamp-2">
                        {preset.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Loudness Compliance (20 Standards) + Extended Pro DSP Chain */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cardClass}>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)]">
                      Loudness Compliance ({LOUDNESS_STANDARDS.length} Standards)
                    </h3>
                    <span
                      data-testid="loudness-compliance-status"
                      className={`text-[10px] font-mono uppercase font-semibold ${
                        loudnessReport.status === 'compliant'
                          ? 'text-emerald-400'
                          : loudnessReport.status === 'clip-risk'
                            ? 'text-red-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {loudnessReport.status.replace('-', ' ')}
                    </span>
                  </div>
                  <select
                    data-testid="loudness-standard-select"
                    value={loudnessStdId}
                    onChange={(e) => setLoudnessStdId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] mb-3"
                  >
                    {LOUDNESS_STANDARDS.map((std) => (
                      <option key={std.id} value={std.id}>
                        {std.name} ({std.targetLufs} LUFS / {std.maxTruePeakDb} dBTP)
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums mb-2.5">
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Est. LUFS</div>
                      <div className="font-semibold text-[var(--studio-ink)]">{loudnessReport.estimatedLufs} LU</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">True Peak</div>
                      <div className="font-semibold text-[var(--studio-accent)]">{loudnessReport.estimatedTruePeakDb} dBTP</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Crest / DR</div>
                      <div className="font-semibold text-[var(--studio-ink)]" title={dynamicStats.classification}>
                        {dynamicStats.crestFactorDb}dB · DR{snrAudit.drScore}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-[var(--studio-ink-muted)] mb-3 leading-snug">
                    {loudnessReport.advice}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="loudness-auto-master-btn"
                      onClick={() => {
                        const patch = buildAutoMasterForStandard(config, loudnessStdId);
                        if (patch) {
                          onPatchConfig(patch);
                          onNotify(`Auto-mastered for ${loudnessReport.standard.name} (${loudnessReport.standard.targetLufs} LUFS)`);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors"
                    >
                      Auto-Master to {loudnessReport.standard.targetLufs} LUFS
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPatchConfig({
                          audioMaster: { ...config.audioMaster, bypass: false, volumeDb: autoGainDb },
                        });
                        onNotify(`Applied ${autoGainDb >= 0 ? '+' : ''}${autoGainDb} dB auto-gain`);
                      }}
                      className={btnClass}
                    >
                      Auto-Gain ({autoGainDb >= 0 ? '+' : ''}{autoGainDb} dB)
                    </button>
                  </div>
                </div>

                {/* Extended Pro Audio DSP Chain Controls */}
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                    Advanced FFmpeg DSP Chain Controls
                  </h3>
                  <div className="space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--studio-ink-muted)]">
                          <span>Stereo Width</span>
                          <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                            {config.audioMaster.stereoWidthPct ?? 100}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={200}
                          step={5}
                          value={config.audioMaster.stereoWidthPct ?? 100}
                          onChange={(e) =>
                            onPatchConfig({
                              audioMaster: normalizeAudioMaster(config.audioMaster, {
                                bypass: false,
                                stereoWidthPct: Number(e.target.value),
                              }),
                            })
                          }
                          className="w-full accent-[var(--studio-accent)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--studio-ink-muted)]">
                          <span>Analog Tape Drive</span>
                          <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                            {Math.round((config.audioMaster.tapeDrive ?? 0) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={Math.round((config.audioMaster.tapeDrive ?? 0) * 100)}
                          onChange={(e) =>
                            onPatchConfig({
                              audioMaster: normalizeAudioMaster(config.audioMaster, {
                                bypass: false,
                                tapeDrive: Number(e.target.value) / 100,
                              }),
                            })
                          }
                          className="w-full accent-[var(--studio-accent)]"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--studio-ink-muted)]">
                          <span>Vocal De-Esser</span>
                          <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                            {Math.round((config.audioMaster.deEsserAmount ?? 0) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={Math.round((config.audioMaster.deEsserAmount ?? 0) * 100)}
                          onChange={(e) =>
                            onPatchConfig({
                              audioMaster: normalizeAudioMaster(config.audioMaster, {
                                bypass: false,
                                deEsserAmount: Number(e.target.value) / 100,
                              }),
                            })
                          }
                          className="w-full accent-[var(--studio-accent)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between text-[11px] text-[var(--studio-ink-muted)]">
                          <span>Sub-Mono Xover</span>
                          <span className="font-mono tabular-nums text-[var(--studio-ink)]">
                            {config.audioMaster.monoSubHz ? `${config.audioMaster.monoSubHz} Hz` : 'Off'}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={200}
                          step={10}
                          value={config.audioMaster.monoSubHz ?? 0}
                          onChange={(e) =>
                            onPatchConfig({
                              audioMaster: normalizeAudioMaster(config.audioMaster, {
                                bypass: false,
                                monoSubHz: Number(e.target.value),
                              }),
                            })
                          }
                          className="w-full accent-[var(--studio-accent)]"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <select
                        aria-label="Channel Mode"
                        value={config.audioMaster.channelMode ?? 'stereo'}
                        onChange={(e) =>
                          onPatchConfig({
                            audioMaster: normalizeAudioMaster(config.audioMaster, {
                              bypass: false,
                              channelMode: e.target.value as AudioChannelModeId,
                            }),
                          })
                        }
                        className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[11px]"
                      >
                        <option value="stereo">Stereo</option>
                        <option value="mono">Mono Sum</option>
                        <option value="swap">Swap L/R</option>
                        <option value="mid-only">Mid Only</option>
                        <option value="side-only">Side Only</option>
                      </select>
                      <select
                        aria-label="Fade Curve"
                        value={config.audioMaster.fadeCurve ?? 'tri'}
                        onChange={(e) =>
                          onPatchConfig({
                            audioMaster: normalizeAudioMaster(config.audioMaster, {
                              fadeCurve: e.target.value as AudioFadeCurveId,
                            }),
                          })
                        }
                        className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[11px]"
                      >
                        <option value="tri">Fade: Linear</option>
                        <option value="qsin">Fade: Smooth Sine</option>
                        <option value="exp">Fade: Exponential</option>
                        <option value="log">Fade: Logarithmic</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          onPatchConfig({
                            audioMaster: normalizeAudioMaster(config.audioMaster, {
                              bypass: false,
                              phaseInvert: !config.audioMaster.phaseInvert,
                            }),
                          })
                        }
                        className={`px-2 py-1 rounded text-[11px] font-medium border ${
                          config.audioMaster.phaseInvert
                            ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] border-[var(--studio-accent)]'
                            : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] border-[var(--studio-border)]'
                        }`}
                      >
                        Phase {config.audioMaster.phaseInvert ? '180°' : '0°'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Smart Audio Trim, Peak Hook Extractor & Acoustic Calculators */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-2.5">
                    Smart Silence Trim &amp; Social Hook Extractor
                  </h3>
                  <div className="flex flex-wrap gap-2 mb-3">
                    <button
                      type="button"
                      data-testid="audio-auto-trim-silence-btn"
                      onClick={() => {
                        onPatchConfig({
                          audioTrim: {
                            startSec: silenceTrimSuggestion.startSec,
                            endSec: silenceTrimSuggestion.endSec,
                          },
                        });
                        onSeek(silenceTrimSuggestion.startSec);
                        onNotify(
                          `Trimmed dead silence (${formatTime(silenceTrimSuggestion.startSec)} – ${formatTime(silenceTrimSuggestion.endSec)})`
                        );
                      }}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      <Scissors className="w-3.5 h-3.5 text-[var(--studio-accent)]" />
                      <span>Auto-Trim Silence</span>
                    </button>
                    {([15, 30, 60] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        data-testid={`audio-extract-hook-${sec}s`}
                        onClick={() => {
                          const hook = findPeakEnergyHookWindow(
                            waveformPeaks,
                            durationSec > 0 ? durationSec : 60,
                            sec
                          );
                          onPatchConfig({ audioTrim: { startSec: hook.startSec, endSec: hook.endSec } });
                          onSeek(hook.startSec);
                          onNotify(
                            `Locked peak ${sec}s hook (${formatTime(hook.startSec)}–${formatTime(hook.endSec)}, energy ${hook.energyScore}%)`
                          );
                        }}
                        className={btnClass}
                      >
                        Peak {sec}s Hook
                      </button>
                    ))}
                    {([4, 8, 16] as const).map((bars) => (
                      <button
                        key={bars}
                        type="button"
                        onClick={() => {
                          const loop = suggestTrimLoopForBars(
                            currentTime,
                            effectiveBpm,
                            bars,
                            durationSec > 0 ? durationSec : 30
                          );
                          onPatchConfig({ audioTrim: { startSec: loop.startSec, endSec: loop.endSec } });
                          onNotify(`Trimmed ${bars}-bar loop (${formatTime(loop.startSec)} – ${formatTime(loop.endSec)})`);
                        }}
                        className={btnClass}
                      >
                        {bars} Bars
                      </button>
                    ))}
                  </div>
                  <div className="pt-2.5 border-t border-[var(--studio-border)] space-y-2">
                    <div className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)]">
                      BPM Reverb &amp; Delay Table ({Math.round(effectiveBpm)} BPM)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono tabular-nums">
                      {reverbTable.slice(0, 4).map((rv) => (
                        <div key={rv.space} className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)]">
                          <span className="text-[var(--studio-ink-muted)]">{rv.space}:</span>{' '}
                          <strong className="text-[var(--studio-ink)]">{rv.preDelayMs}ms / {rv.decayMs}ms</strong>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-[var(--studio-ink-secondary)]">
                      {NOTE_DIVISIONS.map((div) => (
                        <span key={div}>
                          {div}: <strong className="text-[var(--studio-ink)]">{computeBpmDelayMs(effectiveBpm, div)}ms</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Pitch/Note Calculator, Format Size & Mastering CLI */}
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-2.5">
                    Acoustic Lab, Sample-Rate &amp; Mastering CLI
                  </h3>
                  <div className="grid grid-cols-2 gap-2 mb-2.5 text-xs">
                    <div className="p-2 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] space-y-1">
                      <div className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)]">Freq → Pitch Note</div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={20}
                          max={20000}
                          value={pitchFreqHz}
                          onChange={(e) => setPitchFreqHz(Number(e.target.value) || 440)}
                          aria-label="Frequency in Hz"
                          className="w-20 px-1.5 py-0.5 rounded bg-[var(--studio-elevated)] border border-[var(--studio-border)] font-mono text-xs"
                        />
                        <select
                          value={a4TuningHz}
                          onChange={(e) => setA4TuningHz(Number(e.target.value) as 432 | 440 | 442)}
                          aria-label="A4 Tuning"
                          className="px-1.5 py-0.5 rounded bg-[var(--studio-elevated)] border border-[var(--studio-border)] font-mono text-[11px]"
                        >
                          <option value={440}>A=440</option>
                          <option value={432}>A=432</option>
                          <option value={442}>A=442</option>
                        </select>
                      </div>
                      <div className="font-mono text-[11px] text-[var(--studio-accent)]">
                        {noteCalc.note} ({noteCalc.centsOff >= 0 ? '+' : ''}{noteCalc.centsOff}c · MIDI {noteCalc.midi})
                      </div>
                    </div>

                    <div className="p-2 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] space-y-1">
                      <div className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)]">Tempo Stretch &amp; Camelot</div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={50}
                          max={220}
                          value={targetTempoBpm}
                          onChange={(e) => setTargetTempoBpm(Number(e.target.value) || 128)}
                          aria-label="Target BPM"
                          className="w-16 px-1.5 py-0.5 rounded bg-[var(--studio-elevated)] border border-[var(--studio-border)] font-mono text-xs"
                        />
                        <input
                          type="text"
                          value={camelotInput}
                          onChange={(e) => setCamelotInput(e.target.value.toUpperCase())}
                          maxLength={3}
                          aria-label="Camelot Key Code"
                          className="w-12 px-1.5 py-0.5 rounded bg-[var(--studio-elevated)] border border-[var(--studio-border)] font-mono text-xs text-center"
                        />
                      </div>
                      <div className="font-mono text-[11px] text-[var(--studio-ink-secondary)]">
                        Ratio <strong className="text-[var(--studio-ink)]">{tempoRatio}×</strong>
                        {harmonicKeys ? ` · ${harmonicKeys.energyBoost}/${harmonicKeys.relativeMode}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 mb-2.5 text-[11px]">
                    <select
                      aria-label="Sample Rate"
                      value={audioSampleRate}
                      onChange={(e) => setAudioSampleRate(Number(e.target.value) as 44100 | 48000 | 96000)}
                      className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono"
                    >
                      <option value={44100}>44.1 kHz</option>
                      <option value={48000}>48 kHz</option>
                      <option value={96000}>96 kHz Hi-Res</option>
                    </select>
                    <select
                      aria-label="Bit Depth"
                      value={audioBitDepth}
                      onChange={(e) => setAudioBitDepth(Number(e.target.value) as 16 | 24 | 32)}
                      className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono"
                    >
                      <option value={16}>16-bit (98dB)</option>
                      <option value={24}>24-bit (146dB)</option>
                      <option value={32}>32-bit Float</option>
                    </select>
                    <select
                      aria-label="Dither Method"
                      value={audioDither}
                      onChange={(e) => setAudioDither(e.target.value as 'none' | 'triangular' | 'shibata')}
                      className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono"
                    >
                      <option value="triangular">TPDF Dither</option>
                      <option value="shibata">Shibata Noise</option>
                      <option value="none">No Dither</option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] mb-2.5">
                    <span>
                      Nyquist {computeNyquistFrequencyHz(audioSampleRate) / 1000} kHz · DR {computeBitDepthDynamicRangeDb(audioBitDepth)} dB
                    </span>
                    <span>
                      WAV {estimateAudioFileSizeMb(durationSec || 60, audioBitDepth === 32 ? 'wav-32f' : audioBitDepth === 24 ? 'wav-24' : 'wav-16', audioSampleRate)} MB · FLAC {estimateAudioFileSizeMb(durationSec || 60, 'flac-24', audioSampleRate)} MB
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => copyText('pro-audio-ffmpeg', proAudioFfmpegCmd, 'Pro Audio FFmpeg Master CLI')}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      {copiedId === 'pro-audio-ffmpeg' ? <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy Mastering FFmpeg CLI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onPatchConfig(buildFadeInOutPatch(config, 1.5, 3.0));
                        onNotify('Applied 1.5s fade-in / 3.0s fade-out');
                      }}
                      className={btnClass}
                    >
                      Fade 1.5s / 3s
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Studio EQ & Camera/Sidechain Macros */}
              <div className={cardClass}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-2.5">
                  Beat-Reactive Sidechain, Camera Rigs &amp; Classic EQ Shortcuts
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {AUDIO_EQ_SIGNATURE_PRESETS.map((eq) => (
                    <button
                      key={eq.id}
                      type="button"
                      data-testid={`apply-eq-${eq.id}`}
                      onClick={() => {
                        const patch = applyAudioEqSignature(config, eq.id);
                        if (patch) {
                          onPatchConfig(patch);
                          onNotify(`Applied ${eq.name} EQ curve`);
                        }
                      }}
                      className={btnClass}
                    >
                      {eq.name}
                    </button>
                  ))}
                  {(['off', 'subtle-breath', 'sidechain-pump', 'drop-flash'] as BeatFadePresetId[]).map((bf) => (
                    <button
                      key={bf}
                      type="button"
                      onClick={() => {
                        onPatchConfig(buildBeatFadePresetPatch(bf));
                        onNotify(`Beat-fade preset: ${bf}`);
                      }}
                      className={`${btnClass} capitalize`}
                    >
                      Kick: {bf.replace('-', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: VIDEO & ENCODING LAB */}
          {activeTab === 'video' && (
            <div className="space-y-4" data-testid="pro-tools-panel-video">
              {/* 28 Cinema Color Grading & Video Optics Profiles */}
              <div className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)]">
                      Cinema Optics, LUTs &amp; Film Profiles ({PRO_VIDEO_OPTICS_PROFILES.length} Looks)
                    </h3>
                    <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
                      Applies calibrated palette, film grain, vignette, bloom, chromatic aberration, and aspect matte in one click.
                    </p>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      type="text"
                      value={videoOpticsSearch}
                      onChange={(e) => setVideoOpticsSearch(e.target.value)}
                      placeholder="Filter video looks..."
                      data-testid="video-optics-search"
                      className="pl-7 pr-2.5 py-1 rounded-md bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)] w-44"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {(['all', 'cinema', 'neon', 'analog', 'broadcast', 'minimal'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setVideoOpticsCat(cat)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize border transition-colors ${
                        videoOpticsCat === cat
                          ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] border-[var(--studio-accent)]'
                          : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] border-[var(--studio-border)] hover:text-[var(--studio-ink)]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-52 overflow-y-auto studio-scroll pr-1">
                  {filteredVideoOptics.map((profile) => (
                    <button
                      key={profile.id}
                      type="button"
                      data-testid={`apply-video-optics-${profile.id}`}
                      onClick={() => {
                        const patch = applyProVideoOpticsProfile(config, profile.id);
                        if (patch) {
                          onPatchConfig(patch);
                          onNotify(`Applied ${profile.name} video grade`);
                        }
                      }}
                      className="text-left p-2.5 rounded-lg bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/60 transition-colors flex flex-col gap-1.5"
                    >
                      <div className="flex items-center gap-0.5 h-2 w-full rounded overflow-hidden">
                        <span className="flex-1 h-full" style={{ backgroundColor: profile.palette.background }} />
                        <span className="flex-1 h-full" style={{ backgroundColor: profile.palette.surface }} />
                        <span className="flex-1 h-full" style={{ backgroundColor: profile.palette.primary }} />
                        <span className="flex-1 h-full" style={{ backgroundColor: profile.palette.secondary }} />
                      </div>
                      <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">{profile.name}</div>
                      <div className="text-[10px] text-[var(--studio-ink-muted)] line-clamp-2">{profile.description}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 24 Delivery Platform Profiles */}
              <div className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)]">
                      Broadcast &amp; Social Delivery Matrix ({VIDEO_DELIVERY_PROFILES.length} Specs)
                    </h3>
                    <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
                      Sets aspect ratio, export resolution, FPS, safe lyric placement, and platform LUFS loudness target.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(['all', 'streaming', 'social', 'messaging', 'broadcast'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setVideoDeliveryCat(cat)}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize border ${
                          videoDeliveryCat === cat
                            ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] border-[var(--studio-accent)]'
                            : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] border-[var(--studio-border)]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-48 overflow-y-auto studio-scroll pr-1">
                  {filteredDeliveryProfiles.map((prof) => (
                    <button
                      key={prof.id}
                      type="button"
                      data-testid={`apply-delivery-${prof.id}`}
                      onClick={() => {
                        const patch = applyVideoDeliveryProfile(config, prof.id);
                        if (patch) {
                          onPatchConfig(patch);
                          onNotify(`Configured stage & export for ${prof.name}`);
                        }
                      }}
                      className="text-left p-2.5 rounded-lg bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/60 transition-colors"
                    >
                      <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">{prof.name}</div>
                      <div className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)] mt-0.5">
                        {prof.summary}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Target File-Size Bitrate Solver + Cinema Motion/Timecode */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-2.5">
                    Target File-Size Bitrate Solver (Discord / WhatsApp / Web)
                  </h3>
                  <div className="flex flex-wrap gap-1.5 mb-2.5">
                    {[
                      { label: 'Discord 10 MB', mb: 10 },
                      { label: 'WhatsApp 16 MB', mb: 16 },
                      { label: 'Nitro 50 MB', mb: 50 },
                      { label: 'Shorts 100 MB', mb: 100 },
                    ].map((q) => (
                      <button
                        key={q.mb}
                        type="button"
                        data-testid={`target-size-preset-${q.mb}`}
                        onClick={() => setTargetFileMb(q.mb)}
                        className={`px-2 py-1 rounded text-[11px] font-mono border ${
                          targetFileMb === q.mb
                            ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] border-[var(--studio-accent)]'
                            : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] border-[var(--studio-border)]'
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2 mb-2.5 text-xs">
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)]">Target Max MB</span>
                      <input
                        type="number"
                        min={1}
                        max={4000}
                        data-testid="target-file-mb-input"
                        value={targetFileMb}
                        onChange={(e) => setTargetFileMb(Math.max(1, Number(e.target.value) || 10))}
                        className="w-full px-2.5 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)]">Audio Bitrate</span>
                      <select
                        value={targetAudioKbps}
                        onChange={(e) => setTargetAudioKbps(Number(e.target.value))}
                        className="w-full px-2.5 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono"
                      >
                        <option value={96}>96 kbps AAC</option>
                        <option value={128}>128 kbps AAC</option>
                        <option value={192}>192 kbps AAC</option>
                        <option value={320}>320 kbps Master</option>
                      </select>
                    </label>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs font-mono tabular-nums space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--studio-ink-muted)]">Solved Video Bitrate</span>
                      <strong data-testid="solved-video-bitrate" className="text-[var(--studio-accent)]">
                        {targetSizePlan.videoBitrateMbps} Mbps
                      </strong>
                    </div>
                    <div className="text-[11px] font-sans text-[var(--studio-ink-muted)]">
                      {targetSizePlan.note}
                    </div>
                  </div>
                </div>

                {/* Cinema Shutter Angle, SMPTE Timecode & Safe Zones */}
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-2.5">
                    Shutter Angle Blur, SMPTE Timecode &amp; Safe Zones
                  </h3>
                  <div className="space-y-2.5">
                    <div>
                      <div className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)] mb-1">
                        Cinema Shutter Angle Motion Blur
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[0, 90, 180, 270, 360].map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() => {
                              const s = computeShutterAngleBlurIntensity(deg);
                              onPatchConfig({
                                motionBlurEnabled: s.motionBlurEnabled,
                                motionBlur: s.motionBlur,
                              });
                              onNotify(`Shutter ${deg}° (${s.feel})`);
                            }}
                            className={btnClass}
                          >
                            {deg === 0 ? 'Off (0°)' : `${deg}°`}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs font-mono tabular-nums">
                      <div>
                        <span className="text-[10px] uppercase text-[var(--studio-ink-muted)] block">Live SMPTE TC ({config.exportFps}fps)</span>
                        <strong className="text-[var(--studio-ink)]">
                          {computeSmpteTimecode(currentTime, config.exportFps, dropFrameTc)}
                        </strong>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-sans text-[var(--studio-ink-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dropFrameTc}
                          onChange={(e) => setDropFrameTc(e.target.checked)}
                        />
                        <span>Drop-Frame</span>
                      </label>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <select
                        aria-label="Safe Zone Platform"
                        value={safeZonePlatform}
                        onChange={(e) => setSafeZonePlatform(e.target.value as typeof safeZonePlatform)}
                        className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[11px]"
                      >
                        <option value="tiktok-ui">TikTok UI Safe Zone</option>
                        <option value="reels-ui">Instagram Reels Safe</option>
                        <option value="shorts-ui">YouTube Shorts Safe</option>
                        <option value="broadcast-title">SMPTE Title Safe (80%)</option>
                        <option value="broadcast-action">SMPTE Action Safe (90%)</option>
                      </select>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--studio-ink-muted)]">
                        {safeZoneRect.safeWidthPx}×{safeZoneRect.safeHeightPx}px clear
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(['static', 'steadicam', 'handheld', 'club-punch', 'drift-zoom'] as CameraRigId[]).map((rig) => (
                        <button
                          key={rig}
                          type="button"
                          onClick={() => {
                            onPatchConfig(buildCameraRigPatch(config, rig));
                            onNotify(`Camera rig set to ${rig}`);
                          }}
                          className={`${btnClass} capitalize`}
                        >
                          Rig: {rig.replace('-', ' ')}
                        </button>
                      ))}
                      {(['clean', 'analog-35mm', 'crt-retro', 'starlight', 'concert-haze'] as AtmosphereMoodId[]).map((mood) => (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => {
                            onPatchConfig(buildAtmospherePatch(config, mood));
                            onNotify(`Atmosphere: ${mood}`);
                          }}
                          className={`${btnClass} capitalize`}
                        >
                          {mood.replace('-', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Video Encoding Optimization Workbench + Hardware/VRAM Advisor & Batch Planner */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-2.5">
                    Encoding Pipeline &amp; Color-Space Optimizer
                  </h3>
                  <div className="grid grid-cols-2 gap-2 text-[11px] mb-2.5">
                    <select
                      aria-label="Color Bit Depth"
                      value={videoColorDepth}
                      onChange={(e) => setVideoColorDepth(Number(e.target.value) as VideoColorDepthBits)}
                      className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono"
                    >
                      <option value={8}>8-bit Standard</option>
                      <option value={10}>10-bit Anti-Banding</option>
                    </select>
                    <select
                      aria-label="Chroma Subsampling"
                      value={videoChroma}
                      onChange={(e) => setVideoChroma(e.target.value as ChromaSubsamplingId)}
                      className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono"
                    >
                      <option value="4:2:0">Chroma 4:2:0 (Web)</option>
                      <option value="4:2:2">Chroma 4:2:2 (Edit)</option>
                      <option value="4:4:4">Chroma 4:4:4 (Master)</option>
                    </select>
                    <select
                      aria-label="Color Space"
                      value={videoColorSpace}
                      onChange={(e) => setVideoColorSpace(e.target.value as VideoColorSpaceId)}
                      className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono"
                    >
                      <option value="bt709">Rec.709 (SDR)</option>
                      <option value="bt2020nc">Rec.2020 PQ (HDR10)</option>
                    </select>
                    <select
                      aria-label="Rate Control"
                      value={videoRateControl}
                      onChange={(e) => setVideoRateControl(e.target.value as VideoRateControlId)}
                      className="px-2 py-1 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono"
                    >
                      <option value="crf">CRF Constant Quality</option>
                      <option value="cbr">CBR Broadcast</option>
                      <option value="vbr-2pass">VBR 2-Pass Optimal</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--studio-ink-secondary)] mb-2.5">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={videoDeband} onChange={(e) => setVideoDeband(e.target.checked)} />
                      <span>De-Band</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={videoSharpen} onChange={(e) => setVideoSharpen(e.target.checked)} />
                      <span>Unsharp</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={videoFastStart} onChange={(e) => setVideoFastStart(e.target.checked)} />
                      <span>+faststart</span>
                    </label>
                    <select
                      aria-label="GOP Interval Target"
                      value={videoGopTarget}
                      onChange={(e) => setVideoGopTarget(e.target.value as typeof videoGopTarget)}
                      className="px-2 py-0.5 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[11px] font-mono"
                    >
                      <option value="streaming">GOP: 2s Web</option>
                      <option value="nle-edit">GOP: 0.5s Edit</option>
                      <option value="low-latency">GOP: 1s Low-Lat</option>
                      <option value="intra-only">GOP: All-Intra</option>
                    </select>
                  </div>
                  <pre className="text-[10px] font-mono text-[var(--studio-ink-secondary)] bg-[var(--studio-panel)] border border-[var(--studio-border)] rounded-lg p-2 overflow-x-auto whitespace-pre-wrap">
                    {videoOptFlags.cliFlags}
                  </pre>
                  <button
                    type="button"
                    onClick={() => copyText('video-opt-cli', videoOptFlags.cliFlags, 'Optimized FFmpeg Video Flags')}
                    className={`${btnClass} inline-flex items-center gap-1.5 mt-2`}
                  >
                    {copiedId === 'video-opt-cli' ? <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copy Optimized Video Flags</span>
                  </button>
                </div>

                {/* Hardware/VRAM Advisor & Batch Multi-Platform Planner */}
                <div className={cardClass}>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] inline-flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                      <span>Hardware &amp; Batch Queue Optimizer</span>
                    </h3>
                    <span className="font-mono text-[10px] uppercase text-[var(--studio-accent)]">
                      {hwOptPlan.recommendedWorkers}W · {hwOptPlan.estimatedFrameMemoryMb} MB RAM
                    </span>
                  </div>
                  <ul className="space-y-1 text-[11px] text-[var(--studio-ink-muted)] mb-3">
                    {hwOptPlan.recommendations.slice(0, 3).map((rec, i) => (
                      <li key={i} className="leading-snug">• {rec}</li>
                    ))}
                  </ul>
                  <div className="pt-2.5 border-t border-[var(--studio-border)]">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)]">
                        Batch Multi-Platform Delivery Planner
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--studio-accent)]">
                        {batchPlan.totalSizeMb} MB · ~{formatTime(batchPlan.totalRenderSec)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['yt-4k60', 'tiktok-hd60', 'ig-reels', 'ig-square', 'discord-10mb', 'spotify-canvas'].map((id) => {
                        const prof = VIDEO_DELIVERY_PROFILES.find((p) => p.id === id);
                        if (!prof) return null;
                        const selected = batchProfileIds.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              setBatchProfileIds((prev) =>
                                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                              )
                            }
                            className={`px-2 py-1 rounded text-[10px] font-medium border transition-colors ${
                              selected
                                ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] border-[var(--studio-accent)]'
                                : 'bg-[var(--studio-panel)] text-[var(--studio-ink-muted)] border-[var(--studio-border)]'
                            }`}
                          >
                            {prof.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: TIMELINE & HEALTH */}
          {activeTab === 'timeline' && (
            <div className="space-y-4" data-testid="pro-tools-panel-timeline">
              <div className={cardClass}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                  Project Readiness Checklist
                </h3>
                <div className="space-y-2">
                  {healthChecks.map((check) => (
                    <div
                      key={check.id}
                      className="flex items-center justify-between gap-3 py-2 border-b border-[var(--studio-border)] last:border-b-0"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {check.status === 'pass' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--studio-ink)]">{check.label}</div>
                          <div className="text-[11px] text-[var(--studio-ink-muted)]">{check.detail}</div>
                        </div>
                      </div>
                      {check.actionId && (
                        <button
                          type="button"
                          onClick={() => {
                            if (check.actionId === 'upload-audio') {
                              onClose();
                              onTriggerUploadAudio();
                            } else if (check.actionId === 'auto-fix-lyrics') {
                              onAutoFixLyricsOverlaps();
                            } else if (check.actionId === 'boost-contrast') {
                              onPatchConfig(matchLyricsToVisualizerContrast(config, activePalette));
                              onNotify('Boosted lyric contrast for stage background');
                            } else if (check.actionId === 'add-structure-markers') {
                              const next = estimateTrackStructureMarkers(
                                waveformPeaks,
                                durationSec > 0 ? durationSec : 60,
                                effectiveBpm
                              );
                              onUpdateMarkers(next);
                              onNotify(`Generated ${next.length} structure markers`);
                            } else if (check.actionId === 'enable-safe-mode') {
                              onPatchConfig({ exportSafeMode: true });
                              onNotify('Enabled Safe Mode export protection');
                            }
                          }}
                          className={`${btnClass} shrink-0`}
                        >
                          Quick Fix
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                    Smart Chapter &amp; Marker Automation
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="generate-structure-markers-btn"
                      onClick={() => {
                        const next = estimateTrackStructureMarkers(
                          waveformPeaks,
                          durationSec > 0 ? durationSec : 60,
                          effectiveBpm
                        );
                        onUpdateMarkers(next);
                        onNotify(`Auto-detected ${next.length} song structure markers`);
                      }}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      <AudioWaveform className="w-3.5 h-3.5 text-[var(--studio-accent)]" />
                      <span>Auto-Detect Structure</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = generateBarMarkers(effectiveBpm, durationSec > 0 ? durationSec : 60, 8);
                        onUpdateMarkers(next);
                        onNotify(`Placed ${next.length} markers every 8 bars`);
                      }}
                      className={btnClass}
                    >
                      Every 8 Bars
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = generateMarkersFromLyrics(cues, 10);
                        onUpdateMarkers(next);
                        onNotify(`Created ${next.length} markers from lyrics`);
                      }}
                      className={btnClass}
                    >
                      From Lyrics
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateMarkers(deduplicateMarkers(markers, 2.0));
                        onNotify('Removed duplicate markers closer than 2s');
                      }}
                      className={btnClass}
                    >
                      Deduplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateMarkers(shiftAllMarkers(markers, 0.5, durationSec > 0 ? durationSec : 60));
                        onNotify('Shifted markers +0.5s');
                      }}
                      className={btnClass}
                    >
                      Shift +0.5s
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile(
                          `${(config.trackTitle || 'vexora-cut').replace(/\s+/g, '_')}.edl`,
                          exportMarkersAsEdl(markers, config.trackTitle || 'VEXORA_STUDIO', config.exportFps)
                        );
                        onNotify('Exported CMX 3600 .EDL for DaVinci / Premiere');
                      }}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .EDL (Resolve/Premiere)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile(
                          `${(config.trackTitle || 'vexora-labels').replace(/\s+/g, '_')}_audacity.txt`,
                          exportMarkersAsAudacityLabels(markers)
                        );
                        onNotify('Exported Audacity Labels (.txt)');
                      }}
                      className={`${btnClass} inline-flex items-center gap-1.5`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export Audacity Labels</span>
                    </button>
                  </div>
                </div>

                <div className={cardClass}>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)]">
                      Timeline Section Breakdown
                    </h3>
                    <span className="font-mono text-[11px] text-[var(--studio-ink-muted)] tabular-nums">
                      {markerSections.length} sections
                    </span>
                  </div>
                  {markerSections.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[var(--studio-ink-muted)]">
                      No markers yet — click Auto-Detect Structure or Every 8 Bars to map your song.
                    </div>
                  ) : (
                    <div className="space-y-1 max-h-40 overflow-y-auto studio-scroll">
                      {markerSections.map((sec, idx) => (
                        <button
                          key={`${sec.label}-${idx}`}
                          type="button"
                          onClick={() => {
                            onSeek(sec.startSec);
                            onNotify(`Jumped to ${sec.label}`);
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[var(--studio-panel)] text-xs transition-colors"
                        >
                          <span className="font-medium text-[var(--studio-ink)] truncate">{sec.label}</span>
                          <span className="font-mono text-[11px] text-[var(--studio-ink-muted)] tabular-nums shrink-0">
                            {formatTime(sec.startSec)} · {sec.durationSec.toFixed(1)}s
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 border-t border-[var(--studio-border)] flex items-center justify-between text-[11px] font-mono text-[var(--studio-ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Activity className="w-3 h-3 text-[var(--studio-accent)]" aria-hidden="true" />
            All changes are live &amp; undoable with Ctrl+Z
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-sans font-medium text-[var(--studio-ink)] hover:text-[var(--studio-accent)] transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

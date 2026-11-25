import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AudioWaveform,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Film,
  HeartPulse,
  Palette,
  Share2,
  Sliders,
  Sparkles,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type {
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

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export type StudioProToolsTab = 'color' | 'social' | 'lyrics' | 'audio' | 'timeline';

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
  onPatchConfig: (patch: Partial<VisualizerConfig>) => void;
  onUpdateCues: (nextCues: LyricCue[]) => void;
  onUpdateMarkers: (nextMarkers: TimelineMarker[]) => void;
  onSeek: (timeSec: number) => void;
  onTriggerUploadAudio: () => void;
  onAutoFixLyricsOverlaps: () => void;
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
  initialTab = 'color',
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
  onPatchConfig,
  onUpdateCues,
  onUpdateMarkers,
  onSeek,
  onTriggerUploadAudio,
  onAutoFixLyricsOverlaps,
  onNotify,
}: StudioProToolsModalProps) {
  const [activeTab, setActiveTab] = useState<StudioProToolsTab>(initialTab);
  const [codec, setCodec] = useState<'h264' | 'hevc' | 'vp9'>('h264');
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [camelotInput, setCamelotInput] = useState('8A');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const subtitleFileRef = useRef<HTMLInputElement | null>(null);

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

  const tabs: ReadonlyArray<{ id: StudioProToolsTab; label: string; icon: typeof Palette }> = [
    { id: 'color', label: 'Color & LUTs', icon: Palette },
    { id: 'social', label: 'Social & Delivery', icon: Share2 },
    { id: 'lyrics', label: 'Lyrics Pro', icon: Type },
    { id: 'audio', label: 'Audio & Rhythm', icon: Sliders },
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

          {/* TAB 4: AUDIO & RHYTHM */}
          {activeTab === 'audio' && (
            <div className="space-y-4" data-testid="pro-tools-panel-audio">
              <div className={cardClass}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                  Mastering EQ Signatures
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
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
                      className="text-left p-2.5 rounded-lg bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/60 transition-colors"
                    >
                      <div className="text-xs font-semibold text-[var(--studio-ink)]">{eq.name}</div>
                      <div className="text-[11px] text-[var(--studio-ink-muted)] mt-0.5 line-clamp-2">
                        {eq.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                    Camera Rigs, Atmosphere &amp; Sidechain Macros
                  </h3>
                  <div className="space-y-2.5">
                    <div>
                      <div className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)] mb-1.5">Camera Rig</div>
                      <div className="flex flex-wrap gap-1.5">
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
                            {rig.replace('-', ' ')}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)] mb-1.5">Atmosphere Mood</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(['clean', 'analog-35mm', 'crt-retro', 'starlight', 'concert-haze'] as AtmosphereMoodId[]).map((mood) => (
                          <button
                            key={mood}
                            type="button"
                            onClick={() => {
                              onPatchConfig(buildAtmospherePatch(config, mood));
                              onNotify(`Atmosphere mood: ${mood}`);
                            }}
                            className={`${btnClass} capitalize`}
                          >
                            {mood.replace('-', ' ')}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)] mb-1.5">Kick Beat-Fade &amp; Track Fades</div>
                      <div className="flex flex-wrap gap-1.5">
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
                            {bf.replace('-', ' ')}
                          </button>
                        ))}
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
                </div>

                <div className={cardClass}>
                  <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)] mb-3">
                    Loudness Dynamics, BPM Delays &amp; Camelot Key Wheel
                  </h3>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums mb-3">
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Peak</div>
                      <div className="font-semibold text-[var(--studio-ink)]">{dynamicStats.peakDbfs} dBFS</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Crest</div>
                      <div className="font-semibold text-[var(--studio-accent)]">{dynamicStats.crestFactorDb} dB</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Master</div>
                      <div className="font-semibold text-[var(--studio-ink)] truncate">{dynamicStats.classification}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 mb-3">
                    <button
                      type="button"
                      onClick={() => {
                        onPatchConfig({
                          audioMaster: { ...config.audioMaster, bypass: false, volumeDb: autoGainDb },
                        });
                        onNotify(`Applied ${autoGainDb >= 0 ? '+' : ''}${autoGainDb} dB auto-gain compensation`);
                      }}
                      className={btnClass}
                    >
                      Auto-Gain ({autoGainDb >= 0 ? '+' : ''}{autoGainDb} dB)
                    </button>
                    {([4, 8, 16] as const).map((bars) => (
                      <button
                        key={bars}
                        type="button"
                        onClick={() => {
                          const loop = suggestTrimLoopForBars(currentTime, effectiveBpm, bars, durationSec > 0 ? durationSec : 30);
                          onPatchConfig({ audioTrim: { startSec: loop.startSec, endSec: loop.endSec } });
                          onNotify(`Trimmed ${bars}-bar loop (${formatTime(loop.startSec)} – ${formatTime(loop.endSec)})`);
                        }}
                        className={btnClass}
                      >
                        Trim {bars} Bars
                      </button>
                    ))}
                  </div>
                  <div className="pt-2.5 border-t border-[var(--studio-border)]">
                    <div className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)] mb-1.5">
                      BPM Delay Reference ({Math.round(effectiveBpm)} BPM)
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-[var(--studio-ink-secondary)]">
                      {NOTE_DIVISIONS.map((div) => (
                        <span key={div}>
                          {div}: <strong className="text-[var(--studio-ink)]">{computeBpmDelayMs(effectiveBpm, div)}ms</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="pt-2.5 mt-2.5 border-t border-[var(--studio-border)] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono uppercase text-[var(--studio-ink-muted)]">Camelot DJ Key</span>
                      <input
                        type="text"
                        value={camelotInput}
                        onChange={(e) => setCamelotInput(e.target.value.toUpperCase())}
                        maxLength={3}
                        aria-label="Camelot Key Code"
                        className="w-14 px-2 py-0.5 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] font-mono text-xs text-center text-[var(--studio-ink)]"
                      />
                    </div>
                    {harmonicKeys ? (
                      <span className="font-mono text-[11px] text-[var(--studio-ink-secondary)]">
                        Boost <strong className="text-emerald-400">{harmonicKeys.energyBoost}</strong> · Drop{' '}
                        <strong className="text-sky-400">{harmonicKeys.energyDrop}</strong> · Rel{' '}
                        <strong className="text-amber-400">{harmonicKeys.relativeMode}</strong>
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-[var(--studio-ink-muted)]">Use 1A–12B</span>
                    )}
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

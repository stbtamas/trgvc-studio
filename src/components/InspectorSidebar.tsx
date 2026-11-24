import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  ALargeSmall,
  AudioLines,
  Bookmark,
  BookmarkPlus,
  Check,
  Circle,
  CircleDot,
  Compass,
  Disc3,
  Film,
  Flame,
  GitBranch,
  Grid3x3,
  BarChart3,
  Headphones,
  Hexagon,
  Image as ImageIcon,
  ImagePlus,
  LayoutGrid,
  Mountain,
  Move,
  Music2,
  Orbit,
  Palette,
  Pipette,
  ArrowLeftRight,
  Blend,
  Play,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Upload,
  Waves,
  Wind,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  LYRIC_TEMPLATES,
  PALETTE_PRESETS,
  VISUALIZER_TEMPLATES,
} from '../constants/presets';
import type {
  AspectRatioId,
  AudioEffectsConfig,
  AudioMetrics,
  BackgroundFitMode,
  LyricPositionId,
  TemplateTransitionType,
  VisualizerConfig,
  VisualizerTemplateId,
  WaveformStyleId,
} from '../types';
import {
  clampTemplateTransitionDuration,
  formatTransitionDuration,
  getTemplateTransitionOption,
  normalizeTemplateTransition,
  TEMPLATE_TRANSITION_DURATION_PRESETS,
  TEMPLATE_TRANSITION_LIMITS,
  TEMPLATE_TRANSITION_OPTIONS,
} from '../utils/templateTransition';
import {
  getWaveformStyleMeta,
  normalizeWaveformStyle,
  WAVEFORM_STYLE_OPTIONS,
} from '../utils/waveformStyle';
import {
  AUDIO_EFFECTS_LIMITS,
  formatFrequencyHz,
  isDefaultAudioEffects,
  normalizeAudioEffects,
} from '../utils/audioEffects';
import {
  AUDIO_COMPRESSOR_PRESETS,
  AUDIO_MASTER_LIMITS,
  AUDIO_MASTER_PRESETS,
  formatDbValue,
  formatPanValue,
  normalizeAudioMaster,
  summarizeAudioMaster,
} from '../utils/audioMaster';
import {
  BACKGROUND_IMAGE_LIMITS,
  normalizeBackgroundImageSettings,
} from '../utils/backgroundImage';
import {
  DEFAULT_AUDIO_TRIM,
  MIN_AUDIO_TRIM_SECONDS,
  resolveAudioTrimRange,
  updateAudioTrimEnd,
  updateAudioTrimStart,
} from '../utils/audioTrim';
import {
  BEAT_ALIGNMENT_LIMITS,
  clampBeatPhaseOffsetMs,
  computeShiftedBeatPhase,
  formatPhaseOffsetMs,
} from '../utils/beatAlignment';
import {
  BEAT_FADE_LIMITS,
  BEAT_FADE_MODES,
  BEAT_FADE_SCOPES,
  clampBeatFadeDepth,
  clampBeatFadeReleaseMs,
  depthToApproxDuckDb,
  formatBeatFadeSummary,
  normalizeBeatFadeConfig,
} from '../utils/beatFade';
import {
  clampPulseIntensity,
  clampStrobeIntensity,
  PULSE_INTENSITY_LIMITS,
  STROBE_EFFECT_LIMITS,
} from '../utils/beatPulseEffect';
import {
  BPM_LIMITS,
  clampBpm,
  formatDetectedKeyIndicator,
  type DetectedMusicalKey,
} from '../utils/bpmAnalyzer';
import { EXPORT_RESOLUTIONS, getResolutionDimensions } from '../utils/exportResolution';
import {
  DEFAULT_OPEN_INSPECTOR_SECTIONS,
  getFullStudioResetPatch,
  getSectionResetPatch,
  INSPECTOR_GROUPS,
  INSPECTOR_SECTIONS,
  isSectionModified,
  resolveGroupIdForSection,
  type InspectorGroupId,
  type InspectorSectionId,
} from '../utils/inspectorSections';
import { formatTimecode } from '../utils/lyrics';
import { STUDIO_EASE } from '../utils/motionPresets';
import {
  deletePreset,
  readSavedPresets,
  savePreset,
  type SavedVisualizerPreset,
} from '../utils/presetStorage';
import {
  applyPresetToConfig,
  buildPresetGalleryEntries,
  BUILTIN_STUDIO_PRESETS,
  doesConfigMatchPreset,
  STUDIO_PRESET_CATEGORIES,
  summarizePresetConfig,
  type PresetGalleryEntry,
  type StudioPresetCategory,
} from '../utils/presetGallery';
import {
  clampVisualizerOpacity,
  clampVisualizerRotation,
  clampVisualizerScale,
  isDefaultVisualizerChanges,
  normalizeVisualizerChanges,
  VISUALIZER_AUTO_CHANGE_OPTIONS,
  VISUALIZER_CHANGES_LIMITS,
  VISUALIZER_SCALE_PRESETS,
} from '../utils/visualizerChanges';
import {
  clampGlowBloomIntensity,
  clampMotionBlur,
  clampOuterGlowIntensity,
  formatChromaticAberrationStatus,
  formatGlowBloomPct,
  formatMotionBlurPct,
  formatOuterGlowPct,
  GLOW_BLOOM_LIMITS,
  MOTION_BLUR_LIMITS,
  OUTER_GLOW_LIMITS,
} from '../utils/visualizerEffects';
import {
  clampVisualizerOffsetAxis,
  DEFAULT_VISUALIZER_OFFSET,
  formatVisualizerOffsetPct,
  isDefaultVisualizerOffset,
  normalizeVisualizerOffset,
  VISUALIZER_OFFSET_LIMITS,
} from '../utils/visualizerPosition';
import {
  clampLyricOffsetAxis,
  DEFAULT_LYRIC_OFFSET,
  formatLyricOffsetPct,
  getPresetLyricOffset,
  isDefaultLyricPlacement,
  LYRIC_OFFSET_LIMITS,
  normalizeLyricOffset,
} from '../utils/lyricPosition';
import {
  auditLyricContrast,
  buildResetVisualEffectsOnlyPatch,
  generateHarmonyPalette,
  invertPaletteAccents,
} from '../utils/studioToolkit2026';
import {
  clampLyricLetterSpacingPx,
  clampLyricShadowIntensity,
  formatLyricLetterSpacingPx,
  formatLyricShadowPct,
  getLyricFontWeightLabel,
  isDefaultLyricTextAppearance,
  LYRIC_FONT_WEIGHT_OPTIONS,
  LYRIC_TEXT_APPEARANCE_LIMITS,
  normalizeLyricTextAppearance,
} from '../utils/lyricTextAppearance';
import { createTapTempoState, recordTapTempo, type TapTempoState } from '../utils/tapTempo';
import {
  buildCustomAccentPalette,
  isDefaultCinemaFx,
  normalizeCinemaFx,
} from '../utils/studioCinemaFx';
import { resolveActivePalette } from '../utils/albumArtPalette';
import { CinemaFxInspectorSection } from './CinemaFxInspectorSection';
import { FrequencyBarGraph } from './FrequencyBarGraph';
import { InspectorSectionDropdown } from './InspectorSectionDropdown';

interface InspectorSidebarProps {
  config: VisualizerConfig;
  duration: number;
  fullTrackPeaks: number[];
  suggestedBpm: number;
  effectiveBpm: number;
  detectedKey: DetectedMusicalKey | null;
  currentTime: number;
  isPlaying: boolean;
  palettePrimary: string;
  paletteSecondary: string;
  subscribeFrequencyData: (
    listener: (frequencyData: Uint8Array, sampleRate: number, isPlaying: boolean) => void
  ) => () => void;
  subscribeBeatMetrics?: (listener: (metrics: AudioMetrics) => void) => () => void;
  cuesCount?: number;
  requestedExpand?: { ids: InspectorSectionId[]; tick: number } | null;
  onUpdateConfig: (patch: Partial<VisualizerConfig>) => void;
  onPreviewTemplateTransition?: () => void;
  onUploadFile: (file: File) => void;
  onLoadDemo: () => void;
  fileName: string;
  isDemoTrack: boolean;
  backgroundImageUrl: string | null;
  backgroundImageName: string | null;
  backgroundImageDimensions: { width: number; height: number } | null;
  backgroundImageError: string | null;
  isSyncingAlbumArt?: boolean;
  onUploadBackgroundImage: (file: File) => void;
  onRemoveBackgroundImage: () => void;
}

function TemplateIcon({ id }: { id: VisualizerTemplateId }) {
  switch (id) {
    case 'radial-pulse':
      return <CircleDot className="w-4 h-4" aria-hidden="true" />;
    case 'spectrum-bars':
      return <BarChart3 className="w-4 h-4" aria-hidden="true" />;
    case 'waveform-horizon':
      return <AudioLines className="w-4 h-4" aria-hidden="true" />;
    case 'kinetic-vinyl':
      return <Disc3 className="w-4 h-4" aria-hidden="true" />;
    case 'neon-wave':
      return <Waves className="w-4 h-4" aria-hidden="true" />;
    case 'orbit-particles':
      return <Orbit className="w-4 h-4" aria-hidden="true" />;
    case 'mirror-matrix':
      return <LayoutGrid className="w-4 h-4" aria-hidden="true" />;
    case 'tunnel-rings':
      return <Hexagon className="w-4 h-4" aria-hidden="true" />;
    case 'filter-floor':
      return <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />;
    case 'silk-aurora':
      return <Wind className="w-4 h-4" aria-hidden="true" />;
    case 'halo-eclipse':
      return <Circle className="w-4 h-4" aria-hidden="true" />;
    case 'harmonic-bars':
      return <Activity className="w-4 h-4" aria-hidden="true" />;
    case 'prism-crest':
      return <Mountain className="w-4 h-4" aria-hidden="true" />;
    case 'starfield-ring':
      return <Sun className="w-4 h-4" aria-hidden="true" />;
    case 'cyber-grid':
      return <Grid3x3 className="w-4 h-4" aria-hidden="true" />;
    case 'dna-helix':
      return <GitBranch className="w-4 h-4" aria-hidden="true" />;
    case 'liquid-orb':
      return <Flame className="w-4 h-4" aria-hidden="true" />;
    case 'poly-mandala':
      return <Compass className="w-4 h-4" aria-hidden="true" />;
  }
}

function WaveformStyleIcon({ id }: { id: WaveformStyleId }) {
  switch (id) {
    case 'auto':
      return <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'line':
      return <Waves className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'bars':
      return <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'circular':
      return <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'particles':
      return <Orbit className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

function TemplateTransitionIcon({ id }: { id: TemplateTransitionType }) {
  switch (id) {
    case 'none':
      return <Scissors className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'fade':
      return <Blend className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'zoom':
      return <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'slide':
      return <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

function GroupIcon({ id }: { id: InspectorGroupId }) {
  switch (id) {
    case 'visuals':
      return <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'audio':
      return <Music2 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'beat':
      return <Activity className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'lyrics':
      return <Type className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'presets':
      return <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

function SectionIcon({ id }: { id: InspectorSectionId }) {
  switch (id) {
    case 'audio':
      return <Music2 className="w-4 h-4" />;
    case 'audio-editor':
      return <Headphones className="w-4 h-4" />;
    case 'templates':
      return <Sparkles className="w-4 h-4" />;
    case 'lighting-motion':
      return <Sun className="w-4 h-4" />;
    case 'cinema-fx':
      return <Film className="w-4 h-4" />;
    case 'appearance':
      return <Palette className="w-4 h-4" />;
    case 'background':
      return <ImageIcon className="w-4 h-4" />;
    case 'transform':
      return <Move className="w-4 h-4" />;
    case 'beat':
      return <Activity className="w-4 h-4" />;
    case 'audio-effects':
      return <Sliders className="w-4 h-4" />;
    case 'lyrics-style':
      return <Type className="w-4 h-4" />;
    case 'text-appearance':
      return <ALargeSmall className="w-4 h-4" />;
    case 'presets':
      return <Bookmark className="w-4 h-4" />;
  }
}

export function InspectorSidebar({
  config,
  duration,
  fullTrackPeaks,
  suggestedBpm,
  effectiveBpm,
  detectedKey,
  currentTime,
  isPlaying,
  palettePrimary,
  paletteSecondary,
  subscribeFrequencyData,
  subscribeBeatMetrics,
  cuesCount = 0,
  requestedExpand = null,
  onUpdateConfig,
  onPreviewTemplateTransition,
  onUploadFile,
  onLoadDemo,
  fileName,
  isDemoTrack,
  backgroundImageUrl,
  backgroundImageName,
  backgroundImageDimensions,
  backgroundImageError,
  isSyncingAlbumArt = false,
  onUploadBackgroundImage,
  onRemoveBackgroundImage,
}: InspectorSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const [openSections, setOpenSections] = useState<Record<InspectorSectionId, boolean>>(
    DEFAULT_OPEN_INSPECTOR_SECTIONS
  );
  const [activeGroup, setActiveGroup] = useState<InspectorGroupId>('visuals');
  const [savedPresets, setSavedPresets] = useState<SavedVisualizerPreset[]>(() =>
    readSavedPresets()
  );
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [presetGalleryFilter, setPresetGalleryFilter] = useState<'all' | 'custom' | 'studio'>('all');
  const [presetStyleCategory, setPresetStyleCategory] = useState<'all' | StudioPresetCategory>('all');
  const [bpmDraft, setBpmDraft] = useState<string | null>(null);
  const [trimStartDraft, setTrimStartDraft] = useState<string | null>(null);
  const [trimEndDraft, setTrimEndDraft] = useState<string | null>(null);
  const [scaleDraft, setScaleDraft] = useState<string | null>(null);
  const tapTempoRef = useRef<TapTempoState>(createTapTempoState());
  const [tapCount, setTapCount] = useState<number>(0);
  const beatFadeMeterFillRef = useRef<HTMLDivElement>(null);
  const beatFadeKickLedRef = useRef<HTMLSpanElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const resolvedBeatFade = normalizeBeatFadeConfig(config.beatFade);
  const resolvedTransition = normalizeTemplateTransition(config.templateTransition);
  const activeTransitionOption = getTemplateTransitionOption(resolvedTransition.type);
  const keyIndicator = formatDetectedKeyIndicator(detectedKey);

  // 60fps DOM-direct kick activity meter inside the Beat tab (zero React re-renders)
  useEffect(() => {
    if (!subscribeBeatMetrics || activeGroup !== 'beat') return;
    return subscribeBeatMetrics((metrics) => {
      const kickPulse =
        typeof metrics.kickPulse === 'number' && Number.isFinite(metrics.kickPulse)
          ? Math.min(1, Math.max(0, metrics.kickPulse))
          : Math.min(1, Math.max(0, metrics.beatPulse));
      const fillEl = beatFadeMeterFillRef.current;
      if (fillEl) {
        const pct = Math.round(kickPulse * 100);
        fillEl.style.width = `${pct}%`;
      }
      const ledEl = beatFadeKickLedRef.current;
      if (ledEl) {
        ledEl.style.opacity = metrics.isKick || kickPulse > 0.35 ? '1' : '0.28';
      }
    });
  }, [subscribeBeatMetrics, activeGroup]);

  // Automatically switch to the matching workspace and expand requested section(s)
  useEffect(() => {
    if (!requestedExpand || requestedExpand.ids.length === 0) return;
    setActiveGroup(resolveGroupIdForSection(requestedExpand.ids[0]));
    setOpenSections((prev) => {
      const next = { ...prev };
      for (const id of requestedExpand.ids) {
        next[id] = true;
      }
      return next;
    });
  }, [requestedExpand]);

  useEffect(() => {
    const refreshPresets = () => {
      setSavedPresets(readSavedPresets());
    };
    window.addEventListener('signal:presets-updated', refreshPresets);
    return () => window.removeEventListener('signal:presets-updated', refreshPresets);
  }, []);

  const activeDimensions = getResolutionDimensions(config.aspectRatio, config.exportResolution);
  const resolvedTrim = resolveAudioTrimRange(config.audioTrim, duration);
  const resolvedOffset = normalizeVisualizerOffset(config.visualizerOffset);
  const offsetIsCentered = isDefaultVisualizerOffset(resolvedOffset);
  const resolvedVisChanges = normalizeVisualizerChanges(config.visualizerChanges);
  const visChangesAreDefault = isDefaultVisualizerChanges(resolvedVisChanges);
  const trimStartPct = duration > 0 ? (resolvedTrim.startSec / duration) * 100 : 0;
  const trimEndPct = duration > 0 ? (resolvedTrim.endSec / duration) * 100 : 100;

  const activeTemplate =
    VISUALIZER_TEMPLATES.find((t) => t.id === config.template) ?? VISUALIZER_TEMPLATES[0];
  const activeWaveformStyle = getWaveformStyleMeta(normalizeWaveformStyle(config.waveformStyle));
  const activeLyricStyle =
    LYRIC_TEMPLATES.find((s) => s.id === config.lyricStyle) ?? LYRIC_TEMPLATES[0];

  const sectionStateCtx = {
    duration,
    isDemoTrack,
    hasBackgroundImage: Boolean(backgroundImageUrl),
    hasPresetDraftOrSelection: Boolean(selectedPresetId || presetNameDraft.trim()),
  };

  const modifiedMap: Record<InspectorSectionId, boolean> = {
    audio: isSectionModified('audio', config, sectionStateCtx),
    'audio-editor': isSectionModified('audio-editor', config, sectionStateCtx),
    'audio-effects': isSectionModified('audio-effects', config, sectionStateCtx),
    templates: isSectionModified('templates', config, sectionStateCtx),
    'lighting-motion': isSectionModified('lighting-motion', config, sectionStateCtx),
    'cinema-fx': isSectionModified('cinema-fx', config, sectionStateCtx),
    appearance: isSectionModified('appearance', config, sectionStateCtx),
    background: isSectionModified('background', config, sectionStateCtx),
    transform: isSectionModified('transform', config, sectionStateCtx),
    beat: isSectionModified('beat', config, sectionStateCtx),
    'lyrics-style': isSectionModified('lyrics-style', config, sectionStateCtx),
    'text-appearance': isSectionModified('text-appearance', config, sectionStateCtx),
    presets: isSectionModified('presets', config, sectionStateCtx),
  };

  const anySectionModified = Object.values(modifiedMap).some(Boolean);
  const activeGroupMeta =
    INSPECTOR_GROUPS.find((g) => g.id === activeGroup) ?? INSPECTOR_GROUPS[0];
  const activeGroupSections = INSPECTOR_SECTIONS.filter((s) => s.group === activeGroup);
  const allOpen = activeGroupSections.every((s) => openSections[s.id]);

  const handleToggleSection = (id: InspectorSectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleAllSections = () => {
    const target = !allOpen;
    setOpenSections((prev) => {
      const next = { ...prev };
      for (const s of activeGroupSections) {
        next[s.id] = target;
      }
      return next;
    });
  };

  const handleResetSection = (id: InspectorSectionId) => {
    if (id === 'background') {
      onRemoveBackgroundImage();
    }
    if (id === 'presets') {
      setPresetNameDraft('');
      setSelectedPresetId('');
    }
    if (id === 'audio') {
      setTrimStartDraft(null);
      setTrimEndDraft(null);
    }
    if (id === 'beat') {
      setBpmDraft(null);
    }
    if (id === 'transform') {
      setScaleDraft(null);
    }
    const patch = getSectionResetPatch(id, { isDemoTrack });
    if (Object.keys(patch).length > 0) {
      onUpdateConfig(patch);
    }
  };

  const handleResetAllSections = () => {
    onRemoveBackgroundImage();
    setPresetNameDraft('');
    setSelectedPresetId('');
    setTrimStartDraft(null);
    setTrimEndDraft(null);
    setBpmDraft(null);
    setScaleDraft(null);
    onUpdateConfig(
      getFullStudioResetPatch({
        preserveAudioTrackMeta: !isDemoTrack,
      })
    );
  };

  const galleryEntries = buildPresetGalleryEntries(savedPresets);
  const matchedGalleryEntry =
    galleryEntries.find((entry) => doesConfigMatchPreset(config, entry.config)) ?? null;
  const filteredGalleryEntries = galleryEntries.filter((entry) => {
    if (presetGalleryFilter === 'custom') return !entry.isBuiltIn;
    if (presetGalleryFilter === 'studio' && !entry.isBuiltIn) return false;
    if (presetStyleCategory !== 'all') {
      return entry.isBuiltIn && entry.category === presetStyleCategory;
    }
    return true;
  });

  const handleSavePreset = () => {
    const result = savePreset(presetNameDraft, config);
    if (!result) return;
    setSavedPresets(result.presets);
    setSelectedPresetId(result.saved.id);
    setPresetNameDraft('');
    if (presetGalleryFilter === 'studio') {
      setPresetGalleryFilter('all');
    }
  };

  const handleApplyGalleryPreset = (entry: PresetGalleryEntry) => {
    setSelectedPresetId(entry.id);
    onUpdateConfig(applyPresetToConfig(config, entry.config));
  };

  const handleOverwritePreset = (presetName: string) => {
    const result = savePreset(presetName, config);
    if (!result) return;
    setSavedPresets(result.presets);
    setSelectedPresetId(result.saved.id);
  };

  const handleDeletePresetById = (presetId: string) => {
    const next = deletePreset(presetId);
    setSavedPresets(next);
    if (selectedPresetId === presetId) {
      setSelectedPresetId('');
    }
  };

  const getSectionSummary = (id: InspectorSectionId): string => {
    switch (id) {
      case 'audio':
        return resolvedTrim.isTrimmed
          ? `${resolvedTrim.trimmedDuration.toFixed(1)}s trim`
          : isDemoTrack
            ? 'Demo loop'
            : `${Math.round(duration)}s track`;
      case 'audio-editor':
        return summarizeAudioMaster(config.audioMaster);
      case 'templates':
        return activeWaveformStyle.id !== 'auto'
          ? `${activeTemplate.name} · ${activeWaveformStyle.shortLabel}`
          : activeTemplate.name;
      case 'lighting-motion': {
        const base = `${formatOuterGlowPct(config.outerGlowIntensity)} · ${formatMotionBlurPct(config.motionBlur, config.motionBlurEnabled)}`;
        return config.chromaticAberrationEnabled ? `${base} · CA` : base;
      }
      case 'cinema-fx': {
        const fx = normalizeCinemaFx(config.cinemaFx);
        if (isDefaultCinemaFx(fx)) return 'Standard Optics';
        const tags: string[] = [];
        if (fx.letterbox !== 'off') tags.push(fx.letterbox);
        if (fx.mirrorMode !== 'off') tags.push(fx.mirrorMode === 'quad' ? 'Quad' : 'Mirror');
        if (fx.filmGrain > 0.01) tags.push('Grain');
        if (fx.scanlines > 0.01) tags.push('CRT');
        if (fx.hueShiftDeg !== 0 || fx.saturationPct !== 100) tags.push('Grade');
        if (fx.watermarkText) tags.push('Tag');
        return tags.length > 0 ? tags.slice(0, 3).join(' · ') : 'Custom Optics';
      }
      case 'appearance':
        return `${config.aspectRatio} · ${activeDimensions.label}`;
      case 'background':
        return backgroundImageUrl ? 'Custom image' : 'None';
      case 'transform': {
        if (offsetIsCentered && visChangesAreDefault) return 'Centered';
        const parts: string[] = [];
        if (!offsetIsCentered) {
          parts.push(
            `${formatVisualizerOffsetPct(resolvedOffset.x)}, ${formatVisualizerOffsetPct(resolvedOffset.y)}`
          );
        }
        if (Math.abs(resolvedVisChanges.scale - 1) >= 0.01) {
          parts.push(`${Math.round(resolvedVisChanges.scale * 100)}%`);
        }
        if (resolvedVisChanges.rotationDeg !== 0) {
          parts.push(
            resolvedVisChanges.rotationDeg > 0
              ? `+${resolvedVisChanges.rotationDeg}°`
              : `${resolvedVisChanges.rotationDeg}°`
          );
        }
        if (parts.length > 0) return parts.join(' · ');
        return resolvedVisChanges.autoChangeMode !== 'off' ? 'Auto-Switch' : 'Custom';
      }
      case 'beat': {
        const bpmLabel = config.bpmOverride ? `${config.bpmOverride} BPM` : `${suggestedBpm} Auto`;
        const fx: string[] = [];
        if (config.beatPulseOverlayEnabled) fx.push('CA');
        if (resolvedBeatFade.enabled) fx.push('Fade');
        if (config.strobeEnabled) fx.push('Strobe');
        return fx.length > 0 ? `${bpmLabel} · ${fx.join('+')}` : bpmLabel;
      }
      case 'audio-effects':
        return isDefaultAudioEffects(config.audioEffects)
          ? 'Full range'
          : `${formatFrequencyHz(config.audioEffects.highPassHz)}–${formatFrequencyHz(config.audioEffects.lowPassHz)}`;
      case 'lyrics-style':
        return !config.showLyrics
          ? 'Hidden'
          : config.lyricPosition === 'custom'
            ? `${activeLyricStyle.label} · Custom`
            : activeLyricStyle.label;
      case 'text-appearance': {
        const ta = normalizeLyricTextAppearance(config.textAppearance);
        if (isDefaultLyricTextAppearance(ta)) {
          return 'Bold · 0px';
        }
        const spacingShort =
          ta.letterSpacingPx > 0 ? `+${ta.letterSpacingPx}px` : `${ta.letterSpacingPx}px`;
        return `${getLyricFontWeightLabel(ta.fontWeight)} · ${spacingShort} · ${Math.round(ta.shadowIntensity * 100)}%`;
      }
      case 'presets':
        return matchedGalleryEntry
          ? matchedGalleryEntry.name
          : `${savedPresets.length} custom · ${BUILTIN_STUDIO_PRESETS.length} studio`;
    }
  };

  const sectionMeta = (id: InspectorSectionId) =>
    INSPECTOR_SECTIONS.find((s) => s.id === id)!;

  return (
    <aside
      aria-label="Visualizer studio controls"
      data-testid="inspector-sidebar"
      className="w-full md:w-[332px] lg:w-[356px] h-full border-r border-[var(--studio-border)] bg-[var(--studio-panel)] flex flex-col shrink-0 min-h-0"
    >
      {/* Top Workspace Header + Dedicated 5-Function Tab Switcher */}
      <div className="px-4 pt-3.5 pb-3 border-b border-[var(--studio-border)] bg-[var(--studio-panel)] space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-[var(--studio-ink)] tracking-tight">
              Studio Controls
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {activeGroupSections.length > 1 && (
              <button
                type="button"
                data-testid="toggle-all-sections-btn"
                onClick={handleToggleAllSections}
                className="px-2 py-1 text-[10.5px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-md transition-colors whitespace-nowrap"
              >
                {allOpen ? 'Collapse' : 'Expand All'}
              </button>
            )}
            <button
              type="button"
              data-testid="reset-all-sections-btn"
              disabled={!anySectionModified}
              onClick={handleResetAllSections}
              title="Reset all studio controls back to default"
              className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium text-[var(--studio-accent)] hover:text-[var(--studio-ink)] bg-[var(--studio-elevated)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)] disabled:opacity-35 disabled:pointer-events-none rounded-md transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* 5 Clearly Separated Studio Workspaces */}
        <div
          role="tablist"
          aria-label="Studio control workspaces"
          className="grid grid-cols-5 gap-1 bg-[var(--studio-bg)] p-1 rounded-xl border border-[var(--studio-border)]"
        >
          {INSPECTOR_GROUPS.map((group) => {
            const active = activeGroup === group.id;
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`inspector-tab-${group.id}`}
                onClick={() => setActiveGroup(group.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[10.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                  active
                    ? 'bg-[var(--studio-panel)] text-[var(--studio-ink)] border border-[var(--studio-border-strong)]'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border border-transparent'
                }`}
              >
                <span className={active ? 'text-[var(--studio-accent)]' : 'text-[var(--studio-ink-muted)]'}>
                  <GroupIcon id={group.id} />
                </span>
                <span>{group.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Active Workspace Description Strip */}
        <div
          data-testid="active-workspace-banner"
          className="flex items-start justify-between gap-2 pt-0.5"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11.5px] font-semibold text-[var(--studio-ink)]">
                {activeGroupMeta.label}
              </span>
              <span className="text-[10.5px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                · {activeGroupSections.length}{' '}
                {activeGroupSections.length === 1 ? 'panel' : 'panels'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--studio-ink-muted)] leading-snug mt-0.5">
              {activeGroupMeta.description}
            </p>
          </div>
        </div>
      </div>

      {/* Scrollable Active Workspace Accordion Stack */}
      <div className="flex-1 overflow-y-auto studio-scroll px-3 py-3 space-y-2.5">
        {activeGroup === 'audio' && (
          <div data-testid="inspector-group-audio" className="space-y-2.5 pb-2">

        {/* 1. Audio Track & Trim */}
        <InspectorSectionDropdown
          {...sectionMeta('audio')}
          icon={<SectionIcon id="audio" />}
          summary={getSectionSummary('audio')}
          isOpen={openSections.audio}
          isModified={modifiedMap.audio}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
            aria-label="Upload song audio file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadFile(file);
              e.target.value = '';
            }}
          />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2130] border border-[rgba(234,241,255,0.12)] rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
            >
              <Upload className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
              <span>Upload Song</span>
            </button>
            {!isDemoTrack ? (
              <button
                type="button"
                onClick={onLoadDemo}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] bg-[#07090e] hover:bg-[#141821] border border-[rgba(234,241,255,0.1)] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Demo Loop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onLoadDemo}
                title="Reload demo loop"
                className="px-2.5 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] bg-[#07090e] hover:bg-[#141821] border border-[rgba(234,241,255,0.1)] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
              >
                Demo Active
              </button>
            )}
          </div>

          <p className="text-[11px] text-[#a0a5b4] truncate" title={fileName}>
            Current file: <span className="text-[#f5f5f8]">{fileName}</span>
          </p>

          <div className="grid grid-cols-1 gap-2">
            <div className="flex items-center gap-2">
              <label htmlFor="track-title-input" className="w-16 text-[11px] text-[#a0a5b4] shrink-0">
                Song Title
              </label>
              <input
                id="track-title-input"
                type="text"
                value={config.trackTitle}
                onChange={(e) => onUpdateConfig({ trackTitle: e.target.value })}
                placeholder="Song title shown on video"
                className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] placeholder:text-[#7b8394] focus:outline-none focus:border-[#00d8ff]"
              />
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="artist-name-input" className="w-16 text-[11px] text-[#a0a5b4] shrink-0">
                Artist
              </label>
              <input
                id="artist-name-input"
                type="text"
                value={config.artistName}
                onChange={(e) => onUpdateConfig({ artistName: e.target.value })}
                placeholder="Artist name shown on video"
                className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] placeholder:text-[#7b8394] focus:outline-none focus:border-[#00d8ff]"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-16 text-[11px] text-[#a0a5b4] shrink-0">Music Key</span>
              <div
                data-testid="detected-key-readout"
                aria-label="Detected musical key"
                className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-1 text-xs bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded-md"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Music2 className="w-3.5 h-3.5 text-[#00d8ff] shrink-0" aria-hidden="true" />
                  <span
                    className={`truncate font-medium ${
                      keyIndicator.detected ? 'text-[#f5f5f8]' : 'text-[#7b8394]'
                    }`}
                  >
                    {keyIndicator.label}
                  </span>
                </span>
                {keyIndicator.detected && (
                  <div className="inline-flex items-center gap-1.5 shrink-0">
                    {keyIndicator.camelot && (
                      <span
                        data-testid="detected-key-camelot"
                        className="px-1.5 py-0.25 rounded bg-[#00d8ff]/12 border border-[#00d8ff]/30 font-mono text-[10px] font-semibold text-[#00d8ff]"
                        title={`Camelot Wheel harmonic code: ${keyIndicator.camelot}`}
                      >
                        {keyIndicator.camelot}
                      </span>
                    )}
                    <span
                      data-testid="detected-key-confidence"
                      className="font-mono tabular-nums text-[11px] text-[#a0a5b4]"
                      title={`Harmonic correlation: ${keyIndicator.confidencePct}%`}
                    >
                      {keyIndicator.confidencePct}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Audio Trimming & Live Spectrum */}
          <div
            data-testid="audio-trim-panel"
            className="pt-2.5 border-t border-[rgba(234,241,255,0.08)] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-neutral-200 whitespace-nowrap">
                <Scissors className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                <span>Audio Trim</span>
              </span>
              <div className="flex items-center gap-2 min-w-0">
                <span
                  data-testid="trim-range-readout"
                  className="font-mono tabular-nums text-[11px] text-[#a0a5b4] truncate"
                >
                  {formatTimecode(resolvedTrim.startSec)} – {formatTimecode(resolvedTrim.endSec)} ({resolvedTrim.trimmedDuration.toFixed(1)}s)
                </span>
                {resolvedTrim.isTrimmed && (
                  <button
                    type="button"
                    data-testid="trim-reset-btn"
                    onClick={() => onUpdateConfig({ audioTrim: DEFAULT_AUDIO_TRIM })}
                    className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff] transition-colors whitespace-nowrap shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Full-track waveform trim preview */}
            <div
              aria-hidden="true"
              className="relative h-8 flex items-center gap-[1.5px] px-1 rounded-md bg-[#07090e] border border-[rgba(234,241,255,0.1)] overflow-hidden"
            >
              {fullTrackPeaks.map((peak, idx) => {
                const pct = (idx / Math.max(1, fullTrackPeaks.length)) * 100;
                const inside = pct >= trimStartPct && pct <= trimEndPct;
                return (
                  <div
                    key={idx}
                    className="flex-1 rounded-full transition-colors"
                    style={{
                      height: `${Math.round(peak * 80)}%`,
                      backgroundColor: inside ? '#00D8FF' : 'rgba(234,241,255,0.14)',
                    }}
                  />
                );
              })}
              <div
                className="absolute top-0 bottom-0 bg-[#00d8ff]/10 border-x border-[#00d8ff]/50 pointer-events-none"
                style={{
                  left: `${trimStartPct}%`,
                  width: `${Math.max(0, trimEndPct - trimStartPct)}%`,
                }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#00d8ff] pointer-events-none"
                style={{ left: `${trimStartPct}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#e273ee] pointer-events-none"
                style={{ left: `${Math.min(99.5, trimEndPct)}%` }}
              />
            </div>

            {/* Real-time audio input frequency bar graph (RTA) */}
            <FrequencyBarGraph
              isPlaying={isPlaying}
              primaryColor={palettePrimary}
              secondaryColor={paletteSecondary}
              subscribeFrequencyData={subscribeFrequencyData}
            />

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="trim-start-input"
                  className="w-10 text-[11px] text-[#a0a5b4] shrink-0"
                >
                  Start
                </label>
                <input
                  id="trim-start-slider"
                  data-testid="trim-start-slider"
                  type="range"
                  aria-label="Trim start time in seconds"
                  min={0}
                  max={Math.max(0, Number((resolvedTrim.endSec - MIN_AUDIO_TRIM_SECONDS).toFixed(1)))}
                  step={0.1}
                  disabled={duration <= MIN_AUDIO_TRIM_SECONDS}
                  value={resolvedTrim.startSec}
                  onChange={(e) =>
                    onUpdateConfig({
                      audioTrim: updateAudioTrimStart(
                        config.audioTrim,
                        Number(e.target.value),
                        duration
                      ),
                    })
                  }
                  className="flex-1 min-w-0 studio-slider"
                />
                <input
                  id="trim-start-input"
                  data-testid="trim-start-input"
                  type="number"
                  aria-label="Trim start seconds"
                  min={0}
                  max={Math.max(0, Number((resolvedTrim.endSec - MIN_AUDIO_TRIM_SECONDS).toFixed(1)))}
                  step={0.1}
                  disabled={duration <= MIN_AUDIO_TRIM_SECONDS}
                  value={trimStartDraft ?? resolvedTrim.startSec.toFixed(1)}
                  onFocus={() => setTrimStartDraft(resolvedTrim.startSec.toFixed(1))}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setTrimStartDraft(raw);
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed) && raw.trim() !== '') {
                      onUpdateConfig({
                        audioTrim: updateAudioTrimStart(config.audioTrim, parsed, duration),
                      });
                    }
                  }}
                  onBlur={() => {
                    if (trimStartDraft !== null) {
                      const parsed = Number(trimStartDraft);
                      if (Number.isFinite(parsed) && trimStartDraft.trim() !== '') {
                        onUpdateConfig({
                          audioTrim: updateAudioTrimStart(config.audioTrim, parsed, duration),
                        });
                      }
                      setTrimStartDraft(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  className="w-14 px-1.5 py-1 text-[11px] font-mono tabular-nums text-center bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="trim-end-input"
                  className="w-10 text-[11px] text-[#a0a5b4] shrink-0"
                >
                  End
                </label>
                <input
                  id="trim-end-slider"
                  data-testid="trim-end-slider"
                  type="range"
                  aria-label="Trim end time in seconds"
                  min={Math.min(duration, Number((resolvedTrim.startSec + MIN_AUDIO_TRIM_SECONDS).toFixed(1)))}
                  max={Math.max(MIN_AUDIO_TRIM_SECONDS, Number(duration.toFixed(1)))}
                  step={0.1}
                  disabled={duration <= MIN_AUDIO_TRIM_SECONDS}
                  value={resolvedTrim.endSec}
                  onChange={(e) =>
                    onUpdateConfig({
                      audioTrim: updateAudioTrimEnd(
                        config.audioTrim,
                        Number(e.target.value),
                        duration
                      ),
                    })
                  }
                  className="flex-1 min-w-0 studio-slider"
                />
                <input
                  id="trim-end-input"
                  data-testid="trim-end-input"
                  type="number"
                  aria-label="Trim end seconds"
                  min={Math.min(duration, Number((resolvedTrim.startSec + MIN_AUDIO_TRIM_SECONDS).toFixed(1)))}
                  max={Math.max(MIN_AUDIO_TRIM_SECONDS, Number(duration.toFixed(1)))}
                  step={0.1}
                  disabled={duration <= MIN_AUDIO_TRIM_SECONDS}
                  value={trimEndDraft ?? resolvedTrim.endSec.toFixed(1)}
                  onFocus={() => setTrimEndDraft(resolvedTrim.endSec.toFixed(1))}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setTrimEndDraft(raw);
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed) && raw.trim() !== '') {
                      onUpdateConfig({
                        audioTrim: updateAudioTrimEnd(config.audioTrim, parsed, duration),
                      });
                    }
                  }}
                  onBlur={() => {
                    if (trimEndDraft !== null) {
                      const parsed = Number(trimEndDraft);
                      if (Number.isFinite(parsed) && trimEndDraft.trim() !== '') {
                        onUpdateConfig({
                          audioTrim: updateAudioTrimEnd(config.audioTrim, parsed, duration),
                        });
                      }
                      setTrimEndDraft(null);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  className="w-14 px-1.5 py-1 text-[11px] font-mono tabular-nums text-center bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>
            </div>
          </div>
        </InspectorSectionDropdown>

        {/* 2. Pro Audio Editor (Audible + Export Mastering) */}
        {(() => {
          const master = normalizeAudioMaster(config.audioMaster);
          const updateMaster = (patch: Partial<typeof master>) =>
            onUpdateConfig({
              audioMaster: normalizeAudioMaster(master, patch),
            });
          return (
            <InspectorSectionDropdown
              {...sectionMeta('audio-editor')}
              icon={<SectionIcon id="audio-editor" />}
              summary={getSectionSummary('audio-editor')}
              isOpen={openSections['audio-editor']}
              isModified={modifiedMap['audio-editor']}
              onToggle={handleToggleSection}
              onReset={handleResetSection}
            >
              <div data-testid="pro-audio-editor" className="space-y-3">
                {/* Master Bypass & Loudness Normalize Row */}
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.1)]">
                  <div className="min-w-0">
                    <span className="block text-xs font-medium text-[#f5f5f8]">
                      Mastering Engine
                    </span>
                    <span className="block text-[10px] text-[#8d96aa]">
                      Applied live &amp; baked into exported audio
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="audio-master-bypass-toggle"
                    aria-pressed={!master.bypass}
                    onClick={() => updateMaster({ bypass: !master.bypass })}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      master.bypass
                        ? 'bg-[#1a1f2d] text-[#a0a5b4] border border-[rgba(234,241,255,0.14)]'
                        : 'bg-[#00d8ff]/18 text-[#00d8ff] border border-[#00d8ff]/50'
                    }`}
                  >
                    {master.bypass ? 'Bypassed' : 'Active'}
                  </button>
                </div>

                {/* 1-Click Mastering Presets */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-[#a0a5b4]">
                    Quick Mastering Presets
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {AUDIO_MASTER_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`audio-master-preset-${preset.id}`}
                        title={preset.description}
                        onClick={() =>
                          onUpdateConfig({
                            audioMaster: normalizeAudioMaster(master, {
                              ...preset.config,
                              bypass: false,
                            }),
                          })
                        }
                        className="px-2.5 py-1.5 text-left rounded-md bg-[#07090e] hover:bg-[#141a28] border border-[rgba(234,241,255,0.11)] hover:border-[#00d8ff]/45 transition-colors"
                      >
                        <span className="block text-[11px] font-semibold text-[#f5f5f8] truncate">
                          {preset.name}
                        </span>
                        <span className="block text-[10px] text-[#8d96aa] truncate">
                          {preset.description}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Master Output Gain & Loudness Normalize */}
                <div className="space-y-2 pt-2 border-t border-[rgba(234,241,255,0.08)]">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <label htmlFor="master-gain-slider" className="text-neutral-200 font-medium">
                        Master Output Gain
                      </label>
                      <span
                        data-testid="master-gain-readout"
                        className="font-mono tabular-nums text-[11px] text-[#00d8ff]"
                      >
                        {formatDbValue(master.volumeDb)}
                      </span>
                    </div>
                    <input
                      id="master-gain-slider"
                      data-testid="master-gain-slider"
                      type="range"
                      min={AUDIO_MASTER_LIMITS.minVolumeDb}
                      max={AUDIO_MASTER_LIMITS.maxVolumeDb}
                      step={0.5}
                      value={master.volumeDb}
                      onChange={(e) => updateMaster({ volumeDb: Number(e.target.value) })}
                      className="w-full studio-slider"
                    />
                  </div>

                  <label className="flex items-center justify-between text-xs text-neutral-200 cursor-pointer pt-0.5">
                    <span className="min-w-0">
                      <span className="block">Loudness Normalize (-14 LUFS)</span>
                      <span className="block text-[10px] text-[#8d96aa]">
                        Balances export volume to streaming loudness standard
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      data-testid="master-normalize-checkbox"
                      checked={master.normalizePeak}
                      onChange={(e) => updateMaster({ normalizePeak: e.target.checked })}
                      className="accent-[#00d8ff] w-4 h-4 rounded shrink-0 ml-2"
                    />
                  </label>
                </div>

                {/* 3-Band Mastering EQ */}
                <div className="space-y-2 pt-2 border-t border-[rgba(234,241,255,0.08)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-200">
                      3-Band Mastering EQ
                    </span>
                    {(master.bassDb !== 0 || master.midDb !== 0 || master.trebleDb !== 0) && (
                      <button
                        type="button"
                        onClick={() => updateMaster({ bassDb: 0, midDb: 0, trebleDb: 0 })}
                        className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff]"
                      >
                        Flat EQ
                      </button>
                    )}
                  </div>

                  {(
                    [
                      { key: 'bassDb', label: 'Bass (120 Hz)', value: master.bassDb },
                      { key: 'midDb', label: 'Midrange (1.2 kHz)', value: master.midDb },
                      { key: 'trebleDb', label: 'Treble (6.5 kHz)', value: master.trebleDb },
                    ] as const
                  ).map((band) => (
                    <div key={band.key}>
                      <div className="flex items-center justify-between text-[11px] mb-0.5">
                        <label htmlFor={`master-eq-${band.key}`} className="text-neutral-300">
                          {band.label}
                        </label>
                        <span
                          data-testid={`master-eq-${band.key}-readout`}
                          className="font-mono tabular-nums text-neutral-300"
                        >
                          {formatDbValue(band.value)}
                        </span>
                      </div>
                      <input
                        id={`master-eq-${band.key}`}
                        data-testid={`master-eq-${band.key}-slider`}
                        type="range"
                        min={AUDIO_MASTER_LIMITS.minEqDb}
                        max={AUDIO_MASTER_LIMITS.maxEqDb}
                        step={0.5}
                        value={band.value}
                        onChange={(e) =>
                          updateMaster({ [band.key]: Number(e.target.value) })
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  ))}
                </div>

                {/* Stereo Balance / Pan */}
                <div className="space-y-1 pt-2 border-t border-[rgba(234,241,255,0.08)]">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="master-pan-slider" className="text-neutral-200 font-medium">
                      Stereo Balance (Pan)
                    </label>
                    <div className="flex items-center gap-2">
                      {Math.abs(master.pan) >= 0.01 && (
                        <button
                          type="button"
                          onClick={() => updateMaster({ pan: 0 })}
                          className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff]"
                        >
                          Center
                        </button>
                      )}
                      <span
                        data-testid="master-pan-readout"
                        className="font-mono tabular-nums text-[11px] text-neutral-300"
                      >
                        {formatPanValue(master.pan)}
                      </span>
                    </div>
                  </div>
                  <input
                    id="master-pan-slider"
                    data-testid="master-pan-slider"
                    type="range"
                    min={AUDIO_MASTER_LIMITS.minPan}
                    max={AUDIO_MASTER_LIMITS.maxPan}
                    step={0.05}
                    value={master.pan}
                    onChange={(e) => updateMaster({ pan: Number(e.target.value) })}
                    className="w-full studio-slider"
                  />
                </div>

                {/* Dynamics Compressor */}
                <div className="space-y-1.5 pt-2 border-t border-[rgba(234,241,255,0.08)]">
                  <span className="block text-xs font-medium text-neutral-200">
                    Dynamics Compressor
                  </span>
                  <div className="grid grid-cols-2 gap-1 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
                    {Object.values(AUDIO_COMPRESSOR_PRESETS).map((comp) => {
                      const active = master.compressor === comp.id;
                      const compTip =
                        comp.id === 'off'
                          ? 'No dynamic range compression'
                          : `${comp.ratio}:1 ratio at ${comp.thresholdDb} dB threshold (+${comp.makeupDb} dB makeup)`;
                      return (
                        <button
                          key={comp.id}
                          type="button"
                          data-testid={`master-comp-${comp.id}`}
                          aria-pressed={active}
                          title={compTip}
                          onClick={() => updateMaster({ compressor: comp.id })}
                          className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/45'
                              : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                          }`}
                        >
                          {comp.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Clip Fade In & Fade Out */}
                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[rgba(234,241,255,0.08)]">
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <label htmlFor="master-fade-in" className="text-neutral-300">
                        Fade In
                      </label>
                      <span
                        data-testid="master-fade-in-readout"
                        className="font-mono tabular-nums text-neutral-300"
                      >
                        {master.fadeInSec.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      id="master-fade-in"
                      data-testid="master-fade-in-slider"
                      type="range"
                      min={0}
                      max={AUDIO_MASTER_LIMITS.maxFadeSec}
                      step={0.2}
                      value={master.fadeInSec}
                      onChange={(e) => updateMaster({ fadeInSec: Number(e.target.value) })}
                      className="w-full studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <label htmlFor="master-fade-out" className="text-neutral-300">
                        Fade Out
                      </label>
                      <span
                        data-testid="master-fade-out-readout"
                        className="font-mono tabular-nums text-neutral-300"
                      >
                        {master.fadeOutSec.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      id="master-fade-out"
                      data-testid="master-fade-out-slider"
                      type="range"
                      min={0}
                      max={AUDIO_MASTER_LIMITS.maxFadeSec}
                      step={0.2}
                      value={master.fadeOutSec}
                      onChange={(e) => updateMaster({ fadeOutSec: Number(e.target.value) })}
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              </div>
            </InspectorSectionDropdown>
          );
        })()}

        {/* 3. Visualizer Frequency Filter */}
        <InspectorSectionDropdown
          {...sectionMeta('audio-effects')}
          icon={<SectionIcon id="audio-effects" />}
          summary={getSectionSummary('audio-effects')}
          isOpen={openSections['audio-effects']}
          isModified={modifiedMap['audio-effects']}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-0.5">
                <label htmlFor="audio-high-pass" className="text-neutral-200">
                  High-Pass Filter (Cut Low Bass)
                </label>
                <span className="font-mono tabular-nums text-neutral-400">
                  {formatFrequencyHz(config.audioEffects.highPassHz)}
                </span>
              </div>
              <input
                id="audio-high-pass"
                type="range"
                min={AUDIO_EFFECTS_LIMITS.minHighPassHz}
                max={AUDIO_EFFECTS_LIMITS.maxHighPassHz}
                step={20}
                value={config.audioEffects.highPassHz}
                onChange={(e) => {
                  const next: AudioEffectsConfig = normalizeAudioEffects(config.audioEffects, {
                    highPassHz: Number(e.target.value),
                  });
                  onUpdateConfig({ audioEffects: next });
                }}
                className="w-full studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-0.5">
                <label htmlFor="audio-low-pass" className="text-neutral-200">
                  Low-Pass Filter (Cut High Treble)
                </label>
                <span className="font-mono tabular-nums text-neutral-400">
                  {formatFrequencyHz(config.audioEffects.lowPassHz)}
                </span>
              </div>
              <input
                id="audio-low-pass"
                type="range"
                min={AUDIO_EFFECTS_LIMITS.minLowPassHz}
                max={AUDIO_EFFECTS_LIMITS.maxLowPassHz}
                step={100}
                value={config.audioEffects.lowPassHz}
                onChange={(e) => {
                  const next: AudioEffectsConfig = normalizeAudioEffects(config.audioEffects, {
                    lowPassHz: Number(e.target.value),
                  });
                  onUpdateConfig({ audioEffects: next });
                }}
                className="w-full studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-0.5">
                <label htmlFor="audio-gain" className="text-neutral-200">
                  Visualizer Input Gain
                </label>
                <span className="font-mono tabular-nums text-neutral-400">
                  {config.audioEffects.gain.toFixed(1)}x
                </span>
              </div>
              <p className="text-[11px] text-[#8d96aa] mb-1.5">
                Boosts bar heights without changing song volume.
              </p>
              <input
                id="audio-gain"
                type="range"
                min={AUDIO_EFFECTS_LIMITS.minGain}
                max={AUDIO_EFFECTS_LIMITS.maxGain}
                step={0.1}
                value={config.audioEffects.gain}
                onChange={(e) => {
                  const next: AudioEffectsConfig = normalizeAudioEffects(config.audioEffects, {
                    gain: Number(e.target.value),
                  });
                  onUpdateConfig({ audioEffects: next });
                }}
                className="w-full studio-slider"
              />
            </div>
          </div>
        </InspectorSectionDropdown>
          </div>
        )}

        {activeGroup === 'visuals' && (
          <div data-testid="inspector-group-visuals" className="space-y-2.5 pb-2">
        {/* 4. Visualizer Style */}
        <InspectorSectionDropdown
          {...sectionMeta('templates')}
          icon={<SectionIcon id="templates" />}
          summary={getSectionSummary('templates')}
          isOpen={openSections.templates}
          isModified={modifiedMap.templates}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          {/* Waveform Style Selector */}
          <div
            data-testid="waveform-style-selector"
            className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#f5f5f8]">Waveform Style</span>
              <span
                data-testid="waveform-style-readout"
                className="font-mono text-[11px] text-[#82e5ff]"
              >
                {activeWaveformStyle.label}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1" role="group" aria-label="Waveform Style">
              {WAVEFORM_STYLE_OPTIONS.map((styleOpt) => {
                const isSelected = activeWaveformStyle.id === styleOpt.id;
                return (
                  <button
                    key={styleOpt.id}
                    type="button"
                    data-testid={`waveform-style-${styleOpt.id}`}
                    title={styleOpt.description}
                    aria-label={`Waveform Style: ${styleOpt.label}`}
                    aria-pressed={isSelected}
                    onClick={() => onUpdateConfig({ waveformStyle: styleOpt.id })}
                    className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-md border text-[10px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
                      isSelected
                        ? 'bg-[#00d8ff]/15 border-[#00d8ff] text-[#f5f5f8]'
                        : 'bg-[#0c1018] border-[rgba(234,241,255,0.08)] text-[#9aa4b8] hover:border-[rgba(226,115,238,0.45)] hover:text-[#f5f5f8]'
                    }`}
                  >
                    <span className={isSelected ? 'text-[#00d8ff]' : 'text-[#7b8394]'}>
                      <WaveformStyleIcon id={styleOpt.id} />
                    </span>
                    <span className="truncate max-w-full leading-none">{styleOpt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#848ea3] leading-snug">
              {activeWaveformStyle.description}
            </p>
          </div>

          {/* Template Transition Selector & Duration Control */}
          <div
            data-testid="template-transition-panel"
            className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#f5f5f8]">Template Transition</span>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  data-testid="template-transition-readout"
                  className="font-mono tabular-nums text-[11px] text-[#82e5ff]"
                >
                  {resolvedTransition.type === 'none'
                    ? 'Cut'
                    : `${activeTransitionOption.shortLabel} · ${formatTransitionDuration(resolvedTransition.durationSec)}`}
                </span>
                {onPreviewTemplateTransition && (
                  <button
                    type="button"
                    data-testid="template-transition-preview-btn"
                    disabled={resolvedTransition.type === 'none'}
                    onClick={onPreviewTemplateTransition}
                    title="Preview the selected transition effect on stage"
                    aria-label="Preview template transition"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0c1018] border border-[rgba(234,241,255,0.12)] text-[10px] font-medium text-[#cbd5e1] hover:border-[#00d8ff]/50 hover:text-[#f5f5f8] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                  >
                    <Play className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>Preview</span>
                  </button>
                )}
              </div>
            </div>

            <div
              className="grid grid-cols-4 gap-1"
              role="group"
              aria-label="Template transition style"
            >
              {TEMPLATE_TRANSITION_OPTIONS.map((opt) => {
                const isSelected = resolvedTransition.type === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`template-transition-${opt.id}`}
                    title={opt.description}
                    aria-label={`Template transition: ${opt.label}`}
                    aria-pressed={isSelected}
                    onClick={() =>
                      onUpdateConfig({
                        templateTransition: {
                          ...resolvedTransition,
                          type: opt.id,
                        },
                      })
                    }
                    className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-md border text-[10px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
                      isSelected
                        ? 'bg-[#00d8ff]/15 border-[#00d8ff] text-[#f5f5f8]'
                        : 'bg-[#0c1018] border-[rgba(234,241,255,0.08)] text-[#9aa4b8] hover:border-[rgba(226,115,238,0.45)] hover:text-[#f5f5f8]'
                    }`}
                  >
                    <span className={isSelected ? 'text-[#00d8ff]' : 'text-[#7b8394]'}>
                      <TemplateTransitionIcon id={opt.id} />
                    </span>
                    <span className="leading-none">{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {resolvedTransition.type !== 'none' && (
              <div className="space-y-1.5 pt-1 border-t border-[rgba(234,241,255,0.07)]">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <label
                    htmlFor="template-transition-duration-slider"
                    className="text-[#c9d1e0] font-medium"
                  >
                    Transition Duration
                  </label>
                  <span
                    data-testid="template-transition-duration-readout"
                    className="font-mono tabular-nums text-[11px] text-[#82e5ff]"
                  >
                    {formatTransitionDuration(resolvedTransition.durationSec)}
                  </span>
                </div>
                <input
                  id="template-transition-duration-slider"
                  data-testid="template-transition-duration-slider"
                  type="range"
                  aria-label="Template transition duration in seconds"
                  min={TEMPLATE_TRANSITION_LIMITS.minDurationSec}
                  max={TEMPLATE_TRANSITION_LIMITS.maxDurationSec}
                  step={TEMPLATE_TRANSITION_LIMITS.stepSec}
                  value={resolvedTransition.durationSec}
                  onChange={(e) =>
                    onUpdateConfig({
                      templateTransition: {
                        ...resolvedTransition,
                        durationSec: clampTemplateTransitionDuration(Number(e.target.value)),
                      },
                    })
                  }
                  className="w-full studio-slider"
                />
                <div className="grid grid-cols-4 gap-1">
                  {TEMPLATE_TRANSITION_DURATION_PRESETS.map((presetSec) => {
                    const isPresetActive =
                      Math.abs(resolvedTransition.durationSec - presetSec) < 0.025;
                    const label = formatTransitionDuration(presetSec);
                    return (
                      <button
                        key={presetSec}
                        type="button"
                        data-testid={`template-transition-duration-${presetSec}`}
                        aria-label={`Set transition duration to ${label}`}
                        aria-pressed={isPresetActive}
                        onClick={() =>
                          onUpdateConfig({
                            templateTransition: {
                              ...resolvedTransition,
                              durationSec: presetSec,
                            },
                          })
                        }
                        className={`py-1 px-1.5 rounded text-[10px] font-mono tabular-nums font-medium border transition-colors whitespace-nowrap ${
                          isPresetActive
                            ? 'bg-[#00d8ff]/12 border-[#00d8ff]/60 text-[#00d8ff]'
                            : 'bg-[#0c1018] border-[rgba(234,241,255,0.09)] text-[#98a1b5] hover:text-[#f5f5f8]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <p className="text-[11px] text-[#848ea3] leading-snug">
              {activeTransitionOption.description} Applies when switching templates live and on
              Auto-Switch boundaries.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {VISUALIZER_TEMPLATES.map((tpl, index) => {
              const active = config.template === tpl.id;
              const isOddLast =
                VISUALIZER_TEMPLATES.length % 2 === 1 &&
                index === VISUALIZER_TEMPLATES.length - 1;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  title={tpl.description}
                  onClick={() => onUpdateConfig({ template: tpl.id })}
                  aria-pressed={active}
                  className={`text-left p-2 rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
                    isOddLast ? 'col-span-2' : ''
                  } ${
                    active
                      ? 'bg-[#00d8ff]/12 border-[#00d8ff] text-[#f5f5f8]'
                      : 'bg-[#070a10] border-[rgba(234,241,255,0.09)] text-[#a0a5b4] hover:border-[rgba(226,115,238,0.45)] hover:text-[#f5f5f8]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className={active ? 'text-[#00d8ff]' : 'text-[#7b8394]'}>
                      <TemplateIcon id={tpl.id} />
                    </span>
                    <span className="text-[10px] text-[#7b8394]">{tpl.accentLabel}</span>
                  </div>
                  <div className="text-xs font-semibold leading-snug text-[#f5f5f8]">{tpl.name}</div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#98a1b5] leading-snug">
            <span className="text-[#f5f5f8] font-medium">{activeTemplate.name}:</span>{' '}
            {activeTemplate.description}
          </p>
        </InspectorSectionDropdown>

        {/* 4b. Glow & Motion Blur */}
        <InspectorSectionDropdown
          {...sectionMeta('lighting-motion')}
          icon={<SectionIcon id="lighting-motion" />}
          summary={getSectionSummary('lighting-motion')}
          isOpen={openSections['lighting-motion']}
          isModified={modifiedMap['lighting-motion']}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <div className="space-y-3">
            {/* Dynamic Outer Glow Intensity */}
            <div className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor="outer-glow-slider" className="font-medium text-[#f5f5f8]">
                  Dynamic Outer Glow
                </label>
                <span
                  data-testid="outer-glow-readout"
                  className="font-mono tabular-nums text-[11px] text-[#82e5ff]"
                >
                  {formatOuterGlowPct(config.outerGlowIntensity)}
                </span>
              </div>
              <p className="text-[11px] text-[#848ea3] leading-snug">
                Breathing light aura that scales dynamically with beat detection strength.
              </p>
              <input
                id="outer-glow-slider"
                data-testid="outer-glow-slider"
                type="range"
                aria-label="Dynamic outer glow intensity"
                min={OUTER_GLOW_LIMITS.min}
                max={OUTER_GLOW_LIMITS.max}
                step={OUTER_GLOW_LIMITS.step}
                value={clampOuterGlowIntensity(config.outerGlowIntensity)}
                onChange={(e) =>
                  onUpdateConfig({
                    outerGlowIntensity: clampOuterGlowIntensity(Number(e.target.value)),
                  })
                }
                className="w-full studio-slider"
              />
              <div className="grid grid-cols-4 gap-1 pt-0.5">
                {(
                  [
                    { label: 'Off', value: 0 },
                    { label: 'Subtle', value: 0.6 },
                    { label: 'Studio', value: 1.0 },
                    { label: 'Bloom', value: 1.7 },
                  ] as const
                ).map((preset) => {
                  const active =
                    Math.abs(clampOuterGlowIntensity(config.outerGlowIntensity) - preset.value) < 0.04;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      data-testid={`outer-glow-preset-${preset.label.toLowerCase()}`}
                      onClick={() => onUpdateConfig({ outerGlowIntensity: preset.value })}
                      className={`py-1 px-1.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#00d8ff]/12 border-[#00d8ff]/60 text-[#00d8ff]'
                          : 'bg-[#0c1018] border-[rgba(234,241,255,0.09)] text-[#98a1b5] hover:text-[#f5f5f8]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Motion Blur Toggle & Trail Intensity Slider */}
            <div className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor="motion-blur-slider" className="font-medium text-[#f5f5f8]">
                  Motion Blur
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    data-testid="motion-blur-readout"
                    className={`font-mono tabular-nums text-[11px] ${
                      config.motionBlurEnabled && config.motionBlur > 0.001
                        ? 'text-[#82e5ff]'
                        : 'text-[#7b8394]'
                    }`}
                  >
                    {formatMotionBlurPct(config.motionBlur, config.motionBlurEnabled)}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.motionBlurEnabled}
                    aria-label="Toggle Motion Blur"
                    data-testid="motion-blur-toggle"
                    onClick={() => {
                      const nextEnabled = !config.motionBlurEnabled;
                      onUpdateConfig({
                        motionBlurEnabled: nextEnabled,
                        ...(nextEnabled && config.motionBlur <= 0.001
                          ? { motionBlur: MOTION_BLUR_LIMITS.default }
                          : {}),
                      });
                    }}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] ${
                      config.motionBlurEnabled
                        ? 'bg-[#00d8ff]/25 border-[#00d8ff]/70'
                        : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                        config.motionBlurEnabled
                          ? 'translate-x-[18px] bg-[#00d8ff]'
                          : 'translate-x-[2px] bg-[#7b8394]'
                      }`}
                    />
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-[#848ea3] leading-snug">
                Draws semi-transparent previous visualizer frames for silky trails while background art and lyrics stay crisp.
              </p>
              <div className={`space-y-2 transition-opacity ${config.motionBlurEnabled ? 'opacity-100' : 'opacity-45'}`}>
                <input
                  id="motion-blur-slider"
                  data-testid="motion-blur-slider"
                  type="range"
                  aria-label="Motion Blur intensity"
                  min={MOTION_BLUR_LIMITS.min}
                  max={MOTION_BLUR_LIMITS.max}
                  step={MOTION_BLUR_LIMITS.step}
                  value={clampMotionBlur(config.motionBlur)}
                  onChange={(e) => {
                    const nextVal = clampMotionBlur(Number(e.target.value));
                    onUpdateConfig({
                      motionBlur: nextVal,
                      motionBlurEnabled: nextVal > 0.001,
                    });
                  }}
                  className="w-full studio-slider"
                />
                <div className="grid grid-cols-4 gap-1 pt-0.5">
                  {(
                    [
                      { label: 'Subtle', value: 0.2 },
                      { label: 'Silky', value: 0.4 },
                      { label: 'Trails', value: 0.6 },
                      { label: 'Dreamy', value: 0.8 },
                    ] as const
                  ).map((preset) => {
                    const active =
                      config.motionBlurEnabled &&
                      Math.abs(clampMotionBlur(config.motionBlur) - preset.value) < 0.03;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        data-testid={`motion-blur-preset-${preset.label.toLowerCase()}`}
                        onClick={() =>
                          onUpdateConfig({
                            motionBlurEnabled: true,
                            motionBlur: preset.value,
                          })
                        }
                        className={`py-1 px-1.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#00d8ff]/12 border-[#00d8ff]/60 text-[#00d8ff]'
                            : 'bg-[#0c1018] border-[rgba(234,241,255,0.09)] text-[#98a1b5] hover:text-[#f5f5f8]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Glow Bloom Post-Processing Highlight Pass */}
            <div
              data-testid="glow-bloom-card"
              className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor="glow-bloom-slider" className="font-medium text-[#f5f5f8]">
                  Glow Bloom
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    data-testid="glow-bloom-readout"
                    className={`font-mono tabular-nums text-[11px] ${
                      config.glowBloomEnabled && config.glowBloomIntensity > 0.001
                        ? 'text-[#82e5ff]'
                        : 'text-[#7b8394]'
                    }`}
                  >
                    {formatGlowBloomPct(config.glowBloomIntensity, config.glowBloomEnabled)}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.glowBloomEnabled}
                    aria-label="Toggle Glow Bloom"
                    data-testid="glow-bloom-toggle"
                    onClick={() => {
                      const nextEnabled = !config.glowBloomEnabled;
                      onUpdateConfig({
                        glowBloomEnabled: nextEnabled,
                        ...(nextEnabled && config.glowBloomIntensity <= 0.001
                          ? { glowBloomIntensity: GLOW_BLOOM_LIMITS.default }
                          : {}),
                      });
                    }}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] ${
                      config.glowBloomEnabled
                        ? 'bg-[#00d8ff]/25 border-[#00d8ff]/70'
                        : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                        config.glowBloomEnabled
                          ? 'translate-x-[18px] bg-[#00d8ff]'
                          : 'translate-x-[2px] bg-[#7b8394]'
                      }`}
                    />
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-[#848ea3] leading-snug">
                Applies a soft, high-intensity additive blur to the brightest highlights for an ethereal, polished finish.
              </p>
              <div className={`space-y-2 transition-opacity ${config.glowBloomEnabled ? 'opacity-100' : 'opacity-45'}`}>
                <input
                  id="glow-bloom-slider"
                  data-testid="glow-bloom-slider"
                  type="range"
                  aria-label="Glow Bloom intensity"
                  min={GLOW_BLOOM_LIMITS.min}
                  max={GLOW_BLOOM_LIMITS.max}
                  step={GLOW_BLOOM_LIMITS.step}
                  value={clampGlowBloomIntensity(config.glowBloomIntensity)}
                  onChange={(e) => {
                    const nextVal = clampGlowBloomIntensity(Number(e.target.value));
                    onUpdateConfig({
                      glowBloomIntensity: nextVal,
                      glowBloomEnabled: nextVal > 0.001,
                    });
                  }}
                  className="w-full studio-slider"
                />
                <div className="grid grid-cols-4 gap-1 pt-0.5">
                  {(
                    [
                      { label: 'Subtle', value: 0.35 },
                      { label: 'Ethereal', value: 0.6 },
                      { label: 'Cinema', value: 0.95 },
                      { label: 'Radiant', value: 1.35 },
                    ] as const
                  ).map((preset) => {
                    const active =
                      config.glowBloomEnabled &&
                      Math.abs(clampGlowBloomIntensity(config.glowBloomIntensity) - preset.value) < 0.03;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        data-testid={`glow-bloom-preset-${preset.label.toLowerCase()}`}
                        onClick={() =>
                          onUpdateConfig({
                            glowBloomEnabled: true,
                            glowBloomIntensity: preset.value,
                          })
                        }
                        className={`py-1 px-1.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#00d8ff]/12 border-[#00d8ff]/60 text-[#00d8ff]'
                            : 'bg-[#0c1018] border-[rgba(234,241,255,0.09)] text-[#98a1b5] hover:text-[#f5f5f8]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Chromatic Aberration Film Lens Toggle */}
            <div
              data-testid="chromatic-aberration-card"
              className="p-2.5 rounded-lg bg-[#070a10] border border-[rgba(234,241,255,0.09)] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#f5f5f8]">Chromatic Aberration</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    data-testid="chromatic-aberration-readout"
                    className={`font-mono tabular-nums text-[11px] ${
                      config.chromaticAberrationEnabled ? 'text-[#82e5ff]' : 'text-[#7b8394]'
                    }`}
                  >
                    {formatChromaticAberrationStatus(config.chromaticAberrationEnabled)}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.chromaticAberrationEnabled}
                    aria-label="Toggle Chromatic Aberration"
                    data-testid="chromatic-aberration-toggle"
                    onClick={() =>
                      onUpdateConfig({
                        chromaticAberrationEnabled: !config.chromaticAberrationEnabled,
                      })
                    }
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] ${
                      config.chromaticAberrationEnabled
                        ? 'bg-[#00d8ff]/25 border-[#00d8ff]/70'
                        : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                        config.chromaticAberrationEnabled
                          ? 'translate-x-[18px] bg-[#00d8ff]'
                          : 'translate-x-[2px] bg-[#7b8394]'
                      }`}
                    />
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-[#848ea3] leading-snug">
                Applies a subtle crimson/cyan optical color fringe to visualizer frames for a cinema film lens look.
              </p>
            </div>
          </div>
        </InspectorSectionDropdown>

        {/* 4c. Cinema & Atmosphere FX */}
        <InspectorSectionDropdown
          {...sectionMeta('cinema-fx')}
          icon={<SectionIcon id="cinema-fx" />}
          summary={getSectionSummary('cinema-fx')}
          isOpen={openSections['cinema-fx']}
          isModified={modifiedMap['cinema-fx']}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <CinemaFxInspectorSection
            cinemaFx={config.cinemaFx}
            onChange={(cinemaFx) => onUpdateConfig({ cinemaFx })}
          />
        </InspectorSectionDropdown>

        {/* 3. Frame, Size & Colors */}
        <InspectorSectionDropdown
          {...sectionMeta('appearance')}
          icon={<SectionIcon id="appearance" />}
          summary={getSectionSummary('appearance')}
          isOpen={openSections.appearance}
          isModified={modifiedMap.appearance}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-neutral-200">Video Aspect Ratio</span>
              <span className="text-[11px] text-[#8d96aa]">YouTube / Shorts / Square</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
              {ASPECT_RATIOS.map((ratio) => {
                const active = config.aspectRatio === ratio.id;
                return (
                  <button
                    key={ratio.id}
                    type="button"
                    onClick={() => onUpdateConfig({ aspectRatio: ratio.id as AspectRatioId })}
                    aria-pressed={active}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {ratio.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-neutral-200">Export Resolution</span>
              <span
                data-testid="sidebar-resolution-readout"
                className="font-mono tabular-nums text-[11px] text-[#f5f5f8]"
              >
                {activeDimensions.width} × {activeDimensions.height}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
              {EXPORT_RESOLUTIONS.map((res) => {
                const active = config.exportResolution === res.id;
                const tierDims = getResolutionDimensions(config.aspectRatio, res.id);
                return (
                  <button
                    key={res.id}
                    type="button"
                    data-testid={`sidebar-res-${res.id}`}
                    title={`${res.label} (${res.qualityTag}) · ${tierDims.width} × ${tierDims.height}`}
                    onClick={() => onUpdateConfig({ exportResolution: res.id })}
                    aria-pressed={active}
                    className={`py-1.5 px-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {res.label}
                  </button>
                );
              })}
            </div>
            <p
              data-testid="sidebar-resolution-spec"
              className="mt-1.5 text-[11px] font-mono tabular-nums text-[#a0a5b4] truncate"
            >
              {activeDimensions.qualityTag} · {activeDimensions.totalPixels.toLocaleString()} px ({activeDimensions.megapixelsLabel})
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-200">Color Palette</span>
              <span className="text-[11px] text-[#8d96aa]">Background &amp; accent colors</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {PALETTE_PRESETS.map((pal) => {
                const active =
                  !config.syncWithAlbumArt &&
                  !config.customPalette &&
                  config.paletteId === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    data-testid={`palette-preset-${pal.id}`}
                    onClick={() =>
                      onUpdateConfig({
                        paletteId: pal.id,
                        syncWithAlbumArt: false,
                        customPalette: null,
                      })
                    }
                    aria-label={`Select ${pal.name} palette`}
                    aria-pressed={active}
                    title={pal.name}
                    className={`h-8 rounded-md border flex items-center justify-center transition-transform ${
                      active
                        ? 'border-white scale-105'
                        : 'border-white/12 hover:border-white/30'
                    }`}
                    style={{ backgroundColor: pal.background }}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full"
                      style={{
                        background: `linear-gradient(135deg, ${pal.primary} 50%, ${pal.secondary} 50%)`,
                      }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Custom Primary & Secondary Accent Color Pickers + 2026 Color Harmony & Contrast Audit */}
            {(() => {
              const currentPal = resolveActivePalette(config);
              const isCustomAccent = Boolean(!config.syncWithAlbumArt && config.customPalette);
              const contrast = auditLyricContrast(currentPal);
              return (
                <div
                  data-testid="custom-accent-pickers"
                  className="pt-2.5 border-t border-[rgba(234,241,255,0.08)] space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#cbd3e3] font-medium">Custom Accent &amp; Harmony</span>
                    <span
                      data-testid="lyric-contrast-audit"
                      className="font-mono text-[10px] tabular-nums text-emerald-400"
                      title={contrast.recommendation}
                    >
                      {contrast.ratio}:1 · {contrast.grade}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-[10px]">
                    {(
                      [
                        { id: 'complementary', label: 'Comp' },
                        { id: 'analogous', label: 'Analog' },
                        { id: 'triad', label: 'Triad' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        data-testid={`harmony-${m.id}-btn`}
                        onClick={() =>
                          onUpdateConfig({
                            syncWithAlbumArt: false,
                            customPalette: generateHarmonyPalette(currentPal.primary, m.id),
                          })
                        }
                        className="px-1.5 py-1 rounded bg-[#07090e] hover:bg-[#141821] text-[#cbd3e3] border border-[rgba(234,241,255,0.1)] transition-colors"
                      >
                        {m.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      data-testid="harmony-swap-btn"
                      onClick={() =>
                        onUpdateConfig({
                          syncWithAlbumArt: false,
                          customPalette: invertPaletteAccents(currentPal),
                        })
                      }
                      className="px-1.5 py-1 rounded bg-[#07090e] hover:bg-[#141821] text-[#cbd3e3] border border-[rgba(234,241,255,0.1)] transition-colors"
                    >
                      Swap
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <button
                      type="button"
                      onClick={() => onUpdateConfig(buildResetVisualEffectsOnlyPatch())}
                      className="text-[#8d96aa] hover:text-[#f5f5f8] transition-colors"
                    >
                      Clear Heavy FX Only
                    </button>
                    {isCustomAccent && (
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ customPalette: null })}
                        className="text-[#38bdf8] hover:text-[#7dd3fc] transition-colors"
                      >
                        Reset to Preset
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center gap-2 px-2 py-1 rounded bg-[#07090e] border border-[rgba(234,241,255,0.1)] cursor-pointer">
                      <input
                        type="color"
                        data-testid="custom-primary-color"
                        aria-label="Primary accent color"
                        value={currentPal.primary}
                        onChange={(e) =>
                          onUpdateConfig({
                            syncWithAlbumArt: false,
                            customPalette: buildCustomAccentPalette(
                              currentPal,
                              e.target.value,
                              currentPal.secondary
                            ),
                          })
                        }
                        className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      />
                      <span className="flex flex-col leading-tight min-w-0">
                        <span className="text-[9px] text-[#7b8394] uppercase">Primary</span>
                        <span className="font-mono text-[10px] text-[#e6edf7] truncate">
                          {currentPal.primary.toUpperCase()}
                        </span>
                      </span>
                    </label>
                    <label className="flex items-center gap-2 px-2 py-1 rounded bg-[#07090e] border border-[rgba(234,241,255,0.1)] cursor-pointer">
                      <input
                        type="color"
                        data-testid="custom-secondary-color"
                        aria-label="Secondary accent color"
                        value={currentPal.secondary}
                        onChange={(e) =>
                          onUpdateConfig({
                            syncWithAlbumArt: false,
                            customPalette: buildCustomAccentPalette(
                              currentPal,
                              currentPal.primary,
                              e.target.value
                            ),
                          })
                        }
                        className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      />
                      <span className="flex flex-col leading-tight min-w-0">
                        <span className="text-[9px] text-[#7b8394] uppercase">Secondary</span>
                        <span className="font-mono text-[10px] text-[#e6edf7] truncate">
                          {currentPal.secondary.toUpperCase()}
                        </span>
                      </span>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* Sync with Album Art Toggle */}
            <div className="pt-2 border-t border-[rgba(234,241,255,0.08)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="sync-album-art-switch"
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#f5f5f8] cursor-pointer select-none"
                >
                  <Pipette
                    className={`w-3.5 h-3.5 shrink-0 ${
                      config.syncWithAlbumArt ? 'text-[#00d8ff]' : 'text-[#a0a5b4]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>Sync Colors with Album Art</span>
                </label>

                <button
                  id="sync-album-art-switch"
                  type="button"
                  role="switch"
                  aria-checked={config.syncWithAlbumArt}
                  data-testid="sync-album-art-toggle"
                  onClick={() => onUpdateConfig({ syncWithAlbumArt: !config.syncWithAlbumArt })}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00d8ff] ${
                    config.syncWithAlbumArt
                      ? 'bg-[#00d8ff]/25 border-[#00d8ff]'
                      : 'bg-[#141821] border-[rgba(234,241,255,0.18)]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                      config.syncWithAlbumArt
                        ? 'translate-x-4 bg-[#00d8ff]'
                        : 'translate-x-0.5 bg-[#a0a5b4]'
                    }`}
                  />
                </button>
              </div>

              {config.syncWithAlbumArt && (
                <>
                  {isSyncingAlbumArt ? (
                    <p className="text-[11px] text-[#a0a5b4]">Extracting palette from image...</p>
                  ) : backgroundImageUrl && config.customPalette ? (
                    <div
                      data-testid="album-art-palette-preview"
                      className="grid grid-cols-4 gap-1.5"
                    >
                      {(
                        [
                          { label: 'Pri', hex: config.customPalette.primary },
                          { label: 'Sec', hex: config.customPalette.secondary },
                          { label: 'Bg', hex: config.customPalette.background },
                          { label: 'Surf', hex: config.customPalette.surface },
                        ] as const
                      ).map((swatch) => (
                        <div
                          key={swatch.label}
                          title={`${swatch.label}: ${swatch.hex}`}
                          className="flex flex-col items-center gap-1 p-1 rounded bg-[#07090e] border border-[rgba(234,241,255,0.08)]"
                        >
                          <span
                            className="w-full h-3 rounded-sm border border-white/10"
                            style={{ backgroundColor: swatch.hex }}
                          />
                          <span className="text-[10px] font-mono tabular-nums text-[#a0a5b4]">
                            {swatch.hex}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p
                      data-testid="album-art-sync-hint"
                      className="text-[11px] text-[#a0a5b4] leading-snug"
                    >
                      Upload a Background Image below to extract its colors automatically.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </InspectorSectionDropdown>

        {/* 4. Background Image */}
        <InspectorSectionDropdown
          {...sectionMeta('background')}
          icon={<SectionIcon id="background" />}
          summary={getSectionSummary('background')}
          isOpen={openSections.background}
          isModified={modifiedMap.background}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <input
            ref={bgFileInputRef}
            data-testid="background-image-input"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif,.png,.jpg,.jpeg,.webp,.gif,.avif"
            aria-label="Upload background picture"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadBackgroundImage(file);
              e.target.value = '';
            }}
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="upload-background-btn"
              onClick={() => bgFileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2130] border border-[rgba(234,241,255,0.12)] rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#e273ee]" aria-hidden="true" />
              <span>{backgroundImageUrl ? 'Replace Picture' : 'Upload Picture'}</span>
            </button>
            {backgroundImageUrl && (
              <button
                type="button"
                data-testid="remove-background-btn"
                onClick={onRemoveBackgroundImage}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-[#a0a5b4] hover:text-white bg-[#07090e] border border-[rgba(234,241,255,0.12)] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
            )}
          </div>

          {backgroundImageError && (
            <p role="alert" className="text-[11px] text-red-400 leading-snug">
              {backgroundImageError}
            </p>
          )}

          <AnimatePresence initial={false} mode="wait">
            {backgroundImageUrl ? (
              <motion.div
                key="bg-controls"
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: STUDIO_EASE }}
                className="space-y-3 pt-0.5"
              >
                <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.1)]">
                  <img
                    src={backgroundImageUrl}
                    alt={backgroundImageName || 'Uploaded background picture'}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded object-cover border border-[rgba(234,241,255,0.12)] shrink-0 bg-[#141821]"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      data-testid="background-image-name"
                      className="text-xs font-medium text-[#f5f5f8] truncate"
                      title={backgroundImageName ?? undefined}
                    >
                      {backgroundImageName}
                    </p>
                    {backgroundImageDimensions && (
                      <p className="text-[11px] font-mono tabular-nums text-[#a0a5b4]">
                        {backgroundImageDimensions.width}×{backgroundImageDimensions.height} px
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-neutral-200">Image Framing</span>
                    <span className="text-[11px] text-[#8d96aa]">Crop or show full image</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
                    {(
                      [
                        { id: 'cover', label: 'Fill Frame' },
                        { id: 'contain', label: 'Fit Inside' },
                      ] as const
                    ).map((mode) => {
                      const active = config.backgroundImage.fit === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          data-testid={`bg-fit-${mode.id}`}
                          aria-pressed={active}
                          onClick={() =>
                            onUpdateConfig({
                              backgroundImage: normalizeBackgroundImageSettings(
                                config.backgroundImage,
                                { fit: mode.id as BackgroundFitMode }
                              ),
                            })
                          }
                          className={`py-1 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                              : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="bg-image-opacity" className="text-neutral-200">
                      Image Opacity
                    </label>
                    <span
                      data-testid="bg-opacity-readout"
                      className="font-mono tabular-nums text-neutral-400"
                    >
                      {Math.round(config.backgroundImage.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="bg-image-opacity"
                    data-testid="bg-opacity-slider"
                    type="range"
                    min={BACKGROUND_IMAGE_LIMITS.minOpacity}
                    max={BACKGROUND_IMAGE_LIMITS.maxOpacity}
                    step={0.05}
                    value={config.backgroundImage.opacity}
                    onChange={(e) =>
                      onUpdateConfig({
                        backgroundImage: normalizeBackgroundImageSettings(config.backgroundImage, {
                          opacity: Number(e.target.value),
                        }),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="bg-image-blur" className="text-neutral-200">
                      Backdrop Blur
                    </label>
                    <span
                      data-testid="bg-blur-readout"
                      className="font-mono tabular-nums text-neutral-400"
                    >
                      {config.backgroundImage.blurPx} px
                    </span>
                  </div>
                  <input
                    id="bg-image-blur"
                    data-testid="bg-blur-slider"
                    type="range"
                    min={BACKGROUND_IMAGE_LIMITS.minBlurPx}
                    max={BACKGROUND_IMAGE_LIMITS.maxBlurPx}
                    step={1}
                    value={config.backgroundImage.blurPx}
                    onChange={(e) =>
                      onUpdateConfig({
                        backgroundImage: normalizeBackgroundImageSettings(config.backgroundImage, {
                          blurPx: Number(e.target.value),
                        }),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </motion.div>
            ) : (
              <motion.p
                key="bg-empty-hint"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="text-[11px] text-[#8d96aa]"
              >
                Optional PNG, JPG, or WebP backdrop behind the visualizer.
              </motion.p>
            )}
          </AnimatePresence>
        </InspectorSectionDropdown>

        {/* 5. Position & Transform */}
        <InspectorSectionDropdown
          {...sectionMeta('transform')}
          icon={<SectionIcon id="transform" />}
          summary={getSectionSummary('transform')}
          isOpen={openSections.transform}
          isModified={modifiedMap.transform}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          {/* Visualizer Position */}
          <div data-testid="visualizer-position-panel" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#f5f5f8]">
                Screen Position
              </span>
              <button
                type="button"
                data-testid="reset-visualizer-pos-btn"
                disabled={offsetIsCentered}
                onClick={() => onUpdateConfig({ visualizerOffset: DEFAULT_VISUALIZER_OFFSET })}
                className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff] disabled:text-[#7b8394] disabled:opacity-50 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
              >
                Center
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="visualizer-offset-x" className="text-neutral-300">
                  Left / Right (X)
                </label>
                <span
                  data-testid="visualizer-offset-x-readout"
                  className="font-mono tabular-nums text-[11px] text-neutral-400"
                >
                  {formatVisualizerOffsetPct(resolvedOffset.x)}
                </span>
              </div>
              <input
                id="visualizer-offset-x"
                data-testid="visualizer-offset-x-slider"
                type="range"
                min={VISUALIZER_OFFSET_LIMITS.min}
                max={VISUALIZER_OFFSET_LIMITS.max}
                step={VISUALIZER_OFFSET_LIMITS.step}
                value={resolvedOffset.x}
                onChange={(e) =>
                  onUpdateConfig({
                    visualizerOffset: {
                      ...resolvedOffset,
                      x: clampVisualizerOffsetAxis(Number(e.target.value)),
                    },
                  })
                }
                className="w-full studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="visualizer-offset-y" className="text-neutral-300">
                  Up / Down (Y)
                </label>
                <span
                  data-testid="visualizer-offset-y-readout"
                  className="font-mono tabular-nums text-[11px] text-neutral-400"
                >
                  {formatVisualizerOffsetPct(resolvedOffset.y)}
                </span>
              </div>
              <input
                id="visualizer-offset-y"
                data-testid="visualizer-offset-y-slider"
                type="range"
                min={VISUALIZER_OFFSET_LIMITS.min}
                max={VISUALIZER_OFFSET_LIMITS.max}
                step={VISUALIZER_OFFSET_LIMITS.step}
                value={resolvedOffset.y}
                onChange={(e) =>
                  onUpdateConfig({
                    visualizerOffset: {
                      ...resolvedOffset,
                      y: clampVisualizerOffsetAxis(Number(e.target.value)),
                    },
                  })
                }
                className="w-full studio-slider"
              />
            </div>

            <p className="text-[11px] text-[#8d96aa]">
              Tip: Drag the visualizer on stage with Snap &amp; Beat Guide enabled for BPM grid alignment.
            </p>
          </div>

          {/* Transform & Auto-Switch */}
          <div
            data-testid="visualizer-changes-panel"
            className="pt-2.5 border-t border-[rgba(234,241,255,0.08)] space-y-2.5"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-neutral-200">Auto-Switch Style</span>
                <span className="text-[11px] text-[#8d96aa]">Cycle templates live</span>
              </div>
              <div className="grid grid-cols-5 gap-1 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.08)]">
                {VISUALIZER_AUTO_CHANGE_OPTIONS.map((opt) => {
                  const active = resolvedVisChanges.autoChangeMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`vis-autochange-${opt.id}`}
                      title={opt.description}
                      aria-pressed={active}
                      onClick={() =>
                        onUpdateConfig({
                          visualizerChanges: {
                            ...resolvedVisChanges,
                            autoChangeMode: opt.id,
                          },
                        })
                      }
                      className={`py-1 px-1 rounded text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                          : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor="visualizer-scale-slider" className="text-neutral-300">
                  Visualizer Size (Scale)
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  {Math.abs(resolvedVisChanges.scale - 1) >= 0.01 && (
                    <button
                      type="button"
                      data-testid="reset-visualizer-scale-btn"
                      onClick={() => {
                        setScaleDraft(null);
                        onUpdateConfig({
                          visualizerChanges: {
                            ...resolvedVisChanges,
                            scale: 1,
                          },
                        });
                      }}
                      className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff] transition-colors"
                    >
                      100%
                    </button>
                  )}
                  <span
                    data-testid="visualizer-scale-readout"
                    className="font-mono tabular-nums text-[11px] text-neutral-400"
                  >
                    {Math.round(resolvedVisChanges.scale * 100)}%
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="visualizer-scale-slider"
                  data-testid="visualizer-scale-slider"
                  type="range"
                  min={VISUALIZER_CHANGES_LIMITS.minScale}
                  max={VISUALIZER_CHANGES_LIMITS.maxScale}
                  step={VISUALIZER_CHANGES_LIMITS.scaleStep}
                  value={resolvedVisChanges.scale}
                  onChange={(e) => {
                    setScaleDraft(null);
                    onUpdateConfig({
                      visualizerChanges: {
                        ...resolvedVisChanges,
                        scale: clampVisualizerScale(Number(e.target.value)),
                      },
                    });
                  }}
                  className="flex-1 min-w-0 studio-slider"
                />
                <div className="relative flex items-center shrink-0">
                  <input
                    id="visualizer-scale-input"
                    data-testid="visualizer-scale-input"
                    type="number"
                    aria-label="Visualizer scale percentage"
                    min={Math.round(VISUALIZER_CHANGES_LIMITS.minScale * 100)}
                    max={Math.round(VISUALIZER_CHANGES_LIMITS.maxScale * 100)}
                    step={5}
                    value={scaleDraft ?? String(Math.round(resolvedVisChanges.scale * 100))}
                    onFocus={() => setScaleDraft(String(Math.round(resolvedVisChanges.scale * 100)))}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setScaleDraft(raw);
                      const parsed = Number(raw);
                      if (Number.isFinite(parsed) && parsed >= 50 && parsed <= 300) {
                        onUpdateConfig({
                          visualizerChanges: {
                            ...resolvedVisChanges,
                            scale: clampVisualizerScale(parsed / 100),
                          },
                        });
                      }
                    }}
                    onBlur={() => {
                      if (scaleDraft !== null) {
                        const parsed = Number(scaleDraft);
                        if (Number.isFinite(parsed) && scaleDraft.trim() !== '') {
                          onUpdateConfig({
                            visualizerChanges: {
                              ...resolvedVisChanges,
                              scale: clampVisualizerScale(parsed / 100),
                            },
                          });
                        }
                        setScaleDraft(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    className="w-14 pr-4 pl-1.5 py-1 text-[11px] font-mono tabular-nums text-right bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-1.5 text-[10px] font-mono text-[#7b8394]"
                  >
                    %
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.08)]">
                {VISUALIZER_SCALE_PRESETS.map((presetScale) => {
                  const pct = Math.round(presetScale * 100);
                  const active = Math.abs(resolvedVisChanges.scale - presetScale) < 0.01;
                  return (
                    <button
                      key={pct}
                      type="button"
                      data-testid={`vis-scale-preset-${pct}`}
                      aria-pressed={active}
                      onClick={() => {
                        setScaleDraft(null);
                        onUpdateConfig({
                          visualizerChanges: {
                            ...resolvedVisChanges,
                            scale: presetScale,
                          },
                        });
                      }}
                      className={`py-1 px-1 rounded text-[10px] font-mono tabular-nums font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#181e2c] text-[#00d8ff] border border-[#00d8ff]/40'
                          : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                      }`}
                    >
                      {pct}%
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <label htmlFor="visualizer-rotation-slider" className="text-neutral-300">
                  Rotation Angle
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  {resolvedVisChanges.rotationDeg !== 0 && (
                    <button
                      type="button"
                      data-testid="reset-visualizer-rotation-btn"
                      onClick={() =>
                        onUpdateConfig({
                          visualizerChanges: {
                            ...resolvedVisChanges,
                            rotationDeg: 0,
                          },
                        })
                      }
                      className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff] transition-colors"
                    >
                      0°
                    </button>
                  )}
                  <span
                    data-testid="visualizer-rotation-readout"
                    className="font-mono tabular-nums text-[11px] text-neutral-400"
                  >
                    {resolvedVisChanges.rotationDeg > 0
                      ? `+${resolvedVisChanges.rotationDeg}°`
                      : `${resolvedVisChanges.rotationDeg}°`}
                  </span>
                </div>
              </div>
              <input
                id="visualizer-rotation-slider"
                data-testid="visualizer-rotation-slider"
                type="range"
                min={VISUALIZER_CHANGES_LIMITS.minRotationDeg}
                max={VISUALIZER_CHANGES_LIMITS.maxRotationDeg}
                step={VISUALIZER_CHANGES_LIMITS.rotationStep}
                value={resolvedVisChanges.rotationDeg}
                onChange={(e) =>
                  onUpdateConfig({
                    visualizerChanges: {
                      ...resolvedVisChanges,
                      rotationDeg: clampVisualizerRotation(Number(e.target.value)),
                    },
                  })
                }
                className="w-full studio-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="visualizer-opacity-slider" className="text-neutral-300">
                  Visualizer Opacity
                </label>
                <span
                  data-testid="visualizer-opacity-readout"
                  className="font-mono tabular-nums text-[11px] text-neutral-400"
                >
                  {Math.round(resolvedVisChanges.opacity * 100)}%
                </span>
              </div>
              <input
                id="visualizer-opacity-slider"
                data-testid="visualizer-opacity-slider"
                type="range"
                min={VISUALIZER_CHANGES_LIMITS.minOpacity}
                max={VISUALIZER_CHANGES_LIMITS.maxOpacity}
                step={VISUALIZER_CHANGES_LIMITS.opacityStep}
                value={resolvedVisChanges.opacity}
                onChange={(e) =>
                  onUpdateConfig({
                    visualizerChanges: {
                      ...resolvedVisChanges,
                      opacity: clampVisualizerOpacity(Number(e.target.value)),
                    },
                  })
                }
                className="w-full studio-slider"
              />
            </div>
          </div>
        </InspectorSectionDropdown>
          </div>
        )}

        {activeGroup === 'beat' && (
          <div data-testid="inspector-group-beat" className="space-y-2.5 pb-2">
        {/* 6. Beat & Tempo Sync */}
        <InspectorSectionDropdown
          {...sectionMeta('beat')}
          icon={<SectionIcon id="beat" />}
          summary={getSectionSummary('beat')}
          isOpen={openSections.beat}
          isModified={modifiedMap.beat}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          {/* Key & Tempo Detection Indicator */}
          <div
            data-testid="beat-key-indicator"
            data-key-detected={keyIndicator.detected ? 'true' : 'false'}
            className="p-2.5 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.09)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#00d8ff]/10 border border-[#00d8ff]/25 text-[#00d8ff] shrink-0">
                  <Music2 className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-[#7b8394]">
                    Key Detection
                  </span>
                  <span
                    data-testid="beat-key-label"
                    className={`block text-xs font-semibold truncate ${
                      keyIndicator.detected ? 'text-[#f5f5f8]' : 'text-[#7b8394]'
                    }`}
                  >
                    {keyIndicator.label}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                {keyIndicator.camelot && (
                  <span
                    data-testid="beat-key-camelot"
                    className="px-1.5 py-0.5 rounded bg-[#00d8ff]/14 border border-[#00d8ff]/35 text-[11px] font-semibold text-[#00d8ff]"
                    title={`Camelot harmonic notation: ${keyIndicator.camelot}`}
                  >
                    {keyIndicator.camelot}
                  </span>
                )}
                <span className="px-1.5 py-0.5 rounded bg-[#141821] border border-[rgba(234,241,255,0.1)] text-[11px] text-[#c9d2e3]">
                  {effectiveBpm} BPM
                </span>
              </div>
            </div>
            {keyIndicator.detected && keyIndicator.confidencePct !== null && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-[#8d96aa]">
                  <span>Harmonic confidence</span>
                  <span
                    data-testid="beat-key-confidence"
                    className="font-mono tabular-nums text-[#c9d2e3]"
                  >
                    {keyIndicator.confidencePct}%
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-[#141821] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#00d8ff] to-[#82e5ff] transition-[width] duration-300"
                    style={{ width: `${keyIndicator.confidencePct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-0.5">
              <label htmlFor="beat-sensitivity" className="text-neutral-200">
                Beat Sensitivity
              </label>
              <span className="font-mono tabular-nums text-neutral-400">
                {config.beatSensitivity.toFixed(1)}x
              </span>
            </div>
            <p className="text-[11px] text-[#8d96aa] mb-1.5">
              Higher values trigger beat reactions on softer kicks.
            </p>
            <input
              id="beat-sensitivity"
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={config.beatSensitivity}
              onChange={(e) => onUpdateConfig({ beatSensitivity: Number(e.target.value) })}
              className="w-full studio-slider"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-0.5">
              <label htmlFor="motion-smoothing" className="text-neutral-200">
                Motion Smoothing
              </label>
              <span className="font-mono tabular-nums text-neutral-400">
                {Math.round(config.motionSmoothing * 100)}%
              </span>
            </div>
            <p className="text-[11px] text-[#8d96aa] mb-1.5">
              Smooths bar and wave movement to reduce jitter.
            </p>
            <input
              id="motion-smoothing"
              type="range"
              min="0.1"
              max="0.9"
              step="0.05"
              value={config.motionSmoothing}
              onChange={(e) => onUpdateConfig({ motionSmoothing: Number(e.target.value) })}
              className="w-full studio-slider"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-0.5">
              <label htmlFor="pulse-intensity" className="text-neutral-200">
                Background Beat Flash
              </label>
              <span
                data-testid="pulse-intensity-readout"
                className="font-mono tabular-nums text-neutral-400"
              >
                {Math.round(config.pulseIntensity * 100)}%
              </span>
            </div>
            <p className="text-[11px] text-[#8d96aa] mb-1.5">
              Controls background glow intensity on beats (0% = off).
            </p>
            <input
              id="pulse-intensity"
              data-testid="pulse-intensity-slider"
              type="range"
              min={PULSE_INTENSITY_LIMITS.min}
              max={PULSE_INTENSITY_LIMITS.max}
              step={PULSE_INTENSITY_LIMITS.step}
              value={config.pulseIntensity}
              onChange={(e) =>
                onUpdateConfig({ pulseIntensity: clampPulseIntensity(Number(e.target.value)) })
              }
              className="w-full studio-slider"
            />
          </div>

          {/* Optional Beat-Synced Strobe Flash */}
          <div
            data-testid="beat-strobe-panel"
            className="p-2.5 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.09)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <label
                  htmlFor="strobe-toggle-btn"
                  className="block text-xs font-medium text-neutral-200 cursor-pointer"
                >
                  Beat Strobe Flash
                </label>
                <p className="text-[11px] text-[#8d96aa] leading-snug">
                  Full-frame flash on every beat pulse.
                </p>
              </div>
              <button
                id="strobe-toggle-btn"
                type="button"
                role="switch"
                data-testid="strobe-toggle-btn"
                aria-checked={config.strobeEnabled}
                aria-label="Toggle beat strobe flash"
                onClick={() => onUpdateConfig({ strobeEnabled: !config.strobeEnabled })}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
                  config.strobeEnabled
                    ? 'bg-[#00d8ff]/25 border-[#00d8ff]/60'
                    : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    config.strobeEnabled
                      ? 'translate-x-4 bg-[#00d8ff]'
                      : 'translate-x-0.5 bg-[#7b8394]'
                  }`}
                />
              </button>
            </div>

            {config.strobeEnabled && (
              <div className="pt-2 border-t border-[rgba(234,241,255,0.08)] space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="strobe-intensity-slider" className="text-neutral-300">
                    Strobe Intensity
                  </label>
                  <div className="flex items-center gap-2">
                    {Math.abs(config.strobeIntensity - STROBE_EFFECT_LIMITS.default) >= 0.01 && (
                      <button
                        type="button"
                        data-testid="reset-strobe-intensity-btn"
                        onClick={() =>
                          onUpdateConfig({ strobeIntensity: STROBE_EFFECT_LIMITS.default })
                        }
                        className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff] transition-colors"
                      >
                        100%
                      </button>
                    )}
                    <span
                      data-testid="strobe-intensity-readout"
                      className="font-mono tabular-nums text-[11px] text-[#00d8ff]"
                    >
                      {Math.round(clampStrobeIntensity(config.strobeIntensity) * 100)}%
                    </span>
                  </div>
                </div>
                <input
                  id="strobe-intensity-slider"
                  data-testid="strobe-intensity-slider"
                  type="range"
                  aria-label="Strobe flash intensity"
                  min={STROBE_EFFECT_LIMITS.min}
                  max={STROBE_EFFECT_LIMITS.max}
                  step={STROBE_EFFECT_LIMITS.step}
                  value={clampStrobeIntensity(config.strobeIntensity)}
                  onChange={(e) =>
                    onUpdateConfig({ strobeIntensity: clampStrobeIntensity(Number(e.target.value)) })
                  }
                  className="w-full studio-slider"
                />
              </div>
            )}
          </div>

          {/* Beat Pulse Overlay — Screen-wide Chromatic Aberration on Kick Beats */}
          <div
            data-testid="beat-pulse-overlay-panel"
            className="p-2.5 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.09)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <label
                  htmlFor="beat-pulse-overlay-toggle"
                  className="block text-xs font-medium text-neutral-200 cursor-pointer"
                >
                  Beat Pulse Overlay
                </label>
                <p className="text-[11px] text-[#8d96aa] leading-snug">
                  Subtle screen-wide RGB chromatic aberration on every kick drum hit.
                </p>
              </div>
              <button
                id="beat-pulse-overlay-toggle"
                type="button"
                role="switch"
                data-testid="beat-pulse-overlay-toggle"
                aria-checked={Boolean(config.beatPulseOverlayEnabled)}
                aria-label="Toggle beat pulse chromatic aberration overlay"
                onClick={() =>
                  onUpdateConfig({ beatPulseOverlayEnabled: !config.beatPulseOverlayEnabled })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
                  config.beatPulseOverlayEnabled
                    ? 'bg-[#00d8ff]/25 border-[#00d8ff]/60'
                    : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    config.beatPulseOverlayEnabled
                      ? 'translate-x-4 bg-[#00d8ff]'
                      : 'translate-x-0.5 bg-[#7b8394]'
                  }`}
                />
              </button>
            </div>
            {config.beatPulseOverlayEnabled && (
              <div className="pt-1.5 border-t border-[rgba(234,241,255,0.08)] flex items-center justify-between text-[10px] text-[#8d96aa]">
                <span>Trigger: Kick band (35–140 Hz)</span>
                <span className="font-mono text-[#00d8ff]">Screen-wide CA</span>
              </div>
            )}
          </div>

          {/* Beat-Fade — Kick-Synced Volume Ducking & Visual Opacity Transitions */}
          <div
            data-testid="beat-fade-panel"
            className="p-2.5 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.09)] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    ref={beatFadeKickLedRef}
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full shrink-0 transition-opacity ${
                      resolvedBeatFade.enabled ? 'bg-[#00d8ff]' : 'bg-[#525b70]'
                    }`}
                    style={{ opacity: resolvedBeatFade.enabled ? 0.5 : 0.25 }}
                  />
                  <label
                    htmlFor="beat-fade-toggle-btn"
                    className="block text-xs font-medium text-neutral-200 cursor-pointer"
                  >
                    Beat-Fade
                  </label>
                  {resolvedBeatFade.enabled && (
                    <span
                      data-testid="beat-fade-summary-badge"
                      className="text-[10px] font-mono tabular-nums text-[#00d8ff]"
                    >
                      · {formatBeatFadeSummary(resolvedBeatFade)}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#8d96aa] leading-snug mt-0.5">
                  Kick-synced volume ducking and opacity transitions between lyric segments.
                </p>
              </div>
              <button
                id="beat-fade-toggle-btn"
                type="button"
                role="switch"
                data-testid="beat-fade-toggle-btn"
                aria-checked={resolvedBeatFade.enabled}
                aria-label="Toggle kick-synced beat-fade transitions"
                onClick={() =>
                  onUpdateConfig({
                    beatFade: {
                      ...resolvedBeatFade,
                      enabled: !resolvedBeatFade.enabled,
                    },
                  })
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
                  resolvedBeatFade.enabled
                    ? 'bg-[#00d8ff]/25 border-[#00d8ff]/60'
                    : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    resolvedBeatFade.enabled
                      ? 'translate-x-4 bg-[#00d8ff]'
                      : 'translate-x-0.5 bg-[#7b8394]'
                  }`}
                />
              </button>
            </div>

            {resolvedBeatFade.enabled && (
              <div className="pt-2 border-t border-[rgba(234,241,255,0.08)] space-y-2.5">
                {/* Live Kick Envelope Activity Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-[#8d96aa]">
                    <span>Kick detector envelope</span>
                    <span className="font-mono tabular-nums text-[#98a1b5]">
                      {depthToApproxDuckDb(resolvedBeatFade.depth).toFixed(1)} dB peak
                    </span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-[#141821] overflow-hidden">
                    <div
                      ref={beatFadeMeterFillRef}
                      className="h-full rounded-full bg-gradient-to-r from-[#00d8ff] to-[#e273ee]"
                      style={{ width: '0%' }}
                    />
                  </div>
                </div>

                {/* Mode selector: Volume Duck / Visual Opacity / Both */}
                <div className="space-y-1">
                  <span className="block text-[11px] text-neutral-300">Fade Target</span>
                  <div className="grid grid-cols-3 gap-1 bg-[#05070c] p-0.5 rounded-md border border-[rgba(234,241,255,0.1)]">
                    {BEAT_FADE_MODES.map((m) => {
                      const active = resolvedBeatFade.mode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          data-testid={`beat-fade-mode-${m.id}`}
                          aria-pressed={active}
                          title={m.description}
                          onClick={() =>
                            onUpdateConfig({
                              beatFade: { ...resolvedBeatFade, mode: m.id },
                            })
                          }
                          className={`py-1 px-1.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#181e2c] text-[#00d8ff] border border-[#00d8ff]/40'
                              : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                          }`}
                        >
                          {m.shortLabel === 'Duck'
                            ? 'Volume Duck'
                            : m.shortLabel === 'Opacity'
                              ? 'Visual Fade'
                              : 'Both'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Scope selector: Lyric Transitions / Every Kick */}
                <div className="space-y-1">
                  <span className="block text-[11px] text-neutral-300">Trigger Window</span>
                  <div className="grid grid-cols-2 gap-1 bg-[#05070c] p-0.5 rounded-md border border-[rgba(234,241,255,0.1)]">
                    {BEAT_FADE_SCOPES.map((s) => {
                      const active = resolvedBeatFade.scope === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          data-testid={`beat-fade-scope-${s.id}`}
                          aria-pressed={active}
                          title={s.description}
                          onClick={() =>
                            onUpdateConfig({
                              beatFade: { ...resolvedBeatFade, scope: s.id },
                            })
                          }
                          className={`py-1 px-2 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                              : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                          }`}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                  {resolvedBeatFade.scope === 'lyric-transitions' && cuesCount === 0 && (
                    <p className="text-[10px] text-[#8d96aa]">
                      Add lyrics or switch to Every Kick to hear continuous kick ducking.
                    </p>
                  )}
                </div>

                {/* Fade Depth Slider + Quick Presets */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="beat-fade-depth-slider" className="text-neutral-300">
                      Fade Depth
                    </label>
                    <div className="flex items-center gap-1.5">
                      {[0.25, 0.45, 0.7].map((preset) => {
                        const pct = Math.round(preset * 100);
                        const isActive = Math.abs(resolvedBeatFade.depth - preset) < 0.01;
                        return (
                          <button
                            key={preset}
                            type="button"
                            data-testid={`beat-fade-depth-preset-${pct}`}
                            onClick={() =>
                              onUpdateConfig({
                                beatFade: { ...resolvedBeatFade, depth: preset },
                              })
                            }
                            className={`px-1.5 py-0.25 rounded text-[10px] font-mono tabular-nums border transition-colors ${
                              isActive
                                ? 'bg-[#00d8ff]/15 border-[#00d8ff]/45 text-[#00d8ff]'
                                : 'bg-[#10141e] border-[rgba(234,241,255,0.08)] text-[#8d96aa] hover:text-[#f5f5f8]'
                            }`}
                          >
                            {pct}%
                          </button>
                        );
                      })}
                      <span
                        data-testid="beat-fade-depth-readout"
                        className="font-mono tabular-nums text-[11px] text-[#00d8ff] min-w-[34px] text-right"
                      >
                        {Math.round(resolvedBeatFade.depth * 100)}%
                      </span>
                    </div>
                  </div>
                  <input
                    id="beat-fade-depth-slider"
                    data-testid="beat-fade-depth-slider"
                    type="range"
                    aria-label="Beat-fade depth"
                    min={BEAT_FADE_LIMITS.minDepth}
                    max={BEAT_FADE_LIMITS.maxDepth}
                    step={BEAT_FADE_LIMITS.stepDepth}
                    value={resolvedBeatFade.depth}
                    onChange={(e) =>
                      onUpdateConfig({
                        beatFade: {
                          ...resolvedBeatFade,
                          depth: clampBeatFadeDepth(Number(e.target.value)),
                        },
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                {/* Kick Release Slider */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="beat-fade-release-slider" className="text-neutral-300">
                      Kick Release
                    </label>
                    <span
                      data-testid="beat-fade-release-readout"
                      className="font-mono tabular-nums text-[11px] text-[#a0a5b4]"
                    >
                      {resolvedBeatFade.releaseMs} ms
                    </span>
                  </div>
                  <input
                    id="beat-fade-release-slider"
                    data-testid="beat-fade-release-slider"
                    type="range"
                    aria-label="Beat-fade kick release milliseconds"
                    min={BEAT_FADE_LIMITS.minReleaseMs}
                    max={BEAT_FADE_LIMITS.maxReleaseMs}
                    step={BEAT_FADE_LIMITS.stepReleaseMs}
                    value={resolvedBeatFade.releaseMs}
                    onChange={(e) =>
                      onUpdateConfig({
                        beatFade: {
                          ...resolvedBeatFade,
                          releaseMs: clampBeatFadeReleaseMs(Number(e.target.value)),
                        },
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Beat Timing BPM Suggestion, Tap Tempo & Manual Override */}
          <div className="pt-2 border-t border-[rgba(234,241,255,0.08)] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="bpm-override-input" className="text-neutral-200">
                Tempo (BPM)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="tap-tempo-btn"
                  title="Tap rhythmically 2+ times to lock manual BPM"
                  onClick={() => {
                    const next = recordTapTempo(tapTempoRef.current, performance.now());
                    tapTempoRef.current = next;
                    setTapCount(next.timestampsMs.length);
                    if (next.bpm !== null) {
                      setBpmDraft(null);
                      onUpdateConfig({ bpmOverride: next.bpm });
                    }
                  }}
                  className="px-2 py-0.5 rounded bg-[#141821] hover:bg-[#1b2232] border border-[#00d8ff]/35 text-[10px] font-mono tabular-nums text-[#00d8ff] transition-colors whitespace-nowrap shrink-0"
                >
                  {tapCount > 1 ? `Tap (${tapCount})` : 'Tap Tempo'}
                </button>
                <span
                  data-testid="suggested-bpm-label"
                  className="font-mono tabular-nums text-[11px] text-neutral-400"
                >
                  Detected: {suggestedBpm}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
              <button
                type="button"
                data-testid="bpm-mode-auto"
                aria-pressed={config.bpmOverride === null}
                onClick={() => onUpdateConfig({ bpmOverride: null })}
                className={`py-1 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  config.bpmOverride === null
                    ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                    : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                }`}
              >
                Auto ({suggestedBpm})
              </button>
              <button
                type="button"
                data-testid="bpm-mode-manual"
                aria-pressed={config.bpmOverride !== null}
                onClick={() =>
                  onUpdateConfig({ bpmOverride: config.bpmOverride ?? suggestedBpm })
                }
                className={`py-1 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  config.bpmOverride !== null
                    ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                    : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                }`}
              >
                Manual Lock
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="bpm-override-slider"
                data-testid="bpm-override-slider"
                type="range"
                aria-label="Manual BPM override slider"
                min={BPM_LIMITS.min}
                max={BPM_LIMITS.max}
                step={1}
                value={config.bpmOverride ?? suggestedBpm}
                onChange={(e) =>
                  onUpdateConfig({ bpmOverride: clampBpm(Number(e.target.value)) })
                }
                className="flex-1 min-w-0 studio-slider"
              />
              <input
                id="bpm-override-input"
                data-testid="bpm-override-input"
                type="number"
                aria-label="Beat timing BPM value"
                min={BPM_LIMITS.min}
                max={BPM_LIMITS.max}
                step={1}
                value={bpmDraft ?? String(config.bpmOverride ?? suggestedBpm)}
                onFocus={() => setBpmDraft(String(config.bpmOverride ?? suggestedBpm))}
                onChange={(e) => {
                  const raw = e.target.value;
                  setBpmDraft(raw);
                  const parsed = Number(raw);
                  if (Number.isFinite(parsed) && parsed >= BPM_LIMITS.min && parsed <= BPM_LIMITS.max) {
                    onUpdateConfig({ bpmOverride: clampBpm(parsed) });
                  }
                }}
                onBlur={() => {
                  if (bpmDraft !== null) {
                    const parsed = Number(bpmDraft);
                    if (Number.isFinite(parsed) && bpmDraft.trim() !== '') {
                      onUpdateConfig({ bpmOverride: clampBpm(parsed) });
                    }
                    setBpmDraft(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                className="w-14 px-2 py-1 text-xs font-mono tabular-nums text-center bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[#00d8ff] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>
          </div>

          {/* Beat-Matching Alignment */}
          {(() => {
            const phaseInfo = computeShiftedBeatPhase(
              currentTime * 1000,
              effectiveBpm,
              config.beatPhaseOffsetMs
            );
            const offsetDegLabel =
              phaseInfo.offsetDegrees > 0
                ? `+${phaseInfo.offsetDegrees}°`
                : `${phaseInfo.offsetDegrees}°`;
            return (
              <div className="pt-2 border-t border-[rgba(234,241,255,0.08)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="beat-align-slider" className="text-neutral-200">
                    Beat Timing Alignment
                  </label>
                  <div className="flex items-center gap-2">
                    <span
                      data-testid="beat-align-readout"
                      className="font-mono tabular-nums text-[11px] text-neutral-300"
                    >
                      {formatPhaseOffsetMs(config.beatPhaseOffsetMs)} · {offsetDegLabel}
                    </span>
                    {config.beatPhaseOffsetMs !== 0 && (
                      <button
                        type="button"
                        data-testid="beat-align-reset"
                        onClick={() => onUpdateConfig({ beatPhaseOffsetMs: 0 })}
                        className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff] transition-colors"
                      >
                        Center
                      </button>
                    )}
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  className="relative h-2 rounded-full bg-[#07090e] border border-[rgba(234,241,255,0.1)] overflow-hidden"
                >
                  <div
                    className="h-full bg-[#00d8ff]/35 transition-all duration-75"
                    style={{ width: `${Math.round(phaseInfo.phase * 100)}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#e273ee]"
                    style={{ left: `${Math.round(phaseInfo.phase * 100)}%` }}
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="beat-align-nudge-back"
                    aria-label="Delay beat phase by 10 milliseconds"
                    onClick={() =>
                      onUpdateConfig({
                        beatPhaseOffsetMs: clampBeatPhaseOffsetMs(
                          config.beatPhaseOffsetMs - BEAT_ALIGNMENT_LIMITS.nudgeMs
                        ),
                      })
                    }
                    className="px-2 py-1 text-[11px] font-mono tabular-nums text-[#a0a5b4] hover:text-[#f5f5f8] bg-[#07090e] hover:bg-[#141821] border border-[rgba(234,241,255,0.1)] rounded-md transition-colors shrink-0"
                  >
                    -10ms
                  </button>
                  <input
                    id="beat-align-slider"
                    data-testid="beat-align-slider"
                    type="range"
                    aria-label="Beat-matching phase offset in milliseconds"
                    min={BEAT_ALIGNMENT_LIMITS.minMs}
                    max={BEAT_ALIGNMENT_LIMITS.maxMs}
                    step={BEAT_ALIGNMENT_LIMITS.stepMs}
                    value={config.beatPhaseOffsetMs}
                    onChange={(e) =>
                      onUpdateConfig({
                        beatPhaseOffsetMs: clampBeatPhaseOffsetMs(Number(e.target.value)),
                      })
                    }
                    className="flex-1 min-w-0 studio-slider"
                  />
                  <button
                    type="button"
                    data-testid="beat-align-nudge-fwd"
                    aria-label="Advance beat phase by 10 milliseconds"
                    onClick={() =>
                      onUpdateConfig({
                        beatPhaseOffsetMs: clampBeatPhaseOffsetMs(
                          config.beatPhaseOffsetMs + BEAT_ALIGNMENT_LIMITS.nudgeMs
                        ),
                      })
                    }
                    className="px-2 py-1 text-[11px] font-mono tabular-nums text-[#a0a5b4] hover:text-[#f5f5f8] bg-[#07090e] hover:bg-[#141821] border border-[rgba(234,241,255,0.1)] rounded-md transition-colors shrink-0"
                  >
                    +10ms
                  </button>
                </div>
              </div>
            );
          })()}
        </InspectorSectionDropdown>
          </div>
        )}

        {activeGroup === 'lyrics' && (
          <div data-testid="inspector-group-lyrics" className="space-y-2.5 pb-2">
        {/* 8. Lyrics & Title Display */}
        <InspectorSectionDropdown
          {...sectionMeta('lyrics-style')}
          icon={<SectionIcon id="lyrics-style" />}
          summary={getSectionSummary('lyrics-style')}
          isOpen={openSections['lyrics-style']}
          isModified={modifiedMap['lyrics-style']}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <label className="flex items-center justify-between text-xs text-neutral-200 cursor-pointer">
            <span>Show Lyrics on Video</span>
            <input
              type="checkbox"
              checked={config.showLyrics}
              onChange={(e) => onUpdateConfig({ showLyrics: e.target.checked })}
              className="accent-[#00d8ff] w-4 h-4 rounded"
            />
          </label>

          <div>
            <span className="block text-[11px] text-[#8d96aa] mb-1.5">
              Caption Style (steady, clear, non-pulsing)
            </span>
            <div className="grid grid-cols-3 gap-1.5 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
              {LYRIC_TEMPLATES.map((style) => {
                const active = config.lyricStyle === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => onUpdateConfig({ lyricStyle: style.id })}
                    aria-pressed={active}
                    className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#8d96aa]">
                Screen Location
              </span>
              <div className="flex items-center gap-2">
                {config.lyricPosition === 'custom' && (
                  <span className="text-[10px] font-mono tabular-nums text-[#e273ee]">
                    Custom ({formatLyricOffsetPct(normalizeLyricOffset(config.lyricOffset).x)}, {formatLyricOffsetPct(normalizeLyricOffset(config.lyricOffset).y)})
                  </span>
                )}
                {!isDefaultLyricPlacement(config) && (
                  <button
                    type="button"
                    data-testid="reset-lyric-pos-btn"
                    onClick={() =>
                      onUpdateConfig({
                        lyricPosition: 'bottom',
                        lyricOffset: { ...DEFAULT_LYRIC_OFFSET },
                      })
                    }
                    className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff] transition-colors"
                  >
                    Default
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
              {(
                [
                  { id: 'bottom', label: 'Bottom' },
                  { id: 'center', label: 'Center' },
                  { id: 'top', label: 'Top' },
                ] as const
              ).map((pos) => {
                const normLyric = normalizeLyricOffset(config.lyricOffset);
                const active =
                  pos.id === 'center'
                    ? config.lyricPosition === 'custom' &&
                      Math.abs(normLyric.x) < 0.02 &&
                      Math.abs(normLyric.y) < 0.02
                    : config.lyricPosition === pos.id;
                return (
                  <button
                    key={pos.id}
                    type="button"
                    data-testid={`lyric-pos-${pos.id}`}
                    onClick={() =>
                      onUpdateConfig({
                        lyricPosition: pos.id === 'center' ? 'custom' : (pos.id as LyricPositionId),
                        lyricOffset: getPresetLyricOffset(pos.id as LyricPositionId),
                      })
                    }
                    aria-pressed={active}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                        : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {pos.label}
                  </button>
                );
              })}
            </div>

            {(() => {
              const resolvedLyricOffset = normalizeLyricOffset(
                config.lyricOffset,
                getPresetLyricOffset(config.lyricPosition)
              );
              return (
                <div className="space-y-2 pt-1">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <label htmlFor="lyric-offset-x" className="text-neutral-300">
                        Left / Right (X)
                      </label>
                      <span
                        data-testid="lyric-offset-x-readout"
                        className="font-mono tabular-nums text-[11px] text-neutral-400"
                      >
                        {formatLyricOffsetPct(resolvedLyricOffset.x)}
                      </span>
                    </div>
                    <input
                      id="lyric-offset-x"
                      data-testid="lyric-offset-x-slider"
                      type="range"
                      min={LYRIC_OFFSET_LIMITS.min}
                      max={LYRIC_OFFSET_LIMITS.max}
                      step={LYRIC_OFFSET_LIMITS.step}
                      value={resolvedLyricOffset.x}
                      onChange={(e) =>
                        onUpdateConfig({
                          lyricPosition: 'custom',
                          lyricOffset: {
                            ...resolvedLyricOffset,
                            x: clampLyricOffsetAxis(Number(e.target.value)),
                          },
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <label htmlFor="lyric-offset-y" className="text-neutral-300">
                        Up / Down (Y)
                      </label>
                      <span
                        data-testid="lyric-offset-y-readout"
                        className="font-mono tabular-nums text-[11px] text-neutral-400"
                      >
                        {formatLyricOffsetPct(resolvedLyricOffset.y)}
                      </span>
                    </div>
                    <input
                      id="lyric-offset-y"
                      data-testid="lyric-offset-y-slider"
                      type="range"
                      min={LYRIC_OFFSET_LIMITS.min}
                      max={LYRIC_OFFSET_LIMITS.max}
                      step={LYRIC_OFFSET_LIMITS.step}
                      value={resolvedLyricOffset.y}
                      onChange={(e) =>
                        onUpdateConfig({
                          lyricPosition: 'custom',
                          lyricOffset: {
                            ...resolvedLyricOffset,
                            y: clampLyricOffsetAxis(Number(e.target.value)),
                          },
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <p className="text-[11px] text-[#8d96aa]">
                    Tip: Select Move: Lyrics above the stage to drag lyrics anywhere freely.
                  </p>
                </div>
              );
            })()}
          </div>

          <label className="flex items-center justify-between pt-1 text-xs text-neutral-200 cursor-pointer">
            <span>Show Song Title &amp; Artist Label</span>
            <input
              type="checkbox"
              checked={config.showTrackMeta}
              onChange={(e) => onUpdateConfig({ showTrackMeta: e.target.checked })}
              className="accent-[#00d8ff] w-4 h-4 rounded"
            />
          </label>
        </InspectorSectionDropdown>

        {/* 9. Text Appearance */}
        {(() => {
          const textAppearance = normalizeLyricTextAppearance(config.textAppearance);
          return (
            <InspectorSectionDropdown
              {...sectionMeta('text-appearance')}
              icon={<SectionIcon id="text-appearance" />}
              summary={getSectionSummary('text-appearance')}
              isOpen={openSections['text-appearance']}
              isModified={modifiedMap['text-appearance']}
              onToggle={handleToggleSection}
              onReset={handleResetSection}
            >
              <div data-testid="text-appearance-panel" className="space-y-3">
                {/* Font Weight */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-neutral-200">Font Weight</span>
                    <span
                      data-testid="lyric-font-weight-readout"
                      className="font-mono tabular-nums text-[11px] text-[#00d8ff]"
                    >
                      {textAppearance.fontWeight} · {getLyricFontWeightLabel(textAppearance.fontWeight)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
                    {LYRIC_FONT_WEIGHT_OPTIONS.map((opt) => {
                      const active = textAppearance.fontWeight === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          data-testid={`lyric-weight-${opt.value}`}
                          aria-pressed={active}
                          onClick={() =>
                            onUpdateConfig({
                              textAppearance: {
                                ...textAppearance,
                                fontWeight: opt.value,
                              },
                            })
                          }
                          className={`py-1.5 px-1.5 rounded-md text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40 font-semibold'
                              : 'text-[#a0a5b4] hover:text-[#f5f5f8] border border-transparent font-medium'
                          }`}
                        >
                          {opt.shortLabel} {opt.label === 'ExtraBold' ? 'Extra' : opt.label === 'SemiBold' ? 'Semi' : opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Letter Spacing */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-0.5">
                    <label
                      htmlFor="lyric-letter-spacing-slider"
                      className="text-neutral-200 font-medium"
                    >
                      Letter Spacing
                    </label>
                    <div className="flex items-center gap-2">
                      {Math.abs(textAppearance.letterSpacingPx) >= 0.01 && (
                        <button
                          type="button"
                          data-testid="reset-letter-spacing-btn"
                          onClick={() =>
                            onUpdateConfig({
                              textAppearance: {
                                ...textAppearance,
                                letterSpacingPx:
                                  LYRIC_TEXT_APPEARANCE_LIMITS.defaultLetterSpacingPx,
                              },
                            })
                          }
                          className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff] transition-colors"
                        >
                          0 px
                        </button>
                      )}
                      <span
                        data-testid="lyric-letter-spacing-readout"
                        className="font-mono tabular-nums text-[11px] text-neutral-300"
                      >
                        {formatLyricLetterSpacingPx(textAppearance.letterSpacingPx)}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#8d96aa] mb-1.5">
                    Adjust horizontal tracking between lyric characters.
                  </p>
                  <input
                    id="lyric-letter-spacing-slider"
                    data-testid="lyric-letter-spacing-slider"
                    type="range"
                    aria-label="Lyric letter spacing"
                    min={LYRIC_TEXT_APPEARANCE_LIMITS.minLetterSpacingPx}
                    max={LYRIC_TEXT_APPEARANCE_LIMITS.maxLetterSpacingPx}
                    step={LYRIC_TEXT_APPEARANCE_LIMITS.stepLetterSpacingPx}
                    value={textAppearance.letterSpacingPx}
                    onChange={(e) =>
                      onUpdateConfig({
                        textAppearance: {
                          ...textAppearance,
                          letterSpacingPx: clampLyricLetterSpacingPx(Number(e.target.value)),
                        },
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                {/* Text-Shadow Intensity */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-0.5">
                    <label
                      htmlFor="lyric-shadow-intensity-slider"
                      className="text-neutral-200 font-medium"
                    >
                      Text-Shadow Intensity
                    </label>
                    <div className="flex items-center gap-2">
                      {Math.abs(
                        textAppearance.shadowIntensity -
                          LYRIC_TEXT_APPEARANCE_LIMITS.defaultShadowIntensity
                      ) >= 0.01 && (
                        <button
                          type="button"
                          data-testid="reset-shadow-intensity-btn"
                          onClick={() =>
                            onUpdateConfig({
                              textAppearance: {
                                ...textAppearance,
                                shadowIntensity:
                                  LYRIC_TEXT_APPEARANCE_LIMITS.defaultShadowIntensity,
                              },
                            })
                          }
                          className="text-[11px] text-[#00d8ff] hover:text-[#82e5ff] transition-colors"
                        >
                          100%
                        </button>
                      )}
                      <span
                        data-testid="lyric-shadow-intensity-readout"
                        className="font-mono tabular-nums text-[11px] text-neutral-300"
                      >
                        {formatLyricShadowPct(textAppearance.shadowIntensity)}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#8d96aa] mb-1.5">
                    Controls drop-shadow and glow strength behind stage captions.
                  </p>
                  <input
                    id="lyric-shadow-intensity-slider"
                    data-testid="lyric-shadow-intensity-slider"
                    type="range"
                    aria-label="Lyric text-shadow intensity"
                    min={LYRIC_TEXT_APPEARANCE_LIMITS.minShadowIntensity}
                    max={LYRIC_TEXT_APPEARANCE_LIMITS.maxShadowIntensity}
                    step={LYRIC_TEXT_APPEARANCE_LIMITS.stepShadowIntensity}
                    value={textAppearance.shadowIntensity}
                    onChange={(e) =>
                      onUpdateConfig({
                        textAppearance: {
                          ...textAppearance,
                          shadowIntensity: clampLyricShadowIntensity(Number(e.target.value)),
                        },
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                {/* Live Typography Specimen Preview */}
                <div className="p-2.5 rounded-md bg-[#07090e] border border-[rgba(234,241,255,0.1)] text-center overflow-hidden">
                  <span className="block text-[10px] font-mono uppercase tracking-wider text-[#7b8394] mb-1">
                    Stage Lyric Preview
                  </span>
                  <p
                    data-testid="text-appearance-preview"
                    className="font-display text-sm text-[#f5f5f8] truncate"
                    style={{
                      fontWeight: textAppearance.fontWeight,
                      letterSpacing: `${(textAppearance.letterSpacingPx * 0.5).toFixed(2)}px`,
                      textShadow:
                        textAppearance.shadowIntensity <= 0.001
                          ? 'none'
                          : `0 0 ${(8 * textAppearance.shadowIntensity).toFixed(1)}px ${palettePrimary}`,
                    }}
                  >
                    Static clears across the midnight dial
                  </p>
                </div>
              </div>
            </InspectorSectionDropdown>
          );
        })()}
          </div>
        )}

        {activeGroup === 'presets' && (
          <div data-testid="inspector-group-presets" className="space-y-2.5 pb-2">
        {/* 10. Preset Gallery */}
        <InspectorSectionDropdown
          {...sectionMeta('presets')}
          icon={<SectionIcon id="presets" />}
          summary={getSectionSummary('presets')}
          isOpen={openSections.presets}
          isModified={modifiedMap.presets}
          resetLabel="Clear"
          resetTitle="Clear selected preset and input"
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <div data-testid="preset-gallery-panel" className="space-y-2.5">
            {/* Save Current Full Setup */}
            <div className="flex gap-1.5">
              <input
                type="text"
                aria-label="Preset name"
                data-testid="preset-name-input"
                value={presetNameDraft}
                onChange={(e) => setPresetNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSavePreset();
                  }
                }}
                placeholder="Save current setup..."
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#07090e] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] placeholder:text-[#7b8394] focus:outline-none focus:border-[#00d8ff]"
              />
              <button
                type="button"
                onClick={handleSavePreset}
                disabled={!presetNameDraft.trim()}
                data-testid="save-preset-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] disabled:opacity-40 disabled:pointer-events-none rounded-[5px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
              >
                <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save</span>
              </button>
            </div>

            {/* Filter Tabs (All / Custom / Studio) */}
            <div className="grid grid-cols-3 gap-1 bg-[#07090e] p-1 rounded-lg border border-[rgba(234,241,255,0.11)]">
              {(
                [
                  { id: 'all', label: `All (${galleryEntries.length})` },
                  { id: 'custom', label: `Custom (${savedPresets.length})` },
                  { id: 'studio', label: `Studio (${BUILTIN_STUDIO_PRESETS.length})` },
                ] as const
              ).map((tab) => {
                const active = presetGalleryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`preset-filter-${tab.id}`}
                    aria-pressed={active}
                    onClick={() => {
                      setPresetGalleryFilter(tab.id);
                      if (tab.id === 'custom') {
                        setPresetStyleCategory('all');
                      }
                    }}
                    className={`py-1 px-1.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[#00d8ff]/40'
                        : 'text-[#8d96aa] hover:text-[#f5f5f8] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {presetGalleryFilter !== 'custom' && (
              <div
                role="group"
                aria-label="Filter studio presets by category"
                className="flex flex-wrap items-center gap-1"
              >
                {(['all', ...STUDIO_PRESET_CATEGORIES] as const).map((cat) => {
                  const active = presetStyleCategory === cat;
                  const label = cat === 'all' ? 'All Styles' : cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      data-testid={`preset-style-filter-${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                      onClick={() => setPresetStyleCategory(cat)}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap border ${
                        active
                          ? 'bg-[#181e2c] text-[#00d8ff] border-[#00d8ff]/40'
                          : 'bg-[#07090e] text-[#8d96aa] hover:text-[#f5f5f8] border-[rgba(234,241,255,0.09)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* One-Click Preset Cards */}
            {filteredGalleryEntries.length === 0 ? (
              <div className="px-3 py-4 rounded-lg bg-[#07090e] border border-dashed border-[rgba(234,241,255,0.11)] text-center">
                <p className="text-[11px] text-[#8d96aa]">
                  No custom presets saved yet. Name your current setup above and click Save.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5" role="list" aria-label="Preset gallery">
                {filteredGalleryEntries.map((entry) => {
                  const summary = summarizePresetConfig(entry.config);
                  const isActive = matchedGalleryEntry?.id === entry.id;
                  return (
                    <div
                      key={entry.id}
                      role="listitem"
                      className={`group rounded-lg border transition-colors overflow-hidden ${
                        isActive
                          ? 'bg-[#141a28] border-[#00d8ff]/65 shadow-[0_0_0_1px_rgba(0,216,255,0.2)]'
                          : 'bg-[#07090e] border-[rgba(234,241,255,0.11)] hover:border-[rgba(234,241,255,0.24)] hover:bg-[#0d111a]'
                      }`}
                    >
                      {/* Palette Accent Strip */}
                      <div
                        className="h-1 w-full"
                        style={{
                          background: `linear-gradient(90deg, ${summary.palettePrimary}, ${summary.paletteSecondary})`,
                        }}
                        aria-hidden="true"
                      />
                      <div className="p-2.5 flex items-start gap-2">
                        <button
                          type="button"
                          data-testid={`preset-card-${entry.id}`}
                          aria-pressed={isActive}
                          onClick={() => handleApplyGalleryPreset(entry)}
                          className="flex-1 min-w-0 text-left space-y-1 focus-visible:outline-2 focus-visible:outline-[#00d8ff] rounded"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-[#f5f5f8] truncate flex items-center gap-1.5">
                              {isActive && (
                                <Check
                                  className="w-3 h-3 text-[#00d8ff] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">{entry.name}</span>
                            </span>
                            <span
                              className={`text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                                entry.isBuiltIn
                                  ? 'bg-[#181e2c] text-[#8d96aa]'
                                  : 'bg-[#00d8ff]/15 text-[#00d8ff]'
                              }`}
                            >
                              {entry.isBuiltIn ? entry.category : 'Custom'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[#9aa3b5] leading-snug">
                            <span className="text-[#d6dce8] font-medium">
                              {summary.templateName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {summary.lyricStyleLabel} ({summary.fontWeightLabel})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#8d96aa]">
                              {summary.audioEffectsLabel}
                            </span>
                          </div>
                        </button>

                        {!entry.isBuiltIn && (
                          <div className="flex items-center gap-1 shrink-0 pt-0.5">
                            <button
                              type="button"
                              data-testid={`update-preset-${entry.id}`}
                              onClick={() => handleOverwritePreset(entry.name)}
                              aria-label={`Update ${entry.name} with current settings`}
                              title="Update preset with current settings"
                              className="p-1 text-[#8d96aa] hover:text-[#00d8ff] bg-[#0c1018] border border-[rgba(234,241,255,0.1)] rounded transition-colors"
                            >
                              <RefreshCw className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              data-testid={`delete-preset-${entry.id}`}
                              onClick={() => handleDeletePresetById(entry.id)}
                              aria-label={`Delete ${entry.name}`}
                              title="Delete preset"
                              className="p-1 text-[#8d96aa] hover:text-red-400 bg-[#0c1018] border border-[rgba(234,241,255,0.1)] rounded transition-colors"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </InspectorSectionDropdown>
          </div>
        )}
      </div>
    </aside>
  );
}

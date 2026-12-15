import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Activity,
  ALargeSmall,
  Bookmark,
  BookmarkPlus,
  Check,
  CircleDot,
  Film,
  BarChart3,
  Headphones,
  Image as ImageIcon,
  ImagePlus,
  LayoutGrid,
  Layers,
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
  Search,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Upload,
  Waves,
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
  summarizeAudioMaster,
} from '../utils/audioMaster';
import {
  BACKGROUND_IMAGE_LIMITS,
  normalizeBackgroundImageSettings,
} from '../utils/backgroundImage';
import {
  resolveAudioTrimRange,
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
  formatMotionBlurPct,
  formatOuterGlowPct,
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
import { InspectorSectionDropdown } from './InspectorSectionDropdown';
import { AudioTrimSection } from './inspector/AudioTrimSection';
import { AudioMasteringSection } from './inspector/AudioMasteringSection';
import { VisualEffectsSection } from './inspector/VisualEffectsSection';
import {
  VisualizerTemplateBrowser,
  VisualizerTemplateIcon,
} from './inspector/VisualizerTemplateBrowser';
import { VisualizerProgressBarControls } from './inspector/VisualizerProgressBarControls';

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
    case 'templates':
      return <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'stage':
      return <Layers className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'effects':
      return <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'audio':
      return <Music2 className="w-3.5 h-3.5" aria-hidden="true" />;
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
  const [activeGroup, setActiveGroup] = useState<InspectorGroupId>('templates');
  const [inspectorSearch, setInspectorSearch] = useState('');
  const [savedPresets, setSavedPresets] = useState<SavedVisualizerPreset[]>(() =>
    readSavedPresets()
  );
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [presetGalleryFilter, setPresetGalleryFilter] = useState<'all' | 'custom' | 'studio'>('all');
  const [presetStyleCategory, setPresetStyleCategory] = useState<'all' | StudioPresetCategory>('all');
  const [bpmDraft, setBpmDraft] = useState<string | null>(null);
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

  // 60fps DOM-direct kick activity meter inside the Audio & Rhythm category (zero React re-renders)
  useEffect(() => {
    if (!subscribeBeatMetrics || activeGroup !== 'audio') return;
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
      className="w-full h-full bg-[var(--studio-panel)] flex flex-col shrink-0 min-h-0"
    >
      {/* Adobe Docked Panel Tab Bar */}
      <div className="h-[30px] shrink-0 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between pr-2">
        <div className="adobe-panel-tab">
          <h2 className="text-[11.5px] font-semibold text-[var(--studio-ink)] tracking-normal">
            Effect Controls
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {activeGroupSections.length > 1 && (
            <button
              type="button"
              data-testid="toggle-all-sections-btn"
              onClick={handleToggleAllSections}
              className="px-1.5 py-0.5 text-[10px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] rounded-md transition-colors whitespace-nowrap"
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
            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-[var(--studio-accent-strong)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] disabled:opacity-30 disabled:pointer-events-none rounded-md transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* 6 Clearly Categorized Studio Property Workspaces + Quick Search */}
      <div className="px-2.5 pt-2 pb-2 border-b border-[var(--studio-border)] bg-[var(--studio-panel)] space-y-2 shrink-0">
        <div
          role="tablist"
          aria-label="Visualizer control categories"
          className="grid grid-cols-3 gap-1 bg-[var(--studio-bg)] p-1 rounded-lg border border-[var(--studio-border)]"
        >
          {INSPECTOR_GROUPS.map((group) => {
            const active = activeGroup === group.id;
            const hasChanges = INSPECTOR_SECTIONS.some(
              (s) => s.group === group.id && modifiedMap[s.id]
            );
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`inspector-tab-${group.id}`}
                onClick={() => {
                  setActiveGroup(group.id);
                  setInspectorSearch('');
                }}
                className={`relative flex items-center justify-center gap-1.5 py-1.5 px-1.5 rounded-md text-[10.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                  active
                    ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border border-[var(--studio-accent)]/45'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/50 border border-transparent'
                }`}
              >
                <span className={active ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'}>
                  <GroupIcon id={group.id} />
                </span>
                <span>{group.shortLabel}</span>
                {hasChanges && !active && (
                  <span
                    aria-hidden="true"
                    className="w-1 h-1 rounded-full bg-[var(--studio-accent)] shrink-0"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Quick Search Bar across Templates & Controls */}
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={inspectorSearch}
            onChange={(e) => setInspectorSearch(e.target.value)}
            placeholder="Find template, fade, blur, BPM, bar..."
            aria-label="Search visualizer controls and templates"
            data-testid="inspector-quick-search"
            className="w-full pl-8 pr-7 py-1.5 text-[11.5px] bg-[var(--studio-bg)] border border-[var(--studio-border)] rounded-md text-[var(--studio-ink)] placeholder:text-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
          />
          {inspectorSearch && (
            <button
              type="button"
              onClick={() => setInspectorSearch('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Active Category Subheader */}
        {!inspectorSearch.trim() && (
          <div
            data-testid="active-workspace-banner"
            className="flex items-center justify-between gap-2 px-0.5"
          >
            <span className="text-[11px] font-semibold text-[var(--studio-ink-secondary)] truncate">
              {activeGroupMeta.label}
            </span>
            <span className="text-[10px] font-mono tabular-nums text-[var(--studio-ink-muted)] shrink-0">
              {activeGroup === 'templates'
                ? `${VISUALIZER_TEMPLATES.length} styles`
                : `${activeGroupSections.length} ${activeGroupSections.length === 1 ? 'section' : 'sections'}`}
            </span>
          </div>
        )}
      </div>

      {/* Scrollable Active Workspace Stack or Live Search Results */}
      <div className="flex-1 overflow-y-auto studio-scroll px-2 py-1.5">
        {inspectorSearch.trim() ? (
          (() => {
            const q = inspectorSearch.trim().toLowerCase();
            const matchedTemplates = VISUALIZER_TEMPLATES.filter(
              (t) =>
                t.name.toLowerCase().includes(q) ||
                t.description.toLowerCase().includes(q) ||
                t.category.toLowerCase().includes(q) ||
                t.accentLabel.toLowerCase().includes(q)
            );
            const matchedSections = INSPECTOR_SECTIONS.filter(
              (s) =>
                s.title.toLowerCase().includes(q) ||
                s.description.toLowerCase().includes(q) ||
                s.id.toLowerCase().includes(q)
            );
            return (
              <div data-testid="inspector-search-results" className="space-y-3 py-1.5 px-1">
                {matchedTemplates.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--studio-ink-muted)]">
                      Templates ({matchedTemplates.length})
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {matchedTemplates.map((tpl) => {
                        const active = config.template === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              onUpdateConfig({ template: tpl.id });
                              setActiveGroup('templates');
                              setInspectorSearch('');
                            }}
                            className={`text-left px-2.5 py-2 rounded-lg border transition-colors ${
                              active
                                ? 'bg-[var(--studio-accent)]/14 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                                : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-ink)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-0.5">
                              <span className="text-[var(--studio-accent-strong)]">
                                <VisualizerTemplateIcon id={tpl.id} />
                              </span>
                              <span className="text-[9.5px] font-mono text-[var(--studio-ink-muted)]">
                                {tpl.accentLabel}
                              </span>
                            </div>
                            <div className="text-[11.5px] font-semibold text-[var(--studio-ink)] truncate">
                              {tpl.name}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {matchedSections.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--studio-ink-muted)]">
                      Controls ({matchedSections.length})
                    </div>
                    <div className="divide-y divide-[var(--studio-border)] border border-[var(--studio-border)] rounded-lg bg-[var(--studio-bg)]">
                      {matchedSections.map((sec) => {
                        const grp = INSPECTOR_GROUPS.find((g) => g.id === sec.group);
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => {
                              setActiveGroup(sec.group);
                              setOpenSections((prev) => ({ ...prev, [sec.id]: true }));
                              setInspectorSearch('');
                            }}
                            className="w-full px-2.5 py-2 text-left hover:bg-[var(--studio-hover)]/50 transition-colors flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[12px] font-semibold text-[var(--studio-ink)] truncate">
                                {sec.title}
                              </div>
                              <div className="text-[10.5px] text-[var(--studio-ink-muted)] line-clamp-1">
                                {sec.description}
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-[var(--studio-accent-strong)] shrink-0">
                              {grp?.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {matchedTemplates.length === 0 && matchedSections.length === 0 && (
                  <p className="text-xs text-[var(--studio-ink-muted)] py-6 text-center">
                    No matching templates or controls for &ldquo;{inspectorSearch}&rdquo;.
                  </p>
                )}
              </div>
            );
          })()
        ) : (
        <>
        {activeGroup === 'audio' && (
          <div data-testid="inspector-group-audio" className="pb-2">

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
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2130] border border-[rgba(234,241,255,0.12)] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>{fileName ? 'Replace Audio' : 'Import Audio'}</span>
            </button>
          </div>

          <p className="text-[11px] text-[#a0a5b4] truncate" title={fileName || 'No audio loaded'}>
            {fileName ? (
              <>
                Current file: <span className="text-[#f5f5f8]">{fileName}</span>
              </>
            ) : (
              <span>No audio loaded</span>
            )}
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
                className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] placeholder:text-[#7b8394] focus:outline-none focus:border-[var(--studio-accent)]"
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
                className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] placeholder:text-[#7b8394] focus:outline-none focus:border-[var(--studio-accent)]"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-16 text-[11px] text-[#a0a5b4] shrink-0">Music Key</span>
              <div
                data-testid="detected-key-readout"
                aria-label="Detected musical key"
                className="flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-1 text-xs bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded-md"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Music2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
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
                        className="px-1.5 py-0.25 rounded bg-[var(--studio-accent)]/12 border border-[var(--studio-accent)]/30 font-mono text-[10px] font-semibold text-[var(--studio-accent-strong)]"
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
          <AudioTrimSection
            audioTrim={config.audioTrim}
            resolvedTrim={resolvedTrim}
            trimStartPct={trimStartPct}
            trimEndPct={trimEndPct}
            duration={duration}
            fullTrackPeaks={fullTrackPeaks}
            isPlaying={isPlaying}
            palettePrimary={palettePrimary}
            paletteSecondary={paletteSecondary}
            subscribeFrequencyData={subscribeFrequencyData}
            onUpdateConfig={onUpdateConfig}
          />
        </InspectorSectionDropdown>

        {/* 2. Pro Audio Editor (Audible + Export Mastering) */}
        <InspectorSectionDropdown
          {...sectionMeta('audio-editor')}
          icon={<SectionIcon id="audio-editor" />}
          summary={getSectionSummary('audio-editor')}
          isOpen={openSections['audio-editor']}
          isModified={modifiedMap['audio-editor']}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <AudioMasteringSection
            audioMaster={config.audioMaster}
            onUpdateConfig={onUpdateConfig}
          />
        </InspectorSectionDropdown>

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

        {activeGroup === 'templates' && (
          <div data-testid="inspector-group-templates" className="pb-2">
        {/* 1. Categorized Visualizer Templates FIRST */}
        <InspectorSectionDropdown
          {...sectionMeta('templates')}
          icon={<SectionIcon id="templates" />}
          summary={getSectionSummary('templates')}
          isOpen={openSections.templates}
          isModified={modifiedMap.templates}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <VisualizerTemplateBrowser
            selectedTemplate={config.template}
            onSelectTemplate={(templateId) => onUpdateConfig({ template: templateId })}
          />

          {/* Waveform Overlay Style (clean hairline block below templates) */}
          <div
            data-testid="waveform-style-selector"
            className="pt-3 border-t border-[var(--studio-border)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--studio-ink)]">Waveform Overlay</span>
              <span
                data-testid="waveform-style-readout"
                className="font-mono text-[11px] text-[var(--studio-accent-strong)]"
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
                    className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-md border text-[10px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                      isSelected
                        ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                        : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    <span className={isSelected ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'}>
                      <WaveformStyleIcon id={styleOpt.id} />
                    </span>
                    <span className="truncate max-w-full leading-none">{styleOpt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Template Transition Selector & Duration (clean hairline block) */}
          <div
            data-testid="template-transition-panel"
            className="pt-3 border-t border-[var(--studio-border)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--studio-ink)]">Scene Transition</span>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  data-testid="template-transition-readout"
                  className="font-mono tabular-nums text-[11px] text-[var(--studio-accent-strong)]"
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
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] text-[10px] font-medium text-[var(--studio-ink-secondary)] hover:border-[var(--studio-accent)] hover:text-[var(--studio-ink)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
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
                    className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-md border text-[10px] font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                      isSelected
                        ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                        : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    <span className={isSelected ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'}>
                      <TemplateTransitionIcon id={opt.id} />
                    </span>
                    <span className="leading-none">{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {resolvedTransition.type !== 'none' && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <label
                    htmlFor="template-transition-duration-slider"
                    className="text-[var(--studio-ink-secondary)] font-medium"
                  >
                    Duration
                  </label>
                  <span
                    data-testid="template-transition-duration-readout"
                    className="font-mono tabular-nums text-[11px] text-[var(--studio-accent-strong)]"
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
                        className={`py-1 px-1.5 rounded-md text-[10px] font-mono tabular-nums font-medium border transition-colors whitespace-nowrap ${
                          isPresetActive
                            ? 'bg-[var(--studio-accent)]/14 border-[var(--studio-accent)]/60 text-[var(--studio-accent-strong)]'
                            : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </InspectorSectionDropdown>
          </div>
        )}

        {activeGroup === 'effects' && (
          <div data-testid="inspector-group-effects" className="pb-2">
        {/* Fades, Glow & Motion */}
        <InspectorSectionDropdown
          {...sectionMeta('lighting-motion')}
          icon={<SectionIcon id="lighting-motion" />}
          summary={getSectionSummary('lighting-motion')}
          isOpen={openSections['lighting-motion']}
          isModified={modifiedMap['lighting-motion']}
          onToggle={handleToggleSection}
          onReset={handleResetSection}
        >
          <VisualEffectsSection config={config} onUpdateConfig={onUpdateConfig} />
        </InspectorSectionDropdown>

        {/* Cinema & Atmosphere FX */}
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
          </div>
        )}

        {activeGroup === 'stage' && (
          <div data-testid="inspector-group-stage" className="pb-2">
        {/* Frame, Size & Colors */}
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
            <div className="grid grid-cols-3 gap-1.5 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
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
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
            <div className="grid grid-cols-4 gap-1 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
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
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
                        className="px-1.5 py-1 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] border border-[rgba(234,241,255,0.1)] transition-colors"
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
                      className="px-1.5 py-1 rounded bg-[var(--studio-bg)] hover:bg-[#141821] text-[#cbd3e3] border border-[rgba(234,241,255,0.1)] transition-colors"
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
                    <label className="flex items-center gap-2 px-2 py-1 rounded bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] cursor-pointer">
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
                    <label className="flex items-center gap-2 px-2 py-1 rounded bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] cursor-pointer">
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
                      config.syncWithAlbumArt ? 'text-[var(--studio-accent-strong)]' : 'text-[#a0a5b4]'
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
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)] ${
                    config.syncWithAlbumArt
                      ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]'
                      : 'bg-[#141821] border-[rgba(234,241,255,0.18)]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                      config.syncWithAlbumArt
                        ? 'translate-x-4 bg-[var(--studio-accent)]'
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
                          className="flex flex-col items-center gap-1 p-1 rounded bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.08)]"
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
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2130] border border-[rgba(234,241,255,0.12)] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#e273ee]" aria-hidden="true" />
              <span>{backgroundImageUrl ? 'Replace Picture' : 'Upload Picture'}</span>
            </button>
            {backgroundImageUrl && (
              <button
                type="button"
                data-testid="remove-background-btn"
                onClick={onRemoveBackgroundImage}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-[#a0a5b4] hover:text-white bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] rounded-lg transition-colors whitespace-nowrap shrink-0"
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
                <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)]">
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
                  <div className="grid grid-cols-2 gap-1.5 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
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
                              ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
                className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] disabled:text-[#7b8394] disabled:opacity-50 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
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
              <div className="grid grid-cols-5 gap-1 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.08)]">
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
                          ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
                      className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] transition-colors"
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
                    className="w-14 pr-4 pl-1.5 py-1 text-[11px] font-mono tabular-nums text-right bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[var(--studio-accent)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-1.5 text-[10px] font-mono text-[#7b8394]"
                  >
                    %
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.08)]">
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
                          ? 'bg-[#181e2c] text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/40'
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
                      className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] transition-colors"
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

        {activeGroup === 'audio' && (
          <div data-testid="inspector-group-beat" className="pb-2">
        {/* Beat & Tempo Sync (grouped cleanly under Audio & Rhythm) */}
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
            className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.09)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[var(--studio-accent)]/10 border border-[var(--studio-accent)]/25 text-[var(--studio-accent-strong)] shrink-0">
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
                    className="px-1.5 py-0.5 rounded bg-[var(--studio-accent)]/14 border border-[var(--studio-accent)]/35 text-[11px] font-semibold text-[var(--studio-accent-strong)]"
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
            className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.09)] space-y-2"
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
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                  config.strobeEnabled
                    ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]/60'
                    : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    config.strobeEnabled
                      ? 'translate-x-4 bg-[var(--studio-accent)]'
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
                        className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] transition-colors"
                      >
                        100%
                      </button>
                    )}
                    <span
                      data-testid="strobe-intensity-readout"
                      className="font-mono tabular-nums text-[11px] text-[var(--studio-accent-strong)]"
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
            className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.09)] space-y-2"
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
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                  config.beatPulseOverlayEnabled
                    ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]/60'
                    : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    config.beatPulseOverlayEnabled
                      ? 'translate-x-4 bg-[var(--studio-accent)]'
                      : 'translate-x-0.5 bg-[#7b8394]'
                  }`}
                />
              </button>
            </div>
            {config.beatPulseOverlayEnabled && (
              <div className="pt-1.5 border-t border-[rgba(234,241,255,0.08)] flex items-center justify-between text-[10px] text-[#8d96aa]">
                <span>Trigger: Kick band (35–140 Hz)</span>
                <span className="font-mono text-[var(--studio-accent-strong)]">Screen-wide CA</span>
              </div>
            )}
          </div>

          {/* Beat-Fade — Kick-Synced Volume Ducking & Visual Opacity Transitions */}
          <div
            data-testid="beat-fade-panel"
            className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.09)] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    ref={beatFadeKickLedRef}
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full shrink-0 transition-opacity ${
                      resolvedBeatFade.enabled ? 'bg-[var(--studio-accent)]' : 'bg-[#525b70]'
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
                      className="text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)]"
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
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                  resolvedBeatFade.enabled
                    ? 'bg-[var(--studio-accent)]/25 border-[var(--studio-accent)]/60'
                    : 'bg-[#141821] border-[rgba(234,241,255,0.16)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    resolvedBeatFade.enabled
                      ? 'translate-x-4 bg-[var(--studio-accent)]'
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
                              ? 'bg-[#181e2c] text-[var(--studio-accent-strong)] border border-[var(--studio-accent)]/40'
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
                              ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
                                ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)]/45 text-[var(--studio-accent-strong)]'
                                : 'bg-[#10141e] border-[rgba(234,241,255,0.08)] text-[#8d96aa] hover:text-[#f5f5f8]'
                            }`}
                          >
                            {pct}%
                          </button>
                        );
                      })}
                      <span
                        data-testid="beat-fade-depth-readout"
                        className="font-mono tabular-nums text-[11px] text-[var(--studio-accent-strong)] min-w-[34px] text-right"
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
                  className="px-2 py-0.5 rounded bg-[#141821] hover:bg-[#1b2232] border border-[var(--studio-accent)]/35 text-[10px] font-mono tabular-nums text-[var(--studio-accent-strong)] transition-colors whitespace-nowrap shrink-0"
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

            <div className="grid grid-cols-2 gap-1.5 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
              <button
                type="button"
                data-testid="bpm-mode-auto"
                aria-pressed={config.bpmOverride === null}
                onClick={() => onUpdateConfig({ bpmOverride: null })}
                className={`py-1 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  config.bpmOverride === null
                    ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
                    ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
                className="w-14 px-2 py-1 text-xs font-mono tabular-nums text-center bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] focus:outline-none focus:border-[var(--studio-accent)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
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
                        className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] transition-colors"
                      >
                        Center
                      </button>
                    )}
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  className="relative h-2 rounded-full bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] overflow-hidden"
                >
                  <div
                    className="h-full bg-[var(--studio-accent)]/35 transition-all duration-75"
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
                    className="px-2 py-1 text-[11px] font-mono tabular-nums text-[#a0a5b4] hover:text-[#f5f5f8] bg-[var(--studio-bg)] hover:bg-[#141821] border border-[rgba(234,241,255,0.1)] rounded-md transition-colors shrink-0"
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
                    className="px-2 py-1 text-[11px] font-mono tabular-nums text-[#a0a5b4] hover:text-[#f5f5f8] bg-[var(--studio-bg)] hover:bg-[#141821] border border-[rgba(234,241,255,0.1)] rounded-md transition-colors shrink-0"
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
              className="accent-[var(--studio-accent)] w-4 h-4 rounded"
            />
          </label>

          <div>
            <span className="block text-[11px] text-[#8d96aa] mb-1.5">
              Caption Style (steady, clear, non-pulsing)
            </span>
            <div className="grid grid-cols-3 gap-1.5 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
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
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
                    className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] transition-colors"
                  >
                    Default
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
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
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
              className="accent-[var(--studio-accent)] w-4 h-4 rounded"
            />
          </label>

          <VisualizerProgressBarControls
            progressBar={config.progressBar}
            onChange={(progressBar) => onUpdateConfig({ progressBar })}
          />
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
                      className="font-mono tabular-nums text-[11px] text-[var(--studio-accent-strong)]"
                    >
                      {textAppearance.fontWeight} · {getLyricFontWeightLabel(textAppearance.fontWeight)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.1)]">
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
                              ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40 font-semibold'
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
                          className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] transition-colors"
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
                          className="text-[11px] text-[var(--studio-accent-strong)] hover:text-[var(--studio-accent-strong)] transition-colors"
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
                <div className="p-2.5 rounded-md bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.1)] text-center overflow-hidden">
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
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.11)] rounded-md text-[#f5f5f8] placeholder:text-[#7b8394] focus:outline-none focus:border-[var(--studio-accent)]"
              />
              <button
                type="button"
                onClick={handleSavePreset}
                disabled={!presetNameDraft.trim()}
                data-testid="save-preset-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
              >
                <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save</span>
              </button>
            </div>

            {/* Filter Tabs (All / Custom / Studio) */}
            <div className="grid grid-cols-3 gap-1 bg-[var(--studio-bg)] p-1 rounded-lg border border-[rgba(234,241,255,0.11)]">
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
                        ? 'bg-[#181e2c] text-[#f5f5f8] border border-[var(--studio-accent)]/40'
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
                          ? 'bg-[#181e2c] text-[var(--studio-accent-strong)] border-[var(--studio-accent)]/40'
                          : 'bg-[var(--studio-bg)] text-[#8d96aa] hover:text-[#f5f5f8] border-[rgba(234,241,255,0.09)]'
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
              <div className="px-3 py-4 rounded-lg bg-[var(--studio-bg)] border border-dashed border-[rgba(234,241,255,0.11)] text-center">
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
                          ? 'bg-[#141a28] border-[var(--studio-accent)]/65 shadow-[0_0_0_1px_rgba(0,216,255,0.2)]'
                          : 'bg-[var(--studio-bg)] border-[rgba(234,241,255,0.11)] hover:border-[rgba(234,241,255,0.24)] hover:bg-[var(--studio-panel)]'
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
                          className="flex-1 min-w-0 text-left space-y-1 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] rounded"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-[#f5f5f8] truncate flex items-center gap-1.5">
                              {isActive && (
                                <Check
                                  className="w-3 h-3 text-[var(--studio-accent-strong)] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">{entry.name}</span>
                            </span>
                            <span
                              className={`text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                                entry.isBuiltIn
                                  ? 'bg-[#181e2c] text-[#8d96aa]'
                                  : 'bg-[var(--studio-accent)]/15 text-[var(--studio-accent-strong)]'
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
                              className="p-1 text-[#8d96aa] hover:text-[var(--studio-accent-strong)] bg-[#0c1018] border border-[rgba(234,241,255,0.1)] rounded transition-colors"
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
        </>
        )}
      </div>
    </aside>
  );
}

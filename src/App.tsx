import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clapperboard, Download, FileText, Loader2, Sparkles, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { AudioMasteringWorkspace } from './components/AudioMasteringWorkspace';
import { createDemoStudioAudioWavBytes } from './utils/studioCrossSuitePro';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { ExportModal } from './components/ExportModal';
import { InspectorSidebar } from './components/InspectorSidebar';
import { KeyboardShortcutsPanel } from './components/KeyboardShortcutsPanel';
import { LyricsPanel } from './components/LyricsPanel';
import { PanelResizeHandle } from './components/PanelResizeHandle';
import { ProjectManagerModal } from './components/ProjectManagerModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { StagePreview } from './components/StagePreview';
import { StudioHomeLauncher, type StudioLaunchTarget } from './components/StudioHomeLauncher';
import type { AIStudioTab } from './components/AIStudioSuiteModal';
import type { StudioProToolsTab } from './components/StudioProToolsModal';
import { TopHeader, type MobilePaneId, type StudioPrimarySection } from './components/TopHeader';
import { StudioToolRail } from './components/StudioToolRail';
import { DesktopStatusBar } from './components/DesktopStatusBar';
import { WindowsInstallerModal } from './components/WindowsInstallerModal';
import { ApiKeySettingsModal } from './components/ApiKeySettingsModal';
import { UpdateCenterModal } from './components/UpdateCenterModal';
import { HardwareOptimizerModal } from './components/HardwareOptimizerModal';
import { AuthModal, type AuthModalMode } from './components/AuthModal';
import { ProductionNotesModal } from './components/ProductionNotesModal';
import { StudioToolsModal } from './components/StudioToolsModal';
import { PerformanceHud } from './components/PerformanceHud';
import { BatchExportFloatingIndicator } from './components/BatchExportFloatingIndicator';
import { useBatchExportQueue } from './hooks/useBatchExportQueue';
import { useStudioModals } from './hooks/useStudioModals';
import {
  computeChecklistProgress,
  createDefaultProductionNotes,
  type ProductionNotesState,
} from './utils/productionNotes';
import { useWorkspaceState } from './hooks/useWorkspaceState';
import { useAudioPlayback } from './hooks/useAudioPlayback';
import { PALETTE_PRESETS, VISUALIZER_TEMPLATES } from './constants/presets';
import { useFirebase, type CloudStudioProject } from './contexts/FirebaseContext';
import { transcriptTextToLyricCues } from './utils/aiStudioHelpers';
import { formatReleaseNotesLines } from './utils/appVersion';
import { getTrgvcDesktopBridge } from './utils/desktopBridge';
import { prepareSafeExportGpuMemory } from './utils/safeExportGc';
import {
  applyHardwareOptimizationToConfig,
  detectClientHardwareSnapshot,
  evaluateSystemHardwareOptimization,
  fetchHostHardwareSnapshot,
  hasManualGpuProfileOverride,
  setManualGpuProfileOverride,
  type SystemHardwareReport,
} from './utils/systemHardwareOptimizer';
import {
  applyPaneDelta,
  DEFAULT_STUDIO_PANEL_LAYOUT,
  dispatchResetAllPanelLayouts,
  PANEL_LAYOUT_RESET_EVENT,
} from './utils/panelLayout';
import {
  dispatchOmniAiPreset,
  dispatchOmniPhotoPreset,
  dispatchOmniVideoPreset,
  executeOmni1000Feature,
  OMNI_1000_FEATURES,
  resolveSurfaceTheme,
  STUDIO_SURFACE_THEMES,
  SURFACE_THEME_STORAGE_KEY,
  type Omni1000CategoryId,
  type StudioSurfaceThemeId,
} from './utils/studioOmni1000';
import type { VideoEditorExportJob } from './utils/videoEditorExportBridge';
import { computeSpectrumFrameFromPcm } from './utils/offlineAudioSpectrum';

const StudioOmni1000Hub = lazy(() =>
  import('./components/StudioOmni1000Hub').then((m) => ({ default: m.StudioOmni1000Hub }))
);
const StudioProToolsModal = lazy(() =>
  import('./components/StudioProToolsModal').then((m) => ({ default: m.StudioProToolsModal }))
);
const AIStudioSuiteModal = lazy(() =>
  import('./components/AIStudioSuiteModal').then((m) => ({ default: m.AIStudioSuiteModal }))
);
const VideoEditorModal = lazy(() =>
  import('./components/VideoEditorModal').then((m) => ({ default: m.VideoEditorModal }))
);
const AlbumBatchStudioModal = lazy(() =>
  import('./components/AlbumBatchStudioModal').then((m) => ({ default: m.AlbumBatchStudioModal }))
);
const PictureEditorWorkspace = lazy(() =>
  import('./components/PictureEditorWorkspace').then((m) => ({ default: m.PictureEditorWorkspace }))
);
import type {
  AudioMetrics,
  ExportStreamMode,
  GpuPerformanceProfile,
  LyricCue,
  PalettePreset,
  SafeAreaGuideMode,
  StageGridOverlayMode,
  StudioThemeMode,
  TimelineMarker,
  VisualizerConfig,
  WorkspaceLayoutPreset,
} from './types';
import {
  computeStudioPaletteCssVars,
  extractPaletteFromImage,
  resolveActivePalette,
} from './utils/albumArtPalette';
import {
  AUDIO_COMPRESSOR_PRESETS,
  computeFadeGainAtTime,
  dbToLinearGain,
  normalizeAudioMaster,
} from './utils/audioMaster';
import {
  alignTranscribedLyricsToTrim,
  formatClientTranscriptionError,
  prepareAudioForTranscription,
} from './utils/audioTranscribePrep';
import {
  clampAudioTimeToTrim,
  DEFAULT_AUDIO_TRIM,
  resolveAudioTrimRange,
  slicePcmForTrimRange,
  updateAudioTrimEnd,
  updateAudioTrimStart,
} from './utils/audioTrim';
import {
  validateBackgroundImageFile,
} from './utils/backgroundImage';
import { createBeatDetectorState, stepBeatDetector } from './utils/beatDetector';
import { computeBeatFadeEnvelope } from './utils/beatFade';
import { computeBeatFrameHighlight } from './utils/beatPulseEffect';
import { computeBeatPulseOverlayPlan } from './utils/beatPulseOverlay';
import {
  decodeAudioForStudio,
  estimateBpmFromPcm,
  estimateKeyFromPcm,
  extractWaveformPeaksFromPcm,
  type DecodedAudioData,
  type DetectedMusicalKey,
} from './utils/bpmAnalyzer';
import { createDemoWavBlob, DEMO_LYRICS, DEMO_TRACK_META } from './utils/demoAudio';
import {
  DEFAULT_STUDIO_CONFIG,
  getFullStudioResetPatch,
  resolveSectionIdFromDomId,
  type InspectorSectionId,
} from './utils/inspectorSections';
import {
  clampSeekTime,
  isEditableShortcutTarget,
  resolvePlaybackShortcut,
} from './utils/keyboard';
import {
  analyzeLyricRhythmSync,
  applyBestFitLyricSync,
  extractRhythmProfileFromPcm,
  type AudioRhythmProfile,
  type LyricAutoSyncAnalysis,
} from './utils/lyricAutoSync';
import {
  applyLyricRhythmCorrection,
  computeLyricRhythmCorrection,
  DEFAULT_RHYTHM_CORRECTION_OPTIONS,
  detectBeatPeaksFromWaveform,
  type LyricRhythmCorrectionPlan,
  type RhythmCorrectionOptions,
} from './utils/lyricRhythmCorrection';
import { formatTimecode } from './utils/lyrics';
import { createPanelContainerVariants } from './utils/motionPresets';
import {
  applyPresetToConfig,
  BUILTIN_STUDIO_PRESETS,
  doesConfigMatchPreset,
} from './utils/presetGallery';
import { readSavedPresets, savePreset } from './utils/presetStorage';
import { saveProjectBackup, loadProjectBackup } from './utils/projectBackup';
import {
  clearExportInProgress,
  clearFullProjectRecovery,
  detectInterruptedExport,
  loadFullProjectRecovery,
  parseRecoveryQueryFlags,
  saveFullProjectRecovery,
  shouldRestoreRecoverySnapshot,
} from './utils/projectRecoveryStore';
import {
  isStudioClosing,
  shouldPreserveCrashRecoveryOnStartup,
} from './utils/sessionCleanup';
import {
  createInitialABSlots,
  createStudioHistory,
  EMPTY_AB_LOOP,
  generateRemixLookPatch,
  isABLoopActive,
  pushStudioHistory,
  redoStudioHistory,
  switchABSlot,
  undoStudioHistory,
  type ABCompareSlots,
  type ABLoopRegion,
  type ABSlotId,
  type StudioCommandItem,
  type StudioHistoryState,
} from './utils/studioWorkflow';
import {
  releaseVisualizerEffectBuffers,
  renderLyricsOverlay,
  renderVisualizerFrame,
} from './utils/visualizerRenderer';
import {
  buildProjectJsonFilename,
  parseProjectImportJson,
  serializeProjectJson,
} from './utils/projectFile';
import {
  deleteProjectSlot,
  readSavedProjects,
  saveProjectSlot,
  type SavedStudioProject,
} from './utils/projectLibrary';
import {
  addTimelineMarker,
  stepFrameTime,
  type TimelinePlaybackRate,
} from './utils/timelineEditor';
import {
  getDivisionMeta,
  snapAllLyricCuesToBeatGrid,
  splitLyricCueWithBeatGrid,
  type LyricGridDivision,
} from './utils/lyricBeatGrid';
import { useAppAutoUpdate } from './utils/usePWAInstall';
import { getResolutionDimensions } from './utils/exportResolution';
import {
  computeStagePreviewDimensions,
  getOrCreateStageOffscreenController,
  type StageOffscreenController,
} from './utils/offscreenStagePipeline';
import {
  clampVisualizerScale,
  normalizeVisualizerChanges,
  resolveActiveVisualizerTemplate,
  stepVisualizerScale,
} from './utils/visualizerChanges';
import {
  getNeighborTemplateId,
  getSlideDirectionForTemplates,
  normalizeTemplateTransition,
  resolveAutoChangeTransition,
  type ActiveTemplateTransition,
} from './utils/templateTransition';
import {
  getGpuProfileSpec,
  optimizeConfigForLivePreview,
  resolvePreviewFrameIntervalMs,
} from './utils/gpuResourceOptimizer';
import {
  flushAllRenderPerfCaches,
  sharedStageFramePacer,
} from './utils/renderPerfCache';
import {
  autoWrapLyricCues,
  buildCleanMinimalLookPatch,
  buildProjectRenderSheet,
  buildResetVisualEffectsOnlyPatch,
  enforceMinimumCueDuration,
  findAdjacentLyricCue,
  fixOverlappingLyricCues,
  formatPlainTranscript,
  formatWebVtt,
  formatYouTubeChapters,
  generateHarmonyPalette,
  invertPaletteAccents,
  mergeShortAdjacentCues,
  normalizeLyricPunctuation,
  nudgeTimeByBeats,
  removeEmptyAndDuplicateCues,
  resolveWorkspaceLayoutPanels,
  scaleBpmTempo,
  scaleLyricCueTiming,
  smartCleanLyricCues,
  splitLongLyricCues,
  stripBracketedAnnotations,
  suggestNextChapterLabel,
} from './utils/studioToolkit2026';
import {
  AUDIO_EQ_SIGNATURE_PRESETS,
  COLOR_GRADE_LUTS,
  SOCIAL_PLATFORM_PRESETS,
  addLineBreaksEveryNWords,
  adjustPaletteBrightness,
  adjustPaletteSaturation,
  applyAudioEqSignature,
  applyColorGradeLut,
  applyRandomSafePalette,
  applySocialPlatformPreset,
  buildAtmospherePatch,
  buildBeatFadePresetPatch,
  buildCameraRigPatch,
  buildColorblindSafePalette,
  buildFadeInOutPatch,
  buildMonochromePalette,
  buildSocialCaptionPack,
  buildTriadicCinemaPalette,
  censorExplicitLyrics,
  closeTinyCueGaps,
  computeAutoGainCompensationDb,
  cycleLetterboxMode,
  cycleLyricPosition,
  cycleMirrorMode,
  cycleTemplateTransition,
  cycleWaveformStyle,
  deduplicateMarkers,
  distributeCuesEvenly,
  estimateTrackStructureMarkers,
  exportMarkersAsAudacityLabels,
  exportMarkersAsEdl,
  flipVisualizerRotation,
  formatAssSubtitles,
  formatCsvLyrics,
  generateBarMarkers,
  generateMarkersFromLyrics,
  insertLeadInGap,
  matchLyricsToVisualizerContrast,
  nudgeVisualizerOffset,
  quantizeCuesToSubdivision,
  resetVisualizerTransform,
  reverseCueOrder,
  rotateVisualizerStep,
  shiftAllMarkers,
  shiftPaletteHue,
  stripPunctuationFromCues,
  suggestTrimLoopForBars,
  warmOrCoolPalette,
  zoomVisualizerStep,
  type AtmosphereMoodId,
  type BeatFadePresetId,
  type CameraRigId,
} from './utils/studioProSuite';
import type { TemplateTransitionType, VisualizerTemplateId } from './types';

export default function App() {
  const [config, setConfig] = useState<VisualizerConfig>(() => {
    const blankDefault: VisualizerConfig = {
      ...DEFAULT_STUDIO_CONFIG,
      trackTitle: '',
      artistName: '',
    };
    if (!shouldPreserveCrashRecoveryOnStartup()) {
      return blankDefault;
    }
    const loaded = loadProjectBackup(blankDefault);
    if (
      loaded.trackTitle === DEMO_TRACK_META.title &&
      loaded.artistName === DEMO_TRACK_META.artist
    ) {
      return { ...loaded, trackTitle: '', artistName: '' };
    }
    return loaded;
  });
  const [cues, setCues] = useState<LyricCue[]>([]);
  const configRef = useRef(config);
  const cuesRef = useRef(cues);
  configRef.current = config;
  cuesRef.current = cues;

  const resolvedTrimRef = useRef(resolveAudioTrimRange(config.audioTrim, 0));

  const {
    audioBlob,
    setAudioBlob,
    audioUrl,
    setAudioUrl,
    fileName,
    setFileName,
    isDemoTrack,
    setIsDemoTrack,
    duration,
    setDuration,
    currentTime,
    setCurrentTime,
    isPlaying,
    setIsPlaying,
    isMuted,
    setIsMuted,
    isLooping,
    setIsLooping,
    suggestedBpm,
    setSuggestedBpm,
    estimatedBpm,
    setEstimatedBpm,
    detectedKey,
    setDetectedKey,
    decodedAudio,
    setDecodedAudio,
    fullTrackPeaks,
    setFullTrackPeaks,
    timelinePeaks,
    setTimelinePeaks,
    timelineMarkers,
    setTimelineMarkers,
    playbackRate,
    setPlaybackRate,
    abLoop,
    setAbLoop,
    abLoopRef,
    audioRef,
    audioCtxRef,
    analyserRef,
    mediaDestRef,
    masterFadeGainRef,
    beatFadeGainNodeRef,
    isPlayingRef,
    isLoopingRef,
    durationRef,
    ensureAudioGraph,
    ensureAudioDestinationStream,
    handleTogglePlay,
    handleSeek,
    handleSeekAndPlay,
    handlePause,
    handleToggleMute,
    handleToggleLoop,
  } = useAudioPlayback({ config, configRef, resolvedTrimRef });

  const {
    isExportOpen,
    setIsExportOpen,
    isExporting,
    setIsExporting,
    exportInitialMode,
    setExportInitialMode,
    isProjectManagerOpen,
    setIsProjectManagerOpen,
    isWindowsInstallerOpen,
    setIsWindowsInstallerOpen,
    isApiKeySettingsOpen,
    setIsApiKeySettingsOpen,
    isUpdateCenterOpen,
    setIsUpdateCenterOpen,
    isUpdateBannerDismissed,
    setIsUpdateBannerDismissed,
    isShortcutsOpen,
    setIsShortcutsOpen,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isHardwareOptimizerOpen,
    setIsHardwareOptimizerOpen,
    isProToolsOpen,
    setIsProToolsOpen,
    proToolsTab,
    setProToolsTab,
    isAiStudioOpen,
    setIsAiStudioOpen,
    aiStudioTab,
    setAiStudioTab,
    isVideoEditorOpen,
    setIsVideoEditorOpen,
    isAlbumBatchOpen,
    setIsAlbumBatchOpen,
    isModalOccludedRef,
  } = useStudioModals();

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalInitialMode, setAuthModalInitialMode] = useState<AuthModalMode>('signin');
  const openAuthModal = useCallback((mode: AuthModalMode = 'signin') => {
    setAuthModalInitialMode(mode);
    setIsAuthModalOpen(true);
  }, []);
  const [isProductionNotesOpen, setIsProductionNotesOpen] = useState(false);
  const [isStudioToolsOpen, setIsStudioToolsOpen] = useState(false);
  const [showPerformanceHud, setShowPerformanceHud] = useState(false);
  const [productionNotes, setProductionNotes] = useState<ProductionNotesState>(() =>
    createDefaultProductionNotes()
  );
  const checklistProgress = useMemo(
    () => computeChecklistProgress(productionNotes.items),
    [productionNotes.items]
  );

  const {
    savedProjects,
    setSavedProjects,
    activeProjectName,
    setActiveProjectName,
    isCinemaMode,
    setIsCinemaMode,
    handleToggleCinemaMode,
    safeAreaMode,
    setSafeAreaMode,
    handleCycleSafeAreaMode,
    stageGridMode,
    setStageGridMode,
    stageZoomPct,
    setStageZoomPct,
    stageMirrorX,
    setStageMirrorX,
    studioTheme,
    setStudioTheme,
    showHomeLauncher,
    setShowHomeLauncher,
    activeSection,
    setActiveSection,
    videoSubMode,
    setVideoSubMode,
    pendingVideoExportJob,
    setPendingVideoExportJob,
    pictureImportPayload,
    setPictureImportPayload,
    aiExternalEditImage,
    setAiExternalEditImage,
    mobilePane,
    setMobilePane,
    isDesktop,
    showInspector,
    setShowInspector,
    showLyricsPanel,
    setShowLyricsPanel,
    requestedExpand,
    setRequestedExpand,
    lyricsRevealTick,
    setLyricsRevealTick,
    projectSyncFeedback,
    setProjectSyncFeedback,
    showTemporaryProjectFeedback,
  } = useWorkspaceState();

  const [showBeatGuide, setShowBeatGuide] = useState<boolean>(true);
  const [activeVideoSequenceJob, setActiveVideoSequenceJob] = useState<VideoEditorExportJob | null>(
    null
  );
  const [hasMountedVideoEditor, setHasMountedVideoEditor] = useState<boolean>(false);
  const isVideoEditorVisible =
    !showHomeLauncher && activeSection === 'video' && videoSubMode === 'editor';
  useEffect(() => {
    if (isVideoEditorVisible) {
      setHasMountedVideoEditor(true);
    }
  }, [isVideoEditorVisible]);
  const [isOmniHubOpen, setIsOmniHubOpen] = useState<boolean>(false);
  const [omniHubInitialCategory, setOmniHubInitialCategory] = useState<'all' | Omni1000CategoryId>('all');
  const [surfaceTheme, setSurfaceTheme] = useState<StudioSurfaceThemeId>(() => {
    try {
      const saved = window.localStorage.getItem(SURFACE_THEME_STORAGE_KEY);
      if (saved) return resolveSurfaceTheme(saved).id;
    } catch {
      // Ignore storage access errors
    }
    return studioTheme === 'light' ? 'alabaster-daylight' : 'graphite-pro';
  });

  const handleSelectSurfaceTheme = useCallback(
    (nextThemeId: StudioSurfaceThemeId) => {
      const resolved = resolveSurfaceTheme(nextThemeId);
      setSurfaceTheme(resolved.id);
      setStudioTheme(resolved.baseMode);
      try {
        window.localStorage.setItem(SURFACE_THEME_STORAGE_KEY, resolved.id);
      } catch {
        // Ignore storage quota errors
      }
      showTemporaryProjectFeedback('ok', `Studio Theme: ${resolved.name}`);
    },
    [setStudioTheme, showTemporaryProjectFeedback]
  );

  const handleOpenOmniHub = useCallback((initialCategory: 'all' | Omni1000CategoryId = 'all') => {
    setOmniHubInitialCategory(initialCategory);
    setIsCommandPaletteOpen(false);
    setIsShortcutsOpen(false);
    setIsOmniHubOpen(true);
  }, [setIsCommandPaletteOpen, setIsShortcutsOpen]);

  const [visualizerLeftPx, setVisualizerLeftPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.visualizerLeftPx
  );
  const [visualizerRightPx, setVisualizerRightPx] = useState<number>(
    DEFAULT_STUDIO_PANEL_LAYOUT.visualizerRightPx
  );
  const vizLeftDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerLeftPx);
  const vizRightDragStartRef = useRef<number>(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerRightPx);

  useEffect(() => {
    const handleResetPanels = () => {
      setVisualizerLeftPx(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerLeftPx);
      setVisualizerRightPx(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerRightPx);
    };
    window.addEventListener(PANEL_LAYOUT_RESET_EVENT, handleResetPanels);
    return () => window.removeEventListener(PANEL_LAYOUT_RESET_EVENT, handleResetPanels);
  }, []);

  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [transcriptionError, setTranscriptionError] = useState<string | null>(null);
  const [transcriptionMeta, setTranscriptionMeta] = useState<string | null>(null);
  const [autoShiftOnDiverge, setAutoShiftOnDiverge] = useState<boolean>(false);
  const [lyricSnapToGrid, setLyricSnapToGrid] = useState<boolean>(true);
  const [lyricGridDivision, setLyricGridDivision] = useState<LyricGridDivision>('beat');
  const [dismissedAutoSyncSig, setDismissedAutoSyncSig] = useState<string | null>(null);
  const [autoSyncBanner, setAutoSyncBanner] = useState<{
    prevCues: LyricCue[] | null;
    message: string;
  } | null>(null);

  const [hardwareReport, setHardwareReport] = useState<SystemHardwareReport | null>(null);
  const [isHardwareScanning, setIsHardwareScanning] = useState<boolean>(false);
  const [isHardwareAutoTuned, setIsHardwareAutoTuned] = useState<boolean>(
    () => !hasManualGpuProfileOverride()
  );
  const {
    user: firebaseUser,
    authBusy: firebaseAuthBusy,
    authError: firebaseAuthError,
    authErrorDetails: firebaseAuthErrorDetails,
    signInWithGoogle,
    signInWithGoogleRedirect,
    clearAuthError,
    saveCloudProject,
  } = useFirebase();
  const [history, setHistory] = useState<StudioHistoryState>(() => createStudioHistory());
  const historyRef = useRef<StudioHistoryState>(history);
  historyRef.current = history;
  const lastHistoryPushMsRef = useRef<number>(0);
  const [abSlots, setAbSlots] = useState<ABCompareSlots>(() => createInitialABSlots());
  const [rhythmCorrectionOptions, setRhythmCorrectionOptions] = useState<RhythmCorrectionOptions>(
    () => ({ ...DEFAULT_RHYTHM_CORRECTION_OPTIONS })
  );
  const [autoRhythmCorrect, setAutoRhythmCorrect] = useState<boolean>(false);
  const [rhythmCorrectionUndo, setRhythmCorrectionUndo] = useState<{
    prevCues: LyricCue[];
    summary: string;
  } | null>(null);
  const lastAutoCorrectedSigRef = useRef<string | null>(null);
  const isDocHiddenRef = useRef<boolean>(
    typeof document !== 'undefined' ? document.hidden : false
  );
  const lastLiveDrawMsRef = useRef<number>(0);
  const lastMetricsRef = useRef<AudioMetrics>({
    bass: 0,
    mid: 0,
    treble: 0,
    overall: 0,
    beatPulse: 0,
    isBeat: false,
    beatPhase: 0,
    estimatedBpm: 120,
  });
  const globalAudioUploadRef = useRef<HTMLInputElement | null>(null);
  const globalBgUploadRef = useRef<HTMLInputElement | null>(null);
  const autoUpdate = useAppAutoUpdate();

  // Re-open notification banner whenever a brand-new GitHub version is detected
  useEffect(() => {
    if (autoUpdate.serverUpdate.updateAvailable || autoUpdate.swUpdateReady) {
      setIsUpdateBannerDismissed(false);
    }
  }, [
    autoUpdate.serverUpdate.latestVersion,
    autoUpdate.serverUpdate.updateAvailable,
    autoUpdate.swUpdateReady,
    setIsUpdateBannerDismissed,
  ]);

  // Listen for native Electron desktop menu shortcuts (Help -> Check for GitHub Updates / API Key)
  useEffect(() => {
    const bridge = getTrgvcDesktopBridge();
    if (!bridge) return;
    const unsubUpdate = bridge.onOpenUpdateModal?.(() => {
      setIsUpdateCenterOpen(true);
      void autoUpdate.checkForUpdates();
    });
    const unsubApiKey = bridge.onOpenApiKeyModal?.(() => {
      setIsApiKeySettingsOpen(true);
    });
    return () => {
      unsubUpdate?.();
      unsubApiKey?.();
    };
  }, [autoUpdate.checkForUpdates, setIsApiKeySettingsOpen, setIsUpdateCenterOpen]);

  const prefersReducedMotion = Boolean(useReducedMotion());

  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null);
  const [bgImageBlob, setBgImageBlob] = useState<Blob | null>(null);
  const [bgImageName, setBgImageName] = useState<string | null>(null);
  const [bgImageDimensions, setBgImageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [bgImageError, setBgImageError] = useState<string | null>(null);
  const [bgImageEl, setBgImageEl] = useState<HTMLImageElement | null>(null);
  const [recoveryBanner, setRecoveryBanner] = useState<{
    message: string;
    safeExportEnabled: boolean;
  } | null>(null);
  const [recoveredFromExportCrash, setRecoveredFromExportCrash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem('trgvc-export-crash-recovered') === '1';
    } catch {
      return false;
    }
  });
  const hasCompletedInitialRecoveryRef = useRef<boolean>(false);
  const [albumArtBackdropPalette, setAlbumArtBackdropPalette] = useState<PalettePreset | null>(null);
  const [backdropPaletteSource, setBackdropPaletteSource] = useState<'preset' | 'album-art'>('preset');
  const [isSyncingAlbumArt, setIsSyncingAlbumArt] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const resolvedTrim = resolveAudioTrimRange(config.audioTrim, duration);
  const rhythmProfileRef = useRef<AudioRhythmProfile | null>(null);
  const bgImageElRef = useRef(bgImageEl);
  resolvedTrimRef.current = resolvedTrim;
  bgImageElRef.current = bgImageEl;

  const isExportingRef = useRef(isExporting);
  isExportingRef.current = isExporting;

  const beatStateRef = useRef(createBeatDetectorState());
  const stageControllerRef = useRef<StageOffscreenController | null>(null);
  const prevTemplateRef = useRef<VisualizerTemplateId>(config.template);
  const manualTransitionRef = useRef<{
    fromTemplate: VisualizerTemplateId;
    toTemplate: VisualizerTemplateId;
    type: TemplateTransitionType;
    durationSec: number;
    startedAtMs: number;
    direction: 1 | -1;
  } | null>(null);
  const [transitionLoopToken, setTransitionLoopToken] = useState(0);
  const freqBufferRef = useRef<Uint8Array<ArrayBuffer>>(new Uint8Array(512));
  const timeBufferRef = useRef<Uint8Array<ArrayBuffer>>(new Uint8Array(512));
  const decodedAudioRef = useRef(decodedAudio);
  decodedAudioRef.current = decodedAudio;
  const pcmSpectrumPrevMagsRef = useRef<Float32Array | null>(null);
  const lastAudioMeterDispatchMsRef = useRef<number>(0);
  const metricsListenersRef = useRef<Set<(metrics: AudioMetrics) => void>>(new Set());
  const frequencyListenersRef = useRef<
    Set<(frequencyData: Uint8Array, sampleRate: number, isPlaying: boolean) => void>
  >(new Set());

  const subscribeBeatMetrics = useCallback((listener: (metrics: AudioMetrics) => void) => {
    metricsListenersRef.current.add(listener);
    return () => {
      metricsListenersRef.current.delete(listener);
    };
  }, []);

  const subscribeFrequencyData = useCallback(
    (listener: (frequencyData: Uint8Array, sampleRate: number, isPlaying: boolean) => void) => {
      frequencyListenersRef.current.add(listener);
      return () => {
        frequencyListenersRef.current.delete(listener);
      };
    },
    []
  );

  // Debounced persistence of project configuration backup (avoids main-thread stalls during 60fps slider drags)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (isStudioClosing()) return;
      saveProjectBackup(config);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [config]);

  const flushProjectRecoveryCheckpoint = useCallback(
    async (reason: 'autosave' | 'pre-export' | 'manual' = 'autosave') => {
      if (isStudioClosing()) return;
      saveProjectBackup(configRef.current);
      await saveFullProjectRecovery({
        config: configRef.current,
        cues: cuesRef.current,
        timelineMarkers,
        activeProjectName,
        activeSection,
        fileName,
        isDemoTrack,
        bgImageName,
        audioBlob,
        bgImageBlob,
        reason,
      });
    },
    [
      timelineMarkers,
      activeProjectName,
      activeSection,
      fileName,
      isDemoTrack,
      bgImageName,
      audioBlob,
      bgImageBlob,
    ]
  );

  // Full crash-safe IndexedDB autosave (audio blob + lyrics + markers + background image + config)
  useEffect(() => {
    if (!hasCompletedInitialRecoveryRef.current) return;
    const timer = window.setTimeout(() => {
      void flushProjectRecoveryCheckpoint('autosave');
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    config,
    cues,
    timelineMarkers,
    activeProjectName,
    activeSection,
    fileName,
    isDemoTrack,
    audioBlob,
    bgImageBlob,
    bgImageName,
    flushProjectRecoveryCheckpoint,
  ]);

  // Startup PC/System hardware resource check & automatic performance tuning
  const runHardwareResourceOptimization = useCallback(
    async (options?: { forceApply?: boolean; refreshServer?: boolean; showToast?: boolean }) => {
      const forceApply = Boolean(options?.forceApply);
      const refreshServer = Boolean(options?.refreshServer);
      const showToast = Boolean(options?.showToast);
      if (forceApply) {
        setManualGpuProfileOverride(false);
      }
      const shouldApplyPatch = forceApply || !hasManualGpuProfileOverride();
      setIsHardwareScanning(true);
      try {
        const clientSnap = detectClientHardwareSnapshot();
        // Immediate client-side pass so first frames are already optimized before network resolves
        const initialReport = evaluateSystemHardwareOptimization(clientSnap, null);
        setHardwareReport(initialReport);
        if (shouldApplyPatch) {
          setIsHardwareAutoTuned(true);
          setConfig((prev) => applyHardwareOptimizationToConfig(prev, initialReport));
        }

        const hostSnap = await fetchHostHardwareSnapshot(refreshServer);
        const fullReport = evaluateSystemHardwareOptimization(clientSnap, hostSnap);
        setHardwareReport(fullReport);
        if (shouldApplyPatch) {
          setIsHardwareAutoTuned(true);
          setConfig((prev) => applyHardwareOptimizationToConfig(prev, fullReport));
        }
        if (showToast) {
          setProjectSyncFeedback({ kind: 'ok', message: fullReport.summary });
          window.setTimeout(() => {
            setProjectSyncFeedback((curr) =>
              curr?.message === fullReport.summary ? null : curr
            );
          }, 4200);
        }
      } finally {
        setIsHardwareScanning(false);
      }
    },
    []
  );

  useEffect(() => {
    void runHardwareResourceOptimization({ forceApply: false, refreshServer: false, showToast: false });
  }, [runHardwareResourceOptimization]);

  const loadBlobIntoStudio = useCallback(
    async (
      blob: Blob,
      name: string,
      meta: { title: string; artist: string; demo: boolean },
      options?: { preserveSavedFields?: boolean }
    ) => {
      const preserveSavedFields = Boolean(options?.preserveSavedFields);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      setCurrentTime(0);

      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
      setAudioBlob(blob);
      setFileName(name);
      setIsDemoTrack(meta.demo);
      setTranscriptionError(null);
      setAutoSyncBanner(null);
      setDismissedAutoSyncSig(null);

      if (!preserveSavedFields) {
        setConfig((prev) => ({
          ...prev,
          bpmOverride: null,
          audioTrim: DEFAULT_AUDIO_TRIM,
          trackTitle: meta.title,
          artistName: meta.artist,
        }));
      }

      if (meta.demo) {
        setCues(DEMO_LYRICS);
        setDuration(DEMO_TRACK_META.duration);
        setTranscriptionMeta('Demo Sync');
      } else {
        setCues([]);
        setTranscriptionMeta(null);
      }
      if (!preserveSavedFields) {
        setTimelineMarkers([]);
        setAbLoop(EMPTY_AB_LOOP);
      }

      const decoded = await decodeAudioForStudio(blob);
      setDecodedAudio(decoded);
      if (decoded) {
        if (!meta.demo && decoded.duration > 0) {
          setDuration(decoded.duration);
        }
        setFullTrackPeaks(extractWaveformPeaksFromPcm(decoded.channelData, 72));
        setTimelinePeaks(extractWaveformPeaksFromPcm(decoded.channelData, 360));
        const activeDuration = meta.demo
          ? DEMO_TRACK_META.duration
          : decoded.duration > 0
            ? decoded.duration
            : durationRef.current;
        const activeTrim = resolveAudioTrimRange(
          preserveSavedFields ? configRef.current.audioTrim : DEFAULT_AUDIO_TRIM,
          activeDuration
        );
        const slicedPcm = slicePcmForTrimRange(decoded.channelData, decoded.sampleRate, activeTrim);
        const nextSuggested = estimateBpmFromPcm(slicedPcm, decoded.sampleRate);
        setSuggestedBpm(nextSuggested);
        setDetectedKey(estimateKeyFromPcm(slicedPcm, decoded.sampleRate));
        const effectiveInitialBpm =
          preserveSavedFields && configRef.current.bpmOverride !== null
            ? configRef.current.bpmOverride
            : nextSuggested;
        setEstimatedBpm(effectiveInitialBpm);
        beatStateRef.current = {
          ...createBeatDetectorState(),
          estimatedBpm: effectiveInitialBpm,
        };
        if (audioRef.current) {
          audioRef.current.currentTime = activeTrim.startSec;
          setCurrentTime(activeTrim.startSec);
        }
      } else {
        setDetectedKey(null);
      }
    },
    []
  );

  // Restore crash-safe IndexedDB session (audio, lyrics, markers, background image, config) or load demo track on mount
  useEffect(() => {
    let cancelled = false;

    const bootstrapSession = async () => {
      const urlFlags = parseRecoveryQueryFlags(
        typeof window !== 'undefined' ? window.location.search : ''
      );
      const interruptedExport = detectInterruptedExport();
      const crashedDuringExport = Boolean(interruptedExport || urlFlags.recoveredFromCrash);

      if (crashedDuringExport) {
        setRecoveredFromExportCrash(true);
        try {
          window.sessionStorage.setItem('trgvc-export-crash-recovered', '1');
        } catch {
          // Ignore storage error
        }
        clearExportInProgress();
        if (typeof window !== 'undefined' && urlFlags.recoveredFromCrash) {
          try {
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('recovered');
            cleanUrl.searchParams.delete('safeExport');
            cleanUrl.searchParams.delete('reason');
            window.history.replaceState({}, '', cleanUrl.toString());
          } catch {
            // Ignore history replace error
          }
        }
      }

      if (!crashedDuringExport) {
        // Normal fresh launch: guarantee no prior session audio/images/settings carry over
        await clearFullProjectRecovery();
        if (!cancelled) {
          hasCompletedInitialRecoveryRef.current = true;
        }
        return;
      }

      const blankDefaultConfig: VisualizerConfig = {
        ...DEFAULT_STUDIO_CONFIG,
        trackTitle: '',
        artistName: '',
      };
      const savedSnapshot = await loadFullProjectRecovery(blankDefaultConfig);
      if (cancelled) return;

      if (
        savedSnapshot &&
        shouldRestoreRecoverySnapshot(savedSnapshot, interruptedExport, urlFlags.recoveredFromCrash)
      ) {
        const nextConfig =
          savedSnapshot.config.trackTitle === DEMO_TRACK_META.title &&
          savedSnapshot.config.artistName === DEMO_TRACK_META.artist
            ? { ...savedSnapshot.config, trackTitle: '', artistName: '' }
            : savedSnapshot.config;

        setConfig(nextConfig);
        if (savedSnapshot.activeProjectName) {
          setActiveProjectName(savedSnapshot.activeProjectName);
        }
        setActiveSection(savedSnapshot.activeSection);

        const hasSavedUserAudio =
          Boolean(savedSnapshot.audioBlob && savedSnapshot.audioBlob.size > 0) &&
          !savedSnapshot.isDemoTrack;

        if (hasSavedUserAudio && savedSnapshot.audioBlob) {
          await loadBlobIntoStudio(
            savedSnapshot.audioBlob,
            savedSnapshot.fileName || 'restored-audio.wav',
            {
              title: nextConfig.trackTitle,
              artist: nextConfig.artistName,
              demo: false,
            },
            { preserveSavedFields: true }
          );
          if (cancelled) return;
        }

        if (savedSnapshot.cues.length > 0 && !savedSnapshot.isDemoTrack) {
          setCues(savedSnapshot.cues);
          setTranscriptionMeta(`${savedSnapshot.cues.length} lines · Auto-Restored`);
        }
        setTimelineMarkers(savedSnapshot.timelineMarkers);

        if (savedSnapshot.bgImageBlob && savedSnapshot.bgImageBlob.size > 0) {
          const restoredBgUrl = URL.createObjectURL(savedSnapshot.bgImageBlob);
          const restoredImg = new Image();
          restoredImg.onload = () => {
            if (cancelled) {
              URL.revokeObjectURL(restoredBgUrl);
              return;
            }
            if (!restoredImg.width && restoredImg.naturalWidth > 0) {
              restoredImg.width = restoredImg.naturalWidth;
            }
            if (!restoredImg.height && restoredImg.naturalHeight > 0) {
              restoredImg.height = restoredImg.naturalHeight;
            }
            setBgImageUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return restoredBgUrl;
            });
            setBgImageBlob(savedSnapshot.bgImageBlob);
            setBgImageName(savedSnapshot.bgImageName || 'Restored_Backdrop.png');
            setBgImageDimensions({
              width: restoredImg.naturalWidth,
              height: restoredImg.naturalHeight,
            });
            setBgImageError(null);
            setBgImageEl(restoredImg);
          };
          restoredImg.onerror = () => URL.revokeObjectURL(restoredBgUrl);
          restoredImg.src = restoredBgUrl;
        }

        if (crashedDuringExport) {
          setRecoveryBanner({
            message: `Recovered "${nextConfig.trackTitle || savedSnapshot.fileName}" after an interrupted export. Automatic RAM & GPU Memory Guard is active at full quality.`,
            safeExportEnabled: false,
          });
        }

        hasCompletedInitialRecoveryRef.current = true;
        return;
      }

      if (crashedDuringExport) {
        setRecoveryBanner({
          message:
            'Recovered studio after a graphics/export interruption. Automatic RAM & GPU Memory Guard protects full-quality exports (try Low-RAM pacing if needed).',
          safeExportEnabled: false,
        });
      }

      if (!cancelled) {
        hasCompletedInitialRecoveryRef.current = true;
      }
    };

    void bootstrapSession();

    return () => {
      cancelled = true;
      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
      setBgImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [loadBlobIntoStudio]);

  // Initialize dedicated OffscreenCanvas render worker once for the stage <canvas>
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const initDims = getResolutionDimensions(
      configRef.current.aspectRatio,
      configRef.current.exportResolution
    );
    const controller = getOrCreateStageOffscreenController(
      canvas,
      initDims.width,
      initDims.height
    );
    stageControllerRef.current = controller;
    controller.setBackgroundImage(bgImageElRef.current);
    controller.setSuspendedForExport(isExportingRef.current);
    return () => {
      controller.dispose();
      if (stageControllerRef.current === controller) {
        stageControllerRef.current = null;
      }
    };
  }, []);

  // Transfer background image to OffscreenCanvas worker as a zero-copy ImageBitmap once per change
  useEffect(() => {
    stageControllerRef.current?.setBackgroundImage(bgImageEl);
  }, [bgImageEl]);

  // Whenever the user switches presets/palettes, transition the studio backdrop to that preset palette
  useEffect(() => {
    setBackdropPaletteSource('preset');
  }, [config.paletteId]);

  const activeStudioBackdropPalette = useMemo(() => {
    if (config.syncWithAlbumArt && config.customPalette) {
      return config.customPalette;
    }
    if (backdropPaletteSource === 'album-art' && albumArtBackdropPalette) {
      return albumArtBackdropPalette;
    }
    return resolveActivePalette(config);
  }, [
    config.syncWithAlbumArt,
    config.customPalette,
    config.paletteId,
    backdropPaletteSource,
    albumArtBackdropPalette,
  ]);

  const studioPaletteCssVars = useMemo(
    () => computeStudioPaletteCssVars(activeStudioBackdropPalette, studioTheme),
    [activeStudioBackdropPalette, studioTheme]
  );

  // Smoothly transition CSS @property palette background tokens on :root
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const rootStyle = document.documentElement.style;
    for (const [varName, value] of Object.entries(studioPaletteCssVars)) {
      rootStyle.setProperty(varName, value);
    }
  }, [studioPaletteCssVars]);

  // Suspend live GPU rendering automatically when browser tab is hidden to save GPU/battery
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisChange = () => {
      isDocHiddenRef.current = document.hidden;
      if (document.hidden && !isExportingRef.current) {
        stageControllerRef.current?.setSuspendedForExport(true);
      } else if (!document.hidden && !isExportingRef.current) {
        stageControllerRef.current?.setSuspendedForExport(false);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  const drawSingleFrame = useCallback((nowMs: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const frameStartMs = performance.now();
    const activeConfig = configRef.current;
    const gpuProfile: GpuPerformanceProfile = activeConfig.gpuPerformanceProfile ?? 'balanced';
    const gpuSpec = getGpuProfileSpec(gpuProfile);
    const adaptiveQualityScale = sharedStageFramePacer.getStats().qualityScale;
    const livePreviewConfig = optimizeConfigForLivePreview(
      activeConfig,
      gpuProfile,
      adaptiveQualityScale
    );

    const exportDims = getResolutionDimensions(
      activeConfig.aspectRatio,
      activeConfig.exportResolution
    );
    const previewDims = computeStagePreviewDimensions(
      exportDims.width,
      exportDims.height,
      gpuSpec.previewMaxLongEdge
    );

    const controller =
      stageControllerRef.current ??
      getOrCreateStageOffscreenController(canvas, previewDims.width, previewDims.height);
    stageControllerRef.current = controller;

    // Free main thread and stage GPU textures completely while high-resolution exports run or tab is hidden
    if (isExportingRef.current || isDocHiddenRef.current) {
      return beatStateRef.current.estimatedBpm;
    }

    const freqBuffer = freqBufferRef.current;
    const timeBuffer = timeBufferRef.current;
    const analyser = analyserRef.current;
    const playheadNow = audioRef.current ? audioRef.current.currentTime : 0;

    if (isPlayingRef.current) {
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
      let hasSignal = false;
      if (analyser) {
        analyser.getByteFrequencyData(freqBuffer);
        analyser.getByteTimeDomainData(timeBuffer);
        for (let i = 0; i < freqBuffer.length; i += 4) {
          if (freqBuffer[i] > 1) {
            hasSignal = true;
            break;
          }
        }
      }
      // Seamless real-PCM FFT fallback when AudioContext/MediaElement source outputs silent frames
      if (!hasSignal && decodedAudioRef.current && decodedAudioRef.current.channelData.length > 0) {
        pcmSpectrumPrevMagsRef.current = computeSpectrumFrameFromPcm(
          decodedAudioRef.current.channelData,
          decodedAudioRef.current.sampleRate,
          playheadNow,
          pcmSpectrumPrevMagsRef.current,
          freqBuffer,
          timeBuffer,
          0.78
        );
      } else if (!analyser) {
        freqBuffer.fill(0);
        timeBuffer.fill(128);
      }
    } else {
      freqBuffer.fill(0);
      timeBuffer.fill(128);
      pcmSpectrumPrevMagsRef.current = null;
    }

    const palette = resolveActivePalette(activeConfig);
    const playhead = audioRef.current ? audioRef.current.currentTime : 0;

    const metrics = stepBeatDetector(
      beatStateRef.current,
      freqBuffer,
      nowMs,
      activeConfig.beatSensitivity,
      activeConfig.motionSmoothing,
      activeConfig.bpmOverride,
      activeConfig.beatPhaseOffsetMs,
      playhead * 1000
    );
    lastMetricsRef.current = metrics;

    const frameHighlight = computeBeatFrameHighlight(
      metrics,
      palette.primary,
      activeConfig.pulseIntensity
    );
    const beatFadeEnv = computeBeatFadeEnvelope({
      config: activeConfig.beatFade,
      metrics,
      cues: cuesRef.current,
      currentTime: playhead,
    });
    const beatPulseOverlayPlan = computeBeatPulseOverlayPlan(
      Boolean(activeConfig.beatPulseOverlayEnabled),
      metrics,
      Math.min(previewDims.width, previewDims.height)
    );

    // Apply real-time kick-synced volume ducking via dedicated Web Audio gain node
    if (audioCtxRef.current && beatFadeGainNodeRef.current) {
      const targetDuckGain =
        isPlayingRef.current && beatFadeEnv.enabled ? beatFadeEnv.audioGainMultiplier : 1;
      const tau =
        isPlayingRef.current && beatFadeEnv.enabled ? beatFadeEnv.releaseTimeConstantSec : 0.03;
      beatFadeGainNodeRef.current.gain.setTargetAtTime(
        targetDuckGain,
        audioCtxRef.current.currentTime,
        tau
      );
    }

    const normalizedTransition = normalizeTemplateTransition(activeConfig.templateTransition);
    let activeTransition: ActiveTemplateTransition | null = null;
    const pendingManual = manualTransitionRef.current;
    if (pendingManual) {
      if (normalizedTransition.type === 'none' || pendingManual.type === 'none') {
        manualTransitionRef.current = null;
      } else {
        const elapsedSec = Math.max(0, (nowMs - pendingManual.startedAtMs) / 1000);
        const progress =
          pendingManual.durationSec > 0 ? elapsedSec / pendingManual.durationSec : 1;
        if (progress >= 1) {
          manualTransitionRef.current = null;
        } else {
          activeTransition = {
            fromTemplate: pendingManual.fromTemplate,
            toTemplate: pendingManual.toTemplate,
            type: pendingManual.type,
            progress: Math.max(0.001, Math.min(0.999, progress)),
            direction: pendingManual.direction,
          };
        }
      }
    }

    const effectiveTransition =
      activeTransition ??
      resolveAutoChangeTransition({
        baseTemplate: activeConfig.template,
        autoChangeMode: normalizeVisualizerChanges(activeConfig.visualizerChanges).autoChangeMode,
        currentTimeSec: playhead,
        bpm: activeConfig.bpmOverride ?? metrics.estimatedBpm,
        beatPhaseOffsetMs: activeConfig.beatPhaseOffsetMs,
        transition: normalizedTransition,
      });

    canvas.dataset.isBeat = frameHighlight.isBeatAttr;
    canvas.dataset.beatPulse = frameHighlight.beatPulseAttr;
    canvas.dataset.beatPhase = frameHighlight.beatPhaseAttr;
    canvas.dataset.pulseIntensity = frameHighlight.pulseIntensityAttr;
    canvas.dataset.beatBpm = String(metrics.estimatedBpm);
    canvas.dataset.beatPulseOverlay = activeConfig.beatPulseOverlayEnabled ? 'true' : 'false';
    canvas.dataset.beatPulseCaPx = beatPulseOverlayPlan.offsetXPx.toFixed(2);
    canvas.dataset.beatFadeEnabled = beatFadeEnv.enabled ? 'true' : 'false';
    canvas.dataset.beatFadeActive = beatFadeEnv.active ? 'true' : 'false';
    canvas.dataset.beatFadeGain = beatFadeEnv.audioGainMultiplier.toFixed(3);
    canvas.dataset.beatFadeOpacity = beatFadeEnv.visualOpacityMultiplier.toFixed(3);
    canvas.dataset.templateTransitionActive = effectiveTransition ? 'true' : 'false';
    canvas.dataset.templateTransitionType = effectiveTransition?.type ?? normalizedTransition.type;
    canvas.dataset.templateTransitionDuration = normalizedTransition.durationSec.toFixed(2);
    canvas.dataset.templateTransitionProgress = effectiveTransition
      ? effectiveTransition.progress.toFixed(3)
      : '0';
    canvas.style.borderColor = frameHighlight.borderColor;
    canvas.style.boxShadow = frameHighlight.boxShadow;

    const sampleRate = audioCtxRef.current?.sampleRate ?? 48000;

    if (metricsListenersRef.current.size > 0) {
      metricsListenersRef.current.forEach((listener) => listener(metrics));
    }
    if (frequencyListenersRef.current.size > 0) {
      frequencyListenersRef.current.forEach((listener) =>
        listener(freqBuffer, sampleRate, isPlayingRef.current)
      );
    }

    // Offload all heavy Canvas 2D drawing (visualizer templates, glow bloom, motion blur,
    // chromatic aberration, and synced lyrics) to the dedicated OffscreenCanvas pipeline.
    controller.renderFrame({
      width: previewDims.width,
      height: previewDims.height,
      currentTime: playhead,
      duration: durationRef.current,
      isPlaying: isPlayingRef.current,
      frequencyData: freqBuffer,
      timeDomainData: timeBuffer,
      metrics,
      config: livePreviewConfig,
      palette,
      cues: cuesRef.current,
      sampleRate,
      activeTransition,
    });

    sharedStageFramePacer.recordFrame(Math.max(0.5, performance.now() - frameStartMs));

    return metrics.estimatedBpm;
  }, []);

  /**
   * Lightweight 60fps Audio Studio metering dispatcher used whenever the Visualizer canvas
   * is hidden/occluded (e.g. inside Audio Studio), keeping Input Spectrum & Live Meter active
   * with zero OffscreenCanvas / GPU stage overhead.
   */
  const dispatchAudioMetersOnly = useCallback((nowMs: number) => {
    if (isExportingRef.current || isDocHiddenRef.current) return;
    if (frequencyListenersRef.current.size === 0 && metricsListenersRef.current.size === 0) {
      return;
    }

    const freqBuffer = freqBufferRef.current;
    const timeBuffer = timeBufferRef.current;
    const analyser = analyserRef.current;
    const playhead = audioRef.current ? audioRef.current.currentTime : 0;

    if (isPlayingRef.current) {
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => undefined);
      }
      let hasSignal = false;
      if (analyser) {
        analyser.getByteFrequencyData(freqBuffer);
        analyser.getByteTimeDomainData(timeBuffer);
        for (let i = 0; i < freqBuffer.length; i += 4) {
          if (freqBuffer[i] > 1) {
            hasSignal = true;
            break;
          }
        }
      }
      if (!hasSignal && decodedAudioRef.current && decodedAudioRef.current.channelData.length > 0) {
        pcmSpectrumPrevMagsRef.current = computeSpectrumFrameFromPcm(
          decodedAudioRef.current.channelData,
          decodedAudioRef.current.sampleRate,
          playhead,
          pcmSpectrumPrevMagsRef.current,
          freqBuffer,
          timeBuffer,
          0.78
        );
      } else if (!analyser) {
        freqBuffer.fill(0);
        timeBuffer.fill(128);
      }
    } else {
      freqBuffer.fill(0);
      timeBuffer.fill(128);
      pcmSpectrumPrevMagsRef.current = null;
    }

    const activeConfig = configRef.current;
    const metrics = stepBeatDetector(
      beatStateRef.current,
      freqBuffer,
      nowMs,
      activeConfig.beatSensitivity,
      activeConfig.motionSmoothing,
      activeConfig.bpmOverride,
      activeConfig.beatPhaseOffsetMs,
      playhead * 1000
    );
    lastMetricsRef.current = metrics;

    const sampleRate =
      audioCtxRef.current?.sampleRate ?? decodedAudioRef.current?.sampleRate ?? 48000;

    if (metricsListenersRef.current.size > 0) {
      metricsListenersRef.current.forEach((listener) => listener(metrics));
    }
    if (frequencyListenersRef.current.size > 0) {
      frequencyListenersRef.current.forEach((listener) =>
        listener(freqBuffer, sampleRate, isPlayingRef.current)
      );
    }
  }, []);

  // Suspend redundant background stage redraws whenever Home, a modal, or a non-visualizer studio covers the canvas
  useEffect(() => {
    const occluded =
      showHomeLauncher ||
      activeSection !== 'video' ||
      videoSubMode !== 'visualizer' ||
      isVideoEditorOpen ||
      isAlbumBatchOpen ||
      isProToolsOpen ||
      isAiStudioOpen ||
      isExportOpen;
    const wasOccluded = isModalOccludedRef.current;
    isModalOccludedRef.current = occluded;
    if (wasOccluded && !occluded) {
      drawSingleFrame(performance.now());
    }
  }, [
    showHomeLauncher,
    activeSection,
    videoSubMode,
    isVideoEditorOpen,
    isAlbumBatchOpen,
    isProToolsOpen,
    isAiStudioOpen,
    isExportOpen,
    drawSingleFrame,
  ]);

  // Suspend stage OffscreenCanvas worker & release GPU VRAM during active exports;
  // resume and repaint cleanly as soon as export finishes.
  const handleExportingChange = useCallback(
    (exporting: boolean) => {
      isExportingRef.current = exporting;
      setIsExporting(exporting);
      stageControllerRef.current?.setSuspendedForExport(exporting);
      if (!exporting) {
        drawSingleFrame(performance.now());
      }
    },
    [drawSingleFrame]
  );

  // Trigger smooth studio transition whenever the user switches visualizer templates
  useEffect(() => {
    const prevTemplate = prevTemplateRef.current;
    if (prevTemplate === config.template) return;
    prevTemplateRef.current = config.template;

    const tx = normalizeTemplateTransition(configRef.current.templateTransition);
    if (tx.type === 'none') {
      manualTransitionRef.current = null;
      return;
    }

    manualTransitionRef.current = {
      fromTemplate: prevTemplate,
      toTemplate: config.template,
      type: tx.type,
      durationSec: tx.durationSec,
      startedAtMs: performance.now(),
      direction: getSlideDirectionForTemplates(prevTemplate, config.template),
    };
    setTransitionLoopToken((n) => n + 1);
  }, [config.template]);

  const handlePreviewTemplateTransition = useCallback(() => {
    const active = configRef.current;
    const tx = normalizeTemplateTransition(active.templateTransition);
    if (tx.type === 'none') return;
    const neighbor = getNeighborTemplateId(active.template);
    manualTransitionRef.current = {
      fromTemplate: neighbor,
      toTemplate: active.template,
      type: tx.type,
      durationSec: tx.durationSec,
      startedAtMs: performance.now(),
      direction: 1,
    };
    setTransitionLoopToken((n) => n + 1);
    drawSingleFrame(performance.now());
  }, [drawSingleFrame]);

  // Animate manual template transitions cleanly at 60fps even while audio playback is paused
  useEffect(() => {
    if (transitionLoopToken === 0 || !manualTransitionRef.current || isPlaying || isExporting) return;
    let rafId = 0;

    const stepTransition = (nowMs: number) => {
      if (isExportingRef.current || isPlayingRef.current) return;
      drawSingleFrame(nowMs);
      if (manualTransitionRef.current) {
        rafId = requestAnimationFrame(stepTransition);
      }
    };

    rafId = requestAnimationFrame(stepTransition);
    return () => cancelAnimationFrame(rafId);
  }, [transitionLoopToken, isPlaying, isExporting, drawSingleFrame]);

  // Draw immediately whenever configuration, cues, seek time, play state, or background image changes
  useEffect(() => {
    if (isExporting) return;
    drawSingleFrame(performance.now());
  }, [config, cues, currentTime, isPlaying, duration, bgImageEl, isExporting, drawSingleFrame]);

  // Re-analyze ONLY the trimmed PCM segment when trim start/end changes
  useEffect(() => {
    if (!decodedAudio) return;
    const slicedPcm = slicePcmForTrimRange(
      decodedAudio.channelData,
      decodedAudio.sampleRate,
      resolvedTrim
    );
    const nextSuggested = estimateBpmFromPcm(slicedPcm, decodedAudio.sampleRate);
    setSuggestedBpm(nextSuggested);
    setDetectedKey(estimateKeyFromPcm(slicedPcm, decodedAudio.sampleRate));
    if (configRef.current.bpmOverride === null) {
      setEstimatedBpm(nextSuggested);
      beatStateRef.current.estimatedBpm = nextSuggested;
    }

    const audioEl = audioRef.current;
    if (audioEl && isPlayingRef.current) {
      const clamped = clampAudioTimeToTrim(audioEl.currentTime, resolvedTrim);
      if (Math.abs(clamped - audioEl.currentTime) > 0.05) {
        audioEl.currentTime = clamped;
        setCurrentTime(clamped);
      }
    }
  }, [decodedAudio, resolvedTrim.startSec, resolvedTrim.endSec]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Run 60fps Canvas Render Loop only while audio is actively playing and no export is running
  useEffect(() => {
    if (!isPlaying || isExporting) return;
    let rafId = 0;
    let lastBpmUpdateMs = 0;

    const renderLoop = (nowMs: number) => {
      if (isExportingRef.current) return;
      const audioEl = audioRef.current;
      const activeTrim = resolvedTrimRef.current;
      const activeAb = abLoopRef.current;
      if (
        audioEl &&
        isABLoopActive(activeAb) &&
        activeAb.startSec !== null &&
        activeAb.endSec !== null &&
        audioEl.currentTime >= activeAb.endSec
      ) {
        audioEl.currentTime = activeAb.startSec;
        setCurrentTime(activeAb.startSec);
      } else if (audioEl && activeTrim.endSec > 0 && audioEl.currentTime >= activeTrim.endSec) {
        if (isLoopingRef.current) {
          audioEl.currentTime = activeTrim.startSec;
          setCurrentTime(activeTrim.startSec);
        } else {
          audioEl.pause();
          audioEl.currentTime = activeTrim.endSec;
          setCurrentTime(activeTrim.endSec);
          setIsPlaying(false);
          return;
        }
      }

      // Apply live Pro Audio Editor fade-in / fade-out envelope during playback
      if (audioEl && audioCtxRef.current && masterFadeGainRef.current) {
        const master = normalizeAudioMaster(configRef.current.audioMaster);
        const fadeGain = master.bypass
          ? 1
          : computeFadeGainAtTime(
              audioEl.currentTime,
              activeTrim.startSec,
              activeTrim.endSec,
              master.fadeInSec,
              master.fadeOutSec
            );
        masterFadeGainRef.current.gain.setTargetAtTime(
          fadeGain,
          audioCtxRef.current.currentTime,
          0.015
        );
      }

      const gpuProfile: GpuPerformanceProfile =
        configRef.current.gpuPerformanceProfile ?? 'balanced';
      const minFrameIntervalMs = resolvePreviewFrameIntervalMs({
        profile: gpuProfile,
        isPlaying: isPlayingRef.current,
        isDocumentHidden: isDocHiddenRef.current,
        isExporting: isExportingRef.current,
        isOccludedByModal: isModalOccludedRef.current,
        hasActiveTransition: Boolean(manualTransitionRef.current),
      });

      if (
        Number.isFinite(minFrameIntervalMs) &&
        nowMs - lastLiveDrawMsRef.current >= minFrameIntervalMs - 2
      ) {
        lastLiveDrawMsRef.current = nowMs;
        lastAudioMeterDispatchMsRef.current = nowMs;
        const bpm = drawSingleFrame(nowMs);
        if (bpm !== undefined && nowMs - lastBpmUpdateMs > 600) {
          lastBpmUpdateMs = nowMs;
          setEstimatedBpm((prev) => (prev === bpm ? prev : bpm));
        }
      } else if (
        nowMs - lastAudioMeterDispatchMsRef.current >= 16 &&
        (frequencyListenersRef.current.size > 0 || metricsListenersRef.current.size > 0)
      ) {
        lastAudioMeterDispatchMsRef.current = nowMs;
        dispatchAudioMetersOnly(nowMs);
      }
      if (isPlayingRef.current && !isExportingRef.current) {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isExporting, drawSingleFrame, dispatchAudioMetersOnly]);

  const pushHistoryCheckpoint = useCallback((force = false) => {
    const now = performance.now();
    if (!force && now - lastHistoryPushMsRef.current < 350) return;
    lastHistoryPushMsRef.current = now;
    setHistory((prev) =>
      pushStudioHistory(prev, {
        config: configRef.current,
        cues: cuesRef.current,
      })
    );
  }, []);

  const updateConfigWithHistory = useCallback(
    (patchOrUpdater: Partial<VisualizerConfig> | ((prev: VisualizerConfig) => VisualizerConfig), forceCheckpoint = false) => {
      pushHistoryCheckpoint(forceCheckpoint);
      setConfig((prev) =>
        typeof patchOrUpdater === 'function' ? patchOrUpdater(prev) : { ...prev, ...patchOrUpdater }
      );
    },
    [pushHistoryCheckpoint]
  );

  const updateCuesWithHistory = useCallback(
    (nextCues: LyricCue[]) => {
      pushHistoryCheckpoint(true);
      setCues(nextCues);
    },
    [pushHistoryCheckpoint]
  );

  const handleUndo = useCallback(() => {
    const res = undoStudioHistory(historyRef.current, {
      config: configRef.current,
      cues: cuesRef.current,
    });
    if (!res) return;
    setHistory(res.history);
    setConfig(res.snapshot.config);
    setCues(res.snapshot.cues);
    showTemporaryProjectFeedback('ok', 'Undone');
  }, [showTemporaryProjectFeedback]);

  const handleRedo = useCallback(() => {
    const res = redoStudioHistory(historyRef.current, {
      config: configRef.current,
      cues: cuesRef.current,
    });
    if (!res) return;
    setHistory(res.history);
    setConfig(res.snapshot.config);
    setCues(res.snapshot.cues);
    showTemporaryProjectFeedback('ok', 'Redone');
  }, [showTemporaryProjectFeedback]);

  const handleSwitchABSlot = useCallback(
    (slot: ABSlotId) => {
      pushHistoryCheckpoint(true);
      setAbSlots((prev) => {
        const result = switchABSlot(prev, slot, configRef.current);
        setConfig(result.nextConfig);
        return result.slots;
      });
      showTemporaryProjectFeedback('ok', `Slot ${slot} active`);
    },
    [pushHistoryCheckpoint, showTemporaryProjectFeedback]
  );

  const handleRemixLook = useCallback(() => {
    const patch = generateRemixLookPatch(configRef.current);
    updateConfigWithHistory(patch, true);
    showTemporaryProjectFeedback('ok', 'Look remixed');
  }, [updateConfigWithHistory, showTemporaryProjectFeedback]);

  const handleCaptureSnapshot = useCallback(() => {
    try {
      const activeConfig = configRef.current;
      const exportDims = getResolutionDimensions(
        activeConfig.aspectRatio,
        activeConfig.exportResolution
      );
      const scaleDown = Math.min(1, 1920 / Math.max(exportDims.width, exportDims.height));
      const snapWidth = Math.max(640, Math.round((exportDims.width * scaleDown) / 2) * 2);
      const snapHeight = Math.max(360, Math.round((exportDims.height * scaleDown) / 2) * 2);

      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = snapWidth;
      snapCanvas.height = snapHeight;
      const snapCtx = snapCanvas.getContext('2d');
      if (!snapCtx) {
        showTemporaryProjectFeedback('error', 'Snapshot failed');
        return;
      }

      const snapPeaks = new Float32Array(256);
      const playhead = audioRef.current ? audioRef.current.currentTime : 0;
      const palette = resolveActivePalette(activeConfig);

      renderVisualizerFrame({
        ctx: snapCtx,
        width: snapWidth,
        height: snapHeight,
        currentTime: playhead,
        duration: durationRef.current,
        isPlaying: isPlayingRef.current,
        frequencyData: freqBufferRef.current,
        timeDomainData: timeBufferRef.current,
        metrics: lastMetricsRef.current,
        config: activeConfig,
        palette,
        peakCaps: snapPeaks,
        sampleRate: audioCtxRef.current?.sampleRate ?? 48000,
        backgroundImage: bgImageElRef.current,
        cues: cuesRef.current,
      });
      renderLyricsOverlay(
        snapCtx,
        snapWidth,
        snapHeight,
        playhead,
        cuesRef.current,
        lastMetricsRef.current,
        activeConfig,
        palette
      );
      releaseVisualizerEffectBuffers(snapPeaks);

      const dataUrl = snapCanvas.toDataURL('image/png');
      const safeSlug = (activeConfig.trackTitle || 'trgvc-stage')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'trgvc-stage';
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${safeSlug}-frame.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      showTemporaryProjectFeedback('ok', 'Saved PNG');
    } catch {
      showTemporaryProjectFeedback('error', 'Snapshot failed');
    }
  }, [showTemporaryProjectFeedback]);

  // Global keyboard shortcuts: Space, Arrows, Ctrl+K, Ctrl+Z/Y, F, P, R, and '?'
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (isExportOpen || isProjectManagerOpen) return;

      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (e.key === '1') {
          e.preventDefault();
          setShowHomeLauncher(false);
          setActiveSection('audio');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          setShowHomeLauncher(false);
          setActiveSection('video');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          setShowHomeLauncher(false);
          setActiveSection('picture');
          return;
        }
        if (e.key === '4') {
          e.preventDefault();
          setShowHomeLauncher(false);
          setActiveSection('ai');
          return;
        }
        if (e.key === '5') {
          e.preventDefault();
          setShowHomeLauncher(false);
          setActiveSection('export');
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setIsCommandPaletteOpen(false);
        setIsShortcutsOpen(false);
        setIsProToolsOpen(false);
        setIsOmniHubOpen((open) => !open);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsShortcutsOpen(false);
        setIsWindowsInstallerOpen(false);
        setIsProToolsOpen(false);
        setIsAiStudioOpen(false);
        setIsOmniHubOpen(false);
        setIsCommandPaletteOpen((open) => !open);
        return;
      }

      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'p') {
        const activeTag = (document.activeElement?.tagName ?? '').toLowerCase();
        if (activeTag !== 'input' && activeTag !== 'textarea' && activeTag !== 'select') {
          e.preventDefault();
          setIsCommandPaletteOpen(false);
          setIsShortcutsOpen(false);
          setIsAiStudioOpen(false);
          setIsProToolsOpen((open) => !open);
          return;
        }
      }

      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'a') {
        const activeTag = (document.activeElement?.tagName ?? '').toLowerCase();
        if (activeTag !== 'input' && activeTag !== 'textarea' && activeTag !== 'select') {
          e.preventDefault();
          setIsCommandPaletteOpen(false);
          setIsShortcutsOpen(false);
          setIsProToolsOpen(false);
          setIsAiStudioOpen((open) => !open);
          return;
        }
      }

      if (e.key === 'Escape' && isAiStudioOpen) {
        e.preventDefault();
        setIsAiStudioOpen(false);
        return;
      }
      if (isAiStudioOpen) return;

      if (e.key === 'Escape' && isVideoEditorOpen) {
        e.preventDefault();
        setIsVideoEditorOpen(false);
        return;
      }
      if (isVideoEditorOpen) return;

      if (e.key === 'Escape' && isAlbumBatchOpen) {
        e.preventDefault();
        setIsAlbumBatchOpen(false);
        return;
      }
      if (isAlbumBatchOpen) return;

      if (e.key === 'Escape' && isProToolsOpen) {
        e.preventDefault();
        setIsProToolsOpen(false);
        return;
      }
      if (isProToolsOpen) return;

      if (e.key === 'Escape' && isCommandPaletteOpen) {
        e.preventDefault();
        setIsCommandPaletteOpen(false);
        return;
      }
      if (isCommandPaletteOpen) return;

      if (e.key === 'Escape' && isApiKeySettingsOpen) {
        e.preventDefault();
        setIsApiKeySettingsOpen(false);
        return;
      }
      if (isApiKeySettingsOpen) return;

      if (e.key === 'Escape' && isWindowsInstallerOpen) {
        e.preventDefault();
        setIsWindowsInstallerOpen(false);
        return;
      }
      if (isWindowsInstallerOpen) return;

      if (e.key === 'Escape' && isShortcutsOpen) {
        e.preventDefault();
        setIsShortcutsOpen(false);
        return;
      }

      const rawTarget = e.target instanceof HTMLElement ? e.target : null;
      const targetInfo = rawTarget
        ? {
            tagName: rawTarget.tagName,
            inputType: rawTarget instanceof HTMLInputElement ? rawTarget.type : undefined,
            isContentEditable: rawTarget.isContentEditable,
            role: rawTarget.getAttribute('role'),
            insideDialog: Boolean(rawTarget.closest('[role="dialog"], dialog')),
          }
        : null;

      if (
        e.key === '?' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        isShortcutsOpen &&
        !isEditableShortcutTarget(targetInfo)
      ) {
        e.preventDefault();
        setIsShortcutsOpen(false);
        return;
      }

      const action = resolvePlaybackShortcut({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        target: targetInfo,
      });

      if (!action) return;

      if (action.type === 'open-command-palette') {
        e.preventDefault();
        setIsCommandPaletteOpen((open) => !open);
      } else if (action.type === 'undo') {
        e.preventDefault();
        handleUndo();
      } else if (action.type === 'redo') {
        e.preventDefault();
        handleRedo();
      } else if (action.type === 'toggle-cinema-mode') {
        e.preventDefault();
        handleToggleCinemaMode();
      } else if (action.type === 'capture-snapshot') {
        e.preventDefault();
        handleCaptureSnapshot();
      } else if (action.type === 'remix-look') {
        e.preventDefault();
        handleRemixLook();
      } else if (action.type === 'toggle-shortcuts') {
        e.preventDefault();
        setIsShortcutsOpen((open) => !open);
      } else if (action.type === 'toggle-play') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (action.type === 'toggle-loop') {
        e.preventDefault();
        setIsLooping((prev) => !prev);
      } else if (action.type === 'toggle-mute') {
        e.preventDefault();
        const audioEl = audioRef.current;
        if (audioEl) {
          audioEl.muted = !audioEl.muted;
          setIsMuted(audioEl.muted);
        }
      } else if (action.type === 'toggle-beat-guide') {
        e.preventDefault();
        setShowBeatGuide((prev) => !prev);
      } else if (action.type === 'scale-visualizer') {
        e.preventDefault();
        updateConfigWithHistory((prev) => {
          const normalized = normalizeVisualizerChanges(prev.visualizerChanges);
          return {
            ...prev,
            visualizerChanges: {
              ...normalized,
              scale: stepVisualizerScale(normalized.scale, action.deltaScale),
            },
          };
        });
      } else if (action.type === 'reset-visualizer-scale') {
        e.preventDefault();
        updateConfigWithHistory((prev) => {
          const normalized = normalizeVisualizerChanges(prev.visualizerChanges);
          return {
            ...prev,
            visualizerChanges: {
              ...normalized,
              scale: 1,
            },
          };
        }, true);
      } else if (action.type === 'set-trim-in') {
        e.preventDefault();
        const current = audioRef.current ? audioRef.current.currentTime : 0;
        updateConfigWithHistory((prev) => ({
          ...prev,
          audioTrim: updateAudioTrimStart(prev.audioTrim, current, durationRef.current),
        }), true);
      } else if (action.type === 'set-trim-out') {
        e.preventDefault();
        const current = audioRef.current ? audioRef.current.currentTime : durationRef.current;
        updateConfigWithHistory((prev) => ({
          ...prev,
          audioTrim: updateAudioTrimEnd(prev.audioTrim, current, durationRef.current),
        }), true);
      } else if (action.type === 'split-cue-at-playhead') {
        e.preventDefault();
        const current = audioRef.current ? audioRef.current.currentTime : 0;
        const profile = rhythmProfileRef.current;
        const activeBpm = configRef.current.bpmOverride ?? profile?.detectedBpm ?? estimatedBpm;
        pushHistoryCheckpoint(true);
        setCues((prev) =>
          splitLyricCueWithBeatGrid({
            cues: prev,
            rawTimeSec: current,
            grid: {
              bpm: activeBpm,
              beatOriginSec: profile?.beatOriginSec ?? 0,
              beatPhaseOffsetMs: configRef.current.beatPhaseOffsetMs,
              division: lyricGridDivision,
              duration: durationRef.current,
            },
            snapEnabled: lyricSnapToGrid,
          }).cues
        );
      } else if (action.type === 'add-timeline-marker') {
        e.preventDefault();
        const current = audioRef.current ? audioRef.current.currentTime : 0;
        setTimelineMarkers((prev) => addTimelineMarker(prev, current, durationRef.current));
      } else if (action.type === 'step-frame') {
        e.preventDefault();
        const current = audioRef.current ? audioRef.current.currentTime : 0;
        handleSeek(
          stepFrameTime(current, action.direction, configRef.current.exportFps, durationRef.current)
        );
      } else if (action.type === 'seek') {
        e.preventDefault();
        const current = audioRef.current ? audioRef.current.currentTime : 0;
        const nextTime = clampSeekTime(current, action.deltaSeconds, durationRef.current);
        handleSeek(nextTime);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    isExportOpen,
    isProjectManagerOpen,
    isWindowsInstallerOpen,
    isApiKeySettingsOpen,
    isShortcutsOpen,
    isCommandPaletteOpen,
    isProToolsOpen,
    isAiStudioOpen,
    isVideoEditorOpen,
    isAlbumBatchOpen,
    handleTogglePlay,
    handleSeek,
    handleUndo,
    handleRedo,
    handleToggleCinemaMode,
    handleCaptureSnapshot,
    handleRemixLook,
    updateConfigWithHistory,
    pushHistoryCheckpoint,
    lyricSnapToGrid,
    lyricGridDivision,
    estimatedBpm,
  ]);

  const handleUploadFile = async (file: File) => {
    const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
    await loadBlobIntoStudio(file, file.name, {
      title: cleanTitle || 'Uploaded Song',
      artist: 'Custom Audio',
      demo: false,
    });
  };

  const handleLoadDemo = () => {
    const demoBlob = createDemoWavBlob(DEMO_TRACK_META.duration);
    void loadBlobIntoStudio(demoBlob, 'trgvc-nocturne-demo.wav', {
      title: DEMO_TRACK_META.title,
      artist: DEMO_TRACK_META.artist,
      demo: true,
    });
  };

  const handleUploadBackgroundImage = useCallback((file: File) => {
    const check = validateBackgroundImageFile(file);
    if (!check.valid) {
      setBgImageError(check.reason);
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (!img.width && img.naturalWidth > 0) img.width = img.naturalWidth;
      if (!img.height && img.naturalHeight > 0) img.height = img.naturalHeight;
      setBgImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setBgImageBlob(file);
      setBgImageName(file.name);
      setBgImageDimensions({ width: img.naturalWidth, height: img.naturalHeight });
      setBgImageError(null);
      setBgImageEl(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      setBgImageError('Could not decode this image file. Try another PNG, JPG, or WebP.');
    };
    img.src = nextUrl;
  }, []);

  const handleRemoveBackgroundImage = useCallback(() => {
    setBgImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setBgImageBlob(null);
    setBgImageName(null);
    setBgImageDimensions(null);
    setBgImageError(null);
    setBgImageEl(null);
    setAlbumArtBackdropPalette(null);
    setBackdropPaletteSource('preset');
    setConfig((prev) => ({ ...prev, customPalette: null }));
  }, []);

  // Extract album art palette via node-vibrant whenever a new album art image is imported
  // (drives smooth studio backdrop transition immediately, and syncs visualizer palette when enabled)
  useEffect(() => {
    if (!bgImageEl) {
      setAlbumArtBackdropPalette(null);
      setBackdropPaletteSource('preset');
      setIsSyncingAlbumArt(false);
      return;
    }

    let cancelled = false;
    if (config.syncWithAlbumArt) {
      setIsSyncingAlbumArt(true);
    }

    void extractPaletteFromImage(bgImageEl).then((extracted) => {
      if (cancelled) return;
      setAlbumArtBackdropPalette(extracted);
      setBackdropPaletteSource('album-art');
      setConfig((prev) => {
        if (!prev.syncWithAlbumArt) return prev;
        return { ...prev, customPalette: extracted };
      });
      setIsSyncingAlbumArt(false);
    });

    return () => {
      cancelled = true;
    };
  }, [bgImageEl, config.syncWithAlbumArt]);

  const handleAutoGenerateLyrics = async () => {
    if (!audioBlob || isTranscribing) return;
    setIsTranscribing(true);
    setTranscriptionError(null);

    try {
      const activeTrim = resolvedTrimRef.current;
      const MAX_DIRECT_SERVER_AUDIO_BYTES = 80 * 1024 * 1024;
      const sendOriginalDirectly =
        !activeTrim.isTrimmed && audioBlob.size <= MAX_DIRECT_SERVER_AUDIO_BYTES;

      let uploadBlob: Blob;
      let uploadFileName: string;
      let uploadDurationSec: number;
      let wasTrimmed = false;

      if (sendOriginalDirectly) {
        // Send original high-fidelity audio so server-side FFmpeg handles clean 24kHz
        // polyphase resampling and overlapping full-song chunking without vocal degradation.
        uploadBlob = audioBlob;
        uploadFileName = fileName || 'track.mp3';
        uploadDurationSec = duration > 0 ? duration : decodedAudio?.duration ?? 0;
      } else {
        let activeDecoded = decodedAudio;
        if (!activeDecoded && activeTrim.isTrimmed) {
          activeDecoded = await decodeAudioForStudio(audioBlob);
          if (activeDecoded) setDecodedAudio(activeDecoded);
        }

        const prepared = prepareAudioForTranscription(
          audioBlob,
          fileName,
          activeDecoded,
          activeTrim
        );
        uploadBlob = prepared.blob;
        uploadFileName = prepared.fileName;
        uploadDurationSec =
          prepared.durationSec > 0 ? prepared.durationSec : activeTrim.trimmedDuration || duration;
        wasTrimmed = prepared.trimmed;
      }

      const formData = new FormData();
      formData.append('audio', uploadBlob, uploadFileName);
      if (uploadDurationSec > 0 && Number.isFinite(uploadDurationSec)) {
        formData.append('duration', String(uploadDurationSec));
      }
      const activeTitle = configRef.current.trackTitle?.trim();
      const activeArtist = configRef.current.artistName?.trim();
      if (activeTitle) formData.append('trackTitle', activeTitle);
      if (activeArtist) formData.append('artistName', activeArtist);

      const response = await fetch('/api/lyrics/transcribe', {
        method: 'POST',
        body: formData,
      });

      const rawBody = await response.text();
      let payload: {
        lyrics?: LyricCue[];
        detectedLanguage?: string;
        isInstrumental?: boolean;
        chunksProcessed?: number;
        totalChunks?: number;
        error?: string;
      } = {};
      if (rawBody.trim()) {
        try {
          payload = JSON.parse(rawBody) as typeof payload;
        } catch {
          payload = { error: rawBody.trim().slice(0, 260) };
        }
      }

      if (!response.ok) {
        throw new Error(
          formatClientTranscriptionError(payload.error || `Transcription failed (${response.status})`)
        );
      }

      pushHistoryCheckpoint(true);

      if (payload.isInstrumental && (!payload.lyrics || payload.lyrics.length === 0)) {
        setCues([]);
        setTranscriptionMeta(
          wasTrimmed ? 'Instrumental · Trimmed' : 'Instrumental Track'
        );
      } else {
        const alignedCues = alignTranscribedLyricsToTrim(
          payload.lyrics ?? [],
          wasTrimmed ? activeTrim : null
        );
        setCues(alignedCues);
        const langLabel = payload.detectedLanguage
          ? `Auto · ${payload.detectedLanguage}`
          : 'Auto-Transcribed';
        const scopeLabel = wasTrimmed
          ? `Trim ${formatTimecode(activeTrim.startSec)}–${formatTimecode(activeTrim.endSec)}`
          : payload.totalChunks && payload.totalChunks > 1
            ? 'Full Song'
            : null;
        setTranscriptionMeta(scopeLabel ? `${langLabel} · ${scopeLabel}` : langLabel);
      }
    } catch (err) {
      setTranscriptionError(
        formatClientTranscriptionError(
          err instanceof Error ? err.message : 'Failed to transcribe lyrics from audio.'
        )
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const rhythmProfile = useMemo<AudioRhythmProfile | null>(() => {
    if (!decodedAudio) return null;
    const pcm = resolvedTrim.isTrimmed
      ? slicePcmForTrimRange(decodedAudio.channelData, decodedAudio.sampleRate, resolvedTrim)
      : decodedAudio.channelData;
    return extractRhythmProfileFromPcm(pcm, decodedAudio.sampleRate, {
      bpmHint: config.bpmOverride ?? estimatedBpm,
      startOffsetSec: resolvedTrim.isTrimmed ? resolvedTrim.startSec : 0,
      maxDurationSec: resolvedTrim.isTrimmed ? Math.min(60, resolvedTrim.trimmedDuration) : 60,
    });
  }, [
    decodedAudio,
    config.bpmOverride,
    estimatedBpm,
    resolvedTrim.isTrimmed,
    resolvedTrim.startSec,
    resolvedTrim.endSec,
    resolvedTrim.trimmedDuration,
  ]);
  rhythmProfileRef.current = rhythmProfile;

  const lyricAutoSyncAnalysis = useMemo<LyricAutoSyncAnalysis | null>(() => {
    if (!rhythmProfile) return null;
    return analyzeLyricRhythmSync({
      cues,
      rhythmProfile,
      maxDuration: duration,
      trimWindow: resolvedTrim,
    });
  }, [rhythmProfile, cues, duration, resolvedTrim]);

  const autoSyncSignature = useMemo(() => {
    if (!lyricAutoSyncAnalysis || !lyricAutoSyncAnalysis.divergesSignificantly) return null;
    return `${cues.map((c) => `${c.id}:${c.startTime}`).join('|')}@${lyricAutoSyncAnalysis.suggestedShiftSec}:${lyricAutoSyncAnalysis.suggestedTempoScale}`;
  }, [cues, lyricAutoSyncAnalysis]);

  const handleApplyBestFitAutoSync = useCallback(() => {
    if (!lyricAutoSyncAnalysis) return;
    if (!lyricAutoSyncAnalysis.divergesSignificantly) {
      setAutoSyncBanner({
        prevCues: null,
        message: lyricAutoSyncAnalysis.summary,
      });
      return;
    }
    const prevCues = cuesRef.current;
    const nextCues = applyBestFitLyricSync(prevCues, lyricAutoSyncAnalysis, durationRef.current);
    const shiftStr =
      lyricAutoSyncAnalysis.suggestedShiftSec >= 0
        ? `+${lyricAutoSyncAnalysis.suggestedShiftSec.toFixed(2)}s`
        : `${lyricAutoSyncAnalysis.suggestedShiftSec.toFixed(2)}s`;
    const tempoStr =
      lyricAutoSyncAnalysis.adjustmentMode === 'shift-and-tempo'
        ? ` & ${(lyricAutoSyncAnalysis.suggestedTempoScale * 100).toFixed(0)}% tempo`
        : '';
    setCues(nextCues);
    setDismissedAutoSyncSig(null);
    setAutoSyncBanner({
      prevCues,
      message: `Auto-synced ${shiftStr}${tempoStr} (±${lyricAutoSyncAnalysis.currentAvgDivergenceMs}ms → ±${lyricAutoSyncAnalysis.projectedAvgDivergenceMs}ms)`,
    });
  }, [lyricAutoSyncAnalysis]);

  const handleUndoAutoSync = useCallback(() => {
    if (!autoSyncBanner?.prevCues) return;
    setCues(autoSyncBanner.prevCues);
    setAutoSyncBanner(null);
  }, [autoSyncBanner]);

  const effectiveBeatGridBpm =
    config.bpmOverride ?? rhythmProfile?.detectedBpm ?? estimatedBpm;
  const effectiveBeatGridOriginSec = rhythmProfile?.beatOriginSec ?? 0;

  const handleSnapAllCuesToGrid = useCallback(() => {
    const prevCues = cuesRef.current;
    if (prevCues.length === 0) return;
    const result = snapAllLyricCuesToBeatGrid(prevCues, {
      bpm: effectiveBeatGridBpm,
      beatOriginSec: effectiveBeatGridOriginSec,
      beatPhaseOffsetMs: config.beatPhaseOffsetMs,
      division: lyricGridDivision,
      duration: durationRef.current,
    });
    const divLabel = getDivisionMeta(lyricGridDivision).label.toLowerCase();
    if (result.adjustedCount === 0) {
      setAutoSyncBanner({
        prevCues: null,
        message: `All ${prevCues.length} cues already aligned to ${effectiveBeatGridBpm} BPM ${divLabel} grid`,
      });
      return;
    }
    setCues(result.cues);
    setDismissedAutoSyncSig(null);
    setAutoSyncBanner({
      prevCues,
      message: `Snapped ${result.adjustedCount} ${result.adjustedCount === 1 ? 'cue' : 'cues'} to ${effectiveBeatGridBpm} BPM ${divLabel} grid (avg ±${result.avgDeltaMs}ms)`,
    });
  }, [
    effectiveBeatGridBpm,
    effectiveBeatGridOriginSec,
    config.beatPhaseOffsetMs,
    lyricGridDivision,
  ]);

  // Automatically shift lyric timestamps when Auto-Shift mode is enabled and rhythm diverges significantly
  useEffect(() => {
    if (!autoShiftOnDiverge) return;
    if (!lyricAutoSyncAnalysis || !lyricAutoSyncAnalysis.divergesSignificantly) return;
    if (autoSyncSignature && autoSyncSignature === dismissedAutoSyncSig) return;
    handleApplyBestFitAutoSync();
  }, [
    autoShiftOnDiverge,
    lyricAutoSyncAnalysis,
    autoSyncSignature,
    dismissedAutoSyncSig,
    handleApplyBestFitAutoSync,
  ]);

  // Waveform Beat-Peak Detection & Lyric Rhythm Correction Engine
  const waveformBeatDetection = useMemo(() => {
    const pcm = decodedAudio
      ? resolvedTrim.isTrimmed
        ? slicePcmForTrimRange(decodedAudio.channelData, decodedAudio.sampleRate, resolvedTrim)
        : decodedAudio.channelData
      : null;
    return detectBeatPeaksFromWaveform({
      channelData: pcm,
      sampleRate: decodedAudio?.sampleRate,
      waveformPeaks: timelinePeaks,
      duration: resolvedTrim.isTrimmed ? resolvedTrim.trimmedDuration : duration,
      bpmHint: config.bpmOverride ?? rhythmProfile?.detectedBpm ?? estimatedBpm,
      startOffsetSec: resolvedTrim.isTrimmed ? resolvedTrim.startSec : 0,
      envelopeBars: 96,
    });
  }, [
    decodedAudio,
    timelinePeaks,
    duration,
    config.bpmOverride,
    rhythmProfile?.detectedBpm,
    estimatedBpm,
    resolvedTrim.isTrimmed,
    resolvedTrim.startSec,
    resolvedTrim.endSec,
    resolvedTrim.trimmedDuration,
  ]);

  const rhythmCorrectionPlan = useMemo<LyricRhythmCorrectionPlan | null>(() => {
    if (!audioBlob) return null;
    return computeLyricRhythmCorrection({
      cues,
      beatPeaks: waveformBeatDetection.beatPeaks,
      waveformEnvelope: waveformBeatDetection.waveformEnvelope,
      detectedBpm: waveformBeatDetection.detectedBpm,
      options: {
        ...rhythmCorrectionOptions,
        maxDuration: duration,
      },
    });
  }, [audioBlob, cues, waveformBeatDetection, rhythmCorrectionOptions, duration]);

  const handleChangeRhythmCorrectionOptions = useCallback(
    (patch: Partial<RhythmCorrectionOptions>) => {
      setRhythmCorrectionOptions((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleApplyRhythmCorrection = useCallback(() => {
    if (!rhythmCorrectionPlan || rhythmCorrectionPlan.status === 'unavailable') return;
    if (rhythmCorrectionPlan.shiftedCueCount === 0) {
      setRhythmCorrectionUndo({
        prevCues: cuesRef.current,
        summary: `All ${rhythmCorrectionPlan.totalCueCount} cues already locked (±${rhythmCorrectionPlan.beforeAvgErrorMs}ms)`,
      });
      return;
    }
    const prevCues = cuesRef.current;
    const nextCues = applyLyricRhythmCorrection(rhythmCorrectionPlan);
    pushHistoryCheckpoint(true);
    setCues(nextCues);
    setDismissedAutoSyncSig(null);
    setRhythmCorrectionUndo({
      prevCues,
      summary: `Aligned ${rhythmCorrectionPlan.shiftedCueCount} ${
        rhythmCorrectionPlan.shiftedCueCount === 1 ? 'cue' : 'cues'
      } (±${rhythmCorrectionPlan.beforeAvgErrorMs}ms → ±${rhythmCorrectionPlan.afterAvgErrorMs}ms)`,
    });
  }, [rhythmCorrectionPlan, pushHistoryCheckpoint]);

  const handleUndoRhythmCorrection = useCallback(() => {
    if (!rhythmCorrectionUndo?.prevCues) return;
    pushHistoryCheckpoint(true);
    setCues(rhythmCorrectionUndo.prevCues);
    setRhythmCorrectionUndo(null);
  }, [rhythmCorrectionUndo, pushHistoryCheckpoint]);

  // Automatic beat-peak rhythm correction whenever Auto mode is enabled and cues drift off detected peaks
  useEffect(() => {
    if (!autoRhythmCorrect) return;
    if (!rhythmCorrectionPlan || rhythmCorrectionPlan.status !== 'needs-correction') return;
    if (rhythmCorrectionPlan.shiftedCueCount === 0) return;
    const sig = `${rhythmCorrectionPlan.mode}:${cues.map((c) => `${c.id}@${c.startTime}`).join('|')}`;
    if (lastAutoCorrectedSigRef.current === sig) return;
    lastAutoCorrectedSigRef.current = sig;
    handleApplyRhythmCorrection();
  }, [autoRhythmCorrect, rhythmCorrectionPlan, cues, handleApplyRhythmCorrection]);

  const handleResetLyrics = useCallback(() => {
    setTranscriptionError(null);
    setAutoSyncBanner(null);
    setDismissedAutoSyncSig(null);
    pushHistoryCheckpoint(true);
    if (isDemoTrack) {
      setCues(DEMO_LYRICS);
      setTranscriptionMeta('Demo Sync');
    } else {
      setCues([]);
      setTranscriptionMeta(null);
    }
  }, [isDemoTrack, pushHistoryCheckpoint]);

  const handleExportProjectJson = useCallback(() => {
    const jsonText = serializeProjectJson({
      config: configRef.current,
      cues: cuesRef.current,
      timelineMarkers,
      savedPresets: readSavedPresets(),
      showBeatGuide,
      isLooping,
      fileName,
      durationSec: durationRef.current,
      isDemoTrack,
    });

    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildProjectJsonFilename(configRef.current.trackTitle);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showTemporaryProjectFeedback('ok', 'Saved .json');
  }, [timelineMarkers, showBeatGuide, isLooping, fileName, isDemoTrack, showTemporaryProjectFeedback]);

  const handleImportProjectJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const restored = parseProjectImportJson(text, DEFAULT_STUDIO_CONFIG);
        setConfig(restored.config);
        if (restored.cues !== null) {
          setCues(restored.cues);
          setTranscriptionError(null);
          setTranscriptionMeta(`${restored.cues.length} lines · Imported JSON`);
        }
        setTimelineMarkers(restored.timelineMarkers);
        if (restored.uiPreferences.showBeatGuide !== undefined) {
          setShowBeatGuide(restored.uiPreferences.showBeatGuide);
        }
        if (restored.uiPreferences.isLooping !== undefined) {
          setIsLooping(restored.uiPreferences.isLooping);
        }
        for (const preset of restored.savedPresets) {
          savePreset(preset.name, preset.config);
        }
        if (restored.savedPresets.length > 0) {
          window.dispatchEvent(new Event('signal:presets-updated'));
        }
        showTemporaryProjectFeedback('ok', 'Loaded .json');
      } catch (err) {
        showTemporaryProjectFeedback(
          'error',
          err instanceof Error ? 'Invalid .json' : 'Import failed'
        );
      }
    },
    [showTemporaryProjectFeedback]
  );

  const handleSaveProjectSlot = useCallback(
    (name: string) => {
      const result = saveProjectSlot({
        name,
        config: configRef.current,
        cues: cuesRef.current,
        timelineMarkers,
        showBeatGuide,
        isLooping,
        trackFileName: fileName,
        durationSec: duration,
      });
      if (!result) return;
      setSavedProjects(result.projects);
      setActiveProjectName(result.saved.name);
      showTemporaryProjectFeedback('ok', `Saved "${result.saved.name}"`);
    },
    [timelineMarkers, showBeatGuide, isLooping, fileName, duration, showTemporaryProjectFeedback]
  );

  const handleLoadProjectSlot = useCallback(
    (project: SavedStudioProject) => {
      setConfig(project.config);
      setCues(project.cues);
      setTimelineMarkers(project.timelineMarkers);
      setShowBeatGuide(project.showBeatGuide);
      setIsLooping(project.isLooping);
      setActiveProjectName(project.name);
      setTranscriptionError(null);
      setTranscriptionMeta(`${project.cues.length} lines · ${project.name}`);
      showTemporaryProjectFeedback('ok', `Loaded "${project.name}"`);
    },
    [showTemporaryProjectFeedback]
  );

  const handleDeleteProjectSlot = useCallback(
    (id: string) => {
      const removed = savedProjects.find((p) => p.id === id);
      const next = deleteProjectSlot(id);
      setSavedProjects(next);
      if (removed && activeProjectName?.toLowerCase() === removed.name.toLowerCase()) {
        setActiveProjectName(null);
      }
    },
    [savedProjects, activeProjectName]
  );

  const handleSaveCloudProjectSlot = useCallback(
    async (name: string, existingId?: string): Promise<boolean> => {
      const saved = await saveCloudProject({
        name,
        config: configRef.current,
        cues: cuesRef.current,
        markers: timelineMarkers,
        existingId,
      });
      if (!saved) return false;
      setActiveProjectName(saved.name);
      showTemporaryProjectFeedback('ok', `Synced "${saved.name}" to Cloud`);
      return true;
    },
    [saveCloudProject, timelineMarkers, showTemporaryProjectFeedback]
  );

  const handleLoadCloudProjectSlot = useCallback(
    (project: CloudStudioProject) => {
      setConfig((prev) => ({
        ...prev,
        ...project.config,
        aspectRatio: project.aspectRatio ?? prev.aspectRatio,
        template: (project.template as VisualizerTemplateId) ?? prev.template,
        paletteId: project.paletteId ?? prev.paletteId,
      }));
      setCues(project.cues);
      setTimelineMarkers(project.markers);
      setActiveProjectName(project.name);
      setTranscriptionError(null);
      setTranscriptionMeta(`${project.cues.length} lines · Cloud · ${project.name}`);
      showTemporaryProjectFeedback('ok', `Loaded cloud project "${project.name}"`);
    },
    [showTemporaryProjectFeedback]
  );

  const openAiStudioOnTab = useCallback((tab: AIStudioTab) => {
    setIsCommandPaletteOpen(false);
    setIsShortcutsOpen(false);
    setIsProToolsOpen(false);
    setIsProjectManagerOpen(false);
    setIsExportOpen(false);
    setAiStudioTab(tab);
    setIsAiStudioOpen(true);
  }, []);

  const handleNewProjectReset = useCallback(() => {
    handleRemoveBackgroundImage();
    setActiveProjectName(null);
    setTimelineMarkers([]);
    setConfig((prev) => ({
      ...prev,
      ...getFullStudioResetPatch({ preserveAudioTrackMeta: !isDemoTrack }),
    }));
    showTemporaryProjectFeedback('ok', 'Studio reset');
  }, [handleRemoveBackgroundImage, isDemoTrack, showTemporaryProjectFeedback]);

  const handleSelectMobilePane = useCallback((pane: MobilePaneId) => {
    setMobilePane(pane);
    if (pane === 'lyrics') {
      setLyricsRevealTick((t) => t + 1);
    }
  }, []);

  const handleJumpToSection = useCallback(
    (sectionId: string, pane: MobilePaneId) => {
      handleSelectMobilePane(pane);
      if (isDesktop) {
        if (pane === 'customize' && !showInspector) {
          setShowInspector(true);
        } else if (pane === 'lyrics' && !showLyricsPanel) {
          setShowLyricsPanel(true);
        }
      }
      const resolvedSection = resolveSectionIdFromDomId(sectionId);
      if (resolvedSection) {
        const expandIds: InspectorSectionId[] =
          sectionId === 'section-style' ? ['appearance', 'beat'] : [resolvedSection];
        setRequestedExpand({ ids: expandIds, tick: Date.now() });
      }
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    },
    [handleSelectMobilePane, isDesktop, showInspector, showLyricsPanel]
  );

  const commandItems = useMemo<StudioCommandItem[]>(() => {
    const items: StudioCommandItem[] = [
      {
        id: 'pro-mega400-workbench',
        label: 'Pro Suite: Open 400+ Features & Optimization Engine',
        category: 'Stage',
        keywords: '400 features optimize gpu vram cache lut dsp mastering presets',
        onSelect: () => {
          setProToolsTab('mega400');
          setIsProToolsOpen(true);
        },
      },
      {
        id: 'pro-batch-export-queue',
        label: 'Pro Suite: Batch Export — Upload Audio Folder & Background Queue',
        category: 'Export',
        keywords: 'batch export folder multiple audio files queue background template palette zip',
        onSelect: () => {
          setProToolsTab('batch');
          setIsProToolsOpen(true);
        },
      },
      {
        id: 'pro-flush-caches',
        label: 'Optimize Studio: Flush GPU Textures, Color Cache & FFT Pool',
        category: 'Stage',
        keywords: 'flush clear cache vram memory gpu optimize performance',
        onSelect: () => {
          stageControllerRef.current?.setSuspendedForExport(true);
          stageControllerRef.current?.setSuspendedForExport(false);
          const cleared = flushAllRenderPerfCaches();
          showTemporaryProjectFeedback(
            'ok',
            `Flushed ${cleared.clearedRgb + cleared.clearedRgba} color cache entries & GPU scratch textures`
          );
        },
      },
      {
        id: 'ai-transcribe-mic',
        label: 'AI Studio: Transcribe Microphone Audio (Gemini 3.5 Transcribe)',
        category: 'AI Studio',
        keywords: 'microphone transcribe speech voice lyrics audio gemini',
        shortcut: 'Shift+A',
        onSelect: () => openAiStudioOnTab('transcribe'),
      },
      {
        id: 'ai-generate-music',
        label: 'AI Studio: Generate Music Track / 30s Clip (Lyria 3)',
        category: 'AI Studio',
        keywords: 'lyria music compose generate song track audio clip pro',
        onSelect: () => openAiStudioOnTab('music'),
      },
      {
        id: 'ai-live-voice',
        label: 'AI Studio: Start Live Voice Conversation (Gemini 3.8 Live)',
        category: 'AI Studio',
        keywords: 'live voice conversation talk realtime director audio',
        onSelect: () => openAiStudioOnTab('live'),
      },
      {
        id: 'ai-video-studio',
        label: 'AI Studio: Generate Video or Animate Image (Gemini Omni 1.2 Flash)',
        category: 'AI Studio',
        keywords: 'video generate text animate image photo 16:9 9:16 omni flash',
        onSelect: () => openAiStudioOnTab('video'),
      },
      {
        id: 'ai-image-lab',
        label: 'AI Studio: Create & Edit Stage Artwork (Nano Banana 2.1)',
        category: 'AI Studio',
        keywords: 'image create edit artwork background cover nano banana',
        onSelect: () => openAiStudioOnTab('image'),
      },
      {
        id: 'settings-gemini-api-key',
        label: 'Settings: Configure Gemini API Key (Live, No Restart)',
        category: 'AI Studio',
        keywords: 'api key gemini token secret settings configure env appdata',
        onSelect: () => setIsApiKeySettingsOpen(true),
      },
      {
        id: 'cloud-auth-projects',
        label: firebaseUser
          ? `Cloud Sync: Open Cloud Projects (${firebaseUser.email || 'Signed In'})`
          : 'Cloud Sync: Sign In with Google (Firestore Sync)',
        category: 'AI Studio',
        keywords: 'firebase google sign in login cloud database sync project',
        onSelect: () => {
          if (firebaseUser) {
            setIsProjectManagerOpen(true);
          } else {
            void signInWithGoogle();
          }
        },
      },
      {
        id: 'stage-play',
        label: isPlaying ? 'Pause Playback' : 'Play Track',
        category: 'Stage',
        keywords: 'play pause audio transport',
        shortcut: 'Space',
        isActive: isPlaying,
        onSelect: () => void handleTogglePlay(),
      },
      {
        id: 'stage-remix',
        label: 'Remix Look (Smart Randomizer)',
        category: 'Stage',
        keywords: 'randomize remix palette template cinema fx',
        shortcut: 'R',
        onSelect: handleRemixLook,
      },
      {
        id: 'stage-snapshot',
        label: 'Capture High-Res PNG Stage Snapshot',
        category: 'Stage',
        keywords: 'screenshot frame capture image png download',
        shortcut: 'P',
        onSelect: handleCaptureSnapshot,
      },
      {
        id: 'stage-cinema',
        label: isCinemaMode ? 'Exit Cinema Full-Stage Mode' : 'Enter Cinema Full-Stage Mode',
        category: 'Stage',
        keywords: 'fullscreen distraction free hide panels focus',
        shortcut: 'F',
        isActive: isCinemaMode,
        onSelect: handleToggleCinemaMode,
      },
      {
        id: 'stage-safe-area',
        label: `Cycle Safe-Area Guide (Current: ${safeAreaMode === 'off' ? 'Off' : safeAreaMode})`,
        category: 'Stage',
        keywords: 'broadcast reels tiktok 16:9 9:16 overlay margins',
        isActive: safeAreaMode !== 'off',
        onSelect: handleCycleSafeAreaMode,
      },
      {
        id: 'stage-slot-a',
        label: 'Compare Visual Slot A',
        category: 'Stage',
        keywords: 'ab compare snapshot slot a',
        isActive: abSlots.active === 'A',
        onSelect: () => handleSwitchABSlot('A'),
      },
      {
        id: 'stage-slot-b',
        label: 'Compare Visual Slot B',
        category: 'Stage',
        keywords: 'ab compare snapshot slot b',
        isActive: abSlots.active === 'B',
        onSelect: () => handleSwitchABSlot('B'),
      },
      {
        id: 'stage-undo',
        label: 'Undo Last Studio Edit',
        category: 'Stage',
        keywords: 'undo history revert back',
        shortcut: 'Ctrl+Z',
        onSelect: handleUndo,
      },
      {
        id: 'stage-redo',
        label: 'Redo Studio Edit',
        category: 'Stage',
        keywords: 'redo history forward',
        shortcut: 'Ctrl+Y',
        onSelect: handleRedo,
      },
      {
        id: 'nav-cinema-fx',
        label: 'Open Cinema & Atmosphere FX Inspector',
        category: 'Navigation',
        keywords: 'vignette grain scanlines particles camera shake zoom mirror letterbox watermark hue saturation',
        onSelect: () => handleJumpToSection('section-cinema-fx', 'customize'),
      },
      {
        id: 'nav-visual-style',
        label: 'Open Visual Style & Templates',
        category: 'Navigation',
        keywords: 'template visualizer transitions glow',
        onSelect: () => handleJumpToSection('section-visualizer', 'customize'),
      },
      {
        id: 'nav-beat',
        label: 'Open Beat, Pulse & Transitions',
        category: 'Navigation',
        keywords: 'bpm beat fade pulse overlay strobe transition',
        onSelect: () => handleJumpToSection('section-beat', 'customize'),
      },
      {
        id: 'nav-audio',
        label: 'Open Pro Audio Editor & Mastering',
        category: 'Navigation',
        keywords: 'eq compressor trim fade volume pan',
        onSelect: () => handleJumpToSection('section-audio-master', 'customize'),
      },
      {
        id: 'nav-lyrics',
        label: 'Focus Synced Lyrics Panel',
        category: 'Navigation',
        keywords: 'lyrics cues srt lrc subtitles',
        onSelect: () => handleJumpToSection('section-lyrics', 'lyrics'),
      },
      {
        id: 'system-hardware-rescan-optimize',
        label: 'System: Scan PC Hardware & Auto-Optimize Performance',
        category: 'GPU & Safe',
        keywords: 'hardware cpu ram gpu pc optimize startup performance scan benchmark',
        onSelect: () => {
          void runHardwareResourceOptimization({
            forceApply: true,
            refreshServer: true,
            showToast: true,
          });
        },
      },
      {
        id: 'system-hardware-open-monitor',
        label: 'System: Open PC Hardware & Performance Optimizer',
        category: 'GPU & Safe',
        keywords: 'hardware specs cpu ram gpu monitor optimizer profile',
        onSelect: () => setIsHardwareOptimizerOpen(true),
      },
      {
        id: 'studio-toggle-performance-hud',
        label: showPerformanceHud
          ? 'Performance: Hide Live FPS & Memory Monitor'
          : 'Performance: Show Live FPS & Memory Monitor',
        category: 'GPU & Safe',
        keywords: 'fps performance monitor hud memory gpu frame time',
        isActive: showPerformanceHud,
        onSelect: () => setShowPerformanceHud((v) => !v),
      },
      {
        id: 'studio-account-auth',
        label: 'Account: Sign In / Create Account (Email or Google)',
        category: 'Navigation',
        keywords: 'login sign in register email password google cloud account',
        onSelect: () => openAuthModal('signin'),
      },
      {
        id: 'studio-production-notes',
        label: 'Studio: Open Release Checklist & Session Notes',
        category: 'Navigation',
        keywords: 'checklist notes release tasks timecode markdown production',
        onSelect: () => setIsProductionNotesOpen(true),
      },
      {
        id: 'studio-metronome-calibration',
        label: 'Studio: Open Metronome, Tap-Tempo & Reference Tone',
        category: 'Navigation',
        keywords: 'metronome bpm tap tempo calibration a440 1khz pink noise reference',
        onSelect: () => setIsStudioToolsOpen(true),
      },
      {
        id: 'gpu-profile-full',
        label: 'GPU Preview Profile: Full Quality (1080p · 60fps)',
        category: 'GPU & Safe',
        keywords: 'gpu performance full quality preview 60fps',
        isActive: (config.gpuPerformanceProfile ?? 'balanced') === 'performance',
        onSelect: () => {
          setManualGpuProfileOverride(true);
          setIsHardwareAutoTuned(false);
          updateConfigWithHistory({ gpuPerformanceProfile: 'performance' }, true);
        },
      },
      {
        id: 'gpu-profile-balanced',
        label: 'GPU Preview Profile: Balanced (720p Preview · Full Export)',
        category: 'GPU & Safe',
        keywords: 'gpu balanced optimize resource usage vram',
        isActive: (config.gpuPerformanceProfile ?? 'balanced') === 'balanced',
        onSelect: () => {
          setManualGpuProfileOverride(true);
          setIsHardwareAutoTuned(false);
          updateConfigWithHistory({ gpuPerformanceProfile: 'balanced' }, true);
        },
      },
      {
        id: 'gpu-profile-eco',
        label: 'GPU Preview Profile: Eco / Low-VRAM (30fps · Bypass Live Bloom)',
        category: 'GPU & Safe',
        keywords: 'gpu eco low vram battery saver power optimize',
        isActive: config.gpuPerformanceProfile === 'eco',
        onSelect: () => {
          setManualGpuProfileOverride(true);
          setIsHardwareAutoTuned(false);
          updateConfigWithHistory({ gpuPerformanceProfile: 'eco' }, true);
        },
      },
      {
        id: 'gpu-clean-minimal-look',
        label: 'Apply Clean 2026 Minimal Look (Low GPU Load)',
        category: 'GPU & Safe',
        keywords: 'minimal clean 2026 modern low gpu',
        onSelect: () => updateConfigWithHistory(buildCleanMinimalLookPatch(), true),
      },
      {
        id: 'gpu-clear-heavy-fx',
        label: 'Clear Heavy Visual FX Only (Keep Template & Palette)',
        category: 'GPU & Safe',
        keywords: 'reset fx glow bloom blur cinema clear',
        onSelect: () => updateConfigWithHistory(buildResetVisualEffectsOnlyPatch(), true),
      },
      {
        id: 'stage-grid-cycle',
        label: `Cycle Composition Grid (Current: ${stageGridMode})`,
        category: 'Stage',
        keywords: 'grid thirds crosshair rule alignment overlay',
        isActive: stageGridMode !== 'off',
        onSelect: () =>
          setStageGridMode((m) => (m === 'off' ? 'thirds' : m === 'thirds' ? 'crosshair' : 'off')),
      },
      {
        id: 'stage-zoom-cycle',
        label: `Cycle Stage Inspect Zoom (Current: ${stageZoomPct}%)`,
        category: 'Stage',
        keywords: 'zoom magnify stage preview 100 125 150',
        isActive: stageZoomPct !== 100,
        onSelect: () => setStageZoomPct((z) => (z === 100 ? 125 : z === 125 ? 150 : 100)),
      },
      {
        id: 'stage-mirror-x',
        label: stageMirrorX ? 'Disable Horizontal Stage Flip' : 'Flip Stage Preview Horizontally',
        category: 'Stage',
        keywords: 'flip mirror horizontal stage preview',
        isActive: stageMirrorX,
        onSelect: () => setStageMirrorX((v) => !v),
      },
      {
        id: 'stage-harmony-comp',
        label: 'Generate Complementary Color Harmony Palette',
        category: 'Stage',
        keywords: 'color harmony complementary palette generate',
        onSelect: () => {
          const cur = resolveActivePalette(config);
          updateConfigWithHistory(
            { syncWithAlbumArt: false, customPalette: generateHarmonyPalette(cur.primary, 'complementary') },
            true
          );
        },
      },
      {
        id: 'stage-harmony-analog',
        label: 'Generate Analogous Color Harmony Palette',
        category: 'Stage',
        keywords: 'color harmony analogous palette generate',
        onSelect: () => {
          const cur = resolveActivePalette(config);
          updateConfigWithHistory(
            { syncWithAlbumArt: false, customPalette: generateHarmonyPalette(cur.primary, 'analogous') },
            true
          );
        },
      },
      {
        id: 'stage-harmony-triad',
        label: 'Generate Triad Color Harmony Palette',
        category: 'Stage',
        keywords: 'color harmony triad palette generate',
        onSelect: () => {
          const cur = resolveActivePalette(config);
          updateConfigWithHistory(
            { syncWithAlbumArt: false, customPalette: generateHarmonyPalette(cur.primary, 'triad') },
            true
          );
        },
      },
      {
        id: 'stage-swap-palette',
        label: 'Swap Primary & Secondary Accent Colors',
        category: 'Stage',
        keywords: 'swap invert primary secondary accent colors',
        onSelect: () => {
          const cur = resolveActivePalette(config);
          updateConfigWithHistory(
            { syncWithAlbumArt: false, customPalette: invertPaletteAccents(cur) },
            true
          );
        },
      },
      {
        id: 'lyrics-smart-clean',
        label: 'Lyrics: Smart Clean (Dedupe, Punctuation, Overlaps, Min Duration)',
        category: 'Lyrics',
        keywords: 'lyrics clean fix overlap duplicate punctuation',
        onSelect: () => {
          updateCuesWithHistory(smartCleanLyricCues(cues, duration));
          showTemporaryProjectFeedback('ok', 'Smart cleaned all lyric cues');
        },
      },
      {
        id: 'lyrics-auto-wrap',
        label: 'Lyrics: Auto-Wrap Long Lines (36 Chars/Line)',
        category: 'Lyrics',
        keywords: 'lyrics wrap multiline break lines',
        onSelect: () => updateCuesWithHistory(autoWrapLyricCues(cues, 36)),
      },
      {
        id: 'lyrics-split-long',
        label: 'Lyrics: Split Overly Long Cues into Two Balanced Lines',
        category: 'Lyrics',
        keywords: 'lyrics split long cues balance',
        onSelect: () => updateCuesWithHistory(splitLongLyricCues(cues)),
      },
      {
        id: 'lyrics-merge-short',
        label: 'Lyrics: Merge Adjacent Short Cues',
        category: 'Lyrics',
        keywords: 'lyrics merge join combine short cues',
        onSelect: () => updateCuesWithHistory(mergeShortAdjacentCues(cues)),
      },
      {
        id: 'lyrics-fix-overlaps',
        label: 'Lyrics: Fix Overlapping Timestamps Automatically',
        category: 'Lyrics',
        keywords: 'lyrics overlap fix timing collision',
        onSelect: () => updateCuesWithHistory(fixOverlappingLyricCues(cues)),
      },
      {
        id: 'lyrics-min-duration',
        label: 'Lyrics: Enforce 1.2s Minimum Cue Duration',
        category: 'Lyrics',
        keywords: 'lyrics minimum duration readability slow',
        onSelect: () => updateCuesWithHistory(enforceMinimumCueDuration(cues, 1.2, duration)),
      },
      {
        id: 'lyrics-normalize-punct',
        label: 'Lyrics: Normalize Punctuation & Whitespace',
        category: 'Lyrics',
        keywords: 'lyrics punctuation whitespace quotes format',
        onSelect: () => updateCuesWithHistory(normalizeLyricPunctuation(cues)),
      },
      {
        id: 'lyrics-strip-tags',
        label: 'Lyrics: Strip [Chorus] & (Ad-Lib) Annotations',
        category: 'Lyrics',
        keywords: 'lyrics strip bracket chorus verse annotations',
        onSelect: () => updateCuesWithHistory(stripBracketedAnnotations(cues)),
      },
      {
        id: 'lyrics-remove-empty',
        label: 'Lyrics: Remove Empty & Duplicate Cues',
        category: 'Lyrics',
        keywords: 'lyrics dedupe remove empty duplicate',
        onSelect: () => updateCuesWithHistory(removeEmptyAndDuplicateCues(cues)),
      },
      {
        id: 'lyrics-scale-faster',
        label: 'Lyrics: Scale All Timestamps 0.95× (5% Earlier)',
        category: 'Lyrics',
        keywords: 'lyrics scale tempo faster 0.95 timing',
        onSelect: () => updateCuesWithHistory(scaleLyricCueTiming(cues, 0.95, duration)),
      },
      {
        id: 'lyrics-scale-slower',
        label: 'Lyrics: Scale All Timestamps 1.05× (5% Later)',
        category: 'Lyrics',
        keywords: 'lyrics scale tempo slower 1.05 timing',
        onSelect: () => updateCuesWithHistory(scaleLyricCueTiming(cues, 1.05, duration)),
      },
      {
        id: 'lyrics-export-vtt',
        label: 'Lyrics: Export WebVTT Subtitles (.vtt)',
        category: 'Lyrics',
        keywords: 'export webvtt vtt subtitles captions download',
        onSelect: () => {
          const blob = new Blob([formatWebVtt(cues, config.trackTitle)], {
            type: 'text/vtt;charset=utf-8',
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(config.trackTitle || 'trgvc').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vtt`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
      },
      {
        id: 'lyrics-export-txt',
        label: 'Lyrics: Export Plain Transcript (.txt)',
        category: 'Lyrics',
        keywords: 'export plain text transcript lyrics txt download',
        onSelect: () => {
          const blob = new Blob(
            [formatPlainTranscript(cues, { title: config.trackTitle, artist: config.artistName })],
            { type: 'text/plain;charset=utf-8' }
          );
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(config.trackTitle || 'trgvc').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-lyrics.txt`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
      },
      {
        id: 'timeline-next-cue',
        label: 'Timeline: Jump to Next Lyric Cue',
        category: 'Timeline',
        keywords: 'jump seek next lyric cue navigation',
        onSelect: () => {
          const next = findAdjacentLyricCue(cues, currentTime, 'next');
          if (next) handleSeek(next.startTime);
        },
      },
      {
        id: 'timeline-prev-cue',
        label: 'Timeline: Jump to Previous Lyric Cue',
        category: 'Timeline',
        keywords: 'jump seek previous lyric cue navigation',
        onSelect: () => {
          const prev = findAdjacentLyricCue(cues, currentTime, 'prev');
          if (prev) handleSeek(prev.startTime);
        },
      },
      {
        id: 'timeline-bpm-double',
        label: `Tempo: Double BPM (${scaleBpmTempo(config.bpmOverride ?? estimatedBpm, 'double')} BPM)`,
        category: 'Timeline',
        keywords: 'bpm double 2x tempo speed',
        onSelect: () =>
          updateConfigWithHistory(
            { bpmOverride: scaleBpmTempo(config.bpmOverride ?? estimatedBpm, 'double') },
            true
          ),
      },
      {
        id: 'timeline-bpm-half',
        label: `Tempo: Half-Time BPM (${scaleBpmTempo(config.bpmOverride ?? estimatedBpm, 'half')} BPM)`,
        category: 'Timeline',
        keywords: 'bpm half 0.5x tempo slow',
        onSelect: () =>
          updateConfigWithHistory(
            { bpmOverride: scaleBpmTempo(config.bpmOverride ?? estimatedBpm, 'half') },
            true
          ),
      },
      {
        id: 'timeline-add-chapter',
        label: `Markers: Add Smart Chapter (${suggestNextChapterLabel(timelineMarkers)}) at Playhead`,
        category: 'Timeline',
        keywords: 'chapter marker intro verse chorus drop bridge outro',
        onSelect: () => {
          const label = suggestNextChapterLabel(timelineMarkers);
          setTimelineMarkers((prev) => addTimelineMarker(prev, currentTime, duration, label));
          showTemporaryProjectFeedback('ok', `Added "${label}" marker at ${formatTimecode(currentTime)}`);
        },
      },
      {
        id: 'timeline-export-chapters',
        label: 'Markers: Download YouTube Chapters (.txt)',
        category: 'Timeline',
        keywords: 'youtube chapters timestamps markers export download',
        onSelect: () => {
          const content = formatYouTubeChapters(timelineMarkers);
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'youtube-chapters.txt';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          showTemporaryProjectFeedback('ok', 'Downloaded YouTube chapters');
        },
      },
      {
        id: 'timeline-trim-nudge-start',
        label: 'Trim: Nudge Trim Start +1 Beat',
        category: 'Timeline',
        keywords: 'trim start nudge beat',
        onSelect: () => {
          const nextStart = nudgeTimeByBeats(
            resolvedTrim.startSec,
            config.bpmOverride ?? estimatedBpm,
            1,
            duration
          );
          updateConfigWithHistory({ audioTrim: updateAudioTrimStart(config.audioTrim, nextStart, duration) }, true);
        },
      },
      {
        id: 'timeline-audio-fade-smooth',
        label: 'Audio: Apply Smooth 1.5s Fade-In & 2.0s Fade-Out',
        category: 'Timeline',
        keywords: 'audio fade in out smooth master',
        onSelect: () =>
          updateConfigWithHistory(
            {
              audioMaster: {
                ...normalizeAudioMaster(config.audioMaster),
                fadeInSec: 1.5,
                fadeOutSec: 2.0,
              },
            },
            true
          ),
      },
      {
        id: 'timeline-audio-fade-clear',
        label: 'Audio: Clear Fade-In / Fade-Out',
        category: 'Timeline',
        keywords: 'audio fade clear remove reset',
        onSelect: () =>
          updateConfigWithHistory(
            {
              audioMaster: {
                ...normalizeAudioMaster(config.audioMaster),
                fadeInSec: 0,
                fadeOutSec: 0,
              },
            },
            true
          ),
      },
      {
        id: 'workspace-omni-1000-hub',
        label: `Studio: Open ${OMNI_1000_FEATURES.length.toLocaleString()}+ Multifunction Feature Suite`,
        category: 'Workspace',
        shortcut: 'Ctrl+Shift+F',
        keywords: '1000 features omni suite presets tools lut mastering photo ai export themes',
        onSelect: () => handleOpenOmniHub('all'),
      },
      ...STUDIO_SURFACE_THEMES.map((theme) => ({
        id: `workspace-surface-theme-${theme.id}`,
        label: `Theme: ${theme.name} (${theme.baseMode === 'light' ? 'Daylight' : 'Dark'})`,
        category: 'Workspace' as const,
        keywords: `theme surface appearance ${theme.id} ${theme.name} ${theme.baseMode}`,
        isActive: surfaceTheme === theme.id,
        onSelect: () => handleSelectSurfaceTheme(theme.id),
      })),
      {
        id: 'workspace-theme-toggle',
        label:
          studioTheme === 'dark'
            ? 'Theme: Switch to Alabaster Daylight Studio'
            : 'Theme: Switch to Graphite Pro Dark Studio',
        category: 'Workspace',
        keywords: 'theme dark light daylight obsidian mode appearance',
        onSelect: () =>
          handleSelectSurfaceTheme(studioTheme === 'dark' ? 'alabaster-daylight' : 'graphite-pro'),
      },
      {
        id: 'workspace-layout-balanced',
        label: 'Layout: Balanced 3-Column Studio',
        category: 'Workspace',
        keywords: 'layout balanced panels workspace',
        onSelect: () => {
          const next = resolveWorkspaceLayoutPanels('balanced');
          setShowInspector(next.showInspector);
          setShowLyricsPanel(next.showLyricsPanel);
        },
      },
      {
        id: 'workspace-layout-stage',
        label: 'Layout: Stage Focus (Zen Mode)',
        category: 'Workspace',
        keywords: 'layout stage focus zen hide sidebars',
        onSelect: () => {
          const next = resolveWorkspaceLayoutPanels('stage-focus');
          setShowInspector(next.showInspector);
          setShowLyricsPanel(next.showLyricsPanel);
        },
      },
      {
        id: 'workspace-layout-lyrics',
        label: 'Layout: Lyrics Studio Focus',
        category: 'Workspace',
        keywords: 'layout lyrics focus panel',
        onSelect: () => {
          const next = resolveWorkspaceLayoutPanels('lyrics-focus');
          setShowInspector(next.showInspector);
          setShowLyricsPanel(next.showLyricsPanel);
        },
      },
      {
        id: 'workspace-layout-inspector',
        label: 'Layout: Visual Inspector Focus',
        category: 'Workspace',
        keywords: 'layout inspector design focus panel',
        onSelect: () => {
          const next = resolveWorkspaceLayoutPanels('inspector-focus');
          setShowInspector(next.showInspector);
          setShowLyricsPanel(next.showLyricsPanel);
        },
      },
      {
        id: 'workspace-render-sheet',
        label: 'Project: Download Studio Render Sheet (.md)',
        category: 'Export',
        keywords: 'render sheet summary markdown export documentation chapters',
        onSelect: () => {
          const md = buildProjectRenderSheet({
            config,
            cues,
            markers: timelineMarkers,
            fileName,
            durationSec: duration,
            estimatedBpm: config.bpmOverride ?? estimatedBpm,
            detectedKeyLabel: detectedKey ? `${detectedKey.tonic} ${detectedKey.mode}` : null,
          });
          const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(config.trackTitle || 'trgvc').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-render-sheet.md`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          showTemporaryProjectFeedback('ok', 'Downloaded Studio Render Sheet (.md)');
        },
      },
      {
        id: 'export-video',
        label: 'Export Studio Video (MP4 / WebM / MOV)',
        category: 'Export',
        keywords: 'render 4k mp4 hevc video download',
        onSelect: () => {
          setExportInitialMode('both');
          setShowHomeLauncher(false);
          setActiveSection('export');
        },
      },
      {
        id: 'export-audio',
        label: 'Export Mastered Audio Only (WAV / MP3 / FLAC)',
        category: 'Export',
        keywords: 'master audio wav mp3 flac download',
        onSelect: () => {
          setExportInitialMode('audio-only');
          setShowHomeLauncher(false);
          setActiveSection('export');
        },
      },
      {
        id: 'export-windows-setup',
        label: 'Download Native Windows setup.exe (v2.0)',
        category: 'Export',
        keywords: 'windows installer setup exe desktop pc offline',
        onSelect: () => setIsWindowsInstallerOpen(true),
      },
    ];

    for (const tpl of VISUALIZER_TEMPLATES) {
      items.push({
        id: `tpl-${tpl.id}`,
        label: `Template: ${tpl.name}`,
        category: 'Template',
        keywords: `${tpl.id} ${tpl.description}`,
        isActive: config.template === tpl.id,
        onSelect: () => updateConfigWithHistory({ template: tpl.id }, true),
      });
    }

    for (const preset of BUILTIN_STUDIO_PRESETS) {
      items.push({
        id: `preset-${preset.id}`,
        label: `Preset: ${preset.name}`,
        category: 'Preset',
        subCategory: preset.lookCategory,
        keywords: `${preset.lookCategory} ${preset.category} ${preset.description} ${preset.config.template} ${preset.config.paletteId}`,
        isActive: doesConfigMatchPreset(config, preset.config),
        onSelect: () =>
          updateConfigWithHistory((prev) => applyPresetToConfig(prev, preset.config), true),
      });
    }

    for (const pal of PALETTE_PRESETS) {
      items.push({
        id: `pal-${pal.id}`,
        label: `Palette: ${pal.name}`,
        category: 'Palette',
        keywords: `${pal.id} ${pal.primary} ${pal.secondary} color`,
        isActive: !config.syncWithAlbumArt && !config.customPalette && config.paletteId === pal.id,
        onSelect: () =>
          updateConfigWithHistory(
            { paletteId: pal.id, syncWithAlbumArt: false, customPalette: null },
            true
          ),
      });
    }

    // ── Studio Pro Workbench Launchers ───────────────────────────────────────
    const openWorkbench = (tab: StudioProToolsTab) => {
      setProToolsTab(tab);
      setIsProToolsOpen(true);
    };
    const effectiveBpmNow = config.bpmOverride ?? estimatedBpm;
    const currentPal = resolveActivePalette(config);

    items.push(
      {
        id: 'pro-open-workbench',
        label: 'Open Studio Pro Workbench (Audio Lab, Video Lab, LUTs, Lyrics, EDL)',
        category: 'Navigation',
        shortcut: 'Shift+P',
        keywords: 'workbench pro tools suite lut social lyrics audio video timeline',
        onSelect: () => openWorkbench('audio'),
      },
      {
        id: 'pro-open-audio-mastering-lab',
        label: 'Open Audio Mastering & DSP Lab (32 Presets, 20 Loudness Standards)',
        category: 'Audio & Beat',
        keywords: 'audio mastering lufs eq stereo width tape drive de-esser hook silence trim',
        onSelect: () => openWorkbench('audio'),
      },
      {
        id: 'pro-open-video-encoding-lab',
        label: 'Open Video & Encoding Lab (28 Cinema Optics, 24 Delivery Specs, Bitrate Solver)',
        category: 'Export',
        keywords: 'video encoding lut optics discord bitrate solver smpte timecode shutter blur',
        onSelect: () => openWorkbench('video'),
      },
      {
        id: 'ai-open-4k-image-lab',
        label: 'Open 4K AI Image & Stage Artwork Lab (Gemini Nano Banana 2.1)',
        category: 'AI Studio',
        keywords: '4k ai image generation cover art backdrop nano banana panoramic',
        onSelect: () => {
          setAiStudioTab('image');
          setIsAiStudioOpen(true);
        },
      },
      {
        id: 'lyrics-run-rhythm-correction',
        label: 'Run Lyric Rhythm Correction (Align Cues to Detected Beat Peaks)',
        category: 'Lyrics',
        keywords: 'lyric rhythm correction beat peak waveform sync align shift auto',
        onSelect: () => {
          setShowLyricsPanel(true);
          handleApplyRhythmCorrection();
        },
      },
      {
        id: 'pro-open-lyrics-find-replace',
        label: 'Open Lyrics Find & Replace / Readability Audit',
        category: 'Lyrics',
        keywords: 'find replace search audit syllable cps',
        onSelect: () => openWorkbench('lyrics'),
      },
      {
        id: 'pro-open-project-health',
        label: 'Open Project Readiness Health Checklist',
        category: 'Timeline',
        keywords: 'health audit checklist readiness verify export',
        onSelect: () => openWorkbench('timeline'),
      }
    );

    // ── Color Science & Cinema LUTs (18 commands) ────────────────────────────
    for (const lut of COLOR_GRADE_LUTS) {
      items.push({
        id: `pro-${lut.id}`,
        label: `Color Grade LUT: ${lut.name}`,
        category: 'Color & LUT',
        subCategory: 'Cinema LUT',
        keywords: `lut color grade film ${lut.name} ${lut.description}`,
        onSelect: () => {
          const patch = applyColorGradeLut(config, lut.id);
          if (patch) {
            updateConfigWithHistory(patch, true);
            showTemporaryProjectFeedback('ok', `Applied ${lut.name} LUT`);
          }
        },
      });
    }
    items.push(
      {
        id: 'pro-color-hue-plus-30',
        label: 'Color: Rotate Palette Hue +30°',
        category: 'Color & LUT',
        keywords: 'hue rotate shift tint color',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: shiftPaletteHue(currentPal, 30) }, true);
          showTemporaryProjectFeedback('ok', 'Rotated palette hue +30°');
        },
      },
      {
        id: 'pro-color-hue-minus-30',
        label: 'Color: Rotate Palette Hue -30°',
        category: 'Color & LUT',
        keywords: 'hue rotate shift tint color',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: shiftPaletteHue(currentPal, -30) }, true);
          showTemporaryProjectFeedback('ok', 'Rotated palette hue -30°');
        },
      },
      {
        id: 'pro-color-complement',
        label: 'Color: Invert Palette Complement (180°)',
        category: 'Color & LUT',
        keywords: 'complement opposite invert color hue',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: shiftPaletteHue(currentPal, 180) }, true);
          showTemporaryProjectFeedback('ok', 'Inverted palette to complementary hue');
        },
      },
      {
        id: 'pro-color-vivid',
        label: 'Color: Boost Palette Saturation (+22%)',
        category: 'Color & LUT',
        keywords: 'vivid saturation vibrant color',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: adjustPaletteSaturation(currentPal, 1.22) }, true);
          showTemporaryProjectFeedback('ok', 'Boosted palette saturation');
        },
      },
      {
        id: 'pro-color-pastel',
        label: 'Color: Soften Palette to Pastel (-28% Sat)',
        category: 'Color & LUT',
        keywords: 'pastel mute soft desaturate color',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: adjustPaletteSaturation(currentPal, 0.72) }, true);
          showTemporaryProjectFeedback('ok', 'Softened palette saturation');
        },
      },
      {
        id: 'pro-color-warm',
        label: 'Color: Warm Golden Temperature Grade',
        category: 'Color & LUT',
        keywords: 'warm amber golden temperature',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: warmOrCoolPalette(currentPal, 0.75) }, true);
          showTemporaryProjectFeedback('ok', 'Warmed studio palette');
        },
      },
      {
        id: 'pro-color-cool',
        label: 'Color: Cool Glacier Temperature Grade',
        category: 'Color & LUT',
        keywords: 'cool blue glacier temperature',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: warmOrCoolPalette(currentPal, -0.75) }, true);
          showTemporaryProjectFeedback('ok', 'Cooled studio palette');
        },
      },
      {
        id: 'pro-color-lift',
        label: 'Color: Lift Palette Brightness (+6L)',
        category: 'Color & LUT',
        keywords: 'brighter lift exposure luminance',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: adjustPaletteBrightness(currentPal, 6) }, true);
          showTemporaryProjectFeedback('ok', 'Lifted palette brightness');
        },
      },
      {
        id: 'pro-color-mono-harmony',
        label: 'Color: Generate Monochrome Accent Palette',
        category: 'Color & LUT',
        keywords: 'monochrome harmony generator palette',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: buildMonochromePalette(currentPal.primary) }, true);
          showTemporaryProjectFeedback('ok', 'Generated monochrome studio palette');
        },
      },
      {
        id: 'pro-color-triadic-harmony',
        label: 'Color: Generate Triadic Cinema Palette',
        category: 'Color & LUT',
        keywords: 'triadic harmony generator cinema palette',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: buildTriadicCinemaPalette(currentPal.primary) }, true);
          showTemporaryProjectFeedback('ok', 'Generated triadic cinema palette');
        },
      },
      {
        id: 'pro-color-cb-deuteranopia',
        label: 'Color: Colorblind-Safe Palette (Deuteranopia)',
        category: 'Color & LUT',
        keywords: 'accessible colorblind deuteranopia safe',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: buildColorblindSafePalette('deuteranopia') }, true);
          showTemporaryProjectFeedback('ok', 'Applied Deuteranopia-safe palette');
        },
      },
      {
        id: 'pro-color-cb-protanopia',
        label: 'Color: Colorblind-Safe Palette (Protanopia)',
        category: 'Color & LUT',
        keywords: 'accessible colorblind protanopia safe',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: buildColorblindSafePalette('protanopia') }, true);
          showTemporaryProjectFeedback('ok', 'Applied Protanopia-safe palette');
        },
      },
      {
        id: 'pro-color-cb-tritanopia',
        label: 'Color: Colorblind-Safe Palette (Tritanopia)',
        category: 'Color & LUT',
        keywords: 'accessible colorblind tritanopia safe',
        onSelect: () => {
          updateConfigWithHistory({ syncWithAlbumArt: false, customPalette: buildColorblindSafePalette('tritanopia') }, true);
          showTemporaryProjectFeedback('ok', 'Applied Tritanopia-safe palette');
        },
      },
      {
        id: 'pro-color-random-safe',
        label: 'Color: Pick Random Studio Palette',
        category: 'Color & LUT',
        keywords: 'random shuffle palette color',
        onSelect: () => {
          updateConfigWithHistory(applyRandomSafePalette(config), true);
          showTemporaryProjectFeedback('ok', 'Switched to a fresh studio palette');
        },
      }
    );

    // ── Social & Delivery Formats (10 commands) ──────────────────────────────
    for (const social of SOCIAL_PLATFORM_PRESETS) {
      items.push({
        id: `pro-social-${social.id}`,
        label: `Format: ${social.name} (${social.aspectRatio})`,
        category: 'Social & Delivery',
        subCategory: social.platform,
        keywords: `social format aspect ${social.platform} ${social.name} ${social.summary}`,
        onSelect: () => {
          const patch = applySocialPlatformPreset(config, social.id);
          if (patch) {
            updateConfigWithHistory(patch, true);
            showTemporaryProjectFeedback('ok', `Stage formatted for ${social.name}`);
          }
        },
      });
    }
    items.push(
      {
        id: 'pro-social-copy-yt-pack',
        label: 'Copy YouTube Description & Chapters Pack',
        category: 'Social & Delivery',
        keywords: 'youtube description chapters hashtags copy clipboard',
        onSelect: () => {
          const pack = buildSocialCaptionPack({
            trackTitle: config.trackTitle,
            artistName: config.artistName,
            bpm: effectiveBpmNow,
            musicalKey: detectedKey?.label,
            markers: timelineMarkers,
            cues,
          });
          void navigator.clipboard?.writeText(pack.youtubeDescription);
          showTemporaryProjectFeedback('ok', 'Copied YouTube description & chapters');
        },
      },
      {
        id: 'pro-social-open-calculator',
        label: 'Open Export Bitrate & File Size Calculator',
        category: 'Social & Delivery',
        keywords: 'bitrate file size estimator upload time ffmpeg',
        onSelect: () => openWorkbench('social'),
      }
    );

    // ── Audio Mastering, Camera Rigs, Atmosphere & Beat Macros (23 commands) ─
    for (const eq of AUDIO_EQ_SIGNATURE_PRESETS) {
      items.push({
        id: `pro-${eq.id}`,
        label: `Audio EQ: ${eq.name}`,
        category: 'Audio & Beat',
        subCategory: 'Mastering EQ',
        keywords: `eq audio master sound ${eq.name} ${eq.description}`,
        onSelect: () => {
          const patch = applyAudioEqSignature(config, eq.id);
          if (patch) {
            updateConfigWithHistory(patch, true);
            showTemporaryProjectFeedback('ok', `Applied ${eq.name} EQ`);
          }
        },
      });
    }
    for (const rig of ['static', 'steadicam', 'handheld', 'club-punch', 'drift-zoom'] as CameraRigId[]) {
      items.push({
        id: `pro-cam-${rig}`,
        label: `Camera Rig: ${rig.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
        category: 'Stage',
        subCategory: 'Camera Rig',
        keywords: `camera shake zoom pulse rig ${rig}`,
        onSelect: () => {
          updateConfigWithHistory(buildCameraRigPatch(config, rig), true);
          showTemporaryProjectFeedback('ok', `Camera rig: ${rig}`);
        },
      });
    }
    for (const mood of ['clean', 'analog-35mm', 'crt-retro', 'starlight', 'concert-haze'] as AtmosphereMoodId[]) {
      items.push({
        id: `pro-atmo-${mood}`,
        label: `Atmosphere: ${mood.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
        category: 'Stage',
        subCategory: 'Atmosphere',
        keywords: `atmosphere grain scanlines particles bloom ${mood}`,
        onSelect: () => {
          updateConfigWithHistory(buildAtmospherePatch(config, mood), true);
          showTemporaryProjectFeedback('ok', `Atmosphere mood: ${mood}`);
        },
      });
    }
    for (const bf of ['off', 'subtle-breath', 'sidechain-pump', 'drop-flash'] as BeatFadePresetId[]) {
      items.push({
        id: `pro-beatfade-${bf}`,
        label: `Beat Fade: ${bf.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
        category: 'Audio & Beat',
        subCategory: 'Sidechain',
        keywords: `beat fade sidechain ducking pump kick ${bf}`,
        onSelect: () => {
          updateConfigWithHistory(buildBeatFadePresetPatch(bf), true);
          showTemporaryProjectFeedback('ok', `Beat-fade preset: ${bf}`);
        },
      });
    }
    items.push(
      {
        id: 'pro-audio-autogain',
        label: 'Audio: Apply Auto-Gain Peak Compensation',
        category: 'Audio & Beat',
        keywords: 'auto gain normalize peak loudness dbfs',
        onSelect: () => {
          const db = computeAutoGainCompensationDb(timelinePeaks);
          updateConfigWithHistory(
            { audioMaster: { ...config.audioMaster, bypass: false, volumeDb: db } },
            true
          );
          showTemporaryProjectFeedback('ok', `Applied ${db >= 0 ? '+' : ''}${db} dB auto-gain`);
        },
      },
      {
        id: 'pro-audio-fade-smooth',
        label: 'Audio: Set Smooth 1.5s Fade-In / 3s Fade-Out',
        category: 'Audio & Beat',
        keywords: 'fade in out smooth ending intro',
        onSelect: () => {
          updateConfigWithHistory(buildFadeInOutPatch(config, 1.5, 3.0), true);
          showTemporaryProjectFeedback('ok', 'Set 1.5s fade-in and 3.0s fade-out');
        },
      },
      {
        id: 'pro-audio-trim-8bars',
        label: 'Audio: Trim 8-Bar Loop From Playhead',
        category: 'Audio & Beat',
        keywords: 'trim loop bars hook clip 8 bars',
        onSelect: () => {
          const loop = suggestTrimLoopForBars(currentTime, effectiveBpmNow, 8, duration > 0 ? duration : 30);
          updateConfigWithHistory({ audioTrim: { startSec: loop.startSec, endSec: loop.endSec } }, true);
          showTemporaryProjectFeedback('ok', 'Trimmed 8-bar loop from playhead');
        },
      }
    );

    // ── Stage Geometry & Quick Cycle Macros (10 commands) ────────────────────
    items.push(
      {
        id: 'pro-stage-rot-plus45',
        label: 'Stage: Rotate Visualizer +45°',
        category: 'Stage',
        keywords: 'rotate angle spin turn 45',
        onSelect: () => updateConfigWithHistory(rotateVisualizerStep(config, 45), true),
      },
      {
        id: 'pro-stage-flip-180',
        label: 'Stage: Flip Visualizer 180°',
        category: 'Stage',
        keywords: 'flip invert upside down 180',
        onSelect: () => updateConfigWithHistory(flipVisualizerRotation(config), true),
      },
      {
        id: 'pro-stage-zoom-in',
        label: 'Stage: Scale Visualizer Up (+15%)',
        category: 'Stage',
        keywords: 'zoom scale bigger enlarge',
        onSelect: () => updateConfigWithHistory(zoomVisualizerStep(config, 0.15), true),
      },
      {
        id: 'pro-stage-zoom-out',
        label: 'Stage: Scale Visualizer Down (-15%)',
        category: 'Stage',
        keywords: 'zoom scale smaller shrink',
        onSelect: () => updateConfigWithHistory(zoomVisualizerStep(config, -0.15), true),
      },
      {
        id: 'pro-stage-nudge-up',
        label: 'Stage: Nudge Visualizer Up (-5%)',
        category: 'Stage',
        keywords: 'move offset nudge position up',
        onSelect: () => updateConfigWithHistory(nudgeVisualizerOffset(config, 0, -0.05), true),
      },
      {
        id: 'pro-stage-reset-transform',
        label: 'Stage: Reset Visualizer Position, Scale & Rotation',
        category: 'Stage',
        keywords: 'reset center transform scale rotation',
        onSelect: () => {
          updateConfigWithHistory(resetVisualizerTransform(config), true);
          showTemporaryProjectFeedback('ok', 'Reset visualizer transform');
        },
      },
      {
        id: 'pro-stage-cycle-lyric-pos',
        label: 'Stage: Cycle Lyric Position (Bottom / Center / Top)',
        category: 'Stage',
        keywords: 'lyric position cycle top center bottom',
        onSelect: () => updateConfigWithHistory(cycleLyricPosition(config), true),
      },
      {
        id: 'pro-stage-cycle-waveform',
        label: 'Stage: Cycle Waveform Overlay Style',
        category: 'Stage',
        keywords: 'waveform line bars circular particles cycle',
        onSelect: () => updateConfigWithHistory(cycleWaveformStyle(config), true),
      },
      {
        id: 'pro-stage-cycle-mirror',
        label: 'Stage: Cycle Mirror Symmetry Mode',
        category: 'Stage',
        keywords: 'mirror symmetry quad kaleidoscope',
        onSelect: () => updateConfigWithHistory(cycleMirrorMode(config), true),
      },
      {
        id: 'pro-stage-cycle-letterbox',
        label: 'Stage: Cycle Cinema Letterbox Matte (Off / 1.85 / 2.35)',
        category: 'Stage',
        keywords: 'letterbox cinema bars anamorphic 2.35',
        onSelect: () => updateConfigWithHistory(cycleLetterboxMode(config), true),
      },
      {
        id: 'pro-stage-cycle-transition',
        label: 'Stage: Cycle Template Transition Style',
        category: 'Stage',
        keywords: 'transition fade zoom slide template',
        onSelect: () => updateConfigWithHistory(cycleTemplateTransition(config), true),
      },
      {
        id: 'pro-stage-match-lyric-contrast',
        label: 'Stage: Auto-Optimize Lyric Weight & Shadow Contrast',
        category: 'Stage',
        keywords: 'contrast accessibility readable shadow lyrics',
        onSelect: () => {
          updateConfigWithHistory(matchLyricsToVisualizerContrast(config, currentPal), true);
          showTemporaryProjectFeedback('ok', 'Optimized lyric contrast');
        },
      }
    );

    // ── Lyrics Pro Batch & Subtitle Exports (9 commands) ─────────────────────
    items.push(
      {
        id: 'pro-lyrics-censor',
        label: 'Lyrics: Radio-Clean / Censor Explicit Words',
        category: 'Lyrics',
        keywords: 'censor clean explicit profanity radio edit',
        onSelect: () => {
          const res = censorExplicitLyrics(cues);
          updateCuesWithHistory(res.cues);
          showTemporaryProjectFeedback(
            'ok',
            res.censoredCount > 0 ? `Censored ${res.censoredCount} explicit word(s)` : 'Lyrics already radio-clean'
          );
        },
      },
      {
        id: 'pro-lyrics-strip-punct',
        label: 'Lyrics: Strip Punctuation From All Cues',
        category: 'Lyrics',
        keywords: 'strip remove punctuation clean minimal',
        onSelect: () => {
          updateCuesWithHistory(stripPunctuationFromCues(cues));
          showTemporaryProjectFeedback('ok', 'Stripped punctuation from lyrics');
        },
      },
      {
        id: 'pro-lyrics-wrap-6',
        label: 'Lyrics: Wrap Long Lines at 6 Words',
        category: 'Lyrics',
        keywords: 'wrap line breaks words formatting',
        onSelect: () => {
          updateCuesWithHistory(addLineBreaksEveryNWords(cues, 6));
          showTemporaryProjectFeedback('ok', 'Wrapped lyrics at 6 words per line');
        },
      },
      {
        id: 'pro-lyrics-quantize-eighth',
        label: 'Lyrics: Quantize Cues to 1/8 Beat Grid',
        category: 'Lyrics',
        keywords: 'quantize beat grid sync rhythm tempo',
        onSelect: () => {
          updateCuesWithHistory(quantizeCuesToSubdivision(cues, effectiveBpmNow, 2));
          showTemporaryProjectFeedback('ok', `Quantized cues to 1/8 beat (${Math.round(effectiveBpmNow)} BPM)`);
        },
      },
      {
        id: 'pro-lyrics-close-gaps',
        label: 'Lyrics: Close Tiny Gaps Under 0.35s',
        category: 'Lyrics',
        keywords: 'close gaps smooth continuous subtitles',
        onSelect: () => {
          updateCuesWithHistory(closeTinyCueGaps(cues, 0.35));
          showTemporaryProjectFeedback('ok', 'Closed micro-gaps under 0.35s');
        },
      },
      {
        id: 'pro-lyrics-lead-in',
        label: 'Lyrics: Insert +1.0s Intro Lead-In Shift',
        category: 'Lyrics',
        keywords: 'lead in delay shift offset intro',
        onSelect: () => {
          updateCuesWithHistory(insertLeadInGap(cues, 1.0));
          showTemporaryProjectFeedback('ok', 'Inserted +1.0s lyric lead-in');
        },
      },
      {
        id: 'pro-lyrics-distribute',
        label: 'Lyrics: Distribute Cues Evenly Across Track',
        category: 'Lyrics',
        keywords: 'distribute spread evenly timing',
        onSelect: () => {
          updateCuesWithHistory(distributeCuesEvenly(cues, 0, duration > 0 ? duration : 30));
          showTemporaryProjectFeedback('ok', 'Distributed cues evenly across track');
        },
      },
      {
        id: 'pro-lyrics-reverse',
        label: 'Lyrics: Reverse Cue Text Order',
        category: 'Lyrics',
        keywords: 'reverse flip order lyrics',
        onSelect: () => {
          updateCuesWithHistory(reverseCueOrder(cues));
          showTemporaryProjectFeedback('ok', 'Reversed lyric cue text order');
        },
      },
      {
        id: 'pro-lyrics-export-ass',
        label: 'Lyrics: Download SubStation Alpha (.ASS)',
        category: 'Lyrics',
        keywords: 'export download ass subtitle broadcast',
        onSelect: () => {
          const content = formatAssSubtitles(cues, { title: config.trackTitle });
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(config.trackTitle || 'trgvc-lyrics').replace(/\s+/g, '_')}.ass`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showTemporaryProjectFeedback('ok', 'Downloaded SubStation Alpha (.ass)');
        },
      },
      {
        id: 'pro-lyrics-export-csv',
        label: 'Lyrics: Download Spreadsheet (.CSV)',
        category: 'Lyrics',
        keywords: 'export download csv spreadsheet lyrics',
        onSelect: () => {
          const content = formatCsvLyrics(cues);
          const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(config.trackTitle || 'trgvc-lyrics').replace(/\s+/g, '_')}.csv`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showTemporaryProjectFeedback('ok', 'Downloaded Lyrics (.csv)');
        },
      }
    );

    // ── Timeline, Auto-Structure Markers & EDL Exports (7 commands) ──────────
    items.push(
      {
        id: 'pro-tl-auto-structure',
        label: 'Timeline: Auto-Detect Song Structure Markers (Drops/Build/Outro)',
        category: 'Timeline',
        keywords: 'auto detect drop build chorus structure markers energy',
        onSelect: () => {
          const next = estimateTrackStructureMarkers(timelinePeaks, duration > 0 ? duration : 60, effectiveBpmNow);
          setTimelineMarkers(next);
          showTemporaryProjectFeedback('ok', `Auto-detected ${next.length} structure markers`);
        },
      },
      {
        id: 'pro-tl-bar-markers',
        label: 'Timeline: Generate Markers Every 8 Bars',
        category: 'Timeline',
        keywords: 'bars grid markers beat 8 bars',
        onSelect: () => {
          const next = generateBarMarkers(effectiveBpmNow, duration > 0 ? duration : 60, 8);
          setTimelineMarkers(next);
          showTemporaryProjectFeedback('ok', `Generated ${next.length} bar markers`);
        },
      },
      {
        id: 'pro-tl-lyric-markers',
        label: 'Timeline: Generate Chapter Markers From Lyrics',
        category: 'Timeline',
        keywords: 'lyrics markers chapters timeline',
        onSelect: () => {
          const next = generateMarkersFromLyrics(cues, 10);
          setTimelineMarkers(next);
          showTemporaryProjectFeedback('ok', `Created ${next.length} markers from lyrics`);
        },
      },
      {
        id: 'pro-tl-dedupe-markers',
        label: 'Timeline: Deduplicate Nearby Markers (<2s)',
        category: 'Timeline',
        keywords: 'deduplicate clean markers',
        onSelect: () => {
          setTimelineMarkers((prev) => deduplicateMarkers(prev, 2.0));
          showTemporaryProjectFeedback('ok', 'Deduplicated nearby markers');
        },
      },
      {
        id: 'pro-tl-shift-markers',
        label: 'Timeline: Shift All Markers +0.5s',
        category: 'Timeline',
        keywords: 'shift offset nudge markers',
        onSelect: () => {
          setTimelineMarkers((prev) => shiftAllMarkers(prev, 0.5, duration > 0 ? duration : 60));
          showTemporaryProjectFeedback('ok', 'Shifted all markers +0.5s');
        },
      },
      {
        id: 'pro-tl-export-edl',
        label: 'Timeline: Export CMX 3600 .EDL (NLE Interchange)',
        category: 'Timeline',
        keywords: 'edl davinci resolve nle export markers',
        onSelect: () => {
          const content = exportMarkersAsEdl(timelineMarkers, config.trackTitle || 'TRGVC_STUDIO', config.exportFps);
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(config.trackTitle || 'trgvc-cut').replace(/\s+/g, '_')}.edl`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showTemporaryProjectFeedback('ok', 'Downloaded CMX 3600 .EDL');
        },
      },
      {
        id: 'pro-tl-export-audacity',
        label: 'Timeline: Export Audacity Labels (.TXT)',
        category: 'Timeline',
        keywords: 'audacity labels markers txt export',
        onSelect: () => {
          const content = exportMarkersAsAudacityLabels(timelineMarkers);
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(config.trackTitle || 'trgvc-labels').replace(/\s+/g, '_')}_audacity.txt`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showTemporaryProjectFeedback('ok', 'Downloaded Audacity Labels (.txt)');
        },
      }
    );

    return items;
  }, [
    isPlaying,
    isCinemaMode,
    safeAreaMode,
    stageGridMode,
    stageZoomPct,
    stageMirrorX,
    studioTheme,
    abSlots.active,
    config,
    cues,
    timelineMarkers,
    timelinePeaks,
    currentTime,
    duration,
    estimatedBpm,
    detectedKey,
    fileName,
    resolvedTrim.startSec,
    handleTogglePlay,
    handleRemixLook,
    handleCaptureSnapshot,
    handleToggleCinemaMode,
    handleCycleSafeAreaMode,
    handleSwitchABSlot,
    handleUndo,
    handleRedo,
    handleSeek,
    handleJumpToSection,
    updateConfigWithHistory,
    updateCuesWithHistory,
    showTemporaryProjectFeedback,
    openAiStudioOnTab,
    firebaseUser,
    signInWithGoogle,
    handleApplyRhythmCorrection,
  ]);

  const activeTemplateId = resolveActiveVisualizerTemplate(
    config.template,
    config.visualizerChanges.autoChangeMode,
    currentTime,
    config.bpmOverride ?? estimatedBpm,
    config.beatPhaseOffsetMs
  );
  const activeTemplate =
    VISUALIZER_TEMPLATES.find((t) => t.id === activeTemplateId) ?? VISUALIZER_TEMPLATES[0];
  const stageTemplateLabel =
    config.visualizerChanges.autoChangeMode === 'off'
      ? activeTemplate.name
      : `${activeTemplate.name} · Auto`;
  const activePalette = resolveActivePalette(config);

  const isInspectorVisible = isDesktop ? showInspector : mobilePane === 'customize';
  const isLyricsVisible = isDesktop ? showLyricsPanel : mobilePane === 'lyrics';
  const leftPanelVariants = createPanelContainerVariants('left', prefersReducedMotion);
  const rightPanelVariants = createPanelContainerVariants('right', prefersReducedMotion);

  const batchExport = useBatchExportQueue({
    backgroundImage: bgImageEl,
    defaultArtistName: config.artistName || 'TRGVC',
    onNotify: (msg) => showTemporaryProjectFeedback('ok', msg),
  });

  const [photoStudioStill, setPhotoStudioStill] = useState<{
    id: string;
    imageDataUrl: string;
    filename: string;
    width: number;
    height: number;
  } | null>(null);
  const lastEditingSectionRef = useRef<'audio' | 'video' | 'picture' | 'ai'>('video');

  const handleSelectStudioSection = useCallback((section: StudioPrimarySection) => {
    if (section !== 'export') {
      lastEditingSectionRef.current = section;
    }
    setShowHomeLauncher(false);
    setActiveSection(section);
    setIsVideoEditorOpen(false);
    setIsAiStudioOpen(false);
    setIsExportOpen(false);
  }, [setActiveSection, setIsAiStudioOpen, setIsExportOpen, setIsVideoEditorOpen, setShowHomeLauncher]);

  const [audioInitialMenu, setAudioInitialMenu] = useState<'mastering' | 'album'>('mastering');
  const [audioInitialMenuRequestKey, setAudioInitialMenuRequestKey] = useState<number>(0);

  const handleLaunchFromHome = useCallback(
    (target: StudioLaunchTarget) => {
      if (target.section !== 'export') {
        lastEditingSectionRef.current = target.section;
      }
      setShowHomeLauncher(false);
      setActiveSection(target.section);
      if (target.section === 'audio') {
        setAudioInitialMenu(target.initialMenu ?? 'mastering');
        setAudioInitialMenuRequestKey((k) => k + 1);
      } else if (target.section === 'video') {
        setVideoSubMode(target.videoSubMode);
        if (target.aspectRatio) {
          setConfig((prev) => ({ ...prev, aspectRatio: target.aspectRatio! }));
        }
      }
      setIsVideoEditorOpen(false);
      setIsAiStudioOpen(false);
      setIsExportOpen(false);
    },
    [setActiveSection, setConfig, setIsAiStudioOpen, setIsExportOpen, setIsVideoEditorOpen, setShowHomeLauncher, setVideoSubMode]
  );

  const handleSendVideoFrameToPhotoStudio = useCallback(
    (dataUrl: string, name: string) => {
      setPictureImportPayload({ id: `vid-${Date.now()}`, dataUrl, name });
      setShowHomeLauncher(false);
      setActiveSection('picture');
      showTemporaryProjectFeedback('ok', `Opened "${name}" in Photo Studio`);
    },
    [setActiveSection, setPictureImportPayload, setShowHomeLauncher, showTemporaryProjectFeedback]
  );

  const renderSharedLyricsPanel = () => (
    <LyricsPanel
      cues={cues}
      currentTime={currentTime}
      duration={duration}
      isPlaying={isPlaying}
      palettePrimary={activePalette.primary}
      paletteSecondary={activePalette.secondary}
      pulseIntensity={config.pulseIntensity}
      subscribeBeatMetrics={subscribeBeatMetrics}
      isTranscribing={isTranscribing}
      transcriptionError={transcriptionError}
      onDismissTranscriptionError={() => setTranscriptionError(null)}
      transcriptionMeta={transcriptionMeta}
      hasAudio={Boolean(audioBlob)}
      isDemoTrack={isDemoTrack}
      canResetLyrics={
        isDemoTrack
          ? JSON.stringify(cues) !== JSON.stringify(DEMO_LYRICS)
          : cues.length > 0
      }
      trimmedWindowLabel={
        resolvedTrim.isTrimmed
          ? `${formatTimecode(resolvedTrim.startSec)} – ${formatTimecode(resolvedTrim.endSec)}`
          : null
      }
      revealTick={lyricsRevealTick}
      autoSyncAnalysis={lyricAutoSyncAnalysis}
      isAutoSyncSuggestionDismissed={
        Boolean(autoSyncSignature) && autoSyncSignature === dismissedAutoSyncSig
      }
      autoShiftOnDiverge={autoShiftOnDiverge}
      autoSyncBanner={autoSyncBanner}
      onToggleAutoShiftOnDiverge={() => setAutoShiftOnDiverge((v) => !v)}
      onApplyBestFitAutoSync={handleApplyBestFitAutoSync}
      onDismissAutoSyncSuggestion={() => {
        if (autoSyncSignature) setDismissedAutoSyncSig(autoSyncSignature);
      }}
      onUndoAutoSync={handleUndoAutoSync}
      onDismissAutoSyncBanner={() => setAutoSyncBanner(null)}
      snapToGrid={lyricSnapToGrid}
      gridDivision={lyricGridDivision}
      beatBpm={effectiveBeatGridBpm}
      beatOriginSec={effectiveBeatGridOriginSec}
      beatPhaseOffsetMs={config.beatPhaseOffsetMs}
      onToggleSnapToGrid={() => setLyricSnapToGrid((v) => !v)}
      onChangeGridDivision={setLyricGridDivision}
      onSnapAllToGrid={handleSnapAllCuesToGrid}
      onAutoGenerateLyrics={handleAutoGenerateLyrics}
      onUpdateCues={updateCuesWithHistory}
      onResetLyrics={handleResetLyrics}
      onSeek={handleSeek}
      rhythmCorrectionPlan={rhythmCorrectionPlan}
      rhythmCorrectionOptions={rhythmCorrectionOptions}
      autoRhythmCorrect={autoRhythmCorrect}
      canUndoRhythmCorrection={Boolean(rhythmCorrectionUndo?.prevCues)}
      rhythmCorrectionAppliedSummary={rhythmCorrectionUndo?.summary ?? null}
      onChangeRhythmCorrectionOptions={handleChangeRhythmCorrectionOptions}
      onToggleAutoRhythmCorrect={() => {
        lastAutoCorrectedSigRef.current = null;
        setAutoRhythmCorrect((v) => !v);
      }}
      onApplyRhythmCorrection={handleApplyRhythmCorrection}
      onUndoRhythmCorrection={handleUndoRhythmCorrection}
    />
  );

  const isVideoVisualizerVisible =
    !showHomeLauncher && activeSection === 'video' && videoSubMode === 'visualizer';

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="top"
        data-playing={isPlaying ? 'true' : 'false'}
        data-template={config.template}
        data-studio-theme={studioTheme}
        data-surface-theme={surfaceTheme}
        data-palette-id={activeStudioBackdropPalette.id}
        data-palette-source={backdropPaletteSource}
        data-palette-bg={studioPaletteCssVars['--studio-palette-bg']}
        data-gpu-profile={config.gpuPerformanceProfile ?? 'balanced'}
        className={`h-screen flex flex-col bg-[var(--studio-bg)] text-[var(--studio-ink)] studio-palette-bg-transition overflow-hidden ${
          studioTheme === 'light' ? 'studio-light' : ''
        }`}
      >
        {/* Hidden audio element driving Web Audio AnalyserNode */}
        <audio
          ref={audioRef}
          src={audioUrl || undefined}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
            e.currentTarget.playbackRate = playbackRate;
          }}
          onTimeUpdate={(e) => {
            const activeTrim = resolvedTrimRef.current;
            const activeAb = abLoopRef.current;
            const t = e.currentTarget.currentTime;
            if (
              isPlayingRef.current &&
              isABLoopActive(activeAb) &&
              activeAb.startSec !== null &&
              activeAb.endSec !== null &&
              t >= activeAb.endSec
            ) {
              e.currentTarget.currentTime = activeAb.startSec;
              setCurrentTime(activeAb.startSec);
              return;
            }
            if (isPlayingRef.current && activeTrim.endSec > 0 && t >= activeTrim.endSec) {
              if (isLoopingRef.current) {
                e.currentTarget.currentTime = activeTrim.startSec;
                setCurrentTime(activeTrim.startSec);
                return;
              }
              e.currentTarget.pause();
              e.currentTarget.currentTime = activeTrim.endSec;
              setCurrentTime(activeTrim.endSec);
              setIsPlaying(false);
              return;
            }
            setCurrentTime(t);
          }}
          onEnded={(e) => {
            if (isLoopingRef.current) {
              const activeTrim = resolvedTrimRef.current;
              e.currentTarget.currentTime = activeTrim.startSec;
              setCurrentTime(activeTrim.startSec);
              void e.currentTarget.play().catch(() => setIsPlaying(false));
              return;
            }
            setIsPlaying(false);
          }}
        />

        {/* Hidden global file pickers triggered by File menu even when Inspector is collapsed */}
        <input
          ref={globalAudioUploadRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
          className="sr-only"
          aria-label="Import audio track from File menu"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleUploadFile(file);
            e.currentTarget.value = '';
          }}
        />
        <input
          ref={globalBgUploadRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label="Import background image from File menu"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleUploadBackgroundImage(file);
            e.currentTarget.value = '';
          }}
        />

        {showHomeLauncher ? (
          <StudioHomeLauncher
            onLaunch={handleLaunchFromHome}
            onOpenProjectManager={() => {
              setSavedProjects(readSavedProjects());
              setIsProjectManagerOpen(true);
            }}
            onOpenAlbumBatch={() => setIsAlbumBatchOpen(true)}
            onOpenApiKeySettings={() => setIsApiKeySettingsOpen(true)}
            onToggleShortcuts={() => setIsShortcutsOpen((v) => !v)}
            onOpenOverviewGuide={() => window.__showTrgvcPromo?.()}
            studioTheme={studioTheme}
            onToggleStudioTheme={() =>
              handleSelectSurfaceTheme(studioTheme === 'dark' ? 'alabaster-daylight' : 'graphite-pro')
            }
            activeSurfaceTheme={surfaceTheme}
            onSelectSurfaceTheme={handleSelectSurfaceTheme}
            onOpenOmniHub={handleOpenOmniHub}
            savedProjectsCount={savedProjects.length}
            hasActiveAudio={Boolean(audioBlob)}
            activeTrackTitle={config.trackTitle || fileName || null}
            appVersion={autoUpdate.appVersion}
            updateAvailable={autoUpdate.serverUpdate.updateAvailable || autoUpdate.swUpdateReady}
            latestUpdateVersion={autoUpdate.serverUpdate.latestVersion}
            onOpenUpdateCenter={() => {
              setIsUpdateCenterOpen(true);
              void autoUpdate.checkForUpdates();
            }}
            onOpenAuthModal={openAuthModal}
            onOpenProductionNotes={() => setIsProductionNotesOpen(true)}
            onOpenStudioTools={() => setIsStudioToolsOpen(true)}
            onOpenHardwareOptimizer={() => setIsHardwareOptimizerOpen(true)}
            checklistCompletedCount={checklistProgress.completed}
            checklistTotalCount={checklistProgress.total}
            projectBpm={config.bpmOverride ?? estimatedBpm ?? 120}
          />
        ) : (
        <TopHeader
          activeSection={activeSection}
          videoSubMode={videoSubMode}
          onSelectSection={handleSelectStudioSection}
          onSelectVideoSubMode={setVideoSubMode}
          onReturnHome={() => setShowHomeLauncher(true)}
          activeMobilePane={mobilePane}
          onSelectMobilePane={handleSelectMobilePane}
          onJumpToSection={handleJumpToSection}
          onOpenExport={(initialMode = 'both') => {
            if (activeSection !== 'export') {
              lastEditingSectionRef.current = activeSection;
            }
            setIsShortcutsOpen(false);
            setIsWindowsInstallerOpen(false);
            setIsProjectManagerOpen(false);
            setExportInitialMode(initialMode);
            setShowHomeLauncher(false);
            setActiveSection('export');
          }}
          onOpenProjectManager={() => {
            setIsShortcutsOpen(false);
            setIsWindowsInstallerOpen(false);
            setIsExportOpen(false);
            setSavedProjects(readSavedProjects());
            setIsProjectManagerOpen(true);
          }}
          onOpenWindowsInstaller={() => {
            setIsShortcutsOpen(false);
            setIsExportOpen(false);
            setIsProjectManagerOpen(false);
            setIsWindowsInstallerOpen(true);
            void autoUpdate.checkForUpdates();
          }}
          onExportProjectJson={handleExportProjectJson}
          onImportProjectJson={(file) => {
            void handleImportProjectJson(file);
          }}
          onExportRenderSheet={() => {
            const md = buildProjectRenderSheet({
              config,
              cues,
              markers: timelineMarkers,
              fileName,
              durationSec: duration,
              estimatedBpm: config.bpmOverride ?? estimatedBpm,
              detectedKeyLabel: detectedKey ? `${detectedKey.tonic} ${detectedKey.mode}` : null,
            });
            const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${(config.trackTitle || 'trgvc').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-render-sheet.md`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            showTemporaryProjectFeedback('ok', 'Downloaded Studio Render Sheet (.md)');
          }}
          onNewProjectReset={handleNewProjectReset}
          onTriggerUploadAudio={() => globalAudioUploadRef.current?.click()}
          onTriggerUploadBackground={() => globalBgUploadRef.current?.click()}
          showInspector={showInspector}
          showLyricsPanel={showLyricsPanel}
          showBeatGuide={showBeatGuide}
          onToggleInspector={() => setShowInspector((v) => !v)}
          onToggleLyricsPanel={() => setShowLyricsPanel((v) => !v)}
          onToggleBeatGuide={() => setShowBeatGuide((v) => !v)}
          onToggleShortcuts={() => setIsShortcutsOpen((v) => !v)}
          activeProjectName={activeProjectName}
          projectSyncFeedback={projectSyncFeedback}
          hasAudio={Boolean(audioUrl)}
          canUndo={history.past.length > 0}
          canRedo={history.future.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onOpenOmniHub={handleOpenOmniHub}
          studioTheme={studioTheme}
          onToggleStudioTheme={() =>
            handleSelectSurfaceTheme(studioTheme === 'dark' ? 'alabaster-daylight' : 'graphite-pro')
          }
          activeSurfaceTheme={surfaceTheme}
          onSelectSurfaceTheme={handleSelectSurfaceTheme}
          gpuProfile={config.gpuPerformanceProfile ?? 'balanced'}
          onChangeGpuProfile={(gpuPerformanceProfile) => {
            setManualGpuProfileOverride(true);
            setIsHardwareAutoTuned(false);
            setConfig((prev) => ({ ...prev, gpuPerformanceProfile }));
            showTemporaryProjectFeedback('ok', `GPU Preview Profile: ${getGpuProfileSpec(gpuPerformanceProfile).label}`);
          }}
          onSelectWorkspaceLayout={(preset: WorkspaceLayoutPreset) => {
            const next = resolveWorkspaceLayoutPanels(preset);
            setShowInspector(next.showInspector);
            setShowLyricsPanel(next.showLyricsPanel);
          }}
          onOpenProTools={() => {
            setIsCommandPaletteOpen(false);
            setIsShortcutsOpen(false);
            setIsAiStudioOpen(false);
            setProToolsTab('mega400');
            setIsProToolsOpen(true);
          }}
          onOpenAiStudio={() => {
            setIsCommandPaletteOpen(false);
            setIsShortcutsOpen(false);
            setIsProToolsOpen(false);
            setActiveSection('ai');
          }}
          onOpenVideoEditor={() => {
            setIsCommandPaletteOpen(false);
            setIsShortcutsOpen(false);
            setIsProToolsOpen(false);
            setIsAlbumBatchOpen(false);
            setActiveSection('video');
          }}
          onOpenAlbumBatch={() => {
            setIsCommandPaletteOpen(false);
            setIsShortcutsOpen(false);
            setIsProToolsOpen(false);
            setIsAiStudioOpen(false);
            setIsVideoEditorOpen(false);
            setIsAlbumBatchOpen(true);
          }}
          onOpenApiKeySettings={() => setIsApiKeySettingsOpen(true)}
          onOpenUpdateCenter={() => {
            setIsUpdateCenterOpen(true);
            void autoUpdate.checkForUpdates();
          }}
          updateAvailable={autoUpdate.swUpdateReady || autoUpdate.serverUpdate.updateAvailable}
          latestUpdateVersion={
            autoUpdate.serverUpdate.updateAvailable
              ? autoUpdate.serverUpdate.latestVersion
              : undefined
          }
          onOpenAuthModal={openAuthModal}
          onOpenProductionNotes={() => setIsProductionNotesOpen(true)}
          onOpenStudioTools={() => setIsStudioToolsOpen(true)}
          onOpenHardwareOptimizer={() => setIsHardwareOptimizerOpen(true)}
          showPerformanceHud={showPerformanceHud}
          onTogglePerformanceHud={() => setShowPerformanceHud((v) => !v)}
        />
        )}

        {firebaseAuthError && !firebaseUser && !isAuthModalOpen && (
          <div
            role="alert"
            data-testid="auth-error-banner"
            className="px-3.5 py-2 bg-[#23191b] border-b border-amber-400/45 text-xs text-[#f6eee6] flex flex-wrap items-center justify-between gap-3 shrink-0"
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="font-semibold text-amber-200">
                Sign-In Issue
                {firebaseAuthErrorDetails?.code && firebaseAuthErrorDetails.code !== 'auth/unknown'
                  ? ` (${firebaseAuthErrorDetails.code})`
                  : ''}
              </div>
              <div className="text-[11px] text-[#e7dcd4] leading-snug">
                {firebaseAuthError}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {firebaseAuthErrorDetails?.code === 'auth/unauthorized-domain' &&
                typeof window !== 'undefined' &&
                window.location.hostname && (
                  <button
                    type="button"
                    data-testid="auth-copy-domain-btn"
                    onClick={() => {
                      const host = window.location.hostname;
                      void navigator.clipboard?.writeText(host);
                      showTemporaryProjectFeedback('ok', `Copied "${host}" to clipboard`);
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-[4px] bg-white/10 hover:bg-white/15 border border-white/15 text-white transition-colors"
                  >
                    Copy {window.location.hostname}
                  </button>
                )}
              {firebaseAuthErrorDetails?.consoleSettingsUrl && (
                <a
                  href={firebaseAuthErrorDetails.consoleSettingsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="auth-open-firebase-settings-link"
                  onClick={(e) => {
                    const bridge = getTrgvcDesktopBridge();
                    if (bridge && firebaseAuthErrorDetails.consoleSettingsUrl) {
                      e.preventDefault();
                      void bridge.openExternal(firebaseAuthErrorDetails.consoleSettingsUrl);
                    }
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-[4px] bg-white/10 hover:bg-white/15 border border-white/15 text-white transition-colors"
                >
                  Open Firebase Settings
                </a>
              )}
              <button
                type="button"
                data-testid="auth-open-modal-btn"
                onClick={() => openAuthModal('signin')}
                className="px-2.5 py-1 text-[11px] font-semibold rounded-[4px] bg-amber-400 hover:bg-amber-300 text-[#1b1407] transition-colors"
              >
                Email &amp; Sign-In Options
              </button>
              <button
                type="button"
                data-testid="auth-retry-popup-btn"
                disabled={firebaseAuthBusy}
                onClick={() => void signInWithGoogle()}
                className="px-2.5 py-1 text-[11px] font-medium rounded-[4px] bg-white/10 hover:bg-white/15 border border-white/15 text-white disabled:opacity-50 transition-colors"
              >
                {firebaseAuthBusy ? 'Signing in...' : 'Retry Google'}
              </button>
              {firebaseAuthErrorDetails?.canOfferRedirectFallback && (
                <button
                  type="button"
                  data-testid="auth-redirect-fallback-btn"
                  disabled={firebaseAuthBusy}
                  onClick={() => void signInWithGoogleRedirect()}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-[4px] bg-white/10 hover:bg-white/15 border border-white/15 text-white disabled:opacity-50 transition-colors"
                >
                  Use Redirect Sign-In
                </button>
              )}
              <button
                type="button"
                data-testid="auth-dismiss-error-btn"
                onClick={clearAuthError}
                className="px-2 py-1 text-[11px] font-medium rounded-[4px] text-[#cbbeb5] hover:text-white hover:bg-white/10 transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {recoveryBanner && (
          <div
            role="status"
            data-testid="crash-recovery-banner"
            className="px-3.5 py-2 bg-[#1c2330] border-b border-amber-500/40 text-xs text-[#e9eef6] flex items-center justify-between gap-3 shrink-0"
          >
            <span className="truncate">{recoveryBanner.message}</span>
            <button
              type="button"
              onClick={() => setRecoveryBanner(null)}
              className="px-2.5 py-0.5 text-[11px] font-medium rounded-[3px] bg-white/10 hover:bg-white/15 text-white shrink-0 transition-colors"
            >
              Dismiss
            </button>
          </div>
        )}

        <main
          className={`${
            showHomeLauncher ? 'hidden' : 'flex'
          } flex-1 flex-col md:flex-row min-h-0 overflow-hidden bg-[var(--studio-frame)] gap-[2px] p-[2px]`}
        >
          {/* Far-Left Docked Vertical Tool Rail */}
          <StudioToolRail
            activeSection={activeSection}
            videoSubMode={videoSubMode}
            onReturnHome={() => setShowHomeLauncher(true)}
            onSelectSection={handleSelectStudioSection}
            showInspector={showInspector}
            showLyricsPanel={showLyricsPanel}
            showBeatGuide={showBeatGuide}
            safeAreaMode={safeAreaMode}
            isCinemaMode={isCinemaMode}
            onFocusVisuals={() => {
              setActiveSection('video');
              setVideoSubMode('visualizer');
              setIsCinemaMode(false);
              setShowInspector(true);
              handleJumpToSection('section-templates', 'customize');
            }}
            onFocusLyrics={() => {
              setActiveSection('video');
              setVideoSubMode('visualizer');
              setIsCinemaMode(false);
              setShowLyricsPanel(true);
              handleJumpToSection('section-lyrics', 'lyrics');
            }}
            onToggleInspector={() => setShowInspector((v) => !v)}
            onToggleLyricsPanel={() => setShowLyricsPanel((v) => !v)}
            onToggleBeatGuide={() => setShowBeatGuide((prev) => !prev)}
            onCycleSafeAreaMode={handleCycleSafeAreaMode}
            onRemixLook={handleRemixLook}
            onCaptureSnapshot={handleCaptureSnapshot}
            onToggleCinemaMode={handleToggleCinemaMode}
            onOpenAiStudio={() => handleSelectStudioSection('ai')}
            onOpenVideoEditor={() => {
              handleSelectStudioSection('video');
              setVideoSubMode('editor');
            }}
            onOpenAlbumBatch={() => {
              setIsCommandPaletteOpen(false);
              setIsShortcutsOpen(false);
              setIsProToolsOpen(false);
              setIsAiStudioOpen(false);
              setIsVideoEditorOpen(false);
              setIsAlbumBatchOpen(true);
            }}
            onOpenProTools={() => {
              setIsCommandPaletteOpen(false);
              setIsShortcutsOpen(false);
              setIsAiStudioOpen(false);
              setProToolsTab('mega400');
              setIsProToolsOpen(true);
            }}
            onOpenWindowsInstaller={() => {
              setIsShortcutsOpen(false);
              setIsExportOpen(false);
              setIsProjectManagerOpen(false);
              setIsWindowsInstallerOpen(true);
              void autoUpdate.checkForUpdates();
            }}
            onToggleShortcuts={() => setIsShortcutsOpen((v) => !v)}
          />

          {/* 1. DEDICATED AUDIO STUDIO (Mastering, Trim, Spectrum & Full-Song Lyrics — no visualizer clutter) */}
          {!showHomeLauncher && activeSection === 'audio' && (
            <div className="flex-1 min-w-0 min-h-0 flex">
              <AudioMasteringWorkspace
                initialMenuSection={audioInitialMenu}
                initialMenuRequestKey={audioInitialMenuRequestKey}
                config={config}
                hasAudio={Boolean(audioBlob)}
                hasLyrics={cues.length > 0}
                fileName={fileName}
                duration={duration}
                currentTime={currentTime}
                isPlaying={isPlaying}
                isMuted={isMuted}
                isLooping={isLooping}
                playbackRate={playbackRate}
                bpm={effectiveBeatGridBpm}
                keyLabel={detectedKey ? `${detectedKey.tonic} ${detectedKey.mode}` : null}
                fullTrackPeaks={fullTrackPeaks}
                decodedAudio={decodedAudio}
                resolvedTrim={resolvedTrim}
                palettePrimary={activePalette.primary}
                paletteSecondary={activePalette.secondary}
                subscribeFrequencyData={subscribeFrequencyData}
                subscribeBeatMetrics={subscribeBeatMetrics}
                onUpdateConfig={(patch) => updateConfigWithHistory(patch)}
                onTriggerUploadAudio={() => globalAudioUploadRef.current?.click()}
                onLoadDemoAudio={() => {
                  const wavBytes = createDemoStudioAudioWavBytes(10, 22050);
                  const demoFile = new File(
                    [wavBytes.buffer as ArrayBuffer],
                    'TRGVC-Studio-Demo-120BPM.wav',
                    { type: 'audio/wav' }
                  );
                  void handleUploadFile(demoFile);
                }}
                onLoadAudioFileToMastering={(file) => {
                  void handleUploadFile(file);
                }}
                onTogglePlay={() => void handleTogglePlay()}
                onSeek={handleSeek}
                onToggleMute={handleToggleMute}
                onToggleLoop={handleToggleLoop}
                onChangePlaybackRate={setPlaybackRate}
                onOpenAudioExport={() => {
                  lastEditingSectionRef.current = 'audio';
                  setExportInitialMode('audio-only');
                  setPendingVideoExportJob(null);
                  setPhotoStudioStill(null);
                  setActiveSection('export');
                }}
                onOpenAlbumBatch={() => setIsAlbumBatchOpen(true)}
                onSendToVideoVisualizer={() => {
                  setActiveSection('video');
                  setVideoSubMode('visualizer');
                }}
                lyricsPanelSlot={renderSharedLyricsPanel()}
              />
            </div>
          )}

          {/* 2. UNIFIED VIDEO STUDIO (Sub-mode Switcher: Multi-Track Video Editor | Song & Visualizer) */}
          <div
            className={`${
              !showHomeLauncher && activeSection === 'video' ? 'flex' : 'hidden'
            } flex-1 min-w-0 min-h-0 flex-col gap-[2px]`}
          >
            {/* Clean Video Sub-Mode Switcher Strip */}
            <div
              data-testid="video-studio-submode-bar"
              className="h-9 px-3 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between gap-3 shrink-0 select-none"
            >
              <div className="inline-flex items-center gap-1 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-0.5">
                <button
                  type="button"
                  data-testid="video-submode-editor-btn"
                  aria-pressed={videoSubMode === 'editor'}
                  onClick={() => setVideoSubMode('editor')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                    videoSubMode === 'editor'
                      ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] shadow-sm'
                      : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  <Clapperboard
                    className={`w-3.5 h-3.5 ${
                      videoSubMode === 'editor'
                        ? 'text-[var(--studio-accent-strong)]'
                        : 'text-[var(--studio-ink-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>Video Editor</span>
                </button>
                <button
                  type="button"
                  data-testid="video-submode-visualizer-btn"
                  aria-pressed={videoSubMode === 'visualizer'}
                  onClick={() => setVideoSubMode('visualizer')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                    videoSubMode === 'visualizer'
                      ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] shadow-sm'
                      : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  <Sparkles
                    className={`w-3.5 h-3.5 ${
                      videoSubMode === 'visualizer'
                        ? 'text-[var(--studio-accent-strong)]'
                        : 'text-[var(--studio-ink-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>Song &amp; Visualizer</span>
                </button>
              </div>

              <span className="hidden sm:inline text-[11px] text-[var(--studio-ink-muted)] truncate">
                {videoSubMode === 'editor'
                  ? 'Multi-Track Timeline · Chroma Key · Motion Keyframes · Scopes · Audio Mix'
                  : 'Beat-Reactive Music Video Stage · Synced Lyrics · Camera & Lighting FX'}
              </span>
            </div>

            {/* 2A. Multi-Track Video Editor NLE (kept mounted once opened so timeline edits persist across tab switches) */}
            {(hasMountedVideoEditor || isVideoEditorVisible) && (
              <div
                className={
                  isVideoEditorVisible ? 'flex-1 min-w-0 min-h-0 flex' : 'hidden'
                }
              >
                <Suspense fallback={null}>
                  <VideoEditorModal
                    isOpen={isVideoEditorVisible}
                    mode="docked"
                    onClose={() => setShowHomeLauncher(true)}
                    studioAudioBlob={audioBlob}
                    studioTrackTitle={config.trackTitle}
                    onSyncActiveSequenceJob={(nextJob) => {
                      setActiveVideoSequenceJob(nextJob);
                      setPendingVideoExportJob((prev) =>
                        prev && prev.id.startsWith('direct-video-') ? prev : null
                      );
                    }}
                    onSendToExportMediaStudio={(job) => {
                      lastEditingSectionRef.current = 'video';
                      setPhotoStudioStill(null);
                      setActiveVideoSequenceJob(job);
                      setPendingVideoExportJob(job);
                      setActiveSection('export');
                    }}
                    onSendFrameToPhotoStudio={handleSendVideoFrameToPhotoStudio}
                    onNotify={(msg) => showTemporaryProjectFeedback('ok', msg)}
                  />
                </Suspense>
              </div>
            )}

            {/* 2B. Song & Visualizer Studio Panes (kept mounted & hidden when inactive so canvas/playback refs never drop) */}
            <div
              className={`${
                isVideoVisualizerVisible ? 'flex' : 'hidden'
              } flex-1 min-w-0 min-h-0 flex-col md:flex-row`}
            >
              {/* Left Studio Inspector */}
              <AnimatePresence initial={false}>
                {isInspectorVisible && (
                  <motion.div
                    key="inspector-pane"
                    data-testid="visualizer-inspector-pane"
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    variants={leftPanelVariants}
                    style={{ '--viz-left-px': `${visualizerLeftPx}px` } as React.CSSProperties}
                    className="flex min-h-0 w-full md:w-[var(--viz-left-px)] shrink-0"
                  >
                    <InspectorSidebar
                      config={config}
                      duration={duration}
                      fullTrackPeaks={fullTrackPeaks}
                      suggestedBpm={suggestedBpm}
                      effectiveBpm={config.bpmOverride ?? estimatedBpm}
                      detectedKey={detectedKey}
                      currentTime={currentTime}
                      isPlaying={isPlaying}
                      palettePrimary={activePalette.primary}
                      paletteSecondary={activePalette.secondary}
                      subscribeFrequencyData={subscribeFrequencyData}
                      subscribeBeatMetrics={subscribeBeatMetrics}
                      cuesCount={cues.length}
                      requestedExpand={requestedExpand}
                      onUpdateConfig={(patch) => updateConfigWithHistory(patch)}
                      onPreviewTemplateTransition={handlePreviewTemplateTransition}
                      onUploadFile={handleUploadFile}
                      onLoadDemo={handleLoadDemo}
                      fileName={fileName}
                      isDemoTrack={isDemoTrack}
                      backgroundImageUrl={bgImageUrl}
                      backgroundImageName={bgImageName}
                      backgroundImageDimensions={bgImageDimensions}
                      backgroundImageError={bgImageError}
                      isSyncingAlbumArt={isSyncingAlbumArt}
                      onUploadBackgroundImage={handleUploadBackgroundImage}
                      onRemoveBackgroundImage={handleRemoveBackgroundImage}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {isInspectorVisible && (
                <PanelResizeHandle
                  orientation="vertical"
                  ariaLabel="Resize visualizer effect controls width"
                  testId="visualizer-resize-left"
                  valueNow={visualizerLeftPx}
                  valueMin={240}
                  valueMax={560}
                  onDragStart={() => {
                    vizLeftDragStartRef.current = visualizerLeftPx;
                  }}
                  onDragDelta={(deltaPx) => {
                    setVisualizerLeftPx(
                      applyPaneDelta(vizLeftDragStartRef.current, deltaPx, 1, 240, 560)
                    );
                  }}
                  onReset={() => setVisualizerLeftPx(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerLeftPx)}
                  onKeyboardStep={(stepPx) =>
                    setVisualizerLeftPx((prev) => applyPaneDelta(prev, stepPx, 1, 240, 560))
                  }
                  className="hidden md:flex"
                />
              )}

              {/* Center Canvas Visualizer Stage (always mounted so canvas/playback refs never drop) */}
              <div className={`${mobilePane === 'stage' ? 'flex' : 'hidden'} md:flex flex-1 min-w-0 min-h-0`}>
                <StagePreview
                  canvasRef={canvasRef}
                  aspectRatio={config.aspectRatio}
                  exportResolution={config.exportResolution}
                  exportFps={config.exportFps}
                  isPlaying={isPlaying}
                  currentTime={Math.max(0, currentTime - resolvedTrim.startSec)}
                  rawCurrentTime={currentTime}
                  duration={resolvedTrim.trimmedDuration}
                  totalDuration={duration}
                  estimatedBpm={effectiveBeatGridBpm}
                  detectedKey={detectedKey}
                  beatOriginSec={effectiveBeatGridOriginSec}
                  isManualBpm={config.bpmOverride !== null}
                  beatPhaseOffsetMs={config.beatPhaseOffsetMs}
                  onChangeBeatPhaseOffset={(beatPhaseOffsetMs) =>
                    setConfig((prev) => ({ ...prev, beatPhaseOffsetMs }))
                  }
                  lyricSnapToGrid={lyricSnapToGrid}
                  onToggleLyricSnapToGrid={() => setLyricSnapToGrid((v) => !v)}
                  lyricGridDivision={lyricGridDivision}
                  subscribeBeatMetrics={subscribeBeatMetrics}
                  isMuted={isMuted}
                  isLooping={isLooping}
                  playbackRate={playbackRate}
                  onChangePlaybackRate={setPlaybackRate}
                  onToggleLoop={handleToggleLoop}
                  showBeatGuide={showBeatGuide}
                  onToggleBeatGuide={() => setShowBeatGuide((prev) => !prev)}
                  hasAudio={Boolean(audioBlob)}
                  onTriggerUploadAudio={() => globalAudioUploadRef.current?.click()}
                  onDropAudioFile={handleUploadFile}
                  onDropBackgroundImage={handleUploadBackgroundImage}
                  waveformPeaks={timelinePeaks}
                  audioTrim={config.audioTrim}
                  onChangeAudioTrim={(audioTrim) =>
                    setConfig((prev) => ({ ...prev, audioTrim }))
                  }
                  cues={cues}
                  onUpdateCues={setCues}
                  timelineMarkers={timelineMarkers}
                  onUpdateTimelineMarkers={setTimelineMarkers}
                  templateName={stageTemplateLabel}
                  activeTemplateId={activeTemplateId}
                  visualizerOffset={config.visualizerOffset}
                  onChangeVisualizerOffset={(visualizerOffset) =>
                    setConfig((prev) => ({ ...prev, visualizerOffset }))
                  }
                  visualizerScale={config.visualizerChanges.scale}
                  onChangeVisualizerScale={(scale) =>
                    setConfig((prev) => ({
                      ...prev,
                      visualizerChanges: {
                        ...normalizeVisualizerChanges(prev.visualizerChanges),
                        scale: clampVisualizerScale(scale),
                      },
                    }))
                  }
                  showLyrics={config.showLyrics}
                  lyricPosition={config.lyricPosition}
                  lyricOffset={config.lyricOffset}
                  onChangeLyricLocation={({ lyricPosition, lyricOffset }) =>
                    setConfig((prev) => ({ ...prev, lyricPosition, lyricOffset }))
                  }
                  showInspector={showInspector}
                  showLyricsPanel={showLyricsPanel}
                  isShortcutsOpen={isShortcutsOpen}
                  onToggleShortcuts={() => setIsShortcutsOpen((v) => !v)}
                  onCloseShortcuts={() => setIsShortcutsOpen(false)}
                  onToggleInspector={() => setShowInspector((v) => !v)}
                  onToggleLyricsPanel={() => setShowLyricsPanel((v) => !v)}
                  onTogglePlay={handleTogglePlay}
                  onSeek={handleSeek}
                  onToggleMute={handleToggleMute}
                  abActiveSlot={abSlots.active}
                  onSwitchABSlot={handleSwitchABSlot}
                  onRemixLook={handleRemixLook}
                  onCaptureSnapshot={handleCaptureSnapshot}
                  isCinemaMode={isCinemaMode}
                  onToggleCinemaMode={handleToggleCinemaMode}
                  safeAreaMode={safeAreaMode}
                  onCycleSafeAreaMode={handleCycleSafeAreaMode}
                  stageGridMode={stageGridMode}
                  stageZoomPct={stageZoomPct}
                  stageMirrorX={stageMirrorX}
                  abLoop={abLoop}
                  onChangeABLoop={setAbLoop}
                  detectedBeatPeaks={waveformBeatDetection.beatPeaks}
                />
              </div>

              {/* Right Synced Lyrics Panel (mounted only when visualizer is active so testids never duplicate Audio Studio) */}
              {isVideoVisualizerVisible && isLyricsVisible && (
                <PanelResizeHandle
                  orientation="vertical"
                  ariaLabel="Resize synced lyrics panel width"
                  testId="visualizer-resize-right"
                  valueNow={visualizerRightPx}
                  valueMin={240}
                  valueMax={560}
                  onDragStart={() => {
                    vizRightDragStartRef.current = visualizerRightPx;
                  }}
                  onDragDelta={(deltaPx) => {
                    setVisualizerRightPx(
                      applyPaneDelta(vizRightDragStartRef.current, deltaPx, -1, 240, 560)
                    );
                  }}
                  onReset={() =>
                    setVisualizerRightPx(DEFAULT_STUDIO_PANEL_LAYOUT.visualizerRightPx)
                  }
                  onKeyboardStep={(stepPx) =>
                    setVisualizerRightPx((prev) => applyPaneDelta(prev, stepPx, -1, 240, 560))
                  }
                  className="hidden md:flex"
                />
              )}
              <AnimatePresence initial={false}>
                {isVideoVisualizerVisible && isLyricsVisible && (
                  <motion.div
                    key="lyrics-pane"
                    data-testid="visualizer-lyrics-pane"
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    variants={rightPanelVariants}
                    style={{ '--viz-right-px': `${visualizerRightPx}px` } as React.CSSProperties}
                    className="flex min-h-0 w-full md:w-[var(--viz-right-px)] shrink-0"
                  >
                    {renderSharedLyricsPanel()}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* 3. DEDICATED PHOTO STUDIO */}
          {!showHomeLauncher && activeSection === 'picture' && (
            <div className="flex-1 min-w-0 min-h-0 flex">
              <Suspense fallback={null}>
                <PictureEditorWorkspace
                  externalImportedPhoto={pictureImportPayload}
                  onApplyToAudioStage={(file) => {
                    handleUploadBackgroundImage(file);
                    setActiveSection('video');
                    setVideoSubMode('visualizer');
                  }}
                  onSendToAiImageLab={(dataUrl, name) => {
                    setAiExternalEditImage({ id: `pic-${Date.now()}`, dataUrl, name });
                    setAiStudioTab('image');
                    setActiveSection('ai');
                  }}
                  onSendToExportStudio={(payload) => {
                    lastEditingSectionRef.current = 'picture';
                    setPendingVideoExportJob(null);
                    setPhotoStudioStill({ id: `photo-${Date.now()}`, ...payload });
                    setActiveSection('export');
                  }}
                  onNotify={(msg) => showTemporaryProjectFeedback('ok', msg)}
                />
              </Suspense>
            </div>
          )}

          {/* 4. DEDICATED AI CREATIVE LAB */}
          {!showHomeLauncher && activeSection === 'ai' && (
            <div className="flex-1 min-w-0 min-h-0 flex">
              <Suspense fallback={null}>
                <AIStudioSuiteModal
                  isOpen
                  mode="docked"
                  initialTab={aiStudioTab}
                  externalEditImage={aiExternalEditImage}
                  onClose={() => setShowHomeLauncher(true)}
                  currentTime={currentTime}
                  onInsertTranscriptAsLyrics={(newCues, replaceExisting) => {
                    const next = replaceExisting
                      ? newCues
                      : [...cuesRef.current, ...newCues].sort((a, b) => a.startTime - b.startTime);
                    updateCuesWithHistory(next);
                    setTranscriptionMeta(`${next.length} cues · Mic Transcribe`);
                  }}
                  onLoadGeneratedMusicToStage={(blob, title, lyricsText) => {
                    void loadBlobIntoStudio(blob, `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`, {
                      title,
                      artist: 'Lyria AI',
                      demo: false,
                    }).then(() => {
                      if (lyricsText && lyricsText.trim()) {
                        const lyricCues = transcriptTextToLyricCues(lyricsText, 0, durationRef.current || 30);
                        if (lyricCues.length > 0) {
                          setCues(lyricCues);
                          setTranscriptionMeta(`${lyricCues.length} lines · Lyria AI`);
                        }
                      }
                      setShowHomeLauncher(false);
                      setActiveSection('video');
                      setVideoSubMode('visualizer');
                      showTemporaryProjectFeedback('ok', `Loaded "${title}" into Video → Song & Visualizer`);
                    });
                  }}
                  onApplyBackgroundImage={(file) => {
                    handleUploadBackgroundImage(file);
                    setShowHomeLauncher(false);
                    setActiveSection('video');
                    setVideoSubMode('visualizer');
                  }}
                  onSendImageToPictureStudio={(dataUrl, name) => {
                    setPictureImportPayload({ id: `ai-${Date.now()}`, dataUrl, name });
                    setShowHomeLauncher(false);
                    setActiveSection('picture');
                  }}
                  onCaptureStageDataUrl={() => {
                    try {
                      return canvasRef.current ? canvasRef.current.toDataURL('image/png') : null;
                    } catch {
                      return null;
                    }
                  }}
                  onNotify={(msg) => showTemporaryProjectFeedback('ok', msg)}
                  onOpenApiKeySettings={() => setIsApiKeySettingsOpen(true)}
                />
              </Suspense>
            </div>
          )}
          {/* 5. ONE UNIFIED FULL-PAGE STUDIO EXPORT SECTION (Video · Visualizer · Audio · Photo Still) */}
          {!showHomeLauncher && activeSection === 'export' && (
            <ExportModal
              isOpen
              inlineMode
              initialStreamMode={exportInitialMode}
              activeStudioMode={
                lastEditingSectionRef.current === 'picture'
                  ? 'photo'
                  : lastEditingSectionRef.current === 'video'
                    ? videoSubMode === 'editor'
                      ? 'video'
                      : 'visualizer'
                    : lastEditingSectionRef.current
              }
              recoveredFromExportCrash={recoveredFromExportCrash}
              videoExportJob={pendingVideoExportJob ?? activeVideoSequenceJob}
              photoStudioStill={photoStudioStill}
              onClearVideoExportJob={() => setPendingVideoExportJob(null)}
              onOpenVideoEditor={() => {
                setShowHomeLauncher(false);
                setActiveSection('video');
                setVideoSubMode('editor');
              }}
              onRequestLoadAudio={() => {
                globalAudioUploadRef.current?.click();
              }}
              onClose={() => {
                setPendingVideoExportJob(null);
                setActiveSection(lastEditingSectionRef.current || 'video');
              }}
              duration={duration}
              config={config}
              cues={cues}
              audioBlob={audioBlob}
              audioFileName={fileName}
              backgroundImage={bgImageEl}
              onChangeAspectRatio={(aspectRatio) =>
                setConfig((prev) => ({ ...prev, aspectRatio }))
              }
              onChangeResolution={(exportResolution) =>
                setConfig((prev) => ({ ...prev, exportResolution }))
              }
              onChangeFps={(exportFps) =>
                setConfig((prev) => ({ ...prev, exportFps }))
              }
              onChangeAudioQuality={(exportAudioQuality) =>
                setConfig((prev) => ({ ...prev, exportAudioQuality }))
              }
              onChangeGpuAcceleration={(exportGpuAcceleration) =>
                setConfig((prev) => ({ ...prev, exportGpuAcceleration }))
              }
              onPausePlayback={handlePause}
              onExportingChange={handleExportingChange}
              onOpenApiKeySettings={() => setIsApiKeySettingsOpen(true)}
              onBeforeExportStart={async () => {
                await flushProjectRecoveryCheckpoint('pre-export');
                await prepareSafeExportGpuMemory({
                  yieldTicks: 1,
                  onReleaseLiveStage: () => {
                    stageControllerRef.current?.setSuspendedForExport(true);
                  },
                });
              }}
            />
          )}
        </main>

        {!showHomeLauncher && (
        <DesktopStatusBar
          activeSection={activeSection}
          onSelectSection={handleSelectStudioSection}
          projectName={activeProjectName || config.trackTitle || fileName || 'Untitled Sequence'}
          resolutionLabel={(() => {
            const dims = getResolutionDimensions(config.aspectRatio, config.exportResolution);
            return `${dims.width}×${dims.height}`;
          })()}
          fps={config.exportFps}
          bpm={effectiveBeatGridBpm}
          keyLabel={detectedKey ? `${detectedKey.tonic} ${detectedKey.mode}` : null}
          cuesCount={cues.length}
          gpuProfile={config.gpuPerformanceProfile ?? 'balanced'}
          hardwareSummary={hardwareReport?.summary ?? null}
          isHardwareAutoTuned={isHardwareAutoTuned}
          onOpenHardwareOptimizer={() => setIsHardwareOptimizerOpen(true)}
          appVersion={autoUpdate.appVersion}
          updateAvailable={autoUpdate.serverUpdate.updateAvailable || autoUpdate.swUpdateReady}
          latestUpdateVersion={autoUpdate.serverUpdate.latestVersion}
          onOpenUpdateCenter={() => {
            setIsUpdateCenterOpen(true);
            void autoUpdate.checkForUpdates();
          }}
          onOpenWindowsInstaller={() => {
            setIsShortcutsOpen(false);
            setIsExportOpen(false);
            setIsProjectManagerOpen(false);
            setIsWindowsInstallerOpen(true);
            void autoUpdate.checkForUpdates();
          }}
        />
        )}

        <ProjectManagerModal
          isOpen={isProjectManagerOpen}
          onClose={() => setIsProjectManagerOpen(false)}
          projects={savedProjects}
          activeProjectName={activeProjectName}
          defaultProjectName={config.trackTitle || 'Untitled Project'}
          onSaveProject={handleSaveProjectSlot}
          onLoadProject={handleLoadProjectSlot}
          onDeleteProject={handleDeleteProjectSlot}
          onSaveCloudProject={handleSaveCloudProjectSlot}
          onLoadCloudProject={handleLoadCloudProjectSlot}
          onExportProjectJson={handleExportProjectJson}
          onImportProjectJson={(file) => {
            void handleImportProjectJson(file);
          }}
          onOpenAuthModal={openAuthModal}
        />

        <AuthModal
          isOpen={isAuthModalOpen}
          initialMode={authModalInitialMode}
          onClose={() => setIsAuthModalOpen(false)}
        />

        <ProductionNotesModal
          isOpen={isProductionNotesOpen}
          onClose={() => setIsProductionNotesOpen(false)}
          projectName={activeProjectName || config.trackTitle || 'TRGVC Session'}
          trackTitle={config.trackTitle}
          artistName={config.artistName}
          currentTimeSec={currentTime}
          state={productionNotes}
          onChangeState={setProductionNotes}
          onResetState={() => setProductionNotes(createDefaultProductionNotes())}
        />

        <StudioToolsModal
          isOpen={isStudioToolsOpen}
          onClose={() => setIsStudioToolsOpen(false)}
          projectBpm={config.bpmOverride ?? estimatedBpm ?? 120}
          onApplyBpmToProject={(nextBpm) => {
            updateConfigWithHistory({ bpmOverride: nextBpm }, true);
            showTemporaryProjectFeedback('ok', `Applied ${nextBpm} BPM to project tempo`);
          }}
        />

        <PerformanceHud
          visible={showPerformanceHud}
          onClose={() => setShowPerformanceHud(false)}
          gpuProfile={config.gpuPerformanceProfile ?? 'balanced'}
          resolutionLabel={config.aspectRatio}
          targetFps={config.exportFps ?? 60}
        />

        <WindowsInstallerModal
          isOpen={isWindowsInstallerOpen}
          onClose={() => setIsWindowsInstallerOpen(false)}
          appVersion={autoUpdate.appVersion}
          swUpdateReady={autoUpdate.swUpdateReady}
          isCheckingUpdate={autoUpdate.isChecking}
          serverUpdate={autoUpdate.serverUpdate}
          onCheckForUpdates={() => {
            void autoUpdate.checkForUpdates();
          }}
          onApplySwUpdate={() => {
            void autoUpdate.applySwUpdate();
          }}
          onOpenApiKeySettings={() => {
            setIsWindowsInstallerOpen(false);
            setIsApiKeySettingsOpen(true);
          }}
        />

        <ApiKeySettingsModal
          isOpen={isApiKeySettingsOpen}
          onClose={() => setIsApiKeySettingsOpen(false)}
          onNotify={(kind, message) => showTemporaryProjectFeedback(kind, message)}
        />

        <UpdateCenterModal
          isOpen={isUpdateCenterOpen}
          onClose={() => setIsUpdateCenterOpen(false)}
          appVersion={autoUpdate.appVersion}
          swUpdateReady={autoUpdate.swUpdateReady}
          isChecking={autoUpdate.isChecking}
          isSavingConfig={autoUpdate.isSavingConfig}
          configError={autoUpdate.configError}
          serverUpdate={autoUpdate.serverUpdate}
          installProgress={autoUpdate.installProgress}
          onCheckForUpdates={() => {
            void autoUpdate.checkForUpdates();
          }}
          onSaveGithubConfig={(repo, autoCheck) => autoUpdate.saveGithubConfig(repo, autoCheck)}
          onInstallUpdate={(mode) => autoUpdate.installUpdate(mode)}
          onApplySwUpdate={() => {
            void autoUpdate.applySwUpdate();
          }}
        />

        <CommandPaletteModal
          isOpen={isCommandPaletteOpen}
          onClose={() => setIsCommandPaletteOpen(false)}
          items={commandItems}
        />

        <HardwareOptimizerModal
          isOpen={isHardwareOptimizerOpen}
          onClose={() => setIsHardwareOptimizerOpen(false)}
          report={hardwareReport}
          isScanning={isHardwareScanning}
          activeGpuProfile={config.gpuPerformanceProfile ?? 'balanced'}
          isAutoManaged={isHardwareAutoTuned}
          onRescanAndOptimize={() => {
            void runHardwareResourceOptimization({
              forceApply: true,
              refreshServer: true,
              showToast: true,
            });
          }}
          onSelectManualProfile={(gpuPerformanceProfile) => {
            setManualGpuProfileOverride(true);
            setIsHardwareAutoTuned(false);
            setConfig((prev) => ({ ...prev, gpuPerformanceProfile }));
            showTemporaryProjectFeedback(
              'ok',
              `GPU Preview Profile: ${getGpuProfileSpec(gpuPerformanceProfile).label}`
            );
          }}
        />

        <Suspense fallback={null}>
          {isOmniHubOpen && (
            <StudioOmni1000Hub
              isOpen={isOmniHubOpen}
              initialCategory={omniHubInitialCategory}
              activeSurfaceTheme={surfaceTheme}
              canUndo={history.past.length > 0}
              onClose={() => setIsOmniHubOpen(false)}
              onSelectSurfaceTheme={handleSelectSurfaceTheme}
              onUndo={handleUndo}
              onApplySmartCombo={(featureIds) => {
                const mergedPatch: Partial<VisualizerConfig> = {};
                const labels: string[] = [];
                for (const id of featureIds) {
                  const res = executeOmni1000Feature(id, {
                    config,
                    activePalette,
                    cues,
                    markers: timelineMarkers,
                    durationSec: duration,
                    currentTime,
                    effectiveBpm: config.bpmOverride ?? estimatedBpm,
                    fileName,
                  });
                  if (!res) continue;
                  if (res.configPatch) Object.assign(mergedPatch, res.configPatch);
                  labels.push(res.feature.title);
                }
                if (Object.keys(mergedPatch).length > 0) {
                  updateConfigWithHistory(mergedPatch, true);
                }
                showTemporaryProjectFeedback('ok', `Smart Mix Applied: ${labels[0] ?? '3-Part Studio Rig'}`);
              }}
              onApplyFeature={(featureId) => {
                const res = executeOmni1000Feature(featureId, {
                  config,
                  activePalette,
                  cues,
                  markers: timelineMarkers,
                  durationSec: duration,
                  currentTime,
                  effectiveBpm: config.bpmOverride ?? estimatedBpm,
                  fileName,
                });
                if (!res) return;
                if (res.configPatch) {
                  updateConfigWithHistory(res.configPatch, true);
                }
                if (res.nextCues) {
                  updateCuesWithHistory(res.nextCues);
                }
                if (res.nextMarkers) {
                  setTimelineMarkers(res.nextMarkers);
                }
                if (res.surfaceThemeId) {
                  handleSelectSurfaceTheme(res.surfaceThemeId);
                }
                if (res.workspaceLayout) {
                  const next = resolveWorkspaceLayoutPanels(res.workspaceLayout);
                  setShowInspector(next.showInspector);
                  setShowLyricsPanel(next.showLyricsPanel);
                }
                if (res.resetPanelLayouts) {
                  dispatchResetAllPanelLayouts();
                }
                if (res.toggleBeatGuide) {
                  setShowBeatGuide((v) => !v);
                }
                if (res.switchStudio) {
                  setShowHomeLauncher(false);
                  if (res.switchStudio.section === 'video') {
                    setActiveSection('video');
                    setVideoSubMode(res.switchStudio.videoSubMode);
                  } else if (res.switchStudio.section === 'ai') {
                    if (res.switchStudio.aiTab) setAiStudioTab(res.switchStudio.aiTab);
                    setActiveSection('ai');
                  } else {
                    setActiveSection(res.switchStudio.section);
                  }
                }
                if (res.photoDispatch) {
                  const payload = res.photoDispatch;
                  window.setTimeout(() => dispatchOmniPhotoPreset(payload), 80);
                }
                if (res.videoDispatch) {
                  const payload = res.videoDispatch;
                  window.setTimeout(() => dispatchOmniVideoPreset(payload), 80);
                }
                if (res.aiDispatch) {
                  const payload = res.aiDispatch;
                  window.setTimeout(() => dispatchOmniAiPreset(payload), 80);
                }
                if (res.openModal) {
                  setIsOmniHubOpen(false);
                  if (res.openModal === 'export') {
                    setExportInitialMode('both');
                    setShowHomeLauncher(false);
                    setActiveSection('export');
                  } else if (res.openModal === 'projects') {
                    setSavedProjects(readSavedProjects());
                    setIsProjectManagerOpen(true);
                  } else if (res.openModal === 'batch') {
                    setIsAlbumBatchOpen(true);
                  } else if (res.openModal === 'checklist') {
                    setIsProductionNotesOpen(true);
                  } else if (res.openModal === 'tools') {
                    setIsStudioToolsOpen(true);
                  } else if (res.openModal === 'hardware') {
                    setIsHardwareOptimizerOpen(true);
                  } else if (res.openModal === 'shortcuts') {
                    setIsShortcutsOpen(true);
                  }
                }
                if (res.downloadFile) {
                  const blob = new Blob([res.downloadFile.content], { type: res.downloadFile.mime });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = res.downloadFile.filename;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                }
                if (res.copyText) {
                  void navigator.clipboard?.writeText(res.copyText.content).catch(() => {});
                }
                showTemporaryProjectFeedback('ok', res.summary);
              }}
            />
          )}
          {isProToolsOpen && (
            <StudioProToolsModal
              isOpen={isProToolsOpen}
              initialTab={proToolsTab}
              onClose={() => setIsProToolsOpen(false)}
              config={config}
              activePalette={activePalette}
              cues={cues}
              markers={timelineMarkers}
              waveformPeaks={timelinePeaks}
              durationSec={duration}
              currentTime={currentTime}
              effectiveBpm={config.bpmOverride ?? estimatedBpm}
              hasAudio={Boolean(audioUrl)}
              detectedKey={detectedKey}
              backgroundImage={bgImageEl}
              batchExport={batchExport}
              onPatchConfig={(patch) => updateConfigWithHistory(patch, true)}
              onUpdateCues={(nextCues) => updateCuesWithHistory(nextCues)}
              onUpdateMarkers={(nextMarkers) => setTimelineMarkers(nextMarkers)}
              onSeek={(t) => handleSeek(t)}
              onTriggerUploadAudio={() => globalAudioUploadRef.current?.click()}
              onAutoFixLyricsOverlaps={() => {
                updateCuesWithHistory(fixOverlappingLyricCues(cues));
                showTemporaryProjectFeedback('ok', 'Fixed overlapping lyric cues');
              }}
              onReleaseRendererBuffers={() => {
                stageControllerRef.current?.setSuspendedForExport(true);
                stageControllerRef.current?.setSuspendedForExport(false);
                flushAllRenderPerfCaches();
              }}
              onNotify={(msg) => showTemporaryProjectFeedback('ok', msg)}
            />
          )}
          {isVideoEditorOpen && (
            <VideoEditorModal
              isOpen={isVideoEditorOpen}
              onClose={() => setIsVideoEditorOpen(false)}
              studioAudioBlob={audioBlob}
              studioTrackTitle={config.trackTitle}
              onSendToExportMediaStudio={(job) => {
                lastEditingSectionRef.current = 'video';
                setPhotoStudioStill(null);
                setPendingVideoExportJob(job);
                setIsVideoEditorOpen(false);
                setActiveSection('export');
              }}
              onNotify={(msg) => showTemporaryProjectFeedback('ok', msg)}
            />
          )}
          {isAlbumBatchOpen && (
            <AlbumBatchStudioModal
              isOpen={isAlbumBatchOpen}
              onClose={() => setIsAlbumBatchOpen(false)}
              onLoadAudioToStage={(file) => {
                const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || file.name;
                void loadBlobIntoStudio(file, file.name, {
                  title: cleanTitle,
                  artist: config.artistName || 'TRGVC',
                  demo: false,
                }).then(() => {
                  showTemporaryProjectFeedback('ok', `Loaded "${cleanTitle}" onto TRGVC Studio Stage`);
                });
              }}
              onLoadImageToStage={(file) => {
                handleUploadBackgroundImage(file);
              }}
            />
          )}
          {isAiStudioOpen && (
            <AIStudioSuiteModal
              isOpen={isAiStudioOpen}
              initialTab={aiStudioTab}
              onClose={() => setIsAiStudioOpen(false)}
              currentTime={currentTime}
              onInsertTranscriptAsLyrics={(newCues, replaceExisting) => {
                const next = replaceExisting
                  ? newCues
                  : [...cuesRef.current, ...newCues].sort((a, b) => a.startTime - b.startTime);
                updateCuesWithHistory(next);
                setTranscriptionMeta(`${next.length} cues · Mic Transcribe`);
              }}
              onLoadGeneratedMusicToStage={(blob, title, lyricsText) => {
                void loadBlobIntoStudio(blob, `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`, {
                  title,
                  artist: 'Lyria AI',
                  demo: false,
                }).then(() => {
                  if (lyricsText && lyricsText.trim()) {
                    const lyricCues = transcriptTextToLyricCues(lyricsText, 0, durationRef.current || 30);
                    if (lyricCues.length > 0) {
                      setCues(lyricCues);
                      setTranscriptionMeta(`${lyricCues.length} lines · Lyria AI`);
                    }
                  }
                  showTemporaryProjectFeedback('ok', `Loaded "${title}" onto TRGVC Studio Stage`);
                });
              }}
              onApplyBackgroundImage={(file) => {
                handleUploadBackgroundImage(file);
              }}
              onCaptureStageDataUrl={() => {
                try {
                  return canvasRef.current ? canvasRef.current.toDataURL('image/png') : null;
                } catch {
                  return null;
                }
              }}
              onNotify={(msg) => showTemporaryProjectFeedback('ok', msg)}
              onOpenApiKeySettings={() => setIsApiKeySettingsOpen(true)}
            />
          )}
        </Suspense>

        <KeyboardShortcutsPanel
          isOpen={isShortcutsOpen}
          onClose={() => setIsShortcutsOpen(false)}
          context={{
            isPlaying,
            isLooping,
            isMuted,
            showBeatGuide,
            visualizerScale: normalizeVisualizerChanges(config.visualizerChanges).scale,
            exportFps: config.exportFps,
            hasAudio: Boolean(audioBlob || audioUrl),
            hasCueAtPlayhead: cues.some(
              (cue) => currentTime >= cue.startTime && currentTime <= cue.endTime
            ),
            isShortcutsOpen,
            isCinemaMode,
            canUndo: history.past.length > 0,
            canRedo: history.future.length > 0,
          }}
        />

        {!isUpdateBannerDismissed &&
          !isUpdateCenterOpen &&
          (autoUpdate.swUpdateReady || autoUpdate.serverUpdate.updateAvailable) && (() => {
            const isGithubUpdate = autoUpdate.serverUpdate.updateAvailable;
            const isInstalling =
              autoUpdate.installProgress.status === 'downloading' ||
              autoUpdate.installProgress.status === 'installing';
            const notesLines = formatReleaseNotesLines(autoUpdate.serverUpdate.notes, 6);
            const assetBytes = autoUpdate.serverUpdate.assetSizeBytes;
            const sizeLabel =
              assetBytes && assetBytes > 0
                ? `${(assetBytes / (1024 * 1024)).toFixed(1)} MB`
                : null;

            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="app-update-prompt-title"
                data-testid="app-update-prompt"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
              >
                <div className="w-full max-w-lg rounded-xl bg-[#10131b] border border-[#00d8ff]/45 shadow-2xl overflow-hidden text-[#f5f5f8]">
                  {/* Prompt Header */}
                  <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[#141824] border-b border-[rgba(234,241,255,0.09)]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#00d8ff]/15 border border-[#00d8ff]/35 flex items-center justify-center shrink-0">
                        <Download className="w-4 h-4 text-[#00d8ff]" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h2
                          id="app-update-prompt-title"
                          className="text-sm font-semibold text-[#f5f5f8] truncate"
                        >
                          {isGithubUpdate
                            ? `New Update Available — v${autoUpdate.serverUpdate.latestVersion}`
                            : 'New TRGVC Studio Update Ready'}
                        </h2>
                        <p className="text-[11px] font-mono text-[#98a1b5] truncate">
                          v{autoUpdate.appVersion}
                          {isGithubUpdate ? ` → v${autoUpdate.serverUpdate.latestVersion}` : ''}
                          {sizeLabel ? ` · ${sizeLabel}` : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label="Close update prompt"
                      onClick={() => setIsUpdateBannerDismissed(true)}
                      className="p-1.5 rounded-md text-[#98a1b5] hover:text-[#f5f5f8] hover:bg-white/5 transition-colors"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Prompt Body + Changelog */}
                  <div className="p-5 space-y-4">
                    <div className="space-y-2">
                      <p className="text-xs text-[#cbd3e3] leading-relaxed">
                        A newer version of TRGVC Studio is ready. Update seamlessly in place and restart automatically.
                      </p>
                      <div
                        data-testid="in-place-update-badge"
                        className="flex items-start gap-2 px-3 py-2 rounded-md bg-emerald-500/10 border border-emerald-400/30 text-[11px] text-emerald-200 leading-snug"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong>No reinstall needed:</strong> updates silently in place while keeping your signed-in profile, settings, and desktop/taskbar icon intact.
                        </span>
                      </div>
                    </div>

                    <div
                      data-testid="app-update-prompt-changelog"
                      className="p-3.5 rounded-lg bg-[#090c13] border border-[rgba(234,241,255,0.1)] space-y-2"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e4e9f5]">
                        <FileText className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                        <span>
                          What&apos;s New in v
                          {isGithubUpdate
                            ? autoUpdate.serverUpdate.latestVersion
                            : autoUpdate.appVersion}
                        </span>
                      </div>
                      {notesLines.length > 0 ? (
                        <ul className="space-y-1.5 text-[11.5px] text-[#cbd3e3] leading-relaxed list-disc pl-4 max-h-44 overflow-y-auto studio-scroll">
                          {notesLines.map((line, idx) => (
                            <li key={idx}>{line}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11.5px] text-[#a7b0c4] leading-relaxed">
                          Includes the latest performance improvements, bug fixes, and new creative studio tools.
                        </p>
                      )}
                    </div>

                    {autoUpdate.installProgress.status !== 'idle' && (
                      <div
                        data-testid="app-update-prompt-progress"
                        className="p-3 rounded-md bg-[#090c13] border border-[#00d8ff]/35 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#d9e4f5]">
                          <span>{autoUpdate.installProgress.message}</span>
                          {autoUpdate.installProgress.status !== 'error' && (
                            <span className="font-mono tabular-nums">
                              {autoUpdate.installProgress.percent}%
                            </span>
                          )}
                        </div>
                        {autoUpdate.installProgress.status !== 'error' && (
                          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#00d8ff] transition-all duration-300"
                              style={{
                                width: `${Math.max(6, Math.min(100, autoUpdate.installProgress.percent))}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        data-testid="app-update-details-btn"
                        onClick={() => setIsUpdateCenterOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#d7dfef] transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                        <span>Full Changelog</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-testid="app-update-dismiss-btn"
                          onClick={() => setIsUpdateBannerDismissed(true)}
                          className="px-3.5 py-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#cbd3e3] transition-colors"
                        >
                          Later
                        </button>
                        <button
                          type="button"
                          data-testid="app-update-now-btn"
                          disabled={isInstalling}
                          onClick={() => {
                            if (autoUpdate.swUpdateReady && !isGithubUpdate) {
                              void autoUpdate.applySwUpdate();
                            } else {
                              void autoUpdate.installUpdate();
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#00d8ff] hover:bg-[#7ae8ff] disabled:opacity-60 text-xs font-bold text-[#07141d] transition-colors"
                        >
                          {isInstalling ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {isInstalling
                              ? `Updating ${autoUpdate.installProgress.percent}%`
                              : autoUpdate.swUpdateReady && !isGithubUpdate
                                ? 'Reload Now'
                                : 'Update & Restart'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

        <BatchExportFloatingIndicator
          controller={batchExport}
          isModalOpen={isProToolsOpen}
          onOpenBatchQueue={() => {
            setProToolsTab('batch');
            setIsProToolsOpen(true);
          }}
        />

        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MobilePaneId, StudioPrimarySection } from '../components/TopHeader';
import type {
  SafeAreaGuideMode,
  StageGridOverlayMode,
  StudioThemeMode,
} from '../types';
import type { InspectorSectionId } from '../utils/inspectorSections';
import { readSavedProjects, type SavedStudioProject } from '../utils/projectLibrary';
import { isStudioClosing } from '../utils/sessionCleanup';
import type { VideoEditorExportJob } from '../utils/videoEditorExportBridge';

export interface MediaTransferPayload {
  id: string;
  dataUrl: string;
  name: string;
}

export interface ProjectSyncFeedback {
  kind: 'ok' | 'error';
  message: string;
}

export function useWorkspaceState() {
  const [savedProjects, setSavedProjects] = useState<SavedStudioProject[]>(() =>
    readSavedProjects()
  );
  const [activeProjectName, setActiveProjectName] = useState<string | null>(null);

  const [isCinemaMode, setIsCinemaMode] = useState<boolean>(false);
  const preCinemaPanelsRef = useRef<{ inspector: boolean; lyrics: boolean } | null>(null);
  const [safeAreaMode, setSafeAreaMode] = useState<SafeAreaGuideMode>('off');
  const [stageGridMode, setStageGridMode] = useState<StageGridOverlayMode>('off');
  const [stageZoomPct, setStageZoomPct] = useState<number>(100);
  const [stageMirrorX, setStageMirrorX] = useState<boolean>(false);

  const [studioTheme, setStudioTheme] = useState<StudioThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      const stored =
        window.localStorage.getItem('trgvc-studio-theme') ??
        window.localStorage.getItem('vexora-studio-theme');
      return stored === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [showHomeLauncher, setShowHomeLauncher] = useState<boolean>(
    () => (typeof window !== 'undefined' ? window.__trgvcStartOnHome ?? true : true)
  );
  const [activeSection, setActiveSection] = useState<StudioPrimarySection>(
    () => window.__trgvcInitialSection ?? 'video'
  );
  const [videoSubMode, setVideoSubMode] = useState<'editor' | 'visualizer'>('editor');
  const [pendingVideoExportJob, setPendingVideoExportJob] =
    useState<VideoEditorExportJob | null>(null);
  const [pictureImportPayload, setPictureImportPayload] =
    useState<MediaTransferPayload | null>(null);
  const [aiExternalEditImage, setAiExternalEditImage] =
    useState<MediaTransferPayload | null>(null);

  const [mobilePane, setMobilePane] = useState<MobilePaneId>('stage');
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [showInspector, setShowInspector] = useState<boolean>(true);
  const [showLyricsPanel, setShowLyricsPanel] = useState<boolean>(true);
  const [requestedExpand, setRequestedExpand] = useState<{
    ids: InspectorSectionId[];
    tick: number;
  } | null>(null);
  const [lyricsRevealTick, setLyricsRevealTick] = useState<number>(0);

  const [projectSyncFeedback, setProjectSyncFeedback] =
    useState<ProjectSyncFeedback | null>(null);
  const projectFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleExternalSectionSelect = (event: Event) => {
      const next = (event as CustomEvent<StudioPrimarySection>).detail;
      if (next === 'audio' || next === 'video' || next === 'picture' || next === 'ai') {
        setActiveSection(next);
        setShowHomeLauncher(false);
      }
    };
    window.addEventListener('trgvc:select-section', handleExternalSectionSelect);
    return () => window.removeEventListener('trgvc:select-section', handleExternalSectionSelect);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    setIsDesktop(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Persist & apply 2026 Studio Theme (Obsidian Dark vs Daylight Light)
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('studio-light', studioTheme === 'light');
      document.documentElement.classList.toggle('dark', studioTheme === 'dark');
    }
    if (!isStudioClosing()) {
      try {
        window.localStorage.setItem('trgvc-studio-theme', studioTheme);
      } catch {
        // Ignore storage error
      }
    }
  }, [studioTheme]);

  const showTemporaryProjectFeedback = useCallback(
    (kind: 'ok' | 'error', message: string) => {
      if (projectFeedbackTimerRef.current !== null) {
        window.clearTimeout(projectFeedbackTimerRef.current);
      }
      setProjectSyncFeedback({ kind, message });
      projectFeedbackTimerRef.current = window.setTimeout(() => {
        setProjectSyncFeedback(null);
        projectFeedbackTimerRef.current = null;
      }, 2800);
    },
    []
  );

  const handleToggleCinemaMode = useCallback(() => {
    setIsCinemaMode((prev) => {
      if (!prev) {
        preCinemaPanelsRef.current = { inspector: showInspector, lyrics: showLyricsPanel };
        setShowInspector(false);
        setShowLyricsPanel(false);
        return true;
      }
      const restored = preCinemaPanelsRef.current;
      setShowInspector(restored ? restored.inspector : true);
      setShowLyricsPanel(restored ? restored.lyrics : true);
      preCinemaPanelsRef.current = null;
      return false;
    });
  }, [showInspector, showLyricsPanel]);

  const handleCycleSafeAreaMode = useCallback(() => {
    setSafeAreaMode((prev) => {
      if (prev === 'off') return 'broadcast-16-9';
      if (prev === 'broadcast-16-9') return 'reels-9-16';
      return 'off';
    });
  }, []);

  return {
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
  };
}

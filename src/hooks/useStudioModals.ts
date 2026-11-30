import { useRef, useState } from 'react';
import type { AIStudioTab } from '../components/AIStudioSuiteModal';
import type { StudioProToolsTab } from '../components/StudioProToolsModal';
import type { ExportStreamMode } from '../types';

export function useStudioModals() {
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportInitialMode, setExportInitialMode] = useState<ExportStreamMode>('both');
  const [isProjectManagerOpen, setIsProjectManagerOpen] = useState<boolean>(false);
  const [isWindowsInstallerOpen, setIsWindowsInstallerOpen] = useState<boolean>(false);
  const [isApiKeySettingsOpen, setIsApiKeySettingsOpen] = useState<boolean>(false);
  const [isUpdateCenterOpen, setIsUpdateCenterOpen] = useState<boolean>(false);
  const [isUpdateBannerDismissed, setIsUpdateBannerDismissed] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isHardwareOptimizerOpen, setIsHardwareOptimizerOpen] = useState<boolean>(false);
  const [isProToolsOpen, setIsProToolsOpen] = useState<boolean>(false);
  const [proToolsTab, setProToolsTab] = useState<StudioProToolsTab>('mega400');
  const [isAiStudioOpen, setIsAiStudioOpen] = useState<boolean>(false);
  const [aiStudioTab, setAiStudioTab] = useState<AIStudioTab>('music');
  const [isVideoEditorOpen, setIsVideoEditorOpen] = useState<boolean>(false);
  const [isAlbumBatchOpen, setIsAlbumBatchOpen] = useState<boolean>(false);
  const isModalOccludedRef = useRef<boolean>(false);

  return {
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
  };
}

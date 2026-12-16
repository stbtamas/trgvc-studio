import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  APP_VERSION,
  BUNDLED_CHANGELOG,
  cleanIpcErrorMessage,
  DEFAULT_GITHUB_REPO,
  isAllowedGithubDownloadUrl,
  isNewerVersion,
  normalizeDesktopUpdateProgress,
  type ChangelogEntry,
} from './appVersion';
import { getTrgvcDesktopBridge } from './desktopBridge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface ServerUpdateStatus {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  autoUpdateEnabled: boolean;
  manifestConfigured: boolean;
  githubRepo?: string;
  builtInRepo?: string;
  usingBuiltInRepo?: boolean;
  downloadUrl?: string;
  installerUrl?: string;
  zipDownloadUrl?: string;
  assetName?: string;
  assetSizeBytes?: number;
  releaseName?: string;
  tagName?: string;
  publishedAt?: string;
  changelogUrl?: string;
  notes?: string;
  changelogEntries?: ChangelogEntry[];
  runtimeMode?: 'desktop' | 'web';
  canInstallInApp?: boolean;
  checkedAt?: string;
  message?: string;
}

export interface UpdateInstallProgress {
  status: 'idle' | 'downloading' | 'installing' | 'ready' | 'error';
  percent: number;
  message: string;
  filePath?: string;
}

const INITIAL_INSTALL_PROGRESS: UpdateInstallProgress = {
  status: 'idle',
  percent: 0,
  message: '',
};

const UPDATE_POLL_INTERVAL_MS = 30 * 60 * 1000;

function readPreviewUpdateParam(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = new URLSearchParams(window.location.search).get('previewUpdate')?.trim() || '';
    if (!raw) return null;
    if (/^\d+\.\d+\.\d+([.-][0-9a-zA-Z]+)?$/.test(raw)) {
      return raw;
    }
  } catch {
    // Ignore URL parse errors
  }
  return null;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function useAppAutoUpdate() {
  const [swUpdateReady, setSwUpdateReady] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [installProgress, setInstallProgress] = useState<UpdateInstallProgress>(
    INITIAL_INSTALL_PROGRESS
  );
  const [serverUpdate, setServerUpdate] = useState<ServerUpdateStatus>(() => {
    const previewVersion = readPreviewUpdateParam();
    if (previewVersion && isNewerVersion(previewVersion, APP_VERSION)) {
      const previewEntry: ChangelogEntry = {
        version: previewVersion,
        date: new Date().toISOString().slice(0, 10),
        title: `TRGVC Studio v${previewVersion}`,
        source: 'github',
        sections: [
          {
            heading: "What's New",
            items: [
              'Zero-config built-in GitHub updater with automatic version numbering on every release.',
              'Sustained 4K 60fps Max GPU export utilization with parallel GPU worker step-down protection.',
              'AI Image Upscaling (16:9 & 9:16, 720p–2160p) plus free custom pixel sizing.',
            ],
          },
        ],
        rawNotes:
          '- Zero-config built-in GitHub updater with automatic version numbering on every release.\n- Sustained 4K 60fps Max GPU export utilization with parallel GPU worker step-down protection.\n- AI Image Upscaling (16:9 & 9:16, 720p–2160p) plus free custom pixel sizing.',
        changelogUrl: `https://github.com/${DEFAULT_GITHUB_REPO}/releases/tag/v${previewVersion}`,
      };
      return {
        currentVersion: APP_VERSION,
        latestVersion: previewVersion,
        updateAvailable: true,
        autoUpdateEnabled: true,
        manifestConfigured: true,
        githubRepo: DEFAULT_GITHUB_REPO,
        builtInRepo: DEFAULT_GITHUB_REPO,
        usingBuiltInRepo: true,
        releaseName: `TRGVC Studio v${previewVersion}`,
        tagName: `v${previewVersion}`,
        assetName: `TRGVC-Studio-Setup-${previewVersion}.exe`,
        assetSizeBytes: 118_400_000,
        downloadUrl: `https://github.com/${DEFAULT_GITHUB_REPO}/releases/download/v${previewVersion}/TRGVC-Studio-Setup-${previewVersion}.exe`,
        installerUrl: `https://github.com/${DEFAULT_GITHUB_REPO}/releases/download/v${previewVersion}/TRGVC-Studio-Setup-${previewVersion}.exe`,
        changelogUrl: `https://github.com/${DEFAULT_GITHUB_REPO}/releases/tag/v${previewVersion}`,
        notes: previewEntry.rawNotes,
        changelogEntries: [previewEntry, ...BUNDLED_CHANGELOG],
        canInstallInApp: true,
        checkedAt: new Date().toISOString(),
        message: `New version v${previewVersion} is available.`,
      };
    }
    return {
      currentVersion: APP_VERSION,
      latestVersion: APP_VERSION,
      updateAvailable: false,
      autoUpdateEnabled: true,
      manifestConfigured: true,
      githubRepo: DEFAULT_GITHUB_REPO,
      builtInRepo: DEFAULT_GITHUB_REPO,
      usingBuiltInRepo: true,
      changelogEntries: BUNDLED_CHANGELOG,
    };
  });

  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    let intervalId: number | undefined;

    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          setSwUpdateReady(true);
        },
        onOfflineReady() {
          setOfflineReady(true);
        },
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            intervalId = window.setInterval(() => {
              void registration.update().catch(() => undefined);
            }, 60 * 1000);
          }
        },
      });
      updateSwFnRef.current = updateSW;
    } catch {
      // Ignore SW registration issues in restricted environments
    }

    return () => {
      if (intervalId !== undefined) {
        window.clearInterval(intervalId);
      }
    };
  }, []);

  // Subscribe to native Electron updater progress events if running inside Windows Desktop app
  useEffect(() => {
    const bridge = getTrgvcDesktopBridge();
    if (!bridge?.onUpdateProgress) return;
    return bridge.onUpdateProgress((progress) => {
      const normalized = normalizeDesktopUpdateProgress(progress);
      setInstallProgress({
        status: normalized.status,
        percent: normalized.percent,
        message: normalized.message,
        filePath: normalized.filePath,
      });
    });
  }, []);

  const checkForUpdates = useCallback(async (repoOverride?: string, force = true) => {
    setIsChecking(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update().catch(() => undefined);
      }
      const params = new URLSearchParams();
      if (repoOverride?.trim()) {
        params.set('repo', repoOverride.trim());
      }
      if (force) {
        params.set('force', '1');
      }
      const qs = params.toString();
      const res = await fetch(`/api/app/update-check${qs ? `?${qs}` : ''}`);
      if (res.ok) {
        const data = (await res.json()) as ServerUpdateStatus;
        setServerUpdate((prev) => {
          // Keep preview update state visible during explicit preview testing unless a repo override was requested
          const previewVer = !repoOverride ? readPreviewUpdateParam() : null;
          if (previewVer && isNewerVersion(previewVer, APP_VERSION) && !data.updateAvailable) {
            return {
              ...prev,
              githubRepo: data.githubRepo || prev.githubRepo,
              builtInRepo: data.builtInRepo || prev.builtInRepo,
              usingBuiltInRepo: data.usingBuiltInRepo ?? prev.usingBuiltInRepo,
              autoUpdateEnabled: data.autoUpdateEnabled,
            };
          }
          return {
            ...data,
            changelogEntries:
              Array.isArray(data.changelogEntries) && data.changelogEntries.length > 0
                ? data.changelogEntries
                : prev.changelogEntries ?? BUNDLED_CHANGELOG,
          };
        });
        return data;
      }
      const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
      setServerUpdate((prev) => ({
        ...prev,
        message: errPayload.error || `Update check failed (HTTP ${res.status}).`,
      }));
    } catch (err) {
      setServerUpdate((prev) => ({
        ...prev,
        message:
          err instanceof Error
            ? `Could not reach update service: ${err.message}`
            : 'Could not reach update service.',
      }));
    } finally {
      setIsChecking(false);
    }
    return null;
  }, []);

  // Automatic background GitHub release polling (on startup, every 30 min, and on reconnect)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    const runAutoCheck = async () => {
      if (cancelled) return;
      try {
        const cfgRes = await fetch('/api/app/update-config');
        if (cfgRes.ok) {
          const cfg = (await cfgRes.json()) as {
            githubRepo?: string;
            builtInRepo?: string;
            usingBuiltInRepo?: boolean;
            autoCheck?: boolean;
            runtimeMode?: 'desktop' | 'web';
          };
          setServerUpdate((prev) => ({
            ...prev,
            githubRepo: cfg.githubRepo || prev.githubRepo,
            builtInRepo: cfg.builtInRepo || prev.builtInRepo,
            usingBuiltInRepo: cfg.usingBuiltInRepo ?? prev.usingBuiltInRepo,
            autoUpdateEnabled: cfg.autoCheck !== false,
            runtimeMode: cfg.runtimeMode || prev.runtimeMode,
          }));
          if (cfg.autoCheck === false) return;
        }
      } catch {
        // Proceed with standard update-check fallback
      }
      if (!cancelled) {
        await checkForUpdates(undefined, false);
      }
    };

    const initialTimer = window.setTimeout(() => {
      void runAutoCheck();
    }, 2200);

    const periodicTimer = window.setInterval(() => {
      void runAutoCheck();
    }, UPDATE_POLL_INTERVAL_MS);

    const handleOnline = () => {
      void runAutoCheck();
    };
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(periodicTimer);
      window.removeEventListener('online', handleOnline);
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [checkForUpdates]);

  const saveGithubConfig = useCallback(
    async (githubRepo: string, autoCheck: boolean) => {
      setIsSavingConfig(true);
      setConfigError(null);
      try {
        const res = await fetch('/api/app/update-config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ githubRepo: githubRepo.trim(), autoCheck }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; githubRepo?: string; autoCheck?: boolean };
        if (!res.ok) {
          const msg = data.error || 'Unable to save GitHub update settings.';
          setConfigError(msg);
          return { ok: false, error: msg };
        }
        setServerUpdate((prev) => ({
          ...prev,
          githubRepo: data.githubRepo ?? githubRepo.trim(),
          autoUpdateEnabled: data.autoCheck ?? autoCheck,
        }));
        await checkForUpdates();
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error saving GitHub settings.';
        setConfigError(msg);
        return { ok: false, error: msg };
      } finally {
        setIsSavingConfig(false);
      }
    },
    [checkForUpdates]
  );

  const applySwUpdate = useCallback(async () => {
    if (updateSwFnRef.current) {
      await updateSwFnRef.current(true);
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }, []);

  const resetInstallProgress = useCallback(() => {
    setInstallProgress(INITIAL_INSTALL_PROGRESS);
  }, []);

  const installUpdate = useCallback(
    async (mode: 'in-place' | 'interactive' = 'in-place') => {
      // 1. If only a Service Worker web bundle update is pending, reload straight into it
      if (swUpdateReady && !serverUpdate.updateAvailable) {
        setInstallProgress({
          status: 'installing',
          percent: 90,
          message: 'Applying updated studio bundle...',
        });
        await applySwUpdate();
        return { ok: true };
      }

      const targetUrl =
        serverUpdate.installerUrl || serverUpdate.downloadUrl || serverUpdate.zipDownloadUrl || '';
      const version = serverUpdate.latestVersion || APP_VERSION;
      const assetName = serverUpdate.assetName || '';

      if (!targetUrl) {
        setInstallProgress({
          status: 'error',
          percent: 0,
          message: 'No downloadable GitHub release asset found for this version.',
        });
        return { ok: false };
      }

      if (!isAllowedGithubDownloadUrl(targetUrl)) {
        setInstallProgress({
          status: 'error',
          percent: 0,
          message: 'Blocked update URL: downloads must come from official HTTPS GitHub Releases.',
        });
        return { ok: false };
      }

      // 2. Native Electron Windows Desktop path: silent in-place update (or optional interactive wizard)
      const bridge = getTrgvcDesktopBridge();
      if (bridge?.installGithubUpdate) {
        setInstallProgress({
          status: 'downloading',
          percent: 8,
          message:
            mode === 'in-place'
              ? `Downloading TRGVC Studio v${version} for in-place update...`
              : `Downloading TRGVC Studio v${version} from GitHub...`,
        });
        try {
          const result = await bridge.installGithubUpdate({
            downloadUrl: targetUrl,
            version,
            assetName,
            mode,
          });
          if (!result.ok) {
            setInstallProgress({
              status: 'error',
              percent: 0,
              message: result.error || 'GitHub update installation failed.',
            });
            return { ok: false };
          }
          setInstallProgress({
            status: 'ready',
            percent: 100,
            message:
              result.message ||
              (mode === 'in-place'
                ? `Updating TRGVC Studio to v${version} in place — restarting automatically with your profile & icon intact.`
                : `TRGVC Studio v${version} installer launched. Studio will close to complete the upgrade.`),
            filePath: result.filePath,
          });
          return { ok: true };
        } catch (err) {
          setInstallProgress({
            status: 'error',
            percent: 0,
            message: cleanIpcErrorMessage(err, 'Unable to start native in-place update.'),
          });
          return { ok: false };
        }
      }

      // 3. Local desktop Express backend path: stream download & apply silent in-place update on localhost
      setInstallProgress({
        status: 'downloading',
        percent: 10,
        message:
          mode === 'in-place'
            ? `Downloading TRGVC Studio v${version} for silent in-place update...`
            : `Starting direct download of TRGVC Studio v${version}...`,
      });
      try {
        const res = await fetch('/api/app/update-install', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            downloadUrl: targetUrl,
            version,
            assetName,
            mode,
          }),
        });

      if (res.ok) {
        if (pollTimerRef.current !== null) {
          window.clearInterval(pollTimerRef.current);
        }
        let browserDownloadTriggered = false;
        pollTimerRef.current = window.setInterval(async () => {
          try {
            const statusRes = await fetch('/api/app/update-install/status');
            if (!statusRes.ok) return;
            const job = (await statusRes.json()) as {
              status: UpdateInstallProgress['status'];
              percent: number;
              message: string;
              filePath?: string;
              assetName?: string;
              launched?: boolean;
              downloadReadyPath?: string;
            };
            setInstallProgress({
              status: job.status,
              percent: job.percent,
              message: job.message,
              filePath: job.filePath,
            });
            if (
              job.status === 'ready' &&
              !job.launched &&
              job.downloadReadyPath &&
              !browserDownloadTriggered &&
              typeof document !== 'undefined'
            ) {
              browserDownloadTriggered = true;
              const link = document.createElement('a');
              link.href = job.downloadReadyPath;
              link.download = job.assetName || assetName || `TRGVC-Studio-${version}`;
              link.rel = 'noopener noreferrer';
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }
            if (job.status === 'ready' || job.status === 'error' || job.status === 'idle') {
              if (pollTimerRef.current !== null) {
                window.clearInterval(pollTimerRef.current);
                pollTimerRef.current = null;
              }
            }
          } catch {
            // Keep polling briefly on transient local blip
          }
        }, 650);
        return { ok: true };
      }

      // 4. Remote hosted web fallback: trigger safe direct browser download via anchor element
      if (res.status === 403 && typeof document !== 'undefined') {
        const link = document.createElement('a');
        link.href = targetUrl;
        link.download = assetName || `TRGVC-Studio-${version}`;
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setInstallProgress({
          status: 'ready',
          percent: 100,
          message: `Started direct GitHub download for TRGVC Studio v${version}. Run the downloaded installer to upgrade.`,
        });
        return { ok: true };
      }

      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      setInstallProgress({
        status: 'error',
        percent: 0,
        message: payload.error || `Update install failed (${res.status}).`,
      });
      return { ok: false };
    } catch (err) {
      setInstallProgress({
        status: 'error',
        percent: 0,
        message: cleanIpcErrorMessage(err, 'Unable to start GitHub update download.'),
      });
      return { ok: false };
    }
  }, [applySwUpdate, serverUpdate, swUpdateReady]);

  return {
    appVersion: APP_VERSION,
    swUpdateReady,
    offlineReady,
    isChecking,
    isSavingConfig,
    configError,
    serverUpdate,
    installProgress,
    checkForUpdates,
    saveGithubConfig,
    installUpdate,
    resetInstallProgress,
    applySwUpdate,
  };
}

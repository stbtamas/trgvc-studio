import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  GitBranch,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { ServerUpdateStatus, UpdateInstallProgress } from '../utils/usePWAInstall';

interface UpdateCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  appVersion: string;
  swUpdateReady: boolean;
  isChecking: boolean;
  isSavingConfig: boolean;
  configError: string | null;
  serverUpdate: ServerUpdateStatus;
  installProgress: UpdateInstallProgress;
  onCheckForUpdates: () => void;
  onSaveGithubConfig: (githubRepo: string, autoCheck: boolean) => Promise<{ ok: boolean; error?: string }>;
  onInstallUpdate: () => Promise<{ ok: boolean }>;
  onApplySwUpdate: () => void;
}

function formatAssetSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdateCenterModal({
  isOpen,
  onClose,
  appVersion,
  swUpdateReady,
  isChecking,
  isSavingConfig,
  configError,
  serverUpdate,
  installProgress,
  onCheckForUpdates,
  onSaveGithubConfig,
  onInstallUpdate,
  onApplySwUpdate,
}: UpdateCenterModalProps) {
  const [repoInput, setRepoInput] = useState(serverUpdate.githubRepo || '');
  const [autoCheckInput, setAutoCheckInput] = useState(serverUpdate.autoUpdateEnabled !== false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRepoInput(serverUpdate.githubRepo || '');
    setAutoCheckInput(serverUpdate.autoUpdateEnabled !== false);
    setSavedNotice(null);
  }, [isOpen, serverUpdate.githubRepo, serverUpdate.autoUpdateEnabled]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isInstalling =
    installProgress.status === 'downloading' || installProgress.status === 'installing';
  const hasGithubUpdate = serverUpdate.updateAvailable;
  const hasAnyUpdate = hasGithubUpdate || swUpdateReady;
  const sizeLabel = formatAssetSize(serverUpdate.assetSizeBytes);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    const res = await onSaveGithubConfig(repoInput, autoCheckInput);
    if (res.ok) {
      setSavedNotice(
        repoInput.trim()
          ? `Connected to GitHub (${repoInput.trim()}) and checked latest release.`
          : 'Saved update preferences.'
      );
    }
  };

  const handleCheckClick = async () => {
    setSavedNotice(null);
    const trimmedInput = repoInput.trim();
    const currentRepo = (serverUpdate.githubRepo || '').trim();
    if (trimmedInput && trimmedInput !== currentRepo) {
      const res = await onSaveGithubConfig(trimmedInput, autoCheckInput);
      if (res.ok) {
        setSavedNotice(`Connected to GitHub (${trimmedInput}) and checked latest release.`);
      }
      return;
    }
    onCheckForUpdates();
  };

  const hasDownloadableRelease = Boolean(
    serverUpdate.installerUrl || serverUpdate.downloadUrl || serverUpdate.zipDownloadUrl
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-center-title"
      data-testid="update-center-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] shadow-2xl overflow-hidden text-[#f5f5f8]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[#141824] border-b border-[rgba(234,241,255,0.09)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#00d8ff]/15 border border-[#00d8ff]/35 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#00d8ff]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="update-center-title" className="text-sm font-semibold text-[#f5f5f8] truncate">
                GitHub Auto-Update Center
              </h2>
              <p className="text-[11px] text-[#98a1b5] truncate">
                Installed version <span className="font-mono text-[#cbd3e3]">v{appVersion}</span>
                {serverUpdate.githubRepo ? ` · ${serverUpdate.githubRepo}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="update-center-close-btn"
            onClick={onClose}
            aria-label="Close GitHub Update Center"
            className="p-1.5 rounded-md text-[#98a1b5] hover:text-[#f5f5f8] hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Release Status Card */}
          <div
            data-testid="update-center-status-card"
            className={`p-4 rounded-lg border space-y-3 ${
              hasAnyUpdate
                ? 'bg-[#00d8ff]/[0.08] border-[#00d8ff]/40'
                : 'bg-[#090c13] border-[rgba(234,241,255,0.1)]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  {hasAnyUpdate ? (
                    <Download className="w-4 h-4 text-[#00d8ff] shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  )}
                  <h3 className="text-xs font-semibold text-[#f5f5f8]">
                    {hasGithubUpdate
                      ? `TRGVC Studio v${serverUpdate.latestVersion} is ready to install`
                      : swUpdateReady
                        ? 'Updated Studio Web Bundle Ready'
                        : `You are running TRGVC Studio v${appVersion}`}
                  </h3>
                </div>
                <p className="text-[11px] text-[#b7bfd1] leading-relaxed">
                  {serverUpdate.message ||
                    (hasGithubUpdate
                      ? 'A newer GitHub Release is available for direct installation.'
                      : 'No newer GitHub release detected.')}
                </p>
              </div>

              <button
                type="button"
                data-testid="update-center-check-btn"
                disabled={isChecking || isInstalling || isSavingConfig}
                onClick={() => void handleCheckClick()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-[#e4e9f5] disabled:opacity-50 transition-colors shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isChecking || isSavingConfig ? 'animate-spin text-[#00d8ff]' : ''}`}
                  aria-hidden="true"
                />
                <span>{isChecking || isSavingConfig ? 'Checking...' : 'Check GitHub'}</span>
              </button>
            </div>

            {hasGithubUpdate && (
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#98a1b5]">
                  <span>
                    Current: <strong className="text-[#e4e9f5]">v{appVersion}</strong>
                  </span>
                  <span>
                    Latest: <strong className="text-[#00d8ff]">v{serverUpdate.latestVersion}</strong>
                  </span>
                  {serverUpdate.assetName && (
                    <span>
                      Package: <strong className="text-[#e4e9f5]">{serverUpdate.assetName}</strong>
                      {sizeLabel ? ` (${sizeLabel})` : ''}
                    </span>
                  )}
                </div>

                {serverUpdate.notes && (
                  <div className="p-2.5 rounded-md bg-[#090c13] border border-white/10 text-[11px] text-[#cbd3e3] whitespace-pre-wrap max-h-28 overflow-y-auto leading-relaxed">
                    {serverUpdate.notes}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="update-center-install-btn"
                    disabled={isInstalling}
                    onClick={() => void onInstallUpdate()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#00d8ff] hover:bg-[#66e7ff] disabled:opacity-60 text-xs font-bold text-[#07141d] transition-colors"
                  >
                    {isInstalling ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isInstalling
                        ? `Updating (${installProgress.percent}%)...`
                        : `Update Now to v${serverUpdate.latestVersion}`}
                    </span>
                  </button>

                  {serverUpdate.changelogUrl && (
                    <a
                      href={serverUpdate.changelogUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-[#cbd3e3] transition-colors"
                    >
                      <span>View Release on GitHub</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {!hasGithubUpdate && swUpdateReady && (
              <div className="pt-2 border-t border-white/10">
                <button
                  type="button"
                  data-testid="update-center-reload-sw-btn"
                  onClick={onApplySwUpdate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#00d8ff] hover:bg-[#66e7ff] text-xs font-bold text-[#07141d] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reload Into New Version</span>
                </button>
              </div>
            )}

            {!hasGithubUpdate && !swUpdateReady && hasDownloadableRelease && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  data-testid="update-center-reinstall-btn"
                  disabled={isInstalling}
                  onClick={() => void onInstallUpdate()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-[#e4e9f5] disabled:opacity-50 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                  <span>Re-download / Reinstall v{serverUpdate.latestVersion}</span>
                </button>
                {serverUpdate.changelogUrl && (
                  <a
                    href={serverUpdate.changelogUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-[#cbd3e3] transition-colors"
                  >
                    <span>GitHub Releases</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}

            {/* Live Install Progress */}
            {installProgress.status !== 'idle' && (
              <div
                data-testid="update-center-progress"
                className={`p-3 rounded-md border space-y-2 ${
                  installProgress.status === 'error'
                    ? 'bg-red-500/10 border-red-400/35 text-red-200'
                    : installProgress.status === 'ready'
                      ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                      : 'bg-[#090c13] border-[#00d8ff]/35 text-[#d9e4f5]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    {installProgress.status === 'error' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
                    ) : installProgress.status === 'ready' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00d8ff] shrink-0" aria-hidden="true" />
                    )}
                    <span>{installProgress.message}</span>
                  </span>
                  {installProgress.status !== 'error' && (
                    <span className="font-mono tabular-nums text-[10.5px]">
                      {installProgress.percent}%
                    </span>
                  )}
                </div>
                {installProgress.status === 'error' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void onInstallUpdate()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-[11px] font-medium text-white transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" aria-hidden="true" />
                      <span>Retry Update</span>
                    </button>
                    {serverUpdate.changelogUrl && (
                      <a
                        href={serverUpdate.changelogUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-[11px] text-[#e4e9f5] transition-colors"
                      >
                        <span>Download Directly on GitHub</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}
                {installProgress.status !== 'error' && (
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        installProgress.status === 'ready' ? 'bg-emerald-400' : 'bg-[#00d8ff]'
                      }`}
                      style={{ width: `${Math.max(4, Math.min(100, installProgress.percent))}%` }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* GitHub Repository Connection Form */}
          <form
            onSubmit={handleSave}
            className="p-4 rounded-lg bg-[#090c13] border border-[rgba(234,241,255,0.1)] space-y-3"
          >
            <div className="flex items-center gap-2">
              <GitBranch className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-[#f5f5f8]">GitHub Releases Source</h3>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="github-repo-input" className="block text-[11px] text-[#a0a5b4]">
                Repository (owner/repo or full GitHub URL)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="github-repo-input"
                  data-testid="update-center-repo-input"
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  placeholder="e.g. TRGVC/trgvc-studio"
                  className="flex-1 px-3 py-1.5 rounded-md bg-[#111520] border border-[rgba(234,241,255,0.14)] text-xs text-[#f5f5f8] placeholder-[#6f788c] focus:outline-none focus:border-[#00d8ff]"
                />
                <button
                  type="submit"
                  data-testid="update-center-save-repo-btn"
                  disabled={isSavingConfig}
                  className="px-3 py-1.5 rounded-md bg-[#1d2536] hover:bg-[#263147] border border-[rgba(234,241,255,0.16)] text-xs font-medium text-[#f5f5f8] disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {isSavingConfig ? 'Saving...' : 'Save & Check'}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-[#b7bfd1] cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="update-center-autocheck-checkbox"
                checked={autoCheckInput}
                onChange={(e) => setAutoCheckInput(e.target.checked)}
                className="rounded border-white/20 bg-[#111520] text-[#00d8ff] focus:ring-[#00d8ff]"
              />
              <span>Automatically check GitHub Releases on startup and notify me when a new version is published</span>
            </label>

            {configError && (
              <p
                data-testid="update-center-config-error"
                className="text-[11px] text-red-300 flex items-center gap-1.5"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{configError}</span>
              </p>
            )}

            {savedNotice && (
              <p
                data-testid="update-center-saved-notice"
                className="text-[11px] text-emerald-300 flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{savedNotice}</span>
              </p>
            )}
          </form>

          <div className="flex items-start gap-2 text-[10.5px] text-[#8d96aa] px-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Downloads are restricted to official HTTPS GitHub Releases and verified for valid Windows installer or ZIP headers before launching.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

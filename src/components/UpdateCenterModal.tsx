import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  GitBranch,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BUNDLED_CHANGELOG,
  DEFAULT_GITHUB_REPO,
  formatReleaseNotesLines,
  type ChangelogEntry,
} from '../utils/appVersion';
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

function formatReleaseDate(dateStr?: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return trimmed;
  return new Date(parsed).toISOString().slice(0, 10);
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
  const builtInRepo = serverUpdate.builtInRepo || DEFAULT_GITHUB_REPO;
  const activeRepo = serverUpdate.githubRepo || builtInRepo;
  const usingBuiltInRepo =
    serverUpdate.usingBuiltInRepo ?? activeRepo.toLowerCase() === builtInRepo.toLowerCase();

  const [repoInput, setRepoInput] = useState(activeRepo);
  const [autoCheckInput, setAutoCheckInput] = useState(serverUpdate.autoUpdateEnabled !== false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showAdvancedSource, setShowAdvancedSource] = useState(false);
  const [expandedVersions, setExpandedVersions] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen) return;
    setRepoInput(serverUpdate.githubRepo || serverUpdate.builtInRepo || DEFAULT_GITHUB_REPO);
    setAutoCheckInput(serverUpdate.autoUpdateEnabled !== false);
    setSavedNotice(null);
    setShowAdvancedSource(Boolean(configError));
  }, [isOpen, serverUpdate.githubRepo, serverUpdate.builtInRepo, serverUpdate.autoUpdateEnabled, configError]);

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
  const highlightLines = formatReleaseNotesLines(serverUpdate.notes, 10);

  const changelogEntries: ChangelogEntry[] =
    Array.isArray(serverUpdate.changelogEntries) && serverUpdate.changelogEntries.length > 0
      ? serverUpdate.changelogEntries
      : BUNDLED_CHANGELOG;

  const hasDownloadableRelease = Boolean(
    serverUpdate.installerUrl || serverUpdate.downloadUrl || serverUpdate.zipDownloadUrl
  );

  const handleToggleAutoCheck = async (nextChecked: boolean) => {
    setAutoCheckInput(nextChecked);
    setSavedNotice(null);
    const res = await onSaveGithubConfig(usingBuiltInRepo ? '' : activeRepo, nextChecked);
    if (res.ok) {
      setSavedNotice(
        nextChecked
          ? 'Automatic update checks enabled on startup.'
          : 'Automatic update checks paused. You can still check manually anytime.'
      );
    }
  };

  const handleSaveCustomSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(null);
    const trimmed = repoInput.trim();
    const res = await onSaveGithubConfig(trimmed, autoCheckInput);
    if (res.ok) {
      setSavedNotice(
        trimmed
          ? `Connected to ${trimmed} and checked latest release.`
          : `Restored built-in update repository (${builtInRepo}) and checked latest release.`
      );
    }
  };

  const handleResetBuiltInSource = async () => {
    setSavedNotice(null);
    setRepoInput(builtInRepo);
    const res = await onSaveGithubConfig('', autoCheckInput);
    if (res.ok) {
      setSavedNotice(`Restored built-in update repository (${builtInRepo}).`);
    }
  };

  const toggleChangelogVersion = (version: string, currentlyOpen: boolean) => {
    setExpandedVersions((prev) => ({ ...prev, [version]: !currentlyOpen }));
  };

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
      <div className="w-full max-w-2xl rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] shadow-2xl overflow-hidden text-[#f5f5f8]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-[#141824] border-b border-[rgba(234,241,255,0.09)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#00d8ff]/15 border border-[#00d8ff]/35 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#00d8ff]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="update-center-title" className="text-sm font-semibold text-[#f5f5f8] truncate">
                Software Updates &amp; Changelog
              </h2>
              <p className="text-[11px] text-[#98a1b5] truncate">
                Installed <span className="font-mono text-[#cbd3e3]">v{appVersion}</span>
                {' · '}
                {usingBuiltInRepo ? (
                  <span>Built-in repository ({activeRepo})</span>
                ) : (
                  <span>Custom source ({activeRepo})</span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="update-center-close-btn"
            onClick={onClose}
            aria-label="Close Software Updates & Changelog"
            className="p-1.5 rounded-md text-[#98a1b5] hover:text-[#f5f5f8] hover:bg-white/5 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto studio-scroll">
          {/* Primary Release Status Card (Zero-Config) */}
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
                      ? `New Update Available — TRGVC Studio v${serverUpdate.latestVersion}`
                      : swUpdateReady
                        ? 'Updated Studio Bundle Ready'
                        : `TRGVC Studio v${appVersion} is up to date`}
                  </h3>
                </div>
                <p className="text-[11px] text-[#b7bfd1] leading-relaxed">
                  {serverUpdate.message ||
                    (hasGithubUpdate
                      ? 'Ready to download and install directly without re-configuring anything.'
                      : 'Automatically checks the built-in release channel for new versions.')}
                </p>
              </div>

              <button
                type="button"
                data-testid="update-center-check-btn"
                disabled={isChecking || isInstalling || isSavingConfig}
                onClick={onCheckForUpdates}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-[#e4e9f5] disabled:opacity-50 transition-colors shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isChecking || isSavingConfig ? 'animate-spin text-[#00d8ff]' : ''}`}
                  aria-hidden="true"
                />
                <span>{isChecking || isSavingConfig ? 'Checking...' : 'Check for Updates'}</span>
              </button>
            </div>

            {hasGithubUpdate && (
              <div className="space-y-3 pt-2.5 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#98a1b5]">
                  <span>
                    Version: <strong className="text-[#e4e9f5]">v{appVersion}</strong>
                    {' → '}
                    <strong className="text-[#00d8ff]">v{serverUpdate.latestVersion}</strong>
                  </span>
                  {serverUpdate.assetName && (
                    <span>
                      Installer: <strong className="text-[#e4e9f5]">{serverUpdate.assetName}</strong>
                      {sizeLabel ? ` (${sizeLabel})` : ''}
                    </span>
                  )}
                </div>

                {highlightLines.length > 0 && (
                  <div
                    data-testid="update-center-whats-new"
                    className="p-3 rounded-md bg-[#090c13] border border-white/10 space-y-1.5"
                  >
                    <div className="text-[11px] font-semibold text-[#e4e9f5]">
                      What&apos;s New in v{serverUpdate.latestVersion}
                    </div>
                    <ul className="space-y-1 text-[11px] text-[#cbd3e3] leading-relaxed list-disc pl-4">
                      {highlightLines.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    data-testid="update-center-install-btn"
                    disabled={isInstalling}
                    onClick={() => void onInstallUpdate()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#00d8ff] hover:bg-[#66e7ff] disabled:opacity-60 text-xs font-bold text-[#07141d] transition-colors"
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
                  <span>Reinstall v{serverUpdate.latestVersion}</span>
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

            {/* Simple Auto-Check Preference */}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-[11px] text-[#b7bfd1] cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="update-center-autocheck-checkbox"
                  disabled={isSavingConfig}
                  checked={autoCheckInput}
                  onChange={(e) => void handleToggleAutoCheck(e.target.checked)}
                  className="rounded border-white/20 bg-[#111520] text-[#00d8ff] focus:ring-[#00d8ff]"
                />
                <span>Ask automatically when a new update is released</span>
              </label>
            </div>
          </div>

          {/* Per-Version Release History & Changelog */}
          <section
            data-testid="update-center-changelog-list"
            className="rounded-lg bg-[#090c13] border border-[rgba(234,241,255,0.1)] overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#121622] border-b border-[rgba(234,241,255,0.08)]">
              <div className="flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                <h3 className="text-xs font-semibold text-[#f5f5f8]">
                  Release History &amp; Changelog
                </h3>
              </div>
              <span className="text-[10.5px] font-mono text-[#8d96aa]">
                {changelogEntries.length} version{changelogEntries.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="divide-y divide-[rgba(234,241,255,0.07)] max-h-[260px] overflow-y-auto studio-scroll">
              {changelogEntries.map((entry, idx) => {
                const isExpanded = expandedVersions[entry.version] ?? idx < 2;
                const isInstalled = entry.version === appVersion;
                const isLatestAvailable =
                  hasGithubUpdate && entry.version === serverUpdate.latestVersion;
                const dateLabel = formatReleaseDate(entry.date);

                return (
                  <div key={`${entry.version}-${idx}`} className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleChangelogVersion(entry.version, isExpanded)}
                      className="w-full flex items-center justify-between gap-2 text-left group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[#8d96aa] shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-[#8d96aa] shrink-0" aria-hidden="true" />
                        )}
                        <span className="font-mono text-xs font-semibold text-[#f5f5f8] group-hover:text-[#00d8ff] transition-colors">
                          v{entry.version}
                        </span>
                        {isLatestAvailable && (
                          <span className="text-[10px] font-semibold text-[#00d8ff] px-1.5 py-0.5 rounded bg-[#00d8ff]/15 border border-[#00d8ff]/35">
                            New Update
                          </span>
                        )}
                        {isInstalled && (
                          <span className="text-[10px] font-medium text-emerald-300 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-400/25">
                            Installed
                          </span>
                        )}
                      </div>
                      <span className="text-[10.5px] font-mono text-[#8d96aa] shrink-0">
                        {dateLabel || (entry.source === 'github' ? 'GitHub Release' : 'Bundled')}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="mt-2.5 pl-5 space-y-2.5">
                        {entry.sections.length > 0 ? (
                          entry.sections.map((section, sIdx) => (
                            <div key={sIdx} className="space-y-1">
                              <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#98a1b5]">
                                {section.heading}
                              </div>
                              <ul className="space-y-1 text-[11px] text-[#cbd3e3] leading-relaxed list-disc pl-4">
                                {section.items.map((item, iIdx) => (
                                  <li key={iIdx}>{item}</li>
                                ))}
                              </ul>
                            </div>
                          ))
                        ) : (
                          <p className="text-[11px] text-[#cbd3e3] leading-relaxed">
                            {entry.rawNotes || 'Maintenance update and stability improvements.'}
                          </p>
                        )}

                        {entry.changelogUrl && (
                          <a
                            href={entry.changelogUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10.5px] text-[#00d8ff] hover:underline"
                          >
                            <span>Full release notes on GitHub</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Collapsed Advanced: Custom Update Source (Zero-Config by Default) */}
          <div className="rounded-lg bg-[#090c13] border border-[rgba(234,241,255,0.09)] overflow-hidden">
            <button
              type="button"
              data-testid="update-center-advanced-toggle"
              onClick={() => setShowAdvancedSource((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left text-[11px] text-[#98a1b5] hover:text-[#f5f5f8] hover:bg-white/[0.02] transition-colors"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <GitBranch className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                <span>Advanced: Change Update Repository</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono text-[#7c8599]">
                <span>{usingBuiltInRepo ? 'Built-in' : 'Custom'}</span>
                {showAdvancedSource ? (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </span>
            </button>

            {showAdvancedSource && (
              <form
                onSubmit={handleSaveCustomSource}
                className="px-4 pb-4 pt-2 border-t border-[rgba(234,241,255,0.08)] space-y-3"
              >
                <p className="text-[11px] text-[#98a1b5] leading-relaxed">
                  The official repository (<span className="font-mono text-[#cbd3e3]">{builtInRepo}</span>) is built straight into the app—you do not need to change this unless you publish from a custom fork.
                </p>

                <div className="flex items-center gap-2">
                  <input
                    id="github-repo-input"
                    data-testid="update-center-repo-input"
                    type="text"
                    value={repoInput}
                    onChange={(e) => setRepoInput(e.target.value)}
                    placeholder={builtInRepo}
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

                {!usingBuiltInRepo && (
                  <button
                    type="button"
                    data-testid="update-center-reset-repo-btn"
                    disabled={isSavingConfig}
                    onClick={() => void handleResetBuiltInSource()}
                    className="inline-flex items-center gap-1.5 text-[11px] text-[#00d8ff] hover:underline disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Reset to Built-In Repository ({builtInRepo})</span>
                  </button>
                )}
              </form>
            )}
          </div>

          {configError && (
            <p
              data-testid="update-center-config-error"
              className="text-[11px] text-red-300 flex items-center gap-1.5 px-1"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{configError}</span>
            </p>
          )}

          {savedNotice && (
            <p
              data-testid="update-center-saved-notice"
              className="text-[11px] text-emerald-300 flex items-center gap-1.5 px-1"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{savedNotice}</span>
            </p>
          )}

          <div className="flex items-start gap-2 text-[10.5px] text-[#8d96aa] px-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Downloads are verified against official HTTPS GitHub Releases and checked for valid Windows installer headers before launching.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

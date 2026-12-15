import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GitBranch,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  BUNDLED_CHANGELOG,
  DEFAULT_GITHUB_REPO,
  formatReleaseNotesLines,
  type ChangelogEntry,
} from '../utils/appVersion';
import {
  CHANGELOG_CATEGORY_FILTERS,
  filterChangelogEntries,
  formatChangelogAsMarkdown,
  type ChangelogCategoryFilter,
} from '../utils/proEditEngine';
import { TrgvcBrandMark } from './TrgvcBrandMark';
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
  onInstallUpdate: (mode?: 'in-place' | 'interactive') => Promise<{ ok: boolean }>;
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

function sectionAccentClass(heading: string): string {
  const h = heading.trim().toLowerCase();
  if (h.includes('add')) return 'text-[#4da6ff]';
  if (h.includes('optim') || h.includes('perf')) return 'text-emerald-400';
  if (h.includes('fix')) return 'text-amber-400';
  return 'text-[#b8b8b8]';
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

  const [activeTab, setActiveTab] = useState<'changelog' | 'updates'>('changelog');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ChangelogCategoryFilter>('all');
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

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
    setCopiedMarkdown(false);
    setShowAdvancedSource(Boolean(configError));
    setActiveTab(serverUpdate.updateAvailable || swUpdateReady ? 'updates' : 'changelog');
  }, [
    isOpen,
    serverUpdate.githubRepo,
    serverUpdate.builtInRepo,
    serverUpdate.autoUpdateEnabled,
    serverUpdate.updateAvailable,
    swUpdateReady,
    configError,
  ]);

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

  const allChangelogEntries: ChangelogEntry[] = useMemo(() => {
    if (Array.isArray(serverUpdate.changelogEntries) && serverUpdate.changelogEntries.length > 0) {
      const serverVersions = new Set(serverUpdate.changelogEntries.map((e) => e.version));
      const extras = BUNDLED_CHANGELOG.filter((e) => !serverVersions.has(e.version));
      return [...serverUpdate.changelogEntries, ...extras];
    }
    return BUNDLED_CHANGELOG;
  }, [serverUpdate.changelogEntries]);

  const filteredChangelogEntries = useMemo(
    () =>
      filterChangelogEntries(allChangelogEntries, {
        query: searchQuery,
        category: categoryFilter,
      }),
    [allChangelogEntries, searchQuery, categoryFilter]
  );

  if (!isOpen) return null;

  const isInstalling =
    installProgress.status === 'downloading' || installProgress.status === 'installing';
  const hasGithubUpdate = serverUpdate.updateAvailable;
  const hasAnyUpdate = hasGithubUpdate || swUpdateReady;
  const sizeLabel = formatAssetSize(serverUpdate.assetSizeBytes);
  const highlightLines = formatReleaseNotesLines(serverUpdate.notes, 10);

  const hasDownloadableRelease = Boolean(
    serverUpdate.installerUrl || serverUpdate.downloadUrl || serverUpdate.zipDownloadUrl
  );

  const handleCopyMarkdown = async () => {
    const md = formatChangelogAsMarkdown(filteredChangelogEntries);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMarkdown(true);
      window.setTimeout(() => setCopiedMarkdown(false), 2000);
    } catch {
      setCopiedMarkdown(false);
    }
  };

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
      <div className="w-full max-w-3xl rounded-md bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden text-[var(--studio-ink)] flex flex-col max-h-[86vh]">
        {/* Adobe Workstation Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <TrgvcBrandMark size="sm" showWordmark={false} />
            <div className="min-w-0">
              <h2 id="update-center-title" className="text-[13px] font-semibold text-[var(--studio-ink)] truncate">
                Changelog &amp; Software Updates
              </h2>
              <p className="text-[11px] text-[var(--studio-ink-muted)] font-mono tabular-nums truncate">
                TRGVC Studio v{appVersion} · {allChangelogEntries.length} releases documented
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="tablist"
              aria-label="Changelog and updates views"
              className="grid grid-cols-2 gap-0.5 p-0.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'changelog'}
                data-testid="update-center-tab-changelog"
                onClick={() => setActiveTab('changelog')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded text-[11px] font-semibold whitespace-nowrap ${
                  activeTab === 'changelog'
                    ? 'bg-[var(--studio-accent)] text-white'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Changelog</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'updates'}
                data-testid="update-center-tab-updates"
                onClick={() => setActiveTab('updates')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded text-[11px] font-semibold whitespace-nowrap ${
                  activeTab === 'updates'
                    ? 'bg-[var(--studio-accent)] text-white'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{hasAnyUpdate ? 'Updates (New)' : 'Software Updates'}</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="update-center-close-btn"
              onClick={onClose}
              aria-label="Close Changelog and Software Updates"
              className="p-1.5 rounded-md text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 flex-1 overflow-y-auto studio-scroll">
          {activeTab === 'changelog' && (
            <section data-testid="update-center-changelog-list" className="space-y-3">
              {/* Search + Category Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--studio-border)]">
                <div className="relative flex-1 min-w-[200px]">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    data-testid="changelog-search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search release notes (e.g. shuttle, GPU, Filter Gallery, vertical)..."
                    className="w-full h-7 pl-8 pr-2.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] text-[11.5px] text-[var(--studio-ink)] placeholder:text-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <div
                    role="group"
                    aria-label="Filter changelog by category"
                    className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                  >
                    {CHANGELOG_CATEGORY_FILTERS.map((cat) => {
                      const active = categoryFilter === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          data-testid={`changelog-filter-${cat.id}`}
                          aria-pressed={active}
                          onClick={() => setCategoryFilter(cat.id)}
                          className={`px-2 py-0.5 rounded text-[10.5px] font-medium whitespace-nowrap ${
                            active
                              ? 'bg-[var(--studio-accent)] text-white font-semibold'
                              : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    data-testid="changelog-copy-md-btn"
                    onClick={() => void handleCopyMarkdown()}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink)] whitespace-nowrap"
                  >
                    {copiedMarkdown ? (
                      <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    )}
                    <span>{copiedMarkdown ? 'Copied Markdown' : 'Copy MD'}</span>
                  </button>
                </div>
              </div>

              {/* Release Entries */}
              {filteredChangelogEntries.length === 0 ? (
                <div className="py-10 text-center space-y-2 border border-[var(--studio-border)] rounded-md bg-[var(--studio-bg)]">
                  <p className="text-xs font-medium text-[var(--studio-ink)]">
                    No changelog entries match your filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('all');
                    }}
                    className="text-[11px] text-[#4da6ff] hover:underline"
                  >
                    Clear search &amp; filters
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--studio-border)] border border-[var(--studio-border)] rounded-md bg-[var(--studio-bg)]">
                  {filteredChangelogEntries.map((entry, idx) => {
                    const hasFilterActive = searchQuery.trim().length > 0 || categoryFilter !== 'all';
                    const isExpanded = hasFilterActive || (expandedVersions[entry.version] ?? idx < 2);
                    const isInstalled = entry.version === appVersion;
                    const isLatestAvailable =
                      hasGithubUpdate && entry.version === serverUpdate.latestVersion;
                    const dateLabel = formatReleaseDate(entry.date);

                    return (
                      <article key={`${entry.version}-${idx}`} className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => toggleChangelogVersion(entry.version, isExpanded)}
                          className="w-full flex items-center justify-between gap-3 text-left group"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] shrink-0" aria-hidden="true" />
                            )}
                            <span className="font-mono tabular-nums text-[12.5px] font-semibold text-[var(--studio-ink)] group-hover:text-[#4da6ff]">
                              v{entry.version}
                            </span>
                            {entry.title && entry.title !== `TRGVC Studio v${entry.version}` && (
                              <span className="text-[11.5px] text-[var(--studio-ink-secondary)] truncate hidden sm:inline">
                                · {entry.title.replace(/^TRGVC Studio v[\d.]+\s*[—–-]\s*/i, '')}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[10.5px] font-mono tabular-nums text-[var(--studio-ink-muted)] shrink-0">
                            {isLatestAvailable && (
                              <span className="text-[#4da6ff] font-semibold">New Update</span>
                            )}
                            {isInstalled && (
                              <span className="text-emerald-400 font-semibold">Current</span>
                            )}
                            {(isLatestAvailable || isInstalled) && <span aria-hidden="true">·</span>}
                            <span>{dateLabel || (entry.source === 'github' ? 'GitHub' : 'Bundled')}</span>
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="mt-3 pl-5 space-y-3">
                            {entry.sections.length > 0 ? (
                              entry.sections.map((section, sIdx) => (
                                <div key={sIdx} className="space-y-1.5">
                                  <h3 className={`text-[11px] font-semibold ${sectionAccentClass(section.heading)}`}>
                                    {section.heading}
                                  </h3>
                                  <ul className="space-y-1.5 text-[11.5px] text-[var(--studio-ink-secondary)] leading-relaxed list-disc pl-4">
                                    {section.items.map((item, iIdx) => (
                                      <li key={iIdx}>{item}</li>
                                    ))}
                                  </ul>
                                </div>
                              ))
                            ) : (
                              <p className="text-[11.5px] text-[var(--studio-ink-secondary)] leading-relaxed">
                                {entry.rawNotes || 'Maintenance update and stability improvements.'}
                              </p>
                            )}

                            {entry.changelogUrl && (
                              <a
                                href={entry.changelogUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-[#4da6ff] hover:underline"
                              >
                                <span>View full release on GitHub</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeTab === 'updates' && (
            <div className="space-y-4">
              {/* Primary Release Status Card */}
              <div
                data-testid="update-center-status-card"
                className={`p-4 rounded-md border space-y-3 ${
                  hasAnyUpdate
                    ? 'bg-[var(--studio-accent)]/10 border-[var(--studio-accent)]/55'
                    : 'bg-[var(--studio-bg)] border-[var(--studio-border)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {hasAnyUpdate ? (
                        <Download className="w-4 h-4 text-[#4da6ff] shrink-0" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                      )}
                      <h3 className="text-xs font-semibold text-[var(--studio-ink)]">
                        {hasGithubUpdate
                          ? `New Update Available — TRGVC Studio v${serverUpdate.latestVersion}`
                          : swUpdateReady
                            ? 'Updated Studio Bundle Ready'
                            : `TRGVC Studio v${appVersion} is up to date`}
                      </h3>
                    </div>
                    <p className="text-[11px] text-[var(--studio-ink-secondary)] leading-relaxed">
                      {serverUpdate.message ||
                        (hasGithubUpdate
                          ? 'Updates silently in place and restarts automatically — no reinstall wizard, keeps your login profile and desktop/taskbar icon.'
                          : `Connected to ${usingBuiltInRepo ? 'built-in' : 'custom'} release channel (${activeRepo}).`)}
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid="update-center-check-btn"
                    disabled={isChecking || isInstalling || isSavingConfig}
                    onClick={onCheckForUpdates}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink)] disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isChecking || isSavingConfig ? 'animate-spin text-[#4da6ff]' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isChecking || isSavingConfig ? 'Checking...' : 'Check for Updates'}</span>
                  </button>
                </div>

                {hasGithubUpdate && (
                  <div className="space-y-3 pt-2.5 border-t border-[var(--studio-border)]">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                      <span>
                        Version: <strong className="text-[var(--studio-ink)]">v{appVersion}</strong>
                        {' → '}
                        <strong className="text-[#4da6ff]">v{serverUpdate.latestVersion}</strong>
                      </span>
                      {serverUpdate.assetName && (
                        <span>
                          Installer: <strong className="text-[var(--studio-ink)]">{serverUpdate.assetName}</strong>
                          {sizeLabel ? ` (${sizeLabel})` : ''}
                        </span>
                      )}
                    </div>

                    {highlightLines.length > 0 && (
                      <div
                        data-testid="update-center-whats-new"
                        className="p-3 rounded-md bg-[var(--studio-panel)] border border-[var(--studio-border)] space-y-1.5"
                      >
                        <div className="text-[11px] font-semibold text-[var(--studio-ink)]">
                          What&apos;s New in v{serverUpdate.latestVersion}
                        </div>
                        <ul className="space-y-1 text-[11px] text-[var(--studio-ink-secondary)] leading-relaxed list-disc pl-4">
                          {highlightLines.map((line, idx) => (
                            <li key={idx}>{line}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div
                      data-testid="update-center-in-place-notice"
                      className="flex items-start gap-2 px-3 py-2 rounded-md bg-emerald-500/10 border border-emerald-400/30 text-[11px] text-emerald-200 leading-snug"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        <strong>Seamless In-Place Update:</strong> applies directly to your existing folder and restarts automatically — your profile login, settings, API key, and taskbar/desktop icon stay untouched.
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        data-testid="update-center-install-btn"
                        disabled={isInstalling}
                        onClick={() => void onInstallUpdate('in-place')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--studio-accent)] hover:bg-[#3b91f5] disabled:opacity-60 text-xs font-semibold text-white"
                      >
                        {isInstalling ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isInstalling
                            ? `Updating in place (${installProgress.percent}%)...`
                            : `Update & Restart (v${serverUpdate.latestVersion})`}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid="update-center-manual-installer-btn"
                        disabled={isInstalling}
                        onClick={() => void onInstallUpdate('interactive')}
                        title="Download and open the full setup wizard manually"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink)] disabled:opacity-50"
                      >
                        <span>Full Installer Wizard</span>
                      </button>

                      {serverUpdate.changelogUrl && (
                        <a
                          href={serverUpdate.changelogUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink)]"
                        >
                          <span>View Release on GitHub</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {!hasGithubUpdate && swUpdateReady && (
                  <div className="pt-2 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      data-testid="update-center-reload-sw-btn"
                      onClick={onApplySwUpdate}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--studio-accent)] hover:bg-[#3b91f5] text-xs font-semibold text-white"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reload Into New Version</span>
                    </button>
                  </div>
                )}

                {!hasGithubUpdate && !swUpdateReady && hasDownloadableRelease && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      data-testid="update-center-reinstall-btn"
                      disabled={isInstalling}
                      onClick={() => void onInstallUpdate('in-place')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink)] disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
                      <span>Repair In-Place (v{serverUpdate.latestVersion})</span>
                    </button>
                    {serverUpdate.changelogUrl && (
                      <a
                        href={serverUpdate.changelogUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-ink)]"
                      >
                        <span>GitHub Releases</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}

                {installProgress.status !== 'idle' && (
                  <div
                    data-testid="update-center-progress"
                    className={`p-3 rounded-md border space-y-2 ${
                      installProgress.status === 'error'
                        ? 'bg-red-500/10 border-red-400/35 text-red-200'
                        : installProgress.status === 'ready'
                          ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-200'
                          : 'bg-[var(--studio-panel)] border-[var(--studio-accent)]/45 text-[var(--studio-ink)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        {installProgress.status === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
                        ) : installProgress.status === 'ready' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4da6ff] shrink-0" aria-hidden="true" />
                        )}
                        <span>{installProgress.message}</span>
                      </span>
                      {installProgress.status !== 'error' && (
                        <span className="font-mono tabular-nums text-[10.5px]">
                          {installProgress.percent}%
                        </span>
                      )}
                    </div>
                    {installProgress.status !== 'error' && (
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            installProgress.status === 'ready' ? 'bg-emerald-400' : 'bg-[var(--studio-accent)]'
                          }`}
                          style={{ width: `${Math.max(4, Math.min(100, installProgress.percent))}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 border-t border-[var(--studio-border)] flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-[11px] text-[var(--studio-ink-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      data-testid="update-center-autocheck-checkbox"
                      disabled={isSavingConfig}
                      checked={autoCheckInput}
                      onChange={(e) => void handleToggleAutoCheck(e.target.checked)}
                      className="rounded border-[var(--studio-border-strong)] bg-[var(--studio-panel)]"
                    />
                    <span>Ask automatically when a new update is released</span>
                  </label>
                </div>
              </div>

              {/* Collapsed Advanced: Custom Update Source */}
              <div className="rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)] overflow-hidden">
                <button
                  type="button"
                  data-testid="update-center-advanced-toggle"
                  onClick={() => setShowAdvancedSource((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left text-[11px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/40"
                >
                  <span className="inline-flex items-center gap-2 font-medium">
                    <GitBranch className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
                    <span>Advanced: Change Update Repository</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono">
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
                    className="px-4 pb-4 pt-2 border-t border-[var(--studio-border)] space-y-3"
                  >
                    <p className="text-[11px] text-[var(--studio-ink-muted)] leading-relaxed">
                      The official repository (<span className="font-mono text-[var(--studio-ink)]">{builtInRepo}</span>) is built straight into the app.
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        id="github-repo-input"
                        data-testid="update-center-repo-input"
                        type="text"
                        value={repoInput}
                        onChange={(e) => setRepoInput(e.target.value)}
                        placeholder={builtInRepo}
                        className="flex-1 px-3 py-1.5 rounded-md bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] focus:outline-none focus:border-[var(--studio-accent)]"
                      />
                      <button
                        type="submit"
                        data-testid="update-center-save-repo-btn"
                        disabled={isSavingConfig}
                        className="px-3 py-1.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-xs font-medium text-[var(--studio-ink)] disabled:opacity-50 whitespace-nowrap"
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
                        className="inline-flex items-center gap-1.5 text-[11px] text-[#4da6ff] hover:underline disabled:opacity-50"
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

              <div className="flex items-start gap-2 text-[10.5px] text-[var(--studio-ink-muted)] px-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Downloads are verified against official HTTPS GitHub Releases and applied silently in place so your profile, login session, API key, and pinned desktop/taskbar icons remain preserved.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

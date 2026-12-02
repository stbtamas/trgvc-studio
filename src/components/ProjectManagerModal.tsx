import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  FileJson,
  FolderOpen,
  HardDrive,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useFirebase, type CloudStudioProject } from '../contexts/FirebaseContext';
import type { SavedStudioProject } from '../utils/projectLibrary';

import type { AuthModalMode } from './AuthModal';

interface ProjectManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: SavedStudioProject[];
  activeProjectName: string | null;
  defaultProjectName: string;
  onSaveProject: (name: string) => void;
  onLoadProject: (project: SavedStudioProject) => void;
  onDeleteProject: (id: string) => void;
  onSaveCloudProject: (name: string, existingId?: string) => Promise<boolean>;
  onLoadCloudProject: (project: CloudStudioProject) => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
  onOpenAuthModal?: (mode?: AuthModalMode) => void;
}

function formatSavedDate(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Saved';
  }
}

export function ProjectManagerModal({
  isOpen,
  onClose,
  projects,
  activeProjectName,
  defaultProjectName,
  onSaveProject,
  onLoadProject,
  onDeleteProject,
  onSaveCloudProject,
  onLoadCloudProject,
  onExportProjectJson,
  onImportProjectJson,
  onOpenAuthModal,
}: ProjectManagerModalProps) {
  const {
    user,
    authBusy,
    authError,
    cloudError,
    cloudBusy,
    cloudProjects,
    signInWithGoogle,
    signOutUser,
    deleteCloudProject,
  } = useFirebase();

  const [storageTab, setStorageTab] = useState<'local' | 'cloud'>('local');
  const [nameDraft, setNameDraft] = useState(defaultProjectName);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNameDraft(activeProjectName || defaultProjectName || 'Untitled Project');
      setStatusMessage(null);
      if (user) {
        setStorageTab('cloud');
      }
    }
  }, [isOpen, activeProjectName, defaultProjectName, user]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSaveSubmit = async () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) return;
    if (storageTab === 'cloud' && user) {
      const ok = await onSaveCloudProject(trimmed);
      if (ok) {
        setStatusMessage(`Synced "${trimmed}" to Cloud Firestore.`);
      }
    } else {
      onSaveProject(trimmed);
      setStatusMessage(`Saved "${trimmed}" to local studio library.`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-manager-title"
      data-testid="project-manager-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden text-[var(--studio-ink)]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--studio-border)] bg-[var(--studio-bg)]/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderOpen className="w-4 h-4 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="project-manager-title"
                className="text-sm font-semibold truncate"
              >
                Save &amp; Load Studio Projects
              </h2>
              <p className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                Sync projects to Cloud Firestore with Email or Google Sign-In, store locally, or export as .json
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project manager"
            className="p-1.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] rounded-md hover:bg-[var(--studio-elevated)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Storage Mode Tabs */}
        <div className="px-5 py-2 border-b border-[var(--studio-border)] bg-[var(--studio-bg)]/40 flex items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--studio-elevated)] border border-[var(--studio-border)]">
            <button
              type="button"
              data-testid="project-tab-cloud"
              onClick={() => setStorageTab('cloud')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                storageTab === 'cloud'
                  ? 'bg-[var(--studio-panel)] text-[var(--studio-ink)]'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <Cloud className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
              <span>Cloud Sync ({cloudProjects.length})</span>
            </button>
            <button
              type="button"
              data-testid="project-tab-local"
              onClick={() => setStorageTab('local')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                storageTab === 'local'
                  ? 'bg-[var(--studio-panel)] text-[var(--studio-ink)]'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
              <span>Local ({projects.length})</span>
            </button>
          </div>

          {user && (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] text-[var(--studio-ink-muted)] truncate hidden sm:inline">
                {user.email}
              </span>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] rounded hover:bg-[var(--studio-elevated)] transition-colors shrink-0"
              >
                <LogOut className="w-3 h-3" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto studio-scroll">
          {/* Save Current Project */}
          {(storageTab === 'local' || user) && (
            <div className="space-y-2">
              <label htmlFor="project-name-input" className="block text-xs font-semibold">
                {storageTab === 'cloud' ? 'Save Current Session to Cloud Firestore' : 'Save Current Session Locally'}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="project-name-input"
                  data-testid="project-name-input"
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleSaveSubmit();
                  }}
                  placeholder="Enter project name..."
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] rounded-lg focus:outline-none focus:border-[var(--studio-accent)]"
                />
                <button
                  type="button"
                  data-testid="save-project-slot-btn"
                  disabled={!nameDraft.trim() || cloudBusy}
                  onClick={() => void handleSaveSubmit()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-[var(--studio-accent-ink)] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-40 disabled:pointer-events-none rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {cloudBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{storageTab === 'cloud' ? 'Sync to Cloud' : 'Save Project'}</span>
                </button>
              </div>
              {statusMessage && (
                <p
                  data-testid="project-manager-status"
                  className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{statusMessage}</span>
                </p>
              )}
              {(authError || cloudError) && (
                <p className="text-[11px] text-red-400">{authError || cloudError}</p>
              )}
            </div>
          )}

          {/* CLOUD TAB CONTENT */}
          {storageTab === 'cloud' ? (
            !user ? (
              <div
                data-testid="cloud-signin-card"
                className="p-6 rounded-xl bg-[var(--studio-bg)]/70 border border-[var(--studio-border)] text-center space-y-3"
              >
                <Cloud className="w-8 h-8 text-[var(--studio-accent)] mx-auto" aria-hidden="true" />
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">Sign in for Cloud Project Sync</h3>
                  <p className="text-xs text-[var(--studio-ink-muted)] max-w-md mx-auto">
                    Use any email address or Google to persist your TRGVC Studio presets, mastering chains, synced lyric cues, and AI creation history securely in Firestore.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {onOpenAuthModal && (
                    <button
                      type="button"
                      data-testid="project-modal-email-signin-btn"
                      onClick={() => {
                        onClose();
                        onOpenAuthModal('signin');
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[var(--studio-accent-ink)] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] rounded-lg transition-colors"
                    >
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sign In / Create Account</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="project-modal-google-signin-btn"
                    disabled={authBusy}
                    onClick={() => void signInWithGoogle()}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 ${
                      onOpenAuthModal
                        ? 'text-[var(--studio-ink)] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)]'
                        : 'text-[var(--studio-accent-ink)] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)]'
                    }`}
                  >
                    {authBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Continue with Google</span>
                  </button>
                </div>
                {authError && <p className="text-xs text-red-400">{authError}</p>}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold">Cloud Firestore Library</h3>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                    {cloudProjects.length} {cloudProjects.length === 1 ? 'project' : 'projects'}
                  </span>
                </div>

                {cloudProjects.length === 0 ? (
                  <div className="p-6 rounded-lg bg-[var(--studio-bg)]/60 border border-dashed border-[var(--studio-border)] text-center">
                    <p className="text-xs text-[var(--studio-ink-secondary)]">No cloud projects synced yet.</p>
                    <p className="text-[11px] text-[var(--studio-ink-muted)] mt-1">
                      Enter a name above and click Sync to Cloud to store your current studio setup.
                    </p>
                  </div>
                ) : (
                  <div
                    data-testid="cloud-projects-list"
                    className="divide-y divide-[var(--studio-border)] rounded-lg bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] overflow-hidden"
                  >
                    {cloudProjects.map((proj) => (
                      <div
                        key={proj.id}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[var(--studio-elevated)]/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{proj.name}</div>
                          <p className="text-[11px] text-[var(--studio-ink-muted)] truncate mt-0.5 font-mono tabular-nums">
                            {proj.trackTitle || 'Untitled'} · {proj.cues.length} lyrics · {proj.aspectRatio} ·{' '}
                            {formatSavedDate(proj.updatedAtMs)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onLoadCloudProject(proj);
                              setStatusMessage(`Loaded cloud project "${proj.name}".`);
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold text-[var(--studio-accent-ink)] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] rounded transition-colors"
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            disabled={cloudBusy}
                            onClick={() => {
                              void onSaveCloudProject(proj.name, proj.id).then((ok) => {
                                if (ok) setStatusMessage(`Updated cloud project "${proj.name}".`);
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] bg-[var(--studio-elevated)] border border-[var(--studio-border)] rounded transition-colors"
                          >
                            <RefreshCw className="w-3 h-3" aria-hidden="true" />
                            <span>Update</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete cloud project ${proj.name}`}
                            onClick={() => void deleteCloudProject(proj.id)}
                            className="p-1 text-[var(--studio-ink-muted)] hover:text-red-400 rounded hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          ) : (
            <>
              {/* External Project File Backup */}
              <div className="p-3.5 rounded-lg bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium">
                    <FileJson className="w-3.5 h-3.5 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
                    <span>Portable Project File (.json)</span>
                  </div>
                  <p className="text-[11px] text-[var(--studio-ink-muted)] mt-0.5">
                    Back up or transfer your project settings, mastering EQ, and lyrics to another machine.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        onImportProjectJson(file);
                        setStatusMessage(`Imported "${file.name}".`);
                      }
                      e.currentTarget.value = '';
                    }}
                  />
                  <button
                    type="button"
                    data-testid="project-modal-import-json-btn"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Load .json</span>
                  </button>
                  <button
                    type="button"
                    data-testid="project-modal-export-json-btn"
                    onClick={() => {
                      onExportProjectJson();
                      setStatusMessage('Downloaded project .json file.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--studio-accent)]" aria-hidden="true" />
                    <span>Save .json</span>
                  </button>
                </div>
              </div>

              {/* Saved Browser Projects */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold">Saved Local Library</h3>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)]">
                    {projects.length} {projects.length === 1 ? 'project' : 'projects'}
                  </span>
                </div>

                {projects.length === 0 ? (
                  <div className="p-6 rounded-lg bg-[var(--studio-bg)]/60 border border-dashed border-[var(--studio-border)] text-center">
                    <p className="text-xs text-[var(--studio-ink-secondary)]">No local projects saved yet.</p>
                    <p className="text-[11px] text-[var(--studio-ink-muted)] mt-1">
                      Enter a name above and click Save Project to snapshot your current studio setup.
                    </p>
                  </div>
                ) : (
                  <div
                    data-testid="saved-projects-list"
                    className="divide-y divide-[var(--studio-border)] rounded-lg bg-[var(--studio-bg)]/60 border border-[var(--studio-border)] overflow-hidden"
                  >
                    {projects.map((proj) => {
                      const isActive =
                        activeProjectName !== null &&
                        proj.name.toLowerCase() === activeProjectName.toLowerCase();
                      return (
                        <div
                          key={proj.id}
                          data-testid={`project-slot-${proj.id}`}
                          className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[var(--studio-elevated)]/60 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold truncate">{proj.name}</span>
                              {isActive && (
                                <span className="text-[10px] font-mono text-[var(--studio-accent)] shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--studio-ink-muted)] truncate mt-0.5 font-mono tabular-nums">
                              {proj.config.trackTitle || 'Untitled'} · {proj.cues.length} lyrics ·{' '}
                              {proj.config.aspectRatio} · {formatSavedDate(proj.updatedAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              data-testid={`load-project-${proj.id}`}
                              onClick={() => {
                                onLoadProject(proj);
                                setStatusMessage(`Loaded "${proj.name}".`);
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold text-[var(--studio-accent-ink)] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] rounded transition-colors whitespace-nowrap"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              title="Overwrite this slot with current studio state"
                              onClick={() => {
                                onSaveProject(proj.name);
                                setStatusMessage(`Updated "${proj.name}".`);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] bg-[var(--studio-elevated)] border border-[var(--studio-border)] rounded transition-colors whitespace-nowrap"
                            >
                              <RefreshCw className="w-3 h-3" aria-hidden="true" />
                              <span>Update</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete project ${proj.name}`}
                              onClick={() => onDeleteProject(proj.id)}
                              className="p-1 text-[var(--studio-ink-muted)] hover:text-red-400 rounded hover:bg-red-500/10 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-bg)]/80 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] rounded-lg transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

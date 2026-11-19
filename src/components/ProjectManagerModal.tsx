import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileJson,
  FolderOpen,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SavedStudioProject } from '../utils/projectLibrary';

interface ProjectManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: SavedStudioProject[];
  activeProjectName: string | null;
  defaultProjectName: string;
  onSaveProject: (name: string) => void;
  onLoadProject: (project: SavedStudioProject) => void;
  onDeleteProject: (id: string) => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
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
  onExportProjectJson,
  onImportProjectJson,
}: ProjectManagerModalProps) {
  const [nameDraft, setNameDraft] = useState(defaultProjectName);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNameDraft(activeProjectName || defaultProjectName || 'Untitled Project');
      setStatusMessage(null);
    }
  }, [isOpen, activeProjectName, defaultProjectName]);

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

  const handleSaveSubmit = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) return;
    onSaveProject(trimmed);
    setStatusMessage(`Saved "${trimmed}" to studio library.`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-manager-title"
      data-testid="project-manager-modal"
      className="fixed inset-0 z-50 bg-[#020408]/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderOpen className="w-4 h-4 text-[#00d8ff] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="project-manager-title"
                className="text-sm font-semibold text-[#f5f5f8] truncate"
              >
                Save &amp; Load Studio Projects
              </h2>
              <p className="text-[11px] text-[#8d96aa] truncate">
                Store full studio layouts, audio mastering chains, lyrics, and timeline cues locally or export as .json
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project manager"
            className="p-1.5 text-[#a0a5b4] hover:text-[#f5f5f8] rounded-md hover:bg-white/8 transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto studio-scroll">
          {/* Save Current Project */}
          <div className="space-y-2">
            <label
              htmlFor="project-name-input"
              className="block text-xs font-semibold text-[#f5f5f8]"
            >
              Save Current Session
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="project-name-input"
                data-testid="project-name-input"
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveSubmit();
                }}
                placeholder="Enter project name..."
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#07090e] border border-[rgba(234,241,255,0.14)] rounded-md text-[#f5f5f8] placeholder:text-[#6f788c] focus:outline-none focus:border-[#00d8ff]"
              />
              <button
                type="button"
                data-testid="save-project-slot-btn"
                disabled={!nameDraft.trim()}
                onClick={handleSaveSubmit}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] disabled:opacity-40 disabled:pointer-events-none rounded-[5px] transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save Project</span>
              </button>
            </div>
            {statusMessage && (
              <p
                data-testid="project-manager-status"
                className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300"
              >
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{statusMessage}</span>
              </p>
            )}
          </div>

          {/* External Project File Backup */}
          <div className="p-3.5 rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.1)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f5f5f8]">
                <FileJson className="w-3.5 h-3.5 text-[#00d8ff] shrink-0" aria-hidden="true" />
                <span>Portable Project File (.json)</span>
              </div>
              <p className="text-[11px] text-[#8d96aa] mt-0.5">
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2232] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                <span>Load .json</span>
              </button>
              <button
                type="button"
                data-testid="project-modal-export-json-btn"
                onClick={() => {
                  onExportProjectJson();
                  setStatusMessage('Downloaded project .json file.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2232] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                <span>Save .json</span>
              </button>
            </div>
          </div>

          {/* Saved Browser Projects */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#f5f5f8]">
                Saved Studio Library
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-[#8d96aa]">
                {projects.length} {projects.length === 1 ? 'project' : 'projects'}
              </span>
            </div>

            {projects.length === 0 ? (
              <div className="p-6 rounded-lg bg-[#07090e] border border-dashed border-[rgba(234,241,255,0.12)] text-center">
                <p className="text-xs text-[#a0a5b4]">No saved projects yet.</p>
                <p className="text-[11px] text-[#7b8394] mt-1">
                  Enter a name above and click Save Project to snapshot your current studio setup.
                </p>
              </div>
            ) : (
              <div
                data-testid="saved-projects-list"
                className="divide-y divide-[rgba(234,241,255,0.08)] rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.11)] overflow-hidden"
              >
                {projects.map((proj) => {
                  const isActive =
                    activeProjectName !== null &&
                    proj.name.toLowerCase() === activeProjectName.toLowerCase();
                  return (
                    <div
                      key={proj.id}
                      data-testid={`project-slot-${proj.id}`}
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#101521]/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#f5f5f8] truncate">
                            {proj.name}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-mono text-[#00d8ff] shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#8d96aa] truncate mt-0.5 font-mono tabular-nums">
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
                          className="px-2.5 py-1 text-[11px] font-semibold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded transition-colors whitespace-nowrap"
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
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#a0a5b4] hover:text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2232] border border-[rgba(234,241,255,0.12)] rounded transition-colors whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          <span>Update</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete project ${proj.name}`}
                          onClick={() => onDeleteProject(proj.id)}
                          className="p-1 text-[#8d96aa] hover:text-red-400 rounded hover:bg-red-500/10 transition-colors"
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
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-[#f5f5f8] bg-[#141821] hover:bg-[#1b2232] border border-[rgba(234,241,255,0.14)] rounded-[5px] transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

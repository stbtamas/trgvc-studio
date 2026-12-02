import { useEffect, useState } from 'react';
import {
  Check,
  CheckSquare,
  Clock,
  Download,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  appendTimecodedNoteLine,
  computeChecklistProgress,
  exportProductionNotesMarkdown,
  formatTimecodeStamp,
  type ChecklistCategory,
  type ProductionNotesState,
} from '../utils/productionNotes';

interface ProductionNotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectName: string;
  trackTitle?: string;
  artistName?: string;
  currentTimeSec: number;
  state: ProductionNotesState;
  onChangeState: (next: ProductionNotesState) => void;
  onResetState: () => void;
}

const CATEGORY_LABELS: Record<ChecklistCategory, string> = {
  audio: 'Audio',
  artwork: 'Artwork',
  lyrics: 'Lyrics',
  video: 'Video',
  release: 'Release',
};

export function ProductionNotesModal({
  isOpen,
  onClose,
  projectName,
  trackTitle,
  artistName,
  currentTimeSec,
  state,
  onChangeState,
  onResetState,
}: ProductionNotesModalProps) {
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskCategory, setNewTaskCategory] = useState<ChecklistCategory>('release');
  const [filterCategory, setFilterCategory] = useState<'all' | ChecklistCategory>('all');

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

  const progress = computeChecklistProgress(state.items);
  const visibleItems =
    filterCategory === 'all'
      ? state.items
      : state.items.filter((item) => item.category === filterCategory);

  const handleToggleItem = (id: string) => {
    onChangeState({
      ...state,
      items: state.items.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
      updatedAt: Date.now(),
    });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTaskText.trim();
    if (!cleaned) return;
    onChangeState({
      ...state,
      items: [
        ...state.items,
        {
          id: `chk-custom-${Date.now().toString(36)}`,
          category: newTaskCategory,
          label: cleaned,
          done: false,
          custom: true,
        },
      ],
      updatedAt: Date.now(),
    });
    setNewTaskText('');
  };

  const handleDeleteItem = (id: string) => {
    onChangeState({
      ...state,
      items: state.items.filter((item) => item.id !== id),
      updatedAt: Date.now(),
    });
  };

  const handleInsertTimecode = () => {
    onChangeState({
      ...state,
      notes: appendTimecodedNoteLine(state.notes, currentTimeSec),
      updatedAt: Date.now(),
    });
  };

  const handleExportMarkdown = () => {
    const md = exportProductionNotesMarkdown({
      projectName,
      trackTitle,
      artistName,
      state,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeBase = (projectName || 'trgvc-release')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.href = url;
    link.download = `${safeBase || 'trgvc-release'}-production-notes.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="production-notes-title"
      data-testid="production-notes-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden text-[var(--studio-ink)]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="production-notes-title" className="text-sm font-semibold truncate">
              Release Readiness Checklist &amp; Session Notes
            </h2>
            <p className="text-[11px] text-[var(--studio-ink-muted)] truncate font-mono tabular-nums">
              {projectName} · {progress.completed}/{progress.total} complete ({progress.percent}%)
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="production-notes-export-btn"
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-xs font-medium transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
              <span>Export .md</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close production checklist"
              className="p-1.5 rounded-md text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full bg-[var(--studio-bg)] shrink-0">
          <div
            className="h-full bg-[var(--studio-accent)] transition-all duration-300"
            style={{ width: `${progress.percent}%` }}
          />
        </div>

        {/* Two-Column Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--studio-border)] overflow-y-auto studio-scroll">
          {/* Left: Release Checklist */}
          <div className="p-5 flex flex-col gap-3.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--studio-ink)]">Release Checklist</h3>
              <button
                type="button"
                onClick={onResetState}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border)]">
              {(['all', 'audio', 'artwork', 'lyrics', 'video', 'release'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    filterCategory === cat
                      ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)]'
                      : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {cat === 'all' ? 'All' : CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 flex-1">
              {visibleItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-2.5 p-2.5 rounded-md bg-[var(--studio-bg)]/80 border border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] transition-colors"
                >
                  <button
                    type="button"
                    data-testid={`checklist-item-${item.id}`}
                    onClick={() => handleToggleItem(item.id)}
                    className="mt-0.5 text-[var(--studio-accent-strong)] shrink-0"
                    aria-label={item.done ? `Mark "${item.label}" incomplete` : `Mark "${item.label}" complete`}
                  >
                    {item.done ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Square className="w-4 h-4 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs leading-snug ${
                        item.done
                          ? 'line-through text-[var(--studio-ink-muted)]'
                          : 'text-[var(--studio-ink)]'
                      }`}
                    >
                      {item.label}
                    </div>
                    <div className="text-[10.5px] text-[var(--studio-ink-muted)] mt-0.5">
                      {CATEGORY_LABELS[item.category]}
                    </div>
                  </div>
                  {item.custom && (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      aria-label="Remove custom task"
                      className="p-1 text-[var(--studio-ink-muted)] hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Add Custom Task */}
            <form onSubmit={handleAddTask} className="flex items-center gap-1.5 pt-2 border-t border-[var(--studio-border)]">
              <select
                value={newTaskCategory}
                onChange={(e) => setNewTaskCategory(e.target.value as ChecklistCategory)}
                aria-label="New task category"
                className="px-2 py-1.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-[11px] text-[var(--studio-ink)]"
              >
                {(['audio', 'artwork', 'lyrics', 'video', 'release'] as const).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                data-testid="production-notes-new-task-input"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="Add custom release task..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
              />
              <button
                type="submit"
                data-testid="production-notes-add-task-btn"
                disabled={!newTaskText.trim()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-45 text-white text-xs font-semibold transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            </form>
          </div>

          {/* Right: Timestamped Session Notes */}
          <div className="p-5 flex flex-col gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--studio-ink)]">
                Timestamped Revision Notes
              </h3>
              <button
                type="button"
                data-testid="production-notes-stamp-btn"
                onClick={handleInsertTimecode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[11px] font-mono text-[var(--studio-ink)] transition-colors"
              >
                <Clock className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>Stamp {formatTimecodeStamp(currentTimeSec)}</span>
              </button>
            </div>

            <textarea
              data-testid="production-notes-textarea"
              value={state.notes}
              onChange={(e) =>
                onChangeState({
                  ...state,
                  notes: e.target.value,
                  updatedAt: Date.now(),
                })
              }
              placeholder="Write mix notes, lyric timing tweaks, color-grade revisions, or press 'Stamp' to insert the current audio timecode..."
              className="flex-1 min-h-[260px] w-full p-3 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs font-mono leading-relaxed text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] resize-none focus:outline-none focus:border-[var(--studio-accent)] studio-scroll"
            />

            <div className="flex items-center justify-between text-[11px] text-[var(--studio-ink-muted)]">
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <Check className="w-3 h-3" aria-hidden="true" />
                <span>Saved in active studio session</span>
              </span>
              <span className="font-mono tabular-nums">{state.notes.length} chars</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

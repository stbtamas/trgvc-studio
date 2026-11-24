import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Command, Search, X } from 'lucide-react';
import { filterStudioCommands, type StudioCommandItem } from '../utils/studioWorkflow';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: readonly StudioCommandItem[];
}

const CATEGORY_ORDER: readonly StudioCommandItem['category'][] = [
  'GPU & Safe',
  'Stage',
  'Lyrics',
  'Timeline',
  'Workspace',
  'Template',
  'Preset',
  'Palette',
  'Navigation',
  'Export',
];

const QUICK_FILTER_TABS: ReadonlyArray<{ id: 'all' | StudioCommandItem['category']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'GPU & Safe', label: 'GPU & Safe' },
  { id: 'Stage', label: 'Stage' },
  { id: 'Lyrics', label: 'Lyrics' },
  { id: 'Timeline', label: 'Timeline' },
  { id: 'Workspace', label: 'Workspace' },
  { id: 'Template', label: 'Templates' },
  { id: 'Palette', label: 'Palettes' },
  { id: 'Export', label: 'Export' },
];

export function CommandPaletteModal({
  isOpen,
  onClose,
  items,
}: CommandPaletteModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | StudioCommandItem['category']>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const filtered = useMemo(() => {
    const scoped =
      activeCategory === 'all' ? items : items.filter((it) => it.category === activeCategory);
    const matches = filterStudioCommands(scoped, query);
    return [...matches].sort((a, b) => {
      const catA = CATEGORY_ORDER.indexOf(a.category);
      const catB = CATEGORY_ORDER.indexOf(b.category);
      return catA - catB;
    });
  }, [items, query, activeCategory]);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setActiveCategory('all');
      setSelectedIndex(0);
      return;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex((prev) => {
      if (filtered.length === 0) return 0;
      return Math.min(prev, filtered.length - 1);
    });
  }, [filtered.length]);

  if (!isOpen) return null;

  const runSelected = (item: StudioCommandItem | undefined) => {
    if (!item) return;
    onClose();
    item.onSelect();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Studio Command Palette"
      data-testid="command-palette-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-start justify-center pt-[10vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--studio-border)]">
          <Search className="w-4 h-4 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  filtered.length === 0 ? 0 : (prev + 1) % filtered.length
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((prev) =>
                  filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                runSelected(filtered[selectedIndex]);
              }
            }}
            data-testid="command-palette-input"
            placeholder="Search Safe Mode, GPU profile, lyric batch tools, templates, palettes, or chapters..."
            className="flex-1 bg-transparent text-sm text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] focus:outline-none"
          />
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--studio-elevated)] border border-[var(--studio-border)] font-mono text-[10px] text-[var(--studio-ink-muted)]">
            <Command className="w-2.5 h-2.5" aria-hidden="true" />K
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1.5 rounded-lg text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-elevated)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Clean horizontal category filter bar */}
        <div
          role="tablist"
          aria-label="Filter command categories"
          className="px-3 py-2 border-b border-[var(--studio-border)] flex items-center gap-1 overflow-x-auto studio-scroll"
        >
          {QUICK_FILTER_TABS.map((tab) => {
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`command-cat-${tab.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                onClick={() => {
                  setActiveCategory(tab.id);
                  setSelectedIndex(0);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--studio-elevated)] text-[var(--studio-accent)] border border-[var(--studio-border-strong)]'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          role="listbox"
          aria-label="Matching studio commands"
          className="max-h-[54vh] overflow-y-auto studio-scroll py-2"
        >
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[var(--studio-ink-muted)]">
              No studio commands match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isHighlighted = idx === selectedIndex;
              const prevCategory = idx > 0 ? filtered[idx - 1].category : null;
              const showGroupHeader = item.category !== prevCategory;
              return (
                <div key={item.id}>
                  {showGroupHeader && (
                    <div className="px-4 pt-2.5 pb-1 text-[10px] font-mono font-medium uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
                      {item.category}
                    </div>
                  )}
                  <button
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    data-testid={`command-item-${item.id}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => runSelected(item)}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-2 text-xs text-left transition-colors ${
                      isHighlighted
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)]'
                        : 'text-[var(--studio-ink-secondary)] hover:bg-[var(--studio-elevated)]/60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0 truncate">
                      {item.isActive ? (
                        <Check className="w-3.5 h-3.5 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
                      ) : (
                        <span className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    {item.shortcut && (
                      <kbd className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] border border-[var(--studio-border)] font-mono text-[10px] text-[var(--studio-ink-muted)] shrink-0">
                        {item.shortcut}
                      </kbd>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--studio-border)] flex items-center justify-between text-[11px] font-mono text-[var(--studio-ink-muted)]">
          <span>↑↓ navigate · Enter run · Esc close</span>
          <span className="tabular-nums">{filtered.length} studio commands</span>
        </div>
      </div>
    </div>
  );
}

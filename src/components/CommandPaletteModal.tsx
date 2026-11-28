import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Command, Disc3, Film, Search, Sparkles, Star, X } from 'lucide-react';
import {
  PRESET_LOOK_CATEGORIES,
  type PresetLookCategory,
} from '../utils/presetGallery';
import {
  loadPinnedCommandIds,
  loadRecentCommandIds,
  prioritizeCommandsByPinsAndRecents,
  recordRecentCommandId,
  togglePinnedCommandId,
} from '../utils/renderPerfCache';
import { filterStudioCommands, type StudioCommandItem } from '../utils/studioWorkflow';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: readonly StudioCommandItem[];
}

const CATEGORY_ORDER: readonly StudioCommandItem['category'][] = [
  'Preset',
  'Color & LUT',
  'Social & Delivery',
  'Audio & Beat',
  'AI Studio',
  'GPU & Safe',
  'Stage',
  'Lyrics',
  'Timeline',
  'Workspace',
  'Template',
  'Palette',
  'Navigation',
  'Export',
];

const QUICK_FILTER_TABS: ReadonlyArray<{ id: 'all' | StudioCommandItem['category']; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'Preset', label: 'Presets' },
  { id: 'Color & LUT', label: 'Color & LUT' },
  { id: 'Social & Delivery', label: 'Social' },
  { id: 'Audio & Beat', label: 'Audio & Beat' },
  { id: 'AI Studio', label: 'AI Studio' },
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
  const [activePresetLook, setActivePresetLook] = useState<'all' | PresetLookCategory>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadPinnedCommandIds());
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentCommandIds());

  const presetLookCounts = useMemo(() => {
    const counts: Record<'all' | PresetLookCategory, number> = {
      all: 0,
      Cinema: 0,
      Modern: 0,
      Retro: 0,
    };
    for (const item of items) {
      if (item.category !== 'Preset') continue;
      counts.all += 1;
      if (
        item.subCategory &&
        (PRESET_LOOK_CATEGORIES as readonly string[]).includes(item.subCategory)
      ) {
        counts[item.subCategory as PresetLookCategory] += 1;
      }
    }
    return counts;
  }, [items]);

  const filtered = useMemo(() => {
    const matches = filterStudioCommands(items, query, {
      category: activeCategory,
      subCategory: activeCategory === 'Preset' ? activePresetLook : 'all',
    });
    const baseSorted = [...matches].sort((a, b) => {
      const catA = CATEGORY_ORDER.indexOf(a.category);
      const catB = CATEGORY_ORDER.indexOf(b.category);
      if (catA !== catB) return catA - catB;
      if (a.category === 'Preset' && b.category === 'Preset') {
        const subA = PRESET_LOOK_CATEGORIES.indexOf(a.subCategory as PresetLookCategory);
        const subB = PRESET_LOOK_CATEGORIES.indexOf(b.subCategory as PresetLookCategory);
        const normA = subA === -1 ? 999 : subA;
        const normB = subB === -1 ? 999 : subB;
        if (normA !== normB) return normA - normB;
      }
      return 0;
    });
    if (query.trim() || activeCategory !== 'all') {
      return baseSorted;
    }
    return prioritizeCommandsByPinsAndRecents(baseSorted, pinnedIds, recentIds);
  }, [items, query, activeCategory, activePresetLook, pinnedIds, recentIds]);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setActiveCategory('all');
      setActivePresetLook('all');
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
    setRecentIds((prev) => recordRecentCommandId(item.id, prev));
    onClose();
    item.onSelect();
  };

  const handleTogglePin = (e: React.MouseEvent, commandId: string) => {
    e.stopPropagation();
    setPinnedIds((prev) => togglePinnedCommandId(commandId, prev));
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
            placeholder="Search presets (Cinema, Modern, Retro), templates, palettes, or tools..."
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
          className="px-3 py-2 border-b border-[var(--studio-border)] flex flex-wrap items-center gap-1"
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
                  if (tab.id !== 'Preset') {
                    setActivePresetLook('all');
                  }
                  setSelectedIndex(0);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--studio-accent)]/14 text-[var(--studio-accent)] border border-[var(--studio-accent)]/45'
                    : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-elevated)]/60 border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Categorized Preset Look filter tabs (Cinema · Modern · Retro) */}
        {activeCategory === 'Preset' && presetLookCounts.all > 0 && (
          <div
            role="tablist"
            aria-label="Filter preset studio looks"
            data-testid="command-preset-subfilter-bar"
            className="px-3 py-2 border-b border-[var(--studio-border)] bg-[var(--studio-bg)]/55 flex items-center gap-1.5 overflow-x-auto studio-scroll"
          >
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--studio-ink-muted)] px-1.5 shrink-0">
              Studio Look
            </span>
            {(['all', ...PRESET_LOOK_CATEGORIES] as const).map((lookCat) => {
              const active = activePresetLook === lookCat;
              const label = lookCat === 'all' ? 'All Presets' : lookCat;
              const count = presetLookCounts[lookCat];
              const LookIcon =
                lookCat === 'Cinema'
                  ? Film
                  : lookCat === 'Modern'
                    ? Sparkles
                    : lookCat === 'Retro'
                      ? Disc3
                      : null;
              return (
                <button
                  key={lookCat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`command-preset-cat-${lookCat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                  onClick={() => {
                    setActivePresetLook(lookCat);
                    setSelectedIndex(0);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--studio-accent)]/16 text-[var(--studio-accent)] border border-[var(--studio-accent)]/45'
                      : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-elevated)]/60 border border-transparent'
                  }`}
                >
                  {LookIcon && <LookIcon className="w-3 h-3 shrink-0" aria-hidden="true" />}
                  <span>{label}</span>
                  <span className="font-mono text-[10px] opacity-75 tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        )}

        <div
          role="listbox"
          aria-label="Matching studio commands"
          className="max-h-[54vh] overflow-y-auto studio-scroll py-2"
        >
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[var(--studio-ink-muted)]">
              {query.trim()
                ? `No studio commands match “${query}”.`
                : 'No studio commands match this filter.'}
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isHighlighted = idx === selectedIndex;
              const isPinned = pinnedIds.includes(item.id);
              const isRecent = !isPinned && recentIds.includes(item.id);
              const showPinRecentGroup = !query.trim() && activeCategory === 'all';
              const groupKey =
                showPinRecentGroup && isPinned
                  ? 'Pinned Favorites'
                  : showPinRecentGroup && isRecent
                  ? 'Recently Used'
                  : item.category === 'Preset' && item.subCategory
                  ? `Preset · ${item.subCategory}`
                  : item.category;
              const prevItem = idx > 0 ? filtered[idx - 1] : null;
              const prevPinned = prevItem ? pinnedIds.includes(prevItem.id) : false;
              const prevRecent = prevItem ? !prevPinned && recentIds.includes(prevItem.id) : false;
              const prevGroupKey = !prevItem
                ? null
                : showPinRecentGroup && prevPinned
                ? 'Pinned Favorites'
                : showPinRecentGroup && prevRecent
                ? 'Recently Used'
                : prevItem.category === 'Preset' && prevItem.subCategory
                ? `Preset · ${prevItem.subCategory}`
                : prevItem.category;
              const showGroupHeader = groupKey !== prevGroupKey;
              return (
                <div key={item.id}>
                  {showGroupHeader && (
                    <div className="px-4 pt-2.5 pb-1 text-[10px] font-mono font-medium uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">
                      {groupKey}
                    </div>
                  )}
                  <div
                    role="option"
                    aria-selected={isHighlighted}
                    data-testid={`command-item-${item.id}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => runSelected(item)}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-2 text-xs text-left cursor-pointer transition-colors ${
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
                    <span className="inline-flex items-center gap-2 shrink-0">
                      {item.subCategory && activeCategory !== 'Preset' && (
                        <span className="font-mono text-[10px] text-[var(--studio-ink-muted)]">
                          {item.subCategory}
                        </span>
                      )}
                      {item.shortcut && (
                        <kbd className="px-1.5 py-0.5 rounded bg-[var(--studio-bg)] border border-[var(--studio-border)] font-mono text-[10px] text-[var(--studio-ink-muted)] shrink-0">
                          {item.shortcut}
                        </kbd>
                      )}
                      <button
                        type="button"
                        data-testid={`command-pin-${item.id}`}
                        aria-label={isPinned ? `Unpin ${item.label}` : `Pin ${item.label}`}
                        title={isPinned ? 'Unpin favorite' : 'Pin to top'}
                        onClick={(e) => handleTogglePin(e, item.id)}
                        className={`p-1 rounded transition-colors ${
                          isPinned
                            ? 'text-amber-400 hover:text-amber-300'
                            : 'text-[var(--studio-ink-muted)]/40 hover:text-[var(--studio-ink)]'
                        }`}
                      >
                        <Star
                          className="w-3 h-3"
                          fill={isPinned ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                      </button>
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--studio-border)] flex items-center justify-between text-[11px] font-mono text-[var(--studio-ink-muted)]">
          <span>↑↓ navigate · Enter run · ★ pin · Esc close</span>
          <span className="tabular-nums">{filtered.length} studio commands</span>
        </div>
      </div>
    </div>
  );
}

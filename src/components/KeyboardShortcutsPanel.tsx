import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Keyboard, Search, X } from 'lucide-react';
import {
  filterKeyboardShortcuts,
  getActiveKeyboardShortcuts,
  KEYBOARD_SHORTCUT_CATEGORIES,
  type ActiveShortcutContext,
  type KeyboardShortcutCategoryId,
} from '../utils/keyboard';
import { STUDIO_EASE } from '../utils/motionPresets';

interface KeyboardShortcutsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  context: ActiveShortcutContext;
}

export function KeyboardShortcutsPanel({
  isOpen,
  onClose,
  context,
}: KeyboardShortcutsPanelProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<KeyboardShortcutCategoryId | 'all'>('all');

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setSelectedCategory('all');
    }
  }, [isOpen]);

  const allShortcuts = useMemo(
    () => getActiveKeyboardShortcuts(context),
    [context]
  );

  const activeCount = useMemo(
    () => allShortcuts.filter((item) => item.isActive !== false).length,
    [allShortcuts]
  );

  const filteredShortcuts = useMemo(
    () => filterKeyboardShortcuts(allShortcuts, searchQuery, selectedCategory),
    [allShortcuts, searchQuery, selectedCategory]
  );

  const groupedCategories = useMemo(() => {
    return KEYBOARD_SHORTCUT_CATEGORIES.map((category) => ({
      ...category,
      items: filteredShortcuts.filter((item) => item.category === category.id),
    })).filter((group) => group.items.length > 0);
  }, [filteredShortcuts]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          data-testid="keyboard-shortcuts-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: STUDIO_EASE }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              onClose();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/72 backdrop-blur-sm"
        >
          <motion.div
            id="keyboard-shortcuts-panel"
            data-testid="keyboard-shortcuts-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="keyboard-shortcuts-title"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
            transition={{ duration: 0.18, ease: STUDIO_EASE }}
            className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl bg-[#0c0f16] border border-[rgba(234,241,255,0.16)] shadow-[0_24px_72px_rgba(0,0,0,0.84)] overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[rgba(234,241,255,0.1)] bg-[#10141e]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-md bg-[var(--studio-accent)]/12 border border-[var(--studio-accent)]/35 flex items-center justify-center shrink-0">
                  <Keyboard className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="keyboard-shortcuts-title"
                    className="text-sm font-semibold text-[#f5f5f8] tracking-tight"
                  >
                    Keyboard Shortcuts
                  </h2>
                  <p
                    data-testid="shortcuts-active-summary"
                    className="text-[11px] text-[#8d95a6] font-mono tabular-nums"
                  >
                    {activeCount} of {allShortcuts.length} hotkeys active in current studio state
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="shortcuts-close-btn"
                onClick={onClose}
                aria-label="Close keyboard shortcuts"
                className="p-1.5 rounded-md text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 border border-transparent hover:border-[rgba(234,241,255,0.14)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Search & Category Filter Toolbar */}
            <div className="px-5 py-2.5 border-b border-[rgba(234,241,255,0.08)] bg-[var(--studio-panel)] flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-3.5 h-3.5 text-[#7b8394] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  data-testid="shortcuts-search-input"
                  aria-label="Filter keyboard shortcuts"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter hotkeys by key or action..."
                  className="w-full pl-8 pr-8 py-1.5 text-xs bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] rounded-md text-[#f5f5f8] placeholder:text-[#7b8394] focus:outline-none focus:border-[var(--studio-accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    data-testid="shortcuts-clear-search-btn"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear shortcut filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#7b8394] hover:text-[#f5f5f8]"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div
                role="tablist"
                aria-label="Shortcut categories"
                className="flex items-center gap-1 overflow-x-auto shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === 'all'}
                  onClick={() => setSelectedCategory('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                    selectedCategory === 'all'
                      ? 'text-[var(--studio-accent-strong)] bg-[var(--studio-accent)]/12 border-[var(--studio-accent)]/45'
                      : 'text-[#8d95a6] hover:text-[#f5f5f8] bg-[#10141e] border-[rgba(234,241,255,0.1)]'
                  }`}
                >
                  All
                </button>
                {KEYBOARD_SHORTCUT_CATEGORIES.map((category) => {
                  const shortLabel = category.label.split(' ')[0];
                  const isSelected = selectedCategory === category.id;
                  return (
                    <button
                      key={category.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setSelectedCategory(category.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                        isSelected
                          ? 'text-[var(--studio-accent-strong)] bg-[var(--studio-accent)]/12 border-[var(--studio-accent)]/45'
                          : 'text-[#8d95a6] hover:text-[#f5f5f8] bg-[#10141e] border-[rgba(234,241,255,0.1)]'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Shortcut Grid */}
            <div className="flex-1 overflow-y-auto p-4">
              {groupedCategories.length === 0 ? (
                <div className="py-12 text-center space-y-2.5">
                  <p className="text-xs text-[#a0a5b4]">
                    No shortcuts match &ldquo;{searchQuery}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('all');
                    }}
                    className="px-3 py-1.5 rounded-md text-[11px] font-medium text-[var(--studio-accent-strong)] bg-[var(--studio-accent)]/10 border border-[var(--studio-accent)]/35 hover:bg-[var(--studio-accent)]/18 transition-colors"
                  >
                    Reset filter
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {groupedCategories.map((group) => (
                    <section
                      key={group.id}
                      data-testid={`shortcuts-category-${group.id}`}
                      aria-label={group.label}
                      className="rounded-lg bg-[#10141e] border border-[rgba(234,241,255,0.09)] overflow-hidden"
                    >
                      <div className="px-3.5 py-1.5 border-b border-[rgba(234,241,255,0.08)] bg-[#131824] flex items-center justify-between">
                        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#9aa3b5]">
                          {group.label}
                        </h3>
                        <span className="font-mono text-[10px] text-[#6d7688]">
                          {group.items.length}
                        </span>
                      </div>
                      <ul className="divide-y divide-[rgba(234,241,255,0.06)]">
                        {group.items.map((item) => {
                          const inactive = item.isActive === false;
                          const statusClass =
                            item.liveTone === 'engaged'
                              ? 'text-[var(--studio-accent-strong)]'
                              : item.liveTone === 'inactive'
                                ? 'text-[#666f80]'
                                : 'text-[#848e9f]';

                          return (
                            <li
                              key={item.id}
                              data-testid={`shortcut-row-${item.id}`}
                              data-active={inactive ? 'false' : 'true'}
                              className={`px-3.5 py-2 flex items-center justify-between gap-3 ${
                                inactive ? 'opacity-65' : ''
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs text-[#e8ecf4] leading-snug">
                                  {item.description}
                                </div>
                                {item.liveStatus && (
                                  <div
                                    data-testid={`shortcut-status-${item.id}`}
                                    className={`font-mono text-[10px] leading-tight mt-0.5 ${statusClass}`}
                                  >
                                    {item.liveStatus}
                                  </div>
                                )}
                              </div>

                              <span className="inline-flex items-center gap-1 shrink-0">
                                {item.keys.map((keyLabel, idx) => (
                                  <span
                                    key={`${item.id}-${keyLabel}`}
                                    className="inline-flex items-center gap-1"
                                  >
                                    {idx > 0 && item.keyJoiner === '+' && (
                                      <span className="text-[10px] text-[#7b8394]">+</span>
                                    )}
                                    <kbd className="font-mono text-[10.5px] font-medium text-[#f5f5f8] bg-[#181e2c] border border-[rgba(234,241,255,0.18)] shadow-[inset_0_-1px_0_rgba(0,0,0,0.65)] rounded-md px-1.5 py-0.5 min-w-[24px] text-center">
                                      {keyLabel}
                                    </kbd>
                                  </span>
                                ))}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-2.5 border-t border-[rgba(234,241,255,0.09)] bg-[var(--studio-panel)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7b8394]">
              <span className="inline-flex items-center gap-1.5">
                Press
                <kbd className="font-mono text-[10px] text-[#d5dbe6] bg-[#161b27] border border-[rgba(234,241,255,0.15)] rounded px-1.5 py-0.5">
                  ?
                </kbd>
                or
                <kbd className="font-mono text-[10px] text-[#d5dbe6] bg-[#161b27] border border-[rgba(234,241,255,0.15)] rounded px-1.5 py-0.5">
                  Esc
                </kbd>
                to close
              </span>
              <span>Hotkeys pause automatically while typing in text fields</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

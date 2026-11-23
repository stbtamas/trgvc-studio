import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Command, Search, X } from 'lucide-react';
import { filterStudioCommands, type StudioCommandItem } from '../utils/studioWorkflow';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: readonly StudioCommandItem[];
}

const CATEGORY_ORDER: readonly StudioCommandItem['category'][] = [
  'Stage',
  'Template',
  'Preset',
  'Palette',
  'Navigation',
  'Export',
];

export function CommandPaletteModal({
  isOpen,
  onClose,
  items,
}: CommandPaletteModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const filtered = useMemo(() => {
    const matches = filterStudioCommands(items, query);
    return [...matches].sort((a, b) => {
      const catA = CATEGORY_ORDER.indexOf(a.category);
      const catB = CATEGORY_ORDER.indexOf(b.category);
      return catA - catB;
    });
  }, [items, query]);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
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
      className="fixed inset-0 z-50 bg-[#020408]/80 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl bg-[#0d111a] border border-[rgba(234,241,255,0.16)] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-[rgba(234,241,255,0.1)] bg-[#090c12]">
          <Search className="w-4 h-4 text-[#00d8ff] shrink-0" aria-hidden="true" />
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
            placeholder="Jump to template, palette, preset, cinema FX, or action..."
            className="flex-1 bg-transparent text-xs text-[#f5f5f8] placeholder-[#7b8394] focus:outline-none"
          />
          <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#141821] border border-[rgba(234,241,255,0.12)] font-mono text-[10px] text-[#8d96aa]">
            <Command className="w-2.5 h-2.5" aria-hidden="true" />K
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 rounded text-[#8d96aa] hover:text-[#f5f5f8] hover:bg-white/8 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          role="listbox"
          aria-label="Matching studio commands"
          className="max-h-[54vh] overflow-y-auto studio-scroll py-1.5"
        >
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#8d96aa]">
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
                    <div className="px-3.5 pt-2 pb-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[#7b8394]">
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
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-xs text-left transition-colors ${
                      isHighlighted
                        ? 'bg-[#172033] text-[#f5f5f8]'
                        : 'text-[#cbd3e3] hover:bg-[#131926]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      {item.isActive ? (
                        <Check className="w-3.5 h-3.5 text-[#00d8ff] shrink-0" aria-hidden="true" />
                      ) : (
                        <span className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    {item.shortcut && (
                      <kbd className="px-1.5 py-0.5 rounded bg-[#07090e] border border-[rgba(234,241,255,0.12)] font-mono text-[10px] text-[#98a1b5] shrink-0">
                        {item.shortcut}
                      </kbd>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-2 border-t border-[rgba(234,241,255,0.09)] bg-[#090c12] flex items-center justify-between text-[10px] font-mono text-[#7b8394]">
          <span>↑↓ navigate · Enter run · Esc close</span>
          <span className="tabular-nums">{filtered.length} commands</span>
        </div>
      </div>
    </div>
  );
}

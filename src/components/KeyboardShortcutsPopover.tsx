import { Keyboard } from 'lucide-react';

interface KeyboardShortcutsPopoverProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose?: () => void;
}

/**
 * Timeline trigger button for the dedicated top-level KeyboardShortcutsPanel.
 */
export function KeyboardShortcutsPopover({
  isOpen,
  onToggle,
}: KeyboardShortcutsPopoverProps) {
  return (
    <div className="relative flex items-center">
      <button
        type="button"
        data-testid="shortcuts-toggle-btn"
        onClick={onToggle}
        aria-label="Keyboard shortcuts"
        aria-expanded={isOpen}
        aria-controls="keyboard-shortcuts-panel"
        title="Keyboard shortcuts (?)"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
          isOpen
            ? 'text-[var(--studio-accent-strong)] bg-[var(--studio-accent)]/12 border-[var(--studio-accent)]/45'
            : 'text-[#a0a5b4] hover:text-[#f5f5f8] bg-[var(--studio-bg)] hover:bg-[#141821] border-[rgba(234,241,255,0.11)]'
        }`}
      >
        <Keyboard className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
        <span className="hidden sm:inline">Shortcuts</span>
        <kbd className="hidden md:inline-block font-mono text-[10px] text-[#7b8394] bg-[#10131b] border border-[rgba(234,241,255,0.1)] rounded px-1 py-0.2">
          ?
        </kbd>
      </button>
    </div>
  );
}

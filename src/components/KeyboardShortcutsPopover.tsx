import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Keyboard, X } from 'lucide-react';
import { KEYBOARD_SHORTCUT_ITEMS } from '../utils/keyboard';
import { STUDIO_EASE } from '../utils/motionPresets';

interface KeyboardShortcutsPopoverProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}

export function KeyboardShortcutsPopover({
  isOpen,
  onToggle,
  onClose,
}: KeyboardShortcutsPopoverProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        onClose();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen, onClose]);

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        type="button"
        data-testid="shortcuts-toggle-btn"
        onClick={onToggle}
        aria-label="Keyboard shortcuts"
        aria-expanded={isOpen}
        aria-controls="keyboard-shortcuts-popover"
        title="Keyboard shortcuts (?)"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[5px] text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff] ${
          isOpen
            ? 'text-[#00d8ff] bg-[#00d8ff]/12 border-[#00d8ff]/45'
            : 'text-[#a0a5b4] hover:text-[#f5f5f8] bg-[#07090e] hover:bg-[#141821] border-[rgba(234,241,255,0.11)]'
        }`}
      >
        <Keyboard className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
        <span className="hidden sm:inline">Shortcuts</span>
        <kbd className="hidden md:inline-block font-mono text-[10px] text-[#7b8394] bg-[#10131b] border border-[rgba(234,241,255,0.1)] rounded px-1 py-0.2">
          ?
        </kbd>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="keyboard-shortcuts-popover"
            data-testid="keyboard-shortcuts-popover"
            role="region"
            aria-label="Keyboard shortcuts"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: STUDIO_EASE }}
            className="absolute bottom-full right-0 mb-2.5 z-30 w-72 sm:w-80 rounded-lg bg-[#0b0d13]/96 backdrop-blur-xl border border-[rgba(234,241,255,0.16)] shadow-[0_18px_48px_rgba(0,0,0,0.72)] p-3.5"
          >
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[rgba(234,241,255,0.09)]">
              <div className="flex items-center gap-2">
                <Keyboard className="w-3.5 h-3.5 text-[#00d8ff]" aria-hidden="true" />
                <h3 className="text-xs font-semibold text-[#f5f5f8] tracking-wide">
                  Keyboard Shortcuts
                </h3>
              </div>
              <button
                type="button"
                data-testid="shortcuts-close-btn"
                onClick={onClose}
                aria-label="Close keyboard shortcuts"
                className="p-1 rounded text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/8 transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <ul className="space-y-2">
              {KEYBOARD_SHORTCUT_ITEMS.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 text-[11px]"
                >
                  <span className="text-[#a0a5b4]">{item.description}</span>
                  <span className="inline-flex items-center gap-1 shrink-0">
                    {item.keys.map((keyLabel, idx) => (
                      <span key={keyLabel} className="inline-flex items-center gap-1">
                        {idx > 0 && item.id === 'seek-1s' && (
                          <span className="text-[#7b8394]">+</span>
                        )}
                        <kbd className="font-mono text-[10px] text-[#f5f5f8] bg-[#141821] border border-[rgba(234,241,255,0.16)] rounded px-1.5 py-0.5 min-w-[22px] text-center">
                          {keyLabel}
                        </kbd>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

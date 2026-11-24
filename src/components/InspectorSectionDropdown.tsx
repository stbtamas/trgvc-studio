import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { STUDIO_EASE } from '../utils/motionPresets';
import type { InspectorSectionId } from '../utils/inspectorSections';

interface InspectorSectionDropdownProps {
  id: InspectorSectionId;
  domId: string;
  title: string;
  description: string;
  summary: string;
  icon: ReactNode;
  isOpen: boolean;
  isModified: boolean;
  resetLabel?: string;
  resetTitle?: string;
  onToggle: (id: InspectorSectionId) => void;
  onReset: (id: InspectorSectionId) => void;
  children: ReactNode;
}

export function InspectorSectionDropdown({
  id,
  domId,
  title,
  description,
  summary,
  icon,
  isOpen,
  isModified,
  resetLabel = 'Reset',
  resetTitle,
  onToggle,
  onReset,
  children,
}: InspectorSectionDropdownProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const bodyId = `section-body-${id}`;

  return (
    <section
      id={domId}
      data-testid={`inspector-section-${id}`}
      data-open={isOpen ? 'true' : 'false'}
      className={`rounded-xl border transition-colors ${
        isOpen
          ? 'bg-[var(--studio-panel)] border-[var(--studio-border-strong)]'
          : 'bg-transparent border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
      }`}
    >
      <button
        type="button"
        data-testid={`section-toggle-${id}`}
        aria-expanded={isOpen}
        aria-controls={bodyId}
        onClick={() => onToggle(id)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className={`shrink-0 transition-colors ${
              isOpen || isModified ? 'text-[var(--studio-accent)]' : 'text-[var(--studio-ink-muted)]'
            }`}
            aria-hidden="true"
          >
            {icon}
          </span>
          <span className="text-[12.5px] font-semibold text-[var(--studio-ink)] tracking-tight truncate">
            {title}
          </span>
        </span>

        <span className="flex items-center gap-2 shrink-0 min-w-0 max-w-[50%]">
          <span
            data-testid={`section-summary-${id}`}
            className={`text-[11px] font-mono tabular-nums truncate ${
              isModified ? 'text-[var(--studio-accent)]' : 'text-[var(--studio-ink-muted)]'
            }`}
          >
            {summary}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 text-[var(--studio-ink-muted)] transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[var(--studio-accent)]' : ''
            }`}
            aria-hidden="true"
          />
        </span>
      </button>

      {isOpen && (
        <motion.div
          id={bodyId}
          data-testid={`section-body-${id}`}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14, ease: STUDIO_EASE }}
          className="px-3.5 pb-4 pt-2.5 border-t border-[var(--studio-border)] space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-[11.5px] text-[var(--studio-ink-muted)] leading-relaxed">
              {description}
            </p>
            <button
              type="button"
              data-testid={`reset-section-${id}`}
              aria-label={`Reset ${title}`}
              title={resetTitle ?? (isModified ? `Reset ${title} to default` : `${title} is at default`)}
              disabled={!isModified}
              onClick={() => onReset(id)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded-md border border-[var(--studio-border)] bg-[var(--studio-elevated)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:border-[var(--studio-accent)] disabled:opacity-30 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
            >
              <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
              <span>{resetLabel}</span>
            </button>
          </div>
          {children}
        </motion.div>
      )}
    </section>
  );
}

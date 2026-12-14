import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronRight, RotateCcw } from 'lucide-react';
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
      className="border-b border-[var(--studio-border)] last:border-b-0"
    >
      <div className="flex items-center justify-between gap-1.5 pr-1">
        <button
          type="button"
          data-testid={`section-toggle-${id}`}
          aria-expanded={isOpen}
          aria-controls={bodyId}
          title={description}
          onClick={() => onToggle(id)}
          className="flex-1 min-w-0 px-2 py-2.5 flex items-center justify-between gap-2 text-left transition-colors hover:bg-[var(--studio-hover)]/45 rounded-[4px] focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
        >
          <span className="flex items-center gap-2 min-w-0">
            <ChevronRight
              className={`w-3.5 h-3.5 shrink-0 text-[var(--studio-ink-muted)] transition-transform duration-150 ${
                isOpen ? 'rotate-90 text-[var(--studio-accent-strong)]' : ''
              }`}
              aria-hidden="true"
            />
            <span
              className={`shrink-0 transition-colors ${
                isOpen || isModified
                  ? 'text-[var(--studio-accent-strong)]'
                  : 'text-[var(--studio-ink-muted)]'
              }`}
              aria-hidden="true"
            >
              {icon}
            </span>
            <span className="text-[12.5px] font-semibold text-[var(--studio-ink)] tracking-tight truncate">
              {title}
            </span>
          </span>

          <span
            data-testid={`section-summary-${id}`}
            className={`text-[10.5px] font-mono tabular-nums truncate max-w-[38%] ${
              isModified ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'
            }`}
          >
            {summary}
          </span>
        </button>

        {isOpen && isModified && (
          <button
            type="button"
            data-testid={`reset-section-${id}`}
            aria-label={`Reset ${title}`}
            title={resetTitle ?? `Reset ${title} to default`}
            onClick={() => onReset(id)}
            className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-medium rounded-[3px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)]"
          >
            <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
            <span>{resetLabel}</span>
          </button>
        )}
      </div>

      {isOpen && (
        <motion.div
          id={bodyId}
          data-testid={`section-body-${id}`}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12, ease: STUDIO_EASE }}
          className="px-2.5 pb-3.5 pt-1 space-y-3"
        >
          {children}
        </motion.div>
      )}
    </section>
  );
}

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
      className={`rounded-lg border transition-colors ${
        isOpen
          ? 'bg-[#0c1018] border-[rgba(234,241,255,0.13)]'
          : 'bg-[#090c13]/70 border-[rgba(234,241,255,0.07)] hover:border-[rgba(234,241,255,0.14)]'
      }`}
    >
      <button
        type="button"
        data-testid={`section-toggle-${id}`}
        aria-expanded={isOpen}
        aria-controls={bodyId}
        onClick={() => onToggle(id)}
        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className={`shrink-0 transition-colors ${
              isOpen || isModified ? 'text-[#00d8ff]' : 'text-[#7f899f]'
            }`}
            aria-hidden="true"
          >
            {icon}
          </span>
          <span className="text-xs font-semibold text-[#f5f5f8] tracking-wide truncate">
            {title}
          </span>
          {isModified && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-[#00d8ff] shrink-0"
              title="Modified from default"
              aria-hidden="true"
            />
          )}
        </span>

        <span className="flex items-center gap-1.5 shrink-0 min-w-0 max-w-[52%]">
          <span
            data-testid={`section-summary-${id}`}
            className="text-[11px] font-mono tabular-nums text-[#82e5ff]/90 truncate"
          >
            {summary}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 text-[#7f899f] transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[#00d8ff]' : ''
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
          className="px-3 pb-3.5 pt-2 border-t border-[rgba(234,241,255,0.07)] space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] text-[#8d96aa] leading-relaxed">
              {description}
            </p>
            <button
              type="button"
              data-testid={`reset-section-${id}`}
              aria-label={`Reset ${title}`}
              title={resetTitle ?? (isModified ? `Reset ${title} to default` : `${title} is at default`)}
              disabled={!isModified}
              onClick={() => onReset(id)}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border border-[rgba(234,241,255,0.12)] bg-[#07090e] text-[#a0a5b4] hover:text-[#f5f5f8] hover:border-[#00d8ff]/45 disabled:opacity-30 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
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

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
      className="border-b border-[rgba(234,241,255,0.09)] last:border-b-0"
    >
      <div className="flex items-start justify-between gap-2 py-2.5">
        <button
          type="button"
          data-testid={`section-toggle-${id}`}
          aria-expanded={isOpen}
          aria-controls={bodyId}
          onClick={() => onToggle(id)}
          className="flex-1 min-w-0 flex items-start gap-2.5 text-left rounded-md py-0.5 pr-1 hover:bg-white/[0.02] transition-colors focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
        >
          <span
            className={`mt-0.5 shrink-0 transition-colors ${
              isOpen || isModified ? 'text-[#00d8ff]' : 'text-[#8d96aa]'
            }`}
            aria-hidden="true"
          >
            {icon}
          </span>

          <span className="flex-1 min-w-0">
            <span className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#f5f5f8] tracking-wide truncate">
                {title}
              </span>
              <span className="inline-flex items-center gap-1.5 shrink-0">
                <span
                  data-testid={`section-summary-${id}`}
                  className="text-[11px] text-[#a0a5b4] font-mono tabular-nums truncate max-w-[105px]"
                >
                  {summary}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#8d96aa] transition-transform duration-150 ${
                    isOpen ? 'rotate-180 text-[#00d8ff]' : ''
                  }`}
                  aria-hidden="true"
                />
              </span>
            </span>
            <span className="block text-[11px] text-[#8d96aa] leading-snug mt-0.5">
              {description}
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid={`reset-section-${id}`}
          aria-label={`Reset ${title}`}
          title={resetTitle ?? (isModified ? `Reset ${title} to default` : `${title} is at default`)}
          disabled={!isModified}
          onClick={() => onReset(id)}
          className="mt-0.5 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[rgba(234,241,255,0.12)] bg-[#07090e] text-[#a0a5b4] hover:text-[#f5f5f8] hover:border-[#00d8ff]/45 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00d8ff]"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>{resetLabel}</span>
        </button>
      </div>

      {isOpen && (
        <motion.div
          id={bodyId}
          data-testid={`section-body-${id}`}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14, ease: STUDIO_EASE }}
          className="pt-1 pb-4 space-y-3"
        >
          {children}
        </motion.div>
      )}
    </section>
  );
}

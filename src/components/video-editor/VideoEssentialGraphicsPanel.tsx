import { useState } from 'react';
import { LayoutTemplate } from 'lucide-react';
import {
  ESSENTIAL_GRAPHIC_TEMPLATES,
  type EssentialGraphicTemplateSpec,
} from '../../utils/videoNleStudioPlus';

export interface VideoEssentialGraphicsPanelProps {
  onApplyTemplate: (template: EssentialGraphicTemplateSpec) => void;
}

const CATEGORIES = ['All', 'Lower Third', 'Title', 'Social', 'Broadcast'] as const;

export function VideoEssentialGraphicsPanel({
  onApplyTemplate,
}: VideoEssentialGraphicsPanelProps) {
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>('All');

  const visible =
    cat === 'All'
      ? ESSENTIAL_GRAPHIC_TEMPLATES
      : ESSENTIAL_GRAPHIC_TEMPLATES.filter((t) => t.category === cat);

  return (
    <section
      data-testid="video-essential-graphics-panel"
      className="p-2.5 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5">
          <LayoutTemplate className="w-3.5 h-3.5 text-[#4da6ff]" aria-hidden="true" />
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            Essential Graphics Templates
          </h4>
        </div>
        <span className="text-[10px] text-[var(--studio-ink-muted)]">1-Click Apply</span>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {CATEGORIES.map((c) => {
          const active = cat === c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`px-2 py-0.5 rounded-md text-[10px] whitespace-nowrap border ${
                active
                  ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white font-semibold'
                  : 'bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-white'
              }`}
            >
              {c}
            </button>
          );
        })}
      </div>

      {/* Clean 2-Column Visual Template Cards */}
      <div className="grid grid-cols-2 gap-1.5">
        {visible.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            data-testid={`graphic-tpl-${tpl.id}`}
            onClick={() => onApplyTemplate(tpl)}
            className="p-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] hover:border-[var(--studio-accent)]/70 text-left transition-colors space-y-1"
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: tpl.patch.accentColor ?? '#2680eb' }}
              />
              <span className="text-[9px] uppercase tracking-wider text-[var(--studio-ink-muted)] truncate">
                {tpl.category}
              </span>
            </div>
            <div className="text-[10.5px] font-semibold text-[var(--studio-ink)] leading-tight truncate">
              {tpl.label}
            </div>
            <div className="text-[9.5px] text-[var(--studio-ink-muted)] leading-snug line-clamp-2">
              {tpl.description}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

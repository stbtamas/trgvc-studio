import { Wand2 } from 'lucide-react';
import {
  AI_STYLE_MODIFIERS,
  enhanceStudioPrompt,
  type AiPromptCategory,
} from '../../utils/studioEverySectionPro';

export interface AiPromptTemplatesBarProps {
  category: AiPromptCategory;
  currentPrompt: string;
  onUpdatePrompt: (nextPrompt: string) => void;
}

export function AiPromptTemplatesBar({
  category,
  currentPrompt,
  onUpdatePrompt,
}: AiPromptTemplatesBarProps) {
  const modifiers = AI_STYLE_MODIFIERS[category] ?? [];

  return (
    <div
      data-testid={`ai-style-enhancer-${category}`}
      className="space-y-1.5 pt-1"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--studio-ink-secondary)]">
          <Wand2 className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>Style Enhancers (Click to Append)</span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {modifiers.map((mod) => {
          const alreadyApplied = currentPrompt
            .toLowerCase()
            .includes(mod.addition.toLowerCase());
          return (
            <button
              key={mod.id}
              type="button"
              data-testid={`ai-modifier-${category}-${mod.id}`}
              onClick={() =>
                onUpdatePrompt(enhanceStudioPrompt(currentPrompt, mod.id, category))
              }
              className={`px-2.5 py-1 rounded-[4px] text-[11px] font-medium border transition-colors whitespace-nowrap ${
                alreadyApplied
                  ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                  : 'bg-[var(--studio-panel)] hover:bg-[var(--studio-elevated)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
              }`}
            >
              {alreadyApplied ? `✓ ${mod.label}` : `+ ${mod.label}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

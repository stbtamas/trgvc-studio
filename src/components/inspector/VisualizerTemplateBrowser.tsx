import { useState } from 'react';
import {
  Activity,
  AudioLines,
  BarChart3,
  Circle,
  CircleDot,
  Compass,
  Disc3,
  Flame,
  GitBranch,
  Grid3x3,
  Hexagon,
  LayoutGrid,
  Mountain,
  Orbit,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Waves,
  Wind,
} from 'lucide-react';
import { VISUALIZER_TEMPLATES, type TemplateDefinition } from '../../constants/presets';
import type { VisualizerTemplateCategoryId, VisualizerTemplateId } from '../../types';
import { VISUALIZER_TEMPLATE_CATEGORIES } from '../../utils/visualizerStagePolish';

export function VisualizerTemplateIcon({ id }: { id: VisualizerTemplateId }) {
  switch (id) {
    case 'radial-pulse':
      return <CircleDot className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'liquid-halo':
      return <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'mirror-horizon':
      return <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'studio-vu-bars':
      return <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'spectrum-bars':
      return <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'waveform-horizon':
      return <AudioLines className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'kinetic-vinyl':
      return <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'neon-wave':
      return <Waves className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'orbit-particles':
      return <Orbit className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'mirror-matrix':
      return <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'tunnel-rings':
      return <Hexagon className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'filter-floor':
      return <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'silk-aurora':
      return <Wind className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'halo-eclipse':
      return <Circle className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'harmonic-bars':
      return <Activity className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'prism-crest':
      return <Mountain className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'starfield-ring':
      return <Sun className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'cyber-grid':
      return <Grid3x3 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'dna-helix':
      return <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'liquid-orb':
      return <Flame className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'poly-mandala':
      return <Compass className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

export interface VisualizerTemplateBrowserProps {
  selectedTemplate: VisualizerTemplateId;
  onSelectTemplate: (id: VisualizerTemplateId) => void;
}

export function VisualizerTemplateBrowser({
  selectedTemplate,
  onSelectTemplate,
}: VisualizerTemplateBrowserProps) {
  const [activeCategory, setActiveCategory] = useState<VisualizerTemplateCategoryId>('all');

  const filteredTemplates: TemplateDefinition[] =
    activeCategory === 'all'
      ? VISUALIZER_TEMPLATES
      : VISUALIZER_TEMPLATES.filter((t) => t.category === activeCategory);

  const activeTemplate =
    VISUALIZER_TEMPLATES.find((t) => t.id === selectedTemplate) ?? VISUALIZER_TEMPLATES[0];

  return (
    <div className="space-y-2.5" data-testid="visualizer-template-browser">
      {/* Category Filter Row */}
      <div
        role="tablist"
        aria-label="Visualizer template categories"
        className="flex flex-wrap items-center gap-1"
      >
        {VISUALIZER_TEMPLATE_CATEGORIES.map((cat) => {
          const isSelected = activeCategory === cat.id;
          const count =
            cat.id === 'all'
              ? VISUALIZER_TEMPLATES.length
              : VISUALIZER_TEMPLATES.filter((t) => t.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              title={cat.id === 'abstract' ? '3D & Abstract' : cat.label}
              data-testid={`template-category-${cat.id}`}
              onClick={() => setActiveCategory(cat.id)}
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                isSelected
                  ? 'bg-[var(--studio-accent)]/18 text-[var(--studio-ink)] border border-[var(--studio-accent)]/60'
                  : 'bg-[var(--studio-bg)] text-[var(--studio-ink-muted)] border border-[var(--studio-border)] hover:text-[var(--studio-ink)] hover:border-[var(--studio-border-strong)]'
              }`}
            >
              <span>{cat.label}</span>
              <span className="font-mono tabular-nums text-[9.5px] opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Crisp 2-Column Categorized Template Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        {filteredTemplates.map((tpl) => {
          const active = selectedTemplate === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              data-testid={`template-card-${tpl.id}`}
              title={tpl.description}
              onClick={() => onSelectTemplate(tpl.id)}
              aria-pressed={active}
              className={`text-left px-2.5 py-2 rounded-[5px] border transition-colors focus-visible:outline-2 focus-visible:outline-[var(--studio-accent)] ${
                active
                  ? 'bg-[var(--studio-accent)]/14 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                  : 'bg-[var(--studio-bg)]/80 border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:border-[var(--studio-border-strong)] hover:bg-[var(--studio-hover)]/40 hover:text-[var(--studio-ink)]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 mb-1">
                <span className={active ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'}>
                  <VisualizerTemplateIcon id={tpl.id} />
                </span>
                <span className="text-[9.5px] font-mono text-[var(--studio-ink-muted)] truncate">
                  {tpl.accentLabel}
                </span>
              </div>
              <div className="text-[11.5px] font-semibold leading-tight text-[var(--studio-ink)] truncate">
                {tpl.name}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Template Detail Line */}
      <p className="text-[11px] text-[var(--studio-ink-muted)] leading-snug pt-0.5">
        <span className="text-[var(--studio-ink)] font-medium">{activeTemplate.name}</span>
        {' — '}
        {activeTemplate.description}
      </p>
    </div>
  );
}

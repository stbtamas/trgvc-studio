import React, { useState } from 'react';
import { Sparkles, Crop, Wand2 } from 'lucide-react';
import type { PhotoCropAspectId, PhotoDevelopSettings } from '../../utils/photoEditorEngine';
import {
  PHOTO_SMART_RECIPES,
  PHOTO_SOCIAL_ASPECTS,
  type PhotoSmartRecipeId,
  type PhotoSmartRecipeSpec,
} from '../../utils/studioCrossSuitePro';

interface PhotoSmartFinishPanelProps {
  activeCropAspect: PhotoCropAspectId;
  activeRecipeId: PhotoSmartRecipeId | null;
  onApplyAutoTone: () => void;
  onApplyRecipe: (recipe: PhotoSmartRecipeSpec) => void;
  onSelectAspect: (aspect: PhotoCropAspectId) => void;
}

const CATEGORIES = ['All', 'Editorial', 'Film', 'Portrait', 'Social'] as const;

export const PhotoSmartFinishPanel: React.FC<PhotoSmartFinishPanelProps> = ({
  activeCropAspect,
  activeRecipeId,
  onApplyAutoTone,
  onApplyRecipe,
  onSelectAspect,
}) => {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');

  const visibleRecipes =
    category === 'All'
      ? PHOTO_SMART_RECIPES
      : PHOTO_SMART_RECIPES.filter((r) => r.category === category);

  return (
    <div data-testid="photo-smart-finish-panel" className="space-y-3">
      {/* 1-Click Auto Tone & Smart Balance */}
      <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            <Wand2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            Smart Finish &amp; Auto Tone
          </span>
          <span className="text-[9.5px] font-mono text-[var(--studio-ink-muted)]">Histogram AI</span>
        </div>

        <button
          type="button"
          data-testid="photo-smart-auto-tone-btn"
          onClick={onApplyAutoTone}
          className="w-full py-1.5 px-2.5 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[11px] font-semibold transition-colors inline-flex items-center justify-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>1-Click Auto Tone &amp; Exposure Balance</span>
        </button>

        {/* Quick Social Aspect Crop Bar */}
        <div className="space-y-1 pt-1">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--studio-ink-muted)]">
            <Crop className="w-3 h-3" aria-hidden="true" />
            <span>Quick Frame Aspect</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {PHOTO_SOCIAL_ASPECTS.map((asp) => {
              const active = activeCropAspect === asp.id;
              return (
                <button
                  key={asp.id}
                  type="button"
                  data-testid={`photo-aspect-${asp.id.replace(':', 'x')}`}
                  onClick={() => onSelectAspect(asp.id)}
                  className={`py-1 px-1 rounded-[3px] text-[10px] font-medium border transition-colors ${
                    active
                      ? 'bg-[var(--studio-accent)]/20 border-[var(--studio-accent)] text-[var(--studio-ink)] font-semibold'
                      : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                  title={asp.hint}
                >
                  {asp.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 8 Editorial & Film Smart Look Recipes */}
      <div className="p-2.5 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--studio-ink-secondary)]">
            Smart Look Recipes
          </span>
          <span className="text-[9.5px] font-mono text-[var(--studio-ink-muted)]">
            {visibleRecipes.length} looks
          </span>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              data-testid={`photo-recipe-cat-${cat.toLowerCase()}`}
              onClick={() => setCategory(cat)}
              className={`px-2 py-0.5 rounded-[3px] text-[10px] font-medium border transition-colors ${
                category === cat
                  ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                  : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {visibleRecipes.map((recipe) => {
            const active = activeRecipeId === recipe.id;
            return (
              <button
                key={recipe.id}
                type="button"
                data-testid={`photo-smart-recipe-${recipe.id}`}
                onClick={() => onApplyRecipe(recipe)}
                className={`text-left p-2 rounded-[4px] border transition-colors space-y-0.5 ${
                  active
                    ? 'bg-[var(--studio-accent)]/15 border-[var(--studio-accent)] text-[var(--studio-ink)]'
                    : 'bg-[var(--studio-panel)] border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:border-[var(--studio-border-strong)] hover:text-[var(--studio-ink)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: recipe.swatchHex }}
                    aria-hidden="true"
                  />
                  <span className="text-[9px] uppercase tracking-wider text-[var(--studio-ink-muted)]">
                    {recipe.category}
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-[var(--studio-ink)] truncate">
                  {recipe.label}
                </div>
                <div className="text-[9.5px] text-[var(--studio-ink-muted)] leading-snug line-clamp-2">
                  {recipe.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export type { PhotoDevelopSettings };

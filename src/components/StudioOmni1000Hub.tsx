import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Aperture,
  Check,
  Clapperboard,
  Clock,
  Film,
  Layers,
  Music2,
  Palette,
  Search,
  Shuffle,
  Sliders,
  Sparkles,
  Star,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import {
  filterOmni1000Features,
  getOmni1000SubCategories,
  OMNI_1000_CATEGORIES,
  OMNI_1000_FEATURES,
  pickOmniSmartCombo,
  STUDIO_SURFACE_THEMES,
  type Omni1000CategoryId,
  type Omni1000Feature,
  type StudioSurfaceThemeId,
} from '../utils/studioOmni1000';

export interface StudioOmni1000HubProps {
  isOpen: boolean;
  initialCategory?: 'all' | Omni1000CategoryId;
  activeSurfaceTheme: StudioSurfaceThemeId;
  canUndo: boolean;
  onClose: () => void;
  onApplyFeature: (featureId: string) => void;
  onApplySmartCombo: (featureIds: readonly string[]) => void;
  onSelectSurfaceTheme: (themeId: StudioSurfaceThemeId) => void;
  onUndo: () => void;
}

const FAVORITES_STORAGE_KEY = 'trgvc.omni1000.favorites.v1';
const RECENTS_STORAGE_KEY = 'trgvc.omni1000.recents.v1';
const PAGE_SIZE = 60;

function loadStoredIds(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveStoredIds(key: string, ids: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

const CATEGORY_ICONS: Record<Omni1000CategoryId, typeof Sparkles> = {
  'visualizer-rig': Sparkles,
  'audio-mastering': Sliders,
  'video-nle': Clapperboard,
  'photo-darkroom': Aperture,
  'ai-creative': Wand2,
  'cinema-lyrics': Film,
  'export-delivery': Layers,
  'workspace-themes': Palette,
};

export function StudioOmni1000Hub({
  isOpen,
  initialCategory = 'all',
  activeSurfaceTheme,
  canUndo,
  onClose,
  onApplyFeature,
  onApplySmartCombo,
  onSelectSurfaceTheme,
  onUndo,
}: StudioOmni1000HubProps) {
  const [selectedNav, setSelectedNav] = useState<'all' | 'favorites' | 'recent' | Omni1000CategoryId>(
    initialCategory
  );
  const [subCategory, setSubCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadStoredIds(FAVORITES_STORAGE_KEY));
  const [recentIds, setRecentIds] = useState<string[]>(() => loadStoredIds(RECENTS_STORAGE_KEY));
  const [lastAppliedId, setLastAppliedId] = useState<string | null>(null);
  const [comboSeed, setComboSeed] = useState<number>(1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedNav(initialCategory);
    setSubCategory('all');
    setVisibleCount(PAGE_SIZE);
    const t = window.setTimeout(() => searchInputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [isOpen, initialCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const activeCategoryForSub =
    selectedNav === 'favorites' || selectedNav === 'recent' ? 'all' : selectedNav;

  const subCategories = useMemo(
    () => getOmni1000SubCategories(activeCategoryForSub),
    [activeCategoryForSub]
  );

  const filteredFeatures = useMemo<Omni1000Feature[]>(() => {
    if (selectedNav === 'favorites') {
      const favSet = new Set(favoriteIds);
      return filterOmni1000Features('all', query, subCategory).filter((f) => favSet.has(f.id));
    }
    if (selectedNav === 'recent') {
      const orderMap = new Map(recentIds.map((id, i) => [id, i]));
      return filterOmni1000Features('all', query, subCategory)
        .filter((f) => orderMap.has(f.id))
        .sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999));
    }
    return filterOmni1000Features(selectedNav, query, subCategory);
  }, [selectedNav, query, subCategory, favoriteIds, recentIds]);

  const displayedFeatures = useMemo(
    () => filteredFeatures.slice(0, visibleCount),
    [filteredFeatures, visibleCount]
  );

  if (!isOpen) return null;

  const toggleFavorite = (id: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev];
      saveStoredIds(FAVORITES_STORAGE_KEY, next);
      return next;
    });
  };

  const handleTriggerApply = (feat: Omni1000Feature) => {
    onApplyFeature(feat.id);
    setLastAppliedId(feat.id);
    setRecentIds((prev) => {
      const next = [feat.id, ...prev.filter((x) => x !== feat.id)].slice(0, 30);
      saveStoredIds(RECENTS_STORAGE_KEY, next);
      return next;
    });
  };

  const handleSmartMix = () => {
    const nextSeed = comboSeed + 1;
    setComboSeed(nextSeed);
    const combo = pickOmniSmartCombo(nextSeed);
    onApplySmartCombo(combo.map((c) => c.id));
    setLastAppliedId(combo[0].id);
  };

  const activeCategoryMeta =
    selectedNav !== 'all' && selectedNav !== 'favorites' && selectedNav !== 'recent'
      ? OMNI_1000_CATEGORIES.find((c) => c.id === selectedNav) ?? null
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="TRGVC Studio 1,040+ Multifunction Feature Hub"
      data-testid="omni-1000-hub-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1260px] h-[88vh] rounded-[8px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Bar: Clean Title + Search + Smart Mix + Undo + Close */}
        <div className="h-14 px-4 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <div className="w-7 h-7 rounded-[5px] bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center text-[var(--studio-accent-strong)]">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--studio-ink)] leading-tight whitespace-nowrap">
                TRGVC Feature Suite
              </h2>
              <p className="text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] leading-tight">
                {OMNI_1000_FEATURES.length.toLocaleString()} live presets &amp; tools across 8 studios
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-1 max-w-xl">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                data-testid="omni-1000-search-input"
                placeholder="Search 1,040 tools (Portra, Spotify -14, YouTube 4K60, ARRI, Lyria, #0042)..."
                aria-label="Search 1,040 studio features"
                className="w-full h-8 pl-8 pr-3 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
              />
            </div>

            <select
              aria-label="Filter by subcategory"
              data-testid="omni-1000-subcat-select"
              value={subCategory}
              onChange={(e) => {
                setSubCategory(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="hidden md:block h-8 px-2.5 rounded-[5px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink-secondary)] focus:outline-none focus:border-[var(--studio-accent)] max-w-[180px]"
            >
              <option value="all">All Subcategories</option>
              {subCategories.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="omni-1000-smart-mix-btn"
              onClick={handleSmartMix}
              title="Apply a harmonious 3-part Visualizer + Audio Mastering + Cinema FX pairing"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[5px] text-xs font-semibold bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-[var(--studio-accent-ink)] transition-colors whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Smart Mix</span>
            </button>

            <button
              type="button"
              data-testid="omni-1000-undo-btn"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo last applied preset (Ctrl+Z)"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Undo</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              data-testid="omni-1000-close-btn"
              aria-label="Close Feature Suite"
              className="h-8 w-8 inline-flex items-center justify-center rounded-[5px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body: Clean Left Category Rail + High-Density Feature Workspace */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Category Navigation Rail */}
          <aside className="w-full md:w-[236px] border-b md:border-b-0 md:border-r border-[var(--studio-border)] bg-[var(--studio-panel)] p-2.5 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto studio-scroll shrink-0">
            <button
              type="button"
              data-testid="omni-cat-all"
              onClick={() => {
                setSelectedNav('all');
                setSubCategory('all');
                setVisibleCount(PAGE_SIZE);
              }}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[5px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedNav === 'all'
                  ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border border-[var(--studio-border-strong)]'
                  : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Music2 className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                <span>All Features</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--studio-ink-muted)]">
                {OMNI_1000_FEATURES.length}
              </span>
            </button>

            <button
              type="button"
              data-testid="omni-cat-favorites"
              onClick={() => {
                setSelectedNav('favorites');
                setSubCategory('all');
                setVisibleCount(PAGE_SIZE);
              }}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[5px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedNav === 'favorites'
                  ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border border-[var(--studio-border-strong)]'
                  : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Star className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>Favorites</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--studio-ink-muted)]">
                {favoriteIds.length}
              </span>
            </button>

            <button
              type="button"
              data-testid="omni-cat-recent"
              onClick={() => {
                setSelectedNav('recent');
                setSubCategory('all');
                setVisibleCount(PAGE_SIZE);
              }}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[5px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedNav === 'recent'
                  ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border border-[var(--studio-border-strong)]'
                  : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/60 border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[var(--studio-ink-muted)]" aria-hidden="true" />
                <span>Recent</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--studio-ink-muted)]">
                {recentIds.length}
              </span>
            </button>

            <div className="hidden md:block my-1.5 border-t border-[var(--studio-border)]" />
            <div className="hidden md:block px-2.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--studio-ink-muted)]">
              Studio Categories
            </div>

            {OMNI_1000_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.id];
              const active = selectedNav === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`omni-cat-${cat.id}`}
                  onClick={() => {
                    setSelectedNav(cat.id);
                    setSubCategory('all');
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[5px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border border-[var(--studio-border-strong)]'
                      : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/60 border border-transparent'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{cat.label}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--studio-ink-muted)]">
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </aside>

          {/* Main Feature Grid Viewport */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* Context Summary Bar */}
            <div className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-panel)]/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--studio-ink)]">
                  {activeCategoryMeta
                    ? activeCategoryMeta.label
                    : selectedNav === 'favorites'
                      ? 'Saved Favorite Tools'
                      : selectedNav === 'recent'
                        ? 'Recently Applied Tools'
                        : 'Complete 1,040-Feature Multifunction Catalog'}
                </div>
                <p className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                  {activeCategoryMeta
                    ? activeCategoryMeta.description
                    : 'Every tool executes live changes directly across Visualizer, Audio Mastering, Video NLE, Photo Darkroom, AI Lab, Export & Themes.'}
                </p>
              </div>
              <div
                data-testid="omni-1000-match-count"
                className="text-[11px] font-mono tabular-nums text-[var(--studio-ink-muted)] shrink-0"
              >
                Showing {displayedFeatures.length} of {filteredFeatures.length}
              </div>
            </div>

            {/* Feature Rows Grid */}
            <div className="flex-1 overflow-y-auto studio-scroll p-4">
              {displayedFeatures.length === 0 ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center gap-2">
                  <p className="text-sm font-medium text-[var(--studio-ink)]">
                    {selectedNav === 'favorites'
                      ? 'No favorite features saved yet.'
                      : selectedNav === 'recent'
                        ? 'No features applied in this session yet.'
                        : `No tools matched “${query}”.`}
                  </p>
                  <p className="text-xs text-[var(--studio-ink-muted)] max-w-sm">
                    {selectedNav === 'favorites'
                      ? 'Click the star icon on any tool across the 8 studio categories to keep it pinned here.'
                      : 'Try clearing the search query or switching to All Features.'}
                  </p>
                  {(query || subCategory !== 'all' || selectedNav !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setSubCategory('all');
                        setSelectedNav('all');
                      }}
                      className="mt-1 px-3 py-1.5 rounded-[5px] text-xs font-medium bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)]"
                    >
                      Show All {OMNI_1000_FEATURES.length} Features
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {displayedFeatures.map((feat) => {
                      const isFav = favoriteIds.includes(feat.id);
                      const isApplied = lastAppliedId === feat.id;
                      return (
                        <div
                          key={feat.id}
                          data-testid={`omni-item-${feat.id}`}
                          className={`rounded-[6px] border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                            isApplied
                              ? 'bg-[var(--studio-elevated)] border-[var(--studio-accent)]'
                              : 'bg-[var(--studio-panel)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 min-w-0">
                              {feat.swatches && (
                                <span
                                  className="inline-flex items-center gap-0.5 shrink-0"
                                  aria-hidden="true"
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-[2px] border border-white/15"
                                    style={{ backgroundColor: feat.swatches[0] }}
                                  />
                                  <span
                                    className="w-2.5 h-2.5 rounded-[2px] border border-white/15"
                                    style={{ backgroundColor: feat.swatches[1] }}
                                  />
                                </span>
                              )}
                              <span className="font-mono text-[10.5px] tabular-nums text-[var(--studio-ink-muted)] shrink-0">
                                #{String(feat.number).padStart(4, '0')}
                              </span>
                              <span className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                                {feat.title}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--studio-ink-muted)] min-w-0">
                              <span className="font-medium text-[var(--studio-ink-secondary)] shrink-0">
                                {feat.subCategory}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{feat.description}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={isFav ? `Remove ${feat.title} from favorites` : `Save ${feat.title} to favorites`}
                              aria-pressed={isFav}
                              onClick={() => toggleFavorite(feat.id)}
                              className={`p-1.5 rounded-[4px] transition-colors ${
                                isFav
                                  ? 'text-amber-400 hover:text-amber-300'
                                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
                              }`}
                            >
                              <Star
                                className="w-3.5 h-3.5"
                                fill={isFav ? 'currentColor' : 'none'}
                                aria-hidden="true"
                              />
                            </button>
                            <button
                              type="button"
                              data-testid={`omni-apply-${feat.id}`}
                              onClick={() => handleTriggerApply(feat)}
                              className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-[4px] text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                isApplied
                                  ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)]'
                                  : 'bg-[var(--studio-elevated)] hover:bg-[var(--studio-accent)] text-[var(--studio-ink)] hover:text-[var(--studio-accent-ink)] border border-[var(--studio-border-strong)] hover:border-[var(--studio-accent)]'
                              }`}
                            >
                              {isApplied ? (
                                <>
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  <span>Applied</span>
                                </>
                              ) : (
                                <span>Apply</span>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {displayedFeatures.length < filteredFeatures.length && (
                    <div className="mt-4 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        data-testid="omni-1000-load-more-btn"
                        onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                        className="px-4 py-1.5 rounded-[5px] text-xs font-medium bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] transition-colors"
                      >
                        Load Next {Math.min(PAGE_SIZE, filteredFeatures.length - displayedFeatures.length)} Features
                      </button>
                      <button
                        type="button"
                        data-testid="omni-1000-show-all-btn"
                        onClick={() => setVisibleCount(filteredFeatures.length)}
                        className="px-3.5 py-1.5 rounded-[5px] text-xs font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
                      >
                        Show All {filteredFeatures.length}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer Strip: Instant 8-Theme Studio Surface Bar */}
        <div className="px-4 py-2 border-t border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto studio-scroll min-w-0">
            <span className="text-[11px] font-medium text-[var(--studio-ink-muted)] whitespace-nowrap mr-1">
              Theme:
            </span>
            {STUDIO_SURFACE_THEMES.map((theme) => {
              const active = activeSurfaceTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  data-testid={`omni-theme-btn-${theme.id}`}
                  onClick={() => onSelectSurfaceTheme(theme.id)}
                  title={theme.tagline}
                  className={`inline-flex items-center gap-1.5 h-6 px-2 rounded-[4px] text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 border ${
                    active
                      ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] border-[var(--studio-accent)]'
                      : 'bg-transparent text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] border-transparent hover:border-[var(--studio-border)]'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full border border-white/20 shrink-0"
                    style={{ backgroundColor: theme.previewSwatches[2] }}
                    aria-hidden="true"
                  />
                  <span>{theme.name}</span>
                </button>
              );
            })}
          </div>
          <span className="hidden xl:inline text-[10.5px] font-mono text-[var(--studio-ink-muted)] whitespace-nowrap shrink-0">
            Ctrl+Shift+F · Esc
          </span>
        </div>
      </div>
    </div>
  );
}

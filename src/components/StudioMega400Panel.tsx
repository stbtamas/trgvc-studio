import { useMemo, useState } from 'react';
import {
  Check,
  Cpu,
  Gauge,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  GpuPerformanceProfile,
  LyricCue,
  PalettePreset,
  TimelineMarker,
  VisualizerConfig,
} from '../types';
import {
  flushAllRenderPerfCaches,
  getStudioPerfSnapshot,
} from '../utils/renderPerfCache';
import {
  computeAutoOptimizationPlan,
  executeMega400Feature,
  filterMega400Features,
  MEGA_400_CATEGORIES,
  MEGA_400_FEATURES,
  type Mega400CategoryId,
  type Mega400ExecutionContext,
} from '../utils/studioMega400';

interface StudioMega400PanelProps {
  config: VisualizerConfig;
  activePalette: PalettePreset;
  cues: LyricCue[];
  markers: TimelineMarker[];
  durationSec: number;
  currentTime: number;
  effectiveBpm: number;
  onPatchConfig: (patch: Partial<VisualizerConfig>) => void;
  onUpdateCues: (nextCues: LyricCue[]) => void;
  onUpdateMarkers: (nextMarkers: TimelineMarker[]) => void;
  onSeek: (timeSec: number) => void;
  onReleaseRendererBuffers?: () => void;
  onNotify: (message: string) => void;
}

const PINNED_STORAGE_KEY = 'trgvc.mega400.pinned.v1';

function loadPinnedIds(): string[] {
  try {
    const raw =
      window.localStorage.getItem(PINNED_STORAGE_KEY) ??
      window.localStorage.getItem('vexora.mega400.pinned.v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function savePinnedIds(ids: string[]): void {
  try {
    window.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore quota errors
  }
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function StudioMega400Panel({
  config,
  activePalette,
  cues,
  markers,
  durationSec,
  currentTime,
  effectiveBpm,
  onPatchConfig,
  onUpdateCues,
  onUpdateMarkers,
  onSeek,
  onReleaseRendererBuffers,
  onNotify,
}: StudioMega400PanelProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'pinned' | Mega400CategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => loadPinnedIds());
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [lastAppliedId, setLastAppliedId] = useState<string | null>(null);
  const [showAllUnfiltered, setShowAllUnfiltered] = useState(false);
  const [perfRefreshTick, setPerfRefreshTick] = useState(0);

  const perfSnapshot = useMemo(() => {
    void perfRefreshTick;
    return getStudioPerfSnapshot();
  }, [perfRefreshTick]);

  const hardwareConcurrency =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : 8;
  const deviceMemoryGb =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 0) || null
      : null;

  const execCtx: Mega400ExecutionContext = useMemo(
    () => ({
      config,
      activePalette,
      cues,
      markers,
      durationSec,
      currentTime,
      effectiveBpm,
      hardwareConcurrency,
      deviceMemoryGb,
      p95FrameMs: perfSnapshot.frameSamples > 0 ? perfSnapshot.p95FrameMs : null,
    }),
    [
      config,
      activePalette,
      cues,
      markers,
      durationSec,
      currentTime,
      effectiveBpm,
      hardwareConcurrency,
      deviceMemoryGb,
      perfSnapshot.frameSamples,
      perfSnapshot.p95FrameMs,
    ]
  );

  const autoOptPlan = useMemo(() => computeAutoOptimizationPlan(execCtx), [execCtx]);

  const filteredFeatures = useMemo(() => {
    if (selectedCategory === 'pinned') {
      const pinSet = new Set(pinnedIds);
      return filterMega400Features('all', searchQuery).filter((f) => pinSet.has(f.id));
    }
    return filterMega400Features(selectedCategory, searchQuery);
  }, [selectedCategory, searchQuery, pinnedIds]);

  const visibleFeatures = useMemo(() => {
    if (showAllUnfiltered || searchQuery.trim().length > 0 || selectedCategory !== 'all') {
      return filteredFeatures;
    }
    return filteredFeatures.slice(0, 60);
  }, [filteredFeatures, showAllUnfiltered, searchQuery, selectedCategory]);

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      savePinnedIds(next);
      return next;
    });
  };

  const handleApplyFeature = async (featureId: string) => {
    const result = executeMega400Feature(featureId, execCtx);
    if (!result) return;

    if (result.configPatch) {
      onPatchConfig(result.configPatch);
    }
    if (result.nextCues) {
      onUpdateCues(result.nextCues);
    }
    if (result.nextMarkers) {
      onUpdateMarkers(result.nextMarkers);
    }
    if (typeof result.seekSec === 'number') {
      onSeek(result.seekSec);
    }
    if (result.releaseBuffers && onReleaseRendererBuffers) {
      onReleaseRendererBuffers();
    }
    if (result.flushCaches) {
      flushAllRenderPerfCaches();
      setPerfRefreshTick((t) => t + 1);
    }
    if (result.downloadFile) {
      downloadTextFile(
        result.downloadFile.filename,
        result.downloadFile.content,
        result.downloadFile.mime
      );
    }
    if (result.copyText) {
      try {
        await navigator.clipboard.writeText(result.copyText.content);
      } catch {
        // clipboard fallback ignored in restricted contexts
      }
    }

    setLastAppliedId(featureId);
    setRecentIds((prev) => [featureId, ...prev.filter((id) => id !== featureId)].slice(0, 6));
    onNotify(result.summary);
  };

  const handleAutoOptimize = () => {
    onPatchConfig(autoOptPlan.configPatch);
    onReleaseRendererBuffers?.();
    flushAllRenderPerfCaches();
    setPerfRefreshTick((t) => t + 1);
    onNotify(
      `Studio optimized to ${autoOptPlan.recommendedProfile.toUpperCase()} (${autoOptPlan.estimatedVramBeforeMb}MB → ${autoOptPlan.estimatedVramAfterMb}MB est. VRAM)`
    );
  };

  const handleFlushCaches = () => {
    const cleared = flushAllRenderPerfCaches();
    onReleaseRendererBuffers?.();
    setPerfRefreshTick((t) => t + 1);
    onNotify(
      `Cleared ${cleared.clearedRgb + cleared.clearedRgba} color entries, ${cleared.clearedFftBuffers} FFT buffers & offscreen GPU textures`
    );
  };

  const activeGpuProfile: GpuPerformanceProfile = config.gpuPerformanceProfile ?? 'balanced';

  return (
    <div className="space-y-4" data-testid="pro-tools-panel-mega400">
      {/* Real-Time Studio Optimization Engine Header Card */}
      <div className="rounded-xl bg-[var(--studio-elevated)]/80 border border-[var(--studio-border-strong)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[var(--studio-accent)] shrink-0" aria-hidden="true" />
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--studio-ink)]">
                Studio Optimization Engine &amp; 400-Feature Workbench
              </h3>
            </div>
            <p className="text-xs text-[var(--studio-ink-muted)] mt-0.5">
              Modal occlusion pause, 4096-pt Trig LUT, LRU color cache, FFT scratch pooling &amp; {MEGA_400_FEATURES.length} executable studio tools.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="mega400-auto-optimize-btn"
              onClick={handleAutoOptimize}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] hover:bg-[var(--studio-accent-strong)] transition-colors"
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Auto-Optimize Studio</span>
            </button>
            <button
              type="button"
              data-testid="mega400-flush-caches-btn"
              onClick={handleFlushCaches}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Flush GPU &amp; Caches</span>
            </button>
            <button
              type="button"
              aria-label="Refresh optimization engine stats"
              onClick={() => setPerfRefreshTick((t) => t + 1)}
              className="p-1.5 rounded-lg text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] bg-[var(--studio-panel)] border border-[var(--studio-border)] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Live Telemetry & GPU Profile Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] font-mono tabular-nums">
          <div className="rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] px-2.5 py-2">
            <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Stage p95</div>
            <div className="text-xs font-semibold text-[var(--studio-ink)] mt-0.5">
              {perfSnapshot.frameSamples > 0
                ? `${perfSnapshot.p95FrameMs}ms · ${perfSnapshot.estimatedFps}fps`
                : 'Idle · Ready'}
            </div>
          </div>
          <div className="rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] px-2.5 py-2">
            <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Quality Scale</div>
            <div className="text-xs font-semibold text-emerald-400 mt-0.5">
              {Math.round(perfSnapshot.adaptiveQualityScale * 100)}% Adaptive
            </div>
          </div>
          <div className="rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] px-2.5 py-2">
            <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Color LRU Cache</div>
            <div className="text-xs font-semibold text-[var(--studio-ink)] mt-0.5">
              {perfSnapshot.colorHitRatePct}% hit · {perfSnapshot.colorRgbEntries + perfSnapshot.colorRgbaEntries}
            </div>
          </div>
          <div className="rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] px-2.5 py-2">
            <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Trig LUT / FFT</div>
            <div className="text-xs font-semibold text-[var(--studio-ink)] mt-0.5">
              {perfSnapshot.trigLutEntries}pt · {perfSnapshot.fftPooledBuffers} buf
            </div>
          </div>
          <div className="rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] px-2.5 py-2">
            <div className="text-[10px] uppercase text-[var(--studio-ink-muted)]">Est. Export VRAM</div>
            <div className="text-xs font-semibold text-[var(--studio-accent)] mt-0.5">
              {autoOptPlan.estimatedVramBeforeMb} MB
            </div>
          </div>
          <div className="rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] px-2.5 py-1.5 flex flex-col justify-between">
            <div className="text-[10px] uppercase text-[var(--studio-ink-muted)] flex items-center gap-1">
              <Cpu className="w-3 h-3" aria-hidden="true" />
              <span>GPU Profile</span>
            </div>
            <div className="grid grid-cols-3 gap-1 mt-1">
              {(['performance', 'balanced', 'eco'] as const).map((prof) => (
                <button
                  key={prof}
                  type="button"
                  onClick={() => {
                    onPatchConfig({ gpuPerformanceProfile: prof });
                    onNotify(`GPU profile switched to ${prof}`);
                  }}
                  className={`px-1 py-0.5 rounded text-[9.5px] font-semibold uppercase transition-colors ${
                    activeGpuProfile === prof
                      ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)]'
                      : 'bg-[var(--studio-elevated)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                  }`}
                >
                  {prof === 'performance' ? 'Full' : prof === 'balanced' ? 'Bal' : 'Eco'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Search + Category Filter Toolbar */}
      <div className="rounded-xl bg-[var(--studio-elevated)]/70 border border-[var(--studio-border)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 400 features (e.g., Kodak, 808, Reels, 4K VRAM, Quantize, #150)..."
              aria-label="Search 400 studio features"
              data-testid="mega400-search-input"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--studio-panel)] border border-[var(--studio-border)] text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
            />
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--studio-ink-muted)] tabular-nums whitespace-nowrap">
            <span data-testid="mega400-match-count">
              {filteredFeatures.length} / {MEGA_400_FEATURES.length} features
            </span>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-2 py-0.5 rounded bg-[var(--studio-panel)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="400 studio feature categories">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            data-testid="mega400-cat-all"
            onClick={() => setSelectedCategory('all')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors border ${
              selectedCategory === 'all'
                ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] border-[var(--studio-accent)]'
                : 'bg-[var(--studio-panel)] text-[var(--studio-ink-secondary)] border-[var(--studio-border)] hover:text-[var(--studio-ink)]'
            }`}
          >
            All ({MEGA_400_FEATURES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'pinned'}
            data-testid="mega400-cat-pinned"
            onClick={() => setSelectedCategory('pinned')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors border ${
              selectedCategory === 'pinned'
                ? 'bg-amber-500/20 text-amber-300 border-amber-400/60'
                : 'bg-[var(--studio-panel)] text-[var(--studio-ink-secondary)] border-[var(--studio-border)] hover:text-[var(--studio-ink)]'
            }`}
          >
            <Star className="w-3 h-3" aria-hidden="true" />
            <span>Pinned ({pinnedIds.length})</span>
          </button>
          {MEGA_400_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`mega400-cat-${cat.id}`}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors border ${
                  active
                    ? 'bg-[var(--studio-accent)] text-[var(--studio-accent-ink)] border-[var(--studio-accent)]'
                    : 'bg-[var(--studio-panel)] text-[var(--studio-ink-secondary)] border-[var(--studio-border)] hover:text-[var(--studio-ink)]'
                }`}
              >
                {cat.shortLabel} ({cat.count})
              </button>
            );
          })}
        </div>

        {/* Recently Applied Quick Strip */}
        {recentIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--studio-border)] text-[11px]">
            <span className="text-[var(--studio-ink-muted)] font-mono uppercase text-[10px]">
              Recent:
            </span>
            {recentIds.map((rid) => {
              const feat = MEGA_400_FEATURES.find((f) => f.id === rid);
              if (!feat) return null;
              return (
                <button
                  key={rid}
                  type="button"
                  onClick={() => void handleApplyFeature(rid)}
                  className="px-2 py-0.5 rounded bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
                >
                  #{feat.number} {feat.title}
                </button>
              );
            })}
          </div>
        )}

        {/* Feature Cards Grid */}
        {visibleFeatures.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--studio-ink-muted)]">
            {selectedCategory === 'pinned'
              ? 'No pinned features yet. Click the star icon on any tool below to pin it.'
              : `No features matching "${searchQuery}". Try another keyword or switch category.`}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {visibleFeatures.map((feat) => {
                const isPinned = pinnedIds.includes(feat.id);
                const isJustApplied = lastAppliedId === feat.id;
                return (
                  <div
                    key={feat.id}
                    className={`rounded-lg border p-3 flex items-start justify-between gap-2.5 transition-colors ${
                      isJustApplied
                        ? 'bg-[var(--studio-panel)] border-[var(--studio-accent)]'
                        : 'bg-[var(--studio-panel)]/90 border-[var(--studio-border)] hover:border-[var(--studio-border-strong)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] text-[var(--studio-ink-muted)] tabular-nums">
                          #{String(feat.number).padStart(3, '0')}
                        </span>
                        <span className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                          {feat.title}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-[var(--studio-elevated)] border border-[var(--studio-border)] text-[9.5px] font-mono uppercase text-[var(--studio-ink-muted)] shrink-0">
                          {feat.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--studio-ink-muted)] mt-1 line-clamp-2">
                        {feat.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={isPinned ? `Unpin ${feat.title}` : `Pin ${feat.title}`}
                        aria-pressed={isPinned}
                        onClick={() => togglePin(feat.id)}
                        className={`p-1.5 rounded-md border transition-colors ${
                          isPinned
                            ? 'text-amber-400 border-amber-400/50 bg-amber-500/10'
                            : 'text-[var(--studio-ink-muted)] border-transparent hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]'
                        }`}
                      >
                        <Star className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-testid={`mega400-apply-${feat.id}`}
                        onClick={() => void handleApplyFeature(feat.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                          isJustApplied
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                            : 'bg-[var(--studio-elevated)] hover:bg-[var(--studio-accent)] text-[var(--studio-ink)] hover:text-[var(--studio-accent-ink)] border border-[var(--studio-border-strong)]'
                        }`}
                      >
                        {isJustApplied ? (
                          <>
                            <Check className="w-3 h-3" aria-hidden="true" />
                            <span>Applied</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            <span>Apply</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {selectedCategory === 'all' &&
              !searchQuery.trim() &&
              !showAllUnfiltered &&
              filteredFeatures.length > visibleFeatures.length && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    data-testid="mega400-show-all-btn"
                    onClick={() => setShowAllUnfiltered(true)}
                    className="px-4 py-1.5 rounded-lg text-xs font-medium bg-[var(--studio-panel)] hover:bg-[var(--studio-hover)] text-[var(--studio-ink)] border border-[var(--studio-border-strong)] transition-colors"
                  >
                    Show All {filteredFeatures.length} Features ({filteredFeatures.length - visibleFeatures.length} more)
                  </button>
                </div>
              )}
          </>
        )}
      </div>
    </div>
  );
}

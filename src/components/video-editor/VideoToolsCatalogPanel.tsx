import { useEffect, useState } from 'react';
import { Check, Pin, Search } from 'lucide-react';
import {
  PRO_VIDEO_200_FEATURES,
  type ProVideoFeatureGroup,
  type ProVideoFeatureItem,
} from '../../utils/videoEditorPro200';
import {
  VIDEO_ULTRA_500_CATEGORIES,
  VIDEO_ULTRA_500_FEATURES,
  type VideoUltra500Category,
  type VideoUltra500Feature,
} from '../../utils/videoEditorUltra500';
import {
  VIDEO_MASTER_500_CATEGORIES,
  VIDEO_MASTER_500_FEATURES,
  type VideoMaster500Category,
  type VideoMaster500Feature,
} from '../../utils/videoEditorMaster500';
import {
  VIDEO_APEX_1000_CATEGORIES,
  VIDEO_APEX_1000_FEATURES,
  type VideoApex1000Category,
  type VideoApex1000Feature,
} from '../../utils/videoEditorApex1000';

export type VideoToolsCatalogMode = 'apex1000' | 'master500' | 'ultra500' | 'classic200';

const FEATURE_GROUP_FILTERS: ReadonlyArray<{ id: 'all' | ProVideoFeatureGroup; label: string }> = [
  { id: 'all', label: 'All (200)' },
  { id: 'color-grade', label: 'Color (40)' },
  { id: 'transition', label: 'Transitions (24)' },
  { id: 'speed', label: 'Speed (24)' },
  { id: 'crop', label: 'Crop (24)' },
  { id: 'vfx', label: 'VFX (24)' },
  { id: 'title', label: 'Titles (24)' },
  { id: 'format-recipe', label: 'Formats (20)' },
  { id: 'nle-tool', label: 'NLE (20)' },
];

const APEX_INITIAL_PAGE_SIZE = 80;
const APEX_PAGE_STEP = 120;

export interface VideoToolsCatalogPanelProps {
  toolsCatalogMode: VideoToolsCatalogMode;
  onChangeToolsCatalogMode: (mode: VideoToolsCatalogMode) => void;
  // Apex 1,000 (#1201–#2200)
  apex1000Search: string;
  onChangeApex1000Search: (value: string) => void;
  apex1000Category: 'all' | VideoApex1000Category;
  onChangeApex1000Category: (cat: 'all' | VideoApex1000Category) => void;
  filteredApex1000Features: VideoApex1000Feature[];
  pinnedApex1000Ids: string[];
  lastAppliedApex1000Id: string | null;
  onTogglePinApex1000: (id: string) => void;
  onApplyApex1000Feature: (id: string) => void;
  // Master 500 (#701–#1200)
  master500Search: string;
  onChangeMaster500Search: (value: string) => void;
  master500Category: 'all' | VideoMaster500Category;
  onChangeMaster500Category: (cat: 'all' | VideoMaster500Category) => void;
  filteredMaster500Features: VideoMaster500Feature[];
  pinnedMaster500Ids: string[];
  lastAppliedMaster500Id: string | null;
  onTogglePinMaster500: (id: string) => void;
  onApplyMaster500Feature: (id: string) => void;
  // Ultra 500 (#201–#700)
  ultra500Search: string;
  onChangeUltra500Search: (value: string) => void;
  ultra500Category: 'all' | VideoUltra500Category;
  onChangeUltra500Category: (cat: 'all' | VideoUltra500Category) => void;
  filteredUltra500Features: VideoUltra500Feature[];
  pinnedUltra500Ids: string[];
  lastAppliedUltra500Id: string | null;
  onTogglePinUltra500: (id: string) => void;
  onApplyUltra500Feature: (id: string) => void;
  // Classic 200 (#1–#200)
  featureSearch: string;
  onChangeFeatureSearch: (value: string) => void;
  featureGroupFilter: 'all' | ProVideoFeatureGroup;
  onChangeFeatureGroupFilter: (group: 'all' | ProVideoFeatureGroup) => void;
  filteredFeatures: ProVideoFeatureItem[];
  lastAppliedFeatureId: string | null;
  onApplyProFeature: (item: ProVideoFeatureItem) => void;
}

export function VideoToolsCatalogPanel({
  toolsCatalogMode,
  onChangeToolsCatalogMode,
  apex1000Search,
  onChangeApex1000Search,
  apex1000Category,
  onChangeApex1000Category,
  filteredApex1000Features,
  pinnedApex1000Ids,
  lastAppliedApex1000Id,
  onTogglePinApex1000,
  onApplyApex1000Feature,
  master500Search,
  onChangeMaster500Search,
  master500Category,
  onChangeMaster500Category,
  filteredMaster500Features,
  pinnedMaster500Ids,
  lastAppliedMaster500Id,
  onTogglePinMaster500,
  onApplyMaster500Feature,
  ultra500Search,
  onChangeUltra500Search,
  ultra500Category,
  onChangeUltra500Category,
  filteredUltra500Features,
  pinnedUltra500Ids,
  lastAppliedUltra500Id,
  onTogglePinUltra500,
  onApplyUltra500Feature,
  featureSearch,
  onChangeFeatureSearch,
  featureGroupFilter,
  onChangeFeatureGroupFilter,
  filteredFeatures,
  lastAppliedFeatureId,
  onApplyProFeature,
}: VideoToolsCatalogPanelProps) {
  const [apexVisibleCount, setApexVisibleCount] = useState<number>(APEX_INITIAL_PAGE_SIZE);

  useEffect(() => {
    setApexVisibleCount(APEX_INITIAL_PAGE_SIZE);
  }, [apex1000Search, apex1000Category]);

  const totalCatalogCount =
    VIDEO_APEX_1000_FEATURES.length +
    VIDEO_MASTER_500_FEATURES.length +
    VIDEO_ULTRA_500_FEATURES.length +
    PRO_VIDEO_200_FEATURES.length;

  const visibleApexItems = filteredApex1000Features.slice(0, apexVisibleCount);
  const remainingApexCount = Math.max(0, filteredApex1000Features.length - visibleApexItems.length);

  return (
    <div className="space-y-2.5" data-testid="video-500-panel">
      {/* Compact Catalog Summary Line */}
      <div className="flex items-center justify-between text-[10.5px] text-[var(--studio-ink-muted)] px-0.5">
        <span className="font-semibold text-[var(--studio-ink)]">Video Editing Suite</span>
        <span className="font-mono tabular-nums" data-testid="video-tools-total-count">
          {totalCatalogCount.toLocaleString()} Executable Tools
        </span>
      </div>

      {/* Clean 4-Suite Segmented Switcher */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)]">
        <button
          type="button"
          data-testid="video-tools-mode-apex1000"
          onClick={() => onChangeToolsCatalogMode('apex1000')}
          className={`py-1.5 px-1 rounded-[3px] text-[10px] font-semibold transition-colors whitespace-nowrap ${
            toolsCatalogMode === 'apex1000'
              ? 'bg-[var(--studio-accent)] text-white'
              : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          Apex (1,000)
        </button>
        <button
          type="button"
          data-testid="video-tools-mode-master500"
          onClick={() => onChangeToolsCatalogMode('master500')}
          className={`py-1.5 px-1 rounded-[3px] text-[10px] font-semibold transition-colors whitespace-nowrap ${
            toolsCatalogMode === 'master500'
              ? 'bg-[var(--studio-accent)] text-white'
              : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          Pro NLE (500)
        </button>
        <button
          type="button"
          data-testid="video-tools-mode-ultra500"
          onClick={() => onChangeToolsCatalogMode('ultra500')}
          className={`py-1.5 px-1 rounded-[3px] text-[10px] font-semibold transition-colors whitespace-nowrap ${
            toolsCatalogMode === 'ultra500'
              ? 'bg-[var(--studio-accent)] text-white'
              : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          Ultra (500)
        </button>
        <button
          type="button"
          data-testid="video-tools-mode-classic200"
          onClick={() => onChangeToolsCatalogMode('classic200')}
          className={`py-1.5 px-1 rounded-[3px] text-[10px] font-semibold transition-colors whitespace-nowrap ${
            toolsCatalogMode === 'classic200'
              ? 'bg-[var(--studio-accent)] text-white'
              : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
          }`}
        >
          Classic (200)
        </button>
      </div>

      {toolsCatalogMode === 'apex1000' ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={apex1000Search}
                data-testid="video-apex1000-search"
                aria-label="Search 1,000 Apex video editing tools (#1201 to #2200)"
                placeholder="Search 1,000 Apex tools (crossfade, magnetic, LUT, chroma, #1450...)"
                onChange={(e) => onChangeApex1000Search(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)]"
              />
            </div>
            <span
              data-testid="video-apex1000-count"
              className="text-[11px] font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0"
            >
              {filteredApex1000Features.length} / {VIDEO_APEX_1000_FEATURES.length}
            </span>
          </div>

          {/* 20 Category Filter Buttons (50 tools each) — single-row scrollable strip with zero vertical clipping */}
          <div
            aria-label="Apex 1,000 tool categories"
            className="flex items-center gap-1 overflow-x-auto pb-1 pr-0.5"
          >
            <button
              type="button"
              data-testid="video-apex1000-cat-all"
              onClick={() => onChangeApex1000Category('all')}
              className={`shrink-0 whitespace-nowrap px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                apex1000Category === 'all'
                  ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                  : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              All (1,000)
            </button>
            {VIDEO_APEX_1000_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                title={cat.description}
                data-testid={`video-apex1000-cat-${cat.id}`}
                onClick={() => onChangeApex1000Category(cat.id)}
                className={`shrink-0 whitespace-nowrap px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                  apex1000Category === cat.id
                    ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                    : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                {cat.shortLabel} (50)
              </button>
            ))}
          </div>

          {/* Pinned Quick Actions */}
          {pinnedApex1000Ids.length > 0 && !apex1000Search && apex1000Category === 'all' && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] text-[var(--studio-ink-muted)] shrink-0">Quick:</span>
              {pinnedApex1000Ids.map((pid) => {
                const feat = VIDEO_APEX_1000_FEATURES.find((f) => f.id === pid);
                if (!feat) return null;
                return (
                  <button
                    key={pid}
                    type="button"
                    title={feat.name}
                    onClick={() => onApplyApex1000Feature(pid)}
                    className="px-2 py-0.5 text-[10px] rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-accent)] text-[var(--studio-ink)] hover:text-white border border-[var(--studio-border)] whitespace-nowrap transition-colors"
                  >
                    {feat.badge}
                  </button>
                );
              })}
            </div>
          )}

          {/* Scrollable Apex 1,000 Interactive List (#1201–#2200) */}
          <div
            data-testid="video-apex1000-list"
            className="space-y-1 max-h-[480px] overflow-y-auto pr-0.5"
          >
            {visibleApexItems.length === 0 ? (
              <div className="py-6 text-center text-[11px] text-[var(--studio-ink-muted)] border border-dashed border-[var(--studio-border)] rounded-[4px]">
                No video tools matched &ldquo;{apex1000Search}&rdquo;. Try clearing search or switching categories.
              </div>
            ) : (
              visibleApexItems.map((item) => {
                const applied = lastAppliedApex1000Id === item.id;
                const isPinned = pinnedApex1000Ids.includes(item.id);
                return (
                  <div
                    key={item.id}
                    data-testid={`video-apex1000-item-${item.localIndex}`}
                    className={`w-full px-2.5 py-2 rounded-[4px] border flex items-center justify-between gap-2 transition-colors ${
                      applied
                        ? 'bg-[#15283d] border-[#31a8ff] text-white'
                        : 'bg-[var(--studio-bg)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-[var(--studio-ink)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-semibold truncate">{item.name}</div>
                      <div className="flex items-center gap-1.5 text-[10px] text-[var(--studio-ink-muted)] mt-0.5 truncate">
                        <span className="font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0">
                          #{item.number}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-emerald-300/90 shrink-0">{item.badge}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.description}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Pin ${item.name}`}
                        onClick={() => onTogglePinApex1000(item.id)}
                        className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                          isPinned ? 'text-amber-400' : 'text-[var(--studio-ink-muted)]'
                        }`}
                      >
                        <Pin className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        data-testid={`video-apex1000-apply-${item.localIndex}`}
                        onClick={() => onApplyApex1000Feature(item.id)}
                        className="px-2.5 py-1 text-[10.5px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white whitespace-nowrap"
                      >
                        {applied ? 'Applied' : 'Apply'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            {remainingApexCount > 0 && (
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  data-testid="video-apex1000-load-more"
                  onClick={() => setApexVisibleCount((prev) => prev + APEX_PAGE_STEP)}
                  className="flex-1 py-1.5 px-2.5 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[11px] font-semibold text-[var(--studio-ink)] transition-colors"
                >
                  Load {Math.min(APEX_PAGE_STEP, remainingApexCount)} More ({remainingApexCount} remaining)
                </button>
                <button
                  type="button"
                  onClick={() => setApexVisibleCount(filteredApex1000Features.length)}
                  className="py-1.5 px-2.5 rounded-[4px] bg-[var(--studio-bg)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border)] text-[10.5px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
                >
                  Show All
                </button>
              </div>
            )}
          </div>
        </>
      ) : toolsCatalogMode === 'master500' ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={master500Search}
                data-testid="video-1200-search"
                aria-label="Search 500 Pro NLE video tools (#701 to #1200)"
                placeholder="Search Pro NLE tools (B-Roll, markers, TikTok, ducking...)"
                onChange={(e) => onChangeMaster500Search(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)]"
              />
            </div>
            <span
              data-testid="video-1200-count"
              className="text-[11px] font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0"
            >
              {filteredMaster500Features.length} / {VIDEO_MASTER_500_FEATURES.length}
            </span>
          </div>

          {/* 10 Category Filter Buttons */}
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => onChangeMaster500Category('all')}
              className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                master500Category === 'all'
                  ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                  : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              All (500)
            </button>
            {VIDEO_MASTER_500_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                data-testid={`video-1200-cat-${cat.id}`}
                onClick={() => onChangeMaster500Category(cat.id)}
                className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                  master500Category === cat.id
                    ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                    : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                {cat.shortLabel} (50)
              </button>
            ))}
          </div>

          {/* Pinned Quick Actions */}
          {pinnedMaster500Ids.length > 0 && !master500Search && master500Category === 'all' && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] text-[var(--studio-ink-muted)] shrink-0">Quick:</span>
              {pinnedMaster500Ids.map((pid) => {
                const feat = VIDEO_MASTER_500_FEATURES.find((f) => f.id === pid);
                if (!feat) return null;
                const shortTitle =
                  feat.name.length > 22
                    ? `${feat.badge} · ${feat.name.split(':')[0]}`
                    : feat.name;
                return (
                  <button
                    key={pid}
                    type="button"
                    title={feat.name}
                    onClick={() => onApplyMaster500Feature(pid)}
                    className="px-2 py-0.5 text-[10px] rounded-[3px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-accent)] text-[var(--studio-ink)] hover:text-white border border-[var(--studio-border)] whitespace-nowrap transition-colors"
                  >
                    {shortTitle}
                  </button>
                );
              })}
            </div>
          )}

          {/* Scrollable 500 Pro NLE Tools (#701–#1200) */}
          <div
            data-testid="video-1200-list"
            className="space-y-1 max-h-[520px] overflow-y-auto pr-0.5"
          >
            {filteredMaster500Features.map((item) => {
              const applied = lastAppliedMaster500Id === item.id;
              const isPinned = pinnedMaster500Ids.includes(item.id);
              return (
                <div
                  key={item.id}
                  data-testid={`video-1200-item-${item.localIndex}`}
                  className={`w-full px-2.5 py-2 rounded-[4px] border flex items-center justify-between gap-2 transition-colors ${
                    applied
                      ? 'bg-[#15283d] border-[#31a8ff] text-white'
                      : 'bg-[var(--studio-bg)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-[var(--studio-ink)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-semibold truncate">{item.name}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-[var(--studio-ink-muted)] mt-0.5 truncate">
                      <span className="font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0">
                        #{item.number}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-emerald-300/90 shrink-0">{item.badge}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{item.description}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Pin ${item.name}`}
                      onClick={() => onTogglePinMaster500(item.id)}
                      className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                        isPinned ? 'text-amber-400' : 'text-[var(--studio-ink-muted)]'
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      data-testid={`video-1200-apply-${item.localIndex}`}
                      onClick={() => onApplyMaster500Feature(item.id)}
                      className="px-2.5 py-1 text-[10.5px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white whitespace-nowrap"
                    >
                      {applied ? 'Applied' : 'Apply'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : toolsCatalogMode === 'ultra500' ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={ultra500Search}
                data-testid="video-500-search"
                aria-label="Search 500 Ultra video editing features and optimizations"
                placeholder="Search 500 Ultra tools (proxy, ramp, LUT, 4K...)"
                onChange={(e) => onChangeUltra500Search(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)]"
              />
            </div>
            <span
              data-testid="video-500-count"
              className="text-[11px] font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0"
            >
              {filteredUltra500Features.length} / {VIDEO_ULTRA_500_FEATURES.length}
            </span>
          </div>

          {/* 10 Category Filter Buttons (50 each) */}
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => onChangeUltra500Category('all')}
              className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                ultra500Category === 'all'
                  ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                  : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
              }`}
            >
              All (500)
            </button>
            {VIDEO_ULTRA_500_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                data-testid={`video-500-cat-${cat.id}`}
                onClick={() => onChangeUltra500Category(cat.id)}
                className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                  ultra500Category === cat.id
                    ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                    : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                {cat.shortLabel} (50)
              </button>
            ))}
          </div>

          {/* Pinned Quick Actions */}
          {pinnedUltra500Ids.length > 0 && !ultra500Search && ultra500Category === 'all' && (
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <span className="text-[10px] text-[var(--studio-ink-muted)] shrink-0">Quick:</span>
              {pinnedUltra500Ids.map((pid) => {
                const feat = VIDEO_ULTRA_500_FEATURES.find((f) => f.id === pid);
                if (!feat) return null;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onApplyUltra500Feature(pid)}
                    className="px-2 py-0.5 text-[10px] rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-accent)] text-[var(--studio-ink)] hover:text-white border border-[var(--studio-border)] whitespace-nowrap shrink-0 transition-colors"
                  >
                    {feat.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Scrollable 500-Feature Interactive List */}
          <div
            data-testid="video-500-list"
            className="space-y-1 max-h-[520px] overflow-y-auto pr-0.5"
          >
            {filteredUltra500Features.map((item) => {
              const applied = lastAppliedUltra500Id === item.id;
              const isPinned = pinnedUltra500Ids.includes(item.id);
              return (
                <div
                  key={item.id}
                  data-testid={`video-500-item-${item.localIndex}`}
                  className={`w-full px-2.5 py-2 rounded-[4px] border flex items-center justify-between gap-2 transition-colors ${
                    applied
                      ? 'bg-[#15283d] border-[#31a8ff] text-white'
                      : 'bg-[var(--studio-bg)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-[var(--studio-ink)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-semibold truncate">{item.name}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-[var(--studio-ink-muted)] mt-0.5 truncate">
                      <span className="font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0">
                        #{item.number}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-emerald-300/90 shrink-0">{item.badge}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{item.description}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Pin ${item.name}`}
                      onClick={() => onTogglePinUltra500(item.id)}
                      className={`p-1 rounded hover:bg-[var(--studio-hover)] ${
                        isPinned ? 'text-amber-400' : 'text-[var(--studio-ink-muted)]'
                      }`}
                    >
                      <Pin className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      data-testid={`video-500-apply-${item.localIndex}`}
                      onClick={() => onApplyUltra500Feature(item.id)}
                      className="px-2.5 py-1 text-[10.5px] font-semibold rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white whitespace-nowrap"
                    >
                      {applied ? 'Applied' : 'Apply'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={featureSearch}
                data-testid="video-200-search"
                aria-label="Search 200 classic video editing features"
                placeholder="Search 200 classic video features (LUT, ProRes, GIF, split...)"
                onChange={(e) => onChangeFeatureSearch(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 text-[11.5px] rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-[var(--studio-ink)]"
              />
            </div>
            <span
              data-testid="video-200-count"
              className="text-[11px] font-mono tabular-nums text-[var(--studio-accent-strong)] shrink-0"
            >
              {filteredFeatures.length} / {PRO_VIDEO_200_FEATURES.length}
            </span>
          </div>

          {/* Category Filter Strip */}
          <div className="flex flex-wrap gap-1">
            {FEATURE_GROUP_FILTERS.map((gf) => (
              <button
                key={gf.id}
                type="button"
                onClick={() => onChangeFeatureGroupFilter(gf.id)}
                className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border transition-colors ${
                  featureGroupFilter === gf.id
                    ? 'bg-[var(--studio-accent)] border-[var(--studio-accent)] text-white'
                    : 'bg-[var(--studio-bg)] border-[var(--studio-border)] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                }`}
              >
                {gf.label}
              </button>
            ))}
          </div>

          {/* Interactive Classic 200-Feature Catalog */}
          <div
            data-testid="video-200-list"
            className="space-y-1 max-h-[480px] overflow-y-auto pr-0.5"
          >
            {filteredFeatures.map((item) => {
              const applied = lastAppliedFeatureId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onApplyProFeature(item)}
                  className={`w-full px-2.5 py-2 rounded-[4px] border text-left flex items-start justify-between gap-2 transition-colors ${
                    applied
                      ? 'bg-[#15283d] border-[#31a8ff] text-white'
                      : 'bg-[var(--studio-bg)] border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] text-[var(--studio-ink)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-[var(--studio-accent-strong)] shrink-0">
                        #{String(item.number).padStart(3, '0')}
                      </span>
                      <span className="text-[11.5px] font-semibold truncate">{item.name}</span>
                    </div>
                    <p className="text-[10.5px] text-[var(--studio-ink-muted)] leading-snug mt-0.5">
                      {item.description}
                    </p>
                  </div>
                  <span className="shrink-0 flex flex-col items-end gap-1">
                    <span className="text-[9.5px] font-mono uppercase text-[var(--studio-ink-muted)]">
                      {item.groupLabel}
                    </span>
                    {applied && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Pure layout & clamping math for Adobe-style resizable studio split-panes.
 * Kept framework-free so every drag calculation and reset rule is unit-tested.
 */

export function clampPaneSize(value: number, min: number, max: number): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) ? Math.max(safeMin, max) : safeMin;
  if (!Number.isFinite(value)) return safeMin;
  return Math.round(Math.max(safeMin, Math.min(safeMax, value)));
}

/**
 * Computes a resized pixel dimension from a pointer delta.
 * `direction = 1` means dragging right/down increases size (e.g. left sidebar or top pane).
 * `direction = -1` means dragging left/up increases size (e.g. right sidebar or bottom timeline).
 */
export function applyPaneDelta(
  startSizePx: number,
  deltaPx: number,
  direction: 1 | -1,
  minPx: number,
  maxPx: number
): number {
  const safeStart = Number.isFinite(startSizePx) ? startSizePx : minPx;
  const safeDelta = Number.isFinite(deltaPx) ? deltaPx : 0;
  return clampPaneSize(safeStart + safeDelta * direction, minPx, maxPx);
}

/**
 * Computes a resized percentage split (0..100) from a pointer pixel delta inside a container.
 */
export function applySplitRatioDelta(
  startRatioPct: number,
  deltaPx: number,
  containerSizePx: number,
  minPct: number,
  maxPct: number
): number {
  const safeMin = Math.max(5, Math.min(95, Number.isFinite(minPct) ? minPct : 20));
  const safeMax = Math.max(safeMin, Math.min(95, Number.isFinite(maxPct) ? maxPct : 80));
  const safeStart = Number.isFinite(startRatioPct) ? startRatioPct : 50;
  if (!Number.isFinite(containerSizePx) || containerSizePx <= 1) {
    return Number(Math.max(safeMin, Math.min(safeMax, safeStart)).toFixed(2));
  }
  const safeDelta = Number.isFinite(deltaPx) ? deltaPx : 0;
  const deltaPct = (safeDelta / containerSizePx) * 100;
  const next = Math.max(safeMin, Math.min(safeMax, safeStart + deltaPct));
  return Number(next.toFixed(2));
}

export interface StudioPanelLayoutDefaults {
  visualizerLeftPx: number;
  visualizerRightPx: number;
  visualizerTimelinePx: number;
  visualizerTrackHeaderPx: number;
  visualizerAudioTrackPct: number;
  videoEditorTopPct: number;
  videoEditorLeftTopPx: number;
  videoEditorLeftBottomPx: number;
  videoEditorTrackHeaderPx: number;
  audioRightLyricsPx: number;
  audioTopDeckPx: number;
  audioSpectrumPx: number;
  audioEmptyCardPx: number;
  photoLeftBinPx: number;
  photoRightInspectorPx: number;
  photoHistogramPx: number;
  photoQuickFiltersPx: number;
  aiSplitLeftPct: number;
  aiReleaseKitLeftPct: number;
  aiHistoryRightPx: number;
}

export const DEFAULT_STUDIO_PANEL_LAYOUT: StudioPanelLayoutDefaults = {
  visualizerLeftPx: 344,
  visualizerRightPx: 352,
  visualizerTimelinePx: 256,
  visualizerTrackHeaderPx: 78,
  visualizerAudioTrackPct: 62,
  videoEditorTopPct: 54,
  videoEditorLeftTopPx: 392,
  videoEditorLeftBottomPx: 392,
  videoEditorTrackHeaderPx: 148,
  audioRightLyricsPx: 356,
  audioTopDeckPx: 304,
  audioSpectrumPx: 88,
  audioEmptyCardPx: 232,
  photoLeftBinPx: 204,
  photoRightInspectorPx: 336,
  photoHistogramPx: 104,
  photoQuickFiltersPx: 118,
  aiSplitLeftPct: 52,
  aiReleaseKitLeftPct: 42,
  aiHistoryRightPx: 288,
};

export const PANEL_LAYOUT_RESET_EVENT = 'trgvc:reset-panel-layouts';

export function dispatchResetAllPanelLayouts(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PANEL_LAYOUT_RESET_EVENT));
  }
}

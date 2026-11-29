import type { LyricCue } from '../types';
import { sortLyricCues } from './lyrics';

export const DEFAULT_SMART_MERGE_GAP_SEC = 0.5;
export const DEFAULT_SMART_MERGE_MAX_CHARS = 90;
export const DEFAULT_SMART_MERGE_MAX_DURATION_SEC = 8.5;

export interface SmartMergeOptions {
  /** Merge adjacent cues when (next.startTime - prev.endTime) < maxGapSec. Default: 0.5s */
  maxGapSec?: number;
  /** Maximum combined character length to keep merged lyrics easy to read. Default: 90 */
  maxCombinedChars?: number;
  /** Maximum combined cue duration in seconds to prevent runaway chaining. Default: 8.5s */
  maxMergedDurationSec?: number;
}

export interface SmartMergePairCandidate {
  prevId: string;
  nextId: string;
  gapSec: number;
  previewText: string;
  canMerge: boolean;
  skipReason?: 'too-long' | 'too-durable';
}

export interface SmartMergeAnalysis {
  maxGapSec: number;
  /** Total adjacent pairs whose gap is strictly less than maxGapSec */
  totalTightGaps: number;
  /** Pairs that will actually be merged when smartMergeAdjacentCues runs */
  mergeablePairCount: number;
  /** Cue count after running smartMergeAdjacentCues */
  projectedCueCount: number;
  /** Tight-gap pairs skipped to protect on-screen readability */
  skippedForReadabilityCount: number;
  /** Per-pair details indexed by original adjacent order */
  candidates: SmartMergePairCandidate[];
}

export interface SmartMergeResult {
  cues: LyricCue[];
  mergedPairCount: number;
  mergedGroupCount: number;
  skippedForReadabilityCount: number;
}

/**
 * Joins two adjacent lyric strings naturally without duplicate whitespace or broken hyphenation.
 */
export function smartJoinLyricTexts(firstText: string, secondText: string): string {
  const first = firstText.trim().replace(/\s+/g, ' ');
  const second = secondText.trim().replace(/\s+/g, ' ');
  if (!first) return second;
  if (!second) return first;
  if (first.endsWith('-') && !first.endsWith(' -')) {
    return `${first.slice(0, -1)}${second}`;
  }
  return `${first} ${second}`;
}

function resolveOptions(options?: SmartMergeOptions) {
  const maxGapSec =
    typeof options?.maxGapSec === 'number' && Number.isFinite(options.maxGapSec) && options.maxGapSec > 0
      ? options.maxGapSec
      : DEFAULT_SMART_MERGE_GAP_SEC;
  const maxCombinedChars =
    typeof options?.maxCombinedChars === 'number' &&
    Number.isFinite(options.maxCombinedChars) &&
    options.maxCombinedChars >= 20
      ? options.maxCombinedChars
      : DEFAULT_SMART_MERGE_MAX_CHARS;
  const maxMergedDurationSec =
    typeof options?.maxMergedDurationSec === 'number' &&
    Number.isFinite(options.maxMergedDurationSec) &&
    options.maxMergedDurationSec >= 1
      ? options.maxMergedDurationSec
      : DEFAULT_SMART_MERGE_MAX_DURATION_SEC;

  return { maxGapSec, maxCombinedChars, maxMergedDurationSec };
}

/**
 * Intelligently merges adjacent lyric cues when the gap between them is strictly less than
 * `maxGapSec` (default 0.5s), while enforcing readability limits on combined character count
 * and merged display duration so lyrics remain smooth and comfortable to read.
 */
export function smartMergeAdjacentCues(
  cues: LyricCue[],
  options?: SmartMergeOptions
): SmartMergeResult {
  const sorted = sortLyricCues(cues);
  if (sorted.length <= 1) {
    return {
      cues: sorted.map((c) => ({ ...c })),
      mergedPairCount: 0,
      mergedGroupCount: 0,
      skippedForReadabilityCount: 0,
    };
  }

  const { maxGapSec, maxCombinedChars, maxMergedDurationSec } = resolveOptions(options);
  const merged: LyricCue[] = [{ ...sorted[0] }];
  let mergedPairCount = 0;
  let mergedGroupCount = 0;
  let skippedForReadabilityCount = 0;
  let currentGroupMerged = false;

  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    const gapSec = Number((curr.startTime - prev.endTime).toFixed(3));

    if (gapSec < maxGapSec) {
      const combinedText = smartJoinLyricTexts(prev.text, curr.text);
      const nextEnd = Math.max(prev.endTime, curr.endTime);
      const combinedDuration = Number((nextEnd - prev.startTime).toFixed(3));

      if (combinedText.length <= maxCombinedChars && combinedDuration <= maxMergedDurationSec) {
        merged[merged.length - 1] = {
          ...prev,
          endTime: Number(nextEnd.toFixed(2)),
          text: combinedText,
        };
        mergedPairCount += 1;
        if (!currentGroupMerged) {
          mergedGroupCount += 1;
          currentGroupMerged = true;
        }
        continue;
      }

      skippedForReadabilityCount += 1;
    }

    currentGroupMerged = false;
    merged.push({ ...curr });
  }

  return {
    cues: merged,
    mergedPairCount,
    mergedGroupCount,
    skippedForReadabilityCount,
  };
}

/**
 * Analyzes adjacent lyric gaps (< maxGapSec, default 0.5s) for live UI indicators,
 * inline per-pair merge buttons, and merge previews.
 */
export function analyzeAdjacentLyricGaps(
  cues: LyricCue[],
  options?: SmartMergeOptions
): SmartMergeAnalysis {
  const { maxGapSec, maxCombinedChars, maxMergedDurationSec } = resolveOptions(options);
  const sorted = sortLyricCues(cues);
  const candidates: SmartMergePairCandidate[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const prev = sorted[i];
    const next = sorted[i + 1];
    const gapSec = Number((next.startTime - prev.endTime).toFixed(3));
    if (gapSec < maxGapSec) {
      const previewText = smartJoinLyricTexts(prev.text, next.text);
      const combinedDuration = Number((Math.max(prev.endTime, next.endTime) - prev.startTime).toFixed(3));
      let skipReason: 'too-long' | 'too-durable' | undefined;
      if (previewText.length > maxCombinedChars) {
        skipReason = 'too-long';
      } else if (combinedDuration > maxMergedDurationSec) {
        skipReason = 'too-durable';
      }
      candidates.push({
        prevId: prev.id,
        nextId: next.id,
        gapSec,
        previewText,
        canMerge: !skipReason,
        skipReason,
      });
    }
  }

  const simulated = smartMergeAdjacentCues(sorted, {
    maxGapSec,
    maxCombinedChars,
    maxMergedDurationSec,
  });

  return {
    maxGapSec,
    totalTightGaps: candidates.length,
    mergeablePairCount: simulated.mergedPairCount,
    projectedCueCount: simulated.cues.length,
    skippedForReadabilityCount: simulated.skippedForReadabilityCount,
    candidates,
  };
}

/**
 * Merges a single specific cue with its immediately following adjacent cue.
 */
export function mergeSingleAdjacentPair(
  cues: LyricCue[],
  firstCueId: string
): { cues: LyricCue[]; merged: boolean } {
  const sorted = sortLyricCues(cues);
  const idx = sorted.findIndex((c) => c.id === firstCueId);
  if (idx < 0 || idx >= sorted.length - 1) {
    return { cues: sorted, merged: false };
  }

  const first = sorted[idx];
  const second = sorted[idx + 1];
  const mergedCue: LyricCue = {
    ...first,
    endTime: Number(Math.max(first.endTime, second.endTime).toFixed(2)),
    text: smartJoinLyricTexts(first.text, second.text),
  };

  const next = [...sorted.slice(0, idx), mergedCue, ...sorted.slice(idx + 2)];
  return { cues: next, merged: true };
}

/**
 * TRGVC Studio — Unified Export Studio Render Queue Engine
 * Pure, deterministic batch queue supporting multiple Video Sequence delivery
 * specs (e.g. 16:9 4K YouTube + 9:16 Vertical Reels + 1:1 Square Cover) in one
 * sequential GPU-accelerated batch run.
 */

import type { ExportResolutionId } from '../types';
import type { VideoEditorFormatId } from './videoEditorPro200';
import { getVideoEditorFormatSpec } from './videoEditorPro200';
import {
  resolveOrientedDimensions,
  type ExportOrientationId,
} from './unifiedExportStudio';

export type RenderQueueItemStatus = 'queued' | 'rendering' | 'done' | 'error';

export interface VideoRenderQueueItem {
  id: string;
  label: string;
  formatId: VideoEditorFormatId;
  orientation: ExportOrientationId;
  resolutionId: ExportResolutionId;
  fps: 24 | 25 | 30 | 50 | 60;
  bitrateMbps: number;
  replaceWithStudioAudio: boolean;
  outputFilename: string;
  width: number;
  height: number;
  status: RenderQueueItemStatus;
  progressPct: number;
  downloadUrl?: string | null;
  outputBytes?: number;
  errorMessage?: string;
}

export interface CreateQueueItemInput {
  sequenceSlug: string;
  label?: string;
  formatId: VideoEditorFormatId;
  orientation: ExportOrientationId;
  resolutionId: ExportResolutionId;
  fps: 24 | 25 | 30 | 50 | 60;
  bitrateMbps: number;
  replaceWithStudioAudio: boolean;
}

export function createVideoRenderQueueItem(
  input: CreateQueueItemInput,
  idSuffix?: string
): VideoRenderQueueItem {
  const spec = getVideoEditorFormatSpec(input.formatId);
  const dims = resolveOrientedDimensions(input.orientation, input.resolutionId);
  const slug =
    (input.sequenceSlug || 'video-export')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'video-export';
  const orientSlug = input.orientation.replace(':', 'x');
  const outputFilename = `${slug}-${orientSlug}-${input.resolutionId}-${input.fps}fps.${spec.extension}`;
  const defaultLabel = `${spec.shortLabel} · ${input.orientation} · ${input.resolutionId.toUpperCase()} ${input.fps}fps`;

  return {
    id: `rq-${Date.now().toString(36)}-${idSuffix ?? Math.random().toString(36).slice(2, 7)}`,
    label: input.label?.trim() || defaultLabel,
    formatId: input.formatId,
    orientation: input.orientation,
    resolutionId: input.resolutionId,
    fps: input.fps,
    bitrateMbps: input.bitrateMbps,
    replaceWithStudioAudio: input.replaceWithStudioAudio,
    outputFilename,
    width: dims.width,
    height: dims.height,
    status: 'queued',
    progressPct: 0,
  };
}

/**
 * Creates a ready-to-render 3-platform delivery bundle:
 * 1) YouTube 16:9 4K Master (MP4 H.264)
 * 2) Reels / Shorts / TikTok 9:16 Full HD 60fps
 * 3) Square 1:1 Social Cut
 */
export function createSocialDeliveryBundleQueueItems(
  sequenceSlug: string,
  replaceWithStudioAudio = false
): VideoRenderQueueItem[] {
  return [
    createVideoRenderQueueItem(
      {
        sequenceSlug,
        label: 'YouTube Master · 16:9 4K 30fps',
        formatId: 'mp4-h264',
        orientation: '16:9',
        resolutionId: '4k',
        fps: 30,
        bitrateMbps: 35,
        replaceWithStudioAudio,
      },
      'yt169'
    ),
    createVideoRenderQueueItem(
      {
        sequenceSlug,
        label: 'Reels / Shorts · 9:16 FHD 60fps',
        formatId: 'mp4-h264',
        orientation: '9:16',
        resolutionId: 'fhd',
        fps: 60,
        bitrateMbps: 20,
        replaceWithStudioAudio,
      },
      'reels916'
    ),
    createVideoRenderQueueItem(
      {
        sequenceSlug,
        label: 'Social Feed · 1:1 Square FHD',
        formatId: 'mp4-h264',
        orientation: '1:1',
        resolutionId: 'fhd',
        fps: 30,
        bitrateMbps: 16,
        replaceWithStudioAudio,
      },
      'sq11'
    ),
  ];
}

export function enqueueRenderQueueItem(
  queue: readonly VideoRenderQueueItem[],
  item: VideoRenderQueueItem,
  maxItems = 20
): VideoRenderQueueItem[] {
  const next = [...queue, item];
  return next.length > maxItems ? next.slice(next.length - maxItems) : next;
}

export function removeRenderQueueItem(
  queue: readonly VideoRenderQueueItem[],
  itemId: string
): VideoRenderQueueItem[] {
  return queue.filter((q) => q.id !== itemId);
}

export function moveRenderQueueItem(
  queue: readonly VideoRenderQueueItem[],
  itemId: string,
  direction: 'up' | 'down'
): VideoRenderQueueItem[] {
  const idx = queue.findIndex((q) => q.id === itemId);
  if (idx < 0) return [...queue];
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= queue.length) return [...queue];
  const copy = [...queue];
  const [moved] = copy.splice(idx, 1);
  copy.splice(targetIdx, 0, moved);
  return copy;
}

export function clearCompletedRenderQueueItems(
  queue: readonly VideoRenderQueueItem[]
): VideoRenderQueueItem[] {
  return queue.filter((q) => q.status !== 'done');
}

export function summarizeRenderQueue(queue: readonly VideoRenderQueueItem[]): {
  total: number;
  queued: number;
  rendering: number;
  done: number;
  error: number;
} {
  let queued = 0;
  let rendering = 0;
  let done = 0;
  let error = 0;
  for (const item of queue) {
    if (item.status === 'queued') queued += 1;
    else if (item.status === 'rendering') rendering += 1;
    else if (item.status === 'done') done += 1;
    else if (item.status === 'error') error += 1;
  }
  return { total: queue.length, queued, rendering, done, error };
}

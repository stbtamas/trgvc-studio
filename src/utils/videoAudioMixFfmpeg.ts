/**
 * Pure, deterministic FFmpeg multi-track audio mixing filtergraph builder
 * for the TRGVC Studio Video Editor backend.
 *
 * Zero DOM/Node FS dependencies — safely shared & unit-tested via node:test.
 * Supports mixing original video audio (A1) together with any number of trimmed,
 * split, faded, and timeline-positioned added audio clips (A2, A3, ...), as well
 * as added-audio-only or original-audio-only export modes.
 */

import type { VideoExportAudioMixMode } from './videoEditorPro200';

export interface ExportableAudioLayerClip {
  id: string;
  trackId: string;
  audioFileIndex: number;
  /** Optional index into server resolvedSources when sourcing audio from a video file (e.g. V2/V3 overlay or video dropped on audio lane) */
  sourceVideoIndex?: number;
  /** True when this clip represents embedded audio from an overlay video track (V2/V3/V4+) */
  isOverlayVideoAudio?: boolean;
  startSec: number;
  sourceOffsetSec: number;
  durationSec: number;
  /** Optional probed source media duration to safely clamp atrim start */
  sourceDurationSec?: number;
  volumePct: number;
  fadeInSec: number;
  fadeOutSec: number;
  muted: boolean;
}

export interface ExportableTimelineTrack {
  id: string;
  kind?: string;
  muted?: boolean;
  solo?: boolean;
  volumePct?: number;
}

export interface ResolvedAudibleAudioClip extends ExportableAudioLayerClip {
  effectiveGain: number;
}

export interface ResolvedAudioTrackMixPlan {
  audioMixMode: VideoExportAudioMixMode;
  includeOriginalAudio: boolean;
  originalTrackGain: number;
  audibleExtraClips: ResolvedAudibleAudioClip[];
}

export function sanitizeAudioMixMode(raw: unknown): VideoExportAudioMixMode {
  if (raw === 'added-only' || raw === 'original-only' || raw === 'mix') {
    return raw;
  }
  return 'mix';
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeExportableAudioClips(
  rawClips: unknown,
  availableFileCount: number,
  maxClips = 64,
  availableVideoSourceCount = 0
): ExportableAudioLayerClip[] {
  if (!Array.isArray(rawClips)) return [];
  const out: ExportableAudioLayerClip[] = [];
  for (let i = 0; i < rawClips.length && out.length < maxClips; i += 1) {
    const raw = rawClips[i] as Record<string, unknown> | null | undefined;
    if (!raw || typeof raw !== 'object') continue;
    const rawFileIdx = Math.floor(Number(raw.audioFileIndex ?? raw.fileIndex ?? -1));
    const rawVideoIdx =
      raw.sourceVideoIndex !== undefined && raw.sourceVideoIndex !== null
        ? Math.floor(Number(raw.sourceVideoIndex))
        : -1;
    const hasValidExtraFile =
      availableFileCount > 0 && Number.isFinite(rawFileIdx) && rawFileIdx >= 0 && rawFileIdx < availableFileCount;
    const hasValidVideoSource =
      availableVideoSourceCount > 0 &&
      Number.isFinite(rawVideoIdx) &&
      rawVideoIdx >= 0 &&
      rawVideoIdx < availableVideoSourceCount;
    if (!hasValidExtraFile && !hasValidVideoSource) {
      continue;
    }
    const durationSec = clampFinite(raw.durationSec, 0.1, 36000, 0);
    if (durationSec < 0.1) continue;
    const startSec = clampFinite(raw.startSec, 0, 36000, 0);
    const sourceOffsetSec = clampFinite(raw.sourceOffsetSec, 0, 36000, 0);
    const volumePct = clampFinite(raw.volumePct, 0, 200, 100);
    const maxFade = Math.max(0, durationSec * 0.45);
    const fadeInSec = clampFinite(raw.fadeInSec, 0, maxFade, 0);
    const fadeOutSec = clampFinite(raw.fadeOutSec, 0, maxFade, 0);
    const trackId =
      typeof raw.trackId === 'string' && /^[av]\d+$/i.test(raw.trackId)
        ? raw.trackId.toLowerCase()
        : 'a2';
    out.push({
      id: typeof raw.id === 'string' && raw.id.length <= 80 ? raw.id : `ac-${i + 1}`,
      trackId,
      audioFileIndex: hasValidExtraFile ? rawFileIdx : -1,
      ...(hasValidVideoSource ? { sourceVideoIndex: rawVideoIdx } : {}),
      ...(raw.isOverlayVideoAudio ? { isOverlayVideoAudio: true } : {}),
      startSec: Number(startSec.toFixed(3)),
      sourceOffsetSec: Number(sourceOffsetSec.toFixed(3)),
      durationSec: Number(durationSec.toFixed(3)),
      volumePct: Math.round(volumePct),
      fadeInSec: Number(fadeInSec.toFixed(3)),
      fadeOutSec: Number(fadeOutSec.toFixed(3)),
      muted: Boolean(raw.muted),
    });
  }
  return out;
}

export function sanitizeExportableAudioTracks(rawTracks: unknown): ExportableTimelineTrack[] {
  if (!Array.isArray(rawTracks)) return [];
  const out: ExportableTimelineTrack[] = [];
  for (let i = 0; i < rawTracks.length && out.length < 32; i += 1) {
    const raw = rawTracks[i] as Record<string, unknown> | null | undefined;
    if (!raw || typeof raw !== 'object') continue;
    const id = typeof raw.id === 'string' ? raw.id.toLowerCase() : '';
    if (!/^[avpt]\d+$/i.test(id)) continue;
    out.push({
      id,
      kind: typeof raw.kind === 'string' ? raw.kind : undefined,
      muted: Boolean(raw.muted),
      solo: Boolean(raw.solo),
      volumePct: Math.round(clampFinite(raw.volumePct, 0, 200, 100)),
    });
  }
  return out;
}

/**
 * Resolves which tracks/clips are audible given audioMixMode plus track Mute/Solo/Volume states.
 */
export function resolveAudioTrackMixPlan(input: {
  audioClips: readonly ExportableAudioLayerClip[];
  tracks: readonly ExportableTimelineTrack[];
  audioMixMode: VideoExportAudioMixMode;
  hasOriginalAudio: boolean;
}): ResolvedAudioTrackMixPlan {
  const mode = sanitizeAudioMixMode(input.audioMixMode);
  const allTrackMap = new Map<string, ExportableTimelineTrack>();
  for (const t of input.tracks) {
    allTrackMap.set(t.id.toLowerCase(), t);
  }
  const audioTracks = input.tracks.filter(
    (t) => t.kind === 'audio' || t.id.startsWith('a')
  );
  const anyAudioTrackSolo = audioTracks.some((t) => Boolean(t.solo));

  const a1Track = allTrackMap.get('a1');
  const a1MutedByState = Boolean(a1Track?.muted) || (anyAudioTrackSolo && !a1Track?.solo);
  const originalTrackGain = Number(
    (clampFinite(a1Track?.volumePct, 0, 200, 100) / 100).toFixed(3)
  );
  const includeOriginalAudio =
    input.hasOriginalAudio &&
    mode !== 'added-only' &&
    !a1MutedByState &&
    originalTrackGain > 0.001;

  const audibleExtraClips: ResolvedAudibleAudioClip[] = [];
  for (const clip of input.audioClips) {
    if (clip.muted || clip.durationSec < 0.1 || clip.volumePct <= 0) continue;

    if (clip.isOverlayVideoAudio) {
      // Embedded audio from V2/V3/V4+ overlay videos follows original-video audio rules
      if (mode === 'added-only') continue;
      const vTrack = allTrackMap.get(clip.trackId.toLowerCase());
      if (vTrack?.muted || anyAudioTrackSolo) continue;
      const trackVol = clampFinite(vTrack?.volumePct, 0, 200, 100) / 100;
      const clipVol = clampFinite(clip.volumePct, 0, 200, 100) / 100;
      const effectiveGain = Number(Math.max(0, Math.min(4, trackVol * clipVol)).toFixed(3));
      if (effectiveGain <= 0.001) continue;
      audibleExtraClips.push({ ...clip, effectiveGain });
      continue;
    }

    if (mode === 'original-only') continue;
    const track = allTrackMap.get(clip.trackId.toLowerCase());
    const trackMuted = Boolean(track?.muted) || (anyAudioTrackSolo && !track?.solo);
    if (trackMuted) continue;
    const trackVol = clampFinite(track?.volumePct, 0, 200, 100) / 100;
    const clipVol = clampFinite(clip.volumePct, 0, 200, 100) / 100;
    const effectiveGain = Number(Math.max(0, Math.min(4, trackVol * clipVol)).toFixed(3));
    if (effectiveGain <= 0.001) continue;
    audibleExtraClips.push({
      ...clip,
      effectiveGain,
    });
  }

  return {
    audioMixMode: mode,
    includeOriginalAudio,
    originalTrackGain,
    audibleExtraClips,
  };
}

export interface MultiTrackAudioMixGraphResult {
  filterParts: string[];
  audioOutLabel: string | null;
  usesBaseAudio: boolean;
  usedExtraClipCount: number;
}

/**
 * Builds a deterministic, injection-safe FFmpeg filtergraph snippet that mixes
 * optional base/original video audio (`baseAudioStreamLabel`, e.g. `[0:a:0]` or `[aout]`)
 * with 0..N trimmed, faded, timeline-positioned extra audio clips (`extraInputIndexByClipIndex`
 * or `extraInputIndexByFileIndex`).
 *
 * Every parameter is strictly numeric (formatted via `.toFixed` / `Math.round`),
 * never interpolating user strings into FFmpeg filter expressions.
 */
export function buildMultiTrackAudioMixFilterGraph(input: {
  baseAudioStreamLabel: string | null;
  includeOriginalAudio: boolean;
  originalTrackGain?: number;
  extraClips: readonly ResolvedAudibleAudioClip[];
  /** Preferred: maps extraClips array index -> dedicated FFmpeg `-i` input index (zero stream-reuse issues on split clips) */
  extraInputIndexByClipIndex?: ReadonlyMap<number, number>;
  /** Legacy fallback: maps clip.audioFileIndex -> FFmpeg `-i` input index */
  extraInputIndexByFileIndex?: ReadonlyMap<number, number>;
  totalDurationSec: number;
  masterFadeInSec?: number;
  masterFadeOutSec?: number;
  outputLabel?: string;
}): MultiTrackAudioMixGraphResult {
  const outLabel = input.outputLabel ?? 'amix_final';
  const totalDur = Number(Math.max(0.1, clampFinite(input.totalDurationSec, 0.1, 36000, 1)).toFixed(3));
  const filterParts: string[] = [];
  const mixInputs: string[] = [];

  let usesBaseAudio = false;
  if (input.includeOriginalAudio && input.baseAudioStreamLabel) {
    const baseGain = clampFinite(input.originalTrackGain, 0, 4, 1);
    const baseChain: string[] = [
      'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo',
      'asetpts=PTS-STARTPTS',
    ];
    if (Math.abs(baseGain - 1) > 0.005) {
      baseChain.push(`volume=${baseGain.toFixed(3)}`);
    }
    baseChain.push(`apad=whole_dur=${totalDur.toFixed(3)}`, `atrim=0:${totalDur.toFixed(3)}`, 'asetpts=PTS-STARTPTS');
    const baseIn = input.baseAudioStreamLabel.startsWith('[')
      ? input.baseAudioStreamLabel
      : `[${input.baseAudioStreamLabel}]`;
    filterParts.push(`${baseIn}${baseChain.join(',')}[amix_base]`);
    mixInputs.push('[amix_base]');
    usesBaseAudio = true;
  }

  let usedExtraClipCount = 0;
  for (let i = 0; i < input.extraClips.length; i += 1) {
    const clip = input.extraClips[i];
    const ffmpegInputIdx =
      input.extraInputIndexByClipIndex?.get(i) ??
      input.extraInputIndexByFileIndex?.get(clip.audioFileIndex);
    if (ffmpegInputIdx === undefined) continue;
    // Skip clips that start completely past the video end
    if (clip.startSec >= totalDur - 0.02) continue;

    const remainingTimelineDur = Math.max(0.05, totalDur - clip.startSec);
    let trimStart = Number(Math.max(0, clip.sourceOffsetSec).toFixed(3));
    let maxAvailSrcDur = clip.durationSec;
    if (typeof clip.sourceDurationSec === 'number' && Number.isFinite(clip.sourceDurationSec) && clip.sourceDurationSec > 0.05) {
      if (trimStart >= clip.sourceDurationSec - 0.05) {
        trimStart = 0;
      }
      maxAvailSrcDur = Math.max(0.05, Math.min(clip.durationSec, clip.sourceDurationSec - trimStart));
    }
    const effectiveClipDur = Number(Math.max(0.05, Math.min(maxAvailSrcDur, remainingTimelineDur)).toFixed(3));
    const delayMs = Math.max(0, Math.round(clip.startSec * 1000));

    const chain: string[] = [
      `atrim=start=${trimStart.toFixed(3)}:duration=${effectiveClipDur.toFixed(3)}`,
      'asetpts=PTS-STARTPTS',
      'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo',
    ];
    if (Math.abs(clip.effectiveGain - 1) > 0.005) {
      chain.push(`volume=${clip.effectiveGain.toFixed(3)}`);
    }
    if (clip.fadeInSec > 0.03) {
      const fi = Math.min(clip.fadeInSec, effectiveClipDur * 0.45);
      chain.push(`afade=t=in:st=0:d=${fi.toFixed(3)}:curve=qsin`);
    }
    if (clip.fadeOutSec > 0.03) {
      const fo = Math.min(clip.fadeOutSec, effectiveClipDur * 0.45);
      const foStart = Math.max(0, effectiveClipDur - fo);
      chain.push(`afade=t=out:st=${foStart.toFixed(3)}:d=${fo.toFixed(3)}:curve=qsin`);
    }
    if (delayMs > 0) {
      chain.push(`adelay=${delayMs}|${delayMs}`);
    }
    chain.push(`apad=whole_dur=${totalDur.toFixed(3)}`, `atrim=0:${totalDur.toFixed(3)}`, 'asetpts=PTS-STARTPTS');

    const label = `[amix_x${usedExtraClipCount}]`;
    filterParts.push(`[${ffmpegInputIdx}:a:0]${chain.join(',')}${label}`);
    mixInputs.push(label);
    usedExtraClipCount += 1;
  }

  if (mixInputs.length === 0) {
    return {
      filterParts: [],
      audioOutLabel: null,
      usesBaseAudio: false,
      usedExtraClipCount: 0,
    };
  }

  const masterTail: string[] = [];
  const masterFi = clampFinite(input.masterFadeInSec, 0, totalDur * 0.45, 0);
  const masterFo = clampFinite(input.masterFadeOutSec, 0, totalDur * 0.45, 0);
  if (masterFi > 0.05) {
    masterTail.push(`afade=t=in:st=0:d=${masterFi.toFixed(3)}:curve=qsin`);
  }
  if (masterFo > 0.05 && totalDur > masterFo + 0.05) {
    masterTail.push(`afade=t=out:st=${Math.max(0, totalDur - masterFo).toFixed(3)}:d=${masterFo.toFixed(3)}:curve=qsin`);
  }

  if (mixInputs.length === 1) {
    const tailStr = masterTail.length > 0 ? `,${masterTail.join(',')}` : '';
    filterParts.push(
      `${mixInputs[0]}aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo${tailStr},aresample=async=1:first_pts=0[${outLabel}]`
    );
  } else {
    // normalize=0 preserves true track gain without auto-halving volume when mixing 2+ tracks;
    // alimiter softly catches peaks above 0.95 to guarantee zero digital clipping.
    const tailStr = masterTail.length > 0 ? `,${masterTail.join(',')}` : '';
    filterParts.push(
      `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.95:level=disabled${tailStr},atrim=0:${totalDur.toFixed(3)},asetpts=PTS-STARTPTS,aresample=async=1:first_pts=0[${outLabel}]`
    );
  }

  return {
    filterParts,
    audioOutLabel: `[${outLabel}]`,
    usesBaseAudio,
    usedExtraClipCount,
  };
}

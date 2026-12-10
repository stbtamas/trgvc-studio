/**
 * TRGVC Studio — Dual-Deck Broadcast Switcher & Constant-Power Audio Crossfade Planner
 *
 * Pure, deterministic state machine that eliminates:
 * 1. Mid-transition `<video>` deck reloads (ping-pong Deck A / Deck B by clip slot parity)
 * 2. Premature audio cutoffs & frozen-frame seek-thrashing on untrimmed clips during transitions
 * 3. Linear -6 dB mid-transition volume dips (uses Premiere/Resolve Constant-Power cos/sin curves)
 * 4. Transition entry stalls (pre-cues the upcoming clip silently onto the idle opposite deck)
 */

import type {
  AudioCrossfadeType,
  TimelineClipSlot,
  VideoClipItem,
} from './videoEditorPro200';
import type { ActiveTransitionState } from './videoTransitionsEngine';

export type VideoDeckId = 'A' | 'B';

export interface AudioCrossfadePreset {
  id: AudioCrossfadeType;
  name: string;
  shortLabel: string;
  ffmpegCurve: 'qsin' | 'tri' | 'exp' | null;
  defaultDurationSec: number;
  description: string;
}

export const AUDIO_CROSSFADE_PRESETS: readonly AudioCrossfadePreset[] = [
  {
    id: 'constant-power',
    name: 'Constant Power (+0 dB)',
    shortLabel: 'Const Power',
    ffmpegCurve: 'qsin',
    defaultDurationSec: 0.6,
    description:
      'Equal-power quarter-sine crossfade with zero mid-cut volume dip. Ideal for seamless speech, music, and ambient beds.',
  },
  {
    id: 'constant-gain',
    name: 'Constant Gain (Linear)',
    shortLabel: 'Const Gain',
    ffmpegCurve: 'tri',
    defaultDurationSec: 0.5,
    description:
      'Linear crossfade ramp keeping combined amplitude flat across correlated room tone and matched stems.',
  },
  {
    id: 'exponential',
    name: 'Exponential Smooth',
    shortLabel: 'Exp Fade',
    ffmpegCurve: 'exp',
    defaultDurationSec: 0.85,
    description:
      'Logarithmic tail decay with gentle swell-in for dramatic scene transitions and musical tails.',
  },
  {
    id: 'none',
    name: 'None (Hard Audio Cut)',
    shortLabel: 'None',
    ffmpegCurve: null,
    defaultDurationSec: 0,
    description: 'Instant hard audio cut at the clip boundary with no crossfade blend.',
  },
];

export function findAudioCrossfadePreset(
  id: AudioCrossfadeType | string | null | undefined
): AudioCrossfadePreset {
  return (
    AUDIO_CROSSFADE_PRESETS.find((p) => p.id === id) ??
    AUDIO_CROSSFADE_PRESETS[AUDIO_CROSSFADE_PRESETS.length - 1]
  );
}

export function getAudioCrossfadeShortLabel(
  id: AudioCrossfadeType | string | null | undefined
): string {
  return findAudioCrossfadePreset(id).shortLabel;
}

export interface DeckSyncTarget {
  deck: VideoDeckId;
  clip: VideoClipItem | null;
  slotIndex: number;
  targetTimeSec: number;
  /** Audio crossfade gain multiplier in [0..1] (0 = silent / muted) */
  audioGain: number;
  /** Whether this deck should actively advance playback (false = pre-cued / held still) */
  shouldPlay: boolean;
  /** Whether this deck is only pre-cueing an upcoming clip in the background */
  isPreCue: boolean;
}

export interface DualDeckTransitionPlan {
  deckA: DeckSyncTarget;
  deckB: DeckSyncTarget;
  /** Which deck currently holds the outgoing clip (for canvas `fromCanvas`) */
  outgoingDeck: VideoDeckId | null;
  /** Which deck currently holds the incoming clip (for canvas `toCanvas`) */
  incomingDeck: VideoDeckId | null;
  /** Which deck holds the sole active clip when no transition is active */
  primaryActiveDeck: VideoDeckId;
  /** Active independent audio crossfade state when playing across a cut seam */
  activeAudioCrossfade?: {
    curve: AudioCrossfadeType;
    durationSec: number;
    cutSec: number;
    progress: number;
  } | null;
}

export function getStableDeckForSlotIndex(slotIndex: number): VideoDeckId {
  return Math.abs(Math.floor(slotIndex)) % 2 === 0 ? 'A' : 'B';
}

/**
 * Constant-Power (Equal-Power) crossfade gain pair.
 * Satisfies `outgoingGain^2 + incomingGain^2 = 1.0` across [0..1] with zero mid-transition dip.
 */
export function computeConstantPowerGains(progress01: number): {
  outgoingGain: number;
  incomingGain: number;
} {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress01) ? progress01 : 0));
  const angle = p * Math.PI * 0.5;
  return {
    outgoingGain: Number(Math.cos(angle).toFixed(4)),
    incomingGain: Number(Math.sin(angle).toFixed(4)),
  };
}

/**
 * Evaluates outgoing & incoming audio gain multipliers for any supported audio crossfade curve.
 */
export function computeAudioCrossfadeGains(
  progress01: number,
  curve: AudioCrossfadeType = 'constant-power'
): {
  outgoingGain: number;
  incomingGain: number;
} {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress01) ? progress01 : 0));
  switch (curve) {
    case 'constant-gain':
      return {
        outgoingGain: Number((1 - p).toFixed(4)),
        incomingGain: Number(p.toFixed(4)),
      };
    case 'exponential':
      return {
        outgoingGain: Number(((1 - p) * (1 - p)).toFixed(4)),
        incomingGain: Number((p * p).toFixed(4)),
      };
    case 'none':
      return p < 0.5
        ? { outgoingGain: 1, incomingGain: 0 }
        : { outgoingGain: 0, incomingGain: 1 };
    case 'constant-power':
    default:
      return computeConstantPowerGains(p);
  }
}

function clampSourceTime(clip: VideoClipItem, rawSec: number, allowHandles: boolean): number {
  const minSec = allowHandles ? 0 : clip.trimStartSec;
  const maxSec = allowHandles
    ? Math.max(clip.trimEndSec, clip.sourceDurationSec || clip.trimEndSec)
    : clip.trimEndSec;
  return Number(Math.max(minSec, Math.min(maxSec, rawSec)).toFixed(4));
}

function resolveContinuousSourceTime(
  slot: TimelineClipSlot,
  timelineSec: number,
  allowHandles: boolean
): number {
  const clip = slot.clip;
  const speed = Math.max(0.25, Math.min(8, clip.speed || 1));
  const localDelta = timelineSec - slot.timelineStartSec;
  const raw = clip.reversed
    ? clip.trimEndSec - localDelta * speed
    : clip.trimStartSec + localDelta * speed;
  return clampSourceTime(clip, raw, allowHandles);
}

function createIdleDeck(deck: VideoDeckId): DeckSyncTarget {
  return {
    deck,
    clip: null,
    slotIndex: -1,
    targetTimeSec: 0,
    audioGain: 0,
    shouldPlay: false,
    isPreCue: false,
  };
}

export interface DualDeckPlanInput {
  slots: readonly TimelineClipSlot[];
  activeSlot: TimelineClipSlot | null;
  activeSourceTimeSec: number;
  activeTransition: ActiveTransitionState | null;
  playheadSec: number;
  isPlaying: boolean;
  /** Seconds ahead of next clip to silently pre-cue the opposite deck (default 3.0s) */
  preCueLeadSec?: number;
}

/**
 * Computes exact, reload-free Deck A & Deck B playback/audio targets for normal
 * timeline playback, active A->B / Intro / Outro transitions, and independent
 * per-cut Audio Crossfade transitions between any two video clips.
 */
export function resolveDualDeckTransitionPlan(input: DualDeckPlanInput): DualDeckTransitionPlan {
  const { slots, activeSlot, activeSourceTimeSec, activeTransition, playheadSec, isPlaying } =
    input;
  const preCueLeadSec = input.preCueLeadSec ?? 3.0;

  let deckA = createIdleDeck('A');
  let deckB = createIdleDeck('B');

  const assignDeck = (target: DeckSyncTarget) => {
    if (target.deck === 'A') deckA = target;
    else deckB = target;
  };

  // CASE 1: Video Cut transition between two clips (Clip A -> Clip B)
  if (
    activeTransition &&
    activeTransition.edge === 'cut' &&
    activeTransition.outgoingSlot &&
    activeTransition.incomingSlot
  ) {
    const outSlot = activeTransition.outgoingSlot;
    const inSlot = activeTransition.incomingSlot;
    const outDeck = getStableDeckForSlotIndex(outSlot.index);
    const inDeck: VideoDeckId = outDeck === 'A' ? 'B' : 'A';
    const curve: AudioCrossfadeType = inSlot.clip.audioCrossfadeId ?? 'constant-power';

    const half = activeTransition.durationSec * 0.5;
    const cutSec = activeTransition.cutSec;
    const winStart = cutSec - half;
    const winEnd = cutSec + half;

    // Determine available media handles past trimEnd (outgoing) and before trimStart (incoming)
    const outSpeed = Math.max(0.25, Math.min(8, outSlot.clip.speed || 1));
    const inSpeed = Math.max(0.25, Math.min(8, inSlot.clip.speed || 1));

    const outAvailableTailTimelineSec = outSlot.clip.reversed
      ? Math.max(0, outSlot.clip.trimStartSec / outSpeed)
      : Math.max(0, ((outSlot.clip.sourceDurationSec || outSlot.clip.trimEndSec) - outSlot.clip.trimEndSec) / outSpeed);
    const inAvailableHeadTimelineSec = inSlot.clip.reversed
      ? Math.max(0, ((inSlot.clip.sourceDurationSec || inSlot.clip.trimEndSec) - inSlot.clip.trimEndSec) / inSpeed)
      : Math.max(0, inSlot.clip.trimStartSec / inSpeed);

    // Outgoing clip rolls smoothly through its available tail handle (or cleanly finishes at cutSec)
    const outActiveEndSec = cutSec + Math.min(half, outAvailableTailTimelineSec);
    // Incoming clip begins rolling early if it has head handle (or cleanly begins at cutSec)
    const inActiveStartSec = cutSec - Math.min(half, inAvailableHeadTimelineSec);

    const outSpan = Math.max(0.05, outActiveEndSec - winStart);
    const outFadeProgress = Math.max(0, Math.min(1, (playheadSec - winStart) / outSpan));
    const outIsPastEnd = playheadSec >= outActiveEndSec - 0.015;
    const outGain =
      curve === 'none'
        ? playheadSec < cutSec
          ? 1
          : 0
        : outIsPastEnd
          ? 0
          : computeAudioCrossfadeGains(outFadeProgress, curve).outgoingGain;

    const inSpan = Math.max(0.05, winEnd - inActiveStartSec);
    const inFadeProgress = Math.max(0, Math.min(1, (playheadSec - inActiveStartSec) / inSpan));
    const inIsBeforeStart = playheadSec < inActiveStartSec - 0.005;
    const inGain =
      curve === 'none'
        ? playheadSec >= cutSec
          ? 1
          : 0
        : inIsBeforeStart
          ? 0
          : computeAudioCrossfadeGains(inFadeProgress, curve).incomingGain;

    const outTargetTime = resolveContinuousSourceTime(
      outSlot,
      Math.min(outActiveEndSec, playheadSec),
      outAvailableTailTimelineSec > 0.04
    );
    const inTargetTime = resolveContinuousSourceTime(
      inSlot,
      Math.max(inActiveStartSec, playheadSec),
      inAvailableHeadTimelineSec > 0.04
    );

    assignDeck({
      deck: outDeck,
      clip: outSlot.clip,
      slotIndex: outSlot.index,
      targetTimeSec: outTargetTime,
      audioGain: outGain,
      shouldPlay: isPlaying && !outIsPastEnd,
      isPreCue: false,
    });

    assignDeck({
      deck: inDeck,
      clip: inSlot.clip,
      slotIndex: inSlot.index,
      targetTimeSec: inTargetTime,
      audioGain: inGain,
      shouldPlay: isPlaying && !inIsBeforeStart,
      isPreCue: inIsBeforeStart,
    });

    return {
      deckA,
      deckB,
      outgoingDeck: outDeck,
      incomingDeck: inDeck,
      primaryActiveDeck: playheadSec < cutSec ? outDeck : inDeck,
      activeAudioCrossfade:
        curve !== 'none'
          ? {
              curve,
              durationSec: activeTransition.durationSec,
              cutSec,
              progress: activeTransition.progress,
            }
          : null,
    };
  }

  // CASE 1B: Independent Audio Crossfade on a Hard Video Cut (between Clip A and Clip B)
  if (!activeTransition && slots.length >= 2) {
    for (let i = 1; i < slots.length; i += 1) {
      const outSlot = slots[i - 1];
      const inSlot = slots[i];
      const curve = inSlot.clip.audioCrossfadeId;
      if (!curve || curve === 'none') continue;
      const preset = findAudioCrossfadePreset(curve);
      const rawDur = inSlot.clip.audioCrossfadeDurationSec ?? preset.defaultDurationSec;
      const maxSafeDur = Math.max(
        0.1,
        Math.min(outSlot.effectiveDurationSec * 0.9, inSlot.effectiveDurationSec * 0.9)
      );
      const dur = Math.min(maxSafeDur, Math.max(0.1, Math.min(4, rawDur || preset.defaultDurationSec)));
      const half = dur * 0.5;
      const cutSec = inSlot.timelineStartSec;
      const winStart = cutSec - half;
      const winEnd = cutSec + half;

      if (playheadSec >= winStart && playheadSec <= winEnd) {
        const outDeck = getStableDeckForSlotIndex(outSlot.index);
        const inDeck: VideoDeckId = outDeck === 'A' ? 'B' : 'A';
        const outSpeed = Math.max(0.25, Math.min(8, outSlot.clip.speed || 1));
        const inSpeed = Math.max(0.25, Math.min(8, inSlot.clip.speed || 1));

        const outAvailTail = outSlot.clip.reversed
          ? Math.max(0, outSlot.clip.trimStartSec / outSpeed)
          : Math.max(
              0,
              ((outSlot.clip.sourceDurationSec || outSlot.clip.trimEndSec) - outSlot.clip.trimEndSec) /
                outSpeed
            );
        const inAvailHead = inSlot.clip.reversed
          ? Math.max(
              0,
              ((inSlot.clip.sourceDurationSec || inSlot.clip.trimEndSec) - inSlot.clip.trimEndSec) /
                inSpeed
            )
          : Math.max(0, inSlot.clip.trimStartSec / inSpeed);

        const outActiveEndSec = cutSec + Math.min(half, outAvailTail);
        const inActiveStartSec = cutSec - Math.min(half, inAvailHead);

        const outSpan = Math.max(0.05, outActiveEndSec - winStart);
        const outFadeProgress = Math.max(0, Math.min(1, (playheadSec - winStart) / outSpan));
        const outIsPastEnd = playheadSec >= outActiveEndSec - 0.015;
        const outGain = outIsPastEnd
          ? 0
          : computeAudioCrossfadeGains(outFadeProgress, curve).outgoingGain;

        const inSpan = Math.max(0.05, winEnd - inActiveStartSec);
        const inFadeProgress = Math.max(0, Math.min(1, (playheadSec - inActiveStartSec) / inSpan));
        const inIsBeforeStart = playheadSec < inActiveStartSec - 0.005;
        const inGain = inIsBeforeStart
          ? 0
          : computeAudioCrossfadeGains(inFadeProgress, curve).incomingGain;

        const outTargetTime = resolveContinuousSourceTime(
          outSlot,
          Math.min(outActiveEndSec, playheadSec),
          outAvailTail > 0.04
        );
        const inTargetTime = resolveContinuousSourceTime(
          inSlot,
          Math.max(inActiveStartSec, playheadSec),
          inAvailHead > 0.04
        );

        assignDeck({
          deck: outDeck,
          clip: outSlot.clip,
          slotIndex: outSlot.index,
          targetTimeSec: outTargetTime,
          audioGain: outGain,
          shouldPlay: isPlaying && !outIsPastEnd,
          isPreCue: false,
        });

        assignDeck({
          deck: inDeck,
          clip: inSlot.clip,
          slotIndex: inSlot.index,
          targetTimeSec: inTargetTime,
          audioGain: inGain,
          shouldPlay: isPlaying && !inIsBeforeStart,
          isPreCue: inIsBeforeStart,
        });

        return {
          deckA,
          deckB,
          // Keep visual cut sharp while blending audio cleanly across the seam
          outgoingDeck: null,
          incomingDeck: null,
          primaryActiveDeck: playheadSec < cutSec ? outDeck : inDeck,
          activeAudioCrossfade: {
            curve,
            durationSec: Number(dur.toFixed(3)),
            cutSec,
            progress: Number(Math.max(0, Math.min(1, (playheadSec - winStart) / Math.max(0.05, dur))).toFixed(4)),
          },
        };
      }
    }
  }

  // CASE 2: Intro transition (Black -> Clip 0)
  if (activeTransition && activeTransition.edge === 'intro' && activeTransition.incomingSlot) {
    const slot = activeTransition.incomingSlot;
    const deck = getStableDeckForSlotIndex(slot.index);
    const { incomingGain } = computeConstantPowerGains(activeTransition.progress);
    assignDeck({
      deck,
      clip: slot.clip,
      slotIndex: slot.index,
      targetTimeSec: activeTransition.incomingSourceTimeSec,
      audioGain: incomingGain,
      shouldPlay: isPlaying,
      isPreCue: false,
    });
    return {
      deckA,
      deckB,
      outgoingDeck: null,
      incomingDeck: deck,
      primaryActiveDeck: deck,
      activeAudioCrossfade: null,
    };
  }

  // CASE 3: Outro transition (Last Clip -> Black)
  if (activeTransition && activeTransition.edge === 'outro' && activeTransition.outgoingSlot) {
    const slot = activeTransition.outgoingSlot;
    const deck = getStableDeckForSlotIndex(slot.index);
    const { outgoingGain } = computeConstantPowerGains(activeTransition.progress);
    assignDeck({
      deck,
      clip: slot.clip,
      slotIndex: slot.index,
      targetTimeSec: activeTransition.outgoingSourceTimeSec,
      audioGain: outgoingGain,
      shouldPlay: isPlaying,
      isPreCue: false,
    });
    return {
      deckA,
      deckB,
      outgoingDeck: deck,
      incomingDeck: null,
      primaryActiveDeck: deck,
      activeAudioCrossfade: null,
    };
  }

  // CASE 4: Standard playback (no active transition) + silent background pre-cue of next clip
  const currentSlot = activeSlot ?? slots[0] ?? null;
  if (!currentSlot) {
    return {
      deckA,
      deckB,
      outgoingDeck: null,
      incomingDeck: null,
      primaryActiveDeck: 'A',
      activeAudioCrossfade: null,
    };
  }

  const activeDeck = getStableDeckForSlotIndex(currentSlot.index);
  const idleDeck: VideoDeckId = activeDeck === 'A' ? 'B' : 'A';

  assignDeck({
    deck: activeDeck,
    clip: currentSlot.clip,
    slotIndex: currentSlot.index,
    targetTimeSec: activeSourceTimeSec,
    audioGain: 1,
    shouldPlay: isPlaying,
    isPreCue: false,
  });

  // Pre-cue the upcoming clip silently on the opposite deck before the cut arrives
  const nextSlot = slots[currentSlot.index + 1] ?? null;
  if (nextSlot && currentSlot.timelineEndSec - playheadSec <= preCueLeadSec) {
    const nextStart = nextSlot.clip.reversed ? nextSlot.clip.trimEndSec : nextSlot.clip.trimStartSec;
    assignDeck({
      deck: idleDeck,
      clip: nextSlot.clip,
      slotIndex: nextSlot.index,
      targetTimeSec: nextStart,
      audioGain: 0,
      shouldPlay: false,
      isPreCue: true,
    });
  }

  return {
    deckA,
    deckB,
    outgoingDeck: null,
    incomingDeck: null,
    primaryActiveDeck: activeDeck,
    activeAudioCrossfade: null,
  };
}

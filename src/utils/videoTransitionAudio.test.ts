import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimelineLayout, createVideoClip } from './videoEditorPro200';
import { resolveActiveTransitionAtTime } from './videoTransitionsEngine';
import {
  AUDIO_CROSSFADE_PRESETS,
  computeAudioCrossfadeGains,
  computeConstantPowerGains,
  getStableDeckForSlotIndex,
  resolveDualDeckTransitionPlan,
} from './videoTransitionAudio';

test('computeConstantPowerGains maintains flat acoustic power (cos^2 + sin^2 = 1) across crossfade', () => {
  for (const p of [0, 0.15, 0.25, 0.5, 0.75, 0.85, 1]) {
    const { outgoingGain, incomingGain } = computeConstantPowerGains(p);
    const power = outgoingGain * outgoingGain + incomingGain * incomingGain;
    assert.ok(Math.abs(power - 1) < 0.002, `Expected equal power = 1 at p=${p}, got ${power}`);
  }
  const mid = computeConstantPowerGains(0.5);
  assert.ok(Math.abs(mid.outgoingGain - Math.SQRT1_2) < 0.002);
  assert.ok(Math.abs(mid.incomingGain - Math.SQRT1_2) < 0.002);
});

test('dual-deck ping-pong keeps clip decks stable across cut transitions and pre-cues upcoming clips', () => {
  assert.equal(getStableDeckForSlotIndex(0), 'A');
  assert.equal(getStableDeckForSlotIndex(1), 'B');
  assert.equal(getStableDeckForSlotIndex(2), 'A');

  const c1 = createVideoClip({
    id: 'clip-1',
    name: 'Intro.mp4',
    sourceKind: 'upload',
    fileIndex: 0,
    durationSec: 10,
  });
  const c2 = {
    ...createVideoClip({
      id: 'clip-2',
      name: 'Main.mp4',
      sourceKind: 'upload',
      fileIndex: 1,
      durationSec: 10,
    }),
    transitionInId: 'tr-wave',
    transitionDurationSec: 1.0,
  };
  const slots = buildTimelineLayout([c1, c2]);

  // 1. At t=8.5s (1.5s before Wave transition): Clip 1 plays on Deck A at full gain, Clip 2 pre-cues silently on Deck B
  const before = resolveDualDeckTransitionPlan({
    slots,
    activeSlot: slots[0],
    activeSourceTimeSec: 8.5,
    activeTransition: null,
    playheadSec: 8.5,
    isPlaying: true,
  });
  assert.equal(before.deckA.clip?.id, 'clip-1');
  assert.equal(before.deckA.shouldPlay, true);
  assert.equal(before.deckA.audioGain, 1);
  assert.equal(before.deckB.clip?.id, 'clip-2');
  assert.equal(before.deckB.shouldPlay, false);
  assert.equal(before.deckB.audioGain, 0);
  assert.equal(before.deckB.isPreCue, true);

  // 2. First half of Wave transition on untrimmed clips (t=9.75s, progress=0.25):
  // Clip 1 STAYS on Deck A (zero reload!) and smoothly fades down; Clip 2 stays cued silently on Deck B (zero stutter at 0.0s!)
  const trFirstHalf = resolveActiveTransitionAtTime(slots, 9.75);
  assert.ok(trFirstHalf);
  const planFirstHalf = resolveDualDeckTransitionPlan({
    slots,
    activeSlot: slots[0],
    activeSourceTimeSec: 9.75,
    activeTransition: trFirstHalf,
    playheadSec: 9.75,
    isPlaying: true,
  });
  assert.equal(planFirstHalf.outgoingDeck, 'A');
  assert.equal(planFirstHalf.incomingDeck, 'B');
  assert.equal(planFirstHalf.deckA.clip?.id, 'clip-1');
  assert.equal(planFirstHalf.deckA.shouldPlay, true);
  assert.ok(planFirstHalf.deckA.audioGain > 0.65 && planFirstHalf.deckA.audioGain < 0.76);
  assert.equal(planFirstHalf.deckB.clip?.id, 'clip-2');
  assert.equal(planFirstHalf.deckB.shouldPlay, false);
  assert.equal(planFirstHalf.deckB.audioGain, 0);

  // 3. Second half of Wave transition (t=10.25s, progress=0.75):
  // Clip 2 smoothly plays & fades up on Deck B (already loaded!); Clip 1 holds cleanly silent on Deck A
  const trSecondHalf = resolveActiveTransitionAtTime(slots, 10.25);
  assert.ok(trSecondHalf);
  const planSecondHalf = resolveDualDeckTransitionPlan({
    slots,
    activeSlot: slots[1],
    activeSourceTimeSec: 0.25,
    activeTransition: trSecondHalf,
    playheadSec: 10.25,
    isPlaying: true,
  });
  assert.equal(planSecondHalf.deckB.clip?.id, 'clip-2');
  assert.equal(planSecondHalf.deckB.shouldPlay, true);
  assert.ok(planSecondHalf.deckB.audioGain > 0.65 && planSecondHalf.deckB.audioGain < 0.76);
  assert.equal(planSecondHalf.deckA.shouldPlay, false);
  assert.equal(planSecondHalf.deckA.audioGain, 0);
});

test('trimmed/split clips with media handles crossfade BOTH decks simultaneously at Constant Power', () => {
  // Both clips have 2s of media handles around the cut (trimEnd=8 of 10s, trimStart=2 of 10s)
  const c1 = {
    ...createVideoClip({
      id: 'trim-1',
      name: 'ShotA.mp4',
      sourceKind: 'upload',
      fileIndex: 0,
      durationSec: 10,
    }),
    trimEndSec: 8,
  };
  const c2 = {
    ...createVideoClip({
      id: 'trim-2',
      name: 'ShotB.mp4',
      sourceKind: 'upload',
      fileIndex: 1,
      durationSec: 10,
    }),
    trimStartSec: 2,
    transitionInId: 'tr-wave',
    transitionDurationSec: 1.0,
  };
  const slots = buildTimelineLayout([c1, c2]);

  // Exactly at cut midpoint (t=8.0s, progress=0.5): BOTH decks play simultaneously at ~0.707 equal power!
  const trMid = resolveActiveTransitionAtTime(slots, 8.0);
  assert.ok(trMid);
  const plan = resolveDualDeckTransitionPlan({
    slots,
    activeSlot: slots[1],
    activeSourceTimeSec: 2.0,
    activeTransition: trMid,
    playheadSec: 8.0,
    isPlaying: true,
  });
  assert.equal(plan.deckA.shouldPlay, true);
  assert.equal(plan.deckB.shouldPlay, true);
  assert.ok(Math.abs(plan.deckA.audioGain - Math.SQRT1_2) < 0.01);
  assert.ok(Math.abs(plan.deckB.audioGain - Math.SQRT1_2) < 0.01);
});

test('intro and outro transitions apply smooth Constant Power fade-in and fade-out audio gains', () => {
  const clip = {
    ...createVideoClip({
      id: 'solo',
      name: 'Solo.mp4',
      sourceKind: 'upload',
      fileIndex: 0,
      durationSec: 10,
    }),
    transitionInId: 'tr-dip-black',
    transitionDurationSec: 1.0,
    transitionOutId: 'tr-dip-black',
    transitionOutDurationSec: 1.0,
  };
  const slots = buildTimelineLayout([clip]);

  const introTr = resolveActiveTransitionAtTime(slots, 0.5);
  assert.ok(introTr && introTr.edge === 'intro');
  const introPlan = resolveDualDeckTransitionPlan({
    slots,
    activeSlot: slots[0],
    activeSourceTimeSec: 0.5,
    activeTransition: introTr,
    playheadSec: 0.5,
    isPlaying: true,
  });
  assert.ok(Math.abs(introPlan.deckA.audioGain - Math.SQRT1_2) < 0.01);

  const outroTr = resolveActiveTransitionAtTime(slots, 9.5);
  assert.ok(outroTr && outroTr.edge === 'outro');
  const outroPlan = resolveDualDeckTransitionPlan({
    slots,
    activeSlot: slots[0],
    activeSourceTimeSec: 9.5,
    activeTransition: outroTr,
    playheadSec: 9.5,
    isPlaying: true,
  });
  assert.ok(Math.abs(outroPlan.deckA.audioGain - Math.SQRT1_2) < 0.01);
});

test('computeAudioCrossfadeGains supports Constant Power, Constant Gain, Exponential, and None curves', () => {
  assert.equal(AUDIO_CROSSFADE_PRESETS.length, 4);

  // Constant Power: cos^2 + sin^2 = 1
  const cpMid = computeAudioCrossfadeGains(0.5, 'constant-power');
  assert.ok(Math.abs(cpMid.outgoingGain - Math.SQRT1_2) < 0.002);
  assert.ok(Math.abs(cpMid.incomingGain - Math.SQRT1_2) < 0.002);

  // Constant Gain (Linear): sum = 1
  const cgMid = computeAudioCrossfadeGains(0.5, 'constant-gain');
  assert.equal(cgMid.outgoingGain, 0.5);
  assert.equal(cgMid.incomingGain, 0.5);

  // Exponential: (1-p)^2 and p^2
  const expMid = computeAudioCrossfadeGains(0.5, 'exponential');
  assert.equal(expMid.outgoingGain, 0.25);
  assert.equal(expMid.incomingGain, 0.25);

  // None: hard switch at midpoint
  assert.deepEqual(computeAudioCrossfadeGains(0.4, 'none'), { outgoingGain: 1, incomingGain: 0 });
  assert.deepEqual(computeAudioCrossfadeGains(0.6, 'none'), { outgoingGain: 0, incomingGain: 1 });
});

test('independent audio crossfade between 2 hard-cut videos smoothly ramps audio while keeping visual cut crisp', () => {
  const c1 = {
    ...createVideoClip({
      id: 'hc-1',
      name: 'Scene1.mp4',
      sourceKind: 'upload',
      fileIndex: 0,
      durationSec: 10,
    }),
    trimEndSec: 8,
  };
  const c2 = {
    ...createVideoClip({
      id: 'hc-2',
      name: 'Scene2.mp4',
      sourceKind: 'upload',
      fileIndex: 1,
      durationSec: 10,
    }),
    trimStartSec: 2,
    transitionInId: 'tr-cut',
    transitionDurationSec: 0,
    audioCrossfadeId: 'constant-power' as const,
    audioCrossfadeDurationSec: 0.8,
  };
  const slots = buildTimelineLayout([c1, c2]);

  // At cut midpoint (8.0s): no visual transition, but activeAudioCrossfade blends Deck A & Deck B at equal power!
  const planAtCut = resolveDualDeckTransitionPlan({
    slots,
    activeSlot: slots[1],
    activeSourceTimeSec: 2.0,
    activeTransition: null,
    playheadSec: 8.0,
    isPlaying: true,
  });
  assert.equal(planAtCut.outgoingDeck, null);
  assert.equal(planAtCut.incomingDeck, null);
  assert.equal(planAtCut.primaryActiveDeck, 'B');
  assert.ok(planAtCut.activeAudioCrossfade);
  assert.equal(planAtCut.activeAudioCrossfade.curve, 'constant-power');
  assert.equal(planAtCut.activeAudioCrossfade.durationSec, 0.8);
  assert.equal(planAtCut.deckA.shouldPlay, true);
  assert.equal(planAtCut.deckB.shouldPlay, true);
  assert.ok(Math.abs(planAtCut.deckA.audioGain - Math.SQRT1_2) < 0.01);
  assert.ok(Math.abs(planAtCut.deckB.audioGain - Math.SQRT1_2) < 0.01);

  // Far away from the cut (4.0s): normal single-deck playback, no activeAudioCrossfade
  const planMidClip1 = resolveDualDeckTransitionPlan({
    slots,
    activeSlot: slots[0],
    activeSourceTimeSec: 4.0,
    activeTransition: null,
    playheadSec: 4.0,
    isPlaying: true,
  });
  assert.equal(planMidClip1.activeAudioCrossfade ?? null, null);
  assert.equal(planMidClip1.deckA.audioGain, 1);
  assert.equal(planMidClip1.deckB.audioGain, 0);
});


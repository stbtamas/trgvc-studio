export interface LyricBeatVibrationParams {
  beatPulse: number;
  isBeat?: boolean;
  beatPhase?: number;
  primaryHex?: string;
  secondaryHex?: string;
  timeMs?: number;
  reducedMotion?: boolean;
  strength?: number;
}

export interface LyricVibrationStyle {
  active: boolean;
  intensity: number;
  textShadow: string;
  transform: string;
  offsetX: number;
  offsetY: number;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return [0, 216, 255];
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 216, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Calculates dynamic multi-layered text-shadows and compositor-only micro-vibration
 * transforms from beatPulse metrics so LyricsPanel lyrics vibrate in sync with BPM beats.
 */
export function computeLyricBeatVibration(
  params: LyricBeatVibrationParams
): LyricVibrationStyle {
  const rawPulse = Number.isFinite(params.beatPulse) ? params.beatPulse : 0;
  const clampedPulse = Math.min(1, Math.max(0, rawPulse));
  const intensity = params.isBeat ? Math.max(clampedPulse, 1) : clampedPulse;
  const strength = Number.isFinite(params.strength)
    ? Math.max(0.1, params.strength ?? 1)
    : 1;

  if (intensity <= 0.015) {
    return {
      active: false,
      intensity: 0,
      textShadow: 'none',
      transform: 'translate3d(0px, 0px, 0)',
      offsetX: 0,
      offsetY: 0,
    };
  }

  const [r1, g1, b1] = parseHexRgb(params.primaryHex ?? '#00D8FF');
  const [r2, g2, b2] = parseHexRgb(params.secondaryHex ?? '#E273EE');

  const alpha1 = Math.min(0.95, 0.25 + intensity * 0.65).toFixed(3);
  const alpha2 = Math.min(0.85, 0.18 + intensity * 0.52).toFixed(3);
  const alphaGlow = Math.min(0.75, intensity * 0.55).toFixed(3);

  const blur1 = (3 + intensity * 9 * strength).toFixed(1);
  const blur2 = (5 + intensity * 14 * strength).toFixed(1);
  const blurGlow = (6 + intensity * 18 * strength).toFixed(1);

  if (params.reducedMotion) {
    return {
      active: true,
      intensity,
      textShadow: `0px 0px ${blurGlow}px rgba(${r1}, ${g1}, ${b1}, ${alphaGlow})`,
      transform: 'translate3d(0px, 0px, 0)',
      offsetX: 0,
      offsetY: 0,
    };
  }

  const timeMs = Number.isFinite(params.timeMs) ? params.timeMs! : 0;
  const beatPhase = Number.isFinite(params.beatPhase) ? params.beatPhase! : 0;
  // ~28Hz damped vibration wave locked with beat phase so each onset snaps crisply
  const oscAngle = timeMs * 0.175 + beatPhase * Math.PI * 4;
  const shadowAmp = Math.pow(intensity, 1.15) * 3.2 * strength;

  const dx = Number((Math.sin(oscAngle) * shadowAmp).toFixed(2));
  const dy = Number((Math.cos(oscAngle * 1.45) * shadowAmp * 0.55).toFixed(2));

  const tx = Number((Math.sin(oscAngle * 1.7) * intensity * 1.8 * strength).toFixed(2));
  const ty = Number((Math.cos(oscAngle * 2.1) * intensity * 1.1 * strength).toFixed(2));
  const scale = Number((1 + intensity * 0.024 * strength).toFixed(4));

  const textShadow = [
    `${dx}px ${dy}px ${blur1}px rgba(${r1}, ${g1}, ${b1}, ${alpha1})`,
    `${-dx}px ${-dy}px ${blur2}px rgba(${r2}, ${g2}, ${b2}, ${alpha2})`,
    `0px 0px ${blurGlow}px rgba(${r1}, ${g1}, ${b1}, ${alphaGlow})`,
  ].join(', ');

  return {
    active: true,
    intensity,
    textShadow,
    transform: `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`,
    offsetX: tx,
    offsetY: ty,
  };
}

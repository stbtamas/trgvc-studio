import type { Transition, Variants } from 'motion/react';

export const STUDIO_EASE = [0.16, 1, 0.3, 1] as const;

export const STUDIO_PANEL_TRANSITION: Transition = {
  duration: 0.18,
  ease: STUDIO_EASE,
};

export function getStaggerDelaySeconds(index: number, stepSeconds = 0.024, maxIndex = 6): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(index, maxIndex) * stepSeconds;
}

/**
 * Compositor-only (opacity + transform) section entry variants.
 * Honors reduced-motion preferences by collapsing translation and duration.
 */
export function createSectionEntryVariants(reducedMotion: boolean): Variants {
  if (reducedMotion) {
    return {
      hidden: { opacity: 0 },
      visible: {
        opacity: 1,
        transition: { duration: 0.01 },
      },
    };
  }

  return {
    hidden: { opacity: 0, y: 8 },
    visible: (index: number = 0) => ({
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.18,
        delay: getStaggerDelaySeconds(index),
        ease: STUDIO_EASE,
      },
    }),
  };
}

/**
 * Compositor-only container slide + fade variants for sidebar/panel layout toggles.
 */
export function createPanelContainerVariants(
  direction: 'left' | 'right',
  reducedMotion: boolean
): Variants {
  if (reducedMotion) {
    return {
      hidden: { opacity: 0 },
      visible: { opacity: 1, transition: { duration: 0.01 } },
      exit: { opacity: 0, transition: { duration: 0.01 } },
    };
  }

  const offsetX = direction === 'left' ? -10 : 10;
  return {
    hidden: { opacity: 0, x: offsetX },
    visible: {
      opacity: 1,
      x: 0,
      transition: STUDIO_PANEL_TRANSITION,
    },
    exit: {
      opacity: 0,
      x: offsetX,
      transition: { duration: 0.14, ease: STUDIO_EASE },
    },
  };
}

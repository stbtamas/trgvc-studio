export interface BackgroundExportKeepaliveState {
  active: boolean;
  audioKeepaliveActive: boolean;
  webLockActive: boolean;
  wakeLockActive: boolean;
}

export interface BackgroundExportKeepaliveHandle {
  acquire: () => Promise<BackgroundExportKeepaliveState>;
  release: () => void;
  getState: () => BackgroundExportKeepaliveState;
}

interface MinimalWakeLockSentinel {
  release: () => Promise<void>;
}

interface MinimalAudioContext {
  state?: string;
  destination: unknown;
  createGain: () => {
    gain: { value: number };
    connect: (dest: unknown) => void;
    disconnect?: () => void;
  };
  createConstantSource?: () => {
    offset: { value: number };
    connect: (dest: unknown) => void;
    start: () => void;
    stop: () => void;
    disconnect?: () => void;
  };
  createOscillator?: () => {
    frequency: { value: number };
    connect: (dest: unknown) => void;
    start: () => void;
    stop: () => void;
    disconnect?: () => void;
  };
  resume?: () => Promise<void>;
  close?: () => Promise<void>;
}

export interface BackgroundKeepaliveEnvironment {
  createAudioContext?: () => MinimalAudioContext | null;
  requestWebLock?: (
    name: string,
    callback: () => Promise<void>
  ) => Promise<void> | undefined;
  requestWakeLock?: () => Promise<MinimalWakeLockSentinel | null>;
  addVisibilityListener?: (cb: () => void) => () => void;
}

function getDefaultEnvironment(): BackgroundKeepaliveEnvironment {
  return {
    createAudioContext: () => {
      if (typeof window === 'undefined') return null;
      const w = window as unknown as {
        AudioContext?: new () => MinimalAudioContext;
        webkitAudioContext?: new () => MinimalAudioContext;
      };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return null;
      try {
        return new Ctor();
      } catch {
        return null;
      }
    },
    requestWebLock: (name, callback) => {
      if (typeof navigator === 'undefined') return undefined;
      const locks = (
        navigator as unknown as {
          locks?: {
            request?: (
              lockName: string,
              options: { mode: 'exclusive' },
              cb: () => Promise<void>
            ) => Promise<void>;
          };
        }
      ).locks;
      if (!locks || typeof locks.request !== 'function') return undefined;
      return locks.request(name, { mode: 'exclusive' }, callback);
    },
    requestWakeLock: async () => {
      if (typeof navigator === 'undefined') return null;
      const wakeLock = (
        navigator as unknown as {
          wakeLock?: {
            request?: (type: 'screen') => Promise<MinimalWakeLockSentinel>;
          };
        }
      ).wakeLock;
      if (!wakeLock || typeof wakeLock.request !== 'function') return null;
      try {
        return await wakeLock.request('screen');
      } catch {
        return null;
      }
    },
    addVisibilityListener: (cb) => {
      if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
        return () => undefined;
      }
      const handler = () => {
        if (document.visibilityState === 'visible') {
          cb();
        }
      };
      document.addEventListener('visibilitychange', handler);
      return () => document.removeEventListener('visibilitychange', handler);
    },
  };
}

/**
 * Formats a concise browser tab title while an export runs in the background so users
 * can monitor render/encode progress from the taskbar or another tab.
 */
export function formatBackgroundExportTitle(options: {
  baseTitle: string;
  isBusy: boolean;
  progressPct: number;
  resolutionLabel: string;
  isAudioOnly: boolean;
}): string {
  const cleanBase = (options.baseTitle || 'VEXORA Studio').trim();
  if (!options.isBusy) {
    return cleanBase;
  }
  const pct = Math.max(0, Math.min(100, Math.round(options.progressPct)));
  if (options.isAudioOnly) {
    return `[${pct}%] Mastering Audio · ${cleanBase}`;
  }
  return `[${pct}%] Exporting ${options.resolutionLabel} · ${cleanBase}`;
}

/**
 * Keeps browser GPU workers, WebCodecs pipelines, and server uploads running at full speed
 * even when the app tab is in the background or the browser window is minimized:
 *  1. Silent (-100 dBFS) Web Audio keepalive exempts the tab from Chromium background throttling.
 *  2. Exclusive Web Lock prevents Chromium Page Lifecycle from freezing or discarding the tab.
 *  3. Screen Wake Lock prevents OS sleep during long 2K/4K renders (re-acquired on visibility).
 */
export function createBackgroundExportKeepalive(
  customEnv?: BackgroundKeepaliveEnvironment
): BackgroundExportKeepaliveHandle {
  const env = customEnv ?? getDefaultEnvironment();

  let state: BackgroundExportKeepaliveState = {
    active: false,
    audioKeepaliveActive: false,
    webLockActive: false,
    wakeLockActive: false,
  };

  let audioCtx: MinimalAudioContext | null = null;
  let audioSourceStop: (() => void) | null = null;
  let releaseWebLock: (() => void) | null = null;
  let wakeLockSentinel: MinimalWakeLockSentinel | null = null;
  let removeVisibilityListener: (() => void) | null = null;
  let acquireEpoch = 0;

  const acquireWakeLock = async (epoch: number) => {
    if (!env.requestWakeLock || !state.active || epoch !== acquireEpoch) return;
    try {
      const sentinel = await env.requestWakeLock();
      if (!state.active || epoch !== acquireEpoch) {
        if (sentinel) void sentinel.release().catch(() => undefined);
        return;
      }
      if (sentinel) {
        wakeLockSentinel = sentinel;
        state = { ...state, wakeLockActive: true };
      }
    } catch {
      // Wake lock can fail in headless/hidden environments; safe to continue
    }
  };

  const release = () => {
    acquireEpoch += 1;
    state = {
      active: false,
      audioKeepaliveActive: false,
      webLockActive: false,
      wakeLockActive: false,
    };

    if (removeVisibilityListener) {
      try {
        removeVisibilityListener();
      } catch {
        // Ignore listener removal errors
      }
      removeVisibilityListener = null;
    }

    if (audioSourceStop) {
      try {
        audioSourceStop();
      } catch {
        // Ignore stop errors
      }
      audioSourceStop = null;
    }

    if (audioCtx) {
      try {
        void audioCtx.close?.().catch(() => undefined);
      } catch {
        // Ignore close errors
      }
      audioCtx = null;
    }

    if (releaseWebLock) {
      const fn = releaseWebLock;
      releaseWebLock = null;
      fn();
    }

    if (wakeLockSentinel) {
      const sentinel = wakeLockSentinel;
      wakeLockSentinel = null;
      try {
        void sentinel.release().catch(() => undefined);
      } catch {
        // Ignore wake lock release errors
      }
    }
  };

  const acquire = async (): Promise<BackgroundExportKeepaliveState> => {
    if (state.active) {
      return { ...state };
    }

    const epoch = ++acquireEpoch;
    state = {
      active: true,
      audioKeepaliveActive: false,
      webLockActive: false,
      wakeLockActive: false,
    };

    // 1. Silent (-100 dBFS) Web Audio keepalive to prevent Chromium background tab timer throttling
    try {
      const ctx = env.createAudioContext?.() ?? null;
      if (ctx) {
        const gain = ctx.createGain();
        // Tiny non-zero amplitude (-100 dBFS, inaudible) ensures Chromium's audio monitor
        // recognizes active playback and keeps background GPU/worker priority high.
        gain.gain.value = 0.00001;
        gain.connect(ctx.destination);

        if (typeof ctx.createConstantSource === 'function') {
          const src = ctx.createConstantSource();
          src.offset.value = 1;
          src.connect(gain);
          src.start();
          audioSourceStop = () => {
            try {
              src.stop();
              src.disconnect?.();
              gain.disconnect?.();
            } catch {
              // Ignore teardown error
            }
          };
        } else if (typeof ctx.createOscillator === 'function') {
          const osc = ctx.createOscillator();
          osc.frequency.value = 20;
          osc.connect(gain);
          osc.start();
          audioSourceStop = () => {
            try {
              osc.stop();
              osc.disconnect?.();
              gain.disconnect?.();
            } catch {
              // Ignore teardown error
            }
          };
        }

        if (audioSourceStop) {
          audioCtx = ctx;
          if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            await ctx.resume().catch(() => undefined);
          }
          if (state.active && epoch === acquireEpoch) {
            state = { ...state, audioKeepaliveActive: true };
          }
        }
      }
    } catch {
      // Safe fallback if browser blocks AudioContext
    }

    // 2. Exclusive Web Lock prevents browser tab freezing / discarding while hidden or minimized
    try {
      if (env.requestWebLock && state.active && epoch === acquireEpoch) {
        let lockAcquiredResolve: (() => void) | null = null;
        const lockAcquiredPromise = new Promise<void>((resolve) => {
          lockAcquiredResolve = resolve;
        });

        const lockReq = env.requestWebLock('vexora-background-export', () => {
          return new Promise<void>((resolveRelease) => {
            if (!state.active || epoch !== acquireEpoch) {
              resolveRelease();
              lockAcquiredResolve?.();
              return;
            }
            releaseWebLock = resolveRelease;
            state = { ...state, webLockActive: true };
            lockAcquiredResolve?.();
          });
        });

        if (lockReq) {
          void lockReq.catch(() => undefined);
          // Briefly yield so immediate Web Lock grants register in state without blocking export start
          await Promise.race([
            lockAcquiredPromise,
            new Promise<void>((resolve) => setTimeout(resolve, 25)),
          ]);
        }
      }
    } catch {
      // Safe fallback if Web Locks API is unavailable
    }

    // 3. Screen Wake Lock (best-effort) + visibility re-acquisition
    if (state.active && epoch === acquireEpoch) {
      await acquireWakeLock(epoch);
      if (env.addVisibilityListener && state.active && epoch === acquireEpoch) {
        removeVisibilityListener = env.addVisibilityListener(() => {
          if (!wakeLockSentinel && state.active && epoch === acquireEpoch) {
            void acquireWakeLock(epoch);
          }
        });
      }
    }

    return { ...state };
  };

  return {
    acquire,
    release,
    getState: () => ({ ...state }),
  };
}

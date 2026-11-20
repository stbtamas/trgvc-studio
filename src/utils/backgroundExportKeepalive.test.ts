import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBackgroundExportKeepalive,
  formatBackgroundExportTitle,
} from './backgroundExportKeepalive';

test('formatBackgroundExportTitle renders live progress title while exporting and restores base title when idle', () => {
  assert.equal(
    formatBackgroundExportTitle({
      baseTitle: 'VEXORA Studio',
      isBusy: false,
      progressPct: 45,
      resolutionLabel: '4K',
      isAudioOnly: false,
    }),
    'VEXORA Studio'
  );

  assert.equal(
    formatBackgroundExportTitle({
      baseTitle: 'VEXORA Studio',
      isBusy: true,
      progressPct: 64.4,
      resolutionLabel: '4K',
      isAudioOnly: false,
    }),
    '[64%] Exporting 4K · VEXORA Studio'
  );

  assert.equal(
    formatBackgroundExportTitle({
      baseTitle: 'VEXORA Studio',
      isBusy: true,
      progressPct: 88,
      resolutionLabel: 'Full HD',
      isAudioOnly: true,
    }),
    '[88%] Mastering Audio · VEXORA Studio'
  );
});

test('createBackgroundExportKeepalive acquires silent Web Audio, Web Lock, and Wake Lock and releases cleanly', async () => {
  let audioStarted = false;
  let audioStopped = false;
  let audioClosed = false;
  let audioGain = -1;
  let webLockName = '';
  let webLockReleased = false;
  let wakeLockRequests = 0;
  let wakeLockReleases = 0;
  let visibilityCb: (() => void) | null = null;
  let visibilityListenerRemoved = false;

  const keepalive = createBackgroundExportKeepalive({
    createAudioContext: () => ({
      state: 'suspended',
      destination: {},
      createGain: () => ({
        gain: {
          get value() {
            return audioGain;
          },
          set value(v: number) {
            audioGain = v;
          },
        },
        connect() {},
        disconnect() {},
      }),
      createConstantSource: () => ({
        offset: { value: 0 },
        connect() {},
        start() {
          audioStarted = true;
        },
        stop() {
          audioStopped = true;
        },
        disconnect() {},
      }),
      resume: async () => {},
      close: async () => {
        audioClosed = true;
      },
    }),
    requestWebLock: (name, cb) => {
      webLockName = name;
      return cb().then(() => {
        webLockReleased = true;
      });
    },
    requestWakeLock: async () => {
      wakeLockRequests += 1;
      return {
        release: async () => {
          wakeLockReleases += 1;
        },
      };
    },
    addVisibilityListener: (cb) => {
      visibilityCb = cb;
      return () => {
        visibilityListenerRemoved = true;
      };
    },
  });

  const acquired = await keepalive.acquire();
  assert.equal(acquired.active, true);
  assert.equal(acquired.audioKeepaliveActive, true);
  assert.equal(acquired.webLockActive, true);
  assert.equal(acquired.wakeLockActive, true);
  assert.equal(audioStarted, true);
  assert.ok(audioGain > 0 && audioGain < 0.0001);
  assert.equal(webLockName, 'vexora-background-export');
  assert.equal(wakeLockRequests, 1);
  assert.ok(visibilityCb !== null);

  keepalive.release();
  await new Promise((r) => setTimeout(r, 10));

  const after = keepalive.getState();
  assert.equal(after.active, false);
  assert.equal(after.audioKeepaliveActive, false);
  assert.equal(after.webLockActive, false);
  assert.equal(after.wakeLockActive, false);
  assert.equal(audioStopped, true);
  assert.equal(audioClosed, true);
  assert.equal(webLockReleased, true);
  assert.equal(wakeLockReleases, 1);
  assert.equal(visibilityListenerRemoved, true);

  // Calling release twice is safely idempotent
  keepalive.release();
  assert.equal(keepalive.getState().active, false);
});

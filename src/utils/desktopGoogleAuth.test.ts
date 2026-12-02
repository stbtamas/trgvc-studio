import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDesktopGoogleAuthUrl,
  createDesktopGoogleAuthStore,
  isAllowedDesktopGoogleAuthUrl,
  isValidDesktopAuthState,
} from './desktopGoogleAuth';

const VALID_STATE = '0123456789abcdef0123456789abcdef0123456789abcdef';

describe('desktopGoogleAuth helpers', () => {
  it('validates cryptographic hex state tokens strictly', () => {
    assert.equal(isValidDesktopAuthState(VALID_STATE), true);
    assert.equal(isValidDesktopAuthState('short'), false);
    assert.equal(isValidDesktopAuthState('zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'), false);
    assert.equal(isValidDesktopAuthState(''), false);
    assert.equal(isValidDesktopAuthState(null), false);
  });

  it('builds and verifies loopback-only handoff URLs', () => {
    const url = buildDesktopGoogleAuthUrl(3000, VALID_STATE);
    assert.equal(
      url,
      `http://localhost:3000/?desktopGoogleAuth=1&state=${VALID_STATE}`
    );
    assert.equal(isAllowedDesktopGoogleAuthUrl(url, 3000), true);
    assert.equal(isAllowedDesktopGoogleAuthUrl(url, 3001), false);
    assert.equal(
      isAllowedDesktopGoogleAuthUrl(`http://evil.example/?desktopGoogleAuth=1&state=${VALID_STATE}`, 3000),
      false
    );
    assert.equal(
      isAllowedDesktopGoogleAuthUrl(`http://localhost:3000/other?desktopGoogleAuth=1&state=${VALID_STATE}`, 3000),
      false
    );
    assert.equal(
      isAllowedDesktopGoogleAuthUrl(`http://localhost:3000/?desktopGoogleAuth=1&state=bad`, 3000),
      false
    );
  });

  it('consumes OAuth tokens exactly once on poll and expires stale sessions', () => {
    const store = createDesktopGoogleAuthStore(10_000, 3);
    store.createSession(VALID_STATE, 1_000);
    assert.deepEqual(store.pollSession(VALID_STATE, 2_000), { status: 'pending' });

    const done = store.completeSession(
      VALID_STATE,
      { idToken: 'id_tok_abc', accessToken: 'acc_tok_xyz' },
      3_000
    );
    assert.equal(done.ok, true);

    const firstPoll = store.pollSession(VALID_STATE, 4_000);
    assert.deepEqual(firstPoll, {
      status: 'completed',
      idToken: 'id_tok_abc',
      accessToken: 'acc_tok_xyz',
    });

    // Second poll must not replay tokens
    assert.deepEqual(store.pollSession(VALID_STATE, 4_500), { status: 'expired' });
    assert.equal(store.size(), 0);
  });

  it('rejects expired or missing sessions and supports explicit cancellation', () => {
    const store = createDesktopGoogleAuthStore(5_000, 3);
    store.createSession(VALID_STATE, 1_000);
    assert.equal(
      store.completeSession(VALID_STATE, { idToken: 'late' }, 7_000).ok,
      false
    );
    assert.deepEqual(store.pollSession(VALID_STATE, 7_000), { status: 'expired' });

    store.createSession(VALID_STATE, 10_000);
    store.cancelSession(VALID_STATE);
    assert.deepEqual(store.pollSession(VALID_STATE, 10_100), { status: 'expired' });
  });

  it('stores and consumes error handoffs safely', () => {
    const store = createDesktopGoogleAuthStore(10_000, 3);
    store.createSession(VALID_STATE, 1_000);
    const res = store.completeSession(VALID_STATE, { error: 'User closed Google window' }, 2_000);
    assert.equal(res.ok, true);
    assert.deepEqual(store.pollSession(VALID_STATE, 2_500), {
      status: 'error',
      error: 'User closed Google window',
    });
    assert.deepEqual(store.pollSession(VALID_STATE, 2_600), { status: 'expired' });
  });
});

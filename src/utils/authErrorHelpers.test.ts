import test from 'node:test';
import assert from 'node:assert/strict';
import { extractFirebaseAuthCode, formatFirebaseAuthError } from './authErrorHelpers';

test('extractFirebaseAuthCode reads code property or parses Firebase message string', () => {
  assert.equal(extractFirebaseAuthCode({ code: 'auth/popup-blocked' }), 'auth/popup-blocked');
  assert.equal(
    extractFirebaseAuthCode(new Error('Firebase: Error (auth/unauthorized-domain).')),
    'auth/unauthorized-domain'
  );
  assert.equal(extractFirebaseAuthCode(new Error('Unknown error')), 'auth/unknown');
});

test('formatFirebaseAuthError produces clear messages and offers redirect fallback when appropriate', () => {
  const blocked = formatFirebaseAuthError({ code: 'auth/popup-blocked' });
  assert.equal(blocked.canOfferRedirectFallback, true);
  assert.equal(blocked.isBenignCancel, false);
  assert.match(blocked.message, /blocked/i);

  const domain = formatFirebaseAuthError(
    { code: 'auth/unauthorized-domain' },
    'example.run.app',
    'trgvc-website-514821'
  );
  assert.equal(domain.canOfferRedirectFallback, false);
  assert.match(domain.message, /example\.run\.app/);
  assert.match(domain.message, /Authorized Domains/i);
  assert.equal(
    domain.consoleSettingsUrl,
    'https://console.firebase.google.com/project/trgvc-website-514821/authentication/settings'
  );

  const closed = formatFirebaseAuthError({ code: 'auth/popup-closed-by-user' });
  assert.equal(closed.isBenignCancel, true);
  assert.equal(closed.canOfferRedirectFallback, true);
});

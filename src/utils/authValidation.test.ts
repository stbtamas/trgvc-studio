import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  isValidEmailAddress,
  normalizeDisplayNameInput,
  normalizeEmailInput,
  validateEmailRegistrationForm,
  validateEmailSignInForm,
} from './authValidation';

test('normalizeEmailInput and isValidEmailAddress accept any valid email provider and reject malformed emails', () => {
  assert.equal(normalizeEmailInput('  Creator@Proton.ME '), 'creator@proton.me');
  assert.equal(isValidEmailAddress('creator@proton.me'), true);
  assert.equal(isValidEmailAddress('artist+release@custom-label.co.uk'), true);
  assert.equal(isValidEmailAddress('studio@icloud.com'), true);
  assert.equal(isValidEmailAddress('missing-domain@'), false);
  assert.equal(isValidEmailAddress('has space@example.com'), false);
  assert.equal(isValidEmailAddress('plain-text'), false);
  assert.equal(normalizeDisplayNameInput('  Alex Vance  '), 'Alex Vance');
  assert.equal(normalizeDisplayNameInput('', 'tamas@custom-domain.hu'), 'tamas');
});

test('evaluatePasswordStrength scores weak, fair, strong, and very strong passwords accurately', () => {
  const weak = evaluatePasswordStrength('abc');
  assert.equal(weak.score, 0);
  assert.equal(weak.checks.minLength, false);
  assert.equal(weak.isAcceptable, false);

  const fair = evaluatePasswordStrength('Studio2026');
  assert.equal(fair.checks.minLength, true);
  assert.equal(fair.checks.hasMixedCase, true);
  assert.equal(fair.checks.hasNumber, true);
  assert.equal(fair.isAcceptable, true);

  const strong = evaluatePasswordStrength('Trgvc#2026!Studio');
  assert.equal(strong.score, 4);
  assert.equal(strong.label, 'Very strong');
  assert.equal(strong.checks.hasSymbol, true);
  assert.equal(strong.isAcceptable, true);
});

test('validateEmailSignInForm and validateEmailRegistrationForm enforce required checks cleanly', () => {
  const badEmail = validateEmailSignInForm({ email: 'bad-email', password: 'secret123' });
  assert.equal(badEmail.ok, false);
  assert.match(badEmail.error ?? '', /valid email/i);

  const shortPass = validateEmailSignInForm({ email: 'user@outlook.com', password: '123' });
  assert.equal(shortPass.ok, false);
  assert.match(shortPass.error ?? '', /password/i);

  const goodLogin = validateEmailSignInForm({ email: 'user@outlook.com', password: 'myPass123' });
  assert.equal(goodLogin.ok, true);

  const shortRegPass = validateEmailRegistrationForm({
    displayName: 'Tamas',
    email: 'user@yahoo.com',
    password: 'short1',
    confirmPassword: 'short1',
  });
  assert.equal(shortRegPass.ok, false);
  assert.match(shortRegPass.error ?? '', /at least 8 characters/i);

  const weakRegPass = validateEmailRegistrationForm({
    displayName: 'Tamas',
    email: 'user@yahoo.com',
    password: 'onlylowercase',
    confirmPassword: 'onlylowercase',
  });
  // 13 chars qualifies as passphrase-length (score 2 -> acceptable), whereas 8 lowercase chars is weak
  assert.equal(weakRegPass.ok, true);

  const tooSimpleReg = validateEmailRegistrationForm({
    displayName: 'Tamas',
    email: 'user@yahoo.com',
    password: 'abcdefgh',
    confirmPassword: 'abcdefgh',
  });
  assert.equal(tooSimpleReg.ok, false);
  assert.match(tooSimpleReg.error ?? '', /stronger password/i);

  const mismatchReg = validateEmailRegistrationForm({
    displayName: 'Tamas',
    email: 'user@yahoo.com',
    password: 'Studio2026!',
    confirmPassword: 'Mismatch2026!',
  });
  assert.equal(mismatchReg.ok, false);
  assert.match(mismatchReg.error ?? '', /do not match/i);

  const validReg = validateEmailRegistrationForm({
    displayName: 'Tamas',
    email: 'tamas@custom-domain.hu',
    password: 'Studio2026!',
    confirmPassword: 'Studio2026!',
  });
  assert.equal(validReg.ok, true);
  assert.equal(validReg.normalizedEmail, 'tamas@custom-domain.hu');
});

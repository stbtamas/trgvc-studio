export interface FormattedAuthError {
  code: string;
  message: string;
  canOfferRedirectFallback: boolean;
  isBenignCancel: boolean;
  consoleSettingsUrl?: string;
}

/**
 * Extracts Firebase Auth error code from an unknown error object.
 */
export function extractFirebaseAuthCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  const msg = error instanceof Error ? error.message : String(error ?? '');
  const match = /\((auth\/[a-z0-9-]+)\)/i.exec(msg);
  if (match) return match[1].toLowerCase();
  return 'auth/unknown';
}

/**
 * Converts raw Firebase Auth errors into clear, actionable studio messages
 * covering both Google Sign-In and Email/Password registration & login.
 */
export function formatFirebaseAuthError(
  error: unknown,
  currentHostname = '',
  projectId = ''
): FormattedAuthError {
  const code = extractFirebaseAuthCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const safeProjectId = projectId.trim().replace(/[^a-zA-Z0-9_-]/g, '');

  switch (code) {
    case 'auth/popup-closed-by-user':
      return {
        code,
        message:
          'Google Sign-In popup was closed before finishing. Click Try Again, use Redirect Sign-In, or sign in with your email and password.',
        canOfferRedirectFallback: true,
        isBenignCancel: true,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Another sign-in window was already open. Complete sign-in there or click Try Again.',
        canOfferRedirectFallback: false,
        isBenignCancel: true,
      };
    case 'auth/popup-blocked':
      return {
        code,
        message: 'Your browser blocked the Google Sign-In popup. Allow popups, use Redirect Sign-In, or sign in with email & password.',
        canOfferRedirectFallback: true,
        isBenignCancel: false,
      };
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        message: 'Popup sign-in is restricted in this environment. Use Email & Password or Redirect Sign-In below.',
        canOfferRedirectFallback: true,
        isBenignCancel: false,
      };
    case 'auth/unauthorized-domain': {
      const cleanHost = currentHostname.trim();
      return {
        code,
        message: `Add "${cleanHost || 'localhost'}" under Firebase Authentication → Settings → Authorized Domains, then try again.`,
        canOfferRedirectFallback: false,
        isBenignCancel: false,
        consoleSettingsUrl: safeProjectId
          ? `https://console.firebase.google.com/project/${safeProjectId}/authentication/settings`
          : undefined,
      };
    }
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Email/Password sign-in is not yet enabled in your Firebase project. Enable "Email/Password" under Firebase Authentication → Sign-in method, then try again.',
        canOfferRedirectFallback: false,
        isBenignCancel: false,
        consoleSettingsUrl: safeProjectId
          ? `https://console.firebase.google.com/project/${safeProjectId}/authentication/providers`
          : undefined,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message: 'Invalid email or password. Check your credentials or use "Forgot password?" to reset.',
        canOfferRedirectFallback: false,
        isBenignCancel: false,
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message: 'An account with this email already exists. Switch to Sign In or reset your password.',
        canOfferRedirectFallback: false,
        isBenignCancel: false,
      };
    case 'auth/weak-password':
      return {
        code,
        message: 'Password is too weak. Use at least 8 characters with letters, numbers, or symbols.',
        canOfferRedirectFallback: false,
        isBenignCancel: false,
      };
    case 'auth/invalid-email':
      return {
        code,
        message: 'Please enter a valid email address.',
        canOfferRedirectFallback: false,
        isBenignCancel: false,
      };
    case 'auth/too-many-requests':
      return {
        code,
        message: 'Too many sign-in attempts. Wait a minute before trying again, or reset your password.',
        canOfferRedirectFallback: false,
        isBenignCancel: false,
      };
    case 'auth/user-disabled':
      return {
        code,
        message: 'This account has been disabled. Contact your administrator for help.',
        canOfferRedirectFallback: false,
        isBenignCancel: false,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error while contacting authentication service. Check your connection and try again.',
        canOfferRedirectFallback: false,
        isBenignCancel: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message: 'Sign-In encountered a browser or cookie restriction. Try Email & Password or Redirect Sign-In.',
        canOfferRedirectFallback: true,
        isBenignCancel: false,
      };
    default:
      return {
        code,
        message: rawMessage || 'Sign-In failed. Please try again.',
        canOfferRedirectFallback:
          rawMessage.toLowerCase().includes('popup') ||
          rawMessage.toLowerCase().includes('blocked'),
        isBenignCancel: false,
      };
  }
}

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
 * and indicates whether a redirect sign-in fallback should be offered.
 */
export function formatFirebaseAuthError(
  error: unknown,
  currentHostname = '',
  projectId = ''
): FormattedAuthError {
  const code = extractFirebaseAuthCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');

  switch (code) {
    case 'auth/popup-closed-by-user':
      return {
        code,
        message: 'Google Sign-In popup was closed before finishing. Click Try Again or use Redirect Sign-In.',
        canOfferRedirectFallback: true,
        isBenignCancel: true,
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        message: 'Another sign-in window was already open. Please complete sign-in in the active popup or click Try Again.',
        canOfferRedirectFallback: false,
        isBenignCancel: true,
      };
    case 'auth/popup-blocked':
      return {
        code,
        message: 'Your browser blocked the Google Sign-In popup. Allow popups for this site or use Redirect Sign-In below.',
        canOfferRedirectFallback: true,
        isBenignCancel: false,
      };
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        message: 'Popup sign-in is restricted in this embedded view. Try Redirect Sign-In or open the app in a new tab.',
        canOfferRedirectFallback: true,
        isBenignCancel: false,
      };
    case 'auth/unauthorized-domain': {
      const cleanHost = currentHostname.trim();
      const hostHint = cleanHost ? ` (${cleanHost})` : '';
      const safeProjectId = projectId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
      return {
        code,
        message: `Add "${cleanHost || 'localhost'}" under Firebase Authentication → Settings → Authorized Domains${hostHint ? '' : ''}, then click Try Again.`,
        canOfferRedirectFallback: false,
        isBenignCancel: false,
        consoleSettingsUrl: safeProjectId
          ? `https://console.firebase.google.com/project/${safeProjectId}/authentication/settings`
          : undefined,
      };
    }
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Network error while contacting Google Sign-In. Check your internet connection or firewall and try again.',
        canOfferRedirectFallback: false,
        isBenignCancel: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message: 'Google Sign-In encountered a browser or cookie restriction. Try allowing third-party cookies or use Redirect Sign-In.',
        canOfferRedirectFallback: true,
        isBenignCancel: false,
      };
    default:
      return {
        code,
        message: rawMessage || 'Google Sign-In failed. Please try again.',
        canOfferRedirectFallback:
          rawMessage.toLowerCase().includes('popup') ||
          rawMessage.toLowerCase().includes('blocked'),
        isBenignCancel: false,
      };
  }
}

import { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { AlertCircle, CheckCircle2, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { formatFirebaseAuthError } from '../utils/authErrorHelpers';
import { isValidDesktopAuthState } from '../utils/desktopGoogleAuth';

export interface DesktopGoogleAuthBridgeProps {
  stateToken: string;
}

/**
 * Lightweight full-screen sign-in handoff page opened inside the user's real
 * system browser (Chrome / Edge / Firefox) when they click "Continue with Google"
 * inside the TRGVC Studio Windows desktop app.
 */
export function DesktopGoogleAuthBridge({ stateToken }: DesktopGoogleAuthBridgeProps) {
  const validState = isValidDesktopAuthState(stateToken);
  const [status, setStatus] = useState<'ready' | 'working' | 'done' | 'error'>(
    validState ? 'ready' : 'error'
  );
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    validState
      ? null
      : 'This desktop sign-in link is invalid or incomplete. Please click "Continue with Google" again in TRGVC Studio.'
  );

  const handleStartGoogleSignIn = async () => {
    if (!validState || status === 'working') return;
    setStatus('working');
    setErrorMessage(null);

    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const idToken = credential?.idToken ?? null;
      const accessToken = credential?.accessToken ?? null;

      if (!idToken && !accessToken) {
        throw new Error(
          'Google completed sign-in but did not return an OAuth credential. Please try again.'
        );
      }

      const response = await fetch('/api/auth/desktop-google/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: stateToken.trim(),
          idToken,
          accessToken,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(
          payload.error || 'Could not return sign-in confirmation to TRGVC Studio desktop app.'
        );
      }

      setAccountEmail(result.user.email || result.user.displayName || 'Google Account');
      // Sign out the temporary browser handoff session cleanly so credentials live only in the desktop app
      void signOut(auth).catch(() => {});
      setStatus('done');
    } catch (err) {
      const formatted = formatFirebaseAuthError(
        err,
        typeof window !== 'undefined' ? window.location.hostname : '',
        auth.app.options.projectId || ''
      );
      setErrorMessage(formatted.message);
      setStatus('error');
    }
  };

  return (
    <main
      data-testid="desktop-google-auth-bridge"
      className="min-h-screen w-full bg-[#0b0e14] text-[#eef2f8] flex items-center justify-center p-6"
    >
      <div className="w-full max-w-md rounded-xl border border-white/12 bg-[#141822] shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-white/10 bg-[#181d29] flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#2d8ceb]/15 border border-[#2d8ceb]/35 flex items-center justify-center text-[#5cb0ff] shrink-0">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-white">TRGVC Studio Desktop Sign-In</h1>
            <p className="text-xs text-[#9aa4b8] mt-0.5">
              Secure Google authentication via your system browser
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {status === 'done' ? (
            <div
              data-testid="desktop-google-auth-success"
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2.5 text-center"
            >
              <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-emerald-200">
                Signed in to TRGVC Studio
              </h2>
              <p className="text-xs text-emerald-100/80 leading-relaxed">
                {accountEmail ? `Authenticated as ${accountEmail}. ` : ''}
                Your TRGVC Studio desktop app has received your sign-in. You can safely close this browser tab now.
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs text-[#b8c1d4] leading-relaxed">
                Google requires signing in through a trusted web browser rather than an embedded desktop window. Click below to sign in with Google, and your account will automatically connect to TRGVC Studio.
              </p>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 flex items-start gap-2.5 text-xs text-red-200"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-relaxed">{errorMessage}</span>
                </div>
              )}

              <button
                type="button"
                data-testid="desktop-bridge-google-btn"
                disabled={!validState || status === 'working'}
                onClick={() => void handleStartGoogleSignIn()}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg bg-[#2d8ceb] hover:bg-[#3c97f2] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {status === 'working' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Waiting for Google Sign-In…</span>
                  </>
                ) : (
                  <>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    <span>Continue with Google</span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-[#7f8aa1] text-center">
                One-time local handoff · expires automatically after 5 minutes
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

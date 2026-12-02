import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  evaluatePasswordStrength,
  isValidEmailAddress,
  validateEmailRegistrationForm,
  validateEmailSignInForm,
} from '../utils/authValidation';
import { getTrgvcDesktopBridge } from '../utils/desktopBridge';

export type AuthModalMode = 'signin' | 'register' | 'reset';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: AuthModalMode;
  onClose: () => void;
}

export function AuthModal({ isOpen, initialMode = 'signin', onClose }: AuthModalProps) {
  const {
    user,
    authBusy,
    authError,
    authErrorDetails,
    cloudProjects,
    desktopGoogleAuthPending,
    signInWithGoogle,
    cancelDesktopGoogleSignIn,
    reopenDesktopGoogleBrowser,
    signInWithGoogleRedirect,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshCurrentUser,
    signOutUser,
    clearAuthError,
  } = useFirebase();
  const isNativeDesktop = Boolean(getTrgvcDesktopBridge()?.isNativeDesktop);

  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setLocalError(null);
    setSuccessNotice(null);
    clearAuthError();
  }, [isOpen, initialMode, clearAuthError]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen && desktopGoogleAuthPending) {
      cancelDesktopGoogleSignIn();
    }
  }, [isOpen, desktopGoogleAuthPending, cancelDesktopGoogleSignIn]);

  if (!isOpen) return null;

  const strength = evaluatePasswordStrength(password);
  const activeError = localError || authError;

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setLocalError(null);
    setSuccessNotice(null);
    clearAuthError();
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessNotice(null);
    const check = validateEmailSignInForm({ email, password });
    if (!check.ok) {
      setLocalError(check.error || 'Check your email and password.');
      return;
    }
    const ok = await signInWithEmail({
      email: check.normalizedEmail,
      password,
    });
    if (ok) {
      setPassword('');
      onClose();
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessNotice(null);
    const check = validateEmailRegistrationForm({
      displayName,
      email,
      password,
      confirmPassword,
    });
    if (!check.ok) {
      setLocalError(check.error || 'Please check your registration details.');
      return;
    }
    const result = await registerWithEmail({
      displayName: check.normalizedDisplayName,
      email: check.normalizedEmail,
      password,
    });
    if (result.ok) {
      setPassword('');
      setConfirmPassword('');
      setSuccessNotice(
        result.verificationSent
          ? `Account created! We sent a verification link to ${check.normalizedEmail}. Cloud sync is ready now.`
          : 'Account created and signed in! Cloud sync is ready.'
      );
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessNotice(null);
    if (!isValidEmailAddress(email)) {
      setLocalError('Enter the email address associated with your account.');
      return;
    }
    const ok = await sendPasswordReset(email);
    if (ok) {
      setSuccessNotice(
        `If an account exists for ${email.trim().toLowerCase()}, a password reset link has been sent to your inbox.`
      );
    }
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    setSuccessNotice(null);
    const ok = await signInWithGoogle();
    if (ok) {
      onClose();
    }
  };

  const strengthBarColors = [
    'bg-white/10',
    'bg-red-500',
    'bg-amber-400',
    'bg-sky-400',
    'bg-emerald-400',
  ];
  const strengthTextColors = [
    'text-[var(--studio-ink-muted)]',
    'text-red-400',
    'text-amber-300',
    'text-sky-300',
    'text-emerald-400',
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      data-testid="auth-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden text-[var(--studio-ink)]">
        {/* Header */}
        <div className="px-5 py-4 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--studio-accent)]/15 border border-[var(--studio-accent)]/35 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="auth-modal-title" className="text-sm font-semibold truncate">
                {user
                  ? 'Studio Account & Cloud Sync'
                  : mode === 'register'
                    ? 'Create TRGVC Studio Account'
                    : mode === 'reset'
                      ? 'Reset Account Password'
                      : 'Sign In to TRGVC Studio'}
              </h2>
              <p className="text-[11px] text-[var(--studio-ink-muted)] truncate">
                {user
                  ? 'Connected across sessions with encrypted cloud backup'
                  : 'Use any email address & password, or continue with Google'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="auth-modal-close-btn"
            onClick={onClose}
            aria-label="Close account modal"
            className="p-1.5 rounded-md text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto studio-scroll">
          {user ? (
            /* Signed-In Account Summary */
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)] flex items-center gap-3.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account avatar'}
                    className="w-11 h-11 rounded-full object-cover border border-[var(--studio-border-strong)] shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-[var(--studio-elevated)] border border-[var(--studio-border-strong)] flex items-center justify-center shrink-0">
                    <UserIcon className="w-5 h-5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold truncate">
                    {user.displayName || 'Studio Creator'}
                  </div>
                  <div className="text-xs text-[var(--studio-ink-muted)] truncate">{user.email}</div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-[var(--studio-ink-secondary)]">
                    <span>{cloudProjects.length} cloud projects</span>
                    <span aria-hidden="true">·</span>
                    <span className={user.emailVerified ? 'text-emerald-400' : 'text-amber-300'}>
                      {user.emailVerified ? 'Verified email' : 'Email verification pending'}
                    </span>
                  </div>
                </div>
              </div>

              {!user.emailVerified && (
                <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-400/35 space-y-2.5 text-xs">
                  <p className="text-[var(--studio-ink)] leading-relaxed">
                    Check your inbox for a verification link to confirm your email address.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={async () => {
                        const sent = await resendVerificationEmail();
                        if (sent) {
                          setSuccessNotice(`Verification email sent to ${user.email}.`);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-xs font-medium transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                      <span>Resend Link</span>
                    </button>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={async () => {
                        const verified = await refreshCurrentUser();
                        if (verified) {
                          setSuccessNotice('Email verified successfully!');
                        } else {
                          setLocalError('Not verified yet — click the link in your inbox, then refresh.');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-xs font-semibold transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>I&apos;ve Verified</span>
                    </button>
                  </div>
                </div>
              )}

              {successNotice && (
                <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{successNotice}</span>
                </p>
              )}

              {activeError && (
                <p className="text-xs text-red-400 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{activeError}</span>
                </p>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[var(--studio-border)]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-xs font-medium transition-colors"
                >
                  Continue to Studio
                </button>
                <button
                  type="button"
                  data-testid="auth-modal-signout-btn"
                  disabled={authBusy}
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium text-red-300 hover:bg-red-500/10 border border-red-400/25 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            /* Signed-Out Flows: Sign In / Create Account / Reset Password */
            <>
              {/* Mode Switcher */}
              {mode !== 'reset' && (
                <div
                  role="tablist"
                  aria-label="Account authentication mode"
                  className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-border)]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'signin'}
                    data-testid="auth-tab-signin"
                    onClick={() => switchMode('signin')}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      mode === 'signin'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] shadow-sm'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'register'}
                    data-testid="auth-tab-register"
                    onClick={() => switchMode('register')}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      mode === 'register'
                        ? 'bg-[var(--studio-elevated)] text-[var(--studio-ink)] shadow-sm'
                        : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {/* Email & Password Form */}
              {mode === 'signin' && (
                <form onSubmit={handleSignInSubmit} className="space-y-3" noValidate>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-signin-email" className="block text-xs font-medium text-[var(--studio-ink-secondary)]">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        id="auth-signin-email"
                        data-testid="auth-email-input"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full pl-9 pr-3 py-2 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="auth-signin-password" className="block text-xs font-medium text-[var(--studio-ink-secondary)]">
                        Password
                      </label>
                      <button
                        type="button"
                        data-testid="auth-forgot-password-btn"
                        onClick={() => switchMode('reset')}
                        className="text-[11px] text-[var(--studio-accent-strong)] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        id="auth-signin-password"
                        data-testid="auth-password-input"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full pl-9 pr-9 py-2 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    data-testid="auth-submit-signin-btn"
                    disabled={authBusy}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-55 text-xs font-semibold text-white transition-colors"
                  >
                    {authBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                    <span>{authBusy ? 'Signing in...' : 'Sign In with Email'}</span>
                  </button>
                </form>
              )}

              {mode === 'register' && (
                <form onSubmit={handleRegisterSubmit} className="space-y-3" noValidate>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-register-name" className="block text-xs font-medium text-[var(--studio-ink-secondary)]">
                      Creator / Artist Name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        id="auth-register-name"
                        data-testid="auth-name-input"
                        type="text"
                        autoComplete="name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name or studio handle"
                        className="w-full pl-9 pr-3 py-2 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-register-email" className="block text-xs font-medium text-[var(--studio-ink-secondary)]">
                      Email Address (Any Provider)
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        id="auth-register-email"
                        data-testid="auth-email-input"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@outlook.com, @icloud.com, @gmail.com..."
                        className="w-full pl-9 pr-3 py-2 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-register-password" className="block text-xs font-medium text-[var(--studio-ink-secondary)]">
                      Create Strong Password
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        id="auth-register-password"
                        data-testid="auth-password-input"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className="w-full pl-9 pr-9 py-2 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {/* Live Password Strength Meter */}
                    <div data-testid="auth-password-strength" className="space-y-1.5 pt-0.5">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((bar) => (
                          <div
                            key={bar}
                            className={`h-1.5 rounded-full transition-colors ${
                              strength.score >= bar ? strengthBarColors[strength.score] : 'bg-white/10'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-[10.5px] text-[var(--studio-ink-muted)]">
                        <span>
                          Strength:{' '}
                          <strong className={strengthTextColors[strength.score]}>
                            {strength.label}
                          </strong>
                        </span>
                        <span className="font-mono">
                          {strength.checks.minLength ? '✓' : '·'} 8+ chars · {strength.checks.hasNumber ? '✓' : '·'} number · {strength.checks.hasMixedCase ? '✓' : '·'} Aa
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-register-confirm" className="block text-xs font-medium text-[var(--studio-ink-secondary)]">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-[var(--studio-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        id="auth-register-confirm"
                        data-testid="auth-confirm-password-input"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="w-full pl-9 pr-9 py-2 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                      >
                        {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    data-testid="auth-submit-register-btn"
                    disabled={authBusy}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-55 text-xs font-semibold text-white transition-colors"
                  >
                    {authBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{authBusy ? 'Creating account...' : 'Create Free Studio Account'}</span>
                  </button>
                </form>
              )}

              {mode === 'reset' && (
                <form onSubmit={handleResetSubmit} className="space-y-3" noValidate>
                  <p className="text-xs text-[var(--studio-ink-secondary)] leading-relaxed">
                    Enter your email address and we&apos;ll send a secure password reset link.
                  </p>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-reset-email" className="block text-xs font-medium text-[var(--studio-ink-secondary)]">
                      Account Email Address
                    </label>
                    <input
                      id="auth-reset-email"
                      data-testid="auth-reset-email-input"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 rounded-md bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] text-xs text-[var(--studio-ink)] placeholder-[var(--studio-ink-muted)] focus:outline-none focus:border-[var(--studio-accent)]"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="px-3.5 py-2 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-xs font-medium transition-colors"
                    >
                      Back to Sign In
                    </button>
                    <button
                      type="submit"
                      data-testid="auth-submit-reset-btn"
                      disabled={authBusy}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-md bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] disabled:opacity-55 text-xs font-semibold text-white transition-colors"
                    >
                      {authBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                      <span>Send Reset Link</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Errors & Notices */}
              {activeError && (
                <div
                  data-testid="auth-modal-error"
                  className="p-3 rounded-md bg-red-500/10 border border-red-400/35 text-xs text-red-200 space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-relaxed">{activeError}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    {authErrorDetails?.consoleSettingsUrl && (
                      <a
                        href={authErrorDetails.consoleSettingsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          const bridge = getTrgvcDesktopBridge();
                          if (bridge && authErrorDetails.consoleSettingsUrl) {
                            e.preventDefault();
                            void bridge.openExternal(authErrorDetails.consoleSettingsUrl);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--studio-accent-strong)] hover:underline"
                      >
                        <span>Open Firebase Console</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                    {authErrorDetails?.canOfferRedirectFallback && (
                      <button
                        type="button"
                        onClick={() => void signInWithGoogleRedirect()}
                        className="text-[11px] font-medium text-amber-200 hover:underline"
                      >
                        Try Redirect Sign-In
                      </button>
                    )}
                  </div>
                </div>
              )}

              {successNotice && (
                <div
                  data-testid="auth-modal-success"
                  className="p-3 rounded-md bg-emerald-500/10 border border-emerald-400/35 text-xs text-emerald-200 flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-relaxed">{successNotice}</span>
                </div>
              )}

              {/* Desktop System-Browser Google Auth Waiting Banner */}
              {desktopGoogleAuthPending && (
                <div
                  data-testid="auth-desktop-browser-banner"
                  className="p-3.5 rounded-md bg-[var(--studio-accent)]/12 border border-[var(--studio-accent)]/40 text-xs space-y-2.5"
                >
                  <div className="flex items-start gap-2 text-[var(--studio-ink)]">
                    <Loader2 className="w-4 h-4 text-[var(--studio-accent-strong)] animate-spin shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-relaxed">
                      Finish signing in with Google in your default web browser. TRGVC Studio will connect automatically as soon as you complete sign-in.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={() => void reopenDesktopGoogleBrowser()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[11px] font-medium text-[var(--studio-ink)] transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      <span>Re-open Browser</span>
                    </button>
                    <button
                      type="button"
                      onClick={cancelDesktopGoogleSignIn}
                      className="px-2.5 py-1 rounded text-[11px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Divider + Google Sign-In Option */}
              {mode !== 'reset' && (
                <>
                  <div className="relative flex items-center py-1">
                    <div className="flex-1 border-t border-[var(--studio-border)]" />
                    <span className="px-3 text-[11px] text-[var(--studio-ink-muted)]">or</span>
                    <div className="flex-1 border-t border-[var(--studio-border)]" />
                  </div>

                  <button
                    type="button"
                    data-testid="auth-google-btn"
                    disabled={authBusy}
                    onClick={() => void handleGoogleClick()}
                    className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-md bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-xs font-semibold text-[var(--studio-ink)] disabled:opacity-55 transition-colors"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.09A12 12 0 0 0 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.63H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.37l4-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.63l4 3.09c.95-2.85 3.6-4.96 6.72-4.96z"
                      />
                    </svg>
                    <span>
                      {isNativeDesktop
                        ? 'Continue with Google (Opens Browser)'
                        : 'Continue with Google'}
                    </span>
                  </button>
                </>
              )}

              <p className="text-[10.5px] text-[var(--studio-ink-muted)] leading-relaxed text-center pt-1">
                Secured by Firebase Authentication. Passwords are never stored in plain text and your projects remain private to your account.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

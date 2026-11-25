import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { getVexoraDesktopBridge } from '../utils/desktopBridge';

interface GeminiKeyStatusResponse {
  configured: boolean;
  maskedKey: string | null;
  keyLength: number;
  source: string;
  sourceLabel: string;
  formatHint: string | null;
  canEdit: boolean;
  storagePathDisplay: string;
}

interface ApiKeySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify?: (kind: 'ok' | 'error', message: string) => void;
}

const API_KEY_HELP_URL = 'https://aistudio.google.com/apikey';

export function ApiKeySettingsModal({
  isOpen,
  onClose,
  onNotify,
}: ApiKeySettingsModalProps) {
  const [status, setStatus] = useState<GeminiKeyStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [busyAction, setBusyAction] = useState<'test' | 'save' | 'remove' | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: 'ok' | 'warn' | 'error' | 'info';
    text: string;
  } | null>(null);

  const desktopBridge = getVexoraDesktopBridge();

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/settings/gemini-key', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`Status check failed (${res.status}).`);
      }
      const data = (await res.json()) as GeminiKeyStatusResponse;
      setStatus(data);
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to check Gemini API key status.',
      });
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setApiKeyInput('');
      setShowKey(false);
      setFeedback(null);
      setBusyAction(null);
      return;
    }
    void fetchStatus();
  }, [isOpen, fetchStatus]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const canEdit = status?.canEdit ?? false;

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setApiKeyInput(text.trim());
        setFeedback({ kind: 'info', text: 'Pasted key from clipboard. Click Save & Apply or Test Key.' });
      } else {
        setFeedback({ kind: 'warn', text: 'Clipboard is empty.' });
      }
    } catch {
      setFeedback({
        kind: 'warn',
        text: 'Clipboard access blocked by browser. Paste directly with Ctrl+V into the input box.',
      });
    }
  };

  const handleTestKey = async () => {
    const candidate = apiKeyInput.trim();
    if (!candidate && !status?.configured) {
      setFeedback({ kind: 'warn', text: 'Paste a Gemini API key above (or save one first) to test it.' });
      return;
    }
    setBusyAction('test');
    setFeedback({ kind: 'info', text: 'Testing key with Google Gemini API...' });
    try {
      const res = await fetch('/api/settings/gemini-key/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: candidate || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: 'valid' | 'invalid' | 'offline' | 'unknown';
        message?: string;
        error?: string;
      };
      const msg = data.message || data.error || 'Key verification finished.';
      if (data.status === 'valid') {
        setFeedback({ kind: 'ok', text: msg });
      } else if (data.status === 'invalid' || !res.ok) {
        setFeedback({ kind: 'error', text: msg });
      } else {
        setFeedback({ kind: 'warn', text: msg });
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to reach studio server to test key.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveKey = async (skipVerify = false) => {
    const candidate = apiKeyInput.trim();
    if (!candidate) {
      setFeedback({ kind: 'warn', text: 'Paste your Gemini API key above before saving.' });
      return;
    }
    setBusyAction('save');
    setFeedback({
      kind: 'info',
      text: skipVerify ? 'Saving key to user config...' : 'Verifying and saving key...',
    });
    try {
      const res = await fetch('/api/settings/gemini-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: candidate, verify: !skipVerify }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        status?: GeminiKeyStatusResponse;
      };
      if (!res.ok || !data.ok) {
        setFeedback({
          kind: 'error',
          text: data.error || data.message || `Failed to save API key (${res.status}).`,
        });
        return;
      }
      if (data.status) {
        setStatus(data.status);
      } else {
        await fetchStatus();
      }
      setApiKeyInput('');
      setShowKey(false);
      const okMsg = data.message || 'Gemini API key saved and active immediately (no restart needed).';
      setFeedback({ kind: 'ok', text: okMsg });
      onNotify?.('ok', 'Gemini API key saved and active immediately');
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to save Gemini API key.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveKey = async () => {
    setBusyAction('remove');
    setFeedback({ kind: 'info', text: 'Clearing saved Gemini API key...' });
    try {
      const res = await fetch('/api/settings/gemini-key', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        status?: GeminiKeyStatusResponse;
      };
      if (!res.ok || !data.ok) {
        setFeedback({
          kind: 'error',
          text: data.error || `Failed to remove API key (${res.status}).`,
        });
        return;
      }
      if (data.status) {
        setStatus(data.status);
      } else {
        await fetchStatus();
      }
      setApiKeyInput('');
      setFeedback({
        kind: 'warn',
        text: data.message || 'Saved Gemini API key removed.',
      });
      onNotify?.('ok', 'Removed saved Gemini API key');
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove Gemini API key.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenHelpUrl = () => {
    if (desktopBridge) {
      void desktopBridge.openExternal(API_KEY_HELP_URL);
    }
  };

  const feedbackColorClass =
    feedback?.kind === 'ok'
      ? 'text-[var(--studio-ok)] bg-emerald-500/10 border-emerald-500/35'
      : feedback?.kind === 'error'
        ? 'text-[var(--studio-danger)] bg-red-500/10 border-red-500/35'
        : feedback?.kind === 'warn'
          ? 'text-[var(--studio-warn)] bg-amber-500/10 border-amber-500/35'
          : 'text-[var(--studio-ink-secondary)] bg-[var(--studio-elevated)] border-[var(--studio-border)]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-settings-title"
      data-testid="api-key-settings-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg flex flex-col rounded-[6px] bg-[var(--studio-panel)] border border-[var(--studio-border-strong)] shadow-2xl overflow-hidden text-[var(--studio-ink)]">
        {/* Title bar */}
        <div className="px-4 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
            <h2 id="api-key-settings-title" className="text-[13px] font-semibold truncate">
              Gemini API Key Setup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Gemini API Key Setup"
            data-testid="api-key-modal-close-btn"
            className="p-1 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] rounded-[4px] hover:bg-[var(--studio-hover)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 text-xs">
          <p className="text-[var(--studio-ink-secondary)] leading-relaxed">
            Enables AI Auto-Generate Lyrics, Lyria Music, Live Voice, Video &amp; Image Lab inside
            VEXORA Studio. Saved privately in your user profile folder — never shared and applied{' '}
            <strong className="text-[var(--studio-ink)]">immediately without restarting</strong>.
          </p>

          {/* Active status banner */}
          <div
            data-testid="api-key-status-banner"
            className="rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] px-3 py-2.5 space-y-1"
          >
            {loadingStatus ? (
              <div className="flex items-center gap-2 text-[var(--studio-ink-muted)] font-mono text-[11px]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Checking current key status...</span>
              </div>
            ) : status?.configured ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[var(--studio-ok)]">
                    <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Active ({status.maskedKey})</span>
                  </span>
                  <span className="font-mono text-[10px] text-[var(--studio-ink-muted)]">
                    {status.keyLength} chars · {status.sourceLabel}
                  </span>
                </div>
                {status.formatHint && (
                  <p className="text-[11px] text-[var(--studio-warn)] leading-snug">{status.formatHint}</p>
                )}
              </>
            ) : (
              <div className="font-mono text-[11px] text-[var(--studio-warn)] leading-snug">
                Status: Not configured (optional — all visualizers, mastering &amp; exports work offline)
              </div>
            )}
            {status?.storagePathDisplay && (
              <div className="font-mono text-[10px] text-[var(--studio-ink-muted)] truncate">
                Config file: {status.storagePathDisplay}
              </div>
            )}
          </div>

          {canEdit ? (
            <>
              {/* Key input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="vexora-gemini-key-input"
                    className="text-[11.5px] font-semibold text-[var(--studio-ink)]"
                  >
                    Paste your Gemini API Key
                  </label>
                  {desktopBridge ? (
                    <button
                      type="button"
                      onClick={handleOpenHelpUrl}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--studio-accent-strong)] hover:underline"
                    >
                      <span>Get a free key at Google AI Studio</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </button>
                  ) : (
                    <a
                      href={API_KEY_HELP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--studio-accent-strong)] hover:underline"
                    >
                      <span>Get a free key at Google AI Studio</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <input
                      id="vexora-gemini-key-input"
                      data-testid="api-key-input"
                      type={showKey ? 'text' : 'password'}
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && apiKeyInput.trim() && !busyAction) {
                          e.preventDefault();
                          void handleSaveKey(false);
                        }
                      }}
                      placeholder="AIza..."
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full pl-2.5 pr-8 py-2 rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border-strong)] focus:border-[var(--studio-accent)] focus:outline-none font-mono text-[12px] text-[var(--studio-ink)] placeholder:text-[var(--studio-ink-muted)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? 'Hide API key characters' : 'Show API key characters'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]"
                    >
                      {showKey ? (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handlePaste()}
                    disabled={busyAction !== null}
                    data-testid="api-key-paste-btn"
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[11.5px] font-medium text-[var(--studio-ink)] transition-colors shrink-0 disabled:opacity-50"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Paste</span>
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-[var(--studio-ink-muted)]">
                <ShieldCheck className="w-3.5 h-3.5 mt-0.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                <span>
                  Stored only in your private local user folder (never in Program Files and never
                  sent to any third party).
                </span>
              </div>
            </>
          ) : (
            <div className="rounded-[4px] bg-[var(--studio-bg)] border border-[var(--studio-border)] p-3 text-[11.5px] text-[var(--studio-ink-secondary)] leading-relaxed">
              In-app key editing is enabled when running the installed native Windows desktop app
              (or local localhost studio). On hosted web previews, configure{' '}
              <code className="font-mono text-[var(--studio-ink)]">GEMINI_API_KEY</code> in your
              deployment environment secrets.
            </div>
          )}

          {feedback && (
            <div
              data-testid="api-key-feedback"
              className={`rounded-[4px] border px-3 py-2 text-[11.5px] leading-snug ${feedbackColorClass}`}
            >
              {feedback.text}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-panel-header)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => void handleRemoveKey()}
                  disabled={busyAction !== null || !status?.configured}
                  data-testid="api-key-remove-btn"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-red-500/15 border border-[var(--studio-border)] text-[11.5px] font-medium text-[var(--studio-danger)] disabled:opacity-40 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestKey()}
                  disabled={busyAction !== null}
                  data-testid="api-key-test-btn"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] bg-[var(--studio-elevated)] hover:bg-[var(--studio-hover)] border border-[var(--studio-border-strong)] text-[11.5px] font-medium text-[var(--studio-accent-strong)] disabled:opacity-50 transition-colors"
                >
                  {busyAction === 'test' && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>Test Key</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-[4px] text-[11.5px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
            >
              Close
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => void handleSaveKey(false)}
                disabled={busyAction !== null || !apiKeyInput.trim()}
                data-testid="api-key-save-btn"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-white text-[11.5px] font-semibold disabled:opacity-45 transition-colors"
              >
                {busyAction === 'save' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>Save &amp; Apply</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

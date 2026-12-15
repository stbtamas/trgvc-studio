import { useState } from 'react';
import { Download } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../utils/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        data-testid="pwa-install-btn"
        title="Install TRGVC Studio as a standalone desktop or mobile app with auto-updates"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#f5f5f8] bg-[#10131b] hover:bg-[#181e2c] border border-[var(--studio-accent)]/40 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--studio-accent)]"
      >
        <Download className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
        <span className="hidden xl:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          data-testid="pwa-install-ios-btn"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#f5f5f8] bg-[#10131b] hover:bg-[#181e2c] border border-[rgba(234,241,255,0.16)] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          >
            <div className="w-full max-w-sm rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] p-5 shadow-2xl space-y-3">
              <h3 className="text-sm font-semibold text-[#f5f5f8]">Install on iPhone / iPad</h3>
              <p className="text-xs text-[#a0a5b4] leading-relaxed">
                1. Tap the <strong className="text-[#f5f5f8]">Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong className="text-[#f5f5f8]">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 text-xs font-medium rounded-md bg-[#181e2c] hover:bg-[#20283a] text-[#f5f5f8] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      data-testid="offline-indicator"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-500/95 px-3 py-1.5 text-xs font-medium text-[#07090e] shadow-lg"
    >
      <span className="h-2 w-2 rounded-full bg-[var(--studio-bg)] animate-pulse" aria-hidden="true" />
      <span>Offline Mode — Cached studio &amp; local rendering active.</span>
    </div>
  );
}

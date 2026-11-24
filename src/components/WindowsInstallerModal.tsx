import { useEffect, useState } from 'react';
import { Check, Download, KeyRound, Monitor, RefreshCw, ShieldCheck, X, Zap } from 'lucide-react';
import type { ServerUpdateStatus } from '../utils/usePWAInstall';
import {
  WINDOWS_INSTALLER_DOWNLOAD_PATH,
  WINDOWS_INSTALLER_EXE_NAME,
} from '../utils/windowsInstallerKit';

interface InstallerPackageInfo {
  filename: string;
  downloadPath: string;
  version: string;
  architecture: string;
  prebuiltBundleReady: boolean;
  fileCount: number;
  estimatedBytes: number;
}

interface WindowsInstallerModalProps {
  isOpen: boolean;
  onClose: () => void;
  appVersion: string;
  swUpdateReady: boolean;
  isCheckingUpdate: boolean;
  serverUpdate: ServerUpdateStatus;
  onCheckForUpdates: () => void;
  onApplySwUpdate: () => void;
}

function formatPackageSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Single file';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function WindowsInstallerModal({
  isOpen,
  onClose,
  appVersion,
  swUpdateReady,
  isCheckingUpdate,
  serverUpdate,
  onCheckForUpdates,
  onApplySwUpdate,
}: WindowsInstallerModalProps) {
  const [pkgInfo, setPkgInfo] = useState<InstallerPackageInfo | null>(null);
  const [downloadStarted, setDownloadStarted] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setDownloadStarted(false);
      return;
    }
    let cancelled = false;
    fetch('/api/installer/info')
      .then((res) => (res.ok ? (res.json() as Promise<InstallerPackageInfo>) : null))
      .then((data) => {
        if (!cancelled && data) setPkgInfo(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const activeFilename = pkgInfo?.filename || WINDOWS_INSTALLER_EXE_NAME;
  const activeDownloadPath = pkgInfo?.downloadPath || WINDOWS_INSTALLER_DOWNLOAD_PATH;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="windows-installer-title"
      data-testid="windows-installer-modal"
      className="fixed inset-0 z-50 bg-[#020408]/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Monitor className="w-4 h-4 text-[#00d8ff]" aria-hidden="true" />
            <h2 id="windows-installer-title" className="text-sm font-semibold text-[#f5f5f8]">
              Windows 1-File Installer ({activeFilename})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Windows installer dialog"
            className="p-1 text-[#a0a5b4] hover:text-[#f5f5f8] rounded-md hover:bg-white/8 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 overflow-y-auto studio-scroll text-xs text-[#a0a5b4]">
          <p className="leading-relaxed text-[#f5f5f8]/90">
            Download a single standalone{' '}
            <code className="font-mono text-[#00d8ff]">{activeFilename}</code> for Windows 10/11
            (64-bit). Just double-click it — no zip extraction, no manual Node.js or FFmpeg setup,
            and no terminal commands needed.
          </p>

          <div
            data-testid="windows-installer-steps-card"
            className="rounded-lg bg-[#07090e] border border-[#00d8ff]/25 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                <Zap className="w-3.5 h-3.5 text-[#00d8ff] shrink-0" aria-hidden="true" />
                <span>2-Step Zero-Effort Setup</span>
              </div>
              <span
                data-testid="installer-pkg-meta"
                className="font-mono text-[10px] uppercase tracking-wider text-[#00d8ff]/90"
              >
                1 File · x64{pkgInfo ? ` · ${formatPackageSize(pkgInfo.estimatedBytes)}` : ''}
              </span>
            </div>
            <ol className="space-y-1.5 pl-4 list-decimal text-[11px] leading-relaxed">
              <li>
                Click <strong className="text-[#f5f5f8]">Download {activeFilename}</strong> below.
              </li>
              <li>
                Double-click{' '}
                <code className="font-mono text-[#00d8ff]">{activeFilename}</code> (if Windows
                SmartScreen prompts, click <em>More info &rarr; Run anyway</em>). Optionally paste
                your Gemini API key in the setup window (or leave blank to skip), then click{' '}
                <strong className="text-[#f5f5f8]">Install VEXORA Studio by TRGVC</strong>.
              </li>
            </ol>
          </div>

          <div
            data-testid="windows-api-key-guide-card"
            className="rounded-lg bg-[#07090e] border border-emerald-400/25 p-3.5 space-y-2"
          >
            <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Gemini API Key Menu (Optional AI Auto-Lyrics)</span>
            </div>
            <ul className="space-y-1.5 text-[11px] leading-relaxed">
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-[#f5f5f8]">During install:</strong> Paste your key
                  directly into the <code className="font-mono text-[#d0d6e4]">{activeFilename}</code>{' '}
                  setup prompt (with one-click Paste &amp; Get a free key link) — or skip for 100%
                  offline studio use.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-[#f5f5f8]">After install:</strong> Open{' '}
                  <code className="font-mono text-[#00d8ff]">
                    Start Menu &rarr; VEXORA Studio by TRGVC &rarr; Configure Gemini API Key
                  </code>{' '}
                  anytime to add, update, or remove your key in your local{' '}
                  <code className="font-mono text-[#d0d6e4]">.env</code> and restart automatically.
                </span>
              </li>
            </ul>
          </div>

          <ul className="space-y-1.5 text-[11px]">
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                100% self-bootstrapping — automatically bundles portable Node.js LTS &amp; FFmpeg
                even on a fresh Windows PC without <code className="font-mono text-[#d0d6e4]">winget</code>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Native Windows Setup Wizard lets you pick a custom install folder (defaults to{' '}
                <code className="font-mono text-[#d0d6e4]">%LOCALAPPDATA%\Programs\VEXORA Studio by TRGVC</code>
                ), toggle Desktop shortcut, and auto-launch — zero Administrator UAC prompts and
                clean 1-click uninstall via Windows Installed Apps.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-3.5 h-3.5 mt-0.5 text-[#00d8ff] shrink-0" aria-hidden="true" />
              <span>
                Re-running <code className="font-mono text-[#d0d6e4]">{activeFilename}</code>{' '}
                upgrades smoothly while preserving your saved settings and{' '}
                <code className="font-mono text-[#d0d6e4]">.env</code>.
              </span>
            </li>
          </ul>

          <div
            data-testid="windows-auto-update-card"
            className="rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.12)] p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#00d8ff] shrink-0 ${
                    isCheckingUpdate ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>Studio Version · v{appVersion}</span>
              </div>
              <button
                type="button"
                onClick={onCheckForUpdates}
                disabled={isCheckingUpdate}
                data-testid="check-updates-btn"
                className="px-2.5 py-1 rounded bg-[#141821] hover:bg-[#1c2230] border border-[rgba(234,241,255,0.14)] text-[11px] font-medium text-[#f5f5f8] transition-colors disabled:opacity-50"
              >
                {isCheckingUpdate ? 'Checking...' : 'Check for Updates'}
              </button>
            </div>
            <p data-testid="auto-update-status-text" className="text-[11px] leading-relaxed">
              {swUpdateReady
                ? 'A newer studio bundle has been downloaded and is ready to activate.'
                : serverUpdate.updateAvailable
                  ? `Update v${serverUpdate.latestVersion} is ready to install.`
                  : serverUpdate.message ||
                    'Auto-updates active: desktop installs check automatically on launch.'}
            </p>
            {(swUpdateReady || (serverUpdate.updateAvailable && serverUpdate.downloadUrl)) && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {swUpdateReady && (
                  <button
                    type="button"
                    onClick={onApplySwUpdate}
                    data-testid="apply-sw-update-btn"
                    className="px-3 py-1.5 rounded bg-[#00d8ff] hover:bg-[#82e5ff] text-[11px] font-bold text-[#07141d] transition-colors"
                  >
                    Reload to Apply Update
                  </button>
                )}
                {serverUpdate.updateAvailable && serverUpdate.downloadUrl && (
                  <a
                    href={activeDownloadPath}
                    download={activeFilename}
                    className="px-3 py-1.5 rounded bg-[#181e2c] hover:bg-[#222a3d] border border-[#00d8ff]/40 text-[11px] font-medium text-[#00d8ff] transition-colors"
                  >
                    Download v{serverUpdate.latestVersion} {activeFilename}
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-between gap-2 shrink-0">
          <span
            data-testid="installer-download-hint"
            className="text-[11px] text-[#8d96aa] whitespace-nowrap"
          >
            {downloadStarted
              ? `Downloading ${activeFilename}…`
              : 'Windows 10 / 11 (x64) · 1-file setup'}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
            >
              Close
            </button>
            <a
              href={activeDownloadPath}
              download={activeFilename}
              data-testid="download-windows-exe-link"
              onClick={() => setDownloadStarted(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download {activeFilename}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

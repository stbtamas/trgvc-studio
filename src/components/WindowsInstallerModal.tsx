import { useEffect, useState } from 'react';
import {
  Check,
  Download,
  FolderOpen,
  KeyRound,
  Monitor,
  RefreshCw,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import type { ServerUpdateStatus } from '../utils/usePWAInstall';
import {
  WINDOWS_INSTALLER_DOWNLOAD_PATH,
  WINDOWS_INSTALLER_EXE_NAME,
} from '../utils/windowsInstallerKit';
import { getTrgvcDesktopBridge, type TrgvcDesktopInfo } from '../utils/desktopBridge';

interface InstallerPackageInfo {
  filename: string;
  downloadPath: string;
  version: string;
  architecture: string;
  desktopEngine?: string;
  prebuiltBundleReady: boolean;
  bundledDesktopServerReady?: boolean;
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
  onOpenApiKeySettings?: () => void;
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
  onOpenApiKeySettings,
}: WindowsInstallerModalProps) {
  const [pkgInfo, setPkgInfo] = useState<InstallerPackageInfo | null>(null);
  const [desktopInfo, setDesktopInfo] = useState<TrgvcDesktopInfo | null>(null);
  const [downloadStarted, setDownloadStarted] = useState(false);

  const desktopBridge = getTrgvcDesktopBridge();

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

    if (desktopBridge) {
      desktopBridge
        .getDesktopInfo()
        .then((info) => {
          if (!cancelled) setDesktopInfo(info);
        })
        .catch(() => undefined);
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, desktopBridge]);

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
            <Monitor className="w-4 h-4 text-[var(--studio-accent-strong)]" aria-hidden="true" />
            <h2 id="windows-installer-title" className="text-sm font-semibold text-[#f5f5f8]">
              Native Windows App Setup ({activeFilename})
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
          {desktopBridge && (
            <div
              data-testid="native-desktop-active-card"
              className="rounded-lg bg-emerald-500/10 border border-emerald-400/30 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-emerald-300 font-medium">
                <span>Running Installed Native Windows Desktop App</span>
                <span className="font-mono text-[10px]">
                  Electron {desktopInfo?.electronVersion || desktopBridge.electronVersion}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenApiKeySettings) {
                      onClose();
                      onOpenApiKeySettings();
                    } else {
                      void desktopBridge.openApiKeyManager();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0b0d13] hover:bg-[#141925] border border-white/12 text-[11px] text-[#f5f5f8] transition-colors"
                >
                  <KeyRound className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                  Configure Gemini API Key
                </button>
                <button
                  type="button"
                  onClick={() => void desktopBridge.openAppFolder('install')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0b0d13] hover:bg-[#141925] border border-white/12 text-[11px] text-[#f5f5f8] transition-colors"
                >
                  <FolderOpen className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
                  Open Install Folder
                </button>
              </div>
            </div>
          )}

          <p className="leading-relaxed text-[#f5f5f8]/90">
            Install <strong className="text-[#f5f5f8]">TRGVC Studio.exe</strong> as a
            standalone native Windows 10/11 (64-bit) desktop application —{' '}
            <strong className="text-[var(--studio-accent-strong)]">not a web browser app</strong>. Runs in its own
            dedicated native window with GPU acceleration, embedded studio backend, and zero Edge or
            Chrome dependency.
          </p>

          <div
            data-testid="windows-installer-steps-card"
            className="rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-accent)]/25 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                <Zap className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                <span>2-Step Native Windows Install</span>
              </div>
              <span
                data-testid="installer-pkg-meta"
                className="font-mono text-[10px] uppercase tracking-wider text-[var(--studio-accent-strong)]/90"
              >
                Native x64{pkgInfo ? ` · ${formatPackageSize(pkgInfo.estimatedBytes)}` : ''}
              </span>
            </div>
            <ol className="space-y-1.5 pl-4 list-decimal text-[11px] leading-relaxed">
              <li>
                Click <strong className="text-[#f5f5f8]">Download {activeFilename}</strong> below.
              </li>
              <li>
                Double-click{' '}
                <code className="font-mono text-[var(--studio-accent-strong)]">{activeFilename}</code> (if Windows
                SmartScreen prompts, click <em>More info &rarr; Run anyway</em>). Choose your
                install folder, optionally paste your Gemini API key, and click{' '}
                <strong className="text-[#f5f5f8]">Install TRGVC Studio</strong>.
              </li>
            </ol>
          </div>

          <div
            data-testid="windows-api-key-guide-card"
            className="rounded-lg bg-[var(--studio-bg)] border border-emerald-400/25 p-3.5 space-y-2"
          >
            <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Gemini API Key (AI Studio, Lyrics, Music, Voice &amp; Video)</span>
            </div>
            <ul className="space-y-1.5 text-[11px] leading-relaxed">
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-[#f5f5f8]">During install:</strong> Paste your key
                  directly into the <code className="font-mono text-[#d0d6e4]">{activeFilename}</code>{' '}
                  wizard (with one-click Test Key &amp; Paste) — or skip for 100% offline studio
                  use.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-[#f5f5f8]">After install:</strong> Click{' '}
                  <strong className="text-[#f5f5f8]">API Key</strong> in the native window title bar
                  or open{' '}
                  <code className="font-mono text-[var(--studio-accent-strong)]">
                    Start Menu &rarr; TRGVC Studio &rarr; Configure Gemini API Key
                  </code>{' '}
                  anytime.
                </span>
              </li>
            </ul>
          </div>

          <ul className="space-y-1.5 text-[11px]">
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Installs genuine standalone{' '}
                <code className="font-mono text-[#d0d6e4]">TRGVC Studio.exe</code>{' '}
                (SHA-256 verified Electron x64 engine) — zero Edge/Chrome windows, zero manual
                Node.js or <code className="font-mono text-[#d0d6e4]">npm install</code>, and
                automatic portable FFmpeg for GPU 4K/HEVC export.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Native Windows 11/10 dark title bar with Snap Layouts, native Save File dialogs,
                embedded loopback backend that shuts down automatically when you close the app, and
                clean uninstall via Windows Installed Apps.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-3.5 h-3.5 mt-0.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[#f5f5f8]">Seamless In-Place Updates:</strong> Future
                updates install silently with one click (<em>Update &amp; Restart</em>) — no
                reinstall wizard, keeping your signed-in profile, saved{' '}
                <code className="font-mono text-[#d0d6e4]">.env</code>, settings, and Desktop or
                Taskbar icon right where you placed them.
              </span>
            </li>
          </ul>

          <div
            data-testid="windows-auto-update-card"
            className="rounded-lg bg-[var(--studio-bg)] border border-[rgba(234,241,255,0.12)] p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0 ${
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
                  ? `Update v${serverUpdate.latestVersion} is ready — install silently in place from the Update Center without losing your profile or icon.`
                  : serverUpdate.message ||
                    'Seamless in-place updates active: native desktop installs check automatically on launch and update without reinstalling.'}
            </p>
            {(swUpdateReady || (serverUpdate.updateAvailable && serverUpdate.downloadUrl)) && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {swUpdateReady && (
                  <button
                    type="button"
                    onClick={onApplySwUpdate}
                    data-testid="apply-sw-update-btn"
                    className="px-3 py-1.5 rounded bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] text-[11px] font-bold text-white transition-colors"
                  >
                    Reload to Apply Update
                  </button>
                )}
                {serverUpdate.updateAvailable && serverUpdate.downloadUrl && (
                  <a
                    href={activeDownloadPath}
                    download={activeFilename}
                    className="px-3 py-1.5 rounded bg-[#181e2c] hover:bg-[#222a3d] border border-[var(--studio-accent)]/40 text-[11px] font-medium text-[var(--studio-accent-strong)] transition-colors"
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
              : 'Windows 10 / 11 (x64) · Native App Setup'}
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
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] rounded-lg transition-colors whitespace-nowrap"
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

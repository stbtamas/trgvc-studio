import { Check, Download, Monitor, Package, RefreshCw, ShieldCheck, X, Zap } from 'lucide-react';
import type { ServerUpdateStatus } from '../utils/usePWAInstall';
import {
  WINDOWS_INSTALLER_ARCHIVE_NAME,
  WINDOWS_INSTALLER_EXE_NAME,
} from '../utils/windowsInstallerKit';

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
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="windows-installer-title"
      className="fixed inset-0 z-50 bg-[#020408]/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Monitor className="w-4 h-4 text-[#00d8ff]" aria-hidden="true" />
            <h2 id="windows-installer-title" className="text-sm font-semibold text-[#f5f5f8]">
              Windows One-Click Installer (install.exe)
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

        <div className="p-5 space-y-4 overflow-y-auto studio-scroll text-xs text-[#a0a5b4]">
          <p className="leading-relaxed text-[#f5f5f8]/90">
            Install <strong className="text-[#f5f5f8]">VEXORA by TRGVC Studio</strong> on Windows
            10/11 (64-bit) with a single self-extracting{' '}
            <code className="font-mono text-[#00d8ff]">{WINDOWS_INSTALLER_EXE_NAME}</code> — no
            manual unzipping, wizard dialogs, or command line required.
          </p>

          <div className="rounded-lg bg-[#07090e] border border-[#00d8ff]/25 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                <Zap className="w-3.5 h-3.5 text-[#00d8ff] shrink-0" aria-hidden="true" />
                <span>One-Click Windows Setup</span>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#00d8ff]/90">
                PE32+ x64 · Self-Extracting
              </span>
            </div>
            <ol className="space-y-1.5 pl-4 list-decimal text-[11px] leading-relaxed">
              <li>
                Click <strong className="text-[#f5f5f8]">Download install.exe</strong> below to
                save the standalone installer.
              </li>
              <li>
                Double-click{' '}
                <code className="font-mono text-[#00d8ff]">{WINDOWS_INSTALLER_EXE_NAME}</code> (if
                Windows SmartScreen prompts, click <em>More info &rarr; Run anyway</em>).
              </li>
              <li>
                Setup automatically extracts VEXORA, installs Node.js &amp; FFmpeg (via{' '}
                <code className="font-mono">winget</code>) if needed, creates your{' '}
                <strong className="text-[#f5f5f8]">VEXORA — TRGVC Studio</strong> Desktop &amp;
                Start Menu icons, and launches the studio immediately.
              </li>
            </ol>
          </div>

          <div
            data-testid="windows-auto-update-card"
            className="rounded-lg bg-[#07090e] border border-[rgba(234,241,255,0.12)] p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#00d8ff] shrink-0 ${
                    isCheckingUpdate ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>Auto-Update Status · v{appVersion}</span>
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
                ? 'A newer web app bundle has been downloaded and is ready to activate.'
                : serverUpdate.updateAvailable
                  ? `Update v${serverUpdate.latestVersion} is ready to install.`
                  : serverUpdate.message ||
                    'Auto-updates enabled: installed web apps refresh automatically via Service Worker, and Windows desktop installs check on launch.'}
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
                    href="/api/installer/install.exe"
                    download={WINDOWS_INSTALLER_EXE_NAME}
                    className="px-3 py-1.5 rounded bg-[#181e2c] hover:bg-[#222a3d] border border-[#00d8ff]/40 text-[11px] font-medium text-[#00d8ff] transition-colors"
                  >
                    Download v{serverUpdate.latestVersion} install.exe
                  </a>
                )}
              </div>
            )}
          </div>

          <ul className="space-y-1.5 text-[11px]">
            <li className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Per-user install in{' '}
                <code className="font-mono text-[#d0d6e4]">%LOCALAPPDATA%\Programs\VEXORA-TRGVC</code>{' '}
                — no Administrator UAC prompt required.
              </span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Includes GPU-accelerated H.265 / NVENC export launcher, Start Menu auto-updater,
                and Windows Installed Apps 1-click uninstaller.
              </span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00d8ff] shrink-0" aria-hidden="true" />
              <span>
                Preserves your existing <code className="font-mono text-[#d0d6e4]">.env</code>{' '}
                configuration automatically when upgrading.
              </span>
            </li>
          </ul>
        </div>

        <div className="px-5 py-3.5 border-t border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <a
            href="/api/installer/windows-kit.zip"
            download={WINDOWS_INSTALLER_ARCHIVE_NAME}
            data-testid="download-windows-kit-link"
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#9aa4b8] hover:text-[#f5f5f8] transition-colors"
            title="Download manual ZIP archive if your network blocks .exe downloads"
          >
            <Package className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Manual .zip kit</span>
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
            >
              Close
            </button>
            <a
              href="/api/installer/install.exe"
              download={WINDOWS_INSTALLER_EXE_NAME}
              data-testid="download-windows-exe-link"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#07141d] bg-[#00d8ff] hover:bg-[#82e5ff] rounded-[5px] transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download install.exe</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}



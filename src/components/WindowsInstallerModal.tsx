import { useEffect, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  FolderOpen,
  KeyRound,
  Laptop,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import { DEFAULT_GITHUB_REPO } from '../utils/appVersion';
import type { ServerUpdateStatus } from '../utils/usePWAInstall';
import {
  WINDOWS_INSTALLER_DOWNLOAD_PATH,
  WINDOWS_INSTALLER_EXE_NAME,
} from '../utils/windowsInstallerKit';
import { getTrgvcDesktopBridge, type TrgvcDesktopInfo } from '../utils/desktopBridge';

type InstallerPlatformTab = 'windows' | 'macos' | 'linux';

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

function detectInitialPlatformTab(bridgePlatform?: string): InstallerPlatformTab {
  if (bridgePlatform === 'darwin') return 'macos';
  if (bridgePlatform === 'linux') return 'linux';
  if (bridgePlatform === 'win32') return 'windows';
  if (typeof navigator !== 'undefined' && /Macintosh|Mac OS X/i.test(navigator.userAgent)) {
    return 'macos';
  }
  return 'windows';
}

function getPlatformDisplayName(platform?: string): string {
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return 'Windows';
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
  const desktopBridge = getTrgvcDesktopBridge();
  const [selectedPlatform, setSelectedPlatform] = useState<InstallerPlatformTab>(() =>
    detectInitialPlatformTab(desktopBridge?.platform)
  );
  const [pkgInfo, setPkgInfo] = useState<InstallerPackageInfo | null>(null);
  const [desktopInfo, setDesktopInfo] = useState<TrgvcDesktopInfo | null>(null);
  const [downloadStarted, setDownloadStarted] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setDownloadStarted(false);
      return;
    }
    setSelectedPlatform(detectInitialPlatformTab(desktopBridge?.platform));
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
  const cleanVersion = (serverUpdate.latestVersion || appVersion || '2.4.1').replace(/^v/i, '');
  const githubRepo = serverUpdate.githubRepo || serverUpdate.builtInRepo || DEFAULT_GITHUB_REPO;
  const releasesLatestBase = `https://github.com/${githubRepo}/releases/latest/download`;
  const releasesPageUrl = `https://github.com/${githubRepo}/releases/latest`;

  const macArm64Filename = `TRGVC-Studio-${cleanVersion}-mac-arm64.dmg`;
  const macX64Filename = `TRGVC-Studio-${cleanVersion}-mac-x64.dmg`;
  const linuxAppImageFilename = `TRGVC-Studio-${cleanVersion}-linux-x64.AppImage`;
  const linuxDebFilename = `TRGVC-Studio-${cleanVersion}-linux-x64.deb`;

  const macArm64Url = `${releasesLatestBase}/${macArm64Filename}`;
  const macX64Url = `${releasesLatestBase}/${macX64Filename}`;
  const linuxAppImageUrl = `${releasesLatestBase}/${linuxAppImageFilename}`;
  const linuxDebUrl = `${releasesLatestBase}/${linuxDebFilename}`;

  const activePlatformLabel = getPlatformDisplayName(desktopInfo?.platform || desktopBridge?.platform);

  const platformTabs: Array<{
    id: InstallerPlatformTab;
    label: string;
    sublabel: string;
    icon: typeof Monitor;
  }> = [
    { id: 'windows', label: 'Windows', sublabel: '10/11 x64', icon: Monitor },
    { id: 'macos', label: 'macOS', sublabel: 'Apple Silicon & Intel', icon: Laptop },
    { id: 'linux', label: 'Linux', sublabel: 'AppImage & .deb', icon: Terminal },
  ];

  const primaryFooterAction =
    selectedPlatform === 'windows'
      ? {
          href: activeDownloadPath,
          download: activeFilename,
          label: `Download ${activeFilename}`,
          hint: downloadStarted
            ? `Downloading ${activeFilename}…`
            : 'Windows 10 / 11 (x64) · Native NSIS Setup',
          external: false,
        }
      : selectedPlatform === 'macos'
        ? {
            href: macArm64Url,
            download: macArm64Filename,
            label: 'Download macOS (Apple Silicon)',
            hint: downloadStarted
              ? `Opening ${macArm64Filename}…`
              : 'macOS 12+ · Apple Silicon & Intel DMG',
            external: true,
          }
        : {
            href: linuxAppImageUrl,
            download: linuxAppImageFilename,
            label: 'Download Linux AppImage',
            hint: downloadStarted
              ? `Opening ${linuxAppImageFilename}…`
              : 'Linux x64 · Universal AppImage & Debian .deb',
            external: true,
          };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="windows-installer-title"
      data-testid="windows-installer-modal"
      className="fixed inset-0 z-50 bg-[#020408]/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl bg-[#10131b] border border-[rgba(234,241,255,0.14)] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Monitor className="w-4 h-4 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
            <h2 id="windows-installer-title" className="text-sm font-semibold text-[#f5f5f8] truncate">
              Native Desktop App Setup · Windows, macOS &amp; Linux
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close desktop installer dialog"
            className="p-1 text-[#a0a5b4] hover:text-[#f5f5f8] rounded-md hover:bg-white/8 transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 pt-3.5 pb-2 border-b border-[rgba(234,241,255,0.08)] bg-[#0d1017] shrink-0">
          <div
            role="tablist"
            aria-label="Choose desktop operating system"
            className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#080a0f] border border-[rgba(234,241,255,0.1)]"
          >
            {platformTabs.map((tab) => {
              const Icon = tab.icon;
              const isSelected = selectedPlatform === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`installer-tab-${tab.id}`}
                  onClick={() => {
                    setSelectedPlatform(tab.id);
                    setDownloadStarted(false);
                  }}
                  className={`flex items-center justify-center gap-2 px-2.5 py-2 rounded-md text-left transition-colors ${
                    isSelected
                      ? 'bg-[var(--studio-accent)] text-white shadow-sm'
                      : 'text-[#a0a5b4] hover:text-[#f5f5f8] hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 leading-tight">
                    <span className="block text-[11.5px] font-semibold truncate">{tab.label}</span>
                    <span
                      className={`block text-[9.5px] truncate ${
                        isSelected ? 'text-white/80' : 'text-[#7e879c]'
                      }`}
                    >
                      {tab.sublabel}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-5 space-y-3.5 overflow-y-auto studio-scroll text-xs text-[#a0a5b4]">
          {desktopBridge && (
            <div
              data-testid="native-desktop-active-card"
              className="rounded-lg bg-emerald-500/10 border border-emerald-400/30 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-emerald-300 font-medium">
                <span>Running Installed Native {activePlatformLabel} Desktop App</span>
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

          {selectedPlatform === 'windows' && (
            <>
              <p className="leading-relaxed text-[#f5f5f8]/90">
                Install <strong className="text-[#f5f5f8]">TRGVC Studio.exe</strong> as a
                standalone native Windows 10/11 (64-bit) desktop application —{' '}
                <strong className="text-[var(--studio-accent-strong)]">not a web browser app</strong>. Runs in its
                own dedicated native window with GPU acceleration, embedded studio backend, and zero Edge or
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
                    <code className="font-mono text-[var(--studio-accent-strong)]">{activeFilename}</code> (if
                    Windows SmartScreen prompts, click <em>More info &rarr; Run anyway</em>). Choose your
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
                      <strong className="text-[#f5f5f8]">Tools &rarr; AI API Key Settings</strong> or open{' '}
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
                    Node.js setup, and portable FFmpeg for GPU 4K/HEVC export.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 mt-0.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="text-[#f5f5f8]">Seamless In-Place Updates:</strong> Future
                    updates install silently with one click (<em>Update &amp; Restart</em>) — keeping
                    your signed-in profile, saved <code className="font-mono text-[#d0d6e4]">.env</code>, and
                    Taskbar icon intact.
                  </span>
                </li>
              </ul>
            </>
          )}

          {selectedPlatform === 'macos' && (
            <>
              <p className="leading-relaxed text-[#f5f5f8]/90">
                Install <strong className="text-[#f5f5f8]">TRGVC Studio.app</strong> natively on{' '}
                <strong className="text-[var(--studio-accent-strong)]">Apple Silicon (M1–M4)</strong> and{' '}
                <strong className="text-[#f5f5f8]">Intel Macs</strong> (macOS 12 Monterey or newer). Includes
                native traffic-light titlebar integration, macOS menu bar, and VideoToolbox hardware GPU export.
              </p>

              <div
                data-testid="windows-installer-steps-card"
                className="rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-accent)]/25 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                    <Zap className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                    <span>2-Step Native macOS Install</span>
                  </div>
                  <span
                    data-testid="installer-pkg-meta"
                    className="font-mono text-[10px] uppercase tracking-wider text-[var(--studio-accent-strong)]/90"
                  >
                    arm64 &amp; x64 DMG
                  </span>
                </div>
                <ol className="space-y-1.5 pl-4 list-decimal text-[11px] leading-relaxed">
                  <li>
                    Download the <strong className="text-[#f5f5f8]">Apple Silicon (M1–M4)</strong> or{' '}
                    <strong className="text-[#f5f5f8]">Intel</strong> DMG below and open it.
                  </li>
                  <li>
                    Drag <code className="font-mono text-[var(--studio-accent-strong)]">TRGVC Studio.app</code>{' '}
                    into your <strong className="text-[#f5f5f8]">Applications</strong> folder. On first launch,
                    if macOS Gatekeeper asks, right-click the app &rarr; <em>Open</em> (or allow in{' '}
                    <em>System Settings &rarr; Privacy &amp; Security</em>).
                  </li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={macArm64Url}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="download-macos-arm64-link"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--studio-accent)]/15 hover:bg-[var(--studio-accent)]/25 border border-[var(--studio-accent)]/40 text-[11px] font-semibold text-[var(--studio-accent-strong)] transition-colors"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>Apple Silicon (.dmg)</span>
                  </a>
                  <a
                    href={macX64Url}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="download-macos-x64-link"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141821] hover:bg-[#1c2230] border border-[rgba(234,241,255,0.14)] text-[11px] font-medium text-[#f5f5f8] transition-colors"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>Intel Mac (.dmg)</span>
                  </a>
                  <a
                    href={releasesPageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
                  >
                    <span>All Releases</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div
                data-testid="windows-api-key-guide-card"
                className="rounded-lg bg-[var(--studio-bg)] border border-emerald-400/25 p-3.5 space-y-2"
              >
                <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>FFmpeg VideoToolbox GPU &amp; Gemini API Key</span>
                </div>
                <ul className="space-y-1.5 text-[11px] leading-relaxed">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="text-[#f5f5f8]">Hardware HEVC/4K export:</strong> TRGVC Studio
                      automatically detects Homebrew FFmpeg (<code className="font-mono text-[#d0d6e4]">brew install ffmpeg</code>)
                      and enables Apple VideoToolbox GPU encoding.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="text-[#f5f5f8]">AI API Key:</strong> Press{' '}
                      <code className="font-mono text-[var(--studio-accent-strong)]">⌘,</code> or open{' '}
                      <em>TRGVC Studio &rarr; Configure Gemini API Key</em> in the macOS menu bar anytime.
                    </span>
                  </li>
                </ul>
              </div>
            </>
          )}

          {selectedPlatform === 'linux' && (
            <>
              <p className="leading-relaxed text-[#f5f5f8]/90">
                Run <strong className="text-[#f5f5f8]">TRGVC Studio</strong> natively on Ubuntu, Debian,
                Fedora, Arch, and most 64-bit Linux desktops via universal{' '}
                <strong className="text-[var(--studio-accent-strong)]">AppImage</strong> or system{' '}
                <strong className="text-[#f5f5f8]">.deb</strong> package with VA-API &amp; NVENC GPU support.
              </p>

              <div
                data-testid="windows-installer-steps-card"
                className="rounded-lg bg-[var(--studio-bg)] border border-[var(--studio-accent)]/25 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                    <Zap className="w-3.5 h-3.5 text-[var(--studio-accent-strong)] shrink-0" aria-hidden="true" />
                    <span>2-Step Native Linux Install</span>
                  </div>
                  <span
                    data-testid="installer-pkg-meta"
                    className="font-mono text-[10px] uppercase tracking-wider text-[var(--studio-accent-strong)]/90"
                  >
                    x64 AppImage &amp; .deb
                  </span>
                </div>
                <ol className="space-y-1.5 pl-4 list-decimal text-[11px] leading-relaxed">
                  <li>
                    <strong className="text-[#f5f5f8]">Universal AppImage:</strong> Download{' '}
                    <code className="font-mono text-[var(--studio-accent-strong)]">{linuxAppImageFilename}</code>,
                    run <code className="font-mono text-[#d0d6e4]">chmod +x {linuxAppImageFilename}</code>, and
                    launch directly.
                  </li>
                  <li>
                    <strong className="text-[#f5f5f8]">Debian / Ubuntu (.deb):</strong> Download the{' '}
                    <code className="font-mono text-[#d0d6e4]">.deb</code> package and install with{' '}
                    <code className="font-mono text-[#d0d6e4]">sudo apt install ./{linuxDebFilename}</code> to add
                    TRGVC Studio to your application launcher.
                  </li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={linuxAppImageUrl}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="download-linux-appimage-link"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--studio-accent)]/15 hover:bg-[var(--studio-accent)]/25 border border-[var(--studio-accent)]/40 text-[11px] font-semibold text-[var(--studio-accent-strong)] transition-colors"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>AppImage (Universal)</span>
                  </a>
                  <a
                    href={linuxDebUrl}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="download-linux-deb-link"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#141821] hover:bg-[#1c2230] border border-[rgba(234,241,255,0.14)] text-[11px] font-medium text-[#f5f5f8] transition-colors"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>Debian / Ubuntu (.deb)</span>
                  </a>
                  <a
                    href={releasesPageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] text-[#a0a5b4] hover:text-[#f5f5f8] transition-colors"
                  >
                    <span>All Releases</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div
                data-testid="windows-api-key-guide-card"
                className="rounded-lg bg-[var(--studio-bg)] border border-emerald-400/25 p-3.5 space-y-2"
              >
                <div className="flex items-center gap-2 text-[#f5f5f8] font-medium">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>FFmpeg VA-API/NVENC &amp; Gemini API Key</span>
                </div>
                <ul className="space-y-1.5 text-[11px] leading-relaxed">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="text-[#f5f5f8]">GPU Video Export:</strong> Install system FFmpeg (
                      <code className="font-mono text-[#d0d6e4]">sudo apt install ffmpeg</code> or your distro
                      package) — TRGVC Studio automatically uses NVENC / VA-API when available.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="text-[#f5f5f8]">AI API Key:</strong> Configure anytime from{' '}
                      <em>Tools &rarr; AI API Key Settings</em>; keys are saved privately to your local user
                      config directory.
                    </span>
                  </li>
                </ul>
              </div>
            </>
          )}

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
                  ? `Update v${serverUpdate.latestVersion} is ready — open the Update Center to download or install for your platform.`
                  : serverUpdate.message ||
                    'Automatic update checks active across Windows, macOS, and Linux desktop installs.'}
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
                    href={selectedPlatform === 'windows' ? activeDownloadPath : primaryFooterAction.href}
                    download={selectedPlatform === 'windows' ? activeFilename : primaryFooterAction.download}
                    target={selectedPlatform === 'windows' ? undefined : '_blank'}
                    rel={selectedPlatform === 'windows' ? undefined : 'noreferrer'}
                    className="px-3 py-1.5 rounded bg-[#181e2c] hover:bg-[#222a3d] border border-[var(--studio-accent)]/40 text-[11px] font-medium text-[var(--studio-accent-strong)] transition-colors"
                  >
                    Download v{serverUpdate.latestVersion} ({platformTabs.find((t) => t.id === selectedPlatform)?.label})
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[rgba(234,241,255,0.11)] bg-[#0b0d13] flex items-center justify-between gap-2 shrink-0">
          <span
            data-testid="installer-download-hint"
            className="text-[11px] text-[#8d96aa] truncate"
          >
            {primaryFooterAction.hint}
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
              href={primaryFooterAction.href}
              download={primaryFooterAction.download}
              target={primaryFooterAction.external ? '_blank' : undefined}
              rel={primaryFooterAction.external ? 'noreferrer' : undefined}
              data-testid="download-windows-exe-link"
              onClick={() => setDownloadStarted(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-strong)] rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{primaryFooterAction.label}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

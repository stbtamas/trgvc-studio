import { Aperture, Clapperboard, Cpu, Download, MonitorDown, Music2, Wand2 } from 'lucide-react';
import type { GpuPerformanceProfile } from '../types';
import { getGpuProfileSpec } from '../utils/gpuResourceOptimizer';
import { isNativeWindowsDesktop } from '../utils/desktopBridge';
import type { StudioPrimarySection } from './TopHeader';

interface DesktopStatusBarProps {
  activeSection: StudioPrimarySection;
  onSelectSection: (section: StudioPrimarySection) => void;
  projectName: string;
  resolutionLabel: string;
  fps: number;
  bpm: number;
  keyLabel: string | null;
  cuesCount: number;
  gpuProfile: GpuPerformanceProfile;
  hardwareSummary?: string | null;
  isHardwareAutoTuned?: boolean;
  onOpenHardwareOptimizer?: () => void;
  onOpenWindowsInstaller: () => void;
  appVersion?: string;
  updateAvailable?: boolean;
  latestUpdateVersion?: string;
  onOpenUpdateCenter?: () => void;
}

/**
 * DaVinci Resolve 19 style bottom Page Switcher + active sequence metadata bar.
 * Provides instant bottom-dock switching across AUDIO, VIDEO, PICTURE, and AI.
 */
export function DesktopStatusBar({
  activeSection,
  onSelectSection,
  projectName,
  resolutionLabel,
  fps,
  bpm,
  keyLabel,
  cuesCount,
  gpuProfile,
  hardwareSummary,
  isHardwareAutoTuned = false,
  onOpenHardwareOptimizer,
  onOpenWindowsInstaller,
  appVersion,
  updateAvailable = false,
  latestUpdateVersion,
  onOpenUpdateCenter,
}: DesktopStatusBarProps) {
  const gpuSpec = getGpuProfileSpec(gpuProfile);
  const nativeDesktop = isNativeWindowsDesktop();

  const pages: Array<{
    id: StudioPrimarySection;
    label: string;
    shortcut: string;
    icon: typeof Music2;
  }> = [
    { id: 'audio', label: 'Audio', shortcut: 'Alt+1', icon: Music2 },
    { id: 'video', label: 'Video', shortcut: 'Alt+2', icon: Clapperboard },
    { id: 'picture', label: 'Photo', shortcut: 'Alt+3', icon: Aperture },
    { id: 'ai', label: 'AI Lab', shortcut: 'Alt+4', icon: Wand2 },
    { id: 'export', label: 'Export', shortcut: 'Alt+5', icon: Download },
  ];

  return (
    <footer
      data-testid="desktop-status-bar"
      className="h-8 shrink-0 bg-[var(--studio-panel-header)] border-t border-[var(--studio-border)] px-3 flex items-center justify-between gap-3 text-[11px] text-[var(--studio-ink-muted)] select-none"
    >
      {/* Left: Active Sequence Info */}
      <div className="hidden md:flex items-center gap-2 min-w-0 truncate flex-1">
        <span className="font-medium text-[var(--studio-ink-secondary)] truncate max-w-[200px]">
          {projectName}
        </span>
        <span aria-hidden="true" className="opacity-40">·</span>
        <span className="font-mono tabular-nums text-[10.5px] shrink-0">
          {resolutionLabel} · {fps} fps
        </span>
        <span aria-hidden="true" className="hidden xl:inline opacity-40">·</span>
        <span className="hidden xl:inline font-mono tabular-nums text-[10.5px] shrink-0">
          {Math.round(bpm)} BPM{keyLabel ? ` · ${keyLabel}` : ''} · {cuesCount} cues
        </span>
      </div>

      {/* Center: DaVinci Resolve Bottom Page Dock (AUDIO | VIDEO | PICTURE | AI) */}
      <nav
        aria-label="DaVinci bottom workspace page bar"
        data-testid="resolve-bottom-page-bar"
        className="flex items-center justify-center gap-1 h-full mx-auto"
      >
        {pages.map((page) => {
          const Icon = page.icon;
          const active = activeSection === page.id;
          return (
            <button
              key={page.id}
              type="button"
              data-testid={`bottom-page-${page.id}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectSection(page.id)}
              title={`Switch to ${page.label} Workspace (${page.shortcut})`}
              className={`relative h-full px-3 inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'text-[var(--studio-ink)] bg-[var(--studio-panel)]'
                  : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)]/45'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 ${
                  active ? 'text-[var(--studio-accent-strong)]' : 'text-[var(--studio-ink-muted)]'
                }`}
                aria-hidden="true"
              />
              <span>{page.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-0 right-0 h-[2px] bg-[var(--studio-accent)]"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: PC Hardware Optimizer + Native Windows Installer */}
      <div className="hidden sm:flex items-center justify-end gap-3 shrink-0 font-mono tabular-nums text-[10.5px] flex-1">
        <button
          type="button"
          onClick={onOpenHardwareOptimizer}
          data-testid="status-bar-hardware-btn"
          aria-label="Open PC Hardware & Performance Optimizer"
          title={hardwareSummary || `Performance Profile: ${gpuSpec.label} (Click to scan PC hardware & optimize)`}
          className="hidden lg:inline-flex items-center gap-1.5 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
        >
          <Cpu className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>
            {gpuSpec.shortLabel}
            {isHardwareAutoTuned ? ' · Auto' : ''}
          </span>
        </button>
        {onOpenUpdateCenter && appVersion && (
          <button
            type="button"
            onClick={onOpenUpdateCenter}
            data-testid="status-bar-update-btn"
            className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
              updateAvailable
                ? 'text-[#00d8ff] hover:text-[#7ceaff] font-semibold'
                : 'text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)]'
            }`}
            title={
              updateAvailable && latestUpdateVersion
                ? `Update available: v${latestUpdateVersion} (Click to view changelog & update)`
                : `TRGVC Studio v${appVersion} (Click to check for updates & changelog)`
            }
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            <span>
              {updateAvailable && latestUpdateVersion
                ? `Update v${latestUpdateVersion}`
                : `v${appVersion}`}
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenWindowsInstaller}
          data-testid="status-bar-windows-btn"
          className="inline-flex items-center gap-1 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
          title="Windows Native Desktop Application & setup.exe Installer"
        >
          <MonitorDown className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>{nativeDesktop ? 'Windows Desktop x64' : 'Windows setup.exe'}</span>
        </button>
      </div>
    </footer>
  );
}

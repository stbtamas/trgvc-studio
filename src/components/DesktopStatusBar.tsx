import { Cpu, MonitorDown } from 'lucide-react';
import type { GpuPerformanceProfile } from '../types';
import { getGpuProfileSpec } from '../utils/gpuResourceOptimizer';
import { isNativeWindowsDesktop } from '../utils/desktopBridge';

interface DesktopStatusBarProps {
  projectName: string;
  resolutionLabel: string;
  fps: number;
  bpm: number;
  keyLabel: string | null;
  cuesCount: number;
  gpuProfile: GpuPerformanceProfile;
  onOpenWindowsInstaller: () => void;
}

/**
 * Quiet 24px Windows 11 / Adobe Creative Cloud desktop status footer showing
 * only genuine active sequence metadata (no fake telemetry or status dots).
 */
export function DesktopStatusBar({
  projectName,
  resolutionLabel,
  fps,
  bpm,
  keyLabel,
  cuesCount,
  gpuProfile,
  onOpenWindowsInstaller,
}: DesktopStatusBarProps) {
  const gpuSpec = getGpuProfileSpec(gpuProfile);
  const nativeDesktop = isNativeWindowsDesktop();

  return (
    <footer
      data-testid="desktop-status-bar"
      className="h-6 shrink-0 bg-[var(--studio-panel-header)] border-t border-[var(--studio-border)] px-3 flex items-center justify-between gap-3 text-[11px] text-[var(--studio-ink-muted)] select-none"
    >
      <div className="flex items-center gap-2 min-w-0 truncate">
        <span className="font-medium text-[var(--studio-ink-secondary)] truncate max-w-[240px]">
          {projectName}
        </span>
        <span aria-hidden="true" className="opacity-45">|</span>
        <span className="font-mono tabular-nums text-[10.5px] shrink-0">
          {resolutionLabel} · {fps} fps
        </span>
        <span aria-hidden="true" className="hidden sm:inline opacity-45">|</span>
        <span className="hidden sm:inline font-mono tabular-nums text-[10.5px] shrink-0">
          {Math.round(bpm)} BPM{keyLabel ? ` · ${keyLabel}` : ''}
        </span>
        <span aria-hidden="true" className="hidden md:inline opacity-45">|</span>
        <span className="hidden md:inline font-mono tabular-nums text-[10.5px] shrink-0">
          {cuesCount} {cuesCount === 1 ? 'lyric cue' : 'lyric cues'}
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-[10.5px]">
        <span className="hidden sm:inline-flex items-center gap-1 text-[var(--studio-ink-muted)]">
          <Cpu className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>{gpuSpec.shortLabel}</span>
        </span>
        <button
          type="button"
          onClick={onOpenWindowsInstaller}
          data-testid="status-bar-windows-btn"
          className="inline-flex items-center gap-1 text-[var(--studio-ink-secondary)] hover:text-[var(--studio-ink)] transition-colors"
          title="Windows Native Desktop Application & setup.exe Installer"
        >
          <MonitorDown className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span>{nativeDesktop ? 'Windows Desktop x64' : 'Windows setup.exe'}</span>
        </button>
      </div>
    </footer>
  );
}

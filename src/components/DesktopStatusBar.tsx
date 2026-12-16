import {
  Aperture,
  Clapperboard,
  Cpu,
  Download,
  MonitorDown,
  Music2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { GpuPerformanceProfile } from '../types';
import { getGpuProfileSpec } from '../utils/gpuResourceOptimizer';
import { isNativeWindowsDesktop } from '../utils/desktopBridge';
import type { StudioPrimarySection } from './TopHeader';

interface DesktopStatusBarProps {
  activeSection: StudioPrimarySection;
  videoSubMode?: 'editor' | 'visualizer';
  onSelectSection: (section: StudioPrimarySection) => void;
  onSelectVideoSubMode?: (mode: 'editor' | 'visualizer') => void;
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

const CONTEXT_HINTS: Record<string, string> = {
  'video-editor': 'Space Play · S Split Clip · Delete Remove · Ctrl+E Export',
  'video-visualizer': 'Space Play · Ctrl+K Quick Search · F11 Fullscreen Stage',
  audio: 'Space Play · Master Bus & Album Creator · Ctrl+E Export Audio',
  picture: 'Compare Before/After · Non-Destructive Grade · Export Still',
  ai: 'Generate Music, 4K Art, Video, Transcripts & Release Kits',
  export: 'Render Video, Visualizer, Mastered Audio, or Cover Still',
};

/**
 * Quiet 28px workstation status footer on desktop (zero duplicate nav tabs),
 * plus a compact workspace dock on mobile screens where the left rail is hidden.
 */
export function DesktopStatusBar({
  activeSection,
  videoSubMode = 'editor',
  onSelectSection,
  onSelectVideoSubMode,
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
  const contextKey =
    activeSection === 'video' ? `video-${videoSubMode}` : activeSection;
  const contextHint = CONTEXT_HINTS[contextKey] ?? 'Press Ctrl+K for Command Palette';

  const mobileNavItems = [
    {
      id: 'video',
      label: 'Video',
      active: activeSection === 'video' && videoSubMode === 'editor',
      icon: Clapperboard,
      onClick: () => {
        onSelectSection('video');
        onSelectVideoSubMode?.('editor');
      },
    },
    {
      id: 'visualizer',
      label: 'Vis',
      active: activeSection === 'video' && videoSubMode === 'visualizer',
      icon: Sparkles,
      onClick: () => {
        onSelectSection('video');
        onSelectVideoSubMode?.('visualizer');
      },
    },
    {
      id: 'audio',
      label: 'Audio',
      active: activeSection === 'audio',
      icon: Music2,
      onClick: () => onSelectSection('audio'),
    },
    {
      id: 'picture',
      label: 'Photo',
      active: activeSection === 'picture',
      icon: Aperture,
      onClick: () => onSelectSection('picture'),
    },
    {
      id: 'ai',
      label: 'AI',
      active: activeSection === 'ai',
      icon: Wand2,
      onClick: () => onSelectSection('ai'),
    },
    {
      id: 'export',
      label: 'Export',
      active: activeSection === 'export',
      icon: Download,
      onClick: () => onSelectSection('export'),
    },
  ];

  return (
    <footer
      data-testid="desktop-status-bar"
      className="h-11 md:h-7 shrink-0 bg-[var(--studio-panel-header)] border-t border-[var(--studio-border)] px-3 flex items-center justify-between gap-3 text-[11px] text-[var(--studio-ink-muted)] select-none"
    >
      {/* Mobile-Only Compact Workspace Dock (since Left Rail is hidden below md) */}
      <nav
        aria-label="Mobile studio navigation"
        className="flex md:hidden items-center justify-around w-full gap-1"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`flex-1 py-1 rounded-md flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                item.active
                  ? 'text-[var(--studio-accent-strong)] bg-[var(--studio-accent)]/12'
                  : 'text-[var(--studio-ink-muted)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Desktop Left: Active Sequence Specs */}
      <div className="hidden md:flex items-center gap-2 min-w-0 truncate">
        <span className="font-medium text-[var(--studio-ink-secondary)] truncate max-w-[180px]">
          {projectName}
        </span>
        <span aria-hidden="true" className="opacity-35">·</span>
        <span className="font-mono tabular-nums text-[10.5px] shrink-0">
          {resolutionLabel} · {fps} fps
        </span>
        <span aria-hidden="true" className="hidden xl:inline opacity-35">·</span>
        <span className="hidden xl:inline font-mono tabular-nums text-[10.5px] shrink-0">
          {Math.round(bpm)} BPM{keyLabel ? ` · ${keyLabel}` : ''}
          {cuesCount > 0 ? ` · ${cuesCount} cues` : ''}
        </span>
      </div>

      {/* Desktop Center: Quiet Contextual Shortcut Hint */}
      <div className="hidden lg:flex items-center justify-center truncate text-[10.5px] text-[var(--studio-ink-muted)]/85">
        <span className="truncate">{contextHint}</span>
      </div>

      {/* Desktop Right: Hardware Profile, Version, Desktop App */}
      <div className="hidden md:flex items-center justify-end gap-3 shrink-0 font-mono tabular-nums text-[10.5px]">
        <button
          type="button"
          onClick={onOpenHardwareOptimizer}
          data-testid="status-bar-hardware-btn"
          aria-label="Open PC Hardware & Performance Optimizer"
          title={hardwareSummary || `Performance Profile: ${gpuSpec.label}`}
          className="inline-flex items-center gap-1.5 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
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
                ? 'text-[var(--studio-accent-strong)] font-semibold'
                : 'text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)]'
            }`}
            title={
              updateAvailable && latestUpdateVersion
                ? `Update available: v${latestUpdateVersion}`
                : `TRGVC Studio v${appVersion} — Check updates & changelog`
            }
          >
            <span>
              {updateAvailable && latestUpdateVersion
                ? `Update v${latestUpdateVersion}`
                : `v${appVersion}`}
            </span>
          </button>
        )}

        {!nativeDesktop && (
          <button
            type="button"
            onClick={onOpenWindowsInstaller}
            data-testid="status-bar-windows-btn"
            className="inline-flex items-center gap-1 text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] transition-colors whitespace-nowrap"
            title="Download Native Desktop App (Windows, macOS & Linux)"
          >
            <MonitorDown className="w-3 h-3" aria-hidden="true" />
            <span>Desktop App</span>
          </button>
        )}
      </div>
    </footer>
  );
}

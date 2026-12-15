import type { SafeAreaGuideMode } from '../types';

interface StageSafeAreaOverlayProps {
  mode: SafeAreaGuideMode;
}

export function StageSafeAreaOverlay({ mode }: StageSafeAreaOverlayProps) {
  if (mode === 'off') return null;

  if (mode === 'broadcast-16-9') {
    return (
      <div
        aria-hidden="true"
        data-testid="safe-area-overlay"
        data-safe-mode={mode}
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-lg"
      >
        {/* 90% Action Safe */}
        <div className="absolute inset-[5%] border border-dashed border-[var(--studio-accent)]/45 rounded-sm">
          <span className="absolute top-1 left-1.5 font-mono text-[9px] uppercase tracking-wider text-[var(--studio-accent-strong)]/80 bg-[#05070c]/75 px-1 rounded">
            Action Safe 90%
          </span>
        </div>
        {/* 80% Title Safe */}
        <div className="absolute inset-[10%] border border-dashed border-[#e273ee]/50 rounded-sm">
          <span className="absolute bottom-1 right-1.5 font-mono text-[9px] uppercase tracking-wider text-[#e273ee]/85 bg-[#05070c]/75 px-1 rounded">
            Title Safe 80%
          </span>
        </div>
      </div>
    );
  }

  // TikTok / Reels / Shorts 9:16 social HUD safe margins
  return (
    <div
      aria-hidden="true"
      data-testid="safe-area-overlay"
      data-safe-mode={mode}
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-lg"
    >
      {/* Top status bar hazard zone */}
      <div className="absolute top-0 left-0 right-0 h-[12%] bg-amber-400/[0.08] border-b border-dashed border-amber-300/50 flex items-end justify-center pb-1">
        <span className="font-mono text-[9px] uppercase tracking-wider text-amber-200/90 bg-[#05070c]/80 px-1.5 rounded">
          Top App Chrome
        </span>
      </div>
      {/* Right social engagement buttons hazard zone */}
      <div className="absolute top-[12%] bottom-[22%] right-0 w-[16%] bg-amber-400/[0.08] border-l border-dashed border-amber-300/50 flex items-center justify-center">
        <span className="font-mono text-[9px] uppercase tracking-wider text-amber-200/90 -rotate-90 whitespace-nowrap bg-[#05070c]/80 px-1 rounded">
          Actions
        </span>
      </div>
      {/* Bottom caption & audio marquee hazard zone */}
      <div className="absolute bottom-0 left-0 right-0 h-[22%] bg-amber-400/[0.08] border-t border-dashed border-amber-300/50 flex items-start justify-center pt-1">
        <span className="font-mono text-[9px] uppercase tracking-wider text-amber-200/90 bg-[#05070c]/80 px-1.5 rounded">
          Reels / TikTok Caption Zone
        </span>
      </div>
    </div>
  );
}

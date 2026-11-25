import { useEffect, useState } from 'react';
import { FolderOpen, KeyRound, Maximize2, Minimize2 } from 'lucide-react';
import {
  getVexoraDesktopBridge,
  type VexoraDesktopInfo,
  type VexoraDesktopWindowState,
} from '../utils/desktopBridge';

interface DesktopTitleBarProps {
  projectTitle?: string;
  onOpenApiKeySettings?: () => void;
}

/**
 * Native Windows desktop title bar strip rendered ONLY inside the installed
 * VEXORA Studio by TRGVC.exe Electron desktop app. Styled to match Adobe
 * Creative Cloud × Windows 11 DWM caption chrome, reserving the right 142px
 * for Windows' native titleBarOverlay Minimize / Maximize / Close buttons.
 */
export function DesktopTitleBar({ projectTitle, onOpenApiKeySettings }: DesktopTitleBarProps) {
  const bridge = getVexoraDesktopBridge();
  const [info, setInfo] = useState<VexoraDesktopInfo | null>(null);
  const [winState, setWinState] = useState<VexoraDesktopWindowState>({
    isMaximized: false,
    isFullScreen: false,
  });

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    bridge
      .getDesktopInfo()
      .then((res) => {
        if (active) setInfo(res);
      })
      .catch(() => undefined);
    const unsub = bridge.onWindowStateChange((next) => {
      if (active) setWinState(next);
    });
    const unsubApiKey =
      onOpenApiKeySettings && bridge.onOpenApiKeyModal
        ? bridge.onOpenApiKeyModal(() => {
            if (active) onOpenApiKeySettings();
          })
        : () => undefined;
    return () => {
      active = false;
      unsub();
      unsubApiKey();
    };
  }, [bridge, onOpenApiKeySettings]);

  if (!bridge) return null;

  const isWin = bridge.platform === 'win32';

  return (
    <div
      data-testid="native-desktop-titlebar"
      className={`vexora-drag-region h-8 shrink-0 bg-[var(--studio-panel-header)] border-b border-[var(--studio-border)] flex items-center justify-between px-2.5 select-none ${
        isWin ? 'pr-[142px]' : ''
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span
          aria-hidden="true"
          className="inline-flex items-center justify-center w-[18px] h-[18px] rounded-[3px] bg-[#001e36] border border-[#31a8ff]/80 text-[#31a8ff] font-display text-[9.5px] font-extrabold leading-none shrink-0"
        >
          Vx
        </span>
        <span className="text-[11px] font-semibold tracking-normal text-[var(--studio-ink)] truncate">
          VEXORA Studio by TRGVC
        </span>
        {projectTitle && (
          <>
            <span className="text-[var(--studio-ink-muted)] text-[11px]">—</span>
            <span className="text-[11px] text-[var(--studio-ink-secondary)] truncate max-w-[260px]">
              {projectTitle}
            </span>
          </>
        )}
        <span className="hidden sm:inline-block font-mono text-[9.5px] text-[var(--studio-ink-muted)] pl-2 border-l border-[var(--studio-border)]">
          Windows {info?.arch || bridge.arch}
          {info?.appVersion ? ` · v${info.appVersion}` : ''}
        </span>
      </div>

      <div className="vexora-no-drag flex items-center gap-1 shrink-0">
        <button
          type="button"
          data-testid="desktop-titlebar-api-key-btn"
          onClick={() => {
            if (onOpenApiKeySettings) {
              onOpenApiKeySettings();
            } else {
              void bridge.openApiKeyManager();
            }
          }}
          title="Configure Gemini API Key"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10.5px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
        >
          <KeyRound className="w-3 h-3 text-[var(--studio-accent-strong)]" aria-hidden="true" />
          <span className="hidden md:inline">API Key</span>
        </button>
        <button
          type="button"
          onClick={() => void bridge.openAppFolder('logs')}
          title="Open Native Desktop Logs Folder"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10.5px] font-medium text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
        >
          <FolderOpen className="w-3 h-3 text-[var(--studio-ink-secondary)]" aria-hidden="true" />
          <span className="hidden md:inline">Logs</span>
        </button>
        <button
          type="button"
          onClick={() => void bridge.windowControl('toggle-fullscreen')}
          title={winState.isFullScreen ? 'Exit Fullscreen (F11)' : 'Fullscreen (F11)'}
          className="p-1 rounded-[3px] text-[var(--studio-ink-muted)] hover:text-[var(--studio-ink)] hover:bg-[var(--studio-hover)] transition-colors"
          aria-label="Toggle Fullscreen"
        >
          {winState.isFullScreen ? (
            <Minimize2 className="w-3 h-3" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-3 h-3" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

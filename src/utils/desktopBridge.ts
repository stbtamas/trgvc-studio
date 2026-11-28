export interface VexoraDesktopInfo {
  isNativeDesktop: boolean;
  appName: string;
  appVersion: string;
  platform: string;
  arch: string;
  electronVersion: string;
  nodeVersion: string;
  backendPort: number | null;
  installDir: string;
  hasBundledFfmpeg: boolean;
}

export interface VexoraDesktopSaveFilter {
  name: string;
  extensions: string[];
}

export interface VexoraDesktopSaveResult {
  canceled: boolean;
  filePath?: string;
  bytesWritten?: number;
}

export type VexoraDesktopWindowAction =
  | 'minimize'
  | 'maximize'
  | 'close'
  | 'toggle-fullscreen'
  | 'reload';

export interface VexoraDesktopWindowState {
  isMaximized: boolean;
  isFullScreen: boolean;
}

export interface VexoraDesktopUpdateProgress {
  status: 'idle' | 'downloading' | 'installing' | 'ready' | 'error';
  percent: number;
  message: string;
}

export interface VexoraDesktopPickedMediaFile {
  name: string;
  path: string;
  sizeBytes: number;
}

export interface VexoraDesktopBridge {
  readonly isNativeDesktop: boolean;
  readonly platform: string;
  readonly arch: string;
  readonly electronVersion: string;
  readonly chromeVersion: string;
  readonly nodeVersion: string;
  getDesktopInfo: () => Promise<VexoraDesktopInfo>;
  saveFileDialog: (payload: {
    defaultFilename: string;
    dataBase64: string;
    filters?: VexoraDesktopSaveFilter[];
  }) => Promise<VexoraDesktopSaveResult>;
  openMediaFilesDialog?: () => Promise<{
    canceled: boolean;
    files: VexoraDesktopPickedMediaFile[];
  }>;
  getPathForFile?: (file: File) => string;
  openExternal: (url: string) => Promise<{ ok: boolean }>;
  openAppFolder: (folderKey: 'install' | 'logs') => Promise<{ ok: boolean; path?: string }>;
  openApiKeyManager: () => Promise<{ launched: boolean }>;
  windowControl: (action: VexoraDesktopWindowAction) => Promise<{ ok: boolean }>;
  installGithubUpdate?: (payload: {
    downloadUrl: string;
    version?: string;
    assetName?: string;
  }) => Promise<{ ok: boolean; launched?: boolean; filePath?: string; error?: string; message?: string }>;
  onWindowStateChange: (callback: (state: VexoraDesktopWindowState) => void) => () => void;
  onOpenApiKeyModal?: (callback: () => void) => () => void;
  onOpenUpdateModal?: (callback: () => void) => () => void;
  onUpdateProgress?: (callback: (state: VexoraDesktopUpdateProgress) => void) => () => void;
}

declare global {
  interface Window {
    vexoraDesktop?: VexoraDesktopBridge;
  }
}

export function getVexoraDesktopBridge(): VexoraDesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.vexoraDesktop;
  if (!bridge || bridge.isNativeDesktop !== true) return null;
  return bridge;
}

export function isNativeWindowsDesktop(): boolean {
  const bridge = getVexoraDesktopBridge();
  return Boolean(bridge && bridge.isNativeDesktop);
}

/**
 * Converts a Blob into base64 without call-stack overflow for native desktop Save Dialogs.
 */
async function blobToBase64(blob: Blob): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Uses the native Windows Save File dialog when running inside VEXORA Studio by TRGVC.exe,
 * falling back to standard browser file download when running on the web.
 */
export async function saveBlobWithDesktopFallback(
  blob: Blob,
  defaultFilename: string,
  filters?: VexoraDesktopSaveFilter[]
): Promise<{ savedNatively: boolean; canceled?: boolean; filePath?: string }> {
  const bridge = getVexoraDesktopBridge();
  if (bridge && blob.size <= 200 * 1024 * 1024) {
    try {
      const dataBase64 = await blobToBase64(blob);
      const res = await bridge.saveFileDialog({
        defaultFilename,
        dataBase64,
        filters,
      });
      return {
        savedNatively: true,
        canceled: res.canceled,
        filePath: res.filePath,
      };
    } catch {
      // Fall through to standard download link if native dialog fails
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { savedNatively: false };
}

const EXCLUDED_TOP_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.github',
  '.playwright-cli',
  '.aistudio',
  'tmp',
  'logs',
  'dev-dist',
  'runtime',
  'release',
  'dist-electron',
  'resources',
  '.app-window-profile',
]);

const EXCLUDED_BASENAMES = new Set([
  '.env',
  '.signal-server.pid',
  '.vexora-server.pid',
  'bun.lock',
]);

const EXCLUDED_EXTENSIONS = ['.mp4', '.exe', '.log', '.zip'];

export const WINDOWS_INSTALLER_EXE_NAME = 'setup.exe';
export const WINDOWS_INSTALLER_LEGACY_EXE_NAME = 'installer.exe';
export const WINDOWS_INSTALLER_DOWNLOAD_PATH = '/api/installer/setup.exe';
export const WINDOWS_INSTALLER_ARCHIVE_NAME = 'VEXORA-Studio-by-TRGVC-Windows-Setup-Kit.zip';
export const WINDOWS_INSTALLER_ROOT_DIR = 'VEXORA Studio by TRGVC';

export function shouldIncludeInWindowsInstallerKit(relativePosixPath: string): boolean {
  const clean = relativePosixPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean) return false;

  const segments = clean.split('/');
  if (segments.some((seg) => EXCLUDED_TOP_SEGMENTS.has(seg))) {
    return false;
  }

  const base = segments[segments.length - 1] ?? '';
  if (EXCLUDED_BASENAMES.has(base)) {
    return false;
  }

  const lower = base.toLowerCase();
  if (EXCLUDED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return false;
  }

  return true;
}

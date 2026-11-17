export interface ShortcutTargetInfo {
  tagName?: string;
  inputType?: string;
  isContentEditable?: boolean;
  role?: string | null;
  insideDialog?: boolean;
}

export type PlaybackShortcutAction =
  | { type: 'toggle-play' }
  | { type: 'seek'; deltaSeconds: number }
  | { type: 'toggle-shortcuts' }
  | null;

export interface KeyboardShortcutItem {
  id: string;
  keys: string[];
  description: string;
}

export const KEYBOARD_SHORTCUT_ITEMS: readonly KeyboardShortcutItem[] = [
  { id: 'play-pause', keys: ['Space'], description: 'Play / Pause playback' },
  { id: 'seek-5s', keys: ['←', '→'], description: 'Seek backward / forward 5s' },
  { id: 'seek-1s', keys: ['Shift', '← / →'], description: 'Fine seek 1s' },
  { id: 'zoom-wave', keys: ['Scroll'], description: 'Zoom waveform timeline' },
  { id: 'shortcuts', keys: ['?'], description: 'Toggle keyboard shortcuts' },
  { id: 'close-overlay', keys: ['Esc'], description: 'Close active overlay' },
] as const;

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION']);

export function shouldIgnoreGlobalPlaybackShortcut(target: ShortcutTargetInfo | null): boolean {
  if (!target) return false;
  if (target.insideDialog) return true;
  if (target.isContentEditable) return true;

  const tag = (target.tagName ?? '').toUpperCase();
  if (EDITABLE_TAGS.has(tag)) {
    return true;
  }

  if (target.role === 'textbox' || target.role === 'combobox') {
    return true;
  }

  return false;
}

export function resolvePlaybackShortcut(params: {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  target: ShortcutTargetInfo | null;
}): PlaybackShortcutAction {
  if (params.ctrlKey || params.metaKey || params.altKey) {
    return null;
  }

  if (shouldIgnoreGlobalPlaybackShortcut(params.target)) {
    return null;
  }

  if (params.key === '?') {
    return { type: 'toggle-shortcuts' };
  }

  if (params.code === 'Space' || params.key === ' ') {
    return { type: 'toggle-play' };
  }

  if (params.key === 'ArrowRight' || params.key === 'ArrowLeft') {
    // Let dedicated slider elements handle their own arrow key scrubbing without double-firing
    if (params.target?.role === 'slider') {
      return null;
    }
    const step = params.shiftKey ? 1 : 5;
    return {
      type: 'seek',
      deltaSeconds: params.key === 'ArrowRight' ? step : -step,
    };
  }

  return null;
}

export function clampSeekTime(currentTime: number, deltaSeconds: number, duration: number): number {
  const max = Number.isFinite(duration) && duration > 0 ? duration : 0;
  return Number(Math.max(0, Math.min(max, currentTime + deltaSeconds)).toFixed(2));
}

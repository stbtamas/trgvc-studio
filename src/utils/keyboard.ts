export interface ShortcutTargetInfo {
  tagName?: string;
  inputType?: string;
  isContentEditable?: boolean;
  role?: string | null;
  insideDialog?: boolean;
}

export type PlaybackShortcutAction =
  | { type: 'toggle-play' }
  | { type: 'toggle-loop' }
  | { type: 'toggle-mute' }
  | { type: 'toggle-beat-guide' }
  | { type: 'scale-visualizer'; deltaScale: number }
  | { type: 'reset-visualizer-scale' }
  | { type: 'set-trim-in' }
  | { type: 'set-trim-out' }
  | { type: 'split-cue-at-playhead' }
  | { type: 'add-timeline-marker' }
  | { type: 'step-frame'; direction: -1 | 1 }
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
  { id: 'frame-step', keys: [',', '.'], description: 'Step -1 / +1 video frame' },
  { id: 'trim-in-out', keys: ['I', 'O'], description: 'Set Trim In / Out at playhead' },
  { id: 'split-cue', keys: ['S'], description: 'Split lyric cue at playhead' },
  { id: 'add-marker', keys: ['B'], description: 'Add timeline marker at playhead' },
  { id: 'loop', keys: ['L'], description: 'Toggle clip loop' },
  { id: 'mute', keys: ['M'], description: 'Mute / Unmute audio' },
  { id: 'beat-guide', keys: ['G'], description: 'Toggle Beat Guide overlay' },
  { id: 'scale-step', keys: ['[', ']'], description: 'Scale visualizer (-10% / +10%)' },
  { id: 'scale-reset', keys: ['0'], description: 'Reset visualizer scale to 100%' },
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

  const lower = params.key.toLowerCase();
  if (lower === 'l') {
    return { type: 'toggle-loop' };
  }
  if (lower === 'm') {
    return { type: 'toggle-mute' };
  }
  if (lower === 'g') {
    return { type: 'toggle-beat-guide' };
  }
  if (lower === 'i') {
    return { type: 'set-trim-in' };
  }
  if (lower === 'o') {
    return { type: 'set-trim-out' };
  }
  if (lower === 's') {
    return { type: 'split-cue-at-playhead' };
  }
  if (lower === 'b') {
    return { type: 'add-timeline-marker' };
  }
  if (params.key === ',') {
    return { type: 'step-frame', direction: -1 };
  }
  if (params.key === '.') {
    return { type: 'step-frame', direction: 1 };
  }
  if (params.key === '[') {
    return { type: 'scale-visualizer', deltaScale: -0.1 };
  }
  if (params.key === ']') {
    return { type: 'scale-visualizer', deltaScale: 0.1 };
  }
  if (params.key === '0') {
    return { type: 'reset-visualizer-scale' };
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

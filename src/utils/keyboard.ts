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
  | { type: 'open-command-palette' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'toggle-cinema-mode' }
  | { type: 'capture-snapshot' }
  | { type: 'remix-look' }
  | null;

export type KeyboardShortcutCategoryId = 'playback' | 'timeline' | 'stage' | 'workspace';

export interface KeyboardShortcutCategoryMeta {
  id: KeyboardShortcutCategoryId;
  label: string;
}

export const KEYBOARD_SHORTCUT_CATEGORIES: readonly KeyboardShortcutCategoryMeta[] = [
  { id: 'playback', label: 'Playback & Transport' },
  { id: 'timeline', label: 'Timeline & Lyrics' },
  { id: 'stage', label: 'Stage & Visuals' },
  { id: 'workspace', label: 'Workspace & Panels' },
] as const;

export interface KeyboardShortcutItem {
  id: string;
  category: KeyboardShortcutCategoryId;
  keys: string[];
  keyJoiner?: '+' | ' ';
  description: string;
  liveStatus?: string;
  liveTone?: 'engaged' | 'ready' | 'inactive';
  isActive?: boolean;
}

export interface ActiveShortcutContext {
  isPlaying: boolean;
  isLooping: boolean;
  isMuted: boolean;
  showBeatGuide: boolean;
  visualizerScale: number;
  exportFps: number;
  hasAudio: boolean;
  hasCueAtPlayhead: boolean;
  isShortcutsOpen: boolean;
  isCinemaMode?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
}

export const DEFAULT_ACTIVE_SHORTCUT_CONTEXT: ActiveShortcutContext = {
  isPlaying: false,
  isLooping: false,
  isMuted: false,
  showBeatGuide: false,
  visualizerScale: 1,
  exportFps: 30,
  hasAudio: true,
  hasCueAtPlayhead: false,
  isShortcutsOpen: false,
  isCinemaMode: false,
  canUndo: false,
  canRedo: false,
};

export function getActiveKeyboardShortcuts(
  context: ActiveShortcutContext
): KeyboardShortcutItem[] {
  const safeFps = Number.isFinite(context.exportFps) && context.exportFps > 0 ? Math.round(context.exportFps) : 30;
  const safeScalePct = Number.isFinite(context.visualizerScale)
    ? Math.round(context.visualizerScale * 100)
    : 100;
  const scaleIsDefault = safeScalePct === 100;

  return [
    // Playback & Transport
    {
      id: 'play-pause',
      category: 'playback',
      keys: ['Space'],
      description: context.isPlaying ? 'Pause playback' : 'Play playback',
      liveStatus: !context.hasAudio ? 'No audio' : context.isPlaying ? 'Playing' : 'Paused',
      liveTone: !context.hasAudio ? 'inactive' : context.isPlaying ? 'engaged' : 'ready',
      isActive: context.hasAudio,
    },
    {
      id: 'seek-5s',
      category: 'playback',
      keys: ['←', '→'],
      description: 'Seek backward / forward 5s',
      liveStatus: context.hasAudio ? '5s step' : 'No audio',
      liveTone: context.hasAudio ? 'ready' : 'inactive',
      isActive: context.hasAudio,
    },
    {
      id: 'seek-1s',
      category: 'playback',
      keys: ['Shift', '← / →'],
      keyJoiner: '+',
      description: 'Fine seek 1s',
      liveStatus: context.hasAudio ? '1s step' : 'No audio',
      liveTone: context.hasAudio ? 'ready' : 'inactive',
      isActive: context.hasAudio,
    },
    {
      id: 'frame-step',
      category: 'playback',
      keys: [',', '.'],
      description: `Step -1 / +1 video frame (${safeFps} fps)`,
      liveStatus: context.hasAudio ? `${safeFps} fps` : 'No audio',
      liveTone: context.hasAudio ? 'ready' : 'inactive',
      isActive: context.hasAudio,
    },
    {
      id: 'loop',
      category: 'playback',
      keys: ['L'],
      description: 'Toggle clip loop',
      liveStatus: context.isLooping ? 'Loop On' : 'Loop Off',
      liveTone: context.isLooping ? 'engaged' : 'ready',
      isActive: true,
    },
    {
      id: 'mute',
      category: 'playback',
      keys: ['M'],
      description: context.isMuted ? 'Unmute audio' : 'Mute audio',
      liveStatus: !context.hasAudio ? 'No audio' : context.isMuted ? 'Muted' : 'Audio On',
      liveTone: !context.hasAudio ? 'inactive' : context.isMuted ? 'engaged' : 'ready',
      isActive: context.hasAudio,
    },

    // Timeline & Lyrics
    {
      id: 'trim-in-out',
      category: 'timeline',
      keys: ['I', 'O'],
      description: 'Set Trim In / Out at playhead',
      liveStatus: context.hasAudio ? 'Ready' : 'No audio',
      liveTone: context.hasAudio ? 'ready' : 'inactive',
      isActive: context.hasAudio,
    },
    {
      id: 'split-cue',
      category: 'timeline',
      keys: ['S'],
      description: 'Split lyric cue at playhead',
      liveStatus: context.hasCueAtPlayhead ? 'Cue at playhead' : 'Move over cue',
      liveTone: context.hasCueAtPlayhead ? 'engaged' : 'inactive',
      isActive: context.hasCueAtPlayhead,
    },
    {
      id: 'add-marker',
      category: 'timeline',
      keys: ['B'],
      description: 'Add timeline marker at playhead',
      liveStatus: context.hasAudio ? 'Ready' : 'No audio',
      liveTone: context.hasAudio ? 'ready' : 'inactive',
      isActive: context.hasAudio,
    },
    {
      id: 'zoom-wave',
      category: 'timeline',
      keys: ['Scroll'],
      description: 'Zoom waveform timeline',
      liveStatus: context.hasAudio ? 'Over waveform' : 'No audio',
      liveTone: context.hasAudio ? 'ready' : 'inactive',
      isActive: context.hasAudio,
    },

    // Stage & Visuals
    {
      id: 'beat-guide',
      category: 'stage',
      keys: ['G'],
      description: 'Toggle Beat Guide overlay',
      liveStatus: context.showBeatGuide ? 'Visible' : 'Hidden',
      liveTone: context.showBeatGuide ? 'engaged' : 'ready',
      isActive: true,
    },
    {
      id: 'scale-step',
      category: 'stage',
      keys: ['[', ']'],
      description: 'Scale visualizer (-10% / +10%)',
      liveStatus: `${safeScalePct}%`,
      liveTone: scaleIsDefault ? 'ready' : 'engaged',
      isActive: true,
    },
    {
      id: 'scale-reset',
      category: 'stage',
      keys: ['0'],
      description: 'Reset visualizer scale to 100%',
      liveStatus: scaleIsDefault ? 'At 100%' : `From ${safeScalePct}%`,
      liveTone: scaleIsDefault ? 'inactive' : 'engaged',
      isActive: !scaleIsDefault,
    },

    // Workspace & Panels
    {
      id: 'command-palette',
      category: 'workspace',
      keys: ['Ctrl', 'K'],
      keyJoiner: '+',
      description: 'Open Studio Command Palette',
      liveStatus: 'Quick jump',
      liveTone: 'ready',
      isActive: true,
    },
    {
      id: 'undo-redo',
      category: 'workspace',
      keys: ['Ctrl', 'Z / Y'],
      keyJoiner: '+',
      description: 'Undo / Redo studio changes',
      liveStatus: context.canUndo ? 'Can Undo' : context.canRedo ? 'Can Redo' : 'At latest',
      liveTone: context.canUndo || context.canRedo ? 'engaged' : 'inactive',
      isActive: Boolean(context.canUndo || context.canRedo),
    },
    {
      id: 'cinema-mode',
      category: 'stage',
      keys: ['F'],
      description: context.isCinemaMode ? 'Exit Cinema Full-Stage Mode' : 'Enter Cinema Full-Stage Mode',
      liveStatus: context.isCinemaMode ? 'Cinema On' : 'Standard',
      liveTone: context.isCinemaMode ? 'engaged' : 'ready',
      isActive: true,
    },
    {
      id: 'capture-snapshot',
      category: 'stage',
      keys: ['P'],
      description: 'Save current stage frame as PNG snapshot',
      liveStatus: 'Instant PNG',
      liveTone: 'ready',
      isActive: true,
    },
    {
      id: 'remix-look',
      category: 'stage',
      keys: ['R'],
      description: 'Remix visualizer, palette & Cinema FX look',
      liveStatus: 'Undoable',
      liveTone: 'ready',
      isActive: true,
    },
    {
      id: 'shortcuts',
      category: 'workspace',
      keys: ['?'],
      description: context.isShortcutsOpen
        ? 'Close Keyboard Shortcuts panel'
        : 'Open Keyboard Shortcuts panel',
      liveStatus: context.isShortcutsOpen ? 'Open' : 'Ready',
      liveTone: context.isShortcutsOpen ? 'engaged' : 'ready',
      isActive: true,
    },
    {
      id: 'close-overlay',
      category: 'workspace',
      keys: ['Esc'],
      description: 'Close active overlay or modal',
      liveStatus: context.isShortcutsOpen ? 'Closes panel' : 'Idle',
      liveTone: context.isShortcutsOpen ? 'engaged' : 'inactive',
      isActive: context.isShortcutsOpen,
    },
  ];
}

export const KEYBOARD_SHORTCUT_ITEMS: readonly KeyboardShortcutItem[] =
  getActiveKeyboardShortcuts(DEFAULT_ACTIVE_SHORTCUT_CONTEXT);

export function filterKeyboardShortcuts(
  items: readonly KeyboardShortcutItem[],
  query: string,
  categoryFilter: KeyboardShortcutCategoryId | 'all' = 'all'
): KeyboardShortcutItem[] {
  const trimmed = query.trim().toLowerCase();
  const categoryLabels = new Map(
    KEYBOARD_SHORTCUT_CATEGORIES.map((c) => [c.id, c.label.toLowerCase()])
  );

  return items.filter((item) => {
    if (categoryFilter !== 'all' && item.category !== categoryFilter) {
      return false;
    }
    if (!trimmed) {
      return true;
    }
    const haystack = [
      item.description,
      item.keys.join(' '),
      item.liveStatus ?? '',
      categoryLabels.get(item.category) ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmed);
  });
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION']);

export function isEditableShortcutTarget(target: ShortcutTargetInfo | null): boolean {
  if (!target) return false;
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

export function shouldIgnoreGlobalPlaybackShortcut(target: ShortcutTargetInfo | null): boolean {
  if (!target) return false;
  if (target.insideDialog) return true;
  return isEditableShortcutTarget(target);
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
  const lower = params.key.toLowerCase();

  // Ctrl/Cmd shortcuts work even if focus is on a button (skip editable inputs except Ctrl+K)
  if ((params.ctrlKey || params.metaKey) && !params.altKey) {
    if (lower === 'k') {
      return { type: 'open-command-palette' };
    }
    if (shouldIgnoreGlobalPlaybackShortcut(params.target)) {
      return null;
    }
    if (lower === 'z') {
      return params.shiftKey ? { type: 'redo' } : { type: 'undo' };
    }
    if (lower === 'y') {
      return { type: 'redo' };
    }
    return null;
  }

  if (params.altKey) {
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

  if (lower === 'l') {
    return { type: 'toggle-loop' };
  }
  if (lower === 'm') {
    return { type: 'toggle-mute' };
  }
  if (lower === 'g') {
    return { type: 'toggle-beat-guide' };
  }
  if (lower === 'f') {
    return { type: 'toggle-cinema-mode' };
  }
  if (lower === 'p') {
    return { type: 'capture-snapshot' };
  }
  if (lower === 'r') {
    return { type: 'remix-look' };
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

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSeekTime,
  DEFAULT_ACTIVE_SHORTCUT_CONTEXT,
  filterKeyboardShortcuts,
  getActiveKeyboardShortcuts,
  isEditableShortcutTarget,
  KEYBOARD_SHORTCUT_CATEGORIES,
  KEYBOARD_SHORTCUT_ITEMS,
  resolvePlaybackShortcut,
  shouldIgnoreGlobalPlaybackShortcut,
} from './keyboard';

test('shouldIgnoreGlobalPlaybackShortcut ignores editable inputs, textareas, selects, and dialogs', () => {
  assert.equal(shouldIgnoreGlobalPlaybackShortcut({ tagName: 'INPUT', inputType: 'text' }), true);
  assert.equal(shouldIgnoreGlobalPlaybackShortcut({ tagName: 'INPUT', inputType: 'range' }), true);
  assert.equal(shouldIgnoreGlobalPlaybackShortcut({ tagName: 'TEXTAREA' }), true);
  assert.equal(shouldIgnoreGlobalPlaybackShortcut({ tagName: 'SELECT' }), true);
  assert.equal(shouldIgnoreGlobalPlaybackShortcut({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(shouldIgnoreGlobalPlaybackShortcut({ tagName: 'DIV', insideDialog: true }), true);
  assert.equal(shouldIgnoreGlobalPlaybackShortcut({ tagName: 'BODY' }), false);
  assert.equal(shouldIgnoreGlobalPlaybackShortcut({ tagName: 'BUTTON' }), false);
});

test('isEditableShortcutTarget distinguishes editable inputs from non-editable dialog elements', () => {
  assert.equal(isEditableShortcutTarget({ tagName: 'INPUT', insideDialog: true }), true);
  assert.equal(isEditableShortcutTarget({ tagName: 'TEXTAREA', insideDialog: true }), true);
  assert.equal(isEditableShortcutTarget({ tagName: 'DIV', insideDialog: true }), false);
  assert.equal(isEditableShortcutTarget({ tagName: 'BUTTON', insideDialog: true }), false);
  assert.equal(isEditableShortcutTarget(null), false);
});

test('resolvePlaybackShortcut maps Space, Arrow keys, and ? shortcut when not in editable targets', () => {
  assert.deepEqual(
    resolvePlaybackShortcut({ key: ' ', code: 'Space', target: { tagName: 'BODY' } }),
    { type: 'toggle-play' }
  );

  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'ArrowRight', target: { tagName: 'BODY' } }),
    { type: 'seek', deltaSeconds: 5 }
  );

  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'ArrowLeft', shiftKey: true, target: { tagName: 'BODY' } }),
    { type: 'seek', deltaSeconds: -1 }
  );

  assert.deepEqual(
    resolvePlaybackShortcut({ key: '?', shiftKey: true, target: { tagName: 'BODY' } }),
    { type: 'toggle-shortcuts' }
  );

  assert.equal(
    resolvePlaybackShortcut({ key: '?', shiftKey: true, target: { tagName: 'INPUT' } }),
    null
  );

  // Modifier keys should not trigger playback
  assert.equal(
    resolvePlaybackShortcut({ key: ' ', code: 'Space', ctrlKey: true, target: { tagName: 'BODY' } }),
    null
  );

  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'l', target: { tagName: 'BODY' } }),
    { type: 'toggle-loop' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'M', target: { tagName: 'BODY' } }),
    { type: 'toggle-mute' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'g', target: { tagName: 'BODY' } }),
    { type: 'toggle-beat-guide' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: ']', target: { tagName: 'BODY' } }),
    { type: 'scale-visualizer', deltaScale: 0.1 }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: '[', target: { tagName: 'BODY' } }),
    { type: 'scale-visualizer', deltaScale: -0.1 }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: '0', target: { tagName: 'BODY' } }),
    { type: 'reset-visualizer-scale' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'i', target: { tagName: 'BODY' } }),
    { type: 'set-trim-in' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'O', target: { tagName: 'BODY' } }),
    { type: 'set-trim-out' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 's', target: { tagName: 'BODY' } }),
    { type: 'split-cue-at-playhead' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'b', target: { tagName: 'BODY' } }),
    { type: 'add-timeline-marker' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: ',', target: { tagName: 'BODY' } }),
    { type: 'step-frame', direction: -1 }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: '.', target: { tagName: 'BODY' } }),
    { type: 'step-frame', direction: 1 }
  );

  // Dedicated slider handles its own arrow keys without double seeking
  assert.equal(
    resolvePlaybackShortcut({ key: 'ArrowRight', target: { tagName: 'DIV', role: 'slider' } }),
    null
  );
});

test('KEYBOARD_SHORTCUT_ITEMS includes Space play/pause, loop, mute, beat-guide, scale, timeline tools, and arrow seeking hotkeys', () => {
  const ids = KEYBOARD_SHORTCUT_ITEMS.map((item) => item.id);
  assert.ok(ids.includes('play-pause'));
  assert.ok(ids.includes('seek-5s'));
  assert.ok(ids.includes('frame-step'));
  assert.ok(ids.includes('trim-in-out'));
  assert.ok(ids.includes('split-cue'));
  assert.ok(ids.includes('add-marker'));
  assert.ok(ids.includes('loop'));
  assert.ok(ids.includes('mute'));
  assert.ok(ids.includes('beat-guide'));
  assert.ok(ids.includes('scale-step'));
  assert.ok(ids.includes('scale-reset'));
  assert.ok(ids.includes('shortcuts'));
  assert.equal(KEYBOARD_SHORTCUT_CATEGORIES.length, 4);
});

test('getActiveKeyboardShortcuts dynamically reflects live studio state', () => {
  const activeItems = getActiveKeyboardShortcuts({
    isPlaying: true,
    isLooping: true,
    isMuted: true,
    showBeatGuide: true,
    visualizerScale: 1.2,
    exportFps: 60,
    hasAudio: true,
    hasCueAtPlayhead: true,
    isShortcutsOpen: true,
  });

  const byId = new Map(activeItems.map((item) => [item.id, item]));
  assert.equal(byId.get('play-pause')?.description, 'Pause playback');
  assert.equal(byId.get('play-pause')?.liveStatus, 'Playing');
  assert.equal(byId.get('play-pause')?.liveTone, 'engaged');

  assert.equal(byId.get('frame-step')?.description, 'Step -1 / +1 video frame (60 fps)');
  assert.equal(byId.get('frame-step')?.liveStatus, '60 fps');

  assert.equal(byId.get('loop')?.liveStatus, 'Loop On');
  assert.equal(byId.get('mute')?.description, 'Unmute audio');
  assert.equal(byId.get('mute')?.liveStatus, 'Muted');
  assert.equal(byId.get('beat-guide')?.liveStatus, 'Visible');
  assert.equal(byId.get('scale-step')?.liveStatus, '120%');
  assert.equal(byId.get('scale-reset')?.isActive, true);
  assert.equal(byId.get('scale-reset')?.liveStatus, 'From 120%');
  assert.equal(byId.get('split-cue')?.isActive, true);
  assert.equal(byId.get('split-cue')?.liveStatus, 'Cue at playhead');
  assert.equal(byId.get('shortcuts')?.description, 'Close Keyboard Shortcuts panel');
  assert.equal(byId.get('close-overlay')?.isActive, true);

  const idleItems = getActiveKeyboardShortcuts({
    ...DEFAULT_ACTIVE_SHORTCUT_CONTEXT,
    hasAudio: false,
  });
  const idleById = new Map(idleItems.map((item) => [item.id, item]));
  assert.equal(idleById.get('play-pause')?.isActive, false);
  assert.equal(idleById.get('play-pause')?.liveStatus, 'No audio');
  assert.equal(idleById.get('scale-reset')?.isActive, false);
  assert.equal(idleById.get('split-cue')?.isActive, false);
});

test('filterKeyboardShortcuts filters by query string and category', () => {
  const items = getActiveKeyboardShortcuts({
    ...DEFAULT_ACTIVE_SHORTCUT_CONTEXT,
    exportFps: 60,
  });

  const fpsMatches = filterKeyboardShortcuts(items, '60 fps');
  assert.deepEqual(
    fpsMatches.map((item) => item.id),
    ['frame-step']
  );

  const stageMatches = filterKeyboardShortcuts(items, '', 'stage');
  assert.deepEqual(
    stageMatches.map((item) => item.id),
    ['beat-guide', 'scale-step', 'scale-reset', 'cinema-mode', 'capture-snapshot', 'remix-look']
  );

  const combined = filterKeyboardShortcuts(items, 'scale', 'stage');
  assert.deepEqual(
    combined.map((item) => item.id),
    ['scale-step', 'scale-reset']
  );

  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'k', ctrlKey: true, target: { tagName: 'BODY' } }),
    { type: 'open-command-palette' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'z', ctrlKey: true, target: { tagName: 'BODY' } }),
    { type: 'undo' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'y', ctrlKey: true, target: { tagName: 'BODY' } }),
    { type: 'redo' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'f', target: { tagName: 'BODY' } }),
    { type: 'toggle-cinema-mode' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'p', target: { tagName: 'BODY' } }),
    { type: 'capture-snapshot' }
  );
  assert.deepEqual(
    resolvePlaybackShortcut({ key: 'r', target: { tagName: 'BODY' } }),
    { type: 'remix-look' }
  );
});

test('clampSeekTime keeps target timestamp within [0, duration]', () => {
  assert.equal(clampSeekTime(2, -5, 20), 0);
  assert.equal(clampSeekTime(18, 5, 20), 20);
  assert.equal(clampSeekTime(7.5, 5, 20), 12.5);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSeekTime,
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
});

test('clampSeekTime keeps target timestamp within [0, duration]', () => {
  assert.equal(clampSeekTime(2, -5, 20), 0);
  assert.equal(clampSeekTime(18, 5, 20), 20);
  assert.equal(clampSeekTime(7.5, 5, 20), 12.5);
});

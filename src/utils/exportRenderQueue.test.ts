import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearCompletedRenderQueueItems,
  createSocialDeliveryBundleQueueItems,
  createVideoRenderQueueItem,
  enqueueRenderQueueItem,
  moveRenderQueueItem,
  removeRenderQueueItem,
  summarizeRenderQueue,
} from './exportRenderQueue';

test('createVideoRenderQueueItem builds oriented dimensions and clean output filename', () => {
  const item = createVideoRenderQueueItem(
    {
      sequenceSlug: 'My Summer Vlog!',
      formatId: 'mp4-hevc',
      orientation: '9:16',
      resolutionId: 'fhd',
      fps: 60,
      bitrateMbps: 22,
      replaceWithStudioAudio: false,
    },
    'test1'
  );
  assert.equal(item.outputFilename, 'my-summer-vlog-9x16-fhd-60fps.mp4');
  assert.equal(item.width, 1080);
  assert.equal(item.height, 1920);
  assert.equal(item.status, 'queued');
});

test('createSocialDeliveryBundleQueueItems creates 16:9, 9:16, and 1:1 queue entries', () => {
  const bundle = createSocialDeliveryBundleQueueItems('Sequence 01');
  assert.equal(bundle.length, 3);
  assert.deepEqual(
    bundle.map((b) => b.orientation),
    ['16:9', '9:16', '1:1']
  );
  assert.equal(bundle[0].width, 3840);
  assert.equal(bundle[1].width, 1080);
  assert.equal(bundle[1].height, 1920);
  assert.equal(bundle[2].width, 1080);
  assert.equal(bundle[2].height, 1080);
});

test('queue mutation helpers enqueue, reorder, remove, clear completed, and summarize', () => {
  const [a, b, c] = createSocialDeliveryBundleQueueItems('Seq');
  let q = enqueueRenderQueueItem([], a);
  q = enqueueRenderQueueItem(q, b);
  q = enqueueRenderQueueItem(q, c);

  q = moveRenderQueueItem(q, c.id, 'up');
  assert.deepEqual(
    q.map((x) => x.id),
    [a.id, c.id, b.id]
  );

  q[0] = { ...q[0], status: 'done', progressPct: 100 };
  const summary = summarizeRenderQueue(q);
  assert.equal(summary.total, 3);
  assert.equal(summary.done, 1);
  assert.equal(summary.queued, 2);

  q = clearCompletedRenderQueueItems(q);
  assert.equal(q.length, 2);

  q = removeRenderQueueItem(q, b.id);
  assert.equal(q.length, 1);
  assert.equal(q[0].id, c.id);
});

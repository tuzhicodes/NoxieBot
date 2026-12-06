import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { Queue } from '../src/utils/music/queue.js';

const queues = new Set();

function createQueue() {
  const queue = new Queue(`test-${process.pid}-${Math.random().toString(36).slice(2)}`);
  queues.add(queue);
  return queue;
}

afterEach(() => {
  for (const queue of queues) queue.delete();
  queues.clear();
});

test('advances, repeats, wraps, and returns to previous tracks', () => {
  const queue = createQueue();
  const tracks = ['a', 'b', 'c'].map(encoded => ({ encoded }));
  queue.addMultiple(tracks);

  assert.equal(queue.current.encoded, 'a');
  assert.equal(queue.length, 2);
  assert.equal(queue.next().encoded, 'b');
  assert.equal(queue.previousTrack().encoded, 'a');

  queue.setLoop('track');
  assert.equal(queue.next().encoded, 'a');
  assert.equal(queue.next(true).encoded, 'b');

  queue.currentIndex = 2;
  queue.setLoop('queue');
  assert.equal(queue.next().encoded, 'a');
});

test('caps additions at 100 tracks and trims played history to make room', () => {
  const queue = createQueue();
  const tracks = Array.from({ length: 100 }, (_, index) => ({ encoded: String(index) }));
  assert.equal(queue.addMultiple(tracks), 100);
  assert.equal(queue.addMultiple([{ encoded: 'overflow' }]), 0);

  queue.currentIndex = 10;
  assert.equal(queue.addMultiple(Array.from({ length: 5 }, (_, index) => ({ encoded: `new-${index}` }))), 5);
  assert.equal(queue.tracks.length, 100);
  assert.equal(queue.currentIndex, 5);
  assert.equal(queue.current.encoded, '10');
});

test('removing history preserves the current track and deleting the current track selects the next', () => {
  const queue = createQueue();
  queue.addMultiple(['a', 'b', 'c'].map(encoded => ({ encoded })));
  queue.currentIndex = 2;

  assert.equal(queue.remove(0), true);
  assert.equal(queue.currentIndex, 1);
  assert.equal(queue.current.encoded, 'c');

  assert.equal(queue.remove(1), true);
  assert.equal(queue.currentIndex, 1);
  assert.equal(queue.current, null);
  assert.equal(queue.remove(1), false);
});

test('persists queue state and clamps a loaded current index', () => {
  const queue = createQueue();
  queue.addMultiple([{ encoded: 'a' }, { encoded: 'b' }]);
  queue.currentIndex = 1;
  queue.setLoop('queue');

  const reloaded = new Queue(queue.guildId);
  queues.add(reloaded);
  assert.equal(reloaded.current.encoded, 'b');
  assert.equal(reloaded.loopMode, 'queue');
  reloaded.currentIndex = 500;
  reloaded.save();

  const clamped = new Queue(queue.guildId);
  queues.add(clamped);
  assert.equal(clamped.currentIndex, 2);
  assert.equal(clamped.current, null);
});

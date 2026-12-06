import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serializeGuild } from '../src/utils/music/serialize.js';

test('serializes work in one guild and keeps guilds independent', async () => {
  const order = [];
  let releaseFirst;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });

  const first = serializeGuild('guild-a', async () => {
    order.push('first-start');
    await firstGate;
    order.push('first-end');
  });
  const second = serializeGuild('guild-a', async () => {
    order.push('second');
  });
  const independent = serializeGuild('guild-b', async () => {
    order.push('other-guild');
  });

  await independent;
  await Promise.resolve();
  assert.deepEqual(order, ['first-start', 'other-guild']);
  releaseFirst();
  await Promise.all([first, second]);
  assert.deepEqual(order, ['first-start', 'other-guild', 'first-end', 'second']);
});

test('continues a guild queue after a task rejects', async () => {
  const failed = serializeGuild('guild-error', async () => { throw new Error('expected failure'); });
  const next = serializeGuild('guild-error', async () => 'continued');

  await assert.rejects(failed, /expected failure/);
  assert.equal(await next, 'continued');
});

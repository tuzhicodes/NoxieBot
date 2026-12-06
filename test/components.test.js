import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { MessageFlags } from 'discord.js';
import emojiManager from '../src/utils/system/emoji.js';
import { systemMessages } from '../src/utils/system/message.js';
import { buildNowPlaying, buildQueueCard, buildStoppedCard } from '../src/utils/music/nowPlaying.js';

function listJavaScriptFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const entryPath = path.join(directory, entry.name);
    return entry.isDirectory() ? listJavaScriptFiles(entryPath) : entry.name.endsWith('.js') ? [entryPath] : [];
  });
}

test('all command modules load and slash command names are unique', async () => {
  const commands = await Promise.all(listJavaScriptFiles(path.resolve('src/commands')).map(async file => {
    const module = await import(`${pathToFileURL(file).href}?test=${Date.now()}-${Math.random()}`);
    return module.default;
  }));
  const names = new Set();

  for (const command of commands) {
    assert.ok(command?.name, `Missing command name in ${command}`);
    if (!command.slashData) continue;
    const json = command.slashData.toJSON();
    assert.ok(!names.has(json.name), `Duplicate slash command: ${json.name}`);
    names.add(json.name);
  }
});

test('prefix Lavalink setup does not expose node passwords in chat', async () => {
  const module = await import('../src/commands/music/lavalink.js');
  const response = await module.default.execute(
    ['add', 'node', 'localhost', '2333', 'do-not-post-this'],
    { message: { guild: { id: 'guild-test' }, author: { id: 'owner-test' } } },
  );
  const serialized = JSON.stringify(response.components.map(component => component.toJSON()));

  assert.match(serialized, /slash command/);
  assert.doesNotMatch(serialized, /do-not-post-this/);
});

test('help command renders command lists and optional command details', async () => {
  const command = (await import('../src/commands/help.js')).default;
  const ping = { name: 'ping', description: 'Check latency' };
  const commands = new Map([['ping', ping], ['p', ping]]);
  const list = command.execute([], { commands });
  const detail = command.execute(['p'], { commands });

  assert.doesNotThrow(() => list.components[0].toJSON());
  assert.doesNotThrow(() => detail.components[0].toJSON());
  assert.match(JSON.stringify(detail.components[0].toJSON()), /Check latency/);
});

test('system messages and music cards serialize as Components V2 payloads', () => {
  const track = {
    info: {
      title: 'A track '.repeat(100),
      author: 'An artist '.repeat(50),
      duration: 120000,
      uri: `https://example.com/${'long-path/'.repeat(250)}`,
      artworkUrl: 'https://example.com/artwork.png',
    },
  };
  const player = {
    guildId: 'guild-test',
    playing: true,
    paused: false,
    loop: 'none',
    queue: {
      current: track,
      currentIndex: 0,
      tracks: [track, { info: { title: 'Next', requesterTag: 'Listener' } }],
      length: 1,
      *[Symbol.iterator]() { yield this.tracks[1]; },
    },
  };
  const payloads = [
    systemMessages.success('Saved'),
    systemMessages.error('Failed'),
    systemMessages.warn('Careful'),
    systemMessages.cooldown(Math.ceil(Date.now() / 1000) + 5),
    buildNowPlaying(player),
    buildQueueCard(player, 1),
    buildStoppedCard(player.guildId),
  ];

  for (const payload of payloads) {
    assert.ok(payload.flags & MessageFlags.IsComponentsV2);
    assert.ok(payload.components.length > 0);
    for (const component of payload.components) assert.doesNotThrow(() => component.toJSON());
  }
  assert.ok(emojiManager.get('main', 'tick'));
});

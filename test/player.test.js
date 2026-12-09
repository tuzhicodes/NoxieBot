import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';

test('music player state and Lavalink node config behave consistently', async () => {
  const projectRoot = process.cwd();
  const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'noxie-player-'));
  let playerModule;
  try {
    process.chdir(temporaryRoot);
    playerModule = await import(`${pathToFileURL(path.join(projectRoot, 'src/utils/music/player.js')).href}?test=${Date.now()}`);
  } finally {
    process.chdir(projectRoot);
  }

  const { MusicPlayer, addNode, getNodesConfig, getMaxNodes, removeNode } = playerModule;
  const guildId = `test-${process.pid}-${Date.now()}`;
  const connection = { state: 1, channelId: 'voice-a', sendVoiceUpdate() {} };
  const node = { manager: { connections: new Map([[guildId, connection]]) } };
  const shoukaku = Object.assign(new EventEmitter(), {
    node,
    playTrack: async () => {},
    setGlobalVolume: async volume => { shoukaku.globalVolume = volume; },
    setPaused: async () => {},
    stopTrack: async () => {},
    destroy: async () => {},
  });
  const musicPlayer = new MusicPlayer(shoukaku, guildId, 'voice-a', 'text-a', null);

  try {
    assert.equal(musicPlayer.setVoiceChannel('voice-b'), true);
    assert.equal(musicPlayer.voiceId, 'voice-b');
    connection.state = 0;
    assert.equal(musicPlayer.setVoiceChannel('voice-c'), false);
    assert.equal(musicPlayer.voiceId, 'voice-b');
    connection.state = 1;
    connection.sendVoiceUpdate = () => { throw new Error('voice update failed'); };
    assert.equal(musicPlayer.setVoiceChannel('voice-c'), false);
    assert.equal(connection.channelId, 'voice-b');
    assert.equal(musicPlayer.voiceId, 'voice-b');

    await musicPlayer.play({ encoded: 'track-a' });
    assert.equal(musicPlayer.playing, true);
    shoukaku.emit('end', { reason: 'replaced' });
    assert.equal(musicPlayer.playing, true);
    shoukaku.emit('end', { reason: 'finished' });
    assert.equal(musicPlayer.playing, false);
    await musicPlayer.setVolume(35);
    const expectedVolume = Math.round(Math.pow(35 / 100, 0.8) * 1000);
    assert.equal(shoukaku.globalVolume, expectedVolume);
    assert.equal(musicPlayer.queue.volume, 35);
    await assert.rejects(musicPlayer.setVolume(101), /between 0 and 100/);
    const savedQueue = JSON.parse(fs.readFileSync(path.join(temporaryRoot, 'config/data/raw', `${guildId}.json`), 'utf8'));
    assert.equal(savedQueue.volume, 35);

    for (let index = 0; index < getMaxNodes(); index++) {
      getNodesConfig().push({ name: `node-${index}`, host: 'localhost', port: 2333, password: 'test' });
    }
    await assert.rejects(addNode({ name: 'overflow', host: 'localhost', port: 2333, password: 'test' }), /Maximum/);
    getNodesConfig().length = 0;
    await addNode({ name: 'node-0', host: 'localhost', port: 2333, password: 'test' });
    await addNode({ name: 'node-0', host: '127.0.0.1', port: 2444, password: 'updated' });
    assert.equal(getNodesConfig().length, 1);
    assert.equal(getNodesConfig()[0].host, '127.0.0.1');
    const persisted = JSON.parse(fs.readFileSync(path.join(temporaryRoot, 'config/data/lavalink.json'), 'utf8'));
    assert.equal(persisted.nodes.length, 1);
    assert.equal(persisted.nodes[0].password, 'updated');
    assert.equal(await removeNode('node-0'), true);
    assert.equal(await removeNode('missing'), false);
    assert.equal(getNodesConfig().length, 0);
  } finally {
    musicPlayer.queue.delete();
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

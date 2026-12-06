import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { EmojiManager } from '../src/utils/system/emoji.js';

test('reloads emoji config after an atomic file replacement', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'noxie-emoji-'));
  const filePath = path.join(directory, 'emoji.json');
  const replacementPath = path.join(directory, 'emoji.tmp');
  const manager = new EmojiManager(filePath);
  fs.writeFileSync(filePath, JSON.stringify({ main: { tick: 'old' } }));
  assert.equal(manager.load(), true);

  try {
    const changed = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Emoji file change was not detected')), 2000);
      manager.watch(values => {
        clearTimeout(timeout);
        resolve(values);
      });
    });
    fs.writeFileSync(replacementPath, JSON.stringify({ main: { tick: 'new' } }));
    fs.renameSync(replacementPath, filePath);
    const emojis = await changed;
    assert.equal(emojis.main.tick, 'new');
  } finally {
    manager.stopWatching();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

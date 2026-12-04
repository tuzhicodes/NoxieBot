import fs from 'fs';
import path from 'path';

class EmojiManager {
  constructor() {
    this.filePath = path.join(process.cwd(), 'config', 'emoji.json');
    this.emojis = {};
    this.watcher = null;
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const content = fs.readFileSync(this.filePath, 'utf8');
        this.emojis = JSON.parse(content);
        return true;
      }
    } catch (e) {
      console.error('Failed to load emojis:', e.message);
    }
    return false;
  }

  get(category, key) {
    return this.emojis?.[category]?.[key] || '';
  }

  getCategory(category) {
    return this.emojis?.[category] || {};
  }

  colour(key = 'main', fallback = '00FFFF') {
    const raw = this.emojis?.colour?.[key] || fallback;
    const parsed = parseInt(raw, 16);
    if (!Number.isNaN(parsed)) return parsed;
    const alt = parseInt(fallback, 16);
    return Number.isNaN(alt) ? 0x00FFFF : alt;
  }

  getAll() {
    return this.emojis;
  }

  reload() {
    return this.load();
  }

  watch(callback) {
    if (this.watcher) this.watcher.close();
    if (!fs.existsSync(this.filePath)) return;
    let debounceTimer = null;
    this.watcher = fs.watch(this.filePath, (eventType) => {
      if (eventType === 'change') {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          const loaded = this.load();
          if (loaded && callback) callback(this.emojis);
        }, 100);
        debounceTimer.unref?.();
      }
    });
    this.watcher.unref?.();
  }

  stopWatching() {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }
}

const emojiManager = new EmojiManager();
emojiManager.load();

export default emojiManager;
export { EmojiManager };
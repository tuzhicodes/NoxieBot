import fs from 'fs';
import path from 'path';

class EmojiManager {
  constructor(filePath = path.join(process.cwd(), 'config', 'emoji.json')) {
    this.filePath = filePath;
    this.emojis = {};
    this.watcher = null;
    this.debounceTimer = null;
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
    this.stopWatching();
    const directory = path.dirname(this.filePath);
    const filename = path.basename(this.filePath);
    if (!fs.existsSync(directory)) return;

    try {
      this.watcher = fs.watch(directory, (_eventType, changedFile) => {
        if (changedFile && changedFile.toString() !== filename) return;
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
          this.debounceTimer = null;
          const loaded = this.load();
          if (loaded && callback) callback(this.emojis);
        }, 100);
        this.debounceTimer.unref?.();
      });
      this.watcher.on('error', (error) => {
        console.error('Emoji watcher error:', error.message);
      });
      this.watcher.unref?.();
    } catch (error) {
      this.watcher = null;
      console.error('Failed to watch emoji config:', error.message);
    }
  }

  stopWatching() {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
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

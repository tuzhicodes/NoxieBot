import fs from 'fs';
import path from 'path';

const QUEUE_DIR = path.resolve('config/data/raw');
const MAX_QUEUE_SIZE = 100;

if (!fs.existsSync(QUEUE_DIR)) {
  fs.mkdirSync(QUEUE_DIR, { recursive: true });
}

export class Queue {
  constructor(guildId) {
    this.guildId = guildId;
    this.filePath = path.join(QUEUE_DIR, `${guildId}.json`);
    this.tracks = [];
    this.previous = [];
    this.currentIndex = 0;
    this.loopMode = 'none';
    this.volume = 100;
    this.filters = {};
    this.nowPlayingMessageId = null;
    this.nowPlayingChannelId = null;
    this.lastUpdated = Date.now();
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const data = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        this.tracks = Array.isArray(data.tracks) ? data.tracks : [];
        this.previous = Array.isArray(data.previous) ? data.previous : [];
        this.loopMode = ['none', 'track', 'queue'].includes(data.loopMode) ? data.loopMode : 'none';
        const idx = Number.isInteger(data.currentIndex) ? data.currentIndex : 0;
        this.currentIndex = Math.min(Math.max(0, idx), this.tracks.length);
        this.volume = typeof data.volume === 'number' && Number.isFinite(data.volume)
          ? Math.min(100, Math.max(0, Math.round(data.volume)))
          : 100;
        this.filters = typeof data.filters === 'object' && data.filters !== null ? data.filters : {};
        this.nowPlayingMessageId = data.nowPlayingMessageId || null;
        this.nowPlayingChannelId = data.nowPlayingChannelId || null;
        this.lastUpdated = data.lastUpdated || Date.now();
      }
    } catch (e) {
      console.error(`[Queue] Failed to load queue for ${this.guildId}:`, e.message);
    }
  }

  save() {
    try {
      const data = {
        tracks: this.tracks,
        previous: this.previous,
        currentIndex: this.currentIndex,
        loopMode: this.loopMode,
        volume: this.volume,
        filters: this.filters,
        nowPlayingMessageId: this.nowPlayingMessageId,
        nowPlayingChannelId: this.nowPlayingChannelId,
        lastUpdated: Date.now(),
      };
      fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2));
    } catch (e) {
      console.error(`[Queue] Failed to save queue for ${this.guildId}:`, e.message);
    }
  }

  delete() {
    try {
      if (fs.existsSync(this.filePath)) {
        fs.unlinkSync(this.filePath);
      }
    } catch (e) {
      console.error(`[Queue] Failed to delete queue for ${this.guildId}:`, e.message);
    }
  }

  trimHistory(needed = 1) {
    if (this.loopMode === 'queue' || this.currentIndex <= 0) return;
    const free = MAX_QUEUE_SIZE - this.tracks.length;
    if (free >= needed) return;
    const toRemove = Math.min(this.currentIndex, needed - free);
    if (toRemove > 0) {
      this.tracks.splice(0, toRemove);
      this.currentIndex -= toRemove;
    }
  }

  add(track) {
    this.trimHistory(1);
    if (this.tracks.length >= MAX_QUEUE_SIZE) {
      throw new Error(`Queue is full (max ${MAX_QUEUE_SIZE} tracks)`);
    }
    this.tracks.push(track);
    this.save();
    return this.tracks.length - 1;
  }

  addMultiple(tracks) {
    if (!Array.isArray(tracks) || tracks.length === 0) return 0;
    this.trimHistory(tracks.length);
    const available = Math.max(0, MAX_QUEUE_SIZE - this.tracks.length);
    const toAdd = tracks.slice(0, available);
    if (toAdd.length === 0) return 0;
    this.tracks.push(...toAdd);
    this.save();
    return toAdd.length;
  }

  next(forceSkip = false) {
    if (this.tracks.length === 0) return null;

    if (this.loopMode === 'track' && !forceSkip) {
      return this.tracks[this.currentIndex] || null;
    }

    const currentTrack = this.tracks[this.currentIndex];
    if (currentTrack) {
      this.previous.unshift(currentTrack);
      if (this.previous.length > 5) {
        this.previous.length = 5;
      }
    }

    this.currentIndex++;

    if (this.currentIndex >= this.tracks.length) {
      if (this.loopMode === 'queue') {
        this.currentIndex = 0;
      } else {
        this.currentIndex = this.tracks.length;
        this.save();
        return null;
      }
    }

    this.save();
    return this.tracks[this.currentIndex] || null;
  }

  previousTrack() {
    if (this.tracks.length === 0) return null;

    if (this.currentIndex > 0) {
      this.currentIndex--;
    } else if (this.loopMode === 'queue') {
      this.currentIndex = this.tracks.length - 1;
    } else {
      return null;
    }

    this.save();
    return this.tracks[this.currentIndex] || null;
  }

  remove(index) {
    if (index < 0 || index >= this.tracks.length) return false;

    this.tracks.splice(index, 1);

    if (index < this.currentIndex) {
      this.currentIndex--;
    } else if (this.currentIndex >= this.tracks.length) {
      this.currentIndex = this.tracks.length;
    }

    this.save();
    return true;
  }

  clear() {
    this.tracks = [];
    this.previous = [];
    this.currentIndex = 0;
    this.save();
  }

  shuffle() {
    if (this.tracks.length <= 1 || this.currentIndex >= this.tracks.length - 1) return;

    const upcoming = this.tracks.slice(this.currentIndex + 1);
    for (let i = upcoming.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
    }
    this.tracks = [...this.tracks.slice(0, this.currentIndex + 1), ...upcoming];
    this.save();
  }

  setLoop(mode) {
    if (['none', 'track', 'queue'].includes(mode)) {
      this.loopMode = mode;
      this.save();
      return true;
    }
    return false;
  }

  getCurrent() {
    return this.tracks[this.currentIndex] || null;
  }

  get current() {
    return this.tracks[this.currentIndex] || null;
  }

  get length() {
    if (this.currentIndex >= this.tracks.length) return 0;
    return Math.max(0, this.tracks.length - this.currentIndex - 1);
  }

  [Symbol.iterator]() {
    return this.tracks.slice(this.currentIndex + 1)[Symbol.iterator]();
  }

  getUpcoming(limit = 10) {
    return this.tracks.slice(this.currentIndex + 1, this.currentIndex + 1 + limit);
  }

  getPage(page = 1, perPage = 10) {
    const start = (page - 1) * perPage;
    const end = start + perPage;
    return this.tracks.slice(start, end);
  }

  getTotalPages(perPage = 10) {
    return Math.ceil(this.tracks.length / perPage);
  }

  setNowPlayingMessage(messageId, channelId) {
    this.nowPlayingMessageId = messageId;
    this.nowPlayingChannelId = channelId;
    this.save();
  }

  clearNowPlayingMessage() {
    this.nowPlayingMessageId = null;
    this.nowPlayingChannelId = null;
    this.save();
  }
}

const queues = new Map();

export function getQueue(guildId) {
  if (!queues.has(guildId)) {
    queues.set(guildId, new Queue(guildId));
  }
  return queues.get(guildId);
}

export function deleteQueue(guildId) {
  const queue = queues.get(guildId);
  if (queue) {
    queue.delete();
    queues.delete(guildId);
  }
}

export function getAllQueues() {
  return queues;
}

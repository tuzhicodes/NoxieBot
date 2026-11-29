import fs from 'fs';
import path from 'path';

const QUEUE_DIR = path.resolve('config/data/music');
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
    this.nowPlayingMessageId = null;
    this.nowPlayingChannelId = null;
    this.lastUpdated = Date.now();
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const data = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        this.tracks = data.tracks || [];
        this.previous = data.previous || [];
        this.currentIndex = data.currentIndex || 0;
        this.loopMode = data.loopMode || 'none';
        this.volume = data.volume || 100;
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

  add(track) {
    if (this.tracks.length >= MAX_QUEUE_SIZE) {
      throw new Error(`Queue is full (max ${MAX_QUEUE_SIZE} tracks)`);
    }
    this.tracks.push(track);
    this.save();
    return this.tracks.length - 1;
  }

  addMultiple(tracks) {
    const available = MAX_QUEUE_SIZE - this.tracks.length;
    const toAdd = tracks.slice(0, available);
    this.tracks.push(...toAdd);
    this.save();
    return toAdd.length;
  }

  next() {
    if (this.tracks.length === 0) return null;

    if (this.loopMode === 'track') {
      return this.tracks[this.currentIndex];
    }

    const currentTrack = this.tracks[this.currentIndex];
    if (currentTrack) {
      this.previous.unshift(currentTrack);
    }

    this.currentIndex++;

    if (this.currentIndex >= this.tracks.length) {
      if (this.loopMode === 'queue') {
        this.currentIndex = 0;
      } else {
        this.currentIndex = this.tracks.length - 1;
        return null;
      }
    }

    this.save();
    return this.tracks[this.currentIndex];
  }

  previous() {
    if (this.tracks.length === 0) return null;

    if (this.currentIndex > 0) {
      this.currentIndex--;
    } else if (this.loopMode === 'queue') {
      this.currentIndex = this.tracks.length - 1;
    }

    this.save();
    return this.tracks[this.currentIndex];
  }

  remove(index) {
    if (index < 0 || index >= this.tracks.length) return false;

    this.tracks.splice(index, 1);

    if (this.currentIndex >= this.tracks.length) {
      this.currentIndex = Math.max(0, this.tracks.length - 1);
    } else if (index < this.currentIndex) {
      this.currentIndex--;
    }

    this.save();
    return true;
  }

  clear() {
    this.tracks = [];
    this.currentIndex = 0;
    this.save();
  }

  shuffle() {
    if (this.tracks.length <= 1) return;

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
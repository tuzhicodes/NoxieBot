import { Shoukaku, Connectors } from 'shoukaku';
import { Routes } from 'discord.js';
import fs from 'fs';
import path from 'path';
import { attachMusicEvents } from './events.js';
import { getQueue, deleteQueue } from './queue.js';
import { deleteNowPlayingMessage } from './nowPlaying.js';
import emojiManager from '../system/emoji.js';

const LAVALINK_CONFIG_FILE = path.resolve('config/data/lavalink.json');
const MAX_NODES = 5;

let shoukakuClient = null;
let initPromise = null;
let initError = null;
let nodesConfig = [];
let boundClient = null;
const musicPlayers = new Map();
const nodeErrorCounts = new Map();
const nodeErrorTimestamps = new Map();
const activeVoiceStatuses = new Map();
const ERROR_LOG_COOLDOWN_MS = 30000;

function loadNodesConfig() {
  try {
    if (fs.existsSync(LAVALINK_CONFIG_FILE)) {
      const data = JSON.parse(fs.readFileSync(LAVALINK_CONFIG_FILE, 'utf8'));
      nodesConfig = Array.isArray(data.nodes) ? data.nodes : [];
    }
  } catch (e) {
    console.error('[Lavalink] Failed to load config:', e.message);
    nodesConfig = [];
  }
}

function saveNodesConfig() {
  try {
    const dir = path.dirname(LAVALINK_CONFIG_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(LAVALINK_CONFIG_FILE, JSON.stringify({ nodes: nodesConfig }, null, 2));
    return true;
  } catch (e) {
    console.error('[Lavalink] Failed to save config:', e.message);
    return false;
  }
}

function buildNodeOptions(config) {
  return {
    name: config.name,
    url: `${config.host}:${config.port}`,
    auth: config.password,
    secure: !!config.secure,
  };
}

function buildNodesFromConfig() {
  return nodesConfig.map(buildNodeOptions);
}

loadNodesConfig();

class MusicPlayer {
  constructor(shoukakuPlayer, guildId, voiceId, textId, client) {
    this.shoukaku = shoukakuPlayer;
    this.guildId = guildId;
    this.voiceId = voiceId;
    this.textId = textId;
    this.client = client;
    this.playing = false;
    this.paused = false;
    this.data = new Map();
    this.node = shoukakuPlayer.node;
    this.queue = getQueue(guildId);
    this.loop = this.queue.loopMode || 'none';

    shoukakuPlayer.on('start', () => {
      this.playing = true;
      this.paused = false;
    });
    shoukakuPlayer.on('end', (data) => {
      if (data?.reason !== 'replaced') {
        this.playing = false;
      }
    });
  }

  async play(track, options = {}) {
    const encoded = track?.track || track?.encoded;
    if (!encoded) throw new Error('Invalid track data');
    this.playing = true;
    this.paused = false;
    
    const qualityFilters = this.queue.filters || {};
    const filters = {};
    
    if (qualityFilters.equalizer) {
      filters.equalizer = qualityFilters.equalizer;
    }
    
    if (qualityFilters.bassboost) {
      filters.equalizer = [
        { band: 0, gain: 0.2 },
        { band: 1, gain: 0.15 },
        { band: 2, gain: 0.1 },
      ];
    }
    
    if (qualityFilters.audio8d) {
      filters.rotation = { rotationHz: 0.2 };
    }
    
    if (qualityFilters.enhance || qualityFilters.nightcore || qualityFilters.vaporwave) {
      const timescale = {};
      if (qualityFilters.nightcore) {
        timescale.speed = 1.2;
        timescale.pitch = 1.2;
        timescale.rate = 1;
      } else if (qualityFilters.vaporwave) {
        timescale.speed = 0.8;
        timescale.pitch = 0.8;
        timescale.rate = 1;
      }
      if (Object.keys(timescale).length > 0) {
        filters.timescale = timescale;
      }
    }
    
    try {
      await this.shoukaku.playTrack({ track: { encoded }, ...options });
      
      if (Object.keys(filters).length > 0) {
        await this.shoukaku.setFilters(filters).catch(() => {});
      }
    } catch (e) {
      this.playing = false;
      throw e;
    }
  }

  setVoiceChannel(voiceId) {
    const connection = this.shoukaku.node.manager.connections.get(this.guildId);
    if (!connection || connection.state !== 1) return false;

    const previousChannelId = connection.channelId;
    try {
      connection.channelId = voiceId;
      connection.sendVoiceUpdate();
      this.voiceId = voiceId;
      return true;
    } catch {
      connection.channelId = previousChannelId;
      return false;
    }
  }

  async pause(paused) {
    await this.shoukaku.setPaused(paused);
    this.paused = paused;
    this.playing = !paused;
  }

  async setVolume(volume) {
    if (!Number.isInteger(volume) || volume < 0 || volume > 100) {
      throw new RangeError('Volume must be between 0 and 100');
    }
    const scaledVolume = Math.round(Math.pow(volume / 100, 0.8) * 1000);
    await this.shoukaku.setGlobalVolume(scaledVolume);
    this.queue.volume = volume;
    this.queue.save();
  }

  async setFilter(filterName, enabled = true) {
    if (!this.queue.filters) {
      this.queue.filters = {};
    }
    
    if (enabled) {
      this.queue.filters[filterName] = true;
    } else {
      delete this.queue.filters[filterName];
    }
    
    this.queue.save();
    
    if (this.playing || this.paused) {
      const current = this.queue.getCurrent();
      if (current) {
        const position = this.position;
        await this.play(current, { position });
      }
    }
  }

  async resetFilters() {
    this.queue.filters = {};
    this.queue.save();
    await this.shoukaku.setFilters({}).catch(() => {});
  }

  skip(forceSkip = true) {
    if (forceSkip) {
      this.data.set('forceSkip', true);
    }
    return this.shoukaku.stopTrack();
  }

  async destroy() {
    this.playing = false;
    this.paused = false;
    return this.shoukaku.destroy();
  }

  setLoop(loop) {
    this.loop = loop;
    this.queue.setLoop(loop);
  }

  get position() {
    return this.shoukaku?.position ?? 0;
  }
}

export function initPlayer(client) {
  if (shoukakuClient) return shoukakuClient;
  if (initPromise) return initPromise;
  if (initError) return Promise.reject(initError);

  boundClient = client;
  initPromise = (async () => {
    const nodes = buildNodesFromConfig();
    const connector = new Connectors.DiscordJS(client);

    const options = {
      resume: true,
      resumeTimeout: 60,
      reconnectTries: 5,
      reconnectInterval: 5,
      moveOnDisconnect: true,
    };

    try {
      shoukakuClient = new Shoukaku(connector, nodes, options);
    } catch (e) {
      initError = e;
      shoukakuClient = null;
      throw e;
    }

    if (client.isReady()) {
      try {
        connector.ready(nodes);
      } catch (e) {
        console.error('[Lavalink] Node init error:', e.message);
      }
    }

    shoukakuClient.on('ready', (name) => {
      console.log(`[Lavalink] Node ${name} connected`);
      nodeErrorCounts.delete(name);
      nodeErrorTimestamps.delete(name);
    });

    shoukakuClient.on('error', (name, error) => {
      const count = (nodeErrorCounts.get(name) || 0) + 1;
      nodeErrorCounts.set(name, count);
      const now = Date.now();
      const lastLogged = nodeErrorTimestamps.get(name) || 0;
      if (now - lastLogged >= ERROR_LOG_COOLDOWN_MS) {
        nodeErrorTimestamps.set(name, now);
        console.error(`[Lavalink] Node ${name} error (${count}):`, error.message);
      }
    });

    shoukakuClient.on('close', (name, code, reason) => {
      console.log(`[Lavalink] Node ${name} closed: ${code} - ${reason}`);
    });

    return shoukakuClient;
  })();

  return initPromise;
}

export function getPlayer() {
  return shoukakuClient;
}

export function getConnectedNodeCount() {
  if (!shoukakuClient?.nodes) return 0;
  let count = 0;
  for (const node of shoukakuClient.nodes.values()) {
    if (node.state === 1) count++;
  }
  return count;
}

export async function waitForNode(timeoutMs = 10000) {
  if (getConnectedNodeCount() > 0) return true;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 500));
    if (getConnectedNodeCount() > 0) return true;
  }
  return false;
}

export async function ensurePlayer(client) {
  if (shoukakuClient) return shoukakuClient;
  if (initPromise) return initPromise;
  return initPlayer(client);
}

function applyNodeToLive(nodeOptions) {
  if (!shoukakuClient) return;
  if (shoukakuClient.nodes.has(nodeOptions.name)) {
    try {
      shoukakuClient.removeNode(nodeOptions.name);
    } catch {}
  }
  shoukakuClient.addNode(nodeOptions);
}

export async function reconnectPlayer(client) {
  if (!shoukakuClient) {
    initError = null;
    initPromise = null;
    return initPlayer(client || boundClient);
  }
  for (const name of [...shoukakuClient.nodes.keys()]) {
    try {
      shoukakuClient.removeNode(name);
    } catch {}
  }
  for (const node of buildNodesFromConfig()) {
    shoukakuClient.addNode(node);
  }
  return shoukakuClient;
}

export async function addNode(config) {
  const existing = nodesConfig.findIndex(n => n.name === config.name);
  if (existing < 0 && nodesConfig.length >= MAX_NODES) {
    throw new Error(`Maximum ${MAX_NODES} Lavalink nodes allowed`);
  }
  const previous = existing >= 0 ? nodesConfig[existing] : null;
  if (existing >= 0) {
    nodesConfig[existing] = config;
  } else {
    nodesConfig.push(config);
  }
  if (!saveNodesConfig()) {
    if (existing >= 0) nodesConfig[existing] = previous;
    else nodesConfig.pop();
    throw new Error('Could not save Lavalink node configuration');
  }
  applyNodeToLive(buildNodeOptions(config));
  return nodesConfig;
}

export async function removeNode(name) {
  const index = nodesConfig.findIndex(n => n.name === name);
  if (index < 0) return false;
  const [removed] = nodesConfig.splice(index, 1);
  if (!saveNodesConfig()) {
    nodesConfig.splice(index, 0, removed);
    throw new Error('Could not save Lavalink node configuration');
  }
  if (shoukakuClient?.nodes?.has(name)) {
    try {
      shoukakuClient.removeNode(name);
    } catch {}
  }
  return true;
}

export function getNodesConfig() {
  return nodesConfig;
}

export function getMaxNodes() {
  return MAX_NODES;
}

export function getNodeErrorCount(name) {
  return nodeErrorCounts.get(name) || 0;
}

export async function createPlayer(guildId, voiceId, textId, client) {
  if (!shoukakuClient) throw new Error('Lavalink not initialized');
  if (shoukakuClient.connections.has(guildId) && !musicPlayers.has(guildId)) {
    await shoukakuClient.leaveVoiceChannel(guildId).catch(() => {});
  }
  const shardId = client?.guilds?.cache?.get(guildId)?.shardId ?? 0;
  const shoukakuPlayer = await shoukakuClient.joinVoiceChannel({
    guildId,
    channelId: voiceId,
    shardId,
    deaf: true,
  });
  const musicPlayer = new MusicPlayer(shoukakuPlayer, guildId, voiceId, textId, client);
  try {
    const volume = musicPlayer.queue.volume;
    const scaledVolume = Math.round(Math.pow(volume / 100, 0.8) * 1000);
    await musicPlayer.shoukaku.setGlobalVolume(scaledVolume);
    
    const filters = musicPlayer.queue.filters || {};
    if (Object.keys(filters).length > 0) {
      const filterConfig = {};
      
      if (filters.bassboost) {
        filterConfig.equalizer = [
          { band: 0, gain: 0.2 },
          { band: 1, gain: 0.15 },
          { band: 2, gain: 0.1 },
        ];
      }
      
      if (filters.audio8d) {
        filterConfig.rotation = { rotationHz: 0.2 };
      }
      
      if (filters.nightcore) {
        filterConfig.timescale = { speed: 1.2, pitch: 1.2, rate: 1 };
      } else if (filters.vaporwave) {
        filterConfig.timescale = { speed: 0.8, pitch: 0.8, rate: 1 };
      }
      
      if (Object.keys(filterConfig).length > 0) {
        await shoukakuPlayer.setFilters(filterConfig).catch(() => {});
      }
    }
  } catch (error) {
    await shoukakuPlayer.destroy().catch(() => {});
    await shoukakuClient.leaveVoiceChannel(guildId).catch(() => {});
    throw error;
  }
  attachMusicEvents(musicPlayer, client);
  musicPlayers.set(guildId, musicPlayer);
  return musicPlayer;
}

export function getMusicPlayer(guildId) {
  return musicPlayers.get(guildId);
}

export async function destroyPlayer(guildId, options = {}) {
  if (!shoukakuClient) return;
  const musicPlayer = musicPlayers.get(guildId);
  const playerClient = musicPlayer?.client ?? boundClient;
  const voiceId = musicPlayer?.voiceId ?? null;
  if (musicPlayer) {
    if (musicPlayer.data.get('destroying')) return;
    musicPlayer.data.set('destroying', true);
    try {
      const leaveTimer = musicPlayer.data.get('leaveTimer');
      if (leaveTimer) clearTimeout(leaveTimer);
      const npUpdateTimer = musicPlayer.data.get('npUpdateTimer');
      if (npUpdateTimer) clearTimeout(npUpdateTimer);
      if (!options.keepStoppedCard) {
        await deleteNowPlayingMessage(musicPlayer, playerClient).catch(() => {});
      }
      await musicPlayer.destroy();
    } catch {}
    musicPlayers.delete(guildId);
  }
  await setVoiceStatus(playerClient, guildId, voiceId, null, false);
  try {
    await shoukakuClient.leaveVoiceChannel(guildId);
  } catch {}
  if (musicPlayer) musicPlayer.data.clear();
  try {
    deleteQueue(guildId);
  } catch {}
}

export async function destroyAllPlayers() {
  const guildIds = [...musicPlayers.keys()];
  await Promise.allSettled(guildIds.map((id) => destroyPlayer(id)));
}

export async function setVoiceStatus(client, guildId, voiceId, title, playing, paused = false) {
  try {
    const c = client ?? boundClient;
    if (!c?.rest || !guildId) return;

    const prevChannelId = activeVoiceStatuses.get(guildId);

    if (playing && title && voiceId) {
      if (prevChannelId && prevChannelId !== voiceId) {
        await c.rest.put(Routes.channelVoiceStatus(prevChannelId), { body: { status: '' } }).catch(() => {});
      }
      const emoji = paused
        ? (emojiManager.get('music', 'pause') || '⏸️')
        : (emojiManager.get('music', 'status') || '🎵');
      const prefix = paused ? `${emoji} Paused: ` : `${emoji} `;
      const maxLen = Math.max(20, 480 - prefix.length);
      const shortTitle = title.length > maxLen ? `${title.slice(0, maxLen - 3)}...` : title;
      activeVoiceStatuses.set(guildId, voiceId);
      await c.rest.put(Routes.channelVoiceStatus(voiceId), { body: { status: `${prefix}${shortTitle}` } }).catch(() => {});
    } else {
      const targetId = voiceId || prevChannelId;
      activeVoiceStatuses.delete(guildId);
      if (targetId) {
        await c.rest.put(Routes.channelVoiceStatus(targetId), { body: { status: '' } }).catch(() => {});
      }
    }
  } catch {}
}

export { MusicPlayer };

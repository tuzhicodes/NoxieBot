import { Shoukaku, Connectors } from 'shoukaku';
import fs from 'fs';
import path from 'path';
import { attachMusicEvents } from './events.js';
import { getQueue, deleteQueue } from './queue.js';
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
const playingGuilds = new Set();
const ERROR_LOG_COOLDOWN_MS = 30000;

function loadNodesConfig() {
  try {
    if (fs.existsSync(LAVALINK_CONFIG_FILE)) {
      const data = JSON.parse(fs.readFileSync(LAVALINK_CONFIG_FILE, 'utf8'));
      nodesConfig = data.nodes || [];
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
  } catch (e) {
    console.error('[Lavalink] Failed to save config:', e.message);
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
    shoukakuPlayer.on('end', () => {
      this.playing = false;
    });
    shoukakuPlayer.on('paused', (paused) => {
      this.paused = paused;
      this.playing = !paused;
    });
  }

  async play(track, options = {}) {
    const encoded = track.track || track.encoded;
    await this.shoukaku.playTrack({ track: { encoded }, ...options });
    this.playing = true;
    this.paused = false;
  }

  setVoiceChannel(voiceId) {
    this.voiceId = voiceId;
    const connection = this.shoukaku.node.manager.connections.get(this.guildId);
    if (connection) {
      connection.channelId = voiceId;
      connection.sendVoiceUpdate();
    }
  }

  pause(paused) {
    this.paused = paused;
    this.playing = !paused;
    return this.shoukaku.setPaused(paused);
  }

  skip() {
    return this.shoukaku.stopTrack();
  }

  async destroy() {
    this.playing = false;
    return this.shoukaku.destroy();
  }

  setLoop(loop) {
    this.loop = loop;
    this.queue.setLoop(loop);
  }

  get position() {
    return this.shoukaku?.position ?? 0;
  }

  getPrevious(remove = false) {
    if (!this.queue.previous) return null;
    return remove ? this.queue.previous.shift() : this.queue.previous[0];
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
      send: (guildId, payload) => {
        try {
          const guild = client.guilds.cache.get(guildId);
          if (guild?.shard) {
            const validPayload = {
              ...payload,
              nonce: payload.nonce ?? Date.now().toString(),
            };
            guild.shard.send(validPayload);
          }
        } catch (e) {
          console.error('[Lavalink] Send error:', e.message);
        }
      },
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

export function getOnlineNodes() {
  if (!shoukakuClient?.nodes) return [];
  const online = [];
  for (const [name, node] of shoukakuClient.nodes.entries()) {
    if (node.state === 1) online.push(name);
  }
  return online;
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
  if (existing >= 0) {
    nodesConfig[existing] = config;
  } else {
    nodesConfig.push(config);
  }
  saveNodesConfig();
  applyNodeToLive(buildNodeOptions(config));
  return nodesConfig;
}

export async function removeNode(name) {
  const index = nodesConfig.findIndex(n => n.name === name);
  if (index < 0) return false;
  nodesConfig.splice(index, 1);
  saveNodesConfig();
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
  const shoukakuPlayer = await shoukakuClient.joinVoiceChannel({
    guildId,
    channelId: voiceId,
    shardId: 0,
  });
  const musicPlayer = new MusicPlayer(shoukakuPlayer, guildId, voiceId, textId, client);
  attachMusicEvents(musicPlayer, client);
  musicPlayers.set(guildId, musicPlayer);
  return musicPlayer;
}

export function getMusicPlayer(guildId) {
  return musicPlayers.get(guildId);
}

export async function destroyPlayer(guildId) {
  if (!shoukakuClient) return;
  const musicPlayer = musicPlayers.get(guildId);
  if (musicPlayer) {
    try {
      const leaveTimer = musicPlayer.data.get('leaveTimer');
      if (leaveTimer) clearTimeout(leaveTimer);
      const npUpdateTimer = musicPlayer.data.get('npUpdateTimer');
      if (npUpdateTimer) clearTimeout(npUpdateTimer);
      musicPlayer.data.clear();
      await musicPlayer.destroy();
    } catch {}
    musicPlayers.delete(guildId);
  }
  setMusicPresence(musicPlayer?.client ?? boundClient, guildId, null, false);
  try {
    shoukakuClient.leaveVoiceChannel(guildId);
  } catch {}
  try {
    deleteQueue(guildId);
  } catch {}
}

export function setMusicPresence(client, guildId, title, playing) {
  try {
    if (!client && !boundClient) return;
    const c = client ?? boundClient;
    const emoji = emojiManager.get('music', 'status');

    if (playing && title) {
      playingGuilds.add(guildId);
      const activity = `${emoji} ${title}`;
      c.user.setPresence({ activities: [{ name: activity, type: 2 }] });
    } else {
      playingGuilds.delete(guildId);
      if (playingGuilds.size === 0) {
        const activity = `${emoji} Nothing playing`;
        c.user.setPresence({ activities: [{ name: activity, type: 2 }] });
      } else {
        const activeGuildId = playingGuilds.values().next().value;
        const activePlayer = musicPlayers.get(activeGuildId);
        const activeTrack = activePlayer?.queue?.current?.info?.title ?? 'Playing';
        const activity = `${emoji} ${activeTrack}`;
        c.user.setPresence({ activities: [{ name: activity, type: 2 }] });
      }
    }
  } catch {}
}

export function isPlayerReady() {
  return shoukakuClient?.nodes?.size > 0;
}

export { MusicPlayer };

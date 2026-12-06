import logger from './src/utils/system/logger.js';
import { systemMessages } from './src/utils/system/message.js';
import { stripInternalFields } from './src/utils/system/payload.js';
import emojiManager from './src/utils/system/emoji.js';
import { initPlayer, ensurePlayer, destroyAllPlayers } from './src/utils/music/player.js';
import { handleMusicButton } from './src/utils/music/handlers/buttons.js';

logger.init();
emojiManager.watch();

import dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

import { Client, GatewayIntentBits, MessageFlags, Partials } from 'discord.js';

const PREFIX = process.env.BOT_PREFIX?.trim() || '!';

function getAllJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [], stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
      const f = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(f);
      else if (e.name.endsWith('.js')) files.push(f);
    }
  }
  return files;
}

async function loadModule(file) {
  const m = await import(`file://${path.resolve(file)}`);
  return m.default || m;
}

class CommandManager {
  constructor() { this.commands = new Map(); }
  async load(dir = './src/commands') {
    const files = getAllJsFiles(dir);
    await Promise.all(files.map(async (f) => {
      try {
        const c = await loadModule(f);
        if (c && c.name) {
          this.commands.set(c.name, c);
          if (c.aliases) {
            const aliasList = Array.isArray(c.aliases) ? c.aliases : Object.keys(c.aliases);
            for (const alias of aliasList) this.commands.set(alias, c);
          }
        }
      } catch (e) {
        console.error(`Failed to load command ${f}:`, e.message);
      }
    }));
    return this.commands;
  }
  execute(name, args, ctx) {
    const c = this.commands.get(name);
    if (!c) return null;
    return Promise.resolve()
      .then(() => c.execute(args, { ...ctx, triggeredBy: name === c.name ? null : name }))
      .catch((e) => {
        console.error(`Command "${name}" error:`, e);
        return systemMessages.error('Something went wrong, please try again');
      });
  }
}

class EventManager {
  constructor() { this.events = new Map(); }
  async load(dir = './src/events') {
    const files = getAllJsFiles(dir);
    await Promise.all(files.map(async (f) => {
      try {
        const e = await loadModule(f);
        if (e && e.name) {
          if (!this.events.has(e.name)) this.events.set(e.name, []);
          this.events.get(e.name).push(e);
        }
      } catch (e) {
        console.error(`Failed to load event ${f}:`, e.message);
      }
    }));
    return this.events;
  }
  register(client, ctx) {
    for (const [n, hs] of this.events) {
      for (const h of hs) {
        const w = (...a) => {
          Promise.resolve()
            .then(() => h.execute(...a, ctx))
            .catch((e) => console.error(`Event "${n}" error:`, e));
        };
        if (h.once || n === 'clientReady') client.once(n, w);
        else client.on(n, w);
      }
    }
  }
}

function createClient() {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildVoiceStates,
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction],
  });
}

const processedMessages = new Set();
const MAX_PROCESSED = 1000;

const LOCK_FILE = path.join(process.cwd(), '.bot.lock');

function acquireLock() {
  for (let attempt = 0; attempt < 2; attempt++) {
    let fd;
    try {
      fd = fs.openSync(LOCK_FILE, 'wx', 0o600);
      fs.writeFileSync(fd, `${process.pid}\n${Date.now()}`);
      fs.closeSync(fd);
      return;
    } catch (e) {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch {}
        try { fs.unlinkSync(LOCK_FILE); } catch {}
      }
      if (e.code !== 'EEXIST') throw new Error(`Unable to acquire bot lock: ${e.message}`);

      let data;
      try {
        data = fs.readFileSync(LOCK_FILE, 'utf8');
      } catch (readError) {
        if (readError.code === 'ENOENT') continue;
        throw new Error(`Unable to read bot lock: ${readError.message}`);
      }

      const match = data.match(/^(\d+)\n/);
      if (!match) throw new Error('Bot lock is invalid. Remove .bot.lock if no bot process is running.');
      const oldPid = Number(match[1]);
      try {
        process.kill(oldPid, 0);
        throw new Error(`Bot is already running (PID ${oldPid}). Stop it before starting another instance.`);
      } catch (checkError) {
        if (checkError.code === 'EPERM') {
          throw new Error(`Bot is already running (PID ${oldPid}). Stop it before starting another instance.`);
        }
        if (checkError.code !== 'ESRCH') throw checkError;
      }

      try {
        fs.unlinkSync(LOCK_FILE);
      } catch (unlinkError) {
        if (unlinkError.code !== 'ENOENT') throw new Error(`Unable to remove stale bot lock: ${unlinkError.message}`);
      }
    }
  }
  throw new Error('Unable to acquire bot lock after clearing a stale lock.');
}

function releaseLock() {
  try {
    if (fs.existsSync(LOCK_FILE)) {
      const data = fs.readFileSync(LOCK_FILE, 'utf8').trim();
      const match = data.match(/^(\d+)\n/);
      if (match && parseInt(match[1], 10) === process.pid) {
        fs.unlinkSync(LOCK_FILE);
      }
    }
  } catch {}
}

let isShuttingDown = false;

async function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  logger.log('SYSTEM', `Received ${signal}, shutting down...`);
  try {
    await destroyAllPlayers();
  } catch {}
  emojiManager.stopWatching();
  try {
    currentClient?.destroy();
  } catch {}
  logger.flushAndExit(0);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('exit', releaseLock);

function validateToken() {
  if (!process.env.BOT_TOKEN || process.env.BOT_TOKEN === 'your_bot_token_here') {
    console.error('❌ BOT_TOKEN missing');
    process.exit(1);
  }
}

let bot;
let currentClient = null;

async function start() {
  validateToken();
  acquireLock();

  const client = createClient();
  currentClient = client;
  Promise.resolve(initPlayer(client)).catch((e) => console.error('[Lavalink] Init failed:', e.message));
  const cm = new CommandManager();
  const em = new EventManager();

  await cm.load();
  await em.load();

  console.log(`🔧 Prefix: ${PREFIX} | Cmds: ${cm.commands.size} | Evts: ${em.events.size}`);

  const SLASH_HASH_FILE = 'config/.slash_hash';
  const TEST_GUILD_ID = process.env.TEST_GUILD_ID || null;

  function getUniqueSlashCommands(commands) {
    const map = new Map();
    for (const c of commands.values()) {
      if (c.slashData && !map.has(c.name)) map.set(c.name, c);
    }
    return Array.from(map.values()).map(c => c.slashData.toJSON());
  }

  function getSlashHash(commands) {
    const data = JSON.stringify({ guild: TEST_GUILD_ID, commands: getUniqueSlashCommands(commands) });
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  function loadSlashHash() {
    try { return fs.readFileSync(SLASH_HASH_FILE, 'utf8').trim(); } catch { return null; }
  }

  function saveSlashHash(hash) {
    const dir = path.dirname(SLASH_HASH_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(SLASH_HASH_FILE, hash);
  }

  em.register(client, { commands: cm.commands, events: em.events, client });

  client.once('clientReady', async () => {
    try {
      await ensurePlayer(client);
    } catch (e) {
      console.error('[Lavalink] Connection failed:', e.message);
    }
    if (!client.application?.owner) await client.application?.fetch().catch(() => {});
    const newHash = getSlashHash(cm.commands);
    const oldHash = loadSlashHash();
    if (newHash !== oldHash) {
      const cmds = getUniqueSlashCommands(cm.commands);
      if (cmds.length) {
        try {
          if (TEST_GUILD_ID) {
            const guild = client.guilds.cache.get(TEST_GUILD_ID);
            if (guild) {
              await guild.commands.set(cmds);
              console.log(`✅ Slash commands registered to guild ${TEST_GUILD_ID}`);
            } else {
              console.warn(`Test guild ${TEST_GUILD_ID} not found, falling back to global`);
              await client.application?.commands.set(cmds);
              console.log('✅ Slash commands registered globally');
            }
          } else {
            await client.application?.commands.set(cmds);
            console.log('✅ Slash commands registered globally');
          }
          saveSlashHash(newHash);
        } catch (e) {
          console.error('Slash register error:', e.message);
        }
      }
    }
    console.log(`✅ ${client.user.tag} | Cmds: ${cm.commands.size} | Evts: ${em.events.size}`);
  });

  client.on('interactionCreate', async (interaction) => {
    if (interaction.isChatInputCommand()) {
      const cmd = cm.commands.get(interaction.commandName);
      if (!cmd) return;
      try {
        if (!interaction.deferred && !interaction.replied) {
          await interaction.deferReply(cmd.ephemeral ? { flags: MessageFlags.Ephemeral } : undefined);
        }
      } catch (e) {
        console.error('Defer error:', e.message);
        return;
      }
      const ctx = { commands: cm.commands, events: em.events, client, interaction };
      try {
        const r = await cmd.execute([], ctx);
        if (r === false) return;
        if (r && r.id && r.channelId) return;
        if (r) {
          const { payload, autoDeleteMs } = stripInternalFields(r);
          if (interaction.replied || interaction.deferred) {
            await interaction.editReply(payload);
          } else {
            await interaction.reply(payload);
          }
          if (autoDeleteMs) {
            setTimeout(() => interaction.deleteReply().catch(() => {}), autoDeleteMs).unref?.();
          }
        }
      } catch (e) {
        console.error('Slash error:', e.message);
        try {
          const { payload, autoDeleteMs } = stripInternalFields(systemMessages.error('Something went wrong, please try again'));
          if (interaction.deferred || interaction.replied) await interaction.editReply(payload);
          else await interaction.reply(payload);
          if (autoDeleteMs) {
            setTimeout(() => interaction.deleteReply().catch(() => {}), autoDeleteMs).unref?.();
          }
        } catch {}
      }
      return;
    }

    if (interaction.isButton()) {
      if (interaction.customId.startsWith('music:')) {
        try {
          await handleMusicButton(interaction);
        } catch (e) {
          console.error('Button error:', e.message);
        }
      }
    }
  });

  client.on('messageCreate', async (msg) => {
    if (msg.author.bot || !msg.content.startsWith(PREFIX)) return;
    const rawBody = msg.content.slice(PREFIX.length).trim();
    if (!rawBody) return;

    if (processedMessages.has(msg.id)) return;
    processedMessages.add(msg.id);
    if (processedMessages.size > MAX_PROCESSED) {
      const first = processedMessages.values().next().value;
      processedMessages.delete(first);
    }

    const args = rawBody.split(/\s+/);
    const name = args.shift().toLowerCase();
    if (!name) return;

    const ctx = { commands: cm.commands, events: em.events, client, message: msg };
    if (!cm.commands.has(name)) {
      try {
        const { payload, autoDeleteMs } = stripInternalFields(systemMessages.warn(`Unknown command: \`${name}\``));
        await msg.channel.sendTyping().catch(() => {});
        const m = await msg.channel.send(payload);
        if (autoDeleteMs) setTimeout(() => m.delete().catch(() => {}), autoDeleteMs).unref?.();
      } catch {}
      return;
    }

    const r = await cm.execute(name, args, ctx);
    if (r === false) return;
    if (r && r.id && r.channelId) return;
    if (r) {
      try {
        const { payload, autoDeleteMs } = stripInternalFields(r);
        await msg.channel.sendTyping().catch(() => {});
        const m = await msg.channel.send(payload);
        if (autoDeleteMs) setTimeout(() => m.delete().catch(() => {}), autoDeleteMs).unref?.();
      } catch (e) {
        console.error('Send error:', e.message);
      }
    }
  });

  console.log('🔐 Logging in...');
  const t = setTimeout(() => {
    console.error('❌ Login timeout (15s) - check internet/token');
    process.exit(1);
  }, 15000);

  client.login(process.env.BOT_TOKEN)
    .then(() => { clearTimeout(t); console.log(`✅ Logged in as ${client.user.tag}`); })
    .catch((e) => { clearTimeout(t); console.error('❌ Login failed:', e.message); process.exit(1); });

  return { client, commands: cm.commands, events: em.events, commandManager: cm, eventManager: em };
}

start().then(b => { bot = b; console.log('🚀 System started'); }).catch((e) => { console.error('❌ Start:', e.message); process.exit(1); });

export { CommandManager, EventManager, createClient, getAllJsFiles, PREFIX };
export { bot };
export default { commands: new Map(), events: new Map(), client: null };

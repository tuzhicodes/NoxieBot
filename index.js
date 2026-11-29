import logger from './src/utils/system/logger.js';
import { systemMessages } from './src/utils/system/message.js';
import { initPlayer, ensurePlayer } from './src/utils/music/player.js';
import { handleMusicButton } from './src/utils/music/handlers/buttons.js';

logger.init();

import dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

import { Client, GatewayIntentBits, Partials, MessageFlags } from 'discord.js';

const PREFIX = (process.env.BOT_PREFIX || '!').trim();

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
      try { const c = await loadModule(f); if (c && c.name) { this.commands.set(c.name, c); if (c.aliases) { for (const alias of Object.keys(c.aliases)) this.commands.set(alias, c); } } } catch {}
    }));
    return this.commands;
  }
  execute(name, args, ctx) {
    const c = this.commands.get(name); if (!c) return null;
    return Promise.resolve()
      .then(() => c.execute(args, { ...ctx, triggeredBy: name === c.name ? null : name }))
      .catch((e) => { console.error(`Command "${name}" error:`, e); return '❌ Error.'; });
  }
}

class EventManager {
  constructor() { this.events = new Map(); }
  async load(dir = './src/events') {
    const files = getAllJsFiles(dir);
    await Promise.all(files.map(async (f) => {
      try { const e = await loadModule(f); if (e && e.name) { if (!this.events.has(e.name)) this.events.set(e.name, []); this.events.get(e.name).push(e); } } catch {}
    }));
    return this.events;
  }
  register(client, ctx) {
    for (const [n, hs] of this.events) {
      const w = (...a) => {
        for (const h of hs) {
          Promise.resolve()
            .then(() => h.execute(...a, ctx))
            .catch((e) => console.error(`Event "${n}" error:`, e));
        }
      };
      if (n === 'clientReady') client.once(n, w); else client.on(n, w);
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

const readyEvent = {
  name: 'clientReady', once: true,
  execute(client, ctx) {
    console.log(`\n✅ Ready | Cmds: ${ctx.commands.size} | Evts: ${ctx.events.size}\n`);
    const statuses = [
      { name: 'music', type: 2 },
      { name: 'your vibes', type: 3 },
      { name: '/help', type: 3 },
    ];
    let i = 0;
    client.user.setPresence({ activities: [{ name: statuses[0].name, type: statuses[0].type }] });
    setInterval(() => {
      i = (i + 1) % statuses.length;
      client.user.setPresence({ activities: [{ name: statuses[i].name, type: statuses[i].type }] });
    }, 300000);
  },
};

const processedMessages = new Set();
const MAX_PROCESSED = 1000;

const LOCK_FILE = path.join(process.cwd(), '.bot.lock');

function acquireLock() {
  try {
    if (fs.existsSync(LOCK_FILE)) {
      const data = fs.readFileSync(LOCK_FILE, 'utf8').trim();
      const match = data.match(/^(\d+)\n[\s\S]*$/);
      if (match) {
        const oldPid = parseInt(match[1], 10);
        try {
          process.kill(oldPid, 0);
          console.error(`❌ Bot already running (PID ${oldPid}). Kill it: kill ${oldPid}`);
          process.exit(1);
        } catch {
          fs.unlinkSync(LOCK_FILE);
        }
      } else {
        fs.unlinkSync(LOCK_FILE);
      }
    }
    fs.writeFileSync(LOCK_FILE, `${process.pid}\n${Date.now()}`);
  } catch (e) {
    console.error('Lock error:', e.message);
  }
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

process.on('SIGINT', () => {
  releaseLock();
  currentClient?.destroy();
  process.exit(0);
});
process.on('SIGTERM', () => {
  releaseLock();
  currentClient?.destroy();
  process.exit(0);
});
process.on('exit', releaseLock);

function validateToken() {
  if (!process.env.BOT_TOKEN || process.env.BOT_TOKEN === 'your_bot_token_here') { console.error('❌ BOT_TOKEN missing'); process.exit(1); }
}

const eventsMap = new Map();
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
  return crypto.createHash('sha256').update(JSON.stringify(getUniqueSlashCommands(commands))).digest('hex');
}

function loadSlashHash() {
  try { return fs.readFileSync(SLASH_HASH_FILE, 'utf8').trim(); } catch { return null; }
}

function saveSlashHash(hash) {
  fs.writeFileSync(SLASH_HASH_FILE, hash);
}

eventsMap.set('clientReady', [readyEvent]);
em.register(client, { commands: cm.commands, events: eventsMap, client });

client.once('clientReady', async () => {
    try {
      await ensurePlayer(client);
    } catch (e) {
      console.error('[Lavalink] Connection failed:', e.message);
    }
    if (!client.application?.owner) await client.application?.fetch();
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
              console.log(`✅ Slash commands registered globally`);
            }
          } else {
            await client.application?.commands.set(cmds);
            console.log(`✅ Slash commands registered globally`);
          }
        } catch (e) {
          console.error('Slash register error:', e.message);
        }
      }
      saveSlashHash(newHash);
    }
    console.log(`✅ ${client.user.tag} | Cmds: ${cm.commands.size} | Evts: ${em.events.size}`);
  });

  client.on('interactionCreate', async (interaction) => {
    if (interaction.isChatInputCommand()) {
      const cmd = cm.commands.get(interaction.commandName);
      if (!cmd) return;
      try {
        if (!interaction.deferred && !interaction.replied) {
          await interaction.deferReply();
        }
      } catch {}
      const ctx = { commands: cm.commands, events: eventsMap, client, interaction };
      try {
        const r = await cmd.execute([], ctx);
        if (r === false) return;
        if (r && r.id && r.channelId) return;
        if (r) {
          if (interaction.replied || interaction.deferred) {
            await interaction.editReply(r);
          } else {
            await interaction.reply(r);
          }
          if (r.autoDeleteMs) setTimeout(() => interaction.deleteReply().catch(() => {}), r.autoDeleteMs);
        }
      } catch (e) {
        console.error('Slash error:', e.message);
        try {
          const err = systemMessages.error('Something went wrong, please try again');
          if (interaction.deferred || interaction.replied) await interaction.editReply(err);
          else await interaction.reply(err);
        } catch {}
      }
      return;
    }

    if (interaction.isButton()) {
      if (interaction.customId.startsWith('music:')) {
        await handleMusicButton(interaction);
      }
      return;
    }
  });

  client.on('messageCreate', async (msg) => {
    if (msg.author.bot || !msg.content.startsWith(PREFIX)) return;
    if (processedMessages.has(msg.id)) return;
    processedMessages.add(msg.id);
    if (processedMessages.size > MAX_PROCESSED) {
      const first = processedMessages.values().next().value;
      processedMessages.delete(first);
    }
    const args = msg.content.slice(PREFIX.length).trim().split(/\s+/);
    const name = args.shift().toLowerCase();
    const ctx = { commands: cm.commands, events: eventsMap, client, message: msg };
    if (!cm.commands.has(name)) {
      try {
        const w = systemMessages.warn(`Unknown command: \`${name}\``);
        await msg.channel.sendTyping();
        const m = await msg.channel.send(w);
        if (w.autoDeleteMs) setTimeout(() => m.delete().catch(() => {}), w.autoDeleteMs);
      } catch {}
      return;
    }
    const r = await cm.execute(name, args, ctx);
    if (r === false) return;
    if (r && r.id && r.channelId) return;
    if (r) try {
      await msg.channel.sendTyping();
      const m = await msg.channel.send(r);
      if (r.autoDeleteMs) setTimeout(() => m.delete().catch(() => {}), r.autoDeleteMs);
    } catch (e) { console.error('Send error:', e.message); }
  });

  console.log('🔐 Logging in...');
  const t = setTimeout(() => {
    console.error('❌ Login timeout (15s) - check internet/token');
    process.exit(1);
  }, 15000);

  client.login(process.env.BOT_TOKEN)
    .then(() => { clearTimeout(t); console.log(`✅ Logged in as ${client.user.tag}`); })
    .catch((e) => { clearTimeout(t); console.error('❌ Login failed:', e.message); process.exit(1); });

  return { client, commands: cm.commands, events: eventsMap, commandManager: cm, eventManager: em };
}

start().then(b => { bot = b; console.log('🚀 System started'); }).catch((e) => { console.error('❌ Start:', e.message); process.exit(1); });

export { CommandManager, EventManager, createClient, getAllJsFiles, readyEvent, PREFIX };
export { bot };
export default { commands: new Map(), events: new Map(), client: null };
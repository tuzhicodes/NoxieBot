import { ContainerBuilder, MessageFlags } from 'discord.js';
import emojiManager from './emoji.js';

const getColour = (key, fallback) => emojiManager.colour(key, fallback);
const getEmoji = (key) => emojiManager.get('main', key);

function buildContainer(description, accent, autoDeleteMs) {
  const payload = {
    components: [new ContainerBuilder()
      .setAccentColor(accent)
      .addTextDisplayComponents((td) =>
        td.setContent(description)
      )
    ],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] },
  };
  if (autoDeleteMs) payload.autoDeleteMs = autoDeleteMs;
  return payload;
}

const cooldowns = new Map();

export const systemMessages = {
  success: (msg, autoDeleteMs) => buildContainer(
    `${getEmoji('tick')} ${msg}`,
    getColour('main', '00FFFF'),
    autoDeleteMs
  ),

  error: (msg) => buildContainer(
    `${getEmoji('error')} ${msg}`,
    getColour('error', 'FF0000'),
    10000
  ),

  warn: (msg) => buildContainer(
    `${getEmoji('warn')} ${msg}`,
    getColour('warn', 'FFD700'),
    10000
  ),

  cooldown: (expiresAt) => buildContainer(
    `${getEmoji('cooldown')} Please wait <t:${expiresAt}:R>`,
    getColour('cooldown', '95A5A6'),
    5000
  ),

  checkCooldown: (userId, ms) => {
    const now = Date.now();
    for (const [uid, exp] of cooldowns) {
      if (exp <= now) cooldowns.delete(uid);
    }
    const expires = cooldowns.get(userId) ?? 0;
    if (expires > now) {
      return Math.ceil(expires / 1000);
    }
    cooldowns.set(userId, now + ms);
    return 0;
  },
};

export default systemMessages;

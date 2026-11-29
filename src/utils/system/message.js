import { ContainerBuilder, TextDisplayBuilder, MessageFlags } from 'discord.js';
import emojiManager from './emoji.js';

const colour = {
  error: emojiManager.get('colour', 'error') || 'FF0000',
  warn: emojiManager.get('colour', 'warn') || 'FEE75C',
  cooldown: emojiManager.get('colour', 'cooldown') || '95A5A6',
};

const getEmoji = (key) => emojiManager.get('main', key);

function buildContainer(description, colorHex, autoDeleteMs) {
  const payload = {
    components: [new ContainerBuilder()
      .setAccentColor(parseInt(colorHex, 16))
      .addTextDisplayComponents((td) =>
        td.setContent(description)
      )
    ],
    flags: MessageFlags.IsComponentsV2,
  };
  if (autoDeleteMs) payload.autoDeleteMs = autoDeleteMs;
  return payload;
}

const cooldowns = new Map();

export const systemMessages = {
  error: (msg) => buildContainer(
    `${getEmoji('error')} ${msg}`,
    colour.error,
    10000
  ),

  warn: (msg) => buildContainer(
    `${getEmoji('warn')} ${msg}`,
    colour.warn,
    10000
  ),

  cooldown: (expiresAt) => buildContainer(
    `${getEmoji('cooldown')} Please wait <t:${expiresAt}:R>`,
    colour.cooldown,
    5000
  ),

  checkCooldown: (userId, ms) => {
    const now = Date.now();
    const lastUsed = cooldowns.get(userId) ?? 0;
    const remaining = ms - (now - lastUsed);
    if (remaining > 0) {
      const expiresAt = Math.floor((now + remaining) / 1000);
      return expiresAt;
    }
    cooldowns.set(userId, now);
    return 0;
  },
};

export default systemMessages;

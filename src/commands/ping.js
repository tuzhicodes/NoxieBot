import {
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
  SlashCommandBuilder,
} from 'discord.js';
import { systemMessages } from '../utils/system/message.js';
import emojiManager from '../utils/system/emoji.js';

const COOLDOWN_MS = 5000;

export const slashData = new SlashCommandBuilder()
  .setName('ping')
  .setDescription('Check bot latency');

export default {
  name: 'ping',
  description: 'Check bot latency',
  slashData,
  async execute(args, context) {
    const client = context?.client;
    const msg = context?.message;
    const interaction = context?.interaction;
    const dot = emojiManager.get('main', 'dot');

    const reply = async (payload) => {
      if (interaction) {
        if (interaction.replied || interaction.deferred) return interaction.editReply(payload);
        return interaction.reply(payload);
      }
      return msg.reply(payload);
    };

    const edit = async (message, payload) => {
      if (interaction) return interaction.editReply(payload);
      return message.edit(payload);
    };

    const userId = msg?.author?.id ?? interaction?.user?.id;
    if (!userId) return systemMessages.error('User context missing');

    const expiresAt = systemMessages.checkCooldown(userId, COOLDOWN_MS);
    if (expiresAt > 0) {
      return systemMessages.cooldown(expiresAt);
    }

    const t = Date.now();
    const loading = emojiManager.get('main', 'loading');
    const container = new ContainerBuilder()
      .setAccentColor(emojiManager.colour('main'))
      .addTextDisplayComponents((td) =>
        td.setContent(`${loading} Pinging...`)
      );

    let m;
    try {
      m = await reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
    } catch {
      return systemMessages.error('Failed to send ping message');
    }

    const messageLatency = Date.now() - t;
    const websocket = client?.ws?.ping ?? -1;

    if (messageLatency < 0) return systemMessages.warn('Invalid latency detected');

    const wsText = websocket >= 0 ? `\`${websocket}ms\`` : '`N/A`';
    const resultContainer = new ContainerBuilder()
      .setAccentColor(emojiManager.colour('main'))
      .addTextDisplayComponents((td) =>
        td.setContent(
          `${dot} **Message: \`${messageLatency}ms\`**\n` +
          `${dot} **WebSocket: ${wsText}**`
        )
      );

    try {
      await edit(m, { components: [resultContainer], flags: MessageFlags.IsComponentsV2 });
    } catch {
      return systemMessages.error('Failed to update ping result');
    }

    return false;
  },
};
import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
} from 'discord.js';
import { getMusicPlayer } from '../../utils/music/player.js';
import { systemMessages } from '../../utils/system/message.js';
import emojiManager from '../../utils/system/emoji.js';
import { serializeGuild } from '../../utils/music/serialize.js';

export const slashData = new SlashCommandBuilder()
  .setName('filters')
  .setDescription('View or reset audio filters');

export default {
  name: 'filters',
  description: 'View or reset audio filters',
  aliases: ['filter', 'resetfilters'],
  slashData,
  async execute(args, context) {
    const client = context?.client;
    const msg = context?.message;
    const interaction = context?.interaction;
    const guild = msg?.guild ?? interaction?.guild;
    const user = msg?.author ?? interaction?.user;

    if (!guild) {
      return systemMessages.error('This command can only be used in a server');
    }

    return serializeGuild(guild.id, async () => {
      const player = getMusicPlayer(guild.id);
      if (!player) {
        return systemMessages.error('No music is currently playing');
      }

      let voiceChannel = null;
      if (msg) {
        voiceChannel = msg.member?.voice?.channel;
      } else if (interaction) {
        const member = await guild.members.fetch(user.id).catch(() => null);
        voiceChannel = member?.voice?.channel ?? guild.voiceStates.cache.get(user.id)?.channel ?? null;
      }

      if (!voiceChannel || voiceChannel.id !== player.voiceId) {
        return systemMessages.error('You must be in the same voice channel as the bot');
      }

      const reset = args[0]?.toLowerCase() === 'reset' || context?.commandName === 'resetfilters';

      if (reset) {
        try {
          await player.resetFilters();
        } catch (e) {
          return systemMessages.error(`Failed to reset filters: ${e.message}`);
        }

        const tick = emojiManager.get('main', 'tick');
        const accent = emojiManager.colour('main');

        const container = new ContainerBuilder()
          .setAccentColor(accent)
          .addTextDisplayComponents((td) =>
            td.setContent(`${tick} All audio filters have been reset`)
          );

        return {
          components: [container],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: { parse: [] },
        };
      }

      const filters = player.queue.filters || {};
      const activeFilters = Object.keys(filters).filter(k => filters[k]);

      const tick = emojiManager.get('main', 'tick');
      const accent = emojiManager.colour('main');

      let content;
      if (activeFilters.length === 0) {
        content = `${tick} **No audio filters active**\n\nAvailable filters:\n• Bass Boost - \`/bassboost\`\n• Nightcore - \`/nightcore\`\n• Vaporwave - \`/vaporwave\``;
      } else {
        const filterList = activeFilters.map(f => `• ${f}`).join('\n');
        content = `${tick} **Active Filters:**\n${filterList}\n\nUse \`/filters reset\` to clear all filters`;
      }

      const container = new ContainerBuilder()
        .setAccentColor(accent)
        .addTextDisplayComponents((td) =>
          td.setContent(content)
        );

      return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
      };
    });
  },
};

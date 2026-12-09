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
  .setName('bassboost')
  .setDescription('Toggle bass boost for better audio quality')
  .addBooleanOption(option =>
    option.setName('enable')
      .setDescription('Enable or disable bass boost')
      .setRequired(false)
  );

export default {
  name: 'bassboost',
  description: 'Toggle bass boost for enhanced audio',
  aliases: ['bass'],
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

      let enable;
      if (interaction) {
        const opt = interaction.options.getBoolean('enable');
        enable = opt !== null ? opt : !player.queue.filters?.bassboost;
      } else {
        const arg = args[0]?.toLowerCase();
        if (arg === 'on' || arg === 'true' || arg === '1') {
          enable = true;
        } else if (arg === 'off' || arg === 'false' || arg === '0') {
          enable = false;
        } else {
          enable = !player.queue.filters?.bassboost;
        }
      }

      try {
        await player.setFilter('bassboost', enable);
      } catch (e) {
        return systemMessages.error(`Failed to ${enable ? 'enable' : 'disable'} bass boost: ${e.message}`);
      }

      const tick = emojiManager.get('main', 'tick');
      const accent = emojiManager.colour('main');
      const status = enable ? 'enabled' : 'disabled';

      const container = new ContainerBuilder()
        .setAccentColor(accent)
        .addTextDisplayComponents((td) =>
          td.setContent(`${tick} Bass boost ${status}`)
        );

      return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
      };
    });
  },
};

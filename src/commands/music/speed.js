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
  .setName('speed')
  .setDescription('Change playback speed without affecting pitch')
  .addNumberOption(option =>
    option.setName('rate')
      .setDescription('Speed multiplier (0.5 to 2.0, default 1.0)')
      .setRequired(true)
      .setMinValue(0.5)
      .setMaxValue(2.0)
  );

export default {
  name: 'speed',
  description: 'Change playback speed',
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

      let speed;
      if (interaction) {
        speed = interaction.options.getNumber('rate');
      } else {
        const arg = parseFloat(args[0]);
        if (isNaN(arg) || arg < 0.5 || arg > 2.0) {
          return systemMessages.error('Speed must be between 0.5 and 2.0');
        }
        speed = arg;
      }

      if (!player.queue.filters) {
        player.queue.filters = {};
      }

      if (speed === 1.0) {
        delete player.queue.filters.speed;
        delete player.queue.filters.nightcore;
        delete player.queue.filters.vaporwave;
      } else {
        player.queue.filters.speed = speed;
        delete player.queue.filters.nightcore;
        delete player.queue.filters.vaporwave;
      }

      player.queue.save();

      try {
        const current = player.queue.getCurrent();
        if (current && (player.playing || player.paused)) {
          const position = player.position;
          
          const timescaleFilter = speed !== 1.0 
            ? { timescale: { speed, pitch: 1.0, rate: 1.0 } }
            : {};

          if (Object.keys(timescaleFilter).length > 0) {
            await player.shoukaku.setFilters(timescaleFilter);
          } else {
            await player.shoukaku.setFilters({});
          }
        }
      } catch (e) {
        return systemMessages.error(`Failed to change speed: ${e.message}`);
      }

      const tick = emojiManager.get('main', 'tick');
      const accent = emojiManager.colour('main');

      const speedText = speed === 1.0 ? 'normal' : `${speed}x`;
      const container = new ContainerBuilder()
        .setAccentColor(accent)
        .addTextDisplayComponents((td) =>
          td.setContent(`${tick} Playback speed set to ${speedText}`)
        );

      return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
      };
    });
  },
};

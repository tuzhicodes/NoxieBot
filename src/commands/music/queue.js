import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { getMusicPlayer } from '../../utils/music/player.js';
import { buildQueueCard } from '../../utils/music/nowPlaying.js';
import { getCommandGuild } from '../../utils/music/command.js';
import { systemMessages } from '../../utils/system/message.js';

export const slashData = new SlashCommandBuilder()
  .setName('queue')
  .setDescription('Show the upcoming tracks')
  .addIntegerOption(option =>
    option.setName('page')
      .setDescription('Queue page')
      .setMinValue(1)
      .setMaxValue(100)
      .setRequired(false)
  );

export default {
  name: 'queue',
  description: 'Show the upcoming tracks',
  slashData,
  ephemeral: true,
  async execute(args, context) {
    const guild = getCommandGuild(context);
    if (!guild) return systemMessages.error('Use this command in a server.');

    const player = getMusicPlayer(guild.id);
    if (!player) return systemMessages.warn('No active queue.');

    const interaction = context?.interaction;
    const rawPage = interaction ? interaction.options.getInteger('page') : args[0];
    const page = rawPage == null ? 1 : Number(rawPage);
    if (!Number.isInteger(page) || page < 1) return systemMessages.warn('Page must be a positive number.');

    const response = buildQueueCard(player, page);
    if (context?.message) response.flags &= ~MessageFlags.Ephemeral;
    return response;
  },
};

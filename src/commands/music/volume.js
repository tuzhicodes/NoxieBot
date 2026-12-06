import { SlashCommandBuilder } from 'discord.js';
import { getMusicPlayer } from '../../utils/music/player.js';
import { getCommandGuild, getMemberVoiceChannelId } from '../../utils/music/command.js';
import { systemMessages } from '../../utils/system/message.js';

export const slashData = new SlashCommandBuilder()
  .setName('volume')
  .setDescription('Check or change playback volume')
  .addIntegerOption(option =>
    option.setName('level')
      .setDescription('Volume from 0 to 100')
      .setMinValue(0)
      .setMaxValue(100)
      .setRequired(false)
  );

export default {
  name: 'volume',
  description: 'Check or change playback volume',
  slashData,
  async execute(args, context) {
    const guild = getCommandGuild(context);
    if (!guild) return systemMessages.error('Use this command in a server.');

    const player = getMusicPlayer(guild.id);
    if (!player) return systemMessages.warn('No active player.');

    const voiceId = await getMemberVoiceChannelId(context);
    if (voiceId !== player.voiceId) return systemMessages.warn("Join the bot's voice channel first.");

    const interaction = context?.interaction;
    const rawLevel = interaction ? interaction.options.getInteger('level') : args[0];
    if (rawLevel == null) return systemMessages.success(`Volume: **${player.queue.volume}%**`, 5000);

    const level = typeof rawLevel === 'number' ? rawLevel : Number(rawLevel);
    if (!Number.isInteger(level) || level < 0 || level > 100) {
      return systemMessages.warn('Volume must be between 0 and 100.');
    }

    try {
      await player.setVolume(level);
      return systemMessages.success(`Volume set to **${level}%**.`, 5000);
    } catch (error) {
      return systemMessages.error(error.message || 'Could not change volume.');
    }
  },
};

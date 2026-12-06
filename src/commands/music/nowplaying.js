import { SlashCommandBuilder } from 'discord.js';
import { getMusicPlayer } from '../../utils/music/player.js';
import { buildNowPlaying } from '../../utils/music/nowPlaying.js';
import { getCommandGuild } from '../../utils/music/command.js';
import { systemMessages } from '../../utils/system/message.js';

export const slashData = new SlashCommandBuilder()
  .setName('nowplaying')
  .setDescription('Show the current track and playback controls');

export default {
  name: 'nowplaying',
  description: 'Show the current track and playback controls',
  slashData,
  async execute(args, context) {
    const guild = getCommandGuild(context);
    if (!guild) return systemMessages.error('Use this command in a server.');

    const player = getMusicPlayer(guild.id);
    if (!player?.queue.current) return systemMessages.warn('Nothing is playing.');
    return buildNowPlaying(player);
  },
};

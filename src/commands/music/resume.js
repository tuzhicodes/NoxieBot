import { SlashCommandBuilder } from 'discord.js';
import { getMusicPlayer, setVoiceStatus } from '../../utils/music/player.js';
import { updateNowPlayingMessage } from '../../utils/music/nowPlaying.js';
import { getCommandGuild, getMemberVoiceChannelId } from '../../utils/music/command.js';
import { systemMessages } from '../../utils/system/message.js';

export const slashData = new SlashCommandBuilder()
  .setName('resume')
  .setDescription('Resume paused playback');

export default {
  name: 'resume',
  description: 'Resume paused playback',
  slashData,
  async execute(args, context) {
    const guild = getCommandGuild(context);
    if (!guild) return systemMessages.error('Use this command in a server.');

    const player = getMusicPlayer(guild.id);
    if (!player?.queue.current) return systemMessages.warn('Nothing is playing.');
    if (!player.paused) return systemMessages.warn('Playback is already running.');

    const voiceId = await getMemberVoiceChannelId(context);
    if (voiceId !== player.voiceId) return systemMessages.warn("Join the bot's voice channel first.");

    await player.pause(false);
    await setVoiceStatus(context.client, guild.id, player.voiceId, player.queue.current.info?.title ?? 'Unknown', true, false);
    await updateNowPlayingMessage(player, context.client);
    return systemMessages.success('Resumed.', 5000);
  },
};

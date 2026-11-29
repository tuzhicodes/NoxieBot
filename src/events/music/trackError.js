import { getPlayer } from '../../utils/music/player.js';
import { getQueue } from '../../utils/music/queue.js';
import { systemMessages } from '../../utils/system/message.js';

export default {
  name: 'trackError',
  async execute(player, track, payload) {
    const queue = getQueue(player.guildId);
    const guildPlayer = getPlayer()?.players?.get(player.guildId);

    console.error('[TrackError] Track error:', payload?.error?.message || 'Unknown error');

    const textChannel = player.client.channels.cache.find(
      c => c.guild?.id === player.guildId && c.isTextBased()
    );

    if (textChannel) {
      try {
        const errorMsg = systemMessages.error(`Track error: ${payload?.error?.message || 'Unknown error'}`);
        await textChannel.send(errorMsg);
      } catch (e) {
        console.error('[TrackError] Failed to send error message:', e.message);
      }
    }

    const nextTrack = queue.next();

    if (!nextTrack) {
      queue.clearNowPlayingMessage();
      return;
    }

    try {
      await guildPlayer.play(nextTrack);
    } catch (e) {
      console.error('[TrackError] Failed to play next track:', e.message);
    }
  },
};
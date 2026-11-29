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

    // Silently skip unavailable tracks instead of spamming the channel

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
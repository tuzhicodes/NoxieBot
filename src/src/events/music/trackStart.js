import { getPlayer } from '../../utils/music/player.js';
import { getQueue } from '../../utils/music/queue.js';
import { buildNowPlaying } from '../../utils/music/nowPlaying.js';
import { setMusicPresence } from '../../utils/music/player.js';

export default {
  name: 'trackStart',
  async execute(player, track, payload) {
    const queue = getQueue(player.guildId);
    const guildPlayer = getPlayer()?.players?.get(player.guildId);

    if (!guildPlayer) return;

    setMusicPresence(player.client, track?.info?.title ?? 'Unknown', true);

    queue.setNowPlayingMessage(null, null);
    try {
      const nowPlaying = buildNowPlaying(track, queue, guildPlayer);

      if (queue.nowPlayingChannelId) {
        const channel = player.client.channels.cache.get(queue.nowPlayingChannelId);
        if (channel) {
          try {
            if (queue.nowPlayingMessageId) {
              const msg = await channel.messages.fetch(queue.nowPlayingMessageId);
              await msg.edit(nowPlaying);
              queue.setNowPlayingMessage(msg.id, msg.channel.id);
              return;
            }
          } catch {
          }
        }
      }

      const textChannel = player.client.channels.cache.find(
        c => c.guild?.id === player.guildId && c.isTextBased()
      );

      if (textChannel) {
        const msg = await textChannel.send(nowPlaying);
        queue.setNowPlayingMessage(msg.id, msg.channel.id);
      }
    } catch (e) {
      console.error('[TrackStart] Failed to send NowPlaying:', e.message);
    }
  },
};
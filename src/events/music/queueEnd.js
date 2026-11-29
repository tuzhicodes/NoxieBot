import { getPlayer } from '../../utils/music/player.js';
import { getQueue, deleteQueue } from '../../utils/music/queue.js';
import { systemMessages } from '../../utils/system/message.js';
import { setMusicPresence } from '../../utils/music/player.js';

export default {
  name: 'queueEnd',
  async execute(player, payload) {
    const queue = getQueue(player.guildId);

    setMusicPresence(player.client, player.guildId, null, false);
    queue.clearNowPlayingMessage();

    const textChannel = player.client.channels.cache.find(
      c => c.guild?.id === player.guildId && c.isTextBased()
    );

    if (textChannel) {
      try {
        const msg = systemMessages.warn('Queue ended');
        await textChannel.send(msg);
      } catch (e) {
        console.error('[QueueEnd] Failed to send queue end message:', e.message);
      }
    }

    setTimeout(() => {
      const guildPlayer = getPlayer()?.players?.get(player.guildId);
      if (guildPlayer && guildPlayer.queue?.size === 0) {
        try {
          guildPlayer.destroy();
          deleteQueue(player.guildId);
        } catch (e) {
          console.error('[QueueEnd] Failed to destroy player:', e.message);
        }
      }
    }, 30000);
  },
};
import { getPlayer } from '../../utils/music/player.js';
import { getQueue, deleteQueue } from '../../utils/music/queue.js';
import { buildNowPlaying } from '../../utils/music/nowPlaying.js';
import { setMusicPresence } from '../../utils/music/player.js';

export default {
  name: 'trackEnd',
  async execute(player, track, payload) {
    const queue = getQueue(player.guildId);
    const guildPlayer = getPlayer()?.players?.get(player.guildId);

    if (!guildPlayer) return;

    const nextTrack = queue.next();

    if (!nextTrack) {
      setMusicPresence(player.client, null, false);
      queue.clearNowPlayingMessage();
      return;
    }

    setMusicPresence(player.client, nextTrack?.info?.title ?? 'Unknown', true);

    try {
      await guildPlayer.play(nextTrack);
    } catch (e) {
      console.error('[TrackEnd] Failed to play next track:', e.message);
      const errorTrack = queue.next();
      if (errorTrack) {
        try {
          await guildPlayer.play(errorTrack);
        } catch {
          queue.clearNowPlayingMessage();
        }
      } else {
        queue.clearNowPlayingMessage();
      }
    }
  },
};
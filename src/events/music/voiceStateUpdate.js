import { getMusicPlayer, destroyPlayer, setVoiceStatus } from '../../utils/music/player.js';
import { markNowPlayingStopped } from '../../utils/music/nowPlaying.js';

export default {
  name: 'voiceStateUpdate',
  async execute(oldState, newState, context) {
    const client = context?.client;
    const botId = client?.user?.id;
    if (!botId) return;
    if (oldState.id !== botId && newState.id !== botId) return;

    const guildId = newState.guild?.id ?? oldState.guild?.id;
    if (!guildId) return;

    const musicPlayer = getMusicPlayer(guildId);
    if (!musicPlayer || musicPlayer.data.get('destroying')) return;

    if (oldState.channelId && !newState.channelId) {
      await markNowPlayingStopped(musicPlayer, client).catch(() => {});
      await destroyPlayer(guildId, { keepStoppedCard: true }).catch(() => {});
      return;
    }

    if (newState.channelId && oldState.channelId !== newState.channelId) {
      musicPlayer.voiceId = newState.channelId;
      if (musicPlayer.queue.current && (musicPlayer.playing || musicPlayer.paused)) {
        await setVoiceStatus(
          client,
          guildId,
          newState.channelId,
          musicPlayer.queue.current.info?.title ?? 'Unknown',
          true,
          musicPlayer.paused
        );
      }
    }
  },
};

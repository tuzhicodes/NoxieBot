import { updateNowPlayingMessage, deleteNowPlayingMessage } from './nowPlaying.js';
import { systemMessages } from '../system/message.js';
import { setVoiceStatus, destroyPlayer, getMusicPlayer } from './player.js';

const AUTO_LEAVE_MS = 30000;
const MAX_CONSECUTIVE_ERRORS = 3;

async function sendToTextChannel(player, client, res) {
  const channelId = player.textId;
  if (!channelId || !res) return;
  const channel = client.channels.cache.get(channelId) || await client.channels.fetch(channelId).catch(() => null);
  if (!channel) return;
  const { autoDeleteMs = 0, ...payload } = res;
  const sent = await channel.send(payload).catch(() => null);
  if (sent && autoDeleteMs) {
    setTimeout(() => sent.delete().catch(() => {}), autoDeleteMs).unref?.();
  }
}

function scheduleAutoLeave(musicPlayer, client) {
  const existing = musicPlayer.data.get('leaveTimer');
  if (existing) clearTimeout(existing);

  const timer = setTimeout(async () => {
    const active = getMusicPlayer(musicPlayer.guildId);
    if (!active || active !== musicPlayer || active.data.get('destroying')) return;
    if (!active.playing && !active.paused && !active.queue.current && active.queue.length === 0) {
      await destroyPlayer(musicPlayer.guildId).catch(() => {});
    }
  }, AUTO_LEAVE_MS);
  timer.unref?.();
  musicPlayer.data.set('leaveTimer', timer);
}

async function advanceQueue(musicPlayer, client, forceSkip = false) {
  if (musicPlayer.data.get('destroying')) return;
  const nextTrack = musicPlayer.queue.next(forceSkip);
  if (nextTrack) {
    try {
      await musicPlayer.play(nextTrack);
    } catch (e) {
      console.error('[Music Events] Failed to play next track:', e.message);
      const count = (musicPlayer.data.get('exceptionCount') || 0) + 1;
      musicPlayer.data.set('exceptionCount', count);
      if (count < MAX_CONSECUTIVE_ERRORS) {
        await advanceQueue(musicPlayer, client, true);
      } else {
        await setVoiceStatus(client, musicPlayer.guildId, musicPlayer.voiceId, null, false);
        await sendToTextChannel(musicPlayer, client, systemMessages.error('Stopped playback after multiple track failures'));
        scheduleAutoLeave(musicPlayer, client);
      }
    }
  } else {
    await setVoiceStatus(client, musicPlayer.guildId, musicPlayer.voiceId, null, false);
    scheduleAutoLeave(musicPlayer, client);
  }
}

export function attachMusicEvents(musicPlayer, client) {
  musicPlayer.shoukaku.on('start', async () => {
    if (musicPlayer.data.get('destroying')) return;
    musicPlayer.data.set('exceptionCount', 0);
    if (musicPlayer.data.has('voteSkips')) {
      musicPlayer.data.get('voteSkips').clear();
    }
    const leaveTimer = musicPlayer.data.get('leaveTimer');
    if (leaveTimer) {
      clearTimeout(leaveTimer);
      musicPlayer.data.delete('leaveTimer');
    }
    const track = musicPlayer.queue.current;
    await setVoiceStatus(client, musicPlayer.guildId, musicPlayer.voiceId, track?.info?.title ?? 'Unknown', true, false);
    await updateNowPlayingMessage(musicPlayer, client);
  });

  musicPlayer.shoukaku.on('end', async (data) => {
    if (musicPlayer.data.get('destroying')) return;
    const reason = data?.reason;
    if (reason === 'replaced' || reason === 'cleanup') return;

    const timer = musicPlayer.data.get('npUpdateTimer');
    if (timer) clearTimeout(timer);

    await deleteNowPlayingMessage(musicPlayer, client);

    const existing = musicPlayer.data.get('leaveTimer');
    if (existing) clearTimeout(existing);

    const forceSkipFlag = !!musicPlayer.data.get('forceSkip');
    musicPlayer.data.delete('forceSkip');

    if (reason === 'loadFailed') {
      const count = (musicPlayer.data.get('exceptionCount') || 0) + 1;
      musicPlayer.data.set('exceptionCount', count);
      if (count >= MAX_CONSECUTIVE_ERRORS) {
        await setVoiceStatus(client, musicPlayer.guildId, musicPlayer.voiceId, null, false);
        await sendToTextChannel(musicPlayer, client, systemMessages.error('Stopped playback after multiple track failures'));
        scheduleAutoLeave(musicPlayer, client);
        return;
      }
      await advanceQueue(musicPlayer, client, true);
      return;
    }

    await advanceQueue(musicPlayer, client, forceSkipFlag);
  });

  musicPlayer.shoukaku.on('exception', async (data) => {
    if (musicPlayer.data.get('destroying')) return;
    const reason = data?.exception?.message || data?.error || 'Unknown error';
    console.error(`[Music Events] Track exception (${musicPlayer.guildId}):`, reason);
    await sendToTextChannel(musicPlayer, client, systemMessages.error(`Track error: ${reason}`));
  });

  musicPlayer.shoukaku.on('stuck', async (data) => {
    if (musicPlayer.data.get('destroying')) return;
    console.warn(`[Music Events] Track stuck (${musicPlayer.guildId}): ${data?.thresholdMs ?? 0}ms`);
    await sendToTextChannel(musicPlayer, client, systemMessages.warn('Track got stuck, skipping to next track'));
    await musicPlayer.skip(true).catch(() => {});
  });

  musicPlayer.shoukaku.on('closed', (data) => {
    if (musicPlayer.data.get('destroying')) return;
    if (data?.code >= 4000) {
      console.warn(`[Music Events] Voice WebSocket closed (${musicPlayer.guildId}): ${data.code} - ${data.reason}`);
    }
    if (data?.code === 4014) {
      setTimeout(async () => {
        const active = getMusicPlayer(musicPlayer.guildId);
        if (!active || active !== musicPlayer || active.data.get('destroying')) return;
        const guild = client.guilds.cache.get(musicPlayer.guildId);
        if (!guild?.members?.me?.voice?.channelId) {
          await destroyPlayer(musicPlayer.guildId).catch(() => {});
        }
      }, 1500).unref?.();
    }
  });
}

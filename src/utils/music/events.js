import { buildNowPlaying } from './nowPlaying.js';
import { systemMessages } from '../system/message.js';
import { setMusicPresence } from './player.js';

const AUTO_LEAVE_MS = 30000;

async function sendToTextChannel(player, client, payload) {
  const channelId = player.textId;
  if (!channelId) return;
  const channel = client.channels.cache.get(channelId) || await client.channels.fetch(channelId).catch(() => null);
  if (!channel) return;
  await channel.send(payload).catch(() => {});
}

async function updateNowPlaying(player, client) {
  try {
    if (!player.queue.current) return;

    const channelId = player.data.get('npChannelId') || player.textId;
    const msgId = player.data.get('npMessageId');
    if (!channelId) return;

    const channel = client.channels.cache.get(channelId) || await client.channels.fetch(channelId).catch(() => null);
    if (!channel) return;

    const payload = buildNowPlaying(player);

    if (msgId) {
      const msg = await channel.messages.fetch(msgId).catch(() => null);
      if (msg) {
        await msg.edit(payload).catch(() => {});
        return;
      }
    }

    const sent = await channel.send(payload).catch(() => null);
    if (sent) {
      player.data.set('npMessageId', sent.id);
      player.data.set('npChannelId', channel.id);
    }
  } catch (e) {
    console.error('[Music Events] Failed to update NowPlaying:', e.message);
  }
}

export function attachMusicEvents(musicPlayer, client) {
  musicPlayer.shoukaku.on('start', async () => {
    const track = musicPlayer.queue.current;
    setMusicPresence(client, musicPlayer.guildId, track?.info?.title ?? 'Unknown', true);
    await updateNowPlaying(musicPlayer, client);
  });

  musicPlayer.shoukaku.on('end', async () => {
    const timer = musicPlayer.data.get('npUpdateTimer');
    if (timer) clearTimeout(timer);

    const channelId = musicPlayer.data.get('npChannelId') || musicPlayer.textId;
    const msgId = musicPlayer.data.get('npMessageId');
    if (channelId && msgId) {
      const channel = client.channels.cache.get(channelId);
      if (channel) {
        channel.messages.delete(msgId).catch(() => {});
      }
    }
    musicPlayer.data.delete('npMessageId');
    musicPlayer.data.delete('npChannelId');

    const existing = musicPlayer.data.get('leaveTimer');
    if (existing) clearTimeout(existing);

    const nextTrack = musicPlayer.queue.next();
    if (nextTrack) {
      try {
        await musicPlayer.play(nextTrack);
      } catch (e) {
        console.error('[Music Events] Failed to play next track:', e.message);
      }
    } else {
      setMusicPresence(client, musicPlayer.guildId, null, false);
      const timer = setTimeout(async () => {
        const shoukaku = musicPlayer.shoukaku.node.manager;
        const current = shoukaku.players.get(musicPlayer.guildId);
        if (current && !current.paused && musicPlayer.queue.tracks.length === 0) {
          try {
            await musicPlayer.destroy();
          } catch {}
        }
      }, AUTO_LEAVE_MS);
      musicPlayer.data.set('leaveTimer', timer);
    }
  });

  musicPlayer.shoukaku.on('exception', async (data) => {
    const reason = data?.exception?.message || data?.error || 'Unknown error';
    console.error(`[Music Events] Track exception (${musicPlayer.guildId}):`, reason);
    await sendToTextChannel(musicPlayer, client, systemMessages.error(`Track error: ${reason}`));

    try {
      musicPlayer.queue.current = null;
      if (musicPlayer.queue.tracks.length > 0) {
        await musicPlayer.play(musicPlayer.queue.tracks[0]);
      } else {
        setMusicPresence(client, musicPlayer.guildId, null, false);
      }
    } catch {}
  });

  musicPlayer.shoukaku.on('resolveError', async (track, message) => {
    console.error(`[Music Events] Resolve error (${musicPlayer.guildId}): ${message}`);
    await sendToTextChannel(musicPlayer, client, systemMessages.error(`Failed to load: **${track?.info?.title ?? 'Unknown'}**`));
  });

  musicPlayer.shoukaku.on('destroy', () => {
    const timer = musicPlayer.data.get('leaveTimer');
    if (timer) clearTimeout(timer);
    const msgId = musicPlayer.data.get('npMessageId');
    const channelId = musicPlayer.data.get('npChannelId') || musicPlayer.textId;
    if (msgId && channelId) {
      const channel = client.channels.cache.get(channelId);
      if (channel) channel.messages.delete(msgId).catch(() => {});
    }
  });
}

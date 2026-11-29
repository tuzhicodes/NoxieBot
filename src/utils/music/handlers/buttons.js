import { getMusicPlayer, destroyPlayer } from '../player.js';
import { buildNowPlaying, buildQueueCard, buildError, buildStoppedCard } from '../nowPlaying.js';
import { MessageFlags } from 'discord.js';
import emojiManager from '../../system/emoji.js';

export async function handleMusicButton(interaction) {
  const parts = interaction.customId.split(':');

  if (parts[0] !== 'music') return false;

  const action = parts[1];
  const guildId = parts[parts.length - 1];

  const musicPlayer = getMusicPlayer(guildId);
  const player = musicPlayer;

  const respond = (payload) => {
    try {
      const flags = (payload.flags || 0) | MessageFlags.Ephemeral;
      if (interaction.deferred || interaction.replied) return interaction.editReply({ ...payload, flags });
      return interaction.reply({ ...payload, flags });
    } catch (e) {
      console.error('[Music Button] Respond error:', e.message);
      return null;
    }
  };

  if (action === 'qpage') {
    const page = parseInt(parts[2]) || 1;
    if (!player) return respond(buildError('No active player in this server'));
    return respond(buildQueueCard(player, page));
  }

  if (!player) {
    return respond(buildError('No active player in this server'));
  }

  try {
    switch (action) {
      case 'prev': {
        const prev = player.getPrevious(true);
        if (!prev) {
          return respond(buildError('No previous track'));
        }
        if (player.queue.current) player.queue.previous.unshift(player.queue.current);
        await player.play(prev, { replaceCurrent: true });
        await updateNowPlaying(interaction, player);
        return respond({ content: `${emojiManager.get('music', 'prev')} Playing previous track` });
      }

      case 'playpause': {
        if (player.playing) {
          player.pause(true);
        } else {
          player.pause(false);
        }
        await updateNowPlaying(interaction, player);
        try {
          if (!interaction.deferred && !interaction.replied) await interaction.deferUpdate();
        } catch {}
        return false;
      }

      case 'previous': {
        const hasPrev = player.queue.currentIndex > 0 || player.loop === 'queue';
        if (!hasPrev) return respond(buildError('No previous track'));
        const prevTrack = player.queue.previous();
        if (prevTrack) await player.play(prevTrack);
        return respond({ content: `${emojiManager.get('music', 'prev')} Previous` });
      }

      case 'skip': {
        const isLastTrack = player.queue.currentIndex >= player.queue.tracks.length - 1
          && player.queue.loopMode === 'none';
        if (player.queue.tracks.length === 0 || isLastTrack) {
          player.skip();
          return respond(buildError('No more tracks in queue'));
        }
        player.skip();
        return respond({ content: `${emojiManager.get('music', 'next')} Skipped` });
      }

      case 'queue': {
        return respond(buildQueueCard(player, 1));
      }

      case 'loop': {
        const modes = ['none', 'track', 'queue'];
        const nextMode = modes[(modes.indexOf(player.loop) + 1) % modes.length];
        player.setLoop(nextMode);
        await updateNowPlaying(interaction, player);
        return respond({ content: `${emojiManager.get('music', 'loop')} Loop: **${nextMode}**` });
      }

      case 'noop': {
        return respond({ content: ' ' });
      }

      case 'stop': {
        const client = interaction.client;
        const npMsgId = player.data.get('npMessageId');
        const npChannelId = player.data.get('npChannelId') || player.textId;
        if (npChannelId && npMsgId) {
          const channel = client.channels.cache.get(npChannelId) || await client.channels.fetch(npChannelId).catch(() => null);
          if (channel) {
            try {
              const msg = await channel.messages.fetch(npMsgId).catch(() => null);
              if (msg) await msg.edit(buildStoppedCard(guildId)).catch(() => {});
            } catch {}
          }
        }
        await destroyPlayer(guildId);
        return respond(buildError('Player stopped and queue cleared'));
      }

      default:
        return false;
    }
  } catch (error) {
    console.error('[Music Button] Error:', error.message);
    return respond(buildError(`Error: ${error.message}`));
  }
}

async function updateNowPlaying(interaction, player) {
  try {
    if (!player.queue.current) return;
    const client = interaction.client;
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
    console.error('[Music] Failed to update NowPlaying:', e.message);
  }
}

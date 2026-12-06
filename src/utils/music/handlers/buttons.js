import { getMusicPlayer, destroyPlayer, setVoiceStatus } from '../player.js';
import {
  buildQueueCard,
  buildError,
  updateNowPlayingMessage,
  markNowPlayingStopped,
} from '../nowPlaying.js';
import { MessageFlags } from 'discord.js';
import { systemMessages } from '../../system/message.js';

export async function handleMusicButton(interaction) {
  const parts = interaction.customId.split(':');
  if (parts[0] !== 'music') return false;

  const action = parts[1];
  const guildId = parts[parts.length - 1];
  const player = getMusicPlayer(guildId);

  const respond = async (payload) => {
    try {
      const { autoDeleteMs = 0, ...clean } = payload;
      const flags = (clean.flags || 0) | MessageFlags.Ephemeral;
      const useFollowUp = interaction.deferred || interaction.replied;
      const sent = useFollowUp
        ? await interaction.followUp({ ...clean, flags })
        : await interaction.reply({ ...clean, flags });
      if (autoDeleteMs) {
        setTimeout(() => {
          const del = useFollowUp && sent?.id
            ? interaction.webhook.deleteMessage(sent.id)
            : interaction.deleteReply();
          del.catch(() => {});
        }, autoDeleteMs).unref?.();
      }
      return sent;
    } catch (e) {
      console.error('[Music Button] Respond error:', e.message);
      return null;
    }
  };

  if (!player) {
    return respond(buildError('No active player in this server'));
  }

  if (action === 'qpage') {
    const page = parseInt(parts[2], 10) || 1;
    try {
      const card = buildQueueCard(player, page);
      card.flags &= ~MessageFlags.Ephemeral;
      return await interaction.update(card);
    } catch {
      return respond(buildQueueCard(player, page));
    }
  }

  if (action === 'queue') {
    return respond(buildQueueCard(player, 1));
  }

  if (action === 'noop') {
    return interaction.deferUpdate().catch(() => {});
  }

  const member = interaction.member;
  const memberVoice = member?.voice?.channel;
  const botVoice = interaction.guild?.members?.me?.voice?.channel;
  if (!memberVoice || (botVoice && memberVoice.id !== botVoice.id)) {
    return respond(
      buildError(
        botVoice
          ? `You must be in <#${botVoice.id}> to use music controls`
          : 'You must be in a voice channel to use music controls'
      )
    );
  }

  try {
    switch (action) {
      case 'playpause': {
        if (!player.queue.current) {
          return respond(buildError('Nothing is currently playing'));
        }
        await interaction.deferUpdate().catch(() => {});
        const shouldPause = player.playing && !player.paused;
        await player.pause(shouldPause);
        await setVoiceStatus(
          interaction.client,
          player.guildId,
          player.voiceId,
          player.queue.current?.info?.title ?? 'Unknown',
          true,
          shouldPause
        );
        await updateNowPlayingMessage(player, interaction.client);
        return false;
      }

      case 'previous':
      case 'prev': {
        const hasPrev = player.queue.currentIndex > 0 || (player.loop === 'queue' && player.queue.tracks.length > 1);
        if (!hasPrev) return respond(buildError('No previous track'));
        await interaction.deferUpdate().catch(() => {});
        const prevTrack = player.queue.previousTrack();
        if (prevTrack) {
          await player.play(prevTrack);
          await updateNowPlayingMessage(player, interaction.client);
        }
        return false;
      }

      case 'skip': {
        if (!player.queue.current && !player.playing && !player.paused) {
          return respond(buildError('Nothing is currently playing'));
        }
        const isLastTrack = player.queue.currentIndex >= player.queue.tracks.length - 1
          && player.queue.loopMode !== 'queue';
        if (isLastTrack) {
          await interaction.deferUpdate().catch(() => {});
          await player.skip(true);
          return respond(systemMessages.warn('Skipped • No more tracks in queue'));
        }
        await interaction.deferUpdate().catch(() => {});
        await player.skip(true);
        return false;
      }

      case 'loop': {
        await interaction.deferUpdate().catch(() => {});
        const modes = ['none', 'track', 'queue'];
        const nextMode = modes[(modes.indexOf(player.loop) + 1) % modes.length];
        player.setLoop(nextMode);
        await updateNowPlayingMessage(player, interaction.client);
        return false;
      }

      case 'stop': {
        await interaction.deferUpdate().catch(() => {});
        await markNowPlayingStopped(player, interaction.client);
        await destroyPlayer(guildId, { keepStoppedCard: true });
        return false;
      }

      default:
        return false;
    }
  } catch (error) {
    console.error('[Music Button] Error:', error.message);
    return respond(buildError(`Error: ${error.message}`));
  }
}

import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
} from 'discord.js';
import { getMusicPlayer } from '../../utils/music/player.js';
import { systemMessages } from '../../utils/system/message.js';
import emojiManager from '../../utils/system/emoji.js';
import { serializeGuild } from '../../utils/music/serialize.js';

export const slashData = new SlashCommandBuilder()
  .setName('voteskip')
  .setDescription('Vote to skip the current track (requires 50% of listeners)');

export default {
  name: 'voteskip',
  description: 'Vote to skip the current track',
  aliases: ['vskip', 'vs'],
  slashData,
  async execute(args, context) {
    const client = context?.client;
    const msg = context?.message;
    const interaction = context?.interaction;
    const guild = msg?.guild ?? interaction?.guild;
    const user = msg?.author ?? interaction?.user;

    if (!guild) {
      return systemMessages.error('This command can only be used in a server');
    }

    return serializeGuild(guild.id, async () => {
      const player = getMusicPlayer(guild.id);
      if (!player) {
        return systemMessages.error('No music is currently playing');
      }

      if (!player.queue.current) {
        return systemMessages.error('No track is currently playing');
      }

      let voiceChannel = null;
      if (msg) {
        voiceChannel = msg.member?.voice?.channel;
      } else if (interaction) {
        const member = await guild.members.fetch(user.id).catch(() => null);
        voiceChannel = member?.voice?.channel ?? guild.voiceStates.cache.get(user.id)?.channel ?? null;
      }

      if (!voiceChannel || voiceChannel.id !== player.voiceId) {
        return systemMessages.error('You must be in the same voice channel as the bot');
      }

      const listeners = voiceChannel.members.filter(m => !m.user.bot);
      const listenerCount = listeners.size;

      if (listenerCount < 2) {
        player.skip();
        return systemMessages.success('Skipped track');
      }

      if (!player.data.has('voteSkips')) {
        player.data.set('voteSkips', new Set());
      }

      const votes = player.data.get('voteSkips');
      
      if (votes.has(user.id)) {
        return systemMessages.warn('You have already voted to skip this track');
      }

      votes.add(user.id);
      const voteCount = votes.size;
      const required = Math.ceil(listenerCount / 2);

      if (voteCount >= required) {
        votes.clear();
        player.skip();
        
        const tick = emojiManager.get('main', 'tick');
        const accent = emojiManager.colour('main');

        const container = new ContainerBuilder()
          .setAccentColor(accent)
          .addTextDisplayComponents((td) =>
            td.setContent(`${tick} Vote skip passed (${voteCount}/${listenerCount}) - Skipping track`)
          );

        return {
          components: [container],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: { parse: [] },
        };
      }

      const tick = emojiManager.get('main', 'tick');
      const accent = emojiManager.colour('main');

      const container = new ContainerBuilder()
        .setAccentColor(accent)
        .addTextDisplayComponents((td) =>
          td.setContent(`${tick} Vote registered: ${voteCount}/${required} votes needed to skip`)
        );

      return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
      };
    });
  },
};

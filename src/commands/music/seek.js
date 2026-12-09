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
  .setName('seek')
  .setDescription('Jump to a specific position in the current track')
  .addStringOption(option =>
    option.setName('position')
      .setDescription('Time position (e.g., 1:30, 90, 2:15)')
      .setRequired(true)
  );

function parseTime(timeStr) {
  const str = String(timeStr).trim();
  
  if (/^\d+$/.test(str)) {
    return parseInt(str, 10) * 1000;
  }
  
  const parts = str.split(':').map(p => parseInt(p, 10));
  if (parts.length === 2 && parts.every(p => !isNaN(p))) {
    const [minutes, seconds] = parts;
    return (minutes * 60 + seconds) * 1000;
  }
  
  if (parts.length === 3 && parts.every(p => !isNaN(p))) {
    const [hours, minutes, seconds] = parts;
    return (hours * 3600 + minutes * 60 + seconds) * 1000;
  }
  
  return null;
}

function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default {
  name: 'seek',
  description: 'Jump to a specific position in the current track',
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

      const current = player.queue.current;
      if (!current) {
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

      const positionArg = interaction
        ? interaction.options.getString('position')
        : args.join(' ');

      const positionMs = parseTime(positionArg);
      
      if (positionMs === null) {
        return systemMessages.error('Invalid time format. Use: 1:30, 90, or 2:15:30');
      }

      const duration = current.info?.length || 0;
      
      if (positionMs < 0) {
        return systemMessages.error('Position cannot be negative');
      }

      if (duration > 0 && positionMs >= duration) {
        return systemMessages.error(`Position ${formatDuration(positionMs)} exceeds track duration ${formatDuration(duration)}`);
      }

      if (!current.info?.isSeekable) {
        return systemMessages.error('This track does not support seeking');
      }

      try {
        await player.play(current, { position: positionMs });
      } catch (e) {
        return systemMessages.error(`Failed to seek: ${e.message}`);
      }

      const tick = emojiManager.get('main', 'tick');
      const accent = emojiManager.colour('main');

      const container = new ContainerBuilder()
        .setAccentColor(accent)
        .addTextDisplayComponents((td) =>
          td.setContent(`${tick} Seeked to ${formatDuration(positionMs)}`)
        );

      return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
      };
    });
  },
};

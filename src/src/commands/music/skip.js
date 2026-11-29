import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
  TextDisplayBuilder,
} from 'discord.js';
import { getPlayer, getMusicPlayer } from '../../utils/music/player.js';
import { systemMessages } from '../../utils/system/message.js';
import emojiManager from '../../utils/system/emoji.js';

export const slashData = new SlashCommandBuilder()
  .setName('skip')
  .setDescription('Skip the current track');

export default {
  name: 'skip',
  description: 'Skip the current track',
  slashData,
  async execute(args, context) {
    const client = context?.client;
    const msg = context?.message;
    const interaction = context?.interaction;
    const guild = msg?.guild ?? interaction?.guild;
    const channel = msg?.channel ?? interaction?.channel;
    const user = msg?.author ?? interaction?.user;

    if (!guild) {
      return systemMessages.error('This command can only be used in a server');
    }

    const shoukaku = getPlayer();
    if (!shoukaku) {
      return systemMessages.error('Music player not initialized');
    }

    const musicPlayer = getMusicPlayer(guild.id);
    if (!musicPlayer) {
      return systemMessages.error('No active player in this server');
    }

    if (musicPlayer.queue.tracks.length === 0 && !musicPlayer.playing) {
      return systemMessages.error('Nothing to skip');
    }

    const isLastTrack = musicPlayer.queue.currentIndex >= musicPlayer.queue.tracks.length - 1
      && musicPlayer.queue.loopMode === 'none';

    const tick = emojiManager.get('main', 'tick');

    const currentTrack = musicPlayer.queue.current;
    musicPlayer.skip();

    if (isLastTrack) {
      const msg2 = systemMessages.warn('No more tracks in queue');
      const reply = async (payload) => {
        if (interaction) {
          if (interaction.replied || interaction.deferred) return interaction.editReply(payload);
          return interaction.reply(payload);
        }
        return msg.reply(payload);
      };
      return reply(msg2);
    }

    const container = new ContainerBuilder()
      .setAccentColor(0x00FFFF)
      .addTextDisplayComponents((td) =>
        td.setContent(`${emojiManager.get('main', 'tick')} **Skipped** ${currentTrack ? `• **[${currentTrack.info.title}](${currentTrack.info.uri})**` : ''}`)
      );

    const reply = async (payload) => {
      if (interaction) {
        if (interaction.replied || interaction.deferred) return interaction.editReply(payload);
        return interaction.reply(payload);
      }
      return msg.reply(payload);
    };

    return reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    });
  },
};
import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
  TextDisplayBuilder,
} from 'discord.js';
import { getPlayer, getMusicPlayer, destroyPlayer } from '../../utils/music/player.js';
import { getQueue } from '../../utils/music/queue.js';
import { systemMessages } from '../../utils/system/message.js';
import emojiManager from '../../utils/system/emoji.js';

export const slashData = new SlashCommandBuilder()
  .setName('stop')
  .setDescription('Stop playback, clear queue and leave voice channel');

export default {
  name: 'stop',
  description: 'Stop playback, clear queue and leave voice channel',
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

    const queue = getQueue(guild.id);
    queue.clear();

    await destroyPlayer(guild.id);

    const container = new ContainerBuilder()
      .setAccentColor(0x00FFFF)
      .addTextDisplayComponents((td) =>
        td.setContent(`${emojiManager.get('main', 'tick')} **Stopped** • Queue cleared • Left voice channel`)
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
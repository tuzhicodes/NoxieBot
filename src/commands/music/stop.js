import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
} from 'discord.js';
import { getPlayer, getMusicPlayer, destroyPlayer } from '../../utils/music/player.js';
import { markNowPlayingStopped } from '../../utils/music/nowPlaying.js';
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

    let memberVoice = null;
    if (msg) {
      memberVoice = msg.member?.voice?.channel;
    } else if (interaction) {
      const member = await guild.members.fetch(user.id).catch(() => null);
      memberVoice = member?.voice?.channel ?? guild.voiceStates.cache.get(user.id)?.channel ?? null;
    }

    const botVoice = guild.members.me?.voice?.channel;
    if (!memberVoice || (botVoice && memberVoice.id !== botVoice.id)) {
      return systemMessages.error(
        botVoice
          ? `You must be in <#${botVoice.id}> to use this command`
          : 'You must be in a voice channel to use this command'
      );
    }

    await markNowPlayingStopped(musicPlayer, client);
    await destroyPlayer(guild.id, { keepStoppedCard: true });

    const container = new ContainerBuilder()
      .setAccentColor(emojiManager.colour('main'))
      .addTextDisplayComponents((td) =>
        td.setContent(`${emojiManager.get('main', 'tick')} **Stopped** • Queue cleared • Left voice channel`)
      );

    return {
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { parse: [] },
      autoDeleteMs: 10000,
    };
  },
};
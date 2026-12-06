import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
} from 'discord.js';
import { getPlayer, getMusicPlayer } from '../../utils/music/player.js';
import { systemMessages } from '../../utils/system/message.js';
import emojiManager from '../../utils/system/emoji.js';

function safeMarkdownUrl(str) {
  return String(str).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20');
}

export const slashData = new SlashCommandBuilder()
  .setName('skip')
  .setDescription('Skip the current track');

export default {
  name: 'skip',
  description: 'Skip the current track',
  slashData,
  async execute(args, context) {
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

    if (!musicPlayer.queue.current && !musicPlayer.playing && !musicPlayer.paused) {
      return systemMessages.error('Nothing to skip');
    }

    const isLastTrack = musicPlayer.queue.currentIndex >= musicPlayer.queue.tracks.length - 1
      && musicPlayer.queue.loopMode !== 'queue';

    const currentTrack = musicPlayer.queue.current;
    await musicPlayer.skip(true);

    if (isLastTrack) {
      return systemMessages.warn('Skipped • No more tracks in queue');
    }

    const title = currentTrack ? String(currentTrack.info.title || 'Unknown').replace(/[\[\]]/g, '').slice(0, 200) : '';
    const uri = currentTrack?.info?.uri;
    const label = uri && uri.length <= 1500
      ? `**[${title}](${safeMarkdownUrl(uri)})**`
      : `**${title}**`;

    const container = new ContainerBuilder()
      .setAccentColor(emojiManager.colour('main'))
      .addTextDisplayComponents((td) =>
        td.setContent(`${emojiManager.get('main', 'tick')} **Skipped**${currentTrack ? ` • ${label}` : ''}`)
      );

    return {
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { parse: [] },
      autoDeleteMs: 10000,
    };
  },
};

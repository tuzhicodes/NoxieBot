import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
} from 'discord.js';
import { getMusicPlayer } from '../../utils/music/player.js';
import { systemMessages } from '../../utils/system/message.js';
import emojiManager from '../../utils/system/emoji.js';

export const slashData = new SlashCommandBuilder()
  .setName('history')
  .setDescription('View the last 5 tracks that were played');

function safeMarkdownUrl(str) {
  return String(str).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20');
}

export default {
  name: 'history',
  description: 'View recently played tracks',
  slashData,
  async execute(args, context) {
    const msg = context?.message;
    const interaction = context?.interaction;
    const guild = msg?.guild ?? interaction?.guild;

    if (!guild) {
      return systemMessages.error('This command can only be used in a server');
    }

    const player = getMusicPlayer(guild.id);
    if (!player) {
      return systemMessages.error('No music player active in this server');
    }

    const history = player.queue.previous || [];
    
    if (history.length === 0) {
      return systemMessages.warn('No song history available yet');
    }

    const tick = emojiManager.get('main', 'tick');
    const accent = emojiManager.colour('main');

    let content = `${tick} **Recently Played (Last ${history.length} tracks):**\n\n`;
    
    history.forEach((track, index) => {
      const title = String(track.info?.title || 'Unknown').replace(/[\[\]]/g, '').slice(0, 60);
      const author = String(track.info?.author || 'Unknown').slice(0, 30);
      const uri = track.info?.uri;
      
      const trackLabel = uri && uri.length <= 1500 
        ? `[${title}](${safeMarkdownUrl(uri)})`
        : title;
      
      content += `${index + 1}. ${trackLabel}\n   *by ${author}*\n`;
    });

    const container = new ContainerBuilder()
      .setAccentColor(accent)
      .addTextDisplayComponents((td) =>
        td.setContent(content)
      );

    return {
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { parse: [] },
    };
  },
};

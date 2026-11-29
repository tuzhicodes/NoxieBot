import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
  TextDisplayBuilder,
} from 'discord.js';
import { search } from '../../utils/music/search.js';
import { buildNowPlaying } from '../../utils/music/nowPlaying.js';
import { getPlayer, getConnectedNodeCount, waitForNode, getNodesConfig, createPlayer, getMusicPlayer } from '../../utils/music/player.js';
import { getQueue } from '../../utils/music/queue.js';
import { systemMessages } from '../../utils/system/message.js';
import emojiManager from '../../utils/system/emoji.js';

export const slashData = new SlashCommandBuilder()
  .setName('play')
  .setDescription('Play music from YouTube, SoundCloud, Spotify, or direct link')
  .addStringOption(option =>
    option.setName('query')
      .setDescription('Song name, URL, or search query')
      .setRequired(true)
  );

export default {
  name: 'play',
  description: 'Play music from YouTube, SoundCloud, Spotify, or direct link',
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

    let voiceChannel = null;

    if (msg) {
      voiceChannel = msg.member?.voice?.channel;
    } else if (interaction) {
      const member = await guild.members.fetch(user.id).catch(() => null);
      voiceChannel = member?.voice?.channel ?? guild.voiceStates.cache.get(user.id)?.channel ?? null;
    }

    if (!voiceChannel) {
      return systemMessages.error('You must be in a voice channel to use this command');
    }

    const query = interaction
      ? interaction.options.getString('query')
      : args.join(' ');

    if (!query) {
      return systemMessages.error('Please provide a song name or URL');
    }

    const shoukaku = getPlayer();
    if (!shoukaku) {
      return systemMessages.error('Music player not initialized. Lavalink server may not be connected. Check console for errors.');
    }

    if (getConnectedNodeCount() === 0) {
      if (getNodesConfig().length === 0) {
        return systemMessages.error('No Lavalink node configured. Add one with `/lavalink add`.');
      }
      const ok = await waitForNode(10000);
      if (!ok) {
        return systemMessages.error('No Lavalink node is connected. Check `/lavalink stats` and try again.');
      }
    }

    let guildPlayer = getMusicPlayer(guild.id);

    if (!guildPlayer) {
      try {
        guildPlayer = await createPlayer(guild.id, voiceChannel.id, channel.id, client);
      } catch (e) {
        return systemMessages.error(`Failed to join voice channel: ${e.message}`);
      }
    } else if (guildPlayer.voiceId !== voiceChannel.id) {
      try {
        guildPlayer.setVoiceChannel(voiceChannel.id);
      } catch (e) {
        return systemMessages.error(`Failed to move to your voice channel: ${e.message}`);
      }
    }

    const queue = getQueue(guild.id);
    if (queue.tracks.length >= 100) {
      return systemMessages.error('Queue is full (max 100 tracks)');
    }

    let tracks;
    try {
      tracks = await search(query, user);
    } catch (e) {
      return systemMessages.error(`Search failed: ${e.message}`);
    }

    if (!tracks || tracks.length === 0) {
      return systemMessages.error('No results found');
    }

    const oldLength = queue.tracks.length;
    const added = queue.addMultiple(tracks);
    const wasEmpty = queue.tracks.length === added;
    const shouldAutoPlay = (wasEmpty || queue.tracks.length > 0) && !guildPlayer.playing && !guildPlayer.paused;

    let autoPlayed = false;
    if (shouldAutoPlay) {
      if (queue.currentIndex >= oldLength) {
        queue.currentIndex = oldLength;
        queue.save();
      }
      const firstTrack = queue.getCurrent();
      if (firstTrack) {
        try {
          await guildPlayer.play(firstTrack);
          autoPlayed = true;
        } catch (e) {
          return systemMessages.error(`Failed to play: ${e.message}`);
        }
      }
    }

    if (autoPlayed) {
      try {
        const np = buildNowPlaying(guildPlayer);
        const targetChannel = client.channels.cache.get(guildPlayer.textId) || channel;
        if (targetChannel) {
          const oldMsgId = guildPlayer.data.get('npMessageId');
          if (oldMsgId) {
            const oldMsg = await targetChannel.messages.fetch(oldMsgId).catch(() => null);
            if (oldMsg) await oldMsg.delete().catch(() => {});
          }
          const sent = await targetChannel.send(np).catch(() => null);
          if (sent) {
            guildPlayer.data.set('npMessageId', sent.id);
            guildPlayer.data.set('npChannelId', targetChannel.id);
          }
        }
      } catch {}
    }

    const reply = async (payload) => {
      if (interaction) {
        if (interaction.replied || interaction.deferred) return interaction.editReply(payload);
        return interaction.reply(payload);
      }
      return msg.reply(payload);
    };

    const tick = emojiManager.get('main', 'tick');
    const dot = emojiManager.get('main', 'dot');

    if (added === 1) {
      const track = tracks[0];
      const container = new ContainerBuilder()
        .setAccentColor(0x00FFFF)
        .addTextDisplayComponents((td) =>
          td.setContent(`${tick} **Added to queue:** [${track.info.title}](${track.info.uri}) • 👤 ${track.info.author}`)
        );

      return reply({
        components: [container],
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
    } else {
      const container = new ContainerBuilder()
        .setAccentColor(0x00FFFF)
        .addTextDisplayComponents((td) =>
          td.setContent(`${tick} **Added ${added} tracks to queue**`)
        );

      return reply({
        components: [container],
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
    }
  },
};

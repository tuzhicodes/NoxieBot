import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
  PermissionFlagsBits,
} from 'discord.js';
import { search } from '../../utils/music/search.js';
import {
  getPlayer,
  getConnectedNodeCount,
  waitForNode,
  getNodesConfig,
  createPlayer,
  getMusicPlayer,
  destroyPlayer,
} from '../../utils/music/player.js';
import { systemMessages } from '../../utils/system/message.js';
import emojiManager from '../../utils/system/emoji.js';
import { serializeGuild } from '../../utils/music/serialize.js';

function safeMarkdownUrl(str) {
  return String(str).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20');
}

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

    return serializeGuild(guild.id, async () => {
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

      const me = guild.members.me ?? await guild.members.fetchMe().catch(() => null);
      const perms = me ? voiceChannel.permissionsFor(me) : null;
      if (perms) {
        if (!perms.has(PermissionFlagsBits.ViewChannel) || !perms.has(PermissionFlagsBits.Connect)) {
          return systemMessages.error(`I don't have permission to join <#${voiceChannel.id}>`);
        }
        if (!voiceChannel.isStage?.() && !perms.has(PermissionFlagsBits.Speak)) {
          return systemMessages.error(`I don't have permission to speak in <#${voiceChannel.id}>`);
        }
      }

      const rawQuery = interaction
        ? interaction.options.getString('query')
        : args.join(' ');
      const query = (rawQuery || '').trim();

      if (!query) {
        return systemMessages.error('Please provide a song name or URL');
      }

      const shoukaku = getPlayer();
      if (!shoukaku) {
        return systemMessages.error('Music player not initialized. Lavalink server may not be connected.');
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
      const botVoiceId = me?.voice?.channelId ?? null;

      if (guildPlayer && botVoiceId && botVoiceId !== voiceChannel.id) {
        const botVc = guild.channels.cache.get(botVoiceId);
        const listeners = botVc?.members?.filter(m => !m.user.bot).size ?? 0;
        if (listeners > 0 && (guildPlayer.playing || guildPlayer.paused || guildPlayer.queue.current)) {
          return systemMessages.error(`I'm already playing music in <#${botVoiceId}>`);
        }
      }

      let tracks;
      try {
        tracks = await search(query, user);
      } catch (e) {
        return systemMessages.error(e.message || 'Search failed');
      }

      if (!tracks || tracks.length === 0) {
        return systemMessages.error('No results found');
      }

      if (guildPlayer && !botVoiceId) {
        await destroyPlayer(guild.id).catch(() => {});
        guildPlayer = null;
      }

      if (!guildPlayer) {
        try {
          guildPlayer = await createPlayer(guild.id, voiceChannel.id, channel.id, client);
        } catch (e) {
          return systemMessages.error(`Failed to join voice channel: ${e.message}`);
        }
      } else if (guildPlayer.voiceId !== voiceChannel.id) {
        const moved = guildPlayer.setVoiceChannel(voiceChannel.id);
        if (!moved) {
          return systemMessages.error('Failed to move to your voice channel');
        }
      }

      const leaveTimer = guildPlayer.data.get('leaveTimer');
      if (leaveTimer) {
        clearTimeout(leaveTimer);
        guildPlayer.data.delete('leaveTimer');
      }

      const activeQueue = guildPlayer.queue;
      const wasIdle = !guildPlayer.playing && !guildPlayer.paused && !guildPlayer.data.get('starting');

      if (wasIdle) {
        activeQueue.tracks = [];
        activeQueue.previous = [];
        activeQueue.currentIndex = 0;
      }

      const added = activeQueue.addMultiple(tracks);
      if (added === 0) {
        return systemMessages.error('Queue is full (max 100 tracks)');
      }

      const shouldAutoPlay = wasIdle;

      let autoPlayed = false;
      if (shouldAutoPlay) {
        guildPlayer.data.set('starting', true);
        try {
          guildPlayer.textId = channel.id;
          activeQueue.currentIndex = Math.max(0, activeQueue.tracks.length - added);
          activeQueue.save();
          const firstTrack = activeQueue.getCurrent();
          if (firstTrack) {
            await guildPlayer.play(firstTrack);
            autoPlayed = true;
          }
        } catch (e) {
          return systemMessages.error(`Failed to play: ${e.message}`);
        } finally {
          guildPlayer.data.delete('starting');
        }
      }

      if (autoPlayed) {
        if (interaction) {
          await interaction.deleteReply().catch(() => {});
        }
        return false;
      }

      const tick = emojiManager.get('main', 'tick');
      const accent = emojiManager.colour('main');

      if (added === 1) {
        const track = tracks[0];
        const title = String(track.info.title || 'Unknown').replace(/[\[\]]/g, '').slice(0, 200);
        const uri = track.info.uri;
        const label = uri && uri.length <= 1500 ? `[${title}](${safeMarkdownUrl(uri)})` : title;
        const container = new ContainerBuilder()
          .setAccentColor(accent)
          .addTextDisplayComponents((td) =>
            td.setContent(`${tick} **Added to queue:** ${label}`)
          );

        return {
          components: [container],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: { parse: [] },
          autoDeleteMs: 15000,
        };
      }

      const container = new ContainerBuilder()
        .setAccentColor(accent)
        .addTextDisplayComponents((td) =>
          td.setContent(`${tick} **Added ${added} tracks to queue**`)
        );

      return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
        autoDeleteMs: 15000,
      };
    });
  },
};

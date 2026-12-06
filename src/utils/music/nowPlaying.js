import { ContainerBuilder, MessageFlags, ButtonBuilder, ButtonStyle, SeparatorSpacingSize } from 'discord.js';
import emojiManager from '../system/emoji.js';

const npLocks = new WeakMap();

function runSerialized(player, fn) {
  const prev = npLocks.get(player) || Promise.resolve();
  const next = prev.then(fn, fn);
  npLocks.set(player, next);
  return next;
}

function isValidHttpUrl(str) {
  if (!str || typeof str !== 'string') return false;
  try {
    const u = new URL(str);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function escapeLinkText(str) {
  return String(str || 'Unknown').replace(/[\[\]]/g, '');
}

function safeMarkdownUrl(str) {
  return String(str).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20');
}

function shorten(str, maxLength) {
  const value = String(str || 'Unknown').replace(/[\[\]]/g, '');
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

function formatTime(ms, isStream = false) {
  if (isStream) return 'LIVE';
  if (!ms || ms < 0 || !Number.isFinite(ms) || ms > 86400000 * 7) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return `${hours}:${(minutes % 60).toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function trackLine(track, maxTitleLen = 55) {
  const rawTitle = escapeLinkText(track?.info?.title ?? 'Unknown');
  const title = rawTitle.length > maxTitleLen ? `${rawTitle.slice(0, maxTitleLen - 3)}...` : rawTitle;
  const uri = track?.info?.uri ?? '';
  const duration = formatTime(track?.info?.duration ?? track?.info?.length ?? 0, !!track?.info?.isStream);
  if (isValidHttpUrl(uri) && uri.length <= 1500) {
    return `**[${title}](${safeMarkdownUrl(uri)})** • ${duration}`;
  }
  return `**${title}** • ${duration}`;
}

export function buildNowPlaying(player, options = {}) {
  const disabled = !!options.disabled;
  const track = player.queue.current;
  const guildId = player.guildId;

  const isPlaying = player.playing && !player.paused;
  const duration = track?.info?.duration ?? track?.info?.length ?? 0;
  const isStream = !!track?.info?.isStream;
  const title = shorten(track?.info?.title ?? 'Unknown', 220);
  const author = shorten(track?.info?.author ?? 'Unknown', 180);
  const uri = track?.info?.uri ?? '';
  const artwork = isValidHttpUrl(track?.info?.artworkUrl) ? track.info.artworkUrl : '';
  const requesterId = track?.info?.requester;
  const requesterLabel = requesterId && requesterId !== 'Unknown' ? `<@${requesterId}>` : 'Unknown';

  const hasNext = player.queue.length > 0 || (player.loop === 'queue' && player.queue.tracks.length > 1);
  const hasPrev = player.queue.currentIndex > 0 || (player.loop === 'queue' && player.queue.tracks.length > 1);

  const playPauseEmoji = isPlaying ? emojiManager.get('music', 'pause') : emojiManager.get('music', 'play');
  const playPauseStyle = isPlaying ? ButtonStyle.Secondary : ButtonStyle.Success;

  const container = new ContainerBuilder()
    .setAccentColor(emojiManager.colour('main'));

  const headerEmoji = isPlaying ? emojiManager.get('music', 'nowplaying') : emojiManager.get('music', 'pause');
  const headerText = isPlaying ? 'Now Playing' : 'Paused';
  const titleLine = isValidHttpUrl(uri) && uri.length <= 1500
    ? `**[${title}](${safeMarkdownUrl(uri)})**`
    : `**${title}**`;
  const liveEmoji = emojiManager.get('music', 'live');
  const durationText = isStream ? `${liveEmoji} LIVE` : `\`${formatTime(duration)}\``;
  const body = `${titleLine}\n\n> **${author} • ${durationText}**\n> **Request :** ${requesterLabel}`;

  container.addTextDisplayComponents((td) =>
    td.setContent(`### ${headerEmoji} ${headerText}`)
  );

  if (artwork) {
    container.addSectionComponents((section) => {
      section.addTextDisplayComponents((td) => td.setContent(body));
      section.setThumbnailAccessory((thumb) => thumb.setURL(artwork));
      return section;
    });
  } else {
    container.addTextDisplayComponents((td) => td.setContent(body));
  }

  container
    .addSeparatorComponents((sb) => sb.setSpacing(SeparatorSpacingSize.Large))
    .addActionRowComponents((arb) =>
      arb.setComponents(
        new ButtonBuilder()
          .setCustomId(`music:previous:${guildId}`)
          .setEmoji(emojiManager.get('music', 'prev'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(disabled || !hasPrev),
        new ButtonBuilder()
          .setCustomId(`music:playpause:${guildId}`)
          .setEmoji(playPauseEmoji)
          .setStyle(playPauseStyle)
          .setDisabled(disabled),
        new ButtonBuilder()
          .setCustomId(`music:skip:${guildId}`)
          .setEmoji(emojiManager.get('music', 'next'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(disabled || !hasNext),
        new ButtonBuilder()
          .setCustomId(`music:stop:${guildId}`)
          .setEmoji(emojiManager.get('music', 'stop'))
          .setStyle(ButtonStyle.Danger)
          .setDisabled(disabled),
        new ButtonBuilder()
          .setCustomId(`music:noop:${guildId}`)
          .setEmoji(emojiManager.get('music', 'noop'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(true)
      )
    );

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] },
  };
}

export function buildQueueCard(player, page = 1) {
  const dot = emojiManager.get('main', 'dot');
  const queueEmoji = emojiManager.get('music', 'queue');
  const playEmoji = emojiManager.get('music', 'play');
  const requestEmoji = emojiManager.get('music', 'requester');
  const guildId = player.guildId;
  const perPage = 10;

  const upcoming = [...player.queue];
  const total = upcoming.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  page = Math.min(Math.max(1, page), totalPages);

  const start = (page - 1) * perPage;
  const slice = upcoming.slice(start, start + perPage);
  const current = player.queue.current;

  const container = new ContainerBuilder()
    .setAccentColor(emojiManager.colour('main'))
    .addTextDisplayComponents((td) =>
      td.setContent(`### ${queueEmoji} Queue • ${total} in queue • Page ${page}/${totalPages}`)
    );

  if (current) {
    container.addTextDisplayComponents((td) =>
      td.setContent(`${dot} ${playEmoji} Now: ${trackLine(current, 45)}`)
    );
  }

  if (total === 0) {
    container.addTextDisplayComponents((td) =>
      td.setContent(`${dot} No upcoming tracks`)
    );
  } else {
    const lines = slice.map((track, i) =>
      `\`${start + i + 1}.\` ${trackLine(track, 45)} • ${requestEmoji} ${track?.info?.requesterTag ?? 'Unknown'}`
    ).join('\n');
    container.addTextDisplayComponents((td) =>
      td.setContent(lines)
    );
  }

  container
    .addSeparatorComponents((sb) => sb.setSpacing(SeparatorSpacingSize.Large))
    .addActionRowComponents((arb) =>
      arb.setComponents(
        new ButtonBuilder()
          .setCustomId(`music:qpage:1:${guildId}`)
          .setLabel('First')
          .setEmoji(emojiManager.get('button', 'first'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(page <= 1),
        new ButtonBuilder()
          .setCustomId(`music:qpage:${page - 1}:${guildId}`)
          .setLabel('Prev')
          .setEmoji(emojiManager.get('button', 'back'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(page <= 1),
        new ButtonBuilder()
          .setCustomId(`music:qpage:${page + 1}:${guildId}`)
          .setLabel('Next')
          .setEmoji(emojiManager.get('button', 'next'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(page >= totalPages),
        new ButtonBuilder()
          .setCustomId(`music:qpage:${totalPages}:${guildId}`)
          .setLabel('Last')
          .setEmoji(emojiManager.get('button', 'last'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(page >= totalPages)
      )
    );

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    allowedMentions: { parse: [] },
  };
}

export function buildStoppedCard(guildId) {
  const container = new ContainerBuilder()
    .setAccentColor(emojiManager.colour('main'))
    .addTextDisplayComponents((td) =>
      td.setContent(`${emojiManager.get('music', 'stop')} **Stopped**`)
    )
    .addSeparatorComponents((sb) => sb.setSpacing(SeparatorSpacingSize.Large))
    .addActionRowComponents((arb) =>
      arb.setComponents(
        new ButtonBuilder()
          .setCustomId(`music:previous:${guildId}`)
          .setEmoji(emojiManager.get('music', 'prev'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(true),
        new ButtonBuilder()
          .setCustomId(`music:playpause:${guildId}`)
          .setEmoji(emojiManager.get('music', 'pause'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(true),
        new ButtonBuilder()
          .setCustomId(`music:skip:${guildId}`)
          .setEmoji(emojiManager.get('music', 'next'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(true),
        new ButtonBuilder()
          .setCustomId(`music:stop:${guildId}`)
          .setEmoji(emojiManager.get('music', 'stop'))
          .setStyle(ButtonStyle.Danger)
          .setDisabled(true),
        new ButtonBuilder()
          .setCustomId(`music:noop:${guildId}`)
          .setEmoji(emojiManager.get('music', 'noop'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(true)
      )
    );

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] },
  };
}

export function buildError(message) {
  const errorEmoji = emojiManager.get('main', 'error');

  const container = new ContainerBuilder()
    .setAccentColor(emojiManager.colour('error'))
    .addTextDisplayComponents((td) =>
      td.setContent(`${errorEmoji} ${message}`)
    );

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    allowedMentions: { parse: [] },
    autoDeleteMs: 10000,
  };
}

export function updateNowPlayingMessage(player, client) {
  return runSerialized(player, async () => {
    try {
      if (!player.queue.current || player.data.get('destroying')) return;
      const channelId = player.data.get('npChannelId') || player.textId;
      const msgId = player.data.get('npMessageId');
      if (!channelId || !client) return;

      const channel = client.channels.cache.get(channelId) || await client.channels.fetch(channelId).catch(() => null);
      if (!channel) return;

      const payload = buildNowPlaying(player);

      if (msgId) {
        const msg = await channel.messages.fetch(msgId).catch(() => null);
        if (msg) {
          await msg.edit(payload).catch(() => {});
          return;
        }
      }

      const sent = await channel.send(payload).catch(() => null);
      if (sent) {
        player.data.set('npMessageId', sent.id);
        player.data.set('npChannelId', channel.id);
      }
    } catch (e) {
      console.error('[Music] Failed to update NowPlaying:', e.message);
    }
  });
}

export function deleteNowPlayingMessage(player, client) {
  return runSerialized(player, async () => {
    try {
      const channelId = player.data.get('npChannelId') || player.textId;
      const msgId = player.data.get('npMessageId');
      player.data.delete('npMessageId');
      player.data.delete('npChannelId');
      if (!channelId || !msgId || !client) return;

      const channel = client.channels.cache.get(channelId) || await client.channels.fetch(channelId).catch(() => null);
      if (channel) {
        await channel.messages.delete(msgId).catch(() => {});
      }
    } catch {}
  });
}

export function markNowPlayingStopped(player, client) {
  return runSerialized(player, async () => {
    try {
      const channelId = player.data.get('npChannelId') || player.textId;
      const msgId = player.data.get('npMessageId');
      player.data.delete('npMessageId');
      player.data.delete('npChannelId');
      if (!channelId || !msgId || !client) return;

      const channel = client.channels.cache.get(channelId) || await client.channels.fetch(channelId).catch(() => null);
      if (!channel) return;
      const msg = await channel.messages.fetch(msgId).catch(() => null);
      if (msg) {
        const payload = player.queue.current
          ? buildNowPlaying(player, { disabled: true })
          : buildStoppedCard(player.guildId);
        await msg.edit(payload).catch(() => {});
      }
    } catch {}
  });
}

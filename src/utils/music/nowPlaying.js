import { ContainerBuilder, MessageFlags, ButtonBuilder, ButtonStyle, SeparatorBuilder, SeparatorSpacingSize } from 'discord.js';
import emojiManager from '../system/emoji.js';

function formatTime(ms) {
  if (!ms || ms < 0) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const hours = Math.floor(minutes / 60);
  if (hours > 0) return `${hours}:${(minutes % 60).toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}



function trackLine(track) {
  const title = track?.info?.title ?? 'Unknown';
  const uri = track?.info?.uri ?? '';
  const duration = formatTime(track?.info?.duration ?? track?.info?.length ?? 0);
  return `**[${title}](${uri})** • ${duration}`;
}

export function buildNowPlaying(player) {
  const track = player.queue.current;
  const guildId = player.guildId;

  const isPlaying = player.playing ?? false;
  const position = player.position ?? 0;
  const duration = track?.info?.duration ?? track?.info?.length ?? 0;
  const title = track?.info?.title ?? 'Unknown';
  const author = track?.info?.author ?? 'Unknown';
  const uri = track?.info?.uri ?? '';
  const artwork = track?.info?.artworkUrl ?? '';

  const hasNext = player.queue.length > 0;
  const hasPrev = player.queue.currentIndex > 0 || player.loop === 'queue';

  const playPauseEmoji = isPlaying ? emojiManager.get('music', 'pause') : emojiManager.get('music', 'play');
  const playPauseStyle = isPlaying ? ButtonStyle.Secondary : ButtonStyle.Success;

  const container = new ContainerBuilder()
    .setAccentColor(0x00FFFF);

  const npEmoji = emojiManager.get('music', 'nowplaying');
  const body = `**[${title}](${uri})**\n\n> **${author} • \`${formatTime(duration)}\`**\n> **Request :** <@${track?.info?.requester ?? 'Unknown'}>`;

  container.addTextDisplayComponents((td) =>
    td.setContent(`### ${npEmoji} Now Playing`)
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
          .setDisabled(!hasPrev),
        new ButtonBuilder()
          .setCustomId(`music:playpause:${guildId}`)
          .setEmoji(playPauseEmoji)
          .setStyle(playPauseStyle),
        new ButtonBuilder()
          .setCustomId(`music:skip:${guildId}`)
          .setEmoji(emojiManager.get('music', 'next'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(!hasNext),
        new ButtonBuilder()
          .setCustomId(`music:stop:${guildId}`)
          .setEmoji(emojiManager.get('music', 'stop'))
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId(`music:noop:${guildId}`)
          .setEmoji(emojiManager.get('music', 'noop'))
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(true)
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(true)
      )
    );

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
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
    .setAccentColor(0x00FFFF)
    .addTextDisplayComponents((td) =>
      td.setContent(`### ${queueEmoji} Queue • ${total} in queue • Page ${page}/${totalPages}`)
    );

  if (current) {
    container.addTextDisplayComponents((td) =>
      td.setContent(`${dot} ${playEmoji} Now: ${trackLine(current)}`)
    );
  }

  if (total === 0) {
    container.addTextDisplayComponents((td) =>
      td.setContent(`${dot} No upcoming tracks`)
    );
  } else {
    const lines = slice.map((track, i) =>
      `\`${start + i + 1}.\` ${trackLine(track)} • ${requestEmoji} ${track?.info?.requesterTag ?? 'Unknown'}`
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
  };
}

export function buildStoppedCard(guildId) {
  const container = new ContainerBuilder()
    .setAccentColor(0x00FFFF)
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
          .setDisabled(true)
      )
    );

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
  };
}

export function buildError(message) {
  const errorEmoji = emojiManager.get('main', 'error');

  const container = new ContainerBuilder()
    .setAccentColor(0xFF0000)
    .addTextDisplayComponents((td) =>
      td.setContent(`${errorEmoji} ${message}`)
    );

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  };
}

import { ContainerBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, SeparatorBuilder, SeparatorSpacingSize } from 'discord.js';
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

function getLoopEmoji(mode) {
  switch (mode) {
    case 'track': return '🔂';
    case 'queue': return '🔁';
    default: return '➡️';
  }
}

function getLoopStyle(mode) {
  switch (mode) {
    case 'track': return ButtonStyle.Primary;
    case 'queue': return ButtonStyle.Success;
    default: return ButtonStyle.Secondary;
  }
}

function trackLine(track) {
  const title = track?.info?.title ?? 'Unknown';
  const uri = track?.info?.uri ?? '';
  const duration = formatTime(track?.info?.duration ?? 0);
  return `**[${title}](${uri})** • ${duration}`;
}

export function buildNowPlaying(player) {
  const dot = emojiManager.get('main', 'dot');
  const track = player.queue.current;
  const guildId = player.guildId;

  const isPlaying = player.playing ?? false;
  const position = player.position ?? 0;
  const duration = track?.info?.duration ?? 0;
  const title = track?.info?.title ?? 'Unknown';
  const author = track?.info?.author ?? 'Unknown';
  const uri = track?.info?.uri ?? '';
  const artwork = track?.info?.artworkUrl ?? '';
  const source = track?.info?.sourceName ?? 'youtube';
  const requester = track?.info?.requesterTag ?? 'Unknown';

  const hasPrev = (player.queue.previous?.length ?? 0) > 0;
  const hasNext = player.queue.length > 0;
  const upcoming = player.queue.length;

  const container = new ContainerBuilder()
    .setAccentColor(0x00FFFF);

  if (artwork) {
    container.addMediaGalleryComponents((mgb) =>
      mgb.addMediaGalleryItems((mgi) =>
        mgi.setMedia({ url: artwork })
      )
    );
  }

  const playPauseEmoji = isPlaying ? '⏸️' : '▶️';
  const playPauseStyle = isPlaying ? ButtonStyle.Secondary : ButtonStyle.Success;

  container
    .addTextDisplayComponents((td) =>
      td.setContent(`### ▶️ Now Playing${isPlaying ? '' : ' (Paused)'}`)
    )
    .addTextDisplayComponents((td) =>
      td.setContent(`${dot} **[${title}](${uri})**`)
    )
    .addTextDisplayComponents((td) =>
      td.setContent(`${dot} 👤 ${author} • \`${formatTime(position)} / ${formatTime(duration)}\` • ${source}`)
    )
    .addTextDisplayComponents((td) =>
      td.setContent(`${dot} 📥 Requested by: **${requester}** • 📋 Upcoming: **${upcoming}** • Loop: ${getLoopEmoji(player.loop)}`)
    )
    .addSeparatorComponents((sb) => sb.setSpacing(SeparatorSpacingSize.Large))
    .addActionRowComponents((arb) =>
      arb.setComponents(
        new ButtonBuilder()
          .setCustomId(`music:prev:${guildId}`)
          .setLabel('Prev')
          .setEmoji('⏮️')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(!hasPrev),
        new ButtonBuilder()
          .setCustomId(`music:playpause:${guildId}`)
          .setLabel(isPlaying ? 'Pause' : 'Resume')
          .setEmoji(playPauseEmoji)
          .setStyle(playPauseStyle),
        new ButtonBuilder()
          .setCustomId(`music:skip:${guildId}`)
          .setLabel('Skip')
          .setEmoji('⏭️')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(!hasNext),
        new ButtonBuilder()
          .setCustomId(`music:queue:${guildId}`)
          .setLabel('Queue')
          .setEmoji('📋')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`music:loop:${guildId}`)
          .setLabel('Loop')
          .setEmoji(getLoopEmoji(player.loop))
          .setStyle(getLoopStyle(player.loop)),
        new ButtonBuilder()
          .setCustomId(`music:stop:${guildId}`)
          .setLabel('Stop')
          .setEmoji('⏹️')
          .setStyle(ButtonStyle.Danger)
      )
    );

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
  };
}

export function buildQueueCard(player, page = 1) {
  const dot = emojiManager.get('main', 'dot');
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
      td.setContent(`### 📋 Queue • ${total} in queue • Page ${page}/${totalPages}`)
    );

  if (current) {
    container.addTextDisplayComponents((td) =>
      td.setContent(`${dot} ▶️ Now: ${trackLine(current)}`)
    );
  }

  if (total === 0) {
    container.addTextDisplayComponents((td) =>
      td.setContent(`${dot} No upcoming tracks`)
    );
  } else {
    const lines = slice.map((track, i) =>
      `\`${start + i + 1}.\` ${trackLine(track)} • 📥 ${track?.info?.requesterTag ?? 'Unknown'}`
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
          .setEmoji('⏪')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(page <= 1),
        new ButtonBuilder()
          .setCustomId(`music:qpage:${page - 1}:${guildId}`)
          .setLabel('Prev')
          .setEmoji('◀️')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(page <= 1),
        new ButtonBuilder()
          .setCustomId(`music:qpage:${page + 1}:${guildId}`)
          .setLabel('Next')
          .setEmoji('▶️')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(page >= totalPages),
        new ButtonBuilder()
          .setCustomId(`music:qpage:${totalPages}:${guildId}`)
          .setLabel('Last')
          .setEmoji('⏩')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(page >= totalPages)
      )
    );

  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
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

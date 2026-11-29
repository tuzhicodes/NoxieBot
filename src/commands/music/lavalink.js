import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
  TextDisplayBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SeparatorBuilder,
  SeparatorSpacingSize,
} from 'discord.js';
import { systemMessages } from '../../utils/system/message.js';
import { getPlayer, getNodesConfig, addNode, removeNode, reconnectPlayer, isPlayerReady } from '../../utils/music/player.js';
import emojiManager from '../../utils/system/emoji.js';

export const slashData = new SlashCommandBuilder()
  .setName('lavalink')
  .setDescription('Manage Lavalink nodes')
  .addSubcommand(sub =>
    sub.setName('add')
      .setDescription('Add a Lavalink node (Owner only)')
      .addStringOption(opt => opt.setName('name').setDescription('Node name').setRequired(true))
      .addStringOption(opt => opt.setName('host').setDescription('Host address').setRequired(true))
      .addIntegerOption(opt => opt.setName('port').setDescription('Port number').setRequired(true))
      .addStringOption(opt => opt.setName('password').setDescription('Password').setRequired(true))
      .addBooleanOption(opt => opt.setName('secure').setDescription('Use HTTPS/WSS').setRequired(false))
  )
  .addSubcommand(sub =>
    sub.setName('remove')
      .setDescription('Remove a Lavalink node (Owner only)')
      .addStringOption(opt => opt.setName('name').setDescription('Node name').setRequired(true))
  )
  .addSubcommand(sub =>
    sub.setName('stats')
      .setDescription('Show Lavalink stats')
  )
  .addSubcommand(sub =>
    sub.setName('reconnect')
      .setDescription('Reconnect to Lavalink nodes (Owner only)')
  );

function isOwner(userId) {
  return userId === process.env.OWNER_ID;
}

function buildStatsContainer(stats) {
  const dot = emojiManager.get('main', 'dot');
  const loading = emojiManager.get('main', 'loading');

  const container = new ContainerBuilder()
    .setAccentColor(0x00FFFF)
    .addTextDisplayComponents((td) =>
      td.setContent(`### ${loading} Lavalink Stats`)
    );

  if (!stats.nodes || stats.nodes.length === 0) {
    container.addTextDisplayComponents((td) =>
      td.setContent(`${dot} Status: **Disconnected** • 0/0 Online`)
    );
    container.addTextDisplayComponents((td) =>
      td.setContent(`${dot} Nodes configured: ${stats.nodesConfig}/5`)
    );
    return { components: [container], flags: MessageFlags.IsComponentsV2 };
  }

  const allConnected = stats.onlineNodes === stats.totalNodes && stats.totalNodes > 0;
  container.addTextDisplayComponents((td) =>
    td.setContent(`${dot} Status: **${allConnected ? 'Connected' : 'Disconnected'}** • ${stats.onlineNodes}/${stats.totalNodes} Online`)
  );

  stats.nodes.forEach((n) => {
    container.addSeparatorComponents((sep) =>
      sep.setSpacing(SeparatorSpacingSize.Small)
    );
    const statusEmoji = n.connected ? emojiManager.get('music', 'online') : emojiManager.get('music', 'offline');
    container.addTextDisplayComponents((td) =>
      td.setContent(`${statusEmoji} **${n.name}** - ${n.status}\n-# > **Players: ${n.players.toLocaleString()} | CPU: ${n.cpu}% | RAM: ${(n.memory / 1024 / 1024).toFixed(2)}MB**`)
    );
  });

  container.addTextDisplayComponents((td) =>
    td.setContent(`${dot} Total players: ${stats.totalPlayers.toLocaleString()} | Nodes: ${stats.nodesConfig}/5`)
  );

  return { components: [container], flags: MessageFlags.IsComponentsV2 };
}

export default {
  name: 'lavalink',
  description: 'Manage Lavalink nodes',
  aliases: { lls: 'stats', ll: 'stats', llr: 'reconnect' },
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

    const subcommand = interaction
      ? interaction.options.getSubcommand()
      : (args[0] || (context.triggeredBy ? this.aliases?.[context.triggeredBy] : null));

    const reply = async (payload) => {
      if (interaction) {
        if (interaction.replied || interaction.deferred) return interaction.editReply(payload);
        return interaction.reply(payload);
      }
      return msg.reply(payload);
    };

    switch (subcommand) {
      case 'add': {
        if (!isOwner(user.id)) {
          return systemMessages.error('Only the bot owner can add Lavalink nodes');
        }

        const name = interaction?.options.getString('name') ?? args[1];
        const host = interaction?.options.getString('host') ?? args[2];
        const port = interaction?.options.getInteger('port') ?? parseInt(args[3]);
        const password = interaction?.options.getString('password') ?? args[4];
        const secure = interaction?.options.getBoolean('secure') ?? (args[5] === 'true');

        if (!name || !host || !port || !password) {
          return systemMessages.error('Usage: /lavalink add <name> <host> <port> <password> [secure]');
        }

        const config = { name, host, port, password, secure };
        try {
          await addNode(config);
        } catch (e) {
          return systemMessages.error(e.message);
        }

        return systemMessages.warn(`Added Lavalink node: **${name}**`);
      }

      case 'remove': {
        if (!isOwner(user.id)) {
          return systemMessages.error('Only the bot owner can remove Lavalink nodes');
        }

        const name = interaction?.options.getString('name') ?? args[1];
        if (!name) {
          return systemMessages.error('Please provide a node name to remove');
        }

        const removed = await removeNode(name);

        if (!removed) {
          return systemMessages.error(`Node **${name}** not found`);
        }
        return systemMessages.warn(`Removed Lavalink node: **${name}**`);
      }

      case 'stats': {
        const player = getPlayer();
        const nodesConfig = getNodesConfig();
        let nodes = [];
        let connected = false;
        let totalPlayers = 0;
        let onlineNodes = 0;

        if (player && player.nodes) {
          connected = true;
          for (const [name, node] of player.nodes) {
            let isConnected = node.state === 1;
            let nodeStats = node.stats || {};

            try {
              const restStats = await node.rest.stats();
              if (restStats) {
                nodeStats = restStats;
                isConnected = true;
              }
            } catch {}

            const nodePlayers = nodeStats.players ?? 0;
            if (isConnected) onlineNodes++;
            nodes.push({
              name,
              connected: isConnected,
              status: isConnected ? 'Online' : 'Offline',
              players: nodePlayers,
              cpu: Math.min(100, Math.max(0, Math.round((nodeStats.cpu?.systemLoad ?? 0) * 10) / 10)),
              memory: nodeStats.memory?.used ?? 0,
            });
            totalPlayers += nodePlayers;
          }
        }

        const statsData = { connected, nodes, totalPlayers, nodesConfig: nodesConfig.length, onlineNodes, totalNodes: nodes.length };
        return reply(buildStatsContainer(statsData));
      }

      case 'reconnect': {
        if (!isOwner(user.id)) {
          return systemMessages.error('Only the bot owner can reconnect Lavalink');
        }

        await reply({ content: `${emojiManager.get('main', 'loading')} Reconnecting to Lavalink nodes...`, flags: MessageFlags.Ephemeral });
        await reconnectPlayer(client);
        if (interaction) {
          return interaction.followUp({ content: `${emojiManager.get('main', 'tick')} Reconnection attempted`, flags: MessageFlags.Ephemeral });
        }
        return msg.reply({ content: `${emojiManager.get('main', 'tick')} Reconnection attempted` });
      }

      default:
        return systemMessages.error('Unknown subcommand. Use: add, remove, stats, reconnect');
    }
  },
};
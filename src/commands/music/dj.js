import {
  SlashCommandBuilder,
  MessageFlags,
  ContainerBuilder,
  PermissionFlagsBits,
} from 'discord.js';
import { systemMessages } from '../../utils/system/message.js';
import emojiManager from '../../utils/system/emoji.js';
import { getDJRole, setDJRole, clearDJRole, isDJ } from '../../utils/music/djrole.js';

export const slashData = new SlashCommandBuilder()
  .setName('dj')
  .setDescription('Manage DJ role for music commands')
  .addSubcommand(sub =>
    sub.setName('setup')
      .setDescription('Create or set DJ role')
      .addRoleOption(option =>
        option.setName('role')
          .setDescription('The role to use as DJ (creates new if not provided)')
          .setRequired(false)
      )
  )
  .addSubcommand(sub =>
    sub.setName('remove')
      .setDescription('Remove DJ role requirement')
  )
  .addSubcommand(sub =>
    sub.setName('info')
      .setDescription('Show current DJ role settings')
  );

export default {
  name: 'dj',
  description: 'Manage DJ role for music commands',
  slashData,
  async execute(args, context) {
    const msg = context?.message;
    const interaction = context?.interaction;
    const guild = msg?.guild ?? interaction?.guild;
    const user = msg?.author ?? interaction?.user;

    if (!guild) {
      return systemMessages.error('This command can only be used in a server');
    }

    const member = msg?.member ?? await guild.members.fetch(user.id).catch(() => null);
    if (!member) {
      return systemMessages.error('Could not fetch member information');
    }

    if (!member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return systemMessages.error('You need Manage Server permission to use this command');
    }

    const subcommand = interaction?.options?.getSubcommand() || args[0]?.toLowerCase();

    if (!subcommand || subcommand === 'info') {
      const djRoleId = getDJRole(guild.id);
      const tick = emojiManager.get('main', 'tick');
      const accent = emojiManager.colour('main');

      let content;
      if (!djRoleId) {
        content = `${tick} **DJ Role:** Not configured\n\nAnyone can use music commands.\n\nUse \`/dj setup\` to create a DJ role.`;
      } else {
        const role = guild.roles.cache.get(djRoleId);
        if (role) {
          content = `${tick} **DJ Role:** <@&${djRoleId}>\n\nOnly users with this role or Manage Server permission can control music.`;
        } else {
          content = `${tick} **DJ Role:** Role not found (ID: ${djRoleId})\n\nUse \`/dj remove\` to clear or \`/dj setup\` to set a new role.`;
        }
      }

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
    }

    if (subcommand === 'setup') {
      const role = interaction?.options?.getRole('role') || null;

      let djRole;
      if (role) {
        djRole = role;
      } else {
        const existingRole = guild.roles.cache.find(r => r.name === 'DJ');
        if (existingRole) {
          djRole = existingRole;
        } else {
          try {
            djRole = await guild.roles.create({
              name: 'DJ',
              color: 0x9b59b6,
              reason: 'DJ role for music bot',
            });
          } catch (e) {
            return systemMessages.error(`Failed to create DJ role: ${e.message}`);
          }
        }
      }

      setDJRole(guild.id, djRole.id);

      const tick = emojiManager.get('main', 'tick');
      const accent = emojiManager.colour('main');

      const container = new ContainerBuilder()
        .setAccentColor(accent)
        .addTextDisplayComponents((td) =>
          td.setContent(`${tick} DJ role set to <@&${djRole.id}>\n\nOnly users with this role or Manage Server permission can now control music.`)
        );

      return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
      };
    }

    if (subcommand === 'remove') {
      const djRoleId = getDJRole(guild.id);
      if (!djRoleId) {
        return systemMessages.warn('No DJ role is currently configured');
      }

      clearDJRole(guild.id);

      const tick = emojiManager.get('main', 'tick');
      const accent = emojiManager.colour('main');

      const container = new ContainerBuilder()
        .setAccentColor(accent)
        .addTextDisplayComponents((td) =>
          td.setContent(`${tick} DJ role requirement removed\n\nAnyone can now use music commands.`)
        );

      return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [] },
      };
    }

    return systemMessages.error('Invalid subcommand. Use: setup, remove, or info');
  },
};

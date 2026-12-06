import { ContainerBuilder, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { systemMessages } from '../utils/system/message.js';
import emojiManager from '../utils/system/emoji.js';

export const slashData = new SlashCommandBuilder()
  .setName('help')
  .setDescription('Show available commands')
  .addStringOption(option =>
    option.setName('command')
      .setDescription('Show details for one command')
      .setRequired(false)
  );

function uniqueCommands(commands) {
  return [...new Map([...commands.values()].map(command => [command.name, command])).values()]
    .sort((a, b) => a.name.localeCompare(b.name));
}

function buildHelp(text) {
  const container = new ContainerBuilder()
    .setAccentColor(emojiManager.colour('main'))
    .addTextDisplayComponents(display => display.setContent(text));
  return {
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: { parse: [] },
  };
}

export default {
  name: 'help',
  description: 'Show available commands',
  slashData,
  ephemeral: true,
  execute(args, context) {
    const commands = uniqueCommands(context.commands);
    const interaction = context?.interaction;
    const rawName = interaction ? interaction.options.getString('command') : args.join(' ');
    const commandName = rawName?.trim().toLowerCase();

    if (commandName) {
      const command = context.commands.get(commandName);
      if (!command) return systemMessages.warn(`Unknown command: \`${commandName}\``);
      const aliases = command.aliases
        ? `\nAliases: ${Array.isArray(command.aliases) ? command.aliases : Object.keys(command.aliases).join(', ')}`
        : '';
      return buildHelp(`### ${command.name}\n${command.description || 'No description available.'}\n\nPrefix: \`${process.env.BOT_PREFIX?.trim() || '!'}${command.name}\`\nSlash: \`/${command.name}\`${aliases}`);
    }

    const prefix = process.env.BOT_PREFIX?.trim() || '!';
    const lines = commands.map(command =>
      `\`${prefix}${command.name}\`  •  \`/${command.name}\`  —  ${command.description || 'No description'}`
    );
    return buildHelp(`### Commands\n${lines.join('\n')}`);
  },
};

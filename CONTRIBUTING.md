# Contributing to Noxie Music Bot

First off, thank you for considering contributing to Noxie! It's people like you that make this bot better for everyone.

## Code of Conduct

This project follows a simple code of conduct:
- Be respectful and considerate
- Welcome newcomers and help them learn
- Accept constructive criticism gracefully
- Focus on what's best for the community

## How Can I Contribute?

### Reporting Bugs

Before creating bug reports, please check existing issues to avoid duplicates. When you create a bug report, include as many details as possible:

**Use this template:**
```markdown
**Describe the bug**
A clear description of what the bug is.

**To Reproduce**
Steps to reproduce the behavior:
1. Use command '...'
2. See error

**Expected behavior**
What you expected to happen.

**Environment:**
- Node.js version
- Discord.js version
- Lavalink version
- OS

**Additional context**
Any other information about the problem.
```

### Suggesting Features

Feature suggestions are welcome! Before suggesting, check if it's already been proposed. When suggesting:

1. **Use a clear title** that describes the feature
2. **Explain the use case** - why is this feature needed?
3. **Describe the solution** - how should it work?
4. **Consider alternatives** - are there other ways to solve this?

### Pull Requests

#### Getting Started

1. Fork the repository
2. Clone your fork:
   ```bash
   git clone https://github.com/yourusername/noxie-music-bot.git
   ```
3. Create a branch:
   ```bash
   git checkout -b feature/my-new-feature
   ```

#### Development Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file for testing:
   ```env
   BOT_TOKEN=your_test_bot_token
   OWNER_ID=your_discord_id
   BOT_PREFIX=!
   TEST_GUILD_ID=your_test_server_id
   ```

3. Set up a Lavalink server for testing

#### Making Changes

**Follow these guidelines:**

- **Code Style:**
  - Use ES6+ features (async/await, arrow functions, etc.)
  - Use `const` and `let`, never `var`
  - Use strict equality (`===`, `!==`)
  - Add proper error handling
  - No unused variables

- **Naming Conventions:**
  - `camelCase` for variables and functions
  - `PascalCase` for classes
  - Descriptive names (avoid `a`, `b`, `x`, etc.)

- **Documentation:**
  - Update README.md if adding features
  - Add JSDoc comments for complex functions
  - Document command usage clearly

- **Testing:**
  - Run `npm test` before committing
  - Test commands in a real Discord server
  - Verify error handling works

#### Commit Messages

Write clear commit messages:
- Use present tense ("Add feature" not "Added feature")
- Use imperative mood ("Move cursor to..." not "Moves cursor to...")
- Keep first line under 72 characters
- Reference issues and PRs when relevant

**Examples:**
```
Add 8D audio filter command
Fix vote skip counting bot users
Update README with new commands
```

#### Submitting Pull Requests

1. **Update your branch** with latest main:
   ```bash
   git fetch upstream
   git rebase upstream/main
   ```

2. **Run tests:**
   ```bash
   npm test
   ```

3. **Push your changes:**
   ```bash
   git push origin feature/my-new-feature
   ```

4. **Open a Pull Request** with:
   - Clear title describing the change
   - Description of what changed and why
   - Reference any related issues
   - Screenshots if UI changes

### Adding New Commands

When adding a new command:

1. **Create command file** in appropriate directory:
   - Music commands: `src/commands/music/`
   - Other commands: `src/commands/`

2. **Follow command structure:**
   ```javascript
   import { SlashCommandBuilder } from 'discord.js';
   import { systemMessages } from '../../utils/system/message.js';

   export const slashData = new SlashCommandBuilder()
     .setName('commandname')
     .setDescription('What the command does');

   export default {
     name: 'commandname',
     description: 'What the command does',
     aliases: ['alias1', 'alias2'],
     slashData,
     async execute(args, context) {
       // Command logic here
       return systemMessages.success('Command executed!');
     },
   };
   ```

3. **Handle errors properly:**
   ```javascript
   try {
     // Your code
   } catch (error) {
     return systemMessages.error(`Failed: ${error.message}`);
   }
   ```

4. **Add DJ check if needed:**
   ```javascript
   import { checkDJ } from '../../utils/music/command.js';
   
   const hasDJ = await checkDJ(context);
   if (!hasDJ) {
     return systemMessages.error('DJ role required for this command');
   }
   ```

### Adding Audio Filters

To add a new audio filter:

1. **Create command** in `src/commands/music/`:
   ```javascript
   export default {
     name: 'myfilter',
     async execute(args, context) {
       const player = getMusicPlayer(guild.id);
       await player.setFilter('myfilter', enabled);
     },
   };
   ```

2. **Add filter logic** in `src/utils/music/player.js`:
   ```javascript
   if (qualityFilters.myfilter) {
     filters.myFilterConfig = { /* config */ };
   }
   ```

3. **Update createPlayer** to restore filter on reconnect

4. **Test thoroughly** with different audio sources

## Project Organization

```
src/
├── commands/          # Command handlers
│   └── music/        # Music-specific commands
├── events/           # Discord event listeners
│   └── music/        # Music event handlers
└── utils/            # Shared utilities
    ├── music/        # Music player logic
    └── system/       # System utilities
```

## Testing

### Running Tests
```bash
npm test                    # Run all tests
npm test -- --watch        # Watch mode
```

### Manual Testing Checklist
Before submitting a PR, test:
- [ ] Command works with slash commands
- [ ] Command works with prefix commands
- [ ] Error messages are clear
- [ ] Permissions are checked properly
- [ ] DJ role system works if applicable
- [ ] No console errors or warnings
- [ ] Bot responds within reasonable time

## Resources

- [discord.js Guide](https://discordjs.guide/)
- [discord.js Documentation](https://discord.js.org/)
- [Lavalink Documentation](https://lavalink.dev/)
- [Shoukaku Documentation](https://github.com/Deivu/Shoukaku)

## Questions?

Feel free to:
- Open an issue for general questions
- Use GitHub Discussions for feature discussions
- Check existing issues for similar questions

## Recognition

Contributors will be:
- Listed in the project contributors
- Mentioned in release notes for significant contributions
- Appreciated in the community

Thank you for contributing! 🎉

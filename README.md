# Noxie™ Discord Bot

Lightweight Discord bot framework with advanced logging, singleton lock, and modular command structure. Built with discord.js v14, TypeScript-free ESM modules, and zero external config files beyond environment variables.

**Music System**: Planned for future implementation. Currently removed to keep core lightweight. Dependencies retained in package.json (kazagumo, shoukaku, play-dl) for future integration.

## Architecture

### Core Components

**index.js** - Single entry point. Initializes logger, loads commands and events, starts Discord client, handles message prefix and interaction routing. Voice intents disabled, music system planned for future.

**src/utils/logger.js** - Advanced logging system. Creates timestamped log files in `config/logs/` with format `bot-YYYY-MM-DD_HH-MM-SS.log`. Keeps maximum 5 files, auto-deletes oldest on new startup. Overrides console methods to capture all output including uncaught exceptions and unhandled rejections. Graceful shutdown on SIGINT, SIGTERM, and process exit.

**src/commands/ping.js** - Example command. Returns websocket latency in Components V2 container.

**src/commands/** - Auto-loaded command files. Each exports default object with `name`, `description`, and `execute(args, context)` returning Components V2 payload or `false` to suppress auto-send.

**src/events/** - Auto-loaded event handlers. Each exports default object with `name` and `execute(...args, context)`. Registered via EventManager.

**src/utils/logger.js** - Self-contained logging class. Creates `config/logs/` directory, manages file rotation (max 5 files), overrides console methods, handles process signals.

**src/utils/system/emoji.js** - Emoji manager with live reload support. Loads `config/emoji.json` and provides `get(category, key)` method. Watches file for changes, auto-reloads without restart.

**src/utils/system/message.js** - System message utilities for consistent error/warn/cooldown responses across all commands. Uses emojis and colors from `emoji.json`. Provides `systemMessages.error(msg)`, `systemMessages.warn(msg)`, `systemMessages.cooldown(msg)` returning Components V2 payloads.

**Future: Music System** - Lavalink integration with kazagumo + shoukaku, play-dl for sources. Dependencies already in package.json. Will add voice commands, queue management, now playing, lyrics when implemented.

### Data Flow

1. Logger initializes, creates `config/logs/bot-<timestamp>.log`
2. Environment variables loaded from `.env`
3. Commands loaded from `src/commands/` recursively
4. Events loaded from `src/events/` recursively
5. Discord client created with Guilds, GuildMessages, MessageContent, GuildMembers intents
6. Singleton lock acquired (`.bot.lock` with PID)
7. Client login with bot token
8. Ready event fires, commands and events counts logged
9. MessageCreate handler parses prefix commands, routes to CommandManager
10. InteractionCreate handler routes buttons to handler
11. Singleton lock released on shutdown

### Commands

Prefix: configurable via `BOT_PREFIX` env (default `!`)

**ping** - Returns websocket latency in Components V2 container with bot name

Adding commands: Create file in `src/commands/` with default export:
```js
export default {
  name: 'commandname',
  description: 'Description here',
  async execute(args, context) {
    const { message, client } = context;
    return { components: [container], flags: MessageFlags.IsComponentsV2 };
  }
}
```

Return `false` to suppress auto-send (for commands that send their own messages).

### Events

Event files in `src/events/` with default export:
```js
export default {
  name: 'eventName',
  async execute(...args, context) { }
}
```
Auto-registered via EventManager. Receives Discord.js event arguments plus context object.

### Logger

Creates `config/logs/bot-YYYY-MM-DD_HH-MM-SS.log` on each startup. Maximum 5 files retained, oldest auto-deleted. Captures all console output with timestamp and level prefix. Overrides console.log/error/warn/info/debug. Handles process signals (SIGINT, SIGTERM, exit) for graceful shutdown. Tracks uncaught exceptions and unhandled rejections.

Log format:
```
=== BOT STARTED === 2026-11-28T09:50:58.313Z ===
Log file: bot-2026-11-28_09-50-58.log
PID: 7970
Node: v22.23.5
Platform: linux arm64
CWD: /sdcard/new
==========================================
[2026-11-28T09:50:58.333Z] [SYSTEM] Logger initialized
[2026-11-28T09:50:58.333Z] [SYSTEM] Log directory: /sdcard/new/config/logs
[2026-11-28T09:50:58.334Z] [SYSTEM] Max log files: 5
[2026-11-28T09:50:58.349Z] [INFO] Logger initialized
```

### Configuration

Environment variables in `.env`:
```
BOT_TOKEN=your_bot_token
CLIENT_ID=your_client_id
OWNER_ID=your_user_id
BOT_PREFIX=!          # optional, default !
```

**config/emoji.json** - Emoji and color definitions:
```json
{
  "colour": {
    "main": "00FFFF",
    "error": "FF0000",
    "warn": "FEE75C",
    "cooldown": "95A5A6"
  },
  "main": {
    "tick": "✅",
    "untick": "❌",
    "warn": "⚠️",
    "error": "❌",
    "cooldown": "⏱️",
    "dot": "<:ofline:1482075334248497306>"
  }
}
```
Live reload enabled - changes apply without restart.

### System Messages

Import `systemMessages` from `src/utils/system/message.js` for consistent responses:

```js
import { systemMessages } from '../../utils/system/message.js';

return systemMessages.error('Something went wrong');
return systemMessages.warn('This is a warning');
return systemMessages.cooldown('Please wait 5 seconds');
```

**Cooldown Helper:**
```js
const remaining = systemMessages.checkCooldown(userId, 5000);
if (remaining > 0) return systemMessages.cooldown(`Wait ${remaining}s`);
```

All commands MUST use this for warn/error/cooldown to ensure consistent styling. Colors and emojis come from `config/emoji.json`.

### Emoji & Color System

All command emojis and container colors MUST come from `config/emoji.json` via `emojiManager`:

```js
import emojiManager from '../../utils/system/emoji.js';

const dot = emojiManager.get('main', 'dot');
const tick = emojiManager.get('main', 'tick');
const color = emojiManager.get('colour', 'main'); // hex string
```

**Available in emoji.json:**
- `colour`: main, error, warn, cooldown (hex colors)
- `main`: tick, untick, warn, error, cooldown, dot (emojis)

Live reload enabled - changes apply without restart.

### Project Structure

```
/sdcard/new/
├── index.js              # Entry point, client, command/event loading, logger init
├── package.json          # Dependencies, scripts
├── .env                  # Environment variables
├── config/
│   ├── data/             # Persistent data storage
│   ├── logs/             # Timestamped log files (max 5, auto-rotation)
│   ├── skills/           # Skills folder (reserved)
│   └── emoji.json        # Emoji mappings (live reload, no restart needed) - structure ready for future commands
└── src/
    ├── commands/
    │   └── ping.js       # Example command
    ├── events/           # Event handlers
    ├── handlers/         # Interaction handlers (buttons, modals)
    └── utils/
        └── logger.js     # Advanced logger with rotation
        └── system/
            ├── emoji.js      # Emoji manager with live reload
            └── message.js    # System message utilities (error/warn/cooldown)
```

### Development

```bash
npm start        # node index.js
npm run dev      # node --watch index.js (auto-reload on changes)
```

### Rules for Contributors

- All code in English only
- No comments anywhere
- Natural feel, concise code
- Components V2 for all Discord responses
- ESM modules only (type: module in package.json)
- Singleton lock prevents multiple instances
- Logger captures everything automatically
- Max 5 log files, auto-rotation on startup
- No external config files beyond .env

### Dependencies

```json
{
  "discord.js": "^14.28.1",
  "dotenv": "^16.4.5",
  "shoukaku": "^4.3.0",
  "@napi-rs/canvas": "^1.2.1"
}
```

Note: kazagumo, play-dl, shoukaku retained for future music system integration. Canvas for future image generation features.

### License

ISC
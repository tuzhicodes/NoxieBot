# Noxie

Noxie is a Discord bot built with Node.js, discord.js, and Lavalink. It supports prefix commands and slash commands, with music playback managed by Lavalink.

## Requirements

- Node.js 20.18 or newer
- A Discord application and bot token
- A reachable Lavalink server

The bot needs the `Guilds`, `GuildMessages`, `MessageContent`, `GuildMembers`, and `GuildVoiceStates` intents. Enable the privileged intents in the Discord Developer Portal. Give the bot permission to view and send messages, use application commands, and connect to and speak in voice channels.

## Setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Create a `.env` file in the project root:

   ```env
   BOT_TOKEN=your_discord_bot_token
   OWNER_ID=your_discord_user_id
   BOT_PREFIX=!
   ```

   `BOT_PREFIX` is optional and defaults to `!`. `OWNER_ID` is required to add, remove, or reconnect Lavalink nodes. For faster slash-command updates while developing, you can also set `TEST_GUILD_ID` to a server ID.

3. Start the bot:

   ```sh
   npm start
   ```

4. In Discord, use `/lavalink add` to configure a Lavalink node. The node settings are stored in `config/data/lavalink.json` on the host running the bot. Keep this file private because it contains the node password.

Slash commands are registered when the bot starts. The bot also accepts prefix commands in servers where the Message Content intent is enabled.

## Commands

| Command | What it does |
| --- | --- |
| `/ping`, `!ping` | Shows message and WebSocket latency |
| `/play`, `!play <query>` | Plays or queues a track or playlist resolved by Lavalink |
| `/pause`, `!pause` | Pauses the current track |
| `/resume`, `!resume` | Resumes playback |
| `/skip`, `!skip` | Skips the current track |
| `/stop`, `!stop` | Stops playback, clears the queue, and leaves voice |
| `/volume [level]`, `!volume [level]` | Shows or sets volume from 0 to 100 |
| `/queue [page]`, `!queue [page]` | Shows upcoming tracks with page controls |
| `/nowplaying`, `!nowplaying` | Shows the current track and playback controls |
| `/help [command]`, `!help [command]` | Lists commands or shows one command's details |
| `/lavalink add` | Adds or updates a Lavalink node (owner only) |
| `/lavalink remove` | Removes a Lavalink node (owner only) |
| `/lavalink stats` | Shows node and player status |
| `/lavalink reconnect` | Reconnects configured nodes (owner only) |

Music sources depend on the source plugins enabled on your Lavalink server. Prefix aliases `!lls`, `!ll`, and `!llr` open Lavalink stats or reconnect nodes.

## Configuration

- `config/emoji.json` contains the emoji and color values used in bot responses. Changes are picked up while the bot is running.
- `config/data/` stores Lavalink and queue data. It is generated at runtime and should not be committed.
- `config/logs/` stores timestamped logs. The logger keeps the five most recent files.
- `.bot.lock` prevents a second bot process from starting in the same working directory.

## Development

```sh
npm run dev
```

Commands are loaded from `src/commands/`; event handlers are loaded from `src/events/`. A command exports a default object with a `name`, optional `aliases`, and an `execute(args, context)` function. Slash-enabled commands also export `slashData`. An event exports a default object with an event `name` and an `execute(...args, context)` function.

Responses use Discord Components V2. Shared response helpers live in `src/utils/system/message.js`, and emoji/color lookup lives in `src/utils/system/emoji.js`.

## License

ISC. See [LICENSE](LICENSE).

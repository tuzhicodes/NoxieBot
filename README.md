# Noxie Music Bot

<div align="center">

![Version](https://img.shields.io/badge/version-2.2.0-blue.svg)
![Node](https://img.shields.io/badge/node-%3E%3D20.18.0-brightgreen.svg)
![License](https://img.shields.io/badge/license-MIT-orange.svg)
![Tests](https://img.shields.io/badge/tests-43%20passing-success.svg)

A feature-rich Discord music bot with high-quality audio playback, advanced filters, and professional management tools.

[Features](#features) • [Quick Start](#quick-start) • [Commands](#commands) • [Documentation](#documentation) • [Contributing](CONTRIBUTING.md)

</div>

---

## ✨ Features

### High-Quality Audio
- **YouTube Music Priority** - Automatically searches YouTube Music for superior audio quality
- **Smart Source Detection** - Prioritizes official audio and high-quality sources
- **Lossless Playback** - Direct streaming from Lavalink for crystal-clear sound

### Audio Filters & Effects
- **Bass Boost** - Enhanced low frequencies for deeper sound
- **8D Audio** - Immersive surround sound simulation
- **Nightcore** - Speed up tracks with higher pitch (1.2x)
- **Vaporwave** - Slow down with lower pitch for chill vibes (0.8x)
- **Custom Speed** - Adjust playback speed from 0.5x to 2.0x independently

### Playback Controls
- **Queue Management** - Add, skip, shuffle, and organize tracks
- **Seek** - Jump to any position in a track
- **Previous Track** - Go back to recently played songs
- **Loop Modes** - Loop tracks or entire queue
- **Vote Skip** - Democratic track skipping system

### Server Management
- **DJ Role System** - Restrict commands to authorized users
- **Vote Skip** - 50% of listeners required to skip
- **Auto-Disconnect** - Leaves voice when inactive
- **Persistent Settings** - Saves volume and filters per server

### Additional Features
- **Song History** - View last 5 played tracks
- **Now Playing Cards** - Rich embeds with track information
- **Multiple Lavalink Nodes** - High availability support
- **Prefix & Slash Commands** - Works with both command types

## Requirements

- **Node.js** 20.18.0 or newer
- **Discord Bot Token** with proper intents enabled
- **Lavalink Server** v3.4+ (required for audio filters)

### Required Discord Intents
Enable these in the [Discord Developer Portal](https://discord.com/developers/applications):
- Guilds
- Guild Messages
- Message Content (privileged)
- Guild Members (privileged)
- Guild Voice States

### Required Bot Permissions
- View Channels
- Send Messages
- Embed Links
- Use Application Commands
- Connect (voice)
- Speak (voice)

---

## 📸 Screenshots

### Now Playing Card
Beautiful rich embeds displaying current track information with playback controls.

### Queue Management
Paginated queue view with track numbers, titles, and durations.

### Audio Filters
Real-time filter management with visual feedback.

> *Screenshots coming soon - bot is production-ready!*

---

## 🚀 Quick Start

### 1. Clone the Repository
```bash
git clone https://github.com/yourusername/noxie-music-bot.git
cd noxie-music-bot
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment
Create a `.env` file in the project root:
```env
BOT_TOKEN=your_discord_bot_token_here
OWNER_ID=your_discord_user_id_here
BOT_PREFIX=!
```

**Optional Settings:**
- `TEST_GUILD_ID` - Server ID for faster command updates during development

### 4. Start the Bot
```bash
npm start
```

For development with auto-restart:
```bash
npm run dev
```

### 5. Add a Lavalink Node
Once the bot is online, use this command in Discord:
```
/lavalink add
```
Follow the prompts to configure your Lavalink server connection.

**Don't have a Lavalink server?** Check the [Lavalink Setup Guide](#lavalink-setup) below.

---

## 📋 Commands

### 🎵 Music Playback
| Command | Description |
|---------|-------------|
| `/play <query>` | Play a song or playlist from YouTube, Spotify, SoundCloud |
| `/pause` | Pause the current track |
| `/resume` | Resume playback |
| `/skip` | Skip to the next track (DJ only) |
| `/previous` | Go back to the previous track |
| `/stop` | Stop playback and clear the queue (DJ only) |
| `/seek <time>` | Jump to a specific time (e.g., 1:30 or 90) |
| `/shuffle` | Randomize the queue order (DJ only) |

### Audio Filters
| Command | Description |
|---------|-------------|
| `/bassboost [on/off]` | Toggle bass enhancement |
| `/8d [on/off]` | Toggle 8D surround sound effect |
| `/nightcore [on/off]` | Enable nightcore effect (fast + high pitch) |
| `/vaporwave [on/off]` | Enable vaporwave effect (slow + low pitch) |
| `/speed <rate>` | Change playback speed (0.5 - 2.0) |
| `/filters` | View active filters or reset all |

### Queue & Information
| Command | Description |
|---------|-------------|
| `/queue [page]` | View the current queue |
| `/nowplaying` | Display currently playing track |
| `/history` | Show last 5 played tracks |

### Server Management
| Command | Description |
|---------|-------------|
| `/dj setup [role]` | Create or set DJ role (Manage Server required) |
| `/dj remove` | Remove DJ role requirement |
| `/dj info` | Show current DJ settings |
| `/voteskip` | Vote to skip (requires 50% of listeners) |
| `/volume [level]` | Set volume between 0-100 |

### Lavalink Management
| Command | Description |
|---------|-------------|
| `/lavalink add` | Add a new Lavalink node (Owner only) |
| `/lavalink remove` | Remove a Lavalink node (Owner only) |
| `/lavalink stats` | View node status and statistics |
| `/lavalink reconnect` | Reconnect to configured nodes (Owner only) |

### Other
| Command | Description |
|---------|-------------|
| `/help [command]` | List all commands or get info about a specific one |
| `/ping` | Check bot latency |

---

## 🎼 Lavalink Setup

Lavalink is required for the bot to play music. Here are your options:

### Option 1: Public Lavalink Nodes (Easiest)
Use free public Lavalink servers (search online for current lists).

**Example configuration:**
```
/lavalink add
Name: Public1
Host: lavalink.example.com
Port: 2333
Password: youshallnotpass
Secure: false
```

### Option 2: Self-Hosted (Recommended for Production)

1. **Download Lavalink**
   - Get the latest release from [Lavalink GitHub](https://github.com/lavalink-devs/Lavalink/releases)

2. **Create application.yml**
   ```yaml
   server:
     port: 2333
     address: 0.0.0.0
   lavalink:
     server:
       password: "youshallnotpass"
       sources:
         youtube: true
         bandcamp: true
         soundcloud: true
         twitch: true
         vimeo: true
         http: true
         local: false
   ```

3. **Run Lavalink**
   ```bash
   java -jar Lavalink.jar
   ```

4. **Connect the Bot**
   ```
   /lavalink add
   Name: Local
   Host: localhost
   Port: 2333
   Password: youshallnotpass
   Secure: false
   ```

**Note:** Audio filters require Lavalink v3.4 or newer with filter plugins enabled.

## Configuration Files

### Generated at Runtime
These files are created automatically and stored in `config/`:

- `config/data/lavalink.json` - Lavalink node configurations
- `config/data/djroles.json` - DJ role settings per server
- `config/data/raw/` - Queue and track data per server
- `config/logs/` - Bot logs (keeps 5 most recent)

### Customizable
- `config/emoji.json` - Customize emojis used in bot responses

**Important:** Never commit `config/data/` to version control as it contains sensitive information.

---

## 📂 Project Structure

```
noxie-music-bot/
├── src/
│   ├── commands/          # Command files
│   │   └── music/         # Music-related commands
│   ├── events/            # Discord event handlers
│   │   └── music/         # Music event handlers
│   └── utils/             # Utility functions
│       ├── music/         # Music player utilities
│       └── system/        # System utilities
├── test/                  # Test files
├── config/                # Configuration and data
├── index.js              # Bot entry point
├── package.json          # Dependencies
└── .env                  # Environment variables (create this)
```

---

## 🛠️ Development

### Running Tests
```bash
npm test
```

### Code Style
- ES6 modules throughout
- Async/await for asynchronous operations
- Strict equality operators
- Proper error handling

### Adding Commands
1. Create a new file in `src/commands/` or `src/commands/music/`
2. Export default object with:
   - `name` - Command name
   - `description` - Short description
   - `execute(args, context)` - Command logic
   - `slashData` - SlashCommandBuilder (if slash command)

Example:
```javascript
import { SlashCommandBuilder } from 'discord.js';

export const slashData = new SlashCommandBuilder()
  .setName('example')
  .setDescription('Example command');

export default {
  name: 'example',
  description: 'Example command',
  slashData,
  async execute(args, context) {
    return { content: 'Hello World!' };
  },
};
```

---

## ❓ Troubleshooting

### Bot doesn't respond to commands
- Verify bot token is correct in `.env`
- Check Message Content intent is enabled
- Ensure bot has Send Messages permission
- Wait a few minutes for slash commands to register

### No audio plays
- Confirm Lavalink server is running
- Check Lavalink connection with `/lavalink stats`
- Verify bot has Connect and Speak permissions
- Ensure the voice channel is not full

### Audio quality is poor
- Use `/filters reset` to clear any filters
- Check your Lavalink server performance
- Verify internet connection stability
- Try a different Lavalink node

### Commands fail with "DJ required" error
- Use `/dj info` to check DJ role settings
- Use `/dj remove` to disable DJ requirement
- Give yourself the DJ role or Manage Server permission

---

## 🤝 Contributing

Contributions are welcome! Please follow these guidelines:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the ISC License - see the [LICENSE](LICENSE) file for details.

---

## 💬 Support

- **Issues:** Report bugs via [GitHub Issues](https://github.com/yourusername/noxie-music-bot/issues)
- **Discussions:** Join discussions in [GitHub Discussions](https://github.com/yourusername/noxie-music-bot/discussions)

---

## 🙏 Acknowledgments

- Built with [discord.js](https://discord.js.org/)
- Audio powered by [Lavalink](https://github.com/lavalink-devs/Lavalink)
- Uses [Shoukaku](https://github.com/Deivu/Shoukaku) for Lavalink integration

---

## 📊 Statistics

- **21 Total Commands** - Comprehensive music control
- **5 Audio Filters** - Professional sound customization  
- **43 Tests Passing** - Reliable and stable
- **2,500+ Lines of Code** - Well-structured and maintained

---

<div align="center">

**Made with ❤️ for the Discord community**

[⬆ Back to Top](#noxie-music-bot)

</div>

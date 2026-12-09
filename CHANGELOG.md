# Changelog

All notable changes to Noxie Music Bot will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.2.0] - 2026-12-08

### Added
- **8D Audio Effect** - Immersive surround sound simulation using rotation filter
- **DJ Role System** - Restrict music commands to authorized users
  - `/dj setup` - Create or assign DJ role
  - `/dj remove` - Remove DJ requirement
  - `/dj info` - View current settings
- **Vote Skip** - Democratic track skipping requiring 50% of listeners
- **Song History** - View last 5 played tracks with automatic rotation
- DJ permission checks on skip, stop, and shuffle commands
- Helper function for DJ validation in command utility

### Changed
- History limit reduced from 50 to 5 tracks for better relevance
- Vote skip system auto-resets on each new track
- Updated command documentation in README

### Technical
- Added `src/utils/music/djrole.js` for DJ role management
- Modified `src/utils/music/command.js` with DJ check helper
- Enhanced `src/utils/music/events.js` with vote reset logic
- Updated queue system in `src/utils/music/queue.js` for 5-track history

## [2.1.0] - 2026-12-08

### Added
- **Previous Track Command** - Go back to previously played songs
- **Shuffle Command** - Randomize upcoming tracks in queue
- **Seek Command** - Jump to specific position in track
  - Supports multiple time formats (MM:SS, SS, HH:MM:SS)
  - Validates against track duration
- **Speed Control** - Adjust playback speed from 0.5x to 2.0x independently
  - Maintains original pitch
  - Persistent across tracks

### Enhanced
- Added comprehensive test suite for new features
- Improved error messages for better user feedback

## [2.0.0] - 2026-12-08

### Added
- **Audio Quality Improvements**
  - YouTube Music priority search for better audio quality
  - Smart source detection prioritizing official audio
  - Intelligent multi-tier fallback system
- **Audio Filters**
  - Bass Boost - Enhanced low frequencies
  - Nightcore - 1.2x speed with higher pitch
  - Vaporwave - 0.8x speed with lower pitch
  - Filter management system with persistence
- **Volume Enhancement** - Logarithmic scaling for natural audio control
- Comprehensive test coverage (43 tests)
- Detailed documentation (5 new docs)

### Changed
- Default search engine changed from YouTube to YouTube Music
- Volume scaling algorithm improved for better audio perception
- Queue storage enhanced to include filter state

### Technical
- Implemented filter persistence system
- Added audio quality detection in search
- Enhanced player initialization with filter restoration
- Modified volume calculation formula

## [1.0.0] - Initial Release

### Added
- Core music playback functionality
- Queue management system
- Basic commands (play, pause, resume, skip, stop)
- Volume control
- Now playing display
- Lavalink integration via Shoukaku
- Prefix and slash command support
- Multiple Lavalink node support
- Auto-disconnect on inactivity
- Persistent queue storage

### Commands
- `/play` - Play music from various sources
- `/pause` - Pause playback
- `/resume` - Resume playback
- `/skip` - Skip current track
- `/stop` - Stop and clear queue
- `/volume` - Adjust volume
- `/queue` - View queue
- `/nowplaying` - Display current track
- `/lavalink` - Manage Lavalink nodes
- `/help` - Command help
- `/ping` - Check latency

---

## Version History Summary

- **v2.2.0** - DJ System + 8D Audio + Vote Skip + History
- **v2.1.0** - Playback Controls (Previous, Shuffle, Seek, Speed)
- **v2.0.0** - Audio Quality + Filters (Bass, Nightcore, Vaporwave)
- **v1.0.0** - Initial Release

## Upgrade Notes

### Upgrading to 2.2.0
- DJ role configuration is optional and can be enabled per server
- Vote skip is available to all users regardless of DJ settings
- History automatically tracks last 5 songs with no configuration needed

### Upgrading to 2.1.0
- No breaking changes
- New commands available immediately after restart

### Upgrading to 2.0.0
- Lavalink v3.4+ required for filter support
- Existing queues will migrate automatically
- Volume values remain unchanged (0-100)

## Links

- [Documentation](README.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Feature Ideas](FEATURE_IDEAS.md)
- [Latest Features](LATEST_FEATURES.md)

import fs from 'fs';
import path from 'path';

class Logger {
  constructor() {
    this.logDir = path.join(process.cwd(), 'config', 'logs');
    this.maxFiles = 5;
    this.logStream = null;
    this.originalConsole = {
      log: console.log,
      error: console.error,
      warn: console.warn,
      info: console.info,
      debug: console.debug,
    };
  }

  init() {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }

    this.cleanupOldLogs();
    this.createNewLogFile();
    this.overrideConsole();
    this.setupProcessHandlers();
    
    this.log('SYSTEM', 'Logger initialized');
    this.log('SYSTEM', `Log directory: ${this.logDir}`);
    this.log('SYSTEM', `Max log files: ${this.maxFiles}`);
  }

  cleanupOldLogs() {
    try {
      const files = fs.readdirSync(this.logDir)
        .filter(f => f.startsWith('bot-') && f.endsWith('.log'))
        .map(f => ({
          name: f,
          time: fs.statSync(path.join(this.logDir, f)).mtime.getTime(),
        }))
        .sort((a, b) => a.time - b.time);

      while (files.length >= this.maxFiles) {
        const oldest = files.shift();
        fs.unlinkSync(path.join(this.logDir, oldest.name));
        this.writeToFile(`[CLEANUP] Deleted old log: ${oldest.name}\n`);
      }
    } catch (e) {
      this.writeToFile(`[ERROR] Cleanup failed: ${e.message}\n`);
    }
  }

  createNewLogFile() {
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
    const filename = `bot-${timestamp}.log`;
    const filepath = path.join(this.logDir, filename);

    if (this.logStream) {
      this.logStream.end();
    }

    this.logStream = fs.createWriteStream(filepath, { flags: 'a' });
    this.currentLogFile = filename;

    this.writeToFile(`=== BOT STARTED === ${now.toISOString()} ===\n`);
    this.writeToFile(`Log file: ${filename}\n`);
    this.writeToFile(`PID: ${process.pid}\n`);
    this.writeToFile(`Node: ${process.version}\n`);
    this.writeToFile(`Platform: ${process.platform} ${process.arch}\n`);
    this.writeToFile(`CWD: ${process.cwd()}\n`);
    this.writeToFile(`==========================================\n\n`);
  }

  overrideConsole() {
    const self = this;

    console.log = (...args) => {
      self.originalConsole.log.apply(console, args);
      self.log('INFO', args.map(a => self.formatArg(a)).join(' '));
    };

    console.error = (...args) => {
      self.originalConsole.error.apply(console, args);
      self.log('ERROR', args.map(a => self.formatArg(a)).join(' '));
    };

    console.warn = (...args) => {
      self.originalConsole.warn.apply(console, args);
      self.log('WARN', args.map(a => self.formatArg(a)).join(' '));
    };

    console.info = (...args) => {
      self.originalConsole.info.apply(console, args);
      self.log('INFO', args.map(a => self.formatArg(a)).join(' '));
    };

    console.debug = (...args) => {
      self.originalConsole.debug.apply(console, args);
      self.log('DEBUG', args.map(a => self.formatArg(a)).join(' '));
    };
  }

  formatArg(arg) {
    if (arg === undefined) return 'undefined';
    if (arg === null) return 'null';
    if (typeof arg === 'object') {
      try {
        return JSON.stringify(arg, (key, val) => {
          if (typeof val === 'function') return '[Function]';
          if (val instanceof Error) return val.stack || val.message;
          return val;
        }, 2);
      } catch {
        return '[Object]';
      }
    }
    return String(arg);
  }

  log(level, message) {
    const timestamp = new Date().toISOString();
    const line = `[${timestamp}] [${level}] ${message}\n`;
    this.writeToFile(line);
  }

  writeToFile(line) {
    if (this.logStream && !this.logStream.destroyed) {
      this.logStream.write(line);
    }
  }

  setupProcessHandlers() {
    process.on('uncaughtException', (err) => {
      this.log('FATAL', `Uncaught Exception: ${err.stack || err.message}`);
      this.log('FATAL', 'Process will exit');
      this.flushAndExit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      this.log('FATAL', `Unhandled Rejection at: ${promise}, reason: ${reason}`);
    });

    process.on('warning', (warning) => {
      this.log('WARN', `Node Warning: ${warning.name}: ${warning.message}`);
    });

    const shutdown = (signal) => {
      this.log('SYSTEM', `Received ${signal}, shutting down...`);
      this.flushAndExit(0);
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('exit', (code) => {
      this.log('SYSTEM', `Process exiting with code: ${code}`);
      this.flushAndExit(code);
    });
  }

  flushAndExit(code) {
    if (this.logStream) {
      this.logStream.end(() => {
        process.exit(code);
      });
      setTimeout(() => process.exit(code), 1000);
    } else {
      process.exit(code);
    }
  }

  getCurrentLogFile() {
    return this.currentLogFile;
  }

  getLogFiles() {
    try {
      return fs.readdirSync(this.logDir)
        .filter(f => f.startsWith('bot-') && f.endsWith('.log'))
        .map(f => ({
          name: f,
          path: path.join(this.logDir, f),
          size: fs.statSync(path.join(this.logDir, f)).size,
          time: fs.statSync(path.join(this.logDir, f)).mtime,
        }))
        .sort((a, b) => b.time - a.time);
    } catch {
      return [];
    }
  }
}

const logger = new Logger();
export default logger;
export { Logger };
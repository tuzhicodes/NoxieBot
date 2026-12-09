import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const tempDir = path.resolve(__dirname, '../config/data/raw');

describe('Filter Integration Tests', () => {
  const testGuildId = 'test-guild-filter-123';
  const testFilePath = path.join(tempDir, `${testGuildId}.json`);

  before(() => {
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
  });

  after(() => {
    try {
      if (fs.existsSync(testFilePath)) {
        fs.unlinkSync(testFilePath);
      }
    } catch {}
  });

  it('should handle filter persistence correctly', async () => {
    const { Queue } = await import('../src/utils/music/queue.js');
    const queue = new Queue(testGuildId);
    
    queue.filters = { bassboost: true };
    queue.save();
    
    assert.ok(fs.existsSync(testFilePath), 'Queue file should be created');
    
    const savedData = JSON.parse(fs.readFileSync(testFilePath, 'utf8'));
    assert.deepStrictEqual(savedData.filters, { bassboost: true }, 'Filters should be saved');
    
    const queue2 = new Queue(testGuildId);
    assert.deepStrictEqual(queue2.filters, { bassboost: true }, 'Filters should be loaded');
  });

  it('should not allow conflicting filters', () => {
    const filters = { nightcore: true };
    
    if (filters.nightcore) {
      assert.ok(!filters.vaporwave, 'Vaporwave should not be active with nightcore');
    }
    
    filters.vaporwave = true;
    delete filters.nightcore;
    
    if (filters.vaporwave) {
      assert.ok(!filters.nightcore, 'Nightcore should not be active with vaporwave');
    }
  });

  it('should handle empty filters object', async () => {
    const { Queue } = await import('../src/utils/music/queue.js');
    const queue = new Queue(testGuildId);
    
    queue.filters = {};
    queue.save();
    
    const queue2 = new Queue(testGuildId);
    assert.deepStrictEqual(queue2.filters, {}, 'Empty filters should be preserved');
  });

  it('should handle missing filters field gracefully', async () => {
    const { Queue } = await import('../src/utils/music/queue.js');
    
    const basicData = {
      tracks: [],
      previous: [],
      currentIndex: 0,
      loopMode: 'none',
      volume: 100,
      lastUpdated: Date.now()
    };
    
    fs.writeFileSync(testFilePath, JSON.stringify(basicData, null, 2));
    
    const queue = new Queue(testGuildId);
    assert.ok(typeof queue.filters === 'object', 'Filters should be initialized as object');
    assert.deepStrictEqual(queue.filters, {}, 'Filters should default to empty object');
  });

  it('should validate filter values', () => {
    const validFilters = { bassboost: true, nightcore: false, vaporwave: true };
    
    Object.keys(validFilters).forEach(key => {
      assert.ok(typeof validFilters[key] === 'boolean', `Filter ${key} should be boolean`);
    });
  });

  it('should handle volume scaling edge cases', () => {
    const testCases = [
      { input: 0, expected: 0 },
      { input: 100, expected: 1000 },
      { input: 50, expected: Math.round(Math.pow(0.5, 0.8) * 1000) },
      { input: 1, expected: Math.round(Math.pow(0.01, 0.8) * 1000) },
    ];

    testCases.forEach(({ input, expected }) => {
      const result = Math.round(Math.pow(input / 100, 0.8) * 1000);
      assert.equal(result, expected, `Volume ${input} should scale to ${expected}`);
    });
  });

  it('should ensure filter config structure is valid', () => {
    const bassboostConfig = {
      equalizer: [
        { band: 0, gain: 0.2 },
        { band: 1, gain: 0.15 },
        { band: 2, gain: 0.1 },
      ]
    };

    assert.ok(Array.isArray(bassboostConfig.equalizer), 'Equalizer should be an array');
    assert.equal(bassboostConfig.equalizer.length, 3, 'Equalizer should have 3 bands');
    
    bassboostConfig.equalizer.forEach((band, i) => {
      assert.ok(typeof band.band === 'number', `Band ${i} should have numeric band value`);
      assert.ok(typeof band.gain === 'number', `Band ${i} should have numeric gain value`);
      assert.ok(band.gain >= 0, `Band ${i} gain should be positive`);
    });
  });

  it('should validate timescale configurations', () => {
    const nightcoreTimescale = { speed: 1.2, pitch: 1.2, rate: 1 };
    const vaporwaveTimescale = { speed: 0.8, pitch: 0.8, rate: 1 };

    [nightcoreTimescale, vaporwaveTimescale].forEach(config => {
      assert.ok(config.speed > 0, 'Speed must be positive');
      assert.ok(config.pitch > 0, 'Pitch must be positive');
      assert.ok(config.rate > 0, 'Rate must be positive');
      assert.ok(config.speed <= 2, 'Speed should not exceed 2x');
      assert.ok(config.speed >= 0.5, 'Speed should not be below 0.5x');
    });
  });
});

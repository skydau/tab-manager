/**
 * Unit tests for ConfigManager
 * Tests configuration initialization, validation, and persistence
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert';

// Mock chrome.storage.sync API
const mockStorage = {
  data: {},
  sync: {
    get: mock.fn(async (keys) => {
      const result = {};
      keys.forEach(key => {
        if (mockStorage.data[key] !== undefined) {
          result[key] = mockStorage.data[key];
        }
      });
      return result;
    }),
    set: mock.fn(async (items) => {
      Object.assign(mockStorage.data, items);
    })
  }
};

// Setup global chrome object
global.chrome = {
  storage: {
    sync: mockStorage.sync
  }
};

// Import ConfigManager after setting up mocks
import ConfigManager from '../lib/config-manager.js';

describe('ConfigManager', () => {
  let configManager;

  beforeEach(() => {
    // Reset mock storage before each test
    mockStorage.data = {};
    mockStorage.sync.get.mock.resetCalls();
    mockStorage.sync.set.mock.resetCalls();
    
    configManager = new ConfigManager();
  });

  describe('初始化和默认配置', () => {
    it('应该使用默认配置初始化', () => {
      assert.strictEqual(configManager.config.doubleClickEnabled, true);
      assert.strictEqual(configManager.config.zoneWidth, 100);
    });

    it('应该在首次运行时保存默认配置', async () => {
      await configManager.init();
      
      assert.strictEqual(mockStorage.sync.set.mock.calls.length, 1);
      assert.deepStrictEqual(mockStorage.data, {
        doubleClickEnabled: true,
        zoneWidth: 100
      });
    });

    it('应该从存储加载已有配置', async () => {
      mockStorage.data = {
        doubleClickEnabled: false,
        zoneWidth: 150
      };
      
      await configManager.init();
      
      assert.strictEqual(configManager.config.doubleClickEnabled, false);
      assert.strictEqual(configManager.config.zoneWidth, 150);
    });
  });

  describe('zoneWidth验证', () => {
    it('应该接受50-300范围内的有效值', () => {
      assert.strictEqual(configManager.validateZoneWidth(50), 50);
      assert.strictEqual(configManager.validateZoneWidth(100), 100);
      assert.strictEqual(configManager.validateZoneWidth(300), 300);
      assert.strictEqual(configManager.validateZoneWidth(200), 200);
    });

    it('应该将小于50的值调整为50', () => {
      assert.strictEqual(configManager.validateZoneWidth(0), 50);
      assert.strictEqual(configManager.validateZoneWidth(-10), 50);
      assert.strictEqual(configManager.validateZoneWidth(49), 50);
    });

    it('应该将大于300的值调整为300', () => {
      assert.strictEqual(configManager.validateZoneWidth(301), 300);
      assert.strictEqual(configManager.validateZoneWidth(500), 300);
      assert.strictEqual(configManager.validateZoneWidth(1000), 300);
    });

    it('应该将非数字值重置为默认值100', () => {
      assert.strictEqual(configManager.validateZoneWidth('abc'), 100);
      assert.strictEqual(configManager.validateZoneWidth(null), 100);
      assert.strictEqual(configManager.validateZoneWidth(undefined), 100);
      assert.strictEqual(configManager.validateZoneWidth(NaN), 100);
    });
  });

  describe('配置读写', () => {
    it('应该能够获取配置值', () => {
      configManager.config.doubleClickEnabled = false;
      configManager.config.zoneWidth = 150;
      
      assert.strictEqual(configManager.get('doubleClickEnabled'), false);
      assert.strictEqual(configManager.get('zoneWidth'), 150);
    });

    it('应该能够设置配置值并保存', async () => {
      await configManager.set('doubleClickEnabled', false);
      
      assert.strictEqual(configManager.config.doubleClickEnabled, false);
      assert.strictEqual(mockStorage.data.doubleClickEnabled, false);
    });

    it('应该在设置zoneWidth时进行验证', async () => {
      await configManager.set('zoneWidth', 500);
      
      assert.strictEqual(configManager.config.zoneWidth, 300);
      assert.strictEqual(mockStorage.data.zoneWidth, 300);
    });
  });

  describe('toggleDoubleClick', () => {
    it('应该切换doubleClickEnabled状态', async () => {
      const initialState = configManager.config.doubleClickEnabled;
      const newState = await configManager.toggleDoubleClick();
      
      assert.strictEqual(newState, !initialState);
      assert.strictEqual(configManager.config.doubleClickEnabled, !initialState);
    });

    it('应该保存切换后的状态', async () => {
      await configManager.toggleDoubleClick();
      
      assert.strictEqual(mockStorage.data.doubleClickEnabled, false);
    });
  });

  describe('setZoneWidth', () => {
    it('应该设置有效的zoneWidth值', async () => {
      const result = await configManager.setZoneWidth(150);
      
      assert.strictEqual(result, 150);
      assert.strictEqual(configManager.config.zoneWidth, 150);
      assert.strictEqual(mockStorage.data.zoneWidth, 150);
    });

    it('应该验证并调整无效的zoneWidth值', async () => {
      const result = await configManager.setZoneWidth(500);
      
      assert.strictEqual(result, 300);
      assert.strictEqual(configManager.config.zoneWidth, 300);
    });
  });

  describe('配置持久化', () => {
    it('应该在saveConfig时保存所有配置', async () => {
      configManager.config.doubleClickEnabled = false;
      configManager.config.zoneWidth = 200;
      
      await configManager.saveConfig();
      
      assert.deepStrictEqual(mockStorage.data, {
        doubleClickEnabled: false,
        zoneWidth: 200
      });
    });

    it('应该在loadConfig时加载所有配置', async () => {
      mockStorage.data = {
        doubleClickEnabled: false,
        zoneWidth: 250
      };
      
      await configManager.loadConfig();
      
      assert.strictEqual(configManager.config.doubleClickEnabled, false);
      assert.strictEqual(configManager.config.zoneWidth, 250);
    });
  });
});

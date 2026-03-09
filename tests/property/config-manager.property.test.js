/**
 * Property-Based Tests for ConfigManager
 * 
 * Tests correctness properties using fast-check library
 * Each test runs at least 100 iterations with random inputs
 * 
 * Properties tested:
 * - Property 10: Zone_Width配置验证
 * - Property 11: 配置变更立即同步
 * - Property 12: 配置持久化round-trip
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert';
import fc from 'fast-check';

// Mock chrome.storage.sync API
const mockStorage = {
  data: {},
  listeners: [],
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
      const oldData = { ...mockStorage.data };
      Object.assign(mockStorage.data, items);
      
      // Trigger onChanged listeners
      const changes = {};
      Object.keys(items).forEach(key => {
        changes[key] = {
          oldValue: oldData[key],
          newValue: items[key]
        };
      });
      
      mockStorage.listeners.forEach(listener => {
        listener(changes, 'sync');
      });
    })
  },
  onChanged: {
    addListener: mock.fn((callback) => {
      mockStorage.listeners.push(callback);
    }),
    removeListener: mock.fn((callback) => {
      const index = mockStorage.listeners.indexOf(callback);
      if (index > -1) {
        mockStorage.listeners.splice(index, 1);
      }
    })
  }
};

// Setup global chrome object
global.chrome = {
  storage: {
    sync: mockStorage.sync,
    onChanged: mockStorage.onChanged
  }
};

// Import ConfigManager after setting up mocks
import ConfigManager from '../../lib/config-manager.js';

describe('ConfigManager Property-Based Tests', () => {
  beforeEach(() => {
    // Reset mock storage before each test
    mockStorage.data = {};
    mockStorage.listeners = [];
    mockStorage.sync.get.mock.resetCalls();
    mockStorage.sync.set.mock.resetCalls();
    mockStorage.onChanged.addListener.mock.resetCalls();
  });

  describe('Feature: chrome-tab-manager, Property 10: Zone_Width配置验证', () => {
    /**
     * **Validates: Requirements 2.8**
     * 
     * Property: 对于任何zoneWidth配置值，系统应该验证并确保最终存储的值在50到300像素之间，
     * 超出范围的值应被调整到最近的有效值
     */
    it('应该将任意输入值验证并限制在50-300范围内', async () => {
      await fc.assert(
        fc.asyncProperty(
          // 生成各种类型的输入值
          fc.oneof(
            fc.integer({ min: -1000, max: 1000 }), // 整数（包括超出范围的）
            fc.float({ min: -1000, max: 1000 }), // 浮点数
            fc.constant(NaN), // NaN
            fc.constant(null), // null
            fc.constant(undefined), // undefined
            fc.string(), // 字符串
            fc.constant(Infinity), // Infinity
            fc.constant(-Infinity) // -Infinity
          ),
          async (inputValue) => {
            const configManager = new ConfigManager();
            const validatedValue = configManager.validateZoneWidth(inputValue);
            
            // 验证返回值在有效范围内
            assert.ok(validatedValue >= 50 && validatedValue <= 300,
              `validateZoneWidth(${inputValue}) returned ${validatedValue}, expected 50-300`);
            
            // 验证返回值是数字
            assert.ok(typeof validatedValue === 'number' && !isNaN(validatedValue),
              `validateZoneWidth(${inputValue}) returned non-number: ${validatedValue}`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在setZoneWidth时自动验证并限制值', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: -500, max: 1000 }),
          async (inputWidth) => {
            const configManager = new ConfigManager();
            await configManager.init();
            
            const actualWidth = await configManager.setZoneWidth(inputWidth);
            
            // 验证返回值在有效范围内
            assert.ok(actualWidth >= 50 && actualWidth <= 300,
              `setZoneWidth(${inputWidth}) returned ${actualWidth}, expected 50-300`);
            
            // 验证内部状态也在有效范围内
            assert.ok(configManager.config.zoneWidth >= 50 && configManager.config.zoneWidth <= 300,
              `config.zoneWidth is ${configManager.config.zoneWidth}, expected 50-300`);
            
            // 验证存储的值也在有效范围内
            assert.ok(mockStorage.data.zoneWidth >= 50 && mockStorage.data.zoneWidth <= 300,
              `stored zoneWidth is ${mockStorage.data.zoneWidth}, expected 50-300`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在set方法中验证zoneWidth值', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            fc.integer({ min: -100, max: 500 }),
            fc.string(),
            fc.constant(null)
          ),
          async (inputValue) => {
            const configManager = new ConfigManager();
            await configManager.init();
            
            await configManager.set('zoneWidth', inputValue);
            
            const storedValue = configManager.get('zoneWidth');
            
            // 验证存储的值在有效范围内
            assert.ok(storedValue >= 50 && storedValue <= 300,
              `set('zoneWidth', ${inputValue}) resulted in ${storedValue}, expected 50-300`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 11: 配置变更立即同步', () => {
    /**
     * **Validates: Requirements 2.5**
     * 
     * Property: 对于任何配置变更操作（doubleClickEnabled或zoneWidth），
     * 系统应该在所有已打开的标签页中立即应用新配置
     */
    it('应该在配置变更时触发chrome.storage.onChanged事件', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            doubleClickEnabled: fc.boolean(),
            zoneWidth: fc.integer({ min: 50, max: 300 })
          }),
          async (newConfig) => {
            const configManager = new ConfigManager();
            await configManager.init();
            
            // 记录变更事件
            let changeEventFired = false;
            let capturedChanges = null;
            
            const listener = (changes, namespace) => {
              if (namespace === 'sync') {
                changeEventFired = true;
                capturedChanges = changes;
              }
            };
            
            chrome.storage.onChanged.addListener(listener);
            
            // 应用配置变更
            await configManager.set('doubleClickEnabled', newConfig.doubleClickEnabled);
            await configManager.set('zoneWidth', newConfig.zoneWidth);
            
            // 验证事件被触发
            assert.ok(changeEventFired, 'chrome.storage.onChanged event should be fired');
            assert.ok(capturedChanges !== null, 'changes object should be captured');
            
            // 清理
            chrome.storage.onChanged.removeListener(listener);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在toggleDoubleClick时立即同步配置', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.boolean(), // 初始状态
          async (initialState) => {
            const configManager = new ConfigManager();
            await configManager.init();
            
            // 设置初始状态
            await configManager.set('doubleClickEnabled', initialState);
            
            // 记录变更
            let syncCalled = false;
            const listener = (changes, namespace) => {
              if (namespace === 'sync' && changes.doubleClickEnabled) {
                syncCalled = true;
              }
            };
            
            chrome.storage.onChanged.addListener(listener);
            
            // 切换状态
            const newState = await configManager.toggleDoubleClick();
            
            // 验证立即同步
            assert.strictEqual(newState, !initialState, 'state should be toggled');
            assert.ok(syncCalled, 'sync should be called immediately');
            assert.strictEqual(mockStorage.data.doubleClickEnabled, !initialState,
              'storage should be updated immediately');
            
            // 清理
            chrome.storage.onChanged.removeListener(listener);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在setZoneWidth时立即同步配置', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 50, max: 300 }),
          async (newWidth) => {
            const configManager = new ConfigManager();
            await configManager.init();
            
            // 记录变更
            let syncCalled = false;
            const listener = (changes, namespace) => {
              if (namespace === 'sync' && changes.zoneWidth) {
                syncCalled = true;
              }
            };
            
            chrome.storage.onChanged.addListener(listener);
            
            // 设置新宽度
            await configManager.setZoneWidth(newWidth);
            
            // 验证立即同步
            assert.ok(syncCalled, 'sync should be called immediately');
            assert.strictEqual(mockStorage.data.zoneWidth, newWidth,
              'storage should be updated immediately');
            
            // 清理
            chrome.storage.onChanged.removeListener(listener);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 12: 配置持久化round-trip', () => {
    /**
     * **Validates: Requirements 2.6, 2.7**
     * 
     * Property: 对于任何配置值（doubleClickEnabled或zoneWidth），
     * 保存到存储后重新读取（包括扩展重新加载后），应该得到相同的配置值
     */
    it('应该保持doubleClickEnabled的round-trip一致性', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.boolean(),
          async (enabled) => {
            // 第一个ConfigManager实例：保存配置
            const configManager1 = new ConfigManager();
            await configManager1.init();
            await configManager1.set('doubleClickEnabled', enabled);
            
            // 第二个ConfigManager实例：模拟扩展重新加载后读取
            const configManager2 = new ConfigManager();
            await configManager2.init();
            
            // 验证round-trip一致性
            assert.strictEqual(configManager2.get('doubleClickEnabled'), enabled,
              `round-trip failed: saved ${enabled}, loaded ${configManager2.get('doubleClickEnabled')}`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该保持zoneWidth的round-trip一致性', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 50, max: 300 }),
          async (width) => {
            // 第一个ConfigManager实例：保存配置
            const configManager1 = new ConfigManager();
            await configManager1.init();
            await configManager1.set('zoneWidth', width);
            
            // 第二个ConfigManager实例：模拟扩展重新加载后读取
            const configManager2 = new ConfigManager();
            await configManager2.init();
            
            // 验证round-trip一致性
            assert.strictEqual(configManager2.get('zoneWidth'), width,
              `round-trip failed: saved ${width}, loaded ${configManager2.get('zoneWidth')}`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该保持完整配置对象的round-trip一致性', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            doubleClickEnabled: fc.boolean(),
            zoneWidth: fc.integer({ min: 50, max: 300 })
          }),
          async (config) => {
            // 第一个ConfigManager实例：保存配置
            const configManager1 = new ConfigManager();
            await configManager1.init();
            await configManager1.set('doubleClickEnabled', config.doubleClickEnabled);
            await configManager1.set('zoneWidth', config.zoneWidth);
            
            // 第二个ConfigManager实例：模拟扩展重新加载后读取
            const configManager2 = new ConfigManager();
            await configManager2.init();
            
            // 验证round-trip一致性
            assert.strictEqual(configManager2.get('doubleClickEnabled'), config.doubleClickEnabled,
              'doubleClickEnabled round-trip failed');
            assert.strictEqual(configManager2.get('zoneWidth'), config.zoneWidth,
              'zoneWidth round-trip failed');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在saveConfig和loadConfig之间保持一致性', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            doubleClickEnabled: fc.boolean(),
            zoneWidth: fc.integer({ min: 50, max: 300 })
          }),
          async (config) => {
            const configManager = new ConfigManager();
            
            // 设置配置
            configManager.config.doubleClickEnabled = config.doubleClickEnabled;
            configManager.config.zoneWidth = config.zoneWidth;
            
            // 保存
            await configManager.saveConfig();
            
            // 创建新实例并加载
            const configManager2 = new ConfigManager();
            await configManager2.loadConfig();
            
            // 验证一致性
            assert.strictEqual(configManager2.config.doubleClickEnabled, config.doubleClickEnabled,
              'doubleClickEnabled not preserved after save/load');
            assert.strictEqual(configManager2.config.zoneWidth, config.zoneWidth,
              'zoneWidth not preserved after save/load');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在验证后保持zoneWidth的round-trip一致性', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: -500, max: 1000 }), // 包括超出范围的值
          async (inputWidth) => {
            // 第一个ConfigManager实例：保存配置（会被验证）
            const configManager1 = new ConfigManager();
            await configManager1.init();
            const validatedWidth = await configManager1.setZoneWidth(inputWidth);
            
            // 第二个ConfigManager实例：模拟扩展重新加载后读取
            const configManager2 = new ConfigManager();
            await configManager2.init();
            
            // 验证round-trip一致性（应该得到验证后的值）
            assert.strictEqual(configManager2.get('zoneWidth'), validatedWidth,
              `round-trip failed: saved ${validatedWidth}, loaded ${configManager2.get('zoneWidth')}`);
            
            // 验证值在有效范围内
            assert.ok(validatedWidth >= 50 && validatedWidth <= 300,
              `validated width ${validatedWidth} out of range`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

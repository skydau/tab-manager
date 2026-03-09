/**
 * End-to-End Integration Tests for Chrome Tab Manager
 * 
 * Tests complete workflows from user actions to final outcomes,
 * verifying all components working together.
 * 
 * Task 11: 编写端到端集成测试
 * - 测试双击关闭标签页的完整流程
 * - 测试URL重复检测的完整流程
 * - 测试配置变更的同步流程
 * - 测试错误场景的降级处理
 * 
 * 验证需求: 所有需求
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert';
import { JSDOM } from 'jsdom';

// Setup test environment
function setupTestEnvironment() {
  // Create DOM environment
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
    url: 'https://example.com'
  });
  
  global.document = dom.window.document;
  global.window = dom.window;
  global.Element = dom.window.Element;
  global.HTMLElement = dom.window.HTMLElement;
  
  // Mock chrome storage
  const storageMock = {
    data: {},
    sync: {
      get: mock.fn(async (keys) => {
        const result = {};
        if (Array.isArray(keys)) {
          keys.forEach(key => {
            if (storageMock.data[key] !== undefined) {
              result[key] = storageMock.data[key];
            }
          });
        }
        return result;
      }),
      set: mock.fn(async (items) => {
        Object.assign(storageMock.data, items);
      })
    },
    onChanged: {
      addListener: mock.fn((callback) => {
        storageMock.onChanged._callback = callback;
      }),
      _callback: null,
      _trigger: (changes, namespace) => {
        if (storageMock.onChanged._callback) {
          storageMock.onChanged._callback(changes, namespace);
        }
      }
    }
  };
  
  // Mock chrome tabs
  const tabsMock = {
    _tabs: [],
    _nextId: 1,
    get: mock.fn(async (tabId) => {
      const tab = tabsMock._tabs.find(t => t.id === tabId);
      if (!tab) throw new Error('Tab not found');
      return tab;
    }),
    query: mock.fn(async (queryInfo) => {
      let results = [...tabsMock._tabs];
      if (queryInfo.windowId !== undefined) {
        results = results.filter(t => t.windowId === queryInfo.windowId);
      }
      return results;
    }),
    remove: mock.fn(async (tabId) => {
      const index = tabsMock._tabs.findIndex(t => t.id === tabId);
      if (index !== -1) {
        tabsMock._tabs.splice(index, 1);
      }
    }),
    update: mock.fn(async (tabId, updateInfo) => {
      const tab = tabsMock._tabs.find(t => t.id === tabId);
      if (tab) {
        Object.assign(tab, updateInfo);
      }
      return tab;
    }),
    onCreated: {
      addListener: mock.fn((callback) => {
        tabsMock.onCreated._callback = callback;
      }),
      _callback: null,
      _trigger: (tab) => {
        if (tabsMock.onCreated._callback) {
          tabsMock.onCreated._callback(tab);
        }
      }
    },
    _createTab: (url, windowId = 1) => {
      const tab = {
        id: tabsMock._nextId++,
        url,
        windowId,
        active: false,
        index: tabsMock._tabs.length
      };
      tabsMock._tabs.push(tab);
      return tab;
    },
    _reset: () => {
      tabsMock._tabs = [];
      tabsMock._nextId = 1;
    }
  };
  
  // Mock chrome windows
  const windowsMock = {
    update: mock.fn(async (windowId, updateInfo) => {
      return { id: windowId, ...updateInfo };
    })
  };
  
  // Mock chrome runtime
  const runtimeMock = {
    sendMessage: mock.fn(async (message) => {
      // Simulate message passing to background
      if (message.action === 'closeCurrentTab' && runtimeMock._messageHandler) {
        const sender = { tab: { id: runtimeMock._currentTabId || 1 } };
        runtimeMock._messageHandler(message, sender);
      }
    }),
    onMessage: {
      addListener: mock.fn((callback) => {
        runtimeMock._messageHandler = callback;
      })
    },
    _messageHandler: null,
    _currentTabId: null
  };
  
  // Setup global chrome object
  global.chrome = {
    storage: storageMock,
    tabs: tabsMock,
    windows: windowsMock,
    runtime: runtimeMock
  };
  
  return {
    dom,
    storageMock,
    tabsMock,
    windowsMock,
    runtimeMock
  };
}

function cleanupTestEnvironment() {
  delete global.document;
  delete global.window;
  delete global.Element;
  delete global.HTMLElement;
  delete global.chrome;
}

describe('E2E Integration Tests', () => {
  let env;
  let PageClickHandler;
  let TabManager;
  
  beforeEach(async () => {
    env = setupTestEnvironment();
    
    // Import modules after setting up mocks
    PageClickHandler = (await import('../../content/page-click-handler.js')).default;
    TabManager = (await import('../../background.js')).default;
  });
  
  afterEach(() => {
    cleanupTestEnvironment();
  });

  describe('双击关闭标签页完整流程', () => {
    it('应该完成从双击到标签关闭的完整流程', async () => {
      // 设置初始配置
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // 创建测试标签页
      const testTab = env.tabsMock._createTab('https://example.com', 1);
      env.runtimeMock._currentTabId = testTab.id;
      
      // 初始化TabManager（background）
      const tabManager = new TabManager();
      await tabManager.init();
      
      // 初始化PageClickHandler（content script）
      const handler = new PageClickHandler();
      await handler.init();
      
      // 验证初始状态
      assert.strictEqual(handler.enabled, true, '双击功能应该启用');
      assert.strictEqual(handler.zoneWidth, 100, 'Zone宽度应该为100');
      assert.strictEqual(env.tabsMock._tabs.length, 1, '应该有1个标签页');
      
      // 创建非交互元素
      const div = document.createElement('div');
      document.body.appendChild(div);
      
      // 模拟在左侧Active_Zone内双击
      global.window.innerWidth = 1920;
      const event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 50, // 在左侧Active_Zone内
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });
      
      // 触发双击事件
      await handler.handleDoubleClick(event);
      
      // 验证结果
      assert.strictEqual(
        env.runtimeMock.sendMessage.mock.calls.length,
        1,
        '应该发送关闭消息'
      );
      assert.deepStrictEqual(
        env.runtimeMock.sendMessage.mock.calls[0].arguments[0],
        { action: 'closeCurrentTab' },
        '应该发送正确的消息'
      );
      
      // 等待异步操作完成
      await new Promise(resolve => setTimeout(resolve, 10));
      
      // 验证标签页已关闭
      assert.strictEqual(
        env.tabsMock._tabs.length,
        0,
        '标签页应该被关闭'
      );
    });
    
    it('应该在中间区域双击时不关闭标签页', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      const testTab = env.tabsMock._createTab('https://example.com', 1);
      env.runtimeMock._currentTabId = testTab.id;
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      const handler = new PageClickHandler();
      await handler.init();
      
      const div = document.createElement('div');
      document.body.appendChild(div);
      
      // 模拟在中间区域双击
      global.window.innerWidth = 1920;
      const event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 960, // 在中间区域
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });
      
      await handler.handleDoubleClick(event);
      
      // 验证没有发送关闭消息
      assert.strictEqual(
        env.runtimeMock.sendMessage.mock.calls.length,
        0,
        '不应该发送关闭消息'
      );
      
      // 验证标签页仍然存在
      assert.strictEqual(
        env.tabsMock._tabs.length,
        1,
        '标签页应该保持打开'
      );
    });

    it('应该在交互元素上双击时不关闭标签页', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      const testTab = env.tabsMock._createTab('https://example.com', 1);
      env.runtimeMock._currentTabId = testTab.id;
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      const handler = new PageClickHandler();
      await handler.init();
      
      // 创建交互元素（按钮）
      const button = document.createElement('button');
      document.body.appendChild(button);
      
      // 模拟在左侧Active_Zone内的按钮上双击
      global.window.innerWidth = 1920;
      const event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 50,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: button, enumerable: true });
      
      await handler.handleDoubleClick(event);
      
      // 验证没有发送关闭消息
      assert.strictEqual(
        env.runtimeMock.sendMessage.mock.calls.length,
        0,
        '不应该发送关闭消息'
      );
      
      // 验证标签页仍然存在
      assert.strictEqual(
        env.tabsMock._tabs.length,
        1,
        '标签页应该保持打开'
      );
    });
    
    it('应该在右侧Active_Zone内双击时关闭标签页', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      const testTab = env.tabsMock._createTab('https://example.com', 1);
      env.runtimeMock._currentTabId = testTab.id;
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      const handler = new PageClickHandler();
      await handler.init();
      
      const div = document.createElement('div');
      document.body.appendChild(div);
      
      // 模拟在右侧Active_Zone内双击
      global.window.innerWidth = 1920;
      const event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 1850, // 在右侧Active_Zone内 (>= 1920 - 100)
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });
      
      await handler.handleDoubleClick(event);
      
      // 验证发送了关闭消息
      assert.strictEqual(
        env.runtimeMock.sendMessage.mock.calls.length,
        1,
        '应该发送关闭消息'
      );
      
      await new Promise(resolve => setTimeout(resolve, 10));
      
      // 验证标签页已关闭
      assert.strictEqual(
        env.tabsMock._tabs.length,
        0,
        '标签页应该被关闭'
      );
    });
  });

  describe('URL重复检测完整流程', () => {
    it('应该检测到重复URL并激活已存在的标签页', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // 创建已存在的标签页
      const existingTab = env.tabsMock._createTab('https://example.com/page', 1);
      
      // 初始化TabManager
      const tabManager = new TabManager();
      await tabManager.init();
      
      // 验证初始状态
      assert.strictEqual(env.tabsMock._tabs.length, 1, '应该有1个标签页');
      
      // 创建新标签页（相同URL）
      const newTab = env.tabsMock._createTab('https://example.com/page', 1);
      
      // 触发标签创建事件
      await tabManager.handleTabCreated(newTab);
      
      // 验证已存在的标签页被激活
      assert.strictEqual(
        env.tabsMock.update.mock.calls.length,
        1,
        '应该调用tabs.update激活标签页'
      );
      assert.strictEqual(
        env.tabsMock.update.mock.calls[0].arguments[0],
        existingTab.id,
        '应该激活已存在的标签页'
      );
      assert.deepStrictEqual(
        env.tabsMock.update.mock.calls[0].arguments[1],
        { active: true },
        '应该设置active为true'
      );
      
      // 验证窗口被切换
      assert.strictEqual(
        env.windowsMock.update.mock.calls.length,
        1,
        '应该调用windows.update切换窗口'
      );
      assert.strictEqual(
        env.windowsMock.update.mock.calls[0].arguments[0],
        existingTab.windowId,
        '应该切换到正确的窗口'
      );
      
      // 验证新标签页被关闭
      assert.strictEqual(
        env.tabsMock.remove.mock.calls.length,
        1,
        '应该调用tabs.remove关闭新标签页'
      );
      assert.strictEqual(
        env.tabsMock.remove.mock.calls[0].arguments[0],
        newTab.id,
        '应该关闭新标签页'
      );
      
      // 验证最终只有1个标签页
      assert.strictEqual(
        env.tabsMock._tabs.length,
        1,
        '最终应该只有1个标签页'
      );
    });
    
    it('应该允许打开不同URL的新标签页', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // 创建已存在的标签页
      env.tabsMock._createTab('https://example.com/page1', 1);
      
      // 初始化TabManager
      const tabManager = new TabManager();
      await tabManager.init();
      
      // 创建新标签页（不同URL）
      const newTab = env.tabsMock._createTab('https://example.com/page2', 1);
      
      // 触发标签创建事件
      await tabManager.handleTabCreated(newTab);
      
      // 验证没有激活操作
      assert.strictEqual(
        env.tabsMock.update.mock.calls.length,
        0,
        '不应该调用tabs.update'
      );
      
      // 验证没有关闭新标签页
      assert.strictEqual(
        env.tabsMock.remove.mock.calls.length,
        0,
        '不应该关闭新标签页'
      );
      
      // 验证有2个标签页
      assert.strictEqual(
        env.tabsMock._tabs.length,
        2,
        '应该有2个标签页'
      );
    });

    it('应该区分不同hash的URL', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // 创建已存在的标签页
      env.tabsMock._createTab('https://example.com/page#section1', 1);
      
      // 初始化TabManager
      const tabManager = new TabManager();
      await tabManager.init();
      
      // 创建新标签页（不同hash）
      const newTab = env.tabsMock._createTab('https://example.com/page#section2', 1);
      
      // 触发标签创建事件
      await tabManager.handleTabCreated(newTab);
      
      // 验证没有关闭新标签页（因为hash不同）
      assert.strictEqual(
        env.tabsMock.remove.mock.calls.length,
        0,
        '不应该关闭新标签页'
      );
      
      // 验证有2个标签页
      assert.strictEqual(
        env.tabsMock._tabs.length,
        2,
        '应该有2个标签页（hash不同）'
      );
    });
    
    it('应该区分不同查询参数的URL', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // 创建已存在的标签页
      env.tabsMock._createTab('https://example.com/page?id=1', 1);
      
      // 初始化TabManager
      const tabManager = new TabManager();
      await tabManager.init();
      
      // 创建新标签页（不同查询参数）
      const newTab = env.tabsMock._createTab('https://example.com/page?id=2', 1);
      
      // 触发标签创建事件
      await tabManager.handleTabCreated(newTab);
      
      // 验证没有关闭新标签页（因为查询参数不同）
      assert.strictEqual(
        env.tabsMock.remove.mock.calls.length,
        0,
        '不应该关闭新标签页'
      );
      
      // 验证有2个标签页
      assert.strictEqual(
        env.tabsMock._tabs.length,
        2,
        '应该有2个标签页（查询参数不同）'
      );
    });
    
    it('应该忽略新标签页和about:blank', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // 初始化TabManager
      const tabManager = new TabManager();
      await tabManager.init();
      
      // 创建chrome://newtab/标签页
      const newTabPage = env.tabsMock._createTab('chrome://newtab/', 1);
      await tabManager.handleTabCreated(newTabPage);
      
      // 创建about:blank标签页
      const blankTab = env.tabsMock._createTab('about:blank', 1);
      await tabManager.handleTabCreated(blankTab);
      
      // 验证没有进行URL检查
      assert.strictEqual(
        env.tabsMock.query.mock.calls.length,
        0,
        '不应该查询标签页（没有进行URL检查）'
      );
      
      // 验证有2个标签页
      assert.strictEqual(
        env.tabsMock._tabs.length,
        2,
        '应该有2个标签页'
      );
    });
  });

  describe('配置变更同步流程', () => {
    it('应该在禁用双击功能后停止监听事件', async () => {
      // 初始配置：启用
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      const testTab = env.tabsMock._createTab('https://example.com', 1);
      env.runtimeMock._currentTabId = testTab.id;
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      const handler = new PageClickHandler();
      await handler.init();
      
      // 验证初始状态
      assert.strictEqual(handler.enabled, true, '初始应该启用');
      
      // 模拟配置变更：禁用双击功能
      env.storageMock.data.doubleClickEnabled = false;
      env.storageMock.onChanged._trigger({
        doubleClickEnabled: {
          oldValue: true,
          newValue: false
        }
      }, 'sync');
      
      // 验证状态已更新
      assert.strictEqual(handler.enabled, false, '应该禁用');
      
      // 尝试双击
      const div = document.createElement('div');
      document.body.appendChild(div);
      global.window.innerWidth = 1920;
      const event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 50,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });
      
      await handler.handleDoubleClick(event);
      
      // 验证没有发送关闭消息
      assert.strictEqual(
        env.runtimeMock.sendMessage.mock.calls.length,
        0,
        '禁用后不应该发送关闭消息'
      );
    });
    
    it('应该在启用双击功能后开始监听事件', async () => {
      // 初始配置：禁用
      env.storageMock.data = {
        doubleClickEnabled: false,
        zoneWidth: 100
      };
      
      const testTab = env.tabsMock._createTab('https://example.com', 1);
      env.runtimeMock._currentTabId = testTab.id;
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      const handler = new PageClickHandler();
      await handler.init();
      
      // 验证初始状态
      assert.strictEqual(handler.enabled, false, '初始应该禁用');
      
      // 模拟配置变更：启用双击功能
      env.storageMock.data.doubleClickEnabled = true;
      env.storageMock.onChanged._trigger({
        doubleClickEnabled: {
          oldValue: false,
          newValue: true
        }
      }, 'sync');
      
      // 验证状态已更新
      assert.strictEqual(handler.enabled, true, '应该启用');
      
      // 尝试双击
      const div = document.createElement('div');
      document.body.appendChild(div);
      global.window.innerWidth = 1920;
      const event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 50,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });
      
      await handler.handleDoubleClick(event);
      
      // 验证发送了关闭消息
      assert.strictEqual(
        env.runtimeMock.sendMessage.mock.calls.length,
        1,
        '启用后应该发送关闭消息'
      );
    });

    it('应该在zoneWidth变更后使用新的区域宽度', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      const testTab = env.tabsMock._createTab('https://example.com', 1);
      env.runtimeMock._currentTabId = testTab.id;
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      const handler = new PageClickHandler();
      await handler.init();
      
      // 验证初始zoneWidth
      assert.strictEqual(handler.zoneWidth, 100, '初始zoneWidth应该为100');
      
      // 在clientX=150的位置双击（超出初始zone）
      const div = document.createElement('div');
      document.body.appendChild(div);
      global.window.innerWidth = 1920;
      let event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 150,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });
      
      await handler.handleDoubleClick(event);
      
      // 验证没有发送关闭消息（超出zone）
      assert.strictEqual(
        env.runtimeMock.sendMessage.mock.calls.length,
        0,
        '超出zone不应该发送关闭消息'
      );
      
      // 模拟配置变更：增加zoneWidth到200
      env.storageMock.data.zoneWidth = 200;
      env.storageMock.onChanged._trigger({
        zoneWidth: {
          oldValue: 100,
          newValue: 200
        }
      }, 'sync');
      
      // 验证zoneWidth已更新
      assert.strictEqual(handler.zoneWidth, 200, 'zoneWidth应该更新为200');
      
      // 再次在clientX=150的位置双击（现在在zone内）
      event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 150,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });
      
      await handler.handleDoubleClick(event);
      
      // 验证发送了关闭消息（现在在zone内）
      assert.strictEqual(
        env.runtimeMock.sendMessage.mock.calls.length,
        1,
        '在新zone内应该发送关闭消息'
      );
    });
    
    it('应该持久化配置变更', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      // 修改配置
      await tabManager.configManager.set('doubleClickEnabled', false);
      await tabManager.configManager.set('zoneWidth', 200);
      
      // 验证配置已保存到storage
      assert.strictEqual(
        env.storageMock.data.doubleClickEnabled,
        false,
        '应该保存doubleClickEnabled'
      );
      assert.strictEqual(
        env.storageMock.data.zoneWidth,
        200,
        '应该保存zoneWidth'
      );
      
      // 验证调用了storage.set
      assert.ok(
        env.storageMock.sync.set.mock.calls.length >= 2,
        '应该调用storage.set保存配置'
      );
    });
  });

  describe('错误场景降级处理', () => {
    it('应该在标签关闭失败时记录错误但不抛出异常', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // Mock tabs.get to throw error
      env.tabsMock.get.mock.mockImplementation(async () => {
        throw new Error('Tab not found');
      });
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      // Mock console.error
      const originalConsoleError = console.error;
      const errorLogs = [];
      console.error = (...args) => errorLogs.push(args);
      
      // 尝试关闭不存在的标签页
      await tabManager.closeTab(999);
      
      // 验证错误被记录
      assert.ok(
        errorLogs.length > 0,
        '应该记录错误'
      );
      assert.ok(
        errorLogs.some(log => log[0].includes('Failed to close tab')),
        '错误消息应该包含"Failed to close tab"'
      );
      
      console.error = originalConsoleError;
    });
    
    it('应该在URL检查失败时允许打开新标签页', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // Mock tabs.query to throw error
      env.tabsMock.query.mock.mockImplementation(async () => {
        throw new Error('Query failed');
      });
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      // Mock console.error
      const originalConsoleError = console.error;
      const errorLogs = [];
      console.error = (...args) => errorLogs.push(args);
      
      // 创建新标签页
      const newTab = env.tabsMock._createTab('https://example.com', 1);
      
      // 触发标签创建事件
      await tabManager.handleTabCreated(newTab);
      
      // 验证错误被记录
      assert.ok(
        errorLogs.length > 0,
        '应该记录错误'
      );
      
      // 验证新标签页没有被关闭（降级策略）
      assert.strictEqual(
        env.tabsMock.remove.mock.calls.length,
        0,
        '不应该关闭新标签页（降级策略）'
      );
      
      console.error = originalConsoleError;
    });
    
    it('应该在标签激活失败时允许打开新标签页', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // 创建已存在的标签页
      const existingTab = env.tabsMock._createTab('https://example.com', 1);
      
      // Mock windows.update to throw error
      env.windowsMock.update.mock.mockImplementation(async () => {
        throw new Error('Window not found');
      });
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      // Mock console.error
      const originalConsoleError = console.error;
      const errorLogs = [];
      console.error = (...args) => errorLogs.push(args);
      
      // 创建新标签页（相同URL）
      const newTab = env.tabsMock._createTab('https://example.com', 1);
      
      // 触发标签创建事件
      await tabManager.handleTabCreated(newTab);
      
      // 验证错误被记录
      assert.ok(
        errorLogs.length > 0,
        '应该记录错误'
      );
      
      // 验证新标签页没有被关闭（降级策略）
      // 注意：由于激活失败，新标签页应该保持打开
      assert.strictEqual(
        env.tabsMock._tabs.length,
        2,
        '激活失败时应该保持两个标签页（降级策略）'
      );
      
      console.error = originalConsoleError;
    });

    it('应该在URL检查超时时允许打开新标签页', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // Mock tabs.query to take longer than 200ms
      env.tabsMock.query.mock.mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 300));
        return [{ id: 1, url: 'https://example.com', windowId: 1 }];
      });
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      // 创建新标签页
      const newTab = env.tabsMock._createTab('https://example.com', 1);
      
      const startTime = Date.now();
      
      // 触发标签创建事件
      await tabManager.handleTabCreated(newTab);
      
      const duration = Date.now() - startTime;
      
      // 验证在超时时间内完成
      assert.ok(
        duration < 250,
        '应该在超时时间内完成（200ms + buffer）'
      );
      
      // 验证新标签页没有被关闭（超时降级）
      assert.strictEqual(
        env.tabsMock.remove.mock.calls.length,
        0,
        '超时时不应该关闭新标签页'
      );
    });
    
    it('应该在content script发送消息失败时不影响用户体验', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // Mock runtime.sendMessage to throw error
      env.runtimeMock.sendMessage.mock.mockImplementation(async () => {
        throw new Error('Runtime error');
      });
      
      const handler = new PageClickHandler();
      await handler.init();
      
      // Mock console.error
      const originalConsoleError = console.error;
      const errorLogs = [];
      console.error = (...args) => errorLogs.push(args);
      
      const div = document.createElement('div');
      document.body.appendChild(div);
      global.window.innerWidth = 1920;
      const event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 50,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });
      
      // 应该不抛出异常
      await assert.doesNotReject(
        async () => await handler.handleDoubleClick(event),
        '不应该抛出异常'
      );
      
      // 验证错误被记录
      assert.ok(
        errorLogs.length > 0,
        '应该记录错误'
      );
      
      console.error = originalConsoleError;
    });
  });

  describe('复杂场景集成测试', () => {
    it('应该处理多窗口场景下的URL重复检测', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // 创建窗口1中的标签页
      const tab1 = env.tabsMock._createTab('https://example.com', 1);
      
      // 创建窗口2中的标签页（相同URL）
      const tab2 = env.tabsMock._createTab('https://example.com', 2);
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      // 在窗口2中创建新标签页（相同URL）
      const newTab = env.tabsMock._createTab('https://example.com', 2);
      
      // 触发标签创建事件
      await tabManager.handleTabCreated(newTab);
      
      // 验证激活了已存在的标签页（应该是tab2，因为在同一窗口）
      assert.strictEqual(
        env.tabsMock.update.mock.calls.length,
        1,
        '应该激活已存在的标签页'
      );
      
      // 验证新标签页被关闭
      assert.strictEqual(
        env.tabsMock.remove.mock.calls.length,
        1,
        '应该关闭新标签页'
      );
      
      // 验证最终有2个标签页
      assert.strictEqual(
        env.tabsMock._tabs.length,
        2,
        '应该有2个标签页'
      );
    });
    
    it('应该处理最后一个标签页的关闭', async () => {
      env.storageMock.data = {
        doubleClickEnabled: true,
        zoneWidth: 100
      };
      
      // 创建唯一的标签页
      const testTab = env.tabsMock._createTab('https://example.com', 1);
      env.runtimeMock._currentTabId = testTab.id;
      
      const tabManager = new TabManager();
      await tabManager.init();
      
      const handler = new PageClickHandler();
      await handler.init();
      
      // 验证初始状态
      assert.strictEqual(env.tabsMock._tabs.length, 1, '应该有1个标签页');
      
      // 双击关闭
      const div = document.createElement('div');
      document.body.appendChild(div);
      global.window.innerWidth = 1920;
      const event = new env.dom.window.MouseEvent('dblclick', {
        clientX: 50,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });
      
      await handler.handleDoubleClick(event);
      await new Promise(resolve => setTimeout(resolve, 10));
      
      // 验证标签页被关闭
      assert.strictEqual(
        env.tabsMock.remove.mock.calls.length,
        1,
        '应该调用tabs.remove'
      );
      
      // 验证标签页已关闭（浏览器会自动创建新标签页）
      assert.strictEqual(
        env.tabsMock._tabs.length,
        0,
        '标签页应该被关闭'
      );
    });
    
    it('应该处理配置加载失败的情况', async () => {
      // Mock storage.get to throw error
      env.storageMock.sync.get.mock.mockImplementation(async () => {
        throw new Error('Storage error');
      });
      
      // Mock console.error
      const originalConsoleError = console.error;
      const errorLogs = [];
      console.error = (...args) => errorLogs.push(args);
      
      const handler = new PageClickHandler();
      await handler.init();
      
      // 验证使用了默认配置
      assert.strictEqual(handler.enabled, true, '应该使用默认值true');
      assert.strictEqual(handler.zoneWidth, 100, '应该使用默认值100');
      
      // 验证错误被记录
      assert.ok(
        errorLogs.length > 0,
        '应该记录错误'
      );
      
      console.error = originalConsoleError;
    });
  });
});

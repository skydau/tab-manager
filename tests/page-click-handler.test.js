/**
 * Unit Tests for PageClickHandler
 * 
 * Tests specific examples, edge cases, and integration points
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert';
import { JSDOM } from 'jsdom';
import PageClickHandler from '../content/page-click-handler.js';

// Setup DOM environment
function createDOMEnvironment() {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
    url: 'https://example.com'
  });
  global.document = dom.window.document;
  global.window = dom.window;
  global.Element = dom.window.Element;
  global.HTMLElement = dom.window.HTMLElement;
  return dom;
}

// Mock chrome API
function createChromeMock() {
  const storageMock = {
    sync: {
      get: mock.fn(async (keys) => {
        return {
          doubleClickEnabled: true,
          zoneWidth: 100
        };
      }),
      set: mock.fn(async (data) => {
        return;
      })
    },
    onChanged: {
      addListener: mock.fn((callback) => {
        // Store callback for later invocation
        storageMock.onChanged._callback = callback;
      }),
      _callback: null
    }
  };

  const runtimeMock = {
    sendMessage: mock.fn(async (message) => {
      return;
    })
  };

  global.chrome = {
    storage: storageMock,
    runtime: runtimeMock
  };

  return { storageMock, runtimeMock };
}

describe('PageClickHandler Unit Tests', () => {
  let dom;
  let chromeMock;

  beforeEach(() => {
    dom = createDOMEnvironment();
    chromeMock = createChromeMock();
  });

  afterEach(() => {
    // Clean up
    delete global.document;
    delete global.window;
    delete global.Element;
    delete global.HTMLElement;
    delete global.chrome;
  });

  describe('初始化和配置', () => {
    it('应该使用默认配置初始化', async () => {
      const handler = new PageClickHandler();
      
      assert.strictEqual(handler.enabled, true);
      assert.strictEqual(handler.zoneWidth, 100);
      assert.strictEqual(handler.DOUBLE_CLICK_THRESHOLD, 300);
    });

    it('应该从chrome.storage加载配置', async () => {
      chromeMock.storageMock.sync.get = mock.fn(async (keys) => {
        return {
          doubleClickEnabled: false,
          zoneWidth: 150
        };
      });

      const handler = new PageClickHandler();
      await handler.loadConfig();

      assert.strictEqual(handler.enabled, false);
      assert.strictEqual(handler.zoneWidth, 150);
      assert.strictEqual(chromeMock.storageMock.sync.get.mock.calls.length, 1);
    });

    it('应该在配置加载失败时使用默认值', async () => {
      chromeMock.storageMock.sync.get = mock.fn(async () => {
        throw new Error('Storage error');
      });

      const handler = new PageClickHandler();
      await handler.loadConfig();

      assert.strictEqual(handler.enabled, true);
      assert.strictEqual(handler.zoneWidth, 100);
    });

    it('应该在配置为空时使用默认值', async () => {
      chromeMock.storageMock.sync.get = mock.fn(async () => {
        return {};
      });

      const handler = new PageClickHandler();
      await handler.loadConfig();

      assert.strictEqual(handler.enabled, true);
      assert.strictEqual(handler.zoneWidth, 100);
    });
  });

  describe('事件监听器管理', () => {
    it('应该在启用时附加事件监听器', async () => {
      const handler = new PageClickHandler();
      handler.enabled = true;
      
      const addEventListenerSpy = mock.method(document, 'addEventListener');
      handler.attachListener();

      assert.strictEqual(addEventListenerSpy.mock.calls.length, 1);
      assert.strictEqual(addEventListenerSpy.mock.calls[0].arguments[0], 'dblclick');
      assert.strictEqual(typeof addEventListenerSpy.mock.calls[0].arguments[1], 'function');
    });

    it('应该在禁用时不附加事件监听器', async () => {
      const handler = new PageClickHandler();
      handler.enabled = false;
      
      const addEventListenerSpy = mock.method(document, 'addEventListener');
      handler.attachListener();

      assert.strictEqual(addEventListenerSpy.mock.calls.length, 0);
    });

    it('应该正确移除事件监听器', async () => {
      const handler = new PageClickHandler();
      handler.enabled = true;
      handler.attachListener();

      const removeEventListenerSpy = mock.method(document, 'removeEventListener');
      handler.detachListener();

      assert.strictEqual(removeEventListenerSpy.mock.calls.length, 1);
      assert.strictEqual(removeEventListenerSpy.mock.calls[0].arguments[0], 'dblclick');
      assert.strictEqual(handler.boundHandleDoubleClick, null);
    });

    it('应该在未附加监听器时安全地调用detachListener', async () => {
      const handler = new PageClickHandler();
      
      const removeEventListenerSpy = mock.method(document, 'removeEventListener');
      handler.detachListener();

      assert.strictEqual(removeEventListenerSpy.mock.calls.length, 0);
    });
  });

  describe('Active_Zone检测', () => {
    it('应该在左侧边界上检测为Active_Zone', () => {
      const handler = new PageClickHandler();
      handler.zoneWidth = 100;
      global.window.innerWidth = 1920;

      assert.strictEqual(handler.isInActiveZone(100), true);
      assert.strictEqual(handler.isInActiveZone(50), true);
      assert.strictEqual(handler.isInActiveZone(0), true);
    });

    it('应该在右侧边界上检测为Active_Zone', () => {
      const handler = new PageClickHandler();
      handler.zoneWidth = 100;
      global.window.innerWidth = 1920;

      assert.strictEqual(handler.isInActiveZone(1820), true);
      assert.strictEqual(handler.isInActiveZone(1900), true);
      assert.strictEqual(handler.isInActiveZone(1920), true);
    });

    it('应该在中间区域检测为非Active_Zone', () => {
      const handler = new PageClickHandler();
      handler.zoneWidth = 100;
      global.window.innerWidth = 1920;

      assert.strictEqual(handler.isInActiveZone(101), false);
      assert.strictEqual(handler.isInActiveZone(960), false);
      assert.strictEqual(handler.isInActiveZone(1819), false);
    });

    it('应该处理窗口宽度小于2*zoneWidth的情况', () => {
      const handler = new PageClickHandler();
      handler.zoneWidth = 100;
      global.window.innerWidth = 150;

      // 左侧: clientX <= 100
      assert.strictEqual(handler.isInActiveZone(50), true);
      assert.strictEqual(handler.isInActiveZone(100), true);
      
      // 右侧: clientX >= 50 (150 - 100)
      assert.strictEqual(handler.isInActiveZone(50), true);
      assert.strictEqual(handler.isInActiveZone(75), true);
      assert.strictEqual(handler.isInActiveZone(150), true);
      
      // 当窗口宽度小于2*zoneWidth时，所有点都在Active_Zone内
      // clientX=101 > zoneWidth(100) 但也 >= windowWidth-zoneWidth(50)
      assert.strictEqual(handler.isInActiveZone(101), true);
    });

    it('应该使用配置的zoneWidth值', () => {
      const handler = new PageClickHandler();
      handler.zoneWidth = 200;
      global.window.innerWidth = 1920;

      assert.strictEqual(handler.isInActiveZone(200), true);
      assert.strictEqual(handler.isInActiveZone(201), false);
      assert.strictEqual(handler.isInActiveZone(1720), true);
      assert.strictEqual(handler.isInActiveZone(1719), false);
    });
  });

  describe('双击事件处理', () => {
    it('应该在Active_Zone内非交互元素上发送关闭请求', async () => {
      const handler = new PageClickHandler();
      handler.enabled = true;
      handler.zoneWidth = 100;
      global.window.innerWidth = 1920;

      const div = document.createElement('div');
      document.body.appendChild(div);

      const event = new dom.window.MouseEvent('dblclick', {
        clientX: 50,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });

      await handler.handleDoubleClick(event);

      assert.strictEqual(chromeMock.runtimeMock.sendMessage.mock.calls.length, 1);
      assert.deepStrictEqual(chromeMock.runtimeMock.sendMessage.mock.calls[0].arguments[0], {
        action: 'closeCurrentTab'
      });
    });

    it('应该在中间区域不发送关闭请求', async () => {
      const handler = new PageClickHandler();
      handler.enabled = true;
      handler.zoneWidth = 100;
      global.window.innerWidth = 1920;

      const div = document.createElement('div');
      document.body.appendChild(div);

      const event = new dom.window.MouseEvent('dblclick', {
        clientX: 960,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });

      await handler.handleDoubleClick(event);

      assert.strictEqual(chromeMock.runtimeMock.sendMessage.mock.calls.length, 0);
    });

    it('应该在交互元素上不发送关闭请求', async () => {
      const handler = new PageClickHandler();
      handler.enabled = true;
      handler.zoneWidth = 100;
      global.window.innerWidth = 1920;

      const button = document.createElement('button');
      document.body.appendChild(button);

      const event = new dom.window.MouseEvent('dblclick', {
        clientX: 50,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: button, enumerable: true });

      await handler.handleDoubleClick(event);

      assert.strictEqual(chromeMock.runtimeMock.sendMessage.mock.calls.length, 0);
    });

    it('应该在禁用时不发送关闭请求', async () => {
      const handler = new PageClickHandler();
      handler.enabled = false;
      handler.zoneWidth = 100;
      global.window.innerWidth = 1920;

      const div = document.createElement('div');
      document.body.appendChild(div);

      const event = new dom.window.MouseEvent('dblclick', {
        clientX: 50,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });

      await handler.handleDoubleClick(event);

      assert.strictEqual(chromeMock.runtimeMock.sendMessage.mock.calls.length, 0);
    });

    it('应该处理sendMessage失败的情况', async () => {
      chromeMock.runtimeMock.sendMessage = mock.fn(async () => {
        throw new Error('Runtime error');
      });

      const handler = new PageClickHandler();
      handler.enabled = true;
      handler.zoneWidth = 100;
      global.window.innerWidth = 1920;

      const div = document.createElement('div');
      document.body.appendChild(div);

      const event = new dom.window.MouseEvent('dblclick', {
        clientX: 50,
        bubbles: true
      });
      Object.defineProperty(event, 'target', { value: div, enumerable: true });

      // 不应该抛出错误
      await assert.doesNotReject(async () => {
        await handler.handleDoubleClick(event);
      });
    });
  });

  describe('配置变更监听', () => {
    it('应该注册配置变更监听器', () => {
      const handler = new PageClickHandler();
      handler.listenConfigChanges();

      assert.strictEqual(chromeMock.storageMock.onChanged.addListener.mock.calls.length, 1);
      assert.strictEqual(typeof chromeMock.storageMock.onChanged.addListener.mock.calls[0].arguments[0], 'function');
    });

    it('应该在doubleClickEnabled变更时更新状态', async () => {
      const handler = new PageClickHandler();
      handler.enabled = true;
      handler.listenConfigChanges();

      const attachSpy = mock.method(handler, 'attachListener');
      const detachSpy = mock.method(handler, 'detachListener');

      // 模拟配置变更
      const callback = chromeMock.storageMock.onChanged.addListener.mock.calls[0].arguments[0];
      callback({
        doubleClickEnabled: {
          oldValue: true,
          newValue: false
        }
      }, 'sync');

      assert.strictEqual(handler.enabled, false);
      assert.strictEqual(detachSpy.mock.calls.length, 1);
    });

    it('应该在doubleClickEnabled启用时附加监听器', async () => {
      const handler = new PageClickHandler();
      handler.enabled = false;
      handler.listenConfigChanges();

      const attachSpy = mock.method(handler, 'attachListener');

      // 模拟配置变更
      const callback = chromeMock.storageMock.onChanged.addListener.mock.calls[0].arguments[0];
      callback({
        doubleClickEnabled: {
          oldValue: false,
          newValue: true
        }
      }, 'sync');

      assert.strictEqual(handler.enabled, true);
      assert.strictEqual(attachSpy.mock.calls.length, 1);
    });

    it('应该在zoneWidth变更时更新值', async () => {
      const handler = new PageClickHandler();
      handler.zoneWidth = 100;
      handler.listenConfigChanges();

      // 模拟配置变更
      const callback = chromeMock.storageMock.onChanged.addListener.mock.calls[0].arguments[0];
      callback({
        zoneWidth: {
          oldValue: 100,
          newValue: 200
        }
      }, 'sync');

      assert.strictEqual(handler.zoneWidth, 200);
    });

    it('应该忽略非sync命名空间的变更', async () => {
      const handler = new PageClickHandler();
      handler.enabled = true;
      handler.zoneWidth = 100;
      handler.listenConfigChanges();

      // 模拟配置变更
      const callback = chromeMock.storageMock.onChanged.addListener.mock.calls[0].arguments[0];
      callback({
        doubleClickEnabled: {
          oldValue: true,
          newValue: false
        }
      }, 'local');

      assert.strictEqual(handler.enabled, true);
    });

    it('应该在配置值相同时不重新附加监听器', async () => {
      const handler = new PageClickHandler();
      handler.enabled = true;
      handler.listenConfigChanges();

      const attachSpy = mock.method(handler, 'attachListener');
      const detachSpy = mock.method(handler, 'detachListener');

      // 模拟配置变更（值相同）
      const callback = chromeMock.storageMock.onChanged.addListener.mock.calls[0].arguments[0];
      callback({
        doubleClickEnabled: {
          oldValue: true,
          newValue: true
        }
      }, 'sync');

      assert.strictEqual(handler.enabled, true);
      assert.strictEqual(attachSpy.mock.calls.length, 0);
      assert.strictEqual(detachSpy.mock.calls.length, 0);
    });
  });

  describe('集成测试', () => {
    it('应该完整初始化并准备好处理事件', async () => {
      const handler = new PageClickHandler();
      await handler.init();

      assert.strictEqual(handler.enabled, true);
      assert.strictEqual(handler.zoneWidth, 100);
      assert.strictEqual(chromeMock.storageMock.sync.get.mock.calls.length, 1);
      assert.strictEqual(chromeMock.storageMock.onChanged.addListener.mock.calls.length, 1);
    });
  });
});

/**
 * Property-Based Tests for PageClickHandler
 * 
 * Tests correctness properties using fast-check library
 * Each test runs at least 100 iterations with random inputs
 * 
 * Properties tested:
 * - Property 1: 左侧Active_Zone内非交互区域双击触发关闭
 * - Property 2: 右侧Active_Zone内非交互区域双击触发关闭
 * - Property 3: 中间区域双击不触发关闭
 * - Property 7: 双击事件响应性能
 * - Property 8: 配置启用时监听双击
 * - Property 9: 配置禁用时不监听双击
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert';
import fc from 'fast-check';
import { JSDOM } from 'jsdom';
import PageClickHandler from '../../content/page-click-handler.js';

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

// Custom arbitraries
const zoneWidthArbitrary = fc.integer({ min: 50, max: 300 });
const windowWidthArbitrary = fc.integer({ min: 800, max: 3840 });
const nonInteractiveTagArbitrary = fc.constantFrom('div', 'span', 'p', 'h1', 'section', 'article');
const interactiveTagArbitrary = fc.constantFrom('a', 'button', 'input', 'textarea', 'select');

// Generate click position in left Active_Zone
const leftZoneClickArbitrary = fc.record({
  zoneWidth: zoneWidthArbitrary,
  windowWidth: windowWidthArbitrary
}).chain(({ zoneWidth, windowWidth }) => 
  fc.record({
    clientX: fc.integer({ min: 0, max: zoneWidth }),
    zoneWidth: fc.constant(zoneWidth),
    windowWidth: fc.constant(windowWidth)
  })
);

// Generate click position in right Active_Zone
const rightZoneClickArbitrary = fc.record({
  zoneWidth: zoneWidthArbitrary,
  windowWidth: windowWidthArbitrary
}).chain(({ zoneWidth, windowWidth }) => 
  fc.record({
    clientX: fc.integer({ min: windowWidth - zoneWidth, max: windowWidth }),
    zoneWidth: fc.constant(zoneWidth),
    windowWidth: fc.constant(windowWidth)
  })
);

// Generate click position in center zone
const centerZoneClickArbitrary = fc.record({
  zoneWidth: zoneWidthArbitrary,
  windowWidth: windowWidthArbitrary
}).chain(({ zoneWidth, windowWidth }) => {
  const leftBoundary = zoneWidth;
  const rightBoundary = windowWidth - zoneWidth;
  
  // Only generate center clicks if there's a center zone
  if (leftBoundary >= rightBoundary) {
    return fc.constant(null);
  }
  
  return fc.record({
    clientX: fc.integer({ min: leftBoundary + 1, max: rightBoundary - 1 }),
    zoneWidth: fc.constant(zoneWidth),
    windowWidth: fc.constant(windowWidth)
  });
}).filter(data => data !== null);

describe('PageClickHandler Property-Based Tests', () => {
  let dom;
  let chromeMock;

  beforeEach(() => {
    dom = createDOMEnvironment();
    chromeMock = createChromeMock();
  });

  afterEach(() => {
    delete global.document;
    delete global.window;
    delete global.Element;
    delete global.HTMLElement;
    delete global.chrome;
  });

  describe('Feature: chrome-tab-manager, Property 1: 左侧Active_Zone内非交互区域双击触发关闭', () => {
    /**
     * **Validates: Requirements 1.1, 1.4, 1.6**
     * 
     * Property: 对于任何页面内容区域的非交互元素，当用户在左侧Active_Zone内
     * （clientX <= zoneWidth）双击该元素时，系统应该关闭当前标签页
     */
    it('应该在左侧Active_Zone内的任意位置触发关闭', async () => {
      await fc.assert(
        fc.asyncProperty(
          leftZoneClickArbitrary,
          nonInteractiveTagArbitrary,
          async ({ clientX, zoneWidth, windowWidth }, tagName) => {
            // Reset mock
            chromeMock.runtimeMock.sendMessage.mock.resetCalls();
            
            const handler = new PageClickHandler();
            handler.enabled = true;
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const element = document.createElement(tagName);
            document.body.appendChild(element);

            const event = new dom.window.MouseEvent('dblclick', {
              clientX: clientX,
              bubbles: true
            });
            Object.defineProperty(event, 'target', { value: element, enumerable: true });

            await handler.handleDoubleClick(event);

            // 验证发送了关闭请求
            assert.strictEqual(
              chromeMock.runtimeMock.sendMessage.mock.calls.length,
              1,
              `Should send close request for click at ${clientX} in left zone (zoneWidth: ${zoneWidth}, windowWidth: ${windowWidth})`
            );
            
            assert.deepStrictEqual(
              chromeMock.runtimeMock.sendMessage.mock.calls[0].arguments[0],
              { action: 'closeCurrentTab' }
            );
            
            // Clean up
            document.body.removeChild(element);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在左侧边界点（clientX = zoneWidth）触发关闭', async () => {
      await fc.assert(
        fc.asyncProperty(
          zoneWidthArbitrary,
          windowWidthArbitrary,
          nonInteractiveTagArbitrary,
          async (zoneWidth, windowWidth, tagName) => {
            chromeMock.runtimeMock.sendMessage.mock.resetCalls();
            
            const handler = new PageClickHandler();
            handler.enabled = true;
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const element = document.createElement(tagName);
            document.body.appendChild(element);

            const event = new dom.window.MouseEvent('dblclick', {
              clientX: zoneWidth,
              bubbles: true
            });
            Object.defineProperty(event, 'target', { value: element, enumerable: true });

            await handler.handleDoubleClick(event);

            assert.strictEqual(
              chromeMock.runtimeMock.sendMessage.mock.calls.length,
              1,
              `Should send close request at left boundary (clientX = ${zoneWidth})`
            );
            
            document.body.removeChild(element);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在左侧Active_Zone内检测为在激活区域', () => {
      fc.assert(
        fc.property(
          leftZoneClickArbitrary,
          ({ clientX, zoneWidth, windowWidth }) => {
            const handler = new PageClickHandler();
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const result = handler.isInActiveZone(clientX);

            assert.strictEqual(
              result,
              true,
              `clientX ${clientX} should be in left Active_Zone (zoneWidth: ${zoneWidth})`
            );
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 2: 右侧Active_Zone内非交互区域双击触发关闭', () => {
    /**
     * **Validates: Requirements 1.1, 1.5, 1.7**
     * 
     * Property: 对于任何页面内容区域的非交互元素，当用户在右侧Active_Zone内
     * （clientX >= window.innerWidth - zoneWidth）双击该元素时，系统应该关闭当前标签页
     */
    it('应该在右侧Active_Zone内的任意位置触发关闭', async () => {
      await fc.assert(
        fc.asyncProperty(
          rightZoneClickArbitrary,
          nonInteractiveTagArbitrary,
          async ({ clientX, zoneWidth, windowWidth }, tagName) => {
            chromeMock.runtimeMock.sendMessage.mock.resetCalls();
            
            const handler = new PageClickHandler();
            handler.enabled = true;
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const element = document.createElement(tagName);
            document.body.appendChild(element);

            const event = new dom.window.MouseEvent('dblclick', {
              clientX: clientX,
              bubbles: true
            });
            Object.defineProperty(event, 'target', { value: element, enumerable: true });

            await handler.handleDoubleClick(event);

            assert.strictEqual(
              chromeMock.runtimeMock.sendMessage.mock.calls.length,
              1,
              `Should send close request for click at ${clientX} in right zone (zoneWidth: ${zoneWidth}, windowWidth: ${windowWidth})`
            );
            
            assert.deepStrictEqual(
              chromeMock.runtimeMock.sendMessage.mock.calls[0].arguments[0],
              { action: 'closeCurrentTab' }
            );
            
            document.body.removeChild(element);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在右侧边界点（clientX = windowWidth - zoneWidth）触发关闭', async () => {
      await fc.assert(
        fc.asyncProperty(
          zoneWidthArbitrary,
          windowWidthArbitrary,
          nonInteractiveTagArbitrary,
          async (zoneWidth, windowWidth, tagName) => {
            chromeMock.runtimeMock.sendMessage.mock.resetCalls();
            
            const handler = new PageClickHandler();
            handler.enabled = true;
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const element = document.createElement(tagName);
            document.body.appendChild(element);

            const rightBoundary = windowWidth - zoneWidth;
            const event = new dom.window.MouseEvent('dblclick', {
              clientX: rightBoundary,
              bubbles: true
            });
            Object.defineProperty(event, 'target', { value: element, enumerable: true });

            await handler.handleDoubleClick(event);

            assert.strictEqual(
              chromeMock.runtimeMock.sendMessage.mock.calls.length,
              1,
              `Should send close request at right boundary (clientX = ${rightBoundary})`
            );
            
            document.body.removeChild(element);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在右侧Active_Zone内检测为在激活区域', () => {
      fc.assert(
        fc.property(
          rightZoneClickArbitrary,
          ({ clientX, zoneWidth, windowWidth }) => {
            const handler = new PageClickHandler();
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const result = handler.isInActiveZone(clientX);

            assert.strictEqual(
              result,
              true,
              `clientX ${clientX} should be in right Active_Zone (windowWidth: ${windowWidth}, zoneWidth: ${zoneWidth})`
            );
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 3: 中间区域双击不触发关闭', () => {
    /**
     * **Validates: Requirements 1.8**
     * 
     * Property: 对于任何双击位置，当clientX坐标在中间区域
     * （zoneWidth < clientX < window.innerWidth - zoneWidth）时，
     * 系统应该不触发标签页关闭操作，无论目标元素是否为交互元素
     */
    it('应该在中间区域的任意位置不触发关闭', async () => {
      await fc.assert(
        fc.asyncProperty(
          centerZoneClickArbitrary,
          fc.oneof(nonInteractiveTagArbitrary, interactiveTagArbitrary),
          async ({ clientX, zoneWidth, windowWidth }, tagName) => {
            chromeMock.runtimeMock.sendMessage.mock.resetCalls();
            
            const handler = new PageClickHandler();
            handler.enabled = true;
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const element = document.createElement(tagName);
            document.body.appendChild(element);

            const event = new dom.window.MouseEvent('dblclick', {
              clientX: clientX,
              bubbles: true
            });
            Object.defineProperty(event, 'target', { value: element, enumerable: true });

            await handler.handleDoubleClick(event);

            assert.strictEqual(
              chromeMock.runtimeMock.sendMessage.mock.calls.length,
              0,
              `Should NOT send close request for click at ${clientX} in center zone (zoneWidth: ${zoneWidth}, windowWidth: ${windowWidth})`
            );
            
            document.body.removeChild(element);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在中间区域检测为不在激活区域', () => {
      fc.assert(
        fc.property(
          centerZoneClickArbitrary,
          ({ clientX, zoneWidth, windowWidth }) => {
            const handler = new PageClickHandler();
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const result = handler.isInActiveZone(clientX);

            assert.strictEqual(
              result,
              false,
              `clientX ${clientX} should NOT be in Active_Zone (zoneWidth: ${zoneWidth}, windowWidth: ${windowWidth})`
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在中间区域对交互和非交互元素都不触发关闭', async () => {
      await fc.assert(
        fc.asyncProperty(
          centerZoneClickArbitrary,
          fc.boolean(),
          async ({ clientX, zoneWidth, windowWidth }, isInteractive) => {
            chromeMock.runtimeMock.sendMessage.mock.resetCalls();
            
            const handler = new PageClickHandler();
            handler.enabled = true;
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const tagName = isInteractive ? 'button' : 'div';
            const element = document.createElement(tagName);
            document.body.appendChild(element);

            const event = new dom.window.MouseEvent('dblclick', {
              clientX: clientX,
              bubbles: true
            });
            Object.defineProperty(event, 'target', { value: element, enumerable: true });

            await handler.handleDoubleClick(event);

            assert.strictEqual(
              chromeMock.runtimeMock.sendMessage.mock.calls.length,
              0,
              `Should NOT send close request in center zone regardless of element type`
            );
            
            document.body.removeChild(element);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 7: 双击事件响应性能', () => {
    /**
     * **Validates: Requirements 1.10**
     * 
     * Property: 对于任何页面双击事件，系统应该在300毫秒内完成检测和处理
     */
    it('应该在300ms内完成双击事件处理', async () => {
      await fc.assert(
        fc.asyncProperty(
          leftZoneClickArbitrary,
          nonInteractiveTagArbitrary,
          async ({ clientX, zoneWidth, windowWidth }, tagName) => {
            chromeMock.runtimeMock.sendMessage.mock.resetCalls();
            
            const handler = new PageClickHandler();
            handler.enabled = true;
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const element = document.createElement(tagName);
            document.body.appendChild(element);

            const event = new dom.window.MouseEvent('dblclick', {
              clientX: clientX,
              bubbles: true
            });
            Object.defineProperty(event, 'target', { value: element, enumerable: true });

            const startTime = Date.now();
            await handler.handleDoubleClick(event);
            const endTime = Date.now();
            const duration = endTime - startTime;

            assert.ok(
              duration < 300,
              `Double click handling should complete in <300ms, took ${duration}ms`
            );
            
            document.body.removeChild(element);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在300ms内完成区域检测', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 3840 }),
          zoneWidthArbitrary,
          windowWidthArbitrary,
          (clientX, zoneWidth, windowWidth) => {
            const handler = new PageClickHandler();
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const startTime = Date.now();
            handler.isInActiveZone(clientX);
            const endTime = Date.now();
            const duration = endTime - startTime;

            assert.ok(
              duration < 300,
              `Zone detection should complete in <300ms, took ${duration}ms`
            );
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 8: 配置启用时监听双击', () => {
    /**
     * **Validates: Requirements 1.11**
     * 
     * Property: 对于任何标签页，当双击关闭功能被启用时，
     * 系统应该在该页面上监听双击事件
     */
    it('应该在启用时附加事件监听器', () => {
      fc.assert(
        fc.property(
          fc.boolean(),
          (initialEnabled) => {
            const handler = new PageClickHandler();
            handler.enabled = initialEnabled;

            const addEventListenerSpy = mock.method(document, 'addEventListener');
            handler.attachListener();

            if (initialEnabled) {
              assert.strictEqual(
                addEventListenerSpy.mock.calls.length,
                1,
                'Should attach listener when enabled'
              );
              assert.strictEqual(
                addEventListenerSpy.mock.calls[0].arguments[0],
                'dblclick'
              );
            } else {
              assert.strictEqual(
                addEventListenerSpy.mock.calls.length,
                0,
                'Should NOT attach listener when disabled'
              );
            }
            
            addEventListenerSpy.mock.restore();
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在配置启用时开始监听', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.boolean(),
          async (startEnabled) => {
            const handler = new PageClickHandler();
            handler.enabled = startEnabled;
            handler.listenConfigChanges();

            const attachSpy = mock.method(handler, 'attachListener');

            // 模拟启用配置
            const callback = chromeMock.storageMock.onChanged._callback;
            callback({
              doubleClickEnabled: {
                oldValue: startEnabled,
                newValue: true
              }
            }, 'sync');

            if (!startEnabled) {
              // 从禁用变为启用，应该附加监听器
              assert.strictEqual(
                attachSpy.mock.calls.length,
                1,
                'Should attach listener when enabled'
              );
            }
            
            assert.strictEqual(handler.enabled, true);
            
            attachSpy.mock.restore();
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 9: 配置禁用时不监听双击', () => {
    /**
     * **Validates: Requirements 1.12**
     * 
     * Property: 对于任何标签页，当双击关闭功能被禁用时，
     * 系统应该不监听双击事件，双击操作不应触发标签关闭
     */
    it('应该在禁用时不附加事件监听器', () => {
      fc.assert(
        fc.property(
          fc.boolean(),
          (initialEnabled) => {
            const handler = new PageClickHandler();
            handler.enabled = initialEnabled;

            const addEventListenerSpy = mock.method(document, 'addEventListener');
            handler.attachListener();

            if (!initialEnabled) {
              assert.strictEqual(
                addEventListenerSpy.mock.calls.length,
                0,
                'Should NOT attach listener when disabled'
              );
            }
            
            addEventListenerSpy.mock.restore();
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在配置禁用时移除监听器', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.boolean(),
          async (startEnabled) => {
            const handler = new PageClickHandler();
            handler.enabled = startEnabled;
            handler.listenConfigChanges();

            const detachSpy = mock.method(handler, 'detachListener');

            // 模拟禁用配置
            const callback = chromeMock.storageMock.onChanged._callback;
            callback({
              doubleClickEnabled: {
                oldValue: startEnabled,
                newValue: false
              }
            }, 'sync');

            if (startEnabled) {
              // 从启用变为禁用，应该移除监听器
              assert.strictEqual(
                detachSpy.mock.calls.length,
                1,
                'Should detach listener when disabled'
              );
            }
            
            assert.strictEqual(handler.enabled, false);
            
            detachSpy.mock.restore();
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在禁用时不处理双击事件', async () => {
      await fc.assert(
        fc.asyncProperty(
          leftZoneClickArbitrary,
          nonInteractiveTagArbitrary,
          async ({ clientX, zoneWidth, windowWidth }, tagName) => {
            chromeMock.runtimeMock.sendMessage.mock.resetCalls();
            
            const handler = new PageClickHandler();
            handler.enabled = false;
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const element = document.createElement(tagName);
            document.body.appendChild(element);

            const event = new dom.window.MouseEvent('dblclick', {
              clientX: clientX,
              bubbles: true
            });
            Object.defineProperty(event, 'target', { value: element, enumerable: true });

            await handler.handleDoubleClick(event);

            assert.strictEqual(
              chromeMock.runtimeMock.sendMessage.mock.calls.length,
              0,
              'Should NOT send close request when disabled'
            );
            
            document.body.removeChild(element);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('综合属性测试', () => {
    it('应该正确处理所有配置和位置的组合', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.boolean(), // enabled
          zoneWidthArbitrary,
          windowWidthArbitrary,
          fc.integer({ min: 0, max: 3840 }), // clientX
          fc.oneof(nonInteractiveTagArbitrary, interactiveTagArbitrary),
          async (enabled, zoneWidth, windowWidth, clientX, tagName) => {
            chromeMock.runtimeMock.sendMessage.mock.resetCalls();
            
            const handler = new PageClickHandler();
            handler.enabled = enabled;
            handler.zoneWidth = zoneWidth;
            global.window.innerWidth = windowWidth;

            const element = document.createElement(tagName);
            document.body.appendChild(element);

            const event = new dom.window.MouseEvent('dblclick', {
              clientX: clientX,
              bubbles: true
            });
            Object.defineProperty(event, 'target', { value: element, enumerable: true });

            await handler.handleDoubleClick(event);

            const isInLeftZone = clientX <= zoneWidth;
            const isInRightZone = clientX >= (windowWidth - zoneWidth);
            const isInActiveZone = isInLeftZone || isInRightZone;
            const isInteractive = ['a', 'button', 'input', 'textarea', 'select'].includes(tagName);
            
            const shouldClose = enabled && isInActiveZone && !isInteractive;
            const actualClosed = chromeMock.runtimeMock.sendMessage.mock.calls.length > 0;

            assert.strictEqual(
              actualClosed,
              shouldClose,
              `Expected ${shouldClose ? 'close' : 'no close'} for: ` +
              `enabled=${enabled}, zone=${isInActiveZone}, interactive=${isInteractive}, ` +
              `clientX=${clientX}, zoneWidth=${zoneWidth}, windowWidth=${windowWidth}`
            );
            
            document.body.removeChild(element);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

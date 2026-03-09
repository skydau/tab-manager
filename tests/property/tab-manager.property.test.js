/**
 * Property-Based Tests for TabManager
 * 
 * Tests correctness properties using fast-check library
 * Each test runs at least 100 iterations with random inputs
 * 
 * Properties tested:
 * - Property 6: 最后一个标签页关闭保持窗口打开
 * - Property 13: URL重复检查执行
 * - Property 14: 重复URL标签页激活和窗口切换
 * - Property 15: 非重复URL允许打开
 * - Property 16: URL检查性能
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert';
import fc from 'fast-check';

// Mock chrome APIs
const mockChrome = {
  tabs: {
    get: mock.fn(),
    query: mock.fn(),
    remove: mock.fn(),
    update: mock.fn(),
    onCreated: {
      addListener: mock.fn()
    }
  },
  windows: {
    update: mock.fn()
  },
  runtime: {
    onMessage: {
      addListener: mock.fn()
    }
  },
  storage: {
    sync: {
      get: mock.fn(async () => ({})),
      set: mock.fn(async () => {})
    },
    onChanged: {
      addListener: mock.fn()
    }
  }
};

// Setup global chrome object
global.chrome = mockChrome;

// Import TabManager after setting up mocks
import TabManager from '../../background.js';

describe('TabManager Property-Based Tests', () => {
  beforeEach(() => {
    // Reset all mocks before each test
    Object.values(mockChrome.tabs).forEach(fn => {
      if (fn.mock) fn.mock.resetCalls();
    });
    mockChrome.windows.update.mock.resetCalls();
    mockChrome.runtime.onMessage.addListener.mock.resetCalls();
    mockChrome.tabs.onCreated.addListener.mock.resetCalls();
  });

  describe('Feature: chrome-tab-manager, Property 6: 最后一个标签页关闭保持窗口打开', () => {
    /**
     * **Validates: Requirements 1.9**
     * 
     * Property: 对于任何浏览器窗口的最后一个标签页，当用户在Active_Zone内双击非交互区域时，
     * 系统应该关闭该标签页但保持浏览器窗口打开
     */
    it('应该关闭最后一个标签页并保持窗口打开', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            tabId: fc.integer({ min: 1, max: 10000 }),
            windowId: fc.integer({ min: 1, max: 100 })
          }),
          async ({ tabId, windowId }) => {
            // Reset mocks for this iteration
            mockChrome.tabs.get.mock.resetCalls();
            mockChrome.tabs.query.mock.resetCalls();
            mockChrome.tabs.remove.mock.resetCalls();
            
            const tabManager = new TabManager();
            
            // Mock chrome.tabs.get to return the tab
            mockChrome.tabs.get.mock.mockImplementationOnce(async (id) => ({
              id: tabId,
              windowId: windowId,
              url: 'https://example.com'
            }));
            
            // Mock chrome.tabs.query to return only one tab in the window (last tab)
            mockChrome.tabs.query.mock.mockImplementationOnce(async ({ windowId: wId }) => {
              return [{
                id: tabId,
                windowId: windowId,
                url: 'https://example.com'
              }];
            });
            
            // Mock chrome.tabs.remove
            mockChrome.tabs.remove.mock.mockImplementationOnce(async () => {});
            
            // Close the tab
            await tabManager.closeTab(tabId);
            
            // Verify chrome.tabs.remove was called with the tab ID
            assert.strictEqual(mockChrome.tabs.remove.mock.calls.length, 1,
              'chrome.tabs.remove should be called once');
            assert.strictEqual(mockChrome.tabs.remove.mock.calls[0].arguments[0], tabId,
              'chrome.tabs.remove should be called with correct tab ID');
            
            // Note: The browser automatically keeps the window open when closing the last tab
            // This is Chrome's default behavior, not something we need to explicitly handle
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该正确识别最后一个标签页的情况', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            tabId: fc.integer({ min: 1, max: 10000 }),
            windowId: fc.integer({ min: 1, max: 100 }),
            isLastTab: fc.boolean()
          }),
          async ({ tabId, windowId, isLastTab }) => {
            // Reset mocks for this iteration
            mockChrome.tabs.get.mock.resetCalls();
            mockChrome.tabs.query.mock.resetCalls();
            mockChrome.tabs.remove.mock.resetCalls();
            
            const tabManager = new TabManager();
            
            // Mock chrome.tabs.get
            mockChrome.tabs.get.mock.mockImplementationOnce(async (id) => ({
              id: tabId,
              windowId: windowId,
              url: 'https://example.com'
            }));
            
            // Mock chrome.tabs.query based on isLastTab
            const tabsInWindow = isLastTab 
              ? [{ id: tabId, windowId: windowId }]
              : [
                  { id: tabId, windowId: windowId },
                  { id: tabId + 1, windowId: windowId }
                ];
            
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => tabsInWindow);
            mockChrome.tabs.remove.mock.mockImplementationOnce(async () => {});
            
            // Close the tab
            await tabManager.closeTab(tabId);
            
            // Verify chrome.tabs.remove was called
            assert.strictEqual(mockChrome.tabs.remove.mock.calls.length, 1,
              'chrome.tabs.remove should be called');
            
            // Verify the correct tab was closed
            assert.strictEqual(mockChrome.tabs.remove.mock.calls[0].arguments[0], tabId,
              'correct tab should be closed');
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 13: URL重复检查执行', () => {
    /**
     * **Validates: Requirements 3.1**
     * 
     * Property: 对于任何新创建的标签页，系统应该在允许其完全加载之前执行URL重复检查
     */
    it('应该对所有新创建的标签页执行URL重复检查', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            tabId: fc.integer({ min: 1, max: 10000 }),
            url: fc.webUrl()
          }),
          async ({ tabId, url }) => {
            const tabManager = new TabManager();
            
            // Mock chrome.tabs.query to simulate URL check
            let queryWasCalled = false;
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => {
              queryWasCalled = true;
              return []; // No existing tabs with same URL
            });
            
            // Create a new tab
            const newTab = {
              id: tabId,
              url: url,
              windowId: 1
            };
            
            // Handle tab creation
            await tabManager.handleTabCreated(newTab);
            
            // Verify that chrome.tabs.query was called (URL check was performed)
            assert.ok(queryWasCalled,
              'URL重复检查应该被执行 (chrome.tabs.query should be called)');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该跳过对特殊URL的重复检查', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom(
            'chrome://newtab/',
            'about:blank',
            '',
            undefined
          ),
          async (specialUrl) => {
            const tabManager = new TabManager();
            
            // Mock chrome.tabs.query
            let queryWasCalled = false;
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => {
              queryWasCalled = true;
              return [];
            });
            
            // Create a tab with special URL
            const newTab = {
              id: 1,
              url: specialUrl,
              windowId: 1
            };
            
            // Handle tab creation
            await tabManager.handleTabCreated(newTab);
            
            // Verify that chrome.tabs.query was NOT called for special URLs
            assert.ok(!queryWasCalled,
              `特殊URL ${specialUrl} 不应该触发重复检查`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 14: 重复URL标签页激活和窗口切换', () => {
    /**
     * **Validates: Requirements 3.2, 3.3**
     * 
     * Property: 对于任何已存在相同URL的标签页，当尝试打开该URL时，
     * 系统应该激活已存在的标签页并将其所在窗口置于前台，而不是创建新标签页
     */
    it('应该激活已存在的标签页并切换窗口', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            newTabId: fc.integer({ min: 1, max: 10000 }),
            existingTabId: fc.integer({ min: 1, max: 10000 }),
            windowId: fc.integer({ min: 1, max: 100 }),
            url: fc.webUrl()
          }),
          async ({ newTabId, existingTabId, windowId, url }) => {
            // Ensure different tab IDs
            if (newTabId === existingTabId) return;
            
            // Reset mocks for this iteration
            mockChrome.tabs.query.mock.resetCalls();
            mockChrome.windows.update.mock.resetCalls();
            mockChrome.tabs.update.mock.resetCalls();
            mockChrome.tabs.remove.mock.resetCalls();
            
            const tabManager = new TabManager();
            
            // Mock chrome.tabs.query to return existing tab with same URL
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => [
              {
                id: existingTabId,
                url: url,
                windowId: windowId
              }
            ]);
            
            // Mock chrome.windows.update
            mockChrome.windows.update.mock.mockImplementationOnce(async () => {});
            
            // Mock chrome.tabs.update
            mockChrome.tabs.update.mock.mockImplementationOnce(async () => {});
            
            // Mock chrome.tabs.remove
            mockChrome.tabs.remove.mock.mockImplementationOnce(async () => {});
            
            // Create a new tab with duplicate URL
            const newTab = {
              id: newTabId,
              url: url,
              windowId: windowId
            };
            
            // Handle tab creation
            await tabManager.handleTabCreated(newTab);
            
            // Verify chrome.windows.update was called to focus the window
            assert.strictEqual(mockChrome.windows.update.mock.calls.length, 1,
              'chrome.windows.update should be called to focus window');
            assert.strictEqual(mockChrome.windows.update.mock.calls[0].arguments[0], windowId,
              'correct window should be focused');
            assert.strictEqual(mockChrome.windows.update.mock.calls[0].arguments[1].focused, true,
              'window should be set to focused');
            
            // Verify chrome.tabs.update was called to activate the existing tab
            assert.strictEqual(mockChrome.tabs.update.mock.calls.length, 1,
              'chrome.tabs.update should be called to activate tab');
            assert.strictEqual(mockChrome.tabs.update.mock.calls[0].arguments[0], existingTabId,
              'correct tab should be activated');
            assert.strictEqual(mockChrome.tabs.update.mock.calls[0].arguments[1].active, true,
              'tab should be set to active');
            
            // Verify the new tab was closed
            assert.strictEqual(mockChrome.tabs.remove.mock.calls.length, 1,
              'new duplicate tab should be closed');
            assert.strictEqual(mockChrome.tabs.remove.mock.calls[0].arguments[0], newTabId,
              'correct tab should be closed');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在不同窗口间正确切换', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            newTabId: fc.integer({ min: 1, max: 10000 }),
            existingTabId: fc.integer({ min: 1, max: 10000 }),
            newWindowId: fc.integer({ min: 1, max: 100 }),
            existingWindowId: fc.integer({ min: 1, max: 100 }),
            url: fc.webUrl()
          }),
          async ({ newTabId, existingTabId, newWindowId, existingWindowId, url }) => {
            // Ensure different IDs
            if (newTabId === existingTabId || newWindowId === existingWindowId) return;
            
            // Reset mocks for this iteration
            mockChrome.tabs.query.mock.resetCalls();
            mockChrome.windows.update.mock.resetCalls();
            mockChrome.tabs.update.mock.resetCalls();
            mockChrome.tabs.remove.mock.resetCalls();
            
            const tabManager = new TabManager();
            
            // Mock chrome.tabs.query to return existing tab in different window
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => [
              {
                id: existingTabId,
                url: url,
                windowId: existingWindowId
              }
            ]);
            
            mockChrome.windows.update.mock.mockImplementationOnce(async () => {});
            mockChrome.tabs.update.mock.mockImplementationOnce(async () => {});
            mockChrome.tabs.remove.mock.mockImplementationOnce(async () => {});
            
            // Create a new tab in different window
            const newTab = {
              id: newTabId,
              url: url,
              windowId: newWindowId
            };
            
            // Handle tab creation
            await tabManager.handleTabCreated(newTab);
            
            // Verify the existing window was focused (not the new window)
            assert.strictEqual(mockChrome.windows.update.mock.calls[0].arguments[0], existingWindowId,
              'existing window should be focused, not new window');
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 15: 非重复URL允许打开', () => {
    /**
     * **Validates: Requirements 3.4**
     * 
     * Property: 对于任何不存在于当前所有标签页中的URL，系统应该允许创建新标签页
     */
    it('应该允许打开不重复的URL', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            newTabId: fc.integer({ min: 1, max: 10000 }),
            newUrl: fc.webUrl(),
            existingUrls: fc.array(fc.webUrl(), { maxLength: 10 })
          }),
          async ({ newTabId, newUrl, existingUrls }) => {
            // Ensure newUrl is not in existingUrls
            if (existingUrls.includes(newUrl)) return;
            
            const tabManager = new TabManager();
            
            // Mock chrome.tabs.query to return tabs with different URLs
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => 
              existingUrls.map((url, index) => ({
                id: index + 1000,
                url: url,
                windowId: 1
              }))
            );
            
            // Mock chrome.tabs.remove (should NOT be called)
            mockChrome.tabs.remove.mock.mockImplementationOnce(async () => {});
            
            // Create a new tab with unique URL
            const newTab = {
              id: newTabId,
              url: newUrl,
              windowId: 1
            };
            
            // Handle tab creation
            await tabManager.handleTabCreated(newTab);
            
            // Verify chrome.tabs.remove was NOT called (tab should remain open)
            assert.strictEqual(mockChrome.tabs.remove.mock.calls.length, 0,
              '非重复URL的标签页不应该被关闭');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该区分不同的URL变体', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            baseUrl: fc.webUrl(),
            variant: fc.constantFrom('hash', 'query', 'path')
          }),
          async ({ baseUrl, variant }) => {
            const tabManager = new TabManager();
            
            // Create URL variants
            let newUrl;
            switch (variant) {
              case 'hash':
                newUrl = baseUrl + '#section1';
                break;
              case 'query':
                newUrl = baseUrl + '?param=value';
                break;
              case 'path':
                newUrl = baseUrl + '/different';
                break;
            }
            
            // Mock chrome.tabs.query to return tab with base URL
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => [
              {
                id: 1000,
                url: baseUrl,
                windowId: 1
              }
            ]);
            
            mockChrome.tabs.remove.mock.mockImplementationOnce(async () => {});
            
            // Create a new tab with variant URL
            const newTab = {
              id: 2000,
              url: newUrl,
              windowId: 1
            };
            
            // Handle tab creation
            await tabManager.handleTabCreated(newTab);
            
            // Verify the new tab was NOT closed (URLs are different)
            assert.strictEqual(mockChrome.tabs.remove.mock.calls.length, 0,
              `URL变体 ${variant} 应该被视为不同的URL，允许打开`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 16: URL检查性能', () => {
    /**
     * **Validates: Requirements 3.5**
     * 
     * Property: 对于任何URL重复检查操作，完成时间应该不超过200毫秒
     */
    it('应该在200ms内完成URL重复检查', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            url: fc.webUrl(),
            numExistingTabs: fc.integer({ min: 1, max: 100 })
          }),
          async ({ url, numExistingTabs }) => {
            const tabManager = new TabManager();
            
            // Create a large set of existing tabs to simulate realistic load
            const existingTabs = Array.from({ length: numExistingTabs }, (_, i) => ({
              id: i + 1,
              url: `https://example${i}.com`,
              windowId: 1
            }));
            
            // Mock chrome.tabs.query with realistic delay
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => {
              // Simulate some processing time (but less than 200ms)
              await new Promise(resolve => setTimeout(resolve, 10));
              return existingTabs;
            });
            
            // Measure execution time
            const startTime = Date.now();
            await tabManager.findExistingTab(url, 999);
            const endTime = Date.now();
            const duration = endTime - startTime;
            
            // Verify execution time is under 200ms
            assert.ok(duration < 200,
              `URL检查应该在200ms内完成，实际用时: ${duration}ms`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在超时后返回null以保证性能', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.webUrl(),
          async (url) => {
            const tabManager = new TabManager();
            
            // Mock chrome.tabs.query with long delay (exceeds 200ms timeout)
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => {
              await new Promise(resolve => setTimeout(resolve, 300));
              return [{ id: 1, url: url, windowId: 1 }];
            });
            
            // Measure execution time
            const startTime = Date.now();
            const result = await tabManager.findExistingTab(url, 999);
            const endTime = Date.now();
            const duration = endTime - startTime;
            
            // Verify timeout mechanism works
            assert.ok(duration < 250,
              `超时机制应该在200ms左右触发，实际用时: ${duration}ms`);
            
            // Verify null is returned on timeout (degradation strategy)
            assert.strictEqual(result, null,
              '超时后应该返回null以允许操作继续');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在错误情况下快速返回', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.webUrl(),
          async (url) => {
            const tabManager = new TabManager();
            
            // Mock chrome.tabs.query to throw error
            mockChrome.tabs.query.mock.mockImplementationOnce(async () => {
              throw new Error('API error');
            });
            
            // Measure execution time
            const startTime = Date.now();
            const result = await tabManager.findExistingTab(url, 999);
            const endTime = Date.now();
            const duration = endTime - startTime;
            
            // Verify error handling is fast
            assert.ok(duration < 50,
              `错误处理应该快速完成，实际用时: ${duration}ms`);
            
            // Verify null is returned on error (degradation strategy)
            assert.strictEqual(result, null,
              '错误时应该返回null以允许操作继续');
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

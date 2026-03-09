/**
 * Unit tests for TabManager class
 * Tests the background service worker functionality
 */

import { describe, it, mock, beforeEach } from 'node:test';
import assert from 'node:assert';

// Mock Chrome APIs
global.chrome = {
  storage: {
    sync: {
      get: mock.fn(async (keys) => ({})),
      set: mock.fn(async (data) => {})
    }
  },
  runtime: {
    onMessage: {
      addListener: mock.fn()
    }
  },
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
  }
};

// Import TabManager after mocking chrome
const TabManager = (await import('../background.js')).default;

describe('TabManager', () => {
  let tabManager;
  
  beforeEach(() => {
    // Reset all mocks
    global.chrome.storage.sync.get.mock.resetCalls();
    global.chrome.storage.sync.set.mock.resetCalls();
    global.chrome.runtime.onMessage.addListener.mock.resetCalls();
    global.chrome.tabs.get.mock.resetCalls();
    global.chrome.tabs.query.mock.resetCalls();
    global.chrome.tabs.remove.mock.resetCalls();
    global.chrome.tabs.update.mock.resetCalls();
    global.chrome.tabs.onCreated.addListener.mock.resetCalls();
    global.chrome.windows.update.mock.resetCalls();
  });
  
  describe('init()', () => {
    it('should initialize configuration and register listeners', async () => {
      tabManager = new TabManager();
      await tabManager.init();
      
      // Verify that message listener was registered
      assert.strictEqual(
        global.chrome.runtime.onMessage.addListener.mock.calls.length,
        1,
        'Should register message listener'
      );
    });
  });
  
  describe('registerMessageListeners()', () => {
    it('should register listener for closeCurrentTab action', async () => {
      tabManager = new TabManager();
      tabManager.registerMessageListeners();
      
      // Verify listener was registered
      assert.strictEqual(
        global.chrome.runtime.onMessage.addListener.mock.calls.length,
        1,
        'Should register one message listener'
      );
      
      // Get the registered listener function
      const listener = global.chrome.runtime.onMessage.addListener.mock.calls[0].arguments[0];
      
      // Mock closeTab method
      tabManager.closeTab = mock.fn();
      
      // Simulate message from content script
      const message = { action: 'closeCurrentTab' };
      const sender = { tab: { id: 123 } };
      
      listener(message, sender, () => {});
      
      // Verify closeTab was called with correct tab ID
      assert.strictEqual(
        tabManager.closeTab.mock.calls.length,
        1,
        'Should call closeTab once'
      );
      assert.strictEqual(
        tabManager.closeTab.mock.calls[0].arguments[0],
        123,
        'Should pass correct tab ID'
      );
    });
    
    it('should not call closeTab if sender has no tab', async () => {
      tabManager = new TabManager();
      tabManager.registerMessageListeners();
      
      const listener = global.chrome.runtime.onMessage.addListener.mock.calls[0].arguments[0];
      tabManager.closeTab = mock.fn();
      
      // Simulate message without tab info
      const message = { action: 'closeCurrentTab' };
      const sender = {};
      
      listener(message, sender, () => {});
      
      // Verify closeTab was not called
      assert.strictEqual(
        tabManager.closeTab.mock.calls.length,
        0,
        'Should not call closeTab without tab ID'
      );
    });
  });
  
  describe('closeTab()', () => {
    it('should close a regular tab (not the last one)', async () => {
      tabManager = new TabManager();
      
      // Mock tab.get to return tab info
      global.chrome.tabs.get.mock.mockImplementation(async (tabId) => ({
        id: tabId,
        windowId: 1
      }));
      
      // Mock tabs.query to return multiple tabs
      global.chrome.tabs.query.mock.mockImplementation(async () => [
        { id: 1, windowId: 1 },
        { id: 2, windowId: 1 }
      ]);
      
      // Mock tabs.remove
      global.chrome.tabs.remove.mock.mockImplementation(async () => {});
      
      await tabManager.closeTab(1);
      
      // Verify tabs.remove was called
      assert.strictEqual(
        global.chrome.tabs.remove.mock.calls.length,
        1,
        'Should call tabs.remove once'
      );
      assert.strictEqual(
        global.chrome.tabs.remove.mock.calls[0].arguments[0],
        1,
        'Should remove the correct tab'
      );
    });
    
    it('should close the last tab in a window (需求1.9)', async () => {
      tabManager = new TabManager();
      
      // Mock tab.get to return tab info
      global.chrome.tabs.get.mock.mockImplementation(async (tabId) => ({
        id: tabId,
        windowId: 1
      }));
      
      // Mock tabs.query to return only one tab
      global.chrome.tabs.query.mock.mockImplementation(async () => [
        { id: 1, windowId: 1 }
      ]);
      
      // Mock tabs.remove
      global.chrome.tabs.remove.mock.mockImplementation(async () => {});
      
      await tabManager.closeTab(1);
      
      // Verify tabs.remove was called (browser will keep window open)
      assert.strictEqual(
        global.chrome.tabs.remove.mock.calls.length,
        1,
        'Should call tabs.remove even for last tab'
      );
      assert.strictEqual(
        global.chrome.tabs.remove.mock.calls[0].arguments[0],
        1,
        'Should remove the last tab'
      );
    });
    
    it('should handle errors gracefully (需求6.1)', async () => {
      tabManager = new TabManager();
      
      // Mock tab.get to throw an error
      global.chrome.tabs.get.mock.mockImplementation(async () => {
        throw new Error('Tab not found');
      });
      
      // Mock console.error to verify error logging
      const originalConsoleError = console.error;
      const errorLogs = [];
      console.error = (...args) => errorLogs.push(args);
      
      // Should not throw
      await tabManager.closeTab(999);
      
      // Verify error was logged
      assert.strictEqual(
        errorLogs.length,
        1,
        'Should log error to console'
      );
      assert.ok(
        errorLogs[0][0].includes('Failed to close tab'),
        'Error message should mention failed tab close'
      );
      
      // Restore console.error
      console.error = originalConsoleError;
    });
  });
  
  describe('registerTabListeners()', () => {
    it('should register listener for tab creation events (需求3.1)', () => {
      tabManager = new TabManager();
      tabManager.registerTabListeners();
      
      // Verify listener was registered
      assert.strictEqual(
        global.chrome.tabs.onCreated.addListener.mock.calls.length,
        1,
        'Should register tab creation listener'
      );
    });
  });
  
  describe('findExistingTab()', () => {
    it('should find existing tab with same URL (需求3.1)', async () => {
      tabManager = new TabManager();
      
      const testUrl = 'https://example.com/page';
      const existingTab = { id: 1, url: testUrl, windowId: 1 };
      
      // Mock tabs.query to return existing tab
      global.chrome.tabs.query.mock.mockImplementation(async () => [
        existingTab,
        { id: 2, url: 'https://other.com', windowId: 1 }
      ]);
      
      const result = await tabManager.findExistingTab(testUrl, 999);
      
      assert.strictEqual(result.id, 1, 'Should find the existing tab');
      assert.strictEqual(result.url, testUrl, 'Should return tab with matching URL');
    });
    
    it('should exclude specified tab ID (需求3.1)', async () => {
      tabManager = new TabManager();
      
      const testUrl = 'https://example.com/page';
      
      // Mock tabs.query to return tabs including the one to exclude
      global.chrome.tabs.query.mock.mockImplementation(async () => [
        { id: 1, url: testUrl, windowId: 1 },
        { id: 2, url: testUrl, windowId: 1 }
      ]);
      
      const result = await tabManager.findExistingTab(testUrl, 1);
      
      // Should find tab 2, not tab 1 (which is excluded)
      assert.strictEqual(result.id, 2, 'Should exclude the specified tab ID');
    });
    
    it('should return null if no matching tab found (需求3.4)', async () => {
      tabManager = new TabManager();
      
      // Mock tabs.query to return tabs with different URLs
      global.chrome.tabs.query.mock.mockImplementation(async () => [
        { id: 1, url: 'https://example.com', windowId: 1 },
        { id: 2, url: 'https://other.com', windowId: 1 }
      ]);
      
      const result = await tabManager.findExistingTab('https://new.com', 999);
      
      assert.strictEqual(result, null, 'Should return null when no match found');
    });
    
    it('should handle errors gracefully (需求6.2)', async () => {
      tabManager = new TabManager();
      
      // Mock tabs.query to throw an error
      global.chrome.tabs.query.mock.mockImplementation(async () => {
        throw new Error('Query failed');
      });
      
      // Mock console.error
      const originalConsoleError = console.error;
      const errorLogs = [];
      console.error = (...args) => errorLogs.push(args);
      
      const result = await tabManager.findExistingTab('https://example.com', 999);
      
      // Should return null (degradation strategy)
      assert.strictEqual(result, null, 'Should return null on error');
      
      // Verify error was logged
      assert.strictEqual(errorLogs.length, 1, 'Should log error');
      
      console.error = originalConsoleError;
    });
    
    it('should timeout after 200ms (需求3.5)', async () => {
      tabManager = new TabManager();
      
      // Mock tabs.query to take longer than 200ms
      global.chrome.tabs.query.mock.mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 300));
        return [{ id: 1, url: 'https://example.com', windowId: 1 }];
      });
      
      const startTime = Date.now();
      const result = await tabManager.findExistingTab('https://example.com', 999);
      const duration = Date.now() - startTime;
      
      // Should timeout and return null
      assert.strictEqual(result, null, 'Should return null on timeout');
      assert.ok(duration < 250, 'Should timeout within 200ms (with small buffer)');
    });
  });
  
  describe('activateTab()', () => {
    it('should activate tab and switch window (需求3.2, 3.3)', async () => {
      tabManager = new TabManager();
      
      const tab = { id: 5, url: 'https://example.com', windowId: 2 };
      
      // Mock windows.update and tabs.update
      global.chrome.windows.update.mock.mockImplementation(async () => {});
      global.chrome.tabs.update.mock.mockImplementation(async () => {});
      
      await tabManager.activateTab(tab);
      
      // Verify window was focused
      assert.strictEqual(
        global.chrome.windows.update.mock.calls.length,
        1,
        'Should call windows.update once'
      );
      assert.strictEqual(
        global.chrome.windows.update.mock.calls[0].arguments[0],
        2,
        'Should focus the correct window'
      );
      assert.deepStrictEqual(
        global.chrome.windows.update.mock.calls[0].arguments[1],
        { focused: true },
        'Should set focused to true'
      );
      
      // Verify tab was activated
      assert.strictEqual(
        global.chrome.tabs.update.mock.calls.length,
        1,
        'Should call tabs.update once'
      );
      assert.strictEqual(
        global.chrome.tabs.update.mock.calls[0].arguments[0],
        5,
        'Should activate the correct tab'
      );
      assert.deepStrictEqual(
        global.chrome.tabs.update.mock.calls[0].arguments[1],
        { active: true },
        'Should set active to true'
      );
    });
    
    it('should handle errors and throw (需求6.3)', async () => {
      tabManager = new TabManager();
      
      const tab = { id: 5, url: 'https://example.com', windowId: 2 };
      
      // Mock windows.update to throw an error
      global.chrome.windows.update.mock.mockImplementation(async () => {
        throw new Error('Window not found');
      });
      
      // Mock console.error
      const originalConsoleError = console.error;
      const errorLogs = [];
      console.error = (...args) => errorLogs.push(args);
      
      // Should throw error
      await assert.rejects(
        async () => await tabManager.activateTab(tab),
        Error,
        'Should throw error on activation failure'
      );
      
      // Verify error was logged
      assert.strictEqual(errorLogs.length, 1, 'Should log error');
      
      console.error = originalConsoleError;
    });
  });
  
  describe('handleTabCreated()', () => {
    it('should ignore new tab page (需求3.1)', async () => {
      tabManager = new TabManager();
      tabManager.findExistingTab = mock.fn();
      
      const newTab = { id: 10, url: 'chrome://newtab/' };
      
      await tabManager.handleTabCreated(newTab);
      
      // Should not call findExistingTab
      assert.strictEqual(
        tabManager.findExistingTab.mock.calls.length,
        0,
        'Should not check for duplicates on new tab page'
      );
    });
    
    it('should ignore about:blank (需求3.1)', async () => {
      tabManager = new TabManager();
      tabManager.findExistingTab = mock.fn();
      
      const newTab = { id: 10, url: 'about:blank' };
      
      await tabManager.handleTabCreated(newTab);
      
      // Should not call findExistingTab
      assert.strictEqual(
        tabManager.findExistingTab.mock.calls.length,
        0,
        'Should not check for duplicates on about:blank'
      );
    });
    
    it('should activate existing tab and close new one when duplicate found (需求3.2)', async () => {
      tabManager = new TabManager();
      
      const testUrl = 'https://example.com/page';
      const existingTab = { id: 1, url: testUrl, windowId: 1 };
      const newTab = { id: 10, url: testUrl, windowId: 1 };
      
      // Mock findExistingTab to return existing tab
      tabManager.findExistingTab = mock.fn(async () => existingTab);
      
      // Mock activateTab
      tabManager.activateTab = mock.fn(async () => {});
      
      // Mock tabs.remove
      global.chrome.tabs.remove.mock.mockImplementation(async () => {});
      
      await tabManager.handleTabCreated(newTab);
      
      // Verify existing tab was activated
      assert.strictEqual(
        tabManager.activateTab.mock.calls.length,
        1,
        'Should activate existing tab'
      );
      assert.strictEqual(
        tabManager.activateTab.mock.calls[0].arguments[0].id,
        1,
        'Should activate the correct tab'
      );
      
      // Verify new tab was closed
      assert.strictEqual(
        global.chrome.tabs.remove.mock.calls.length,
        1,
        'Should close new tab'
      );
      assert.strictEqual(
        global.chrome.tabs.remove.mock.calls[0].arguments[0],
        10,
        'Should close the new tab'
      );
    });
    
    it('should allow new tab when no duplicate found (需求3.4)', async () => {
      tabManager = new TabManager();
      
      const newTab = { id: 10, url: 'https://new.com', windowId: 1 };
      
      // Mock findExistingTab to return null
      tabManager.findExistingTab = mock.fn(async () => null);
      
      // Mock tabs.remove
      global.chrome.tabs.remove.mock.mockImplementation(async () => {});
      
      await tabManager.handleTabCreated(newTab);
      
      // Verify new tab was NOT closed
      assert.strictEqual(
        global.chrome.tabs.remove.mock.calls.length,
        0,
        'Should not close new tab when no duplicate'
      );
    });
    
    it('should handle errors gracefully (需求6.2)', async () => {
      tabManager = new TabManager();
      
      const newTab = { id: 10, url: 'https://example.com', windowId: 1 };
      
      // Mock findExistingTab to throw an error
      tabManager.findExistingTab = mock.fn(async () => {
        throw new Error('Query failed');
      });
      
      // Mock console.error
      const originalConsoleError = console.error;
      const errorLogs = [];
      console.error = (...args) => errorLogs.push(args);
      
      // Should not throw
      await tabManager.handleTabCreated(newTab);
      
      // Verify error was logged
      assert.strictEqual(errorLogs.length, 1, 'Should log error');
      
      console.error = originalConsoleError;
    });
  });
});

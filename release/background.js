// Background Service Worker for Chrome Tab Manager

import ConfigManager from './lib/config-manager.js';
import URLMatcher from './lib/url-matcher.js';
import ErrorHandler from './lib/error-handler.js';

/**
 * TabManager - 管理Chrome标签页的后台服务工作线程
 * 
 * 负责处理标签页关闭请求、URL重复检查和配置管理
 */
class TabManager {
  constructor() {
    this.configManager = new ConfigManager();
    this.urlMatcher = new URLMatcher();
    this.errorHandler = new ErrorHandler();
    this.processingTabs = new Set(); // 跟踪正在处理的标签页
  }
  
  /**
   * 初始化TabManager
   * 加载配置并注册所有必要的监听器
   * @returns {Promise<void>}
   */
  async init() {
    try {
      // 初始化配置管理器
      await this.configManager.init();
      
      // 注册消息监听器
      this.registerMessageListeners();
      
      // 注册标签事件监听器
      this.registerTabListeners();
      
      console.log('Chrome Tab Manager: Background service worker initialized');
    } catch (error) {
      console.error('Failed to initialize TabManager:', error);
    }
  }
  
  /**
   * 注册消息监听器
   * 处理来自content script的消息
   */
  registerMessageListeners() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'closeCurrentTab') {
        // 处理关闭标签页请求
        if (sender.tab && sender.tab.id) {
          this.closeTab(sender.tab.id);
          sendResponse({ success: true });
        } else {
          sendResponse({ success: false, error: 'No tab ID' });
        }
        return true; // 表示会异步发送响应
      }
    });
  }
  
  /**
   * 关闭指定标签页
   * 处理最后一个标签页的特殊逻辑（需求1.9）
   * 集成ErrorHandler进行错误处理（需求6.1）
   * @param {number} tabId - 要关闭的标签页ID
   * @returns {Promise<void>}
   */
  async closeTab(tabId) {
    try {
      // 获取标签页信息
      const tab = await chrome.tabs.get(tabId);
      
      // 查询同一窗口中的所有标签页
      const tabsInWindow = await chrome.tabs.query({ windowId: tab.windowId });
      
      // 如果这是窗口中的最后一个标签页（需求1.9）
      if (tabsInWindow.length === 1) {
        // 关闭标签页，浏览器会自动保持窗口打开（显示新标签页）
        await chrome.tabs.remove(tabId);
      } else {
        // 不是最后一个标签页，直接关闭
        await chrome.tabs.remove(tabId);
      }
    } catch (error) {
      // 使用ErrorHandler处理错误（需求6.1）
      this.errorHandler.handleCloseError(error, tabId);
    }
  }
  
  /**
   * 注册标签事件监听器
   * 监听标签更新事件以检测URL重复（需求3.1）
   */
  registerTabListeners() {
    // 监听标签页更新事件（当URL加载时）
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      // 只在URL变化时检查
      if (changeInfo.url) {
        this.handleTabCreated(tab);
      }
    });
  }
  
  /**
   * 处理新标签创建事件
   * 检查URL是否重复，如果重复则激活已存在的标签页（需求3.1, 3.2, 3.3, 3.4）
   * 集成ErrorHandler进行错误处理和降级（需求6.2, 6.3）
   * @param {chrome.tabs.Tab} tab - 新创建的标签页
   * @returns {Promise<void>}
   */
  async handleTabCreated(tab) {
    try {
      // 如果标签页没有URL（例如新标签页），不进行检查
      if (!tab.url || tab.url === 'chrome://newtab/' || tab.url === 'about:blank') {
        return;
      }
      
      // 避免重复处理同一个标签页
      if (this.processingTabs.has(tab.id)) {
        return;
      }
      
      this.processingTabs.add(tab.id);
      
      try {
        // 查找已存在的标签页（需求3.1）
        const existingTab = await this.findExistingTab(tab.url, tab.id);
        
        // 如果找到重复的标签页（需求3.2）
        if (existingTab) {
          try {
            // 激活已存在的标签页（需求3.2, 3.3）
            await this.activateTab(existingTab);
            
            // 关闭新创建的标签页
            await chrome.tabs.remove(tab.id);
          } catch (activationError) {
            // 使用ErrorHandler处理激活错误（需求6.3）
            const result = this.errorHandler.handleActivationError(activationError, existingTab.id);
            // 降级策略：允许新标签页保持打开
            if (!result.shouldBlock) {
              // 新标签页保持打开
              return;
            }
          }
        }
        // 如果没有找到重复，允许新标签页保持打开（需求3.4）
      } finally {
        // 清理处理标记
        setTimeout(() => {
          this.processingTabs.delete(tab.id);
        }, 1000);
      }
    } catch (error) {
      // 使用ErrorHandler处理URL检查错误（需求6.2）
      const result = this.errorHandler.handleURLCheckError(error, tab.url);
      // 降级策略：允许新标签页保持打开
    }
  }
  
  /**
   * 查找已存在的具有相同URL的标签页
   * 使用URLMatcher进行URL比较（需求3.1, 4.1-4.4）
   * 集成超时控制（需求3.5：200ms）
   * @param {string} url - 要查找的URL
   * @param {number} excludeTabId - 要排除的标签页ID（通常是新创建的标签页）
   * @returns {Promise<chrome.tabs.Tab|null>} 已存在的标签页或null
   */
  async findExistingTab(url, excludeTabId) {
    try {
      // 设置超时控制（需求3.5：200ms内完成检查）
      const timeoutPromise = new Promise((resolve) => {
        setTimeout(() => {
          console.warn(`URL check timeout for ${url}`);
          resolve(null);
        }, 200);
      });
      
      // 查询所有标签页
      const queryPromise = (async () => {
        const allTabs = await chrome.tabs.query({});
        
        // 遍历所有标签页，查找匹配的URL
        for (const tab of allTabs) {
          // 跳过要排除的标签页
          if (tab.id === excludeTabId) {
            continue;
          }
          
          // 使用URLMatcher比较URL（需求4.1-4.4）
          if (tab.url && this.urlMatcher.areURLsEqual(url, tab.url)) {
            return tab;
          }
        }
        
        return null;
      })();
      
      // 使用Promise.race实现超时控制
      return await Promise.race([queryPromise, timeoutPromise]);
    } catch (error) {
      // 使用ErrorHandler处理错误（需求6.2）
      const result = this.errorHandler.handleURLCheckError(error, url);
      return null; // 降级策略：返回null，允许打开新标签
    }
  }
  
  /**
   * 激活已存在的标签页
   * 切换到标签页所在的窗口并激活该标签页（需求3.2, 3.3）
   * 集成超时控制（500ms）
   * @param {chrome.tabs.Tab} tab - 要激活的标签页
   * @returns {Promise<void>}
   */
  async activateTab(tab) {
    // 设置超时控制（500ms）
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Tab activation timeout for tab ${tab.id}`));
      }, 500);
    });
    
    const activationPromise = (async () => {
      // 将标签页所在的窗口置于前台（需求3.3）
      await chrome.windows.update(tab.windowId, { focused: true });
      
      // 激活标签页（需求3.2）
      await chrome.tabs.update(tab.id, { active: true });
    })();
    
    // 使用Promise.race实现超时控制
    await Promise.race([activationPromise, timeoutPromise]);
  }
}

// 创建TabManager实例并初始化
const tabManager = new TabManager();
tabManager.init();

// 导出TabManager类供测试使用
export default TabManager;

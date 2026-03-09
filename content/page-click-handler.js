/**
 * PageClickHandler - 处理页面双击事件的Content Script
 * 
 * 功能：
 * - 监听页面dblclick事件
 * - 检测双击位置是否在Active_Zone内（左侧或右侧区域）
 * - 检测双击目标是否为交互元素
 * - 向background发送关闭标签请求
 * - 监听配置变更并动态调整行为
 * 
 * 验证需求: 1.1, 1.4, 1.5, 1.6, 1.7, 1.8, 1.10, 1.11, 1.12, 2.5
 */

/**
 * InteractiveElementDetector - 检测HTML元素是否为交互元素
 * 内联版本，避免模块导入问题
 */
class InteractiveElementDetector {
  static INTERACTIVE_TAGS = ['a', 'button', 'input', 'textarea', 'select'];
  
  static isInteractive(element) {
    return this.checkElement(element) || this.checkParents(element);
  }
  
  static checkElement(element) {
    if (!element || !element.tagName) {
      return false;
    }
    
    const tagName = element.tagName.toLowerCase();
    const isInteractiveTag = this.INTERACTIVE_TAGS.includes(tagName);
    const isContentEditable = element.isContentEditable === true || 
                               element.contentEditable === 'true' ||
                               element.contentEditable === '';
    
    return isInteractiveTag || isContentEditable;
  }
  
  static checkParents(element) {
    if (!element) {
      return false;
    }
    
    let current = element.parentElement;
    while (current && current !== document.body) {
      if (this.checkElement(current)) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }
}

class PageClickHandler {
  constructor() {
    this.enabled = true; // 从配置加载
    this.zoneWidth = 100; // 从配置加载，默认100px
    this.DOUBLE_CLICK_THRESHOLD = 300; // ms
    this.boundHandleDoubleClick = null; // 保存绑定的处理函数引用
  }
  
  /**
   * 初始化双击监听器
   * 验证需求: 1.11, 1.12
   */
  async init() {
    // 加载配置
    await this.loadConfig();
    // 监听页面dblclick事件
    this.attachListener();
    // 监听配置变更
    this.listenConfigChanges();
  }
  
  /**
   * 加载用户配置
   * @returns {Promise<void>}
   * 验证需求: 2.5
   */
  async loadConfig() {
    try {
      // 从chrome.storage.sync读取配置
      const config = await chrome.storage.sync.get(['doubleClickEnabled', 'zoneWidth']);
      this.enabled = config.doubleClickEnabled ?? true;
      this.zoneWidth = config.zoneWidth ?? 100;
    } catch (error) {
      console.error('Failed to load config:', error);
      // 使用默认值
      this.enabled = true;
      this.zoneWidth = 100;
    }
  }
  
  /**
   * 附加事件监听器
   * 验证需求: 1.11
   */
  attachListener() {
    if (this.enabled) {
      // 保存绑定的函数引用，以便后续移除
      this.boundHandleDoubleClick = this.handleDoubleClick.bind(this);
      document.addEventListener('dblclick', this.boundHandleDoubleClick);
    }
  }
  
  /**
   * 移除事件监听器
   * 验证需求: 1.12
   */
  detachListener() {
    if (this.boundHandleDoubleClick) {
      document.removeEventListener('dblclick', this.boundHandleDoubleClick);
      this.boundHandleDoubleClick = null;
    }
  }
  
  /**
   * 处理双击事件
   * @param {MouseEvent} event - 鼠标双击事件
   * 验证需求: 1.1, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8, 1.10
   */
  handleDoubleClick(event) {
    // 检查是否启用
    if (!this.enabled) return;
    
    // 检查是否在Active_Zone内
    if (!this.isInActiveZone(event.clientX)) {
      return; // 不在激活区域，不触发关闭
    }
    
    // 检查是否为交互元素
    if (InteractiveElementDetector.isInteractive(event.target)) {
      return; // 不触发关闭
    }
    
    // 发送关闭请求到background
    try {
      chrome.runtime.sendMessage({ action: 'closeCurrentTab' }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('Failed to send close request:', chrome.runtime.lastError);
        }
      });
    } catch (error) {
      console.error('Failed to send close request:', error);
    }
  }
  
  /**
   * 检查点击位置是否在Active_Zone内
   * @param {number} clientX - 鼠标点击的X坐标
   * @returns {boolean} 是否在Active_Zone内
   * 验证需求: 1.4, 1.5, 1.6, 1.7, 1.8
   */
  isInActiveZone(clientX) {
    // 左侧Active_Zone: clientX <= zoneWidth
    if (clientX <= this.zoneWidth) {
      return true;
    }
    
    // 右侧Active_Zone: clientX >= (window.innerWidth - zoneWidth)
    if (clientX >= (window.innerWidth - this.zoneWidth)) {
      return true;
    }
    
    // 中间区域
    return false;
  }
  
  /**
   * 监听配置变更
   * 验证需求: 2.5
   */
  listenConfigChanges() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'sync') {
        if (changes.doubleClickEnabled) {
          const newEnabled = changes.doubleClickEnabled.newValue;
          if (this.enabled !== newEnabled) {
            this.enabled = newEnabled;
            if (this.enabled) {
              this.attachListener();
            } else {
              this.detachListener();
            }
          }
        }
        if (changes.zoneWidth) {
          this.zoneWidth = changes.zoneWidth.newValue;
        }
      }
    });
  }
}

// 初始化并启动
const handler = new PageClickHandler();
handler.init().catch(error => {
  console.error('Failed to initialize PageClickHandler:', error);
});

// 导出供测试使用
export default PageClickHandler;

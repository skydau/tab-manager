# Chrome标签管理器 - 技术设计文档

## 概述

Chrome标签管理器是一个基于Manifest V3的浏览器扩展，提供两个核心功能：通过在页面左右两侧区域双击关闭标签页和防止重复打开相同URL。该扩展使用Content Script监听页面双击事件，仅在页面左右两侧的Active_Zone（默认100像素宽度）内触发关闭操作，通过Chrome Tabs API执行标签管理操作，在后台服务工作线程（Service Worker）中运行，无需持久化后台页面，符合现代Chrome扩展的最佳实践。

### 设计目标

- 提供快速响应的标签页管理操作（双击检测<300ms，URL检查<200ms）
- 实现精确的区域检测，仅在页面左右两侧Active_Zone内触发双击关闭
- 最小化权限请求，仅使用tabs、activeTab和storage权限
- 实现智能的交互元素检测，避免误触发关闭操作
- 提供可配置的双击关闭功能和Active_Zone宽度，支持用户个性化偏好
- 实现健壮的错误处理，确保扩展故障不影响浏览器正常使用
- 采用Manifest V3架构，确保长期兼容性

### 技术栈

- **平台**: Chrome Extension Manifest V3
- **语言**: JavaScript (ES6+)
- **核心API**: chrome.tabs, chrome.windows, chrome.storage, chrome.runtime
- **事件系统**: chrome.tabs.onCreated, chrome.storage.onChanged, dblclick事件

## 架构

### 整体架构

扩展采用事件驱动架构，由以下组件组成：

```mermaid
graph TB
    A[Web Page] -->|dblclick事件| B[Content Script]
    B -->|检测交互元素| B
    B -->|查询配置| C[Chrome Storage API]
    B -->|发送关闭请求| D[Background Service Worker]
    E[Chrome Browser] -->|标签创建事件| D
    D -->|查询标签| F[Chrome Tabs API]
    D -->|关闭标签| F
    D -->|激活标签| F
    D -->|切换窗口| G[Chrome Windows API]
    D -->|读写配置| C
    H[Manifest V3] -->|配置| D
    H -->|权限声明| F
    H -->|权限声明| C
```

### 组件职责

1. **Content Script (page-click-handler.js)**
   - 注入到每个标签页的页面内容区域
   - 监听页面的dblclick事件
   - 检测双击目标是否为交互元素（链接、按钮、输入框等）
   - 检测双击时间间隔（<300ms）
   - 查询用户配置（是否启用双击关闭）
   - 向后台服务发送关闭标签请求

2. **Background Service Worker (background.js)**
   - 处理标签关闭请求
   - 监听标签创建事件（chrome.tabs.onCreated）
   - 执行URL重复检查
   - 管理标签激活和窗口切换
   - 管理配置存储和同步
   - 错误日志记录

3. **Configuration Manager (config-manager.js)**
   - 管理用户配置（启用/禁用双击关闭）
   - 使用chrome.storage.sync持久化配置
   - 提供配置读写接口
   - 监听配置变更并通知相关组件

4. **URL Matcher (url-matcher.js)**
   - URL规范化处理
   - URL比较逻辑
   - 支持完整URL匹配（包括hash和查询参数）

5. **Interactive Element Detector (element-detector.js)**
   - 检测HTML元素是否为交互元素
   - 支持的交互元素：a、button、input、textarea、select、contenteditable
   - 向上遍历DOM树检测父元素

## 组件和接口

### Content Script接口

```javascript
// page-click-handler.js
class PageClickHandler {
  constructor() {
    this.enabled = true; // 从配置加载
    this.zoneWidth = 100; // 从配置加载，默认100px
    this.DOUBLE_CLICK_THRESHOLD = 300; // ms
  }
  
  /**
   * 初始化双击监听器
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
   */
  async loadConfig() {
    // 从chrome.storage.sync读取配置
    const config = await chrome.storage.sync.get(['doubleClickEnabled', 'zoneWidth']);
    this.enabled = config.doubleClickEnabled ?? true;
    this.zoneWidth = config.zoneWidth ?? 100;
  }
  
  /**
   * 附加事件监听器
   */
  attachListener() {
    if (this.enabled) {
      document.addEventListener('dblclick', this.handleDoubleClick.bind(this));
    }
  }
  
  /**
   * 移除事件监听器
   */
  detachListener() {
    document.removeEventListener('dblclick', this.handleDoubleClick.bind(this));
  }
  
  /**
   * 处理双击事件
   * @param {MouseEvent} event - 鼠标双击事件
   */
  async handleDoubleClick(event) {
    // 检查是否启用
    if (!this.enabled) return;
    
    // 检查是否在Active_Zone内
    if (!this.isInActiveZone(event.clientX)) {
      return; // 不在激活区域，不触发关闭
    }
    
    // 检查是否为交互元素
    if (this.isInteractiveElement(event.target)) {
      return; // 不触发关闭
    }
    
    // 发送关闭请求到background
    chrome.runtime.sendMessage({ action: 'closeCurrentTab' });
  }
  
  /**
   * 检查点击位置是否在Active_Zone内
   * @param {number} clientX - 鼠标点击的X坐标
   * @returns {boolean} 是否在Active_Zone内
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
   * 检查元素是否为交互元素
   * @param {Element} element - 目标元素
   * @returns {boolean} 是否为交互元素
   */
  isInteractiveElement(element) {
    // 检查元素及其父元素链
    let current = element;
    while (current && current !== document.body) {
      // 检查标签名
      const tagName = current.tagName.toLowerCase();
      if (['a', 'button', 'input', 'textarea', 'select'].includes(tagName)) {
        return true;
      }
      
      // 检查contenteditable属性
      if (current.isContentEditable) {
        return true;
      }
      
      current = current.parentElement;
    }
    return false;
  }
  
  /**
   * 监听配置变更
   */
  listenConfigChanges() {
    chrome.storage.onChanged.addListener((changes, namespace) => {
      if (namespace === 'sync') {
        if (changes.doubleClickEnabled) {
          this.enabled = changes.doubleClickEnabled.newValue;
          if (this.enabled) {
            this.attachListener();
          } else {
            this.detachListener();
          }
        }
        if (changes.zoneWidth) {
          this.zoneWidth = changes.zoneWidth.newValue;
        }
      }
    });
  }
}
```

### Interactive Element Detector接口

```javascript
// element-detector.js
class InteractiveElementDetector {
  /**
   * 交互元素标签名列表
   */
  static INTERACTIVE_TAGS = ['a', 'button', 'input', 'textarea', 'select'];
  
  /**
   * 检查元素是否为交互元素
   * @param {Element} element - 要检查的元素
   * @returns {boolean} 是否为交互元素
   */
  static isInteractive(element) {
    return this.checkElement(element) || this.checkParents(element);
  }
  
  /**
   * 检查元素本身
   * @param {Element} element - 要检查的元素
   * @returns {boolean} 是否为交互元素
   */
  static checkElement(element) {
    const tagName = element.tagName.toLowerCase();
    return this.INTERACTIVE_TAGS.includes(tagName) || element.isContentEditable;
  }
  
  /**
   * 检查父元素链
   * @param {Element} element - 起始元素
   * @returns {boolean} 父元素链中是否有交互元素
   */
  static checkParents(element) {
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
```

### Background Service Worker接口

```javascript
// background.js
class TabManager {
  constructor() {
    this.configManager = new ConfigManager();
  }
  
  /**
   * 初始化
   */
  async init() {
    // 初始化配置
    await this.configManager.init();
    // 注册消息监听器
    this.registerMessageListeners();
    // 注册标签事件监听器
    this.registerTabListeners();
  }
  
  /**
   * 注册消息监听器
   */
  registerMessageListeners() {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (message.action === 'closeCurrentTab') {
        this.closeTab(sender.tab.id);
      }
    });
  }
  
  /**
   * 关闭指定标签页
   * @param {number} tabId - 标签页ID
   * @returns {Promise<void>}
   */
  async closeTab(tabId) {
    // 使用chrome.tabs.remove()关闭标签
  }
  
  /**
   * 检查URL是否已存在
   * @param {string} url - 要检查的URL
   * @returns {Promise<Tab|null>} 已存在的标签页或null
   */
  async findExistingTab(url) {
    // 查询所有标签页并比较URL
  }
  
  /**
   * 激活已存在的标签页
   * @param {Tab} tab - 要激活的标签页
   * @returns {Promise<void>}
   */
  async activateTab(tab) {
    // 切换窗口并激活标签
  }
  
  /**
   * 处理新标签创建事件
   * @param {Tab} tab - 新创建的标签页
   */
  async handleTabCreated(tab) {
    // 检查重复并处理
  }
}
```

### Configuration Manager接口

```javascript
// config-manager.js
class ConfigManager {
  constructor() {
    this.config = {
      doubleClickEnabled: true, // 默认启用
      zoneWidth: 100 // 默认100像素
    };
  }
  
  /**
   * 初始化配置
   * @returns {Promise<void>}
   */
  async init() {
    await this.loadConfig();
  }
  
  /**
   * 从存储加载配置
   * @returns {Promise<void>}
   */
  async loadConfig() {
    const result = await chrome.storage.sync.get(['doubleClickEnabled', 'zoneWidth']);
    if (result.doubleClickEnabled !== undefined) {
      this.config.doubleClickEnabled = result.doubleClickEnabled;
    }
    if (result.zoneWidth !== undefined) {
      this.config.zoneWidth = this.validateZoneWidth(result.zoneWidth);
    }
    
    // 首次运行，保存默认配置
    if (result.doubleClickEnabled === undefined || result.zoneWidth === undefined) {
      await this.saveConfig();
    }
  }
  
  /**
   * 验证zoneWidth值是否在有效范围内
   * @param {number} value - 要验证的值
   * @returns {number} 验证后的值（50-300之间）
   */
  validateZoneWidth(value) {
    const numValue = Number(value);
    if (isNaN(numValue)) return 100;
    return Math.max(50, Math.min(300, numValue));
  }
  
  /**
   * 保存配置到存储
   * @returns {Promise<void>}
   */
  async saveConfig() {
    await chrome.storage.sync.set({
      doubleClickEnabled: this.config.doubleClickEnabled,
      zoneWidth: this.config.zoneWidth
    });
  }
  
  /**
   * 获取配置值
   * @param {string} key - 配置键
   * @returns {any} 配置值
   */
  get(key) {
    return this.config[key];
  }
  
  /**
   * 设置配置值
   * @param {string} key - 配置键
   * @param {any} value - 配置值
   * @returns {Promise<void>}
   */
  async set(key, value) {
    if (key === 'zoneWidth') {
      value = this.validateZoneWidth(value);
    }
    this.config[key] = value;
    await this.saveConfig();
  }
  
  /**
   * 切换双击关闭功能
   * @returns {Promise<boolean>} 新的状态
   */
  async toggleDoubleClick() {
    this.config.doubleClickEnabled = !this.config.doubleClickEnabled;
    await this.saveConfig();
    return this.config.doubleClickEnabled;
  }
  
  /**
   * 设置Active_Zone宽度
   * @param {number} width - 宽度值（50-300像素）
   * @returns {Promise<number>} 实际设置的宽度值
   */
  async setZoneWidth(width) {
    const validatedWidth = this.validateZoneWidth(width);
    this.config.zoneWidth = validatedWidth;
    await this.saveConfig();
    return validatedWidth;
  }
}
```

### URL Matcher接口

```javascript
// url-matcher.js
class URLMatcher {
  /**
   * 规范化URL
   * @param {string} url - 原始URL
   * @returns {string} 规范化后的URL
   */
  normalizeURL(url) {
    // 统一协议格式（http/https）
  }
  
  /**
   * 比较两个URL是否相同
   * @param {string} url1 - 第一个URL
   * @param {string} url2 - 第二个URL
   * @returns {boolean} 是否相同
   */
  areURLsEqual(url1, url2) {
    // 完整字符串比较（包括hash和查询参数）
  }
}
```

## 数据模型

### Tab对象

Chrome Tabs API提供的标签页对象：

```javascript
{
  id: number,           // 标签页ID
  url: string,          // 完整URL
  windowId: number,     // 所属窗口ID
  active: boolean,      // 是否为活动标签
  index: number         // 标签页位置索引
}
```

### 配置对象

```javascript
{
  doubleClickEnabled: boolean,  // 是否启用双击关闭功能（默认true）
  zoneWidth: number             // Active_Zone宽度（默认100，范围50-300像素）
}
```

### 双击事件状态

```javascript
{
  target: Element,           // 双击目标元素
  clientX: number,           // 鼠标X坐标
  timestamp: number,         // 事件时间戳（ms）
  isInteractive: boolean,    // 目标是否为交互元素
  isInActiveZone: boolean    // 是否在Active_Zone内
}
```

### URL比较结果

```javascript
{
  isDuplicate: boolean,      // 是否重复
  existingTab: Tab|null      // 已存在的标签页（如果有）
}
```

### 交互元素检测结果

```javascript
{
  isInteractive: boolean,    // 是否为交互元素
  elementType: string,       // 元素类型（a/button/input等）
  reason: string            // 判定原因（tag/contenteditable/parent）
}
```

### 区域检测结果

```javascript
{
  isInActiveZone: boolean,   // 是否在Active_Zone内
  zone: string,              // 区域类型（left/right/center）
  clientX: number,           // 鼠标X坐标
  zoneWidth: number,         // 当前配置的区域宽度
  windowWidth: number        // 窗口宽度
}
```

## 实现细节

### 双击检测机制

扩展在页面内容区域监听双击事件，通过Content Script实现：

**实现方式**:
```javascript
// 在每个页面注入的content script
document.addEventListener('dblclick', (event) => {
  // 1. 检查功能是否启用
  if (!isEnabled) return;
  
  // 2. 检查是否在Active_Zone内
  const clientX = event.clientX;
  const windowWidth = window.innerWidth;
  const isInLeftZone = clientX <= zoneWidth;
  const isInRightZone = clientX >= (windowWidth - zoneWidth);
  
  if (!isInLeftZone && !isInRightZone) {
    return; // 在中间区域，不触发关闭
  }
  
  // 3. 检查目标元素是否为交互元素
  if (isInteractiveElement(event.target)) {
    return; // 不触发关闭
  }
  
  // 4. 发送关闭请求到background
  chrome.runtime.sendMessage({ action: 'closeCurrentTab' });
});
```

**区域检测逻辑**:
- 左侧Active_Zone: `clientX <= zoneWidth`
- 右侧Active_Zone: `clientX >= (window.innerWidth - zoneWidth)`
- 中间区域: 不在左侧或右侧Active_Zone内
- zoneWidth默认为100像素，可配置范围50-300像素

**交互元素检测**:
- 检测标签名：a, button, input, textarea, select
- 检测contenteditable属性
- 向上遍历DOM树检测父元素
- 确保用户在表单、链接等交互区域的双击不会误触发关闭

**性能考虑**:
- 使用原生dblclick事件，浏览器自动处理双击检测（<300ms）
- 区域检测使用简单的数值比较，开销极小
- 交互元素检测在事件处理函数中同步完成，开销极小
- 避免在每次点击时查询配置，使用内存缓存

### 配置管理机制

**配置存储**:
```javascript
// 使用chrome.storage.sync实现跨设备同步
chrome.storage.sync.set({
  doubleClickEnabled: true,
  zoneWidth: 100
});

// 读取配置
const { doubleClickEnabled, zoneWidth } = await chrome.storage.sync.get(['doubleClickEnabled', 'zoneWidth']);
```

**配置同步**:
```javascript
// 监听配置变更
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync') {
    if (changes.doubleClickEnabled) {
      // 立即应用新配置
      updateListenerState(changes.doubleClickEnabled.newValue);
    }
    if (changes.zoneWidth) {
      // 更新区域宽度
      updateZoneWidth(changes.zoneWidth.newValue);
    }
  }
});
```

**默认配置**:
- 首次安装时，doubleClickEnabled默认为true
- 首次安装时，zoneWidth默认为100像素
- 在background初始化时写入默认配置
- Content script启动时读取配置

**配置验证**:
- zoneWidth值必须在50-300像素范围内
- 超出范围的值会被自动调整到最近的有效值
- 非数字值会被重置为默认值100

### URL重复检测流程

```mermaid
sequenceDiagram
    participant Browser
    participant Background
    participant TabsAPI
    participant URLMatcher
    
    Browser->>Background: onCreated事件(新标签)
    Background->>TabsAPI: query所有标签
    TabsAPI-->>Background: 返回标签列表
    Background->>URLMatcher: 比较URL
    URLMatcher-->>Background: 返回匹配结果
    alt 找到重复
        Background->>TabsAPI: update激活已存在标签
        Background->>TabsAPI: remove关闭新标签
        Background->>TabsAPI: windows.update切换窗口
    else 无重复
        Background->>Background: 允许新标签保持打开
    end
```

### URL规范化策略

根据需求3，URL比较需要考虑以下因素：

1. **协议规范化**: 将http和https统一处理
   ```javascript
   // 不规范化协议，保持原样比较
   // 因为http://example.com和https://example.com应视为不同URL
   ```

2. **完整匹配**: 包括hash和查询参数
   ```javascript
   // example.com/page#section1 ≠ example.com/page#section2
   // example.com/page?id=1 ≠ example.com/page?id=2
   ```

3. **比较实现**:
   ```javascript
   areURLsEqual(url1, url2) {
     // 直接字符串比较
     return url1 === url2;
   }
   ```

### 性能优化

1. **URL检查优化**
   - 使用chrome.tabs.query()一次性获取所有标签
   - 在内存中进行URL比较，避免重复API调用
   - 目标：<200ms完成检查

2. **双击检测优化**
   - 使用时间戳差值判断，避免定时器开销
   - 目标：<300ms响应

3. **Service Worker生命周期**
   - 利用Manifest V3的事件驱动模型
   - 不维护持久状态，减少内存占用


## Correctness Properties

*属性是一个特征或行为，应该在系统的所有有效执行中保持为真——本质上是关于系统应该做什么的正式声明。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。*

### Property 1: 左侧Active_Zone内非交互区域双击触发关闭

*对于任何*页面内容区域的非交互元素，当用户在左侧Active_Zone内（clientX <= zoneWidth）双击该元素时，系统应该关闭当前标签页

**验证需求: 1.1, 1.4, 1.6**

### Property 2: 右侧Active_Zone内非交互区域双击触发关闭

*对于任何*页面内容区域的非交互元素，当用户在右侧Active_Zone内（clientX >= window.innerWidth - zoneWidth）双击该元素时，系统应该关闭当前标签页

**验证需求: 1.1, 1.5, 1.7**

### Property 3: 中间区域双击不触发关闭

*对于任何*双击位置，当clientX坐标在中间区域（zoneWidth < clientX < window.innerWidth - zoneWidth）时，系统应该不触发标签页关闭操作，无论目标元素是否为交互元素

**验证需求: 1.8**

### Property 4: 交互元素双击不触发关闭

*对于任何*交互元素（链接、按钮、输入框、可编辑区域、选择框），当用户在Active_Zone内双击该元素时，系统应该不触发标签页关闭操作

**验证需求: 1.2**

### Property 5: 交互元素识别完整性

*对于任何*以下类型的HTML元素：a标签、button标签、input标签、textarea标签、select标签、或具有contenteditable属性的元素，系统应该将其识别为交互元素

**验证需求: 1.3**

### Property 6: 最后一个标签页关闭保持窗口打开

*对于任何*浏览器窗口的最后一个标签页，当用户在Active_Zone内双击非交互区域时，系统应该关闭该标签页但保持浏览器窗口打开

**验证需求: 1.9**

### Property 7: 双击事件响应性能

*对于任何*页面双击事件，系统应该在300毫秒内完成检测和处理

**验证需求: 1.10**

### Property 8: 配置启用时监听双击

*对于任何*标签页，当双击关闭功能被启用时，系统应该在该页面上监听双击事件

**验证需求: 1.11**

### Property 9: 配置禁用时不监听双击

*对于任何*标签页，当双击关闭功能被禁用时，系统应该不监听双击事件，双击操作不应触发标签关闭

**验证需求: 1.12**

### Property 10: Zone_Width配置验证

*对于任何*zoneWidth配置值，系统应该验证并确保最终存储的值在50到300像素之间，超出范围的值应被调整到最近的有效值

**验证需求: 2.8**

### Property 11: 配置变更立即同步

*对于任何*配置变更操作（doubleClickEnabled或zoneWidth），系统应该在所有已打开的标签页中立即应用新配置

**验证需求: 2.5**

### Property 12: 配置持久化round-trip

*对于任何*配置值（doubleClickEnabled或zoneWidth），保存到存储后重新读取（包括扩展重新加载后），应该得到相同的配置值

**验证需求: 2.6, 2.7**

### Property 13: URL重复检查执行

*对于任何*新创建的标签页，系统应该在允许其完全加载之前执行URL重复检查

**验证需求: 3.1**

### Property 14: 重复URL标签页激活和窗口切换

*对于任何*已存在相同URL的标签页，当尝试打开该URL时，系统应该激活已存在的标签页并将其所在窗口置于前台，而不是创建新标签页

**验证需求: 3.2, 3.3**

### Property 15: 非重复URL允许打开

*对于任何*不存在于当前所有标签页中的URL，系统应该允许创建新标签页

**验证需求: 3.4**

### Property 16: URL检查性能

*对于任何*URL重复检查操作，完成时间应该不超过200毫秒

**验证需求: 3.5**

### Property 17: URL完整字符串匹配

*对于任何*两个URL，系统应该通过完整字符串比较来判断它们是否相同（包括协议、域名、路径、查询参数和hash）

**验证需求: 4.1**

### Property 18: Hash差异识别为不同URL

*对于任何*两个仅在片段标识符(hash)上不同的URL，系统应该将它们识别为不同的URL并允许同时打开

**验证需求: 4.2**

### Property 19: 查询参数差异识别为不同URL

*对于任何*两个仅在查询参数上不同的URL，系统应该将它们识别为不同的URL并允许同时打开

**验证需求: 4.3**

### Property 20: URL协议规范化

*对于任何*URL，在进行比较之前，系统应该对协议部分进行规范化处理（统一http/https的表示形式）

**验证需求: 4.4**

### Property 21: 操作失败时的降级处理

*对于任何*URL检查或标签页激活操作失败的情况，系统应该降级到允许打开新标签页，而不是阻止用户操作

**验证需求: 6.2, 6.3**

### Property 22: 错误日志记录

*对于任何*操作失败（关闭标签、URL检查、激活标签），系统应该将错误信息记录到控制台

**验证需求: 6.1**

### Property 23: 非关键错误静默处理

*对于任何*非关键性错误，系统应该不向用户显示错误提示UI

**验证需求: 6.4**

## 错误处理

### 错误分类

1. **关键性错误**
   - 扩展初始化失败
   - 权限被拒绝
   - 处理方式：记录到控制台并可能显示通知

2. **非关键性错误**
   - 单个标签页关闭失败
   - URL检查超时
   - 标签页激活失败
   - 处理方式：仅记录到控制台，静默降级

### 错误处理策略

```javascript
class ErrorHandler {
  /**
   * 处理标签关闭错误
   */
  handleCloseError(error, tabId) {
    console.error(`Failed to close tab ${tabId}:`, error);
    // 不阻止用户继续操作
  }
  
  /**
   * 处理URL检查错误
   */
  handleURLCheckError(error, url) {
    console.error(`Failed to check URL ${url}:`, error);
    // 降级：允许打开新标签
    return { shouldBlock: false };
  }
  
  /**
   * 处理标签激活错误
   */
  handleActivationError(error, tabId) {
    console.error(`Failed to activate tab ${tabId}:`, error);
    // 降级：允许打开新标签
    return { shouldBlock: false };
  }
  
  /**
   * 判断是否为关键性错误
   */
  isCriticalError(error) {
    return error.message.includes('permission') || 
           error.message.includes('initialization');
  }
}
```

### 超时处理

- URL检查操作：200ms超时，超时后允许打开新标签
- 标签激活操作：500ms超时，超时后允许打开新标签
- 使用Promise.race()实现超时控制

### 错误恢复

所有非关键性错误都采用"降级到允许"策略，确保用户体验不受影响：
- URL检查失败 → 允许打开新标签
- 激活失败 → 允许打开新标签
- 关闭失败 → 记录错误但不影响其他操作

## 测试策略

### 测试方法

本项目采用双重测试方法，结合单元测试和基于属性的测试（Property-Based Testing）：

1. **单元测试**：验证特定示例、边缘情况和错误条件
2. **属性测试**：验证跨所有输入的通用属性

两者互补，共同提供全面的测试覆盖：
- 单元测试捕获具体的bug
- 属性测试验证通用正确性

### 属性测试配置

**测试框架**: 使用fast-check库进行JavaScript的属性测试

**配置要求**:
- 每个属性测试最少运行100次迭代
- 每个测试必须引用设计文档中的属性
- 标签格式: **Feature: chrome-tab-manager, Property {number}: {property_text}**

**示例配置**:
```javascript
import fc from 'fast-check';

describe('Property 1: 双击触发关闭', () => {
  // Feature: chrome-tab-manager, Property 1: 对于任何标签页，当检测到双击事件时，该标签页应该被成功关闭
  it('should close tab on double click', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1000 }), // 随机标签页ID
        async (tabId) => {
          // 模拟双击
          await tabClickHandler.handleDoubleClick(tabId);
          // 验证标签已关闭
          const exists = await checkTabExists(tabId);
          expect(exists).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

### 单元测试重点

单元测试应该关注：

1. **具体示例**
   - 双击最后一个标签页（需求1.9）
   - 默认配置值验证（需求2.3, 2.4）
   - 配置选项可用性验证（需求2.1, 2.2）
   - manifest权限配置验证（需求5.1-5.5）
   - 左侧边界点击（clientX = zoneWidth）
   - 右侧边界点击（clientX = window.innerWidth - zoneWidth）
   - 中间区域点击（clientX = window.innerWidth / 2）

2. **边缘情况**
   - 双击嵌套在交互元素内的非交互元素
   - 双击contenteditable元素内的文本
   - 在Active_Zone边界上的点击（clientX恰好等于zoneWidth）
   - 窗口宽度小于2*zoneWidth的情况（Active_Zone重叠）
   - zoneWidth为最小值50和最大值300时的行为
   - 空URL处理
   - 无效标签页ID
   - 配置存储为空时的默认值处理
   - 单个标签页窗口的关闭行为
   - 非数字zoneWidth值的处理

3. **集成点**
   - Chrome API调用的mock和验证
   - 事件监听器的注册和触发
   - 组件间消息传递（content script到background）
   - chrome.storage API的读写操作
   - 配置变更事件的传播（包括zoneWidth变更）
   - 窗口大小变化时的区域重新计算

4. **错误条件**
   - API调用失败
   - 权限被拒绝
   - 超时场景
   - 存储配额超限
   - 标签页不存在时的关闭操作
   - 无效的zoneWidth配置值

### 属性测试重点

属性测试应该验证以下通用属性：

1. **区域检测属性**（Property 1, 2, 3）
   - 生成随机的点击坐标（clientX）和窗口宽度
   - 生成随机的zoneWidth值（50-300）
   - 验证左侧Active_Zone检测正确（clientX <= zoneWidth）
   - 验证右侧Active_Zone检测正确（clientX >= window.innerWidth - zoneWidth）
   - 验证中间区域不触发关闭
   - 验证区域检测与窗口大小变化的关系

2. **双击检测和交互元素属性**（Property 4, 5, 6, 7）
   - 生成随机的HTML元素（包括交互和非交互元素）
   - 生成随机的点击位置（Active_Zone内和外）
   - 验证交互元素被正确识别
   - 验证Active_Zone内非交互元素的双击触发关闭
   - 验证Active_Zone内交互元素的双击不触发关闭
   - 验证响应时间<300ms

3. **配置管理属性**（Property 8, 9, 10, 11, 12）
   - 生成随机的配置状态变更序列（包括zoneWidth）
   - 验证启用/禁用状态正确控制事件监听
   - 验证zoneWidth值被正确验证和限制在50-300范围内
   - 验证配置变更在所有标签页中同步
   - 验证配置持久化round-trip（保存后读取得到相同值）

4. **URL匹配属性**（Property 17, 18, 19, 20）
   - 生成随机URL（包括各种协议、路径、查询参数、hash）
   - 验证相同URL被识别为重复
   - 验证不同hash被识别为不同URL
   - 验证不同查询参数被识别为不同URL
   - 验证协议规范化正确执行

5. **重复检测属性**（Property 13, 14, 15）
   - 生成随机标签页集合
   - 验证重复URL被正确检测和处理
   - 验证已存在标签被激活且窗口切换
   - 验证非重复URL被允许打开

6. **性能属性**（Property 7, 16）
   - 生成不同大小的标签页集合
   - 验证双击响应时间<300ms
   - 验证URL检查时间<200ms

7. **错误处理属性**（Property 21, 22, 23）
   - 模拟随机失败场景
   - 验证降级策略正确执行
   - 验证错误日志正确记录
   - 验证非关键错误不显示UI

### 测试数据生成器

使用fast-check的自定义生成器：

```javascript
// HTML元素生成器
const interactiveElementArbitrary = fc.constantFrom(
  'a', 'button', 'input', 'textarea', 'select'
);

const nonInteractiveElementArbitrary = fc.constantFrom(
  'div', 'span', 'p', 'h1', 'section', 'article'
);

const elementArbitrary = fc.record({
  tagName: fc.oneof(interactiveElementArbitrary, nonInteractiveElementArbitrary),
  isContentEditable: fc.boolean(),
  hasInteractiveParent: fc.boolean()
});

// 配置状态生成器
const configArbitrary = fc.record({
  doubleClickEnabled: fc.boolean(),
  zoneWidth: fc.integer({ min: 50, max: 300 })
});

// 区域检测生成器
const clickPositionArbitrary = fc.record({
  clientX: fc.integer({ min: 0, max: 2000 }),
  windowWidth: fc.integer({ min: 800, max: 3840 }),
  zoneWidth: fc.integer({ min: 50, max: 300 })
}).map(data => ({
  ...data,
  isInLeftZone: data.clientX <= data.zoneWidth,
  isInRightZone: data.clientX >= (data.windowWidth - data.zoneWidth),
  isInCenterZone: data.clientX > data.zoneWidth && data.clientX < (data.windowWidth - data.zoneWidth)
}));

// URL生成器
const urlArbitrary = fc.record({
  protocol: fc.constantFrom('http:', 'https:'),
  domain: fc.domain(),
  path: fc.array(fc.string(), { maxLength: 5 }).map(arr => '/' + arr.join('/')),
  query: fc.option(fc.dictionary(fc.string(), fc.string())),
  hash: fc.option(fc.string())
}).map(parts => {
  let url = `${parts.protocol}//${parts.domain}${parts.path}`;
  if (parts.query) {
    const queryStr = new URLSearchParams(parts.query).toString();
    url += `?${queryStr}`;
  }
  if (parts.hash) {
    url += `#${parts.hash}`;
  }
  return url;
});

// 标签页生成器
const tabArbitrary = fc.record({
  id: fc.integer({ min: 1, max: 10000 }),
  url: urlArbitrary,
  windowId: fc.integer({ min: 1, max: 100 }),
  active: fc.boolean(),
  index: fc.integer({ min: 0, max: 50 })
});

// zoneWidth验证生成器（包括无效值）
const zoneWidthInputArbitrary = fc.oneof(
  fc.integer({ min: -100, max: 500 }), // 包括超出范围的值
  fc.constant(NaN),
  fc.constant(null),
  fc.constant(undefined),
  fc.string() // 非数字字符串
);
```

### 测试覆盖目标

- 代码覆盖率：>80%
- 属性测试：覆盖所有23个correctness properties
- 单元测试：覆盖所有边缘情况和示例
- 集成测试：验证与Chrome API的交互

### 持续集成

- 在每次提交时运行所有测试
- 属性测试失败时保存反例（shrinking）
- 性能测试作为回归测试的一部分

## 安全考虑

### 权限最小化

- 仅请求必需的tabs、activeTab和storage权限
- tabs权限：用于查询和管理标签页
- activeTab权限：用于操作当前活动标签页
- storage权限：用于持久化用户配置（仅使用sync存储）
- 不请求访问浏览历史、书签或其他敏感数据
- 不请求host permissions（不需要访问页面内容的数据）

### 数据隐私

- 不收集或存储用户的浏览数据
- URL比较仅在本地内存中进行
- 配置数据仅存储启用/禁用状态，不包含任何个人信息
- 使用chrome.storage.sync实现跨设备同步，数据由Chrome安全管理
- 不向外部服务器发送任何数据

### 代码安全

- 使用Manifest V3的Service Worker架构
- 避免使用eval()或动态代码执行
- 所有Chrome API调用都包含错误处理
- Content Script仅监听DOM事件，不修改页面内容
- 不注入任何外部脚本或资源

## 部署和维护

### 打包结构

```
chrome-tab-manager/
├── manifest.json
├── background.js
├── content/
│   └── page-click-handler.js
├── lib/
│   ├── url-matcher.js
│   ├── config-manager.js
│   └── element-detector.js
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── tests/
    ├── unit/
    └── property/
```

### 版本管理

- 遵循语义化版本（Semantic Versioning）
- manifest.json中的version字段与git tag同步

### 浏览器兼容性

- 主要支持：Chrome 88+（Manifest V3支持）
- 次要支持：Edge 88+（基于Chromium）
- 不支持：Firefox（Manifest V3实现不同）

### 更新策略

- Chrome Web Store自动更新
- 向后兼容的API变更
- 重大变更需要用户确认

## 未来扩展

### 可能的功能增强

1. **可配置的URL匹配规则**
   - 允许用户选择是否忽略查询参数
   - 允许用户选择是否忽略hash

2. **标签页分组支持**
   - 在同一分组内检测重复
   - 跨分组的重复处理策略

3. **自定义双击行为**
   - 允许用户选择双击的操作（关闭/固定/静音）
   - 可配置的双击区域（整个页面/特定区域）
   - 可配置的交互元素排除列表

4. **统计和分析**
   - 记录关闭的标签数量
   - 记录防止的重复打开次数
   - 提供使用统计界面

5. **高级配置界面**
   - 提供popup或options页面
   - 可视化配置管理
   - 快捷键自定义

### 架构扩展性

当前架构支持以下扩展：
- 新的URL匹配策略可以通过扩展URLMatcher类实现
- 新的标签操作可以通过扩展TabManager类实现
- 配置选项可以通过ConfigManager类统一管理
- 新的交互元素类型可以通过扩展InteractiveElementDetector类添加
- 所有配置通过chrome.storage.sync自动跨设备同步

## 参考资料

- [Chrome Extension Manifest V3](https://developer.chrome.com/docs/extensions/mv3/)
- [Chrome Tabs API](https://developer.chrome.com/docs/extensions/reference/tabs/)
- [Chrome Windows API](https://developer.chrome.com/docs/extensions/reference/windows/)
- [Chrome Storage API](https://developer.chrome.com/docs/extensions/reference/storage/)
- [Chrome Runtime API](https://developer.chrome.com/docs/extensions/reference/runtime/)
- [Content Scripts](https://developer.chrome.com/docs/extensions/mv3/content_scripts/)
- [fast-check Documentation](https://github.com/dubzzz/fast-check)
- [Property-Based Testing Patterns](https://fsharpforfunandprofit.com/posts/property-based-testing/)

# 实现计划: Chrome标签管理器

## 概述

本实现计划将Chrome标签管理器扩展分解为增量式的编码任务。该扩展基于Manifest V3架构，使用JavaScript (ES6+)实现，提供双击关闭标签页和防止重复URL两个核心功能。实现将从基础架构开始，逐步构建核心组件，最后进行集成和测试。

## 任务列表

- [x] 1. 创建项目结构和Manifest配置
  - 创建manifest.json文件，配置Manifest V3基本信息
  - 声明必需的权限：tabs、activeTab、storage
  - 配置background service worker和content scripts
  - 创建项目目录结构（lib/、content/、icons/、tests/）
  - _需求: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ] 2. 实现配置管理模块
  - [x] 2.1 创建ConfigManager类
    - 实现配置初始化、加载、保存方法
    - 实现zoneWidth验证逻辑（50-300像素范围）
    - 实现默认配置（doubleClickEnabled: true, zoneWidth: 100）
    - 使用chrome.storage.sync API进行持久化
    - _需求: 2.1, 2.2, 2.3, 2.4, 2.6, 2.7, 2.8_
  
  - [x] 2.2 编写ConfigManager属性测试
    - **Property 10: Zone_Width配置验证**
    - **Property 11: 配置变更立即同步**
    - **Property 12: 配置持久化round-trip**
    - **验证需求: 2.5, 2.6, 2.7, 2.8**

- [ ] 3. 实现交互元素检测模块
  - [x] 3.1 创建InteractiveElementDetector类
    - 实现isInteractive()方法检测交互元素
    - 实现checkElement()方法检查元素本身
    - 实现checkParents()方法遍历父元素链
    - 支持检测：a、button、input、textarea、select、contenteditable
    - _需求: 1.2, 1.3_
  
  - [x] 3.2 编写InteractiveElementDetector属性测试
    - **Property 4: 交互元素双击不触发关闭**
    - **Property 5: 交互元素识别完整性**
    - **验证需求: 1.2, 1.3**

- [ ] 4. 实现URL匹配模块
  - [x] 4.1 创建URLMatcher类
    - 实现normalizeURL()方法进行URL规范化
    - 实现areURLsEqual()方法进行完整字符串比较
    - 支持协议规范化处理
    - _需求: 4.1, 4.2, 4.3, 4.4_
  
  - [x] 4.2 编写URLMatcher属性测试
    - **Property 17: URL完整字符串匹配**
    - **Property 18: Hash差异识别为不同URL**
    - **Property 19: 查询参数差异识别为不同URL**
    - **Property 20: URL协议规范化**
    - **验证需求: 4.1, 4.2, 4.3, 4.4**

- [ ] 5. 实现Content Script页面点击处理器
  - [x] 5.1 创建PageClickHandler类
    - 实现init()方法初始化监听器和加载配置
    - 实现loadConfig()方法从chrome.storage读取配置
    - 实现attachListener()和detachListener()方法管理事件监听
    - 实现handleDoubleClick()方法处理双击事件
    - 实现isInActiveZone()方法检测点击位置
    - 集成InteractiveElementDetector检测交互元素
    - 实现listenConfigChanges()方法监听配置变更
    - _需求: 1.1, 1.4, 1.5, 1.6, 1.7, 1.8, 1.10, 1.11, 1.12, 2.5_
  
  - [x] 5.2 编写PageClickHandler属性测试
    - **Property 1: 左侧Active_Zone内非交互区域双击触发关闭**
    - **Property 2: 右侧Active_Zone内非交互区域双击触发关闭**
    - **Property 3: 中间区域双击不触发关闭**
    - **Property 7: 双击事件响应性能**
    - **Property 8: 配置启用时监听双击**
    - **Property 9: 配置禁用时不监听双击**
    - **验证需求: 1.1, 1.4, 1.5, 1.6, 1.7, 1.8, 1.10, 1.11, 1.12**

- [x] 6. 检查点 - 确保前端组件测试通过
  - 确保所有测试通过，如有问题请询问用户

- [ ] 7. 实现Background Service Worker标签管理器
  - [x] 7.1 创建TabManager类基础结构
    - 实现init()方法初始化配置和监听器
    - 实现registerMessageListeners()方法处理content script消息
    - 实现closeTab()方法关闭指定标签页
    - 处理最后一个标签页的关闭逻辑
    - _需求: 1.1, 1.9_
  
  - [x] 7.2 实现URL重复检测功能
    - 实现findExistingTab()方法查询已存在的标签页
    - 集成URLMatcher进行URL比较
    - 实现activateTab()方法激活已存在标签页
    - 实现窗口切换逻辑（chrome.windows.update）
    - 实现registerTabListeners()方法监听标签创建事件
    - 实现handleTabCreated()方法处理新标签创建
    - _需求: 3.1, 3.2, 3.3, 3.4, 3.5_
  
  - [x] 7.3 编写TabManager属性测试
    - **Property 6: 最后一个标签页关闭保持窗口打开**
    - **Property 13: URL重复检查执行**
    - **Property 14: 重复URL标签页激活和窗口切换**
    - **Property 15: 非重复URL允许打开**
    - **Property 16: URL检查性能**
    - **验证需求: 1.9, 3.1, 3.2, 3.3, 3.4, 3.5**

- [ ] 8. 实现错误处理机制
  - [x] 8.1 创建ErrorHandler类
    - 实现handleCloseError()方法处理标签关闭错误
    - 实现handleURLCheckError()方法处理URL检查错误
    - 实现handleActivationError()方法处理标签激活错误
    - 实现isCriticalError()方法判断错误类型
    - 实现降级策略（失败时允许操作继续）
    - _需求: 6.1, 6.2, 6.3, 6.4_
  
  - [x] 8.2 编写ErrorHandler属性测试
    - **Property 21: 操作失败时的降级处理**
    - **Property 22: 错误日志记录**
    - **Property 23: 非关键错误静默处理**
    - **验证需求: 6.1, 6.2, 6.3, 6.4**

- [ ] 9. 集成所有组件
  - [x] 9.1 在background.js中集成TabManager和ErrorHandler
    - 初始化TabManager实例
    - 集成ErrorHandler到所有异步操作
    - 添加超时控制（URL检查200ms，标签激活500ms）
    - _需求: 3.5, 6.2, 6.3_
  
  - [x] 9.2 在page-click-handler.js中集成所有前端组件
    - 初始化PageClickHandler实例
    - 集成InteractiveElementDetector
    - 添加错误处理和日志记录
    - _需求: 1.1, 1.2_

- [x] 10. 检查点 - 确保所有集成测试通过
  - 确保所有测试通过，如有问题请询问用户

- [x] 11. 编写端到端集成测试
  - 测试双击关闭标签页的完整流程
  - 测试URL重复检测的完整流程
  - 测试配置变更的同步流程
  - 测试错误场景的降级处理
  - _需求: 所有需求_

- [x] 12. 最终验证和文档
  - 验证manifest.json配置完整性
  - 验证所有权限声明正确
  - 确保代码符合Chrome扩展最佳实践
  - 验证所有23个correctness properties已测试
  - _需求: 5.1, 5.2, 5.3, 5.4, 5.5_

## 注意事项

- 标记为`*`的任务是可选的测试任务，可以跳过以加快MVP开发
- 每个任务都引用了具体的需求编号以确保可追溯性
- 检查点任务确保增量验证，及早发现问题
- 属性测试使用fast-check库，每个测试至少运行100次迭代
- 所有属性测试任务都明确标注了对应的Property编号和验证的需求
- 实现顺序从底层工具类到上层业务逻辑，确保依赖关系清晰
- 错误处理采用降级策略，确保用户体验不受影响

## 测试配置

使用fast-check进行属性测试，配置要求：
- 最少100次迭代
- 标签格式: `Feature: chrome-tab-manager, Property {number}: {property_text}`
- 每个属性测试必须引用设计文档中的对应属性

## 实现语言

JavaScript (ES6+)，使用Chrome Extension Manifest V3 API

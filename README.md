# Chrome Tab Manager

Chrome标签管理器是一个基于Manifest V3的浏览器扩展，提供增强的标签页管理功能。

## 功能特性

- **双击关闭标签页**: 在页面左右两侧区域双击即可关闭当前标签页
- **防止重复URL**: 自动检测并激活已存在的相同URL标签页，避免重复打开

## 项目结构

```
chrome-tab-manager/
├── manifest.json              # Manifest V3配置文件
├── background.js              # Background Service Worker
├── content/                   # Content Scripts目录
│   └── page-click-handler.js  # 页面点击处理器
├── lib/                       # 库模块目录
│   ├── url-matcher.js         # URL匹配器
│   ├── config-manager.js      # 配置管理器
│   ├── element-detector.js    # 交互元素检测器
│   └── error-handler.js       # 错误处理器
├── icons/                     # 扩展图标目录
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── tests/                     # 测试文件目录
│   ├── *.test.js              # 单元测试
│   └── property/              # 属性测试
│       └── *.property.test.js
├── README.md                  # 项目说明
└── VERIFICATION_REPORT.md     # 最终验证报告
```

## 权限说明

- **tabs**: 访问标签页信息，用于查询和管理标签页
- **activeTab**: 操作当前活动标签页
- **storage**: 持久化用户配置（启用/禁用功能、区域宽度等）

## 开发状态

✅ **项目已完成并通过全面验证**

已完成功能：
- ✅ 项目结构创建
- ✅ Manifest V3配置
- ✅ 权限声明（tabs, activeTab, storage）
- ✅ Background Service Worker实现
- ✅ Content Scripts实现
- ✅ 配置管理模块（ConfigManager）
- ✅ 交互元素检测模块（InteractiveElementDetector）
- ✅ URL匹配模块（URLMatcher）
- ✅ 页面点击处理器（PageClickHandler）
- ✅ 标签管理器（TabManager）
- ✅ 错误处理机制（ErrorHandler）
- ✅ 全面的单元测试和属性测试（107个测试全部通过）
- ✅ 所有23个正确性属性验证通过

详细验证报告请参考：[VERIFICATION_REPORT.md](VERIFICATION_REPORT.md)

## 技术栈

- **平台**: Chrome Extension Manifest V3
- **语言**: JavaScript (ES6+)
- **核心API**: chrome.tabs, chrome.windows, chrome.storage, chrome.runtime
- **测试框架**: fast-check (属性测试), Node.js test runner (单元测试)

## 测试

项目包含全面的测试套件，覆盖所有23个正确性属性：

```bash
# 运行所有测试
npm test

# 仅运行单元测试
npm run test:unit

# 仅运行属性测试
npm run test:property
```

**测试统计:**
- 107个测试全部通过
- 23个正确性属性验证
- 覆盖所有6个需求和38个验收标准

## 安装说明

1. 克隆或下载此项目
2. 打开Chrome浏览器，访问 `chrome://extensions/`
3. 启用"开发者模式"
4. 点击"加载已解压的扩展程序"
5. 选择项目根目录

## 参考文档

详细的需求、设计和实现计划请参考：
- [需求文档](.kiro/specs/chrome-tab-manager/requirements.md)
- [设计文档](.kiro/specs/chrome-tab-manager/design.md)
- [任务列表](.kiro/specs/chrome-tab-manager/tasks.md)

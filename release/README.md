# Chrome Tab Manager - Release v1.0.0

## 简介

Chrome标签管理器是一个基于Manifest V3的浏览器扩展，提供增强的标签页管理功能。

## 功能特性

### 1. 双击关闭标签页
- 在页面左侧或右侧边缘（默认100像素宽度）双击即可关闭当前标签页
- 智能识别交互元素（链接、按钮、输入框等），避免误触发
- 可配置启用/禁用和区域宽度

### 2. 防止重复URL
- 自动检测重复的URL
- 激活已存在的标签页，避免重复打开
- 支持跨窗口切换

## 安装方法

### 方式一：开发者模式安装（推荐）

1. 打开Chrome浏览器
2. 访问 `chrome://extensions/`
3. 启用右上角的"开发者模式"
4. 点击"加载已解压的扩展程序"
5. 选择此release文件夹
6. 完成！

### 方式二：打包安装

1. 在 `chrome://extensions/` 页面
2. 点击"打包扩展程序"
3. 选择此release文件夹
4. 生成 .crx 文件
5. 拖拽 .crx 文件到扩展页面安装

## 使用说明

### 双击关闭标签页

1. 打开任意网页
2. 在页面左侧或右侧边缘双击（避开链接、按钮等交互元素）
3. 标签页将自动关闭

**注意事项：**
- 中间区域的双击不会触发关闭
- 在链接、按钮、输入框等交互元素上双击不会触发关闭
- 关闭最后一个标签页时，浏览器窗口会保持打开

### 防止重复URL

1. 打开一个网页（例如 https://example.com）
2. 尝试在新标签页中再次打开相同的URL
3. 扩展会自动切换到已存在的标签页
4. 新标签页会被自动关闭

**URL匹配规则：**
- 完整URL匹配（包括协议、域名、路径、查询参数和hash）
- 不同的hash视为不同URL（例如 #section1 和 #section2）
- 不同的查询参数视为不同URL（例如 ?id=1 和 ?id=2）

## 配置说明

扩展使用chrome.storage.sync存储配置，支持以下选项：

- `doubleClickEnabled`: 是否启用双击关闭功能（默认：true）
- `zoneWidth`: Active_Zone宽度，单位像素（默认：100，范围：50-300）

**修改配置：**

目前需要通过Chrome DevTools修改配置：

1. 打开任意网页
2. 按F12打开开发者工具
3. 在Console中执行：

```javascript
// 禁用双击关闭功能
chrome.storage.sync.set({ doubleClickEnabled: false });

// 启用双击关闭功能
chrome.storage.sync.set({ doubleClickEnabled: true });

// 修改Active_Zone宽度为150像素
chrome.storage.sync.set({ zoneWidth: 150 });

// 查看当前配置
chrome.storage.sync.get(['doubleClickEnabled', 'zoneWidth'], console.log);
```

## 权限说明

扩展请求以下权限：

- **tabs**: 访问标签页信息，用于查询和管理标签页
- **activeTab**: 操作当前活动标签页
- **storage**: 持久化用户配置

**隐私承诺：**
- 不收集任何用户数据
- 不访问浏览历史
- 所有操作仅在本地进行
- 配置数据通过Chrome同步（可选）

## 技术规格

- **Manifest版本**: V3
- **支持浏览器**: Chrome 88+, Edge 88+
- **语言**: JavaScript (ES6+)
- **架构**: Service Worker + Content Scripts

## 文件结构

```
release/
├── manifest.json              # 扩展配置文件
├── background.js              # 后台服务工作线程
├── content/
│   └── page-click-handler.js  # 页面点击处理器
├── lib/
│   ├── config-manager.js      # 配置管理器
│   ├── element-detector.js    # 交互元素检测器
│   ├── url-matcher.js         # URL匹配器
│   └── error-handler.js       # 错误处理器
├── icons/
│   ├── icon16.png             # 16x16图标
│   ├── icon48.png             # 48x48图标
│   └── icon128.png            # 128x128图标
└── README.md                  # 本文件
```

## 常见问题

### Q: 扩展没有加载成功？
A: 检查是否启用了开发者模式，确认manifest.json在文件夹根目录。

### Q: 双击功能不工作？
A: 
1. 确认在页面左侧或右侧边缘双击（默认100像素宽度）
2. 避免在链接、按钮等交互元素上双击
3. 检查配置是否启用：`chrome.storage.sync.get(['doubleClickEnabled'], console.log)`

### Q: URL重复检测不工作？
A: 
1. 确认两个URL完全相同（包括协议、路径、查询参数、hash）
2. 检查浏览器控制台是否有错误信息
3. 尝试刷新扩展

### Q: 如何调试？
A:
1. 在 `chrome://extensions/` 页面找到扩展
2. 点击"Service Worker"查看后台日志
3. 在网页上按F12查看Content Script日志

### Q: 如何卸载？
A: 在 `chrome://extensions/` 页面点击"移除"按钮。

## 性能说明

- 双击检测响应时间：< 300ms
- URL重复检查时间：< 200ms
- 标签激活时间：< 500ms
- 内存占用：< 5MB

## 更新日志

### v1.0.0 (2024)
- ✅ 初始版本发布
- ✅ 双击关闭标签页功能
- ✅ URL重复检测功能
- ✅ 配置管理功能
- ✅ 完整的错误处理和降级策略

## 支持与反馈

如有问题或建议，请通过以下方式联系：

- GitHub Issues: [项目地址]
- Email: [联系邮箱]

## 许可证

[根据你的需要添加许可证信息]

---

**版本**: 1.0.0  
**发布日期**: 2024  
**Manifest版本**: V3

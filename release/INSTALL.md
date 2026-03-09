# Chrome Tab Manager - 安装指南

## 快速安装（推荐）

### 步骤1：打开扩展管理页面

在Chrome浏览器地址栏输入：
```
chrome://extensions/
```

或者通过菜单：
```
菜单 → 更多工具 → 扩展程序
```

### 步骤2：启用开发者模式

在页面右上角找到"开发者模式"开关，将其打开。

### 步骤3：加载扩展

1. 点击"加载已解压的扩展程序"按钮
2. 在文件选择对话框中，选择此 `release` 文件夹
3. 点击"选择"按钮

### 步骤4：验证安装

- 扩展应该出现在扩展列表中
- 扩展名称：Chrome Tab Manager
- 版本：1.0.0
- 状态：已启用

如果看到任何错误提示，请查看下方的"故障排除"部分。

## 测试功能

### 测试1：双击关闭标签页

1. 打开任意网页（例如 https://www.google.com）
2. 将鼠标移到页面左侧边缘（距离左边缘约50像素处）
3. 快速双击
4. ✅ 标签页应该关闭

### 测试2：中间区域不触发

1. 打开任意网页
2. 在页面中间区域双击
3. ✅ 标签页不应该关闭

### 测试3：交互元素保护

1. 打开任意网页
2. 在链接或按钮上双击
3. ✅ 标签页不应该关闭（链接或按钮的正常功能应该执行）

### 测试4：URL重复检测

1. 打开一个网页（例如 https://www.example.com）
2. 打开新标签页（Ctrl+T 或 Cmd+T）
3. 在地址栏输入相同的URL：https://www.example.com
4. 按回车
5. ✅ 应该自动切换到已存在的标签页，新标签页被关闭

## 高级安装选项

### 选项A：打包为.crx文件

如果你想创建一个可分享的安装包：

1. 在 `chrome://extensions/` 页面
2. 确保开发者模式已启用
3. 点击"打包扩展程序"
4. 扩展根目录：选择 `release` 文件夹
5. 私有密钥文件：留空（首次打包）
6. 点击"打包扩展程序"
7. 会生成两个文件：
   - `release.crx` - 扩展安装包
   - `release.pem` - 私钥文件（请妥善保管）

安装.crx文件：
- 直接拖拽 .crx 文件到 `chrome://extensions/` 页面

### 选项B：发布到Chrome Web Store

如果你想公开发布扩展：

1. 注册Chrome Web Store开发者账号
   - 访问：https://chrome.google.com/webstore/devconsole
   - 支付一次性注册费用（$5）

2. 准备发布材料
   - 扩展的.zip文件（包含release文件夹的所有内容）
   - 至少1张截图（1280x800或640x400）
   - 详细描述
   - 隐私政策（如果需要）

3. 上传并提交审核
   - 通常需要几天时间审核

## 配置扩展

### 查看当前配置

1. 打开任意网页
2. 按 F12 打开开发者工具
3. 切换到 Console 标签
4. 输入以下命令：

```javascript
chrome.storage.sync.get(['doubleClickEnabled', 'zoneWidth'], (result) => {
  console.log('当前配置:', result);
});
```

### 修改配置

#### 禁用双击关闭功能

```javascript
chrome.storage.sync.set({ doubleClickEnabled: false }, () => {
  console.log('双击关闭功能已禁用');
});
```

#### 启用双击关闭功能

```javascript
chrome.storage.sync.set({ doubleClickEnabled: true }, () => {
  console.log('双击关闭功能已启用');
});
```

#### 修改Active_Zone宽度

```javascript
// 设置为150像素
chrome.storage.sync.set({ zoneWidth: 150 }, () => {
  console.log('Active_Zone宽度已设置为150像素');
});

// 有效范围：50-300像素
```

#### 重置为默认配置

```javascript
chrome.storage.sync.set({ 
  doubleClickEnabled: true, 
  zoneWidth: 100 
}, () => {
  console.log('配置已重置为默认值');
});
```

## 故障排除

### 问题1：扩展无法加载

**症状**：点击"加载已解压的扩展程序"后出现错误

**解决方案**：
1. 确认选择的是 `release` 文件夹（包含manifest.json）
2. 检查文件夹权限，确保Chrome可以读取
3. 查看错误信息，通常会指出具体问题

### 问题2：双击功能不工作

**症状**：在页面边缘双击没有反应

**可能原因和解决方案**：

1. **功能被禁用**
   ```javascript
   // 检查配置
   chrome.storage.sync.get(['doubleClickEnabled'], console.log);
   // 如果为false，启用它
   chrome.storage.sync.set({ doubleClickEnabled: true });
   ```

2. **点击位置不在Active_Zone内**
   - 默认Active_Zone宽度为100像素
   - 尝试在更靠近边缘的位置双击
   - 或增加zoneWidth：
   ```javascript
   chrome.storage.sync.set({ zoneWidth: 150 });
   ```

3. **点击在交互元素上**
   - 避免在链接、按钮、输入框上双击
   - 在空白区域或文本区域双击

4. **页面刚加载**
   - 等待页面完全加载后再尝试
   - Content Script在document_idle时注入

### 问题3：URL重复检测不工作

**症状**：打开相同URL时没有切换到已存在的标签页

**可能原因和解决方案**：

1. **URL不完全相同**
   - 检查协议（http vs https）
   - 检查路径、查询参数、hash
   - 例如：`example.com/page?id=1` 和 `example.com/page?id=2` 是不同的URL

2. **新标签页或about:blank**
   - 扩展会忽略 `chrome://newtab/` 和 `about:blank`
   - 这是正常行为

3. **检查后台日志**
   - 在 `chrome://extensions/` 页面
   - 找到Chrome Tab Manager
   - 点击"Service Worker"
   - 查看是否有错误信息

### 问题4：扩展图标不显示

**症状**：工具栏中没有扩展图标

**解决方案**：
- 这是正常的！此扩展不需要工具栏图标
- 所有功能都是自动运行的
- 图标仅在扩展管理页面显示

### 问题5：配置修改后没有生效

**症状**：修改配置后功能没有变化

**解决方案**：
1. 刷新当前页面（F5）
2. 配置变更会立即同步到所有已打开的标签页
3. 如果仍然不生效，尝试重新加载扩展：
   - 在 `chrome://extensions/` 页面
   - 点击扩展的刷新按钮

## 卸载扩展

如果你想卸载扩展：

1. 访问 `chrome://extensions/`
2. 找到 Chrome Tab Manager
3. 点击"移除"按钮
4. 确认删除

**注意**：卸载后，所有配置数据也会被删除。

## 更新扩展

如果有新版本发布：

### 方式1：手动更新

1. 下载新版本的release文件夹
2. 在 `chrome://extensions/` 页面
3. 点击扩展的刷新按钮
4. 或者移除旧版本，重新加载新版本

### 方式2：自动更新（如果从Chrome Web Store安装）

- Chrome会自动检查并更新扩展
- 无需手动操作

## 调试技巧

### 查看Content Script日志

1. 打开任意网页
2. 按 F12 打开开发者工具
3. 切换到 Console 标签
4. 查看以Chrome Tab Manager开头的日志

### 查看Background Service Worker日志

1. 访问 `chrome://extensions/`
2. 找到 Chrome Tab Manager
3. 点击"Service Worker"链接
4. 会打开一个新的DevTools窗口
5. 查看Console中的日志

### 测试特定场景

```javascript
// 在Console中手动触发关闭
chrome.runtime.sendMessage({ action: 'closeCurrentTab' });

// 查看所有标签页
chrome.tabs.query({}, (tabs) => {
  console.log('所有标签页:', tabs);
});

// 查看当前窗口的标签页
chrome.tabs.query({ currentWindow: true }, (tabs) => {
  console.log('当前窗口的标签页:', tabs);
});
```

## 性能监控

### 检查内存使用

1. 访问 `chrome://extensions/`
2. 找到 Chrome Tab Manager
3. 查看"内存使用情况"
4. 正常情况下应该 < 5MB

### 检查响应时间

扩展的性能指标：
- 双击检测：< 300ms
- URL检查：< 200ms
- 标签激活：< 500ms

如果响应明显变慢，尝试：
1. 重新加载扩展
2. 关闭不必要的标签页
3. 重启浏览器

## 获取帮助

如果以上方法都无法解决问题：

1. 检查Chrome版本（需要88+）
2. 尝试在隐身模式下测试
3. 禁用其他扩展，排除冲突
4. 查看GitHub Issues或联系开发者

---

**祝你使用愉快！** 🎉

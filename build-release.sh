#!/bin/bash

# Chrome Tab Manager - Release Build Script
# 此脚本用于构建发布版本

set -e  # 遇到错误立即退出

echo "🚀 开始构建 Chrome Tab Manager Release..."
echo ""

# 定义颜色
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 清理旧的release文件夹
echo -e "${BLUE}📁 清理旧的release文件夹...${NC}"
rm -rf release
mkdir -p release/content release/lib release/icons

# 复制核心文件
echo -e "${BLUE}📋 复制核心文件...${NC}"
cp manifest.json release/
cp background.js release/
echo "  ✓ manifest.json"
echo "  ✓ background.js"

# 复制content scripts
echo -e "${BLUE}📋 复制content scripts...${NC}"
cp content/page-click-handler.js release/content/
echo "  ✓ page-click-handler.js"

# 复制lib模块
echo -e "${BLUE}📋 复制lib模块...${NC}"
cp lib/config-manager.js release/lib/
cp lib/element-detector.js release/lib/
cp lib/url-matcher.js release/lib/
cp lib/error-handler.js release/lib/
echo "  ✓ config-manager.js"
echo "  ✓ element-detector.js"
echo "  ✓ url-matcher.js"
echo "  ✓ error-handler.js"

# 复制图标
echo -e "${BLUE}📋 复制图标...${NC}"
cp icons/*.png release/icons/
echo "  ✓ icon16.png"
echo "  ✓ icon48.png"
echo "  ✓ icon128.png"

# 创建文档
echo -e "${BLUE}📝 创建文档...${NC}"
cat > release/README.md << 'EOF'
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

## 快速安装

1. 打开Chrome浏览器，访问 `chrome://extensions/`
2. 启用右上角的"开发者模式"
3. 点击"加载已解压的扩展程序"
4. 选择此release文件夹
5. 完成！

详细安装说明请查看 INSTALL.md

## 使用说明

### 双击关闭标签页
在页面左侧或右侧边缘双击（避开链接、按钮等交互元素），标签页将自动关闭。

### 防止重复URL
尝试打开已存在的URL时，会自动切换到已存在的标签页。

## 配置

通过Chrome DevTools Console修改配置：

```javascript
// 禁用双击关闭功能
chrome.storage.sync.set({ doubleClickEnabled: false });

// 修改Active_Zone宽度为150像素
chrome.storage.sync.set({ zoneWidth: 150 });

// 查看当前配置
chrome.storage.sync.get(['doubleClickEnabled', 'zoneWidth'], console.log);
```

## 权限说明

- **tabs**: 访问标签页信息
- **activeTab**: 操作当前标签页
- **storage**: 持久化配置

## 技术规格

- Manifest版本: V3
- 支持浏览器: Chrome 88+, Edge 88+
- 语言: JavaScript (ES6+)

## 文件结构

```
release/
├── manifest.json
├── background.js
├── content/page-click-handler.js
├── lib/
│   ├── config-manager.js
│   ├── element-detector.js
│   ├── url-matcher.js
│   └── error-handler.js
└── icons/
```

## 更多信息

- 详细安装指南: INSTALL.md
- 更新日志: CHANGELOG.md

---

版本: 1.0.0 | Manifest V3
EOF
echo "  ✓ README.md"

# 验证文件
echo ""
echo -e "${BLUE}🔍 验证文件完整性...${NC}"

# 检查必需文件
required_files=(
    "release/manifest.json"
    "release/background.js"
    "release/content/page-click-handler.js"
    "release/lib/config-manager.js"
    "release/lib/element-detector.js"
    "release/lib/url-matcher.js"
    "release/lib/error-handler.js"
    "release/icons/icon16.png"
    "release/icons/icon48.png"
    "release/icons/icon128.png"
)

all_files_exist=true
for file in "${required_files[@]}"; do
    if [ -f "$file" ]; then
        echo -e "  ${GREEN}✓${NC} $file"
    else
        echo -e "  ${YELLOW}✗${NC} $file (缺失)"
        all_files_exist=false
    fi
done

if [ "$all_files_exist" = false ]; then
    echo ""
    echo -e "${YELLOW}⚠️  警告：某些文件缺失${NC}"
    exit 1
fi

# 统计文件
echo ""
echo -e "${BLUE}📊 统计信息...${NC}"
file_count=$(find release -type f | wc -l | tr -d ' ')
total_size=$(du -sh release | cut -f1)
echo "  文件总数: $file_count"
echo "  总大小: $total_size"

# 创建zip包（可选）
echo ""
read -p "是否创建zip压缩包？(y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo -e "${BLUE}📦 创建zip压缩包...${NC}"
    zip_name="chrome-tab-manager-v1.0.0.zip"
    cd release
    zip -r "../$zip_name" . -x "*.DS_Store"
    cd ..
    echo -e "  ${GREEN}✓${NC} 已创建: $zip_name"
    zip_size=$(du -sh "$zip_name" | cut -f1)
    echo "  压缩包大小: $zip_size"
fi

# 完成
echo ""
echo -e "${GREEN}✅ Release构建完成！${NC}"
echo ""
echo "📁 Release文件夹: ./release/"
echo ""
echo "下一步："
echo "  1. 测试扩展: 在Chrome中加载 ./release/ 文件夹"
echo "  2. 验证功能: 测试双击关闭和URL重复检测"
echo "  3. 发布: 上传到Chrome Web Store或分享zip包"
echo ""
echo "安装说明: 查看 release/INSTALL.md"
echo ""

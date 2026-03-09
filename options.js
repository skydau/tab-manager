/**
 * Options Page Script - 配置页面脚本
 * 
 * 功能：
 * - 加载和显示当前配置
 * - 保存用户配置到chrome.storage.sync
 * - 实时更新Zone Width显示值
 * 
 * 验证需求: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8
 */

// DOM元素
const doubleClickEnabledCheckbox = document.getElementById('doubleClickEnabled');
const zoneWidthSlider = document.getElementById('zoneWidth');
const zoneWidthValue = document.getElementById('zoneWidthValue');
const saveButton = document.getElementById('saveButton');
const saveStatus = document.getElementById('saveStatus');

/**
 * 加载保存的配置
 * 验证需求: 2.6, 2.7
 */
async function loadConfig() {
  try {
    const config = await chrome.storage.sync.get(['doubleClickEnabled', 'zoneWidth']);
    
    // 设置默认值（需求2.3, 2.4）
    const enabled = config.doubleClickEnabled ?? true;
    const width = config.zoneWidth ?? 100;
    
    // 更新UI
    doubleClickEnabledCheckbox.checked = enabled;
    zoneWidthSlider.value = width;
    zoneWidthValue.textContent = width;
  } catch (error) {
    console.error('Failed to load config:', error);
    showStatus('加载配置失败', 'error');
  }
}

/**
 * 保存配置
 * 验证需求: 2.1, 2.2, 2.5, 2.6, 2.8
 */
async function saveConfig() {
  try {
    const enabled = doubleClickEnabledCheckbox.checked;
    const width = parseInt(zoneWidthSlider.value, 10);
    
    // 验证Zone Width范围（需求2.8）
    if (width < 50 || width > 300) {
      showStatus('区域宽度必须在50-300像素之间', 'error');
      return;
    }
    
    // 保存到chrome.storage.sync（需求2.6）
    await chrome.storage.sync.set({
      doubleClickEnabled: enabled,
      zoneWidth: width
    });
    
    showStatus('设置已保存', 'success');
  } catch (error) {
    console.error('Failed to save config:', error);
    showStatus('保存失败', 'error');
  }
}

/**
 * 显示保存状态消息
 * @param {string} message - 要显示的消息
 * @param {string} type - 消息类型 ('success' 或 'error')
 */
function showStatus(message, type) {
  saveStatus.textContent = message;
  saveStatus.style.color = type === 'success' ? '#4caf50' : '#f44336';
  
  // 3秒后清除消息
  setTimeout(() => {
    saveStatus.textContent = '';
  }, 3000);
}

/**
 * 更新Zone Width显示值
 */
function updateZoneWidthDisplay() {
  zoneWidthValue.textContent = zoneWidthSlider.value;
}

// 事件监听器
zoneWidthSlider.addEventListener('input', updateZoneWidthDisplay);
saveButton.addEventListener('click', saveConfig);

// 页面加载时加载配置
document.addEventListener('DOMContentLoaded', loadConfig);

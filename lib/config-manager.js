/**
 * ConfigManager - 管理Chrome标签管理器扩展的用户配置
 * 
 * 负责配置的初始化、加载、保存和验证
 * 使用chrome.storage.sync API进行持久化存储
 */
class ConfigManager {
  constructor() {
    this.config = {
      doubleClickEnabled: true, // 默认启用双击关闭功能
      zoneWidth: 100 // 默认Active_Zone宽度为100像素
    };
  }
  
  /**
   * 初始化配置
   * 从chrome.storage.sync加载配置，如果不存在则使用默认值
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
    if (isNaN(numValue) || value === null || value === undefined) return 100;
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

// 导出供其他模块使用
export default ConfigManager;

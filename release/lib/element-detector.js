/**
 * InteractiveElementDetector - 检测HTML元素是否为交互元素
 * 
 * 交互元素包括：
 * - 链接 (a标签)
 * - 按钮 (button标签)
 * - 输入框 (input标签)
 * - 文本区域 (textarea标签)
 * - 选择框 (select标签)
 * - 可编辑区域 (contenteditable属性)
 * 
 * 验证需求: 1.2, 1.3
 */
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
    if (!element || !element.tagName) {
      return false;
    }
    
    const tagName = element.tagName.toLowerCase();
    const isInteractiveTag = this.INTERACTIVE_TAGS.includes(tagName);
    
    // Check contenteditable - handle both browser and JSDOM environments
    // In browsers: element.isContentEditable is a boolean
    // In JSDOM: element.isContentEditable may be undefined, check contentEditable property
    const isContentEditable = element.isContentEditable === true || 
                               element.contentEditable === 'true' ||
                               element.contentEditable === '';
    
    return isInteractiveTag || isContentEditable;
  }
  
  /**
   * 检查父元素链
   * @param {Element} element - 起始元素
   * @returns {boolean} 父元素链中是否有交互元素
   */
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

// 导出供其他模块使用
export default InteractiveElementDetector;

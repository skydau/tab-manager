/**
 * ErrorHandler - 集中式错误处理类
 * 
 * 提供统一的错误处理逻辑，包括错误分类、日志记录和降级策略
 * 非关键性错误静默处理，关键性错误可能需要用户通知
 */
class ErrorHandler {
  /**
   * 处理标签关闭错误
   * 需求6.1: 记录错误信息到控制台
   * @param {Error} error - 错误对象
   * @param {number} tabId - 标签页ID
   * @returns {Object} 处理结果 { shouldContinue: boolean }
   */
  handleCloseError(error, tabId) {
    // 记录错误到控制台（需求6.1）
    console.error(`Failed to close tab ${tabId}:`, error);
    
    // 标签关闭失败不阻止其他操作
    return { shouldContinue: true };
  }
  
  /**
   * 处理URL检查错误
   * 需求6.2: URL检查失败时允许打开新标签页
   * @param {Error} error - 错误对象
   * @param {string} url - 检查的URL
   * @returns {Object} 处理结果 { shouldBlock: boolean }
   */
  handleURLCheckError(error, url) {
    // 记录错误到控制台
    console.error(`Failed to check URL ${url}:`, error);
    
    // 降级策略：允许打开新标签页（需求6.2）
    return { shouldBlock: false };
  }
  
  /**
   * 处理标签激活错误
   * 需求6.3: 激活失败时允许打开新标签页
   * @param {Error} error - 错误对象
   * @param {number} tabId - 标签页ID
   * @returns {Object} 处理结果 { shouldBlock: boolean }
   */
  handleActivationError(error, tabId) {
    // 记录错误到控制台
    console.error(`Failed to activate tab ${tabId}:`, error);
    
    // 降级策略：允许打开新标签页（需求6.3）
    return { shouldBlock: false };
  }
  
  /**
   * 判断错误是否为关键性错误
   * 需求6.4: 区分关键性错误和非关键性错误
   * @param {Error} error - 错误对象
   * @returns {boolean} 是否为关键性错误
   */
  isCriticalError(error) {
    if (!error || !error.message) {
      return false;
    }
    
    const message = error.message.toLowerCase();
    
    // 关键性错误：权限被拒绝、初始化失败
    const criticalKeywords = ['permission', 'initializ', 'denied', 'unauthorized'];
    
    return criticalKeywords.some(keyword => message.includes(keyword));
  }
}

export default ErrorHandler;

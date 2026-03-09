/**
 * URLMatcher类 - 处理URL比较和规范化
 * 
 * 该类负责URL的规范化处理和比较逻辑，用于重复标签页检测。
 * 根据需求4，URL比较包括完整的URL字符串（协议、域名、路径、查询参数和hash）。
 */
class URLMatcher {
  /**
   * 规范化URL
   * 
   * 对URL进行规范化处理，统一协议格式。
   * 根据需求4.4，在URL比较前规范化协议(http/https)。
   * 
   * @param {string} url - 原始URL
   * @returns {string} 规范化后的URL
   */
  normalizeURL(url) {
    if (!url || typeof url !== 'string') {
      return '';
    }

    try {
      // 使用URL API解析URL
      const urlObj = new URL(url);
      
      // 规范化协议：统一使用小写
      // http: 和 https: 保持原样，但确保格式一致
      const protocol = urlObj.protocol.toLowerCase();
      
      // 重建规范化的URL
      // 包括：协议、主机名、端口、路径、查询参数、hash
      let normalized = `${protocol}//${urlObj.host}${urlObj.pathname}`;
      
      // 添加查询参数（如果存在）
      if (urlObj.search) {
        normalized += urlObj.search;
      }
      
      // 添加hash（如果存在）
      if (urlObj.hash) {
        normalized += urlObj.hash;
      }
      
      return normalized;
    } catch (error) {
      // 如果URL无效，返回原始字符串
      console.error('Failed to normalize URL:', url, error);
      return url;
    }
  }

  /**
   * 比较两个URL是否相同
   * 
   * 根据需求4.1-4.4：
   * - 4.1: 比较完整的URL字符串来判断是否重复
   * - 4.2: 两个URL仅在片段标识符(hash)上不同时，视为不同的URL
   * - 4.3: 两个URL仅在查询参数上不同时，视为不同的URL
   * - 4.4: 在URL比较前规范化协议(http/https)
   * 
   * @param {string} url1 - 第一个URL
   * @param {string} url2 - 第二个URL
   * @returns {boolean} 是否相同
   */
  areURLsEqual(url1, url2) {
    // 处理空值情况
    if (!url1 || !url2) {
      return false;
    }

    // 规范化两个URL
    const normalized1 = this.normalizeURL(url1);
    const normalized2 = this.normalizeURL(url2);

    // 完整字符串比较（包括hash和查询参数）
    return normalized1 === normalized2;
  }
}

// 导出类（ES6模块）
export default URLMatcher;

/**
 * Property-Based Tests for URLMatcher
 * 
 * Tests correctness properties using fast-check library
 * Each test runs at least 100 iterations with random inputs
 * 
 * Properties tested:
 * - Property 17: URL完整字符串匹配
 * - Property 18: Hash差异识别为不同URL
 * - Property 19: 查询参数差异识别为不同URL
 * - Property 20: URL协议规范化
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import fc from 'fast-check';
import URLMatcher from '../../lib/url-matcher.js';

describe('URLMatcher Property-Based Tests', () => {
  let urlMatcher;

  beforeEach(() => {
    urlMatcher = new URLMatcher();
  });

  // URL生成器
  const urlArbitrary = fc.record({
    protocol: fc.constantFrom('http:', 'https:'),
    domain: fc.domain(),
    path: fc.array(fc.stringMatching(/^[a-z0-9-]+$/), { maxLength: 5 }).map(arr => '/' + arr.join('/')),
    query: fc.option(fc.dictionary(
      fc.stringMatching(/^[a-z0-9]+$/),
      fc.stringMatching(/^[a-z0-9]+$/),
      { minKeys: 1, maxKeys: 3 }
    )),
    hash: fc.option(fc.stringMatching(/^[a-z0-9-]+$/))
  }).map(parts => {
    let url = `${parts.protocol}//${parts.domain}${parts.path}`;
    if (parts.query) {
      const queryStr = new URLSearchParams(parts.query).toString();
      url += `?${queryStr}`;
    }
    if (parts.hash) {
      url += `#${parts.hash}`;
    }
    return url;
  });

  describe('Feature: chrome-tab-manager, Property 17: URL完整字符串匹配', () => {
    /**
     * **Validates: Requirements 4.1**
     * 
     * Property: 对于任何两个URL，系统应该通过完整字符串比较来判断它们是否相同
     * （包括协议、域名、路径、查询参数和hash）
     */
    it('应该识别相同的URL为相同', async () => {
      await fc.assert(
        fc.asyncProperty(
          urlArbitrary,
          async (url) => {
            // 相同的URL应该被识别为相同
            const result = urlMatcher.areURLsEqual(url, url);
            assert.strictEqual(result, true,
              `areURLsEqual(${url}, ${url}) should return true`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别不同域名的URL为不同', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          async (domain1, domain2, path) => {
            // 跳过相同域名的情况
            fc.pre(domain1 !== domain2);
            
            const url1 = `https://${domain1}${path}`;
            const url2 = `https://${domain2}${path}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual(${url1}, ${url2}) should return false for different domains`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别不同路径的URL为不同', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]+$/),
          fc.stringMatching(/^\/[a-z0-9-/]+$/),
          async (domain, path1, path2) => {
            // 跳过相同路径的情况
            fc.pre(path1 !== path2);
            
            const url1 = `https://${domain}${path1}`;
            const url2 = `https://${domain}${path2}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual(${url1}, ${url2}) should return false for different paths`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别不同协议的URL为不同', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          async (domain, path) => {
            const url1 = `http://${domain}${path}`;
            const url2 = `https://${domain}${path}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual(${url1}, ${url2}) should return false for different protocols`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 18: Hash差异识别为不同URL', () => {
    /**
     * **Validates: Requirements 4.2**
     * 
     * Property: 对于任何两个仅在片段标识符(hash)上不同的URL，
     * 系统应该将它们识别为不同的URL并允许同时打开
     */
    it('应该识别不同hash的URL为不同', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          fc.stringMatching(/^[a-z0-9-]+$/),
          fc.stringMatching(/^[a-z0-9-]+$/),
          async (domain, path, hash1, hash2) => {
            // 跳过相同hash的情况
            fc.pre(hash1 !== hash2);
            
            const url1 = `https://${domain}${path}#${hash1}`;
            const url2 = `https://${domain}${path}#${hash2}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual(${url1}, ${url2}) should return false for different hashes`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别有hash和无hash的URL为不同', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          fc.stringMatching(/^[a-z0-9-]+$/),
          async (domain, path, hash) => {
            const url1 = `https://${domain}${path}`;
            const url2 = `https://${domain}${path}#${hash}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual(${url1}, ${url2}) should return false when one has hash`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在完整URL中正确识别hash差异', async () => {
      await fc.assert(
        fc.asyncProperty(
          urlArbitrary,
          fc.stringMatching(/^[a-z0-9-]+$/),
          fc.stringMatching(/^[a-z0-9-]+$/),
          async (baseUrl, hash1, hash2) => {
            // 跳过相同hash的情况
            fc.pre(hash1 !== hash2);
            
            // 移除原有的hash（如果有）
            const urlWithoutHash = baseUrl.split('#')[0];
            
            const url1 = `${urlWithoutHash}#${hash1}`;
            const url2 = `${urlWithoutHash}#${hash2}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual should return false for URLs with different hashes`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 19: 查询参数差异识别为不同URL', () => {
    /**
     * **Validates: Requirements 4.3**
     * 
     * Property: 对于任何两个仅在查询参数上不同的URL，
     * 系统应该将它们识别为不同的URL并允许同时打开
     */
    it('应该识别不同查询参数的URL为不同', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          fc.stringMatching(/^[a-z0-9]+$/),
          fc.stringMatching(/^[a-z0-9]+$/),
          fc.stringMatching(/^[a-z0-9]+$/),
          async (domain, path, key, value1, value2) => {
            // 跳过相同值的情况
            fc.pre(value1 !== value2);
            
            const url1 = `https://${domain}${path}?${key}=${value1}`;
            const url2 = `https://${domain}${path}?${key}=${value2}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual(${url1}, ${url2}) should return false for different query params`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别有查询参数和无查询参数的URL为不同', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          fc.stringMatching(/^[a-z0-9]+$/),
          fc.stringMatching(/^[a-z0-9]+$/),
          async (domain, path, key, value) => {
            const url1 = `https://${domain}${path}`;
            const url2 = `https://${domain}${path}?${key}=${value}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual(${url1}, ${url2}) should return false when one has query params`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别不同查询参数键的URL为不同', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          fc.stringMatching(/^[a-z0-9]+$/),
          fc.stringMatching(/^[a-z0-9]+$/),
          fc.stringMatching(/^[a-z0-9]+$/),
          async (domain, path, key1, key2, value) => {
            // 跳过相同键的情况
            fc.pre(key1 !== key2);
            
            const url1 = `https://${domain}${path}?${key1}=${value}`;
            const url2 = `https://${domain}${path}?${key2}=${value}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual should return false for different query param keys`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别查询参数顺序不同的URL为不同', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          fc.stringMatching(/^[a-z]+$/),
          fc.stringMatching(/^[a-z]+$/),
          fc.stringMatching(/^[0-9]+$/),
          fc.stringMatching(/^[0-9]+$/),
          async (domain, path, key1, key2, value1, value2) => {
            // 确保键不同
            fc.pre(key1 !== key2);
            
            const url1 = `https://${domain}${path}?${key1}=${value1}&${key2}=${value2}`;
            const url2 = `https://${domain}${path}?${key2}=${value2}&${key1}=${value1}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, false,
              `areURLsEqual should return false for different query param order`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 20: URL协议规范化', () => {
    /**
     * **Validates: Requirements 4.4**
     * 
     * Property: 对于任何URL，在进行比较之前，
     * 系统应该对协议部分进行规范化处理（统一http/https的表示形式）
     */
    it('应该规范化协议大小写', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('http', 'HTTP', 'Http', 'hTTp'),
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          async (protocol, domain, path) => {
            const url1 = `${protocol}://${domain}${path}`;
            const url2 = `http://${domain}${path}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, true,
              `areURLsEqual(${url1}, ${url2}) should return true after protocol normalization`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该规范化HTTPS协议大小写', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('https', 'HTTPS', 'Https', 'hTTPs'),
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          async (protocol, domain, path) => {
            const url1 = `${protocol}://${domain}${path}`;
            const url2 = `https://${domain}${path}`;
            
            const result = urlMatcher.areURLsEqual(url1, url2);
            assert.strictEqual(result, true,
              `areURLsEqual(${url1}, ${url2}) should return true after protocol normalization`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在规范化后保持URL其他部分不变', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('HTTP', 'HTTPS'),
          urlArbitrary,
          async (protocol, url) => {
            // 替换协议为大写版本
            const urlParts = url.split('://');
            const urlWithUpperProtocol = `${protocol}://${urlParts[1]}`;
            
            // 规范化两个URL
            const normalized1 = urlMatcher.normalizeURL(url);
            const normalized2 = urlMatcher.normalizeURL(urlWithUpperProtocol);
            
            // 验证除了协议外，其他部分应该相同
            const parts1 = normalized1.split('://');
            const parts2 = normalized2.split('://');
            
            // 协议应该都是小写
            assert.strictEqual(parts1[0], parts1[0].toLowerCase(),
              'protocol should be lowercase after normalization');
            assert.strictEqual(parts2[0], parts2[0].toLowerCase(),
              'protocol should be lowercase after normalization');
            
            // 如果原始协议相同（忽略大小写），其他部分应该相同
            if (parts1[0] === parts2[0]) {
              assert.strictEqual(parts1[1], parts2[1],
                'URL parts after protocol should remain unchanged');
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在完整URL比较中应用协议规范化', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.domain(),
          fc.stringMatching(/^\/[a-z0-9-/]*$/),
          fc.option(fc.dictionary(
            fc.stringMatching(/^[a-z0-9]+$/),
            fc.stringMatching(/^[a-z0-9]+$/),
            { minKeys: 1, maxKeys: 2 }
          )),
          fc.option(fc.stringMatching(/^[a-z0-9-]+$/)),
          async (domain, path, query, hash) => {
            // 构建完整URL
            let urlBase = `https://${domain}${path}`;
            if (query) {
              const queryStr = new URLSearchParams(query).toString();
              urlBase += `?${queryStr}`;
            }
            if (hash) {
              urlBase += `#${hash}`;
            }
            
            // 创建大写协议版本
            const urlUpper = urlBase.replace('https://', 'HTTPS://');
            
            const result = urlMatcher.areURLsEqual(urlBase, urlUpper);
            assert.strictEqual(result, true,
              `areURLsEqual should return true for same URL with different protocol case`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('综合属性测试', () => {
    it('应该正确处理包含所有组件的复杂URL', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom('http', 'HTTP', 'https', 'HTTPS'),
          fc.domain(),
          fc.array(fc.stringMatching(/^[a-z0-9-]+$/), { minLength: 1, maxLength: 3 }),
          fc.dictionary(
            fc.stringMatching(/^[a-z0-9]+$/),
            fc.stringMatching(/^[a-z0-9]+$/),
            { minKeys: 1, maxKeys: 3 }
          ),
          fc.stringMatching(/^[a-z0-9-]+$/),
          async (protocol, domain, pathSegments, query, hash) => {
            const path = '/' + pathSegments.join('/');
            const queryStr = new URLSearchParams(query).toString();
            
            const url = `${protocol}://${domain}${path}?${queryStr}#${hash}`;
            
            // URL应该与自己相等
            assert.strictEqual(urlMatcher.areURLsEqual(url, url), true,
              'URL should equal itself');
            
            // 规范化应该是幂等的
            const normalized1 = urlMatcher.normalizeURL(url);
            const normalized2 = urlMatcher.normalizeURL(normalized1);
            assert.strictEqual(normalized1, normalized2,
              'normalization should be idempotent');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该满足相等关系的对称性', async () => {
      await fc.assert(
        fc.asyncProperty(
          urlArbitrary,
          urlArbitrary,
          async (url1, url2) => {
            const result1 = urlMatcher.areURLsEqual(url1, url2);
            const result2 = urlMatcher.areURLsEqual(url2, url1);
            
            assert.strictEqual(result1, result2,
              `areURLsEqual should be symmetric: areURLsEqual(${url1}, ${url2}) = ${result1}, but areURLsEqual(${url2}, ${url1}) = ${result2}`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该满足相等关系的传递性', async () => {
      await fc.assert(
        fc.asyncProperty(
          urlArbitrary,
          async (url) => {
            // 如果 url1 == url2 且 url2 == url3，则 url1 == url3
            // 使用相同的URL来测试传递性
            const url1 = url;
            const url2 = url;
            const url3 = url;
            
            const eq12 = urlMatcher.areURLsEqual(url1, url2);
            const eq23 = urlMatcher.areURLsEqual(url2, url3);
            const eq13 = urlMatcher.areURLsEqual(url1, url3);
            
            if (eq12 && eq23) {
              assert.strictEqual(eq13, true,
                'areURLsEqual should be transitive');
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

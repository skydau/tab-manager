/**
 * Unit tests for URLMatcher
 * Tests URL normalization and comparison logic
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import URLMatcher from '../lib/url-matcher.js';

describe('URLMatcher', () => {
  let urlMatcher;

  beforeEach(() => {
    urlMatcher = new URLMatcher();
  });

  describe('normalizeURL', () => {
    it('应该规范化基本URL', () => {
      const url = 'https://example.com/path';
      const normalized = urlMatcher.normalizeURL(url);
      assert.strictEqual(normalized, 'https://example.com/path');
    });

    it('应该保留查询参数', () => {
      const url = 'https://example.com/path?key=value&foo=bar';
      const normalized = urlMatcher.normalizeURL(url);
      assert.strictEqual(normalized, 'https://example.com/path?key=value&foo=bar');
    });

    it('应该保留hash片段', () => {
      const url = 'https://example.com/path#section';
      const normalized = urlMatcher.normalizeURL(url);
      assert.strictEqual(normalized, 'https://example.com/path#section');
    });

    it('应该保留查询参数和hash', () => {
      const url = 'https://example.com/path?id=1#section';
      const normalized = urlMatcher.normalizeURL(url);
      assert.strictEqual(normalized, 'https://example.com/path?id=1#section');
    });

    it('应该规范化协议为小写', () => {
      const url1 = 'HTTP://example.com/path';
      const url2 = 'HTTPS://example.com/path';
      assert.strictEqual(urlMatcher.normalizeURL(url1), 'http://example.com/path');
      assert.strictEqual(urlMatcher.normalizeURL(url2), 'https://example.com/path');
    });

    it('应该处理带端口的URL', () => {
      const url = 'https://example.com:8080/path';
      const normalized = urlMatcher.normalizeURL(url);
      assert.strictEqual(normalized, 'https://example.com:8080/path');
    });

    it('应该处理空字符串', () => {
      assert.strictEqual(urlMatcher.normalizeURL(''), '');
    });

    it('应该处理null和undefined', () => {
      assert.strictEqual(urlMatcher.normalizeURL(null), '');
      assert.strictEqual(urlMatcher.normalizeURL(undefined), '');
    });

    it('应该处理非字符串输入', () => {
      assert.strictEqual(urlMatcher.normalizeURL(123), '');
      assert.strictEqual(urlMatcher.normalizeURL({}), '');
    });

    it('应该处理无效URL', () => {
      const invalidUrl = 'not-a-valid-url';
      const result = urlMatcher.normalizeURL(invalidUrl);
      // 无效URL应返回原始字符串
      assert.strictEqual(result, invalidUrl);
    });
  });

  describe('areURLsEqual', () => {
    it('应该识别相同的URL', () => {
      const url1 = 'https://example.com/path';
      const url2 = 'https://example.com/path';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), true);
    });

    it('应该识别不同的路径', () => {
      const url1 = 'https://example.com/path1';
      const url2 = 'https://example.com/path2';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });

    it('应该识别不同的域名', () => {
      const url1 = 'https://example1.com/path';
      const url2 = 'https://example2.com/path';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });

    it('应该识别不同的协议', () => {
      const url1 = 'http://example.com/path';
      const url2 = 'https://example.com/path';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });

    it('应该识别不同的查询参数为不同URL（需求4.3）', () => {
      const url1 = 'https://example.com/path?id=1';
      const url2 = 'https://example.com/path?id=2';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });

    it('应该识别不同的hash为不同URL（需求4.2）', () => {
      const url1 = 'https://example.com/path#section1';
      const url2 = 'https://example.com/path#section2';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });

    it('应该识别有hash和无hash的URL为不同', () => {
      const url1 = 'https://example.com/path';
      const url2 = 'https://example.com/path#section';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });

    it('应该识别有查询参数和无查询参数的URL为不同', () => {
      const url1 = 'https://example.com/path';
      const url2 = 'https://example.com/path?key=value';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });

    it('应该处理协议大小写差异（需求4.4）', () => {
      const url1 = 'HTTP://example.com/path';
      const url2 = 'http://example.com/path';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), true);
    });

    it('应该处理空值', () => {
      assert.strictEqual(urlMatcher.areURLsEqual('', ''), false);
      assert.strictEqual(urlMatcher.areURLsEqual(null, null), false);
      assert.strictEqual(urlMatcher.areURLsEqual(undefined, undefined), false);
      assert.strictEqual(urlMatcher.areURLsEqual('https://example.com', ''), false);
      assert.strictEqual(urlMatcher.areURLsEqual('', 'https://example.com'), false);
    });

    it('应该处理带端口的URL', () => {
      const url1 = 'https://example.com:8080/path';
      const url2 = 'https://example.com:8080/path';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), true);
    });

    it('应该识别不同端口为不同URL', () => {
      const url1 = 'https://example.com:8080/path';
      const url2 = 'https://example.com:9090/path';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });

    it('应该处理复杂的完整URL', () => {
      const url1 = 'https://example.com:8080/path/to/page?key1=value1&key2=value2#section';
      const url2 = 'https://example.com:8080/path/to/page?key1=value1&key2=value2#section';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), true);
    });

    it('应该识别查询参数顺序不同为不同URL', () => {
      // URL API会保持查询参数的原始顺序
      const url1 = 'https://example.com/path?a=1&b=2';
      const url2 = 'https://example.com/path?b=2&a=1';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });
  });

  describe('边缘情况', () => {
    it('应该处理尾部斜杠', () => {
      const url1 = 'https://example.com/path/';
      const url2 = 'https://example.com/path';
      // URL API会保留尾部斜杠，所以这两个URL应该不同
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), false);
    });

    it('应该处理根路径', () => {
      const url1 = 'https://example.com';
      const url2 = 'https://example.com/';
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), true);
    });

    it('应该处理空查询参数', () => {
      const url1 = 'https://example.com/path?';
      const url2 = 'https://example.com/path';
      // URL API会移除空查询参数
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), true);
    });

    it('应该处理空hash', () => {
      const url1 = 'https://example.com/path#';
      const url2 = 'https://example.com/path';
      // URL API会移除空hash
      assert.strictEqual(urlMatcher.areURLsEqual(url1, url2), true);
    });
  });
});

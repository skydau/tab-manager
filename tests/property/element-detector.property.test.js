/**
 * Property-Based Tests for InteractiveElementDetector
 * 
 * Tests correctness properties using fast-check library
 * Each test runs at least 100 iterations with random inputs
 * 
 * Properties tested:
 * - Property 4: 交互元素双击不触发关闭
 * - Property 5: 交互元素识别完整性
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import fc from 'fast-check';
import { JSDOM } from 'jsdom';
import InteractiveElementDetector from '../../lib/element-detector.js';

// Verify the import
if (!InteractiveElementDetector || typeof InteractiveElementDetector.isInteractive !== 'function') {
  throw new Error('Failed to import InteractiveElementDetector correctly');
}

// Setup DOM environment for each test
function createDOMEnvironment() {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  global.document = dom.window.document;
  global.Element = dom.window.Element;
  global.HTMLElement = dom.window.HTMLElement;
  return dom;
}

// Custom arbitraries for generating HTML elements
const interactiveTagArbitrary = fc.constantFrom('a', 'button', 'input', 'textarea', 'select');
const nonInteractiveTagArbitrary = fc.constantFrom('div', 'span', 'p', 'h1', 'h2', 'section', 'article', 'main', 'header', 'footer');

describe('InteractiveElementDetector Property-Based Tests', () => {
  // Create a fresh DOM environment before each test
  beforeEach(() => {
    createDOMEnvironment();
  });

  describe('Feature: chrome-tab-manager, Property 4: 交互元素双击不触发关闭', () => {
    /**
     * **Validates: Requirements 1.2**
     * 
     * Property: 对于任何交互元素（链接、按钮、输入框、可编辑区域、选择框），
     * 当用户在Active_Zone内双击该元素时，系统应该不触发标签页关闭操作
     */
    it('应该识别所有交互标签元素', () => {
      fc.assert(
        fc.property(
          interactiveTagArbitrary,
          (tagName) => {
            const element = document.createElement(tagName);
            document.body.appendChild(element);
            
            const result = InteractiveElementDetector.isInteractive(element);
            
            assert.strictEqual(result, true,
              `Element <${tagName}> should be detected as interactive`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别具有contenteditable属性的元素', () => {
      fc.assert(
        fc.property(
          nonInteractiveTagArbitrary,
          fc.boolean(),
          (tagName, contentEditableValue) => {
            const element = document.createElement(tagName);
            
            if (contentEditableValue) {
              element.contentEditable = 'true';
            }
            
            document.body.appendChild(element);
            
            const result = InteractiveElementDetector.isInteractive(element);
            
            if (contentEditableValue) {
              assert.strictEqual(result, true,
                `Element <${tagName}> with contenteditable should be detected as interactive`);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别嵌套在交互元素内的非交互元素', () => {
      fc.assert(
        fc.property(
          interactiveTagArbitrary,
          nonInteractiveTagArbitrary,
          (parentTag, childTag) => {
            const parent = document.createElement(parentTag);
            const child = document.createElement(childTag);
            
            parent.appendChild(child);
            document.body.appendChild(parent);
            
            const result = InteractiveElementDetector.isInteractive(child);
            
            assert.strictEqual(result, true,
              `Child <${childTag}> inside <${parentTag}> should be detected as interactive`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别多层嵌套中的交互元素', () => {
      fc.assert(
        fc.property(
          interactiveTagArbitrary,
          fc.array(nonInteractiveTagArbitrary, { minLength: 1, maxLength: 5 }),
          (interactiveTag, wrapperTags) => {
            // 创建交互元素
            const interactiveElement = document.createElement(interactiveTag);
            
            // 用多层非交互元素包裹
            let current = interactiveElement;
            wrapperTags.forEach(wrapperTag => {
              const wrapper = document.createElement(wrapperTag);
              wrapper.appendChild(current);
              current = wrapper;
            });
            
            document.body.appendChild(current);
            
            // 测试最内层的交互元素
            const result = InteractiveElementDetector.isInteractive(interactiveElement);
            
            assert.strictEqual(result, true,
              `Interactive element <${interactiveTag}> wrapped in ${wrapperTags.length} layers should be detected`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别深层嵌套在交互元素内的子元素', () => {
      fc.assert(
        fc.property(
          interactiveTagArbitrary,
          fc.array(nonInteractiveTagArbitrary, { minLength: 1, maxLength: 5 }),
          (parentTag, childTags) => {
            // 创建交互父元素
            const parent = document.createElement(parentTag);
            document.body.appendChild(parent);
            
            // 创建多层嵌套的子元素
            let current = parent;
            childTags.forEach(childTag => {
              const child = document.createElement(childTag);
              current.appendChild(child);
              current = child;
            });
            
            // 测试最深层的子元素
            const result = InteractiveElementDetector.isInteractive(current);
            
            assert.strictEqual(result, true,
              `Deep child nested in <${parentTag}> should be detected as interactive`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Feature: chrome-tab-manager, Property 5: 交互元素识别完整性', () => {
    /**
     * **Validates: Requirements 1.3**
     * 
     * Property: 对于任何以下类型的HTML元素：a标签、button标签、input标签、textarea标签、
     * select标签、或具有contenteditable属性的元素，系统应该将其识别为交互元素
     */
    it('应该识别所有指定的交互标签类型', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('a', 'button', 'input', 'textarea', 'select'),
          (tagName) => {
            const element = document.createElement(tagName);
            document.body.appendChild(element);
            
            const result = InteractiveElementDetector.isInteractive(element);
            
            assert.strictEqual(result, true,
              `Element <${tagName}> must be recognized as interactive per requirement 1.3`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该识别任何具有contenteditable属性的元素', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('div', 'span', 'p', 'section', 'article', 'h1', 'h2', 'h3', 'li', 'td'),
          (tagName) => {
            const element = document.createElement(tagName);
            element.contentEditable = 'true';
            document.body.appendChild(element);
            
            const result = InteractiveElementDetector.isInteractive(element);
            
            assert.strictEqual(result, true,
              `Element <${tagName}> with contenteditable must be recognized as interactive per requirement 1.3`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该不将非交互元素识别为交互元素', () => {
      fc.assert(
        fc.property(
          nonInteractiveTagArbitrary,
          (tagName) => {
            const element = document.createElement(tagName);
            document.body.appendChild(element);
            
            const result = InteractiveElementDetector.isInteractive(element);
            
            assert.strictEqual(result, false,
              `Element <${tagName}> without interactive properties should not be detected as interactive`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该正确区分交互和非交互元素', () => {
      fc.assert(
        fc.property(
          fc.oneof(interactiveTagArbitrary, nonInteractiveTagArbitrary),
          fc.boolean(),
          (tagName, makeContentEditable) => {
            const element = document.createElement(tagName);
            
            if (makeContentEditable) {
              element.contentEditable = 'true';
            }
            
            document.body.appendChild(element);
            
            const result = InteractiveElementDetector.isInteractive(element);
            
            const isInteractiveTag = ['a', 'button', 'input', 'textarea', 'select'].includes(tagName);
            const shouldBeInteractive = isInteractiveTag || makeContentEditable;
            
            assert.strictEqual(result, shouldBeInteractive,
              `Element <${tagName}> ${makeContentEditable ? 'with' : 'without'} contenteditable: ` +
              `expected ${shouldBeInteractive}, got ${result}`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在INTERACTIVE_TAGS列表中包含所有必需的标签', () => {
      const requiredTags = ['a', 'button', 'input', 'textarea', 'select'];
      
      requiredTags.forEach(tag => {
        assert.ok(
          InteractiveElementDetector.INTERACTIVE_TAGS.includes(tag),
          `INTERACTIVE_TAGS must include '${tag}' per requirement 1.3`
        );
      });
    });

    it('应该处理null和undefined元素', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(null, undefined),
          (invalidElement) => {
            const result = InteractiveElementDetector.isInteractive(invalidElement);
            
            assert.strictEqual(result, false,
              `isInteractive(${invalidElement}) should return false`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该处理没有tagName属性的对象', () => {
      fc.assert(
        fc.property(
          fc.record({
            someProperty: fc.string(),
            anotherProperty: fc.integer()
          }),
          (invalidElement) => {
            const result = InteractiveElementDetector.isInteractive(invalidElement);
            
            assert.strictEqual(result, false,
              'isInteractive should return false for objects without tagName');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该正确检测父元素链中的交互元素', () => {
      fc.assert(
        fc.property(
          fc.array(nonInteractiveTagArbitrary, { minLength: 0, maxLength: 3 }),
          interactiveTagArbitrary,
          fc.array(nonInteractiveTagArbitrary, { minLength: 1, maxLength: 3 }),
          (beforeTags, interactiveTag, afterTags) => {
            // 构建元素链: body -> beforeTags -> interactiveTag -> afterTags -> target
            let current = document.body;
            
            // 添加前置非交互元素
            beforeTags.forEach(tag => {
              const elem = document.createElement(tag);
              current.appendChild(elem);
              current = elem;
            });
            
            // 添加交互元素
            const interactiveElem = document.createElement(interactiveTag);
            current.appendChild(interactiveElem);
            current = interactiveElem;
            
            // 添加后置非交互元素
            afterTags.forEach(tag => {
              const elem = document.createElement(tag);
              current.appendChild(elem);
              current = elem;
            });
            
            // 测试最深层的元素
            const result = InteractiveElementDetector.isInteractive(current);
            
            assert.strictEqual(result, true,
              `Element nested inside <${interactiveTag}> should be detected as interactive`);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('应该在没有交互父元素时返回false', () => {
      fc.assert(
        fc.property(
          fc.array(nonInteractiveTagArbitrary, { minLength: 1, maxLength: 5 }),
          (tags) => {
            // 创建纯非交互元素链
            let current = document.body;
            tags.forEach(tag => {
              const elem = document.createElement(tag);
              current.appendChild(elem);
              current = elem;
            });
            
            const result = InteractiveElementDetector.isInteractive(current);
            
            assert.strictEqual(result, false,
              `Chain of non-interactive elements should not be detected as interactive`);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});

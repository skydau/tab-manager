/**
 * Property-Based Tests for ErrorHandler
 * 
 * Tests correctness properties using fast-check library
 * Each test runs at least 100 iterations with random inputs
 * 
 * Properties tested:
 * - Property 21: 操作失败时的降级处理
 * - Property 22: 错误日志记录
 * - Property 23: 非关键错误静默处理
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert';
import fc from 'fast-check';
import ErrorHandler from '../../lib/error-handler.js';

describe('ErrorHandler Property-Based Tests', () => {
  let originalConsoleError;
  let consoleErrorCalls;

  beforeEach(() => {
    // Mock console.error to capture error logs
    consoleErrorCalls = [];
    originalConsoleError = console.error;
    console.error = mock.fn((...args) => {
      consoleErrorCalls.push(args);
    });
  });

  // Restore console.error after each test
  const afterEach = () => {
    console.error = originalConsoleError;
  };

  describe('Feature: chrome-tab-manager, Property 21: 操作失败时的降级处理', () => {
    /**
     * **Validates: Requirements 6.2, 6.3**
     * 
     * Property: 对于任何URL检查或标签页激活操作失败的情况，
     * 系统应该降级到允许打开新标签页，而不是阻止用户操作
     */
    it('应该在URL检查失败时降级到允许打开新标签页', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            error: fc.oneof(
              fc.constant(new Error('Network timeout')),
              fc.constant(new Error('API unavailable')),
              fc.constant(new Error('Query failed')),
              fc.constant(new Error('Unknown error'))
            ),
            url: fc.webUrl()
          }),
          async ({ error, url }) => {
            const errorHandler = new ErrorHandler();
            
            const result = errorHandler.handleURLCheckError(error, url);
            
            // 验证降级策略：不阻止操作
            assert.strictEqual(result.shouldBlock, false,
              'handleURLCheckError should return shouldBlock: false for graceful degradation');
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该在标签激活失败时降级到允许打开新标签页', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            error: fc.oneof(
              fc.constant(new Error('Tab not found')),
              fc.constant(new Error('Window closed')),
              fc.constant(new Error('Activation failed')),
              fc.constant(new Error('Permission denied'))
            ),
            tabId: fc.integer({ min: 1, max: 10000 })
          }),
          async ({ error, tabId }) => {
            const errorHandler = new ErrorHandler();
            
            const result = errorHandler.handleActivationError(error, tabId);
            
            // 验证降级策略：不阻止操作
            assert.strictEqual(result.shouldBlock, false,
              'handleActivationError should return shouldBlock: false for graceful degradation');
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该在标签关闭失败时允许继续其他操作', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            error: fc.oneof(
              fc.constant(new Error('Tab already closed')),
              fc.constant(new Error('Invalid tab ID')),
              fc.constant(new Error('Close operation failed')),
              fc.constant(new Error('Extension context invalidated'))
            ),
            tabId: fc.integer({ min: 1, max: 10000 })
          }),
          async ({ error, tabId }) => {
            const errorHandler = new ErrorHandler();
            
            const result = errorHandler.handleCloseError(error, tabId);
            
            // 验证降级策略：允许继续操作
            assert.strictEqual(result.shouldContinue, true,
              'handleCloseError should return shouldContinue: true for graceful degradation');
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该对所有非关键错误类型都执行降级策略', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            errorMessage: fc.oneof(
              fc.constant('timeout'),
              fc.constant('not found'),
              fc.constant('unavailable'),
              fc.constant('failed'),
              fc.constant('invalid'),
              fc.constant('closed'),
              fc.constant('network error')
            ),
            operationType: fc.constantFrom('urlCheck', 'activation', 'close'),
            identifier: fc.oneof(
              fc.webUrl(),
              fc.integer({ min: 1, max: 10000 })
            )
          }),
          async ({ errorMessage, operationType, identifier }) => {
            const errorHandler = new ErrorHandler();
            const error = new Error(errorMessage);
            
            let result;
            if (operationType === 'urlCheck') {
              result = errorHandler.handleURLCheckError(error, identifier);
              assert.strictEqual(result.shouldBlock, false,
                `URL check error should not block: ${errorMessage}`);
            } else if (operationType === 'activation') {
              result = errorHandler.handleActivationError(error, identifier);
              assert.strictEqual(result.shouldBlock, false,
                `Activation error should not block: ${errorMessage}`);
            } else {
              result = errorHandler.handleCloseError(error, identifier);
              assert.strictEqual(result.shouldContinue, true,
                `Close error should allow continue: ${errorMessage}`);
            }
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });
  });

  describe('Feature: chrome-tab-manager, Property 22: 错误日志记录', () => {
    /**
     * **Validates: Requirements 6.1**
     * 
     * Property: 对于任何操作失败（关闭标签、URL检查、激活标签），
     * 系统应该将错误信息记录到控制台
     */
    it('应该在标签关闭失败时记录错误到控制台', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            errorMessage: fc.string({ minLength: 1, maxLength: 100 }),
            tabId: fc.integer({ min: 1, max: 10000 })
          }),
          async ({ errorMessage, tabId }) => {
            consoleErrorCalls = [];
            const errorHandler = new ErrorHandler();
            const error = new Error(errorMessage);
            
            errorHandler.handleCloseError(error, tabId);
            
            // 验证console.error被调用
            assert.ok(consoleErrorCalls.length > 0,
              'console.error should be called for close errors');
            
            // 验证错误信息包含tabId
            const loggedMessage = consoleErrorCalls[0].join(' ');
            assert.ok(loggedMessage.includes(String(tabId)),
              `error log should include tabId ${tabId}`);
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该在URL检查失败时记录错误到控制台', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            errorMessage: fc.string({ minLength: 1, maxLength: 100 }),
            url: fc.webUrl()
          }),
          async ({ errorMessage, url }) => {
            consoleErrorCalls = [];
            const errorHandler = new ErrorHandler();
            const error = new Error(errorMessage);
            
            errorHandler.handleURLCheckError(error, url);
            
            // 验证console.error被调用
            assert.ok(consoleErrorCalls.length > 0,
              'console.error should be called for URL check errors');
            
            // 验证错误信息包含URL
            const loggedMessage = consoleErrorCalls[0].join(' ');
            assert.ok(loggedMessage.includes(url),
              `error log should include URL ${url}`);
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该在标签激活失败时记录错误到控制台', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            errorMessage: fc.string({ minLength: 1, maxLength: 100 }),
            tabId: fc.integer({ min: 1, max: 10000 })
          }),
          async ({ errorMessage, tabId }) => {
            consoleErrorCalls = [];
            const errorHandler = new ErrorHandler();
            const error = new Error(errorMessage);
            
            errorHandler.handleActivationError(error, tabId);
            
            // 验证console.error被调用
            assert.ok(consoleErrorCalls.length > 0,
              'console.error should be called for activation errors');
            
            // 验证错误信息包含tabId
            const loggedMessage = consoleErrorCalls[0].join(' ');
            assert.ok(loggedMessage.includes(String(tabId)),
              `error log should include tabId ${tabId}`);
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该为所有错误类型记录完整的错误对象', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            errorMessage: fc.string({ minLength: 1, maxLength: 100 }),
            operationType: fc.constantFrom('urlCheck', 'activation', 'close'),
            identifier: fc.oneof(
              fc.webUrl(),
              fc.integer({ min: 1, max: 10000 })
            )
          }),
          async ({ errorMessage, operationType, identifier }) => {
            consoleErrorCalls = [];
            const errorHandler = new ErrorHandler();
            const error = new Error(errorMessage);
            
            if (operationType === 'urlCheck') {
              errorHandler.handleURLCheckError(error, identifier);
            } else if (operationType === 'activation') {
              errorHandler.handleActivationError(error, identifier);
            } else {
              errorHandler.handleCloseError(error, identifier);
            }
            
            // 验证console.error被调用
            assert.ok(consoleErrorCalls.length > 0,
              `console.error should be called for ${operationType} errors`);
            
            // 验证错误对象被记录
            const hasErrorObject = consoleErrorCalls[0].some(arg => 
              arg instanceof Error || (arg && arg.message === errorMessage)
            );
            assert.ok(hasErrorObject,
              'error object should be logged to console');
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该记录包含操作上下文的错误信息', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            error: fc.constant(new Error('Operation failed')),
            tabId: fc.integer({ min: 1, max: 10000 }),
            url: fc.webUrl()
          }),
          async ({ error, tabId, url }) => {
            const errorHandler = new ErrorHandler();
            
            // 测试关闭错误
            consoleErrorCalls = [];
            errorHandler.handleCloseError(error, tabId);
            assert.ok(consoleErrorCalls[0].join(' ').includes('close'),
              'close error log should include operation context');
            
            // 测试URL检查错误
            consoleErrorCalls = [];
            errorHandler.handleURLCheckError(error, url);
            assert.ok(consoleErrorCalls[0].join(' ').toLowerCase().includes('url'),
              'URL check error log should include operation context');
            
            // 测试激活错误
            consoleErrorCalls = [];
            errorHandler.handleActivationError(error, tabId);
            assert.ok(consoleErrorCalls[0].join(' ').includes('activate'),
              'activation error log should include operation context');
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });
  });

  describe('Feature: chrome-tab-manager, Property 23: 非关键错误静默处理', () => {
    /**
     * **Validates: Requirements 6.4**
     * 
     * Property: 对于任何非关键性错误，系统应该不向用户显示错误提示UI
     */
    it('应该正确识别非关键性错误', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            fc.constant(new Error('timeout')),
            fc.constant(new Error('not found')),
            fc.constant(new Error('failed to close')),
            fc.constant(new Error('network error')),
            fc.constant(new Error('invalid tab')),
            fc.constant(new Error('operation failed'))
          ),
          async (error) => {
            const errorHandler = new ErrorHandler();
            
            const isCritical = errorHandler.isCriticalError(error);
            
            // 验证这些错误不被识别为关键性错误
            assert.strictEqual(isCritical, false,
              `Error "${error.message}" should not be critical`);
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该正确识别关键性错误', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            fc.constant(new Error('permission denied')),
            fc.constant(new Error('Permission error')),
            fc.constant(new Error('initialization failed')),
            fc.constant(new Error('Initialization error')),
            fc.constant(new Error('unauthorized access')),
            fc.constant(new Error('PERMISSION_DENIED'))
          ),
          async (error) => {
            const errorHandler = new ErrorHandler();
            
            const isCritical = errorHandler.isCriticalError(error);
            
            // 验证这些错误被识别为关键性错误
            assert.strictEqual(isCritical, true,
              `Error "${error.message}" should be critical`);
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该对非关键错误不返回需要用户通知的标志', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            errorMessage: fc.oneof(
              fc.constant('timeout'),
              fc.constant('not found'),
              fc.constant('failed'),
              fc.constant('unavailable'),
              fc.constant('network error')
            ),
            operationType: fc.constantFrom('urlCheck', 'activation', 'close'),
            identifier: fc.oneof(
              fc.webUrl(),
              fc.integer({ min: 1, max: 10000 })
            )
          }),
          async ({ errorMessage, operationType, identifier }) => {
            const errorHandler = new ErrorHandler();
            const error = new Error(errorMessage);
            
            // 验证错误不是关键性的
            assert.strictEqual(errorHandler.isCriticalError(error), false,
              'error should not be critical');
            
            // 验证处理结果不包含用户通知标志
            let result;
            if (operationType === 'urlCheck') {
              result = errorHandler.handleURLCheckError(error, identifier);
            } else if (operationType === 'activation') {
              result = errorHandler.handleActivationError(error, identifier);
            } else {
              result = errorHandler.handleCloseError(error, identifier);
            }
            
            // 验证结果对象不包含showUserNotification标志
            assert.ok(!result.showUserNotification,
              'non-critical errors should not trigger user notifications');
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该处理边缘情况的错误对象', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            fc.constant(null),
            fc.constant(undefined),
            fc.constant({}),
            fc.constant({ message: '' }),
            fc.constant({ message: null }),
            fc.constant(new Error(''))
          ),
          async (error) => {
            const errorHandler = new ErrorHandler();
            
            // 验证不会抛出异常
            let didThrow = false;
            try {
              const isCritical = errorHandler.isCriticalError(error);
              // 边缘情况应该被视为非关键错误
              assert.strictEqual(isCritical, false,
                'edge case errors should not be critical');
            } catch (e) {
              didThrow = true;
            }
            
            assert.strictEqual(didThrow, false,
              'isCriticalError should handle edge cases without throwing');
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该对大小写不敏感地识别关键错误关键词', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.record({
            keyword: fc.constantFrom('permission', 'Permission', 'PERMISSION', 'PerMisSion'),
            prefix: fc.constantFrom('', 'Error: ', 'Failed: '),
            suffix: fc.constantFrom('', ' denied', ' error', ' failed')
          }),
          async ({ keyword, prefix, suffix }) => {
            const errorHandler = new ErrorHandler();
            const errorMessage = `${prefix}${keyword}${suffix}`;
            const error = new Error(errorMessage);
            
            const isCritical = errorHandler.isCriticalError(error);
            
            // 验证不同大小写的关键词都被识别
            assert.strictEqual(isCritical, true,
              `Error "${errorMessage}" should be recognized as critical regardless of case`);
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });

    it('应该静默处理所有非关键错误而不影响用户体验', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.record({
              errorMessage: fc.oneof(
                fc.constant('timeout'),
                fc.constant('not found'),
                fc.constant('failed')
              ),
              operationType: fc.constantFrom('urlCheck', 'activation', 'close')
            }),
            { minLength: 1, maxLength: 10 }
          ),
          async (errorSequence) => {
            const errorHandler = new ErrorHandler();
            
            // 处理一系列非关键错误
            for (const { errorMessage, operationType } of errorSequence) {
              const error = new Error(errorMessage);
              
              // 验证错误不是关键性的
              assert.strictEqual(errorHandler.isCriticalError(error), false,
                'all errors in sequence should be non-critical');
              
              // 验证错误被静默处理（允许操作继续）
              let result;
              if (operationType === 'urlCheck') {
                result = errorHandler.handleURLCheckError(error, 'http://example.com');
                assert.strictEqual(result.shouldBlock, false,
                  'URL check should not block on non-critical error');
              } else if (operationType === 'activation') {
                result = errorHandler.handleActivationError(error, 123);
                assert.strictEqual(result.shouldBlock, false,
                  'activation should not block on non-critical error');
              } else {
                result = errorHandler.handleCloseError(error, 123);
                assert.strictEqual(result.shouldContinue, true,
                  'close should allow continue on non-critical error');
              }
            }
          }
        ),
        { numRuns: 100 }
      );
      
      afterEach();
    });
  });
});

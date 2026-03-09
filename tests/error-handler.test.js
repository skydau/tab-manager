/**
 * Unit tests for ErrorHandler
 * Tests error handling, classification, and degradation strategies
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert';
import ErrorHandler from '../lib/error-handler.js';

describe('ErrorHandler', () => {
  let errorHandler;
  let consoleErrorMock;

  beforeEach(() => {
    errorHandler = new ErrorHandler();
    
    // Mock console.error to capture error logs
    consoleErrorMock = mock.fn();
    global.console.error = consoleErrorMock;
  });

  describe('handleCloseError', () => {
    it('应该记录标签关闭错误到控制台', () => {
      const error = new Error('Tab not found');
      const tabId = 123;
      
      errorHandler.handleCloseError(error, tabId);
      
      assert.strictEqual(consoleErrorMock.mock.calls.length, 1);
      assert.strictEqual(consoleErrorMock.mock.calls[0].arguments[0], 'Failed to close tab 123:');
      assert.strictEqual(consoleErrorMock.mock.calls[0].arguments[1], error);
    });

    it('应该返回shouldContinue为true以允许操作继续', () => {
      const error = new Error('Tab not found');
      const result = errorHandler.handleCloseError(error, 123);
      
      assert.deepStrictEqual(result, { shouldContinue: true });
    });

    it('应该处理不同的标签ID', () => {
      const error = new Error('Test error');
      
      errorHandler.handleCloseError(error, 456);
      assert.strictEqual(consoleErrorMock.mock.calls[0].arguments[0], 'Failed to close tab 456:');
      
      errorHandler.handleCloseError(error, 789);
      assert.strictEqual(consoleErrorMock.mock.calls[1].arguments[0], 'Failed to close tab 789:');
    });
  });

  describe('handleURLCheckError', () => {
    it('应该记录URL检查错误到控制台', () => {
      const error = new Error('Network timeout');
      const url = 'https://example.com';
      
      errorHandler.handleURLCheckError(error, url);
      
      assert.strictEqual(consoleErrorMock.mock.calls.length, 1);
      assert.strictEqual(consoleErrorMock.mock.calls[0].arguments[0], 'Failed to check URL https://example.com:');
      assert.strictEqual(consoleErrorMock.mock.calls[0].arguments[1], error);
    });

    it('应该返回shouldBlock为false以允许打开新标签页（降级策略）', () => {
      const error = new Error('Network timeout');
      const result = errorHandler.handleURLCheckError(error, 'https://example.com');
      
      assert.deepStrictEqual(result, { shouldBlock: false });
    });

    it('应该处理不同的URL', () => {
      const error = new Error('Test error');
      
      errorHandler.handleURLCheckError(error, 'https://test1.com');
      assert.strictEqual(consoleErrorMock.mock.calls[0].arguments[0], 'Failed to check URL https://test1.com:');
      
      errorHandler.handleURLCheckError(error, 'https://test2.com');
      assert.strictEqual(consoleErrorMock.mock.calls[1].arguments[0], 'Failed to check URL https://test2.com:');
    });
  });

  describe('handleActivationError', () => {
    it('应该记录标签激活错误到控制台', () => {
      const error = new Error('Tab already closed');
      const tabId = 456;
      
      errorHandler.handleActivationError(error, tabId);
      
      assert.strictEqual(consoleErrorMock.mock.calls.length, 1);
      assert.strictEqual(consoleErrorMock.mock.calls[0].arguments[0], 'Failed to activate tab 456:');
      assert.strictEqual(consoleErrorMock.mock.calls[0].arguments[1], error);
    });

    it('应该返回shouldBlock为false以允许打开新标签页（降级策略）', () => {
      const error = new Error('Tab already closed');
      const result = errorHandler.handleActivationError(error, 456);
      
      assert.deepStrictEqual(result, { shouldBlock: false });
    });

    it('应该处理不同的标签ID', () => {
      const error = new Error('Test error');
      
      errorHandler.handleActivationError(error, 111);
      assert.strictEqual(consoleErrorMock.mock.calls[0].arguments[0], 'Failed to activate tab 111:');
      
      errorHandler.handleActivationError(error, 222);
      assert.strictEqual(consoleErrorMock.mock.calls[1].arguments[0], 'Failed to activate tab 222:');
    });
  });

  describe('isCriticalError', () => {
    it('应该识别权限相关错误为关键性错误', () => {
      const error1 = new Error('Permission denied');
      const error2 = new Error('User denied permission');
      const error3 = new Error('PERMISSION_DENIED');
      
      assert.strictEqual(errorHandler.isCriticalError(error1), true);
      assert.strictEqual(errorHandler.isCriticalError(error2), true);
      assert.strictEqual(errorHandler.isCriticalError(error3), true);
    });

    it('应该识别初始化相关错误为关键性错误', () => {
      const error1 = new Error('Initialization failed');
      const error2 = new Error('Failed to initialize extension');
      const error3 = new Error('INITIALIZATION_ERROR');
      
      assert.strictEqual(errorHandler.isCriticalError(error1), true);
      assert.strictEqual(errorHandler.isCriticalError(error2), true);
      assert.strictEqual(errorHandler.isCriticalError(error3), true);
    });

    it('应该识别denied相关错误为关键性错误', () => {
      const error1 = new Error('Access denied');
      const error2 = new Error('Request was denied');
      
      assert.strictEqual(errorHandler.isCriticalError(error1), true);
      assert.strictEqual(errorHandler.isCriticalError(error2), true);
    });

    it('应该识别unauthorized相关错误为关键性错误', () => {
      const error1 = new Error('Unauthorized access');
      const error2 = new Error('User is unauthorized');
      
      assert.strictEqual(errorHandler.isCriticalError(error1), true);
      assert.strictEqual(errorHandler.isCriticalError(error2), true);
    });

    it('应该将普通错误识别为非关键性错误', () => {
      const error1 = new Error('Tab not found');
      const error2 = new Error('Network timeout');
      const error3 = new Error('Invalid URL');
      const error4 = new Error('Tab already closed');
      
      assert.strictEqual(errorHandler.isCriticalError(error1), false);
      assert.strictEqual(errorHandler.isCriticalError(error2), false);
      assert.strictEqual(errorHandler.isCriticalError(error3), false);
      assert.strictEqual(errorHandler.isCriticalError(error4), false);
    });

    it('应该处理null或undefined错误', () => {
      assert.strictEqual(errorHandler.isCriticalError(null), false);
      assert.strictEqual(errorHandler.isCriticalError(undefined), false);
    });

    it('应该处理没有message属性的错误对象', () => {
      const error = {};
      assert.strictEqual(errorHandler.isCriticalError(error), false);
    });

    it('应该进行大小写不敏感的匹配', () => {
      const error1 = new Error('PERMISSION DENIED');
      const error2 = new Error('Permission Denied');
      const error3 = new Error('permission denied');
      
      assert.strictEqual(errorHandler.isCriticalError(error1), true);
      assert.strictEqual(errorHandler.isCriticalError(error2), true);
      assert.strictEqual(errorHandler.isCriticalError(error3), true);
    });
  });

  describe('降级策略验证', () => {
    it('所有错误处理方法都应该实现降级策略', () => {
      const error = new Error('Test error');
      
      // handleCloseError允许操作继续
      const closeResult = errorHandler.handleCloseError(error, 123);
      assert.strictEqual(closeResult.shouldContinue, true);
      
      // handleURLCheckError允许打开新标签
      const urlResult = errorHandler.handleURLCheckError(error, 'https://example.com');
      assert.strictEqual(urlResult.shouldBlock, false);
      
      // handleActivationError允许打开新标签
      const activationResult = errorHandler.handleActivationError(error, 456);
      assert.strictEqual(activationResult.shouldBlock, false);
    });
  });

  describe('错误日志记录', () => {
    it('所有错误处理方法都应该记录错误到控制台', () => {
      const error = new Error('Test error');
      
      errorHandler.handleCloseError(error, 123);
      errorHandler.handleURLCheckError(error, 'https://example.com');
      errorHandler.handleActivationError(error, 456);
      
      // 应该有3次console.error调用
      assert.strictEqual(consoleErrorMock.mock.calls.length, 3);
    });
  });
});

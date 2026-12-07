/**
 * 验证与错误相关常量
 */

// ==================== 订单验证错误类型 ====================
export const ORDER_VERIFICATION_ERROR_TYPE = {
  CODE_NOT_RECOGNIZED: 'CODE_NOT_RECOGNIZED',
  CODE_ALREADY_REDEEMED: 'CODE_ALREADY_REDEEMED',
  ORDER_NOT_FOUND: 'ORDER_NOT_FOUND',
  ORDER_CANCELLED: 'ORDER_CANCELLED',
  ORDER_REFUNDED: 'ORDER_REFUNDED',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  NETWORK_ERROR: 'NETWORK_ERROR',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  SYSTEM_ERROR: 'SYSTEM_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
} as const;

// ==================== 可重试错误代码 ====================
export const RETRYABLE_ERROR_CODES = [
  'SessionExpired',
  'NetworkError',
  'TimeoutError',
  'ConnectionError',
  'TemporaryFailure',
] as const;

// ==================== 存储类型 ====================
export const STORAGE_TYPE = {
  STRING: 'string',
  NUMBER: 'number',
  BOOLEAN: 'boolean',
  ARRAY_BUFFER: 'arraybuffer',
  // object/数组经 JSON.stringify 存入 string 槽，读取时需 JSON.parse 还原
  OBJECT: 'object',
} as const;

// ==================== 类型导出 ====================
export type OrderVerificationErrorType =
  (typeof ORDER_VERIFICATION_ERROR_TYPE)[keyof typeof ORDER_VERIFICATION_ERROR_TYPE];
export type StorageType = (typeof STORAGE_TYPE)[keyof typeof STORAGE_TYPE];

/**
 * 存储系统统一类型定义
 * 为持久化存储和内存存储提供统一的接口和类型
 */
// 重新导出存储类型常量
import { STORAGE_TYPE, type StorageType } from "../../../constants/validation";

// 向后兼容：重新导出
export { STORAGE_TYPE, type StorageType };

// 统一的存储接口
export interface StorageInstance<T = unknown> {
  get: (key: string) => T | null;
  set: (key: string, value: T) => void;
  remove: (key: string) => void;
  has: (key: string) => boolean;
  clear: () => void;
  keys: () => string[];
  size: () => number;
}

// MMKV 支持的值类型
export type StorageValue = boolean | string | number | ArrayBuffer;

// 存储选项接口
export interface StorageOptions {
  persistent?: boolean;
  namespace?: string;
}

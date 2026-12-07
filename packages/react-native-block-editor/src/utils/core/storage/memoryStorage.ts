/**
 * 内存存储实现
 * 基于 Map 的纯内存存储，支持容量限制和事件通知
 */
import { logError } from '../../system/logger';
import createEmitter from '../eventEmitter';
import type { StorageInstance } from './types';

const LOG_TAG = 'MemoryStorage';

/**
 * 存储变更事件接口
 */
interface StorageChangeEvent {
  key: string;
}

/**
 * 存储系统事件类型
 */
interface StorageEvents {
  storage_change: StorageChangeEvent;
  [key: PropertyKey]: unknown;
}

// 在文件顶部创建全局共享的事件发射器实例
export const storageEmitter = createEmitter<StorageEvents>();

/**
 * 发送存储变更事件
 * @param key 存储键名
 */
const emitStorageChange = (key: string): void => {
  try {
    storageEmitter.emit('storage_change', { key });
  } catch (error) {
    logError(LOG_TAG, 'Error emitting storage change event:', error);
  }
};

/**
 * 创建内存存储实例
 * 每个实例拥有独立的 cache，互不干扰
 * @param maxSize 最大缓存项数量
 * @returns 内存存储实例
 */
export const createMemoryStorage = <T>(maxSize = 1000): StorageInstance<T> => {
  // 每个实例独立的 cache
  const cache = new Map<string, T>();

  const get = (key: string): T | null => {
    const value = cache.get(key);
    return value ?? null;
  };

  const set = (key: string, value: T): void => {
    // 如果达到最大容量，删除最旧的项（FIFO 策略）
    if (cache.size >= maxSize && !cache.has(key)) {
      const firstKey = cache.keys().next().value;
      if (firstKey) {
        cache.delete(firstKey);
      }
    }

    cache.set(key, value);

    // 发送存储变更事件
    emitStorageChange(key);
  };

  const remove = (key: string): void => {
    cache.delete(key);

    // 发送存储变更事件
    emitStorageChange(key);
  };

  return {
    get,
    set,
    has: (key: string) => cache.has(key),
    remove,
    clear: () => cache.clear(),
    keys: (): string[] => Array.from(cache.keys()),
    size: (): number => cache.size,
  };
};

// 导出默认的内存存储实例（与 persistentStorage 对应）
export const memoryStorage = createMemoryStorage();

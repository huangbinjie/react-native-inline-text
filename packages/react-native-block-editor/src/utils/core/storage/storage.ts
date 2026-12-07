/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Standalone RTE host implementation for storage.
 */
import { createMemoryStorage } from './memoryStorage';
import type { StorageInstance, StorageOptions } from './types';

const stores = new Map<string, StorageInstance>();
export function createStorage<T>({ namespace = '' }: StorageOptions = {}): StorageInstance<T> {
  let storage = stores.get(namespace);
  if (!storage) {
    storage = createMemoryStorage();
    stores.set(namespace, storage);
  }
  return storage as StorageInstance<T>;
}

/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Generate editor node and inline IDs using the existing wire formats.
 */
function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function generateId(): string {
  return Date.now().toString(36) + randomSuffix();
}

export function createPrefixedId(prefix: string): string {
  return `${prefix}-${randomSuffix()}`;
}

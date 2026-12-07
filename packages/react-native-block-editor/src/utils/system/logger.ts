/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Standalone RTE host implementation for logger.
 */
export function logDebug(tag: string, message: string, ...args: unknown[]) {
  if (__DEV__) console.debug(`[${tag}] ${message}`, ...args);
}

export function logWarn(tag: string, message: string, ...args: unknown[]) {
  if (__DEV__) console.warn(`[${tag}] ${message}`, ...args);
}

export function logError(tag: string, message: string, ..._args: unknown[]) {
  console.error(`[${tag}] ${message}`);
}

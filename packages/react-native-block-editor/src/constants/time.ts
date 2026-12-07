export const MS = 1;
export const SECOND_MS = 1000 * MS;
export const MINUTE_MS = 60 * SECOND_MS;
export const HOUR_MS = 60 * MINUTE_MS;

/** 蓝牙读卡器发现扫描的 JS 级硬超时（兜底，不依赖原生 SDK completion） */
export const BLUETOOTH_DISCOVERY_TIMEOUT_MS = 15 * SECOND_MS;

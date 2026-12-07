/**
 * insert-block/constants — 插入 block 类型定义与模板。
 */
// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type InsertBlockType = string;

export const DEFAULT_INSERT_GROUP = 'tools';

// Figma Pear Venue App `15992:17436`, `16048:82770`, `16239:23692`.
export const INSERT_GROUP_META = {
  event: { label: 'Event', order: 10 },
  cta: { label: 'CTA Elements', order: 20 },
  tools: { label: 'Tools', order: 30 },
} as const;

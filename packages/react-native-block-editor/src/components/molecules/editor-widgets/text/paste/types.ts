/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default node-set paste HTML adapter.
 */
/**
 * paste/types — paste HTML 解析器内部类型定义。
 */
import type { EditorTextHeadingTag } from "../types";

import type { EditorTextRun } from '../../../editor/edit/types';

// ---------------------------------------------------------------------------
// inline 装饰栈状态
// ---------------------------------------------------------------------------

/** inline 装饰栈状态，与 native HtmlParser 解析逻辑映射。 */
export type InlineStyleState = {
  boldDepth: number;
  colorStack: string[]; // 空 string 表示占位（栈平衡）；非空为具体颜色值
  italicDepth: number;
  linkStack: string[]; // href 栈
  spanStyleStack: Array<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    color: string | null;
  }>; // 追踪每个 <span> 带来的样式变化
  strikeDepth: number;
  underlineDepth: number;
};

// ---------------------------------------------------------------------------
// Token
// ---------------------------------------------------------------------------

/** token 化产物：HTML 标签 or 纯文本片段。 */
export type Token =
  | { kind: 'text'; raw: string }
  | { kind: 'tag'; raw: string; closing: boolean; name: string; attrs: string };

// ---------------------------------------------------------------------------
// TopLevelNode
// ---------------------------------------------------------------------------

/** 顶层节点（粘贴流被拆解后的语义元素）。 */
export type TopLevelNode =
  | { kind: 'image'; src: string; width?: number; height?: number }
  | { kind: 'video'; src: string; width?: number; height?: number }
  | {
      kind: 'text';
      runs: EditorTextRun[];
      heading: EditorTextHeadingTag | null;
      listLevel?: number;
      listType: 'bullet' | 'number' | null;
    };

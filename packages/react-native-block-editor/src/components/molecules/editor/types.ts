/**
 * editor/types — 富文本编辑器核心类型。
 *
 * 这些类型是编辑器和渲染器共享的数据模型基础，
 * 不属于任何特定模式（view/edit/serialization），因此定义在 editor 根层。
 *
 * Source-of-truth 在此文件，view/types 和 edit/types 通过 re-export 复用。
 */
import type { ReactNode } from 'react';
import type { TextStyle } from 'react-native';

import type { WidgetRegistry } from './core/registry/WidgetRegistry';

// ---------------------------------------------------------------------------
// Katana 富文本节点
// ---------------------------------------------------------------------------

export type RichTextNode = {
  action?: string | null;
  alt?: string | null;
  altText?: string | null;
  backgroundColor?: string | null;
  baseHeight?: number | string;
  baseWidth?: number | string;
  buttonType?: string | null;
  caption?: string | null;
  cellWidth?: string | null;
  children?: RichTextNode[];
  colSpan?: number;
  detail?: number;
  direction?: string | null;
  dividerColor?: string | null;
  disableWhenUnavailable?: boolean;
  eventId?: string | null;
  format?: number | string;
  formId?: string | null;
  headerState?: number;
  height?: number | string;
  href?: string | null;
  html?: string;
  id?: string | null;
  imageSrc?: string | null;
  indent?: number;
  isUnlinked?: boolean;
  key?: string | null;
  linkedColumns?: boolean;
  lockedColumnWidths?: boolean;
  loop?: boolean;
  mediaFit?: string | null;
  mediaType?: string | null;
  mode?: string;
  open?: boolean;
  position?: string | null;
  previewImage?: string | null;
  productId?: string | null;
  rel?: string | null;
  rowSpan?: number;
  showDivider?: boolean;
  srcId?: string | null;
  start?: number;
  src?: string | null;
  style?: string;
  tag?: string;
  target?: string | null;
  templateColumns?: string | null;
  text?: string;
  textFormat?: number | string;
  textStyle?: string;
  thumbnail?: string | null;
  title?: string | null;
  type?: string;
  unit?: string | null;
  url?: string | null;
  value?: number;
  variantId?: string | null;
  version?: number;
  width?: number | string;
  [key: string]: unknown;
};

export interface RichTextRootNode extends RichTextNode {
  children: RichTextNode[];
  type: 'root';
}

// ---------------------------------------------------------------------------
// 媒体
// ---------------------------------------------------------------------------

export interface ResolvedMediaData {
  altText: string;
  height?: number;
  mediaType: string;
  poster: string;
  title: string;
  uri: string;
  width?: number;
}

// ---------------------------------------------------------------------------
// 事件载荷
// ---------------------------------------------------------------------------

export interface RichTextLinkPayload {
  node?: RichTextNode;
  url: string;
}

export type RichTextLinkTarget = RichTextLinkPayload & { anchorId?: string };

export interface RichTextMediaPayload {
  media: ResolvedMediaData;
  node: RichTextNode;
}

// ---------------------------------------------------------------------------
// 内容解析结果
// ---------------------------------------------------------------------------

export type ParsedRichTextContent =
  | {
      kind: 'html';
      html: string;
    }
  | {
      kind: 'katana';
      root: RichTextRootNode;
    };

// ---------------------------------------------------------------------------
// 渲染上下文
// ---------------------------------------------------------------------------

export interface RichTextRenderContext {
  disableLinkNavigation?: boolean;
  defaultTextStyle?: TextStyle;
  inheritedTextColor?: TextStyle['color'];
  inheritedTextStyle?: TextStyle;
  defaultFontFamily?: string;
  inheritedFontFamily?: string;
  inheritedFontWeight?: import('react-native').TextStyle['fontWeight'];
  inheritedFontStyle?: import('react-native').TextStyle['fontStyle'];
  /** Internal renderer adapter; font readiness stays inside the font layer. */
  resolveFontFamily?: (
    family: string | undefined,
    style?: Pick<TextStyle, 'fontWeight' | 'fontStyle'>,
  ) => string | undefined;
  contentWidth: number;
  widgetRegistry: WidgetRegistry;
  /**
   * listitem 节点解析出的 paragraph-level 样式（主要承载 textAlign 字段）。
   *
   * 背景：listitem 的 align 写在外层 `extended-listitem.format`（Web Lexical
   * ElementFormat 约定），inner katana-paragraph 自身不带 textAlign。若让
   * listitem 内部 paragraph 直接走 `Paragraph`，inner 拿不到
   * listitem 的 textAlign，渲染时 align 永远是默认值。
   *
   * 这条 context 字段让 list 渲染时把 listitem 的 itemTextStyle 透传，
   * `Paragraph` 把它当作 paragraph style 之后 textAlign 的 fallback
   * 源，与 deserialization 的 align fallback 链等价。
   */
  listItemTextStyle?: TextStyle;
  /** 当前 paragraph/list item 传给 inline 子 Text 的最小行高。 */
  textLineHeight?: number;
  variableDefinitions?: Record<
    string,
    { defaultBold?: boolean; display: string }
  >;
  listDepth?: number;
  /** The link module can resolve a node to a document anchor for default navigation. */
  onLinkPress: (payload: RichTextLinkTarget) => void;
  onMediaPress: (payload: RichTextMediaPayload) => void;
}

// ---------------------------------------------------------------------------
// 渲染函数签名
// ---------------------------------------------------------------------------

export type RenderInlineNodes = (
  nodes: RichTextNode[] | undefined,
  keyPrefix: string,
  context: RichTextRenderContext,
) => ReactNode[];

export type RenderBlockNodes = (
  nodes: RichTextNode[] | undefined,
  keyPrefix: string,
  context: RichTextRenderContext,
) => ReactNode[];

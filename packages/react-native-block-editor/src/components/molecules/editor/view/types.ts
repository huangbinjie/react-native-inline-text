/**
 * view/types — 只读渲染层的类型定义。
 *
 * 核心类型（RichTextNode、RichTextRootNode 等）的 source-of-truth
 * 在 `../types.ts`（editor 根层），此文件 re-export 以保持兼容。
 * 仅 view 专有类型（如 RichTextRendererProps）在此定义。
 */
import type { TextStyle } from 'react-native';
import type { RenderHTMLProps } from 'react-native-render-html';

import type { RteWidgetDefinitions } from '../core/context/RteDefinitionsContext';
import type { FontRuntime } from '../core/fonts/fontRuntime';
import type {
  RichTextLinkPayload,
  RichTextMediaPayload,
  RichTextRenderContext,
} from '../types';

// Re-export 核心类型 from editor root
export type {
  ParsedRichTextContent,
  RenderBlockNodes,
  RenderInlineNodes,
  ResolvedMediaData,
  RichTextLinkPayload,
  RichTextMediaPayload,
  RichTextNode,
  RichTextRenderContext,
  RichTextRootNode,
} from '../types';

// view 专有类型
export interface RichTextRendererProps {
  /** Use a separate widget profile for an embedded document with its own schema. */
  widgetDefinitions?: RteWidgetDefinitions;
  defaultFontFamily?: string;
  defaultTextStyle?: TextStyle;
  disableLinkNavigation?: boolean;
  anchorScrollRef?: import('react').RefObject<unknown>;
  anchorScrollOffsetRef?: import('react').RefObject<number>;
  fontRuntime?: FontRuntime;
  bodyJson?: string | null;
  /** 旧版富文本 HTML；当 bodyJson 无效或为空时作为 fallback。 */
  htmlValue?: string | null;
  /** HTML-only tag style overrides; JSON document rendering is unaffected. */
  htmlTagsStyles?: RenderHTMLProps['tagsStyles'];
  /** Mount JSON document blocks in order as the host scroll viewport approaches them. */
  progressiveMount?: boolean;
  onLinkPress?: (payload: RichTextLinkPayload) => void;
  onMediaPress?: (payload: RichTextMediaPayload) => void;
  plainText?: string | null;
  variableDefinitions?: RichTextRenderContext['variableDefinitions'];
}

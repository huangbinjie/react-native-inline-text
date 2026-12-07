/**
 * 业务 RTE 扩展统一出口。
 *
 * 组件从这里导入统一 definition helper、数据类型与运行时 hooks。
 * 组件拥有实现与节点协议，core 提供宿主、编辑区域和通用分发能力。
 *
 * @author Bin Huang
 * @date 2026-09-22
 */
export {
  createRteWidgetDefinition,
  type CreateRteWidgetDefinitionOptions,
  type RteBusinessWidgetData,
} from './core/registry/createRteWidgetDefinition';
export { useRteContentWidth, useRteFont } from './core/context/RteHostContext';
export {
  useRteRenderChildren,
  useRteWidget,
  useRteBlockState,
  useRteEditContext,
  useRteViewContext,
} from './core/context/RteWidgetContext';
export type {
  RteNodePosition,
  WidgetBlockAlignment,
  WidgetMenuContext,
  WidgetMenuItem,
} from './core/selection-menu/types';
export { getDefaultSelectionMenu } from './core/selection-menu/defaultMenu';
export type { WidgetInsertDefinition } from './core/registry/types';
export type { FontRequest, FontRuntime } from './core/fonts/fontRuntime';
export { EditorBlockContent } from './core/EditorBlockContent';
export { useRteAnchor, useRteNavigation } from './core/context/useRteAnchor';
export { RteAnchorRevealProvider } from './core/context/RteAnchorRevealContext';
export type {
  WidgetInputContent,
  WidgetInputOptions,
  WidgetInputValue,
} from './core/registry/types';

export type {
  WidgetProps,
  WidgetViewProps,
  WidgetViewDefinition,
  WidgetHostContext,
} from './core/registry/types';

export {
  hasNativeInlineChildren,
  canRenderTextNodes,
} from './core/text/inlineTextNodes';

export { RteText, type RteTextProps } from './core/text/RteText';
export type { BlockInstance } from './core/runtime/BlockInstance';

export type {
  InlineWidgetData,
  WidgetDecodeContext,
  TextBlockRules,
  PickedMediaAsset,
} from './core/registry/types';

export { useRtePrepareSave } from './core/runtime/useRtePrepareSave';
export type {
  WidgetDataAccess,
  WidgetChangeOptions,
} from './core/registry/types';

export { pickMedia } from './utils/mediaPicker';

export {
  RteSelectionFrame,
  useRteBlurMenuInput,
  useRteSelectionMenu,
  useRteSelectionRemoval,
  useRteSelectTarget,
} from './core/selection-menu/RteSelectionFrame';
export { SortableBlockList } from './core/SortableBlockList';
export { resolveResizeLength } from './core/selection-menu/resizeDimensions';
export type {
  WidgetResize,
  WidgetResizeDirection,
  WidgetResizeValues,
  WidgetSelectionControls,
} from './core/selection-menu/types';
export {
  RTE_NODE_POSITION,
  WIDGET_CONTROL,
  WIDGET_RESIZE_DIRECTION,
} from './core/selection-menu/types';

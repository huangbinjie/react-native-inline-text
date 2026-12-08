/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Standalone editor entry points and default text widgets.
 */
export {
  RichTextEditor,
  type RichTextEditorHandle,
  type RichTextEditorProps,
} from './editor/RichTextEditor';
export {
  RteErrorProvider,
  type RteErrorMessage,
} from './editor/RteErrorProvider';
export { RtePortalHost } from './editor/RtePortal';
export { RteDefinitionsProvider } from './editor/core/context/RteDefinitionsContext';
export * from './editor/runtime';
export { RichTextRenderer } from './editor/view/RichTextRenderer';
export type { RichTextRendererProps } from './editor/view/types';
export { defaultEditorWidgetDefinitions } from './editor-widgets/defaultWidgetDefinitions';

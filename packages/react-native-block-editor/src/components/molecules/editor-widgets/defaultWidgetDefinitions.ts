/**
 * @author 黄斌杰
 * @date 2026-12-08
 * @description Generic text defaults; host applications register other widgets.
 */
import { plainLinkWidgetDefinition } from './text/LinkWidget';
import { textNodeDefinitions } from './text/textDefinitions';

export const defaultEditorWidgetDefinitions = [
  ...textNodeDefinitions,
  plainLinkWidgetDefinition,
] as const;

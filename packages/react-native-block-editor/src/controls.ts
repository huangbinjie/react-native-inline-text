/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-08
 * @description Public interfaces for host-provided editor controls.
 */
export { RteEditorUiProvider } from './components/molecules/editor/core/context/RteEditorUiContext';
export type {
  EditorColorDrawerProps,
  EditorInsertBlockDrawerProps,
  EditorLinkDrawerProps,
  InsertBlockType,
  RteEditorUi,
} from './components/molecules/editor/core/context/RteEditorUiContext';
export type {
  EditorTextToolbarProps,
  EditorTypographyPresetId,
  TextControlsProps,
  TextFormatCommands,
} from './components/molecules/editor/core/text/textControls';
export type {
  EditorTextHeadingTag,
} from './components/molecules/editor-widgets/text/types';
export { useTextToolbarState } from './components/molecules/editor-widgets/text/useTextToolbarState';
export { PRESET_TO_HEADING, findActiveHeadingKey } from './components/molecules/editor-widgets/text/textFormatHelpers';
export { EDITOR_TOOLBAR_VISIBLE_HEIGHT } from './components/molecules/editor/edit/constants';
export { RtePortal } from './components/molecules/editor/RtePortal';
export { isDefaultTextColor } from './components/molecules/editor/utils/colors';

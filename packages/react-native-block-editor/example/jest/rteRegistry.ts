import type { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import type { WidgetDefinition } from 'react-native-block-editor/editor/core/registry/types';
import { createRichTextViewRegistry } from 'react-native-block-editor/editor/view/createRichTextViewRegistry';

import { defaultEditorWidgetDefinitions as editorWidgetDefinitions } from 'react-native-block-editor';

export function createEditorWidgetRegistry(source?: WidgetRegistry) {
  return createRichTextViewRegistry(source, editorWidgetDefinitions);
}
export function registerEditorWidgets(registry: WidgetRegistry) {
  editorWidgetDefinitions.forEach(definition => {
    if (!registry.getByKey(definition.key))
      registry.register(definition as unknown as WidgetDefinition);
  });
}

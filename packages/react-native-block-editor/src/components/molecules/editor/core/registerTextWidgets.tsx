/**
 * @author 黄斌杰
 * @date 2026-10-12
 * @description Register the internal native text host; document node definitions are supplied by the caller.
 */
import { isString } from 'es-toolkit';
import { isArray } from 'es-toolkit/compat';
import React from 'react';

import { WidgetRegistry } from "./registry/WidgetRegistry";
import { TextWidgetInput } from "./text/TextWidget";
import type { EditorTextBlockData } from "../edit/types";

import type { RichTextNode } from '../types';
import { useRteEditContext } from './context/RteWidgetContext';
import type { WidgetDefinition } from './registry/types';

export const textWidgetDefinition: WidgetDefinition<EditorTextBlockData> = {
  key: 'internal-text-widget',
  wireType: 'internal-text-widget',
  decode(raw) {
    return {
      runs: isArray(raw.runs) ? (raw.runs as never) : [],
      style: raw.style as unknown as EditorTextBlockData['style'],
      text: isString(raw.text) ? raw.text : '',
    };
  },
  encode(data) {
    return {
      ...data,
      type: 'internal-text-widget',
    } as unknown as RichTextNode;
  },
  component: CoreTextWidget,
};

function CoreTextWidget() {
  const edit = useRteEditContext<EditorTextBlockData>();
  const env = edit.environment;
  return (
    <TextWidgetInput
      runtime={edit.runtime}
      blockId={edit.runtime.blockId}
      initialData={edit.data}
      defaultTextStyle={edit.data.style}
      onFocus={() => env.host.onSelect(edit.runtime.blockId)}
      onChangeTextData={(_id, { text, runs, style }) =>
        edit.updateData(current => ({ ...current, text, runs, style }))
      }
    />
  );
}

export function registerTextWidgets(registry: WidgetRegistry): void {
  if (!registry.getByKey(textWidgetDefinition.key)) {
    registry.register(textWidgetDefinition);
  }
}

export function createDefaultWidgetRegistry(): WidgetRegistry {
  const registry = new WidgetRegistry();
  registerTextWidgets(registry);
  return registry;
}

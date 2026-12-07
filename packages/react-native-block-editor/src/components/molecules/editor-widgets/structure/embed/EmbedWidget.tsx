/**
 * EmbedWidget — 只读嵌入块。
 *
 * 用于渲染编辑器无法结构化理解的内容（事件横幅、票券 Banner、lineup 等）。
 * 这些块的原始节点是 `RichTextNode`，直接通过 `renderRichTextBlockNode` 渲染，
 * 在序列化时原样回写，不做任何结构修改。
 *
 * ## 关键特性
 * - 本组件只投影内容；编辑态选中和角标由统一宿主管理
 * - 始终全宽渲染
 * - 编辑器只负责在 blocks 列表中保留其位置和 `sourceNode` 引用
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { EmbedPlaceholder } from "../../shared/EmbedPlaceholder";
import { useRteWidgetRegistry } from "../../../editor/core/context/RteHostContext";
import { EDITOR_BLOCK_MIN_HEIGHT } from "../../../editor/edit/types";
import {
  type WidgetViewProps,
  createRteWidgetDefinition,
  useRteContentWidth,
  useRteEditContext,
  useRteRenderChildren,
  useRteWidget,
} from "../../../editor/runtime";
// edit 复用 view 层渲染器来绘制只读嵌入内容（banners、tables 等）。
// EmbedWidget 本质上是一个只读容器，渲染逻辑仍由 view/renderers 驱动。
import { renderRichTextBlockNode } from "../../../editor/view/renderers/renderBlockNodes";

import { usePrepareSourceMediaSave } from '../../media/usePrepareSourceMediaSave';
import { serializeEmbedWidgetToHtml } from './toHtml';
import type { EditorEmbedBlock, EditorEmbedBlockData } from './types';

interface EmbedWidgetProps {
  block: EditorEmbedBlock;
  contentWidth: number;
  currentBlock?: WidgetViewProps['currentBlock'];
}

export function EmbedWidget({
  block,
  contentWidth,
  currentBlock,
}: EmbedWidgetProps) {
  const widgetRegistry = useRteWidgetRegistry();
  const renderedNode = renderRichTextBlockNode(
    block.data.sourceNode,
    `embed-${block.id}`,
    {
      contentWidth,
      disableLinkNavigation: true,
      onLinkPress: () => undefined,
      onMediaPress: () => undefined,
      widgetRegistry,
    },
    true,
    currentBlock,
  );

  return (
    <View style={styles.embed}>
      {renderedNode ?? <EmbedPlaceholder node={block.data.sourceNode} />}
    </View>
  );
}

const styles = StyleSheet.create({
  embed: {
    width: '100%',
    minHeight: EDITOR_BLOCK_MIN_HEIGHT,
    justifyContent: 'center',
  },
});

function EmbedEdit() {
  usePrepareSourceMediaSave();
  const edit = useRteEditContext<EditorEmbedBlockData>();
  const width = useRteContentWidth();
  const { currentBlock } = useRteWidget();
  return (
    <EmbedWidget
      block={{ id: edit.runtime.blockId, widgetKey: 'embed', data: edit.data }}
      contentWidth={width}
      currentBlock={currentBlock}
    />
  );
}
function EmbedView() {
  const { renderBlockChildren } = useRteRenderChildren();
  return <View>{renderBlockChildren?.()}</View>;
}
function EmbedComponent() {
  const { mode } = useRteWidget();
  return mode === 'edit' ? <EmbedEdit /> : <EmbedView />;
}
export const embedWidgetDefinition =
  createRteWidgetDefinition<EditorEmbedBlockData>({
    key: 'embed',
    wireType: 'embed',
    decode: raw =>
      raw.type === 'embed' && raw.sourceNode
        ? (raw as unknown as EditorEmbedBlockData)
        : { embedKind: raw.type ?? 'embed', sourceNode: raw },
    encode: data => data.sourceNode,
    component: EmbedComponent,
    toHtml: serializeEmbedWidgetToHtml,
  });

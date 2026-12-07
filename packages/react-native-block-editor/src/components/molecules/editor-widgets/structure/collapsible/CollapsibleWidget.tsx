/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Collapsible child documents, retained while folded for history and save preparation.
 */
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import ListCollapseLineSvg from "../../../../../assets/svgs/icons/editor/list_collapse_line.svg";
import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { colors } from "../../../../../themes/appTheme";

import { useBlockRegistryActions } from '../../../editor/core/context/EditorBlockRegistryContext';
import {
  EditorBlockContent,
  type RteBusinessWidgetData,
  type WidgetChangeOptions,
  createRteWidgetDefinition,
  useRteEditContext,
  useRteRenderChildren,
  useRteViewContext,
  useRteWidget,
} from '../../../editor/runtime';
import type { RichTextNode } from '../../../editor/types';
import {
  useDefaultWidgetStyles,
  useWidgetInputStyle,
} from '../../shared/defaultWidgetStyles';
import { decodeSourceNode } from '../../shared/sourceNode';
import { serializeEmbedWidgetToHtml } from '../embed/toHtml';
import {
  serializeCollapsibleNode,
  serializeStructureText,
} from '../structureTextSerialization';
import { CollapsibleToggleIcon } from './CollapsibleToggleIcon';
import { CollapsibleViewer } from './CollapsibleViewer';
import {
  COLLAPSIBLE_NODE,
  resolveCollapsibleDividerColor,
} from './collapsibleRendering';
import { getCollapsibleSelectionMenu } from './collapsibleSelectionMenu';
import { collapsibleStyles } from './styles';

export const getCollapsibleTitleBlockId = (id: string) =>
  `collapsible-${id}-title`;
export const getCollapsibleContentBlockId = (id: string) =>
  `collapsible-${id}-content`;
const isChrome = (node: RichTextNode) =>
  node.type === COLLAPSIBLE_NODE.TOGGLE ||
  node.type === 'collapsible-toggle-button';

export function CollapsibleWidget({
  blockId,
  node,
  onChangeSourceNode,
}: {
  blockId: string;
  node: RichTextNode;
  onChangeSourceNode?: (
    next: RichTextNode | ((current: RichTextNode) => RichTextNode),
    options?: WidgetChangeOptions,
  ) => void;
}) {
  const { blurFocusedInput } = useBlockRegistryActions();
  const [open, setOpen] = useState(node.open !== false);
  const textStyle = useWidgetInputStyle();
  const widgetStyles = useDefaultWidgetStyles();
  const dividerColor =
    resolveCollapsibleDividerColor(node) ??
    widgetStyles.dividerColor ??
    colors.shades[300];
  const title = node.children?.find(
    child => child.type === COLLAPSIBLE_NODE.TITLE,
  );
  const content = node.children?.find(
    child => child.type === COLLAPSIBLE_NODE.CONTENT,
  );
  const change = (
    type: string,
    children: RichTextNode[],
    options: WidgetChangeOptions,
  ) =>
    onChangeSourceNode?.(
      current => ({
        ...current,
        children: current.children?.map(child =>
          child.type !== type
            ? child
            : {
                ...child,
                html: undefined,
                children: [
                  ...(child.children?.filter(isChrome) ?? []),
                  ...children,
                ],
              },
        ),
      }),
      options,
    );
  return (
    <View
      style={[
        styles.host,
        node.showDivider !== false && [
          collapsibleStyles.divider,
          { borderColor: dividerColor },
        ],
      ]}
    >
      <View style={collapsibleStyles.header}>
        <View style={[styles.title, collapsibleStyles.headerText]}>
          <EditorBlockContent
            id={getCollapsibleTitleBlockId(blockId)}
            nodes={(title
              ? (serializeStructureText(title).children ?? [])
              : []
            ).filter(child => !isChrome(child))}
            defaultTextStyle={textStyle}
            onChange={(children, options) =>
              change(COLLAPSIBLE_NODE.TITLE, children, options)
            }
          />
        </View>
        <AppPressable
          accessibilityRole="button"
          accessibilityLabel={open ? 'Collapse' : 'Expand'}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            if (open) blurFocusedInput();
            setOpen(value => !value);
          }}
        >
          <CollapsibleToggleIcon
            buttonType={node.buttonType}
            open={open}
            color={widgetStyles.sectionTitleColor}
          />
        </AppPressable>
      </View>
      <View
        style={[collapsibleStyles.content, !open && collapsibleStyles.hidden]}
        pointerEvents={open ? 'auto' : 'none'}
      >
        <EditorBlockContent
          id={getCollapsibleContentBlockId(blockId)}
          nodes={
            content ? (serializeStructureText(content).children ?? []) : []
          }
          defaultTextStyle={textStyle}
          onChange={(children, options) =>
            change(COLLAPSIBLE_NODE.CONTENT, children, options)
          }
        />
      </View>
    </View>
  );
}

function CollapsibleWidgetEdit() {
  const edit = useRteEditContext<RteBusinessWidgetData>();
  return (
    <CollapsibleWidget
      blockId={edit.runtime.blockId}
      node={edit.data.sourceNode}
      onChangeSourceNode={(next, options) =>
        edit.updateData(
          current => ({
            ...current,
            sourceNode:
              typeof next === 'function' ? next(current.sourceNode) : next,
          }),
          options,
        )
      }
    />
  );
}
const styles = StyleSheet.create({
  host: {},
  title: { flex: 1, minWidth: 0 },
});

function CollapsibleWidgetView() {
  const { node, isLast } = useRteWidget();
  const context = useRteViewContext();
  const { renderBlockChildren } = useRteRenderChildren();
  return (
    <CollapsibleViewer
      node={node}
      isLast={isLast}
      context={context}
      renderBlockNodes={renderBlockChildren!}
    />
  );
}
function CollapsibleWidgetComponent() {
  const { mode } = useRteWidget();
  switch (mode) {
    case 'edit':
      return <CollapsibleWidgetEdit />;
    case 'view':
      return <CollapsibleWidgetView />;
  }
}
export const collapsibleWidgetDefinition = createRteWidgetDefinition({
  key: 'collapsible',
  wireType: 'collapsible-container',
  decode: decodeSourceNode,
  encode: data => serializeCollapsibleNode(data.sourceNode),
  component: CollapsibleWidgetComponent,
  selectionMenu: context => getCollapsibleSelectionMenu(context),
  toHtml: serializeEmbedWidgetToHtml,
  insert: {
    key: 'collapsible',
    group: 'tools',
    order: 50,
    description: 'Choose a collapsible section style',
    devOnly: false,
    icon: ListCollapseLineSvg,
    label: 'Collapsible section',
    children: [
      {
        key: 'collapsible:plus-minus',
        description: 'Toggle with plus and minus symbols',
        icon: ListCollapseLineSvg,
        label: 'Plus / Minus',
        sourceNode: createCollapsibleSourceNode('Plus'),
      },
      {
        key: 'collapsible:arrow',
        description: 'Toggle with a chevron arrow',
        icon: ListCollapseLineSvg,
        label: 'Arrow',
        sourceNode: createCollapsibleSourceNode(),
      },
    ],
  },
});

function createCollapsibleSourceNode(buttonType?: string): RichTextNode {
  return {
    buttonType,
    children: [
      {
        children: [
          // Web's read-only viewer renders the toggle from this decorator.
          // Reference: lexical/nodes/collapsible/CollapsibleToggleDecoratorNode.tsx:54
          { type: 'collapsible-toggle', version: 1 },
          {
            children: [{ text: '', type: 'extended-text' }],
            type: 'katana-paragraph',
          },
        ],
        type: 'collapsible-title',
      },
      {
        children: [],
        type: 'collapsible-content',
      },
    ],
    open: false,
    showDivider: true,
    type: 'collapsible-container',
    version: 2,
  };
}

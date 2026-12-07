/**
 * @author tiancheng-1m
 * @date 2026-10-20
 * @description Bookmark anchor ownership with explicit core input composition.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import BookmarkFillSvg from "../../../../../assets/svgs/icons/education/bookmark_fill.svg";
import BookmarkLineSvg from "../../../../../assets/svgs/icons/education/bookmark_line.svg";
import { EDITOR_TEXT_LINE_HEIGHT } from "../../../editor/constants";
import {
  EditorBlockContent,
  RteText,
  canRenderTextNodes,
  createRteWidgetDefinition,
  hasNativeInlineChildren,
  useRteAnchor,
  useRteEditContext,
  useRteWidget,
} from "../../../editor/runtime";
import type {
  InlineWidgetData,
  RteBusinessWidgetData,
  WidgetDecodeContext,
} from "../../../editor/runtime";
import type { RichTextNode } from "../../../editor/types";
import { blue } from "../../../../../themes/appTheme";

import { useRteWidgetRegistry } from '../../../editor/core/context/RteHostContext';
import type { WidgetRegistry } from '../../../editor/core/registry/WidgetRegistry';
import { generateId } from '../../../editor/utils/random';
import { mergeInlineContextNode } from '../../../editor/utils/textStyles';
import {
  BOOKMARK_TYPE,
  getBookmarkSelectionMenu,
} from './bookmarkSelectionMenu';

const BOOKMARK_INDICATOR_TYPE = 'bookmark-indicator';
const BOOKMARK_INDICATOR_SIZE = 16;
// Web origin/release: lexical/nodes/bookmark/BookmarkServerView.tsx:16-19.
// Empty hash does not fall back to id.
function bookmarkHash(node: RichTextNode) {
  return node.hash ?? node.id ?? '';
}

// Web: nodes/bookmark/utils/$placeEmptyLineBookmark.ts:11-14
// The saved caret filler does not add an extra visual line in the App.
function isEmptyBookmarkLine(node: RichTextNode) {
  return (node.children ?? []).every(
    child =>
      child.type === BOOKMARK_INDICATOR_TYPE || child.type === 'linebreak',
  );
}

function getLineBookmark(line: RichTextNode, registry: WidgetRegistry) {
  const [child] = line.children ?? [];
  if (
    (line.type === 'katana-paragraph' || line.type === 'paragraph') &&
    line.children?.length === 1 &&
    child.type === BOOKMARK_TYPE &&
    child.id &&
    hasNativeInlineChildren(child, registry)
  )
    return child;
}

function BookmarkEdit() {
  const edit = useRteEditContext<RteBusinessWidgetData>();
  const node = edit.data.sourceNode;
  const registry = useRteWidgetRegistry();
  const anchorId = String(bookmarkHash(node));
  // Web: lexical/nodes/bookmark/BookmarkIndicatorTransformPlugin.tsx:128-170
  // inserts the marker as the first child; it is decoration, never an input row.
  const children = (node.children ?? []).flatMap(child => {
    if (child.type === BOOKMARK_INDICATOR_TYPE) return [];
    const bookmark = getLineBookmark(child, registry);
    if (!bookmark) return [child];
    const inline = bookmark.children ?? [];
    // A line containing only a bookmark gets its own selection frame.
    // Keep the original paragraph shape when publishing changes.
    return [
      {
        ...bookmark,
        children: [
          ...inline.filter(item => item.type === BOOKMARK_INDICATOR_TYPE),
          {
            ...child,
            children: inline.filter(
              item => item.type !== BOOKMARK_INDICATOR_TYPE,
            ),
          },
        ],
      },
    ];
  });
  const anchor = useRteAnchor([node.id ?? '', anchorId]);
  const change = (
    nodes: RichTextNode[],
    options: { coalesce: 'none' | 'text' },
  ) =>
    edit.updateData(current => {
      const originalChildren = current.sourceNode.children ?? [];
      const lineBookmarkIds = new Set(
        originalChildren.map(child => getLineBookmark(child, registry)?.id),
      );
      const restored = nodes.map(child => {
        if (
          child.type !== BOOKMARK_TYPE ||
          !child.id ||
          !lineBookmarkIds.has(child.id)
        )
          return child;
        const content = child.children ?? [];
        const lines = content.filter(
          item => item.type !== BOOKMARK_INDICATOR_TYPE,
        );
        const [line] = lines;
        if (
          lines.length !== 1 ||
          (line.type !== 'katana-paragraph' && line.type !== 'paragraph')
        )
          return child;
        return {
          ...line,
          children: [
            {
              ...child,
              children: [
                ...content.filter(
                  item => item.type === BOOKMARK_INDICATOR_TYPE,
                ),
                ...(line.children ?? []),
              ],
            },
          ],
        };
      });
      return {
        sourceNode: {
          ...current.sourceNode,
          children: [
            ...originalChildren.filter(
              child => child.type === BOOKMARK_INDICATOR_TYPE,
            ),
            ...restored,
          ],
        },
      };
    }, options);
  return (
    <View ref={anchor} nativeID={anchorId} collapsable={false}>
      {/* Web: lexical/nodes/bookmark/BookmarkIndicatorNode.tsx:53-60;
          BookmarkIndicatorComponent.tsx:81-91. The marker stays outside content flow. */}
      <View pointerEvents="none" style={styles.indicator}>
        <BookmarkFillSvg
          width={BOOKMARK_INDICATOR_SIZE}
          height={BOOKMARK_INDICATOR_SIZE}
          color={blue[500]}
        />
      </View>
      {/* Web origin/release: lexical/nodes/bookmark/BookmarkNode.tsx:72-77
          leaves text color to the surrounding editor. */}
      {canRenderTextNodes(children, registry) ? (
        <RteText
          mode="edit"
          content={{
            kind: 'nodes',
            nodes: isEmptyBookmarkLine(node) ? [] : children,
          }}
          editingTextBackgroundColor="transparent"
          onChange={({ nodes }, options) => change(nodes, options)}
        />
      ) : (
        <EditorBlockContent
          id={`${edit.runtime.blockId}/content`}
          nodes={children}
          editingTextBackgroundColor="transparent"
          onChange={change}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  indicator: {
    position: 'absolute',
    top: (EDITOR_TEXT_LINE_HEIGHT - BOOKMARK_INDICATOR_SIZE) / 2,
    left: -15,
  },
});

function BookmarkView() {
  const { node, view, renderInlineChildren, renderBlockChildren } =
    useRteWidget();
  const registry = useRteWidgetRegistry();
  const anchorId = String(bookmarkHash(node));
  const anchor = useRteAnchor([node.id ?? '', anchorId]);
  if (isEmptyBookmarkLine(node)) {
    // TextKit lays out a newline as two lines. Keep one row for the saved
    // bookmark paragraph and keep its anchor available for navigation.
    const hasCaretLine = node.children?.some(
      child => child.type === 'linebreak',
    );
    return (
      <View
        ref={anchor}
        nativeID={anchorId}
        collapsable={false}
        style={
          hasCaretLine
            ? { height: view?.textLineHeight ?? EDITOR_TEXT_LINE_HEIGHT }
            : undefined
        }
      />
    );
  }
  if (hasNativeInlineChildren(node, registry) && Boolean(node.children?.length))
    return (
      <Text ref={anchor} nativeID={anchorId}>
        {renderInlineChildren?.()}
      </Text>
    );
  // Web: lexical/server/BaseLexicalNodeRenderer.tsx:192-193 unfolds unknown wrappers.
  const unwrap = (nodes: RichTextNode[]): RichTextNode[] =>
    nodes.flatMap(child =>
      registry.getViewByWireType(child.type ?? '', child)
        ? [child]
        : unwrap(child.children ?? []),
    );
  return (
    <View ref={anchor} nativeID={anchorId} collapsable={false}>
      {renderBlockChildren?.(unwrap(node.children ?? []))}
    </View>
  );
}

export function BookmarkWidget() {
  switch (useRteWidget().mode) {
    case 'edit':
      return <BookmarkEdit />;
    case 'view':
      return <BookmarkView />;
  }
}

export const bookmarkWidgetDefinition = createRteWidgetDefinition({
  key: BOOKMARK_TYPE,
  wireType: BOOKMARK_TYPE,
  decode: (
    node: RichTextNode,
    context: WidgetDecodeContext,
  ): InlineWidgetData => {
    const containers = [
      ...(context.containers ?? []),
      {
        key: generateId(),
        sourceNode: node,
        anchorIds: [node.id, node.hash].filter(
          (id): id is string => typeof id === 'string' && Boolean(id),
        ),
      },
    ];
    const parent = mergeInlineContextNode(context.parentNode, node);
    return {
      sourceNode: node,
      runs: (node.children ?? []).flatMap(child =>
        context.decode(child, parent, context.link, containers),
      ),
    };
  },
  encode: (data: InlineWidgetData): RichTextNode => data.sourceNode,
  kind: (node, registry) =>
    !isEmptyBookmarkLine(node) && hasNativeInlineChildren(node, registry)
      ? 'inline'
      : 'block',
  component: BookmarkWidget,
  selectionControls: () => ({ dragHandle: true }),
  selectionMenu: context => getBookmarkSelectionMenu(context),
  insert: {
    key: BOOKMARK_TYPE,
    group: 'tools',
    order: 60,
    description: 'Insert a bookmark anchor',
    devOnly: false,
    icon: BookmarkLineSvg,
    label: 'Bookmark',
    sourceNode: {
      children: [],
      direction: null,
      format: 0,
      id: '',
      indent: 0,
      type: BOOKMARK_TYPE,
      version: 1,
    },
  },
});

export const bookmarkIndicatorWidgetDefinition = {
  ...createRteWidgetDefinition({
    key: BOOKMARK_INDICATOR_TYPE,
    wireType: BOOKMARK_INDICATOR_TYPE,
    kind: 'inline',
    decode: node => ({ sourceNode: node, runs: [] }),
  }),
  view: { kind: 'hidden', wireType: BOOKMARK_INDICATOR_TYPE },
} as const;

/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description External paragraph, heading, quote and list views.
 */
/**
 * text/blockViewers — block 节点渲染分发器。只负责渲染的节点
 * 根据 node.type 委派给对应的 block 渲染组件。
 *
 * ## 文件组织
 * - text/Paragraph.tsx：段落排版与相邻节点显隐。
 * - listNodeNormalization.ts：列表结构标准化，保留既有规则。
 */
import { isNumber, isString } from 'es-toolkit';
import React from 'react';
import { Text, View } from 'react-native';

import { HEADING_TEXT_STYLE_MAP } from "./headingConstants";
import {
  PRESERVE_LIST_MARKER_KEY,
  flattenNestedListItemWrappers,
  isLinebreakInlineNode,
  isNestedListHostChildren,
  normalizeListItemsForView,
} from "./listNodeNormalization";

import {
  DEFAULT_PARAGRAPH_TEXT_STYLE,
  EDITOR_TEXT_LINE_HEIGHT,
} from '../../editor/constants';
import { useRteFont } from '../../editor/runtime';
import { resolveRenderFontFamily } from '../../editor/utils/fontFamily';
import {
  mergeTextStyles,
  parseCssTextStyle,
  resolveFormatStyle,
} from '../../editor/utils/textStyles';
import { isInlineRichTextNode } from '../../editor/view/renderers/isInlineRichTextNode';
import {
  renderBlockNodes,
  renderRichTextBlockNode,
} from '../../editor/view/renderers/renderBlockNodes';
import { richTextStyles } from '../../editor/view/styles';
import type {
  RichTextNode,
  RichTextRenderContext,
} from '../../editor/view/types';
import { EnrichedTextSegment } from './EnrichedTextSegment';
import {
  TextBlockContent,
  resolveTextBlockViewStyle,
} from './TextBlockContent';
// -- list marker 工具（bullet •◦▪ / number 1.A.a.I.i 按层级循环，对齐 web）----
// 实现位于本模块 listMarkers（view / 编辑态共用）。
import {
  formatOrderedListMarker,
  getListMarkerColumnWidth,
  getListRowIndent,
  getUnorderedListMarker,
} from './listMarkers';
import { textNodeViewStyles } from './styles';

const INDENT_PX = 24 as const;

function renderListItemChildren(
  item: RichTextNode,
  key: string,
  context: RichTextRenderContext,
) {
  const children = flattenNestedListItemWrappers(item.children ?? []);

  if (children.length === 0) {
    return null;
  }

  // itemTextStyle 由 renderListNode 解析好透传到 context.listItemTextStyle
  // (含 outer listitem.format 的 textAlign)。这里直接复用, 避免本地重复计算。
  const itemTextStyle: ReturnType<typeof mergeTextStyles> =
    context.listItemTextStyle ?? DEFAULT_PARAGRAPH_TEXT_STYLE;

  const hasBlockChild = children.some(
    child => !isInlineRichTextNode(child, context),
  );

  if (!hasBlockChild) {
    // 修剪拖尾纯换行节点：listitem 行在 RN 布局中天然独占一行，拖尾 '\n'
    // 会让 Text 折出一个空行（扁平 indent 形态里父级 item 的 children =
    // [text, linebreak]，正是「每个父级下面多一行 gap」的来源；web 渲染
    // 拖尾 linebreak 只标记层级结构，不产生可见空行）。中间的 linebreak
    // 是项内有意换行，不动。
    const inlineChildren = [...children];

    while (
      inlineChildren.length > 0 &&
      isLinebreakInlineNode(inlineChildren[inlineChildren.length - 1])
    ) {
      inlineChildren.pop();
    }

    if (inlineChildren.length === 0) {
      return null;
    }

    return (
      <EnrichedTextSegment
        key={key}
        nodes={inlineChildren}
        context={context}
        style={itemTextStyle}
      />
    );
  }

  const segments: React.ReactNode[] = [];
  let inlineRun: RichTextNode[] = [];
  let runIndex = 0;

  const flushInlineRun = () => {
    // 修剪与块级边界（嵌套 list 等）相邻的纯换行节点：块级容器在 RN 里
    // 天然独占行，'\n' 再渲染一次会多出一个空白行（嵌套 list 前后
    // 「多一行」的来源 —— web Lexical 序列化时 host item 的 children 是
    // [linebreak, 子list]，正文项拖尾子 list 前也常有 linebreak）。
    while (
      inlineRun.length > 0 &&
      isLinebreakInlineNode(inlineRun[inlineRun.length - 1])
    ) {
      inlineRun.pop();
    }
    while (inlineRun.length > 0 && isLinebreakInlineNode(inlineRun[0])) {
      inlineRun.shift();
    }

    if (inlineRun.length === 0) {
      return;
    }

    const segmentKey = `${key}-text-${runIndex}`;

    segments.push(
      <EnrichedTextSegment
        key={segmentKey}
        nodes={inlineRun}
        context={context}
        style={itemTextStyle}
      />,
    );
    inlineRun = [];
    runIndex += 1;
  };

  children.forEach((child, index) => {
    if (isInlineRichTextNode(child, context)) {
      inlineRun.push(child);

      return;
    }

    flushInlineRun();
    segments.push(
      renderRichTextBlockNode(
        child,
        `${key}-block-${index}`,
        context,
        index === children.length - 1,
      ),
    );
  });

  flushInlineRun();

  return segments;
}

export function renderHeadingNode(
  node: RichTextNode,
  key: string,
  context: RichTextRenderContext,
  isLast: boolean,
) {
  return (
    <HeadingNode node={node} nodeKey={key} context={context} isLast={isLast} />
  );
}

function HeadingNode({
  node,
  nodeKey: key,
  context,
  isLast,
}: {
  node: RichTextNode;
  nodeKey: string;
  context: RichTextRenderContext;
  isLast: boolean;
}) {
  const tag = isString(node.tag) ? node.tag.toLowerCase() : 'h2';
  const headingStyle = mergeTextStyles(
    HEADING_TEXT_STYLE_MAP[tag] ?? HEADING_TEXT_STYLE_MAP.h2,
    context.defaultTextStyle,
    // Web: nodes/heading/ExtendedHeadingNode.tsx:50–58 uses style for block CSS.
    parseCssTextStyle(node.textStyle, node.style),
    resolveFormatStyle(node.format ?? node.textFormat),
  );
  const headingFamily = headingStyle.fontFamily ?? context.defaultFontFamily;
  headingStyle.fontFamily = resolveRenderFontFamily(
    context,
    headingFamily,
    headingStyle,
  );

  const { fontStyle } = useRteFont({
    family: headingFamily,
    weight:
      headingStyle.fontWeight === 'bold'
        ? 700
        : Number(headingStyle.fontWeight ?? 400),
    italic: headingStyle.fontStyle === 'italic',
  });
  const indentLevel =
    isNumber(node.indent) && node.indent > 0 ? node.indent : 0;
  const indentStyle =
    indentLevel > 0 ? { paddingLeft: indentLevel * INDENT_PX } : null;
  const viewStyle = resolveTextBlockViewStyle(
    mergeTextStyles(headingStyle, fontStyle),
    node.children,
  );

  return (
    <View
      key={key}
      style={[indentStyle, !isLast ? richTextStyles.blockSpacing : null]}
    >
      <TextBlockContent
        node={node}
        nodeKey={key}
        style={viewStyle}
        context={{
          ...context,
          inheritedTextColor: headingStyle.color,
          inheritedTextStyle: viewStyle,
          inheritedFontFamily: headingFamily,
          inheritedFontWeight: headingStyle.fontWeight,
          inheritedFontStyle: headingStyle.fontStyle,
          textLineHeight: viewStyle.lineHeight,
        }}
      />
    </View>
  );
}

export function renderQuoteNode(
  node: RichTextNode,
  key: string,
  context: RichTextRenderContext,
  isLast: boolean,
) {
  return (
    <View
      key={key}
      style={[
        textNodeViewStyles.quoteBlock,
        context.defaultTextStyle?.color
          ? { borderLeftColor: context.defaultTextStyle.color }
          : null,
        !isLast ? richTextStyles.blockSpacing : null,
      ]}
    >
      {renderBlockNodes(node.children, `${key}-quote`, context)}
    </View>
  );
}

export function renderListNode(
  node: RichTextNode,
  key: string,
  context: RichTextRenderContext,
  isLast: boolean,
) {
  const items = normalizeListItemsForView(node.children ?? []);

  if (items.length === 0) {
    return null;
  }

  const ordered = node.listType === 'number';
  const start = isNumber(node.start) ? node.start : 1;
  const markerValuesByIndex = new Map<number, number>();
  const markerIndexesByLevel = new Map<number, number>();

  // 不使用 wire item.value：编辑态 marker 按当前 list 层级分别计数，
  // wire value 可能把嵌套项或空宿主也算进去，导致 view 出现 1、3、4，
  // 而 edit 是 1、2、3。
  items.forEach((item, index) => {
    const itemChildren = item.children ?? [];
    const isMarkerHost =
      item[PRESERVE_LIST_MARKER_KEY] === true ||
      isNestedListHostChildren(itemChildren);
    if (isMarkerHost) return;

    const level =
      typeof item.indent === 'number' && item.indent > 0 ? item.indent : 0;
    const initialValue = level === 0 ? start - 1 : 0;
    const nextValue = (markerIndexesByLevel.get(level) ?? initialValue) + 1;
    markerIndexesByLevel.set(level, nextValue);
    markerValuesByIndex.set(index, nextValue);
  });

  // marker 列宽 = 该列表最长 marker 的宽度（对齐浏览器 list-style: outside）。
  // 罗马数字 marker（ii. / iii. / iv.）比数字 marker 宽，固定列宽（带
  // paddingRight 的 28px）放不下会把点折到下一行（marker 与正文断成两行）。
  // 按最长 marker 动态取宽：i. 与 iii. 内容左缘仍对齐，且都不折行。
  // 容器项不画 marker 不占列宽，不参与计算。
  const markerColumnWidth = items.reduce((widest, item, index) => {
    const itemIndent =
      typeof item.indent === 'number' && item.indent > 0 ? item.indent : 0;
    const depth = Math.max((context.listDepth ?? 0) + 1, itemIndent + 1);
    const value = markerValuesByIndex.get(index) ?? start + index;
    const markerText = ordered
      ? formatOrderedListMarker(depth, value)
      : getUnorderedListMarker(depth);
    return Math.max(widest, getListMarkerColumnWidth(markerText));
  }, 0);

  return (
    <View
      key={key}
      style={[
        textNodeViewStyles.listContainer,
        !isLast ? richTextStyles.blockSpacing : null,
      ]}
    >
      {items.map((item, index) => {
        // 层级（depth，从 1 起算）取两个信号的较大者（对齐 web wire 格式）：
        // - 树深度：子 list 挂 listitem.children 形成的真实嵌套层级；
        // - listitem.indent + 1：web Lexical 同步维护的绝对层级
        //   （同一 list 内 indent 跳变的扁平形态，或旧数据缺失树嵌套时兜底）。
        // marker 只由 (listType, depth, 序号) 决定 —— 嵌套在 bullet 第二层的
        // number list 显示 A. 而非 1.。
        const itemIndent =
          typeof item.indent === 'number' && item.indent > 0 ? item.indent : 0;
        const treeDepth = (context.listDepth ?? 0) + 1;
        const depth = Math.max(treeDepth, itemIndent + 1);
        // 人工左缩进：容器行额外右移一层（无 marker 占位，靠 padding 形成
        // 层级视觉「  A. yyy」；常规项只补「扁平跳层」差值。
        const value = markerValuesByIndex.get(index) ?? start + index;
        const marker = ordered
          ? formatOrderedListMarker(depth, value)
          : getUnorderedListMarker(depth);
        // 无文本容器 item（web Lexical Enter+Tab 建嵌套层级产生的宿主）：
        // children 只有子 list、没有正文。对齐 web —— 不画自身 marker，
        // 整行右移一层直接开始子 list（「• xxxx」下一行是「  A. yyy」，
        // 而不是「• A. yyy」两个 marker 挤一行）。空 item（children=[]）
        // 不是容器，仍画 marker（空 bullet 行，与 web 一致）。
        const itemChildren = item.children ?? [];
        const isNestedListHost =
          item[PRESERVE_LIST_MARKER_KEY] !== true &&
          isNestedListHostChildren(itemChildren);
        // 容器行额外右移一层（无 marker 占位，靠 padding 形成层级视觉）
        const rowIndentLevels = depth - treeDepth + (isNestedListHost ? 1 : 0);

        // 每个 listitem 解析自己的 paragraph-level style, 透传给 inner
        // paragraph 渲染作为 textAlign fallback。Web Lexical 把 align 写在
        // listitem.format (外层 ElementFormat), inner paragraph 自身不带
        // text-align, 必须由 listitem 透传才能在 view 模式正确居中/右对齐。
        const parsedListItemTextStyle = mergeTextStyles(
          DEFAULT_PARAGRAPH_TEXT_STYLE,
          context.defaultTextStyle,
          context.inheritedTextColor
            ? { color: context.inheritedTextColor }
            : undefined,
          // Web: apps/web-common/components-ui/lexical/nodes/list/ListItemServerView.tsx:28-46.
          // List items inherit container colors unless content declares its own.
          parseCssTextStyle(node.style, node.textStyle),
          parseCssTextStyle(item.style, item.textStyle),
          resolveFormatStyle(item.format ?? item.textFormat),
        );
        const listItemTextStyle = {
          ...parsedListItemTextStyle,
          lineHeight: Math.max(
            isNumber(parsedListItemTextStyle.lineHeight)
              ? parsedListItemTextStyle.lineHeight
              : 0,
            EDITOR_TEXT_LINE_HEIGHT,
          ),
        };
        const itemContext: RichTextRenderContext = {
          ...context,
          // 传 depth：item 自身已算入，子 list 在其上 +1（与 indent 兜底
          // 通过 max 合并，不会重复计量）
          listDepth: depth,
          listItemTextStyle,
          inheritedTextColor: listItemTextStyle.color,
          inheritedTextStyle: listItemTextStyle,
          textLineHeight: listItemTextStyle.lineHeight,
        };
        // Web: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:197-202.
        // ::marker inherits list-item typography; only its color is overridden.
        const markerTypography = {
          fontWeight:
            listItemTextStyle.fontWeight ?? context.inheritedFontWeight,
          fontStyle: listItemTextStyle.fontStyle ?? context.inheritedFontStyle,
        };
        const markerFontStyle = {
          color: listItemTextStyle.color,
          ...markerTypography,
          fontFamily: resolveRenderFontFamily(
            context,
            listItemTextStyle.fontFamily ??
              context.inheritedFontFamily ??
              context.defaultFontFamily,
            markerTypography,
          ),
        };

        const rowStyle = [
          textNodeViewStyles.listItemRow,
          rowIndentLevels > 0
            ? {
                paddingLeft: getListRowIndent(rowIndentLevels),
              }
            : null,
        ];
        const itemContent =
          item[PRESERVE_LIST_MARKER_KEY] === true
            ? itemChildren
                .filter(child => (child.type ?? '').toLowerCase() === 'list')
                .map((child, childIndex, nestedLists) =>
                  renderRichTextBlockNode(
                    child,
                    `${key}-item-content-${index}-nested-${childIndex}`,
                    itemContext,
                    childIndex === nestedLists.length - 1,
                  ),
                )
            : renderListItemChildren(
                item,
                `${key}-item-content-${index}`,
                itemContext,
              );

        if (item[PRESERVE_LIST_MARKER_KEY] === true) {
          return (
            <View
              key={`${key}-item-${index}`}
              style={[
                rowIndentLevels > 0
                  ? {
                      paddingLeft: getListRowIndent(rowIndentLevels),
                    }
                  : null,
                index < items.length - 1
                  ? textNodeViewStyles.listItemSpacing
                  : null,
              ]}
            >
              <View style={textNodeViewStyles.listItemRow}>
                <Text
                  style={[
                    textNodeViewStyles.listItemMarker,
                    context.defaultTextStyle,
                    markerFontStyle,
                    {
                      lineHeight: listItemTextStyle.lineHeight,
                      width: markerColumnWidth,
                    },
                  ]}
                >
                  {marker}
                </Text>
              </View>
              <View style={{ marginLeft: markerColumnWidth }}>
                {itemContent}
              </View>
            </View>
          );
        }

        return (
          <View
            key={`${key}-item-${index}`}
            style={[
              ...rowStyle,
              index < items.length - 1
                ? textNodeViewStyles.listItemSpacing
                : null,
            ]}
          >
            {!isNestedListHost ? (
              <Text
                style={[
                  textNodeViewStyles.listItemMarker,
                  context.defaultTextStyle,
                  markerFontStyle,
                  {
                    lineHeight: listItemTextStyle.lineHeight,
                    width: markerColumnWidth,
                  },
                ]}
              >
                {marker}
              </Text>
            ) : null}
            <View style={textNodeViewStyles.listItemContent}>
              {itemContent}
            </View>
          </View>
        );
      })}
    </View>
  );
}

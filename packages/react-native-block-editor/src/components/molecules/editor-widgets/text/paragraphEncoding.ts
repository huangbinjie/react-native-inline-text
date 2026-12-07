/**
 * @author 黄斌杰
 * @date 2026-10-27
 * @description Paragraph, heading and quote node encoding.
 */
import { isNumber } from 'es-toolkit';

import { HEADING_TEXT_STYLE_MAP } from "./headingConstants";
import type { EditorTextBlock } from "./types";

import type { WidgetRegistry } from '../../editor/core/registry/WidgetRegistry';
import { buildInlineRunNodes } from '../../editor/core/text/inlineRunSerialization';
import type { EditorTextRun, EditorTextStyle } from '../../editor/edit/types';
import type { RichTextNode } from '../../editor/types';
import { parseCssDeclarations } from '../../editor/utils/textStyles';
import { withLinkContainers } from '../structure/link/linkCodec';
import { hasHeadingTypographyOverride } from './headingSource';
import {
  buildInlineNodeFromRun,
  buildParagraphStyleString,
  splitRunsIntoLines,
} from './inlineNodeEncoding';
import { resolveEmptyParagraphTypographyOverride } from './textNodeStyles';

/**
 * 决定 text block 序列化为 bodyJson 时的节点形态（tag + type）。
 *
 * 优先以 `block.heading` 为 source-of-truth：
 * 用户在 Format 抽屉点 Title/Heading/Subheading 切换时,
 * handleChangeBlockTextHtml 把 parse 得到的 heading 写回 `block.heading`,
 * 但 `block.sourceNode.type` 仍是切换前的 'katana-paragraph'/undefined。
 * 如果只读 sourceNode，保存出的 bodyJson 会丢 tag → 读回来 fontSize 回退 14。
 *
 * `block.heading === null/undefined` 表示当前块**不再**是 heading 段落，
 * 强制输出 paragraph 形态。iOS toggleH1 在「点 Body 退出 heading」时不改段落
 * type/tag（仍 extended-heading/h1），靠 block.heading=null 在这里 fall-through
 * 才能保证 bodyJson 顶部输出 katana-paragraph。反序列化 inferHeadingTagFromNode
 * 会根据 tag 重新设 block.heading，若这里回落错则下次读回自动回退 h1。
 *
 * 详细背景见 {@link ../../../../../../../../memories/repo/editor-html-leak-fix.md}。
 */
function resolveTextBlockNodeShape(block: EditorTextBlock): {
  tag: string | undefined;
  type: string;
} {
  const data = block.data;
  if (data.heading) {
    const sourceType = (data.sourceNode?.type ?? '').toLowerCase();
    // sourceNode.type 已经是 heading 类型（来自原 bodyJson 或上次序列化）→ 保留它,
    // 保证保存 round-trip 不改 backend 的 type 字符串（'heading' vs 'extended-heading'）。
    // 否则（用户刚切了 heading，sourceNode.type 还是 'katana-paragraph'）→ 用默认 'heading'。
    const type =
      sourceType === 'heading' || sourceType === 'extended-heading'
        ? (data.sourceNode!.type as string)
        : 'heading';

    return { tag: data.heading, type };
  }

  return {
    tag: undefined,
    type: 'katana-paragraph',
  };
}

export function buildTextParagraphNodes(
  block: EditorTextBlock,
  registry?: WidgetRegistry,
): RichTextNode[] {
  const data = block.data;
  const nodeShape = resolveTextBlockNodeShape(block);
  const sourceNode = data.sourceNode;
  const sourceChildren = sourceNode?.children ?? [];
  if (
    !data.heading &&
    !data.blockQuote &&
    !data.listType &&
    !data.text &&
    data.runs.length === 0 &&
    (sourceNode?.type === 'katana-paragraph' ||
      sourceNode?.type === 'paragraph') &&
    sourceChildren.length === 0
  ) {
    const typography = resolveEmptyParagraphTypographyOverride(
      sourceNode,
      data.style,
    );
    if (!block.dirty && !typography) return [sourceNode];

    // Empty paragraphs have no inline runs to carry user-authored typography.
    const declarations = parseCssDeclarations(
      sourceNode.textStyle,
      sourceNode.style,
      buildParagraphStyleString(data.style),
    );
    if (typography?.fontSize !== undefined) {
      declarations['font-size'] = `${typography.fontSize}px`;
      declarations['line-height'] = `${typography.lineHeight}px`;
    }
    return [
      {
        ...sourceNode,
        format: undefined,
        style: Object.entries(declarations)
          .map(([property, value]) => `${property}: ${value};`)
          .join(' '),
        textStyle: undefined,
        type: nodeShape.type,
      },
    ];
  }
  // Preserve only plain, styleless paragraphs. Their implicit font size would
  // otherwise become an explicit 14px after Done and change the preview.
  // Styled, heading, legacy-token or malformed source nodes must still be
  // rebuilt from runs so normalization and edit operations are not skipped.
  if (
    !block.dirty &&
    sourceNode &&
    sourceNode.type === nodeShape.type &&
    (sourceNode.type === 'katana-paragraph' ||
      sourceNode.type === 'paragraph') &&
    !sourceNode.style &&
    !sourceNode.textStyle &&
    sourceChildren.every(
      child =>
        (child.type === 'text' ||
          child.type === 'extended-text' ||
          child.type === 'variable' ||
          child.type === 'linebreak') &&
        !child.style &&
        !child.textStyle &&
        !(typeof child.text === 'string' && /<[a-z][^>]*>/i.test(child.text)),
    )
  ) {
    return [sourceNode];
  }
  // sourceNode.indent 是 indent 的 source-of-truth（buildEnrichedHtmlFromTextBlock
  // 序列化为前导 NBSP；用户在 native 内编辑不改变它）。序列化回 bodyJson 时
  // 需要透传，否则保存后再读会丢缩进。
  const indent = data.sourceNode?.indent;

  // heading 段落：run.style 必须 reflect heading 的字号/粗细，
  // 否则保存后 bodyJson 的 firstTextNode.style 会保持旧 fontSize/fontWeight,
  // 反序列化时 mergeTextStyles 让 firstTextNode.style 覆盖 heading baseTextStyle,
  // 视觉回退成普通段落。
  // 这里把 HEADING_TEXT_STYLE_MAP[heading] 合到每个 run 的 style 上（后者优先级低，
  // 但用户调整过的 fontSize/bold/color 等都已被写入 run.style，下面 override 时不
  // 覆盖已存在的字段）。
  const preserveHeadingTypography = hasHeadingTypographyOverride(data);
  const headingStyleOverride =
    data.heading && !preserveHeadingTypography
      ? HEADING_TEXT_STYLE_MAP[data.heading]
      : undefined;
  const paragraphStyle = buildParagraphStyleString(data.style);

  return splitRunsIntoLines(data.runs).map(lineRuns => ({
    children: buildTextInlineNodes(
      lineRuns.map(run => {
        if (!headingStyleOverride) {
          return run;
        }

        // heading 字号是 paragraph-level 统一值，run.style.fontSize 在 heading 块里
        // 不应当作为 inline override 保留（paragraph 切到 heading 时 run.style.fontSize
        // 还残留旧段落字号 14，保留下来会让保存的 bodyJson firstTextNode.style 留 14,
        // 反序列化时 mergeTextStyles 让 firstTextNode.style 覆盖 heading base → 字号回退）。
        // bold 同理：heading 默认加粗，run.style.bold 必须是 true。
        // color/letterSpacing/link 等真正的 inline override 保留 run.style 字段。
        const headingFontSize = headingStyleOverride.fontSize as
          | number
          | undefined;
        const mergedStyle: EditorTextStyle = {
          ...run.style,
          bold: true,
          fontSize: headingFontSize,
        };

        return { ...run, style: mergedStyle };
      }),
      buildInlineNodeFromRun,
      registry,
    ),
    ...(nodeShape.tag ? { tag: nodeShape.tag } : null),
    ...(preserveHeadingTypography && sourceNode?.textStyle
      ? { textStyle: sourceNode.textStyle }
      : null),
    ...(isNumber(indent) && indent > 0 ? { indent } : null),
    style:
      preserveHeadingTypography && sourceNode?.style
        ? `${sourceNode.style.replace(/;\s*$/, '')}; ${paragraphStyle}`
        : paragraphStyle,
    type: nodeShape.type,
  }));
}

/**
 * 把一个 `blockQuote=true` 的 text block 序列化为单个 `extended-quote` 节点。
 *
 * 结构与 web Lexical 的 extended-quote 一致（外层 type=extended-quote，内部
 * children 是 inline 文本 node）。`style / textStyle` 字段透传 sourceNode 上的
 * 原值；若 sourceNode 无则给一个默认 `font-size: 1rem;` 保持与 web 输出形态对齐。
 *
 * 关键：**不**输出 `<blockquote>` 给 view 层（只输出 `extended-quote` RichTextNode
 * 类型），view 的 RichTextRenderer 已对此类型有 quoteBlock 样式分支。
 */
export function buildQuoteRichTextNode(
  block: EditorTextBlock,
  registry?: WidgetRegistry,
): RichTextNode {
  const sourceNode = (block.data.sourceNode ?? {}) as RichTextNode;
  const innerNodes = buildTextParagraphNodes(
    {
      ...block,
      data: {
        ...block.data,
        // quote 内 children 必须是 paragraph 形态（不带 heading tag），与 web 一致：
        // 如果用户在 App 内嵌套 quote+heading 会丢失 heading（heading 与 quote 互斥）。
        blockQuote: false,
        heading: null,
      },
    },
    registry,
  );

  return {
    ...sourceNode,
    children: innerNodes,
    // quote 自身不带 heading tag：避免落到 list-item / heading 那条解析分支
    tag: undefined as unknown as undefined,
    // 文本风格 fallback：
    style: sourceNode.style ?? 'font-size: 1rem;',
    textFormat: undefined as unknown as undefined,
    textStyle: sourceNode.textStyle ?? '',
    type: 'extended-quote',
  };
}

function buildTextInlineNodes(
  runs: EditorTextRun[],
  textNode: (run: EditorTextRun) => RichTextNode,
  registry?: WidgetRegistry,
) {
  return buildInlineRunNodes(
    withLinkContainers(runs),
    textNode,
    source => ({ ...source, children: [] }),
    registry,
  );
}

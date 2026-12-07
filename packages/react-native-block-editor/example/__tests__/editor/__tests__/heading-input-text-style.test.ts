/**
 * Heading-aware inputTextStyle 测试。
 *
 * 覆盖场景：
 * 1. heading 非 null 时 fontSize/lineHeight 与 HEADING_TEXT_STYLE_MAP 对齐
 * 2. heading 为 null (body) 时使用默认 textStyle
 * 3. heading 变化时 resolvedTextStyle 正确切换
 *
 * 逻辑来自 TextWidget 嵌套 input 的 resolvedTextStyle useMemo：
 * 当 resolvedHeading 非 null 时，fontSize/lineHeight 必须与
 * HEADING_TEXT_STYLE_MAP 预设对齐，否则 caret-at-0 fallback 到 body 14px
 * 会覆盖 native heading paragraphStyle。
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { EditorTextStyle } from 'react-native-block-editor/editor/core/text/types';

import { HEADING_TEXT_STYLE_MAP } from "@package-test/components/molecules/editor-widgets/text/headingConstants";
import { getTextBlockInputTextStyle } from "@package-test/components/molecules/editor-widgets/text/textNodeData";
import type { EditorTextHeadingTag } from "@package-test/components/molecules/editor-widgets/text/types";

const BASE_STYLE: EditorTextStyle = { ...DEFAULT_EDITOR_TEXT_STYLE };
const DEFAULT_STYLE: EditorTextStyle = {
  ...BASE_STYLE,
  fontSize: 14,
  lineHeight: 20,
};

/**
 * 模拟 TextWidget 嵌套 input 的 resolvedTextStyle useMemo 逻辑。
 */
function computeResolvedTextStyle(
  textStyle: EditorTextStyle | undefined,
  defaultTextStyle: EditorTextStyle,
  resolvedHeading: EditorTextHeadingTag | null,
): EditorTextStyle {
  const base = textStyle ?? defaultTextStyle;
  if (resolvedHeading && HEADING_TEXT_STYLE_MAP[resolvedHeading]) {
    return {
      ...base,
      bold: true,
      fontSize: HEADING_TEXT_STYLE_MAP[resolvedHeading].fontSize,
      lineHeight: HEADING_TEXT_STYLE_MAP[resolvedHeading].lineHeight,
    };
  }
  return base;
}

describe('Heading-aware inputTextStyle — resolvedTextStyle', () => {
  it('heading=null (body) 用默认 style；各 heading 档位 fontSize/lineHeight 对齐 HEADING_TEXT_STYLE_MAP 预设', () => {
    // null (body)：使用默认 style
    const body = computeResolvedTextStyle(undefined, DEFAULT_STYLE, null);
    expect(body.fontSize).toBe(14);
    expect(body.lineHeight).toBe(20);

    // 遍历预设表逐档对照（替代逐档独立用例；清理口径 2026-10-19：
    // 本组是对 useMemo 逻辑的复刻验证，逐值契约收敛为一条遍历）
    (Object.keys(HEADING_TEXT_STYLE_MAP) as EditorTextHeadingTag[]).forEach(
      tag => {
        const result = computeResolvedTextStyle(undefined, DEFAULT_STYLE, tag);
        expect(result.fontSize).toBe(HEADING_TEXT_STYLE_MAP[tag].fontSize);
        expect(result.lineHeight).toBe(HEADING_TEXT_STYLE_MAP[tag].lineHeight);
        expect(result.bold).toBe(true);
      },
    );
  });

  it('textStyle 有自定义值时 heading 覆盖 fontSize/lineHeight 但保留其他字段', () => {
    const customStyle: EditorTextStyle = {
      ...DEFAULT_STYLE,
      color: '#FF0000',
      italic: true,
    };

    const result = computeResolvedTextStyle(customStyle, DEFAULT_STYLE, 'h1');
    expect(result.fontSize).toBe(HEADING_TEXT_STYLE_MAP.h1.fontSize);
    expect(result.lineHeight).toBe(HEADING_TEXT_STYLE_MAP.h1.lineHeight);
    expect(result.color).toBe('#FF0000');
    expect(result.italic).toBe(true);
    expect(result.bold).toBe(true);
  });

  it('heading 从 h1 变为 null: fontSize 回到默认', () => {
    let heading: EditorTextHeadingTag | null = 'h1';
    let result = computeResolvedTextStyle(undefined, DEFAULT_STYLE, heading);
    expect(result.fontSize).toBe(HEADING_TEXT_STYLE_MAP.h1.fontSize);

    heading = null;
    result = computeResolvedTextStyle(undefined, DEFAULT_STYLE, heading);
    expect(result.fontSize).toBe(14); // body default
    expect(result.lineHeight).toBe(20);
  });

  it('heading 从 null 变为 h2: fontSize 对齐 h2 预设', () => {
    let heading: EditorTextHeadingTag | null = null;
    let result = computeResolvedTextStyle(undefined, DEFAULT_STYLE, heading);
    expect(result.fontSize).toBe(14);

    heading = 'h2';
    result = computeResolvedTextStyle(undefined, DEFAULT_STYLE, heading);
    expect(result.fontSize).toBe(HEADING_TEXT_STYLE_MAP.h2.fontSize);
  });

  it('未知 heading tag (h3): 使用 HEADING_TEXT_STYLE_MAP 中的值（如存在）', () => {
    // h3 在 HEADING_TEXT_STYLE_MAP 中可能存在也可能不存在
    const result = computeResolvedTextStyle(undefined, DEFAULT_STYLE, 'h3');
    if (HEADING_TEXT_STYLE_MAP.h3) {
      expect(result.fontSize).toBe(HEADING_TEXT_STYLE_MAP.h3.fontSize);
      expect(result.bold).toBe(true);
    } else {
      // h3 不在预设中 → 走 body 路径
      expect(result.fontSize).toBe(14);
    }
  });
});

describe('Text block input style after heading semantics change', () => {
  it('keeps custom lineHeight when heading changes to quote or list', () => {
    const titleStyle: EditorTextStyle = {
      ...DEFAULT_EDITOR_TEXT_STYLE,
      bold: true,
      fontSize: 30,
      lineHeight: 42,
    };

    const inputStyle = getTextBlockInputTextStyle(titleStyle, null);

    expect(inputStyle.fontSize).toBe(30);
    expect(inputStyle.lineHeight).toBe(42);
  });

  it('normalizes list native input lineHeight to the editor minimum', () => {
    const inputStyle = getTextBlockInputTextStyle(
      { ...DEFAULT_EDITOR_TEXT_STYLE, lineHeight: 22 },
      null,
      true,
    );

    // 22 is the Web paragraph fallback; native list input uses the editor's
    // 26px line height while the input itself still has a 28px minimum height.
    expect(inputStyle.lineHeight).toBe(26);
  });

  it('normalizes the Web paragraph fallback lineHeight for native body input', () => {
    const inputStyle = getTextBlockInputTextStyle(
      { ...DEFAULT_EDITOR_TEXT_STYLE, lineHeight: 22 },
      null,
    );

    expect(inputStyle.lineHeight).toBe(22.4);
  });
});

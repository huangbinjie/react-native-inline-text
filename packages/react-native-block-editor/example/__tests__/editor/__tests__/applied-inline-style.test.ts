/**
 * appliedInlineStyle 行为测试。
 *
 * 覆盖场景：
 * 1. applyUniformStyleToWholeBlock 的 appliedInlineStyle patch 逻辑
 * 2. toggle off 后 appliedInlineStyle 字段正确反转
 * 3. 多次 toggle 后 appliedInlineStyle 累积行为
 * 4. 不传 appliedOverride 时 appliedInlineStyle 保持原值
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import {
  applyUniformStyleToWholeBlock,
  hasSelectedRunsFormatting,
  isWholeBlockInlineStyleActive,
} from 'react-native-block-editor/editor/core/text/text-runs';
import type { EditorTextStyle } from 'react-native-block-editor/editor/edit/types';

import { buildEditorBodyJson } from '@rte-test/edit/utils/serializer';
import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import {
  buildNativeEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from "@package-test/components/molecules/editor-widgets/text/nativeTextCodec";
import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

import { createEditorWidgetRegistry } from "../../../jest/rteRegistry";

const BASE_STYLE: EditorTextStyle = { ...DEFAULT_EDITOR_TEXT_STYLE };

describe('independent whole-block style changes', () => {
  it('adds italic to an imported bold link without clearing bold, color, size or link metadata', () => {
    const data = parseEnrichedHtmlToTextBlock(
      '<html><p><a href="https://example.com"><b><span style="color: #0000ff; font-size: 28px;">合作原则:</span></b></a></p></html>',
      BASE_STYLE,
    );
    const block = makeBlock({ ...data, style: { ...BASE_STYLE } });
    expect(block.data.style.bold).toBe(false);
    expect(block.data.runs[0].style.bold).toBe(true);
    const next = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, italic: true }),
      { italic: true },
    );
    expect(next.data.runs[0]).toEqual({
      ...block.data.runs[0],
      style: { ...block.data.runs[0].style, italic: true },
    });
    expect(next.data.appliedInlineStyle).toEqual({ italic: true });
    expect(
      isWholeBlockInlineStyleActive(
        next.data.runs,
        next.data.text.length,
        next.data.style,
        next.data.appliedInlineStyle,
        'bold',
      ),
    ).toBe(true);
    const native = parseEnrichedHtmlToTextBlock(
      buildNativeEnrichedHtmlFromTextBlock(next.data),
      BASE_STYLE,
    );
    expect(native.runs[0]).toMatchObject({
      style: { bold: true, italic: true },
      link: { url: 'https://example.com' },
    });
    const saved = buildEditorBodyJson([next], createEditorWidgetRegistry());
    const restored = createEditorBlocksFromBodyJson(
      saved,
      null,
      createEditorWidgetRegistry(),
    )[0] as EditorTextBlock;
    expect(restored.data.runs[0]).toMatchObject({
      style: { bold: true, italic: true },
      link: { url: 'https://example.com' },
    });
  });

  it('changes color while preserving mixed inline formats and typography', () => {
    const block = makeBlock({
      text: 'BoldItalic',
      runs: [
        {
          text: 'Bold',
          style: {
            ...BASE_STYLE,
            bold: true,
            fontSize: 28,
            fontFamily: 'Arial',
          },
        },
        {
          text: 'Italic',
          style: { ...BASE_STYLE, italic: true, underline: true, fontSize: 20 },
        },
      ],
    });
    const next = applyUniformStyleToWholeBlock(block, current => ({
      ...current,
      color: '#ff0000',
    }));
    expect(next.data.runs).toEqual(
      block.data.runs.map(run => ({
        ...run,
        style: { ...run.style, color: '#ff0000' },
      })),
    );
    expect(next.data.appliedInlineStyle).toBeUndefined();
  });
});

describe('protected variable formatting', () => {
  it('treats a bold variable as ordinary bold and clears it without losing the token', () => {
    const block = makeBlock({
      runs: [
        {
          link: null,
          protectedToken: 'shop_name',
          style: { ...BASE_STYLE, bold: true },
          text: '[Shop name]',
        },
      ],
      text: '[Shop name]',
    });
    expect(
      isWholeBlockInlineStyleActive(
        block.data.runs,
        block.data.text.length,
        block.data.style,
        block.data.appliedInlineStyle,
        'bold',
      ),
    ).toBe(true);
    expect(
      hasSelectedRunsFormatting(
        block.data.runs,
        { start: 0, end: block.data.text.length },
        block.data.style,
      ),
    ).toBe(true);

    const unbolded = applyUniformStyleToWholeBlock(
      block,
      style => ({ ...style, bold: false }),
      { bold: false },
    );
    expect(unbolded.data.runs[0]).toMatchObject({
      protectedToken: 'shop_name',
      style: { bold: false },
    });
    expect(
      isWholeBlockInlineStyleActive(
        unbolded.data.runs,
        unbolded.data.text.length,
        unbolded.data.style,
        unbolded.data.appliedInlineStyle,
        'bold',
      ),
    ).toBe(false);
  });
});

function makeBlock(
  dataOverrides: Partial<EditorTextBlock['data']> = {},
): EditorTextBlock {
  return {
    id: 'test-block',
    widgetKey: 'text',
    data: {
      runs: [
        {
          link: null,
          style: { ...BASE_STYLE },
          text: 'Hello World',
        },
      ],
      style: { ...BASE_STYLE },
      text: 'Hello World',
      ...dataOverrides,
    },
  };
}

describe('applyUniformStyleToWholeBlock — appliedInlineStyle patch', () => {
  it('toggle italic on: appliedInlineStyle.italic = true, bold/underline/strikethrough 不受影响', () => {
    const block = makeBlock({
      appliedInlineStyle: {
        bold: false,
        italic: false,
        strikethrough: false,
        underline: false,
      },
    });

    const next = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, italic: true }),
      { italic: true },
    );

    expect(next.data.appliedInlineStyle).toEqual({
      bold: false,
      italic: true,
      strikethrough: false,
      underline: false,
    });
  });

  it('toggle italic off: appliedInlineStyle.italic = false', () => {
    const block = makeBlock({
      appliedInlineStyle: {
        bold: false,
        italic: true,
        strikethrough: false,
        underline: false,
      },
    });

    const next = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, italic: false }),
      { italic: false },
    );

    expect(next.data.appliedInlineStyle).toEqual({
      bold: false,
      italic: false,
      strikethrough: false,
      underline: false,
    });
  });

  it('toggle bold on while italic already on: 两者都为 true', () => {
    const block = makeBlock({
      appliedInlineStyle: {
        bold: false,
        italic: true,
        strikethrough: false,
        underline: false,
      },
    });

    const next = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, bold: true }),
      { bold: true },
    );

    expect(next.data.appliedInlineStyle).toEqual({
      bold: true,
      italic: true, // 保留原值
      strikethrough: false,
      underline: false,
    });
  });

  it('不传 appliedOverride: appliedInlineStyle 保持原值不动', () => {
    const block = makeBlock({
      appliedInlineStyle: {
        bold: true,
        italic: true,
        strikethrough: false,
        underline: false,
      },
    });

    const next = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, bold: false }),
      // 不传 appliedOverride
    );

    expect(next.data.appliedInlineStyle).toEqual({
      bold: true, // 保持原值
      italic: true,
      strikethrough: false,
      underline: false,
    });
  });

  it('block 无 appliedInlineStyle 时首次 toggle: 未操作字段保持未设置', () => {
    const block = makeBlock({ appliedInlineStyle: undefined });

    const next = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, underline: true }),
      { underline: true },
    );

    expect(next.data.appliedInlineStyle).toEqual({
      underline: true,
    });
  });

  it('连续 toggle italic on→off→on 最终 appliedInlineStyle.italic = true', () => {
    let block = makeBlock({ appliedInlineStyle: undefined });

    // Toggle on
    block = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, italic: true }),
      { italic: true },
    );
    expect(block.data.appliedInlineStyle?.italic).toBe(true);

    // Toggle off
    block = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, italic: false }),
      { italic: false },
    );
    expect(block.data.appliedInlineStyle?.italic).toBe(false);

    // Toggle on again
    block = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, italic: true }),
      { italic: true },
    );
    expect(block.data.appliedInlineStyle?.italic).toBe(true);
  });

  it('runs 样式与 block.style 同步更新', () => {
    const block = makeBlock({
      appliedInlineStyle: {
        bold: false,
        italic: false,
        strikethrough: false,
        underline: false,
      },
    });

    const next = applyUniformStyleToWholeBlock(
      block,
      current => ({ ...current, italic: true }),
      { italic: true },
    );

    // block.style 更新
    expect(next.data.style.italic).toBe(true);
    // runs 中所有 run 的 style 也更新
    expect(next.data.runs.every(r => r.style.italic === true)).toBe(true);
  });
});

describe('BIUS tile active state logic (primary/fallback pattern)', () => {
  /**
   * 模拟 EditorTypographyDrawer 的 tile active 逻辑：
   * - appliedInlineStyle 有值时用它（primary）
   * - appliedInlineStyle 无值时用 uniformBlockStyle（fallback）
   */
  function tileActive(
    appliedInlineStyle: { italic: boolean } | undefined,
    uniformBlockStyle: { italic: boolean },
  ): boolean {
    return appliedInlineStyle?.italic != null
      ? appliedInlineStyle.italic === true
      : uniformBlockStyle.italic === true;
  }

  it('从未从抽屉 toggle 过 (appliedInlineStyle=undefined): 用 uniformBlockStyle', () => {
    expect(tileActive(undefined, { italic: true })).toBe(true);
    expect(tileActive(undefined, { italic: false })).toBe(false);
  });

  it('从抽屉 toggle on 过: appliedInlineStyle.italic=true → active', () => {
    expect(tileActive({ italic: true }, { italic: false })).toBe(true);
  });

  it('从抽屉 toggle off 过: appliedInlineStyle.italic=false → inactive', () => {
    expect(tileActive({ italic: false }, { italic: true })).toBe(false);
  });

  it('从抽屉 toggle off 后 uniformBlockStyle 仍为 true (SUPPRESSED): 仍 inactive', () => {
    // 核心场景：onChangeHtml SUPPRESSED 导致 runs 未更新，uniformBlockStyle 仍为 true
    // 但 appliedInlineStyle=false（抽屉触发过 toggle off），tile 应 inactive
    expect(tileActive({ italic: false }, { italic: true })).toBe(false);
  });
});

describe('Bold tile active logic (heading exception)', () => {
  /**
   * 模拟 EditorTypographyDrawer 的 Bold tile active 逻辑：
   * - appliedInlineStyle 有值时用它（primary），heading 段例外用 uniformBlockStyle
   * - appliedInlineStyle 无值时用 uniformBlockStyle（fallback）
   */
  function boldTileActive(
    appliedInlineStyle: { bold: boolean } | undefined,
    uniformBlockStyle: { bold: boolean },
    isHeadingBlock: boolean,
  ): boolean {
    if (appliedInlineStyle?.bold != null) {
      return (
        appliedInlineStyle.bold === true ||
        (isHeadingBlock && uniformBlockStyle.bold === true)
      );
    }
    return uniformBlockStyle.bold === true;
  }

  it('普通段 + 从未 toggle: uniformBlockStyle.bold=true → active', () => {
    expect(boldTileActive(undefined, { bold: true }, false)).toBe(true);
  });

  it('普通段 + toggle off: appliedInlineStyle.bold=false → inactive', () => {
    expect(boldTileActive({ bold: false }, { bold: true }, false)).toBe(false);
  });

  it('heading 段 + toggle off: appliedInlineStyle.bold=false 但 heading 视觉粗 → active', () => {
    expect(boldTileActive({ bold: false }, { bold: true }, true)).toBe(true);
  });

  it('heading 段 + 从未 toggle: uniformBlockStyle.bold=true → active', () => {
    expect(boldTileActive(undefined, { bold: true }, true)).toBe(true);
  });

  it('heading 段 + toggle on: appliedInlineStyle.bold=true → active', () => {
    expect(boldTileActive({ bold: true }, { bold: true }, true)).toBe(true);
  });
});

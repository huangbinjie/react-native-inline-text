import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/edit/constants';
import { buildRichTextNodesFromEditorBlock } from 'react-native-block-editor/editor/edit/utils';

import {
  buildEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from "@package-test/components/molecules/editor-widgets/text/nativeTextCodec";
import { createTextBlock } from "@package-test/components/molecules/editor-widgets/text/textBlockFactory";
import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

import { createEditorWidgetRegistry } from "../../jest/rteRegistry";
import { createTableBlock } from "@package-test/components/molecules/editor-widgets/structure/table/tableBuilder";
import type { EditorTableBlock } from "@package-test/components/molecules/editor-widgets/structure/table/types";

describe('RichTextEditor.utils link html', () => {
  it('builds enriched link html with standard quoted href attributes', () => {
    const block = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      runs: [
        {
          link: { text: 'Baidu', url: 'baidu.com' },
          style: {
            ...DEFAULT_EDITOR_TEXT_STYLE,
            strikethrough: true,
          },
          text: 'Baidu',
        },
      ],
    });

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      '<html><p><a href="baidu.com"><s>Baidu</s></a></p></html>',
    );
  });

  it('parses standard quoted href attributes without keeping wrapping quotes', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      '<p><a href="baidu.com"><s>Baidu</s></a></p>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );

    expect(parsed.text).toBe('Baidu');
    expect(parsed.runs).toMatchObject([
      {
        link: { text: 'Baidu', url: 'baidu.com' },
        style: {
          strikethrough: true,
        },
        text: 'Baidu',
      },
    ]);
  });

  it('keeps compatibility with legacy escaped href attributes', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      '<p><a href=\\"baidu.com\\">Baidu</a></p>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );

    expect(parsed.runs).toMatchObject([
      {
        link: { text: 'Baidu', url: 'baidu.com' },
        text: 'Baidu',
      },
    ]);
  });
});

describe('RichTextEditor.utils text alignment', () => {
  it('omits style attribute when align is left (default)', () => {
    const block = createTextBlock(
      '',
      { ...DEFAULT_EDITOR_TEXT_STYLE, align: 'left' },
      {
        runs: [
          {
            style: DEFAULT_EDITOR_TEXT_STYLE,
            text: 'Hi',
          },
        ],
      },
    );

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      '<html><p>Hi</p></html>',
    );
  });

  it('injects ` style="text-align: center"` (space after colon) matching native serialization', () => {
    const block = createTextBlock(
      '',
      { ...DEFAULT_EDITOR_TEXT_STYLE, align: 'center' },
      {
        runs: [
          {
            style: DEFAULT_EDITOR_TEXT_STYLE,
            text: 'Hi',
          },
        ],
      },
    );

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      '<html><p style="text-align: center">Hi</p></html>',
    );
  });

  it('injects style for right alignment, also for plain-text block path', () => {
    const block = createTextBlock(
      '',
      { ...DEFAULT_EDITOR_TEXT_STYLE, align: 'right' },
      { runs: [] },
    );
    block.data.text = 'Hi';

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      '<html><p style="text-align: right">Hi</p></html>',
    );
  });
});

describe('RichTextEditor.utils paragraph indent', () => {
  it('omits indent prefix when sourceNode.indent is missing or 0', () => {
    const block = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      runs: [
        {
          style: DEFAULT_EDITOR_TEXT_STYLE,
          text: 'Hi',
        },
      ],
    });

    // createTextBlock 默认无 sourceNode → 不应输出前导空格
    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      '<html><p>Hi</p></html>',
    );
  });

  it('injects \u00A0 NBSP prefix (×2 per level) when sourceNode.indent > 0', () => {
    // 必须是真实的 \u00A0 字符：原生 HtmlParser 不解码 `&nbsp;` 实体，
    // 直接用字符文本才能被 native 文本组件渲染为不间断空格。
    const nbsp = '\u00A0';
    const block = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      runs: [
        {
          style: DEFAULT_EDITOR_TEXT_STYLE,
          text: 'Hi',
        },
      ],
      sourceNode: { indent: 1, type: 'katana-paragraph' },
    });

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      `<html><p>${nbsp}${nbsp}Hi</p></html>`,
    );
  });

  it('scales prefix length with indent level (level 2 → 4 NBSP)', () => {
    const block = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      runs: [
        {
          style: DEFAULT_EDITOR_TEXT_STYLE,
          text: 'Hi',
        },
      ],
      sourceNode: { indent: 2, type: 'katana-paragraph' },
    });

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      '<html><p>\u00A0\u00A0\u00A0\u00A0Hi</p></html>',
    );
  });

  it('combines indent prefix with text-align style', () => {
    const block = createTextBlock(
      '',
      { ...DEFAULT_EDITOR_TEXT_STYLE, align: 'center' },
      {
        runs: [
          {
            style: { ...DEFAULT_EDITOR_TEXT_STYLE, align: 'center' },
            text: 'Hi',
          },
        ],
        sourceNode: { indent: 1, type: 'katana-paragraph' },
      },
    );

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      '<html><p style="text-align: center">\u00A0\u00A0Hi</p></html>',
    );
  });

  it('strips leading NBSP and exposes indent in parsed result', () => {
    // 反序列化输入也应是真实的 \u00A0（native onChange 输出路径）
    const parsed = parseEnrichedHtmlToTextBlock(
      '<p>\u00A0\u00A0Hi</p>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );

    expect(parsed).toMatchObject({
      indent: 1,
      text: 'Hi',
    });
    expect(parsed.runs[0]?.text).toBe('Hi');
  });

  it('leaves indent 0 when no leading NBSP present', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      '<p>Hi</p>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );

    expect(parsed.indent).toBe(0);
    expect(parsed.text).toBe('Hi');
  });
});

describe('RichTextEditor.utils inline color', () => {
  it('serializes explicit black so a previous color can be reset', () => {
    const block = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      runs: [
        {
          style: { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#000' },
          text: 'Hi',
        },
      ],
    });

    block.data.runs[0].colorExplicit = true;
    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      '<html><p><span style="color: #000">Hi</span></p></html>',
    );
  });

  it('serializes non-default color as <span style="color: ...">', () => {
    const block = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      runs: [
        {
          style: { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#e91e63' },
          text: 'Pink',
        },
      ],
    });

    expect(buildEnrichedHtmlFromTextBlock(block.data)).toBe(
      '<html><p><span style="color: #e91e63">Pink</span></p></html>',
    );
  });

  it('parses <span style="color: ..."> back into run.style.color', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      '<p><span style="color: #e91e63">Pink</span></p>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );

    expect(parsed.runs).toMatchObject([
      {
        style: expect.objectContaining({ color: '#e91e63' }),
        text: 'Pink',
      },
    ]);
  });

  it('handles nested <span> color overrides (inner wins, popped on close)', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      '<p><span style="color: #e91e63">a<span style="color: #2196f3">b</span>c</span></p>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );

    // a=粉 b=蓝 c=粉（外层栈成本色被内层覆盖）
    expect(parsed.runs.map(r => r.style.color)).toEqual([
      '#e91e63',
      '#2196f3',
      '#e91e63',
    ]);
  });

  it('matches case-insensitive attribute quote variants (single quotes)', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      "<p><span style='color: #E91E63'>Pink</span></p>",
      DEFAULT_EDITOR_TEXT_STYLE,
    );

    expect(parsed.runs[0]?.style.color).toBe('#E91E63');
  });

  it('ignores <span> without color (style 属性缺失)', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      '<p><span>Plain</span></p>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );

    // 没 color 信息 → 回落到 fallbackStyle.color（DEFAULT 里未设 → undefined）
    expect(parsed.runs[0]?.style.color).toBeUndefined();
  });
});

describe('RichTextEditor.utils quote + color round-trip', () => {
  // quote 视觉由 React 外壳承担，序列化给 native 时永远不带 <blockquote>，
  // 这样 iOS BlockQuoteStyle.applyStyling 不会触发、不会覆盖用户色。
  it('serializes blockQuote=true as a non-blockquote html (visual owned by React)', () => {
    const baseBlock = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      runs: [
        {
          style: { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#e91e63' },
          text: 'Quote',
        },
      ],
    });
    const block: EditorTextBlock = {
      ...baseBlock,
      data: { ...baseBlock.data, blockQuote: true },
    };

    const html = buildEnrichedHtmlFromTextBlock(block.data);
    expect(html).toBe(
      '<html><p><span style="color: #e91e63">Quote</span></p></html>',
    );
  });

  // 反向兼容：parser 仍能识别 <blockquote> 输入（万一旧 bodyJson / native
  // 偶然返回了带 blockquote 的 HTML，要把 blockQuote=true 还原到状态），
  // 保证向后兼容不丢数据。
  it('parses incoming <blockquote> wrapper back as blockQuote=true', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      '<html><blockquote><p>Quote</p></blockquote></html>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );
    expect(parsed.blockQuote).toBe(true);
    expect(parsed.runs).toMatchObject([{ text: 'Quote' }]);
  });

  // 用户场景的处理：先有红字 → toggle quote（在 React 层，序列化无 blockquote）→
  // native onChangeHtml 报回无 blockquote 的 HTML → parser 输出 blockQuote=false。
  // 由于 blockQuote 的 source-of-truth 是 React state（block.blockQuote），
  // 解析得到的 false 会被 React state 覆盖，color 由 fallbackStyle 保留。
  it('preserves color when input html has no blockquote but fallbackStyle has color', () => {
    const fallback = { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#e91e63' };

    const parsed = parseEnrichedHtmlToTextBlock(
      '<html><p><span style="color: #e91e63">Quote</span></p></html>',
      fallback,
    );

    expect(parsed.blockQuote).toBe(false);
    expect(parsed.runs).toMatchObject([
      {
        style: expect.objectContaining({ color: '#e91e63' }),
        text: 'Quote',
      },
    ]);
  });

  // iOS HtmlParser 忽略 <span>，onChangeHtml 实际报回的 HTML 不带 color span。
  // 此时 fallbackStyle（= currentBlock.style）必须承担起「保留 color」的责任，
  // 否则 React state 的红字会跟 visual quote 灰色混淆。
  it('keeps color from fallbackStyle when native reports quote html without color span', () => {
    const fallback = { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#e91e63' };

    const parsed = parseEnrichedHtmlToTextBlock(
      '<html><blockquote><h1>Quote</h1></blockquote></html>',
      fallback,
    );

    expect(parsed.blockQuote).toBe(true);
    expect(parsed.heading).toBe('h1');
    expect(parsed.runs).toMatchObject([
      {
        style: expect.objectContaining({ color: '#e91e63' }),
        text: 'Quote',
      },
    ]);
  });

  // 反选 quote：原生输出 `<html><h1>Quote</h1></html>`（无 span 无 quote），
  // 此时 blockQuote 应回 false，但 color 仍由 fallbackStyle 保留。
  it('clears blockQuote and keeps color when unquoting (no span in html)', () => {
    const fallback = { ...DEFAULT_EDITOR_TEXT_STYLE, color: '#e91e63' };

    const parsed = parseEnrichedHtmlToTextBlock(
      '<html><h1>Quote</h1></html>',
      fallback,
    );

    expect(parsed.blockQuote).toBe(false);
    expect(parsed.heading).toBe('h1');
    expect(parsed.runs).toMatchObject([
      {
        style: expect.objectContaining({ color: '#e91e63' }),
        text: 'Quote',
      },
    ]);
  });
});

describe('RichTextEditor.utils table cell serialization', () => {
  it('assigns runtime identities to table rows and cells without serializing them', () => {
    const block = createTableBlock({
      children: [
        {
          children: [
            { children: [], type: 'katana-table-cell' },
            { children: [], type: 'katana-table-cell' },
          ],
          type: 'katana-table-row',
        },
        {
          children: [{ children: [], type: 'katana-table-cell' }],
          type: 'katana-table-row',
        },
      ],
      type: 'katana-table',
    });

    const rowIds = block.data.rows.map(row => row.id);
    const cellIds = block.data.rows.flatMap(row =>
      row.cells.map(cell => cell.id),
    );
    expect(new Set(rowIds).size).toBe(rowIds.length);
    expect(new Set(cellIds).size).toBe(cellIds.length);

    const [serialized] = buildRichTextNodesFromEditorBlock(
      block,
      createEditorWidgetRegistry(),
    );
    expect(JSON.stringify(serialized)).not.toContain('table-row-');
    expect(JSON.stringify(serialized)).not.toContain('table-cell-');
  });

  it('serializes edited cell html into rich table children', () => {
    const tableBlock: EditorTableBlock = {
      id: 'table-1',
      widgetKey: 'table',
      data: {
        colCount: 1,
        rows: [
          {
            id: 'row-1',
            cells: [
              {
                id: 'cell-1',
                html: '<html><p><span style="color: #e91e63"><a href="https://example.com">Pink</a></span></p></html>',
                text: 'Pink',
              },
            ],
          },
        ],
        sourceNode: { type: 'katana-table', width: '100%' },
        width: '100%',
      },
    };

    const [tableNode] = buildRichTextNodesFromEditorBlock(
      tableBlock,
      createEditorWidgetRegistry(),
    );
    const cellChildren = tableNode.children?.[0]?.children?.[0]?.children;

    expect(cellChildren).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          children: expect.arrayContaining([
            expect.objectContaining({
              children: [
                expect.objectContaining({
                  style: expect.stringContaining('color: #e91e63'),
                  text: 'Pink',
                  type: 'extended-text',
                }),
              ],
              type: 'link',
              url: 'https://example.com',
            }),
          ]),
          type: 'katana-paragraph',
        }),
      ]),
    );
  });

  it('keeps original table cell metadata when the cell is untouched', () => {
    const tableBlock: EditorTableBlock = {
      id: 'table-1',
      widgetKey: 'table',
      data: {
        colCount: 1,
        rows: [
          {
            id: 'row-1',
            cells: [
              {
                id: 'cell-1',
                sourceNode: {
                  cellWidth: '50%',
                  headerState: 3,
                  type: 'katana-table-cell',
                },
                text: 'Header',
              },
            ],
            sourceNode: { type: 'katana-table-row', version: 1 },
          },
        ],
        sourceNode: { type: 'katana-table', width: '100%' },
        width: '100%',
      },
    };

    const [tableNode] = buildRichTextNodesFromEditorBlock(
      tableBlock,
      createEditorWidgetRegistry(),
    );
    const cellNode = tableNode.children?.[0]?.children?.[0];

    expect(cellNode).toMatchObject({
      cellWidth: '50%',
      headerState: 3,
      type: 'katana-table-cell',
    });
  });
});

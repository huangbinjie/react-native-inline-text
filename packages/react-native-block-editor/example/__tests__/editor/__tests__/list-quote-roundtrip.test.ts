/**
 * List / Quote round-trip 测试：EditorBlock[] → bodyJson → EditorBlock[]。
 *
 * Solution 3（first-class list）：
 * - list 是 EditorTextBlock 的一等公民字段 (`listType: 'bullet' | 'number' | null`)，
 *   由 React 渲染 marker，native 永不参与 list paragraphStyle。
 * - quote 是持久化的 `block.data.blockQuote`（不再是 session-only marker）。
 *
 * 这两个特性必须能在 serialize + deserialize 全程往返稳定（listType 不丢失、
 * quote 不丢失、与 heading 互斥关系正确）。
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import { buildEditorBodyJson } from 'react-native-block-editor/editor/edit/utils';

import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import { createTextBlock } from "@package-test/components/molecules/editor-widgets/text/textBlockFactory";
import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

import { createEditorWidgetRegistry } from "../../../jest/rteRegistry";

function expectAllText(blocks: unknown[]): asserts blocks is EditorTextBlock[] {
  for (const b of blocks) {
    expect((b as { widgetKey?: string }).widgetKey).toBe('text');
  }
}

describe('List round-trip — bullet/number」,header,quote 互斥', () => {
  it('nested list item children become separate level-aware blocks and restore nested wire shape', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            children: [
              {
                children: [
                  { text: 'Parent', type: 'extended-text' },
                  { type: 'linebreak' },
                  {
                    children: [
                      {
                        children: [{ text: 'Child', type: 'extended-text' }],
                        indent: 1,
                        type: 'extended-listitem',
                        value: 1,
                      },
                    ],
                    listType: 'number',
                    tag: 'ol',
                    type: 'list',
                  },
                ],
                indent: 0,
                type: 'extended-listitem',
                value: 1,
              },
            ],
            listType: 'bullet',
            tag: 'ul',
            type: 'list',
          },
        ],
        type: 'root',
      },
    });

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const textBlocks = restored as EditorTextBlock[];
    expect(textBlocks.map(block => block.data.text)).toEqual([
      'Parent',
      'Child',
    ]);
    expect(textBlocks.map(block => block.data.listLevel)).toEqual([0, 1]);
    expect(textBlocks.map(block => block.data.listType)).toEqual([
      'bullet',
      'number',
    ]);

    const serialized = JSON.parse(
      buildEditorBodyJson(restored, createEditorWidgetRegistry()),
    );
    const parentItem = serialized.root.children[0].children[0];
    expect(parentItem.children[2].type).toBe('list');
    expect(parentItem.children[2].listType).toBe('number');
    expect(parentItem.children[2].indent).toBe(0);
    expect(parentItem.children[2].children[0].indent).toBe(1);
  });

  it('flat indent list items keep their level when serialized after editing', () => {
    const blocks = [
      createTextBlock('Parent', DEFAULT_EDITOR_TEXT_STYLE, {
        listLevel: 0,
        listType: 'bullet',
      }),
      createTextBlock('Child', DEFAULT_EDITOR_TEXT_STYLE, {
        listLevel: 1,
        listType: 'bullet',
      }),
    ];

    const serialized = JSON.parse(
      buildEditorBodyJson(blocks, createEditorWidgetRegistry()),
    );
    expect(serialized.root.children).toHaveLength(1);
    expect(
      serialized.root.children[0].children.map(
        (item: { indent: number }) => item.indent,
      ),
    ).toEqual([0, 1]);
    expect(
      serialized.root.children[0].children.map(
        (item: { value: number }) => item.value,
      ),
    ).toEqual([1, 1]);
  });

  it('preserves an empty list host that owns a nested list', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            children: [
              {
                children: [{ text: 'Parent', type: 'extended-text' }],
                indent: 0,
                type: 'extended-listitem',
                value: 1,
              },
              {
                children: [
                  {
                    children: [
                      {
                        children: [{ text: 'Child', type: 'extended-text' }],
                        indent: 1,
                        type: 'extended-listitem',
                        value: 1,
                      },
                    ],
                    listType: 'number',
                    tag: 'ol',
                    type: 'list',
                  },
                ],
                indent: 0,
                type: 'extended-listitem',
                value: 2,
              },
            ],
            listType: 'bullet',
            tag: 'ul',
            type: 'list',
          },
        ],
        type: 'root',
      },
    });

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const textBlocks = restored as EditorTextBlock[];
    expect(textBlocks.map(block => block.data.text)).toEqual([
      'Parent',
      '',
      'Child',
    ]);
    expect(textBlocks.map(block => block.data.listHost)).toEqual([
      false,
      true,
      false,
    ]);

    const serialized = JSON.parse(
      buildEditorBodyJson(restored, createEditorWidgetRegistry()),
    );
    const host = serialized.root.children[0].children[1];
    expect(host.children[0].type).toBe('list');
    expect(host.children[0].children[0].indent).toBe(1);
  });

  it('连续两个 bullet list block → list node (ul) → 还原成 2 个 bullet block', () => {
    const blocks = [
      createTextBlock('First', DEFAULT_EDITOR_TEXT_STYLE, {
        listType: 'bullet',
        dirty: true,
      }),
      createTextBlock('Second', DEFAULT_EDITOR_TEXT_STYLE, {
        listType: 'bullet',
        dirty: true,
      }),
    ];

    const bodyJson = buildEditorBodyJson(blocks, createEditorWidgetRegistry());

    // bodyJson 中应该出现 ul 列表
    expect(bodyJson).toContain('"tag":"ul"');
    expect(bodyJson).toContain('"listType":"bullet"');

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const textBlocks = restored as EditorTextBlock[];

    // 两个 bullet block
    expect(textBlocks).toHaveLength(2);
    expect(textBlocks[0].data.listType).toBe('bullet');
    expect(textBlocks[1].data.listType).toBe('bullet');
    expect(textBlocks[0].data.heading).toBeNull();
    expect(textBlocks[0].data.blockQuote).not.toBe(true);
  });

  it('number list → list node (ol) + listType:"number" 还原为 number block', () => {
    const blocks = [
      createTextBlock('One', DEFAULT_EDITOR_TEXT_STYLE, {
        listType: 'number',
        dirty: true,
      }),
    ];

    const bodyJson = buildEditorBodyJson(blocks, createEditorWidgetRegistry());

    expect(bodyJson).toContain('"tag":"ol"');
    expect(bodyJson).toContain('"listType":"number"');

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    expect((restored as EditorTextBlock[])[0].data.listType).toBe('number');
  });

  it('bullet 之后跟 number → 两个独立 list node', () => {
    const blocks = [
      createTextBlock('B', DEFAULT_EDITOR_TEXT_STYLE, {
        listType: 'bullet',
        dirty: true,
      }),
      createTextBlock('N', DEFAULT_EDITOR_TEXT_STYLE, {
        listType: 'number',
        dirty: true,
      }),
    ];

    const bodyJson = buildEditorBodyJson(blocks, createEditorWidgetRegistry());
    expect(bodyJson).toContain('"tag":"ul"');
    expect(bodyJson).toContain('"tag":"ol"');

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const textBlocks = restored as EditorTextBlock[];
    expect(textBlocks[0].data.listType).toBe('bullet');
    expect(textBlocks[1].data.listType).toBe('number');
  });

  it('list block 之后跟普通 paragraph → list 段结束，paragraph 不带 listType', () => {
    const blocks = [
      createTextBlock('Item', DEFAULT_EDITOR_TEXT_STYLE, {
        listType: 'bullet',
        dirty: true,
      }),
      createTextBlock('Plain paragraph', DEFAULT_EDITOR_TEXT_STYLE, {
        dirty: true,
      }),
    ];

    const bodyJson = buildEditorBodyJson(blocks, createEditorWidgetRegistry());

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const textBlocks = restored as EditorTextBlock[];
    expect(textBlocks[0].data.listType).toBe('bullet');
    expect(textBlocks[1].data.listType).toBeNull();
  });
});

describe('Quote round-trip — block.data.blockQuote 持久化', () => {
  it('单个 quote block → extended-quote node → 还原成 quote block', () => {
    const blocks = [
      createTextBlock('wisdom', DEFAULT_EDITOR_TEXT_STYLE, {
        blockQuote: true,
        dirty: true,
      }),
    ];

    const bodyJson = buildEditorBodyJson(blocks, createEditorWidgetRegistry());
    expect(bodyJson.toLowerCase()).toContain('extended-quote');

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const textBlocks = restored as EditorTextBlock[];
    expect(textBlocks[0].data.blockQuote).toBe(true);
    // quote 不应该是 list，也不应该是 heading
    expect(textBlocks[0].data.listType).toBeNull();
    expect(textBlocks[0].data.heading).toBeNull();
  });

  it('quote 与 paragraph 混排 → 不互相干扰', () => {
    const blocks = [
      createTextBlock('intro', DEFAULT_EDITOR_TEXT_STYLE, { dirty: true }),
      createTextBlock('quoted', DEFAULT_EDITOR_TEXT_STYLE, {
        blockQuote: true,
        dirty: true,
      }),
      createTextBlock('outro', DEFAULT_EDITOR_TEXT_STYLE, { dirty: true }),
    ];

    const bodyJson = buildEditorBodyJson(blocks, createEditorWidgetRegistry());

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const textBlocks = restored as EditorTextBlock[];
    expect(textBlocks[0].data.blockQuote).not.toBe(true);
    expect(textBlocks[1].data.blockQuote).toBe(true);
    expect(textBlocks[2].data.blockQuote).not.toBe(true);
  });
});

describe('Quote/List — align 写在内层 katana-paragraph 应被反序列化读到', () => {
  /**
   * Web Lexical 的写入约定：align 写在 quote/listitem **包裹节点的内层
   * katana-paragraph** 上，而不是 wrapper (extended-quote/extended-listitem)
   * 节点本身。早期实现对齐 fallback 只读 wrapper.style，导致 wrapper.style
   * 里没 text-align 时 align 永远是 'left'，用户存过 center 的 quote/list 段
   * 加载后丢失。
   *
   * 这两条回归测试**直接**测试 createEditorBlocksFromBodyJson 对内层
   * katana-paragraph 的 align 解析（不依赖 native），break 即对应 fix 失效。
   */

  it('extended-quote 内层 katana-paragraph.style text-align:center → block.data.style.align === center', () => {
    // 与生产环境用户提供的 bodyJson 形态完全一致（仅 trim 不必要字段）
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            type: 'extended-quote',
            style: 'font-size: 1rem;',
            children: [
              {
                type: 'katana-paragraph',
                style: 'text-align: center;',
                children: [
                  {
                    format: 0,
                    text: 'quote me',
                    type: 'extended-text',
                  },
                ],
              },
            ],
          },
        ],
        type: 'root',
      },
    });

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const [block] = restored as EditorTextBlock[];
    expect(block.data.blockQuote).toBe(true);
    expect(block.data.text).toBe('quote me');
    expect(block.data.style.align).toBe('center');
  });

  it('extended-listitem 内层 katana-paragraph.style text-align:right → block.data.style.align === right', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            type: 'list',
            tag: 'ol',
            listType: 'number',
            children: [
              {
                type: 'extended-listitem',
                value: 1,
                children: [
                  {
                    type: 'katana-paragraph',
                    style: 'text-align: right;',
                    children: [
                      {
                        format: 0,
                        text: 'right item',
                        type: 'extended-text',
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
        type: 'root',
      },
    });

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const [block] = restored as EditorTextBlock[];
    expect(block.data.listType).toBe('number');
    expect(block.data.text).toBe('right item');
    expect(block.data.style.align).toBe('right');
  });

  it('extended-quote wrapper 显式 text-align:left（覆盖 inner paragraph center）→ 外层胜出', () => {
    // 防止「fallback 链把外层 left 当成未命中、被 inner center 反向覆盖」的
    // 优先级 bug。只有外层**未声明** align 时才 fallback 到 inner paragraph。
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            type: 'extended-quote',
            style: 'text-align: left;', // ★ 显式 left，必须胜出
            children: [
              {
                type: 'katana-paragraph',
                style: 'text-align: center;', // 不可反向覆盖
                children: [
                  {
                    format: 0,
                    text: 'should be left',
                    type: 'extended-text',
                  },
                ],
              },
            ],
          },
        ],
        type: 'root',
      },
    });

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const [block] = restored as EditorTextBlock[];
    expect(block.data.style.align).toBe('left');
  });

  it('extended-listitem 外层 format:"center"（Web Lexical 约定）→ block.data.style.align === center', () => {
    // Web Lexical 把 listitem 的 align 写在外层 `extended-listitem.format` 字段
    // (Lexical ElementFormat), 不在 inner katana-paragraph.style。App 必须能读
    // 回 Web 产出的 list JSON, 否则 list center/right 保存后回来变成 left。
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            type: 'list',
            tag: 'ol',
            listType: 'number',
            children: [
              {
                type: 'extended-listitem',
                value: 1,
                format: 'center', // ← Web 在这里写 align
                children: [
                  {
                    type: 'katana-paragraph',
                    children: [
                      {
                        format: 0,
                        text: 'centered item',
                        type: 'extended-text',
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
        type: 'root',
      },
    });

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const [block] = restored as EditorTextBlock[];
    expect(block.data.listType).toBe('number');
    expect(block.data.text).toBe('centered item');
    expect(block.data.style.align).toBe('center');
  });

  it('quote/listitem 都没声明 align → 回落默认 left（向后兼容）', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            type: 'extended-quote',
            children: [
              {
                type: 'katana-paragraph',
                children: [
                  {
                    format: 0,
                    text: 'no align anywhere',
                    type: 'extended-text',
                  },
                ],
              },
            ],
          },
        ],
        type: 'root',
      },
    });

    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const [block] = restored as EditorTextBlock[];
    expect(block.data.style.align).toBe('left');
  });

  it('list block style.align=center → 序列化为 extended-listitem.format:"center"（与 Web Lexical 输出约定一致）', () => {
    // Web Lexical 把 listitem 的 align 输出到外层 extended-listitem.format
    // (Lexical ElementFormat 字符串 "left"|"center"|"right"|"justify"),
    // 不在内层 katana-paragraph.style —— Web 不读 inner paragraph.style 的 text-align,
    // 所以 App 必须把 align 写到 listitem.format Web 才能识别。
    const blocks = [
      createTextBlock(
        'centered item',
        { ...DEFAULT_EDITOR_TEXT_STYLE, align: 'center' },
        { listType: 'number', dirty: true },
      ),
    ];

    const bodyJson = buildEditorBodyJson(blocks, createEditorWidgetRegistry());

    // 外层 extended-listitem 应该带 format:"center"
    expect(bodyJson).toContain('"type":"extended-listitem"');
    expect(bodyJson).toContain('"format":"center"');
    // 内层 katana-paragraph 不应再带 text-align: center（避免 Web 误读为 left）
    expect(bodyJson).not.toContain('"text-align: center"');

    // round-trip 还能读回 center
    const restored = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );
    expectAllText(restored);
    const [restoredBlock] = restored as EditorTextBlock[];
    expect(restoredBlock.data.listType).toBe('number');
    expect(restoredBlock.data.style.align).toBe('center');
  });
});

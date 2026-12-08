import type { EditorTextBlockData } from '@package-test/components/molecules/editor-widgets/text/types';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/edit/constants';
import { buildEditorBodyJson } from 'react-native-block-editor/editor/edit/utils';
import { buildBodyJsonFromEditorBlocks } from 'react-native-block-editor/editor/serialization/serialize';

/**
 * html-leak.test — HTML 泄漏 bug 调查。
 * 验证序列化管道中不会把 HTML 字符串作为 text 字段输出。
 */
import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import {
  buildEnrichedHtmlFromTextBlock,
  parseEnrichedHtmlToTextBlock,
} from '@package-test/components/molecules/editor-widgets/text/nativeTextCodec';
import { createTextBlock } from '@package-test/components/molecules/editor-widgets/text/textBlockFactory';

import { createRteWidgetDefinition } from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';

import { createEditorWidgetRegistry } from '../../../jest/rteRegistry';

function findHtmlLeak(nodes: any[]): string | null {
  for (const node of nodes) {
    if (node.text && /<[^>]+>/.test(node.text)) {
      return `HTML leak: node.text = "${node.text}"`;
    }
    if (node.children) {
      const leak = findHtmlLeak(node.children);
      if (leak) return leak;
    }
  }
  return null;
}

describe('HTML leak bug investigation', () => {
  it('empty block after an unknown external block: no HTML in bodyJson', () => {
    const emptyBlock = createTextBlock('');
    const imageBlock = { id: 'fixture', widgetKey: 'fixture', data: {} };
    const registry = createEditorWidgetRegistry();
    registry.register(createRteWidgetDefinition({
      key: 'fixture', wireType: 'fixture', kind: 'block', component: () => null,
      encode: () => ({ type: 'fixture' }),
    }));
    const bodyJson = buildEditorBodyJson(
      [imageBlock, emptyBlock],
      registry,
    );
    const parsed = JSON.parse(bodyJson);

    expect(findHtmlLeak(parsed.root.children)).toBeNull();
  });

  it('parseEnrichedHtmlToTextBlock handles <p><br/><br/></p>', () => {
    const parsed = parseEnrichedHtmlToTextBlock(
      '<p><br/><br/></p>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );
    expect(parsed.text).toBe('\n\n');
  });

  it('block with \\n\\n runs: no HTML in bodyJson', () => {
    const { runs } = parseEnrichedHtmlToTextBlock(
      '<p><br/><br/></p>',
      DEFAULT_EDITOR_TEXT_STYLE,
    );
    const blockFromHtml = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      runs,
    });
    const bodyJson = buildEditorBodyJson(
      [blockFromHtml],
      createEditorWidgetRegistry(),
    );
    const parsed = JSON.parse(bodyJson);

    expect(findHtmlLeak(parsed.root.children)).toBeNull();
  });

  it('block with sourceNode and dirty=false now rebuilds from runs (no leak)', () => {
    // Simulate a sourceNode that has HTML in text (bad data from backend)
    const badSourceNode = {
      type: 'katana-paragraph',
      style: '',
      children: [
        {
          type: 'extended-text',
          text: '<p><br/><br/></p>',
          format: 0,
          style: '',
        },
      ],
    };

    const blockFromSource = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      sourceNode: badSourceNode as any,
      runs: [{ text: '', style: DEFAULT_EDITOR_TEXT_STYLE, link: null }],
    });
    // Make it NOT dirty — previously this would preserve sourceNode with HTML leak,
    // now it rebuilds from runs so no leak.
    const notDirtyBlock = { ...blockFromSource, dirty: false };

    const bodyJson = buildEditorBodyJson(
      [notDirtyBlock],
      createEditorWidgetRegistry(),
    );
    const parsed = JSON.parse(bodyJson);

    // After fix: text blocks always rebuild from runs, never round-trip sourceNode
    expect(findHtmlLeak(parsed.root.children)).toBeNull();
  });

  it('block with sourceNode and dirty=true rebuilds from runs', () => {
    const badSourceNode = {
      type: 'katana-paragraph',
      style: '',
      children: [
        {
          type: 'extended-text',
          text: '<p><br/><br/></p>',
          format: 0,
          style: '',
        },
      ],
    };

    const blockFromSource = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
      sourceNode: badSourceNode as any,
      runs: [{ text: '', style: DEFAULT_EDITOR_TEXT_STYLE, link: null }],
    });
    // Make it dirty so runs are used instead of sourceNode
    const dirtyBlock = { ...blockFromSource, dirty: true };

    const bodyJson = buildEditorBodyJson(
      [dirtyBlock],
      createEditorWidgetRegistry(),
    );
    const parsed = JSON.parse(bodyJson);

    console.log('Dirty block bodyJson:', JSON.stringify(parsed, null, 2));

    // Dirty block rebuilds from runs, no HTML leak
    expect(findHtmlLeak(parsed.root.children)).toBeNull();
  });

  it('HTML round-trip is stable', () => {
    const block = createTextBlock('Hello World');
    const html = buildEnrichedHtmlFromTextBlock(block.data);
    const { runs } = parseEnrichedHtmlToTextBlock(
      html,
      DEFAULT_EDITOR_TEXT_STYLE,
    );
    const block2 = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, { runs });
    const html2 = buildEnrichedHtmlFromTextBlock(block2.data);

    expect(html2).toBe(html);
  });

  describe('EnrichedTextInput edge cases', () => {
    // These HTML strings simulate what EnrichedTextInput might return.
    // Regular HTML tags are handled correctly. HTML entities like &lt; are
    // decoded to literal characters by design — this is expected behaviour.
    const edgeCaseHtmls = [
      { html: '<p><br/><br/></p>', expectLeak: false },
      { html: '<p><br/></p>', expectLeak: false },
      { html: '<p></p>', expectLeak: false },
      { html: '', expectLeak: false },
      { html: '<p>&nbsp;</p>', expectLeak: false },
      // &lt; is decoded to < by design — produces "<p>test</p>" as literal text.
      // This looks like an HTML leak but is actually correct: the user typed
      // literal HTML entities, and decodeHtmlText correctly converts them.
      { html: '<p>&lt;p&gt;test&lt;/p&gt;</p>', expectLeak: true },
      { html: '<div><p>text</p></div>', expectLeak: false },
      { html: '<p>line1</p><p>line2</p>', expectLeak: false },
      { html: 'text with <b>bold</b> and <i>italic</i>', expectLeak: false },
      // 原生组件输出格式：<html>\n...\n</html> 包装
      { html: '<html>\n<p>Gg</p>\n</html>', expectLeak: false },
      { html: '<html>\n<p></p>\n</html>', expectLeak: false },
      // 原生组件空编辑器返回
      { html: '<html>\n<p><br></p>\n</html>', expectLeak: false },
      // 原生组件返回编码后的 HTML（bridge 编码场景）
      {
        html: '&lt;html&gt;\n&lt;p&gt;Gg&lt;/p&gt;\n&lt;/html&gt;',
        expectLeak: false,
      },
    ];

    edgeCaseHtmls.forEach(({ html, expectLeak }) => {
      it(`parse + serialize round-trip for "${html.replace(/\n/g, '\\n')}"${expectLeak ? ' (expected HTML decode)' : ''}`, () => {
        const parsed = parseEnrichedHtmlToTextBlock(
          html,
          DEFAULT_EDITOR_TEXT_STYLE,
        );
        const block = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
          runs: parsed.runs,
        });
        const bodyJson = buildEditorBodyJson(
          [block],
          createEditorWidgetRegistry(),
        );
        const bodyParsed = JSON.parse(bodyJson);

        const leak = findHtmlLeak(bodyParsed.root.children);
        if (leak) {
          console.log(`HTML: "${html}"`);
          console.log('Parsed runs:', JSON.stringify(parsed.runs));
          console.log('BodyJson:', JSON.stringify(bodyParsed, null, 2));
        }

        if (expectLeak) {
          expect(leak).toBeTruthy();
        } else {
          expect(leak).toBeNull();
        }
      });
    });
  });

  describe('Native HTML formatting whitespace (list / block wrappers)', () => {
    // 原生组件在 list/h1/quote 等场景下输出带 prettify 换行的 HTML：
    //   <ul>\n<li>\nGgggg\n\n</li>\n</ul>
    // tokenize 后会产出 whitespace-only token（`'\n'`）和含 leading/trailing
    // 换行的 token（`'\nGgggg\n\n'`）。这些 `\r\n` 是 HTML 排版 artifact，
    // 不应混入 React state 的 block.text / runs。否则后续序列化会把单段
    // 拆成多段（"幽灵空行"），并且 bodyJson 里会出现 "\nGgggg\n\n" 文本。
    const listCases: Array<{ name: string; html: string; expected: string }> = [
      {
        name: 'plain <ul><li> with content',
        html: '<html><ul><li>Ggggg</li></ul></html>',
        expected: 'Ggggg',
      },
      {
        name: 'list with leading/trailing newline inside <li>',
        html: '<html><ul><li>\nGgggg\n\n</li></ul></html>',
        expected: 'Ggggg',
      },
      {
        name: 'list with prettify whitespace between tags',
        html: '<html><ul>\n<li>\nGgggg\n\n</li>\n</ul></html>',
        expected: 'Ggggg',
      },
      {
        name: 'wrapped by <html>...</html> with newlines',
        html: '<html>\n<ul>\n<li>Ggggg</li>\n</ul>\n</html>',
        expected: 'Ggggg',
      },
      {
        name: 'nested whitespace-only tokens between tags',
        html: '<html>\n<p>\nText\n</p>\n</html>',
        expected: 'Text',
      },
    ];

    listCases.forEach(({ name, html, expected }) => {
      it(`${name}: text equals "${expected.replace(/\n/g, '\\n')}"`, () => {
        const parsed = parseEnrichedHtmlToTextBlock(
          html,
          DEFAULT_EDITOR_TEXT_STYLE,
        );
        expect(parsed.text).toBe(expected);
        // 每个 run.text 也不应残留 leading/trailing `\r\n`
        parsed.runs.forEach(run => {
          expect(run.text).not.toMatch(/^[\r\n]/);
          expect(run.text).not.toMatch(/[\r\n]$/);
        });
      });
    });

    it('preserves user-entered trailing space inside content', () => {
      // 普通空格是合法输入，不应被剥除
      const parsed = parseEnrichedHtmlToTextBlock(
        '<html>\n<p>hello </p>\n</html>',
        DEFAULT_EDITOR_TEXT_STYLE,
      );
      expect(parsed.text).toBe('hello ');
    });

    it('preserves explicit <br> paragraph breaks', () => {
      // `<br>` 是结构标签，独立 token，会产生合法的 `\n` 段落分隔
      const parsed = parseEnrichedHtmlToTextBlock(
        '<p><br/><br/></p>',
        DEFAULT_EDITOR_TEXT_STYLE,
      );
      expect(parsed.text).toBe('\n\n');
    });

    it('round-trip produces single block for list HTML (no ghost empty)', () => {
      // 真实回归场景：用户在 list 场景下输入 Ggggg，native 回报带换行的
      // HTML。反序列化后构造 block → bodyJson 应只有一段文本，没有幽灵空行。
      const listHtml = '<html><ul>\n<li>\nGgggg\n\n</li>\n</ul></html>';
      const { runs } = parseEnrichedHtmlToTextBlock(
        listHtml,
        DEFAULT_EDITOR_TEXT_STYLE,
      );
      const blockFromHtml = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
        runs,
      });
      const bodyJson = buildEditorBodyJson(
        [blockFromHtml],
        createEditorWidgetRegistry(),
      );
      const parsed = JSON.parse(bodyJson);

      // 只应有一个 katana-paragraph 子节点，其文本为 "Ggggg"
      const paragraphs = parsed.root.children.filter(
        (c: any) => c.type === 'katana-paragraph',
      );
      expect(paragraphs).toHaveLength(1);
      const texts = paragraphs[0].children
        .filter((c: any) => c.type === 'extended-text')
        .map((c: any) => c.text)
        .join('');
      expect(texts).toBe('Ggggg');
    });
  });

  describe('Full bodyJson round-trip', () => {
    const userBodyJson = JSON.stringify({
      root: {
        children: [
          {
            children: [],
            style: 'text-align: left;',
            type: 'katana-paragraph',
          },
          {
            children: [
              {
                format: 0,
                style: '...',
                text: 'Gg',
                type: 'extended-text',
              },
            ],
            style: 'text-align: left;',
            type: 'katana-paragraph',
          },
          {
            altText: '',
            baseHeight: 2002,
            baseWidth: 3000,
            caption: '',
            height: 2002,
            imageSrc: 'file:///test.jpg',
            mediaFit: 'cover',
            mediaType: 'IMAGE',
            position: 'center',
            src: 'file:///test.jpg',
            title: '',
            type: 'media',
            unit: 'PERCENT',
            version: 2,
            width: '100%',
          },
          {
            children: [
              {
                format: 0,
                style: '...',
                text: '<p><br/><br/></p>',
                type: 'extended-text',
              },
            ],
            style: 'text-align: left;',
            type: 'katana-paragraph',
          },
          {
            children: [],
            style: 'text-align: left;',
            type: 'katana-paragraph',
          },
          {
            children: [],
            style: 'text-align: left;',
            type: 'katana-paragraph',
          },
        ],
        type: 'root',
      },
    });

    it('deserializes user bodyJson and re-serializes without HTML leak', () => {
      const blocks = createEditorBlocksFromBodyJson(
        userBodyJson,
        null,
        createEditorWidgetRegistry(),
      );
      const bodyJson = buildBodyJsonFromEditorBlocks(
        blocks,
        createEditorWidgetRegistry(),
      );
      const parsed = JSON.parse(bodyJson);

      console.log('Round-trip bodyJson:', JSON.stringify(parsed, null, 2));

      const leak = findHtmlLeak(parsed.root.children);
      expect(leak).toBeNull();
    });

    it('simulates native encoded HTML round-trip (blur → re-enter edit)', () => {
      // 模拟编辑态：用户输入 "Gg"，runs 正常
      const block = createTextBlock('Gg');

      // 1) 构建发往原生组件的 HTML（带 <html> 包装，原生组件要求）
      const html = buildEnrichedHtmlFromTextBlock(block.data);
      expect(html).toBe('<html><p>Gg</p></html>');

      // 2) 模拟原生组件回调——正常 HTML
      const { runs: normalRuns } = parseEnrichedHtmlToTextBlock(
        html,
        DEFAULT_EDITOR_TEXT_STYLE,
      );
      expect(normalRuns.map(r => r.text).join('')).toBe('Gg');

      // 3) 模拟原生组件回调——被编码的 HTML（iOS bridge 可能编码 HTML 实体）
      const encodedHtml = '&lt;p&gt;Gg&lt;/p&gt;';
      const { runs: decodedRuns } = parseEnrichedHtmlToTextBlock(
        encodedHtml,
        DEFAULT_EDITOR_TEXT_STYLE,
      );
      // 预解码应该正确还原
      expect(decodedRuns.map(r => r.text).join('')).toBe('Gg');

      // 4) 序列化为 bodyJson 不应有 HTML 泄漏
      const blockFromEncoded = createTextBlock('', DEFAULT_EDITOR_TEXT_STYLE, {
        runs: decodedRuns,
      });
      const bodyJson = buildEditorBodyJson(
        [blockFromEncoded],
        createEditorWidgetRegistry(),
      );
      const parsed = JSON.parse(bodyJson);
      expect(findHtmlLeak(parsed.root.children)).toBeNull();
    });

    it('multi-round edit: HTML does not accumulate', () => {
      // 模拟用户多次进出编辑态：每次 buildHtml → parseHtml 循环
      // HTML 不应累积编码
      let block = createTextBlock('Hello');

      for (let i = 0; i < 5; i++) {
        // 模拟进入编辑态：runs → HTML
        const html = buildEnrichedHtmlFromTextBlock(block.data);
        // 模拟原生组件回调 → parse 回 runs
        const { runs, text } = parseEnrichedHtmlToTextBlock(
          html,
          DEFAULT_EDITOR_TEXT_STYLE,
        );
        block = {
          ...block,
          data: { ...block.data, runs, text },
          dirty: true,
        };

        // 验证每一轮都不出问题
        expect(text).toBe('Hello');
        expect(runs.every(r => !/<[^>]+>/.test(r.text))).toBe(true);
      }

      // 最终序列化不应有 HTML 泄漏
      const bodyJson = buildEditorBodyJson(
        [block],
        createEditorWidgetRegistry(),
      );
      const parsed = JSON.parse(bodyJson);
      expect(findHtmlLeak(parsed.root.children)).toBeNull();
    });

    it('preserves explicitly declared black color in extended-text style', () => {
      // 显式黑色是内容覆盖，保存时保留；未声明的默认色才保持继承。
      const inputJson = JSON.stringify({
        root: {
          type: 'root',
          children: [
            {
              type: 'katana-paragraph',
              style: 'text-align: left;',
              children: [
                {
                  type: 'extended-text',
                  format: 0,
                  style: 'font-size: 18px; color: #000',
                  text: 'Test',
                },
              ],
            },
          ],
        },
      });

      const blocks = createEditorBlocksFromBodyJson(
        inputJson,
        null,
        createEditorWidgetRegistry(),
      );
      const bodyJson = buildBodyJsonFromEditorBlocks(
        blocks,
        createEditorWidgetRegistry(),
      );
      const parsed = JSON.parse(bodyJson);

      const textStyle = parsed.root.children[0].children[0].style;
      expect(textStyle).toContain('color: #000');

      // 非默认颜色应该保留
      const pinkJson = JSON.stringify({
        root: {
          type: 'root',
          children: [
            {
              type: 'katana-paragraph',
              style: 'text-align: left;',
              children: [
                {
                  type: 'extended-text',
                  format: 0,
                  style: 'font-size: 18px; color: #e91e63',
                  text: 'Pink',
                },
              ],
            },
          ],
        },
      });

      const pinkBlocks = createEditorBlocksFromBodyJson(
        pinkJson,
        null,
        createEditorWidgetRegistry(),
      );
      const pinkBodyJson = buildBodyJsonFromEditorBlocks(
        pinkBlocks,
        createEditorWidgetRegistry(),
      );
      const pinkParsed = JSON.parse(pinkBodyJson);

      // 检查有没有识别到粉色
      const pinkChildren = pinkParsed.root.children[0].children;
      const pinkHasColor = pinkChildren.some((c: any) =>
        c.style?.includes('color:'),
      );
      expect(pinkHasColor).toBe(true);
    });

    it('persists heading font-size/bold into run style on serialization', () => {
      // 用户切换 H1 后，run.style 里不会自动 reflect heading 的字号/粗细
      // （heading 信息只存在于 block.heading 字段）。但 buildBodyJson 输出时
      // firstTextNode.style 会作为反序列化的基础合并源，所以必须在序列化时
      // 把 heading 的字号/粗细 sync 到 run.style，否则保存后字号回退到 14。
      const block = createTextBlock('标题1', DEFAULT_EDITOR_TEXT_STYLE, {
        sourceNode: {
          children: [],
          type: 'extended-heading',
        } as any,
      });
      block.data.heading = 'h1';

      const bodyJson = buildBodyJsonFromEditorBlocks(
        [block],
        createEditorWidgetRegistry(),
      );
      const parsed = JSON.parse(bodyJson);

      const paragraph = parsed.root.children[0];
      expect(paragraph.tag).toBe('h1');
      // block.heading 设了但 sourceNode.type 已是 'extended-heading'：
      // resolveTextBlockNodeShape 优先保留 sourceNode.type，是预期的
      // 一行为「保留 bodyJson 里现有 type 字符串」。
      expect(paragraph.type).toBe('extended-heading');

      const firstText = paragraph.children[0];
      expect(firstText.style).toContain('font-size: 30px');
      expect(firstText.style).toContain('font-weight: 700');
    });

    it('fallbacks paragraph type to heading when toggled from non-heading sourceNode', () => {
      // 用户场景：从普通段落切到 h1。handleChangeBlockTextHtml 只更新
      // block.heading，不更新 sourceNode.type（仍是 'katana-paragraph'）。
      // resolveTextBlockNodeShape 必须检测出 sourceNode.type 不是 heading,
      // 用默认 'heading' 输出，否则 round-trip 会让保存的 fontSize 回退 14。
      const block = createTextBlock('刚切到 h1', DEFAULT_EDITOR_TEXT_STYLE, {
        sourceNode: {
          children: [],
          type: 'katana-paragraph',
        } as any,
      });
      block.data.heading = 'h1';

      const bodyJson = buildBodyJsonFromEditorBlocks(
        [block],
        createEditorWidgetRegistry(),
      );
      const parsed = JSON.parse(bodyJson);

      const paragraph = parsed.root.children[0];
      expect(paragraph.tag).toBe('h1');
      expect(paragraph.type).toBe('heading');

      const firstText = paragraph.children[0];
      expect(firstText.style).toContain('font-size: 30px');
      expect(firstText.style).toContain('font-weight: 700');
    });

    it('deserializes extended-heading node back into block.heading (drawer preset source)', () => {
      // 用户场景：「又对齐」这种带 `tag:"h1", type:"extended-heading"` 的节点，
      // 反序列化必须把 heading 写回 block.heading（null → 'h1'），否则 Format
      // 抽屉的 activeHeading 永远是 null，用 fallback 的 native state 判定会
      // 误高亮成 Body。
      const userJson = JSON.stringify({
        root: {
          type: 'root',
          children: [
            {
              type: 'katana-paragraph',
              style: 'text-align: left;',
              children: [
                {
                  type: 'extended-text',
                  format: 0,
                  style: 'font-size: 14px; font-weight: 400',
                  text: '正常',
                },
              ],
            },
            {
              type: 'extended-heading',
              tag: 'h1',
              style: 'text-align: right;',
              children: [
                {
                  type: 'extended-text',
                  format: 1,
                  style: 'font-size: 30px; font-weight: 700',
                  text: '又对齐',
                },
              ],
            },
            {
              type: 'extended-heading',
              tag: 'h2',
              style: 'text-align: left;',
              children: [
                {
                  type: 'extended-text',
                  format: 1,
                  style: 'font-size: 20px; font-weight: 700',
                  text: '标题2',
                },
              ],
            },
          ],
        },
      });

      const blocks = createEditorBlocksFromBodyJson(
        userJson,
        null,
        createEditorWidgetRegistry(),
      );
      const headings = blocks.map(b =>
        b.widgetKey === 'text' ? (b.data as EditorTextBlockData).heading : null,
      );
      expect(headings).toEqual([null, 'h1', 'h2']);
    });

    it('round-trips heading through serialize → deserialize', () => {
      // block.heading = 'h1' → buildBodyJson 输出 tag/type → 反序列化回 h1。
      // 保证开 editor 二次进入时 Format 抽屉仍能正确高亮 Title。
      const block = createTextBlock('标题', DEFAULT_EDITOR_TEXT_STYLE);
      block.data.heading = 'h1';

      const bodyJson = buildBodyJsonFromEditorBlocks(
        [block],
        createEditorWidgetRegistry(),
      );
      const blocks = createEditorBlocksFromBodyJson(
        bodyJson,
        null,
        createEditorWidgetRegistry(),
      );
      expect(blocks[0].widgetKey).toBe('text');
      if (blocks[0].widgetKey === 'text') {
        expect((blocks[0].data as EditorTextBlockData).heading).toBe('h1');
      }
    });
  });
});

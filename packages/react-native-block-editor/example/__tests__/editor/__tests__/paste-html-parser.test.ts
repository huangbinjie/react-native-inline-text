import type { EditorTextBlock } from '@package-test/components/molecules/editor-widgets/text/types';
import type { EditorImageBlock } from '@package-test/components/molecules/editor-widgets/media/types';
/**
 * parsePasteHtmlToBlocks 单元测试。
 *
 * 覆盖：
 * - 纯文本（无 HTML）→ 单 text block
 * - 单段 inline 文字 + BIUS + 链接 + 颜色 → 单 text block(isInlineOnly=true)
 * - heading 标签 → text block 带 heading
 * - 单 image → image block
 * - 混合 p + img + h1 → 多块（isInlineOnly=false）
 * - ul/li → 多 text block 带 listType
 * - blockquote → 拍平 text block
 * - Apple pasteboard envelope（<html>/<body>、<!--StartFragment-->）剥除
 * - 空/空白输入 → 空 blocks
 */
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';

import { parsePasteHtmlToBlocks as parseHtml } from '@package-test/components/molecules/editor-widgets/text/paste';

// This parser's fixture vocabulary is text and image blocks.
const parsePasteHtmlToBlocks = (...args: Parameters<typeof parseHtml>) => {
  const result = parseHtml(...args);
  return {
    ...result,
    blocks: result.blocks as (EditorTextBlock | EditorImageBlock)[],
  };
};

const STYLE = { ...DEFAULT_EDITOR_TEXT_STYLE };

describe('parsePasteHtmlToBlocks', () => {
  describe('empty / edge cases', () => {
    it('returns empty blocks for empty input', () => {
      const r = parsePasteHtmlToBlocks('', STYLE);
      expect(r.blocks).toHaveLength(0);
      expect(r.hasMedia).toBe(false);
      expect(r.isInlineOnly).toBe(true);
    });

    it('returns empty blocks for whitespace-only input', () => {
      const r = parsePasteHtmlToBlocks('   \n  ', STYLE);
      expect(r.blocks).toHaveLength(0);
    });

    it('treats plain text (no <) as single text block', () => {
      const r = parsePasteHtmlToBlocks('hello world', STYLE);
      expect(r.blocks).toHaveLength(1);
      expect(r.blocks[0].widgetKey).toBe('text');
      expect(r.blocks[0]).toHaveProperty('data.text', 'hello world');
      expect(r.isInlineOnly).toBe(true);
    });

    it('decodes HTML entities in plain text', () => {
      const r = parsePasteHtmlToBlocks('a &lt; b &amp; c', STYLE);
      expect(r.blocks[0]).toHaveProperty('data.text', 'a < b & c');
    });
  });

  describe('envelope cleaning', () => {
    it('strips <html>/<body> wrapping', () => {
      const r = parsePasteHtmlToBlocks(
        '<html><body><p>hello</p></body></html>',
        STYLE,
      );
      expect(r.blocks).toHaveLength(1);
      expect(r.blocks[0].widgetKey).toBe('text');
      expect(r.blocks[0]).toHaveProperty('data.text', 'hello');
    });

    it('strips HTML comments (Apple fragment markers)', () => {
      const r = parsePasteHtmlToBlocks(
        '<!--StartFragment--><p>x</p><!--EndFragment-->',
        STYLE,
      );
      expect(r.blocks).toHaveLength(1);
      expect(r.blocks[0]).toHaveProperty('data.text', 'x');
    });
  });

  describe('single block inline (path A: isInlineOnly)', () => {
    it('single <p> with text only → isInlineOnly=true', () => {
      const r = parsePasteHtmlToBlocks('<p>plain</p>', STYLE);
      expect(r.blocks).toHaveLength(1);
      expect(r.isInlineOnly).toBe(true);
    });

    it('inline <b>/<i>/<u>/<s> all preserved as run styles', () => {
      const r = parsePasteHtmlToBlocks(
        '<p>a <b>b</b> <i>c</i> <u>d</u> <s>e</s></p>',
        STYLE,
      );
      expect(r.blocks).toHaveLength(1);
      const block = r.blocks[0];
      expect(block.widgetKey).toBe('text');
      if (block.widgetKey === 'text') {
        const joined = block.data.runs.map(x => x.text).join('');
        expect(joined).toBe('a b c d e');
        // runs should carry style flags
        const boldRun = block.data.runs.find(x => x.text === 'b');
        expect(boldRun?.style.bold).toBe(true);
        const italicRun = block.data.runs.find(x => x.text === 'c');
        expect(italicRun?.style.italic).toBe(true);
        const underlineRun = block.data.runs.find(x => x.text === 'd');
        expect(underlineRun?.style.underline).toBe(true);
        const strikeRun = block.data.runs.find(x => x.text === 'e');
        expect(strikeRun?.style.strikethrough).toBe(true);
      }
    });

    it('<strong>/<em>/<del> aliases are recognized', () => {
      const r = parsePasteHtmlToBlocks(
        '<p><strong>x</strong><em>y</em><del>z</del></p>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        expect(block.data.runs.find(x => x.text === 'x')?.style.bold).toBe(
          true,
        );
        expect(block.data.runs.find(x => x.text === 'y')?.style.italic).toBe(
          true,
        );
        expect(
          block.data.runs.find(x => x.text === 'z')?.style.strikethrough,
        ).toBe(true);
      }
    });

    it('<a href> produced link.url on the run', () => {
      const r = parsePasteHtmlToBlocks(
        '<p>see <a href="https://example.com">docs</a></p>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        const linkRun = block.data.runs.find(x => x.text === 'docs');
        expect(linkRun?.link?.url).toBe('https://example.com');
      }
    });

    it('<span style="color:"> sets run.style.color', () => {
      const r = parsePasteHtmlToBlocks(
        '<p><span style="color: #ff0000">red</span></p>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        const redRun = block.data.runs.find(x => x.text === 'red');
        expect(redRun?.style.color).toBe('#ff0000');
      }
    });

    it('<span style="font-weight: bold"> sets bold', () => {
      const r = parsePasteHtmlToBlocks(
        '<p><span style="font-weight: bold">bold</span></p>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        const boldRun = block.data.runs.find(x => x.text === 'bold');
        expect(boldRun?.style.bold).toBe(true);
      }
    });

    it('<span style="font-weight: 700"> sets bold', () => {
      const r = parsePasteHtmlToBlocks(
        '<p><span style="font-weight: 700">bold</span></p>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        const boldRun = block.data.runs.find(x => x.text === 'bold');
        expect(boldRun?.style.bold).toBe(true);
      }
    });

    it('<span style="font-style: italic"> sets italic', () => {
      const r = parsePasteHtmlToBlocks(
        '<p><span style="font-style: italic">italic</span></p>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        const italicRun = block.data.runs.find(x => x.text === 'italic');
        expect(italicRun?.style.italic).toBe(true);
      }
    });

    it('<span style="text-decoration: underline"> sets underline', () => {
      const r = parsePasteHtmlToBlocks(
        '<p><span style="text-decoration: underline">under</span></p>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        const run = block.data.runs.find(x => x.text === 'under');
        expect(run?.style.underline).toBe(true);
      }
    });

    it('<span style="text-decoration: line-through"> sets strikethrough', () => {
      const r = parsePasteHtmlToBlocks(
        '<p><span style="text-decoration: line-through">strike</span></p>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        const run = block.data.runs.find(x => x.text === 'strike');
        expect(run?.style.strikethrough).toBe(true);
      }
    });

    it('mixed <b> and <span style="font-weight: bold"> both work', () => {
      const r = parsePasteHtmlToBlocks(
        '<p><b>one</b> <span style="font-weight: 700">two</span></p>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        expect(block.data.runs.find(x => x.text === 'one')?.style.bold).toBe(
          true,
        );
        expect(block.data.runs.find(x => x.text === 'two')?.style.bold).toBe(
          true,
        );
      }
    });
  });

  describe('heading', () => {
    it.each(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const)(
      '<%s> produces a text block with heading=%s',
      tag => {
        const r = parsePasteHtmlToBlocks(`<${tag}>title</${tag}>`, STYLE);
        expect(r.blocks).toHaveLength(1);
        expect(r.blocks[0].widgetKey).toBe('text');
        if (r.blocks[0].widgetKey === 'text') {
          expect(r.blocks[0].data.heading).toBe(tag);
          expect(r.blocks[0].data.text).toBe('title');
        }
        expect(r.isInlineOnly).toBe(false);
      },
    );
  });

  describe('image', () => {
    it('<img> produces an image block with dirty=true', () => {
      const r = parsePasteHtmlToBlocks(
        '<img src="https://example.com/test.png" width="100" height="50"/>',
        STYLE,
      );
      expect(r.blocks).toHaveLength(1);
      expect(r.blocks[0].widgetKey).toBe('image');
      expect(r.hasMedia).toBe(true);
      expect(r.isInlineOnly).toBe(false);
      if (r.blocks[0].widgetKey === 'image') {
        expect(r.blocks[0].data.url).toBe('https://example.com/test.png');
        expect(r.blocks[0].dirty).toBe(true);
        expect(r.blocks[0].data.baseWidth).toBe(100);
        expect(r.blocks[0].data.baseHeight).toBe(50);
      }
    });

    it.each([
      'data:image/png;base64,iVBOR...',
      'blob:https://example.com/abc-123',
      'file:///var/tmp/x.jpg',
    ])('image with local src "%s" still produces a dirty block', src => {
      const r = parsePasteHtmlToBlocks(`<img src="${src}"/>`, STYLE);
      expect(r.blocks[0].widgetKey).toBe('image');
      if (r.blocks[0].widgetKey === 'image') {
        expect(r.blocks[0].data.url).toBe(src);
        expect(r.blocks[0].dirty).toBe(true);
      }
    });
  });

  describe('list', () => {
    it('<ul> with multiple <li> produces multiple bullet list blocks', () => {
      const r = parsePasteHtmlToBlocks(
        '<ul><li>one</li><li>two</li><li>three</li></ul>',
        STYLE,
      );
      expect(r.blocks).toHaveLength(3);
      r.blocks.forEach(b => {
        expect(b.widgetKey).toBe('text');
        if (b.widgetKey === 'text') {
          expect(b.data.listType).toBe('bullet');
          expect(b.data.heading).toBeNull();
        }
      });
      expect(
        r.blocks.map(b => (b.widgetKey === 'text' ? b.data.text : '')),
      ).toEqual(['one', 'two', 'three']);
      expect(r.isInlineOnly).toBe(false);
    });

    it('<ol> produces number-list items', () => {
      const r = parsePasteHtmlToBlocks(
        '<ol><li>first</li><li>second</li></ol>',
        STYLE,
      );
      expect(r.blocks).toHaveLength(2);
      r.blocks.forEach(b => {
        if (b.widgetKey === 'text') {
          expect(b.data.listType).toBe('number');
        }
      });
    });

    it('list item inherits inline styles from children', () => {
      const r = parsePasteHtmlToBlocks(
        '<ul><li>a <b>bold</b></li></ul>',
        STYLE,
      );
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        const boldRun = block.data.runs.find(x => x.text === 'bold');
        expect(boldRun?.style.bold).toBe(true);
      }
    });

    it('nested lists keep separate blocks and absolute list levels', () => {
      const r = parsePasteHtmlToBlocks(
        '<ul><li>parent<ol><li>child</li></ol></li></ul>',
        STYLE,
      );
      const textBlocks = r.blocks.filter(block => block.widgetKey === 'text');

      expect(textBlocks.map(block => block.data.text)).toEqual([
        'parent',
        'child',
      ]);
      expect(textBlocks.map(block => block.data.listLevel)).toEqual([0, 1]);
      expect(textBlocks.map(block => block.data.listType)).toEqual([
        'bullet',
        'number',
      ]);
    });
  });

  describe('mixed content', () => {
    it('paragraph + image + heading produces 3 ordered blocks', () => {
      const r = parsePasteHtmlToBlocks(
        '<p>hello</p><img src="https://x.com/a.png"/><h1>title</h1>',
        STYLE,
      );
      expect(r.blocks).toHaveLength(3);
      expect(r.blocks[0].widgetKey).toBe('text');
      expect(r.blocks[1].widgetKey).toBe('image');
      expect(r.blocks[2].widgetKey).toBe('text');
      expect(r.hasMedia).toBe(true);
      expect(r.isInlineOnly).toBe(false);
    });

    it('list + paragraph + image preserves order', () => {
      const r = parsePasteHtmlToBlocks(
        '<ul><li>a</li></ul><p>middle</p><img src="x"/>',
        STYLE,
      );
      expect(r.blocks.map(b => b.widgetKey)).toEqual(['text', 'text', 'image']);
    });

    it('heading + ul: heading block before list blocks (heading not lost)', () => {
      // 用户实际场景：复制"标题行 + 一个 list"
      // 朴素组合：直接相邻
      const html = '<h2>Features</h2><ul><li>one</li><li>two</li></ul>';
      const r = parsePasteHtmlToBlocks(html, STYLE);
      expect(r.isInlineOnly).toBe(false);
      expect(r.blocks).toHaveLength(3);
      if (r.blocks[0].widgetKey === 'text') {
        expect(r.blocks[0].data.heading).toBe('h2');
        expect(r.blocks[0].data.text).toBe('Features');
      }
      const listTexts = r.blocks
        .slice(1)
        .map(b => (b.widgetKey === 'text' ? b.data.text : ''));
      expect(listTexts).toEqual(['one', 'two']);
    });

    it('heading wrapped in <p>-less div with adjacent <ul> preserves heading', () => {
      // 某些 wiki / 编辑器会把标题包在 classed div 里，没有 <p>
      const html =
        '<div class="mw-headline"><h2 id="Features">Features</h2></div>' +
        '<ul><li>one</li><li>two</li></ul>';
      const r = parsePasteHtmlToBlocks(html, STYLE);
      expect(r.isInlineOnly).toBe(false);
      const headings = r.blocks
        .filter(b => b.widgetKey === 'text')
        .map(b => (b.widgetKey === 'text' ? b.data.heading : null));
      expect(headings).toContain('h2');
    });

    it('nested div with inline bold + adjacent ul: bold preserved on text run', () => {
      // wiki 风格更深场景：div 包 inline 装饰 + 块级 ul
      const html =
        '<div><b>Important:</b> check this</div>' +
        '<ul><li>first item</li><li>second item</li></ul>';
      const r = parsePasteHtmlToBlocks(html, STYLE);
      expect(r.isInlineOnly).toBe(false);
      // 第一块是 text，含 "Important:" 的 bold run
      const firstBlock = r.blocks[0];
      if (firstBlock.widgetKey === 'text') {
        const boldRun = firstBlock.data.runs.find(x => x.text === 'Important:');
        expect(boldRun?.style.bold).toBe(true);
        expect(firstBlock.data.text).toContain('check this');
      }
      // 接着两个 list item
      const listTexts = r.blocks
        .slice(1)
        .map(b => (b.widgetKey === 'text' ? b.data.text : ''));
      expect(listTexts).toEqual(['first item', 'second item']);
    });
  });

  describe('blockquote', () => {
    it('<blockquote> content flattens to one text block', () => {
      const r = parsePasteHtmlToBlocks(
        '<blockquote>quoted text here</blockquote>',
        STYLE,
      );
      expect(r.blocks).toHaveLength(1);
      expect(r.blocks[0]).toHaveProperty('data.text', 'quoted text here');
      // 当前 phase: paste 不直接产出 blockQuote=true（留 phase 2）
      if (r.blocks[0].widgetKey === 'text') {
        expect(r.blocks[0].data.blockQuote).toBeFalsy();
      }
    });
  });

  describe('real-world-ish: copy from a web page', () => {
    it('handles Google Docs-ish fragment', () => {
      const html =
        '<p dir="ltr">Hello <b>bold</b> and <a href="https://x.com">link</a></p>' +
        '<p>Second line</p>' +
        '<img src="https://example.com/img.jpg" alt="pic"/>';

      const r = parsePasteHtmlToBlocks(html, STYLE);
      expect(r.blocks.length).toBeGreaterThanOrEqual(3);
      const types = r.blocks.map(b => b.widgetKey);
      expect(types).toContain('text');
      expect(types).toContain('image');
      expect(r.hasMedia).toBe(true);
    });

    it('handles Word-style bold with font-weight', () => {
      // Word 和一些编辑器输出 <span style="font-weight: bold"> 而非 <b>
      const html =
        '<p class="MsoNormal">普通文本 <span style="font-weight: bold">加粗文本</span> 普通文本</p>';

      const r = parsePasteHtmlToBlocks(html, STYLE);
      expect(r.blocks).toHaveLength(1);
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        expect(block.data.runs.length).toBeGreaterThanOrEqual(3);
        const boldRun = block.data.runs.find(x => x.text === '加粗文本');
        expect(boldRun?.style.bold).toBe(true);
        const normalRuns = block.data.runs.filter(x => x.text === '普通文本');
        normalRuns.forEach(run => {
          expect(run.style.bold).toBe(false);
        });
      }
    });

    it('handles mixed <b> and font-weight spans in same paragraph', () => {
      const html =
        '<p><b>tag bold</b> and <span style="font-weight: 700">css bold</span></p>';

      const r = parsePasteHtmlToBlocks(html, STYLE);
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        expect(
          block.data.runs.find(x => x.text === 'tag bold')?.style.bold,
        ).toBe(true);
        expect(
          block.data.runs.find(x => x.text === 'css bold')?.style.bold,
        ).toBe(true);
      }
    });

    it('handles Safari-style paste with Apple meta stripped', () => {
      const html =
        '<html><head><meta charset="utf-8"></head>' +
        '<body><!--StartFragment-->' +
        '<p>Hello <b>world</b></p>' +
        '<!--EndFragment--></body></html>';

      const r = parsePasteHtmlToBlocks(html, STYLE);
      expect(r.blocks.length).toBeGreaterThanOrEqual(1);
      const firstTextBlock = r.blocks.find(b => b.widgetKey === 'text');
      expect(firstTextBlock).toBeDefined();
      if (firstTextBlock?.widgetKey === 'text') {
        expect(
          firstTextBlock.data.runs.find(x => x.text === 'world')?.style.bold,
        ).toBe(true);
      }
    });

    it('handles nested bold + italic', () => {
      const html = '<p><b><i>bold italic</i></b></p>';

      const r = parsePasteHtmlToBlocks(html, STYLE);
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        const run = block.data.runs.find(x => x.text === 'bold italic');
        expect(run?.style.bold).toBe(true);
        expect(run?.style.italic).toBe(true);
      }
    });

    it('handles underline and strikethrough via span', () => {
      const html =
        '<p><span style="text-decoration: underline">under</span> ' +
        '<span style="text-decoration: line-through">strike</span></p>';

      const r = parsePasteHtmlToBlocks(html, STYLE);
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        expect(
          block.data.runs.find(x => x.text === 'under')?.style.underline,
        ).toBe(true);
        expect(
          block.data.runs.find(x => x.text === 'strike')?.style.strikethrough,
        ).toBe(true);
      }
    });
  });

  // 回归测试：顶层裸 inline（无 <p> 包裹）—— 旧实现错误使用
  // consumeInlineUntil(stop=never) 嵌套 + 外层只 i++，导致同一段 text 被解析
  // 多次、内容指数级重复。这里确保 token 只被消费一次、runs 串接正确。
  describe('regression: top-level bare inline (no <p> wrap)', () => {
    it('bare <a> + text + <a> + text: no duplication, link/text interleaving preserved', () => {
      // 复现用户实际复制的 wiki 片段（headline 区段）
      const html =
        '<a href="https://example.com/u1">Coraline Mill</a> 于15天前' +
        '<a href="https://example.com/diff">修改了</a>' +
        '<span style="color: rgb(140,140,140)">此页面。</span>';

      const r = parsePasteHtmlToBlocks(html, STYLE);
      expect(r.blocks).toHaveLength(1);
      expect(r.isInlineOnly).toBe(true);
      const block = r.blocks[0];
      if (block.widgetKey !== 'text') {
        throw new Error('expected text block');
      }
      // 关键不变量：文本串接后**不重复**
      expect(block.data.text).toBe('Coraline Mill 于15天前修改了此页面。');
      // links/shadow runs 顺序与原文一致
      const linkRuns = block.data.runs.filter(x => x.link);
      expect(linkRuns.map(x => x.text)).toEqual(['Coraline Mill', '修改了']);
      expect(linkRuns[0].link?.url).toBe('https://example.com/u1');
      expect(linkRuns[1].link?.url).toBe('https://example.com/diff');
      // color run 正确归到 span
      const grayRun = block.data.runs.find(x => x.text === '此页面。');
      expect(grayRun?.style.color).toBe('rgb(140,140,140)');
    });

    it('multiple bare <b>/<a>/<span> no duplication', () => {
      const html = '<b>A</b> <b>B</b> <b>C</b>';
      const r = parsePasteHtmlToBlocks(html, STYLE);
      expect(r.blocks).toHaveLength(1);
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        expect(block.data.text).toBe('A B C');
        // 3 个 bold run（A/B/C），2 个空格 plain run
        const boldRuns = block.data.runs.filter(x => x.style.bold);
        expect(boldRuns.map(x => x.text)).toEqual(['A', 'B', 'C']);
      }
    });

    it('link + br + link: line break preserved once', () => {
      const html =
        '<a href="https://a">first</a><br><a href="https://b">second</a>';
      const r = parsePasteHtmlToBlocks(html, STYLE);
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        expect(block.data.text).toBe('first\nsecond');
        expect(block.data.runs.filter(x => x.text === '\n')).toHaveLength(1);
      }
    });

    it('nested span + a: state stack restored after close', () => {
      const html =
        '<span style="color: red">outer <a href="https://x">link</a> tail</span>';
      const r = parsePasteHtmlToBlocks(html, STYLE);
      const block = r.blocks[0];
      if (block.widgetKey === 'text') {
        expect(block.data.text).toBe('outer link tail');
        // 全部 run 都应是 red（span 还开着）
        block.data.runs.forEach(run => {
          expect(run.style.color).toBe('red');
        });
        // 仅 link run 有 link
        const linkRun = block.data.runs.find(x => x.text === 'link');
        expect(linkRun?.link?.url).toBe('https://x');
        // tail run 不应继承 link
        const tailRun = block.data.runs.find(x => x.text === ' tail');
        expect(tailRun?.link).toBeNull();
      }
    });
  });
});

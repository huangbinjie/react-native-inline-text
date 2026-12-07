/**
 * Clear must remove inherited source formatting without changing container metadata.
 * @author Bin Huang
 * @date 2026-10-10
 */
import { FORMAT_FLAGS } from 'react-native-block-editor/editor/constants';
import { clearTextFormattingFromSourceNode } from 'react-native-block-editor/editor/core/text/clearFormattingSource';
import { DEFAULT_EDITOR_TEXT_STYLE } from 'react-native-block-editor/editor/core/text/constants';
import type { RichTextNode } from 'react-native-block-editor/editor/types';
import { parseCssDeclarations } from 'react-native-block-editor/editor/utils/textStyles';

import { buildEditorBodyJson } from '@rte-test/edit/utils/serializer';
import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

import type { EditorTextBlock } from "@package-test/components/molecules/editor-widgets/text/types";

import { createEditorWidgetRegistry } from "../../../../jest/rteRegistry";

const text: RichTextNode = { type: 'extended-text', text: 'A' };
const paragraph: RichTextNode = {
  type: 'katana-paragraph',
  children: [text],
};
const inheritedStyle =
  'font-size:32px; font-family:Georgia; line-height:44px; ' +
  'font-weight:700; font-style:italic; color:#ff0000; letter-spacing:2px; ' +
  'text-decoration:underline line-through; text-transform:uppercase;';

function restore(bodyJson: string): EditorTextBlock {
  const blocks = createEditorBlocksFromBodyJson(
    bodyJson,
    null,
    createEditorWidgetRegistry(),
  );
  expect(blocks).toHaveLength(1);
  expect(blocks[0].widgetKey).toBe('text');
  return blocks[0] as EditorTextBlock;
}

function clearBlock(block: EditorTextBlock): EditorTextBlock {
  return {
    ...block,
    dirty: true,
    data: {
      ...block.data,
      appliedInlineStyle: undefined,
      sourceNode: clearTextFormattingFromSourceNode(block.data.sourceNode),
      style: { ...DEFAULT_EDITOR_TEXT_STYLE, align: block.data.style.align },
      runs: block.data.runs.map(run => ({
        ...run,
        link: null,
        style: { ...DEFAULT_EDITOR_TEXT_STYLE, align: run.style.align },
      })),
    },
  };
}

it.each<{ name: string; node: RichTextNode }>([
  {
    name: 'quote numeric flags',
    node: {
      type: 'extended-quote',
      format: 2047,
      textFormat: '2047',
      indent: 2,
      children: [paragraph],
    },
  },
  {
    name: 'quote CSS',
    node: {
      type: 'extended-quote',
      style: `${inheritedStyle} text-align:right; background-color:#ffff00; border:1px solid red;`,
      indent: 2,
      children: [paragraph],
    },
  },
  {
    name: 'list item CSS',
    node: {
      type: 'list',
      tag: 'ul',
      listType: 'bullet',
      children: [
        {
          type: 'extended-listitem',
          format: 'right',
          indent: 2,
          textStyle: inheritedStyle,
          children: [paragraph],
        },
      ],
    },
  },
])(
  'keeps cleared $name cleared through repeated save and reload',
  ({ node }) => {
    const original = JSON.stringify({
      root: { type: 'root', children: [node] },
    });
    const initialBlock = restore(original);
    expect(initialBlock.data.runs[0].style.bold).toBe(true);
    const sourceBefore = JSON.stringify(initialBlock.data.sourceNode);
    let block = clearBlock(initialBlock);
    expect(JSON.stringify(initialBlock.data.sourceNode)).toBe(sourceBefore);
    for (let pass = 0; pass < 3; pass++) {
      block = restore(
        buildEditorBodyJson([block], createEditorWidgetRegistry()),
      );
      expect(block.data.runs[0]).toMatchObject({
        text: 'A',
        style: {
          bold: false,
          italic: false,
          underline: false,
          strikethrough: false,
          fontSize: DEFAULT_EDITOR_TEXT_STYLE.fontSize,
          fontFamily: DEFAULT_EDITOR_TEXT_STYLE.fontFamily,
          lineHeight: DEFAULT_EDITOR_TEXT_STYLE.lineHeight,
        },
      });
      expect(block.data.runs[0].style.color).not.toBe('#ff0000');
      expect(block.data.sourceNode?.indent).toBe(2);
      if (node.type === 'extended-quote' && node.style) {
        const declarations = parseCssDeclarations(block.data.sourceNode?.style);
        expect(declarations).toMatchObject({
          'text-align': 'right',
          'background-color': '#ffff00',
          border: '1px solid red',
        });
        expect(block.data.style.align).toBe('right');
      }
      if (node.type === 'list') {
        expect(block.data.listType).toBe('bullet');
        expect(block.data.style.align).toBe('right');
      }
    }
  },
);

it('preserves alignment strings, unknown format bits and descendant formatting', () => {
  const children = [{ ...text, format: FORMAT_FLAGS.bold }];
  const source: RichTextNode = {
    type: 'extended-quote',
    format: 'center',
    textFormat: (1 << 16) | FORMAT_FLAGS.italic,
    tag: 'blockquote',
    indent: 3,
    direction: 'rtl',
    children,
    style:
      'text-align:center; padding-left:8px; background-color:red; border:1px solid blue;',
  };
  const cleared = clearTextFormattingFromSourceNode(source);
  expect(cleared).toEqual({ ...source, textFormat: 1 << 16 });
  expect(cleared?.children).toBe(children);
  expect(source.textFormat).toBe((1 << 16) | FORMAT_FLAGS.italic);
  expect(children[0].format).toBe(FORMAT_FLAGS.bold);
});

it('clears defensive object-shaped source styles without mutating their layout', () => {
  const style = {
    fontSize: 32,
    fontFamily: 'Georgia',
    fontWeight: '700',
    fontStyle: 'italic',
    lineHeight: 44,
    letterSpacing: 2,
    textDecorationLine: 'underline',
    color: 'red',
    textTransform: 'uppercase',
    textShadowColor: 'red',
    textAlign: 'right',
    paddingLeft: 8,
    backgroundColor: 'yellow',
    borderWidth: 1,
  };
  const textStyle = {
    'font-size': '32px',
    'font-family': 'Georgia',
    color: 'red',
    'text-align': 'right',
  };
  // The wire schema remains string-based; legacy runtime objects are cleaned defensively.
  const source = {
    type: 'extended-quote',
    style,
    textStyle,
    indent: 2,
    children: [paragraph],
  } as unknown as RichTextNode;
  const before = JSON.stringify(source);
  const cleared = clearTextFormattingFromSourceNode(source);
  expect(cleared?.style).toEqual({
    textAlign: 'right',
    paddingLeft: 8,
    backgroundColor: 'yellow',
    borderWidth: 1,
  });
  expect(cleared?.textStyle).toEqual({ 'text-align': 'right' });
  expect(cleared?.indent).toBe(2);
  expect(cleared?.children).toBe(source.children);
  expect(JSON.stringify(source)).toBe(before);
});

it('preserves undefined sources', () => {
  expect(clearTextFormattingFromSourceNode(undefined)).toBeUndefined();
});

it('preserves layout CSS values and fallback declarations verbatim', () => {
  const source: RichTextNode = {
    style:
      'FONT-SIZE:32px; font-family:"Georgia";background:red;background:blue;' +
      'background-image:url(data:image/png;base64,AAAA);text-align:right;',
  };
  expect(clearTextFormattingFromSourceNode(source)?.style).toBe(
    'background:red;background:blue;background-image:url(data:image/png;base64,AAAA);text-align:right;',
  );
});

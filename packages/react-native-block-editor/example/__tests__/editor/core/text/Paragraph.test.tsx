/**
 * @author 黄斌杰
 * @date 2026-10-26
 * @description Paragraph subscribes to linked runtime state; widgets own emptiness.
 */
import React, { createRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  RichTextEditor,
  type RichTextEditorHandle,
  RichTextRenderer,
  RteDefinitionsProvider,
} from 'react-native-block-editor';
import {
  useRteBlockState,
  useRteWidget,
} from 'react-native-block-editor/editor/core/context/RteWidgetContext';
import { createRteWidgetDefinition } from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';
import {
  BlockInstance,
  createViewBlockInstances,
} from 'react-native-block-editor/editor/core/runtime/BlockInstance';
import type {
  RichTextNode,
  RichTextRenderContext,
} from 'react-native-block-editor/editor/types';
import { createRichTextViewRegistry } from 'react-native-block-editor/editor/view/createRichTextViewRegistry';
import { Portal } from 'react-native-paper';

import { RichTextContainer } from '@rte-test/core/RichTextContainer';
import { act, fireEvent, render } from '@testing-library/react-native';

import { Paragraph } from "@package-test/components/molecules/editor-widgets/text/Paragraph";
import { TextBlockContent } from "@package-test/components/molecules/editor-widgets/text/TextBlockContent";
import { textNodeDefinitions } from "@package-test/components/molecules/editor-widgets/text/textDefinitions";

const mockTypographyDrawer = jest.fn(
  (_props: {
    visible: boolean;
    selectedStyle?: { fontSize?: number };
    onSelectFontSize: (size: number) => void;
  }) => null,
);
jest.mock("@package-test/components/molecules/editor-widgets/text/EditorTypographyDrawer", () => ({
  EditorTypographyDrawer: (props: Parameters<typeof mockTypographyDrawer>[0]) =>
    mockTypographyDrawer(props),
}));

jest.mock('@rte-test/core/text/drawers/EditorColorDrawer', () => ({
  EditorColorDrawer: () => null,
}));

const blank: RichTextNode = { type: 'katana-paragraph', children: [] };
const context: RichTextRenderContext = {
  contentWidth: 320,
  widgetRegistry: createRichTextViewRegistry(undefined, textNodeDefinitions),
  onLinkPress: () => {},
  onMediaPress: () => {},
};

it('reads prev/next runtime states and follows their updates', () => {
  const blocks = createViewBlockInstances(
    [{ type: 'content' }, blank],
    node => node.type === 'content',
  );
  blocks[0].setIsEmpty(true);
  const result = render(
    <Paragraph
      node={blank}
      nodeKey="blank"
      context={context}
      isLast
      currentBlock={blocks[1]}
      renderBlockNode={() => null}
    />,
  );
  expect(result.toJSON()).toBeNull();
  act(() => blocks[0].setIsEmpty(undefined));
  expect(result.toJSON()).not.toBeNull();
  act(() => blocks[0].setIsEmpty(true));
  expect(result.toJSON()).toBeNull();
});

it('keeps text even if the preceding runtime block is empty', () => {
  const node = {
    type: 'katana-paragraph',
    children: [{ type: 'extended-text', text: 'Keep me' }],
  };
  const blocks = createViewBlockInstances(
    [{ type: 'content' }, node],
    () => true,
  );
  blocks[0].setIsEmpty(true);
  const result = render(
    <RichTextContainer widgetRegistry={context.widgetRegistry}>
      <Paragraph
        node={node}
        nodeKey="text"
        context={context}
        isLast
        currentBlock={blocks[1]}
        renderBlockNode={() => null}
      />
    </RichTextContainer>,
  );
  expect(result.getByText('Keep me')).toBeTruthy();
});

it('keeps standalone blank paragraphs', () => {
  expect(
    render(
      <Paragraph
        node={blank}
        nodeKey="blank"
        context={context}
        isLast
        renderBlockNode={() => null}
      />,
    ).toJSON(),
  ).not.toBeNull();
});

it.each([
  ['font-size: 0.75rem;', 20],
  ['', 23],
  ['font-size: 16px;', 26],
])(
  'uses the serialized line box for an empty paragraph (%s)',
  (style, height) => {
    const result = render(
      <Paragraph
        node={{ ...blank, style }}
        nodeKey="blank"
        context={context}
        isLast
        renderBlockNode={() => null}
      />,
    );

    expect(
      StyleSheet.flatten(result.UNSAFE_getByType(View).props.style),
    ).toMatchObject({
      height,
    });
  },
);

it.each([
  ['', 27],
  ['line-height: 1.25;', 20],
  ['font-size: 0.75rem; line-height: 1.25;', 15],
])(
  'uses the inherited style unless the empty paragraph overrides it (%s)',
  (style, height) => {
    const result = render(
      <Paragraph
        node={{ ...blank, style }}
        nodeKey="blank"
        context={{
          ...context,
          defaultTextStyle: { fontSize: 16, lineHeight: 27 },
        }}
        isLast
        renderBlockNode={() => null}
      />,
    );

    expect(
      StyleSheet.flatten(result.UNSAFE_getByType(View).props.style),
    ).toMatchObject({
      height,
    });
  },
);

it('uses the proportional Body line height even for an old inline Body metric', () => {
  const view = render(
    <Paragraph
      node={{
        ...blank,
        children: [
          {
            type: 'extended-text',
            text: 'Body',
            style: 'font-size: 14px; line-height: 26px;',
          },
        ],
      }}
      nodeKey="legacy-body"
      context={context}
      isLast
      renderBlockNode={() => null}
    />,
  );
  expect(view.UNSAFE_getByType(TextBlockContent).props.style).toMatchObject({
    fontSize: 14,
    lineHeight: 22.4,
  });
});

it('preserves the empty paragraph line boxes through editor formatting and save', async () => {
  const content = {
    ...blank,
    children: [{ type: 'extended-text', text: 'Continue' }],
  };
  const source = JSON.stringify({
    root: {
      type: 'root',
      children: [
        content,
        { ...blank, style: 'font-size: 0.75rem;' },
        content,
        { ...blank, style: '' },
        content,
      ],
    },
  });
  const ref = createRef<RichTextEditorHandle>();
  const renderEditor = (bodyJson: string) =>
    render(
      <Portal.Host>
        <RteDefinitionsProvider definitions={textNodeDefinitions}>
          <RichTextEditor
            ref={ref}
            autoFocusEmpty={false}
            initialBodyJson={bodyJson}
          />
        </RteDefinitionsProvider>
      </Portal.Host>,
    );
  const result = renderEditor(source);
  const inputs = result.getAllByTestId(/^enriched-input-/);

  expect(inputs).toHaveLength(5);
  const styledInput = inputs[1];
  const styledProps = StyleSheet.flatten(styledInput.props.style);
  expect(styledProps).toMatchObject({
    fontSize: 12,
    lineHeight: 19.2,
    height: 20,
  });

  const beforeEdit = JSON.parse(await ref.current!.prepareSave());
  expect(beforeEdit.root.children[1].style).toBe('font-size: 0.75rem;');
  expect(beforeEdit.root.children[3].style).toBe('');

  fireEvent(styledInput, 'focus');
  fireEvent(styledInput, 'changeHtml', '<p>g</p>');
  const typedStyledProps = StyleSheet.flatten(
    result.getByTestId(styledInput.props.testID).props.style,
  );
  expect(typedStyledProps.height).toBeUndefined();
  expect(typedStyledProps).toMatchObject({
    fontSize: 12,
    lineHeight: styledProps.lineHeight,
    minHeight: styledProps.height,
  });
  const typedBody = await ref.current!.prepareSave();
  const typed = JSON.parse(typedBody);
  expect(typed.root.children[1].children[0].style).toContain('font-size: 12px');
  expect(typed.root.children[1].children[0].style).toContain(
    'line-height: 19.2px',
  );
  fireEvent(styledInput, 'changeHtml', '<p></p>');
  expect(
    StyleSheet.flatten(result.getByTestId(styledInput.props.testID).props.style)
      .height,
  ).toBe(20);

  const plainInput = inputs[3];
  const plainStyle = StyleSheet.flatten(plainInput.props.style);
  expect(plainStyle).toMatchObject({
    fontSize: 14,
    lineHeight: 22.4,
    height: 23,
  });
  fireEvent(plainInput, 'focus');
  fireEvent(plainInput, 'changeHtml', '<p>g</p>');
  const typedStyle = StyleSheet.flatten(
    result.getByTestId(plainInput.props.testID).props.style,
  );
  expect(typedStyle.height).toBeUndefined();
  expect(typedStyle).toMatchObject({
    minHeight: plainStyle.height,
    fontSize: plainStyle.fontSize,
    lineHeight: plainStyle.lineHeight,
  });
  fireEvent(plainInput, 'changeHtml', '<p></p>');
  expect(
    StyleSheet.flatten(result.getByTestId(plainInput.props.testID).props.style)
      .height,
  ).toBe(23);

  fireEvent(inputs[1], 'focus');
  fireEvent.press(result.getByLabelText('Format'));
  const drawer = mockTypographyDrawer.mock.lastCall?.[0];
  expect(drawer?.visible).toBe(true);
  expect(drawer?.selectedStyle?.fontSize).toBe(12);
  act(() => drawer?.onSelectFontSize(16));
  expect(
    StyleSheet.flatten(
      result.getAllByTestId(/^enriched-input-/)[1].props.style,
    ),
  ).toMatchObject({ fontSize: 16, height: 26, lineHeight: 25.6 });
  const saved = await ref.current!.prepareSave();
  result.unmount();
  const typedViewer = render(
    <RteDefinitionsProvider definitions={textNodeDefinitions}>
      <RichTextRenderer bodyJson={typedBody} />
    </RteDefinitionsProvider>,
  );
  expect(
    typedViewer.UNSAFE_getAllByType(Paragraph)[1].findByType(TextBlockContent)
      .props.style,
  ).toMatchObject({ fontSize: 12, lineHeight: 19.2 });
  typedViewer.unmount();
  const viewer = render(
    <RteDefinitionsProvider definitions={textNodeDefinitions}>
      <RichTextRenderer bodyJson={saved} />
    </RteDefinitionsProvider>,
  );
  const paragraphs = viewer.UNSAFE_getAllByType(Paragraph);
  expect(
    StyleSheet.flatten(paragraphs[1].findByType(View).props.style).height,
  ).toBe(26);
  expect(
    StyleSheet.flatten(paragraphs[3].findByType(View).props.style).height,
  ).toBe(23);
  const typedReopened = renderEditor(typedBody);
  expect(
    StyleSheet.flatten(
      typedReopened.getAllByTestId(/^enriched-input-/)[1].props.style,
    ),
  ).toMatchObject({ fontSize: 12, lineHeight: 19.2, minHeight: 20 });
  typedReopened.unmount();
  const reopened = renderEditor(saved);
  expect(
    StyleSheet.flatten(
      reopened.getAllByTestId(/^enriched-input-/)[1].props.style,
    ),
  ).toMatchObject({ fontSize: 16, height: 26, lineHeight: 25.6 });
});

it('keeps the normal input minimum for a lone empty editor', () => {
  const source = JSON.stringify({ root: { type: 'root', children: [blank] } });
  const result = render(
    <Portal.Host>
      <RteDefinitionsProvider definitions={textNodeDefinitions}>
        <RichTextEditor autoFocusEmpty={false} initialBodyJson={source} />
      </RteDefinitionsProvider>
    </Portal.Host>,
  );

  const input = result.getByTestId(/^enriched-input-/);
  expect(StyleSheet.flatten(input.props.style)).toMatchObject({
    minHeight: 23,
  });
  expect(StyleSheet.flatten(input.props.style).height).toBeUndefined();
});

it('keeps an inserted blank paragraph at the same height when focus moves', () => {
  const source = JSON.stringify({
    root: {
      type: 'root',
      children: [
        {
          ...blank,
          children: [{ type: 'extended-text', text: 'Continue' }],
        },
      ],
    },
  });
  const result = render(
    <Portal.Host>
      <RteDefinitionsProvider definitions={textNodeDefinitions}>
        <RichTextEditor autoFocusEmpty={false} initialBodyJson={source} />
      </RteDefinitionsProvider>
    </Portal.Host>,
  );
  const input = result.getByTestId(/^enriched-input-/);
  fireEvent(input, 'focus');
  fireEvent(input, 'keyboardAction', { key: 'Enter' });
  const inserted = result.getAllByTestId(/^enriched-input-/)[1];

  expect(inserted.props.autoFocus).toBe(true);
  expect(StyleSheet.flatten(inserted.props.style).height).toBe(23);
  fireEvent(input, 'focus');
  const unfocused = result.getByTestId(inserted.props.testID);
  expect(unfocused.props.autoFocus).toBe(false);
  expect(StyleSheet.flatten(unfocused.props.style).height).toBe(23);
});

it('isolates nested sibling chains and updates only the subscribed paragraph', () => {
  let groupRenders = 0;
  let groupRuntime: ReturnType<typeof useRteWidget>['currentBlock'];
  let childRuntime: ReturnType<typeof useRteWidget>['currentBlock'];
  function Group() {
    groupRenders += 1;
    const { currentBlock, renderBlockChildren } = useRteWidget();
    groupRuntime = currentBlock;
    useRteBlockState({ isEmpty: false });
    return <>{renderBlockChildren?.()}</>;
  }
  function Content() {
    const { node, currentBlock } = useRteWidget();
    childRuntime = currentBlock;
    const [isEmpty, setEmpty] = useState<boolean | undefined>(
      node.visible === false,
    );
    useRteBlockState({ isEmpty });
    return (
      <>
        <Text onPress={() => setEmpty(true)}>Empty content</Text>
        <Text onPress={() => setEmpty(undefined)}>Loading content</Text>
      </>
    );
  }
  const definitions = [
    ...textNodeDefinitions,
    createRteWidgetDefinition({
      component: Group,
      key: 'group',
      wireType: 'custom-group',
    }),
    createRteWidgetDefinition({
      component: Content,
      key: 'content',
      wireType: 'custom-content',
    }),
  ];
  const nodes = [
    {
      type: 'custom-group',
      children: [{ type: 'custom-content', visible: false }, blank],
    },
    blank,
  ];
  const source = JSON.stringify({ root: { type: 'root', children: nodes } });
  const result = render(
    <RteDefinitionsProvider definitions={definitions}>
      <RichTextRenderer bodyJson={source} />
    </RteDefinitionsProvider>,
  );
  const paragraphs = result.UNSAFE_getAllByType(Paragraph);
  expect(paragraphs).toHaveLength(2);
  expect(paragraphs[0].findAllByType(View)).toHaveLength(0);
  expect(paragraphs[1].findAllByType(View)).toHaveLength(0);
  expect(groupRuntime).toBeInstanceOf(BlockInstance);
  expect(childRuntime).toBeInstanceOf(BlockInstance);
  expect(groupRuntime?.prev).toBeUndefined();
  expect(groupRuntime?.next?.node.type).toBe('katana-paragraph');
  expect(childRuntime?.prev).toBeUndefined();
  expect(childRuntime?.next?.next).toBeUndefined();
  const before = groupRenders;
  fireEvent.press(result.getByText('Loading content'));
  expect(paragraphs[0].findAllByType(View)).toHaveLength(1);
  fireEvent.press(result.getByText('Empty content'));
  expect(paragraphs[0].findAllByType(View)).toHaveLength(0);
  expect(groupRenders).toBe(before);
  expect(source).toBe(
    JSON.stringify({ root: { type: 'root', children: nodes } }),
  );
});

jest.mock(
  '@rte-test/core/text/InlineTextInput',
  () => {
    const React = require('react');
    const { View } = require('react-native');
    const InlineTextInput = ({ ref, ...props }: React.ComponentProps<typeof import('@rte-test/core/text/InlineTextInput').InlineTextInput>) => {
      const { emitFixtureHtml, fixtureHtml } = require('@test-harness/inlineTextFixtures');
      const [defaultValue] = React.useState(() =>
        fixtureHtml(props.initialDocument, props.tag),
      );
      React.useImperativeHandle(ref, () => ({
        blur: jest.fn(),
        focus: jest.fn(),
        flushEdits: jest.fn(async () => {}),
        setSelection: jest.fn(),
        replaceDocument: jest.fn(),
        toggleBold: jest.fn(),
        toggleItalic: jest.fn(),
        toggleStrikeThrough: jest.fn(),
        toggleUnderline: jest.fn(),
      }));

      return React.createElement(View, {
        ...props,
        defaultValue,
        onChangeHtml: (html: string) => emitFixtureHtml(props, html),
        testID: props.testID ?? 'mock-enriched-input',
      });
    };

    return { InlineTextInput };
  },
);

import React from 'react';
import { StyleSheet } from 'react-native';
import { RichTextRenderer } from 'react-native-block-editor';

import { colors } from "@package-test/themes/appTheme";

import { fireEvent, render } from "@test-harness/rteRender";


const listWithInlineLinkBodyJson = JSON.stringify({
  root: {
    children: [
      {
        children: [
          {
            children: [
              {
                detail: 0,
                format: 0,
                mode: 'normal',
                style: '',
                text: 'For Event operator or Event admin staff',
                type: 'extended-text',
                version: 1,
              },
            ],
            direction: null,
            format: 'start',
            indent: 0,
            style: 'font-family: Arial;',
            textStyle: '',
            type: 'extended-listitem',
            value: 1,
            version: 1,
          },
          {
            children: [
              {
                children: [
                  {
                    detail: 0,
                    format: 0,
                    mode: 'normal',
                    style: '',
                    text: 'this is a link',
                    type: 'extended-text',
                    version: 1,
                  },
                ],
                direction: null,
                format: '',
                id: 'link-node',
                indent: 0,
                rel: null,
                target: null,
                title: null,
                type: 'link',
                url: 'https://www.baidu.com',
                version: 1,
              },
            ],
            direction: null,
            format: 'start',
            indent: 0,
            style: 'font-family: Arial;',
            textStyle: '',
            type: 'extended-listitem',
            value: 2,
            version: 1,
          },
        ],
        direction: null,
        format: '',
        indent: 0,
        listType: 'bullet',
        start: 1,
        tag: 'ul',
        type: 'list',
        version: 1,
      },
    ],
    direction: null,
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
});

const collapsibleTitleTableBodyJson = JSON.stringify({
  root: {
    children: [
      {
        buttonType: 'Plus',
        children: [
          {
            children: [
              {
                type: 'collapsible-toggle',
                version: 1,
              },
              {
                children: [
                  {
                    type: 'collapsible-title-placeholder',
                    version: 1,
                  },
                ],
                direction: null,
                format: '',
                indent: 0,
                style: '',
                tag: 'h2',
                textStyle: '',
                type: 'extended-heading',
                version: 1,
              },
              {
                children: [
                  {
                    children: [
                      {
                        backgroundColor: null,
                        cellWidth: '50%',
                        children: [
                          {
                            children: [
                              {
                                detail: 0,
                                format: 0,
                                mode: 'normal',
                                style: '',
                                text: 'Header cell',
                                type: 'extended-text',
                                version: 1,
                              },
                            ],
                            direction: null,
                            format: '',
                            indent: 0,
                            style: '',
                            textFormat: 0,
                            textStyle: '',
                            type: 'katana-paragraph',
                            version: 1,
                          },
                        ],
                        colSpan: 1,
                        headerState: 3,
                        rowSpan: 1,
                        type: 'katana-table-cell',
                        version: 1,
                      },
                      {
                        backgroundColor: null,
                        cellWidth: '50%',
                        children: [
                          {
                            children: [
                              {
                                detail: 0,
                                format: 0,
                                mode: 'normal',
                                style: '',
                                text: 'Second cell',
                                type: 'extended-text',
                                version: 1,
                              },
                            ],
                            direction: null,
                            format: '',
                            indent: 0,
                            style: '',
                            textFormat: 0,
                            textStyle: '',
                            type: 'katana-paragraph',
                            version: 1,
                          },
                        ],
                        colSpan: 1,
                        headerState: 1,
                        rowSpan: 1,
                        type: 'katana-table-cell',
                        version: 1,
                      },
                    ],
                    direction: null,
                    format: '',
                    indent: 0,
                    type: 'katana-table-row',
                    version: 1,
                  },
                ],
                direction: null,
                format: '',
                indent: 0,
                linkedColumns: true,
                lockedColumnWidths: false,
                type: 'katana-table',
                version: 1,
                width: '100%',
              },
            ],
            direction: null,
            format: '',
            indent: 0,
            type: 'collapsible-title',
            version: 1,
          },
          {
            children: [
              {
                children: [
                  {
                    detail: 0,
                    format: 0,
                    mode: 'normal',
                    style: '',
                    text: 'Collapsible content',
                    type: 'extended-text',
                    version: 1,
                  },
                ],
                direction: null,
                format: '',
                indent: 0,
                style: '',
                textFormat: 0,
                textStyle: '',
                type: 'katana-paragraph',
                version: 1,
              },
            ],
            direction: null,
            format: '',
            indent: 0,
            type: 'collapsible-content',
            version: 1,
          },
        ],
        direction: null,
        dividerColor: '#CFCFCF',
        format: '',
        indent: 0,
        open: true,
        showDivider: true,
        type: 'collapsible-container',
        version: 2,
        width: '100%',
      },
    ],
    direction: null,
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
});

describe('RichTextRenderer', () => {
  it('uses caller-defined default variable weight', () => {
    const bodyJson = JSON.stringify({
      root: {
        type: 'root',
        children: [
          {
            type: 'katana-paragraph',
            children: [
              {
                type: 'variable',
                variableName: 'greeting',
                text: '[Greeting]',
                format: 0,
                hasUserStyle: false,
              },
              {
                type: 'variable',
                variableName: 'product',
                text: '[Product]',
                format: 0,
                hasUserStyle: false,
              },
            ],
          },
        ],
      },
    });
    const view = render(
      <RichTextRenderer
        bodyJson={bodyJson}
        variableDefinitions={{
          greeting: { defaultBold: false, display: '[Greeting]' },
          product: { display: '[Product]' },
        }}
      />,
    );

    expect(
      StyleSheet.flatten(view.getByText('[Greeting]').props.style).fontWeight,
    ).not.toBe('700');
    expect(
      StyleSheet.flatten(view.getByText('[Product]').props.style).fontWeight,
    ).toBe('700');
  });

  it('renders links inside list items as inline text', () => {
    const onLinkPress = jest.fn();

    const { getByText, queryByText } = render(
      <RichTextRenderer
        bodyJson={listWithInlineLinkBodyJson}
        onLinkPress={onLinkPress}
      />,
    );

    expect(getByText('For Event operator or Event admin staff')).toBeTruthy();
    expect(queryByText('LINK')).toBeNull();
    expect(queryByText('Open media')).toBeNull();

    fireEvent.press(getByText('this is a link'));

    expect(onLinkPress).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://www.baidu.com',
      }),
    );
  });

  it('renders table blocks nested inside collapsible titles', () => {
    const { getByText, queryByText } = render(
      <RichTextRenderer bodyJson={collapsibleTitleTableBodyJson} />,
    );

    expect(getByText('Header cell')).toBeTruthy();
    expect(getByText('Second cell')).toBeTruthy();
    expect(getByText('Collapsible content')).toBeTruthy();
  });

  it('listItem.format=center 透传到 inner paragraph 渲染（与 Web Lexical 约定一致）', () => {
    // Web Lexical 把 listitem align 写在 outer extended-listitem.format 字段,
    // inner katana-paragraph 自身无 text-align. View 模式渲染必须把 listitem
    // 的 textAlign 透传到 inner paragraph, 否则 list center/right 显示为 left.
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            type: 'list',
            tag: 'ol',
            listType: 'number',
            start: 1,
            children: [
              {
                type: 'extended-listitem',
                value: 1,
                format: 'center',
                children: [
                  {
                    type: 'katana-paragraph',
                    children: [
                      {
                        type: 'extended-text',
                        text: 'centered item',
                        format: 0,
                      },
                    ],
                  },
                ],
              },
              {
                type: 'extended-listitem',
                value: 2,
                format: 'right',
                children: [
                  {
                    type: 'katana-paragraph',
                    children: [
                      {
                        type: 'extended-text',
                        text: 'right item',
                        format: 0,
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

    const { getByText, toJSON } = render(
      <RichTextRenderer bodyJson={bodyJson} />,
    );

    expect(getByText('centered item')).toBeTruthy();
    expect(getByText('right item')).toBeTruthy();

    // inner paragraph 渲染出的 <Text> style 应该拿到 listitem.format 的 textAlign.
    const json = JSON.stringify(toJSON());
    expect(json).toContain('"textAlign":"center"');
    expect(json).toContain('"textAlign":"right"');
  });

  it('listitem.format 优先级 > inner katana-paragraph.style', () => {
    // 复刻 web 产出 JSON 中的真实场景: listitem.format 是真正对齐语义,
    // inner katana-paragraph.style 经常冗余写 'text-align: left' (App serializer
    // 占位 / web 数据残留)。渲染时 listitem.format 应当胜出, 否则 inner 对齐
    // 会反覆盖 outer, list right/center 显示为 left。
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            type: 'list',
            tag: 'ol',
            listType: 'number',
            start: 1,
            children: [
              {
                type: 'extended-listitem',
                value: 2,
                format: 'right',
                indent: 0,
                style: '',
                textStyle:
                  'font-size: 14px; line-height: 20px; font-weight: 400; font-style: normal',
                children: [
                  {
                    type: 'katana-paragraph',
                    style: 'text-align: left;', // ← 与 outer 冲突, 应被覆盖
                    children: [
                      {
                        format: 0,
                        style:
                          'font-size: 14px; line-height: 20px; font-weight: 400; font-style: normal',
                        text: 'row2',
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

    const { toJSON } = render(<RichTextRenderer bodyJson={bodyJson} />);

    // inner paragraph 不应保留 'textAlign":"left"; outer 'right' 必须胜出
    const json = JSON.stringify(toJSON());
    expect(json).not.toContain('"textAlign":"left"');
    expect(json).toContain('"textAlign":"right"');
  });

  it('bodyJson 为空时渲染 legacy HTML', () => {
    const { getByText } = render(
      <RichTextRenderer htmlValue="<p>Legacy HTML description</p>" />,
    );

    expect(getByText('Legacy HTML description')).toBeTruthy();
  });

  it('shows the protected group background in View mode', () => {
    const bodyJson = JSON.stringify({
      root: {
        type: 'root',
        children: [
          {
            type: 'protected-content',
            children: [
              {
                type: 'katana-paragraph',
                children: [{ type: 'text', text: 'Purchase instructions' }],
              },
            ],
          },
        ],
      },
    });
    const { getByText, toJSON } = render(
      <RichTextRenderer bodyJson={bodyJson} />,
    );

    expect(getByText('Purchase instructions')).toBeTruthy();
    expect(JSON.stringify(toJSON())).toContain(colors.shades.a5);
  });

  it('bodyJson 非法时优先 fallback 到 htmlValue', () => {
    const { getByText, queryByText } = render(
      <RichTextRenderer
        bodyJson="{invalid json"
        htmlValue="<p>Safe HTML fallback</p>"
      />,
    );

    expect(getByText('Safe HTML fallback')).toBeTruthy();
    expect(queryByText('{invalid json')).toBeNull();
  });

  it('过滤 root 中非法节点，保留其他合法内容', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          null,
          'invalid-child',
          {
            children: [{ text: 'Safe node', type: 'extended-text' }],
            type: 'katana-paragraph',
          },
        ],
        type: 'root',
      },
    });

    const { getByText } = render(<RichTextRenderer bodyJson={bodyJson} />);

    expect(getByText('Safe node')).toBeTruthy();
  });
});

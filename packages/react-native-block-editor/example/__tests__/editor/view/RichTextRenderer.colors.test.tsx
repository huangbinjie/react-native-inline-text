/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { RichTextRenderer } from 'react-native-block-editor';

import { render } from '@test-harness/rteRender';

const bodyColor = '#999999';

it.each([
  {
    label: 'default link',
    linkStyle: '',
    textStyle: '',
    color: '#2081FF',
  },
  {
    label: 'styled link',
    linkStyle: 'color: #ee8800;',
    textStyle: '',
    color: '#2081FF',
  },
  {
    label: 'styled child',
    linkStyle: '',
    textStyle: 'color: #000000;',
    color: '#000000',
  },
  {
    label: 'unlinked text',
    linkStyle: '',
    textStyle: '',
    color: bodyColor,
    isUnlinked: true,
  },
])(
  'inherits $label color while retaining explicit child colors',
  ({ label, linkStyle, textStyle, color, isUnlinked }) => {
    const bodyJson = JSON.stringify({
      root: {
        type: 'root',
        children: [
          {
            type: 'katana-paragraph',
            children: [
              {
                type: isUnlinked ? 'autolink' : 'link',
                url: 'https://example.com',
                isUnlinked,
                style: linkStyle,
                children: [
                  {
                    type: 'extended-text',
                    text: label,
                    format: 1,
                    style: textStyle,
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    const view = render(
      <RichTextRenderer
        bodyJson={bodyJson}
        defaultTextStyle={{ color: bodyColor }}
      />,
    );
    expect(StyleSheet.flatten(view.getByText(label).props.style)).toMatchObject(
      { color, fontWeight: '700' },
    );
  },
);

it('inherits body color through paragraph, inline and nested list items and markers', () => {
  const bodyJson = JSON.stringify({
    root: {
      type: 'root',
      children: [
        {
          type: 'list',
          listType: 'bullet',
          children: [
            {
              type: 'extended-listitem',
              children: [
                {
                  type: 'katana-paragraph',
                  children: [
                    {
                      type: 'extended-text',
                      text: 'Quantity principle',
                      format: 1,
                    },
                  ],
                },
              ],
            },
            {
              type: 'extended-listitem',
              children: [
                { type: 'extended-text', text: 'Inline item' },
                {
                  type: 'list',
                  listType: 'number',
                  children: [
                    {
                      type: 'extended-listitem',
                      children: [
                        { type: 'extended-text', text: 'Nested item' },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  });
  const view = render(
    <RichTextRenderer
      bodyJson={bodyJson}
      defaultTextStyle={{ color: bodyColor }}
    />,
  );
  for (const text of [
    'Quantity principle',
    'Inline item',
    'Nested item',
    'A.',
  ]) {
    expect(StyleSheet.flatten(view.getByText(text).props.style).color).toBe(
      bodyColor,
    );
  }
  for (const marker of view.getAllByText('•')) {
    expect(StyleSheet.flatten(marker.props.style).color).toBe(bodyColor);
  }
});

it('retains explicit list, item and inline colors over the body default', () => {
  const bodyJson = JSON.stringify({
    root: {
      type: 'root',
      children: [
        {
          type: 'list',
          listType: 'bullet',
          style: 'color: #ee8800;',
          children: [
            {
              type: 'extended-listitem',
              children: [{ type: 'extended-text', text: 'List color' }],
            },
            {
              type: 'extended-listitem',
              textStyle: 'color: #000000;',
              children: [{ type: 'extended-text', text: 'Item black' }],
            },
            {
              type: 'extended-listitem',
              children: [
                {
                  type: 'extended-text',
                  text: 'Inline black',
                  style: 'color: #000000;',
                },
              ],
            },
          ],
        },
      ],
    },
  });
  const view = render(
    <RichTextRenderer
      bodyJson={bodyJson}
      defaultTextStyle={{ color: bodyColor }}
    />,
  );
  expect(
    StyleSheet.flatten(view.getByText('List color').props.style).color,
  ).toBe('#ee8800');
  for (const text of ['Item black', 'Inline black']) {
    expect(StyleSheet.flatten(view.getByText(text).props.style).color).toBe(
      '#000000',
    );
  }
});

import React from 'react';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import type { WidgetDefinition } from 'react-native-block-editor/editor/core/registry/types';
import { buildBodyJsonFromEditorBlocks } from 'react-native-block-editor/editor/serialization/serialize';
import type { RichTextNode } from 'react-native-block-editor/editor/types';

import { createEditorBlocksFromBodyJson } from '@rte-test/serialization/deserialization';

const InformationLineSvg = () => null;

import { createEditorWidgetRegistry } from '@test-harness/rteRegistry';
import { registerEditorWidgets } from '@test-harness/rteRegistry';

type TicketRaw = {
  productId: string;
  quantity: number;
  type: 'katana-ticket';
};

type TicketData = {
  productId: string;
  quantity: number;
};

const ticketWidget: WidgetDefinition<TicketData, TicketRaw> = {
  key: 'ticket',
  wireType: 'katana-ticket',
  decode(raw) {
    return {
      productId: raw.productId,
      quantity: raw.quantity,
    };
  },
  encode(data) {
    return {
      productId: data.productId,
      quantity: data.quantity,
      type: 'katana-ticket',
    };
  },
  component: () => React.createElement('View'),
};

describe('editor widget serialization adapter', () => {

  it('preserves empty paragraphs between non-empty root blocks', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            children: [{ text: 'Before', type: 'extended-text' }],
            type: 'katana-paragraph',
          },
          { children: [], type: 'katana-paragraph' },
          { children: [], type: 'katana-paragraph' },
          {
            children: [{ text: 'After', type: 'extended-text' }],
            type: 'katana-paragraph',
          },
        ],
        type: 'root',
      },
    });

    const blocks = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );

    expect(blocks).toHaveLength(4);
    expect(blocks.map(block => block.data)).toMatchObject([
      { text: 'Before' },
      { text: '' },
      { text: '' },
      { text: 'After' },
    ]);

    const serialized = JSON.parse(
      buildBodyJsonFromEditorBlocks(blocks, createEditorWidgetRegistry()),
    );
    expect(serialized.root.children).toMatchObject([
      { children: [{ text: 'Before' }], type: 'katana-paragraph' },
      { children: [], type: 'katana-paragraph' },
      { children: [], type: 'katana-paragraph' },
      { children: [{ text: 'After' }], type: 'katana-paragraph' },
    ]);
  });

  it('removes only consecutive empty paragraphs at the end of the root', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            children: [{ text: 'Before', type: 'extended-text' }],
            type: 'katana-paragraph',
          },
          { children: [], type: 'katana-paragraph' },
          {
            children: [{ text: 'After', type: 'extended-text' }],
            type: 'katana-paragraph',
          },
          { children: [], type: 'katana-paragraph' },
          { children: [], type: 'katana-paragraph' },
        ],
        type: 'root',
      },
    });

    const blocks = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );

    expect(blocks).toHaveLength(3);
    expect(blocks.map(block => block.data)).toMatchObject([
      { text: 'Before' },
      { text: '' },
      { text: 'After' },
    ]);
  });

  it('keeps one editable block when the document contains only empty paragraphs', () => {
    const bodyJson = JSON.stringify({
      root: {
        children: [
          { children: [], type: 'katana-paragraph' },
          { children: [], type: 'katana-paragraph' },
        ],
        type: 'root',
      },
    });

    const blocks = createEditorBlocksFromBodyJson(
      bodyJson,
      null,
      createEditorWidgetRegistry(),
    );

    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      data: { text: '' },
      widgetKey: 'text',
    });
  });

  it('opens malformed JSON safely as a plain-text block', () => {
    expect(() =>
      createEditorBlocksFromBodyJson(
        '{not valid json',
        null,
        createEditorWidgetRegistry(),
      ),
    ).not.toThrow();

    const blocks = createEditorBlocksFromBodyJson(
      '{not valid json',
      null,
      createEditorWidgetRegistry(),
    );
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      data: { text: '{not valid json' },
      widgetKey: 'text',
    });
  });

  it('preserves a widget as unknown when its decoder rejects malformed fields', () => {
    const registry = new WidgetRegistry();
    registry.register({
      ...ticketWidget,
      decode: () => {
        throw new Error('malformed widget fields');
      },
    });

    const blocks = createEditorBlocksFromBodyJson(
      JSON.stringify({
        root: {
          children: [
            {
              productId: 123,
              quantity: 'not-a-number',
              type: 'katana-ticket',
            },
          ],
          type: 'root',
        },
      }),
      null,
      registry,
    );

    expect(blocks[0]).toMatchObject({
      data: {
        originalType: 'katana-ticket',
        raw: {
          productId: 123,
          quantity: 'not-a-number',
          type: 'katana-ticket',
        },
      },
      widgetKey: 'unknown',
    });
  });

  it('derives an insert option and block factory from widget registration', () => {
    const registry = new WidgetRegistry();
    const insertableWidget: WidgetDefinition<
      { sourceNode: { type: string } },
      { type: string }
    > = {
      component: () => React.createElement('View'),
      decode: raw => ({ sourceNode: raw }),
      encode: data => data.sourceNode,
      insert: {
        description: 'Insert a registered widget',
        devOnly: true,
        icon: InformationLineSvg,
        key: 'insertable',
        label: 'Insertable',
        sourceNode: { type: 'insertable' },
      },
      key: 'insertable',
      wireType: 'insertable',
    };

    registry.register(insertableWidget);

    expect(registry.getInsertOptions()).toMatchObject([
      {
        description: 'Insert a registered widget',
        key: 'insertable',
        widgetKey: 'insertable',
      },
    ]);
    expect(registry.createBlockFromInsert('insertable')).toMatchObject({
      data: { sourceNode: { type: 'insertable' } },
      widgetKey: 'insertable',
    });
  });

  it('keeps parent insert options navigational and creates blocks from leaf options', () => {
    const registry = new WidgetRegistry();
    const nestedWidget: WidgetDefinition<
      { sourceNode: { type: string } },
      { type: string }
    > = {
      component: () => React.createElement('View'),
      decode: raw => ({ sourceNode: raw }),
      encode: data => data.sourceNode,
      insert: {
        description: 'Choose a nested option',
        icon: InformationLineSvg,
        key: 'nested-parent',
        label: 'Nested parent',
        children: [
          {
            description: 'Insert a nested leaf',
            icon: InformationLineSvg,
            key: 'nested-leaf',
            label: 'Nested leaf',
            sourceNode: { type: 'nested-leaf' },
          },
        ],
      },
      key: 'nested-widget',
      wireType: 'nested-widget',
    };

    registry.register(nestedWidget);

    expect(registry.getInsertOptions()[0]?.children).toHaveLength(1);
    expect(registry.createBlockFromInsert('nested-parent')).toBeUndefined();
    expect(registry.getInsertOption('nested-leaf')).toMatchObject({
      key: 'nested-leaf',
      widgetKey: 'nested-widget',
    });
    expect(registry.createBlockFromInsert('nested-leaf')).toMatchObject({
      data: { sourceNode: { type: 'nested-leaf' } },
      widgetKey: 'nested-widget',
    });
  });

  it('round-trips a registered external widget through bodyJson', () => {
    const registry = new WidgetRegistry();
    registry.register(ticketWidget);

    const bodyJson = JSON.stringify({
      root: {
        children: [
          {
            productId: 'product-1',
            quantity: 2,
            type: 'katana-ticket',
          },
        ],
        type: 'root',
      },
    });

    const blocks = createEditorBlocksFromBodyJson(bodyJson, null, registry);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({
      data: { productId: 'product-1', quantity: 2 },
      widgetKey: 'ticket',
    });

    const encoded = JSON.parse(buildBodyJsonFromEditorBlocks(blocks, registry));
    expect(encoded.root.children).toEqual([
      {
        productId: 'product-1',
        quantity: 2,
        type: 'katana-ticket',
      },
    ]);
  });

  it('preserves an unregistered wire node through the production decode path', () => {
    const registry = new WidgetRegistry();
    const raw = {
      nested: {
        enabled: true,
      },
      type: 'future-widget',
      version: 4,
    };

    const blocks = createEditorBlocksFromBodyJson(
      JSON.stringify({
        root: {
          children: [raw],
          type: 'root',
        },
      }),
      null,
      registry,
    );

    expect(blocks[0]).toMatchObject({
      data: {
        originalType: 'future-widget',
        raw,
      },
      widgetKey: 'unknown',
    });
    expect(
      JSON.parse(buildBodyJsonFromEditorBlocks(blocks, registry)).root.children,
    ).toEqual([raw]);
  });

  it('lets a custom definition override a standard wire node in production decode', () => {
    const registry = new WidgetRegistry();
    const customParagraph: WidgetDefinition<
      { marker: string },
      { children?: unknown[]; type: 'katana-paragraph' }
    > = {
      key: 'custom-paragraph',
      wireType: 'katana-paragraph',
      matches: raw => raw.type === 'katana-paragraph',
      decode: () => ({ marker: 'custom' }),
      encode: data => ({ marker: data.marker, type: 'katana-paragraph' }),
      component: () => React.createElement('View'),
    };
    registry.register(customParagraph);
    registerEditorWidgets(registry);

    const blocks = createEditorBlocksFromBodyJson(
      JSON.stringify({
        root: {
          children: [
            {
              children: [{ text: 'standard parser content' }],
              type: 'katana-paragraph',
            },
          ],
          type: 'root',
        },
      }),
      null,
      registry,
    );

    expect(blocks).toEqual([
      {
        data: { marker: 'custom' },
        id: expect.any(String),
        widgetKey: 'custom-paragraph',
      },
    ]);
  });
});

import React from 'react';
import {
  WidgetRegistry,
  decodeBlock,
  decodeGenericBlock,
  encodeBlock,
} from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import type {
  EditorBlock,
  WidgetDefinition,
  WidgetHtmlSerializeContext,
  WidgetRaw,
} from 'react-native-block-editor/editor/core/registry/types';

type TicketRaw = {
  type: 'katana-ticket';
  productId: string;
  quantity: number;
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
      type: 'katana-ticket',
      productId: data.productId,
      quantity: data.quantity,
    };
  },
  component: () => React.createElement('View'),
};

const customTicketBlock: EditorBlock<TicketData> = {
  data: { productId: 'product-1', quantity: 1 },
  id: 'ticket-1',
  widgetKey: 'ticket',
};

describe('WidgetRegistry', () => {
  it('represents custom data without extending the legacy block union', () => {
    expect(customTicketBlock.widgetKey).toBe('ticket');
    expect(customTicketBlock.data.productId).toBe('product-1');
  });

  it('decodes and encodes a registered widget without changing its wire type', () => {
    const registry = new WidgetRegistry();
    registry.register(ticketWidget);

    const block = decodeBlock(
      {
        type: 'katana-ticket',
        productId: 'product-1',
        quantity: 2,
      },
      registry,
      () => 'block-1',
    );

    expect(block).toEqual({
      id: 'block-1',
      widgetKey: 'ticket',
      data: { productId: 'product-1', quantity: 2 },
    });
    expect(encodeBlock(block, registry)).toEqual({
      type: 'katana-ticket',
      productId: 'product-1',
      quantity: 2,
    });
  });

  it('rejects duplicate widget keys and wire types', () => {
    const registry = new WidgetRegistry();
    registry.register(ticketWidget);

    expect(() =>
      registry.register({ ...ticketWidget, wireType: 'other' }),
    ).toThrow('Duplicate widget key: ticket');
    expect(() => registry.register({ ...ticketWidget, key: 'other' })).toThrow(
      'Duplicate bodyJson type: katana-ticket',
    );
  });

  it('preserves an unregistered wire node as an unknown block', () => {
    const registry = new WidgetRegistry();
    const raw = {
      type: 'future-widget',
      version: 3,
      nested: { value: true },
    };

    const block = decodeBlock(raw, registry, () => 'unknown-1');

    expect(block).toEqual({
      id: 'unknown-1',
      widgetKey: 'unknown',
      data: {
        originalType: 'future-widget',
        raw,
      },
    });
    expect(encodeBlock(block, registry)).toBe(raw);
  });

  it('decodes a generic block without adding a legacy block type', () => {
    const registry = new WidgetRegistry();
    registry.register(ticketWidget);

    expect(
      decodeGenericBlock(
        { type: 'katana-ticket', productId: 'product-1', quantity: 2 },
        registry,
        () => 'generic-1',
      ),
    ).toEqual({
      data: { productId: 'product-1', quantity: 2 },
      id: 'generic-1',
      widgetKey: 'ticket',
    });
  });

  it('fails loudly when encoding a block whose widget is not registered', () => {
    const registry = new WidgetRegistry();

    expect(() =>
      encodeBlock(
        {
          id: 'block-1',
          widgetKey: 'missing',
          data: {},
        },
        registry,
      ),
    ).toThrow('Widget is not registered: missing');
  });

  it('selects the matching definition when widgets share a wire type', () => {
    const registry = new WidgetRegistry();
    const makeDefinition = (
      key: string,
      kind: string,
    ): WidgetDefinition<{ kind: string }, WidgetRaw & { kind: string }> => ({
      key,
      wireType: 'shared-wire',
      matches: raw => raw.kind === kind,
      decode: raw => ({ kind: raw.kind }),
      encode: data => ({ kind: data.kind, type: 'shared-wire' }),
      component: () => React.createElement('View'),
    });

    registry.register(makeDefinition('alpha', 'alpha'));
    registry.register(makeDefinition('beta', 'beta'));

    expect(
      decodeGenericBlock(
        { kind: 'beta', type: 'shared-wire' },
        registry,
        () => 'shared-1',
      ),
    ).toEqual({
      data: { kind: 'beta' },
      id: 'shared-1',
      widgetKey: 'beta',
    });
  });

  it('clones an injected registry without mutating the caller registry', () => {
    const registry = new WidgetRegistry();
    registry.register(ticketWidget);

    const clone = registry.clone();
    expect(clone).not.toBe(registry);
    expect(clone.getByKey('ticket')).toBeTruthy();
    expect(registry.getByKey('table')).toBeUndefined();
  });

  it('serializes a complete document through widget-owned HTML exporters', () => {
    const registry = new WidgetRegistry();
    registry.register({
      key: 'custom-text',
      wireType: 'custom-text',
      decode: raw => raw,
      encode: data => data,
      component: () => null,
      toHtml: (node: WidgetRaw, context: WidgetHtmlSerializeContext) =>
        context.escapeHtml(String(node.text ?? '')),
    });
    registry.register({
      key: 'custom-card',
      wireType: 'custom-card',
      decode: raw => raw,
      encode: data => data,
      component: () => null,
      toHtml: (node: WidgetRaw, context: WidgetHtmlSerializeContext) =>
        `<section>${context.serializeChildren(Array.isArray(node.children) ? node.children : undefined)}</section>`,
    });

    expect(
      registry.serializeBodyJsonToHtml({
        root: {
          type: 'root',
          children: [
            {
              type: 'custom-card',
              children: [{ type: 'custom-text', text: 'Custom' }],
            },
          ],
        },
      }),
    ).toBe('<section>Custom</section>');
  });
});

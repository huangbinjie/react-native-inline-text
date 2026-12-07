/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Standalone editor regression coverage.
 */
import React from 'react';
import { Text } from 'react-native';
import {
  RichTextRenderer,
  RteDefinitionsProvider,
} from 'react-native-block-editor';
import { useRteWidget } from 'react-native-block-editor/editor/core/context/RteWidgetContext';
import {
  WidgetRegistry,
  decodeBlock,
  encodeBlock,
} from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import {
  type RteBusinessWidgetData,
  createRteWidgetDefinition,
} from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';
import { applyWidgetResize } from 'react-native-block-editor/editor/core/selection-menu/resizeDimensions';
import type { WidgetMenuContext } from 'react-native-block-editor/editor/core/selection-menu/types';

import { RichTextContainer } from '@rte-test/core/RichTextContainer';
import { render } from '@testing-library/react-native';

interface ValueData {
  value: number;
}
function Counter() {
  const { mode, node } = useRteWidget();
  return <Text>{`${mode}:${node.value}`}</Text>;
}

describe('createRteWidgetDefinition', () => {
  it('converts a two-axis resize before the widget maps the fields', () => {
    const definition = createRteWidgetDefinition({
      component: Counter,
      key: 'sized',
      wireType: 'sized',
      resize: {
        readSize: node => ({
          width: node.cardWidth as string,
          height: node.cardHeight as string,
        }),
        getSizeBasis: (_data, contentWidth) => ({
          width: contentWidth,
          height: 200,
        }),
        applySize: ({ sourceNode }, size) => ({
          sourceNode: {
            ...sourceNode,
            cardWidth: size.width,
            cardHeight: size.height,
          },
        }),
      },
    });
    const resize = definition.resize!;
    const size = { width: 100, height: 80 };
    const node = definition.encode(
      applyWidgetResize(
        resize,
        definition.decode({ type: 'sized' }),
        size,
        400,
      ),
    );
    expect(node).toEqual({
      type: 'sized',
      cardWidth: '25%',
      cardHeight: '40%',
    });
    expect(resize.getLayout(node, 400)).toMatchObject(size);
  });

  it('provides a complete two-axis resize for standard width and height fields', () => {
    const definition = createRteWidgetDefinition({
      component: Counter,
      key: 'sized',
      wireType: 'sized',
      resize: {},
    });
    const source = { type: 'sized', width: '50%', position: 'right' };
    const resize = definition.resize!;
    expect(resize.getLayout(source, 400)).toEqual({
      width: 200,
      alignSelf: 'flex-end',
    });
    const size = { width: 140, height: 90 };
    const node = definition.encode(
      applyWidgetResize(resize, definition.decode(source), size, 400),
    );
    expect(node).toEqual({ ...source, width: '35%', height: 90 });
    expect(resize.getLayout(node, 600)).toEqual({
      width: 210,
      height: 90,
      alignSelf: 'flex-end',
    });
  });

  it('adds alignment to the menu of a standard resizable widget', () => {
    const definition = createRteWidgetDefinition({
      component: Counter,
      key: 'sized',
      wireType: 'sized',
      resize: { minWidth: 100 },
      selectionMenu: () => [
        { key: 'edit', label: 'Edit', onPress: jest.fn() },
        { key: 'delete', label: 'Delete', onPress: jest.fn() },
      ],
    });
    let data = definition.decode({
      type: 'sized',
      width: '50%',
      position: 'right',
    });
    const context: WidgetMenuContext<RteBusinessWidgetData> = {
      blockId: 'sized',
      contentWidth: 400,
      canRemove: true,
      t: ((key: string) => key) as never,
      getData: () => data,
      updateData: update => {
        data = update(data);
        return true;
      },
      remove: jest.fn(),
      closeMenu: jest.fn(),
    };
    const menu = () => definition.selectionMenu?.(context) ?? [];
    expect(menu().map(item => item.key)).toEqual([
      'edit',
      'alignment',
      'delete',
    ]);
    const choices = menu().find(item => item.key === 'alignment')?.children;
    expect(choices?.find(item => item.checked)?.key).toBe('right');
    choices?.find(item => item.key === 'float-left')?.onPress?.();
    expect(definition.encode(data)).toMatchObject({
      width: '50%',
      position: 'float-left',
    });
    expect(
      definition
        .selectionMenu?.({ ...context, contentWidth: 100 })
        .map(item => item.key),
    ).toEqual(['edit', 'delete']);
  });

  it('declares decorator semantics independently of wire types', () => {
    const regular = createRteWidgetDefinition({
      component: Counter,
      key: 'block',
      wireType: 'block',
    });
    const native = createRteWidgetDefinition({
      component: Counter,
      key: 'native',
      wireType: 'native',
      isDecorator: false,
    });
    const registry = new WidgetRegistry();
    registry.register(regular);
    registry.register(native);
    expect(
      registry.getViewByWireType('block', { type: 'block' })?.isDecorator,
    ).toBe(true);
    expect(
      registry.getViewByWireType('native', { type: 'native' })?.isDecorator,
    ).toBe(false);
  });
  it('uses direct decode/encode with the same component in both modes', () => {
    const definition = createRteWidgetDefinition<ValueData>({
      key: 'counter',
      wireType: 'counter',
      wireTypes: ['counter', 'legacy-counter'],
      component: Counter,
      decode: node => ({ value: Number(node.value) }),
      encode: data => ({ type: 'counter', value: data.value }),
      toHtml: (node, context) =>
        `<span>${context.escapeHtml(String(node.value))}</span>`,
    });
    const registry = new WidgetRegistry();
    registry.register(definition);
    const block = decodeBlock(
      { type: 'legacy-counter', value: '12' },
      registry,
    );
    expect(block.data).toEqual({ value: 12 });
    expect(encodeBlock(block, registry)).toEqual({
      type: 'counter',
      value: 12,
    });
    expect(
      registry.getViewByWireType('legacy-counter', { type: 'legacy-counter' })
        ?.component,
    ).toBe(definition.component);
    expect(
      registry.serializeBodyJsonToHtml({
        root: { type: 'root', children: [{ type: 'counter', value: '<12>' }] },
      }),
    ).toBe('<span>&lt;12&gt;</span>');
  });
  it('injects definitions at the App boundary and supports memoized components', () => {
    const definition = createRteWidgetDefinition({
      component: React.memo(Counter),
      key: 'memo',
      wireType: 'memo',
    });
    const { getByText } = render(
      <RteDefinitionsProvider definitions={[definition]}>
        <RichTextRenderer
          bodyJson={JSON.stringify({
            root: { type: 'root', children: [{ type: 'memo', value: 12 }] },
          })}
        />
      </RteDefinitionsProvider>,
    );
    expect(getByText('view:12')).toBeTruthy();
  });
  it('keeps a nested readonly projection in view mode inside an editing host', () => {
    const registry = new WidgetRegistry();
    registry.register(
      createRteWidgetDefinition({
        component: Counter,
        key: 'counter',
        wireType: 'counter',
      }),
    );
    const { getByText } = render(
      <RichTextContainer widgetRegistry={registry}>
        <RichTextRenderer
          bodyJson={JSON.stringify({
            root: { type: 'root', children: [{ type: 'counter', value: 12 }] },
          })}
        />
      </RichTextContainer>,
    );
    expect(getByText('view:12')).toBeTruthy();
  });
});

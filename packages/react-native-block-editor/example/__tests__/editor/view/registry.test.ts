import React from 'react';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import { createRteWidgetDefinition } from 'react-native-block-editor/editor/core/registry/createRteWidgetDefinition';
import type { WidgetDefinition } from 'react-native-block-editor/editor/core/registry/types';

const editDefinition: WidgetDefinition = {
  component: () => React.createElement('View'),
  decode: raw => raw,
  encode: data => data as Record<string, unknown>,
  key: 'example',
  view: {
    component: () => React.createElement('Text'),
    kind: 'block',
    wireType: 'example-node',
  },
  wireType: 'example-node',
};

describe('WidgetRegistry view definitions', () => {
  it('builds both hosts from one business component without a kind option', () => {
    const BusinessComponent = () => React.createElement('View');
    const definition = createRteWidgetDefinition({
      component: BusinessComponent,
      key: 'business-example',
      wireType: 'business-example',
    });

    expect(definition.component).toBeDefined();
    expect(definition.view).toMatchObject({
      kind: 'block',
      wireType: 'business-example',
    });
  });

  it('indexes Edit and View definitions independently', () => {
    const registry = new WidgetRegistry();
    registry.register(editDefinition);

    expect(registry.getByWireType('example-node')).toBe(editDefinition);
    expect(registry.getViewByWireType('example-node')).toMatchObject({
      kind: 'block',
    });
  });

  it('preserves view definitions when cloning a registry', () => {
    const registry = new WidgetRegistry();
    registry.register(editDefinition);

    const clone = registry.clone();

    expect(clone).not.toBe(registry);
    expect(clone.getViewByWireType('example-node')).toEqual(
      registry.getViewByWireType('example-node'),
    );
  });

  it('lets a matching wildcard viewer override an exact viewer', () => {
    const registry = new WidgetRegistry();
    registry.registerInternalView({
      kind: 'inline',
      matches: raw => raw.protectedToken === true,
      wireType: '*',
    });
    registry.registerInternalView({
      kind: 'inline',
      wireType: 'extended-text',
    });

    expect(
      registry.getViewByWireType('extended-text', {
        protectedToken: true,
        type: 'extended-text',
      })?.matches,
    ).toBeDefined();
    expect(
      registry.getViewByWireType('extended-text', {
        type: 'extended-text',
      })?.matches,
    ).toBeUndefined();
  });
});

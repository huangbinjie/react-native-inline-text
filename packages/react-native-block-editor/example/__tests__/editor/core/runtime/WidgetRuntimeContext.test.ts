import { WidgetRuntimeContextImpl } from '@rte-test/core/runtime/WidgetRuntimeContext';

describe('WidgetRuntimeContextImpl', () => {
  it('prepares attached child blocks before the parent and unregisters handlers', async () => {
    const root = new WidgetRuntimeContextImpl('root', 'root');
    const child = new WidgetRuntimeContextImpl('child', 'custom');
    const order: string[] = [];
    root.attachChildRuntime(child);
    const childPrepare = jest.fn(() => {
      order.push('child');
    });
    const unregister = child.registerPrepareSave(childPrepare);
    root.registerPrepareSave(() => {
      order.push('parent');
    });
    await root.prepareSave();
    expect(order).toEqual(['child', 'parent']);
    expect(childPrepare).toHaveBeenCalledWith();
    unregister();
    order.length = 0;
    await root.prepareSave();
    expect(order).toEqual(['parent']);
  });

  it('does not detach a replacement runtime when the old block unmounts', async () => {
    const root = new WidgetRuntimeContextImpl('root', 'root');
    const old = new WidgetRuntimeContextImpl('same-id', 'custom');
    const replacement = new WidgetRuntimeContextImpl('same-id', 'custom');
    const called = jest.fn();
    replacement.registerPrepareSave(() => {
      called();
    });
    const detachOld = root.attachChildRuntime(old);
    root.attachChildRuntime(replacement);
    detachOld();
    await root.prepareSave();
    expect(called).toHaveBeenCalledTimes(1);
  });

  it('stops preparing remaining handlers when its widget is disposed during an async handler', async () => {
    const runtime = new WidgetRuntimeContextImpl('node', 'custom');
    let finish!: () => void;
    runtime.registerPrepareSave(
      () =>
        new Promise<void>(resolve => {
          finish = resolve;
        }),
    );
    const next = jest.fn();
    runtime.registerPrepareSave(next);
    const pending = runtime.prepareSave();
    runtime.dispose();
    finish();
    await pending;
    expect(next).not.toHaveBeenCalled();
  });
  it('reuses a region instance for the same region id', () => {
    const runtime = new WidgetRuntimeContextImpl('block-1', 'ticket');

    const first = runtime.createRegion('main', ['content']);
    const second = runtime.createRegion('main', ['content']);

    expect(first).toBe(second);
    expect(runtime.getRegion('main')).toBe(first);
  });

  it('removes all regions when disposed', () => {
    const runtime = new WidgetRuntimeContextImpl('block-1', 'ticket');
    runtime.createRegion('main', []);

    runtime.dispose();

    expect(runtime.getRegion('main')).toBeUndefined();
  });

  it('rejects new regions after dispose', () => {
    const runtime = new WidgetRuntimeContextImpl('block-1', 'ticket');

    runtime.dispose();

    expect(() => runtime.createRegion('late', [])).toThrow(
      'Widget runtime is disposed: block-1',
    );
  });

  it('closes existing regions when disposed', () => {
    const runtime = new WidgetRuntimeContextImpl('block-1', 'ticket');
    const region = runtime.createRegion('main', []);

    runtime.dispose();

    expect(() =>
      region.attachSurface({
        attach: jest.fn(),
        detach: jest.fn(),
        blur: jest.fn(),
        focus: jest.fn(),
        getSelection: jest.fn(() => null),
        setSelection: jest.fn(),
      }),
    ).toThrow('Editable region is disposed: block-1/main');
  });
});

it('recognizes focused regions in attached child documents and releases ownership on detach', () => {
  const root = new WidgetRuntimeContextImpl('root', 'container');
  const child = new WidgetRuntimeContextImpl('child', 'text');
  child.createRegion('main', []);
  const detach = root.attachChildRuntime(child);
  expect(root.containsRegion('child')).toBe(true);
  expect(root.containsRegion('main')).toBe(true);
  expect(root.containsRegion('other')).toBe(false);
  detach();
  expect(root.containsRegion('child')).toBe(false);
  expect(root.containsRegion('main')).toBe(false);
  child.dispose();
  expect(child.containsRegion('child')).toBe(false);
});

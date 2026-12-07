/**
 * @author 黄斌杰
 * @date 2026-10-26
 * @description Linked sibling identity, subscriptions and immutable source nodes.
 */
import { EditorDocument } from 'react-native-block-editor/editor/core/EditorDocument';
import { WidgetRegistry } from 'react-native-block-editor/editor/core/registry/WidgetRegistry';
import {
  BlockInstance,
  createViewBlockInstances,
} from 'react-native-block-editor/editor/core/runtime/BlockInstance';

it('links the sibling group and exposes runtime state without changing JSON', () => {
  const nodes = [{ type: 'first' }, { type: 'second' }, { type: 'third' }];
  const before = JSON.stringify(nodes);
  const blocks = createViewBlockInstances(nodes, () => true);
  expect(blocks[0]).toBeInstanceOf(BlockInstance);
  expect(blocks[0].prev).toBeUndefined();
  expect(blocks[0].next).toBe(blocks[1]);
  expect(blocks[1].prev).toBe(blocks[0]);
  expect(blocks[1].next).toBe(blocks[2]);
  expect(blocks[2].next).toBeUndefined();
  expect(blocks[1].node).toBe(nodes[1]);
  const notify = jest.fn();
  const unsubscribe = blocks[1].subscribeVisibility!(notify);
  blocks[0].setIsEmpty(true);
  blocks[0].setIsEmpty(true);
  expect(notify).toHaveBeenCalledTimes(1);
  expect(blocks[1].prev?.isEmpty).toBe(true);
  blocks[0].setIsEmpty(undefined);
  expect(notify).toHaveBeenCalledTimes(2);
  unsubscribe();
  blocks[0].setIsEmpty(false);
  expect(notify).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(nodes)).toBe(before);
});

it('rebuilds links after reorder/deletion without cross-group state', () => {
  const nodes = [{ type: 'a' }, { type: 'b' }, { type: 'c' }];
  const original = createViewBlockInstances(nodes, () => true);
  original[1].setIsEmpty(true);
  const changed = createViewBlockInstances([nodes[2], nodes[0]], () => true);
  expect(changed[0].next?.node).toBe(nodes[0]);
  expect(changed[1].prev?.node).toBe(nodes[2]);
  expect(changed[0].isEmpty).toBeUndefined();
  const notify = jest.fn();
  changed[0].subscribeVisibility!(notify);
  original[0].setIsEmpty(false);
  expect(notify).not.toHaveBeenCalled();
});

it('publishes editor content only to the changed block and the document observer', () => {
  const first = { id: 'first', widgetKey: 'text', data: { text: 'before' } };
  const second = { id: 'second', widgetKey: 'text', data: { text: 'other' } };
  const registry = new WidgetRegistry();
  const document = new EditorDocument([first, second], () => registry);
  const order = document.getOrder();
  const [block, sibling] = order;
  const changed = jest.fn();
  const siblingChanged = jest.fn();
  const layoutChanged = jest.fn();
  const documentChanged = jest.fn();
  block.subscribe(changed);
  sibling.subscribe(siblingChanged);
  document.subscribeLayout(layoutChanged);
  document.subscribe(documentChanged);
  const next = { ...first, data: { text: 'after' } };

  document.updateBlock(block, next, true, true);

  expect(document.getOrder()).toBe(order);
  expect(document.getLayoutBlocks()[0]).toBe(first);
  expect(block.getSnapshot()).toBe(next);
  expect(document.current[0]).toBe(next);
  expect(changed).toHaveBeenCalledTimes(1);
  expect(documentChanged).toHaveBeenCalledTimes(1);
  expect(siblingChanged).not.toHaveBeenCalled();
  expect(layoutChanged).not.toHaveBeenCalled();

  document.replace([second, next]);
  expect(document.getOrder()).toEqual([sibling, block]);
  expect(block.prev).toBe(sibling);
  document.replace([next]);
  expect(document.getOrder()[0]).toBe(block);
  expect(block.prev).toBeUndefined();
  expect(sibling.next).toBeUndefined();
});

/**
 * @author 黄斌杰
 * @date 2026-11-17
 * @description Stable editor block instances and document subscriptions.
 */
import { logError } from "../../../../utils/system/logger";

import type { EditorBlock } from '../edit/types';
import type { RichTextNode } from '../types';
import type { WidgetRegistry } from './registry/WidgetRegistry';
import { BlockInstance, linkBlockInstances } from './runtime/BlockInstance';

export interface EditorDocumentChange {
  getBlocks(): readonly EditorBlock[];
  widgetsRevision: number;
}

type Listener = () => void;

export class EditorDocument {
  private readonly contentListeners = new Set<Listener>();
  private readonly layoutListeners = new Set<Listener>();
  private instancesById: Map<string, BlockInstance<EditorBlock>>;
  private order: BlockInstance<EditorBlock>[];
  private layoutBlocks: EditorBlock[];
  private snapshot: EditorBlock[] | undefined;
  private revision = 0;
  private widgetsRevision = 0;

  constructor(
    current: EditorBlock[],
    private readonly getRegistry: () => WidgetRegistry,
  ) {
    this.order = current.map(block => this.createBlock(block));
    linkBlockInstances(this.order);
    this.instancesById = new Map(this.order.map(block => [block.id, block]));
    this.layoutBlocks = current;
    this.snapshot = current;
  }

  private createBlock(block: EditorBlock) {
    return new BlockInstance(
      block.id,
      block,
      this.projectNode,
      this.isDecorator,
    );
  }

  private projectNode = (block: EditorBlock): RichTextNode => {
    const definition = this.getRegistry().getByKey(block.widgetKey);
    if (definition) {
      try {
        return definition.encode(block.data as never);
      } catch (error) {
        // Invalid widget data still renders a generic node.
        logError(
          'Editor/BlockRenderer',
          'widget encode failed, fall back to plain node',
          error,
        );
      }
    }
    return { type: block.widgetKey };
  };

  private isDecorator = (node: RichTextNode) =>
    this.getRegistry().getViewByWireType(node.type ?? '', node)?.isDecorator ===
    true;

  attach = () => {
    linkBlockInstances(this.order);
    return () => {
      for (const block of this.order) {
        block.prev = undefined;
        block.next = undefined;
      }
    };
  };

  has(instance: BlockInstance<EditorBlock>) {
    return this.instancesById.get(instance.id) === instance;
  }

  get current() {
    return (this.snapshot ??= this.order.map(block => block.getSnapshot()));
  }

  getOrder = () => this.order;
  getLayoutBlocks = () => this.layoutBlocks;
  getSnapshot = () => this.current;
  getRevision = () => this.revision;
  getChange = (): EditorDocumentChange => ({
    getBlocks: this.getSnapshot,
    widgetsRevision: this.widgetsRevision,
  });
  getBlock = (id: string) => this.instancesById.get(id)?.getSnapshot();

  subscribe = (listener: Listener) => {
    this.contentListeners.add(listener);
    return () => this.contentListeners.delete(listener);
  };

  subscribeLayout = (listener: Listener) => {
    this.layoutListeners.add(listener);
    return () => this.layoutListeners.delete(listener);
  };

  updateBlock(
    instance: BlockInstance<EditorBlock>,
    next: EditorBlock,
    contentOnly: boolean,
    typing: boolean,
  ) {
    if (!instance.replace(next)) return;
    this.snapshot = undefined;
    this.revision++;
    if (!typing && next.widgetKey !== 'text') this.widgetsRevision++;
    if (!contentOnly) {
      this.layoutBlocks = this.current;
      this.layoutListeners.forEach(listener => listener());
    }
    instance.publish();
    this.contentListeners.forEach(listener => listener());
  }

  replace(next: EditorBlock[], contentOnly = false) {
    if (next === this.snapshot) return;
    let orderChanged = next.length !== this.order.length;
    const changed: BlockInstance<EditorBlock>[] = [];
    const nextOrder = next.map((block, index) => {
      const previous = this.instancesById.get(block.id);
      const instance =
        previous?.getSnapshot().widgetKey === block.widgetKey
          ? previous
          : this.createBlock(block);
      if (instance !== this.order[index]) orderChanged = true;
      if (instance.replace(block)) changed.push(instance);
      return instance;
    });
    this.snapshot = next;
    this.revision++;
    if (
      orderChanged ||
      (!contentOnly &&
        changed.some(block => block.getSnapshot().widgetKey !== 'text'))
    )
      this.widgetsRevision++;
    if (orderChanged) {
      const nextById = new Map(nextOrder.map(block => [block.id, block]));
      for (const instance of this.order) {
        if (nextById.get(instance.id) === instance) continue;
        instance.prev = undefined;
        instance.next = undefined;
      }
      linkBlockInstances(nextOrder);
      this.order = nextOrder;
      this.instancesById = nextById;
    }
    if (orderChanged || !contentOnly) {
      this.layoutBlocks = next;
      this.layoutListeners.forEach(listener => listener());
    }
    changed.forEach(block => block.publish());
    this.contentListeners.forEach(listener => listener());
  }
}

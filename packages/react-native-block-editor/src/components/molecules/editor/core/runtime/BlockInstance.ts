/**
 * @author 黄斌杰
 * @date 2026-10-26
 * @description Shared View/Edit block identity, sibling links and widget-owned content state.
 */
import type { RichTextNode } from '../../types';

export class BlockInstance<T> {
  private readonly listeners = new Set<() => void>();
  private empty: boolean | undefined;
  prev?: BlockInstance<T>;
  next?: BlockInstance<T>;

  constructor(
    readonly id: string,
    private snapshot: T,
    readonly projectNode: (snapshot: T) => RichTextNode,
    private readonly matchesDecorator?: (node: RichTextNode) => boolean,
    private readonly visibility?: {
      subscribe: (listener: () => void) => () => void;
      notify: () => void;
    },
  ) {}

  getSnapshot = () => this.snapshot;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** @internal Document updates publish separately after committing the snapshot. */
  replace(snapshot: T) {
    if (this.snapshot === snapshot) return false;
    this.snapshot = snapshot;
    return true;
  }

  publish() {
    this.listeners.forEach(listener => listener());
  }

  get node() {
    return this.projectNode(this.snapshot);
  }

  get isDecorator() {
    return this.matchesDecorator?.(this.node) ?? false;
  }

  get isEmpty() {
    return this.empty;
  }

  get subscribeVisibility() {
    return this.visibility?.subscribe;
  }

  setIsEmpty(value: boolean | undefined) {
    if (this.empty === value) return;
    this.empty = value;
    this.visibility?.notify();
  }
}

export function linkBlockInstances<T>(blocks: readonly BlockInstance<T>[]) {
  blocks.forEach((block, index) => {
    block.prev = blocks[index - 1];
    block.next = blocks[index + 1];
  });
}

/** Each View list owns its links and its visibility subscribers. */
export function createViewBlockInstances(
  nodes: readonly RichTextNode[],
  isDecorator: (node: RichTextNode) => boolean,
) {
  const listeners = new Set<() => void>();
  const visibility = {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    notify: () => listeners.forEach(listener => listener()),
  };
  const blocks = nodes.map(
    (node, index) =>
      new BlockInstance(
        String(index),
        node,
        current => current,
        isDecorator,
        visibility,
      ),
  );
  linkBlockInstances(blocks);
  return blocks;
}

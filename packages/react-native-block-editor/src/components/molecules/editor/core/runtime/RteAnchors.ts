/**
 * @author 黄斌杰
 * @date 2026-10-23
 * @description Document-scoped anchor registration and measured scrolling.
 */
export interface AnchorMeasure {
  measureInWindow(
    callback: (x: number, y: number, width: number, height: number) => void,
  ): void;
}

export interface AnchorScroll extends AnchorMeasure {
  scrollTo?(options: { y: number; animated: boolean }): void;
}

function position(node: AnchorMeasure): Promise<number> {
  return new Promise(resolve => node.measureInWindow((_x, y) => resolve(y)));
}

export class RteAnchors {
  private readonly targets = new Map<
    string,
    { node: AnchorMeasure; reveal?: () => Promise<void> }
  >();
  constructor(
    private readonly scroll: () => {
      node: AnchorScroll | null;
      offset: number;
    },
  ) {}

  register(
    ids: readonly string[],
    node: AnchorMeasure,
    reveal?: () => Promise<void>,
  ): () => void {
    const target = { node, reveal };
    for (const id of ids) if (id) this.targets.set(id, target);
    return () => {
      for (const id of ids)
        if (this.targets.get(id) === target) this.targets.delete(id);
    };
  }

  async scrollToAnchor(id: string): Promise<boolean> {
    const registered = this.targets.get(id);
    if (!registered) return false;
    await registered.reveal?.();
    // Revealing a hidden region commits a render and re-registers its anchors.
    const target = this.targets.get(id);
    const { node, offset } = this.scroll();
    if (
      !target ||
      !node?.scrollTo ||
      typeof node.measureInWindow !== 'function'
    )
      return false;
    const [targetY, viewportY] = await Promise.all([
      position(target.node),
      position(node),
    ]);
    if (this.targets.get(id)?.node !== target.node) return false;
    node.scrollTo({
      y: Math.max(0, offset + targetY - viewportY),
      animated: true,
    });
    return true;
  }
}

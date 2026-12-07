/**
 * text/listLayout — 编辑态列表层级、编号和 marker 布局计算。
 *
 * @author 黄斌杰
 * @date 2026-08-21
 * @description 将列表派生计算从 RichTextEditor 主组件移出，并合并为单次遍历。
 */
import type { EditorTextBlock } from "./types";
import type { EditorBlock } from "../../editor/edit/types";

type AnyEditorBlock = EditorBlock<unknown>;

function isTextBlock(
  block: AnyEditorBlock | null | undefined,
): block is EditorTextBlock {
  return block?.widgetKey === 'text';
}

export function getEditorTextBlockListLevel(block: EditorTextBlock): number {
  const level = block.data.listLevel ?? block.data.sourceNode?.indent ?? 0;

  return typeof level === 'number' && Number.isFinite(level)
    ? Math.max(0, Math.floor(level))
    : 0;
}

/** 只有存在前置同层级 list item 时，当前项才可以继续向内缩进。 */
export function canIncreaseListIndent(
  blocks: ReadonlyArray<AnyEditorBlock>,
  blockId: string,
  currentLevel: number,
): boolean {
  const currentIndex = blocks.findIndex(block => block.id === blockId);
  if (currentIndex <= 0) return false;

  for (let index = currentIndex - 1; index >= 0; index -= 1) {
    const previousBlock = blocks[index];
    if (!isTextBlock(previousBlock) || previousBlock.data.listType == null) {
      return false;
    }

    if (getEditorTextBlockListLevel(previousBlock) === currentLevel) {
      return true;
    }
  }

  return false;
}

/** 找出 outdent 后可以移除的唯一空 list 宿主项。 */
export function findEmptyListHostToRemoveOnOutdent(
  blocks: ReadonlyArray<AnyEditorBlock>,
  blockId: string,
  currentLevel: number,
): string | null {
  if (currentLevel <= 0) return null;

  const currentIndex = blocks.findIndex(block => block.id === blockId);
  const currentBlock = blocks[currentIndex];
  if (
    currentIndex <= 0 ||
    !isTextBlock(currentBlock) ||
    currentBlock.data.listType == null
  ) {
    return null;
  }

  let hostIndex = -1;
  for (let index = currentIndex - 1; index >= 0; index -= 1) {
    const previousBlock = blocks[index];
    if (
      !isTextBlock(previousBlock) ||
      previousBlock.data.listType !== currentBlock.data.listType
    ) {
      return null;
    }

    const previousLevel = getEditorTextBlockListLevel(previousBlock);
    if (previousLevel === currentLevel) return null;

    if (
      previousLevel === currentLevel - 1 &&
      previousBlock.data.listHost === true &&
      previousBlock.data.text.length === 0
    ) {
      hostIndex = index;
      break;
    }
  }

  if (hostIndex < 0) return null;

  const hostLevel = getEditorTextBlockListLevel(
    blocks[hostIndex] as EditorTextBlock,
  );
  for (let index = hostIndex + 1; index < blocks.length; index += 1) {
    const nextBlock = blocks[index];
    if (
      !isTextBlock(nextBlock) ||
      nextBlock.data.listType !== currentBlock.data.listType
    ) {
      break;
    }

    if (getEditorTextBlockListLevel(nextBlock) <= hostLevel) break;
    if (index !== currentIndex) return null;
  }

  return blocks[hostIndex]?.id ?? null;
}

export interface EditorListLayoutMetadata {
  listIndexByBlockId: Map<string, number>;
  listMarkerIndentByBlockId: Map<string, number>;
  listMarkerWidthByBlockId: Map<string, number>;
}

/**
 * 单次遍历计算列表编辑态所需的所有派生数据。
 *
 * listHost 是零高度结构宿主，不参与编号和 marker 宽度，但不能打断当前
 * list 的计数上下文。
 */
export function buildEditorListLayoutMetadata(
  blocks: ReadonlyArray<AnyEditorBlock>,
  getMarkerLayout?: (
    block: EditorTextBlock,
    index: number,
  ) => { indent: number; width: number },
): EditorListLayoutMetadata {
  const listIndexByBlockId = new Map<string, number>();
  const listMarkerIndentByBlockId = new Map<string, number>();
  const listMarkerWidthByBlockId = new Map<string, number>();
  const indexesByLevel = new Map<number, number>();

  let activeListType: 'bullet' | 'number' | null = null;
  let activeWidthKey: string | null = null;
  let activeWidthBlockIds: string[] = [];
  let activeWidth = 0;

  const flushWidth = () => {
    activeWidthBlockIds.forEach(blockId =>
      listMarkerWidthByBlockId.set(blockId, activeWidth),
    );
    activeWidthKey = null;
    activeWidthBlockIds = [];
    activeWidth = 0;
  };

  for (const block of blocks) {
    if (!isTextBlock(block) || block.data.listType == null) {
      activeListType = null;
      indexesByLevel.clear();
      flushWidth();
      continue;
    }

    if (block.data.listHost === true) continue;

    const listLevel = getEditorTextBlockListLevel(block);
    if (activeListType !== block.data.listType) {
      activeListType = block.data.listType;
      indexesByLevel.clear();
    }

    const nextIndex = (indexesByLevel.get(listLevel) ?? 0) + 1;
    indexesByLevel.set(listLevel, nextIndex);
    if (block.data.listType === 'number') {
      listIndexByBlockId.set(block.id, nextIndex);
    }

    const markerLayout = getMarkerLayout?.(block, nextIndex);
    if (markerLayout)
      listMarkerIndentByBlockId.set(block.id, markerLayout.indent);

    const widthKey = `${block.data.listType}:${listLevel}`;
    if (activeWidthKey !== widthKey) {
      flushWidth();
      activeWidthKey = widthKey;
    }

    if (markerLayout) {
      activeWidthBlockIds.push(block.id);
      activeWidth = Math.max(activeWidth, markerLayout.width);
    }
  }

  flushWidth();

  return {
    listIndexByBlockId,
    listMarkerIndentByBlockId,
    listMarkerWidthByBlockId,
  };
}

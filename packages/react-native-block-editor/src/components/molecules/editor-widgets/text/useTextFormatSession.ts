/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Current text region, native ref and shared command lifecycle.
 */
import { useCallback, useEffect, useRef } from 'react';

import type { EditorTextBlock } from "./types";
import {
  useBlockRegistry,
  useFocusedRegion,
} from "../../editor/core/context/EditorBlockRegistryContext";
import type { EditorTextInputHandle } from "../../editor/core/text/inlineTextInputTypes";

import type { EnrichedCommand } from './textFormatHelpers';
import type { UseTypographyDrawerHandlersArgs } from './useTypographyDrawerHandlers';

export function useTextFormatSession(args: UseTypographyDrawerHandlersArgs) {
  const {
    drawerSelectionRef,
    selectedTextSelection,
    blocks,
    keepEditingTextOnDrawerBlurRef,
  } = args;

  // --- Context: 从注册表读当前聚焦 block ---
  const focusedBlock = useFocusedRegion() as
    | (Omit<
        import('../../editor/core/runtime/controllers').EditableRegionController,
        'getData' | 'updateData'
      > & {
        getData(): import('../../editor/core/context/EditorBlockRegistryContext').BlockData &
          EditorTextBlock['data'];
        updateData?(
          patch: Partial<
            import('../../editor/core/context/EditorBlockRegistryContext').BlockData &
              EditorTextBlock['data']
          >,
        ): void;
      })
    | null;

  const blockRegistry = useBlockRegistry();

  /**
   * 派生 selectedTextBlock：从 BlockData 转换为 EditorTextBlock 兼容格式。
   * BlockData 与 EditorTextBlock 的关键字段对齐（text/runs/style/heading 等），
   * 仅缺少 block-level 的 id/type/dirty 字段——这些在命令实现中不需要。
   */
  const selectedTextBlock: EditorTextBlock | null =
    focusedBlock != null
      ? (() => {
          const data = focusedBlock.getData();
          return {
            id: focusedBlock.id,
            widgetKey: 'text' as const,
            data,
            dirty: false,
          };
        })()
      : null;

  const isControllerManagedInput =
    focusedBlock != null && !blocks.some(block => block.id === focusedBlock.id);

  const persistRegionData = useCallback(
    (nextBlock: EditorTextBlock) => {
      if (!isControllerManagedInput || !focusedBlock) {
        return false;
      }

      focusedBlock.updateData?.(nextBlock.data);
      // 同步 registry 的 focusedData，使 drawer 的 appliedInlineStyle prop
      // 读到最新值（否则 focusedData.stale → toggle off 后 tile 高亮无法取消）。
      blockRegistry.pushData(
        focusedBlock.id,
        focusedBlock.getData(),
        focusedBlock,
      );
      return true;
    },
    [blockRegistry, focusedBlock, isControllerManagedInput],
  );

  /** native input ref：优先用 handle.ref，fallback 不需要（drawer 只在有 block 时操作） */

  // 持有的 native ref：不依赖 focus 状态，抽屉打开 blur 后仍可用。
  // 旧架构用主文件的 activeEnrichedInputRef（useRef），不随 focus 变化。
  // 新架构 focusedBlock?.ref 依赖 focus，抽屉 blur 后可能为 null。
  const nativeRefHolder = useRef<EditorTextInputHandle | null>(null);

  // focusedBlock 变化时同步 ref（不依赖 .ref.current，那是 mutable 值）。

  useEffect(() => {
    if (focusedBlock?.ref?.current) {
      nativeRefHolder.current = focusedBlock.ref.current;
    }
  }, [focusedBlock]);

  const activeEnrichedInputRef = nativeRefHolder;

  const nativeRef = activeEnrichedInputRef;

  /**
   * 抽屉触发段落级 native toggle 之前的统一前置：
   * 1. 守卫 — 没选中块或 ref 未就绪 → no-op
   * 2. 还原 cached selection（抽屉已 blur）
   * 3. 执行 command
   * 4. **不**主动 focus：iOS textStorage 操作不依赖 first responder,
   *    保留 blurred 让抽屉视觉稳定、键盘不弹起、用户可继续在抽屉里多次切换。
   *    onChangeHtml 由 native 在 textStorage 变化后异步派发。
   */
  /**
   * 抽屉内部主动 setSelection 包装。同步 cached drawerSelectionRef 让后续 toggle
   * 命令读到最新选区、且 handleCloseXxxDrawer 能在关抽屉时 restore 回正确位置。
   * 不主动 focus input；抽屉内 setValue/setSelection 不依赖 first responder 即可
   * 生效（focus 会触发 onFocus→onSelect→handleSelectBlock 关抽屉，必须避免）。
   */
  const drawerSetSelection = useCallback(
    (ref: EditorTextInputHandle, start: number, end: number) => {
      drawerSelectionRef.current = { start, end };
      ref.setSelection({ start, end });
    },
    [drawerSelectionRef],
  );

  const runEnrichedTypographyCommand = useCallback(
    (command: EnrichedCommand) => {
      // 实时同步：focusedBlock?.ref 可能在抽屉 blur 后重新可用，
      // 但 useEffect([focusedBlock]) 不会触发（对象引用没变）。
      const handleRef = focusedBlock?.ref;
      if (handleRef?.current) {
        activeEnrichedInputRef.current = handleRef.current;
      }
      const ref = activeEnrichedInputRef.current;

      if (!selectedTextBlock || !ref) {
        return;
      }

      // 只有真实抽屉 blur 后才使用其缓存。Toolbar 每次从当前 region 读光标，
      // 避免上次格式操作的位置压过用户后来点击的新位置。
      const useDrawerSelection = keepEditingTextOnDrawerBlurRef.current;
      const liveSelection =
        focusedBlock?.getSelection?.() ?? selectedTextSelection;
      const cachedSelection = useDrawerSelection
        ? (drawerSelectionRef.current ?? liveSelection)
        : liveSelection;
      // setValue 会触发临时选区事件；命令只使用修改 HTML 之前的快照。
      const selection = cachedSelection ? { ...cachedSelection } : null;

      if (selection) {
        drawerSetSelection(ref, selection.start, selection.end);
      }

      try {
        command(ref, selection);
      } finally {
        if (!useDrawerSelection) drawerSelectionRef.current = null;
      }
    },
    [
      activeEnrichedInputRef,
      drawerSelectionRef,
      drawerSetSelection,
      focusedBlock,
      keepEditingTextOnDrawerBlurRef,
      selectedTextBlock,
      selectedTextSelection,
    ],
  );
  return {
    ...args,
    focusedBlock,
    blockRegistry,
    selectedTextBlock,
    isControllerManagedInput,
    persistRegionData,
    nativeRefHolder,
    activeEnrichedInputRef,
    nativeRef,
    drawerSetSelection,
    runEnrichedTypographyCommand,
  };
}
export type TextFormatSession = ReturnType<typeof useTextFormatSession>;

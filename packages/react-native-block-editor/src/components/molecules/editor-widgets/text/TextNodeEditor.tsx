/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Default text node editing over the generic native region engine.
 *
 * ## 文件组织
 * - textNodeKeys.ts: Enter, Tab and Backspace node rules.
 * - textNodeFeedback.ts: native run feedback and node format normalization.
 * - textNodeData.ts: node data and input style projection.
 */
import { useMemoizedFn } from 'ahooks';
import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import type { TextHtmlPaste } from 'react-native-inline-text';

import { AppPressable } from "../../../atoms/ui/AppPressable";
import { hasHeadingTypographyOverride } from "./headingSource";
import type {
  EditorTextBlock,
  EditorTextBlockData,
} from "./types";
import {
  type BlockData,
  FULL_CAPABILITIES,
  useBlockRegistryActions,
  useIsRegionFocused,
} from "../../editor/core/context/EditorBlockRegistryContext";
import { useEditorActions } from "../../editor/core/context/EditorCommandsContext";
import { useOptionalRteHost } from "../../editor/core/context/RteHostContext";
import type { WidgetProps } from "../../editor/core/registry/types";
import type { WidgetRuntimeContext } from "../../editor/core/registry/types";
import { EditableTextRegionController } from "../../editor/core/runtime/EditableTextRegionController";
import {
  EditorEnrichedTextInput,
  getEnrichedInputBaseTextStyle,
} from "../../editor/core/text/EnrichedInput";
import { EDITOR_TEXT_INPUT_MIN_HEIGHT } from "../../editor/core/text/constants";
import type { EditorTextFormatState } from "../../editor/core/text/inlineTextInputTypes";
import { linkPayloadFromNativePress } from "../../editor/core/text/inlineTextNodes";
import { getEditorNativeTextStyle } from "../../editor/core/text/text-styles";
import { useTextAnchors } from "../../editor/core/text/useTextAnchors";
import type {
  EditorTextSelectionRange,
  EditorTextStyle,
} from "../../editor/edit/types";
import { colors } from "../../../../themes/appTheme";

import { getTextBlockInputTextStyle } from './textNodeData';
import { createTextNodeChangeHandler } from './textNodeFeedback';
import { createTextNodeKeyHandler } from './textNodeKeys';
import { getParagraphLineLayout } from './textNodeStyles';

export interface TextWidgetInputOptions {
  textBlockProps?: Omit<TextWidgetEditorProps, 'block'>;
}

export interface TextWidgetEditorProps {
  style?: import('react-native').TextStyle;
  singleLine?: boolean;
  onSubmitEditing?: () => void;
  placeholder?: string;
  placeholderTextColor?: import('react-native').ColorValue;
  editingTextBackgroundColor?: string | null;
  block: EditorTextBlock;
  isEditingText?: boolean;
  renderFrame?: (
    content: React.ReactNode,
    style: EditorTextStyle,
    paragraphMinHeight?: number,
  ) => React.ReactNode;
  listIndex?: number | null;
  listMarkerIndent?: number;
  listMarkerWidth?: number;
  onIndent?: (delta: 1 | -1) => void;
  onSelect: (blockId: string) => void;
  onStopEditingText?: (blockId: string) => void;
  onTextSelectionChange?: (
    blockId: string,
    selection: EditorTextSelectionRange,
  ) => void;
  onPasteHtml?: (blockId: string, event: TextHtmlPaste) => void;
  onChangeData?: (
    data: EditorTextBlockData,
    options?: { coalesce?: 'none' | 'text' },
  ) => void;
  runtime?: WidgetRuntimeContext;
}

export type TextBlockProps = TextWidgetEditorProps;

export type TextWidgetProps = WidgetProps<EditorTextBlockData> & {
  mode: 'edit';
  input?: TextWidgetInputOptions;
};

/**
 * TextWidget 显式承载正文编辑输入。
 *
 * 正文明确传入 mode="edit"；容器内内容通过 EditorBlockContent 创建，
 * 继续复用 controller、surface 和解析路径，不再按 data 字段猜测输入类型。
 */
export function TextWidget({
  mode,
  data,
  updateData,
  runtime,
  input,
}: TextWidgetProps) {
  if (mode !== 'edit') throw new Error('TextWidget requires mode="edit".');
  const textBlockProps = input?.textBlockProps;
  const id = runtime.blockId;
  const focused = useIsRegionFocused(id);
  const block = useMemo<EditorTextBlock>(
    () => ({ id, widgetKey: 'text', data }),
    [id, data],
  );
  const onSelect = useMemoizedFn((blockId: string) =>
    textBlockProps?.onSelect?.(blockId),
  );
  const onChangeData = useMemoizedFn((nextData: EditorTextBlockData) => {
    updateData(current => ({ ...current, ...nextData }));
  });
  return (
    <TextWidgetEditor
      {...textBlockProps}
      block={block}
      isEditingText={focused || textBlockProps?.isEditingText === true}
      onSelect={onSelect}
      onChangeData={onChangeData}
      updateData={updateData}
      runtime={runtime}
    />
  );
}

const TextWidgetEditor = memo(function TextWidgetEditor({
  style,
  singleLine,
  onSubmitEditing,
  placeholder,
  placeholderTextColor,
  editingTextBackgroundColor,
  block,
  isEditingText = false,
  renderFrame,
  onIndent,
  onSelect,
  onStopEditingText,
  onTextSelectionChange,
  onPasteHtml,
  onChangeData,
  updateData,
  runtime,
}: TextWidgetEditorProps &
  Pick<WidgetProps<EditorTextBlockData>, 'updateData'>) {
  const linkHost = useOptionalRteHost();
  const headingTypographyOverride = hasHeadingTypographyOverride(block.data);
  const anchor = useTextAnchors(block.data.runs);
  const blockRef = useRef(block);
  useEffect(() => {
    blockRef.current = block;
  }, [block]);
  const isList = block.data.listType != null;
  const projectedInputStyle = useMemo(
    () =>
      getTextBlockInputTextStyle(
        block.data.style,
        block.data.heading,
        isList,
        headingTypographyOverride,
      ),
    [block.data.heading, block.data.style, headingTypographyOverride, isList],
  );
  const [inputTextStyle, setInputTextStyle] = useState(projectedInputStyle);
  const [initialTextStyle] = useState(() => block.data.style);

  const {
    getBlocks,
    updateBlocks,
    setHasChangesTrue,
    setFocusedBlockId,
    focusNonTextBlock,
    deleteSelectedBlock,
    captureInsertionTarget,
  } = useEditorActions();
  const blockRegistry = useBlockRegistryActions();
  const blockRegistryRef = useRef(blockRegistry);
  useEffect(() => {
    blockRegistryRef.current = blockRegistry;
  }, [blockRegistry]);

  const blockToData = useCallback(
    (textBlock: EditorTextBlock): BlockData & EditorTextBlockData => ({
      ...textBlock.data,
      heading: textBlock.data.heading ?? null,
      blockQuote: textBlock.data.blockQuote === true,
      listType: textBlock.data.listType ?? null,
      defaultStyle: textBlock.data.style,
    }),
    [],
  );

  const strategy = useMemo(
    () => ({
      getData: () => blockToData(blockRef.current),
      onFocus: () => {
        onSelect(block.id);
        blockRegistryRef.current.setFocusedId(block.id);
      },
      onBlur: () => {
        onStopEditingText?.(block.id);
      },
      onIndent: onIndent ? (delta: 1 | -1) => onIndent(delta) : undefined,
      onSelectionChange: (
        _blockId: string,
        selection: EditorTextSelectionRange,
      ) => {
        onTextSelectionChange?.(block.id, selection);
      },
      onPersist: (patch: Partial<BlockData>) => {
        const nextData = {
          ...blockRef.current.data,
          ...patch,
        };
        blockRef.current = { ...blockRef.current, data: nextData };
        setHasChangesTrue();
        if (onChangeData) {
          onChangeData(nextData);
          return;
        }
        updateBlocks(currentBlocks =>
          currentBlocks.map(currentBlock => {
            if (
              currentBlock.id !== block.id ||
              currentBlock.widgetKey !== 'text'
            ) {
              return currentBlock;
            }
            return {
              ...(currentBlock as EditorTextBlock),
              data: nextData,
              dirty: true,
            };
          }),
        );
      },
      commands: {
        deleteBlock: deleteSelectedBlock,
        moveBlock: (_blockId: string, delta: number) =>
          runtime?.commands?.moveBlock(block.id, delta),
        captureInsertionTarget: captureInsertionTarget
          ? (selection: EditorTextSelectionRange | null) =>
              captureInsertionTarget(block.id, selection)
          : undefined,
      },
    }),
    [
      block.id,
      blockToData,
      deleteSelectedBlock,
      captureInsertionTarget,
      onSelect,
      onStopEditingText,
      onTextSelectionChange,
      onChangeData,
      setHasChangesTrue,
      updateBlocks,
      onIndent,
      runtime,
    ],
  );

  const regionController = useMemo(
    () =>
      new EditableTextRegionController({
        blockId: block.id,
        capabilities: FULL_CAPABILITIES,
        defaultTextStyle: initialTextStyle,
        region: runtime?.createRegion('main', []),
        registry: blockRegistry,
        strategy,
        onInputTextStyleChange: setInputTextStyle,
      }),
    // Controller identity follows the block/runtime, not focused registry state.
    // The current registry and strategy are refreshed by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [block.id, initialTextStyle, runtime],
  );

  useEffect(() => {
    regionController.update({
      capabilities: FULL_CAPABILITIES,
      registry: blockRegistry,
      strategy,
    });
  }, [blockRegistry, regionController, strategy]);

  useLayoutEffect(() => {
    regionController.attach();
    return () => regionController.detach();
  }, [block.id, regionController]);

  const blockHandle = regionController;
  const resolvedInputRef = regionController.resolvedInputRef;
  const internalSelectionRef = regionController.internalSelectionRef;
  const textSurface = regionController.textSurface;
  const pendingCaretPointRef = useRef<{
    x: number;
    y: number;
  } | null>(null);
  const nativeAutoFocusOnMount = useRef(isEditingText);
  const handleFocus = useCallback(() => {
    regionController.handleFocus();
  }, [regionController]);
  const handleChangeStyleState = useCallback(
    (id: string, state: EditorTextFormatState) =>
      regionController.handleChangeStyleState(id, state),
    [regionController],
  );
  const handleChangeSelection = useCallback(
    (id: string, selection: EditorTextSelectionRange) => {
      // iOS has already enforced protected-token boundaries in text storage.
      // Selection can arrive before HTML feedback shifts the run offsets.
      regionController.handleChangeSelection(id, selection);
    },
    [regionController],
  );

  useEffect(() => {
    setInputTextStyle(projectedInputStyle);
  }, [projectedInputStyle]);

  useEffect(() => {
    if (blockRegistryRef.current.focusedId === block.id) {
      blockRegistryRef.current.pushData(
        block.id,
        blockToData(block),
        regionController,
      );
    }
  }, [block.id, block, blockToData, regionController]);

  useEffect(() => {
    const autoFocus = nativeAutoFocusOnMount.current;
    nativeAutoFocusOnMount.current = false;
    // autoFocus is handled by the native view on its first mount.
    if (!isEditingText || autoFocus) return;

    const pendingCaretPoint = pendingCaretPointRef.current;
    if (!pendingCaretPoint) {
      regionController.focus();
      return;
    }

    pendingCaretPointRef.current = null;
    // iOS positions the caret before taking focus on this tap.
    regionController.ref.current?.setCaretFromPoint(
      pendingCaretPoint.x,
      pendingCaretPoint.y,
    );
  }, [block.id, isEditingText, regionController]);

  const handleKeyPress = createTextNodeKeyHandler({
    block,
    blockRef,
    blockRegistryRef,
    setHasChangesTrue,
    updateBlocks,
    textSurface,
    setFocusedBlockId,
    getBlocks,
    onIndent,
    focusNonTextBlock,
  });
  const handleDocumentChange = createTextNodeChangeHandler({
    block,
    blockRef,
    blockRegistryRef,
    blockHandle,
    internalSelectionRef,
    updateData,
    blockToData,
  });

  const handlePressToEdit = useCallback(
    (event: { nativeEvent: { locationX: number; locationY: number } }) => {
      const { locationX, locationY } = event.nativeEvent;
      pendingCaretPointRef.current = { x: locationX, y: locationY };
      setFocusedBlockId(block.id);
      onSelect(block.id);
    },
    [block.id, onSelect, setFocusedBlockId],
  );

  // 空宿主 item 只负责承载嵌套 list 的 wire 结构；view 模式不会为它渲染可见行。
  // 编辑态也保持零高度，避免每个嵌套层级出现一块空输入框。宿主一旦被聚焦，
  // 或用户输入文字后 listHost 被清除，再恢复正常文本编辑行。
  const isCollapsedListHost =
    block.data.listHost === true &&
    block.data.text.length === 0 &&
    !isEditingText;

  if (isCollapsedListHost) {
    return <View style={styles.collapsedListHost} />;
  }

  const { text, heading, listType, blockQuote } = block.data;
  const indent = listType ? 0 : (block.data.sourceNode?.indent ?? 0) * 24;
  // Feedback fills in inherited run dimensions from the active heading preset.
  const baseTextStyle = heading
    ? {
        ...block.data.style,
        bold: projectedInputStyle.bold,
        fontSize: projectedInputStyle.fontSize,
        lineHeight: projectedInputStyle.lineHeight,
      }
    : block.data.style;
  const baseInputStyle = getEnrichedInputBaseTextStyle(inputTextStyle);
  const paragraphLayout =
    !heading && !listType && !blockQuote
      ? getParagraphLineLayout(
          style?.fontSize ?? baseInputStyle.fontSize,
          style?.lineHeight ?? baseInputStyle.lineHeight,
        )
      : undefined;
  const blankLayout =
    !text && paragraphLayout && getBlocks().length > 1
      ? { height: paragraphLayout.minHeight }
      : undefined;
  const inputContent = (
    <View
      style={[
        styles.richTextInputShell,
        paragraphLayout && { minHeight: paragraphLayout.minHeight },
        indent > 0 && { paddingLeft: indent },
        blankLayout,
      ]}
    >
      <EditorEnrichedTextInput
        autoFocus={isEditingText}
        singleLine={singleLine}
        placeholder={placeholder}
        placeholderTextColor={placeholderTextColor}
        blockId={block.id}
        initialDocument={block.data}
        tag={heading ?? (blockQuote ? 'blockquote' : undefined)}
        sourceRuns={block.data.runs}
        baseTextStyle={baseTextStyle}
        editable
        inputRef={resolvedInputRef}
        onBlur={isEditingText ? () => onStopEditingText?.(block.id) : undefined}
        onLinkPress={(_id, event) => {
          const payload = linkPayloadFromNativePress(
            blockRef.current.data.runs,
            event.id,
            event.url,
          );
          if (payload) linkHost?.onLinkPress?.(payload);
        }}
        onDocumentChange={handleDocumentChange}
        onChangeSelection={handleChangeSelection}
        onChangeState={handleChangeStyleState}
        onFocus={handleFocus}
        onKeyPress={(id, key, shift) => {
          if (singleLine && key === 'Enter') {
            onSubmitEditing?.();
            return;
          }
          handleKeyPress(id, key, shift);
        }}
        onPasteHtml={onPasteHtml}
        requestedFontStyle={inputTextStyle.italic ? 'italic' : 'normal'}
        style={{
          ...baseInputStyle,
          ...style,
          ...paragraphLayout,
          ...blankLayout,
          ...(!text && {
            fontStyle: inputTextStyle.italic ? 'italic' : 'normal',
            textDecorationLine:
              getEditorNativeTextStyle(inputTextStyle).textDecorationLine,
          }),
          fontFamily: baseInputStyle.fontFamily ?? style?.fontFamily,
        }}
        testID={`enriched-input-${block.id}`}
      />
      {!isEditingText ? (
        <AppPressable
          accessibilityRole="button"
          onPress={handlePressToEdit}
          style={[styles.touchInterceptor, indent > 0 && { left: indent }]}
          testID={`text-widget-touch-interceptor-${block.id}`}
        />
      ) : null}
    </View>
  );
  return (
    <View
      ref={anchor}
      collapsable={false}
      style={[
        styles.wysiwygTextBlock,
        isEditingText
          ? {
              backgroundColor:
                editingTextBackgroundColor ??
                (style?.color ? undefined : colors.shades[100]),
            }
          : null,
      ]}
    >
      {renderFrame
        ? renderFrame(inputContent, inputTextStyle, paragraphLayout?.minHeight)
        : inputContent}
    </View>
  );
});

const styles = StyleSheet.create({
  wysiwygTextBlock: {
    position: 'relative',
    width: '100%',
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  richTextInputShell: {
    position: 'relative',
    alignSelf: 'stretch',
    minHeight: EDITOR_TEXT_INPUT_MIN_HEIGHT,
  },
  touchInterceptor: {
    ...StyleSheet.absoluteFill,
  },
  collapsedListHost: {
    height: 0,
    overflow: 'hidden',
    width: '100%',
  },
});

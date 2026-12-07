/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Generic runs input with region registration, selection and native synchronization.
 */
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type TextStyle, View } from 'react-native';

import {
  type BlockCapabilities,
  type BlockData,
  useBlockRegistryActions,
} from "../context/EditorBlockRegistryContext";
import { useEditorActions } from "../context/EditorCommandsContext";
import { useOptionalRteHost } from "../context/RteHostContext";
import type { WidgetRuntimeContext } from "../registry/types";
import { EditableTextRegionController } from "../runtime/EditableTextRegionController";
import {
  EditorEnrichedTextInput,
  getEnrichedInputBaseTextStyle,
} from "./EnrichedInput";
import { DEFAULT_EDITOR_TEXT_STYLE } from "./constants";
import type {
  EditorTextFormatState,
  EditorTextInputHandle,
  InlineTextDocumentChange,
} from "./inlineTextInputTypes";
import { linkPayloadFromNativePress } from "./inlineTextNodes";
import { type AppliedInlineStylePatch } from "./text-runs";
import { useTextAnchors } from "./useTextAnchors";
import type {
  EditorTextBlockData,
  EditorTextRun,
  EditorTextSelectionRange,
  EditorTextStyle,
} from "../../edit/types";
import type { RichTextLinkPayload } from "../../types";

export interface TextWidgetInputData {
  id: string;
  text: string;
  runs: EditorTextRun[];
  style: EditorTextStyle;
  defaultStyle: EditorTextStyle;
  sourceNode?: import('../../types').RichTextNode;
  appliedInlineStyle?: AppliedInlineStylePatch;
}

export interface TextWidgetInputProps {
  style?: TextStyle;
  blockId: string;
  initialData?: EditorTextBlockData;
  onLinkPress?: (payload: RichTextLinkPayload) => void;
  placeholder?: string;
  placeholderTextColor?: import('react-native').ColorValue;
  inputRef?: React.RefObject<EditorTextInputHandle | null>;
  defaultTextStyle?: EditorTextStyle;
  textStyle?: EditorTextStyle;
  inputStyle?: TextStyle;
  handleType?: string;
  onChangeTextData?: (blockId: string, data: TextWidgetInputData) => void;
  onChangeTextSelection?: (
    blockId: string,
    selection: EditorTextSelectionRange,
  ) => void;
  onChangeTextStyleState?: (
    blockId: string,
    state: EditorTextFormatState,
  ) => void;
  onFocus?: () => void;
  onBlur?: (blockId: string) => void;
  onStopEditingText?: (blockId: string) => void;
  onKeyPress?: (blockId: string, key: string, shiftKey?: boolean) => void;
  onParsedTextBlockChange?: (
    blockId: string,
    data: TextWidgetInputData,
  ) => void;
  capabilities?: BlockCapabilities;
  testID?: string;
  runtime?: WidgetRuntimeContext;
}

export function createTextWidgetInputData(
  id: string,
  style: EditorTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
): TextWidgetInputData {
  return {
    defaultStyle: style,
    id,
    runs: [],
    style,
    text: '',
  };
}

export const TEXT_WIDGET_INPUT_CAPABILITIES: BlockCapabilities = {
  formatting: true,
  indent: true,
  insertBlock: false,
};

export function TextWidgetInput({
  style,
  blockId,
  initialData: document,
  onLinkPress,
  placeholder,
  placeholderTextColor,
  inputRef,
  defaultTextStyle = DEFAULT_EDITOR_TEXT_STYLE,
  textStyle,
  inputStyle,
  handleType = 'nested',
  onChangeTextData,
  onChangeTextSelection,
  onChangeTextStyleState,
  onFocus,
  onBlur,
  onStopEditingText,
  onKeyPress,
  onParsedTextBlockChange,
  capabilities = TEXT_WIDGET_INPUT_CAPABILITIES,
  testID,
  runtime,
}: TextWidgetInputProps) {
  const { deleteSelectedBlock } = useEditorActions();
  const linkHost = useOptionalRteHost();
  const [initialData] = useState<TextWidgetInputData>(() => ({
    ...createTextWidgetInputData(blockId, defaultTextStyle),
    ...document,
  }));
  const parsedDataRef = useRef<TextWidgetInputData | null>(initialData);
  const anchor = useTextAnchors(
    parsedDataRef.current?.runs ?? initialData.runs,
  );
  const publishDataRef = useRef<(patch: Partial<BlockData>) => void>(() => {});
  const enrichedStateRef = useRef<EditorTextFormatState | null>(null);
  const [, setPresentationRevision] = useState(0);
  const [initialDefaultTextStyle] = useState(() => defaultTextStyle);
  const blockRegistry = useBlockRegistryActions();
  const blockRegistryRef = useRef(blockRegistry);
  useEffect(() => {
    blockRegistryRef.current = blockRegistry;
  }, [blockRegistry]);

  const publishData = useCallback(
    (patch: Partial<BlockData>) => {
      const data = { ...(parsedDataRef.current ?? initialData), ...patch };
      parsedDataRef.current = data;
      setPresentationRevision(value => value + 1);
      onParsedTextBlockChange?.(blockId, data);
      onChangeTextData?.(blockId, data);
    },
    [blockId, initialData, onChangeTextData, onParsedTextBlockChange],
  );
  useLayoutEffect(() => {
    publishDataRef.current = publishData;
  }, [publishData]);

  const strategy = useMemo(
    () => ({
      getData: (): BlockData => {
        const data = parsedDataRef.current;
        if (!data) {
          return {
            text: '',
            runs: [],
            style: defaultTextStyle,
            defaultStyle: defaultTextStyle,
          };
        }
        return data;
      },
      onPersist: (data: Partial<BlockData>) => publishDataRef.current(data),
      onFocus: () => {
        blockRegistryRef.current.setFocusedId(blockId);
        onFocus?.();
      },
      onBlur: () => {
        if (onStopEditingText) {
          onStopEditingText(blockId);
        } else if (blockRegistryRef.current.focusedId === blockId) {
          blockRegistryRef.current.setFocusedId(null);
        }
        onBlur?.(blockId);
      },
      onSelectionChange: (_id: string, selection: EditorTextSelectionRange) =>
        onChangeTextSelection?.(blockId, selection),
      onStyleStateChange: (id: string, state: EditorTextFormatState) => {
        enrichedStateRef.current = state;
        onChangeTextStyleState?.(id, state);
      },
      commands: {
        deleteBlock: deleteSelectedBlock,
      },
    }),
    [
      blockId,
      defaultTextStyle,
      deleteSelectedBlock,
      onBlur,
      onChangeTextSelection,
      onChangeTextStyleState,
      onFocus,
      onStopEditingText,
      linkHost?.widgetRegistry,
    ],
  );

  const regionController = useMemo(
    () =>
      new EditableTextRegionController({
        blockId,
        capabilities,
        defaultTextStyle: initialDefaultTextStyle,
        externalInputRef: inputRef,
        handleType,
        onInputTextStyleChange: () => {},
        region: runtime?.createRegion('main', []),
        registry: blockRegistry,
        strategy,
      }),
    // The controller remains attached to the region identity; mutable props
    // are refreshed by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blockId, handleType, initialDefaultTextStyle, runtime],
  );
  useEffect(() => {
    regionController.update({
      capabilities,
      externalInputRef: inputRef ?? null,
      registry: blockRegistry,
      strategy,
    });
  }, [blockRegistry, capabilities, inputRef, regionController, strategy]);
  useLayoutEffect(() => {
    regionController.attach();
    return () => regionController.detach();
  }, [regionController]);

  const resolvedInputRef = regionController.resolvedInputRef;
  const handleFocus = useCallback(
    () => regionController.handleFocus(),
    [regionController],
  );
  const handleBlur = useCallback(
    () => regionController.handleBlur(),
    [regionController],
  );
  const handleChangeStyleState = useCallback(
    (id: string, state: EditorTextFormatState) =>
      regionController.handleChangeStyleState(id, state),
    [regionController],
  );
  const handleChangeSelection = useCallback(
    (id: string, selection: EditorTextSelectionRange) =>
      regionController.handleChangeSelection(id, selection),
    [regionController],
  );

  useLayoutEffect(() => {
    const data = initialData;
    onParsedTextBlockChange?.(blockId, data);
    blockRegistryRef.current.pushData(blockId, data, regionController);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only
  }, []);

  const handleDocumentChange = useCallback(
    (_id: string, { runs, text, selection }: InlineTextDocumentChange) => {
      publishData({ runs, text });
      blockRegistryRef.current.pushData(
        blockId,
        regionController.getData(),
        regionController,
      );
      regionController.handleChangeSelection(blockId, selection);
    },
    [blockId, publishData, regionController],
  );

  const resolvedTextStyle =
    linkHost?.widgetRegistry
      .getByKey('text')
      ?.textBlocks?.native?.inputStyle?.({
        ...parsedDataRef.current,
        text: parsedDataRef.current?.text ?? '',
        runs: parsedDataRef.current?.runs ?? [],
        style: textStyle ?? parsedDataRef.current?.style ?? defaultTextStyle,
      }) ??
    textStyle ??
    defaultTextStyle;
  const resolvedBaseTextStyle =
    getEnrichedInputBaseTextStyle(resolvedTextStyle);

  return (
    <View ref={anchor} collapsable={false}>
      <EditorEnrichedTextInput
        blockId={blockId}
        initialDocument={initialData}
        sourceRuns={parsedDataRef.current?.runs ?? initialData.runs}
        baseTextStyle={defaultTextStyle}
        onLinkPress={(_id, event) => {
          const payload = linkPayloadFromNativePress(
            parsedDataRef.current?.runs ?? initialData.runs,
            event.id,
            event.url,
          );
          if (payload) (onLinkPress ?? linkHost?.onLinkPress)?.(payload);
        }}
        placeholder={placeholder}
        placeholderTextColor={placeholderTextColor}
        inputRef={resolvedInputRef}
        onBlur={handleBlur}
        onDocumentChange={handleDocumentChange}
        onChangeSelection={handleChangeSelection}
        onChangeState={handleChangeStyleState}
        onFocus={handleFocus}
        onKeyPress={onKeyPress}
        requestedFontStyle={resolvedTextStyle.italic ? 'italic' : 'normal'}
        style={{
          ...resolvedBaseTextStyle,
          ...style,
          fontFamily: resolvedBaseTextStyle.fontFamily ?? style?.fontFamily,
          ...inputStyle,
        }}
        testID={testID ?? `text-widget-input-${blockId}`}
      />
    </View>
  );
}

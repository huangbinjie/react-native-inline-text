/**
 * @author 黄斌杰
 * @date 2026-11-10
 * @description Memoized root editor row and native text input defaults.
 */
import {
  type ComponentProps,
  createContext,
  memo,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { type TextStyle, View, type ViewInstance } from 'react-native';

import type { EditorBlock } from '../edit/types';
import { BlockRenderer } from './BlockRenderer';
import { SortableBlockList } from './SortableBlockList';
import {
  type BlockRenderState,
  useBlockRenderState,
  useBlockRenderValue,
} from './context/BlockRenderState';
import { useIsRegionFocused } from './context/EditorBlockRegistryContext';
import type { WidgetHostContext } from './registry/types';
import type { BlockInstance } from './runtime/BlockInstance';
import type { SortableBlockListProps } from './sortableBlockTypes';

type EditorBlockRowProps = Omit<
  ComponentProps<typeof BlockRenderer>,
  'widgetHost'
> &
  Pick<
    WidgetHostContext['host'],
    'onChangeSelection' | 'onIndent' | 'onPaste' | 'onStopEditing'
  > & {
    defaultTextStyle?: TextStyle;
    isEditing: boolean;
    setBlockView: (id: string, view: ViewInstance | null) => void;
  };

interface EditorBlockPresentation {
  selectedId: string | null;
  cursorId: string | null;
  cursorSide?: 'left' | 'right';
  lastId?: string;
}

type RowPresentation = {
  isSelected: boolean;
  isLast: boolean;
  cursorSide?: 'left' | 'right';
};
const EditorBlockPresentationContext =
  createContext<BlockRenderState<RowPresentation> | null>(null);

export function EditorBlockPresentationProvider({
  selectedId,
  cursorId,
  cursorSide,
  lastId,
  children,
}: React.PropsWithChildren<EditorBlockPresentation>) {
  const rows = useMemo(() => {
    const entries = new Map<string, RowPresentation>();
    for (const id of [selectedId, cursorId, lastId]) {
      if (!id) continue;
      entries.set(id, {
        isSelected: id === selectedId,
        isLast: id === lastId,
        cursorSide: id === cursorId ? cursorSide : undefined,
      });
    }
    return entries;
  }, [selectedId, cursorId, cursorSide, lastId]);
  const state = useBlockRenderState(rows);
  return (
    <EditorBlockPresentationContext.Provider value={state}>
      {children}
    </EditorBlockPresentationContext.Provider>
  );
}

export const RootEditorBlockRow = memo(function RootEditorBlockRow(
  props: Omit<
    EditorBlockRowProps,
    | 'block'
    | 'instance'
    | 'cursorSide'
    | 'isCursorFocused'
    | 'isEditing'
    | 'isLast'
    | 'isSelected'
  > & { instance: BlockInstance<EditorBlock> },
) {
  const { instance, ...rowProps } = props;
  const block = useSyncExternalStore(instance.subscribe, instance.getSnapshot);
  const isFocused = useIsRegionFocused(block.id);
  const presentation = useBlockRenderValue(
    useContext(EditorBlockPresentationContext),
    block.id,
  );
  return (
    <EditorBlockRow
      {...rowProps}
      block={block}
      instance={instance}
      cursorSide={presentation?.cursorSide}
      isCursorFocused={presentation?.cursorSide !== undefined}
      isEditing={block.widgetKey === 'text' && isFocused}
      isLast={presentation?.isLast === true}
      isSelected={presentation?.isSelected === true}
    />
  );
});

export const EditorBlockRow = memo(function EditorBlockRow({
  block,
  defaultTextStyle,
  isEditing,
  onChangeSelection,
  onIndent,
  onPaste,
  onSelect,
  onStopEditing,
  setBlockView,
  ...restProps
}: EditorBlockRowProps) {
  const setView = useCallback(
    (view: ViewInstance | null) => setBlockView(block.id, view),
    [block.id, setBlockView],
  );
  return (
    <View ref={setView} collapsable={false}>
      <BlockRenderer
        {...restProps}
        block={block}
        onSelect={onSelect}
        widgetHost={{
          host: {
            onChangeSelection,
            onIndent,
            onPaste,
            onSelect,
            onStopEditing,
          },
          isEditing,
          values: { defaultTextStyle },
        }}
      />
    </View>
  );
});

export const EditorDocumentBlockList = memo(function EditorDocumentBlockList(
  props: SortableBlockListProps<BlockInstance<EditorBlock>>,
) {
  return <SortableBlockList {...props} />;
});

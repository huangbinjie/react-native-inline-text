/**
 * RteWidgetContext — 当前 View / Edit Widget 的公共运行时信息。
 *
 * Registry 宿主负责注入 node、嵌套位置和已绑定的递归渲染函数；业务组件通过
 * hooks 消费，无需了解 RichTextRenderer 的 dispatcher 或 Edit runtime。
 *
 * @author Bin Huang
 * @date 2026-09-22
 */
import React, {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
} from 'react';

import type { RichTextNode, RichTextRenderContext } from '../../types';
import type {
  WidgetHostContext,
  WidgetProps,
  WidgetViewProps,
} from '../registry/types';
import type { FlowSlot } from '../sortableBlockTypes';
import {
  RteHostProvider,
  useOptionalRteHost,
  useRteHost,
} from './RteHostContext';

export interface RteWidgetContextValue<
  TNode extends RichTextNode = RichTextNode,
  TData = unknown,
> {
  mode: 'view' | 'edit';
  edit?: WidgetProps<TData> & {
    environment: WidgetHostContext;
    flowSlot?: FlowSlot;
    remove?: () => void;
    requestSelect?: () => void;
    /** Content-dependent height floor in points. Clear when no longer measured. */
    setResizeMinHeight?: (height: number | undefined) => void;
  };
  view?: RichTextRenderContext;
  depth: number;
  isLast: boolean;
  node: TNode;
  nodeKey: string;
  currentBlock?: WidgetViewProps['currentBlock'];
  path: readonly (string | number)[];
  renderBlockChildren?: (
    children?: RichTextNode[],
    keySuffix?: string,
    context?: RichTextRenderContext,
  ) => React.ReactNode[];
  renderInlineChildren?: (
    children?: RichTextNode[],
    keySuffix?: string,
    context?: RichTextRenderContext,
  ) => React.ReactNode[];
}

type ResolvedRteWidgetContextValue = RteWidgetContextValue & {
  /** Editor presentation can extend to read-only descendants. Commands follow mode. */
  presentationMode: RteWidgetContextValue['mode'];
};

const RteWidgetContext = createContext<ResolvedRteWidgetContextValue | null>(
  null,
);

export function RteWidgetProvider({
  children,
  value,
}: React.PropsWithChildren<{ value: RteWidgetContextValue }>) {
  const host = useOptionalRteHost();
  const parent = useContext(RteWidgetContext);
  const presentationMode =
    value.mode === 'edit' ? 'edit' : (parent?.presentationMode ?? 'view');
  const widget = useMemo(
    () => ({ ...value, presentationMode }),
    [value, presentationMode],
  );
  const width = value.view?.contentWidth;
  const scopedHost = useMemo(
    () =>
      host && width !== undefined ? { ...host, contentWidth: width } : host,
    [host, width],
  );
  return (
    <RteWidgetContext.Provider value={widget}>
      {value.view && scopedHost ? (
        <RteHostProvider value={scopedHost}>{children}</RteHostProvider>
      ) : (
        children
      )}
    </RteWidgetContext.Provider>
  );
}

export function useRteWidget<
  TNode extends RichTextNode = RichTextNode,
  TData = unknown,
>() {
  const widgetContext = useContext(RteWidgetContext);
  const hostContext = useRteHost();

  if (!widgetContext) {
    throw new Error('useRteWidget must be used within an RTE widget boundary');
  }

  return {
    ...widgetContext,
    contentWidth: hostContext.contentWidth,
  } as RteWidgetContextValue<TNode, TData> &
    Pick<ResolvedRteWidgetContextValue, 'presentationMode'> & {
      contentWidth: number;
    };
}

export function useRteRenderChildren() {
  const { renderBlockChildren, renderInlineChildren } = useRteWidget();

  return { renderBlockChildren, renderInlineChildren };
}

export function useRteEditContext<TData>() {
  const widget = useRteWidget();
  if (!widget.edit)
    throw new Error('Edit context is unavailable in a read-only widget');
  return widget.edit as NonNullable<
    RteWidgetContextValue<RichTextNode, TData>['edit']
  >;
}
export function useRteViewContext() {
  const widget = useRteWidget();
  if (!widget.view)
    throw new Error('View context is unavailable in an editing widget');
  return widget.view;
}

export function useOptionalRteWidget() {
  return useContext(RteWidgetContext);
}

/** Declare View/Edit runtime emptiness; unresolved data is undefined, only View applies visibility rules. */
export function useRteBlockState({
  isEmpty,
}: {
  isEmpty: boolean | undefined;
}): void {
  const currentBlock = useOptionalRteWidget()?.currentBlock;
  useLayoutEffect(() => {
    currentBlock?.setIsEmpty(isEmpty);
  }, [currentBlock, isEmpty]);
  useLayoutEffect(
    () => () => currentBlock?.setIsEmpty(undefined),
    [currentBlock],
  );
}

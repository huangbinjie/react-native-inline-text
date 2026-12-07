/**
 * @author 黄斌杰
 * @date 2026-10-28
 * @description Register component-owned async save preparation on its existing widget runtime.
 */
import { useMemoizedFn } from 'ahooks';
import { useLayoutEffect } from 'react';

import { useOptionalRteWidget } from '../context/RteWidgetContext';

export function useRtePrepareSave(handler: () => void | Promise<void>): void {
  const runtime = useOptionalRteWidget()?.edit?.runtime;
  const run = useMemoizedFn(handler);
  useLayoutEffect(() => runtime?.registerPrepareSave(run), [runtime, run]);
}

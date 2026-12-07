/**
 * Editor-owned binding to an injectable font service, independent of app hooks.
 * @author Bin Huang
 * @date 2026-10-09
 */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { TextStyle } from 'react-native';

import { useRteFontRuntime } from './RteFontRuntimeContext';
import type { FontRequest } from './fontRuntime';

/** Consumers receive a live style resolver, never the service's readiness collection. */
export function useRteFontResolver(requests: readonly FontRequest[]) {
  const runtime = useRteFontRuntime();
  const key = JSON.stringify(requests);
  const stableRequests = useMemo(() => JSON.parse(key) as FontRequest[], [key]);
  const getSnapshot = useCallback(
    () =>
      JSON.stringify(
        stableRequests.map(request =>
          runtime.resolveFamily(request.family, {
            fontWeight: String(
              request.weight ?? 400,
            ) as TextStyle['fontWeight'],
            fontStyle: request.italic ? 'italic' : 'normal',
          }),
        ),
      ),
    [runtime, stableRequests],
  );
  const snapshot = useSyncExternalStore(
    runtime.subscribe,
    getSnapshot,
    getSnapshot,
  );
  useEffect(() => {
    void Promise.all(
      stableRequests.map(request => runtime.ensure(request).catch(() => false)),
    );
  }, [runtime, stableRequests]);
  return useMemo(
    () =>
      (
        family: string | undefined,
        style: Pick<TextStyle, 'fontWeight' | 'fontStyle'> = {},
      ) =>
        runtime.resolveFamily(family, style),
    // A requested face changing must invalidate consumers' memoized native style.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Resolver identity signals requested font readiness to style memos; the lookup itself must stay live.
    [runtime, snapshot],
  );
}

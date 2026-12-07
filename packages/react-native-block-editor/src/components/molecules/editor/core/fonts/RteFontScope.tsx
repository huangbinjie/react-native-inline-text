/**
 * Scoped RTE font defaults and commands, bound to a font service rather than app hooks.
 * @author Bin Huang
 * @date 2026-10-09
 */
import React, { useCallback, useMemo, useState } from 'react';

import {
  type RteHostContextValue,
  RteHostProvider,
} from '../context/RteHostContext';
import {
  RteFontRuntimeProvider,
  useRteFontRuntime,
} from './RteFontRuntimeContext';
import type { FontRuntime } from './fontRuntime';

export interface RteFontScopeProps extends React.PropsWithChildren {
  host: RteHostContextValue;
  defaultFontFamily?: string;
  onDefaultFontFamilyChange?: (family: string) => void;
  fontRuntime?: FontRuntime;
}
export function RteFontScope({
  children,
  host,
  defaultFontFamily,
  onDefaultFontFamilyChange,
  fontRuntime,
}: RteFontScopeProps) {
  const [localFamily, setLocalFamily] = useState<string>();
  const inheritedRuntime = useRteFontRuntime();
  const runtime = fontRuntime ?? inheritedRuntime;
  const family = runtime.normalizeFamily(
    defaultFontFamily ?? localFamily ?? host.defaultFontFamily,
  );
  const setDefaultFontFamily = useCallback(
    (next: string) => {
      if (defaultFontFamily !== undefined) {
        if (!onDefaultFontFamilyChange) return false;
        onDefaultFontFamilyChange(next);
      } else {
        setLocalFamily(next);
        onDefaultFontFamilyChange?.(next);
      }
      return true;
    },
    [defaultFontFamily, onDefaultFontFamilyChange],
  );
  const value = useMemo(
    () => ({
      ...host,
      defaultFontFamily: family,
      setDefaultFontFamily,
    }),
    [host, family, setDefaultFontFamily],
  );
  return (
    <RteFontRuntimeProvider runtime={runtime}>
      <RteHostProvider value={value}>{children}</RteHostProvider>
    </RteFontRuntimeProvider>
  );
}

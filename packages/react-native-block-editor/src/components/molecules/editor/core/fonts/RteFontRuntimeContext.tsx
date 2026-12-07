/**
 * Private font-service scope; widget-facing host data contains no resource state.
 * @author Bin Huang
 * @date 2026-10-10
 */
import React, { createContext, useContext } from 'react';

import { type FontRuntime, systemFontRuntime } from './fontRuntime';

const RteFontRuntimeContext = createContext<FontRuntime>(systemFontRuntime);

export function RteFontRuntimeProvider({
  children,
  runtime,
}: React.PropsWithChildren<{ runtime: FontRuntime }>) {
  return (
    <RteFontRuntimeContext.Provider value={runtime}>
      {children}
    </RteFontRuntimeContext.Provider>
  );
}

export function useRteFontRuntime() {
  return useContext(RteFontRuntimeContext);
}

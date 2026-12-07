/**
 * @author 黄斌杰
 * @date 2026-10-12
 * @description Application-owned widget definitions injected into the text core.
 */
import React, { createContext, useContext } from 'react';

import type { WidgetDefinition } from '../registry/types';

// A registration list contains independently typed components; erase data generics only at this boundary.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RteWidgetDefinitions = readonly WidgetDefinition<any, any>[];
const EMPTY: RteWidgetDefinitions = [];
const DefinitionsContext = createContext<RteWidgetDefinitions>(EMPTY);

export function RteDefinitionsProvider({
  definitions,
  children,
}: React.PropsWithChildren<{ definitions: RteWidgetDefinitions }>) {
  return (
    <DefinitionsContext.Provider value={definitions}>
      {children}
    </DefinitionsContext.Provider>
  );
}
export function useRteDefinitions() {
  return useContext(DefinitionsContext);
}

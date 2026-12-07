/**
 * @author 黄斌杰
 * @date 2026-11-05
 * @description Reveal retained ancestor regions before measuring a document anchor.
 */
import React, { createContext, useCallback, useContext } from 'react';

const RteAnchorRevealContext = createContext<(() => Promise<void>) | undefined>(
  undefined,
);

export function RteAnchorRevealProvider({
  children,
  reveal,
}: React.PropsWithChildren<{ reveal: () => Promise<void> }>) {
  const revealParent = useContext(RteAnchorRevealContext);
  const revealAncestors = useCallback(async () => {
    await revealParent?.();
    await reveal();
  }, [revealParent, reveal]);
  return (
    <RteAnchorRevealContext.Provider value={revealAncestors}>
      {children}
    </RteAnchorRevealContext.Provider>
  );
}

export function useRteAnchorReveal() {
  return useContext(RteAnchorRevealContext);
}

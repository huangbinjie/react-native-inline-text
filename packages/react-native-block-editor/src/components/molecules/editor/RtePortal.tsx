/**
 * Window-coordinate portals with caller-owned local hosts and navigation gating.
 * @author Bin Huang
 * @date 2026-11-03
 */
import { useMemoizedFn } from 'ahooks';
import React, { createContext, useContext, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Portal as PaperPortal } from 'react-native-paper';
import { FullWindowOverlay } from 'react-native-screens';

const PortalActiveContext = createContext(true);
export type RteDrawerRenderer = (props: {
  visible: boolean;
  onClose: () => void;
}) => React.ReactNode;

const PresentDrawerContext = createContext<
  ((render: RteDrawerRenderer) => void) | undefined
>(undefined);

/** Keep the source tree mounted while suppressing portals on an inactive screen. */
export function RtePortalHost({
  children,
  active = true,
}: React.PropsWithChildren<{ active?: boolean }>) {
  const parentActive = useContext(PortalActiveContext);
  const isActive = parentActive && active;
  const [drawer, setDrawer] = useState<{
    key: number;
    visible: boolean;
    render: RteDrawerRenderer;
  }>();
  if (!isActive && drawer) setDrawer(undefined);

  const presentDrawer = useMemoizedFn((render: RteDrawerRenderer) => {
    if (!isActive) return;
    setDrawer(current => ({
      key: (current?.key ?? 0) + 1,
      visible: true,
      render,
    }));
  });

  return (
    <PortalActiveContext.Provider value={isActive}>
      <PresentDrawerContext.Provider
        value={isActive ? presentDrawer : undefined}
      >
        <PaperPortal.Host>{children}</PaperPortal.Host>
      </PresentDrawerContext.Provider>
      {/* Drawers use the surrounding app Portal so they can cover the screen header. */}
      {isActive && drawer && (
        <React.Fragment key={drawer.key}>
          {drawer.render({
            visible: drawer.visible,
            onClose: () =>
              setDrawer(current =>
                current === drawer ? { ...current, visible: false } : current,
              ),
          })}
        </React.Fragment>
      )}
    </PortalActiveContext.Provider>
  );
}

export function useRtePresentDrawer() {
  return useContext(PresentDrawerContext);
}

/** Native window placement keeps page coordinates and full-window masks intact. */
export function RtePortal({
  children,
  ...restProps
}: React.ComponentProps<typeof PaperPortal>) {
  const active = useContext(PortalActiveContext);
  if (!active) return null;
  // Android already has a gesture root and a full-size, touch-through Paper host.
  if (Platform.OS === 'android') {
    return <PaperPortal {...restProps}>{children}</PaperPortal>;
  }
  return (
    <PaperPortal {...restProps}>
      <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>
        <GestureHandlerRootView
          pointerEvents="box-none"
          style={StyleSheet.absoluteFill}
        >
          {children}
        </GestureHandlerRootView>
      </FullWindowOverlay>
    </PaperPortal>
  );
}

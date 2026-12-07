import type { ReactNode } from 'react';
import React from 'react';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import type { FrozenItemProps } from './types';

export function PassThroughHandle({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export const FrozenItem = React.memo(function FrozenItem({
  dataIndex,
  isLast,
  positions,
  itemWidth,
  itemHeight,
  renderComponent,
}: FrozenItemProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const pos = positions.value[dataIndex];
    // positionsSV 通过 useEffect 异步更新；count 变化后 effect 尚未执行时，
    // dataIndex 可能越界。此处防御性检查避免崩溃。
    if (!pos) {
      return {
        position: 'absolute' as const,
        left: 0,
        top: 0,
        width: itemWidth,
        height: itemHeight,
        opacity: 0,
      };
    }
    return {
      position: 'absolute' as const,
      left: 0,
      top: 0,
      width: itemWidth,
      height: itemHeight,
      transform: [{ translateX: pos.x }, { translateY: pos.y }],
      zIndex: 0,
      opacity: 1,
    };
  });

  const RenderComponent = renderComponent.component;

  return (
    <Animated.View style={animatedStyle} pointerEvents="box-none">
      <RenderComponent
        index={dataIndex}
        isFirst={false}
        isLast={isLast}
        Handle={PassThroughHandle}
        {...renderComponent.props}
      />
    </Animated.View>
  );
});

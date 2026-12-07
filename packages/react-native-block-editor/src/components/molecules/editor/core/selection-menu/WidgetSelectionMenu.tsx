/**
 * Liquid Glass selection toolbar and host-rendered nested menus.
 * @author Bin Huang
 * @date 2026-10-08
 */
import React, { useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  UIManager,
  View,
} from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import DownSvg from "../../../../../assets/svgs/icons/arrow/down_small_line.svg";
import CheckSvg from "../../../../../assets/svgs/icons/system/check_line.svg";
import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { Typography } from "../../../../atoms/ui/Typography";
import { colors, sizes } from "../../../../../themes/appTheme";
import { NativeBlurView } from "../../../../../utils/bridges/blurView";

import { MENU_ROW_HEIGHT, MENU_WIDTH } from './contextMenuLayout';
import type { WidgetMenuItem } from './types';

const GLASS_AVAILABLE =
  Platform.OS === 'ios' && Boolean(UIManager.getViewManagerConfig('BlurView'));

interface WidgetSelectionMenuProps {
  items: readonly WidgetMenuItem[];
  width?: number;
  reservedHeight?: number;
  maxHeight?: number;
  onClose(): void | Promise<void>;
  onActionError(error: unknown): void;
  onLayout?(event: LayoutChangeEvent): void;
}

function GlassPanel({ children }: React.PropsWithChildren) {
  return (
    <View style={styles.shadow}>
      <View style={styles.panel}>
        <NativeBlurView
          variant="glass"
          blurStyle="light"
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.surfaceTint]}
        />
        {children}
      </View>
    </View>
  );
}

export function WidgetSelectionMenu({
  items,
  width = MENU_WIDTH,
  reservedHeight,
  maxHeight,
  onClose,
  onActionError,
  onLayout,
}: WidgetSelectionMenuProps) {
  const [path, setPath] = useState<string[]>([]);
  const actingRef = useRef(false);
  let activeItems = items;
  let parent: WidgetMenuItem | undefined;
  for (const key of path) {
    const item = activeItems.find(candidate => candidate.key === key);
    if (!item?.children || item.disabled) break;
    parent = item;
    activeItems = item.children;
  }

  const activate = (item: WidgetMenuItem, isRoot = false) => {
    if (item.disabled || actingRef.current) return;
    if (item.children) {
      setPath(current => {
        if (!isRoot) return [...current, item.key];
        if (current.length === 1 && current[0] === item.key) return [];
        return [item.key];
      });
      return;
    }
    // Close the floating menu first. Drawers opened by a leaf callback belong
    // to the business layer and keep the block-bound context after unmount.
    actingRef.current = true;
    try {
      const closed = onClose();
      if (closed)
        Promise.resolve(closed)
          .then(() => item.onPress())
          .catch(onActionError);
      else Promise.resolve(item.onPress()).catch(onActionError);
    } catch (error) {
      onActionError(error);
    }
  };

  const renderItem = (
    item: WidgetMenuItem,
    isRoot: boolean,
    onPress?: () => void,
  ) => {
    const Icon = item.icon;
    const color = item.destructive ? colors.error : colors.shades[900];
    const checkedChild = item.children?.find(child => child.checked);
    return (
      <AppPressable
        key={item.key}
        accessibilityRole="button"
        accessibilityLabel={item.label}
        accessibilityState={{
          disabled: Boolean(item.disabled),
          selected: Boolean(item.checked),
        }}
        disabled={item.disabled}
        onPress={onPress ?? (() => activate(item, isRoot))}
        style={[
          styles.item,
          !isRoot ? styles.subItem : null,
          item.disabled ? styles.disabled : null,
        ]}
      >
        {Icon ? <Icon width={20} height={20} color={color} /> : null}
        <View style={styles.label}>
          <Typography
            variant="body2"
            weight={parent === item ? 700 : 500}
            color={color}
            numberOfLines={1}
          >
            {item.label}
          </Typography>
          {checkedChild ? (
            <Typography
              variant="body4"
              color={colors.shades[600]}
              numberOfLines={1}
            >
              {checkedChild.label}
            </Typography>
          ) : null}
        </View>
        {item.children ? (
          <DownSvg
            width={16}
            height={16}
            color={color}
            style={{
              transform: [{ rotate: parent === item ? '0deg' : '-90deg' }],
            }}
          />
        ) : null}
        {!item.children && item.checked ? (
          <CheckSvg width={18} height={18} color={color} />
        ) : null}
      </AppPressable>
    );
  };

  const submenuTop = Math.min(
    maxHeight == null ? Infinity : Math.max(0, maxHeight - MENU_ROW_HEIGHT * 2),
    sizes.xs +
      Math.max(
        0,
        items.findIndex(item => item.key === path[0]),
      ) *
        MENU_ROW_HEIGHT,
  );
  return (
    <View
      pointerEvents="box-none"
      onLayout={onLayout}
      style={[styles.container, { width, height: reservedHeight }]}
    >
      <View
        accessibilityElementsHidden={Boolean(parent)}
        pointerEvents={parent ? 'none' : 'auto'}
        style={parent ? styles.muted : undefined}
      >
        <GlassPanel>
          <ScrollView
            style={{ maxHeight }}
            contentContainerStyle={styles.toolbar}
            bounces={false}
          >
            {items.map(item => (
              <React.Fragment key={item.key}>
                {item.separatorBefore ? (
                  <View style={styles.separator} />
                ) : null}
                {renderItem(item, true)}
              </React.Fragment>
            ))}
          </ScrollView>
        </GlassPanel>
      </View>
      {parent ? (
        <View
          style={{
            position: 'absolute',
            top: submenuTop,
            left: 0,
            right: 0,
          }}
        >
          <GlassPanel>
            <ScrollView
              style={{
                maxHeight:
                  maxHeight == null
                    ? undefined
                    : Math.max(1, maxHeight - submenuTop),
              }}
              contentContainerStyle={styles.submenu}
              bounces={false}
            >
              {renderItem(parent, false, () =>
                setPath(current => current.slice(0, -1)),
              )}
              <View style={styles.separator} />
              {activeItems.map(item => renderItem(item, false))}
            </ScrollView>
          </GlassPanel>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: sizes.xs },
  shadow: {
    shadowColor: colors.black.a100,
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  panel: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.white.a75,
    backgroundColor: GLASS_AVAILABLE ? colors.white.a60 : colors.white.a90,
  },
  surfaceTint: { backgroundColor: colors.white.a75 },
  toolbar: { flexDirection: 'column', padding: sizes.xs },
  item: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: sizes.xs,
    paddingHorizontal: sizes.md,
  },
  label: { flex: 1 },
  subItem: { justifyContent: 'space-between', borderRadius: sizes.xs },
  submenu: { padding: sizes.xs },
  muted: { opacity: 0.5 },
  separator: {
    height: 1,
    backgroundColor: colors.shades[300],
    marginHorizontal: sizes.md,
  },
  disabled: { opacity: 0.4 },
});

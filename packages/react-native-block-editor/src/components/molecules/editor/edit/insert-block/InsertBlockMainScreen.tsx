/**
 * InsertBlockMainScreen — 插入 block 类型选择主屏幕。
 *
 * 展示 registry children 树中的插入选项，并在有 children 时进入级联菜单。
 */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { RightLineIcon } from "../../../../atoms/icons/RightLineIcon";
import { AppIcon } from "../../../../atoms/ui/AppIcon";
import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { DevBadge } from "../../../../atoms/ui/DevBadge";
import { Typography } from "../../../../atoms/ui/Typography";
import { TabPane, Tabs } from "../../../../atoms/ui/tabs/index";
import { StackScreenContainer } from "../../../app-drawer/stack/StackScreenContainer";
import type { WidgetInsertOption } from "../../core/registry/WidgetRegistry";
import { colors, sizes } from "../../../../../themes/appTheme";

import type { RichTextNode } from '../../types';
import { DEFAULT_INSERT_GROUP, INSERT_GROUP_META } from './constants';

const insertGroupMeta: Readonly<
  Record<string, { label: string; order: number } | undefined>
> = INSERT_GROUP_META;

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface InsertBlockMainScreenProps {
  onSelect: (type: string, sourceNode?: RichTextNode) => void;
  onClose: () => void;
  widgetInsertOptions: WidgetInsertOption[];
  onOpenChildren: (option: WidgetInsertOption) => void;
  onConfigure: (option: WidgetInsertOption) => void;
  isRoot: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function InsertBlockMainScreen({
  onSelect,
  onClose,
  widgetInsertOptions,
  onOpenChildren,
  onConfigure,
  isRoot,
}: InsertBlockMainScreenProps) {
  const visibleInsertOptions = widgetInsertOptions;
  const groupKeys = Array.from(
    new Set(
      visibleInsertOptions.map(option => option.group ?? DEFAULT_INSERT_GROUP),
    ),
  ).sort(
    (left, right) =>
      (insertGroupMeta[left]?.order ?? 999) -
      (insertGroupMeta[right]?.order ?? 999),
  );
  const [activeGroup, setActiveGroup] = useState(
    groupKeys[0] ?? DEFAULT_INSERT_GROUP,
  );
  const resolvedActiveGroup = groupKeys.includes(activeGroup)
    ? activeGroup
    : groupKeys[0];
  const activeOptions = visibleInsertOptions
    .filter(
      option =>
        !isRoot ||
        (option.group ?? DEFAULT_INSERT_GROUP) === resolvedActiveGroup,
    )
    .sort((left, right) => (left.order ?? 100) - (right.order ?? 100));
  const showGroupTabs = isRoot && groupKeys.length > 1;

  const handleSelectOption = (option: WidgetInsertOption) => {
    if (option.renderInsertDrawer) {
      onConfigure(option);
      return;
    }
    if (option.children?.length) {
      onOpenChildren(option);
      return;
    }

    if (!option.sourceNode) {
      return;
    }

    onSelect(option.key, option.sourceNode as RichTextNode);
    onClose();
  };

  return (
    <StackScreenContainer
      container={ScrollView}
      // headerStyle 清零默认横边距：scrollable tabs 通栏（细线满宽），滚动内容可达
      // 抽屉两缘、首尾经 tabBarHorizontalPadding 留 sizes.md 边距（同页面一级 tabs）
      headerStyle={{ paddingHorizontal: 0 }}
      header={
        showGroupTabs ? (
          <Tabs
            activeKey={resolvedActiveGroup}
            onChange={setActiveGroup}
            scrollable
            size="small"
            tabBarHorizontalPadding={sizes.md}
          >
            {groupKeys.map(groupKey => (
              <TabPane
                key={groupKey}
                label={insertGroupMeta[groupKey]?.label ?? groupKey}
                tabKey={groupKey}
              />
            ))}
          </Tabs>
        ) : undefined
      }
      containerProps={{ style: styles.container }}
    >
      {activeOptions.map(option => {
        const Icon = option.icon;

        const content = (
          <AppPressable
            key={option.key}
            accessibilityLabel={option.label}
            accessibilityRole="button"
            onPress={() => handleSelectOption(option)}
            style={styles.option}
          >
            <View style={styles.iconContainer}>
              <AppIcon Icon={Icon} size="lg" color={colors.shades[900]} />
            </View>
            <View style={styles.textContainer}>
              <Typography variant="body2" weight={600}>
                {option.label}
              </Typography>
              <Typography variant="body4" color={colors.shades[600]}>
                {option.description}
              </Typography>
            </View>
            {option.children?.length ? (
              <RightLineIcon color={colors.shades[900]} size={24} />
            ) : null}
          </AppPressable>
        );

        return option.devOnly ? (
          <DevBadge key={option.key}>{content}</DevBadge>
        ) : (
          content
        );
      })}
    </StackScreenContainer>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    gap: sizes.xs,
    paddingVertical: sizes.md,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sizes.md,
    paddingVertical: sizes.md,
    paddingHorizontal: sizes.md,
    borderRadius: 12,
    backgroundColor: colors.shades[100],
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white.a100,
  },
  textContainer: {
    flex: 1,
    gap: 2,
  },
});

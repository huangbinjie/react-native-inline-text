/**
 * EditorInsertBlockDrawer — 插入结构化 block 的底部抽屉。
 *
 * 提供 table、column（layout）、divider、collapsible 等 block 类型选择。
 * column 类型支持二级导航，展示预定义的列布局选项。
 * 点击后在当前光标位置插入对应的空结构化 block（以 embed block 形式插入）。
 *
 * 二级菜单由注册信息的 children 树驱动，不绑定具体 Picker Screen。
 */
import { useMemoizedFn } from 'ahooks';
import { isString } from 'es-toolkit';
import React, { useLayoutEffect, useRef, useState } from 'react';

import { StackDrawer } from "../../../app-drawer/stack/StackDrawer";
import { createDrawerStackNavigator as createStackNavigator } from "../../../app-drawer/stack/createDrawerStackNavigator";
import { useWidgetRegistry } from "../../core/context/EditorBlockRegistryContext";
import type { WidgetInsertOption } from "../../core/registry/WidgetRegistry";

import type { RichTextNode } from '../../types';
import { InsertBlockMainScreen } from './InsertBlockMainScreen';
import type { InsertBlockType } from './constants';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type { InsertBlockType } from './constants';

interface EditorInsertBlockDrawerProps {
  getRootBlockInstances?: Parameters<
    NonNullable<WidgetInsertOption['renderInsertDrawer']>
  >[0]['getRootBlockInstances'];
  onSelect: (
    type: InsertBlockType,
    sourceNode?: RichTextNode,
    ...additionalNodes: RichTextNode[]
  ) => void;
  onClose: () => void;
  onClosed?: () => void;
  visible: boolean;
}

type InsertStackParamList = {
  InsertMenu: { parentKey?: string } | undefined;
};

const InnerStack = createStackNavigator<InsertStackParamList>();

const INSERT_FLOW_PHASE = {
  CLOSING_MENU: 'closingMenu',
  CONFIGURING: 'configuring',
  CLOSING_CONFIGURATION: 'closingConfiguration',
} as const;

function findInsertOption(
  options: WidgetInsertOption[],
  key: string,
): WidgetInsertOption | undefined {
  for (const option of options) {
    if (option.key === key) {
      return option;
    }

    const nested = findInsertOption(option.children ?? [], key);
    if (nested) {
      return nested;
    }
  }

  return undefined;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function EditorInsertBlockDrawer({
  getRootBlockInstances,
  onSelect,
  onClose,
  onClosed,
  visible,
}: EditorInsertBlockDrawerProps) {
  const widgetInsertOptions = useWidgetRegistry().getInsertOptions();
  const configurationSettled = useRef(true);
  const configurationGeneration = useRef(0);
  const [configuration, setConfiguration] = useState<{
    option: WidgetInsertOption;
    phase: (typeof INSERT_FLOW_PHASE)[keyof typeof INSERT_FLOW_PHASE];
    key: number;
  }>();
  const [previousVisible, setPreviousVisible] = useState(visible);
  if (previousVisible !== visible) {
    setPreviousVisible(visible);
    // Keep the completed configuration mounted for its own closing animation.
    // A new insertion session starts with a fresh menu and draft.
    if (visible) setConfiguration(undefined);
  }
  useLayoutEffect(() => {
    if (!visible) configurationSettled.current = true;
    return () => {
      configurationSettled.current = true;
    };
  }, [visible]);
  const closeConfiguration = useMemoizedFn((key: number) => {
    if (key !== configurationGeneration.current || configurationSettled.current)
      return;
    configurationSettled.current = true;
    setConfiguration(
      current =>
        current && {
          ...current,
          phase: INSERT_FLOW_PHASE.CLOSING_CONFIGURATION,
        },
    );
    onClose();
  });
  const openConfiguration = useMemoizedFn(() => {
    if (!visible || configurationSettled.current) return;
    setConfiguration(current =>
      current?.phase === INSERT_FLOW_PHASE.CLOSING_MENU
        ? { ...current, phase: INSERT_FLOW_PHASE.CONFIGURING }
        : current,
    );
  });
  const confirmConfiguration = useMemoizedFn(
    (
      key: number,
      sourceNode: RichTextNode,
      ...additionalNodes: RichTextNode[]
    ) => {
      if (
        !visible ||
        configuration?.phase !== INSERT_FLOW_PHASE.CONFIGURING ||
        key !== configurationGeneration.current ||
        configurationSettled.current
      )
        return;
      configurationSettled.current = true;
      onSelect(configuration.option.key, sourceNode, ...additionalNodes);
      setConfiguration(
        current =>
          current && {
            ...current,
            phase: INSERT_FLOW_PHASE.CLOSING_CONFIGURATION,
          },
      );
      onClose();
    },
  );

  return (
    <>
      <StackDrawer
        title={route => {
          const parentKey = isString(route?.params?.parentKey)
            ? route.params.parentKey
            : undefined;
          return parentKey
            ? (findInsertOption(widgetInsertOptions, parentKey)?.label ??
                'Insert element')
            : 'Insert element';
        }}
        visible={visible && !configuration}
        onClose={onClose}
        onClosed={() => {
          if (visible) openConfiguration();
          else onClosed?.();
        }}
      >
        <InnerStack.Navigator
          screenOptions={{
            headerShown: false,
            cardStyle: { backgroundColor: 'white' },
          }}
        >
          <InnerStack.Screen name="InsertMenu">
            {({ navigation, route }) => {
              const parentKey = route.params?.parentKey;
              const parent = parentKey
                ? findInsertOption(widgetInsertOptions, parentKey)
                : undefined;
              const currentOptions = parent?.children ?? widgetInsertOptions;

              return (
                <InsertBlockMainScreen
                  isRoot={parent == null}
                  onClose={onClose}
                  onOpenChildren={option =>
                    navigation.push('InsertMenu', { parentKey: option.key })
                  }
                  onSelect={onSelect}
                  onConfigure={option => {
                    if (!visible || !configurationSettled.current) return;
                    configurationSettled.current = false;
                    configurationGeneration.current += 1;
                    setConfiguration({
                      option,
                      phase: INSERT_FLOW_PHASE.CLOSING_MENU,
                      key: configurationGeneration.current,
                    });
                  }}
                  widgetInsertOptions={currentOptions}
                />
              );
            }}
          </InnerStack.Screen>
        </InnerStack.Navigator>
      </StackDrawer>
      {configuration &&
        configuration.phase !== INSERT_FLOW_PHASE.CLOSING_MENU && (
          <React.Fragment key={configuration.key}>
            {configuration.option.renderInsertDrawer?.({
              getRootBlockInstances,
              visible:
                visible &&
                configuration.phase === INSERT_FLOW_PHASE.CONFIGURING,
              onClose: () => closeConfiguration(configuration.key),
              onClosed: () => {
                if (!visible) onClosed?.();
              },
              onSubmit: (sourceNode, ...additionalNodes) =>
                confirmConfiguration(
                  configuration.key,
                  sourceNode as RichTextNode,
                  ...(additionalNodes as RichTextNode[]),
                ),
            })}
          </React.Fragment>
        )}
    </>
  );
}

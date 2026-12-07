/**
 * @author binmax
 * @date 2026-10-20
 * @description Inline Tabs text regions, retained rich descendants and paired structure controls.
 *
 * ## 文件组织
 * - tabEditing.ts: Web structure creation and lossless section mutations.
 * - TabsViewer.tsx / TabsTabList.tsx: shared layout with injected inline edit regions.
 */
import { useMemoizedFn } from 'ahooks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { DownLineIcon } from "../../../../atoms/icons/DownLineIcon";
import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { Typography } from "../../../../atoms/ui/Typography";
import { DropdownDrawer } from "../../../dropdown-menu/DropdownDrawer";
import type { DropdownMenuItem } from "../../../dropdown-menu/types";
import { useRteHost } from "../../../editor/core/context/RteHostContext";
import { collectFontRequests } from "../../../editor/core/fonts/collectFontRequests";
import { useRteFontResolver } from "../../../editor/core/fonts/useRteFontResources";
import {
  EditorBlockContent,
  type RteBusinessWidgetData,
  type WidgetChangeOptions,
  useRteBlurMenuInput,
  useRteEditContext,
} from "../../../editor/runtime";
import type {
  RichTextNode,
  RichTextRenderContext,
} from "../../../editor/types";
import { renderBlockNodes } from "../../../editor/view/renderers/renderBlockNodes";
import { colors, sizes } from "../../../../../themes/appTheme";

import { usePrepareSourceMediaSave } from '../../media/usePrepareSourceMediaSave';
import {
  useDefaultWidgetStyles,
  useWidgetInputStyle,
} from '../../shared/defaultWidgetStyles';
import { TabsViewer } from './TabsViewer';
import {
  createTabsNode,
  deleteTab,
  getTabParts,
  getTabText,
  insertTab,
  isEditableTabText,
  moveTab,
  replaceTabSection,
} from './tabEditing';
import { withoutTabPlaceholders } from './tabRendering';

function InlineTabTitle({
  section,
  index,
  onSelect,
  onChange,
}: {
  section: RichTextNode;
  index: number;
  onSelect(): void;
  onChange(children: RichTextNode[], options: WidgetChangeOptions): void;
}) {
  const edit = useRteEditContext<RteBusinessWidgetData>();
  const inputStyle = useWidgetInputStyle();
  const children = withoutTabPlaceholders(section.children);
  const { t } = useTranslation();
  const widgetStyles = useDefaultWidgetStyles();
  const empty = children.every(
    child => isEditableTabText(child) && !getTabText(child).trim(),
  );
  return (
    <View style={styles.titleSection} testID={`tabs-inline-title-${index}`}>
      <EditorBlockContent
        id={`${edit.runtime.blockId}/tabs-title-${index}`}
        nodes={
          children.length
            ? children
            : createTabsNode().children![0].children![0].children!
        }
        defaultTextStyle={inputStyle}
        onFocus={onSelect}
        onChange={onChange}
        style={empty ? StyleSheet.absoluteFill : undefined}
      />
      {empty ? (
        <Text
          pointerEvents="none"
          numberOfLines={1}
          style={[
            styles.titleHint,
            { color: widgetStyles.sectionTitleColor ?? colors.shades[500] },
          ]}
        >
          {t('event:TypeTabName')}
        </Text>
      ) : null}
    </View>
  );
}

function TabPanelContent({
  panel,
  index,
  active,
  onSelect,
  onChange,
}: {
  panel: RichTextNode;
  index: number;
  active: boolean;
  onSelect(): void;
  onChange(children: RichTextNode[], options: WidgetChangeOptions): void;
}) {
  const edit = useRteEditContext<RteBusinessWidgetData>();
  const inputStyle = useWidgetInputStyle();
  const { t } = useTranslation();
  const nodes = withoutTabPlaceholders(panel.children);
  const empty = !nodes.some(
    node => !isEditableTabText(node) || getTabText(node).trim(),
  );
  // Web origin/release: apps/web-common/components-ui/lexical/nodes/tabs/
  // TabsContentPanelNode.tsx:49,182-188: a block-content shadow root, not a text input.
  return (
    <View style={styles.panel} testID={`tabs-inline-panel-${index}`}>
      <View pointerEvents="none" style={styles.outline} />
      <EditorBlockContent
        id={`${edit.runtime.blockId}/tabs-panel-${index}`}
        nodes={nodes}
        defaultTextStyle={inputStyle}
        backgroundContainerStyle={[
          styles.panelContent,
          empty && styles.emptyPanel,
        ]}
        sortable={active}
        onFocus={onSelect}
        onChange={onChange}
      />
      {empty ? (
        <View pointerEvents="none" style={styles.placeholder}>
          <Typography
            variant="body2"
            align="center"
            color={colors.shades[500]}
            weight="lg"
          >
            {t('event:YouCanAddYourContentHere')}
          </Typography>
        </View>
      ) : null}
    </View>
  );
}

export function TabsEditor() {
  const { t } = useTranslation();
  // The parent can still prepare media in a panel without a mounted child input.
  usePrepareSourceMediaSave();
  const edit = useRteEditContext<RteBusinessWidgetData>();
  const blurMenuInput = useRteBlurMenuInput();
  const host = useRteHost();
  const node = edit.data.sourceNode;
  const panelIdentity = useRef({
    next: 0,
    keys: new WeakMap<RichTextNode, number>(),
  });
  const panelKey = useMemoizedFn((panel: RichTextNode) => {
    let key = panelIdentity.current.keys.get(panel);
    if (key === undefined) {
      key = panelIdentity.current.next++;
      panelIdentity.current.keys.set(panel, key);
    }
    return key;
  });
  const { titles } = getTabParts(node);
  const [tabMenu, setTabMenu] = useState<{ index: number; visible: boolean }>();
  useEffect(() => {
    // Let the selection frame finish processing the tap before releasing its input.
    if (tabMenu?.visible) blurMenuInput?.();
  }, [blurMenuInput, tabMenu?.visible]);
  const [selection, setSelection] = useState<{
    index: number;
    savedIndex: unknown;
    count: number;
  } | null>(null);
  const savedIndex =
    typeof node.activeTabIndex === 'number' ? node.activeTabIndex : 0;
  const selected =
    selection?.savedIndex === node.activeTabIndex &&
    selection?.count === titles.length
      ? selection.index
      : savedIndex;
  const activeIndex = selected >= 0 && selected < titles.length ? selected : 0;
  const select = (index: number) =>
    setSelection({
      index,
      savedIndex: node.activeTabIndex,
      count: titles.length,
    });
  const fontRequests = useMemo(
    () =>
      collectFontRequests(
        [node],
        host.defaultTextStyle?.fontFamily ?? host.defaultFontFamily,
        host.defaultTextStyle,
      ),
    [node, host.defaultFontFamily, host.defaultTextStyle],
  );
  const resolveFontFamily = useRteFontResolver(fontRequests);
  const context: RichTextRenderContext = {
    ...host,
    resolveFontFamily,
    onLinkPress: () => undefined,
    onMediaPress: () => undefined,
  };
  const change = (next: RichTextNode | undefined) => {
    if (!next) {
      edit.remove?.();
      return;
    }
    if (next === node) return;
    edit.updateData(current => ({ ...current, sourceNode: next }));
    if (typeof next.activeTabIndex === 'number')
      setSelection({
        index: next.activeTabIndex,
        savedIndex: next.activeTabIndex,
        count: getTabParts(next).titles.length,
      });
  };
  const updateSection = useMemoizedFn(
    (
      kind: 'title' | 'panel',
      index: number,
      children: RichTextNode[],
      options: WidgetChangeOptions,
    ) => {
      edit.updateData(current => {
        const next = replaceTabSection(
          current.sourceNode,
          kind,
          index,
          children,
        );
        if (kind === 'panel') {
          const previous = getTabParts(current.sourceNode).panels[index];
          const replacement = getTabParts(next).panels[index];
          if (previous && replacement)
            panelIdentity.current.keys.set(replacement, panelKey(previous));
        }
        return { ...current, sourceNode: next };
      }, options);
    },
  );
  // Web origin/release: apps/web-common/components-ui/lexical/plugin/tabs/
  // controls/EditTabControl.tsx:19-31 and EditTabControlMenu.tsx:19-30.
  // Each title owns its menu; opening it leaves the active panel unchanged.
  const insertAt = useMemoizedFn((index: number) =>
    change(insertTab(node, index)),
  );
  const moveAt = useMemoizedFn((index: number, delta: -1 | 1) =>
    change(moveTab(node, index, index + delta, activeIndex)),
  );
  const deleteAt = useMemoizedFn((index: number) =>
    change(deleteTab(node, index, activeIndex)),
  );
  const menuItems = (index: number): DropdownMenuItem[] => [
    {
      title: t('event:InsertTabOnLeft'),
      onPress: () => insertAt(index),
    },
    {
      title: t('event:InsertTabOnRight'),
      onPress: () => insertAt(index + 1),
    },
    ...(index > 0
      ? [
          {
            title: t('event:MoveLeft'),
            onPress: () => moveAt(index, -1),
          },
        ]
      : []),
    ...(index < titles.length - 1
      ? [
          {
            title: t('event:MoveRight'),
            onPress: () => moveAt(index, 1),
          },
        ]
      : []),
    {
      title: t('event:DeleteThisTab'),
      tone: 'danger',
      onPress: () => deleteAt(index),
    },
  ];
  const closeTabMenu = () =>
    setTabMenu(current => current && { ...current, visible: false });
  return (
    <>
      <TabsViewer
        retainNativePanels
        node={node}
        context={context}
        renderBlockNodes={renderBlockNodes}
        activeIndex={activeIndex}
        onSelect={select}
        renderTitle={(title, index) => (
          <InlineTabTitle
            section={title}
            index={index}
            onSelect={() => select(index)}
            onChange={(children, options) =>
              updateSection('title', index, children, options)
            }
          />
        )}
        renderPanel={(panel, index) => (
          <TabPanelContent
            key={panelKey(panel)}
            panel={panel}
            index={index}
            active={index === activeIndex}
            onSelect={() => select(index)}
            onChange={(children, options) =>
              updateSection('panel', index, children, options)
            }
          />
        )}
        renderTitleAccessory={(_title, index) => (
          <AppPressable
            accessibilityRole="button"
            accessibilityLabel={t('event:EditTab')}
            testID={`tabs-menu-${index}`}
            onPress={() => setTabMenu({ index, visible: true })}
            style={styles.tabMenuTrigger}
          >
            <DownLineIcon size={16} />
          </AppPressable>
        )}
      />
      {tabMenu && (
        <DropdownDrawer
          title={t('event:EditTab')}
          height={null}
          visible={tabMenu.visible}
          onClose={closeTabMenu}
          items={menuItems(tabMenu.index)}
          itemNumberOfLines={1}
          loadingKey={null}
          showIconSlot={false}
          onItemPress={item => {
            closeTabMenu();
            void item.onPress?.(item);
          }}
        />
      )}
    </>
  );
}

// Web: apps/web-common/components-ui/lexical/theme/useRichTextTheme.ts:455-486.
// Rich-text regions remain mounted across tab switches to retain input state.
const styles = StyleSheet.create({
  titleSection: {
    position: 'relative',
    minWidth: 90,
    justifyContent: 'center',
  },
  titleHint: {
    // Reserve the actual placeholder width. The empty input overlays this slot.
    fontSize: 20,
    fontWeight: '700',
  },
  tabMenuTrigger: {
    marginLeft: sizes.xs,
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.lg,
    height: sizes.lg,
    borderRadius: sizes.xs,
    backgroundColor: colors.shades[100],
  },
  panel: { position: 'relative' },
  panelContent: { paddingBottom: sizes.sm },
  emptyPanel: { minHeight: 70 + sizes.sm },
  outline: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.shades[200],
  },
  placeholder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: sizes.sm,
  },
});

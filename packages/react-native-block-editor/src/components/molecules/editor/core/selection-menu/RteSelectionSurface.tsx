/**
 * Editor gutters keep parent selection separate from content and cursor touches.
 * @author Bin Huang
 * @date 2026-11-03
 */
import { useMemoizedFn } from 'ahooks';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ViewInstance } from 'react-native';

import ParentIcon from "../../../../../assets/svgs/icons/design/layer_line.svg";
import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { colors } from "../../../../../themes/appTheme";

import { EDITOR_SELECTION_GUTTER_WIDTH } from '../../constants';
import { useRteParentSelection } from './RteSelectionFrame';

const BUTTON_SIZE = 28;

export function RteSelectionSurface({ children }: React.PropsWithChildren) {
  const parent = useRteParentSelection();
  const { t } = useTranslation();
  const surfaceRef = useRef<ViewInstance>(null);
  const [top, setTop] = useState(0);
  const measureParent = useMemoizedFn(() => {
    const surface = surfaceRef.current;
    if (!parent || !surface) return;
    parent.anchorRef.current?.measureLayout(surface, (_x, y, _width, height) =>
      setTop(y + Math.max(0, (height - BUTTON_SIZE) / 2)),
    );
  });
  useLayoutEffect(measureParent, [measureParent, parent, children]);

  return (
    <View
      ref={surfaceRef}
      collapsable={false}
      onLayout={measureParent}
      style={styles.surface}
    >
      {children}
      {parent ? (
        <AppPressable
          accessibilityLabel={t('SelectParentBlock')}
          accessibilityRole="button"
          onPress={parent.select}
          style={[styles.parentButton, { top }]}
        >
          <ParentIcon width={16} height={16} color={colors.shades[900]} />
        </AppPressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Expand only the hit-test surface into the existing side gaps. Padding
  // cancels that expansion so document width and text wrapping stay unchanged.
  surface: {
    marginRight: -EDITOR_SELECTION_GUTTER_WIDTH,
    paddingRight: EDITOR_SELECTION_GUTTER_WIDTH,
  },
  parentButton: {
    position: 'absolute',
    right: (EDITOR_SELECTION_GUTTER_WIDTH - BUTTON_SIZE) / 2,
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white.a100,
  },
});

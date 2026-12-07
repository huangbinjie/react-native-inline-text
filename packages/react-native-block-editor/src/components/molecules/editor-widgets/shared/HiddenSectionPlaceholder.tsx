/**
 * @author 黄斌杰
 * @date 2026-11-03
 * @description Editor-only hidden-section copy matching the Web curator placeholder.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { Typography } from "../../../atoms/ui/Typography";
import { border, radius, spacing, text } from "../../../../themes/designTheme";
import { alpha } from "../../../../utils/data/color";

import { useRteFont } from '../../editor/runtime';
import { useDefaultWidgetStyles } from './defaultWidgetStyles';

interface HiddenSectionPlaceholderProps extends ViewProps {
  title: string;
  description: string;
  hiddenDescription: string;
}

// Web origin/release: apps/web-common/components-ui/lexical/post/nodes/shared/
// HiddenSectionCuratorEmpty.tsx:30-94. Visibility and copy belong to each node.
export function HiddenSectionPlaceholder({
  title,
  description,
  hiddenDescription,
  style,
  ...restProps
}: HiddenSectionPlaceholderProps) {
  const { t } = useTranslation();
  const { placeholderText } = useDefaultWidgetStyles();
  const color = placeholderText?.color ?? text.title;
  const family = placeholderText?.fontFamily;
  const titleFont = useRteFont({ family, weight: 600 });
  const bodyFont = useRteFont({ family });
  const titleStyle = placeholderText && {
    color,
    fontFamily: titleFont.currentFont,
  };
  const bodyStyle = placeholderText && {
    color,
    fontFamily: bodyFont.currentFont,
    fontSize: 14,
  };
  return (
    <View
      {...restProps}
      style={[styles.container, { borderColor: alpha(color, 0.3) }, style]}
    >
      <View style={styles.header}>
        <Typography variant="h6" weight={600} style={titleStyle}>
          {title}
        </Typography>
        <View style={styles.badge}>
          <Typography
            variant="body4"
            weight={700}
            lineHeight={1}
            style={styles.badgeText}
          >
            {t('InvisibleToCustomers')}
          </Typography>
        </View>
      </View>
      <View style={styles.descriptions}>
        <Typography style={bodyStyle}>{description}</Typography>
        <Typography style={bodyStyle}>{hiddenDescription}</Typography>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    padding: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.sl,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  descriptions: { gap: spacing.xs },
  badge: {
    height: 20,
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: text.placeholder,
    backgroundColor: border.default,
  },
  badgeText: { fontSize: 12, color: text.title },
});

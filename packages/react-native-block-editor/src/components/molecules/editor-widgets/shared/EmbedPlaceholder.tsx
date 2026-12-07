import { isString } from 'es-toolkit';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import InformationLineSvg from "../../../../assets/svgs/icons/system/information_line.svg";
import { AppIcon } from "../../../atoms/ui/AppIcon";
import { Typography } from "../../../atoms/ui/Typography";
import type { RichTextNode } from "../../editor/types";
import { colors, sizes } from "../../../../themes/appTheme";
import { brand } from "../../../../themes/designTheme";

interface EmbedPlaceholderProps {
  node: RichTextNode;
}

interface EmbedPlaceholderCopy {
  description: string;
  title: string;
}

const PLACEHOLDER_COPY: Record<string, EmbedPlaceholderCopy> = {
  'cta-button': {
    description: 'Call-to-action button',
    title: 'CTA button',
  },
  'event-media': {
    description: 'Event media gallery',
    title: 'Event media',
  },
  'event-merchandise-banner': {
    description: 'Event merchandise banner',
    title: 'Event merchandise',
  },
  'media-carousel': {
    description: 'Media carousel',
    title: 'Media carousel',
  },
  'merchandise-all': {
    description: 'All event merchandise',
    title: 'All merchandise',
  },
  'post-product-variant-list': {
    description: 'Product variant list',
    title: 'Product variants',
  },
  'product-carousel': {
    description: 'Product carousel',
    title: 'Product carousel',
  },
  'promotional-banner': {
    description: 'Promotional banner',
    title: 'Promotion banner',
  },
  'share-and-earn': {
    description: 'Share and earn action',
    title: 'Share and earn',
  },
  'show-product-banner': {
    description: 'Product banner',
    title: 'Product banner',
  },
  'tabs-container': {
    description: 'Tabbed content container',
    title: 'Tabs',
  },
  'ticket-all': {
    description: 'All event tickets',
    title: 'All tickets',
  },
};

function getPlaceholderCopy(node: RichTextNode): EmbedPlaceholderCopy {
  const type = isString(node.type) ? node.type.toLowerCase() : '';
  const knownCopy = PLACEHOLDER_COPY[type];

  if (knownCopy) {
    return knownCopy;
  }

  const title = type
    ? type
        .split('-')
        .filter(Boolean)
        .map(word => word[0]?.toUpperCase() + word.slice(1))
        .join(' ')
    : 'Embedded element';

  return {
    description: 'Web content element',
    title,
  };
}

export function EmbedPlaceholder({ node }: EmbedPlaceholderProps) {
  const copy = getPlaceholderCopy(node);

  return (
    <View style={styles.card} testID="editor-embed-placeholder">
      <View style={styles.header}>
        <View style={styles.iconContainer}>
          <AppIcon Icon={InformationLineSvg} color={brand.primary} size="md" />
        </View>
        <View style={styles.heading}>
          <Typography color={colors.shades[900]} variant="body2" weight={700}>
            {copy.title}
          </Typography>
          <Typography color={colors.shades[600]} variant="body4">
            {copy.description}
          </Typography>
        </View>
        <View style={styles.badge}>
          <Typography color={brand.primary} variant="body4" weight={700}>
            Preview
          </Typography>
        </View>
      </View>

      <View style={styles.preview}>
        <View style={styles.previewLineLong} />
        <View style={styles.previewLineShort} />
        <View style={styles.previewAction} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderWidth: 1,
    borderColor: colors.shades[200],
    borderRadius: 12,
    backgroundColor: colors.white.a100,
    padding: sizes.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sizes.sm,
  },
  iconContainer: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: brand.primary + '14',
  },
  heading: {
    flex: 1,
    gap: 2,
  },
  badge: {
    borderRadius: 999,
    backgroundColor: brand.primary + '14',
    paddingHorizontal: sizes.xs,
    paddingVertical: 3,
  },
  preview: {
    gap: sizes.xs,
    marginTop: sizes.sm,
    borderTopWidth: 1,
    borderTopColor: colors.shades[100],
    paddingTop: sizes.sm,
  },
  previewLineLong: {
    width: '78%',
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.shades[200],
  },
  previewLineShort: {
    width: '48%',
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.shades[100],
  },
  previewAction: {
    alignSelf: 'flex-end',
    width: 84,
    height: 24,
    borderRadius: 6,
    backgroundColor: brand.primary + '28',
  },
});

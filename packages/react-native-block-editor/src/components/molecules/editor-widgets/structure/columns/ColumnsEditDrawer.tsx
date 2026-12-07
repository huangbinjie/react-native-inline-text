/**
 * Columns layout picker shown from the columns widget menu.
 * @author 黄斌杰
 * @date 2026-11-11
 * @description Keeps the widget-owned drawer independent from the editor
 *              Registry, following EventInfoEditDrawer's session pattern.
 */
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { Typography } from "../../../../atoms/ui/Typography";
import { FlatListDrawer } from "../../../app-drawer/FlatListDrawer";
import { colors, sizes } from "../../../../../themes/appTheme";

export interface ColumnsEditSession {
  update(templateColumns: string, columnCount: number): void;
}

const LAYOUT_PRESETS = [
  {
    columnCount: 2,
    key: '2-equal',
    ratioLabel: '1 : 1',
    ratios: [1, 1],
    templateColumns: '1fr 1fr',
  },
  {
    columnCount: 2,
    key: '2-25-75',
    ratioLabel: '1 : 3',
    ratios: [1, 3],
    templateColumns: '1fr 3fr',
  },
  {
    columnCount: 2,
    key: '2-75-25',
    ratioLabel: '3 : 1',
    ratios: [3, 1],
    templateColumns: '3fr 1fr',
  },
  {
    columnCount: 3,
    key: '3-equal',
    ratioLabel: '1 : 1 : 1',
    ratios: [1, 1, 1],
    templateColumns: '1fr 1fr 1fr',
  },
  {
    columnCount: 3,
    key: '3-25-50-25',
    ratioLabel: '1 : 2 : 1',
    ratios: [1, 2, 1],
    templateColumns: '1fr 2fr 1fr',
  },
  {
    columnCount: 4,
    key: '4-equal',
    ratioLabel: '1 : 1 : 1 : 1',
    ratios: [1, 1, 1, 1],
    templateColumns: '1fr 1fr 1fr 1fr',
  },
] as const;

interface ColumnsEditDrawerProps {
  visible: boolean;
  onClose: () => void;
  session: ColumnsEditSession;
}

export function ColumnsEditDrawer({
  visible,
  onClose,
  session,
}: ColumnsEditDrawerProps) {
  const { t } = useTranslation();

  return (
    <FlatListDrawer
      visible={visible}
      onClose={onClose}
      title={t('event:EditColumns')}
      height="90%"
      destroyOnClose
      data={LAYOUT_PRESETS}
      keyExtractor={item => item.key}
      contentContainerStyle={{ gap: sizes.sm }}
      renderItem={({ item }) => (
        <AppPressable
          accessibilityRole="button"
          accessibilityLabel={`${item.columnCount} columns`}
          onPress={() => {
            session.update(item.templateColumns, item.columnCount);
            onClose();
          }}
          style={styles.option}
        >
          <RatioPreview ratios={item.ratios} />
          <View style={styles.copy}>
            <Typography variant="body2" weight={600}>
              {item.columnCount} columns
            </Typography>
            <Typography variant="body4" color={colors.shades[600]}>
              {item.ratioLabel}
            </Typography>
          </View>
        </AppPressable>
      )}
    />
  );
}

function RatioPreview({ ratios }: { ratios: readonly number[] }) {
  return (
    <View
      style={styles.icon}
      accessibilityLabel={`Ratio ${ratios.join(' to ')}`}
    >
      <View style={styles.preview}>
        {ratios.map((ratio, index) => (
          <View
            key={`${ratio}-${index}`}
            style={[styles.previewBar, { flex: ratio }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = {
  option: {
    alignItems: 'center' as const,
    backgroundColor: colors.shades[100],
    borderRadius: 12,
    flexDirection: 'row' as const,
    gap: sizes.md,
    padding: sizes.md,
  },
  icon: {
    alignItems: 'center' as const,
    backgroundColor: colors.white.a100,
    borderRadius: 12,
    height: 44,
    justifyContent: 'center' as const,
    width: 44,
  },
  preview: {
    alignItems: 'stretch' as const,
    flexDirection: 'row' as const,
    gap: 2,
    height: 28,
    width: 28,
  },
  previewBar: {
    backgroundColor: colors.shades[900],
    borderRadius: 2,
    minWidth: 3,
  },
  copy: { flex: 1, gap: 2 },
};

/**
 * @author 黄斌杰
 * @date 2026-11-13
 * @description Format's font picker page (Figma 16236:19518).
 */
import type { TextStyle } from 'react-native';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import LeftLineSvg from "../../../../assets/svgs/icons/arrow/left_line.svg";
import { AppIcon } from "../../../atoms/ui/AppIcon";
import { AppPressable } from "../../../atoms/ui/AppPressable";
import { Typography } from "../../../atoms/ui/Typography";
import { colors } from "../../../../themes/appTheme";

import { styles } from './typographyDrawerStyles';

const FONT_ROWS = [
  ['system', 'Roboto Mono', 'Montserrat', 'Greycliff CF'],
  ['Nunito Sans', 'Nunito', 'Prata', 'Dosis'],
  ['Replica Mono LL', 'Josefin Sans', 'Didonesque Roman'],
  ['Fraunces', 'Alegreya Sans SC'],
] as const;

function getPreviewWeight(family?: string) {
  return family === 'Greycliff CF' ? 700 : 400;
}

export function fontPreviewRequests(
  showFonts: boolean,
  activeFamily: string | null,
  defaultFamily?: string,
) {
  const families = showFonts ? FONT_ROWS.flat() : [activeFamily];
  return families.map(family => {
    const previewFamily =
      family === 'system' ? defaultFamily : (family ?? undefined);
    return { family: previewFamily, weight: getPreviewWeight(previewFamily) };
  });
}

export function EditorFontOptions({
  activeFamily,
  defaultFamily,
  onBack,
  onSelect,
  resolveFont,
}: {
  activeFamily: string | null;
  defaultFamily?: string;
  onBack: () => void;
  onSelect: (family: string) => void;
  resolveFont: (
    family: string | undefined,
    style?: Pick<TextStyle, 'fontWeight'>,
  ) => string | undefined;
}) {
  const pullDown = usePanGesture({
    activeOffsetY: 12,
    onDeactivate: event => {
      if (!event.canceled && event.translationY >= 28) scheduleOnRN(onBack);
    },
  });

  return (
    <>
      <GestureDetector gesture={pullDown}>
        <View collapsable={false} style={styles.fontsPullerTarget}>
          <View style={styles.puller} />
        </View>
      </GestureDetector>
      <View style={styles.fontsHeader}>
        <AppPressable
          accessibilityLabel="Back to Format"
          accessibilityRole="button"
          onPress={onBack}
          style={styles.fontsBack}
        >
          <AppIcon Icon={LeftLineSvg} size={16} />
          <Typography style={{ fontSize: 15 }}>Format</Typography>
        </AppPressable>
        <Typography style={{ fontSize: 15 }} weight={700}>
          Fonts
        </Typography>
      </View>
      <View style={styles.rows}>
        {FONT_ROWS.map(row => (
          <View key={row[0]} style={styles.actionRow}>
            {row.map(family => {
              const previewFamily =
                family === 'system' ? defaultFamily : family;
              const weight = getPreviewWeight(previewFamily);
              const selected = activeFamily === family;
              const label = family === 'system' ? 'Default' : family;
              return (
                <AppPressable
                  key={family}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  onPress={() => onSelect(family)}
                  style={[
                    styles.actionTile,
                    selected && styles.actionTileActive,
                  ]}
                >
                  <Typography
                    color={colors.shades[900]}
                    style={{
                      fontFamily: resolveFont(previewFamily, {
                        fontWeight: weight === 700 ? '700' : '400',
                      }),
                      fontSize: 18,
                    }}
                    weight={weight}
                  >
                    Aa
                  </Typography>
                  <Typography
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    numberOfLines={1}
                    style={styles.fontLabel}
                  >
                    {label}
                  </Typography>
                </AppPressable>
              );
            })}
          </View>
        ))}
      </View>
    </>
  );
}

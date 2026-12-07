/**
 * @author zhengzhu
 * @date 2026-10-22
 * @description 通用分组色块，只负责 Palette 的 Section/选中态/颜色选择。
 * Web reference（仅分组/预设值）: packages/color-picker/src/components/ColorPicker.tsx:80-119。
 * Tabs 与 Custom Panel/Hue/Hex 统一由 ColorPickerContent 持有，无二级面板或原生吸管。
 */
import { StyleSheet, View } from 'react-native';
import ColorPicker, { Swatches, colorKit } from 'reanimated-color-picker';

import { AppDivider } from "../atoms/ui/AppDivider";
import { Section } from "./Section";
import { COLOR_PICKER_GRID } from "../../constants/colorPicker";
import { colors, sizes } from "../../themes/appTheme";

import { isValidHexColor, normalizeHexInput } from './colorPickerValue';

export interface ColorPickerPresetGroup {
  name: string;
  /** null 为同组内的竖向分隔，不拆成新的 Section。 */
  colors: readonly (string | null)[];
}
export interface ColorPickerPresetsProps {
  color: string;
  onSelectColor: (color: string) => void;
  presetColors: ColorPickerPresetGroup[];
  /** 由常驻内容宿主按实际可用宽度计算；0 表示尚未测量，不绘制色块。 */
  swatchSize: number;
}

export function ColorPickerPresets({
  color,
  onSelectColor,
  presetColors,
  swatchSize,
  ...restProps
}: ColorPickerPresetsProps) {
  const gridSwatch = { width: swatchSize, height: swatchSize };
  const normalizedColor = normalizeHexInput(color);
  const pickerValue =
    normalizedColor && isValidHexColor(color) ? normalizedColor : '#FFFFFF';
  return (
    <View testID="color-picker-presets" style={styles.container} {...restProps}>
      <ColorPicker
        value={pickerValue}
        onCompleteJS={({ hex }) => onSelectColor(hex.toUpperCase())}
        style={styles.container}
      >
        {presetColors
          .filter(group => group.colors.some(Boolean))
          .map((group, index) => (
            <View key={group.name} style={styles.presetGroup}>
              {index > 0 ? <AppDivider /> : null}
              <Section
                title={group.name.toUpperCase()}
                contentGap={10}
                titleProps={{ weight: 600, style: styles.presetHeading }}
              >
                <View style={styles.presetGrid}>
                  {swatchSize > 0 &&
                    group.colors.map((value, colorIndex) =>
                      value === null ? (
                        <View
                          key={`separator-${colorIndex}`}
                          testID="color-group-separator"
                          style={[styles.separatorCell, gridSwatch]}
                        >
                          <View style={styles.groupSeparator} />
                        </View>
                      ) : (
                        <Swatches
                          key={`${value}-${colorIndex}`}
                          colors={[value]}
                          style={[styles.singleSwatch, gridSwatch]}
                          swatchStyle={[
                            styles.presetSwatch,
                            gridSwatch,
                            colorKit.areColorsEqual(pickerValue, value) &&
                              styles.presetSelected,
                          ]}
                        />
                      ),
                    )}
                </View>
              </Section>
            </View>
          ))}
      </ColorPicker>
    </View>
  );
}

const styles = StyleSheet.create({
  presetGroup: { gap: 12 },
  presetHeading: { fontSize: 12, lineHeight: 16 / 12 },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: COLOR_PICKER_GRID.GAP,
  },
  separatorCell: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupSeparator: {
    width: 1,
    height: 16,
    backgroundColor: colors.shades[200],
  },
  // 锁定单色容器，避免 Swatches 内建的布局与 margin 导致色块错位。
  singleSwatch: {
    flexShrink: 0,
    marginTop: 0,
    gap: 0,
    justifyContent: 'flex-start',
  },
  presetSwatch: {
    marginHorizontal: 0,
    marginBottom: 0,
    shadowOpacity: 0,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.shades[100],
  },
  presetSelected: { borderColor: colors.shades[900] },
  // 不限制为旧 popup 的322px；尺寸由常驻内容宿主提供，旋转/分屏可自动更新。
  container: { width: '100%', gap: sizes.md },
});

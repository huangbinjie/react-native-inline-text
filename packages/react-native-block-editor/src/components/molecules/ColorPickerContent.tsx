/**
 * @author zhengzhu
 * @date 2026-10-24
 * @description 通用颜色抽屉内容：Palette/Custom tabs；Brand 与 Preset 同组；六位 Hex + Copy。
 * Brand 色组经 `brandColors` prop 注入（宿主 ColorPickerDrawer 从 merchant-settings
 * shopConfig 派生，见 hooks/merchant/useBrandColors.ts；对齐 web useBrandColors），
 * 本组件只承载分组渲染：空数组即不渲染 Brand 组。
 * Custom 使用官方 Panel1 示例的 HueSlider（25px/circle/不启用 adaptSpectrum），
 * 色条始终完整彩虹，不被上方面板的饱和度和明度变暗或变灰。
 * Official reference: https://alabsi91.github.io/reanimated-color-picker/examples-all/index.md#panel1
 * Hex 行参考 web packages/color-picker/src/components/EditableInputHex.tsx:94-190。
 * 保存、取消及最近色持久化由宿主处理；不包含 popup 或原生吸管。
 */
import { useMemoizedFn } from 'ahooks';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Keyboard,
  type StyleProp,
  StyleSheet,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import ColorPicker, {
  HueSlider,
  Panel1,
  type RenderThumbProps,
  colorKit,
  useColorPickerContext,
} from 'reanimated-color-picker';

import { AppTextInput } from "../atoms/ui/AppTextInput";
import { Typography } from "../atoms/ui/Typography";
import { TabPane, Tabs } from "../atoms/ui/tabs/index";
import {
  COLOR_PICKER_GRID,
  COLOR_PICKER_MODE,
  COLOR_PICKER_PALETTE,
  COLOR_PICKER_PRESETS,
  type ColorPickerMode,
} from "../../constants/colorPicker";
import { useResponsiveState } from "../../hooks/device/useResponsiveState";
import { colors, sizes } from "../../themes/appTheme";
import { radius } from "../../themes/designTheme";

import { ColorPickerPresets } from './ColorPickerPresets';
import { CopyButton } from './CopyButton';
import {
  isValidHexColor,
  normalizeHexInput,
  toHexColorDraft,
} from './colorPickerValue';

const PANEL_MODE_OPTIONS = [
  { label: 'Palette', value: COLOR_PICKER_MODE.PALETTE },
  { label: 'Custom', value: COLOR_PICKER_MODE.CUSTOM },
] as const;

export interface ColorPickerContentProps extends ViewProps {
  color: string;
  onChangeColor: (color: string) => void;
  recentColors?: string[];
  mode: ColorPickerMode;
  onChangeMode: (mode: ColorPickerMode) => void;
  onSelectColor: (color: string) => void;
  /**
   * Brand 色组（merchant-settings shopConfig 派生，宿主抽屉经 useBrandColors 注入）。
   * 对齐 web useBrandColors：空数组 = 未认证/无数据 → 不渲染 Brand 组，
   * 组标题只剩 Preset colors 且无分隔符（web BrandAndPresetColors 的 isBrandColorsEmpty 分支）。
   */
  brandColors?: string[];
}

export const ColorPickerContent = ({
  color,
  onChangeColor,
  recentColors = [],
  mode,
  onChangeMode,
  onSelectColor,
  brandColors = [],
  style,
  onLayout,
  ...restProps
}: ColorPickerContentProps) => {
  const { t } = useTranslation();
  const { isWideLayout } = useResponsiveState();
  // 宽度由不随 Palette/Custom 切换卸载的宿主持有，避免回到 Palette 时
  // 先用默认 32pt 排一帧、再等 onLayout 重排；选色/切换只复用已算好的尺寸。
  const [contentWidth, setContentWidth] = useState(0);
  const swatchSize = useMemo(() => {
    const { GAP, MIN_SWATCH_SIZE, PHONE_COLUMNS } = COLOR_PICKER_GRID;
    if (contentWidth <= 0) return 0;
    const columns = isWideLayout
      ? Math.max(1, Math.floor((contentWidth + GAP) / (MIN_SWATCH_SIZE + GAP)))
      : PHONE_COLUMNS;
    return Math.max(1, (contentWidth - GAP * (columns - 1)) / columns);
  }, [contentWidth, isWideLayout]);
  const normalizedColor = normalizeHexInput(color);
  const validColor = isValidHexColor(color);
  // value 只由 Hex 手输/重新进入 Custom 定位，不回灌拖动产生的 Hex。
  // Panel1 只更新 S/V、HueSlider 只更新 H；拖动始终沿用库内部 HSV，
  // 避免 RGB→HSV 丢失黑/白/灰的 H/S 或异步旧帧重置另一控件坐标。
  const [pickerInput, setPickerInput] = useState(
    validColor ? normalizedColor : '#000000',
  );
  const handlePickerChange = useMemoizedFn(({ hex }: { hex: string }) =>
    onChangeColor(normalizeHexInput(hex)),
  );
  const handleHexChange = useMemoizedFn((value: string) => {
    const draft = toHexColorDraft(value);
    if (isValidHexColor(draft)) setPickerInput(normalizeHexInput(draft));
    onChangeColor(draft);
  });
  // Brand 组对齐 web useBrandColors + BrandAndPresetColors：有品牌色才成组
  // （`Brand | Preset colors` 标题 + 组内分隔符），无则只剩 Preset colors。
  const isBrandColorsEmpty = brandColors.length === 0;
  const groups = [
    {
      name: isBrandColorsEmpty
        ? t('event:PresetColors')
        : `${t('Brand')} | ${t('event:PresetColors')}`,
      colors: isBrandColorsEmpty
        ? COLOR_PICKER_PRESETS
        : [...brandColors, null, ...COLOR_PICKER_PRESETS],
    },
    { name: t('event:RecentUsed'), colors: recentColors },
    { name: t('event:ColorPalette'), colors: COLOR_PICKER_PALETTE },
  ];

  return (
    <View
      testID="color-picker-content"
      style={[styles.container, style]}
      onLayout={event => {
        const width = event.nativeEvent.layout.width;
        // 高度变化也会触发 onLayout；同宽不更新，隐藏/转场的零宽不覆盖有效测量。
        if (width > 0 && width !== contentWidth) setContentWidth(width);
        onLayout?.(event);
      }}
      {...restProps}
    >
      <Tabs
        variant="segmented"
        activeKey={mode}
        onChange={key => {
          Keyboard.dismiss();
          if (validColor) setPickerInput(normalizedColor);
          onChangeMode(key);
        }}
      >
        {PANEL_MODE_OPTIONS.map(option => (
          <TabPane
            key={option.value}
            flex={1}
            label={option.label}
            tabKey={option.value}
          />
        ))}
      </Tabs>
      {mode === COLOR_PICKER_MODE.PALETTE ? (
        <ColorPickerPresets
          color={color}
          onSelectColor={onSelectColor}
          presetColors={groups}
          swatchSize={swatchSize}
        />
      ) : (
        <>
          <ColorPicker
            value={pickerInput}
            onChangeJS={handlePickerChange}
            onCompleteJS={handlePickerChange}
            sliderThickness={25}
            thumbSize={24}
            thumbShape="circle"
            boundedThumb
            style={styles.picker}
          >
            <Panel1 style={styles.panel} />
            {/* 官方 Panel1 demo 未开启 adaptSpectrum；显式 false 防止上方面板污染色条底色。 */}
            <HueSlider
              adaptSpectrum={false}
              renderThumb={HueSliderThumb}
              style={styles.slider}
            />
          </ColorPicker>
          <View style={styles.hexRow}>
            <View style={styles.hexLabel}>
              <Typography style={styles.hexLabelText}>{t('Hex')}</Typography>
            </View>
            <View style={styles.hexInput}>
              <AppTextInput
                accessibilityLabel={t('Hex')}
                value={normalizedColor.replace(/^#/, '')}
                leftSlot={
                  <View style={styles.hexPrefix} pointerEvents="none">
                    <View
                      testID="color-picker-hex-preview"
                      style={[
                        styles.hexPreview,
                        {
                          backgroundColor: validColor
                            ? normalizedColor
                            : colors.transparent,
                        },
                      ]}
                    />
                    <Typography color={colors.shades[400]}>#</Typography>
                  </View>
                }
                onChangeText={handleHexChange}
                autoCorrect={false}
                autoCapitalize="characters"
                maxLength={6}
                placeholder="RRGGBB"
                dense
                style={styles.hexTextInput}
                outlineStyle={styles.hexOutline}
                error={Boolean(color) && !validColor}
              />
            </View>
            <View style={styles.hexCopy}>
              <CopyButton
                text={normalizedColor}
                disabled={!validColor}
                size="xs"
                iconColor={colors.shades[900]}
              />
            </View>
          </View>
        </>
      )}
    </View>
  );
};

// 库的 adaptSpectrum=false 只隔离色条底色/对比描边，默认实心圆点仍跟随最终 HSV。
// 直接读取 UI 线程的 H（不能从选中色 Hex 反推，黑/白/灰会丢失 H），
// 固定 S/V=100，让圆点始终表示 Panel1 右上角的纯色相；不回写任何通道。
const HueSliderThumb = ({
  positionStyle,
  width,
  height,
  adaptiveColor,
}: RenderThumbProps) => {
  const { hueValue } = useColorPickerContext();
  const hueStyle = useAnimatedStyle(() => ({
    backgroundColor: colorKit.runOnUI().HEX({
      h: hueValue.value,
      s: 100,
      v: 100,
    }),
    borderColor: adaptiveColor.value,
  }));

  return (
    <Animated.View
      // 库声明为 View/Image/Text 的样式联合，实际传入的仅为 View 定位和 transform。
      style={[positionStyle as StyleProp<ViewStyle>, { width, height }]}
      pointerEvents="none"
    >
      <Animated.View
        testID="color-picker-hue-thumb"
        style={[styles.hueThumb, { borderRadius: width / 2 }, hueStyle]}
      />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: { width: '100%', gap: sizes.md },
  picker: { width: '100%' },
  panel: { width: '100%', borderRadius: sizes.sm },
  slider: { width: '100%', marginTop: sizes.md, borderRadius: 20 },
  hueThumb: {
    width: '100%',
    height: '100%',
    borderWidth: 1,
    shadowColor: colors.shades[900],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.shades[200],
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  hexLabel: {
    width: 60,
    alignSelf: 'stretch',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRightWidth: 1,
    borderColor: colors.shades[200],
  },
  hexLabelText: { fontSize: 14 },
  hexInput: { flex: 1, minWidth: 0 },
  hexPrefix: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sizes.sm,
  },
  hexPreview: {
    width: 20,
    height: 20,
    flexShrink: 0,
    borderRadius: sizes.xs,
    borderWidth: 1,
    borderColor: colors.shades[200],
  },
  hexTextInput: {
    height: 44,
    fontSize: 14,
    backgroundColor: colors.white.a100,
  },
  hexOutline: { borderWidth: 0 },
  hexCopy: {
    width: 44,
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    borderLeftWidth: 1,
    borderColor: colors.shades[200],
  },
});

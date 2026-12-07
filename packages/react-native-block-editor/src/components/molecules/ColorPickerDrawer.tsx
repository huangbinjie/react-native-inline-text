/**
 * @author zhengzhu
 * @date 2026-10-15
 * @description ColorPickerDrawer — 从编辑器既有色板上提的通用颜色选择抽屉。
 * RTE 与卡片颜色按钮统一使用本抽屉，不再保留 popup 或编辑器专用面板。
 * ## 文件组织
 * - ColorPickerContent：唯一的 Palette/Custom tabs、分组色块与官方 HueSlider，所有入口共用。
 * - colorPickerValue：六位 RGB 归一化、输入清洗与校验。
 * - 本文件仅保留抽屉壳、Remove/Save 与提交语义。
 *
 * 结构（从上到下）：
 *   1. Palette/Custom tabs（默认 Palette）
 *   2. Palette：Brand + Preset 同组、Recent（非空时）、标准色板
 *      Brand 色来自 merchant-settings shopConfig（hooks/merchant/useBrandColors，
 *      对齐 web useBrandColors：仅认证商家成组，未配置回落 #110921/#F1BBFF）
 *   3. Custom：Panel1 饱和度+亮度 + HueSlider 色相、Hex 手输与即时校验
 *
 * 使用 reanimated-color-picker 实现交互式拾色器，平铺在抽屉内，
 * 无需额外弹窗。用户拖拽面板或滑块时实时预览，松手后定色。
 *
 * 键盘避让：用 `KeyboardAwareScrollView` 包裹内容，键盘弹起时挤压内容滚动。
 * 沿用宿主抽屉高度；COLOR PALETTE 在 iPhone 固定9列正方形，iPad 按可用宽度增加列数。
 * Palette 点选立即应用；只有 Custom 显示 Save。
 *
 * Remove color：仅当当前文本已有颜色（`existingColor !== null`）且 `onRemove`
 * 传入时才显示 —— 与 link 抽屉「Remove Link 仅在编辑已有链接时出现」一致。
 *
 * 文案为内部英文常量，不做 i18n（与 EditorLinkDrawer 一致）。
 *
 * 手势兼容：Custom 模式关闭抽屉 pull-to-close，避免 Panel1/HueSlider 的下滑
 * 被祖先抽屉手势抢走；保留关闭按钮、键盘避让和内容滚动，Palette 恢复下拉关闭。
 */
import React, { useCallback, useState } from 'react';
import { StyleSheet } from 'react-native';

import { AppButton } from "../atoms/ui/AppButton";
import { AppDrawer } from "./app-drawer/AppDrawer";
import { FooterButtons } from "./footer/FooterButtons";
import { AppKeyboardAwareScrollView } from "./keyboard-accessories/AppKeyboardAwareScrollView";
import {
  COLOR_PICKER_MODE,
  type ColorPickerMode,
} from "../../constants/colorPicker";
import { useBrandColors } from "../../hooks/merchant/useBrandColors";
import { sizes } from "../../themes/appTheme";

import { ColorPickerContent } from './ColorPickerContent';
import { isValidHexColor, normalizeHexInput } from './colorPickerValue';

const TEXT_TITLE = 'Text color';
const TEXT_REMOVE = 'Remove color';
const TEXT_SAVE = 'Save';

export interface ColorPickerDrawerProps {
  /** 调用方覆盖颜色用途标题；编辑器保留原 Text color 文案。 */
  title?: string;
  /** 当前编辑颜色（用户输入中的 hex 字符串，可能未规范、可能为空）。 */
  color: string;
  /** 当前选中文本已设过的有效 hex 颜色；`null` 表示「无颜色」（remove 不显示）。 */
  existingColor: string | null;
  onChangeColor: (color: string) => void;
  onClose: () => void;
  /** 仅在已有颜色时由调用方传入（传 `undefined` = 不显示 Remove）。 */
  onRemove?: () => void;
  onSubmit: (color: string) => void;
  /** 已持久化的最近使用颜色列表，按最近在前排序。 */
  recentColors: string[];
  visible: boolean;
}

export function ColorPickerDrawer({
  color,
  existingColor,
  onChangeColor,
  onClose,
  onRemove,
  onSubmit,
  recentColors,
  visible,
  title = TEXT_TITLE,
  ...restProps
}: ColorPickerDrawerProps) {
  const [mode, setMode] = useState<ColorPickerMode>(COLOR_PICKER_MODE.PALETTE);
  // Brand 色组：merchant-settings（GET /app-terminal/v1/merchant-settings）shopConfig 派生，
  // 对齐 web useBrandColors（登录用户 brandColor/brandBgColor + 认证商家门控）。
  // 本抽屉是 RTE 文字颜色与卡片颜色按钮的唯一共用入口，在此接线一次即覆盖所有
  // 消费方（EditorColorDrawer 位于编辑器内核，业务隔离红线禁止其读取业务数据，
  // 逐调用方注 prop 需把品牌色穿透整个编辑器栈——两害相权，收口在共用入口）。
  const brandColors = useBrandColors();
  const [wasVisible, setWasVisible] = useState(visible);
  // 每次重开回到 Palette；使用受条件保护的 render 调整，不在 effect 内同步状态。
  if (wasVisible !== visible) {
    setWasVisible(visible);
    if (visible) setMode(COLOR_PICKER_MODE.PALETTE);
  }
  const normalizedColor = normalizeHexInput(color);
  const submitDisabled = !isValidHexColor(color) || !normalizedColor;
  const canRemove = onRemove !== undefined && existingColor !== null;

  const handleSubmit = useCallback(() => {
    if (submitDisabled) {
      return;
    }

    onSubmit(normalizedColor);
  }, [normalizedColor, onSubmit, submitDisabled]);

  let footer: React.ReactNode;
  if (mode === COLOR_PICKER_MODE.CUSTOM) {
    footer = (
      <FooterButtons
        secondaryText={canRemove ? TEXT_REMOVE : undefined}
        onSecondaryPress={canRemove ? onRemove : undefined}
        disabled={submitDisabled}
        onPress={handleSubmit}
      >
        {TEXT_SAVE}
      </FooterButtons>
    );
  } else if (canRemove) {
    footer = (
      <AppButton variant="outlined" onPress={onRemove}>
        {TEXT_REMOVE}
      </AppButton>
    );
  }

  return (
    <AppDrawer
      visible={visible}
      onClose={onClose}
      title={title}
      {...restProps}
      height="85%"
      pullToClose={mode !== COLOR_PICKER_MODE.CUSTOM}
      footer={footer}
      footerBorder={Boolean(footer)}
      container={AppKeyboardAwareScrollView}
      containerProps={{
        contentContainerStyle: styles.content,
      }}
    >
      <ColorPickerContent
        mode={mode}
        onChangeMode={setMode}
        onSelectColor={value => {
          if (isValidHexColor(value)) onSubmit(normalizeHexInput(value));
        }}
        color={color}
        onChangeColor={onChangeColor}
        recentColors={recentColors}
        brandColors={brandColors}
      />
    </AppDrawer>
  );
}

const styles = StyleSheet.create({
  content: { gap: sizes.xl },
});

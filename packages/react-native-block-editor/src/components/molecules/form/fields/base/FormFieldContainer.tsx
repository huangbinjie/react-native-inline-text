import React, { useCallback, useRef, useState } from 'react';
import type {
  LayoutChangeEvent,
  StyleProp,
  ViewInstance,
  ViewProps,
  ViewStyle,
} from 'react-native';
import { StyleSheet, View } from 'react-native';

import { Row } from "../../../../atoms/layout/index";
import { Typography } from "../../../../atoms/ui/Typography";
import { useFormFieldVisible } from "../../../../../hooks/form/formFieldVisible";
import type { FieldRef } from "../../../../../hooks/form/useFormInstance";
import { useFormInstance } from "../../../../../hooks/form/useFormInstance";
import { colors, sizes } from "../../../../../themes/appTheme";

import { useFieldRef } from './useFieldRef';

interface FormFieldContainerProps extends ViewProps {
  /** 字段名（对应表单 field name） */
  name: string;
  /** 是否有错误 */
  hasError?: boolean;
  /** 错误消息 */
  errorMessage?: string;
  /** 错误占位文本（保持布局高度稳定） */
  errorPlaceholder?: string;
  /** 无错误时在同一个底部行显示的说明 */
  helperText?: string;
  /**
   * 隐藏内建错误行：`hasError` 仍驱动输入框红框，但不在字段内渲染错误文案。
   *
   * 用于「错误文案要渲染在字段之外」的场景（`FormFieldInlineError` 的设立初衷）：
   * 消费方自行订阅 field meta，把文案放到指定位置，避免同一错误渲染两次。
   *
   * ⚠️ 这是「覆盖表单项错误样式」的逃生口，**默认不要用**（表单项自带的错误行 = 输入框正下方
   * 2pt，是全仓统一口径）。现存消费方只有买家侧「Customize price」抽屉
   * （`organisms/event/tickets/ChooseAmountDrawer.tsx`；design `16415:3303` 的错误行贴输入框左缘）。
   * 反例（已被否掉）：Allow custom price 抽屉曾用它 + 在字段组之下另起整行，导致错误离输入框
   * 12pt、脱离所属字段、间距偏大。
   */
  hideErrorSlot?: boolean;
  /** 输入预处理（每次按键）：去非数字、去前缀等 */
  inputBefore?: FieldRef['inputBefore'];
  /** 提交后转换（如手机号转 E.164） */
  submitAfter?: FieldRef['submitAfter'];
  /** 快照归一化（mount 时）：确保 dirty 比较类型一致 */
  snapshotNormalize?: FieldRef['snapshotNormalize'];
  children: React.ReactNode;
  /** 容器样式 */
  style?: StyleProp<ViewStyle>;
  /** 子 View 的 onLayout 回调 */
  onLayout?: (e: LayoutChangeEvent) => void;
  /** 底部行右侧插槽，与错误提示共用一行；容器不处理插槽的具体逻辑 */
  bottomRightSlot?: React.ReactNode;
  /** 底部提示与插槽的排列：默认两端对齐，也可紧邻左对齐。 */
  bottomRowAlignment?: 'between' | 'start';
}

/**
 * 表单字段容器 — 所有表单字段（标准 + 自定义业务）的统一注册 + 展示层。
 *
 * 统一提供：
 * - 定位（locateSelf）：把自身节点交付给 Form，由 Form 测量内容坐标并滚动到**可见区域**
 *   垂直居中（坐标测量全在 `functional/formScrollIntoView.ts`；本组件不做任何换算）
 * - 转换（inputBefore/submitAfter/snapshotNormalize）：注册到 FieldRef
 * - 错误展示：统一的错误 Typography
 *
 * 标准字段（TextFieldForm 等）通过 useFormField 处理验证，用此容器包裹处理注册+展示。
 * 自定义业务字段（如 ProductMediaForm）用此容器包裹即可获得全部能力。
 */
export function FormFieldContainer({
  name,
  hasError,
  errorMessage,
  errorPlaceholder,
  helperText,
  hideErrorSlot,
  inputBefore,
  submitAfter,
  snapshotNormalize,
  children,
  style,
  onLayout,
  bottomRightSlot,
  bottomRowAlignment = 'between',
  ...restProps
}: FormFieldContainerProps) {
  const visible = useFormFieldVisible();
  const viewRef = useRef<ViewInstance>(null);
  // 高度记录：useState + React bailout。onLayout 高度不变时 setState 相同值，
  // React 经 Object.is 比较跳过 re-render（bailout），等效消除无效渲染。
  const [measuredHeight, setMeasuredHeight] = useState(0);
  const formInstance = useFormInstance();

  // locateSelf: 把自身节点交付给 Form，由 Form 测量并滚动到可见区域垂直居中
  // ⚠️ 这里只交付节点、不做任何坐标测量：内容坐标（measureLayout）与窗口坐标（逃生口）
  // 的换算、可见高度（视口 ∩ 键盘上沿）都在 `functional/formScrollIntoView.ts` 内完成 ——
  // 曾因在本处用 measureInWindow 自报窗口矩形、再由 Form 用「偏移镜像 + 窗口 y」换算，
  // 导致「首次定位把错误字段滚出可见区域」（镜像与原生测量是两个不同时刻的采样，且窗口 y
  // 还含滚动容器自身的 header 偏移）
  const locateSelf = useCallback(() => {
    formInstance.scrollNodeToScreenCenter(viewRef.current);
  }, [formInstance]);

  // 统一注册 FieldRef：定位 + 转换（始终注册，不受可见性影响）
  useFieldRef({
    name,
    inputBefore,
    submitAfter,
    snapshotNormalize,
    locateSelf,
  });

  // 不可见时：返回高度保留占位（FieldRef 保持注册，children 不渲染）
  if (!visible) {
    return (
      <View
        ref={viewRef}
        style={measuredHeight ? { minHeight: measuredHeight } : undefined}
      />
    );
  }

  // 错误文案可独立关闭，不影响上层注入的底部右侧插槽。
  const showErrorSlot =
    (hasError || (!helperText && errorPlaceholder)) && !hideErrorSlot;

  return (
    <View ref={viewRef} style={[styles.container, style]} {...restProps}>
      <View
        onLayout={(e: LayoutChangeEvent) => {
          setMeasuredHeight(e.nativeEvent.layout.height);
          onLayout?.(e);
        }}
      >
        {children}
      </View>
      {(showErrorSlot || helperText || bottomRightSlot) && (
        <Row
          style={[
            styles.bottomBand,
            helperText ? styles.helperBand : undefined,
            bottomRowAlignment === 'start' && styles.inlineBottomBand,
          ]}
          crossAxisAlignment="center"
        >
          <View
            style={
              bottomRowAlignment === 'start'
                ? styles.inlineErrorSlot
                : styles.errorSlot
            }
          >
            {showErrorSlot && (
              <Typography
                variant="body3"
                color={colors.red[800]}
                style={helperText ? undefined : styles.errorText}
              >
                {errorMessage || errorPlaceholder}
              </Typography>
            )}
            {!hasError && helperText ? (
              <Typography color={colors.shades[600]}>{helperText}</Typography>
            ) : null}
          </View>
          {bottomRightSlot}
        </Row>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 0,
  },
  // 底部统一行：错误提示（左）与上层插槽（右）共用同一行，
  // 避免附加内容与错误占位行上下叠加造成多余/重复间距。
  // minHeight 16 保证无错误时仍占位，布局稳定不跳动。
  bottomBand: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 16,
    marginTop: 2,
    paddingHorizontal: 12,
  },
  // 说明与错误共用一行，为 21pt 行高留出 iOS 文字布局的像素取整空间。
  // 长错误可自然换行。
  helperBand: {
    minHeight: 22,
    marginTop: sizes.sm,
    paddingHorizontal: 0,
    gap: sizes.sm,
  },
  // 错误占位占满左侧，把插槽推到右侧（与输入框右缘 12 对齐）
  errorSlot: {
    flex: 1,
    flexShrink: 1,
  },
  inlineBottomBand: { gap: sizes.sm },
  inlineErrorSlot: { flexShrink: 1 },
  errorText: {
    height: 16,
  },
});

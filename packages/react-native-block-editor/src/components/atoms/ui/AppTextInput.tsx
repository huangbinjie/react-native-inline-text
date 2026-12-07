import { useBoolean, useMemoizedFn, useUnmount } from 'ahooks';
import { omit } from 'es-toolkit';
import type { ComponentProps, ComponentRef } from 'react';
import React from 'react';
import { TextInput as RNTextInput, StyleSheet, Text, View } from 'react-native';
import { TextInput, TextInputProps } from 'react-native-paper';

import { FloatingLabelGradient } from "./FloatingLabelGradient";
import { useDoneKeyboardAccessory } from "../../../store";
import { colors } from "../../../themes/appTheme";
import { border, radius } from "../../../themes/designTheme";

/**
 * 稳定引用的 theme 覆盖（模块级常量）：`theme` prop 每次渲染都是新对象时，Paper 内部
 * `useInternalTheme(overrides)` 的 useMemo（按 overrides 引用缓存）每轮都失效、合并出全新
 * theme 对象并下发给整个输入框子树 —— 受控输入每个按键都触发重渲染，等于让 label/outline/
 * 动画相关的所有 theme 派生 useMemo 与 context 值每键失效（打字卡顿的放大器，全 App 字段受益）。
 */
const BASE_THEME = {
  colors: {
    error: colors.red[800],
    primary: colors.shades[900],
    outline: colors.shades[200],
    surface: colors.white.a0,
    onSurface: colors.shades[900],
    onSurfaceVariant: colors.shades[500],
  },
};

const DISABLED_THEME = {
  colors: {
    ...BASE_THEME.colors,
    surface: border.default,
    onSurfaceDisabled: colors.shades[900],
  },
};

/**
 * 自定义浮动标签模式下输入框的顶部偏移量（customLabelInput.marginTop 的唯一来源）。
 * 其他需要做同样「标签让位」偏移补偿的组件（如 GroupFormContent 的 LABEL_PADDING_TOP /
 * grip/delete 图标偏移）必须从此导入，禁止硬编码重复数值。
 */
export const CUSTOM_LABEL_TOP_OFFSET = 6;

/**
 * 合并 ref 辅助：把原生实例同时写入「Paper render-prop 的内部 ref」与「消费方传入的 ref」，
 * 不覆盖任一方（避免破坏 Paper 浮动标签/聚焦等内部行为）。消费方借此可在抽屉 onOpened
 * 后再聚焦输入框（参考 ChooseAmountDrawer 的 Customize price 聚焦方式）。
 */
function assignRef<T>(ref: React.Ref<T> | null | undefined, value: T | null) {
  if (ref == null) return;
  if (typeof ref === 'function') {
    ref(value);
  } else {
    (ref as React.MutableRefObject<T | null>).current = value;
  }
}

export interface AppTextInputProps extends Omit<
  TextInputProps,
  'left' | 'right' | 'label'
> {
  /** 标签：支持字符串或自定义 ReactNode */
  label?: React.ReactNode;
  /** 前置插槽：输入框左侧的任意 ReactNode */
  leftSlot?: React.ReactNode;
  /** 后置插槽：输入框右侧的任意 ReactNode */
  rightSlot?: React.ReactNode;
  /**
   * 顶部插槽：边框**内**、输入行上方的整行内容（如 URL 字段的 baseURL 前缀行）。
   * 对齐 web 多行字段的 startAdornment 列布局（outlined root `flexDirection: column` +
   * `gap: 0.5`，见 katana-web FormPostUrlField 的 sx）：前缀与输入行上下分列、共用一圈边框。
   * 水平/上留白由本组件按单行·多行口径注入，消费方只需给内容本身样式。
   * **插槽行与输入行之间的这一次「换行」不留间距**：边框顶部留白只由插槽容器提供一次，
   * 输入行的 paddingTop 归零（下留白不变）——两行视觉上是一段文字的连续换行，不是两个区块。
   */
  topSlot?: React.ReactNode;
  /** 边框内、输入行下方的整行插槽（如文本域统计）；不改变输入值或原生 maxLength。 */
  bottomSlot?: React.ReactNode;
  /** Non-interactive decoration centered on the bottom edge of the outline. */
  outlineBottomSlot?: React.ReactNode;
  /** true → 使用自定义浮动标签渲染（用于带必填星号的场景）；false/undefined → 使用 Paper 原生浮动标签 */
  requiredMark?: boolean;
  /** 使用自定义常浮标签而不要求必填标记或占位文案，label 可传排版节点。 */
  alwaysFloatLabel?: boolean;
  /** 单行受控输入失焦时的展示行数；调用方需给输入框留足固定高度。 */
  blurredNumberOfLines?: number;
  /** 多行输入文字的水平内边距，默认 16 */
  multilineInputPaddingHorizontal?: number;
  /** 多行输入上下留白，默认 16 */
  multilineInputPaddingVertical?: number;
  /**
   * 转发 ref 到内层原生 TextInput（与 Paper render-prop 的内部 ref 合并），
   * 消费方借此可在抽屉 onOpened 后再聚焦输入框。
   */
  ref?: React.Ref<ComponentRef<typeof RNTextInput>>;
  /**
   * 注意：requiredMark 只切换「标签渲染风格」。
   * 自定义模式通过 marginTop: 6 让输入框下移给浮动标签让位（label 相对页面只突出 4px），
   * 该字段整体比 Paper 原生模式低 6px（既有视觉，已确认可接受）；不再做 margin 抵消。
   */
}

export function AppTextInput({
  disabled = false,
  style,
  outlineStyle,
  contentStyle,
  theme: themeProp,
  leftSlot,
  rightSlot,
  topSlot,
  bottomSlot,
  outlineBottomSlot,
  label,
  requiredMark,
  alwaysFloatLabel,
  blurredNumberOfLines,
  multilineInputPaddingHorizontal = 16,
  multilineInputPaddingVertical = 16,
  multiline,
  dense,
  testID,
  ref,
  onFocus,
  onBlur,
  ...restProps
}: AppTextInputProps) {
  const { show: showDoneAccessory, hide: hideDoneAccessory } =
    useDoneKeyboardAccessory();
  const ownsDoneAccessory = React.useRef(false);
  const [focused, { set: setFocused }] = useBoolean(false);
  const hasBlurredPreview =
    !!blurredNumberOfLines && !multiline && !restProps.secureTextEntry;
  const blurredValue =
    hasBlurredPreview && !focused ? restProps.value : undefined;
  const handleFocus = useMemoizedFn(
    (event: Parameters<NonNullable<TextInputProps['onFocus']>>[0]) => {
      // 多行回车保留换行，独立受控输入与表单字段共用 Done，不依赖表单包装层。
      if (multiline) {
        ownsDoneAccessory.current = true;
        showDoneAccessory('Done');
      }
      if (hasBlurredPreview) setFocused(true);
      onFocus?.(event);
    },
  );
  const handleBlur = useMemoizedFn(
    (event: Parameters<NonNullable<TextInputProps['onBlur']>>[0]) => {
      if (ownsDoneAccessory.current) {
        ownsDoneAccessory.current = false;
        hideDoneAccessory();
      }
      if (hasBlurredPreview) setFocused(false);
      onBlur?.(event);
    },
  );
  useUnmount(() => {
    if (ownsDoneAccessory.current) hideDoneAccessory();
  });

  // 显式要求常浮、必填（requiredMark）或有 placeholder 时使用自定义浮动标签渲染；
  // 自定义模式通过 marginTop: 6 让输入框下移给浮动标签（top: -10）让位，
  // label 相对页面只突出 4px、不遮挡上方内容；不再做 margin 抵消（总高含该 6px）。
  const useCustomLabel =
    alwaysFloatLabel || !!requiredMark || !!restProps.placeholder;

  // 多行高度模型：从 consumer style 拆分高度三件套
  // - height：多行下剥离 —— RNP 会把它转发为内层原生输入框的固定高度，破坏自适应
  // - minHeight/maxHeight：路由到内层 —— RNP flatten 时会丢弃这两个值，必须由我们注入内层 RNTextInput
  const flattenedStyle = StyleSheet.flatten(style) ?? {};
  const consumerMinHeight = flattenedStyle.minHeight;
  const consumerMaxHeight = flattenedStyle.maxHeight;
  const consumerOuterStyle = multiline
    ? omit(flattenedStyle, ['height', 'minHeight', 'maxHeight'])
    : style;

  /**
   * 单行 + consumer 显式传 `style.height`：**内层内容必须一起收窄**，否则高度是假的。
   *
   * Paper 把 `style.height` 当**输入框盒高**（`TextInputOutlined` 从 style 里取 height 算
   * `inputHeight` / `minHeight`），但内层是 AppTextInput 自绘的 row —— `rowSingle` 上下
   * padding 8 + 内层输入固定高 34 = **50**，这 50pt 的固定内容会把盒子顶开：
   * 传 `height: 32` 实际仍渲染 50 高（表格内输入踩过这个坑）。
   *
   * 故有 consumer height 时把内层让给 Paper 的高度模型：row 上下 padding 归零、内层输入高度
   * 取 Paper 下发的 `renderProps.style`（= 盒高 − 标签高）。默认（不传 height）路径完全不变
   * （`{height: 52}` + row padding 8 + 内层 34）。
   *
   * ⚠️ `height` ≲ 36 时须同时传 `dense`：Paper 的 `dense` 才把内层上下 padding 收到 4
   * （非 dense 为 8+8，32 高的盒子里只剩 16pt 给 15pt 文字，会被挤裁）。
   */
  const useConsumerHeight =
    !multiline && typeof flattenedStyle.height === 'number';

  // outline/content 样式合并结果按 consumer 引用 memo：consumer 传 StyleSheet 常量时
  // 合并结果引用稳定，Paper 每轮渲染不会拿到新 style 数组引用
  // 圆角统一口径 = designTheme `radius.md`(12)（「输入框容器」刻度）：全仓 input/card
  // 两类元素圆角统一锚定此 token；consumer 的 outlineStyle 覆盖会破坏统一口径，
  // 仅搜索胶囊（Search height/2）等组件内默认形态例外（App 全量圆角统一 2026-10-30）
  const mergedOutlineStyle = React.useMemo(
    () => [{ borderWidth: 1 }, { borderRadius: radius.md }, outlineStyle],
    [outlineStyle],
  );
  const mergedContentStyle = React.useMemo(
    () => [styles.inputContent, contentStyle],
    [contentStyle],
  );

  // 仅非自定义浮动标签路径（useCustomLabel=false）把 testID 透给 RNP 原生输入框；
  // 自定义 render 路径下 RNP 外层不设 testID，避免与下面 render 内 RNTextInput 的 testID 重复。
  const rnpTestIDProps = useCustomLabel ? {} : { testID };

  // 转发 ref 到内层原生 TextInput：与 Paper 的 render-prop ref 合并（不覆盖），
  // 让消费方可在抽屉 onOpened 后再聚焦输入框（参考 ChooseAmountDrawer 的 Customize price 聚焦方式）。
  const paperRefHolder = React.useRef<React.Ref<
    ComponentRef<typeof RNTextInput>
  > | null>(null);
  const setNativeRef = useMemoizedFn(
    (instance: ComponentRef<typeof RNTextInput> | null) => {
      assignRef(paperRefHolder.current, instance);
      assignRef(ref, instance);
    },
  );

  // 顶部插槽容器（边框内、输入行上方）：水平内边距与输入行文字对齐——单行 12 与 rowSingle 同源、
  // 多行取 multilineInputPaddingHorizontal（16，与 flexInputMultiline 文字同源）；**边框顶部留白
  // 只在这里给一次**（输入行的 paddingTop 由 rowFlushTop 归零），故插槽行与输入行之间的换行不留间距。
  const topSlotStyle = multiline
    ? {
        paddingHorizontal: multilineInputPaddingHorizontal,
        paddingTop: multilineInputPaddingVertical,
      }
    : styles.topSlotSingle;

  return (
    <View>
      <TextInput
        mode="outlined"
        dense={dense}
        disabled={disabled}
        multiline={multiline}
        style={[
          styles.input,
          multiline ? undefined : { height: 52 },
          disabled && styles.disabledInput,
          useCustomLabel && !!label && styles.customLabelInput,
          consumerOuterStyle,
        ]}
        outlineStyle={mergedOutlineStyle}
        contentStyle={mergedContentStyle}
        theme={themeProp ?? (disabled ? DISABLED_THEME : BASE_THEME)}
        label={useCustomLabel ? undefined : (label as never)}
        {...restProps}
        onFocus={handleFocus}
        onBlur={handleBlur}
        {...rnpTestIDProps}
        render={renderProps => {
          const rnProps = renderProps as unknown as ComponentProps<
            typeof RNTextInput
          >;
          const { ref: paperRef, onLayout, ...rnRest } = rnProps;
          // Paper sizes its label from this measurement. With custom adornments,
          // measure the full field, not the narrower editable text area.
          const measureFullLabelWidth =
            !useCustomLabel && !!label && (!!leftSlot || !!rightSlot);
          paperRefHolder.current = paperRef ?? null;
          const nativeInputStyle = hasBlurredPreview
            ? StyleSheet.flatten(rnProps.style)
            : undefined;
          const {
            height,
            fontSize,
            fontFamily,
            fontWeight,
            color,
            letterSpacing,
          } = nativeInputStyle || {};
          const previewHeight = useConsumerHeight
            ? height
            : styles.flexInputHeight.height;
          // Paper's render-prop ref is typed differently from RN's native instance;
          // setNativeRef still attaches the same native input to both refs.
          const nativeInput = (
            <RNTextInput
              {...rnRest}
              onLayout={measureFullLabelWidth ? undefined : onLayout}
              testID={testID}
              ref={setNativeRef}
              style={[
                renderProps.style,
                multiline
                  ? [
                      styles.flexInputMultiline,
                      {
                        paddingHorizontal: multilineInputPaddingHorizontal,
                      },
                      consumerMinHeight !== undefined && {
                        minHeight: consumerMinHeight,
                      },
                      consumerMaxHeight !== undefined && {
                        maxHeight: consumerMaxHeight,
                      },
                    ]
                  : [
                      styles.flexInput,
                      // consumer 传 height 时不钉 34：让 Paper 的 renderProps.style
                      // （= 盒高 − 标签高）决定内层高度，外层盒子才真的等于 height
                      !useConsumerHeight && styles.flexInputHeight,
                    ],
                hasBlurredPreview && styles.previewInput,
                !!blurredValue && styles.transparentText,
              ]}
            />
          );
          return (
            <View onLayout={measureFullLabelWidth ? onLayout : undefined}>
              {useCustomLabel && label && (
                <FloatingLabelGradient style={styles.labelContainer}>
                  {label}
                </FloatingLabelGradient>
              )}
              {topSlot ? <View style={topSlotStyle}>{topSlot}</View> : null}
              <View
                style={[
                  styles.row,
                  multiline
                    ? [
                        styles.rowMultiline,
                        {
                          paddingHorizontal: 0,
                          // 垂直内边距写 longhand（不用 paddingVertical shorthand）：与下面
                          // rowFlushTop 的 paddingTop 是同一根边的两个 writer，longhand 之间
                          // 没有 shorthand 的键序依赖（shorthand 与 longhand 混用时由 flatten 后
                          // 的键序决定谁生效，脆弱）
                          paddingTop: multilineInputPaddingVertical,
                          // 有底部插槽时，下留白只由插槽提供，避免统计与输入重复留白。
                          paddingBottom: bottomSlot
                            ? 0
                            : multilineInputPaddingVertical,
                        },
                      ]
                    : [
                        styles.rowSingle,
                        useConsumerHeight && styles.rowSingleFlush,
                      ],
                  // 有顶部插槽时输入行不再留上留白：插槽行与输入行是同一圈边框内的一次换行，
                  // 中间不留间距（上留白只由 topSlotStyle.paddingTop 提供，下留白保持原口径）
                  topSlot ? styles.rowFlushTop : undefined,
                ]}
              >
                {leftSlot}
                {hasBlurredPreview ? (
                  <View
                    style={[styles.previewColumn, { height: previewHeight }]}
                  >
                    {nativeInput}
                    {blurredValue ? (
                      <View
                        pointerEvents="none"
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                        style={[StyleSheet.absoluteFill, styles.blurredPreview]}
                      >
                        <Text
                          numberOfLines={blurredNumberOfLines}
                          ellipsizeMode="tail"
                          allowFontScaling={rnRest.allowFontScaling}
                          maxFontSizeMultiplier={rnRest.maxFontSizeMultiplier}
                          style={{
                            fontSize,
                            fontFamily,
                            fontWeight,
                            color,
                            letterSpacing,
                          }}
                        >
                          {blurredValue}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : (
                  nativeInput
                )}
                {rightSlot}
              </View>
              {bottomSlot ? (
                <View
                  style={{
                    paddingHorizontal: multiline
                      ? multilineInputPaddingHorizontal
                      : 12,
                    paddingBottom: 8,
                  }}
                >
                  {bottomSlot}
                </View>
              ) : null}
            </View>
          );
        }}
      />
      {outlineBottomSlot != null && (
        <View pointerEvents="none" style={styles.outlineBottomSlot}>
          {outlineBottomSlot}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outlineBottomSlot: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    transform: [{ translateY: '50%' }],
  },
  input: {
    fontSize: 13,
    backgroundColor: colors.white.a0,
  },
  inputContent: {
    fontSize: 15,
    includeFontPadding: false,
    paddingTop: 0,
    paddingBottom: 0,
    textDecorationLine: 'none',
  },
  disabledInput: {
    backgroundColor: border.default,
  },
  // 仅「自定义浮动标签」模式（useCustomLabel && label，即必填/带 placeholder 的 label 场景）应用。
  // marginTop（值见 CUSTOM_LABEL_TOP_OFFSET 常量，单一来源）：把输入框下移，给绝对定位的
  // FloatingLabelGradient（top: -10）让位，使标签相对页面只突出 4px、不遮挡上方内容
  // （视觉与 Paper 原生标签浮起一致）。不做 marginBottom 抵消：本字段整体比 Paper 原生模式
  // 低 CUSTOM_LABEL_TOP_OFFSET px（既有的标签让位设计，已确认可接受）。
  // 注意：GroupFormContent 的 LABEL_PADDING_TOP / grip 偏移补偿必须导入 CUSTOM_LABEL_TOP_OFFSET 保持同步。
  customLabelInput: {
    marginTop: CUSTOM_LABEL_TOP_OFFSET,
  },
  labelContainer: {
    position: 'absolute',
    top: -10,
    left: 12,
    zIndex: 1,
    alignSelf: 'flex-start',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // 顶部插槽（单行口径）：水平 12 / 上留白 8，分别与 rowSingle 的水平、垂直内边距同源
  topSlotSingle: {
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  // 有顶部插槽时的输入行：把上留白归零——插槽行与输入行同属边框内的一次换行，中间不留间距
  // （上留白由插槽容器给一次、下留白不变）。只写 longhand：与 rowSingle 的 paddingTop、
  // 多行内联的 paddingTop 是同一根边的 writer，不存在 shorthand/longhand 的键序依赖
  rowFlushTop: {
    paddingTop: 0,
  },
  // 单行保留原有内边距（12/8），避免影响现有布局；垂直留白写 longhand，理由见 rowFlushTop
  rowSingle: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
  },
  // 紧凑单行（consumer 传 height）：上下 padding 归零，盒子高度完全由 consumer 的 height
  // 决定（内层输入高度取 Paper 的 renderProps.style），见 useConsumerHeight 注释。
  // 与 rowFlushTop 同理**逐边写 longhand**：rowSingle 的垂直留白已是 paddingTop/paddingBottom，
  // 而 Yoga 对同一边的解析是「具体边优先于 paddingVertical」（与键序无关）——用 shorthand
  // `paddingVertical: 0` 会被 rowSingle 的 longhand 盖掉，等于没生效
  rowSingleFlush: {
    paddingTop: 0,
    paddingBottom: 0,
  },
  // 多行：仅去掉左右内边距使 RNTextInput 框架左右贴边框（原生滚动条随之左右贴边）；
  // 上下内边距由 render 里以 longhand 下发（multilineInputPaddingVertical，缺省 16，
  // 滚动条上下同样保留该留白）
  rowMultiline: {
    paddingHorizontal: 0,
  },
  flexInput: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 0,
  },
  previewColumn: { flex: 1, minWidth: 0 },
  previewInput: { flex: 0 },
  // Keep the same native input and hit area; only replace its visible text.
  blurredPreview: {
    justifyContent: 'center',
  },
  transparentText: { color: colors.white.a0 },
  // 内层输入默认固定高 34（+ rowSingle 上下 8 → 内容 50，外层盒高默认 52）。
  // consumer 传 height 时**不加**本样式，改由 Paper 的 renderProps.style（盒高 − 标签高）接管 ——
  // 否则 34 会盖掉 consumer 的高度，盒子被 50pt 的固定内容顶开（曾出现「传 height 32 仍显示 50」）。
  flexInputHeight: {
    height: 34,
  },
  // 多行：文字左右内边距由这里提供（16），保证文字不贴边框；上下内边距 0，
  // 上下留白由 rowMultiline 的 paddingVertical:8 提供（与改动前一致）。
  flexInputMultiline: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 16,
    paddingVertical: 0,
    minHeight: 120,
  },
});

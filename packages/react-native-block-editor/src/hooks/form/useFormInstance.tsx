import { atom, useAtomValue } from 'jotai';
import { ScopeProvider } from 'jotai-scope';
import React from 'react';

import {
  FormAsyncValidateOrFn,
  FormValidateOrFn,
  ReactFormExtendedApi,
} from '@tanstack/react-form';

import type { ScopeHandle } from "./formScopeHandleAtom";
import type { FormUploadQueue } from "./useFormUploadQueue";
import { type ValidationTiming } from "../../utils/data/validation/formValidation";

/**
 * 字段引用对象 —— 每个表单字段注册一个 FieldRef，Form 通过它访问字段能力
 *
 * 三种转换管道（保持语义分离）：
 * 1. inputBefore —— 输入时转换：(text, prevValue) => string
 *    每次用户输入时调用，用于输入预处理（如去非数字、去前缀）
 *    由字段组件内部从 FieldRef 读取并调用
 *
 * 2. snapshotNormalize —— 快照归一化：(value) => value
 *    字段 mount 时对 snapshot 应用，确保 dirty 比较的类型一致
 *    如 NumberFieldForm 的 string→number 归一化
 *
 * 3. submitAfter —— 提交时转换：(value) => value
 *    表单提交时对最终值应用，用于 API 格式转换
 *    如 PhoneFieldForm 的 E.164 转换
 */
export interface FieldRef<TValue = unknown> {
  /** 字段名（对应 initialValues 的 key） */
  readonly name: string;

  /** 输入预处理（每次按键）：去非数字、去前缀等 */
  inputBefore?: (text: string, prevValue: string) => string;

  /** 快照归一化（mount 时）：确保 dirty 比较类型一致，如 string→number */
  snapshotNormalize?: (value: unknown) => unknown;

  /** 提交时转换（submit 时）：如手机号 E.164 */
  submitAfter?: (value: TValue) => unknown;

  /** 定位到当前字段（交付节点给 Form → 滚动到可见区域垂直居中） */
  locateSelf?: () => void;
}

/** 富文本错误配置 */
export interface RichErrorConfig {
  /** i18n 翻译键 */
  i18nKey: string;
  /** 翻译插值变量 */
  values?: Record<string, unknown>;
  /** 内联组件数组（用于加粗等效果） */
  components?: React.ReactNode[];
}

/**
 * 表单外部错误状态 atom
 * 在每个表单作用域内独立管理
 */
const externalErrorsAtom = atom<Record<string, string | RichErrorConfig>>({});

/**
 * 表单实例状态类型定义
 * @template TData 表单数据类型，默认为 Record<string, any>
 */
export interface FormInstanceState<
  TData extends Record<string, unknown> = Record<string, unknown>,
> {
  /**
   * 表单实例
   *
   * 暴露 TanStack Form 的完整 API，在灵活性和封装之间取得平衡：
   * - 保留底层访问能力，支持高级场景（如批量操作、自定义验证）
   * - 通过封装层（submit、setError 等）简化常见操作
   * - 开发者可根据需求选择使用封装方法或直接操作 form API
   */
  form: ReactFormExtendedApi<
    unknown,
    FormValidateOrFn<unknown>,
    FormValidateOrFn<unknown>,
    FormAsyncValidateOrFn<unknown>,
    FormValidateOrFn<unknown>,
    FormAsyncValidateOrFn<unknown>,
    FormValidateOrFn<unknown>,
    FormAsyncValidateOrFn<unknown>,
    FormValidateOrFn<unknown>,
    FormAsyncValidateOrFn<unknown>,
    FormValidateOrFn<unknown>,
    FormAsyncValidateOrFn<unknown>
  >;
  /**
   * 表单级验证时机（可选配置）
   *
   * 未配置时，每个字段使用各自的验证时机
   * 配置后，统一使用该时机进行字段验证
   */
  validationTiming?: ValidationTiming;
  /**
   * 表单提交状态
   *
   * 在验证通过后立即设为 true
   * 注意：该状态不区分验证结果，即使验证失败也会短暂设为 true
   */
  isSubmitting: boolean;
  /**
   * 设置字段的外部错误
   *
   * 支持两种错误格式以适配不同场景：
   * - string：简单的纯文本错误消息
   * - RichErrorConfig：支持 i18n 和富文本（如加粗、插入链接等）
   *
   * 外部错误优先级高于验证错误，手动清除前会一直显示
   */
  setError: (fieldName: string, message: string | RichErrorConfig) => void;
  /**
   * 获取表单当前值快照
   *
   * 返回调用时刻的表单值副本，非响应式
   * 需要响应式更新时，应使用 form.useStore() 订阅状态变化
   */
  getValues: () => TData;
  /**
   * 清除外部错误
   *
   * "手动错误"指通过 setError 设置的外部错误，区别于字段验证产生的错误
   * 两种模式均仅清除 manual 错误，不触碰 values / fieldMeta / validation errorMap
   * （全局清除不得引入 form.reset —— 会拆掉 isTouched 护栏并使 defaultValues 分叉，
   * 高频 re-render 场景下导致 values 被 update() 重置回 initialValues）
   *
   * @param fieldName - 可选，不传时清除所有字段的外部错误，传入时清除指定字段的外部错误
   */
  clearError: (fieldName?: string) => void;
  /**
   * 清空字段的**全部错误**（manual + onMount / onChange / onBlur / onSubmit 各来源，
   * 一并清与 errorMap 平行的 errorSourceMap）
   *
   * 与 `clearError`（仅 manual）的区别：这里连**规则校验错误**一起清。这是「清错」的唯一实现，
   * 两类消费方共用：
   *
   * 1. **提交边界（不传 fieldNames）**：`submit()` / `useFormSubmit` 已自动调用，业务**无需**自己清。
   *    为什么必须在提交前清：TanStack `FormApi._handleSubmit` 先看 `canSubmit`（由 `isFieldsValid`
   *    即各字段 errorMap 派生），为 false 时**直接 `onSubmitInvalid` 返回、`validateAllFields` 不跑**。
   *    上一次提交留下的错误（含「规则已因开关/区间变化而不再适用」者）会把后续每次提交都挡在
   *    校验之前，用户改对也无法提交。清空后由框架按**当前规则 + 当前值**重新校验：
   *    陈旧错误自然消失，真实错误照常重新出现并定位。
   *
   * 2. **规则变化后需立即重算错误（传 fieldNames）**：动态规则 hooks 清掉旧错误再
   *    `form.validateField(name, 'change')` 用新规则重跑（先例 `useAtLeastOneRequired`：
   *    必填性翻转）。**不要在业务 hook 里手写 `setFieldMeta` 清 errorMap** —— 清错口径
   *    （哪些 key、是否连 manual / errorSourceMap 一起清）应只在这一个地方维护。
   *
   * 注意：**从未注册过**的名字直接跳过（没有 meta 可清，也避免 setFieldMeta 造出无来源的
   * 幽灵 meta）。已卸载字段的 meta key 仍在，但 errorMap 已被 form-core 在 unmount 时复位
   * （`useField` 的 layout effect cleanup 调用 `FieldApi.mount()` 返回的 cleanup → meta 回到
   * defaultFieldMeta、只保留 isTouched 等交互标记），故这里对其为 no-op。
   *
   * @param fieldNames - 可选，不传时清空所有字段；传入时只清这些字段
   */
  clearFieldErrors: (fieldNames?: readonly string[]) => void;
  // ========== 新增：提交方法 ==========
  /**
   * 提交并验证表单
   *
   * 返回 Promise 以支持 async/await 调用模式：
   * - 验证通过：返回表单值（类型为 TData）
   * - 验证失败：返回 undefined
   *
   * @returns 表单值或 undefined
   */
  submit: () => Promise<TData | undefined>;
  /**
   * 注册字段引用对象
   *
   * 字段 mount 时调用一次，Form 通过 FieldRef 访问字段能力：
   * - snapshotNormalize: 快照归一化（dirty 追踪）
   * - submitAfter: 提交时转换
   * - locateSelf: 字段定位（滚动到可视区域）
   *
   * @param scopeHandle - 容器作用域句柄（通过 formScopeHandleAtom 隐式感应）
   */
  registerFieldRef: (
    name: string,
    ref: FieldRef,
    scopeHandle?: ScopeHandle | null,
  ) => void;
  /**
   * 获取指定字段的 FieldRef（只读访问）
   *
   * 用于外部消费者需要读取字段能力时（如触发手动转换）
   * 返回 undefined 表示该字段未注册 FieldRef
   */
  getFieldRef: (name: string) => FieldRef | undefined;
  /**
   * 注销字段引用对象
   *
   * 字段 unmount 时自动调用，清理 fieldRefsMap 中的残留条目
   */
  unregisterFieldRef: (name: string) => void;
  /**
   * 表单值是否发生变化（dirty tracking）
   *
   * 基于 mount 快照与当前值的深比较结果
   * 快照在子字段归一化 effect 执行后捕获，确保比较的是最终值
   */
  isDirty: boolean;
  /**
   * 重置 dirty 基线快照
   *
   * 保存后或外部同步后调用，将当前值设为新的"干净"基线
   */
  resetSnapshot: () => void;
  /**
   * 滚动到指定字段
   *
   * 自动处理容器激活 + 字段滚动：
   * 1. 如果字段被容器（如 Tab）包裹，先激活容器
   * 2. 等待 UI 渲染就绪
   * 3. 滚动到字段可视区域
   */
  scrollToField: (name: string) => Promise<void>;
  /**
   * 内部：把字段**节点**滚动到可见区域垂直居中
   *
   * 由字段的 `FieldRef.locateSelf` 调用 —— 字段只交付自己的节点，坐标测量与滚动全部归 Form
   * （实现在 `molecules/form/functional/formScrollIntoView.ts`）：
   * - 主路径：`node.measureLayout(滚动容器的内容视图)` 量**内容坐标**（一次原生测量即得，
   *   不含滚动偏移、不含滚动容器自身在窗口中的位置）
   * - 可见高度 = 滚动容器视口 ∩ 键盘上沿（键盘弹起时）
   * - 目标偏移 = max(0, 内容 y − 可见高度/2 + 字段高/2)
   *
   * ⚠️ 不要退回「字段上报 measureInWindow 窗口矩形 + 偏移镜像」的旧换算：窗口坐标与偏移镜像
   * 是两个不同时刻的异步采样，且窗口 y 含滚动容器自身的 header 偏移 —— 首次定位（镜像尚未被
   * 我们自己的 scrollTo 刷新）会把错误字段滚出可见区域（回归见该模块头注释）。
   */
  scrollNodeToScreenCenter: (
    node: import('react-native').ViewInstance | null,
  ) => void;
  /**
   * 内部：同步滚动容器的当前内容偏移
   *
   * 由滚动容器（`FormKeyboardAwareScrollView` 的 onScroll）调用；**只服务
   * `scrollNodeToScreenCenter` 的逃生口路径**（滚动容器不暴露原生测量节点时），主路径不读它。
   */
  syncScrollOffset: (y: number) => void;
  /**
   * 内部：注册 ScrollView 引用
   *
   * 由 FormKeyboardAwareScrollView 在 mount 时调用
   */
  registerScrollViewRef: (ref: import('react-native').ScrollView) => void;
  /**
   * 表单级异步上传队列（统一经 form context 暴露，不再有独立 Provider）
   *
   * - Form 无条件创建；`asyncUpload` 属性只控制 submit 时是否 runAll 等待
   * - 表单项（MediaUpload 等）经 useOptionalFormUploadQueue 可选消费自注册；
   *    组件体外/命令式场景经 `formRef.current.uploadQueue` 获取
   */
  uploadQueue: FormUploadQueue;
}

/**
 * 表单实例 atom
 */
const formInstanceAtom = atom<FormInstanceState | null>(null);

/**
 * 导出外部错误 atom，供字段组件使用
 */
export { externalErrorsAtom };

/**
 * 表单上下文提供者组件属性
 */
interface FormProviderProps {
  /** 表单实例状态 */
  value: FormInstanceState;
  /** 子组件 */
  children: React.ReactNode;
}

/**
 * 表单上下文提供者组件
 * 使用 jotai-scope 创建独立的表单作用域
 */
export function FormProvider({ value, children }: FormProviderProps) {
  return (
    <ScopeProvider atoms={[[formInstanceAtom, value]]}>
      {children}
    </ScopeProvider>
  );
}

/**
 * 获取当前作用域的表单实例
 * @template TData 表单数据类型
 * @throws 当不在表单作用域内时抛出错误
 */
export function useFormInstance<
  TData extends Record<string, unknown> = Record<string, unknown>,
>(): FormInstanceState<TData> {
  const instance = useAtomValue(formInstanceAtom);

  if (!instance) {
    throw new Error('useFormInstance must be used within a Form component');
  }

  return instance as FormInstanceState<TData>;
}

/**
 * 可选读取当前表单的异步上传队列（不在 Form 内时返回 null）
 *
 * 上传组件（MediaUpload 等）自注册用：位于表单字段树内时拿到队列，
 * 独立使用（无 Form）时得到 null、静默跳过自注册
 */
export function useOptionalFormUploadQueue(): FormUploadQueue | null {
  return useAtomValue(formInstanceAtom)?.uploadQueue ?? null;
}

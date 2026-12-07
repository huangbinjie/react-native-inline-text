import { useBoolean, useCreation, useMemoizedFn } from 'ahooks';
import { isEqual } from 'es-toolkit';
import React, {
  type RefObject,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';

import { useForm } from '@tanstack/react-form';

import type { ScopeHandle } from "../../../../hooks/form/formScopeHandleAtom";
import {
  type FieldRef,
  FormInstanceState,
  FormProvider,
  type RichErrorConfig,
} from "../../../../hooks/form/useFormInstance";
import { useFormUploadQueue } from "../../../../hooks/form/useFormUploadQueue";
import {
  VALIDATION_TIMING,
  type ValidationTiming,
} from "../../../../utils/data/validation/formValidation";
import { logDebug, logError, logWarn } from "../../../../utils/system/logger";

import { scrollNodeIntoView } from './formScrollIntoView';

/** 字段注册条目 —— 包含 FieldRef 及其感知到的容器句柄 */
interface FieldRegistration {
  ref: FieldRef;
  scopeHandle: ScopeHandle | null;
}

/** 与 FormInstanceState.registerScrollViewRef 的契约参数保持一致（旧版 ScrollView 组件类型） */
type RegistersScrollViewRef = Parameters<
  FormInstanceState<Record<string, unknown>>['registerScrollViewRef']
>[0];

const LOG_TAG = 'Form';

/**
 * FormRef 类型，继承 FormInstanceState 并支持泛型
 * @template TData 表单数据类型，默认为 Record<string, unknown>
 */
export type FormRef<
  TData extends Record<string, unknown> = Record<string, unknown>,
> = FormInstanceState<TData>;

interface FormProps<T extends Record<string, unknown>> {
  initialValues?: T;
  onSubmit?: (values: T) => Promise<unknown> | unknown;
  children: React.ReactNode;
  /** 表单级验证时机，优先级低于 rules 和 field-level */
  validationTiming?: ValidationTiming;
  /** 表单值变化通知（dirty tracking） */
  onDirtyChange?: (isDirty: boolean) => void;
  /** 开启异步上传特性：submit 前自动等待所有待上传任务（上传表单项经 FormUploadQueueContext 自注册） */
  asyncUpload?: boolean;

  ref?: RefObject<FormRef<T> | null>;
}

export const Form = function Form<T extends Record<string, unknown>>({
  initialValues,
  children,
  ref,
  onSubmit,
  validationTiming = VALIDATION_TIMING.ON_SUBMIT,
  onDirtyChange,
  asyncUpload = false,
}: FormProps<T>) {
  // 表单级异步上传队列：asyncUpload 开启时 submit 前统一等待；无条件创建以遵守
  // hooks 规则，未开启时队列闲置（无任务、不参与 submit）
  const queue = useFormUploadQueue();
  // 提交状态
  const [isSubmitting, { setTrue: startSubmitting, setFalse: stopSubmitting }] =
    useBoolean(false);

  // Dirty tracking（用 ref 存储，不触发 instanceState 重建）
  const isDirtyRef = useRef(false);
  const snapshotRef = useRef<T | null>(null);

  // 稳定化 initialValues 引用：内容相同（深比较）则复用旧引用
  // 为何需要：消费方普遍在 render 内联 initialValues（每次新引用）会导致
  // 下方 snapshot useEffect（依赖该引用）每次父 re-render 都重跑，dirty 基线漂移到
  // 「当前已输入值」——用户把值改回初始值后表单仍被误判为 dirty（未保存守卫误报）
  // 注意：form-core 的 evaluate 本身是深比较，内容相同不会经 update() 重置 values，
  // 此处稳定化的目的是防 dirty 基线漂移 + 减少每轮无谓深比较
  // 约束：调用方不得原地 mutate 传入的 initialValues 对象（现状全部为字面量/useMemo，满足）
  const initialValuesRef = useRef<T | undefined>(undefined);
  const stableInitialValues = useMemo(() => {
    if (
      initialValues !== undefined &&
      initialValuesRef.current !== undefined &&
      isEqual(initialValues, initialValuesRef.current)
    ) {
      return initialValuesRef.current;
    }
    initialValuesRef.current = initialValues;
    return initialValues;
  }, [initialValues]);

  // 存储 submit() 方法的 Promise resolve 函数
  // 为何用 ref：在异步回调（onSubmit/onSubmitInvalid）中需要访问最新的 resolve 函数，
  // ref 确保回调总能访问到当前 submit 调用对应的 resolve，避免闭包陷阱
  const submitResolveRef = useRef<((value: T | undefined) => void) | null>(
    null,
  );

  // 字段引用注册表：统一的字段能力管理
  const fieldRefsMap = useRef(new Map<string, FieldRegistration>());
  const pendingManualErrorsRef = useRef(
    new Map<string, string | RichErrorConfig>(),
  );

  const syncManualError = useMemoizedFn(
    (fieldName: string, message?: string | RichErrorConfig) => {
      if (!fieldRefsMap.current.has(fieldName)) {
        return;
      }

      form.setFieldMeta(fieldName, prev => {
        if (message == null) {
          if (!prev?.errorMap || !('manual' in prev.errorMap)) {
            return prev;
          }

          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { manual, ...restErrorMap } = prev.errorMap;

          return {
            ...prev,
            errorMap: Object.keys(restErrorMap).length > 0 ? restErrorMap : {},
          };
        }

        return {
          ...(prev ?? {}),
          errorMap: {
            ...(prev?.errorMap ?? {}),
            manual: message,
          },
        };
      });
    },
  );

  const registerFieldRef = useMemoizedFn(
    (name: string, ref: FieldRef, scopeHandle: ScopeHandle | null = null) => {
      fieldRefsMap.current.set(name, { ref, scopeHandle });

      // 可能时序问题先报错再注册，注册时如果有待设置的 manual 错误，立即同步
      if (pendingManualErrorsRef.current.has(name)) {
        syncManualError(name, pendingManualErrorsRef.current.get(name));
      }

      // 如果 snapshotRef 已存在且字段有归一化函数，立即应用
      if (ref.snapshotNormalize && snapshotRef.current) {
        const snap = snapshotRef.current as Record<string, unknown>;
        if (name in snap) {
          // snapshot（dirty 基线）条目归一化：保证后续 dirty 比较类型一致
          snap[name] = ref.snapshotNormalize(snap[name]);
          // 同步归一化 form store 中的值 —— **基准必须是 store 自身现值**：
          // snapshotRef 只在 Form mount 时捕获、不随用户输入更新，若拿 snapshot
          // 旧值反写 store，字段卸载后重挂（如两步抽屉 step 切换）会把用户已
          // 输入的值重置回 mount 基线（回归：PartiallyRefundDrawer 输入
          // Refund tips → Refund 进 confirm → Cancel 返回，输入金额丢失）。
          // 此处的合法场景是「外部以未归一化类型写值」（如 setFieldValue 传
          // string），对现值做类型归一化（string '5' → number 5）不受影响。
          const current = (getValues() as Record<string, unknown>)[name];
          const normalizedCurrent = ref.snapshotNormalize(current);
          if (!isEqual(current, normalizedCurrent)) {
            form.setFieldValue(name as never, normalizedCurrent as never);
          }
        }
      }
    },
  );

  const getFieldRef = useMemoizedFn(
    (name: string): FieldRef | undefined => fieldRefsMap.current.get(name)?.ref,
  );

  const unregisterFieldRef = useMemoizedFn((name: string) => {
    fieldRefsMap.current.delete(name);
  });

  // ScrollView 引用 + 当前内容偏移：两者都由 FormKeyboardAwareScrollView 维护。
  // ⚠️ 偏移镜像只服务 `formScrollIntoView` 的**逃生口**路径（滚动容器不暴露原生节点时）；
  // 主路径用 measureLayout 直接量内容坐标，不读它（镜像与原生测量是两个不同时刻的采样，
  // 首次定位必错的原因见该模块头注释）
  // 契约注：FormInstanceState（hooks/form/useFormInstance.tsx，不在本次迁移范围）
  // 的 registerScrollViewRef 参数仍是旧版 ScrollView 组件类型，故注册函数按原契约收参，
  // 内部收窄为 RN 0.87 生成版的 ScrollViewInstance（运行时传入的就是同一 ScrollView 实例）。
  const scrollViewRef = useRef<ScrollViewInstance | null>(null);
  const scrollOffsetRef = useRef(0);
  const registerScrollViewRef = useMemoizedFn((ref: RegistersScrollViewRef) => {
    scrollViewRef.current = ref as unknown as ScrollViewInstance;
    // 换容器 / 重挂载：新容器从 contentOffset 0 起步
    scrollOffsetRef.current = 0;
  });
  const syncScrollOffset = useMemoizedFn((y: number) => {
    scrollOffsetRef.current = y;
  });

  // 把字段节点滚动到**可见区域垂直居中** —— 由字段的 `FieldRef.locateSelf` 调用。
  // 坐标测量（内容坐标 measureLayout 主路径 / 窗口坐标逃生口）与滚动全在
  // `formScrollIntoView` 内完成，Form 只交付滚动容器与当前偏移；字段不再自报矩形
  // （旧「字段上报窗口矩形 → Form 换算」的口径见该模块头注释：偏移镜像与窗口 y
  //  含容器 header 两个误差源，会让首次定位把错误字段滚出可见区域）
  // 字段节点走 RN 0.87 生成版实例类型（ViewInstance）：字段侧 ref 已迁移为该类型
  // （`FormFieldContainer` 的 `useRef<ViewInstance>`），旧的 `View` 组件类型是函数组件签名、
  // 与之不可互赋；`formScrollIntoView` 内部按 `unknown` + 结构收窄，运行时不变。
  const scrollNodeToScreenCenter = useMemoizedFn(
    (node: ViewInstance | null) => {
      scrollNodeIntoView({
        node,
        scrollView: scrollViewRef.current,
        getScrollOffset: () => scrollOffsetRef.current,
      });
    },
  );

  // 滚动到指定字段（自动处理容器激活 + 字段滚动）
  const scrollToField = useMemoizedFn(async (name: string): Promise<void> => {
    const entry = fieldRefsMap.current.get(name);
    if (!entry?.ref.locateSelf) return;

    const { ref, scopeHandle } = entry;

    // 阶段 1：容器自激活（如切换 Tab）
    if (scopeHandle) {
      scopeHandle.locateSelf();
      // 双 rAF 等待 UI 渲染就绪
      await new Promise<void>(resolve => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      });
    }

    // 阶段 2：字段定位（滚动到可视区域）
    ref.locateSelf?.();
  });

  // 设置自定义错误
  // 为何使用 setFieldMeta：利用 TanStack Form 的状态管理机制保持响应式，
  // 直接修改状态不会触发重新渲染，而 setFieldMeta 会通知所有订阅者
  const setError = useMemoizedFn(
    (fieldName: string, message: string | RichErrorConfig) => {
      pendingManualErrorsRef.current.set(fieldName, message);
      syncManualError(fieldName, message);
    },
  );

  // 获取当前表单值快照
  // 为何直接返回 state.values：获取调用时刻的值快照，不需要响应式订阅
  // 如需响应式更新，应使用 form.useStore() hook
  const getValues = useMemoizedFn(() => form.store.state.values);

  // 清除错误：支持字段级清除和全局清除
  // 为何区分两种模式：提供灵活的错误控制，两种模式均仅清除手动错误（manual）
  // 为何全局清除不再 form.reset(getValues())：FormApi.reset 会
  // 1) resetFieldMeta 把所有字段 isTouched 清回 false，拆掉 formApi.update 的防重置护栏
  // 2) 把 options.defaultValues 改写为当前已输入值快照，与外层仍在传入的 initialValues 内容分叉
  // 两者叠加后，任意一次 re-render（如登录屏 countdown 每秒 tick）撞上提交等待窗口，
  // formApi.update 会把 values 整体重置回 initialValues，用户输入被清空（登录 password 丢失 bug）
  const clearError = useMemoizedFn((fieldName?: string) => {
    if (fieldName) {
      pendingManualErrorsRef.current.delete(fieldName);
      syncManualError(fieldName);
      return;
    }
    // 全局清除：仅清 manual 错误，不触碰 values / fieldMeta / validation errorMap
    // 先快照 keys 再 clear：syncManualError 对未注册字段是 no-op，但 pending map 必须无条件清空，
    // 避免字段下次注册时 registerFieldRef replay 已过期的错误
    const names = [...pendingManualErrorsRef.current.keys()];
    pendingManualErrorsRef.current.clear();
    names.forEach(name => syncManualError(name));
  });

  // 清空字段的**全部错误**（所有来源）—— 单一实现，两类消费方共用（见 FormInstanceState.clearFieldErrors）：
  // 1) 提交边界：本文件的 submit() + useFormSubmit()（FormSubmitButton 默认 onPress）
  // 2) 规则变化后需立即重算错误的 hooks：useAtLeastOneRequired（必填性翻转 → clearFieldErrors(fieldNames) + validateField）
  const clearFieldErrors = useMemoizedFn((fieldNames?: readonly string[]) => {
    // manual 错误：pending 表必须无条件清（未注册字段 setFieldMeta 是 no-op，留着会在字段下次
    // 注册时 replay 已过期的错误）；已注册字段的 errorMap.manual 由下方整体清空一并带走
    if (fieldNames) {
      fieldNames.forEach(name => pendingManualErrorsRef.current.delete(name));
    } else {
      pendingManualErrorsRef.current.clear();
    }

    // 规则校验错误（onMount / onChange / onBlur / onSubmit 各来源）+ 与 errorMap 平行的
    // errorSourceMap（不一起清会留下残影）：
    // TanStack `_handleSubmit` 会先看 canSubmit（由各字段 errorMap 派生），为 false 时直接
    // 返回、`validateAllFields` 根本不跑 —— 陈旧错误会把「当前规则 + 当前值」已合法的提交
    // 永久挡在门外（回归：提交报自定义价格区间错 → 取消勾选 → 保存仍被拒）。
    // 清空后由框架重新校验：真实的越界错误会照常重新出现并定位。
    const names = fieldNames ?? Object.keys(form.state.fieldMeta);
    names.forEach(name => {
      // 从未注册过的名字没有 meta（清无可清）；直接 setFieldMeta 会造出无来源的幽灵 meta。
      // 已卸载字段的 meta key 仍在，但 **errorMap 已被 form-core 在 unmount 时复位**（`useField`
      // 的 layout effect cleanup 调用 `FieldApi.mount()` 返回的 cleanup → 该字段 meta 回到
      // defaultFieldMeta、只保留 isTouched 等交互标记），故这里对其为 no-op
      if (!(name in form.state.fieldMeta)) {
        return;
      }

      form.setFieldMeta(name, prev => {
        const hasErrorMap = Object.keys(prev?.errorMap ?? {}).length > 0;
        const hasErrorSourceMap =
          Object.keys(prev?.errorSourceMap ?? {}).length > 0;
        if (!hasErrorMap && !hasErrorSourceMap) {
          return prev;
        }

        return { ...prev, errorMap: {}, errorSourceMap: {} };
      });
    });
  });

  // 提交表单并返回 Promise<T | undefined>
  // 返回值设计：T 表示验证通过并返回表单值，undefined 表示验证失败
  // 为何返回 Promise：支持 async/await 调用方式，调用方可通过返回值判断验证结果
  const submit = useMemoizedFn(() => {
    // 并发调用处理：取消前一个未完成的 submit 调用
    // 为何需要取消：避免竞态条件，确保只有最新的提交请求有效，
    // 前一个调用立即 resolve(undefined)，不会触发实际的 onSubmit
    if (submitResolveRef.current) {
      submitResolveRef.current(undefined);
      submitResolveRef.current = null;
    }

    return new Promise<T | undefined>(resolve => {
      submitResolveRef.current = resolve;

      try {
        // 提交前统一清空错误 → 再让框架校验（顺序不可颠倒：
        // 陈旧错误会让 `_handleSubmit` 的 canSubmit 门禁短路，校验不会执行）
        clearFieldErrors();
        // TanStack Form 的 handleSubmit() 不接受参数
        form.handleSubmit();
      } catch {
        submitResolveRef.current = null;
        resolve(undefined);
      }
    });
  });

  const form = useForm({
    defaultValues: stableInitialValues,
    onSubmit: async ({ value }) => {
      startSubmitting();

      // 异步上传特性：提交前统一等待所有待上传任务（上传表单项经 context 注册）。
      // 任务全部结束且无错误才继续执行业务 onSubmit；存在错误 → 本次提交结束
      // （resolve undefined，调用方按失败处理），等待期间 isSubmitting 已置位
      if (asyncUpload) {
        const { hasError } = await queue.runAll();
        if (hasError) {
          if (submitResolveRef.current) {
            submitResolveRef.current(undefined);
            submitResolveRef.current = null;
          }
          stopSubmitting();
          return;
        }
      }

      // 区分提交来源：submit() 方法调用 vs 表单直接提交
      // 为何需要区分：submit() 方法需要 resolve Promise 以返回结果，
      // 而直接提交（如按 Enter 键）由 TanStack Form 内部处理，无需额外 Promise
      const isSubmitMethodCall = submitResolveRef.current !== null;

      // 应用字段级 submitAfter 转换
      // 基准快照来源：普通路径用 TanStack onSubmit 传入的 value（handleSubmit 调用时刻引用）；
      // asyncUpload 路径下 runAll 等待期间各 runner 经 onChange → handleChange 写回 CDN url，
      // setBy 生成新的 values 对象，解构的 value 仍指旧引用（poster 残留本地 uri → 调用方
      // 静默失败，LineupEditorDrawer 根因）。runAll 已跨多个事件循环完成，store 必为最新，
      // 取实时值重建快照，并对实时值重放 submitAfter（纯值→值转换，幂等安全）
      const baseValue = (asyncUpload ? getValues() : value) as Record<
        string,
        unknown
      >;
      const fieldRefs = fieldRefsMap.current;
      const transformed: Record<string, unknown> =
        fieldRefs.size > 0
          ? (() => {
              const result = { ...baseValue } as Record<string, unknown>;
              fieldRefs.forEach(({ ref }, key) => {
                if (key in result && ref.submitAfter) {
                  result[key] = ref.submitAfter(result[key]);
                }
              });
              return result;
            })()
          : baseValue;

      try {
        await onSubmit?.(transformed as T);

        // 成功分支：返回提交后的表单值（已应用 after 转换）
        // 为何返回 value：让调用方可以获取经过 onSubmit 处理后的表单值（如后端返回的 ID）
        if (isSubmitMethodCall && submitResolveRef.current) {
          submitResolveRef.current(transformed as T);
          submitResolveRef.current = null;
        }
      } catch (error) {
        logError(LOG_TAG, 'submission error:', error);

        // 错误分支：仍然 resolve Promise（返回已转换的值）
        if (isSubmitMethodCall && submitResolveRef.current) {
          submitResolveRef.current(transformed as T);
          submitResolveRef.current = null;
        }

        throw error;
      } finally {
        stopSubmitting();
      }
    },
    onSubmitInvalid: async ({ formApi }) => {
      // 验证失败时不清除外部错误，保持错误稳定显示
      logWarn(LOG_TAG, 'submission blocked by validation');

      // 自动定位到第一个错误字段（仅遍历已注册 FieldRef 的字段）
      for (const [name, _entry] of fieldRefsMap.current) {
        const fieldMeta = formApi.getFieldMeta(name);
        const hasError =
          (fieldMeta?.errors?.length ?? 0) > 0 ||
          !!(fieldMeta?.errorMap as Record<string, unknown> | undefined)
            ?.manual;
        if (hasError) {
          await scrollToField(name);
          break;
        }
      }

      // 失败分支：返回 undefined 表示验证失败
      // 为何返回 undefined 而非 reject：让调用方通过返回值判断验证是否成功，
      // 避免强制 try/catch，提供更简洁的调用方式
      if (submitResolveRef.current) {
        submitResolveRef.current(undefined);
        submitResolveRef.current = null;
      }
    },
  });

  // Mount 或 initialValues 变更时重置快照
  // 首次 mount：child effects 已执行，值已归一化，捕获为基线
  // initialValues 变更：先通知 dirty（当前值可能与旧快照不同），再重置基线通知 clean
  useEffect(() => {
    const values = getValues();
    const prevSnapshot = snapshotRef.current;
    const newSnapshot = { ...(values as Record<string, unknown>) } as T;

    // 对新快照应用所有已注册的 snapshotNormalize
    fieldRefsMap.current.forEach(({ ref }, key) => {
      if (ref.snapshotNormalize) {
        const snap = newSnapshot as Record<string, unknown>;
        if (key in snap) {
          snap[key] = ref.snapshotNormalize(snap[key]);
        }
      }
    });

    if (prevSnapshot) {
      const dirty = !isEqual(values, prevSnapshot);
      isDirtyRef.current = dirty;
      onDirtyChangeStable(dirty);
    }

    snapshotRef.current = newSnapshot;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableInitialValues]);

  // 稳定化 onDirtyChange，避免内联函数导致订阅反复重建
  const onDirtyChangeStable = useMemoizedFn((dirty: boolean) => {
    onDirtyChange?.(dirty);
  });

  // 订阅 store 变更，比较当前值与快照
  useEffect(() => {
    const subscription = form.store.subscribe(() => {
      if (!snapshotRef.current) {
        snapshotRef.current = {
          ...(getValues() as Record<string, unknown>),
        } as T;
        return;
      }
      const current = getValues() as Record<string, unknown>;
      // 对当前值应用 snapshotNormalize，确保与快照类型一致
      // （formApi.update 可能将数值重置为字符串，导致类型不匹配的假 isDirty）
      const normalized = { ...current };
      fieldRefsMap.current.forEach(({ ref }, key) => {
        if (ref.snapshotNormalize && key in normalized) {
          normalized[key] = ref.snapshotNormalize(normalized[key]);
        }
      });
      const snapshot = snapshotRef.current as Record<string, unknown>;
      const dirty = !isEqual(normalized, snapshot);
      const prev = isDirtyRef.current;
      if (prev !== dirty) {
        logDebug(LOG_TAG, `dirty ${prev} → ${dirty}`);
      }
      isDirtyRef.current = dirty;
      onDirtyChangeStable(dirty);
    });
    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.store]);

  const resetSnapshot = useMemoizedFn(() => {
    snapshotRef.current = { ...(getValues() as Record<string, unknown>) } as T;
    isDirtyRef.current = false;
  });

  // 创建表单实例状态（isDirty 通过 ref 读取，不加入依赖避免全表单重渲染）
  const instanceState = useCreation(() => {
    return {
      form,
      validationTiming,
      isSubmitting,
      submit,
      clearError,
      clearFieldErrors,
      getValues,
      setError,
      registerFieldRef,
      getFieldRef,
      unregisterFieldRef,
      scrollToField,
      scrollNodeToScreenCenter,
      syncScrollOffset,
      registerScrollViewRef,
      // 上传队列统一经 form context 暴露（单一 Provider）：
      // 字段子组件经 useOptionalFormUploadQueue 自注册，组件体外经 formRef.current.uploadQueue
      uploadQueue: queue,
      get isDirty() {
        return isDirtyRef.current;
      },
      resetSnapshot,
    } as FormInstanceState<T>;
  }, [
    form,
    validationTiming,
    isSubmitting,
    submit,
    clearError,
    clearFieldErrors,
    getValues,
    setError,
    registerFieldRef,
    getFieldRef,
    unregisterFieldRef,
    scrollToField,
    scrollNodeToScreenCenter,
    syncScrollOffset,
    registerScrollViewRef,
    queue,
    resetSnapshot,
  ]);

  useImperativeHandle(ref, () => instanceState, [instanceState]);

  return <FormProvider value={instanceState}>{children}</FormProvider>;
};

import { useBoolean } from 'ahooks';
import React, {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import { logError } from "../../../utils/system/logger";

import { AppDrawer, AppDrawerProps } from './AppDrawer';

const LOG_TAG = 'Drawer';

/**
 * Drawer 配置接口
 */
export interface DrawerConfig extends Omit<
  AppDrawerProps,
  'visible' | 'onClose'
> {
  /** 关闭时的回调 */
  onClose?: () => void;
}

/**
 * Drawer Context 接口
 */
interface DrawerContextValue {
  /** 显示 Drawer */
  showDrawer: (config: DrawerConfig) => void;
  /** 隐藏当前 Drawer */
  hideDrawer: () => void;
  /** 当前是否显示 Drawer */
  isDrawerVisible: boolean;
}

const DrawerContext = createContext<DrawerContextValue | undefined>(undefined);

/**
 * Drawer Provider 组件
 */
export function DrawerProvider({ children }: { children: ReactNode }) {
  const [drawerConfig, setDrawerConfig] = useState<DrawerConfig | null>(null);
  const [isVisible, { set: setVisible }] = useBoolean(false);

  const showDrawer = useCallback(
    (config: DrawerConfig) => {
      setDrawerConfig(config);
      setVisible(true);
    },
    [setVisible],
  );

  const hideDrawer = useCallback(() => setVisible(false), [setVisible]);

  const handleClosed = useCallback(() => {
    // 复用 AppDrawer 的真实退场完成事件；重开会使旧动画会话失效。
    // 先清理再通知，允许调用方在 onClosed 中顺序打开下一抽屉。
    setDrawerConfig(null);
    drawerConfig?.onClosed?.();
  }, [drawerConfig]);

  const handleClose = useCallback(() => {
    if (drawerConfig?.onClose) {
      drawerConfig.onClose();
    }
    hideDrawer();
  }, [drawerConfig, hideDrawer]);

  // 注册全局 showDrawer 和 hideDrawer 函数
  useEffect(() => {
    registerGlobalShowDrawer(showDrawer);
    registerGlobalHideDrawer(hideDrawer);
    return () => {
      registerGlobalShowDrawer(() => {});
      registerGlobalHideDrawer(() => {});
    };
  }, [showDrawer, hideDrawer]);

  const value: DrawerContextValue = {
    showDrawer,
    hideDrawer,
    isDrawerVisible: isVisible,
  };

  return (
    <DrawerContext.Provider value={value}>
      {children}
      {drawerConfig && (
        <AppDrawerWrapper
          visible={isVisible}
          config={drawerConfig}
          onClose={handleClose}
          onClosed={handleClosed}
        />
      )}
    </DrawerContext.Provider>
  );
}

/**
 * AppDrawer 包装组件
 */
function AppDrawerWrapper({
  visible,
  config,
  onClose,
  onClosed,
}: {
  visible: boolean;
  config: DrawerConfig;
  onClose: () => void;
  onClosed: () => void;
}) {
  return (
    <AppDrawer
      {...config}
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
    />
  );
}

/**
 * useDrawer Hook
 *
 * 用于在组件中访问 Drawer 功能
 *
 * @example
 * ```tsx
 * const { showDrawer, hideDrawer } = useDrawer();
 *
 * showDrawer({
 *   title: '标题',
 *   children: <Text>内容</Text>,
 * });
 * ```
 */
export function useDrawer() {
  const context = useContext(DrawerContext);

  if (!context) {
    throw new Error('useDrawer must be used within a DrawerProvider');
  }

  return context;
}

/**
 * showDrawer 快捷函数
 *
 * 可以直接导入使用，无需 Hook
 *
 * @example
 * ```tsx
 * import { showDrawer } from '@/components/molecules/app-drawer/DrawerContext';
 *
 * showDrawer({
 *   title: '标题',
 *   children: <Text>内容</Text>,
 * });
 * ```
 */
let globalShowDrawer: ((config: DrawerConfig) => void) | null = null;
let globalHideDrawer: (() => void) | null = null;

export function registerGlobalShowDrawer(fn: (config: DrawerConfig) => void) {
  globalShowDrawer = fn;
}

export function registerGlobalHideDrawer(fn: () => void) {
  globalHideDrawer = fn;
}

export function showDrawer(config: DrawerConfig) {
  if (!globalShowDrawer) {
    logError(
      LOG_TAG,
      'showDrawer is not available. Make sure DrawerProvider is mounted.',
    );
    return;
  }
  globalShowDrawer(config);
}

export function hideDrawer() {
  if (!globalHideDrawer) {
    logError(
      LOG_TAG,
      'hideDrawer is not available. Make sure DrawerProvider is mounted.',
    );
    return;
  }
  globalHideDrawer();
}

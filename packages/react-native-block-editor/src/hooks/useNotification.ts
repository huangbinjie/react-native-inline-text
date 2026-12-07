/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Standalone RTE host implementation for useNotification.
 */
import { Alert } from 'react-native';

export interface NotificationOptions {
  description?: unknown;
  duration?: number;
  showCloseButton?: boolean;
  onClose?: () => void;
}

function show(title: string, options?: string | NotificationOptions) {
  const description = typeof options === 'string' ? options : options?.description;
  Alert.alert(title, typeof description === 'string' ? description : undefined);
}

export function useNotification() {
  return { error: show, success: show, warning: show, info: show };
}

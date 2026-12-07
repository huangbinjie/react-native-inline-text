/**
 * @author zhengzhu-1m
 * @date 2026-11-17
 * @description 复制图标与整块地址共用的复制动作、通知及回调；不改变复制原值。
 */
import { useMemoizedFn } from 'ahooks';
import { useTranslation } from 'react-i18next';
import type { GestureResponderEvent } from 'react-native';

import { type ClipboardSuccessLevel, useClipboard } from "./useClipboard";

/** Toast 可换行，但长地址仍需限长；仅截通知，剪贴板始终写入完整值。 */
const CLIPBOARD_TOAST_TEXT_MAX = 48;

export interface CopyTextOptions {
  text: string;
  disabled?: boolean;
  successMessage?: string;
  successLevel?: ClipboardSuccessLevel;
  onCopySuccess?: () => void;
  onCopyError?: (error: Error) => void;
}

export function useCopyText({
  text,
  disabled = false,
  successMessage,
  successLevel = 'success',
  onCopySuccess,
  onCopyError,
}: CopyTextOptions) {
  const { t } = useTranslation();
  const { copy } = useClipboard();
  return useMemoizedFn((event?: GestureResponderEvent) => {
    event?.stopPropagation();
    if (disabled) return;
    const toastText =
      text.length > CLIPBOARD_TOAST_TEXT_MAX
        ? `${text.slice(0, CLIPBOARD_TOAST_TEXT_MAX - 1)}…`
        : text;
    return copy(text, {
      successLevel,
      successMessage:
        successMessage ?? t('TextCopiedToClipboard', { text: toastText }),
      successOptions: { showCloseButton: false },
      onSuccess: onCopySuccess,
      onError: onCopyError,
    });
  });
}

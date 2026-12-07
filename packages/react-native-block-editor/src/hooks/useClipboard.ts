import { useMemoizedFn } from 'ahooks';
import { useTranslation } from 'react-i18next';

import Clipboard from '@react-native-clipboard/clipboard';

import { ERROR_MESSAGES } from "../constants/errorMessages";
import {
  type NotificationOptions,
  useNotification,
} from "./useNotification";
import { logDebug, logError } from "../utils/system/logger";

const LOG_TAG = 'Clipboard';

/** 成功反馈级别 */
export type ClipboardSuccessLevel = 'success' | 'info' | 'none';

export interface CopyOptions {
  /** 成功时的反馈级别，默认 'none'（静默成功） */
  successLevel?: ClipboardSuccessLevel;
  /** 成功通知标题（已翻译文案）。successLevel !== 'none' 时必填 */
  successMessage?: string;
  /** 成功通知附加选项（description/showCloseButton 等） */
  successOptions?: NotificationOptions;
  /** 错误通知标题覆盖（已翻译文案）。不传则用 t(error:ClipboardError) */
  errorMessage?: string;
  /** 错误通知选项覆盖。不传则用 { description: t(error:ClipboardCopyError) } */
  errorOptions?: NotificationOptions;
  /** 成功回调（在通知展示后触发） */
  onSuccess?: () => void;
  /** 失败回调（错误通知已由 hook 统一处理） */
  onError?: (error: Error) => void;
}

/**
 * 剪贴板写入 hook：封装 setString + 统一错误处理 + 可配置成功反馈 + 统一日志。
 *
 * 不封装读取（getString/hasString）——读取场景差异大（提取数字、类型检测），
 * 直接 import Clipboard 使用即可。
 *
 * 用法：
 *   const { copy } = useClipboard();
 *   await copy('hello', {
 *     successLevel: 'success',
 *     successMessage: t('TextCopiedToClipboard', { text: 'hello' }),
 *   });
 *   const ok = await copy(text); // 失败自动弹 error 通知 + logError
 */
export function useClipboard() {
  const { t } = useTranslation();
  const notification = useNotification();

  const copy = useMemoizedFn(
    async (text: string, options: CopyOptions = {}): Promise<boolean> => {
      const {
        successLevel = 'none',
        successMessage,
        successOptions,
        errorMessage,
        errorOptions,
        onSuccess,
        onError,
      } = options;

      try {
        // setString 类型签名返回 void，但 RN bridge 会把原生异常包成 rejected Promise，
        // await 仍能捕获（项目既有用法均如此 await）
        await Clipboard.setString(text);

        logDebug(LOG_TAG, 'Copied to clipboard', { length: text.length });

        if (successLevel !== 'none' && successMessage) {
          if (successLevel === 'success') {
            notification.success(successMessage, successOptions);
          } else {
            notification.info(successMessage, successOptions);
          }
        }

        onSuccess?.();
        return true;
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));

        logError(LOG_TAG, 'Failed to copy to clipboard', err);

        notification.error(
          errorMessage ?? t(ERROR_MESSAGES.COMMON_CLIPBOARD_ERROR),
          errorOptions ?? {
            description: t(ERROR_MESSAGES.COMMON_CLIPBOARD_COPY_ERROR),
          },
        );

        onError?.(err);
        return false;
      }
    },
  );

  return { copy };
}

/**
 * @author zhengzhu-1m
 * @date 2026-11-17
 * @description 纯复制图标按钮；与 CopyableText 的整块复制共用 useCopyText。
 */
import { useTranslation } from 'react-i18next';

import { type CopyTextOptions, useCopyText } from "../../hooks/useCopyText";

import { Copy2LineIcon } from '../atoms/icons/Copy2LineIcon';
import type { ButtonVariant } from '../atoms/ui/AppButton';
import { AppIconButton, type IconButtonSize } from '../atoms/ui/AppIconButton';

interface CopyButtonProps extends CopyTextOptions {
  /** 按钮尺寸，默认 'sm' */
  size?: IconButtonSize;
  /** 按钮变体，默认 'text' */
  variant?: ButtonVariant;
  /** 图标颜色，disabled 时沿用按钮禁用色 */
  iconColor?: string;
  testID?: string;
}

export function CopyButton({
  text,
  disabled = false,
  size = 'sm',
  variant = 'text',
  iconColor,
  successMessage,
  successLevel,
  onCopySuccess,
  onCopyError,
  testID = 'copy-btn',
}: CopyButtonProps) {
  const { t } = useTranslation();
  const handleCopy = useCopyText({
    text,
    disabled,
    successMessage,
    successLevel,
    onCopySuccess,
    onCopyError,
  });
  return (
    <AppIconButton
      testID={testID}
      accessibilityLabel={t('Copy')}
      disabled={disabled}
      icon={Copy2LineIcon}
      size={size}
      variant={variant}
      iconColor={iconColor}
      onPress={handleCopy}
    />
  );
}

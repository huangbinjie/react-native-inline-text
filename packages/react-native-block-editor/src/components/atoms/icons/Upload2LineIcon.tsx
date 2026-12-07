/**
 * @author tiancheng-1m
 * @date 2026-11-12
 * @description Upload arrow and tray icon using the existing MingCute asset.
 */
import Upload2LineSvg from "../../../assets/svgs/icons/file/upload_2_line.svg";

import { AppIcon, type AppIconProps } from '../ui/AppIcon';

export const Upload2LineIcon = (restProps: AppIconProps) => {
  return <AppIcon {...restProps} Icon={Upload2LineSvg} />;
};

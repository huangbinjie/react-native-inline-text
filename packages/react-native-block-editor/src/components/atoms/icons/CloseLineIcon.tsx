import CloseLineSvg from "../../../assets/svgs/icons/system/close_line.svg";

import { AppIcon, AppIconProps } from '../ui/AppIcon';

export const CloseLineIcon = (props: AppIconProps) => {
  return <AppIcon {...props} Icon={CloseLineSvg} />;
};

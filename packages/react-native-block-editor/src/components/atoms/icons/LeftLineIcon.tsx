import LeftLineSvg from "../../../assets/svgs/icons/arrow/left_line.svg";

import { AppIcon, AppIconProps } from '../ui/AppIcon';

export const LeftLineIcon = (props: AppIconProps) => {
  return <AppIcon {...props} Icon={LeftLineSvg} />;
};

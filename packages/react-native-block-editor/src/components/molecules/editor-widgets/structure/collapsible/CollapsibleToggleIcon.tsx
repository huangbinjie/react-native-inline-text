/**
 * @author 黄斌杰
 * @date 2026-10-20
 * @description Shared plain plus/minus and up/down icons for collapsible states.
 */
import type { ColorValue } from 'react-native';

import DownLineSvg from "../../../../../assets/svgs/icons/arrow/down_line.svg";
import UpLineSvg from "../../../../../assets/svgs/icons/arrow/up_line.svg";
import AddLineSvg from "../../../../../assets/svgs/icons/system/add_line.svg";
import MinimizeLineSvg from "../../../../../assets/svgs/icons/system/minimize_line.svg";
import { AppIcon } from "../../../../atoms/ui/AppIcon";
import { colors } from "../../../../../themes/appTheme";

// Web: apps/web-common/components-ui/lexical/nodes/collapsible/
// constants/CollapsibleToggleIcomMapping.ts:10 and CollapsibleToggleButton.tsx:84.
export function CollapsibleToggleIcon({
  buttonType,
  open,
  color = colors.shades[900],
  size = 'lg',
}: {
  buttonType?: string | null;
  open: boolean;
  color?: ColorValue;
  size?: number | 'lg';
}) {
  let Icon = AddLineSvg;
  if (buttonType === 'Arrow') {
    Icon = open ? UpLineSvg : DownLineSvg;
  } else if (open) {
    Icon = MinimizeLineSvg;
  }
  return <AppIcon color={color} Icon={Icon} size={size} />;
}

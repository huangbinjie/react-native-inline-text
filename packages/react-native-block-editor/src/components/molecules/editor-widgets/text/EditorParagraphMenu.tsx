/**
 * @author 黄斌杰
 * @date 2026-11-13
 * @description Paragraph alignment choices in the compact Format panel.
 */
import AlignCenterLineSvg from "../../../../assets/svgs/icons/editor/align_center_line.svg";
import AlignLeftLineSvg from "../../../../assets/svgs/icons/editor/align_left_line.svg";
import AlignRightLineSvg from "../../../../assets/svgs/icons/editor/align_right_line.svg";
import ListCollapseLineSvg from "../../../../assets/svgs/icons/editor/list_collapse_line.svg";
import { AppIcon } from "../../../atoms/ui/AppIcon";
import { AppPressable } from "../../../atoms/ui/AppPressable";
import { DropdownMenu } from "../../dropdown-menu/DropdownMenu";
import type { EditorTextAlign } from "../../editor/core/text/types";

import { styles } from './typographyDrawerStyles';

const ALIGNMENT = {
  left: AlignLeftLineSvg,
  center: AlignCenterLineSvg,
  right: AlignRightLineSvg,
};

export function EditorParagraphMenu({
  align,
  onSelectAlign,
}: {
  align: EditorTextAlign;
  onSelectAlign: (align: EditorTextAlign) => void;
}) {
  return (
    <DropdownMenu
      containerStyle={styles.paragraphMenu}
      disableTriggerPress
      items={(Object.keys(ALIGNMENT) as EditorTextAlign[]).map(value => ({
        id: value,
        title: `Align ${value}`,
        icon: <AppIcon Icon={ALIGNMENT[value]} size={20} />,
        selected: align === value,
        onPress: () => onSelectAlign(value),
      }))}
      placement="top"
      trigger={open => (
        <AppPressable
          accessibilityLabel="Text alignment"
          accessibilityRole="button"
          onPress={open}
          style={styles.actionTile}
        >
          <AppIcon Icon={ListCollapseLineSvg} size={24} />
        </AppPressable>
      )}
    />
  );
}

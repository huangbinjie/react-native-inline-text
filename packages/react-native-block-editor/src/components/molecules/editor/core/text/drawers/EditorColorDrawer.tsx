/**
 * @author zhengzhu
 * @date 2026-10-15
 * @description 编辑器文字颜色抽屉兼容入口。既有色板实现原样上提至通用 ColorPickerDrawer，
 *              保留所有原 props、默认文案及编辑器调用路径；无业务类型/数据进入内核。
 */
import {
  ColorPickerDrawer,
  type ColorPickerDrawerProps,
} from "../../../../ColorPickerDrawer";

export function EditorColorDrawer({ ...restProps }: ColorPickerDrawerProps) {
  return <ColorPickerDrawer {...restProps} />;
}

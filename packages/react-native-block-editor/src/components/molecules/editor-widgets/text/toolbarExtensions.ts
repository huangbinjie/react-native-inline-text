/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-08
 * @description Host-provided actions and background for the default text toolbar.
 */
import type { ComponentProps, ComponentType, FC } from "react";
import type { SvgProps } from "react-native-svg";
import type { NativeBlurView } from "../../../../utils/bridges/blurView";

export interface TextToolbarAction {
  accessibilityLabel: string;
  Icon: FC<SvgProps>;
  onPress: () => void;
  disabled?: boolean;
  dividerBefore?: boolean;
}

export type TextToolbarBackgroundProps = Omit<
  ComponentProps<typeof NativeBlurView>,
  "blurStyle" | "variant"
> & {
  blurStyle?: "regular" | "dark" | "light" | "extraLight";
  variant?: "blur" | "glass";
};

export interface TextToolbarExtensions {
  toolbarActions?: readonly TextToolbarAction[];
  ToolbarBackground?: ComponentType<TextToolbarBackgroundProps>;
}

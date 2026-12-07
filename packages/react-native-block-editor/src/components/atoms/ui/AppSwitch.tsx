import { useUpdateEffect } from 'ahooks';
import React, { useCallback } from 'react';
import { StyleProp, StyleSheet, TextStyle, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors } from "../../../themes/appTheme";

import { AppPressable, type AppPressableProps } from './AppPressable';
import { Typography } from './Typography';

const THUMB_TRAVEL = 24;
const COMPACT_THUMB_TRAVEL = 23;
const SLIDE_DURATION = 200;
const FADE_DURATION = 67;
const EASING = Easing.out(Easing.cubic);

export interface AppSwitchProps extends Omit<
  AppPressableProps,
  'children' | 'onPress'
> {
  /** Label-free 51 × 28 switch with a round thumb. */
  compact?: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
  labelStyle?: StyleProp<TextStyle>;
  onValueChange: (value: boolean) => void;
  style?: StyleProp<ViewStyle>;
  value: boolean;
}

export function AppSwitch({
  compact = false,
  activeLabel = 'On',
  inactiveLabel = 'Off',
  disabled = false,
  labelStyle,
  onValueChange,
  style,
  value,
  ...restProps
}: AppSwitchProps) {
  const isDisabled = Boolean(disabled);

  const thumbTravel = compact ? COMPACT_THUMB_TRAVEL : THUMB_TRAVEL;
  const thumbTranslateX = useSharedValue(value ? thumbTravel : 0);
  const textOpacity = useSharedValue(1);
  useUpdateEffect(() => {
    textOpacity.value = 0;

    thumbTranslateX.value = withTiming(
      value ? thumbTravel : 0,
      { duration: SLIDE_DURATION, easing: EASING },
      finished => {
        if (finished) {
          textOpacity.value = withTiming(1, { duration: FADE_DURATION });
        }
      },
    );
  }, [thumbTravel, thumbTranslateX, textOpacity, value]);

  const handlePress = useCallback(() => {
    if (isDisabled) {
      return;
    }

    onValueChange(!value);
  }, [isDisabled, onValueChange, value]);

  const animatedThumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbTranslateX.value }],
  }));

  const animatedTextStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
  }));

  const animatedBgStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      thumbTranslateX.value,
      [0, thumbTravel],
      [colors.shades[300], compact ? colors.green[700] : colors.green[600]],
    ),
  }));

  return (
    <AppPressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={handlePress}
      style={[
        styles.track,
        compact && styles.compactTrack,
        isDisabled && styles.trackDisabled,
        style,
      ]}
      {...restProps}
    >
      <Animated.View style={[styles.trackBg, animatedBgStyle]} />
      <Animated.View
        style={[
          styles.thumb,
          compact && styles.compactThumb,
          animatedThumbStyle,
        ]}
      >
        {!compact && (
          <Animated.View style={animatedTextStyle}>
            <Typography
              color={colors.shades[900]}
              style={labelStyle}
              variant="body4"
              weight="lg"
            >
              {value ? activeLabel : inactiveLabel}
            </Typography>
          </Animated.View>
        )}
      </Animated.View>
    </AppPressable>
  );
}

const styles = StyleSheet.create({
  thumb: {
    alignItems: 'center',
    backgroundColor: colors.white.a100,
    borderRadius: 11,
    height: 22,
    justifyContent: 'center',
    minWidth: 32,
    paddingHorizontal: 4,
  },
  track: {
    alignItems: 'flex-start',
    borderRadius: 13,
    height: 26,
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 2,
    width: 60,
  },
  trackBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  compactTrack: {
    borderRadius: 14,
    height: 28,
    width: 51,
  },
  compactThumb: {
    borderRadius: 12,
    height: 24,
    minWidth: 24,
    paddingHorizontal: 0,
    shadowColor: colors.shades[900],
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  trackDisabled: {
    opacity: 0.5,
  },
});

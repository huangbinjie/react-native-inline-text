import { useAtomValue } from 'jotai';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';

import { AppPressable } from "../../atoms/ui/AppPressable";
import { Typography } from "../../atoms/ui/Typography";
import { useIsFloatingKeyboard } from "../../../hooks/device/useIsFloatingKeyboard";
import { IS_IPAD } from "../../../hooks/device/useIsTablet";
import { doneKeyboardAccessoryAtom } from "../../../store";
import { colors } from "../../../themes/appTheme";
import { logDebug } from "../../../utils/system/logger";

const IOS_KEYBOARD_DONE_COLOR = '#3379F7';
export const DONE_KEYBOARD_ACCESSORY_VISIBLE_HEIGHT = IS_IPAD ? 0 : 42;
const ROUNDED_KEYBOARD_OVERLAP = 11;
const KEYBOARD_ACCESSORY_HEIGHT =
  DONE_KEYBOARD_ACCESSORY_VISIBLE_HEIGHT + ROUNDED_KEYBOARD_OVERLAP;

export function DoneKeyboardAccessory() {
  const label = useAtomValue(doneKeyboardAccessoryAtom);
  const isFloatingKeyboard = useIsFloatingKeyboard();

  if (Platform.OS !== 'ios' || isFloatingKeyboard || IS_IPAD) {
    return null;
  }

  return (
    <KeyboardStickyView
      offset={{
        closed: KEYBOARD_ACCESSORY_HEIGHT,
        opened: ROUNDED_KEYBOARD_OVERLAP,
      }}
      style={styles.stickyContainer}
    >
      {label != null && (
        <View style={styles.container}>
          <AppPressable
            testID="keyboard-done-btn"
            hitSlop={8}
            onPress={() => {
              if (__DEV__) logDebug('KeyboardAccessory', 'done-press');
              Keyboard.dismiss();
            }}
            style={styles.button}
          >
            <Typography
              color={IOS_KEYBOARD_DONE_COLOR}
              lineHeight={20 / 15}
              style={styles.buttonText}
              weight={700}
            >
              {label}
            </Typography>
          </AppPressable>
        </View>
      )}
    </KeyboardStickyView>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 20,
    width: 60,
  },
  buttonText: {
    fontSize: 15,
    letterSpacing: -0.24,
    textAlign: 'center',
  },
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    height: KEYBOARD_ACCESSORY_HEIGHT,
    backgroundColor: colors.white.a100,
    paddingHorizontal: 10,
    paddingBottom: ROUNDED_KEYBOARD_OVERLAP,
    borderTopWidth: 1,
    borderColor: colors.black.a5,
  },
  stickyContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});

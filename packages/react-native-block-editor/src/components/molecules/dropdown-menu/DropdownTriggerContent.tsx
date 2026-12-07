/**
 * @author zhengzhu-1m
 * @date 2026-11-30
 * @description Shared dropdown trigger layout: the label shrinks before the trailing control.
 */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

export function DropdownTriggerContent({
  label,
  trailing,
}: {
  label: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <>
      <View style={styles.label}>{label}</View>
      {trailing && <View style={styles.trailing}>{trailing}</View>}
    </>
  );
}

const styles = StyleSheet.create({
  label: { minWidth: 0, flexGrow: 1, flexShrink: 1, overflow: 'hidden' },
  trailing: { flexShrink: 0 },
});

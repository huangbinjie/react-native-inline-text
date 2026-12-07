/**
 * @author zhengzhu-1m
 * @date 2026-11-12
 * @description Neutral, compact search/action/info header shared by list drawers and stack content.
 */
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { sizes } from "../../../themes/appTheme";

export interface SearchDrawerHeaderProps extends Omit<ViewProps, 'children'> {
  /** Existing Search node; its value, commit policy and lifetime remain caller-owned. */
  searchSlot: ReactNode;
  /** Optional same-row actions, e.g. Selected or Filter. */
  actionSlot?: ReactNode;
  /** Optional compact full-width information below search; omitted content leaves no gap. */
  searchInfoSlot?: ReactNode;
  /** Vertical spacing between the search row and the optional information. */
  searchInfoGap?: number;
}

export function SearchDrawerHeader({
  searchSlot,
  actionSlot,
  searchInfoSlot,
  searchInfoGap = sizes.xs,
  style,
  ...restProps
}: SearchDrawerHeaderProps) {
  return (
    <View {...restProps} style={[styles.header, style]}>
      <View style={styles.row}>
        <View style={styles.search}>{searchSlot}</View>
        {actionSlot != null && actionSlot !== false ? actionSlot : null}
      </View>
      {searchInfoSlot != null && searchInfoSlot !== false ? (
        <View style={{ marginTop: searchInfoGap }}>{searchInfoSlot}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Horizontal inset belongs to the actual drawer/stack host, never a second layer here.
  header: { paddingTop: sizes.sm, paddingBottom: sizes.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: sizes.sm },
  // No flex on the Search itself: column flex:1 would collapse an auto-height input host.
  search: { flex: 1, minWidth: 0 },
});

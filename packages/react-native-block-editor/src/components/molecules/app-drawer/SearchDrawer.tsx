/**
 * @author zhengzhu-1m
 * @date 2026-11-12
 * @description Sticky search/actions/optional info above one genuinely virtualized drawer list.
 */
import { StyleSheet } from 'react-native';

import { FlatListDrawer, type FlatListDrawerProps } from './FlatListDrawer';
import {
  SearchDrawerHeader,
  type SearchDrawerHeaderProps,
} from './SearchDrawerHeader';

export interface SearchDrawerProps<T>
  extends
    Omit<FlatListDrawerProps<T>, 'subHeader' | 'subHeaderStyle'>,
    Pick<
      SearchDrawerHeaderProps,
      'searchSlot' | 'actionSlot' | 'searchInfoSlot' | 'searchInfoGap'
    > {
  /** Host inset override, e.g. 20pt menu rows; default remains the drawer's 16pt. */
  searchHeaderStyle?: FlatListDrawerProps<T>['subHeaderStyle'];
}

export function SearchDrawer<T>({
  searchSlot,
  actionSlot,
  searchInfoSlot,
  searchInfoGap,
  searchHeaderStyle,
  height = '90%',
  contentContainerStyle,
  ...restProps
}: SearchDrawerProps<T>) {
  return (
    <FlatListDrawer
      {...restProps}
      height={height}
      subHeader={
        <SearchDrawerHeader
          searchSlot={searchSlot}
          actionSlot={actionSlot}
          searchInfoSlot={searchInfoSlot}
          searchInfoGap={searchInfoGap}
        />
      }
      subHeaderStyle={searchHeaderStyle}
      // The fixed header already owns the search-to-list gap; don't add body top padding again.
      contentContainerStyle={[styles.listContent, contentContainerStyle]}
    />
  );
}

const styles = StyleSheet.create({ listContent: { paddingTop: 0 } });

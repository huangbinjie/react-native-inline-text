/**
 * @author Bin Huang
 * @date 2026-12-07
 * @description Editor color drawer keeps its generic title and removal action.
 */
import React from 'react';
import { EditorColorDrawer } from '@rte-test/core/text/drawers/EditorColorDrawer';
import { fireEvent, render } from '@test-harness/rteRender';

// Keep the real color drawer logic while isolating native drawer presentation.
jest.mock('@package-test/components/molecules/app-drawer/AppDrawer', () => {
  const { Text } = require('react-native');
  return {
    AppDrawer: ({
      visible,
      title,
      footer,
    }: {
      visible: boolean;
      title: string;
      footer: React.ReactNode;
    }) =>
      visible ? (
        <>
          <Text>{title}</Text>
          {footer}
        </>
      ) : null,
  };
});

it('keeps the Text color title and removes an existing color', () => {
  const onRemove = jest.fn();
  const view = render(
    <EditorColorDrawer
      visible
      color="#123456"
      existingColor="#123456"
      onChangeColor={jest.fn()}
      onClose={jest.fn()}
      onSubmit={jest.fn()}
      onRemove={onRemove}
      recentColors={['#123456']}
    />,
  );
  expect(view.getByText('Text color')).toBeTruthy();
  fireEvent.press(view.getByText('Remove color'));
  expect(onRemove).toHaveBeenCalledTimes(1);
});

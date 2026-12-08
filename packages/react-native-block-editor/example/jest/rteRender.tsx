import React from 'react';
import { RteDefinitionsProvider } from 'react-native-block-editor';
import { Portal } from 'react-native-paper';
import { RteEditorUiProvider } from 'react-native-block-editor/controls';
import { TextEditingControls } from './ui/TextEditingControls';
import { EditorColorDrawer } from './ui/EditorColorDrawer';
import { EditorLinkDrawer } from './ui/EditorLinkDrawer';
import { EditorInsertBlockDrawer } from './ui/EditorInsertBlockDrawer';

const editorUi = {
  TextControls: TextEditingControls,
  ColorDrawer: EditorColorDrawer,
  LinkDrawer: EditorLinkDrawer,
  InsertBlockDrawer: EditorInsertBlockDrawer,
};

import { render as nativeRender } from '@testing-library/react-native';

import { defaultEditorWidgetDefinitions as editorWidgetDefinitions } from 'react-native-block-editor';

const PortalHost = Portal.Host;

export * from '@testing-library/react-native';

/** Keep custom registry fixtures isolated while supplying the real native host. */
export function withPortalHost({ children }: React.PropsWithChildren) {
  return <PortalHost>{children}</PortalHost>;
}

export function render(
  ui: React.ReactElement,
  options?: Parameters<typeof nativeRender>[1],
) {
  const Caller = options?.wrapper;
  const Wrapper = ({ children }: React.PropsWithChildren) => (
    <RteDefinitionsProvider definitions={editorWidgetDefinitions}>
      <RteEditorUiProvider value={editorUi}>
        {Caller ? <Caller>{children}</Caller> : children}
      </RteEditorUiProvider>
    </RteDefinitionsProvider>
  );
  return nativeRender(ui, { ...options, wrapper: Wrapper });
}

/** Real editors mount a focus-only input in Portal; viewers need no native host. */
export function renderWithPortal(
  ui: React.ReactElement,
  options?: Parameters<typeof nativeRender>[1],
) {
  const Caller = options?.wrapper;
  const Wrapper = ({ children }: React.PropsWithChildren) => (
    <PortalHost>{Caller ? <Caller>{children}</Caller> : children}</PortalHost>
  );
  return render(ui, { ...options, wrapper: Wrapper });
}

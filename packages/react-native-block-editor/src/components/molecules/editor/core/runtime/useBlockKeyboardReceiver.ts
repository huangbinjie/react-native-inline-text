/**
 * Own a focus-only keyboard receiver without serializing it as document content.
 * @author Bin Huang
 * @date 2026-11-02
 */
import { useMemoizedFn } from 'ahooks';
import { type RefObject, useLayoutEffect, useMemo } from 'react';
import type { TextInputInstance } from 'react-native';

import type { EditorTextSelectionRange } from '../../edit/types';
import {
  FULL_CAPABILITIES,
  useBlockRegistryActions,
} from '../context/EditorBlockRegistryContext';
import type { WidgetRuntimeContext } from '../registry/types';
import { DEFAULT_EDITOR_TEXT_STYLE } from '../text/constants';
import { WidgetRuntimeContextImpl } from './WidgetRuntimeContext';
import type {
  ContentInsertionTarget,
  EditableRegionController,
} from './controllers';

/** The scope supplies stable document callbacks; native focus stays in the registry. */
export function useBlockKeyboardReceiver(
  id: string,
  parent: WidgetRuntimeContext,
  input: RefObject<TextInputInstance | null>,
  onDelete: () => void,
  onCapture: () => ContentInsertionTarget | null,
  onRestore: (
    position: number,
    selection: EditorTextSelectionRange | null,
  ) => void,
) {
  const { register, unregister, setFocusedId } = useBlockRegistryActions();
  const runtime = useMemo(
    () => new WidgetRuntimeContextImpl(id, 'block-input'),
    [id],
  );
  useLayoutEffect(() => {
    runtime.createRegion(id, []);
    const detach = parent.attachChildRuntime(runtime);
    return () => {
      detach();
      runtime.dispose();
    };
  }, [parent, runtime, id]);
  const focus = useMemoizedFn(() => {
    setFocusedId(id);
    input.current?.focus();
  });
  const blur = useMemoizedFn(() => input.current?.blur());
  const controller = useMemo<EditableRegionController>(
    () => ({
      id,
      type: 'block',
      ref: null,
      capabilities: { ...FULL_CAPABILITIES, formatting: false, indent: false },
      getData: () => ({
        text: '',
        runs: [],
        style: DEFAULT_EDITOR_TEXT_STYLE,
        defaultStyle: DEFAULT_EDITOR_TEXT_STYLE,
      }),
      getSelection: () => null,
      setSelection: () => {},
      persist: () => {},
      focus,
      blur,
      commands: { deleteBlock: onDelete, captureInsertionTarget: onCapture },
      restoreContentFocus: onRestore,
    }),
    [id, focus, blur, onDelete, onCapture, onRestore],
  );
  useLayoutEffect(() => {
    register(controller);
    return () => unregister(controller);
  }, [register, unregister, controller]);
  return controller;
}

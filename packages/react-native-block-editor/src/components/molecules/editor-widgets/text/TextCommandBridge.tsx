/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-08
 * @description Binds default text commands to the active document and text region.
 */
import { useImperativeHandle } from 'react';

import { useEditorCommands } from '../../editor/core/context/EditorCommandsContext';
import type { TextCommandBridgeProps } from '../../editor/core/text/textControls';

import { useTypographyDrawerHandlers } from './useTypographyDrawerHandlers';

export function TextCommandBridge({ ref, session, children }: TextCommandBridgeProps) {
  const { blocks, getBlocks, setHasChangesTrue, updateBlocks } = useEditorCommands();
  const commands = useTypographyDrawerHandlers({
    ...session,
    blocks,
    getBlocks,
    setHasChangesTrue,
    updateBlocks,
  });
  useImperativeHandle(ref, () => commands);
  return children(commands);
}

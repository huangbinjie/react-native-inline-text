import { EnrichedTextSurface } from 'react-native-block-editor/editor/core/runtime/EnrichedTextSurface';
import type { EditorTextInputHandle } from 'react-native-block-editor/editor/core/text/inlineTextInputTypes';

import { EditableRegionInstance } from '@rte-test/core/runtime/EditableRegionInstance';

function createInput() {
  return {
    blur: jest.fn(),
    focus: jest.fn(),
    setSelection: jest.fn(),
    setTypingColor: jest.fn(),
    setValue: jest.fn(),
    toggleBold: jest.fn(),
  } as unknown as EditorTextInputHandle;
}

describe('EditableRegionInstance', () => {
  it('delegates focus and selection to the attached surface', () => {
    const input = createInput();
    const surface = new EnrichedTextSurface({ current: input });
    const region = new EditableRegionInstance('block-1', 'main', ['text']);

    region.attachSurface(surface);
    region.focus();
    region.setSelection({ start: 1, end: 3 });

    expect(input.focus).toHaveBeenCalledTimes(1);
    expect(input.setSelection).toHaveBeenCalledWith({ start: 1, end: 3 });
    expect(region.getSelection()).toEqual({ start: 1, end: 3 });
    expect(region.isFocused()).toBe(true);
  });

  it('detaches the surface and stops forwarding imperative commands', () => {
    const input = createInput();
    const surface = new EnrichedTextSurface({ current: input });
    const region = new EditableRegionInstance('block-1', 'main', []);

    region.attachSurface(surface);
    region.detachSurface();
    region.focus();
    region.setSelection({ start: 0, end: 0 });

    expect(input.focus).not.toHaveBeenCalled();
    expect(input.setSelection).not.toHaveBeenCalled();
    expect(region.isFocused()).toBe(true);
  });
});

describe('EnrichedTextSurface', () => {
  it('resolves the latest native instance when a ref is replaced', () => {
    const firstInput = createInput();
    const nextInput = createInput();
    const inputRef = { current: firstInput };
    const surface = new EnrichedTextSurface(inputRef);

    surface.attach();
    inputRef.current = nextInput;
    surface.focus();

    expect(firstInput.focus).not.toHaveBeenCalled();
    expect(nextInput.focus).toHaveBeenCalledTimes(1);
  });

  it('does not run a queued command after detach', () => {
    const input = createInput();
    const inputRef = { current: input };
    const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
    const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
    const requestFrame = jest.fn((_callback: (time: number) => void) => 1);
    globalThis.requestAnimationFrame = requestFrame;
    globalThis.cancelAnimationFrame = jest.fn() as typeof cancelAnimationFrame;

    const surface = new EnrichedTextSurface(inputRef);
    surface.attach();
    surface.focusLater();
    surface.detach();
    const [queuedCallback] = requestFrame.mock.calls[0];
    queuedCallback(0);

    expect(input.focus).not.toHaveBeenCalled();
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  });
});

import type React from 'react';
import { codegenNativeCommands, codegenNativeComponent } from 'react-native';
import type { CodegenTypes, ColorValue, HostComponent, ViewProps } from 'react-native';

type PayloadEvent = Readonly<{ payload: string }>;
type ContentHeightEvent = Readonly<{ height: CodegenTypes.Float }>;

interface NativeProps extends ViewProps {
  initialContent?: string;
  defaultTextStyle?: string;
  selectionColor?: ColorValue;
  autoFocus?: boolean;
  editable?: CodegenTypes.WithDefault<boolean, true>;
  singleLine?: boolean;
  placeholder?: string;
  placeholderTextColor?: ColorValue;
  scrollEnabled?: CodegenTypes.WithDefault<boolean, true>;
  spellCheck?: CodegenTypes.WithDefault<boolean, true>;
  interceptStructuralKeys?: boolean;
  interceptHtmlPaste?: boolean;
  onDocumentChange?: CodegenTypes.DirectEventHandler<PayloadEvent>;
  onSelectionState?: CodegenTypes.DirectEventHandler<PayloadEvent>;
  onContentHeight?: CodegenTypes.DirectEventHandler<ContentHeightEvent>;
}

type Component = HostComponent<NativeProps>;
interface NativeCommands {
  focus: (view: React.ElementRef<Component>) => void;
  blur: (view: React.ElementRef<Component>) => void;
  setSelection: (view: React.ElementRef<Component>, start: CodegenTypes.Int32, end: CodegenTypes.Int32) => void;
  setCaretFromPoint: (view: React.ElementRef<Component>, x: CodegenTypes.Float, y: CodegenTypes.Float) => void;
  applyStyle: (view: React.ElementRef<Component>, payload: string) => void;
  replaceContent: (view: React.ElementRef<Component>, payload: string, start: CodegenTypes.Int32, end: CodegenTypes.Int32) => void;
  flushEdits: (view: React.ElementRef<Component>, requestId: CodegenTypes.Int32) => void;
}

export const Commands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['focus', 'blur', 'setSelection', 'setCaretFromPoint', 'applyStyle', 'replaceContent', 'flushEdits'],
});

export default codegenNativeComponent<NativeProps>('RNITTextInput') as Component;

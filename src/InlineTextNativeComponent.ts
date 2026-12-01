import { codegenNativeComponent } from 'react-native';
import type { CodegenTypes, HostComponent, ViewProps } from 'react-native';

type ContentHeightEvent = Readonly<{ height: CodegenTypes.Float }>;

interface NativeProps extends ViewProps {
  content?: string;
  defaultTextStyle?: string;
  onContentHeight?: CodegenTypes.DirectEventHandler<ContentHeightEvent>;
}

export default codegenNativeComponent<NativeProps>('RNITText') as HostComponent<NativeProps>;

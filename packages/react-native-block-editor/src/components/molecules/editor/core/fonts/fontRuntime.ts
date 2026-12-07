/**
 * @author 黄斌杰
 * @date 2026-12-04
 * @description Editor font contract and default for fonts installed in the app.
 */
import { Platform, type TextStyle } from 'react-native';

export interface FontRequest {
  family?: string;
  weight?: number;
  italic?: boolean;
}

export interface FontRuntime {
  /** Additional CSS family names supported by the host's HTML renderer. */
  fontFamilies?: readonly string[];
  normalizeFamily(family?: string): string;
  resolveFamily(
    family?: string,
    style?: Pick<TextStyle, 'fontWeight' | 'fontStyle'>,
  ): string | undefined;
  subscribe(listener: () => void): () => void;
  ensure(request: FontRequest): Promise<boolean>;
}

export const SYSTEM_FONT_FAMILY = 'System';
export const MONOSPACED_FONT = Platform.OS === 'ios' ? 'Courier' : 'monospace';

const normalizeFamily = (family?: string) => {
  if (!family || /^(system|system-ui|sans-serif)$/i.test(family)) {
    return SYSTEM_FONT_FAMILY;
  }
  if (family === 'serif') return 'Times New Roman';
  if (family === 'mono' || family === 'monospace') return MONOSPACED_FONT;
  return family;
};

export const systemFontRuntime: FontRuntime = {
  normalizeFamily,
  resolveFamily: family => (family ? normalizeFamily(family) : undefined),
  subscribe: () => () => {},
  ensure: async () => false,
};

import { createContext } from 'react';

/**
 * 焦点样式（当前 tab 的文字色 + 字号）下发通道，仅供复合 label（ReactNode）读取。
 *
 * 对应 web 的 CSS 继承：web tab label 不写死颜色/字号，从 `.MuiTab-root` 的
 * `color` / `&.Mui-selected { color }` 继承，因此「文字 + 角标」这类复合 label
 * 的文字会随焦点变色，而角标自带配色不受影响。RN 无继承机制，故用 context 下发。
 *
 * 纯文字 label 由 Tabs 内部 Typography 直接渲染，不读本 context。
 *
 * 独立文件（而非内联在 Tabs.tsx）以便消费方按路径直接引入：测试里 mock
 * `atoms/ui/tabs` barrel 时，消费方仍能拿到真实 context（无 Provider 时为 null，
 * 消费方按默认样式降级渲染）。
 */
export interface TabLabelStyle {
  color: string;
  fontSize: number;
}

export const TabLabelStyleContext = createContext<TabLabelStyle | null>(null);

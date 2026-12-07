/**
 * 屏幕内容横向边距（px）——全 App 唯一来源，禁止各处重复计算。
 *
 * 算法与预计算由统一引擎 `./responsiveStore` 承载：iPad 基础 64 / iPhone 16；
 * 宽屏自动扩边距使内容居中于 972（`IPAD_CONTENT_MAX_WIDTH`）。横屏/纵屏两组
 * 常量在引擎模块级预计算（物理屏尺寸固定，启动算一次永不重算），atom 按
 * 横竖屏派生（`screenHorizontalPaddingAtom`，翻转才通知），渲染期零计算。
 */
import {
  screenHorizontalPaddingAtom,
  useResponsiveStoreValue,
} from './responsiveStore';

export const useScreenHorizontalPadding = (): number =>
  useResponsiveStoreValue(screenHorizontalPaddingAtom);

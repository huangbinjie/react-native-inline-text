/**
 * Typography 系统字号缩放的会话级调试状态。
 * @author zhengzhu-1m
 * @date 2026-11-25
 */
import { atom, createStore } from 'jotai';

export const debugAllowFontScalingAtom = atom(false);

// 显式使用同一 store，避免 Post 预览等局部 Jotai Provider 隔离这个开关。
export const fontScalingDebugOptions = { store: createStore() };

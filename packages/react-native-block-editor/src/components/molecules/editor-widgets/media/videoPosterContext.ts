/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Optional display fallback for video nodes without a saved cover.
 */
import { createContext } from 'react';

export const VideoPosterContext = createContext<
  ((videoUrl: string) => string | undefined) | undefined
>(undefined);

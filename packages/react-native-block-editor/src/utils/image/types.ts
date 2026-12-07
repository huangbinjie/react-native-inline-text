/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Standalone RTE host implementation for imageTypes.
 */
export const IMAGE_SIZES = { sm: 128, md: 256, lg: 512, original: -1 } as const;
export type AppImageSize = 'sm' | 'md' | 'lg';

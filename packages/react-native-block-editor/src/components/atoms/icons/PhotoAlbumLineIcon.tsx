/**
 * @author zhengzhu
 * @date 2026-11-02
 * @description 复用现有 Mingcute 相册线性 SVG 的通用图标。
 */
import PhotoAlbumLineSvg from "../../../assets/svgs/icons/file/photo_album_line.svg";

import { AppIcon, type AppIconProps } from '../ui/AppIcon';

export const PhotoAlbumLineIcon = (restProps: AppIconProps) => {
  return <AppIcon {...restProps} Icon={PhotoAlbumLineSvg} />;
};

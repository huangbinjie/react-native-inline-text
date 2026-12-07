/**
 * @author 黄斌杰
 * @date 2026-12-04
 * @description Host upload contract for the default media widgets.
 */
import React, { createContext, useContext } from 'react';

export interface RteUploadedMedia {
  url: string;
  width: number;
  height: number;
}

export type RteMediaUpload = (asset: {
  uri: string;
  kind: 'image' | 'video';
}) => Promise<RteUploadedMedia>;

const MediaUploadContext = createContext<RteMediaUpload>(() =>
  Promise.reject(new Error('A media uploader is required to save local media')),
);

export function RteMediaUploadProvider({
  children,
  upload,
}: React.PropsWithChildren<{ upload: RteMediaUpload }>) {
  return (
    <MediaUploadContext.Provider value={upload}>
      {children}
    </MediaUploadContext.Provider>
  );
}

export function useRteMediaUpload() {
  return useContext(MediaUploadContext);
}

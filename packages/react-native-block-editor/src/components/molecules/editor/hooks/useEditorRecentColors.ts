/**
 * useEditorRecentColors — 文本颜色抽屉"最近使用"颜色持久化 hook。
 *
 * 用 MMKV（经 `dateCache`/`tokenStorage` 同样的 `createStorage` 工厂）持久化
 * 最近 N 条颜色（按 LRU 顺序，最近在前）。hook 同时维护内存 state 以便组件
 * 订阅；persist 层只对当前进程稳定。
 *
 * 公开 API：
 *   - `recentColors: string[]`               当前最近颜色（最多 `MAX_RECENT_TEXT_COLORS` 条）
 *   - `pushRecentColor(color: string): void` 推入一条新颜色（去重 + 上限裁剪 + 持久化）
 *   - `clearRecentColors(): void`            清空最近颜色
 *
 * 注意：`pushRecentColor` 只接 normalized 颜色字符串；调用方负责 normalize（如 `#abc`）。
 * 空字符串视为"无颜色"会被忽略。
 */
import { isArray } from 'es-toolkit/compat';
import { createContext, useCallback, useContext, useState } from 'react';

import { MAX_RECENT_TEXT_COLORS } from "../core/text/constants";
import { createStorage } from "../../../../utils/core/storage/storage";

const RECENT_COLORS_STORAGE_KEY = 'text_color_recent';

const recentColorsStorage = createStorage<string[]>({
  persistent: true,
  namespace: 'editor',
});

export interface RteRecentColorsStore {
  load: () => readonly string[] | null | undefined;
  save: (colors: readonly string[]) => void;
}

const RecentColorsContext = createContext<RteRecentColorsStore>({
  load: () => recentColorsStorage.get(RECENT_COLORS_STORAGE_KEY),
  save: colors => {
    if (colors.length) {
      recentColorsStorage.set(RECENT_COLORS_STORAGE_KEY, [...colors]);
    } else {
      recentColorsStorage.remove(RECENT_COLORS_STORAGE_KEY);
    }
  },
});

export const RteRecentColorsProvider = RecentColorsContext.Provider;

export interface UseEditorRecentColorsResult {
  recentColors: string[];
  pushRecentColor: (color: string) => void;
  clearRecentColors: () => void;
}

export function useEditorRecentColors(): UseEditorRecentColorsResult {
  const store = useContext(RecentColorsContext);
  const [recentColors, setRecentColors] = useState<string[]>(() => {
    const colors = store.load();
    return isArray(colors) ? colors.slice(0, MAX_RECENT_TEXT_COLORS) : [];
  });

  const pushRecentColor = useCallback((color: string) => {
    const trimmed = color.trim();

    if (!trimmed) {
      return;
    }

    setRecentColors(current => {
      const deduplicated = current.filter(item => item !== trimmed);
      const next = [trimmed, ...deduplicated].slice(0, MAX_RECENT_TEXT_COLORS);

      store.save(next);

      return next;
    });
  }, [store]);

  const clearRecentColors = useCallback(() => {
    setRecentColors(current => {
      if (current.length === 0) {
        return current;
      }

      store.save([]);

      return [];
    });
  }, [store]);

  return {
    recentColors,
    pushRecentColor,
    clearRecentColors,
  };
}

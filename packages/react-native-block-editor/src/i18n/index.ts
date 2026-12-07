/**
 * @author 黄斌杰
 * @date 2026-12-07
 * @description Standalone RTE host implementation for i18n.
 */
import { createInstance } from 'i18next';

import resources from './rteEnglish.json';

export const rteI18n = createInstance();
void rteI18n.init({
  resources: { en: resources },
  lng: 'en',
  fallbackLng: 'en',
  defaultNS: 'common',
  initAsync: false,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});
export const t = rteI18n.getFixedT('en');
export default rteI18n;

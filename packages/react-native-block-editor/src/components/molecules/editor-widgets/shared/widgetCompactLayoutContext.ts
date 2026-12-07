/**
 * @author tiancheng-1m
 * @date 2026-10-15
 * @description Business-widget layout ancestry, independent of editor core.
 */
import { createContext } from 'react';

// Web: apps/web-common/components-ui/lexical/post/nodes/cta/view/ResponsivePostCtaView.tsx:18-21,85-87.
export const WidgetCompactLayoutContext = createContext(false);

/** Allow a single card to grow with its column's row. */
export const WidgetFillColumnContext = createContext(false);

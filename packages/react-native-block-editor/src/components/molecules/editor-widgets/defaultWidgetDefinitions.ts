/**
 * @author 黄斌杰
 * @date 2026-10-12
 * @description Default media and structure widgets for Event/Ticket descriptions and other basic RTE consumers.
 */
import { imageWidgetDefinition } from './media/ImageWidget';
import { videoWidgetDefinition } from './media/VideoWidget';
import {
  bookmarkIndicatorWidgetDefinition,
  bookmarkWidgetDefinition,
} from './structure/bookmark/BookmarkWidget';
import { collapsibleWidgetDefinition } from './structure/collapsible/CollapsibleWidget';
import { columnsWidgetDefinition } from './structure/columns/LayoutWidget';
import { embedWidgetDefinition } from './structure/embed/EmbedWidget';
import { groupWidgetDefinition } from './structure/group/GroupWidget';
import { dividerWidgetDefinition } from './structure/horizontalrule/HorizontalRuleWidget';
import { plainLinkWidgetDefinition } from './structure/link/LinkWidget';
import { mediaCarouselWidgetDefinition } from './structure/media-carousel/MediaCarouselWidget';
import { mediaBannerWidgetDefinition } from './structure/media/MediaBannerWidget';
import { tabsWidgetDefinition } from './structure/tab/TabsWidget';
import { tableWidgetDefinition } from './structure/table/TableWidget';
import { textNodeDefinitions } from './text/textDefinitions';

export {
  type RteMediaUpload,
  type RteUploadedMedia,
  RteMediaUploadProvider,
} from './media/RteMediaUploadProvider';

export const defaultEditorWidgetDefinitions = [
  ...textNodeDefinitions,
  imageWidgetDefinition,
  videoWidgetDefinition,
  mediaCarouselWidgetDefinition,
  columnsWidgetDefinition,
  collapsibleWidgetDefinition,
  tableWidgetDefinition,
  tabsWidgetDefinition,
  groupWidgetDefinition,
  embedWidgetDefinition,
  dividerWidgetDefinition,
  mediaBannerWidgetDefinition,
  bookmarkWidgetDefinition,
  bookmarkIndicatorWidgetDefinition,
  plainLinkWidgetDefinition,
] as const;

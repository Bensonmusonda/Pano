import { addCollection } from '@iconify/react';
import basilIcons from '@iconify-json/basil/icons.json';

let registered = false;

export function registerLocalIcons(): void {
  if (registered) return;
  addCollection(basilIcons);
  registered = true;
}

export const PANO_ICONS = {
  exploreOutline: 'basil:explore-outline',
  exploreSolid: 'basil:explore-solid',
  createOutline: 'basil:add-outline',
  createSolid: 'basil:add-solid',
  profileOutline: 'basil:user-outline',
  profileSolid: 'basil:user-solid',
  sun: 'basil:sun-outline',
  moon: 'basil:moon-outline',
  search: 'basil:search-outline',
  filter: 'basil:settings-adjust-outline',
  close: 'basil:cross-outline',
  back: 'basil:arrow-left-outline',
  recenter: 'basil:current-location-outline',
  zoomIn: 'basil:zoom-in-outline',
  zoomOut: 'basil:zoom-out-outline',
  download: 'basil:download-outline',
  offline: 'basil:info-triangle-outline',
  info: 'basil:info-circle-outline',
  location: 'basil:location-outline',
  clock: 'basil:clock-outline',
  calendar: 'basil:calendar-outline',
  directions: 'basil:map-location-outline',
  navigation: 'basil:navigation-outline',
  share: 'basil:share-outline',
  more: 'basil:other-1-outline',
  copy: 'basil:copy-outline',
  check: 'basil:check-outline',
  chevronDown: 'basil:caret-down-outline',
  chevronRight: 'basil:caret-right-outline',
  arrowRight: 'basil:arrow-right-outline',
  edit: 'basil:edit-outline',
  trash: 'basil:trash-outline',
  cancel: 'basil:cancel-outline',
  upload: 'basil:cloud-upload-outline',
  image: 'basil:image-outline',
  settings: 'basil:settings-outline',
  palette: 'basil:palette-outline',
  layout: 'basil:layout-outline',
  cloud: 'basil:cloud-outline',
  shield: 'basil:shield-outline',
  userBlock: 'basil:user-block-outline',
  logout: 'basil:logout-outline',
  lock: 'basil:lock-outline',
  key: 'basil:key-outline',
  atSign: 'basil:at-sign-outline',
  cloudOff: 'basil:cloud-off-outline',
  refresh: 'basil:refresh-outline',
  plus: 'basil:plus-outline',
  bookmarkOutline: 'basil:bookmark-outline',
  bookmarkSolid: 'basil:bookmark-solid',
  heartOutline: 'basil:heart-outline',
  heartSolid: 'basil:heart-solid',
  lightbulbOutline: 'basil:lightbulb-outline',
  lightbulbSolid: 'basil:lightbulb-solid',
  bullhorn: 'basil:bullhorn-outline',
} as const;

import { BLACK, WHITE, layers, type Flavor } from '@protomaps/basemaps';
import {
  addProtocol,
  setWorkerUrl,
  type Map as MapLibreMap,
  type StyleSpecification,
} from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import { env } from '../config/env';

const OPENFREEMAP_LIGHT_URL = 'https://tiles.openfreemap.org/styles/positron';
const OPENFREEMAP_DARK_URL = 'https://tiles.openfreemap.org/styles/dark';
const PROTOMAPS_SPRITE_LIGHT = 'https://protomaps.github.io/basemaps-assets/sprites/v4/light';
const PROTOMAPS_SPRITE_DARK = 'https://protomaps.github.io/basemaps-assets/sprites/v4/dark';

let pmtilesRegistered = false;
let workerConfigured = false;

export interface MapThemeColors {
  land: string;
  roadMajor: string;
  roadMinor: string;
  park: string;
  water: string;
  building: string;
  label: string;
  pinDefault: string;
  pinActive: string;
  pinHalo: string;
  pinRing: string;
  textPrimary: string;
  textOnPrimary: string;
  textOnAccent: string;
  surface: string;
}

export function ensureMapWorker(): void {
  if (workerConfigured) return;
  setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
  workerConfigured = true;
}

export function readMapThemeColors(): MapThemeColors {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(name).trim();

  return {
    land: token('--map-land'),
    roadMajor: token('--map-road-major'),
    roadMinor: token('--map-road-minor'),
    park: token('--map-park'),
    water: token('--map-water'),
    building: token('--map-building'),
    label: token('--map-label'),
    pinDefault: token('--map-pin-default'),
    pinActive: token('--map-pin-active'),
    pinHalo: token('--map-pin-halo'),
    pinRing: token('--map-pin-ring'),
    textPrimary: token('--color-text-primary'),
    textOnPrimary: token('--color-on-primary'),
    textOnAccent: token('--color-on-accent'),
    surface: token('--color-bg-surface'),
  };
}

export function ensurePmtilesProtocol(): void {
  if (pmtilesRegistered) return;
  const protocol = new Protocol();
  addProtocol('pmtiles', protocol.tile);
  pmtilesRegistered = true;
}

function buildPanoProtomapsFlavor(theme: 'light' | 'dark', colors: MapThemeColors): Flavor {
  const base = theme === 'dark' ? BLACK : WHITE;
  const land = colors.land || base.earth;
  const roadMajor = colors.roadMajor || base.major;
  const roadMinor = colors.roadMinor || base.minor_a;
  const park = colors.park || base.park_b;
  const water = colors.water || base.water;
  const building = colors.building || base.buildings;
  const label = colors.label || base.subplace_label;
  const cityLabel = colors.textPrimary || base.city_label;
  const halo = theme === 'dark' ? colors.surface || '#191919' : '#FFFFFF';

  return {
    ...base,
    background: land,
    earth: land,
    park_a: park,
    park_b: park,
    wood_a: park,
    wood_b: park,
    scrub_a: park,
    scrub_b: park,
    water,
    buildings: building,
    other: roadMinor,
    minor_service: roadMinor,
    minor_a: roadMinor,
    minor_b: roadMajor,
    link: roadMajor,
    major: roadMajor,
    highway: roadMajor,
    bridges_minor: roadMinor,
    bridges_link: roadMajor,
    bridges_major: roadMajor,
    bridges_highway: roadMajor,
    minor_casing: land,
    major_casing_early: roadMinor,
    major_casing_late: roadMinor,
    highway_casing_early: roadMinor,
    highway_casing_late: roadMinor,
    roads_label_minor: label,
    roads_label_minor_halo: halo,
    roads_label_major: label,
    roads_label_major_halo: halo,
    subplace_label: label,
    subplace_label_halo: halo,
    city_label: cityLabel,
    city_label_halo: halo,
    address_label: label,
    address_label_halo: halo,
  };
}

export function getMapBaseStyle(theme: 'light' | 'dark'): string | StyleSpecification {
  ensureMapWorker();

  if (env.pmtilesUrl) {
    ensurePmtilesProtocol();
    const colors = readMapThemeColors();
    const pmtilesSourceUrl = env.pmtilesUrl.startsWith('pmtiles://')
      ? env.pmtilesUrl
      : `pmtiles://${env.pmtilesUrl}`;
    const flavor = buildPanoProtomapsFlavor(theme, colors);

    return {
      version: 8,
      glyphs: env.pmtilesGlyphsUrl,
      sprite: theme === 'dark' ? PROTOMAPS_SPRITE_DARK : PROTOMAPS_SPRITE_LIGHT,
      sources: {
        protomaps: {
          type: 'vector',
          url: pmtilesSourceUrl,
          attribution: '© OpenStreetMap contributors',
        },
      },
      layers: layers('protomaps', flavor, { lang: 'en' }) as StyleSpecification['layers'],
    };
  }

  return theme === 'dark' ? OPENFREEMAP_DARK_URL : OPENFREEMAP_LIGHT_URL;
}

export function applyPanoCartography(map: MapLibreMap): void {
  const style = map.getStyle();
  if (!style || !Array.isArray(style.layers)) return;

  const c = readMapThemeColors();
  if (!c.land) return;

  const setPaintSafe = (
    layerId: string,
    prop: 'background-color' | 'fill-color' | 'line-color' | 'text-color',
    value: string,
  ) => {
    if (!value) return;
    try {
      if (map.getLayer(layerId)) {
        map.setPaintProperty(layerId, prop, value);
      }
    } catch {
      // Skip layers that do not accept this paint property
    }
  };

  for (const layer of style.layers) {
    if (layer.id.startsWith('pano-')) continue;
    const id = layer.id.toLowerCase();

    if (layer.type === 'background') {
      setPaintSafe(layer.id, 'background-color', c.land);
    } else if (layer.type === 'fill') {
      if (id === 'earth' || id === 'landuse_residential') {
        setPaintSafe(layer.id, 'fill-color', c.land);
      } else if (id === 'water' || id.startsWith('water_')) {
        setPaintSafe(layer.id, 'fill-color', c.water);
      } else if (
        id === 'park' ||
        id === 'landuse_park' ||
        id === 'landuse_urban_green' ||
        id === 'landcover_wood'
      ) {
        setPaintSafe(layer.id, 'fill-color', c.park);
      } else if (id === 'building' || id === 'buildings') {
        setPaintSafe(layer.id, 'fill-color', c.building);
      }
    } else if (layer.type === 'line') {
      if (id === 'waterway' || id === 'water_river' || id === 'water_stream') {
        setPaintSafe(layer.id, 'line-color', c.water);
      } else if (
        id === 'roads_major' ||
        id === 'roads_highway' ||
        id === 'roads_bridges_major' ||
        id === 'roads_bridges_highway' ||
        id === 'highway_major_inner' ||
        id === 'highway_motorway_inner' ||
        id === 'highway_motorway_bridge_inner'
      ) {
        setPaintSafe(layer.id, 'line-color', c.roadMajor);
      } else if (
        id === 'roads_minor' ||
        id === 'roads_other' ||
        id === 'roads_minor_service' ||
        id === 'highway_minor' ||
        id === 'highway_path' ||
        id === 'highway_major_casing' ||
        id === 'highway_motorway_casing'
      ) {
        setPaintSafe(layer.id, 'line-color', c.roadMinor);
      }
    } else if (layer.type === 'symbol') {
      if (
        id.includes('place') ||
        id.includes('label') ||
        id.includes('highway_name') ||
        id.startsWith('roads_labels_')
      ) {
        setPaintSafe(layer.id, 'text-color', c.label);
      }
    }
  }
}

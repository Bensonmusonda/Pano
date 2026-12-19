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

export function getMapBaseStyle(theme: 'light' | 'dark'): string | StyleSpecification {
  ensureMapWorker();

  if (env.pmtilesUrl) {
    ensurePmtilesProtocol();
    const colors = readMapThemeColors();
    const pmtilesSourceUrl = env.pmtilesUrl.startsWith('pmtiles://')
      ? env.pmtilesUrl
      : `pmtiles://${env.pmtilesUrl}`;

    return {
      version: 8,
      sources: {
        protomaps: {
          type: 'vector',
          url: pmtilesSourceUrl,
          attribution: '© OpenStreetMap contributors',
        },
      },
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': colors.land },
        },
        {
          id: 'water',
          type: 'fill',
          source: 'protomaps',
          'source-layer': 'water',
          paint: { 'fill-color': colors.water },
        },
        {
          id: 'landuse-park',
          type: 'fill',
          source: 'protomaps',
          'source-layer': 'landuse',
          paint: { 'fill-color': colors.park },
        },
        {
          id: 'buildings',
          type: 'fill',
          source: 'protomaps',
          'source-layer': 'buildings',
          paint: { 'fill-color': colors.building },
        },
        {
          id: 'roads-minor',
          type: 'line',
          source: 'protomaps',
          'source-layer': 'roads',
          paint: { 'line-color': colors.roadMinor, 'line-width': 1.2 },
        },
        {
          id: 'roads-major',
          type: 'line',
          source: 'protomaps',
          'source-layer': 'roads',
          filter: ['in', ['get', 'pmap:kind'], ['literal', ['highway', 'major_road']]],
          paint: { 'line-color': colors.roadMajor, 'line-width': 2.6 },
        },
      ],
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
      if (id === 'water' || id.startsWith('water_')) {
        setPaintSafe(layer.id, 'fill-color', c.water);
      } else if (id === 'park' || id === 'landuse_park' || id === 'landcover_wood') {
        setPaintSafe(layer.id, 'fill-color', c.park);
      } else if (id === 'building') {
        setPaintSafe(layer.id, 'fill-color', c.building);
      } else if (id === 'landuse_residential') {
        setPaintSafe(layer.id, 'fill-color', c.land);
      }
    } else if (layer.type === 'line') {
      if (id === 'waterway') {
        setPaintSafe(layer.id, 'line-color', c.water);
      } else if (
        id === 'highway_major_inner' ||
        id === 'highway_motorway_inner' ||
        id === 'highway_motorway_bridge_inner'
      ) {
        setPaintSafe(layer.id, 'line-color', c.roadMajor);
      } else if (
        id === 'highway_minor' ||
        id === 'highway_path' ||
        id === 'highway_major_casing' ||
        id === 'highway_motorway_casing'
      ) {
        setPaintSafe(layer.id, 'line-color', c.roadMinor);
      }
    } else if (layer.type === 'symbol') {
      if (id.includes('place') || id.includes('label') || id.includes('highway_name')) {
        setPaintSafe(layer.id, 'text-color', c.label);
      }
    }
  }
}

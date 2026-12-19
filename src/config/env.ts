export interface AppEnv {
  appName: string;
  useMockApi: boolean;
  apiBaseUrl: string;
  pmtilesUrl: string;
  pmtilesGlyphsUrl: string;
  defaultNicheSlug: string;
  mapDefaultCenter: { lat: number; lng: number };
  mapDefaultZoom: number;
  enableDevControls: boolean;
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return value.toLowerCase() === 'true' || value === '1';
}

function parseNum(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const env: AppEnv = {
  appName: (import.meta.env.VITE_APP_NAME as string | undefined)?.trim() || 'Pano',
  useMockApi: parseBool(import.meta.env.VITE_USE_MOCK_API as string | undefined, true),
  apiBaseUrl:
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ||
    'http://localhost:8000/api/v1',
  pmtilesUrl: (import.meta.env.VITE_PMTILES_URL as string | undefined)?.trim() || '',
  pmtilesGlyphsUrl:
    (import.meta.env.VITE_PMTILES_GLYPHS_URL as string | undefined)?.trim() ||
    'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
  defaultNicheSlug:
    (import.meta.env.VITE_DEFAULT_NICHE_SLUG as string | undefined)?.trim() ||
    'lusaka-makers-tech',
  mapDefaultCenter: {
    lat: parseNum(import.meta.env.VITE_MAP_DEFAULT_LAT as string | undefined, -15.4167),
    lng: parseNum(import.meta.env.VITE_MAP_DEFAULT_LNG as string | undefined, 28.2833),
  },
  mapDefaultZoom: parseNum(import.meta.env.VITE_MAP_DEFAULT_ZOOM as string | undefined, 12.2),
  enableDevControls: parseBool(
    import.meta.env.VITE_ENABLE_DEV_CONTROLS as string | undefined,
    true,
  ),
};

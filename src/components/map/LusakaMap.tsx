import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import {
  Map as MapLibreMap,
  type GeoJSONSource,
  type MapLayerMouseEvent,
  type MapMouseEvent,
} from 'maplibre-gl';
import type { BoundingBox, Coordinates, EventSummary } from '../../api/types';
import {
  applyPanoCartography,
  ensureMapWorker,
  getMapBaseStyle,
  readMapThemeColors,
} from '../../lib/mapStyle';
import { PANO_ICONS } from '../../lib/icons';
import { useAppearance } from '../../state/AppearanceContext';
import { useAuth } from '../../state/AuthContext';
import type { MapCameraCommand, SheetSnap } from '../../state/ExploreContext';
import { Toast } from '../ui/Toast';

interface LusakaMapProps {
  center: Coordinates;
  zoom: number;
  events: EventSummary[];
  activeEventId: string | null;
  isFetching?: boolean;
  onSelectEvent: (eventId: string) => void;
  onClearSelection: () => void;
  onBboxChange: (bbox: BoundingBox) => void;
  sheetSnap: SheetSnap;
  userLocation: Coordinates | null;
  onUserLocationFound: (coords: Coordinates) => void;
  cameraCommand: MapCameraCommand | null;
  panIfOffScreenEvent?: EventSummary | null;
  onOpenAreaPicker?: () => void;
  areaLabel?: string;
}

const SOURCE_ID = 'pano-events-source';
const USER_SOURCE_ID = 'pano-user-source';

function buildEventsGeoJson(events: EventSummary[], activeEventId: string | null) {
  return {
    type: 'FeatureCollection' as const,
    features: events.map((evt) => ({
      type: 'Feature' as const,
      id: evt.id,
      properties: {
        id: evt.id,
        title: evt.title.length > 26 ? `${evt.title.slice(0, 25)}…` : evt.title,
        venueName: evt.venueName,
        isActive: evt.id === activeEventId ? 1 : 0,
        isCancelled: evt.status === 'cancelled' ? 1 : 0,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: [evt.location.lng, evt.location.lat] as [number, number],
      },
    })),
  };
}

function buildUserGeoJson(userLocation: Coordinates | null) {
  return {
    type: 'FeatureCollection' as const,
    features: userLocation
      ? [
          {
            type: 'Feature' as const,
            properties: {},
            geometry: {
              type: 'Point' as const,
              coordinates: [userLocation.lng, userLocation.lat] as [number, number],
            },
          },
        ]
      : [],
  };
}

export const LusakaMap: React.FC<LusakaMapProps> = ({
  center,
  zoom,
  events,
  activeEventId,
  isFetching = false,
  onSelectEvent,
  onClearSelection,
  onBboxChange,
  sheetSnap,
  userLocation,
  onUserLocationFound,
  cameraCommand,
  panIfOffScreenEvent,
  onOpenAreaPicker,
  areaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const styleReadyRef = useRef(false);
  const moveTimerRef = useRef<number | null>(null);

  const { resolvedTheme } = useAuth();
  const { accentColor, reduceMotion } = useAppearance();
  const prevThemeRef = useRef<'light' | 'dark'>(resolvedTheme);

  const eventsRef = useRef(events);
  const activeIdRef = useRef(activeEventId);
  const userLocRef = useRef(userLocation);
  const onSelectRef = useRef(onSelectEvent);
  const onClearRef = useRef(onClearSelection);
  const onBboxRef = useRef(onBboxChange);
  const cameraCommandRef = useRef(cameraCommand);

  eventsRef.current = events;
  activeIdRef.current = activeEventId;
  userLocRef.current = userLocation;
  onSelectRef.current = onSelectEvent;
  onClearRef.current = onClearSelection;
  onBboxRef.current = onBboxChange;
  cameraCommandRef.current = cameraCommand;

  const [mapError, setMapError] = useState<string | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  const ensureEventLayers = (map: MapLibreMap) => {
    const c = readMapThemeColors();

    if (!map.getSource(SOURCE_ID)) {
      map.addSource(SOURCE_ID, {
        type: 'geojson',
        data: buildEventsGeoJson(eventsRef.current, activeIdRef.current),
        cluster: true,
        clusterMaxZoom: 12,
        clusterRadius: 48,
      });
    } else {
      (map.getSource(SOURCE_ID) as GeoJSONSource).setData(
        buildEventsGeoJson(eventsRef.current, activeIdRef.current),
      );
    }

    if (!map.getSource(USER_SOURCE_ID)) {
      map.addSource(USER_SOURCE_ID, {
        type: 'geojson',
        data: buildUserGeoJson(userLocRef.current),
      });
    } else {
      (map.getSource(USER_SOURCE_ID) as GeoJSONSource).setData(
        buildUserGeoJson(userLocRef.current),
      );
    }

    if (!map.getLayer('pano-clusters-ring')) {
      map.addLayer({
        id: 'pano-clusters-ring',
        type: 'circle',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': c.pinRing,
          'circle-radius': ['step', ['get', 'point_count'], 21, 5, 25, 12, 29],
          'circle-opacity': 0.25,
        },
      });
    }

    if (!map.getLayer('pano-clusters')) {
      map.addLayer({
        id: 'pano-clusters',
        type: 'circle',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': c.pinDefault,
          'circle-radius': ['step', ['get', 'point_count'], 18, 5, 22, 12, 26],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': c.pinHalo,
        },
      });
    }

    if (!map.getLayer('pano-cluster-count')) {
      map.addLayer({
        id: 'pano-cluster-count',
        type: 'symbol',
        source: SOURCE_ID,
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 13,
          'text-font': ['Noto Sans Regular'],
        },
        paint: {
          'text-color': c.textOnPrimary,
        },
      });
    }

    if (!map.getLayer('pano-pins-inactive-ring')) {
      map.addLayer({
        id: 'pano-pins-inactive-ring',
        type: 'circle',
        source: SOURCE_ID,
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'isActive'], 0]],
        paint: {
          'circle-color': c.pinRing,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 10, 13, 12, 16, 14],
          'circle-opacity': 0.16,
        },
      });
    }

    if (!map.getLayer('pano-pins-inactive')) {
      map.addLayer({
        id: 'pano-pins-inactive',
        type: 'circle',
        source: SOURCE_ID,
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'isActive'], 0]],
        paint: {
          'circle-color': c.pinDefault,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 7.5, 13, 9.5, 16, 11.5],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': c.pinHalo,
          'circle-opacity': ['case', ['==', ['get', 'isCancelled'], 1], 0.55, 1],
        },
      });
    }

    if (!map.getLayer('pano-pins-active-ring')) {
      map.addLayer({
        id: 'pano-pins-active-ring',
        type: 'circle',
        source: SOURCE_ID,
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'isActive'], 1]],
        paint: {
          'circle-color': c.pinActive,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 15, 13, 17, 16, 19],
          'circle-opacity': 0.24,
        },
      });
    }

    if (!map.getLayer('pano-pins-active')) {
      map.addLayer({
        id: 'pano-pins-active',
        type: 'circle',
        source: SOURCE_ID,
        filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'isActive'], 1]],
        paint: {
          'circle-color': c.pinActive,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 9.15, 13, 11.6, 16, 14.03],
          'circle-stroke-width': 3,
          'circle-stroke-color': c.pinHalo,
        },
      });
    }

    if (!map.getLayer('pano-pin-labels')) {
      map.addLayer({
        id: 'pano-pin-labels',
        type: 'symbol',
        source: SOURCE_ID,
        minzoom: 15,
        filter: ['!', ['has', 'point_count']],
        layout: {
          'text-field': ['get', 'title'],
          'text-size': 12,
          'text-offset': [0, 1.5],
          'text-anchor': 'top',
          'text-max-width': 11,
          'text-allow-overlap': false,
          'text-ignore-placement': false,
          'text-optional': true,
          'text-font': ['Noto Sans Regular'],
        },
        paint: {
          'text-color': c.textPrimary,
          'text-halo-color': c.land,
          'text-halo-width': 1.5,
        },
      });
    }

    if (!map.getLayer('pano-user-dot')) {
      map.addLayer({
        id: 'pano-user-dot',
        type: 'circle',
        source: USER_SOURCE_ID,
        paint: {
          'circle-color': c.pinActive,
          'circle-radius': 7,
          'circle-stroke-width': 3,
          'circle-stroke-color': c.pinHalo,
        },
      });
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    ensureMapWorker();

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: getMapBaseStyle(prevThemeRef.current),
        center: [center.lng, center.lat],
        zoom,
        attributionControl: { compact: true },
        minZoom: 9.5,
        maxZoom: 18,
      });
    } catch {
      setMapError('Unable to start interactive map in this browser.');
      return;
    }

    mapRef.current = map;

    const handleReady = () => {
      styleReadyRef.current = true;
      applyPanoCartography(map);
      ensureEventLayers(map);
      map.resize();
      if (cameraCommandRef.current) {
        map.jumpTo({
          center: [
            cameraCommandRef.current.center.lng,
            cameraCommandRef.current.center.lat,
          ],
          zoom: cameraCommandRef.current.zoom ?? 15.2,
        });
      }
    };

    map.on('load', handleReady);

    map.on('error', () => {
      // Non-fatal tile/font errors
    });

    map.on('click', 'pano-clusters', async (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      if (!feature) return;
      const clusterId = feature.properties?.cluster_id as number | undefined;
      const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
      if (clusterId === undefined || !source) return;

      try {
        const nextZoom = await source.getClusterExpansionZoom(clusterId);
        const coords = (feature.geometry as { coordinates: [number, number] }).coordinates;
        map.easeTo({ center: coords, zoom: Math.max(nextZoom + 0.3, 13.4), duration: 320 });
      } catch {
        // Ignore expansion errors
      }
    });

    const handlePinClick = (e: MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      const eventId = feature?.properties?.id as string | undefined;
      if (!feature || !eventId) return;
      onSelectRef.current(eventId);
      const coords = (feature.geometry as { coordinates: [number, number] }).coordinates;
      map.easeTo({
        center: coords,
        zoom: Math.max(map.getZoom(), 13.6),
        duration: 300,
      });
    };

    map.on('click', 'pano-pins-inactive', handlePinClick);
    map.on('click', 'pano-pins-inactive-ring', handlePinClick);
    map.on('click', 'pano-pins-active', handlePinClick);
    map.on('click', 'pano-pins-active-ring', handlePinClick);

    map.on('click', (e: MapMouseEvent) => {
      const targetLayers = [
        'pano-clusters',
        'pano-pins-inactive',
        'pano-pins-inactive-ring',
        'pano-pins-active',
        'pano-pins-active-ring',
      ].filter((id) => Boolean(map.getLayer(id)));
      const hits =
        targetLayers.length > 0 ? map.queryRenderedFeatures(e.point, { layers: targetLayers }) : [];
      if (hits.length === 0 && activeIdRef.current) {
        onClearRef.current();
      }
    });

    const interactiveLayers = [
      'pano-clusters',
      'pano-pins-inactive',
      'pano-pins-inactive-ring',
      'pano-pins-active',
      'pano-pins-active-ring',
    ];
    interactiveLayers.forEach((layerId) => {
      map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = '';
      });
    });

    map.on('moveend', () => {
      if (moveTimerRef.current !== null) {
        window.clearTimeout(moveTimerRef.current);
      }
      moveTimerRef.current = window.setTimeout(() => {
        const bounds = map.getBounds();
        onBboxRef.current({
          west: bounds.getWest(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          north: bounds.getNorth(),
        });
      }, 400);
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      if (moveTimerRef.current !== null) {
        window.clearTimeout(moveTimerRef.current);
      }
      styleReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (prevThemeRef.current === resolvedTheme) return;
    prevThemeRef.current = resolvedTheme;

    const map = mapRef.current;
    if (!map) return;

    styleReadyRef.current = false;
    map.setStyle(getMapBaseStyle(resolvedTheme));
    map.once('style.load', () => {
      requestAnimationFrame(() => {
        styleReadyRef.current = true;
        applyPanoCartography(map);
        ensureEventLayers(map);
      });
    });
  }, [resolvedTheme]);

  // Repaint event pins & cluster circles live whenever the user picks a new color palette
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const raf = requestAnimationFrame(() => {
      const c = readMapThemeColors();
      try {
        if (map.getLayer('pano-clusters')) {
          map.setPaintProperty('pano-clusters', 'circle-color', c.pinDefault);
        }
        if (map.getLayer('pano-cluster-count')) {
          map.setPaintProperty('pano-cluster-count', 'text-color', c.textOnPrimary);
        }
        if (map.getLayer('pano-pins-inactive')) {
          map.setPaintProperty('pano-pins-inactive', 'circle-color', c.pinDefault);
        }
        if (map.getLayer('pano-pins-active')) {
          map.setPaintProperty('pano-pins-active', 'circle-color', c.pinActive);
        }
        if (map.getLayer('pano-pins-active-ring')) {
          map.setPaintProperty('pano-pins-active-ring', 'circle-color', c.pinActive);
        }
      } catch {
        // Ignore paint transitions during style swap
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [accentColor, resolvedTheme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (source) {
      source.setData(buildEventsGeoJson(events, activeEventId));
    }
  }, [events, activeEventId]);

  // Dim previous pins softly to 70% while refetching after pan/filter change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const factor = isFetching ? 0.7 : 1;
    try {
      if (map.getLayer('pano-clusters')) {
        map.setPaintProperty('pano-clusters', 'circle-opacity', factor);
      }
      if (map.getLayer('pano-pins-inactive')) {
        map.setPaintProperty('pano-pins-inactive', 'circle-opacity', [
          'case',
          ['==', ['get', 'isCancelled'], 1],
          0.55 * factor,
          factor,
        ]);
      }
      if (map.getLayer('pano-pins-active')) {
        map.setPaintProperty('pano-pins-active', 'circle-opacity', factor);
      }
    } catch {
      // Ignore paint transitions during style swap
    }
  }, [isFetching]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const source = map.getSource(USER_SOURCE_ID) as GeoJSONSource | undefined;
    if (source) {
      source.setData(buildUserGeoJson(userLocation));
    }
  }, [userLocation]);

  // Sync MapLibre bottom padding with 3-snap sheet height (Peek 18%, Half 48%)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const updatePadding = () => {
      const isDesktop = window.innerWidth >= 900;
      if (isDesktop) {
        map.easeTo({ padding: { top: 24, bottom: 24, left: 24, right: 24 }, duration: 220 });
        return;
      }
      const vh = window.innerHeight;
      const bottomPad =
        sheetSnap === 'half'
          ? Math.round(vh * 0.48) + 60
          : sheetSnap === 'peek'
            ? Math.round(vh * 0.18) + 60
            : 120;
      map.easeTo({
        padding: { top: 84, bottom: bottomPad, left: 16, right: 16 },
        duration: 240,
      });
    };

    updatePadding();
    window.addEventListener('resize', updatePadding);
    return () => window.removeEventListener('resize', updatePadding);
  }, [sheetSnap]);

  // Fly & zoom to street level (15.2) to uncluster and reveal surrounding Lusaka roads when locating an event
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !panIfOffScreenEvent) return;
    const { lng, lat } = panIfOffScreenEvent.location;
    map.easeTo({
      center: [lng, lat],
      zoom: Math.max(map.getZoom(), 15.2),
      duration: reduceMotion ? 0 : 420,
    });
  }, [panIfOffScreenEvent, reduceMotion]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraCommand) return;
    map.easeTo({
      center: [cameraCommand.center.lng, cameraCommand.center.lat],
      zoom: cameraCommand.zoom ?? Math.max(map.getZoom(), 13.8),
      duration: reduceMotion ? 0 : 380,
    });
  }, [cameraCommand, reduceMotion]);

  const handleNearMe = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Location is not supported in this browser.');
      return;
    }
    setIsLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        onUserLocationFound(coords);
        mapRef.current?.easeTo({
          center: [coords.lng, coords.lat],
          zoom: 13.8,
          duration: 380,
        });
      },
      () => {
        setIsLocating(false);
        setGeoMessage('Location permission unavailable. Staying centered on Lusaka.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  };

  const handleZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ zoom: map.getZoom() + delta, duration: 200 });
  };

  if (mapError) {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-[var(--map-land)] p-6 text-center">
        <div className="max-w-xs space-y-2">
          <p className="pano-h3 text-[var(--color-text-primary)]">Map unavailable</p>
          <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
            {mapError} You can still browse all Lusaka gatherings in the list.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-[var(--map-land)]">
      <div
        ref={containerRef}
        className="relative h-full w-full"
        aria-label="Interactive map of Lusaka events"
      />

      {/* Compact map controls: Jump to area (subtle button near recenter), Zoom (desktop) & Near me */}
      <div
        className={`pointer-events-none absolute right-4 z-[var(--z-map-controls)] flex flex-col items-end gap-2 transition-all duration-200 min-[900px]:bottom-11 ${
          sheetSnap === 'half'
            ? 'bottom-[calc(48dvh+var(--nav-bottom-height)+1rem)]'
            : sheetSnap === 'peek'
              ? 'bottom-[calc(18dvh+var(--nav-bottom-height)+1rem)]'
              : 'bottom-[calc(48dvh+var(--nav-bottom-height)+1rem)]'
        }`}
      >
        <div className="pointer-events-auto hidden min-[900px]:flex flex-col overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] shadow-[var(--shadow-md)]">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-[48px] w-[48px] items-center justify-center text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors"
          >
            <Icon icon={PANO_ICONS.zoomIn} width={22} height={22} aria-hidden="true" />
          </button>
          <div className="h-[1px] w-full bg-[var(--color-border-divider)]" />
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-[48px] w-[48px] items-center justify-center text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors"
          >
            <Icon icon={PANO_ICONS.zoomOut} width={22} height={22} aria-hidden="true" />
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {onOpenAreaPicker && (
            <button
              type="button"
              onClick={onOpenAreaPicker}
              aria-label="Jump to Lusaka area"
              className="flex min-h-[48px] items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--color-bg-surface)] pl-3.5 pr-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] shadow-[var(--shadow-md)] hover:bg-[var(--color-bg-subtle)] transition-colors"
            >
              <Icon
                icon={PANO_ICONS.location}
                width={18}
                height={18}
                className="text-[var(--color-primary-text)]"
                aria-hidden="true"
              />
              <span>{areaLabel && areaLabel !== 'Lusaka' ? areaLabel : 'Jump to area'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleNearMe}
            disabled={isLocating}
            aria-label="Center map near my current location"
            title="Near me"
            className="flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-md)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-60 transition-colors"
          >
            <Icon icon={PANO_ICONS.recenter} width={22} height={22} aria-hidden="true" />
          </button>
        </div>
      </div>

      <Toast message={geoMessage} onDismiss={() => setGeoMessage(null)} />
    </div>
  );
};

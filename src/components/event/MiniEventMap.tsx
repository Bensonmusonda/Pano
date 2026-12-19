import React, { useEffect, useRef } from 'react';
import { Icon } from '@iconify/react';
import { Map as MapLibreMap } from 'maplibre-gl';
import type { Coordinates } from '../../api/types';
import { PANO_ICONS } from '../../lib/icons';
import {
  applyPanoCartography,
  ensureMapWorker,
  getMapBaseStyle,
  readMapThemeColors,
} from '../../lib/mapStyle';
import { useAuth } from '../../state/AuthContext';

interface MiniEventMapProps {
  location: Coordinates;
  venueName: string;
  onViewOnMap?: () => void;
}

const MINI_SOURCE = 'pano-mini-pin-source';

export const MiniEventMap: React.FC<MiniEventMapProps> = ({
  location,
  venueName,
  onViewOnMap,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { resolvedTheme } = useAuth();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    ensureMapWorker();

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: getMapBaseStyle(resolvedTheme),
        center: [location.lng, location.lat],
        zoom: 14.5,
        interactive: false,
        attributionControl: false,
      });
    } catch {
      return;
    }

    const addPin = () => {
      applyPanoCartography(map);
      const c = readMapThemeColors();

      if (!map.getSource(MINI_SOURCE)) {
        map.addSource(MINI_SOURCE, {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'Point',
                  coordinates: [location.lng, location.lat],
                },
              },
            ],
          },
        });
      }

      if (!map.getLayer('pano-mini-pin-ring')) {
        map.addLayer({
          id: 'pano-mini-pin-ring',
          type: 'circle',
          source: MINI_SOURCE,
          paint: {
            'circle-color': c.pinActive,
            'circle-radius': 17,
            'circle-opacity': 0.22,
          },
        });
      }

      if (!map.getLayer('pano-mini-pin')) {
        map.addLayer({
          id: 'pano-mini-pin',
          type: 'circle',
          source: MINI_SOURCE,
          paint: {
            'circle-color': c.pinActive,
            'circle-radius': 10,
            'circle-stroke-width': 3,
            'circle-stroke-color': c.pinHalo,
          },
        });
      }
      map.resize();
    };

    map.on('load', addPin);

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
    };
  }, [location.lat, location.lng, resolvedTheme]);

  if (onViewOnMap) {
    return (
      <button
        type="button"
        onClick={onViewOnMap}
        aria-label={`View ${venueName} on interactive Lusaka map`}
        className="group relative block h-[168px] w-full overflow-hidden rounded-[var(--radius-lg)] bg-[var(--map-land)] text-left shadow-[var(--shadow-sm)] cursor-pointer"
      >
        <div ref={containerRef} className="h-full w-full pointer-events-none" />
        <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--color-bg-surface)] px-3.5 py-2 text-[var(--text-caption-size)] font-semibold text-[var(--color-text-primary)] shadow-[var(--shadow-md)] group-hover:bg-[var(--color-bg-subtle)] transition-colors">
          <Icon
            icon={PANO_ICONS.location}
            width={16}
            height={16}
            className="text-[var(--color-primary-text)]"
            aria-hidden="true"
          />
          <span>View on map</span>
        </span>
      </button>
    );
  }

  return (
    <div
      className="relative h-[168px] w-full overflow-hidden rounded-[var(--radius-lg)] bg-[var(--map-land)] shadow-[var(--shadow-sm)]"
      aria-label={`Map preview for ${venueName}`}
    >
      <div ref={containerRef} className="h-full w-full pointer-events-none" />
    </div>
  );
};

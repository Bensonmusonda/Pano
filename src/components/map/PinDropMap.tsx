import React, { useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import { Map as MapLibreMap } from 'maplibre-gl';
import type { Coordinates } from '../../api/types';
import { PANO_ICONS } from '../../lib/icons';
import { applyPanoCartography, ensureMapWorker, getMapBaseStyle } from '../../lib/mapStyle';
import { useAuth } from '../../state/AuthContext';

interface PinDropMapProps {
  value: Coordinates;
  onChange: (coords: Coordinates) => void;
  flyToNonce?: number;
}

export const PinDropMap: React.FC<PinDropMapProps> = ({ value, onChange, flyToNonce = 0 }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onChangeRef = useRef(onChange);
  const isProgrammaticRef = useRef(false);
  const { resolvedTheme } = useAuth();
  const prevThemeRef = useRef<'light' | 'dark'>(resolvedTheme);

  const [isDragging, setIsDragging] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  onChangeRef.current = onChange;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    ensureMapWorker();

    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: getMapBaseStyle(prevThemeRef.current),
        center: [value.lng, value.lat],
        zoom: 14.2,
        attributionControl: { compact: true },
        minZoom: 10,
        maxZoom: 18,
      });
    } catch {
      return;
    }

    mapRef.current = map;

    map.on('load', () => {
      applyPanoCartography(map);
      map.resize();
    });

    map.on('movestart', () => {
      if (!isProgrammaticRef.current) {
        setIsDragging(true);
      }
    });

    map.on('moveend', () => {
      setIsDragging(false);
      if (isProgrammaticRef.current) {
        isProgrammaticRef.current = false;
        return;
      }
      const center = map.getCenter();
      onChangeRef.current({
        lat: Number(center.lat.toFixed(6)),
        lng: Number(center.lng.toFixed(6)),
      });
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // Mount once; programmatic moves handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-apply theme cartography cleanly
  useEffect(() => {
    if (prevThemeRef.current === resolvedTheme) return;
    prevThemeRef.current = resolvedTheme;
    const map = mapRef.current;
    if (!map) return;

    map.setStyle(getMapBaseStyle(resolvedTheme));
    map.once('style.load', () => {
      requestAnimationFrame(() => {
        applyPanoCartography(map);
      });
    });
  }, [resolvedTheme]);

  // Programmatic snap when venue selected or geolocation triggered
  useEffect(() => {
    if (flyToNonce === 0) return;
    const map = mapRef.current;
    if (!map) return;
    isProgrammaticRef.current = true;
    map.easeTo({
      center: [value.lng, value.lat],
      zoom: Math.max(map.getZoom(), 14.8),
      duration: 320,
    });
  }, [flyToNonce, value.lat, value.lng]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        onChange(coords);
        if (mapRef.current) {
          isProgrammaticRef.current = true;
          mapRef.current.easeTo({
            center: [coords.lng, coords.lat],
            zoom: 15,
            duration: 340,
          });
        }
      },
      () => {
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  };

  return (
    <div className="space-y-2">
      <div className="relative h-[260px] w-full overflow-hidden rounded-[var(--radius-lg)] bg-[var(--map-land)] shadow-[var(--shadow-sm)]">
        <div
          ref={containerRef}
          className="h-full w-full"
          aria-label="Pan the Lusaka map to place the event pin"
        />

        {/* Fixed calm center reticle & pin */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div className="relative flex flex-col items-center">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--map-pin-default)] text-[var(--color-on-primary)] shadow-[var(--shadow-pin)] transition-transform duration-150 ${
                isDragging ? '-translate-y-2 scale-105' : 'translate-y-0 scale-100'
              }`}
            >
              <Icon icon={PANO_ICONS.location} width={20} height={20} />
            </span>
            <span
              className={`mt-1 h-2 w-2 rounded-[var(--radius-pill)] bg-[var(--map-pin-active)] transition-opacity duration-150 ${
                isDragging ? 'opacity-90' : 'opacity-45'
              }`}
            />
          </div>
        </div>

        {/* Calm helper caption */}
        <div className="pointer-events-none absolute left-3 top-3 rounded-[var(--radius-pill)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-[var(--text-caption-size)] font-medium text-[var(--color-text-secondary)] shadow-[var(--shadow-sm)]">
          Drag map to position pin
        </div>

        {/* Near me button inside map */}
        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={isLocating}
          aria-label="Center pin on my current location"
          title="Use my location"
          className="absolute bottom-8 right-3 flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-md)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-60 transition-colors"
        >
          <Icon icon={PANO_ICONS.recenter} width={20} height={20} aria-hidden="true" />
        </button>
      </div>

      <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
        Pin coordinates: {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
      </p>
    </div>
  );
};

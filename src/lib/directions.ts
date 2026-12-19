import type { Coordinates } from '../api/types';

export interface DirectionLinks {
  googleMaps: string;
  waze: string;
  geoUri: string;
}

export function buildDirectionLinks(location: Coordinates, label?: string): DirectionLinks {
  const lat = location.lat.toFixed(6);
  const lng = location.lng.toFixed(6);
  const encodedLabel = label ? encodeURIComponent(label) : '';

  return {
    googleMaps: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    waze: `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`,
    geoUri: encodedLabel
      ? `geo:${lat},${lng}?q=${lat},${lng}(${encodedLabel})`
      : `geo:${lat},${lng}`,
  };
}

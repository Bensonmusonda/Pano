import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { BoundingBox, Coordinates, DatePreset } from '../api/types';

export type SheetSnap = 'peek' | 'half' | 'expanded';

export interface MapCameraCommand {
  center: Coordinates;
  zoom?: number;
  nonce: number;
}

interface ExploreContextValue {
  bbox: BoundingBox | null;
  setBbox: (bbox: BoundingBox | null) => void;
  activeEventId: string | null;
  setActiveEventId: (id: string | null) => void;
  sheetSnap: SheetSnap;
  setSheetSnap: (snap: SheetSnap) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  datePreset: DatePreset;
  setDatePreset: (preset: DatePreset) => void;
  customStartDate: string;
  setCustomStartDate: (date: string) => void;
  customEndDate: string;
  setCustomEndDate: (date: string) => void;
  radiusKm: number | null;
  setRadiusKm: (radius: number | null) => void;
  selectedTagSlugs: string[];
  setSelectedTagSlugs: (slugs: string[]) => void;
  areaLabel: string;
  setAreaLabel: (label: string) => void;
  areaCenter: Coordinates | null;
  setAreaCenter: (coords: Coordinates | null) => void;
  userLocation: Coordinates | null;
  setUserLocation: (coords: Coordinates | null) => void;
  cameraCommand: MapCameraCommand | null;
  flyToLocation: (center: Coordinates, zoom?: number) => void;
  activeFilterCount: number;
  clearFilters: () => void;
}

const ExploreContext = createContext<ExploreContextValue | null>(null);

export const ExploreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bbox, setBbox] = useState<BoundingBox | null>(null);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('half');
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('upcoming');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [selectedTagSlugs, setSelectedTagSlugs] = useState<string[]>([]);
  const [areaLabel, setAreaLabel] = useState('Lusaka');
  const [areaCenter, setAreaCenter] = useState<Coordinates | null>(null);
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [cameraCommand, setCameraCommand] = useState<MapCameraCommand | null>(null);

  const flyToLocation = useCallback((center: Coordinates, zoom?: number) => {
    setCameraCommand({ center, zoom, nonce: Date.now() });
  }, []);

  const clearFilters = useCallback(() => {
    setDatePreset('upcoming');
    setCustomStartDate('');
    setCustomEndDate('');
    setRadiusKm(null);
    setSelectedTagSlugs([]);
  }, []);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (datePreset !== 'upcoming') count += 1;
    if (radiusKm !== null) count += 1;
    count += selectedTagSlugs.length;
    return count;
  }, [datePreset, radiusKm, selectedTagSlugs]);

  return (
    <ExploreContext.Provider
      value={{
        bbox,
        setBbox,
        activeEventId,
        setActiveEventId,
        sheetSnap,
        setSheetSnap,
        searchQuery,
        setSearchQuery,
        datePreset,
        setDatePreset,
        customStartDate,
        setCustomStartDate,
        customEndDate,
        setCustomEndDate,
        radiusKm,
        setRadiusKm,
        selectedTagSlugs,
        setSelectedTagSlugs,
        areaLabel,
        setAreaLabel,
        areaCenter,
        setAreaCenter,
        userLocation,
        setUserLocation,
        cameraCommand,
        flyToLocation,
        activeFilterCount,
        clearFilters,
      }}
    >
      {children}
    </ExploreContext.Provider>
  );
};

export function useExplore(): ExploreContextValue {
  const ctx = useContext(ExploreContext);
  if (!ctx) throw new Error('useExplore must be used inside ExploreProvider');
  return ctx;
}

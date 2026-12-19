import React, { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { useQuery } from '@tanstack/react-query';
import { searchAreas } from '../../api';
import type { Area, Coordinates } from '../../api/types';
import { PANO_ICONS } from '../../lib/icons';

interface AreaPickerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  currentAreaLabel: string;
  onSelectArea: (area: Area) => void;
  onUseCurrentLocation: (coords: Coordinates) => void;
  onLocationError: (message: string) => void;
}

export const AreaPickerSheet: React.FC<AreaPickerSheetProps> = ({
  isOpen,
  onClose,
  currentAreaLabel,
  onSelectArea,
  onUseCurrentLocation,
  onLocationError,
}) => {
  const [query, setQuery] = useState('');
  const [isLocating, setIsLocating] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const areasQuery = useQuery({
    queryKey: ['areas', query.trim()],
    queryFn: () => searchAreas(query.trim() || undefined),
    enabled: isOpen,
    placeholderData: (prev) => prev,
  });

  if (!isOpen) return null;

  const areas = areasQuery.data ?? [];

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      onLocationError('Location is not supported in this browser.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        onUseCurrentLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        onClose();
      },
      () => {
        setIsLocating(false);
        onLocationError('Location permission unavailable. Choose a Lusaka area below.');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="area-picker-title"
      className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center bg-[var(--color-bg-scrim)] min-[900px]:items-center min-[900px]:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[var(--radius-xl)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-lg)] min-[900px]:rounded-[var(--radius-xl)]"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-[var(--color-border-divider)] px-5 py-3">
          <h2 id="area-picker-title" className="pano-h2 text-[var(--color-text-primary)]">
            Jump to area
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close area picker"
            className="flex h-[48px] w-[48px] -mr-2 items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
          >
            <Icon icon={PANO_ICONS.close} width={20} height={20} aria-hidden="true" />
          </button>
        </header>

        <div className="shrink-0 px-5 pt-4 pb-3 space-y-2">
          <div className="relative flex items-center">
            <Icon
              icon={PANO_ICONS.search}
              width={18}
              height={18}
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 text-[var(--color-text-muted)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Lusaka neighborhoods"
              aria-label="Search Lusaka neighborhoods"
              autoFocus
              className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] pl-10 pr-12 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear neighborhood search"
                className="absolute right-0 flex h-[48px] w-[48px] items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
              >
                <Icon icon={PANO_ICONS.close} width={18} height={18} aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleGeolocate}
            disabled={isLocating}
            className="flex min-h-[48px] w-full items-center gap-3 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 text-left text-[var(--text-body-sm-size)] font-medium text-[var(--color-primary-text)] hover:bg-[var(--color-bg-muted)] disabled:opacity-60 transition-colors"
          >
            <Icon icon={PANO_ICONS.recenter} width={20} height={20} aria-hidden="true" />
            <span>{isLocating ? 'Locating you…' : 'Use my current location'}</span>
          </button>
        </div>

        <div className="pano-scroll flex-1 overflow-y-auto border-t border-[var(--color-border-divider)]">
          {areasQuery.isPending ? (
            <div className="p-5 space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="pano-skeleton h-12 w-full rounded-[var(--radius-sm)]" />
              ))}
            </div>
          ) : areas.length === 0 ? (
            <div className="p-6 text-center text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
              No Lusaka neighborhoods match "{query}".
            </div>
          ) : (
            <div role="list">
              {areas.map((area) => {
                const isSelected = area.name === currentAreaLabel;
                return (
                  <button
                    key={area.id}
                    type="button"
                    role="listitem"
                    onClick={() => {
                      onSelectArea(area);
                      onClose();
                    }}
                    className={`flex min-h-[56px] w-full items-center justify-between gap-3 border-b border-[var(--color-border-divider)] px-5 py-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--color-primary-subtle)]'
                        : 'hover:bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="m-0 text-[var(--text-body-size)] font-semibold text-[var(--color-text-primary)] truncate">
                        {area.name}
                      </p>
                      <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)] truncate">
                        {area.subtitle}
                      </p>
                    </div>
                    {isSelected && (
                      <Icon
                        icon={PANO_ICONS.check}
                        width={20}
                        height={20}
                        className="shrink-0 text-[var(--color-primary-text)]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

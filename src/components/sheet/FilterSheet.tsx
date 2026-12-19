import React, { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { useQuery } from '@tanstack/react-query';
import { listEvents } from '../../api';
import type { BoundingBox, Coordinates, DatePreset, Tag } from '../../api/types';
import { PANO_ICONS } from '../../lib/icons';

interface FilterSheetProps {
  isOpen: boolean;
  onClose: () => void;
  nicheSlug: string;
  tags: Tag[];
  searchQuery: string;
  bbox: BoundingBox | null;
  referenceCenter: Coordinates;
  datePreset: DatePreset;
  customStartDate: string;
  customEndDate: string;
  radiusKm: number | null;
  selectedTagSlugs: string[];
  onApply: (next: {
    datePreset: DatePreset;
    customStartDate: string;
    customEndDate: string;
    radiusKm: number | null;
    selectedTagSlugs: string[];
  }) => void;
}

const DATE_PRESETS: Array<{ value: DatePreset; label: string }> = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'today', label: 'Today' },
  { value: 'this_weekend', label: 'This weekend' },
  { value: 'custom', label: 'Custom' },
];

const RADIUS_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Any' },
  { value: 3, label: '3 km' },
  { value: 5, label: '5 km' },
  { value: 15, label: '15 km' },
  { value: 30, label: '30 km' },
];

export function toLusakaIsoBounds(
  startDate: string,
  endDate: string,
): { startsAfter?: string; endsBefore?: string } {
  return {
    startsAfter: startDate ? `${startDate}T00:00:00+02:00` : undefined,
    endsBefore: endDate ? `${endDate}T23:59:59+02:00` : undefined,
  };
}

export const FilterSheet: React.FC<FilterSheetProps> = ({
  isOpen,
  onClose,
  nicheSlug,
  tags,
  searchQuery,
  bbox,
  referenceCenter,
  datePreset,
  customStartDate,
  customEndDate,
  radiusKm,
  selectedTagSlugs,
  onApply,
}) => {
  const [draftDate, setDraftDate] = useState<DatePreset>(datePreset);
  const [draftStart, setDraftStart] = useState(customStartDate);
  const [draftEnd, setDraftEnd] = useState(customEndDate);
  const [draftRadius, setDraftRadius] = useState<number | null>(radiusKm);
  const [draftTags, setDraftTags] = useState<string[]>(selectedTagSlugs);

  useEffect(() => {
    if (!isOpen) return;
    setDraftDate(datePreset);
    setDraftStart(customStartDate);
    setDraftEnd(customEndDate);
    setDraftRadius(radiusKm);
    setDraftTags(selectedTagSlugs);
  }, [isOpen, datePreset, customStartDate, customEndDate, radiusKm, selectedTagSlugs]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const customBounds = draftDate === 'custom' ? toLusakaIsoBounds(draftStart, draftEnd) : {};

  const previewQuery = useQuery({
    queryKey: [
      'events-filter-preview',
      nicheSlug,
      searchQuery,
      draftDate,
      draftStart,
      draftEnd,
      draftRadius ?? 'any',
      draftTags.join(','),
      referenceCenter.lat.toFixed(3),
      referenceCenter.lng.toFixed(3),
      draftRadius === null && bbox
        ? `${bbox.west.toFixed(3)},${bbox.south.toFixed(3)},${bbox.east.toFixed(3)},${bbox.north.toFixed(3)}`
        : 'radius-or-all',
    ],
    queryFn: () =>
      listEvents({
        niche: nicheSlug,
        q: searchQuery || undefined,
        datePreset: draftDate,
        startsAfter: customBounds.startsAfter,
        endsBefore: customBounds.endsBefore,
        tagSlugs: draftTags.length > 0 ? draftTags : undefined,
        bbox: draftRadius === null ? (bbox ?? undefined) : undefined,
        lat: referenceCenter.lat,
        lng: referenceCenter.lng,
        radiusKm: draftRadius ?? undefined,
      }),
    enabled: isOpen,
    placeholderData: (prev) => prev,
  });

  if (!isOpen) return null;

  const previewCount = previewQuery.data?.totalCount;

  const toggleTag = (slug: string) => {
    setDraftTags((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug],
    );
  };

  const handleClear = () => {
    setDraftDate('upcoming');
    setDraftStart('');
    setDraftEnd('');
    setDraftRadius(null);
    setDraftTags([]);
  };

  const handleSubmit = () => {
    onApply({
      datePreset: draftDate,
      customStartDate: draftDate === 'custom' ? draftStart : '',
      customEndDate: draftDate === 'custom' ? draftEnd : '',
      radiusKm: draftRadius,
      selectedTagSlugs: draftTags,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="filter-sheet-title"
      className="fixed inset-0 z-[var(--z-modal)] flex items-end justify-center bg-[var(--color-bg-scrim)] min-[900px]:items-center min-[900px]:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[var(--radius-xl)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-lg)] min-[900px]:rounded-[var(--radius-xl)]"
      >
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-[var(--color-border-divider)] px-5 py-3">
          <h2 id="filter-sheet-title" className="pano-h2 text-[var(--color-text-primary)]">
            Filters
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="flex h-[48px] w-[48px] -mr-2 items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
          >
            <Icon icon={PANO_ICONS.close} width={20} height={20} aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable body */}
        <div className="pano-scroll flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Date presets */}
          <section className="space-y-3">
            <h3 className="pano-h3 text-[var(--color-text-primary)]">When</h3>
            <div className="flex flex-wrap gap-2">
              {DATE_PRESETS.map((preset) => {
                const active = draftDate === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraftDate(preset.value)}
                    className={`min-h-[48px] rounded-[var(--radius-pill)] px-4 text-[var(--text-body-sm-size)] font-medium transition-colors ${
                      active
                        ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)] font-semibold'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {draftDate === 'custom' && (
              <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-[var(--text-caption-size)] font-medium text-[var(--color-text-secondary)]">
                  <span>From (CAT)</span>
                  <input
                    type="date"
                    value={draftStart}
                    onChange={(e) => setDraftStart(e.target.value)}
                    className="h-[48px] rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-[var(--text-caption-size)] font-medium text-[var(--color-text-secondary)]">
                  <span>To (CAT)</span>
                  <input
                    type="date"
                    value={draftEnd}
                    min={draftStart || undefined}
                    onChange={(e) => setDraftEnd(e.target.value)}
                    className="h-[48px] rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] tabular-nums"
                  />
                </label>
              </div>
            )}
          </section>

          {/* Distance radius */}
          <section className="border-t border-[var(--color-border-divider)] pt-5 space-y-3">
            <h3 className="pano-h3 text-[var(--color-text-primary)]">Distance</h3>
            <div className="flex flex-wrap gap-2">
              {RADIUS_OPTIONS.map((option) => {
                const active = draftRadius === option.value;
                return (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDraftRadius(option.value)}
                    className={`min-h-[48px] rounded-[var(--radius-pill)] px-4 text-[var(--text-body-sm-size)] font-medium tabular-nums transition-colors ${
                      active
                        ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)] font-semibold'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Niche tags */}
          {tags.length > 0 && (
            <section className="border-t border-[var(--color-border-divider)] pt-5 space-y-3">
              <h3 className="pano-h3 text-[var(--color-text-primary)]">Topics</h3>
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => {
                  const active = draftTags.includes(tag.slug);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleTag(tag.slug)}
                      className={`min-h-[48px] rounded-[var(--radius-pill)] px-4 text-[var(--text-body-sm-size)] font-medium transition-colors ${
                        active
                          ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)] font-semibold'
                          : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Footer: Clear all + Single Primary Action */}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--color-border-divider)] px-5 py-3.5">
          <button
            type="button"
            onClick={handleClear}
            className="min-h-[48px] rounded-[var(--radius-md)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
          >
            Clear all
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            className="pano-btn-primary inline-flex min-h-[48px] flex-1 max-w-[220px] items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold tabular-nums"
          >
            {previewCount === undefined
              ? 'Show events'
              : `Show ${previewCount} ${previewCount === 1 ? 'event' : 'events'}`}
          </button>
        </footer>
      </div>
    </div>
  );
};

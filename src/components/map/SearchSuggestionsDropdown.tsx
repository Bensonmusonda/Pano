import React from 'react';
import { Icon } from '@iconify/react';
import type { EventSummary, Venue } from '../../api/types';
import { formatEventShortDate } from '../../lib/formatDate';
import { PANO_ICONS } from '../../lib/icons';

interface SearchSuggestionsDropdownProps {
  query: string;
  events: EventSummary[];
  venues: Venue[];
  isLoading: boolean;
  onSelectEvent: (event: EventSummary) => void;
  onSelectVenue: (venue: Venue) => void;
}

export const SearchSuggestionsDropdown: React.FC<SearchSuggestionsDropdownProps> = ({
  query,
  events,
  venues,
  isLoading,
  onSelectEvent,
  onSelectVenue,
}) => {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const topEvents = events.slice(0, 5);
  const topVenues = venues.slice(0, 3);
  const hasAny = topEvents.length > 0 || topVenues.length > 0;

  return (
    <div
      role="listbox"
      aria-label="Locate matching events or venues on the map"
      className="pano-scroll max-h-[320px] overflow-y-auto border-t border-[var(--color-border-divider)] bg-[var(--color-bg-elevated)]"
    >
      {isLoading && !hasAny ? (
        <p className="m-0 px-4 py-3.5 text-[var(--text-body-sm-size)] text-[var(--color-text-muted)]">
          Searching Lusaka…
        </p>
      ) : !hasAny ? (
        <p className="m-0 px-4 py-3.5 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
          No matching events or Lusaka venues for &ldquo;{trimmed}&rdquo;.
        </p>
      ) : (
        <>
          {topEvents.length > 0 && (
            <div>
              <p className="m-0 px-4 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Events — tap to locate on map
              </p>
              {topEvents.map((evt, idx) => (
                <button
                  key={evt.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => onSelectEvent(evt)}
                  className={`flex min-h-[54px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--color-bg-subtle)] transition-colors ${
                    idx < topEvents.length - 1 || topVenues.length > 0
                      ? 'border-b border-[var(--color-border-divider)]'
                      : ''
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]">
                    <Icon icon={PANO_ICONS.location} width={16} height={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                      {evt.title}
                    </span>
                    <span className="block truncate text-[var(--text-caption-size)] text-[var(--color-text-secondary)] tabular-nums">
                      {formatEventShortDate(evt.startsAt, evt.timezone)} · {evt.venueName}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {topVenues.length > 0 && (
            <div>
              <p className="m-0 px-4 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Lusaka venues
              </p>
              {topVenues.map((venue, idx) => (
                <button
                  key={venue.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => onSelectVenue(venue)}
                  className={`flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--color-bg-subtle)] transition-colors ${
                    idx < topVenues.length - 1
                      ? 'border-b border-[var(--color-border-divider)]'
                      : ''
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]">
                    <Icon icon={PANO_ICONS.exploreOutline} width={16} height={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                      {venue.name}
                    </span>
                    <span className="block truncate text-[var(--text-caption-size)] text-[var(--color-text-muted)]">
                      {venue.areaName} · {venue.landmarkHint}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

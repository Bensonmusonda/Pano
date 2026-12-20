import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import type { EventSummary } from '../../api/types';
import {
  formatDistanceKm,
  formatEventDateBadge,
  formatEventShortDate,
} from '../../lib/formatDate';
import { PANO_ICONS } from '../../lib/icons';
import { useSaved } from '../../state/SavedContext';

interface EventCardProps {
  event: EventSummary;
  isActive: boolean;
  onHighlight: (event: EventSummary) => void;
  showSaveButton?: boolean;
  onSaveToggle?: (event: EventSummary, saved: boolean) => void;
}

export const EventCard: React.FC<EventCardProps> = ({
  event,
  isActive,
  onHighlight,
  showSaveButton = true,
  onSaveToggle,
}) => {
  const navigate = useNavigate();
  const { isEventSaved, toggleSavedEvent } = useSaved();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const saved = isEventSaved(event.id);
  const distanceLabel = formatDistanceKm(event.distanceKm);
  const isCancelled = event.status === 'cancelled';
  const visibleTags = event.tags.slice(0, 2);
  const cardImageUrl = event.thumbUrl || event.flyerUrl;
  const showImage = Boolean(cardImageUrl && failedUrl !== cardImageUrl);
  const dateBadge = formatEventDateBadge(event.startsAt, event.timezone);

  const handleRowClick = () => {
    if (isActive) {
      navigate(`/events/${event.id}`);
      return;
    }
    onHighlight(event);
  };

  const handleToggleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const nextSaved = await toggleSavedEvent(event.id);
    onSaveToggle?.(event, nextSaved);
  };

  return (
    <article
      data-event-card-id={event.id}
      onClick={handleRowClick}
      className={`group relative flex cursor-pointer items-start justify-between gap-3 border-b border-[var(--color-border-divider)] px-5 py-[var(--event-row-py)] transition-colors ${
        isActive
          ? 'bg-[var(--color-primary-subtle)]'
          : 'bg-transparent hover:bg-[var(--color-bg-subtle)]'
      } ${isCancelled ? 'opacity-75' : ''}`}
    >
      {/* Active left indicator bar */}
      {isActive && (
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-0 top-0 w-[3px] bg-[var(--color-primary)]"
        />
      )}

      {/* Main metadata column */}
      <div className="min-w-0 flex-1 space-y-1">
        {/* Time + distance / status */}
        <div className="flex items-center gap-2">
          <p className="m-0 text-[var(--text-caption-size)] font-semibold text-[var(--color-primary-text)] tabular-nums">
            {formatEventShortDate(event.startsAt, event.timezone)}
          </p>
          {distanceLabel && (
            <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
              · {distanceLabel}
            </span>
          )}
          {isCancelled && (
            <span className="text-[var(--text-caption-size)] font-semibold text-[var(--color-error-text)]">
              · Cancelled
            </span>
          )}
        </div>

        {/* Title (direct link to detail page on first click) */}
        <h3 className="m-0 font-display text-[var(--text-body-size)] font-semibold leading-snug text-[var(--color-text-primary)] line-clamp-2">
          <Link
            to={`/events/${event.id}`}
            onClick={(e) => e.stopPropagation()}
            className="text-inherit no-underline group-hover:underline decoration-[var(--color-border-input)] underline-offset-2"
          >
            {event.title}
          </Link>
        </h3>

        {/* Venue + landmark hint */}
        <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)] truncate">
          <span>{event.venueName}</span>
          {event.landmarkHint ? (
            <span className="text-[var(--color-text-muted)]"> · {event.landmarkHint}</span>
          ) : null}
        </p>

        {/* Quiet inline tags (max 2, zero pill clutter) */}
        {visibleTags.length > 0 && (
          <p className="m-0 pt-0.5 text-[var(--text-caption-size)] font-medium text-[var(--color-text-muted)] truncate">
            {visibleTags.map((t) => t.name).join(' · ')}
          </p>
        )}
      </div>

      {/* Right compact square thumbnail/date tile + bookmark action */}
      <div className="flex shrink-0 items-center gap-1 pt-0.5">
        {showImage ? (
          <img
            src={cardImageUrl!}
            alt=""
            loading="lazy"
            onError={() => setFailedUrl(cardImageUrl ?? null)}
            className="h-[var(--event-thumb-size)] w-[var(--event-thumb-size)] rounded-[var(--radius-md)] object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className={`flex h-[var(--event-thumb-size)] w-[var(--event-thumb-size)] flex-col items-center justify-center rounded-[var(--radius-md)] transition-colors ${
              isActive
                ? 'bg-[var(--color-bg-surface)] text-[var(--color-primary-text)]'
                : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]'
            }`}
          >
            <span className="text-[11px] font-semibold tracking-wider text-[var(--color-primary-text)] leading-none">
              {dateBadge.month}
            </span>
            <span className="mt-1 text-[20px] font-semibold leading-none tabular-nums">
              {dateBadge.day}
            </span>
          </div>
        )}

        {showSaveButton && (
          <button
            type="button"
            onClick={(e) => void handleToggleSave(e)}
            aria-label={saved ? `Remove ${event.title} from Interested` : `Mark interested in ${event.title}`}
            aria-pressed={saved}
            title={saved ? 'Saved in Interested' : 'Save event'}
            className={`-mr-2 flex h-[48px] w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] transition-colors ${
              saved
                ? 'text-[var(--color-primary-text)] hover:bg-[var(--color-primary-subtle)]'
                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Icon
              icon={saved ? PANO_ICONS.bookmarkSolid : PANO_ICONS.bookmarkOutline}
              width={20}
              height={20}
              aria-hidden="true"
            />
          </button>
        )}
      </div>
    </article>
  );
};

import React from 'react';
import { Icon } from '@iconify/react';
import type { EventSummary } from '../../api/types';
import { formatEventShortDate } from '../../lib/formatDate';
import { PANO_ICONS } from '../../lib/icons';
import { useSaved } from '../../state/SavedContext';

interface EventSquarePreviewProps {
  event: EventSummary;
  onOpenDetail: () => void;
  onClose: () => void;
}

export const EventSquarePreview: React.FC<EventSquarePreviewProps> = ({
  event,
  onOpenDetail,
  onClose,
}) => {
  const { isEventSaved, toggleSavedEvent } = useSaved();
  const isCancelled = event.status === 'cancelled';
  const saved = isEventSaved(event.id);

  return (
    <div
      role="region"
      aria-label={`Selected event: ${event.title}`}
      className="relative w-[240px] rounded-[var(--radius-lg)] bg-[var(--color-bg-surface)] p-4 shadow-[var(--shadow-lg)] flex flex-col justify-between gap-3"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close preview"
        className="absolute right-0.5 top-0.5 flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
      >
        <Icon icon={PANO_ICONS.close} width={18} height={18} aria-hidden="true" />
      </button>

      <div className="space-y-1.5 pr-7">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[var(--text-caption-size)] font-semibold text-[var(--color-primary-text)] tabular-nums">
            {formatEventShortDate(event.startsAt, event.timezone)}
          </span>
          {isCancelled && (
            <span className="text-[var(--text-caption-size)] font-semibold text-[var(--color-error-text)]">
              · Cancelled
            </span>
          )}
        </div>

        <h3 className="pano-h3 text-[var(--color-text-primary)] line-clamp-2">
          {event.title}
        </h3>

        <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)] line-clamp-2">
          {event.venueName}
          {event.landmarkHint ? ` — ${event.landmarkHint}` : ''}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenDetail}
          className="pano-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-semibold whitespace-nowrap"
        >
          <span>View details</span>
          <Icon icon={PANO_ICONS.arrowRight} width={16} height={16} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => void toggleSavedEvent(event.id)}
          aria-label={saved ? 'Remove from Interested' : 'Save to Interested'}
          aria-pressed={saved}
          title={saved ? 'Saved in Interested' : 'Mark interested'}
          className={`flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[var(--radius-md)] transition-colors ${
            saved
              ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]'
              : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Icon
            icon={saved ? PANO_ICONS.bookmarkSolid : PANO_ICONS.bookmarkOutline}
            width={20}
            height={20}
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  );
};

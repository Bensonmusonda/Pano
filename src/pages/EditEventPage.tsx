import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  cancelEvent,
  deleteEvent,
  getAppConfig,
  getEvent,
  searchVenues,
  updateEvent,
} from '../api';
import type { Coordinates, PosterTone, Venue } from '../api/types';
import { FlyerUploader } from '../components/event/FlyerUploader';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { PinDropMap } from '../components/map/PinDropMap';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { env } from '../config/env';
import { catLocalInputToIso, isoToCatLocalInput } from '../lib/catDateTime';
import { PANO_ICONS } from '../lib/icons';

export const EditEventPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [initialized, setInitialized] = useState(false);
  const [title, setTitle] = useState('');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [tagSlugs, setTagSlugs] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [venueId, setVenueId] = useState<string | null>(null);
  const [venueName, setVenueName] = useState('');
  const [areaName, setAreaName] = useState('Lusaka');
  const [landmarkHint, setLandmarkHint] = useState('');
  const [location, setLocation] = useState<Coordinates>({ ...env.mapDefaultCenter });
  const [flyerUrl, setFlyerUrl] = useState<string | null>(null);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [compressedKb, setCompressedKb] = useState<number | null>(null);
  const [posterTone, setPosterTone] = useState<PosterTone>('clay');

  const [venueQuery, setVenueQuery] = useState('');
  const [venueListOpen, setVenueListOpen] = useState(false);
  const [flyToNonce, setFlyToNonce] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const venuePickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!venueListOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (venuePickerRef.current && !venuePickerRef.current.contains(event.target as Node)) {
        setVenueListOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setVenueListOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [venueListOpen]);

  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const eventQuery = useQuery({
    queryKey: ['event-detail', eventId],
    queryFn: () => getEvent(eventId!),
    enabled: Boolean(eventId),
    retry: (failureCount, err) => {
      if (err instanceof ApiError && err.status === 404) return false;
      return failureCount < 1;
    },
  });

  const configQuery = useQuery({
    queryKey: ['app-config'],
    queryFn: () => getAppConfig(),
    staleTime: 60 * 1000,
  });

  const venuesQuery = useQuery({
    queryKey: ['venues-search', venueQuery.trim()],
    queryFn: () => searchVenues({ q: venueQuery.trim() || undefined, limit: 8 }),
    enabled: venueListOpen,
    placeholderData: (prev) => prev,
  });

  const event = eventQuery.data;
  const tags = configQuery.data?.tags ?? [];
  const venues = venuesQuery.data ?? [];

  useEffect(() => {
    if (!event || initialized) return;
    setTitle(event.title);
    setStartLocal(isoToCatLocalInput(event.startsAt));
    setEndLocal(isoToCatLocalInput(event.endsAt));
    setTagSlugs(event.tags.map((t) => t.slug));
    setDescription(event.description);
    setVenueId(event.venueId);
    setVenueName(event.venueName);
    setAreaName(event.areaName);
    setLandmarkHint(event.landmarkHint);
    setLocation({ ...event.location });
    setFlyerUrl(event.flyerUrl);
    setThumbUrl(event.thumbUrl ?? event.flyerUrl);
    setPosterTone(event.posterTone);
    setCancelReason(event.cancelReason ?? '');
    setInitialized(true);
  }, [event, initialized]);

  const saveMutation = useMutation({
    mutationFn: () =>
      updateEvent(eventId!, {
        title: title.trim(),
        description: description.trim(),
        startsAt: catLocalInputToIso(startLocal),
        endsAt: catLocalInputToIso(endLocal),
        tagSlugs,
        venueId,
        venueName: venueName.trim() || landmarkHint.trim().slice(0, 60) || 'Lusaka',
        areaName: areaName.trim() || 'Lusaka',
        landmarkHint: landmarkHint.trim(),
        location,
        flyerUrl,
        thumbUrl,
        posterTone,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['event-detail', eventId], updated);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      navigate(`/events/${eventId}`, {
        replace: true,
        state: { toast: 'Event changes saved' },
      });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to save changes.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelEvent(eventId!, { reason: cancelReason.trim() || undefined }),
    onSuccess: (updated) => {
      setCancelDialogOpen(false);
      queryClient.setQueryData(['event-detail', eventId], updated);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      navigate(`/events/${eventId}`, {
        replace: true,
        state: { toast: 'Event marked as cancelled' },
      });
    },
    onError: (err) => {
      setCancelDialogOpen(false);
      setFormError(err instanceof Error ? err.message : 'Unable to cancel event.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteEvent(eventId!),
    onSuccess: () => {
      setDeleteDialogOpen(false);
      queryClient.removeQueries({ queryKey: ['event-detail', eventId] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      navigate('/', {
        replace: true,
        state: { toast: 'Event deleted permanently' },
      });
    },
    onError: (err) => {
      setDeleteDialogOpen(false);
      setFormError(err instanceof Error ? err.message : 'Unable to delete event.');
    },
  });

  const toggleTag = (slug: string) => {
    setFormError(null);
    setTagSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 5) {
        setFormError('Choose up to 5 topics.');
        return prev;
      }
      return [...prev, slug];
    });
  };

  const handleSelectVenue = (venue: Venue) => {
    setVenueQuery(venue.name);
    setVenueListOpen(false);
    setVenueId(venue.id);
    setVenueName(venue.name);
    setAreaName(venue.areaName);
    setLandmarkHint(venue.landmarkHint);
    setLocation({ ...venue.location });
    setFlyToNonce((n) => n + 1);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (title.trim().length < 3 || title.trim().length > 100) {
      setFormError('Title must be between 3 and 100 characters.');
      return;
    }
    const startMs = Date.parse(catLocalInputToIso(startLocal));
    const endMs = Date.parse(catLocalInputToIso(endLocal));
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      setFormError('End time must be after the start time.');
      return;
    }
    if (tagSlugs.length < 1 || tagSlugs.length > 5) {
      setFormError('Select between 1 and 5 topics.');
      return;
    }
    if (description.trim().length < 10 || description.trim().length > 3000) {
      setFormError('Description must be between 10 and 3000 characters.');
      return;
    }
    if (landmarkHint.trim().length < 3) {
      setFormError('Add a short landmark hint so guests can find the spot.');
      return;
    }

    saveMutation.mutate();
  };

  const isNotFound =
    !eventId ||
    (eventQuery.isError &&
      eventQuery.error instanceof ApiError &&
      eventQuery.error.status === 404);

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title="Edit event"
          onBack={() => navigate(eventId ? `/events/${eventId}` : '/')}
          backAriaLabel="Back to event"
          maxWidthClass="max-w-xl"
        />

        <main className="mx-auto max-w-xl px-4 py-6 pb-16 space-y-6">
          {eventQuery.isPending ? (
            <div aria-busy="true" className="space-y-4">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : isNotFound ? (
            <EmptyState
              title="This event isn't available anymore"
              description="It may have been deleted or removed."
              actionLabel="Back to Lusaka map"
              onAction={() => navigate('/')}
            />
          ) : eventQuery.isError || !event ? (
            <EmptyState
              tone="error"
              title="Unable to load event for editing"
              description="Please check your connection and try again."
              actionLabel="Retry"
              onAction={() => void eventQuery.refetch()}
            />
          ) : !event.canEdit ? (
            <EmptyState
              title="Edit access required"
              description="Only the host who created this event can edit, cancel, or delete it."
              actionLabel="Back to event"
              onAction={() => navigate(`/events/${event.id}`)}
            />
          ) : (
            <>
              <div className="space-y-1">
                <h1 className="pano-h1 text-[var(--color-text-primary)]">Edit event</h1>
                <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                  Update event details, adjust the map pin, or swap the flyer image.
                </p>
              </div>

              {event.status === 'cancelled' && (
                <div
                  role="status"
                  className="rounded-[var(--radius-md)] bg-[var(--color-error-bg)] px-4 py-3 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)]"
                >
                  This event is currently marked as cancelled and hidden from the default Lusaka map.
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[var(--radius-md)] bg-[var(--color-error-bg)] px-4 py-3 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)]"
                >
                  <Icon
                    icon={PANO_ICONS.info}
                    width={18}
                    height={18}
                    className="mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-6">
                {/* Basics */}
                <section className="space-y-4">
                  <h2 className="pano-h3 text-[var(--color-text-primary)]">Basics</h2>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between">
                      <label
                        htmlFor="edit-title"
                        className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                      >
                        Event title
                      </label>
                      <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                        {title.trim().length}/100
                      </span>
                    </div>
                    <input
                      id="edit-title"
                      type="text"
                      maxLength={100}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-start"
                        className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                      >
                        Starts (CAT)
                      </label>
                      <input
                        id="edit-start"
                        type="datetime-local"
                        value={startLocal}
                        onChange={(e) => setStartLocal(e.target.value)}
                        className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] tabular-nums"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="edit-end"
                        className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                      >
                        Ends (CAT)
                      </label>
                      <input
                        id="edit-end"
                        type="datetime-local"
                        value={endLocal}
                        min={startLocal}
                        onChange={(e) => setEndLocal(e.target.value)}
                        className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                      Topics ({tagSlugs.length}/5)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {tags.map((tag) => {
                        const active = tagSlugs.includes(tag.slug);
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
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-desc"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Description
                    </label>
                    <textarea
                      id="edit-desc"
                      rows={4}
                      maxLength={3000}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] p-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] resize-y"
                    />
                  </div>
                </section>

                {/* Location & Landmark */}
                <section className="border-t border-[var(--color-border-divider)] pt-6 space-y-4">
                  <h2 className="pano-h3 text-[var(--color-text-primary)]">Place & landmark</h2>

                  <div ref={venuePickerRef} className="relative space-y-1.5">
                    <label
                      htmlFor="edit-venue-search"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Quick-snap to a seeded Lusaka venue
                    </label>
                    <input
                      id="edit-venue-search"
                      type="search"
                      value={venueQuery}
                      onFocus={() => setVenueListOpen(true)}
                      onChange={(e) => {
                        setVenueQuery(e.target.value);
                        setVenueListOpen(true);
                      }}
                      placeholder="Search Lusaka venues…"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                    {venueListOpen && venues.length > 0 && (
                      <div className="pano-scroll max-h-48 overflow-y-auto rounded-[var(--radius-md)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-lg)]">
                        {venues.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => handleSelectVenue(v)}
                            className="flex min-h-[48px] w-full flex-col items-start justify-center border-b border-[var(--color-border-divider)] px-4 py-2 text-left hover:bg-[var(--color-bg-subtle)]"
                          >
                            <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                              {v.name}
                            </span>
                            <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] truncate">
                              {v.areaName} · {v.landmarkHint}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-venue-name"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Venue or spot name (optional)
                    </label>
                    <input
                      id="edit-venue-name"
                      type="text"
                      maxLength={120}
                      value={venueName}
                      onChange={(e) => {
                        setVenueName(e.target.value);
                        setVenueId(null);
                      }}
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)]"
                    />
                  </div>

                  {initialized && (
                    <PinDropMap
                      value={location}
                      flyToNonce={flyToNonce}
                      onChange={(coords) => setLocation(coords)}
                    />
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-landmark"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Landmark hint
                    </label>
                    <input
                      id="edit-landmark"
                      type="text"
                      maxLength={180}
                      value={landmarkHint}
                      onChange={(e) => setLandmarkHint(e.target.value)}
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)]"
                    />
                    <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)]">
                      Street numbers can be hard to find — mention a gate, shop, or nearby landmark.
                    </p>
                  </div>
                </section>

                {/* Flyer replacement */}
                <section className="border-t border-[var(--color-border-divider)] pt-6 space-y-3">
                  <h2 className="pano-h3 text-[var(--color-text-primary)]">Flyer image</h2>
                  <FlyerUploader
                    flyerUrl={flyerUrl}
                    compressedKb={compressedKb}
                    onUploaded={(url, kb, nextThumbUrl) => {
                      setFlyerUrl(url);
                      setThumbUrl(nextThumbUrl ?? null);
                      setCompressedKb(kb);
                    }}
                    onRemove={() => {
                      setFlyerUrl(null);
                      setThumbUrl(null);
                      setCompressedKb(null);
                    }}
                  />
                </section>

                {/* Single Primary CTA */}
                <div className="pt-2 space-y-3">
                  {formError && (
                    <p role="alert" className="pano-alert-error">
                      {formError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={saveMutation.isPending}
                    className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                  >
                    {saveMutation.isPending ? 'Saving changes…' : 'Save changes'}
                  </button>
                </div>
              </form>

              {/* Quiet Destructive Section below 1px divider */}
              <section
                aria-label="Cancel or delete event"
                className="border-t border-[var(--color-border-divider)] pt-6 space-y-3"
              >
                <h2 className="pano-h3 text-[var(--color-text-primary)]">Manage event status</h2>
                <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                  Cancelling keeps the link live with a notice so attendees know plans changed.
                  Deleting removes the event page permanently.
                </p>

                <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                  {event.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => setCancelDialogOpen(true)}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors"
                    >
                      <Icon icon={PANO_ICONS.cancel} width={18} height={18} aria-hidden="true" />
                      <span>Cancel event</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDeleteDialogOpen(true)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-error-bg)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)] hover:opacity-90 transition-opacity"
                  >
                    <Icon icon={PANO_ICONS.trash} width={18} height={18} aria-hidden="true" />
                    <span>Delete permanently</span>
                  </button>
                </div>
              </section>
            </>
          )}
        </main>

        {/* Cancel confirmation modal */}
        <ConfirmDialog
          isOpen={cancelDialogOpen}
          title="Cancel this event?"
          description="The event will be removed from the default Lusaka map, while anyone opening the direct link will still see a clear Cancelled banner."
          confirmLabel="Mark as cancelled"
          isPending={cancelMutation.isPending}
          onConfirm={() => cancelMutation.mutate()}
          onClose={() => setCancelDialogOpen(false)}
        >
          <div className="space-y-1.5">
            <label
              htmlFor="cancel-reason"
              className="text-[var(--text-caption-size)] font-medium text-[var(--color-text-secondary)]"
            >
              Short note for guests (optional)
            </label>
            <input
              id="cancel-reason"
              type="text"
              maxLength={160}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Moving to next Saturday due to rain"
              className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
            />
          </div>
        </ConfirmDialog>

        {/* Delete confirmation modal */}
        <ConfirmDialog
          isOpen={deleteDialogOpen}
          title="Delete event permanently?"
          description="This permanently removes the event from Lusaka listings and its link will no longer be available. This cannot be undone."
          confirmLabel="Delete permanently"
          isPending={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate()}
          onClose={() => setDeleteDialogOpen(false)}
        />
      </div>
    </AppShell>
  );
};

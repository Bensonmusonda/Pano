import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, blockUser, getEvent } from '../api';
import { MiniEventMap } from '../components/event/MiniEventMap';
import { TypographicPoster } from '../components/event/TypographicPoster';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { ReportModal } from '../components/safety/ReportModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { Toast } from '../components/ui/Toast';
import { buildDirectionLinks } from '../lib/directions';
import { formatEventTimeRange } from '../lib/formatDate';
import { PANO_ICONS } from '../lib/icons';
import { readCachedEventDetail, saveEventDetailOfflineCache } from '../lib/offlineCache';
import { useOnlineStatus } from '../lib/useOnlineStatus';
import { useSlowLoad } from '../lib/useSlowLoad';
import { useAuth } from '../state/AuthContext';
import { useSaved } from '../state/SavedContext';

export const EventDetailPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { currentUser } = useAuth();
  const { isEventSaved, toggleSavedEvent } = useSaved();
  const isOnline = useOnlineStatus();

  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const state = location.state as { toast?: string } | null;
    if (state?.toast) {
      setToastMessage(state.toast);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const eventQuery = useQuery({
    queryKey: ['event-detail', eventId],
    queryFn: async () => {
      try {
        const fetched = await getEvent(eventId!);
        saveEventDetailOfflineCache(fetched);
        return fetched;
      } catch (err) {
        if (err instanceof ApiError && err.code === 'OFFLINE') {
          const cached = readCachedEventDetail(eventId!);
          if (cached) return cached;
        }
        throw err;
      }
    },
    enabled: Boolean(eventId),
    retry: (failureCount, err) => {
      if (err instanceof ApiError && (err.status === 404 || err.code === 'OFFLINE')) return false;
      return failureCount < 1;
    },
  });

  const blockMutation = useMutation({
    mutationFn: (organizerId: string) => blockUser(organizerId),
    onSuccess: () => {
      setBlockDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
      navigate('/', {
        replace: true,
        state: {
          toast: `${event?.organizer.displayName ?? 'Organizer'} blocked. Their events are now hidden.`,
        },
      });
    },
    onError: (err) => {
      setBlockDialogOpen(false);
      setToastMessage(err instanceof Error ? err.message : 'Unable to block organizer.');
    },
  });

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const handleShareLink = async () => {
    setMenuOpen(false);
    const url = window.location.href;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setToastMessage('Event link copied to clipboard.');
    } catch {
      setToastMessage('Copy the link from your browser address bar to share.');
    }
  };

  const handleOpenBlock = () => {
    setMenuOpen(false);
    if (!currentUser) {
      navigate('/auth', { state: { returnTo: `/events/${eventId}` } });
      return;
    }
    setBlockDialogOpen(true);
  };

  const isNotFound =
    !eventId ||
    (eventQuery.isError &&
      eventQuery.error instanceof ApiError &&
      eventQuery.error.status === 404);

  const event = eventQuery.data ?? (!isOnline && eventId ? readCachedEventDetail(eventId) : undefined);
  const isSlowLoad = useSlowLoad(eventQuery.isPending && !event && isOnline);
  const isOwnEvent = Boolean(currentUser && event && event.organizer.id === currentUser.id);

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title="Event"
          onBack={handleBack}
          backAriaLabel="Go back"
          rightSlot={
            event ? (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label="More event options"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  className="flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
                >
                  <Icon icon={PANO_ICONS.more} width={22} height={22} aria-hidden="true" />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-[calc(100%+4px)] z-[var(--z-modal)] w-52 overflow-hidden rounded-[var(--radius-md)] bg-[var(--color-bg-elevated)] p-1 shadow-[var(--shadow-lg)]"
                  >
                    {event.canEdit && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          navigate(`/events/${event.id}/edit`);
                        }}
                        className="flex min-h-[48px] w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 text-left text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors"
                      >
                        <Icon icon={PANO_ICONS.edit} width={18} height={18} aria-hidden="true" />
                        <span>Edit event</span>
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleShareLink()}
                      className="flex min-h-[48px] w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 text-left text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors"
                    >
                      <Icon icon={PANO_ICONS.share} width={18} height={18} aria-hidden="true" />
                      <span>Share link</span>
                    </button>
                    {!isOwnEvent && (
                      <>
                        <div className="my-1 h-[1px] bg-[var(--color-border-divider)]" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            setReportOpen(true);
                          }}
                          className="flex min-h-[48px] w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 text-left text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors"
                        >
                          <Icon icon={PANO_ICONS.shield} width={18} height={18} aria-hidden="true" />
                          <span>Report event</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleOpenBlock}
                          className="flex min-h-[48px] w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 text-left text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)] hover:bg-[var(--color-error-bg)] transition-colors"
                        >
                          <Icon icon={PANO_ICONS.userBlock} width={18} height={18} aria-hidden="true" />
                          <span>Block organizer</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : undefined
          }
        />

        <main className="mx-auto max-w-2xl px-4 py-6 pb-16">
          {eventQuery.isPending && !event ? (
            <div aria-busy="true" aria-label="Loading event details" className="space-y-6">
              {isSlowLoad && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-2.5 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 py-3 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]"
                >
                  <Icon
                    icon={PANO_ICONS.clock}
                    width={18}
                    height={18}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-[var(--color-primary-text)]"
                  />
                  <p className="m-0">
                    Waking up the Lusaka events server… this can take up to 30 seconds after quiet hours.
                  </p>
                </div>
              )}
              <Skeleton className="aspect-[16/10] w-full rounded-[var(--radius-lg)]" />
              <div className="space-y-3">
                <Skeleton className="h-8 w-3/4" />
                <Skeleton className="h-5 w-56" />
              </div>
              <Skeleton className="h-12 w-full rounded-[var(--radius-md)]" />
              <div className="space-y-2.5 pt-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
          ) : isNotFound ? (
            <div className="pt-8">
              <EmptyState
                title="This event isn't available anymore"
                description="It may have ended, been removed by the host, or the link is no longer valid."
                actionLabel="Back to Lusaka map"
                onAction={() => navigate('/')}
              />
            </div>
          ) : !event ? (
            <div className="pt-8">
              <EmptyState
                tone="error"
                title="Unable to load this event"
                description="Please check your connection and try again."
                actionLabel="Retry"
                onAction={() => void eventQuery.refetch()}
              />
            </div>
          ) : (
            (() => {
              const directions = buildDirectionLinks(event.location, event.venueName);
              const isCancelled = event.status === 'cancelled';

              return (
                <article className="space-y-6">
                  {/* Full 16:10 cover or typographic poster */}
                  <TypographicPoster
                    title={event.title}
                    areaName={event.areaName}
                    posterTone={event.posterTone}
                    flyerUrl={event.flyerUrl}
                    isCancelled={isCancelled}
                    size="hero"
                  />

                  {/* Cancelled notice */}
                  {isCancelled && (
                    <div
                      role="alert"
                      className="rounded-[var(--radius-lg)] bg-[var(--color-error-bg)] px-5 py-4 text-[var(--color-error-text)] space-y-1"
                    >
                      <p className="m-0 font-semibold">Cancelled</p>
                      <p className="m-0 text-[var(--text-body-sm-size)]">
                        {event.cancelReason || 'This gathering was cancelled by the organizer.'}
                      </p>
                    </div>
                  )}

                  {/* Display title + Date/time in CAT + Interested toggle */}
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <h1 className="pano-display text-[var(--color-text-primary)]">{event.title}</h1>
                      <p className="m-0 text-[var(--text-body-size)] font-semibold text-[var(--color-primary-text)] tabular-nums">
                        {formatEventTimeRange(event.startsAt, event.endsAt, event.timezone)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                      {(() => {
                        const saved = isEventSaved(event.id);
                        return (
                          <button
                            type="button"
                            aria-pressed={saved}
                            onClick={() => {
                              void toggleSavedEvent(event.id).then((nextSaved) => {
                                setToastMessage(
                                  nextSaved
                                    ? 'Saved to your Interested list.'
                                    : 'Removed from Interested.',
                                );
                              });
                            }}
                            className={`inline-flex min-h-[48px] items-center gap-2 rounded-[var(--radius-md)] px-4 text-[var(--text-body-sm-size)] font-semibold transition-colors ${
                              saved
                                ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]'
                                : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)]'
                            }`}
                          >
                            <Icon
                              icon={saved ? PANO_ICONS.bookmarkSolid : PANO_ICONS.bookmarkOutline}
                              width={18}
                              height={18}
                              aria-hidden="true"
                            />
                            <span>{saved ? 'Interested' : 'Mark interested'}</span>
                          </button>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => void handleShareLink()}
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)] transition-colors"
                      >
                        <Icon icon={PANO_ICONS.share} width={18} height={18} aria-hidden="true" />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>

                  {/* Venue & prominent Landmark Hint */}
                  <section
                    aria-label="Venue and directions"
                    className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-5 space-y-4"
                  >
                    <div className="space-y-1">
                      <p className="m-0 text-[var(--text-h3-size)] font-semibold text-[var(--color-text-primary)]">
                        {event.venueName}
                      </p>
                      <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                        {event.areaName}, Lusaka
                      </p>
                      {event.landmarkHint && (
                        <p className="mt-2 mb-0 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)]">
                          Landmark: {event.landmarkHint}
                        </p>
                      )}
                    </div>

                    {/* Single Primary Button: Get directions */}
                    <a
                      href={directions.googleMaps}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold no-underline"
                    >
                      <Icon icon={PANO_ICONS.directions} width={20} height={20} aria-hidden="true" />
                      <span>Get directions</span>
                    </a>

                    {/* Secondary quiet links for Waze & native geo URI */}
                    <div className="flex flex-wrap items-center gap-4 pt-0.5 text-[var(--text-body-sm-size)]">
                      <a
                        href={directions.waze}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[48px] items-center font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] underline-offset-4 hover:underline"
                      >
                        Open in Waze
                      </a>
                      <a
                        href={directions.geoUri}
                        className="inline-flex min-h-[48px] items-center font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] underline-offset-4 hover:underline"
                      >
                        Open in Maps app
                      </a>
                    </div>
                  </section>

                  {/* Interactive mini map preview — tap to locate on full Lusaka map */}
                  <MiniEventMap
                    location={event.location}
                    venueName={event.venueName}
                    onViewOnMap={() =>
                      navigate('/', {
                        state: { focusEvent: event },
                      })
                    }
                  />

                  {/* Description */}
                  <section className="border-t border-[var(--color-border-divider)] pt-5 space-y-2.5">
                    <h2 className="pano-h3 text-[var(--color-text-primary)]">About this event</h2>
                    <p className="m-0 text-[var(--text-body-size)] text-[var(--color-text-secondary)] leading-[var(--text-body-lh)] whitespace-pre-line">
                      {event.description}
                    </p>
                  </section>

                  {/* All tags */}
                  {event.tags.length > 0 && (
                    <section aria-label="Event topics" className="flex flex-wrap gap-2">
                      {event.tags.map((tag) => (
                        <span
                          key={tag.id}
                          className="rounded-[var(--radius-pill)] bg-[var(--color-bg-subtle)] px-3.5 py-1.5 text-[var(--text-caption-size)] font-medium text-[var(--color-text-secondary)]"
                        >
                          {tag.name}
                        </span>
                      ))}
                    </section>
                  )}

                  {/* Organizer row linking to public organizer profile */}
                  <section
                    aria-label="Organizer"
                    className="border-t border-[var(--color-border-divider)] pt-5"
                  >
                    <Link
                      to={`/users/${event.organizer.id}`}
                      className="flex min-h-[56px] items-center gap-3.5 rounded-[var(--radius-md)] py-1 no-underline hover:bg-[var(--color-bg-subtle)] px-2 -mx-2 transition-colors"
                    >
                      {event.organizer.avatarUrl ? (
                        <img
                          src={event.organizer.avatarUrl}
                          alt={event.organizer.displayName}
                          className="h-12 w-12 shrink-0 rounded-[var(--radius-pill)] object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-primary-subtle)] text-[var(--text-body-size)] font-semibold text-[var(--color-primary-text)]">
                          {event.organizer.initials}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="m-0 text-[var(--text-caption-size)] font-medium text-[var(--color-text-muted)]">
                          Hosted by
                        </p>
                        <p className="m-0 text-[var(--text-body-size)] font-semibold text-[var(--color-text-primary)] truncate">
                          {event.organizer.displayName}
                        </p>
                        {event.organizer.bio && (
                          <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)] line-clamp-2">
                            {event.organizer.bio}
                          </p>
                        )}
                      </div>
                      <Icon
                        icon={PANO_ICONS.arrowRight}
                        width={18}
                        height={18}
                        aria-hidden="true"
                        className="shrink-0 text-[var(--color-text-muted)]"
                      />
                    </Link>
                  </section>

                  <div className="pt-2">
                    <Link
                      to="/"
                      className="inline-flex min-h-[48px] items-center gap-2 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] no-underline"
                    >
                      <Icon icon={PANO_ICONS.back} width={18} height={18} aria-hidden="true" />
                      <span>Explore more events in Lusaka</span>
                    </Link>
                  </div>
                </article>
              );
            })()
          )}
        </main>

        {event && (
          <>
            <ReportModal
              isOpen={reportOpen}
              targetType="event"
              targetId={event.id}
              targetLabel={event.title}
              onClose={() => setReportOpen(false)}
              onSubmitted={() =>
                setToastMessage(
                  "Thanks for letting us know. We'll review this within 24 hours.",
                )
              }
            />

            <ConfirmDialog
              isOpen={blockDialogOpen}
              title={`Block ${event.organizer.displayName}?`}
              description="Their events will be hidden from your Lusaka map and feed immediately. You can unblock them anytime in Settings."
              confirmLabel="Block organizer"
              cancelLabel="Cancel"
              isPending={blockMutation.isPending}
              onConfirm={() => blockMutation.mutate(event.organizer.id)}
              onClose={() => setBlockDialogOpen(false)}
            />
          </>
        )}

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};

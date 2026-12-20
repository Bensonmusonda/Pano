import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createWish,
  deleteWish,
  getAppConfig,
  getEventsByIds,
  listWishes,
  searchAreas,
  toggleWishSupport,
} from '../api';
import type { CreateWishPayload, EventSummary, EventWish } from '../api/types';
import { EventCard } from '../components/event/EventCard';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { WishComposerSheet } from '../components/sheet/WishComposerSheet';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { Toast } from '../components/ui/Toast';
import { env } from '../config/env';
import { PANO_ICONS } from '../lib/icons';
import { useAuth } from '../state/AuthContext';
import { useSaved } from '../state/SavedContext';

type SavedSection = 'interested' | 'wishes';
type WishScope = 'all' | 'backed' | 'mine';
type WishSort = 'popular' | 'newest';

export const SavedPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser } = useAuth();
  const { savedEventIds } = useSaved();

  const initialTab: SavedSection =
    searchParams.get('tab') === 'wishes' ? 'wishes' : 'interested';
  const [activeTab, setActiveTab] = useState<SavedSection>(initialTab);
  const [wishAreaSlug, setWishAreaSlug] = useState<string>('all');
  const [wishScope, setWishScope] = useState<WishScope>('all');
  const [wishSort, setWishSort] = useState<WishSort>('popular');
  const [composerOpen, setComposerOpen] = useState(false);
  const [wishToDelete, setWishToDelete] = useState<EventWish | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const actorId = currentUser?.id ?? 'guest-local';

  const configQuery = useQuery({
    queryKey: ['app-config'],
    queryFn: () => getAppConfig(),
    staleTime: 60 * 1000,
  });

  const areasQuery = useQuery({
    queryKey: ['areas-all'],
    queryFn: () => searchAreas(),
    staleTime: 5 * 60 * 1000,
  });

  const activeNicheSlug = configQuery.data?.activeNiche.slug ?? env.defaultNicheSlug;
  const nicheTags = configQuery.data?.tags ?? [];
  const areas = areasQuery.data ?? [];

  const savedEventsQuery = useQuery({
    queryKey: ['saved-events', savedEventIds.join(',')],
    queryFn: () => getEventsByIds(savedEventIds),
    enabled: savedEventIds.length > 0,
  });

  const wishesQuery = useQuery({
    queryKey: ['wishes', activeNicheSlug],
    queryFn: () => listWishes({ niche: activeNicheSlug }),
  });

  const createWishMutation = useMutation({
    mutationFn: (payload: CreateWishPayload) => createWish(payload),
    onSuccess: (created) => {
      setComposerOpen(false);
      setWishScope('all');
      setWishAreaSlug('all');
      void queryClient.invalidateQueries({ queryKey: ['wishes'] });
      setToastMessage(`Wish posted for ${created.areaName}.`);
    },
    onError: (err) => {
      setToastMessage(err instanceof Error ? err.message : 'Unable to post wish right now.');
    },
  });

  const supportMutation = useMutation({
    mutationFn: (wishId: string) => toggleWishSupport(wishId),
    onMutate: async (wishId) => {
      await queryClient.cancelQueries({ queryKey: ['wishes', activeNicheSlug] });
      const previous = queryClient.getQueryData<EventWish[]>(['wishes', activeNicheSlug]);
      if (previous) {
        queryClient.setQueryData<EventWish[]>(
          ['wishes', activeNicheSlug],
          previous.map((w) => {
            if (w.id !== wishId) return w;
            const backed = w.isBackedByMe ?? w.supporterIds.includes(actorId);
            return {
              ...w,
              isBackedByMe: !backed,
              supporterIds: backed
                ? w.supporterIds.filter((id) => id !== actorId)
                : [...w.supporterIds, actorId],
              supportCount: backed ? Math.max(0, w.supportCount - 1) : w.supportCount + 1,
            };
          }),
        );
      }
      return { previous };
    },
    onError: (_err, _wishId, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(['wishes', activeNicheSlug], ctx.previous);
      }
      setToastMessage('Unable to update wish support.');
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['wishes'] });
    },
  });

  const deleteWishMutation = useMutation({
    mutationFn: (wishId: string) => deleteWish(wishId),
    onSuccess: () => {
      setWishToDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['wishes'] });
      setToastMessage('Wish removed.');
    },
    onError: (err) => {
      setWishToDelete(null);
      setToastMessage(err instanceof Error ? err.message : 'Unable to remove wish.');
    },
  });

  const switchTab = (next: SavedSection) => {
    setActiveTab(next);
    setSearchParams(next === 'wishes' ? { tab: 'wishes' } : {}, { replace: true });
  };

  const savedEvents = savedEventIds.length === 0 ? [] : (savedEventsQuery.data ?? []);

  const { upcomingSaved, pastOrCancelledSaved } = useMemo(() => {
    const nowMs = Date.now();
    const upcoming: EventSummary[] = [];
    const earlier: EventSummary[] = [];
    for (const evt of savedEvents) {
      if (evt.status === 'published' && Date.parse(evt.endsAt) >= nowMs) {
        upcoming.push(evt);
      } else {
        earlier.push(evt);
      }
    }
    return { upcomingSaved: upcoming, pastOrCancelledSaved: earlier };
  }, [savedEvents]);

  const allWishes = wishesQuery.data ?? [];

  const filteredWishes = useMemo(() => {
    let list = allWishes.filter((w) => {
      if (wishAreaSlug !== 'all' && w.areaSlug !== wishAreaSlug) return false;
      const isBacked = w.isBackedByMe ?? w.supporterIds.includes(actorId);
      const isPosted = w.isPostedByMe ?? w.author.id === actorId;
      if (wishScope === 'backed' && !isBacked) return false;
      if (wishScope === 'mine' && !isPosted) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      if (wishSort === 'newest') {
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      }
      if (b.supportCount !== a.supportCount) return b.supportCount - a.supportCount;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });

    return list;
  }, [allWishes, wishAreaSlug, wishScope, wishSort, actorId]);

  const handleHostWish = (wish: EventWish) => {
    const matchingArea = areas.find((a) => a.slug === wish.areaSlug);
    navigate('/events/new', {
      state: {
        fromWish: {
          id: wish.id,
          title: wish.title,
          details: wish.details,
          areaName: wish.areaName,
          location: matchingArea?.center ?? env.mapDefaultCenter,
          tagSlugs: wish.tags.map((t) => t.slug),
        },
      },
    });
  };

  const handleLocateOnMap = (evt: EventSummary) => {
    navigate('/', { state: { focusEvent: evt } });
  };

  return (
    <AppShell>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)] pb-[calc(var(--nav-bottom-height)+24px)] min-[900px]:pb-12">
        <PageHeader
          title="Saved"
          onBack={() => navigate('/')}
          backAriaLabel="Back to Explore"
          rightSlot={
            activeTab === 'wishes' ? (
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                aria-label="Make a wish"
                title="Make a wish"
                className="flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-primary-text)] hover:bg-[var(--color-primary-subtle)] transition-colors"
              >
                <Icon icon={PANO_ICONS.plus} width={22} height={22} aria-hidden="true" />
              </button>
            ) : undefined
          }
        />

        <main className="mx-auto max-w-2xl px-4 py-5 space-y-6">
          {/* Primary Segmented Switch: Interested | Wishes */}
          <div
            role="tablist"
            aria-label="Saved events and community wishes"
            className="grid grid-cols-2 gap-1 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'interested'}
              onClick={() => switchTab('interested')}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 text-[var(--text-body-sm-size)] font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'interested'
                  ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Icon
                icon={
                  activeTab === 'interested'
                    ? PANO_ICONS.bookmarkSolid
                    : PANO_ICONS.bookmarkOutline
                }
                width={18}
                height={18}
                aria-hidden="true"
              />
              <span>Interested</span>
              <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                {savedEventIds.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'wishes'}
              onClick={() => switchTab('wishes')}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-sm)] px-3 text-[var(--text-body-sm-size)] font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'wishes'
                  ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <Icon
                icon={
                  activeTab === 'wishes'
                    ? PANO_ICONS.lightbulbSolid
                    : PANO_ICONS.lightbulbOutline
                }
                width={18}
                height={18}
                aria-hidden="true"
              />
              <span>Wishes</span>
              <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                {allWishes.length}
              </span>
            </button>
          </div>

          {/* TAB 1: INTERESTED EVENTS */}
          {activeTab === 'interested' && (
            <section aria-label="Events you are interested in" className="space-y-6">
              {savedEventIds.length === 0 ? (
                <div className="pt-4">
                  <EmptyState
                    title="No saved events yet"
                    description="Tap the bookmark icon on any Lusaka event to keep track of gatherings you want to attend."
                    actionLabel="Explore Lusaka map"
                    onAction={() => navigate('/')}
                  />
                </div>
              ) : savedEventsQuery.isPending ? (
                <div aria-busy="true" className="space-y-3">
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ) : savedEvents.length === 0 ? (
                <div className="pt-4">
                  <EmptyState
                    title="Your saved events are no longer listed"
                    description="Events you previously saved may have been removed by their hosts."
                    actionLabel="Explore Lusaka map"
                    onAction={() => navigate('/')}
                  />
                </div>
              ) : (
                <>
                  {upcomingSaved.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between px-1">
                        <h2 className="pano-h3 text-[var(--color-text-primary)]">
                          Upcoming plans
                        </h2>
                        <span className="text-[var(--text-caption-size)] font-medium text-[var(--color-text-muted)] tabular-nums">
                          {upcomingSaved.length}{' '}
                          {upcomingSaved.length === 1 ? 'event' : 'events'}
                        </span>
                      </div>

                      <div role="list" className="-mx-4">
                        {upcomingSaved.map((evt) => (
                          <div key={evt.id} role="listitem">
                            <EventCard
                              event={evt}
                              isActive={false}
                              onHighlight={() => navigate(`/events/${evt.id}`)}
                              onSaveToggle={(_item, saved) => {
                                if (!saved) {
                                  setToastMessage('Removed from Interested.');
                                }
                              }}
                            />
                            <div className="flex items-center gap-4 border-b border-[var(--color-border-divider)] bg-[var(--color-bg-canvas)] px-5 py-1">
                              <button
                                type="button"
                                onClick={() => handleLocateOnMap(evt)}
                                className="inline-flex min-h-[44px] items-center gap-1.5 text-[var(--text-caption-size)] font-semibold text-[var(--color-primary-text)] hover:underline underline-offset-2"
                              >
                                <Icon
                                  icon={PANO_ICONS.location}
                                  width={15}
                                  height={15}
                                  aria-hidden="true"
                                />
                                <span>Show on map</span>
                              </button>
                              <span
                                aria-hidden="true"
                                className="text-[var(--color-text-muted)]"
                              >
                                ·
                              </span>
                              <Link
                                to={`/events/${evt.id}`}
                                className="inline-flex min-h-[44px] items-center text-[var(--text-caption-size)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] no-underline hover:underline underline-offset-2"
                              >
                                Details & directions
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {pastOrCancelledSaved.length > 0 && (
                    <div className="space-y-1 pt-2">
                      <h2 className="pano-h3 px-1 text-[var(--color-text-secondary)]">
                        Past & cancelled
                      </h2>
                      <div role="list" className="-mx-4">
                        {pastOrCancelledSaved.map((evt) => (
                          <div key={evt.id} role="listitem">
                            <EventCard
                              event={evt}
                              isActive={false}
                              onHighlight={() => navigate(`/events/${evt.id}`)}
                              onSaveToggle={(_item, saved) => {
                                if (!saved) setToastMessage('Removed from Interested.');
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Subtle bridge to Wishes */}
              <div className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <p className="m-0 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                    Not seeing what you are looking for?
                  </p>
                  <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                    Drop a wish for your Lusaka neighborhood so hosts know what people want.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    switchTab('wishes');
                    setComposerOpen(true);
                  }}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] shadow-[var(--shadow-sm)] hover:bg-[var(--color-bg-muted)] transition-colors whitespace-nowrap"
                >
                  <Icon
                    icon={PANO_ICONS.lightbulbOutline}
                    width={18}
                    height={18}
                    aria-hidden="true"
                  />
                  <span>Make a wish</span>
                </button>
              </div>
            </section>
          )}

          {/* TAB 2: COMMUNITY WISHES */}
          {activeTab === 'wishes' && (
            <section aria-label="Lusaka event wishes" className="space-y-5">
              {/* Calm intro + single primary CTA */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <h1 className="pano-h2 text-[var(--color-text-primary)]">
                    Neighborhood wishes
                  </h1>
                  <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                    Propose a gathering for an area in Lusaka, back ideas you would attend, or
                    step up to host one.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerOpen(true)}
                  className="pano-btn-primary inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-[var(--radius-md)] px-4 text-[var(--text-body-sm-size)] font-semibold whitespace-nowrap"
                >
                  <Icon icon={PANO_ICONS.plus} width={18} height={18} aria-hidden="true" />
                  <span>Make a wish</span>
                </button>
              </div>

              {/* Filter & Sort Controls */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="sr-only" htmlFor="wish-area-filter">
                    Filter wishes by Lusaka area
                  </label>
                  <select
                    id="wish-area-filter"
                    value={wishAreaSlug}
                    onChange={(e) => setWishAreaSlug(e.target.value)}
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)]"
                  >
                    <option value="all">All Lusaka areas</option>
                    {areas.map((area) => (
                      <option key={area.id} value={area.slug}>
                        {area.name}
                      </option>
                    ))}
                  </select>

                  <label className="sr-only" htmlFor="wish-sort-select">
                    Sort wishes
                  </label>
                  <select
                    id="wish-sort-select"
                    value={wishSort}
                    onChange={(e) => setWishSort(e.target.value as WishSort)}
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)]"
                  >
                    <option value="popular">Sort by: Most wanted</option>
                    <option value="newest">Sort by: Newest</option>
                  </select>
                </div>

                <div
                  role="group"
                  aria-label="Filter wishes by involvement"
                  className="flex flex-wrap items-center gap-2"
                >
                  {(
                    [
                      { id: 'all', label: 'All wishes' },
                      { id: 'backed', label: 'Backed by me' },
                      { id: 'mine', label: 'Posted by me' },
                    ] as const
                  ).map((item) => {
                    const active = wishScope === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setWishScope(item.id)}
                        className={`min-h-[44px] rounded-[var(--radius-md)] px-3.5 text-[var(--text-body-sm-size)] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)] font-semibold'
                            : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Wish Rows */}
              {wishesQuery.isPending ? (
                <div aria-busy="true" className="space-y-3">
                  <Skeleton className="h-28 w-full" />
                  <Skeleton className="h-28 w-full" />
                  <Skeleton className="h-28 w-full" />
                </div>
              ) : filteredWishes.length === 0 ? (
                <EmptyState
                  title={
                    wishScope === 'mine'
                      ? "You haven't posted a wish yet"
                      : wishScope === 'backed'
                        ? 'No backed wishes yet'
                        : 'No wishes in this area yet'
                  }
                  description={
                    wishScope === 'backed'
                      ? 'Tap "I\'d go" on any neighborhood idea to show hosts there is interest.'
                      : 'Be the first to suggest a gathering in this part of Lusaka.'
                  }
                  actionLabel="Make a wish"
                  onAction={() => setComposerOpen(true)}
                />
              ) : (
                <div role="list" className="-mx-4 border-t border-[var(--color-border-divider)]">
                  {filteredWishes.map((wish) => {
                    const backed = wish.isBackedByMe ?? wish.supporterIds.includes(actorId);
                    const canDelete =
                      wish.canDelete ??
                      (wish.author.id === actorId || currentUser?.role === 'admin');
                    const isFulfilled = wish.status === 'fulfilled';
                    const isGuestAuthor =
                      wish.author.id === 'guest' || wish.author.id === 'guest-local';

                    return (
                      <article
                        key={wish.id}
                        role="listitem"
                        className="border-b border-[var(--color-border-divider)] px-5 py-4 space-y-2.5"
                      >
                        {/* Quiet unboxed metadata line */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[var(--text-caption-size)]">
                          <span className="font-semibold text-[var(--color-primary-text)]">
                            {wish.areaName}
                          </span>
                          <span aria-hidden="true" className="text-[var(--color-text-muted)]">
                            ·
                          </span>
                          <span className="text-[var(--color-text-secondary)]">
                            {wish.preferredTiming}
                          </span>
                          {wish.tags.length > 0 && (
                            <>
                              <span aria-hidden="true" className="text-[var(--color-text-muted)]">
                                ·
                              </span>
                              <span className="text-[var(--color-text-muted)]">
                                {wish.tags.map((t) => t.name).join(' · ')}
                              </span>
                            </>
                          )}
                          {isFulfilled && (
                            <>
                              <span aria-hidden="true" className="text-[var(--color-text-muted)]">
                                ·
                              </span>
                              <span className="font-semibold text-[var(--color-success-text)]">
                                Hosted
                              </span>
                            </>
                          )}
                        </div>

                        {/* Title + details */}
                        <div className="space-y-1">
                          <h3 className="pano-h3 text-[var(--color-text-primary)]">
                            {wish.title}
                          </h3>
                          {wish.details && (
                            <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)] leading-relaxed">
                              {wish.details}
                            </p>
                          )}
                        </div>

                        {/* Author attribution */}
                        <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)]">
                          Proposed by{' '}
                          {!isGuestAuthor ? (
                            <Link
                              to={`/users/${wish.author.id}`}
                              className="font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] no-underline hover:underline underline-offset-2"
                            >
                              {wish.author.displayName}
                            </Link>
                          ) : (
                            <span className="font-medium text-[var(--color-text-secondary)]">
                              {wish.author.displayName}
                            </span>
                          )}
                        </p>

                        {/* Action bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {isFulfilled && wish.fulfilledEventId ? (
                              <Link
                                to={`/events/${wish.fulfilledEventId}`}
                                className="inline-flex min-h-[48px] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-success-bg)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-success-text)] no-underline hover:opacity-90 transition-opacity whitespace-nowrap"
                              >
                                <Icon
                                  icon={PANO_ICONS.check}
                                  width={18}
                                  height={18}
                                  aria-hidden="true"
                                />
                                <span>View hosted event</span>
                                <Icon
                                  icon={PANO_ICONS.arrowRight}
                                  width={16}
                                  height={16}
                                  aria-hidden="true"
                                />
                              </Link>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  aria-pressed={backed}
                                  onClick={() => supportMutation.mutate(wish.id)}
                                  className={`inline-flex min-h-[48px] items-center gap-2 rounded-[var(--radius-md)] px-4 text-[var(--text-body-sm-size)] font-semibold transition-colors whitespace-nowrap ${
                                    backed
                                      ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]'
                                      : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)]'
                                  }`}
                                >
                                  <Icon
                                    icon={backed ? PANO_ICONS.heartSolid : PANO_ICONS.heartOutline}
                                    width={18}
                                    height={18}
                                    aria-hidden="true"
                                  />
                                  <span>{backed ? "I'm in" : "I'd go"}</span>
                                  <span className="tabular-nums opacity-85">
                                    {wish.supportCount}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleHostWish(wish)}
                                  className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[var(--radius-md)] px-3.5 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors whitespace-nowrap"
                                >
                                  <Icon
                                    icon={PANO_ICONS.bullhorn}
                                    width={18}
                                    height={18}
                                    aria-hidden="true"
                                  />
                                  <span>Host this</span>
                                </button>
                              </>
                            )}
                          </div>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setWishToDelete(wish)}
                              aria-label={`Delete wish: ${wish.title}`}
                              title="Delete wish"
                              className="flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-muted)] hover:bg-[var(--color-error-bg)] hover:text-[var(--color-error-text)] transition-colors"
                            >
                              <Icon
                                icon={PANO_ICONS.trash}
                                width={18}
                                height={18}
                                aria-hidden="true"
                              />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </main>

        <WishComposerSheet
          isOpen={composerOpen}
          onClose={() => setComposerOpen(false)}
          areas={areas}
          tags={nicheTags}
          nicheSlug={activeNicheSlug}
          isSignedIn={Boolean(currentUser)}
          isSubmitting={createWishMutation.isPending}
          onSubmit={(payload) => createWishMutation.mutate(payload)}
        />

        <ConfirmDialog
          isOpen={Boolean(wishToDelete)}
          title="Remove this wish?"
          description={`"${wishToDelete?.title ?? ''}" will be removed from the Lusaka wishes list.`}
          confirmLabel="Remove wish"
          cancelLabel="Keep"
          isPending={deleteWishMutation.isPending}
          onConfirm={() => {
            if (wishToDelete) deleteWishMutation.mutate(wishToDelete.id);
          }}
          onClose={() => setWishToDelete(null)}
        />

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};

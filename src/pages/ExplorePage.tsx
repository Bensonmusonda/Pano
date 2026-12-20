import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, getAppConfig, listEvents, searchVenues } from '../api';
import type { Area, BoundingBox, Coordinates, EventSummary, Venue } from '../api/types';
import { EventCard } from '../components/event/EventCard';
import { EventSquarePreview } from '../components/event/EventSquarePreview';
import { AppShell } from '../components/layout/AppShell';
import { LusakaMap } from '../components/map/LusakaMap';
import { SearchSuggestionsDropdown } from '../components/map/SearchSuggestionsDropdown';
import { AreaPickerSheet } from '../components/sheet/AreaPickerSheet';
import { ExploreSheet } from '../components/sheet/ExploreSheet';
import { FilterSheet, toLusakaIsoBounds } from '../components/sheet/FilterSheet';
import { PWAInstallButton } from '../components/ui/PWAInstallButton';
import { SquircleBackdrop } from '../components/ui/SquircleBackdrop';
import { Toast } from '../components/ui/Toast';
import { env } from '../config/env';
import { PANO_ICONS } from '../lib/icons';
import { readCachedEvents, saveEventsOfflineCache } from '../lib/offlineCache';
import { useOnlineStatus } from '../lib/useOnlineStatus';
import { useSlowLoad } from '../lib/useSlowLoad';
import { useExplore } from '../state/ExploreContext';

export const ExplorePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isOnline = useOnlineStatus();
  const {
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
  } = useExplore();

  const [debouncedQuery, setDebouncedQuery] = useState(searchQuery);
  const [cachedEvent, setCachedEvent] = useState<EventSummary | null>(null);
  const [panTargetEvent, setPanTargetEvent] = useState<EventSummary | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const desktopListRef = useRef<HTMLDivElement | null>(null);
  const desktopSearchRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const state = location.state as { toast?: string; focusEvent?: EventSummary } | null;
    if (!state) return;

    if (state.toast) {
      setToastMessage(state.toast);
    }

    if (state.focusEvent) {
      const target = state.focusEvent;
      setSearchQuery('');
      setBbox(null);
      setAreaLabel(target.areaName || 'Lusaka');
      setCachedEvent(target);
      setActiveEventId(target.id);
      flyToLocation(target.location, 15.2);
      if (window.innerWidth < 900) {
        setSheetSnap('peek');
      }
    }

    if (state.toast || state.focusEvent) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [
    location.pathname,
    location.state,
    navigate,
    setSearchQuery,
    setBbox,
    setAreaLabel,
    setActiveEventId,
    flyToLocation,
    setSheetSnap,
  ]);

  useEffect(() => {
    if (!searchDropdownOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopSearchRef.current?.contains(target) ?? false;
      const inMobile = mobileSearchRef.current?.contains(target) ?? false;
      if (!inDesktop && !inMobile) {
        setSearchDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchDropdownOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [searchDropdownOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchQuery), 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const configQuery = useQuery({
    queryKey: ['app-config'],
    queryFn: () => getAppConfig(),
    staleTime: 60 * 1000,
    retry: (failureCount, err) => {
      if (err instanceof ApiError && err.code === 'OFFLINE') return false;
      return failureCount < 1;
    },
  });

  const activeNiche = configQuery.data?.activeNiche;
  const nicheTags = configQuery.data?.tags ?? [];
  const defaultCenter = activeNiche?.defaultCenter ?? env.mapDefaultCenter;
  const defaultZoom = activeNiche?.defaultZoom ?? env.mapDefaultZoom;
  const referenceCenter = userLocation ?? areaCenter ?? defaultCenter;
  const customBounds =
    datePreset === 'custom' ? toLusakaIsoBounds(customStartDate, customEndDate) : {};

  // Clear selected tags that do not exist in the current active niche (e.g. after switching niche in /admin)
  useEffect(() => {
    if (!configQuery.data || selectedTagSlugs.length === 0) return;
    const valid = new Set(configQuery.data.tags.map((t) => t.slug));
    const filtered = selectedTagSlugs.filter((slug) => valid.has(slug));
    if (filtered.length !== selectedTagSlugs.length) {
      setSelectedTagSlugs(filtered);
    }
  }, [configQuery.data, selectedTagSlugs, setSelectedTagSlugs]);

  const eventsQuery = useQuery({
    queryKey: [
      'events',
      activeNiche?.slug ?? env.defaultNicheSlug,
      debouncedQuery,
      datePreset,
      customStartDate,
      customEndDate,
      radiusKm ?? 'any',
      selectedTagSlugs.join(','),
      radiusKm === null && bbox
        ? `${bbox.west.toFixed(3)},${bbox.south.toFixed(3)},${bbox.east.toFixed(3)},${bbox.north.toFixed(3)}`
        : 'radius-or-all',
      `${referenceCenter.lat.toFixed(3)},${referenceCenter.lng.toFixed(3)}`,
      isOnline ? 'online' : 'offline',
    ],
    queryFn: async () => {
      try {
        const res = await listEvents({
          niche: activeNiche?.slug ?? env.defaultNicheSlug,
          q: debouncedQuery || undefined,
          datePreset,
          startsAfter: customBounds.startsAfter,
          endsBefore: customBounds.endsBefore,
          tagSlugs: selectedTagSlugs.length > 0 ? selectedTagSlugs : undefined,
          bbox: radiusKm === null ? (bbox ?? undefined) : undefined,
          lat: referenceCenter.lat,
          lng: referenceCenter.lng,
          radiusKm: radiusKm ?? undefined,
        });
        saveEventsOfflineCache(res.items);
        return res;
      } catch (err) {
        if (err instanceof ApiError && err.code === 'OFFLINE') {
          const cached = readCachedEvents().items;
          return { items: cached, totalCount: cached.length, nextCursor: null };
        }
        throw err;
      }
    },
    placeholderData: (prev) => prev,
    retry: (failureCount, err) => {
      if (err instanceof ApiError && err.code === 'OFFLINE') return false;
      return failureCount < 1;
    },
  });

  const events = eventsQuery.data?.items ?? (!isOnline ? readCachedEvents().items : []);
  const isSlowLoad = useSlowLoad(eventsQuery.isPending && isOnline);

  const searchActive = searchDropdownOpen && debouncedQuery.trim().length > 0;

  const suggestionEventsQuery = useQuery({
    queryKey: ['search-suggest-events', activeNiche?.slug ?? env.defaultNicheSlug, debouncedQuery.trim()],
    queryFn: () =>
      listEvents({
        niche: activeNiche?.slug ?? env.defaultNicheSlug,
        q: debouncedQuery.trim(),
        limit: 6,
      }),
    enabled: searchActive && isOnline,
    placeholderData: (prev) => prev,
  });

  const suggestionVenuesQuery = useQuery({
    queryKey: ['search-suggest-venues', debouncedQuery.trim()],
    queryFn: () => searchVenues({ q: debouncedQuery.trim(), limit: 3 }),
    enabled: searchActive && isOnline,
    placeholderData: (prev) => prev,
  });

  const activeEvent = useMemo(() => {
    if (!activeEventId) return null;
    const found = events.find((e) => e.id === activeEventId);
    if (found) return found;
    return cachedEvent?.id === activeEventId ? cachedEvent : null;
  }, [activeEventId, events, cachedEvent]);

  const mapEvents = useMemo(() => {
    if (!activeEvent) return events;
    if (events.some((e) => e.id === activeEvent.id)) return events;
    return [activeEvent, ...events];
  }, [events, activeEvent]);

  // Tapping a pin highlights it, shows compact square preview, and scrolls matching card into view
  const handleSelectPin = (eventId: string) => {
    const found = events.find((e) => e.id === eventId) ?? null;
    if (found) setCachedEvent(found);
    setActiveEventId(eventId);
    if (window.innerWidth >= 900 && desktopListRef.current) {
      const card = desktopListRef.current.querySelector<HTMLElement>(
        `[data-event-card-id="${CSS.escape(eventId)}"]`,
      );
      card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (window.innerWidth < 900 && sheetSnap === 'expanded') {
      setSheetSnap('half');
    }
  };

  // Tapping a card highlights its pin and zooms to street level to uncluster
  const handleHighlightCard = (event: EventSummary) => {
    setCachedEvent(event);
    setActiveEventId(event.id);
    setPanTargetEvent({ ...event });
    if (window.innerWidth < 900 && sheetSnap === 'expanded') {
      setSheetSnap('half');
    }
  };

  // Picking a search suggestion flies straight to that pin and keeps the map front and center
  const handleLocateEventFromSearch = (event: EventSummary) => {
    setSearchDropdownOpen(false);
    setBbox(null);
    setCachedEvent(event);
    setActiveEventId(event.id);
    setAreaLabel(event.areaName || 'Lusaka');
    flyToLocation(event.location, 15.2);
    if (window.innerWidth < 900) {
      setSheetSnap('peek');
    } else if (desktopListRef.current) {
      window.setTimeout(() => {
        const card = desktopListRef.current?.querySelector<HTMLElement>(
          `[data-event-card-id="${CSS.escape(event.id)}"]`,
        );
        card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 100);
    }
  };

  const handleLocateVenueFromSearch = (venue: Venue) => {
    setSearchDropdownOpen(false);
    setSearchQuery(venue.name);
    setBbox(null);
    setAreaCenter(venue.location);
    setAreaLabel(venue.areaName || venue.name);
    flyToLocation(venue.location, 15.2);
    if (window.innerWidth < 900) {
      setSheetSnap('peek');
    }
  };

  const handleOpenDetailFromSquare = () => {
    if (!activeEvent) return;
    navigate(`/events/${activeEvent.id}`);
  };

  const handleClearSelection = () => {
    setActiveEventId(null);
    setCachedEvent(null);
  };

  const handleBboxChange = (nextBbox: BoundingBox) => {
    setBbox(nextBbox);
  };

  const handleResetArea = () => {
    clearFilters();
    setSearchQuery('');
    setBbox(null);
    setAreaCenter(null);
    setAreaLabel(activeNiche?.cityName ?? 'Lusaka');
    setActiveEventId(null);
    setCachedEvent(null);
    flyToLocation(defaultCenter, defaultZoom);
  };

  const handleSelectArea = (area: Area) => {
    setAreaLabel(area.name);
    setAreaCenter(area.center);
    setBbox(null);
    setActiveEventId(null);
    flyToLocation(area.center, area.defaultZoom);
  };

  const handleUseCurrentLocation = (coords: Coordinates) => {
    setUserLocation(coords);
    setAreaCenter(coords);
    setAreaLabel('you');
    setBbox(null);
    flyToLocation(coords, 13.8);
  };

  const emptyStateCopy =
    activeNiche?.emptyStateCopy ||
    'No gatherings in this area yet. Try zooming out or clearing filters.';

  return (
    <AppShell>
      <div className="pano-shell-explore relative h-full w-full">
        {/* Desktop 400px Left Feed Pane (>= 900px) */}
        <aside aria-label="Lusaka events sidebar" className="pano-desktop-pane">
          {/* Desktop Icon-Only Top Navbar with Tooltips */}
          <header className="shrink-0 px-5 pt-3.5 pb-3 border-b border-[var(--color-border-divider)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="pano-h2 text-[var(--color-text-primary)] whitespace-nowrap shrink-0">
                {env.appName}
              </span>

              <nav aria-label="Desktop navigation" className="flex items-center gap-1">
                {(
                  [
                    {
                      to: '/',
                      label: 'Explore',
                      iconOutline: PANO_ICONS.exploreOutline,
                      iconSolid: PANO_ICONS.exploreSolid,
                      end: true,
                    },
                    {
                      to: '/saved',
                      label: 'Saved',
                      iconOutline: PANO_ICONS.bookmarkOutline,
                      iconSolid: PANO_ICONS.bookmarkSolid,
                      end: false,
                    },
                    {
                      to: '/events/new',
                      label: 'Create',
                      iconOutline: PANO_ICONS.createOutline,
                      iconSolid: PANO_ICONS.createSolid,
                      end: false,
                    },
                    {
                      to: '/profile',
                      label: 'Profile',
                      iconOutline: PANO_ICONS.profileOutline,
                      iconSolid: PANO_ICONS.profileSolid,
                      end: false,
                    },
                  ] as const
                ).map(({ to, label, iconOutline, iconSolid, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `relative flex h-[48px] w-[54px] flex-col items-center justify-center gap-0.5 no-underline transition-colors ${
                        isActive
                          ? 'text-[var(--color-primary-text)]'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <SquircleBackdrop active={isActive} />
                        <Icon
                          icon={isActive ? iconSolid : iconOutline}
                          width={20}
                          height={20}
                          aria-hidden="true"
                          className="relative z-10 shrink-0"
                        />
                        <span
                          className={`relative z-10 text-[10px] leading-none tracking-[-0.01em] whitespace-nowrap ${
                            isActive ? 'font-semibold' : 'font-medium'
                          }`}
                        >
                          {label}
                        </span>
                      </>
                    )}
                  </NavLink>
                ))}

                <Link
                  to="/settings"
                  aria-label="Settings"
                  title="Settings"
                  data-tooltip="Settings"
                  className="pano-tip pano-tip-bottom flex h-[48px] w-[44px] items-center justify-center rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] no-underline transition-colors"
                >
                  <Icon
                    icon={PANO_ICONS.settings}
                    width={20}
                    height={20}
                    aria-hidden="true"
                  />
                </Link>
              </nav>
            </div>

            {/* Unified Rectangular Search Bar + Seamless Attached Results */}
            <div ref={desktopSearchRef} className="relative h-[50px]">
              <div
                className={`overflow-hidden rounded-[var(--radius-md)] transition-shadow ${
                  searchDropdownOpen && searchQuery.trim().length > 0
                    ? 'absolute left-0 right-0 top-0 z-[var(--z-modal)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-lg)]'
                    : 'border border-[var(--color-border-input)] bg-[var(--color-bg-surface)]'
                }`}
              >
                <div className="flex items-center pl-3.5 pr-0.5">
                  <Icon
                    icon={PANO_ICONS.search}
                    width={18}
                    height={18}
                    aria-hidden="true"
                    className="shrink-0 text-[var(--color-text-muted)]"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchDropdownOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchDropdownOpen(true);
                    }}
                    placeholder="Search events or landmarks"
                    aria-label="Search events or landmarks in Lusaka"
                    className="h-[48px] min-w-0 flex-1 bg-transparent px-2.5 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchDropdownOpen(false);
                      }}
                      aria-label="Clear search"
                      className="flex h-[48px] w-[48px] shrink-0 items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    >
                      <Icon icon={PANO_ICONS.close} width={18} height={18} aria-hidden="true" />
                    </button>
                  )}
                  <div className="h-6 w-[1px] shrink-0 bg-[var(--color-border-divider)]" />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchDropdownOpen(false);
                      setFilterSheetOpen(true);
                    }}
                    aria-label={`Open filters${activeFilterCount > 0 ? ` (${activeFilterCount} active)` : ''}`}
                    title="Filters"
                    className="relative flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
                  >
                    <Icon icon={PANO_ICONS.filter} width={20} height={20} aria-hidden="true" />
                    {activeFilterCount > 0 && (
                      <span className="absolute right-1.5 top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-primary)] px-1 text-[11px] font-semibold text-[var(--color-on-primary)] tabular-nums">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </div>

                {searchDropdownOpen && searchQuery.trim().length > 0 && (
                  <SearchSuggestionsDropdown
                    query={searchQuery}
                    events={suggestionEventsQuery.data?.items ?? events}
                    venues={suggestionVenuesQuery.data ?? []}
                    isLoading={suggestionEventsQuery.isFetching || suggestionVenuesQuery.isFetching}
                    onSelectEvent={handleLocateEventFromSearch}
                    onSelectVenue={handleLocateVenueFromSearch}
                  />
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <p className="m-0 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] tabular-nums">
                {eventsQuery.isPending
                  ? 'Loading Lusaka events…'
                  : `${events.length} ${events.length === 1 ? 'event' : 'events'} near ${areaLabel}`}
              </p>
              <PWAInstallButton compact />
            </div>
          </header>

          {/* Scrollable Flat Divider-Separated Event Rows */}
          <div ref={desktopListRef} className="pano-scroll flex-1 min-h-0 overflow-y-auto">
            {eventsQuery.isError ? (
              <div className="m-5 rounded-[var(--radius-lg)] bg-[var(--color-error-bg)] p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-[var(--color-error-text)]">
                  <Icon
                    icon={PANO_ICONS.info}
                    width={20}
                    height={20}
                    className="shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="m-0 font-semibold">Unable to load gatherings</p>
                    <p className="m-0 text-[var(--text-body-sm-size)]">
                      Please check your connection and try again.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void eventsQuery.refetch()}
                  className="pano-btn-primary inline-flex items-center justify-center min-h-[48px] px-5 rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-semibold"
                >
                  Retry
                </button>
              </div>
            ) : eventsQuery.isPending ? (
              <div aria-busy="true" aria-label="Loading events">
                {isSlowLoad && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mx-5 mt-4 mb-1 flex items-start gap-2.5 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-3.5 py-3 text-[var(--text-caption-size)] text-[var(--color-text-secondary)]"
                  >
                    <Icon
                      icon={PANO_ICONS.clock}
                      width={16}
                      height={16}
                      aria-hidden="true"
                      className="mt-0.5 shrink-0 text-[var(--color-primary-text)]"
                    />
                    <p className="m-0 leading-relaxed">
                      Waking up the Lusaka events server… this can take up to 30 seconds after quiet hours.
                    </p>
                  </div>
                )}
                {[0, 1, 2, 3, 4].map((idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3.5 border-b border-[var(--color-border-divider)] px-5 py-4"
                  >
                    <div className="flex-1 space-y-2">
                      <div className="pano-skeleton h-3.5 w-28 rounded-[var(--radius-sm)]" />
                      <div className="pano-skeleton h-4 w-4/5 rounded-[var(--radius-sm)]" />
                      <div className="pano-skeleton h-3.5 w-3/5 rounded-[var(--radius-sm)]" />
                    </div>
                    <div className="pano-skeleton h-[68px] w-[68px] shrink-0 rounded-[var(--radius-md)]" />
                  </div>
                ))}
              </div>
            ) : events.length === 0 ? (
              <div className="m-5 rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-5 space-y-3">
                <p className="m-0 font-semibold text-[var(--color-text-primary)]">
                  No gatherings in view
                </p>
                <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                  {emptyStateCopy}
                </p>
                <button
                  type="button"
                  onClick={handleResetArea}
                  className="pano-btn-primary inline-flex items-center justify-center min-h-[48px] px-5 rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-semibold"
                >
                  Zoom out to Lusaka
                </button>
              </div>
            ) : (
              <div role="list" className="pb-6">
                {events.map((event) => (
                  <div key={event.id} role="listitem">
                    <EventCard
                      event={event}
                      isActive={event.id === activeEventId}
                      onHighlight={handleHighlightCard}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Interactive Lusaka Map Canvas (Right Pane on Desktop, Full Viewport on Mobile) */}
        <main className="relative h-full w-full">
          {/* Mobile Unified Rectangular Search Bar + Seamless Attached Results (< 900px) */}
          <div className="pano-mobile-only pointer-events-none fixed left-0 right-0 top-0 z-[var(--z-map-controls)] px-4 pt-3">
            <div
              ref={mobileSearchRef}
              className={`pointer-events-auto overflow-hidden rounded-[var(--radius-md)] transition-shadow ${
                searchDropdownOpen && searchQuery.trim().length > 0
                  ? 'bg-[var(--color-bg-elevated)] shadow-[var(--shadow-lg)]'
                  : 'bg-[var(--color-bg-surface)] shadow-[var(--shadow-md)]'
              }`}
            >
              <div className="flex items-center gap-0.5 pl-3.5 pr-1">
                <Icon
                  icon={PANO_ICONS.search}
                  width={20}
                  height={20}
                  aria-hidden="true"
                  className="shrink-0 text-[var(--color-text-muted)]"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchDropdownOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchDropdownOpen(true);
                  }}
                  placeholder="Search events or landmarks"
                  aria-label="Search events or landmarks in Lusaka"
                  className="h-[48px] min-w-0 flex-1 bg-transparent px-2 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchDropdownOpen(false);
                    }}
                    aria-label="Clear search"
                    className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-muted)]"
                  >
                    <Icon icon={PANO_ICONS.close} width={18} height={18} aria-hidden="true" />
                  </button>
                )}
                <div className="h-6 w-[1px] shrink-0 bg-[var(--color-border-divider)]" />
                <button
                  type="button"
                  onClick={() => {
                    setSearchDropdownOpen(false);
                    setFilterSheetOpen(true);
                  }}
                  aria-label={`Open filters${activeFilterCount > 0 ? ` (${activeFilterCount} active)` : ''}`}
                  title="Filters"
                  className="relative flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]"
                >
                  <Icon icon={PANO_ICONS.filter} width={20} height={20} aria-hidden="true" />
                  {activeFilterCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-primary)] px-1 text-[11px] font-semibold text-[var(--color-on-primary)] tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>

              {searchDropdownOpen && searchQuery.trim().length > 0 && (
                <SearchSuggestionsDropdown
                  query={searchQuery}
                  events={suggestionEventsQuery.data?.items ?? events}
                  venues={suggestionVenuesQuery.data ?? []}
                  isLoading={suggestionEventsQuery.isFetching || suggestionVenuesQuery.isFetching}
                  onSelectEvent={handleLocateEventFromSearch}
                  onSelectVenue={handleLocateVenueFromSearch}
                />
              )}
            </div>
          </div>

          <LusakaMap
            center={defaultCenter}
            zoom={defaultZoom}
            events={mapEvents}
            activeEventId={activeEventId}
            isFetching={eventsQuery.isFetching && !eventsQuery.isPending}
            onSelectEvent={handleSelectPin}
            onClearSelection={handleClearSelection}
            onBboxChange={handleBboxChange}
            sheetSnap={sheetSnap}
            userLocation={userLocation}
            onUserLocationFound={handleUseCurrentLocation}
            cameraCommand={cameraCommand}
            panIfOffScreenEvent={panTargetEvent}
            onOpenAreaPicker={() => setAreaPickerOpen(true)}
            areaLabel={areaLabel}
          />

          {/* Compact Square Preview Card on Map Pin Click */}
          {activeEvent && (
            <div
              className={`absolute left-4 z-[var(--z-map-controls)] min-[900px]:left-6 min-[900px]:bottom-6 transition-all duration-200 ${
                sheetSnap === 'expanded'
                  ? 'hidden min-[900px]:block'
                  : sheetSnap === 'half'
                    ? 'bottom-[calc(48dvh+var(--nav-bottom-height)+1rem)]'
                    : 'bottom-[calc(18dvh+var(--nav-bottom-height)+1rem)]'
              }`}
            >
              <EventSquarePreview
                event={activeEvent}
                onOpenDetail={handleOpenDetailFromSquare}
                onClose={handleClearSelection}
              />
            </div>
          )}
        </main>

        {/* Mobile 3-Snap Draggable Bottom Sheet (< 900px) */}
        <ExploreSheet
          events={events}
          activeEventId={activeEventId}
          areaLabel={areaLabel}
          emptyStateCopy={emptyStateCopy}
          isLoading={eventsQuery.isPending}
          isSlowLoad={isSlowLoad}
          isError={eventsQuery.isError}
          onRetry={() => void eventsQuery.refetch()}
          onResetArea={handleResetArea}
          onHighlightEvent={handleHighlightCard}
          sheetSnap={sheetSnap}
          onSheetSnapChange={setSheetSnap}
        />

        {/* Dedicated Filter Sheet (S2) */}
        <FilterSheet
          isOpen={filterSheetOpen}
          onClose={() => setFilterSheetOpen(false)}
          nicheSlug={activeNiche?.slug ?? env.defaultNicheSlug}
          tags={nicheTags}
          searchQuery={debouncedQuery}
          bbox={bbox}
          referenceCenter={referenceCenter}
          datePreset={datePreset}
          customStartDate={customStartDate}
          customEndDate={customEndDate}
          radiusKm={radiusKm}
          selectedTagSlugs={selectedTagSlugs}
          onApply={(next) => {
            setDatePreset(next.datePreset);
            setCustomStartDate(next.customStartDate);
            setCustomEndDate(next.customEndDate);
            setRadiusKm(next.radiusKm);
            setSelectedTagSlugs(next.selectedTagSlugs);
          }}
        />

        {/* Dedicated Area Picker Sheet (S3) */}
        <AreaPickerSheet
          isOpen={areaPickerOpen}
          onClose={() => setAreaPickerOpen(false)}
          currentAreaLabel={areaLabel}
          onSelectArea={handleSelectArea}
          onUseCurrentLocation={handleUseCurrentLocation}
          onLocationError={(msg) => setToastMessage(msg)}
        />

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};

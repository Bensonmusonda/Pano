import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createEvent, getAppConfig, searchVenues } from '../api';
import type { Coordinates, PosterTone, Venue } from '../api/types';
import { FlyerUploader } from '../components/event/FlyerUploader';
import { TypographicPoster } from '../components/event/TypographicPoster';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { PinDropMap } from '../components/map/PinDropMap';
import { Toast } from '../components/ui/Toast';
import { env } from '../config/env';
import {
  addHoursToCatLocal,
  catLocalInputToIso,
  getDefaultEventTimePair,
} from '../lib/catDateTime';
import { formatEventDateBadge, formatEventShortDate } from '../lib/formatDate';
import { PANO_ICONS } from '../lib/icons';
import { useAuth } from '../state/AuthContext';

const DRAFT_STORAGE_KEY = 'pano_create_event_draft_v1';

type WizardStep = 1 | 2 | 3;

interface CreateEventDraft {
  step: WizardStep;
  title: string;
  startLocal: string;
  endLocal: string;
  endManuallyEdited: boolean;
  tagSlugs: string[];
  description: string;
  venueId: string | null;
  venueName: string;
  areaName: string;
  landmarkHint: string;
  location: Coordinates;
  flyerUrl: string | null;
  thumbUrl: string | null;
  compressedKb: number | null;
  posterTone: PosterTone;
  fulfilledWishId: string | null;
}

interface WishPrefillState {
  fromWish?: {
    id: string;
    title: string;
    details: string;
    areaName: string;
    location: Coordinates;
    tagSlugs: string[];
  };
}

const POSTER_TONES: Array<{ value: PosterTone; label: string; swatchClass: string }> = [
  { value: 'clay', label: 'Blush', swatchClass: 'bg-[var(--poster-tone-clay)]' },
  { value: 'chalk', label: 'Stone', swatchClass: 'bg-[var(--poster-tone-chalk)]' },
  { value: 'sand', label: 'Sand', swatchClass: 'bg-[var(--poster-tone-sand)]' },
  { value: 'slate', label: 'Mist', swatchClass: 'bg-[var(--poster-tone-slate)]' },
  { value: 'eucalyptus', label: 'Sage', swatchClass: 'bg-[var(--poster-tone-eucalyptus)]' },
];

function createInitialDraft(): CreateEventDraft {
  const times = getDefaultEventTimePair();
  return {
    step: 1,
    title: '',
    startLocal: times.startLocal,
    endLocal: times.endLocal,
    endManuallyEdited: false,
    tagSlugs: [],
    description: '',
    venueId: null,
    venueName: '',
    areaName: 'Lusaka',
    landmarkHint: '',
    location: { ...env.mapDefaultCenter },
    flyerUrl: null,
    thumbUrl: null,
    compressedKb: null,
    posterTone: 'clay',
    fulfilledWishId: null,
  };
}

function loadDraft(): CreateEventDraft {
  if (typeof window === 'undefined') return createInitialDraft();
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return createInitialDraft();
    const parsed = JSON.parse(raw) as Partial<CreateEventDraft>;
    return {
      ...createInitialDraft(),
      ...parsed,
      step: parsed.step === 2 || parsed.step === 3 ? parsed.step : 1,
      tagSlugs: Array.isArray(parsed.tagSlugs) ? parsed.tagSlugs : [],
      location:
        parsed.location &&
        typeof parsed.location.lat === 'number' &&
        typeof parsed.location.lng === 'number'
          ? parsed.location
          : { ...env.mapDefaultCenter },
    };
  } catch {
    return createInitialDraft();
  }
}

export const CreateEventPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { currentUser, isLoadingUser } = useAuth();

  const [draft, setDraft] = useState<CreateEventDraft>(() => {
    const wish = (location.state as WishPrefillState | null)?.fromWish;
    if (wish) {
      const base = createInitialDraft();
      return {
        ...base,
        title: wish.title,
        description: wish.details,
        areaName: wish.areaName || 'Lusaka',
        location: wish.location ?? base.location,
        tagSlugs: wish.tagSlugs ?? [],
        fulfilledWishId: wish.id,
      };
    }
    return loadDraft();
  });
  const [stepError, setStepError] = useState<string | null>(null);
  const [venueQuery, setVenueQuery] = useState('');
  const [venueListOpen, setVenueListOpen] = useState(false);
  const [flyToNonce, setFlyToNonce] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const venuePickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isLoadingUser && !currentUser) {
      navigate('/auth', { replace: true, state: { returnTo: '/events/new' } });
    }
  }, [isLoadingUser, currentUser, navigate]);

  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [draft.step]);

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

  // Persist draft in sessionStorage on every edit
  useEffect(() => {
    try {
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore quota issues if large base64 flyer is stored
      try {
        window.sessionStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ ...draft, flyerUrl: null, thumbUrl: null }),
        );
      } catch {
        // Ignore storage failures
      }
    }
  }, [draft]);

  const configQuery = useQuery({
    queryKey: ['app-config'],
    queryFn: () => getAppConfig(),
    staleTime: 60 * 1000,
  });

  const tags = configQuery.data?.tags ?? [];
  const activeNicheSlug = configQuery.data?.activeNiche.slug ?? env.defaultNicheSlug;

  const venuesQuery = useQuery({
    queryKey: ['venues-search', venueQuery.trim()],
    queryFn: () => searchVenues({ q: venueQuery.trim() || undefined, limit: 8 }),
    enabled: draft.step === 2,
    placeholderData: (prev) => prev,
  });

  const venues = venuesQuery.data ?? [];

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!currentUser) {
        navigate('/auth', { state: { returnTo: '/events/new' } });
        throw new Error('Please sign in to publish your event.');
      }

      return createEvent({
        nicheSlug: activeNicheSlug,
        title: draft.title.trim(),
        description: draft.description.trim(),
        startsAt: catLocalInputToIso(draft.startLocal),
        endsAt: catLocalInputToIso(draft.endLocal),
        location: draft.location,
        venueId: draft.venueId,
        venueName: draft.venueName.trim() || draft.landmarkHint.trim().slice(0, 60) || 'Lusaka',
        areaName: draft.areaName.trim() || 'Lusaka',
        landmarkHint: draft.landmarkHint.trim(),
        tagSlugs: draft.tagSlugs,
        flyerUrl: draft.flyerUrl,
        thumbUrl: draft.thumbUrl,
        posterTone: draft.posterTone,
        fulfilledWishId: draft.fulfilledWishId,
      });
    },
    onSuccess: (created) => {
      const fulfilledWish = Boolean(draft.fulfilledWishId);
      try {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore
      }
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['wishes'] });
      navigate(`/events/${created.id}`, {
        replace: true,
        state: {
          toast: fulfilledWish
            ? 'Event published & neighborhood wish fulfilled!'
            : 'Event published to Lusaka map',
        },
      });
    },
    onError: (err) => {
      setStepError(err instanceof Error ? err.message : 'Unable to publish event right now.');
    },
  });

  const updateDraft = (patch: Partial<CreateEventDraft>) => {
    setStepError(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleStartChange = (nextStart: string) => {
    setStepError(null);
    setDraft((prev) => ({
      ...prev,
      startLocal: nextStart,
      endLocal: prev.endManuallyEdited ? prev.endLocal : addHoursToCatLocal(nextStart, 2),
    }));
  };

  const toggleTag = (slug: string) => {
    setStepError(null);
    setDraft((prev) => {
      if (prev.tagSlugs.includes(slug)) {
        return { ...prev, tagSlugs: prev.tagSlugs.filter((s) => s !== slug) };
      }
      if (prev.tagSlugs.length >= 5) {
        setStepError('Choose up to 5 topics.');
        return prev;
      }
      return { ...prev, tagSlugs: [...prev.tagSlugs, slug] };
    });
  };

  const validateStep1 = (): boolean => {
    const titleLen = draft.title.trim().length;
    if (titleLen < 3 || titleLen > 100) {
      setStepError('Title must be between 3 and 100 characters.');
      return false;
    }
    const startMs = Date.parse(catLocalInputToIso(draft.startLocal));
    const endMs = Date.parse(catLocalInputToIso(draft.endLocal));
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      setStepError('Enter valid start and end dates in Lusaka time (CAT).');
      return false;
    }
    if (endMs <= startMs) {
      setStepError('End time must be after the start time.');
      return false;
    }
    if (draft.tagSlugs.length < 1 || draft.tagSlugs.length > 5) {
      setStepError('Select between 1 and 5 topics.');
      return false;
    }
    const descLen = draft.description.trim().length;
    if (descLen < 10 || descLen > 3000) {
      setStepError('Description must be between 10 and 3000 characters.');
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    if (draft.landmarkHint.trim().length < 3) {
      setStepError('Add a short landmark hint so guests can find the spot easily.');
      return false;
    }
    return true;
  };

  const handleNextFromStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) return;
    updateDraft({ step: 2 });
  };

  const handleNextFromStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep2()) return;
    updateDraft({ step: 3 });
  };

  const handleSelectVenue = (venue: Venue) => {
    setVenueQuery(venue.name);
    setVenueListOpen(false);
    updateDraft({
      venueId: venue.id,
      venueName: venue.name,
      areaName: venue.areaName,
      landmarkHint: venue.landmarkHint,
      location: { ...venue.location },
    });
    setFlyToNonce((n) => n + 1);
  };

  const handleHeaderBack = () => {
    setStepError(null);
    if (draft.step === 3) {
      updateDraft({ step: 2 });
    } else if (draft.step === 2) {
      updateDraft({ step: 1 });
    } else {
      navigate('/');
    }
  };

  const selectedTagObjects = useMemo(
    () => tags.filter((t) => draft.tagSlugs.includes(t.slug)),
    [tags, draft.tagSlugs],
  );

  const stepMeta: Record<WizardStep, { label: string; heading: string }> = {
    1: { label: 'Step 1 of 3', heading: 'Basics' },
    2: { label: 'Step 2 of 3', heading: 'Place & landmark' },
    3: { label: 'Step 3 of 3', heading: 'Flyer & preview' },
  };

  const previewStartsIso = catLocalInputToIso(draft.startLocal);
  const previewDateBadge = formatEventDateBadge(previewStartsIso || new Date().toISOString());

  return (
    <AppShell>
      <div
        ref={scrollContainerRef}
        className="pano-scroll flex h-full flex-col overflow-y-auto bg-[var(--color-bg-canvas)]"
      >
        <PageHeader
          title={stepMeta[draft.step].label}
          onBack={handleHeaderBack}
          backAriaLabel={draft.step === 1 ? 'Back to Explore' : 'Previous step'}
          maxWidthClass="max-w-xl"
          rightSlot={
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Close create event wizard"
              title="Close"
              className="flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
            >
              <Icon icon={PANO_ICONS.close} width={20} height={20} aria-hidden="true" />
            </button>
          }
          bottomContent={
            <div className="h-[2px] w-full bg-[var(--color-bg-subtle)]">
              <div
                className="h-full bg-[var(--color-primary)] transition-all duration-200"
                style={{ width: `${(draft.step / 3) * 100}%` }}
              />
            </div>
          }
        />

        <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6 pb-[calc(var(--nav-bottom-height)+32px)] min-[900px]:pb-16 space-y-6">
          <div className="space-y-1">
            <h1 className="pano-h1 text-[var(--color-text-primary)]">
              {stepMeta[draft.step].heading}
            </h1>
            <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
              {draft.step === 1 && 'Tell people what is happening and when in Lusaka time (CAT).'}
              {draft.step === 2 && 'Drop an accurate pin and add a landmark so guests find the entrance.'}
              {draft.step === 3 && 'Add an optional flyer and preview how your gathering looks.'}
            </p>
          </div>

          {draft.fulfilledWishId && (
            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)] px-4 py-3 text-[var(--text-body-sm-size)] text-[var(--color-primary-text)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon
                  icon={PANO_ICONS.lightbulbSolid}
                  width={18}
                  height={18}
                  aria-hidden="true"
                  className="shrink-0"
                />
                <span className="font-medium">
                  Pre-filled from a {draft.areaName} wish. Publishing will mark it hosted.
                </span>
              </div>
              <button
                type="button"
                onClick={() => updateDraft({ fulfilledWishId: null })}
                aria-label="Detach wish"
                className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] hover:bg-[var(--color-bg-surface)] transition-colors"
              >
                <Icon icon={PANO_ICONS.close} width={16} height={16} aria-hidden="true" />
              </button>
            </div>
          )}

          {stepError && (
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
              <span>{stepError}</span>
            </div>
          )}

          {/* STEP 1 OF 3 — BASICS */}
          {draft.step === 1 && (
            <form onSubmit={handleNextFromStep1} noValidate className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <label
                    htmlFor="evt-title"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Event title
                  </label>
                  <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                    {draft.title.trim().length}/100
                  </span>
                </div>
                <input
                  id="evt-title"
                  type="text"
                  maxLength={100}
                  value={draft.title}
                  onChange={(e) => updateDraft({ title: e.target.value })}
                  placeholder="e.g. Lusaka Hardware Builders Meetup"
                  className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="evt-start"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Starts (CAT)
                  </label>
                  <input
                    id="evt-start"
                    type="datetime-local"
                    value={draft.startLocal}
                    onChange={(e) => handleStartChange(e.target.value)}
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="evt-end"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Ends (CAT)
                  </label>
                  <input
                    id="evt-end"
                    type="datetime-local"
                    value={draft.endLocal}
                    min={draft.startLocal}
                    onChange={(e) =>
                      updateDraft({ endLocal: e.target.value, endManuallyEdited: true })
                    }
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                    Topics
                  </span>
                  <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                    {draft.tagSlugs.length}/5 selected (min 1)
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => {
                    const active = draft.tagSlugs.includes(tag.slug);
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
                <div className="flex items-baseline justify-between">
                  <label
                    htmlFor="evt-desc"
                    className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                  >
                    Short description
                  </label>
                  <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                    {draft.description.trim().length}/3000
                  </span>
                </div>
                <textarea
                  id="evt-desc"
                  rows={4}
                  maxLength={3000}
                  value={draft.description}
                  onChange={(e) => updateDraft({ description: e.target.value })}
                  placeholder="What should people expect, bring, or know before arriving?"
                  className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] p-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] resize-y"
                />
              </div>

              <div className="pt-2 space-y-3">
                {stepError && (
                  <p role="alert" className="pano-alert-error">
                    {stepError}
                  </p>
                )}
                <button
                  type="submit"
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold"
                >
                  <span>Next: Location</span>
                  <Icon icon={PANO_ICONS.arrowRight} width={18} height={18} aria-hidden="true" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 2 OF 3 — PLACE & LANDMARK */}
          {draft.step === 2 && (
            <form onSubmit={handleNextFromStep2} noValidate className="space-y-5">
              {/* Optional searchable Lusaka venue picker */}
              <div ref={venuePickerRef} className="relative space-y-1.5">
                <label
                  htmlFor="venue-search"
                  className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                >
                  Search a Lusaka venue (optional)
                </label>
                <div className="relative flex items-center">
                  <Icon
                    icon={PANO_ICONS.search}
                    width={18}
                    height={18}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 text-[var(--color-text-muted)]"
                  />
                  <input
                    id="venue-search"
                    type="search"
                    value={venueQuery}
                    onFocus={() => setVenueListOpen(true)}
                    onChange={(e) => {
                      setVenueQuery(e.target.value);
                      setVenueListOpen(true);
                    }}
                    placeholder="e.g. BongoHive, Foxdale Court, Alliance Française"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] pl-10 pr-12 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                  />
                  {venueQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setVenueQuery('');
                        setVenueListOpen(false);
                      }}
                      aria-label="Clear venue search"
                      className="absolute right-0 flex h-[48px] w-[48px] items-center justify-center text-[var(--color-text-muted)]"
                    >
                      <Icon icon={PANO_ICONS.close} width={18} height={18} aria-hidden="true" />
                    </button>
                  )}
                </div>

                {venueListOpen && venues.length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Seeded Lusaka venues"
                    className="pano-scroll max-h-56 overflow-y-auto rounded-[var(--radius-md)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-lg)]"
                  >
                    {venues.map((venue) => (
                      <button
                        key={venue.id}
                        type="button"
                        role="option"
                        aria-selected={draft.venueId === venue.id}
                        onClick={() => handleSelectVenue(venue)}
                        className="flex min-h-[52px] w-full flex-col items-start justify-center border-b border-[var(--color-border-divider)] px-4 py-2.5 text-left hover:bg-[var(--color-bg-subtle)] transition-colors"
                      >
                        <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                          {venue.name}
                        </span>
                        <span className="text-[var(--text-caption-size)] text-[var(--color-text-muted)] line-clamp-1">
                          {venue.areaName} · {venue.landmarkHint}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Venue / spot name (optional if pin + landmark hint provided) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="evt-venue-name"
                  className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                >
                  Venue or spot name (optional)
                </label>
                <input
                  id="evt-venue-name"
                  type="text"
                  maxLength={120}
                  value={draft.venueName}
                  onChange={(e) => updateDraft({ venueName: e.target.value, venueId: null })}
                  placeholder="e.g. Foxdale Court Courtyard"
                  className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                />
              </div>

              {/* Interactive Pin-Drop Map */}
              <div className="space-y-1.5">
                <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                  Pin location on Lusaka map
                </span>
                <PinDropMap
                  value={draft.location}
                  flyToNonce={flyToNonce}
                  onChange={(coords) => updateDraft({ location: coords })}
                />
              </div>

              {/* Required Landmark Hint */}
              <div className="space-y-1.5">
                <label
                  htmlFor="evt-landmark"
                  className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                >
                  Landmark hint
                </label>
                <input
                  id="evt-landmark"
                  type="text"
                  maxLength={180}
                  value={draft.landmarkHint}
                  onChange={(e) => updateDraft({ landmarkHint: e.target.value })}
                  placeholder="e.g. White gate opposite EastPark Mall, courtyard behind coffee bar"
                  className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                />
                <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)]">
                  Street numbers can be hard to find — mention a gate, shop, or nearby landmark.
                </p>
              </div>

              <div className="pt-2 space-y-3">
                {stepError && (
                  <p role="alert" className="pano-alert-error">
                    {stepError}
                  </p>
                )}
                <button
                  type="submit"
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold"
                >
                  <span>Next: Flyer & preview</span>
                  <Icon icon={PANO_ICONS.arrowRight} width={18} height={18} aria-hidden="true" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 3 OF 3 — FLYER & PUBLISH */}
          {draft.step === 3 && (
            <div className="space-y-6">
              <section className="space-y-2.5">
                <h2 className="pano-h3 text-[var(--color-text-primary)]">Event flyer</h2>
                <FlyerUploader
                  flyerUrl={draft.flyerUrl}
                  compressedKb={draft.compressedKb}
                  onUploaded={(url, sizeKb, thumbUrl) =>
                    updateDraft({
                      flyerUrl: url,
                      thumbUrl: thumbUrl ?? null,
                      compressedKb: sizeKb,
                    })
                  }
                  onRemove={() =>
                    updateDraft({ flyerUrl: null, thumbUrl: null, compressedKb: null })
                  }
                />
              </section>

              {!draft.flyerUrl && (
                <section className="space-y-2">
                  <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                    Fallback poster tone
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {POSTER_TONES.map((tone) => {
                      const active = draft.posterTone === tone.value;
                      return (
                        <button
                          key={tone.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updateDraft({ posterTone: tone.value })}
                          className={`inline-flex min-h-[48px] items-center gap-2 rounded-[var(--radius-pill)] px-3.5 text-[var(--text-body-sm-size)] font-medium transition-colors ${
                            active
                              ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)] font-semibold'
                              : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-4 w-4 rounded-[var(--radius-pill)] ${tone.swatchClass}`}
                          />
                          <span>{tone.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Live Preview */}
              <section className="space-y-3 border-t border-[var(--color-border-divider)] pt-5">
                <h2 className="pano-h3 text-[var(--color-text-primary)]">Live preview</h2>

                <div className="overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-sm)]">
                  <TypographicPoster
                    title={draft.title.trim() || 'Your event title'}
                    areaName={draft.areaName || 'Lusaka'}
                    posterTone={draft.posterTone}
                    flyerUrl={draft.flyerUrl}
                    size="card"
                  />

                  <div className="flex items-start justify-between gap-3.5 p-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="m-0 text-[var(--text-caption-size)] font-semibold text-[var(--color-primary-text)] tabular-nums">
                        {previewStartsIso ? formatEventShortDate(previewStartsIso) : 'Upcoming'}
                      </p>
                      <p className="m-0 text-[var(--text-body-size)] font-semibold text-[var(--color-text-primary)] line-clamp-2">
                        {draft.title.trim() || 'Untitled gathering'}
                      </p>
                      <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)] truncate">
                        {draft.venueName.trim()
                          ? `${draft.venueName.trim()}${draft.landmarkHint.trim() ? ` · ${draft.landmarkHint.trim()}` : ''}`
                          : draft.landmarkHint.trim() || 'Lusaka'}
                      </p>
                      {selectedTagObjects.length > 0 && (
                        <p className="m-0 pt-0.5 text-[var(--text-caption-size)] font-medium text-[var(--color-text-muted)] truncate">
                          {selectedTagObjects
                            .slice(0, 2)
                            .map((t) => t.name)
                            .join(' · ')}
                        </p>
                      )}
                    </div>

                    <div
                      aria-hidden="true"
                      className="flex h-[56px] w-[56px] shrink-0 flex-col items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)]"
                    >
                      <span className="text-[10px] font-semibold tracking-wider text-[var(--color-primary-text)] leading-none">
                        {previewDateBadge.month}
                      </span>
                      <span className="mt-1 text-[18px] font-semibold leading-none text-[var(--color-text-primary)] tabular-nums">
                        {previewDateBadge.day}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <div className="pt-2 space-y-3">
                {stepError && (
                  <p role="alert" className="pano-alert-error">
                    {stepError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => createMutation.mutate()}
                  disabled={createMutation.isPending}
                  className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                >
                  {createMutation.isPending ? 'Publishing…' : 'Publish event'}
                </button>
              </div>
            </div>
          )}
        </main>

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};

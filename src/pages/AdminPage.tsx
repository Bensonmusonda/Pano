import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  adminCreateTag,
  adminListReports,
  adminResolveReport,
  adminSeedEvent,
  adminUpdateNiche,
  adminUpdateTag,
  getAppConfig,
  listTags,
  searchVenues,
} from '../api';
import type {
  Coordinates,
  NicheConfig,
  ReportResolutionAction,
  ReportStatus,
  Tag,
  Venue,
} from '../api/types';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { PinDropMap } from '../components/map/PinDropMap';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { Toast } from '../components/ui/Toast';
import { env } from '../config/env';
import {
  addHoursToCatLocal,
  catLocalInputToIso,
  getDefaultEventTimePair,
} from '../lib/catDateTime';
import { PANO_ICONS } from '../lib/icons';
import { useAuth } from '../state/AuthContext';

type AdminTab = 'niches' | 'reports' | 'seed';

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const AdminPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentUser, isLoadingUser } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('niches');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Tags & Niches state
  const [selectedNicheSlug, setSelectedNicheSlug] = useState<string>('');
  const [newTagName, setNewTagName] = useState('');
  const [newTagSlug, setNewTagSlug] = useState('');
  const [tagSlugEdited, setTagSlugEdited] = useState(false);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingTagName, setEditingTagName] = useState('');
  const [tagFormError, setTagFormError] = useState<string | null>(null);

  // Reports state
  const [reportFilter, setReportFilter] = useState<ReportStatus | 'all'>('open');

  // Seed Event state
  const defaultTimes = useMemo(() => getDefaultEventTimePair(), []);
  const [seedNicheSlug, setSeedNicheSlug] = useState<string>('');
  const [seedTitle, setSeedTitle] = useState('');
  const [seedStartLocal, setSeedStartLocal] = useState(defaultTimes.startLocal);
  const [seedEndLocal, setSeedEndLocal] = useState(defaultTimes.endLocal);
  const [seedTagSlugs, setSeedTagSlugs] = useState<string[]>([]);
  const [seedVenueQuery, setSeedVenueQuery] = useState('');
  const [seedVenueListOpen, setSeedVenueListOpen] = useState(false);
  const [seedVenueId, setSeedVenueId] = useState<string | null>(null);
  const [seedVenueName, setSeedVenueName] = useState('');
  const [seedAreaName, setSeedAreaName] = useState('Lusaka');
  const [seedLandmarkHint, setSeedLandmarkHint] = useState('');
  const [seedLocation, setSeedLocation] = useState<Coordinates>({ ...env.mapDefaultCenter });
  const [seedFlyToNonce, setSeedFlyToNonce] = useState(0);
  const [seedDescription, setSeedDescription] = useState('');
  const [seedSourceNote, setSeedSourceNote] = useState('');
  const [seedError, setSeedError] = useState<string | null>(null);
  const seedVenueRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = currentUser?.role === 'admin';

  const configQuery = useQuery({
    queryKey: ['app-config'],
    queryFn: () => getAppConfig(),
    enabled: isAdmin,
  });

  const allNiches = configQuery.data?.allNiches ?? [];
  const activeNiche = configQuery.data?.activeNiche;

  useEffect(() => {
    if (!selectedNicheSlug && activeNiche) {
      setSelectedNicheSlug(activeNiche.slug);
    }
    if (!seedNicheSlug && activeNiche) {
      setSeedNicheSlug(activeNiche.slug);
    }
  }, [activeNiche, selectedNicheSlug, seedNicheSlug]);

  useEffect(() => {
    if (!seedVenueListOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (seedVenueRef.current && !seedVenueRef.current.contains(e.target as Node)) {
        setSeedVenueListOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSeedVenueListOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [seedVenueListOpen]);

  const nicheTagsQuery = useQuery({
    queryKey: ['admin-tags', selectedNicheSlug],
    queryFn: () => listTags(selectedNicheSlug, true),
    enabled: isAdmin && Boolean(selectedNicheSlug),
  });

  const seedTagsQuery = useQuery({
    queryKey: ['admin-seed-tags', seedNicheSlug],
    queryFn: () => listTags(seedNicheSlug, false),
    enabled: isAdmin && activeTab === 'seed' && Boolean(seedNicheSlug),
  });

  const reportsQuery = useQuery({
    queryKey: ['admin-reports', reportFilter],
    queryFn: () => adminListReports(reportFilter === 'all' ? undefined : reportFilter),
    enabled: isAdmin && activeTab === 'reports',
  });

  const venuesQuery = useQuery({
    queryKey: ['venues-search', seedVenueQuery.trim()],
    queryFn: () => searchVenues({ q: seedVenueQuery.trim() || undefined, limit: 8 }),
    enabled: isAdmin && activeTab === 'seed' && seedVenueListOpen,
    placeholderData: (prev) => prev,
  });

  const invalidateConfigAndEvents = () => {
    void queryClient.invalidateQueries({ queryKey: ['app-config'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-tags'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-seed-tags'] });
    void queryClient.invalidateQueries({ queryKey: ['events'] });
  };

  const updateNicheMutation = useMutation({
    mutationFn: ({
      nicheId,
      payload,
    }: {
      nicheId: string;
      payload: Partial<Omit<NicheConfig, 'id'>>;
    }) => adminUpdateNiche(nicheId, payload),
    onSuccess: (updated) => {
      invalidateConfigAndEvents();
      setToastMessage(
        updated.isDefault
          ? `${updated.name} is now the active default niche.`
          : `${updated.name} updated.`,
      );
    },
    onError: (err) => {
      setToastMessage(err instanceof Error ? err.message : 'Unable to update niche.');
    },
  });

  const createTagMutation = useMutation({
    mutationFn: () =>
      adminCreateTag({
        nicheSlug: selectedNicheSlug,
        name: newTagName.trim(),
        slug: (newTagSlug.trim() || toSlug(newTagName)).trim(),
      }),
    onSuccess: (created) => {
      setNewTagName('');
      setNewTagSlug('');
      setTagSlugEdited(false);
      setTagFormError(null);
      invalidateConfigAndEvents();
      setToastMessage(`Added topic "${created.name}"`);
    },
    onError: (err) => {
      setTagFormError(err instanceof Error ? err.message : 'Unable to add topic.');
    },
  });

  const updateTagMutation = useMutation({
    mutationFn: ({
      tagId,
      payload,
    }: {
      tagId: string;
      payload: Partial<Pick<Tag, 'name' | 'slug' | 'isActive'>>;
    }) => adminUpdateTag(tagId, payload),
    onSuccess: () => {
      setEditingTagId(null);
      setEditingTagName('');
      invalidateConfigAndEvents();
      setToastMessage('Topic updated');
    },
    onError: (err) => {
      setToastMessage(err instanceof Error ? err.message : 'Unable to update topic.');
    },
  });

  const resolveReportMutation = useMutation({
    mutationFn: ({
      reportId,
      action,
    }: {
      reportId: string;
      action: ReportResolutionAction;
    }) => adminResolveReport(reportId, { action }),
    onSuccess: (_report, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['event-detail'] });
      const labels: Record<ReportResolutionAction, string> = {
        dismiss: 'Report dismissed',
        remove: 'Content removed from Lusaka listings',
        restore: 'Content restored to Lusaka listings',
        suspend: 'User suspended',
      };
      setToastMessage(labels[vars.action]);
    },
    onError: (err) => {
      setToastMessage(err instanceof Error ? err.message : 'Unable to resolve report.');
    },
  });

  const seedEventMutation = useMutation({
    mutationFn: () =>
      adminSeedEvent({
        nicheSlug: seedNicheSlug || activeNiche?.slug || env.defaultNicheSlug,
        title: seedTitle.trim(),
        description: seedDescription.trim(),
        startsAt: catLocalInputToIso(seedStartLocal),
        endsAt: catLocalInputToIso(seedEndLocal),
        location: seedLocation,
        venueId: seedVenueId,
        venueName: seedVenueName.trim() || seedLandmarkHint.trim().slice(0, 60) || 'Lusaka',
        areaName: seedAreaName.trim() || 'Lusaka',
        landmarkHint: seedLandmarkHint.trim(),
        tagSlugs: seedTagSlugs,
        seededSourceNote: seedSourceNote.trim(),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      setSeedTitle('');
      setSeedDescription('');
      setSeedTagSlugs([]);
      setSeedVenueQuery('');
      setSeedVenueId(null);
      setSeedVenueName('');
      setSeedLandmarkHint('');
      setSeedSourceNote('');
      setSeedError(null);
      setToastMessage(`Seeded "${created.title}" onto Lusaka map`);
    },
    onError: (err) => {
      setSeedError(err instanceof Error ? err.message : 'Unable to seed event.');
    },
  });

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    setTagFormError(null);
    const name = newTagName.trim();
    const slug = (newTagSlug.trim() || toSlug(name)).trim();
    if (name.length < 2) {
      setTagFormError('Enter a topic name (at least 2 characters).');
      return;
    }
    if (!slug) {
      setTagFormError('Enter a valid URL slug.');
      return;
    }
    createTagMutation.mutate();
  };

  const handleSelectSeedVenue = (venue: Venue) => {
    setSeedVenueQuery(venue.name);
    setSeedVenueListOpen(false);
    setSeedVenueId(venue.id);
    setSeedVenueName(venue.name);
    setSeedAreaName(venue.areaName);
    setSeedLandmarkHint(venue.landmarkHint);
    setSeedLocation({ ...venue.location });
    setSeedFlyToNonce((n) => n + 1);
  };

  const toggleSeedTag = (slug: string) => {
    setSeedError(null);
    setSeedTagSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : prev.length < 5 ? [...prev, slug] : prev,
    );
  };

  const handleSeedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSeedError(null);
    if (seedTitle.trim().length < 3) {
      setSeedError('Title must be at least 3 characters.');
      return;
    }
    const startMs = Date.parse(catLocalInputToIso(seedStartLocal));
    const endMs = Date.parse(catLocalInputToIso(seedEndLocal));
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      setSeedError('End time must be after start time.');
      return;
    }
    if (seedTagSlugs.length < 1) {
      setSeedError('Select at least 1 topic.');
      return;
    }
    if (seedLandmarkHint.trim().length < 3) {
      setSeedError('Landmark hint is required.');
      return;
    }
    if (seedDescription.trim().length < 10) {
      setSeedError('Description must be at least 10 characters.');
      return;
    }
    if (seedSourceNote.trim().length < 3) {
      setSeedError('Add a seeded source note (e.g. Instagram @lusakadev).');
      return;
    }
    seedEventMutation.mutate();
  };

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title="Admin console"
          onBack={() => navigate('/profile')}
          backAriaLabel="Back to Profile"
          maxWidthClass="max-w-3xl"
          rightSlot={
            <Link
              to="/"
              aria-label="Open Explore map"
              title="Open Explore map"
              className="flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] no-underline hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors"
            >
              <Icon icon={PANO_ICONS.exploreOutline} width={22} height={22} aria-hidden="true" />
            </Link>
          }
        />

        <main className="mx-auto max-w-3xl px-4 py-6 pb-16 space-y-6">
          {isLoadingUser ? (
            <div aria-busy="true" className="space-y-4">
              <Skeleton className="h-10 w-56" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : !currentUser ? (
            <div className="pt-8">
              <EmptyState
                title="Sign in with an admin account"
                description="Sign in to access Pano's niche configuration, moderation reports, and event seeding tools."
                actionLabel="Sign in"
                onAction={() => navigate('/auth', { state: { returnTo: '/admin' } })}
              />
            </div>
          ) : !isAdmin ? (
            <div className="pt-8">
              <EmptyState
                title="Admin access required"
                description="Your current account does not have administrator permissions."
                actionLabel="Back to Explore"
                onAction={() => navigate('/')}
              />
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <h1 className="pano-h1 text-[var(--color-text-primary)]">Admin console</h1>
                <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                  Manage Lusaka niches, topics, community reports, and curated seed listings.
                </p>
              </div>

              {/* 3-Tab Switcher */}
              <div
                role="tablist"
                aria-label="Admin sections"
                className="grid grid-cols-3 gap-1 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] p-1"
              >
                {(
                  [
                    { id: 'niches', label: 'Tags & Niches' },
                    { id: 'reports', label: 'Reports' },
                    { id: 'seed', label: 'Seed event' },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`min-h-[48px] rounded-[var(--radius-sm)] px-2 text-[var(--text-body-sm-size)] font-semibold transition-colors ${
                        active
                          ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: TAGS & NICHES */}
              {activeTab === 'niches' && (
                <div className="space-y-8">
                  <section className="space-y-3">
                    <div className="space-y-0.5">
                      <h2 className="pano-h2 text-[var(--color-text-primary)]">Niches</h2>
                      <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                        Switching the default niche updates Explore topics and copy immediately.
                      </p>
                    </div>

                    {configQuery.isPending ? (
                      <Skeleton className="h-32 w-full" />
                    ) : (
                      <div className="divide-y divide-[var(--color-border-divider)] rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)]">
                        {allNiches.map((niche) => (
                          <div
                            key={niche.id}
                            className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[var(--text-body-size)] font-semibold text-[var(--color-text-primary)]">
                                  {niche.name}
                                </span>
                                {niche.isDefault && (
                                  <span className="rounded-[var(--radius-pill)] bg-[var(--color-primary-subtle)] px-2.5 py-0.5 text-[var(--text-caption-size)] font-semibold text-[var(--color-primary-text)]">
                                    Active default
                                  </span>
                                )}
                                {!niche.isEnabled && (
                                  <span className="rounded-[var(--radius-pill)] bg-[var(--color-bg-muted)] px-2.5 py-0.5 text-[var(--text-caption-size)] font-medium text-[var(--color-text-muted)]">
                                    Disabled
                                  </span>
                                )}
                              </div>
                              <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)]">
                                {niche.slug} · {niche.cityName}
                              </p>
                              <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                                {niche.heroCopy}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={updateNicheMutation.isPending}
                                onClick={() =>
                                  updateNicheMutation.mutate({
                                    nicheId: niche.id,
                                    payload: { isEnabled: !niche.isEnabled },
                                  })
                                }
                                className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] shadow-[var(--shadow-sm)] hover:bg-[var(--color-bg-muted)] transition-colors"
                              >
                                {niche.isEnabled ? 'Disable' : 'Enable'}
                              </button>
                              {!niche.isDefault && (
                                <button
                                  type="button"
                                  disabled={updateNicheMutation.isPending}
                                  onClick={() =>
                                    updateNicheMutation.mutate({
                                      nicheId: niche.id,
                                      payload: { isEnabled: true, isDefault: true },
                                    })
                                  }
                                  className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)] px-3.5 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-primary-text)] hover:opacity-90 transition-opacity"
                                >
                                  Set as default
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Tags manager */}
                  <section className="border-t border-[var(--color-border-divider)] pt-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="pano-h2 text-[var(--color-text-primary)]">Topics</h2>
                      <select
                        aria-label="Select niche for topics"
                        value={selectedNicheSlug}
                        onChange={(e) => setSelectedNicheSlug(e.target.value)}
                        className="h-[48px] rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)]"
                      >
                        {allNiches.map((n) => (
                          <option key={n.id} value={n.slug}>
                            {n.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Add new tag form (Single filled primary CTA on this tab) */}
                    <form
                      onSubmit={handleAddTag}
                      noValidate
                      className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-4 space-y-3"
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor="admin-new-tag-name"
                            className="text-[var(--text-caption-size)] font-semibold text-[var(--color-text-secondary)]"
                          >
                            Topic name
                          </label>
                          <input
                            id="admin-new-tag-name"
                            type="text"
                            maxLength={40}
                            value={newTagName}
                            onChange={(e) => {
                              setTagFormError(null);
                              setNewTagName(e.target.value);
                              if (!tagSlugEdited) setNewTagSlug(toSlug(e.target.value));
                            }}
                            placeholder="e.g. Hardware & Robotics"
                            className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="admin-new-tag-slug"
                            className="text-[var(--text-caption-size)] font-semibold text-[var(--color-text-secondary)]"
                          >
                            Slug
                          </label>
                          <input
                            id="admin-new-tag-slug"
                            type="text"
                            maxLength={40}
                            value={newTagSlug}
                            onChange={(e) => {
                              setTagSlugEdited(true);
                              setNewTagSlug(toSlug(e.target.value));
                            }}
                            placeholder="hardware-robotics"
                            className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                          />
                        </div>
                      </div>

                      {tagFormError && (
                        <p role="alert" className="m-0 text-[var(--text-caption-size)] font-medium text-[var(--color-error-text)]">
                          {tagFormError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={createTagMutation.isPending}
                        className="pano-btn-primary inline-flex min-h-[48px] items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                      >
                        {createTagMutation.isPending ? 'Adding…' : 'Add topic'}
                      </button>
                    </form>

                    {nicheTagsQuery.isPending ? (
                      <Skeleton className="h-40 w-full" />
                    ) : (
                      <div className="divide-y divide-[var(--color-border-divider)]">
                        {(nicheTagsQuery.data ?? []).map((tag) => {
                          const isEditingThis = editingTagId === tag.id;
                          return (
                            <div
                              key={tag.id}
                              className="flex flex-wrap items-center justify-between gap-3 py-3"
                            >
                              {isEditingThis ? (
                                <div className="flex flex-1 flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    value={editingTagName}
                                    onChange={(e) => setEditingTagName(e.target.value)}
                                    aria-label="Rename topic"
                                    className="h-[48px] min-w-[180px] flex-1 rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)]"
                                  />
                                  <button
                                    type="button"
                                    disabled={updateTagMutation.isPending || editingTagName.trim().length < 2}
                                    onClick={() =>
                                      updateTagMutation.mutate({
                                        tagId: tag.id,
                                        payload: { name: editingTagName.trim() },
                                      })
                                    }
                                    className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-primary-text)]"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingTagId(null)}
                                    className="min-h-[48px] rounded-[var(--radius-md)] px-3 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <div className="min-w-0 flex-1">
                                    <p
                                      className={`m-0 text-[var(--text-body-sm-size)] font-semibold ${
                                        tag.isActive
                                          ? 'text-[var(--color-text-primary)]'
                                          : 'text-[var(--color-text-muted)] line-through'
                                      }`}
                                    >
                                      {tag.name}
                                    </p>
                                    <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)]">
                                      {tag.slug}
                                      {!tag.isActive ? ' · Retired' : ''}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingTagId(tag.id);
                                        setEditingTagName(tag.name);
                                      }}
                                      className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-3.5 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors"
                                    >
                                      Rename
                                    </button>
                                    <button
                                      type="button"
                                      disabled={updateTagMutation.isPending}
                                      onClick={() =>
                                        updateTagMutation.mutate({
                                          tagId: tag.id,
                                          payload: { isActive: !tag.isActive },
                                        })
                                      }
                                      className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-3.5 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)] transition-colors"
                                    >
                                      {tag.isActive ? 'Retire' : 'Restore'}
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 2: REPORTS */}
              {activeTab === 'reports' && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="pano-h2 text-[var(--color-text-primary)]">Safety reports</h2>
                    <div className="flex flex-wrap gap-1.5">
                      {(['open', 'all', 'resolved', 'dismissed'] as const).map((status) => {
                        const active = reportFilter === status;
                        return (
                          <button
                            key={status}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setReportFilter(status)}
                            className={`min-h-[48px] rounded-[var(--radius-pill)] px-3.5 text-[var(--text-caption-size)] font-semibold capitalize transition-colors ${
                              active
                                ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]'
                                : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                            }`}
                          >
                            {status}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {reportsQuery.isPending ? (
                    <div aria-busy="true" className="space-y-3">
                      <Skeleton className="h-28 w-full" />
                      <Skeleton className="h-28 w-full" />
                    </div>
                  ) : (reportsQuery.data ?? []).length === 0 ? (
                    <div className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] px-5 py-8 text-center">
                      <p className="m-0 font-semibold text-[var(--color-text-primary)]">
                        No {reportFilter === 'all' ? '' : `${reportFilter} `}reports
                      </p>
                      <p className="m-0 mt-1 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                        Community reports submitted from event pages or organizer profiles appear here immediately.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--color-border-divider)]">
                      {(reportsQuery.data ?? []).map((report) => (
                        <article key={report.id} className="py-4 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-[var(--radius-pill)] bg-[var(--color-bg-subtle)] px-2.5 py-0.5 text-[var(--text-caption-size)] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                                  {report.targetType}
                                </span>
                                <Link
                                  to={
                                    report.targetType === 'event'
                                      ? `/events/${report.targetId}`
                                      : `/users/${report.targetId}`
                                  }
                                  className="text-[var(--text-body-size)] font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-primary-text)] no-underline"
                                >
                                  {report.targetLabel}
                                </Link>
                              </div>
                              <p className="m-0 text-[var(--text-body-sm-size)] font-medium text-[var(--color-primary-text)]">
                                {report.reason}
                              </p>
                              {report.details && (
                                <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                                  {report.details}
                                </p>
                              )}
                              <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)]">
                                Reported by {report.reporterName} · Status: {report.status}
                                {report.resolutionAction ? ` (${report.resolutionAction})` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={resolveReportMutation.isPending}
                              onClick={() =>
                                resolveReportMutation.mutate({
                                  reportId: report.id,
                                  action: 'dismiss',
                                })
                              }
                              className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors"
                            >
                              Dismiss
                            </button>

                            {report.targetType === 'event' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={resolveReportMutation.isPending}
                                  onClick={() =>
                                    resolveReportMutation.mutate({
                                      reportId: report.id,
                                      action: 'remove',
                                    })
                                  }
                                  className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-error-bg)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-error-text)] hover:opacity-90 transition-opacity"
                                >
                                  Remove content
                                </button>
                                <button
                                  type="button"
                                  disabled={resolveReportMutation.isPending}
                                  onClick={() =>
                                    resolveReportMutation.mutate({
                                      reportId: report.id,
                                      action: 'restore',
                                    })
                                  }
                                  className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-success-bg)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-success-text)] hover:opacity-90 transition-opacity"
                                >
                                  Restore
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={resolveReportMutation.isPending}
                                onClick={() =>
                                  resolveReportMutation.mutate({
                                    reportId: report.id,
                                    action: 'suspend',
                                  })
                                }
                                className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-error-bg)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-error-text)] hover:opacity-90 transition-opacity"
                              >
                                Suspend user
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* TAB 3: SEED EVENT */}
              {activeTab === 'seed' && (
                <form onSubmit={handleSeedSubmit} noValidate className="space-y-5">
                  <div className="space-y-1">
                    <h2 className="pano-h2 text-[var(--color-text-primary)]">Seed a curated event</h2>
                    <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                      Publish a verified Lusaka gathering sourced from a public flyer or community bulletin.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="seed-niche"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Niche
                    </label>
                    <select
                      id="seed-niche"
                      value={seedNicheSlug}
                      onChange={(e) => {
                        setSeedNicheSlug(e.target.value);
                        setSeedTagSlugs([]);
                      }}
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)]"
                    >
                      {allNiches.map((n) => (
                        <option key={n.id} value={n.slug}>
                          {n.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="seed-title"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Event title
                    </label>
                    <input
                      id="seed-title"
                      type="text"
                      maxLength={100}
                      value={seedTitle}
                      onChange={(e) => setSeedTitle(e.target.value)}
                      placeholder="e.g. Lusaka Indie Games Showcase"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="seed-start"
                        className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                      >
                        Starts (CAT)
                      </label>
                      <input
                        id="seed-start"
                        type="datetime-local"
                        value={seedStartLocal}
                        onChange={(e) => {
                          setSeedStartLocal(e.target.value);
                          setSeedEndLocal(addHoursToCatLocal(e.target.value, 2));
                        }}
                        className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] tabular-nums"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="seed-end"
                        className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                      >
                        Ends (CAT)
                      </label>
                      <input
                        id="seed-end"
                        type="datetime-local"
                        value={seedEndLocal}
                        min={seedStartLocal}
                        onChange={(e) => setSeedEndLocal(e.target.value)}
                        className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                      Topics (1–5)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {(seedTagsQuery.data ?? []).map((tag) => {
                        const active = seedTagSlugs.includes(tag.slug);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleSeedTag(tag.slug)}
                            className={`min-h-[48px] rounded-[var(--radius-pill)] px-4 text-[var(--text-body-sm-size)] font-medium transition-colors ${
                              active
                                ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)] font-semibold'
                                : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                            }`}
                          >
                            {tag.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div ref={seedVenueRef} className="relative space-y-1.5">
                    <label
                      htmlFor="seed-venue-search"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Quick-snap Lusaka venue (optional)
                    </label>
                    <input
                      id="seed-venue-search"
                      type="search"
                      value={seedVenueQuery}
                      onFocus={() => setSeedVenueListOpen(true)}
                      onChange={(e) => {
                        setSeedVenueQuery(e.target.value);
                        setSeedVenueListOpen(true);
                      }}
                      placeholder="Search BongoHive, Foxdale Court, Alliance Française…"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                    {seedVenueListOpen && (venuesQuery.data ?? []).length > 0 && (
                      <div className="pano-scroll max-h-48 overflow-y-auto rounded-[var(--radius-md)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-lg)]">
                        {(venuesQuery.data ?? []).map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => handleSelectSeedVenue(v)}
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

                  <PinDropMap
                    value={seedLocation}
                    flyToNonce={seedFlyToNonce}
                    onChange={(coords) => setSeedLocation(coords)}
                  />

                  <div className="space-y-1.5">
                    <label
                      htmlFor="seed-landmark"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Landmark hint
                    </label>
                    <input
                      id="seed-landmark"
                      type="text"
                      maxLength={180}
                      value={seedLandmarkHint}
                      onChange={(e) => setSeedLandmarkHint(e.target.value)}
                      placeholder="e.g. Second floor courtyard opposite EastPark coffee strip"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="seed-description"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Short description
                    </label>
                    <textarea
                      id="seed-description"
                      rows={3}
                      maxLength={3000}
                      value={seedDescription}
                      onChange={(e) => setSeedDescription(e.target.value)}
                      placeholder="Key details attendees should know."
                      className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] p-3 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] resize-y"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="seed-source-note"
                      className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                    >
                      Seeded source note (required)
                    </label>
                    <input
                      id="seed-source-note"
                      type="text"
                      maxLength={140}
                      value={seedSourceNote}
                      onChange={(e) => setSeedSourceNote(e.target.value)}
                      placeholder="e.g. Instagram @lusakadev"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                  </div>

                  <div className="pt-2 space-y-3">
                    {seedError && (
                      <p role="alert" className="m-0 text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)]">
                        {seedError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={seedEventMutation.isPending}
                      className="pano-btn-primary inline-flex min-h-[48px] w-full items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                    >
                      {seedEventMutation.isPending ? 'Publishing…' : 'Publish seeded event'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </main>

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};

export default AdminPage;

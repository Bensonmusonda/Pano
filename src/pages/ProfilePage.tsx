import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listEvents, updateCurrentUser, uploadMedia } from '../api';
import { EventCard } from '../components/event/EventCard';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { Toast } from '../components/ui/Toast';
import { PANO_ICONS } from '../lib/icons';
import { getOfflineCacheStats, isOfflineSimulated } from '../lib/offlineCache';
import {
  FONT_SCALE_OPTIONS,
  PALETTE_FAMILIES,
  getAccentSwatch,
  useAppearance,
} from '../state/AppearanceContext';
import { useAuth } from '../state/AuthContext';

type EventTab = 'upcoming' | 'past' | 'cancelled';

const THEME_LABEL = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
} as const;

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentUser, isLoadingUser, setCurrentUser, themePreference } = useAuth();
  const { paletteFamily, accentColor, fontScale } = useAppearance();

  const [cacheCount, setCacheCount] = useState(() => getOfflineCacheStats().count);
  const [offlineSim, setOfflineSim] = useState(() => isOfflineSimulated());
  const [activeTab, setActiveTab] = useState<EventTab>('upcoming');
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const syncCache = () => setCacheCount(getOfflineCacheStats().count);
    const syncOffline = () => setOfflineSim(isOfflineSimulated());
    window.addEventListener('pano-cache-change', syncCache);
    window.addEventListener('pano-offline-change', syncOffline);
    return () => {
      window.removeEventListener('pano-cache-change', syncCache);
      window.removeEventListener('pano-offline-change', syncOffline);
    };
  }, []);

  const myEventsQuery = useQuery({
    queryKey: ['events', 'my-events', currentUser?.id],
    queryFn: () =>
      listEvents({
        organizerId: currentUser!.id,
        includePast: true,
        limit: 100,
      }),
    enabled: Boolean(currentUser),
  });

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      updateCurrentUser({
        displayName: editName.trim(),
        bio: editBio.trim(),
        avatarUrl: editAvatarUrl,
      }),
    onSuccess: (updated) => {
      setCurrentUser(updated);
      setIsEditing(false);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      setToastMessage('Profile updated');
    },
    onError: (err) => {
      setEditError(err instanceof Error ? err.message : 'Unable to save profile.');
    },
  });

  const openEditForm = () => {
    if (!currentUser) return;
    setEditName(currentUser.displayName);
    setEditBio(currentUser.bio);
    setEditAvatarUrl(currentUser.avatarUrl);
    setEditError(null);
    setIsEditing(true);
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditError(null);
    setIsUploadingAvatar(true);
    try {
      const result = await uploadMedia(file, 'avatar');
      setEditAvatarUrl(result.url);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    if (editName.trim().length < 2) {
      setEditError('Display name must be at least 2 characters.');
      return;
    }
    updateProfileMutation.mutate();
  };

  const categorizedEvents = useMemo(() => {
    const nowMs = Date.now();
    const items = myEventsQuery.data?.items ?? [];
    const upcoming = items.filter(
      (evt) => evt.status === 'published' && Date.parse(evt.endsAt) >= nowMs,
    );
    const past = items.filter(
      (evt) => evt.status === 'published' && Date.parse(evt.endsAt) < nowMs,
    );
    const cancelled = items.filter((evt) => evt.status === 'cancelled');
    return { upcoming, past, cancelled };
  }, [myEventsQuery.data]);

  const visibleEvents = categorizedEvents[activeTab];

  const familyLabel = PALETTE_FAMILIES.find((f) => f.id === paletteFamily)?.label ?? 'Vibrant';
  const swatchName = getAccentSwatch(accentColor).name;
  const fontPercent = FONT_SCALE_OPTIONS.find((f) => f.id === fontScale)?.percentLabel ?? '100%';
  const appearanceSummary = `${THEME_LABEL[themePreference]} · ${familyLabel} ${swatchName} · ${fontPercent}`;
  const offlineSummary = offlineSim
    ? `Offline preview on · ${cacheCount} saved`
    : `${cacheCount} ${cacheCount === 1 ? 'event' : 'events'} saved locally`;

  return (
    <AppShell>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)] pb-[calc(var(--nav-bottom-height)+24px)] min-[900px]:pb-12">
        <PageHeader
          title="Profile"
          onBack={() => navigate('/')}
          backAriaLabel="Back to Explore"
          rightSlot={
            <Link
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className="flex h-[48px] w-[48px] items-center justify-center rounded-[var(--radius-pill)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] no-underline transition-colors"
            >
              <Icon icon={PANO_ICONS.settings} width={22} height={22} aria-hidden="true" />
            </Link>
          }
        />

        <main className="mx-auto max-w-2xl px-4 py-6 space-y-6">
          {isLoadingUser ? (
            <div aria-busy="true" className="space-y-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-[72px] w-[72px] rounded-[var(--radius-pill)]" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-6 w-44" />
                  <Skeleton className="h-4 w-64" />
                </div>
              </div>
              <Skeleton className="h-12 w-full" />
            </div>
          ) : !currentUser ? (
            <div className="space-y-7">
              {/* Guest Account Card */}
              <section className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-5 space-y-4">
                <div className="space-y-1.5">
                  <h1 className="pano-h2 text-[var(--color-text-primary)]">
                    Sign in to host or save events
                  </h1>
                  <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                    Publish Lusaka gatherings, sync saved events across devices, and manage your organizer profile.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Link
                    to="/auth"
                    state={{ returnTo: '/profile' }}
                    className="pano-btn-primary inline-flex min-h-[48px] flex-1 min-w-[132px] items-center justify-center rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold no-underline"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/auth?tab=create"
                    state={{ returnTo: '/profile', tab: 'create' }}
                    className="inline-flex min-h-[48px] flex-1 min-w-[144px] items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] px-5 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] shadow-[var(--shadow-sm)] hover:bg-[var(--color-bg-muted)] no-underline transition-colors"
                  >
                    Create account
                  </Link>
                </div>
              </section>

              {/* Guest-Accessible Settings & Preferences */}
              <section className="space-y-2.5">
                <h2 className="m-0 px-1 text-[var(--text-caption-size)] font-semibold text-[var(--color-text-muted)]">
                  Settings &amp; preferences
                </h2>
                <div className="divide-y divide-[var(--color-border-divider)] overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)]">
                  <Link
                    to="/settings/appearance"
                    className="flex min-h-[64px] items-center gap-3.5 px-4 py-3 text-inherit no-underline hover:bg-[var(--color-bg-muted)] transition-colors"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]">
                      <Icon icon={PANO_ICONS.palette} width={20} height={20} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                        Appearance
                      </span>
                      <span className="block truncate text-[var(--text-caption-size)] text-[var(--color-text-secondary)] tabular-nums">
                        {appearanceSummary}
                      </span>
                    </span>
                    <Icon
                      icon={PANO_ICONS.chevronRight}
                      width={18}
                      height={18}
                      aria-hidden="true"
                      className="shrink-0 text-[var(--color-text-muted)]"
                    />
                  </Link>

                  <Link
                    to="/settings/offline"
                    className="flex min-h-[64px] items-center gap-3.5 px-4 py-3 text-inherit no-underline hover:bg-[var(--color-bg-muted)] transition-colors"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]">
                      <Icon icon={PANO_ICONS.cloud} width={20} height={20} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                        Offline &amp; storage
                      </span>
                      <span className="block truncate text-[var(--text-caption-size)] text-[var(--color-text-secondary)] tabular-nums">
                        {offlineSummary}
                      </span>
                    </span>
                    <Icon
                      icon={PANO_ICONS.chevronRight}
                      width={18}
                      height={18}
                      aria-hidden="true"
                      className="shrink-0 text-[var(--color-text-muted)]"
                    />
                  </Link>

                  <Link
                    to="/settings"
                    className="flex min-h-[64px] items-center gap-3.5 px-4 py-3 text-inherit no-underline hover:bg-[var(--color-bg-muted)] transition-colors"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]">
                      <Icon icon={PANO_ICONS.settings} width={20} height={20} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                        All settings
                      </span>
                      <span className="block truncate text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                        Theme, offline storage, and account options
                      </span>
                    </span>
                    <Icon
                      icon={PANO_ICONS.chevronRight}
                      width={18}
                      height={18}
                      aria-hidden="true"
                      className="shrink-0 text-[var(--color-text-muted)]"
                    />
                  </Link>
                </div>
              </section>
            </div>
          ) : (
            <>
              {/* Profile Header Card (No borders — tonal surface) */}
              <section className="space-y-4">
                <div className="flex items-start gap-4">
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.displayName}
                      className="h-[72px] w-[72px] shrink-0 rounded-[var(--radius-pill)] object-cover"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-primary-subtle)] text-[var(--text-h2-size)] font-semibold text-[var(--color-primary-text)]"
                    >
                      {currentUser.initials}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <h1 className="pano-h1 text-[var(--color-text-primary)] truncate">
                      {currentUser.displayName}
                    </h1>
                    <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)] truncate">
                      {currentUser.email}
                    </p>
                    {currentUser.bio && (
                      <p className="m-0 pt-1 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                        {currentUser.bio}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={openEditForm}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors"
                    >
                      <Icon icon={PANO_ICONS.edit} width={18} height={18} aria-hidden="true" />
                      <span>Edit profile</span>
                    </button>
                  )}

                  {currentUser.role === 'admin' && (
                    <Link
                      to="/admin"
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-primary-text)] no-underline hover:opacity-90 transition-opacity"
                    >
                      <Icon icon={PANO_ICONS.shield} width={18} height={18} aria-hidden="true" />
                      <span>Admin console</span>
                    </Link>
                  )}
                </div>

                {/* Inline Edit Profile Form */}
                {isEditing && (
                  <form
                    onSubmit={handleSaveProfile}
                    noValidate
                    className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-5 space-y-4"
                  >
                    <h2 className="pano-h3 text-[var(--color-text-primary)]">Edit profile</h2>

                    <div className="flex items-center gap-3">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleAvatarFile(e)}
                        className="sr-only"
                      />
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={isUploadingAvatar}
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-primary)] shadow-[var(--shadow-sm)] hover:bg-[var(--color-bg-muted)] transition-colors"
                      >
                        <Icon icon={PANO_ICONS.upload} width={18} height={18} aria-hidden="true" />
                        <span>{isUploadingAvatar ? 'Processing…' : 'Upload photo'}</span>
                      </button>
                      {editAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => setEditAvatarUrl(null)}
                          className="min-h-[48px] rounded-[var(--radius-md)] px-3 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="profile-name"
                        className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                      >
                        Display name
                      </label>
                      <input
                        id="profile-name"
                        type="text"
                        maxLength={60}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] text-[var(--color-text-primary)]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="profile-bio"
                        className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]"
                      >
                        Short bio
                      </label>
                      <textarea
                        id="profile-bio"
                        rows={3}
                        maxLength={240}
                        value={editBio}
                        onChange={(e) => setEditBio(e.target.value)}
                        placeholder="Tell Lusaka attendees a bit about what you host."
                        className="w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] p-3 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] resize-y"
                      />
                    </div>

                    {editError && (
                      <p role="alert" className="pano-alert-error">
                        {editError}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={updateProfileMutation.isPending}
                        className="pano-btn-primary min-h-[48px] rounded-[var(--radius-md)] px-5 text-[var(--text-body-sm-size)] font-semibold disabled:opacity-60"
                      >
                        {updateProfileMutation.isPending ? 'Saving…' : 'Save profile'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        className="min-h-[48px] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] px-4 text-[var(--text-body-sm-size)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* My Events */}
              <section className="border-t border-[var(--color-border-divider)] pt-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="pano-h2 text-[var(--color-text-primary)]">My events</h2>
                  {!isEditing && (
                    <Link
                      to="/events/new"
                      className="pano-btn-primary inline-flex min-h-[48px] items-center gap-1.5 rounded-[var(--radius-md)] px-4 text-[var(--text-body-sm-size)] font-semibold no-underline"
                    >
                      <Icon icon={PANO_ICONS.plus} width={18} height={18} aria-hidden="true" />
                      <span>Host event</span>
                    </Link>
                  )}
                </div>

                {/* Upcoming / Past / Cancelled tabs */}
                <div
                  role="tablist"
                  aria-label="Filter your hosted events"
                  className="grid grid-cols-3 gap-1 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] p-1"
                >
                  {(
                    [
                      { id: 'upcoming', label: `Upcoming (${categorizedEvents.upcoming.length})` },
                      { id: 'past', label: `Past (${categorizedEvents.past.length})` },
                      { id: 'cancelled', label: `Cancelled (${categorizedEvents.cancelled.length})` },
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
                        className={`min-h-[48px] rounded-[var(--radius-sm)] px-2 text-[var(--text-caption-size)] font-semibold tabular-nums transition-colors ${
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

                {myEventsQuery.isPending ? (
                  <div aria-busy="true" className="space-y-3">
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                  </div>
                ) : myEventsQuery.isError ? (
                  <EmptyState
                    tone="error"
                    title="Unable to load your events"
                    description="Please check your connection and try again."
                    actionLabel="Retry"
                    onAction={() => void myEventsQuery.refetch()}
                  />
                ) : visibleEvents.length === 0 ? (
                  <div className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] px-5 py-6 text-center space-y-1.5">
                    <p className="m-0 font-semibold text-[var(--color-text-primary)]">
                      {activeTab === 'upcoming'
                        ? 'No upcoming events yet'
                        : activeTab === 'past'
                          ? 'No past events yet'
                          : 'No cancelled events'}
                    </p>
                    <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                      {activeTab === 'upcoming'
                        ? 'Pin a workshop, meetup, or creative gathering in Lusaka anytime.'
                        : 'Events you host will appear here automatically.'}
                    </p>
                  </div>
                ) : (
                  <div role="list" className="-mx-4">
                    {visibleEvents.map((evt) => (
                      <div key={evt.id} role="listitem">
                        <EventCard
                          event={evt}
                          isActive={false}
                          onHighlight={() => navigate(`/events/${evt.id}`)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </main>

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};

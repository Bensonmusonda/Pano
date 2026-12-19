import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, blockUser, getUserProfile, listEvents } from '../api';
import { EventCard } from '../components/event/EventCard';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { ReportModal } from '../components/safety/ReportModal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { Toast } from '../components/ui/Toast';
import { PANO_ICONS } from '../lib/icons';
import { useAuth } from '../state/AuthContext';

export const UserProfilePage: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentUser } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const profileQuery = useQuery({
    queryKey: ['user-profile', userId],
    queryFn: () => getUserProfile(userId!),
    enabled: Boolean(userId),
    retry: (failureCount, err) => {
      if (err instanceof ApiError && err.status === 404) return false;
      return failureCount < 1;
    },
  });

  const hostedEventsQuery = useQuery({
    queryKey: ['events', 'organizer', userId],
    queryFn: () => listEvents({ organizerId: userId!, limit: 50 }),
    enabled: Boolean(userId),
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

  const blockMutation = useMutation({
    mutationFn: () => blockUser(userId!),
    onSuccess: () => {
      setBlockDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
      navigate('/', {
        replace: true,
        state: {
          toast: `${profileQuery.data?.displayName ?? 'Organizer'} blocked. Their events are now hidden.`,
        },
      });
    },
    onError: (err) => {
      setBlockDialogOpen(false);
      setToastMessage(err instanceof Error ? err.message : 'Unable to block user.');
    },
  });

  const isOwnProfile = Boolean(currentUser && userId && currentUser.id === userId);
  const isNotFound =
    !userId ||
    (profileQuery.isError &&
      profileQuery.error instanceof ApiError &&
      profileQuery.error.status === 404);

  const organizer = profileQuery.data;
  const upcomingEvents = (hostedEventsQuery.data?.items ?? []).filter(
    (evt) => evt.status === 'published',
  );

  const handleOpenBlock = () => {
    setMenuOpen(false);
    if (!currentUser) {
      navigate('/auth', { state: { returnTo: `/users/${userId}` } });
      return;
    }
    setBlockDialogOpen(true);
  };

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title={organizer ? organizer.displayName : 'Organizer'}
          onBack={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          backAriaLabel="Go back"
          rightSlot={
            organizer && !isOwnProfile ? (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label="More organizer options"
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
                      <span>Report user</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleOpenBlock}
                      className="flex min-h-[48px] w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 text-left text-[var(--text-body-sm-size)] font-medium text-[var(--color-error-text)] hover:bg-[var(--color-error-bg)] transition-colors"
                    >
                      <Icon icon={PANO_ICONS.userBlock} width={18} height={18} aria-hidden="true" />
                      <span>Block user</span>
                    </button>
                  </div>
                )}
              </div>
            ) : undefined
          }
        />

        <main className="mx-auto max-w-2xl px-4 py-6 pb-16 space-y-6">
          {profileQuery.isPending ? (
            <div aria-busy="true" className="space-y-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-[72px] w-[72px] rounded-[var(--radius-pill)]" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-4 w-64" />
                </div>
              </div>
              <Skeleton className="h-20 w-full" />
            </div>
          ) : isNotFound ? (
            <div className="pt-8">
              <EmptyState
                title="Organizer not found"
                description="This profile may no longer be available."
                actionLabel="Back to Lusaka map"
                onAction={() => navigate('/')}
              />
            </div>
          ) : profileQuery.isError || !organizer ? (
            <div className="pt-8">
              <EmptyState
                tone="error"
                title="Unable to load organizer profile"
                description="Please check your connection and try again."
                actionLabel="Retry"
                onAction={() => void profileQuery.refetch()}
              />
            </div>
          ) : (
            <>
              <section className="flex items-start gap-4">
                {organizer.avatarUrl ? (
                  <img
                    src={organizer.avatarUrl}
                    alt={organizer.displayName}
                    className="h-[72px] w-[72px] shrink-0 rounded-[var(--radius-pill)] object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-primary-subtle)] text-[var(--text-h2-size)] font-semibold text-[var(--color-primary-text)]"
                  >
                    {organizer.initials}
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <h1 className="pano-h1 text-[var(--color-text-primary)]">
                    {organizer.displayName}
                  </h1>
                  <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                    {organizer.bio || 'Lusaka community organizer'}
                  </p>
                </div>
              </section>

              <section className="border-t border-[var(--color-border-divider)] pt-6 space-y-3">
                <h2 className="pano-h2 text-[var(--color-text-primary)]">
                  Upcoming hosted events
                </h2>

                {hostedEventsQuery.isPending ? (
                  <div aria-busy="true" className="space-y-3">
                    <Skeleton className="h-20 w-full" />
                    <Skeleton className="h-20 w-full" />
                  </div>
                ) : upcomingEvents.length === 0 ? (
                  <div className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] px-5 py-6 text-center">
                    <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                      No upcoming events listed by {organizer.displayName} right now.
                    </p>
                  </div>
                ) : (
                  <div role="list" className="-mx-4">
                    {upcomingEvents.map((evt) => (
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

        {organizer && (
          <>
            <ReportModal
              isOpen={reportOpen}
              targetType="user"
              targetId={organizer.id}
              targetLabel={organizer.displayName}
              onClose={() => setReportOpen(false)}
              onSubmitted={() =>
                setToastMessage(
                  "Thanks for letting us know. We'll review this within 24 hours.",
                )
              }
            />

            <ConfirmDialog
              isOpen={blockDialogOpen}
              title={`Block ${organizer.displayName}?`}
              description="Their events will be hidden from your Lusaka map and feed immediately. You can unblock them anytime in Settings."
              confirmLabel="Block user"
              cancelLabel="Cancel"
              isPending={blockMutation.isPending}
              onConfirm={() => blockMutation.mutate()}
              onClose={() => setBlockDialogOpen(false)}
            />
          </>
        )}

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};

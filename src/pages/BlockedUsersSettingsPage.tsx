import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listBlockedUsers, unblockUser } from '../api';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { Toast } from '../components/ui/Toast';
import { useAuth } from '../state/AuthContext';

export const BlockedUsersSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentUser } = useAuth();
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const blockedUsersQuery = useQuery({
    queryKey: ['blocked-users', currentUser?.id],
    queryFn: () => listBlockedUsers(),
    enabled: Boolean(currentUser),
  });

  const unblockMutation = useMutation({
    mutationFn: (userId: string) => unblockUser(userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['blocked-users'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      setToastMessage('User unblocked. Their events are visible again.');
    },
    onError: (err) => {
      setToastMessage(err instanceof Error ? err.message : 'Unable to unblock user.');
    },
  });

  const blockedUsers = blockedUsersQuery.data ?? [];

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title="Blocked accounts"
          onBack={() => navigate('/settings')}
          backAriaLabel="Back to Settings"
        />

        <main className="mx-auto max-w-2xl px-4 py-6 pb-16 space-y-5">
          {!currentUser ? (
            <div className="pt-6">
              <EmptyState
                title="Sign in to view blocked accounts"
                description="Your blocked organizers list is linked to your Pano account."
                actionLabel="Sign in"
                onAction={() => navigate('/auth', { state: { returnTo: '/settings/blocked' } })}
              />
            </div>
          ) : (
            <>
              <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                Events hosted by blocked organizers stay hidden from your Lusaka map and feed until you unblock them.
              </p>

              {blockedUsersQuery.isPending ? (
                <div className="space-y-3" aria-busy="true">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : blockedUsers.length === 0 ? (
                <div className="rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] px-5 py-8 text-center space-y-1.5">
                  <p className="m-0 font-semibold text-[var(--color-text-primary)]">
                    No blocked accounts
                  </p>
                  <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
                    You can block any organizer from their event page or profile menu.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--color-border-divider)] rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)]">
                  {blockedUsers.map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-bg-surface)] text-[var(--text-caption-size)] font-semibold text-[var(--color-text-primary)]">
                          {user.initials}
                        </div>
                        <span className="text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] truncate">
                          {user.displayName}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => unblockMutation.mutate(user.id)}
                        disabled={unblockMutation.isPending}
                        className="min-h-[48px] shrink-0 rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] px-4 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-primary-text)] shadow-[var(--shadow-sm)] hover:bg-[var(--color-bg-muted)] transition-colors"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </main>

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};

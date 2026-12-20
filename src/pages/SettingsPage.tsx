import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteAccount, listBlockedUsers } from '../api';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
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

const THEME_LABEL = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
} as const;

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentUser, setCurrentUser, signOut, themePreference } = useAuth();
  const { paletteFamily, accentColor, fontScale } = useAppearance();

  const [cacheCount, setCacheCount] = useState(() => getOfflineCacheStats().count);
  const [offlineSim, setOfflineSim] = useState(() => isOfflineSimulated());
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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

  const blockedUsersQuery = useQuery({
    queryKey: ['blocked-users', currentUser?.id],
    queryFn: () => listBlockedUsers(),
    enabled: Boolean(currentUser),
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => deleteAccount({ confirmText: 'DELETE' }),
    onSuccess: () => {
      setDeleteModalOpen(false);
      setCurrentUser(null);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      navigate('/', { replace: true, state: { toast: 'Your account has been deleted.' } });
    },
    onError: (err) => {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete account.');
    },
  });

  const handleLogout = async () => {
    await signOut();
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['event-detail'] });
    navigate('/', { replace: true, state: { toast: 'Signed out' } });
  };

  const handleConfirmDelete = () => {
    setDeleteError(null);
    if (deleteConfirmText.trim() !== 'DELETE') {
      setDeleteError('Type DELETE in all caps to confirm.');
      return;
    }
    deleteAccountMutation.mutate();
  };

  const familyLabel = PALETTE_FAMILIES.find((f) => f.id === paletteFamily)?.label ?? 'Pastel';
  const swatchName = getAccentSwatch(accentColor).name;
  const fontPercent = FONT_SCALE_OPTIONS.find((f) => f.id === fontScale)?.percentLabel ?? '100%';
  const blockedCount = blockedUsersQuery.data?.length ?? 0;

  const appearanceSummary = `${THEME_LABEL[themePreference]} · ${familyLabel} ${swatchName} · ${fontPercent}`;
  const offlineSummary = offlineSim
    ? `Offline preview on · ${cacheCount} saved`
    : `${cacheCount} ${cacheCount === 1 ? 'event' : 'events'} saved locally`;
  const blockedSummary = blockedUsersQuery.isPending
    ? 'Checking…'
    : blockedCount === 0
      ? 'No accounts blocked'
      : `${blockedCount} ${blockedCount === 1 ? 'account' : 'accounts'} blocked`;

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(currentUser ? '/profile' : '/');
    }
  };

  return (
    <AppShell hideMobileNav>
      <div className="pano-scroll h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
        <PageHeader
          title="Settings"
          onBack={handleBack}
          backAriaLabel={currentUser ? 'Back to Profile' : 'Back'}
        />

        <main className="mx-auto max-w-2xl px-4 py-6 pb-16 space-y-7">
          {/* Preferences group — links to dedicated screens */}
          <section className="space-y-2.5">
            <h2 className="m-0 px-1 text-[var(--text-caption-size)] font-semibold text-[var(--color-text-muted)]">
              Preferences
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
            </div>
          </section>

          {/* Privacy & Safety — dedicated screen when signed in */}
          {currentUser && (
            <section className="space-y-2.5">
              <h2 className="m-0 px-1 text-[var(--text-caption-size)] font-semibold text-[var(--color-text-muted)]">
                Safety
              </h2>
              <div className="divide-y divide-[var(--color-border-divider)] overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)]">
                <Link
                  to="/settings/blocked"
                  className="flex min-h-[64px] items-center gap-3.5 px-4 py-3 text-inherit no-underline hover:bg-[var(--color-bg-muted)] transition-colors"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]">
                    <Icon icon={PANO_ICONS.userBlock} width={20} height={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                      Blocked accounts
                    </span>
                    <span className="block truncate text-[var(--text-caption-size)] text-[var(--color-text-secondary)] tabular-nums">
                      {blockedSummary}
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
          )}

          {/* Account Actions (kept directly accessible without unnecessary sub-pages) */}
          <section className="space-y-2.5">
            <h2 className="m-0 px-1 text-[var(--text-caption-size)] font-semibold text-[var(--color-text-muted)]">
              Account
            </h2>

            {currentUser ? (
              <div className="divide-y divide-[var(--color-border-divider)] overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)]">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="flex min-h-[56px] w-full items-center gap-3.5 px-4 py-3 text-left text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] transition-colors"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]">
                    <Icon icon={PANO_ICONS.logout} width={20} height={20} aria-hidden="true" />
                  </span>
                  <span>Log out</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmText('');
                    setDeleteError(null);
                    setDeleteModalOpen(true);
                  }}
                  className="flex min-h-[56px] w-full items-center gap-3.5 px-4 py-3 text-left text-[var(--text-body-sm-size)] font-semibold text-[var(--color-error-text)] hover:bg-[var(--color-error-bg)] transition-colors"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-error-bg)] text-[var(--color-error-text)]">
                    <Icon icon={PANO_ICONS.trash} width={20} height={20} aria-hidden="true" />
                  </span>
                  <span>Delete account</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-border-divider)] overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)]">
                <Link
                  to="/auth"
                  state={{ returnTo: '/settings' }}
                  className="flex min-h-[64px] items-center gap-3.5 px-4 py-3 text-inherit no-underline hover:bg-[var(--color-bg-muted)] transition-colors"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)]">
                    <Icon icon={PANO_ICONS.profileOutline} width={20} height={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                      Sign in
                    </span>
                    <span className="block truncate text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                      Host gatherings and manage blocked organizers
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
                  to="/auth?tab=create"
                  state={{ returnTo: '/settings', tab: 'create' }}
                  className="flex min-h-[64px] items-center gap-3.5 px-4 py-3 text-inherit no-underline hover:bg-[var(--color-bg-muted)] transition-colors"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]">
                    <Icon icon={PANO_ICONS.plus} width={20} height={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                      Create account
                    </span>
                    <span className="block truncate text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                      New to Pano? Set up an account in seconds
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
            )}
          </section>
        </main>

        <ConfirmDialog
          isOpen={deleteModalOpen}
          title="Delete your account?"
          description="This anonymizes your profile and signs you out permanently. Type DELETE below to confirm."
          confirmLabel="Delete account"
          cancelLabel="Cancel"
          isPending={deleteAccountMutation.isPending}
          onConfirm={handleConfirmDelete}
          onClose={() => setDeleteModalOpen(false)}
        >
          <div className="space-y-1.5">
            <label
              htmlFor="delete-confirm-input"
              className="text-[var(--text-caption-size)] font-semibold text-[var(--color-text-secondary)]"
            >
              Type DELETE to confirm
            </label>
            <input
              id="delete-confirm-input"
              type="text"
              value={deleteConfirmText}
              onChange={(e) => {
                setDeleteError(null);
                setDeleteConfirmText(e.target.value);
              }}
              placeholder="DELETE"
              className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
            />
            {deleteError && (
              <p role="alert" className="pano-alert-error">
                {deleteError}
              </p>
            )}
          </div>
        </ConfirmDialog>

        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </div>
    </AppShell>
  );
};

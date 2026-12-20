import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '@iconify/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteAccount,
  listBlockedUsers,
  requestEmailOtp,
  resetPasswordWithOtp,
  updatePassword,
} from '../api';
import { AppShell } from '../components/layout/AppShell';
import { PageHeader } from '../components/layout/PageHeader';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Toast } from '../components/ui/Toast';
import { env } from '../config/env';
import { PANO_ICONS } from '../lib/icons';
import { getOfflineCacheStats, isOfflineSimulated } from '../lib/offlineCache';
import { getPasswordRuleChecks, validatePasswordStrength } from '../lib/password';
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
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordResetMode, setPasswordResetMode] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetOtpCode, setResetOtpCode] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordPending, setPasswordPending] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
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

  const openPasswordModal = () => {
    setPasswordResetMode(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setResetOtpCode('');
    setShowNewPassword(false);
    setPasswordError(null);
    setPasswordModalOpen(true);
  };

  const handleSendResetCodeInSettings = async () => {
    if (!currentUser) return;
    setPasswordError(null);
    setPasswordPending(true);
    try {
      await requestEmailOtp({ email: currentUser.email });
      setResetOtpCode('');
      setPasswordResetMode(true);
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setPasswordPending(false);
    }
  };

  const handleSubmitPassword = async () => {
    if (!currentUser) return;
    setPasswordError(null);

    if (passwordResetMode) {
      if (resetOtpCode.trim().length !== 6) {
        setPasswordError('Enter the 6-digit verification code sent to your email.');
        return;
      }
    } else if (currentUser.hasPassword && !currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }

    const strengthError = validatePasswordStrength(newPassword, currentUser.email);
    if (strengthError) {
      setPasswordError(strengthError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordPending(true);
    try {
      if (passwordResetMode) {
        const res = await resetPasswordWithOtp({
          email: currentUser.email,
          code: resetOtpCode.trim(),
          newPassword,
        });
        setCurrentUser(res.user);
      } else {
        const updated = await updatePassword({
          currentPassword: currentUser.hasPassword ? currentPassword : undefined,
          newPassword,
        });
        setCurrentUser(updated);
      }
      setPasswordModalOpen(false);
      setToastMessage(
        currentUser.hasPassword ? 'Password updated.' : 'Password added to your account.',
      );
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setPasswordPending(false);
    }
  };

  const passwordRuleChecks = getPasswordRuleChecks(newPassword);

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
                  onClick={openPasswordModal}
                  className="flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3 text-left hover:bg-[var(--color-bg-muted)] transition-colors"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)]">
                    <Icon icon={PANO_ICONS.lock} width={20} height={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)]">
                      {currentUser.hasPassword ? 'Change password' : 'Set a password'}
                    </span>
                    <span className="block truncate text-[var(--text-caption-size)] text-[var(--color-text-secondary)]">
                      {currentUser.hasPassword
                        ? 'Update your sign-in password'
                        : 'Add a password alongside email codes'}
                    </span>
                  </span>
                  <Icon
                    icon={PANO_ICONS.chevronRight}
                    width={18}
                    height={18}
                    aria-hidden="true"
                    className="shrink-0 text-[var(--color-text-muted)]"
                  />
                </button>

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

        {currentUser && (
          <ConfirmDialog
            isOpen={passwordModalOpen}
            title={
              passwordResetMode
                ? 'Reset password'
                : currentUser.hasPassword
                  ? 'Change password'
                  : 'Set a password'
            }
            description={
              passwordResetMode
                ? `Enter the 6-digit code sent to ${currentUser.email} and choose a new password.`
                : currentUser.hasPassword
                  ? 'Update your sign-in password. Any other signed-in devices will be signed out.'
                  : 'Add a password so you can sign in with email and password anytime.'
            }
            confirmLabel={
              passwordResetMode
                ? 'Reset password'
                : currentUser.hasPassword
                  ? 'Update password'
                  : 'Save password'
            }
            cancelLabel="Cancel"
            tone="primary"
            isPending={passwordPending}
            onConfirm={() => void handleSubmitPassword()}
            onClose={() => setPasswordModalOpen(false)}
          >
            <div className="space-y-3.5">
              {passwordResetMode ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-reset-otp"
                    className="text-[var(--text-caption-size)] font-semibold text-[var(--color-text-secondary)]"
                  >
                    6-digit email code
                  </label>
                  <input
                    id="settings-reset-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={resetOtpCode}
                    onChange={(e) => {
                      setPasswordError(null);
                      setResetOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    }}
                    placeholder="000000"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-size)] tracking-[0.22em] font-semibold text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] tabular-nums"
                  />
                  {env.enableDevControls && (
                    <p className="m-0 text-[var(--text-caption-size)] text-[var(--color-text-muted)] tabular-nums">
                      Demo mode: use code 123456
                    </p>
                  )}
                </div>
              ) : (
                currentUser.hasPassword && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="settings-current-pw"
                        className="text-[var(--text-caption-size)] font-semibold text-[var(--color-text-secondary)]"
                      >
                        Current password
                      </label>
                      <button
                        type="button"
                        disabled={passwordPending}
                        onClick={() => void handleSendResetCodeInSettings()}
                        className="text-[var(--text-caption-size)] font-semibold text-[var(--color-primary-text)] hover:underline underline-offset-2 disabled:opacity-60"
                      >
                        Forgot? Use email code
                      </button>
                    </div>
                    <input
                      id="settings-current-pw"
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => {
                        setPasswordError(null);
                        setCurrentPassword(e.target.value);
                      }}
                      placeholder="Enter your current password"
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                    />
                  </div>
                )
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-new-pw"
                  className="text-[var(--text-caption-size)] font-semibold text-[var(--color-text-secondary)]"
                >
                  New password
                </label>
                <div className="relative">
                  <input
                    id="settings-new-pw"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setPasswordError(null);
                      setNewPassword(e.target.value);
                    }}
                    placeholder="Create a new password"
                    className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] pl-3.5 pr-12 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-0 flex h-[48px] w-[48px] items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                  >
                    <Icon
                      icon={showNewPassword ? PANO_ICONS.eyeClosed : PANO_ICONS.eye}
                      width={20}
                      height={20}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                <ul
                  aria-label="Password requirements"
                  className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0 pt-0.5 text-[var(--text-caption-size)]"
                >
                  {(
                    [
                      { ok: passwordRuleChecks.minLength, label: '8+ characters' },
                      { ok: passwordRuleChecks.hasUppercase, label: 'Uppercase (A–Z)' },
                      { ok: passwordRuleChecks.hasLowercase, label: 'Lowercase (a–z)' },
                      { ok: passwordRuleChecks.hasNumber, label: 'Number (0–9)' },
                    ] as const
                  ).map((rule) => (
                    <li
                      key={rule.label}
                      className={`flex items-center gap-1.5 transition-colors ${
                        rule.ok
                          ? 'font-medium text-[var(--color-primary-text)]'
                          : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      <Icon
                        icon={PANO_ICONS.check}
                        width={14}
                        height={14}
                        aria-hidden="true"
                        className={rule.ok ? 'opacity-100' : 'opacity-35'}
                      />
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-confirm-pw"
                  className="text-[var(--text-caption-size)] font-semibold text-[var(--color-text-secondary)]"
                >
                  Confirm new password
                </label>
                <input
                  id="settings-confirm-pw"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setPasswordError(null);
                    setConfirmPassword(e.target.value);
                  }}
                  placeholder="Re-enter your new password"
                  className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 text-[var(--text-body-sm-size)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
                />
              </div>

              {passwordError && (
                <p role="alert" className="pano-alert-error">
                  {passwordError}
                </p>
              )}
            </div>
          </ConfirmDialog>
        )}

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
